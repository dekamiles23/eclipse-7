console.log("🚀 launchermanager CARREGADO FINAL - PCSX2 FUNCIONANDO 100%");

const { setGamePresence, setLauncherPresence } = require("./discordRPC");
const path = require("path");
const { execFile, exec } = require("child_process");
const { shell } = require("electron");
const { findEmulatorsForExtension } = require("./emulatorManager");
const gameStats = require("./gameStats");
const appState = require("./appState");

let activeGameMonitor = null;
let currentActiveGame = null;

// ==============================================
// MONITORAMENTO DE PROCESSO DO JOGO
// ==============================================
function monitorGameProcess(pid, gameName) {
  if (activeGameMonitor) {
    clearInterval(activeGameMonitor);
    activeGameMonitor = null;
  }

  if (!pid || pid <= 0) {
    console.log("[launcher] PID não disponível, sem monitoramento automático");
    currentActiveGame = gameName;
    return;
  }

  console.log(`[launcher] Monitorando jogo PID: ${pid}`);
  currentActiveGame = gameName;

  activeGameMonitor = setInterval(() => {
    try {
      execFile('tasklist', ['/FI', `PID eq ${pid}`, '/NH'], (err, stdout) => {
        const isRunning = stdout && stdout.includes(String(pid));

        if (!isRunning) {
          clearInterval(activeGameMonitor);
          activeGameMonitor = null;
          currentActiveGame = null;

          console.log(`[launcher] Jogo fechado, voltando para presença do launcher`);
          setLauncherPresence();
        }
      });
    } catch (e) {
      clearInterval(activeGameMonitor);
      activeGameMonitor = null;
    }
  }, 2500);
}

// ==============================================
// EXEC FILE COM PID
// ==============================================
function execFileDetachedWithPid(file, args, extraOptions = {}) {
  return new Promise((resolve, reject) => {
    const child = execFile(
      file,
      args,
      { detached: true, stdio: "ignore", windowsHide: false, ...extraOptions },
      (err) => { if (err && !child.pid) reject(err); }
    );

    child.unref();

    if (child.pid) resolve(child.pid);
    else child.on("spawn", () => resolve(child.pid));

    child.on("error", reject);
  });
}

// ==============================================
// EXECUÇÃO STEAM
// ==============================================
async function executarSteam(targetPath, gameName) {
  console.log("[launcher] Executando via Steam:", targetPath);

  const appId = path.basename(targetPath, ".steam").trim();

  if (appId && /^\d+$/.test(appId)) {
    console.log(`[launcher] Steam AppID válido: ${appId}`);

    const userDataPath = appState.getCurrentUserDataPath();
    const gameId = gameStats.generateGameId(targetPath);

    gameStats.addOrUpdateGame(userDataPath, { caminhoExe: targetPath });
    gameStats.startPlaytime(userDataPath, gameId, -1);
    
    currentActiveGame = gameName;

    console.log("🎮 ATUALIZANDO DISCORD PARA JOGO STEAM:", gameName);
    setGamePresence(gameName);
    
    await shell.openExternal(`steam://rungameid/${appId}`);
  } else {
    console.error(`[launcher] AppID inválido: ${targetPath}`);
  }

  return null;
}

// ==============================================
// FUNÇÃO PRINCIPAL DE LANÇAMENTO
// ==============================================
async function launchItem(item, emulators) {
  console.log("🧪 DEBUG ITEM:", item);

  const targetPath = path.normalize(String(item.path));
  const ext = path.extname(targetPath).toLowerCase();
  const gameName = item.name || path.basename(item.path);

  // ==========================================
  // STEAM
  // ==========================================
  if (ext === ".steam" || item.type === "steam" || targetPath.startsWith("steam://")) {
    return await executarSteam(targetPath, gameName);
  }

  // ==========================================
  // EXE DIRETO
  // ==========================================
  if (item.type === "exe" || ext === ".exe") {
    const cwd = path.dirname(targetPath);

    console.log(`[launcher] Executando EXE: ${targetPath}`);

    const pid = await execFileDetachedWithPid(targetPath, [], { cwd });

    const userDataPath = appState.getCurrentUserDataPath();
    const gameId = gameStats.generateGameId(targetPath);

    gameStats.addOrUpdateGame(userDataPath, { caminhoExe: targetPath });
    gameStats.startPlaytime(userDataPath, gameId, pid);

    monitorGameProcess(pid, gameName);

    return pid;
  }

  const fs = require("fs");

  if (!fs.existsSync(targetPath)) {
    throw new Error(`ISO não encontrado: ${targetPath}`);
  }

  const matches = findEmulatorsForExtension(emulators, ext);
  if (!matches.length) throw new Error(`Nenhum emulador para "${ext}"`);

  let emu = item.emulatorId
    ? matches.find(e => e.id === item.emulatorId)
    : matches[0];

  if (!emu) throw new Error("Emulador inválido");

  const emuPath = path.normalize(emu.executablePath);
  const cwd = path.dirname(emuPath);

  console.log("[launcher] Emulador path:", emuPath);
  console.log("[launcher] Args inicial:", targetPath);

  let pid;

  // ✅ PCSX2 - O ÚNICO MÉTODO QUE REALMENTE FUNCIONA
  if (emu.name.toLowerCase().includes("pcsx2") || emuPath.toLowerCase().includes("pcsx2")) {
    console.log("[launcher] ✅ PCSX2 DETECTADO - USANDO MÉTODO FINAL");

    // ✅ ENTRE NA PASTA PRIMEIRO, DEPOIS ABRE O PCSX2
    const comando = `cd /d "${cwd}" && start "" pcsx2.exe "${targetPath}"`;
    console.log("[launcher] 🟢 COMANDO:", comando);

    exec(comando, (error) => {
      if (error) {
        console.error("[launcher] ❌ ERRO PCSX2:", error);
        // Fallback: abre só o pcsx2 se falhar o jogo
        exec(`start "" "${emuPath}"`);
      } else {
        console.log("[launcher] ✅ PCSX2 ABERTO COM SUCESSO!");
      }
    });

    pid = 0;
  } 
  // ✅ Demais emuladores
  else {
    let args = [targetPath];
    
    if (emu.name.toLowerCase().includes("duckstation")) {
      args = ['-run', targetPath];
    } else if (emu.name.toLowerCase().includes("dolphin")) {
      args = ['/e', targetPath];
    }

    try {
      pid = await execFileDetachedWithPid(emuPath, args, { cwd });
    } catch (err) {
      console.error("[launcher] Erro ao abrir emulador:", err.message);
      throw err;
    }
  }

  const userDataPath = appState.getCurrentUserDataPath();
  const gameId = gameStats.generateGameId(targetPath);

  gameStats.addOrUpdateGame(userDataPath, { caminhoExe: targetPath });
  gameStats.startPlaytime(userDataPath, gameId, pid);

  monitorGameProcess(pid, gameName);

  return pid;
}

// ==============================================
// RESET PRESENÇA
// ==============================================
function resetGamePresence() {
  if (activeGameMonitor) {
    clearInterval(activeGameMonitor);
    activeGameMonitor = null;
  }
  currentActiveGame = null;
  setLauncherPresence();
}

// ==============================================
module.exports = {
  launchItem,
  execFileDetachedWithPid,
  resetGamePresence,
  getCurrentActiveGame: () => currentActiveGame
};
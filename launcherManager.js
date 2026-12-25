console.log("🚀 launchermanager carregado");

const { setGamePresence, setLauncherPresence } = require("./discordRPC");
const path = require("path");
const { execFile } = require("child_process");
const { shell } = require("electron");
const { findEmulatorsForExtension } = require("./emulatorManager");

let activeGameMonitor = null;
let currentActiveGame = null;

// ==============================================
// MONITORAMENTO DE PROCESSO DO JOGO
// ==============================================
function monitorGameProcess(pid, gameName) {
  // Cancela monitoramento anterior se existir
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
      // Verifica se processo ainda está rodando (Windows)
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
      { detached: true, stdio: "ignore", ...extraOptions },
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

  const uriMatch = /^steam:\/\/(?:run|rungameid)\/(\d+)\/?$/i.exec(targetPath);
  const appId = uriMatch ? uriMatch[1] : path.basename(targetPath, path.extname(targetPath)).trim();

  if (appId && /^\d+$/.test(appId)) {
    console.log(`[launcher] Steam AppID válido: ${appId}`);

    // Steam não retorna PID, então não temos monitoramento automático
    currentActiveGame = gameName;

    // ✅ Atualiza Discord Rich Presence também para jogos Steam
    console.log("🎮 ATUALIZANDO DISCORD PARA JOGO STEAM:", gameName);
    setGamePresence(gameName);
    
    await shell.openExternal(`steam://rungameid/${appId}`);
  } else {
    throw new Error("AppID Steam inválido.");
  }

  return null;
}

// ==============================================
// FUNÇÃO PRINCIPAL DE LANÇAMENTO
// ==============================================
async function launchItem(item, emulators) {
  console.log("🧪 DEBUG ITEM:", item);

  const rawPath = String(item.path);
  const targetPath = /^steam:\/\//i.test(rawPath) ? rawPath : path.normalize(rawPath);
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

    // stats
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

  const isPcsx2 = String(emu.id || '').toLowerCase().includes('pcsx2') ||
    String(emu.name || '').toLowerCase().includes('pcsx2');
  const args = isPcsx2 ? ['--fullboot', targetPath] : [targetPath];
  let pid;
  if (isPcsx2) {
    // O PID do emulador permite acompanhar o encerramento da sessão.
    const { spawn } = require('child_process');
    pid = await new Promise((resolve, reject) => {
      const child = spawn(emuPath, args, { cwd, detached: true, stdio: 'ignore', windowsHide: true });
      child.once('error', reject);
      child.once('spawn', () => {
        child.unref();
        resolve(child.pid);
      });
    });
  } else {
    pid = await execFileDetachedWithPid(emuPath, args, { cwd });
  }

  monitorGameProcess(pid, gameName);

  return pid;
}


/**
 * Volta manualmente para presença do launcher (chamar quando usuário fechar jogo manualmente)
 */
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

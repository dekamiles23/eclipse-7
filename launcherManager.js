console.log("🚀 launchermanager carregado");

const { setGamePresence, setLauncherPresence } = require("./discordRPC");
const path = require("path");
const { execFile, spawn } = require("child_process");
const fs = require("fs");
const { shell } = require("electron");
const { findEmulatorsForExtension, isPcsx2Emulator } = require("./emulatorManager");
const { normalizeSteamUri, resolveSteamAppId, isSteamPath } = require("./steamUri");
const { detectSteamPath } = require("./steamService");
const { isProcessRunning, isDirectExecutable, resolveSteamExecutable } = require("./platformSupport");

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
      // Verifica se o processo ainda está rodando em Windows ou Linux.
      if (!isProcessRunning(pid)) {
        clearInterval(activeGameMonitor);
        activeGameMonitor = null;
        currentActiveGame = null;

        console.log(`[launcher] Jogo fechado, voltando para presença do launcher`);
        setLauncherPresence();
      }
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
async function launchSteamWithExecutable(appId) {
  const steamPath = detectSteamPath();
  const executable = resolveSteamExecutable(steamPath, process.platform, process.env);
  if (!executable || (process.platform === "win32" && !fs.existsSync(executable))) {
    throw new Error("Steam executável não encontrado.");
  }

  const child = spawn(executable, ["-applaunch", String(appId)], {
    detached: true,
    stdio: "ignore",
    ...(process.platform === "win32" ? { windowsHide: true } : {})
  });
  child.unref();
  await new Promise((resolve, reject) => {
    child.once("spawn", resolve);
    child.once("error", reject);
  });
}

async function executarSteam(targetPath, gameName, steamAppId) {
  console.log("[launcher] Executando via Steam:", targetPath);

  const canonicalUri = normalizeSteamUri(targetPath);
  const appId = resolveSteamAppId(canonicalUri || targetPath, steamAppId);
  if (!appId) throw new Error("AppID Steam inválido.");

  console.log(`[launcher] Steam AppID válido: ${appId}`);
  currentActiveGame = gameName;
  console.log("🎮 ATUALIZANDO DISCORD PARA JOGO STEAM:", gameName);
  setGamePresence(gameName);

  try {
    await shell.openExternal(`steam://rungameid/${appId}`);
  } catch (error) {
    console.warn("[launcher] Protocolo Steam indisponível; usando o executável da Steam.", error.message);
    await launchSteamWithExecutable(appId);
  }
  return null;
}

function getEmulatorLaunchArgs(emu, targetPath) {
  const identity = [emu.id, emu.name, emu.executablePath].join(' ').toLowerCase();
  // Algumas versões do PCSX2 não aceitam --fullboot; a ISO pode ser aberta
  // diretamente pelo caminho, sem parâmetros adicionais.
  if (isPcsx2Emulator(emu)) return [targetPath];
  if (identity.includes('duckstation')) return ['-run', targetPath];
  if (identity.includes('dolphin')) return ['-e', targetPath];
  return [targetPath];
}

// ==============================================
// FUNÇÃO PRINCIPAL DE LANÇAMENTO
// ==============================================
async function launchItem(item, emulators) {
  console.log("🧪 DEBUG ITEM:", item);

  const rawPath = String(item.path);
  const ext = path.extname(rawPath).toLowerCase();
  const steamItem = item.type === "steam" || ext === ".steam" || isSteamPath(rawPath);
  const targetPath = steamItem ? rawPath : path.normalize(rawPath);
  const gameName = item.name || path.basename(item.path);

  // ==========================================
  // STEAM
  // ==========================================
  if (steamItem) {
    return await executarSteam(targetPath, gameName, item.steamAppId);
  }

  // ==========================================
  // EXE DIRETO
  // ==========================================
  if (isDirectExecutable(item, targetPath, process.platform)) {
    if (!fs.existsSync(targetPath)) {
      throw new Error(`Executável não encontrado neste PC: ${targetPath}`);
    }
    const cwd = path.dirname(targetPath);

    console.log(`[launcher] Executando EXE: ${targetPath}`);

    const pid = await execFileDetachedWithPid(targetPath, [], { cwd });

    // stats
    monitorGameProcess(pid, gameName);

    return pid;
  }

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
  if (!fs.existsSync(emuPath)) {
    throw new Error(`Emulador não encontrado neste PC: ${emuPath}\nConfigure o caminho em Ferramentas → Extensões.`);
  }
  const cwd = path.dirname(emuPath);

  console.log("[launcher] Emulador path:", emuPath);
  console.log("[launcher] Args inicial:", targetPath);

  const isPcsx2 = isPcsx2Emulator(emu);
  const args = getEmulatorLaunchArgs(emu, targetPath);
  let pid;
  if (isPcsx2) {
    // O PID do emulador permite acompanhar o encerramento da sessão.
    const { spawn } = require('child_process');
    pid = await new Promise((resolve, reject) => {
      // PCSX2 é uma aplicação GUI: ocultar a janela pode deixá-la em segundo plano.
      const child = spawn(emuPath, args, { cwd, detached: true, stdio: 'ignore', windowsHide: false });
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

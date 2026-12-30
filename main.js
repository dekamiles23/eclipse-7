const discordRPC = require("./discordRPC");

const fs = require("fs");
const path = require("path");
const { execFile, spawn } = require("child_process");
const { pathToFileURL } = require("url");
const { app, BrowserWindow, ipcMain, dialog, shell, screen } = require("electron");
const { autoUpdater } = require("electron-updater");
const appState = require("./appState");
const emulatorManager = require("./emulatorManager");
const scanner = require("./scanner");
const { launchItem } = require("./launcherManager");
const retroAchievementsService = require("./retroAchievementsService");
const ps2CoversService = require("./ps2CoversService");
const coversService = require("./coversService");
const metadataService = require("./metadataService");
const profileManager = require("./profileManager");
const { createSocialStore } = require("./socialStore");
const { checkSupabaseConnection } = require("./supabaseConnection");
const supabaseAuth = require("./supabaseAuth");
const communityStore = require("./communityStore");
const effectsSettings = require("./effectsSettings");
const displaySettings = require("./displaySettings");
const { normalizeSteamUri, resolveSteamAppId, isSteamPath } = require("./steamUri");
const { GameOverlayManager } = require("./gameOverlayManager");
const keysStore = require("./keysStore");
const steamService = require("./steamService");
const { monitorSteamSession } = require("./steamSessionMonitor");
const gameStats = require("./gameStats");
const MetadataManager = require("./metadataManager");
const steamGridDBService = require("./steamGridDBService");
const { executableExtensions, pcsx2ExecutableCandidates } = require("./platformSupport");

// ===== MODO DEV =====
const isDev = !app.isPackaged;

// ===== MONITORAMENTO DE PROCESSOS (tempo de jogo) =====
/** @type {Map<number, { gameId: string, startMs: number }>} */

/** @type {Map<number, { gameId: string, gameName: string, startMs: number }>} */
const activeProcesses = new Map();
const steamMonitors = new Map();
const socialSteamGames = new Map();
let socialStore;
const gameOverlayManager = new GameOverlayManager({ BrowserWindow, screen, diagnostic: true });

function updateSocialPresence(accessToken, userId) {
  // A presença manual escolhida no perfil não deve ser sobrescrita pelo heartbeat.
  return socialStore.heartbeat(accessToken, userId);
}

function registerSocialIpc() {
  ipcMain.handle("social:check-supabase", () => checkSupabaseConnection());

  socialStore = createSocialStore();

  async function withSocialSession(encryptedSession, operation, onRefreshed) {
    const restored = await supabaseAuth.restoreSession(encryptedSession);
    if (restored.encryptedSession) onRefreshed?.(restored.encryptedSession);

    if (!restored.ok) {
      throw new Error(restored.error || "Entre na sua conta online para usar os amigos.");
    }
    if (!restored.user?.id || !restored.session?.access_token) {
      throw new Error("Entre na sua conta online para usar os amigos.");
    }
    return operation(restored.session.access_token, restored.user);
  }

  const handle = (channel, operation) => {
    ipcMain.handle(channel, async (_event, encryptedSession, ...args) => {
      let refreshedSession = null;
      try {
        const data = await withSocialSession(
          encryptedSession,
          (accessToken, user) => operation(accessToken, user, ...args),
          session => { refreshedSession = session; }
        );

        return {
          ok: true,
          data,
          ...(refreshedSession ? { encryptedSession: refreshedSession } : {})
        };
      } catch (err) {
        console.error(`[Eclipse-7 Social] ${channel}:`, err);
        return {
          ok: false,
          error: err.message || "Erro ao executar operação social.",
          ...(refreshedSession ? { encryptedSession: refreshedSession } : {})
        };
      }
    });
  };

  handle("social:state", async (accessToken, user) => {
    await updateSocialPresence(accessToken, user.id);
    return socialStore.state(accessToken, user.id);
  });

  handle("social:presence", (accessToken, user, presence) =>
    socialStore.setPresence(accessToken, user.id, presence)
  );

  handle("social:heartbeat", (accessToken, user) =>
    socialStore.heartbeat(accessToken, user.id)
  );

  handle("social:request", (accessToken, user, code) =>
    socialStore.request(accessToken, user.id, code)
  );

  handle("social:respond", (accessToken, user, requestId, accept) =>
    socialStore.respond(accessToken, user.id, requestId, accept)
  );

  handle("social:messages", (accessToken, user, otherId) =>
    socialStore.messages(accessToken, user.id, otherId)
  );

  handle("social:send", (accessToken, user, otherId, body) =>
    socialStore.send(accessToken, user.id, otherId, body)
  );
}

let nextLauncherGameSessionId = 1;
const launcherGameSessions = new Set();
let launcherMinimizedForGame = false;
let gameLaunchQueue = Promise.resolve();

function serializeGameLaunch(operation) {
  const result = gameLaunchQueue.then(operation);
  gameLaunchQueue = result.catch(() => {});
  return result;
}

function createLauncherGameSession() {
  return { id: nextLauncherGameSessionId++, restoreTimer: null };
}

function createGameOverlaySession(session, details) {
  if (!session) return null;
  try {
    return gameOverlayManager.createSession({ id: session.id, ...details });
  } catch (_) {
    return null;
  }
}

function attachGameOverlay(session, pid, processName = null) {
  if (!session) return false;
  try {
    return gameOverlayManager.attachPid(session.id, pid, processName);
  } catch (_) {
    return false;
  }
}

function detachGameOverlay(session, pid) {
  if (!session) return 0;
  try {
    return gameOverlayManager.detachPid(session.id, pid);
  } catch (_) {
    return 0;
  }
}

function enableGameOverlayDiscovery(session) {
  if (!session) return false;
  try {
    return gameOverlayManager.enableDiscovery(session.id);
  } catch (_) {
    return false;
  }
}

function getGameEmulator(item, emulators = []) {
  if (!item || item.type === "steam") return null;
  const extension = path.extname(item.path).toLowerCase();
  return emulators.find(entry => entry.id === item.emulatorId) ||
    emulators.find(entry => Array.isArray(entry.supportedExtensions) && entry.supportedExtensions.some(ext =>
      String(ext).toLowerCase() === extension || String(ext).toLowerCase() === `.${extension.replace(/^\./, '')}`
    ));
}

function isPcsx2Game(item, emulators = []) {
  const emulator = getGameEmulator(item, emulators);
  return Boolean(emulator && emulatorManager.isPcsx2Emulator(emulator));
}

function gameProcessName(item, emulators = []) {
  if (!item || item.type === "steam") return null;
  if (item.type === "exe") return path.basename(item.path);
  const emulator = getGameEmulator(item, emulators);
  return path.basename(emulator?.executablePath || item.path);
}

function resolvePcsx2Executable() {
  const { emulators } = emulatorManager.loadEmulators(userDataPath());
  const configured = emulators.find(entry => emulatorManager.isPcsx2Emulator(entry));
  const candidates = [
    configured?.executablePath,
    ...pcsx2ExecutableCandidates(
      process.platform === "linux" ? app.getPath("home") : app.getPath("documents"),
      process.platform,
      process.env
    )
  ];

  for (const candidate of candidates) {
    if (!candidate) continue;
    const normalized = path.normalize(candidate);
    if (fs.existsSync(normalized)) return normalized;
  }
  return null;
}

function minimizeLauncherForGame(session) {
  if (!session || launcherGameSessions.has(session)) return;
  launcherGameSessions.add(session);
  if (!win || win.isDestroyed()) return;
  launcherMinimizedForGame = true;
  if (!win.isMinimized()) win.minimize();
}

function restoreLauncherIfNoGames(session) {
  if (session) {
    try { gameOverlayManager.stop(session.id); } catch (_) {}
    if (session.restoreTimer) {
      clearTimeout(session.restoreTimer);
      session.restoreTimer = null;
    }
    launcherGameSessions.delete(session);
  }
  if (launcherGameSessions.size || activeProcesses.size || steamMonitors.size) return;
  if (!win || win.isDestroyed() || !launcherMinimizedForGame) return;
  launcherMinimizedForGame = false;
  if (win.isMinimized()) win.restore();
  win.focus();
}

function scheduleLauncherRestoreFallback(session) {
  if (!session) return;
  if (session.restoreTimer) clearTimeout(session.restoreTimer);
  session.restoreTimer = setTimeout(() => restoreLauncherIfNoGames(session), 60000);
}

let nextGameIntroRequestId = 1;
let activeGameIntroRequest = null;
let gameIntroQueue = Promise.resolve();

function readGameEffectsSettings() {
  let settings = { ...effectsSettings.DEFAULT_SETTINGS };
  try {
    settings = effectsSettings.loadSettings(userDataPath());
  } catch (_) {}
  return settings;
}

function finishGameIntroRequest(requestId, options = {}) {
  const pending = activeGameIntroRequest;
  if (!pending || (requestId != null && pending.id !== requestId)) return;
  if (pending.timeout) clearTimeout(pending.timeout);
  activeGameIntroRequest = null;
  if (options.cancelRenderer && win && !win.isDestroyed()) {
    try {
      win.webContents.send("game:intro-cancel", { requestId: pending.id });
    } catch (_) {}
  }
  pending.resolve();
}

function requestGameIntro(assets) {
  const id = ++nextGameIntroRequestId;
  const run = gameIntroQueue.then(() => new Promise(resolve => {
    const request = { id, resolve, timeout: null };
    request.timeout = setTimeout(() => finishGameIntroRequest(id, { cancelRenderer: true }), 300000);
    activeGameIntroRequest = request;
    try {
      if (win && !win.isDestroyed() && win.isMinimized()) {
        win.restore();
        win.focus();
      }
    } catch (_) {}
    try {
      win.webContents.send("game:intro-request", { requestId: id, assets });
    } catch (_) {
      finishGameIntroRequest(id, { cancelRenderer: true });
    }
  }));
  gameIntroQueue = run.catch(() => {});
  return run;
}

async function canDisplayGameIntro() {
  if (!win || win.isDestroyed()) return false;
  try {
    return await win.webContents.executeJavaScript("Boolean(window.EclipseEffects)", true);
  } catch (_) {
    return false;
  }
}

async function prepareGameLaunch() {
  const settings = readGameEffectsSettings();
  const assets = gameEffectsAssets();
  if (settings.intro && await canDisplayGameIntro()) {
    gameOverlayManager.setSuspended(true);
    try {
      await requestGameIntro(assets);
    } finally {
      gameOverlayManager.setSuspended(false);
    }
  }
  return { settings, assets };
}

function gameEffectsAssets() {
  return {
    tv1: "effects/tvmold.png",
    tv2: "effects/tvmold%202.png",
    intro: "effects/introg.mp4"
  };
}

function sendGameEffectsStart(gameId, options = {}) {
  if (!win || win.isDestroyed()) return;
  if (options.external) {
    sendGameEffectsStop(gameId);
    return;
  }
  const settings = options.settings
    ? { ...options.settings }
    : readGameEffectsSettings();
  const assets = options.assets || gameEffectsAssets();
  const effectiveSettings = options.introPlayed ? { ...settings, intro: false } : settings;
  if (effectiveSettings.frame === "none" && !effectiveSettings.intro && !effectiveSettings.oldTv) {
    sendGameEffectsStop(gameId);
    return;
  }
  win.webContents.send("game:effects-start", {
    gameId: gameId || null,
    settings: effectiveSettings,
    assets,
    persistent: options.persistent !== false
  });
}

function sendGameEffectsStop(gameId) {
  if (!win || win.isDestroyed()) return;
  win.webContents.send("game:effects-stop", { gameId: gameId || null });
}

function recordGameSession(ud, gameId, elapsed, launcherSession) {
  const st = appState.ensureLoaded(ud);
  if (!st.gameData[gameId]) {
    st.gameData[gameId] = { playtime: 0, achievements: [], status: "nao-iniciado", favorite: false };
  }
  st.gameData[gameId].playtime = (Number(st.gameData[gameId].playtime) || 0) + elapsed;
  appState.saveNow(ud);
  if (win && !win.isDestroyed()) {
    win.webContents.send("game:session-ended", { gameId, elapsed });
    sendGameEffectsStop(gameId);
  }
  restoreLauncherIfNoGames(launcherSession);
}

function beginSteamMonitor(item, launcherSession) {
  const appId = resolveSteamAppId(item.path, item.steamAppId);
  const steamPath = steamService.detectSteamPath();
  if (!appId || !steamPath || steamMonitors.has(appId)) return null;
  const ud = userDataPath();
  const gameId = item.gameId || gameDataIdFromPath(item.path);
  const statsId = gameStats.generateGameId(item.path);
  const name = item.displayName || item.name || appId;
  let startedAt = 0;
  const stop = monitorSteamSession(path.join(steamPath, "logs", "gameprocess_log.txt"), appId, (event = {}) => {
    const pid = Number(event.pid) || null;
    if (pid) attachGameOverlay(launcherSession, pid);
    startedAt = Date.now();
    socialSteamGames.set(appId, name);
    gameStats.addOrUpdateGame(ud, { gameId: statsId, caminhoExe: item.path, nome: name });
    gameStats.startPlaytime(ud, statsId, -1);
  }, () => {
    socialSteamGames.delete(appId);
    gameStats.stopPlaytime(ud, statsId);
    const elapsed = startedAt ? Math.max(0, Math.floor((Date.now() - startedAt) / 1000)) : 0;
    recordGameSession(ud, gameId, elapsed, launcherSession);
  }, () => {
    steamMonitors.delete(appId);
    socialSteamGames.delete(appId);
    restoreLauncherIfNoGames(launcherSession);
  }, (event = {}) => {
    const pid = Number(event.pid) || null;
    if (pid) detachGameOverlay(launcherSession, pid);
  });
  steamMonitors.set(appId, stop);
  return stop;
}


function startProcessMonitor(pid, gameId, gameName, statsId = gameId, launcherSession) {
  const initialPid = Number(pid);
  if (!initialPid || !gameId || activeProcesses.has(initialPid)) return;

  const name = gameName || gameId;
  const sessionDataPath = userDataPath();
  const entry = {
    gameId,
    gameName: name,
    sessionDataPath,
    statsId,
    startMs: Date.now(),
    pid: initialPid
  };
  activeProcesses.set(initialPid, entry);

  console.log("[PROCESS START]", name);

  // 🎮 Discord Rich Presence
  console.log("🟢 CHAMANDO discordRPC.setGamePresence para:", name);
  discordRPC.setGamePresence(name);
  console.log("✅ CHAMADA FEITA COM SUCESSO!");

  let monitoredPid = initialPid;
  let deadSince = 0;
  let checking = false;
  // Dá dois ciclos para o poll descobrir um processo filho antes de encerrar a sessão.
  const exitGraceMs = 6000;

  const finish = () => {
    clearInterval(interval);
    const current = activeProcesses.get(initialPid);
    if (!current) return;
    activeProcesses.delete(initialPid);

    const elapsed = Math.floor((Date.now() - current.startMs) / 1000);
    console.log("[PROCESS END]", current.gameName, "Tempo:", elapsed);

    const ud = current.sessionDataPath;
    gameStats.stopPlaytime(ud, current.statsId);
    recordGameSession(ud, current.gameId, elapsed, launcherSession);

    // 🔴 Volta para presença do Launcher
    try {
      discordRPC.setLauncherPresence();
    } catch (_) {}
  };

  const interval = setInterval(async () => {
    if (checking) return;
    checking = true;
    try {
      let alive = false;
      try {
        process.kill(monitoredPid, 0);
        alive = true;
      } catch (_) {}
      if (alive) {
        deadSince = 0;
        return;
      }

      if (launcherSession && gameOverlayManager.hasSession(launcherSession.id)) {
        let activePid;
        try {
          activePid = await gameOverlayManager.getActiveGamePid(launcherSession.id);
        } catch (_) {
          // Win32 indisponível por um instante não significa que o jogo fechou.
          return;
        }

        if (activePid && activePid !== monitoredPid) {
          if (!attachGameOverlay(launcherSession, activePid)) return;
          monitoredPid = activePid;
          entry.pid = activePid;
          deadSince = 0;
          console.log("[PROCESS HANDOFF]", name, "PID:", activePid);
          return;
        }
        // Se o mesmo PID ainda aparecer em uma janela morta, permite o grace abaixo;
        // se um novo PID aparecer, o bloco anterior o adotará.
      }

      const now = Date.now();
      if (!deadSince) deadSince = now;
      if (now - deadSince < exitGraceMs) return;
      finish();
    } catch (error) {
      console.error("[PROCESS MONITOR]", error);
    } finally {
      checking = false;
    }
  }, 3000);
  // Atualiza Discord Rich Presence
  try {
  } catch (_) {}
}

let win;

/** Fechamento: após fade-out no renderer, permite destruir a janela. */
let sagileAllowWindowDestroy = false;
/** Timeout de segurança se o renderer não responder ao fade-out. */
let sagileCloseFadeForceTimer = null;

/** Caminho estável do userData (só confiável após app ready). */
let cachedUserDataRoot = null;

// Mantém o identificador usado pelo renderer para os dados do jogo.
function gameDataIdFromPath(filePath) {
  let encoded;
  try { encoded = btoa(filePath); }
  catch (_) { encoded = Buffer.from(filePath, 'utf8').toString('base64'); }
  return encoded.replace(/[^a-zA-Z0-9]/g, '').slice(0, 32);
}

function userDataRoot() {
  if (cachedUserDataRoot) return cachedUserDataRoot;
  try {
    // Agora todos os dados são salvos na pasta Documentos do usuário
    // Não usa mais AppData para que dados permaneçam mesmo ao desinstalar o launcher
    const documentsPath = app.getPath("documents");
    cachedUserDataRoot = path.normalize(path.join(documentsPath, "Eclipse-7 Launcher", "Data"));
  } catch (_) {
    cachedUserDataRoot = "";
  }
  return cachedUserDataRoot;
}

/**
 * Retorna o caminho de dados do perfil ativo.
 * Todos os IPCs devem usar esta função em vez de userDataRoot() diretamente.
 */
function userDataPath() {
  return profileManager.getActiveProfileDataPath(userDataRoot());
}

function registerPersistIpc() {
  ipcMain.on("persist:load-sync", (event) => {
    try {
      const ud = userDataPath();
      appState.ensureLoaded(ud);
      const st = appState.getPayloadForSync(ud);
      event.returnValue = {
        version: st.rendererStorage ? 3 : 3,
        rendererStorage: st.rendererStorage || {},
      };
    } catch (err) {
      console.warn("[persist] load-sync:", err.message);
      event.returnValue = { version: 3, rendererStorage: {} };
    }
  });

  ipcMain.handle("persist:flush-renderer", (_event, map) => {
    try {
      if (!map || typeof map !== "object") return { ok: false };
      appState.setRendererStorageFull(userDataPath(), /** @type {Record<string,string>} */ (map));
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.on("persist:flush-sync", (event, map) => {
    try {
      const ud = userDataPath();
      if (map && typeof map === "object") {
        appState.setRendererStorageFull(ud, /** @type {Record<string,string>} */ (map));
        appState.saveNow(ud);
      }
    } catch (err) {
      console.warn("[persist] flush-sync:", err.message);
    }
  });

  ipcMain.handle("persist:save-now", () => {
    try {
      appState.saveNow(userDataPath());
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });
}

function registerExtensionsIpc() {
  ipcMain.handle("ext:get-emulators", () => {
    try {
      const data = emulatorManager.loadEmulators(userDataPath());
      return { ok: true, data };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("ext:save-emulators", (_event, payload) => {
    try {
      const raw = payload && Array.isArray(payload.emulators) ? payload.emulators : [];
      emulatorManager.saveEmulators(userDataPath(), raw);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("ext:select-folder", async () => {
    const r = await dialog.showOpenDialog(win, { properties: ["openDirectory"] });
    if (r.canceled || !r.filePaths[0]) return { ok: false, canceled: true };
    return { ok: true, path: r.filePaths[0] };
  });

  ipcMain.handle("ext:select-executable", async () => {
    const options = { properties: ["openFile"] };
    if (process.platform !== "linux") {
      options.filters = [{ name: "Executável", extensions: executableExtensions(process.platform) }];
    }
    const r = await dialog.showOpenDialog(win, options);
    if (r.canceled || !r.filePaths[0]) return { ok: false, canceled: true };
    return { ok: true, path: r.filePaths[0] };
  });

  ipcMain.handle("ext:scan-folder", (_event, folderPath) => {
    try {
      if (!folderPath || typeof folderPath !== "string") {
        return { ok: false, error: "Pasta inválida." };
      }
      const result = scanner.scanAndMergeLibrary(userDataPath(), folderPath);
      return { ok: true, items: result.items, added: result.added, restored: result.restored, discovered: result.discovered };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("ext:scan-folder-shallow", (_event, folderPath) => {
    try {
      if (!folderPath || typeof folderPath !== "string") {
        return { ok: false, error: "Pasta inválida." };
      }
      const result = scanner.scanAndMergeLibraryShallow(userDataPath(), folderPath);
      return { ok: true, items: result.items, added: result.added, restored: result.restored, discovered: result.discovered };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("ext:find-executables", (_event, folderPath) => {
    try {
      if (!folderPath || typeof folderPath !== "string") return { ok: false, error: "Pasta inválida." };
      return { ok: true, items: scanner.scanFolderShallow(folderPath).filter(item => item.type === "exe") };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("ext:get-library", () => {
    try {
      const data = scanner.loadLibrary(userDataPath());
      return { ok: true, data };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("ext:launch-item", (_event, item) => serializeGameLaunch(async () => {
    const launcherSession = createLauncherGameSession();
    try {
      const steamItem = Boolean(item && (item.type === "steam" || isSteamPath(item.path)));
      if (!item || typeof item.path !== "string" || (!["rom", "exe", "steam"].includes(item.type) && !steamItem)) {
        return { ok: false, error: "Item inválido para execução." };
      }
      if (steamItem) {
        const canonicalPath = normalizeSteamUri(item.path);
        if (canonicalPath) item = { ...item, path: canonicalPath };
      }
      const steamAppId = steamItem ? resolveSteamAppId(item.path, item.steamAppId) : null;
      const { emulators } = emulatorManager.loadEmulators(userDataPath());
      const payload = {
        path: item.path,
        type: steamItem ? "steam" : item.type,
        name: item.displayName || item.name,
        emulatorId: typeof item.emulatorId === "string" ? item.emulatorId : undefined,
        steamAppId: steamAppId ?? undefined,
      };
      const launchEffects = await prepareGameLaunch();
      const steamGameName = item.displayName || item.name || item.title || null;
      const processName = steamItem
        ? (steamAppId ? `steam_app_${steamAppId}` : null)
        : gameProcessName(item, emulators);
      const pcsx2Game = !steamItem && item.type === "rom" && isPcsx2Game(item, emulators);
      let overlayActive = Boolean(createGameOverlaySession(launcherSession, {
        settings: launchEffects.settings,
        assets: launchEffects.assets,
        appId: steamAppId,
        gameName: (steamAppId || pcsx2Game) ? steamGameName : null,
        processName,
        discoverByProcess: pcsx2Game || steamItem,
        onTimeout: (steamAppId || pcsx2Game) ? () => {
          sendGameEffectsStop(item.gameId || gameDataIdFromPath(item.path));
          restoreLauncherIfNoGames(launcherSession);
        } : null
      }));
      let stopSteamMonitor = steamItem ? beginSteamMonitor(item, launcherSession) : null;
      let pid;
      let overlayDiscoveryActive = false;
      try {
        pid = await launchItem(payload, emulators);
        if (pid && !attachGameOverlay(launcherSession, pid, processName)) {
          gameOverlayManager.stop(launcherSession.id);
          overlayActive = false;
        }
        if (steamItem && !stopSteamMonitor) {
          stopSteamMonitor = beginSteamMonitor(item, launcherSession);
        }
      } catch (error) {
        stopSteamMonitor?.();
        sendGameEffectsStop(item.gameId);
        restoreLauncherIfNoGames(launcherSession);
        throw error;
      }
      if ((pcsx2Game || (steamItem && !stopSteamMonitor)) && overlayActive && !pid) {
        overlayDiscoveryActive = enableGameOverlayDiscovery(launcherSession);
        if (!overlayDiscoveryActive) {
          gameOverlayManager.stop(launcherSession.id);
          overlayActive = false;
        }
      }
      if (!pid && !stopSteamMonitor && overlayActive && !steamItem && !overlayDiscoveryActive) {
        gameOverlayManager.stop(launcherSession.id);
        overlayActive = false;
      }
      // Na Steam, a sessão pode estar aguardando a janela real mesmo sem PID
      // ou log. O timeout da descoberta cuida da limpeza se nada abrir.
      const hasGameMonitor = Boolean(pid || stopSteamMonitor || (steamAppId && overlayActive) || overlayDiscoveryActive);
      sendGameEffectsStart(item.gameId || gameDataIdFromPath(item.path), {
        persistent: hasGameMonitor,
        settings: launchEffects.settings,
        assets: launchEffects.assets,
        introPlayed: true,
        external: overlayActive
      });
      minimizeLauncherForGame(launcherSession);
      if (!hasGameMonitor) scheduleLauncherRestoreFallback(launcherSession);
      // Inicia monitoramento de tempo de jogo
      if (pid) {
        // Busca o nome real da biblioteca (o renderer pode não enviar displayName)
        let gameName = item.displayName || item.title || path.basename(item.path, path.extname(item.path));
        let gameId = item.gameId;
        try {
          const lib = scanner.loadLibrary(userDataPath());
          const libItem = lib.items.find(it => it.path === item.path);
          if (libItem) {
            gameName = libItem.displayName || libItem.title || gameName;
            if (!gameId) gameId = libItem.gameId || libItem.id;
          }
        } catch (_) {}
        if (!gameId) gameId = gameDataIdFromPath(item.path);
        console.log("[launch] pid=", pid, "gameId=", gameId, "gameName=", gameName);
        const statsId = gameStats.generateGameId(item.path);
        startProcessMonitor(pid, gameId, gameName, statsId, launcherSession);
        // Registra no sistema de estatísticas
        gameStats.addOrUpdateGame(userDataPath(), { gameId: statsId, caminhoExe: item.path, nome: gameName });
        gameStats.startPlaytime(userDataPath(), statsId, pid);
      }
      return { ok: true, pid: pid || null };
    } catch (err) {
      sendGameEffectsStop(item?.gameId);
      restoreLauncherIfNoGames(launcherSession);
      return { ok: false, error: err.message };
    }
  }));
}

function registerLibraryCoversIpc() {
  const ud = () => userDataPath();

  ipcMain.handle("lib:to-file-url", (_event, filePath) => {
    try {
      if (!filePath || typeof filePath !== "string" || !fs.existsSync(filePath)) {
        return { ok: false, error: "Arquivo não encontrado." };
      }
      return { ok: true, url: pathToFileURL(path.normalize(filePath)).href };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("lib:download-all-ps2-covers", async () => {
    try {
      const root = ud();
      const lib = scanner.loadLibrary(root);
      const items = lib.items.map((it) => ({ ...it }));
      let downloaded = 0;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (it.hidden || it.type !== "rom") continue;
        const ext = (it.extension || "").toLowerCase();
        if (![".iso", ".cue", ".bin", ".img", ".chd"].includes(ext)) continue;
        const serial =
          (it.serial && String(it.serial).trim()) ||
          ps2CoversService.guessSerialFromBasename(path.basename(it.path));
        if (!serial) continue;
        const dest = await ps2CoversService.downloadSerialCoverToUserData(root, serial);
        const next = scanner.normalizeLibraryItem({
          ...it,
          serial: (it.serial && String(it.serial).trim()) || serial,
          ...(dest ? { localCoverPath: dest } : {}),
        });
        if (next) items[i] = next;
        if (dest) downloaded += 1;
      }
      scanner.saveLibrary(root, items);
      return { ok: true, downloaded };
    } catch (err) {
      return { ok: false, error: err.message, downloaded: 0 };
    }
  });

  ipcMain.handle("lib:download-ps2-cover-for-path", async (_event, itemPath) => {
    try {
      if (!itemPath || typeof itemPath !== "string") {
        return { ok: false, error: "Caminho inválido.", downloaded: false };
      }
      const root = ud();
      const lib = scanner.loadLibrary(root);
      const it = lib.items.find((x) => scanner.libraryKey(x.path) === scanner.libraryKey(itemPath));
      if (!it) return { ok: false, error: "Jogo não encontrado na biblioteca.", downloaded: false };
      const serial =
        (it.serial && String(it.serial).trim()) ||
        ps2CoversService.guessSerialFromBasename(path.basename(it.path));
      if (!serial) {
        return {
          ok: false,
          error: "Não foi possível detectar o ID (serial) no nome do arquivo. Use «Alterar ID» no menu do jogo.",
          downloaded: false,
        };
      }
      const dest = await ps2CoversService.downloadSerialCoverToUserData(root, serial);
      scanner.patchLibraryItem(root, it.path, {
        serial: (it.serial && String(it.serial).trim()) || serial,
        ...(dest ? { localCoverPath: dest } : {}),
      });
      return { ok: true, downloaded: !!dest, serial };
    } catch (err) {
      return { ok: false, error: err.message, downloaded: false };
    }
  });

  ipcMain.handle("lib:patch-library-item", (_event, payload) => {
    try {
      const itemPath = payload && payload.itemPath;
      const patch = payload && payload.patch;
      if (!itemPath || typeof itemPath !== "string" || !patch || typeof patch !== "object") {
        return { ok: false, error: "Dados inválidos." };
      }
      return scanner.patchLibraryItem(ud(), itemPath, patch);
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  // Remove item da biblioteca E apaga capa local do disco
  ipcMain.handle("lib:remove-item", (_event, payload) => {
    try {
      const itemPath = payload && payload.itemPath;
      const localCoverPath = payload && payload.localCoverPath;
      if (!itemPath || typeof itemPath !== "string") return { ok: false, error: "Caminho inválido." };

      // Apaga capa local do disco se existir
      if (localCoverPath && typeof localCoverPath === "string") {
        try {
          if (fs.existsSync(localCoverPath)) {
            fs.unlinkSync(localCoverPath);
            console.log("[lib] Capa local apagada:", localCoverPath);
          }
        } catch (e) {
          console.warn("[lib] Não foi possível apagar capa:", e.message);
        }
      }

      // Marca como hidden no JSON
      const result = scanner.patchLibraryItem(ud(), itemPath, { hidden: true, localCoverPath: undefined });
      return result;
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("lib:rename-library-file", (_event, payload) => {
    try {
      const itemPath = payload && payload.itemPath;
      const newFilename = payload && payload.newFilename;
      if (!itemPath || typeof itemPath !== "string" || !newFilename || typeof newFilename !== "string") {
        return { ok: false, error: "Dados inválidos." };
      }
      if (!fs.existsSync(itemPath)) return { ok: false, error: "Arquivo não encontrado." };
      return scanner.renameLibraryFile(ud(), itemPath, newFilename);
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("lib:show-in-folder", (_event, itemPath) => {
    try {
      if (!itemPath || typeof itemPath !== "string" || !fs.existsSync(itemPath)) {
        return { ok: false, error: "Arquivo não encontrado." };
      }
      shell.showItemInFolder(path.normalize(itemPath));
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("lib:download-cover-from-url", async (_event, payload) => {
    try {
      const { url, itemPath } = payload || {};
      if (!url || typeof url !== "string") return { ok: false, error: "URL inválida." };
      
      // ✅ SALVA NA PASTA "Documentos\Eclipse-7 Covers" sempre que o usuário abrir o programa
      const documentsPath = app.getPath("documents");
      const dir  = path.join(documentsPath, "Eclipse-7 Covers");
      fs.mkdirSync(dir, { recursive: true });
      
      const safeBase = itemPath
        ? path.basename(itemPath, path.extname(itemPath)).replace(/[^a-zA-Z0-9_\-]/g, "_").slice(0, 50)
        : `cover_${Date.now()}`;
      const dest = path.join(dir, `${safeBase}_${Date.now()}.jpg`);
      const { downloadBinary } = require("./coversService");
      const ok = await downloadBinary(url, dest);
      if (!ok) return { ok: false, error: "Falha ao baixar imagem." };
      
      // Atualiza a biblioteca com o caminho local
      const pr = scanner.patchLibraryItem(userDataPath(), itemPath, { localCoverPath: path.normalize(dest) });
      
      return { ok: true, localCoverPath: dest };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("lib:pick-image-file", async () => {
    const r = await dialog.showOpenDialog(win, {
      properties: ["openFile"],
      filters: [{ name: "Imagem", extensions: ["jpg", "jpeg", "png", "webp"] }],
    });
    if (r.canceled || !r.filePaths[0]) return { ok: false, canceled: true };
    return { ok: true, path: r.filePaths[0] };
  });

  ipcMain.handle("lib:apply-custom-cover", (_event, payload) => {
    try {
      const itemPath = payload && payload.itemPath;
      const sourcePath = payload && payload.sourcePath;
      if (!itemPath || typeof itemPath !== "string" || !sourcePath || typeof sourcePath !== "string") {
        return { ok: false, error: "Dados inválidos." };
      }
      if (!fs.existsSync(sourcePath)) {
        return { ok: false, error: "Arquivo de imagem não encontrado." };
      }
      const root = ud();
      const dir = path.join(root, "ps2-custom-covers");
      fs.mkdirSync(dir, { recursive: true });
      let ext = path.extname(sourcePath).toLowerCase();
      if (![".jpg", ".jpeg", ".png", ".webp"].includes(ext)) ext = ".jpg";
      const dest = path.join(dir, `cover_${Date.now()}${ext}`);
      fs.copyFileSync(sourcePath, dest);
      const pr = scanner.patchLibraryItem(root, itemPath, { localCoverPath: path.normalize(dest) });
      if (!pr.ok) return pr;
      return { ok: true, localCoverPath: path.normalize(dest) };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

}
  // 🎮 Handler PCSX2 Launcher FINAL - FUNCIONANDO 100%
  ipcMain.handle("pcsx2:launch", (_event, isoPath) => serializeGameLaunch(async () => {
    const launcherSession = createLauncherGameSession();
    try {
      if (!isoPath || typeof isoPath !== "string") {
        return { ok: false, error: "Caminho do jogo ISO não informado." };
      }

      if (!fs.existsSync(isoPath)) {
        return { ok: false, error: "Arquivo ISO não encontrado no sistema." };
      }

      const pcsx2Exe = resolvePcsx2Executable();
      if (!pcsx2Exe) {
        return { ok: false, error: "PCSX2 não encontrado neste PC. Configure o caminho em Ferramentas → Extensões." };
      }

      // ✅ CORREÇÃO MAIS IMPORTANTE: Diretório de trabalho é OBRIGATÓRIO
      const diretorioPcsx2 = path.dirname(pcsx2Exe);
      const nomeJogo = path.basename(isoPath, path.extname(isoPath));
      const gameId = gameDataIdFromPath(isoPath);

      // Abre a ISO diretamente: nem todas as versões aceitam --fullboot.
      const launchEffects = await prepareGameLaunch();
      let overlayActive = Boolean(createGameOverlaySession(launcherSession, {
        settings: launchEffects.settings,
        assets: launchEffects.assets,
        processName: path.basename(pcsx2Exe),
        gameName: nomeJogo,
        discoverByProcess: true
      }));
      const processo = spawn(pcsx2Exe, [isoPath], {
        cwd: diretorioPcsx2,
        detached: true,
        stdio: "ignore",
        windowsHide: false
      });

      processo.unref();
      processo.once("error", () => {
        sendGameEffectsStop(gameId);
        restoreLauncherIfNoGames(launcherSession);
      });
      if (!processo.pid) {
        restoreLauncherIfNoGames(launcherSession);
        return { ok: false, error: "Não foi possível iniciar o PCSX2." };
      }
      if (!attachGameOverlay(launcherSession, processo.pid, path.basename(pcsx2Exe))) {
        gameOverlayManager.stop(launcherSession.id);
        overlayActive = false;
      }

      // Verifica se o processo realmente abriu
      setTimeout(() => {
        try {
          process.kill(processo.pid, 0);
          console.log(`[PCSX2] ✅ Jogo aberto com sucesso PID: ${processo.pid}`);
        } catch (e) {
          console.error("[PCSX2] ❌ Falha ao iniciar o emulador");
        }
      }, 1200);

      // Integra com sistema de tempo de jogo e Discord
      sendGameEffectsStart(gameId, {
        settings: launchEffects.settings,
        assets: launchEffects.assets,
        introPlayed: true,
        external: overlayActive
      });
      minimizeLauncherForGame(launcherSession);
      const statsId = gameStats.generateGameId(isoPath);
      startProcessMonitor(processo.pid, gameId, nomeJogo, statsId, launcherSession);
      gameStats.addOrUpdateGame(userDataPath(), { gameId: statsId, caminhoExe: isoPath, nome: nomeJogo });
      gameStats.startPlaytime(userDataPath(), statsId, processo.pid);

      return { ok: true, pid: processo.pid, emulator: pcsx2Exe };
    } catch (err) {
      console.error("[PCSX2] ERRO:", err);
      restoreLauncherIfNoGames(launcherSession);
      return { ok: false, error: err.message };
    }
  }));

ipcMain.handle("open-pcsx2", (_event, isoPath) => serializeGameLaunch(async () => {
  const launcherSession = createLauncherGameSession();
  try {
    // ✅ Verifica se o ISO existe
    if (!fs.existsSync(isoPath)) {
      console.error("ISO não encontrado:", isoPath);
      return { ok: false, error: "ISO não encontrado." };
    }

    const pcsx2Path = resolvePcsx2Executable();
    if (!pcsx2Path) {
      return { ok: false, error: "PCSX2 não encontrado neste PC. Configure o caminho em Ferramentas → Extensões." };
    }
    const cwd = path.dirname(pcsx2Path);

    console.log("[PCSX2] Abrindo:", pcsx2Path, isoPath);

    // ✅ Executa PCSX2 com o ISO e acompanha os efeitos da sessão
    const gameId = gameDataIdFromPath(isoPath);
    const nomeJogo = path.basename(isoPath, path.extname(isoPath));
    const launchEffects = await prepareGameLaunch();
    let overlayActive = Boolean(createGameOverlaySession(launcherSession, {
      settings: launchEffects.settings,
      assets: launchEffects.assets,
      processName: path.basename(pcsx2Path),
      gameName: nomeJogo,
      discoverByProcess: true
    }));
    const endSession = () => {
      sendGameEffectsStop(gameId);
      restoreLauncherIfNoGames(launcherSession);
    };
    const processo = spawn(pcsx2Path, [isoPath], {
      cwd,
      detached: true,
      stdio: "ignore",
      windowsHide: false
    });
    processo.unref();
    processo.once("error", endSession);

    if (!processo.pid) {
      endSession();
      return { ok: false, error: "Não foi possível iniciar o PCSX2." };
    }
    if (!attachGameOverlay(launcherSession, processo.pid, path.basename(pcsx2Path))) {
      gameOverlayManager.stop(launcherSession.id);
      overlayActive = false;
    }
    sendGameEffectsStart(gameId, {
      settings: launchEffects.settings,
      assets: launchEffects.assets,
      introPlayed: true,
      external: overlayActive
    });
    minimizeLauncherForGame(launcherSession);

    const statsId = gameStats.generateGameId(isoPath);
    startProcessMonitor(processo.pid, gameId, nomeJogo, statsId, launcherSession);
    gameStats.addOrUpdateGame(userDataPath(), { gameId: statsId, caminhoExe: isoPath, nome: nomeJogo });
    gameStats.startPlaytime(userDataPath(), statsId, processo.pid);

    return { ok: true, pid: processo.pid, emulator: pcsx2Path };
  } catch (err) {
    console.error("[PCSX2] Falha:", err.message);
    restoreLauncherIfNoGames(launcherSession);
    return { ok: false, error: err.message };
  }
}));

function registerGameDataIpc() {
  const ud = () => userDataPath();

  ipcMain.handle("app:pick-game-file", async (_event, kind) => {
    try {
      const options = {
        properties: ["openFile"],
        ...(kind === "iso" ? { filters: [{ name: "Discos", extensions: ["iso", "bin", "cue"] }] } : {})
      };
      const result = await dialog.showOpenDialog(win, options);
      if (result.canceled || !result.filePaths[0]) return { ok: false, canceled: true };
      return { ok: true, path: result.filePaths[0] };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  // ===== COVERS DOWNLOAD =====
  ipcMain.handle("covers:download", async (_event, payload) => {
    try {
      const { platform, onlyMissing } = payload || {};
      if (!platform) return { ok: false, error: "Plataforma não informada." };

      const root = ud();
      const lib = scanner.loadLibrary(root);

      const result = await coversService.downloadCoversForPlatform({
        userDataRoot: root,
        items: lib.items,
        platform,
        onlyMissing: onlyMissing !== false,
        onProgress: (current, total, title) => {
          if (win && !win.isDestroyed()) {
            win.webContents.send("covers:progress", { current, total, title });
          }
        },
      });

      // Atualiza localCoverPath na biblioteca para os que baixaram
      for (const r of result.results) {
        if (r.coverPath) {
          scanner.patchLibraryItem(root, r.path, { localCoverPath: r.coverPath });
        }
      }

      return { ok: true, ...result };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("covers:get-platforms", () => {
    return { ok: true, platforms: coversService.PLATFORM_MAP };
  });

  ipcMain.handle("covers:count-by-platform", (_event, platform) => {
    try {
      const root = ud();
      const lib = scanner.loadLibrary(root);
      const targets = coversService.filterByPlatform(lib.items, platform);
      const missing = targets.filter((it) => {
        if (!it.localCoverPath) return true;
        try { return !fs.existsSync(it.localCoverPath) || fs.statSync(it.localCoverPath).size <= 500; } catch (_) { return true; }
      });
      return { ok: true, total: targets.length, missing: missing.length };
    } catch (err) {
      return { ok: false, error: err.message, total: 0, missing: 0 };
    }
  });

  // ===== GAMEDATA =====

  ipcMain.handle("gamedata:get", () => {
    try {
      const st = appState.ensureLoaded(ud());
      return { ok: true, data: st.gameData || {} };
    } catch (err) {
      return { ok: false, error: err.message, data: {} };
    }
  });

  ipcMain.handle("gamedata:set", (_event, payload) => {
    try {
      const st = appState.ensureLoaded(ud());
      if (!st.gameData) st.gameData = {};
      const { gameId, patch } = payload || {};
      if (!gameId || typeof patch !== "object") return { ok: false, error: "Dados inválidos." };
      st.gameData[gameId] = Object.assign(st.gameData[gameId] || { playtime: 0, achievements: [], status: "nao-iniciado", favorite: false }, patch);
      appState.saveNow(ud());
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("gamedata:reset", () => {
    try {
      const st = appState.ensureLoaded(ud());
      st.gameData = {};
      appState.saveNow(ud());
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("app:is-dev", () => ({ isDev }));

  ipcMain.handle("app:get-version", () => {
    try {
      const pkgPath = path.join(__dirname, "package.json");
      const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
      return { ok: true, version: pkg.version || "1.0.0" };
    } catch (_) {
      return { ok: true, version: "1.0.0" };
    }
  });

  ipcMain.handle("app:pick-video", async () => {
    const r = await dialog.showOpenDialog(win, {
      properties: ["openFile"],
      filters: [{ name: "Vídeo", extensions: ["mp4", "webm", "ogg", "mkv", "avi"] }],
    });
    if (r.canceled || !r.filePaths[0]) return { ok: false, canceled: true };
    return { ok: true, path: r.filePaths[0] };
  });

  ipcMain.handle("app:pick-plugin", async () => {
    const r = await dialog.showOpenDialog(win, {
      properties: ["openFile"],
      filters: [{ name: "Plugin (Script)", extensions: ["js"] }],
    });
    if (r.canceled || !r.filePaths[0]) return { ok: false, canceled: true };
    return { ok: true, path: r.filePaths[0] };
  });
}

function registerRetroAchievementsIpc() {
  ipcMain.handle("ra:resolve-covers", async (_event, payload) => {
    const apiKey = payload && typeof payload.apiKey === "string" ? payload.apiKey.trim() : "";
    const items = payload && Array.isArray(payload.items) ? payload.items : [];
    const covers = {};
    if (!apiKey || !items.length) {
      return { ok: true, covers };
    }
    const ud = userDataPath();
    for (const it of items) {
      if (!it || typeof it.path !== "string") continue;
      const base = path.basename(it.path, path.extname(it.path));
      try {
        const u = await retroAchievementsService.resolveCoverForTitle(ud, base, apiKey);
        if (u) covers[it.path] = u;
      } catch (err) {
        console.warn("[RA] Capa ignorada:", it.path, err.message);
      }
    }
    return { ok: true, covers };
  });

  ipcMain.handle("ra:get-recent-achievements", async (_event, payload) => {
    try {
      const username = payload && typeof payload.username === "string" ? payload.username.trim() : "";
      const apiKey = payload && typeof payload.apiKey === "string" ? payload.apiKey.trim() : "";
      const minutes = payload && Number.isFinite(Number(payload.minutes)) ? Number(payload.minutes) : 10080;
      if (!username || !apiKey) {
        return { ok: false, error: "Informe usuário e Web API Key do RetroAchievements nas Configurações.", items: [] };
      }
      const items = await retroAchievementsService.fetchUserRecentAchievements(username, apiKey, minutes);
      return { ok: true, items };
    } catch (err) {
      return { ok: false, error: err.message, items: [] };
    }
  });
}

ipcMain.on("sagile:fade-out-complete", () => {
  if (sagileCloseFadeForceTimer) {
    clearTimeout(sagileCloseFadeForceTimer);
    sagileCloseFadeForceTimer = null;
  }
  sagileAllowWindowDestroy = true;
  if (win && !win.isDestroyed()) {
    win.destroy();
  }
});

function registerUpdaterIpc() {
  // Configura o autoUpdater
  autoUpdater.autoDownload = false;       // não baixa sozinho, pergunta ao usuário
  autoUpdater.autoInstallOnAppQuit = true; // instala ao fechar se já baixou

  // Repassa eventos do updater para o renderer
  autoUpdater.on("checking-for-update", () => {
    if (win && !win.isDestroyed()) win.webContents.send("updater:status", { event: "checking" });
  });

  autoUpdater.on("update-available", (info) => {
    if (win && !win.isDestroyed()) win.webContents.send("updater:status", { event: "available", version: info.version, releaseNotes: info.releaseNotes || "" });
  });

  autoUpdater.on("update-not-available", () => {
    if (win && !win.isDestroyed()) win.webContents.send("updater:status", { event: "not-available" });
  });

  autoUpdater.on("download-progress", (progress) => {
    if (win && !win.isDestroyed()) win.webContents.send("updater:status", {
      event: "progress",
      percent: Math.round(progress.percent),
      transferred: progress.transferred,
      total: progress.total,
      bytesPerSecond: progress.bytesPerSecond,
    });
  });

  autoUpdater.on("update-downloaded", (info) => {
    if (win && !win.isDestroyed()) win.webContents.send("updater:status", { event: "downloaded", version: info.version });
  });

  autoUpdater.on("error", (err) => {
    const msg = err ? err.message : "Erro desconhecido";
    console.error("[updater] Erro:", msg);
    if (win && !win.isDestroyed()) win.webContents.send("updater:status", { event: "error", message: msg });
  });

  // IPCs chamados pelo renderer
  ipcMain.handle("updater:check", async () => {
    try {
      if (!app.isPackaged) {
        return { ok: true, dev: true };
      }
      await autoUpdater.checkForUpdates();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("updater:download", async () => {
    try {
      await autoUpdater.downloadUpdate();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("updater:install", () => {
    try {
      autoUpdater.quitAndInstall(false, true);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });
}

function registerMetadataIpc() {
  function loadSavedKeys() {
    try {
      const root = userDataRoot();
      if (!root) return; // ainda não inicializado
      const keys = keysStore.loadKeys(root);
      metadataService.setApiKeys(keys);
    } catch (_) {}
  }

  ipcMain.handle("metadata:search", async (_event, rawName) => {
    try {
      loadSavedKeys();
      if (!rawName || typeof rawName !== "string") return { ok: false, error: "Nome inválido." };
      const result = await metadataService.searchMetadata(rawName);
      return { ok: true, ...result };
    } catch (err) {
      return { ok: false, error: err.message, results: [], normalized: "" };
    }
  });

  ipcMain.handle("metadata:details", async (_event, item) => {
    try {
      if (!item) return { ok: false, error: "Item inválido." };
      const result = await metadataService.fetchDetails(item);
      return { ok: true, data: result };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  // Salva keys no keysStore — renderer envia os valores, main salva e descarta
  ipcMain.handle("metadata:save-keys", (_event, keys) => {
    try {
      if (!keys || typeof keys !== "object") return { ok: false, error: "Dados inválidos." };
      keysStore.saveKeys(userDataRoot(), keys);
      loadSavedKeys(); // aplica imediatamente
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  // Retorna APENAS status booleano — nunca os valores reais
  ipcMain.handle("metadata:get-keys-status", () => {
    try {
      return { ok: true, ...keysStore.getKeysStatus(userDataRoot()) };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("metadata:batch-download", async (_event, payload) => {
    try {
      // Carrega keys da raiz global (não do perfil)
      const keys = keysStore.loadKeys(userDataRoot());
      metadataService.setApiKeys(keys);
      console.log("[metadata:batch] Keys:", {
        igdb: !!(keys.igdbClientId && keys.igdbClientSecret),
        rawg: !!keys.rawg,
      });

      const { onlyMissing = true } = payload || {};
      const root = userDataPath();
      const lib  = scanner.loadLibrary(root);
      const targets = lib.items.filter(it => !it.hidden);

      console.log(`[metadata:batch] ${targets.length} jogo(s), onlyMissing=${onlyMissing}`);

      let found = 0, skipped = 0, failed = 0;

      for (let i = 0; i < targets.length; i++) {
        const it = targets[i];
        const rawTitle = it.displayName || it.title || path.basename(it.path, path.extname(it.path));

        if (win && !win.isDestroyed()) {
          win.webContents.send("metadata:batch-progress", {
            current: i + 1, total: targets.length, title: rawTitle, status: "searching",
          });
        }

        // Pula se já tem capa E nome
        if (onlyMissing) {
          const hasCover = it.localCoverPath && (() => {
            try { return fs.existsSync(it.localCoverPath) && fs.statSync(it.localCoverPath).size > 500; }
            catch(_) { return false; }
          })();
          if (hasCover && (it.displayName || it.title)) {
            skipped++;
            continue;
          }
        }

        try {
          // Detecta plataforma pelo tipo/extensão para filtrar no IGDB
          const ext = (it.extension || '').toLowerCase();
          const PS2_EXTS = new Set([".iso", ".bin", ".cue", ".chd", ".img"]);
          const PS1_EXTS = new Set([".iso", ".bin", ".cue", ".img"]);
          const GCN_EXTS = new Set([".iso", ".gcm", ".rvz", ".wbfs"]);
          const GBA_EXTS = new Set([".gba"]);
          const NDS_EXTS = new Set([".nds"]);
          // Prioridade: se for ROM, tenta detectar; se for .exe, sem filtro
          let platformId = null;
          if (it.type === 'rom') {
            if (GBA_EXTS.has(ext))       platformId = 24;  // GBA
            else if (NDS_EXTS.has(ext))  platformId = 20;  // NDS
            else if (GCN_EXTS.has(ext))  platformId = 21;  // GameCube
            else if (PS2_EXTS.has(ext))  platformId = 8;   // PS2
            else if (PS1_EXTS.has(ext))  platformId = 7;   // PS1
          }

          const result = await metadataService.searchMetadata(rawTitle, platformId);

          if (!result.results.length) {
            console.log(`[metadata:batch] Não encontrado: "${rawTitle}" (normalizado: "${result.normalized}")`);
            failed++;
            if (win && !win.isDestroyed()) {
              win.webContents.send("metadata:batch-progress", {
                current: i + 1, total: targets.length, title: rawTitle, status: "failed",
              });
            }
            continue;
          }

          let best = metadataService.pickBestResult(result.results, result.normalized);

          // Rejeita resultado se a similaridade for muito baixa (evita capas erradas)
          const similarity = metadataService.titleSimilarity(best.title, result.normalized);
          if (similarity < 0.3) {
            console.log(`[metadata:batch] Rejeitado "${best.title}" para "${result.normalized}" (score=${similarity.toFixed(2)} < 0.3)`);
            failed++;
            if (win && !win.isDestroyed()) {
              win.webContents.send("metadata:batch-progress", {
                current: i + 1, total: targets.length, title: rawTitle, status: "failed",
              });
            }
            continue;
          }

          best = await metadataService.fetchDetails(best);

          const patch = {};
          // Título: preserva sempre o nome original do arquivo/biblioteca
          // Só preenche se o item ainda não tem nenhum nome definido
          if (!it.displayName && !it.title && best.title) {
            patch.displayName = best.title;
            patch.title = best.title;
          }

          if (best.cover) {
            const coversDir = path.join(root, "covers");
            fs.mkdirSync(coversDir, { recursive: true });
            const safeBase = path.basename(it.path, path.extname(it.path))
              .replace(/[^a-zA-Z0-9_\-]/g, "_").slice(0, 50);
            const destPath = path.join(coversDir, `${safeBase}_${Date.now()}.jpg`);
            const { downloadBinary } = require("./coversService");
            const ok = await downloadBinary(best.cover, destPath).catch(() => false);
            if (ok) patch.localCoverPath = destPath;
          }

          const { gameIdFromPath: getLegacyGameId } = require("./coversService");
          const gameId = gameDataIdFromPath(it.path);
          const legacyGameId = getLegacyGameId(it.path);
          const st = appState.ensureLoaded(root);
          if (!st.gameData) st.gameData = {};
          if (!st.gameData[gameId]) {
            const previous = st.gameData[legacyGameId] || {};
            st.gameData[gameId] = {
              ...previous,
              playtime: Number(previous.playtime) || 0,
              achievements: previous.achievements || [],
              status: previous.status || "nao-iniciado",
              favorite: previous.favorite === true
            };
          }
          if (best.description) st.gameData[gameId].description = best.description;
          if (best.genre)       st.gameData[gameId].genre       = best.genre;
          if (best.releaseDate) st.gameData[gameId].releaseDate = best.releaseDate;
          if (best.rating)      st.gameData[gameId].rating      = best.rating;
          if (best.ageRating)   st.gameData[gameId].ageRating   = best.ageRating;
          if (best.platform)    st.gameData[gameId].platform    = best.platform;
          if (best.developer)   st.gameData[gameId].developer   = best.developer;

          if (Object.keys(patch).length) scanner.patchLibraryItem(root, it.path, patch);
          appState.saveNow(root);
          found++;

          if (win && !win.isDestroyed()) {
            win.webContents.send("metadata:batch-progress", {
              current: i + 1, total: targets.length,
              title: best.title || rawTitle, status: "ok",
            });
          }
        } catch (err) {
          console.warn(`[metadata:batch] Erro em "${rawTitle}":`, err.message);
          failed++;
        }

        await new Promise(r => setTimeout(r, 400));
      }

      console.log(`[metadata:batch] Concluído: found=${found} skipped=${skipped} failed=${failed}`);
      return { ok: true, found, skipped, failed, total: targets.length };
    } catch (err) {
      console.error("[metadata:batch] Erro geral:", err.message);
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("metadata:validate-key", async (_event, payload) => {
    try {
      const { api, keys } = payload || {};
      if (!api || !keys) return { ok: false, error: "Parâmetros inválidos." };
      const result = await metadataService.validateApiKey(api, keys);
      return { ok: true, ...result };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  // Mantido por compatibilidade — agora retorna apenas status
  ipcMain.handle("metadata:get-keys", () => {
    try {
      return { ok: true, ...keysStore.getKeysStatus(userDataRoot()) };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });
}

function registerProfileIpc() {
  const root = () => userDataRoot();

  ipcMain.handle("profile:list", () => {
    try { return { ok: true, ...profileManager.listProfiles(root()) }; }
    catch (err) { return { ok: false, error: err.message, profiles: [], activeProfileId: null }; }
  });

  ipcMain.handle("profile:create", (_event, opts) => {
    try {
      const profile = profileManager.createProfile(root(), opts || {});
      return { ok: true, profile };
    } catch (err) { return { ok: false, error: err.message }; }
  });

  ipcMain.handle("profile:set-active", (_event, profileId) => {
    try {
      const profile = profileManager.setActiveProfile(root(), profileId);
      socialProfileId = profile.id;
      // Limpa cache do appState para o novo perfil ser carregado
      appState.ensureLoaded(userDataPath());
      applyCurrentDisplaySettings();
      if (win && !win.isDestroyed()) {
        win.webContents.send("profile:changed", { profile, dataPath: userDataPath() });
      }
      return { ok: true, profile };
    } catch (err) { return { ok: false, error: err.message }; }
  });

  ipcMain.handle("profile:get-active", () => {
    try {
      const profile = profileManager.getActiveProfile(root());
      return { ok: true, profile };
    } catch (err) { return { ok: false, error: err.message, profile: null }; }
  });

  ipcMain.handle("profile:rename", (_event, { profileId, newName }) => {
    try {
      const profile = profileManager.renameProfile(root(), profileId, newName);
      return { ok: true, profile };
    } catch (err) { return { ok: false, error: err.message }; }
  });

  ipcMain.handle("profile:update-avatar", (_event, { profileId, avatar }) => {
    try {
      const profile = profileManager.updateProfileAvatar(root(), profileId, avatar);
      return { ok: true, profile };
    } catch (err) { return { ok: false, error: err.message }; }
  });

  ipcMain.handle("profile:delete", (_event, profileId) => {
    try {
      const result = profileManager.deleteProfile(root(), profileId);
      return { ok: true, ...result };
    } catch (err) { return { ok: false, error: err.message }; }
  });
}

function registerScreenshotIpc() {
  const { desktopCapturer } = require("electron");

  ipcMain.handle("screenshot:capture", async () => {
    try {
      const root = userDataPath();
      const dir = path.join(root, "screenshots");
      fs.mkdirSync(dir, { recursive: true });

      const sources = await desktopCapturer.getSources({
        types: ["screen"],
        thumbnailSize: { width: 1920, height: 1080 },
      });
      if (!sources.length) return { ok: false, error: "Nenhuma tela encontrada." };

      const img = sources[0].thumbnail;
      const filename = `screenshot_${Date.now()}.png`;
      const dest = path.join(dir, filename);
      fs.writeFileSync(dest, img.toPNG());
      return { ok: true, path: dest, filename };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("screenshot:list", () => {
    try {
      const dir = path.join(userDataPath(), "screenshots");
      if (!fs.existsSync(dir)) return { ok: true, items: [] };
      const files = fs.readdirSync(dir)
        .filter(f => f.endsWith(".png"))
        .sort()
        .reverse()
        .map(f => ({ filename: f, path: path.join(dir, f) }));
      return { ok: true, items: files };
    } catch (err) {
      return { ok: false, error: err.message, items: [] };
    }
  });

  ipcMain.handle("screenshot:delete", (_event, filePath) => {
    try {
      if (!filePath || typeof filePath !== "string") return { ok: false, error: "Caminho inválido." };
      const dir = path.normalize(path.join(userDataPath(), "screenshots"));
      const target = path.normalize(filePath);
      if (!target.startsWith(dir)) return { ok: false, error: "Acesso negado." };
      if (fs.existsSync(target)) fs.unlinkSync(target);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });
}

async function requestGameExit(sessionId) {
  if (!gameOverlayManager.hasSession(sessionId)) {
    return { ok: false, error: "Sessão de jogo não encontrada." };
  }

  const options = {
    type: "warning",
    title: "Sair do jogo",
    message: "Deseja realmente sair do jogo?",
    detail: "O jogo será fechado após a confirmação.",
    buttons: ["Cancelar", "Sair do jogo"],
    defaultId: 0,
    cancelId: 0,
    noLink: true
  };
  const owner = gameOverlayManager.getExitButtonWindow?.(sessionId);
  const { response } = owner
    ? await dialog.showMessageBox(owner, options)
    : await dialog.showMessageBox(options);
  if (response !== 1) return { ok: false, canceled: true };

  const result = await gameOverlayManager.exitSession(sessionId);
  // WM_CLOSE é apenas uma solicitação: o processo pode continuar aberto.
  // O monitoramento normal faz a limpeza; no fallback forçado podemos restaurar
  // o launcher imediatamente, pois o processo já foi sinalizado para encerrar.
  if (result.ok && result.forced === true) {
    const session = [...launcherGameSessions].find(item => String(item.id) === String(sessionId));
    if (session) restoreLauncherIfNoGames(session);
  }
  return result;
}

function registerEffectsIpc() {
  ipcMain.handle("game-exit:request", async (_event, sessionId) => {
    try {
      return await requestGameExit(sessionId);
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("game:intro-finished", (_event, requestId) => {
    finishGameIntroRequest(requestId);
    return { ok: true };
  });

  ipcMain.handle("effects:get-settings", () => {
    try {
      return { ok: true, settings: effectsSettings.loadSettings(userDataPath()) };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("effects:set-settings", (_event, settings) => {
    try {
      return { ok: true, settings: effectsSettings.saveSettings(userDataPath(), settings) };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });
}

function applyCurrentDisplaySettings(options = {}) {
  if (!win || win.isDestroyed()) return null;
  const settings = displaySettings.loadSettings(userDataPath());
  return displaySettings.applyToWindow(win, settings, options);
}

function registerWindowIpc() {
  ipcMain.handle("window:get-display-settings", () => {
    try {
      return { ok: true, settings: displaySettings.loadSettings(userDataPath()) };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("window:set-resolution", (_event, value) => {
    try {
      const resolution = displaySettings.parseResolution(value);
      if (!resolution) return { ok: false, error: "Resolução inválida." };
      if (!win || win.isDestroyed()) return { ok: false, error: "Janela não disponível." };

      const current = displaySettings.loadSettings(userDataPath());
      const candidate = displaySettings.normalizeSettings({ ...current, resolution });
      displaySettings.applyToWindow(win, candidate, { resize: true, exitFullscreen: true });
      const settings = displaySettings.saveSettings(userDataPath(), candidate);
      return { ok: true, settings };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("window:set-scale", (_event, value) => {
    try {
      const scale = displaySettings.parseScale(value);
      if (scale === null) return { ok: false, error: "Escala inválida." };
      if (!win || win.isDestroyed()) return { ok: false, error: "Janela não disponível." };

      const current = displaySettings.loadSettings(userDataPath());
      const candidate = displaySettings.normalizeSettings({ ...current, scale });
      displaySettings.applyToWindow(win, candidate, { resize: false });
      const settings = displaySettings.saveSettings(userDataPath(), candidate);
      return { ok: true, settings };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });
}

function registerSteamIpc() {
  ipcMain.handle("steam:import", async () => {
    try {
      return await steamService.importSteamGames(userDataPath(), () => {
        if (win && !win.isDestroyed()) win.webContents.send("library:updated");
      });
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("steam:detect", () => {
    try {
      const steamPath = steamService.detectSteamPath();
      if (!steamPath) {
        return { ok: false, error: "Steam não encontrada" };
      }
      return { ok: true, path: steamPath };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  // ✅ STEAMGRIDDB API BUSCA POR NOME (SEM APPID)
  ipcMain.handle("steamgriddb:search", async (_event, gameName) => {
    try {
      if (!gameName || typeof gameName !== "string" || gameName.trim().length < 2) {
        return { ok: false, error: "Nome do jogo inválido" };
      }
      
      const result = await steamGridDBService.getSteamGridDBImages(gameName.trim());
      return { ok: true, data: result };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  // Alterações passam pelo estado em memória para preservar gravações pendentes.
  ipcMain.handle("game:remove-directly", (_event, gameIdOrPath) => {
    try {
      return scanner.removeLibraryItem(userDataPath(), gameIdOrPath);
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("library:clear-scanned", () => {
    try {
      const ud = userDataPath();
      const state = appState.ensureLoaded(ud);
      const removed = state.library.items.length;
      state.library.items = [];
      appState.saveNow(ud);
      return { ok: true, removed };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("library:remove-all", () => {
    try {
      const ud = userDataPath();
      const state = appState.ensureLoaded(ud);
      const removed = state.library.items.length;
      state.library.items = [];
      appState.saveNow(ud);
      return { ok: true, removed };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });
}

function registerGameStatsIpc() {
  ipcMain.handle("gamestats:add-game", (_event, gameData) => {
    try {
      const game = gameStats.addOrUpdateGame(userDataPath(), gameData);
      return { ok: true, game };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("gamestats:add-tag", (_event, { gameId, tag }) => {
    try {
      const result = gameStats.addTag(userDataPath(), gameId, tag);
      return { ok: result };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("gamestats:remove-tag", (_event, { gameId, tag }) => {
    try {
      const result = gameStats.removeTag(userDataPath(), gameId, tag);
      return { ok: result };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("gamestats:get-recent", () => {
    try {
      const games = gameStats.getRecent(userDataPath());
      return { ok: true, games };
    } catch (err) {
      return { ok: false, error: err.message, games: [] };
    }
  });

  ipcMain.handle("gamestats:get-most-played", () => {
    try {
      const games = gameStats.getMostPlayed(userDataPath());
      return { ok: true, games };
    } catch (err) {
      return { ok: false, error: err.message, games: [] };
    }
  });

  ipcMain.handle("gamestats:get-multiplayer", () => {
    try {
      const games = gameStats.getMultiplayer(userDataPath());
      return { ok: true, games };
    } catch (err) {
      return { ok: false, error: err.message, games: [] };
    }
  });

  ipcMain.handle("gamestats:get-stats", () => {
    try {
      const stats = gameStats.getStats(userDataPath());
      return { ok: true, stats };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("gamestats:get-all", () => {
    try {
      const data = gameStats.loadGameStats(userDataPath());
      return { ok: true, data };
    } catch (err) {
      return { ok: false, error: err.message, data: {} };
    }
  });
}

function registerRecordingIpc() {
  ipcMain.handle("recording:save", (_event, payload) => {
    try {
      const { buffer, filename } = payload || {};
      if (!buffer || !filename) return { ok: false, error: "Dados inválidos." };
      const dir = path.join(userDataPath(), "recordings");
      fs.mkdirSync(dir, { recursive: true });
      const dest = path.join(dir, filename);
      fs.writeFileSync(dest, Buffer.from(buffer));
      return { ok: true, path: dest, filename };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("recording:list", () => {
    try {
      const dir = path.join(userDataPath(), "recordings");
      if (!fs.existsSync(dir)) return { ok: true, items: [] };
      const files = fs.readdirSync(dir)
        .filter(f => f.endsWith(".webm"))
        .sort()
        .reverse()
        .map(f => ({ filename: f, path: path.join(dir, f) }));
      return { ok: true, items: files };
    } catch (err) {
      return { ok: false, error: err.message, items: [] };
    }
  });

  ipcMain.handle("recording:delete", (_event, filePath) => {
    try {
      if (!filePath || typeof filePath !== "string") return { ok: false, error: "Caminho inválido." };
      const dir = path.normalize(path.join(userDataPath(), "recordings"));
      const target = path.normalize(filePath);
      if (!target.startsWith(dir)) return { ok: false, error: "Acesso negado." };
      if (fs.existsSync(target)) fs.unlinkSync(target);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });
}

function registerAuthIpc() {
  // Cadastro de novo usuário
  ipcMain.handle("auth:sign-up", async (_event, { email, password, nickname }) => {
    try {
      if (!email || !password) {
        return { ok: false, error: "E-mail e senha são obrigatórios." };
      }
      const result = await supabaseAuth.signUp(email, password, nickname);
      return result;
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  // Login com email e senha
  ipcMain.handle("auth:sign-in", async (_event, { email, password }) => {
    try {
      if (!email || !password) {
        return { ok: false, error: "E-mail e senha são obrigatórios." };
      }
      const result = await supabaseAuth.signIn(email, password);
      return result;
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  // Logout

ipcMain.handle("auth:sign-out", async (_event, encryptedSession) => {
  try {
    return await supabaseAuth.signOutSession(encryptedSession);
  } catch (err) {
    return { ok: false, error: err.message };
  }
});


  // Obter sessão atual
  ipcMain.handle("auth:get-session", async (_event, accessToken) => {
    try {
      const result = await supabaseAuth.getSession(accessToken);
      return result;
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  // Verificar status de autenticação ao iniciar o app
  ipcMain.handle("auth:check-status", async (_event, encryptedSession) => {
    try {
      const result = await supabaseAuth.checkAuthStatus(encryptedSession);
      return result;
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  // Restaurar sessão a partir de token salvo
  ipcMain.handle("auth:restore-session", async (_event, encryptedSession) => {
    try {
      const result = await supabaseAuth.restoreSession(encryptedSession);
      return result;
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });
}

function registerCommunityIpc() {
  async function withCommunitySession(encryptedSession, operation, onRefreshed) {
    const restored = await supabaseAuth.restoreSession(encryptedSession);
    if (restored.encryptedSession) onRefreshed?.(restored.encryptedSession);
    if (!restored.ok || !restored.user?.id || !restored.session?.access_token) {
      throw new Error("Entre na sua conta online para usar a comunidade.");
    }
    return operation(restored.session.access_token, restored.user);
  }

  const communityResponse = (refreshedSession, payload) => ({
    ...payload,
    ...(refreshedSession ? { encryptedSession: refreshedSession } : {})
  });

  const handleCommunity = (channel, operation, format) => {
    ipcMain.handle(channel, async (_event, encryptedSession, ...args) => {
      let refreshedSession = null;
      try {
        const data = await withCommunitySession(
          encryptedSession,
          (token, user) => operation(token, user, ...args),
          session => { refreshedSession = session; }
        );
        return communityResponse(refreshedSession, format(data));
      } catch (err) {
        return communityResponse(refreshedSession, { ok: false, error: err.message });
      }
    });
  };

  handleCommunity(
    "community:list",
    token => communityStore.getPosts(token),
    posts => ({ ok: true, posts })
  );
  handleCommunity(
    "community:create",
    (token, user, post) => communityStore.createPost(token, user, post),
    post => ({ ok: true, post })
  );
  handleCommunity(
    "community:delete",
    (token, user, id) => communityStore.deletePost(token, id),
    () => ({ ok: true })
  );
}

function registerMetadataManagerIpc() {
  let metadataManager = null;

  function getMetadataManager() {
    if (!metadataManager || metadataManager.userDataPath !== userDataPath()) {
      metadataManager = new MetadataManager(userDataPath());
    } else {
      metadataManager.metadata = metadataManager.loadMetadata();
    }
    return metadataManager;
  }

  ipcMain.handle("metadata-manager:get", (_event, gamePath) => {
    try {
      const manager = getMetadataManager();
      const metadata = manager.getMetadata(gamePath);
      return { ok: true, metadata };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("metadata-manager:get-all", () => {
    try {
      const manager = getMetadataManager();
      const metadata = manager.loadMetadata();
      return { ok: true, metadata };
    } catch (err) {
      return { ok: false, error: err.message, metadata: {} };
    }
  });

  ipcMain.handle("metadata-manager:set", (_event, { gamePath, metadata }) => {
    try {
      const manager = getMetadataManager();
      return manager.setMetadata(gamePath, metadata);
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("metadata-manager:set-custom-cover", async (_event, { gamePath, source }) => {
    try {
      const manager = getMetadataManager();
      return await manager.setCustomCover(gamePath, source);
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("metadata-manager:update-name", (_event, { gamePath, newName }) => {
    try {
      const manager = getMetadataManager();
      return manager.updateGameName(gamePath, newName);
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("metadata-manager:update-category", (_event, { gamePath, category }) => {
    try {
      const manager = getMetadataManager();
      return manager.updateGameCategory(gamePath, category);
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("metadata-manager:add-tag", (_event, { gamePath, tag }) => {
    try {
      const manager = getMetadataManager();
      return manager.addTag(gamePath, tag);
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("metadata-manager:remove-tag", (_event, { gamePath, tag }) => {
    try {
      const manager = getMetadataManager();
      return manager.removeTag(gamePath, tag);
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("metadata-manager:import-steam", async (_event, { gamePath, appid, gameName }) => {
    try {
      const manager = getMetadataManager();
      return await manager.importSteamGame(gamePath, appid, gameName);
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle("metadata-manager:get-categories", () => {
    try {
      const manager = getMetadataManager();
      const categories = manager.getAllCategories();
      return { ok: true, categories };
    } catch (err) {
      return { ok: false, error: err.message, categories: [] };
    }
  });

  ipcMain.handle("metadata-manager:get-tags", () => {
    try {
      const manager = getMetadataManager();
      const tags = manager.getAllTags();
      return { ok: true, tags };
    } catch (err) {
      return { ok: false, error: err.message, tags: [] };
    }
  });
}

app.whenReady().then(() => {
  // Inicializa corretamente com o novo caminho na pasta Documentos
  cachedUserDataRoot = userDataRoot();
  console.log("[app] userData agora na pasta Documentos:", cachedUserDataRoot);


  // Garante que existe pelo menos um perfil padrão
  const { profiles: _bootProfiles } = profileManager.listProfiles(cachedUserDataRoot);
  if (!_bootProfiles.length) {
    profileManager.createProfile(cachedUserDataRoot, { name: "Jogador 1", avatar: "🎮" });
    console.log("[app] Perfil padrão criado.");
  }

  registerPersistIpc();
  registerExtensionsIpc();
  registerRetroAchievementsIpc();
  registerLibraryCoversIpc();
  registerGameDataIpc();
  registerUpdaterIpc();
  registerMetadataIpc();
  registerProfileIpc();
  registerSocialIpc();
  registerAuthIpc();
  registerCommunityIpc();
  registerScreenshotIpc();
  registerEffectsIpc();
  registerWindowIpc();
  registerRecordingIpc();
  registerSteamIpc();
  registerGameStatsIpc();
  registerMetadataManagerIpc();

  // Carrega keys após userData estar pronto
  try {
    const _initKeys = keysStore.loadKeys(cachedUserDataRoot);
    metadataService.setApiKeys(_initKeys);
    console.log("[app] API keys carregadas:", {
      igdb: !!(_initKeys.igdbClientId && _initKeys.igdbClientSecret),
      rawg: !!_initKeys.rawg,
    });
  } catch (_) {}

  appState.ensureLoaded(userDataPath());
  const bootEmu = emulatorManager.loadEmulators(userDataPath());
  const bootLib = scanner.loadLibrary(userDataPath());
  const rs = appState.getPayloadForSync(userDataPath()).rendererStorage || {};
  const rsKeys = Object.keys(rs).length;
  const _activeProfile = profileManager.getActiveProfile(cachedUserDataRoot);
  console.log(
    `[app] Perfil ativo: ${_activeProfile?.name || "(nenhum)"} | ${bootEmu.emulators.length} emulador(es), ${bootLib.items.length} item(ns), ${rsKeys} chave(s).`
  );

  const bootDisplaySettings = displaySettings.loadSettings(userDataPath());
  const bootWindowSize = displaySettings.getResolutionSize(bootDisplaySettings.resolution);
  win = new BrowserWindow({
    width: bootWindowSize[0],
    height: bootWindowSize[1],
    icon: path.join(__dirname, 'favicon.png'),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      devTools: true,
      zoomFactor: bootDisplaySettings.scale,
    },
  });

  win.setMenu(null);
  gameOverlayManager.setLauncherHandle(win.getNativeWindowHandle());
  win.on("closed", () => gameOverlayManager.disposeAll());

  // O Chromium reinicia o zoom a cada navegação; reaplique a escala salva.
  win.webContents.on("did-finish-load", () => {
    try {
      applyCurrentDisplaySettings({ resize: false });
    } catch (err) {
      console.warn("[display] Não foi possível reaplicar a escala:", err.message);
    }
  });

  // Carrega intro.html primeiro, depois vai para profiles.html
  win.loadFile("intro.html");

  // Verifica atualizações automaticamente 5s após abrir (só no executavel)
  win.webContents.once("did-finish-load", () => {
    if (app.isPackaged) {
      setTimeout(() => {
        autoUpdater.checkForUpdates().catch(err => {
          console.warn("[updater] Verificação automática falhou:", err.message);
        });
      }, 5000);
    }
  });

  win.on("close", (e) => {
    try {
      appState.saveNow(userDataPath());
    } catch (err) {
      console.warn("[appState] save no fechamento:", err.message);
    }
    if (sagileAllowWindowDestroy) {
      sagileAllowWindowDestroy = false;
      return;
    }
    e.preventDefault();
    if (win.isDestroyed()) return;
    if (sagileCloseFadeForceTimer) {
      clearTimeout(sagileCloseFadeForceTimer);
      sagileCloseFadeForceTimer = null;
    }
    sagileCloseFadeForceTimer = setTimeout(() => {
      sagileCloseFadeForceTimer = null;
      sagileAllowWindowDestroy = true;
      if (win && !win.isDestroyed()) {
        win.destroy();
      }
    }, 2600);
    try {
      win.webContents.send("sagile:request-fade-out");
    } catch (err) {
      sagileAllowWindowDestroy = true;
      if (sagileCloseFadeForceTimer) {
        clearTimeout(sagileCloseFadeForceTimer);
        sagileCloseFadeForceTimer = null;
      }
      if (win && !win.isDestroyed()) {
        win.destroy();
      }
    }
  });
});

app.on("before-quit", () => {
  gameOverlayManager.disposeAll();
  try {
    appState.saveNow(userDataPath());
  } catch (_) {}
});

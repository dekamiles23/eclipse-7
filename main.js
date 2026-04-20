const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");
const { app, BrowserWindow, ipcMain, dialog, shell } = require("electron");
const { autoUpdater } = require("electron-updater");
const appState = require("./appState");
const emulatorManager = require("./emulatorManager");
const scanner = require("./scanner");
const { launchItem } = require("./launcherManager");
const retroAchievementsService = require("./retroAchievementsService");
const ps2CoversService = require("./ps2CoversService");
const coversService = require("./coversService");

// ===== MODO DEV =====
const isDev = !app.isPackaged;

// ===== MONITORAMENTO DE PROCESSOS (tempo de jogo) =====
/** @type {Map<number, { gameId: string, startMs: number }>} */
const activeProcesses = new Map();

function startProcessMonitor(pid, gameId) {
  if (!pid || !gameId) return;
  activeProcesses.set(pid, { gameId, startMs: Date.now() });
  const interval = setInterval(() => {
    let alive = false;
    try {
      process.kill(pid, 0);
      alive = true;
    } catch (_) {}
    if (!alive) {
      clearInterval(interval);
      const entry = activeProcesses.get(pid);
      if (entry) {
        activeProcesses.delete(pid);
        const elapsed = Math.floor((Date.now() - entry.startMs) / 1000);
        const ud = userDataPath();
        const st = appState.ensureLoaded(ud);
        if (!st.gameData) st.gameData = {};
        if (!st.gameData[entry.gameId]) st.gameData[entry.gameId] = { playtime: 0, achievements: [], status: "nao-iniciado", favorite: false };
        st.gameData[entry.gameId].playtime = (st.gameData[entry.gameId].playtime || 0) + elapsed;
        appState.saveNow(ud);
        if (win && !win.isDestroyed()) {
          win.webContents.send("game:session-ended", { gameId: entry.gameId, elapsed });
        }
      }
    }
  }, 3000);
}

let win;

/** Fechamento: após fade-out no renderer, permite destruir a janela. */
let sagileAllowWindowDestroy = false;
/** Timeout de segurança se o renderer não responder ao fade-out. */
let sagileCloseFadeForceTimer = null;

/** Caminho estável do userData (só confiável após app ready). */
let cachedUserDataRoot = null;

function userDataPath() {
  if (cachedUserDataRoot) return cachedUserDataRoot;
  try {
    cachedUserDataRoot = path.normalize(app.getPath("userData"));
  } catch (_) {
    cachedUserDataRoot = "";
  }
  return cachedUserDataRoot;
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
      const pruned = scanner.pruneLibraryToEmulatorSupport(userDataPath(), raw);
      return { ok: true, libraryPruned: pruned.removed, libraryRemaining: pruned.remaining };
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
    const r = await dialog.showOpenDialog(win, {
      properties: ["openFile"],
      filters: [{ name: "Executável", extensions: ["exe"] }],
    });
    if (r.canceled || !r.filePaths[0]) return { ok: false, canceled: true };
    return { ok: true, path: r.filePaths[0] };
  });

  ipcMain.handle("ext:scan-folder", (_event, folderPath) => {
    try {
      if (!folderPath || typeof folderPath !== "string") {
        return { ok: false, error: "Pasta inválida." };
      }
      const result = scanner.scanAndMergeLibrary(userDataPath(), folderPath);
      return { ok: true, items: result.items, added: result.added };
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
      return { ok: true, items: result.items, added: result.added };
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

  ipcMain.handle("ext:launch-item", async (_event, item) => {
    try {
      if (!item || typeof item.path !== "string" || (item.type !== "rom" && item.type !== "exe")) {
        return { ok: false, error: "Item inválido para execução." };
      }
      const { emulators } = emulatorManager.loadEmulators(userDataPath());
      const payload = {
        path: item.path,
        type: item.type,
        emulatorId: typeof item.emulatorId === "string" ? item.emulatorId : undefined,
      };
      const pid = await launchItem(payload, emulators);
      // Inicia monitoramento de tempo de jogo
      if (pid && item.gameId) {
        startProcessMonitor(pid, item.gameId);
      }
      return { ok: true, pid: pid || null };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });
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
      if (!fs.existsSync(itemPath) || !fs.existsSync(sourcePath)) {
        return { ok: false, error: "Arquivo não encontrado." };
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

function registerGameDataIpc() {
  const ud = () => userDataPath();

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

app.whenReady().then(() => {
  cachedUserDataRoot = path.normalize(app.getPath("userData"));
  console.log("[app] userData:", cachedUserDataRoot);

  registerPersistIpc();
  registerExtensionsIpc();
  registerRetroAchievementsIpc();
  registerLibraryCoversIpc();
  registerGameDataIpc();
  registerUpdaterIpc();

  appState.ensureLoaded(userDataPath());
  const bootEmu = emulatorManager.loadEmulators(userDataPath());
  const bootLib = scanner.loadLibrary(userDataPath());
  const rs = appState.getPayloadForSync(userDataPath()).rendererStorage || {};
  const rsKeys = Object.keys(rs).length;
  console.log(
    `[app] Estado: ${bootEmu.emulators.length} emulador(es), ${bootLib.items.length} item(ns) na biblioteca, ${rsKeys} chave(s) salvas do app.`
  );

  win = new BrowserWindow({
    width: 1280,
    height: 720,
    icon: path.join(__dirname, 'favicon.png'),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.setMenu(null);

  win.loadFile("index.html");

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
  try {
    appState.saveNow(userDataPath());
  } catch (_) {}
});

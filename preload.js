/**
 * Ponte segura: Extensões + persistência do localStorage no JSON do app.
 */
const { contextBridge, ipcRenderer } = require("electron");

/** IPC da aba Extensões (mesmos handlers do main; nome preferido na UI: window.api). */
const extIpc = {
  loadEmulators: () => ipcRenderer.invoke("ext:get-emulators"),
  saveEmulators: (emulators) => ipcRenderer.invoke("ext:save-emulators", { emulators }),
  selectFolder: () => ipcRenderer.invoke("ext:select-folder"),
  selectExecutable: () => ipcRenderer.invoke("ext:select-executable"),
  scanFolder: (folderPath) => ipcRenderer.invoke("ext:scan-folder", folderPath),
  scanFolderShallow: (folderPath) => ipcRenderer.invoke("ext:scan-folder-shallow", folderPath),
  findExecutables: (folderPath) => ipcRenderer.invoke("ext:find-executables", folderPath),
  getLibrary: () => ipcRenderer.invoke("ext:get-library"),
  launchItem: (item) => ipcRenderer.invoke("ext:launch-item", item),
  openPcsx2: (isoPath) => ipcRenderer.invoke("open-pcsx2", isoPath),
  resolveRaCovers: (payload) => ipcRenderer.invoke("ra:resolve-covers", payload),
  getRaRecentAchievements: (payload) => ipcRenderer.invoke("ra:get-recent-achievements", payload),
  toFileUrl: (filePath) => ipcRenderer.invoke("lib:to-file-url", filePath),
  downloadAllPs2Covers: () => ipcRenderer.invoke("lib:download-all-ps2-covers"),
  downloadPs2CoverForPath: (itemPath) => ipcRenderer.invoke("lib:download-ps2-cover-for-path", itemPath),
  patchLibraryItem: (payload) => ipcRenderer.invoke("lib:patch-library-item", payload),
  removeLibraryItem: (payload) => ipcRenderer.invoke("lib:remove-item", payload),
  renameLibraryFile: (payload) => ipcRenderer.invoke("lib:rename-library-file", payload),
  showItemInFolder: (itemPath) => ipcRenderer.invoke("lib:show-in-folder", itemPath),
  pickImageFile: () => ipcRenderer.invoke("lib:pick-image-file"),
  downloadCoverFromUrl: (payload) => ipcRenderer.invoke("lib:download-cover-from-url", payload),
  applyCustomCover: (payload) => ipcRenderer.invoke("lib:apply-custom-cover", payload),
  // Covers
  downloadCovers: (payload) => ipcRenderer.invoke("covers:download", payload),
  getCoverPlatforms: () => ipcRenderer.invoke("covers:get-platforms"),
  countCoversByPlatform: (platform) => ipcRenderer.invoke("covers:count-by-platform", platform),
  onCoversProgress: (cb) => {
    const fn = (_e, data) => cb(data);
    ipcRenderer.on("covers:progress", fn);
    return () => ipcRenderer.removeListener("covers:progress", fn);
  },
  // GameData
  getGameData: () => ipcRenderer.invoke("gamedata:get"),
  setGameData: (payload) => ipcRenderer.invoke("gamedata:set", payload),
  resetGameData: () => ipcRenderer.invoke("gamedata:reset"),
  getEffectsSettings: () => ipcRenderer.invoke("effects:get-settings"),
  setEffectsSettings: settings => ipcRenderer.invoke("effects:set-settings", settings),
  finishGameIntro: requestId => ipcRenderer.invoke("game:intro-finished", requestId),
  // App info
  isDevMode: () => ipcRenderer.invoke("app:is-dev"),
  getAppVersion: () => ipcRenderer.invoke("app:get-version"),
  pickVideo: () => ipcRenderer.invoke("app:pick-video"),
  pickGameFile: kind => ipcRenderer.invoke("app:pick-game-file", kind),
  pickPlugin: () => ipcRenderer.invoke("app:pick-plugin"),
  // Eventos
  onGameSessionEnded: (cb) => {
    const fn = (_e, data) => cb(data);
    ipcRenderer.on("game:session-ended", fn);
    return () => ipcRenderer.removeListener("game:session-ended", fn);
  },
  onGameEffectsStart: (cb) => {
    const fn = (_e, data) => cb(data);
    ipcRenderer.on("game:effects-start", fn);
    return () => ipcRenderer.removeListener("game:effects-start", fn);
  },
  onGameEffectsStop: (cb) => {
    const fn = (_e, data) => cb(data);
    ipcRenderer.on("game:effects-stop", fn);
    return () => ipcRenderer.removeListener("game:effects-stop", fn);
  },
  onGameIntroRequest: (cb) => {
    const fn = (_e, data) => cb(data);
    ipcRenderer.on("game:intro-request", fn);
    return () => ipcRenderer.removeListener("game:intro-request", fn);
  },
  onGameIntroCancel: (cb) => {
    const fn = (_e, data) => cb(data);
    ipcRenderer.on("game:intro-cancel", fn);
    return () => ipcRenderer.removeListener("game:intro-cancel", fn);
  },
  onLibraryUpdated: (cb) => {
    const fn = () => cb();
    ipcRenderer.on("library:updated", fn);
    return () => ipcRenderer.removeListener("library:updated", fn);
  },
  // Updater
  checkForUpdates: () => ipcRenderer.invoke("updater:check"),
  downloadUpdate: () => ipcRenderer.invoke("updater:download"),
  installUpdate: () => ipcRenderer.invoke("updater:install"),
  onUpdaterStatus: (cb) => {
    const fn = (_e, data) => cb(data);
    ipcRenderer.on("updater:status", fn);
    return () => ipcRenderer.removeListener("updater:status", fn);
  },
  // Metadata
  searchMetadata: (name) => ipcRenderer.invoke("metadata:search", name),
  fetchMetadataDetails: (item) => ipcRenderer.invoke("metadata:details", item),
  batchDownloadMetadata: (payload) => ipcRenderer.invoke("metadata:batch-download", payload),
  onMetadataBatchProgress: (cb) => {
    const fn = (_e, data) => cb(data);
    ipcRenderer.on("metadata:batch-progress", fn);
    return () => ipcRenderer.removeListener("metadata:batch-progress", fn);
  },
  validateApiKey: (payload) => ipcRenderer.invoke("metadata:validate-key", payload),
  saveApiKeys: (keys) => ipcRenderer.invoke("metadata:save-keys", keys),
  getMetadataKeysStatus: () => ipcRenderer.invoke("metadata:get-keys-status"),
  getMetadataKeys: () => ipcRenderer.invoke("metadata:get-keys-status"),
  // Screenshots
  captureScreenshot: () => ipcRenderer.invoke("screenshot:capture"),
  listScreenshots: () => ipcRenderer.invoke("screenshot:list"),
  deleteScreenshot: (filePath) => ipcRenderer.invoke("screenshot:delete", filePath),
  // Window
  getDisplaySettings: () => ipcRenderer.invoke("window:get-display-settings"),
  setResolution: (res) => ipcRenderer.invoke("window:set-resolution", res),
  setScale: (scale) => ipcRenderer.invoke("window:set-scale", scale),
  // Recording
  saveRecording: (payload) => ipcRenderer.invoke("recording:save", payload),
  listRecordings: () => ipcRenderer.invoke("recording:list"),
  deleteRecording: (filePath) => ipcRenderer.invoke("recording:delete", filePath),
  // Steam
  importSteamGames: () => ipcRenderer.invoke("steam:import"),
  detectSteam: () => ipcRenderer.invoke("steam:detect"),
  // Game Stats
  addGame: (gameData) => ipcRenderer.invoke("gamestats:add-game", gameData),
  addTag: (gameId, tag) => ipcRenderer.invoke("gamestats:add-tag", { gameId, tag }),
  removeTag: (gameId, tag) => ipcRenderer.invoke("gamestats:remove-tag", { gameId, tag }),
  getRecentGames: () => ipcRenderer.invoke("gamestats:get-recent"),
  getMostPlayedGames: () => ipcRenderer.invoke("gamestats:get-most-played"),
  getMultiplayerGames: () => ipcRenderer.invoke("gamestats:get-multiplayer"),
  getGameStats: () => ipcRenderer.invoke("gamestats:get-stats"),
  getAllGameStats: () => ipcRenderer.invoke("gamestats:get-all"),
  // Metadata Manager
  getMetadata: (gamePath) => ipcRenderer.invoke("metadata-manager:get", gamePath),
  getAllMetadata: () => ipcRenderer.invoke("metadata-manager:get-all"),
  setMetadata: (gamePath, metadata) => ipcRenderer.invoke("metadata-manager:set", { gamePath, metadata }),
  setCustomCover: (gamePath, source) => ipcRenderer.invoke("metadata-manager:set-custom-cover", { gamePath, source }),
  updateGameName: (gamePath, newName) => ipcRenderer.invoke("metadata-manager:update-name", { gamePath, newName }),
  updateGameCategory: (gamePath, category) => ipcRenderer.invoke("metadata-manager:update-category", { gamePath, category }),
  addMetadataTag: (gamePath, tag) => ipcRenderer.invoke("metadata-manager:add-tag", { gamePath, tag }),
  removeMetadataTag: (gamePath, tag) => ipcRenderer.invoke("metadata-manager:remove-tag", { gamePath, tag }),
  importSteamMetadata: (gamePath, appid, gameName) => ipcRenderer.invoke("metadata-manager:import-steam", { gamePath, appid, gameName }),
  getAllCategories: () => ipcRenderer.invoke("metadata-manager:get-categories"),
  getAllTags: () => ipcRenderer.invoke("metadata-manager:get-tags"),
};

const ONLINE_SESSION_KEY = "eclipse7_supabase_session";

async function invokeWithSessionSync(channel, ...args) {
  const result = await ipcRenderer.invoke(channel, ...args);
  if (result?.encryptedSession) {
    try {
      localStorage.setItem(ONLINE_SESSION_KEY, result.encryptedSession);
    } catch (_) {}
  }
  return result;
}

contextBridge.exposeInMainWorld("sagileExtensions", {
checkSupabaseConnection: () => ipcRenderer.invoke("social:check-supabase"),
socialState: session => invokeWithSessionSync("social:state", session),
socialPresence: (session, presence) => invokeWithSessionSync("social:presence", session, presence),
socialHeartbeat: session => invokeWithSessionSync("social:heartbeat", session),
socialRequest: (session, code) => invokeWithSessionSync("social:request", session, code),
socialRespond: (session, id, accept) => invokeWithSessionSync("social:respond", session, id, accept),
socialMessages: (session, id) => invokeWithSessionSync("social:messages", session, id),
socialSend: (session, id, body) => invokeWithSessionSync("social:send", session, id, body),
  getEmulators: extIpc.loadEmulators,
  saveEmulators: extIpc.saveEmulators,
  selectFolder: extIpc.selectFolder,
  selectExecutable: extIpc.selectExecutable,
  scanFolder: extIpc.scanFolder,
  scanFolderShallow: extIpc.scanFolderShallow,
  findExecutables: extIpc.findExecutables,
  getLibrary: extIpc.getLibrary,
  launchItem: extIpc.launchItem,
  openPcsx2: extIpc.openPcsx2,
  resolveRaCovers: extIpc.resolveRaCovers,
  getRaRecentAchievements: extIpc.getRaRecentAchievements,
  toFileUrl: extIpc.toFileUrl,
  downloadAllPs2Covers: extIpc.downloadAllPs2Covers,
  downloadPs2CoverForPath: extIpc.downloadPs2CoverForPath,
  patchLibraryItem: extIpc.patchLibraryItem,
  removeLibraryItem: extIpc.removeLibraryItem,
  renameLibraryFile: extIpc.renameLibraryFile,
  showItemInFolder: extIpc.showItemInFolder,
  pickImageFile: extIpc.pickImageFile,
  downloadCoverFromUrl: extIpc.downloadCoverFromUrl,
  applyCustomCover: extIpc.applyCustomCover,
  getGameData: extIpc.getGameData,
  setGameData: extIpc.setGameData,
  resetGameData: extIpc.resetGameData,
  getEffectsSettings: extIpc.getEffectsSettings,
  setEffectsSettings: extIpc.setEffectsSettings,
  finishGameIntro: extIpc.finishGameIntro,
  isDevMode: extIpc.isDevMode,
  getAppVersion: extIpc.getAppVersion,
  pickVideo: extIpc.pickVideo,
  pickGameFile: extIpc.pickGameFile,
  pickPlugin: extIpc.pickPlugin,
  onGameSessionEnded: extIpc.onGameSessionEnded,
  onGameEffectsStart: extIpc.onGameEffectsStart,
  onGameEffectsStop: extIpc.onGameEffectsStop,
  onGameIntroRequest: extIpc.onGameIntroRequest,
  onGameIntroCancel: extIpc.onGameIntroCancel,
  onLibraryUpdated: extIpc.onLibraryUpdated,
  downloadCovers: extIpc.downloadCovers,
  getCoverPlatforms: extIpc.getCoverPlatforms,
  countCoversByPlatform: extIpc.countCoversByPlatform,
  onCoversProgress: extIpc.onCoversProgress,
  checkForUpdates: extIpc.checkForUpdates,
  downloadUpdate: extIpc.downloadUpdate,
  installUpdate: extIpc.installUpdate,
  onUpdaterStatus: extIpc.onUpdaterStatus,
  searchMetadata: extIpc.searchMetadata,
  fetchMetadataDetails: extIpc.fetchMetadataDetails,
  batchDownloadMetadata: extIpc.batchDownloadMetadata,
  onMetadataBatchProgress: extIpc.onMetadataBatchProgress,
  validateApiKey: extIpc.validateApiKey,
  saveApiKeys: extIpc.saveApiKeys,
  getMetadataKeysStatus: extIpc.getMetadataKeysStatus,
  getMetadataKeys: extIpc.getMetadataKeys,
  captureScreenshot: extIpc.captureScreenshot,
  listScreenshots: extIpc.listScreenshots,
  deleteScreenshot: extIpc.deleteScreenshot,
  getDisplaySettings: extIpc.getDisplaySettings,
  setResolution: extIpc.setResolution,
  setScale: extIpc.setScale,
  saveRecording: extIpc.saveRecording,
  listRecordings: extIpc.listRecordings,
  deleteRecording: extIpc.deleteRecording,
  // Steam
  importSteamGames: extIpc.importSteamGames,
  detectSteam: extIpc.detectSteam,
  // Game Stats
  addGame: extIpc.addGame,
  addTag: extIpc.addTag,
  removeTag: extIpc.removeTag,
  getRecentGames: extIpc.getRecentGames,
  getMostPlayedGames: extIpc.getMostPlayedGames,
  getMultiplayerGames: extIpc.getMultiplayerGames,
  getGameStats: extIpc.getGameStats,
  getAllGameStats: extIpc.getAllGameStats,
  // Metadata Manager
  getMetadata: extIpc.getMetadata,
  getAllMetadata: extIpc.getAllMetadata,
  setMetadata: extIpc.setMetadata,
  setCustomCover: extIpc.setCustomCover,
  updateGameName: extIpc.updateGameName,
  updateGameCategory: extIpc.updateGameCategory,
  addMetadataTag: extIpc.addMetadataTag,
  removeMetadataTag: extIpc.removeMetadataTag,
  importSteamMetadata: extIpc.importSteamMetadata,
  getAllCategories: extIpc.getAllCategories,
  getAllTags: extIpc.getAllTags,

  // SteamGridDB
  invoke: (command, ...args) => ipcRenderer.invoke(command, ...args),
  steamgriddbSearch: (gameName) => ipcRenderer.invoke("steamgriddb:search", gameName),
  
  // Profiles
  listProfiles: () => ipcRenderer.invoke("profile:list"),
  createProfile: (opts) => ipcRenderer.invoke("profile:create", opts),
  setActiveProfile: (id) => ipcRenderer.invoke("profile:set-active", id),
  getActiveProfile: () => ipcRenderer.invoke("profile:get-active"),
  renameProfile: (profileId, newName) => ipcRenderer.invoke("profile:rename", { profileId, newName }),
  updateProfileAvatar: (profileId, avatar) => ipcRenderer.invoke("profile:update-avatar", { profileId, avatar }),
  deleteProfile: (id) => ipcRenderer.invoke("profile:delete", id),
  onProfileChanged: (cb) => {
    const fn = (_e, data) => cb(data);
    ipcRenderer.on("profile:changed", fn);
    return () => ipcRenderer.removeListener("profile:changed", fn);
  },
  // Discord RPC
  discordGameStart: (payload) => ipcRenderer.send("discord:game-start", payload),
  discordGameStop: () => ipcRenderer.send("discord:game-stop"),

  // Supabase Auth
  authSignUp: (email, password, nickname) => ipcRenderer.invoke("auth:sign-up", { email, password, nickname }),
  authSignIn: (email, password) => ipcRenderer.invoke("auth:sign-in", { email, password }),
  authSignOut: (encryptedSession) => ipcRenderer.invoke("auth:sign-out", encryptedSession),
  authGetSession: (accessToken) => ipcRenderer.invoke("auth:get-session", accessToken),
  authCheckStatus: (encryptedSession) => invokeWithSessionSync("auth:check-status", encryptedSession),
  authRestoreSession: (encryptedSession) => invokeWithSessionSync("auth:restore-session", encryptedSession),
  communityList: encryptedSession => invokeWithSessionSync("community:list", encryptedSession),
  communityCreate: (encryptedSession, post) => invokeWithSessionSync("community:create", encryptedSession, post),
  communityDelete: (encryptedSession, id) => invokeWithSessionSync("community:delete", encryptedSession, id),

  // 🔴 Remover jogo DEFINITIVAMENTE editando o JSON diretamente
  removeGameDirectly: (gamePath) => ipcRenderer.invoke("game:remove-directly", gamePath),
  
  // ✅ BOTÕES DE LIMPEZA
  clearScannedLibrary: () => ipcRenderer.invoke("library:clear-scanned"),
  removeAllGames: () => ipcRenderer.invoke("library:remove-all"),

});

contextBridge.exposeInMainWorld("api", extIpc);

/** Salva todo o localStorage no processo principal (debounce). */
let persistTimer = null;
function queuePersistFullLocalStorage() {
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    try {
      const map = {};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k != null) map[k] = localStorage.getItem(k);
      }
      ipcRenderer.invoke("persist:flush-renderer", map).catch(() => {});
    } catch (_) {}
  }, 280);
}

contextBridge.exposeInMainWorld("sagileWindow", {
  onCloseFadeRequest: (callback) => {
    if (typeof callback !== "function") return () => {};
    const fn = () => {
      try {
        callback();
      } catch (_) {}
    };
    ipcRenderer.on("sagile:request-fade-out", fn);
    return () => ipcRenderer.removeListener("sagile:request-fade-out", fn);
  },
  notifyCloseFadeDone: () => ipcRenderer.send("sagile:fade-out-complete"),
});

contextBridge.exposeInMainWorld("sagilePersist", {
  /** Hidratação síncrona antes do restante do script (sendSync). */
  loadSync: () => ipcRenderer.sendSync("persist:load-sync"),
  markRendererDirty: queuePersistFullLocalStorage,
  /** Grava snapshot completo do localStorage antes de fechar a janela. */
  flushRendererSync: () => {
    try {
      const map = {};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k != null) map[k] = localStorage.getItem(k);
      }
      ipcRenderer.sendSync("persist:flush-sync", map);
    } catch (_) {}
  },
});

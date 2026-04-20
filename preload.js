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
  getLibrary: () => ipcRenderer.invoke("ext:get-library"),
  launchItem: (item) => ipcRenderer.invoke("ext:launch-item", item),
  resolveRaCovers: (payload) => ipcRenderer.invoke("ra:resolve-covers", payload),
  getRaRecentAchievements: (payload) => ipcRenderer.invoke("ra:get-recent-achievements", payload),
  toFileUrl: (filePath) => ipcRenderer.invoke("lib:to-file-url", filePath),
  downloadAllPs2Covers: () => ipcRenderer.invoke("lib:download-all-ps2-covers"),
  downloadPs2CoverForPath: (itemPath) => ipcRenderer.invoke("lib:download-ps2-cover-for-path", itemPath),
  patchLibraryItem: (payload) => ipcRenderer.invoke("lib:patch-library-item", payload),
  renameLibraryFile: (payload) => ipcRenderer.invoke("lib:rename-library-file", payload),
  showItemInFolder: (itemPath) => ipcRenderer.invoke("lib:show-in-folder", itemPath),
  pickImageFile: () => ipcRenderer.invoke("lib:pick-image-file"),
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
  // App info
  isDevMode: () => ipcRenderer.invoke("app:is-dev"),
  getAppVersion: () => ipcRenderer.invoke("app:get-version"),
  pickVideo: () => ipcRenderer.invoke("app:pick-video"),
  pickPlugin: () => ipcRenderer.invoke("app:pick-plugin"),
  // Eventos
  onGameSessionEnded: (cb) => {
    const fn = (_e, data) => cb(data);
    ipcRenderer.on("game:session-ended", fn);
    return () => ipcRenderer.removeListener("game:session-ended", fn);
  },
};

contextBridge.exposeInMainWorld("sagileExtensions", {
  getEmulators: extIpc.loadEmulators,
  saveEmulators: extIpc.saveEmulators,
  selectFolder: extIpc.selectFolder,
  selectExecutable: extIpc.selectExecutable,
  scanFolder: extIpc.scanFolder,
  scanFolderShallow: extIpc.scanFolderShallow,
  getLibrary: extIpc.getLibrary,
  launchItem: extIpc.launchItem,
  resolveRaCovers: extIpc.resolveRaCovers,
  getRaRecentAchievements: extIpc.getRaRecentAchievements,
  toFileUrl: extIpc.toFileUrl,
  downloadAllPs2Covers: extIpc.downloadAllPs2Covers,
  downloadPs2CoverForPath: extIpc.downloadPs2CoverForPath,
  patchLibraryItem: extIpc.patchLibraryItem,
  renameLibraryFile: extIpc.renameLibraryFile,
  showItemInFolder: extIpc.showItemInFolder,
  pickImageFile: extIpc.pickImageFile,
  applyCustomCover: extIpc.applyCustomCover,
  getGameData: extIpc.getGameData,
  setGameData: extIpc.setGameData,
  resetGameData: extIpc.resetGameData,
  isDevMode: extIpc.isDevMode,
  getAppVersion: extIpc.getAppVersion,
  pickVideo: extIpc.pickVideo,
  pickPlugin: extIpc.pickPlugin,
  onGameSessionEnded: extIpc.onGameSessionEnded,
  downloadCovers: extIpc.downloadCovers,
  getCoverPlatforms: extIpc.getCoverPlatforms,
  countCoversByPlatform: extIpc.countCoversByPlatform,
  onCoversProgress: extIpc.onCoversProgress,
  checkForUpdates: extIpc.checkForUpdates,
  downloadUpdate: extIpc.downloadUpdate,
  installUpdate: extIpc.installUpdate,
  onUpdaterStatus: extIpc.onUpdaterStatus,
  // Updater
  checkForUpdates: () => ipcRenderer.invoke("updater:check"),
  downloadUpdate: () => ipcRenderer.invoke("updater:download"),
  installUpdate: () => ipcRenderer.invoke("updater:install"),
  onUpdaterStatus: (cb) => {
    const fn = (_e, data) => cb(data);
    ipcRenderer.on("updater:status", fn);
    return () => ipcRenderer.removeListener("updater:status", fn);
  },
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

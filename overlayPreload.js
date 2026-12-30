'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('gameOverlay', {
  onUpdate(callback) {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('overlay:update', listener);
    return () => ipcRenderer.removeListener('overlay:update', listener);
  }
});

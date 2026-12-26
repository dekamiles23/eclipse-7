'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('gameExit', {
  requestExit: sessionId => ipcRenderer.invoke('game-exit:request', sessionId)
});

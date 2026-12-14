'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('dnsPulseUpdates', Object.freeze({
  checkForUpdates: () => ipcRenderer.invoke('dns-pulse:check-updates'),
  openRelease: (version) => ipcRenderer.invoke('dns-pulse:open-releases', version),
}));

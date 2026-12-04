const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('peekDesktop', {
  isDesktop: true,
  platform: process.platform,
  notifySplashComplete: () => {
    ipcRenderer.send('splash-complete');
  },
  replaySplash: () => {
    ipcRenderer.send('replay-splash');
  },
});

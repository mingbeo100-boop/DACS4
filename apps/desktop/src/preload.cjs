const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('peekDesktop', {
  isDesktop: true,
  platform: process.platform,
});

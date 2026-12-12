const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, cb) {
  const handler = (_event, payload) => cb(payload);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld('pomo', {
  getState: () => ipcRenderer.invoke('timer:get'),
  start: (intent) => ipcRenderer.invoke('timer:start', intent),
  pause: () => ipcRenderer.invoke('timer:pause'),
  reset: () => ipcRenderer.invoke('timer:reset'),
  skip: () => ipcRenderer.invoke('timer:skip'),
  postpone: () => ipcRenderer.invoke('timer:postpone'),
  restartFromIdle: () => ipcRenderer.invoke('idle:restart'),

  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (partial) => ipcRenderer.invoke('settings:set', partial),
  getStats: () => ipcRenderer.invoke('stats:get'),
  getTheme: () => ipcRenderer.invoke('theme:get'),
  getTip: () => ipcRenderer.invoke('tip:get'),

  hide: () => ipcRenderer.invoke('win:hide'),
  togglePin: () => ipcRenderer.invoke('win:toggle-pin'),
  toggleMini: () => ipcRenderer.invoke('win:toggle-mini'),
  closeOverlay: () => ipcRenderer.invoke('overlay:close'),
  endBreak: () => ipcRenderer.invoke('overlay:end-break'),

  onState: (cb) => subscribe('timer:state', cb),
  onDing: (cb) => subscribe('timer:ding', cb),
  onTip: (cb) => subscribe('timer:tip', cb),
  onStats: (cb) => subscribe('stats:update', cb),
  onTheme: (cb) => subscribe('theme:update', cb),
  onMiniChanged: (cb) => subscribe('win:mini-changed', cb),
  onIdleReturned: (cb) => subscribe('idle:returned', cb),
  onOverlayInit: (cb) => subscribe('overlay:init', cb)
});

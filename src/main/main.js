const path = require('path');
const os = require('os');
const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  Notification,
  ipcMain,
  nativeImage,
  nativeTheme,
  powerMonitor,
  screen
} = require('electron');

const { TimerEngine } = require('./timer');
const { createStore } = require('./store');
const { getStatsSummary } = require('./stats');
const { renderTrayBitmap } = require('./trayIcon');
const { createIdleMonitor } = require('./idle');
const { createOverlayManager } = require('./overlay');
const { resolveTheme } = require('../shared/themes');
const { pickTip } = require('../shared/tips');
const strings = require('../shared/strings');

const isSmoke = process.argv.includes('--smoke-test');
if (isSmoke) {
  app.setPath('userData', path.join(os.tmpdir(), `pomodoro-smoke-${process.pid}`));
}

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.setAppUserModelId('com.lhl.pomodoro');

const FULL_SIZE = { width: 320, height: 480 };
const MINI_SIZE = { width: 200, height: 56 };

let win = null;
let tray = null;
let engine = null;
let store = null;
let settings = null;
let idleMonitor = null;
let overlayManager = null;
let tickInterval = null;
let moveDebounce = null;
let isQuitting = false;
let currentTip = pickTip();

let lastTrayKey = '';
let lastPushKey = '';

if (!isSmoke) {
  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock) {
    app.quit();
  } else {
    app.on('second-instance', () => {
      if (win && !win.isDestroyed()) {
        if (win.isMinimized()) win.restore();
        win.show();
        win.focus();
      }
    });
  }
}

function formatMMSS(ms) {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function getResolvedTheme() {
  return resolveTheme(settings.theme, settings.followSystem, nativeTheme.shouldUseDarkColors);
}

function getPhaseColor(state, theme) {
  if (state.isExtension) return theme.phases.focus;
  return theme.phases[state.phase] || theme.phases.focus;
}

function getPhaseLabel(state) {
  if (state.isExtension) return strings.phases.extension;
  return strings.phases[state.phase] || strings.phases.focus;
}

function isPositionVisible(pos, size) {
  if (!pos || typeof pos.x !== 'number' || typeof pos.y !== 'number') return false;
  const displays = screen.getAllDisplays();
  return displays.some((d) => {
    const wa = d.workArea;
    return (
      pos.x + size.width > wa.x + 20 &&
      pos.x < wa.x + wa.width - 20 &&
      pos.y + size.height > wa.y + 20 &&
      pos.y < wa.y + wa.height - 20
    );
  });
}

function updateTray(state) {
  if (!tray) return;
  const theme = getResolvedTheme();
  const color = getPhaseColor(state, theme);
  const minutes = Math.ceil(state.remainingMs / 60000);
  const progress = state.totalMs > 0 ? state.remainingMs / state.totalMs : 1;
  const bucket = Math.round(progress * 24);
  const key = `${state.status}:${state.phase}:${state.isExtension}:${minutes}:${bucket}:${color}`;

  if (key !== lastTrayKey) {
    lastTrayKey = key;
    const buf = renderTrayBitmap({
      status: state.status,
      minutes,
      progress,
      colorHex: color,
      size: 32
    });
    const img = nativeImage.createFromBitmap(buf, { width: 32, height: 32 });
    tray.setImage(img);
  }

  const label = getPhaseLabel(state);
  const mmss = formatMMSS(state.remainingMs);
  let tooltip = strings.tray.tooltipIdle(label);
  if (state.status === 'running') tooltip = strings.tray.tooltipRunning(label, mmss);
  else if (state.status === 'paused') tooltip = strings.tray.tooltipPaused(label, mmss);
  tray.setToolTip(tooltip);
}

function rebuildTrayMenu() {
  if (!tray || !win) return;
  const visible = win.isVisible();
  const menu = Menu.buildFromTemplate([
    {
      label: visible ? strings.tray.hide : strings.tray.show,
      click: () => toggleWindowVisibility()
    },
    { type: 'separator' },
    {
      label: strings.tray.startPause,
      click: () => {
        const s = engine.getState();
        if (s.status === 'running') engine.pause();
        else {
          idleMonitor?.clear();
          engine.start();
        }
      }
    },
    {
      label: strings.tray.skip,
      click: () => {
        idleMonitor?.clear();
        overlayManager?.closeAll();
        engine.skip();
      }
    },
    {
      label: strings.tray.reset,
      click: () => {
        idleMonitor?.clear();
        overlayManager?.closeAll();
        engine.reset();
      }
    },
    { type: 'separator' },
    {
      label: strings.tray.mini,
      type: 'checkbox',
      checked: Boolean(settings.mini),
      click: () => setMiniMode(!settings.mini)
    },
    { type: 'separator' },
    {
      label: strings.tray.quit,
      click: () => {
        isQuitting = true;
        app.quit();
      }
    }
  ]);
  tray.setContextMenu(menu);
}

function toggleWindowVisibility() {
  if (!win || win.isDestroyed()) return;
  if (win.isVisible()) {
    win.hide();
  } else {
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }
  rebuildTrayMenu();
}

function setMiniMode(enable) {
  if (!win || win.isDestroyed()) return null;
  const targetMini = Boolean(enable);
  if (targetMini === Boolean(settings.mini)) return settings.mini;

  const [curX, curY] = win.getPosition();
  if (settings.mini) {
    settings.miniPos = { x: curX, y: curY };
  } else {
    settings.windowPos = { x: curX, y: curY };
  }

  settings.mini = targetMini;
  settings = store.saveSettings(settings);

  const size = targetMini ? MINI_SIZE : FULL_SIZE;
  win.setResizable(true);
  win.setSize(size.width, size.height);
  win.setResizable(false);

  const savedPos = targetMini ? settings.miniPos : settings.windowPos;
  if (isPositionVisible(savedPos, size)) {
    win.setPosition(savedPos.x, savedPos.y);
  }

  win.webContents.send('win:mini-changed', targetMini);
  rebuildTrayMenu();
  return targetMini;
}

function applySettings(partial) {
  settings = store.saveSettings({ ...settings, ...partial });
  engine.updateSettings(settings);
  if (win && !win.isDestroyed()) {
    win.setAlwaysOnTop(Boolean(settings.alwaysOnTop));
    const theme = getResolvedTheme();
    win.setBackgroundColor(theme.bg);
    win.webContents.send('theme:update', theme);
  }
  overlayManager?.updateTheme(getResolvedTheme());
  lastTrayKey = '';
  updateTray(engine.getState());
  return settings;
}

function pushState(state) {
  const sec = Math.ceil(state.remainingMs / 1000);
  const key = `${state.phase}:${state.status}:${sec}:${state.completedInCycle}:${state.isExtension}:${state.postponeCount}`;
  if (key === lastPushKey) return;
  lastPushKey = key;

  if (win && !win.isDestroyed()) {
    win.webContents.send('timer:state', state);
  }
  overlayManager?.update(state);
  updateTray(state);
}

function createWindow() {
  const theme = getResolvedTheme();
  const size = settings.mini ? MINI_SIZE : FULL_SIZE;
  const savedPos = settings.mini ? settings.miniPos : settings.windowPos;
  const iconPath = path.join(__dirname, '..', '..', 'assets', 'icon.png');

  const opts = {
    width: size.width,
    height: size.height,
    frame: false,
    resizable: false,
    alwaysOnTop: Boolean(settings.alwaysOnTop),
    backgroundColor: theme.bg,
    show: false,
    skipTaskbar: false,
    icon: iconPath,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false
    }
  };

  if (isPositionVisible(savedPos, size)) {
    opts.x = savedPos.x;
    opts.y = savedPos.y;
  }

  win = new BrowserWindow(opts);
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));

  win.once('ready-to-show', () => {
    if (!win || win.isDestroyed()) return;
    if (!isSmoke) {
      win.show();
    }
    rebuildTrayMenu();
  });

  win.on('moved', () => {
    if (isSmoke || !win || win.isDestroyed()) return;
    clearTimeout(moveDebounce);
    moveDebounce = setTimeout(() => {
      if (!win || win.isDestroyed()) return;
      const [x, y] = win.getPosition();
      if (settings.mini) settings.miniPos = { x, y };
      else settings.windowPos = { x, y };
      settings = store.saveSettings(settings);
    }, 300);
  });

  win.on('focus', () => {
    if (win && !win.isDestroyed()) win.flashFrame(false);
  });

  win.on('show', rebuildTrayMenu);
  win.on('hide', rebuildTrayMenu);

  win.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      win.hide();
      rebuildTrayMenu();
    }
  });
}

function registerIpc() {
  ipcMain.handle('timer:get', () => engine.getState());
  ipcMain.handle('timer:start', (_e, intent) => {
    idleMonitor?.clear();
    engine.start(intent);
    return engine.getState();
  });
  ipcMain.handle('timer:pause', () => {
    idleMonitor?.clear();
    engine.pause();
    return engine.getState();
  });
  ipcMain.handle('timer:reset', () => {
    idleMonitor?.clear();
    overlayManager?.closeAll();
    engine.reset();
    return engine.getState();
  });
  ipcMain.handle('timer:skip', () => {
    idleMonitor?.clear();
    overlayManager?.closeAll();
    engine.skip();
    return engine.getState();
  });
  ipcMain.handle('timer:postpone', () => {
    idleMonitor?.clear();
    const ok = engine.postpone();
    if (ok) overlayManager?.closeAll();
    return { ok, state: engine.getState() };
  });
  ipcMain.handle('idle:restart', () => {
    idleMonitor?.clear();
    engine.reset();
    engine.start();
    return engine.getState();
  });

  ipcMain.handle('settings:get', () => settings);
  ipcMain.handle('settings:set', (_e, partial) => applySettings(partial));
  ipcMain.handle('stats:get', () => getStatsSummary(store.loadHistory()));
  ipcMain.handle('theme:get', () => getResolvedTheme());
  ipcMain.handle('tip:get', () => currentTip);

  ipcMain.handle('win:hide', () => {
    if (win && !win.isDestroyed()) win.hide();
  });
  ipcMain.handle('win:toggle-pin', () => {
    const next = !settings.alwaysOnTop;
    applySettings({ alwaysOnTop: next });
    return next;
  });
  ipcMain.handle('win:toggle-mini', () => setMiniMode(!settings.mini));
  ipcMain.handle('overlay:close', () => {
    overlayManager?.closeAll();
  });
  ipcMain.handle('overlay:end-break', () => {
    overlayManager?.closeAll();
    const s = engine.getState();
    if (s.phase === 'short' || s.phase === 'long') {
      engine.skip();
    }
    return engine.getState();
  });
}

async function runSmokeTest() {
  const timeout = setTimeout(() => {
    console.error('SMOKE TIMEOUT');
    app.exit(1);
  }, 20000);

  try {
    await new Promise((resolve, reject) => {
      win.webContents.once('did-finish-load', resolve);
      win.webContents.once('did-fail-load', (_e, code, desc) => {
        reject(new Error(`Load failed: ${code} ${desc}`));
      });
    });

    // Wait briefly for async renderer init to populate #time and theme
    const check = await win.webContents.executeJavaScript(`
      new Promise((resolve, reject) => {
        const deadline = Date.now() + 3000;
        function poll() {
          const timeEl = document.getElementById('time');
          const startBtn = document.getElementById('startBtn');
          const themeAttr = document.body.dataset.theme;
          if (timeEl && timeEl.textContent.trim() === '25:00' && startBtn && themeAttr) {
            resolve({ time: timeEl.textContent.trim(), theme: themeAttr, hasStart: true });
            return;
          }
          if (Date.now() > deadline) {
            reject(new Error('Renderer init check failed: time=' + (timeEl && timeEl.textContent) + ' theme=' + themeAttr));
            return;
          }
          setTimeout(poll, 50);
        }
        poll();
      });
    `);

    if (check.time !== '25:00' || !check.hasStart || !check.theme) {
      throw new Error(`Unexpected UI state: ${JSON.stringify(check)}`);
    }

    engine.start('冒烟测试');
    if (engine.getState().status !== 'running') {
      throw new Error('Engine did not enter running state');
    }
    engine.pause();
    if (engine.getState().status !== 'paused') {
      throw new Error('Engine did not enter paused state');
    }

    setMiniMode(true);
    const [w, h] = win.getSize();
    if (w !== 200 || h !== 56) {
      throw new Error(`Expected mini size [200, 56], got [${w}, ${h}]`);
    }

    clearTimeout(timeout);
    console.log('SMOKE OK');
    app.exit(0);
  } catch (err) {
    clearTimeout(timeout);
    console.error('SMOKE FAILED:', err);
    app.exit(1);
  }
}

app.whenReady().then(() => {
  store = createStore(app.getPath('userData'));
  settings = store.loadSettings();
  engine = new TimerEngine(settings);

  const preloadPath = path.join(__dirname, '..', 'preload.js');
  overlayManager = createOverlayManager({
    BrowserWindow,
    screen,
    preloadPath,
    getTheme: getResolvedTheme
  });

  createWindow();

  const initBuf = renderTrayBitmap({
    status: 'idle',
    minutes: settings.focusMin,
    progress: 1,
    colorHex: getResolvedTheme().phases.focus,
    size: 32
  });
  tray = new Tray(nativeImage.createFromBitmap(initBuf, { width: 32, height: 32 }));
  tray.on('click', toggleWindowVisibility);
  updateTray(engine.getState());
  rebuildTrayMenu();

  engine.on('state', (state) => {
    pushState(state);
    if (state.phase === 'focus' && !state.isExtension && overlayManager.isOpen()) {
      overlayManager.closeAll();
    }
  });

  engine.on('focus-complete', (entry) => {
    store.appendHistory(entry);
    if (win && !win.isDestroyed()) {
      win.webContents.send('stats:update', getStatsSummary(store.loadHistory()));
    }
  });

  engine.on('phase-end', ({ from, to }) => {
    const iconPath = path.join(__dirname, '..', '..', 'assets', 'icon.png');
    if (to === 'short' || to === 'long') {
      currentTip = pickTip(currentTip);
      if (win && !win.isDestroyed()) {
        win.webContents.send('timer:tip', currentTip);
      }
    }

    if (settings.notify && Notification.isSupported()) {
      let title = strings.notifications.breakDoneTitle;
      let body = strings.notifications.breakDoneBody;
      if (from === 'focus' && to === 'short') {
        title = strings.notifications.focusDoneTitle;
        body = strings.notifications.focusDoneBodyShort(settings.shortMin, currentTip);
      } else if (from === 'focus' && to === 'long') {
        title = strings.notifications.focusDoneTitle;
        body = strings.notifications.focusDoneBodyLong(settings.longMin);
      } else if (from === 'extension') {
        title = strings.notifications.extensionDoneTitle;
        body = strings.notifications.extensionDoneBody;
      }
      new Notification({ title, body, icon: iconPath }).show();
    }

    if (settings.sound && win && !win.isDestroyed()) {
      win.webContents.send('timer:ding', settings.volume);
    }

    if (settings.bringToFront && win && !win.isDestroyed()) {
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
      win.flashFrame(true);
    }

    const shouldOverlay =
      (settings.breakOverlay === 'all' && (to === 'short' || to === 'long')) ||
      (settings.breakOverlay === 'long' && to === 'long');
    if (shouldOverlay && !isSmoke) {
      overlayManager.show(engine.getState(), currentTip);
    }
  });

  idleMonitor = createIdleMonitor({
    powerMonitor,
    engine,
    getSettings: () => settings,
    onReturned: (awayMin) => {
      if (win && !win.isDestroyed()) {
        if (win.isMinimized()) win.restore();
        win.show();
        win.focus();
        win.webContents.send('idle:returned', { awayMin });
      }
    }
  });
  idleMonitor.start();

  nativeTheme.on('updated', () => {
    if (settings.followSystem) {
      const theme = getResolvedTheme();
      if (win && !win.isDestroyed()) {
        win.setBackgroundColor(theme.bg);
        win.webContents.send('theme:update', theme);
      }
      overlayManager.updateTheme(theme);
      lastTrayKey = '';
      updateTray(engine.getState());
    }
  });

  registerIpc();
  tickInterval = setInterval(() => engine.tick(), 250);

  if (isSmoke) {
    runSmokeTest();
  }
});

app.on('before-quit', () => {
  isQuitting = true;
  clearInterval(tickInterval);
  idleMonitor?.stop();
  overlayManager?.closeAll();
});

app.on('window-all-closed', () => {
  if (isQuitting) app.quit();
});

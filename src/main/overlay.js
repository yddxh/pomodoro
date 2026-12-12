const path = require('path');

function createOverlayManager({ BrowserWindow, screen, preloadPath, getTheme }) {
  let windows = [];
  let currentTip = '';

  function closeAll() {
    const list = windows;
    windows = [];
    for (const w of list) {
      if (w && !w.isDestroyed()) {
        w.close();
      }
    }
  }

  function show(state, tip) {
    closeAll();
    currentTip = tip || '';
    const displays = screen.getAllDisplays();
    const primary = screen.getPrimaryDisplay();
    const htmlPath = path.join(__dirname, '..', 'renderer', 'overlay.html');

    for (const display of displays) {
      const isPrimary = display.id === primary.id;
      const win = new BrowserWindow({
        x: display.bounds.x,
        y: display.bounds.y,
        width: display.bounds.width,
        height: display.bounds.height,
        frame: false,
        transparent: true,
        resizable: false,
        movable: false,
        skipTaskbar: true,
        focusable: isPrimary,
        show: false,
        webPreferences: {
          preload: preloadPath,
          contextIsolation: true,
          nodeIntegration: false
        }
      });

      win.setBounds(display.bounds);
      win.setAlwaysOnTop(true, 'screen-saver');

      win.loadFile(htmlPath, { query: { primary: isPrimary ? '1' : '0' } });
      win.webContents.once('did-finish-load', () => {
        if (win.isDestroyed()) return;
        win.webContents.send('overlay:init', {
          isPrimary,
          state,
          tip: currentTip,
          theme: getTheme()
        });
        if (isPrimary) {
          win.show();
          win.focus();
        } else {
          win.showInactive();
        }
      });

      win.on('closed', () => {
        windows = windows.filter((item) => item !== win);
      });

      windows.push(win);
    }
  }

  function update(state) {
    for (const win of windows) {
      if (win && !win.isDestroyed()) {
        win.webContents.send('timer:state', state);
      }
    }
  }

  function updateTheme(theme) {
    for (const win of windows) {
      if (win && !win.isDestroyed()) {
        win.webContents.send('theme:update', theme);
      }
    }
  }

  function isOpen() {
    return windows.some((w) => w && !w.isDestroyed());
  }

  return { show, update, updateTheme, closeAll, isOpen };
}

module.exports = { createOverlayManager };

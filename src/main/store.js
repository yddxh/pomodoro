const fs = require('fs');
const path = require('path');

const DEFAULT_SETTINGS = {
  focusMin: 25,
  shortMin: 5,
  longMin: 15,
  longEvery: 4,
  autoStartNext: false,
  notify: true,
  sound: true,
  volume: 0.6,
  bringToFront: true,
  alwaysOnTop: true,
  idleDetect: true,
  idleMin: 3,
  breakOverlay: 'long',
  theme: 'dark',
  followSystem: false,
  windowPos: null,
  miniPos: null,
  mini: false
};

function atomicWriteJson(filePath, data) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function createStore(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const settingsPath = path.join(dir, 'settings.json');
  const historyPath = path.join(dir, 'history.json');

  function loadSettings() {
    try {
      const raw = fs.readFileSync(settingsPath, 'utf8');
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { ...DEFAULT_SETTINGS };
      }
      return { ...DEFAULT_SETTINGS, ...parsed };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  function saveSettings(settings) {
    const merged = { ...DEFAULT_SETTINGS, ...settings };
    atomicWriteJson(settingsPath, merged);
    return merged;
  }

  function loadHistory() {
    try {
      const raw = fs.readFileSync(historyPath, 'utf8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function appendHistory(entry) {
    const list = loadHistory();
    list.push(entry);
    atomicWriteJson(historyPath, list);
    return list;
  }

  return {
    loadSettings,
    saveSettings,
    loadHistory,
    appendHistory
  };
}

module.exports = { createStore, DEFAULT_SETTINGS };

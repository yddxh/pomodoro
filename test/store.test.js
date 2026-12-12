const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createStore, DEFAULT_SETTINGS } = require('../src/main/store');

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'pomo-store-test-'));
}

test('store returns defaults on first load and persists saved settings', () => {
  const dir = makeTempDir();
  try {
    const store = createStore(dir);
    assert.deepEqual(store.loadSettings(), DEFAULT_SETTINGS);

    store.saveSettings({ focusMin: 45, theme: 'nord' });
    const loaded = store.loadSettings();
    assert.equal(loaded.focusMin, 45);
    assert.equal(loaded.theme, 'nord');
    assert.equal(loaded.shortMin, 5);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('store falls back to defaults when JSON is corrupted', () => {
  const dir = makeTempDir();
  try {
    fs.writeFileSync(path.join(dir, 'settings.json'), '{not valid json', 'utf8');
    fs.writeFileSync(path.join(dir, 'history.json'), 'broken', 'utf8');
    const store = createStore(dir);
    assert.deepEqual(store.loadSettings(), DEFAULT_SETTINGS);
    assert.deepEqual(store.loadHistory(), []);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('store appends multiple history entries atomically', () => {
  const dir = makeTempDir();
  try {
    const store = createStore(dir);
    store.appendHistory({ startedAt: 1, endedAt: 2, minutes: 25, intent: 'A' });
    store.appendHistory({ startedAt: 3, endedAt: 4, minutes: 25, intent: 'B' });
    const hist = store.loadHistory();
    assert.equal(hist.length, 2);
    assert.equal(hist[1].intent, 'B');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

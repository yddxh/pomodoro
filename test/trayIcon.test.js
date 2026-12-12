const test = require('node:test');
const assert = require('node:assert/strict');
const { renderTrayBitmap } = require('../src/main/trayIcon');

test('tray bitmap has 32x32x4 bytes, transparent corners, and distinct digits', () => {
  const buf5 = renderTrayBitmap({ status: 'running', minutes: 5, progress: 0.2, colorHex: '#e5484d', size: 32 });
  const buf25 = renderTrayBitmap({ status: 'running', minutes: 25, progress: 1.0, colorHex: '#e5484d', size: 32 });

  assert.equal(buf5.length, 32 * 32 * 4);
  assert.equal(buf25.length, 32 * 32 * 4);

  // Check 4 corners are transparent (alpha === 0)
  const corners = [
    3,
    (31 * 4) + 3,
    (31 * 32 * 4) + 3,
    ((32 * 32 - 1) * 4) + 3
  ];
  for (const idx of corners) {
    assert.equal(buf25[idx], 0);
  }

  // Center pixel should be opaque
  const centerAlpha = buf25[(16 * 32 + 16) * 4 + 3];
  assert.ok(centerAlpha > 0);

  assert.notEqual(Buffer.compare(buf5, buf25), 0);
});

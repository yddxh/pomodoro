const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { renderIcon, encodePng } = require('../scripts/gen-icon');

test('generated icon PNG has valid signature and 256x256 IHDR', () => {
  const iconPath = path.join(__dirname, '..', 'assets', 'icon.png');
  const png = fs.readFileSync(iconPath);

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(Buffer.compare(png.subarray(0, 8), sig), 0);
  assert.equal(png.subarray(12, 16).toString('ascii'), 'IHDR');
  assert.equal(png.readUInt32BE(16), 256);
  assert.equal(png.readUInt32BE(20), 256);

  // Also test renderIcon + encodePng directly
  const { width, height, rgba } = renderIcon(64);
  const smallPng = encodePng(width, height, rgba);
  assert.equal(smallPng.readUInt32BE(16), 64);
  assert.equal(smallPng.readUInt32BE(20), 64);
});

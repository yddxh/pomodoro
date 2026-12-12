// 3x5 pixel digits scaled 2x -> 6x10 px per digit
const DIGITS = {
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'],
  '7': ['111', '001', '001', '010', '010'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111']
};

function parseHex(hex) {
  const clean = String(hex || '#e5484d').replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function setPixelBGRA(buf, width, x, y, r, g, b, a) {
  if (x < 0 || y < 0 || x >= width) return;
  const idx = (y * width + x) * 4;
  if (idx < 0 || idx + 3 >= buf.length) return;
  const srcA = a / 255;
  const dstA = buf[idx + 3] / 255;
  const outA = srcA + dstA * (1 - srcA);
  if (outA <= 0) return;
  buf[idx] = Math.round((b * srcA + buf[idx] * dstA * (1 - srcA)) / outA);
  buf[idx + 1] = Math.round((g * srcA + buf[idx + 1] * dstA * (1 - srcA)) / outA);
  buf[idx + 2] = Math.round((r * srcA + buf[idx + 2] * dstA * (1 - srcA)) / outA);
  buf[idx + 3] = Math.round(outA * 255);
}

function drawDigits(buf, size, text) {
  const scale = size >= 32 ? 2 : 1;
  const glyphW = 3 * scale;
  const glyphH = 5 * scale;
  const gap = scale;
  const totalW = text.length * glyphW + (text.length - 1) * gap;
  const startX = Math.floor((size - totalW) / 2);
  const startY = Math.floor((size - glyphH) / 2);

  for (let i = 0; i < text.length; i++) {
    const rows = DIGITS[text[i]];
    if (!rows) continue;
    const gx = startX + i * (glyphW + gap);
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 3; c++) {
        if (rows[r][c] === '1') {
          for (let sy = 0; sy < scale; sy++) {
            for (let sx = 0; sx < scale; sx++) {
              setPixelBGRA(buf, size, gx + c * scale + sx, startY + r * scale + sy, 255, 255, 255, 255);
            }
          }
        }
      }
    }
  }
}

function renderTrayBitmap(options, colorHex, sizeArg) {
  let status = 'running';
  let minutes = 25;
  let progress = 1;
  let hex = colorHex || '#e5484d';
  let size = sizeArg || 32;

  if (typeof options === 'number') {
    minutes = options;
  } else if (options && typeof options === 'object') {
    status = options.status || 'running';
    minutes = options.minutes !== undefined ? options.minutes : 25;
    progress = options.progress !== undefined ? options.progress : 1;
    hex = options.colorHex || hex;
    size = options.size || size;
  }

  const buf = Buffer.alloc(size * size * 4);
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;

  if (status === 'idle') {
    const [cr, cg, cb] = parseHex(hex);
    const radius = size * 0.34;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dist = Math.hypot(x - cx, y - cy);
        const cov = Math.max(0, Math.min(1, radius + 0.5 - dist));
        if (cov > 0) {
          setPixelBGRA(buf, size, x, y, cr, cg, cb, Math.round(cov * 255));
        }
      }
    }
    return buf;
  }

  const activeHex = status === 'paused' ? '#6b6f76' : hex;
  const [ar, ag, ab] = parseHex(activeHex);
  const outerR = size * 0.46;
  const innerR = outerR - Math.max(2, Math.round(size * 0.1));
  const clampedProgress = Math.max(0, Math.min(1, progress));
  const maxAngle = clampedProgress * Math.PI * 2;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);

      // Dark inner background disc for digit contrast
      if (dist <= innerR + 0.5) {
        const innerCov = Math.max(0, Math.min(1, innerR + 0.5 - dist));
        setPixelBGRA(buf, size, x, y, 27, 28, 32, Math.round(innerCov * 225));
      }

      // Outer ring (between innerR and outerR)
      const outerCov = Math.max(0, Math.min(1, outerR + 0.5 - dist));
      const holeCov = Math.max(0, Math.min(1, dist - (innerR - 0.5)));
      const ringAlpha = Math.min(outerCov, holeCov);
      if (ringAlpha > 0) {
        // Dark track underneath
        setPixelBGRA(buf, size, x, y, 45, 48, 56, Math.round(ringAlpha * 235));
        // Clockwise from 12 o'clock (-PI/2)
        let angle = Math.atan2(dy, dx) + Math.PI / 2;
        if (angle < 0) angle += Math.PI * 2;
        if (clampedProgress > 0 && angle <= maxAngle) {
          setPixelBGRA(buf, size, x, y, ar, ag, ab, Math.round(ringAlpha * 255));
        }
      }
    }
  }

  const displayMin = Math.min(99, Math.max(0, Math.round(minutes)));
  drawDigits(buf, size, String(displayMin));
  return buf;
}

module.exports = { renderTrayBitmap };

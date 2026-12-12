const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  if (typeof zlib.crc32 === 'function') {
    return zlib.crc32(buf) >>> 0;
  }
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([len, combined, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter None
    const srcStart = y * width * 4;
    Buffer.from(rgba.buffer, rgba.byteOffset + srcStart, width * 4).copy(raw, rowStart + 1);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0))
  ]);
}

function blendOver(dstR, dstG, dstB, dstA, srcR, srcG, srcB, srcA) {
  const outA = srcA + dstA * (1 - srcA);
  if (outA <= 1e-6) return [0, 0, 0, 0];
  const outR = (srcR * srcA + dstR * dstA * (1 - srcA)) / outA;
  const outG = (srcG * srcA + dstG * dstA * (1 - srcA)) / outA;
  const outB = (srcB * srcA + dstB * dstA * (1 - srcA)) / outA;
  return [outR, outG, outB, outA];
}

function pointInStar(px, py, cx, cy, outerR, innerR, points, rotRad) {
  const dx = px - cx;
  const dy = py - cy;
  const r = Math.hypot(dx, dy);
  if (r > outerR) return false;
  if (r <= innerR) return true;
  let angle = Math.atan2(dy, dx) - rotRad;
  const sector = (Math.PI * 2) / points;
  angle = ((angle % sector) + sector) % sector;
  const half = sector / 2;
  const a = Math.abs(angle - half);
  // Linear edge between outer vertex (outerR, 0) and inner vertex (innerR, half)
  const x1 = outerR;
  const y1 = 0;
  const x2 = innerR * Math.cos(half);
  const y2 = innerR * Math.sin(half);
  const rx = r * Math.cos(a);
  const ry = r * Math.sin(a);
  // Cross product to check which side of segment (x1,y1)->(x2,y2) the point is on
  const cross = (x2 - x1) * (ry - y1) - (y2 - y1) * (rx - x1);
  return cross >= 0;
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const wx = px - x1;
  const wy = py - y1;
  const lenSq = vx * vx + vy * vy;
  let t = lenSq > 0 ? (wx * vx + wy * vy) / lenSq : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
}

function sampleColor(u, v) {
  let r = 0;
  let g = 0;
  let b = 0;
  let a = 0;

  // 1. Flat tomato ellipse (#e5484d, bottom slightly darker)
  const ex = u / 0.80;
  const ey = (v - 0.11) / 0.69;
  const tomatoDist = ex * ex + ey * ey;
  if (tomatoDist <= 1.0) {
    // Subtle vertical shading towards bottom
    const t = Math.max(0, Math.min(1, (v - 0.12) / 0.72));
    const shade = t * t * 0.16;
    const baseR = 229 * (1 - shade) + 184 * shade;
    const baseG = 72 * (1 - shade) + 42 * shade;
    const baseB = 77 * (1 - shade) + 49 * shade;
    [r, g, b, a] = blendOver(r, g, b, a, baseR, baseG, baseB, 1);

    // 2. Top-left semi-transparent white highlight (tilted ellipse)
    const hx = u + 0.33;
    const hy = v + 0.16;
    const cosA = Math.cos(-0.62);
    const sinA = Math.sin(-0.62);
    const rx = hx * cosA - hy * sinA;
    const ry = hx * sinA + hy * cosA;
    if ((rx / 0.22) ** 2 + (ry / 0.095) ** 2 <= 1.0) {
      [r, g, b, a] = blendOver(r, g, b, a, 255, 255, 255, 0.36);
    }
    // Small secondary highlight dot
    const dx2 = (u + 0.50) / 0.055;
    const dy2 = (v + 0.01) / 0.055;
    if (dx2 * dx2 + dy2 * dy2 <= 1.0) {
      [r, g, b, a] = blendOver(r, g, b, a, 255, 255, 255, 0.28);
    }
  }

  // 3. Green calyx (5-pointed star) at top of tomato
  if (pointInStar(u, v, 0, -0.52, 0.34, 0.13, 5, -Math.PI / 2 + Math.PI / 5)) {
    [r, g, b, a] = blendOver(r, g, b, a, 48, 164, 108, 1);
  }

  // 4. Green stem curving slightly right
  const stemDist = distToSegment(u, v, 0, -0.52, 0.08, -0.82);
  if (stemDist <= 0.055) {
    [r, g, b, a] = blendOver(r, g, b, a, 40, 148, 96, 1);
  }

  return [r, g, b, a];
}

function renderIcon(size = 256) {
  const rgba = Buffer.alloc(size * size * 4);
  const sub = 4;
  const samples = sub * sub;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let sumA = 0;

      for (let sy = 0; sy < sub; sy++) {
        for (let sx = 0; sx < sub; sx++) {
          const px = x + (sx + 0.5) / sub;
          const py = y + (sy + 0.5) / sub;
          const u = (px / size) * 2 - 1;
          const v = (py / size) * 2 - 1;
          const [sr, sg, sb, sa] = sampleColor(u, v);
          sumR += sr * sa;
          sumG += sg * sa;
          sumB += sb * sa;
          sumA += sa;
        }
      }

      const avgA = sumA / samples;
      const idx = (y * size + x) * 4;
      if (avgA > 1e-6) {
        rgba[idx] = Math.min(255, Math.round(sumR / sumA));
        rgba[idx + 1] = Math.min(255, Math.round(sumG / sumA));
        rgba[idx + 2] = Math.min(255, Math.round(sumB / sumA));
        rgba[idx + 3] = Math.min(255, Math.round(avgA * 255));
      } else {
        rgba[idx] = 0;
        rgba[idx + 1] = 0;
        rgba[idx + 2] = 0;
        rgba[idx + 3] = 0;
      }
    }
  }

  return { width: size, height: size, rgba };
}

if (require.main === module) {
  const outPath = path.join(__dirname, '..', 'assets', 'icon.png');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const { width, height, rgba } = renderIcon(256);
  const png = encodePng(width, height, rgba);
  fs.writeFileSync(outPath, png);
  console.log(`Generated ${outPath} (${png.length} bytes)`);
}

module.exports = { renderIcon, encodePng };

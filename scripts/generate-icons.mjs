import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const iconsDir = path.resolve(__dirname, '..', 'public', 'icons');
fs.mkdirSync(iconsDir, { recursive: true });

// CRC32 lookup table for PNG chunks
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter type None
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// Signed distance to a rounded box centered at (0,0) with half-extents (bx, by) and radius r
function sdRoundedBox(px, py, bx, by, r) {
  const qx = Math.abs(px) - bx + r;
  const qy = Math.abs(py) - by + r;
  const outDist = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inDist = Math.min(Math.max(qx, qy), 0);
  return outDist + inDist - r;
}

// Check if normalized (u, v in [0, 1]) is inside the cream bookmark glyph
function bookmarkCoverage(u, v, paddingScale = 1) {
  // Re-map around center (0.5, 0.5) so maskable version can inset safely
  const nu = (u - 0.5) / paddingScale + 0.5;
  const nv = (v - 0.5) / paddingScale + 0.5;

  // Map back to SVG 32x32 viewBox coordinates
  const sx = nu * 32;
  const sy = nv * 32;

  // Bookmark body: x in [8.5, 23.5], top=5, bottom=26.5 with center notch upward to (16, 23)
  const left = 8.8;
  const right = 23.2;
  const top = 5.4;
  const cornerR = 2.4;

  // Distance to upper rounded rectangle [left..right, top..27]
  const cx = (left + right) / 2;
  const cy = (top + 27.5) / 2;
  const dOuter = sdRoundedBox(sx - cx, sy - cy, (right - left) / 2, (27.5 - top) / 2, cornerR);

  // Notch triangle cutout at bottom: (9.2, 26.8) -> (16, 22.6) -> (22.8, 26.8)
  const midX = 16;
  const tipY = 22.5;
  const baseY = 26.8;
  const slope = (baseY - tipY) / (right - midX);
  const notchY = tipY + Math.abs(sx - midX) * slope;

  // Signed distance upward from bottom V-notch edge
  const perp = (sy - notchY) / Math.hypot(1, slope);
  const dNotch = -perp;

  const dShape = Math.max(dOuter, -dNotch);

  // Bookmark fold crease line accent inside bookmark
  const ribbonLine = Math.abs(sy - 10.6) - 0.55;
  const inHeaderStripe = ribbonLine < 0 && sx > 11.4 && sx < 20.6;

  return { dShape, inHeaderStripe };
}

function renderIcon(size, maskable = false) {
  const rgba = Buffer.alloc(size * size * 4);
  const aa = 1.25 / size;

  // Colors: Terracotta (#A65D3B -> top-left slightly warmer #B46844 to bottom-right #975031),
  // Cream bookmark (#FBF8F2), Inner stripe (#A65D3B subtle)
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const u = (px + 0.5) / size;
      const v = (py + 0.5) / size;

      // Rich subtle terracotta gradient
      const grad = (u * 0.45 + v * 0.55);
      const bgR = Math.round(180 - grad * 28);
      const bgG = Math.round(104 - grad * 22);
      const bgB = Math.round(68 - grad * 18);

      let outR = bgR;
      let outG = bgG;
      let outB = bgB;
      let outA = 255;

      if (!maskable) {
        const dBg = sdRoundedBox(u - 0.5, v - 0.5, 0.46, 0.46, 0.125);
        const alphaBg = Math.max(0, Math.min(1, 0.5 - dBg / aa));
        outA = Math.round(alphaBg * 255);
      }

      const scale = maskable ? 0.72 : 0.94;
      const { dShape } = bookmarkCoverage(u, v, scale);
      // Scale distance from viewBox 32x32 into UV space ~ dShape / 32
      const dGlyphUv = dShape / 32;
      const glyphCov = Math.max(0, Math.min(1, 0.5 - dGlyphUv / (aa * 1.15)));

      if (glyphCov > 0) {
        // Cream (#FBF8F2)
        const fR = 251;
        const fG = 248;
        const fB = 242;
        outR = Math.round(outR * (1 - glyphCov) + fR * glyphCov);
        outG = Math.round(outG * (1 - glyphCov) + fG * glyphCov);
        outB = Math.round(outB * (1 - glyphCov) + fB * glyphCov);
      }

      // Draw a subtle horizontal bookmark ruled detail line in terracotta
      const nu = (u - 0.5) / scale + 0.5;
      const nv = (v - 0.5) / scale + 0.5;
      const sx = nu * 32;
      const sy = nv * 32;
      if (glyphCov > 0.6 && sx > 11.8 && sx < 20.2 && Math.abs(sy - 11.2) < 0.7) {
        const lineCov = Math.max(0, Math.min(1, (0.7 - Math.abs(sy - 11.2)) * 2)) * 0.25;
        outR = Math.round(outR * (1 - lineCov) + bgR * lineCov);
        outG = Math.round(outG * (1 - lineCov) + bgG * lineCov);
        outB = Math.round(outB * (1 - lineCov) + bgB * lineCov);
      }

      const idx = (py * size + px) * 4;
      rgba[idx] = outR;
      rgba[idx + 1] = outG;
      rgba[idx + 2] = outB;
      rgba[idx + 3] = outA;
    }
  }

  return encodePng(size, size, rgba);
}

fs.writeFileSync(path.join(iconsDir, 'icon-192.png'), renderIcon(192, false));
fs.writeFileSync(path.join(iconsDir, 'icon-512.png'), renderIcon(512, false));
fs.writeFileSync(path.join(iconsDir, 'icon-maskable-512.png'), renderIcon(512, true));

console.log('Generated PWA PNG icons in public/icons/');

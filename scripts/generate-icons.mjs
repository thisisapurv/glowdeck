import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const BUILD_DIR = path.resolve("build");
fs.mkdirSync(BUILD_DIR, { recursive: true });

// CRC32 lookup table for PNG chunk checksums.
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const tag = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([tag, data])), 0);
  return Buffer.concat([len, tag, data, crc]);
}

function encodePng(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function roundedRectSdf(px, py, x, y, w, h, r) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const qx = Math.abs(px - cx) - (w / 2 - r);
  const qy = Math.abs(py - cy) - (h / 2 - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

const lerp = (a, b, t) => a + (b - a) * t;

function blendOver(dst, r, g, b, alpha) {
  if (alpha <= 0) return;
  const a = Math.min(1, Math.max(0, alpha));
  const inv = 1 - a;
  dst[0] = r * a + dst[0] * inv;
  dst[1] = g * a + dst[1] * inv;
  dst[2] = b * a + dst[2] * inv;
  dst[3] = a * 255 + dst[3] * inv;
}

/** Rasterizes the Glowdeck keycap emblem from public/favicon.svg at any square pixel size. */
function renderIconRgba(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const scale = size / 256;
  const aa = 1 / scale;

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const sx = (px + 0.5) / scale;
      const sy = (py + 0.5) / scale;
      const pixel = [0, 0, 0, 0];

      // Base dark tile
      const dBg = roundedRectSdf(sx, sy, 0, 0, 256, 256, 56);
      blendOver(pixel, 0x12, 0x12, 0x1c, 0.5 - dBg / aa);

      // Neon lime (#b6ff3c) to magenta (#ff2fb3) gradient keycap rim
      const dRim = roundedRectSdf(sx, sy, 44, 52, 168, 152, 34);
      const t = Math.min(1, Math.max(0, (sx + sy) / 512));
      blendOver(pixel, lerp(0xb6, 0xff, t), lerp(0xff, 0x2f, t), lerp(0x3c, 0xb3, t), 0.5 - dRim / aa);

      // Inner keycap top
      const dTop = roundedRectSdf(sx, sy, 62, 64, 132, 112, 22);
      blendOver(pixel, 0x1d, 0x1d, 0x2b, 0.5 - dTop / aa);

      // Glowing home-bar accent
      const dBar = roundedRectSdf(sx, sy, 92, 110, 72, 20, 10);
      blendOver(pixel, 0xb6, 0xff, 0x3c, 0.5 - dBar / aa);

      const idx = (py * size + px) * 4;
      rgba[idx] = Math.round(pixel[0]);
      rgba[idx + 1] = Math.round(pixel[1]);
      rgba[idx + 2] = Math.round(pixel[2]);
      rgba[idx + 3] = Math.round(pixel[3]);
    }
  }
  return rgba;
}

function packIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2); // ICON
  header.writeUInt16LE(entries.length, 4);

  const dirEntries = [];
  let offset = 6 + entries.length * 16;

  for (const { size, png } of entries) {
    const dir = Buffer.alloc(16);
    dir[0] = size >= 256 ? 0 : size;
    dir[1] = size >= 256 ? 0 : size;
    dir[2] = 0;
    dir[3] = 0;
    dir.writeUInt16LE(1, 4); // planes
    dir.writeUInt16LE(32, 6); // bpp
    dir.writeUInt32LE(png.length, 8);
    dir.writeUInt32LE(offset, 12);
    dirEntries.push(dir);
    offset += png.length;
  }

  return Buffer.concat([header, ...dirEntries, ...entries.map((e) => e.png)]);
}

const sizes = [16, 24, 32, 48, 64, 128, 256];
const pngs = sizes.map((size) => ({
  size,
  png: encodePng(size, size, renderIconRgba(size)),
}));

fs.writeFileSync(path.join(BUILD_DIR, "icon.ico"), packIco(pngs));
fs.writeFileSync(path.join(BUILD_DIR, "icon.png"), pngs.find((p) => p.size === 256).png);
fs.writeFileSync(path.join(BUILD_DIR, "tray.png"), pngs.find((p) => p.size === 32).png);
console.log("Generated build/icon.ico, build/icon.png, and build/tray.png");

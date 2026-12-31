// Gera os ícones PNG do PWA sem dependências (encoder PNG mínimo com zlib).
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
mkdirSync(outDir, { recursive: true });

const crcTable = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function encodePNG(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // filter: none
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const lerp = (a, b, t) => a + (b - a) * t;
function mix(c1, c2, t) {
  return [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];
}

// Distância com sinal para formas da nota musical (coordenadas normalizadas 0..1)
function sdEllipse(x, y, cx, cy, rx, ry, rot) {
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const dx = x - cx, dy = y - cy;
  const lx = dx * cos + dy * sin, ly = -dx * sin + dy * cos;
  const k = Math.hypot(lx / rx, ly / ry);
  return (k - 1) * Math.min(rx, ry);
}
function sdBox(x, y, cx, cy, hw, hh) {
  const dx = Math.abs(x - cx) - hw, dy = Math.abs(y - cy) - hh;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0);
}
function noteSDF(x, y) {
  // cabeça da nota (elipse inclinada), haste e bandeira
  const head = sdEllipse(x, y, 0.40, 0.70, 0.155, 0.115, -0.35);
  const stem = sdBox(x, y, 0.545, 0.44, 0.028, 0.27);
  const flag = sdEllipse(x, y, 0.635, 0.245, 0.115, 0.075, 0.55);
  return Math.min(head, stem, flag);
}

function render(size, { maskable = false } = {}) {
  const rgba = Buffer.alloc(size * size * 4);
  const top = [124, 58, 237]; // violeta
  const bottom = [219, 39, 119]; // rosa
  const radius = maskable ? 0 : 0.22;
  const scale = maskable ? 0.78 : 1; // zona segura do maskable
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = (px + 0.5) / size, y = (py + 0.5) / size;
      // fundo arredondado
      const qx = Math.abs(x - 0.5) - (0.5 - radius);
      const qy = Math.abs(y - 0.5) - (0.5 - radius);
      const dBg = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
      const aBg = Math.min(1, Math.max(0, 0.5 - dBg * size));
      const bg = mix(top, bottom, (x + y) / 2);
      // nota branca centralizada
      const nx = 0.5 + (x - 0.5) / scale, ny = 0.5 + (y - 0.5) / scale;
      const dNote = noteSDF(nx, ny);
      const aNote = Math.min(1, Math.max(0, 0.5 - dNote * size * scale));
      const i = (py * size + px) * 4;
      rgba[i] = lerp(bg[0], 255, aNote);
      rgba[i + 1] = lerp(bg[1], 255, aNote);
      rgba[i + 2] = lerp(bg[2], 255, aNote);
      rgba[i + 3] = Math.round(255 * aBg);
    }
  }
  return encodePNG(size, rgba);
}

writeFileSync(join(outDir, 'icon-192.png'), render(192));
writeFileSync(join(outDir, 'icon-512.png'), render(512));
writeFileSync(join(outDir, 'icon-maskable-512.png'), render(512, { maskable: true }));
writeFileSync(join(outDir, 'apple-touch-icon.png'), render(180, { maskable: true }));
console.log('Ícones gerados em public/');

// Generates the PWA icons (PNG) with built-in modules only: the Thuisbios clapperboard logo (teal-to-blue gradient) centred on the navy brand background, anti-aliased by supersampling.
// Run: npm run icons -w apps/remote
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

const BG = [0x07, 0x10, 0x1a];
const TEAL = [0x5e, 0xea, 0xd4];
const BLUE = [0x38, 0xbd, 0xf8];

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
};

function png(size, pixel) {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b] = pixel(x / size, y / size);
      const o = y * (size * 3 + 1) + 1 + x * 3;
      raw[o] = r;
      raw[o + 1] = g;
      raw[o + 2] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

// Logo geometry in the 64x64 viewBox; the mark spans x 10..54 (44 units), centred on y = 34.2 (see Logo.tsx).
const BODY = { x: 10, y: 27, w: 44, h: 27, r: 4.3 };
const ARM = { x: 10, y: 15.2, w: 44, h: 10, r: 2.5 };
const ROT = { cx: 10, cy: 25.2, a: (-14 * Math.PI) / 180 };
const CUTS = [
  [[15.28, 26.2], [20.78, 14.2], [25.62, 14.2], [20.12, 26.2]],
  [[27.6, 26.2], [33.1, 14.2], [37.94, 14.2], [32.44, 26.2]],
  [[39.92, 26.2], [45.42, 14.2], [50.26, 14.2], [44.76, 26.2]],
];
const CENTER = { x: 32, y: 34.2 };
const FILL = 0.64; // share of the icon width taken by the 44-unit mark

const inRRect = (px, py, { x, y, w, h, r }) => {
  const dx = Math.max(Math.abs(px - (x + w / 2)) - (w / 2 - r), 0);
  const dy = Math.max(Math.abs(py - (y + h / 2)) - (h / 2 - r), 0);
  return dx * dx + dy * dy <= r * r;
};
const inPoly = (px, py, pts) => {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
/** Gradient colour at a point of a shape: diagonal, top-left to bottom-right of its own bounding box. */
const grad = (px, py, { x, y, w, h }) => mix(TEAL, BLUE, Math.min(1, Math.max(0, ((px - x) / w + (py - y) / h) / 2)));

/** Colour of the logo at a point in viewBox units, or null for background. */
function logoAt(px, py) {
  if (inRRect(px, py, BODY)) return grad(px, py, BODY);
  // Inverse-rotate into the arm's own frame.
  const dx = px - ROT.cx;
  const dy = py - ROT.cy;
  const c = Math.cos(-ROT.a);
  const s = Math.sin(-ROT.a);
  const qx = ROT.cx + dx * c - dy * s;
  const qy = ROT.cy + dx * s + dy * c;
  if (inRRect(qx, qy, ARM) && !CUTS.some((p) => inPoly(qx, qy, p))) return grad(qx, qy, ARM);
  return null;
}

/** `scale` shrinks the mark so the maskable icon keeps it inside the safe zone (center 80%). */
function icon(size, { scale }) {
  const unit = (FILL * scale * size) / 44; // pixels per viewBox unit
  const N = 4; // N x N supersampling
  return png(size, (u, v) => {
    const x0 = u * size;
    const y0 = v * size;
    let r = 0;
    let g = 0;
    let b = 0;
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        const sx = x0 + (i + 0.5) / N;
        const sy = y0 + (j + 0.5) / N;
        const col = logoAt(CENTER.x + (sx - size / 2) / unit, CENTER.y + (sy - size / 2) / unit) || BG;
        r += col[0];
        g += col[1];
        b += col[2];
      }
    }
    const n = N * N;
    return [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
  });
}

const out = new URL('../public/', import.meta.url);
mkdirSync(out, { recursive: true });
const write = (name, buf) => writeFileSync(new URL(name, out), buf);
write('icon-192.png', icon(192, { scale: 1 }));
write('icon-512.png', icon(512, { scale: 1 }));
write('icon-maskable-512.png', icon(512, { scale: 0.8 }));
write('apple-touch-icon.png', icon(180, { scale: 1 }));
console.log('Icons written to apps/remote/public');

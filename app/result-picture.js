/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — a picture for an assistant: no words on it (the numbers go in the tool's text). */
/**
 * result-picture.js — FX.1217: a PNG of a study's result for an assistant (DOM-free; the same code runs in the window and in Node).
 * The result's plot mesh (triangles, a value per vertex) is drawn from one side with a z-buffer and a plain light, in the colors the
 * Simulation workspace uses (sim-ui.js colormap), with the color bar along the bottom (blue = low end of the range, red = high end;
 * for the safety factor the ends are swapped by `rev`).
 *
 *   resultPicture({ positions, indices, values, lo, hi, rev?, width?, height?, view? }) → { png: Uint8Array, width, height, covered }
 *       positions: Float32Array xyz (mm, model axes with Y up); indices: Uint32Array; values: one number per vertex (NaN = grey)
 *       view: 'iso' (default) | 'front' | 'top' | 'right'; covered = share of the picture's drawing area the part fills (0..1)
 */
import { colormap } from './sim-ui.js';

const GREY = [0.62, 0.62, 0.62];

function crcTable() { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; }
const CRC = crcTable();
const crc32 = (u8) => { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const u32 = (n) => new Uint8Array([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
const cat = (list) => { const n = list.reduce((s, a) => s + a.length, 0), out = new Uint8Array(n); let o = 0; for (const a of list) { out.set(a, o); o += a.length; } return out; };
function chunk(type, data) { const t = new Uint8Array([...type].map((c) => c.charCodeAt(0))), body = cat([t, data]); return cat([u32(data.length), body, u32(crc32(body))]); }

/** An RGB image (Uint8Array w*h*3) as a PNG: stored (uncompressed) deflate blocks, so no library is needed. */
export function encodePng(rgb, w, h) {
  const raw = new Uint8Array(h * (1 + w * 3));
  for (let y = 0; y < h; y++) { raw[y * (1 + w * 3)] = 0; raw.set(rgb.subarray(y * w * 3, (y + 1) * w * 3), y * (1 + w * 3) + 1); }
  const blocks = [new Uint8Array([0x78, 0x01])];
  for (let i = 0; i < raw.length; i += 65535) {
    const part = raw.subarray(i, Math.min(raw.length, i + 65535)), last = i + 65535 >= raw.length ? 1 : 0;
    blocks.push(new Uint8Array([last, part.length & 255, part.length >> 8, ~part.length & 255, (~part.length >> 8) & 255]), part);
  }
  let a = 1, b = 0; for (let i = 0; i < raw.length; i++) { a = (a + raw[i]) % 65521; b = (b + a) % 65521; }
  blocks.push(u32(((b << 16) | a) >>> 0));
  const ihdr = cat([u32(w), u32(h), new Uint8Array([8, 2, 0, 0, 0])]);
  return cat([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', cat(blocks)), chunk('IEND', new Uint8Array(0))]);
}

/** Base64 of bytes, in a page (btoa) or in Node (Buffer). */
export function base64(u8) {
  if (typeof Buffer !== 'undefined') return Buffer.from(u8).toString('base64');
  let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}

const VIEWS = { iso: [Math.PI * 0.22, Math.PI * 0.19], front: [0, 0], top: [0, Math.PI / 2], right: [Math.PI / 2, 0] };

export function resultPicture({ positions, indices, values, lo, hi, rev = false, width = 720, height = 540, view = 'iso' }) {
  const W = Math.max(120, Math.min(1600, width | 0)), H = Math.max(90, Math.min(1200, height | 0)), bar = Math.max(14, Math.round(H * 0.04)), area = H - bar - 12;
  const [az, el] = VIEWS[view] || VIEWS.iso, ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el);
  const nv = positions.length / 3, X = new Float64Array(nv), Y = new Float64Array(nv), Z = new Float64Array(nv);
  // turn about the vertical (Y) axis by az, then tip by el; x right, y up, z toward the viewer
  for (let v = 0; v < nv; v++) {
    const x = positions[3 * v], y = positions[3 * v + 1], z = positions[3 * v + 2];
    const x1 = ca * x + sa * z, z1 = -sa * x + ca * z;
    X[v] = x1; Y[v] = ce * y - se * z1; Z[v] = se * y + ce * z1;
  }
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let v = 0; v < nv; v++) { if (X[v] < x0) x0 = X[v]; if (X[v] > x1) x1 = X[v]; if (Y[v] < y0) y0 = Y[v]; if (Y[v] > y1) y1 = Y[v]; }
  const span = Math.max(x1 - x0, y1 - y0, 1e-9), s = Math.min((W - 24) / (x1 - x0 || span), (area - 12) / (y1 - y0 || span)), ox = (W - s * (x1 - x0)) / 2, oy = 6 + (area - s * (y1 - y0)) / 2;
  const px = (v) => ox + s * (X[v] - x0), py = (v) => oy + s * (y1 - Y[v]);
  const rgb = new Uint8Array(W * H * 3).fill(255), zbuf = new Float32Array(W * H).fill(-Infinity);
  const range = hi - lo || 1, col = new Float32Array(nv * 3);
  for (let v = 0; v < nv; v++) {
    const val = values[v], c = Number.isFinite(val) ? colormap(rev ? 1 - (val - lo) / range : (val - lo) / range) : GREY;
    col[3 * v] = c[0]; col[3 * v + 1] = c[1]; col[3 * v + 2] = c[2];
  }
  let filled = 0;
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const a = indices[t], b = indices[t + 1], c = indices[t + 2];
    const ax = px(a), ay = py(a), bx = px(b), by = py(b), cx = px(c), cy = py(c);
    const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(den) < 1e-9) continue;
    // a plain light from the viewer's upper left; both sides lit
    const ux = X[b] - X[a], uy = Y[b] - Y[a], uz = Z[b] - Z[a], vx = X[c] - X[a], vy = Y[c] - Y[a], vz = Z[c] - Z[a];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    const lit = 0.55 + 0.45 * Math.abs(nx * -0.35 + ny * 0.45 + nz * 0.82);
    const minx = Math.max(0, Math.floor(Math.min(ax, bx, cx))), maxx = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx))), miny = Math.max(0, Math.floor(Math.min(ay, by, cy))), maxy = Math.min(area + 5, Math.ceil(Math.max(ay, by, cy)));
    for (let y = miny; y <= maxy; y++) for (let x = minx; x <= maxx; x++) {
      const l1 = ((by - cy) * (x + 0.5 - cx) + (cx - bx) * (y + 0.5 - cy)) / den, l2 = ((cy - ay) * (x + 0.5 - cx) + (ax - cx) * (y + 0.5 - cy)) / den, l3 = 1 - l1 - l2;
      if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
      const z = l1 * Z[a] + l2 * Z[b] + l3 * Z[c], i = y * W + x;
      if (z <= zbuf[i]) continue;
      if (zbuf[i] === -Infinity) filled++;
      zbuf[i] = z;
      for (let k = 0; k < 3; k++) rgb[3 * i + k] = Math.max(0, Math.min(255, Math.round(255 * lit * (l1 * col[3 * a + k] + l2 * col[3 * b + k] + l3 * col[3 * c + k]))));
    }
  }
  for (let x = 12; x < W - 12; x++) { const c = colormap((x - 12) / (W - 25)); for (let y = H - bar - 2; y < H - 2; y++) for (let k = 0; k < 3; k++) rgb[3 * (y * W + x) + k] = Math.round(255 * c[k]); }
  return { png: encodePng(rgb, W, H), width: W, height: H, covered: filled / (W * area) };
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-shade.js (0.16 MW.1051): a drawing view shown shaded. DOM-free; a small software rasterizer of our own.
 *
 *   shadeView({ positions, indices, colors? }, basis, { pxPerMm, scale, light, color, maxSide }) → { width, height, rgba, box, pxPerMm }
 *
 * positions: model xyz (mm); indices: 3 per triangle; colors: per triangle [r, g, b] (0–255) or null (the plain `color`).
 * basis: { right, up, dir } unit model vectors, dir pointing at the viewer (the view's two sheet axes and its sight line).
 * box: [u0, v0, u1, v1] in VIEW millimeters (u along right, v along up), the part's whole outline in that view, so the picture's
 * corners go through the same view → sheet map the view's lines use. rgba is width × height × 4, top row first, alpha 255,
 * white where nothing is drawn (a JPEG has no alpha). pxPerMm is pixels per view millimeter (paper pixels per mm × scale).
 *
 * Flat color per triangle: its color × (0.35 + 0.65 · max(0, n · light)); back faces are skipped; a depth buffer keeps the
 * nearest surface; 2 × 2 samples per pixel are folded into the pixel. Memory is bounded: the picture is made in bands of rows.
 */
export const SHADE_MAX_SIDE = 2400;
export const SHADE_PX_PER_PAPER_MM = 200 / 25.4;   // 200 pixels per inch of paper
export const SHADE_LIGHT = [-0.5, 0.6, 0.62];   // in the view's axes (right, up, toward the viewer): from the upper left
export const SHADE_BODY = [200, 206, 214];   // the 3D view's plain body color, #c8ced6
const SS = 2, BAND = 64;   // samples per pixel side; pixel rows per band


/** Pixels per view millimeter for a view at `scale`: 200 pixels per inch of paper, the longer side no more than maxSide. */
export function shadePixels(wMm, hMm, scale, { pxPerMm = SHADE_PX_PER_PAPER_MM, maxSide = SHADE_MAX_SIDE } = {}) {
  let k = pxPerMm * scale;
  const side = Math.max(wMm, hMm) * k;
  if (side > maxSide) k *= maxSide / side;
  return k;
}

export function shadeView(mesh, basis, opts = {}) {
  const P = mesh.positions, I = mesh.indices, nt = Math.floor(I.length / 3);
  const light = (() => { const L = opts.light || SHADE_LIGHT, l = Math.hypot(L[0], L[1], L[2]) || 1; return [L[0] / l, L[1] / l, L[2] / l]; })();
  const base = opts.color || SHADE_BODY;
  const R = basis.right, U = basis.up, D = basis.dir;
  // the outline of the part in this view
  let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity;
  const nv = P.length / 3;
  const Q = new Float64Array(nv * 3);
  for (let i = 0; i < nv; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    const u = x * R[0] + y * R[1] + z * R[2], v = x * U[0] + y * U[1] + z * U[2], w = x * D[0] + y * D[1] + z * D[2];
    Q[i * 3] = u; Q[i * 3 + 1] = v; Q[i * 3 + 2] = w;
    if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v;
  }
  if (!(u1 >= u0) || nt === 0) return { width: 1, height: 1, rgba: new Uint8ClampedArray([255, 255, 255, 255]), box: [0, 0, 1, 1], pxPerMm: 1 };
  const wMm = Math.max(u1 - u0, 1e-6), hMm = Math.max(v1 - v0, 1e-6);
  const maxSide = opts.maxSide || SHADE_MAX_SIDE;
  let k = opts.pxPerMm ? opts.pxPerMm * (opts.scale || 1) : SHADE_PX_PER_PAPER_MM * (opts.scale || 1);
  if (Math.max(wMm, hMm) * k > maxSide) k = maxSide / Math.max(wMm, hMm);
  const width = Math.max(1, Math.min(maxSide, Math.round(wMm * k))), height = Math.max(1, Math.min(maxSide, Math.round(hMm * k)));
  // sample grid: exactly the box, so a picture corner is a box corner (no shift, no scale error)
  const sw = width * SS, sh = height * SS, sx = sw / wMm, sy = sh / hMm;
  // triangles facing the viewer, in sample coordinates (y down), with their packed shaded color
  const T = new Float32Array(nt * 9), shade = new Uint32Array(nt), ymin = new Int32Array(nt), ymax = new Int32Array(nt);
  let n = 0;
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    const ax = Q[a], ay = Q[a + 1], az = Q[a + 2], bx = Q[b], by = Q[b + 1], bz = Q[b + 2], cx = Q[c], cy = Q[c + 1], cz = Q[c + 2];
    // normal in view axes (the model's right-handed winding: counter-clockwise seen from outside)
    const ex = bx - ax, ey = by - ay, ez = bz - az, fx = cx - ax, fy = cy - ay, fz = cz - az;
    let nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx;
    const len = Math.hypot(nx, ny, nz);
    if (!(len > 1e-18) || nz <= 0) continue;   // degenerate, or a back face
    nx /= len; ny /= len; nz /= len;
    const lit = 0.35 + 0.65 * Math.max(0, nx * light[0] + ny * light[1] + nz * light[2]);
    const col = (mesh.colors && mesh.colors[t]) || base;
    const pr = Math.min(255, Math.round(col[0] * lit)), pg = Math.min(255, Math.round(col[1] * lit)), pb = Math.min(255, Math.round(col[2] * lit));
    const o = n * 9;
    T[o] = (ax - u0) * sx; T[o + 1] = (v1 - ay) * sy; T[o + 2] = az;
    T[o + 3] = (bx - u0) * sx; T[o + 4] = (v1 - by) * sy; T[o + 5] = bz;
    T[o + 6] = (cx - u0) * sx; T[o + 7] = (v1 - cy) * sy; T[o + 8] = cz;
    shade[n] = (255 << 24) | (pb << 16) | (pg << 8) | pr;
    ymin[n] = Math.max(0, Math.floor(Math.min(T[o + 1], T[o + 4], T[o + 7]) - 0.5));
    ymax[n] = Math.min(sh - 1, Math.ceil(Math.max(T[o + 1], T[o + 4], T[o + 7]) + 0.5));
    n++;
  }
  const rgba = new Uint8ClampedArray(width * height * 4);
  const bandRows = BAND * SS;
  const depth = new Float32Array(sw * bandRows), px = new Uint32Array(sw * bandRows);
  for (let y0 = 0; y0 < sh; y0 += bandRows) {
    const y1 = Math.min(sh, y0 + bandRows), rows = y1 - y0;
    depth.fill(-Infinity, 0, sw * rows); px.fill(0, 0, sw * rows);
    for (let t = 0; t < n; t++) {
      if (ymax[t] < y0 || ymin[t] >= y1) continue;
      const o = t * 9;
      const x0 = T[o], yy0 = T[o + 1], z0 = T[o + 2], x1 = T[o + 3], yy1 = T[o + 4], z1 = T[o + 5], x2 = T[o + 6], yy2 = T[o + 7], z2 = T[o + 8];
      const area = (x1 - x0) * (yy2 - yy0) - (x2 - x0) * (yy1 - yy0);
      if (Math.abs(area) < 1e-12) continue;
      const inv = 1 / area;
      const bx0 = Math.max(0, Math.floor(Math.min(x0, x1, x2) - 0.5)), bx1 = Math.min(sw - 1, Math.ceil(Math.max(x0, x1, x2) + 0.5));
      const ya = Math.max(y0, ymin[t]), yb = Math.min(y1 - 1, ymax[t]);
      const eps = -1e-7;
      const col = shade[t];
      for (let y = ya; y <= yb; y++) {
        const py = y + 0.5, row = (y - y0) * sw;
        for (let x = bx0; x <= bx1; x++) {
          const pxx = x + 0.5;
          const w0 = ((x1 - pxx) * (yy2 - py) - (x2 - pxx) * (yy1 - py)) * inv;
          const w1 = ((x2 - pxx) * (yy0 - py) - (x0 - pxx) * (yy2 - py)) * inv;
          const w2 = 1 - w0 - w1;
          if (w0 < eps || w1 < eps || w2 < eps) continue;
          const z = w0 * z0 + w1 * z1 + w2 * z2;
          if (z > depth[row + x]) { depth[row + x] = z; px[row + x] = col; }
        }
      }
    }
    // fold the samples of each pixel, white where nothing was drawn
    const pr0 = y0 / SS;
    for (let py = 0; py < rows / SS; py++) {
      for (let x = 0; x < width; x++) {
        let r = 0, g = 0, b = 0;
        for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) {
          const c = px[(py * SS + j) * sw + x * SS + i];
          if (c) { r += c & 255; g += (c >>> 8) & 255; b += (c >>> 16) & 255; } else { r += 255; g += 255; b += 255; }
        }
        const q = ((pr0 + py) * width + x) * 4, m = SS * SS;
        rgba[q] = Math.round(r / m); rgba[q + 1] = Math.round(g / m); rgba[q + 2] = Math.round(b / m); rgba[q + 3] = 255;
      }
    }
  }
  return { width, height, rgba, box: [u0, v0, u1, v1], pxPerMm: width / wMm };
}

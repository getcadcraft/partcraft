/* SPDX-License-Identifier: Apache-2.0 */
/** plate-fixtures.mjs — plates with a known truth for the plate reader (MW.1524), built with the part's own features. */
const R2 = (p) => [p[0], p[1]];
/** A sketch outline on the top plane (sketch y runs to -Z): a W x D rectangle with corners of radius r. */
export function roundedRect(W, D, r, id = 1) {
  const e = [], p = (x, y) => { const q = { id: 'p' + id++, type: 'point', x, y }; e.push(q); return q.id; };
  const X = W / 2, Y = D / 2;
  if (!r) { const c = [p(-X, -Y), p(X, -Y), p(X, Y), p(-X, Y)]; c.forEach((a, i) => e.push({ id: 'l' + id++, type: 'line', p1: a, p2: c[(i + 1) % 4] })); return e; }
  const a = p(-X + r, -Y), b = p(X - r, -Y), c = p(X, -Y + r), d = p(X, Y - r), f = p(X - r, Y), g = p(-X + r, Y), h = p(-X, Y - r), i = p(-X, -Y + r);
  const line = (x, y) => e.push({ id: 'l' + id++, type: 'line', p1: x, p2: y });
  const arc = (cx, cy, s, t) => e.push({ id: 'a' + id++, type: 'arc', c: p(cx, cy), s, e: t });
  line(a, b); arc(X - r, -Y + r, b, c); line(c, d); arc(X - r, Y - r, d, f); line(f, g); arc(-X + r, Y - r, g, h); line(h, i); arc(-X + r, -Y + r, i, a);
  return e;
}
/** A slot of length len between its end centers and width w, along x, about (x, y). */
export function slot(x, y, len, w) {
  const e = [], p = (id, a, b) => { e.push({ id, type: 'point', x: a, y: b }); return id; };
  const X = len / 2, r = w / 2;
  p('sa', x - X, y - r); p('sb', x + X, y - r); p('sc', x + X, y + r); p('sd', x - X, y + r); p('m1', x + X, y); p('m2', x - X, y);
  e.push({ id: 'sl1', type: 'line', p1: 'sa', p2: 'sb' }, { id: 'sa1', type: 'arc', c: 'm1', s: 'sb', e: 'sc' }, { id: 'sl2', type: 'line', p1: 'sc', p2: 'sd' }, { id: 'sa2', type: 'arc', c: 'm2', s: 'sd', e: 'sa' });
  return e;
}
export function plate(P, { outline, thickness = 6, holes = [], name = 'Plate' }) {
  const part = P.newPart(name); part.resolution = 256;
  const top = { kind: 'base', name: 'top' };
  const sk = P.addFeature(part, 'sketch', { plane: top, sketch: { entities: outline, constraints: [] } });
  const ex = P.addFeature(part, 'extrude', { sketch: sk.id, depth: thickness });
  for (const h of holes) {
    const hs = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: ex.id, face: h.face || 'end' }, sketch: { entities: h.at.map((q, i) => ({ id: 'q' + i, type: 'point', x: R2(q)[0], y: R2(q)[1] })), constraints: [] } });
    const { at, face, ...props } = h;
    P.addFeature(part, 'hole', { sketch: hs.id, through: true, depth: thickness, ...props });
  }
  return part;
}
export const gridAt = (nx, ny, step) => Array.from({ length: nx * ny }, (_, k) => [(k % nx - (nx - 1) / 2) * step, (Math.floor(k / nx) - (ny - 1) / 2) * step]);
export const ringAt = (n, d, from = 30, to = 360) => Array.from({ length: n }, (_, i) => { const a = (from + i * to / n) * Math.PI / 180; return [d / 2 * Math.cos(a), d / 2 * Math.sin(a)]; });
/** The brief's plate: 120 x 80 x 6, corners r10, 4 x 3 holes of 5 at 25, six 6.6 counterbored on a 50 circle, one slot. */
export const briefPlate = (P) => plate(P, {
  outline: [...roundedRect(120, 80, 10), ...slot(0, 0, 12, 5)], thickness: 6,
  holes: [{ at: gridAt(4, 3, 25), d: 5 }, { at: ringAt(6, 50), d: 6.6, kind: 'cbore', cboreD: 11, cboreDepth: 3 }],
});

/** Edge flips on flat neighbors until no sliver is left that a flip mends (Delaunay), so splitting makes even triangles. */
export function flip(m) {
  const P = m.positions, T = [];
  for (let i = 0; i < m.indices.length; i += 3) T.push([m.indices[i], m.indices[i + 1], m.indices[i + 2]]);
  const sub = (a, b) => [0, 1, 2].map((k) => P[3 * a + k] - P[3 * b + k]);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(...a);
  const normal = (t) => cross(sub(t[1], t[0]), sub(t[2], t[0]));
  const angle = (o, a, b) => { const u = sub(a, o), v = sub(b, o); return Math.atan2(len(cross(u, v)), dot(u, v)); };
  for (let pass = 0; pass < 200; pass++) {
    const owner = new Map(), edges = new Set(), dirty = new Uint8Array(T.length); let n = 0;
    T.forEach((t, i) => { for (let k = 0; k < 3; k++) { owner.set(t[k] + ':' + t[(k + 1) % 3], [i, k]); edges.add(t[k] + ':' + t[(k + 1) % 3]); } });
    for (const [key, [i, k]] of owner) {
      const [a, b] = key.split(':').map(Number), o = owner.get(b + ':' + a);
      if (!o || a > b || dirty[i] || dirty[o[0]]) continue;
      const c = T[i][(k + 2) % 3], d = T[o[0]][(o[1] + 2) % 3];
      if (c === d || edges.has(c + ':' + d) || edges.has(d + ':' + c)) continue;
      const n1 = normal(T[i]), n2 = normal(T[o[0]]);
      if (dot(n1, n2) < 0.99999 * len(n1) * len(n2) || angle(c, a, b) + angle(d, a, b) <= Math.PI + 1e-6) continue;
      const t1 = [c, a, d], t2 = [d, b, c];
      if (dot(normal(t1), n1) <= 0 || dot(normal(t2), n1) <= 0) continue;
      T[i] = t1; T[o[0]] = t2; dirty[i] = 1; dirty[o[0]] = 1; n++;
    }
    if (!n) break;
  }
  return { positions: P, indices: Uint32Array.from(T.flat()) };
}

/** A mesh with every edge longer than `most` split (both neighbors the same way), as a scan is dense. */
export function dense(m, most) {
  const P = Array.from(m.positions), mid = new Map();
  let T = []; for (let i = 0; i < m.indices.length; i += 3) T.push([m.indices[i], m.indices[i + 1], m.indices[i + 2]]);
  const len = (a, b) => Math.hypot(P[3 * a] - P[3 * b], P[3 * a + 1] - P[3 * b + 1], P[3 * a + 2] - P[3 * b + 2]);
  const half = (a, b) => { const k = a < b ? a + ':' + b : b + ':' + a; let v = mid.get(k); if (v === undefined) { v = P.length / 3; for (let j = 0; j < 3; j++) P.push((P[3 * a + j] + P[3 * b + j]) / 2); mid.set(k, v); } return v; };
  for (let pass = 0; pass < 40; pass++) {
    let split = false; const out = [];
    for (const t of T) {
      const s = [0, 1, 2].map((i) => len(t[i], t[(i + 1) % 3]) > most), n = s.filter(Boolean).length;
      if (!n) { out.push(t); continue; }
      split = true;
      const h = [0, 1, 2].map((i) => (s[i] ? half(t[i], t[(i + 1) % 3]) : null));
      if (n === 3) out.push([t[0], h[0], h[2]], [h[0], t[1], h[1]], [h[2], h[1], t[2]], [h[0], h[1], h[2]]);
      else {
        const r = n === 1 ? s.indexOf(true) : (s.indexOf(false) + 1) % 3;   // turn so that edge 0 (and 1 when two) is split
        const [a, b, c] = [t[r], t[(r + 1) % 3], t[(r + 2) % 3]], ab = h[r], bc = h[(r + 1) % 3];
        if (n === 1) out.push([a, ab, c], [ab, b, c]);
        else out.push([ab, b, bc], [a, ab, bc], [a, bc, c]);
      }
    }
    T = out; if (!split) break;
  }
  return { positions: Float64Array.from(P), indices: Uint32Array.from(T.flat()) };
}
/** One point for each place (an STL repeats them), then noise of standard deviation `sigma` on every coordinate (seeded). */
export function noisy(m, sigma, seed = 7) {
  const ids = new Map(), P = [], remap = [];
  for (let i = 0; i < m.positions.length / 3; i++) { const q = [0, 1, 2].map((j) => m.positions[3 * i + j]), k = q.map((x) => x.toFixed(4)).join(); if (!ids.has(k)) { ids.set(k, P.length / 3); P.push(...q); } remap.push(ids.get(k)); }
  let a = seed; const rnd = () => { a = (a * 1664525 + 1013904223) >>> 0; return (a + 1) / 4294967297; };
  for (let i = 0; i < P.length; i++) P[i] += sigma * Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
  return { positions: Float64Array.from(P), indices: Uint32Array.from(Array.from(m.indices, (v) => remap[v])) };
}
/** Drop `share` of the triangles of the face at the smallest height (Y), seeded: a scan with a poor side. */
export function thin(m, share, level, seed = 11) {
  let a = seed; const rnd = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
  const keep = [];
  for (let i = 0; i < m.indices.length; i += 3) {
    const t = [m.indices[i], m.indices[i + 1], m.indices[i + 2]];
    if (t.every((v) => Math.abs(m.positions[3 * v + 1] - level) < 0.6) && rnd() < share) continue;
    keep.push(...t);
  }
  return { positions: m.positions, indices: Uint32Array.from(keep) };
}

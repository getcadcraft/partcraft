/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-punch.js — MW.1676: a solid body as the tool of a formed shape (DOM-free). The body's triangles are copied into the step:
 *   punch = { v: [x, y, z, …], i: [a, b, c, …], g: [face number per triangle], rest: face number, through: [face numbers],
 *             from: null | { min, max } (the body of this part it was taken from: that body is left out of the sheet) }
 * The local frame stands the punch on its rest face: the face at z = 0, the punch toward +z, the long side of the face's outline
 * along x, the middle of that outline at the origin. Tools (the wall fills z = 0 … th, as in sheet-form.js):
 *   cut  the punch itself, reaching eps below the wall;
 *   add  the punch grown by th all round (the Minkowski sum with a ball), above the wall only, so the metal over the punch is th thick;
 *        a face that cuts through has that metal cut away beyond its plane.
 */
import { formWords } from './sheet-form-words.js';

export const PUNCH_MAX_TRIS = 4000;

const finite = (x, lo, hi) => typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const n4 = (v) => +(+v).toFixed(3);

/** True when the punch read from a file is well formed (its shape is judged at build time). */
export function punchNumbersOk(p) {
  if (p === null) return true;
  if (!p || typeof p !== 'object' || Array.isArray(p)) return false;
  const { v, i, g, rest, through, from } = p;
  if (!Array.isArray(v) || !Array.isArray(i) || !Array.isArray(g) || v.length % 3 || i.length % 3 || v.length < 12 || v.length > PUNCH_MAX_TRIS * 9 || i.length < 12 || i.length > PUNCH_MAX_TRIS * 3) return false;
  const nv = v.length / 3;
  if (!v.every((x) => finite(x, -1e5, 1e5)) || !i.every((x) => Number.isInteger(x) && x >= 0 && x < nv)) return false;
  const face = (x) => Number.isInteger(x) && x >= 0 && x < PUNCH_MAX_TRIS;
  if (g.length !== i.length / 3 || !g.every(face) || !face(rest) || !Array.isArray(through) || through.length > 64 || !through.every(face)) return false;
  const tri = (a) => Array.isArray(a) && a.length === 3 && a.every((x) => finite(x, -1e7, 1e7));
  return from === null || from === undefined || (!!from && tri(from.min) && tri(from.max));
}
/** A clean copy (only the known fields). */
export const copyPunch = (p) => (p ? { v: [...p.v], i: [...p.i], g: [...p.g], rest: p.rest, through: [...p.through], from: p.from ? { min: [...p.from.min], max: [...p.from.max] } : null } : null);

/**
 * One connected body out of a build's mesh: the triangles that hang together with triangle `seed`.
 * mesh: { positions, indices, triFace? }. → { punch } | { error }.
 */
export function capturePunch(mesh, seed = 0) {
  const P = mesh.positions, I = mesh.indices, nt = I.length / 3;
  const ids = new Map(), verts = [];
  const key = (k) => { const q = [0, 1, 2].map((a) => Math.round(P[k * 3 + a] * 1e5) / 1e5), s = q.join(','); let n = ids.get(s); if (n === undefined) { n = verts.length; ids.set(s, n); verts.push(q); } return n; };
  const tris = [];
  for (let t = 0; t < nt; t++) tris.push([key(I[t * 3]), key(I[t * 3 + 1]), key(I[t * 3 + 2])]);
  const root = verts.map((_, i) => i), find = (i) => { while (root[i] !== i) { root[i] = root[root[i]]; i = root[i]; } return i; };
  for (const [a, b, c] of tris) { root[find(a)] = find(b); root[find(b)] = find(c); }
  const home = find(tris[seed][0]), mine = [];
  for (let t = 0; t < nt; t++) if (find(tris[t][0]) === home && new Set(tris[t]).size === 3) mine.push(t);
  if (mine.length > PUNCH_MAX_TRIS) return { error: formWords('sheet.form.err.body_big', { max: PUNCH_MAX_TRIS }) };
  const used = new Map(), v = [], i = [], g = [], faceNo = new Map();
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const t of mine) {
    for (const k of tris[t]) {
      let n = used.get(k);
      if (n === undefined) { n = used.size; used.set(k, n); v.push(...verts[k]); for (let a = 0; a < 3; a++) { min[a] = Math.min(min[a], verts[k][a]); max[a] = Math.max(max[a], verts[k][a]); } }
      i.push(n);
    }
    const f = mesh.triFace ? mesh.triFace[t] : -1;
    if (!faceNo.has(f)) faceNo.set(f, faceNo.size);
    g.push(faceNo.get(f));
  }
  const punch = { v, i, g, rest: 0, through: [], from: { min, max } };
  punch.rest = defaultRest(punch);
  return { punch };
}

const pts = (p) => Array.from({ length: p.v.length / 3 }, (_, k) => [p.v[k * 3], p.v[k * 3 + 1], p.v[k * 3 + 2]]);
/** The faces of a punch: { g, n (area-weighted outward normal), flat, area, verts: Set }. */
export function punchFaces(p, verts = pts(p)) {
  const by = new Map();
  for (let t = 0; t < p.g.length; t++) {
    const [a, b, c] = [0, 1, 2].map((k) => p.i[t * 3 + k]);
    const x = cross(sub(verts[b], verts[a]), sub(verts[c], verts[a])), area = Math.hypot(...x) / 2;
    let f = by.get(p.g[t]);
    if (!f) by.set(p.g[t], f = { g: p.g[t], sum: [0, 0, 0], area: 0, verts: new Set(), tris: [] });
    for (let k = 0; k < 3; k++) f.sum[k] += x[k] / 2;
    f.area += area; f.verts.add(a); f.verts.add(b); f.verts.add(c); f.tris.push([a, b, c]);
  }
  return [...by.values()].map((f) => {
    const n = unit(f.sum), o = verts[f.verts.values().next().value];
    return { ...f, n, o, flat: [...f.verts].every((k) => Math.abs(dot(sub(verts[k], o), n)) < 2e-3) };
  }).sort((a, b) => a.g - b.g);
}
/** The flat face the punch would stand on: the largest flat one with all the body on one side of it. */
export function defaultRest(p) {
  const verts = pts(p);
  const ok = punchFaces(p, verts).filter((f) => f.flat && verts.every((q) => dot(sub(q, f.o), f.n) < 2e-3));
  ok.sort((a, b) => b.area - a.area || a.n[2] - b.n[2]);
  return ok.length ? ok[0].g : 0;
}

const hull2 = (l) => {
  const p = [...l].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => { const h = []; for (const q of list) { while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], q) <= 1e-10) h.pop(); h.push(q); } h.pop(); return h; };
  return [...half(p), ...half([...p].reverse())];
};

/**
 * The punch in its local frame: { verts, tris, faces (with local normals), size: [along, across], height, rest } or { error }.
 */
export function punchLocal(p) {
  if (!p) return { error: formWords('sheet.form.err.body_none') };
  const verts = pts(p), faces = punchFaces(p, verts), rest = faces.find((f) => f.g === p.rest);
  if (!rest || !rest.flat) return { error: formWords('sheet.form.err.body_rest') };
  const Z = rest.n.map((x) => -x), seed = Math.abs(Z[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const a = unit(sub(seed, Z.map((z) => z * dot(seed, Z)))), b = cross(Z, a);
  const flat = [...rest.verts].map((k) => [dot(verts[k], a), dot(verts[k], b)]), h = hull2(flat);
  let best = null;
  for (let k = 0; k < h.length; k++) {
    const q = h[(k + 1) % h.length], l = Math.hypot(q[0] - h[k][0], q[1] - h[k][1]);
    if (l < 1e-9) continue;
    let dx = (q[0] - h[k][0]) / l, dy = (q[1] - h[k][1]) / l;
    const box = (cx, cy) => { const us = h.map((r) => r[0] * cx + r[1] * cy), vs = h.map((r) => -r[0] * cy + r[1] * cx); return [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)]; };
    let bb = box(dx, dy);
    if (bb[1] - bb[0] < bb[3] - bb[2] - 1e-6) { [dx, dy] = [-dy, dx]; bb = box(dx, dy); }
    if (dx < -1e-9 || (Math.abs(dx) <= 1e-9 && dy < 0)) { dx = -dx; dy = -dy; bb = box(dx, dy); }
    const area = (bb[1] - bb[0]) * (bb[3] - bb[2]);
    if (!best || area < best.area - 1e-6) best = { area, dx, dy, bb };
  }
  if (!best) return { error: formWords('sheet.form.err.body_rest') };
  const { dx, dy, bb } = best;
  const X = unit([0, 1, 2].map((k) => a[k] * dx + b[k] * dy)), Y = cross(Z, X);
  const cx = (bb[0] + bb[1]) / 2, cy = (bb[2] + bb[3]) / 2, z0 = dot(verts[rest.verts.values().next().value], Z);
  const local = verts.map((q) => { const z = dot(q, Z) - z0; return [dot(q, X) - cx, dot(q, Y) - cy, Math.abs(z) < 2e-3 ? 0 : z]; });
  const turned = punchFaces(p, local), tris = [];
  for (let t = 0; t < p.g.length; t++) tris.push([p.i[t * 3], p.i[t * 3 + 1], p.i[t * 3 + 2]]);
  return { verts: local, tris, faces: turned, size: [bb[1] - bb[0], bb[3] - bb[2]], height: Math.max(...local.map((q) => q[2])), rest: p.rest, through: p.through };
}

/** One closed solid: every edge met once each way, one connected piece, a positive volume. */
function closedSolid({ verts, tris }) {
  const edges = new Map();
  for (const t of tris) for (let k = 0; k < 3; k++) { const s = t[k] + ',' + t[(k + 1) % 3]; edges.set(s, (edges.get(s) || 0) + 1); }
  for (const [s, n] of edges) { const [a, b] = s.split(','); if (n !== 1 || edges.get(b + ',' + a) !== 1) return false; }
  const root = verts.map((_, i) => i), find = (i) => { while (root[i] !== i) { root[i] = root[root[i]]; i = root[i]; } return i; };
  for (const [a, b, c] of tris) { root[find(a)] = find(b); root[find(b)] = find(c); }
  if (new Set(tris.map((t) => find(t[0]))).size !== 1) return false;
  return tris.reduce((s, [a, b, c]) => s + dot(verts[a], cross(verts[b], verts[c])), 0) > 1e-9;
}

/** Why the punch cannot press a sheet th thick, in words, or null. */
export function punchProblem(p, th) {
  const L = punchLocal(p);
  if (L.error) return L.error;
  if (!closedSolid(L)) return formWords('sheet.form.err.body_open');
  if (L.verts.some((q) => q[2] < 0)) return formWords('sheet.form.err.body_rest');
  for (const [a, b, c] of L.tris) {
    const n = cross(sub(L.verts[b], L.verts[a]), sub(L.verts[c], L.verts[a])), l = Math.hypot(...n);
    if (l > 1e-9 && n[2] / l < -1e-3 && !(L.verts[a][2] === 0 && L.verts[b][2] === 0 && L.verts[c][2] === 0)) return formWords('sheet.form.err.body_under');
  }
  const min = L.size[1];
  if (min < 2 * th - 1e-6) return formWords('sheet.form.err.body_small', { min: n4(2 * th) });
  if (L.height < 0.25 * th - 1e-9) return formWords('sheet.form.err.body_low', { min: n4(0.25 * th) });
  if (L.height > min / 2 + 1e-4) return formWords('sheet.form.err.body_tall', { have: n4(L.height), min: n4(min), max: n4(min / 2) });
  for (const g of L.through) { const f = L.faces.find((x) => x.g === g); if (!f || !f.flat || g === L.rest) return formWords('sheet.form.err.body_through'); }
  return null;
}

/** The outline of the punch seen from above (counter-clockwise), in its local frame. */
export function punchOutline(L) {
  // with no undercut the outline is the rest face's own boundary
  const rest = L.faces.find((f) => f.g === L.rest), edges = new Map();
  for (const t of rest.tris) for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3]; if (edges.has(b + ',' + a)) edges.delete(b + ',' + a); else edges.set(a + ',' + b, [a, b]); }
  const next = new Map([...edges.values()]);
  let best = [];
  const seen = new Set();
  for (const start of next.keys()) {
    const loop = [];
    for (let k = start; k !== undefined && !seen.has(k); k = next.get(k)) { seen.add(k); loop.push([L.verts[k][0], L.verts[k][1]]); }
    const area = (l) => Math.abs(l.reduce((s, q, i) => s + q[0] * l[(i + 1) % l.length][1] - l[(i + 1) % l.length][0] * q[1], 0));
    if (loop.length > 2 && (!best.length || area(loop) > area(best))) best = loop;
  }
  // the rest face is seen from below, so its boundary runs clockwise from above; corners in the middle of a straight side drop out
  const l = best.reverse();
  return l.filter((q, i) => { const a = l[(i + l.length - 1) % l.length], b = l[(i + 1) % l.length]; return Math.abs((q[0] - a[0]) * (b[1] - a[1]) - (q[1] - a[1]) * (b[0] - a[0])) > 1e-7; });
}

/** The cut lines of the faces that cut through, as segments on the wall (local frame). */
export function punchCuts(L) {
  const out = [];
  for (const g of L.through) {
    const f = L.faces.find((x) => x.g === g);
    if (!f) continue;
    const q = [...f.verts].map((k) => [L.verts[k][0], L.verts[k][1]]);
    if (Math.abs(f.n[2]) < 0.5) {   // an end or a side: the line across it at the wall
      const d = unit([-f.n[1], f.n[0], 0]), s = q.map((r) => r[0] * d[0] + r[1] * d[1]);
      out.push([q[s.indexOf(Math.min(...s))], q[s.indexOf(Math.max(...s))]]);
    } else { const h = hull2(q); h.forEach((r, i) => out.push([r, h[(i + 1) % h.length]])); }
  }
  return out;
}

/** The two tools: { add, cut } manifolds of M (T keeps the temporaries), in the punch's local frame on a wall 0 … th. */
export function punchTools(M, T, L, th, res) {
  const eps = 0.25 * th, n = Math.max(24, Math.min(48, Math.round((res || 64) / 2)));
  const mesh = new M.Mesh({ numProp: 3, vertProperties: new Float32Array(L.verts.flat()), triVerts: new Uint32Array(L.tris.flat()) });
  const solid = T(new M.Manifold(mesh));
  const loop = punchOutline(L);
  const foot = T(T(new M.CrossSection([loop], 'Positive')).extrude(eps));
  const cut = T(solid.add(T(foot.translate([0, 0, -eps]))));
  const ball = T(M.Manifold.sphere(th, n));
  const hull = T(solid.hull());
  const grown = hull.volume() - solid.volume() < 1e-6 * solid.volume() ? (() => {   // convex: the hull of the ball at every corner is the exact sum
    const bm = ball.getMesh(), bp = [];
    for (let k = 0; k < bm.vertProperties.length; k += bm.numProp) bp.push([bm.vertProperties[k], bm.vertProperties[k + 1], bm.vertProperties[k + 2]]);
    return T(M.Manifold.hull(L.verts.flatMap((v) => bp.map((b) => [v[0] + b[0], v[1] + b[1], v[2] + b[2]]))));
  })() : T(solid.minkowskiSum(ball));
  let add = T(grown.trimByPlane([0, 0, 1], th - eps));
  for (const g of L.through) {
    const f = L.faces.find((x) => x.g === g), N = f.n;
    const seed = Math.abs(N[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], a = unit(sub(seed, N.map((z) => z * dot(seed, N)))), b = cross(N, a);
    const flat = hull2([...f.verts].map((k) => [dot(L.verts[k], a), dot(L.verts[k], b)]));
    const d = dot(f.o, N), wide = T(T(new M.CrossSection([flat], 'Positive')).offset(1.5 * th, 'Miter', 2));
    const box = [];
    for (const r of wide.toPolygons().flat()) for (const h of [d - 1e-4, d + 2.5 * th]) box.push([0, 1, 2].map((k) => a[k] * r[0] + b[k] * r[1] + N[k] * h));
    add = T(add.subtract(T(T(M.Manifold.hull(box)).trimByPlane([0, 0, 1], th))));
  }
  return { add, cut, loop };
}

/** The bodies of a mesh (pieces that hang together): [{ seed (a triangle of it), tris, min, max }], the largest box first. */
export function meshBodies(mesh) {
  const P = mesh.positions, I = mesh.indices, nt = I.length / 3, ids = new Map(), root = [];
  const find = (i) => { while (root[i] !== i) { root[i] = root[root[i]]; i = root[i]; } return i; };
  const key = (k) => { const s = [0, 1, 2].map((a) => Math.round(P[k * 3 + a] * 1e5)).join(','); let n = ids.get(s); if (n === undefined) { n = root.length; root.push(n); ids.set(s, n); } return n; };
  const tris = [];
  for (let t = 0; t < nt; t++) { const c = [key(I[t * 3]), key(I[t * 3 + 1]), key(I[t * 3 + 2])]; tris.push(c); root[find(c[0])] = find(c[1]); root[find(c[1])] = find(c[2]); }
  const by = new Map();
  for (let t = 0; t < nt; t++) {
    const r = find(tris[t][0]);
    let b = by.get(r);
    if (!b) by.set(r, b = { seed: t, tris: 0, min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] });
    b.tris++;
    for (let k = 0; k < 3; k++) for (let a = 0; a < 3; a++) { const x = P[I[t * 3 + k] * 3 + a]; b.min[a] = Math.min(b.min[a], x); b.max[a] = Math.max(b.max[a], x); }
  }
  const diag = (b) => Math.hypot(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]);
  return [...by.values()].sort((a, b) => diag(b) - diag(a));
}

/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — no words for people here (the card, asm-simplify-ui.js, says them). */
/**
 * asm-simplify.js — 0.14 MW.154: a simplified copy of an assembly, its outside without its insides (DOM-free, no three.js; millimetres;
 * Node-tested in tools/partcraft-test/test-asm-simplify.mjs). Made on the facets the assembly already holds; nothing here changes the assembly.
 *
 * What is outside is found by LOOKING: the parts are drawn orthographically from 26 directions (the faces, edges and corners of a cube) into
 * our own depth buffer that remembers which part owns each pixel. A part that owns at least MIN_PIXELS pixels in some direction is seen.
 * `resolves` (the assembly's diagonal / the picture size) is the width of one pixel: a gap narrower than that may hide what is behind it.
 * A part that alone holds one of the six extreme faces of the bounding box is kept whatever the picture says (it is outermost, so it is on
 * the outside even when it is thinner than a pixel): leaving out hidden parts therefore never changes the size.
 *
 *   instances = [{ id, partId, name, color, positions (already in assembly space), indices }]
 *   seenFrom(instances, { size }) → { seen: Set<id>, pixels: Map<id, count>, resolves }
 *   innerShells(mesh, { weld }) → { positions, indices, hollows, open }       a closed mesh without its closed hollows; an open one as given
 *   simplify(instances, { hidden, smallerThan, hollows, size }) → { kept, left: [{ id, name, why: 'hidden' | 'small' }], stats }
 *   simplifySteps(instances, opts)  the same as a generator that yields { done, total } after each direction (the card stays alive)
 *   joined(M, kept, { hollows }) → { ok: true, mesh, pieces, hollows, volume } | { ok: false, code: 'not-solid', names }   M: manifold-3d
 *   solidPart(solid, { name, sizeUnits, ownUnit, measureUnits }) → a part with one fixed body holding the joined solid (MW.883)
 */

import { newPart } from './part.js';
import { addFixedBody } from './fixedbody.js';
import { cleanBodyName } from './bodies.js';
import { encodeMesh } from './meshimport.js';

export const PICTURE = 512;
export const MIN_PIXELS = 4;
export const WELD = 1e-3;   // 1 µm

/** The 26 directions from a cube's centre to its faces, edges and corners, unit length. */
export const DIRECTIONS = (() => {
  const out = [];
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
    if (!x && !y && !z) continue;
    const l = Math.hypot(x, y, z);
    out.push([x / l, y / l, z / l]);
  }
  return out;
})();

export function boxOf(list) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const m of list) {
    const P = m.positions, I = m.indices;
    for (let i = 0; i < I.length; i++) {
      const v = I[i] * 3;
      for (let k = 0; k < 3; k++) { const c = P[v + k]; if (c < lo[k]) lo[k] = c; if (c > hi[k]) hi[k] = c; }
    }
  }
  if (lo[0] > hi[0]) return null;
  return { min: lo, max: hi, size: [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]] };
}
const diagOf = (box) => (box ? Math.hypot(box.size[0], box.size[1], box.size[2]) : 0);

// ---------------------------------------------------------------- the look

function basis(d) {
  const a = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let u = [a[1] * d[2] - a[2] * d[1], a[2] * d[0] - a[0] * d[2], a[0] * d[1] - a[1] * d[0]];
  const l = Math.hypot(u[0], u[1], u[2]);
  u = [u[0] / l, u[1] / l, u[2] / l];
  const v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
  return [u, v];
}

/** One triangle into the depth and owner buffers; a pixel is taken at its centre, edges included (no crack between neighbours). */
function fill(S, n, eps, depth, owner, size, x0, y0, z0, x1, y1, z1, x2, y2, z2) {
  const area = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
  if (!(Math.abs(area) > 1e-12)) return;
  const xa = Math.max(0, Math.ceil(Math.min(x0, x1, x2) - 0.5)), xb = Math.min(size - 1, Math.floor(Math.max(x0, x1, x2) - 0.5));
  const ya = Math.max(0, Math.ceil(Math.min(y0, y1, y2) - 0.5)), yb = Math.min(size - 1, Math.floor(Math.max(y0, y1, y2) - 0.5));
  const inv = 1 / area;
  for (let y = ya; y <= yb; y++) {
    const py = y + 0.5;
    for (let x = xa; x <= xb; x++) {
      const px = x + 0.5;
      const w0 = ((x1 - px) * (y2 - py) - (y1 - py) * (x2 - px)) * inv;
      if (w0 < -S) continue;
      const w1 = ((x2 - px) * (y0 - py) - (y2 - py) * (x0 - px)) * inv;
      if (w1 < -S) continue;
      const w2 = 1 - w0 - w1;
      if (w2 < -S) continue;
      const z = w0 * z0 + w1 * z1 + w2 * z2, k = y * size + x;
      if (z < depth[k] - eps) { depth[k] = z; owner[k] = n; }
    }
  }
}

function* look(instances, size) {
  const box = boxOf(instances), diag = diagOf(box);
  const seen = new Set(), pixels = new Map(instances.map((i) => [i.id, 0]));
  const resolves = diag / size;
  if (!(diag > 0)) return { seen, pixels, resolves: 0 };
  const c = [0, 1, 2].map((k) => (box.min[k] + box.max[k]) / 2);
  const depth = new Float32Array(size * size), owner = new Int32Array(size * size), count = new Int32Array(instances.length);
  const eps = diag * 2e-7, scale = size / diag, half = size / 2;
  let most = 0;
  for (const inst of instances) most = Math.max(most, inst.positions.length);
  const proj = new Float64Array(most);
  for (let di = 0; di < DIRECTIONS.length; di++) {
    const d = DIRECTIONS[di], [u, v] = basis(d);
    depth.fill(Infinity); owner.fill(-1); count.fill(0);
    for (let n = 0; n < instances.length; n++) {
      const P = instances[n].positions, I = instances[n].indices;
      for (let i = 0; i < P.length; i += 3) {
        const x = P[i] - c[0], y = P[i + 1] - c[1], z = P[i + 2] - c[2];
        proj[i] = (x * u[0] + y * u[1] + z * u[2]) * scale + half;
        proj[i + 1] = (x * v[0] + y * v[1] + z * v[2]) * scale + half;
        proj[i + 2] = x * d[0] + y * d[1] + z * d[2];   // smaller = nearer to the eye
      }
      for (let t = 0; t < I.length; t += 3) {
        const a = I[t] * 3, b = I[t + 1] * 3, e = I[t + 2] * 3;
        fill(1e-9, n, eps, depth, owner, size, proj[a], proj[a + 1], proj[a + 2], proj[b], proj[b + 1], proj[b + 2], proj[e], proj[e + 1], proj[e + 2]);
      }
    }
    for (let k = 0; k < owner.length; k++) if (owner[k] >= 0) count[owner[k]]++;
    for (let n = 0; n < instances.length; n++) {
      const id = instances[n].id;
      if (count[n] > pixels.get(id)) pixels.set(id, count[n]);
      if (count[n] >= MIN_PIXELS) seen.add(id);
    }
    yield { done: di + 1, total: DIRECTIONS.length };
  }
  return { seen, pixels, resolves };
}

const drain = (gen) => { let s = gen.next(); while (!s.done) s = gen.next(); return s.value; };
export const seenFrom = (instances, { size = PICTURE } = {}) => drain(look(instances, size));

// ---------------------------------------------------------------- shells and hollows

/** Points closer than `tol` become one; triangles that collapse are dropped. */
export function weld(mesh, tol = WELD) {
  const P = mesh.positions, I = mesh.indices, cells = new Map(), pts = [], map = new Int32Array(P.length / 3).fill(-1), out = [];
  const step = tol * 4, t2 = tol * tol;
  const vertex = (v) => {
    if (map[v] >= 0) return map[v];
    const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
    const cx = Math.floor(x / step), cy = Math.floor(y / step), cz = Math.floor(z / step);
    // only the neighbour cells the tolerance can reach
    const near = (c, f) => (f - c * step <= tol ? -1 : (c + 1) * step - f <= tol ? 1 : 0);
    const nx = near(cx, x), ny = near(cy, y), nz = near(cz, z);
    for (let i = 0; i <= (nx ? 1 : 0); i++) for (let j = 0; j <= (ny ? 1 : 0); j++) for (let k = 0; k <= (nz ? 1 : 0); k++) {
      const list = cells.get((cx + i * nx) + ',' + (cy + j * ny) + ',' + (cz + k * nz));
      if (list) for (const q of list) { const dx = pts[q * 3] - x, dy = pts[q * 3 + 1] - y, dz = pts[q * 3 + 2] - z; if (dx * dx + dy * dy + dz * dz <= t2) return (map[v] = q); }
    }
    const q = pts.length / 3, key = cx + ',' + cy + ',' + cz;
    pts.push(x, y, z);
    if (cells.has(key)) cells.get(key).push(q); else cells.set(key, [q]);
    return (map[v] = q);
  };
  for (let t = 0; t < I.length; t += 3) {
    const a = vertex(I[t]), b = vertex(I[t + 1]), c = vertex(I[t + 2]);
    if (a !== b && b !== c && a !== c) out.push(a, b, c);
  }
  return { positions: Float64Array.from(pts), indices: cancelFlaps(out, pts.length / 3) };
}

/** Two triangles on the same three points facing opposite ways (what is left when a sliver is closed up) enclose nothing: both go. */
function cancelFlaps(tris, nv) {
  const waiting = new Map(), gone = new Uint8Array(tris.length / 3);
  for (let t = 0; t < tris.length; t += 3) {
    let a = tris[t], b = tris[t + 1], c = tris[t + 2];
    if (b < a && b < c) [a, b, c] = [b, c, a]; else if (c < a && c < b) [a, b, c] = [c, a, b];   // smallest first, the turn kept
    const turn = b < c ? 1 : -1, key = a * nv * nv + Math.min(b, c) * nv + Math.max(b, c);
    const other = waiting.get(key);
    if (other && other.turn !== turn) { gone[t / 3] = 1; gone[other.t / 3] = 1; waiting.delete(key); }
    else waiting.set(key, { t, turn });
  }
  const out = [];
  for (let t = 0; t < tris.length; t += 3) if (!gone[t / 3]) out.push(tris[t], tris[t + 1], tris[t + 2]);
  return Uint32Array.from(out);
}

function isOpen(indices, nv) {
  const uses = new Map();
  for (let t = 0; t < indices.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = indices[t + k], b = indices[t + (k + 1) % 3], key = a < b ? a * nv + b : b * nv + a;
    uses.set(key, (uses.get(key) || 0) + 1);
  }
  for (const n of uses.values()) if (n === 1) return true;
  return false;
}

/** Triangles joined by shared vertices → [{ tris: [first index, ...], volume (signed), box }]. */
function shellsOf(P, I) {
  const parent = new Int32Array(P.length / 3);
  for (let i = 0; i < parent.length; i++) parent[i] = i;
  const root = (v) => { while (parent[v] !== v) { parent[v] = parent[parent[v]]; v = parent[v]; } return v; };
  for (let t = 0; t < I.length; t += 3) { const a = root(I[t]); parent[root(I[t + 1])] = a; parent[root(I[t + 2])] = a; }
  const by = new Map();
  for (let t = 0; t < I.length; t += 3) {
    const r = root(I[t]);
    let s = by.get(r);
    if (!s) by.set(r, (s = { tris: [], volume: 0, min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity], o: I[t] * 3 }));
    s.tris.push(t);
    const o = s.o;   // volumes are taken about a point of the shell: no cancellation far from the origin
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const ax = P[a] - P[o], ay = P[a + 1] - P[o + 1], az = P[a + 2] - P[o + 2];
    const bx = P[b] - P[o], by_ = P[b + 1] - P[o + 1], bz = P[b + 2] - P[o + 2];
    const cx = P[c] - P[o], cy = P[c + 1] - P[o + 1], cz = P[c + 2] - P[o + 2];
    s.volume += (ax * (by_ * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by_ * cx)) / 6;
    for (const v of [a, b, c]) for (let k = 0; k < 3; k++) { const x = P[v + k]; if (x < s.min[k]) s.min[k] = x; if (x > s.max[k]) s.max[k] = x; }
  }
  return [...by.values()];
}

const within = (a, b, tol) => a.min.every((x, k) => x >= b.min[k] - tol) && a.max.every((x, k) => x <= b.max[k] + tol);

/** Is the point inside the closed shell (a ray with a skew direction, crossings counted)? */
function inShell(P, I, shell, p) {
  const d = [0.5377, 0.6921, 0.4813];   // not along any axis or diagonal, so edges are not hit by plan
  let n = 0;
  for (const t of shell.tris) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const e1 = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], e2 = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
    const q = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
    const det = e1[0] * q[0] + e1[1] * q[1] + e1[2] * q[2];
    if (Math.abs(det) < 1e-14) continue;
    const s = [p[0] - P[a], p[1] - P[a + 1], p[2] - P[a + 2]], u = (s[0] * q[0] + s[1] * q[1] + s[2] * q[2]) / det;
    if (u < 0 || u > 1) continue;
    const r = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
    const v = (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / det;
    if (v < 0 || u + v > 1) continue;
    if ((e2[0] * r[0] + e2[1] * r[1] + e2[2] * r[2]) / det > 0) n++;
  }
  return n % 2 === 1;
}

function compact(P, I, tris) {
  const map = new Map(), pts = [], out = [];
  for (const t of tris) for (let k = 0; k < 3; k++) {
    const v = I[t + k];
    let q = map.get(v);
    if (q === undefined) { q = pts.length / 3; map.set(v, q); pts.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); }
    out.push(q);
  }
  return { positions: Float64Array.from(pts), indices: Uint32Array.from(out) };
}

export function innerShells(mesh, { weld: welding = true, drop = true } = {}) {
  const w = welding ? weld(mesh) : mesh, P = w.positions, I = w.indices;
  if (!I.length || isOpen(I, P.length / 3)) return { positions: mesh.positions, indices: mesh.indices, hollows: 0, open: true };
  const shells = shellsOf(P, I);
  if (!drop || shells.length < 2) return { positions: P, indices: I, hollows: 0, open: false };
  const solid = shells.filter((s) => s.volume > 0);
  const holes = shells.filter((s) => s.volume < 0 && solid.some((o) => within(s, o, WELD)));
  if (!holes.length) return { positions: P, indices: I, hollows: 0, open: false };
  const out = new Set(holes);
  // what floated inside a filled hollow is now inside the material: it goes too
  for (const s of shells) {
    if (out.has(s)) continue;
    const v = I[s.tris[0]] * 3, p = [P[v], P[v + 1], P[v + 2]];
    if (holes.some((h) => within(s, h, -WELD) && inShell(P, I, h, p))) out.add(s);
  }
  const keep = [];
  for (const s of shells) if (!out.has(s)) for (const t of s.tris) keep.push(t);
  return { ...compact(P, I, keep), hollows: holes.length, open: false };
}

// ---------------------------------------------------------------- the copy

/** Every extreme face of the box of `all` is still reached by a kept part: if not, the parts that reach it are kept too. */
function keepOutermost(all, seen) {
  const box = boxOf(all);
  if (!box) return;
  const tol = Math.max(1e-4, diagOf(box) * 1e-7);
  const own = all.map((i) => boxOf([i]));
  for (let k = 0; k < 3; k++) for (const side of ['min', 'max']) {
    const reaches = (n) => own[n] && Math.abs(own[n][side][k] - box[side][k]) <= tol;
    if (all.some((i, n) => seen.has(i.id) && reaches(n))) continue;
    all.forEach((i, n) => { if (reaches(n)) seen.add(i.id); });
  }
}

export function* simplifySteps(instances, { hidden = true, smallerThan = 0, hollows = true, size = PICTURE } = {}) {
  const left = [], candidates = [];
  for (const i of instances) {
    const b = boxOf([i]);
    if (!b) continue;   // nothing to draw
    if (smallerThan > 0 && diagOf(b) < smallerThan) left.push({ id: i.id, name: i.name, why: 'small' });
    else candidates.push(i);
  }
  const bboxBefore = boxOf(instances);
  let seen = null, resolves = diagOf(boxOf(candidates)) / size;
  if (hidden && candidates.length) {
    const r = yield* look(candidates, size);
    seen = r.seen; resolves = r.resolves;
    keepOutermost(candidates, seen);
  }
  const kept = [];
  let nHollows = 0, nOpen = 0, trisAfter = 0;
  for (const i of candidates) {
    if (seen && !seen.has(i.id)) { left.push({ id: i.id, name: i.name, why: 'hidden' }); continue; }
    const m = innerShells(i, { drop: hollows });
    nHollows += m.hollows; if (m.open) nOpen++;
    trisAfter += m.indices.length / 3;
    kept.push({ id: i.id, partId: i.partId, name: i.name, color: i.color, positions: m.positions, indices: m.indices, open: m.open });
  }
  const stats = {
    partsBefore: instances.length, partsAfter: kept.length,
    trisBefore: instances.reduce((s, i) => s + i.indices.length / 3, 0), trisAfter,
    bboxBefore, bboxAfter: boxOf(kept), hollows: nHollows, open: nOpen, resolves, looked: !!seen,
  };
  return { kept, left, stats };
}
export const simplify = (instances, opts) => drain(simplifySteps(instances, opts));

// ---------------------------------------------------------------- one closed solid

export function joined(M, kept, { hollows = true } = {}) {
  const made = [], bad = [];
  try {
    for (const k of kept) {
      let solid = null;
      if (!k.open) {
        try {
          solid = new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: Float32Array.from(k.positions), triVerts: Uint32Array.from(k.indices) }));
          if (solid.isEmpty()) { solid.delete(); solid = null; }
        } catch { solid = null; }
      }
      if (solid) made.push(solid); else bad.push(k.name);
    }
    if (bad.length || !made.length) return { ok: false, code: 'not-solid', names: [...new Set(bad)] };
    const all = M.Manifold.union(made);
    made.push(all);
    const g = all.getMesh(), n = g.numProp, nv = g.vertProperties.length / n, pos = new Float64Array(nv * 3);
    for (let v = 0; v < nv; v++) for (let c = 0; c < 3; c++) pos[v * 3 + c] = g.vertProperties[v * n + c];
    // vertices the kernel lists twice are named as one in mergeFromVert / mergeToVert
    const to = new Uint32Array(nv);
    for (let v = 0; v < nv; v++) to[v] = v;
    if (g.mergeFromVert) for (let i = 0; i < g.mergeFromVert.length; i++) to[g.mergeFromVert[i]] = g.mergeToVert[i];
    const idx = Uint32Array.from(g.triVerts, (v) => to[v]);
    const m = innerShells({ positions: pos, indices: idx }, { weld: false, drop: hollows });
    const shells = shellsOf(m.positions, m.indices);
    return {
      ok: true, mesh: { positions: m.positions, indices: m.indices }, hollows: m.hollows,
      pieces: shells.filter((s) => s.volume > 0).length, volume: shells.reduce((s, x) => s + x.volume, 0),
    };
  } catch {
    return { ok: false, code: 'not-solid', names: [] };
  } finally {
    for (const s of made) { try { s.delete(); } catch { /* already gone */ } }
  }
}

// ---------------------------------------------------------------- the joined solid as a part of its own (0.15 MW.883)

/** A new part with one feature: a fixed mesh body holding `solid` (what joined() answered, millimetres), in the assembly's units. */
export function solidPart(solid, { name, sizeUnits = null, ownUnit = null, measureUnits = null }) {
  const { positions, indices } = solid.mesh, to = new Int32Array(positions.length / 3).fill(-1), pos = [];
  // only the vertices a triangle uses go into the file
  const idx = Uint32Array.from(indices, (v) => {
    if (to[v] < 0) { to[v] = pos.length / 3; pos.push(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]); }
    return to[v];
  });
  const part = newPart(name);
  for (const [k, v] of Object.entries({ sizeUnits, ownUnit, measureUnits })) if (v) part[k] = structuredClone(v);
  const body = cleanBodyName(name) || 'Body';   // i18n-ignore: the name when the assembly has none
  addFixedBody(part, { name: body, mesh: encodeMesh({ positions: pos, indices: idx }), solids: [{ name: body, tris: idx.length / 3 }] }, body);
  return part;
}

// ---------------------------------------------------------------- envelope: the one solid, coarsened to a detail size (0.15 MW.632)

const CELLS_MAX = 6e6;

/**
 * The outside of a closed, outward mesh on a grid of `detail` mm: openings and gaps narrower than about `detail` are closed, small
 * features are lost, hollows are filled, and the result is flat faces on grid planes (closed, outward). The box of the input is kept exactly.
 * detail <= 0 returns the mesh unchanged. → { positions, indices, trisBefore, trisAfter, cell: [x, y, z], coarsened }
 */
export function coarsen(mesh, detail) {
  const P = mesh.positions, I = mesh.indices, trisBefore = I.length / 3;
  const same = { positions: P, indices: I, trisBefore, trisAfter: trisBefore, cell: null, coarsened: false };
  const box = boxOf([mesh]);
  if (!(detail > 0) || !box || !trisBefore) return same;
  const lo = box.min, ext = [0, 1, 2].map((k) => box.max[k] - box.min[k]);
  // the closing needs a cell half the detail, so a gap of `detail` is closed by one step each way
  let h = detail / 2, n;
  for (;;) {
    n = ext.map((e) => Math.max(1, Math.ceil(e / h - 1e-9)));
    if ((n[0] + 4) * (n[1] + 4) * (n[2] + 4) <= CELLS_MAX) break;
    h *= 1.25;
  }
  const cs = ext.map((e, k) => (e > 0 ? e / n[k] : h));
  const N = [n[0] + 4, n[1] + 4, n[2] + 4], sx = 1, sy = N[0], sz = N[0] * N[1], total = N[0] * N[1] * N[2];
  let occ = new Uint8Array(total);
  // fill by parity along z through the middle of each column
  const cols = new Map();
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const ax = P[a], ay = P[a + 1], az = P[a + 2], bx = P[b], by = P[b + 1], bz = P[b + 2], cx = P[c], cy = P[c + 1], cz = P[c + 2];
    const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - lo[0]) / cs[0] - 0.5)), i1 = Math.min(n[0] - 1, Math.floor((Math.max(ax, bx, cx) - lo[0]) / cs[0] - 0.5));
    const j0 = Math.max(0, Math.ceil((Math.min(ay, by, cy) - lo[1]) / cs[1] - 0.5)), j1 = Math.min(n[1] - 1, Math.floor((Math.max(ay, by, cy) - lo[1]) / cs[1] - 0.5));
    const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(den) < 1e-18) continue;   // edge-on to the rays
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const px = lo[0] + (i + 0.5) * cs[0] + 1e-9 * cs[0], py = lo[1] + (j + 0.5) * cs[1] + 1.3e-9 * cs[1];
      const u = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / den, v = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / den, w = 1 - u - v;
      if (u < 0 || v < 0 || w < 0) continue;
      const key = i * n[1] + j;
      let list = cols.get(key); if (!list) cols.set(key, list = []);
      list.push(u * az + v * bz + w * cz);
    }
  }
  for (const [key, list] of cols) {
    const i = Math.floor(key / n[1]), j = key % n[1];
    list.sort((p, q) => p - q);
    for (let m = 0; m + 1 < list.length; m += 2) {
      const k0 = Math.max(0, Math.ceil((list[m] - lo[2]) / cs[2] - 0.5)), k1 = Math.min(n[2] - 1, Math.floor((list[m + 1] - lo[2]) / cs[2] - 0.5));
      for (let k = k0; k <= k1; k++) occ[(i + 2) * sx + (j + 2) * sy + (k + 2) * sz] = 1;
    }
  }
  // close: one step out, one step back (6 neighbours)
  const grow = (src, want) => {   // a cell takes `want` when any of its 26 neighbours has it (a box stays a box)
    const out = new Uint8Array(total);
    for (let k = 1; k < N[2] - 1; k++) for (let j = 1; j < N[1] - 1; j++) for (let i = 1; i < N[0] - 1; i++) {
      const q = i * sx + j * sy + k * sz;
      let hit = false;
      for (let dz = -sz; dz <= sz && !hit; dz += sz) for (let dy = -sy; dy <= sy && !hit; dy += sy) for (let dx = -sx; dx <= sx; dx += sx) if (src[q + dx + dy + dz] === want) { hit = true; break; }
      out[q] = hit ? want : 1 - want;
    }
    return out;
  };
  occ = grow(grow(occ, 1), 0);   // closing: gaps under the detail are filled
  occ = grow(grow(occ, 0), 1);   // opening: features thinner than the detail are dropped
  // the outside is what can be reached from the corner; everything else is inside, hollows included
  const out = new Uint8Array(total), stack = [0];
  out[0] = 1;
  while (stack.length) {
    const q = stack.pop();
    const i = q % N[0], j = Math.floor(q / sy) % N[1], k = Math.floor(q / sz);
    const tryQ = (r) => { if (!out[r] && !occ[r]) { out[r] = 1; stack.push(r); } };
    if (i > 0) tryQ(q - sx); if (i < N[0] - 1) tryQ(q + sx);
    if (j > 0) tryQ(q - sy); if (j < N[1] - 1) tryQ(q + sy);
    if (k > 0) tryQ(q - sz); if (k < N[2] - 1) tryQ(q + sz);
  }
  const solid = (i, j, k) => i >= 0 && j >= 0 && k >= 0 && i < N[0] && j < N[1] && k < N[2] && !out[i * sx + j * sy + k * sz];
  // faces between solid and outside, merged into rectangles; points of neighbours that lie on a rectangle's edge are named in it (no T-junctions)
  const rects = [], onLine = [new Map(), new Map(), new Map()], seenPt = new Set();
  const lineKey = (axis, c) => { const o = [0, 1, 2].filter((x) => x !== axis); return c[o[0]] * 65536 + c[o[1]]; };
  const notePt = (c) => {
    const key = (c[0] * 65536 + c[1]) * 65536 + c[2];
    if (seenPt.has(key)) return; seenPt.add(key);
    for (let ax = 0; ax < 3; ax++) { const lk = lineKey(ax, c); let l = onLine[ax].get(lk); if (!l) onLine[ax].set(lk, l = []); l.push(c[ax]); }
  };
  for (let axis = 0; axis < 3; axis++) {
    const u = (axis + 1) % 3, w = (axis + 2) % 3;
    for (const dir of [1, -1]) for (let d = 0; d < N[axis]; d++) {
      const done = new Uint8Array(N[u] * N[w]);
      const faces = (x, y) => { const c = [0, 0, 0]; c[axis] = d; c[u] = x; c[w] = y; const nb = c.slice(); nb[axis] += dir; return solid(c[0], c[1], c[2]) && !solid(nb[0], nb[1], nb[2]); };
      for (let b = 0; b < N[w]; b++) for (let a = 0; a < N[u]; a++) {
        if (done[b * N[u] + a] || !faces(a, b)) continue;
        let e = a + 1;
        while (e < N[u] && !done[b * N[u] + e] && faces(e, b)) e++;
        let f = b + 1;
        for (; f < N[w]; f++) { let all = true; for (let x = a; x < e; x++) if (done[f * N[u] + x] || !faces(x, f)) { all = false; break; } if (!all) break; }
        for (let y = b; y < f; y++) for (let x = a; x < e; x++) done[y * N[u] + x] = 1;
        rects.push({ axis, u, w, dir, plane: d + (dir > 0 ? 1 : 0), a, e, b, f });
      }
    }
  }
  const at = (r, x, y) => { const c = [0, 0, 0]; c[r.axis] = r.plane; c[r.u] = x; c[r.w] = y; return c; };
  for (const r of rects) for (const [x, y] of [[r.a, r.b], [r.e, r.b], [r.e, r.f], [r.a, r.f]]) notePt(at(r, x, y));
  for (const l of onLine) for (const v of l.values()) v.sort((p, q) => p - q);
  const verts = new Map(), pos = [], idx = [];
  const vert = (c) => {
    const key = (c[0] * 65536 + c[1]) * 65536 + c[2];
    let v = verts.get(key);
    if (v === undefined) { v = pos.length / 3; verts.set(key, v); pos.push(lo[0] + (c[0] - 2) * cs[0], lo[1] + (c[1] - 2) * cs[1], lo[2] + (c[2] - 2) * cs[2]); }
    return v;
  };
  const between = (ax, c, from, to) => { const l = onLine[ax].get(lineKey(ax, c)) || []; return l.filter((q) => q > from && q < to); };
  for (const r of rects) {
    // perimeter, counter-clockwise seen from +axis (u then w)
    const ring = [];
    const push = (c) => ring.push(vert(c));
    push(at(r, r.a, r.b)); for (const q of between(r.u, at(r, 0, r.b), r.a, r.e)) push(at(r, q, r.b));
    push(at(r, r.e, r.b)); for (const q of between(r.w, at(r, r.e, 0), r.b, r.f)) push(at(r, r.e, q));
    push(at(r, r.e, r.f)); for (const q of between(r.u, at(r, 0, r.f), r.a, r.e).reverse()) push(at(r, q, r.f));
    push(at(r, r.a, r.f)); for (const q of between(r.w, at(r, r.a, 0), r.b, r.f).reverse()) push(at(r, r.a, q));
    const mid = [0, 0, 0]; mid[r.axis] = r.plane; mid[r.u] = (r.a + r.e) / 2; mid[r.w] = (r.b + r.f) / 2;
    const cv = pos.length / 3; pos.push(lo[0] + (mid[0] - 2) * cs[0], lo[1] + (mid[1] - 2) * cs[1], lo[2] + (mid[2] - 2) * cs[2]);
    for (let k = 0; k < ring.length; k++) { const p = ring[k], q = ring[(k + 1) % ring.length]; if (r.dir > 0) idx.push(p, q, cv); else idx.push(q, p, cv); }
  }
  return { positions: Float64Array.from(pos), indices: Uint32Array.from(idx), trisBefore, trisAfter: idx.length / 3, cell: cs, coarsened: true };
}

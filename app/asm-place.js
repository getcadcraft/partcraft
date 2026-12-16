/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-place.js — 0.14 MW.281: the geometry of placing a part on a face or a plane, and of a grid of positions (DOM-free;
 * Node-tested in tools/partcraft-test/test-asm-place.mjs). The window and the preview are asm-place-ui.js.
 * All lengths mm, all maths in 64-bit; a part's own up is +Y, as everywhere in PartCraft.
 *
 *   flatFaces(build)                  → [{ tris, n (outward, part coords), d (n · point), area, face (index or null), name }]
 *   baseOf(build, part, { flip, face }) → { o, n, plane (PlaneRef), face }   the face that sits down: the lowest flat face along the
 *                                     part's own up (flip: the highest, so the part lies the other way up), else the box's side;
 *                                     `face` (an index into flatFaces) overrides, and flip then takes the face opposite it
 *   poseOn({ p, n }, base, turn)      → the part's matrix with base.o on p and base.n against n, turned `turn` degrees about n
 *   turnStep(turn, dir, big)          → turn ± 15 (or 90) degrees, in [0, 360)
 *   jointValues(FA, FB, worldA, M)    → { angle, ok }  the face-to-face joint that holds the part at M
 *   headingTurn(W, base, n)           → the turn (degrees) at which poseOn on a face with normal n keeps the part's present heading
 *   joinedTo(asm, id)                 → Set of the instances tied to id through joints, groups and sub-assemblies (id included)
 *   outlineOf(build, tris)            → { frame, outer, corners, middles, holes: [{ c, w, h }], centre } (2D in frame)
 *   snapPoints(outline)               → [{ p (part coords), kind: 'centre' | 'corner' | 'middle' | 'hole' }]
 *   findLattice(holes, tol)           → { o, x, y, sx, sy, nx, ny, count } (2D) or null
 *   typedGrid(outline, sx, sy, corner) / readGrid(outline) → grid fields { o, x, y, sx, sy, nx, ny } in part coords
 *   gridMarks(grid, outline)          → [{ i, j, p }]
 *   takenMarks(marks (world), points (world), tol) → Set of indices
 *   boxOf(bbox, M) / overlaps(a, b)   the cheap clash test
 *   readGrids(raw, insts, readPlane, take) → the clean list kept on an assembly (asm.grids)
 */
import * as V from './vec.js';
import { planarGroups, boundaryLoops, dropCollinear, loopCircles } from './faces.js';
import { planeFrame } from './kernel.js';
import { refForName } from './brep.js';
import { heldTies } from './asm-groups.js';

export const TURN_SMALL = 15, TURN_BIG = 90;
export const CLASH_MM = 0.05;          // boxes overlapping by more than this in all three directions take the warning color
export const MAX_POSITIONS = 2000;     // of one grid
export const MAX_GRIDS = 100;          // of one assembly
export const LATTICE_TOL = 0.05;       // mm: hole centers this near a lattice node are on it; sizes this near are equal
const UP = [0, 1, 0];
const r9 = (v) => (Math.abs(v) < 1e-12 ? 0 : +v.toFixed(9));
const vec9 = (a) => a.map(r9);

// ---------------------------------------------------------------- flat faces and the base

const pointOf = (mesh, i) => [mesh.positions[i * 3], mesh.positions[i * 3 + 1], mesh.positions[i * 3 + 2]];

/** Outward normal (area weighted), plane offset and area of a set of triangles. */
function faceData(mesh, tris) {
  let n = [0, 0, 0], area = 0;
  for (const t of tris) {
    const a = pointOf(mesh, mesh.indices[t * 3]), b = pointOf(mesh, mesh.indices[t * 3 + 1]), c = pointOf(mesh, mesh.indices[t * 3 + 2]);
    const x = V.cross(V.sub(b, a), V.sub(c, a));
    n = V.add(n, x); area += V.len(x) / 2;
  }
  if (!(V.len(n) > 0)) return null;
  n = V.norm(n).map((v) => (Math.abs(v) < 1e-9 ? 0 : v));
  // the plane through the vertices (their mean height: mesh positions are single precision)
  let d = 0, k = 0;
  for (const t of tris) for (let j = 0; j < 3; j++) { d += V.dot(n, pointOf(mesh, mesh.indices[t * 3 + j])); k++; }
  return { n, d: r9(d / k), area };
}

const flatCache = new WeakMap();
export function flatFaces(build) {
  if (!build?.mesh?.indices?.length) return [];
  const had = flatCache.get(build);
  if (had) return had;
  const mesh = build.mesh, out = [];
  if (build.faces?.length && mesh.triFace) {
    const tris = new Map();
    for (let t = 0; t < mesh.indices.length / 3; t++) { const f = mesh.triFace[t]; if (!tris.has(f)) tris.set(f, []); tris.get(f).push(t); }
    for (const [k, list] of tris) {
      const f = build.faces[k];
      if (!f || f.type !== 'plane') continue;
      const q = faceData(mesh, list);
      if (q) out.push({ tris: list, ...q, face: k, name: f.name || null });
    }
  } else {
    for (const g of planarGroups(mesh).groups) {
      const q = faceData(mesh, g.tris);
      if (q) out.push({ tris: g.tris, ...q, face: null, name: null });
    }
  }
  out.sort((a, b) => b.area - a.area);
  flatCache.set(build, out);
  return out;
}

/** The part's box, from the build's own numbers or its mesh. */
export function bboxOf(build) {
  if (build?.stats?.bbox) return build.stats.bbox;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < build.mesh.positions.length; i++) { const c = i % 3, v = build.mesh.positions[i]; if (v < min[c]) min[c] = v; if (v > max[c]) max[c] = v; }
  return { min, max };
}

/** A PlaneRef that finds the face again after the part changes, or a fixed plane. */
function planeRefFor(build, part, face, o, n) {
  if (face?.name) {
    const ref = refForName(face.name);
    if (ref.face !== 'named' || build.exact) {
      const fr = planeFrame(ref, build, part);
      if (fr && V.dot(fr.n, n) > 1 - 1e-6 && Math.abs(V.dot(V.sub(fr.o, o), n)) < 1e-3) return ref;
    }
  }
  return { kind: 'fixed', o: vec9(o), n: vec9(n) };
}

/** The outermost flat face looking along `dir` (the larger when two are level), or null. */
function outermost(flats, dir) {
  let best = null;
  for (const f of flats) {
    if (V.dot(f.n, dir) < 1 - 1e-6) continue;
    if (!best || f.d > best.d + 1e-6 || (Math.abs(f.d - best.d) <= 1e-6 && f.area > best.area)) best = f;
  }
  return best;
}

export function baseOf(build, part, { flip = false, face = null } = {}) {
  const flats = flatFaces(build), bb = bboxOf(build);
  const centre = V.mul(V.add(bb.min, bb.max), 0.5);
  let dir = V.mul(UP, -1), f = null;
  const picked = face === null || face === undefined ? null : flats[face] || null;
  if (picked) { dir = picked.n; if (!flip) f = picked; }
  if (flip) dir = V.mul(dir, -1);
  f = f || outermost(flats, dir);
  const n = f ? f.n : dir;
  // the box's far side along n, when no flat face looks that way
  const d = f ? f.d : Math.max(...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => V.dot(n, [k & 1 ? bb.max[0] : bb.min[0], k & 2 ? bb.max[1] : bb.min[1], k & 4 ? bb.max[2] : bb.min[2]])));
  const o = vec9(V.add(centre, V.mul(n, d - V.dot(centre, n))));
  return { o, n: vec9(n), plane: planeRefFor(build, part, f, o, n), face: f ? flats.indexOf(f) : null };
}

// ---------------------------------------------------------------- the pose

/** The shortest rotation taking unit vector a to unit vector b (opposite vectors: half a turn about a square axis). */
export function rotationBetween(a, b) {
  const c = V.dot(a, b), x = V.cross(a, b), s = V.len(x);
  if (s < 1e-12) {
    if (c > 0) return V.translation([0, 0, 0]);
    const side = Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1];
    return V.rotationAbout([0, 0, 0], V.norm(V.sub(side, V.mul(a, V.dot(side, a)))), 180);
  }
  return V.rotationAbout([0, 0, 0], V.mul(x, 1 / s), Math.atan2(s, c) * 180 / Math.PI);
}

export function poseOn(target, base, turn = 0) {
  const n = V.norm(target.n), m = V.norm(base.n);
  const R = V.matMul(V.rotationAbout([0, 0, 0], n, turn), V.matMul(rotationBetween(UP, n), rotationBetween(V.mul(m, -1), UP)));
  const clean = R.map((v) => (Math.abs(v) < 1e-12 ? 0 : v));
  const t = V.sub(target.p, V.applyDir(clean, base.o));
  const out = [...clean];
  out[12] = r9(t[0]); out[13] = r9(t[1]); out[14] = r9(t[2]);
  return out;
}

export function turnStep(turn, dir = 1, big = false) {
  const v = turn + Math.sign(dir || 1) * (big ? TURN_BIG : TURN_SMALL);
  return ((v % 360) + 360) % 360;
}

const FLIP = [1, 0, 0, 0, 0, -1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1];   // assembly.js: B faces A
function rigidInverse(m) {
  const t = [m[12], m[13], m[14]];
  return [m[0], m[4], m[8], 0, m[1], m[5], m[9], 0, m[2], m[6], m[10], 0,
    -(m[0] * t[0] + m[1] * t[1] + m[2] * t[2]), -(m[4] * t[0] + m[5] * t[1] + m[6] * t[2]), -(m[8] * t[0] + m[9] * t[1] + m[10] * t[2]), 1];
}

/** world(B) = world(A) · FA · motion · FLIP · FB⁻¹ (assembly.js), so motion = (world(A) · FA)⁻¹ · M · FB · FLIP. */
export function jointValues(FA, FB, worldA, M) {
  const mo = V.matMul(rigidInverse(V.matMul(worldA, FA)), V.matMul(M, V.matMul(FB, FLIP)));
  const size = Math.max(1, Math.hypot(M[12], M[13], M[14]));
  const ok = mo[10] > 1 - 1e-6 && Math.hypot(mo[12], mo[13], mo[14]) < 1e-5 * size;
  let angle = Math.atan2(mo[1], mo[0]) * 180 / Math.PI;
  angle = Math.abs(angle) < 1e-7 ? 0 : +angle.toFixed(7);
  return { angle, ok };
}

// ---------------------------------------------------------------- moving a part that is already placed

export function headingTurn(W, base, n) {
  const m = V.norm(base.n), t = V.norm(n);
  // the present pose, laid down the shortest way so the base faces the target; then the twist about the target's normal
  const laid = V.matMul(rotationBetween(V.norm(V.applyDir(W, m)), V.mul(t, -1)), W);
  const u = V.norm(Math.abs(m[0]) < 0.9 ? V.cross(m, [1, 0, 0]) : V.cross(m, [0, 0, 1]));
  const a = V.applyDir(poseOn({ p: [0, 0, 0], n: t }, base, 0), u), b = V.applyDir(laid, u);
  const deg = Math.atan2(V.dot(t, V.cross(a, b)), V.dot(a, b)) * 180 / Math.PI;
  return +(((deg % 360) + 360) % 360).toFixed(6) % 360;
}

export function joinedTo(asm, id) {
  const links = [...asm.joints.map((j) => [j.a.inst, j.b.inst]), ...heldTies(asm).map((x) => [x.a, x.b])];
  const out = new Set([id]);
  for (let grew = true; grew;) {
    grew = false;
    for (const [a, b] of links) if (out.has(a) !== out.has(b)) { out.add(a); out.add(b); grew = true; }
  }
  return out;
}

// ---------------------------------------------------------------- a face's outline and its snap points

const area2 = (l) => { let s = 0; for (let i = 0, j = l.length - 1; i < l.length; j = i++) s += l[j][0] * l[i][1] - l[i][0] * l[j][1]; return s / 2; };
const box2 = (l) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of l) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return { c: [(x0 + x1) / 2, (y0 + y1) / 2], w: x1 - x0, h: y1 - y0 };
};
const CORNER = Math.cos(20 * Math.PI / 180);

export function outlineOf(build, tris) {
  const mesh = build.mesh;
  const q = faceData(mesh, tris);
  if (!q) return null;
  const frame = V.frameFor(q.n, V.mul(q.n, q.d));
  const loops = boundaryLoops(mesh, tris).map((l) => l.map((i) => V.toPlane(frame, pointOf(mesh, i))));
  if (!loops.length) return null;
  loops.sort((a, b) => Math.abs(area2(b)) - Math.abs(area2(a)));
  const circles = loopCircles(frame, loops, build.faces);
  const outer = dropCollinear(loops[0]);
  const isCorner = outer.map((b, i) => {
    const a = outer[(i + outer.length - 1) % outer.length], c = outer[(i + 1) % outer.length];
    const u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]];
    const l = Math.hypot(...u) * Math.hypot(...v);
    return l > 0 && (u[0] * v[0] + u[1] * v[1]) / l < CORNER;
  });
  const corners = outer.filter((_, i) => isCorner[i]);
  const middles = [];
  for (let i = 0; i < outer.length; i++) {
    const j = (i + 1) % outer.length;
    if (isCorner[i] && isCorner[j]) middles.push([(outer[i][0] + outer[j][0]) / 2, (outer[i][1] + outer[j][1]) / 2]);
  }
  const holes = loops.slice(1).map((l, k) => {
    const c = circles[k + 1];
    return c ? { c: c.c, w: 2 * c.r, h: 2 * c.r } : box2(l);
  });
  const whole = circles[0];
  return { frame, outer, corners, middles, holes, centre: whole ? whole.c : box2(outer).c };
}

export const to3 = (frame, uv) => vec9(V.add(frame.o, V.add(V.mul(frame.x, uv[0]), V.mul(frame.y, uv[1]))));

export function snapPoints(outline, { holes = true } = {}) {
  const f = outline.frame, at = (uv, kind) => ({ p: to3(f, uv), kind });
  return [at(outline.centre, 'centre'), ...outline.corners.map((c) => at(c, 'corner')), ...outline.middles.map((c) => at(c, 'middle')), ...(holes ? outline.holes.map((h) => at(h.c, 'hole')) : [])];
}

// ---------------------------------------------------------------- grids

const rot90 = (v) => [-v[1], v[0]];
/** Of a direction and its three quarter turns, the one most along +u of the face. */
function alongU(e) {
  let best = e, c = e;
  for (let k = 0; k < 4; k++) { if (c[0] > best[0] + 1e-12 || (Math.abs(c[0] - best[0]) <= 1e-12 && c[1] > best[1])) best = c; c = rot90(c); }
  return best.map((v) => (Math.abs(v) < 1e-9 ? 0 : v));
}

/** Sorted values with those within tol joined. */
function distinct(values, tol) {
  const s = [...values].sort((a, b) => a - b), out = [];
  for (const v of s) { const last = out[out.length - 1]; if (!last || v - last.hi > tol) out.push({ lo: v, hi: v, sum: v, n: 1 }); else { last.hi = v; last.sum += v; last.n++; } }
  return out.map((g) => g.sum / g.n);
}
/** The common step of sorted values (every gap a whole number of the smallest), or null. */
function stepOf(list, tol) {
  if (list.length < 2) return { step: 0, n: 1 };
  let min = Infinity;
  for (let i = 1; i < list.length; i++) min = Math.min(min, list[i] - list[i - 1]);
  const span = list[list.length - 1] - list[0], n = Math.round(span / min) + 1, step = span / (n - 1);
  if (!(n <= MAX_POSITIONS) || list.some((v) => Math.abs(v - list[0] - Math.round((v - list[0]) / step) * step) > tol)) return null;
  return { step, n };
}

/** holes [{ c: [u, v], w, h }] → the largest set of equal ones when its centers lie on a regular rectangular field. */
export function findLattice(holes, tol = LATTICE_TOL) {
  const sets = [];
  for (const h of holes) {
    const s = sets.find((g) => Math.abs(g[0].w - h.w) <= tol && Math.abs(g[0].h - h.h) <= tol);
    if (s) s.push(h); else sets.push([h]);
  }
  sets.sort((a, b) => b.length - a.length);
  const set = sets[0];
  if (!set || set.length < 2 || set.length > MAX_POSITIONS) return null;
  const pts = set.map((h) => h.c);
  // the shortest step between two centres gives the direction of the rows
  let e = null, d = Infinity;
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
    const dx = pts[j][0] - pts[i][0], dy = pts[j][1] - pts[i][1], l = Math.hypot(dx, dy);
    if (l > tol && l < d - tol) { d = l; e = [dx / l, dy / l]; }
  }
  if (!e) return null;
  const x = alongU(e), y = rot90(x);
  const a = pts.map((p) => p[0] * x[0] + p[1] * x[1]), b = pts.map((p) => p[0] * y[0] + p[1] * y[1]);
  const A = distinct(a, tol), B = distinct(b, tol);
  const sa = stepOf(A, tol), sb = stepOf(B, tol);
  if (!sa || !sb) return null;
  const nodes = new Set(pts.map((_, k) => (sa.step ? Math.round((a[k] - A[0]) / sa.step) : 0) + ',' + (sb.step ? Math.round((b[k] - B[0]) / sb.step) : 0)));
  // two on one node, or a field mostly empty: not a regular field
  if (nodes.size !== pts.length || pts.length < 0.75 * sa.n * sb.n) return null;
  const o = [x[0] * A[0] + y[0] * B[0], x[1] * A[0] + y[1] * B[0]];
  return { o, x, y, sx: sa.step || sb.step, sy: sb.step || sa.step, nx: sa.n, ny: sb.n, count: pts.length };
}

/** The grid's directions on a face: along its longest straight edge (square to the other), x the one most along the face's own. */
export function gridAxes(outline) {
  let e = [1, 0], best = 0;
  const l = outline.outer;
  for (let i = 0; i < l.length; i++) {
    const a = l[i], b = l[(i + 1) % l.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len > best + 1e-9 && outline.corners.some((c) => c === a) && outline.corners.some((c) => c === b)) { best = len; e = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]; }
  }
  const x = alongU(e);
  return { x, y: rot90(x) };
}

const dir3 = (frame, uv) => vec9(V.add(V.mul(frame.x, uv[0]), V.mul(frame.y, uv[1])));

/** Cells of sx by sy laid from a corner of the face (`corner` 2D, default the low one); a position in the middle of each whole cell. */
export function typedGrid(outline, sx, sy, corner = null) {
  if (!(sx > 0) || !(sy > 0) || !Number.isFinite(sx) || !Number.isFinite(sy)) return null;
  let { x, y } = gridAxes(outline);
  const dot = (p, d) => p[0] * d[0] + p[1] * d[1];
  let ext = outline.outer;
  const lo = (d) => Math.min(...ext.map((p) => dot(p, d))), hi = (d) => Math.max(...ext.map((p) => dot(p, d)));
  let c = corner;
  if (!c) { const a = lo(x), b = lo(y); c = [x[0] * a + y[0] * b, x[1] * a + y[1] * b]; }
  else {   // from a picked corner the directions run into the face
    if (hi(x) - dot(c, x) < dot(c, x) - lo(x)) x = x.map((v) => -v || 0);
    if (hi(y) - dot(c, y) < dot(c, y) - lo(y)) y = y.map((v) => -v || 0);
  }
  const W = hi(x) - dot(c, x), H = hi(y) - dot(c, y);
  const slack = 1e-4;   // single precision positions
  const nx = Math.floor((W + slack) / sx), ny = Math.floor((H + slack) / sy);
  if (nx < 1 || ny < 1 || nx * ny > MAX_POSITIONS) return null;
  const o = [c[0] + x[0] * sx / 2 + y[0] * sy / 2, c[1] + x[1] * sx / 2 + y[1] * sy / 2];
  return { o: to3(outline.frame, o), x: dir3(outline.frame, x), y: dir3(outline.frame, y), sx, sy, nx, ny };
}

/** The grid of the face's own equal holes or pockets, or null. */
export function readGrid(outline) {
  const g = findLattice(outline.holes);
  if (!g) return null;
  const mm = (v) => +v.toFixed(4);
  return { o: to3(outline.frame, g.o), x: dir3(outline.frame, g.x), y: dir3(outline.frame, g.y), sx: mm(g.sx), sy: mm(g.sy), nx: g.nx, ny: g.ny, read: true };
}

function inside(loop, p) {
  let hit = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const a = loop[i], b = loop[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) hit = !hit;
  }
  return hit;
}

/** Every position of a grid (part coords of the face's part); with the outline, those off the face are left out. */
export function gridMarks(grid, outline = null) {
  const out = [];
  for (let j = 0; j < grid.ny; j++) for (let i = 0; i < grid.nx; i++) {
    const p = vec9(V.add(grid.o, V.add(V.mul(grid.x, i * grid.sx), V.mul(grid.y, j * grid.sy))));
    if (outline && !inside(outline.outer, V.toPlane(outline.frame, p))) continue;
    out.push({ i, j, p });
  }
  return out;
}

/** A position is taken when a joint already holds a part there. */
export function takenMarks(marks, points, tol) {
  const out = new Set();
  marks.forEach((m, k) => { if (points.some((p) => V.len(V.sub(p, m)) <= tol)) out.add(k); });
  return out;
}
export const takenTol = (grid) => Math.max(0.5, 0.25 * Math.min(grid.sx, grid.sy));

// ---------------------------------------------------------------- the cheap clash test

export function boxOf(bbox, M) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let k = 0; k < 8; k++) {
    const p = V.applyMat(M, [k & 1 ? bbox.max[0] : bbox.min[0], k & 2 ? bbox.max[1] : bbox.min[1], k & 4 ? bbox.max[2] : bbox.min[2]]);
    for (let c = 0; c < 3; c++) { if (p[c] < min[c]) min[c] = p[c]; if (p[c] > max[c]) max[c] = p[c]; }
  }
  return { min, max };
}
export const overlaps = (a, b, by = CLASH_MM) => [0, 1, 2].every((c) => Math.min(a.max[c], b.max[c]) - Math.max(a.min[c], b.min[c]) > by);

// ---------------------------------------------------------------- kept on the assembly

const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const vec3 = (v, lim) => Array.isArray(v) && v.length === 3 && v.every((x) => num(x, -lim, lim));
const int = (v) => Number.isInteger(v) && v >= 1 && v <= MAX_POSITIONS;

/** asm.grids from a file (untrusted): a grid that cannot be read, or whose part is gone, is left out. */
export function readGrids(raw, insts, readPlane, take = (id) => id) {
  const out = [];
  if (!Array.isArray(raw)) return out;
  for (const g of raw.slice(0, MAX_GRIDS)) {
    if (!g || typeof g !== 'object' || typeof g.id !== 'string' || !/^g\d{1,9}$/.test(g.id) || !insts.has(g.inst)) continue;
    if (!vec3(g.o, 1e9) || !vec3(g.x, 1.000001) || !vec3(g.y, 1.000001) || !num(g.sx, 1e-3, 1e6) || !num(g.sy, 1e-3, 1e6) || !int(g.nx) || !int(g.ny) || g.nx * g.ny > MAX_POSITIONS) continue;
    let plane;
    try { plane = readPlane(g.plane, { has: (id) => typeof id === 'string' && /^f\d{1,16}$/.test(id) }); take(g.id, /^g\d{1,9}$/); } catch { continue; }
    const name = typeof g.name === 'string' ? g.name.replace(/[\u0000-\u001f]/g, '').slice(0, 60) : '';
    out.push({ id: g.id, name: name || g.id, inst: g.inst, plane, o: [...g.o], x: [...g.x], y: [...g.y], sx: g.sx, sy: g.sy, nx: g.nx, ny: g.ny, ...(g.read === true ? { read: true } : {}) });
  }
  return out;
}

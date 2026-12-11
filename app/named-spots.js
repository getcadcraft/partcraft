/* SPDX-License-Identifier: Apache-2.0 */
/**
 * named-spots.js — a named spot is a Point feature (mode 'xyz') that remembers what it was put on (0.14 MW.270; DOM-free).
 *
 *   { type: 'point', mode: 'xyz', name, p: [x, y, z], spot: { on: { kind: 'face'|'edge'|'point', ref } , tol, last? } }
 *
 * `ref` is the stable reference of topo-refs.js, the one the notes use. `p` is where it was picked; `last` where it was last on the
 * part. The kernel works the point out from what it is on (spotPosition), so a hole or a plane made from it follows. After a rebuild
 * spotState() asks whether the spot still lies on the body: 'on', 'moved' (with the distance to the nearest surface and the step
 * after which it came off) or 'lost' (what it was on is not there any more).
 * A sketch point may carry `spot: '<point feature id>'`: it is moved to that spot at every rebuild (followSpots).
 */
import * as TR from './topo-refs.js';
import { nearestOn } from './part-notes.js';
import { closestOnTriangle, nearestOnMesh } from './analysis-point.js';
import { BoxTree } from './bvh.js';
import { toPlane } from './vec.js';

export const SPOT_TOL = 0.05;
export const TOL_MIN = 1e-4, TOL_MAX = 1000;
const KIND = { face: 'face', edge: 'edge', point: 'vertex' };

const finite3 = (p) => Array.isArray(p) && p.length === 3 && p.every((v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e7);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const r9 = (v) => +v.toFixed(9);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export const isSpot = (f) => !!f && f.type === 'point' && !!f.spot;
export const spotsOf = (part) => part.features.filter(isSpot);
export const usesSpots = (part) => part.features.some((f) => isSpot(f) || (f.type === 'sketch' && f.sketch?.entities?.some((e) => e.spot)));

/** A file's `spot` → the clean one, or null (the point then stays a plain point at its coordinates). */
export function readSpot(raw) {
  if (!raw || typeof raw !== 'object' || !raw.on || typeof raw.on !== 'object' || !KIND[raw.on.kind]) return null;
  const ref = TR.cleanRef(KIND[raw.on.kind], raw.on.ref);
  if (!ref) return null;
  const tol = typeof raw.tol === 'number' && raw.tol >= TOL_MIN && raw.tol <= TOL_MAX ? raw.tol : SPOT_TOL;
  return { on: { kind: raw.on.kind, ref }, tol, ...(finite3(raw.last) ? { last: [...raw.last] } : {}) };
}

/** The feature ids the face, edge or corner a spot is on comes from. */
export const anchorFeatures = (spot) => [...new Set((spot.on.kind === 'face' ? [spot.on.ref.name] : spot.on.ref.name.split('|')).flatMap((n) => TR.featuresOf(n)))];

const vert = (P, i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];

/**
 * Where a spot is on a build's geometry: { pos, rec } or null (what it was on is gone). build = { faces, edges, mesh?, triFace? }.
 * A flat face: `p` dropped square onto its plane (the spot rides with the face). A round face: out from its axis to its radius.
 * Another curved face: the nearest point of its triangles. An edge or a corner: the nearest point of it.
 */
export function spotPosition(f, build) {
  if (!build || !build.faces) return null;
  const on = f.spot.on, kind = KIND[on.kind];
  const rec = TR.find(kind, TR.tables(build), on.ref);
  if (!rec) return null;
  const p = f.p;
  let pos;
  if (kind !== 'face') pos = nearestOn(kind, rec, p);
  else if (rec.type === 'plane' && rec.n) pos = nearestOn('face', rec, p);
  else if (rec.type === 'cylinder' && rec.axis && rec.r > 0) {
    const { o, d } = rec.axis, v = [p[0] - o[0], p[1] - o[1], p[2] - o[2]], h = dot(v, d) / dot(d, d);
    const q = [v[0] - h * d[0], v[1] - h * d[1], v[2] - h * d[2]], l = Math.hypot(...q);
    pos = l > 1e-12 ? [0, 1, 2].map((k) => o[k] + h * d[k] + q[k] / l * rec.r) : [...p];
  } else {
    const mesh = build.mesh, triFace = mesh?.triFace || build.triFace;
    const hit = mesh && triFace ? nearestOnMesh({ positions: mesh.positions, indices: mesh.indices, triFace }, p, build.faces, rec.name) : null;
    pos = hit ? hit.point : [...p];
  }
  return { pos: pos.map(r9), rec };
}

// ------------------------------------------------------------------------------------------------ the nearest surface

const TREES = new WeakMap();
function treeOf(mesh) {
  let t = TREES.get(mesh);
  if (t) return t;
  const P = mesh.positions, I = mesh.indices, n = I.length / 3, boxes = new Float64Array(n * 6);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) {
      const a = P[I[i * 3] * 3 + k], b = P[I[i * 3 + 1] * 3 + k], c = P[I[i * 3 + 2] * 3 + k];
      boxes[i * 6 + k] = Math.min(a, b, c); boxes[i * 6 + 3 + k] = Math.max(a, b, c);
    }
  }
  t = new BoxTree(boxes);
  TREES.set(mesh, t);
  return t;
}

/** The nearest point of the body's surface: { d, point, tri, face } or null (no body). The tree over the triangles is made once per mesh. */
export function nearestSurface(build, p) {
  const mesh = build?.mesh;
  if (!mesh?.indices?.length) return null;
  const tree = treeOf(mesh), P = mesh.positions, I = mesh.indices, triFace = mesh.triFace || build.triFace;
  const out = Math.hypot(...[0, 1, 2].map((k) => Math.max(0, tree.min[k] - p[k], p[k] - tree.max[k])));
  const span = dist(tree.min, tree.max) || 1;
  let r = out + span / 256, best = null;
  for (let tries = 0; tries < 40; tries++) {
    tree.box([p[0] - r, p[1] - r, p[2] - r], [p[0] + r, p[1] + r, p[2] + r], (i) => {
      const q = closestOnTriangle(p, vert(P, I[i * 3]), vert(P, I[i * 3 + 1]), vert(P, I[i * 3 + 2])), d = dist(q, p);
      if (!best || d < best.d) best = { d, point: q, tri: i };
    });
    if (best && best.d <= r) break;   // anything nearer than r has its box in the cube, so this is the nearest
    r *= 4;
  }
  if (!best) return null;
  const face = triFace ? triFace[best.tri] : -1;
  // a round face is drawn as flats: measure to the true cylinder where the flats are the whole difference
  const rec = face >= 0 ? build.faces?.[face] : null;
  if (rec?.type === 'cylinder' && rec.axis && rec.r > 0) {
    const { o, d } = rec.axis, v = [p[0] - o[0], p[1] - o[1], p[2] - o[2]], h = dot(v, d) / dot(d, d);
    const rho = Math.hypot(v[0] - h * d[0], v[1] - h * d[1], v[2] - h * d[2]);
    const exact = Math.abs(rho - rec.r);
    if (exact < best.d && best.d <= exact + rec.r * (1 - Math.cos(Math.PI / 32))) best = { ...best, d: exact };
  }
  return { ...best, face };
}

// ------------------------------------------------------------------------------------------------ state

/** The hole features drilled at this spot (their sketch has a point that follows it). */
export function holesAt(part, id) {
  const sketches = new Set(part.features.filter((g) => g.type === 'sketch' && g.sketch?.entities?.some((e) => e.spot === id)).map((g) => g.id));
  return part.features.filter((g) => g.type === 'hole' && sketches.has(g.sketch));
}

/**
 * A hole drilled at the spot takes the surface under it on purpose, so the spot sits in its mouth: it is on the hole's axis, and the
 * face it is on still comes up to the rim (a pocket over the same place takes that face farther away than the rim).
 */
function inOwnHole(f, part, build, pos, rec) {
  const holes = rec ? holesAt(part, f.id).filter((h) => build.results?.get(h.id)?.status === 'ok') : [];
  if (!holes.length) return false;
  const mesh = build.mesh, triFace = mesh?.triFace || build.triFace;
  const rim = triFace ? nearestOnMesh({ positions: mesh.positions, indices: mesh.indices, triFace }, pos, build.faces, rec.name) : null;
  if (!rim) return false;
  return holes.some((h) => {
    const onAxis = (build.holeAxes?.get(h.id) || []).some(({ o, d }) => {
      const v = [pos[0] - o[0], pos[1] - o[1], pos[2] - o[2]], t = dot(v, d) / dot(d, d);
      return Math.hypot(v[0] - t * d[0], v[1] - t * d[1], v[2] - t * d[2]) <= f.spot.tol;
    });
    const mouth = Math.max(h.d || 0, h.kind === 'cbore' ? h.cboreD || 0 : 0, h.kind === 'csink' ? h.csinkD || 0 : 0, h.kind === 'nut' ? 2 * (h.nutAF || 0) / Math.sqrt(3) : 0) / 2;
    return onAxis && rim.d <= mouth + f.spot.tol;
  });
}

/** The first step after the spot that reaches the place it is at; else the later step that made the nearest face. */
function since(f, part, build, pos, near) {
  const at = part.features.findIndex((g) => g.id === f.id), tol = f.spot.tol, own = new Set(holesAt(part, f.id).map((h) => h.id));
  const later = part.features.slice(at + 1).filter((g) => build.results?.get(g.id)?.status === 'ok' && !own.has(g.id));
  for (const g of later) {
    if ((build.toolBoxes?.get(g.id) || []).some((b) => [0, 1, 2].every((k) => pos[k] >= b.min[k] - tol && pos[k] <= b.max[k] + tol))) return g.id;
  }
  const name = near && near.face >= 0 ? build.faces?.[near.face]?.name : null;
  if (name) { const ids = new Set(TR.featuresOf(name)); const g = later.find((x) => ids.has(x.id)); if (g) return g.id; }
  return null;
}

/**
 * spotState(spot feature, build, part) → { state: 'on' | 'moved' | 'lost', pos, distance (to the nearest surface, null with no body),
 * since (feature id or null), face (the anchor's face type), nearest: { point, face } }. Nothing is rebuilt.
 */
export function spotState(f, build, part) {
  const hit = spotPosition(f, build);
  const pos = hit ? hit.pos : [...(f.spot.last || f.p)];
  const near = nearestSurface(build, pos);
  const out = { pos, distance: near ? near.d : null, nearest: near ? { point: near.point, face: near.face } : null, since: null, face: hit?.rec.type || null };
  if (hit && near && (near.d <= f.spot.tol || inOwnHole(f, part, build, pos, hit.rec))) return { ...out, state: 'on' };
  return { ...out, state: hit ? 'moved' : 'lost', since: since(f, part, build, pos, near) };
}

/** Put back on the surface: { p, on } at the nearest point of the body, anchored to the face there; null when there is none. */
export function putBack(f, build) {
  const from = spotPosition(f, build)?.pos || f.spot.last || f.p;
  const near = nearestSurface(build, from);
  const rec = near && near.face >= 0 ? TR.tables(build).faces.find((x) => x.index === near.face) : null;
  if (!rec) return null;
  const on = { kind: 'face', ref: TR.refOf('face', rec) };
  const p = spotPosition({ p: near.point, spot: { on } }, build)?.pos || near.point.map(r9);
  return { p, on };
}

/** Move the sketch points that follow a spot to where the spot is now (on the sketch's plane). → true when any moved. */
export function followSpots(sk, frame, refGeom) {
  let moved = false;
  for (const e of sk.entities) {
    if (!e.spot || e.type !== 'point') continue;
    const g = refGeom?.get(e.spot);
    if (!g || g.kind !== 'point') continue;
    const [x, y] = toPlane(frame, g.p).map(r9);
    if (Math.abs(x - e.x) > 1e-9 || Math.abs(y - e.y) > 1e-9) { e.x = x; e.y = y; moved = true; }
  }
  return moved;
}
/** The spot features a sketch's points follow. */
export const sketchSpotDeps = (f) => (f.type === 'sketch' ? [...new Set((f.sketch?.entities || []).map((e) => e.spot).filter(Boolean))] : []);

/** The table of spots as tab-separated text (Copy): name, x, y, z, state. `rows` = [{ name, pos, state }], words already chosen. */
export function spotsText(head, rows) {
  const cell = (s) => { s = String(s ?? '').replace(/[\t\r\n]+/g, ' '); return /^[=+@]/.test(s) || /^-(?![\d.])/.test(s) ? "'" + s : s; };
  return [head, ...rows.map((r) => [r.name, ...r.pos.map((v) => String(r9(v))), r.state])].map((r) => r.map(cell).join('\t')).join('\n') + '\n';
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * part-place.js — 0.16 MW.1810: where a linked body, sketch or plane sits in this part (DOM-free). The rigid-move sums are
 * import-place.js's; nothing here mirrors.
 *
 *   partLink.place = { move: [x, y, z], turn: [rx, ry, rz], onto?: { point?: PointRef, plane?: PlaneRef, flip? }, last?: { r, t } }
 * turn: degrees about the part's X, then Y, then Z, about the other file's origin. onto: the other file's origin goes to the
 * point and the plane its parts stand on (Top, facing +Y) onto the plane; turn and move apply on top. last: the move as it was
 * last built, kept when a reference is lost and needed to move on from there.
 *
 *   basicPlace(place) → { r, t }                       placeFrom(place, { point, plane }) → { r, t }
 *   placeMatrix(place, built) → 4×4 (column by column)  lastOf(place) → { r, t }
 *   moveSurface(s, p)   moveMeshData(mesh, p)   moveLref(lref, p)   moveItem(kind, x, p)   moveLayout(part, link, p)
 */
import { fromAngles, turnOnto, compose, inverse, point, direction, isZero, noPlace, matrix4 } from './import-place.js';
import { decodeMesh, encodeMesh } from './meshimport.js';
import * as V from './vec.js';
import { readPlace } from './part-links-read.js';

export { isZero };
const round = (v, d) => v.map((c) => +c.toFixed(d) || 0);
const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-7;

export const basicPlace = (place) => ({ r: fromAngles(place?.turn || [0, 0, 0]), t: [...(place?.move || [0, 0, 0])] });
export const lastOf = (place) => (place?.last ? place.last : place && !place.onto ? basicPlace(place) : noPlace());

/** `built`: the references as built now, { point: [x, y, z], plane: { o, n } }, each only when `onto` names it. */
export function placeFrom(place, built = {}) {
  const base = basicPlace(place);
  if (!place?.onto) return base;
  const n = built.plane ? V.norm(built.plane.n) : null;
  let r0 = n ? turnOnto([0, 1, 0], n) : noPlace().r;
  if (place.onto.flip) r0 = compose({ r: r0, t: [0, 0, 0] }, { r: fromAngles([180, 0, 0]), t: [0, 0, 0] }).r;   // turned over, not mirrored
  let o = built.point ? [...built.point] : n ? V.mul(n, V.dot(built.plane.o, n)) : [0, 0, 0];
  if (n && built.point) o = V.sub(o, V.mul(n, V.dot(V.sub(o, built.plane.o), n)));
  return { r: compose({ r: base.r, t: [0, 0, 0] }, { r: r0, t: [0, 0, 0] }).r, t: V.add(o, base.t).map((v) => (Math.abs(v) < 1e-12 ? 0 : v)) };
}
export const placeMatrix = (place, built) => matrix4(placeFrom(place, built));
/** The move that takes what stands at `from` to `to`. */
export const between = (from, to) => compose(to, inverse(from || noPlace()));
export const samePlace = (a, b) => !!a && !!b && a.r.every((v, i) => Math.abs(v - b.r[i]) < 1e-10) && a.t.every((v, i) => Math.abs(v - b.t[i]) < 1e-8);

// ---------------------------------------------------------------- geometry

const POINTS = ['o', 'c'], DIRS = ['d', 'n', 'x', 'y'];
/** A surface or curve record (meshimport.js, surfaces.js) moved: points by the whole move, directions by the turn. */
export function moveSurface(s, p) {
  if (!s || isZero(p)) return s;
  const out = { ...s };
  for (const k of POINTS) if (Array.isArray(s[k]) && s[k].length === 3) out[k] = point(p, s[k]);
  for (const k of DIRS) if (Array.isArray(s[k]) && s[k].length === 3) out[k] = direction(p, s[k]);
  if (s.curve) out.curve = moveSurface(s.curve, p);
  if (s.P && s.P.length % 3 === 0) {   // control points, flat
    const P = [];
    for (let i = 0; i < s.P.length; i += 3) P.push(...point(p, [s.P[i], s.P[i + 1], s.P[i + 2]]));
    out.P = P;
  }
  return out;
}

/** A kept mesh (encodeMesh) moved: the same corners, triangles and surface numbers. */
export function moveMeshData(mesh, p) {
  if (isZero(p)) return mesh;
  const m = decodeMesh(mesh), positions = [];
  for (let i = 0; i < m.positions.length; i += 3) positions.push(...point(p, [m.positions[i], m.positions[i + 1], m.positions[i + 2]]));
  return encodeMesh({ positions, indices: m.indices, round: m.round ? { surfs: m.round.surfs.map((s) => moveSurface(s, p)), triSurf: m.round.triSurf } : null, tol: m.tol || 0 });
}

/** The linked faces and curves of a reference body (part-refs.js), moved. */
export function moveLref(lref, p) {
  if (isZero(p)) return lref;
  const at = (q) => point(p, q);
  return {
    ...lref,
    faces: lref.faces.map((f) => ({ ...f, s: moveSurface(f.s, p), mesh: moveMeshData(f.mesh, p) })),
    curves: lref.curves.map((c) => ({ ...c, a: at(c.a), b: at(c.b), at: at(c.at), pts: c.pts.map(at), ...(c.circ ? { circ: { c: at(c.circ.c), n: direction(p, c.circ.n), r: c.circ.r } } : {}) })),
  };
}

/** A sketch, plane, axis or point as part-links.js reads it from the other file, moved. */
export function moveItem(kind, x, p) {
  if (isZero(p) || x.why) return x;
  if (kind === 'p') return { ...x, o: point(p, x.o), n: direction(p, x.n) };
  if (kind === 'a') return { ...x, o: point(p, x.o), d: direction(p, x.d) };
  if (kind === 't') return { ...x, at: point(p, x.at) };
  return { ...x, frame: { ...x.frame, o: point(p, x.frame.o), x: direction(p, x.frame.x), y: direction(p, x.frame.y), n: direction(p, x.frame.n) } };
}

/** Where a sketch of this frame stands: on the linked plane when that plane gives the very same frame, else on a fixed one. */
export function sketchPlane(frame, planeId, planeStep) {
  const { o, x, n } = frame, ref = planeStep?.planes?.[0];
  if (ref) {
    const g = V.frameFor(ref.n, ref.o);
    if (near(g.o, o) && near(g.x, x) && near(g.n, n)) return { kind: 'ref', feature: planeId };
  }
  const g = V.frameFor(n, o);
  return near(g.o, o) && near(g.x, x) ? { kind: 'fixed', o: round(o, 9), n: round(n, 12) } : { kind: 'fixed', o: round(o, 9), n: round(n, 12), x: round(x, 12) };
}

/**
 * The linked steps of one layout link, moved by `p` from where they stand. link.map.on (sketch step → plane step) keeps which
 * linked plane a sketch belongs on, so it goes back on it when the two agree again.
 */
export function moveLayout(part, link, p) {
  if (isZero(p)) return;
  const members = part.features.filter((f) => f.linked === link.id), byId = new Map(part.features.map((f) => [f.id, f]));
  const sketches = [];
  for (const f of members) {   // sketches first read where they stand, before their planes move
    if (f.type !== 'sketch' || !f.plane) continue;
    const on = f.plane.kind === 'ref' ? f.plane.feature : link.map.on?.[f.id];
    const ref = f.plane.kind === 'ref' ? byId.get(f.plane.feature)?.planes?.[0] : null;
    const frame = ref ? V.frameFor(ref.n, ref.o) : f.plane.kind === 'fixed' ? V.fixedFrame(f.plane) : V.BASE_PLANES[f.plane.name];
    if (frame) sketches.push({ f, on, frame: moveItem('s', { frame }, p).frame });
  }
  for (const f of members) {
    if (f.type === 'plane' && f.planes?.[0]) f.planes = [{ kind: 'fixed', o: round(point(p, f.planes[0].o), 9), n: round(direction(p, f.planes[0].n), 12) }];
    if (f.type === 'axis') { f.o = round(point(p, f.o), 9); f.d = round(direction(p, f.d), 12); }
    if (f.type === 'point' && f.p) f.p = round(point(p, f.p), 9);
  }
  for (const { f, on, frame } of sketches) {
    f.plane = sketchPlane(frame, on, on ? byId.get(on) : null);
    if (on) (link.map.on ||= {})[f.id] = on;
  }
}

/** What a build worked out for links on a point or plane (kernel.js placeLinks), put into the page's part. */
export function takePlaced(part, placed) {
  for (const [id, got] of placed || []) {
    const step = part.features.find((f) => f.id === id);
    if (step?.partLink?.place) {
      delete step.partLink.place.built; delete step.partLink.place.builtLost;
      if (!got.lost) step.partLink.place.last = got.last;
      continue;
    }
    const link = part.layoutLinks?.find((l) => l.id === id);
    if (!link?.partLink.place || got.lost) continue;
    const was = lastOf(link.partLink.place);
    if (!samePlace(got.last, was)) moveLayout(part, link, between(was, got.last));
    link.partLink.place.last = got.last;
  }
}

// ---------------------------------------------------------------- setting a place (the window and the assistant)

/** The link step or layout link of an id. */
export const itemOf = (part, id) => part.features.find((f) => f.id === id && f.partLink) || part.layoutLinks?.find((l) => l.id === id) || null;
/** The items linked in one go (they are placed together). */
export function setOf(part, id) {
  const it = itemOf(part, id);
  if (!it) return [];
  const set = it.partLink.set;
  if (!set) return [id];
  return [...part.features.filter((f) => f.partLink?.set === set), ...(part.layoutLinks || []).filter((l) => l.partLink.set === set)].map((x) => x.id);
}
/** Where in the history the items begin: what they are put on has to be earlier. */
export function startOf(part, ids) {
  const at = part.features.findIndex((f) => ids.includes(f.id) || ids.includes(f.linked));
  return at < 0 ? part.features.length : at;
}
/** The first step a place leans on that does not come before history position `at`, or null. */
export function laterStep(part, place, at) {
  const need = new Set();
  const walk = (r) => {
    if (!r || typeof r !== 'object') return;
    if (typeof r.feature === 'string') need.add(r.feature);
    if (typeof r.sketch === 'string') need.add(r.sketch);
    for (const n of [r.name, ...(Array.isArray(r.faces) ? r.faces : [])]) if (typeof n === 'string') for (const m of n.match(/f\d+/g) || []) need.add(m);
    walk(r.edge); walk(r.face);
  };
  walk(place?.onto?.point); walk(place?.onto?.plane);
  return part.features.find((f, i) => need.has(f.id) && i >= at) || null;
}

/** Put the items `ids` at `raw` (null or all zero: where the other file has them). The caller makes it one undo step, and
 *  rebuilds: a place on a point or plane is worked out by the build. */
export function applyPlace(part, ids, raw) {
  const clean = readPlace(raw ? { move: raw.move, turn: raw.turn, onto: raw.onto } : null);
  for (const id of ids) {
    const it = itemOf(part, id);
    if (!it) continue;
    const layout = !!part.layoutLinks?.includes(it);
    const was = it.partLink.place ? lastOf(it.partLink.place) : noPlace();
    const to = clean && !clean.onto ? basicPlace(clean) : null;
    if (layout && !clean?.onto) moveLayout(part, it, between(was, to || noPlace()));
    if (clean) it.partLink.place = { ...structuredClone(clean), last: to || was };
    else delete it.partLink.place;
  }
}

/** Every link of the part that has a place, as the file version asks (part.js). */
export const usesLinkPlace = (part) => (part.features || []).some((f) => !!f.partLink?.place) || !!part.layoutLinks?.some((l) => !!l.partLink.place);

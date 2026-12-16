/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-frames.js — Frame to frame between two parts of an assembly (MW.781). DOM-free.
 *
 *   asm.framePlaces = [{ id, inst (the part that is moved), to (the part it lands on), from: FrameRef, onto: FrameRef,
 *                        ox, oy, oz (mm along the target frame's axes), rx, ry, rz (degrees about them) }]
 *
 * FrameRef and the frame arithmetic are bodies.js (the same as Move body, Frame to frame); `from` is picked on the moved part and
 * `onto` on the other, each in its own part's coordinates. Placements are applied after the joints have placed everything, those
 * that others stand on first. The answer is written into the moved part's `place`, so a placement whose pick is gone leaves the
 * part where it was, and says so. A file with a placement is version 28.
 */
import { t } from './i18n.js';
import * as V from './vec.js';
import { frameOf, frameMatrix, readFrame, FRAME_NUMBERS } from './bodies.js';

export const PLACE_MAX = 5000;
export const usesFramePlaces = (asm) => !!asm.framePlaces?.length;
export const placementOf = (asm, instId) => asm.framePlaces?.find((p) => p.inst === instId) || null;
export const placedIds = (asm) => new Set((asm.framePlaces || []).map((p) => p.inst));
const nameOf = (asm, id) => asm.instances.find((i) => i.id === id)?.name || id;

// ---------------------------------------------------------------- the page's answers to bodies.js frameOf, from a built part
const dist = (a, b) => V.len(V.sub(a, b));
const sameFaces = (a, b) => [...a].sort().join('|') === [...b].sort().join('|');
const nearest = (list, at, of) => (at && list.length > 1 ? [...list].sort((a, b) => dist(of(a), at) - dist(of(b), at)) : list)[0];
export function frameReaders(build) {
  const fail = (m) => { throw new Error(m); };
  const R = {
    fail,
    edge: (r) => nearest((build?.edges || []).filter((e) => e.faces && sameFaces(e.faces, r.faces)), r.at, (e) => e.at || e.a) || fail(t('mw781.gone.edge')),
    face: (r) => nearest((build?.faces || []).filter((f) => f.name === r.name), r.at, (f) => f.at || f.o) || fail(t('mw781.gone.face')),
    point: (r) => {
      if (r.kind !== 'vertex') return fail(t('mw781.gone.point'));
      const e = R.edge(r.edge);
      return dist(e.a, r.p) <= dist(e.b, r.p) ? e.a : e.b;
    },
  };
  return R;
}

// ---------------------------------------------------------------- picking (a click on a flat face of a built part)
const round = (v) => +v.toFixed(6);
const edgeRef = (e) => ({ faces: [...e.faces], at: (e.at || V.mul(V.add(e.a, e.b), 0.5)).map(round) });
/** Distance from a point to a straight edge. */
function segDist(p, a, b) {
  const d = V.sub(b, a), l = V.dot(d, d);
  const k = l > 0 ? Math.max(0, Math.min(1, V.dot(V.sub(p, a), d) / l)) : 0;
  return dist(p, V.add(a, V.mul(d, k)));
}
/** The straight edges of one face of a build. */
const straightEdges = (build, face) => (build.edges || []).filter((e) => e.type === 'line' && e.faces?.includes(face.name));
/** The end of a straight edge of the face nearest to `p` → { edge, p, end }, or null. */
function nearestCorner(edges, p) {
  let best = null;
  for (const e of edges) for (const [end, q] of [[0, e.a], [1, e.b]]) { const d = dist(p, q); if (!best || d < best.d) best = { edge: e, p: q, end, d }; }
  return best;
}
/**
 * The corner nearest to the click, as a FrameRef of kind 'corner': the two straight edges of the face that meet there, x and y in the
 * order that makes z the face's outward normal. Throws in words.
 */
export function cornerRef(build, face, point) {
  const edges = straightEdges(build, face), c = nearestCorner(edges, point);
  if (!c) throw new Error(t('mw781.nope.corner'));
  const tol = 1e-6 * Math.max(1, dist(c.edge.a, c.edge.b));
  const meet = edges.filter((e) => dist(e.a, c.p) <= tol || dist(e.b, c.p) <= tol);
  const dirs = meet.map((e) => V.norm(V.sub(dist(e.a, c.p) <= tol ? e.b : e.a, c.p)));
  for (let i = 0; i < meet.length; i++) for (let k = 0; k < meet.length; k++) {
    if (i !== k && V.dot(V.cross(dirs[i], dirs[k]), face.n) > 1e-6) return { kind: 'corner', x: edgeRef(meet[i]), y: edgeRef(meet[k]) };
  }
  throw new Error(t('mw781.nope.corner'));
}
/** The straight edge of the face nearest to the click, its nearer end as the origin → a FrameRef of kind 'face'. */
export function faceEdgeRef(build, face, point) {
  const edges = straightEdges(build, face);
  if (!edges.length) throw new Error(t('mw781.nope.edge'));
  const e = [...edges].sort((a, b) => segDist(point, a.a, a.b) - segDist(point, b.a, b.b))[0];
  return { kind: 'face', face: { name: face.name, at: (face.at || face.o).map(round) }, edge: edgeRef(e), end: dist(point, e.a) <= dist(point, e.b) ? 0 : 1 };
}
/** The corner of the face nearest to the click as a point (for a frame from three points). */
export function vertexRef(build, face, point) {
  const c = nearestCorner(straightEdges(build, face), point);
  if (!c) throw new Error(t('mw781.nope.corner'));
  return { kind: 'vertex', edge: edgeRef(c.edge), p: c.p.map(round) };
}

// ---------------------------------------------------------------- adding, changing, removing
/** Does `from` stand (through placements) on `id`? */
function standsOn(asm, from, id) {
  const seen = new Set();
  for (let at = from; at && !seen.has(at); at = placementOf(asm, at)?.to) { if (at === id) return true; seen.add(at); }
  return false;
}
/** Why `instId` cannot be held by a placement onto `toId`, or '' when it can. */
export function refusal(asm, instId, toId) {
  const i = asm.instances.find((x) => x.id === instId), to = asm.instances.find((x) => x.id === toId);
  if (!i || !to) return t('model.assembly.no_part');
  if (instId === toId) return t('mw781.err.same');
  const name = i.name;
  if (i === asm.instances[0]) return t('mw781.err.grounded', { name });
  if (i.pat || i.mir || i.hs) return t('mw781.err.copy_of_layout', { name });
  if (placementOf(asm, instId)) return t('mw781.err.already', { name });
  if (asm.joints.some((j) => j.a.inst === instId || j.b.inst === instId)) return t('mw781.err.jointed', { name });
  if (i.sub || asm.groups?.some((g) => g.parts.includes(instId))) return t('mw781.err.grouped', { name });
  if (standsOn(asm, toId, instId)) return t('mw781.err.cycle', { a: name, b: to.name });
  return '';
}
/** Add a placement (throws in words when refused). */
export function addPlacement(asm, { inst, to, from, onto }) {
  const why = refusal(asm, inst, to);
  if (why) throw new Error(why);
  if ((asm.framePlaces?.length || 0) >= PLACE_MAX) throw new Error(t('mw781.err.too_many'));
  const p = { id: 'q' + asm.seq++, inst, to, from: JSON.parse(JSON.stringify(from)), onto: JSON.parse(JSON.stringify(onto)), ox: 0, oy: 0, oz: 0, rx: 0, ry: 0, rz: 0 };
  (asm.framePlaces ||= []).push(p);
  return p;
}
export function removePlacement(asm, id) {
  if (!asm.framePlaces) return;
  asm.framePlaces = asm.framePlaces.filter((p) => p.id !== id);
  if (!asm.framePlaces.length) delete asm.framePlaces;
}
/** A part taken out of the assembly takes its own placement with it, and those onto it (the placed parts stay where they are). */
export function dropFromPlacements(asm, instId) {
  for (const p of (asm.framePlaces || []).filter((x) => x.inst === instId || x.to === instId)) removePlacement(asm, p.id);
}

/** The placements in the order to apply them (what a part stands on first); one in a circle is left out. */
export function ordered(list) {
  const by = new Map(list.map((p) => [p.inst, p])), out = [], state = new Map();
  for (const first of list) {
    const chain = [];
    let p = first;
    while (p && !state.has(p.id)) { state.set(p.id, 1); chain.push(p); p = by.get(p.to); }
    const circle = !!p && state.get(p.id) === 1;
    for (let k = chain.length - 1; k >= 0; k--) { state.set(chain[k].id, 2); if (!circle) out.push(chain[k]); }
  }
  return out;
}

/**
 * Place the held parts. world: Map(instance → matrix), already filled by the joints; byJoint: the instances joints or ties placed;
 * waits: instances that are out or unloaded. Writes each answer into world and the part's `place`; what cannot be done is pushed to
 * `problems` and the part stays where it was.
 */
export function placeFrames(asm, world, builds, problems, { byJoint = new Set(), waits = new Set() } = {}) {
  if (!asm.framePlaces?.length) return;
  const by = new Map(asm.instances.map((i) => [i.id, i]));
  for (const p of ordered(asm.framePlaces)) {
    const i = by.get(p.inst), to = by.get(p.to);
    if (!i || !to || waits.has(p.inst) || waits.has(p.to)) continue;
    const say = (message) => problems.push({ inst: p.inst, framePlace: p.id, message });
    if (i === asm.instances[0] || byJoint.has(i.id) || i.sub || asm.groups?.some((g) => g.parts.includes(i.id))) { say(t('mw781.problem.held', { name: i.name })); continue; }
    const own = builds.get(i.part), other = builds.get(to.part);
    if (!own || !other) continue;   // still building
    let from, onto, part = i.name;
    try {
      from = frameOf(p.from, frameReaders(own));
      part = to.name;
      onto = frameOf(p.onto, frameReaders(other));
    } catch (e) { say(t('mw781.problem.lost', { part, name: i.name, why: e.message })); continue; }
    const M = V.matMul(world.get(to.id) || to.place, frameMatrix(from, onto, [p.ox, p.oy, p.oz], [p.rx, p.ry, p.rz]));
    if (!M.every(Number.isFinite)) continue;
    world.set(i.id, M);
    i.place = [...M];
  }
}
/** The two frames of a placement in assembly coordinates, for the triads (those that still exist). */
export function worldFrames(asm, p, builds, world) {
  const out = [];
  for (const [ref, id, scale] of [[p.from, p.inst, 0.75], [p.onto, p.to, 1]]) {
    const i = asm.instances.find((x) => x.id === id), M = world.get(id);
    if (!i || !M || !builds.get(i.part)) continue;
    try { out.push({ ...inWorld(frameOf(ref, frameReaders(builds.get(i.part))), M), scale }); } catch { /* the pick is gone */ }
  }
  return out;
}
export const inWorld = (F, M) => ({ o: V.applyMat(M, F.o), x: V.applyDir(M, F.x), y: V.applyDir(M, F.y), z: V.applyDir(M, F.z) });

// ---------------------------------------------------------------- file
/** The list from a file (untrusted). `ids` = instance ids, `take(id, re)` claims an id. Bad entries throw. */
export function readFramePlaces(raw, ids, take) {
  if (raw === undefined || raw === null) return [];
  const bad = () => { throw new Error(t('mw781.err.file')); };
  if (!Array.isArray(raw) || raw.length > PLACE_MAX) bad();
  const text = (v) => (typeof v === 'string' && v.length > 0 && v.length <= 300 ? v : bad());
  const at = (v) => (Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) < 1e9) ? [...v] : bad());
  const R = {
    edgeRef: (e) => (e && Array.isArray(e.faces) && e.faces.length >= 1 && e.faces.length <= 2 ? { faces: e.faces.map(text), at: at(e.at) } : bad()),
    faceRef: (f) => (f ? { name: text(f.name), at: at(f.at) } : bad()),
    pointRef: (p) => (p?.kind === 'vertex' ? { kind: 'vertex', edge: R.edgeRef(p.edge), p: at(p.p) } : bad()),
  };
  const out = [], moved = new Set();
  for (const r of raw) {
    if (!r || !ids.has(r.inst) || !ids.has(r.to) || r.inst === r.to || moved.has(r.inst)) bad();
    const p = { id: take(r.id, /^q\d{1,9}$/), inst: r.inst, to: r.to, from: readFrame(r.from, R), onto: readFrame(r.onto, R) };
    for (const k of FRAME_NUMBERS) { const v = r[k] ?? 0; if (typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > 1e9) bad(); p[k] = v; }
    moved.add(p.inst);
    out.push(p);
  }
  if (ordered(out).length !== out.length) bad();   // two parts that name each other
  return out;
}

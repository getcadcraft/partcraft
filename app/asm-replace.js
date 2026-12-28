/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-replace.js — Replace part (0.14 MW.181; DOM-free). Another part takes the place of one in an assembly, for one copy or for every
 * copy, and the joints that still fit are kept. The placed copies keep their ids and places, so the tree, patterns, states, exploded
 * views and a drawing's balloons stay with them.
 *
 * Where a joint's end goes on the new part, in this order:
 *   1. the same reference (same feature, same face role; same hole of the same feature) when it is there on the new part and faces
 *      the same way: a later version of the same part;
 *   2. else the one place of the same kind near where it was: a flat face facing within 1°, an axis along the same direction (a hole
 *      also of the same diameter within 0.01 mm), no further than 5 % of the part's size, and only when exactly one qualifies;
 *   3. else the end is marked lost: it names a face (or, when the face is found but its hole is not, an axis) that no part has, so the
 *      joint shows as broken the way a joint does when its face disappears, and it is never deleted.
 *
 *   planReplace(asm, instId, next, { all, builds, nextBuild }) → plan                     changes nothing
 *       next = { pid } (another part already here) | { part, name? } (a part file); builds = Map(part id → built result)
 *       plan = { instId, oldPid, all, targets: [instance ids], viaPattern, next, kept: [row], moved: [row], lost: [row] }
 *       row  = { joint, name, dist (mm the place moved in the part, null when lost), ends: { a?, b? }, turnA, turnB, changes }
 *       changed = [row] with changes: the joint's face is not as it was. changes = [{ side, kind: 'radius', from, to (mm) } |
 *       { side, kind: 'shape', from, to: 'flat'|'round', r (mm, of the round one) } | { side, kind: 'turn', what: 'normal'|'axis', deg }]
 *       Compared between the old and the new build (nothing is stored in the file); a side that is not known says nothing.
 *   applyReplace(asm, plan, { takeName, world }) → { pid, instances: [ids] }              one edit (the caller makes it one undo step)
 *   replaceRefusal(asm, instId, next, { all }) → words, or null
 *   targetsOf(asm, instId, all) · lostEnds(joint) → ['a','b'] · lostJoints(asm) · isLost(end) · isLostHole(end)
 */
import * as A from './assembly.js';
import { connectorFrame, matchConnector } from './asm-connectors.js';   // 0.14 MW.370
import { roundFace } from './asm-tangent.js';   // MW.82
import { originPoint, ringAt } from './asm-origin.js';   // MW.1274
import * as V from './vec.js';
import * as P from './part.js';
import { planeFrame } from './kernel.js';
import { refForName } from './brep.js';
import { subPath } from './asm-sub-read.js';
import { numberNewParts } from './part-numbering.js';
import { t } from './i18n.js';

const COS1 = Math.cos(Math.PI / 180);
export const NEAR_SHARE = 0.05;   // of the old part's largest size
export const HOLE_TOL = 0.01;     // mm, diameter
export const RADIUS_TOL = 0.005;  // mm: a round face's radius (fitted on a mesh body) differs by more than this, or 1e-5 of it
export const TURN_TOL_DEG = 0.05; // a face normal or axis turned by more than this, relative to the part

// ---------------------------------------------------------------- the mark of a lost end
/** A feature no part has (feature ids start at f1), written as an ordinary face or axis reference so every reader keeps it. */
const lostFace = (hadAxis) => ({ kind: 'face', feature: 'f0', face: 'side', entity: hadAxis ? 'lost-axis' : 'lost' });
const lostAxis = () => ({ feature: 'f0', index: 0 });
export const isLostFace = (end) => end?.plane?.kind === 'face' && end.plane.feature === 'f0';
export const isLost = (end) => isLostFace(end) || end?.axis?.feature === 'f0';
/** The end wants a hole (or other axis) as well, whether or not its face is still known. */
export const isLostHole = (end) => end?.axis?.feature === 'f0' || (isLostFace(end) && end.plane.entity === 'lost-axis');
export const lostEnds = (j) => ['a', 'b'].filter((s) => isLost(j[s]));
export const lostJoints = (asm) => asm.joints.filter((j) => lostEnds(j).length);

// ---------------------------------------------------------------- which copies, and what is refused
const byId = (asm, id) => asm.instances.find((i) => i.id === id) || null;

/**
 * The placed copies a replacement changes. Every copy: all instances of the part. This copy: the one — and, when it belongs to a
 * component pattern, the whole pattern (a pattern repeats one part).
 */
export function targetsOf(asm, instId, all = false) {
  const inst = byId(asm, instId);
  if (!inst) return [];
  const ids = new Set(all ? asm.instances.filter((i) => i.part === inst.part).map((i) => i.id) : [instId]);
  for (const p of asm.patterns || []) if (ids.has(p.source) || p.copies.some((c) => ids.has(c))) for (const id of [p.source, ...p.copies]) ids.add(id);
  return asm.instances.filter((i) => ids.has(i.id)).map((i) => i.id);
}

/** What makes two part definitions the same part: the file's contents, without its id counter. */
function content(part) {
  const j = JSON.parse(P.toJSON(P.readPart(JSON.parse(JSON.stringify(part)))));
  delete j.seq; delete j.formatVersion;
  return JSON.stringify(j);
}
function sameContent(a, b) { try { return content(a) === content(b); } catch { return false; } }

export function replaceRefusal(asm, instId, next, { all = false } = {}) {
  const inst = byId(asm, instId);
  if (!inst) return t('mw181.err_no_part');
  if (next?.assembly) return t('mw181.err_sub');
  if (next) {
    if (next.pid !== undefined && !asm.parts[next.pid]) return t('mw181.err_no_part');
    if (next.pid === inst.part || (next.pid === undefined && sameContent(next.part, asm.parts[inst.part].part))) return t('mw181.err_itself', { name: asm.parts[inst.part].name });
  }
  for (const id of targetsOf(asm, instId, all)) {
    const g = subPath(asm, byId(asm, id).sub).find((x) => x.source?.linked);
    if (g) return t(all && id !== instId ? 'mw181.err_linked_all' : 'mw181.err_linked', { name: g.name, file: g.source.file || g.name });
  }
  return null;
}

// ---------------------------------------------------------------- places on a built part
const sizeOf = (build) => { const b = build?.stats?.bbox; return b ? Math.max(...b.max.map((v, k) => v - b.min[k]), 1e-9) : 1; };
const columns = (m) => ({ x: [m[0], m[1], m[2]], n: [m[8], m[9], m[10]], o: [m[12], m[13], m[14]] });
const mateOf = (end, build, part) => { try { return columns(A.mateFrame(end, build, part)); } catch { return null; } };
const flats = (build) => (build?.faces || []).filter((f) => f.type === 'plane' && f.n && f.at);
const featureType = (part, id) => part.features.find((f) => f.id === id)?.type || null;
const sameType = (a, b, id) => featureType(a, id) !== null && featureType(a, id) === featureType(b, id);
const lineDist = (p, ax) => { const d = V.norm(ax.d), w = V.sub(p, ax.o); return V.len(V.sub(w, V.mul(d, V.dot(w, d)))); };
const parallel = (a, b) => Math.abs(V.dot(V.norm(a), V.norm(b))) >= COS1;
const onPlane = (p, o, n, tol) => Math.abs(V.dot(V.sub(p, o), V.norm(n))) <= tol;

/** The drilled diameter at an axis: the smallest round face coaxial with it (a counterbore's drill, not its seat). */
function diameterAt(build, ax) {
  let r = Infinity;
  for (const f of build.faces || []) if (f.type === 'cylinder' && f.axis && f.r > 0 && Math.abs(V.dot(V.norm(f.axis.d), V.norm(ax.d))) > 1 - 1e-6 && lineDist(f.axis.o, ax) < 1e-4 * Math.max(1, f.r)) r = Math.min(r, f.r);
  return r === Infinity ? null : 2 * r;
}

/** The axis on the new part for a joint end's axis → { feature, index? } or null. */
function matchAxis(end, at, was, next) {
  const hole = end.axis.index !== undefined;
  const key = (a) => a.feature === end.axis.feature && (a.index ?? null) === (end.axis.index ?? null);
  const oldAx = A.axesOf(was.build, was.part).find(key);
  const newAxes = A.axesOf(next.build, next.part);
  const tol = 1e-6 * Math.max(1, sizeOf(was.build));
  const identity = newAxes.find((a) => key(a) && sameType(was.part, next.part, a.feature) && (!oldAx || parallel(a.d, oldAx.d))) || null;
  if (!oldAx) return identity;
  if (identity && lineDist(at, identity) <= tol) return identity;
  const d0 = hole ? diameterAt(was.build, oldAx) : null;
  const sameKind = newAxes.filter((a) => (a.index !== undefined) === hole && parallel(a.d, oldAx.d)
    && (!hole || (d0 !== null && Math.abs((diameterAt(next.build, a) ?? Infinity) - d0) <= HOLE_TOL)));
  // a hole of the same size exactly where it was is that hole, whatever its number is now
  const there = sameKind.find((a) => lineDist(at, a) <= tol);
  if (there) return there;
  // the same hole of the same feature, moved: trusted while the feature still has as many holes (a hole taken out renumbers the rest)
  const count = (axes) => axes.filter((a) => a.feature === end.axis.feature).length;
  if (identity && (!hole || count(A.axesOf(was.build, was.part)) === count(newAxes))) return identity;
  const near = sameKind.filter((a) => lineDist(at, a) <= NEAR_SHARE * sizeOf(was.build));
  const lines = near.filter((a, i) => !near.slice(0, i).some((b) => lineDist(a.o, b) <= tol));
  return lines.length === 1 ? lines[0] : null;
}

/** A reference to a flat face of the new part: by name when the name gives the same plane, else the plane itself. */
function refFor(face, next) {
  const tol = 1e-5 * Math.max(1, sizeOf(next.build));
  if (face.name) {
    const r = refForName(face.name);
    const f = r.feature ? planeFrame(r, next.build, next.part) : null;
    if (f && V.dot(f.n, face.n) > 1 - 1e-9 && onPlane(face.at, f.o, f.n, tol)) return r;
  }
  return { kind: 'fixed', o: face.at.map((v) => +v.toFixed(9)), n: face.n.map((v) => +v.toFixed(12)) };
}

/** The face reference on the new part for a joint end → { plane, same (the reference is unchanged) } or null. */
function matchPlane(end, oldFrame, mate, was, next) {
  const r = end.plane, size = sizeOf(was.build);
  const facesSame = (f) => !!f && (!oldFrame || V.dot(V.norm(f.n), V.norm(oldFrame.n)) >= COS1);
  const keep = () => ({ plane: { ...r }, same: true });
  if (r.kind === 'base') return keep();
  if (r.kind === 'ref' && sameType(was.part, next.part, r.feature) && facesSame(planeFrame(r, next.build, next.part))) return keep();
  if (r.kind === 'face' && sameType(was.part, next.part, r.feature) && facesSame(planeFrame(r, next.build, next.part))) return keep();
  if (r.kind === 'fixed' && flats(next.build).some((f) => V.dot(f.n, V.norm(r.n)) >= COS1 && onPlane(f.at, r.o, r.n, 1e-5 * Math.max(1, size)))) return keep();
  if (!oldFrame || r.kind === 'ref') return null;
  // the old face's own middle, to measure from (the face's reference point may be far from the face)
  const o = mate ? mate.o : oldFrame.o;
  const old = flats(was.build).filter((f) => V.dot(f.n, V.norm(oldFrame.n)) > 1 - 1e-6 && onPlane(f.at, oldFrame.o, oldFrame.n, 1e-5 * Math.max(1, size)))
    .sort((a, b) => V.len(V.sub(a.at, o)) - V.len(V.sub(b.at, o)))[0];
  const from = old ? old.at : oldFrame.o;
  const near = flats(next.build).filter((f) => V.dot(f.n, V.norm(oldFrame.n)) >= COS1 && V.len(V.sub(f.at, from)) <= NEAR_SHARE * size);
  return near.length === 1 ? { plane: refFor(near[0], next), same: false } : null;
}

/** The turn (degrees) about n that takes direction a to direction b. */
function turnOf(a, b, n) {
  const z = V.norm(n), flat = (v) => V.norm(V.sub(v, V.mul(z, V.dot(v, z))));
  const p = flat(a), q = flat(b);
  const d = Math.atan2(V.dot(V.cross(p, q), z), V.dot(p, q)) * 180 / Math.PI;
  return Math.abs(d) < 1e-7 ? 0 : Math.round(d * 1e9) / 1e9;
}

/** One joint end on the new part → { end, status: 'kept' | 'moved' | 'lost', dist, turn }. */
function matchEnd(end, was, next) {
  const gone = { end: { inst: end.inst, plane: lostFace(!!end.axis || isLostHole(end)) }, status: 'lost', dist: null, turn: 0 };
  if (end.plane?.kind === 'round') {   // MW.82: a tangent joint's round face is found again by its name; not there → the joint says so
    const old = roundFace(was.build, end.plane), now = roundFace(next.build, end.plane);
    return { end: { ...end }, status: now && (!old || now.kind === old.kind) ? 'kept' : 'lost', dist: now ? 0 : null, turn: 0 };
  }
  if (end.con) {   // 0.14 MW.370: the new part's connector of the same name, else the end is lost
    const c = matchConnector(was.part, next.part, end);
    if (!c) return gone;
    const old = (was.part.connectors || []).find((x) => x.id === end.con);
    const now = connectorFrame(c, next.build), dist = old ? V.len(V.sub(now.o, connectorFrame(old, was.build).o)) : 0;
    return { end: { inst: end.inst, con: c.id, conName: c.name, plane: { kind: 'fixed', o: now.o.map((v) => +v.toFixed(9)), n: now.z.map((v) => +v.toFixed(12)) } }, status: dist <= 1e-5 * Math.max(1, sizeOf(was.build)) ? 'kept' : 'moved', dist, turn: 0 };
  }
  if (end.origin?.at === 'torus') {   // MW.1756: the same ring face on the new part, else the end is lost
    const old = was.build && ringAt(was.build, end.origin), now = next.build && ringAt(next.build, end.origin);
    if (!now) return gone;
    const dist = old ? V.len(V.sub(now.c, old.c)) : 0;
    return { end: { inst: end.inst, plane: { kind: 'fixed', o: now.c.map((v) => +v.toFixed(9)), n: now.d.map((v) => +v.toFixed(12)) }, origin: JSON.parse(JSON.stringify(end.origin)) }, status: !old || dist <= 1e-5 * Math.max(1, sizeOf(was.build)) ? 'kept' : 'moved', dist, turn: 0 };
  }
  if (isLost(end) || !next.build || !was.build) return gone;
  const oldFrame = planeFrame(end.plane, was.build, was.part);
  const mate = mateOf(end, was.build, was.part);
  const face = matchPlane(end, oldFrame, mate, was, next);
  if (!face) return gone;
  const out = { inst: end.inst, plane: face.plane };
  if (end.plane2) {   // 0.14 MW.395: the second face of a Center joint is found on the new part the same way; a face not found is a lost end
    const f2 = matchPlane({ plane: end.plane2 }, planeFrame(end.plane2, was.build, was.part), null, was, next);
    if (!f2) return gone;
    out.plane2 = f2.plane;
  }
  if (end.axis) {
    const ax = matchAxis(end, mate ? mate.o : oldFrame?.o || [0, 0, 0], was, next);
    if (!ax) return { ...gone, end: { inst: end.inst, plane: face.plane, axis: lostAxis() } };   // the face is known: only the hole is wanted
    out.axis = { feature: ax.feature, ...(ax.index !== undefined ? { index: ax.index } : {}) };
  } else if (end.origin) {   // MW.1274: the same corner, edge or circle on the new part, else the end is lost
    const p = originPoint(next.build, end.origin);
    if (!p) return gone;
    out.origin = JSON.parse(JSON.stringify(end.origin));
  } else if (end.at) out.at = [...end.at];
  else if (!face.same && mate) {
    // another face's own reference point is somewhere else: hold the joint at the same point, put on that face
    const f = planeFrame(out.plane, next.build, next.part);
    if (!f) return gone;
    const want = V.sub(mate.o, V.mul(f.n, V.dot(V.sub(mate.o, f.o), f.n)));
    if (V.len(V.sub(want, f.o)) > 1e-6 * Math.max(1, sizeOf(was.build))) out.at = want.map((v) => +v.toFixed(9));
  }
  const now = mateOf(out, next.build, next.part);
  if (!now) return gone;
  if (!mate) return { end: out, status: 'kept', dist: 0, turn: 0 };
  const dist = V.len(V.sub(now.o, mate.o));
  return { end: out, status: dist <= 1e-5 * Math.max(1, sizeOf(was.build)) ? 'kept' : 'moved', dist, turn: turnOf(mate.x, now.x, now.n) };
}

// ---------------------------------------------------------------- is the joint's face as it was
const axisOf = (end, build, part) => A.axesOf(build, part).find((a) => a.feature === end.axis.feature && (a.index ?? null) === (end.axis.index ?? null)) || null;

/** What one joint end sits on, in the part's own axes → { shape: 'flat'|'round'|null, r, n (face normal), d (axis) } | null (not known). */
export function faceFacts(end, build, part) {
  if (!build || !part || !end) return null;
  try {
    if (end.plane?.kind === 'round') {
      const q = roundFace(build, end.plane);
      if (q) return { shape: 'round', r: q.r, d: q.d || null };
      const f = flats(build).find((x) => x.name === end.plane.name);
      return f ? { shape: 'flat', n: f.n } : null;
    }
    if (isLostFace(end)) return null;
    if (end.origin?.at === 'torus') { const q = ringAt(build, end.origin); return q ? { shape: 'round', r: q.R, d: q.d } : null; }   // MW.1756
    if (end.con) { const c = (part.connectors || []).find((x) => x.id === end.con); return c ? { shape: null, n: connectorFrame(c, build).z } : null; }
    const f = planeFrame(end.plane, build, part);
    if (!f) return null;
    if (!end.axis) return { shape: 'flat', n: f.n };
    const ax = axisOf(end, build, part);
    if (!ax) return null;
    const d = diameterAt(build, ax);
    return { shape: d === null ? null : 'round', r: d === null ? null : d / 2, n: f.n, d: ax.d };
  } catch { return null; }   // a face that cannot be read is not known
}

const angleDeg = (a, b, eitherWay) => { const u = V.norm(a), v = V.norm(b), c = V.dot(u, v); return Math.atan2(V.len(V.cross(u, v)), eitherWay ? Math.abs(c) : c) * 180 / Math.PI; };

/** The differences between two faceFacts (nothing when either is unknown). */
export function faceChanges(was, now) {
  const out = [];
  if (!was || !now) return out;
  if (was.shape && now.shape && was.shape !== now.shape) out.push({ kind: 'shape', from: was.shape, to: now.shape, r: was.shape === 'round' ? was.r : now.r });
  else if (was.shape === 'round' && now.shape === 'round' && Math.abs(was.r - now.r) > Math.max(RADIUS_TOL, 1e-5 * was.r)) out.push({ kind: 'radius', from: was.r, to: now.r });
  for (const [k, what] of [['n', 'normal'], ['d', 'axis']]) {
    if (!was[k] || !now[k]) continue;
    const deg = angleDeg(was[k], now[k], what === 'axis');   // an axis has no sense of its own
    if (deg > TURN_TOL_DEG) out.push({ kind: 'turn', what, deg });
  }
  return out;
}

/** The changes under one joint end, after it was matched (m = matchEnd's answer). */
function changesOf(end, m, was, next) {
  const before = faceFacts(end, was.build, was.part);
  if (!before) return [];
  // the hole is gone but its face is still here: with no round face left on that line, the joint's face is flat there now
  if (isLost(m.end) && m.end.axis?.feature === 'f0' && end.axis && !isLost(end)) {
    const ax = axisOf(end, was.build, was.part);
    return before.shape === 'round' && ax && diameterAt(next.build, ax) === null ? [{ kind: 'shape', from: 'round', to: 'flat', r: before.r }] : [];
  }
  return faceChanges(before, faceFacts(m.end, next.build, next.part));
}

// ---------------------------------------------------------------- plan and apply
export function planReplace(asm, instId, next, { all = false, builds, nextBuild = null } = {}) {
  const why = replaceRefusal(asm, instId, next, { all });
  if (why) throw new Error(why);
  const inst = byId(asm, instId), oldPid = inst.part;
  const was = { part: asm.parts[oldPid].part, build: builds.get(oldPid) };
  const to = next.pid !== undefined ? { part: asm.parts[next.pid].part, build: builds.get(next.pid) } : { part: next.part, build: nextBuild };
  const targets = targetsOf(asm, instId, all), set = new Set(targets);
  const plain = new Set(all ? asm.instances.filter((i) => i.part === oldPid).map((i) => i.id) : [instId]);
  const plan = { instId, oldPid, all: !!all, targets, viaPattern: targets.length > plain.size, next, kept: [], moved: [], lost: [], changed: [] };
  const cache = new Map();   // the same end on many copies is matched once
  for (const j of asm.joints) {
    const sides = ['a', 'b'].filter((s) => set.has(j[s].inst));
    if (!sides.length) continue;
    const row = { joint: j.id, name: j.name, ends: {}, turnA: 0, turnB: 0, dist: 0, changes: [] };
    let worst = 'kept';
    for (const s of sides) {
      const key = JSON.stringify([j[s].plane, j[s].axis, j[s].at, j[s].plane2, j[s].con, j[s].origin]);
      let m = cache.get(key);
      if (!m) { m = matchEnd(j[s], was, to); m.changes = changesOf(j[s], m, was, to); cache.set(key, m); }
      row.changes.push(...m.changes.map((c) => ({ side: s, ...c })));
      row.ends[s] = { ...m.end, inst: j[s].inst };
      row[s === 'a' ? 'turnA' : 'turnB'] = m.turn;
      if (m.status === 'lost') { worst = 'lost'; row.dist = null; }
      else { if (m.status === 'moved' && worst === 'kept') worst = 'moved'; if (row.dist !== null) row.dist = Math.max(row.dist, m.dist); }
    }
    plan[worst].push(row);
    if (row.changes.length) plan.changed.push(row);
  }
  return plan;
}

/**
 * A face on the new part may have its own x direction. The joint's turn takes that up, so the part sits as it sat (and a saved state
 * and the turn's limits with it).
 */
function holdTurn(asm, j, turnA, turnB) {
  const total = j.level ? turnA - turnB : turnA + turnB;   // MW.1592: Faces level does not turn B over
  if (!total && !(j.level && turnA)) return;
  const less = (o, k, by) => { if (typeof o?.[k] === 'number') o[k] = Math.round((o[k] - by) * 1e9) / 1e9; };
  j.angle = Math.round(((j.angle || 0) - total) * 1e9) / 1e9;
  for (const s of asm.states || []) less(s.joints[j.id], 'angle', total);
  const L = j.limits && (typeof j.limits.min === 'number' ? (A.dofOf(j)[0] === 'angle' ? j.limits : null) : j.limits.angle);
  if (L) { less(L, 'min', total); less(L, 'max', total); }
  if (turnA && j.type === 'planar') {
    const c = Math.cos(-turnA * Math.PI / 180), s = Math.sin(-turnA * Math.PI / 180), x = j.dx || 0, y = j.dy || 0;
    j.dx = c * x - s * y; j.dy = s * x + c * y;
  }
  if (turnA && j.type === 'pinslot') j.slotDir = (j.slotDir || 0) - turnA;
}

/** "Name<n>", n the first one no other instance has; a sub-assembly member keeps "Group / " in front. */
function nextInstanceName(asm, inst, base, used) {
  const cut = inst.sub ? inst.name.lastIndexOf(' / ') : -1;
  const front = cut >= 0 ? inst.name.slice(0, cut + 3) : '';
  for (let n = 1; ; n++) {
    const name = (front + base).slice(0, 74) + '<' + n + '>';
    if (!used.has(name)) { used.add(name); return name; }
  }
}

export function applyReplace(asm, plan, { takeName = false, world = null } = {}) {
  const why = replaceRefusal(asm, plan.instId, plan.next, { all: plan.all });
  if (why) throw new Error(why);
  const set = new Set(plan.targets);
  const targets = asm.instances.filter((i) => set.has(i.id));
  // a part whose joint is lost may now be held by nothing: it stays where it is now, not where it was last put by hand
  if (world && plan.lost.length) for (const i of asm.instances) { const w = world.get(i.id); if (w) i.place = [...w]; }
  const oldPid = plan.oldPid, old = asm.parts[oldPid];
  const whole = asm.instances.every((i) => i.part !== oldPid || set.has(i.id));
  let pid = plan.next.pid;
  let inPlace = false;
  if (pid === undefined) {
    const name = takeName ? String(plan.next.name || plan.next.part.name || old.name).slice(0, 80) : old.name;
    const part = JSON.parse(P.toJSON(P.readPart(JSON.parse(JSON.stringify(plan.next.part)))));
    part.name = name;
    pid = Object.keys(asm.parts).find((k) => k !== oldPid && asm.parts[k].name === name && sameContent(asm.parts[k].part, part));
    if (pid === undefined) {
      // Same name kept: the same item with a new shape keeps what was typed in the assembly. Its number only when no copy of the old
      // part is left (two parts must not share one). A new name is a new item: it brings its own fields.
      const typed = {};
      if (!takeName) for (const k of whole ? ['number', 'description', 'supplier', 'orderNo', 'material', 'fastener'] : ['description', 'supplier', 'orderNo', 'material', 'fastener']) if (old[k] !== undefined) typed[k] = JSON.parse(JSON.stringify(old[k]));
      inPlace = whole;
      pid = whole ? oldPid : 'p' + asm.seq++;
      asm.parts[pid] = { name, part, ...typed };
      delete asm.pack;   // the kept arrangement in a box was for the old shape (0.14 MW.442)
      if (asm.print?.parts) delete asm.print.parts[pid];   // how the old shape lay on the print bed
      if (takeName && asm.drawing?.partsList?.edits) delete asm.drawing.partsList.edits[pid];   // the drawing's wording was about the old part
      if (inPlace && takeName) numberNewParts(asm, new Set(Object.keys(asm.parts).filter((k) => k !== pid)));
    }
  }
  const used = new Set(asm.instances.filter((i) => !set.has(i.id)).map((i) => i.name));
  const copies = new Set((asm.patterns || []).flatMap((p) => p.copies));
  for (const i of targets) {
    i.part = pid;
    if (takeName && !copies.has(i.id)) i.name = nextInstanceName(asm, i, asm.parts[pid].name, used);
  }
  if (takeName) for (const p of asm.patterns || []) {
    if (!set.has(p.source)) continue;
    const src = byId(asm, p.source);
    p.copies.forEach((c, k) => { byId(asm, c).name = src.name.slice(0, 70) + ' #' + (k + 2); });
  }
  if (pid !== oldPid && !asm.instances.some((i) => i.part === oldPid)) {
    delete asm.parts[oldPid];
    delete asm.pack;   // 0.14 MW.442
    if (asm.print?.parts) delete asm.print.parts[oldPid];
  }
  // a contact study's faces are numbers on the old shape
  for (const pair of asm.contactStudy?.pairs || []) for (const side of [pair.a, pair.b]) if (set.has(side.inst)) side.faces = [];
  for (const row of [...plan.kept, ...plan.moved, ...plan.lost]) {
    const j = asm.joints.find((x) => x.id === row.joint);
    if (!j) continue;
    for (const [s, end] of Object.entries(row.ends)) j[s] = JSON.parse(JSON.stringify(end));
    holdTurn(asm, j, row.turnA, row.turnB);
  }
  return { pid, instances: targets.map((i) => i.id) };
}

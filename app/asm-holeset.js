/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-holeset.js — Fasten on all matching holes (0.14 MW.232; DOM-free; Node-tested in test-asm-fasteners.mjs). The record is
 * described in asm-holeset-read.js. Each hole gets its own stack, planned by fastener-stack.js from the parts under that hole;
 * the screws, washers and nuts are placed by the set (no joints), follow the part with the holes, and cannot be moved or mated.
 *
 *   holesOf(build) → [{ key, group, o, d, tops: { '1': mouth, '-1': mouth }, radii, kind }]   the holes of a part (part coords)
 *   matching(build, inst, world, hole) → { by: 'pattern' | 'face', seed: { key, at, n }, holes: [{ key, o, n, r }] } | null
 *       hole: what fastener-stack.holeAt answered. The holes made with it (one feature and its pattern copies, same size), else
 *       every hole of the same size and kind that opens on the same face. Axes must be parallel to the first hole's.
 *   planSet(asm, builds, world, set) → [{ key, plan }]   (the set's own parts are not counted as in the way)
 *   addHoleSet(asm, builds, world, { inst, seed, holes, off, opts, name }) → set (throws when no hole can be fastened)
 *   syncHoleSets(asm, builds, world) → true when parts were added or removed        breakHoleSet, deleteHoleSet, setOff
 *   Repeat on matching holes (0.14 MW.557), for any part joined to a hole (a pin, a bush, a bracket):
 *   repeatHostOf(asm, builds, sourceId) → host instance id | null      repeatSeed(asm, builds, world, sourceId, hostId) → { seed, by, holes }
 *   addRepeat(asm, builds, world, { source, host?, name? }) → set (the same record, with `repeat: { source }`)      repeatHoles(asm, builds, set)
 */
import * as V from './vec.js';
import { t } from './i18n.js';
import * as A from './assembly.js';
import * as F from './fastener-stack.js';
import { makePart } from './shapes/parts.js';
import { MAX_HOLES, MAX_HOLESETS, forgetHoleSet, readOpts } from './asm-holeset-read.js';
import { cutView } from './asm-mount-view.js';   // MW.1082: a mount's screws are planned through the member as it is cut

export { holeSetOf } from './asm-holeset-read.js';

const r6 = (v) => Math.round(v * 1e6) / 1e6;
const offLine = (p, o, d) => { const w = V.sub(p, o); return V.len(V.sub(w, V.mul(d, V.dot(w, d)))); };

const holeCache = new WeakMap();
export function holesOf(build) {
  if (!build?.mesh) return [];
  const had = holeCache.get(build);
  if (had) return had;
  const runs = [];   // coaxial rounds that run into one another are one hole (a bore and its counterbore)
  for (const q of F.roundsOf(build).filter((x) => x.inner)) {
    let h = runs.find((g) => Math.abs(V.dot(g.d, q.d)) > 1 - 1e-8 && offLine(q.o, g.o, g.d) < 1e-3 && q.t0 <= g.t1 + 0.05 && q.t1 >= g.t0 - 0.05);
    if (!h) runs.push((h = { o: q.o, d: q.d, t0: q.t0, t1: q.t1, rounds: [] }));
    h.t0 = Math.min(h.t0, q.t0); h.t1 = Math.max(h.t1, q.t1);
    h.rounds.push(q);
  }
  const faces = (build.faces || []).filter((f) => (f.type === 'cylinder' || f.type === 'thread' || f.type === 'cone') && f.axis);
  const out = runs.map((h) => {
    const mine = faces.filter((f) => Math.abs(V.dot(V.norm(f.axis.d), h.d)) > 1 - 1e-6 && offLine(f.axis.o, h.o, h.d) < 1e-3 && (!f.at || (V.dot(V.sub(f.at, h.o), h.d) >= h.t0 - 0.5 && V.dot(V.sub(f.at, h.o), h.d) <= h.t1 + 0.5)));
    const narrow = h.rounds.reduce((a, b) => (b.r < a.r ? b : a)).r;
    const wall = mine.find((f) => f.name && f.r !== undefined && Math.abs(f.r - narrow) < 1e-4) || mine.find((f) => f.name);
    const at = (s) => V.add(h.o, V.mul(h.d, s));
    const radii = [...new Set(h.rounds.map((q) => r6(q.r)))].sort((a, b) => a - b);
    const key = wall?.name || 'at:' + at((h.t0 + h.t1) / 2).map((v) => v.toFixed(3)).join(',');   // i18n-ignore: a key (identifier)
    // the feature that made it: the wall's name without the pattern copy it is and the sketch point it stands on
    return { key, group: wall ? wall.name.split('@')[0].split(':')[0] : null, o: h.o, d: h.d, tops: { 1: at(h.t1), '-1': at(h.t0) }, radii, kind: mine.filter((f) => f.type === 'cone').length ? 'sunk' : 'plain' };
  });
  holeCache.set(build, out);
  return out;
}

export const NEAR = 1e-9;   // mm: a place that moved less than this is where it was
const sameShape = (a, b) => a.kind === b.kind && a.radii.length === b.radii.length && a.radii.every((r, k) => Math.abs(r - b.radii[k]) < 1e-4);
const sideOf = (h, n) => (V.dot(h.d, n) > 0 ? 1 : -1);
const parallel = (h, n) => Math.abs(V.dot(h.d, n)) > 1 - 1e-6;
const mouthRadius = (h) => h.radii[0];

/** The holes that go with `seed` (part coordinates), n the way the head points. */
function members(list, seed, n, by) {
  const side = sideOf(seed, n);
  const height = V.dot(seed.tops[side], n);
  return list.filter((h) => parallel(h, n) && sameShape(h, seed)
    && (by === 'pattern' ? h.group !== null && h.group === seed.group : Math.abs(V.dot(h.tops[sideOf(h, n)], n) - height) < F.CONTACT * 5));
}

const worldHole = (inst, W, h, n) => {
  const mouth = h.tops[sideOf(h, n)];
  return { key: h.key, inst: inst.id, o: V.applyMat(W, mouth), n: V.norm(V.applyDir(W, n)), r: mouthRadius(h), s: -F.CONTACT * 2 };
};

export function matching(build, inst, world, hole) {
  const W = world.get(inst.id), inv = A.rigidInverse(W);
  const p = V.applyMat(inv, hole.o), n = V.norm(V.applyDir(inv, hole.n));
  const list = holesOf(build);
  const seed = list.filter((h) => parallel(h, n) && offLine(p, h.o, h.d) < 0.05)
    .sort((a, b) => V.len(V.sub(a.tops[sideOf(a, n)], p)) - V.len(V.sub(b.tops[sideOf(b, n)], p)))[0];
  if (!seed) return null;
  const made = members(list, seed, n, 'pattern');
  const by = made.length > 1 ? 'pattern' : 'face';
  const found = (by === 'pattern' ? made : members(list, seed, n, 'face')).slice(0, MAX_HOLES);
  found.sort((a, b) => Number(b === seed) - Number(a === seed));
  return { by, seed: { key: seed.key, at: seed.tops[sideOf(seed, n)].map(r6), n: n.map((v) => (Math.abs(v) < 1e-12 ? 0 : v)) }, holes: found.map((h) => worldHole(inst, W, h, n)) };
}

/** The set's holes as the part is built now, or null when it cannot be told (the part is not built). */
function holesNow(asm, builds, world, set) {
  const inst = asm.instances.find((i) => i.id === set.inst);
  const build = inst && builds.get(inst.part), W = inst && world.get(inst.id);
  if (!build?.mesh || !W) return null;
  const list = holesOf(build), n = set.seed.n;
  const seed = list.find((h) => h.key === set.seed.key && parallel(h, n))
    || list.filter((h) => parallel(h, n)).sort((a, b) => V.len(V.sub(a.tops[sideOf(a, n)], set.seed.at)) - V.len(V.sub(b.tops[sideOf(b, n)], set.seed.at)))[0];
  if (!seed) return [];
  return members(list, seed, n, set.holes).slice(0, MAX_HOLES).map((h) => worldHole(inst, W, h, n));
}

const without = (asm, set) => ({ ...asm, instances: asm.instances.filter((i) => !set.id || i.hs !== set.id) });

/** `cutBuilds` (MW.1082, a mount's set): the copies as the assembly cuts leave them; the stack then reads their holes and may cross a hollow member. */
export function planSet(asm, builds, world, set, cutBuilds = null) {
  const holes = holesNow(asm, builds, world, set);
  if (!holes) return null;
  const v = cutView(without(asm, set), builds, world, cutBuilds);
  return holes.map((h) => ({ key: h.key, plan: F.planStack(v.asm, v.builds, world, cutBuilds ? { ...h, bridge: true } : h, set.opts) }));
}

const itemSig = (plan) => plan.items.map((i) => [i.role, i.family, i.size, i.length || '', i.thread || '', i.clearance ?? ''].join(',')).join(';');

/** Where each item of a plan goes, in assembly coordinates (as fastener-stack.placeStack puts them before its joints). */
function places(plan) {
  const { o, n } = plan.hole;
  const at = (s) => V.add(o, V.mul(n, s));
  const out = plan.items.map((i) => F.alongY(n, at(i.role === 'washer-nut' || i.role === 'nut' ? i.at - i.h : i.at)));
  const s = plan.items.findIndex((i) => i.role === 'screw'), k = plan.items.findIndex((i) => i.role === 'nut');
  if (k >= 0 && s >= 0 && plan.items[k].thread) {   // a modeled nut is turned to its place along the screw's helix
    const screw = plan.items[s];
    const pitch = makePart(screw.family, screw.size, { length: screw.family === 'asme-hex-bolt' ? screw.length / 25.4 : screw.length }).part.dims.P;
    const S = out[s], axis = V.norm(V.applyDir(S, [0, 1, 0]));
    const along = V.dot(V.sub(V.applyMat(out[k], [0, 0, 0]), V.applyMat(S, [0, -screw.length, 0])), axis);
    const turn = 360 * (along / pitch - Math.floor(along / pitch));
    const want = V.applyDir(V.rotationAbout([0, 0, 0], axis, turn), V.norm(V.applyDir(S, [1, 0, 0]))), have = V.norm(V.applyDir(out[k], [1, 0, 0]));
    const deg = Math.atan2(V.dot(V.cross(have, want), axis), V.dot(have, want)) * 180 / Math.PI;
    out[k] = V.matMul(V.rotationAbout(V.applyMat(out[k], [0, 0, 0]), axis, deg), out[k]);
  }
  return out;
}

function newItem(asm, set, key, plan, rel) {
  const ids = plan.items.map((item, k) => {
    const part = F.stackPart(item);
    const stamp = JSON.stringify(part.stdPart);
    const pid = Object.keys(asm.parts).find((x) => JSON.stringify(asm.parts[x].part.stdPart || null) === stamp && asm.parts[x].name === part.name) || null;
    const inst = A.insertPart(asm, pid ? null : part, { pid, place: V.matMul(asm.instances.find((i) => i.id === set.inst).place, rel[k]) });
    if (!pid) Object.assign(asm.parts[inst.part], { number: item.name.slice(0, 40), material: { name: 'Steel', density: 7.85 } });   // i18n-ignore: a material name stored in the file
    inst.hs = set.id;
    return inst.id;
  });
  return { key, sig: itemSig(plan), insts: ids, rel };
}

function drop(asm, item) {
  const ids = [...item.insts];
  item.insts = []; item.rel = [];
  for (const id of ids) A.removeInstance(asm, id);
}

/** Make the set's parts match the plans. → true when a part was added or removed. */
function apply(asm, world, set, plans) {
  const W = world.get(set.inst), inv = A.rigidInverse(W), off = new Set(set.off);
  const had = new Map(set.items.map((i) => [i.key, i]));
  const items = [];
  let changed = false;
  for (const { key, plan } of plans) {
    if (off.has(key) || !plan.ok) continue;
    const rel = places(plan).map((m) => V.matMul(inv, m));
    const was = had.get(key);
    had.delete(key);
    if (was && was.sig === itemSig(plan) && was.insts.length === plan.items.length) { was.rel = rel; items.push(was); continue; }
    if (was) drop(asm, was);
    items.push(newItem(asm, set, key, plan, rel));
    changed = true;
  }
  for (const gone of had.values()) { drop(asm, gone); changed = true; }
  set.items = items;
  return changed;
}

export function addHoleSet(asm, builds, world, { inst, seed, holes = 'pattern', off = [], opts = {}, name = '', cutBuilds = null }) {
  if ((asm.holeSets?.length || 0) >= MAX_HOLESETS) throw new Error(t('mw232.holes.err_too_many', { max: MAX_HOLESETS }));
  const set = { id: 'h' + asm.seq++, name: '', inst, seed, holes, off: [...off], opts: readOpts(opts), items: [] };
  const plans = planSet(asm, builds, world, set, cutBuilds);
  if (!plans?.some((p) => p.plan.ok && !set.off.includes(p.key))) throw new Error(t('mw232.holes.err_none'));
  set.name = name || t('mw232.holes.default_name', { name: asm.instances.find((i) => i.id === inst).name }).slice(0, 60);
  (asm.holeSets ||= []).push(set);
  apply(asm, world, set, plans);
  return set;
}

let serial = 0;
const buildIds = new WeakMap();
const buildId = (b) => { if (!buildIds.has(b)) buildIds.set(b, ++serial); return buildIds.get(b); };
const seen = new WeakMap();   // set → what its last plan was made from

/** What a set's plan depends on: its choices and every other part's shape and place seen from the part with the holes. */
function signature(asm, builds, world, set, cutBuilds = null) {
  const W = world.get(set.inst);
  if (!W) return null;
  const inv = A.rigidInverse(W), out = [JSON.stringify([set.opts, set.off, set.holes, set.items.map((i) => i.insts)])];
  for (const i of asm.instances) {
    if (i.hs === set.id) continue;
    const b = (cutBuilds && cutBuilds.get(i.id)) || builds.get(i.part);
    if (!b?.mesh || !world.get(i.id)) { if (asm.parts[i.part]?.part.stdPart) continue; return null; }
    out.push(i.id + ':' + buildId(b) + ':' + V.matMul(inv, world.get(i.id)).map((v) => v.toFixed(6)).join(','));
  }
  return out.join('|');
}

export function syncHoleSets(asm, builds, world, cutBuilds = null) {
  let changed = false;
  for (const set of asm.holeSets || []) {
    const cb = cutBuilds && asm.mounts?.some((m) => m.set === set.id) ? cutBuilds : null;   // MW.1082
    const sig = signature(asm, builds, world, set, cb);
    if (sig === null || seen.get(set) === sig) continue;
    if (set.repeat) {   // 0.14 MW.557
      const now = repeatHoles(asm, builds, set);
      if (!now) continue;
      if (applyRepeat(asm, world, set, now)) changed = true; else seen.set(set, sig);
      continue;
    }
    const plans = planSet(asm, builds, world, set, cb);
    if (!plans) continue;
    if (apply(asm, world, set, plans)) changed = true; else seen.set(set, sig);
  }
  return changed;
}

export function setOff(asm, id, key, off) {
  const set = (asm.holeSets || []).find((s) => s.id === id);
  if (!set) throw new Error(t('mw232.holes.err_missing'));
  set.off = off ? [...new Set([...set.off, key])] : set.off.filter((k) => k !== key);
}

export function breakHoleSet(asm, id) {
  const set = (asm.holeSets || []).find((s) => s.id === id);
  if (!set) throw new Error(t('mw232.holes.err_missing'));
  const ids = set.items.flatMap((i) => i.insts);
  forgetHoleSet(asm, set);
  return ids;
}

export function deleteHoleSet(asm, id) {
  const ids = breakHoleSet(asm, id);
  for (const x of ids) A.removeInstance(asm, x);
}

// ---------------------------------------------------------------- repeat a joined part on every matching hole (0.14 MW.557)

const bboxCentre = (build) => { const b = build?.stats?.bbox; return b ? [0, 1, 2].map((k) => (b.min[k] + b.max[k]) / 2) : null; };
const jointed = (asm, a, b) => asm.joints.some((j) => (j.a.inst === a && j.b.inst === b) || (j.a.inst === b && j.b.inst === a));
const instOf = (asm, id) => asm.instances.find((i) => i.id === id) || null;

/** The part with holes that a part is joined to: the first partner (in joint order) that has a hole. */
export function repeatHostOf(asm, builds, sourceId) {
  for (const j of asm.joints) {
    const other = j.a.inst === sourceId ? j.b.inst : j.b.inst === sourceId ? j.a.inst : null;
    const o = other && instOf(asm, other);
    if (o && holesOf(builds.get(o.part)).length) return o.id;
  }
  return null;
}

/** The hole a part sits in: of the host's holes, the one whose axis passes closest to the middle of the part's box, and the end of it
 *  the part is nearer to (n points out of that mouth's side). → { seed: { key, at, n }, by, holes: [{ key, d }] } (host coordinates). */
export function repeatSeed(asm, builds, world, sourceId, hostId) {
  const src = instOf(asm, sourceId), host = instOf(asm, hostId);
  if (!src || !host) throw new Error(t('mw9.err_source'));
  if (!jointed(asm, sourceId, hostId)) throw new Error(t('mw557.rep.err_not_joined', { name: src.name, host: host.name }));
  const build = builds.get(host.part), centre = bboxCentre(builds.get(src.part)), Ws = world.get(sourceId), Wh = world.get(hostId);
  if (!build?.mesh || !centre || !Ws || !Wh) throw new Error(t('asm.fasten.building'));
  const list = holesOf(build);
  if (!list.length) throw new Error(t('mw557.rep.err_no_holes', { name: host.name }));
  const c = V.applyMat(A.rigidInverse(Wh), V.applyMat(Ws, centre));
  const seed = list.slice().sort((a, b) => offLine(c, a.o, a.d) - offLine(c, b.o, b.d))[0];
  const n = V.len(V.sub(c, seed.tops[1])) <= V.len(V.sub(c, seed.tops[-1])) ? V.norm(seed.d) : V.mul(V.norm(seed.d), -1);
  const made = members(list, seed, n, 'pattern'), by = made.length > 1 ? 'pattern' : 'face';
  const set = { seed: { key: seed.key, at: seed.tops[sideOf(seed, n)].map(r6), n: n.map((v) => (Math.abs(v) < 1e-12 ? 0 : v)) }, holes: by };
  const holes = repeatHoles(null, builds, { ...set, inst: hostId, _build: build });
  if (!holes?.length) throw new Error(t('mw557.rep.err_one_hole', { name: host.name }));
  return { seed: set.seed, by, holes };
}

/** The other holes of a repeat set as the host is built now: [{ key, d }], d the move (host coordinates) from the seed's mouth to theirs. */
export function repeatHoles(asm, builds, set) {
  const host = set._build ? null : asm && asm.instances.find((i) => i.id === set.inst);
  const build = set._build || (host && builds.get(host.part));
  if (!build?.mesh) return null;
  const list = holesOf(build), n = set.seed.n;
  const seed = list.find((h) => h.key === set.seed.key && parallel(h, n))
    || list.filter((h) => parallel(h, n)).sort((a, b) => V.len(V.sub(a.tops[sideOf(a, n)], set.seed.at)) - V.len(V.sub(b.tops[sideOf(b, n)], set.seed.at)))[0];
  if (!seed) return [];
  const s0 = seed.tops[sideOf(seed, n)];
  return members(list, seed, n, set.holes).slice(0, MAX_HOLES).filter((h) => h !== seed).map((h) => ({ key: h.key, d: V.sub(h.tops[sideOf(h, n)], s0) }));
}

/** Make the copies match the holes now (one part per hole). → true when a part was added or removed or a copy moved relative to its hole. */
function applyRepeat(asm, world, set, now) {
  const W = world.get(set.inst), src = instOf(asm, set.repeat.source), Ws = src && world.get(src.id);
  if (!W || !Ws) return false;
  const base = V.matMul(A.rigidInverse(W), Ws), off = new Set(set.off), had = new Map(set.items.map((i) => [i.key, i]));
  const items = [];
  let changed = false;
  for (const { key, d } of now) {
    if (off.has(key)) continue;
    const rel = V.matMul(V.translation(d), base), was = had.get(key);
    had.delete(key);
    if (was && was.insts.length === 1) {
      if (!was.rel[0] || rel.some((v, k) => Math.abs(v - was.rel[0][k]) > NEAR)) changed = true;
      was.rel = [rel]; items.push(was);
      continue;
    }
    if (was) drop(asm, was);
    const copy = A.insertPart(asm, null, { pid: src.part, place: V.matMul(W, rel) });
    copy.name = (src.name.slice(0, 60) + ' #' + (items.length + 2));
    if (src.color) copy.color = src.color;
    if (src.hidden) copy.hidden = true;
    copy.hs = set.id;
    items.push({ key, sig: 'repeat', insts: [copy.id], rel: [rel] });
    changed = true;
  }
  for (const gone of had.values()) { drop(asm, gone); changed = true; }
  set.items = items;
  return changed;
}

export function addRepeat(asm, builds, world, { source, host = null, name = '' }) {
  const src = instOf(asm, source);
  if (!src) throw new Error(t('mw9.err_source'));
  if (src.pat || src.mir || src.hs) throw new Error(t('mw557.rep.err_source_derived', { name: src.name }));
  if (src.sub) throw new Error(t('mw557.rep.err_source_sub', { name: src.name }));
  if ((asm.holeSets || []).some((s) => s.repeat?.source === source)) throw new Error(t('mw557.rep.err_source_has', { name: src.name }));
  if ((asm.holeSets?.length || 0) >= MAX_HOLESETS) throw new Error(t('mw232.holes.err_too_many', { max: MAX_HOLESETS }));
  const hostId = host || repeatHostOf(asm, builds, source);
  if (!hostId) throw new Error(t('mw557.rep.err_no_host', { name: src.name }));
  const found = repeatSeed(asm, builds, world, source, hostId);
  const set = { id: 'h' + asm.seq++, name: '', inst: hostId, seed: found.seed, holes: found.by, off: [], opts: readOpts({}), items: [], repeat: { source } };
  set.name = (name || t('mw557.rep.default_name', { name: src.name })).slice(0, 60);
  (asm.holeSets ||= []).push(set);
  applyRepeat(asm, world, set, found.holes);
  return set;
}

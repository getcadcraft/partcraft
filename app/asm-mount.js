/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-mount.js — MW.1082: Mount on this part. A placed part sits on a frame member; one step cuts a round hole in the member under each
 * hole of the part and (through holes) fastens each with a screw, washers and a nut. DOM-free; Node-tested in test-asm-mount.mjs.
 * The record is described in asm-mount-read.js. The cuts are assembly cuts (asm-cuts.js) that stand on a fixed plane of the MOUNTED
 * part, pointing away from the member, and are taken out of the member only: they follow the mounted part wherever it goes. The screws
 * are a hole set (asm-holeset.js) over the same holes.
 *
 *   mountTarget(asm, builds, world, instId) → { inst, face: { n (part coords), d }, nW (world, out of the part into the member), area } | { error: key, vars }
 *   wallUnder(asm, builds, world, hole, target) → mm: the first run of the member's material along the hole line (hole: { o, n } in the
 *       assembly, o on the contact face, n into the member), or null when the line misses it
 *   mountHoles(asm, builds, world, instId, target) → { holes: [{ key, mouth (part coords), o, n, d, wall }], skipped, total }
 *   addMount(asm, builds, world, { inst, depth, d, screws, opts, cutRun }) → { mount, cuts, set, holes, skipped, screws, note }
 *   removeMount(asm, id) → true
 *   mountProblems(asm, builds, world) → [{ mount, code: 'off' }]   a mount whose part no longer rests on its member
 */
import * as V from './vec.js';
import { t } from './i18n.js';
import * as A from './assembly.js';
import { flatFaces } from './asm-place.js';
import { holesOf, matching, addHoleSet, deleteHoleSet } from './asm-holeset.js';
import { MAX_CUTS } from './asm-cuts-read.js';
import { cutFrame } from './asm-cuts.js';
import { MAX_MOUNTS, mountOf, dropCutFromMounts } from './asm-mount-read.js';

export { mountOf };
const TOUCH = 0.05;   // mm: faces this near are against each other
const EXTRA = 0.5;    // mm: a one-wall hole is cut this much deeper than the wall
const r9 = (v) => (Math.abs(v) < 1e-12 ? 0 : +v.toFixed(9));
const offLine = (p, o, d) => { const w = V.sub(p, o); return V.len(V.sub(w, V.mul(d, V.dot(w, d)))); };
const instOf = (asm, id) => asm.instances.find((i) => i.id === id) || null;

/** A flat face in assembly coordinates: its normal, offset, and its corner box on the face's own two axes. */
function worldFace(build, W, f) {
  const n = V.norm(V.applyDir(W, f.n)), p = V.applyMat(W, V.mul(f.n, f.d));
  const x = V.norm(Math.abs(n[0]) < 0.9 ? V.cross(n, [1, 0, 0]) : V.cross(n, [0, 1, 0])), y = V.cross(n, x);
  return { n, d: V.dot(n, p), x, y, f };
}
function boxOn(build, W, wf, ax) {
  const P = build.mesh.positions, I = build.mesh.indices, lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
  for (const tri of wf.f.tris) for (let k = 0; k < 3; k++) {
    const i = I[tri * 3 + k], w = V.applyMat(W, [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]);
    const u = [V.dot(w, ax.x), V.dot(w, ax.y)];
    for (let c = 0; c < 2; c++) { lo[c] = Math.min(lo[c], u[c]); hi[c] = Math.max(hi[c], u[c]); }
  }
  return { lo, hi };
}

/** The copy this part sits on: the one with a flat face against one of this part's flat faces (largest shared area), or { error }. */
export function mountTarget(asm, builds, world, instId) {
  const inst = instOf(asm, instId), build = inst && builds.get(inst.part), W = inst && world.get(inst.id);
  if (!build?.mesh || !W) return { error: 'mw1082.err_building', vars: {} };
  const mine = flatFaces(build).map((f) => worldFace(build, W, f));
  let best = null;
  for (const other of asm.instances) {
    if (other.id === inst.id || other.hs || other.hidden) continue;   // fasteners of a hole set are never the member
    const ob = builds.get(other.part), OW = world.get(other.id);
    if (!ob?.mesh?.indices?.length || !OW) continue;
    const theirs = flatFaces(ob);
    for (const a of mine) {
      const ba = boxOn(build, W, a, a);
      for (const g of theirs) {
        const b = worldFace(ob, OW, g);
        if (V.dot(a.n, b.n) > -1 + 1e-6) continue;
        if (Math.abs(V.dot(a.n, V.applyMat(OW, V.mul(g.n, g.d))) - a.d) > TOUCH) continue;
        const bb = boxOn(ob, OW, b, a);
        const area = Math.max(0, Math.min(ba.hi[0], bb.hi[0]) - Math.max(ba.lo[0], bb.lo[0])) * Math.max(0, Math.min(ba.hi[1], bb.hi[1]) - Math.max(ba.lo[1], bb.lo[1]));
        if (area > 1e-6 && (!best || area > best.area)) best = { inst: other.id, face: { n: a.f.n, d: a.f.d }, nW: a.n, area };
      }
    }
  }
  return best || { error: 'mw1082.err_touch', vars: { name: inst.name } };
}

/** The solid runs of a placed mesh along a line (o, dir): [[enter, exit]] as distances from o, in 64-bit arithmetic. */
function runsAlong(build, W, o, dir) {
  const P = build.mesh.positions, I = build.mesh.indices, hits = [];
  const pt = (i) => V.applyMat(W, [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]);
  for (let t0 = 0; t0 < I.length; t0 += 3) {
    const a = pt(I[t0]), b = pt(I[t0 + 1]), c = pt(I[t0 + 2]);
    const e1 = V.sub(b, a), e2 = V.sub(c, a), h = V.cross(dir, e2), det = V.dot(e1, h);
    if (Math.abs(det) < 1e-14) continue;
    const f = 1 / det, s = V.sub(o, a), u = f * V.dot(s, h);
    if (u < -1e-9 || u > 1 + 1e-9) continue;
    const q = V.cross(s, e1), v = f * V.dot(dir, q);
    if (v < -1e-9 || u + v > 1 + 1e-9) continue;
    hits.push({ s: f * V.dot(e2, q), enter: det > 0 });   // det = −dir · (e1 × e2): the normal faces against the ray, which goes in
  }
  hits.sort((p, q) => p.s - q.s);
  const out = [];
  let depth = 0, at = 0, last = null;
  for (const h of hits) {
    if (last && last.enter === h.enter && Math.abs(last.s - h.s) < 1e-6) continue;   // a shared edge, hit twice
    last = h;
    if (h.enter) { if (depth === 0) at = h.s; depth++; } else if (depth > 0) { depth--; if (depth === 0) out.push([at, h.s]); }
  }
  return out;
}

/** The thickness of the member's first run of material under a hole of the mounted part. */
export function wallUnder(asm, builds, world, hole, target) {
  const inst = instOf(asm, target.inst ?? target), build = inst && builds.get(inst.part), W = inst && world.get(inst.id);
  if (!build?.mesh?.indices?.length || !W) return null;
  const back = 1, dir = V.norm(hole.n);   // start 1 mm out of the contact face so a face lying on it is crossed, not touched
  const runs = runsAlong(build, W, V.sub(hole.o, V.mul(dir, back)), dir).filter(([a, b]) => b > back - TOUCH && a < back + 1);
  return runs.length ? r9(runs[0][1] - Math.max(runs[0][0], back)) : null;
}

/** The holes of the mounted part that open on the contact face and meet the member, and how many already have a hole under them. */
export function mountHoles(asm, builds, world, instId, target) {
  const inst = instOf(asm, instId), build = builds.get(inst.part), W = world.get(inst.id), tgt = instOf(asm, target.inst);
  const TW = world.get(tgt.id), inv = A.rigidInverse(TW), tHoles = holesOf(builds.get(tgt.part));
  const nL = target.face.n, list = [];
  let skipped = 0, total = 0;
  for (const h of holesOf(build)) {
    if (Math.abs(V.dot(h.d, nL)) < 1 - 1e-6) continue;
    const mouth = [h.tops[1], h.tops[-1]].find((m) => Math.abs(V.dot(m, nL) - target.face.d) < TOUCH);
    if (!mouth) continue;
    const o = V.applyMat(W, mouth), hole = { o, n: target.nW };
    const wall = wallUnder(asm, builds, world, hole, target);
    if (wall === null) continue;
    total++;
    const p = V.applyMat(inv, o), dl = V.norm(V.applyDir(inv, target.nW));
    const had = tHoles.some((q) => Math.abs(V.dot(q.d, dl)) > 1 - 1e-6 && offLine(p, q.o, q.d) < TOUCH);
    const cut = (asm.cuts || []).some((c) => {   // a cut already stands there (an earlier mount, or by hand)
      if (!c.parts.includes(tgt.id) || c.shape !== 'round') return false;
      try { const F = cutFrame(asm, builds, world, c); return offLine(o, [F[12], F[13], F[14]], V.norm([F[8], F[9], F[10]])) < TOUCH && Math.abs(V.dot(V.norm([F[8], F[9], F[10]]), target.nW)) > 1 - 1e-6; } catch { return false; }
    });
    if (had || cut) { skipped++; continue; }
    list.push({ key: h.key, mouth, o, n: target.nW, d: 2 * h.radii[0], wall });
  }
  return { holes: list, skipped, total };
}

const depthOf = (depth, wall) => (depth === 'through' ? null : r9(wall + EXTRA));

/**
 * One mount: a round cut per hole, taken out of the member only, and for 'through' with screws on, one hole set over those holes.
 * `cutRun` is asm-cuts.js createCutter(M) (the screws are planned through the member as it is cut). Throws Error (worded) when nothing
 * can be done; the assembly is then unchanged.
 */
export function addMount(asm, builds, world, { inst: instId, depth = 'through', d = null, screws = true, opts = {}, cutRun = null }) {
  const inst = instOf(asm, instId);
  if (!inst) throw new Error(t('mw9.err_source'));
  if (mountOf(asm, instId)) throw new Error(t('mw1082.err_has', { name: inst.name }));
  if ((asm.mounts?.length || 0) >= MAX_MOUNTS) throw new Error(t('mw1082.err_many', { max: MAX_MOUNTS }));
  const target = mountTarget(asm, builds, world, instId);
  if (target.error) throw new Error(t(target.error, target.vars));
  const tgt = instOf(asm, target.inst), found = mountHoles(asm, builds, world, instId, target);
  if (!found.holes.length) throw new Error(t(found.skipped ? 'mw1082.err_done' : 'mw1082.err_no_holes', { name: inst.name, target: tgt.name }));
  if ((asm.cuts?.length || 0) + found.holes.length > MAX_CUTS) throw new Error(t('mw782.err_many', { n: MAX_CUTS }));
  if (d !== null && !(d > 0 && d <= 1000)) throw new Error(t('mw1082.err_d'));
  const seq0 = asm.seq, cuts0 = asm.cuts ? [...asm.cuts] : null;
  const nOut = V.mul(target.face.n, -1).map(r9);   // out of the member, away from it: the tool then digs into the member
  const cuts = found.holes.map((h, k) => ({
    id: 'c' + asm.seq++, name: (inst.name.slice(0, 50) + ' ' + t('mw1082.cut_name', { n: k + 1 })).slice(0, 80),
    face: { inst: inst.id, plane: { kind: 'fixed', o: h.mouth.map(r9), n: nOut } }, at: h.mouth.map(r9),
    shape: 'round', d: d ?? h.d, depth: depthOf(depth, h.wall), parts: [tgt.id],
  }));
  const mount = { id: 'm' + asm.seq++, inst: inst.id, onto: tgt.id, cuts: cuts.map((c) => c.id), set: null, depth };
  (asm.cuts ||= []).push(...cuts);
  (asm.mounts ||= []).push(mount);
  const out = { mount, cuts, set: null, holes: found.holes.length, skipped: found.skipped, screws: 0, note: null };
  try {
    if (depth !== 'through') out.note = 'one_wall';
    else if (!screws) out.note = 'no_screws';
    else {
      const run = cutRun?.(asm, builds, world);
      if (!run?.builds?.size) throw new Error(t('mw1082.err_nocut'));
      const head = V.mul(target.nW, -1), first = found.holes[0];
      const m = matching(builds.get(inst.part), inst, world, { o: first.o, n: head });
      if (!m) throw new Error(t('mw1082.err_no_holes', { name: inst.name, target: tgt.name }));
      const mine = new Set(found.holes.map((h) => h.key)), off = m.holes.map((h) => h.key).filter((k) => !mine.has(k));
      const set = addHoleSet(asm, builds, world, { inst: inst.id, seed: m.seed, holes: m.by, off, opts, name: t('mw1082.set_name', { name: inst.name }).slice(0, 60), cutBuilds: run.builds });
      mount.set = set.id; out.set = set;
      out.screws = set.items.length;
    }
  } catch (e) {
    if (e.message === t('mw232.holes.err_none')) out.note = 'none_planned';
    else { asm.seq = seq0; if (cuts0) asm.cuts = cuts0; else delete asm.cuts; asm.mounts = asm.mounts.filter((x) => x !== mount); if (!asm.mounts.length) delete asm.mounts; throw e; }
  }
  return out;
}

/** The mount goes: its cuts, its screws. The mounted part stays where it is. */
export function removeMount(asm, id) {
  const m = (asm.mounts || []).find((x) => x.id === id);
  if (!m) return false;
  if (m.set && (asm.holeSets || []).some((s) => s.id === m.set)) deleteHoleSet(asm, m.set);
  asm.mounts = asm.mounts.filter((x) => x !== m);
  if (!asm.mounts.length) delete asm.mounts;
  if (asm.cuts) { asm.cuts = asm.cuts.filter((c) => !m.cuts.includes(c.id)); if (!asm.cuts.length) delete asm.cuts; }
  return true;
}

/** A mount whose part has been moved off its member: its holes cannot be read as under the part. */
export function mountProblems(asm, builds, world) {
  const out = [];
  for (const m of asm.mounts || []) {
    let on = null;
    try { on = mountTarget(asm, builds, world, m.inst); } catch { on = { error: 'x' }; }
    if (on.error || on.inst !== m.onto) out.push({ mount: m.id, inst: m.inst, onto: m.onto, code: 'off' });
  }
  return out;
}

export { dropCutFromMounts };

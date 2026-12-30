/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mate-rules.js — parts that remember how they mate and snap there (0.12 ORS4.16). DOM-free. The rule is written on the part
 * (part.mate, mate-read.js), so it goes with the part's file into any assembly.
 *
 *   ruleFromJoint(asm, builds, world, joint, side)  the rule the part at end `side` ('a'|'b') of an existing joint would follow:
 *                                                   its own face and centre, and the hole or shaft the other end sits on
 *   targetsFor(asm, builds, world, instId)          every place in the assembly the part's rule fits: [{ inst, name, point, n
 *                                                   (world), diameter, tapped, taken }]
 *   nearest(targets, point, { inst, within })       the nearest free one (to a world point), or null
 *   snapTo(asm, builds, world, instId, target)      adds the joint (target end first) and puts the part there; → the joint
 *
 * A place is a round hole (or shaft) of an accepted diameter with a flat face around its opening (for a shaft: the shoulder it
 * stands on). A shaft with no shoulder is not a place.
 */
import * as V from './vec.js';
import * as A from './assembly.js';
import { roundsOf, worldRound, threadsOnLine, seatedOn, faceEnd, CONTACT } from './fastener-stack.js';
import { SAME } from './mate-defaults.js';
import { originPoint } from './asm-origin.js';   // MW.1274
import { t } from './i18n.js';

const partOf = (asm, instId) => asm.parts[asm.instances.find((i) => i.id === instId)?.part]?.part;

/** Where a part's own mate frame is in the world: { point, n (the seat face's outward normal) }, or null. */
export function ownSeat(asm, builds, world, instId) {
  const inst = asm.instances.find((i) => i.id === instId);
  const part = inst && asm.parts[inst.part].part, rule = part?.mate, build = inst && builds.get(inst.part);
  if (!rule || !build || !world.get(instId)) return null;
  let F;
  try { F = A.mateFrame({ inst: instId, plane: rule.face, ...(rule.axis ? { axis: rule.axis } : {}), ...(rule.at ? { at: rule.at } : {}) }, build, part); } catch { return null; }
  const W = world.get(instId);
  return { point: V.applyMat(W, [F[12], F[13], F[14]]), n: V.norm(V.applyDir(W, [F[8], F[9], F[10]])) };
}

export function targetsFor(asm, builds, world, instId) {
  const rule = partOf(asm, instId)?.mate;
  if (!rule) return [];
  const mine = asm.instances.find((i) => i.id === instId);
  // the mate frames already used by a joint (or a part snapped there): such a place is taken
  const used = [];
  for (const j of asm.joints) for (const e of [j.a, j.b]) {
    const i = asm.instances.find((x) => x.id === e.inst);
    try { const F = A.mateFrame(e, builds.get(i.part), asm.parts[i.part].part); const W = world.get(i.id); used.push({ inst: e.inst, p: V.applyMat(W, [F[12], F[13], F[14]]), n: V.norm(V.applyDir(W, [F[8], F[9], F[10]])) }); } catch { /* a broken joint takes no place */ }
  }
  const out = [];
  for (const inst of asm.instances) {
    if (inst.id === instId || inst.part === mine.part) continue;
    const build = builds.get(inst.part), W = world.get(inst.id);
    if (!build?.mesh || !W) continue;
    for (const q of roundsOf(build)) {
      if (q.inner !== (rule.into === 'hole')) continue;
      const w = worldRound(q, W);
      for (const k of [0, 1]) {
        const P = w.ends[k];
        // the way the seat face looks: out of a hole's opening; from a shaft's shoulder toward its free end
        const out1 = k === 1 ? w.d : V.mul(w.d, -1);
        const n = rule.into === 'hole' ? out1 : V.mul(out1, -1);
        const th = rule.into === 'hole' ? threadsOnLine(build, W, P, n).find((z) => z.top <= CONTACT * 5 && z.top >= -(q.t1 - q.t0) - CONTACT * 5) : null;
        const D = th ? th.d : 2 * q.r;
        const fits = th ? rule.thread !== undefined && Math.abs(rule.thread - th.d) < 0.01 : D >= rule.dmin - 1e-6 && D <= rule.dmax + 1e-6;
        if (!fits) continue;
        // a flat face around it at this end: just outside the circle, material begins (or ends) exactly here
        const rho = q.r + Math.min(0.4, 0.08 * q.r);
        if (!seatedOn(build, W, P, n, rho).some((s) => Math.abs(s.top) < CONTACT * 5 && s.rays >= 3)) continue;
        if (out.some((o) => o.inst === inst.id && V.len(V.sub(o.point, P)) < 1e-3 && V.dot(o.n, n) > 0.999)) continue;
        const taken = used.some((u) => u.inst === inst.id && V.len(V.sub(u.p, P)) < 1e-2 && V.dot(u.n, n) > 0.999);
        out.push({ inst: inst.id, name: inst.name, point: P, n, diameter: +D.toFixed(4), tapped: !!th, taken });
      }
    }
  }
  return out;
}

export function nearest(targets, point, { inst = null, within = Infinity } = {}) {
  let best = null, d = within;
  for (const q of targets) {
    if (q.taken || (inst && q.inst !== inst)) continue;
    const x = V.len(V.sub(q.point, point));
    if (x <= d) { best = q; d = x; }
  }
  return best;
}

/** How near a drop by hand has to be (mm): the moving part's own size, never under 15 mm. */
export function snapReach(build) {
  const b = build?.stats?.bbox;
  return Math.max(15, b ? V.len(V.sub(b.max, b.min)) : 15);
}

export function snapTo(asm, builds, world, instId, target) {
  const inst = asm.instances.find((i) => i.id === instId);
  const rule = asm.parts[inst.part].part.mate;
  if (!rule) throw new Error(t('asm.mate.err.no_rule'));
  if (inst.sub) throw new Error(t('asm.mate.err.in_sub'));
  if (!A.freeIds(asm).has(instId)) throw new Error(t('asm.mate.err.joined', { name: inst.name }));
  if (asm.joints.some((j) => j.a.inst === instId || j.b.inst === instId)) throw new Error(t('asm.mate.err.joined', { name: inst.name }));
  const a = faceEnd(asm, builds, world, target.inst, target.point, target.n);
  const b = { inst: instId, plane: JSON.parse(JSON.stringify(rule.face)), ...(rule.axis ? { axis: { ...rule.axis } } : {}), ...(rule.at ? { at: [...rule.at] } : {}) };
  const j = A.addJoint(asm, rule.joint, a, b, { angle: rule.angle, offset: rule.offset, ox: rule.ox, oy: rule.oy });
  // the part is put where the joint puts it, so it stays there when nothing ties the target to the grounded part
  const FA = A.mateFrame(a, builds.get(asm.instances.find((i) => i.id === a.inst).part), partOf(asm, a.inst));
  const FB = A.mateFrame(b, builds.get(inst.part), asm.parts[inst.part].part);
  const FLIP = [1, 0, 0, 0, 0, -1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1];
  inst.place = V.matMul(world.get(a.inst), V.matMul(FA, V.matMul(A.jointMotion(j), V.matMul(FLIP, A.rigidInverse(FB))))).map((v) => (Math.abs(v) < 1e-12 ? 0 : v));
  return j;
}

/** The rule an existing joint shows for the part at its end `side`, or throws Error (in words). */
export function ruleFromJoint(asm, builds, world, joint, side) {
  if (!['rigid', 'revolute', 'cylindrical'].includes(joint.type)) throw new Error(t('asm.mate.err.type'));
  const mineEnd = joint[side], otherEnd = joint[side === 'a' ? 'b' : 'a'];
  const frame = (e) => {
    const i = asm.instances.find((x) => x.id === e.inst);
    const F = A.mateFrame(e, builds.get(i.part), asm.parts[i.part].part), W = world.get(i.id);
    return { i, b: builds.get(i.part), W, p: V.applyMat(W, [F[12], F[13], F[14]]), n: V.norm(V.applyDir(W, [F[8], F[9], F[10]])) };
  };
  const o = frame(otherEnd);
  // the round on the other part that the joint's centre line runs along and that begins or ends on the joint's face
  const found = roundsOf(o.b).map((q) => ({ q, w: worldRound(q, o.W) })).filter(({ w }) => {
    if (Math.abs(V.dot(w.d, o.n)) < 1 - 1e-6) return false;
    const v = V.sub(o.p, w.ends[0]);
    return V.len(V.sub(v, V.mul(w.d, V.dot(v, w.d)))) < 0.05 && w.ends.some((e) => Math.abs(V.dot(V.sub(e, o.p), o.n)) < CONTACT * 5);
  }).sort((a, b) => a.q.r - b.q.r)[0];
  if (!found) throw new Error(t('asm.mate.err.no_round', { name: o.i.name }));
  const into = found.q.inner ? 'hole' : 'shaft';
  const th = found.q.inner ? threadsOnLine(o.b, o.W, o.p, o.n)[0] : null;
  const D = th ? th.d : 2 * found.q.r;
  const rule = { into, face: JSON.parse(JSON.stringify(mineEnd.plane)), dmin: +Math.max(0.001, D - SAME).toFixed(4), dmax: +(D + SAME).toFixed(4), joint: joint.type, angle: joint.angle || 0, offset: joint.offset || 0 };
  if (joint.ox) rule.ox = joint.ox;   // 0.15 MW.743
  if (joint.oy) rule.oy = joint.oy;
  if (mineEnd.axis) rule.axis = { ...mineEnd.axis }; else if (mineEnd.at) rule.at = [...mineEnd.at];
  else if (mineEnd.origin) { const p = originPoint(builds.get(asm.instances.find((x) => x.id === mineEnd.inst).part), mineEnd.origin); if (p) rule.at = p.map((v) => +v.toFixed(9)); }   // MW.1274: remembered as a point of the face
  if (th) rule.thread = th.d;
  return rule;
}

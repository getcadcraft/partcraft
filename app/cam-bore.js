/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-bore.js — MW.1752: Bore milling (a round hole milled to size by a helix) and Thread milling (in holes and on round bosses).
 * DOM-free; the moves are written into the Path cam-paths.js gives each operation. Imports leaf modules only.
 *
 *   bore        one or more helices from above the hole down to its bottom, outward by the radial stepover, then a finish pass
 *               (and a spring pass) as a full circle at full depth. Lead in and out by a half circle from the hole's middle.
 *   threadmill  a helix whose pitch is the thread's: a single-point cutter makes length / pitch turns, a multi-row cutter one
 *               turn per station. Inside a hole the tool's edge reaches the major diameter, on a boss the minor diameter.
 *               Left out of the stock picture (the simulation is a height map and cannot hold an undercut).
 */
import { t } from './i18n.js';
import { helix, feedAtCentre, onCircle } from './cam-helix.js';
import { orderHoles, travelOf, inDiameterRange } from './cam-holes.js';
import * as O from './cam-offset.js';
import { holeThread } from './design-features.js';

const fmt = (v) => String(+Number(v).toFixed(3));

/** The minor diameter of a 60° thread of major diameter d and pitch p, inside a hole or on a boss (ISO basic and root forms). */
export const minorDiameter = (d, p, inside) => d - (inside ? 1.082532 : 1.226869) * p;

/**
 * The part's own thread on a round face: a tapped hole or a Thread feature whose axis is the face's. `made` = regen.threads
 * (feature id → {list: [{o, d, depth, …}]}), `features` the part's features, `toM` world → machine coordinates.
 * → {diameter, pitch, length, hand} or null. A tapped hole's size is its Hole feature's (always a right-hand thread).
 */
export function threadForRound(info, made, features, toM) {
  for (const [id, entry] of made || []) {
    const f = (features || []).find((x) => x.id === id);
    for (const th of entry.list || []) {
      const a = toM(th.o), b = toM([0, 1, 2].map((k) => th.o[k] + th.d[k] * th.depth));
      if (Math.hypot(a[0] - info.c[0], a[1] - info.c[1]) > 0.02 || Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.02) continue;
      if (Math.min(a[2], b[2]) > info.top - 1e-3 || Math.max(a[2], b[2]) < info.bottom + 1e-3) continue;
      if (th.major !== undefined) {
        if (!!th.external === !!info.hole) continue;
        return { diameter: th.major, pitch: th.pitch, length: +Math.min(th.depth, info.top - info.bottom).toFixed(4), hand: th.hand === 'left' ? 'left' : 'right' };
      }
      const size = info.hole && f && f.size ? holeThread(f.size) : null;
      if (size) return { diameter: size[0], pitch: size[1], length: +Math.min(th.depth, info.top - info.bottom).toFixed(4), hand: 'right' };
    }
  }
  return null;
}

/** The round faces an operation was given → [{c, r, d, top, bottom, hole, through}]; holes only unless bosses are taken. */
function pickedRounds(op, model, bosses) {
  return op.geo.faces.map((ref) => {
    const i = model.faceIndex(ref);
    if (i < 0) throw new Error(t('mfg.drill.gone', { name: ref.name }));
    const h = model.cylinderInfo(i);
    if (!h || !h.full || (!bosses && !h.hole)) throw new Error(t(bosses ? 'mfg.thread.pick_round' : 'mfg.drill.pick_holes'));
    return { ...h, d: 2 * h.r };
  });
}

function levelsOf(op, ctx, h) {
  const p = op.params, st = ctx.model.stock.max[2];
  const clearance = st + p.clearance;
  const top = p.top ?? h.top;
  const bottom = p.bottom ?? h.bottom + p.bottomOff;
  const lift = (z) => (ctx.clampZ === undefined ? z : Math.max(z, ctx.clampZ));   // 0.16 MW.1753: above the fixtures
  return { clearance: lift(clearance), retract: lift(Math.min(clearance, st + p.retract)), top, bottom, feed: Math.max(top, h.top) + p.feedHeight };
}

/** A half circle between the middle of the hole and the wall point at angle a, turning the same way as the circle it joins. */
function leadHalf(P, c, rho, a, z, ccw, f, out) {
  const mid = onCircle(c, rho / 2, a), dir = ccw ? 1 : -1;
  P.prim(O.arc(mid, rho / 2, out ? a : a + Math.PI, dir * Math.PI), z, z, f);
}

/** The centre-path radii of a bore, inside out. Exported for the tests. */
export function boreRadii(finalRho, cutterR, step) {
  const first = Math.min(finalRho, 0.9 * cutterR);   // under the cutter's radius: no core is left standing in the middle
  const n = Math.ceil((finalRho - first) / step - 1e-9);
  return Array.from({ length: n + 1 }, (_, i) => (i === n ? finalRho : first + ((finalRho - first) * i) / n));
}

function opBore(op, ctx, P) {
  const { model, tool, sp } = ctx;
  const p = op.params;
  if (tool.kind !== 'flat' && tool.kind !== 'bull') throw new Error(t('mfg.bore.tool'));
  let list = pickedRounds(op, model, false);
  const lo = p.diaMin || 0, hi = p.diaMax || 0;
  if (!list.length && (lo > 0 || hi > 0)) {
    if (hi > 0 && lo > hi) throw new Error(t('mfg.drill.range_order'));
    list = model.holes().filter((x) => inDiameterRange(x.d, lo, hi));
    if (!list.length) throw new Error(t('mfg.drill.range_none'));
  }
  if (!list.length) throw new Error(t('mfg.bore.pick'));
  for (const h of list) {
    const target = p.diameter > 0 ? p.diameter : h.d;
    if (tool.d >= Math.min(h.d, target) - 1e-6) throw new Error(t('mfg.bore.too_wide', { d: fmt(tool.d), hole: fmt(Math.min(h.d, target)) }));
    if (target < h.d - 1e-3) throw new Error(t('mfg.bore.smaller', { target: fmt(target), hole: fmt(h.d) }));
  }
  const order = orderHoles(list, 'near', [model.stock.min[0], model.stock.min[1]]);
  ctx.info.travel = travelOf(order);
  const R = tool.d / 2, ccw = !!p.climb;
  const diameters = new Set();
  let deepest = 0;
  for (const h of order) {
    const target = p.diameter > 0 ? p.diameter : h.d;
    diameters.add(fmt(target));
    const full = target / 2 - R;
    const finish = p.finishAllow < full ? p.finishAllow : 0;
    const L = levelsOf(op, ctx, h);
    const zEnd = L.bottom - (h.through ? p.breakthrough : 0);
    if (!(L.feed > zEnd + 1e-6)) throw new Error(t('mfg.bore.no_depth'));
    deepest = Math.max(deepest, L.top - zEnd);
    const c = h.c;
    const radii = boreRadii(full - finish, R, p.stepover * tool.d);
    P.rapid(c[0], c[1], P.pos ? Math.max(P.pos[2], L.clearance) : L.clearance);
    P.rapidZ(L.retract);
    for (let k = 0; k < radii.length; k++) {
      const rho = radii[k], f = feedAtCentre(sp.feed, rho, R);
      if (k) { P.rapidZ(L.retract); P.rapid(c[0], c[1], L.retract); }
      P.feedZ(L.feed, sp.plunge);
      leadHalf(P, c, rho, 0, L.feed, ccw, f, false);
      let a = helix(P, { c, r: rho, z0: L.feed, z1: zEnd, turns: (L.feed - zEnd) / p.pitch, ccw, f });
      // the last turn slopes: one flat circle takes what it left (a through hole that goes far enough past needs none)
      if (!h.through || p.breakthrough < p.pitch) a = helix(P, { c, r: rho, z0: zEnd, z1: zEnd, ccw, f, a0: a });
      leadHalf(P, c, rho, a, zEnd, ccw, f, true);
    }
    if (finish > 0 || p.springPass) {
      const f = feedAtCentre(sp.feed, full, R);
      for (let k = 0; k < (finish > 0 && p.springPass ? 2 : 1); k++) {
        leadHalf(P, c, full, 0, zEnd, ccw, f, false);
        helix(P, { c, r: full, z0: zEnd, z1: zEnd, ccw, f });
        leadHalf(P, c, full, 0, zEnd, ccw, f, true);
      }
    }
    P.rapidZ(L.clearance);
  }
  ctx.info.holes = order.length;
  ctx.info.boreDia = [...diameters];
  if (deepest > tool.fluteLen + 1e-6) ctx.warn(t('mfg.drill.deep', { depth: fmt(deepest), flute: fmt(tool.fluteLen) }));
}

function opThreadMill(op, ctx, P) {
  const { model, tool, sp } = ctx;
  const p = op.params;
  if (tool.kind !== 'threadmill') throw new Error(t('mfg.thread.tool'));
  const list = pickedRounds(op, model, true);
  if (!list.length) throw new Error(t('mfg.thread.pick'));
  const major = p.diameter, pitch = p.pitch;
  if (!(major > 0) || !(pitch > 0)) throw new Error(t('mfg.thread.size_needed'));
  const R = tool.d / 2;
  const own = tool.pitch > 0 ? tool.pitch : 0, rows = own ? tool.rows || 1 : 1;
  if (own && Math.abs(own - pitch) > 1e-6) throw new Error(t('mfg.thread.pitch_tool', { tool: fmt(own), thread: fmt(pitch) }));
  const right = p.hand !== 'left';
  const paths = new Set();
  const order = orderHoles(list, 'near', [model.stock.min[0], model.stock.min[1]]);
  let deepest = 0, turnsAll = 0;
  for (const h of order) {
    const inside = h.hole;
    const minor = minorDiameter(major, pitch, inside);
    if (!(minor > 0)) throw new Error(t('mfg.thread.pitch_big', { pitch: fmt(pitch), d: fmt(major) }));
    if (inside) {
      if (h.d >= major - 1e-6) throw new Error(t('mfg.thread.hole_big', { hole: fmt(h.d), d: fmt(major) }));
      const fits = Math.min(h.d, minor);
      if (tool.d >= fits - 1e-6) throw new Error(t('mfg.thread.no_fit', { d: fmt(tool.d), minor: fmt(fits) }));
      if (h.d < minor - 0.25 * pitch) ctx.warn(t('mfg.thread.hole_small', { hole: fmt(h.d), minor: fmt(minor) }));
    } else {
      if (h.d <= minor + 1e-6) throw new Error(t('mfg.thread.boss_small', { boss: fmt(h.d), minor: fmt(minor) }));
      if (h.d > major + 0.25 * pitch) ctx.warn(t('mfg.thread.boss_big', { boss: fmt(h.d), d: fmt(major) }));
    }
    const L = levelsOf(op, ctx, h);
    let len = p.length > 0 ? p.length : L.top - L.bottom;
    if (!(len > 1e-6)) throw new Error(t('mfg.bore.no_depth'));
    if (len > L.top - h.bottom + 1e-6 && !h.through) { len = L.top - h.bottom; ctx.warn(t('mfg.thread.short', { length: fmt(len) })); }
    deepest = Math.max(deepest, len);
    // the orbit: climb milling turns counter-clockwise inside and clockwise outside; the hand then says which way Z goes
    const ccw = inside ? !!p.climb : !p.climb, s = ccw ? 1 : -1;
    const up = ccw === right;
    const target = inside ? major / 2 - R : minor / 2 + R;
    paths.add(fmt(inside ? major : minor));
    const face = h.r, depth = inside ? major / 2 - face : face - minor / 2;
    const radii = [];
    for (let k = 1; k <= p.passes; k++) radii.push(target + (inside ? -1 : 1) * depth * (1 - Math.sqrt(k / p.passes)));
    if (p.springPass) radii.push(target);
    // where each helix starts and how far it goes: a single point the whole length, a comb one turn at each station
    const runs = [];
    if (rows > 1) {
      let pitches = Math.ceil(len / pitch - 1e-9);
      if (!h.through && L.top - pitches * pitch < h.bottom - 1e-6) { pitches = Math.floor((L.top - h.bottom) / pitch + 1e-9); ctx.warn(t('mfg.thread.short', { length: fmt(pitches * pitch) })); }
      if (pitches < 1) throw new Error(t('mfg.bore.no_depth'));
      const stations = Math.ceil(pitches / rows);
      for (let k = 0; k < stations; k++) {
        const base = L.top - Math.min((k + 1) * rows, pitches) * pitch;
        runs.push({ z0: up ? base : base + pitch, turns: 1 });
      }
    } else runs.push({ z0: up ? L.top - len : L.top, turns: len / pitch });
    const c = h.c, dz = up ? 1 : -1;
    const lead = dz * pitch / 4;   // Z goes on climbing through the lead arcs, so the tool meets the thread on its helix
    const a = Math.max(2, R, face - target + R + 1);
    let first = true;
    for (const run of runs) {
      for (const rho of radii) {
        const f = feedAtCentre(sp.feed, rho, R, inside);
        const zEnd = run.z0 + dz * pitch * run.turns;
        turnsAll += run.turns;
        if (inside) {
          if (first) { P.rapid(c[0], c[1], P.pos ? Math.max(P.pos[2], L.clearance) : L.clearance); P.rapidZ(L.retract); first = false; }
          P.feed(c[0], c[1], run.z0 - lead, sp.plunge);
          P.prim(O.arc(onCircle(c, rho / 2, 0), rho / 2, Math.PI, s * Math.PI), run.z0 - lead, run.z0, f);
          const end = helix(P, { c, r: rho, z0: run.z0, z1: zEnd, turns: run.turns, ccw, f });
          P.prim(O.arc(onCircle(c, rho / 2, end), rho / 2, end, s * Math.PI), zEnd, zEnd + lead, f);
        } else {
          // outside: in along a quarter circle that touches the orbit, from beside the boss
          const startCentre = onCircle(c, rho + a, 0), from = -s * Math.PI / 2;
          const start = onCircle(startCentre, a, from);
          P.rapidZ(L.retract);
          if (!P.pos) P.rapid(start[0], start[1], L.clearance);
          P.rapid(start[0], start[1], P.pos[2]);
          P.rapidZ(L.retract);
          P.feedZ(run.z0 - lead, sp.plunge);
          P.prim(O.arc(startCentre, a, from, -s * Math.PI / 2), run.z0 - lead, run.z0, f);
          const end = helix(P, { c, r: rho, z0: run.z0, z1: zEnd, turns: run.turns, ccw, f });
          P.prim(O.arc(onCircle(c, rho + a, end), a, end + Math.PI, -s * Math.PI / 2), zEnd, zEnd + lead, f);
          P.rapidZ(L.retract);
        }
      }
    }
    P.rapidZ(L.clearance);
  }
  ctx.info.holes = order.length;
  ctx.info.threadPath = [...paths];
  ctx.info.threadInside = order.map((h) => h.hole);
  ctx.info.threadTurns = +turnsAll.toFixed(3);
  ctx.noSim = true;
  if (rows === 1 && deepest > tool.fluteLen + 1e-6) ctx.warn(t('mfg.thread.reach', { depth: fmt(deepest), reach: fmt(tool.fluteLen) }));
}

export const BORE_OPS = { bore: opBore, threadmill: opThreadMill };

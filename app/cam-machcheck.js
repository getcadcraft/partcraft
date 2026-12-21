/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-machcheck.js — the travel check of PartCraft's named machines (DOM-free; 0.14 MW.372).
 *   travelCheck(paths, setup, stock, fixtures) → [{kind: 'travel'|'rotary'|'pockets'|'rpm'|'feed'|'table', op, seg, ...}], [] with no machine chosen
 * Machine coordinates run from 0 to the travel on each axis; a work-frame point p is at p + workOriginAt(def, machine). Limits: the tool
 * tip's work-frame position against the travel (a rotary table moves the part too: not modelled); a lathe path is not checked.
 * `seg` is the index of the first offending move in segments(paths with moves): the view marks it.
 */
import { segments, segPoints } from './cam-paths.js';
import { solveAngles, mulMV } from './cam-kin.js';
import { workOriginAt } from './cam-machlib.js';
import { machineShapes } from './cam-machview.js';
import { feedFix, pocketFix } from './cam-fixes.js';   // 0.16 MW.1039

/**
 * Where a program leaves the machine. `paths` are the program's paths (op, tool, speeds, moves, frame, kind); `setup` its setup. No machine
 * chosen: []. Each entry names the operation `op` (id) and the index `seg` of the first offending move in the program's move list.
 */
const kindOfPath = (live, id) => { const p = live.find((x) => x.op.id === id); return p && p.kind; };
/**
 * Where the work frame sits on the machine, per axis: the typed work origin, and for an axis not typed the stock centred on the table (X, Y)
 * and the program's highest point (clearance planes included) at the top of Z. A machine point is a work-frame point plus this. null with no machine.
 */
export function machinePlace(paths, setup, stock = null) {
  const mc = setup && setup.machine, def = mc && mc.def;
  if (!def) return null;
  const at = workOriginAt(def, mc), live = paths.filter((p) => p.moves && p.moves.length);
  for (const k of [0, 1]) if (at[k] === null) at[k] = def.travel[k] / 2 - (stock && stock.min && stock.max ? (stock.min[k] + stock.max[k]) / 2 : 0);   // the stock centred on the table
  if (at[2] === null) {
    let hi = 0;
    for (const s of segments(live)) if (kindOfPath(live, s.op) !== 'lathe') for (const q of segPoints(s, 0.5)) hi = Math.max(hi, (s.fr && s.fr.Q ? mulMV(s.fr.Q, q) : q)[2]);
    at[2] = def.travel[2] - hi;
  }
  return at;
}
const fixOf = (f) => (f ? { fix: f } : {});

/** `fixtures`: [{name, min, max}] in the work frame (cam-fixtures obstacles) → warnings {kind: 'table', what, side, by, seg: 0} where the stock or a fixture overhangs the table; the picture only. */
export function travelCheck(paths, setup, stock = null, fixtures = []) {
  const mc = setup && setup.machine, def = mc && mc.def;
  if (!def) return [];
  const out = [], live = paths.filter((p) => p.moves && p.moves.length), segs = segments(live), at = machinePlace(paths, setup, stock);
  const firstSeg = (op) => Math.max(0, segs.findIndex((s) => s.op === op));
  const kindOf = new Map(live.map((p) => [p.op.id, p.kind]));
  // travel, per operation, axis and side: the worst overshoot, the first move that does it
  const worst = new Map();
  const note = (op, axis, side, by, seg, at3) => {
    const key = op + axis + side, w = worst.get(key);
    if (!w) worst.set(key, { kind: 'travel', op, axis, side, by, seg, order: worst.size });
    else if (by > w.by) w.by = by;
  };
  const rotSeen = new Map();
  const kin = { kin: mc.kin || 'none', rotaryIn: mc.rotaryIn || 'table', tiltMax: 360 };
  segs.forEach((s, i) => {
    if (kindOf.get(s.op) === 'lathe') return;
    const fr = s.fr;
    for (const p0 of i === 0 ? [s.a, ...segPoints(s, 0.5)] : segPoints(s, 0.5)) {
      const p = !fr ? p0 : fr.Q ? mulMV(fr.Q, p0) : fr.o ? [p0[0] + fr.o[0], p0[1] + fr.o[1], p0[2] + fr.o[2]] : p0;
      for (let k = 0; k < 3; k++) {
        const m = p[k] + at[k], ax = 'XYZ'[k];
        if (m < -1e-6) note(s.op, ax, 'min', -m, i);
        else if (m > def.travel[k] + 1e-6) note(s.op, ax, 'max', m - def.travel[k], i);
      }
    }
    // rotary angles of a leaning tool
    const dir = s.ta || (fr && fr.Q ? mulMV(fr.Q, [0, 0, 1]) : null);
    if (dir && kin.kin !== 'none') {
      const ck = s.op + ':' + dir.map((v) => v.toFixed(4)).join(',');
      if (rotSeen.has(ck)) return;
      rotSeen.set(ck, 1);
      let ang;
      try { ang = solveAngles(kin, dir); } catch { return; }
      for (const a of ['a', 'b', 'c']) {
        const v = ang[a], L = def.rotary[a];
        if (v === null || v === undefined || !L) continue;
        const lo = v < L[0] - 1e-6, hi = v > L[1] + 1e-6;
        if (!lo && !hi) continue;
        const key = s.op + 'rot' + a + (lo ? 'min' : 'max'), by = lo ? L[0] - v : v - L[1], w = worst.get(key);
        if (!w) worst.set(key, { kind: 'rotary', op: s.op, axis: a.toUpperCase(), side: lo ? 'min' : 'max', by, angle: v, seg: i, order: worst.size });
        else if (by > w.by) { w.by = by; w.angle = v; }
      }
    }
  });
  const lines = [...worst.values()].sort((a, b) => a.order - b.order);
  for (const l of lines) { delete l.order; out.push(l); }
  // tools above the pockets, spindle held at the maximum
  const seenTool = new Set();
  for (const p of live) {
    if (p.copy) continue;   // 0.15 MW.727: one line per operation, not one per place
    if (def.pockets > 0 && p.tool && p.tool.number > def.pockets && !seenTool.has(p.op.id)) { seenTool.add(p.op.id); out.push({ kind: 'pockets', op: p.op.id, tool: p.tool.number, pockets: def.pockets, seg: firstSeg(p.op.id), ...fixOf(pocketFix(p, def.pockets)) }); }
    if (p.speeds && p.speeds.clamped === 'max') out.push({ kind: 'rpm', op: p.op.id, rpm: p.speeds.rpm, seg: firstSeg(p.op.id) });
    if (p.speeds && def.feedMax && p.speeds.feed > Math.max(def.feedMax, 0) + 1e-6) out.push({ kind: 'feed', op: p.op.id, feed: p.speeds.feed, max: def.feedMax, seg: firstSeg(p.op.id), ...fixOf(feedFix(p, def.feedMax)) });
  }
  const shapes = machineShapes(def, at, { stock, fixtures });   // 0.16 MW.1036: warnings only; the hold of posting does not list them
  if (shapes) for (const o of shapes.over) out.push({ kind: 'table', what: o.what, side: o.side, by: o.by, seg: 0 });
  return out;
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-radial.js — 0.16 MW.1768: Radial and Spiral finishing about a centre, for domes and bowls (DOM-free).
 *
 *   radialSpokes(angleDeg, rOut, rIn, s, start, sweep) → [{a, r0}]   spokes and the radius each one starts at
 *   cutCurve(dr, f, n, {tol}) → [polyline …]                       a curve f(u), u in 0…1, dropped on the model
 *   opRadial(op, ctx, P) · opSpiral(op, ctx, P)                    (registered in cam-paths.js)
 *
 * Both use the Dropper of cam-finish.js, so every point is at the gouge-free tool-tip height. The tool centre stays over
 * the model: a spoke or the spiral ends at the model's edge.
 */
import { Dropper, cutLine, emitRuns, finishHeights, thin } from './cam-finish.js';
import { t } from './i18n.js';

const DEG = Math.PI / 180;
const hyp = Math.hypot;
export const MAX_SPOKES = 20000, MAX_TURNS = 4000;

/** Centre and radii of a Radial or Spiral operation: blank centre = the middle of the model, blank outer radius = its reach. */
export function roundArea(model, p) {
  const b = model.box;
  const c = [p.centerX ?? (b.min[0] + b.max[0]) / 2, p.centerY ?? (b.min[1] + b.max[1]) / 2];
  const reach = Math.max(...[[b.min[0], b.min[1]], [b.max[0], b.min[1]], [b.max[0], b.max[1]], [b.min[0], b.max[1]]].map((q) => hyp(q[0] - c[0], q[1] - c[1])));
  const rIn = Math.max(0, p.radiusIn ?? 0), rOut = p.radiusOut ?? reach;
  if (!(rOut > rIn + 1e-6)) throw new Error(t('mfg.round.radii'));
  return { c, rIn, rOut };
}

/**
 * The spokes: one every `angle` degrees from `start` through `sweep`; near the centre they crowd, so every second, fourth …
 * spoke starts farther out: at radius r the spokes there are never closer than a quarter of s (the spacing at rOut).
 */
export function radialSpokes(angle, rOut, rIn, s, start = 0, sweep = 360) {
  const full = sweep >= 360 - 1e-9;
  const n = Math.max(1, Math.ceil(sweep / angle - 1e-9));
  if (n > MAX_SPOKES) throw new Error(t('mfg.round.too_many'));
  const step = sweep / n, out = [];
  const count = full ? n : n + 1;
  for (let i = 0; i < count; i++) {
    let stride = i === 0 ? Infinity : i & -i;
    // round a full turn the last spokes are also neighbours of spoke 0
    if (full && i > 0) while (stride > 1 && n % stride !== 0) stride /= 2;
    const r0 = Math.max(rIn, stride === Infinity ? 0 : s / 4 / (step * DEG * stride));
    if (r0 < rOut - 1e-6) out.push({ a: start + i * step, r0 });
  }
  return out;
}

/** The pieces of the curve f(u) → [x, y], u in 0…1, that can be finished: [[x, y, z] …] each, within tol of the true path. */
export function cutCurve(dr, f, n, { tol = 0.01 } = {}) {
  const good = (u) => { const p = f(u); return dr.ok(p[0], p[1]); };
  const pt = (u) => { const p = f(u); return [p[0], p[1], dr.tip(p[0], p[1])]; };
  const edge = (bad, ok) => { for (let k = 0; k < 12; k++) { const m = (bad + ok) / 2; if (good(m)) ok = m; else bad = m; } return ok; };
  const runs = [];
  let from = -1;
  for (let k = 0; k <= n; k++) {
    const g = good(k / n);
    if (g && from < 0) from = k;
    if ((!g || k === n) && from >= 0) {
      const last = g ? k : k - 1;
      runs.push([from === 0 ? 0 : edge((from - 1) / n, from / n), last === n ? 1 : edge((last + 1) / n, last / n), from, last]);
      from = -1;
    }
  }
  const out = [];
  for (const [u0, u1, k0, k1] of runs) {
    const us = [u0];
    for (let k = k0; k <= k1; k++) if (k / n > u0 + 1e-12 && k / n < u1 - 1e-12) us.push(k / n);
    if (u1 > u0 + 1e-12) us.push(u1);
    if (us.length < 2) continue;
    const line = [pt(u0)];
    const rec = (p0, t0, p1, t1, depth) => {
      if (depth < 12 && hyp(p1[0] - p0[0], p1[1] - p0[1]) > 0.02) {
        const tm = (t0 + t1) / 2, pm = pt(tm);
        if (hyp(pm[0] - (p0[0] + p1[0]) / 2, pm[1] - (p0[1] + p1[1]) / 2, pm[2] - (p0[2] + p1[2]) / 2) > tol / 2) { rec(p0, t0, pm, tm, depth + 1); rec(pm, tm, p1, t1, depth + 1); return; }
      }
      line.push(p1);
    };
    let prev = line[0];
    for (let k = 1; k < us.length; k++) { const q = pt(us[k]); rec(prev, us[k - 1], q, us[k], 0); prev = q; }
    out.push(thin(line, tol * 0.1));
  }
  return out;
}

function setupRound(op, ctx) {
  const p = op.params;
  ctx.h = finishHeights(op, ctx);
  const dr = new Dropper(ctx.model, ctx.tool, { leave: p.leave, floor: ctx.h.floor, slope: [p.slopeFrom, p.slopeTo] });
  return { p, dr, ...roundArea(ctx.model, p) };
}

export function opRadial(op, ctx, P) {
  const { p, dr, c, rIn, rOut } = setupRound(op, ctx);
  const s0 = p.stepover * ctx.tool.d;
  const angle = p.spokeAngle > 0 ? p.spokeAngle : s0 / rOut / DEG;
  const s = angle * DEG * rOut;
  const spokes = radialSpokes(angle, rOut, rIn, s, p.startAngle, p.sweepAngle);
  const runs = [];
  let flip = p.radialDir === 'in';
  for (const k of spokes) {
    const u = [Math.cos(k.a * DEG), Math.sin(k.a * DEG)];
    let pieces = cutLine(dr, [c[0] + u[0] * k.r0, c[1] + u[1] * k.r0], [c[0] + u[0] * rOut, c[1] + u[1] * rOut], { tol: p.tolerance });
    if (flip) pieces = pieces.reverse().map((r) => r.slice().reverse());
    runs.push(...pieces);
    if (p.radialDir === 'zigzag') flip = !flip;
  }
  if (!runs.length) { ctx.warn(t('mfg.finish.nothing')); return; }
  emitRuns(runs, ctx, P, dr, p.tolerance, 2.5 * s);
  ctx.info.spokes = spokes.length; ctx.info.spokeAngle = angle; ctx.info.pieces = runs.length; ctx.info.stepover = s; ctx.info.rOut = rOut;
}

/** An Archimedean spiral from rIn to rOut, `pitch` farther out each turn, with a full circle at the outer radius (and at an inner one). */
export function spiralCurve(c, rIn, rOut, pitch, sense) {
  const turns = (rOut - rIn) / pitch;
  if (turns > MAX_TURNS) throw new Error(t('mfg.round.too_many'));
  const head = rIn > 0 ? 1 : 0, total = head + turns + 1;   // turns of the path: inner circle, spiral, outer circle
  const radius = (w) => (w <= head ? rIn : w >= head + turns ? rOut : rIn + (w - head) * pitch);
  const at = (u) => { const w = u * total, a = sense * 2 * Math.PI * w, r = radius(w); return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]; };
  return { at, total, turns, radius };
}

export function opSpiral(op, ctx, P) {
  const { p, dr, c, rIn, rOut } = setupRound(op, ctx);
  const pitch = p.stepover * ctx.tool.d;
  // climb milling with the spindle turning clockwise: outwards counter-clockwise, inwards clockwise (the reversed path)
  const sp = spiralCurve(c, rIn, rOut, pitch, p.climb ? 1 : -1);
  const ds = Math.min(dr.R / 4, 1);
  // samples along the whole path, spaced by the outer turns' length
  const len = 2 * Math.PI * ((rIn + rOut) / 2) * sp.turns + 2 * Math.PI * (rOut + rIn);
  const n = Math.max(64, Math.ceil(Math.max(len / ds, sp.total * 48)));
  if (n > 4e5) throw new Error(t('mfg.round.too_many'));
  let runs = cutCurve(dr, sp.at, n, { tol: p.tolerance });
  if (p.spiralDir === 'in') runs = runs.reverse().map((r) => r.slice().reverse());
  if (!runs.length) { ctx.warn(t('mfg.finish.nothing')); return; }
  emitRuns(runs, ctx, P, dr, p.tolerance, 2.5 * pitch);
  ctx.info.turns = sp.turns; ctx.info.pieces = runs.length; ctx.info.stepover = pitch; ctx.info.rOut = rOut;
}

export const ROUND_OPS = { radial: opRadial, spiral: opSpiral };

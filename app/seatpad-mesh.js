/* SPDX-License-Identifier: Apache-2.0 */
/**
 * seatpad-mesh.js — 0.14 MW.525: the mesh kernel's Seating pad (a kind of Printed hardware; the data and the rules are in seatpad.js).
 * seatpadTools(f, ctx, lib) → the feature result of FEATURES.hardware for a pad:
 *   1. the wall point: the line through f.wallAt along f.wallDir meets the part as it is now; the nearest hit whose face looks out is the point A;
 *   2. the facing n: square to the wall (a plane fitted to four rays round A), or a base plane's or a world axis's normal turned to look out;
 *   3. rays along n under the footprint (grown by the draft and the foot) find the wall's height at each place; a place with no wall refuses;
 *   4. Add: the column from `height` down to OVERLAP below the lowest wall point (the footprint grows with the draft, so this is solved by a few rounds),
 *      round: one revolved outline (side with draft, a quarter-round foot, the foot's base at the highest wall point of the outer ring), rectangle: a tapered
 *      extrusion; the typed hole is cut from the pad alone, from the top, through the pad or to its depth. Cut: a straight prism from `sink` below A to past
 *      the highest wall point.
 * Exact Solids: not built there; the mesh kernel builds the part.
 */
import * as V from './vec.js';
import { seatpadProblem, seatHalf, seatGrown, seatSamples, lineHits, SEAT_OVERLAP, seatEffective, bumperFacts, FOOT_GAP, SEAT_FLOOR } from './seatpad.js';
import { t } from './i18n.js';

const R6 = (v) => +Number(v).toPrecision(6);

export function seatpadTools(f, ctx, lib) {
  const { fail } = lib, M = ctx.M, T = ctx.T;
  const prob = seatpadProblem(f, (v) => Number.isFinite(v) && v > 0, (v) => Number.isFinite(v) && v >= 0);
  if (prob) fail(t(prob[0], prob[1] || {}));
  const bumper = bumperFacts(f), printed = !!bumper && f.printedPad === true;   // 0.15 MW.649
  f = seatEffective(f);
  if (!ctx.body || ctx.body.isEmpty?.()) fail(t('hardware.err.seat_nowall'));
  const gm = ctx.body.getMesh(), np = gm.numProp, nv = gm.vertProperties.length / np;
  const P = new Float64Array(nv * 3);
  for (let i = 0; i < nv; i++) { P[i * 3] = gm.vertProperties[i * np]; P[i * 3 + 1] = gm.vertProperties[i * np + 1]; P[i * 3 + 2] = gm.vertProperties[i * np + 2]; }
  const I = gm.triVerts;
  const res = Math.max(8, Math.min(720, Math.round(ctx.part.resolution || 64)));
  const add = f.op !== 'cut';
  const at = (o, d, s) => [o[0] + d[0] * s, o[1] + d[1] * s, o[2] + d[2] * s];

  // 1. the wall point
  const d = V.norm(f.wallDir);
  const first = lineHits(P, I, f.wallAt, d).filter((h) => h.up).sort((a, b) => Math.abs(a.t) - Math.abs(b.t))[0];
  if (!first) fail(t('hardware.err.seat_nowall'));
  const A = at(f.wallAt, d, first.t);
  const half = seatHalf(f), minHalf = Math.min(...half);

  // 2. the facing
  let n;
  if (f.facing === 'plane' || f.facing === 'axis') {
    n = f.facing === 'plane' ? V.BASE_PLANES[f.facePlane].n : { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[f.faceAxis];
    if (V.dot(n, d) < 0) n = V.mul(n, -1);
    if (V.dot(n, d) < 0.2) fail(t('hardware.err.seat_facing'));
  } else {
    n = first.n;
    const e1 = V.norm(V.cross(d, Math.abs(d[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), e2 = V.cross(d, e1), r = Math.max(0.05, 0.5 * minHalf);
    const near = (o) => { const h = lineHits(P, I, o, d).filter((x) => x.up).sort((a, b) => Math.abs(a.t) - Math.abs(b.t))[0]; return h && Math.abs(h.t) < 3 * r + 1 ? at(o, d, h.t) : null; };
    const p = [near(at(A, e1, r)), near(at(A, e1, -r)), near(at(A, e2, r)), near(at(A, e2, -r))];
    if (p.every(Boolean)) {
      const c = V.cross(V.sub(p[0], p[1]), V.sub(p[2], p[3]));
      if (V.len(c) > 1e-9) n = V.norm(c);
    }
    if (V.dot(n, d) < 0) n = V.mul(n, -1);
  }
  const f0 = V.frameFor(n, A), a = (f.angle || 0) * Math.PI / 180;
  const x = V.add(V.mul(f0.x, Math.cos(a)), V.mul(f0.y, Math.sin(a))), y = V.cross(n, x);
  const frame = { o: A, x, y, n };

  // 3. the wall under the footprint: its height along n at every sample place; the nearest up-facing hit up to the window, or null
  const wallAt = (u, v, win) => {
    const q = V.add(A, V.add(V.mul(x, u), V.mul(y, v)));
    const hs = lineHits(P, I, q, n).filter((h) => Math.abs(h.t) <= win);
    const ups = hs.filter((h) => h.up);
    if (!ups.length) return null;
    const top = ups[ups.length - 1];
    const below = hs.filter((h) => !h.up && h.t < top.t - 1e-6);
    return { z: top.t, inner: below.length ? below[below.length - 1].t : null };
  };
  const hTop = add ? f.height : 0;
  let zb = -1, probes = [], rx, ry;
  for (let it = 0; it < 6; it++) {
    [rx, ry] = add ? seatGrown(f, hTop - zb) : half;
    const win = 2 * Math.hypot(rx, ry) + hTop + 5;
    probes = seatSamples(f.shape, rx, ry).map(([u, v]) => ({ u, v, w: wallAt(u, v, win) }));
    if (probes.some((p) => !p.w)) fail(t('hardware.err.seat_partial'));
    const nb = Math.min(...probes.map((p) => p.w.z)) - SEAT_OVERLAP;
    const done = Math.abs(nb - zb) < 1e-6;
    zb = nb;
    if (done) break;
  }
  const zmax = Math.max(...probes.map((p) => p.w.z)), zmin = Math.min(...probes.map((p) => p.w.z));
  const ring = probes.slice(-16), zf = f.shape === 'round' ? Math.max(...ring.map((p) => p.w.z)) : 0;
  const info = { seat: { at: A.map(R6), n: n.map(R6), low: R6(zmin), high: R6(zmax), top: add ? R6(hTop) : null, bottom: R6(zb) } };

  const circle = (r) => Array.from({ length: res }, (_, i) => [r * Math.cos(2 * Math.PI * i / res), r * Math.sin(2 * Math.PI * i / res)]);
  const poly = (loops) => T(new M.CrossSection(loops, 'Positive'));
  const rect = (hx, hy) => [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]];
  const warns = [];
  let m;
  if (add) {
    if (hTop <= zmax + 1e-3) fail(t('hardware.err.seat_low', { need: R6(zmax), have: R6(hTop) }));
    const tg = Math.tan(f.draft * Math.PI / 180), foot = f.fillet || 0;
    if (f.shape === 'round') {
      if (foot > 0 && hTop < zf + foot + 1e-3) fail(t('hardware.err.seat_foot_high', { need: R6(zf + foot), have: R6(hTop) }));
      const R0 = f.size / 2, Rs = (z) => R0 + (hTop - z) * tg;
      let pts;
      if (foot > 0) {
        const cx = Rs(zf + foot) + foot, cy = zf + foot, n2 = Math.max(6, Math.round(res / 4));
        pts = [[0, zb], [cx, zb]];
        for (let i = 0; i <= n2; i++) { const b = 1.5 * Math.PI - (Math.PI / 2) * i / n2; pts.push([cx + foot * Math.cos(b), cy + foot * Math.sin(b)]); }
        pts.push([R0, hTop], [0, hTop]);
      } else pts = [[0, zb], [Rs(zb), zb], [R0, hTop], [0, hTop]];
      m = T(poly([pts]).revolve(res));
    } else {
      const bx = half[0] + (hTop - zb) * tg, by = half[1] + (hTop - zb) * tg;
      m = T(T(poly([rect(bx, by)]).extrude(hTop - zb, 0, 0, [half[0] / bx, half[1] / by])).translate([0, 0, zb]));
    }
    if (f.holeMode === 'typed') {
      const dep = f.depth > 0 ? Math.min(f.depth, hTop - zb) : hTop - zb;
      const hole = T(T(poly([circle(f.hole / 2)]).extrude(dep + 1e-3)).translate([0, 0, hTop - dep]));
      m = T(m.subtract(hole));
    }
    const poke = Math.max(...probes.map((p) => (p.w.inner !== null ? p.w.inner - zb : 0)));
    if (poke > 1e-6) warns.push(t('hardware.warn.seat_through', { over: String(R6(poke)) }));
  } else {
    const top = zmax + 1, low = -f.sink;
    if (bumper) {   // 0.15 MW.649: a bumper seat that would break through the wall is refused
      const inner = probes.filter((p) => p.w.inner !== null).map((p) => p.w.inner);
      if (inner.length && Math.max(...inner) > low - SEAT_FLOOR) fail(t('hardware.err.seat_floor', { wall: String(R6(-Math.max(...inner))), depth: String(R6(f.sink)) }));
    }
    m = T(T(poly(f.shape === 'round' ? [circle(f.size / 2)] : [rect(half[0], half[1])]).extrude(top - low)).translate([0, 0, low]));
  }
  if (m.status() !== 'NoError' || m.isEmpty()) fail(t('hardware.err.not_solid'));
  const placed = T(m.transform(V.frameMatrix(frame)));
  if (placed.status() !== 'NoError' || placed.isEmpty()) fail(t('hardware.err.not_solid'));
  const tools = [{ m: placed, op: add ? 'add' : 'cut', surfs: [] }];
  if (bumper) info.bumper = bumper;
  if (printed) {   // 0.15 MW.649: the foot as its own body, flat on the bed level beside the part (PartCraft is Y up)
    const bb = ctx.body.boundingBox(), h = bumper.d / 2;
    const at2 = [bb.max[0] + FOOT_GAP + h, bb.min[1], (bb.min[2] + bb.max[2]) / 2];
    const foot = T(T(poly(bumper.shape === 'square' ? [rect(h, h)] : [circle(h)]).extrude(bumper.h)).rotate([-90, 0, 0]));
    tools.push({ m: T(foot.translate(at2)), op: 'add', surfs: [] });
    info.foot = { at: at2.map(R6), d: bumper.d, h: bumper.h };
  }
  ctx.candidates.set(f.id, []);
  return { tools, info, ...(warns.length ? { warning: warns.join(' ') } : {}) };
}

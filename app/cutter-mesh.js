/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cutter-mesh.js — the mesh kernel's Cutter from outline feature (0.13 MW.56). FEATURES.cutter builds ONE solid from a sketch's closed loops:
 *   the rim   a flat ring `rim` wide and `rimThick` thick on the sketch's plane (a cutter prints rim down),
 *   the wall  `height` high on the rim, the cutting edge on the outline (outside / inside) or the outline down the wall's middle (centre);
 *             full thickness `wall`, narrowing to `edge` over the last `edgeHeight`,
 *   bridges   flat bars at rim level from each inner outline's rim across to the rim of the outline round it.
 * All 2D work is the CrossSection of manifold: the shape is the region of the loops (even-odd, so an inner loop is a hole), a band of width
 * t on the chosen side is offset(region, t) minus region (outside), region minus offset(region, -t) (inside), or both halves (centre). The
 * narrowing wall is a stack of such bands (as many slices as the narrowing is long in tenths of a millimetre, 4 to 24): each slice is as thick
 * as the wall is at the slice's middle, the top one exactly `edge`, so the wall is nowhere thinner than `edge`.
 * Offsets are Miter, limit 2: straight edges and facets move exactly, corners sharper than 60° are cut square.
 * Refuses in words: an open outline (the sketch's own message), outlines that cross, nested deeper than inside-an-inside, a wall (or rim)
 * thicker than half the narrowest neck of an outline (named, with the place), a rim narrower than the wall, an inner outline no bridge
 * reaches. Face names: <id>.rim (the flat underside), <id>.rimtop (the rim's top, bridges included), <id>.edge (the cutting edge's top).
 * The wall's sides and the bridges' sides are not named faces.
 */
import * as V from './vec.js';
import * as MF from './meshfaces.js';
import { profile } from './sketch.js';
import { cutterProblem, nearestOn, nestOf } from './cutter.js';
import { t } from './i18n.js';

const area = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const ccw = (p) => (area(p) < 0 ? [...p].reverse() : p);
const fx = (v) => String(+v.toFixed(2));
const perimeter = (p) => { let s = 0; for (let i = 0; i < p.length; i++) s += Math.hypot(p[(i + 1) % p.length][0] - p[i][0], p[(i + 1) % p.length][1] - p[i][1]); return s; };

/** Proper crossing of segments ab and cd (touching ends do not count). */
function segCross(a, b, c, d) {
  const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = o(a, b, c), d2 = o(a, b, d), d3 = o(c, d, a), d4 = o(c, d, b);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/** Do two loops cross (same = false) or does one cross itself (same = true)? */
function loopsCross(A, B, same) {
  const bb = (p) => p.reduce((r, q) => [Math.min(r[0], q[0]), Math.min(r[1], q[1]), Math.max(r[2], q[0]), Math.max(r[3], q[1])], [Infinity, Infinity, -Infinity, -Infinity]);
  if (!same) { const x = bb(A), y = bb(B); if (x[2] < y[0] || y[2] < x[0] || x[3] < y[1] || y[3] < x[1]) return false; }
  const nA = A.length, nB = B.length;
  for (let i = 0; i < nA; i++) {
    const a = A[i], b = A[(i + 1) % nA];
    for (let j = same ? i + 2 : 0; j < nB; j++) {
      if (same && i === 0 && j === nB - 1) continue;
      if (segCross(a, b, B[j], B[(j + 1) % nB])) return true;
    }
  }
  return false;
}

/** The point at arc length s along a counter-clockwise loop, with the outward unit normal there. */
function atLength(loop, s) {
  const n = loop.length, per = perimeter(loop);
  let r = ((s % per) + per) % per;
  for (let i = 0; i < n; i++) {
    const a = loop[i], b = loop[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (r <= l || i === n - 1) {
      const u = l > 0 ? r / l : 0;
      return { p: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], n: l > 0 ? [(b[1] - a[1]) / l, -(b[0] - a[0]) / l] : [1, 0] };
    }
    r -= l;
  }
  return { p: loop[0], n: [1, 0] };
}

/** Where a ray from p along unit n first meets a loop: the distance, or null. */
function rayHit(p, n, loop) {
  let best = null;
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i], b = loop[(i + 1) % loop.length], ex = b[0] - a[0], ey = b[1] - a[1];
    const den = n[0] * ey - n[1] * ex;
    if (Math.abs(den) < 1e-14) continue;
    const wx = a[0] - p[0], wy = a[1] - p[1];
    const s = (wx * ey - wy * ex) / den, u = (wx * n[1] - wy * n[0]) / den;
    if (s > 1e-9 && u >= -1e-9 && u <= 1 + 1e-9 && (best === null || s < best)) best = s;
  }
  return best;
}

export function installCutterMesh(FEATURES, { fail, sketchOf }) {
  FEATURES.cutter = (f, ctx) => {
    const prob = cutterProblem(f);
    if (prob) fail(t(prob[0], prob[1] || {}));
    if (!f.sketch) fail(t('cutter.err.no_sketch'));
    const { sk, frame } = sketchOf(ctx, f.sketch);
    const M = ctx.M, T = ctx.T;
    const res = Math.max(8, Math.min(720, Math.round(ctx.part.resolution || 64)));
    const pr = profile(sk, res);
    if (pr.error) fail(pr.error);
    if (!pr.loops.length) fail(t('cutter.err.no_loops'));
    const loops = pr.loops.map(ccw);
    const nm = (i) => t('cutter.name.loop', { n: i + 1, x: fx(loops[i].reduce((s, q) => s + q[0], 0) / loops[i].length), y: fx(loops[i].reduce((s, q) => s + q[1], 0) / loops[i].length) });

    // crossings
    for (let i = 0; i < loops.length; i++) {
      if (loopsCross(loops[i], loops[i], true)) fail(t('cutter.err.self_cross', { loop: nm(i) }));
      for (let j = i + 1; j < loops.length; j++) if (loopsCross(loops[i], loops[j], false)) fail(t('cutter.err.cross', { a: nm(i), b: nm(j) }));
    }
    // nesting: how many other loops hold a loop; the smallest holder is its parent
    const { depth, parent } = nestOf(loops);
    const deep = depth.findIndex((d) => d > 1);
    if (deep >= 0) fail(t('cutter.err.deep', { loop: nm(deep) }));
    const inner = loops.map((_, i) => i).filter((i) => depth[i] === 1);
    const outer = loops.map((_, i) => i).filter((i) => depth[i] === 0);

    const cs = (polys, rule = 'EvenOdd') => T(new M.CrossSection(polys, rule));
    const off = (c, d) => (d === 0 ? c : T(c.offset(d, 'Miter', 2, res)));

    // the neck of each outline: eroding its solid by e, the smallest e at which it vanishes or falls apart is half its narrowest neck
    const thick = Math.max(f.wall, f.rim);
    loops.forEach((L, i) => {
      const S = cs([L], 'Positive');
      const bb = S.bounds(), size = Math.max(bb.max[0] - bb.min[0], bb.max[1] - bb.min[1]);
      const alive = (e) => { const E = off(S, -e); return !E.isEmpty() && E.decompose().map(T).length === 1; };
      if (alive(thick * 1.0000001)) return;
      let lo = 0, hi = thick;
      for (let k = 0; k < 28 && hi - lo > 1e-7 * size; k++) { const mid = (lo + hi) / 2; if (alive(mid)) lo = mid; else hi = mid; }
      const E = off(S, -Math.max(lo * 0.98, 0)), eb = E.isEmpty() ? bb : E.bounds();
      const at = [(eb.min[0] + eb.max[0]) / 2, (eb.min[1] + eb.max[1]) / 2];
      fail(t('cutter.err.neck', { loop: nm(i), x: fx(at[0]), y: fx(at[1]), neck: +(2 * lo).toPrecision(4), thick: +thick.toPrecision(6), max: +(lo).toPrecision(4) }));
    });
    if (f.rim < f.wall) fail(t('cutter.err.rim_narrow', { wall: +f.wall.toPrecision(6) }));

    const R = cs(loops);
    if (R.isEmpty() || R.area() < 1e-12) fail(t('model.kernel.profile_no_area'));
    const cache = new Map();
    const offc = (d) => { const k = d.toPrecision(12); if (!cache.has(k)) cache.set(k, off(R, d)); return cache.get(k); };
    const band = (w) => {
      if (f.side === 'outside') return T(offc(w).subtract(R));
      if (f.side === 'inside') return T(R.subtract(offc(-w)));
      return T(offc(w / 2).subtract(offc(-w / 2)));
    };

    // bridges
    const sgnOf = (isInner) => (f.side === 'outside' ? 1 : f.side === 'inside' ? -1 : 0) * (isInner ? -1 : 1);
    const bridges = [];   // { loop, p, n, q (hit on the parent) }
    const hitOf = (i, p, n) => { const d = rayHit(p, n, loops[parent[i]]); return d === null ? null : { d, q: [p[0] + n[0] * d, p[1] + n[1] * d] }; };
    const b = f.bridges;
    const hand = [];
    for (const q of b.at) {
      const nr = nearestOn(loops, q);
      if (!nr || depth[nr.li] !== 1) fail(t('cutter.err.bridge_off', { x: fx(q[0]), y: fx(q[1]) }));
      hand.push({ ...nr, idx: hand.length });
    }
    for (const i of inner) {
      const per = perimeter(loops[i]);
      const mine = hand.filter((h) => h.li === i);
      if (!b.count && !mine.length) continue;   // refused below, after the others have their bridges (every loop named at once)
      const cand = [];
      const STEPS = 96;
      for (let k = 0; k < STEPS; k++) { const a = atLength(loops[i], per * k / STEPS); const h = hitOf(i, a.p, a.n); if (h) cand.push({ s: per * k / STEPS, d: h.d }); }
      const bestS = cand.length ? cand.reduce((x, y) => (y.d < x.d ? y : x)).s : 0;
      for (let k = 0; k < b.count; k++) { const a = atLength(loops[i], bestS + per * k / b.count); const h = hitOf(i, a.p, a.n); if (h) bridges.push({ loop: i, p: a.p, n: a.n, q: h.q, hand: -1 }); }
      for (const hh of mine) { const a = atLength(loops[i], hh.s); const h = hitOf(i, a.p, a.n); if (h) bridges.push({ loop: i, p: a.p, n: a.n, q: h.q, hand: hh.idx }); }
    }
    const unbridged = inner.filter((i) => !bridges.some((x) => x.loop === i));
    if (unbridged.length) fail(t('cutter.err.no_bridge', { loops: unbridged.map(nm).join('; ') }));

    // the rim layer: the rim ring and the bars
    let rimLayer = band(f.rim);
    const rimShift = (isInner) => sgnOf(isInner) * f.rim / 2;
    const bars = bridges.map((br) => {
      const s0 = rimShift(true), s1 = rimShift(false);
      const A = [br.p[0] + br.n[0] * s0, br.p[1] + br.n[1] * s0], B = [br.q[0] + br.n[0] * s1, br.q[1] + br.n[1] * s1];
      const dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1, hw = b.width / 2, nx = -dy / l * hw, ny = dx / l * hw;
      return cs([[[A[0] + nx, A[1] + ny], [B[0] + nx, B[1] + ny], [B[0] - nx, B[1] - ny], [A[0] - nx, A[1] - ny]]], 'NonZero');
    });
    if (bars.length) rimLayer = T(T(M.CrossSection.union([rimLayer, ...bars])));
    // one piece: every inner outline's rim must be in the same piece of the rim layer as the outline round it
    if (inner.length) {
      const pieces = rimLayer.decompose().map(T);
      const dot = (i) => {
        const a = atLength(loops[i], 0), s = rimShift(depth[i] === 1) , h = Math.min(f.rim, f.wall) * 0.15;
        const c = [a.p[0] + a.n[0] * s, a.p[1] + a.n[1] * s];
        return cs([[[c[0] - h, c[1] - h], [c[0] + h, c[1] - h], [c[0] + h, c[1] + h], [c[0] - h, c[1] + h]]], 'Positive');
      };
      const pieceOf = (i) => { const d = dot(i); return pieces.findIndex((pc) => T(pc.intersect(d)).area() > 0.5 * d.area()); };
      const lost = inner.filter((i) => { const a = pieceOf(i), c = pieceOf(parent[i]); return a < 0 || a !== c; });
      if (lost.length) fail(t('cutter.err.not_reached', { loops: lost.map(nm).join('; ') }));
    }

    // the solid, in the sketch's own axes (z along its normal)
    // every level is a multiple of 2^-24 mm, so a slice's top and the next one's bottom are the same number and the slices fuse
    const q = (v) => Math.round(v * 16777216) / 16777216;
    const z = (c, z0, z1) => T(T(c.extrude(q(z1) - q(z0))).translate([0, 0, q(z0)]));
    const parts = [z(rimLayer, 0, f.rimThick)];
    const flat = Math.max(0, f.height - f.edgeHeight);
    if (flat > 0) parts.push(z(band(f.wall), f.rimThick, f.rimThick + flat));
    if (f.edgeHeight > 0) {
      const N = Math.max(4, Math.min(24, Math.ceil(f.edgeHeight / 0.1)));
      for (let k = 0; k < N; k++) {
        const tk = k === N - 1 ? f.edge : f.wall + (f.edge - f.wall) * ((k + 0.5) / N);
        parts.push(z(band(tk), f.rimThick + flat + f.edgeHeight * k / N, f.rimThick + flat + f.edgeHeight * (k + 1) / N));
      }
    } else if (!(flat > 0)) fail(t('cutter.err.positive'));
    const solid = T(M.Manifold.union(parts));
    if (solid.status() !== 'NoError' || solid.isEmpty()) fail(t('cutter.err.not_solid'));
    const pieces = solid.decompose().map(T).length;
    const top = f.rimThick + f.height;
    const placed = T(solid.transform(V.frameMatrix(frame)));
    const at = (zz) => V.add(frame.o, V.mul(frame.n, zz));
    const surfs = [
      { ...MF.plane(`${f.id}.rim`, frame.n, at(0)), noSpread: true }, // i18n-ignore: mesh face-group identifier, not shown
      { ...MF.plane(`${f.id}.rimtop`, frame.n, at(f.rimThick)), noSpread: true }, // i18n-ignore: mesh face-group identifier, not shown
      { ...MF.plane(`${f.id}.edge`, frame.n, at(top)), noSpread: true }, // i18n-ignore: mesh face-group identifier, not shown
    ];
    ctx.candidates.set(f.id, [
      { ref: { face: 'rim' }, frame: V.frameFor(V.mul(frame.n, -1), at(0)) },
      { ref: { face: 'edge' }, frame: V.frameFor(frame.n, at(top)) },
    ]);
    const bb = solid.boundingBox();
    const info = {
      loops: loops.length, outer: outer.length, inner: inner.length, bridges: bridges.length, pieces,
      length: loops.reduce((s, L) => s + perimeter(L), 0), volume: solid.volume(),
      size: [bb.max[0] - bb.min[0], bb.max[1] - bb.min[1], bb.max[2] - bb.min[2]],
      thinnest: Math.min(f.edge, f.wall),
      marks: bridges.map((x) => ({ p: x.p, hand: x.hand })), innerLoops: inner.map((i) => loops[i]),   // for the markers in the view (cutter-handles.js)
    };
    return { tools: [{ m: placed, op: 'add', surfs }], info };
  };
}

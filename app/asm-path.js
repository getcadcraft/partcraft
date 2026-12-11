/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-path.js — the path of a component pattern along a path (0.14 MW.232; DOM-free; Node-tested in test-asm-pattern.mjs).
 * A path is one unbroken run of a sketch's non-construction curves, in a part of the assembly: { inst, sketch (feature id) }.
 * Lengths are along the true curves: lines and arcs in closed form, splines, ellipses and conics by five-point Gauss quadrature
 * on 64 pieces of each knot span with Newton's method back to a parameter (64-bit throughout).
 *
 *   curveOf(sk) → { L, closed, at(s) → { p: [u, v], t: [u, v] (unit, the way the path runs) } } | { error: words }
 *   worldPath(asm, builds, world, ref) → { L, closed, n (the sketch's normal, world), at(s) → { p, t } (world) } | null
 *   pathChoices(asm, builds, skip: Set of instance ids) → [{ inst, sketch, name, used }]   unused sketches first
 *   fitCount(L, spacing, closed) → how many parts fit from the start at that spacing (the one on the start counted)
 *   turnBetween(n, t0, t1) → the angle in degrees about n that takes tangent t0 to t1 (−180 … 180)
 */
import * as V from './vec.js';
import * as SP from './sketch-spline.js';
import { chainsOf } from './thin-region.js';
import { t } from './i18n.js';

const TAU = 2 * Math.PI, wrap = (x) => x - TAU * Math.floor(x / TAU);
const PIECES = 64;
const GX = [-0.906179845938664, -0.5384693101056831, 0, 0.5384693101056831, 0.906179845938664];
const GW = [0.23692688505618908, 0.47862867049936647, 0.5688888888888889, 0.47862867049936647, 0.23692688505618908];

const unit2 = (d) => { const l = Math.hypot(d[0], d[1]); return l > 0 ? [d[0] / l, d[1] / l] : [1, 0]; };

function lineSeg(s) {
  const d = [s.b[0] - s.a[0], s.b[1] - s.a[1]], L = Math.hypot(d[0], d[1]), tg = unit2(d);
  return { L, at: (x) => ({ p: [s.a[0] + tg[0] * x, s.a[1] + tg[1] * x], t: tg }) };
}
function arcSeg(s) {
  const a0 = s.type === 'circle' ? 0 : Math.atan2(s.a[1] - s.c[1], s.a[0] - s.c[0]);
  const a1 = s.type === 'circle' ? 0 : Math.atan2(s.b[1] - s.c[1], s.b[0] - s.c[0]);
  const sg = s.ccw ? 1 : -1;
  const sweep = s.type === 'circle' ? TAU : wrap(sg * (a1 - a0)) || TAU;
  return {
    L: s.r * sweep,
    at: (x) => { const a = a0 + sg * x / s.r, c = Math.cos(a), sn = Math.sin(a); return { p: [s.c[0] + s.r * c, s.c[1] + s.r * sn], t: [-sg * sn, sg * c] }; },
  };
}
/** `back`: the chain walks this curve from its far end (thin-region.js has already turned s.bs round, so it is only a flag there). */
function splineSeg(s) {
  const bs = s.bs;
  const d1 = (u) => SP.derivsAt(bs, u, 1);
  const speed = (u) => { const d = d1(u)[1]; return Math.hypot(d[0], d[1]); };
  const gauss = (u0, u1) => { const h = (u1 - u0) / 2, m = (u0 + u1) / 2; let sum = 0; for (let k = 0; k < 5; k++) sum += GW[k] * speed(m + h * GX[k]); return sum * h; };
  const table = [];   // [u0, u1, s0]
  let L = 0;
  for (const [a, b] of SP.spans(bs)) {
    for (let k = 0; k < PIECES; k++) {
      const u0 = a + (b - a) * k / PIECES, u1 = k + 1 === PIECES ? b : a + (b - a) * (k + 1) / PIECES;
      table.push([u0, u1, L]);
      L += gauss(u0, u1);
    }
  }
  return {
    L,
    at: (x) => {
      let lo = 0, hi = table.length - 1;
      while (lo < hi) { const m = (lo + hi + 1) >> 1; if (table[m][2] <= x) lo = m; else hi = m - 1; }
      const [u0, u1, s0] = table[lo];
      const next = lo + 1 < table.length ? table[lo + 1][2] : L;
      let u = u0 + (u1 - u0) * (next > s0 ? (x - s0) / (next - s0) : 0);
      for (let it = 0; it < 8; it++) {
        const v = speed(u);
        if (!(v > 0)) break;
        const du = (s0 + gauss(u0, u) - x) / v;
        u = Math.min(u1, Math.max(u0, u - du));
        if (Math.abs(du) <= 1e-15 * Math.max(1, Math.abs(u))) break;
      }
      let [p, d] = d1(u);
      // a cusp (no speed): take the direction just inside the piece
      if (!(Math.hypot(d[0], d[1]) > 1e-12)) d = d1(Math.min(u1, Math.max(u0, u + (u < (u0 + u1) / 2 ? 1 : -1) * (u1 - u0) * 1e-6)))[1];
      return { p: [p[0], p[1]], t: unit2(d) };
    },
  };
}

export function curveOf(sk) {
  const chains = chainsOf(sk, { text: false });
  if (chains.error) return { error: chains.error };
  if (!chains.length) return { error: t('mw232.path.err_empty') };
  if (chains.length > 1) return { error: t('mw232.path.err_several', { n: chains.length }) };
  const chain = chains[0];
  const segs = chain.segs.map((s) => (s.type === 'line' ? lineSeg(s) : s.type === 'arc' || s.type === 'circle' ? arcSeg(s) : splineSeg(s)));
  const starts = [];
  let L = 0;
  for (const s of segs) { starts.push(L); L += s.L; }
  if (!(L > 1e-9)) return { error: t('mw232.path.err_empty') };
  return {
    L, closed: chain.closed,
    at: (s) => {
      const x = chain.closed ? ((s % L) + L) % L : Math.min(L, Math.max(0, s));
      let k = segs.length - 1;
      while (k > 0 && starts[k] > x) k--;
      return segs[k].at(Math.min(segs[k].L, x - starts[k]));
    },
  };
}

const sketchFeature = (asm, ref) => {
  const inst = asm.instances.find((i) => i.id === ref?.inst);
  const f = inst && asm.parts[inst.part]?.part.features.find((x) => x.id === ref.sketch && x.type === 'sketch');
  return f ? { inst, f } : null;
};

export function worldPath(asm, builds, world, ref) {
  const got = sketchFeature(asm, ref);
  if (!got) return null;
  const frame = builds?.get(got.inst.part)?.frames?.get(got.f.id);
  const W = world?.get(got.inst.id) || got.inst.place;
  if (!frame) return null;
  const c = curveOf(got.f.sketch);
  if (c.error) return null;
  const n = V.norm(V.applyDir(W, V.cross(frame.x, frame.y)));   // x × y, not frame.n: a mirrored part's sketch frame is left-handed
  return {
    L: c.L, closed: c.closed, n,
    at: (s) => {
      const { p, t: tg } = c.at(s);
      return { p: V.applyMat(W, V.toWorld(frame, p[0], p[1])), t: V.norm(V.applyDir(W, V.add(V.mul(frame.x, tg[0]), V.mul(frame.y, tg[1])))) };
    },
  };
}

/** The sketches a path can be: one unbroken run, in a part that has built. A sketch no feature is made from comes first. */
export function pathChoices(asm, builds, skip = new Set()) {
  const out = [], seen = new Map();   // part id → [{ sketch, name, used }]
  for (const inst of asm.instances) {
    if (skip.has(inst.id) || inst.pat || inst.mir || inst.hs) continue;
    let list = seen.get(inst.part);
    if (!list) {
      const part = asm.parts[inst.part].part, build = builds?.get(inst.part);
      list = part.features.filter((f) => f.type === 'sketch' && !f.suppressed && build?.frames?.get(f.id) && !curveOf(f.sketch).error)
        .map((f) => ({ sketch: f.id, name: f.name, used: part.features.some((g) => g !== f && (g.sketch === f.id || g.profile === f.id)) }));
      seen.set(inst.part, list);
    }
    for (const s of list) out.push({ inst: inst.id, sketch: s.sketch, name: inst.name + ' · ' + s.name, used: s.used });
  }
  return out.sort((a, b) => Number(a.used) - Number(b.used));
}

/** On a closed path a part that would land back on the start is not counted. */
export const fitCount = (L, spacing, closed = false) => (closed ? Math.max(1, Math.ceil(L / spacing * (1 - 1e-12) - 1e-9)) : Math.floor(L / spacing * (1 + 1e-12) + 1e-9) + 1);

export const turnBetween = (n, t0, t1) => Math.atan2(V.dot(V.cross(t0, t1), n), V.dot(t0, t1)) * 180 / Math.PI;

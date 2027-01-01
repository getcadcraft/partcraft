/* SPDX-License-Identifier: Apache-2.0 */
/**
 * note-curves.js — MW.1710: where a note pinned to a sketch item sits, for plane sketches and 3D sketches (DOM-free, 64-bit).
 *
 * A note keeps the item's id and, on a curve, `t`: the share of the curve's length (0 to 1) from its start. Points have no `t`.
 *   itemCurve(part, ref, regen, data?) → { point: p } | { at(t) → p, nearest(p) → t } | null (not placeable now: the sketch is
 *   not built, is on a round face, or the item has no place). `data` = a 3D sketch being edited, instead of the built one.
 */
import * as S3 from './sketch3d.js';
import * as SK from './sketch.js';
import * as SP from './sketch-spline.js';
import * as CRV from './nurbs/curve.js';
import { frameOfNormal } from './sketch3d-arc.js';
import { toWorld } from './vec.js';

const TAU = 2 * Math.PI;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const clamp = (t) => Math.max(0, Math.min(1, t));

function segment(a, b) {
  const d = sub(b, a), l2 = dot(d, d);
  return {
    at: (t) => [a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t],
    nearest: (p) => (l2 < 1e-18 ? 0 : clamp(dot(sub(p, a), d) / l2)),
  };
}
/** A circle or an arc: from the angle 0 (the direction x), `sweep` radians towards y. */
function round(c, x, y, r, sweep) {
  return {
    at: (t) => { const g = sweep * t, cs = r * Math.cos(g), sn = r * Math.sin(g); return [c[0] + x[0] * cs + y[0] * sn, c[1] + x[1] * cs + y[1] * sn, c[2] + x[2] * cs + y[2] * sn]; },
    nearest: (p) => {
      const q = sub(p, c);
      let g = Math.atan2(dot(q, y), dot(q, x));
      if (g < 0) g += TAU;
      if (g > sweep) g = g - sweep < TAU - g ? sweep : 0;   // off the arc: the nearer end
      return g / sweep;
    },
  };
}
/** A free curve: the length is read from a fine table of parameters; the point itself is evaluated on the curve. */
function sampled(lo, hi, spans, point, closest) {
  const n = Math.max(64, Math.min(4096, spans * 64)), us = [], acc = [0];
  let prev = point(lo);
  us.push(lo);
  for (let i = 1; i <= n; i++) {
    const u = lo + (hi - lo) * i / n, q = point(u);
    us.push(u); acc.push(acc[i - 1] + Math.hypot(q[0] - prev[0], q[1] - prev[1], (q[2] || 0) - (prev[2] || 0)));
    prev = q;
  }
  const total = acc[n] || 1;
  const find = (arr, v) => { let a = 0, b = n; while (b - a > 1) { const m = (a + b) >> 1; if (arr[m] <= v) a = m; else b = m; } return a; };
  const between = (from, to, v) => { const i = find(from, v), w = from[i + 1] - from[i]; return to[i] + (to[i + 1] - to[i]) * (w > 0 ? (v - from[i]) / w : 0); };
  return {
    at: (t) => point(between(acc, us, clamp(t) * total)),
    nearest: (p) => clamp(between(us, acc, closest(p)) / total),
  };
}

const sideRef = /^(.+):(\d+)$/;

function item3d(sk, id) {
  const P = (pid) => { const e = S3.byId(sk, pid); return e ? S3.xyz(e) : null; };
  switch (S3.kindOf(sk, id)) {
    case 'point': return { point: P(id) };
    case 'line': { const l = sk.lines.find((x) => x.id === id), a = P(l.a), b = P(l.b); return a && b ? segment(a, b) : null; }
    case 'side': { const s = S3.sideOf(sk, id), a = P(s.a), b = P(s.b); return a && b ? segment(a, b) : null; }
    case 'arc': case 'circle': {
      const g = S3.curveGeometry(sk, id);
      const x = g.a ? unit(sub(g.a, g.c)) : frameOfNormal(g.n).x;
      return round(g.c, x, unit(cross(unit(g.n), x)), g.r, g.sweep);
    }
    case 'spline': {
      const c = S3.splineCurve(sk, S3.byId(sk, id)), [lo, hi] = CRV.domain(c);
      return sampled(lo, hi, c.cvs.length, (u) => CRV.point(c, u), (p) => CRV.closestParam(c, p).u);
    }
    case 'blend': {   // MW.1734: one that cannot be made just now has no place to point at
      const c = S3.blendCurveOf(sk, id);
      if (!c) return null;
      const [lo, hi] = CRV.domain(c);
      return sampled(lo, hi, c.cvs.length, (u) => CRV.point(c, u), (p) => CRV.closestParam(c, p).u);
    }
    case 'meet': {   // ORS4.25
      const c = S3.meetNurbs(S3.meetById(sk, id)), [lo, hi] = CRV.domain(c);
      return sampled(lo, hi, c.cvs.length, (u) => CRV.point(c, u), (p) => CRV.closestParam(c, p).u);
    }
    default: return null;
  }
}

function item2d(sk, frame, id) {
  const W = (uv) => toWorld(frame, uv[0], uv[1]);
  const flat = (p) => { const q = sub(p, frame.o); return [dot(q, frame.x), dot(q, frame.y)]; };
  if (id === SK.ORIGIN) return { point: W([0, 0]) };
  const side = sideRef.exec(id);
  if (side) {
    const e = SK.byId(sk, side[1]), k = Number(side[2]);
    if (e?.type !== 'spline' || k >= (e.closed ? e.pts.length : e.pts.length - 1)) return null;
    return segment(W(SK.pointXY(sk, e.pts[k])), W(SK.pointXY(sk, e.pts[(k + 1) % e.pts.length])));
  }
  const e = SK.byId(sk, id);
  if (!e) return null;
  if (e.type === 'point') return { point: W([e.x, e.y]) };
  if (e.type === 'line') return segment(W(SK.pointXY(sk, e.p1)), W(SK.pointXY(sk, e.p2)));
  if (e.type === 'circle' || e.type === 'arc') {
    const a = e.type === 'arc' ? SK.arcAngles(sk, e) : null;
    const c = a ? a.c : SK.pointXY(sk, e.c), r = a ? a.r : e.r, a0 = a ? a.a0 : 0;
    const x = sub(W([Math.cos(a0), Math.sin(a0)]), frame.o), y = sub(W([-Math.sin(a0), Math.cos(a0)]), frame.o);
    return round(W(c), x, y, r, a ? a.sweep : TAU);
  }
  if (SK.isBSCurve(e)) {
    const c = SK.curveBS(sk, e), [lo, hi] = SP.domain(c);
    const at = (u) => SP.pointAt(c, u);
    const s = sampled(lo, hi, c.poles.length, at, (p) => SP.closestParam(c, flat(p)));
    return { at: (t) => W(s.at(t)), nearest: s.nearest };
  }
  return null;
}

/** Is the item still in the sketch feature? (the feature holds the truth about what exists) */
export function itemExists(f, id) {
  if (f.type === 'sketch3d') return !f.sketch3d || S3.kindOf(f.sketch3d, id) !== null;
  const sk = f.sketch;
  if (!sk || !Array.isArray(sk.entities)) return true;
  if (id === SK.ORIGIN) return true;
  const side = sideRef.exec(id);
  if (side) { const e = sk.entities.find((x) => x.id === side[1]); return e?.type === 'spline' && Number(side[2]) < (e.closed ? e.pts.length : e.pts.length - 1); }
  return !!SK.byId(sk, id) || (sk.texts || []).some((e) => e.id === id);
}

export function itemCurve(part, ref, regen, data = null) {
  const f = (part.features || []).find((g) => g.id === ref.feature);
  if (!f || !ref.item) return null;
  try {
    if (f.type === 'sketch3d') {
      const built = regen?.results?.get(f.id);
      const sk = data || (built && built.status === 'ok' ? built.sketch3d || f.sketch3d : null);
      return sk ? item3d(sk, ref.item) : null;
    }
    const frame = regen?.frames?.get(f.id);
    if (f.type !== 'sketch' || !f.sketch || !frame || frame.round || regen.results?.get(f.id)?.status !== 'ok') return null;
    return item2d(f.sketch, frame, ref.item);
  } catch { return null; }   // a curve with no size has no place: the note stays where it was
}

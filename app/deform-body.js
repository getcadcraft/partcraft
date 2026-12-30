/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels go through t(); the rest are identifiers. */
/**
 * deform-body.js — 0.14 MW.288: the Deform feature's data and maths (DOM-free; Node tests read it too).
 *   deform { kind: 'twist' | 'taper' | 'bend' | 'bulge' | 'stretch',
 *            dir: DirRef (the axis: a main axis, an Axis reference, a sketch line),
 *            lo, hi (mm along the axis from the body's start end: before lo nothing moves, after hi the end section moves as one),
 *            amount (twist, bend: degrees; taper, bulge, stretch: a factor, 1 = no change),
 *            symmetric (the middle of lo…hi stays, each half takes its share; a Taper narrows towards both limits),
 *            turn (bend only: degrees the bend direction is turned about the axis), fineness (mm: the longest edge along the axis inside
 *            the limits after refining; 0 = chosen from the size of the change),
 *            bodies (0.16 MW.1625, bend only, optional: the body ids wrapped together, each staying a body; absent = the whole part) }
 * The map, with s the place along the axis and u = (s − lo) / (hi − lo) clamped to 0…1, (a, b) the other two coordinates:
 *   twist   turns (a, b) by amount · u about the axis (symmetric: amount · (u − ½)); beyond hi the whole end section is turned by amount.
 *   taper   scales (a, b) by 1 + (amount − 1) · u (symmetric: · |2u − 1|); beyond hi by amount.
 *   bulge   scales (a, b) by 1 + (amount − 1) · sin²(πu): widest in the middle, no slope at either limit, 1 outside.
 *   bend    the axis becomes a circular arc of angle amount over lo…hi (length kept on the axis), curling towards +a; beyond hi it goes on
 *           straight along the end tangent (symmetric: each half takes half the angle, the middle section stays put).
 *   stretch the stretch lo…hi becomes amount times as long, most near the middle, and the section scales by 1/√(local stretch), so
 *           the volume is kept; beyond hi everything moves along by (amount − 1) · (hi − lo).
 *   flow    (0.15 MW.614) lays the body along a curve (curve: sketch curves and model edges joined end to end, fit: 'keep' the length or 'stretch'
 *           lo…hi to the curve's whole length; amount = the twist from the curve's start to its end, degrees): flow-curve.js.
 * deformPoints() maps points, refine() splits the edges so the map has points to move. Built on the mesh kernel by deform-mesh.js.
 */
import { registerParamField } from './params-part.js';
import { makeReaders } from './design-features.js';
import { t } from './i18n.js';

export const DEFORM_KINDS = ['twist', 'taper', 'bend', 'bulge', 'stretch', 'flow'];   // flow: 0.15 MW.614
export const DEFORM_LABELS = { get deform() { return t('model.feature.deform'); } };
export const DEFORM_BASE = { deform: 'Deform' };
export const DEFORM_DEFAULTS = { deform: () => ({ kind: 'twist', dir: { kind: 'world', axis: 'z' }, lo: 0, hi: 50, amount: 90, symmetric: false, turn: 0, fineness: 0, curve: [], fit: 'keep' }) };
export const DEFORM_MAX_TRIS = 400000;
const label = (key) => ({ get label() { return t('deform.field.' + key); } });
registerParamField('deform', 'lo', { ...label('lo'), kind: 'length', min: -1e5, max: 1e5 });
registerParamField('deform', 'hi', { ...label('hi'), kind: 'length', min: -1e5, max: 1e5 });
registerParamField('deform', 'amount', { ...label('amount'), kind: 'number', min: -1e5, max: 1e5 });
registerParamField('deform', 'radius', { ...label('radius'), kind: 'length', min: 1e-3, max: 1e6 });   // 0.16 MW.1094: a bend given by its radius
registerParamField('deform', 'fineness', { ...label('fineness'), kind: 'length', min: 0, max: 1e5 });

const fin = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
/** What amount means for a kind: its unit and the range it may take. */
export const DEFORM_AMOUNT = {
  twist: { unit: 'deg', min: -3600, max: 3600 }, bend: { unit: 'deg', min: -350, max: 350 },
  taper: { unit: 'factor', min: 0.01, max: 100 }, bulge: { unit: 'factor', min: 0.05, max: 100 }, stretch: { unit: 'factor', min: 0.55, max: 100 },
  flow: { unit: 'deg', min: -3600, max: 3600 },   // 0.15 MW.614: the twist from the start of the curve to its end
};
/** 0.16 MW.1094: a bend given by its radius (by: 'radius')? */
export const bendByRadius = (f) => f.kind === 'bend' && f.by === 'radius';
const BEND_MAX = DEFORM_AMOUNT.bend.max;
/** 0.16 MW.1094: the angle (degrees, signed like `amount`) a bend by radius takes: (hi − lo) / radius in radians; symmetric halves take half each, the whole is the same.
 * A bend by angle: its amount. NaN when the radius or limits are not numbers. */
export function bendAngle(f) {
  if (!bendByRadius(f)) return f.amount;
  const deg = (((f.hi - f.lo) / f.radius) * 180) / Math.PI;
  return f.amount < 0 ? -deg : deg;
}
/** 0.16 MW.1094: the radius that gives `angle` (degrees, sign ignored) over lo…hi, kept inside the field's range. */
export const radiusForAngle = (lo, hi, angle) => Math.min(1e6, Math.max(1e-3, ((hi - lo) / ((Math.abs(angle) * Math.PI) / 180))));
/** 0.16 MW.1094: the feature with `amount` taken from the radius when the bend is by radius (the map, the reach and the handles read amount). Same object otherwise. */
export function deformEff(f) {
  if (!bendByRadius(f)) return f;
  const a = bendAngle(f);
  return Number.isFinite(a) ? { ...f, amount: a } : f;
}
/** 0.16 MW.1094: keep `amount` in step with a bend by radius (so an earlier release reads a plain angle bend). Call after changing lo, hi or radius. */
export function syncBend(g) { if (bendByRadius(g)) { const a = bendAngle(g); if (Number.isFinite(a)) g.amount = a; } }
/** 0.16 MW.1094: what the step refuses on top of the numbers being valid: { key, vars } or null. A radius that needs more than the bend's largest angle. */
export function deformRefusal(f) {
  const key = deformProblem(f);
  if (key) return { key, vars: {} };
  if (bendByRadius(f)) {
    const ang = Math.abs(bendAngle(f));
    if (ang > BEND_MAX + 1e-9) return { key: 'deform.err.radius_turn', vars: { radius: String(+f.radius.toFixed(4)), angle: String(+ang.toFixed(2)), max: String(BEND_MAX), least: String(+(Math.ceil(radiusForAngle(f.lo, f.hi, BEND_MAX) * 1000) / 1000).toFixed(3)) } };
  }
  return null;
}
/**
 * 0.16 MW.1094: wrap round a picked line. axis = { origin, axis } the deform's own axis line; line = { p, d } the picked line. The line must be square to the axis
 * (within 1°) and not cross it. → { radius, turn } (turn: degrees about the axis from the frame's own `a` to the side the line lies, −180…180) or { error: 'square' | 'cross' }.
 */
export function wrapFromLine({ origin, axis }, { p, d }) {
  const w = unit(axis), dl = unit(d);
  if (Math.abs(dot(w, dl)) > Math.sin(Math.PI / 180)) return { error: 'square' };
  const q = sub(p, origin), v = sub(q, [w[0] * dot(q, w), w[1] * dot(q, w), w[2] * dot(q, w)]);   // the line's anchor, across the axis
  const dp = unit(sub(dl, [w[0] * dot(dl, w), w[1] * dot(dl, w), w[2] * dot(dl, w)]));
  const c = sub(v, [dp[0] * dot(v, dp), dp[1] * dot(v, dp), dp[2] * dot(v, dp)]), radius = Math.hypot(c[0], c[1], c[2]);
  if (!(radius > 1e-6)) return { error: 'cross' };
  const fr = deformFrame(w, 0), b0 = cross(w, fr.a);
  let turn = (Math.atan2(dot(c, b0), dot(c, fr.a)) * 180) / Math.PI;
  if (turn <= -180) turn += 360;
  return { radius, turn };
}

/** The one thing wrong with the numbers, as a language key, or null. */
export function deformProblem(f) {
  if (!DEFORM_KINDS.includes(f.kind)) return 'deform.err.kind';
  if (!fin(f.lo, -1e5, 1e5) || !fin(f.hi, -1e5, 1e5)) return 'deform.err.limits';
  if (!(f.hi > f.lo)) return 'deform.err.limits_order';
  const a = DEFORM_AMOUNT[f.kind];
  if (f.by !== undefined && f.by !== 'angle' && !(f.by === 'radius' && f.kind === 'bend')) return 'deform.err.by';
  if (bendByRadius(f)) { if (!fin(f.radius, 1e-3, 1e6)) return 'deform.err.radius'; }   // the angle it gives is checked by deformRefusal (a refused radius can be saved)
  else if (!fin(f.amount, a.min, a.max)) return a.unit === 'deg' ? 'deform.err.angle' : 'deform.err.factor_' + f.kind;
  if (f.turn !== undefined && !fin(f.turn, -3600, 3600)) return 'deform.err.turn';
  if (f.fineness !== undefined && f.fineness !== 0 && !fin(f.fineness, 1e-3, 1e5)) return 'deform.err.fineness';
  if (f.kind === 'flow') {   // 0.15 MW.614
    if (!Array.isArray(f.curve) || !f.curve.length) return 'deform.err.flow_none';
    if (f.fit !== 'keep' && f.fit !== 'stretch') return 'deform.err.flow_fit';
  }
  return null;
}

export function readDeform(f, g, c) {
  const need = (ok, key) => { if (!ok) throw new Error(t(key, { name: g.name })); };
  g.dir = c.readDir(f.dir, c.ids, c.types);
  Object.assign(g, { kind: f.kind, lo: f.lo, hi: f.hi, amount: f.amount, symmetric: f.symmetric === true, turn: f.turn ?? 0, fineness: f.fineness ?? 0 });
  if (f.kind === 'flow' || f.curve !== undefined) {   // 0.15 MW.614: the curve the body is laid along (sketch curves, model edges) and whether its length is kept
    const R = makeReaders(c);
    g.curve = f.curve === undefined || f.curve === null ? [] : R.list(f.curve, R.pathItem, 200, 'model.file.list.the_path');
    g.fit = f.fit === 'stretch' ? 'stretch' : 'keep';
  }
  if (f.kind === 'bend' && f.by === 'radius') { g.by = 'radius'; g.radius = f.radius; const a = bendAngle(g); if (Number.isFinite(a)) g.amount = a; }   // 0.16 MW.1094
  if (f.kind === 'bend' && f.bodies !== undefined && f.bodies !== null) {   // 0.16 MW.1625
    need(Array.isArray(f.bodies) && f.bodies.length <= 500 && f.bodies.every((b) => typeof b === 'string' && BODY_ID.test(b) && bodyMakers(b).every((x) => c.ids.has(x))), 'deform.file.bad.values');
    if (f.bodies.length) g.bodies = [...new Set(f.bodies)];
  }
  need(deformProblem(g) === null, 'deform.file.bad.values');
}
export const usesDeform = (part) => part.features.some((f) => f.type === 'deform');
const BODY_ID = /^f\d+(?::\d+)?(?:@f\d+#\d+)*$/;
const bodyMakers = (id) => String(id).match(/f\d+/g) || [];
/** 0.16 MW.1625: a wrap of several bodies, each staying a body (an older PartCraft would bend the whole part, so the file says it is newer). */
export const usesDeformBodies = (part) => part.features.some((f) => f.type === 'deform' && f.bodies?.length > 0);
/** Feature ids a deform depends on (its axis, when it is a reference or a sketch line). */
export const deformDeps = (f) => (f.type === 'deform' ? [...(f.dir && (f.dir.kind === 'ref' || f.dir.kind === 'axis') ? [f.dir.feature] : []), ...(f.curve || []).filter((x) => x.sketch).map((x) => x.sketch), ...(f.bodies || []).flatMap(bodyMakers)] : []);   // 0.15 MW.614: and the sketches of a flow's curve

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** The frame of a deform: its axis and two unit vectors across it ('a' is the side a bend curls towards, turned by `turn` degrees). */
export function deformFrame(axis, turn = 0) {
  const w = unit(axis);
  const a0 = unit(cross(w, Math.abs(w[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), b0 = cross(w, a0);
  const th = (turn * Math.PI) / 180, c = Math.cos(th), s = Math.sin(th);
  const a = [a0[0] * c + b0[0] * s, a0[1] * c + b0[1] * s, a0[2] * c + b0[2] * s];
  return { w, a, b: cross(w, a) };
}

/** The map as a function of the local coordinates (s along the axis, a and b across) → [s', a', b']. `o` = { kind, lo, hi, amount, symmetric }. */
export function deformMap({ kind, lo, hi, amount, symmetric = false }) {
  const W = hi - lo;
  if (!(W > 0)) throw new Error('deform: hi must be above lo');   // i18n-ignore: developer error (checked by deformProblem first)
  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  if (kind === 'twist') {
    const th = (amount * Math.PI) / 180;
    return (s, a, b) => { const u = clamp01((s - lo) / W), g = symmetric ? th * (u - 0.5) : th * u, c = Math.cos(g), n = Math.sin(g); return [s, a * c - b * n, a * n + b * c]; };
  }
  if (kind === 'taper') return (s, a, b) => { const u = clamp01((s - lo) / W), f = 1 + (amount - 1) * (symmetric ? Math.abs(2 * u - 1) : u); return [s, a * f, b * f]; };
  if (kind === 'bulge') return (s, a, b) => { const u = clamp01((s - lo) / W), q = Math.sin(Math.PI * u), f = 1 + (amount - 1) * q * q; return [s, a * f, b * f]; };
  if (kind === 'stretch') {
    const e = amount, shift = symmetric ? -W * (e - 1) / 2 : 0, tau = 2 * Math.PI;
    return (s, a, b) => {
      if (s <= lo) return [s + shift, a, b];
      if (s >= hi) return [s + W * (e - 1) + shift, a, b];
      const u = (s - lo) / W, c = 1 / Math.sqrt(1 + (e - 1) * (1 - Math.cos(tau * u)));
      return [lo + W * (e * u - (e - 1) * Math.sin(tau * u) / tau) + shift, a * c, b * c];
    };
  }
  if (kind === 'bend') {
    const th = (amount * Math.PI) / 180;
    if (Math.abs(th) < 1e-12) return (s, a, b) => [s, a, b];
    // an arc over [from, from + Wb] of angle ang, curling towards +a; straight before and after
    const arc = (from, Wb, ang) => {
      const R = Wb / ang, c = Math.cos(ang), n = Math.sin(ang);
      return (s, a) => {
        const u = Math.min(Math.max(s - from, 0), Wb), ph = u / R, rr = R - a;
        let ns = from + rr * Math.sin(ph), na = R - rr * Math.cos(ph);
        if (s < from) ns += s - from; else if (s > from + Wb) { ns += (s - from - Wb) * c; na += (s - from - Wb) * n; }
        return [ns, na];
      };
    };
    if (!symmetric) { const m = arc(lo, W, th); return (s, a, b) => { const [ns, na] = m(s, a); return [ns, na, b]; }; }
    const mid = lo + W / 2, m = arc(mid, W / 2, th / 2);
    return (s, a, b) => {
      if (s >= mid) { const [ns, na] = m(s, a); return [ns, na, b]; }
      const [ns, na] = m(2 * mid - s, a);
      return [2 * mid - ns, na, b];
    };
  }
  throw new Error('deform: unknown kind');   // i18n-ignore: developer error
}

/**
 * Points mapped. points: flat [x, y, z, …] (any typed array) or a list of [x, y, z]; o = { kind, origin: [x, y, z] (where s = 0),
 * axis: [x, y, z], lo, hi, amount, symmetric, turn } → a Float64Array, flat. Bend: points that lie on or beyond the centre of the
 * curve (a ≥ R, the radius) cannot be bent: `bendReach(points, o)` says how far from the axis they are, so the caller can refuse.
 */
export function deformPoints(points, o) {
  const flat = typeof points[0] === 'number' ? points : Float64Array.from(points.flat());
  const n = flat.length / 3, out = new Float64Array(flat.length);
  const fr = deformFrame(o.axis, o.turn || 0), map = deformMap(o), org = o.origin || [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const p = [flat[i * 3] - org[0], flat[i * 3 + 1] - org[1], flat[i * 3 + 2] - org[2]];
    const [s, a, b] = map(dot(p, fr.w), dot(p, fr.a), dot(p, fr.b));
    for (let k = 0; k < 3; k++) out[i * 3 + k] = org[k] + fr.w[k] * s + fr.a[k] * a + fr.b[k] * b;
  }
  return out;
}

/** For a bend: the radius of the arc and the largest distance a point reaches towards its centre (a bend needs a < R). → { R, reach }. */
export function bendReach(points, o) {
  const flat = typeof points[0] === 'number' ? points : Float64Array.from(points.flat());
  const fr = deformFrame(o.axis, o.turn || 0), org = o.origin || [0, 0, 0], th = (o.amount * Math.PI) / 180;
  const W = o.symmetric ? (o.hi - o.lo) / 2 : o.hi - o.lo, R = W / (o.symmetric ? th / 2 : th);
  let reach = -Infinity;
  for (let i = 0; i < flat.length; i += 3) {
    const a = dot(sub([flat[i], flat[i + 1], flat[i + 2]], org), fr.a);
    reach = Math.max(reach, R > 0 ? a : -a);
  }
  return { R: Math.abs(R), reach };
}

/**
 * Split the triangles' edges along the axis until none inside lo…hi is longer than maxEdge along it; an edge that crosses lo or hi is
 * split there (so the limits are on mesh edges), any other at its middle. mesh = { positions (flat), indices }; axis, origin as above.
 * → { positions: Float64Array (the first points are the old ones, in order), indices: Uint32Array, parent: Uint32Array (the old triangle each
 * new one came from), passes }. Throws Error with `tooMany` set (and `tris`) when the result would pass maxTris.
 */
export function refine(mesh, maxEdge, { axis, origin = [0, 0, 0], lo, hi, maxTris = DEFORM_MAX_TRIS }) {
  const w = unit(axis);
  const P = Array.from(mesh.positions, Number), s = [];
  for (let i = 0; i < P.length; i += 3) s.push((P[i] - origin[0]) * w[0] + (P[i + 1] - origin[1]) * w[1] + (P[i + 2] - origin[2]) * w[2]);
  let I = Array.from(mesh.indices), parent = Array.from({ length: I.length / 3 }, (_, i) => i);
  const eps = 1e-7 * (Math.abs(hi - lo) + 1), key = (u, v) => (u < v ? u * 4294967296 + v : v * 4294967296 + u);
  let passes = 0;
  for (; passes < 40; passes++) {
    const mid = new Map(), seen = new Set();
    for (let k = 0; k < I.length; k++) {
      const u = I[k], v = I[k % 3 === 2 ? k - 2 : k + 1], kk = key(u, v);
      if (seen.has(kk)) continue;
      seen.add(kk);
      const s0 = Math.min(s[u], s[v]), s1 = Math.max(s[u], s[v]);
      let at = null;
      if (s0 < lo - eps && s1 > lo + eps) at = lo;
      else if (s0 < hi - eps && s1 > hi + eps) at = hi;
      else if (Math.min(s1, hi) - Math.max(s0, lo) > maxEdge * (1 + 1e-9)) at = (s0 + s1) / 2;
      if (at === null) continue;
      const q = (at - s[u]) / (s[v] - s[u]);   // from the end u of this edge, whichever order it is met in
      const a = Math.min(u, v), b = Math.max(u, v), qq = a === u ? q : 1 - q;
      const m = s.length;
      for (let c = 0; c < 3; c++) P.push(P[a * 3 + c] + (P[b * 3 + c] - P[a * 3 + c]) * qq);
      s.push(at);
      mid.set(kk, m);
    }
    if (!mid.size) break;
    const J = [], par = [];
    for (let t = 0; t < I.length; t += 3) {
      const v = [I[t], I[t + 1], I[t + 2]], m = [0, 1, 2].map((e) => mid.get(key(v[e], v[(e + 1) % 3])));
      const sp = m.map((x) => x !== undefined), n = sp.filter(Boolean).length, p = parent[t / 3];
      const push = (a, b, c) => { J.push(a, b, c); par.push(p); };
      if (n === 0) push(v[0], v[1], v[2]);
      else if (n === 1) { const k = sp.indexOf(true), x = v[k], y = v[(k + 1) % 3], z = v[(k + 2) % 3]; push(x, m[k], z); push(m[k], y, z); }
      else if (n === 2) { const k = sp.indexOf(false), a = v[(k + 1) % 3], b = v[(k + 2) % 3], c = v[k], m0 = m[(k + 1) % 3], m1 = m[(k + 2) % 3]; push(m0, b, m1); push(a, m0, c); push(m0, m1, c); }
      else { push(v[0], m[0], m[2]); push(m[0], v[1], m[1]); push(m[2], m[1], v[2]); push(m[0], m[1], m[2]); }
    }
    I = J; parent = par;
    if (I.length / 3 > maxTris) { const e = new Error('deform: too many triangles'); e.tooMany = true; e.tris = I.length / 3; throw e; }   // i18n-ignore: developer error, the kernel words it
  }
  return { positions: Float64Array.from(P), indices: Uint32Array.from(I), parent: Uint32Array.from(parent), passes };
}

/** How fine to refine when the feature says 0: about 3° of a twist or bend per step, otherwise 1/40 of the span; never over 1/200. */
export function autoFineness(f, span) {
  const turns = f.kind === 'twist' || f.kind === 'bend' ? Math.abs(f.amount) / 3 : 0;
  return span / Math.min(2000, Math.max(40, Math.ceil(turns)));
}

/** 0.14 MW.288: the axis of a flat picked face (pick: { normal, point, tris }): its normal through the middle of the face (area-weighted centre of
 * its triangles in `mesh`; the picked point when the triangles are not known). Returns a fixed direction reference. */
export function faceAxisDir(pk, mesh) {
  let o = pk.point;
  if (mesh?.indices && pk.tris?.length) {
    const P0 = mesh.positions, I = mesh.indices; let A = 0; const c = [0, 0, 0];
    for (const ti of pk.tris) {
      const a = I[ti * 3] * 3, b = I[ti * 3 + 1] * 3, d = I[ti * 3 + 2] * 3;
      const u = [P0[b] - P0[a], P0[b + 1] - P0[a + 1], P0[b + 2] - P0[a + 2]], w = [P0[d] - P0[a], P0[d + 1] - P0[a + 1], P0[d + 2] - P0[a + 2]];
      const ar = Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2;
      for (let k = 0; k < 3; k++) c[k] += ar * (P0[a + k] + P0[b + k] + P0[d + k]) / 3;
      A += ar;
    }
    if (A > 1e-12) o = c.map((x) => x / A);
  }
  const n = pk.normal, L = Math.hypot(n[0], n[1], n[2]) || 1;
  return { kind: 'fixed', o: o.map((v) => +v.toFixed(6)), d: n.map((v) => v / L) };
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * helix.js — the Helix reference curve and the Coil feature (springs), 0.13 MW.2 (DOM-free).
 *
 *   helix { axis: DirRef (null = world Z), start: PointRef | null (the centre; null = a point on the axis: the world origin for
 *           a world axis, else the axis' own point), radius, pitch, by: 'turns' | 'height', turns, height, angle (° start
 *           angle about the axis), hand: 'right' | 'left', taper (° conical: the radius grows by tan(taper) per mm of height) }
 *   coil  { helix: id of a Helix feature | null (null = the coil's own helix: the same fields as a helix, below),
 *           ...the helix fields..., profile: 'circle' | 'sketch', wire (circle: diameter mm), sketch (a closed outline drawn in
 *           a plane that holds the axis), op: 'add' | 'cut' | 'intersect' | 'new',
 *           startEnd, endEnd: 'open' | 'closed' | 'ground' (absent = open), closedTurns, blendTurns (0.14 MW.195, round wire only) }
 *
 * Closed ends (0.14 MW.195): the rise stops being pitch x turns and follows `coilPath`: over the closed turns one turn rises by the
 * wire's diameter plus END_GAP (so the turns lie on each other without fusing), over the blend turns the rise per turn goes by a
 * smoothstep to the pitch, the middle keeps the pitch. A ground end is cut flat, square to the axis, GROUND_DEPTH of the wire in
 * from the outside of the end turn (about three quarters of a turn is flat, the tip a quarter of the wire thick).
 *
 * A Helix is reference geometry like a plane or an axis: no solid, drawn in the view as a curve, selectable, editable. A Coil is the
 * profile moved along a helix: every point of the profile turns about the axis and rises by pitch per turn (a screw motion), so a
 * circle of the wire's diameter centred on the helix is a spring, and a sketch outline is a thread-like groove or rib. The profile
 * sits in a plane through the axis (a circle: at the helix' start angle; a sketch: where the sketch is), as the frame of a screw.
 *
 * The mesh kernel builds the solid directly as a closed manifold mesh (`coilMesh`: sections along the screw motion, the two ends
 * capped flat), kernel.js applies the usual boolean. The volume of a coil is A · 2π · (centroid radius) · turns exactly (Pappus for
 * the turning, the rising does not change a screw's volume); for a round wire it is within ~1 % of π(d/2)² times the helix length.
 */
import * as V from './vec.js';
import { registerParamField } from './params-part.js';
import { refDeps } from './design-features.js';
import { t } from './i18n.js';

// the types' names for people, read when shown (getters: never translated at import)
export const HELIX_LABELS = { get helix() { return t('model.feature.helix'); }, get coil() { return t('model.feature.coil'); } };
export const HELIX_BASE = { helix: 'Helix', coil: 'Coil' };
export const HELIX_TYPES = new Set(['helix', 'coil']);
export const HELIX_ICONS = { helix: 'tornado', coil: 'hurricane' };
export const HELIX_HANDS = ['right', 'left'];
export const HELIX_BY = ['turns', 'height'];
const OPS = ['add', 'cut', 'intersect', 'new'];

const helixFields = () => ({ axis: { kind: 'world', axis: 'z' }, start: null, radius: 10, pitch: 4, by: 'turns', turns: 6, height: 24, angle: 0, hand: 'right', taper: 0 });
export const HELIX_DEFAULTS = {
  helix: () => helixFields(),
  coil: () => ({ helix: null, ...helixFields(), profile: 'circle', wire: 2, sketch: null, op: 'add' }),
};

const fieldLabel = (key) => ({ get label() { return t('helix.field.' + key); } });
for (const type of ['helix', 'coil']) {
  const own = (f) => type === 'helix' || !f.helix;
  registerParamField(type, 'radius', { ...fieldLabel('radius'), kind: 'length', min: 1e-6, max: 1e6, when: own });
  registerParamField(type, 'pitch', { ...fieldLabel('pitch'), kind: 'length', min: 1e-6, max: 1e6, when: own });
  registerParamField(type, 'turns', { ...fieldLabel('turns'), kind: 'number', min: 1e-3, max: 1000, when: (f) => own(f) && f.by !== 'height' });
  registerParamField(type, 'height', { ...fieldLabel('height'), kind: 'length', min: 1e-6, max: 1e7, when: (f) => own(f) && f.by === 'height' });
  registerParamField(type, 'angle', { ...fieldLabel('angle'), kind: 'angle', min: -3600, max: 3600, when: own });
  registerParamField(type, 'taper', { ...fieldLabel('taper'), kind: 'angle', min: -89, max: 89, when: own });
}
registerParamField('coil', 'wire', { ...fieldLabel('wire'), kind: 'length', min: 1e-6, max: 1e5, when: (f) => f.profile !== 'sketch' });
registerParamField('coil', 'closedTurns', { ...fieldLabel('closed_turns'), kind: 'number', min: 0.5, max: 3, when: (f) => !!coilEnds(f) });
registerParamField('coil', 'blendTurns', { ...fieldLabel('blend_turns'), kind: 'number', min: 0.25, max: 2, when: (f) => !!coilEnds(f) });

// ---------------------------------------------------------------- closed and ground ends (0.14 MW.195)

export const COIL_ENDS = ['open', 'closed', 'ground'];
export const END_GAP = 0.02;        // mm between closed turns
export const GROUND_DEPTH = 0.75;   // of the wire's diameter, from the outside of the end turn to the grinding plane
export const END_DEFAULTS = { closedTurns: 1, blendTurns: 0.5 };

/** A coil's end settings { start, end, closed (turns), blend (turns) }, or null: both ends open, or a sketch outline (no ends there). */
export function coilEnds(f) {
  if (f.profile === 'sketch') return null;
  const start = f.startEnd || 'open', end = f.endEnd || 'open';
  if (start === 'open' && end === 'open') return null;
  return { start, end, closed: f.closedTurns ?? END_DEFAULTS.closedTurns, blend: f.blendTurns ?? END_DEFAULTS.blendTurns };
}

/**
 * helixDims for a coil with closed ends: the same object with `turns` (total), `height` (the centre line's rise), `riseAt(turn)`
 * (the rise after that many turns), `ends` and `active` (total less the closed turns). By height, the typed height stays the
 * centre line's rise and the turns follow from it. → { error: key, args } when the numbers cannot make such ends.
 */
export function coilPath(d, ends, wire) {
  const p = d.pitch, g = wire + END_GAP, c = ends.closed, b = ends.blend;
  const at0 = ends.start !== 'open', at1 = ends.end !== 'open', k = (at0 ? 1 : 0) + (at1 ? 1 : 0);
  const say = (v) => String(+v.toFixed(3));
  if (!(p >= g)) return { error: 'coil.err.end_pitch', args: { pitch: say(p), wire: say(wire), least: say(g) } };
  const zone = c * g + b * (g + p) / 2;   // the rise of one closed end: its closed turns and its blend
  const N = d.by === 'height' ? k * (c + b) + (d.height - k * zone) / p : d.turns;
  if (!(N - k * c >= 1 - 1e-9)) return { error: 'coil.err.end_turns', args: { total: say(N), closed: say(k * c) } };
  if (!(N - k * c >= k * b - 1e-9)) return { error: 'coil.err.end_blend', args: { total: say(N), need: say(k * (c + b)) } };
  const z0 = at0 ? c + b : 0, z1 = at1 ? c + b : 0;
  const height = (at0 ? zone : 0) + (at1 ? zone : 0) + p * (N - z0 - z1);
  // from a closed end inwards: closed turns, then the blend (the integral of a smoothstep is x^3 - x^4/2), then the pitch
  const lead = (n) => {
    if (n <= c) return g * n;
    if (n >= c + b) return zone + p * (n - c - b);
    const x = (n - c) / b;
    return g * n + (p - g) * b * x * x * x * (1 - x / 2);
  };
  const riseAt = (n) => (at1 && n > N - z1 ? height - lead(N - n) : at0 ? lead(n) : p * n);
  return { ...d, turns: N, height, riseAt, ends, active: N - k * c };
}

/** The panel's numbers for closed ends (mm). solid (every turn on the next) is null for a conical spring, whose turns nest. */
export function coilLengths(d, wire) {
  const cuts = ((d.ends.start === 'ground' ? 1 : 0) + (d.ends.end === 'ground' ? 1 : 0)) * GROUND_DEPTH * wire;
  return { active: d.active, total: d.turns, free: d.height + wire - cuts, solid: d.taper ? null : (d.turns + 1) * wire - cuts };
}

// ---------------------------------------------------------------- the maths

/** The helix' numbers from a helix feature or a coil's own fields: { radius, pitch, turns, height, taper (°), angle (°), hand, sign (±1: the turning sense about +axis) }. */
export function helixDims(h) {
  const byHeight = h.by === 'height';
  const turns = byHeight ? h.height / h.pitch : h.turns;
  const height = byHeight ? h.height : h.turns * h.pitch;
  const hand = h.hand === 'left' ? 'left' : 'right';
  return { radius: h.radius, pitch: h.pitch, turns, height, by: byHeight ? 'height' : 'turns', taper: h.taper || 0, angle: h.angle || 0, hand, sign: hand === 'left' ? -1 : 1 };
}

/** A message key (helix.err.*) when the numbers cannot make a helix, else null. */
export function helixProblem(h) {
  const d = helixDims(h);
  if (![d.radius, d.pitch, d.turns, d.height].every((v) => Number.isFinite(v) && v > 0)) return 'helix.err.positive';
  if (!(Math.abs(d.taper) < 89)) return 'helix.err.taper';
  const rEnd = d.radius + d.height * Math.tan(d.taper * Math.PI / 180);
  if (!(rEnd > 1e-9 * d.radius)) return 'helix.err.taper_closes';
  return null;
}

/** The frame of a helix: o the centre, z the axis (unit), x the direction at angle 0, y = z × x. */
export function helixFrame(o, d, angleDeg = 0) {
  const z = V.norm(d);
  let x = Math.abs(z[1]) > 0.9 ? V.norm(V.sub([1, 0, 0], V.mul(z, z[0]))) : V.norm(V.cross([0, 1, 0], z));   // as V.frameFor's x
  let y = V.cross(z, x);
  const a = angleDeg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  x = V.add(V.mul(x, c), V.mul(y, s)); y = V.cross(z, x);
  return { o: [...o], x, y, z };
}

/** The helix' centre line at a rise u (0 … height): the point. */
export function helixPoint(d, fr, u) {
  const th = d.sign * 2 * Math.PI * u / d.pitch, r = d.radius + u * Math.tan(d.taper * Math.PI / 180);
  return V.add(V.add(fr.o, V.mul(V.add(V.mul(fr.x, Math.cos(th)), V.mul(fr.y, Math.sin(th))), r)), V.mul(fr.z, u));
}

/** The helix as a polyline of `perTurn` segments a turn (at least 8 in all). */
export function helixPolyline(d, fr, perTurn = 48) {
  const n = Math.max(8, Math.ceil(d.turns * perTurn));
  const pts = [];
  for (let k = 0; k <= n; k++) pts.push(helixPoint(d, fr, d.height * k / n));
  return pts;
}

/** The length of the centre line: closed form for a straight helix; summed over a fine polyline when it tapers. */
export function helixLength(d) {
  if (d.riseAt) {   // closed ends: the rise is not even, so sum a fine polyline
    const n = Math.max(64, Math.ceil(d.turns * 256)), tan = Math.tan(d.taper * Math.PI / 180), step = 2 * Math.PI * d.turns / n;
    let len = 0, u0 = 0;
    for (let k = 1; k <= n; k++) {
      const u1 = d.riseAt(d.turns * k / n), r0 = d.radius + u0 * tan, r1 = d.radius + u1 * tan;
      len += Math.sqrt(r0 * r0 + r1 * r1 - 2 * r0 * r1 * Math.cos(step) + (u1 - u0) ** 2);
      u0 = u1;
    }
    return len;
  }
  if (!d.taper) return d.turns * Math.hypot(2 * Math.PI * d.radius, d.pitch);
  const n = Math.max(64, Math.ceil(d.turns * 256)), fr = helixFrame([0, 0, 0], [0, 0, 1], 0);
  let len = 0, prev = helixPoint(d, fr, 0);
  for (let k = 1; k <= n; k++) { const p = helixPoint(d, fr, d.height * k / n); len += V.len(V.sub(p, prev)); prev = p; }
  return len;
}

/** A circle of radius `r` centred (rho, 0) in the (radius, axial) plane as a counter-clockwise polygon of m corners. */
export function circleLoop(rho, r, m) {
  const out = [];
  for (let i = 0; i < m; i++) { const a = 2 * Math.PI * i / m; out.push([rho + r * Math.cos(a), r * Math.sin(a)]); }
  return out;
}

/** Ear clipping: triangles [a, b, c] (indices into P) of the simple polygon `idx` (indices into P, in order), the same sense as `idx`. null when it cannot. */
export function earClip(P, idx) {
  let area = 0;
  for (let i = 0; i < idx.length; i++) { const a = P[idx[i]], b = P[idx[(i + 1) % idx.length]]; area += a[0] * b[1] - b[0] * a[1]; }
  const s = area >= 0 ? 1 : -1;
  const list = idx.slice(), out = [];
  const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
  while (list.length > 3) {
    let cut = false;
    for (let i = 0; i < list.length && !cut; i++) {
      const ia = list[(i + list.length - 1) % list.length], ib = list[i], ic = list[(i + 1) % list.length];
      const a = P[ia], b = P[ib], c = P[ic];
      if (cr(a, b, c) * s <= 1e-14) continue;
      let inside = false;
      for (const q of list) {
        if (q === ia || q === ib || q === ic) continue;
        const p = P[q];
        if (cr(a, b, p) * s >= 0 && cr(b, c, p) * s >= 0 && cr(c, a, p) * s >= 0) { inside = true; break; }
      }
      if (inside) continue;
      out.push([ia, ib, ic]); list.splice(i, 1); cut = true;
    }
    if (!cut) return null;
  }
  out.push([list[0], list[1], list[2]]);
  return out;
}

/**
 * The coil as a closed triangle mesh. `loop`: the profile as [[rho, z]…] in the (radius, axial) half-plane at the start (any simple
 * polygon, either sense); `d`: helixDims; `fr`: helixFrame; `steps`: sections a turn. Every corner turns by sign·2π·rise/pitch and
 * rises with the screw (its radius changes by tan(taper) per mm of rise). → { positions: Float32Array, tris: Uint32Array,
 * faceID: Uint32Array (0 side, 1 start cap, 2 end cap), K (sections), ends: { start, end } the two end frames } or { error: key }.
 */
export function coilMesh(loop, d, fr, steps) {
  const m = loop.length, tan = Math.tan(d.taper * Math.PI / 180);
  const K = Math.max(2, Math.ceil(d.turns * steps));
  if ((K + 1) * m > 3e6) return { error: 'coil.err.too_big' };
  const caps = earClip(loop, [...Array(m).keys()]);
  if (!caps) return { error: 'coil.err.outline' };
  let lo = Infinity, hi = -Infinity;
  for (const [rho, z] of loop) { lo = Math.min(lo, z); hi = Math.max(hi, z); if (!(rho + Math.min(0, d.height * tan) > 1e-9)) return { error: 'coil.err.near_axis' }; }
  if (!(d.pitch >= (hi - lo) * 1.0005)) return { error: 'coil.err.overlap' };
  const pos = new Float32Array((K + 1) * m * 3);
  for (let k = 0; k <= K; k++) {
    const u = d.riseAt ? d.riseAt(d.turns * k / K) : d.height * k / K;
    const th = d.riseAt ? d.sign * 2 * Math.PI * d.turns * k / K : d.sign * 2 * Math.PI * u / d.pitch, c = Math.cos(th), s = Math.sin(th);
    for (let i = 0; i < m; i++) {
      const r = loop[i][0] + u * tan, z = loop[i][1] + u;
      const o = (k * m + i) * 3;
      pos[o] = fr.o[0] + r * (c * fr.x[0] + s * fr.y[0]) + z * fr.z[0];
      pos[o + 1] = fr.o[1] + r * (c * fr.x[1] + s * fr.y[1]) + z * fr.z[1];
      pos[o + 2] = fr.o[2] + r * (c * fr.x[2] + s * fr.y[2]) + z * fr.z[2];
    }
  }
  const nt = K * m * 2 + 2 * caps.length;
  const tris = new Uint32Array(nt * 3), faceID = new Uint32Array(nt);
  let q = 0;
  const push = (a, b, c, f) => { tris[q * 3] = a; tris[q * 3 + 1] = b; tris[q * 3 + 2] = c; faceID[q++] = f; };
  for (let k = 0; k < K; k++) for (let i = 0; i < m; i++) {
    const a = k * m + i, b = k * m + (i + 1) % m, c = (k + 1) * m + (i + 1) % m, e = (k + 1) * m + i;
    push(a, b, c, 0); push(a, c, e, 0);
  }
  // the start cap runs against the side's edge sense (descending), the end cap with it
  const desc = [...Array(m).keys()].reverse(), capStart = earClip(loop, desc);
  for (const [a, b, c] of capStart) push(a, b, c, 1);
  for (const [a, b, c] of caps) push(K * m + a, K * m + b, K * m + c, 2);
  // outward: a positive signed volume
  let vol = 0;
  for (let i = 0; i < nt; i++) {
    const a = tris[i * 3] * 3, b = tris[i * 3 + 1] * 3, c = tris[i * 3 + 2] * 3;
    vol += (pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) - pos[a + 1] * (pos[b] * pos[c + 2] - pos[b + 2] * pos[c]) + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c])) / 6;
  }
  if (vol < 0) for (let i = 0; i < nt; i++) { const x = tris[i * 3 + 1]; tris[i * 3 + 1] = tris[i * 3 + 2]; tris[i * 3 + 2] = x; }
  const endAt = (th) => ({ th, n: V.add(V.mul(fr.x, -Math.sin(th)), V.mul(fr.y, Math.cos(th))) });
  return { positions: pos, tris, faceID, K, volume: Math.abs(vol), ends: { start: endAt(0), end: endAt(d.riseAt ? d.sign * 2 * Math.PI * d.turns : d.sign * 2 * Math.PI * d.height / d.pitch) } };
}

/** The exact volume of the coil's swept outline (Pappus: area × 2π × centroid radius × turns); the rising adds nothing. */
export function coilVolume(loop, d) {
  let a = 0, cx = 0;
  for (let i = 0; i < loop.length; i++) {
    const p = loop[i], q = loop[(i + 1) % loop.length], w = p[0] * q[1] - q[0] * p[1];
    a += w; cx += (p[0] + q[0]) * w;
  }
  a /= 2;
  if (!a) return 0;
  return Math.abs(a) * 2 * Math.PI * Math.abs(cx / (6 * a)) * d.turns;
}

// ---------------------------------------------------------------- a helix on a round face (MW.1246)

/**
 * A cylinder or cone face as a helix reads it: { o, d (unit axis), z0, z1 (the face's ends along the axis, from o), r0, r1 (the radius
 * at each end) }, from the face's record (its analytic axis) and the corners of its triangles, which lie on the surface.
 * `mesh` = { positions, indices }, `triFace` the face of each triangle. null: not a cylinder or cone with an axis of its own.
 */
export function roundFace(rec, index, mesh, triFace) {
  if (!rec || (rec.type !== 'cylinder' && rec.type !== 'cone') || !rec.axis) return null;
  const d = V.norm(rec.axis.d), o = rec.axis.o, P = mesh.positions, I = mesh.indices, pts = [];
  for (let ti = 0; ti < triFace.length; ti++) {
    if (triFace[ti] !== index) continue;
    for (let j = 0; j < 3; j++) {
      const v = I[ti * 3 + j] * 3, w = [P[v] - o[0], P[v + 1] - o[1], P[v + 2] - o[2]], z = V.dot(w, d);
      pts.push([z, V.len(V.sub(w, V.mul(d, z)))]);
    }
  }
  if (!pts.length) return null;
  let z0 = Infinity, z1 = -Infinity;
  for (const [z] of pts) { if (z < z0) z0 = z; if (z > z1) z1 = z; }
  const L = z1 - z0;
  if (!(L > 1e-9)) return null;
  const tol = 1e-5 * Math.max(1, L);
  let r0 = 0, r1 = 0;
  for (const [z, r] of pts) { if (z - z0 <= tol && r > r0) r0 = r; if (z1 - z <= tol && r > r1) r1 = r; }
  if (rec.type === 'cylinder') {
    const r = rec.r ?? rec.radius ?? r0;
    r0 = r1 = r;
  } else {
    // the half angle the face was built with, where it agrees with what the corners show
    const k = rec.k ?? rec.surf?.k, seen = (r1 - r0) / L;
    if (k !== undefined && Math.abs(Math.abs(seen) - k) < 1e-3 * Math.max(1, k)) r1 = r0 + Math.sign(seen) * k * L;
  }
  return { o: [...o], d, z0, z1, r0: Math.max(r0, 1e-6), r1: Math.max(r1, 1e-6) };
}

/** Which end of a round face a point is nearer to: 0 (z0) or 1 (z1). */
export const nearerEnd = (face, p) => { const z = V.dot(V.sub(p, face.o), face.d); return z - face.z0 <= face.z1 - z ? 0 : 1; };

/**
 * The helix feature (or coil) `h` laid on a round face from its end `end`: → { h: the same numbers with the face's radius and
 * taper (the height cut to the face's length when the turns ask for more), o: the start center, d: the direction it rises, capped }.
 */
export function onFace(h, face, end = 0) {
  const L = face.z1 - face.z0, from = end ? face.r1 : face.r0, to = end ? face.r0 : face.r1;
  const taper = Math.atan((to - from) / L) * 180 / Math.PI;
  const asked = h.by === 'height' ? h.height : h.turns * h.pitch;
  const capped = asked > L * (1 + 1e-6);
  const out = { ...h, radius: from, taper: Math.abs(taper) < 1e-9 ? 0 : taper };
  if (capped) Object.assign(out, { by: 'height', height: L });
  return { h: out, o: V.add(face.o, V.mul(face.d, end ? face.z1 : face.z0)), d: end ? V.mul(face.d, -1) : [...face.d], capped };
}

// ---------------------------------------------------------------- reading untrusted files

const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

/** Fill g from the untrusted feature f (part.js's reader context c, design-features.js's readers R). → true for a helix or a coil. */
export function readHelix(f, g, c, R) {
  if (!HELIX_TYPES.has(f.type)) return false;
  const need = (ok, key) => { if (!ok) throw new Error(t(key, { name: g.name })); };   // key: helix.file.bad.* = "{name}: … is bad."
  const wrap = (fn, key) => { try { return fn(); } catch (e) { throw new Error(t(key, { name: g.name, problem: e.message.replace(/\.$/, '') })); } };
  need(num(f.radius, 1e-6, 1e6), 'helix.file.bad.radius');
  need(num(f.pitch, 1e-6, 1e6), 'helix.file.bad.pitch');
  need(f.by === 'turns' || f.by === 'height', 'helix.file.bad.by');
  need(num(f.turns, 1e-3, 1000), 'helix.file.bad.turns');
  need(num(f.height, 1e-6, 1e7), 'helix.file.bad.height');
  need(f.angle === undefined || num(f.angle, -3600, 3600), 'helix.file.bad.angle');
  need(f.hand === 'right' || f.hand === 'left', 'helix.file.bad.hand');
  need(f.taper === undefined || num(f.taper, -89, 89), 'helix.file.bad.taper');
  const isCoil = f.type === 'coil';
  if (isCoil) {
    need(f.helix === null || f.helix === undefined || (typeof f.helix === 'string' && c.types.get(f.helix) === 'helix'), 'helix.file.bad.helix');
    need(f.profile === 'circle' || f.profile === 'sketch', 'helix.file.bad.profile');
    need(num(f.wire, 1e-6, 1e5), 'helix.file.bad.wire');
    need(OPS.includes(f.op), 'model.file.bad.the_operation');
    need(f.profile !== 'sketch' || c.types.get(f.sketch) === 'sketch', 'model.file.bad.its_profile_sketch');
    need([f.startEnd, f.endEnd].every((v) => v === undefined || COIL_ENDS.includes(v)), 'helix.file.bad.ends');
    need(f.closedTurns === undefined || num(f.closedTurns, 0.5, 3), 'helix.file.bad.closed_turns');
    need(f.blendTurns === undefined || num(f.blendTurns, 0.25, 2), 'helix.file.bad.blend_turns');
    g.helix = f.helix ?? null;   // (first, as the defaults list it)
  }
  Object.assign(g, {
    axis: f.axis === null || f.axis === undefined ? null : wrap(() => (f.axis.kind === 'face' ? { kind: 'face', face: R.faceRef(f.axis.face), end: f.axis.end === 1 ? 1 : 0 } : c.readDir(f.axis, c.ids, c.types)), 'helix.file.in.axis'),   // MW.1246: on a round face
    start: f.start === null || f.start === undefined ? null : wrap(() => R.pointRef(f.start), 'helix.file.in.start'),
    radius: f.radius, pitch: f.pitch, by: f.by, turns: f.turns, height: f.height, angle: f.angle ?? 0, hand: f.hand, taper: f.taper ?? 0,
  });
  if (isCoil) Object.assign(g, { profile: f.profile, wire: f.wire, sketch: f.profile === 'sketch' ? f.sketch : null, op: f.op });
  // MW.195: absent stays absent, and the keys keep the file's own order (the panel adds them as they are chosen), so a save gives the same text
  if (isCoil) for (const k of Object.keys(f)) if (['startEnd', 'endEnd', 'closedTurns', 'blendTurns'].includes(k) && f[k] !== undefined) g[k] = f[k];
  return true;
}

/** Feature ids a helix or a coil depends on (its helix feature, its axis and start references; the profile sketch is part.js's own `sketch`). */
export function helixDeps(f, nameFeatures) {
  if (!HELIX_TYPES.has(f.type)) return [];
  const d = new Set(), add = (x) => { if (x) d.add(x); };
  if (f.helix) add(f.helix);
  refDeps(f.axis, add, nameFeatures);
  refDeps(f.start, add, nameFeatures);
  return [...d];
}

export const usesFaceHelix = (part) => part.features.some((f) => HELIX_TYPES.has(f.type) && f.axis?.kind === 'face');
export const usesHelix = (part) => part.features.some((f) => HELIX_TYPES.has(f.type));
export const usesCoilEnds = (part) => part.features.some((f) => f.type === 'coil' && [f.startEnd, f.endEnd].some((v) => v === 'closed' || v === 'ground'));

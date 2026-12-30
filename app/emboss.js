/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels go through t(); the rest are identifiers. */
/**
 * emboss.js — 0.13 ORS4.26: the Emboss feature's data and its surface mapping (DOM-free; Node tests read it too).
 *   0.14 MW.414: mode 'flush' (fillColor '#rrggbb'): the Cut, and the cut-out volume kept beside the result as an inlay piece (never part of the solid).
 *   emboss { sketch: id (its closed loops and text loops are the pattern), faces: [FaceRef], mode: 'raised' | 'cut', depth (mm, along the face's
 *            normal), method: 'project' | 'wrap', angle (° round the axis from the reference direction; wrap only), shift (mm along the face's
 *            axis or slant from the middle of the face; wrap only), centre (the pattern's box centre goes to the placement point, else the
 *            sketch origin) }
 *   trim (MW.1405, cylinders and cones): the pattern is cut off at the edges of the face instead of being refused (faceRegion)
 *   spot ([x, y, z], free-form faces only, MW.944): the picked point the pattern is laid from
 * project: on a flat face the pattern is projected along the sketch's normal onto the face and raised or cut by `depth` along the face's normal.
 * wrap: on a cylinder or a cone the sketch's x runs along the arc and y along the axis (cylinder) or the slant (cone), lengths kept: the
 *       developed (flat pattern) mapping, never a radial projection. Built by the mesh kernel (emboss-mesh.js).
 */
import { registerParamField } from './params-part.js';
import { t } from './i18n.js';

export const EMBOSS_MODES = ['raised', 'cut', 'flush'];   // 0.14 MW.414: flush = the cut, with its volume kept as an inlay piece in fillColor
export const HEX_COLOUR = /^#[0-9a-f]{6}$/i;
export const EMBOSS_METHODS = ['project', 'wrap'];
export const EMBOSS_WAYS = ['tube', 'ring'];   // 0.14 MW.364: on a torus, the direction whose lengths are kept: round the tube or along the ring
export const EMBOSS_LABELS = { get emboss() { return t('model.feature.emboss'); } };
export const EMBOSS_BASE = { emboss: 'Emboss' };
export const EMBOSS_DEFAULTS = { emboss: () => ({ sketch: null, faces: [], mode: 'raised', fillColor: '#d93025', depth: 1, method: 'project', angle: 0, shift: 0, centre: true, mirrored: false, way: 'tube', chain: false, trim: false }) };   // 0.14 MW.364: mirrored, torus way, tangent chain
const label = (key) => ({ get label() { return t('emboss.field.' + key); } });
registerParamField('emboss', 'depth', { ...label('depth'), kind: 'length', min: 1e-4, max: 1e3 });
registerParamField('emboss', 'angle', { ...label('angle'), kind: 'angle', min: -3600, max: 3600, when: (f) => f.method === 'wrap' });
registerParamField('emboss', 'shift', { ...label('shift'), kind: 'length', min: -1e5, max: 1e5, when: (f) => f.method === 'wrap' });

/** The one thing wrong with the numbers, as a language key, or null. */
export function embossProblem(f) {
  const fin = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  if (!EMBOSS_MODES.includes(f.mode)) return 'emboss.err.mode';
  if (!EMBOSS_METHODS.includes(f.method)) return 'emboss.err.method';
  if (f.fillColor !== undefined && !HEX_COLOUR.test(f.fillColor)) return 'emboss.err.fill_color';
  if (f.way !== undefined && !EMBOSS_WAYS.includes(f.way)) return 'emboss.err.way';
  if (f.mirrored !== undefined && typeof f.mirrored !== 'boolean') return 'emboss.err.flag';
  if (f.chain !== undefined && typeof f.chain !== 'boolean') return 'emboss.err.flag';
  if (f.trim !== undefined && typeof f.trim !== 'boolean') return 'emboss.err.flag';
  if (!fin(f.depth, 1e-4, 1e3)) return 'emboss.err.depth';
  if (!fin(f.angle ?? 0, -3600, 3600)) return 'emboss.err.angle';
  if (!fin(f.shift ?? 0, -1e5, 1e5)) return 'emboss.err.shift';
  return null;
}

export function readEmboss(f, g, c) {
  const need = (ok, key) => { if (!ok) throw new Error(t(key, { name: g.name })); };
  need(Array.isArray(f.faces) && f.faces.length <= 500, 'model.file.bad.its_face_list');
  g.faces = f.faces.map((r) => {
    need(r && c.goodName(r.name) && c.nameFeatures(r.name).every((x) => c.ids.has(x)), 'model.file.bad.a_face_reference');
    need(r.at === undefined || (Array.isArray(r.at) && r.at.length === 3 && r.at.every((x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 1e9)), 'model.file.bad.a_face_position');
    return { name: r.name, ...(r.at ? { at: [...r.at] } : {}) };
  });
  Object.assign(g, { mode: f.mode, ...(f.fillColor !== undefined ? { fillColor: f.fillColor.toLowerCase() } : {}), depth: f.depth, method: f.method, angle: f.angle ?? 0, shift: f.shift ?? 0, centre: f.centre !== false, mirrored: f.mirrored === true, way: f.way ?? 'tube', chain: f.chain === true, trim: f.trim === true });
  need(f.spot === undefined || (Array.isArray(f.spot) && f.spot.length === 3 && f.spot.every((x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 1e9)), 'model.file.bad.a_face_position');
  if (f.spot !== undefined) g.spot = [...f.spot];   // MW.944: the picked point a free-form face's pattern is laid from
  need(embossProblem(g) === null, 'emboss.file.bad.size');
}
/** 0.14 MW.414: the inlay pieces of a rebuild: [{ id, name, color, positions, indices, volume }], one per Flush face that built. Carried beside the part's solid, for the view and the files only. */
export function inlaysOf(part, regen) {
  const out = [];
  for (const f of part?.features || []) {
    if (f.type !== 'emboss' || f.mode !== 'flush' || f.suppressed) continue;
    const r = regen?.results?.get(f.id);
    if (!r || r.status !== 'ok') continue;
    (r.info?.inlays || []).forEach((q, i) => out.push({ id: f.id + ':' + i, name: (f.name || 'Emboss') + ' inlay', color: HEX_COLOUR.test(f.fillColor || '') ? f.fillColor.toLowerCase() : '#d93025', positions: q.positions, indices: q.indices, volume: q.volume }));
  }
  return out;
}
export const usesEmboss = (part) => part.features.some((f) => f.type === 'emboss');

// ---------------------------------------------------------------- the mapping (vectors as [x, y, z])
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** The reference direction round an axis d (unit): the world X (the world Y when the axis lies along X) with its axial part taken out, and the
 *  direction 90 degrees on from it (counter-clockwise about d). The angle of an Emboss is measured from X0 towards Y0. */
export function refAxes(d) {
  const w = Math.abs(d[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const X0 = unit(sub(w, mul(d, dot(w, d))));
  return { X0, Y0: cross(d, X0) };
}

/**
 * The wrap of a round face. face: { type: 'cylinder', axis: { o, d }, r } or { type: 'cone', axis: { o (the apex), d (unit, opening) }, k (tan of the half angle) };
 * sigma +1 when the material is inside the face (a shaft's outside), -1 when it is outside (a bore's wall); theta0 (radians) and s0 give the placement
 * point: the angle from X0 and the distance along the surface line (axial for a cylinder, from the apex for a cone).
 * `flip` turns the pattern half a turn in the surface (u and v both reversed): see upFlip.
 * Returns { at(u, v, t) → [x, y, z], normal(u, v), angleOf(u, v) }: (u, v) are the pattern's coordinates in mm from the placement point (x along the
 * arc, y along the axis or the slant), t the distance along the normal that points away from the material.
 */
export function wrapMap(face, sigma, theta0, s0, flip = false) {
  const o = face.axis.o, d = unit(face.axis.d), { X0, Y0 } = refAxes(d);
  const radial = (th) => add(mul(X0, Math.cos(th)), mul(Y0, Math.sin(th)));
  if (face.type === 'cylinder') {
    const r = face.r;
    const angleOf = (u) => theta0 + sigma * (flip ? -u : u) / r;
    return {
      angleOf,
      at(u, v, tt) {
        const th = angleOf(u), rad = radial(th);
        return add(add(o, mul(d, s0 + (flip ? -v : v))), mul(rad, r + sigma * tt));
      },
      normal(u) { return mul(radial(angleOf(u)), sigma); },
    };
  }
  const k = face.k, sn = k / Math.sqrt(1 + k * k), cs = 1 / Math.sqrt(1 + k * k);   // sin and cos of the half angle
  // the developed cone: the placement point sits s0 from the apex on the middle line; (u, s0 + v) are plane coordinates round the apex
  const dev = (u0, v0) => { const u = flip ? -u0 : u0, y = s0 + (flip ? -v0 : v0); return { rho: Math.hypot(u, y), phi: Math.atan2(u, y) }; };
  const angleOf = (u, v) => theta0 + sigma * dev(u, v).phi / sn;
  const out = (th) => add(mul(radial(th), cs), mul(d, -sn));   // unit normal, away from the axis, as for a shaft's outside
  return {
    angleOf,
    at(u, v, tt) {
      const { rho } = dev(u, v), th = angleOf(u, v);
      const p = add(o, add(mul(d, rho * cs), mul(radial(th), rho * sn)));
      return add(p, mul(out(th), sigma * tt));
    },
    normal(u, v) { return mul(out(angleOf(u, v)), sigma); },
  };
}

/** Which way the pattern's y runs so that letters stand upright: along the axis (cylinder) or away from the apex (cone) when that points up in the world
 *  (+Y), else turned half a turn. An axis lying flat is judged by Z, then X. */
export function upFlip(d) {
  for (const k of [1, 2, 0]) if (Math.abs(d[k]) > 1e-9) return d[k] < 0;
  return false;
}

/** Where a picked point sits on a round face, for the placement fields: { angle (degrees from the reference direction), s (distance along the surface line) }. */
export function placeOf(face, p) {
  const d = unit(face.axis.d), { X0, Y0 } = refAxes(d), v = sub(p, face.axis.o), h = dot(v, d);
  const rad = sub(v, mul(d, h));
  const angle = Math.atan2(dot(rad, Y0), dot(rad, X0)) * 180 / Math.PI;
  const s = face.type === 'cone' ? h * Math.sqrt(1 + face.k * face.k) : h;
  return { angle, s };
}

/**
 * MW.1405: a round face's own outline in the pattern's unrolled coordinates (x along the arc, y along the axis or the slant, from the placement point),
 * as polygons to intersect the pattern with (NonZero). Cylinder: rectangles; cone: ring sectors round the apex.
 *   o: { cone, r (cylinder), sn (sin of the half angle), lo, hi (the face's surface-line range: axial, or from the apex), s0, sigma, th0,
 *        arc ({ start, span } in radians for a face that is only part of a turn, else null), uLo, uHi (the pattern's x range, cylinders),
 *        over (mm past every edge), lowMore, highMore (mm more past the low and the high end) }
 */
export function faceRegion(o) {
  const TAU = 2 * Math.PI, over = o.over || 0, lo = o.lo - over - (o.lowMore || 0), hi = o.hi + over + (o.highMore || 0);
  const out = [];
  if (!o.cone) {
    const r = o.r, y0 = lo - o.s0, y1 = hi - o.s0;
    const rect = (a, b) => { const x0 = Math.max(a, o.uLo - 1), x1 = Math.min(b, o.uHi + 1); if (x1 > x0) out.push([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]); };
    if (!o.arc) rect(o.uLo - 1, o.uHi + 1);
    else {
      const base = r * (o.sigma > 0 ? o.arc.start - o.th0 : -(o.arc.start + o.arc.span - o.th0)), wide = o.arc.span * r, per = TAU * r;
      const k0 = Math.round(((o.uLo + o.uHi) / 2 - base) / per);
      for (let k = k0 - 2; k <= k0 + 2; k++) rect(base + k * per - over, base + k * per + wide + over);
    }
    return out;
  }
  const rIn = Math.max(1e-9, lo), rOut = hi;
  const sector = (a, b) => {
    const x0 = Math.max(a, -Math.PI + 1e-7), x1 = Math.min(b, Math.PI - 1e-7);
    if (!(x1 > x0 + 1e-9) || !(rOut > rIn)) return;
    const n = Math.max(2, Math.ceil((x1 - x0) * 1200)), ring = (rho, i) => { const ph = x0 + (x1 - x0) * i / n; return [rho * Math.sin(ph), rho * Math.cos(ph) - o.s0]; };
    const poly = [];
    for (let i = 0; i <= n; i++) poly.push(ring(rOut, i));
    for (let i = n; i >= 0; i--) poly.push(ring(rIn, i));
    out.push(poly);
  };
  if (!o.arc) sector(-Math.PI, Math.PI);
  else {
    const per = TAU * o.sn, turn = o.sigma > 0 ? o.arc.start - o.th0 : -(o.arc.start + o.arc.span - o.th0);
    const base = o.sn * (((turn % TAU) + TAU) % TAU), wide = o.arc.span * o.sn, d = over / Math.max(1e-3, o.s0);
    for (let k = Math.floor((-Math.PI - base - wide) / per); k <= Math.ceil((Math.PI - base) / per); k++) sector(base + k * per - d, base + k * per + wide + d);
  }
  return out;
}

/** The largest empty stretch of angle in a set of angles (radians): { gap, start (the angle at the far end of the gap) }; gap near 2π when there is one angle. */
export function angleGap(angles) {
  const a = [...angles].map((x) => ((x % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)).sort((p, q) => p - q);
  if (a.length < 2) return { gap: 2 * Math.PI, start: a[0] || 0, median: 2 * Math.PI };
  let gap = -1, start = 0;
  const steps = [];
  for (let i = 0; i < a.length; i++) {
    const nx = i + 1 < a.length ? a[i + 1] : a[0] + 2 * Math.PI, g = nx - a[i];
    if (g > 1e-9) steps.push(g);
    if (g > gap) { gap = g; start = nx % (2 * Math.PI); }
  }
  steps.sort((p, q) => p - q);
  return { gap, start, median: steps[Math.floor(steps.length / 2)] || gap };
}

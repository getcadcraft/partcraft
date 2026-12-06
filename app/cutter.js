/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels go through t(); the rest are identifiers. */
/**
 * cutter.js — 0.13 MW.56: the Cutter from outline feature's data (DOM-free, 64-bit maths). The solid is built in cutter-mesh.js.
 *
 *   cutter { sketch: id of a sketch (its closed loops are the outlines; a loop inside a loop is an inner outline),
 *            height (the wall above the rim), wall (thickness of the wall), edge (thickness at the cutting edge), edgeHeight (the length
 *            over which the wall narrows to `edge`), rim (width of the flat ring), rimThick (its thickness),
 *            side: 'outside' | 'inside' | 'centre' (where the wall lies against the outline; the cutting edge is on the outline for
 *            outside and inside, the outline runs down the middle of the wall for centre),
 *            bridges: { count (per inner outline), width, at: [[u, v] …] (sketch points, added or moved by hand) } }
 *
 * The rim lies on the sketch's plane (a cutter prints rim down), the wall stands on it along the plane's normal.
 */
import { registerParamField } from './params-part.js';
import { t } from './i18n.js';

export const CUTTER_SIDES = ['outside', 'inside', 'centre'];
export const CUTTER_LABELS = { get cutter() { return t('model.feature.cutter'); } };
export const CUTTER_BASE = { cutter: 'Cutter' };
export const CUTTER_ICONS = { cutter: 'scissors' };

export const CUTTER_DEFAULTS = {
  cutter: () => ({ sketch: null, height: 15, wall: 1.2, edge: 0.4, edgeHeight: 2, rim: 4, rimThick: 1.5, side: 'outside', bridges: { count: 1, width: 3, at: [] } }),
};

/** The language key of a size: edgeHeight -> cutter.field.edge_height. */
export const fieldKey = (k) => 'cutter.field.' + k.replace(/[A-Z]/g, (m) => '_' + m.toLowerCase());
const label = (key) => ({ get label() { return t(fieldKey(key)); } });
registerParamField('cutter', 'height', { ...label('height'), kind: 'length', min: 1e-6, max: 1e5 });
registerParamField('cutter', 'wall', { ...label('wall'), kind: 'length', min: 1e-6, max: 1e5 });
registerParamField('cutter', 'edge', { ...label('edge'), kind: 'length', min: 1e-6, max: 1e5 });
registerParamField('cutter', 'edgeHeight', { ...label('edgeHeight'), kind: 'length', min: 0, max: 1e5 });
registerParamField('cutter', 'rim', { ...label('rim'), kind: 'length', min: 1e-6, max: 1e5 });
registerParamField('cutter', 'rimThick', { ...label('rimThick'), kind: 'length', min: 1e-6, max: 1e5 });

export function inPoly(pt, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}

const areaOf = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };

/** How deep each loop lies inside the others (0 = outermost) and which loop holds it (the smallest holder, -1 for none). */
export function nestOf(loops) {
  const depth = [], parent = [];
  loops.forEach((L, i) => {
    const holders = loops.map((_, j) => j).filter((j) => j !== i && inPoly(L[0], loops[j]));
    depth.push(holders.length);
    parent.push(holders.length ? holders.reduce((a, b) => (Math.abs(areaOf(loops[a])) < Math.abs(areaOf(loops[b])) ? a : b)) : -1);
  });
  return { depth, parent };
}

/** The nearest outline point to q among the loops: { li: loop index, s: arc length, d: distance }. */
export function nearestOn(loops, q) {
  let best = null;
  loops.forEach((L, li) => {
    let acc = 0;
    for (let i = 0; i < L.length; i++) {
      const a = L[i], b = L[(i + 1) % L.length], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, l = Math.sqrt(l2);
      const u = l2 > 0 ? Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / l2)) : 0;
      const d = Math.hypot(q[0] - (a[0] + dx * u), q[1] - (a[1] + dy * u));
      if (!best || d < best.d) best = { li, s: acc + u * l, d };
      acc += l;
    }
  });
  return best;
}

/** Fill in what a feature record lacks (an older or hand-made record) and clamp nothing: problems say what is wrong. */
export function cleanCutter(f) {
  const b = f.bridges && typeof f.bridges === 'object' ? f.bridges : {};
  f.bridges = {
    count: Number.isInteger(b.count) ? b.count : 1,
    width: Number.isFinite(b.width) ? b.width : 3,
    at: Array.isArray(b.at) ? b.at.filter((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)).map((p) => [p[0], p[1]]) : [],
  };
  return f;
}

/** [message key, values] when the sizes cannot make a cutter, else null. The words say what to change. */
export function cutterProblem(f) {
  const pos = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;
  if (!CUTTER_SIDES.includes(f.side)) return ['cutter.err.side'];
  if (!(pos(f.height) && pos(f.wall) && pos(f.edge) && pos(f.rim) && pos(f.rimThick) && typeof f.edgeHeight === 'number' && Number.isFinite(f.edgeHeight) && f.edgeHeight >= 0)) return ['cutter.err.positive'];
  const b = f.bridges;
  if (!b || !Number.isInteger(b.count) || b.count < 0 || b.count > 12 || !pos(b.width) || !Array.isArray(b.at)) return ['cutter.err.bridges'];
  if (f.edge > f.wall) return ['cutter.err.edge', { wall: +f.wall.toPrecision(6) }];
  if (f.edgeHeight > f.height) return ['cutter.err.edge_height', { max: +f.height.toPrecision(6) }];
  return null;
}

/**
 * Closed-form volume (mm³) of a round cutter of outline radius r, one loop, the true circle that the facets approach as the Curves setting
 * rises: the flat ring plus the wall, which is full thickness for (height - edgeHeight) and narrows linearly to `edge` over edgeHeight.
 * Where the wall lies: outside = r..r+t, inside = r-t..r, centre = r-t/2..r+t/2 (t = the thickness at that height).
 */
export function cutterFacts(f, r) {
  const band = (a, b) => Math.PI * Math.abs(b * b - a * a);
  const ends = (w) => (f.side === 'outside' ? [r, r + w] : f.side === 'inside' ? [r - w, r] : [r - w / 2, r + w / 2]);
  const ring = band(...ends(f.rim)) * f.rimThick;
  const full = band(...ends(f.wall)) * (f.height - f.edgeHeight);
  // the narrowing part: the band's area is quadratic in t, so Simpson's rule on the linear t(z) is exact
  const a0 = band(...ends(f.wall)), a1 = band(...ends(f.edge)), am = band(...ends((f.wall + f.edge) / 2));
  const taper = f.edgeHeight * (a0 + 4 * am + a1) / 6;
  return { ring, wall: full + taper, volume: ring + full + taper };
}

/** Read one cutter from a file (untrusted); `c` is part.js's reader context. Throws Error with a plain message. */
export function readCutter(f, g, c) {
  const need = (ok, key) => { if (!ok) throw new Error(t(key, { name: g.name })); };
  const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  for (const k of ['height', 'wall', 'edge', 'rim', 'rimThick']) need(num(f[k], 1e-6, 1e5), 'cutter.file.bad.size');
  need(num(f.edgeHeight, 0, 1e5), 'cutter.file.bad.size');
  need(CUTTER_SIDES.includes(f.side), 'cutter.file.bad.side');
  const b = f.bridges;
  need(b && typeof b === 'object' && Number.isInteger(b.count) && b.count >= 0 && b.count <= 12 && num(b.width, 1e-6, 1e5), 'cutter.file.bad.bridges');
  need(Array.isArray(b.at) && b.at.length <= 200 && b.at.every((p) => Array.isArray(p) && p.length === 2 && p.every((v) => num(v, -1e9, 1e9))), 'cutter.file.bad.bridges');
  Object.assign(g, { height: f.height, wall: f.wall, edge: f.edge, edgeHeight: f.edgeHeight, rim: f.rim, rimThick: f.rimThick, side: f.side, bridges: { count: b.count, width: b.width, at: b.at.map((p) => [p[0], p[1]]) } });
  need(cutterProblem(g) === null, 'cutter.file.bad.size');
}

export const usesCutter = (part) => part.features.some((f) => f.type === 'cutter');

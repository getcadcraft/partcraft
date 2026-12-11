/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels go through t(); the rest are identifiers. */
/**
 * kerfbend.js — 0.14 MW.184: the Kerf bend feature's data and its numbers (DOM-free; Node tests read it too).
 *   kerfbend { faces: [FaceRef] (the flat face that is cut; it ends up on the INSIDE of the bend),
 *              edge: EdgeRef | null (a straight edge the zone runs along; null: the face's longest straight edge),
 *              across: true turns the zone a quarter turn, flip: true measures `start` from the other end,
 *              kind: 'saw' | 'slots', start: mm from that end of the face | null (the middle of the face),
 *              bendAngle (°),
 *              saw:   sizeBy: 'radius' | 'length', radius (inside, to the cut face), length (of the zone), kerf (cut width), skin (left)
 *              slots: length, slotLength, gap (bridge between slots in a row, and to the board's edge), rowSpacing, slotKerf (cut width) }
 * Plain geometry, not a material rule:
 *   cut depth d = thickness − skin; one cut closes by θ = 2·atan(kerf / (2·d)); cuts n = ceil(bend / θ);
 *   zone length = (radius + d + skin / 2) · bend (rad), the skin's middle; spacing (center to center) = zone length / n;
 *   smallest radius = where spacing equals the kerf: n · kerf / bend − d − skin / 2.
 * Built by the mesh kernel (kerfbend-mesh.js). The bent picture (wrapPoint) is for looking only.
 */
import { registerParamField } from './params-part.js';
import { t } from './i18n.js';

export const KERF_KINDS = ['saw', 'slots'];
export const KERF_SIZE_BY = ['radius', 'length'];
export const MAX_CUTS = 500;
export const MAX_SLOTS = 3000;
/** A land (the wood between two saw cuts) under this many mm is warned about. */
export const THIN_LAND = 1;

export const KERFBEND_LABELS = { get kerfbend() { return t('model.feature.kerfbend'); } };
export const KERFBEND_BASE = { kerfbend: 'KerfBend' };
export const KERFBEND_DEFAULTS = {
  kerfbend: () => ({ faces: [], edge: null, across: false, flip: false, kind: 'saw', start: null, bendAngle: 90, sizeBy: 'radius', radius: 80, length: 100, kerf: 3, skin: 1.5, slotLength: 40, gap: 5, rowSpacing: 5, slotKerf: 0.2 }),
};

const label = (key) => ({ get label() { return t('kerfbend.field.' + key); } });
const saw = (f) => f.kind === 'saw', slots = (f) => f.kind === 'slots';
registerParamField('kerfbend', 'start', { ...label('start'), kind: 'length', min: 0, max: 1e5, when: (f) => f.start !== null });
registerParamField('kerfbend', 'bendAngle', { ...label('bend_angle'), kind: 'angle', min: 1e-6, max: 360 });
registerParamField('kerfbend', 'radius', { ...label('radius'), kind: 'length', min: 1e-6, max: 1e6, when: (f) => saw(f) && f.sizeBy === 'radius' });
registerParamField('kerfbend', 'length', { ...label('length'), kind: 'length', min: 1e-6, max: 1e5, when: (f) => slots(f) || f.sizeBy === 'length' });
registerParamField('kerfbend', 'kerf', { ...label('kerf'), kind: 'length', min: 1e-6, max: 1e4, when: saw });
registerParamField('kerfbend', 'skin', { ...label('skin'), kind: 'length', min: 1e-6, max: 1e4, when: saw });
registerParamField('kerfbend', 'slotLength', { ...label('slot_length'), kind: 'length', min: 1e-6, max: 1e5, when: slots });
registerParamField('kerfbend', 'gap', { ...label('gap'), kind: 'length', min: 1e-6, max: 1e5, when: slots });
registerParamField('kerfbend', 'rowSpacing', { ...label('row_spacing'), kind: 'length', min: 1e-6, max: 1e5, when: slots });
registerParamField('kerfbend', 'slotKerf', { ...label('kerf'), kind: 'length', min: 1e-6, max: 1e4, when: slots });

const fin = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const short = (v) => +Number(v).toPrecision(6);

/** [message key, values] for the one thing wrong with the typed numbers and choices (nothing about the board yet), or null. */
export function kerfbendProblem(f) {
  if (!KERF_KINDS.includes(f.kind)) return ['kerfbend.err.kind'];
  if (!(f.start === null || fin(f.start, 0, 1e5))) return ['kerfbend.err.start'];
  if (!fin(f.bendAngle, 1e-6, 360)) return ['kerfbend.err.angle'];
  if (f.kind === 'saw') {
    if (!KERF_SIZE_BY.includes(f.sizeBy)) return ['kerfbend.err.kind'];
    if (!fin(f.kerf, 1e-6, 1e4)) return ['kerfbend.err.kerf'];
    if (!fin(f.skin, 1e-6, 1e4)) return ['kerfbend.err.skin_positive'];
    if (f.sizeBy === 'radius' ? !fin(f.radius, 1e-6, 1e6) : !fin(f.length, 1e-6, 1e5)) return ['kerfbend.err.positive'];
  } else {
    if (!fin(f.slotKerf, 1e-6, 1e4)) return ['kerfbend.err.kerf'];
    if (![f.length, f.slotLength, f.gap, f.rowSpacing].every((v) => fin(v, 1e-6, 1e5))) return ['kerfbend.err.positive'];
    if (!(f.rowSpacing > f.slotKerf)) return ['kerfbend.err.rows_touch', { kerf: short(f.slotKerf) }];
    if (!(f.length >= f.slotKerf)) return ['kerfbend.err.zone_narrow', { kerf: short(f.slotKerf) }];
  }
  return null;
}

/**
 * The saw kind's numbers on a board `thickness` mm thick. → { error: [key, values] } or
 * { depth, perCut (°), cuts, length, radius, spacing, land, minRadius (≤ 0: any radius), thin }.
 */
export function sawNumbers(f, thickness) {
  const prob = kerfbendProblem(f);
  if (prob) return { error: prob };
  if (!(f.skin < thickness)) return { error: ['kerfbend.err.skin_thick', { skin: short(f.skin), t: short(thickness) }] };
  const depth = thickness - f.skin;
  const per = 2 * Math.atan(f.kerf / (2 * depth));
  const A = f.bendAngle * Math.PI / 180;
  const cuts = Math.max(1, Math.ceil(A / per - 1e-9));
  if (cuts > MAX_CUTS) return { error: ['kerfbend.err.too_many_cuts', { n: cuts, max: MAX_CUTS }] };
  const neutral = depth + f.skin / 2;   // from the cut face to the middle of the skin
  const length = f.sizeBy === 'radius' ? (f.radius + neutral) * A : f.length;
  const radius = f.sizeBy === 'radius' ? f.radius : length / A - neutral;
  const spacing = length / cuts;
  const minRadius = cuts * f.kerf / A - neutral;
  const out = { depth, perCut: per * 180 / Math.PI, cuts, length, radius, spacing, land: spacing - f.kerf, minRadius };
  if (!(radius > 0)) return { error: ['kerfbend.err.length_short', { len: short(length), min: short(neutral * A) }] };
  if (!(spacing > f.kerf * (1 + 1e-9))) return { error: ['kerfbend.err.radius_small', { radius: short(radius), min: short(Math.max(0, minRadius)) }] };
  out.thin = out.land < THIN_LAND;
  return out;
}

/** Where the saw cuts' centers are along the zone, measured from its start. */
export const sawCenters = (n) => Array.from({ length: n.cuts }, (_, i) => (i + 0.5) * n.spacing);

/**
 * The slot kind's rows over a zone of f.length on a board whose width runs vmin…vmax: rows of cuts across the board, every second
 * row shifted by half a pitch. → { rows: [s of each row's center from the zone start], slots: [[row, s, v0, v1]] } before the margin
 * at the board's edges is applied (a slot that reaches past [vmin + gap, vmax − gap] is cut back there, or dropped when under the cut width).
 */
export function slotLayout(f, vmin, vmax) {
  const nRows = Math.floor((f.length - f.slotKerf) / f.rowSpacing + 1e-9) + 1;
  const first = (f.length - (nRows - 1) * f.rowSpacing) / 2;
  const pitch = f.slotLength + f.gap, mid = (vmin + vmax) / 2, lo = vmin + f.gap, hi = vmax - f.gap;
  const rows = [], slots = [];
  if (nRows * ((vmax - vmin) / pitch + 2) > 4 * MAX_SLOTS) return { rows: [], slots: [], tooMany: true };
  for (let j = 0; j < nRows; j++) {
    const s = first + j * f.rowSpacing;
    rows.push(s);
    const c0 = mid + (j % 2 ? pitch / 2 : 0);
    for (let i = Math.floor((vmin - c0) / pitch) - 1; i <= Math.ceil((vmax - c0) / pitch) + 1; i++) {
      const c = c0 + i * pitch, v0 = Math.max(lo, c - f.slotLength / 2), v1 = Math.min(hi, c + f.slotLength / 2);
      if (v1 - v0 >= Math.max(f.slotKerf, 1e-6)) slots.push([j, s, v0, v1]);
    }
  }
  return { rows, slots, tooMany: slots.length > MAX_SLOTS };
}

// ---------------------------------------------------------------- the bent picture (view only)

/**
 * A point of the flat board, in the bend's own axes (s along the zone from its start, h out of the cut face: negative in the board),
 * carried to the bent picture: nothing before the zone moves, the zone is wrapped toward the cut face about a center `radius` above it,
 * and what is after the zone is carried round. `length` = the zone's flat length, `angle` = the whole bend in radians.
 */
export function wrapPoint(s, h, { length, angle, radius }) {
  if (s <= 0) return [s, h];
  const phi = Math.min(s, length) / length * angle, r = radius - h, past = Math.max(0, s - length);
  return [r * Math.sin(phi) + past * Math.cos(angle), radius - r * Math.cos(phi) + past * Math.sin(angle)];
}

/** The triangles of the mesh ({ positions, indices }) as one flat list of corners, split along the zone so it can curve, each carried
 *  by wrapPoint. B = the feature's info.bend: { o (the zone's start, on the cut face), u, n, length, angle, radius }. */
export function bentTriangles(mesh, B, steps = 72) {
  const { o, u, n } = B;
  const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  const P = mesh.positions, I = mesh.indices, out = [];
  const local = (i) => {
    const x = P[i * 3] - o[0], y = P[i * 3 + 1] - o[1], z = P[i * 3 + 2] - o[2];
    return [x * u[0] + y * u[1] + z * u[2], x * n[0] + y * n[1] + z * n[2], x * v[0] + y * v[1] + z * v[2]];
  };
  const emit = (p) => {
    const [s, h] = wrapPoint(p[0], p[1], B);
    out.push(o[0] + s * u[0] + h * n[0] + p[2] * v[0], o[1] + s * u[1] + h * n[1] + p[2] * v[1], o[2] + s * u[2] + h * n[2] + p[2] * v[2]);
  };
  const cuts = Array.from({ length: steps + 1 }, (_, k) => B.length * k / steps);
  /** The polygon on the side of s = at where sign·(s − at) ≥ 0. */
  const clip = (poly, at, sign) => {
    const res = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], da = sign * (a[0] - at), db = sign * (b[0] - at);
      if (da >= 0) res.push(a);
      if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const k = da / (da - db); res.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]); }
    }
    return res;
  };
  const fan = (poly) => { for (let i = 1; i + 1 < poly.length; i++) { emit(poly[0]); emit(poly[i]); emit(poly[i + 1]); } };
  for (let ti = 0; ti < I.length; ti += 3) {
    let rest = [local(I[ti]), local(I[ti + 1]), local(I[ti + 2])];
    const lo = Math.min(rest[0][0], rest[1][0], rest[2][0]), hi = Math.max(rest[0][0], rest[1][0], rest[2][0]);
    for (const c of cuts) {
      if (c <= lo) continue;
      if (c >= hi) break;
      const below = clip(rest, c, -1);
      if (below.length >= 3) fan(below);
      rest = clip(rest, c, 1);
    }
    if (rest.length >= 3) fan(rest);
  }
  return out;
}

// ---------------------------------------------------------------- files

/** Read one Kerf bend from a file (untrusted). `c` is part.js's reader context, R design-features makeReaders(c). */
export function readKerfbend(f, g, c, R) {
  const need = (ok, key) => { if (!ok) throw new Error(t(key, { name: g.name })); };
  need(Array.isArray(f.faces) && f.faces.length === 1, 'kerfbend.file.bad');
  g.faces = f.faces.map(R.faceRef);
  Object.assign(g, {
    edge: f.edge === null || f.edge === undefined ? null : R.edgeRef(f.edge),
    across: f.across === true, flip: f.flip === true,
  });
  const d = KERFBEND_DEFAULTS.kerfbend();
  for (const k of ['kind', 'start', 'bendAngle', 'sizeBy', 'radius', 'length', 'kerf', 'skin', 'slotLength', 'gap', 'rowSpacing', 'slotKerf']) g[k] = f[k] === undefined ? d[k] : f[k];
  need(KERF_SIZE_BY.includes(g.sizeBy) && ['radius', 'length', 'kerf', 'skin', 'slotLength', 'gap', 'rowSpacing', 'slotKerf'].every((k) => fin(g[k], 0, 1e6)), 'kerfbend.file.bad');
  need(kerfbendProblem(g) === null, 'kerfbend.file.bad');
}

export const usesKerfbend = (part) => part.features.some((f) => f.type === 'kerfbend');

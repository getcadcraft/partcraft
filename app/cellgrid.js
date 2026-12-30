/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels go through t(); the rest are identifiers. */
/**
 * cellgrid.js — 0.13 MW.27: the Cell grid feature's data and its lattice maths (DOM-free; Node tests read it too).
 *   cellgrid { sketch: id | null (its closed loops are the outline: outer loops, holes inside them),
 *              faces: [FaceRef] (else one flat face of the part: its outer outline less its holes),
 *              shape: 'circle' | 'square' | 'hexagon' | 'slot', size (diameter / side / across flats / slot width),
 *              slotLength (slot only: end to end), wall (material between two cells), margin (material kept to the outline),
 *              layout: 'straight' | 'staggered' (a hexagon is always staggered: a honeycomb), angle (° the grid is turned),
 *              at: [u, v] (shift of the grid), edge: 'whole' | 'clip', end: 'through' | 'depth', depth, side: 'in' | 'out' | 'both' }
 *   0.16 MW.1107 (written only when used, file version 151): perRow, rowCount (whole numbers; layouts straight and staggered; absent or 0 = as many as fit):
 *            the block of perRow x rowCount cells is centred on the area inside the margin; staggered rows 2, 4 ... hold perRow - 1 cells half a step in
 *   0.16 MW.1590 (a picked round wall; written only when used, file version 227): perRow and rowCount count the holes round the wall (or across
 *            the band) and the rows up it, every row full, staggered rows turned half a step, the block centred in the height;
 *            rowPitch (row spacing, centre to centre; absent = from size and wall); onWall: true (marks a grid that sits on a round wall)
 *   0.14 MW.144 (Perforate; both written only when used, file version 12):
 *            pitch (centre to centre; the wall is then pitch − size and `wall` is not read; a slot: between rows),
 *            sheet: true (started from Sheet metal › Perforate: the outline lies on a face of the sheet, the cut goes through the sheet's
 *              thickness only, the margin is also kept to the sheet's own edges and bend lines, a sketch outline into a bend is refused)
 * The outline is taken in from its edge by `margin`; the lattice is laid over it, centred on the middle of that area, and a cell is kept
 * when all of it is inside (whole) or cut off at the margin (clip; a piece thinner than the wall is dropped). The cells are cut in ONE
 * subtraction. Built by the mesh kernel (cellgrid-mesh.js).
 */
import { registerParamField } from './params-part.js';
import { t, has, fill } from './i18n.js';

/** 0.16 MW.1590: the words of a set number of holes on a round wall. English here until the language files carry the keys. */
export const WALL_EN = {
  'cellgrid.field.row_pitch': 'Row spacing (mm)',
  'cellgrid.ui.row_pitch_hint': 'Row spacing: center to center, up the wall. 0 = from the size and the wall.',
  'cellgrid.ui.facts_wrap': '{around} holes around, {rows} rows, {gap} mm of wall between holes, {n} holes in all.',
  'cellgrid.ui.facts_band': '{around} holes per row, {rows} rows, {gap} mm of wall between holes, {n} holes in all.',
  'cellgrid.ui.counts_wall_note': 'On a round wall, Holes per row sets how many go round (or across the band) and every row holds that many. Wall between cells is then the least wall kept between holes.',
  'cellgrid.err.wall_around': '{perRow} holes of this size do not fit around the wall with {wall} mm of wall left between them. At most {max} fit around.',
  'cellgrid.err.wall_across': '{perRow} holes of this size do not fit across the band with {wall} mm of wall left between them. At most {max} fit in a row.',
  'cellgrid.err.wall_rows': '{rows} rows do not fit between the margins. At most {max} rows fit at this row spacing.',
  'cellgrid.err.wall_row_close': 'A row spacing of {pitch} mm leaves less than {wall} mm of wall between the rows. Use at least {min} mm.',
  'cellgrid.err.wall_block': 'The block of holes does not fit inside the band. Set Turn and the shifts to 0, or use fewer holes or a smaller size.',
  'cellgrid.err.row_pitch_flat': 'Row spacing is only used on a round wall. Set it to 0.',
  'cellgrid.err.row_pitch': 'Row spacing must be zero or more.',
};
/** t() for keys that may not be in the language files yet. */
export const tc = (key, vals) => (has(key) || !WALL_EN[key] ? t(key, vals || {}) : fill(WALL_EN[key], vals || {}));

export const CELL_SHAPES = ['circle', 'square', 'hexagon', 'slot', 'teardrop'];   // 0.14 MW.293: teardrop
export const CELL_LAYOUTS = ['straight', 'staggered', 'random', 'voronoi'];   // 0.14 MW.293: random, voronoi
export const CELL_EDGES = ['whole', 'clip'];
export const CELL_ENDS = ['through', 'depth'];
export const CELL_SIDES = ['in', 'out', 'both'];
/** The most cells one grid may hold; more is refused in words (a larger size or wall makes fewer). */
export const MAX_CELLS = 5000;

/** 0.14 MW.293 (written only when used, file version 51): teardrop `tip` (° at the point, 60 to 120) and `point` (° the tip faces, from the grid's rows: 90 = up the
 *  page, 270 = down); `seed` (random and Voronoi layouts), `round` (Voronoi corner radius), `pointed` + `overhang` (every random or Voronoi cell gets a pointed top: no upper
 *  edge flatter than `overhang` °, up being `point`); a round wall's band: fromAngle / toAngle (°) and fromH / toH (height above the wall's lower end; toH 0 = to the top). */
export const CELLGRID_MORE = () => ({ tip: 90, point: 90, seed: 1, round: 0, pointed: false, overhang: 45, fromAngle: 0, toAngle: 360, fromH: 0, toH: 0 });
export const CELLGRID_LABELS = { get cellgrid() { return t('model.feature.cellgrid'); } };
export const CELLGRID_BASE = { cellgrid: 'CellGrid' };
export const CELLGRID_ICONS = { cellgrid: 'grid-3x3' };
export const CELLGRID_DEFAULTS = {
  cellgrid: () => ({ sketch: null, faces: [], shape: 'hexagon', size: 6, slotLength: 12, wall: 1.5, margin: 2, layout: 'staggered', angle: 0, at: [0, 0], edge: 'whole', end: 'through', depth: 1, side: 'in', ...CELLGRID_MORE() }),
};

const label = (key) => ({ get label() { return tc('cellgrid.field.' + key); } });
registerParamField('cellgrid', 'size', { ...label('size'), kind: 'length', min: 1e-6, max: 1e5 });
registerParamField('cellgrid', 'slotLength', { ...label('slot_length'), kind: 'length', min: 1e-6, max: 1e5, when: (f) => f.shape === 'slot' });
registerParamField('cellgrid', 'wall', { ...label('wall'), kind: 'length', min: 1e-6, max: 1e5, when: (f) => f.pitch === undefined });
registerParamField('cellgrid', 'pitch', { ...label('pitch'), kind: 'length', min: 1e-6, max: 2e5, when: (f) => f.pitch !== undefined });
registerParamField('cellgrid', 'rowPitch', { ...label('row_pitch'), kind: 'length', min: 0, max: 2e5, when: (f) => f.rowPitch !== undefined });
registerParamField('cellgrid', 'margin', { ...label('margin'), kind: 'length', min: 0, max: 1e5 });
registerParamField('cellgrid', 'depth', { ...label('depth'), kind: 'length', min: 1e-6, max: 1e5, when: (f) => f.end === 'depth' });
registerParamField('cellgrid', 'round', { ...label('round'), kind: 'length', min: 0, max: 1e5, when: (f) => f.layout === 'voronoi' });
registerParamField('cellgrid', 'angle', { ...label('angle'), kind: 'angle', min: -3600, max: 3600 });

/** What Sheet metal › Perforate starts with, over the Cell grid's own defaults. */
export const PERFORATE_DEFAULTS = () => ({ sheet: true, shape: 'circle', size: 5, pitch: 8, wall: 3, margin: 5, layout: 'staggered', end: 'through', side: 'in' });

/** 0.16 MW.1107: Holes per row and Rows typed (whole numbers; absent or 0 = as many as fit). */
export const hasCounts = (f) => (f.perRow > 0 || f.rowCount > 0) && f.layout !== 'random' && f.layout !== 'voronoi';
export const countsLayout = (f) => f.layout === 'straight' || f.layout === 'staggered';

/** The material between two cells: typed, or what the pitch leaves. */
export const wallOf = (f) => (f.pitch === undefined ? f.wall : f.pitch - f.size);

const SQ3 = Math.sqrt(3);
const fin = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

/** [message key, values] for the one thing wrong with the numbers and choices, or null. */
export function cellgridProblem(f) {
  if (!CELL_SHAPES.includes(f.shape)) return ['cellgrid.err.shape'];
  if (!fin(f.size, 1e-6, 1e5)) return ['cellgrid.err.positive'];
  if (f.pitch === undefined) { if (!fin(f.wall, 1e-6, 1e5)) return ['cellgrid.err.positive']; }
  else if (!(fin(f.pitch, 1e-6, 2e5) && fin(f.pitch - f.size, 1e-6, 1e5))) return ['cellgrid.err.pitch', { size: +f.size.toPrecision(6) }];
  if (f.shape === 'slot' && !fin(f.slotLength, 1e-6, 1e5)) return ['cellgrid.err.positive'];
  if (f.layout === 'random' && f.shape === 'slot') return ['cellgrid.err.slot_random'];
  if (!fin(f.tip ?? 90, 60, 120)) return ['cellgrid.err.tip'];
  if (!fin(f.point ?? 90, -3600, 3600)) return ['cellgrid.err.angle'];
  if (!(Number.isInteger(f.seed ?? 1) && f.seed >= 0 && f.seed <= 2147483647)) return ['cellgrid.err.seed'];
  if (!fin(f.round ?? 0, 0, 1e5)) return ['cellgrid.err.margin_neg'];
  if (!fin(f.overhang ?? 45, 10, 85)) return ['cellgrid.err.overhang'];
  if (!(fin(f.fromAngle ?? 0, -3600, 3600) && fin(f.toAngle ?? 360, -3600, 3600) && (f.toAngle ?? 360) > (f.fromAngle ?? 0))) return ['cellgrid.err.band_angle'];
  if (!(fin(f.fromH ?? 0, 0, 1e9) && fin(f.toH ?? 0, 0, 1e9) && ((f.toH ?? 0) === 0 || f.toH > (f.fromH ?? 0)))) return ['cellgrid.err.band_height'];
  if (f.shape === 'slot' && f.slotLength < f.size) return ['cellgrid.err.slot_length', { min: +f.size.toPrecision(6) }];
  if (!fin(f.margin, 0, 1e5)) return ['cellgrid.err.margin_neg'];
  if (!CELL_LAYOUTS.includes(f.layout)) return ['cellgrid.err.layout'];
  for (const k of ['perRow', 'rowCount']) if (f[k] !== undefined && !(Number.isInteger(f[k]) && f[k] >= 0 && f[k] <= MAX_CELLS)) return ['cellgrid.err.count', { max: MAX_CELLS }];
  if (f.rowPitch !== undefined && !fin(f.rowPitch, 0, 2e5)) return ['cellgrid.err.row_pitch'];
  if ((f.perRow > 0 || f.rowCount > 0 || f.rowPitch > 0) && !countsLayout(f)) return ['cellgrid.err.count_layout'];
  if (!CELL_EDGES.includes(f.edge)) return ['cellgrid.err.edge'];
  if (!CELL_ENDS.includes(f.end)) return ['cellgrid.err.end'];
  if (!CELL_SIDES.includes(f.side)) return ['cellgrid.err.side'];
  if (f.sheet && f.end !== 'through') return ['cellgrid.err.sheet_through'];
  if (f.end === 'depth' && !fin(f.depth, 1e-6, 1e5)) return ['cellgrid.err.positive'];
  if (!fin(f.angle ?? 0, -3600, 3600)) return ['cellgrid.err.angle'];
  if (!(Array.isArray(f.at) && f.at.length === 2 && f.at.every((v) => fin(v, -1e9, 1e9)))) return ['cellgrid.err.at'];
  return null;
}

/** True when the layout is a honeycomb whatever the layout field says. */
export const isStaggered = (f) => f.shape === 'hexagon' || f.layout === 'staggered';

/** The lattice: pu along the grid's rows, pv between rows, off = the shift of every second row (0 or pu / 2). */
export function pitchOf(f) {
  const wall = wallOf(f), p = f.pitch === undefined ? f.size + f.wall : f.pitch;
  if (f.shape === 'teardrop') {   // 0.14 MW.293: the tip needs room: the lattice step grows by how far the tip reaches past the round part
    const q = p + (cellReach(f) - f.size / 2);
    return isStaggered(f) ? { pu: q, pv: q * SQ3 / 2, off: q / 2 } : { pu: q, pv: q, off: 0 };
  }
  if (f.shape === 'slot') return { pu: f.slotLength + wall, pv: p, off: isStaggered(f) ? (f.slotLength + wall) / 2 : 0 };
  if (f.shape === 'hexagon') return { pu: p, pv: p * SQ3 / 2, off: p / 2 };
  if (f.shape === 'circle' && isStaggered(f)) return { pu: p, pv: p * SQ3 / 2, off: p / 2 };
  return { pu: p, pv: p, off: isStaggered(f) ? p / 2 : 0 };   // square: straight, or a brick pattern
}

/** The distance from a cell's centre to its farthest point. */
export function cellReach(f) {
  if (f.shape === 'circle') return f.size / 2;
  if (f.shape === 'square') return f.size * Math.SQRT1_2;
  if (f.shape === 'hexagon') return f.size / SQ3;
  if (f.shape === 'teardrop') return f.size / 2 / Math.sin((f.tip ?? 90) * Math.PI / 360);
  return f.slotLength / 2;
}

/** The closed-form area of one whole cell (mm², the true shape: a circle is not faceted here). */
export function cellArea(f) {
  const s = f.size;
  if (f.shape === 'circle') return Math.PI * s * s / 4;
  if (f.shape === 'square') return s * s;
  if (f.shape === 'hexagon') return SQ3 / 2 * s * s;
  if (f.shape === 'teardrop') { const r = s / 2, d = cellReach(f), phi = Math.acos(r / d); return r * r * (Math.PI - phi) + r * Math.sqrt(d * d - r * r); }
  return s * (f.slotLength - s) + Math.PI * s * s / 4;
}

/** A whole cell about its own centre, rows along +x: { poly: [[x, y], ...] counter-clockwise, walls: [...] }.
 *  A wall is { seg: [a, b] } (a flat wall) or { cyl: [cx, cy], r } (a round one); the kernel names them. n = facets per full turn. */
export function cellShape(f, n = 64) {
  const s = f.size, poly = [], walls = [];
  if (f.shape === 'square') {
    const h = s / 2; poly.push([-h, -h], [h, -h], [h, h], [-h, h]);
  } else if (f.shape === 'hexagon') {
    const R = s / SQ3;
    for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; poly.push([R * Math.cos(a), R * Math.sin(a)]); }
  } else if (f.shape === 'teardrop') {   // a circle and two tangents meeting at the tip, facing `point` degrees
    const r = s / 2, d = cellReach(f), phi = Math.acos(r / d), th = (f.point ?? 90) * Math.PI / 180, m = Math.max(8, Math.round(n));
    const span = 2 * Math.PI - 2 * phi, k = Math.max(4, Math.ceil(m * span / (2 * Math.PI)));
    poly.push([d * Math.cos(th), d * Math.sin(th)]);
    for (let q = 0; q <= k; q++) { const a = th + phi + span * q / k; poly.push([r * Math.cos(a), r * Math.sin(a)]); }
    const tp = [poly[1], poly[poly.length - 1]];
    walls.push({ seg: [poly[0], poly[1]] }, { cyl: [0, 0], r, arc: [th + phi, th + phi + span] }, { seg: [tp[1], poly[0]] });
    return { poly, walls };
  } else if (f.shape === 'circle') {
    const r = s / 2, m = Math.max(8, Math.round(n));
    for (let k = 0; k < m; k++) { const a = 2 * Math.PI * k / m; poly.push([r * Math.cos(a), r * Math.sin(a)]); }
    walls.push({ cyl: [0, 0], r });
    return { poly, walls };
  } else {
    const r = s / 2, L = f.slotLength / 2 - r, m = Math.max(4, Math.round(n / 2));
    for (let k = 0; k <= m; k++) { const a = -Math.PI / 2 + Math.PI * k / m; poly.push([L + r * Math.cos(a), r * Math.sin(a)]); }
    for (let k = 0; k <= m; k++) { const a = Math.PI / 2 + Math.PI * k / m; poly.push([-L + r * Math.cos(a), r * Math.sin(a)]); }
    walls.push({ seg: [[-L, -r], [L, -r]] }, { cyl: [L, 0], r, arc: [-Math.PI / 2, Math.PI / 2] }, { seg: [[L, r], [-L, r]] }, { cyl: [-L, 0], r, arc: [Math.PI / 2, 1.5 * Math.PI] });
    return { poly, walls };
  }
  for (let k = 0; k < poly.length; k++) walls.push({ seg: [poly[k], poly[(k + 1) % poly.length]] });
  return { poly, walls };
}

/** The material between a cell and the same cell moved by (dx, dy): 0 when they touch or overlap. Convex cells; a circle is exact. */
export function cellGap(f, dx, dy, n = 64) {
  if (f.shape === 'circle') return Math.max(0, Math.hypot(dx, dy) - f.size);
  const a = cellShape(f, n).poly, b = a.map(([x, y]) => [x + dx, y + dy]);
  // apart when some edge's normal separates them (both polygons are convex)
  const apart = (p, q) => p.some((s, i) => {
    const e = p[(i + 1) % p.length], nx = e[1] - s[1], ny = s[0] - e[0];
    return q.every(([x, y]) => (x - s[0]) * nx + (y - s[1]) * ny > 1e-12);
  });
  if (!apart(a, b) && !apart(b, a)) return 0;
  let d = Infinity;
  for (const [p, q] of [[a, b], [b, a]]) for (const [px, py] of p) for (let i = 0; i < q.length; i++) {
    const s = q[i], e = q[(i + 1) % q.length], vx = e[0] - s[0], vy = e[1] - s[1], L2 = vx * vx + vy * vy;
    const k = L2 > 0 ? Math.max(0, Math.min(1, ((px - s[0]) * vx + (py - s[1]) * vy) / L2)) : 0;
    d = Math.min(d, Math.hypot(px - s[0] - k * vx, py - s[1] - k * vy));
  }
  return d;
}

/** The cell's area as facets make it (the kernel cuts facets): n facets per turn for the round parts. */
export function facetArea(f, n = 64) {
  const { poly } = cellShape(f, n);
  let a = 0;
  for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; a += p[0] * q[1] - q[0] * p[1]; }
  return Math.abs(a) / 2;
}

/** Read one Cell grid from a file (untrusted). `c` is part.js's reader context. Throws Error with a plain message. */
export function readCellgrid(f, g, c) {
  const need = (ok, key) => { if (!ok) throw new Error(t(key, { name: g.name })); };
  need(f.sketch === null || f.sketch === undefined || (typeof f.sketch === 'string' && c.ids.has(f.sketch)), 'cellgrid.file.bad.source');
  need(Array.isArray(f.faces) && f.faces.length <= 1, 'cellgrid.file.bad.source');
  g.faces = f.faces.map((r) => {
    need(r && c.goodName(r.name) && c.nameFeatures(r.name).every((x) => c.ids.has(x)), 'model.file.bad.a_face_reference');
    need(r.at === undefined || (Array.isArray(r.at) && r.at.length === 3 && r.at.every((x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 1e9)), 'model.file.bad.a_face_position');
    return { name: r.name, ...(r.at ? { at: [...r.at] } : {}) };
  });
  need((f.sketch ? 1 : 0) + g.faces.length === 1, 'cellgrid.file.bad.source');
  Object.assign(g, {
    sketch: f.sketch ?? null, shape: f.shape, size: f.size, slotLength: f.slotLength ?? 12, wall: f.wall, margin: f.margin, layout: f.layout, angle: f.angle ?? 0,
    at: Array.isArray(f.at) ? [...f.at] : f.at, edge: f.edge, end: f.end, depth: f.depth ?? 1, side: f.side,
  });
  if (f.pitch !== undefined) g.pitch = f.pitch;   // 0.14 MW.144
  for (const k of ['perRow', 'rowCount']) if (f[k] !== undefined) { need(Number.isInteger(f[k]) && f[k] >= 0 && f[k] <= MAX_CELLS, 'cellgrid.file.bad.size'); if (f[k] > 0) g[k] = f[k]; }   // 0.16 MW.1107
  if (f.rowPitch !== undefined) { need(typeof f.rowPitch === 'number' && f.rowPitch >= 0 && f.rowPitch <= 2e5, 'cellgrid.file.bad.size'); if (f.rowPitch > 0) g.rowPitch = f.rowPitch; }   // 0.16 MW.1590
  if (f.onWall !== undefined) { need(typeof f.onWall === 'boolean', 'cellgrid.file.bad.size'); if (f.onWall) g.onWall = true; }
  const more = CELLGRID_MORE();   // 0.14 MW.293
  for (const k of Object.keys(more)) { if (f[k] !== undefined) { need(typeof f[k] === typeof more[k], 'cellgrid.file.bad.size'); g[k] = f[k]; } else g[k] = more[k]; }
  if (f.sheet !== undefined) { need(typeof f.sheet === 'boolean', 'cellgrid.file.bad.size'); if (f.sheet) g.sheet = true; }
  need(cellgridProblem(g) === null, 'cellgrid.file.bad.size');
}

/** 0.16 MW.1107: a grid with Holes per row or Rows typed (an older reader would fill the whole outline). */
export const usesCellgridCounts = (part) => part.features.some((f) => f.type === 'cellgrid' && (f.perRow > 0 || f.rowCount > 0));
/** 0.16 MW.1590: a row spacing, or counts on a round wall (an older reader would refuse them on a full turn or lay a band otherwise). */
export const usesCellgridWall = (part) => part.features.some((f) => f.type === 'cellgrid' && (f.rowPitch > 0 || (f.onWall === true && f.faces?.length > 0 && (f.perRow > 0 || f.rowCount > 0))));
export const usesCellgrid = (part) => part.features.some((f) => f.type === 'cellgrid');
/** 0.14 MW.144: a grid sized by pitch or made by Perforate (an older reader would drop both and could build another part). */
export const usesPerforate = (part) => part.features.some((f) => f.type === 'cellgrid' && (f.pitch !== undefined || f.sheet === true));

/** 0.14 MW.293: a grid using a teardrop, a random or Voronoi layout, pointed tops or a band on a round wall (an older reader would refuse or drop them). */
export const usesCellgridMore = (part) => part.features.some((f) => f.type === 'cellgrid' && (f.shape === 'teardrop' || f.layout === 'random' || f.layout === 'voronoi' || f.pointed === true
  || (f.fromAngle ?? 0) !== 0 || (f.toAngle ?? 360) !== 360 || (f.fromH ?? 0) !== 0 || (f.toH ?? 0) !== 0));

// ---- 0.14 MW.293: seeded random places, Voronoi cells, pointed tops (pure 2D, no manifold) ----

/** A small integer generator (mulberry32): the same seed gives the same numbers on every machine. Returns () => a number in [0, 1). */
export function rng(seed) {
  let s = (seed >>> 0) + 0x9E3779B9 >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let z = s;
    z = Math.imul(z ^ (z >>> 15), z | 1);
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Dart throwing: points in the box [x0, x1] x [y0, y1] no nearer than D to each other, each one `accept([x, y])` allows, in the order they
 * were found. At most `max` + 1 points are made (a caller refuses more). The same seed gives the same list.
 */
export function poissonPoints({ seed, box: [x0, x1, y0, y1], D, accept, max = MAX_CELLS, tries }) {
  const rand = rng(seed), g = D / Math.SQRT2, nx = Math.max(1, Math.ceil((x1 - x0) / g)), ny = Math.max(1, Math.ceil((y1 - y0) / g));
  const cellOf = (x, y) => Math.min(nx - 1, Math.max(0, Math.floor((x - x0) / g))) + nx * Math.min(ny - 1, Math.max(0, Math.floor((y - y0) / g)));
  const grid = new Map(), pts = [];
  const nTry = tries ?? Math.min(400000, 3000 + Math.ceil(60 * (x1 - x0) * (y1 - y0) / (D * D)));
  const D2 = D * D * (1 - 1e-12);
  for (let a = 0; a < nTry && pts.length <= max; a++) {
    const x = x0 + rand() * (x1 - x0), y = y0 + rand() * (y1 - y0);
    const cx = Math.min(nx - 1, Math.max(0, Math.floor((x - x0) / g))), cy = Math.min(ny - 1, Math.max(0, Math.floor((y - y0) / g)));
    let clash = false;
    for (let j = Math.max(0, cy - 2); j <= Math.min(ny - 1, cy + 2) && !clash; j++) for (let i = Math.max(0, cx - 2); i <= Math.min(nx - 1, cx + 2); i++) {
      const q = grid.get(i + nx * j);
      if (q && (q[0] - x) ** 2 + (q[1] - y) ** 2 < D2) { clash = true; break; }
    }
    if (clash || !accept([x, y])) continue;
    grid.set(cellOf(x, y), [x, y]); pts.push([x, y]);
  }
  return pts;
}

/** A convex polygon kept on the side of the line where a*x + b*y <= c. */
export function clipHalf(poly, a, b, c) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], dp = a * p[0] + b * p[1] - c, dq = a * q[0] + b * q[1] - c;
    if (dp <= 0) out.push(p);
    if ((dp < 0 && dq > 0) || (dp > 0 && dq < 0)) { const s = dp / (dp - dq); out.push([p[0] + s * (q[0] - p[0]), p[1] + s * (q[1] - p[1])]); }
  }
  return out;
}

/** The Voronoi cell of every seed (convex, counter-clockwise), bounded by a box of half-size 2.5 D about the seed; D = the seeds' spacing. */
export function voronoiPolys(seeds, D) {
  const grid = new Map(), key = (i, j) => i + ',' + j, R = 7.2 * D;
  seeds.forEach((s, n) => { const k = key(Math.floor(s[0] / D), Math.floor(s[1] / D)); (grid.get(k) || grid.set(k, []).get(k)).push(n); });
  const reach = Math.ceil(R / D);
  return seeds.map((s, n) => {
    const h = 2.5 * D;
    let poly = [[s[0] - h, s[1] - h], [s[0] + h, s[1] - h], [s[0] + h, s[1] + h], [s[0] - h, s[1] + h]];
    const near = [];
    const ci = Math.floor(s[0] / D), cj = Math.floor(s[1] / D);
    for (let i = ci - reach; i <= ci + reach; i++) for (let j = cj - reach; j <= cj + reach; j++) for (const m of grid.get(key(i, j)) || []) {
      if (m === n) continue;
      const d = Math.hypot(seeds[m][0] - s[0], seeds[m][1] - s[1]);
      if (d <= R) near.push([d, m]);
    }
    near.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    for (const [d, m] of near) {
      let far = 0;
      for (const v of poly) far = Math.max(far, Math.hypot(v[0] - s[0], v[1] - s[1]));
      if (d / 2 > far) break;
      const o = seeds[m], a = o[0] - s[0], b = o[1] - s[1];
      poly = clipHalf(poly, a, b, (o[0] * o[0] + o[1] * o[1] - s[0] * s[0] - s[1] * s[1]) / 2);
      if (poly.length < 3) break;
    }
    return poly;
  });
}

/**
 * A convex cell polygon with a pointed top: cut under two lines of slope `overhang` degrees (from level) meeting at its highest point,
 * `up` = the print direction in degrees (90 = +y). Nothing is added, so no wall gets thinner; no upper edge is flatter than `overhang`.
 */
export function pointedTop(poly, up, overhang) {
  const a = (90 - up) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
  const rot = (p, s) => [p[0] * ca - s * p[1] * sa, s * p[0] * sa + p[1] * ca];   // s = 1: up to +y; -1: back
  const q = poly.map((p) => rot(p, 1));
  const top = Math.max(...q.map((p) => p[1])), tol = 1e-9 * Math.max(1, Math.abs(top));
  const hi = q.filter((p) => p[1] >= top - tol), qx = (Math.min(...hi.map((p) => p[0])) + Math.max(...hi.map((p) => p[0]))) / 2;
  const k = Math.tan(overhang * Math.PI / 180);
  let r = clipHalf(q, k, 1, top + k * qx);    // y + k (x - qx) <= top
  r = clipHalf(r, -k, 1, top - k * qx);       // y - k (x - qx) <= top
  const inv = (p) => [p[0] * ca + p[1] * sa, -p[0] * sa + p[1] * ca];
  return r.map(inv);
}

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
 * The outline is taken in from its edge by `margin`; the lattice is laid over it, centred on the middle of that area, and a cell is kept
 * when all of it is inside (whole) or cut off at the margin (clip; a piece thinner than the wall is dropped). The cells are cut in ONE
 * subtraction. Built by the mesh kernel (cellgrid-mesh.js).
 */
import { registerParamField } from './params-part.js';
import { t } from './i18n.js';

export const CELL_SHAPES = ['circle', 'square', 'hexagon', 'slot'];
export const CELL_LAYOUTS = ['straight', 'staggered'];
export const CELL_EDGES = ['whole', 'clip'];
export const CELL_ENDS = ['through', 'depth'];
export const CELL_SIDES = ['in', 'out', 'both'];
/** The most cells one grid may hold; more is refused in words (a larger size or wall makes fewer). */
export const MAX_CELLS = 5000;

export const CELLGRID_LABELS = { get cellgrid() { return t('model.feature.cellgrid'); } };
export const CELLGRID_BASE = { cellgrid: 'CellGrid' };
export const CELLGRID_ICONS = { cellgrid: 'grid-3x3' };
export const CELLGRID_DEFAULTS = {
  cellgrid: () => ({ sketch: null, faces: [], shape: 'hexagon', size: 6, slotLength: 12, wall: 1.5, margin: 2, layout: 'staggered', angle: 0, at: [0, 0], edge: 'whole', end: 'through', depth: 1, side: 'in' }),
};

const label = (key) => ({ get label() { return t('cellgrid.field.' + key); } });
registerParamField('cellgrid', 'size', { ...label('size'), kind: 'length', min: 1e-6, max: 1e5 });
registerParamField('cellgrid', 'slotLength', { ...label('slot_length'), kind: 'length', min: 1e-6, max: 1e5, when: (f) => f.shape === 'slot' });
registerParamField('cellgrid', 'wall', { ...label('wall'), kind: 'length', min: 1e-6, max: 1e5 });
registerParamField('cellgrid', 'margin', { ...label('margin'), kind: 'length', min: 0, max: 1e5 });
registerParamField('cellgrid', 'depth', { ...label('depth'), kind: 'length', min: 1e-6, max: 1e5, when: (f) => f.end === 'depth' });
registerParamField('cellgrid', 'angle', { ...label('angle'), kind: 'angle', min: -3600, max: 3600 });

const SQ3 = Math.sqrt(3);
const fin = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

/** [message key, values] for the one thing wrong with the numbers and choices, or null. */
export function cellgridProblem(f) {
  if (!CELL_SHAPES.includes(f.shape)) return ['cellgrid.err.shape'];
  if (!(fin(f.size, 1e-6, 1e5) && fin(f.wall, 1e-6, 1e5))) return ['cellgrid.err.positive'];
  if (f.shape === 'slot' && !fin(f.slotLength, 1e-6, 1e5)) return ['cellgrid.err.positive'];
  if (f.shape === 'slot' && f.slotLength < f.size) return ['cellgrid.err.slot_length', { min: +f.size.toPrecision(6) }];
  if (!fin(f.margin, 0, 1e5)) return ['cellgrid.err.margin_neg'];
  if (!CELL_LAYOUTS.includes(f.layout)) return ['cellgrid.err.layout'];
  if (!CELL_EDGES.includes(f.edge)) return ['cellgrid.err.edge'];
  if (!CELL_ENDS.includes(f.end)) return ['cellgrid.err.end'];
  if (!CELL_SIDES.includes(f.side)) return ['cellgrid.err.side'];
  if (f.end === 'depth' && !fin(f.depth, 1e-6, 1e5)) return ['cellgrid.err.positive'];
  if (!fin(f.angle ?? 0, -3600, 3600)) return ['cellgrid.err.angle'];
  if (!(Array.isArray(f.at) && f.at.length === 2 && f.at.every((v) => fin(v, -1e9, 1e9)))) return ['cellgrid.err.at'];
  return null;
}

/** True when the layout is a honeycomb whatever the layout field says. */
export const isStaggered = (f) => f.shape === 'hexagon' || f.layout === 'staggered';

/** The lattice: pu along the grid's rows, pv between rows, off = the shift of every second row (0 or pu / 2). */
export function pitchOf(f) {
  const p = f.size + f.wall;
  if (f.shape === 'slot') return { pu: f.slotLength + f.wall, pv: p, off: isStaggered(f) ? (f.slotLength + f.wall) / 2 : 0 };
  if (f.shape === 'hexagon') return { pu: p, pv: p * SQ3 / 2, off: p / 2 };
  if (f.shape === 'circle' && isStaggered(f)) return { pu: p, pv: p * SQ3 / 2, off: p / 2 };
  return { pu: p, pv: p, off: isStaggered(f) ? p / 2 : 0 };   // square: straight, or a brick pattern
}

/** The distance from a cell's centre to its farthest point. */
export function cellReach(f) {
  if (f.shape === 'circle') return f.size / 2;
  if (f.shape === 'square') return f.size * Math.SQRT1_2;
  if (f.shape === 'hexagon') return f.size / SQ3;
  return f.slotLength / 2;
}

/** The closed-form area of one whole cell (mm², the true shape: a circle is not faceted here). */
export function cellArea(f) {
  const s = f.size;
  if (f.shape === 'circle') return Math.PI * s * s / 4;
  if (f.shape === 'square') return s * s;
  if (f.shape === 'hexagon') return SQ3 / 2 * s * s;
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
  need(cellgridProblem(g) === null, 'cellgrid.file.bad.size');
}

export const usesCellgrid = (part) => part.features.some((f) => f.type === 'cellgrid');

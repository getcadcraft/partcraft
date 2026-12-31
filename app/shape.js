/* SPDX-License-Identifier: Apache-2.0 */
/**
 * shape.js — 0.13 MW.17: the ready shapes (Box, Cylinder, Cone, Sphere, Torus; 0.14 MW.166: Tube, Pyramid, Wedge, Ellipsoid) as history features, placed without a sketch (DOM-free).
 *
 *   shape { kind: 'box'|'cylinder'|'cone'|'sphere'|'torus'|'tube'|'pyramid'|'wedge'|'ellipsoid', plane: PlaneRef (a base plane, a reference plane or a flat face),
 *           at: [u, v] (the shape's origin on that plane, in the plane's own axes, mm), angle (° about the plane's normal),
 *           op: 'add'|'cut'|'intersect'|'new', reverse: bool (the other side of the plane),
 *           box: length, width, height, centred (bool: centred on the point, else its corner is on the point)
 *           cylinder: diameter, height          cone: diameter (the base), diameter2 (the top, 0 = a point), height
 *           sphere: diameter (its centre is the point)     torus: diameter (major: across the ring's centre line), diameter2 (minor: the tube)
 *           0.14 MW.166 (file version 17):
 *           tube: diameter (outer), wall, height; 0.15 MW.667: other profiles and a solid bar (outer, inner, across, bore, corner: tube-profile.js)
 *           pyramid: base ('polygon': sides 3-12, diameter across corners | 'rect': length, width), height, top (0 = a point, else the
 *                    top is the base scaled by it, below 1); all five sizes are kept so changing `base` loses nothing
 *           wedge: length, width, height, topLength, topWidth (0 up to the base; one 0 = a ridge, both 0 refused), top centred
 *           ellipsoid: diameter (X), diameter2 (Y), height (Z); its centre is the point
 *           0.16 MW.1138 (file version 157): dome: diameter (the base on the plane), height, form 'sphere' (a slice of a sphere, height up to
 *                    half the diameter) | 'ellipsoid' (half an ellipsoid); it stands on the plane like a cylinder }
 *
 * One feature type with a `kind`, not five: the placement, the result and the file reader are the same for all, only the sizes differ.
 * Box, Cylinder and Cone stand on the plane and rise from it (a Cut goes into the part, as an Extrude cut does); Sphere and Torus are
 * centred on the point. Every size takes a parameter or an equation (params-part.js). The mesh kernel (shape-mesh.js) builds each as a
 * closed mesh, so the volume of a round shape depends on the Curves setting (facets per turn) and is a little under the true value.
 */
import { registerParamField } from './params-part.js';
import { t } from './i18n.js';
import { TUBE_OUTERS, TUBE_INNERS, TUBE_LEAST_WALL, tubeOuter, tubeInner, tubeProfiled, tubeProblem, tubeVolume, tubePolygonal, tubeSpecs, TUBE_MIN_SIDES, TUBE_MAX_SIDES, TUBE_OVALS, tubeOval, ellipsePerimeter, ellipseWallMax } from './tube-profile.js';   // 0.15 MW.667

export { TUBE_OUTERS, TUBE_INNERS, TUBE_LEAST_WALL, TUBE_OVALS, tubeOuter, tubeInner, tubeProfiled, tubeOval };

export const SHAPE_KINDS = ['box', 'cylinder', 'cone', 'sphere', 'torus', 'tube', 'pyramid', 'wedge', 'ellipsoid', 'dome'];
/** 0.16 MW.1138: the two forms of a Dome (file version 157). */
export const DOME_FORMS = ['sphere', 'ellipsoid'];
export const domeForm = (f) => (f.form === 'ellipsoid' ? 'ellipsoid' : 'sphere');
/** 0.14 MW.166: the kinds a 0.13 PartCraft does not know (file version 17). */
export const SHAPE_KINDS_17 = ['tube', 'pyramid', 'wedge', 'ellipsoid'];
export const PYRAMID_BASES = ['polygon', 'rect'];
export const SHAPE_OPS = ['add', 'cut', 'intersect', 'new'];
export const SHAPE_LABELS = { get shape() { return t('model.feature.shape'); } };
export const SHAPE_BASE = { shape: 'Shape' };
export const SHAPE_ICONS = { shape: 'box' };
/** Icons of the commands. */
export const SHAPE_KIND_ICONS = { box: 'box', cylinder: 'database', cone: 'triangle', sphere: 'globe', torus: 'circle', tube: 'circle', pyramid: 'triangle', wedge: 'triangle', ellipsoid: 'egg', dome: 'globe' };
/** Kinds whose height an arrow in the view can pull. */
export const SHAPE_ARROW = new Set(['box', 'cylinder', 'cone', 'tube', 'pyramid', 'wedge', 'ellipsoid', 'dome']);

const SIZES = {
  box: { length: 40, width: 30, height: 20 },
  cylinder: { diameter: 20, height: 30 },
  cone: { diameter: 20, diameter2: 10, height: 15 },
  sphere: { diameter: 10 },
  torus: { diameter: 30, diameter2: 6 },
  tube: { diameter: 20, wall: 2, height: 30 },
  pyramid: { sides: 4, diameter: 30, length: 30, width: 20, height: 25, top: 0 },
  wedge: { length: 40, width: 30, height: 20, topLength: 10, topWidth: 30 },
  ellipsoid: { diameter: 40, diameter2: 20, height: 10 },
  dome: { diameter: 40, height: 20 },
};
export const SHAPE_DEFAULTS = {
  shape: (kind = 'box') => {
    const k = SHAPE_KINDS.includes(kind) ? kind : 'box';
    return { kind: k, plane: { kind: 'base', name: 'top' }, at: [0, 0], angle: 0, op: 'add', reverse: false, ...(k === 'box' ? { centred: true } : {}), ...(k === 'pyramid' ? { base: 'polygon' } : {}), ...(k === 'dome' ? { form: 'sphere' } : {}), ...SIZES[k] };
  },
};

/** The size fields of a kind, in the order Properties lists them. */
export const SHAPE_FIELDS = {
  box: ['length', 'width', 'height'],
  cylinder: ['diameter', 'height'],
  cone: ['diameter', 'diameter2', 'height'],
  sphere: ['diameter'],
  torus: ['diameter', 'diameter2'],
  tube: ['diameter', 'wall', 'height'],
  pyramid: ['sides', 'diameter', 'length', 'width', 'height', 'top'],
  wedge: ['length', 'width', 'height', 'topLength', 'topWidth'],
  ellipsoid: ['diameter', 'diameter2', 'height'],
  dome: ['diameter', 'height'],
};
/** The sizes Properties shows for this shape: a pyramid's follow its base. */
export const shapeFields = (f) => (f.kind === 'tube' ? [...(tubeOuter(f) === 'poly' ? ['sides'] : []), ...(tubeOval(f) ? ['length', 'width'] : [tubeOuter(f) === 'round' ? 'diameter' : 'across']), ...(tubeOuter(f) === 'square' ? ['corner'] : []), ...(tubeInner(f) === 'poly' ? ['boreSides'] : []), ...(tubeInner(f) === 'same' ? ['wall'] : tubeInner(f) === 'none' ? [] : ['bore']), 'height']
  : f.kind !== 'pyramid' ? SHAPE_FIELDS[f.kind] : f.base === 'rect' ? ['length', 'width', 'height', 'top'] : ['sides', 'diameter', 'height', 'top']);
/** A size that may be zero. */
export const shapeZeroOk = (kind, field) => (kind === 'cone' && field === 'diameter2') || (kind === 'pyramid' && field === 'top') || (kind === 'wedge' && (field === 'topLength' || field === 'topWidth')) || (kind === 'tube' && field === 'corner');
/** The word key (shape.field.*) a size is called by, per kind (a cone's two diameters are base and top; a torus' are major and minor). */
export const shapeFieldKey = (kind, field, f) => (field === 'boreSides' ? 'bore_sides' : field === 'bore' ? (f && tubeInner(f) !== 'round' ? 'bore_flats' : 'bore') : field === 'corner' ? 'corner_radius' : field === 'diameter' ? { cone: 'base', torus: 'major', tube: 'outer', pyramid: 'corners', ellipsoid: 'across_x', dome: 'base' }[kind] || 'diameter'
  : field === 'diameter2' ? { cone: 'top', torus: 'minor', ellipsoid: 'across_y' }[kind]
    : { top: 'top_scale', topLength: 'top_length', topWidth: 'top_width' }[field] || field);

const isKind = (...ks) => (f) => ks.includes(f.kind);
const label = (key) => ({ get label() { return t('shape.field.' + key); } });
const isBase = (base) => (f) => f.kind === 'pyramid' && (f.base === 'rect' ? 'rect' : 'polygon') === base;
const any = (...tests) => (f) => tests.some((w) => w(f));
// the sizes a parameter or an equation can drive (kind-aware: a field only shows for the kinds that have it)
registerParamField('shape', 'length', { ...label('length'), kind: 'length', min: 1e-6, max: 1e7, when: any(isKind('box', 'wedge'), isBase('rect'), tubeOval) });
registerParamField('shape', 'width', { ...label('width'), kind: 'length', min: 1e-6, max: 1e7, when: any(isKind('box', 'wedge'), isBase('rect'), tubeOval) });
registerParamField('shape', 'height', { ...label('height'), kind: 'length', min: 1e-6, max: 1e7, when: isKind('box', 'cylinder', 'cone', 'tube', 'pyramid', 'wedge', 'ellipsoid', 'dome') });
registerParamField('shape', 'diameter', { ...label('diameter'), kind: 'length', min: 0, max: 1e7, when: any(isKind('cylinder', 'cone', 'sphere', 'torus', 'ellipsoid', 'dome'), isBase('polygon'), (f) => f.kind === 'tube' && tubeOuter(f) === 'round') });
// 0.15 MW.667: a tube's other profiles
registerParamField('shape', 'across', { ...label('across'), kind: 'length', min: 1e-6, max: 1e7, when: (f) => f.kind === 'tube' && tubeOuter(f) !== 'round' && !tubeOval(f) });
registerParamField('shape', 'bore', { ...label('bore'), kind: 'length', min: 1e-6, max: 1e7, when: (f) => f.kind === 'tube' && !['same', 'none'].includes(tubeInner(f)) });
registerParamField('shape', 'corner', { ...label('corner_radius'), kind: 'length', min: 0, max: 1e7, when: (f) => f.kind === 'tube' && tubeOuter(f) === 'square' });
registerParamField('shape', 'diameter2', { ...label('diameter2'), kind: 'length', min: 0, max: 1e7, when: isKind('cone', 'torus', 'ellipsoid') });
registerParamField('shape', 'wall', { ...label('wall'), kind: 'length', min: 0, max: 1e7, when: any(isKind('torus'), (f) => f.kind === 'tube' && tubeInner(f) === 'same') });
// 0.16 MW.1026: a polygon tube has its own limits, and a parameter that gives a fraction or too many sides is refused, not rounded
const polyTube = (role) => (f) => f.kind === 'tube' && (role === 'outer' ? tubeOuter(f) : tubeInner(f)) === 'poly';
const tubeSideLimits = (f) => (f.kind === 'tube' ? { min: TUBE_MIN_SIDES, max: TUBE_MAX_SIDES, exact: true } : null);
registerParamField('shape', 'sides', { ...label('sides'), kind: 'count', min: 3, max: 12, integer: true, when: any(isBase('polygon'), polyTube('outer')), limits: tubeSideLimits });
registerParamField('shape', 'boreSides', { ...label('bore_sides'), kind: 'count', min: TUBE_MIN_SIDES, max: TUBE_MAX_SIDES, integer: true, when: polyTube('inner'), limits: tubeSideLimits, def: (f) => tubeSpecs(f).inner.n });
registerParamField('shape', 'top', { ...label('top_scale'), kind: 'number', min: 0, max: 0.999999, when: isKind('pyramid') });
registerParamField('shape', 'topLength', { ...label('top_length'), kind: 'length', min: 0, max: 1e7, when: isKind('wedge') });
registerParamField('shape', 'topWidth', { ...label('top_width'), kind: 'length', min: 0, max: 1e7, when: isKind('wedge') });
// 0.16 MW.1049: the flares' sizes take parameters too
const flarable = (f) => shapeFlareKind(f);
registerParamField('shape', 'footFlare', { ...label('foot_flare'), kind: 'length', min: 0, max: 1e5, when: flarable });
registerParamField('shape', 'topFlare', { ...label('top_flare'), kind: 'length', min: 0, max: 1e5, when: flarable });
registerParamField('shape', 'footFlareHeight', { ...label('flare_height'), kind: 'length', min: 1e-6, max: 1e5, when: (f) => flarable(f) && f.footFlareKind === 'chamfer' });
registerParamField('shape', 'topFlareHeight', { ...label('flare_height'), kind: 'length', min: 1e-6, max: 1e5, when: (f) => flarable(f) && f.topFlareKind === 'chamfer' });
registerParamField('shape', 'angle', { ...label('angle'), kind: 'angle', min: -3600, max: 3600 });
// 0.14 MW.458: a box as a frame, round shapes cut to an angle, a hollow torus (file version 41; written only when used)
registerParamField('shape', 'bar', { ...label('bar'), kind: 'length', min: 1e-6, max: 1e7, when: (f) => f.kind === 'box' && f.frame === true });
registerParamField('shape', 'radius', { ...label('corner_radius'), kind: 'length', min: 0, max: 1e7, when: isKind('box') });
registerParamField('shape', 'sweep', { ...label('sweep'), kind: 'angle', min: 1e-6, max: 360, when: isKind('cylinder', 'cone', 'tube', 'torus') });
registerParamField('shape', 'start', { ...label('start'), kind: 'angle', min: -3600, max: 3600, when: isKind('cylinder', 'cone', 'tube', 'torus') });
registerParamField('shape', 'tubeSweep', { ...label('tube_sweep'), kind: 'angle', min: 1e-6, max: 360, when: isKind('torus') });
registerParamField('shape', 'tubeStart', { ...label('tube_start'), kind: 'angle', min: -3600, max: 3600, when: isKind('torus') });

/** 0.14 MW.458: the option fields a kind may carry beyond its sizes (numbers; the box's switches are booleans). */
export const SHAPE_OPTION_NUMBERS = { box: ['bar', 'radius'], cylinder: ['sweep', 'start'], cone: ['sweep', 'start'], tube: ['sweep', 'start', 'length', 'width', 'across', 'bore', 'corner', 'sides', 'boreSides'], torus: ['sweep', 'start', 'tubeSweep', 'tubeStart', 'wall'] };
export const SHAPE_OPEN_SIDES = ['openX', 'openY', 'openZ'];

// 0.16 MW.1049: a foot flare and a top flare on a Box, a whole Cylinder and a solid bar (a Tube with Inside None): a ring of material
// outside the wall, rounded or chamfered, kept with the shape (file version 145; written only when used)
export const FLARE_KINDS = ['round', 'chamfer'];
export const FLARE_MAX = 1e5;
export const FLARE_NUMBERS = ['footFlare', 'topFlare', 'footFlareHeight', 'topFlareHeight'];
export const FLARE_WORDS = ['footFlareKind', 'topFlareKind'];
/** True when this shape can carry flares: a Box that is not a frame, a whole Cylinder, a whole solid bar. */
export const shapeFlareKind = (f) => (f.kind === 'box' ? f.frame !== true : f.kind === 'cylinder' ? shapeSweep(f) >= 360 : f.kind === 'tube' ? tubeInner(f) === 'none' && shapeSweep(f) >= 360 : false);
const flareSide = (f, w) => {   // one flare as { size, height, kind }, or null for none
  const size = f[w + 'Flare'];
  if (!(size > 0)) return null;
  const kind = f[w + 'FlareKind'] === 'chamfer' ? 'chamfer' : 'round';
  const hh = f[w + 'FlareHeight'];
  return { size, height: kind === 'chamfer' && hh > 0 ? hh : size, kind };   // a rounded flare is a quarter circle: as high as it is wide
};
/** { foot, top } of the flares a shape builds (each { size, height, kind } or null); both null when the kind cannot carry them. */
export const shapeFlares = (f) => (shapeFlareKind(f) ? { foot: flareSide(f, 'foot'), top: flareSide(f, 'top') } : { foot: null, top: null });
export const shapeHasFlare = (f) => { const s = shapeFlares(f); return !!(s.foot || s.top); };
/**
 * The outline a flare grows from: its area, perimeter, the join of the outward push and kappa (the area an outward push d adds beyond
 * perimeter * d: pi for a round join, the sum of tan(half the turn) at the corners for a mitered one), so the push at d has area A + P d + kappa d^2.
 */
export function flareOutline(f) {
  if (f.kind === 'cylinder') { const r = f.diameter / 2; return { A: Math.PI * r * r, P: 2 * Math.PI * r, kappa: Math.PI, join: 'Round' }; }
  if (f.kind === 'box') {
    const L = f.length, W = f.width, r = f.radius || 0;
    return r > 0 ? { A: L * W - (4 - Math.PI) * r * r, P: 2 * (L + W) - 8 * r + 2 * Math.PI * r, kappa: Math.PI, join: 'Round' } : { A: L * W, P: 2 * (L + W), kappa: 4, join: 'Miter' };
  }
  const { outer } = tubeSpecs(f);
  if (outer.kind === 'ellipse') { const a = outer.size / 2, b = outer.size2 / 2; return { A: Math.PI * a * b, P: ellipsePerimeter(a, b), kappa: Math.PI, join: 'Miter' }; }   // mitered facets: every point of the pushed outline lies d off a facet, so the flare names as one face
  if (outer.kind === 'slot') { const r = outer.size2 / 2, s = outer.size - outer.size2; return { A: Math.PI * r * r + 2 * r * s, P: 2 * Math.PI * r + 2 * s, kappa: Math.PI, join: 'Round' }; }
  if (outer.kind === 'round') { const r = outer.size / 2; return { A: Math.PI * r * r, P: 2 * Math.PI * r, kappa: Math.PI, join: 'Round' }; }
  const n = outer.kind === 'poly' ? outer.n : { square: 4, hex: 6, oct: 8 }[outer.kind], c = outer.corner || 0, h0 = outer.size / 2 - c, tn = Math.tan(Math.PI / n);
  // the sharp polygon of apothem h0 grown by c with round corners: area n h0^2 tan + perimeter * c + pi c^2
  return { A: n * h0 * h0 * tn + 2 * n * h0 * tn * c + Math.PI * c * c, P: 2 * n * h0 * tn + 2 * Math.PI * c, kappa: c > 0 ? Math.PI : n * tn, join: c > 0 ? 'Round' : 'Miter' };
}
/** The levels of one flare, outermost first: { d (outward push of the outline), z (height above the face it stands on) }. Chamfer: two levels; rounded: a quarter circle in `q` steps. */
export function flareLevels(fl, q) {
  if (fl.kind === 'chamfer') return [{ d: fl.size, z: 0 }, { d: 0, z: fl.height }];
  return Array.from({ length: q + 1 }, (_, i) => { const a = Math.PI / 2 * i / q; return { d: fl.size * (1 - Math.sin(a)), z: fl.height * (1 - Math.cos(a)) }; });
}
/**
 * The volume of the flares (mm³), closed form. Every slab between two levels of a convex outline is the hull of two pushed outlines,
 * whose section at a height is the outline pushed by d(z); its area is A + P d + kappa d^2, so the ring (without the body) is the
 * integral of P d + kappa d^2 over the height: chamfer (d falls straight from size to 0): h (P s / 2 + kappa s^2 / 3); rounded (the
 * quarter circle): h (P s (1 - pi/4) + kappa s^2 (5/3 - pi/2)). The mesh's layers approach this as the Curves setting rises.
 */
export function flareVolume(f) {
  const { foot, top } = shapeFlares(f);
  if (!foot && !top) return 0;
  const { P, kappa } = flareOutline(f);
  const ring = (fl) => (fl.kind === 'chamfer' ? fl.height * (P * fl.size / 2 + kappa * fl.size ** 2 / 3) : fl.height * (P * fl.size * (1 - Math.PI / 4) + kappa * fl.size ** 2 * (5 / 3 - Math.PI / 2)));
  return (foot ? ring(foot) : 0) + (top ? ring(top) : 0);
}
/** A message key when the flare fields cannot make a flare (they are only looked at when the shape can carry them). */
function flareProblem(f) {
  if (!shapeFlareKind(f)) return null;
  const sizeOk = (v) => v === undefined || (Number.isFinite(v) && v >= 0 && v <= FLARE_MAX);
  let total = 0;
  for (const w of ['foot', 'top']) {
    const s = f[w + 'Flare'], k = f[w + 'FlareKind'], h = f[w + 'FlareHeight'];
    if (!sizeOk(s) || (s !== undefined && !Number.isFinite(s))) return 'shape.err.flare_size';
    if (k !== undefined && !FLARE_KINDS.includes(k)) return 'shape.err.flare_kind';
    if (h !== undefined && !(Number.isFinite(h) && h > 0 && h <= FLARE_MAX)) return 'shape.err.flare_height';
    if (s > 0) total += k === 'chamfer' && h > 0 ? h : s;
  }
  return total < f.height ? null : 'shape.err.flare_height';
}
const SLICE_KINDS = ['cylinder', 'cone', 'tube', 'torus'];
/** The slice (° kept) and its start, whole = 360 / 0. */
export const shapeSweep = (f) => (f.sweep === undefined ? 360 : f.sweep);
export const shapeTubeSweep = (f) => (f.tubeSweep === undefined ? 360 : f.tubeSweep);
export const shapeIsFrame = (f) => f.kind === 'box' && f.frame === true;

/** 0.14 MW.458: the angle options (sweep, start, tubeSweep, tubeStart) must be numbers; a slice is above 0 and at most 360. */
function shapeSliceProblem(f) {
  const fin = (v) => v === undefined || Number.isFinite(v);
  const part = (v) => v === undefined || (Number.isFinite(v) && v > 0 && v <= 360);
  if (!SLICE_KINDS.includes(f.kind)) return null;
  if (!fin(f.start) || !part(f.sweep)) return 'shape.err.sweep';
  if (f.kind === 'torus' && (!fin(f.tubeStart) || !part(f.tubeSweep))) return 'shape.err.tube_sweep';
  return null;
}

/** 0.17 MW.1184: the numbers a shape.err.* message names (t() ignores what a message does not use). */
export const shapeProblemVars = (f) => (tubeOval(f) && f.width > 0 && f.length > 0 ? { max: +ellipseWallMax(f).toPrecision(4) } : {});

/** A message key (shape.err.*) when the sizes cannot make the shape, else null. */
export function shapeProblem(f) {
  const pos = (v) => Number.isFinite(v) && v > 0;
  const ok = (v) => Number.isFinite(v) && v >= 0;
  const slice = shapeSliceProblem(f);
  if (slice) return slice;
  const base = shapeBaseProblem(f);
  return base || flareProblem(f);
}
function shapeBaseProblem(f) {
  const pos = (v) => Number.isFinite(v) && v > 0;
  const ok = (v) => Number.isFinite(v) && v >= 0;
  switch (f.kind) {
    case 'box': {
      if (!(pos(f.length) && pos(f.width) && pos(f.height))) return 'shape.err.positive';
      const small = Math.min(f.length, f.width, f.height);
      if (f.frame === true && !(pos(f.bar) && 2 * f.bar < small)) return pos(f.bar) ? 'shape.err.bar' : 'shape.err.positive';
      if (f.radius !== undefined && !(ok(f.radius) && 2 * f.radius <= Math.min(f.length, f.width))) return 'shape.err.radius';
      return null;
    }
    case 'cylinder': return pos(f.diameter) && pos(f.height) ? null : 'shape.err.positive';
    case 'cone': if (!(ok(f.diameter) && ok(f.diameter2) && pos(f.height))) return 'shape.err.positive'; return f.diameter > 0 || f.diameter2 > 0 ? null : 'shape.err.cone_flat';
    case 'sphere': return pos(f.diameter) ? null : 'shape.err.positive';
    case 'torus':
      if (!(pos(f.diameter) && pos(f.diameter2))) return 'shape.err.positive';
      if (!(f.diameter2 < f.diameter)) return 'shape.err.torus_tube';
      return f.wall === undefined || (ok(f.wall) && f.wall < f.diameter2 / 2) ? null : 'shape.err.torus_wall';
    case 'tube': if (tubeProfiled(f)) return tubeProblem(f); if (!(pos(f.diameter) && pos(f.wall) && pos(f.height))) return 'shape.err.positive'; return 2 * f.wall < f.diameter ? null : 'shape.err.tube_wall';
    case 'pyramid': {
      if (f.base === 'rect') { if (!(pos(f.length) && pos(f.width))) return 'shape.err.positive'; }
      else { if (!(Number.isInteger(f.sides) && f.sides >= 3 && f.sides <= 12)) return 'shape.err.sides'; if (!pos(f.diameter)) return 'shape.err.positive'; }
      if (!pos(f.height)) return 'shape.err.positive';
      return ok(f.top) && f.top < 1 ? null : 'shape.err.top';
    }
    case 'wedge':
      if (!(pos(f.length) && pos(f.width) && pos(f.height))) return 'shape.err.positive';
      if (!(ok(f.topLength) && ok(f.topWidth) && f.topLength <= f.length && f.topWidth <= f.width)) return 'shape.err.wedge_top';
      return f.topLength > 0 || f.topWidth > 0 ? null : 'shape.err.wedge_point';
    case 'ellipsoid': return pos(f.diameter) && pos(f.diameter2) && pos(f.height) ? null : 'shape.err.positive';
    case 'dome':   // 0.16 MW.1138: a slice of a sphere is at most half its diameter high (more is the other form)
      if (!(pos(f.diameter) && pos(f.height))) return 'shape.err.positive';
      if (f.form !== undefined && !DOME_FORMS.includes(f.form)) return 'shape.err.dome_form';
      return domeForm(f) === 'sphere' && f.height > f.diameter / 2 * (1 + 1e-12) ? 'shape.err.dome_height' : null;
    default: return 'shape.err.kind';
  }
}

/** The closed-form volume of the true shape (mm³), 64-bit: what the facets approach as the Curves setting rises. */
/** Area of a rounded rectangle (L x W, corner radius r) inside |x| <= px, |y| <= py (px <= L/2, py <= W/2): four quarters, closed form. */
function roundedArea(L, W, r, px, py) {
  const cx = L / 2 - r, cy = W / 2 - r;
  const F = (u) => (r === 0 ? 0 : 0.5 * (u * Math.sqrt(Math.max(0, r * r - u * u)) + r * r * Math.asin(Math.min(1, Math.max(-1, u / r)))));   // integral of sqrt(r^2 - u^2)
  const x1 = Math.min(px, cx);
  let a = x1 > 0 ? py * x1 : 0;                                  // the straight top: y runs up to W/2, clipped at py
  if (px > cx && r > 0) {
    const xe = Math.min(px, L / 2);
    if (py <= cy) a += py * (xe - cx);
    else {
      const xs = Math.min(xe, cx + Math.sqrt(Math.max(0, r * r - (py - cy) ** 2)));   // the arc is above py up to here
      a += py * (xs - cx);
      if (xe > xs) a += cy * (xe - xs) + F(xe - cx) - F(xs - cx);
    }
  }
  return 4 * a;
}

/** Volume of a box with the frame / corner options (mm³): outside solid minus the union of the openings, by inclusion and exclusion. */
function boxVolume(f) {
  const L = f.length, W = f.width, H = f.height, r = f.radius || 0;
  const outer = L * W - (4 - Math.PI) * r * r;
  if (f.frame !== true) return outer * H;
  const b = f.bar, a = W - 2 * b, d = L - 2 * b, c = H - 2 * b, ri = Math.max(0, r - b);
  const open = [f.openX !== false, f.openY !== false, f.openZ !== false];
  const Ai = d * a - (4 - Math.PI) * ri * ri;                    // the Z opening: the outline pulled in by the bar
  const VX = roundedArea(L, W, r, L / 2, a / 2) * c, VY = roundedArea(L, W, r, d / 2, W / 2) * c, VZ = Ai * H;
  const VXY = roundedArea(L, W, r, d / 2, a / 2) * c, VXZ = Ai * c, VYZ = Ai * c, VXYZ = Ai * c;
  const [x, y, z] = open;
  const cut = (x ? VX : 0) + (y ? VY : 0) + (z ? VZ : 0) - (x && y ? VXY : 0) - (x && z ? VXZ : 0) - (y && z ? VYZ : 0) + (x && y && z ? VXYZ : 0);
  return outer * H - cut;
}

/** The torus' tube section: its area and its first moment across the ring (mm², mm³ about the tube's centre line), 0 = whole. */
function tubeSection(f) {
  const r = f.diameter2 / 2, w = f.wall || 0, ri = r - w, phi = shapeTubeSweep(f) * Math.PI / 180;
  if (phi >= 2 * Math.PI - 1e-12) return { A: Math.PI * (r * r - (w > 0 ? ri * ri : 0)), M: 0 };
  const a0 = (f.tubeStart || 0) * Math.PI / 180, a1 = a0 + phi, ds = Math.sin(a1) - Math.sin(a0);
  if (w > 0) return { A: 0.5 * phi * (r * r - ri * ri), M: (r ** 3 - ri ** 3) / 3 * ds };   // a gutter: an annular sector
  return { A: 0.5 * r * r * (phi - Math.sin(phi)), M: r ** 3 / 3 * ds - 0.5 * r * r * Math.sin(phi) * r * (Math.cos(a0) + Math.cos(a1)) / 3 };   // sector minus the triangle to the chord
}

export function shapeVolume(f) {
  return shapeBodyVolume(f) + flareVolume(f);   // 0.16 MW.1049: the body, plus the flares' rings (closed form: flareVolume)
}
function shapeBodyVolume(f) {
  const r = (d) => d / 2;
  const turn = shapeSweep(f) / 360;
  switch (f.kind) {
    case 'box': return boxVolume(f);
    case 'cylinder': return Math.PI * r(f.diameter) ** 2 * f.height * turn;
    case 'cone': { const a = r(f.diameter), b = r(f.diameter2); return Math.PI * f.height / 3 * (a * a + a * b + b * b) * turn; }
    case 'sphere': return 4 / 3 * Math.PI * r(f.diameter) ** 3;
    case 'torus': { const { A, M } = tubeSection(f); return 2 * Math.PI * turn * (r(f.diameter) * A + M); }
    case 'tube': if (tubeProfiled(f)) return tubeVolume(f, shapeSweep(f), f.start || 0); return Math.PI * f.wall * (f.diameter - f.wall) * f.height * turn;   // pi (R^2 - r^2) h, without the subtraction of near-equal squares
    case 'pyramid': {
      const A = f.base === 'rect' ? f.length * f.width : f.sides / 2 * r(f.diameter) ** 2 * Math.sin(2 * Math.PI / f.sides);
      return f.height * A * (1 + f.top + f.top * f.top) / 3;
    }
    case 'wedge': return f.height / 6 * (f.length * f.width + (f.length + f.topLength) * (f.width + f.topWidth) + f.topLength * f.topWidth);   // prismatoid rule
    case 'ellipsoid': return 4 / 3 * Math.PI * r(f.diameter) * r(f.diameter2) * r(f.height);
    case 'dome': { const a = r(f.diameter), h = f.height; return domeForm(f) === 'ellipsoid' ? 2 / 3 * Math.PI * a * a * h : Math.PI * h * (3 * a * a + h * h) / 6; }   // 0.16 MW.1138: half an ellipsoid; a slice of a sphere (cap)
    default: return 0;
  }
}

/** The shape.field.* word of an option whose file key is not its label's key (shapeFieldKey gives the rest). */
const FILE_FIELD_KEYS = { radius: 'corner_radius', tubeSweep: 'tube_sweep', tubeStart: 'tube_start', footFlare: 'foot_flare', topFlare: 'top_flare', footFlareHeight: 'flare_height', topFlareHeight: 'flare_height' };

/** Read one shape from a file (untrusted); `c` is part.js's reader context. Throws Error with a plain message. */
export function readShape(f, g, c) {
  const need = (ok, key) => { if (!ok) throw new Error(t(key, { name: g.name })); };   // key: shape.file.bad.* = "{name}: … is bad."
  const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  // a size that cannot be read: named as Properties names it, with what the file holds and what is allowed
  const size = (k, lo, hi) => {
    const v = f[k];
    if (num(v, lo, hi)) return;
    const field = t('shape.field.' + (FILE_FIELD_KEYS[k] || shapeFieldKey(f.kind, k, f)));
    if (!Number.isFinite(v)) throw new Error(t('shape.file.bad.missing', { name: g.name, field }));
    // a pyramid's side count and top share have narrower limits than the reader's: the reason Properties gives
    if (k === 'sides' || k === 'top') throw new Error(t('shape.file.bad.problem', { name: g.name, problem: t('shape.err.' + k) }));
    // a diameter the reader lets be 0 is still refused at 0 (only a cone's may be), and a frame's bar thickness is never 0 or less
    const above = k === 'bar' || ((k === 'diameter' || k === 'diameter2') && f.kind !== 'cone');
    throw new Error(t(above ? 'shape.file.bad.positive' : 'shape.file.bad.range', { name: g.name, field, value: v, min: lo, max: hi }));
  };
  need(SHAPE_KINDS.includes(f.kind), 'shape.file.bad.kind');
  need(SHAPE_OPS.includes(f.op), 'model.file.bad.the_operation');
  need(Array.isArray(f.at) && f.at.length === 2 && f.at.every((v) => num(v, -1e9, 1e9)), 'shape.file.bad.at');
  need(f.angle === undefined || num(f.angle, -3600, 3600), 'shape.file.bad.angle');
  const plane = (() => { try { return c.readPlane(f.plane, c.ids, c.types); } catch (e) { throw new Error(t('shape.file.bad.plane', { name: g.name, problem: String(e.message).replace(/\.$/, '') })); } })();
  const sizes = {};
  const later = SHAPE_KINDS_17.includes(f.kind) || f.kind === 'dome';
  if (f.kind === 'dome') need(f.form === undefined || DOME_FORMS.includes(f.form), 'shape.file.bad.size');   // 0.16 MW.1138
  if (f.kind === 'pyramid') need(PYRAMID_BASES.includes(f.base), 'shape.file.bad.size');
  for (const k of SHAPE_FIELDS[f.kind]) {
    size(k, k === 'diameter' || k === 'diameter2' || k === 'top' || k === 'topLength' || k === 'topWidth' ? 0 : 1e-6, 1e7);
    sizes[k] = f[k];
  }
  // 0.14 MW.458: the options, kept only when the file has them (a value out of range is the file's fault; sizes that do not go together are the feature's error)
  const opts = {};
  for (const k of SHAPE_OPTION_NUMBERS[f.kind] || []) {
    if (f[k] === undefined) continue;
    if (f.kind === 'tube' && (k === 'sides' || k === 'boreSides')) { need(Number.isInteger(f[k]) && f[k] >= TUBE_MIN_SIDES && f[k] <= TUBE_MAX_SIDES, 'shape.file.bad.sides'); opts[k] = f[k]; continue; }   // 0.16 MW.1026
    size(k, k === 'wall' || k === 'radius' || k === 'corner' ? 0 : k === 'sweep' || k === 'tubeSweep' || k === 'across' || k === 'bore' || k === 'length' || k === 'width' ? 1e-6 : -3600, k === 'sweep' || k === 'tubeSweep' ? 360 : k === 'start' || k === 'tubeStart' ? 3600 : 1e7);
    opts[k] = f[k];
  }
  if (f.kind === 'tube') for (const [k, list] of [['outer', TUBE_OUTERS], ['inner', TUBE_INNERS]]) { if (f[k] === undefined) continue; need(list.includes(f[k]), 'shape.file.bad.size'); opts[k] = f[k]; }   // 0.15 MW.667
  if (f.kind === 'tube' && f.roundEnds !== undefined) { need(typeof f.roundEnds === 'boolean', 'shape.file.bad.size'); opts.roundEnds = f.roundEnds; }   // 0.16 MW.1026
  if (['box', 'cylinder', 'tube'].includes(f.kind)) {   // 0.16 MW.1049: the flares (kept only when the file has them)
    for (const k of FLARE_NUMBERS) { if (f[k] === undefined) continue; size(k, k.endsWith('Height') ? 1e-6 : 0, FLARE_MAX); opts[k] = f[k]; }
    for (const k of FLARE_WORDS) { if (f[k] === undefined) continue; need(FLARE_KINDS.includes(f[k]), 'shape.file.bad.size'); opts[k] = f[k]; }
  }
  if (f.kind === 'box') for (const k of ['frame', ...SHAPE_OPEN_SIDES]) { if (f[k] === undefined) continue; need(typeof f[k] === 'boolean', 'shape.file.bad.size'); opts[k] = f[k]; }
  Object.assign(g, { kind: f.kind, plane, at: [...f.at], angle: f.angle ?? 0, op: f.op, reverse: f.reverse === true, ...(f.kind === 'box' ? { centred: f.centred !== false } : {}), ...(f.kind === 'pyramid' ? { base: f.base } : {}), ...(f.kind === 'dome' ? { form: domeForm(f) } : {}), ...sizes, ...opts });
  // 0.14 MW.166: sizes that do not go together are the feature's error, not the file's (an equation can drive them there)
  if (f.kind === 'tube') {   // another outline, outside or inside, needs its own size
    const outer = opts.outer === undefined || opts.outer === 'round' ? [] : TUBE_OVALS.includes(opts.outer) ? ['length', 'width'] : ['across'];
    const inner = opts.inner === undefined || opts.inner === 'same' || opts.inner === 'none' ? [] : ['bore'];
    const gone = [...outer, ...inner].find((k) => opts[k] === undefined);
    if (gone) throw new Error(t('shape.file.bad.missing', { name: g.name, field: t('shape.field.' + shapeFieldKey('tube', gone, f)) }));
  }
  if (!later && !Object.keys(opts).length) { const why = shapeProblem(g); if (why) throw new Error(t('shape.file.bad.problem', { name: g.name, problem: t(why, shapeProblemVars(g)) })); }
}

/** Feature ids a shape depends on: the face it stands on. */
export function shapeDeps(f, nameFeatures) {
  if (f.type !== 'shape' || !f.plane) return [];
  const d = new Set();
  if (f.plane.kind === 'face') { d.add(f.plane.feature); if (f.plane.name) nameFeatures(f.plane.name).forEach((x) => d.add(x)); }
  return [...d];
}

/** 0.15 MW.667: a tube with another profile or a solid bar (file version 70: an older PartCraft would build a round tube). */
export const usesTubeProfile = (part) => part.features.some((f) => f.type === 'shape' && tubeProfiled(f));
/** 0.17 MW.1184: an ellipse or slot bar (an older PartCraft would build a round tube). */
export const usesTubeOval = (part) => part.features.some((f) => f.type === 'shape' && tubeOval(f));
/** 0.16 MW.1026: a polygon tube or rounded ends (file version 144: an older PartCraft cannot build either). */
export const usesTubePoly = (part) => part.features.some((f) => f.type === 'shape' && (tubePolygonal(f) || (f.kind === 'tube' && f.roundEnds === true)));
/** 0.16 MW.1049: a flare on a shape (file version 145: an older PartCraft would build the shape without it). */
export const usesShapeFlare = (part) => part.features.some((f) => f.type === 'shape' && shapeHasFlare(f));
/** 0.16 MW.1138: a Dome shape (file version 157: an older PartCraft does not know the kind and says so). */
export const usesShapeDome = (part) => part.features.some((f) => f.type === 'shape' && f.kind === 'dome');
export const usesShape = (part) => part.features.some((f) => f.type === 'shape');
export const usesShape17 = (part) => part.features.some((f) => f.type === 'shape' && SHAPE_KINDS_17.includes(f.kind));
/** 0.14 MW.458: a frame, a slice, a hollow torus or a rounded box (file version 41: an older PartCraft would build the whole solid shape). Whole values (360, 0) do not count. */
export const usesShape41 = (part) => part.features.some((f) => f.type === 'shape' && (
  (f.kind === 'box' && (f.frame === true || (f.radius || 0) > 0))
  || (SLICE_KINDS.includes(f.kind) && (shapeSweep(f) !== 360))
  || (f.kind === 'torus' && (shapeTubeSweep(f) !== 360 || (f.wall || 0) > 0))));

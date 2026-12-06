/* SPDX-License-Identifier: Apache-2.0 */
/**
 * shape.js — 0.13 MW.17: the ready shapes (Box, Cylinder, Cone, Sphere, Torus) as history features, placed without a sketch (DOM-free).
 *
 *   shape { kind: 'box'|'cylinder'|'cone'|'sphere'|'torus', plane: PlaneRef (a base plane, a reference plane or a flat face),
 *           at: [u, v] (the shape's origin on that plane, in the plane's own axes, mm), angle (° about the plane's normal),
 *           op: 'add'|'cut'|'intersect'|'new', reverse: bool (the other side of the plane),
 *           box: length, width, height, centred (bool: centred on the point, else its corner is on the point)
 *           cylinder: diameter, height          cone: diameter (the base), diameter2 (the top, 0 = a point), height
 *           sphere: diameter (its centre is the point)     torus: diameter (major: across the ring's centre line), diameter2 (minor: the tube) }
 *
 * One feature type with a `kind`, not five: the placement, the result and the file reader are the same for all, only the sizes differ.
 * Box, Cylinder and Cone stand on the plane and rise from it (a Cut goes into the part, as an Extrude cut does); Sphere and Torus are
 * centred on the point. Every size takes a parameter or an equation (params-part.js). The mesh kernel (shape-mesh.js) builds each as a
 * closed mesh, so the volume of a round shape depends on the Curves setting (facets per turn) and is a little under the true value.
 */
import { registerParamField } from './params-part.js';
import { t } from './i18n.js';

export const SHAPE_KINDS = ['box', 'cylinder', 'cone', 'sphere', 'torus'];
export const SHAPE_OPS = ['add', 'cut', 'intersect', 'new'];
export const SHAPE_LABELS = { get shape() { return t('model.feature.shape'); } };
export const SHAPE_BASE = { shape: 'Shape' };
export const SHAPE_ICONS = { shape: 'box' };
/** Icons of the five commands. */
export const SHAPE_KIND_ICONS = { box: 'box', cylinder: 'database', cone: 'triangle', sphere: 'globe', torus: 'circle' };
/** Kinds whose height an arrow in the view can pull. */
export const SHAPE_ARROW = new Set(['box', 'cylinder', 'cone']);

const SIZES = {
  box: { length: 40, width: 30, height: 20 },
  cylinder: { diameter: 20, height: 30 },
  cone: { diameter: 20, diameter2: 10, height: 15 },
  sphere: { diameter: 10 },
  torus: { diameter: 30, diameter2: 6 },
};
export const SHAPE_DEFAULTS = {
  shape: (kind = 'box') => {
    const k = SHAPE_KINDS.includes(kind) ? kind : 'box';
    return { kind: k, plane: { kind: 'base', name: 'top' }, at: [0, 0], angle: 0, op: 'add', reverse: false, ...(k === 'box' ? { centred: true } : {}), ...SIZES[k] };
  },
};

/** The size fields of a kind, in the order Properties lists them. */
export const SHAPE_FIELDS = {
  box: ['length', 'width', 'height'],
  cylinder: ['diameter', 'height'],
  cone: ['diameter', 'diameter2', 'height'],
  sphere: ['diameter'],
  torus: ['diameter', 'diameter2'],
};
/** The word key (shape.field.*) a size is called by, per kind (a cone's two diameters are base and top; a torus' are major and minor). */
export const shapeFieldKey = (kind, field) => (field === 'diameter' ? { cone: 'base', torus: 'major' }[kind] || 'diameter' : field === 'diameter2' ? { cone: 'top', torus: 'minor' }[kind] : field);

const isKind = (...ks) => (f) => ks.includes(f.kind);
const label = (key) => ({ get label() { return t('shape.field.' + key); } });
// the sizes a parameter or an equation can drive (kind-aware: a field only shows for the kinds that have it)
registerParamField('shape', 'length', { ...label('length'), kind: 'length', min: 1e-6, max: 1e7, when: isKind('box') });
registerParamField('shape', 'width', { ...label('width'), kind: 'length', min: 1e-6, max: 1e7, when: isKind('box') });
registerParamField('shape', 'height', { ...label('height'), kind: 'length', min: 1e-6, max: 1e7, when: isKind('box', 'cylinder', 'cone') });
registerParamField('shape', 'diameter', { ...label('diameter'), kind: 'length', min: 0, max: 1e7, when: isKind('cylinder', 'cone', 'sphere', 'torus') });
registerParamField('shape', 'diameter2', { ...label('diameter2'), kind: 'length', min: 0, max: 1e7, when: isKind('cone', 'torus') });
registerParamField('shape', 'angle', { ...label('angle'), kind: 'angle', min: -3600, max: 3600 });

/** A message key (shape.err.*) when the sizes cannot make the shape, else null. */
export function shapeProblem(f) {
  const pos = (v) => Number.isFinite(v) && v > 0;
  const ok = (v) => Number.isFinite(v) && v >= 0;
  switch (f.kind) {
    case 'box': return pos(f.length) && pos(f.width) && pos(f.height) ? null : 'shape.err.positive';
    case 'cylinder': return pos(f.diameter) && pos(f.height) ? null : 'shape.err.positive';
    case 'cone': if (!(ok(f.diameter) && ok(f.diameter2) && pos(f.height))) return 'shape.err.positive'; return f.diameter > 0 || f.diameter2 > 0 ? null : 'shape.err.cone_flat';
    case 'sphere': return pos(f.diameter) ? null : 'shape.err.positive';
    case 'torus': if (!(pos(f.diameter) && pos(f.diameter2))) return 'shape.err.positive'; return f.diameter2 < f.diameter ? null : 'shape.err.torus_tube';
    default: return 'shape.err.kind';
  }
}

/** The closed-form volume of the true shape (mm³), 64-bit: what the facets approach as the Curves setting rises. */
export function shapeVolume(f) {
  const r = (d) => d / 2;
  switch (f.kind) {
    case 'box': return f.length * f.width * f.height;
    case 'cylinder': return Math.PI * r(f.diameter) ** 2 * f.height;
    case 'cone': { const a = r(f.diameter), b = r(f.diameter2); return Math.PI * f.height / 3 * (a * a + a * b + b * b); }
    case 'sphere': return 4 / 3 * Math.PI * r(f.diameter) ** 3;
    case 'torus': return 2 * Math.PI * Math.PI * r(f.diameter) * r(f.diameter2) ** 2;
    default: return 0;
  }
}

/** Read one shape from a file (untrusted); `c` is part.js's reader context. Throws Error with a plain message. */
export function readShape(f, g, c) {
  const need = (ok, key) => { if (!ok) throw new Error(t(key, { name: g.name })); };   // key: shape.file.bad.* = "{name}: … is bad."
  const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  need(SHAPE_KINDS.includes(f.kind), 'shape.file.bad.kind');
  need(SHAPE_OPS.includes(f.op), 'model.file.bad.the_operation');
  need(Array.isArray(f.at) && f.at.length === 2 && f.at.every((v) => num(v, -1e9, 1e9)), 'shape.file.bad.at');
  need(f.angle === undefined || num(f.angle, -3600, 3600), 'shape.file.bad.angle');
  const plane = (() => { try { return c.readPlane(f.plane, c.ids, c.types); } catch (e) { throw new Error(t('shape.file.bad.plane', { name: g.name, problem: String(e.message).replace(/\.$/, '') })); } })();
  const sizes = {};
  for (const k of SHAPE_FIELDS[f.kind]) {
    need(num(f[k], k === 'diameter' || k === 'diameter2' ? 0 : 1e-6, 1e7), 'shape.file.bad.size');
    sizes[k] = f[k];
  }
  Object.assign(g, { kind: f.kind, plane, at: [...f.at], angle: f.angle ?? 0, op: f.op, reverse: f.reverse === true, ...(f.kind === 'box' ? { centred: f.centred !== false } : {}), ...sizes });
  need(shapeProblem(g) === null, 'shape.file.bad.size');
}

/** Feature ids a shape depends on: the face it stands on. */
export function shapeDeps(f, nameFeatures) {
  if (f.type !== 'shape' || !f.plane) return [];
  const d = new Set();
  if (f.plane.kind === 'face') { d.add(f.plane.feature); if (f.plane.name) nameFeatures(f.plane.name).forEach((x) => d.add(x)); }
  return [...d];
}

export const usesShape = (part) => part.features.some((f) => f.type === 'shape');

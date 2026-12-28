/* SPDX-License-Identifier: Apache-2.0 */
/**
 * params-part.js — PartCraft's adapter for the parametric engine (params.js), DOM-free. It hands the engine every
 * number of a part that an equation may drive, re-solves sketches after a change, and holds the small history
 * helpers (rollback steps) that the panel and the CLI share. It imports no part.js (part.js imports it), so
 * design-features.js or any workspace module may import it to register fields.
 *
 *   Target keys   "<featureId>.<field>"         a feature number from PARAM_FIELDS          f3.depth, f5.count
 *                 "<sketchFeatureId>.<constraintId>"  a sketch dimension (CONSTRAINTS[type].dim)   f1.k7
 *                 "surfmove:<moveId>"           the distance of a kept control point move of a surface (kept-moves.js, MW.1749)
 *   Labels        what the user sees: "Extrude1 depth", "Sketch1 D3 (distance)" (D-numbers count the sketch's
 *                 dimensions in order, from 1).
 *
 *   partAdapter = { targets(part) → Map(key → { label, kind, get, set, min, max, integer, feature, field|constraint }),
 *                   afterApply(part, changedKeys) → { errors } }
 *   afterApply re-solves every sketch whose dimension changed; a sketch that cannot solve gets its previous
 *   dimension values back (its geometry was never moved — solver.js leaves it as it was) and is reported as
 *   { where: 'Sketch1', message }.
 *
 *   registerParamField(type, field, { label, kind, min, max, integer, when }) — add (or replace) a number field of a
 *   feature type. `when(feature)` (optional) says whether the field matters in the feature's current mode (the CLI's
 *   check skips fields that do not, e.g. a hole's depth when it goes through). A field is a target only while the
 *   feature holds a finite number there, so optional fields (null until used) appear when they are set.
 */
import { CONSTRAINTS } from './sketch.js';
import { KEYS as PLACE_KEYS, PARAM_FIELD, LIMIT, zeroPlace } from './sketch-place.js';   // 0.16 MW.1584
import { tw } from './sketch-place-words.js';
import { solveSketch } from './solver.js';
import { solveSketch3d } from './sketch3d.js';   // MW.1697
import { readParams, hasParams, emptyParams, applyParams, evaluateVars, describeLinks, linkFor, sharedOnly } from './params.js';
import { whenOff } from './build-when.js';   // 0.14 MW.227
import { typeOver, applyScrew } from './screw-sizes.js';   // 0.14 MW.159
import { isScriptStep, declaredOf } from './script-feature.js';   // 0.14 MW.434: a script step's number values take =expressions
import { syncSketchPictures } from './picture-params.js';   // 0.15 MW.690
import { FAMILIES } from './sketch-text.js';   // 0.16 MW.1149
import { fontIfLoaded, bakeLetters, fitStyle } from './text-font.js';
import { t as tr } from './i18n.js';

const POS = 1e-6;   // the smallest size readPart accepts for a depth / diameter / radius
const MAXL = 1e6;

// a field's label, read when shown (never at import: workers and Node load this before the language catalog)
const lbl = (key, spec) => Object.defineProperty(spec, 'label', { get: () => tr(key), enumerable: true, configurable: true });

/** type → field → { label, kind: 'length'|'angle'|'count'|'number', min?, max?, integer?, when? } */
export const PARAM_FIELDS = {
  extrude: {
    depth: lbl('model.params_part.field.depth', { kind: 'length', min: POS, max: MAXL, when: (f) => f.end === 'blind' || f.end === 'mid' || f.end === undefined }),
  },
  revolve: { angle: lbl('model.params_part.field.angle', { kind: 'angle', min: 0.001, max: 360 }) },
  hole: {
    d: lbl('model.params_part.field.diameter', { kind: 'length', min: POS, max: MAXL }),
    depth: lbl('model.params_part.field.depth', { kind: 'length', min: POS, max: MAXL, when: (f) => !f.through }),
    cboreD: lbl('model.params_part.field.counterbore_diameter', { kind: 'length', min: POS, max: MAXL, when: (f) => f.kind === 'cbore' }),
    cboreDepth: lbl('model.params_part.field.counterbore_depth', { kind: 'length', min: POS, max: MAXL, when: (f) => f.kind === 'cbore' }),
  },
  lpattern: {
    count: lbl('model.params_part.field.count', { kind: 'count', min: 1, max: 1000, integer: true }),
    spacing: lbl('model.params_part.field.spacing', { kind: 'length', min: -MAXL, max: MAXL }),
    count2: lbl('app.pattern.count2', { kind: 'count', min: 1, max: 1000, integer: true, when: (f) => f.count2 > 1 }),   // 0.13 ORS4.28
    spacing2: lbl('app.pattern.spacing2_mm', { kind: 'length', min: -MAXL, max: MAXL, when: (f) => f.count2 > 1 }),
    // 0.14 MW.171 (pattern-extent.js): targets only while the feature holds a number there
    countBack: lbl('pattern.field.count_back', { kind: 'count', min: 0, max: 999, integer: true, when: (f) => !!f.both }),
    length: lbl('pattern.field.length', { kind: 'length', min: POS, max: MAXL, when: (f) => f.extent === 'length' }),
    gap: lbl('pattern.field.gap', { kind: 'length', min: 0, max: MAXL, when: (f) => f.extent === 'face' || f.extent === 'point' }),
    countBack2: lbl('pattern.field.count_back2', { kind: 'count', min: 0, max: 999, integer: true, when: (f) => f.count2 > 1 && !!f.both2 }),
    length2: lbl('pattern.field.length2', { kind: 'length', min: POS, max: MAXL, when: (f) => f.count2 > 1 && f.extent2 === 'length' }),
    gap2: lbl('pattern.field.gap2', { kind: 'length', min: 0, max: MAXL, when: (f) => f.count2 > 1 && (f.extent2 === 'face' || f.extent2 === 'point') }),
    layers: lbl('pattern.field.layers', { kind: 'count', min: 1, max: 1000, integer: true, when: (f) => f.layers !== undefined }),   // 0.16 MW.1020
    layerSpacing: lbl('pattern.field.layer_spacing', { kind: 'length', min: -MAXL, max: MAXL, when: (f) => f.layers !== undefined }),
  },
  cpattern: {
    rings: lbl('pattern.field.rings', { kind: 'count', min: 1, max: 20, integer: true, when: (f) => f.rings !== undefined }),   // 0.16 MW.1107
    ringSpacing: lbl('pattern.field.ring_spacing', { kind: 'length', min: POS, max: MAXL, when: (f) => f.rings !== undefined }),
    count: lbl('model.params_part.field.count', { kind: 'count', min: 1, max: 1000, integer: true }),
    angle: lbl('model.params_part.field.angle', { kind: 'angle', min: 0.001, max: 360 }),
    layers: lbl('pattern.field.layers', { kind: 'count', min: 1, max: 1000, integer: true, when: (f) => f.layers !== undefined }),   // 0.16 MW.1020
    layerSpacing: lbl('pattern.field.layer_spacing', { kind: 'length', min: -MAXL, max: MAXL, when: (f) => f.layers !== undefined }),
  },
  fillet: { r: lbl('model.params_part.field.radius', { kind: 'length', min: POS, max: 1e5 }) },
  chamfer: { d: lbl('model.params_part.field.distance', { kind: 'length', min: POS, max: 1e5 }) },
  shell: { t: lbl('model.params_part.field.wall_thickness', { kind: 'length', min: POS, max: 1e5 }) },
};

// Fields of the 2026-10-11 design features (design-features.js) whose limits are known from their readers.
// They are targets only while the feature holds a number there (chamfer d2 only in two-distance mode, …).
const DESIGN_FIELDS = [
  ['extrude', 'depth2', lbl('model.params_part.field.second_depth', { kind: 'length', min: POS, max: MAXL, when: (f) => !!f.two })],
  ['extrude', 'taper', lbl('model.params_part.field.taper_angle', { kind: 'angle', min: -89, max: 89 })],
  ['extrude', 'taper2', lbl('model.params_part.field.taper2_angle', { kind: 'angle', min: -89, max: 89, when: (f) => !!f.two })],   // 0.14 MW.341
  ['extrude', 'twist', lbl('model.params_part.field.twist_angle', { kind: 'angle', min: -3600, max: 3600 })],   // 0.14 MW.226
  ['extrude', 'offset', lbl('model.params_part.field.offset', { kind: 'length', min: -MAXL, max: MAXL, when: (f) => f.end === 'offset' })],
  ['import', 'layerCu', lbl('kicad.field.copper', { kind: 'length', min: 0.001, max: 10, when: (f) => !!f.layer })],   // MW.1345: a board's layer thicknesses
  ['import', 'layerMask', lbl('kicad.field.mask', { kind: 'length', min: 0.001, max: 10, when: (f) => !!f.layer && f.layer.startsWith('mask') })],
  ['import', 'layerBoard', lbl('kicad.field.board', { kind: 'length', min: 0.01, max: 100, when: (f) => !!f.layer })],
  ['extrude', 'startOffset', lbl('model.params_part.field.start_offset', { kind: 'length', min: -MAXL, max: MAXL, when: (f) => f.start === 'offset' })],   // 0.13 MW.6
  ['hole', 'startOffset', lbl('model.params_part.field.start_offset', { kind: 'length', min: -MAXL, max: MAXL, when: (f) => f.start === 'offset' })],   // MW.1754
  ['revolve', 'startOffset', lbl('model.params_part.field.start_offset', { kind: 'length', min: -MAXL, max: MAXL, when: (f) => f.start === 'offset' })],
  ['hole', 'taper', lbl('model.params_part.field.taper_angle', { kind: 'angle', min: -45, max: 45, when: (f) => (f.kind === 'simple' || f.kind === 'tapped') && !!f.taper })],   // 0.14 MW.340
  ['hole', 'csinkD', lbl('model.params_part.field.countersink_diameter', { kind: 'length', min: POS, max: MAXL, when: (f) => f.kind === 'csink' })],
  ['hole', 'farD', lbl('model.params_part.field.far_diameter', { kind: 'length', min: POS, max: MAXL, when: (f) => f.far === 'cbore' || f.far === 'csink' })],   // 0.14 MW.189
  ['hole', 'farDepth', lbl('model.params_part.field.far_depth', { kind: 'length', min: POS, max: MAXL, when: (f) => f.far === 'cbore' })],
  ['hole', 'roofTip', lbl('holeshape.tip', { kind: 'angle', min: 60, max: 120, when: (f) => !!f.printShape })],   // 0.15 MW.649
  ['hole', 'roundUpTo', lbl('holeshape.upto', { kind: 'length', min: POS, max: MAXL, when: (f) => f.printShape === 'auto' })],
  ['hole', 'threadDepth', lbl('model.params_part.field.thread_depth', { kind: 'length', min: POS, max: MAXL, when: (f) => f.kind === 'tapped' })],
  // 0.14 MW.159: the nut pocket's numbers
  ['hole', 'nutAF', lbl('model.params_part.field.nut_width', { kind: 'length', min: POS, max: MAXL, when: (f) => f.kind === 'nut' })],
  ['hole', 'nutDepth', lbl('model.params_part.field.nut_depth', { kind: 'length', min: POS, max: MAXL, when: (f) => f.kind === 'nut' })],
  ['hole', 'gap', lbl('model.params_part.field.nut_gap', { kind: 'length', min: 0, max: 5, when: (f) => f.kind === 'nut' })],
  ['hole', 'turn', lbl('model.params_part.field.nut_turn', { kind: 'angle', min: -360, max: 360, when: (f) => f.kind === 'nut' })],
  ['hole', 'nutSink', lbl('model.params_part.field.nut_sink', { kind: 'length', min: 0, max: MAXL, when: (f) => f.kind === 'nut' && f.nutSink > 0 })],   // 0.15 MW.741
  ['hole', 'cornerU', lbl('model.params_part.field.corner_u', { kind: 'length', min: POS, max: MAXL, when: (f) => f.corners === true })],
  ['hole', 'cornerV', lbl('model.params_part.field.corner_v', { kind: 'length', min: POS, max: MAXL, when: (f) => f.corners === true })],
  ['chamfer', 'd2', lbl('model.params_part.field.second_distance', { kind: 'length', min: POS, max: 1e5, when: (f) => f.mode === 'two' || (f.mode === 'corner' && !!f.three) })],
  ['chamfer', 'd3', lbl('model.params_part.field.third_distance', { kind: 'length', min: POS, max: 1e5, when: (f) => f.mode === 'corner' && !!f.three })],   // MW.769
  ['chamfer', 'angle', lbl('model.params_part.field.angle', { kind: 'angle', min: 0.001, max: 89.999, when: (f) => f.mode === 'angle' })],
  ['fillet', 'd2', lbl('model.params_part.field.second_distance', { kind: 'length', min: POS, max: 1e5, when: (f) => f.d2 !== undefined })],   // MW.1660
  ['fillet', 'r2', lbl('model.params_part.field.end_radius', { kind: 'length', min: POS, max: 1e5 })],
  ['fillet', 'w', lbl('model.params_part.field.width', { kind: 'length', min: POS, max: 1e5, when: (f) => f.by === 'width' })],   // 0.14 MW.136
  ['fillet', 'rho', lbl('model.params_part.field.rho', { kind: 'number', min: 0.05, max: 0.95, when: (f) => f.section === 'conic' })],   // MW.1395
  ['fillet', 'weight', lbl('model.params_part.field.weight', { kind: 'number', min: 0.2, max: 3, when: (f) => f.section === 'tangent' })],   // MW.1525
  ['plane', 'd', lbl('model.params_part.field.distance', { kind: 'length', min: -1e9, max: 1e9, when: (f) => f.mode === 'offset' })],
  ['plane', 'angle', lbl('model.params_part.field.angle', { kind: 'angle', min: -360, max: 360, when: (f) => f.mode === 'angle' })],
  ['draft', 'angle', lbl('model.params_part.field.angle', { kind: 'angle', min: -89, max: 89 })],
  ['draft', 'angle2', lbl('draftedge.angle2.label', { kind: 'angle', min: -89, max: 89, when: (f) => !!f.all || f.kind === 'parting' || f.kind === 'move' })],   // MW.1773
  ['defeature', 'limit', lbl('defeature.ui.limit', { kind: 'length', min: POS, max: 1e5, when: (f) => !!f.find })],   // 0.13 MW.14
  ['cornerrelief', 'dia', lbl('corner.ui.dia', { kind: 'length', min: POS, max: 1000 })],   // 0.13 MW.19
  ['cornerrelief', 'clearance', lbl('corner.ui.clearance', { kind: 'length', min: 0, max: 500 })],
  ['pipe', 'd', lbl('model.params_part.field.diameter', { kind: 'length', min: POS, max: MAXL })],   // 0.14 MW.243
  ['pipe', 'wall', lbl('model.params_part.field.wall_thickness', { kind: 'length', min: 0, max: MAXL })],
  ['pipe', 'bend', lbl('model.params_part.field.bend_radius', { kind: 'length', min: 0, max: MAXL })],
  ['sweep', 'scale', lbl('model.params_part.field.end_scale', { kind: 'number', min: 1e-3, max: 1e3 })],
  ['sweep', 'twist', lbl('model.params_part.field.twist_angle', { kind: 'angle', min: -3600, max: 3600 })],
  ['sweep', 'taper', lbl('sweeptaper.label', { kind: 'angle', min: -89, max: 89 })],   // 0.16 MW.1263
];

const FIELD_RE = /^[A-Za-z][A-Za-z0-9]{0,30}$/;
const KINDS = ['length', 'angle', 'count', 'number'];

/**
 * Add or replace a number field an equation may drive. Call it at module load from any module that part.js does not
 * import itself through params-part.js (design-features.js, a workspace file, partcraft.js all qualify).
 */
export function registerParamField(type, field, spec = {}) {
  if (typeof type !== 'string' || !/^[a-z][a-z0-9-]{0,30}$/.test(type)) throw new Error('registerParamField: bad feature type.');   // i18n-ignore: developer error (a module registering a field)
  if (typeof field !== 'string' || !FIELD_RE.test(field) || /^k\d+$/.test(field)) throw new Error('registerParamField: bad field name (letters and digits; never k<number>, which names sketch dimensions).');   // i18n-ignore: developer error
  const kind = spec.kind ?? 'length';
  if (!KINDS.includes(kind)) throw new Error('registerParamField: kind is length, angle, count or number.');   // i18n-ignore: developer error
  // a label given as a getter (a translated text) stays one, so it is read in the language of the moment it is shown
  const d = Object.getOwnPropertyDescriptor(spec, 'label');
  const s = d && d.get ? Object.defineProperty({}, 'label', { get: () => String(d.get.call(spec) ?? field).slice(0, 60), enumerable: true, configurable: true }) : { label: String(spec.label ?? field).slice(0, 60) };
  s.kind = kind;
  for (const k of ['min', 'max']) if (spec[k] !== undefined) { if (!Number.isFinite(spec[k])) throw new Error(`registerParamField: ${k} must be a number.`); s[k] = spec[k]; }   // i18n-ignore: developer error
  if (spec.integer || kind === 'count') s.integer = true;
  if (typeof spec.when === 'function') s.when = spec.when;
  if (typeof spec.limits === 'function') s.limits = spec.limits;   // limits that depend on the feature: → { min, max, exact } or null
  if (typeof spec.def === 'function') s.def = spec.def;            // the number a field in use has while the feature holds none
  (PARAM_FIELDS[type] ||= {})[field] = s;
  return s;
}
for (const [t, f, s] of DESIGN_FIELDS) registerParamField(t, f, s);

/** Does this field matter in the feature's current mode (for check)? */
export const fieldInUse = (f, field) => { const s = PARAM_FIELDS[f.type]?.[field]; return !!s && (!s.when || !!s.when(f)); };

const DIM_LABEL = (type) => (CONSTRAINTS[type]?.label || type).toLowerCase();
const dims3dOf = (sk) => sk.constraints.filter((c) => c.value !== undefined);
const dimsOf = (sk) => sk.constraints.filter((c) => CONSTRAINTS[c.type]?.dim && !c.driven);   // ORS4.20: a reference dimension drives nothing, so no equation drives it

// first value each key had before an applyParams run, so afterApply can put a failed sketch back
const journal = new WeakMap();
const remember = (doc, key, old) => { let j = journal.get(doc); if (!j) journal.set(doc, (j = new Map())); if (!j.has(key)) j.set(key, old); };

// ---------------------------------------------------------------- kept control point moves of the Surfaces set (0.16 MW.1749)
// The distance of a move kept on a surface (part.studies.nurbs) is a target "surfmove:<move id>". The targets and the replay are in
// kept-moves.js, which registers them here when the Surfaces adapter loads it, so this module needs no surface library.
export const MOVE_KEY = 'surfmove:';
export const isMoveKey = (k) => typeof k === 'string' && k.startsWith(MOVE_KEY);
export const hasMoveLinks = (part) => !!part?.params?.links?.some((l) => isMoveKey(l.target));
let surfaceMoves = null;
/** { targets(part, out, remember), apply(part, changedKeys, old) → errors, stale(part, study) → [surface names] } */
export function registerSurfaceMoves(m) { surfaceMoves = m; }
export const staleMoveSurfaces = (part, study) => surfaceMoves?.stale(part, study) || [];
/** A part script carries the equation of a kept move beside its move, in the study line. `links`: Map target → expression. */
export function withEquations(study, links) {
  const has = (m) => links.has(MOVE_KEY + m.id);
  if (!study?.items?.some((i) => i.moves?.list.some(has))) return study;
  const move = (m) => (has(m) ? { ...m, formula: links.get(MOVE_KEY + m.id) } : m);
  return { ...study, items: study.items.map((i) => (i.moves ? { ...i, moves: { ...i.moves, list: i.moves.list.map(move) } } : i)) };
}
/** …and back: the `formula` beside a move of a script's study becomes an equation in `links`. */
export function liftEquations(study, links) {
  for (const i of Array.isArray(study?.items) ? study.items : []) {
    for (const m of Array.isArray(i?.moves?.list) ? i.moves.list : []) {
      if (m?.formula == null) continue;
      links.push({ target: MOVE_KEY + m.id, expr: String(m.formula) });
      delete m.formula;
    }
  }
}

/** Every drivable number of the part (see the header). */
function targets(part) {
  const out = new Map();
  const idle = whenOff(part);   // 0.14 MW.227: a number of a feature whose condition is false is not complained about (a count of 0)
  for (const f of part.features || []) {
    if (f.linked) continue;   // 0.16: a linked sketch's or plane's numbers are the other file's
    const fields = PARAM_FIELDS[f.type];
    if (fields) {
      for (const [field, s] of Object.entries(fields)) {
        const now = () => f[field] ?? (s.def && s.when?.(f) ? s.def(f) : undefined);
        if (typeof now() !== 'number' || !Number.isFinite(now())) continue;
        const key = f.id + '.' + field, lim = s.limits?.(f);
        out.set(key, {
          label: `${f.name} ${s.label}`, kind: s.kind, min: lim?.min ?? s.min, max: lim?.max ?? s.max, integer: !!s.integer, exact: !!lim?.exact, feature: f.id, field, idle: idle.has(f.id),
          get: now, set: (v) => {
            remember(part, key, f[field]); f[field] = v;
            if (f.type === 'hole' && f.screw) { typeOver(f, field); if (field === 'gap') applyScrew(f); }   // 0.14 MW.159: an equation's number is not the table's to replace
          },
        });
      }
    }
    if (f.type === 'member' && f.plates) {   // 0.14 MW.305: the numbers of a member's end plates
      const q = f.plates, nums = [['plateT', () => q.t, (v) => { q.t = v; }]];
      if (typeof q.over === 'number') nums.push(['plateOver', () => q.over, (v) => { q.over = v; }]); else nums.push(['plateW', () => q.over.w, (v) => { q.over.w = v; }], ['plateH', () => q.over.h, (v) => { q.over.h = v; }]);
      if (q.holes) nums.push(['holeD', () => q.holes.d, (v) => { q.holes.d = v; }], ['holeEdge', () => q.holes.edge, (v) => { q.holes.edge = v; }]);
      for (const [field, get, set] of nums) {
        const s = PARAM_FIELDS.member?.[field];
        if (!s) continue;
        const key = f.id + '.' + field;
        out.set(key, { label: `${f.name} ${s.label}`, kind: s.kind, min: s.min, max: s.max, integer: false, feature: f.id, field, idle: false, get, set: (v) => { remember(part, key, get()); set(v); } });
      }
    }
    if (f.type === 'moveface' && f.dir?.v) {   // 0.16 MW.1672: the three lengths of a By X, Y, Z move
      ['vx', 'vy', 'vz'].forEach((field, k) => {
        const s = PARAM_FIELDS.moveface?.[field];
        if (!s) return;
        const key = f.id + '.' + field;
        out.set(key, { label: `${f.name} ${s.label}`, kind: s.kind, min: s.min, max: s.max, integer: false, feature: f.id, field, idle: false, get: () => f.dir.v[k], set: (v) => { remember(part, key, f.dir.v[k]); f.dir = { v: f.dir.v.map((x, i) => (i === k ? v : x)) }; } });
      });
    }
    if (f.type === 'sheetbend' && f.bump) {   // 0.16: the numbers of a bend made as a row of small bends
      for (const [field, k] of [['bumpRadius', 'radius'], ['bumpCount', 'count'], ['bumpStep', 'step']]) {
        const s = PARAM_FIELDS.sheetbend?.[field];
        if (!s || f.bump[k] === undefined) continue;
        const key = f.id + '.' + field;
        out.set(key, { label: `${f.name} ${s.label}`, kind: s.kind, min: s.min, max: s.max, integer: !!s.integer, feature: f.id, field, idle: false, get: () => f.bump[k], set: (v) => { remember(part, key, f.bump[k]); f.bump[k] = v; } });
      }
    }
    if (f.type === 'member' && f.jointPlates) {   // MW.1743: the numbers of a member's joint plates
      const q = f.jointPlates;
      for (const [field, own] of [['jointT', 't'], ['jointReach', 'reach'], ['jointMargin', 'margin'], ['jointRadius', 'radius']]) {
        const s = PARAM_FIELDS.member?.[field];
        if (!s) continue;
        const key = f.id + '.' + field;
        out.set(key, { label: `${f.name} ${s.label}`, kind: s.kind, min: s.min, max: s.max, integer: false, feature: f.id, field, idle: false, get: () => q[own], set: (v) => { remember(part, key, q[own]); q[own] = v; } });
      }
    }
    if (isScriptStep(f)) {   // 0.14 MW.434: the numbers a script step declares
      for (const d of declaredOf(f)) {
        if (d.type !== 'number' && d.type !== 'integer') continue;
        const key = f.id + '.' + d.key;
        out.set(key, {
          label: `${f.name} ${d.key}`, kind: d.type === 'integer' ? 'count' : 'number', min: d.min, max: d.max, integer: d.type === 'integer', feature: f.id, field: d.key, idle: false,
          get: () => f.inputs[d.key], set: (v) => { remember(part, key, f.inputs[d.key]); f.inputs[d.key] = v; },
        });
      }
    }
    if (f.type === 'sketch' && f.place) {   // 0.16 MW.1584: the placement of a moved sketch takes equations like any step number
      for (const k of PLACE_KEYS) {
        const key = f.id + '.' + PARAM_FIELD[k];
        out.set(key, { label: `${f.name} ${tw('mw1584.prop_' + k)}`, kind: k === 'turn' ? 'angle' : 'length', min: -LIMIT[k], max: LIMIT[k], integer: false, feature: f.id, field: PARAM_FIELD[k], idle: false, get: () => f.place?.[k] ?? 0, set: (v) => { remember(part, key, f.place?.[k] ?? 0); f.place = { ...(f.place || zeroPlace()), [k]: v }; } });
      }
    }
    if (f.type === 'sketch3d' && f.sketch3d) {   // MW.1697: the dimensions of a 3D sketch take equations too
      dims3dOf(f.sketch3d).forEach((c, i) => {
        const key = f.id + '.' + c.id;
        const ang = c.type === 'angle';
        out.set(key, {
          label: `${f.name} D${i + 1} (${DIM_LABEL(c.type)})`, kind: ang ? 'angle' : 'length', min: ang || c.type === 'distance' ? 0 : c.type === 'diameter' ? 2 * POS : POS, max: ang ? 180 : MAXL, integer: false, feature: f.id, constraint: c.id, dim: `D${i + 1}`,
          get: () => c.value, set: (v) => { remember(part, key, c.value); c.value = v; },
        });
      });
    }
    if (f.type === 'sketch' && f.sketch) {
      dimsOf(f.sketch).forEach((c, i) => {
        const key = f.id + '.' + c.id;
        const ang = c.type === 'angle';
        const min = ang ? 0 : c.type === 'radius' || c.type === 'diameter' || c.type === 'arclength' || c.side ? POS : 0;
        out.set(key, {
          label: `${f.name} D${i + 1} (${DIM_LABEL(c.type)})`, kind: ang ? 'angle' : 'length', min, max: ang ? 180 : MAXL, integer: false, feature: f.id, constraint: c.id, dim: `D${i + 1}`,
          get: () => c.value, set: (v) => { remember(part, key, c.value); c.value = v; },
        });
      });
    }
  }
  surfaceMoves?.targets(part, out, remember);   // 0.16 MW.1749
  return out;
}

// ---------------------------------------------------------------- words into sketch text (0.16 MW.1149)

/**
 * The letters of a text record made again after its words or font changed. Returns null when done (or the font is not loaded yet: the
 * outlines are then left empty, "stale", and the caller makes them with script-text.js bakeStale before it rebuilds), or a plain message.
 * Tests and workers may put their own baker here (setTextBaker).
 */
let baker = (rec) => {
  const font = fontIfLoaded(rec.font, !!rec.bold, !!rec.italic, rec.family || '', rec.file || '');
  if (!font) { rec.loops = []; return null; }
  return bakeLetters(rec, font) ? null : tr('model.sketch.text.no_letters');
};
export function setTextBaker(fn) { baker = typeof fn === 'function' ? fn : baker; }

/** Set the words or the font of a record and bake; on a failure the record is as it was. → null | message. */
function setRecord(rec, field, value) {
  const before = { text: rec.text, font: rec.font, bold: rec.bold, italic: rec.italic, family: rec.family, file: rec.file, fileName: rec.fileName, loops: rec.loops };
  const put = (o) => { for (const k of ['text', 'font', 'bold', 'italic', 'family', 'file', 'fileName', 'loops']) { if (o[k] === undefined) delete rec[k]; else rec[k] = o[k]; } };
  if (field === 'text') rec.text = value;
  else {
    rec.font = FAMILIES.find((f) => f.toLowerCase() === String(value).toLowerCase()) || value;
    const st = fitStyle(rec.font, !!rec.bold, !!rec.italic);
    if (st.bold) rec.bold = true; else delete rec.bold;
    if (st.italic) rec.italic = true; else delete rec.italic;
    delete rec.family; delete rec.file; delete rec.fileName;   // a font the person picked from the computer gives way to the choice (the panel asks first)
  }
  let why = null;
  try { why = baker(rec); } catch (e) { why = e.message || String(e); }
  if (why) put(before);
  return why;
}

/** The sketch texts a word or a choice may drive: key "f1.t3.text" (the words) and "f1.t3.font" (the font; only a choice of fonts of the app fits). */
function textTargets(part) {
  const out = new Map();
  for (const f of part.features || []) {
    if (f.type !== 'sketch' || !f.sketch?.texts || f.linked) continue;
    for (const rec of f.sketch.texts) {
      out.set(`${f.id}.${rec.id}.text`, { label: tr('param.text_target_words', { feature: f.name, id: rec.id }), kind: 'text', feature: f.id, record: rec.id, rec, get: () => rec.text, set: (v) => setRecord(rec, 'text', v) });
      out.set(`${f.id}.${rec.id}.font`, { label: tr('param.text_target_font', { feature: f.name, id: rec.id }), kind: 'font', allowed: FAMILIES, feature: f.id, record: rec.id, rec, get: () => rec.font, set: (v) => setRecord(rec, 'font', v), same: (v) => rec.font.toLowerCase() === String(v).toLowerCase() });
    }
  }
  return out;
}

/** Re-solve the sketches whose dimensions changed; put back the dimensions of one that cannot solve. */
function afterApply(part, changed) {
  const errors = [];
  const j = journal.get(part) || new Map();
  journal.delete(part);
  const bySketch = new Map(), bySpace = new Map();
  for (const key of changed) {
    const [fid, sub] = splitKey(key);
    const f = part.features.find((g) => g.id === fid);
    const map = f?.type === 'sketch' ? bySketch : f?.type === 'sketch3d' ? bySpace : null;   // MW.1697
    if (!map) continue;
    if (!map.has(f)) map.set(f, []);
    map.get(f).push(sub);
  }
  for (const [f, cids] of bySpace) {
    if (solveSketch3d(f.sketch3d).ok) continue;
    const names = [];
    for (const cid of cids) {
      const c = f.sketch3d.constraints.find((k) => k.id === cid);
      const old = j.get(f.id + '.' + cid);
      if (c && old !== undefined) { names.push(`${f.name} D${dims3dOf(f.sketch3d).indexOf(c) + 1} = ${+c.value.toPrecision(12)}`); c.value = old; }
    }
    solveSketch3d(f.sketch3d);
    errors.push({ where: f.name, message: tr('model.params_part.cannot_solve', { name: f.name, values: names.join(', '), n: names.length }) });
  }
  for (const [f, cids] of bySketch) {
    const r = solveSketch(f.sketch);
    if (r.ok) continue;
    const names = [];
    for (const cid of cids) {
      const c = f.sketch.constraints.find((k) => k.id === cid);
      const old = j.get(f.id + '.' + cid);
      if (c && old !== undefined) { names.push(`${dimLabel(f, c)} = ${+c.value.toPrecision(12)}`); c.value = old; }
    }
    solveSketch(f.sketch);
    errors.push({ where: f.name, message: tr('model.params_part.cannot_solve', { name: f.name, values: names.join(', '), n: names.length }) });
  }
  if (surfaceMoves) errors.push(...surfaceMoves.apply(part, changed, j));   // 0.16 MW.1749: surfaces shaped again from their kept moves
  return { errors };
}

function dimLabel(f, c) {
  const i = dimsOf(f.sketch).indexOf(c);
  return `${f.name} D${i + 1}`;
}

export const partAdapter = { targets, textTargets, afterApply, sync: (part) => applyPartParams(part) };   // sync: a part with picture parameters and no table (0.15 MW.690)

/** "f3.depth" → ["f3", "depth"]. */
export function splitKey(key) {
  const i = String(key).indexOf('.');
  return i < 0 ? [String(key), ''] : [key.slice(0, i), key.slice(i + 1)];
}

/** The keys a file's params may target (part.js readPart: after the features are read). */
export const paramTargetKeys = (part) => new Set(targets(part).keys());
export const paramTextKeys = (part) => new Set(textTargets(part).keys());   // 0.16 MW.1149

/** Validate a file's params against the part just read → clean params (or throws). Absent/empty → null. */
export function readPartParams(raw, part) {
  const targetKeys = paramTargetKeys(part);
  // 0.16 MW.1749: a kept move can be gone (the surfaces were changed elsewhere): its equation is left out and the part opens
  const links = surfaceMoves && Array.isArray(raw?.links) ? raw.links.filter((l) => !isMoveKey(l?.target) || targetKeys.has(l.target)) : null;
  const p = readParams(links ? { ...raw, links } : raw, { targetKeys, textKeys: paramTextKeys(part) });
  return hasParams(p) ? p : null;
}

/** part.params, created when missing (for editing). Call tidyParams afterwards so an empty table leaves the file. */
export function paramsOf(part) { if (!part.params) part.params = emptyParams(); return part.params; }
export function tidyParams(part) { if (part.params && !hasParams(part.params)) delete part.params; }

/** Forward: resolve every variable and equation into the part. → applyParams' result. */
export function applyPartParams(part, opts = {}) {
  if (!opts.overrides) syncSketchPictures(part);   // 0.15 MW.690: curves from a picture parameter follow its choice (before the equations solve the sketches)
  if (!hasParams(part.params)) return { ok: true, values: new Map(), errors: [], changed: [] };
  const r = applyParams(part, part.params, partAdapter, opts);
  if (!opts.overrides) syncSketchPictures(part);   // again: a Follows formula reads the values just worked out
  return r;
}

/** Is this target driven by an equation? → the link or null. */
export const linkOf = (part, key) => (part.params ? linkFor(part.params, key) : null);

/**
 * A target named the way people type it → its key, or null. Accepts the key itself ("f3.depth", "f1.k7"), a feature
 * name + field ("Extrude1.depth", "Extrude1 depth", "Hole1.diameter") and a sketch name + D-number ("Sketch1.D3").
 */
export function resolveTarget(part, text) {
  const s = String(text ?? '').trim();
  const all = targets(part);
  if (all.has(s)) return s;
  const kept = [...all].filter(([, t]) => t.surface && t.label === s);   // MW.1749: a kept move, named as targetName names it
  if (kept.length) return kept.length === 1 ? kept[0][0] : null;
  const m = /^(.+?)[ .]([A-Za-z][A-Za-z0-9 ]*)$/.exec(s);
  if (!m) return null;
  const [, fname, field] = m;
  const fs = (part.features || []).filter((f) => f.name === fname || f.id === fname);
  if (fs.length !== 1) return null;
  const f = fs[0];
  for (const [key, t] of all) {
    if (t.feature !== f.id) continue;
    if (t.field && (t.field === field || PARAM_FIELDS[f.type][t.field].label.toLowerCase() === field.toLowerCase())) return key;
    if (t.dim && t.dim.toLowerCase() === field.toLowerCase()) return key;
  }
  return null;
}

/** A human name for a key ("Extrude1.depth" style, usable with resolveTarget). */
export function targetName(part, key, all = targets(part), byId = null) {
  const t = all.get(key);
  if (!t) return key;
  const f = byId ? byId.get(t.feature) : part.features.find((g) => g.id === t.feature);
  return f ? `${f.name}.${t.field || t.dim}` : t.label;   // MW.1749: a kept move belongs to no feature
}

/** Links whose targets are gone (after deleting features) are dropped → their labels (from before). */
export function pruneDeleted(partBefore, partAfter) {
  if (!partAfter.params) return [];
  const keep = targets(partAfter);
  const labels = targets(partBefore);
  const gone = partAfter.params.links.filter((l) => !keep.has(l.target));
  partAfter.params.links = partAfter.params.links.filter((l) => keep.has(l.target));
  const tAfter = textTargets(partAfter), tBefore = textTargets(partBefore);   // 0.16 MW.1149
  const tGone = (partAfter.params.wlinks || []).filter((l) => !tAfter.has(l.target));
  if (tGone.length) { partAfter.params.wlinks = partAfter.params.wlinks.filter((l) => tAfter.has(l.target)); if (!partAfter.params.wlinks.length) delete partAfter.params.wlinks; }
  tidyParams(partAfter);
  return [...gone.map((l) => labels.get(l.target)?.label || l.target), ...tGone.map((l) => tBefore.get(l.target)?.label || l.target)];
}

/** Variables, their values/errors and every equation, for panels and the CLI. */
export function paramsReport(part) {
  const p = part.params || emptyParams();
  const ev = evaluateVars(p);
  const row = (v) => ({ ...(v.kind ? { kind: v.kind, text: v.text, ...(v.choices ? { choices: [...v.choices] } : {}) } : {}), name: v.name, expr: v.expr, note: v.note || '', from: v.from || null, value: ev.values.has(v.name) ? ev.values.get(v.name) : null, error: ev.errors.get(v.name) || null });
  const vars = p.vars.map((v) => ({ ...row(v), fav: !!v.fav, group: v.group || '', measure: v.measure || null }));   // group: 0.15 MW.673
  const shared = sharedOnly(p).map(row);   // 0.14 MW.227
  const all = targets(part), byId = new Map(part.features.map((f) => [f.id, f]));   // once, not once per equation (0.7 D7.51: 558 equations took 370 ms)
  const links = describeLinks(part, p, partAdapter, all).map((l) => ({ ...l, name: targetName(part, l.target, all, byId) }));
  const tt = textTargets(part);
  const wlinks = (p.wlinks || []).map((l) => ({ target: l.target, name: l.name, label: tt.get(l.target)?.label || l.target }));   // 0.16 MW.1149
  return { vars, links, shared, wlinks };
}

// ---------------------------------------------------------------- rollback (both ways)

/** How many features are built (part.js builtCount, repeated here so this module needs no part.js). */
const built = (part) => (part.rollback === null || part.rollback === undefined ? part.features.length : Math.min(part.rollback, part.features.length));

/** Move the rollback bar `delta` features (negative = back). → { ok, from, to, message }. */
export function stepRollback(part, delta) {
  const from = built(part), n = part.features.length;
  const to = Math.max(0, Math.min(n, from + delta));
  if (to === from) return { ok: false, from, to, message: delta < 0 ? (n ? tr('model.params_part.rollback.at_top') : tr('model.params_part.rollback.none')) : tr('model.params_part.rollback.at_end') };
  part.rollback = to >= n ? null : to;
  return { ok: true, from, to, message: rollbackWords(part) };
}
/** Put the bar just above feature `id` (so it and everything after are not built), or at the end with null. */
export function rollTo(part, id) {
  if (id === null) { const from = built(part); part.rollback = null; return { ok: true, from, to: part.features.length, message: rollbackWords(part) }; }
  const i = part.features.findIndex((f) => f.id === id);
  if (i < 0) return { ok: false, message: tr('model.params_part.no_such_feature') };
  const from = built(part);
  part.rollback = i;
  return { ok: true, from, to: i, message: rollbackWords(part) };
}
export function rollbackWords(part) {
  const b = built(part), n = part.features.length;
  if (b >= n) return tr('model.params_part.rollback.all', { n });
  if (b === 0) return tr('model.params_part.rollback.nothing', { name: part.features[0].name });
  return tr('model.params_part.rollback.after', { name: part.features[b - 1].name, b, n });
}

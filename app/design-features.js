/* SPDX-License-Identifier: Apache-2.0 */
/**
 * design-features.js — the data side of the Design workspace's modeling features added 2026-10-11 (DOM-free):
 * reference geometry (plane, axis, point), sweep, loft, draft, and the extra options of extrude (up to a face /
 * the next face / a vertex / an offset from a face, one contour, two directions, taper), holes (countersunk,
 * tapped), chamfers (two distances, distance + angle) and fillets (a linear radius change, or sized by width). part.js keeps the
 * document; this module holds their defaults, their references for dependsOn, and their untrusted-file readers.
 *
 *   plane   { mode, planes:[PlaneRef], d, angle, axis: DirRef|null, points:[PointRef], face: FaceRef|null, edge: EdgeRef|null, flip }
 *           offset (planes[0] moved d along its normal) · angle (through axis, at angle to planes[0]) · 3pt (points[0..2])
 *           · mid (between planes[0] and planes[1]; their bisector when they meet) · tangent (to cylinder face at points[0])
 *           · normal (square to edge — or to the line `axis` — at the curve point nearest points[0])
 *   axis    { mode, points, planes, face, edge }   2pt · cyl (cylinder or cone face) · planes (intersection of two)
 *           · edge (a straight edge, or a circle's axis) · normal (square to planes[0] through points[0])
 *   point   { mode, points, edge, p }              at (points[0]) · center (of a circular edge) · xyz (p)
 *           + planes, axis, face, flip              mid (of an edge, or points[0..1]) · meet (edge / axis × planes[0] / face)
 *                                                   · planes3 (planes[0..2])            (2026-10-11, written only when used)
 *           mass (body: a body id, absent = the whole part; 0.15 MW.723: the center of volume before this feature)
 *   plane   + edgept (through edge / axis and points[0]) · midnormal (square to an edge, or points[0]→points[1], at its middle)
 *   sweep   { sketch (profile), path:[PathItem], op, orient, binormal: DirRef|null, guide:[PathItem]|null, scale }
 *           PathItem = { sketch, entities?:[curve id] } | { edge: EdgeRef }; orient frenet|corrected|fixed|binormal|guide
 *   pipe    { path:[PathItem], op, d (outside diameter), wall (0 = solid), bend (center-line radius, 0 = mitered), capped }   (0.14 MW.243)
 *   loft    { sections:[{ sketch, entities? } (MW.1716: entities name one flat loop of a 3D sketch) | { face: FaceRef } | { point: PointRef }], op, ruled, rails?:[PathItem] (0.4: guide rails —
 *           the loft is then a Gordon surface through the sketch sections and the rails, capped: surface.js gordon), railTol? }
 *           MW.1770 match?: [[entry per section]], entry = { corner: i } | { side: i, t: 0..1 } | null (matching points, loft-match.js)
 *   draft   { faces:[FaceRef], neutral: PlaneRef, pull: DirRef|null (null = the neutral plane's normal), angle (°, ±), chain? (true = Tangent chain: the walls that meet a picked one smoothly come with it; 0.14 MW.355) }
 *   op      'add' | 'cut' | 'intersect' | 'new' (a separate body; booleans later act on every body)
 *   PointRef { kind:'sketch', sketch, entity (point id or 'O') } | { kind:'vertex', edge: EdgeRef, p } (the end of that edge
 *            nearest p) | { kind:'ref', feature } (a point feature) | { kind:'fixed', p }
 *   PlaneRef/DirRef gain { kind:'ref', feature } (a plane feature; for a DirRef an axis feature, or a plane's normal).
 *   extrude + end upto|next|vertex|offset, upto: PlaneRef|null, vertex: PointRef|null, offset, two, depth2, taper (°), regions: [[x,y]]|null
 *   hole    + kind csink|tapped, csinkD, csinkAngle 90|82, size 'M2'…'M24', threadDepth (null = full depth)
 *   chamfer + mode equal|two|angle, d2, angle, flip (which face d is measured on)   fillet + r2 (null = constant), flip
 *           fillet + by:'width', w (0.14 MW.136: the distance straight across each round; each edge then has its own radius; never with r2)
 *   revolve.axis may also be a DirRef object (an axis feature, a fixed edge) lying in the sketch's plane.
 */
import { readHoleShape } from './hole-shape.js';   // 0.15 MW.649
import { t as tr } from './i18n.js';
import { inchFormOf, threadDims, THREAD_TABLES, TAPER_FORMS, gaugeLength, threadCallout as inchCallout } from './threads.js';   // 0.14 MW.254
import { readCurveItem } from './path-joined.js';   // 0.16 MW.943: a Surfaces curve as part of a Sweep's path
import { readToolGroove, grooveDefaults } from './toolgroove.js';   // MW.1530
import { readSpot } from './named-spots.js';   // 0.14 MW.270
import { goodBody, bodyFeatures } from './bodies.js';   // 0.15 MW.723
import { SCREW_SIZES, isSize, FITS, SCREW_FIELDS, NEW_KINDS, nutDefaults, applyScrew } from './screw-sizes.js';   // 0.14 MW.159
import { MARK_KINDS } from './snap-marks.js';   // 0.16 MW.1327

// the types' names for people, read when shown (getters: never translated at import; part.js keeps them getters)
export const DESIGN_LABELS = {
  get plane() { return tr('model.feature.plane'); }, get axis() { return tr('model.feature.axis'); }, get point() { return tr('model.feature.point'); },
  get sweep() { return tr('model.feature.sweep'); }, get pipe() { return tr('model.feature.pipe'); }, get loft() { return tr('model.feature.loft'); }, get draft() { return tr('model.feature.draft'); },
  get toolgroove() { return tr('toolgroove.name'); },   // MW.1530
};
/** MW.1775: a section the loft crosses square (loft-through.js): written only when ticked. */
function readThrough(s) {
  if (s.through === undefined || s.through === false) return {};
  const strength = s.throughStrength ?? 1;
  if (s.through !== true || !Number.isFinite(strength) || strength < 0.1 || strength > 3) throw new Error(tr('model.design_features.ref.a_section_is_bad'));
  return { through: true, ...(strength !== 1 ? { throughStrength: strength } : {}) };
}
export const DESIGN_BASE = { plane: 'Plane', axis: 'Axis', point: 'Point', sweep: 'Sweep', pipe: 'Pipe', loft: 'Loft', draft: 'Draft', toolgroove: 'ToolGroove' };
/** Reference geometry: no solid, shown as quads / dashed lines / crosses, used as planes and directions. */
export const REF_TYPES = new Set(['plane', 'axis', 'point']);
/** Only OpenCascade builds these (kernel.js skips them with the reason). */
export const DESIGN_EXACT_ONLY = ['sweep', 'pipe', 'loft', 'draft', 'toolgroove'];
export const PLANE_MODES = ['offset', 'angle', '3pt', 'mid', 'tangent', 'normal', 'edgept', 'midnormal', 'fit'];
/** 0.16 MW.1548: the most points a fitted plane takes. */
export const FIT_MAX = 500;
export const AXIS_MODES = ['2pt', 'cyl', 'planes', 'edge', 'normal', 'par', 'fixed'];
export const POINT_MODES = ['at', 'center', 'xyz', 'mid', 'meet', 'planes3', 'mass', 'share', 'edges'];
export const OPS = ['add', 'cut', 'intersect', 'new'];
export const ORIENTS = ['frenet', 'corrected', 'fixed', 'binormal', 'guide'];
export const EXTRUDE_ENDS = ['blind', 'mid', 'through', 'upto', 'next', 'vertex', 'offset'];
export const HOLE_KINDS = ['simple', 'cbore', 'csink', 'tapped', ...NEW_KINDS];   // nut pocket, insert, screw into plastic (0.14 MW.159)
export const usesScrewKinds = (part) => part.features.some((f) => f.type === 'hole' && NEW_KINDS.includes(f.kind));

/**
 * ISO metric coarse threads M2–M24: pitch from ISO 261 (coarse series) and the tap drill for a 6H internal thread
 * from ISO 2306 (drills for use prior to tapping) — nominal diameter minus pitch, rounded to the drill series.
 * { size: [nominal d, pitch, tap drill] }
 */
export const ISO_COARSE = {
  M2: [2, 0.4, 1.6], 'M2.5': [2.5, 0.45, 2.05], M3: [3, 0.5, 2.5], M4: [4, 0.7, 3.3], M5: [5, 0.8, 4.2], M6: [6, 1, 5],
  M8: [8, 1.25, 6.8], M10: [10, 1.5, 8.5], M12: [12, 1.75, 10.2], M14: [14, 2, 12], M16: [16, 2, 14], M18: [18, 2.5, 15.5],
  M20: [20, 2.5, 17.5], M22: [22, 2.5, 19.5], M24: [24, 3, 21],
};
export const THREAD_SOURCE = 'ISO 261 coarse pitch; tap drill per ISO 2306 (6H)';
/**
 * A tapped hole's thread, metric or inch (0.14 MW.254): [nominal d, pitch, bore diameter] in mm, or null. The inch bore is
 * the major diameter less one pitch (the usual rule), not a size from a drill table.
 */
export function holeThread(size) {
  if (Object.hasOwn(ISO_COARSE, size)) return ISO_COARSE[size];
  const form = inchFormOf(size);
  if (!form || form === 'r') return null;   // R is a shaft's thread only
  if (TAPER_FORMS.includes(form)) {
    // 0.15 MW.761: a taper tapped hole is drilled straight, at the minor diameter at the mouth less the gauge length / 16
    const g = threadDims(form, size, false);
    return [g.d, g.p, g.d1 - gaugeLength(form, size) / 16];
  }
  const [d, p] = THREAD_TABLES[form][size];
  // MW.1754: an Rp pipe thread is bored at its minor diameter (the thread's depth is a standard one, no drill rule needed)
  if (form === 'rp') return [d, p, +threadDims(form, size, false).d1.toFixed(3)];
  return [d, p, d - p];
}
/** Its family ('iso', 'unc', 'unf', 'bsw', 'acme') and minor diameter (mm), as the thread solid has it. */
export const holeForm = (size) => inchFormOf(size) ?? 'iso';
export const holeMinor = (size) => (inchFormOf(size) ? threadDims(inchFormOf(size), size, false).d1 : ISO_COARSE[size][0] - 1.082532 * ISO_COARSE[size][1]);
/** The callout of a tapped hole: "M8×1.25 - 6H, thread 12 deep" (or "through"), "1/4-20 UNC - 2B, …". */
export function threadCallout(f, depth = null) {
  const text = straightCallout(f, depth);
  // 0.17 MW.1173: a tapered tapped hole says its taper once
  return text && f.taper ? tr('hole.callout.taper', { callout: text, angle: fmt(f.taper) }) : text;
}
function straightCallout(f, depth) {
  const inch = inchFormOf(f.size);
  if (inch) return inchCallout(inch, f.size, { external: false, through: !!f.through && !f.threadDepth, length: f.threadDepth || depth || f.depth });
  const t = ISO_COARSE[f.size];
  if (!t) return '';
  if (f.through && !f.threadDepth) return tr('model.design_features.callout.through', { size: f.size, pitch: fmt(t[1]) });
  return tr('model.design_features.callout.deep', { size: f.size, pitch: fmt(t[1]), depth: fmt(f.threadDepth || depth || f.depth) });
}
const fmt = (v) => String(+Number(v).toFixed(3));

export const DESIGN_DEFAULTS = {
  plane: () => ({ mode: 'offset', planes: [{ kind: 'base', name: 'top' }], d: 20, angle: 30, axis: null, points: [], face: null, edge: null, flip: false }),
  axis: () => ({ mode: 'planes', planes: [{ kind: 'base', name: 'front' }, { kind: 'base', name: 'right' }], points: [], face: null, edge: null }),
  point: () => ({ mode: 'xyz', points: [], edge: null, p: [0, 0, 0] }),
  sweep: () => ({ sketch: null, path: [], op: 'add', orient: 'corrected', binormal: null, guide: null, scale: 1 }),
  pipe: () => ({ path: [], op: 'add', d: 10, wall: 0, bend: 0, capped: false }),
  loft: () => ({ sections: [], op: 'add', ruled: false }),
  draft: () => ({ faces: [], neutral: { kind: 'base', name: 'top' }, pull: null, angle: 3 }),
  toolgroove: grooveDefaults,   // MW.1530
};
/** Extra fields the older features gained (added on read when absent, so old files stay valid as they were). */
export const EXTRUDE_EXTRA = { upto: null, vertex: null, offset: 0, two: false, depth2: 10, taper: 0, taper2: null, regions: null, twist: 0, dir: null, depthSq: false, taperEdges: [] };   // dir, depthSq: 0.14 MW.549
export const HOLE_EXTRA = { csinkD: 12, csinkAngle: 90, size: 'M6', threadDepth: null };

// ---------------------------------------------------------------- references (for dependsOn)

/** Feature ids a PlaneRef / DirRef / PointRef / EdgeRef / FaceRef / PathItem / section depends on. */
export function refDeps(r, add, nameFeatures) {
  if (!r || typeof r !== 'object') return;
  if (r.kind === 'ref' || (r.kind === 'face' && r.feature) || r.kind === 'axis') add(r.feature);
  if (r.kind === 'face' && r.face) refDeps(r.face, add, nameFeatures);   // MW.1246: a helix on a round face
  if (r.kind === 'face' && r.name) nameFeatures(r.name).forEach(add);
  if (r.kind === 'line' || r.kind === 'sketch') add(r.sketch);
  if (r.kind === 'vertex' || r.kind === 'center') refDeps(r.edge, add, nameFeatures);
  if (r.kind === 'normal') refDeps(r.face, add, nameFeatures);   // 0.16 MW.1191: an extrude's Direction: Normal to a face
  if (r.kind === 'points') { refDeps(r.a, add, nameFeatures); refDeps(r.b, add, nameFeatures); }   // ... Through two points
  if (Array.isArray(r.faces) && r.faces.every((n) => typeof n === 'string')) r.faces.forEach((n) => nameFeatures(n).forEach(add));   // EdgeRef
  if (typeof r.name === 'string' && !r.kind) nameFeatures(r.name).forEach(add);                                                        // FaceRef
  if (!r.kind && typeof r.sketch === 'string') add(r.sketch);                                                                           // PathItem / section
  if (!r.kind && r.edge) refDeps(r.edge, add, nameFeatures);
  if (!r.kind && r.face) refDeps(r.face, add, nameFeatures);
  if (!r.kind && r.point) refDeps(r.point, add, nameFeatures);
}

/** The ids the new fields of a feature depend on (old fields stay with part.js dependsOn). */
export function designDeps(f, nameFeatures) {
  const d = new Set();
  const add = (x) => { if (x) d.add(x); };
  const each = (v) => { if (Array.isArray(v)) v.forEach((r) => refDeps(r, add, nameFeatures)); else refDeps(v, add, nameFeatures); };
  for (const k of ['planes', 'points', 'path', 'guide', 'sections', 'rails', 'centerline']) each(f[k]);
  for (const k of ['face', 'edge', 'edge2', 'upto', 'vertex', 'upto2', 'vertex2', 'neutral', 'pull', 'binormal', 'startFace', 'nutSlot']) each(f[k]);   // startFace: 0.13 MW.6
  if (f.type === 'plane' || f.type === 'axis' || f.type === 'point') each(f.axis);
  if (f.type === 'revolve' && f.axis && typeof f.axis === 'object') each(f.axis);
  if (f.type === 'sweep' && f.helix) add(f.helix);   // 0.14 MW.536: a Helix as the path
  if (f.type === 'point' && f.mode === 'mass' && f.body) for (const x of bodyFeatures(f.body)) add(x);   // 0.15 MW.723
  if (f.type === 'extrude' && f.dir) each(f.dir);   // 0.14 MW.549: Direction: Along a line
  return [...d];
}

// ---------------------------------------------------------------- reading untrusted files

const num = (v, lo = -1e9, hi = 1e9) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const vec3 = (v) => Array.isArray(v) && v.length === 3 && v.every((x) => num(x)) && Math.hypot(...v) <= 1e9;
const ENT = (s) => typeof s === 'string' && s.length >= 1 && s.length <= 40 && /^[A-Za-z0-9_:-]+$/.test(s);

/**
 * Readers for the new references. `c` = { ids, types (id → type), goodName(name), nameFeatures(name), readPlane, readDir }.
 * Each returns a clean copy or throws Error.
 */
export function makeReaders(c) {
  const known = (n) => c.goodName(n) && c.nameFeatures(n).every((x) => c.ids.has(x));
  const edgeRef = (e) => {
    if (!e || !Array.isArray(e.faces) || e.faces.length !== 2 || !e.faces.every(known) || (e.at !== undefined && !vec3(e.at))) throw new Error(tr('model.design_features.ref.an_edge_reference_is_bad'));
    return { faces: [...e.faces], ...(e.at ? { at: [...e.at] } : {}) };
  };
  const faceRef = (r) => {
    if (!r || !known(r.name) || (r.at !== undefined && !vec3(r.at))) throw new Error(tr('model.design_features.ref.a_face_reference_is_bad'));
    return { name: r.name, ...(r.at ? { at: [...r.at] } : {}) };
  };
  const pointRef = (p) => {
    if (!p || typeof p !== 'object') throw new Error(tr('model.design_features.ref.a_point_reference_is_missing'));
    if (p.kind === 'sketch' && c.types.get(p.sketch) === 'sketch' && ENT(p.entity)) return { kind: 'sketch', sketch: p.sketch, entity: p.entity };
    if (p.kind === 'vertex' && vec3(p.p)) return { kind: 'vertex', edge: edgeRef(p.edge), p: [...p.p] };
    if (p.kind === 'center') return { kind: 'center', edge: edgeRef(p.edge) };   // 0.16 MW.1548: the center of a circular edge
    if (p.kind === 'ref' && c.types.get(p.feature) === 'point') return { kind: 'ref', feature: p.feature };
    if (p.kind === 'fixed' && vec3(p.p)) return { kind: 'fixed', p: [...p.p] };
    if (p.kind === 'mark' && MARK_KINDS.includes(p.mark) && vec3(p.p)) {   // 0.16 MW.1327: a snap mark of Move body (snap-marks.js)
      const out = { kind: 'mark', mark: p.mark, p: [...p.p] };
      if (p.mark === 'body') { if (!(Array.isArray(p.bodies) && p.bodies.length && p.bodies.length <= 500 && p.bodies.every((b) => typeof b === 'string' && b.length <= 300 && /^f\d{1,16}(:\d{1,4})?(@f\d{1,16}#\d{1,4}){0,24}$/.test(b) && c.nameFeatures(b).every((x) => c.ids.has(x))))) throw new Error(tr('model.design_features.ref.a_point_reference_is_bad')); out.bodies = [...p.bodies]; }
      else if (p.mark === 'face' || p.mark === 'onface' || (p.mark === 'onaxis' && p.face)) out.face = faceRef(p.face);
      else out.edge = edgeRef(p.edge);
      return out;
    }
    throw new Error(tr('model.design_features.ref.a_point_reference_is_bad'));
  };
  const pathItem = (it) => {
    if (it && typeof it.sketch === 'string') {
      if (c.types.get(it.sketch) !== 'sketch' && c.types.get(it.sketch) !== 'sketch3d') throw new Error(tr('model.design_features.ref.a_path_sketch_is_bad'));
      if (it.entities !== undefined && it.entities !== null && !(Array.isArray(it.entities) && it.entities.length <= 500 && it.entities.every(ENT))) throw new Error(tr('model.design_features.ref.a_path_curve_list_is_bad'));
      return { sketch: it.sketch, ...(Array.isArray(it.entities) ? { entities: [...it.entities] } : {}) };
    }
    if (it && it.edge) return { edge: edgeRef(it.edge) };
    throw new Error(tr('model.design_features.ref.a_path_piece_is_bad'));
  };
  const list = (v, fn, max, key) => { if (!Array.isArray(v) || v.length > max) throw new Error(tr(key)); return v.map(fn); };   // key: model.file.list.* = "The … is bad."
  return { edgeRef, faceRef, pointRef, pathItem, list };
}

/**
 * 0.13 MW.6: where an extrude, cut or revolve starts (start-offset.js). Written back only when used, so an old part reads back the same.
 * `revolve` = true: a start from a face is not offered (the profile and its axis stay in one plane).
 */
export function readStart(f, g, c, revolve = false, open = false) {   // open (MW.1754, a Hole): From a face may wait for its face
  if (f.start === undefined || f.start === null || f.start === 'sketch') return;
  const bad = (key) => new Error(tr(key, { name: g.name }));
  if (!(f.start === 'offset' || (f.start === 'face' && !revolve))) throw bad('model.file.bad.the_start');
  if (!(typeof f.startOffset === 'number' && Number.isFinite(f.startOffset) && Math.abs(f.startOffset) <= 1e6) && f.startOffset !== undefined) throw bad('model.file.bad.the_start_offset');
  g.start = f.start;
  if (f.start === 'offset') g.startOffset = f.startOffset ?? 0;
  else if (!open || (f.startFace !== undefined && f.startFace !== null)) {
    try { g.startFace = c.readPlane(f.startFace, c.ids, c.types); } catch (e) { throw new Error(tr('model.file.in.its_start_face', { name: g.name, problem: e.message.replace(/\.$/, '') })); }
  }
}

/** 0.15 MW.652: where a revolve ends (revolve-end.js): a face or a plane (f.upto) or a point (f.vertex), and Reverse. Written only when used. */
export function readRevolveEnd(f, g, c) {
  if (f.reverse === true) g.reverse = true;
  if (f.end === undefined || f.end === null || f.end === 'angle') return;
  if (!['face', 'plane', 'point'].includes(f.end)) throw new Error(tr('model.file.bad.the_end_condition', { name: g.name }));
  g.end = f.end;
  if (f.end === 'point') { if (f.vertex) g.vertex = makeReaders(c).pointRef(f.vertex); return; }
  if (!f.upto) return;
  try { g.upto = c.readPlane(f.upto, c.ids, c.types); } catch (e) { throw new Error(tr('model.file.in.the_face_it_goes_up_to', { name: g.name, problem: e.message.replace(/\.$/, '') })); }
}

/** 0.14 MW.168: Thin wall on an extrude or revolve: { t: mm > 0, side: 'in' | 'out' | 'mid' }, written only when used. */
export const THIN_SIDES = ['in', 'out', 'mid'];
export function readThin(f, g) {
  if (f.thin === undefined || f.thin === null) return;
  const w = f.thin;
  if (!(typeof w === 'object' && num(w.t, 1e-6, 1e6) && THIN_SIDES.includes(w.side))) throw new Error(tr('model.file.bad.the_thin_wall', { name: g.name }));
  g.thin = { t: w.t, side: w.side };
}
export const usesThin = (part) => part.features.some((f) => !!f.thin);

/** Fill `g` (the clean feature) from `f` (untrusted) for the new types and the new fields of old ones. */
export function readDesign(f, g, c) {
  const R = makeReaders(c);
  // keys: model.file.bad.* = "{name}: … is bad.", model.file.in.* = "{name}: {problem} (…)."
  const need = (cond, key) => { if (!cond) throw new Error(tr(key, { name: g.name })); };
  const wrap = (fn, key) => { try { return fn(); } catch (e) { throw new Error(tr(key, { name: g.name, problem: e.message.replace(/\.$/, '') })); } };
  const planes = (n) => wrap(() => R.list(f.planes ?? [], (p) => c.readPlane(p, c.ids, c.types), n, 'model.file.list.the_plane_list'), 'model.file.in.its_planes');
  const points = (n) => wrap(() => R.list(f.points ?? [], R.pointRef, n, 'model.file.list.the_point_list'), 'model.file.in.its_points');
  const opt = (v, fn, what) => (v === null || v === undefined ? null : wrap(() => fn(v), what));
  switch (f.type) {
    case 'plane':
      need(PLANE_MODES.includes(f.mode), 'model.file.bad.the_plane_type');
      need(num(f.d ?? 0), 'model.file.bad.the_distance'); need(num(f.angle ?? 0, -360, 360), 'model.file.bad.the_angle');
      Object.assign(g, { mode: f.mode, planes: planes(2), d: f.d ?? 0, angle: f.angle ?? 0, axis: opt(f.axis, (a) => c.readDir(a, c.ids, c.types), 'model.file.in.its_axis'),
        points: points(f.mode === 'fit' ? FIT_MAX : 3), face: opt(f.face, R.faceRef, 'model.file.in.its_face'), edge: opt(f.edge, R.edgeRef, 'model.file.in.its_edge'), flip: f.flip === true });
      if (f.mode === 'fit' && f.toward !== undefined) { need(vec3(f.toward), 'model.file.bad.the_coordinates'); g.toward = [...f.toward]; }
      return true;
    case 'axis':
      need(AXIS_MODES.includes(f.mode), 'model.file.bad.the_axis_type');
      Object.assign(g, { mode: f.mode, planes: planes(2), points: points(2), face: opt(f.face, R.faceRef, 'model.file.in.its_face'), edge: opt(f.edge, R.edgeRef, 'model.file.in.its_edge') });
      if (f.axis !== undefined && f.axis !== null) g.axis = opt(f.axis, (a) => c.readDir(a, c.ids, c.types), 'model.file.in.its_axis');   // MW.1246: Parallel through a point
      if (f.mode === 'fixed') { need(vec3(f.o) && vec3(f.d) && Math.hypot(...f.d) > 1e-9, 'model.file.bad.the_coordinates'); g.o = [...f.o]; g.d = [...f.d]; }   // 0.16 MW.1489
      return true;
    case 'point':
      need(POINT_MODES.includes(f.mode), 'model.file.bad.the_point_type'); need(f.p === undefined || vec3(f.p), 'model.file.bad.the_coordinates');
      Object.assign(g, { mode: f.mode, points: points(2), edge: opt(f.edge, R.edgeRef, 'model.file.in.its_edge'), p: f.p ? [...f.p] : [0, 0, 0] });
      // the "between objects" modes (refgeom.js mid / meet / planes3): their fields are written only when used
      if (f.planes !== undefined && f.planes !== null) g.planes = planes(3);
      if (f.axis !== undefined && f.axis !== null) g.axis = opt(f.axis, (a) => c.readDir(a, c.ids, c.types), 'model.file.in.its_axis');
      if (f.face !== undefined && f.face !== null) g.face = opt(f.face, R.faceRef, 'model.file.in.its_face');
      if (f.flip === true) g.flip = true;
      if (f.mode === 'share') { need(f.along === undefined || num(f.along, 0, 1e6), 'model.file.bad.the_distance'); g.along = f.along ?? 0.5; if (f.byLength === true) g.byLength = true; }   // 0.17 ORS4.25
      if (f.mode === 'edges') g.edge2 = opt(f.edge2, R.edgeRef, 'model.file.in.its_edge');
      if (f.mode === 'mass' && f.body !== undefined && f.body !== null) {   // 0.15 MW.723: one body; absent = the whole part
        need(goodBody(f.body) && bodyFeatures(f.body).every((x) => c.ids.has(x)), 'model.file.bad.its_body_list');
        g.body = f.body;
      }
      { const s = f.mode === 'xyz' && f.spot ? readSpot(f.spot) : null; if (s) g.spot = s; }   // 0.14 MW.270: a named spot
      return true;
    case 'sweep':
      need(c.types.get(f.sketch) === 'sketch', 'model.file.bad.its_profile_sketch'); need(OPS.includes(f.op), 'model.file.bad.the_operation'); need(ORIENTS.includes(f.orient), 'model.file.bad.the_orientation');
      need(num(f.scale ?? 1, 1e-3, 1e3), 'model.file.bad.the_end_scale');
      need(f.twist === undefined || num(f.twist, -3600, 3600), 'model.file.bad.the_twist');   // 0.14 MW.226
      need(f.helix === undefined || (typeof f.helix === 'string' && c.types.get(f.helix) === 'helix'), 'model.file.bad.the_helix_path');   // 0.14 MW.536
      Object.assign(g, { sketch: f.sketch, path: wrap(() => R.list(f.path, (it) => (it && typeof it.curve === 'string' ? readCurveItem(it) : R.pathItem(it)), 200, 'model.file.list.the_path'), 'model.file.in.its_path'), op: f.op, orient: f.orient,
        binormal: opt(f.binormal, (a) => c.readDir(a, c.ids, c.types), 'model.file.in.its_direction'), guide: opt(f.guide, (v) => R.list(v, R.pathItem, 200, 'model.file.list.the_guide'), 'model.file.in.its_guide'), scale: f.scale ?? 1 });
      if (f.twist) g.twist = f.twist;   // written only when used
      need(f.taper === undefined || num(f.taper, -89, 89), 'model.file.bad.the_taper_angle');
      if (f.taper) g.taper = f.taper;   // 0.16 MW.1263: written only when used
      if (f.helix) g.helix = f.helix;   // 0.14 MW.536: written only when used
      need(f.profileAt === undefined || f.profileAt === 'drawn' || f.profileAt === 'start', 'model.file.bad.the_orientation');
      need(f.profileTurn === undefined || num(f.profileTurn, -360, 360), 'model.file.bad.the_twist');
      if (f.profileAt === 'start') g.profileAt = 'start';   // MW.1662: written only when used
      if (f.profileAt === 'start' && f.profileTurn) g.profileTurn = f.profileTurn;
      return true;
    case 'toolgroove':   // MW.1530
      readToolGroove(f, g, { need, readPath: (v) => wrap(() => R.list(v, (it) => (it && typeof it.curve === 'string' ? readCurveItem(it) : R.pathItem(it)), 200, 'model.file.list.the_path'), 'model.file.in.its_path') });
      return true;
    case 'pipe':   // 0.14 MW.243
      need(OPS.includes(f.op), 'model.file.bad.the_operation'); need(num(f.d, 1e-6, 1e6), 'model.file.bad.the_pipe_diameter');
      need(num(f.wall ?? 0, 0, 1e6), 'model.file.bad.the_pipe_wall'); need(num(f.bend ?? 0, 0, 1e6), 'model.file.bad.the_bend_radius');
      Object.assign(g, { path: wrap(() => R.list(f.path, R.pathItem, 200, 'model.file.list.the_path'), 'model.file.in.its_path'), op: f.op, d: f.d, wall: f.wall ?? 0, bend: f.bend ?? 0, capped: f.capped === true });
      return true;
    case 'loft':
      need(OPS.includes(f.op), 'model.file.bad.the_operation');
      g.sections = wrap(() => R.list(f.sections, (s) => {
        if (s && typeof s.sketch === 'string') {
          const kind = c.types.get(s.sketch), through = readThrough(s);
          if (kind !== 'sketch' && kind !== 'sketch3d') throw new Error(tr('model.design_features.ref.a_section_sketch_is_bad'));
          // MW.1716: a 3D sketch may name the curves of one loop
          if (s.entities === undefined || kind === 'sketch') return { sketch: s.sketch, ...through };
          if (!Array.isArray(s.entities) || !s.entities.length || s.entities.length > 2000 || !s.entities.every(ENT)) throw new Error(tr('model.design_features.ref.a_section_is_bad'));
          return { sketch: s.sketch, entities: [...new Set(s.entities)], ...through };
        }
        if (s && s.face) return { face: R.faceRef(s.face), ...readThrough(s) };
        if (s && s.point) return { point: R.pointRef(s.point) };
        throw new Error(tr('model.design_features.ref.a_section_is_bad'));
      }, 100, 'model.file.list.the_section_list'), 'model.file.in.its_sections');
      Object.assign(g, { op: f.op, ruled: f.ruled === true });
      need(f.closed === undefined || typeof f.closed === 'boolean', 'model.file.bad.the_loft_end');
      if (f.closed === true) g.closed = true;   // MW.1662: written only when used
      if (f.rails !== undefined && f.rails !== null) { const r = wrap(() => R.list(f.rails, R.pathItem, 200, 'model.file.list.the_rail_list'), 'model.file.in.its_guide_rails'); if (r.length) g.rails = r; }
      if (f.centerline !== undefined && f.centerline !== null) {   // MW.1519: the sections follow it (loft-center.js)
        const r = wrap(() => R.list(f.centerline, (it) => { const item = R.pathItem(it); if (!item.sketch) throw new Error(tr('model.design_features.ref.a_path_piece_is_bad')); return item; }, 200, 'model.file.list.the_centerline'), 'model.file.in.its_centerline');
        if (r.length) g.centerline = r;
      }
      for (const k of ['startCond', 'endCond']) {   // how the loft leaves its first and last section (loft-guided.js)
        const c = f[k];
        if (c === undefined || c === null) continue;
        need(c.kind === 'square' || c.kind === 'tangent' || c.kind === 'curvature', 'model.file.bad.the_loft_end');
        need(num(c.strength ?? 1, 0.05, 10), 'model.file.bad.the_loft_end');
        g[k] = { kind: c.kind, strength: c.strength ?? 1 };
      }
      if (f.holes !== undefined && f.holes !== null) {   // MW.1771: per opening, which loop of each section (loft-openings.js); absent = paired by position
        need(Array.isArray(f.holes) && f.holes.length <= 500 && f.holes.every((o) => Array.isArray(o) && o.length <= 100 && o.every((i) => Number.isInteger(i) && i >= 0 && i < 500)), 'model.design_features.ref.a_section_is_bad');
        if (f.holes.length) g.holes = f.holes.map((o) => o.slice());
      }
      if (f.railTol !== undefined) { need(num(f.railTol, 1e-7, 10), 'model.file.bad.the_rail_tolerance'); g.railTol = f.railTol; }
      if (f.match !== undefined && f.match !== null) {   // MW.1770: matching points, one entry per section (loft-match.js)
        need(Array.isArray(f.match) && f.match.length <= 200, 'model.file.bad.the_loft_match');
        const lines = f.match.map((line) => {
          need(Array.isArray(line) && line.length === g.sections.length, 'model.file.bad.the_loft_match');
          return line.map((e, k) => {
            if (e === null) return null;   // no point yet (a section added later): the build names it
            need(e && !g.sections[k].point, 'model.file.bad.the_loft_match');
            const index = e.corner !== undefined ? e.corner : e.side;
            need(Number.isInteger(index) && index >= 0 && index < 100000, 'model.file.bad.the_loft_match');
            if (e.corner !== undefined) return { corner: e.corner };
            need(num(e.t, 0, 1), 'model.file.bad.the_loft_match');
            return { side: e.side, t: e.t };
          });
        });
        if (lines.length) g.match = lines;
      }
      return true;
    case 'draft':
      need(num(f.angle, -89, 89), 'model.file.bad.the_angle');
      need(!f.kind || ['neutral', 'under', 'fixed', 'parting', 'move'].includes(f.kind), 'model.file.bad.the_draft_type');
      Object.assign(g, { faces: wrap(() => R.list(f.faces, R.faceRef, 500, 'model.file.list.the_face_list'), 'model.file.in.its_faces'), neutral: wrap(() => c.readPlane(f.neutral, c.ids, c.types), 'model.file.in.its_neutral_plane'),
        pull: opt(f.pull, (a) => c.readDir(a, c.ids, c.types), 'model.file.in.its_pull_direction'), angle: f.angle, ...(f.chain === true ? { chain: true } : {}), ...(f.all === true ? { all: true } : {}) });   // 0.14 MW.355: chain = Tangent chain
      if (f.angle2 !== undefined) { need(num(f.angle2, -89, 89), 'model.file.bad.the_angle'); g.angle2 = f.angle2; }   // MW.1773: the other side's own angle
      if (f.kind === 'fixed' || f.kind === 'parting' || f.kind === 'move') {   // MW.1652: about fixed edges or a parting line; MW.1773: move = the far edges stay; absent = about the neutral plane
        g.kind = f.kind;
        g.edges = wrap(() => R.list(f.edges || [], R.edgeRef, 500, 'model.file.list.the_face_list'), 'model.file.in.its_faces');
        if (f.kind !== 'fixed') g.sides = f.sides === 'one' || f.sides === 'other' ? f.sides : 'both';
      }
      if (f.kind === 'under') { g.kind = 'under'; delete g.chain; delete g.all; }   // 0.16 MW.1737: Fill under round sides, picked faces only (angle2 stays, as for Neutral plane: an equation may drive it)
      return true;
    case 'extrude': {
      need(f.offset === undefined || num(f.offset, -1e6, 1e6), 'model.file.bad.the_offset'); need(f.depth2 === undefined || num(f.depth2, 1e-6, 1e6), 'model.file.bad.the_second_depth');
      need(f.taper === undefined || num(f.taper, -89, 89), 'model.file.bad.the_taper_angle');
      need(f.taper2 === undefined || f.taper2 === null || num(f.taper2, -89, 89), 'model.file.bad.the_taper_angle');   // 0.14 MW.341: the second direction's taper
      need(f.twist === undefined || num(f.twist, -3600, 3600), 'model.file.bad.the_twist');   // 0.14 MW.226
      need(f.taperEdges === undefined || (Array.isArray(f.taperEdges) && f.taperEdges.length <= 500 && f.taperEdges.every((id) => typeof id === 'string' && id.length > 0 && id.length <= 64)), 'model.file.bad.the_taper_edges');   // the sketch curves whose walls lean
      need(f.depthSq === undefined || typeof f.depthSq === 'boolean', 'model.file.bad.the_direction');   // 0.14 MW.549
      need(f.regions === undefined || f.regions === null || (Array.isArray(f.regions) && f.regions.length <= 200 && f.regions.every((p) => Array.isArray(p) && p.length === 2 && p.every((v) => num(v)))), 'model.file.bad.the_picked_regions');
      const extra = { upto: opt(f.upto, (p) => c.readPlane(p, c.ids, c.types), 'model.file.in.the_face_it_goes_up_to'), vertex: opt(f.vertex, R.pointRef, 'model.file.in.its_vertex'),
        offset: f.offset ?? 0, two: f.two === true, depth2: f.depth2 ?? 10, taper: f.taper ?? 0, taper2: f.taper2 ?? null, regions: Array.isArray(f.regions) ? f.regions.map((p) => [...p]) : null, twist: f.twist ?? 0,
        dir: opt(f.dir, (a) => (a && a.kind === 'normal' ? { kind: 'normal', ...(a.face ? { face: R.faceRef(a.face) } : {}) } : a && a.kind === 'points' ? { kind: 'points', ...(a.a ? { a: R.pointRef(a.a) } : {}), ...(a.b ? { b: R.pointRef(a.b) } : {}) } : c.readDir(a, c.ids, c.types)), 'model.file.in.its_direction'), depthSq: f.dir ? f.depthSq === true : false, taperEdges: [...new Set(f.taperEdges || [])] };   // 0.14 MW.549; 0.16 MW.1191: normal to a face, through two points
      // only written back when used, so an old part reads back byte-for-byte the same
      for (const [k, v] of Object.entries(extra)) if (JSON.stringify(v) !== JSON.stringify(EXTRUDE_EXTRA[k])) g[k] = v;
      readStart(f, g, c);
      readThin(f, g);
      return true;
    }
    case 'hole': {
      need(f.csinkD === undefined || num(f.csinkD, 1e-6, 1e6), 'model.file.bad.the_countersink_diameter'); need(f.csinkAngle === undefined || [90, 82].includes(f.csinkAngle), 'model.file.bad.the_countersink_angle');
      need(f.size === undefined || !!holeThread(f.size), 'model.file.bad.the_thread_size'); need(f.threadDepth === undefined || f.threadDepth === null || num(f.threadDepth, 1e-6, 1e6), 'model.file.bad.the_thread_depth');
      if (f.kind === 'csink' || f.kind === 'tapped' || f.csinkD !== undefined || f.size !== undefined) Object.assign(g, { csinkD: f.csinkD ?? 12, csinkAngle: f.csinkAngle ?? 90, size: f.size ?? 'M6', threadDepth: f.threadDepth ?? null });
      readHoleScrew(f, g, need, c);
      readHoleShape(f, g, need);   // 0.15 MW.649: the Print shape
      readStart(f, g, c, false, true);   // MW.1754
      return true;
    }
    case 'chamfer':
      need(f.mode === undefined || ['equal', 'two', 'angle', 'corner'].includes(f.mode), 'model.file.bad.the_chamfer_type'); need(f.d2 === undefined || num(f.d2, 1e-6, 1e5), 'model.file.bad.the_second_distance');
      need(f.angle === undefined || num(f.angle, 1e-3, 89.999), 'model.file.bad.the_angle');
      need(f.cornerCut === undefined || ['flat', 'miter'].includes(f.cornerCut), 'model.file.bad.the_chamfer_type');
      if (f.cornerCut && f.mode !== 'corner') g.cornerCut = f.cornerCut;   // MW.1623: where three or more edges meet
      if (f.mode === 'corner') {   // MW.769: one distance, or three (d, d2, d3)
        g.mode = 'corner';
        need(f.three === undefined || typeof f.three === 'boolean', 'model.file.bad.the_chamfer_type');
        if (f.three) { need(num(f.d2, 1e-6, 1e5) && num(f.d3, 1e-6, 1e5), 'model.file.bad.the_second_distance'); Object.assign(g, { three: true, d2: f.d2, d3: f.d3 }); }
        return true;
      }
      if (f.mode && f.mode !== 'equal') Object.assign(g, { mode: f.mode, d2: f.d2 ?? g.d, angle: f.angle ?? 45, flip: f.flip === true });
      return true;
    case 'fillet':
      need(f.by === undefined || f.by === null || f.by === 'width', 'model.file.bad.the_size_by');
      if (f.full !== undefined && f.full !== null) {   // MW.891: a Full round: the faces it takes (radius worked out, not typed)
        need(f.by !== 'width' && (f.r2 === undefined || f.r2 === null), 'model.file.bad.full_round_with');
        g.full = wrap(() => R.list(f.full, R.faceRef, 500, 'model.file.list.the_face_list'), 'model.file.in.its_faces');
        return true;
      }
      if (f.by === 'width') {
        need(num(f.w, 1e-6, 1e5), 'model.file.bad.the_width');
        need(f.r2 === undefined || f.r2 === null, 'model.file.bad.width_and_end_radius');
        Object.assign(g, { by: 'width', w: f.w });
        return true;
      }
      need(f.r2 === undefined || f.r2 === null || num(f.r2, 1e-6, 1e5), 'model.file.bad.the_end_radius');
      if (typeof f.r2 === 'number') Object.assign(g, { r2: f.r2, flip: f.flip === true });
      return true;
  }
  return false;
}

// ---------------------------------------------------------------- a hole sized by its screw, and the nut pocket (0.14 MW.159)
/** Written only when used, so an older part reads back byte for byte. The table then fills every size not typed over. */
function readHoleScrew(f, g, need, c) {
  const opt = (v) => v !== undefined && v !== null;
  // 0.15 MW.741: four corners, the thin nut, how far the pocket sits below the face and the slot's side face. Written only when used.
  need(!opt(f.corners) || typeof f.corners === 'boolean', 'model.file.bad.the_corner_distances');
  if (f.corners === true) {
    need(num(f.cornerU, 1e-6, 1e6) && num(f.cornerV, 1e-6, 1e6), 'model.file.bad.the_corner_distances');
    Object.assign(g, { corners: true, cornerU: f.cornerU, cornerV: f.cornerV });
  }
  need(!opt(f.nutThin) || typeof f.nutThin === 'boolean', 'model.file.bad.the_nut_depth');
  need(!opt(f.nutSink) || num(f.nutSink, 0, 1e6), 'model.file.bad.the_nut_depth');
  if (g.kind === 'nut') {
    if (f.nutThin === true) g.nutThin = true;
    if (f.nutSink > 0) g.nutSink = f.nutSink;
    if (opt(f.nutSlot)) {
      try { g.nutSlot = c.readPlane(f.nutSlot, c.ids, c.types); } catch (e) { throw new Error(tr('model.file.in.its_slot_face', { name: g.name, problem: e.message.replace(/\.$/, '') })); }
    }
  }
  need(!opt(f.screw) || isSize(f.screw), 'model.file.bad.the_screw_size');   // 0.14 MW.340: + the Unified inch sizes
  need(!opt(f.fit) || FITS.includes(f.fit), 'model.file.bad.the_fit');
  need(!opt(f.typed) || (Array.isArray(f.typed) && f.typed.length <= SCREW_FIELDS.length && f.typed.every((k) => SCREW_FIELDS.includes(k))), 'model.file.bad.the_typed_sizes');
  need(!opt(f.gap) || num(f.gap, 0, 5), 'model.file.bad.the_nut_gap');
  need(!opt(f.taper) || num(f.taper, -45, 45), 'model.file.bad.the_taper');   // 0.14 MW.340: a simple hole narrowing (+) or widening (−) with depth
  if (opt(f.taper) && f.taper !== 0 && (g.kind === 'simple' || g.kind === 'tapped')) g.taper = f.taper;   // 0.17 MW.1173: tapped too
  need(!opt(f.turn) || num(f.turn, -360, 360), 'model.file.bad.the_nut_turn');
  need(!opt(f.nutAF) || num(f.nutAF, 1e-6, 1e6), 'model.file.bad.the_nut_width');
  need(!opt(f.nutDepth) || num(f.nutDepth, 1e-6, 1e6), 'model.file.bad.the_nut_depth');
  for (const k of ['gap', 'turn', 'nutAF', 'nutDepth']) if (opt(f[k])) g[k] = f[k];
  need(!opt(f.grip) || f.grip === 0 || f.grip === 1, 'model.file.bad.the_grip_range');   // 0.15 MW.734: a rivet nut's range, picked by hand
  if (opt(f.grip) && g.kind === 'rivetnut') g.grip = f.grip;
  if (g.kind === 'nut') nutDefaults(g);
  if (!opt(f.screw)) return;
  g.screw = f.screw; g.fit = f.fit || 'normal';
  if (f.typed?.length) g.typed = [...new Set(f.typed)];
  if (f.clearFrom === 'table') g.clearFrom = 'table';   // 0.17 MW.1173: before applyScrew; absent = our rule
  applyScrew(g);
}

// ---------------------------------------------------------------- a fillet sized by its width (0.14 MW.136)
/** Faces flatter than this to each other (180° = one plane) take no width: the radius would grow without bound. */
export const FILLET_WIDTH_MAX_ANGLE = 170 * Math.PI / 180;
/** The angle between two flat faces on the side the round sits, from their unit outward normals: a box edge is π/2, and an
 *  inside corner gives its own opening angle by the same formula. atan2 keeps full precision where acos would lose it. */
export const faceAngle = (n1, n2) => Math.PI - Math.atan2(
  Math.hypot(n1[1] * n2[2] - n1[2] * n2[1], n1[2] * n2[0] - n1[0] * n2[2], n1[0] * n2[1] - n1[1] * n2[0]),
  n1[0] * n2[0] + n1[1] * n2[1] + n1[2] * n2[2]);
/** The radius of the round whose straight-across width is `w` between faces at angle `alpha` (rad): w / (2 cos(α/2)).
 *  Throws, in words, when the faces are nearly in one plane; `n` is the edge's place in the fillet's list. */
export function filletRadiusForWidth(w, alpha, n = 1) {
  if (!(alpha <= FILLET_WIDTH_MAX_ANGLE + 1e-9)) throw new Error(tr('model.fillet.width_flat', { n }));
  return w / (2 * Math.cos(alpha / 2));
}
export const usesCornerCut = (part) => part.features.some((f) => f.type === 'chamfer' && f.cornerCut !== undefined && f.mode !== 'corner');   // MW.1623
export const usesCornerChamfer = (part) => part.features.some((f) => f.type === 'chamfer' && f.mode === 'corner');   // MW.769
export const usesFullRound = (part) => part.features.some((f) => f.type === 'fillet' && Array.isArray(f.full));   // MW.891
export const usesFilletWidth = (part) => part.features.some((f) => f.type === 'fillet' && f.by === 'width');

/** 0.14 MW.226: a twist on an extrude or a sweep (an older reader would build it straight). */
/** 0.14 MW.549: an extrude or cut along a line (an older reader would build it square to the sketch). */
export const usesExtrudeDir = (part) => part.features.some((f) => f.type === 'extrude' && !!f.dir);
/** 0.16 MW.1191: a direction normal to a face or through two points (an older reader would not find the line and fail the step). */
export const usesTaperEdges = (part) => part.features.some((f) => f.type === 'extrude' && !!f.taperEdges?.length);   // a taper on picked edges only
export const usesExtrudeDirTaken = (part) => part.features.some((f) => f.type === 'extrude' && (f.dir?.kind === 'normal' || f.dir?.kind === 'points'));
/** 0.14 MW.536: a sweep whose path is a Helix feature (an older reader would not know the field and build the sweep along nothing). */
export const usesSweepCurve = (part) => part.features.some((f) => f.type === 'sweep' && (f.path || []).some((it) => typeof it.curve === 'string'));   // 0.16 MW.943
export const usesSweepHelix = (part) => part.features.some((f) => f.type === 'sweep' && !!f.helix);
export const usesTwist = (part) => part.features.some((f) => (f.type === 'extrude' || f.type === 'sweep') && !!f.twist);

/** 0.14 MW.243: a Pipe (an older reader does not know the feature). */
export const usesPipe = (part) => part.features.some((f) => f.type === 'pipe');

/** Does this part use anything a version-2 reader would refuse? (Its file then says version 3.) */
export function usesDesign(part) {
  return part.features.some((f) => DESIGN_LABELS[f.type] || ['upto', 'next', 'vertex', 'offset'].includes(f.end) || f.two || f.taper || f.regions
    || f.kind === 'csink' || f.kind === 'tapped' || (f.mode && f.type === 'chamfer' && f.mode !== 'equal') || typeof f.r2 === 'number'
    || (f.type === 'revolve' && f.axis && typeof f.axis === 'object') || f.start === 'offset' || f.start === 'face'
    || (f.plane && f.plane.kind === 'ref') || [f.dir, f.axis].some((d) => d && typeof d === 'object' && d.kind === 'ref'));
}

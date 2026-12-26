/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program, not shown to the person (AGENTS-SPEC §5). */
/**
 * agents.js — PartCraft for AI assistants and scripts (0.7 AS.4, session assistants; docs/AGENTS-SPEC.md). The app contains
 * no AI: this gives the person's own assistant tools, and Settings › Assistants (host.js) decides which.
 *
 * DOM-free, shared by the page and the headless core (tools/cli/headless/part.mjs imports this file from the build):
 *   describePart(part, regen) · featureRows(part, regen) · paramRows(part) · setParameter(part, name, value) (mutates;
 *   the caller makes it one undo step) · massOf(part, regen) · await exportBytes(regen, kind, name, part) · scriptPart(part, regen)
 *   PARAM_SET_SCHEMA · EXPORT_KINDS
 *   await illustrateFiles(m, meshes, opts) → [{name, bytes, mime}] — a manual (Illustrate workspace, 0.7 TP.12) as its Export and
 *   Instructions menus write it (0.7 AS.6, session assistants-gaps); ILLUSTRATE_SCHEMA
 * The page (partcraft.js) calls installAgents({...}) once: PartCraft's live tools on host.control.
 *
 * Units: millimetres; the model is Y up (exports turn it Z up, as the app's own exports do). The dev build builds on the mesh
 * kernel (manifold): volumes are those of the triangle mesh (a little under a true curved solid) and STEP is faceted.
 */
import { FEATURE_LABELS, builtCount, addFeature } from './part.js';
import { evaluateVars, cloneParams, emptyParams, setVar, guesses, allVars, unsourced, isText, setTextValue } from './params.js';
import { partAdapter, applyPartParams, tidyParams, resolveTarget, linkOf } from './params-part.js';
import { solveSketch } from './solver.js';
import { meshMass, placeMass, combineMass } from './measure.js';
import { bodyRows, weighPart, hasBodyMaterials } from './body-material.js';   // 0.15 MW.798
import * as PU from './part-units.js';   // 0.15 MW.620
import { slicePart, slicePlane } from './slice-query.js';   // 0.14 MW.279
import { exportMesh, exportRegen } from './bodies.js';
import { stlBinary, threeMf, stepFaceted } from './export.js';
import { inStepUnit } from './step-unit.js';   // MW.1740
import { getHost, undoRollback, ToolError, toolResult, UNTRUSTED_NOTE } from "./host.js";
import { PICK_RAY_TOOL, SHOT_PROPS, pickRay, screenshot } from './shot-tools.js';   // 0.15 MW.744: ray pick, section and names in the picture
import * as DI from './design-it.js';
import { TOOL_DEFS as FEATURE_TOOLS } from './feature-edit.js';   // PY.2
import { LINK_TOOL_DEFS as LINK_TOOLS } from './asm-links-tools.js';   // 0.14 MW.359: linked parts of an assembly
import { BOM_TOOL_DEFS as BOM_TOOLS } from './bom-tools.js';   // 0.14 MW.373: parts list marks and tree
import { POSE_TOOL_DEFS as POSE_TOOLS } from './asm-drag-tools.js';   // 0.14 MW.455: move a point of a part
import { MOTION_TOOL_DEFS as MOTION_TOOLS } from './motion-tools.js';   // 0.15 MW.67: motion studies from a script or an assistant
import { ANIM_TOOL_DEFS as ANIM_TOOLS } from './animate-tools.js';   // 0.15 MW.861: exploded views and motion studies as animations and videos
import { GROUP_TOOL_DEFS as GROUP_TOOLS } from './group-tools.js';   // 0.14 MW.366: rigid groups of an assembly
import { loadLists as loadPrintLists } from './print-lists.js';
import { PRINT_TOOL_DEFS as PRINT_TOOLS } from './print-tools.js';   // 0.14 MW.369: printers and print materials
import { NOTE_TOOL_DEFS as NOTE_TOOLS } from './note-tools.js';   // 0.14 MW.251: the notes on the part (the headless CLI runs the same)
import { renderMarked } from './note-marks.js';   // 0.15 MW.700
import { MAKE_TOOL_DEFS as MAKE_TOOLS } from './make-tools.js';   // 0.14 MW.361: Check for machining / molding as data
import { DRAWING_TOOL_DEFS as DRAWING_TOOLS } from './drawing-tools.js';   // FX.1027: views, dimensions and sheets of the part's drawing
import { CHECK_TOOL_DEFS as CHECK_TOOLS } from './check-tools.js';
import { SIM_TOOL_DEFS as SIM_TOOLS } from './sim-tools.js';   // FX.1217: set up and run a stress, heat or flow study
import { SCRIPT_STEP_TOOL_DEFS as SCRIPT_STEP_TOOLS } from './script-step-tools.js';   // 0.15 MW.635: an assistant adds and edits Script steps   // 0.14 MW.397: the checks kept in the part (the headless CLI runs the same)
export { FEATURE_TOOLS };
import * as LOOK from './look-tools.js';   // 0.14 MW.253: measure, and the assembly asked what is in it
export const LOOK_TOOLS = LOOK.LOOK_TOOL_DEFS;
import { VERSION_TOOL_DEFS as VERSION_TOOLS } from './version-tools.js';   // 0.14 MW.398: versions of the part offered as tiles (the headless CLI runs the same)
import { RESTORE_TOOL_DEFS as RESTORE_TOOLS } from './restore-tools.js';   // 0.14 MW.357: the part's restore points (the window runs them)
import { CODE_TOOL_DEFS as CODE_TOOLS } from './code-tools.js';   // 0.14 MW.454: the code templates of Part from a code
export { NOTE_TOOLS, CHECK_TOOLS, SIM_TOOLS, MAKE_TOOLS, VERSION_TOOLS, RESTORE_TOOLS, CODE_TOOLS };
import { SCRIPT_REF_TOOL_DEFS as SCRIPT_REF_TOOLS } from './script-ref-tools.js';   // the script library's function list and guides, read only
const PHOTO = () => import('./photo-sketch.js');   // 0.8 EG.38: loaded when a photo is imported (it brings the raster readers with it)
import * as HYDRO from './hydrostatics.js';   // 0.8 EG.26
import * as COST from './cost.js';   // 0.8 EG.76 (also registers part.studies.cost for headless readers)
import * as BRK from './break-part.js';   // 0.8 EG.31: Break it
import { partLinkTools } from './link-pc.js';   // 0.9 SU.810b: a live link from a program that saves .3dm files
export const design = DI;
export const cost = COST;
export const photo = PHOTO;   // a function: await photo() gives the module
export const hydro = HYDRO;   // headless tools (tools/cli/headless/tools.mjs) share the same sizing code
import { t } from './i18n.js';

const r6 = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 1e6) / 1e6 : v ?? null);
export const PHOTO_PROPS = {
  path: { type: 'string', minLength: 1, maxLength: 1024, description: 'The picture (a PNG, a baseline JPEG or a TIFF) inside a folder you were given.' },
  mode: { type: 'string', enum: ['silhouette', 'lines'], default: 'silhouette', description: 'silhouette: a flat part as a dark (or light) shape on a plain ground, holes included. lines: a pen drawing of the outline.' },
  known_of: { type: 'string', enum: ['width', 'height', 'longest'], default: 'width', description: 'Which side of the shape known_mm is the length of.' },
  known_mm: { type: 'number', minimum: 0.01, maximum: 100000, description: 'The real length, in millimeters, of the side named by known_of. Needed unless mm_per_px is given.' },
  mm_per_px: { type: 'number', minimum: 0.0001, maximum: 1000, description: 'Millimetres per pixel, instead of known_mm.' },
  plane: { type: 'string', enum: ['front', 'top', 'right'], default: 'front', description: 'The base plane the sketch is drawn on.' },
  extrude: { type: 'number', minimum: 0, maximum: 10000, default: 0, description: 'Extrude the sketch by this many millimeters (0 = a sketch only).' },
  tolerance_px: { type: 'number', minimum: 0.5, maximum: 20, default: 1.5, description: 'How far, in pixels, the fitted lines and arcs may stray from the outline.' },
};
const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
export const EXPORT_KINDS = { stl: { ext: 'stl', mime: 'model/stl' }, '3mf': { ext: '3mf', mime: 'model/3mf' }, step: { ext: 'step', mime: 'model/step' },
  obj: { ext: 'obj', mime: 'model/obj' }, glb: { ext: 'glb', mime: 'model/gltf-binary' }, ply: { ext: 'ply', mime: 'application/octet-stream' },   // 0.14 MW.169 (export-mesh.js)
  usdz: { ext: 'usdz', mime: 'model/vnd.usdz+zip' }, usda: { ext: 'usda', mime: 'model/vnd.usda' }, usdc: { ext: 'usdc', mime: 'application/octet-stream' } };   // USD: 0.7 AS.6 (usd-partcraft.js, XF.8)
export const PARAM_SET_SCHEMA = obj({
  name: { type: 'string', minLength: 1, maxLength: 200, description: 'A parameter (variable) name, or a feature\'s number as params_list names it: "Extrude1.depth", "Sketch1.D2", "f3.depth".' },
  value: { type: ['number', 'string'], description: 'A number (mm, degrees), or for a variable an expression such as "wall * 2".' },
}, ['name', 'value']);

// ---------------------------------------------------------------- reading

/** The part in short: features by type, failing ones, parameters, configurations, material, the built solid. */
/** 0.15 MW.620: the unit the person sees (display only; every number here stays millimeters), the decimal places kept with it, and the part's box written in that unit. */
function partUnitFacts(part, s) {
  const su = part.sizeUnits, u = su ? { ...su } : null, pl = su && su.places !== undefined ? su.places : null;
  const out = { partUnit: su?.unit || 'mm', ...(su?.unit === 'own' ? { ownUnit: { name: su.name, mark: su.mark, mm: su.mm } } : {}), places: pl, partUnitNote: 'units says the numbers here are millimeters; partUnit is the unit the person sees and types in' };
  if (s?.bbox) {
    const mark = !su || su.unit === 'mm' ? ' mm' : su.unit === 'ftin' || su.style === 'fraction' ? '' : ' ' + (su.unit === 'own' ? su.mark : su.unit);
    const sh = (v) => (u ? PU.show(v, 'length', u) : pl !== null ? v.toFixed(pl) : String(r6(v))) + mark;
    out.sizeInPartUnit = [0, 1, 2].map((i) => sh(s.bbox.max[i] - s.bbox.min[i]));
  }
  return out;
}
export function describePart(part, regen) {
  const byType = {};
  for (const f of part.features) byType[f.type] = (byType[f.type] || 0) + 1;
  const failing = regen ? [...regen.results].filter(([, r]) => r.status === 'error').map(([id, r]) => ({ id, name: part.features.find((f) => f.id === id)?.name || id, message: r.message || r.error || null })) : [];
  const s = regen?.stats;
  return {
    name: part.name, units: 'mm', ...partUnitFacts(part, s), up: 'Y (exports turn it Z up)',
    features: part.features.length, built: builtCount(part), rolledBack: part.rollback !== null && part.rollback < part.features.length,
    byType, failing,
    parameters: part.params ? part.params.vars.length : 0, equations: part.params ? part.params.links.length : 0,
    guesses: guesses(part.params),   // 0.14 MW.127: parameters whose value is still a guess
    ...(part.params?.precise ? { precise: true, unsourced: unsourced(part.params) } : {}),   // 0.14 MW.541: Precise mode refuses a new value for these until a source is given
    configurations: part.configs ? { names: part.configs.rows.map((r) => r.name), active: part.configs.active ?? null } : null,
    material: part.material ? { name: part.material.name, density: part.material.density, densityUnit: 'g/cm³' } : null,
    solid: s ? { volume: r6(s.volume), area: r6(s.area), bodies: s.bodies, triangles: s.tris, bbox: { min: s.bbox.min.map(r6), max: s.bbox.max.map(r6) } } : null,
    kernel: regen?.exact ? 'exact' : 'mesh',
  };
}

/** Each feature: id, name, type (and its label), suppressed, after the rollback bar, its build status and message. */
export function featureRows(part, regen) {
  const n = builtCount(part);
  return part.features.map((f, i) => {
    const r = regen?.results?.get(f.id);
    return { id: f.id, name: f.name, type: f.type, label: FEATURE_LABELS[f.type] || f.type, suppressed: !!f.suppressed, rolledBack: i >= n,
      status: r ? r.status : i >= n ? 'rolled back' : 'not built', ...(r && (r.message || r.error) ? { message: r.message || r.error } : {}) };
  });
}

/** Variables (expression, value, note) and every number an equation can drive (key, label, value, its equation if driven). */
export function paramRows(part) {
  const p = part.params || emptyParams();
  const ev = evaluateVars(p);
  const variables = allVars(p).map((v) => ({ name: v.name, expr: v.expr, value: r6(ev.values.get(v.name)), ...(v.note ? { note: v.note } : {}), ...(v.from ? { from: { ...v.from } } : {}), ...(ev.errors.has(v.name) ? { error: ev.errors.get(v.name) } : {}) }));
  const numbers = [...partAdapter.targets(part)].map(([key, t]) => {
    const l = linkOf(part, key);
    return { key, label: t.label, value: r6(t.get()), kind: t.kind, ...(l ? { driven: l.expr } : {}) };
  });
  return { variables, numbers, guesses: guesses(p), precise: !!p.precise, unsourced: unsourced(p) };   // 0.14 MW.541
}

// ---------------------------------------------------------------- one change

/**
 * Set a variable (a number or an expression) or one of the part's numbers ("Extrude1.depth", "Sketch1.D2"), then apply
 * the equations. Mutates `part`; → {ok, kind, name|key, label, errors} or {ok: false, error}. Try it on a copy first.
 */
export function setParameter(part, name, value) {
  const p = part.params ? cloneParams(part.params) : emptyParams();
  const isVar = p.vars.some((v) => v.name === name);
  const key = isVar ? null : resolveTarget(part, name);
  if (isVar && isText(p.vars.find((v) => v.name === name))) {   // 0.16 MW.1149: a word or choice takes its text; a word is no number
    const r = setTextValue(p, name, String(value));
    if (!r.ok) return { ok: false, error: r.error };
    part.params = p;
    const applied = applyPartParams(part);
    return { ok: true, kind: 'variable', name, errors: applied.errors || [] };
  }
  if (isVar) {
    const r = setVar(p, name, String(value));
    if (!r.ok) return { ok: false, error: r.error };
    part.params = p;
    tidyParams(part);
    const applied = applyPartParams(part);
    return { ok: true, kind: 'variable', name, errors: applied.errors || [] };
  }
  if (!key) return { ok: false, error: 'There is no parameter or number "' + name + '". params_list shows the parameters and the numbers ("Extrude1.depth", "Sketch1.D2").' };
  const t = partAdapter.targets(part).get(key);
  const link = linkOf(part, key);
  if (link) return { ok: false, error: t.label + ' is driven by the equation "' + link.expr + '": set the parameters it uses instead.' };
  const v = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(v)) return { ok: false, error: t.label + ' takes a number.' };
  if ((t.min !== undefined && v < t.min) || (t.max !== undefined && v > t.max) || (t.integer && !Number.isInteger(v))) return { ok: false, error: t.label + ' must be ' + (t.integer ? 'a whole number ' : '') + 'between ' + t.min + ' and ' + t.max + '.' };
  const old = t.get();
  t.set(v);
  if (t.surface) {   // 0.16 MW.1749: a kept control point move shapes its surface again
    const r = partAdapter.afterApply(part, [key]);
    if (r.errors.length) return { ok: false, error: r.errors[0].message };
  }
  if (t.constraint) {
    const f = part.features.find((g) => g.id === t.feature);
    const s = solveSketch(f.sketch);
    if (!s.ok) { t.set(old); solveSketch(f.sketch); return { ok: false, error: f.name + ' cannot be solved with ' + t.label + ' = ' + v + '; nothing changed.' }; }
  }
  const applied = applyPartParams(part);
  return { ok: true, kind: 'number', key, label: t.label, errors: applied.errors || [] };
}

/** Mass properties of the built solid: volume, area, centre, inertia; mass when the part has a material. */
export function massOf(part, regen) {
  if (!regen?.mesh) throw new Error('The part has no solid yet.');
  const m = meshMass(regen.faceBody ? exportMesh(part, regen, { hidden: false }) : regen.mesh);   // reference bodies are not weighed
  const w = hasBodyMaterials(part) ? weighPart(part, regen) : null;   // MW.798: each body with its own density
  if (w?.own) {
    const rows = bodyRows(part, regen), all = rows.every((b) => b.material?.density > 0);
    const c = combineMass(rows.map((b) => placeMass(meshMass(b.mesh()), null, all ? b.material.density : 1000)));
    return {
      volume: r6(c.volume), volumeUnit: 'mm³', area: r6(c.area), areaUnit: 'mm²', centre: c.centre.map(r6), axes: 'model axes, Y up',
      material: null, mass: all ? r6(c.mass) : null, massUnit: 'g',
      bodies: rows.map((b) => ({ id: b.id, material: b.material?.name || null, volume: r6(b.volume), mass: b.material?.density > 0 ? r6(b.volume * b.material.density / 1000) : null })),
      inertia: c.tensor.map((row) => row.map(r6)), inertiaUnit: all ? 'g·mm² (about the center)' : 'mm⁵ (density 1; a body has no material)',
      note: 'Bodies with a material of their own are weighed with their own density. From the triangle mesh.',
    };
  }
  const rho = part.material && Number.isFinite(part.material.density) && part.material.density > 0 ? part.material.density / 1000 : null;   // g/cm³ → g/mm³
  const k = rho ?? 1;
  return {
    volume: r6(m.volume), volumeUnit: 'mm³', area: r6(m.area), areaUnit: 'mm²', centre: m.centre.map(r6), axes: 'model axes, Y up',
    material: part.material ? part.material.name : null, mass: rho ? r6(m.volume * rho) : null, massUnit: 'g',
    inertia: m.tensor.map((row) => row.map((v) => r6(v * k))), inertiaUnit: rho ? 'g·mm² (about the center)' : 'mm⁵ (density 1; the part has no material)',
    note: 'From the triangle mesh (the mesh kernel): curved faces are facets, so the volume is a little under a true curved solid\'s.',
  };
}

/** 0.14 MW.279: the tool as the window and the headless core (tools/cli/headless/tools.mjs) offer it. */
export const SLICE_TOOL = { name: 'slice_at', group: 'read', title: 'Outlines and area of a cut', description: 'Cut the built part with a plane at a height and return the outlines and area of the cut. The plane is top (XZ; height is Y), front (XY; height is Z) or right (YZ; height is X), or give a normal (and a point it passes through): the height is then measured from that point along the normal. Returns area, perimeter, pieces, holes, centroid, size and loops of [x, y] points in the plane\'s own coordinates (plane.x and plane.y give their directions; outer outlines counter-clockwise, holes clockwise). Millimeters. From the triangle mesh. Changes nothing.',
  inputSchema: obj({
    height: { type: 'number', minimum: -1e9, maximum: 1e9, description: 'Where to cut, in mm.' },
    plane: { type: 'string', enum: ['top', 'front', 'right'], default: 'top', description: 'A base plane; ignored when normal is given.' },
    normal: { type: 'array', minItems: 3, maxItems: 3, items: { type: 'number' }, description: 'Any other plane: its normal [x, y, z].' },
    point: { type: 'array', minItems: 3, maxItems: 3, items: { type: 'number' }, description: 'A point [x, y, z] the plane passes through at height 0 (default the origin).' },
    maxPoints: { type: 'integer', minimum: 12, maximum: 20000, default: 2000, description: 'Most outline points to return; longer outlines are thinned and the note says so.' },
  }, ['height']) };

/** 0.14 MW.279: the outlines and area of the built solid cut by a plane (slice-query.js, the Measure tool's Slice). */
export function sliceOf(part, regen, { plane = 'top', normal = null, point = null, height, maxPoints = 2000 } = {}) {
  if (!regen?.mesh) throw new Error('The part has no solid yet.');
  const r = slicePart(regen.faceBody ? exportMesh(part, regen, { hidden: false }) : regen.mesh, slicePlane({ plane, normal, point, height }));
  // thin long outlines to the limit asked (every k-th point, at least 3); the figures stay those of the full outlines
  const total = r.loops.reduce((n, l) => n + l.length, 0);
  const listed = r.loops.slice(0, Math.max(1, Math.floor(maxPoints / 3)));
  const k = Math.max(1, Math.ceil(total / maxPoints));
  const loops = listed.map((l) => { const step = Math.max(1, Math.min(k, Math.floor(l.length / 3))); return l.filter((p, i) => i % step === 0).map((p) => p.map(r6)); });
  const sent = loops.reduce((n, l) => n + l.length, 0);
  const notes = ['From the triangle mesh: curves are as fine as the mesh.'];
  if (sent < total) notes.push('The outlines were thinned to ' + sent + ' of ' + total + ' points' + (listed.length < r.loops.length ? ', and only the first ' + listed.length + ' of ' + r.loops.length + ' outlines are listed' : '') + '; area and perimeter are of the full outlines.');
  if (r.nudged) notes.push('The plane lies in a flat face: the cut was taken ' + Math.abs(r.nudged).toPrecision(3) + ' mm ' + (r.nudged < 0 ? 'below' : 'above') + ' it along the normal.');
  if (r.open) notes.push(r.open + ' outline(s) did not close and are left out of the figures.');
  return {
    units: 'mm, mm²; model Y up', height, plane: { normal: r.frame.n.map(r6), x: r.frame.u.map(r6), y: r.frame.v.map(r6), offset: r6(r.frame.c) },
    area: r6(r.area), perimeter: r6(r.perimeter), pieces: r.pieces, holes: r.holes, open: r.open,
    centroid: r.centroid ? r.centroid.map(r6) : null, size: r.size.map(r6), loops, note: notes.join(' '),
  };
}

/** The built solid as a file: STL, 3MF, an exact STEP (AP242, or AP214 with opts.schema; facets only if the exact writer cannot write the solid), or OpenUSD (.usdz/.usda/.usdc, needs `part` for its name,
 *  material and mass), as File › Export writes them. Async: the USD writer is loaded only when asked for. */
export async function exportBytes(regen, kind, name = 'part', part = null, opts = {}) {
  if (!regen?.mesh) throw new Error('The part has no solid to export.');
  if (part && regen.faceBody) regen = exportRegen(part, regen, { hidden: false });   // MW.248: reference bodies stay out
  if (kind === 'usdz' || kind === 'usda' || kind === 'usdc') {
    const { partUsd } = await import('./usd-partcraft.js');
    const r = partUsd(part || { name }, regen, { format: kind, name: name + '.' + kind });
    return { bytes: typeof r.data === 'string' ? new TextEncoder().encode(r.data) : r.data, ...EXPORT_KINDS[kind] };
  }
  if (kind === 'obj' || kind === 'glb' || kind === 'ply') {   // 0.14 MW.169: one object, one color, so an OBJ is never a zip here
    const { partScene, writeMesh } = await import('./export-mesh.js');
    return { bytes: writeMesh(kind, partScene(part, regen.mesh, name), name).data, ...EXPORT_KINDS[kind] };
  }
  if (kind === 'stl') return { bytes: stlBinary(regen.mesh, name), ...EXPORT_KINDS.stl };
  if (kind === '3mf') { const { threeMfObjects, propsOf } = await import('./export-mesh.js'); return { bytes: threeMf(regen.mesh, name, { objects: threeMfObjects(part, regen, regen.mesh, name), props: propsOf(part) }), ...EXPORT_KINDS['3mf'] }; }   // 0.14 MW.319
  if (kind === 'step') {   // FX.1024: the exact writer File › Export uses (true planes, cylinders, cones, spheres, tori); facets only as the stated fallback
    const schema = opts.schema === 'AP214' || opts.schema === 'AP203' ? opts.schema : 'AP242';
    try {
      const SE = await import('./step-exact.js');
      const o = SE.stepExact(regen, (part && part.name) || name, { schema, segments: (part && part.resolution) || 64, material: part?.material });
      const c = o.counts;
      return { bytes: new TextEncoder().encode(inStepUnit(o.text, part)), ...EXPORT_KINDS.step, schema, faces: { total: c.faces, exact: c.exact, faceted: c.faceted, cylinders: c.cylinder, cones: c.cone, spheres: c.sphere, tori: c.torus },
        note: 'Exact STEP (' + schema + '): ' + c.faces + ' faces, ' + c.exact + ' exact (' + c.plane + ' planes, ' + c.cylinder + ' cylinders, ' + c.cone + ' cones, ' + c.sphere + ' spheres, ' + c.torus + ' tori), ' + c.faceted + ' faceted.' };
    } catch (e) {
      const s = stepFaceted(regen.mesh, name, { schema });
      return { bytes: new TextEncoder().encode(inStepUnit(s.text, part)), ...EXPORT_KINDS.step, schema, faces: { total: s.counts.faces, exact: 0, faceted: s.counts.faces },
        note: 'Faceted STEP (' + s.counts.faces + ' triangles as faces): the exact writer could not write this solid (' + String((e && e.message) || e).slice(0, 160) + ').' };
    }
  }
  throw new Error('Formats: stl, 3mf, step, obj, glb, ply, usdz, usda, usdc.');
}

/** What a script sees as `part` (the Script workspace's own shape) and its parameters by name. */
export function scriptPart(part, regen) {
  const m = regen?.mesh;
  const model = m && m.positions && m.indices ? { t: 'model', source: 'part', ref: String(part.name || 'Part').slice(0, 120), mesh: { t: 'mesh', kind: 'tri', nodes: Float64Array.from(m.positions), elems: Int32Array.from(m.indices) } } : null;
  const params = {};
  if (part.params) for (const [k, v] of evaluateVars(part.params).values) if (Number.isFinite(v)) params[k] = v;
  return { model, params };
}

// ---------------------------------------------------------------- 0.7 AS.6: a manual exported (Illustrate, TP.12)

/** The manual's words in the reader's language: the parts-list columns, the instructions' fixed words, the viewer's (as ws-illustrate.js). */
const columnLabel = (c) => (c.startsWith('prop:') ? c.slice(5) : t('illustrate.col.' + c.replace(/[A-Z]/g, (x) => '-' + x.toLowerCase())));
const docWords = () => ({
  page: (n, total) => t('illustrate.doc.page', { n, total }), step: (n) => t('illustrate.doc.step', { n }), warning: t('illustrate.doc.warning'),
  parts: t('illustrate.doc.parts'), tools: t('illustrate.doc.tools'), partsList: t('illustrate.doc.parts_list'), coverLine: (s, p) => t('illustrate.doc.cover_line', { steps: s, parts: p }),
});
const viewerWords = () => ({ views: t('illustrate.viewer.views'), parts: t('illustrate.viewer.parts'), play: t('illustrate.anim.play'), pause: t('illustrate.anim.pause'),
  time: t('illustrate.anim.time'), model: t('illustrate.viewer.model'), noWebgl: t('illustrate.viewer.no_webgl'), scene: t('illustrate.export.scene_name') });
const safeName = (s) => String(s).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Manual';
export const ILLUSTRATE_SCHEMA = obj({
  as: { type: 'string', enum: ['pdf', 'svg', 'html'], description: 'pdf (default), svg (one file per page) or html (views: the interactive 3D file that opens offline in a browser; instructions: the instructions as a web page).' },
  what: { type: 'string', enum: ['views', 'instructions'], default: 'views', description: 'views: the manual\'s saved views as line art (as Export writes them); instructions: the step-by-step document (as Instructions › Save writes it; pdf or html).' },
  view: { anyOf: [{ type: 'string', minLength: 1, maxLength: 200 }, { type: 'integer', minimum: 1 }], description: 'One saved view (its name, or its number from 1); default every view (the scene when the manual has none).' },
  paper: { type: 'string', enum: ['a4', 'a3', 'letter', 'tabloid'], default: 'a4', description: 'Paper size (default a4).' },
  layout: { type: 'string', enum: ['pages', 'sheet'], default: 'pages', description: 'pages: a page per view; sheet: every view on one sheet.' },
  hidden: { type: 'string', enum: ['dashed', 'off'], default: 'dashed', description: 'Hidden lines dashed or left out.' },
  fills: { type: 'string', enum: ['auto', 'none', 'flat', 'shaded'], default: 'auto', description: 'Fill style of the line art: auto, none, flat or shaded (default auto).' },
});

/**
 * A manual ({m, meshes}: illustrate/manual.js readManual) as files, through the Illustrate workspace's own writers: line art
 * (illustrate/lineart.js) on sheets → PDF (illustrate/pdf.js) or SVG (illustrate/svg.js); the instructions (illustrate/instructions.js);
 * the interactive 3D file (illustrate/viewer-data.js). `loadSource(b)` gives the viewer's module sources (viewer-data.js BUNDLE: own
 * files of illustrate/, three.js files) and `licence` three.js's notice: the page fetches them, the headless core reads them from disk.
 * → { files: [{name, bytes, mime}], pages, notes }
 */
export async function illustrateFiles(m, meshes, { as = 'pdf', what = 'views', view = null, paper = 'a4', layout = 'pages', hidden = 'dashed', fills = 'auto', lang = 'en', loadSource = null, licence = '', signal = null, progress = null } = {}) {
  const enc = (x) => new TextEncoder().encode(x);
  const notes = [];
  const say = (r) => { if (r.missing) notes.push(r.missing + ' characters the PDF font lacks were printed as "?".'); if (r.skipped) notes.push(r.skipped + ' pictures could not be placed.'); };
  if (what === 'instructions') {
    if (!m.instructions?.steps?.length) throw new Error('This manual has no instructions yet (Instructions › Start in the Illustrate workspace).');
    if (as === 'svg') throw new Error('Instructions are written as pdf or html.');
    const IN = await import('./illustrate/instructions.js');
    const name = safeName(m.instructions.title || m.name);
    if (as === 'html') {
      const SVG = await import('./illustrate/svg.js');
      return { files: [{ name: name + '.html', bytes: enc(IN.html(m, meshes, { words: docWords(), labels: columnLabel, svgText: SVG.svgText, lang })), mime: 'text/html' }], pages: null, notes };
    }
    const PDF = await import('./illustrate/pdf.js');
    const pages = IN.pages(m, meshes, { words: docWords(), labels: columnLabel });
    const r = await PDF.toPdf(pages, { title: m.instructions.title || m.name });
    say(r);
    return { files: [{ name: name + '.pdf', bytes: r.bytes, mime: 'application/pdf' }], pages: pages.length, notes };
  }
  const base = safeName(m.name);
  if (as === 'html') {
    if (!loadSource) throw new Error('The interactive file needs the viewer\'s modules, which this copy of the tools cannot read.');
    const VD = await import('./illustrate/viewer-data.js');
    const modules = await VD.bundleModules(loadSource);
    const data = VD.viewerData(m, meshes, { words: viewerWords(), labels: columnLabel });
    return { files: [{ name: base + '.html', bytes: enc(VD.viewerHtml({ title: m.name, lang, modules, data, licence })), mime: 'text/html' }], pages: null, notes };
  }
  // the views to export, as ws-illustrate.js exportTargets: one saved view, or every one (the scene when there are none)
  let targets;
  if (view !== null && view !== undefined) {
    const v = typeof view === 'number' ? m.views[view - 1] : m.views.find((x) => x.name.toLowerCase() === String(view).toLowerCase());
    if (!v) throw new Error('No view ' + JSON.stringify(view) + '. Views: ' + (m.views.map((x) => x.name).join(', ') || 'none') + '.');
    targets = [{ name: v.name, view: v }];
  } else targets = m.views.length ? m.views.map((v) => ({ name: v.name, view: v })) : (m.scene ? [{ name: t('illustrate.export.scene_name'), view: m.scene }] : []);
  if (!targets.length) throw new Error('This manual has no views to export.');
  const [LA, PDF, SVG] = await Promise.all([import('./illustrate/lineart.js'), import('./illustrate/pdf.js'), import('./illustrate/svg.js')]);
  const [pw, ph] = LA.PAPERS[paper] || LA.PAPERS.a4;
  const W = Math.max(pw, ph), H = Math.min(pw, ph);
  const art = (x, w, h) => LA.lineArt(m, meshes, x.view, { W: w, H: h, hidden, fills, labels: columnLabel });
  const sheetMode = layout === 'sheet' && targets.length > 1;
  // AC.24: one page per view, each a line-art pass over the whole model: a long export says how far it is (progress) and stops when the assistant cancels (signal)
  const pause = () => new Promise((r) => setTimeout(r, 0));
  const pages = [];
  if (sheetMode) pages.push(LA.sheet({ paper, title: m.name, views: targets.map((x) => ({ art: art(x, 180, 120), caption: x.name })) }));
  else for (let k = 0; k < targets.length; k++) {
    if (signal) signal.throwIfAborted();
    pages.push(LA.sheet({ paper, title: m.name, views: [{ art: art(targets[k], W - 28, H - 40), caption: targets[k].name }] }));
    if (progress) { progress(k + 1, targets.length, 'View ' + (k + 1) + ' of ' + targets.length + ': ' + targets[k].name); await pause(); }
  }
  if (signal) signal.throwIfAborted();
  if (as === 'svg') {
    return { files: pages.map((p, k) => ({ name: base + ' - ' + safeName(sheetMode ? t('illustrate.export.sheet_name') : targets[k].name) + '.svg', bytes: enc(SVG.svgText(p, { title: m.name, background: '#ffffff' })), mime: 'image/svg+xml' })), pages: pages.length, notes };
  }
  const r = await PDF.toPdf(pages, { title: m.name });
  say(r);
  return { files: [{ name: base + (targets.length === 1 ? ' - ' + safeName(targets[0].name) : '') + '.pdf', bytes: r.bytes, mime: 'application/pdf' }], pages: pages.length, notes };
}

// ---------------------------------------------------------------- the live tools

const PATH = { type: 'string', minLength: 1, maxLength: 4096, description: 'Studio: a file inside the folders the person allowed (Settings › Assistants › Folders); without it the file downloads as the app\'s own Export does.' };
const SCRIPT_SCHEMA = obj({ source: { type: 'string', minLength: 1, maxLength: 1000000, description: 'The script source (use path instead to run a file).' }, path: { ...PATH, description: 'Studio: a .craft, .lua, .py or .ts file inside the allowed folders.' },
  language: { type: 'string', enum: ['craft', 'lua', 'python', 'ts'], description: 'craft (CraftScript), lua, python or ts (TypeScript).' }, budget: { type: 'number', minimum: 1e3, maximum: 1e11, default: 2e9, description: 'Most steps the script may take.' } });

/**
 * Register PartCraft's live tools. `app` = {part(), regen(), mode(), commit(label, fn) (one undo step + rebuild),
 * built() (a promise: the rebuild is done), savePart(), download(bytes, name, mime), computeWorker(modules, opts),
 * view() (view3d.js), asm(), asmBuilt(), asmBuilds(), asmPlace(), manifold() (MW.253: the picture and the assembly tools),
 * fileBase(), undo() (the app's own Ctrl+Z), lastUndo() (its label)}.
 */
export function installAgents(app) {
  const roundNumbers = (v) => JSON.parse(JSON.stringify(v, (k, x) => (typeof x === 'number' ? +x.toFixed(6) : x)));   // 0.14 MW.214: for the text an assistant reads
  const H = getHost({ app: 'partcraft' });
  const C = H.control, F = C.files;
  const PREFIX = 'Assistant: ';
  const T = (d) => C.tool(d);
  const partMode = () => { if (app.mode() === 'assembly') throw new Error('An assembly is open; the PartCraft tools work on a part.'); };
  const out = async (bytes, name, mime, a) => {
    if (a.path) { if (!F.available) throw new Error('File paths work only in CadCraft Studio (the desktop app).'); return { path: await F.write(a.path, bytes, { overwrite: a.overwrite }) }; }
    app.download(bytes, name, mime);
    return { downloaded: name };
  };
  if (app.uiHooks) C.configure({ ui: app.uiHooks });   // ui_run / ui_type / ui_screenshot (host.js): the sketch's own Line, and a fresh draw before a picture
  C.configure({
    title: 'PartCraft',
    rollback: undoRollback(async () => { app.undo(); await app.built(); }),   // previews of edit tools (AI-CONNECT-SPEC § 2.3)
    document: () => (app.part().name ? app.part().name + '.partcraft.json' : null),
    info: () => ({ part: app.part().name, features: app.part().features.length, mode: app.mode() }),
  });
  // PY.1: host.control.step(label, fn): every edit fn makes is one undo step. PartCraft's history is snapshots, each step holds the state before it, so the oldest step of the run is kept and the newer ones dropped.
  C.configure({ undo: async (label, fn) => { const d0 = app.undoDepth(), a0 = app.asmUndoDepth ? app.asmUndoDepth() : 0, m0 = app.illustrate?.mark() /* MW.861 */; try { return await fn(); } finally { try { await app.built(); } catch { /* the run's own error is the one to report */ } for (let n = app.undoDepth() - d0; n > 1; n--) app.foldUndo(); if (app.undoDepth() > d0 && app.relabelUndo) app.relabelUndo(label); if (app.asmSquashUndo && app.mode() === 'assembly' && app.asmUndoDepth() > a0) app.asmSquashUndo(app.asmUndoDepth() - a0, label);   /* MW.67: a run's assembly edits are one step too */ if (m0) app.illustrate.fold(m0, label);   /* MW.861: and its animation changes */ } } });   // PY.2: the folded step reads as the script
  T({ name: 'app_info', group: 'read', title: 'About this window', description: 'PartCraft\'s window: the part open, its feature count, the mode (model, sketch, drawing, assembly), the design kind (part, assembly, or both) and the permissions the person allowed.',
    run: async () => ({ app: 'partcraft', allowed: C.groups, part: app.part().name, features: app.part().features.length, mode: app.mode(), designKind: app.designKind?.() || null }) });
  T({ name: 'part_describe', group: 'read', untrusted: true, title: 'Describe the part', description: 'The part: features by type, failing ones, parameters and equations, configurations, material, and the built solid (volume mm³, area, bodies, bounding box; model Y up).',
    run: async () => { partMode(); await app.built(); return describePart(app.part(), app.regen()); } });
  T({ name: 'open_report_get', group: 'read', untrusted: true, title: 'The Open report', description: 'The Open report kept with the part: for a file that came from another program, its format and version, what was read (counts), what was left out and why, the check of the result (closed or open bodies, open edges, flipped faces, size), and each error, warning and note. Text in it comes from the file. null when the part was not opened from such a file. Changes nothing.',
    run: async () => { partMode(); return app.part().openReport || null; } });
  // 0.14 MW.214: the person's selection, the same list the Ask box sends (ask-selection.js)
  T({ name: 'selection_get', group: 'read', untrusted: true, title: 'What is selected', description: 'What the person has selected in the part now, up to 20 things (more counts the rest): features, faces, edges, points, bodies. A face or edge has ref (what the editing tools take, found again after a rebuild), handle (good until the next edit), of (its feature) and facts in mm (face: type, area, normal or axis, radius; edge: type, length, radius, end points; fromFacets: measured on the triangles). Labels are names from the file. Nothing is listed in an assembly. Changes nothing.',
    run: async () => { partMode(); await app.built(); const s = app.selection?.() || { items: [], more: 0 }; const pk = new Set((app.pinned?.().items || []).filter((x) => !x.lost).map((x) => x.kind + ':' + (x.handle || x.id))); return { units: 'mm', selection: roundNumbers(s.items.map((x) => ({ ...x, pinned: pk.has(x.kind + ':' + (x.handle || x.id)) }))), more: s.more }; } });
  T({ name: 'selection_pinned', group: 'read', untrusted: true, title: 'The pinned set', description: 'The faces, edges and points the person pinned as your working set; they stay when the selection changes. Each has ref (what the editing tools take), handle (good until the next edit), facts in mm, and pinned: true. lost: true means its face or edge is gone after a rebuild. Changes nothing.',
    run: async () => { partMode(); await app.built(); const s = app.pinned?.() || { items: [], lost: 0 }; return { units: 'mm', pinned: roundNumbers(s.items), lost: s.lost }; } });
  T({ name: 'measure_last', group: 'read', untrusted: true, title: 'The measurement sent', description: 'The measurement the person sent to you from the Measure card with Send to the assistant: rows of [what, value] as the card shows them (the picks it was taken between, then the distance, angle or mass values, in the units the card shows), the file and the time it was sent. null when none was sent in this session. Changes nothing.',
    run: async () => { partMode(); const m = app.measurement?.() || null; return m ? { measurement: m } : { measurement: null }; } });
  T({ name: 'note_picture', group: 'read', untrusted: true, title: 'The picture on a note', description: 'The picture of the 3D view that was kept on a note when it was written (notes_list marks these with has_picture): a small JPEG, as the view stood then. When the person drew on it (marked: true: pen strokes, arrows, circles or boxes in red, yellow, blue or black) the marks are drawn into the picture: look there for the place they mean. Give the note id or number. Changes nothing.',
    inputSchema: obj({ id: { description: 'The note id or number from notes_list.', type: ['string', 'integer'] } }, ['id']),
    run: async (a) => {
      partMode();
      const n = (app.part().notes || []).find((x) => x.id === a.id || x.n === a.id || String(x.n) === String(a.id));
      if (!n) throw new Error('No note ' + String(a.id).slice(0, 40) + '.');
      if (!n.pic) throw new Error('Note ' + n.n + ' has no picture. The person ticks Keep a picture of the view when writing a note.');
      const marked = !!n.marks?.length;   // 0.15 MW.700: the drawing is put on the picture here; the note keeps the two apart
      const shown = marked ? await renderMarked(n.pic, n.marks) : n.pic;
      return toolResult([{ type: 'image', data: shown.replace(/^data:image\/jpeg;base64,/, ''), mimeType: 'image/jpeg' }], { note: n.id, number: n.n, ...(marked ? { marked: true } : {}) });
    } });
  // 0.14 MW.253: look, measure and read an assembly. All read: no undo step, the person's view and selection stay.
  T({ name: 'view_screenshot', group: 'read', title: 'Picture of the view', description: 'A PNG of the 3D view as shown (up to 1600 px on the long side), of a part or an assembly. view draws it from one side, fitted, without moving the person\'s view. section cuts the model for this picture only; labels writes the body or part names on it and lists the hidden ones. Not a picture of a drawing sheet.', untrusted: true,
    inputSchema: obj({ maxSize: { description: 'Longest side of the picture in pixels (200 to 1600; default 1200).', type: 'integer', minimum: 200, maximum: 1600, default: 1200 },
      view: { description: 'Look from this side instead of the view as it is (model Y up: top looks down the Y axis, front looks along -Z).', type: 'string', enum: ['front', 'back', 'left', 'right', 'top', 'bottom', 'iso'] }, ...SHOT_PROPS }),
    run: async (a) => {
      const view = app.view && app.view();
      if (!view || typeof document === 'undefined') throw new Error('No view to take a picture of.');
      if (app.mode() === 'drawing') throw new Error('A drawing sheet is open; the picture is of the 3D view. Ask the person to leave the drawing.');
      if (a.view && app.mode() === 'sketch') throw new Error('A sketch is being edited, so the view cannot be turned. Leave view out for the picture as shown.');
      await (app.mode() === 'assembly' ? app.asmBuilt() : app.built());
      const { canvas: shot, info } = screenshot(app, view, a);
      const names = info.labels?.length || info.hidden?.length;   // 0.15 MW.744: a picture's reply is not marked by the host, so the note about names from the file goes with it
      return toolResult([{ type: 'image', data: shot.toDataURL('image/png').replace(/^data:image\/png;base64,/, ''), mimeType: 'image/png' }, ...(names ? [{ type: 'text', text: UNTRUSTED_NOTE }] : [])], info);
    } });
  T({ ...PICK_RAY_TOOL, run: async (a) => { partMode(); return pickRay(app, a); } });   // 0.15 MW.744
  for (const d of LOOK_TOOLS) {
    T({ name: d.name, group: d.group, title: d.title, description: d.description, inputSchema: d.inputSchema, untrusted: d.untrusted,
      run: async (a) => d.exec({ check: partMode, built: () => app.built(), regen: () => app.regen() }, a) });
  }
  const assembly = async () => {
    if (app.mode() !== 'assembly' || !app.asm()) throw new Error('Not an assembly: a part is open. This tool works on an assembly.');
    await app.asmBuilt();
    return app.asm();
  };
  T({ name: 'assembly_describe', group: 'read', untrusted: true, title: 'Describe the assembly', description: 'The open assembly: its part definitions (name, where it came from, how many copies), every placed part (name, position in mm, turn as one angle about an axis, fixed, placed by joints or free), the joints (type, the two parts, the values and limits), couplings, rigid groups (parts locked together: they move as one, joints between two of them are held by the group) and named states. Names come from the file. Changes nothing.',
    inputSchema: obj({ offset: { description: 'How many parts and joints to skip, for paging (default 0).', type: 'integer', minimum: 0, default: 0 }, limit: { description: 'Most parts and joints to return in one call.', type: 'integer', minimum: 1, maximum: 1000, default: 200 } }),
    run: async (a) => { const asm = await assembly(); return LOOK.describeAssembly(asm, app.asmPlace(), a); } });
  T({ name: 'assembly_clashes', group: 'read', untrusted: true, title: 'Which parts clash', description: 'The pairs of parts of the open assembly that run into each other, with the shared volume in mm³ and the kind (overlap, thread depth mismatch, thread fit), and the pairs that only touch: the app\'s own Clash check, with the pairs and kinds the person hid left out (hiddenByFilters counts them). It checks the parts where they stand now, not through a motion. Changes nothing.',
    inputSchema: obj({ limit: { description: 'Most pairs to list of each sort.', type: 'integer', minimum: 1, maximum: 2000, default: 500 } }),
    run: async (a) => { const asm = await assembly(); return LOOK.assemblyClashes(asm, app.asmBuilds(), app.asmPlace()?.world, app.manifold(), a); } });
  T({ name: 'assembly_clearance', group: 'read', untrusted: true, title: 'Which parts come too close', description: 'The pairs of parts of the open assembly that are closer than a gap without touching, tightest first, with the distance in mm and the two closest points: the app\'s own Clearance check. Pairs that touch or overlap are listed apart (see assembly_clashes); pairs the person hid are left out (hiddenByFilters counts them). It checks the parts where they stand now. Changes nothing.',
    inputSchema: obj({ gap: { description: 'List pairs closer than this many mm (default: the gap saved with the assembly, 0.3 when none).', type: 'number', exclusiveMinimum: 0, maximum: 10000 }, chosen: { description: 'Check only the pairs the person chose, each against its own gap.', type: 'boolean', default: false }, limit: { description: 'Most pairs to list of each sort.', type: 'integer', minimum: 1, maximum: 2000, default: 500 } }),
    run: async (a) => { const asm = await assembly(); return LOOK.assemblyClearance(asm, app.asmBuilds(), app.asmPlace()?.world, app.manifold(), a); } });
  T({ name: 'assembly_near', group: 'read', untrusted: true, title: 'Which parts are near a part', description: 'Every other part of the open assembly within a distance of one part, nearest first, with the gap in mm between the surfaces and the two closest points (the first on the given part): the app\'s Find nearby, a question put to the Clearance check, so the numbers are the same. Parts that touch or overlap come first with touching true and distance 0. Hidden parts are left out unless includeHidden. Changes nothing.',
    inputSchema: obj({ part: { description: 'The placed part: its id or its name (assembly_describe lists them).', type: ['string', 'number'] }, distance: { description: 'List parts within this many mm of it.', type: 'number', exclusiveMinimum: 0, maximum: 10000 }, includeHidden: { description: 'Also look at hidden parts.', type: 'boolean', default: false }, limit: { description: 'Most parts to list.', type: 'integer', minimum: 1, maximum: 2000, default: 500 } }, ['part', 'distance']),
    run: async (a) => { const asm = await assembly(); return LOOK.assemblyNear(asm, app.asmBuilds(), app.asmPlace()?.world, app.manifold(), a); } });
  T({ name: 'assembly_measure', group: 'read', untrusted: true, title: 'Measure between two parts', description: 'Measure in the open assembly, between things of two placed parts, as measure does in a part. a and b are each { part, thing }: part is a placed part\'s id or name, thing a face or edge of it (a name or handle from its faces_list and edges_list) or [x, y, z] in that part\'s own coordinates; a side may also be [x, y, z] in assembly coordinates. With both: the least distance and the two closest points, the angle between two flat faces (between their outward normals, 0 to 180 degrees), and planeGap only when the two faces are parallel. Leave thing out on both sides for the least distance between the two whole parts (the figure the Clearance check lists for the pair); leave thing out on one side for the distance from a thing to the whole other part. With a alone: its size where the part stands. Points, directions and boxes are in assembly coordinates; hidden parts are measured too and the answer says so. Millimeters and degrees. Changes nothing, selects nothing.',
    inputSchema: obj({ a: { type: ['object', 'array'], maxItems: 3, items: { type: 'number' }, description: 'First side: { part, thing? } or [x, y, z] in assembly coordinates.' }, b: { type: ['object', 'array'], maxItems: 3, items: { type: 'number' }, description: 'Second side, the same ways. Leave it out to size a alone.' } }, ['a']),
    run: async (x) => {
      if (app.mode() !== 'assembly' || !app.asm()) throw new Error('Not an assembly: a part is open. Use measure for a part; this tool measures between parts of an assembly.');
      const asm = await assembly();
      return LOOK.assemblyMeasure(asm, app.asmBuilds(), app.asmPlace()?.world, x.a, x.b);
    } });
  // 0.14 MW.366: make, change and dissolve a Rigid group (group-tools.js): one undo step, the assembly rebuilds
  if (app.commitAsm) {
    const GT = { prefix: PREFIX, asm: () => assembly(), liveAsm: () => app.asm(), world: () => app.asmPlace()?.world || null, commit: (l, fn) => app.commitAsm(l, fn),
      rebuild: () => app.asmBuilt() };
    for (const d of GROUP_TOOLS) T({ ...d, run: (a) => d.exec(GT, a) });
    const BT = { ...GT, builds: () => app.asmBuilds() };   // 0.14 MW.373
    for (const d of BOM_TOOLS) T({ ...d, run: (a = {}) => d.exec(BT, a) });
    for (const d of POSE_TOOLS) T({ ...d, run: (a = {}) => d.exec(BT, a), preview: (a = {}) => d.preview(BT, a) });   // 0.14 MW.455
    const MT = { ...BT, manifold: () => app.manifold(), show: app.motionShow };   // 0.15 MW.67
    for (const d of MOTION_TOOLS) T({ ...d, run: (a = {}) => d.exec(MT, a), ...(d.preview ? { preview: (a = {}) => d.preview(MT, a) } : {}) });
    if (app.illustrate) {   // 0.15 MW.861
      const AT = { asm: () => assembly(), desk: app.illustrate, motionVideo: app.motionVideo, fileBase: () => app.asm()?.name || app.fileBase(), canPath: !!F.available, save: (bytes, name, mime, a) => out(bytes, name, mime, a) };
      for (const d of ANIM_TOOLS) T({ ...d, run: (a = {}) => d.exec(AT, a) });
    }
    if (app.partLinks) { const LT = { links: () => app.partLinks(), asm: () => app.asm() }; for (const d of LINK_TOOLS) T({ ...d, run: (a = {}) => { if (app.mode() !== 'assembly' || !app.asm()) throw new Error('Open an assembly first.'); return d.exec(LT, a); } }); }   // 0.14 MW.359
  }
  // features_list and the history / parameter / configuration tools: feature-edit.js (PY.2), the same code the headless CLI runs
  T({ name: 'params_list', group: 'read', untrusted: true, title: 'List parameters', description: 'The part\'s parameters (name, expression, value, and where the value came from when recorded; guesses lists those still guessed) and every number an equation can drive (key, label such as "Extrude1 depth", value, the equation when driven).',
    run: async () => { partMode(); return paramRows(app.part()); } });
  T({ name: 'mass_properties', group: 'read', title: 'Mass properties', description: 'Volume, surface area, center of mass and the inertia tensor about it; the mass when the part has a material. From the triangle mesh.',
    run: async () => { partMode(); await app.built(); return massOf(app.part(), app.regen()); } });
  T({ ...SLICE_TOOL,   // 0.14 MW.279
    run: async (a) => { partMode(); await app.built(); return sliceOf(app.part(), app.regen(), a); } });
  // 0.14 MW.129: the Design study block's Sensitivity, for a script or an assistant. It rebuilds copies; the part is not touched.
  T({ name: 'parameter_sensitivity', group: 'read', untrusted: true, title: 'Which sizes matter', description: 'How much the volume, mass, surface area, center of mass, principal moments and bounding sizes change per unit of each free parameter, measured by rebuilding the part with the parameter a little larger and a little smaller (0.1% of its value, at least 0.001 mm or 0.001°; a count by 1). Measured differences from the triangle mesh, not exact derivatives. rate is null where the rebuild failed or the two sides disagree (smooth false). Parameters that follow others are listed in skipped. Changes nothing.',
    inputSchema: obj({ names: { type: 'array', maxItems: 500, items: { type: 'string', minLength: 1, maxLength: 60 }, description: 'Only these parameters (default: every free one).' }, step: { type: 'number', exclusiveMinimum: 0, maximum: 1e6, description: 'The change to make, in the parameter\'s own unit (counts still step by 1).' } }),
    run: async (a = {}) => {
      partMode(); await app.built();
      const { runSensitivity, sensitivityUnit } = await import('./study-run.js');
      const r = await runSensitivity({ part: app.part(), buildPart: app.buildPart, names: a.names?.length ? a.names : null, step: a.step ?? null });
      return { units: Object.fromEntries(r.metrics.map((k) => [k, sensitivityUnit(k, r.material)])), axes: 'model axes, Y up', material: r.material, now: r.base, parameters: r.rows, skipped: r.skipped, failingFeatures: r.broken };
    } });
  // ---- Break it (0.8 EG.31): what gives way first. Runs the part's own Simulation study; changes nothing, so no preview or undo step ----
  T({ name: 'break_run', group: 'read', title: 'What breaks first', description: 'Scale the loads of the part\'s Simulation study until it gives way: returns the load factor to first yield (and where, in mm) and to buckling, worst first. A factor under 1 means it gives way as loaded. Linear study with tetrahedral elements at the study\'s element size; all loads scale together. Changes nothing. Add supports and loads in the Simulation workspace first.',
    inputSchema: obj({}),
    outputSchema: obj({ first: { type: ['object', 'null'], description: 'What gives way first: kind (yield | buckling), factor, failing.' }, findings: { type: 'array', description: 'Worst first: kind, factor (load factor to failure), util (1/factor), failing, where ({at:[x,y,z]} for yield), what (peak stress and yield, MPa).' }, notes: { type: 'array', items: { type: 'string' } }, elementSize: { type: 'number', description: 'Element size used, mm.' } }),
    run: async () => {
      partMode(); await app.built();
      const part = app.part(), st = part.studies && part.studies.simulation;
      if (!st) throw new ToolError('no_study', 'The part has no Simulation study.', { next: ['Open the Simulation workspace, add a support and a load, then call break_run again.'] });
      const w = app.computeWorker(['sim-worker.js', 'thermal-worker.js', 'tet-worker.js'], { name: 'PartCraft break it', threads: true });
      try {
        const solve = async (job) => { const tr = [job.mesh.positions.buffer, job.mesh.indices.buffer]; if (job.mesh.triFace) tr.push(job.mesh.triFace.buffer); return w.call('tetSolve', job, { transfer: tr }); };
        const r = await BRK.breakPart({ st, regen: app.regen(), env: (part.studies && part.studies.environment) || null, solve });
        if (!r.ok) throw new ToolError('not_ready', r.problems[0] || 'The study cannot be solved yet.', { next: ['Fix what the Simulation panel lists (supports, loads, faces), then call break_run again.'] });
        const row = (f) => ({ kind: f.kind, factor: r6(f.factor), util: r6(f.util), failing: f.failing, where: f.where || null, what: f.what || {} });
        return { first: r.first ? { kind: r.first.kind, factor: r6(r.first.factor), failing: r.first.failing } : null, findings: r.findings.map(row), notes: r.notes, elementSize: r6(r.h) };
      } finally { try { w.terminate(); } catch (e) { /* already gone */ } }
    } });
  // ---- describe it, get it (0.8 EG.75): pick a generator, size it from loads and material, stress-check it, return the checked part ----
  T({ name: 'generators_list', group: 'read', title: 'List generators', description: 'The generators that can make a part from a need: the ones sized here by hand formulas (bracket, shaft) and the Engineer workspace scripts (heat exchanger, manifold, lattice beam, gyroid block). Returns each id, what it needs and what it makes. Use generators_find to pick one from words.',
    run: async () => ({ generators: DI.listGenerators() }) });
  T({ name: 'generators_find', group: 'read', title: 'Find a generator', description: 'Rank the generators for a need written in words ("bracket holding 20 pounds at 6 inches"). Matches words, not meaning: no trained model. Returns the candidates with the words that matched; an empty list means none fits.',
    inputSchema: obj({ text: { type: 'string', maxLength: 500, description: 'The need in plain words.' }, load: { type: 'string', maxLength: 60, description: 'Optional load kind: point-force-at-distance, torque, bending-and-torque, heat-duty.' } }),
    run: async (a) => ({ picks: DI.findGenerators(a) }) });
  const designRun = (fn) => async (a) => { try { return await fn(a); } catch (e) { if (e instanceof DI.DesignError) throw new ToolError(e.code, e.message, { next: e.next }); throw e; } };
  const DESIGN_REQ = ['generator', 'material'];
  T({ name: 'design_estimate', group: 'read', title: 'Size a part from its loads', description: 'Size a generator from the loads and the material by textbook formulas and check it: returns the dimensions, every check (stress, shear, deflection, bolts) with its limit and safety factor, the mass and the working. Builds nothing; design_make builds it. States what is not checked.',
    inputSchema: obj({ ...DI.DESIGN_PROPS }, DESIGN_REQ), outputSchema: DI.ESTIMATE_SCHEMA,
    run: designRun((a) => DI.publicEstimate(DI.estimate(DI.specFromArgs(a)))) });
  T({ name: 'design_check', group: 'read', title: 'Check a bracket\'s thickness', description: 'Check a bracket you chose the thickness of, for the same loads: returns the stress, shear, deflection and bolt checks against the limits. Use design_estimate to let the thickness be sized.',
    inputSchema: obj({ ...DI.DESIGN_PROPS, thickness: { type: 'number', minimum: 0.1, maximum: 200, description: 'The shelf and flange thickness, in length_unit.' } }, [...DESIGN_REQ, 'thickness']), outputSchema: DI.ESTIMATE_SCHEMA,
    run: designRun((a) => { if (a.generator !== 'bracket') throw new DI.DesignError('unsupported', 'Only a bracket is checked at a chosen thickness.', ['Use design_estimate for a shaft.']); return DI.publicEstimate(DI.estimate(DI.specFromArgs(a))); }) });
  T({ name: 'design_make', group: 'edit', title: 'Make the checked part', description: 'Size the generator (as design_estimate), build the part (sketches, extrudes and the bolt holes, material set) and put it in the open part as one undo step. Refuses a part that already has features unless replace is true. Returns the estimate and the built solid.',
    inputSchema: obj({ ...DI.DESIGN_PROPS, name: { type: 'string', maxLength: 60, description: 'The part\'s name (default Bracket or Shaft).' }, replace: { type: 'boolean', default: false, description: 'true replaces the features of a part that is not empty.' } }, DESIGN_REQ), outputSchema: DI.MAKE_SCHEMA,
    preview: designRun((a) => { partMode(); const est = DI.estimate(DI.specFromArgs(a)); const n = app.part().features.length; if (n && !a.replace) throw new ToolError('conflict', 'The part already has ' + n + ' features.', { next: ['Call design_make again with replace true.', 'Open a new part first.'] }); return { would: { generator: est.generator, ok: est.ok, dims: est.dims, features: est.generator === 'bracket' ? 4 : 2, replaces: n }, undo: PREFIX + 'design ' + est.generator }; }),
    run: designRun(async (a) => {
      partMode();
      const est = DI.estimate(DI.specFromArgs(a));
      const n = app.part().features.length;
      if (n && !a.replace) throw new ToolError('conflict', 'The part already has ' + n + ' features.', { next: ['Call design_make again with replace true.', 'Open a new part first.'] });
      const built = DI.buildPart(est, a.name);
      const label = PREFIX + 'design ' + est.generator;
      app.commit(label, () => { const p = app.part(); p.features = built.features; p.seq = built.seq; p.rollback = null; p.material = built.material; if (a.name) p.name = a.name; });
      await app.built();
      const d = describePart(app.part(), app.regen());
      return { undo: label, estimate: DI.publicEstimate(est), failing: d.failing, solid: d.solid };
    }) });
  // ---- making cost as you design (0.8 EG.76) ----
  T({ name: 'cost_estimate', group: 'read', title: 'Estimate the making cost', description: 'Estimate what it costs to make the part, machined from a block of stock or 3D printed: stock or filament, cutting or machine time, holes, handling and the setup shared by the quantity. Returns each row, the total for one part at that quantity, the biggest drivers and what is not counted. Uses the rates saved with the part, else placeholders: an estimate, not a quote.',
    inputSchema: obj({
      process: { type: 'string', enum: ['cnc', 'printed'], description: 'How it is made: cnc (cut from a block of stock) or printed (3D printed). Default: the part\'s saved choice, else cnc.' },
      qty: { type: 'integer', minimum: 1, maximum: 1000000, description: 'How many parts the job makes (the setup is shared by them).' },
      machine_rate: { type: 'number', minimum: 0, maximum: 100000, description: 'Machine cost per hour, in the cost currency.' },
      setup: { type: 'number', minimum: 0, maximum: 1000000, description: 'Setup cost per job, in the cost currency.' },
      price_per_kg: { type: 'number', minimum: 0, maximum: 100000, description: 'Price of the part\'s material per kilogram, in the cost currency.' },
    }),
    run: async (a) => {
      partMode();
      await app.built();
      try { return COST.estimate(app.part(), app.regen(), COST.optionsFor(app.part(), a)); }
      catch (e) { if (e.code) throw new ToolError(e.code, e.message, { next: e.next || [] }); throw e; }
    } });
  // ---- photo to sketch (0.8 EG.38): a picture of a flat part or a pen drawing becomes a sketch at a stated scale ----
  const photoOpts = (a) => ({ mode: a.mode, tolPx: a.tolerance_px, ...(a.mm_per_px ? { mmPerPx: a.mm_per_px } : a.known_mm ? { known: { of: a.known_of || 'width', mm: a.known_mm } } : {}) });
  const photoLoad = async (a) => {
    partMode();
    if (!F.available) throw new ToolError('unsupported', 'Reading a picture from a path works only in CadCraft Studio (the desktop app).', { next: ['Open the part in Studio, or use File › Import there.'] });
    if (!a.known_mm && !a.mm_per_px) throw new ToolError('invalid_argument', 'Say the scale: one real length (known_mm, with known_of) or mm_per_px.', { next: ['Give known_mm, for example the width of the part in millimetres.'] });
    const PH = await PHOTO();
    let img;
    try { img = await PH.decodePhoto(await F.read(F.resolve(a.path))); }
    catch (e) { if (e.code) throw new ToolError(e.code, e.message, { next: e.next || [] }); throw e; }
    const r = PH.photoToSketch(img, photoOpts(a));
    r.PH = PH;
    if (!r.found) throw new ToolError('failed', r.problems.join(' ') || 'No shape was found in the picture.', { next: ['Use a picture of the part on a plain, evenly lit ground.', 'Try mode lines for a pen drawing.'] });
    return r;
  };
  const photoSummary = (r) => ({ entities: { lines: r.report.lines || 0, arcs: r.report.arcs || 0, circles: r.report.circles || 0 }, outlines: r.loops.length, size_mm: { width: Math.round(r.size.w * 100) / 100, height: Math.round(r.size.h * 100) / 100 }, mm_per_px: Math.round(r.mmPerPx * 1e5) / 1e5, notes: r.problems });
  T({ name: 'photo_import', group: 'edit', title: 'Sketch from a photo', description: 'Turn a picture of a flat part (its silhouette on a plain ground, holes included) or of a pen drawing into a sketch of lines, arcs and circles at the scale you give, and optionally extrude it: one undo step. Classic image processing on this computer, no trained model. Returns what it found and what it could not tell.',
    inputSchema: obj({ ...PHOTO_PROPS }, ['path']),
    preview: async (a) => { const r = await photoLoad(a); return { would: { ...photoSummary(r), features: a.extrude > 0 ? 2 : 1 }, undo: PREFIX + 'photo to sketch' }; },
    run: async (a) => {
      const r = await photoLoad(a);
      const label = PREFIX + 'photo to sketch';
      app.commit(label, () => {
        const p = app.part();
        const sk = addFeature(p, 'sketch', { plane: { kind: 'base', name: a.plane || 'front' }, sketch: r.PH.sketchFromEntities(r.entities, r.loops) });
        if (a.extrude > 0) addFeature(p, 'extrude', { sketch: sk.id, depth: a.extrude });
      });
      await app.built();
      const d = describePart(app.part(), app.regen());
      return { undo: label, ...photoSummary(r), failing: d.failing, solid: d.solid };
    } });
  // ---- Solid from outlines (0.14 MW.387) ----
  T({ name: 'outlines_make', group: 'edit', rollbackPreview: true, title: 'Solid from outlines', description: 'Make a body from two or three closed sketches on different (not parallel) planes, named as in the history: each is extruded both ways through the others and the body is where they all overlap. op is add (default), cut, intersect or new. One undo step. Returns the volume, or says which sketch is open or which two are parallel.',
    inputSchema: obj({ sketches: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 3, description: 'Names of the sketches, as in the history tree.' }, op: { type: 'string', enum: ['add', 'cut', 'intersect', 'new'] } }, ['sketches']),
    run: async (a) => {
      const p = app.part();
      const ids = (a.sketches || []).map((n) => p.features.find((f) => f.type === 'sketch' && (f.name === n || f.id === n))?.id);
      if (ids.some((x) => !x)) throw new Error(t('outlines.err.gone'));
      const label = PREFIX + 'solid from outlines';
      let feat = null;
      app.commit(label, () => { feat = addFeature(app.part(), 'outlines', { sketches: ids, op: a.op || 'add' }); });
      await app.built();
      const r = app.regen()?.results?.get(feat.id);
      if (r?.status === 'error') return { undo: label, error: r.message, feature: feat.name };
      return { undo: label, feature: feat.name, volume: r?.info?.volume ?? null, outlines: ids.length };
    } });
  // ---- hydrostatics of a floating hull (0.8 EG.26) ----
  T({ name: 'hydrostatics_describe', group: 'read', title: 'Hydrostatics of the hull', description: 'Float the part as a hull at a draft: displacement, center of buoyancy, waterplane, wetted surface, metacentre heights, block and waterplane coefficients, tonnes per cm; with kg also the metacentric height and the righting-arm curve (GZ against heel). Textbook hydrostatics from the solid; no trim, no free surface.',
    inputSchema: obj({ draft: HYDRO.HYDRO_PROPS.draft, length_unit: HYDRO.HYDRO_PROPS.length_unit, water: HYDRO.HYDRO_PROPS.water, kg: HYDRO.HYDRO_PROPS.kg, heel_to: HYDRO.HYDRO_PROPS.heel_to, up: HYDRO.HYDRO_PROPS.up, length_axis: HYDRO.HYDRO_PROPS.length_axis, across_axis: HYDRO.HYDRO_PROPS.across_axis }, ['draft']),
    run: async (a) => {
      partMode();
      await app.built();
      try { return HYDRO.describe(app.regen(), a); }
      catch (e) { if (e.code) throw new ToolError(e.code, e.message, { next: e.next || [] }); throw e; }
    } });
  T({ name: 'part_kernel', group: 'edit', title: 'Name the part\'s kernel', description: 'The kernel the part is built on: "exact" (the Exact Solids add-on, switched on when needed) or "mesh" (the default kernel). With kernel: the part names it from now on, one undo step labeled "Assistant: kernel …", and it is saved with the part. Without: what the part names (null: it names none, the person\'s own choice holds).',
    inputSchema: { type: 'object', properties: { kernel: { type: 'string', enum: ['exact', 'mesh'] } }, additionalProperties: false },
    run: async (a) => {
      partMode();
      if (a.kernel === undefined) return { kernel: app.part().kernel || null };
      if (!['exact', 'mesh'].includes(a.kernel)) throw new Error('There is no kernel "' + a.kernel + '". The kernels are: exact, mesh.');   // i18n-ignore: a tool's answer to the assistant
      const label = PREFIX + 'kernel ' + a.kernel;
      app.commit(label, () => { app.part().kernel = a.kernel; });
      await app.built();
      const d = describePart(app.part(), app.regen());
      return { kernel: a.kernel, undo: label, failing: d.failing, solid: d.solid };
    } });
  T({ name: 'param_set', group: 'edit', rollbackPreview: true, title: 'Set a parameter and rebuild', description: 'Set a parameter (a number or an expression) or one of the part\'s numbers ("Extrude1.depth", "Sketch1.D2"), apply the equations and rebuild: one undo step labeled "Assistant: set …". Returns what failed to build, if anything, and the new solid.',
    inputSchema: PARAM_SET_SCHEMA,
    run: async (a) => {
      partMode();
      const trial = JSON.parse(JSON.stringify(app.part()));
      const t = setParameter(trial, a.name, a.value);
      if (!t.ok) throw new Error(t.error);
      const label = PREFIX + 'set ' + a.name + ' = ' + a.value;
      let r = null;
      app.commit(label, () => { r = setParameter(app.part(), a.name, a.value); });
      await app.built();
      const d = describePart(app.part(), app.regen());
      return { ...r, undo: label, failing: d.failing, solid: d.solid };
    } });
  for (const d of partLinkTools(app)) T(d);
  // PY.2: the feature history as tools (feature-edit.js). One implementation; Python (cadcraft), assistants and the CLI call it.
  const FE = { prefix: PREFIX, buildPart: app.buildPart ? (p) => app.buildPart(p) : null, part: () => app.part(), regen: () => app.regen(), built: () => app.built(), commit: (l, fn) => app.commit(l, fn),
    check: () => { partMode(); if (app.mode() === 'sketch') throw new Error('A sketch is open for editing in the window; finish it first.'); },
    revert: async () => { app.undo(); if (app.dropRedo) app.dropRedo(); }, rebuild: app.rebuild ? () => app.rebuild() : null };
  for (const d of FEATURE_TOOLS) T({ ...d, run: (a) => d.exec(FE, a) });
  // 0.14 MW.251: the notes on the part (note-tools.js). A note change is one undo step without a rebuild, signed with the assistant's name.
  const NT = { ...FE, change: (l, fn) => app.change(l, fn) };
  for (const d of NOTE_TOOLS) T({ ...d, run: (a, ctx) => d.exec(NT, a, ctx && ctx.client) });
  // 0.14 MW.369: the printer and material lists and the part's choice (print-tools.js): one undo step, no rebuild
  const PT = { part: () => app.part(), lists: () => loadPrintLists(), change: (l, fn) => app.change(l, fn), setNozzle: null };
  for (const d of PRINT_TOOLS) T({ ...d, run: (a) => { partMode(); return d.exec(PT, a); } });
  // 0.14 MW.397: the checks kept in the part (check-tools.js): measured with measureOf and massOf, one undo step, no rebuild.
  const CT = { ...NT, massOf };
  for (const d of CHECK_TOOLS) T({ ...d, run: (a, ctx) => d.exec(CT, a, ctx && ctx.client) });
  // FX.1217: set up and run a stress, heat or flow study (sim-tools.js). The solve is the Simulation workspace's own (a compute worker, the op its Solve button picks);
  // a picture of the result comes back as an image. study_setup is one undo step without a rebuild; study_run changes nothing and stores nothing.
  const SMT = { ...NT, solve: async (op, job) => {
    const w = app.computeWorker(op === 'flowSolve' ? ['flow-worker.js'] : ['sim-worker.js', 'thermal-worker.js', 'tet-worker.js'], { name: 'PartCraft assistant study', threads: true });
    try { const tr = []; if (job.mesh) { tr.push(job.mesh.positions.buffer, job.mesh.indices.buffer); if (job.mesh.triFace) tr.push(job.mesh.triFace.buffer); } return await w.call(op, job, { transfer: tr }); } finally { try { w.terminate(); } catch (e) { /* already gone */ } }
  } };
  for (const d of SIM_TOOLS) T({ ...d, run: async (a, ctx) => {
    partMode();
    const r = await d.exec(SMT, a || {}, ctx && ctx.client);
    if (!r || !r.images || !r.images.length) return r;
    const { images, ...rest } = r;
    return toolResult(images.map((i) => ({ type: 'image', data: i.data, mimeType: i.mimeType })), { ...rest, picture: images.map((i) => ({ shows: i.shows, bar: i.bar, width: i.width, height: i.height })) });
  } });
  // 0.15 MW.635: Script steps in the history. One undo step each; the page's sealed runner runs the text; the checks are measured again after.
  const SST = { ...FE, massOf, keepChecks: true, dirty: () => app.dirty?.(), scriptsDone: () => (app.scriptsDone ? app.scriptsDone() : Promise.resolve()) };
  for (const d of SCRIPT_STEP_TOOLS) T({ ...d, run: (a, ctx) => d.exec(SST, a, ctx && ctx.client) });
  // FX.1027: the drawing's views, dimensions and sheets: one undo step, no rebuild; an open sheet redraws
  const DT = { ...NT, built: () => app.built(), refresh: app.drawingRefresh || null,
    compose: app.drawingCompose ? (d) => app.drawingCompose(d) : null, files: app.drawingFiles ? (f, sid, o) => app.drawingFiles(f, sid, o) : null, allowed: (g) => C.groups.includes(g),
    write: async (f, a) => out(f.bytes, f.name, f.mime, a) };   // 0.15 FX.1027: balloons, notes, weld symbols, alignment lines and drawing_export
  for (const d of DRAWING_TOOLS) T({ ...d, run: (a) => { partMode(); return d.exec(DT, a); } });
  // 0.14 MW.361: the machining and molding checks (make-tools.js): read only, nothing changes in the part
  for (const d of MAKE_TOOLS) T({ ...d, run: (a) => d.exec({ part: () => app.part(), regen: () => app.regen(), built: () => app.built() }, a) });
  // 0.14 MW.357: restore points (restore-tools.js): adding one and bringing one back are each one undo step.
  const RT = { ...NT, commit: (l, fn) => app.commit(l, fn), check: () => partMode(), picture: app.picture || null };
  for (const d of RESTORE_TOOLS) T({ ...d, run: (a, ctx) => d.exec(RT, a, ctx && ctx.client) });
  // 0.14 MW.454: the code templates (code-tools.js), read only
  for (const d of CODE_TOOLS) T({ ...d, run: (a) => d.exec({ part: () => app.part() }, a) });
  // the script functions and technique guides (script-ref-tools.js), read only
  for (const d of SCRIPT_REF_TOOLS) T({ ...d, run: (a) => d.exec(null, a) });
  // 0.14 MW.398: versions of the part offered as tiles (version-tools.js). Group edit because it opens a card for the person; the part
  // itself is not changed and no undo step is made: only the person's click on "Use this one" (versions-ui.js) applies a version.
  if (app.versions) {
    const VT = { part: () => app.part(), built: () => app.built(), build: (p) => app.buildPart(p), massProps: app.versions.massProps || null, store: app.versions.store,
      check: () => partMode(), sig: app.versions.sig };
    for (const d of VERSION_TOOLS) T({ ...d, run: (a, ctx) => d.exec(VT, a, ctx && ctx.client) });
  }
  T({ name: 'undo', group: 'edit', title: 'Undo', description: 'Undo the assistant\'s last steps on the part (only steps labelled "Assistant:" unless any is true).',
    inputSchema: obj({ steps: { description: 'How many steps to undo (default 1).', type: 'integer', minimum: 1, maximum: 100, default: 1 }, any: { description: 'true also undoes steps the person made, not only the assistant\'s (default false).', type: 'boolean', default: false } }),
    preview: (a) => { const l = app.lastUndo(); return { wouldUndo: l && (a.any || l.startsWith(PREFIX)) ? [l] : [], note: 'Only the last step is shown: PartCraft\'s history is not listed.' }; },
    run: async (a) => {
      partMode();
      const undone = [];
      for (let i = 0; i < a.steps; i++) { const l = app.lastUndo(); if (!l || (!a.any && !l.startsWith(PREFIX))) break; app.undo(); undone.push(l); }
      await app.built();
      return { undone };
    } });
  T({ name: 'script_run', group: 'edit', rollbackPreview: true, title: 'Run a script', description: 'Run a CraftScript, Lua, Python or TypeScript script in the same sealed worker the Script workspace uses (no network, no files, no page): `part` is the built solid and param()/params() the parameters. Returns what it printed and displayed. It does not change the part.',
    inputSchema: SCRIPT_SCHEMA,
    run: async (a) => {
      partMode();
      if (!a.source === !a.path) throw new Error('Give the script text or a path, one of them.');
      let source = a.source, file = 'assistant.craft';
      if (a.path) { if (!F.available) throw new Error('File paths work only in CadCraft Studio.'); const full = F.resolve(a.path); file = full.replace(/^.*[\\/]/, ''); source = new TextDecoder().decode(await F.read(full)); }
      const lang = a.language || (/\.lua$/i.test(file) ? 'lua' : /\.py$/i.test(file) ? 'python' : /\.ts$/i.test(file) ? 'ts' : 'craft');
      await app.built();
      const { model, params } = scriptPart(app.part(), app.regen());
      const prints = [], displays = {};
      const { createEngine } = await import('./cs-client.js');
      const eng = createEngine({ makeWorker: () => app.computeWorker(['cs-worker.js'], { name: 'assistant-script' }), onPrint: (s) => { if (prints.length < 2000) prints.push(String(s)); },
        onDisplay: (cmd) => { const k = cmd.show ? 'show ' + cmd.show : Object.keys(cmd).find((x) => x !== 'opts') || 'display'; displays[k] = (displays[k] || 0) + 1; } });
      try {
        const r = await eng.run(source, { lang, file, budget: a.budget, part: model || undefined, params, libBase: new URL('./craftlib/', import.meta.url).href });
        return { ok: !!r.ok, ...(r.error ? { error: r.error } : {}), printed: prints.join('').split('\n').slice(0, 2000), displayed: displays, variables: (r.vars || []).map((v) => v.name || v).slice(0, 200), ms: r.ms };
      } finally { try { eng.stop(); } catch { /* gone */ } }
    } });
  // ---- 0.14 MW.252: Drawing in one step, the window's own command (drawing-onestep.js)
  T({ name: 'drawing_make', group: 'edit', rollbackPreview: true, title: 'Make a drawing of the part', description: 'A first-draft drawing of the open part in one undo step: a sheet with front, top, right and isometric views, the part\'s own sketch and feature dimensions, hole callouts and center marks. A part that already has a drawing gets a new sheet (nothing is overwritten). Returns the sheet, scale, views, counts, and the dimensions no view shows true (unplaced). It does not invent dimensions the part does not hold, and it is for parts, not assemblies. pdf: true also gives the drawing (all its sheets) as a PDF and needs the export permission.',
    inputSchema: obj({ size: { type: 'string', enum: ['a4', 'a3', 'a2', 'a1', 'a0', 'ansi-a', 'ansi-b', 'ansi-c', 'ansi-d', 'ansi-e'], description: 'The sheet (landscape). Default: picked from the part\'s size.' },
      scale: { type: 'number', enum: [10, 5, 2, 1, 0.5, 1 / 2.5, 0.2, 0.1, 0.05, 1 / 25, 0.02, 1 / 75, 0.01, 0.005, 0.002, 0.001], description: 'A standard scale as a number (2 = 2:1, 0.2 = 1:5, 0.04 = 1:25). Default: picked to fit.' },
      views: { type: 'array', items: { type: 'string', enum: ['front', 'top', 'right', 'iso'] }, minItems: 1, maxItems: 4, description: 'Which views to put on the sheet (default all four).' },
      pdf: { type: 'boolean', default: false, description: 'true also writes the drawing as a PDF.' }, path: PATH, overwrite: { description: 'true replaces an existing file at the path (default false: an existing file is never overwritten).', type: 'boolean', default: false } }),
    run: async (a, ctx) => {
      partMode();
      await app.built();
      const preview = !!ctx?.preview;
      if (a.pdf && !C.groups.includes('export')) throw new ToolError('refused', 'A PDF needs the Export permission, which the person has not allowed.', { next: ['Call drawing_make without pdf, or ask the person to allow Export in Settings › Assistants.'] });
      if (a.path && !a.pdf) throw new Error('A path is for the PDF: give pdf: true with it.');
      if (a.path && !/\.pdf$/i.test(a.path)) throw new Error('A PDF file ends in .pdf.');
      const r = await app.oneStepDrawing({ assistant: true, label: PREFIX + t('draw.onestep.undo'), size: a.size || null, scale: a.scale || null, views: a.views || null, pdf: !!a.pdf && !preview });
      if (!r) throw new Error('The drawing was not made.');
      const { pdfBytes, ...info } = r;
      return { ...info, undo: PREFIX + t('draw.onestep.undo'), ...(pdfBytes ? { bytes: pdfBytes.length, ...(await out(pdfBytes, app.fileBase() + ' - drawing.pdf', 'application/pdf', a)) } : {}) };
    } });
  T({ name: 'part_export', group: 'export', title: 'Export the part', description: 'The built solid as STL, 3MF, STEP (exact solids, as File › Export writes it: true planes, cylinders, cones and tori where the kernel knows them; AP242 by default, AP214 or AP203 (edition 2) with schema; the reply says how many faces came out exact and how many faceted), OBJ, GLB, PLY (one object in the part\'s color; OBJ and PLY in millimeters, GLB in meters; OBJ, PLY and GLB Y up unless the Up axis setting says Z up (GLB is always Y up, 3MF always Z up); STL Z up unless that setting says Y up; the Facets setting applies; OBJ without a material file) or OpenUSD (.usdz, .usda, .usdc, with its material and mass), as File › Export writes them. With a path (Studio) it is written there, else it downloads.',
    inputSchema: obj({ format: { description: 'stl, 3mf, step (exact), obj, glb, ply, usdz, usda or usdc.', type: 'string', enum: Object.keys(EXPORT_KINDS) }, schema: { description: 'STEP only: AP242 (default), AP214 or AP203 (edition 2).', type: 'string', enum: ['AP242', 'AP214', 'AP203'], default: 'AP242' }, path: PATH, overwrite: { description: 'true replaces an existing file at the path (default false: an existing file is never overwritten).', type: 'boolean', default: false } }, ['format']),
    run: async (a) => {
      partMode();
      await app.built();
      if (a.path && !new RegExp('\\.' + EXPORT_KINDS[a.format].ext + '$', 'i').test(a.path)) throw new Error('A ' + a.format.toUpperCase() + ' file ends in .' + EXPORT_KINDS[a.format].ext + '.');
      const x = await exportBytes(app.regen(), a.format, app.fileBase(), app.part(), { schema: a.schema });
      return { format: a.format, bytes: x.bytes.length, ...(x.faces ? { schema: x.schema, faces: x.faces } : {}), ...(x.note ? { note: x.note } : {}), ...(await out(x.bytes, app.fileBase() + '.' + x.ext, x.mime, a)) };
    } });
  // ---- 0.7 AS.6 (assistants-gaps): a manual made in the Illustrate workspace (TP.12), as its Export / Instructions menus write it
  T({ name: 'illustrate_export', group: 'export', title: 'Export a manual', description: 'A manual (Illustrate workspace) as PDF or SVG line art of its saved views, as the interactive 3D file (html, opens offline in a browser), or its step-by-step instructions (what: instructions; pdf or html), as the workspace\'s Export and Instructions menus write them. The manual open in the Illustrate workspace, or (Studio) a .partcraft-manual.json file. With a path (Studio) the file is written there (several SVG pages: path is a folder), else it downloads.',
    inputSchema: obj({ ...ILLUSTRATE_SCHEMA.properties, file: { ...PATH, description: 'Studio: a .partcraft-manual.json inside the allowed folders; default the manual open in the Illustrate workspace.' }, path: PATH, overwrite: { description: 'true replaces an existing file at the path (default false: an existing file is never overwritten).', type: 'boolean', default: false } }),
    run: async (a, ctx) => {
      let doc;
      if (a.file) {
        if (!F.available) throw new Error('File paths work only in CadCraft Studio (the desktop app).');
        const MN = await import('./illustrate/all.js');
        try { doc = MN.readManual(await F.read(F.resolve(a.file))); } catch (e) { throw new Error(a.file + ': ' + (e.message || e)); }
      } else {
        const W = await import('./ws-illustrate.js');
        doc = W._state.doc;
        if (!doc) throw new Error('No manual is open: open one in the Illustrate workspace (Workspace › Illustrate), or give a file (Studio).');
        doc = { m: doc.m, meshes: doc.meshes };
      }
      const text = async (u) => { const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw new Error('Could not read ' + u + '.'); return r.text(); };
      const three = (() => { try { return import.meta.resolve('three'); } catch { return null; } })();
      const loadSource = (b) => (b.own ? text(new URL('./illustrate/' + b.own, import.meta.url).href) : b.file ? text(new URL('./' + b.file, three).href) : text(import.meta.resolve(b.spec)));
      const licence = three ? await text(new URL('./LICENSE', three).href).catch(() => '') : '';
      const r = await illustrateFiles(doc.m, doc.meshes, { ...a, as: a.as || 'pdf', lang: (typeof document !== 'undefined' && document.documentElement.lang) || 'en', loadSource, licence, signal: ctx && ctx.signal, progress: ctx && ctx.progress });
      const info = { manual: doc.m.name, as: a.as || 'pdf', what: a.what || 'views', ...(r.pages ? { pages: r.pages } : {}), ...(r.notes.length ? { notes: r.notes } : {}) };
      if (a.path) {
        if (!F.available) throw new Error('File paths work only in CadCraft Studio (the desktop app).');
        if (r.files.length === 1) {
          const ext = r.files[0].name.split('.').pop();
          if (!new RegExp('\\.' + ext + '$', 'i').test(a.path)) throw new Error('This export is a .' + ext + ' file: give a path ending in .' + ext + '.');
          return { ...info, files: [{ path: await F.write(a.path, r.files[0].bytes, { overwrite: a.overwrite }), bytes: r.files[0].bytes.length }] };
        }
        const dir = a.path.replace(/[\\/]+$/, '');
        const files = [];
        for (const f of r.files) files.push({ path: await F.write(dir + '/' + f.name, f.bytes, { overwrite: a.overwrite }), bytes: f.bytes.length });
        return { ...info, files };
      }
      for (const f of r.files) app.download(f.bytes, f.name, f.mime);
      return { ...info, downloaded: r.files.map((f) => f.name) };
    } });
  T({ name: 'part_save', group: 'save', title: 'Save the part', description: 'PartCraft\'s own Save (.partcraft.json): to its file when it was opened from one on the desktop, else a new file; with a path (Studio) written there, and later saves go there too.',
    inputSchema: obj({ path: { ...PATH, description: 'Studio: a .partcraft.json file inside the allowed folders.' }, overwrite: { description: 'true replaces an existing file at the path (default false: an existing file is never overwritten).', type: 'boolean', default: false } }),
    run: async (a) => {
      partMode();
      if (!a.path) { await app.savePart(); return { saved: true }; }
      if (!/\.partcraft\.json$/i.test(a.path)) throw new Error('A PartCraft part is a .partcraft.json file.');
      const r = await F.into(a.path, () => app.savePart(), { overwrite: a.overwrite });
      if (!r.written.length) throw new Error(r.errors[0] || 'Nothing was written to ' + a.path + '.');
      return { saved: true, path: r.written[0] };
    } });
  return C;
}

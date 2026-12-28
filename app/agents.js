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
import { meshUnitPref } from './export-mesh.js';   // 0.16 MW.1714: the unit of mesh files
import { largestThatFits, SIZE_CODES, SIZE_FEATURES } from './largest-fit.js';   // MW.1712
import { cleanDescription } from './file-info.js';   // 0.16 MW.1490
import { setDescription } from './file-info-ui.js';
import { FEATURE_LABELS, builtCount, addFeature } from './part.js';
import { evaluateVars, cloneParams, emptyParams, setVar, guesses, allVars, unsourced, isText, setTextValue } from './params.js';
import { partAdapter, applyPartParams, tidyParams, resolveTarget, linkOf } from './params-part.js';
import { solveSketch } from './solver.js';
import { meshMass, placeMass, combineMass } from './measure.js';
import { bodyRows, weighPart, hasBodyMaterials } from './body-material.js';   // 0.15 MW.798
import * as PU from './part-units.js';   // 0.15 MW.620
import { slicePart, slicePlane } from './slice-query.js';   // 0.14 MW.279
import { exportMesh, exportRegen, exportView } from './bodies.js';
import { findExportView } from './asm-out.js';   // MW.1479
import { stlBinary, threeMf, stepFaceted } from './export.js';
import { faceNames, nameList, facesIn } from './step-face-names.js';   // MW.1378
import { inStepUnit } from './step-unit.js';   // MW.1740
import { getHost, undoRollback, ToolError, toolResult, UNTRUSTED_NOTE } from "./host.js";
import { PPTX_TOOL, exportPresentation } from './pptx-tools.js';   // MW.1661
import { PICK_RAY_TOOL, SHOT_PROPS, pickRay, screenshot } from './shot-tools.js';   // 0.15 MW.744: ray pick, section and names in the picture
import * as DI from './design-it.js';
import { TOOL_DEFS as FEATURE_TOOLS, PARAM_SET_SCHEMA, setParameter } from './feature-edit.js';   // PY.2; MW.1613: param_set's code lives there
export { PARAM_SET_SCHEMA, setParameter };
import { LINK_TOOL_DEFS as LINK_TOOLS } from './asm-links-tools.js';   // 0.14 MW.359: linked parts of an assembly
import { BOM_TOOL_DEFS as BOM_TOOLS } from './bom-tools.js';   // 0.14 MW.373: parts list marks and tree
import { POSE_TOOL_DEFS as POSE_TOOLS } from './asm-drag-tools.js';   // 0.14 MW.455: move a point of a part
import { MOTION_TOOL_DEFS as MOTION_TOOLS } from './motion-tools.js';   // 0.15 MW.67: motion studies from a script or an assistant
import { ANIM_TOOL_DEFS as ANIM_TOOLS } from './animate-tools.js';   // 0.15 MW.861: exploded views and motion studies as animations and videos
import { STACK_TOOL_DEFS as STACK_TOOLS } from './stack-tools.js';   // 0.16 MW.1798: the tolerance stack-ups, read only
import { GROUP_TOOL_DEFS as GROUP_TOOLS } from './group-tools.js';   // 0.14 MW.366: rigid groups of an assembly
import { FLUSH_TOOL_DEFS as FLUSH_TOOLS } from './asm-flush-tool.js';   // MW.1592: join two faces
import { GEN_TOOL_DEFS as GEN_TOOLS } from './asm-gen-tools.js';   // MW.1669: a sub-assembly from a script
import { loadLists as loadPrintLists } from './print-lists.js';
import { WORKSHOP_TOOL_DEFS } from './workshop-tools.js';   // 0.16 MW.1776: the person's machines and materials
import { load as loadWorkshop } from './workshop.js';
import { savedMachines } from './cam-machlib.js';
import { PRINT_TOOL_DEFS as PRINT_TOOLS } from './print-tools.js';   // 0.14 MW.369: printers and print materials
import { NOTE_TOOL_DEFS as NOTE_TOOLS } from './note-tools.js';   // 0.14 MW.251: the notes on the part (the headless CLI runs the same)
import { SPOT_TOOL_DEFS as SPOT_TOOLS } from './spot-tools.js';   // 0.16 MW.1597: show the person a spot
import { renderMarked } from './note-marks.js';   // 0.15 MW.700
import { MAKE_TOOL_DEFS as MAKE_TOOLS } from './make-tools.js';   // 0.14 MW.361: Check for machining / molding as data
import { DRAWING_TOOL_DEFS as DRAWING_TOOLS } from './drawing-tools.js';   // FX.1027: views, dimensions and sheets of the part's drawing
import { CHECK_TOOL_DEFS as CHECK_TOOLS } from './check-tools.js';
import { SIM_TOOL_DEFS as SIM_TOOLS } from './sim-tools.js';   // FX.1217: set up and run a stress, heat or flow study
import { BEND_TOOL_DEFS } from './bend-test.js';   // 0.16 MW.1636: the bend test check
import { SCRIPT_STEP_TOOL_DEFS as SCRIPT_STEP_TOOLS } from './script-step-tools.js';   // 0.15 MW.635: an assistant adds and edits Script steps   // 0.14 MW.397: the checks kept in the part (the headless CLI runs the same)
export { FEATURE_TOOLS };
export { PROGRAM_TOOL, programRun, runInProcess };
import * as LOOK from './look-tools.js';   // 0.14 MW.253: measure, and the assembly asked what is in it
export const LOOK_TOOLS = LOOK.LOOK_TOOL_DEFS;
import { VERSION_TOOL_DEFS as VERSION_TOOLS } from './version-tools.js';   // 0.14 MW.398: versions of the part offered as tiles (the headless CLI runs the same)
import { STEP_TOOL_DEFS as ASSIST_STEP_TOOLS } from './assist-steps.js';
import { ROUGH_TOOL_DEFS as ROUGH_TOOLS, holdMessage, REMOVED_NOTICE } from './rough-tools.js';   // 0.16 MW.1598: a rough sketch shown before building
// 0.16 MW.1166: the steps an assistant made
import { putBack as putPartBack } from './restore-pc.js';   // 0.16 MW.1512
import { TALK_TOOL_DEFS as TALK_TOOLS } from './talk-tools.js';   // 0.16 MW.1447: the conversation kept with the part
import { RESTORE_TOOL_DEFS as RESTORE_TOOLS } from './restore-tools.js';   // 0.14 MW.357: the part's restore points (the window runs them)
import { COMPARE_TOOL_DEFS as COMPARE_TOOLS } from './compare-tools.js';   // 0.16 MW.1493
import { CODE_TOOL_DEFS as CODE_TOOLS } from './code-tools.js';   // 0.14 MW.454: the code templates of Part from a code
export { NOTE_TOOLS, CHECK_TOOLS, SIM_TOOLS, MAKE_TOOLS, VERSION_TOOLS, RESTORE_TOOLS, CODE_TOOLS };
import { PROGRAM_TOOL, programRun, runInProcess } from './program-run.js';   // MW.1686
import { SCRIPT_REF_TOOL_DEFS as SCRIPT_REF_TOOLS } from './script-ref-tools.js';   // the script library's function list and guides, read only
const PHOTO = () => import('./photo-sketch.js');   // 0.8 EG.38: loaded when a photo is imported (it brings the raster readers with it)
import * as HYDRO from './hydrostatics.js';   // 0.8 EG.26
import * as COST from './cost.js';   // 0.8 EG.76 (also registers part.studies.cost for headless readers)
import * as BRK from './break-part.js';   // 0.8 EG.31: Break it
import { placeToolDefs } from './part-place-tool.js';   // 0.16 MW.1810: where a linked part sits
import { partLinkTools } from './link-pc.js';   // 0.9 SU.810b: a live link from a program that saves .3dm files
export const design = DI;
export const cost = COST;
export const photo = PHOTO;   // a function: await photo() gives the module
export const hydro = HYDRO;   // headless tools (tools/cli/headless/tools.mjs) share the same sizing code
import { t } from './i18n.js';
import { createAskStop, stopNote, untilStopped, STOPPED_MESSAGE } from './ask-stop.js';   // MW.1803
import { installFormTools, rangeWarning } from './form-tools.js';   // 0.16 MW.1504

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
  obj: { ext: 'obj', mime: 'model/obj' }, glb: { ext: 'glb', mime: 'model/gltf-binary' }, gltf: { ext: 'gltf', mime: 'model/gltf+json' }, ply: { ext: 'ply', mime: 'application/octet-stream' },   // 0.14 MW.169 (export-mesh.js)
  usdz: { ext: 'usdz', mime: 'model/vnd.usdz+zip' }, usda: { ext: 'usda', mime: 'model/vnd.usda' }, usdc: { ext: 'usdc', mime: 'application/octet-stream' } };   // USD: 0.7 AS.6 (usd-partcraft.js, XF.8)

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
/** MW.1712: a refused size says so in a machine code, with the largest size where the refusal has a closed form. */
const sizeFacts = (r) => (r && SIZE_CODES.has(r.info?.code) ? { code: r.info.code, ...(r.info.max !== undefined ? { max: r.info.max } : {}) } : {});
export function describePart(part, regen) {
  const byType = {};
  for (const f of part.features) byType[f.type] = (byType[f.type] || 0) + 1;
  const failing = regen ? [...regen.results].filter(([, r]) => r.status === 'error').map(([id, r]) => ({ id, name: part.features.find((f) => f.id === id)?.name || id, message: r.message || r.error || null, ...sizeFacts(r) })) : [];
  const s = regen?.stats;
  return {
    name: part.name, created: part.created || null, description: part.description || null, units: 'mm', ...partUnitFacts(part, s), up: 'Y (exports turn it Z up)',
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
      status: r ? r.status : i >= n ? 'rolled back' : 'not built', ...(r && (r.message || r.error) ? { message: r.message || r.error } : {}), ...sizeFacts(r) };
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
    const r = partUsd(part || { name }, regen, { format: kind, name: name + '.' + kind, up: opts.up });
    return { bytes: typeof r.data === 'string' ? new TextEncoder().encode(r.data) : r.data, ...EXPORT_KINDS[kind] };
  }
  const unit = opts.unit || meshUnitPref.get();   // 0.16 MW.1714: as File > Export writes them
  if ((kind === 'glb' || kind === 'gltf') && opts.unit === 'in') throw new Error('A .glb or .gltf file is written in meters (m) or millimeters (mm).');
  if (kind === 'obj' || kind === 'glb' || kind === 'gltf' || kind === 'ply') {   // 0.14 MW.169: one color, so an OBJ is never a zip here
    const { partScene, splitScene, writeMesh } = await import('./export-mesh.js');
    return { bytes: writeMesh(kind, kind === 'ply' ? partScene(part, regen.mesh, name) : splitScene(part, regen, regen.mesh, name), name, { unit, up: opts.up, ...(kind === 'glb' || kind === 'gltf' ? { gltfUnit: opts.unit ? (opts.unit === 'mm' ? 'mm' : 'm') : undefined } : {}) }).data, ...EXPORT_KINDS[kind] };
  }
  if (kind === 'stl') return { bytes: stlBinary(regen.mesh, name, { unit, ...(opts.up ? { up: opts.up } : {}) }), ...EXPORT_KINDS.stl };
  if (kind === '3mf') { const { threeMfBodies: threeMfObjects, propsOf } = await import('./export-mesh.js'); const { autoEntries, withObjectsMode } = await import('./print-objects.js'); const pt = opts.objects ? withObjectsMode(part, opts.objects) : part; return { bytes: threeMf(regen.mesh, name, { objects: autoEntries(threeMfObjects(pt, regen, regen.mesh, name), pt.printObjects, name), props: propsOf(part), unit }), ...EXPORT_KINDS['3mf'] }; }   // 0.14 MW.319
  if (kind === 'step') {   // FX.1024: the exact writer File › Export uses (true planes, cylinders, cones, spheres, tori); facets only as the stated fallback
    const schema = opts.schema === 'AP214' || opts.schema === 'AP203' ? opts.schema : 'AP242';
    // MW.1517: the colors File > Export writes (given in PartCraft, or read from the file the part came from); AP203 carries none
    const { colorPlan } = await import('./step-part-colors.js');
    const plan = part ? colorPlan(part, regen) : null, paint = plan && schema !== 'AP203' ? plan : null;
    const noColors = plan && !paint ? ' AP203 files carry no colors.' : '';
    const namesOf = (named) => (named ? (paint ? paint.names(named.labels) : named.labels) : null);
    try {
      const SE = await import('./step-exact.js');
      const { nameStepSolids } = await import('./step-names.js');
      const named = opts.faceNames ? faceNames(part || { features: [] }, regen) : null;   // MW.1378
      const own = paint && !paint.fromFile;   // colors of PartCraft's own only: added by place, as the menu does
      const o = SE.stepExact(paint && !own ? paint.regen : regen, (part && part.name) || name, { schema, segments: (part && part.resolution) || 64, material: part?.material, faceNames: own ? named?.labels || null : namesOf(named), faceGroups: paint && !own ? paint.groups : null });
      const c = o.counts;
      let text = part ? nameStepSolids(o.text, part, regen) : o.text;
      if (paint) text = own ? paint.place(text) : paint.apply(text, o.groupIds);
      const { finishStep } = await import('./step-body-products.js');   // MW.1549
      const done = finishStep(text, { part, regen, bodiesAsProducts: opts.bodiesAsProducts === true, material: part?.material || null });
      text = schema === 'AP203' ? (await import('./step-ap203.js')).asAp203(done.text) : done.text;
      const list = named && opts.faceList ? nameList(part || { features: [] }, regen, named, { used: facesIn(regen.mesh), map: (p) => [p[0], -p[2], p[1]] }) : null;
      return { bytes: new TextEncoder().encode(inStepUnit(text, part)), ...EXPORT_KINDS.step, ...(list ? { list } : {}), schema, faces: { total: c.faces, exact: c.exact, faceted: c.faceted, cylinders: c.cylinder, cones: c.cone, spheres: c.sphere, tori: c.torus },
        note: 'Exact STEP (' + schema + '): ' + c.faces + ' faces, ' + c.exact + ' exact (' + c.plane + ' planes, ' + c.cylinder + ' cylinders, ' + c.cone + ' cones, ' + c.sphere + ' spheres, ' + c.torus + ' tori), ' + c.faceted + ' faceted.' + noColors };
    } catch (e) {
      const named = opts.faceNames ? faceNames(part || { features: [] }, regen) : null;
      const s = stepFaceted(paint ? paint.regen.mesh : regen.mesh, name, { schema, faceNames: namesOf(named), faceGroups: paint?.groups || null });
      const list = named && opts.faceList ? nameList(part || { features: [] }, regen, named, { used: facesIn(regen.mesh) }) : null;
      const { finishStep } = await import('./step-body-products.js');   // MW.1549
      const out = finishStep(paint ? paint.apply(s.text, s.groupIds) : s.text, { part, regen, bodiesAsProducts: opts.bodiesAsProducts === true, material: part?.material || null }).text;
      return { bytes: new TextEncoder().encode(inStepUnit(out, part)), ...EXPORT_KINDS.step, ...(list ? { list } : {}), schema, faces: { total: s.counts.faces, exact: 0, faceted: s.counts.faces },
        note: 'Faceted STEP (' + s.counts.faces + ' triangles as faces): the exact writer could not write this solid (' + String((e && e.message) || e).slice(0, 160) + ').' + noColors };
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

const EXPECT_PART = { type: 'string', maxLength: 20, description: 'The tab id (from parts_open) of the part you mean to change. When another part is in front the call is refused and nothing changes.' };

/** MW.1406: a change tool with `expect_part` added: refused when another file is in front; while it runs the tabs do not change. */
export function guardPart(d, tabs) {
  const checked = (fn, hold) => async (args, ctx) => {
    const ctl = tabs();
    let a = args;
    if (a && a.expect_part !== undefined) {
      const { expect_part: want, ...rest } = a;
      const list = ctl?.parts() || [];
      const front = list.find((p) => p.front);
      if (!front || front.id !== want) {
        const name = (p) => JSON.stringify(String(p.name).slice(0, 80)) + ' (' + p.id + ')';
        const meant = list.find((p) => p.id === want);
        throw new ToolError('conflict', 'Not run, nothing changed: you expected ' + (meant ? name(meant) : 'the tab ' + JSON.stringify(String(want)) + ', which is not open,') + ' but ' + (front ? name(front) : 'no part') + ' is in front. Names come from files.',
          { next: ['Ask the person to bring the part you mean to the front, then call again; parts_open lists the open parts.'], refused: true });
      }
      a = rest;
    }
    const end = hold && !ctx?.session?.person && !ctx?.session?.apply ? ctl?.toolStart?.() : null;   // a person's own script and Accept are not the assistant
    try { return await fn(a, ctx); } finally { end?.(); }
  };
  const schema = d.inputSchema || { type: 'object', properties: {}, additionalProperties: false };
  return { ...d, inputSchema: { ...schema, properties: { ...(schema.properties || {}), expect_part: EXPECT_PART } }, run: checked(d.run, true),
    ...(typeof d.preview === 'function' ? { preview: checked(d.preview) } : {}), ...(typeof d.previewTarget === 'function' ? { previewTarget: checked(d.previewTarget) } : {}) };
}

/**
 * MW.1598: the hold of the rough sketch. After the person says Change it, a tool that would change the part is refused until the
 * assistant has read their words; after a Remove with no words the next one carries a notice. The person's own script and Accept
 * on a suggestion are not held.
 */
export function guardRough(d, store) {
  const run = async (a, ctx) => {
    if (ctx?.session?.person || ctx?.session?.apply) return d.run(a, ctx);
    const words = store.holdWords();
    if (words) throw new ToolError('conflict', 'Not run, nothing changed. ' + holdMessage(words), { next: ['Call rough_sketch_answer, then redraw the sketch or go on as the person asked.'], refused: true });
    const out = await d.run(a, ctx);
    if (!store.takeNotice()) return out;
    if (Array.isArray(out?.content)) { out.content.push({ type: 'text', text: REMOVED_NOTICE }); return out; }
    return out && typeof out === 'object' && !Array.isArray(out) ? { ...out, rough_sketch_notice: REMOVED_NOTICE } : toolResult([{ type: 'text', text: JSON.stringify(out ?? null) }, { type: 'text', text: REMOVED_NOTICE }]);
  };
  return { ...d, run };
}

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
  // 0.16 MW.1803: Stop in the Ask box ends the running step and puts the part back (ask-stop.js). Registered first, so it is the outermost layer of
  // every tool: each changing tool runs with a signal Stop aborts, and what the assistant's changes add to a history is marked as the assistant's.
  if (app.askEnv) {
    const AS = createAskStop({ ...app.askEnv, forget: (e) => app.assist?.forget(e), built: () => app.built() });
    app.askEnv.made?.(AS);
    const raw = C.tool.bind(C);
    C.tool = (d) => raw(AS.tool(d));
    for (const k of ['commit', 'change', 'commitAsm', 'putAsmStep', 'oneStepDrawing']) { const f = app[k]; if (f) app[k] = (...a) => AS.mutate(() => f(...a)); }
    if (app.asmSquashUndo) { const f = app.asmSquashUndo; app.asmSquashUndo = (...a) => AS.follow(() => f(...a)); }
    if (app.uiHooks) { const u = app.uiHooks; app.uiHooks = { ...u, run: (x) => AS.mutate(() => u.run(x)), type: (x) => AS.mutate(() => u.type(x)) }; }
    if (app.illustrate) { const m = { ...app.illustrate }; for (const k of ['record', 'clear']) { const f = m[k]; m[k] = (...a) => AS.mutate(() => f(...a)); } app.illustrate = m; }
    C.configure({
      questionStart: (id) => AS.start(id),
      questionStop: async (id, info) => { const r = await AS.stop(id, info); if (!r) return null; const note = stopNote(r, t); if (note) app.say?.(note); return { ...r, note }; },
    });
  }
  // MW.1406: where the page has tabs (app.tabs), every tool that changes something takes expect_part, checked here and nowhere else,
  // and holds the tabs while it runs. Registered before the step tracker below, so a refused call leaves no step behind.
  if (app.rough) {   // MW.1598: registered before the step tracker too, so a held call leaves no step behind
    const raw = C.tool.bind(C);
    C.tool = (d) => raw(d && d.group !== 'read' && typeof d.run === 'function' ? guardRough(d, app.rough.store) : d);
  }
  if (app.tabs) {
    const raw = C.tool.bind(C);
    C.tool = (d) => raw(d && d.group !== 'read' && typeof d.run === 'function' ? guardPart(d, () => app.tabs()) : d);
  }
  // 0.16 MW.1166: the part before each step an assistant makes is kept for this session (assist-steps.js). Every tool that changes
  // something is told which call it is in (the app's own panel tools, registered later, too); the commit it sees takes the state.
  const track = app.assist || null;
  if (track) {
    const register = C.tool.bind(C);
    C.tool = (d) => register(d && d.group !== 'read' && typeof d.run === 'function'
      ? { ...d, run: (a, ctx) => track.run({ who: ctx?.client, tool: d.name, edit: d.group !== 'read' /* MW.1502 */, person: !!ctx?.session?.person, preview: !!ctx?.preview, log: ctx?.log }, () => d.run(a, ctx)) } : d);
    C.on('call', (e) => { if (e.tool === 'conversation_keep') e.args = {}; track.flush(e); });   // MW.1447: what was said never stays in the activity log
    app.commit = track.wrap(app.commit);
    if (app.change) app.change = track.wrap(app.change);
  }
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
  C.configure({ undo: async (label, fn) => { const d0 = app.undoDepth(), a0 = app.asmUndoDepth ? app.asmUndoDepth() : 0, m0 = app.illustrate?.mark() /* MW.861 */; try { return await fn(); } finally { try { await app.built(); } catch { /* the run's own error is the one to report */ } for (let n = app.undoDepth() - d0; n > 1; n--) { app.assist?.forget(app.undoTop?.()); app.foldUndo(); } if (app.undoDepth() > d0 && app.relabelUndo) { app.relabelUndo(label); app.assist?.rename(app.undoTop?.(), label); } if (app.asmSquashUndo && app.mode() === 'assembly' && app.asmUndoDepth() > a0) app.asmSquashUndo(app.asmUndoDepth() - a0, label);   /* MW.67: a run's assembly edits are one step too */ if (m0) app.illustrate.fold(m0, label);   /* MW.861: and its animation changes */ } } });   // PY.2: the folded step reads as the script
  if (app.tabs) T({ name: 'parts_open', group: 'read', untrusted: true, title: 'The open parts', description: 'The files open in this window, one tab each: id (a tab id), name, front (the one the other tools work on; only one), unsaved and kind (part, assembly or drawing). One entry when only one file is open. No tool works on a part that is behind. To make sure a change goes to the part you mean, give its id as expect_part to the tool that changes it. Names come from files. Changes nothing.',
    run: async () => ({ parts: app.tabs()?.parts() || [] }) });
  T({ name: 'app_info', group: 'read', title: 'About this window', description: 'PartCraft\'s window: the part open (tab: its tab id, see parts_open), its feature count, the mode (model, sketch, drawing, assembly), the design kind (part, assembly, or both) and the permissions the person allowed.',
    run: async () => ({ app: 'partcraft', allowed: C.groups, part: app.part().name, features: app.part().features.length, mode: app.mode(), designKind: app.designKind?.() || null, ...(app.tabs?.() ? { tab: app.tabs().frontId() } : {}) }) });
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
      view: { description: 'Look from this side instead of the view as it is (model Y up: top looks down the Y axis, front looks along -Z).', type: 'string', enum: ['front', 'back', 'left', 'right', 'top', 'bottom', 'iso'] }, ...SHOT_PROPS, rough: { type: 'boolean', description: 'true also draws your rough sketch (rough_sketch_show) in the picture; without it the picture is of the model only.' } }),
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
      run: async (a) => d.exec({ check: partMode, built: () => app.built(), regen: () => app.regen(), part: () => app.part(), exactPoints: app.exactPoints?.() || null }, a) });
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
    for (const d of FLUSH_TOOLS) T({ ...d, run: (a = {}) => d.exec({ ...BT, problems: () => app.asmPlace()?.problems || [] }, a) });   // MW.1592
    if (app.computeWorker) for (const d of GEN_TOOLS) T({ ...d, run: (a = {}) => { if (app.mode() !== 'assembly' || !app.asm()) throw new Error('Open an assembly first.'); return d.exec({ ...BT, computeWorker: app.computeWorker, kernel: app.manifold }, a); }, preview: (a = {}) => d.preview({ ...BT, computeWorker: app.computeWorker, kernel: app.manifold }, a) });   // MW.1669
    for (const d of BOM_TOOLS) T({ ...d, run: (a = {}) => d.exec(BT, a) });
    for (const d of POSE_TOOLS) T({ ...d, run: (a = {}) => d.exec(BT, a), preview: (a = {}) => d.preview(BT, a) });   // 0.14 MW.455
    const MT = { ...BT, manifold: () => app.manifold(), show: app.motionShow };   // 0.15 MW.67
    for (const d of MOTION_TOOLS) T({ ...d, run: (a = {}) => d.exec(MT, a), ...(d.preview ? { preview: (a = {}) => d.preview(MT, a) } : {}) });
    if (app.illustrate) {   // 0.15 MW.861
      const AT = { asm: () => assembly(), desk: app.illustrate, motionVideo: app.motionVideo, fileBase: () => app.asm()?.name || app.fileBase(), canPath: !!F.available, save: (bytes, name, mime, a) => out(bytes, name, mime, a) };
      for (const d of ANIM_TOOLS) T({ ...d, run: (a = {}) => d.exec(AT, a) });
    }
    { const SK = { asm: () => app.asm(), partOf: (id) => { const i = app.asm()?.instances.find((q) => q.id === id); return i ? app.asm().parts[i.part]?.part : null; } }; for (const d of STACK_TOOLS) T({ ...d, run: (a = {}) => { if (app.mode() !== 'assembly' || !app.asm()) throw new Error('Open an assembly first.'); return d.exec(SK, a); } }); }   // 0.16 MW.1798
    if (app.partLinks) { const LT = { links: () => app.partLinks(), asm: () => app.asm() }; for (const d of LINK_TOOLS) T({ ...d, run: (a = {}) => { if (app.mode() !== 'assembly' || !app.asm()) throw new Error('Open an assembly first.'); return d.exec(LT, a); } }); }   // 0.14 MW.359
  }
  // features_list and the history / parameter / configuration tools: feature-edit.js (PY.2), the same code the headless CLI runs
  T({ name: 'params_list', group: 'read', untrusted: true, title: 'List parameters', description: 'The part\'s parameters (name, expression, value, and where the value came from when recorded; guesses lists those still guessed) and every number an equation can drive (key, label such as "Extrude1 depth", value, the equation when driven).',
    run: async () => { partMode(); return paramRows(app.part()); } });
  T({ name: 'mass_properties', group: 'read', title: 'Mass properties', description: 'Volume, surface area, center of mass and the inertia tensor about it; the mass when the part has a material. From the triangle mesh.',
    run: async () => { partMode(); await app.built(); return massOf(app.part(), app.regen()); } });
  T({ name: 'print_check', group: 'read', title: 'Check for 3D printing', description: 'What the Check for 3D printing window judges, for the open part: ok, problems (a slicer may fail: open, nonmanifold, flipped, inverted, selfintersect, empty), and every warning (bed: larger than the bed; nobase; overhang with share and angle; tiny; overlap; touch; tip), whatever the person chose to show. supportAngle is the part\'s Support angle (degrees from upright, 45 when none is set). Sizes in mm, standing Z up as it prints. Changes nothing.',
    run: async () => {
      partMode(); await app.built();
      const { printReport } = await import('./print-report.js');
      let bed = null;
      try { bed = JSON.parse(localStorage.getItem('partcraft.settings') || '{}').bed; } catch { /* no saved settings: no bed */ }
      return roundNumbers(printReport(app.part(), app.regen(), { bed, M: app.manifold() }));
    } });
  T({ name: 'print_warp_estimate', group: 'read', title: 'Warp estimate', description: 'MW.1641: an ESTIMATE, not a prediction of a real print, of how the open part lifts and bends when it is printed: built up in bands of layers from the bed, each band shrinking as it sets (one shrink figure per material; linear elastic; no heat history, softening, cooling after the warm bed, infill, supports or brim). Returns the largest bend off the bed (bendMm, bendShare of the longest side, bendAt), whether a corner is likely to come loose (cornerPullMPa against pullLimitMPa, a rule of thumb), the largest pull on the bed and where, stresses, and the cube size and band count used. Places are printer mm, Z up, as the part lies. It can take a minute or more on a large part. print_check then carries the same figures as warp. Changes nothing.',
    inputSchema: { type: 'object', properties: { material: { type: 'string', enum: ['PLA', 'PETG', 'ABS', 'ASA', 'PC'], description: 'Default: the part\'s print material when it is one of these, else PLA.' }, steps: { type: 'integer', minimum: 1, maximum: 40, description: 'Build steps (default 12).' }, cube: { type: 'number', minimum: 0.1, maximum: 100, description: 'Cube size in mm (default: chosen from the part).' }, down: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3, description: 'A way of laying it: the direction in part axes (Y up) that faces the bed, e.g. [0,-1,0] as drawn, [1,0,0] on its right side. Default: the part\'s kept way.' } }, additionalProperties: false },
    run: async (a = {}) => {
      partMode(); await app.built();
      const [W, U, OR, B] = await Promise.all([import('./print-warp.js'), import('./print-warp-ui.js'), import('./print-orient.js'), import('./bodies.js')]);
      const part = app.part(), src = app.regen()?.mesh ? B.exportBodies(part, app.regen(), { hidden: false }).mesh : null;
      if (!src?.indices?.length) throw new Error('There is no solid to print.');
      const down = a.down || part.print?.down || null;
      if (down && !(Math.hypot(...down) > 1e-6)) throw new Error('down must be a direction, not zero.');
      const mesh = { positions: OR.placeForCheck(src.positions, down ? down.map((v) => v / Math.hypot(...down)) : null).pos, indices: src.indices };
      const kept = part.printChoice?.material;
      const material = a.material || (W.MATERIALS[kept?.kind] ? kept.kind : 'PLA');
      const figures = W.figuresOf(material, !a.material || kept?.kind === a.material ? kept?.warp : null);
      const w = app.computeWorker(['thermal-worker.js'], { name: 'PartCraft assistant warp estimate' });
      try {
        const r = await U.runWarp(mesh, { material: figures, ...(a.steps ? { steps: a.steps } : {}), ...(a.cube ? { cell: a.cube } : {}) }, undefined, w);
        r.material = material;
        const summary = W.warpSummary(r);
        W.rememberWarp(part.name || 'part', summary, W.warpSignature(mesh));
        return roundNumbers(summary);
      } catch (e) {
        const we = U.warpError(e);
        if (we?.code === 'too_large') throw new Error('The part needs about ' + we.data.n + ' cubes of that size; the limit is ' + we.data.max + '. Try cube ' + we.data.cell + '.');
        if (we) throw new Error('No estimate: ' + we.code.replace(/_/g, ' ') + '.');
        throw e;
      } finally { w.terminate(); }
    } });
  T({ name: 'object_fit_check', group: 'read', title: 'Fit against the object', description: 'The part\'s own solids checked against a reference body (the scanned or measured thing it is made to hold). Returns, per object: verdict (nofit: they overlap; tight: somewhere closer than play; loose: nowhere nearer than playMax; fits), overlap volume and places, the smallest gap and its two points, the places too close, the share of the object\'s surface near the part, the play on each of the six sides, and entry: the way out along each axis (+y is up) and, when blocked, after how far. estimated: true means the object is not a closed mesh. Part coordinates, Y up, mm. Changes nothing.',
    inputSchema: { type: 'object', properties: { object: { type: 'string', maxLength: 40, description: 'Reference body id; every reference body when left out.' }, play: { type: 'number', minimum: 0, maximum: 20, description: 'The play wanted, mm (default: the part\'s Print clearance, else 0.3).' }, playMax: { type: 'number', minimum: 0, maximum: 100, description: 'The largest play that still counts as fitting, mm (default 1).' }, direction: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3, description: 'One way out to test instead of the six axis ways.' } }, additionalProperties: false },
    run: async (a = {}) => {
      partMode(); await app.built();
      const { objectFitReport } = await import('./print-report.js');
      const list = objectFitReport(app.part(), app.regen(), app.manifold(), { object: a.object || null, play: a.play, playMax: a.playMax, dir: a.direction || null });
      if (!list.length) throw new Error(a.object ? 'There is no reference body "' + a.object + '".' : 'The part has no reference body to check against.');
      return roundNumbers({ objects: list });
    } });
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
  // 0.16 MW.1490: what the file says about itself; the description can be set
  T({ name: 'part_description', group: 'edit', untrusted: true, title: 'Description and creation date', description: 'The description and the creation time of the open part, or of the open assembly. With description: sets it (up to 2000 characters, line breaks kept; "" removes it), one undo step. The creation time cannot be changed.',
    inputSchema: { type: 'object', properties: { description: { type: 'string', maxLength: 2000 } }, additionalProperties: false },
    run: async (a) => {
      const asm = app.mode() === 'assembly' && !!app.asm?.();
      const doc = () => (asm ? app.asm() : app.part());
      if (a.description !== undefined) {
        const words = cleanDescription(a.description), label = PREFIX + 'description';
        if (asm) app.commitAsm(label, () => { setDescription(doc(), words); }); else app.commit(label, () => { setDescription(doc(), words); });
        if (!asm) await app.built();
      }
      return { kind: asm ? 'assembly' : 'part', name: doc().name, created: doc().created || null, description: doc().description || '' };
    } });
  // 0.16 MW.1524: an opened plate read back as sketch, Extrude, Holes and patterns (plate-read.js)
  T({ name: 'plate_from_body', group: 'edit', rollbackPreview: true, title: 'Editable plate from an opened body', description: 'Read the one opened STEP or mesh body of the part as a flat plate: thickness, outline pieces, windows, holes by kind and size, hole patterns (grid, row, bolt circle), the rounding used, and how far the rebuilt features stand from the file. With apply true it builds them as one undo step (outline sketch, Extrude, Holes, patterns) and hides the opened body, kept as a reference body. A body that is no flat plate is refused with the reason. Without apply it changes nothing. Millimeters.',
    inputSchema: { type: 'object', properties: { apply: { type: 'boolean', description: 'Build the features.' } }, additionalProperties: false },
    run: async (a) => {
      partMode();
      await app.built();
      const PR = await import('./plate-read.js'), K = await import('./kernel.js'), M = app.manifold();
      const source = PR.plateSource(app.part()), res = PR.tryPlate({ P: await import('./part.js'), K, M }, source);
      const facts = PR.plateFacts(res);
      if (!res.read.ok) facts.reason = PR.plateWhy(res.read, t);
      if (!a.apply || !res.read.ok) return facts;
      const label = PREFIX + 'editable plate';
      app.commit(label, () => { PR.makeEditable({ addFeature }, app.part(), PR.plateSource(app.part()), res.read, res.check); });
      await app.built();
      const d = describePart(app.part(), app.regen());
      return { ...facts, undo: label, failing: d.failing, solid: d.solid };
    } });
  // 0.16 MW.1427: threads modelled as geometry (an opened STEP or mesh file): the list, and making chosen ones plain
  const threadRows = async () => { partMode(); await app.built(); const r = app.regen(); return (await import('./thread-find.js')).findThreads(r?.mesh, r?.faces); };
  const threadFacts = (r) => roundNumbers({ n: r.n, where: r.kind, size: r.size, form: r.form, major: r.major, minor: r.minor, pitch: r.pitch, starts: r.starts, hand: r.hand, length: r.length, tapered: r.taper !== 0, sure: r.sure, why: r.why, axis: r.axis, from: r.from, to: r.to });
  T({ name: 'part_find_threads', group: 'read', untrusted: true, title: 'Find modeled threads', description: 'Find the threads modeled as real geometry in the built part (for example in an opened STEP or mesh file): each with where it is (outside or inside), size when a listed one fits (else null), major and minor diameter, pitch, starts, hand, length in mm, how sure and why. leftOut lists shapes that look a little like threads and are none (knurl, ring grooves, coil). Changes nothing.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    run: async () => { const f = await threadRows(); return { units: 'mm', threads: f.threads.map(threadFacts), leftOut: f.out.map((x) => x.why), triangles: app.regen()?.mesh ? app.regen().mesh.indices.length / 3 : 0 }; } });
  T({ name: 'part_plain_threads', group: 'edit', title: 'Make modeled threads plain', description: 'Turn modeled threads (the numbers n from part_find_threads) into plain cylinders or cones with an ordinary cosmetic Thread step on each: a shaft is filled to the thread\'s major diameter, a hole is left at the tap drill size. The opened body is not changed; one undo step for each thread.',
    inputSchema: { type: 'object', properties: { threads: { type: 'array', items: { type: 'integer', minimum: 1 }, minItems: 1, maxItems: 200 } }, required: ['threads'], additionalProperties: false },
    run: async (a) => {
      const f = await threadRows(), missing = a.threads.filter((n) => !f.threads[n - 1]);
      if (missing.length) throw new Error('There is no thread ' + missing.join(', ') + '. part_find_threads lists ' + f.threads.length + '.');   // i18n-ignore: a tool's answer to the assistant
      const { plainInto } = await import('./plain-thread.js'), before = app.regen().mesh.indices.length / 3, done = [];
      for (const n of [...new Set(a.threads)]) {
        const row = f.threads[n - 1], label = PREFIX + 'make thread ' + n + ' plain';
        let made = null;
        app.commit(label, () => { made = plainInto(app.part(), row, addFeature); });
        await app.built();
        done.push({ n, undo: label, plain: made.plain.name, thread: made.thread?.name || null });
      }
      const d = describePart(app.part(), app.regen());
      return { made: done, trianglesBefore: before, trianglesAfter: app.regen().mesh.indices.length / 3, failing: d.failing, solid: d.solid };
    } });
  T({ name: 'feature_largest_fit', group: 'read', untrusted: true, title: 'Largest size that fits', description: 'For a Fillet, Chamfer, Shell, Offset face or Move face step refused because its size is too large (its row carries a code such as round_no_fit, chamfer_no_fit, rim_shared, shell_no_fit, offset_no_fit or move_no_fit): the largest size that builds a true result (the round or bevel on every picked edge; the closed shell with its walls; the closed body with the face moved), found by trial rebuilds of a copy (at most 14). Returns values in millimeters (both distances where there are two, in the same ratio; a negative distance stays negative), value (the driving one), trials and ms, or a reason (none). Changes nothing: set the values with the editing tools.',
    inputSchema: obj({ feature: { type: 'string', description: 'The step, by name or id.' } }, ['feature']),
    run: async (a) => {
      partMode();
      await app.built();
      const p = app.part(), f = p.features.find((x) => x.id === a.feature || x.name === a.feature);
      if (!f || !SIZE_FEATURES.has(f.type)) throw new Error('No Fillet, Chamfer, Shell, Offset face or Move face step "' + a.feature + '" in the part.');
      const r = app.regen()?.results?.get(f.id);
      if (!r || r.status !== 'error' || !SIZE_CODES.has(r.info?.code)) return { feature: f.name, status: r?.status || 'not built', reason: 'not refused for its size' };
      try { return { feature: f.name, units: 'mm', ...(await largestThatFits({ part: p, featureId: f.id, build: app.trialBuild, current: app.regen(), info: r.info })) }; } finally { app.endTrials(); }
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
      const warning = rangeWarning(app.part(), a.name);   // MW.1504
      return { ...r, undo: label, ...(warning ? { warning } : {}), failing: d.failing, solid: d.solid };
    } });
  installFormTools(T, app, { assembly: () => assembly(), label: PREFIX });   // 0.16 MW.1504: form_get, form_set
  for (const d of partLinkTools(app)) T(d);
  for (const d of placeToolDefs(app)) T(d);   // 0.16 MW.1810
  // PY.2: the feature history as tools (feature-edit.js). One implementation; Python (cadcraft), assistants and the CLI call it.
  const FE = { prefix: PREFIX, buildPart: app.buildPart ? (p) => app.buildPart(p) : null, part: () => app.part(), regen: () => app.regen(), built: () => app.built(), commit: (l, fn) => app.commit(l, fn),
    check: () => { partMode(); if (app.mode() === 'sketch') throw new Error('A sketch is open for editing in the window; finish it first.'); },
    revert: async () => { app.undo(); if (app.dropRedo) app.dropRedo(); }, rebuild: app.rebuild ? () => app.rebuild() : null };
  for (const d of FEATURE_TOOLS) T({ ...d, run: (a) => d.exec(FE, a) });
  // 0.14 MW.251: the notes on the part (note-tools.js). A note change is one undo step without a rebuild, signed with the assistant's name.
  const NT = { ...FE, change: (l, fn) => app.change(l, fn) };
  for (const d of NOTE_TOOLS) T({ ...d, run: (a, ctx) => d.exec(NT, a, ctx && ctx.client) });
  // 0.16 MW.1597: an arrow on a spot in the person's view (spot-ui.js): a part or an assembly; only the view and the section move
  if (app.spot) for (const d of SPOT_TOOLS) T({ ...d, run: async (a = {}) => { await (app.mode() === 'assembly' ? app.asmBuilt() : app.built()); return d.exec(app.spot(), a); } });
  // 0.14 MW.369: the printer and material lists and the part's choice (print-tools.js): one undo step, no rebuild
  const PT = { part: () => app.part(), lists: () => loadPrintLists(), change: (l, fn) => app.change(l, fn), setNozzle: null, light: () => window.ccPartPrint?.light(), study: () => window.ccPartPrint?.study() };   // light: MW.1640; study: MW.1800
  for (const d of PRINT_TOOLS) T({ ...d, run: (a) => { partMode(); return d.exec(PT, a); } });
  // 0.16 MW.1776: workshop_get and workshop_fit (workshop-tools.js): the person's own list, read only
  const WS = { workshop: () => loadWorkshop(), stores: () => ({ printers: loadPrintLists().printers, machines: savedMachines() }), solid: () => ({ part: app.part(), regen: app.regen() }) };
  for (const d of WORKSHOP_TOOL_DEFS) T({ ...d, run: async (a) => { if (d.name === 'workshop_fit') { partMode(); await app.built(); } return d.exec(WS, a); } });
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
  // 0.16 MW.1636: bend_test_check (bend-test.js): the Bend test window's own module, read only, no part needed
  for (const d of BEND_TOOL_DEFS) T({ ...d, run: (a) => d.exec(a || {}) });
  // 0.15 MW.635: Script steps in the history. One undo step each; the page's sealed runner runs the text; the checks are measured again after.
  const SST = { ...FE, massOf, keepChecks: true, dirty: () => app.dirty?.(), scriptsDone: () => (app.scriptsDone ? app.scriptsDone() : Promise.resolve()) };
  for (const d of SCRIPT_STEP_TOOLS) T({ ...d, run: (a, ctx) => d.exec(SST, a, ctx && ctx.client) });
  // FX.1027: the drawing's views, dimensions and sheets: one undo step, no rebuild; an open sheet redraws
  const DT = { ...NT, built: () => app.built(), refresh: app.drawingRefresh || null,
    compose: app.drawingCompose ? (d) => app.drawingCompose(d) : null, files: app.drawingFiles ? (f, sid, o) => app.drawingFiles(f, sid, o) : null, allowed: (g) => C.groups.includes(g),
    write: async (f, a) => out(f.bytes, f.name, f.mime, a) };   // 0.15 FX.1027: balloons, notes, weld symbols, alignment lines and drawing_export
  for (const d of DRAWING_TOOLS) T({ ...d, run: (a) => { partMode(); return d.exec(DT, a); } });
  // 0.14 MW.361: the machining and molding checks (make-tools.js): read only, nothing changes in the part
  for (const d of MAKE_TOOLS) T({ ...d, run: (a) => d.exec({ part: () => app.part(), regen: () => app.regen(), built: () => app.built(), manifold: () => app.manifold?.() }, a) });
  // 0.14 MW.357: restore points (restore-tools.js): adding one and bringing one back are each one undo step.
  const RT = { ...NT, commit: (l, fn) => app.commit(l, fn), check: () => partMode(), picture: app.picture || null, built: () => app.built(), regen: () => app.regen(), buildPart: (p) => app.buildPart(p) };
  for (const d of RESTORE_TOOLS) T({ ...d, run: (a, ctx) => d.exec(RT, a, ctx && ctx.client) });
  // 0.16 MW.1493: Compare with a file, run on the file the person chose on its card (compare-tools.js)
  if (app.compare) for (const d of COMPARE_TOOLS) T({ ...d, run: (a) => { partMode(); return d.exec({ compare: app.compare }, a); } });
  // 0.16 MW.1166: the steps of the assistant (assist-steps.js): list them, go back to before one
  if (app.assistSteps) {
    const AT = { prefix: PREFIX, steps: app.assistSteps, part: () => app.part(), built: () => app.built(), commit: (l, fn) => app.commit(l, fn),
      check: () => { if (app.mode() === 'sketch') throw new Error('A sketch is open for editing in the window; finish it first.'); },
      // 0.16 MW.1512: a step of an assembly goes back through the assembly's undo history
      apply: async (label, text) => { if (app.mode() === 'assembly') { app.putAsmStep(label, text); await app.asmBuilt(); } else await app.commit(label, () => { putPartBack(app.part(), text); }); } };
    for (const d of ASSIST_STEP_TOOLS) T({ ...d, run: (a) => d.exec(AT, a) });
  }
  // 0.16 MW.1447: the conversation kept with the part (talk-tools.js): no undo step of the model and no rebuild
  if (app.talk) {
    // MW.1502: while an assembly is open the conversation is the assembly's own
    const TT = { part: () => app.talk.doc(), handIn: (d) => app.talk.handIn(d), items: () => app.talk.asmItems() /* MW.1448 */, assembly: () => app.talk.asmInfo() };
    for (const d of TALK_TOOLS) T({ ...d, run: (a, ctx) => d.exec(TT, a, ctx && ctx.client) });
    track?.onKept?.((s) => app.talk.step(s));
  }
  // 0.14 MW.454: the code templates (code-tools.js), read only
  for (const d of CODE_TOOLS) T({ ...d, run: (a) => d.exec({ part: () => app.part() }, a) });
  // the script functions and technique guides (script-ref-tools.js), read only
  for (const d of SCRIPT_REF_TOOLS) T({ ...d, run: (a) => d.exec(null, a) });
  // 0.14 MW.398: versions of the part offered as tiles (version-tools.js). Group edit because it opens a card for the person; the part
  // itself is not changed and no undo step is made: only the person's click on "Use this one" (versions-ui.js) applies a version.
  // 0.16 MW.1598: the rough sketch an assistant shows before it builds (rough-tools.js; the bar and the drawing are rough-ui.js)
  if (app.rough) {
    const RS = { store: app.rough.store, sig: app.rough.sig,
      check: () => {
        if (app.mode() === 'sketch') throw new Error('A sketch is being edited in the window, so a rough sketch cannot be shown. Ask the person to finish it first.');
        if (app.mode() === 'drawing') throw new Error('A drawing sheet is open, so a rough sketch cannot be shown. Ask the person to leave the drawing.');
      } };
    for (const d of ROUGH_TOOLS) T({ ...d, run: (a, ctx) => d.exec({ ...RS, signal: ctx?.signal }, a, ctx && ctx.client) });
  }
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
    run: async (a, ctx) => {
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
        const r = await untilStopped(ctx?.signal, () => eng.stop(), () => eng.run(source, { lang, file, budget: a.budget, part: model || undefined, params, libBase: new URL('./craftlib/', import.meta.url).href }));   // MW.1803
        return { ok: !!r.ok, ...(r.error ? { error: r.error } : {}), printed: prints.join('').split('\n').slice(0, 2000), displayed: displays, variables: (r.vars || []).map((v) => v.name || v).slice(0, 200), ms: r.ms };
      } finally { try { eng.stop(); } catch { /* gone */ } }
    } });
  // ---- MW.1686: one program builds or changes the part in one call (program-run.js); the same sealed worker, the same `part` calls, one undo step
  const programEnv = (signal) => ({
    prefix: PREFIX, mode: () => app.mode(), part: () => app.part(), regen: () => app.regen(), built: () => app.built(), commit: (l, fn) => app.commit(l, fn),
    undoDepth: () => app.undoDepth(), undo: () => app.undo(), dropRedo: () => app.dropRedo(), relabelUndo: (l) => { app.relabelUndo(l); app.assist?.rename(app.undoTop?.(), l); },
    squash: (n, l) => { for (let i = n; i > 1; i--) { app.assist?.forget(app.undoTop?.()); app.foldUndo(); } app.relabelUndo(l); app.assist?.rename(app.undoTop?.(), l); },
    ...(app.holdRedo ? { holdRedo: app.holdRedo } : {}),
    // MW.1803: Stop ends the worker at once, also while it is still starting
    run: (source, { timeLimitMs, partPicture: picture }) => untilStopped(signal, () => { const e = programEngine; programEngine = null; e?.terminate(); }, async () => {
      const { createEngine } = await import('./cs-client.js');
      const { runInWorker } = await import('./program-run.js');
      const { model, params } = scriptPart(app.part(), app.regen());
      // one worker stays for the programs, so the type checker is read once; a program stopped at its time limit ends it
      if (signal?.aborted) return { ok: false, stopped: true, error: { message: STOPPED_MESSAGE, line: 0 } };
      const engine = programEngine ||= createEngine({ makeWorker: () => app.computeWorker(['cs-worker.js'], { name: 'assistant-program' }), onPrint: (s) => { if (programPrints.length < 4000) programPrints.push(String(s)); } });
      programPrints = [];
      try {
        await engine.clear();   // no variable of the program before is seen
        return await runInWorker(engine, source, { signal /* MW.1803 */, timeLimitMs, partPicture: picture, part: model || undefined, params, libBase: new URL('./craftlib/', import.meta.url).href, prints: programPrints });
      } catch (e) { engine.terminate(); if (programEngine === engine) programEngine = null; throw e; }   // only its own: a stopped call may fail late
    }) });
  let programEngine = null, programPrints = [], programTurn = Promise.resolve();   // one program at a time
  T({ ...PROGRAM_TOOL, rollbackPreview: true, run: (a = {}, ctx) => {
    partMode();
    const next = programTurn.then(() => { if (ctx?.signal?.aborted) throw new Error(STOPPED_MESSAGE); return programRun(programEnv(ctx?.signal), a); });
    programTurn = next.catch(() => {});
    return next;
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
  T({ ...PPTX_TOOL, run: (a) => exportPresentation(app, a, out) });   // MW.1661
  T({ name: 'part_export', group: 'export', title: 'Export the part', description: 'The built solid as STL, 3MF, STEP (exact solids, as File › Export writes it: true planes, cylinders, cones and tori where the kernel knows them; AP242 by default, AP214 or AP203 (edition 2) with schema; the reply says how many faces came out exact and how many faceted), OBJ, GLB, PLY (one object in the part\'s color; OBJ and PLY in millimeters, GLB in meters; OBJ, PLY and GLB Y up unless the Up axis setting says Z up (GLB is always Y up, 3MF always Z up); STL Z up unless that setting says Y up; the Facets setting applies; OBJ without a material file) or OpenUSD (.usdz, .usda, .usdc, with its material and mass; up: y or z, default y for .usdz and z for .usda and .usdc unless the Up axis setting says one of them), as File › Export writes them. With an assembly open: the whole assembly as its Export menu writes it (stl, 3mf, obj, glb, ply, usdz; step only where that menu offers it). savedView (a saved view\'s name or id) writes only the parts or bodies that view shows, without changing the screen; without it the choice kept in the file applies. With a path (Studio) it is written there, else it downloads.',
    inputSchema: obj({ format: { description: 'stl, 3mf, step (exact), obj, glb, gltf, ply, usdz, usda or usdc.', type: 'string', enum: Object.keys(EXPORT_KINDS) }, schema: { description: 'STEP only: AP242 (default), AP214 or AP203 (edition 2).', type: 'string', enum: ['AP242', 'AP214', 'AP203'], default: 'AP242' }, faceNames: { description: 'STEP only: write each face with its name (Name the faces).', type: 'boolean', default: false }, faceList: { description: 'STEP with faceNames: also give the list of the names as CSV in the reply.', type: 'boolean', default: false }, bodiesAsProducts: { description: 'STEP of a part with two or more bodies: each body is written as its own product under the part (default false: one product holds every body).', type: 'boolean', default: false }, assembly: { description: 'STEP of an assembly only: as_assembly (default) keeps part names, sub-assemblies, copies and colors (AP203 carries no colors); one_part writes every copy as a solid of one product.', type: 'string', enum: ['as_assembly', 'one_part'], default: 'as_assembly' }, unit: { description: 'STL, 3MF and OBJ: the unit of the numbers, mm, m or in (default: the Unit of mesh files setting, mm). GLB and glTF: meters unless mm is asked for.', type: 'string', enum: ['mm', 'm', 'in'] }, up: { description: 'USD only: the file\'s up axis, y or z. Default: .usdz y (viewers on phones), .usda and .usdc z; the Up axis setting, when Y up or Z up, applies to all three.', type: 'string', enum: ['y', 'z'] }, savedView: { description: 'A saved view (name or id): export only what it shows.', type: 'string', maxLength: 200 }, objects: { description: '3MF only: which objects the file holds: setup (as set up in the part, the default), each (every body its own object) or one (all bodies as one object). An assembly: each (every part its own object) or one.', type: 'string', enum: ['setup', 'each', 'one'] }, path: PATH, overwrite: { description: 'true replaces an existing file at the path (default false: an existing file is never overwritten).', type: 'boolean', default: false } }, ['format']),
    run: async (a) => {
      if (a.objects !== undefined && a.format !== '3mf') throw new Error('objects is for 3mf.');
      const asm = app.mode() === 'assembly';   // MW.1479
      await (asm ? app.asmBuilt() : app.built());
      if (a.up !== undefined && !/^usd[zac]$/.test(a.format)) throw new Error('up is for usdz, usda and usdc.');
      if (a.path && !new RegExp('\\.' + EXPORT_KINDS[a.format].ext + '$', 'i').test(a.path)) throw new Error('A ' + a.format.toUpperCase() + ' file ends in .' + EXPORT_KINDS[a.format].ext + '.');
      const doc = asm ? app.asm() : app.part();
      const view = a.savedView !== undefined ? findExportView(doc, a.savedView) : null;   // unknown: refused, naming the views
      if (asm) {
        const cmd = { stl: 'export-stl', '3mf': 'export-3mf', obj: 'export-obj', glb: 'export-glb', gltf: 'export-gltf', ply: 'export-ply', usdz: 'export-usd', step: a.schema === 'AP214' ? 'export-step214' : a.schema === 'AP203' ? 'export-step203' : 'export-step' }[a.format];
        if (!cmd) throw new Error('An assembly is exported as stl, 3mf, step, obj, glb, gltf, ply or usdz.');
        const got = [], said = [];
        await app.asmExport(cmd, { assist: true, up: a.up, unit: a.unit, objects: a.objects === 'setup' ? undefined : a.objects, stepAs: a.assembly === 'one_part' ? 'one' : 'assembly', view: view?.id, download: (data, name) => got.push({ data, name }), status: (text) => said.push(text) });
        if (!got.length) throw new Error(said.at(-1) || 'Nothing was written.');
        const bytes = new Uint8Array(await new Blob([got[0].data]).arrayBuffer());
        return { format: a.format, bytes: bytes.length, note: said.join(' '), ...(await out(bytes, got[0].name, EXPORT_KINDS[a.format].mime, a)) };
      }
      const shown = view || exportView(app.part());
      const regen = shown && app.regen()?.faceBody ? exportRegen(app.part(), app.regen(), { savedView: shown.id }) : app.regen();
      if (shown && regen?.mesh && !regen.mesh.indices.length) throw new Error('The saved view "' + shown.name + '" hides every body: nothing to export.');
      const x = await exportBytes(regen, a.format, app.fileBase(), app.part(), { up: a.up, unit: a.unit, schema: a.schema, faceNames: a.faceNames, faceList: a.faceList, bodiesAsProducts: a.bodiesAsProducts, objects: a.objects });
      return { format: a.format, bytes: x.bytes.length, ...(x.list ? { faceList: x.list } : {}), ...(x.faces ? { schema: x.schema, faces: x.faces } : {}), ...(x.note ? { note: x.note } : {}), ...(await out(x.bytes, app.fileBase() + '.' + x.ext, x.mime, a)) };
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

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * part.js — the part document: an ordered feature history (DOM-free). Saved as JSON
 * (`<name>.partcraft.json`, format 'partcraft', version 1). Geometry is never stored: kernel.js
 * rebuilds the solid from the history every time.
 *
 *   part = { format, version, name, units:'mm', resolution, seq, rollback, features: [feature] }
 *   rollback: null (build everything) or the number of features built (0 … features.length)
 *
 * Features (each { id, type, name, suppressed? }):
 *   sketch   { plane: PlaneRef, sketch }                                     (sketch.js data)
 *   extrude  { sketch, op:'add'|'cut', end:'blind'|'mid'|'through', depth, reverse }
 *   revolve  { sketch, op, axis: lineId|null (null = first construction line), angle (degrees) }
 *   hole     { sketch, kind:'simple'|'cbore', d, depth, through, cboreD, cboreDepth, reverse }   at the sketch's points
 *   lpattern { seeds:[featureId], dir: DirRef, count, spacing, reverse }
 *   cpattern { seeds:[featureId], axis: DirRef, count, angle, reverse }  (360 = equal spacing all round)
 *   both may carry skip:[n] (0.13 MW.5, pattern-skip.js; written only when used, file version 3): the copy numbers left out
 *   mirror   { seeds:[featureId] | 'body', plane: PlaneRef }
 *   fillet   { edges: [EdgeRef], r }          (exact kernel only) constant-radius round
 *   chamfer  { edges: [EdgeRef], d }          (exact kernel only) equal-distance chamfer
 *   shell    { faces: [FaceRef], t, outward } (exact kernel only) hollow the body, the picked faces open
 *   import   { file, step, up:'z'|'y' }       (exact kernel only) a solid read from STEP text (kept in the file)
 *            { file, mesh, units, up, op, report }   (0.7 D7.49, version 5; the mesh kernel) a body from an STL / OBJ / 3MF mesh:
 *            mesh = meshimport.js encodeMesh (repaired, in the file's units and axes), units = UNITS key, op 'add'|'cut'|'intersect',
 *            (0.9.1: mesh.s / mesh.f = the exact round surfaces a STEP file gave and each triangle's, optional)
 *            report = what the import repaired and what stayed open (meshimport.js readReport)
 *            (0.12, optional: names and colours an add-on's STEP reader gave, in mesh order: solids = [{ name, colour?: '#rrggbb', tris }] (Σ tris = mesh.nt), body ids
 *            f<n>, f<n>:2 … as bodies.js names them; fcol = { p: ['#rrggbb'], r: [count, paletteIndex | -1, …] } a face colour per triangle, over the body's colour)
 *   generated { script: { lang, text }, inputs, op, up, gen, mesh, report, ran, sheet, log }   (0.8 CE.3, version 6; generated.js) a body a
 *            script made, kept like a body from a mesh; the file never needs the script to run to open, rebuild or print
 *   addonfeature { addon, kind, v, label, addonName, by, inputs, sketch?, stamp?, out?, fail? }   (0.12 ORS4.18, version 7; addon-features.js)
 *            a feature type an add-on registered; out = the plain solids it built, so the part builds without the add-on
 *   EdgeRef:  { faces: [faceName, faceName], at: [x,y,z] }   the edge between two named faces (brep.js), nearest `at`
 *   FaceRef:  { name: faceName, at: [x,y,z] }
 *
 *   drawing (optional): { section: null | { of:'front'|'top'|'right', at? }, detail: null | { of, at:[u,v], r, scale },
 *            notes: [gdt.js annotations], sheet?: SHEET_KEYS (absent = A3), title?: { TITLE_FIELDS }, revisions?: [{ rev, desc,
 *            date, by }] }   the drawing sheet's extra views, GD&T / surface-finish notes, size, title block, revisions (0.4)
 *   material (optional, 0.4): { name, density g/cm³ } (bom.js readMaterial) — the title block's material, mass properties
 *   studies (optional, version 3): { form?, simulation?, generative?, manufacture?, … }   per-workspace data; each key is
 *            read by the reader its workspace registered (registerStudyReader); a key nobody reads is refused.
 *            A file says version 3 only when it carries studies (fileVersion), so other parts stay version 2.
 *   params (optional, version 3; absent when empty): { vars:[{name, expr, note?}], links:[{target, expr}] } — global
 *            variables and equations (params.js); link targets are params-part.js keys "<featureId>.<field>" (f3.depth)
 *            and "<sketchFeatureId>.<constraintId>" (f1.k7). readPart checks it after the features (an equation on a
 *            number the file lacks is refused). Driven numbers keep their last resolved value in the features, so a
 *            reader that ignores params builds the same part.
 *   expects (optional, 0.13 MW.52; no version bump: an older reader ignores it): [{ id, kind, op, value | expr, value2 | expr2, tol?, note? }] — conditions on the built solid (expect.js); written only when not empty
 *   bimLink (optional, 0.10 SU.1814; cc-partlink readRef): { link, globalId, name, ifcClass, file, hash, rev } — this part IS a BIM element sent from BimCraft;
 *            Save back to BimCraft sends its shape home as an update. The element's geometry and its surroundings are not in the file. A reader that
 *            ignores the key opens the part as any other.
 *   configs (optional, version 3; 0.4 P18): { rows: [{ name, values: { <parameter>: number } }], active } — configurations
 *            (configs.js): named rows of driving-parameter values; the part as saved is built with its current parameters.
 *            0.6 LC.14: a row may carry `off: [feature id]` (features it turns off); a file with any such row is version 4,
 *            so a 0.5 PartCraft refuses it by its version instead of dropping the rows' features silently.
 *
 *   PlaneRef: { kind:'base', name:'front'|'top'|'right' }
 *           | { kind:'face', feature, face:'start'|'end'|'side', entity? }   follows the feature when it changes
 *           | { kind:'face', feature, face:'named', name }                   any named face of the exact kernel (brep.js)
 *           | { kind:'face', feature, face:'flat', entity }                  a flat face of an imported mesh (its plane's number, D7.49)
 *           | { kind:'fixed', o:[x,y,z], n:[x,y,z] }                          a plane that stays where it was picked
 *   DirRef:   { kind:'world', axis:'x'|'y'|'z' } | { kind:'line', sketch, entity } | { kind:'axis', feature } (a revolve's axis)
 *           | { kind:'fixed', o:[x,y,z], d:[x,y,z] }                          an edge picked on the model
 *   Design features (design-features.js, 2026-10-11): plane / axis / point (reference geometry), sweep, loft, draft, the new
 *   extrude / hole / chamfer / fillet options, PointRef, and PlaneRef / DirRef { kind:'ref', feature }. A file using any
 *   of them says version 3 (fileVersion), so a version-2 PartCraft refuses it by its version instead of by a feature.
 *   Freeform features (surface.js, 2026-10-11): form (a form.js cage), patch, surfloft, stitch, thicken, offsetsurf,
 *   extendsurf, trimsurf, gordon (curve network, gordon.js) — surface bodies live under the id of the feature that made
 *   them; also version 3.
 *   Structural members (weldment.js, 0.7 D7.50; version 5): member { segs: [{ sketch, line }], section, rotate, anchor, corner,
 *   caps, gussets } — steel sections along sketch lines, built by the mesh kernel.
 *   Body tools (bodies.js, 2026-10-11): combine, movebody, scalebody, pathpattern, body copies in l/cpattern (`bodies`),
 *   extrude / revolve op intersect | new; body ids follow brep-bodies.js trackBodies. Also version 3.
 *   bodyInfo (optional, version 3; 0.4): { <body id>: { name?, hidden? } } — bodies renamed or hidden in the view
 *            (bodies.js readBodyInfo; display only).
 *   addonBodies (optional, 0.8 DC.117; no version bump — an older PartCraft opens the part without them): { <add-on id>: { <group>: { name,
 *            bodies: [{ name, color, box | mesh, opacity?, at?, rotY? }] } } } — display bodies an add-on placed in the viewport
 *            (addons/addon-bodies.js readAddonBodies; never part of the solid).
 *   addonData (optional, 0.12 EC.22; no version bump): { <add-on id>: <one JSON object> } — an add-on's own data kept in the part file
 *            (addons/addon-data.js readAddonData: bounded, otherwise kept as written; api.file; never part of the solid).
 */
import { cleanStock } from './nest/nest-stock.js';
import { cleanJob } from './laser/laser-model.js';
import { newSketch, readSketch } from './sketch.js';
import { readNotes } from './gdt.js';
import { readViewSet, usesViewSet } from './drawing-model.js';
import { DESIGN_LABELS, DESIGN_BASE, DESIGN_EXACT_ONLY, DESIGN_DEFAULTS, designDeps, readDesign, readStart, usesDesign, HOLE_KINDS, makeReaders } from './design-features.js';
import { BODY_LABELS, BODY_BASE, BODY_EXACT_ONLY, BODY_DEFAULTS, bodiesDeps, readBodies, usesBodies, usesSplit, readBodyInfo } from './bodies.js';
import { SURFACE_LABELS, SURFACE_BASE, SURFACE_EXACT_ONLY, SURFACE_DEFAULTS, surfaceDeps, readSurface, usesSurface } from './surface.js';
import { SHEET_LABELS, SHEET_BASE, SHEET_EXACT_ONLY, SHEET_DEFAULTS, sheetDeps, readSheet, usesSheetMetal, usesSheetNewer } from './sheetmetal.js';
import { readPartParams } from './params-part.js';
import { ChunkHistory, chunkJournal } from './history/index.js';   // 0.10 PERF.21 / PERF.24
import { openBlock, takeNumber, savedCounter, narrowIds, idNumber, maxOf, OLD_LIMIT_9, FILE_IDS } from './history/ids.js';   // 0.11 DC.27: each session's feature ids from its own random tag
import { readRef as readBimLink } from './partlink/index.js';   // 0.10 SU.1814: the link to a BIM element
import { readConfigs } from './configs.js';
import { RIB_LABELS, RIB_BASE, RIB_EXACT_ONLY, RIB_DEFAULTS, readRib, usesRib } from './rib.js';
import { THREAD_LABELS, THREAD_BASE, THREAD_DEFAULTS, readThread, readHoleThread, usesThread } from './threads.js';
import { usesPatternSkip, usesPattern2, cleanSkip } from './pattern-skip.js';   // 0.13 MW.5: skip single copies of a pattern
import { cleanExpects } from './expect.js';   // 0.13 MW.52: what the part must stay true to (no file version: an older reader ignores the key)
import { cleanNotes } from './part-notes.js';   // 0.13 MW.65: numbered notes pinned to the part (no file version: an older reader ignores the key)
import * as HF from './history-folders.js';   // 0.13 MW.20: folders in the history (no file version: an older reader ignores the key)
import { usesHexMesh } from './hex-version.js';   // 0.13 MW.15: a simulation study on the curved hex mesh
import { HELIX_LABELS, HELIX_BASE, HELIX_DEFAULTS, readHelix, helixDeps, usesHelix } from './helix.js';   // 0.13 MW.2: the Helix curve and the Coil
import { RELIEF_LABELS, RELIEF_BASE, RELIEF_DEFAULTS, readCornerRelief, reliefDeps, usesCornerRelief } from './corner-relief.js';   // 0.13 MW.19: Corner relief
import { CELLGRID_LABELS, CELLGRID_BASE, CELLGRID_DEFAULTS, readCellgrid, usesCellgrid } from './cellgrid.js';   // 0.13 MW.27: cell grid
import { CUTTER_LABELS, CUTTER_BASE, CUTTER_DEFAULTS, readCutter, usesCutter } from './cutter.js';   // 0.13 MW.56: cutter from an outline
import { BOXLID_LABELS, BOXLID_BASE, BOXLID_DEFAULTS, readBoxlid, boxlidDeps, usesBoxlid } from './boxlid.js';   // 0.13 MW.21: box and lid
import { HARDWARE_LABELS, HARDWARE_BASE, HARDWARE_DEFAULTS, readHardware, hardwareDeps, usesHardware } from './hardware.js';   // 0.13 MW.30: printed hardware
import { GEAR_LABELS, GEAR_BASE, GEAR_DEFAULTS, readGear, gearDeps, usesGear } from './gear.js';   // 0.13 MW.18: gears
import { DOME_LABELS, DOME_BASE, DOME_DEFAULTS, readDome, usesDome } from './dome.js';   // 0.13 MW.43: dome
import { EMBOSS_LABELS, EMBOSS_BASE, EMBOSS_DEFAULTS, readEmboss, usesEmboss } from './emboss.js';   // 0.13 ORS4.26: emboss and engrave
import { KNURL_LABELS, KNURL_BASE, KNURL_DEFAULTS, readKnurl, usesKnurl } from './knurl.js';   // 0.13 MW.18: knurl
import { SHAPE_LABELS, SHAPE_BASE, SHAPE_DEFAULTS, readShape, shapeDeps, usesShape } from './shape.js';   // 0.13 MW.17: ready shapes
import { DEFEATURE_LABELS, DEFEATURE_BASE, DEFEATURE_DEFAULTS, usesDefeature } from './defeature-model.js';   // 0.13 MW.14: Defeature
import { readMaterial } from './bom.js';
import { readMate, readStdPart } from './mate-read.js';   // ORS4.16
import { decodeMesh, readReport, readImportStyles, UNITS } from './meshimport.js';
import { WELD_LABELS, WELD_BASE, WELD_DEFAULTS, readMember, usesMember, memberDeps } from './weldment.js';
import { GEN_LABELS, GEN_BASE, GEN_DEFAULTS, readGenerated, usesGenerated } from './generated.js';   // 0.8 CE.3: a script that adds a body
import { readAddonBodies } from './addons/addon-bodies.js';   // 0.8 DC.117: display bodies an add-on placed (API 1.1)
import { readAddonData } from './addons/addon-data.js';   // 0.12 EC.22: an add-on's own data in the part file (api.file)
import { readAddonFeature, usesAddonFeature, usesAddonRefs } from './addon-features.js';   // 0.12 ORS4.18: history features add-ons register
import { t } from './i18n.js';

export const FORMAT = 'partcraft';
export const VERSION = 8;   // 8 Helix/Coil, pattern skips, start offsets, sketch text (0.13 MW.2-MW.7); 2 added fillet, chamfer, shell, import, named face references and drawing notes; 3 added studies; 4 configurations that turn features off (0.6 LC.14); 5 bodies from meshes (0.7 D7.49); 6 Generated features (0.8 CE.3); 7 features add-ons register (0.12 ORS4.18); 1–6 open unchanged

// Each type's name for people. Getters, read when shown: workers and Node import this before the language catalog. The
// other modules' tables are getters too and are copied as getters (a spread would read them now).
export const FEATURE_LABELS = Object.defineProperties({
  get sketch() { return t('model.feature.sketch'); },
  get extrude() { return t('model.feature.extrude'); },
  get revolve() { return t('model.feature.revolve'); },
  get hole() { return t('model.feature.hole'); },
  get lpattern() { return t('model.feature.lpattern'); },
  get cpattern() { return t('model.feature.cpattern'); },
  get mirror() { return t('model.feature.mirror'); },
  get fillet() { return t('model.feature.fillet'); },
  get chamfer() { return t('model.feature.chamfer'); },
  get shell() { return t('model.feature.shell'); },
  get import() { return t('model.feature.import'); },
  get addonfeature() { return t('model.feature.addonfeature'); },   // 0.12 ORS4.18
},Object.assign({}, ...[DESIGN_LABELS, SURFACE_LABELS, BODY_LABELS, SHEET_LABELS, RIB_LABELS, THREAD_LABELS, HELIX_LABELS, DEFEATURE_LABELS, RELIEF_LABELS, SHAPE_LABELS, DOME_LABELS, BOXLID_LABELS, CUTTER_LABELS, HARDWARE_LABELS, CELLGRID_LABELS, GEAR_LABELS, KNURL_LABELS, EMBOSS_LABELS, WELD_LABELS, GEN_LABELS].map((L) => Object.getOwnPropertyDescriptors(L))));
/** Features only the exact (OpenCascade) kernel builds. */
export const EXACT_ONLY = new Set(['fillet', 'chamfer', 'shell', 'import', ...DESIGN_EXACT_ONLY, ...SURFACE_EXACT_ONLY, ...BODY_EXACT_ONLY, ...SHEET_EXACT_ONLY, ...RIB_EXACT_ONLY]);

export function newPart(name = 'Part1') {
  return { format: FORMAT, version: 2, name, units: 'mm', resolution: 64, seq: 1, rollback: null, features: [] };   // files: fileVersion()
}

export const featureById = (part, id) => part.features.find((f) => f.id === id) || null;
export const indexOf = (part, id) => part.features.findIndex((f) => f.id === id);
/** How many features are built (the rollback bar sits after this many). */
export const builtCount = (part) => (part.rollback === null ? part.features.length : Math.min(part.rollback, part.features.length));

function nextName(part, type, props = {}) {
  let base = { sketch: 'Sketch', extrude: 'Extrude', revolve: 'Revolve', hole: 'Hole', lpattern: 'LPattern', cpattern: 'CirPattern', mirror: 'Mirror', fillet: 'Fillet', chamfer: 'Chamfer', shell: 'Shell', import: 'Imported', addonfeature: 'AddonFeature', ...DESIGN_BASE, ...SURFACE_BASE, ...BODY_BASE, ...SHEET_BASE, ...RIB_BASE, ...THREAD_BASE, ...HELIX_BASE, ...WELD_BASE, ...GEN_BASE, ...DEFEATURE_BASE, ...SHAPE_BASE, ...BOXLID_BASE, ...CUTTER_BASE, ...CELLGRID_BASE, ...RELIEF_BASE, ...GEAR_BASE, ...HARDWARE_BASE, ...KNURL_BASE, ...EMBOSS_BASE, ...DOME_BASE }[type];
  let n = 1;
  if (type === 'shape' && typeof props.kind === 'string' && /^[a-z]{3,10}$/.test(props.kind)) base = props.kind[0].toUpperCase() + props.kind.slice(1);   // 0.13 MW.17: Box1, Cylinder1
  const names = new Set(part.features.map((f) => f.name));
  while (names.has(base + n)) n++;
  return base + n;
}

const DEFAULTS = {
  sketch: () => ({ plane: { kind: 'base', name: 'front' }, sketch: newSketch() }),
  extrude: () => ({ sketch: null, op: 'add', end: 'blind', depth: 10, reverse: false }),
  revolve: () => ({ sketch: null, op: 'add', axis: null, angle: 360 }),
  hole: () => ({ sketch: null, kind: 'simple', d: 6, depth: 10, through: true, cboreD: 11, cboreDepth: 6, reverse: false }),
  lpattern: () => ({ seeds: [], dir: { kind: 'world', axis: 'x' }, count: 3, spacing: 20, reverse: false }),
  cpattern: () => ({ seeds: [], axis: { kind: 'world', axis: 'y' }, count: 6, angle: 360, reverse: false }),
  mirror: () => ({ seeds: [], plane: { kind: 'base', name: 'right' } }),
  fillet: () => ({ edges: [], r: 2 }),
  chamfer: () => ({ edges: [], d: 1 }),
  shell: () => ({ faces: [], t: 2, outward: false }),
  import: () => ({ file: '', step: '', up: 'z' }),
  addonfeature: () => ({ addon: '', kind: '', v: 1, label: '', addonName: '', by: '0', inputs: {} }),   // 0.12 ORS4.18
  ...DESIGN_DEFAULTS,
  ...SURFACE_DEFAULTS,
  ...BODY_DEFAULTS,
  ...SHEET_DEFAULTS,
  ...RIB_DEFAULTS,
  ...WELD_DEFAULTS,
  ...GEN_DEFAULTS,
  ...THREAD_DEFAULTS,
  ...HELIX_DEFAULTS,
  ...DEFEATURE_DEFAULTS,
  ...SHAPE_DEFAULTS,
  ...RELIEF_DEFAULTS,
  ...GEAR_DEFAULTS,
  ...HARDWARE_DEFAULTS,
  ...BOXLID_DEFAULTS,
  ...CUTTER_DEFAULTS,
  ...CELLGRID_DEFAULTS,
  ...KNURL_DEFAULTS,
  ...EMBOSS_DEFAULTS,
  ...DOME_DEFAULTS,
};

/** Feature ids a face name depends on (same rule as brep.js nameFeatures). */
export function nameFeatures(name) {
  const out = new Set();
  const m = /^(f\d+)\./.exec(name || '');
  if (m) out.add(m[1]);
  for (const k of String(name || '').matchAll(/[@~](f\d+)/g)) out.add(k[1]);
  return [...out];
}

/** Insert a new feature at the rollback bar (or the end); the bar moves past it. Returns it. */
export function addFeature(part, type, props = {}) {
  const f = { id: 'f' + takeNumber(part), type, name: nextName(part, type, props), ...DEFAULTS[type](props.kind ?? props.mode), ...props };
  if (type === 'import' && f.mesh && !f.step) delete f.step;   // a body from a mesh carries no STEP text (D7.49)
  const at = builtCount(part);
  part.features.splice(at, 0, f);
  if (part.rollback !== null) part.rollback = at + 1;
  if (part.rollback !== null && part.rollback >= part.features.length) part.rollback = null;
  return f;
}

/** Feature ids this feature needs (sketch, the face its plane sits on, seeds, reference lines/axes). */
export function dependsOn(f) {
  const d = new Set();
  if (typeof f.sketch === 'string') d.add(f.sketch);
  const plane = f.type === 'sketch' || f.type === 'mirror' ? f.plane : null;
  if (plane && plane.kind === 'face') { d.add(plane.feature); if (plane.name) nameFeatures(plane.name).forEach((x) => d.add(x)); }
  if (Array.isArray(f.edges)) for (const e of f.edges) for (const n of e.faces) nameFeatures(n).forEach((x) => d.add(x));
  if (Array.isArray(f.faces)) for (const r of f.faces) nameFeatures(r.name).forEach((x) => d.add(x));
  if (Array.isArray(f.seeds)) f.seeds.forEach((s) => d.add(s));
  for (const r of [f.dir, f.axis && typeof f.axis === 'object' ? f.axis : null]) {
    if (!r) continue;
    if (r.kind === 'line') d.add(r.sketch);
    if (r.kind === 'axis') d.add(r.feature);
  }
  for (const x of designDeps(f, nameFeatures)) d.add(x);
  for (const x of helixDeps(f, nameFeatures)) d.add(x);
  for (const x of shapeDeps(f, nameFeatures)) d.add(x);
  for (const x of gearDeps(f, nameFeatures)) d.add(x);
  for (const x of hardwareDeps(f, nameFeatures)) d.add(x);
  for (const x of boxlidDeps(f, nameFeatures)) d.add(x);
  for (const x of reliefDeps(f)) d.add(x);
  for (const x of surfaceDeps(f)) d.add(x);
  for (const x of bodiesDeps(f)) d.add(x);
  for (const x of sheetDeps(f, nameFeatures)) d.add(x);
  for (const x of memberDeps(f)) d.add(x);
  if (f.plane && f.plane.kind === 'ref') d.add(f.plane.feature);
  return [...d];
}

/** Features that (directly) use `id`. */
export const dependents = (part, id) => part.features.filter((f) => dependsOn(f).includes(id));

/** Can feature `id` move to position `to` (index in the list after removal)? → { ok, reason } */
export function canMove(part, id, to) {
  const from = indexOf(part, id);
  if (from < 0 || to < 0 || to >= part.features.length) return { ok: false, reason: t('model.part.move.at_end') }; 
  if (to === from) return { ok: false, reason: t('model.part.move.there') };
  const f = part.features[from];
  const order = part.features.filter((g) => g !== f);
  order.splice(to, 0, f);
  const pos = new Map(order.map((g, i) => [g.id, i]));
  for (const g of order) {
    for (const d of dependsOn(g)) {
      if (pos.has(d) && pos.get(d) > pos.get(g.id)) {
        const dep = featureById(part, d);
        return { ok: false, reason: t('model.part.move.uses', { name: g.name, dep: dep.name }) };
      }
    }
  }
  return { ok: true };
}

export function moveFeature(part, id, to) {
  const ok = canMove(part, id, to);
  if (!ok.ok) return ok;
  const from = indexOf(part, id);
  const built = builtCount(part);
  const before = part.folders ? part.features.map((g) => g.id) : null;
  const [f] = part.features.splice(from, 1);
  part.features.splice(to, 0, f);
  if (before) HF.afterChange(part, before, id);
  if (part.rollback !== null) part.rollback = built;
  return { ok: true };
}

/** Delete features and everything that depends on them (returns the names removed). */
export function deleteFeatures(part, ids) {
  const gone = new Set(ids);
  let grew = true;
  while (grew) {
    grew = false;
    for (const f of part.features) if (!gone.has(f.id) && dependsOn(f).some((d) => gone.has(d))) { gone.add(f.id); grew = true; }
  }
  const built = builtCount(part);
  const before = part.features.slice(0, built).filter((f) => gone.has(f.id)).length;
  const names = part.features.filter((f) => gone.has(f.id)).map((f) => f.name);
  const order = part.folders ? part.features.map((f) => f.id) : null;
  part.features = part.features.filter((f) => !gone.has(f.id));
  if (order) HF.afterChange(part, order);
  if (part.rollback !== null) { part.rollback = built - before; if (part.rollback >= part.features.length) part.rollback = null; }
  return names;
}

/** The version a file of this part needs: 4 when a configuration turns features off, 3 with studies (a version-2 reader
 *  would drop them silently), else 2. */
/** 0.13 (MW.2, MW.5, MW.6, MW.7): a Helix or Coil, skipped pattern copies, a start offset or face, sketch text. 0.12.x reads up to version 7
 *  and would drop the last three silently (they are extra fields on features it knows), so these files say version 8 and it refuses them. */
export const uses013 = (part) => usesHelix(part) || usesDefeature(part) || usesShape(part) || usesGear(part) || usesHardware(part) || usesBoxlid(part) || usesCutter(part) || usesCellgrid(part) || usesKnurl(part) || usesEmboss(part) || usesDome(part) || usesCornerRelief(part) || usesPatternSkip(part) || usesAddonRefs(part) || usesHexMesh(part) || usesSplit(part) || usesPattern2(part)   // MW.16: a Split body; 0.13 MW.13: an add-on feature keeping face/edge/vertex references; MW.15: a study on the hex mesh
  || part.features.some((f) => f.start === 'offset' || f.start === 'face' || (f.type === 'sketch' && !!f.sketch?.texts?.length))
  || part.features.some((f) => f.type === 'sketch' && !!f.sketch?.entities?.some((e) => e.endless || e.formula));   // 0.13 ORS4.22: endless construction lines; ORS4.24: a formula curve's formula
export const fileVersion = (part) => (uses013(part) ? 8 : usesAddonFeature(part) || usesSheetNewer(part) ? 7 : usesGenerated(part) ? 6 :usesMeshImport(part) || usesMember(part) ? 5 : configsOff(part) ? 4 : ((part.studies && Object.keys(part.studies).length) || usesDesign(part) || usesSurface(part) || usesBodies(part) || hasParamsKey(part) || usesSheet(part) || usesSheetMetal(part) || hasConfigs(part) || usesRib(part) || usesThread(part) || usesHelix(part) || usesPatternSkip(part) || usesSketchCurves(part) ? 3 : 2));
/** ORS4.20: sketch things an older reader would refuse or silently drop (ellipses, conics, linked patterns, reference
 *  dimensions, the new relations, a spline's degree and weights, projected edges that follow; 0.13 MW.7: text). */
export const usesSketchCurves = (part) => part.features.some((f) => f.type === 'sketch' && f.sketch && (!!f.sketch.patterns?.length || !!f.sketch.texts?.length
  || f.sketch.entities.some((e) => e.type === 'ellipse' || e.type === 'conic' || e.proj || e.deg !== undefined || e.w !== undefined)
  || f.sketch.constraints.some((c) => c.driven || c.u !== undefined || ['collinear', 'curvature', 'major', 'minor', 'eminor'].includes(c.type))));
/** 0.7 D7.49: a body from a mesh (a 0.6 reader would refuse its import feature with a misleading "STEP data is bad"). */
export const usesMeshImport = (part) => part.features.some((f) => f.type === 'import' && f.mesh);
const configsOff = (part) => !!(part.configs && part.configs.rows && part.configs.rows.some((r) => r.off && r.off.length));
const hasConfigs = (part) => !!(part.configs && part.configs.rows && part.configs.rows.length);
/** 0.4 P14: a material, or a drawing's sheet size, title block or revisions — a version-2 reader would drop them silently. */
const usesSheet = (part) => !!(part.material || (part.drawing && ((part.drawing.sheet && part.drawing.sheet !== 'a3') || part.drawing.title || (part.drawing.revisions && part.drawing.revisions.length) || part.drawing.holeTable || part.drawing.holeDims || usesViewSet(part.drawing))));
/** params (params-part.js) is written only when it holds a variable or an equation. */
const hasParamsKey = (part) => !!(part.params && ((part.params.vars && part.params.vars.length) || (part.params.links && part.params.links.length)));
export const toJSON = (part) => { const { params, configs, ...rest } = part; return JSON.stringify({ ...rest, seq: savedCounter(part, part.seq), ...(hasParamsKey(part) ? { params } : {}), ...(hasConfigs(part) ? { configs } : {}), version: fileVersion(part), formatVersion: FILE_IDS }, null, 1); };   // formatVersion (0.11 DC.27): ids from session blocks; older builds ignore it
/** 0.11 DC.27: a part file was opened: this session hands out its new feature ids from a random tag of its own (history/ids.js), so
 *  two people adding features to the same part do not make the same id (up to f + 16 digits: ID below). */
export function takeIdBlock(part) { part.seq = openBlock(part, part.seq || 1, part.features.map((f) => idNumber(f.id))); return part.seq; }
/**
 * 0.11 DC.27: Save for an older version (0.10 and before read f + 9 digits): the part file (toJSON text) with every feature id above
 * 999,999,999 numbered again from the lowest free number and every reference rewritten (history/ids.js narrowIds: planes, sketches,
 * face and edge names like f12.face@f34#2, studies, parameters), seq after the highest, no formatVersion. Throws when they do not fit.
 */
export function olderCopy(text) {
  const file = JSON.parse(text);
  const { obj } = narrowIds(file, { ids: (file.features || []).map((f) => idNumber(f?.id)), limit: OLD_LIMIT_9 });
  delete obj.formatVersion;
  obj.seq = maxOf((obj.features || []).map((f) => idNumber(f?.id))) + 1;
  return JSON.stringify(obj, null, 1);
}

// ---------------------------------------------------------------- studies (per-workspace data, version 3)
const STUDY_READERS = new Map();   // key → reader(raw, { ids, part }) → clean value, or throws Error with a plain message
export const STUDY_KEY = /^[a-z][a-z0-9-]{0,30}$/;
/** A workspace's reader for its key of part.studies (untrusted input: range-check everything, return a clean copy). */
export function registerStudyReader(key, fn) {
  if (!STUDY_KEY.test(key) || typeof fn !== 'function') throw new Error('registerStudyReader(key, fn): bad key or reader.');   // i18n-ignore: developer error
  if (STUDY_READERS.has(key)) throw new Error(`A study reader for "${key}" is already registered.`);   // i18n-ignore: developer error (two modules register one key)
  STUDY_READERS.set(key, fn);
}
export const studyKeys = () => [...STUDY_READERS.keys()];
/** part.studies[key] (undefined when absent). */
export const study = (part, key) => part.studies?.[key];
/** Set (value) or remove (undefined/null) part.studies[key]; an empty studies object is removed. Use inside commit(). */
export function setStudy(part, key, value) {
  if (!STUDY_READERS.has(key)) throw new Error(`No study reader is registered for "${key}".`);   // i18n-ignore: developer error
  if (value === undefined || value === null) { if (part.studies) delete part.studies[key]; }
  else (part.studies ||= {})[key] = value;
  if (part.studies && !Object.keys(part.studies).length) delete part.studies;
}

function readStudies(s, part, ids) {
  if (!s || typeof s !== 'object' || Array.isArray(s)) throw new Error(t('model.part.file.studies_bad'));
  const keys = Object.keys(s);
  if (!keys.length) return;
  if (keys.length > 32) throw new Error(t('model.part.file.too_many_studies'));
  const out = {};
  for (const k of keys) {
    const fn = STUDY_KEY.test(k) && STUDY_READERS.get(k);
    if (!fn) throw new Error(t('model.part.file.unknown_study', { key: text(k, 40) }));
    const v = fn(s[k], { ids, part });
    if (v !== undefined && v !== null) out[k] = v;
  }
  if (Object.keys(out).length) part.studies = out;
}

// ---------------------------------------------------------------- reading untrusted files

const num = (v, lo = -1e9, hi = 1e9) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const vec3 = (v) => Array.isArray(v) && v.length === 3 && v.every((x) => num(x)) && Math.hypot(...v) <= 1e9;
const ID = /^f\d{1,16}$/;
const text = (s, max = 120) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, max);
const NAME_RE = /^f\d{1,16}\.[a-z]+(:[A-Za-z0-9_:-]{1,40})?([@~]f\d{1,16}(#(\d{1,4}|m))?){0,24}$/;
const goodName = (n) => typeof n === 'string' && n.length <= 400 && NAME_RE.test(n);

export function readPlane(p, ids, types = null) {
  if (!p || typeof p !== 'object') throw new Error(t('model.part.file.plane_missing'));
  if (p.kind === 'ref' && ids.has(p.feature) && (!types || types.get(p.feature) === 'plane')) return { kind: 'ref', feature: p.feature };
  if (p.kind === 'base' && ['front', 'top', 'right'].includes(p.name)) return { kind: 'base', name: p.name };
  if (p.kind === 'face' && ids.has(p.feature) && ['start', 'end', 'side'].includes(p.face)) {
    const r = { kind: 'face', feature: p.feature, face: p.face };
    if (p.face === 'side') { if (typeof p.entity !== 'string' || p.entity.length > 40) throw new Error(t('model.part.file.face_bad')); r.entity = p.entity; }
    return r;
  }
  if (p.kind === 'face' && p.face === 'flat' && ids.has(p.feature) && /^\d{1,5}$/.test(String(p.entity))) return { kind: 'face', feature: p.feature, face: 'flat', entity: String(p.entity) };
  if (p.kind === 'face' && p.face === 'named' && goodName(p.name) && ids.has(nameFeatures(p.name)[0])) return { kind: 'face', feature: nameFeatures(p.name)[0], face: 'named', name: p.name };
  if (p.kind === 'fixed' && vec3(p.o) && vec3(p.n) && Math.hypot(...p.n) > 1e-9) return { kind: 'fixed', o: [...p.o], n: [...p.n] };
  throw new Error(t('model.part.file.plane_bad'));
}

/** 0.13 MW.5: a pattern's skip list (whole copy numbers 1 .. 1000); a damaged list is refused, not dropped (the copies would come back). */
function readSkip(f, g) {
  if (f.skip === undefined) return;
  if (!Array.isArray(f.skip) || f.skip.length > 1000 || !f.skip.every((n) => Number.isInteger(n) && n >= 1 && n <= 1000)) throw new Error(t('skip.err.file', { name: g.name }));
  const l = cleanSkip(f.skip);
  if (l.length) g.skip = l;
}

function readDir(d, ids, types = null) {
  if (!d || typeof d !== 'object') throw new Error(t('model.part.file.dir_missing'));
  if (d.kind === 'ref' && ids.has(d.feature) && (!types || ['axis', 'plane'].includes(types.get(d.feature)))) return { kind: 'ref', feature: d.feature };
  if (d.kind === 'world' && ['x', 'y', 'z'].includes(d.axis)) return { kind: 'world', axis: d.axis };
  if (d.kind === 'line' && ids.has(d.sketch) && typeof d.entity === 'string' && d.entity.length <= 40) return { kind: 'line', sketch: d.sketch, entity: d.entity };
  if (d.kind === 'axis' && ids.has(d.feature)) return { kind: 'axis', feature: d.feature };
  if (d.kind === 'fixed' && vec3(d.o) && vec3(d.d) && Math.hypot(...d.d) > 1e-9) return { kind: 'fixed', o: [...d.o], d: [...d.d] };
  throw new Error(t('model.part.file.dir_bad'));
}

/** Check an opened file; returns a clean part or throws Error with a plain message. */
/** 0.13 MW.20: what the last readPart dropped from `folders`: [{ key, vars }] (the opener says it in words). */
let folderNotes = [];
export const lastFolderNotes = () => folderNotes;
export function readPart(raw) {
  let j = raw;
  if (typeof raw === 'string') { try { j = JSON.parse(raw); } catch { throw new Error(t('model.part.file.not_json')); } }
  if (!j || j.format !== FORMAT) throw new Error(t('model.part.file.not_partcraft'));
  if (!Number.isInteger(j.version) || j.version < 1) throw new Error(t('model.part.file.no_version'));
  if (j.version > VERSION) throw new Error(t('model.part.file.newer', { v: j.version, max: VERSION }));
  if (!Array.isArray(j.features) || j.features.length > 2000) throw new Error(t('model.part.file.no_features'));
  const part = newPart(text(j.name) || 'Part1');
  if (num(j.resolution, 8, 512)) part.resolution = Math.round(j.resolution);
  const ids = new Set();
  const types = new Map();
  const dc = { ids, types, goodName, nameFeatures, readPlane, readDir };
  let maxN = 0;
  for (const f of j.features) {
    if (!f || !ID.test(f.id) || ids.has(f.id) || !FEATURE_LABELS[f.type]) throw new Error(t('model.part.file.feature_bad'));
    const g = { id: f.id, type: f.type, name: text(f.name, 60) || f.id };
    if (f.suppressed === true) g.suppressed = true;
    // keys: model.file.bad.* = "{name}: … is bad."
    const need = (cond, key, fills) => { if (!cond) throw new Error(t(key, { name: g.name, ...fills })); };
    const sketchRef = () => { need(ids.has(f.sketch) && part.features.find((x) => x.id === f.sketch)?.type === 'sketch', 'model.file.bad.its_sketch'); return f.sketch; };
    switch (f.type) {
      case 'sketch': g.plane = readPlane(f.plane, ids, types); g.sketch = readSketch(f.sketch); break;
      case 'extrude':
        g.sketch = sketchRef(); need(['add', 'cut', 'intersect', 'new'].includes(f.op), 'model.file.bad.the_operation'); need(['blind', 'mid', 'through', 'upto', 'next', 'vertex', 'offset'].includes(f.end), 'model.file.bad.the_end_condition'); need(num(f.depth, 1e-6, 1e6), 'model.file.bad.the_depth');
        Object.assign(g, { op: f.op, end: f.end, depth: f.depth, reverse: f.reverse === true }); readDesign(f, g, dc); break;
      case 'revolve':
        g.sketch = sketchRef(); need(['add', 'cut', 'intersect', 'new'].includes(f.op), 'model.file.bad.the_operation'); need(num(f.angle, 1e-3, 360), 'model.file.bad.the_angle'); need(f.axis === null || f.axis === undefined || typeof f.axis === 'string' || typeof f.axis === 'object', 'model.file.bad.the_axis');
        Object.assign(g, { op: f.op, angle: f.angle, axis: f.axis && typeof f.axis === 'object' ? readDir(f.axis, ids, types) : f.axis ?? null }); readStart(f, g, dc, true); break;
      case 'hole':
        g.sketch = sketchRef(); need(HOLE_KINDS.includes(f.kind), 'model.file.bad.the_hole_type');
        for (const k of ['d', 'depth', 'cboreD', 'cboreDepth']) need(num(f[k], 1e-6, 1e6), 'model.file.bad.field', { field: k });
        Object.assign(g, { kind: f.kind, d: f.d, depth: f.depth, through: f.through === true, cboreD: f.cboreD, cboreDepth: f.cboreDepth, reverse: f.reverse === true }); readDesign(f, g, dc); readHoleThread(f, g); break;
      case 'lpattern':
        need(Array.isArray(f.seeds) && f.seeds.every((s) => ids.has(s)), 'model.file.bad.the_features_to_pattern'); need(Number.isInteger(f.count) && f.count >= 1 && f.count <= 1000, 'model.file.bad.the_count'); need(num(f.spacing, -1e6, 1e6), 'model.file.bad.the_spacing');
        Object.assign(g, { seeds: [...f.seeds], dir: readDir(f.dir, ids), count: f.count, spacing: f.spacing, reverse: f.reverse === true });
        if (f.count2 !== undefined && f.count2 !== null && f.count2 !== 1) {   // 0.13 ORS4.28: a second direction (written only when used)
          need(Number.isInteger(f.count2) && f.count2 >= 2 && f.count2 <= 1000 && f.count * f.count2 <= 100000, 'model.file.bad.the_count'); need(num(f.spacing2, -1e6, 1e6), 'model.file.bad.the_spacing');
          Object.assign(g, { dir2: readDir(f.dir2, ids), count2: f.count2, spacing2: f.spacing2 });
        }
        readSkip(f, g); readBodies(f, g, dc, makeReaders(dc)); break;
      case 'cpattern':
        need(Array.isArray(f.seeds) && f.seeds.every((s) => ids.has(s)), 'model.file.bad.the_features_to_pattern'); need(Number.isInteger(f.count) && f.count >= 1 && f.count <= 1000, 'model.file.bad.the_count'); need(num(f.angle, 1e-3, 360), 'model.file.bad.the_angle');
        Object.assign(g, { seeds: [...f.seeds], axis: readDir(f.axis, ids), count: f.count, angle: f.angle, reverse: f.reverse === true }); readSkip(f, g); readBodies(f, g, dc, makeReaders(dc)); break;
      case 'mirror':
        need(f.seeds === 'body' || (Array.isArray(f.seeds) && f.seeds.every((s) => ids.has(s))), 'model.file.bad.what_to_mirror');
        Object.assign(g, { seeds: f.seeds === 'body' ? 'body' : [...f.seeds], plane: readPlane(f.plane, ids) }); break;
      case 'fillet': case 'chamfer': {
        need(Array.isArray(f.edges) && f.edges.length <= 2000, 'model.file.bad.its_edge_list');
        g.edges = f.edges.map((e) => {
          need(e && Array.isArray(e.faces) && e.faces.length === 2 && e.faces.every(goodName) && e.faces.every((n) => nameFeatures(n).every((x) => ids.has(x))), 'model.file.bad.an_edge_reference');
          need(e.at === undefined || vec3(e.at), 'model.file.bad.an_edge_position');
          return { faces: [...e.faces], ...(e.at ? { at: [...e.at] } : {}) };
        });
        const key = f.type === 'fillet' ? 'r' : 'd';
        need(num(f[key], 1e-6, 1e5), f.type === 'fillet' ? 'model.file.bad.the_radius' : 'model.file.bad.the_distance');
        g[key] = f[key]; readDesign(f, g, dc); break;
      }
      case 'form': case 'patch': case 'surfloft': case 'stitch': case 'thicken': case 'offsetsurf': case 'extendsurf': case 'trimsurf': case 'gordon':
        readSurface(f, g, dc); break;
      case 'plane': case 'axis': case 'point': case 'sweep': case 'loft': case 'draft':
        readDesign(f, g, dc); break;
      case 'combine': case 'movebody': case 'scalebody': case 'pathpattern': case 'split': case 'removebody': case 'envelope': case 'cells': case 'web':
        readBodies(f, g, dc, makeReaders(dc)); break;
      case 'sheetbase': case 'sheetflange': case 'sheetcontour': case 'sheetmiter': case 'sheethem': case 'sheetjog': case 'sheetbend': case 'sheetcorner': case 'sheetconvert':   // ORS4.3
        readSheet(f, g, dc, makeReaders(dc)); break;
      case 'member':
        readMember(f, g, dc); break;
      case 'generated':
        readGenerated(f, g, dc); break;
      case 'addonfeature':   // 0.12 ORS4.18: kept whether or not the add-on is here
        readAddonFeature(f, g, ids, types, need); break;
      case 'rib':
        readRib(f, g, dc); break;
      case 'thread':
        readThread(f, g, dc, makeReaders(dc)); break;
      case 'helix': case 'coil':   // 0.13 MW.2
        readHelix(f, g, dc, makeReaders(dc)); break;
      case 'cornerrelief':   // 0.13 MW.19
        readCornerRelief(f, g, dc); break;
      case 'cellgrid':   // 0.13 MW.27
        readCellgrid(f, g, dc); break;
      case 'cutter':   // 0.13 MW.56
        g.sketch = sketchRef(); readCutter(f, g, dc); break;
      case 'boxlid':   // 0.13 MW.21
        readBoxlid(f, g, dc, goodName, nameFeatures); break;
      case 'gear':   // 0.13 MW.18
        readGear(f, g, dc); break;
      case 'hardware':   // 0.13 MW.30
        readHardware(f, g, dc); break;
      case 'knurl':   // 0.13 MW.18
        readKnurl(f, g, dc); break;
      case 'dome':   // 0.13 MW.43
        readDome(f, g, dc); break;
      case 'emboss':   // 0.13 ORS4.26
        g.sketch = sketchRef(); readEmboss(f, g, dc); break;
      case 'shape':   // 0.13 MW.17
        readShape(f, g, dc); break;
      case 'defeature':   // 0.13 MW.14
        need(Array.isArray(f.faces) && f.faces.length <= 500, 'model.file.bad.its_face_list');
        g.faces = f.faces.map((r) => {
          need(r && goodName(r.name) && nameFeatures(r.name).every((x) => ids.has(x)), 'model.file.bad.a_face_reference');
          need(r.at === undefined || vec3(r.at), 'model.file.bad.a_face_position');
          return { name: r.name, ...(r.at ? { at: [...r.at] } : {}) };
        });
        need(num(f.limit, 1e-6, 1e5), 'model.file.bad.the_size');
        Object.assign(g, { find: f.find === true, limit: f.limit, holes: f.holes !== false, bosses: f.bosses !== false, fillets: f.fillets !== false, chamfers: f.chamfers !== false }); break;
      case 'shell':
        need(Array.isArray(f.faces) && f.faces.length <= 500, 'model.file.bad.its_face_list');
        g.faces = f.faces.map((r) => {
          need(r && goodName(r.name) && nameFeatures(r.name).every((x) => ids.has(x)), 'model.file.bad.a_face_reference');
          need(r.at === undefined || vec3(r.at), 'model.file.bad.a_face_position');
          return { name: r.name, ...(r.at ? { at: [...r.at] } : {}) };
        });
        need(num(f.t, 1e-6, 1e5), 'model.file.bad.the_thickness');
        Object.assign(g, { t: f.t, outward: f.outward === true }); break;
      case 'import':
        if (f.mesh !== undefined) {
          // a body from a mesh (D7.49): the mesh checked in full (counts, every index, every number), then the small fields
          need(!f.step, 'model.file.bad.its_mesh');   // (addFeature's defaults leave step '')
          let dm = null;
          try { dm = decodeMesh(f.mesh); } catch { need(false, 'model.file.bad.its_mesh'); }
          need(f.units === undefined || Object.hasOwn(UNITS, f.units), 'model.file.bad.its_units');
          need(f.op === undefined || ['add', 'cut', 'intersect'].includes(f.op), 'model.file.bad.the_operation');
          Object.assign(g, { file: text(f.file, 200), mesh: { nv: f.mesh.nv, nt: f.mesh.nt, v: f.mesh.v, i: f.mesh.i, ...(dm && dm.round ? { s: dm.round.surfs, f: f.mesh.f } : {}) }, units: f.units || 'mm', up: f.up === 'y' ? 'y' : 'z', op: f.op || 'add' });   // s, f (0.9.1): a STEP file's exact round surfaces, kept only when they check out
          if (typeof f.link === 'string' && /^[A-Za-z0-9_.:{}-]{1,200}$/.test(f.link)) g.link = f.link;   // 0.9 SU.810b: what a live link brought (link-pc.js)
          const rep = readReport(f.report);
          if (rep) g.report = rep;
          { const sty = readImportStyles(f, f.mesh.nt); if (sty.solids) g.solids = sty.solids; if (sty.fcol) g.fcol = sty.fcol; }   // 0.12: the names and colours an add-on's STEP reader gave (older files have none)
          break;
        }
        need(typeof f.step === 'string' && f.step.length <= 60 * 1024 * 1024 && /^\s*ISO-10303-21;/.test(f.step), 'model.file.bad.its_step_data');
        Object.assign(g, { file: text(f.file, 200), step: f.step, up: f.up === 'y' ? 'y' : 'z' }); break;
    }
    ids.add(g.id);
    types.set(g.id, g.type);
    maxN = Math.max(maxN, +g.id.slice(1));
    part.features.push(g);
  }
  part.seq = maxN + 1;
  if (j.drawing !== undefined && j.drawing !== null) part.drawing = readDrawing(j.drawing);
  if (j.studies !== undefined && j.studies !== null) readStudies(j.studies, part, ids);
  if (j.material !== undefined && j.material !== null) part.material = readMaterial(j.material);   // 0.4 P14: { name, density g/cm³ } (bom.js)
  if (j.mate !== undefined && j.mate !== null) { const mr = readMate(j.mate, readPlane, ids); if (mr) part.mate = mr; }   // ORS4.16: how it mates in an assembly (no version bump: an older PartCraft opens the part without it)
  if (j.stdPart !== undefined && j.stdPart !== null) { const sp = readStdPart(j.stdPart); if (sp) part.stdPart = sp; }   // ORS4.16
  if (j.addonBodies !== undefined && j.addonBodies !== null) { const ab = readAddonBodies(j.addonBodies); if (ab) part.addonBodies = ab; }
  if (j.addonData !== undefined && j.addonData !== null) { const ad = readAddonData(j.addonData); if (ad) part.addonData = ad; }   // 0.12 EC.22 (no version bump: an older PartCraft opens the part without it)
  if (j.bodyInfo !== undefined && j.bodyInfo !== null) { const bi = readBodyInfo(j.bodyInfo, ids); if (bi) part.bodyInfo = bi; }
  if (j.exportVisibleOnly === true) part.exportVisibleOnly = true;   // 0.13 ORS4.45: exports leave hidden bodies out (bodies.js; file version 8)
  folderNotes = [];
  if (j.folders !== undefined && j.folders !== null) { const fr = HF.read(j.folders, part); folderNotes = fr.notes; if (fr.folders.length) part.folders = fr.folders; }   // 0.13 MW.20: a broken folder is dropped, with a note
  if (j.expects !== undefined && j.expects !== null) { const ex = cleanExpects(j.expects); if (ex.list.length) part.expects = ex.list; }   // 0.13 MW.52: a broken one is dropped
  if (j.notes !== undefined && j.notes !== null) { const nl = cleanNotes(j.notes); if (nl.length) part.notes = nl; }   // 0.13 MW.65: a broken note is dropped
  // params after the features: every equation must drive a number this file has (params-part.js targets)
  if (j.params !== undefined && j.params !== null) { const pp = readPartParams(j.params, part); if (pp) part.params = pp; }
  // configurations after the parameters: every value must name one of them (configs.js, 0.4 P18)
  if (j.configs !== undefined && j.configs !== null) { const cf = readConfigs(j.configs, part.params, part.features); if (cf) part.configs = cf; }
  if (j.bimLink !== undefined && j.bimLink !== null) { const bl = readBimLink(j.bimLink); if (bl) part.bimLink = bl; }
  if (j.stock !== undefined && j.stock !== null) { const st = cleanStock(j.stock); if (st.items.length) part.stock = st; }
  if (j.laser !== undefined && j.laser !== null) { const lj = cleanJob(j.laser); if (lj.layers.length) part.laser = lj; }   // 0.7 SU.772: the Laser program's settings   // 0.7 SU.755: offcut stock (nest/nest-stock.js)
  if (j.rollback === null || j.rollback === undefined) part.rollback = null;
  else if (Number.isInteger(j.rollback) && j.rollback >= 0 && j.rollback < part.features.length) part.rollback = j.rollback;
  return part;
}

export const DRAWING_VIEWS = ['front', 'top', 'right'];
export const SHEET_KEYS = ['a4', 'a3', 'a2', 'a1', 'a0', 'ansi-a', 'ansi-b', 'ansi-c', 'ansi-d', 'ansi-e'];   // drawing.js PAPERS
export const SHEET_AUTO = 'auto';   // 0.8 EG.56: the sheet picks its own paper (drawing.js autoPaper)
/** Title block fields (part.drawing.title) and their longest text; date is Y-m-d. */
export const TITLE_FIELDS = { title: 60, number: 40, rev: 8, company: 60, drawnBy: 40, checkedBy: 40, approvedBy: 40, date: 10, finish: 40, tolerance: 40 };
export const MAX_REVISIONS = 20;
export const DETAIL_SCALES = [2, 4, 5, 10];   // detail enlargement over the sheet scale (results stay ISO 5455 when the sheet's is)

/** The drawing settings of an untrusted file (section, detail, notes) or throws Error. */
export function readDrawing(d) {
  if (!d || typeof d !== 'object') throw new Error(t('model.part.file.drawing_bad'));
  const out = { section: null, detail: null, notes: [] };
  if (d.section) {
    if (!DRAWING_VIEWS.includes(d.section.of) || (d.section.at !== undefined && !num(d.section.at))) throw new Error(t('model.part.file.section_bad'));
    out.section = { of: d.section.of, ...(d.section.at !== undefined ? { at: d.section.at } : {}) };
  }
  if (d.detail) {
    const dt = d.detail;
    if (![...DRAWING_VIEWS, 'section'].includes(dt.of) || !Array.isArray(dt.at) || dt.at.length !== 2 || !dt.at.every((v) => num(v)) || !num(dt.r, 1e-3, 1e6) || !DETAIL_SCALES.includes(dt.scale)) throw new Error(t('model.part.file.detail_bad'));
    out.detail = { of: dt.of, at: [...dt.at], r: dt.r, scale: dt.scale };
  }
  if (d.notes !== undefined) out.notes = readNotes(d.notes);
  readViewSet(d, out);   // ORS4.12: added views, sheets, breaks, placements (drawing-model.js)
  // 0.4 P14: sheet size, title block, revisions (each written only when used)
  if (d.sheet !== undefined && d.sheet !== null) { if (!SHEET_KEYS.includes(d.sheet) && d.sheet !== SHEET_AUTO) throw new Error(t('file.drawing.sheet_bad')); if (d.sheet !== 'a3') out.sheet = d.sheet; }
  if (d.title !== undefined && d.title !== null) {
    if (typeof d.title !== 'object' || Array.isArray(d.title)) throw new Error(t('file.drawing.title_bad'));
    const tt = {};
    for (const [k, max] of Object.entries(TITLE_FIELDS)) {
      const v = d.title[k];
      if (v === undefined || v === null || v === '') continue;
      if (typeof v !== 'string') throw new Error(t('file.drawing.title_bad'));
      const c = text(v, max).trim();
      if (k === 'date' && c && !/^\d{4}-\d{2}-\d{2}$/.test(c)) throw new Error(t('file.drawing.date_bad'));
      if (c) tt[k] = c;
    }
    if (Object.keys(tt).length) out.title = tt;
  }
  // 0.4 P23: the hole table's view
  if (d.holeDims !== undefined && d.holeDims !== null) { if (typeof d.holeDims !== 'boolean') throw new Error(t('file.drawing.holes_bad')); if (d.holeDims) out.holeDims = true; }   // 0.8 EG.20: dimension the holes
  if (d.holeTable !== undefined && d.holeTable !== null) { if (typeof d.holeTable !== 'object' || !['front', 'top', 'right'].includes(d.holeTable.view)) throw new Error(t('file.drawing.holes_bad')); out.holeTable = { view: d.holeTable.view }; }
  if (d.revisions !== undefined && d.revisions !== null) {
    if (!Array.isArray(d.revisions) || d.revisions.length > MAX_REVISIONS) throw new Error(t('file.drawing.revisions_bad'));
    const rs = d.revisions.map((r) => {
      if (!r || typeof r !== 'object' || [r.rev, r.desc, r.date, r.by].some((v) => v !== undefined && typeof v !== 'string')) throw new Error(t('file.drawing.revisions_bad'));
      const date = text(r.date, 10).trim();
      if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(t('file.drawing.date_bad'));
      return { rev: text(r.rev, 8).trim(), desc: text(r.desc, 120).trim(), date, by: text(r.by, 40).trim(), ...(typeof r.rid === 'string' && /^r[1-9]\d{0,5}$/.test(r.rid) ? { rid: r.rid } : {}), ...(r.issued === true ? { issued: true } : {}) };   // ORS4.14: rid ties revision tags to the row
    });
    if (rs.length) out.revisions = rs;
  }
  return out;
}

/** How a part and an assembly are cut into chunks (lib/history): the lists of objects with an id are one chunk per object. */
export const HISTORY_SPEC = Object.freeze({ arrays: { features: 'id', instances: 'id', joints: 'id' } });

/**
 * Undo history by change records (0.10 PERF.21; lib/history): a step holds the chunks one edit changed, not a copy of the part. The
 * app's way of working is kept: `push(doc, label)` BEFORE an edit; the changes are found when the next call comes (the next push, undo,
 * redo, or an autosave) and become that step. undo / redo put the chunks back into `doc` itself and return it as `{ part, label }`.
 * `limit` steps and at most `maxBytes` of changed chunks (the oldest go first, the newest MIN_STEPS always stay). `undoStack` and `redoStack`
 * may be kept and put back (Edit part inside an assembly) because the table that goes with them hangs on them.
 */
export class History {
  constructor(limit = 200, maxBytes = 96e6) {
    this.limit = limit; this.maxBytes = maxBytes;
    this.h = this._fresh();
  }
  _fresh() { return new ChunkHistory({ spec: HISTORY_SPEC, limit: this.limit, maxBytes: this.maxBytes, minSteps: History.MIN_STEPS }); }
  // The chunk table is taken from the document the first time it is needed (a stack that was just emptied has none yet).
  _ready(doc) { if (!this.h.cur.size) this.h.reset(doc); return this.h; }
  get undoStack() { return this.h.undoStack; }
  set undoStack(v) { if (v && v.history) this.h = v.history; else this.h = this._fresh(); }
  get redoStack() { return this.h.redoStack; }
  set redoStack(v) { if (v && v.history) this.h = v.history; else if (this.h.redoStack.length) this.h.redoStack.length = 0; }
  get bytes() { return this.h.bytes; }
  /** Call before an edit of `doc`. */
  push(doc, label) {
    const h = this._ready(doc);
    h.sync(doc, { close: true });
    h.begin(label);
  }
  /** What the last step has changed so far goes into the table (an autosave in the middle of an edit); the step stays open. */
  settle(doc) { this._ready(doc).sync(doc); }
  undo(doc) {
    const h = this._ready(doc);
    h.sync(doc, { close: true });
    const label = h.undo(doc);
    return label === null ? null : { part: doc, label };
  }
  redo(doc) {
    const h = this._ready(doc);
    h.sync(doc, { close: true });
    const label = h.redo(doc);
    return label === null ? null : { part: doc, label };
  }
  clear() { this.h = this._fresh(); }
  /** The autosave journal of `doc()` (the document the history is of: it can change when a file opens). */
  journal(doc, meta) { return chunkJournal(this._ready(doc()), { meta, prepare: () => this.settle(doc()) }); }
}
History.MIN_STEPS = 20;

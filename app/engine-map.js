/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: DOM-free mapping; it returns note keys and values, engine-import.js words them. */
/**
 * engine-map.js — 0.13 CVT.1 wiring (convert-wire-13): what PartCraft's Open does with the conversion engine's answer. DOM-free (Node tests).
 *
 * The engine (lib/convert, synced to ./convert/) opens a file into the neutral model: B-rep bodies in millimeters. PartCraft has one
 * triangle importer (step/read.js + meshimport.js, the same one STEP, the steel-files add-on and the .brep reader use), so the neutral
 * model goes there as STEP: doc.save('step') writes it with ccstep, readStep() tessellates it (each edge once, the exact surfaces
 * kept), and the result is handed to importMesh() in the add-on importer's shape ({ partcraft }). No second tessellator, no copy of
 * the importer's checks.
 *
 *   engineKind(name) -> 'primary' | 'fallback' | null
 *   mapEngineResult({ stepBytes, readStep, summary, measure, module, label }) -> { partcraft, notes, check }
 */
import { extOf, modulesFor, MODULES } from './convert/formats.js';

/** Where the modules are served from (lab only: not the CDN; the release run changes this one line). */
export const CONVERT_BASE = '/assets/convert-lab/0.1.0/';

/** Opened by the engine because PartCraft has no reader of its own for them (a module per format; a ".prt" tries NX and Creo). */
const PRIMARY = new Set(['igs', 'iges', 'usd', 'usda', 'usdc', 'usdz', 'f3d', 'f3z', 'ipt', 'iam', 'catpart', 'prt', 'par', 'psm', 'asm', 'ics',
  'sat', 'sab', 'smt', 'smb', 'pvz', 'eprt', 'easm', 'ad_prt']);
/** The engine only tries these when PartCraft's own reader refused the file (STEP in the mesh path, .3dm). */
const FALLBACK = new Set(['step', 'stp', '3dm']);
/** The extensions the file box offers for the engine's formats (ui.inc accept list). */
export const ACCEPT_EXTS = [...PRIMARY].map((e) => '.' + e);

export const MAX_BYTES = 150 * 1024 * 1024;

export function engineKind(name) {
  const e = extOf(name);
  return PRIMARY.has(e) ? 'primary' : FALLBACK.has(e) ? 'fallback' : null;
}

/** Module names a file may be read by, most likely first ('3dm' -> rhino, step -> step). */
export function modulesOf(name, bytes) {
  const e = extOf(name);
  if (e === 'p21' || e === 'stp') return ['step'];
  return modulesFor(name, bytes);
}

/**
 * What the engine's regression corpus says about each reader (ws11a docs/capabilities.json, 2026-12-04): public files tried, files that
 * opened, files that carry solid faces. `partial` = a word for what a reader leaves out. Not verified by anyone else: our own count.
 */
export const CAPS = {
  step: { files: 40, opened: 40, faces: 40 },
  iges: { files: 81, opened: 81, faces: 13, partial: 'surface' },
  rhino: { files: 28, opened: 26, faces: 4, partial: 'mesh' },
  usd: { files: 39, opened: 39, faces: 9, partial: 'mesh' },
  f3d: { files: 89, opened: 89, faces: 89 },
  inventor: { files: 1, opened: 1, faces: 1 },
  catia: { files: 1, opened: 1, faces: 1 },
  creo: { files: 1, opened: 1, faces: 1 },
  nx: { files: 2, opened: 2, faces: 1 },
  solidedge: { files: 1, opened: 1, faces: 0, partial: 'none' },
  ironcad: { files: 11, opened: 11, faces: 11 },
  sat: { files: 2, opened: 2, faces: 2 },
  pvz: { files: 2, opened: 2, faces: 1 },
  edrawings: { files: 3, opened: 3, faces: 3 },
  alibre: { files: 7, opened: 7, faces: 7 },
};

/** Note keys (with values) that say plainly what this reader does and does not do. Words live in lang/en.json (open.convert.*). */
export function capabilityNotes(module) {
  const c = CAPS[module];
  const label = (MODULES[module] || {}).label || module;
  const out = [{ key: 'open.convert.cap.solids', vars: { label } }];
  if (c) {
    out.push({ key: 'open.convert.cap.tested', vars: { files: c.files, faces: c.faces } });
    if (c.files <= 2) out.push({ key: 'open.convert.cap.early', vars: {} });
    if (c.partial) out.push({ key: 'open.convert.cap.partial_' + c.partial, vars: { label } });
  } else out.push({ key: 'open.convert.cap.untested', vars: { label } });
  return out;
}

/** Signed volume of a closed triangle mesh (mm^3). */
export function meshVolume(positions, indices) {
  let v = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3;
    v += positions[a] * (positions[b + 1] * positions[c + 2] - positions[b + 2] * positions[c + 1])
      - positions[a + 1] * (positions[b] * positions[c + 2] - positions[b + 2] * positions[c])
      + positions[a + 2] * (positions[b] * positions[c + 1] - positions[b + 1] * positions[c]);
  }
  return Math.abs(v) / 6;
}

export class EngineError extends Error {
  constructor(code, vars = {}) { super(code); this.code = code; this.vars = vars; }
}

/**
 * The neutral model (as the STEP the engine wrote) in PartCraft's import shape.
 * @param {{stepBytes: Uint8Array, readStep: Function, summary: object, measure?: object|null, module: string, label?: string}} a
 * @returns {{partcraft: object, notes: {key: string, vars: object}[], check: object}}
 * @throws EngineError open.convert.err.no_solids when nothing the importer can show came out
 */
export function mapEngineResult({ stepBytes, readStep, summary, measure = null, module, label }) {
  const counts = (summary && summary.counts) || {};
  const name = label || (MODULES[module] || {}).label || module;
  let read;
  try { read = readStep(stepBytes); } catch (e) { throw new EngineError('open.convert.err.no_solids', { name, bodies: counts.bodies || 0, faces: counts.faces || 0, why: e && e.code ? e.code : String(e && e.message || e) }); }
  // a body that is only open surfaces (the importer calls it kind 'surface') cannot be a solid: it is left out, and said, rather than making the whole file "not closed"
  const solids = read.solids.filter((s) => s.kind !== 'surface');
  if (solids.length !== read.solids.length && solids.length) {
    read.solids = solids;
    read.counts = { ...(read.counts || {}), solids: solids.length, instances: solids.reduce((n, s) => n + (s.instance || 1), 0), faces: solids.reduce((n, s) => n + (s.faces || 0), 0), triangles: solids.reduce((n, s) => n + s.indices.length / 3, 0) };
  } else if (!solids.length) read.solids = [];
  if (!read.solids.length) throw new EngineError('open.convert.err.no_solids', { name, bodies: counts.bodies || 0, faces: counts.faces || 0, why: '' });
  read.schema = name;   // the import dialog says "<schema> file: n solids ..."
  const notes = [];
  const bodies = counts.bodies || 0;
  const shown = read.counts ? read.counts.solids : read.solids.length;
  if (bodies > shown) notes.push({ key: 'open.convert.note.some_bodies', vars: { shown, bodies } });
  const losses = summary && summary.losses ? Object.keys(summary.losses).length : 0;
  if (losses) notes.push({ key: 'open.convert.note.losses', vars: { n: losses } });
  // the volume the importer's triangles add up to against the engine's own measurement, where one solid is one body (placed copies would count twice)
  let vShown = 0;
  for (const s of read.solids) vShown += meshVolume(s.positions, s.indices) * (s.instance || 1);
  const vEngine = measure && Number.isFinite(measure.volume) ? measure.volume : null;
  const check = { bodies, shown, volumeShown: vShown, volumeEngine: vEngine, ratio: vEngine ? vShown / vEngine : null };
  if (vEngine && shown === bodies && Math.abs(check.ratio - 1) > 0.01) notes.push({ key: 'open.convert.note.volume', vars: { shown: Math.round(vShown), engine: Math.round(vEngine) } });
  return { partcraft: read, notes, check };
}

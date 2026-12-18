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
import { MODULES } from './convert/formats.js';
import { rowOf } from './open-levels.js';
import { engineExtensions, extensionOf, modulesOfName, lossGroups, meshVolume, CAPS, CONVERT_BASE, MAX_BYTES } from './convert/host.js';

export { CAPS, CONVERT_BASE, MAX_BYTES };

/** The engine only tries these when PartCraft's own reader refused the file. */
const FALLBACK = new Set(['step', 'stp', '3dm', 'fcstd', 'sldprt']);
/** Opened by the engine because PartCraft has no reader of its own for them, switches on (convert/flags.js). A ".prt" tries NX and Creo. */
const PRIMARY = new Set(engineExtensions([...FALLBACK, 'p21', 'cadir']));
/** The extensions the file box offers for the engine's formats (ui.inc accept list). */
export const ACCEPT_EXTS = [...PRIMARY].map((e) => '.' + e);

export function engineKind(name) {
  const e = extensionOf(name);
  return PRIMARY.has(e) ? 'primary' : FALLBACK.has(e) ? 'fallback' : null;
}

/** Module names a file may be read by, most likely first ('3dm' -> rhino, step -> step). */
export const modulesOf = (name, bytes) => modulesOfName(name, bytes);

/** Note keys (with values) that say plainly what this reader does and does not do. Words live in lang/en.json (open.convert.*). */
export function capabilityNotes(module) {
  const c = CAPS[module];
  const label = (MODULES[module] || {}).label || module;
  const out = [{ key: rowOf(module) ? 'open.convert.cap.solids_kept' : 'open.convert.cap.solids', vars: { label } }];   // MW.949: names and colors do come from some of these
  if (c) {
    out.push({ key: 'open.convert.cap.tested', vars: { files: c.files, faces: c.faces } });
    if (c.files <= 2) out.push({ key: 'open.convert.cap.early', vars: {} });
    if (c.made) out.push({ key: 'open.convert.cap.made', vars: { label } });
    if (c.partial) out.push({ key: 'open.convert.cap.partial_' + c.partial, vars: { label } });
  } else out.push({ key: 'open.convert.cap.untested', vars: { label } });
  return out;
}

export { meshVolume };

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
  // the same for a flat triangle sheet (engine 0.1.3 brings a file's triangle shapes in): it encloses nothing
  const flatSheet = (s) => s.kind === 'tessellated' && [0, 1, 2].some((k) => { let lo = Infinity, hi = -Infinity; for (let i = k; i < s.positions.length; i += 3) { lo = Math.min(lo, s.positions[i]); hi = Math.max(hi, s.positions[i]); } return hi - lo < 1e-6; });
  const solids = read.solids.filter((s) => s.kind !== 'surface' && !flatSheet(s));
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
  for (const [group, n] of Object.entries(lossGroups(summary))) notes.push({ key: 'open.convert.lost.' + group, vars: { n } });
  // the volume the importer's triangles add up to against the engine's own measurement, where one solid is one body (placed copies would count twice)
  let vShown = 0;
  for (const s of read.solids) vShown += meshVolume(s.positions, s.indices) * (s.instance || 1);
  const vEngine = measure && Number.isFinite(measure.volume) ? measure.volume : null;
  const check = { bodies, shown, volumeShown: vShown, volumeEngine: vEngine, ratio: vEngine ? vShown / vEngine : null };
  if (vEngine && shown === bodies && Math.abs(check.ratio - 1) > 0.01) notes.push({ key: 'open.convert.note.volume', vars: { shown: Math.round(vShown), engine: Math.round(vEngine) } });
  return { partcraft: read, notes, check };
}

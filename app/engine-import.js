/* SPDX-License-Identifier: Apache-2.0 */
/**
 * engine-import.js — CVT.1: File > Open and drop through the conversion engine (lib/convert, synced to ./convert/).
 * The wasm modules come from the CDN (convert/host.js CONVERT_BASE); one module per format, fetched when a file of that format is opened.
 *
 *   openWithEngine({ ui, importMesh }, file, { fallback })  -> true when the file was handled (opened, cancelled, or the refusal shown),
 *                                                              false only in fallback mode when the engine could not read it either
 * The engine reads the file into the neutral model, writes it as STEP (ccstep), and PartCraft's own STEP tessellator + import dialog take it
 * from there (engine-map.js). The engine runs in a Worker (convert/worker.js) so a big file never freezes the page.
 */
import { t } from './i18n.js';
import { toStep } from './convert/host.js';
import { openCue } from './convert/cue.js';
import { rememberSource } from './convert/ifc-out.js';
import { modulesOf, mapEngineResult, capabilityNotes, EngineError } from './engine-map.js';

/** Reads the file through the engine and returns what importMesh's add-on path takes: { partcraft, noteTexts }. Throws EngineError / Error. */
export async function readViaEngine(file, { cue, fallback = false } = {}) {
  let got;
  try { got = await toStep(file, { onProgress: cue?.progress, signal: cue?.signal }); } catch (e) {
    if (e.code === 'too_big') throw new EngineError('open.convert.err.too_big', e.vars);
    if (e.code === 'unknown_asm') throw new EngineError('open.convert.err.asm_unknown', e.vars);
    if (e.code === 'refused') throw new EngineError('open.convert.err.engine', e.vars);
    throw e;
  }
  rememberSource(file, got.module, file.name.slice(0, 200));   // Export > IFC from the opened file (engine-export.js); the key is the import feature's file name
  await cue?.paint();   // "building the shapes" is on screen before the page is busy with it
  const { readStep } = await import('./step/read.js');
  const mapped = mapEngineResult({ stepBytes: got.stepBytes, readStep, summary: got.summary, measure: got.measure, module: got.module, label: got.label });
  const notes = [...(fallback ? [{ key: 'open.convert.note.fallback', vars: { name: got.label } }] : []), ...mapped.notes, ...capabilityNotes(got.module)];
  const losses = Object.keys((got.summary && got.summary.losses) || {});
  if (losses.length && typeof console !== 'undefined') console.info('conversion engine, not carried over from ' + file.name + ':', losses.join(', '));   // i18n-ignore: console detail
  return { partcraft: mapped.partcraft, format: got.label, repair: true, noteTexts: notes.map((n) => t(n.key, n.vars)) };
}

export async function openWithEngine({ ui, importMesh }, file, { fallback = false } = {}) {
  ui.busy.hidden = true;   // the cue over the drawing says what runs; the drawing stays readable
  const cue = openCue({ t, module: modulesOf(file.name)[0] });
  if (!fallback) {
    try { await importMesh(file, { step: true, addon: { cue, read: (f) => readViaEngine(f, { cue }) } }); } finally { cue.close(); }
    return true;
  }
  // fallback: read first, and only when it worked go through the import dialog; otherwise the app's own refusal stays what the person sees
  let got;
  try { got = await readViaEngine(file, { cue, fallback: true }); } catch (e) { cue.close(); return !!(e && e.cancelled); }   // stopped by the person: nothing more to say
  try { await importMesh(file, { step: true, addon: { cue, read: async () => got } }); } finally { cue.close(); }
  return true;
}

/** Words for an engine error, for importMesh's refusal dialog (it uses err.code + err.vars when present). */
export { EngineError };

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
import { modulesOf, mapEngineResult, capabilityNotes, EngineError, MAX_BYTES } from './engine-map.js';
import { labelOf } from './convert/host.js';
import { rowOf } from './open-levels.js';
import { looksCut, sourceVersion } from './open-source.js';

/** The notes that mean something is missing or wrong in what came in: warnings in the Open report. */
const WARN = new Set(['open.convert.note.some_bodies', 'open.convert.note.volume', 'open.convert.lost.geometry']);

/** Reads the file through the engine and returns what importMesh's add-on path takes: { partcraft, noteTexts }. Throws EngineError / Error. */
export async function readViaEngine(file, { cue, fallback = false, client = null } = {}) {   // client: MW.950, the command line's own converter (modules from a local copy)
  // MW.949: what the file says about itself, read before its bytes go to the engine's worker; a file cut short is refused here
  let bytes = null;
  const versions = {};
  if (file.size <= MAX_BYTES) {
    bytes = file.bytes ? await file.bytes() : new Uint8Array(await file.arrayBuffer());
    const may = modulesOf(file.name, bytes).filter(rowOf);
    if (may.length && looksCut(bytes)) throw new EngineError('open.convert.err.cut', { file: file.name });
    for (const m of may) versions[m] = await sourceVersion(bytes, m);
  }
  // MW.1695: a USD file's up axis, read before its bytes go to the engine's worker (usd-up-step.js)
  const usdY = bytes && /\.usd[acz]?$/i.test(file.name) ? (await import('./usd-up-step.js')).usdSaysY(bytes) : false;
  let got;
  try { got = await toStep(file, { bytes, client, onProgress: cue?.progress, signal: cue?.signal }); } catch (e) {
    if (e.code === 'too_big') throw new EngineError('open.convert.err.too_big', e.vars);
    if (e.code === 'unknown_asm') throw new EngineError('open.convert.err.asm_unknown', e.vars);
    if (e.code === 'refused') throw new EngineError('open.convert.err.engine', e.vars);
    throw e;
  }
  if (usdY && got.module === 'usd') got.stepBytes = (await import('./usd-up-step.js')).turnStepYUp(got.stepBytes);
  if (typeof document !== 'undefined') rememberSource(file, got.module, file.name.slice(0, 200));   // Export > IFC from the opened file (engine-export.js); the key is the import feature's file name
  await cue?.paint();   // "building the shapes" is on screen before the page is busy with it
  const { readStep } = await import('./step/read.js');
  let mapped;
  try { mapped = mapEngineResult({ stepBytes: got.stepBytes, readStep, summary: got.summary, measure: got.measure, module: got.module, label: got.label }); } catch (e) {
    // MW.953: a Creo part whose shape cannot be built has no faces to put its tolerances on: the refusal names them, so they are not lost silently
    if (got.module === 'creo') try { e.also = await creoRefused(file, t); } catch { /* the refusal stands as it is */ }
    throw e;
  }
  const notes = [...(fallback ? [{ key: 'open.convert.note.fallback', vars: { name: got.label } }] : []), ...mapped.notes, ...capabilityNotes(got.module)];
  const losses = Object.keys((got.summary && got.summary.losses) || {});
  if (losses.length && typeof document !== 'undefined') console.info('conversion engine, not carried over from ' + file.name + ':', losses.join(', '));   // i18n-ignore: console detail
  const row = rowOf(got.module);
  const source = row ? { label: labelOf(got.module), version: versions[got.module] || '', level: row.level, tested: row.tested, warnings: notes.filter((n) => WARN.has(n.key)).map((n) => t(n.key, n.vars)) } : null;
  const texts = notes.map((n) => t(n.key, n.vars));
  if (source) {
    source.line = t('open.level.line', { label: source.label, level: t('open.level.' + source.level), tested: t('open.tested.' + source.tested) });
    texts.unshift(source.line);   // said in the import box; the Open report has a line of its own for it
  }
  const native = got.module === 'inventor' || got.module === 'creo' ? got.module : '';   // MW.953: the file's stored tolerances are read after its body is built
  return { partcraft: mapped.partcraft, format: got.label, repair: true, noteTexts: texts, source, native };
}

/** The sentence about the toleranced dimensions of a Creo part that was refused, or ''. */
async function creoRefused(file, say) {
  const { readCreoPmi } = await import('./native-pmi/creo.js');
  const got = readCreoPmi(file.bytes ? await file.bytes() : new Uint8Array(await file.arrayBuffer()));
  if (!got?.dims.length) return '';
  const { dimText } = await import('./part-pmi.js');
  return say('pmi.native.refused', { n: got.dims.length, list: got.dims.slice(0, 12).map(dimText).join('; ') + (got.dims.length > 12 ? '; …' : '') });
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

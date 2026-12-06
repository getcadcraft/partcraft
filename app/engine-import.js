/* SPDX-License-Identifier: Apache-2.0 */
/**
 * engine-import.js — 0.13 CVT.1 (convert-wire-13): File > Open and drop through the conversion engine (lib/convert, synced to ./convert/).
 * Lab only: the wasm modules come from CONVERT_BASE (engine-map.js) on this server; one module per format, fetched when a file of that format is opened.
 *
 *   openWithEngine({ ui, status, ask, importMesh }, file, { fallback })  -> true when the file was handled (opened, cancelled, or the refusal shown),
 *                                                                          false only in fallback mode when the engine could not read it either
 * The engine reads the file into the neutral model, writes it as STEP (ccstep), and PartCraft's own STEP tessellator + import dialog take it from there
 * (engine-map.js). The engine runs in a Worker (convert/worker.js) so a big file never freezes the page.
 */
import { t } from './i18n.js';
import { createConverter } from './convert/convert.js';
import { MODULES } from './convert/formats.js';
import { CONVERT_BASE, MAX_BYTES, modulesOf, mapEngineResult, capabilityNotes, EngineError } from './engine-map.js';

let client = null;

/** One client for the page: a Worker when the browser has them, else the converter in this thread. */
function getClient() {
  if (client) return client;
  const base = new URL(CONVERT_BASE, location.href).href;
  let w = null;
  // a stub that imports the worker (as addons.js and compute-worker.js do): the page is cross-origin isolated, and a worker script fetched by URL
  // would need a Cross-Origin-Resource-Policy header; a blob stub does not
  let stub = null;
  try {
    stub = URL.createObjectURL(new Blob([`import ${JSON.stringify(new URL('./convert/worker.js', import.meta.url).href)};`], { type: 'text/javascript' }));
    w = new Worker(stub, { type: 'module', name: 'conversion engine' });   // i18n-ignore: the worker's name, shown only in developer tools
  } catch { w = null; } finally { if (stub) setTimeout(() => URL.revokeObjectURL(stub), 60000); }
  if (w) {
    let seq = 0;
    const waiting = new Map();
    const fail = (msg) => { for (const p of waiting.values()) p.reject(new Error(msg)); waiting.clear(); w.terminate(); client = null; };
    w.onmessage = (ev) => {
      const m = ev.data || {};
      const p = waiting.get(m.id);
      if (!p) return;
      if (m.progress) { p.onProgress && p.onProgress(m.progress); return; }
      waiting.delete(m.id);
      m.ok ? p.resolve(m) : p.reject(new Error(m.error || 'engine error'));
    };
    w.onerror = () => fail('the conversion worker did not start');
    const call = (msg, onProgress, transfer) => new Promise((resolve, reject) => { const id = ++seq; waiting.set(id, { resolve, reject, onProgress }); w.postMessage({ id, ...msg }, transfer || []); });
    const ready = call({ op: 'init', base });
    client = {
      async open(bytes, name, onProgress) { await ready; const r = await call({ op: 'open', bytes, name }, onProgress, [bytes.buffer]); return { doc: r.doc, module: r.module, summary: r.summary }; },
      async measure(doc) { try { return (await call({ op: 'measure', doc })).measure; } catch { return null; } },   // a model the engine cannot measure still opens
      async step(doc, onProgress) { return (await call({ op: 'save', doc, format: 'step' }, onProgress)).bytes; },
      async close(doc) { try { await call({ op: 'close', doc }); } catch { /* gone */ } },
    };
  } else {
    const cv = createConverter({ base });
    const docs = new Map();
    let n = 0;
    client = {
      async open(bytes, name, onProgress) { const d = await cv.open(bytes, { name, onProgress }); docs.set(++n, d); return { doc: n, module: d.module, summary: d.summary }; },
      async measure(doc) { try { return await docs.get(doc).measure(); } catch { return null; } },
      async step(doc, onProgress) { return docs.get(doc).save('step', { onProgress }); },
      async close(doc) { docs.get(doc)?.close(); docs.delete(doc); },
    };
  }
  return client;
}

const mb = (n) => (n / 1e6).toFixed(1);

/** Reads the file through the engine and returns what importMesh's add-on path takes: { partcraft, noteTexts }. Throws EngineError / Error. */
export async function readViaEngine(file, { ui, fallback = false } = {}) {
  const say = (key, vars) => { if (ui && ui.busyText) ui.busyText.textContent = t(key, vars); };
  if (file.size > MAX_BYTES) throw new EngineError('open.convert.err.too_big', { mb: Math.round(MAX_BYTES / 1048576) });
  const bytes = file.bytes ? await file.bytes() : new Uint8Array(await file.arrayBuffer());
  const names = modulesOf(file.name, bytes);
  const nm = (m) => (MODULES[m] || {}).label || m;
  say('open.convert.preparing', { name: names.map(nm).join(' / ') });
  const cv = getClient();
  const progress = (p) => {
    if (p.phase === 'download') say(p.total ? 'open.convert.loading' : 'open.convert.loading_unknown', { name: nm(p.module), got: mb(p.bytes), total: mb(p.total) });
    else if (p.phase === 'compile') say('open.convert.compiling', { name: nm(p.module) });
    else if (p.phase === 'open') say('open.convert.opening', { file: file.name, name: nm(p.module) });
  };
  let opened;
  try { opened = await cv.open(bytes, file.name, progress); } catch (e) { throw new EngineError('open.convert.err.engine', { name: names.map(nm).join(' / '), why: String(e && e.message || e) }); }
  try {
    say('open.convert.building', { name: file.name });
    const measure = await cv.measure(opened.doc);
    let stepBytes;
    try { stepBytes = await cv.step(opened.doc, progress); } catch (e) { throw new EngineError('open.convert.err.engine', { name: nm(opened.module), why: String(e && e.message || e) }); }
    const { readStep } = await import('./step/read.js');
    const mapped = mapEngineResult({ stepBytes, readStep, summary: opened.summary, measure, module: opened.module, label: nm(opened.module) });
    const notes = [...(fallback ? [{ key: 'open.convert.note.fallback', vars: { name: nm(opened.module) } }] : []), ...mapped.notes, ...capabilityNotes(opened.module)];
    const losses = opened.summary && opened.summary.losses ? Object.keys(opened.summary.losses) : [];
    if (losses.length && typeof console !== 'undefined') console.info('conversion engine, not carried over from ' + file.name + ':', losses.join(', '));   // i18n-ignore: console detail
    return { partcraft: mapped.partcraft, format: nm(opened.module), repair: true, noteTexts: notes.map((n) => t(n.key, n.vars)) };
  } finally { cv.close(opened.doc); }
}

export async function openWithEngine({ ui, importMesh }, file, { fallback = false } = {}) {
  const importer = { read: (f) => readViaEngine(f, { ui, fallback }) };
  if (!fallback) { await importMesh(file, { step: true, addon: importer }); return true; }
  // fallback: read first, and only when it worked go through the import dialog; otherwise the app's own refusal stays what the person sees
  let got;
  ui.busy.hidden = false;
  try { got = await readViaEngine(file, { ui, fallback: true }); } catch { return false; } finally { ui.busy.hidden = true; }
  await importMesh(file, { step: true, addon: { read: async () => got } });
  return true;
}

/** Words for an engine error, for importMesh's refusal dialog (it uses err.code + err.vars when present). */
export { EngineError };

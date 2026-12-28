/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: worker plumbing; errors go back as codes the page turns into words. */
/**
 * open-read-worker.js: one file read off the page (0.16) by open-read-kinds.js. Started by open-read.js; Stop on the card ends this worker.
 *   ← { ready: true }   → { kind, bytes, name, data, lang }   ← { stage } … { out, methods? } | { error: { code, vars, message } } | { onPage: true }
 *   With `methods` (a native design's document) the worker stays: → { call, method, args } ← { reply, value | error }, until the page ends it.
 */
import { run } from './open-read-kinds.js';
import { init } from './i18n.js';

function buffersOf(v, out = new Set(), depth = 0) {
  if (!v || typeof v !== 'object' || depth > 5) return out;
  if (ArrayBuffer.isView(v)) { if (v.buffer instanceof ArrayBuffer) out.add(v.buffer); return out; }
  if (Array.isArray(v)) { if (typeof v[0] === 'object') for (const x of v) buffersOf(x, out, depth + 1); return out; }
  if (v instanceof Map || v instanceof Set) return out;
  for (const x of Object.values(v)) buffersOf(x, out, depth + 1);
  return out;
}

let held = null;   // a native design's document: it reads more on demand, so it stays here and the page asks for it

async function call({ call, method, args }) {
  try {
    const value = await held[method](...args);
    self.postMessage({ reply: call, value }, [...buffersOf({ value: ArrayBuffer.isView(value) ? null : value })]);
  } catch (err) {
    self.postMessage({ reply: call, error: { code: err?.code || null, vars: err?.vars || null, message: String(err?.message || err), name: err?.name || 'Error' } });
  }
}

self.onmessage = async (e) => {
  if (e.data.call) { await call(e.data); return; }
  const { kind, bytes, name, data, lang } = e.data;
  try {
    if (lang) init(lang);
    const out = await run(kind, bytes, name, data, (stage) => self.postMessage({ stage }));
    const methods = out.doc ? Object.keys(out.doc).filter((k) => typeof out.doc[k] === 'function') : [];
    if (methods.length) {
      held = out.doc;
      const doc = Object.fromEntries(Object.entries(out.doc).filter(([, v]) => typeof v !== 'function'));
      self.postMessage({ out: { doc }, methods });
      return;
    }
    try { self.postMessage({ out }, [...buffersOf(out)]); } catch (err) {
      if (err && err.name === 'DataCloneError') { self.postMessage({ onPage: true }); return; }   // something that cannot cross: the page reads it itself
      throw err;
    }
  } catch (err) {
    self.postMessage({ error: { code: err?.code || null, vars: err?.vars || null, message: String(err?.message || err), name: err?.name || 'Error' } });
  }
};
self.postMessage({ ready: true });

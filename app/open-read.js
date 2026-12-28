/* SPDX-License-Identifier: Apache-2.0 */
/**
 * open-read.js: a file read off the page under the shared card, with Stop (0.16; Open, Import, drop and hand-over all come here).
 *   readInWorker(kind, bytes, name, { data, signal, onStage, onPage }) → the reader's plain data (open-read-kinds.js)
 *   carded(t, file, kind, data) → { bytes, out }: the card "Opening <file>" around the read; a stopped read rejects (isStopped).
 * One worker per read, ended when the read is over or stopped, so a stopped read leaves nothing behind and the next one starts
 * fresh. When a worker cannot start, or the answer cannot cross, the read runs on the page (`onPage` first: no Stop there).
 */
import { busy } from './app-busy.js';
import { orStopped, painted, throwIfStopped } from './open-stop.js';
import { pageCatalog } from './exact-client.js';

export const isStopped = (err) => !!(err && (err.stopped || err.openStopped));
const stoppedError = () => Object.assign(new Error('stopped'), { stopped: true });
const errorOf = (e) => Object.assign(new Error(e.message), { name: e.name }, e.code ? { code: e.code, vars: e.vars || {} } : {});

/** The page is cross-origin isolated: a worker started from a blob that imports the module takes the page's own policy. */
function startWorker() {
  const url = URL.createObjectURL(new Blob(['import ' + JSON.stringify(new URL('./open-read-worker.js', import.meta.url).href) + ';'], { type: 'text/javascript' }));
  const w = new Worker(url, { type: 'module', name: 'PartCraft file reader' });   // i18n-ignore: worker name (developer tools)
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return w;
}

async function onThisThread(kind, bytes, name, data, signal, onStage, onPage) {
  if (signal?.aborted) throw stoppedError();
  onPage?.();
  await new Promise((r) => setTimeout(r, 30));
  return (await import('./open-read-kinds.js')).run(kind, bytes, name, data, onStage);
}

export function readInWorker(kind, bytes, name, { data = {}, signal = null, onStage = null, onPage = null, makeWorker = startWorker } = {}) {
  if (signal?.aborted) return Promise.reject(stoppedError());
  const here = () => onThisThread(kind, bytes, name, data, signal, onStage, onPage);
  let w;
  try { w = makeWorker(); } catch { return here(); }
  return new Promise((resolve, reject) => {
    let ready = false, over = false;
    const end = (fn, v) => {
      if (over) return;
      over = true;
      signal?.removeEventListener('abort', stop);
      w.onmessage = w.onerror = null;
      try { w.terminate(); } catch { /* gone already */ }
      fn(v);
    };
    const stop = () => end(reject, stoppedError());
    signal?.addEventListener('abort', stop, { once: true });
    w.onmessage = (e) => {
      const m = e.data;
      if (m.ready) {
        ready = true;
        const copy = new Uint8Array(bytes);   // the caller keeps its own bytes
        w.postMessage({ kind, bytes: copy, name, data, lang: pageCatalog() }, [copy.buffer]);
      } else if (m.stage) onStage?.(m.stage);
      else if (m.error) end(reject, errorOf(m.error));
      else if (m.onPage) end(() => here().then(resolve, reject));
      else if (m.methods) {   // the worker keeps the document; its readers are asked there until out.doc.dispose()
        over = true;
        signal?.removeEventListener('abort', stop);
        lend(w, m.out.doc, m.methods);
        resolve(m.out);
      } else end(resolve, m.out);
    };
    w.onerror = (e) => {
      e?.preventDefault?.();
      if (ready) end(reject, new Error(e?.message || 'worker error'));   // i18n-ignore: never shown to a person as it is
      else end(() => here().then(resolve, reject));
    };
  });
}

/** The document's on-demand readers, asked in the worker that holds it; dispose() ends the worker. */
function lend(w, doc, methods) {
  const waiting = new Map();
  let seq = 0, gone = false;
  w.onmessage = (e) => {
    const m = e.data, p = waiting.get(m.reply);
    if (!p) return;
    waiting.delete(m.reply);
    if (m.error) p.reject(errorOf(m.error)); else p.resolve(m.value);
  };
  w.onerror = (e) => { e?.preventDefault?.(); for (const p of waiting.values()) p.reject(new Error(e?.message || 'worker error')); waiting.clear(); };   // i18n-ignore: never shown to a person as it is
  for (const method of methods) {
    doc[method] = (...args) => new Promise((resolve, reject) => {
      if (gone) { reject(stoppedError()); return; }
      const call = ++seq;
      waiting.set(call, { resolve, reject });
      w.postMessage({ call, method, args });
    });
  }
  Object.defineProperty(doc, 'dispose', { value: () => {
    if (gone) return;
    gone = true;
    try { w.terminate(); } catch { /* gone already */ }
    for (const p of waiting.values()) p.reject(stoppedError());
    waiting.clear();
  } });
}

const STAGES = { repair: 'app.open.repairing', shapes: 'app.open.shapes' };
const fileBytes = async (f) => (f.bytes ? f.bytes() : new Uint8Array(await f.arrayBuffer()));   // a host file (host.js) or a File

export function carded(t, f, kind, data = {}, { bytes = null, after = null } = {}) {
  const size = f.size || bytes?.length || 0;
  return busy({ title: t('app.open.h', { name: f.name }), detail: size ? (size / 1048576).toFixed(1) + ' MB' : '', delayMs: size < 1048576 ? 1500 : 300 }, async (job) => {
    job.stage(t('app.open.reading'));
    const all = bytes || await orStopped(job, fileBytes(f));
    const out = await readInWorker(kind, all, f.name, { data, signal: job.signal,
      onStage: (s) => job.stage(t(STAGES[s] || 'app.open.reading')),
      onPage: () => { job.canStop(false); job.stage(t('app.open.on_page')); } });
    let extra;
    try {
      if (after) {   // work that needs the page (its kernel): a Stop drops the result and ends the worker that holds the document
        job.canStop(true);
        job.stage(t('app.open.shapes'));
        await painted();
        throwIfStopped(job);
        extra = await orStopped(job, after(out, job));
      }
      await painted();   // a Stop pressed in this last moment still counts
      throwIfStopped(job);
    } catch (err) { out.doc?.dispose?.(); throw err; }
    return { bytes: all, out, after: extra };
  });
}

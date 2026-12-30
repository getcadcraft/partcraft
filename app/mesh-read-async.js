/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: worker plumbing; no words of its own. */
/**
 * mesh-read-async.js — readMeshAsync(bytes, name, { signal, onStage, onPage }) → { read, fixed }, what
 * readMeshFile + repairMesh give, worked out in a module worker (mesh-read-worker.js) so a big file does not hold the page (0.16).
 * One worker per read: it is ended when the read is over or stopped, so a stopped read leaves nothing behind.
 * A stopped read rejects with `err.stopped`. When a worker cannot start (no Worker, it fails before it says it is ready) the
 * read runs on this thread, as before (`onPage` is told first: that part cannot be stopped). Never after Stop.
 */

const stoppedError = () => Object.assign(new Error('stopped'), { stopped: true });

/** The page is cross-origin isolated: a worker started from a blob that imports the module takes the page's own policy. */
function startWorker() {
  const url = URL.createObjectURL(new Blob(['import ' + JSON.stringify(new URL('./mesh-read-worker.js', import.meta.url).href) + ';'], { type: 'text/javascript' }));
  const w = new Worker(url, { type: 'module', name: 'PartCraft mesh reader' });   // i18n-ignore: worker name (developer tools)
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return w;
}

async function onThisThread(bytes, name, signal, onStage, onPage) {
  if (signal?.aborted) throw stoppedError();
  onPage?.();
  await new Promise((r) => setTimeout(r, 30));
  const { readMeshFile, repairMesh } = await import('./meshimport.js');
  const read = await readMeshFile(bytes, name);
  onStage?.('repair');
  return { read, fixed: repairMesh(read) };
}

export function readMeshAsync(bytes, name, { signal = null, onStage = null, onPage = null, makeWorker = startWorker } = {}) {
  if (signal?.aborted) return Promise.reject(stoppedError());
  let w;
  try { w = makeWorker(); } catch { return onThisThread(bytes, name, signal, onStage, onPage); }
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
        w.postMessage({ bytes: copy, name }, [copy.buffer]);
      } else if (m.stage) onStage?.(m.stage);
      else if (m.error) end(reject, Object.assign(new Error(m.error.message), m.error.code ? { code: m.error.code, vars: m.error.vars || {} } : {}, m.error.also ? { also: m.error.also } : {}));
      else end(resolve, { read: m.read, fixed: m.fixed });
    };
    w.onerror = (e) => {
      e?.preventDefault?.();
      if (ready) end(reject, new Error(e?.message || 'worker error'));
      else end(() => onThisThread(bytes, name, signal, onStage, onPage).then(resolve, reject));
    };
  });
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mesh-kernel-worker.js — the mesh kernel's rebuild as a compute-worker op (0.10 PERF.39, session `model-part-10`; DOM-free).
 * A part that takes long to build (750 features: 3 s; a 40 × 40 hole plate: 9 s) is rebuilt here, so the page keeps
 * answering; partcraft.js sends the newest part and draws the result when it lands (the newest request wins).
 *
 *   meshRegen({ part, upTo, manifoldUrl, threadSizes }, ctx) → kernel.js regenerate()'s result (plain data: Maps, typed arrays)
 *     manifoldUrl  the page's own URL of manifold-3d (import.meta.resolve: the import map does not reach a worker); the module
 *                  is loaded once per worker, so its checkpoints (kernel.js, D7.51) stay for the next rebuild
 *     progress     ctx.progress(features done / features to build), at most ~6 a second
 * The sketches arrive solved (the page solves them first, as for the exact kernel), so the page and the worker build the same part.
 */
import { addOps } from './worker-ops.js';
import { regenerate, clearCheckpoints } from './kernel.js';
import { setWorkerSizes } from './thread-sizes.js';   // 0.14 MW.508
import { previewAnswer } from './step-preview-data.js';
import { setComponentReuse, clearComponentCache } from './script-components-cache.js';

let M = null, loading = null;
async function manifold(url) {
  if (M) return M;
  if (!loading) loading = import(url).then(async (mod) => { const m = await mod.default(); m.setup(); M = m; return m; }).finally(() => { loading = null; });
  return loading;
}

let clears = 0;   // 0.16 MW.934: how often the page has asked to clear the component cache
export async function meshRegen({ part, upTo = null, manifoldUrl, threadSizes = [], components = null }, ctx = { progress() {}, transfer() {} }) {
  const m = await manifold(manifoldUrl);
  setWorkerSizes(threadSizes);   // 0.14 MW.508: sizes of your own the page has (the part's threads may use them)
  if (components) {
    setComponentReuse(components.on);
    if (components.clears !== clears) { clears = components.clears; clearComponentCache(); clearCheckpoints(); }
  }
  let last = 0;
  const r = regenerate(part, m, { upTo, progress: (f) => { const now = Date.now(); if (now - last > 160) { last = now; ctx.progress(f); } } });
  if (r.mesh) for (const k of ['positions', 'indices', 'triFeature', 'triFace', 'triStyle', 'edgeSegs', 'segEdge']) if (r.mesh[k]?.buffer) ctx.transfer(r.mesh[k].buffer);
  return r;
}

/** 0.14 MW.257: the part as it stood after `upTo` features, for the history's hover preview: it starts from the states this worker keeps
 *  and keeps none, and gives up after `ms` → { late: true }. Only what the preview draws and checks comes back. */
export async function meshPreview({ part, upTo, ms, manifoldUrl }) {
  const r = regenerate(part, await manifold(manifoldUrl), { upTo, checkpoints: 'read', deadline: performance.now() + ms });
  return previewAnswer(r);
}

addOps({ meshRegen, meshPreview });

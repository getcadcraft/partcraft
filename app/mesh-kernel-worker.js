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
import { unpacker } from './mesh-carry.js';   // MW.1534
import { lightMesh } from './mesh-light.js';   // MW.1534
import { featureSegs, OUTLINE_TRIS } from './mesh-edges.js';   // MW.1534
import { shapePreviewParts } from './shape-preview-parts.js';   // MW.1534

let M = null, loading = null;
async function manifold(url) {
  if (M) return M;
  if (!loading) loading = import(url).then(async (mod) => { const m = await mod.default(); m.setup(); M = m; return m; }).finally(() => { loading = null; });
  return loading;
}

const unpack = unpacker();
let clears = 0;   // 0.16 MW.934: how often the page has asked to clear the component cache
export async function meshRegen({ part, upTo = null, manifoldUrl, threadSizes = [], components = null }, ctx = { progress() {}, transfer() {} }) {
  const m = await manifold(manifoldUrl);
  setWorkerSizes(threadSizes);   // 0.14 MW.508: sizes of your own the page has (the part's threads may use them)
  if (components) {
    setComponentReuse(components.on);
    if (components.clears !== clears) { clears = components.clears; clearComponentCache(); clearCheckpoints(); }
  }
  let last = 0;
  const r = regenerate(unpack(part), m, { upTo, step: (id, n, count) => ctx.progress({ step: id, n, count }), progress: (f) => { const now = Date.now(); if (now - last > 160) { last = now; ctx.progress(f); } } });   // step (0.16 MW.1349): for Stop
  if (r.mesh && !(r.mesh.edgeSegs && r.mesh.segEdge) && r.mesh.indices.length / 3 > OUTLINE_TRIS) r.mesh.featureSegs = featureSegs(r.mesh.positions, r.mesh.indices);   // MW.1534
  if (r.mesh) for (const k of ['positions', 'indices', 'triFeature', 'triFace', 'triStyle', 'edgeSegs', 'segEdge', 'featureSegs']) if (r.mesh[k]?.buffer) ctx.transfer(r.mesh[k].buffer);
  return r;
}

/** 0.14 MW.257: the part as it stood after `upTo` features, for the history's hover preview: it starts from the states this worker keeps
 *  and keeps none, and gives up after `ms` → { late: true }. Only what the preview draws and checks comes back. */
export async function meshPreview({ part, upTo, ms, manifoldUrl }) {
  const r = regenerate(part, await manifold(manifoldUrl), { upTo, checkpoints: 'read', deadline: performance.now() + ms });
  return previewAnswer(r);
}

/** MW.1534: the pieces a large part's ready shape takes away or keeps, drawn from lighter copies (the part's result is never made
 *  from them). `before`: the prefix before the shape; `after`: the page's built mesh. */
export async function meshShapePreview({ part, upTo, after, op, budget, manifoldUrl }) {
  const m = await manifold(manifoldUrl);
  const before = regenerate(unpack(part), m, { upTo, checkpoints: 'read' }).mesh;
  if (!before || !before.indices.length) return { removed: null, kept: null, simplified: false };
  const half = Math.floor(budget * 0.45);
  const b = lightMesh(m, before, half), a = lightMesh(m, after, half);
  const r = shapePreviewParts(m, b, a, op, { budget });
  return { removed: r.removed, kept: r.kept, tooLarge: r.tooLarge, simplified: b.moved > 0 || a.moved > 0 };
}

/** MW.1534: "Open with fewer triangles" in the open box of a very large mesh file. */
export async function meshReduce({ positions, indices, target, manifoldUrl }, ctx = { transfer() {} }) {
  const r = lightMesh(await manifold(manifoldUrl), { positions, indices }, target);
  ctx.transfer(r.positions.buffer, r.indices.buffer);
  return r;
}

/** 0.16 MW.1349: starts the worker and loads the engine ahead of the first build that needs it. */
export async function meshWarm({ manifoldUrl }) { await manifold(manifoldUrl); return {}; }

addOps({ meshRegen, meshPreview, meshWarm, meshShapePreview, meshReduce });

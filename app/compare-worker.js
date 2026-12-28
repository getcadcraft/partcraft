/* SPDX-License-Identifier: Apache-2.0 */
/**
 * compare-worker.js — compare.js as a compute-worker op for big meshes (0.14 MW.147; DOM-free), so the page keeps
 * answering and Stop can end it.
 *   compareShapes({ a, b, tol }, ctx) → compareMeshes(a, b, { tol, view: true })
 *   fitShapes({ a, b, tol }, ctx) → alignBestFit(a, b, { tol })     (0.16 MW.1493; progress { f, tried, of }; Stop ends the worker)
 */
import { addOps } from './worker-ops.js';
import { compareMeshes, alignBestFit } from './compare.js';

export async function compareShapes({ a, b, tol }, ctx = { progress() {}, transfer() {} }) {
  let last = 0;
  const r = compareMeshes(a, b, { tol, view: true, progress: (f) => { const now = Date.now(); if (now - last > 160) { last = now; ctx.progress(f); } } });
  ctx.transfer(r.perVertexA.buffer, r.view.a.positions.buffer, r.view.a.d.buffer, r.view.a.side.buffer, r.view.b.positions.buffer, r.view.b.d.buffer, r.view.b.side.buffer);
  return r;
}

export async function fitShapes({ a, b, tol }, ctx = { progress() {} }) {
  let last = 0;
  return alignBestFit(a, b, { tol, progress: (f, tried, of) => { const now = Date.now(); if (now - last > 160) { last = now; ctx.progress({ f, tried, of }); } } });
}

addOps({ compareShapes, fitShapes });

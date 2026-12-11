/* SPDX-License-Identifier: Apache-2.0 */
/**
 * compare-worker.js — compare.js as a compute-worker op for big meshes (0.14 MW.147; DOM-free), so the page keeps
 * answering and Stop can end it.
 *   compareShapes({ a, b, tol }, ctx) → compareMeshes(a, b, { tol, view: true })
 */
import { addOps } from './worker-ops.js';
import { compareMeshes } from './compare.js';

export async function compareShapes({ a, b, tol }, ctx = { progress() {}, transfer() {} }) {
  let last = 0;
  const r = compareMeshes(a, b, { tol, view: true, progress: (f) => { const now = Date.now(); if (now - last > 160) { last = now; ctx.progress(f); } } });
  ctx.transfer(r.perVertexA.buffer, r.view.a.positions.buffer, r.view.a.d.buffer, r.view.a.side.buffer, r.view.b.positions.buffer, r.view.b.d.buffer, r.view.b.side.buffer);
  return r;
}

addOps({ compareShapes });

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * hex-worker.js — the curved hex-mesh static study as one compute-worker op (MW.15; DOM-free). tet-worker.js imports this file, so every
 * worker that loads tet-worker.js also has `hexSolve`.
 *   hexSolve(job)   job.kind 'static': hexmesh.js + hexfea.js → the same result shape as tet-worker tetSolve (mesher 'hex'); the plot
 *                   mesh is the boundary of the hex20 mesh: every boundary 8-node face split into 6 triangles through its midside nodes,
 *                   so curved faces stay curved, with `lines` along the element edges (the mesh overlay) and nodal values taken directly.
 * Cancel = terminate the worker. Progress: ctx.progress(0…1).
 */
import { addOps } from './worker-ops.js';
import { solveHexStudy, solveHexCases } from './hexfea.js';
import { meshElements } from './inside-elements.js';

const progress = (ctx) => { let last = 0; return (f) => { const now = Date.now(); if (now - last > 150) { last = now; ctx.progress(Math.max(0, Math.min(1, f))); } }; };

/** The boundary of a hex20 model as a plot mesh → { positions, indices, triFace, lines, node (model node per vertex) } */
export function hexPlotMesh(model) {
  const map = new Map(), node = [];
  const vid = (n) => { let v = map.get(n); if (v === undefined) { v = node.length; map.set(n, v); node.push(n); } return v; };
  const nq = model.bquad.length / 8, idx = new Uint32Array(nq * 18), tf = new Int32Array(nq * 6), seen = new Set(), lines = [];
  for (let q = 0; q < nq; q++) {
    const [c0, c1, c2, c3, m01, m12, m23, m30] = Array.from(model.bquad.subarray(8 * q, 8 * q + 8), vid);
    idx.set([c0, m01, m30, c1, m12, m01, c2, m23, m12, c3, m30, m23, m01, m12, m23, m01, m23, m30], 18 * q);
    tf.fill(model.bface[q], 6 * q, 6 * q + 6);
    for (const [a, m, b] of [[c0, m01, c1], [c1, m12, c2], [c2, m23, c3], [c3, m30, c0]]) { const k = Math.min(a, b) * 4294967296 + Math.max(a, b); if (seen.has(k)) continue; seen.add(k); lines.push(a, m, m, b); }
  }
  const positions = new Float32Array(3 * node.length);
  node.forEach((n, v) => { positions[3 * v] = model.X[3 * n]; positions[3 * v + 1] = model.X[3 * n + 1]; positions[3 * v + 2] = model.X[3 * n + 2]; });
  return { positions, indices: idx, triFace: tf, lines: Uint32Array.from(lines), node: Int32Array.from(node) };
}
const at = (pm, values, comps = 1) => { const out = new Float32Array(pm.node.length * comps); pm.node.forEach((n, v) => { for (let c = 0; c < comps; c++) out[comps * v + c] = values[comps * n + c]; }); return out; };

export function hexSolve(job, ctx = { progress() {}, transfer() {} }) {
  const prog = progress(ctx);
  if (job.loadSets) {   // MW.1799: several load cases on one mesh
    let pm = null, plot = null;
    const results = solveHexCases(job, prog).map((r) => {
      if (!pm) { pm = hexPlotMesh(r.model); plot = send(ctx, pm); }
      return result(job, ctx, r, pm, plot);
    });
    return { kind: 'static', caseResults: results };
  }
  const r = solveHexStudy(job, prog), pm = hexPlotMesh(r.model);
  return result(job, ctx, r, pm, send(ctx, pm));
}
const send = (ctx, pm) => { ctx.transfer(pm.positions.buffer, pm.indices.buffer, pm.triFace.buffer, pm.lines.buffer); return { positions: pm.positions, indices: pm.indices, triFace: pm.triFace, lines: pm.lines }; };
function result(job, ctx, r, pm, plotMesh) {
  const vertex = { vm: at(pm, r.vm), disp: at(pm, r.disp), u: at(pm, r.u, 3), s1: at(pm, r.s1), s3: at(pm, r.s3), strain: at(pm, r.strain) };
  ctx.transfer(...Object.values(vertex).map((a) => a.buffer));
  const inside = job.elements ? meshElements(r.model.X, r.model.hexes, 20, 8, r.vmElem) : null;   // MW.1800
  if (inside) ctx.transfer(inside.centre.buffer, inside.size.buffer, inside.vm.buffer);
  return {
    ...(inside ? { elements: inside } : {}),
    kind: 'static', mesher: 'hex', summary: r.summary, iterations: r.iterations, residual: r.residual, material: r.material, ms: r.ms,
    maxVm: r.maxVm, maxVmElem: r.maxVmElem, maxDisp: r.maxDisp, minSafety: r.minSafety, reaction: r.reaction, groupReactions: r.groupReactions, loadTotal: r.loadTotal,
    maxS1: r.maxS1, minS3: r.minS3, errorPct: null, loadAreas: r.groups.loads.map((g) => ({ type: g.type, area: g.area ?? null, exactArea: g.exactArea ?? null })),
    thermal: null, adaptive: null, vertex, plotMesh,
  };
}

addOps({ hexSolve });

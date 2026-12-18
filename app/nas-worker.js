/* SPDX-License-Identifier: Apache-2.0 */
/**
 * nas-worker.js — a study's solid mesh as NASTRAN bulk data, one compute-worker op (DOM-free): the mesh is built as the
 * study's own solver builds it (tetrahedra, curved hexahedra or voxels) and written with its element types.
 *   nasStudy(job) → { text, nodes, elements }
 */
import { addOps } from './worker-ops.js';
import { meshJob } from './tetfea.js';
import { hexMeshJob } from './hexfea.js';
import * as VX from './voxel.js';
import { readMaterial, tonnesPerMm3 } from './materials.js';
import { applyEnv } from './env/env.js';
import { studyBdf } from './nas-part.js';

// hex20 node order of hex-elements.js (bottom, top, then vertical midsides) → the file's (bottom, vertical, top)
const CHEXA20 = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 16, 17, 18, 19, 12, 13, 14, 15];

function solidMesh(job) {
  if (job.mesher === 'tet') {
    const { model } = meshJob(job);
    return { X: model.X, conn: Array.from(model.tets10), type: 'CTETRA', size: 10 };
  }
  if (job.mesher === 'hex') {
    const { model } = hexMeshJob(job), conn = [];
    for (let e = 0; e < model.hexes.length / 20; e++) for (const k of CHEXA20) conn.push(model.hexes[20 * e + k]);
    return { X: model.X, conn, type: 'CHEXA', size: 20 };
  }
  const g = VX.voxelize(job.mesh, { h: job.h }), off = VX.cornerOffsets(g), at = new Map(), X = [], conn = [];
  for (let e = 0; e < g.solid.length; e++) {
    if (g.solid[e] !== 1) continue;
    const first = VX.elemNode0(g, e);
    for (const o of off) {
      let i = at.get(first + o);
      if (i === undefined) { i = at.size; at.set(first + o, i); X.push(...VX.nodeXYZ(g, first + o)); }
      conn.push(i);
    }
  }
  return { X, conn, type: 'CHEXA', size: 8 };
}

export function nasStudy(job) {
  job = applyEnv(job);
  const mat = readMaterial(job.material);
  return studyBdf({ ...solidMesh(job), material: { E: mat.E, nu: mat.nu, rho: tonnesPerMm3(mat.density) } }, job.title || 'study');
}

addOps({ nasStudy });

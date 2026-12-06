/* SPDX-License-Identifier: Apache-2.0 */
/**
 * hexgen.js — the curved hex mesh of a part (MW.15): chooses between the two methods of this folder.
 *   grid  hexmesh.js    box grid + boundary layer pillowed on and projected onto the exact surfaces: regular hexahedra, the best
 *                       elements where it works (box-like parts, walls on the grid); it can fail to give a clean mesh on strongly
 *                       curved or thin parts
 *   split hexsplit.js   every tetrahedron of the curved tetrahedral mesh cut into four hexahedra: always valid, follows every curve
 *   auto  (default)     grid first; kept only when it is clean (no element pulled off the surface, scaled Jacobian ≥ 0.3), else split
 * → Mesh as hexmesh.js, with stats.method 'grid' | 'split' (and stats.tried when auto fell back, why).
 */
import { hexMesh } from './hexmesh.js';
import { hexFromTets } from './hexsplit.js';

export const GRID_CLEAN = { minSj: 0.3, maxDevOverH: 1e-6 };
export function hexAuto(mesh, faces, opts = {}) {
  const method = opts.method || 'auto';
  if (method === 'split') return hexFromTets(mesh, faces, opts);
  const clean = (g) => g.stats.relaxed === 0 && g.quality.minScaledJacobian >= GRID_CLEAN.minSj && g.stats.maxSurfaceDeviation <= GRID_CLEAN.maxDevOverH * g.stats.h + 1e-9;
  const tried = [];   // i18n-ignore-start: a diagnostic kept in the mesh stats for tests and developers, never shown
  for (const pillow of method === 'grid-pillow' ? [true] : method === 'grid' ? [false, true] : [false, true]) {
    try {
      const g = hexMesh(mesh, faces, { ...opts, pillow }); g.stats.method = 'grid';
      if (method !== 'auto' || clean(g)) return g;
      tried.push(`${pillow ? 'pillowed grid' : 'plain grid'}: ${g.stats.relaxed} nodes pulled off the surface, scaled Jacobian ${g.quality.minScaledJacobian.toFixed(2)}`);
    } catch (e) { if (method !== 'auto') throw e; tried.push(`${pillow ? 'pillowed grid' : 'plain grid'}: ${e.message}`); }
  }
  // i18n-ignore-end
  const why = tried.join('; ');
  const s = hexFromTets(mesh, faces, opts); s.stats.method = 'split'; s.stats.tried = why;
  return s;
}

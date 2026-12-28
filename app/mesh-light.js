/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mesh-light.js — MW.1534: a lighter copy of a closed triangle solid, made with the mesh engine's own simplify (DOM-free).
 * Used for two things only, both of them asked for in words: "Open with fewer triangles" in the box of a very large file, and the
 * drawing of a preview above its limit ("Preview simplified"). A part's own result is never made from a lighter copy.
 *
 *   lightMesh(M, { positions, indices }, target) → { positions, indices, moved }   at most `target` triangles when the engine can;
 *       moved: how far (in the mesh's own units) the surface was allowed to move. The mesh as it is when it is small enough.
 */
export function lightMesh(M, m, target) {
  const nt = m.indices.length / 3;
  if (nt <= target) return { positions: m.positions, indices: m.indices, moved: 0 };
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < m.positions.length; i += 3) for (let k = 0; k < 3; k++) { const v = m.positions[i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  const size = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1;
  const mesh = new M.Mesh({ numProp: 3, vertProperties: Float32Array.from(m.positions), triVerts: Uint32Array.from(m.indices) });
  mesh.merge();
  let solid = new M.Manifold(mesh), moved = 0;
  try {
    // the distance starts near the triangles' own size for the count asked for and doubles until the count is under it
    for (let tol = (size / Math.sqrt(target)) / 40; solid.numTri() > target && tol < size / 20; tol *= 2) {
      const next = solid.simplify(tol);
      if (next.isEmpty()) { next.delete(); break; }
      solid.delete(); solid = next; moved += tol;
    }
    const g = solid.getMesh(), n = g.numProp, nv = g.vertProperties.length / n, positions = new Float32Array(nv * 3);
    for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) positions[i * 3 + k] = g.vertProperties[i * n + k];
    return { positions, indices: Uint32Array.from(g.triVerts), moved };
  } finally { solid.delete(); }
}

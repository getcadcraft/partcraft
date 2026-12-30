/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: geometry only; no words a person reads. */
/**
 * tangent-edges.js (MW.1545; DOM-free): which edges of a body's build the view may leave out when Tangent edges are hidden.
 * An edge is left out when its two faces run into each other without a corner: the same test chain selection uses (select-chain.js).
 *
 *   noteBuild(build)      a rebuild's { mesh, faces, edges }: the view is handed the mesh alone, the face tables are remembered here
 *   facesKnown(mesh)      → true when the lines of this mesh carry edge numbers and its faces are known (cheap: no triangle is read)
 *   smoothEdges(mesh)     → Set of edge numbers (the numbers of mesh.segEdge), or null when the faces are not known.
 *                           Worked out once per mesh (one build of a body) and kept.
 */
import { turnAngles, isSmooth } from './select-chain.js';

const builds = new WeakMap(), kept = new WeakMap();

export function noteBuild(build) {
  if (build?.mesh && build.faces && build.edges) builds.set(build.mesh, build);
}

function tables(mesh) {
  if (!mesh?.edgeSegs || !mesh.segEdge || !mesh.triFace) return null;
  const b = builds.get(mesh), faces = mesh.faces || b?.faces, edges = mesh.edges || b?.edges;
  return faces?.length && edges?.length ? { faces, edges, mesh, triFace: mesh.triFace } : null;
}

export const facesKnown = (mesh) => !!tables(mesh);

export function smoothEdges(mesh) {
  const got = mesh && kept.get(mesh);
  if (got) return got;
  const body = tables(mesh);
  if (!body) return null;
  const turns = turnAngles(body), set = new Set();
  turns.forEach((a, i) => { if (isSmooth(turns, i)) set.add(i); });
  kept.set(mesh, set);
  return set;
}

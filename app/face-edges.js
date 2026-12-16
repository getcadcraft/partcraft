/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — no words for people here. */
/**
 * face-edges.js: the edges round a face, for Fillet and Chamfer (MW.653; DOM-free).
 *
 *   faceEdges(build, fi) → { edges: [indices], left }   every edge on the border of face fi (outer loop and holes) that the
 *     feature can take; `left` counts the border edges it cannot. build = a named build ({ faces, edges, exact? }).
 *   The mesh kernel rounds straight edges between two flat faces, full round rims between a cylinder and a flat face
 *   square to it, and arcs that run tangentially into their neighbours (kernel.js edgeTools, rim-round.js, edge-run.js);
 *   the exact kernel takes any edge between two different faces.
 *
 * faceClick.on: the "Click a face for its edges" tick (this session only; Alt+click does the same without it).
 */
import { rimKind } from './rim-round.js';   // MW.773
import { runsOn } from './edge-run.js';   // MW.817

export const faceClick = { on: false };

export function faceEdges(build, fi) {
  const face = build?.faces?.[fi], out = { edges: [], left: 0 };
  if (!face?.name) return out;
  const flat = new Set(build.faces.filter((f) => f.type === 'plane').map((f) => f.name));
  const named = (n) => build.faces.find((f) => f.name === n);
  build.edges.forEach((e, i) => {
    if (!e.faces.includes(face.name) || e.faces[0] === e.faces[1]) return;
    const rim = rimKind(e, named(e.faces[0]), named(e.faces[1]));
    if (build.exact || (e.type === 'line' && e.faces.every((n) => flat.has(n))) || rim?.ok || (rim?.why === 'partial' && runsOn(build, i))) out.edges.push(i); else out.left++;
  });
  return out;
}

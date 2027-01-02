/* SPDX-License-Identifier: Apache-2.0 */
/**
 * surfaces-bake-pc.js — MW.1742: what "Bake into the part" carries with a solid of the Surfaces panel: the colour of each of its faces (its own, else
 * its layer's) and, when no face of it shows, its hidden state. A part has no tags, so the layer itself stays in Surfaces. DOM-free.
 *
 *   solidLook(N, doc, faceIds, triFace, nt) → { colours: ['#rrggbb' | null per face], triTag: Int32Array (each triangle's face), hidden }
 *     faceIds = the solid's faces in order; triFace = each of the nt triangles' place in that list (cc-nurbs solid.mesh). From a mesher that does
 *     not say (no triFace, or one of another length) every triangle takes the first face that shows.
 *   colourRuns(MI, mesh, colours) → { solids, fcol } | {}   mesh = meshimport.js repairMesh's answer with its triTag: the colours as an import
 *     feature keeps them (part.js `solids`, `fcol`), the same shape as a STEP file opened on its own; {} when no face has a colour.
 */

export function solidLook(N, doc, faceIds, triFace, nt) {
  const faces = faceIds.map((id) => N.doc.item(doc, id));
  const known = !!triFace && triFace.length === nt;
  const lead = Math.max(0, faces.findIndex((f) => f && !N.doc.itemHidden(doc, f)));
  return {
    colours: faces.map((f) => (f ? N.doc.itemColor(doc, f) : null)),
    triTag: Int32Array.from({ length: nt }, (_, k) => (known ? triFace[k] : lead)),
    hidden: faces.length > 0 && faces.every((f) => !!f && N.doc.itemHidden(doc, f)),
  };
}

export function colourRuns(MI, mesh, colours) {
  const rgb = (c) => (c ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255) : null);
  return MI.stepColourRuns({ solids: [{ indices: mesh.indices, faceColours: colours.map(rgb), triFace: mesh.triTag }] }) || {};
}

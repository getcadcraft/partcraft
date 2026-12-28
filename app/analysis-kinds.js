/* SPDX-License-Identifier: Apache-2.0 */
/**
 * analysis-kinds.js — the faces of a part colored by their kind of surface (MW.1759; Surface analysis › Face kinds).
 * DOM-free. The kind is the face record's `type` (all three kernels keep one); a triangle without a face record is "other".
 *   FACE_KINDS                        legend order
 *   faceKinds(mesh, faces)            → { ids: { kind: [face index] }, count: { kind: n }, tris: Map(face index → [triangle]),
 *                                       of: Uint8Array(triangle → index in FACE_KINDS), loose: triangles with no face record }
 *   faceKindColors(mesh, res, colors) → Float32Array, 9 values per triangle (view3d.js setFaceColors); colors: { kind: [r,g,b] }
 */
export const FACE_KINDS = ['plane', 'cylinder', 'cone', 'sphere', 'torus', 'spline', 'thread', 'other'];

export function faceKinds(mesh, faces) {
  const nt = mesh.indices.length / 3, of = new Uint8Array(nt), tris = new Map(), other = FACE_KINDS.indexOf('other');
  const ids = Object.fromEntries(FACE_KINDS.map((k) => [k, []]));
  let loose = 0;
  for (let t = 0; t < nt; t++) {
    const f = mesh.triFace ? mesh.triFace[t] : -1, rec = f >= 0 ? faces?.[f] : null;
    if (!rec) { of[t] = other; loose++; continue; }
    let k = FACE_KINDS.indexOf(rec.type);
    if (k < 0) k = other;
    of[t] = k;
    let list = tris.get(f);
    if (!list) { tris.set(f, list = []); ids[FACE_KINDS[k]].push(f); }
    list.push(t);
  }
  for (const k of FACE_KINDS) ids[k].sort((a, b) => a - b);
  return { ids, count: Object.fromEntries(FACE_KINDS.map((k) => [k, ids[k].length])), tris, of, loose };
}

export function faceKindColors(mesh, res, colors) {
  const nt = mesh.indices.length / 3, out = new Float32Array(nt * 9);
  for (let t = 0; t < nt; t++) {
    const c = colors[FACE_KINDS[res.of[t]]];
    for (let k = 0; k < 3; k++) out.set(c, t * 9 + k * 3);
  }
  return out;
}

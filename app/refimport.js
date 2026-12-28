/* SPDX-License-Identifier: Apache-2.0 */
/**
 * refimport.js — 0.14 MW.248: a mesh file imported "as a reference body" (the import feature's `reference: true`).
 * The body is shown, not modelled: no kernel builds it (kernel.js and krn-build.js skip it), so it is never in the part's
 * solid, its volume, mass, parts list or print check. This file turns the feature's triangles into the part's own
 * coordinates (millimetres, y up: the same turn kernel.js meshImport makes), for the view, for "Include reference bodies
 * this time" and for the drawing views' phantom lines.
 *   referenceImports(part) → [{ id, name, positions: Float32Array, indices: Uint32Array, volume (mm³), bbox }]
 *   addReferenceMeshes(mesh, list) → a mesh of the same shape with these bodies added (no edge lines, no face names)
 *   usesReferenceImport(part) → boolean
 */
import { meshOf, UNITS } from './meshimport.js';
import { movePositions } from './import-place.js';   // 0.16 MW.1648
import { LAYER_KINDS, layerSpan } from './kicad-layers.js';   // MW.1345

/** MW.1345: a board's copper or mask layer: a body apart like a reference body, but it is part of the board, so it leaves in the files while it is shown. */
export const isBoardLayer = (f) => !!(f && f.type === 'import' && f.mesh && f.reference === true && LAYER_KINDS.includes(f.layer));
export const boardLayers = (part) => (part?.features || []).filter(isBoardLayer);

export const isReferenceImport = (f) => f && f.type === 'import' && f.mesh && f.reference === true && !f.suppressed;
export const usesReferenceImport = (part) => (part?.features || []).some((f) => f && f.type === 'import' && f.mesh && (f.reference === true || carvedSolids(f).length));

/**
 * Follow-up (MW.248, default kernel): a solid of an import that holds several (f.solids) can be a reference body on its own,
 * f.refSolids = [indexes into f.solids]. The mesh kernel then leaves those triangles out of the part's solid (kernel.js meshImport) and
 * this file supplies them as separate bodies, so they never reach an export, the print check, mass or the parts list.
 */
export const solidId = (f, k) => (k ? `${f.id}:${k + 1}` : f.id);
export function carvedSolids(f) {
  if (!f || f.type !== 'import' || !f.mesh || f.reference === true || !Array.isArray(f.refSolids) || !Array.isArray(f.solids) || (f.op || 'add') !== 'add') return [];
  return [...new Set(f.refSolids)].filter((k) => Number.isInteger(k) && k >= 0 && k < f.solids.length).sort((a, b) => a - b);
}
/** The ids of every imported reference body: a whole import ticked as one, and the solids marked apart. */
export const importReferenceIds = (part) => new Set([...carvedIds(part), ...(part?.features || []).filter(isReferenceImport).map((f) => f.id)]);
/** The ids of the solids of a part's imports that are carved out as reference bodies. */
export const carvedIds = (part) => new Set((part?.features || []).flatMap((f) => (f && !f.suppressed ? carvedSolids(f).map((k) => solidId(f, k)) : [])));

const cache = new WeakMap();   // feature object → { sig, bodies }
export function referenceImports(part) {
  const out = [];
  for (const f of part?.features || []) {
    const whole = isReferenceImport(f), carved = !whole && !f?.suppressed ? carvedSolids(f) : [];
    if (!whole && !carved.length) continue;
    const sig = `${isBoardLayer(f) ? f.layer + ',' + f.layerCu + ',' + f.layerMask + ',' + f.layerBoard + ',' + f.layerHidden + '|' : ''}${f.mesh.v}|${f.mesh.i}|${f.units}|${f.up}|${f.place ? f.place.r + ';' + f.place.t : ''}|${f.name || ''}|${whole ? 'all' : carved.join(',')}|${(f.solids || []).map((s) => s.tris + s.name).join(',')}`;
    let c = cache.get(f);
    if (!c || c.sig !== sig) {
      const bodies = [];
      try {
        if (whole && isBoardLayer(f)) { if (!f.layerHidden) bodies.push(layered(f)); }
        else if (whole) bodies.push(turned(f));
        else {
          let at = 0;
          const first = f.solids.map((s) => { const a = at; at += s.tris; return a; });
          for (const k of carved) bodies.push(turned(f, [first[k], first[k] + f.solids[k].tris], solidId(f, k), f.solids[k].name || `${f.name || f.file || f.id} ${k + 1}`, f.solids[k].colour || null));
        }
      } catch { bodies.length = 0; }
      c = { sig, bodies };
      cache.set(f, c);
    }
    out.push(...c.bodies);
  }
  return out;
}

/** A layer's mesh is one unit high: put it where the thicknesses say. */
function layered(f) {
  const b = turned(f);
  const [y0, y1] = layerSpan(f.layer, f.layerCu, f.layerMask, f.layerBoard);
  const P = b.positions;
  for (let i = 1; i < P.length; i += 3) P[i] = y0 + P[i] * (y1 - y0);
  b.bbox.min[1] = y0; b.bbox.max[1] = y1;
  return { ...b, volume: b.volume * (y1 - y0), colour: f.layerColor, layer: f.layer };
}

function turned(f, range = null, id = f.id, name = f.name || f.file || f.id, colour = null) {
  const src = meshOf(f.mesh), s = UNITS[f.units] ?? 1, zup = f.up !== 'y';   // then f.place (MW.1648)
  const P = src.positions;
  let pos = new Float32Array(P.length);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) {
    const x = P[i] * s, y = P[i + 1] * s, z = P[i + 2] * s;
    pos[i] = x; pos[i + 1] = zup ? z : y; pos[i + 2] = zup ? -y : z;   // as kernel.js meshImport
  }
  movePositions(pos, f.place);
  let I = Uint32Array.from(range ? src.indices.slice(range[0] * 3, range[1] * 3) : src.indices);
  if (range) {   // only the corners this solid uses (a writer that reads every position must not see the others)
    const at = new Int32Array(P.length / 3).fill(-1), used = [];
    I = I.map((v) => { if (at[v] < 0) { at[v] = used.length / 3; used.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); } return at[v]; });
    pos = Float32Array.from(used);
  }
  for (let t = 0; t < I.length; t++) for (let k = 0; k < 3; k++) { const v = pos[I[t] * 3 + k]; lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); }
  let vol = 0;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    vol += (pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) - pos[a + 1] * (pos[b] * pos[c + 2] - pos[b + 2] * pos[c]) + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c])) / 6;
  }
  return { id, name, colour, positions: pos, indices: I, volume: Math.abs(vol), bbox: { min: lo, max: hi }, feature: f.id, whole: !range };
}

/** `mesh` (or null) with the reference bodies' triangles added. */
export function addReferenceMeshes(mesh, list) {
  if (!list.length) return mesh;
  const np = (mesh ? mesh.positions.length : 0) + list.reduce((n, b) => n + b.positions.length, 0);
  const ni = (mesh ? mesh.indices.length : 0) + list.reduce((n, b) => n + b.indices.length, 0);
  const positions = new Float32Array(np), indices = new Uint32Array(ni);
  let po = 0, io = 0;
  const put = (P, I) => {
    const base = po / 3;
    positions.set(P, po);
    for (let k = 0; k < I.length; k++) indices[io + k] = I[k] + base;
    po += P.length; io += I.length;
  };
  if (mesh) put(mesh.positions, mesh.indices);
  for (const b of list) put(b.positions, b.indices);
  const nt = ni / 3;
  const triFace = new Int32Array(nt).fill(-1), triFeature = new Int32Array(nt).fill(-1);
  if (mesh?.triFace) triFace.set(mesh.triFace);
  if (mesh?.triFeature) triFeature.set(mesh.triFeature);
  const out = { ...(mesh || {}), positions, indices, triFace, triFeature, featIds: mesh?.featIds || [] };
  for (const k of ['edgeSegs', 'segEdge', 'cornerNormals', 'triStyle', 'styles']) delete out[k];
  return out;
}

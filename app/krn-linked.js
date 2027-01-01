/* SPDX-License-Identifier: Apache-2.0 */
/**
 * krn-linked.js — what a part links from other part files, beside an exact build (MW.1508; DOM-free). krn-build.js calls it with
 * Exact Solids on. Linked bodies (`import` with `lk`, part-links.js) and picked faces and curves (`lref`, part-refs.js) are reference
 * bodies: no step joins or cuts them. So the exact kernel does not hold them as solids. Each keeps the triangles and the surface
 * records its step carries, with the same face and edge names as on the mesh kernel, and the part's own steps are built exactly.
 *
 *   An entry: { id: the step, tb: { mesh, faces, edges, faceBody, bodies, stats? }, rows, placed? }
 *   linkedEntry(id, tb) → entry          rows: its faces and edges as rows() of krn-build.js gives a body's: references are looked up there
 *   usesLinked(f, entries) → boolean     does the step name a face, an edge, a point or a body of one of them?
 *   linkedBody(f, entries) → id | null   the linked body a step works on (its `body` or `bodies`)
 *   linkedSolids(entries) → [id]         the linked bodies that are solids: picked faces and curves enclose nothing, no file holds them
 *   linkedFacets(entries) → [{ positions, indices }]      the triangles of those solids
 *   withLinked(tb, entries) → tb         the finished part's tables with theirs laid after them. Volume, area and center stay the
 *                                        part's own, as on the mesh kernel. Nothing given is changed.
 *   noTables(tol) → the tables of a part with no body of its own
 */
import { dependsOn } from './part.js';
import { walkRefs } from './lineage.js';

export function linkedEntry(id, tb) {
  const faces = tb.faces.map((x, index) => ({ row: x, name: x.name, aka: x.aka || [], index, ...(x.line ? { line: x.line } : {}) }));
  const named = new Map(faces.map((x) => [x.name, x]));
  const edges = tb.edges.map((x, index) => ({ row: x, faces: x.faces, key: x.key, at: x.at, index, of: x.faces.map((n) => named.get(n) || { name: n, aka: [] }), ...(x.lines ? { lines: x.lines } : {}) }));
  return { id, tb, rows: { faces, edges } };
}

const stepOf = (name) => /^f\d+/.exec(String(name))?.[0];
export function usesLinked(f, entries) {
  const ids = new Set(entries.map((x) => x.id));
  let hit = dependsOn(f).some((id) => ids.has(id)) || !!linkedBody(f, entries);
  walkRefs(f, (ref, path, kind) => { if ((kind === 'face' ? [ref.name] : ref.faces).some((n) => ids.has(stepOf(n)))) hit = true; });
  return hit;
}
export function linkedBody(f, entries) {
  const ids = new Set(entries.flatMap((x) => x.tb.bodies.map((b) => b.id)));
  return [f.body, ...(Array.isArray(f.bodies) ? f.bodies : [])].find((id) => ids.has(id)) ?? null;
}

const isSolid = (x) => !!x.tb.stats;
export const linkedSolids = (entries) => entries.filter(isSolid).flatMap((x) => x.tb.bodies.map((b) => b.id));
export const linkedFacets = (entries) => entries.filter(isSolid).map((x) => x.tb.mesh);

const cat = (list, Type) => { const out = new Type(list.reduce((n, x) => n + x.length, 0)); let k = 0; for (const x of list) { out.set(x, k); k += x.length; } return out; };
export function withLinked(tb, entries) {
  if (!entries.length) return tb;
  const list = [tb, ...entries.map((x) => x.tb)], featIds = [], faces = [], edges = [], faceBody = [], bodies = [];
  const P = [], I = [], TF = [], TE = [], segs = [], segEdge = [];
  let nv = 0;
  // the view draws the named edges only when every triangle has its face: one list without them, and it finds the edges itself
  const drawn = list.every((x) => x.mesh.edgeSegs && x.mesh.segEdge);
  for (const { mesh: m, ...x } of list) {
    const v0 = nv, f0 = faces.length, e0 = edges.length, at = m.featIds.map((id) => { const k = featIds.indexOf(id); return k < 0 ? featIds.push(id) - 1 : k; });
    P.push(m.positions); I.push(Uint32Array.from(m.indices, (v) => v + v0));
    TF.push(Int32Array.from(m.triFace, (k) => (k < 0 ? -1 : k + f0))); TE.push(Int32Array.from(m.triFeature, (k) => (k < 0 ? -1 : at[k])));
    if (drawn) { segs.push(m.edgeSegs); segEdge.push(Int32Array.from(m.segEdge, (k) => k + e0)); }
    const own = x.faces === tb.faces ? {} : { facets: true };   // facets: areas and lengths of curves were read from triangles
    for (const r of x.faces) faces.push({ ...r, ...own });
    for (const r of x.edges) edges.push({ ...r, ...own });
    for (const b of x.bodies) bodies.push({ ...b });
    faceBody.push(...x.faceBody);
    nv += m.positions.length / 3;
  }
  const mesh = { positions: cat(P, Float32Array), indices: cat(I, Uint32Array), triFeature: cat(TE, Int32Array), featIds, triFace: cat(TF, Int32Array), ...(drawn ? { edgeSegs: cat(segs, Float32Array), segEdge: cat(segEdge, Int32Array) } : {}) };
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const put = (Q) => { for (let i = 0; i < Q.length; i++) { const k = i % 3; if (Q[i] < min[k]) min[k] = Q[i]; if (Q[i] > max[k]) max[k] = Q[i]; } };
  if (tb.stats.bbox) { put(tb.stats.bbox.min); put(tb.stats.bbox.max); }
  for (const x of entries) { put(x.tb.mesh.positions); if (x.tb.mesh.edgeSegs) put(x.tb.mesh.edgeSegs); }
  const stats = { ...tb.stats, tris: mesh.indices.length / 3, bodies: entries.reduce((n, x) => n + (x.tb.stats?.bodies || 0), tb.stats.bodies), faces: faces.length, edges: edges.length, ...(Number.isFinite(min[0]) ? { bbox: { min, max } } : {}) };
  return { ...tb, mesh, stats, faces, edges, faceBody, bodies };
}

export const noTables = (tol) => ({
  mesh: { positions: new Float32Array(0), indices: new Uint32Array(0), triFeature: new Int32Array(0), featIds: [], triFace: new Int32Array(0), edgeSegs: new Float32Array(0), segEdge: new Int32Array(0) },
  stats: { volume: 0, area: 0, centroid: null, genus: 0, tris: 0, bodies: 0, bbox: null, faces: 0, edges: 0, method: 'exact', measured: { method: 'exact', by: 'nurbs', verified: true }, tol },
  faces: [], edges: [], bodies: [], faceBody: [],
});

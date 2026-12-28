/* SPDX-License-Identifier: Apache-2.0 */
/*
 * import-topo.js — FX.1391: a STEP file's solids as plain exact topology (kernel/shapes.js's shape), kept on the imported body's
 * feature beside its triangles. The exact kernel builds the body from it (krn-build.js, the 'import' tool); the mesh kernel, and
 * an older PartCraft, read the triangles. Only planes, cylinders, cones, spheres and tori bounded by lines, circles and ellipses
 * write as topology: any solid that does not leaves the whole import as triangles.
 *
 * 0.17: the exact reading is kept only when it is CHECKED, twice over. (1) Our exact reader checks each solid it reads against a
 * measure of its own faces (nurbs/step.js verifySolid: closed, one shell or its voids, every face's area and the whole volume
 * against a mesh of the faces); a solid that fails has no exact topology. (2) Here the exact volumes are added up and held against
 * the volume of the triangles Open read from the same file with the other reader (step/read.js), and the two must stand in the
 * same place. On any disagreement the triangles are kept alone and `why` says so: an exact body that is wrong is worse than
 * triangles that are right. stepExact answers with the reason; stepTopos is the old call (the topology or null).
 */
import { readStep, readStepAsync } from './nurbs/step.js';
import * as SO from './nurbs/solid.js';
import * as AN from './nurbs/analytic.js';

/** The most a drawing file keeps of one import's topology, in characters of JSON. */
export const TOPO_MAX = 2000000;
/** The exact volume and the triangles' volume agree within this share (the triangles stand a chord inside every curved face:
 *  measured on our test files at up to 0.5 %), or the triangles are kept alone. */
export const VOLUME_REL = 0.02;

/**
 * Do the exact solids stand where the triangles stand? Two cheap, exact-side measures (0.17: the solids were meshed for this, most of
 * the time of a plate with hundreds of holes): the centre of volume of the exact solids against the triangles' own, and every exact
 * edge inside the triangles' box. `sols` = [{ br (topology), m (exact measure) }]; P, I = the triangles.
 */
function samePlace(sols, P, I) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i++) { const k = i % 3; if (P[i] < lo[k]) lo[k] = P[i]; if (P[i] > hi[k]) hi[k] = P[i]; }
  const tol = 0.01 * Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  const inside = (p) => p.every((x, k) => x >= lo[k] - tol && x <= hi[k] + tol);
  for (const { br } of sols) {
    for (const p of br.vertices) if (!inside(p)) return false;
    for (const e of br.edges) for (let j = 1; j < 8; j++) if (!inside(AN.cpoint(e.c, e.t[0] + (e.t[1] - e.t[0]) * j / 8))) return false;
  }
  if (!I) return true;
  // the triangles' centre of volume (each triangle with the origin is a tetrahedron)
  let v = 0; const c = [0, 0, 0];
  for (let t = 0; t + 2 < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, d = I[t + 2] * 3;
    const w = (P[a] * (P[b + 1] * P[d + 2] - P[b + 2] * P[d + 1]) - P[a + 1] * (P[b] * P[d + 2] - P[b + 2] * P[d]) + P[a + 2] * (P[b] * P[d + 1] - P[b + 1] * P[d])) / 6;
    v += w; for (let k = 0; k < 3; k++) c[k] += w * (P[a + k] + P[b + k] + P[d + k]) / 4;
  }
  let ve = 0; const ce = [0, 0, 0];
  for (const { m } of sols) { ve += m.volume; for (let k = 0; k < 3; k++) ce[k] += m.volume * m.centroid[k]; }
  if (!(Math.abs(v) > 0) || !(Math.abs(ve) > 0)) return false;
  return Math.hypot(c[0] / v - ce[0] / ve, c[1] / v - ce[1] / ve, c[2] / v - ce[2] / ve) <= tol;
}

/** The volume a closed triangle mesh encloses (divergence theorem). */
function meshVolume(P, I) {
  let v = 0;
  for (let t = 0; t + 2 < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    v += (P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c])) / 6;
  }
  return v;
}

/**
 * The file's text → { topos: [{ v, vertices, edges, faces }] | null, why, solids, exact: { volume }, triangles: { volume } | null, rel }
 * in mm, the file's own axes. `positions` (and `indices`) = the triangles read from the same file. why (when topos is null):
 *   'unread'    the exact reader could not read the file, or it holds no solid
 *   'left_out'  a solid of the file was not read whole (a face of a kind the exact reader does not read, or faces that do not close)
 *   'check'     a solid did not pass the exact reader's own check (vars.check = its reason)
 *   'freeform'  a solid has a free-form face or a spline edge: exact in the Surfaces workspace, not as a body of the exact kernel
 *   'place'     the exact solids and the triangles do not stand in the same place
 *   'volume'    the exact volume and the triangles' volume disagree (exact, triangles and rel say by how much)
 *   'size'      more topology than a drawing file keeps of one import
 */
export function stepExact(text, positions = null, indices = null, { onProgress = null } = {}) {
  let doc; const report = {};
  try { doc = readStep(text, report, onProgress ? { onProgress } : {}); } catch (e) { return { topos: null, why: 'unread', code: e && e.code }; }
  return judged(doc, report, positions, indices);
}
/** stepExact in slices, so the page draws between faces: onProgress(done, total, phase 'faces' | 'solids'), signal (an AbortSignal:
 *  a stopped reading answers why 'unread', code 'nurbs.err.stopped'). */
export async function stepExactAsync(text, positions = null, indices = null, { onProgress = null, signal = null } = {}) {
  let doc; const report = {};
  try { doc = await readStepAsync(text, report, { onProgress, signal }); } catch (e) { return { topos: null, why: 'unread', code: e && e.code }; }
  return judged(doc, report, positions, indices);
}
function judged(doc, report, positions, indices) {
  const no = (why, more = {}) => ({ topos: null, why, ...more });
  const sols = SO.solids(doc);
  if (!sols.length) return no((report.dropped || []).length ? 'left_out' : 'unread', { dropped: (report.dropped || []).length });
  if ((report.dropped || []).length || report.unplaced) return no('left_out', { dropped: (report.dropped || []).length, unplaced: report.unplaced || 0, solids: sols.length });
  const out = [], placed = [];
  let volume = 0;
  try {
    for (const b of sols) {
      const chk = report.checks && report.checks[b.id];
      if (!chk || !chk.ok) return no('check', { check: chk ? chk.why : 'none', solids: sols.length });
      const br = SO.topologyOf(doc, b.id);
      if (!br || SO.exactWhy(doc, b.id) || br.edges.some((e) => !['line', 'circle', 'ellipse'].includes(e.c.kind))) return no('freeform', { solids: sols.length });
      volume += chk.exact.volume;
      placed.push({ br, m: SO.measure(doc, b.id) });
      const its = SO.facesOf(doc, b.id);
      out.push({ v: 1, vertices: br.vertices.map((p) => p.slice()), edges: br.edges.map((e) => ({ c: e.c, t: e.t.slice(), v: e.v.slice() })), faces: br.faces.map((f, k) => ({ name: its[k].name || 'f' + (k + 1), s: br.surfaces[f.s], out: f.out, loops: f.loops.map((L) => L.slice()) })) });
    }
    if (positions && !samePlace(placed, positions, indices)) return no('place', { solids: sols.length });
  } catch (e) { return no('unread', { code: e && e.code }); }
  let tri = null, rel = null;
  if (positions && indices) {
    tri = meshVolume(positions, indices);
    rel = Math.abs(volume - tri) / Math.max(Math.abs(volume), 1e-300);
    if (!(rel <= VOLUME_REL)) return no('volume', { solids: sols.length, exact: { volume }, triangles: { volume: tri }, rel });
  }
  if (JSON.stringify(out).length > TOPO_MAX) return no('size', { solids: sols.length });
  return { topos: out, why: null, solids: sols.length, exact: { volume }, triangles: tri === null ? null : { volume: tri }, rel };
}

/** The file's text → [{ v, vertices, edges, faces }] in mm, the file's own axes; or null. `positions` (and `indices`) = the triangles
 *  read from the same file: the two readers must put the solids in the same place (and enclose the same volume), or the triangles
 *  are kept alone. */
export function stepTopos(text, positions = null, indices = null) {
  return stepExact(text, positions, indices).topos;
}

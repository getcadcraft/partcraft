/* SPDX-License-Identifier: Apache-2.0 */
/**
 * kernel.js — rebuilds a part's solid from its feature history with manifold-3d (DOM-free).
 * The manifold-3d module object is passed in (`regenerate(part, M)`), so Node tests build real
 * parts with the same code the page runs.
 *
 * Every feature makes "tools" ({ m: Manifold, op: 'add'|'cut' }) that are applied to the body in
 * order; patterns and mirrors copy earlier features' tools. Each tool gets its own manifold
 * original ID, so every triangle of the result knows which feature made it (`triFeature`).
 * A failing feature records its error and is skipped (the body stays as it was); features that
 * need it are "skipped" with the reason. Nothing throws out of regenerate().
 *
 * Planar faces a sketch can sit on are offered per feature as candidates with stable references
 * that follow the feature when its dimensions change:
 *   extrude  'start' / 'end' caps, 'side' + line id for each straight edge of the profile
 *   revolve  'side' + line id for each profile line square to the axis (the flat rings)
 *   import   'flat' + plane number for each flat face of a body made from a mesh (meshimport.js planarRegions, D7.49)
 * Normals point out of the finished body (a cut's floor faces back up).
 *
 *   regenerate(part, M, { upTo, progress }) → { results: Map(id → result), mesh, stats, frames, candidates, axes }
 *     upTo: build only the first n features (sketch editing shows the part as the sketch sees it)
 *     progress(fraction): called before each feature is built (0.10 PERF.39: mesh-kernel-worker.js reports it to the page)
 *   result = { status: 'ok'|'error'|'skipped'|'suppressed'|'rolled', message?, warning?, solve? }
 */
import { activeSkips, second, copyTotal, patStep } from './pattern-skip.js';   // 0.13 MW.5: copies of a pattern left out
import * as V from './vec.js';
import { profile, insideLoops, loosePoints, byId, pointXY, tessCircle } from './sketch.js';
import { followsPart, followSketch } from './sketch-follow.js';   // ORS4.20
import { solveSketch } from './solver.js';
import { builtCount, dependsOn, EXACT_ONLY, FEATURE_LABELS } from './part.js';
import { refName, findEdge, findFace } from './brep.js';
import { refFeature } from './refgeom.js';
import { regionsAt } from './brep-design.js';
import { startFrame, startMoves } from './start-offset.js';   // 0.13 MW.6: start an extrude, cut or revolve off its sketch plane
import { ISO_COARSE, threadCallout as holeCallout } from './design-features.js';
import { threadTool, threadDims, sizeFor, threadCallout, DEFAULT_CLEARANCE } from './threads.js';
import { t } from './i18n.js';
import { stencilOf } from './sketch-text.js';   // 0.13 MW.37
import * as MF from './meshfaces.js';
import { meshOf, UNITS } from './meshimport.js';
import { memberTools } from './weldment.js';
import { installSheetMesh } from './sheet-mesh.js';   // ORS4.3: sheet metal on the mesh kernel
import { installCornerReliefMesh } from './corner-relief-mesh.js';   // 0.13 MW.19: Corner relief
import { installHardwareMesh } from './hardware-mesh.js';   // 0.13 MW.30: printed hardware
import { installGearMesh } from './gear-mesh.js';   // 0.13 MW.18: gears
import { installKnurlMesh } from './knurl-mesh.js';   // 0.13 MW.18: knurl
import { installDomeMesh } from './dome-mesh.js';   // 0.13 MW.43: dome
import { installEmbossMesh } from './emboss-mesh.js';   // 0.13 ORS4.26: emboss
import { installBoxlidMesh } from './boxlid-mesh.js';   // 0.13 MW.21: box and lid
import { installCutterMesh } from './cutter-mesh.js';   // 0.13 MW.56: cutter from an outline
import { installCellgridMesh } from './cellgrid-mesh.js';   // 0.13 MW.27: cell grid
import { installShapeMesh } from './shape-mesh.js';   // 0.13 MW.17: ready shapes
import { installHelixMesh } from './helix-mesh.js';   // 0.13 MW.2: the Helix curve and the Coil feature
import { installDefeatureMesh } from './defeature-mesh.js';   // 0.13 MW.14: Defeature
import { addonFeatureTools } from './addon-features-kernel.js';   // 0.12 ORS4.18

class FeatureError extends Error {}
/** Exact-only features the mesh kernel builds anyway, approximately (0.4 K.4). */
export const MESH_BUILT = new Set(['fillet', 'chamfer', 'shell', 'draft']);
const fail = (m) => { throw new FeatureError(m); };

/** World frame of a plane reference, or throws FeatureError. */
function resolvePlane(ref, ctx) {
  if (ref.kind === 'base') return V.BASE_PLANES[ref.name];
  if (ref.kind === 'fixed') return V.frameFor(ref.n, ref.o);
  if (ref.kind === 'ref') { const g = ctx.refGeom?.get(ref.feature); if (!g || g.kind !== 'plane') fail(t('model.kernel.ref_plane_not_built')); return g.frame; }
  const res = ctx.results.get(ref.feature);
  const owner = ctx.part.features.find((f) => f.id === ref.feature);
  if (!res || res.status !== 'ok') fail(owner ? t('model.kernel.face_gone_not_built', { name: owner.name }) : t('model.kernel.face_gone_deleted'));
  if (ref.face === 'named') fail(t('kernel.mesh.named_face'));
  const c = (ctx.candidates.get(ref.feature) || []).find((k) => k.ref.face === ref.face && ((ref.face !== 'side' && ref.face !== 'flat') || k.ref.entity === ref.entity));
  if (!c) fail(t('model.kernel.face_gone_from', { name: owner.name }));
  return c.frame;
}

function resolveDir(ref, ctx) {
  if (ref.kind === 'world') return { o: [0, 0, 0], d: { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[ref.axis] };
  if (ref.kind === 'fixed') return { o: ref.o, d: V.norm(ref.d) };
  if (ref.kind === 'axis') {
    const a = ctx.axes.get(ref.feature);
    if (!a) fail(t('model.kernel.axis_revolve_not_built'));
    return a;
  }
  if (ref.kind === 'ref') {
    const g = ctx.refGeom.get(ref.feature);
    if (g && g.kind === 'axis') return { o: g.o, d: g.d };
    if (g && g.kind === 'plane') return { o: g.frame.o, d: g.frame.n };
    fail(t('model.kernel.ref_not_built'));
  }
  const frame = ctx.frames.get(ref.sketch);
  const sf = ctx.part.features.find((f) => f.id === ref.sketch);
  if (!frame || !sf) fail(t('model.kernel.sketch_line_not_built'));
  const l = byId(sf.sketch, ref.entity);
  if (!l || l.type !== 'line') fail(t('model.kernel.line_gone_from', { name: sf.name }));
  const a = V.toWorld(frame, ...pointXY(sf.sketch, l.p1)), b = V.toWorld(frame, ...pointXY(sf.sketch, l.p2));
  if (V.len(V.sub(b, a)) < 1e-12) fail(t('model.kernel.line_no_length'));
  return { o: a, d: V.norm(V.sub(b, a)) };
}

/** Extent of the body along a plane normal, relative to the plane: [min, max] or null. */
function bodyRange(ctx, frame) {
  if (!ctx.hasBody()) return null;
  const bb = ctx.bodyBox();
  let lo = Infinity, hi = -Infinity;
  for (const x of [bb.min[0], bb.max[0]]) for (const y of [bb.min[1], bb.max[1]]) for (const z of [bb.min[2], bb.max[2]]) {
    const d = V.dot(V.sub([x, y, z], frame.o), frame.n);
    lo = Math.min(lo, d); hi = Math.max(hi, d);
  }
  return [lo, hi];
}

function sketchOf(ctx, id) {
  const f = ctx.part.features.find((g) => g.id === id);
  const frame = ctx.frames.get(id);
  if (!f || f.type !== 'sketch' || !frame) fail(t('model.kernel.sketch_not_built'));
  return { f, sk: f.sketch, frame };
}

/**
 * MW.1: the world point a "vertex" end stops at (krn-build.js ctx.pointOf: the same references, the same messages). A vertex of the
 * body is found again as the end of the edge between its two named faces, the end nearest the stored point.
 */
function pointOf(ref, ctx) {
  if (ref.kind === 'fixed') return [...ref.p];
  if (ref.kind === 'ref') { const q = ctx.refGeom.get(ref.feature); if (!q || q.kind !== 'point') fail(t('model.kernel.point_feature_not_built')); return q.p; }
  if (ref.kind === 'sketch') {
    const fr = ctx.frames.get(ref.sketch), sf = ctx.part.features.find((x) => x.id === ref.sketch);
    if (!fr || !sf) fail(t('model.kernel.point_sketch_not_built'));
    const q = ref.entity === 'O' ? [0, 0] : pointXY(sf.sketch, ref.entity);
    return V.toWorld(fr, q[0], q[1]);
  }
  if (ref.kind === 'vertex') {
    const edges = ctx.hasBody() ? ctx.edgesNow() : null;
    if (!edges) fail(t('model.brep_design.edge_gone_no_body'));
    const [a, b] = ref.edge.faces;
    let best = null, bd = Infinity;
    for (const e of edges) {
      if (!((e.faces[0] === a && e.faces[1] === b) || (e.faces[0] === b && e.faces[1] === a))) continue;
      const d = ref.edge.at ? V.len(V.sub(e.at, ref.edge.at)) : 0;
      if (d < bd) { bd = d; best = e; }
    }
    if (!best) fail(t('model.brep_design.edge_gone', { a: ref.edge.faces[0], b: ref.edge.faces[1] }));
    return V.len(V.sub(best.a, ref.p)) <= V.len(V.sub(best.b, ref.p)) ? best.a : best.b;
  }
  fail(t('model.kernel.point_feature_not_built'));
}

function crossSection(ctx, loops) {
  const cs = ctx.T(new ctx.M.CrossSection(loops, 'EvenOdd'));
  if (cs.isEmpty() || cs.area() < 1e-12) fail(t('model.kernel.profile_no_area'));
  return cs;
}

function sideCandidates(sk, loops, frame, curves, op, extra) {
  const out = [];
  const eps = 1e-4 * Math.max(1, ...loops.flat().map((p) => Math.max(Math.abs(p[0]), Math.abs(p[1]))));
  for (const { id } of curves) {
    const l = byId(sk, id);
    if (!l || l.type !== 'line') continue;
    const a = pointXY(sk, l.p1), b = pointXY(sk, l.p2);
    const r = extra(a, b, eps);
    if (!r) continue;
    let n = r.n;
    if (op === 'cut') n = V.mul(n, -1);
    out.push({ ref: { face: 'side', entity: id }, frame: V.frameFor(n, r.p) });
  }
  return out;
}

/** Triangles of a body made from a mesh (D7.49) know their flat face from manifold's faceID: below the tool's plane count it is
 *  the plane, above it a triangle on no flat face. → Int32Array (surface index in its tool's list | −1 none | −2 not known), or
 *  null when no such tool is in the body. */
function faceHintsOf(gm, hints) {
  if (!hints || !hints.size) return null;
  const runs = gm.runIndex, ids = gm.runOriginalID, fid = gm.faceID;
  let out = null;
  for (let r = 0; r + 1 < runs.length; r++) {
    const K = hints.get(ids[r]);
    if (K === undefined || !fid || !fid.length) continue;
    if (!out) out = new Int32Array(gm.triVerts.length / 3).fill(-2);
    for (let ti = runs[r] / 3; ti < runs[r + 1] / 3; ti++) out[ti] = fid[ti] < K ? fid[ti] : -1;
  }
  return out;
}

/** The named faces and edges of the body as it is now (K.2b): its mesh, each triangle's tool, meshfaces.js. */
function bodyFaces(ctx) {
  const gm = ctx.body.getMesh();
  const np = gm.numProp, nv = gm.vertProperties.length / np;
  const positions = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) positions[i * 3 + k] = gm.vertProperties[i * np + k];
  const indices = new Uint32Array(gm.triVerts);
  const runs = gm.runIndex, ids = gm.runOriginalID;
  const lists = [], listOf = new Map(), triTool = new Int32Array(indices.length / 3).fill(-1);
  for (let r = 0; r + 1 < runs.length; r++) {
    const sf = ctx.toolSurfs.get(ids[r]);
    if (!sf) continue;
    const key = ctx.styleOf?.get(ids[r])?.oid ?? ids[r];   // the runs of one coloured import share one list: its faces are named as one body's
    let k = listOf.get(key);
    if (k === undefined) { k = lists.length; listOf.set(key, k); lists.push(sf); }
    for (let ti = runs[r] / 3; ti < runs[r + 1] / 3; ti++) triTool[ti] = k;
  }
  const mesh = { positions, indices };
  return { mesh, gm, ...MF.namedFaces(mesh, triTool, lists, { segments: ctx.part.resolution || 64, triHint: faceHintsOf(gm, ctx.faceHints) }) };
}

/**
 * Fillets and chamfers on the mesh kernel (0.4 K.4): straight edges between two flat faces only. Each edge's corner is cut
 * away along the edge (or filled, on a concave edge) by a prism whose section is the region between the corner and the
 * rounding arc (or the chamfer line). Where rounded edges meet they are mitred, not blended: approximate, and said so.
 * Names as brep.js: `<feature>.blend:<k>` (a cylinder) / `<feature>.bevel:<k>` (a plane), k = the edge's place in the list.
 */
function edgeTools(f, ctx, kind) {
  if (!ctx.body) fail(t(kind === 'fillet' ? 'model.brep.no_body_round' : 'model.brep.no_body_chamfer'));
  const size = kind === 'fillet' ? f.r : f.d;
  if (!(size > 0)) fail(t(kind === 'fillet' ? 'model.brep.radius_positive' : 'model.brep.distance_positive'));
  if (!f.edges.length) fail(t('model.brep.pick_edges'));
  if (kind === 'fillet' && typeof f.r2 === 'number') fail(t('kernel.mesh.fillet_variable'));
  if (kind === 'chamfer' && f.mode === 'two' && !(f.d2 > 0)) fail(t('model.brep.d2_positive'));
  if (kind === 'chamfer' && f.mode === 'angle' && !(f.angle > 0 && f.angle < 90)) fail(t('model.brep.chamfer_angle'));
  const B = bodyFaces(ctx);
  const P = B.mesh.positions, I = B.mesh.indices;
  const pt = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  const seg = Math.max(8, ctx.part.resolution || 64);
  const cut = [], fill = [];
  const done = new Set(), ends = [];
  f.edges.forEach((ref, k) => {
    const ei = findEdge(B.edges, ref);
    if (ei < 0) fail(t(kind === 'fillet' ? 'model.brep.round_edge_gone' : 'model.brep.chamfer_edge_gone', { a: ref.faces[0], b: ref.faces[1] }));
    if (done.has(ei)) return;
    done.add(ei);
    const e = B.edges[ei];
    const fA = B.faces.find((x) => x.name === e.faces[0]), fB = B.faces.find((x) => x.name === e.faces[1]);
    if (e.type !== 'line' || fA?.type !== 'plane' || fB?.type !== 'plane') fail(t('kernel.mesh.fillet_straight', { what: FEATURE_LABELS[kind] }));
    const a = e.a, d = V.norm(V.sub(e.b, e.a)), L = V.len(V.sub(e.b, e.a)), O = a;
    ends.push(e.a, e.b);
    // a direction in each face, square to the edge, pointing into that face (from a triangle of the face along the edge)
    const into = (face, n) => {
      let u = V.norm(V.cross(d, n));
      const fi = B.faces.indexOf(face), tol = 1e-5 * Math.max(1, L);
      for (let ti = 0; ti < I.length / 3; ti++) {
        if (B.triFace[ti] !== fi) continue;
        const vs = [0, 1, 2].map((q) => pt(I[ti * 3 + q]));
        const off = vs.map((v) => { const w = V.sub(v, a); return V.len(V.sub(w, V.mul(d, V.dot(w, d)))); });
        if (off.filter((x) => x <= tol).length !== 2) continue;
        const far = vs[off.findIndex((x) => x > tol)];
        if (V.dot(V.sub(far, a), u) < 0) u = V.mul(u, -1);
        return u;
      }
      fail(t('kernel.mesh.fillet_straight', { what: FEATURE_LABELS[kind] }));
    };
    const nA = fA.n, nB = fB.n, uA = into(fA, nA), uB = into(fB, nB);
    const convex = V.dot(uA, nB) < 0;
    const s = convex ? -1 : 1;   // the arc's centre: inside the material on a convex edge, outside on a concave one
    let tA, tB, arc = [];
    if (kind === 'fillet') {
      // the centre is size from both faces: tangent points sA, sB from the corner along each face
      const k1 = 1 - V.dot(nA, nB), sA = (s * size * k1) / V.dot(uA, nB), sB = (s * size * k1) / V.dot(uB, nA);
      if (!(sA > 0 && sB > 0) || sA > L * 1e3) fail(t('model.brep.round_no_fit', { size: size }));
      tA = V.add(O, V.mul(uA, sA)); tB = V.add(O, V.mul(uB, sB));
      const c = V.add(V.add(O, V.mul(uA, sA)), V.mul(nA, s * size));
      // the arc from tA to tB the short way, on the side facing the corner
      const v0 = V.sub(tA, c), v1 = V.sub(tB, c), ax = V.norm(V.cross(v0, v1));
      const ang = Math.acos(Math.max(-1, Math.min(1, V.dot(v0, v1) / (size * size))));
      const n = Math.max(2, Math.ceil(ang / (2 * Math.PI) * seg));
      for (let i = 1; i < n; i++) arc.push(V.add(c, V.applyMat(V.rotationAbout([0, 0, 0], ax, (ang * i / n) * 180 / Math.PI), v0)));
      ctx.edgeSurfs.push(MF.cylinder(`${f.id}.blend:${k}`, c, d, size));   // i18n-ignore: a face name (identifier)
    } else {
      // the chamfer distance goes on the edge's first face (names sorted), or the other one when flipped
      const [fa, ua, fb, ub] = (f.flip ? [fB, uB, fA, uA] : [fA, uA, fB, uB]);
      const theta = Math.acos(Math.max(-1, Math.min(1, V.dot(ua, ub))));
      let da = size, db = size;
      if (f.mode === 'two') db = f.d2;
      else if (f.mode === 'angle') { const al = f.angle * Math.PI / 180; db = size * Math.sin(al) / Math.sin(Math.PI - al - theta); }
      if (!(db > 0)) fail(t('model.brep.chamfer_no_fit', { size }));
      const pa = V.add(O, V.mul(ua, da)), pb = V.add(O, V.mul(ub, db));
      [tA, tB] = fa === fA ? [pa, pb] : [pb, pa];
      ctx.edgeSurfs.push(MF.plane(`${f.id}.bevel:${k}`, V.cross(V.sub(tB, tA), d), tA));   // i18n-ignore: a face name (identifier)
      void fb;
    }
    // the section, pushed a little past the two faces so the boolean never meets them face to face
    const eps = 0.01 * size, out = V.mul(V.add(nA, nB), -s * eps);
    const poly = [V.add(O, out), V.sub(tA, V.mul(nA, s * eps)), tA, ...arc, tB, V.sub(tB, V.mul(nB, s * eps))];
    const X = V.norm(V.sub(tA, O)), Y = V.cross(d, X);
    let loop = poly.map((p) => [V.dot(V.sub(p, O), X), V.dot(V.sub(p, O), Y)]);
    let ar = 0; for (let i = 0; i < loop.length; i++) { const q = loop[i], r = loop[(i + 1) % loop.length]; ar += q[0] * r[1] - r[0] * q[1]; }
    if (ar < 0) loop = loop.reverse();
    const cs = ctx.T(new ctx.M.CrossSection([loop], 'Positive'));
    const prism = ctx.T(ctx.T(cs.extrude(L)).transform(V.basisMatrix(X, Y, d, O)));
    (convex ? cut : fill).push(prism);
  });
  const tools = [];
  if (cut.length) tools.push({ m: cut.length === 1 ? cut[0] : ctx.T(ctx.M.Manifold.union(cut)), op: 'cut' });
  if (fill.length) tools.push({ m: fill.length === 1 ? fill[0] : ctx.T(ctx.M.Manifold.union(fill)), op: 'add' });
  // two picked edges meeting at a corner are mitred there (an exact kernel would blend them): only then is it said
  const tolE = 1e-6 * Math.max(1, ...ends.map((p) => V.len(p)));
  const meet = ends.some((p, i) => ends.some((q, j) => j > i && (j >> 1) !== (i >> 1) && V.len(V.sub(p, q)) <= tolE));
  return meet ? { tools, warning: t('kernel.mesh.fillet_approx', { what: FEATURE_LABELS[kind] }) } : { tools };
}

/** Eroded / dilated bodies by feature, so a later edit does not redo them (each takes ~2 ms per triangle of the body). */
const offsetCache = new Map();
const OFFSET_CACHE_MAX = 8;

/**
 * Shell on the mesh kernel (0.4 K.5): inward, the body less its erosion by a ball of radius t (the true inward offset:
 * sharp where the body has outside corners, rounded at inside ones); outward, the body's dilation less the body. Each
 * opened flat face is cut through by sweeping the removed solid along that face's normal past it. The inner faces are named
 * `<face>~<feature>` as brep.js names them (planes and cylinders offset by t). Faces may only be flat to be opened.
 */
function shellTools(f, ctx) {
  if (!ctx.body) fail(t('model.brep.no_body_shell'));
  if (!(f.t > 0)) fail(t('model.brep.wall_positive'));
  if (!f.faces.length) fail(t('model.brep.shell_pick_faces'));
  const B = bodyFaces(ctx);
  const open = f.faces.map((ref) => {
    const i = findFace(B.faces, ref);
    if (i < 0) fail(t('model.brep.shell_face_gone', { face: ref.name }));
    if (B.faces[i].type !== 'plane') fail(t('kernel.mesh.shell_flat'));
    return B.faces[i];
  });
  const M = ctx.M, th = f.t;
  const key = f.id + '|' + th + '|' + !!f.outward + '|' + ctx.body.numTri() + '|' + ctx.body.volume().toPrecision(12);
  let off = offsetCache.get(key);
  if (!off) {
    const ball = M.Manifold.sphere(th, Math.max(8, Math.min(32, (ctx.part.resolution || 64) / 2)));
    off = f.outward ? ctx.body.minkowskiSum(ball) : ctx.body.minkowskiDifference(ball);
    ball.delete();
    offsetCache.set(key, off);
    if (offsetCache.size > OFFSET_CACHE_MAX) { const k0 = offsetCache.keys().next().value; try { offsetCache.get(k0).delete(); } catch { /* gone */ } offsetCache.delete(k0); }
  }
  if (off.isEmpty()) fail(t('model.brep.shell_thickness'));
  // what is taken away: the eroded inside (inward) or the body itself (outward), swept out through each opened face
  let hollow = f.outward ? ctx.body : off;
  for (const fc of open) {
    const n = fc.n, len = th * 1.5 + 1e-3;
    const bar = ctx.T(ctx.T(M.Manifold.cube([1e-7 * th, 1e-7 * th, len], true)).transform(V.basisMatrix(...(() => { const x = V.norm(V.cross(n, Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])); return [x, V.cross(n, x), n]; })(), V.mul(n, len / 2))));
    hollow = ctx.T(hollow.add(ctx.T(hollow.minkowskiSum(bar))));
  }
  // the offset faces: each named face of the body moved by t (in for inward, out for outward), named as brep.js names them;
  // a cylinder moves to r + t or r − t depending on whether it is a boss or a hole: both are offered, the facets pick one
  const s = f.outward ? 1 : -1, moved = [], kept = [];
  for (const fc of B.faces) {
    if (!fc.name) continue;
    const nm = `${fc.name}~${f.id}`;   // i18n-ignore: a face name (identifier)
    if (fc.type === 'plane') { moved.push(MF.plane(nm, fc.n, V.add(fc.o, V.mul(fc.n, s * th)))); kept.push(MF.plane(fc.name, fc.n, fc.o)); }
    else if (fc.type === 'cylinder') {
      moved.push(MF.cylinder(nm, fc.axis.o, fc.axis.d, fc.r + th), MF.cylinder(nm, fc.axis.o, fc.axis.d, Math.max(1e-9, fc.r - th)));
      kept.push(MF.cylinder(fc.name, fc.axis.o, fc.axis.d, fc.r));
    }
  }
  // outward: the dilated body, then the original (opened) taken out of it, its faces keeping their names; inward: the hollow cut
  if (f.outward) return { tools: [{ m: off, op: 'add', surfs: moved }, { m: hollow, op: 'cut', surfs: kept }] };
  return { tools: [{ m: hollow, op: 'cut', surfs: moved }] };
}

/**
 * Draft on the mesh kernel (0.4 K.5), flat faces only: each picked face turns about the line where it meets the neutral
 * plane until it leans `angle` from the pull direction (OpenCascade's convention: its normal becomes n·cos a + pull·sin a,
 * so a positive angle leans it inward along the pull). Within the face's own outline (a prism square to it), the wedge
 * between the old and the new plane is cut on one side of that line and added on the other. Named `<feature>.draft:<i>`.
 */
function draftTools(f, ctx) {
  if (!ctx.body) fail(t('model.brep_design.no_body_draft'));
  if (!f.faces.length) fail(t('model.brep_design.draft_pick_faces'));
  if (!(Math.abs(f.angle) > 0)) fail(t('model.brep_design.draft_angle_zero'));
  const neutral = resolvePlane(f.neutral, ctx);
  const pull = f.pull ? V.norm(resolveDir(f.pull, ctx).d) : neutral.n;
  const B = bodyFaces(ctx);
  const P = B.mesh.positions, I = B.mesh.indices;
  const bb = ctx.body.boundingBox(), size = Math.max(1, V.len(V.sub([...bb.max], [...bb.min])));
  const a = f.angle * Math.PI / 180, cuts = [], adds = [], surfs = [], seen = new Set();
  f.faces.forEach((ref, i) => {
    const fi = findFace(B.faces, ref);
    if (fi < 0) fail(t('model.brep_design.draft_face_gone', { face: ref.name }));
    if (seen.has(fi)) return;
    seen.add(fi);
    const fc = B.faces[fi];
    if (fc.type !== 'plane') fail(t('kernel.mesh.draft_flat'));
    const n = fc.n, c0 = V.dot(fc.o, n);
    // the new normal: the face's direction square to the pull, leaned by the angle towards the pull
    const np = V.sub(n, V.mul(pull, V.dot(n, pull)));
    if (V.len(np) < 1e-9) fail(t('model.brep_design.draft_neutral', { face: ref.name }));
    const n2 = V.norm(V.add(V.mul(V.norm(np), Math.cos(a)), V.mul(pull, Math.sin(a))));
    // the hinge: where the face's plane meets the neutral plane
    const m = neutral.n, d1 = c0, d2 = V.dot(neutral.o, m), nm = V.dot(n, m), den = 1 - nm * nm;
    if (Math.abs(den) < 1e-12) fail(t('model.brep_design.draft_neutral', { face: ref.name }));
    const q = V.add(V.mul(n, (d1 - d2 * nm) / den), V.mul(m, (d2 - d1 * nm) / den));
    const c1 = V.dot(q, n2);
    // the face's outline: the edges only one of its triangles uses, chained into loops in the face's plane
    const X = V.norm(Math.abs(n[0]) < 0.9 ? V.cross(n, [1, 0, 0]) : V.cross(n, [0, 1, 0])), Y = V.cross(n, X);
    const cnt = new Map(), dir = new Map();
    for (let ti = 0; ti < I.length / 3; ti++) {
      if (B.triFace[ti] !== fi) continue;
      for (let k = 0; k < 3; k++) {
        const u = I[ti * 3 + k], v = I[ti * 3 + (k + 1) % 3], key = u < v ? u + ',' + v : v + ',' + u;
        cnt.set(key, (cnt.get(key) || 0) + 1); dir.set(key, [u, v]);
      }
    }
    const next = new Map();
    for (const [key, c] of cnt) if (c === 1) { const [u, v] = dir.get(key); next.set(u, v); }
    const loops = [], used = new Set();
    for (const st of next.keys()) {
      if (used.has(st)) continue;
      const loop = [];
      for (let v = st, g = 0; v !== undefined && !used.has(v) && g < next.size + 1; v = next.get(v), g++) { used.add(v); const w = V.sub([P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], fc.o); loop.push([V.dot(w, X), V.dot(w, Y)]); }
      if (loop.length >= 3) loops.push(loop);
    }
    if (!loops.length) fail(t('model.brep_design.draft_failed'));
    const L = size * 2;
    const prism = ctx.T(ctx.T(ctx.T(new ctx.M.CrossSection(loops, 'EvenOdd')).extrude(2 * L)).transform(V.basisMatrix(X, Y, n, V.sub(fc.o, V.mul(n, L)))));
    // cut: inside the old plane, outside the new; add: outside the old, inside the new
    const cut = ctx.T(ctx.T(prism.trimByPlane(V.mul(n, -1), -c0)).trimByPlane(n2, c1));
    const add = ctx.T(ctx.T(prism.trimByPlane(n, c0)).trimByPlane(V.mul(n2, -1), -c1));
    if (!cut.isEmpty()) cuts.push(cut);
    if (!add.isEmpty()) adds.push(add);
    surfs.push(MF.plane(`${f.id}.draft:${i}`, n2, q));   // i18n-ignore: a face name (identifier)
  });
  const tools = [];
  if (cuts.length) tools.push({ m: cuts.length === 1 ? cuts[0] : ctx.T(ctx.M.Manifold.union(cuts)), op: 'cut', surfs });
  if (adds.length) tools.push({ m: adds.length === 1 ? adds[0] : ctx.T(ctx.M.Manifold.union(adds)), op: 'add', surfs });
  return { tools };
}

/**
 * Threads on picked round faces (0.5 WL.29). Each face: a cylinder of the body as it is now (named faces, K.2b); outside of
 * the material = a shaft (external thread), inside = a bore (internal). It runs from the face's open end (the end where the
 * part does not carry on along the axis; Flip: the other end) for `length` (null: the whole face). Modelled: a bore is cut
 * by the mating bolt's shape, a shaft by a tube less the bolt's shape (threads.js threadTool), carried one pitch past an open
 * end. Cosmetic: no geometry, only ctx.threads (dashed circles in the view, the callout on the drawing).
 */
function threadFeature(f, ctx) {
  if (!ctx.body) fail(t('thread.err.no_body'));
  if (!f.faces.length) fail(t('thread.err.pick'));
  const B = bodyFaces(ctx);
  const P = B.mesh.positions, I = B.mesh.indices, res = Math.max(48, ctx.part.resolution || 64);
  const tools = [], list = [], warnings = [];
  // is q inside the body? (a small cube about it keeps some of its volume)
  const inside = (q, s) => { const c = ctx.T(ctx.T(ctx.M.Manifold.cube([s, s, s], true)).translate(q)); return ctx.T(ctx.body.intersect(c)).volume() > 0.05 * s * s * s; };
  f.faces.forEach((ref, i) => {
    const fi = findFace(B.faces, ref);
    if (fi < 0) fail(t('thread.err.face_gone', { face: ref.name }));
    const fc = B.faces[fi];
    if (fc.type !== 'cylinder') fail(t('thread.err.round'));
    const o = fc.axis.o, d = V.norm(fc.axis.d), r = fc.r;
    // its extent along the axis, and which side the material is on (the triangles' normals point out of it)
    let t0 = Infinity, t1 = -Infinity, out = 0;
    for (let ti = 0; ti < I.length / 3; ti++) {
      if (B.triFace[ti] !== fi) continue;
      const q = [0, 1, 2].map((k) => [P[I[ti * 3 + k] * 3], P[I[ti * 3 + k] * 3 + 1], P[I[ti * 3 + k] * 3 + 2]]);
      for (const p of q) { const h = V.dot(V.sub(p, o), d); t0 = Math.min(t0, h); t1 = Math.max(t1, h); }
      const c = V.mul(V.add(V.add(q[0], q[1]), q[2]), 1 / 3), n = V.cross(V.sub(q[1], q[0]), V.sub(q[2], q[0]));
      const v = V.sub(c, o), rad = V.sub(v, V.mul(d, V.dot(v, d)));
      out += V.dot(n, rad) / Math.max(1e-30, V.len(rad));
    }
    if (!(t1 > t0)) fail(t('thread.err.round'));
    const external = out > 0;
    const size = f.size === 'auto' ? sizeFor(f.form, 2 * r, external) : f.size;
    if (!size) fail(t('thread.err.no_size', { d: fmtMm(2 * r) }));
    const g = threadDims(f.form, size);
    if (f.size !== 'auto') {
      // a size that does not fit the face: said, built anyway (the thread is cut to the face)
      const want = external ? g.d : g.d1;
      if (Math.abs(2 * r - want) > 0.12 * want) warnings.push(t(external ? 'thread.warn.shaft' : 'thread.warn.bore', { d: fmtMm(2 * r), size, want: fmtMm(want) }));
    }
    // open ends: the part does not carry on along the axis just past them
    const dl = Math.min(0.5 * g.p, 0.25 * r), s = Math.min(dl, 0.25 * r);
    const open0 = !inside(V.add(o, V.mul(d, t0 - dl)), s), open1 = !inside(V.add(o, V.mul(d, t1 + dl)), s);
    let fromHi = open1 && !open0;
    if (f.flip) fromHi = !fromHi;
    const full = t1 - t0;
    let len = f.length === null || f.length === undefined ? full : f.length;
    if (len > full + 1e-6) { warnings.push(t('thread.warn.long', { length: fmtMm(len), full: fmtMm(full) })); len = full; }
    const dz = fromHi ? V.mul(d, -1) : d, origin = V.add(o, V.mul(d, fromHi ? t1 : t0));
    const startOpen = fromHi ? open1 : open0, endOpen = fromHi ? open0 : open1;
    const ext0 = startOpen ? g.p : 0, ext1 = endOpen && len >= full - 1e-6 ? g.p : 0;
    const c = f.modelled ? f.clearance ?? DEFAULT_CLEARANCE : 0;
    const through = !external && open0 && open1 && len >= full - 1e-6;
    list.push({ o: origin, d: dz, r: external ? g.d1 / 2 : g.d / 2, r0: Math.min(g.d1 / 2, r), r1: Math.max(g.d / 2, external ? r : 0), depth: len, callout: threadCallout(f.form, size, { external, length: len, through, modelled: f.modelled }) });
    if (!f.modelled) return;
    // a shaft's groove: a tube just outside the shaft's facets (a wider one leaves a ring on the shoulder it ends at)
    const local = threadTool(ctx.M, ctx.T, { form: f.form, size, external, len, clearance: c, hand: f.hand, segments: res, outer: (Math.max(r, g.d / 2) + 1e-4 * r) / Math.cos(Math.PI / res), ext0, ext1, face: { r, segments: ctx.part.resolution || 64 } });
    const X = V.norm(Math.abs(dz[0]) < 0.9 ? V.cross(dz, [1, 0, 0]) : V.cross(dz, [0, 1, 0])), Y = V.cross(dz, X);
    const m = ctx.T(local.transform(V.basisMatrix(X, Y, dz, origin)));
    const shift = external ? -c : c, nm = (k) => `${f.id}.${k}:${i}`;   // i18n-ignore: face names (identifiers)
    const surfs = [MF.thread(nm('thread'), origin, dz, g.d1 / 2 + shift, g.d / 2 + shift, -ext0, len + ext1)];
    if (!ext1) surfs.push(MF.within(MF.plane(nm('tend'), dz, V.add(origin, V.mul(dz, len))), origin, dz, Math.max(r, g.d / 2) * 1.01 + 1e-3));
    tools.push({ m, op: 'cut', surfs });
  });
  // the callouts, one per size (a drawing note each)
  const callouts = [];
  for (const th of list) { const k = callouts.find((x) => x.callout === th.callout); if (k) k.count++; else callouts.push({ callout: th.callout, count: 1 }); }
  ctx.threads.set(f.id, { callout: callouts[0].callout, callouts, modelled: !!f.modelled, list });
  return { tools, ...(warnings.length ? { warning: warnings.join(' ') } : {}) };
}
const fmtMm = (v) => String(+Number(v).toFixed(2));

const FEATURES = {
  draft(f, ctx) { return draftTools(f, ctx); },
  shell(f, ctx) { return shellTools(f, ctx); },
  fillet(f, ctx) { ctx.edgeSurfs = []; const out = edgeTools(f, ctx, 'fillet'); for (const tl of out.tools) tl.surfs = ctx.edgeSurfs; return out; },
  chamfer(f, ctx) { ctx.edgeSurfs = []; const out = edgeTools(f, ctx, 'chamfer'); for (const tl of out.tools) tl.surfs = ctx.edgeSurfs; return out; },

  sketch(f, ctx) {
    const frame = resolvePlane(f.plane, ctx);
    ctx.frames.set(f.id, frame);
    // ORS4.20: projected edges follow the part: found again in the body the features before this sketch made
    let lost = 0;
    if (followsPart(f.sketch) && ctx.edgesNow) {
      const edges = ctx.edgesNow();
      if (edges) {
        const was = JSON.stringify(f.sketch), moved = followSketch(f.sketch, frame, edges);
        lost = moved.lost.length;
        solveSketch(f.sketch);
        if (JSON.stringify(f.sketch) !== was) ctx.followed?.set(f.id, f.sketch);
      }
    }
    const s = solveSketch(f.sketch);
    const res = { solve: { status: s.status, dof: s.dof, conflicts: s.conflicts, redundant: s.redundant } };
    ctx.solveInfo = res.solve;
    if (s.conflicts.length) fail(t('model.kernel.over_defined.conflicts', { n: s.conflicts.length }));
    if (s.redundant.length) res.warning = t('model.kernel.over_defined.redundant', { n: s.redundant.length });
    if (lost) res.warning = t('model.sketch_follow.lost', { n: lost });
    // sketch lines become reference lines (axes, directions)
    return res;
  },

  extrude(f, ctx) {
    const { sk, frame: sketchFrame } = sketchOf(ctx, f.sketch);
    // MW.6: the start plane (the sketch plane, an offset from it, or a face); everything below is measured from it
    const frame = startFrame(f, sketchFrame, { fail, resolvePlane, ctx, run: (f.op === 'cut' ? -1 : 1) * (f.reverse ? -1 : 1) });
    const pr = profile(sk, ctx.part.resolution);
    if (pr.error) fail(pr.error);
    if (!pr.loops.length) fail(t('model.kernel.no_profile_extrude'));
    if (f.taper) fail(t('kernel.mesh.taper'));
    const upTo = ['upto', 'next', 'vertex', 'offset'].includes(f.end);
    if (upTo && f.two) fail(t('kernel.mesh.extrude_to_two'));
    let loops = pr.loops;
    if (f.regions?.length) loops = regionsAt(pr.loops.map((poly) => ({ poly })), f.regions, fail).flatMap((g) => [g.outer, ...g.holes]).map((i) => pr.loops[i]);
    const cs = crossSection(ctx, loops);
    const sign = (f.op === 'cut' ? -1 : 1) * (f.reverse ? -1 : 1);
    let h = f.depth, z0, clip = null, zs, ze;
    const sideNormal = (a, b, eps) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
      let nn = [dy / l, -dx / l];
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if (insideLoops(pr.loops, [m[0] + nn[0] * eps, m[1] + nn[1] * eps])) nn = [-nn[0], -nn[1]];
      return { n: V.add(V.mul(frame.x, nn[0]), V.mul(frame.y, nn[1])), p: V.toWorld(frame, ...a) };
    };
    if (upTo) {
      // MW.1: up to a face, an offset from it, a vertex, the next face (krn-build.js / brep-design.js extrudeExt: the same rules and messages).
      // A target plane parallel to the sketch is a blind depth; a slanted one cuts a long prism back to its half space.
      const u = V.mul(frame.n, sign);
      const polyPts = loops.flat().map((p) => V.toWorld(frame, p[0], p[1]));
      let b = 0;
      const toPlane = (o, n, which) => {
        const un = V.dot(u, n);
        if (Math.abs(un) < 1e-9) fail(t(which === 'next' ? 'model.brep_design.next_parallel' : 'model.brep_design.upto_parallel'));
        const ts = polyPts.map((x) => V.dot(V.sub(o, x), n) / un), lo = Math.min(...ts), hi = Math.max(...ts);
        const sc = Math.max(1, ...polyPts.map((x) => V.len(V.sub(x, frame.o))));
        if (lo <= 1e-9 * sc) fail(t(which === 'next' ? 'model.brep_design.next_behind' : 'model.brep_design.upto_behind'));
        if (hi - lo <= 1e-9 * sc) { b = lo; return; }   // parallel to the sketch: an exact depth
        b = hi * 1.02 + 1;
        clip = { o, n: V.mul(V.norm(n), un > 0 ? 1 : -1) };   // pointing away from the sketch
      };
      if (f.end === 'upto' || f.end === 'offset') {
        if (!f.upto) fail(t('model.brep_design.upto_pick'));
        const tp = resolvePlane(f.upto, ctx);
        let o = tp.o;
        if (f.end === 'offset') { const side = Math.sign(V.dot(u, tp.n)) || 1; o = V.sub(tp.o, V.mul(tp.n, side * f.offset)); }
        toPlane(o, tp.n, 'upto');
      } else if (f.end === 'vertex') {
        if (!f.vertex) fail(t('model.brep_design.vertex_pick'));
        b = V.dot(V.sub(pointOf(f.vertex, ctx), frame.o), u);
        if (b <= 1e-9) fail(t('model.brep_design.vertex_behind'));
      } else {
        const r = bodyRange(ctx, frame);
        if (!r) fail(t('model.brep_design.next_no_body'));
        const far = (sign > 0 ? r[1] : -r[0]) + 1 + 0.01 * (r[1] - r[0]);
        if (far <= 1e-9) fail(t('model.brep_design.next_nothing_side'));
        // the nearest flat face of the body that a long prism meets: the body triangles inside the prism, the one that starts nearest the sketch
        const probe = ctx.T(ctx.T(ctx.T(ctx.T(cs.extrude(far)).translate([0, 0, sign > 0 ? 0 : -far])).transform(V.frameMatrix(frame))).asOriginal());
        const probeId = probe.originalID();
        const names = ctx.namesNow();
        if (!names) fail(t('model.brep_design.next_no_body'));
        const hit = ctx.T(ctx.body.intersect(probe)), gm = hit.getMesh(), np = gm.numProp;
        const sc = Math.max(1, far, ...polyPts.map((x) => V.len(V.sub(x, frame.o))));
        const pt = (v) => [gm.vertProperties[v * np], gm.vertProperties[v * np + 1], gm.vertProperties[v * np + 2]];
        let best = null;
        for (let r2 = 0; r2 + 1 < gm.runIndex.length; r2++) {
          if (gm.runOriginalID[r2] === probeId) continue;   // the prism's own walls and caps
          for (let ti = gm.runIndex[r2] / 3; ti < gm.runIndex[r2 + 1] / 3; ti++) {
            const P3 = [pt(gm.triVerts[ti * 3]), pt(gm.triVerts[ti * 3 + 1]), pt(gm.triVerts[ti * 3 + 2])];
            const d = P3.map((x) => V.dot(V.sub(x, frame.o), u)), lo = Math.min(...d), mid = (d[0] + d[1] + d[2]) / 3;
            if (Math.max(...d) <= 1e-6 * sc) continue;   // on the sketch plane or behind it: the face the sketch sits on, not one it runs up to
            if (!best || lo < best.lo - 1e-5 * sc || (Math.abs(lo - best.lo) <= 1e-5 * sc && mid < best.mid)) best = { lo, mid, P3 };
          }
        }
        if (!best) fail(t('model.brep_design.next_no_face'));
        // which named face of the body is it, and is it flat
        const tn = V.norm(V.cross(V.sub(best.P3[1], best.P3[0]), V.sub(best.P3[2], best.P3[0])));
        const tol = 1e-5 * sc;
        const face = names.faces.find((fc) => fc.type === 'plane' && Math.abs(V.dot(tn, fc.n)) > 1 - 1e-6 && best.P3.every((x) => Math.abs(V.dot(V.sub(x, fc.o), fc.n)) <= tol));
        if (!face) fail(t('model.brep_design.next_curved'));
        toPlane(face.o, face.n, 'next');
      }
      if (!(b > 0)) fail(t('model.brep.depth_positive'));
      h = b; z0 = sign > 0 ? 0 : -b; zs = 0; ze = sign * b;
      if (clip) { zs = 0; ze = null; }
    } else {
      if (f.two && f.end === 'blind') { h = f.depth + f.depth2; z0 = sign > 0 ? -f.depth2 : -f.depth; }
      else if (f.end === 'blind') z0 = sign > 0 ? 0 : -h;
      else if (f.end === 'mid') z0 = -h / 2;
      else {
        if (f.op !== 'cut') fail(t('model.kernel.through_all_cuts'));
        const rg = bodyRange(ctx, frame);
        if (!rg) fail(t('model.kernel.nothing_to_cut'));
        const margin = 1 + 0.01 * (rg[1] - rg[0]);
        if (sign > 0) { if (rg[1] <= 1e-9) fail(t('model.kernel.nothing_to_cut_side')); z0 = 0; h = rg[1] + margin; }
        else { if (rg[0] >= -1e-9) fail(t('model.kernel.nothing_to_cut_side')); h = -rg[0] + margin; z0 = -h; }
      }
      zs = z0; ze = z0 + h;
    }
    if (!(h > 0)) fail(t('model.kernel.depth_zero'));
    let tool = ctx.T(ctx.T(ctx.T(cs.extrude(h)).translate([0, 0, z0])).transform(V.frameMatrix(frame)));
    // 0.13 MW.37: a stencil text with a bar height: the bridged outlines went through the whole depth above; the bars themselves
    // (strip ∩ letter) are cut from the sketch side down to depth − height, so each bar stays `height` tall at the far side
    if (f.op === 'cut' && !upTo && !f.two && !f.regions?.length) {
      let plate = h;
      if (f.end !== 'blind') { const rg = bodyRange(ctx, frame); if (rg) plate = sign > 0 ? rg[1] : -rg[0]; }
      for (const rec of sk.texts || []) {
        const sr = rec.stencil?.height && stencilOf(rec);
        if (!sr || !sr.bars.length || !(plate - rec.stencil.height > 1e-9)) continue;
        const a = (rec.angle || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
        const barLoops = sr.bars.map((fl) => { const o = []; for (let i = 0; i + 1 < fl.length; i += 2) o.push([rec.x + fl[i] * ca - fl[i + 1] * sa, rec.y + fl[i] * sa + fl[i + 1] * ca]); return o; });
        const d = plate - rec.stencil.height, bz0 = sign > 0 ? 0 : -d;
        const part = ctx.T(ctx.T(ctx.T(crossSection(ctx, barLoops).extrude(d)).translate([0, 0, bz0])).transform(V.frameMatrix(frame)));
        tool = ctx.T(tool.add(part));
      }
    }
    // a slanted end: the long prism keeps the half space on the sketch's side of the plane
    if (clip) tool = ctx.T(tool.trimByPlane(V.mul(clip.n, -1), -V.dot(clip.n, clip.o)));
    // faces a sketch can sit on
    const cand = [];
    const at = (z) => V.add(frame.o, V.mul(frame.n, z));
    const flip = f.op === 'cut' ? -1 : 1;
    if (upTo) {
      // start = the cap at the sketch, end = the face it stops at (the exact kernel's names)
      const u = V.mul(frame.n, sign);
      cand.push({ ref: { face: 'start' }, frame: V.frameFor(V.mul(u, -flip), frame.o) });
      cand.push({ ref: { face: 'end' }, frame: clip ? V.frameFor(V.mul(clip.n, flip), clip.o) : V.frameFor(V.mul(u, flip), at(ze)) });
    } else {
      cand.push({ ref: { face: 'start' }, frame: V.frameFor(V.mul(frame.n, -flip), at(zs)) });
      cand.push({ ref: { face: 'end' }, frame: V.frameFor(V.mul(frame.n, flip), at(ze)) });
    }
    cand.push(...sideCandidates(sk, pr.loops, frame, pr.curves, f.op, sideNormal));
    ctx.candidates.set(f.id, cand);
    // its surfaces, named as brep.js names them (K.2b): the caps and one per profile curve
    const surfs = [MF.plane(`${f.id}.start`, frame.n, at(zs)), clip ? MF.plane(`${f.id}.end`, clip.n, clip.o) : MF.plane(`${f.id}.end`, frame.n, at(ze))];   // i18n-ignore: face names (identifiers)
    for (const { id } of pr.curves) {
      const e = byId(sk, id);
      if (!e) continue;
      const nm = `${f.id}.side:${id}`;   // i18n-ignore: a face name (identifier)
      if (e.type === 'line') {
        const a = V.toWorld(frame, ...pointXY(sk, e.p1)), b = V.toWorld(frame, ...pointXY(sk, e.p2));
        surfs.push(MF.span(MF.plane(nm, V.cross(V.sub(b, a), frame.n), a), a, b));
      } else if (e.type === 'circle' || e.type === 'arc') {
        const c = V.toWorld(frame, ...pointXY(sk, e.c));
        const r = e.type === 'circle' ? e.r : V.len(V.sub(V.toWorld(frame, ...pointXY(sk, e.s)), c));
        surfs.push(MF.cylinder(nm, c, frame.n, r));
      } else surfs.push(MF.other(nm));
    }
    return { tools: [{ m: tool, op: f.op, surfs }] };
  },

  revolve(f, ctx) {
    const { sk, frame: sketchFrame } = sketchOf(ctx, f.sketch);
    const frame = startFrame(f, sketchFrame, { fail, resolvePlane, ctx });   // MW.6: the profile starts on the start plane, the axis line with it
    let axis, a2, b2;
    if (f.axis && typeof f.axis === 'object') {
      const ax = resolveDir(f.axis, ctx);
      if (Math.abs(V.dot(ax.d, frame.n)) > 1e-9 || Math.abs(V.dot(V.sub(ax.o, frame.o), frame.n)) > 1e-7 * Math.max(1, V.len(V.sub(ax.o, frame.o)))) fail(t(startMoves(f) ? 'model.start.axis_plane' : 'model.kernel.axis_in_plane'));
      a2 = V.toPlane(frame, ax.o); b2 = V.toPlane(frame, V.add(ax.o, ax.d)); axis = { id: null, construction: true };
    } else {
      axis = f.axis ? byId(sk, f.axis) : sk.entities.find((e) => e.type === 'line' && e.construction);
      if (!axis || axis.type !== 'line') fail(f.axis ? t('model.kernel.axis_gone') : t('model.kernel.draw_centerline'));
      a2 = pointXY(sk, axis.p1); b2 = pointXY(sk, axis.p2);
    }
    const ul = Math.hypot(b2[0] - a2[0], b2[1] - a2[1]);
    if (ul < 1e-12) fail(t('model.kernel.axis_no_length'));
    const u = [(b2[0] - a2[0]) / ul, (b2[1] - a2[1]) / ul];
    // the profile without the axis line itself when it is a solid line
    const skNoAxis = axis.construction ? sk : { ...sk, entities: sk.entities.map((e) => (e.id === axis.id ? { ...e, construction: true } : e)) };
    let pr = profile(skNoAxis, ctx.part.resolution);
    if (pr.error && !axis.construction) pr = profile(sk, ctx.part.resolution);
    if (pr.error) fail(pr.error);
    if (!pr.loops.length) fail(t('model.kernel.no_profile_revolve'));
    const scale = Math.max(1, ...pr.loops.flat().map((p) => Math.hypot(p[0] - a2[0], p[1] - a2[1])));
    let pos = 0, neg = 0;
    for (const p of pr.loops.flat()) {
      const s = -u[1] * (p[0] - a2[0]) + u[0] * (p[1] - a2[1]);
      if (s > 1e-7 * scale) pos++; else if (s < -1e-7 * scale) neg++;
    }
    if (pos && neg) fail(t('model.kernel.profile_crosses_axis'));
    const side = neg ? -1 : 1;
    const n2 = [-u[1] * side, u[0] * side];
    const loops = pr.loops.map((loop) => loop.map((p) => {
      const d = [p[0] - a2[0], p[1] - a2[1]];
      return [Math.max(0, d[0] * n2[0] + d[1] * n2[1]), d[0] * u[0] + d[1] * u[1]];
    }));
    const cs = crossSection(ctx, loops);
    const U3 = V.add(V.mul(frame.x, u[0]), V.mul(frame.y, u[1]));
    const N3 = V.add(V.mul(frame.x, n2[0]), V.mul(frame.y, n2[1]));
    const W3 = V.cross(U3, N3);
    const A = V.toWorld(frame, ...a2);
    const tool = ctx.T(ctx.T(cs.revolve(ctx.part.resolution, f.angle)).transform(V.basisMatrix(N3, W3, U3, A)));
    ctx.axes.set(f.id, { o: A, d: U3 });
    const cand = sideCandidates(sk, pr.loops, frame, pr.curves, f.op, (a, b, eps) => {
      const d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d);
      if (Math.abs(d[0] * u[0] + d[1] * u[1]) > 1e-9 * l) return null;
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const up = insideLoops(pr.loops, [m[0] + u[0] * eps, m[1] + u[1] * eps]);
      const t = (a[0] - a2[0]) * u[0] + (a[1] - a2[1]) * u[1];
      return { n: V.mul(U3, up ? -1 : 1), p: V.add(A, V.mul(U3, t)) };
    });
    ctx.candidates.set(f.id, cand);
    // its surfaces (K.2b): a profile line square to the axis sweeps a plane, one along it a cylinder, a slanted one a cone;
    // arcs sweep tori and spheres (named, not classified); a partial turn has start and end caps
    const surfs = [];
    const rz = (q) => { const d = [q[0] - a2[0], q[1] - a2[1]]; return [d[0] * n2[0] + d[1] * n2[1], d[0] * u[0] + d[1] * u[1]]; };
    for (const { id } of pr.curves) {
      const e = byId(sk, id);
      if (!e || (axis.id && e.id === axis.id)) continue;
      const nm = `${f.id}.side:${id}`;   // i18n-ignore: a face name (identifier)
      if (e.type === 'arc' || e.type === 'circle') {
        // an arc swept round the axis: a sphere when its centre is on the axis, else a torus
        const [rc, zc] = rz(pointXY(sk, e.c));
        const ra = e.type === 'circle' ? e.r : Math.hypot(...[0, 1].map((k) => pointXY(sk, e.s)[k] - pointXY(sk, e.c)[k]));
        const C3 = V.add(A, V.mul(U3, zc));
        surfs.push(Math.abs(rc) <= 1e-9 * scale ? MF.sphere(nm, C3, ra) : MF.torus(nm, C3, U3, rc, ra));
        continue;
      }
      if (e.type !== 'line') { surfs.push(MF.other(nm)); continue; }
      const [r1, z1] = rz(pointXY(sk, e.p1)), [r2, z2] = rz(pointXY(sk, e.p2));
      const eps = 1e-9 * scale;
      if (Math.abs(z2 - z1) <= eps) surfs.push(MF.plane(nm, U3, V.add(A, V.mul(U3, z1))));
      else if (Math.abs(r2 - r1) <= eps) { if (r1 > eps) surfs.push(MF.cylinder(nm, A, U3, r1)); }
      else {
        const slope = (r2 - r1) / (z2 - z1), za = z1 - r1 / slope;
        surfs.push(MF.cone(nm, V.add(A, V.mul(U3, za)), slope > 0 ? U3 : V.mul(U3, -1), Math.abs(slope)));
      }
    }
    if (Math.abs(f.angle - 360) > 1e-9) {
      surfs.push(MF.plane(`${f.id}.start`, W3, A));   // i18n-ignore: a face name (identifier)
      surfs.push(MF.plane(`${f.id}.end`, V.applyMat(V.rotationAbout([0, 0, 0], U3, f.angle), W3), A));   // i18n-ignore: a face name (identifier)
    }
    return { tools: [{ m: tool, op: f.op, surfs }] };
  },

  hole(f, ctx) {
    const { sk, frame } = sketchOf(ctx, f.sketch);
    const pts = loosePoints(sk).filter((p) => !p.construction);
    if (!pts.length) fail(t('model.kernel.hole_points'));
    if (!(f.d > 0)) fail(t('model.kernel.hole_diameter_zero'));
    const thread = f.kind === 'tapped' ? ISO_COARSE[f.size] : null;
    if (f.kind === 'tapped' && !thread) fail(t('model.kernel.thread_size'));
    const sign = f.reverse ? 1 : -1;   // into the material = against the face's outward normal
    let depth = f.depth;
    if (f.through) {
      const rg = bodyRange(ctx, frame);
      if (!rg) fail(t('model.kernel.nothing_to_drill'));
      const margin = 1 + 0.01 * (rg[1] - rg[0]);
      depth = sign < 0 ? -rg[0] + margin : rg[1] + margin;
      if (depth <= margin) fail(t('model.kernel.nothing_to_drill_side'));
    }
    if (!(depth > 0)) fail(t('model.kernel.hole_depth_zero'));
    if (f.kind === 'cbore') {
      if (!(f.cboreD > f.d)) fail(t('model.kernel.cbore_wider'));
      if (!(f.cboreDepth > 0) || (!f.through && f.cboreDepth >= depth)) fail(t('model.kernel.cbore_shallower'));
    }
    const res = ctx.part.resolution;
    const disk = (r, x, y) => ctx.T(new ctx.M.CrossSection([tessCircle([x, y], r, res)], 'Positive'));
    const parts = [];
    const hd = thread ? thread[2] : f.d;
    if (f.kind === 'csink' && !(f.csinkD > f.d)) fail(t('model.kernel.csink_wider'));
    for (const p of pts) {
      const z0 = sign < 0 ? -depth : 0;
      parts.push(ctx.T(ctx.T(disk(hd / 2, p.x, p.y).extrude(depth)).translate([0, 0, z0])));
      if (f.kind === 'csink') {
        const R = f.csinkD / 2, r = f.d / 2, hc = (R - r) / Math.tan(f.csinkAngle * Math.PI / 360);
        const cone = ctx.T(ctx.T(disk(R, 0, 0).extrude(hc, 0, 0, [r / R, r / R])));
        parts.push(ctx.T(ctx.T(sign < 0 ? ctx.T(cone.scale([1, 1, -1])) : cone).translate([p.x, p.y, 0])));
      }
      if (f.kind === 'cbore') {
        const cz = sign < 0 ? -f.cboreDepth : 0;
        parts.push(ctx.T(ctx.T(disk(f.cboreD / 2, p.x, p.y).extrude(f.cboreDepth)).translate([0, 0, cz])));
      }
    }
    // a tapped hole's thread (0.5 WL.29): modelled = the mating bolt's shape cut along the thread depth, else cosmetic
    const thLen = thread ? Math.min(depth, f.threadDepth || depth) : 0;
    if (thread && f.modelled) {
      const g = threadDims('iso', f.size);
      if (!g) fail(t('model.kernel.thread_size'));
      const cut = threadTool(ctx.M, ctx.T, { form: 'iso', size: f.size, external: false, len: thLen, clearance: f.clearance ?? DEFAULT_CLEARANCE, segments: Math.max(48, res), face: { r: hd / 2, segments: res } });
      // its +z axis into the material: turned half round x when the hole goes down (a turn, not a mirror: the hand stays)
      const down = sign < 0 ? ctx.T(cut.rotate([180, 0, 0])) : cut;
      for (const p of pts) parts.push(ctx.T(down.translate([p.x, p.y, 0])));
    }
    const local = parts.length === 1 ? parts[0] : ctx.T(ctx.M.Manifold.union(parts));
    const tool = ctx.T(local.transform(V.frameMatrix(frame)));
    ctx.holeAxes.set(f.id, pts.map((p) => ({ o: V.toWorld(frame, p.x, p.y), d: V.mul(frame.n, -sign) })));
    if (thread) {
      // d: into the material, as brep.js writes it
      ctx.threads.set(f.id, { callout: holeCallout(f), modelled: !!f.modelled,
        list: pts.map((p) => ({ o: V.toWorld(frame, p.x, p.y), d: V.mul(frame.n, sign), r: thread[0] / 2, depth: f.threadDepth || (f.through ? depth - 1 : depth),
          r0: Math.min(thread[2], thread[0] - 1.082532 * thread[1]) / 2, r1: thread[0] / 2 })) });   // r0–r1: the thread's zone (minor–major; assembly.js)
    }
    // its surfaces (K.2b), per point as brep.js names them: wall, floor, counterbore + its floor, countersink cone
    const din = V.mul(frame.n, sign), surfs = [];
    for (const p of pts) {
      const P0 = V.toWorld(frame, p.x, p.y), nm = (k) => `${f.id}.${k}:${p.id}`;   // i18n-ignore: face names (identifiers)
      const Rmax = Math.max(hd / 2, f.kind === 'cbore' ? f.cboreD / 2 : 0, f.kind === 'csink' ? f.csinkD / 2 : 0);
      const own = (sf) => MF.within(sf, P0, din, Rmax);   // this hole's surfaces only (neighbours' floors share the plane)
      surfs.push(own(MF.cylinder(nm('wall'), P0, din, hd / 2)));
      if (!f.through) surfs.push(own(MF.plane(nm('floor'), din, V.add(P0, V.mul(din, depth)))));
      if (f.kind === 'cbore') { surfs.push(own(MF.cylinder(nm('cbore'), P0, din, f.cboreD / 2))); surfs.push(own(MF.plane(nm('cfloor'), din, V.add(P0, V.mul(din, f.cboreDepth))))); }
      if (f.kind === 'csink') {
        const R = f.csinkD / 2, r = f.d / 2, hc = (R - r) / Math.tan(f.csinkAngle * Math.PI / 360);
        surfs.push(own(MF.cone(nm('csink'), V.add(P0, V.mul(din, R * hc / (R - r))), V.mul(din, -1), (R - r) / hc)));
      }
      if (thread && f.modelled) {
        const g = threadDims('iso', f.size), c = f.clearance ?? DEFAULT_CLEARANCE;
        surfs.push(MF.thread(nm('thread'), P0, din, g.d1 / 2 + c, g.d / 2 + c, 0, thLen));
        if (thLen < depth - 1e-9) surfs.push(own(MF.plane(nm('tend'), din, V.add(P0, V.mul(din, thLen)))));
      }
    }
    return { tools: [{ m: tool, op: 'cut', surfs }], count: pts.length };
  },

  thread(f, ctx) { return threadFeature(f, ctx); },

  import(f, ctx) { return meshImport(f, ctx); },

  // a Generated feature (0.8 CE.3) keeps the body its last run made, as a mesh body (meshimport.js); building it never runs a script
  generated(f, ctx) { if (!f.mesh) fail(t('gb.err.not_run')); return meshImport({ ...f, units: 'mm', file: '' }, ctx); },

  // a feature an add-on registered (0.12 ORS4.18): the plain solids its last build kept in the feature; no add-on code runs here
  addonfeature(f, ctx) { return addonFeatureTools(f, ctx, { fail, sketchOf }); },

  member(f, ctx) { return memberTools(f, ctx, { fail, frames: ctx.frames, sketchOf: (id) => ctx.part.features.find((x) => x.id === id && x.type === 'sketch') }); },

  lpattern(f, ctx) {
    if (f.bodies?.length) fail(t('kernel.mesh.pattern_bodies'));
    const seeds = seedTools(f, ctx);
    const { d } = resolveDir(f.dir, ctx);
    const dir = V.mul(d, f.reverse ? -1 : 1);
    const tools = [];
    const skip = activeSkips(f), d2 = second(f) ? resolveDir(f.dir2, ctx).d : null;   // 0.13 ORS4.28: a second direction
    for (let i = 1; i < copyTotal(f); i++) {
      if (skip.has(i)) continue;   // 0.13 MW.5
      const M4 = V.translation(patStep(f, dir, d2, i));
      for (const sd of seeds) tools.push({ m: ctx.T(sd.m.transform(M4)), op: sd.op, surfs: MF.moveSurfs(sd.surfs, M4, `@${f.id}#${i}`) });
    }
    return { tools };
  },

  cpattern(f, ctx) {
    if (f.bodies?.length) fail(t('kernel.mesh.pattern_bodies'));
    const seeds = seedTools(f, ctx);
    const { o, d } = resolveDir(f.axis, ctx);
    const full = Math.abs(f.angle - 360) < 1e-9;
    const step = (full ? 360 / f.count : f.count > 1 ? f.angle / (f.count - 1) : 0) * (f.reverse ? -1 : 1);
    const tools = [];
    const skip = activeSkips(f);
    for (let i = 1; i < f.count; i++) {
      if (skip.has(i)) continue;   // 0.13 MW.5
      const M4 = V.rotationAbout(o, d, step * i);
      for (const sd of seeds) tools.push({ m: ctx.T(sd.m.transform(M4)), op: sd.op, surfs: MF.moveSurfs(sd.surfs, M4, `@${f.id}#${i}`) });
    }
    return { tools };
  },

  ...Object.fromEntries(['plane', 'axis', 'point'].map((type) => [type, (f, ctx) => {
    // reference geometry from base planes, sketch points, other references and fixed values; faces and edges need OpenCascade
    const exact = () => fail(t('kernel.mesh.ref_face'));
    const g = refFeature(f, {
      plane: (r) => ({ ...resolvePlane(r, ctx), center: r.kind === 'ref' ? ctx.refGeom.get(r.feature)?.center : undefined }),
      dir: (r) => resolveDir(r, ctx),
      point: (r) => {
        if (r.kind === 'fixed') return [...r.p];
        if (r.kind === 'ref') { const q = ctx.refGeom.get(r.feature); if (!q || q.kind !== 'point') fail(t('model.kernel.point_feature_not_built')); return q.p; }
        if (r.kind === 'sketch') { const fr = ctx.frames.get(r.sketch), sf = ctx.part.features.find((x) => x.id === r.sketch); if (!fr || !sf) fail(t('model.kernel.point_sketch_not_built')); const q = r.entity === 'O' ? [0, 0] : pointXY(sf.sketch, r.entity); if (!q) fail(t('model.kernel.point_gone_from', { name: sf.name })); return V.toWorld(fr, q[0], q[1]); }
        return exact();
      },
      face: exact, edge: exact, fail,
    });
    ctx.refGeom.set(f.id, g);
    if (g.kind === 'axis') ctx.axes.set(f.id, { o: g.o, d: g.d });
    return {};
  }])),

  mirror(f, ctx) {
    const frame = resolvePlane(f.plane, ctx);
    const M4 = V.reflection(frame.o, frame.n);
    if (f.seeds === 'body') {
      if (!ctx.body) fail(t('model.kernel.nothing_to_mirror'));
      return { tools: [{ m: ctx.T(ctx.body.transform(M4)), op: 'add' }] };
    }
    return { tools: seedTools(f, ctx).map((sd) => ({ m: ctx.T(sd.m.transform(M4)), op: sd.op, surfs: MF.moveSurfs(sd.surfs, M4, `@${f.id}#m`) })) };
  },
};

// ORS4.3: the sheet metal features (sheet-mesh.js)
installSheetMesh(FEATURES, { fail, sketchOf, bodyFaces, describeName: (part, name) => { const g = part.features.find((x) => x.id === String(name).split('.')[0]); return g ? t('model.brep.face_of', { name: g.name }) : t('model.brep.face_of_deleted'); } });

// 0.13 MW.2: the Helix reference curve and the Coil feature (helix-mesh.js)
installHelixMesh(FEATURES, { fail, resolveDir, pointOf, sketchOf });
installDefeatureMesh(FEATURES, { fail, bodyFaces });   // 0.13 MW.14
installShapeMesh(FEATURES, { fail, resolvePlane });   // 0.13 MW.17
installBoxlidMesh(FEATURES, { fail, resolvePlane, bodyFaces, findFace });   // 0.13 MW.21
installCutterMesh(FEATURES, { fail, sketchOf });   // 0.13 MW.56
installCornerReliefMesh(FEATURES, { fail, bodyFaces });   // 0.13 MW.19
installCellgridMesh(FEATURES, { fail, sketchOf, bodyFaces, findFace });   // 0.13 MW.27
installGearMesh(FEATURES, { fail, resolvePlane });
installHardwareMesh(FEATURES, { fail, resolvePlane });   // 0.13 MW.30   // 0.13 MW.18
installKnurlMesh(FEATURES, { fail, bodyFaces });   // 0.13 MW.18
installDomeMesh(FEATURES, { fail, bodyFaces });   // 0.13 MW.43
installEmbossMesh(FEATURES, { fail, sketchOf, bodyFaces });   // 0.13 ORS4.26

/**
 * A body from a mesh (0.7 D7.49): the repaired mesh the file keeps (meshimport.js), scaled to mm and turned Y up, made a manifold
 * with a reserved original id and each triangle's flat face as its faceID, so after any boolean every triangle still says which
 * flat face it lies on (faceHintsOf). Flat faces are named `<feature>.flat:<k>` and offered to sketches as candidates.
 */
function meshImport(f, ctx) {
  if (!f.mesh) fail(t('kernel.feature.not_built', { label: FEATURE_LABELS.import }));
  let src;
  try { src = meshOf(f.mesh); } catch { fail(t('kernel.mesh.import_bad')); }
  const s = UNITS[f.units] ?? 1, zup = f.up !== 'y';
  const at = (x, y, z) => (zup ? [x * s, z * s, -y * s] : [x * s, y * s, z * s]);
  const dir = (x, y, z) => (zup ? [x, z, -y] : [x, y, z]);
  const P = src.positions, vp = new Float32Array(P.length);
  for (let i = 0; i < P.length; i += 3) { const q = at(P[i], P[i + 1], P[i + 2]); vp[i] = q[0]; vp[i + 1] = q[1]; vp[i + 2] = q[2]; }
  const { triPlane, planes } = src.flats;
  const K = planes.length, nt = src.indices.length / 3;
  // 0.9.1: a STEP file's faces keep their exact surface (meshimport.js round): numbered after the flat faces, so the flat
  // faces' numbers (which sketches refer to) stay what they were. A round surface wins over a flat region (one flat facet of
  // a coarse cylinder is not a flat face).
  const round = src.round || null, C = round ? round.surfs.length : 0;
  const faceID = new Uint32Array(nt);
  for (let ti = 0; ti < nt; ti++) {
    const j = round ? round.triSurf[ti] : -1;
    // a round surface first; then the flat face found in the mesh (the name sketches use); then the file's own plane (a flat
    // face whose border runs smoothly into fillets, a beam's web, is not found as a flat face of the mesh)
    faceID[ti] = j >= 0 && round.surfs[j].type !== 'plane' ? K + j : triPlane[ti] >= 0 ? triPlane[ti] : j >= 0 ? K + j : K + C + ti;
  }
  // 0.12: an add-on's STEP reader gave the solids names and colours (f.solids, f.fcol). A body with a colour is built in one run per (solid, colour), each with its own
  // original id, so after any boolean every triangle still says which solid and which colour it came from (mesh.triStyle); the faces are named as for one run.
  const styled = (f.op || 'add') === 'add' ? styleRuns(f, nt) : null;
  const oid = ctx.M.Manifold.reserveIDs(styled ? styled.groups.length : 1);
  let m;
  try {
    let triVerts = src.indices, fid = faceID, runIndex = new Uint32Array([0, nt * 3]), runOriginalID = new Uint32Array([oid]);
    if (styled) {
      triVerts = new Uint32Array(src.indices.length); fid = new Uint32Array(nt);
      const at = new Uint32Array(styled.groups.length);
      let o = 0;
      styled.groups.forEach((g, gi) => { at[gi] = o; o += g.n; });
      runIndex = new Uint32Array(styled.groups.length + 1); runOriginalID = new Uint32Array(styled.groups.length);
      styled.groups.forEach((g, gi) => { runIndex[gi] = at[gi] * 3; runOriginalID[gi] = oid + gi; });
      runIndex[styled.groups.length] = nt * 3;
      for (let ti = 0; ti < nt; ti++) { const to = at[styled.groupOf[ti]]++; triVerts[to * 3] = src.indices[ti * 3]; triVerts[to * 3 + 1] = src.indices[ti * 3 + 1]; triVerts[to * 3 + 2] = src.indices[ti * 3 + 2]; fid[to] = faceID[ti]; }
    }
    m = ctx.T(new ctx.M.Manifold(new ctx.M.Mesh({ numProp: 3, vertProperties: vp, triVerts, faceID: fid, runIndex, runOriginalID })));
  } catch {
    const r = f.report || {};
    fail(r.openEdges || r.nonManifold ? t('kernel.mesh.import_open', { n: r.openEdges || 0, m: r.nonManifold || 0 }) : t('kernel.mesh.import_not_solid'));
  }
  if (m.status() !== 'NoError' || m.isEmpty()) fail(t('kernel.mesh.import_not_solid'));
  const op = f.op || 'add', out = op === 'cut' ? -1 : 1;   // a cut's faces point back into the tool
  const surfs = [], cands = [];
  planes.forEach((p, k) => {
    const n = dir(...p.n), o = at(...p.o);
    surfs.push({ ...MF.plane(`${f.id}.flat:${k}`, n, o), noSpread: true });   // i18n-ignore: a face name (identifier)
    cands.push({ ref: { face: 'flat', entity: String(k) }, frame: V.frameFor(V.mul(n, out), o) });
  });
  ctx.candidates.set(f.id, cands);
  for (let j = 0; j < C; j++) {
    const q = round.surfs[j], nm = `${f.id}.surf:${j}`;   // i18n-ignore: a face name (identifier)
    const sf = q.type === 'plane' ? MF.plane(nm, dir(...q.n), at(...q.o)) : q.type === 'cylinder' ? MF.cylinder(nm, at(...q.o), dir(...q.d), q.r * s)
      : q.type === 'cone' ? MF.cone(nm, at(...q.o), dir(...q.d), q.k)
        : q.type === 'sphere' ? MF.sphere(nm, at(...q.c), q.r * s)
          : MF.torus(nm, at(...q.c), dir(...q.d), q.R * s, q.r * s);
    surfs.push({ ...sf, noSpread: true });
  }
  // 0.12: the solids of the file as bodies (regen.bodies, listed in the Bodies section): id f<n>, f<n>:2 ..., name, colour, volume as imported (before later features)
  const solids = [];
  if (op === 'add' && Array.isArray(f.solids) && f.solids.length) {
    let ti = 0;
    f.solids.forEach((sd, k) => {
      let vol = 0;
      const o = src.indices[ti * 3] * 3;
      for (let e = ti; e < ti + sd.tris; e++) {
        const a = src.indices[e * 3] * 3, b = src.indices[e * 3 + 1] * 3, c = src.indices[e * 3 + 2] * 3;
        const ax = vp[a] - vp[o], ay = vp[a + 1] - vp[o + 1], az = vp[a + 2] - vp[o + 2], bx = vp[b] - vp[o], by = vp[b + 1] - vp[o + 1], bz = vp[b + 2] - vp[o + 2], cx = vp[c] - vp[o], cy = vp[c + 1] - vp[o + 1], cz = vp[c + 2] - vp[o + 2];
        vol += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
      }
      ti += sd.tris;
      solids.push({ id: k ? `${f.id}:${k + 1}` : f.id, name: sd.name || '', colour: sd.colour || null, volume: Math.abs(vol) });
    });
  }
  return { solids, tools: [{ m, op, surfs, oid, faceHint: K + C, ...(styled ? { styled: styled.groups.map((g, gi) => ({ oid: oid + gi, body: g.body, colour: g.colour })) } : {}) }] };
}

/** The runs of a coloured import (0.12): triangles grouped by (solid, colour). → { groups: [{ n, body, colour }], groupOf: Uint32Array per triangle } | null when the
 *  feature has no colour (one run, as before). A triangle's colour is its face's (f.fcol) else its solid's. */
function styleRuns(f, nt) {
  if (!Array.isArray(f.solids) || !f.solids.length) return null;
  const fc = f.fcol;
  if (!f.solids.some((s) => s.colour) && !(fc && fc.p && fc.p.length)) return null;
  const groups = [], ix = new Map(), groupOf = new Uint32Array(nt);
  let ti = 0, ri = 0, left = fc ? fc.r[0] : 0;
  f.solids.forEach((s, body) => {
    for (let k = 0; k < s.tris; k++, ti++) {
      let c = s.colour || null;
      if (fc) { while (left === 0 && ri + 2 < fc.r.length) { ri += 2; left = fc.r[ri]; } const x = fc.r[ri + 1]; if (x >= 0) c = fc.p[x]; left--; }
      const key = body + '|' + (c || '');
      let g = ix.get(key);
      if (g === undefined) { g = groups.length; ix.set(key, g); groups.push({ n: 0, body, colour: c }); }
      groups[g].n++; groupOf[ti] = g;
    }
  });
  return ti === nt ? { groups, groupOf } : null;
}

function seedTools(f, ctx) {
  if (!f.seeds.length) fail(t('model.kernel.choose_seeds'));
  const out = [];
  for (const id of f.seeds) {
    const tl = ctx.tools.get(id);
    const g = ctx.part.features.find((x) => x.id === id);
    if (!tl) fail(g ? t('model.kernel.seed_no_solid', { name: g.name }) : t('model.kernel.seed_no_solid_gone'));
    out.push(...tl);
  }
  if (!out.length) fail(t('model.kernel.seeds_no_solid'));
  return out;
}

// ---- checkpoints (0.7 D7.51): every boolean copies the whole body, so a 750-feature part costs seconds to build from nothing.
// A checkpoint keeps the body, the tools and the per-feature tables after feature n-1, keyed by a hash of features 0..n-1 (as
// they were handed in) and the resolution. A rebuild takes the newest checkpoint whose key still matches and builds from there
// (edit near the end, undo, redo, rollback, entering and leaving a sketch). One chain, newest build; kept in manifold's memory,
// so it is capped by count and triangles. `regenerate(part, M, { checkpoints: false })` and clearCheckpoints() skip / free it.
const CP = { M: null, list: [], tris: 0 };
const CP_MS = 120, CP_MAX = 32, CP_TRIS = 1500000;
let cpMs = CP_MS;
/** Tests: the build time between checkpoints (0 = after every feature); null = the default. */
export function __setCheckpointInterval(ms) { cpMs = ms === null ? CP_MS : ms; }

function prefixKeys(part) {
  for (const f of part.features) if (f.type === 'sketch' && f.sketch) solveSketch(f.sketch);   // the page reads the solved sketches; solving twice changes nothing
  let h1 = 0xdeadbeef ^ (part.resolution | 0), h2 = 0x41c6ce57;
  const keys = [];
  for (const f of part.features) {
    const s = JSON.stringify(f);
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    keys.push((h2 >>> 0).toString(36) + (h1 >>> 0).toString(36) + ':' + s.length);
  }
  return keys;
}

function cpFree(list) { for (const m of list) { try { m.delete(); } catch { /* already gone */ } } }

function cpDrop(from) {
  while (CP.list.length > from) {
    const c = CP.list.pop();
    cpFree(c.own);
    CP.tris -= c.tris;
  }
}

/** Free the middle checkpoint whose neighbours are closest, so the ones left stay evenly spread. Its body goes; the tools it
 *  owns (later checkpoints still list them) move to the next checkpoint. */
function cpThin() {
  const L = CP.list;
  if (L.length < 3) return false;
  let at = 1, gap = Infinity;
  for (let i = 1; i < L.length - 1; i++) { const g = L[i + 1].n - L[i - 1].n; if (g < gap) { gap = g; at = i; } }
  const c = L[at], next = L[at + 1];
  const used = new Set();
  for (const ts of next.tools.values()) for (const tl of ts) used.add(tl.m);
  for (const m of c.own) { if (m === c.body && !used.has(m)) cpFree([m]); else next.own.push(m); }
  L.splice(at, 1);
  CP.tris -= c.tris;
  return true;
}

/** Keep the state after n features. Everything the build made that is not the body or a tool is freed here. */
function cpTake(ctx, live, origin, toolSurfs, keys, n) {
  const tris = ctx.body ? ctx.body.numTri() : 0;
  if (CP.list.some((c) => c.n === n)) return false;
  while (CP.list.length && CP.list[CP.list.length - 1].n > n && CP.tris + tris > CP_TRIS) cpDrop(CP.list.length - 1);
  while ((CP.list.length >= CP_MAX || CP.tris + tris > CP_TRIS) && cpThin());
  if (CP.list.length >= CP_MAX || CP.tris + tris > CP_TRIS) return false;
  const keep = new Set();
  if (ctx.body) keep.add(ctx.body);
  for (const ts of ctx.tools.values()) for (const tl of ts) keep.add(tl.m);
  const own = [];
  for (const m of live) { if (keep.has(m)) own.push(m); else cpFree([m]); }
  live.length = 0;
  const c = { n, key: keys[n - 1], res: ctx.part.resolution, body: ctx.body, own, tris, results: new Map([...ctx.results].map(([k, v]) => [k, { ...v }])), origin: new Map(origin), toolSurfs: new Map(toolSurfs), faceHints: new Map(ctx.faceHints), styleOf: new Map(ctx.styleOf) };
  for (const k of ['frames', 'candidates', 'axes', 'holeAxes', 'tools', 'refGeom', 'threads', 'sheetmetal']) c[k] = new Map(ctx[k]);
  let at = CP.list.length;
  while (at > 0 && CP.list[at - 1].n > n) at--;
  CP.list.splice(at, 0, c);
  CP.tris += tris;
  return true;
}

/** Free the checkpoints (the manifold memory they hold). */
export function clearCheckpoints() { cpDrop(0); CP.M = null; }

/**
 * Rebuild the part. Mutates each sketch's geometry to its solved state. Never throws for a
 * feature problem; returns everything the UI and exports need as plain data (no live WASM objects).
 */
export function regenerate(part, M, opts = {}) {
  return build(part, M, opts, opts.batch !== false) || build(part, M, opts, false);   // null = the batched build met something it cannot match: build one at a time
}

// The most tools one batch joins at once (2026-11-27): 205 imported bodies in one union ran the mesh library out of its memory ("memory access
// out of bounds"), which leaves it dead, so the one-at-a-time retry failed every feature. A rebuild with checkpoints split the batch by time and
// got through; one without (the Exact Solids fallback) did not.
const BATCH_MAX = 48;

function build(part, M, { upTo = null, checkpoints = true, progress = null } = {}, batch = true) {
  const live = [];
  let bodyNow = null, aborted = false;
  const pending = [];   // batch: add / cut tools waiting to be applied to bodyNow (see flushPending)
  const ctx = {
    part, M,
    T: (m) => { live.push(m); return m; },
    results: new Map(), frames: new Map(), candidates: new Map(), axes: new Map(), holeAxes: new Map(), tools: new Map(), refGeom: new Map(), threads: new Map(), sheetmetal: new Map(),   // ORS4.3
  };
  const origin = new Map();   // manifold original id → feature id
  const toolSurfs = new Map();   // manifold original id → that tool's named surfaces (meshfaces.js, K.2b)
  ctx.toolSurfs = toolSurfs;
  ctx.origin = origin;   // ORS4.3: a sketched bend makes its own bodies
  const faceHints = new Map();   // manifold original id → plane count of a body made from a mesh (faceHintsOf, D7.49)
  ctx.faceHints = faceHints;
  const styleOf = new Map();   // 0.12: manifold original id of a coloured import's run → { oid: the first run's id (the faces of all its runs are named together), body: solid number, colour }
  ctx.styleOf = styleOf;
  // ORS4.20: sketches whose projected edges moved with the part (returned, so a build in a worker reaches the page's part),
  // and the named edges of the body as it stands, which they are found among
  ctx.followed = new Map();
  // MW.1: the named faces and edges of the body as it stands (an extrude up to the next face, or up to a vertex of an edge, reads them)
  ctx.namesNow = () => {
    const b = ctx.body;
    if (!b || aborted) return null;
    const gm = b.getMesh(), np = gm.numProp, nv = gm.vertProperties.length / np;
    const positions = new Float32Array(nv * 3);
    for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) positions[i * 3 + k] = gm.vertProperties[i * np + k];
    const mesh = { positions, indices: new Uint32Array(gm.triVerts) };
    return namesOfBody(gm, mesh, toolSurfs, faceHints, part.resolution || 64, styleOf);
  };
  ctx.edgesNow = () => ctx.namesNow()?.edges ?? null;
  // The body is whatever the features so far made. In a batch build the add / cut tools queue up and are applied together
  // (one subtract and one add on the whole body instead of a copy of it per tool); anything that reads `ctx.body` applies them first.
  Object.defineProperty(ctx, 'body', { get() { flushPending(); return bodyNow; }, set(v) { bodyNow = v; }, enumerable: true });
  ctx.hasBody = () => !!bodyNow || pending.some((p) => p.op === 'add');
  ctx.bodyBox = () => {
    const boxes = pending.filter((p) => p.op === 'add').map((p) => p.m.boundingBox());
    if (bodyNow) boxes.push(bodyNow.boundingBox());
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (const b of boxes) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], b.min[k]); max[k] = Math.max(max[k], b.max[k]); }
    return { min, max };
  };
  const checkOk = (m) => { if (m.status() !== 'NoError') aborted = true; return m; };
  function flushPending() {
    if (!pending.length || aborted) { pending.length = 0; return; }
    const ops = pending.splice(0);
    try {
      while (!bodyNow && ops.length) bodyNow = ops.shift().m;   // the first add is the body itself
      if (!ops.length) return;
      // tools whose boxes touch depend on each other's order; the rest commute, so each cluster is folded on its own:
      // (X − C) ∪ A, with A what the cluster adds and C what it takes away (add T: A ∪ T, C − T; cut T: A − T, C ∪ T)
      const eps = 1e-6, boxes = ops.map((o) => o.m.boundingBox());
      const root = ops.map((_, i) => i);
      const find = (i) => { while (root[i] !== i) { root[i] = root[root[i]]; i = root[i]; } return i; };
      const byX = ops.map((_, i) => i).sort((a, b) => boxes[a].min[0] - boxes[b].min[0]);
      for (let a = 0; a < byX.length; a++) {
        const i = byX[a];
        for (let b = a + 1; b < byX.length; b++) {
          const j = byX[b];
          if (boxes[j].min[0] > boxes[i].max[0] + eps) break;
          if (boxes[j].min[1] <= boxes[i].max[1] + eps && boxes[i].min[1] <= boxes[j].max[1] + eps && boxes[j].min[2] <= boxes[i].max[2] + eps && boxes[i].min[2] <= boxes[j].max[2] + eps) root[find(i)] = find(j);
        }
      }
      const clusters = new Map();
      ops.forEach((o, i) => { const k = find(i); if (!clusters.has(k)) clusters.set(k, []); clusters.get(k).push(o); });
      const As = [], Cs = [];
      for (const list of clusters.values()) {
        let A = null, C = null;
        for (const o of list) {
          if (o.op === 'add') { A = A ? checkOk(ctx.T(A.add(o.m))) : o.m; C = C ? checkOk(ctx.T(C.subtract(o.m))) : null; }
          else { C = C ? checkOk(ctx.T(C.add(o.m))) : o.m; A = A ? checkOk(ctx.T(A.subtract(o.m))) : null; }
          if (A && A.isEmpty()) A = null;
          if (C && C.isEmpty()) C = null;
        }
        if (A) As.push(A);
        if (C) Cs.push(C);
      }
      let body = bodyNow;
      if (Cs.length) { body = checkOk(ctx.T(body.subtract(Cs.length > 1 ? checkOk(ctx.T(ctx.M.Manifold.union(Cs))) : Cs[0]))); if (body.isEmpty()) aborted = true; }
      if (As.length && !aborted) body = checkOk(ctx.T(body.add(As.length > 1 ? checkOk(ctx.T(ctx.M.Manifold.union(As))) : As[0])));
      if (!aborted) bodyNow = body;
    } catch { aborted = true; }
  }
  const built = upTo === null ? builtCount(part) : Math.min(upTo, part.features.length);
  // D7.51: start from the newest checkpoint whose features are unchanged (an edit near the end, an undo, entering and leaving a sketch)
  let first = 0, lastCp = performance.now();
  const keys = checkpoints ? prefixKeys(part) : null;   // after solving the sketches, so a rebuild of an unchanged part hashes the same
  if (keys) {
    if (CP.M !== M) { cpDrop(0); CP.M = M; }
    let q = CP.list.findIndex((c) => c.res !== part.resolution || c.n > keys.length || c.key !== keys[c.n - 1]);
    if (q >= 0) cpDrop(q);
    const c = CP.list.filter((x) => x.n <= built).pop();
    if (c) {
      first = c.n;
      ctx.body = c.body;
      for (const [k, v] of c.results) ctx.results.set(k, { ...v });
      for (const k of ['frames', 'candidates', 'axes', 'holeAxes', 'tools', 'refGeom', 'threads', 'sheetmetal']) for (const [a, b] of c[k]) ctx[k].set(a, b);
      for (const [a, b] of c.origin) origin.set(a, b);
      for (const [a, b] of c.toolSurfs) toolSurfs.set(a, b);
      for (const [a, b] of c.faceHints) faceHints.set(a, b);
      for (const [a, b] of c.styleOf) styleOf.set(a, b);
    }
  }
  part.features.forEach((f, i) => {
    if (i < first) return;
    if (progress && built) progress(Math.min(1, i / built));   // 0.10 PERF.39: how far a long rebuild is (the worker's busy chip)
    const r = { status: 'ok' };
    ctx.results.set(f.id, r);
    if (i >= built) { r.status = 'rolled'; return; }
    if (f.suppressed) { r.status = 'suppressed'; return; }
    const blocked = dependsOn(f).map((d) => [d, ctx.results.get(d)]).find(([, x]) => !x || x.status !== 'ok');
    if (blocked) {
      const g = part.features.find((x) => x.id === blocked[0]);
      r.status = 'skipped';
      r.message = g ? t(NEEDS_KEY[blocked[1]?.status] || 'model.kernel.needs.not_built', { name: g.name }) : t('model.kernel.needs.gone');
      return;
    }
    ctx.solveInfo = null;
    if (EXACT_ONLY.has(f.type) && !MESH_BUILT.has(f.type) && !(f.type === 'import' && f.mesh)) { r.status = 'skipped'; r.message = f.type === 'split' ? t('kernel.feature.split_needs_exact') : t('kernel.feature.not_built', { label: FEATURE_LABELS[f.type] }); return; }   // MW.16: Split says Exact Solids
    try {
      const out = FEATURES[f.type](f, ctx) || {};
      if (out.solve) r.solve = out.solve;
      if (out.warning) r.warning = out.warning;
      if (out.count) r.count = out.count;
      if (out.solids && out.solids.length) r.solids = out.solids;   // 0.12: an import's solids (regen.bodies)
      if (out.info) r.info = out.info;
      if (out.body) ctx.body = ctx.T(out.body);   // 0.13 MW.14: a feature that hands back the healed body itself (defeature-mesh.js)   // a feature's own facts (a member's cut list, D7.50)
      if (out.tools) {
        const tools = out.tools.map((tl) => {
          // a mesh body keeps the id it was made with (its faceIDs name its flat faces); every other tool becomes an original
          const m = tl.oid !== undefined ? tl.m : ctx.T(tl.m.asOriginal());
          const oid = tl.oid !== undefined ? tl.oid : m.originalID();
          origin.set(oid, f.id);
          if (tl.surfs) toolSurfs.set(oid, tl.surfs);
          if (tl.faceHint !== undefined) faceHints.set(oid, tl.faceHint);
          for (const e of tl.styled || []) {   // 0.12: the runs of a coloured import: the same feature, surfaces and face hint; their own solid and colour
            origin.set(e.oid, f.id);
            if (tl.surfs) toolSurfs.set(e.oid, tl.surfs);
            if (tl.faceHint !== undefined) faceHints.set(e.oid, tl.faceHint);
            styleOf.set(e.oid, { oid, body: e.body, colour: e.colour });
          }
          return { m, op: tl.op, surfs: tl.surfs || null };
        });
        ctx.tools.set(f.id, tools);
        if (batch && tools.every((tl) => tl.op === 'add' || tl.op === 'cut')) {
          // validate the way the one-at-a-time path does, then queue
          let has = ctx.hasBody();
          for (const tl of tools) { if (tl.op === 'add') has = true; else if (!has) fail(t('model.kernel.nothing_to_cut')); }
          for (const tl of tools) {
            if (!pending.length && !bodyNow) { bodyNow = tl.m; continue; }   // the base: no queue
            pending.push({ m: tl.m, op: tl.op });
          }
          if (pending.length >= BATCH_MAX) flushPending();
        } else {
          let body = ctx.body;
          for (const tl of tools) {
            if (tl.op === 'new') fail(t('kernel.mesh.new_body'));
            if (tl.op === 'add') body = body ? ctx.T(body.add(tl.m)) : tl.m;
            else if (tl.op === 'intersect') { if (!body) fail(t('model.kernel.nothing_to_intersect')); body = ctx.T(body.intersect(tl.m)); }
            else {
              if (!body) fail(t('model.kernel.nothing_to_cut'));
              body = ctx.T(body.subtract(tl.m));
            }
          }
          const st = body.status();
          if (st !== 'NoError') fail(t('model.kernel.kernel_failed', { status: String(st) }));
          if (ctx.body && body.isEmpty()) r.warning = t('model.kernel.nothing_left');
          ctx.body = body.isEmpty() ? null : body;
        }
      }
    } catch (e) {
      r.status = 'error';
      r.message = e instanceof FeatureError ? e.message : t('model.kernel.build_failed', { error: e && e.message ? e.message : String(e) });
      if (f.type === 'sketch' && ctx.solveInfo) r.solve = ctx.solveInfo;
    }
    // an expensive stretch since the last checkpoint: keep the body and the tools as they stand after this feature
    if (keys && !aborted && i < built && performance.now() - lastCp >= cpMs) { flushPending(); if (!aborted && cpTake(ctx, live, origin, toolSurfs, keys, i + 1)) lastCp = performance.now(); }
  });
  flushPending();
  if (aborted) { for (const m of live) { try { m.delete(); } catch { /* already gone */ } } return null; }

  let mesh = null, stats = null, faces = null, edges = null, styleOut = null;
  if (ctx.body) {
    const b = ctx.body;
    const gm = b.getMesh();
    const np = gm.numProp;
    const nv = gm.vertProperties.length / np;
    const positions = new Float32Array(nv * 3);
    for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) positions[i * 3 + k] = gm.vertProperties[i * np + k];
    const indices = new Uint32Array(gm.triVerts);
    const ntri = indices.length / 3;
    const featIds = [];
    const triFeature = new Int32Array(ntri).fill(-1);
    const runs = gm.runIndex, ids = gm.runOriginalID;
    for (let r = 0; r + 1 < runs.length; r++) {
      const fid = origin.get(ids[r]);
      let k = -1;
      if (fid) { k = featIds.indexOf(fid); if (k < 0) { featIds.push(fid); k = featIds.length - 1; } }
      for (let t = runs[r] / 3; t < runs[r + 1] / 3; t++) triFeature[t] = k;
    }
    // 0.12: a coloured import's triangles say which solid and colour they came from: mesh.styles = [{ feature, body, colour }], mesh.triStyle = a number per triangle (−1 = none)
    if (styleOf.size) {
      const styles = [], at = new Map(), triStyle = new Int32Array(ntri).fill(-1);
      for (let r = 0; r + 1 < runs.length; r++) {
        const e = styleOf.get(ids[r]);
        if (!e) continue;
        const key = origin.get(ids[r]) + '|' + e.body + '|' + (e.colour || '');
        let k = at.get(key);
        if (k === undefined) { k = styles.length; at.set(key, k); styles.push({ feature: origin.get(ids[r]), body: e.body, colour: e.colour }); }
        for (let t = runs[r] / 3; t < runs[r + 1] / 3; t++) triStyle[t] = k;
      }
      if (styles.length) { styleOut = { styles, triStyle }; }
    }
    const bb = b.boundingBox();
    stats = {
      volume: b.volume(), area: b.surfaceArea(), genus: b.genus(), tris: ntri,
      bodies: (() => { const parts = b.decompose(); const n = parts.length; parts.forEach((p) => p.delete()); return n; })(),
      bbox: { min: [...bb.min], max: [...bb.max] },
    };
    mesh = { positions, indices, triFeature, featIds, ...(styleOut || {}) };
    const nf = namesOfBody(gm, mesh, toolSurfs, faceHints, part.resolution || 64, styleOf);
    faces = nf.faces; edges = nf.edges;
    mesh.triFace = nf.triFace;
    // the view draws these edges instead of its own 25° feature edges, so only when every triangle has its face
    if (!nf.triFace.includes(-1)) Object.assign(mesh, { edgeSegs: nf.edgeSegs, segEdge: nf.segEdge });
    stats.faces = faces.length; stats.edges = edges.length;
  }
  for (const m of live) { try { m.delete(); } catch { /* already gone */ } }
  // sketch lines in world space (for reference picking and display)
  // faces / edges: brep.js's tables from the mesh (meshfaces.js), so the workspaces and picking read either kernel's result
  // threads (cosmetic and modelled) of features that built: dashed circles in the view, callouts on the drawing
  for (const id of [...ctx.threads.keys()]) if (ctx.results.get(id)?.status !== 'ok') ctx.threads.delete(id);
  const importBodies = [];
  for (const g of part.features) { const r = ctx.results.get(g.id); if (r && r.status === 'ok' && r.solids) importBodies.push(...r.solids); }
  return { resumed: first, results: ctx.results, ...(importBodies.length ? { bodies: importBodies } : {}), mesh, stats, frames: ctx.frames, candidates: ctx.candidates, axes: ctx.axes, holeAxes: ctx.holeAxes, refGeom: ctx.refGeom, faces, edges, named: !!faces, threads: ctx.threads, sheetmetal: ctx.sheetmetal, ...(ctx.followed.size ? { followed: [...ctx.followed] } : {}) };
}

/** Named faces and edges (K.2b) of a manifold mesh: each triangle matched to a surface of the tool that made it. */
function namesOfBody(gm, mesh, toolSurfs, faceHints, segments, styleOf = null) {
  const runs = gm.runIndex, ids = gm.runOriginalID;
  const surfLists = [], listOf = new Map();
  const triTool = new Int32Array(mesh.indices.length / 3).fill(-1);
  for (let r = 0; r + 1 < runs.length; r++) {
    const sf = toolSurfs.get(ids[r]);
    if (!sf) continue;
    const key = styleOf?.get(ids[r])?.oid ?? ids[r];
    let k = listOf.get(key);
    if (k === undefined) { k = surfLists.length; listOf.set(key, k); surfLists.push(sf); }
    for (let ti = runs[r] / 3; ti < runs[r + 1] / 3; ti++) triTool[ti] = k;
  }
  return MF.namedFaces(mesh, triTool, surfLists, { segments, triHint: faceHintsOf(gm, faceHints) });
}

// a blocking feature's status → the message key ("Needs Extrude1, which is failing.")
const NEEDS_KEY = { error: 'model.kernel.needs.failing', skipped: 'model.kernel.needs.not_built', suppressed: 'model.kernel.needs.suppressed', rolled: 'model.kernel.needs.rolled' };

/** 0.12 KRN.1 phase 3 (the Exact Solids add-on, krn-build.js): the parts of this file that do not depend on the mesh engine, so the
 *  exact build resolves sketch planes, directions and reference geometry with the same code and gives a sketch the same frame.
 *  Nothing here is used by the mesh kernel's own build. */
export const KRN_SHARED = { FEATURES, FeatureError, NEEDS_KEY, resolvePlane, resolveDir, sketchOf, sideCandidates, bodyRange, prefixKeys };   // prefixKeys (phase 3c): the exact build keeps checkpoints under the same keys

/** The stable face reference for a picked planar triangle (feature-made faces), else a fixed plane. */
export function faceRefAt(regen, featureId, normal, point) {
  const n = V.norm(normal);
  for (const c of regen.candidates.get(featureId) || []) {
    if (V.dot(c.frame.n, n) > 1 - 1e-6 && Math.abs(V.dot(V.sub(point, c.frame.o), c.frame.n)) < 1e-4 * Math.max(1, V.len(point))) {
      return { kind: 'face', feature: featureId, face: c.ref.face, ...(c.ref.entity ? { entity: c.ref.entity } : {}) };
    }
  }
  return { kind: 'fixed', o: point.map((v) => +v.toFixed(9)), n: n.map((v) => +v.toFixed(12)) };
}

export function planeFrame(ref, regen, part) {
  if (ref.kind === 'ref') { const g = regen?.refGeom?.get(ref.feature); return g && g.kind === 'plane' ? g.frame : null; }
  if (regen && regen.exact) {
    // the exact kernel lists every flat face of the body by name (brep.js)
    if (ref.kind === 'base') return V.BASE_PLANES[ref.name];
    if (ref.kind === 'fixed') return V.frameFor(ref.n, ref.o);
    const p = regen.planes && regen.planes[refName(ref)];
    return p ? V.frameFor(p.n, p.o) : null;
  }
  const ctx = { part, results: regen.results, candidates: regen.candidates };
  try { return resolvePlane(ref, ctx); } catch { return null; }
}

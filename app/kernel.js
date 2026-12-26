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
import { mirrorBuild } from './mirror-build.js';   // 0.14 MW.232
import { sweptSection, rimKind, rimShape, rimSection, rimArc } from './rim-round.js';
import { fullRoundTools } from './full-round.js';   // MW.891: a face between two parallel faces becomes a half round   // MW.773: fillet and chamfer on round rims
import { activeSkips, second } from './pattern-skip.js';   // 0.13 MW.5: copies of a pattern left out
import * as V from './vec.js';
import { pointPlaces } from './pattern-points.js';   // 0.14 MW.540
import { copyPlan, holdNotes, copiesFailed, variableValues, valuesKey } from './pattern-values.js';   // 0.15 MW.783
import { patternPlaces, ringCopies } from './pattern-extent.js';   // 0.14 MW.171: both sides, up to a face or a point
import { profile, insideLoops, loosePoints, byId, pointXY, tessCircle, tessSpline, tessCurve } from './sketch.js';
import { followsPart, followSketch } from './sketch-follow.js';   // ORS4.20
import { followsMore, followGroups, followRefs } from './sketch-section.js';   // 0.14 MW.360
import { solveSketch } from './solver.js';
import { fillMesh, matchKept, fillInfo } from './boundaryfill.js';
import { fillSheets, surfacesKey } from './fill-surfaces.js';   // 0.15: surfaces as boundaries
import { builtCount, buildDeps, EXACT_ONLY, FEATURE_LABELS } from './part.js';
import { refName, findEdge, findFace } from './brep.js';
import { draftUnder } from './draft-under.js';   // 0.16 MW.1737
import { orderOf, checkRefs, walkRefs, edgeScore } from './lineage.js';   // MW.946
import { edgeRun, runsOn } from './edge-run.js';   // 0.15 MW.817
import { refFeature } from './refgeom.js';
import { meshMass } from './measure.js';   // 0.15 MW.723: the Center of mass point
import { curvesKey } from './path-joined.js';   // 0.15: a Surfaces curve as a Path pattern's path
import { spotPosition, followSpots } from './named-spots.js';   // 0.14 MW.270
import { regionsAt } from './brep-design.js';
import { withDerived } from './sketch-block.js';   // 0.15 MW.713
import { thinFeature } from './thin-region.js';   // 0.14 MW.168: Thin wall
import { taperLoops, taperSolid, taperSurfs, taperPoints } from './taper-mesh.js';   // 0.14 MW.168: taper on the mesh kernel
import { twistSolid, polyGroups } from './twist-mesh.js';   // 0.14 MW.226: Twist
import { leanOf, shearMatrix, isTakenKind, takenDir } from './extrude-dir.js';
import * as TR from './topo-refs.js';   // 0.16 MW.1191: a face's normal by its stable name   // 0.14 MW.549: Direction: Along a line
import { revolveSpin, sweepStart } from './revolve-end.js';   // 0.15 MW.652: end a revolve at a face, a plane or a point
import { startFrame, startMoves } from './start-offset.js';   // 0.13 MW.6: start an extrude, cut or revolve off its sketch plane
import { fourCorners } from './face-rect.js';   // 0.15 MW.741: the same hole in all four corners
import { slotPlan } from './nut-slot.js';   // 0.15 MW.741: a nut fed from a side face
import { holeThread, holeForm, holeMinor, threadCallout as holeCallout, faceAngle, filletRadiusForWidth } from './design-features.js';
import { farApplies, farExit, sinkDepth } from './hole-far.js';   // 0.14 MW.189
import { holeShapeProblem, holeShapeAt, holeOutline } from './hole-shape.js';   // 0.15 MW.649: the Print shape
import { leadOk, maxLead, threadTool, threadDims, resolveSize, startsOf, threadCallout, DEFAULT_CLEARANCE, classWanted, profileCorners, CUSTOM_FORMS, reliefSpec, reliefRing, holeMade, taperOf, threadName } from './threads.js';
import { rivetProblem, rivetCheck } from './rivet-nut.js';   // 0.15 MW.734
import { t } from './i18n.js';
import { conditionStates } from './build-when.js';   // 0.14 MW.227
import { stencilOf } from './sketch-text.js';   // 0.13 MW.37
import * as MF from './meshfaces.js';
import { cornerPoints, findCornerPoint, cornerShape, cornerDistances, cornerTool } from './corner-cut.js';   // MW.769
import { applyRules, hasRules, RuleError } from './select-rules.js';   // 0.14 MW.309
import { meshOf, UNITS } from './meshimport.js';
import { nfcAfter } from './nfc-pocket.js';   // 0.15 MW.671
import { keepsRemoved, cutGap } from './bodies.js';   // 0.15 MW.680
import { carvedSolids, solidId } from './refimport.js';   // 0.14 MW.248: solids marked as reference bodies are left out of the solid
import { memberTools } from './weldment.js';
import { installSheetMesh } from './sheet-mesh.js';   // ORS4.3: sheet metal on the mesh kernel
import { installCornerReliefMesh } from './corner-relief-mesh.js';   // 0.13 MW.19: Corner relief
import { installHardwareMesh } from './hardware-mesh.js';   // 0.13 MW.30: printed hardware
import { installGearMesh } from './gear-mesh.js';   // 0.13 MW.18: gears
import { installKnurlMesh } from './knurl-mesh.js';   // 0.13 MW.18: knurl
import { installEdgeprofileMesh } from './edgeprofile-mesh.js';   // 0.15 MW.335: edge profile
import { installDomeMesh } from './dome-mesh.js';   // 0.13 MW.43: dome
import { installOutlinesMesh } from './outlines-mesh.js';   // 0.14 MW.387: Solid from outlines
import { installScalefaceMesh } from './scaleface-mesh.js';   // 0.14 MW.400: scale face
import { installMovefaceMesh } from './moveface-mesh.js';   // 0.15 MW.790: move face
import { installSplitfaceMesh } from './splitface-mesh.js';   // 0.15 MW.820: split face
import { installDirectfaceMesh } from './directface-mesh.js';   // 0.15 ORS4.27: offset face, merge faces
import { installResizeholeMesh } from './resizehole-mesh.js';   // 0.15 MW.811: resize hole or boss
import { installDeformMesh } from './deform-mesh.js';   // 0.14 MW.288: deform
import { installQrcodeMesh } from './qrcode-mesh.js';   // 0.15 MW.648: a QR code on a face
import { installEmbossMesh } from './emboss-mesh.js';   // 0.13 ORS4.26: emboss
import { picturedFeature, pictureKey } from './picture-params.js';   // 0.15 MW.690
import { installBoxlidMesh } from './boxlid-mesh.js';   // 0.13 MW.21: box and lid
import { installCutterMesh } from './cutter-mesh.js';   // 0.13 MW.56: cutter from an outline
import { installCellgridMesh } from './cellgrid-mesh.js';   // 0.13 MW.27: cell grid
import { installKerfbendMesh } from './kerfbend-mesh.js';   // 0.14 MW.184: kerf bend
import { installLipgrooveMesh } from './lipgroove-mesh.js';   // 0.14 MW.148: lip and groove
import { installTabSlotMesh } from './tab-slot-mesh.js';   // 0.15 MW.753: tab and slot
import { installShapeMesh } from './shape-mesh.js';   // 0.13 MW.17: ready shapes
import { installHelixMesh } from './helix-mesh.js';   // 0.13 MW.2: the Helix curve and the Coil feature
import { installDefeatureMesh } from './defeature-mesh.js';   // 0.13 MW.14: Defeature
import { installHealMesh } from './heal-mesh.js';   // 0.16 MW.1086: Heal
import { addonFeatureTools } from './addon-features-kernel.js';   // 0.12 ORS4.18
import { plan as planComponents } from './script-components-cache.js';   // 0.16 MW.934: identical component instances built once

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
  // 0.15 MW.820: the new half of a split face. 0.15 MW.883: and a flat face of a body kept as a mesh (an imported or fixed body), as a click names it
  const half = ref.face === 'named' && (owner?.type === 'splitface' || owner?.type === 'import') && /^(f\d+)\.flat:(\d+)$/.exec(ref.name);
  if (ref.face === 'named' && !half) fail(t('kernel.mesh.named_face'));
  const want = half ? { face: 'flat', entity: half[2] } : ref;
  const c = (ctx.candidates.get(ref.feature) || []).find((k) => k.ref.face === want.face && ((want.face !== 'side' && want.face !== 'flat') || k.ref.entity === want.entity));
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

/**
 * 0.14 MW.340: is there enough material round and under a heat-set insert hole? Measured on the body as it is when the hole is cut:
 * a ring of the needed width round the hole (over its depth) and a column under it must be full of material; where they are not,
 * the real width / height is found by halving, and the shortfall is said. Starting values (ours): the wall at least half the hole's
 * diameter (never under 1.2 mm), the floor at least 0.3 of it (never under 1.2 mm). → warning lines.
 */
export const INSERT_WALL_MIN = 1.2, INSERT_WALL_PER_D = 0.5, INSERT_FLOOR_MIN = 1.2, INSERT_FLOOR_PER_D = 0.3;
function insertCheck(f, ctx, frame, sign, pts, hd, depth, disk) {
  if (!ctx.hasBody() || !ctx.body || ctx.body.isEmpty?.()) return [];
  const M = V.frameMatrix(frame), r = hd / 2, z0 = sign < 0 ? -depth : 0;
  const needWall = Math.max(INSERT_WALL_MIN, INSERT_WALL_PER_D * hd), needFloor = Math.max(INSERT_FLOOR_MIN, INSERT_FLOOR_PER_D * hd);
  const full = (shape) => { const v = shape.volume(); return v > 0 && ctx.T(ctx.body.intersect(shape)).volume() >= v * 0.9995; };
  // the widest `need` that is still fully inside the body (halving; the predicate only gets harder as it grows)
  const reach = (need, make) => {
    if (full(make(need))) return need;
    let lo = 0, hi = need;
    for (let i = 0; i < 12; i++) { const mid = (lo + hi) / 2; if (full(make(mid))) lo = mid; else hi = mid; }
    return lo;
  };
  let wall = Infinity, floor = Infinity;
  for (const p of pts) {
    const ring = (w) => ctx.T(ctx.T(ctx.T(disk(r + Math.max(w, 1e-4), p.x, p.y).extrude(depth)).translate([0, 0, z0])).subtract(ctx.T(ctx.T(disk(r, p.x, p.y).extrude(depth)).translate([0, 0, z0]))).transform(M));
    const col = (h) => ctx.T(ctx.T(disk(r, p.x, p.y).extrude(Math.max(h, 1e-4))).translate([0, 0, sign < 0 ? -depth - Math.max(h, 1e-4) : depth]).transform(M));
    wall = Math.min(wall, reach(needWall, ring));
    floor = Math.min(floor, reach(needFloor, col));
  }
  const out = [], num = (v) => +v.toFixed(2);
  if (wall < needWall - 0.05) out.push(t('app.hole.insert_wall', { wall: num(wall), need: num(needWall), short: num(needWall - wall) }));
  if (floor < needFloor - 0.05) out.push(t('app.hole.insert_floor', { floor: num(floor), need: num(needFloor), short: num(needFloor - floor) }));
  return out;
}

/** 0.14 MW.189: where each point's far side is cut (point id → farExit's answer; none where the hole stays blind). */
function farPlan(f, ctx, frame, sign, pts, hd, depth) {
  const plan = new Map(), mesh = ctx.body?.getMesh();
  if (!mesh) return plan;
  const din = V.mul(frame.n, sign), ey = V.cross(din, frame.x), rg = bodyRange(ctx, frame), box = sign < 0 ? -rg[0] : rg[1];
  for (const p of pts) {
    const at = farExit(mesh, V.toWorld(frame, p.x, p.y), frame.x, ey, din, [hd / 2, f.farD / 2], box);
    if (at && (f.through || depth >= (at.axis ?? at.ref) - 1e-6)) plan.set(p.id, at);
  }
  if (!plan.size) return plan;
  if (!(f.farD > hd)) fail(t('model.kernel.far_wider'));
  const far = f.far === 'cbore' ? f.farDepth : sinkDepth(f.farD, hd, f.farAngle);
  const near = f.kind === 'cbore' ? f.cboreDepth : f.kind === 'csink' ? sinkDepth(f.csinkD, hd, f.csinkAngle) : f.kind === 'nut' ? (f.nutSink || 0) + f.nutDepth : 0;
  const n3 = (v) => String(+v.toFixed(3));
  for (const at of plan.values()) {
    if (Math.max(near, at.entry) + far < at.ref - 1e-6) continue;
    const thick = n3(at.ref - at.entry);
    fail(near > 0 ? t('model.kernel.far_meets_near', { near: n3(near), far: n3(far), t: thick }) : t('model.kernel.far_too_deep', { far: n3(far), t: thick }));
  }
  return plan;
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
      if (edgeScore(ref.edge, e) && d < bd) { bd = d; best = e; }
    }
    if (!best) fail(t('model.brep_design.edge_gone', { a: ref.edge.faces[0], b: ref.edge.faces[1] }));
    return V.len(V.sub(best.a, ref.p)) <= V.len(V.sub(best.b, ref.p)) ? best.a : best.b;
  }
  fail(t('model.kernel.point_feature_not_built'));
}

/** 0.16 MW.1191: the world direction of an extrude / cut: a line, an axis, the normal of a named flat face, or the line through two points. */
function extrudeDirOf(f, ctx) {
  if (!isTakenKind(f.dir)) return resolveDir(f.dir, ctx).d;
  const faceNormal = (ref) => {
    const names = ctx.namesNow();
    if (!names) return null;
    const rec = TR.find('face', TR.tables(names), ref);
    return !rec ? null : rec.type !== 'plane' || !rec.n ? 'curved' : rec.n;
  };
  const r = takenDir(f.dir, f.id, ctx.part.features.map((g) => g.id), { faceNormal, pointOf: (p) => pointOf(p, ctx) });
  if (r.why) fail(t(r.why, r.vars));
  return r.d;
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

/** MW.944: the corners of a spline, ellipse or conic as profile() cuts it, in the sketch plane. */
const freeCurve = (sk, e, res = 64) => (e.type === 'spline' ? tessSpline(sk, e, Math.max(4, Math.ceil(res / 8))) : tessCurve(sk, e, res));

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
  return { mesh, gm, ...MF.namedFaces(mesh, triTool, lists, { segments: ctx.part.resolution || 64, triHint: faceHintsOf(gm, ctx.faceHints), order: orderOf(ctx.part) }) };
}

/** 0.14 MW.270: a named spot on the body as it is at its step; what it is on not there (gone, or made later) → where it was last. */
const SPOT_NAMES = new WeakMap();
function spotAt(f, ctx) {
  let names = null;
  if (ctx.hasBody()) { const b = ctx.body; names = SPOT_NAMES.get(b); if (!names) SPOT_NAMES.set(b, names = bodyFaces(ctx)); }
  return spotPosition(f, names)?.pos || [...(f.spot.last || f.p)];
}

/** 0.14 FX.893: every round must land on its faces. `rows` = one per edge and face: where the round meets the face (s from the edge) and how
 *  far the face reaches (reach); two rounds on opposite sides of one face also share its width. A tolerance of 1e-9 of the size lets a round
 *  that ends exactly on the far edge through. Fails in words with the largest radius that works for these edges (same radius, scaled). */
function checkRoundFits(rows) {
  const tol = 1e-9;
  let ratio = Infinity, why = null;
  const say = (v) => String(Math.round(v * 10) / 10);
  for (const r of rows) {
    if (r.s > r.reach * (1 + tol)) { const q = r.reach / r.s; if (q < ratio) { ratio = q; why = { one: true, room: r.reach, size: r.size, hint: r.keepable === true }; } }
  }
  for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
    const p = rows[i], q = rows[j];
    if (p.face !== q.face || V.dot(p.u, q.u) > -0.99) continue;   // opposite sides of the same face
    const gap = V.dot(V.sub(q.a, p.a), p.u);
    if (gap > 0 && p.s + q.s > gap * (1 + tol)) { const k = gap / (p.s + q.s); if (k < ratio) { ratio = k; why = { one: false, room: gap, size: Math.max(p.size, q.size) }; } }
  }
  if (!why) return;
  const max = Math.floor(why.size * ratio * 10 + 1e-6) / 10;   // down to 0.1 mm, so the number given always fits (a round ending exactly on the far edge is valid)
  fail(t(why.one ? (why.hint ? 'kernel.mesh.round_too_big_keep' : 'kernel.mesh.round_too_big') : 'kernel.mesh.round_too_big_two', { size: say(why.size), room: say(why.room), max: say(max) }));
}

/** MW.773: a round or bevel on a rim must stay within the wall's height, the circle's radius (face inside the circle) and the flat
 *  face's width; two of them on one wall or one face (or one and a straight edge's round, `fits`) share that room. */
function checkRimFits(rims, fits, what) {
  const tol = 1e-6;
  const say = (v) => String(Math.floor(v * 100 + 1e-4) / 100);
  for (const r of rims) {
    const { wall, room, ur, R } = r.sh;
    const qw = wall / r.dw, qr = room / r.ds;
    if (Math.min(qw, qr) >= 1 - tol) continue;
    const key = qw <= qr ? 'kernel.mesh.rim_wall' : ur < 0 && room >= R * (1 - tol) ? 'kernel.mesh.rim_radius' : 'kernel.mesh.rim_room';
    fail(t(key, { what, size: say(r.size), room: say(Math.min(qw, qr) === qw ? wall : room), max: String(Math.floor(r.size * Math.min(qw, qr) * 10 + 1e-4) / 10) }));
  }
  const shared = (room) => fail(t('kernel.mesh.rim_shared', { what, room: say(Math.max(0, room)) }));
  rims.forEach((p, i) => {
    rims.slice(i + 1).forEach((q) => {
      if (p.sh.partial || q.sh.partial) return;   // MW.817: pieces of one outline, not two rims
      if (p.sh.wallFace === q.sh.wallFace && p.dw + q.dw > p.sh.wall * (1 + tol)) shared(p.sh.wall);
      if (p.sh.planeFace !== q.sh.planeFace) return;
      const apart = V.len(V.sub(p.sh.c, q.sh.c));
      if (p.sh.ur > 0 && q.sh.ur > 0) { const gap = apart - p.sh.R - q.sh.R; if (p.ds + q.ds > gap * (1 + tol)) shared(gap); }
      else if (p.sh.ur !== q.sh.ur) { const gap = Math.abs(p.sh.R - q.sh.R) - apart; if (p.ds + q.ds > gap * (1 + tol)) shared(gap); }
    });
    if (p.sh.ur < 0) return;
    for (const s of fits) {
      if (s.face !== p.face) continue;
      const gap = V.dot(V.sub(p.sh.c, s.a), s.u) - p.sh.R;
      if (gap > 0 && p.ds + s.s > gap * (1 + tol)) shared(gap);
    }
  });
}

/**
 * Fillets and chamfers on the mesh kernel (0.4 K.4): straight edges between two flat faces, and full round rims between a
 * cylinder and a flat face square to it (MW.773, rim-round.js); with `f.run` a picked edge carries on into its other pieces
 * (MW.817, edge-run.js), arcs that run tangentially into their neighbours included. A straight edge's corner is cut away along the edge (or filled,
 * on a concave edge) by a prism whose section is the region between the corner and the rounding arc (or the chamfer line); a
 * rim's by the same section turned about the axis. Where rounded edges meet they are mitred, not blended: approximate, and said so.
 * Names as brep.js: `<feature>.blend:<k>` (a cylinder, or a torus on a rim) / `<feature>.bevel:<k>` (a plane, or a cone on a
 * rim), k = the edge's place in the list.
 */
/** 0.14 MW.309: a feature with a rule gets its faces / edges now, from the body's named faces and edges (a copy; the part is not touched). */
function ruled(f, B) {
  if (!hasRules(f)) return f;
  try { return applyRules(f, { faces: B.faces, edges: B.edges }); } catch (e) { if (e instanceof RuleError) fail(e.message); throw e; }
}
/**
 * MW.895: a round bigger than the narrow face beside its edge, with Keep the far edge on. The circle touches the wide face W and passes through
 * the narrow face S's far edge E2 (its centre `size` from W's plane on the material side, `size` from E2); the tool's section is bounded by W from the
 * edge to the touching line, S from the edge to E2 and the arc between. Refused in words when S is cut into pieces or shared with another picked
 * edge, or when the section would not lie wholly in the body (outside edge) or wholly outside it (inside edge).
 */
function keepFarEdge(o) {
  const { a, d, L, O, size, s, sideS, sideW, fS, fW, uS, uW, nS, nW, reachS, reachW, convex, seg, ctx, work, B, ei } = o;
  const label = (n) => { const g = ctx.part.features.find((x) => x.id === String(n).split('.')[0]); return g ? t('model.brep.face_of', { name: g.name }) : t('model.brep.face_of_deleted'); };
  if (sideS.size !== 1) fail(t('kernel.mesh.keep_pieces', { face: label(fS.name) }));
  if (work.some((x) => x.i !== ei && B.edges[x.i].faces.includes(fS.name))) fail(t('kernel.mesh.keep_shared', { face: label(fS.name) }));
  const E2 = V.add(O, V.mul(uS, reachS));
  const hSigned = V.dot(V.sub(E2, O), nW), h = Math.abs(hSigned), xE2 = V.dot(V.sub(E2, O), uW);
  const disc = 2 * size * h - h * h;
  if (!(disc >= 0) || !(h > 1e-9 * size) || Math.sign(hSigned) !== s) fail(t('kernel.mesh.keep_both'));
  const x = xE2 + Math.sqrt(disc);
  if (!(x > 0) || x > reachW * (1 + 1e-9)) fail(t('kernel.mesh.keep_both'));
  const c = V.add(V.add(O, V.mul(uW, x)), V.mul(nW, s * size));
  const T = V.add(O, V.mul(uW, x));
  const v0 = V.sub(T, c), v1 = V.sub(E2, c), ax = V.norm(V.cross(v0, v1));
  const ang = Math.acos(Math.max(-1, Math.min(1, V.dot(v0, v1) / (size * size))));
  const n = Math.max(2, Math.ceil(ang / (2 * Math.PI) * seg));
  const arc = [];
  for (let i = 1; i < n; i++) arc.push(V.add(c, V.applyMat(V.rotationAbout([0, 0, 0], ax, (ang * i / n) * 180 / Math.PI), v0)));
  const X = V.norm(V.sub(T, O)), Y = V.cross(d, X);
  const make = (poly) => {
    let loop = poly.map((p) => [V.dot(V.sub(p, O), X), V.dot(V.sub(p, O), Y)]);
    let ar = 0; for (let i = 0; i < loop.length; i++) { const q = loop[i], r = loop[(i + 1) % loop.length]; ar += q[0] * r[1] - r[0] * q[1]; }
    if (ar < 0) loop = loop.reverse();
    return ctx.T(ctx.T(ctx.T(new ctx.M.CrossSection([loop], 'Positive')).extrude(L)).transform(V.basisMatrix(X, Y, d, O)));
  };
  // the exact section against the body: it must lie inside (outside edge) or outside (inside edge) but for the facet error
  const exact = make([O, T, ...arc, E2]);
  const vol = exact.volume(), inter = ctx.T(exact.intersect(ctx.body)).volume();
  const bad = convex ? (vol - inter) > 2e-3 * vol : inter > 2e-3 * vol;
  if (bad) {
    // the face beyond the far edge: the other face of a straight edge on E2
    let beyond = null; const tol = 1e-5 * Math.max(1, L);
    for (const ed of B.edges) {
      if (ed.type !== 'line' || !ed.faces.includes(fS.name)) continue;
      const near = (p) => V.len(V.sub(V.sub(p, E2), V.mul(d, V.dot(V.sub(p, E2), d)))) <= tol;
      if (near(ed.a) && near(ed.b)) { beyond = ed.faces.find((nm) => nm !== fS.name); break; }
    }
    fail(t('kernel.mesh.keep_cut_into', { face: beyond ? label(beyond) : t('kernel.mesh.keep_beyond') }));
  }
  const eps = 0.01 * size, out = V.mul(V.add(nW, nS), -s * eps);
  const prism = make([V.add(O, out), V.sub(T, V.mul(nW, s * eps)), T, ...arc, E2, V.sub(E2, V.mul(nS, s * eps))]);
  return { prism, c, x, fW, fS, uW, uS, reachW, reachS };
}
function edgeTools(f, ctx, kind) {
  if (!ctx.body) fail(t(kind === 'fillet' ? 'model.brep.no_body_round' : 'model.brep.no_body_chamfer'));
  if (kind === 'chamfer' && f.mode === 'corner') return cornerTools(f, ctx);
  const byWidth = kind === 'fillet' && f.by === 'width';
  let size = kind === 'fillet' ? (byWidth ? f.w : f.r) : f.d;
  if (!(size > 0)) fail(t(byWidth ? 'model.fillet.width_positive' : size < 0 && !byWidth ? (kind === 'fillet' ? 'model.brep.radius_negative' : 'model.brep.distance_negative') : kind === 'fillet' ? 'model.brep.radius_positive' : 'model.brep.distance_positive'));
  if (!f.edges.length && !hasRules(f)) fail(t('model.brep.pick_edges'));
  if (kind === 'fillet' && typeof f.r2 === 'number') fail(t('kernel.mesh.fillet_variable'));
  const radii = [];   // 0.14 MW.136: the radius each edge of a by-width fillet got
  if (kind === 'chamfer' && f.mode === 'two' && !(f.d2 > 0)) fail(t('model.brep.d2_positive'));
  if (kind === 'chamfer' && f.mode === 'angle' && !(f.angle > 0 && f.angle < 90)) fail(t('model.brep.chamfer_angle'));
  const B = bodyFaces(ctx);
  f = ruled(f, B);   // 0.14 MW.309: faces and edges picked by rule, on the body as it is now
  const P = B.mesh.positions, I = B.mesh.indices;
  const pt = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  const seg = Math.max(8, ctx.part.resolution || 64);
  const cut = [], fill = [];
  const done = new Set(), ends = [], fits = [], rims = [];
  /** The pieces of the face named `face` that lie along the edge a–b (a notch can cut one face into several pieces). */
  const piecesAt = (face, a, d, L) => {
    const out = new Set(), tol = 1e-5 * Math.max(1, L);
    for (let ti = 0; ti < I.length / 3; ti++) {
      const fi = B.triFace[ti];
      if (fi < 0 || B.faces[fi].name !== face.name || out.has(fi)) continue;
      const on = [0, 1, 2].filter((q) => { const w = V.sub(pt(I[ti * 3 + q]), a), along = V.dot(w, d); return along >= -tol && along <= L + tol && V.len(V.sub(w, V.mul(d, along))) <= tol; });
      if (on.length === 2) out.add(fi);
    }
    return out;
  };
  /** How far a face reaches from the edge point `a` in the direction `u` (into the face): the widest vertex of its triangles. */
  const faceReach = (pieces, u, a) => {
    let w = 0;
    for (let ti = 0; ti < I.length / 3; ti++) {
      if (!pieces.has(B.triFace[ti])) continue;
      for (let q = 0; q < 3; q++) w = Math.max(w, V.dot(V.sub(pt(I[ti * 3 + q]), a), u));
    }
    return w;
  };
  const faceNamed = (n) => B.faces.find((x) => x.name === n);
  /** Can this kernel take the piece a run would carry on into (MW.817)? */
  const can = (i) => {
    const e = B.edges[i], fA = faceNamed(e.faces[0]), fB = faceNamed(e.faces[1]), rim = rimKind(e, fA, fB);
    if (rim) return rim.why === 'partial' && runsOn(B, i);
    return e.type === 'line' && fA?.type === 'plane' && fB?.type === 'plane';
  };
  // the edges to work on: the picked ones, each with the pieces it carries on into (`swapped`: its sides the other way round)
  const work = [];
  f.edges.forEach((ref, k) => {
    const ei = findEdge(B.edges, ref);
    if (ei < 0) fail(t(kind === 'fillet' ? 'model.brep.round_edge_gone' : 'model.brep.chamfer_edge_gone', { a: ref.faces[0], b: ref.faces[1] }));
    (f.run ? edgeRun(B, ei, can) : [{ i: ei, swapped: false }]).forEach((p, n) => work.push({ ...p, k, seed: !n }));
  });
  work.forEach(({ i: ei, k, seed, swapped }) => {
    if (done.has(ei)) return;
    done.add(ei);
    const e = B.edges[ei];
    const fA = faceNamed(e.faces[0]), fB = faceNamed(e.faces[1]);
    const flip = !!f.flip !== swapped;
    const rim = rimKind(e, fA, fB);
    if (rim) {   // MW.773: a round edge (MW.817: or an arc of a run)
      const what = FEATURE_LABELS[kind], arcPiece = rim.why === 'partial' && !!f.run && runsOn(B, ei);
      if (!rim.ok && !arcPiece) fail(t(rim.why === 'partial' ? 'kernel.mesh.rim_partial' : 'kernel.mesh.rim_faces', { what }));
      if (byWidth) {
        try { size = filletRadiusForWidth(f.w, Math.PI / 2, k + 1); } catch (err) { fail(err.message); }
        if (seed) radii.push({ k, r: size });
      }
      const sh = rimShape(B, e, rim, seg, arcPiece);
      if (!sh) fail(t('kernel.mesh.rim_faces', { what }));
      // chamfer distances: `size` on the edge's first face (names sorted), or the other one when flipped
      let ds = size, dw = size;
      if (kind === 'chamfer') {
        const other = f.mode === 'two' ? f.d2 : f.mode === 'angle' ? size * Math.tan(f.angle * Math.PI / 180) : size;
        [ds, dw] = (flip ? fB : fA) === rim.plane ? [size, other] : [other, size];
      }
      rims.push({ sh, ds, dw, size, face: rim.plane.name });
      const at = (rho, z) => V.add(sh.c, V.add(V.mul(sh.phase, rho), V.mul(sh.n, z)));
      if (kind === 'fillet') ctx.edgeSurfs.push(MF.torus(`${f.id}.blend:${k}`, at(0, sh.uz * size), sh.n, sh.R + sh.ur * size, size));   // i18n-ignore: a face name (identifier)
      else ctx.edgeSurfs.push(MF.cone(`${f.id}.bevel:${k}`, at(0, (sh.R + sh.ur * ds) * sh.ur * sh.uz * dw / ds), V.mul(sh.n, -sh.ur * sh.uz), ds / dw));   // i18n-ignore: a face name (identifier)
      const section = rimSection(sh, ds, dw, kind === 'fillet' ? rimArc(sh, size, seg) : [], seg);
      // a size past the room is refused below (checkRimFits); nothing is turned across the axis
      let ring;
      if (sh.partial) {
        const g = sweptSection(sh, section, ctx.M.triangulate);
        ring = ctx.T(new ctx.M.Manifold(new ctx.M.Mesh({ numProp: 3, vertProperties: g.vertProperties, triVerts: g.triVerts })));
      } else ring = ctx.T(ctx.T(ctx.T(new ctx.M.CrossSection([section.map(([x, z]) => [Math.max(0, x), z])], 'Positive')).revolve(seg)).transform(V.basisMatrix(sh.phase, V.cross(sh.n, sh.phase), sh.n, sh.c)));
      (sh.uz < 0 ? cut : fill).push(ring);
      return;
    }
    if (e.type !== 'line' || fA?.type !== 'plane' || fB?.type !== 'plane') fail(byWidth ? t('model.fillet.width_straight') : t('kernel.mesh.fillet_straight', { what: FEATURE_LABELS[kind] }));
    if (byWidth) {
      try { size = filletRadiusForWidth(f.w, faceAngle(fA.n, fB.n), k + 1); } catch (err) { fail(err.message); }
      if (seed) radii.push({ k, r: size });
    }
    const a = e.a, d = V.norm(V.sub(e.b, e.a)), L = V.len(V.sub(e.b, e.a)), O = a;
    ends.push(e.a, e.b);
    const sideA = piecesAt(fA, a, d, L), sideB = piecesAt(fB, a, d, L);
    // a direction in each face, square to the edge, pointing into that face (from a triangle of the face along the edge)
    const into = (pieces, n) => {
      let u = V.norm(V.cross(d, n));
      const tol = 1e-5 * Math.max(1, L);
      for (let ti = 0; ti < I.length / 3; ti++) {
        if (!pieces.has(B.triFace[ti])) continue;
        const vs = [0, 1, 2].map((q) => pt(I[ti * 3 + q]));
        const off = vs.map((v) => { const w = V.sub(v, a); return V.len(V.sub(w, V.mul(d, V.dot(w, d)))); });
        if (off.filter((x) => x <= tol).length !== 2) continue;
        const far = vs[off.findIndex((x) => x > tol)];
        if (V.dot(V.sub(far, a), u) < 0) u = V.mul(u, -1);
        return u;
      }
      fail(t('kernel.mesh.fillet_straight', { what: FEATURE_LABELS[kind] }));
    };
    const nA = fA.n, nB = fB.n, uA = into(sideA, nA), uB = into(sideB, nB);
    const convex = V.dot(uA, nB) < 0;
    const s = convex ? -1 : 1;   // the arc's centre: inside the material on a convex edge, outside on a concave one
    let tA, tB, arc = [];
    if (kind === 'fillet') {
      // the centre is size from both faces: tangent points sA, sB from the corner along each face
      const k1 = 1 - V.dot(nA, nB), sA = (s * size * k1) / V.dot(uA, nB), sB = (s * size * k1) / V.dot(uB, nA);
      if (!(sA > 0 && sB > 0) || sA > L * 1e3) fail(t('model.brep.round_no_fit', { size: size }));
      // 0.14 FX.893: the round touches each face at a line sA / sB from the edge; a face that is not that wide cannot hold it, and
      // cutting anyway shaves a lens off the plate (a 100 mm round on a corner of a 60 mm wide plate left a valid solid 28 % smaller)
      const reachA = faceReach(sideA, uA, a), reachB = faceReach(sideB, uB, a), tolR = 1 + 1e-9;
      const shortA = sA > reachA * tolR, shortB = sB > reachB * tolR;
      const keepable = shortA !== shortB && (shortA ? sideA : sideB).size === 1;   // MW.895: exactly one face too narrow
      let kept = null;
      if (f.keep === true && shortA !== shortB) kept = keepFarEdge({ a, d, L, O, size, s, sideS: shortA ? sideA : sideB, sideW: shortA ? sideB : sideA, fS: shortA ? fA : fB, fW: shortA ? fB : fA, uS: shortA ? uA : uB, uW: shortA ? uB : uA, nS: shortA ? nA : nB, nW: shortA ? nB : nA, reachS: shortA ? reachA : reachB, reachW: shortA ? reachB : reachA, convex, seg, ctx, work, B, ei });
      if (kept) {
        fits.push({ face: kept.fW.name, a, u: kept.uW, s: kept.x, reach: kept.reachW, size }, { face: kept.fS.name, a, u: kept.uS, s: kept.reachS, reach: kept.reachS, size });
        ctx.edgeSurfs.push(MF.cylinder(`${f.id}.blend:${k}`, kept.c, d, size));   // i18n-ignore: a face name (identifier)
        (convex ? cut : fill).push(kept.prism);
        return;
      }
      if (f.keep === true && shortA && shortB) fail(t('kernel.mesh.keep_both'));
      fits.push({ face: fA.name, a, u: uA, s: sA, reach: reachA, size, keepable }, { face: fB.name, a, u: uB, s: sB, reach: reachB, size, keepable });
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
      const [fa, ua, fb, ub] = (flip ? [fB, uB, fA, uA] : [fA, uA, fB, uB]);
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
  checkRimFits(rims, fits, FEATURE_LABELS[kind]);
  if (kind === 'fillet') checkRoundFits(fits);
  const tools = [];
  if (cut.length) tools.push({ m: cut.length === 1 ? cut[0] : ctx.T(ctx.M.Manifold.union(cut)), op: 'cut' });
  if (fill.length) tools.push({ m: fill.length === 1 ? fill[0] : ctx.T(ctx.M.Manifold.union(fill)), op: 'add' });
  // two picked edges meeting at a corner are mitred there (an exact kernel would blend them): only then is it said
  const tolE = 1e-6 * Math.max(1, ...ends.map((p) => V.len(p)));
  // (pieces running on into each other are one edge, not two meeting)
  const along = (i) => V.norm(V.sub(ends[i | 1], ends[i & ~1]));
  const meet = ends.some((p, i) => ends.some((q, j) => j > i && (j >> 1) !== (i >> 1) && V.len(V.sub(p, q)) <= tolE && Math.abs(V.dot(along(i), along(j))) < 1 - 1e-7));
  return { tools, ...(meet ? { warning: t('kernel.mesh.fillet_approx', { what: FEATURE_LABELS[kind] }) } : {}), ...(byWidth ? { radii } : {}) };
}

/**
 * MW.769: the Corner chamfer: each picked corner (corner-cut.js) is cut off by a flat face through a point back along each of
 * its three edges, all measured on the body before this feature. Faces are `<feature>.bevel:<k>`, k = the corner's place in the list.
 */
function cornerTools(f, ctx) {
  const dist = cornerDistances(f);
  if (!dist.every((d) => d > 0)) fail(t('model.brep.distance_positive'));
  if (!f.corners?.length) fail(t('model.corner.pick'));
  const B = bodyFaces(ctx), points = cornerPoints(B.edges);
  const tools = [], out = [], used = new Map(), done = new Set();
  const mm = (v) => String(+v.toFixed(3));
  f.corners.forEach((ref, k) => {
    const n = k + 1, v = findCornerPoint(points, ref);
    if (!v) fail(t('model.corner.gone', { n }));
    if (done.has(v)) return;
    done.add(v);
    const c = cornerShape(B, v);
    if (c.error) fail(t('model.corner.' + c.error, { n }));
    c.edges.forEach((x, i) => {
      const before = used.get(x.ei) || 0;   // two cut corners at the two ends of one edge share its length
      if (dist[i] + before > x.len * (1 + 1e-9)) fail(t(before ? 'model.corner.too_long_two' : 'model.corner.too_long', { n, d: mm(dist[i]), edge: i + 1, len: mm(x.len) }));
      used.set(x.ei, before + dist[i]);
    });
    const { q, points: hull } = cornerTool(c, dist);
    ctx.edgeSurfs.push(MF.plane(`${f.id}.bevel:${k}`, V.cross(V.sub(q[1], q[0]), V.sub(q[2], q[0])), q[0]));   // i18n-ignore: a face name (identifier)
    tools.push(ctx.T(ctx.M.Manifold.hull(hull)));
    out.push({ k, p: c.p, edges: c.edges.map((x, i) => ({ u: x.u, d: dist[i] })) });
  });
  return { tools: [{ m: tools.length === 1 ? tools[0] : ctx.T(ctx.M.Manifold.union(tools)), op: 'cut' }], corners: out };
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
  if (!f.faces.length && !hasRules(f)) fail(t('model.brep.shell_pick_faces'));
  const B = bodyFaces(ctx);
  const f0walls = f.walls;
  f = ruled(f, B);   // 0.14 MW.309
  const open = f.faces.map((ref) => {
    const i = findFace(B.faces, ref);
    if (i < 0) fail(t('model.brep.shell_face_gone', { face: ref.name }));
    if (B.faces[i].type !== 'plane') fail(t('kernel.mesh.shell_flat'));
    return B.faces[i];
  });
  // 0.15 MW.820: this kernel opens through the whole of a flat side: one half of a split face alone would open the other half too
  for (const fc of open) if (fc.split && B.faces.some((o) => o.split && !open.includes(o) && o.type === 'plane' && V.dot(o.n, fc.n) > 1 - 1e-6 && Math.abs(V.dot(V.sub(o.at, fc.at), fc.n)) < 1e-4)) fail(t('splitface.err.shell', { face: fc.name }));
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
  const wallNotes = [];
  const walls = shellWalls(f0walls, f, B, open, ctx, wallNotes);   // 0.15 MW.894: picked flat faces with a wall thickness of their own
  if (walls.length) {
    // thicker walls first (the hollow, moved back and cut with itself), then thinner ones (the hollow swept out towards the face), then the open faces below
    const bar = (n, len) => { const x = V.norm(V.cross(n, Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])); return ctx.T(ctx.T(M.Manifold.cube([1e-7 * th, 1e-7 * th, len], true)).transform(V.basisMatrix(x, V.cross(n, x), n, V.mul(n, len / 2)))); };
    for (const w of walls) if (w.t > th) hollow = ctx.T(hollow.intersect(ctx.T(hollow.translate(V.mul(w.fc.n, -(w.t - th))))));
    for (const w of walls) if (w.t < th) hollow = ctx.T(hollow.add(ctx.T(hollow.minkowskiSum(bar(w.fc.n, th - w.t)))));
    if (hollow.isEmpty()) fail(t('kernel.mesh.shell_wall_empty'));
    shellWallCheck(walls, B, open, hollow, th, ctx);
  }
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
    if (fc.type === 'plane') { moved.push(MF.plane(nm, fc.n, V.add(fc.o, V.mul(fc.n, s * (walls.find((w) => w.fc === fc)?.t ?? th))))); kept.push(MF.plane(fc.name, fc.n, fc.o)); }
    else if (fc.type === 'cylinder') {
      moved.push(MF.cylinder(nm, fc.axis.o, fc.axis.d, fc.r + th), MF.cylinder(nm, fc.axis.o, fc.axis.d, Math.max(1e-9, fc.r - th)));
      kept.push(MF.cylinder(fc.name, fc.axis.o, fc.axis.d, fc.r));
    }
  }
  // outward: the dilated body, then the original (opened) taken out of it, its faces keeping their names; inward: the hollow cut
  if (f.outward) return { tools: [{ m: off, op: 'add', surfs: moved }, { m: hollow, op: 'cut', surfs: kept }] };
  return { tools: [{ m: hollow, op: 'cut', surfs: moved }], ...(wallNotes.length ? { warning: wallNotes.join(' ') } : {}) };
}

/**
 * 0.15 MW.894: the picked flat faces of a Shell that have a wall thickness of their own (inward only). → [{ fc, t }] for the entries that differ
 * from the base thickness; refused in words: a curved face, Outward, a face also opened, a face gone. An entry whose face a face rule has opened
 * is dropped, with a note.
 */
function shellWalls(list, f, B, open, ctx, notes) {
  if (!Array.isArray(list) || !list.length) return [];
  if (f.outward) fail(t('kernel.mesh.shell_wall_outward'));
  const out = [], seen = new Set();
  for (const w of list) {
    const i = findFace(B.faces, w);
    if (i < 0) fail(t('model.brep.shell_face_gone', { face: w.name }));
    const fc = B.faces[i];
    if (open.includes(fc)) { notes.push(t('kernel.mesh.shell_wall_opened', { face: fc.name })); continue; }
    if (fc.type !== 'plane') fail(t('kernel.mesh.shell_wall_flat', { face: fc.name }));
    if (seen.has(fc)) fail(t('kernel.mesh.shell_wall_twice', { face: fc.name }));
    seen.add(fc);
    if (!(w.t > 0)) fail(t('model.brep.wall_positive'));
    if (w.t > f.t * (1 + 1e-12) || w.t < f.t * (1 - 1e-12)) out.push({ fc, t: w.t });
  }
  return out;
}

/**
 * After the wall moves: no other flat face of the body may have the hollow nearer to it than its own thickness (a thinner wall's sweep can
 * reach through a step to a face looking the same way). Measured as the hollow's volume inside a prism on each face, as deep as that
 * face's thickness less a hair. → fails naming the face.
 */
function shellWallCheck(walls, B, open, hollow, th, ctx) {
  const P = B.mesh.positions, I = B.mesh.indices, hair = 1e-3 * th + 1e-6;
  B.faces.forEach((fc, gi) => {
    if (fc.type !== 'plane' || !fc.name || open.includes(fc)) return;
    const own = walls.find((w) => w.fc === fc), tg = (own ? own.t : th) - hair;
    if (!(tg > 0)) return;
    const n = fc.n, x = V.norm(V.cross(n, Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), y = V.cross(n, x);
    const polys = [];
    for (let ti = 0; ti < I.length / 3; ti++) {
      if (B.triFace[ti] !== gi) continue;
      const q = [0, 1, 2].map((j) => { const p = V.sub([P[I[ti * 3 + j] * 3], P[I[ti * 3 + j] * 3 + 1], P[I[ti * 3 + j] * 3 + 2]], fc.o); return [V.dot(p, x), V.dot(p, y)]; });
      const area = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1]);
      if (Math.abs(area) < 1e-12) continue;
      polys.push(area > 0 ? q : [q[0], q[2], q[1]]);
    }
    if (!polys.length) return;
    // shrink the footprint's reach by the hair so a wall meeting this face's edge at exactly its own thickness does not count
    const prism = ctx.T(ctx.T(ctx.T(new ctx.M.CrossSection(polys, 'Positive')).extrude(tg)).transform(V.basisMatrix(x, y, n, V.sub(fc.o, V.mul(n, tg)))));
    const hit = ctx.T(hollow.intersect(prism));
    if (hit.volume() > 1e-4 + 1e-6 * prism.volume()) fail(t('kernel.mesh.shell_wall_thins', { face: fc.name }));
  });
}

/**
 * 0.14 MW.355: draft of a cylinder or cone whose axis lies along the pull (the mesh kernel). Radius at height u above the neutral
 * plane (along the pull) becomes r0 − out·u·tan(a), r0 the radius where the face meets the neutral plane (out = +1 for a boss,
 * −1 for a hole), so a positive angle leans the wall inward along the pull, as flat faces do. What changes is the ring between
 * the old and the new wall over the face's reach: shrunk part = frustum(old wall, a hair outside) minus frustum(new wall),
 * grown part = frustum(new wall) minus frustum(old wall, a hair inside); the neighbouring caps follow because the rim moves.
 * The hair is a little more than the facets' sag, so no sliver of the old facets stays.
 */
function draftRound(fc, fi, ref, name, { B, ctx, neutral, pull, a }) {
  const P = B.mesh.positions, I = B.mesh.indices, d = V.norm(fc.axis.d), along = V.dot(d, pull);
  if (Math.abs(along) < Math.cos(0.5 * Math.PI / 180)) fail(t('kernel.mesh.draft_round_axis', { face: ref.name }));
  const apex = fc.type === 'cone', k = fc.surf?.k;
  // the face's reach along the pull, and which side is material (the triangles' normals point out of it)
  let u0 = Infinity, u1 = -Infinity, out = 0, rmin = Infinity, rmax = 0;
  const A = fc.axis.o, angs = [];
  const X = V.norm(Math.abs(pull[0]) < 0.9 ? V.cross(pull, [1, 0, 0]) : V.cross(pull, [0, 1, 0])), Y = V.cross(pull, X);
  for (let ti = 0; ti < I.length / 3; ti++) {
    if (B.triFace[ti] !== fi) continue;
    const q = [0, 1, 2].map((j) => [P[I[ti * 3 + j] * 3], P[I[ti * 3 + j] * 3 + 1], P[I[ti * 3 + j] * 3 + 2]]);
    for (const p of q) {
      const u = V.dot(V.sub(p, neutral.o), pull); u0 = Math.min(u0, u); u1 = Math.max(u1, u);
      const w = V.sub(p, A), rad = V.len(V.sub(w, V.mul(d, V.dot(w, d)))); rmin = Math.min(rmin, rad); rmax = Math.max(rmax, rad);
      angs.push(Math.atan2(V.dot(w, Y), V.dot(w, X)));
    }
    const c = V.mul(V.add(V.add(q[0], q[1]), q[2]), 1 / 3), nn = V.cross(V.sub(q[1], q[0]), V.sub(q[2], q[0])), v = V.sub(c, A), rd = V.sub(v, V.mul(d, V.dot(v, d)));
    out += V.dot(nn, rd) / Math.max(1e-30, V.len(rd));
  }
  if (!(u1 > u0)) fail(t('model.brep_design.draft_failed'));
  const sOut = out > 0 ? 1 : -1, tan = Math.tan(a);
  // old radius as a line in u (u = 0 on the neutral plane); a cylinder is flat, a cone slopes
  const foot = V.add(A, V.mul(d, V.dot(V.sub(neutral.o, A), pull) / along));   // the axis at the neutral plane (axis along the pull)
  const rOld = (u) => (apex ? Math.abs(k * V.dot(V.sub(V.add(foot, V.mul(pull, u)), A), d)) : fc.r);
  const r0 = rOld(0), rNew = (u) => r0 - sOut * u * tan;
  if (!(r0 > 0 && rNew(u0) > 1e-6 * r0 && rNew(u1) > 1e-6 * r0)) fail(t('kernel.mesh.draft_round_cross', { face: ref.name }));
  const res = Math.max(48, ctx.part.resolution || 64), hair = Math.max(rmax, r0) * (2 * (1 / Math.cos(Math.PI / res) - 1) + 0.002) + 1e-9;
  // the face's angular reach about the axis: the whole turn, or the arc left when the widest gap between its vertices is taken out (a corner round)
  const sorted = [...new Set(angs.map((x) => Math.round(x * 1e6) / 1e6))].sort((p, q) => p - q);
  let gap = 0, gapAt = 0;
  sorted.forEach((x, i) => { const g = (i + 1 < sorted.length ? sorted[i + 1] : sorted[0] + 2 * Math.PI) - x; if (g > gap) { gap = g; gapAt = i; } });
  const partial = gap > 6 * Math.PI / res + 1e-6;
  let sector = null;
  if (partial) {
    const from = sorted[(gapAt + 1) % sorted.length], span = 2 * Math.PI - gap, R = 4 * Math.max(rmax, r0) + 10, steps = Math.max(2, Math.ceil(span / (Math.PI / 6)));
    const poly = [[0, 0]];
    for (let q = 0; q <= steps; q++) { const th = from + span * q / steps; poly.push([R * Math.cos(th) / Math.cos(span / steps / 2 * (q === 0 || q === steps ? 0 : 1)), R * Math.sin(th) / Math.cos(span / steps / 2 * (q === 0 || q === steps ? 0 : 1))]); }
    sector = ctx.T(ctx.T(ctx.T(new ctx.M.CrossSection([poly])).extrude(u1 - u0 + 2)).transform(V.basisMatrix(X, Y, pull, V.add(foot, V.mul(pull, u0 - 1)))));
  }
  const frust = (r) => {
    const pts = [[0, u0], [Math.max(r(u0), 1e-9), u0], [Math.max(r(u1), 1e-9), u1], [0, u1]];
    return ctx.T(ctx.T(ctx.T(new ctx.M.CrossSection([pts])).revolve(res)).transform(V.basisMatrix(X, Y, pull, foot)));
  };
  const sub = (p, q) => { const m = ctx.T(p.subtract(q)); return m.isEmpty() ? null : m; };
  const old = (h) => (u) => rOld(u) + h, nw = (u) => rNew(u);
  let shrunk = sub(frust(old(hair)), frust(nw)), grown = sub(frust(nw), frust(old(-hair)));
  if (sector) { const clip = (m) => (m ? sub(m, ctx.T(m.subtract(sector))) : null); shrunk = clip(shrunk); grown = clip(grown); }   // only the arc this face covers
  // on a boss the shrunk part is material taken away; on a hole it is material added (the hole narrows), and the other way about
  const cut = sOut > 0 ? shrunk : grown, add = sOut > 0 ? grown : shrunk;
  // the new wall as a cone: apex where the radius reaches zero, opening towards the larger radius
  const slope = -sOut * tan, uApex = -r0 / slope, open = slope > 0 ? pull : V.mul(pull, -1);
  return { cut, add, surf: MF.cone(name, V.add(foot, V.mul(pull, uApex)), open, Math.abs(slope)) };
}

/**
 * 0.14 MW.355: the faces a Draft takes with the picked ones when Tangent chain is on: walls (flat faces not facing along the pull,
 * cylinders and cones whose axis is along it) that meet a face already in the chain smoothly (the facets across the shared edge
 * differ by less than a facet's own turn). Caps, floors and round faces on other axes stop the chain. → face indices to add.
 */
function tangentChain(B, start, pull, res) {
  const I = B.mesh.indices, P = B.mesh.positions, nt = I.length / 3, tol = Math.cos(Math.max(8, 270 / Math.max(res, 8)) * Math.PI / 180);
  const triN = (ti) => { const g = (k) => [P[I[ti * 3 + k] * 3], P[I[ti * 3 + k] * 3 + 1], P[I[ti * 3 + k] * 3 + 2]]; return V.norm(V.cross(V.sub(g(1), g(0)), V.sub(g(2), g(0)))); };
  const wall = (fc) => (fc.type === 'plane' ? Math.abs(V.dot(fc.n, pull)) < 0.7 : (fc.type === 'cylinder' || fc.type === 'cone') && Math.abs(V.dot(V.norm(fc.axis.d), pull)) > Math.cos(0.5 * Math.PI / 180));
  const edges = new Map();
  for (let ti = 0; ti < nt; ti++) for (let k = 0; k < 3; k++) {
    const u = I[ti * 3 + k], v = I[ti * 3 + (k + 1) % 3], key = u < v ? u * 4294967296 + v : v * 4294967296 + u;
    const l = edges.get(key); if (l) l.push(ti); else edges.set(key, [ti]);
  }
  const nb = new Map();
  const link = (a, b) => { if (!nb.has(a)) nb.set(a, new Set()); nb.get(a).add(b); };
  for (const tris of edges.values()) {
    if (tris.length !== 2) continue;
    const fa = B.triFace[tris[0]], fb = B.triFace[tris[1]];
    if (fa < 0 || fb < 0 || fa === fb) continue;
    if (V.dot(triN(tris[0]), triN(tris[1])) >= tol) { link(fa, fb); link(fb, fa); }
  }
  const seen = new Set(start), out = [], todo = [...start];
  while (todo.length) {
    const a = todo.shift();
    for (const b of nb.get(a) || []) if (!seen.has(b) && wall(B.faces[b])) { seen.add(b); out.push(b); todo.push(b); }
  }
  return out;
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
  if (f.kind === 'under') return draftUnder(f, ctx, { B, neutral, pull, fail });   // 0.16 MW.1737: Fill under round sides
  const bb = ctx.body.boundingBox(), size = Math.max(1, V.len(V.sub([...bb.max], [...bb.min])));
  const a = f.angle * Math.PI / 180, cuts = [], adds = [], surfs = [], seen = new Set();
  // 0.14 MW.355: Tangent chain: every wall that meets a picked one smoothly joins it (picked faces first, then what they pull in)
  const picks = [];
  f.faces.forEach((ref) => {
    const fi = findFace(B.faces, ref);
    if (fi < 0) fail(t('model.brep_design.draft_face_gone', { face: ref.name }));
    if (!picks.some((q) => q.fi === fi)) picks.push({ ref, fi });
  });
  if (f.chain) for (const fi of tangentChain(B, picks.map((q) => q.fi), pull, ctx.part.resolution || 64)) if (!picks.some((q) => q.fi === fi)) picks.push({ ref: { name: B.faces[fi].name }, fi });
  picks.forEach(({ ref, fi }, i) => {
    if (seen.has(fi)) return;
    seen.add(fi);
    const fc = B.faces[fi];
    if (fc.type === 'cylinder' || fc.type === 'cone') {   // 0.14 MW.355: round walls become cones
      const r = draftRound(fc, fi, ref, `${f.id}.draft:${i}`, { B, ctx, neutral, pull, a });   // i18n-ignore: a face name (identifier)
      if (r.cut) cuts.push(r.cut);
      if (r.add) adds.push(r.add);
      surfs.push(r.surf);
      return;
    }
    if (fc.type !== 'plane') fail(t(fc.type === 'sphere' || fc.type === 'torus' ? 'kernel.mesh.draft_round_kind' : 'kernel.mesh.draft_flat', { face: ref.name }));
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
    const fit = resolveSize(f, 2 * r, external);
    if (fit.error) fail(fit.error);
    const size = fit.size, starts = startsOf(f);
    const g = threadDims(f.form, size, external);   // a tapered thread: the diameters at its start
    if (!leadOk(g.d, g.p * starts)) fail(t('thread.err.lead_steep', { lead: fmtMm(g.p * starts), d: fmtMm(g.d), max: fmtMm(maxLead(g.d)) }));   // 0.16 MW.1105: 45° at the outside diameter
    if (f.size !== 'auto' && !CUSTOM_FORMS.includes(f.form)) {
      // a size that does not fit the face: said, built anyway (the thread is cut to the face)
      const want = external ? g.d : g.d1;
      if (Math.abs(2 * r - want) > 0.12 * want) warnings.push(t(external ? 'thread.warn.shaft' : 'thread.warn.bore', { d: fmtMm(2 * r), size, want: fmtMm(want) }));
    }
    // 0.15 MW.665: a filter size is named by its outer diameter, so a bore drawn at that diameter is easily made: said
    if (f.form === 'photo' && f.modelled && !external && 2 * r > (g.d + g.d1) / 2) warnings.push(t('thread.warn.photo_bore', { d: fmtMm(2 * r), size, want: fmtMm(g.d1) }));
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
    const wholeFace = len >= full - 1e-6;
    // 0.14 MW.412: a relief groove takes the last `width` of the run; the thread is that much shorter and ends at it
    let relief = null;
    if (f.relief) { relief = reliefSpec(f, g, external, r, full, len); if (relief.error) fail(relief.error); }
    const reliefStart = relief ? reliefSpec({ ...f, relief: {} }, g, external, r, full, len) : null;
    const run = len;
    if (relief) len -= relief.width;
    const ext0 = startOpen ? g.p : 0, ext1 = endOpen && wholeFace && !relief ? g.p : 0;
    const c = f.modelled ? f.clearance ?? DEFAULT_CLEARANCE : 0;
    const cls = classWanted(f, size, external);   // 0.16 MW.1135: made at the middle of its tolerance class (null: the basic profile)
    const through = !external && open0 && open1 && wholeFace && !relief;
    list.push({ external, name: threadName(f.form, size, external), hand: f.hand === 'left' ? 'left' : 'right', modelled: !!f.modelled, starts, face: r, bore: full, open: open0 && open1,   // Inspect holes (hole-inspect.js)
      o: origin, d: dz, r: external ? g.d1 / 2 : g.d / 2, r0: Math.min(g.d1 / 2, r), r1: Math.max(g.d / 2, external ? r : 0), depth: len, pitch: g.p, minor: g.d1, major: g.d,
      ...(relief ? { relief: { at: len, width: relief.width, r: relief.radius, dia: relief.dia, ...(reliefStart.error ? {} : { start: reliefStart }) } } : {}),
      callout: threadCallout(f.form, size, { external, length: len, through, modelled: f.modelled, hand: f.hand, starts, relief, toClass: cls }) });
    const X = V.norm(Math.abs(dz[0]) < 0.9 ? V.cross(dz, [1, 0, 0]) : V.cross(dz, [0, 1, 0])), Y = V.cross(dz, X), nm = (k) => `${f.id}.${k}:${i}`;   // i18n-ignore: face names (identifiers)
    if (relief) {
      // the ring, always (modelled or cosmetic); past an open end it carries on so the cut is clean
      const past = endOpen && wholeFace ? g.p : 0;
      const ring = reliefRing(ctx.M, ctx.T, { external, faceR: r, dia: relief.dia, radius: relief.radius, z0: len, z1: run + past, rounded1: !past, segments: res, faceSegments: ctx.part.resolution || 64 });
      const surfs = [MF.span(MF.cylinder(nm('relief'), origin, dz, relief.dia / 2), V.add(origin, V.mul(dz, len)), V.add(origin, V.mul(dz, run))),
        MF.within(MF.plane(nm('rwall'), dz, V.add(origin, V.mul(dz, len))), origin, dz, Math.max(r, relief.dia / 2) * 1.01 + 1e-3)];
      tools.push({ m: ctx.T(ring.transform(V.basisMatrix(X, Y, dz, origin))), op: 'cut', surfs });
    }
    if (!f.modelled) return;
    // a shaft's groove: a tube just outside the shaft's facets (a wider one leaves a ring on the shoulder it ends at)
    const local = threadTool(ctx.M, ctx.T, { form: f.form, size, external, len, clearance: c, hand: f.hand, segments: res, outer: (Math.max(r, g.d / 2) + 1e-4 * r) / Math.cos(Math.PI / res), ext0, ext1, face: { r, segments: ctx.part.resolution || 64 }, starts, cls });
    const m = ctx.T(local.transform(V.basisMatrix(X, Y, dz, origin)));
    const shift = external ? -c : c;
    const lean = [-ext0, len + ext1].map((z) => taperOf(f.form, external) * z);   // a tapered thread's radii over its run
    const cc = cls ? profileCorners(f.form, size, shift, external, cls)?.map((q) => q[1]) : null;   // a class moves the diameters: the thread's surface follows
    const surfs = [MF.thread(nm('thread'), origin, dz, (cc ? Math.min(...cc) : g.d1 / 2 + shift) + Math.min(...lean), (cc ? Math.max(...cc) : g.d / 2 + shift) + Math.max(...lean), -ext0, len + ext1)];
    if (!ext1 && !relief) surfs.push(MF.within(MF.plane(nm('tend'), dz, V.add(origin, V.mul(dz, len))), origin, dz, Math.max(r, g.d / 2) * 1.01 + 1e-3));
    tools.push({ m, op: 'cut', surfs });
  });
  // the callouts, one per size (a drawing note each)
  const callouts = [];
  for (const th of list) { const k = callouts.find((x) => x.callout === th.callout); if (k) k.count++; else callouts.push({ callout: th.callout, count: 1 }); }
  ctx.threads.set(f.id, { callout: callouts[0].callout, callouts, modelled: !!f.modelled, list });
  return { tools, ...(warnings.length ? { warning: warnings.join(' ') } : {}) };
}
const fmtMm = (v) => String(+Number(v).toFixed(2));

/** A nut pocket's hexagon about (x, y) in the sketch's plane, counter-clockwise: nutAF across the flats, a corner at `turn`. */
const hexPocket = (f, x, y) => Array.from({ length: 6 }, (_, k) => {
  const a = (f.turn + 60 * k) * Math.PI / 180, R = f.nutAF / Math.sqrt(3);
  return [x + R * Math.cos(a), y + R * Math.sin(a)];
});

const FEATURES = {
  draft(f, ctx) { return draftTools(f, ctx); },
  shell(f, ctx) { return shellTools(f, ctx); },
  fillet(f, ctx) {
    ctx.edgeSurfs = [];
    if (Array.isArray(f.full)) {   // MW.891: a Full round
      if (!ctx.body) fail(t('model.brep.no_body_round'));
      const out = fullRoundTools(f, ctx, { B: bodyFaces(ctx), findFace, fail, t, MF });
      for (const tl of out.tools) tl.surfs = ctx.edgeSurfs;
      return out;
    }
    const out = edgeTools(f, ctx, 'fillet'); for (const tl of out.tools) tl.surfs = ctx.edgeSurfs; return out; },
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
    // 0.14 MW.360: reference planes, axes and points, and the cuts and outlines of the body as it stands
    if (followsMore(f.sketch)) {
      const was = JSON.stringify(f.sketch);
      lost += followRefs(f.sketch, frame, ctx.refGeom).lost.length;
      if (ctx.meshNow) lost += followGroups(f.sketch, frame, ctx.meshNow()).lost.length;   // no facets to read from: nothing is judged
      solveSketch(f.sketch);
      if (JSON.stringify(f.sketch) !== was) ctx.followed?.set(f.id, f.sketch);
    }
    if (followSpots(f.sketch, frame, ctx.refGeom)) ctx.followed?.set(f.id, f.sketch);   // 0.14 MW.270: points that follow a named spot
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
    let { sk, frame: sketchFrame } = sketchOf(ctx, f.sketch);
    if (f.picture) ({ f, sk } = picturedFeature(ctx.part, f, sk, fail));   // 0.15 MW.690: a picture parameter's drawing in the sketch's box
    ({ f, sk } = thinFeature(f, sk, fail));   // MW.168: Thin wall builds from the wall's own outlines
    // MW.6: the start plane (the sketch plane, an offset from it, or a face); everything below is measured from it
    const frame = startFrame(f, sketchFrame, { fail, resolvePlane, ctx, run: (f.op === 'cut' ? -1 : 1) * (f.reverse ? -1 : 1) });
    const pr = profile(sk, ctx.part.resolution);
    if (pr.error) fail(pr.error);
    if (!pr.loops.length) fail(t('model.kernel.no_profile_extrude'));
    // MW.168: taper (the exact builder's rule; taper-mesh.js)
    // MW.341: a taper goes with Mid-plane and with a second direction: two tapered halves from the sketch plane (below)
    const upTo = ['upto', 'next', 'vertex', 'offset'].includes(f.end);
    if (upTo && f.two) fail(t('kernel.mesh.extrude_to_two'));
    // MW.226: a twist goes with a blind or a mid-plane depth, one direction
    if (f.twist && f.two) fail(t('model.twist.two'));
    if (f.twist && f.end !== 'blind' && f.end !== 'mid') fail(t('model.twist.end'));
    if (f.twist && f.op === 'cut' && !f.regions?.length && (withDerived(sk).texts || []).some((r) => r.stencil?.height)) fail(t('model.twist.stencil'));
    let loops = pr.loops;
    if (f.regions?.length) loops = regionsAt(pr.loops.map((poly) => ({ poly })), f.regions, fail).flatMap((g) => [g.outer, ...g.holes]).map((i) => pr.loops[i]);
    const cs = crossSection(ctx, loops);
    const sign = (f.op === 'cut' ? -1 : 1) * (f.reverse ? -1 : 1);
    // 0.14 MW.549: Direction: Along a line. The solid is the straight prism sheared about the start plane (extrude-dir.js); a depth
    // along the line is a height of depth · cos(angle to the sketch normal), a depth "square to the sketch" is the height itself.
    let lean = null;
    if (f.dir) {
      if (f.twist) fail(t('model.extrude_dir.twist'));
      if (f.taper) fail(t('model.extrude_dir.taper'));
      lean = leanOf(extrudeDirOf(f, ctx), frame.n);
      if (lean.why) fail(t(lean.why));
    }
    const kd = lean && !f.depthSq ? lean.cos : 1;
    let h = f.depth * kd, z0, clip = null, zs, ze;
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
      // MW.1073: along a line the outline point climbs along n + s per unit of height (sign flips it for a cut); the height at a plane is the same t
      const w = lean ? V.mul(V.add(frame.n, lean.s), sign) : u;
      const polyPts = loops.flat().map((p) => V.toWorld(frame, p[0], p[1]));
      let b = 0;
      const toPlane = (o, n, which) => {
        const un = V.dot(w, n);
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
        if (f.end === 'offset') { const side = Math.sign(V.dot(w, tp.n)) || 1; o = V.sub(tp.o, V.mul(tp.n, side * f.offset)); }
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
        let probe = ctx.T(ctx.T(ctx.T(cs.extrude(far)).translate([0, 0, sign > 0 ? 0 : -far])).transform(V.frameMatrix(frame)));
        if (lean) probe = ctx.T(probe.transform(shearMatrix(frame, lean.s)));   // MW.1073: the long prism leans too
        probe = ctx.T(probe.asOriginal());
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
        if (!face) fail(t(lean ? 'model.extrude_dir.end_curved' : 'model.brep_design.next_curved'));
        toPlane(face.o, face.n, 'next');
      }
      if (!(b > 0)) fail(t('model.brep.depth_positive'));
      if (clip && f.taper) {
        // MW.168: the long tapered prism reaches only just past the slanted face (a longer one could fold where the part would not)
        const un = V.dot(u, clip.n), groups = taperLoops(sk, f.regions, fail), tn = Math.tan(f.taper * Math.PI / 180);
        const reach = (w) => Math.max(...taperPoints(groups, w, tn, ctx.part.resolution, fail).map((p) => V.dot(V.sub(clip.o, V.toWorld(frame, p[0], p[1])), clip.n) / un));
        let far = reach(0);
        for (let i = 0; i < 12 && f.taper < 0; i++) far = Math.max(far, reach(far * 1.001 + 1e-3));
        b = far * 1.001 + 1e-3;
      }
      h = b; z0 = sign > 0 ? 0 : -b; zs = 0; ze = sign * b;
      if (clip) { zs = 0; ze = null; }
    } else {
      if (f.two && f.end === 'blind') { h = (f.depth + f.depth2) * kd; z0 = sign > 0 ? -f.depth2 * kd : -f.depth * kd; }
      else if (f.end === 'blind') z0 = sign > 0 ? 0 : -h;
      else if (f.end === 'mid') z0 = -h / 2;
      else {
        if (f.op !== 'cut') fail(t('model.kernel.through_all_cuts'));
        const rg = bodyRange(ctx, frame);
        if (!rg) fail(t('model.kernel.nothing_to_cut'));
        const margin = 1 + 0.01 * (rg[1] - rg[0]);   // heights are along the sketch normal, so the body's range along it clears the part for any lean
        if (sign > 0) { if (rg[1] <= 1e-9) fail(t('model.kernel.nothing_to_cut_side')); z0 = 0; h = rg[1] + margin; }
        else { if (rg[0] >= -1e-9) fail(t('model.kernel.nothing_to_cut_side')); h = -rg[0] + margin; z0 = -h; }
      }
      zs = z0; ze = z0 + h;
    }
    if (!(h > 0)) fail(t('model.kernel.depth_zero'));
    // MW.341: with Mid-plane or a second direction the extrude is two halves from the sketch plane, each drawn in by its own angle
    const halves = (f.end === 'mid' || (f.two && f.end === 'blind')) && (f.taper || (f.two && f.taper2)) && !upTo;
    const tan1 = Math.tan((f.taper || 0) * Math.PI / 180), tan2 = Math.tan((f.end === 'mid' || f.taper2 == null ? f.taper || 0 : f.taper2) * Math.PI / 180);
    const d1 = f.end === 'mid' ? h / 2 : f.depth * kd, d2 = f.end === 'mid' ? h / 2 : f.depth2 * kd;
    const taper = f.taper || halves ? { groups: taperLoops(sk, f.regions, fail), tn: tan1 * sign, z0, h } : null;
    if (halves) taper.parts = [{ z0: sign > 0 ? 0 : -d1, h: d1, tn: tan1 * sign, kind: 'side' }, { z0: sign > 0 ? -d2 : 0, h: d2, tn: -tan2 * sign, kind: 'side2' }];   // i18n-ignore: face-name kinds
    // MW.226: a twisted extrude is its own mesh (twist-mesh.js); its sides are neither flat nor round, so none is offered to sketch on
    let tool = f.twist
      ? ctx.T(twistSolid(ctx.M, ctx.T, taper ? taper.groups : polyGroups(loops), { twist: f.twist, tn: taper ? (taper.parts ? tan1 : taper.tn) : 0, fold: !!taper?.parts, z0, h, segs: ctx.part.resolution, fail }).transform(V.frameMatrix(frame)))
      : taper?.parts
      ? ctx.T(ctx.T(ctx.M.Manifold.union(taper.parts.map((q) => ctx.T(taperSolid(ctx.M, ctx.T, taper.groups, { tn: q.tn, z0: q.z0, h: q.h, segs: ctx.part.resolution, fail }))))).transform(V.frameMatrix(frame)))
      : taper
      ? ctx.T(taperSolid(ctx.M, ctx.T, taper.groups, { tn: taper.tn, z0, h, segs: ctx.part.resolution, fail }).transform(V.frameMatrix(frame)))
      : ctx.T(ctx.T(ctx.T(cs.extrude(h)).translate([0, 0, z0])).transform(V.frameMatrix(frame)));
    // 0.13 MW.37: a stencil text with a bar height: the bridged outlines went through the whole depth above; the bars themselves
    // (strip ∩ letter) are cut from the sketch side down to depth − height, so each bar stays `height` tall at the far side
    if (f.op === 'cut' && !upTo && !f.two && !f.regions?.length) {
      let plate = h;
      if (f.end !== 'blind') { const rg = bodyRange(ctx, frame); if (rg) plate = sign > 0 ? rg[1] : -rg[0]; }
      for (const rec of withDerived(sk).texts || []) {   // 0.15 MW.713: block copies too
        const sr = rec.stencil?.height && stencilOf(rec);
        if (!sr || !sr.bars.length || !(plate - rec.stencil.height > 1e-9)) continue;
        const a = (rec.angle || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
        const barLoops = sr.bars.map((fl) => { const o = []; for (let i = 0; i + 1 < fl.length; i += 2) o.push([rec.x + fl[i] * ca - fl[i + 1] * sa, rec.y + fl[i] * sa + fl[i + 1] * ca]); return o; });
        const d = plate - rec.stencil.height, bz0 = sign > 0 ? 0 : -d;
        const part = ctx.T(ctx.T(ctx.T(crossSection(ctx, barLoops).extrude(d)).translate([0, 0, bz0])).transform(V.frameMatrix(frame)));
        tool = ctx.T(tool.add(part));
      }
    }
    if (lean) tool = ctx.T(tool.transform(shearMatrix(frame, lean.s)));   // 0.14 MW.549: after the stencil bars, so they lean with the rest
    // a slanted end: the long prism keeps the half space on the sketch's side of the plane
    if (clip) tool = ctx.T(tool.trimByPlane(V.mul(clip.n, -1), -V.dot(clip.n, clip.o)));
    // faces a sketch can sit on
    const cand = [];
    const at = (z) => V.add(frame.o, V.mul(frame.n, z));
    const atL = (z) => (lean ? V.add(at(z), V.mul(lean.s, z)) : at(z));   // a leaning cap: moved sideways by the shear
    const flip = f.op === 'cut' ? -1 : 1;
    if (upTo) {
      // start = the cap at the sketch, end = the face it stops at (the exact kernel's names)
      const u = V.mul(frame.n, sign);
      cand.push({ ref: { face: 'start' }, frame: V.frameFor(V.mul(u, -flip), frame.o) });
      cand.push({ ref: { face: 'end' }, frame: clip ? V.frameFor(V.mul(clip.n, flip), clip.o) : V.frameFor(V.mul(u, flip), atL(ze)) });
    } else {
      cand.push({ ref: { face: 'start' }, frame: V.frameFor(V.mul(frame.n, -flip), atL(zs)) });
      cand.push({ ref: { face: 'end' }, frame: V.frameFor(V.mul(frame.n, flip), atL(ze)) });
    }
    if (!taper && !f.twist && !lean) cand.push(...sideCandidates(sk, pr.loops, frame, pr.curves, f.op, sideNormal));   // a leaning side is not offered, as on the exact kernel
    ctx.candidates.set(f.id, cand);
    // its surfaces, named as brep.js names them (K.2b): the caps and one per profile curve
    const surfs = [MF.plane(`${f.id}.start`, frame.n, atL(zs)), clip ? MF.plane(`${f.id}.end`, clip.n, clip.o) : MF.plane(`${f.id}.end`, frame.n, atL(ze))];   // i18n-ignore: face names (identifiers)
    if (taper && !f.twist) for (const q of taper.parts || [taper]) surfs.push(...taperSurfs(taper.groups, frame, { id: f.id, tn: q.tn, z0: q.z0, h: q.h, kind: q.kind }, (id) => !!byId(sk, id)));
    for (const { id } of taper && !f.twist ? [] : pr.curves) {
      const e = byId(sk, id);
      if (!e) continue;
      const nm = `${f.id}.side:${id}`;   // i18n-ignore: a face name (identifier)
      if (f.twist || (lean && e.type !== 'line')) { surfs.push(MF.other(nm)); continue; }   // MW.226; a leaning round side is an elliptic cylinder
      if (e.type === 'line') {
        const a = V.toWorld(frame, ...pointXY(sk, e.p1)), b = V.toWorld(frame, ...pointXY(sk, e.p2));
        surfs.push(MF.span(MF.plane(nm, V.cross(V.sub(b, a), lean ? lean.d : frame.n), a), a, b));
      } else if (e.type === 'circle' || e.type === 'arc') {
        const c = V.toWorld(frame, ...pointXY(sk, e.c));
        const r = e.type === 'circle' ? e.r : V.len(V.sub(V.toWorld(frame, ...pointXY(sk, e.s)), c));
        surfs.push(MF.cylinder(nm, c, frame.n, r));
      } else surfs.push(MF.extruded(nm, frame.o, frame.x, frame.y, freeCurve(sk, e, ctx.part.resolution)));   // MW.944: a spline's side is a face
    }
    return { tools: [{ m: tool, op: f.op, surfs }] };
  },

  revolve(f, ctx) {
    let { sk, frame: sketchFrame } = sketchOf(ctx, f.sketch);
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
    if (f.thin) sk = thinFeature(f, skNoAxis, fail).sk;   // MW.168: the wall follows the drawn line, not the axis
    let pr = profile(f.thin ? sk : skNoAxis, ctx.part.resolution);
    if (pr.error && !axis.construction && !f.thin) pr = profile(sk, ctx.part.resolution);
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
    const spin = revolveSpin(f, { A, U: U3, N: N3, loops }, { fail, plane: (r) => resolvePlane(r, ctx), point: (r) => pointOf(r, ctx), mesh: () => ctx.meshNow() });
    const from = sweepStart(U3, N3, spin);   // reversed: the same sweep, started that far back
    const tool = ctx.T(ctx.T(cs.revolve(ctx.part.resolution, spin.angle)).transform(V.basisMatrix(from, V.cross(U3, from), U3, A)));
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
      if (e.type !== 'line') { surfs.push(MF.revolved(nm, A, U3, freeCurve(sk, e, ctx.part.resolution).map(rz))); continue; }   // MW.944: a spline's side is a face
      const [r1, z1] = rz(pointXY(sk, e.p1)), [r2, z2] = rz(pointXY(sk, e.p2));
      const eps = 1e-9 * scale;
      if (Math.abs(z2 - z1) <= eps) surfs.push(MF.plane(nm, U3, V.add(A, V.mul(U3, z1))));
      else if (Math.abs(r2 - r1) <= eps) { if (r1 > eps) surfs.push(MF.cylinder(nm, A, U3, r1)); }
      else {
        const slope = (r2 - r1) / (z2 - z1), za = z1 - r1 / slope;
        surfs.push(MF.cone(nm, V.add(A, V.mul(U3, za)), slope > 0 ? U3 : V.mul(U3, -1), Math.abs(slope)));
      }
    }
    if (Math.abs(spin.angle - 360) > 1e-9) {
      surfs.push(MF.plane(`${f.id}.start`, W3, A));   // i18n-ignore: a face name (identifier)
      surfs.push(MF.plane(`${f.id}.end`, V.applyMat(V.rotationAbout([0, 0, 0], U3, spin.back ? -spin.angle : spin.angle), W3), A));   // i18n-ignore: a face name (identifier)
    }
    return { tools: [{ m: tool, op: f.op, surfs }], ...(spin.found ? { spinAngle: spin.angle } : {}) };
  },

  hole(f0, ctx) {
    const f = holeMade(f0);   // 0.14 MW.552: a hole that follows the Print clearance is made larger
    const { sk, frame } = sketchOf(ctx, f.sketch);
    let pts = loosePoints(sk).filter((p) => !p.construction);
    if (!pts.length && !f.corners) fail(t('model.kernel.hole_points'));
    if (!(f.d > 0)) fail(t('model.kernel.hole_diameter_zero'));
    const thread = f.kind === 'tapped' ? holeThread(f.size) : null;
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
    const sink = f.kind === 'nut' ? f.nutSink || 0 : 0;   // 0.15 MW.741: how far below the face the pocket starts
    if (f.kind === 'nut') {   // 0.14 MW.159
      if (!(f.nutAF > f.d)) fail(t('model.kernel.nut_wider'));
      if (!(f.nutDepth > 0) || (!f.through && sink + f.nutDepth >= depth)) fail(t('model.kernel.nut_shallower'));
    }
    if (f.corners) {   // 0.15 MW.741: the positions come from the face's own rectangle, so they follow it when it changes size
      const mouth = Math.max(thread ? thread[0] : f.d, f.kind === 'cbore' ? f.cboreD : 0, f.kind === 'csink' ? f.csinkD : 0, f.kind === 'nut' ? 2 * f.nutAF / Math.sqrt(3) : 0) / 2;
      const four = fourCorners(ctx.hasBody() ? ctx.meshNow() : null, frame, f, mouth, pts[0] ? [pts[0].x, pts[0].y] : null);
      if (four.err) fail(t(...four.err));
      pts = four.points;
    }
    // 0.15 MW.741: the slot from a picked side face to each nut pocket; its flats run along the slot, so Turn gives way
    const slots = new Map();
    if (f.kind === 'nut' && f.nutSlot) {
      const face = resolvePlane(f.nutSlot, ctx), mesh = ctx.hasBody() ? ctx.meshNow() : null;
      for (const p of pts) {
        const s = slotPlan(mesh, face, V.toWorld(frame, p.x, p.y), V.mul(frame.n, sign), f);
        if (s.err) fail(t(...s.err));
        const e = [V.dot(s.e, frame.x), V.dot(s.e, frame.y)];
        slots.set(p.id, { e, len: s.len, turn: Math.atan2(e[1], e[0]) * 180 / Math.PI });
      }
    }
    const turnAt = (p) => slots.get(p.id)?.turn ?? f.turn;
    if (f.kind === 'rivetnut') { const bad = rivetProblem(f); if (bad) fail(t(...bad)); }   // 0.15 MW.734
    const res = ctx.part.resolution;
    const disk = (r, x, y) => ctx.T(new ctx.M.CrossSection([tessCircle([x, y], r, res)], 'Positive'));
    const parts = [];
    const hd = thread ? thread[2] : f.d;
    const shapeProb = holeShapeProblem(f0);   // 0.15 MW.649: the roof of a sideways hole (decided on the drawn size, cut at the made size)
    if (shapeProb) fail(t(shapeProb[0]));
    const shp = holeShapeAt(f0, frame, f0.d), roof = shp.shape === 'round' ? null : holeOutline(shp, hd, res);
    if (f.kind === 'csink' && !(f.csinkD > f.d)) fail(t('model.kernel.csink_wider'));
    const far = farApplies(f) ? farPlan(f, ctx, frame, sign, pts, hd, depth) : null;   // 0.14 MW.189
    // 0.14 MW.340: a taper narrows (+) or widens (−) a simple hole with depth; the diameter is the one at the face
    const tp = f.kind === 'simple' && f.taper ? Math.tan(f.taper * Math.PI / 180) : 0, rEnd = hd / 2 - depth * tp;
    if (tp && !(rEnd > 1e-3)) fail(t('model.kernel.taper_closes', { depth: +depth.toFixed(2), d: +hd.toFixed(3), angle: f.taper }));
    for (const p of pts) {
      const z0 = sign < 0 ? -depth : 0;
      if (tp) {   // the cone: the deep end's disk, extruded toward the face with the face's size as the scale at the top
        const deep = disk(rEnd, p.x, p.y), top = sign < 0 ? [(hd / 2) / rEnd, (hd / 2) / rEnd] : [rEnd / (hd / 2), rEnd / (hd / 2)];
        parts.push(sign < 0 ? ctx.T(ctx.T(deep.extrude(depth, 0, 0, top)).translate([0, 0, z0])) : ctx.T(ctx.T(disk(hd / 2, p.x, p.y).extrude(depth, 0, 0, top)).translate([0, 0, z0])));
      } else if (roof) parts.push(ctx.T(ctx.T(ctx.T(new ctx.M.CrossSection([roof.poly.map(([x, y]) => [x + p.x, y + p.y])], 'Positive')).extrude(depth)).translate([0, 0, z0])));
      else parts.push(ctx.T(ctx.T(disk(hd / 2, p.x, p.y).extrude(depth)).translate([0, 0, z0])));
      if (f.kind === 'csink') {
        const R = f.csinkD / 2, r = f.d / 2, hc = (R - r) / Math.tan(f.csinkAngle * Math.PI / 360);
        const cone = ctx.T(ctx.T(disk(R, 0, 0).extrude(hc, 0, 0, [r / R, r / R])));
        parts.push(ctx.T(ctx.T(sign < 0 ? ctx.T(cone.scale([1, 1, -1])) : cone).translate([p.x, p.y, 0])));
      }
      if (f.kind === 'cbore') {
        const cz = sign < 0 ? -f.cboreDepth : 0;
        parts.push(ctx.T(ctx.T(disk(f.cboreD / 2, p.x, p.y).extrude(f.cboreDepth)).translate([0, 0, cz])));
      }
      if (f.kind === 'nut') {   // 0.14 MW.159: a six-sided prism cut at the face
        const slot = slots.get(p.id), z = sign < 0 ? -(sink + f.nutDepth) : sink;
        const outlines = [hexPocket({ ...f, turn: turnAt(p) }, p.x, p.y)];
        if (slot) {   // 0.15 MW.741: as wide as the pocket, out past the face
          const [ex, ey] = slot.e, h = f.nutAF / 2, L = slot.len + 0.01;
          outlines.push([[0, -h], [L, -h], [L, h], [0, h]].map(([a, b]) => [p.x + a * ex - b * ey, p.y + a * ey + b * ex]));
        }
        for (const o of outlines) parts.push(ctx.T(ctx.T(ctx.T(new ctx.M.CrossSection([o], 'Positive')).extrude(f.nutDepth)).translate([0, 0, z])));
      }
      const at = far?.get(p.id);
      if (at) {   // 0.14 MW.189: cut square to the axis from the exit deepest in the part, out past the outermost one
        const R = f.farD / 2, end = at.hi + Math.max(0.01, 0.01 * R);
        const bore = (w0, w1) => parts.push(ctx.T(ctx.T(disk(R, p.x, p.y).extrude(w1 - w0)).translate([0, 0, sign < 0 ? -w1 : w0])));
        if (f.far === 'cbore') bore(at.ref - f.farDepth, end);
        else {
          const r = hd / 2, hc = sinkDepth(f.farD, hd, f.farAngle);
          const cone = ctx.T(disk(r, 0, 0).extrude(hc, 0, 0, [R / r, R / r]));
          parts.push(ctx.T(ctx.T(sign < 0 ? ctx.T(cone.scale([1, 1, -1])) : cone).translate([p.x, p.y, sign * (at.ref - hc)])));
          bore(at.ref, end);
        }
      }
    }
    // a tapped hole's thread (0.5 WL.29): modelled = the mating bolt's shape cut along the thread depth, else cosmetic
    const thLen = thread ? Math.min(depth, f.threadDepth || depth) : 0;
    if (thread && f.modelled) {
      const g = threadDims(holeForm(f.size), f.size, false);
      if (!g) fail(t('model.kernel.thread_size'));
      const cut = threadTool(ctx.M, ctx.T, { form: holeForm(f.size), size: f.size, external: false, len: thLen, clearance: f.clearance ?? DEFAULT_CLEARANCE, segments: Math.max(48, res), face: { r: hd / 2, segments: res } });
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
          r0: Math.min(thread[2], holeMinor(f.size)) / 2, r1: thread[0] / 2 })) });   // r0–r1: the thread's zone (minor–major; assembly.js)
    }
    // its surfaces (K.2b), per point as brep.js names them: wall, floor, counterbore + its floor, countersink cone
    const din = V.mul(frame.n, sign), surfs = [];
    for (const p of pts) {
      const P0 = V.toWorld(frame, p.x, p.y), nm = (k) => `${f.id}.${k}:${p.id}`;   // i18n-ignore: face names (identifiers)
      const Rmax = Math.max(hd / 2, tp ? rEnd : 0, f.kind === 'cbore' ? f.cboreD / 2 : 0, f.kind === 'csink' ? f.csinkD / 2 : 0, f.kind === 'nut' ? f.nutAF / Math.sqrt(3) : 0, slots.has(p.id) ? Math.hypot(slots.get(p.id).len + 0.5, f.nutAF) : 0, far?.has(p.id) ? f.farD / 2 : 0, roof ? roof.reach : 0);
      const own = (sf) => MF.within(sf, P0, din, Rmax);   // this hole's surfaces only (neighbours' floors share the plane)
      // 0.14 MW.340: a tapered wall is a cone whose apex lies where the radius would reach zero
      surfs.push(own(tp ? MF.cone(nm('wall'), V.add(P0, V.mul(din, hd / 2 / tp)), tp > 0 ? V.mul(din, -1) : din, Math.abs(tp)) : MF.cylinder(nm('wall'), P0, din, hd / 2)));
      if (!f.through) surfs.push(own(MF.plane(nm('floor'), din, V.add(P0, V.mul(din, depth)))));
      roof?.flats.forEach(([a, b], k) => {   // 0.15 MW.649: the roof's flat faces
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = V.add(V.mul(frame.x, (b[1] - a[1]) / l), V.mul(frame.y, (a[0] - b[0]) / l));
        surfs.push(own(MF.plane(nm('roof') + '_' + k, n, V.add(P0, V.add(V.mul(frame.x, a[0]), V.mul(frame.y, a[1]))))));
      });
      if (f.kind === 'cbore') { surfs.push(own(MF.cylinder(nm('cbore'), P0, din, f.cboreD / 2))); surfs.push(own(MF.plane(nm('cfloor'), din, V.add(P0, V.mul(din, f.cboreDepth))))); }
      if (f.kind === 'nut') {   // 0.14 MW.159: the pocket's six flats and its floor
        for (let k = 0; k < 6; k++) {
          const a = (turnAt(p) + 30 + 60 * k) * Math.PI / 180, n = V.add(V.mul(frame.x, Math.cos(a)), V.mul(frame.y, Math.sin(a)));
          surfs.push(own(MF.plane(nm('nut') + '_' + k, n, V.add(P0, V.mul(n, f.nutAF / 2)))));
        }
        surfs.push(own(MF.plane(nm('cfloor'), din, V.add(P0, V.mul(din, sink + f.nutDepth)))));
        if (sink) surfs.push(own(MF.plane(nm('nut') + '_6', din, V.add(P0, V.mul(din, sink)))));   // 0.15 MW.741: the pocket's roof
      }
      if (f.kind === 'csink') {
        const R = f.csinkD / 2, r = f.d / 2, hc = (R - r) / Math.tan(f.csinkAngle * Math.PI / 360);
        surfs.push(own(MF.cone(nm('csink'), V.add(P0, V.mul(din, R * hc / (R - r))), V.mul(din, -1), (R - r) / hc)));
      }
      const at = far?.get(p.id);
      if (at) {   // 0.14 MW.189: the far side's faces
        surfs.push(own(MF.cylinder(nm('fcbore'), P0, din, f.farD / 2)));
        if (f.far === 'cbore') surfs.push(own(MF.plane(nm('fcfloor'), din, V.add(P0, V.mul(din, at.ref - f.farDepth)))));
        else {
          const R = f.farD / 2, r = hd / 2, hc = sinkDepth(f.farD, hd, f.farAngle);
          surfs.push(own(MF.cone(nm('fcsink'), V.add(P0, V.mul(din, at.ref - R * hc / (R - r))), din, (R - r) / hc)));
        }
      }
      if (thread && f.modelled) {
        const g = threadDims(holeForm(f.size), f.size, false), c = f.clearance ?? DEFAULT_CLEARANCE;
        surfs.push(MF.thread(nm('thread'), P0, din, g.d1 / 2 + c + taperOf(holeForm(f.size), false) * thLen, g.d / 2 + c, 0, thLen));
        if (thLen < depth - 1e-9) surfs.push(own(MF.plane(nm('tend'), din, V.add(P0, V.mul(din, thLen)))));
      }
    }
    const warn = f.kind === 'insert' ? insertCheck(f, ctx, frame, sign, pts, hd, depth, disk) : [];   // 0.14 MW.340: the wall round an insert hole and the material under it
    // 0.15 MW.734: the wall a rivet nut grips and the edge distance, measured on the body before the hole is cut
    const rivet = f.kind === 'rivetnut' ? rivetCheck(f, ctx.hasBody() ? ctx.meshNow() : null, pts.map((p) => V.toWorld(frame, p.x, p.y)), V.mul(frame.n, sign), depth, t) : null;
    if (rivet) warn.push(...rivet.warnings);
    return { tools: [{ m: tool, op: 'cut', surfs }], count: pts.length, ...(far ? { far: [...far.keys()] } : {}), ...(rivet ? { rivet } : {}), ...(warn.length ? { warning: warn.join(' ') } : {}) };
  },

  thread(f, ctx) { return threadFeature(f, ctx); },

  import(f, ctx) { return meshImport(f, ctx); },

  // a Generated feature (0.8 CE.3) keeps the body its last run made, as a mesh body (meshimport.js); building it never runs a script
  generated(f, ctx) { if (!f.mesh) fail(t('gb.err.not_run')); return meshImport({ ...f, units: 'mm', file: '' }, ctx); },

  // a feature an add-on registered (0.12 ORS4.18): the plain solids its last build kept in the feature; no add-on code runs here
  addonfeature(f, ctx) { return addonFeatureTools(f, ctx, { fail, sketchOf }); },

  member(f, ctx) { return memberTools(f, ctx, { fail, frames: ctx.frames, sketchOf: (id) => ctx.part.features.find((x) => x.id === id && x.type === 'sketch'), planeOf: (ref) => resolvePlane(ref, ctx) }); },

  lpattern(f, ctx) {
    if (f.bodies?.length) fail(t('kernel.mesh.pattern_bodies'));
    const seeds = seedTools(f, ctx);
    const { d } = resolveDir(f.dir, ctx);
    const tools = [];
    const pl = patternPlaces(f, { dir: V.mul(d, f.reverse ? -1 : 1), dir2: second(f) ? resolveDir(f.dir2, ctx).d : null, layerDir: f.layers > 1 && !second(f) && f.layerDir ? resolveDir(f.layerDir, ctx).d : null,   // 0.13 ORS4.28: a second direction
      plane: (r) => resolvePlane(r, ctx), point: (r) => pointOf(r, ctx), boxes: () => seeds.map((sd) => sd.m.boundingBox()) });
    if (pl.error) fail(pl.error);
    const skip = activeSkips(f);
    for (let i = 1; i < pl.total; i++) {
      if (skip.has(i)) continue;   // 0.13 MW.5
      const M4 = V.translation(pl.offsets[i]);
      for (const sd of seeds) tools.push({ m: ctx.T(sd.m.transform(M4)), op: sd.op, surfs: MF.moveSurfs(sd.surfs, M4, `@${f.id}#${i}`) });
    }
    return { tools, pattern: { spacing: pl.spacing, spacing2: pl.spacing2, dir: pl.dir } };
  },

  // 0.14 MW.540: copies of the chosen features at the points of a sketch
  pointpattern(f, ctx) {
    if (!f.sketch) fail(t('pointpattern.err.no_sketch'));
    const seeds = seedTools(f, ctx), { sk, frame } = sketchOf(ctx, f.sketch);
    const pl = pointPlaces(f, sk, (x, y) => V.toWorld(frame, x, y));
    if (pl.error) fail(t('pointpattern.err.few'));
    const tools = [], bad = [], notes = [], vars = f.values ? variableValues(ctx.part) : null;
    let unused = false;
    for (let i = 1; i < pl.total; i++) {
      if (pl.skip.has(i)) continue;
      let own = seeds;
      if (f.values?.[i]) {   // 0.15 MW.783: this copy has sizes of its own: the seed is built again with them
        const plan = copyPlan(ctx.part, f, i, vars);
        unused ||= plan.unused.length > 0;
        if (plan.errors.length) { bad.push([i, plan.errors.join('; ')]); continue; }
        if (plan.clones.size) {
          try {
            own = f.seeds.flatMap((id) => {
              const c = plan.clones.get(id);
              if (!c) return ctx.tools.get(id);
              const undo = holdNotes(ctx, id);
              try { const out = FEATURES[c.type](c, ctx) || {}; if (out.warning) notes.push(t('patternvals.warn.copy', { n: i, warning: out.warning })); return out.tools || []; } finally { undo(); }
            });
          } catch (e) { bad.push([i, e?.message || String(e)]); continue; }
        }
      }
      const M4 = V.translation(pl.offsets[i]);
      for (const sd of own) tools.push({ m: ctx.T(sd.m.transform(M4)), op: sd.op, surfs: MF.moveSurfs(sd.surfs, M4, `@${f.id}#${i}`) });
    }
    if (bad.length) fail(copiesFailed(bad));   // no copy is left out without saying so
    if (unused) notes.push(t('patternvals.warn.unused'));
    return { tools, ...(notes.length ? { warning: notes.join(' ') } : {}) };
  },

  cpattern(f, ctx) {
    if (f.bodies?.length) fail(t('kernel.mesh.pattern_bodies'));
    const seeds = seedTools(f, ctx);
    const { o, d } = resolveDir(f.axis, ctx);
    const ring = ringCopies(f, o, d, () => seeds.map((sd) => sd.m.boundingBox()));   // MW.1020: layers along the axis; MW.1107: rings
    if (ring.error) fail(ring.error);
    const step = ring.step;
    const tools = [];
    const skip = activeSkips(f);
    for (let i = 1; i < ring.total; i++) {
      if (skip.has(i)) continue;   // 0.13 MW.5
      const M4 = ring.at(i);
      for (const sd of seeds) tools.push({ m: ctx.T(sd.m.transform(M4)), op: sd.op, surfs: MF.moveSurfs(sd.surfs, M4, `@${f.id}#${i}`) });
    }
    return { tools, pattern: { axis: { o, d }, step } };   // 0.14 MW.540: where the spacing arrow stands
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
      // 0.15 MW.723: the solid as it stands before this feature (reading ctx.body / meshNow applies the queued tools first).
      // The exact build hands in its own (krn-build.js ctx.massCentre); the mesh kernel has one solid and no bodies to pick.
      mass: (ref) => {
        if (ctx.massCentre) return ctx.massCentre(ref);
        if (ref) fail(t('model.refgeom.mass_body_needs_exact'));
        const m = ctx.body && ctx.meshNow();
        if (!m?.indices.length) return null;
        const q = meshMass(m);
        return q.volume > 0 ? q.centre : null;
      },
    });
    if (f.spot) g.p = spotAt(f, ctx);   // 0.14 MW.270: a named spot rides with what it is on
    ctx.refGeom.set(f.id, g);
    if (g.kind === 'axis') ctx.axes.set(f.id, { o: g.o, d: g.d });
    return {};
  }])),

  // 0.15: Boundary fill (boundaryfill.js). One solid here: the cells are found round the whole part, and a kept one is joined to it.
  boundaryfill(f, ctx) {
    const solid = ctx.hasBody() ? ctx.body : null;
    if (!solid && !f.surfaces?.length) fail(t('model.bodies.fill.no_body'));
    const sheets = f.surfaces?.length ? fillSheets(ctx.part, f.surfaces) : null;
    if (sheets?.missing) fail(t('model.bodies.fill.surface_gone', { names: sheets.missing.join(', ') }));
    const planes = f.planes.map((r) => { const p = resolvePlane(r, ctx); return { o: p.o, n: V.norm(p.n) }; });
    let cells;
    try { cells = fillMesh(ctx.M, solid, planes, ctx.T, sheets); }
    catch (e) { if (!sheets) throw e; fail(t('model.bodies.fill.surface_bad')); }
    const found = matchKept(cells, f.keep);
    const info = fillInfo(found);
    if (!found.cells.length) fail(t('model.bodies.fill.nothing'));
    const lost = found.lost.length ? t('model.bodies.fill.lost', { cells: found.lost.join(', ') }) : null;
    return { info, ...(lost ? { warning: lost } : {}), tools: found.cells.filter((c) => c.n !== null).map((c) => ({ m: c.m, op: 'add' })) };
  },

  mirror(f, ctx) {
    const frame = resolvePlane(f.plane, ctx);
    const M4 = V.reflection(frame.o, frame.n);
    if (f.seeds === 'body') {
      if (!ctx.body) fail(t('model.kernel.nothing_to_mirror'));
      return { tools: [{ m: ctx.T(ctx.body.transform(M4)), op: 'add' }], mirrorPlane: { o: [...frame.o], n: [...frame.n] } };   // Inspect holes finds the copies by it
    }
    return { tools: seedTools(f, ctx).map((sd) => ({ m: ctx.T(sd.m.transform(M4)), op: sd.op, surfs: MF.moveSurfs(sd.surfs, M4, `@${f.id}#m`) })) };
  },
};

// ORS4.3: the sheet metal features (sheet-mesh.js)
installSheetMesh(FEATURES, { fail, sketchOf, bodyFaces, pointOf, describeName: (part, name) => { const g = part.features.find((x) => x.id === String(name).split('.')[0]); return g ? t('model.brep.face_of', { name: g.name }) : t('model.brep.face_of_deleted'); } });

// 0.13 MW.2: the Helix reference curve and the Coil feature (helix-mesh.js)
installHelixMesh(FEATURES, { fail, resolveDir, pointOf, sketchOf });
installDefeatureMesh(FEATURES, { fail, bodyFaces });   // 0.13 MW.14
installHealMesh(FEATURES, { fail });   // 0.16 MW.1086
installShapeMesh(FEATURES, { fail, resolvePlane });   // 0.13 MW.17
installBoxlidMesh(FEATURES, { fail, resolvePlane, bodyFaces, findFace });   // 0.13 MW.21
installLipgrooveMesh(FEATURES, { fail, bodyFaces, findFace });   // 0.14 MW.148
installTabSlotMesh(FEATURES, { fail, bodyFaces, findFace });   // 0.15 MW.753
installCutterMesh(FEATURES, { fail, sketchOf });   // 0.13 MW.56
installCornerReliefMesh(FEATURES, { fail, bodyFaces });   // 0.13 MW.19
installKerfbendMesh(FEATURES, { fail, bodyFaces, findFace, findEdge });   // 0.14 MW.184
installCellgridMesh(FEATURES, { fail, sketchOf, bodyFaces, findFace });   // 0.13 MW.27
installGearMesh(FEATURES, { fail, resolvePlane });
installHardwareMesh(FEATURES, { fail, resolvePlane });   // 0.13 MW.30   // 0.13 MW.18
installKnurlMesh(FEATURES, { fail, bodyFaces });   // 0.13 MW.18
installEdgeprofileMesh(FEATURES, { fail, bodyFaces });   // 0.15 MW.335
installDomeMesh(FEATURES, { fail, bodyFaces });   // 0.13 MW.43
installOutlinesMesh(FEATURES, { fail });   // 0.14 MW.387
installScalefaceMesh(FEATURES, { fail, bodyFaces });   // 0.14 MW.400
installMovefaceMesh(FEATURES, { fail, bodyFaces, findEdge });   // 0.15 MW.790
installSplitfaceMesh(FEATURES, { fail, bodyFaces, sketchOf });   // 0.15 MW.820
installDirectfaceMesh(FEATURES, { fail, bodyFaces });   // 0.15 ORS4.27
installResizeholeMesh(FEATURES, { fail, bodyFaces });   // 0.15 MW.811
installDeformMesh(FEATURES, { fail, bodyFaces, resolveDir, sketchOf, findEdge });   // 0.14 MW.288
installEmbossMesh(FEATURES, { fail, sketchOf, bodyFaces });   // 0.13 ORS4.26
installQrcodeMesh(FEATURES, { fail, resolvePlane });   // 0.15 MW.648

/**
 * A body from a mesh (0.7 D7.49): the repaired mesh the file keeps (meshimport.js), scaled to mm and turned Y up, made a manifold
 * with a reserved original id and each triangle's flat face as its faceID, so after any boolean every triangle still says which
 * flat face it lies on (faceHintsOf). Flat faces are named `<feature>.flat:<k>` and offered to sketches as candidates.
 */
function meshImport(f, ctx) {
  if (!f.mesh) fail(t('kernel.feature.not_built', { label: FEATURE_LABELS.import }));
  if (f.reference === true) return { info: { reference: true } };   // 0.14 MW.248: imported as a reference body: shown (refimport.js), never built into the solid
  let src;
  try { src = meshOf(f.mesh); } catch { fail(t('kernel.mesh.import_bad')); }
  const s = UNITS[f.units] ?? 1, zup = f.up !== 'y';
  const at = (x, y, z) => (zup ? [x * s, z * s, -y * s] : [x * s, y * s, z * s]);
  const dir = (x, y, z) => (zup ? [x, z, -y] : [x, y, z]);
  // MW.248 follow-up: solids marked as reference bodies (f.refSolids) are left out of the solid: refimport.js draws and exports them apart
  const srcAll = src, carve = carvedSolids(f);
  let fu = f;
  if (carve.length) {
    const cut = new Uint8Array(srcAll.indices.length / 3);
    let ti0 = 0;
    f.solids.forEach((sd, k) => { if (carve.includes(k)) cut.fill(1, ti0, ti0 + sd.tris); ti0 += sd.tris; });
    const kept = [];
    for (let ti = 0; ti < cut.length; ti++) if (!cut[ti]) kept.push(ti);
    const pick = (a) => (a ? Int32Array.from(kept, (ti) => a[ti]) : a);
    let fcol = f.fcol;
    if (fcol && fcol.r) {   // run lengths again, without the triangles that were left out
      const r = [];
      let ti = 0;
      for (let i = 0; i < fcol.r.length; i += 2) {
        let n = 0;
        for (let e = 0; e < fcol.r[i]; e++, ti++) if (!cut[ti]) n++;
        if (n) { if (r.length && r[r.length - 1] === fcol.r[i + 1]) r[r.length - 2] += n; else r.push(n, fcol.r[i + 1]); }
      }
      fcol = { ...fcol, r };
    }
    fu = { ...f, solids: f.solids.map((sd, k) => (carve.includes(k) ? { ...sd, tris: 0 } : sd)), ...(fcol ? { fcol } : {}) };
    src = { ...srcAll, indices: Uint32Array.from(kept.flatMap((ti) => [srcAll.indices[ti * 3], srcAll.indices[ti * 3 + 1], srcAll.indices[ti * 3 + 2]])), flats: { ...srcAll.flats, triPlane: pick(srcAll.flats.triPlane) }, round: srcAll.round ? { ...srcAll.round, triSurf: pick(srcAll.round.triSurf) } : srcAll.round };
  }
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
  const fileColours = ctx.part.fileColours !== false;   // 0.14 MW.418: "Show the file's colors" (part.fileColours = false: the part's own finish)
  const styled = (f.op || 'add') === 'add' && fileColours ? styleRuns(fu, nt) : null;
  const oid = ctx.M.Manifold.reserveIDs(styled ? styled.groups.length : 1);
  if (carve.length && !nt) return { info: { reference: true }, solids: solidsOf(f, srcAll, vp, ctx) };   // every solid is a reference body: nothing to build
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
    surfs.push({ ...MF.plane(`${f.id}.flat:${k}`, n, o), noSpread: true, ...(src.tol ? { tol: src.tol * s } : {}) });   // i18n-ignore: a face name (identifier)
    cands.push({ ref: { face: 'flat', entity: String(k) }, frame: V.frameFor(V.mul(n, out), o) });
  });
  ctx.candidates.set(f.id, cands);
  for (let j = 0; j < C; j++) {
    const q = round.surfs[j], nm = `${f.id}.surf:${j}`;   // i18n-ignore: a face name (identifier)
    const sf = q.type === 'plane' ? MF.plane(nm, dir(...q.n), at(...q.o)) : q.type === 'cylinder' ? MF.cylinder(nm, at(...q.o), dir(...q.d), q.r * s)
      : q.type === 'cone' ? MF.cone(nm, at(...q.o), dir(...q.d), q.k)
        : q.type === 'sphere' ? MF.sphere(nm, at(...q.c), q.r * s)
          : MF.torus(nm, at(...q.c), dir(...q.d), q.R * s, q.r * s);
    surfs.push({ ...sf, noSpread: true, ...(src.tol ? { tol: src.tol * s } : {}) });   // tol: the file's own (Merge faces)
  }
  const solids = solidsOf(f, srcAll, vp, ctx, op);
  return { solids, tools: [{ m, op, surfs, oid, faceHint: K + C, ...(styled ? { styled: styled.groups.map((g, gi) => ({ oid: oid + gi, body: g.body, colour: g.colour })) } : {}) }] };
}

/** 0.12: the solids of the file as bodies (regen.bodies, listed in the Bodies section): id f<n>, f<n>:2 ..., name, colour, volume as imported (before later features) */
function solidsOf(f, src, vp, ctx, op = f.op || 'add') {
  const fileColours = ctx.part.fileColours !== false;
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
      solids.push({ id: solidId(f, k), name: sd.name || '', colour: fileColours ? sd.colour || null : null, volume: Math.abs(vol) });
    });
  }
  return solids;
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
  const when = conditionStates(part);   // 0.14 MW.227: a condition turns with the parameters, not with the feature's own text
  for (const f of part.features) {
    const w = when.get(f.id);
    const s = JSON.stringify(f) + (w ? (w.off ? '!0' : '!1' + (w.error || '')) : '') + (f.picture ? '|' + pictureKey(part, f.picture) : '')   // 0.15 MW.690: the drawing a picture parameter gives just now
      + ((f.type === 'pathpattern' || f.type === 'sweep') && f.path ? '|' + curvesKey(part, f.path) : '')   // 0.15: a Surfaces curve edited or deleted changes the copies without changing the feature
      + (f.type === 'boundaryfill' && f.surfaces?.length ? '|' + surfacesKey(part, f.surfaces) : '')   // 0.15: a boundary surface edited or deleted changes the cells
      + (f.type === 'pointpattern' && f.values ? '|' + valuesKey(part, f) : '')   // 0.15 MW.783: a parameter in a cell changes a copy without changing the feature
      + (f.type === 'point' && f.mode === 'mass' ? '|' + Object.keys(part.bodyInfo || {}).filter((id) => part.bodyInfo[id].ref).join() : '');   // 0.15 MW.723: marking a reference body moves the point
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
  for (const k of ['frames', 'candidates', 'axes', 'holeAxes', 'tools', 'refGeom', 'threads', 'sheetmetal', 'toolBoxes']) c[k] = new Map(ctx[k]);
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
  const r = build(part, M, opts, opts.batch !== false) || build(part, M, opts, false);   // null = the batched build met something it cannot match: build one at a time
  return part.mirrored && r && !r.late ? mirrorBuild(r) : r;   // 0.14 MW.232: the opposite hand of a part
}

// The most tools one batch joins at once (2026-11-27): 205 imported bodies in one union ran the mesh library out of its memory ("memory access
// out of bounds"), which leaves it dead, so the one-at-a-time retry failed every feature. A rebuild with checkpoints split the batch by time and
// got through; one without (the Exact Solids fallback) did not.
const BATCH_MAX = 48;

// 0.14 MW.257: checkpoints 'read' starts from a kept state and keeps, drops and changes none (the history's hover preview);
// `deadline` (a performance.now() time) gives up before the next feature once it has passed → { late: true }.
function build(part, M, { upTo = null, checkpoints = true, progress = null, deadline = 0, proto = false } = {}, batch = true) {   // proto (0.16 MW.934): a component's own steps, for the reuse cache: live objects, no mesh
  const live = [];
  let bodyNow = null, aborted = false;
  const pending = [];   // batch: add / cut tools waiting to be applied to bodyNow (see flushPending)
  const ctx = {
    part, M,
    T: (m) => { live.push(m); return m; },
    results: new Map(), frames: new Map(), candidates: new Map(), axes: new Map(), holeAxes: new Map(), tools: new Map(), refGeom: new Map(), threads: new Map(), sheetmetal: new Map(), toolBoxes: new Map(),   // ORS4.3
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
    return namesOfBody(gm, mesh, toolSurfs, faceHints, part.resolution || 64, styleOf, orderOf(part));
  };
  ctx.edgesNow = () => ctx.namesNow()?.edges ?? null;
  // 0.14 MW.360: the facets of the body as it stands (a cut or an outline in a sketch is found again in them)
  ctx.meshNow = () => {
    const b = ctx.body;
    if (!b || aborted) return null;
    const gm = b.getMesh(), np = gm.numProp, nv = gm.vertProperties.length / np;
    const positions = new Float32Array(nv * 3);
    for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) positions[i * 3 + k] = gm.vertProperties[i * np + k];
    return { positions, indices: new Uint32Array(gm.triVerts) };
  };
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
  const keep = checkpoints !== 'read';
  if (keys) {
    if (keep) {
      if (CP.M !== M) { cpDrop(0); CP.M = M; }
      let q = CP.list.findIndex((c) => c.res !== part.resolution || c.n > keys.length || c.key !== keys[c.n - 1]);
      if (q >= 0) cpDrop(q);
    }
    const c = CP.M === M ? CP.list.filter((x) => x.n <= built && x.res === part.resolution && x.key === keys[x.n - 1]).pop() : null;
    if (c) {
      first = c.n;
      ctx.body = c.body;
      for (const [k, v] of c.results) ctx.results.set(k, { ...v });
      for (const k of ['frames', 'candidates', 'axes', 'holeAxes', 'tools', 'refGeom', 'threads', 'sheetmetal', 'toolBoxes']) for (const [a, b] of c[k]) ctx[k].set(a, b);
      for (const [a, b] of c.origin) origin.set(a, b);
      for (const [a, b] of c.toolSurfs) toolSurfs.set(a, b);
      for (const [a, b] of c.faceHints) faceHints.set(a, b);
      for (const [a, b] of c.styleOf) styleOf.set(a, b);
    }
  }
  let late = false;
  const when = conditionStates(part);   // 0.14 MW.227
  // 0.16 MW.934: identical component instances are built once and placed (script-components-cache.js)
  const comps = planComponents(part, M, { built, when, parent: proto ? proto.top : null, depth: proto ? proto.depth : 0, make: (mini, top, depth) => build(mini, M, { checkpoints: false, proto: { top, depth } }) });   // 0.16 MW.1070: inside a component's own build too (proto = { the whole build's report, depth })
  comps?.resumed(first);
  let skipTo = 0;
  part.features.forEach((f, i) => {
    if (i < first || i < skipTo || late) return;
    if (deadline && i < built && performance.now() > deadline) { late = true; return; }
    if (progress && built) progress(Math.min(1, i / built));   // 0.10 PERF.39: how far a long rebuild is (the worker's busy chip)
    const inst = comps && !aborted ? comps.at(i, ctx, origin, faceHints, () => [...ctx.toolBoxes.values()].flat()) : null;
    if (inst) {
      skipTo = inst.end;
      if (!batch) ctx.body = ctx.body ? ctx.T(ctx.body.add(inst.body)) : inst.body;
      else if (!pending.length && !bodyNow) bodyNow = inst.body;
      else { pending.push({ m: inst.body, op: 'add' }); if (pending.length >= BATCH_MAX) flushPending(); }
      if (keys && keep && !aborted && performance.now() - lastCp >= cpMs) { flushPending(); if (!aborted && cpTake(ctx, live, origin, toolSurfs, keys, inst.end)) lastCp = performance.now(); }
      return;
    }
    const r = { status: 'ok' };
    ctx.results.set(f.id, r);
    if (i >= built) { r.status = 'rolled'; return; }
    if (f.suppressed) { r.status = 'suppressed'; return; }
    const w = when.get(f.id);
    if (w?.off) { r.status = 'suppressed'; r.when = true; return; }
    if (w?.error) r.warning = t('when.error', { error: w.error });
    const blocked = buildDeps(f).map((d) => [d, ctx.results.get(d)]).find(([, x]) => !x || x.status !== 'ok');
    if (blocked) {
      const g = part.features.find((x) => x.id === blocked[0]);
      r.status = 'skipped';
      r.message = g ? t(NEEDS_KEY[blocked[1]?.status] || 'model.kernel.needs.not_built', { name: g.name }) : t('model.kernel.needs.gone');
      return;
    }
    ctx.solveInfo = null;
    // MW.946: this step's face and edge references against the body as it is now (which piece; which are lost)
    let refs = 0;
    walkRefs(f, () => { refs++; });
    if (refs && ctx.hasBody() && !aborted) {
      try { const c = checkRefs(f, ...((b) => [b.faces, b.edges])(ctx.namesNow())); if (c.stamps.length) r.stamps = c.stamps; if (c.lost.length) r.lost = c.lost; } catch { /* the step itself says what is wrong */ }
    }
    if (EXACT_ONLY.has(f.type) && !MESH_BUILT.has(f.type) && !(f.type === 'import' && f.mesh) && !(f.type === 'sweep' && f.helix)) { r.status = 'skipped'; r.message = f.type === 'split' ? t('kernel.feature.split_needs_exact') : f.type === 'separate' ? t('kernel.feature.separate_needs_exact') : f.type === 'offsetbody' || cutGap(f) ? t('kernel.feature.needs_exact_solids', { label: FEATURE_LABELS[f.type] }) : f.type === 'sweep' || f.type === 'pipe' || f.type === 'loft' ? t('kernel.feature.needs_exact_solids', { label: FEATURE_LABELS[f.type] }) : t('kernel.feature.not_built', { label: FEATURE_LABELS[f.type] }); return; }   // MW.16: Split says Exact Solids
    try {
      const out = FEATURES[f.type](f, ctx) || {};
      if (out.solve) r.solve = out.solve;
      if (out.warning) r.warning = out.warning;
      if (keepsRemoved(f)) r.warning = t('kernel.mesh.keep_removed');   // 0.15 MW.680: one solid here: the cut is made, the piece cannot be a body
      if (out.count) r.count = out.count;
      if (out.far) r.far = out.far;   // 0.14 MW.189: the points whose far side was cut
      if (out.mirrorPlane) r.mirrorPlane = out.mirrorPlane;
      if (out.rivet) r.rivet = out.rivet;   // 0.15 MW.734
      if (out.spinAngle) r.spinAngle = out.spinAngle;   // 0.15 MW.652: the angle a revolve found
      if (out.radii) r.radii = out.radii;   // 0.14 MW.136
      if (out.corners) r.corners = out.corners;   // MW.769: where each corner was and which way its edges ran
      if (out.pattern) r.pattern = out.pattern;   // 0.14 MW.171: the spacing a linear pattern worked out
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
          return { m, op: tl.op, surfs: tl.surfs || null, ...(tl.after ? { after: tl.after } : {}) };   // after: tidies the body once the tool is in (MW.1737)
        });
        ctx.tools.set(f.id, tools);
        ctx.toolBoxes.set(f.id, tools.map((tl) => { const bb = tl.m.boundingBox(); return { min: [...bb.min], max: [...bb.max] }; }));   // 0.14 MW.270: which step reaches a spot
        if (batch && tools.every((tl) => (tl.op === 'add' || tl.op === 'cut') && !tl.after)) {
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
            if (tl.after) body = tl.after(body);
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
    if (keys && keep && !aborted && i < built && performance.now() - lastCp >= cpMs) { flushPending(); if (!aborted && cpTake(ctx, live, origin, toolSurfs, keys, i + 1)) lastCp = performance.now(); }
  });
  if (late) pending.length = 0; else flushPending();
  if (aborted || late) { for (const m of live) { try { m.delete(); } catch { /* already gone */ } } return late ? { late: true } : null; }
  if (proto) {
    const body = ctx.body;
    const free = (but) => { for (const m of live) if (m !== but) { try { m.delete(); } catch { /* already gone */ } } };
    return { body, placedCuts: ctx.placedCuts, origin, toolSurfs, faceHints, results: ctx.results, tools: ctx.tools, toolBoxes: ctx.toolBoxes, frames: ctx.frames, candidates: ctx.candidates, axes: ctx.axes, holeAxes: ctx.holeAxes, threads: ctx.threads, refGeom: ctx.refGeom, keep: () => free(body), free: () => free(null) };
  }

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
    const nf = namesOfBody(gm, mesh, toolSurfs, faceHints, part.resolution || 64, styleOf, orderOf(part));
    faces = nf.faces; edges = nf.edges;
    mesh.triFace = nf.triFace;
    // the view draws these edges instead of its own 25° feature edges, so only when every triangle has its face
    if (!nf.triFace.includes(-1)) Object.assign(mesh, { edgeSegs: nf.edgeSegs, segEdge: nf.segEdge });
    stats.faces = faces.length; stats.edges = edges.length;
  }
  nfcAfter(ctx, part, mesh);   // 0.15 MW.671: NFC pockets: pause height, closed check, metal nearby (needs every feature built)
  for (const m of live) { try { m.delete(); } catch { /* already gone */ } }
  // sketch lines in world space (for reference picking and display)
  // faces / edges: brep.js's tables from the mesh (meshfaces.js), so the workspaces and picking read either kernel's result
  // threads (cosmetic and modelled) of features that built: dashed circles in the view, callouts on the drawing
  for (const id of [...ctx.threads.keys()]) if (ctx.results.get(id)?.status !== 'ok') ctx.threads.delete(id);
  const importBodies = [];
  for (const g of part.features) { const r = ctx.results.get(g.id); if (r && r.status === 'ok' && r.solids) importBodies.push(...r.solids); }
  return { resumed: first, ...(comps ? { components: comps.report } : {}), results: ctx.results, ...(importBodies.length ? { bodies: importBodies } : {}), mesh, stats, frames: ctx.frames, candidates: ctx.candidates, axes: ctx.axes, holeAxes: ctx.holeAxes, refGeom: ctx.refGeom, faces, edges, named: !!faces, threads: ctx.threads, sheetmetal: ctx.sheetmetal, toolBoxes: ctx.toolBoxes, ...(ctx.followed.size ? { followed: [...ctx.followed] } : {}) };
}

/** Named faces and edges (K.2b) of a manifold mesh: each triangle matched to a surface of the tool that made it. */
function namesOfBody(gm, mesh, toolSurfs, faceHints, segments, styleOf = null, order = null) {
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
  return MF.namedFaces(mesh, triTool, surfLists, { segments, triHint: faceHintsOf(gm, faceHints), order });
}

// a blocking feature's status → the message key ("Needs Extrude1, which is failing.")
const NEEDS_KEY = { error: 'model.kernel.needs.failing', skipped: 'model.kernel.needs.not_built', suppressed: 'model.kernel.needs.suppressed', rolled: 'model.kernel.needs.rolled' };

/** 0.12 KRN.1 phase 3 (the Exact Solids add-on, krn-build.js): the parts of this file that do not depend on the mesh engine, so the
 *  exact build resolves sketch planes, directions and reference geometry with the same code and gives a sketch the same frame.
 *  Nothing here is used by the mesh kernel's own build. */
export const KRN_SHARED = { extrudeDirOf, FEATURES, FeatureError, NEEDS_KEY, resolvePlane, resolveDir, sketchOf, sideCandidates, bodyRange, prefixKeys };   // prefixKeys (phase 3c): the exact build keeps checkpoints under the same keys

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

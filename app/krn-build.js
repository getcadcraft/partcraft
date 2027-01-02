/* SPDX-License-Identifier: Apache-2.0 */
/**
 * krn-build.js — PartCraft's feature history built on the kernel contract (lib/kernel → kernel/, 0.12 KRN.1 phases 3b and 3c;
 * DOM-free). With the Exact Solids add-on on, krn-worker.js calls buildExact() instead of the mesh kernel's regenerate() (kernel.js).
 *
 * On the `nurbs` engine (our own; exact topology written by kernel/shapes.js, joined by exact Booleans):
 *   extrude  blind, mid-plane, two directions, through all; up to a face, an offset from a face, a vertex, the next face; taper;
 *            picked regions; add / cut / intersect
 *   revolve  a full or a partial turn        hole  simple, counterbore, countersink, tapped (the tap drill; the thread is cosmetic)
 *   linear / circular pattern and mirror of features; a pattern or a mirror of the whole body (the contract's transform)
 *   draft    flat faces about a neutral plane (the faces' planes are turned and their corners worked out again: exact)
 *   offset face, move face   flat faces by a distance, and the round walls of holes and bosses (krn-face-shift.js)
 *   chamfer  two distances, or a distance and an angle, on a straight edge between two flat faces whose ends are free
 * On the `smlib` engine (the body is handed over as exact topology, never as triangles, and stays there):
 *   fillet (one radius, or a radius that runs from one value to another), chamfer (one distance), shell, sweep, loft
 * Helix (0.13 MW.2, a reference curve) is built here as on the mesh kernel. Coil is NOT: smlib sweeps a profile along a helical B-spline,
 * but the result is a fitted spline surface (measured 2026-12-03: volume 1.8 % low over 6 turns, 9.7 % low over 1, 15 s for 6 turns,
 * method 'approximate'), so a part with a Coil falls back to the mesh kernel as a whole, which builds it exactly as faceted mesh.
 * The result has the shape regenerate() returns, with the same face names (`<feature>.side:<curve>`, `.start`, `.end`,
 * `.wall:<point>`, `@<pattern>#<i>`, `.blend:<k>`, `.bevel:<k>`, `.corner:<c>`, `.draft:<i>`, `<face>~<shell>`), so everything
 * that reads a rebuild reads this one. A face that merged with others in a union answers to every name it absorbed: its row's
 * `aka` lists them, and a reference made to any of them still finds it (resolveFace / resolveEdge here).
 * `stats.volume`, `.area` and `.centroid` are the engine's own measure; `krn` says which engine holds the body and how exact it is.
 *
 * Bodies, faces and curves linked from other part files (MW.1508) are reference bodies: they are shown beside the exact bodies from
 * what their step carries (krn-linked.js), and the steps in ON_LINKED can stand on them.
 *
 * What the contract cannot build is NOT built approximately here: buildExact throws Fallback({ feature, why }) and the caller
 * rebuilds the whole part on the mesh kernel and says so. A mistake in a feature (an open profile, a zero depth) is a feature error
 * as on the mesh kernel, with the same words; the body stays as it was before that feature.
 *
 * Rebuild speed (phase 3c). CHECKPOINTS, as the mesh kernel keeps them (kernel.js): the body, the tools and the per-feature tables
 * after a feature, keyed by a hash of the features up to it. A rebuild starts from the newest checkpoint whose features are
 * unchanged. A solid handle is never changed in place, so a checkpoint only keeps its handle alive; a handle is disposed when the
 * last checkpoint that names it goes (clearCheckpoints frees all). The finished part's display tables are kept with the last
 * checkpoint, so a rebuild that changed nothing draws at once. BATCHES: a feature's tools of one kind that do not touch each
 * other (a pattern's copies) are joined into one tool and applied by ONE Boolean — the same solid, one cut instead of ninety.
 * No display check is run per step; the finished body is tessellated once, and that is the check (`display_open` falls back).
 *
 *   buildExact(part, K, { upTo, progress, mesh = true, tol, checkpoints = true }) → Promise<result>
 *     K = { N (cc-nurbs), reg (kernel registry holding the `nurbs` engine),
 *           smlib() → Promise<engine> (registers and loads the smlib engine on first call: nothing is fetched before a feature needs it) }
 *   result.krn = { engine: 'nurbs' | 'smlib', method: 'exact' | 'approximate', why?, measure: { method, by }, smlib: bool (loaded),
 *                  resumed (features taken from a checkpoint), notes?: [{ feature, note }], ms: { build, tables } }
 *   result.solid = { engine, handle } stays in the worker (krn-worker.js strips it): Export › STEP reads it.
 *   clearCheckpoints(K) frees every solid the checkpoints hold.
 */
import { mirrorWords } from './mirror-faces-words.js';
import { pathSegments } from './sketch3d.js';   // 0.16 MW.1469
import { holeShapeProblem } from './hole-shape.js';   // 0.15 MW.649
import { thinFeature } from './thin-region.js';   // 0.14 MW.168: Thin wall
import { activeSkips, second, copyTotal } from './pattern-skip.js';   // 0.13 MW.5: copies of a pattern left out
import * as V from './vec.js';
import { cornerMeets, flatPiece, intoFace, pyramidTopo } from './corner-meet.js';   // MW.1623
import { cornersByOutline } from './rim-corners.js';   // MW.1668
import { rimWords } from './rim-corners-words.js';
import { cornerWords } from './corner-meet-words.js';
import { edgeRun } from './edge-run.js';
import { worldAxisRefusal } from './refgeom.js';
import { madeBy } from './body-made.js';   // 0.15 MW.802
import { pointPlaces } from './pattern-points.js';   // 0.14 MW.540
import { copyPlan, holdNotes, copiesFailed, variableValues } from './pattern-values.js';   // 0.15 MW.783
import { gt } from './pattern-gap-words.js';
import { patternPlaces, ringCopies, layerDirOf } from './pattern-extent.js';   // 0.14 MW.171
import { offsetLoop, taperFailsAt } from './sweep-taper.js';   // 0.16 MW.1263: a taper angle on Sweep
import { movedAt, linearFrames, circleFrames, sketchFrames, straightFrame } from './pattern-moved.js';   // 0.16 MW.1263: move single copies
import { patternPlan } from './pattern-bounds.js';   // 0.16 MW.1242
import { hasJoined, joinedPath, findCurve } from './path-joined.js';   // 0.15: a Surfaces curve as a Path pattern's path
import { profile, insideLoops, loosePoints, byId, pointXY, curveBS } from './sketch.js';
import { builtCount, dependsOn, FEATURE_LABELS, meshKey } from './part.js';
import { oldChamfer, chamferRoom } from './largest-fit.js';   // MW.1712
import { fitWords } from './largest-fit-words.js';
import { UNITS as IMPORT_UNITS } from './meshimport.js';
import { profileCurves, refName } from './brep.js';
import { orderOf, setLines, edgeLines, checkRefs, walkRefs, lineScore, edgeScore } from './lineage.js';   // MW.946
import * as TSW from './tool-sweep.js';   // MW.1530: the solid a tool leaves along a path
import * as SF from './sweep-frames.js';   // 0.16 MW.943: splines, closed paths and paths in space
import { measureRound, fitRound } from './sketch-round.js';   // MW.1526
import * as CRV from './nurbs/curve.js';
import { faceNear } from './face-near.js';   // 0.16 MW.1458: a plane that touches a face
import { helixPoint, roundFace } from './helix.js';
import { sectionMark, twistMark } from './loft-mark.js';   // MW.920: where a loft section or pair crosses
import { twistCrossing } from './loft-cross.js';
import { loftGuided, piecesOf, LoftRefuse } from './loft-guided.js';   // a loft with guide curves, or square / tangent ends
import { matchLoops, sampleRing, MatchRefuse } from './loft-match.js';   // MW.1770: matching points
import { tipOnRing, tipOnSolid, tipSkin, tipGuided, splitAtPoint, TipRefuse } from './loft-tip.js';   // 0.16: a loft that ends in a point
import { tangentAway, curvedAway, bendAway } from './loft-neighbor.js';
import { loftWords } from './loft-ring-words.js';   // MW.1662
import { nestLoops, loopCentre, pairingFor } from './loft-openings.js';   // MW.1771: sections with openings
import { sectionOf3, chains3 } from './loft-section3.js';   // 0.17 MW.1716: a flat loop of a 3D sketch as a section
import { loft3Words } from './loft-section3-words.js';
import { placedFrame } from './sweep-place.js';   // MW.1662: Profile position: at the start of the path
import { centerLoft, CenterRefuse } from './loft-center.js';   // 0.16 MW.1519: the sections follow a centerline
import { sketchCurves, samplerCurve, GordonError } from './gordon.js';
import { lineChain } from './sheetmetal.js';   // 0.13 ORS4.45: the rib's chain of lines
import { ribEdgeThickness, ribWedge, ribWords } from './rib.js';   // 0.16: a rib's draft
import { WALL_CURVES, curvePiece, flipPiece, curveTangent, chainPoints, selfCrossing, engineCurve, arcAsCurve, ringHalves } from './curve-wall.js';   // 0.15 MW.714: Rib and Web from splines and ellipses
import { regionsAt } from './brep-design.js';
import { wordsOfFace } from './directface-mesh.js';
import * as FS from './krn-face-shift.js';   // Offset face and Move face on the exact body
import * as LK from './krn-linked.js';   // MW.1508: bodies, faces and curves of other part files beside the exact bodies
import { appendRefs } from './part-refs.js';
import { seamless } from './kernel-smlib/convert.js';
import { offsetfaceProblem } from './directface.js';
import { movefaceProblem, isVec } from './moveface.js';
import { vecWords } from './moveface-words.js';
import { follow } from './moveface-mesh.js';
import { sizeFault } from './scaleface-mesh.js';
import { outlineHalf, outlinesProblem } from './outlines.js';   // 0.15 MW.387: Solid from outlines on the exact kernel
import { fillMargin, reachesBox, matchKept, fillInfo, fillMesh, interiorPoint, insideMesh } from './boundaryfill.js';
import { fillSheets } from './fill-surfaces.js';   // 0.15: surfaces as boundaries
import { webTaper } from './web-draft.js';   // MW.1478: a draft on a Web
import { chainOfSketch, regionOfChain, prismSegs, endsInside } from './split-chain.js';   // 0.15 MW.715
import { pocketRegions, backTooWide } from './slide-pocket.js';   // 0.15 MW.735
import { startFrame, startMoves, holeStartBack } from './start-offset.js';   // 0.13 MW.6
import { leanOf, isTakenKind, takenDir } from './extrude-dir.js';
// 0.16: Direction: Along a line
import { holeThread, holeForm, holeMinor, threadCallout as holeCallout } from './design-features.js';
import { holeMade, threadDims, coneProblem, coneThinProblem } from './threads.js';   // 0.14 MW.552
import { rivetProblem, rivetCheck } from './rivet-nut.js';   // 0.15 MW.734
import { farApplies } from './hole-far.js';   // 0.14 MW.189
import { KRN_SHARED, placeLinks } from './kernel.js';
import { deformRefusal, deformEff, bendReach, DEFORM_MAX_TRIS } from './deform-body.js';
import { sharedFrame, stations, sliceAt, bendTables } from './deform-bodies.js';   // 0.16 MW.1625
import { deformWords } from './deform-words.js';
import { meshMass } from './measure.js';   // 0.15 MW.723
import { revolveSpin, sweepStart } from './revolve-end.js';   // 0.15 MW.652
import { shapeProblem, shapeSweep, tubeProfiled, shapeHasFlare } from './shape.js';   // 0.15 MW.667, 0.16 MW.1049
import { ratchetProblem, ratchetSegs, boreSegs } from './gear-math.js';   // 0.16 MW.1072: the ratchet wheel as an exact prism
import { tubeSpecs, tubeOutline, tubeSides, tubeExact, tubeLoop } from './tube-profile.js';
import { sew as sewShared } from './shared-faces.js';   // 0.16 MW.1468
import { orientLoops, groupsOf, reverseSegs, prism, revolved, moveTopo, mergeTopo, rowMajor, Refuse, scaleTopo, renameTopo, topoShells, boxOf } from './krn-tools.js';
import { isZero as isNoImportPlace, matrix4 } from './import-place.js';   // 0.16 MW.1648
import * as BD from './bodies.js';   // 0.13 ORS4.45: a body in words
import { checkBody } from './geom-check.js';   // 0.15: does an offset solid cut through itself?
import { findJoints, tackSpans, stitchSpans, pairSides, beadTopo, placeSpots, spotTopo, seamSpans, seamTopo, flareTopo, overlaps, placeProjections, projectionTopo, findOpenings, openingTopo, studPlaces, studTopo, pickedStretches, WELD_MAX_BEADS, WELD_MAX_BODIES, WELD_SPOT_MAX_DEPTH } from './weld-joints.js';   // 0.15: weld beads
import { sheetOverlaps } from './weld-sheets.js';   // MW.1521
import { orderJoints } from './weld-order.js';   // 0.16: the welding order's numbers
import * as WP from './weld-path.js';   // 0.16 MW.1690: beads along sketch curves
import { wa } from './weld-path-words.js';
import { beadAxis, flareAxis, seamAxis, roundAxis } from './weld-surface.js';   // 0.16: how a bead's surface is drawn
import { t } from './i18n.js';
import { applyRules, hasRules, RuleError } from './select-rules.js';   // 0.14 MW.309
import { pipeLine, trimEnds, arcAngle } from './pipe-path.js';   // 0.14 MW.243
import { pipeLine3, trimEnds3, tangent3, pieceLength3, crossCheck } from './pipe-path3.js';   // 0.15 MW.616: a path in space, closed paths, splines, model edges
import * as SPL from './sketch-spline.js';
import { conditionStates } from './build-when.js';   // 0.14 MW.227
import { markPoint, edgesOfFace, slideAfter } from './snap-marks.js';   // 0.16 MW.1327
import { sectionOf, rhoOf, weightOf } from './fillet-section.js';   // MW.1395
import { straightSection, rimProfile, setbacks } from './fillet-exact.js';   // MW.1660
import { secondWords } from './fillet-second-words.js';

const LOFT_WHY = { no_curve: 'model.loft.end_no_curve', sharp: 'model.loft.end_sharp', open: 'model.loft.closed_rail_open', gap: 'model.loft.rail_gap', corner: 'model.loft.rail_corner', crossed: 'model.loft.rail_crossed', order: 'model.loft.rail_order', leave: 'model.loft.rail_leave', no_face: 'model.loft.end_no_face', flat: 'model.loft.end_flat', sides: 'model.loft.shaped_sides', many: 'model.loft.point_guides_many', short: 'model.loft.point_guide_short', through_two: 'model.loft.through_two', through_flat: 'model.loft.through_flat', through_off: 'model.loft.through_off', through_guide: 'model.loft.through_guide', through_fold: 'model.loft.through_fold', through_center: 'model.loft.through_center' };   // MW.1775
const { FEATURES: KF, FeatureError, NEEDS_KEY, resolvePlane, resolveDir, sketchOf, sideCandidates, bodyRange, prefixKeys } = KRN_SHARED;
const fail = (m, info) => { const e = new FeatureError(m); if (info) e.info = info; throw e; };
/** 0.16 MW.1191: the normal of a flat face, or the line through two points, as the exact build finds them (ctx.faceNormal, ctx.pointOf). */
function extrudeDirOf(f, ctx) {
  const r = takenDir(f.dir, f.id, ctx.part.features.map((g) => g.id), { faceNormal: ctx.faceNormal, pointOf: ctx.pointOf });
  if (r.why) fail(t(r.why, r.vars));
  return r.d;
}
const failAt = (m, at) => { const e = new FeatureError(m); e.at = at; throw e; };   // MW.920: with the place, for the view's mark

/** The exact kernel does not build this part: the caller falls back to the mesh kernel for the whole rebuild. */
export class Fallback extends Error {
  constructor(feature, why, vars = {}) { super('krn fallback: ' + why); this.feature = feature; this.why = why; this.vars = vars; }   // i18n-ignore: the caller words `why`
}
const OPS = { add: 'union', cut: 'subtract', intersect: 'intersect', new: 'new' };   // 'new' (0.13 ORS4.45): a tool that becomes its own body; the engines never see it
/** The options of every smlib Boolean here: no kernel integral per step (measure: false), and the volume bounds of the result
 *  held on cc-nurbs's exact measure where the three solids have one (bounds: 'exact', lib/kernel-smlib booleanFault): the check
 *  the benchmark runs get from measured Booleans, at no cost that could be measured on a plate with 36 cuts. */
const SBOOL = Object.freeze({ measure: false, bounds: 'exact' });
/** The chord the finished part is meshed at for the view (and each step's result is checked at). */
const displayChord = (size, tol) => tol || Math.min(0.05, Math.max(0.004, 2.5e-4 * size));
/** Features this build knows; any other type falls back. */
/** 0.16 MW.943: why the planar sweep refuses a path or an orientation that the sweep along the path (sweepAlong) then builds. */
const SWEEP_ALONG = new Set(['sweep_path_edge', 'sweep_path', 'sweep_path_closed', 'sweep_path_plane', 'sweep_orient', 'sweep_oblique', 'sweep_anchor', 'sweep_corner', 'sweep_offset', 'sweep_twist_corner']);
/** MW.1508: the steps that are built here when they stand on a linked face, edge or point; any other takes the mesh kernel with the whole part. */
const ON_LINKED = new Set(['sketch', 'sketch3d', 'plane', 'axis', 'point', 'extrude', 'revolve', 'hole', 'mirror']);
export const KRN_BUILT = new Set(['boundaryfill', 'sketch', 'sketch3d', 'plane', 'axis', 'point', 'extrude', 'revolve', 'hole', 'lpattern', 'cpattern', 'pointpattern', 'mirror', 'fillet', 'chamfer', 'shell', 'draft', 'sweep', 'pipe', 'loft', 'helix', 'combine', 'offsetbody', 'movebody', 'scalebody', 'split', 'separate', 'removebody', 'pathpattern', 'weld', 'rib', 'envelope', 'cells', 'web', 'panels', 'shape', 'gear', 'slidepocket', 'outlines', 'heal', 'toolgroove', 'offsetface', 'moveface']);   // heal (0.16 MW.1187): the nurbs engine's own heal; shape (0.15 MW.667): the Tube and a whole Box, Cylinder, Cone, Sphere, Torus or spherical Dome; any other ready shape falls back   // helix (0.13 MW.2): a reference curve, no solid; coil is not here: it is built by the mesh kernel, so krn-build.js falls back (a spline sweep in smlib is approximate)

let nativeSeq = 0;   // the tags of solids smlib builds itself: unique across rebuilds, so a checkpoint's face names stay its own
const stripSmlib = (n) => String(n).replace(/#\d+$/, '').replace(/\.f\d+$/, '');   // rows.js: #<k>; convert.js fromCcNurbs: .f<k>
const TAU = 2 * Math.PI, wrap = (a) => a - TAU * Math.floor(a / TAU);

// ------------------------------------------------------------------------------------------------ checkpoints

const CP = { K: null, list: [], held: new Map() };
const CP_MAX = 24;
const dispose = (K, b) => { if (!b) return; try { const en = b.engine === 'smlib' ? K.reg.get('smlib') : K.reg.get('nurbs'); if (en && (b.engine !== 'smlib' || en.loaded)) en.dispose(b.h); } catch { /* gone with its engine */ } };
const hold = (b) => { if (b) CP.held.set(b.h, (CP.held.get(b.h) || 0) + 1); };
function release(b) {
  if (!b) return;
  const n = (CP.held.get(b.h) || 0) - 1;
  if (n > 0) CP.held.set(b.h, n); else { CP.held.delete(b.h); dispose(CP.K, b); }
}
const relList = (L) => { for (const e of L) release(e.b); };
function cpDrop(from) { while (CP.list.length > from) relList(CP.list.pop().bodies); }
/** Free the middle checkpoint whose neighbours are closest, so the ones left stay evenly spread (the newest two always stay). */
function cpThin() {
  const L = CP.list;
  if (L.length < 4) return false;
  let at = 1, gap = Infinity;
  for (let i = 1; i < L.length - 2; i++) { const g = L[i + 1].n - L[i - 1].n; if (g < gap) { gap = g; at = i; } }
  relList(L.splice(at, 1)[0].bodies);
  return true;
}
/** Free every solid the checkpoints hold (the add-on switched off, the worker shut down, an engine lost its solids). */
export function clearCheckpoints() { cpDrop(0); CP.held.clear(); CP.K = null; }
export const checkpointCount = () => CP.list.length;

// ------------------------------------------------------------------------------------------------ small geometry

/** Where a 2-D point is nearest a profile segment (line, arc or circle): the distance. */
function segDist(s, p) {
  if (s.type === 'line') { const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], L2 = dx * dx + dy * dy || 1, u = Math.max(0, Math.min(1, ((p[0] - s.a[0]) * dx + (p[1] - s.a[1]) * dy) / L2)); return Math.hypot(p[0] - s.a[0] - u * dx, p[1] - s.a[1] - u * dy); }
  const d = Math.abs(Math.hypot(p[0] - s.c[0], p[1] - s.c[1]) - s.r);
  if (s.type === 'circle') return d;
  const a = arcOf(s), ang = Math.atan2(p[1] - s.c[1], p[0] - s.c[0]);
  if (wrap(a.sg * (ang - a.aa)) <= a.sweep + 1e-9) return d;
  return Math.min(Math.hypot(p[0] - s.a[0], p[1] - s.a[1]), Math.hypot(p[0] - s.b[0], p[1] - s.b[1]));
}
function arcOf(s) {
  const aa = Math.atan2(s.a[1] - s.c[1], s.a[0] - s.c[0]), am = Math.atan2(s.mid[1] - s.c[1], s.mid[0] - s.c[0]), ab = Math.atan2(s.b[1] - s.c[1], s.b[0] - s.c[0]);
  const sg = wrap(am - aa) < wrap(ab - aa) ? 1 : -1;
  return { sg, aa, sweep: wrap(sg * (ab - aa)) || TAU };
}
/** A sketch loop's segments as the 3-D curves the engines take ({ kind: 'line' | 'arc' | 'circle', … }). */
function curves3(segs, frame, circleCcw = true) {
  const W = (p) => V.toWorld(frame, p[0], p[1]);
  return segs.map((s) => {
    if (s.type === 'line') return { kind: 'line', a: W(s.a), b: W(s.b) };
    if (s.type === 'circle') return { kind: 'circle', c: W(s.c), x: frame.x, y: circleCcw ? frame.y : V.mul(frame.y, -1), r: s.r };
    if (s.type !== 'arc') throw new Refuse('spline_side');
    const a = arcOf(s);
    return { kind: 'arc', c: W(s.c), x: frame.x, y: V.mul(frame.y, a.sg), r: s.r, t0: a.sg * a.aa, t1: a.sg * a.aa + a.sweep };
  });
}
/** MW.1716: a closed spline by its control points (its seam is at the first of them). */
function closedSpline(g, P) {
  const bs = SPL.controlCurve(P, { closed: true, deg: g.bs.deg }), at = SPL.pointAt(bs, SPL.domain(bs)[0]);
  return { ...g, bs, a: at, b: at, closed: true };
}
/** A loft section's curves: as curves3, and a spline too where the section comes from a 3D sketch (MW.1716). */
function sectionCurves3(s, circleCcw) {
  if (!s.space) return curves3(s.segs, s.frame, circleCcw);
  return s.segs.map((g) => {
    if (g.type !== 'spline') return curves3([g], s.frame, circleCcw)[0];
    const W = (q) => V.toWorld(s.frame, q[0], q[1]);
    let bs = g.bs;
    if (bs.periodic) {   // the middle one of three turns: clamped at both ends, which the guided builder and the engine need
      const many = SPL.periodicCurve(bs.P, bs.tau, 3, bs.deg), T = bs.tau[bs.n] - bs.tau[0];
      bs = CRV.segment({ deg: bs.deg, knots: many.knots, cvs: many.poles.map(W), w: null }, bs.tau[0] + T, bs.tau[0] + 2 * T);
    } else bs = { deg: bs.deg, knots: bs.knots, cvs: bs.poles.map(W) };
    const knots = bs.knots.slice(), cps = bs.cvs.map((q) => q.slice());
    return { kind: 'nurbs', degree: bs.deg, deg: bs.deg, knots, cps, cvs: cps, ...(g.closed ? { closed: true } : {}) };
  });
}
/** The box of 3-D curves along the world axes (a circle's and an arc's own extremes, not only their ends). */
function curveBox(list) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const put = (p) => { for (let k = 0; k < 3; k++) { if (p[k] < min[k]) min[k] = p[k]; if (p[k] > max[k]) max[k] = p[k]; } };
  for (const c of list) {
    if (c.kind === 'line') { put(c.a); put(c.b); continue; }
    const at = (th) => V.add(c.c, V.add(V.mul(c.x, c.r * Math.cos(th)), V.mul(c.y, c.r * Math.sin(th))));
    const t0 = c.kind === 'circle' ? 0 : c.t0, t1 = c.kind === 'circle' ? TAU : c.t1;
    put(at(t0)); put(at(t1));
    for (let k = 0; k < 3; k++) for (const th of [Math.atan2(c.y[k], c.x[k]), Math.atan2(c.y[k], c.x[k]) + Math.PI]) if (wrap(th - t0) <= t1 - t0) put(at(t0 + wrap(th - t0)));
  }
  return { min, max };
}
const frameOf = (o, x, y) => ({ o, x, y, n: V.cross(x, y) });
/** The point three planes share ({ n, d }: n · p = d), or null when they have none. */
function meet3(a, b, c) {
  const den = V.dot(a.n, V.cross(b.n, c.n));
  if (Math.abs(den) < 1e-12) return null;
  return V.mul(V.add(V.add(V.mul(V.cross(b.n, c.n), a.d), V.mul(V.cross(c.n, a.n), b.d)), V.mul(V.cross(a.n, b.n), c.d)), 1 / den);
}

// ------------------------------------------------------------------------------------------------ tools: plain exact topology per feature

/** The extent of an extrude along its sketch normal (blind, two directions, mid-plane, through all): { z0, h, sign }. */
function extent(f, ctx, frame) {
  const sign = (f.op === 'cut' ? -1 : 1) * (f.reverse ? -1 : 1);
  let h = f.depth, z0;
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
  if (!(h > 0)) fail(t('model.kernel.depth_zero'));
  return { z0, h, sign };
}

/**
 * 0.16: the tools of an extrude along a line. Outlines of lines only are sheared prisms written here (every face a plane, built and
 * joined on the `nurbs` engine). An outline with an arc or a circle has elliptic sides, which those records do not hold: each
 * closed loop is extruded along the line by the `smlib` engine (holes cut from the outline there) and stays in that engine.
 * Face names are the straight extrude's: `.side:<entity>`, `.start`, `.end`.
 */
async function leaned(f, ctx, { pr, sk, frame, groups, lean, z0, h, name, flip }) {
  const atL = (z) => V.add(frame.o, V.mul(V.add(frame.n, lean.s), z));
  // a leaning side is not offered to sketch on, as on the mesh kernel
  const cand = [{ ref: { face: 'start' }, frame: V.frameFor(V.mul(frame.n, -flip), atL(z0)) }, { ref: { face: 'end' }, frame: V.frameFor(V.mul(frame.n, flip), atL(z0 + h)) }];
  const straight = groups.every((g) => [g.outer, ...g.holes].every((l) => l.segs.every((s) => s.type === 'line')));
  const tools = straight
    ? groups.map((g) => ({ topo: prism(g, frame, z0, h, name, { lean: lean.s }), op: f.op }))
    : await ctx.leanedSolids({ f, frame, groups, lean, z0, h, name });
  ctx.candidates.set(f.id, cand);
  return { tools };
}


/** 0.16 MW.1189: a Box, Cylinder, Cone, Sphere or Torus with none of the option fields (no corner radius, frame, slice or flare). */
const WHOLE_KINDS = ['box', 'cylinder', 'cone', 'sphere', 'torus', 'dome'];
const wholeShape = (f) => WHOLE_KINDS.includes(f.kind) && (f.kind !== 'dome' || f.form !== 'ellipsoid') && ['radius', 'frame', 'sweep', 'start', 'tubeSweep', 'tubeStart', 'wall', 'bar', 'openX', 'openY', 'openZ', 'footFlare', 'topFlare'].every((k) => f[k] === undefined || f[k] === false || f[k] === 0 || (k === 'sweep' && f[k] === 360));
/**
 * The exact solid of a whole shape (faces named as the mesh kernel names them: start, end, side, a box's side:x0 x1 y0 y1): a box and a
 * cylinder as prisms, a cone, sphere and torus as a turn of their profile (kernel/shapes.js).
 */
function wholeShapeTools(f, ctx) {
  const prob = shapeProblem(f);
  if (prob) fail(t(prob));
  const frame = resolvePlane(f.plane, ctx), cut = f.op === 'cut';
  const dir = (cut ? -1 : 1) * (f.reverse ? -1 : 1);
  const a = (f.angle || 0) * Math.PI / 180;
  const ex = V.add(V.mul(frame.x, Math.cos(a)), V.mul(frame.y, Math.sin(a))), ey = V.add(V.mul(frame.x, -Math.sin(a)), V.mul(frame.y, Math.cos(a))), n = frame.n;
  const O = V.toWorld(frame, f.at[0], f.at[1]), up = V.mul(n, dir);
  const nm = (id) => `${f.id}.${id}`;
  let topo;
  if (f.kind === 'box') {
    const L = f.length, W = f.width, H = f.height, u0 = f.centred === false ? 0 : -L / 2, v0 = f.centred === false ? 0 : -W / 2, u1 = u0 + L, v1 = v0 + W;
    const segs = [{ type: 'line', a: [u0, v0], b: [u1, v0], id: 'side:y0' }, { type: 'line', a: [u1, v0], b: [u1, v1], id: 'side:x1' }, { type: 'line', a: [u1, v1], b: [u0, v1], id: 'side:y1' }, { type: 'line', a: [u0, v1], b: [u0, v0], id: 'side:x0' }];
    topo = prism({ outer: { segs, circleCcw: true }, holes: [] }, { o: O, x: ex, y: ey, n }, dir > 0 ? 0 : -H, H, (kind, s) => nm(s ? s.id : (kind === 'start') === (dir > 0) ? 'start' : 'end'));
  } else {
    // the profile in (r, z), r from the axis, counter-clockwise with the material on its left
    let poly;
    if (f.kind === 'cone' || f.kind === 'cylinder') {   // a cylinder is a cone of one radius: the turn of a rectangle (a prism of a circle fails the closed-solid check at some sizes)
      const r1 = f.diameter / 2, r2 = f.kind === 'cylinder' ? r1 : f.diameter2 / 2, H = f.height;
      // segment ids name the face each segment sweeps: base cap (start), slanted side, top cap (end); the axis sweeps nothing
      const pts = [[0, 0], ...(r1 > 0 ? [[r1, 0]] : []), ...(r2 > 0 ? [[r2, H]] : []), [0, H]];
      const ids = [...(r1 > 0 ? ['start'] : []), 'side', ...(r2 > 0 ? ['end'] : []), 'axis'];
      poly = pts.map((p, k) => ({ p, id: ids[k] }));
    } else if (f.kind === 'sphere') {
      const R = f.diameter / 2;
      poly = [{ p: [0, -R], id: 'side', arc: { c: [0, 0], ccw: true } }, { p: [0, R], id: 'axis' }];
    } else if (f.kind === 'dome') {   // 0.16 MW.1138: a slice of a sphere (the sphere form): the base on the plane, one arc up to the axis
      const a = f.diameter / 2, h = f.height, R = (a * a + h * h) / (2 * h);
      poly = [{ p: [0, 0], id: 'start' }, { p: [a, 0], id: 'side', arc: { c: [0, h - R], ccw: true } }, { p: [0, h], id: 'axis' }];
    } else {   // torus: the tube's circle as two half arcs
      const R = f.diameter / 2, r = f.diameter2 / 2;
      poly = [{ p: [R + r, 0], id: 'side', arc: { c: [R, 0], ccw: true } }, { p: [R - r, 0], id: 'side', arc: { c: [R, 0], ccw: true } }];
    }
    topo = revolved([poly], O, up, ex, (i, li) => (typeof i === 'string' ? nm(i) : nm(poly[i].id)));
  }
  const flip = cut ? -1 : 1;   // the face a cut leaves looks into the hole
  ctx.candidates.set(f.id, f.kind === 'box' || f.kind === 'cylinder' ? [{ ref: { face: 'start' }, frame: V.frameFor(V.mul(up, -flip), O) }, { ref: { face: 'end' }, frame: V.frameFor(V.mul(up, flip), V.add(O, V.mul(up, f.height))) }] : []);
  return { tools: [{ topo, op: f.op }] };
}

/** vec.js matrices (column by column): none, and a file's Z up to PartCraft's Y up. */
const V_SAME = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], Z_UP_TO_Y = [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1];
const TOOLS = {
  // FX.1391: an imported body that kept the STEP file's exact solids (import-topo.js) is built from them, placed as its triangles are
  // (kernel.js meshImport: the units' scale, and the file's Z up becomes Y up)
  async import(f, ctx) {
    const scale = IMPORT_UNITS[f.units] ?? 1, up = f.up === 'y' ? V_SAME : Z_UP_TO_Y;
    let n = 0;
    ctx.candidates.set(f.id, []);
    return { tools: f.topo.map((t0) => {
      const bare = { ...t0, box: boxOf(t0.vertices, t0.edges, t0.faces) };
      const placed = moveTopo(scale === 1 ? bare : scaleTopo(bare, [scale, scale, scale], [0, 0, 0]), up);
      return { topo: renameTopo(isNoImportPlace(f.place) ? placed : moveTopo(placed, matrix4(f.place)), () => `${f.id}.face:${n++}`), op: f.op || 'add' };   // MW.1648: then the step's placement
    }) };
  },
  // 0.15 MW.667: a whole Tube of any profile as an exact prism (the same face names as shape-mesh.js); 0.16 MW.1026: a polygon
  // or rounded-end Tube cut by angle too
  async shape(f, ctx) {
    if (wholeShape(f)) return wholeShapeTools(f, ctx);   // 0.16 MW.1189: a whole Box, Cylinder, Cone, Sphere or Torus; 2026-12-22 (s-3215): added, cut and intersected too, not only as a new body
    if (!tubeExact(f) || shapeHasFlare(f)) throw new Fallback(f.id, 'feature_type', { label: FEATURE_LABELS.shape });   // 0.16 MW.1049: a flared bar is built by the mesh kernel
    const prob = shapeProblem(f);
    if (prob) fail(t(prob));
    const frame = resolvePlane(f.plane, ctx), cut = f.op === 'cut';
    const dir = (cut ? -1 : 1) * (f.reverse ? -1 : 1), flip = cut ? -1 : 1;
    const a = (f.angle || 0) * Math.PI / 180;
    const ex = V.add(V.mul(frame.x, Math.cos(a)), V.mul(frame.y, Math.sin(a))), ey = V.add(V.mul(frame.x, -Math.sin(a)), V.mul(frame.y, Math.cos(a))), n = frame.n;
    const O = V.toWorld(frame, f.at[0], f.at[1]), up = V.mul(n, dir), H = f.height;
    // the round tube of 0.14 is the same two circles (tube-profile.js reads it as such)
    const { outer, inner } = tubeSpecs(f);
    const group = shapeSweep(f) < 360 ? { outer: { segs: tubeLoop(f), circleCcw: true }, holes: [] }
      : { outer: { segs: tubeOutline(outer, 'side'), circleCcw: true }, holes: inner ? [{ segs: reverseSegs(tubeOutline(inner, 'inner')), circleCcw: false }] : [] };
    const name = (kind, s) => `${f.id}.${s ? s.id : (kind === 'start') === (dir > 0) ? 'start' : 'end'}`;   // i18n-ignore: face names (identifiers); start is the face on the plane
    const topo = prism(group, { o: O, x: ex, y: ey, n }, dir > 0 ? 0 : -H, H, name);
    const face = (kind, outward, p, entity) => ({ ref: { face: kind, ...(entity ? { entity } : {}) }, frame: V.frameFor(V.mul(outward, flip), p) });
    ctx.candidates.set(f.id, [face('start', V.mul(up, -1), O), face('end', up, V.add(O, V.mul(up, H))),
      ...tubeSides(f, { O, ex, ey, n }, dir).filter((x) => x.plane && x.outer).map((x) => face('side', x.plane.n, x.plane.p, x.entity))]);
    return { tools: [{ topo, op: f.op }] };
  },
  // 0.16 MW.1072: the ratchet wheel as an exact prism (planes for the steep faces and backs, cylinders for tips, fillets, roots and the bore);
  // the other gear kinds are the mesh kernel's. Face names: start, end, tip:k, flank:k, fillet:k, root:k, back:k, bore, boreflat (as gear-mesh.js where the face is the same)
  async gear(f, ctx) {
    if (f.kind !== 'ratchet') throw new Fallback(f.id, 'feature_type', { label: FEATURE_LABELS[f.type] || f.type });
    const prob = ratchetProblem(f);
    if (prob) fail(t(prob[0], prob[1] || {}));
    const frame = resolvePlane(f.plane, ctx), cut = f.op === 'cut';
    const dir = (cut ? -1 : 1) * (f.reverse ? -1 : 1), flip = cut ? -1 : 1;
    const a = (f.angle || 0) * Math.PI / 180;
    const ex = V.add(V.mul(frame.x, Math.cos(a)), V.mul(frame.y, Math.sin(a))), ey = V.add(V.mul(frame.x, -Math.sin(a)), V.mul(frame.y, Math.cos(a))), n = frame.n;
    const O = V.toWorld(frame, f.at[0], f.at[1]), up = V.mul(n, dir), H = f.width;
    const bore = f.bore > 0 ? boreSegs(f) : null;
    const group = { outer: { segs: ratchetSegs(f), circleCcw: true }, holes: bore ? [{ segs: reverseSegs(bore), circleCcw: false }] : [] };
    const name = (kind, s) => `${f.id}.${s ? s.id : (kind === 'start') === (dir > 0) ? 'start' : 'end'}`;   // i18n-ignore: face names (identifiers); start is the face on the plane
    const topo = prism(group, { o: O, x: ex, y: ey, n }, dir > 0 ? 0 : -H, H, name);
    const face = (kind, outward, p) => ({ ref: { face: kind }, frame: V.frameFor(V.mul(outward, flip), p) });
    ctx.candidates.set(f.id, [face('start', V.mul(up, -1), O), face('end', up, V.add(O, V.mul(up, H)))]);
    return { tools: [{ topo, op: f.op }] };
  },
  // 0.15 MW.387: Solid from outlines. Each closed sketch is an exact prism both ways along its normal (outlines.js' length rule, the same as the mesh kernel's);
  // the prisms are intersected one by one on the nurbs engine and handed back as one tool with the feature's operation. A sketch of several separate regions is the mesh kernel's.
  async outlines(f, ctx) {
    const picks = [];
    for (const id of f.sketches) {
      const sf = ctx.part.features.find((g) => g.id === id), frame = ctx.frames.get(id);
      if (!sf || sf.type !== 'sketch' || !frame) fail(t('outlines.err.gone'));
      const pr = profile(sf.sketch, ctx.part.resolution);
      picks.push({ id, name: sf.name, frame, sk: sf.sketch, pr, closed: !pr.error && pr.loops.length > 0 });
    }
    const prob = outlinesProblem(picks);
    if (prob) fail(t(prob.key, prob.vars));
    const halves = outlineHalf(picks.map((p) => p.frame), picks.map((p) => p.pr.loops.flat().map((q) => V.toWorld(p.frame, q[0], q[1]))));
    const prisms = [];
    for (let i = 0; i < picks.length; i++) {
      const p = picks[i], pc = profileCurves(p.sk);
      if (pc.error) fail(pc.error);
      const groups = orientLoops(pc.loops);
      if (groups.length !== 1) throw new Refuse('outlines_regions');
      const h = halves[i];
      const pr = prism(groups[0], p.frame, -h, 2 * h, (kind, s) => `${f.id}.o${i}.${kind}${s ? ':' + s.id : ''}`);   // i18n-ignore: face names (identifiers)
      prisms.push(pr);
    }
    const tool = await ctx.intersectedSolid(prisms, f.op, () => fail(t('outlines.err.empty')));
    return { tools: [tool], info: { outlines: picks.length, halves } };
  },
  async extrude(f, ctx) {
    let { sk, frame: sketchFrame } = sketchOf(ctx, f.sketch);
    ({ f, sk } = thinFeature(f, sk, fail));   // MW.168: Thin wall
    // MW.6: the start plane (the sketch plane, an offset from it, or a face); everything below is measured from it
    const frame = startFrame(f, sketchFrame, { fail, resolvePlane, ctx, run: (f.op === 'cut' ? -1 : 1) * (f.reverse ? -1 : 1) });
    const pr = profile(sk, ctx.part.resolution);
    if (pr.error) fail(pr.error);
    if (!pr.loops.length) fail(t('model.kernel.no_profile_extrude'));
    if (!OPS[f.op]) throw new Refuse('new_body');
    const pc = profileCurves(sk);
    if (pc.error) fail(pc.error);
    const groups = f.regions?.length ? groupsOf(pc.loops, regionsAt(pc.loops, f.regions, fail)) : orientLoops(pc.loops);
    const name = (kind, s) => `${f.id}.${kind}${s ? ':' + s.id : ''}`;   // i18n-ignore: face names (identifiers)
    const flip = f.op === 'cut' ? -1 : 1;
    const sides = () => sideCandidates(sk, pr.loops, frame, pr.curves, f.op, (a, b, eps) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
      let nn = [dy / l, -dx / l];
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if (insideLoops(pr.loops, [m[0] + nn[0] * eps, m[1] + nn[1] * eps])) nn = [-nn[0], -nn[1]];
      return { n: V.add(V.mul(frame.x, nn[0]), V.mul(frame.y, nn[1])), p: V.toWorld(frame, ...a) };
    });
    const at = (z) => V.add(frame.o, V.mul(frame.n, z));

    if (f.twist && !f.dir) throw new Refuse('twist_facets');   // 0.14 MW.226: twisted sides are stepped facets, which the mesh kernel makes (twist-mesh.js)

    // 0.16: Direction: Along a line (extrude-dir.js). The sheared prism: level z above the start plane is the outline moved by
    // z · s. A depth along the line is a height of depth · cos(angle to the sketch normal); "square to the sketch" is the height.
    let lean = null;
    if (f.taperEdges?.length && (f.taper || (f.two && f.taper2))) fail(t('model.taper.edges_exact'));   // the default kernel builds it
    if (f.dir) {
      if (f.twist) fail(t('model.extrude_dir.twist'));
      if (f.taper) fail(t('model.extrude_dir.taper'));
      lean = leanOf(isTakenKind(f.dir) ? extrudeDirOf(f, ctx) : resolveDir(f.dir, ctx).d, frame.n);
      if (lean.why) fail(t(lean.why));
    }

    if (!['upto', 'next', 'vertex', 'offset'].includes(f.end)) {
      const kd = lean && !f.depthSq ? lean.cos : 1;
      const { z0, h, sign } = extent(kd === 1 ? f : { ...f, depth: f.depth * kd, depth2: f.depth2 * kd }, ctx, frame);
      if (lean) return leaned(f, ctx, { sk, pr, frame, groups, lean, z0, h, name, flip });
      // a taper leans the sides in about the sketch plane, along the extrude's own direction: at a distance w from the sketch
      // the section is drawn in by w · tan(taper) (brep-design.js extrudeExt: the same rule)
      const tn = f.taper ? Math.tan(f.taper * Math.PI / 180) * sign : 0;
      // 0.14 MW.341: Mid-plane or a second direction with a taper: two tapered halves from the sketch plane, each by its own angle
      const halves = (f.end === 'mid' || (f.two && f.end === 'blind')) && (f.taper || (f.two && f.taper2));
      let tools;
      if (halves) {
        const tan1 = Math.tan((f.taper || 0) * Math.PI / 180), tan2 = Math.tan((f.end === 'mid' || f.taper2 == null ? f.taper || 0 : f.taper2) * Math.PI / 180);
        const d1 = f.end === 'mid' ? h / 2 : f.depth, d2 = f.end === 'mid' ? h / 2 : f.depth2;
        const parts = [{ z0: sign > 0 ? 0 : -d1, h: d1, tn: tan1 * sign, k: 'side' }, { z0: sign > 0 ? -d2 : 0, h: d2, tn: -tan2 * sign, k: 'side2' }];   // i18n-ignore: face-name kinds
        tools = parts.flatMap((q) => groups.map((g) => ({
          topo: prism(g, frame, q.z0, q.h, (kind, s) => name(kind === 'side' ? q.k : kind, s), q.tn ? { d0: q.z0 * q.tn, d1: (q.z0 + q.h) * q.tn } : {}), op: f.op })));
      } else tools = groups.map((g) => ({ topo: prism(g, frame, z0, h, name, tn ? { d0: z0 * tn, d1: (z0 + h) * tn } : {}), op: f.op }));
      // faces a sketch can sit on: the same frames the mesh kernel offers (kernel.js extrude); a tapered side is not offered
      const cand = [{ ref: { face: 'start' }, frame: V.frameFor(V.mul(frame.n, -flip), at(z0)) }, { ref: { face: 'end' }, frame: V.frameFor(V.mul(frame.n, flip), at(z0 + h)) }];
      if (!tn && !halves) cand.push(...sides());
      ctx.candidates.set(f.id, cand);
      return { tools };
    }

    // 0.16 MW.1073: along a line, an end that is a plain height is built here: a vertex, and a face (or an offset from it) parallel to
    // the sketch. A slanted face and the next face are the mesh kernel's (Fallback 'extrude_to': the page says so, nothing is approximated).
    if (lean) {
      if (f.taper) throw new Refuse('taper_to');
      if (f.two) throw new Refuse('extrude_to_two');
      const s = (f.op === 'cut' ? -1 : 1) * (f.reverse ? -1 : 1), u = V.mul(frame.n, s);
      let b;
      if (f.end === 'vertex') {
        if (!f.vertex) fail(t('model.brep_design.vertex_pick'));
        b = V.dot(V.sub(ctx.pointOf(f.vertex), frame.o), u);
        if (b <= 1e-9) fail(t('model.brep_design.vertex_behind'));
      } else if (f.end === 'upto' || f.end === 'offset') {
        if (!f.upto) fail(t('model.brep_design.upto_pick'));
        const tp = resolvePlane(f.upto, ctx);
        if (Math.abs(V.dot(tp.n, frame.n)) < 1 - 1e-9) throw new Fallback(f.id, 'extrude_to');
        let o = tp.o;
        if (f.end === 'offset') { const side = Math.sign(V.dot(u, tp.n)) || 1; o = V.sub(tp.o, V.mul(tp.n, side * f.offset)); }
        b = V.dot(V.sub(o, frame.o), u);
        if (b <= 1e-9 * Math.max(1, V.len(V.sub(o, frame.o)))) fail(t('model.brep_design.upto_behind'));
      } else throw new Fallback(f.id, 'extrude_to');
      if (!(b > 0)) fail(t('model.brep.depth_positive'));
      return leaned(f, ctx, { sk, pr, frame, groups, lean, z0: s > 0 ? 0 : -b, h: b, name, flip });
    }

    // ---- up to a face, an offset from it, a vertex, the next face (brep-design.js extrudeExt: the same rules, the same names:
    // start = the cap at the sketch, end = the face it stops at)
    if (f.taper) throw new Refuse('taper_to');
    if (f.two) throw new Refuse('extrude_to_two');
    const s = (f.op === 'cut' ? -1 : 1) * (f.reverse ? -1 : 1), u = V.mul(frame.n, s);
    const polyPts = groups.flatMap((g) => [g.outer, ...g.holes]).flatMap((l) => l.segs.flatMap((sg) => (sg.type === 'circle' ? [[sg.c[0] + sg.r, sg.c[1]], [sg.c[0] - sg.r, sg.c[1]], [sg.c[0], sg.c[1] + sg.r], [sg.c[0], sg.c[1] - sg.r]] : sg.type === 'arc' ? [sg.a, sg.mid, sg.b] : [sg.a]))).map((p) => V.toWorld(frame, p[0], p[1]));
    let b = 0, clip = null;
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
    const long = (far, nm) => groups.map((g) => prism(g, frame, s > 0 ? 0 : -far, far, nm));
    if (f.end === 'upto' || f.end === 'offset') {
      if (!f.upto) fail(t('model.brep_design.upto_pick'));
      const tp = resolvePlane(f.upto, ctx);
      let o = tp.o;
      if (f.end === 'offset') { const side = Math.sign(V.dot(u, tp.n)) || 1; o = V.sub(tp.o, V.mul(tp.n, side * f.offset)); }
      toPlane(o, tp.n, 'upto');
    } else if (f.end === 'vertex') {
      if (!f.vertex) fail(t('model.brep_design.vertex_pick'));
      b = V.dot(V.sub(ctx.pointOf(f.vertex), frame.o), u);
      if (b <= 1e-9) fail(t('model.brep_design.vertex_behind'));
    } else {
      const r = bodyRange(ctx, frame);
      if (!r) fail(t('model.brep_design.next_no_body'));
      const far = (s > 0 ? r[1] : -r[0]) + 1 + 0.01 * (r[1] - r[0]);
      if (far <= 1e-9) fail(t('model.brep_design.next_nothing_side'));
      // the nearest flat face of the body the long prism meets (not the prism's own walls and caps)
      const pre = f.id + '.probe', hit = await ctx.common(long(far, (kind, sg) => `${pre}.${kind}${sg ? ':' + sg.id : ''}`));   // i18n-ignore: face names (identifiers)
      let best = null;
      const sc = Math.max(1, far);
      for (const fc of hit.faces) {
        if (fc.name.startsWith(pre) || !fc.ts.length) continue;
        const lo = Math.min(...fc.ts.map((p) => V.dot(V.sub(p, frame.o), u))), mid = V.dot(V.sub(fc.row.at, frame.o), u);
        if (!best || lo < best.lo - 1e-7 * sc || (Math.abs(lo - best.lo) <= 1e-7 * sc && mid < best.mid)) best = { lo, mid, fc };
      }
      if (!best) fail(t('model.brep_design.next_no_face'));
      if (best.fc.row.type !== 'plane') fail(t('model.brep_design.next_curved'));
      toPlane(best.fc.row.o, best.fc.row.n, 'next');
    }
    if (!(b > 0)) fail(t('model.brep.depth_positive'));
    let tools;
    if (!clip) tools = groups.map((g) => ({ topo: prism(g, frame, s > 0 ? 0 : -b, b, (kind, sg) => name(kind === 'side' ? 'side' : (kind === 'start') === (s > 0) ? 'start' : 'end', sg)), op: f.op }));
    else {
      // the long prism cut back to the face's plane: the half space on the sketch's side as a slab far wider than the prism
      // (exact Booleans on the nurbs engine); the cut face is the end, the prism's own far cap is gone
      const span = 4 * (b + Math.max(1, ...polyPts.map((x) => V.len(V.sub(x, clip.o))))), cf = V.frameFor(clip.n, clip.o);
      const q = [[-span, -span], [span, -span], [span, span], [-span, span]];
      const slab = prism({ outer: { segs: q.map((p, i) => ({ type: 'line', a: p, b: q[(i + 1) % 4], id: 'c' + i })), circleCcw: true }, holes: [] }, cf, -span, span, (kind, sg) => (kind === 'end' ? `${f.id}.end` : `${f.id}.clip:${kind}${sg ? sg.id : ''}`));   // i18n-ignore: face names (identifiers)
      const parts = long(b, (kind, sg) => (kind === 'side' ? name('side', sg) : (kind === 'start') === (s > 0) ? name('start') : `${f.id}.far`));   // i18n-ignore: a face name (identifier)
      tools = [];
      for (const p of parts) tools.push({ topo: await ctx.clipped(p, slab), op: f.op });
    }
    const cand = [{ ref: { face: 'start' }, frame: V.frameFor(V.mul(u, -flip), frame.o) }, { ref: { face: 'end' }, frame: clip ? V.frameFor(V.mul(clip.n, flip), clip.o) : V.frameFor(V.mul(u, flip), V.add(frame.o, V.mul(u, b))) }];
    cand.push(...sides());
    ctx.candidates.set(f.id, cand);
    return { tools };
  },

  revolve(f, ctx) {
    let { sk, frame: sketchFrame } = sketchOf(ctx, f.sketch);
    const frame = startFrame(f, sketchFrame, { fail, resolvePlane, ctx });   // MW.6
    let axis, a2, b2;
    if (f.axis && typeof f.axis === 'object') {
      const ax = resolveDir(f.axis, ctx);
      const world = worldAxisRefusal(f.axis, ax, frame);   // MW.1246: Axis = World X / Y / Z
      if (world) fail(world);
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
    const skNoAxis = axis.construction ? sk : { ...sk, entities: sk.entities.map((e) => (e.id === axis.id ? { ...e, construction: true } : e)) };
    if (f.thin) sk = thinFeature(f, skNoAxis, fail).sk;   // MW.168
    let pr = profile(f.thin ? sk : skNoAxis, ctx.part.resolution), pc = profileCurves(f.thin ? sk : skNoAxis);
    if (pr.error && !axis.construction && !f.thin) { pr = profile(sk, ctx.part.resolution); pc = profileCurves(sk); }
    if (pr.error) fail(pr.error);
    if (!pr.loops.length) fail(t('model.kernel.no_profile_revolve'));
    if (pc.error) fail(pc.error);
    if (!OPS[f.op]) throw new Refuse('new_body');
    const scale = Math.max(1, ...pr.loops.flat().map((p) => Math.hypot(p[0] - a2[0], p[1] - a2[1])));
    let pos = 0, neg = 0;
    for (const p of pr.loops.flat()) {
      const s = -u[1] * (p[0] - a2[0]) + u[0] * (p[1] - a2[1]);
      if (s > 1e-7 * scale) pos++; else if (s < -1e-7 * scale) neg++;
    }
    if (pos && neg) fail(t('model.kernel.profile_crosses_axis'));
    const side = neg ? -1 : 1, n2 = [-u[1] * side, u[0] * side];
    const U3 = V.add(V.mul(frame.x, u[0]), V.mul(frame.y, u[1])), N3 = V.add(V.mul(frame.x, n2[0]), V.mul(frame.y, n2[1]));
    const A = V.toWorld(frame, ...a2);
    ctx.axes.set(f.id, { o: A, d: U3 });
    // the profile in (r, z): r from the axis, z along it; then each loop counter-clockwise there with the material on its left
    const rz = (q) => { const d = [q[0] - a2[0], q[1] - a2[1]]; return [Math.max(0, d[0] * n2[0] + d[1] * n2[1]), d[0] * u[0] + d[1] * u[1]]; };
    const rzc = (q) => { const d = [q[0] - a2[0], q[1] - a2[1]]; return [d[0] * n2[0] + d[1] * n2[1], d[0] * u[0] + d[1] * u[1]]; };
    const loops = pc.loops.map((l) => ({
      poly: l.poly.map(rz),
      // a whole circle is two half arcs (a torus's two halves keep the circle's name)
      segs: l.segs.flatMap((s) => {
        if (s.type === 'circle') { const c = rzc(s.c), p = [c[0] + s.r, c[1]], q = [c[0] - s.r, c[1]]; return [{ id: s.id, type: 'arc', a: p, b: q, c, r: s.r, mid: [c[0], c[1] + s.r] }, { id: s.id, type: 'arc', a: q, b: p, c, r: s.r, mid: [c[0], c[1] - s.r] }]; }
        return [{ ...s, a: rz(s.a), b: rz(s.b), ...(s.type === 'arc' ? { c: rzc(s.c), mid: rz(s.mid) } : {}) }];
      }),
    }));
    const spin = revolveSpin(f, { A, U: U3, N: N3, loops: loops.map((l) => l.poly) }, { fail, plane: (r) => resolvePlane(r, ctx), point: (r) => ctx.pointOf(r) });
    const from = sweepStart(U3, N3, spin), cap = (i) => (spin.back && i === 'start' ? 'end' : spin.back && i === 'end' ? 'start' : i);   // i18n-ignore: cap names
    const angle = Math.abs(spin.angle - 360) > 1e-9 ? spin.angle * Math.PI / 180 : TAU;
    const tools = [];
    for (const g of orientLoops(loops)) {
      // a hole in the profile is a ring-shaped void of the same solid: every loop's faces go into one tool
      const polys = [g.outer, ...g.holes].map((loop) => loop.segs.map((s) => (s.type !== 'arc' ? { p: s.a, id: s.id } : { p: s.a, id: s.id, arc: { c: s.c, ccw: arcOf(s).sg > 0 } })));
      tools.push({ topo: revolved(polys, A, U3, from, (i, li) => (typeof i === 'string' ? `${f.id}.${cap(i)}` : `${f.id}.side:${polys[li][i].id}`), { angle }), op: f.op });   // i18n-ignore: face names (identifiers)
    }
    ctx.candidates.set(f.id, sideCandidates(sk, pr.loops, frame, pr.curves, f.op, (a, b, eps) => {
      const d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d);
      if (Math.abs(d[0] * u[0] + d[1] * u[1]) > 1e-9 * l) return null;
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const up = insideLoops(pr.loops, [m[0] + u[0] * eps, m[1] + u[1] * eps]);
      const tt = (a[0] - a2[0]) * u[0] + (a[1] - a2[1]) * u[1];
      return { n: V.mul(U3, up ? -1 : 1), p: V.add(A, V.mul(U3, tt)) };
    }));
    return { tools, ...(spin.found ? { spinAngle: spin.angle } : {}) };
  },

  hole(f0, ctx) {
    const f = holeMade(f0);   // 0.14 MW.552: a hole that follows the Print clearance is made larger
    const { sk, frame: sketchFrame } = sketchOf(ctx, f.sketch);
    const frame = startFrame(f, sketchFrame, { fail, resolvePlane, ctx, run: f.reverse ? 1 : -1 });   // MW.1754
    const pts = loosePoints(sk).filter((p) => !p.construction);
    if (!pts.length) fail(t('model.kernel.hole_points'));
    if (!(f.d > 0)) fail(t('model.kernel.hole_diameter_zero'));
    const thread = f.kind === 'tapped' ? holeThread(f.size) : null;
    if (f.kind === 'tapped' && !thread) fail(t('model.kernel.thread_size'));
    if (thread && f.modelled) throw new Refuse('thread_modelled');
    if (farApplies(f)) throw new Refuse('far_side');   // 0.14 MW.189: the far side is the mesh kernel's
    if (holeShapeProblem(f)) fail(t(holeShapeProblem(f)[0]));   // 0.15 MW.649
    if (f.printShape && f.printShape !== 'round') throw new Refuse('print_shape');   // 0.15 MW.649: a roofed hole is the mesh kernel's
    if (f.kind === 'nut') throw new Refuse('nut_pocket');   // 0.14 MW.159: the six-sided pocket is the mesh kernel's
    if (f.corners) throw new Refuse('four_corners');   // 0.15 MW.741: the face's rectangle is read by the mesh kernel
    if (f.kind === 'rivetnut') { const bad = rivetProblem(f); if (bad) fail(t(...bad)); }   // 0.15 MW.734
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
    if (f.kind === 'csink' && !(f.csinkD > f.d)) fail(t('model.kernel.csink_wider'));
    const r = (thread ? thread[2] : f.d) / 2, din = V.mul(frame.n, sign);   // a tapped hole is drilled at the tap drill's size
    // 0.17 MW.1173: the taper of a simple or tapped hole (as the mesh kernel cuts it)
    const tp = (f.kind === 'simple' || f.kind === 'tapped') && f.taper ? Math.tan(f.taper * Math.PI / 180) : 0, rDeep = r - depth * tp;
    if (tp && !(rDeep > 1e-3)) fail(t('model.kernel.taper_closes', { depth: +depth.toFixed(2), d: +(2 * r).toFixed(3), angle: f.taper }));
    if (thread && tp) {
      const form = holeForm(f.size), g = threadDims(form, f.size, false);
      const bad = coneProblem(form, -tp, false) || (g && coneThinProblem(g, -tp, r, Math.min(depth, f.threadDepth || depth)));
      if (bad) fail(t(...bad));
    }
    // the hole's section in (radius, depth): one solid of revolution per point, its faces named as the mesh kernel names them
    let section;
    if (f.kind === 'cbore') section = [[0, 0, 'mouth'], [f.cboreD / 2, 0, 'cbore'], [f.cboreD / 2, f.cboreDepth, 'cfloor'], [r, f.cboreDepth, 'wall'], [r, depth, 'floor'], [0, depth, '']];
    else if (f.kind === 'csink') {
      const R = f.csinkD / 2, hc = (R - r) / Math.tan(f.csinkAngle * Math.PI / 360);
      if (!(hc > 0) || hc >= depth) throw new Refuse('csink_depth');
      section = [[0, 0, 'mouth'], [R, 0, 'csink'], [r, hc, 'wall'], [r, depth, 'floor'], [0, depth, '']];
    } else section = [[0, 0, 'mouth'], [r, 0, 'wall'], [tp ? rDeep : r, depth, 'floor'], [0, depth, '']];
    // MW.1754: a start under the surface is cut back to it
    const back = startMoves(f) && ctx.hasBody() ? holeStartBack(ctx.meshNow(), frame, pts.map((p) => V.toWorld(frame, p.x, p.y)), V.mul(din, -1), section[1][0]) : 0;
    if (back) {
      if (section[2][0] === section[1][0]) { section[0] = [0, -back, 'mouth']; section[1] = [section[1][0], -back, section[1][2]]; }
      else section.splice(0, 1, [0, -back, 'mouth'], [section[1][0], -back, 'entry']);   // i18n-ignore: face names (identifiers)
    }
    const poly = section.map(([rr, z]) => ({ p: [rr, z] }));
    const tools = pts.map((p) => ({ topo: revolved(poly, V.toWorld(frame, p.x, p.y), din, frame.x, (i) => `${f.id}.${section[i][2]}:${p.id}`), op: 'cut' }));   // i18n-ignore: face names (identifiers)
    ctx.holeAxes.set(f.id, pts.map((p) => ({ o: V.toWorld(frame, p.x, p.y), d: V.mul(frame.n, -sign) })));
    if (thread) {
      // the thread is cosmetic, as the mesh kernel draws it (dashed circles, the callout on the drawing)
      ctx.threads.set(f.id, { callout: holeCallout(f), modelled: false,
        list: pts.map((p) => ({ o: V.toWorld(frame, p.x, p.y), d: V.mul(frame.n, sign), r: thread[0] / 2, ...(tp ? { taper: -tp } : {}), depth: f.threadDepth || (f.through ? depth - 1 : depth), r0: Math.min(thread[2], holeMinor(f.size)) / 2, r1: thread[0] / 2 })) });
    }
    if (f.kind !== 'rivetnut') return { tools, count: pts.length };
    // 0.15 MW.734: the wall and the edge distance, on the body's facets before the hole is cut
    const rivet = rivetCheck(f, ctx.meshNow(), pts.map((p) => V.toWorld(frame, p.x, p.y)), din, depth, t);
    return { tools, count: pts.length, rivet, ...(rivet.warnings.length ? { warning: rivet.warnings.join(' ') } : {}) };
  },

  async lpattern(f, ctx) {
    if (Array.isArray(f.faces)) throw new Fallback(f.id, 'feature_type', { label: t('pattern.faces.label') });   // 0.16 MW.1329: the mesh kernel builds it, and the history says so
    const { d } = resolveDir(f.dir, ctx), seeds = f.bodies?.length ? null : seedTools(f, ctx), tools = [];
    const pl = patternPlaces(f, { dir: V.mul(d, f.reverse ? -1 : 1), dir2: second(f) ? resolveDir(f.dir2, ctx).d : null, layerDir: layerDirOf(f) ? resolveDir(layerDirOf(f), ctx).d : null,
      plane: (r) => resolvePlane(r, ctx), point: (r) => ctx.pointOf(r), boxes: () => (seeds ? seeds.map((sd) => exactBoxOfTopo(sd.topo)) : ctx.bodyBoxes(f.bodies)),
      points: () => (seeds ? seeds.map((sd) => ctx.topoPoints(sd.topo)) : ctx.bodyPoints(f.bodies)) });   // MW.1575
    if (pl.error) fail(pl.error);
    const cp = patternPlan(f, { part: ctx.part, frames: ctx.frames, total: pl.total, at: movedAt(f, (i) => V.translation(pl.offsets[i]), linearFrames(pl, second(f) ? resolveDir(f.dir2, ctx).d : null)), boxes: () => (seeds ? seeds.map((sd) => exactBoxOfTopo(sd.topo)) : ctx.bodyBoxes(f.bodies)) });   // MW.1242
    if (cp.error) fail(cp.error);
    const at = cp.at, pattern = { spacing: pl.spacing, spacing2: pl.spacing2, between: pl.between, dir: pl.dir, dir2: pl.dir2, layer: pl.layer, ...cp.info }, warn = cp.warning ? { warning: cp.warning } : {};
    if (f.bodies?.length) return { ...(await ctx.copies(cp.f, at, cp.scaleOf)), pattern, ...warn };
    const skip = activeSkips(cp.f);   // 0.13 MW.5
    for (let i = 1; i < pl.total; i++) if (!skip.has(i)) for (const sd of seeds) tools.push({ ...sd, topo: moveSized(sd.topo, cp, i, `@${f.id}#${i}`) });
    return { tools, pattern, ...warn };
  },
  async pointpattern(f, ctx) {   // 0.14 MW.540
    if (!f.sketch) fail(t('pointpattern.err.no_sketch'));
    const seeds = seedTools(f, ctx), { sk, frame } = sketchOf(ctx, f.sketch), tools = [];
    const pl = pointPlaces(f, sk, (x, y) => V.toWorld(frame, x, y));
    if (pl.error) fail(t('pointpattern.err.few'));
    const bad = [], notes = [], vars = f.values ? variableValues(ctx.part) : null;
    let unused = false;
    const place = movedAt(f, (k) => V.translation(pl.offsets[k]), sketchFrames(frame));   // MW.1263
    for (let i = 1; i < pl.total; i++) {
      if (pl.skip.has(i)) continue;
      let own = seeds;
      if (f.values?.[i]) {   // 0.15 MW.783: the seed is built again with this copy's sizes (what the exact engine refuses, it still refuses)
        const plan = copyPlan(ctx.part, f, i, vars);
        unused ||= plan.unused.length > 0;
        if (plan.errors.length) { bad.push([i, plan.errors.join('; ')]); continue; }
        if (plan.clones.size) {
          try {
            own = [];
            for (const id of f.seeds) {
              const c = plan.clones.get(id);
              if (!c) { own.push(...ctx.tools.get(id)); continue; }
              const undo = holdNotes(ctx, id);
              try {
                const out = (TOOLS[c.type] ? await TOOLS[c.type](c, ctx) : null) || {};
                if (!out.tools || out.tools.some((x) => !x.topo)) throw new Refuse('seed_swept');
                if (out.warning) notes.push(t('patternvals.warn.copy', { n: i, warning: out.warning }));
                own.push(...out.tools);
              } finally { undo(); }
            }
          } catch (e) { if (!(e instanceof FeatureError)) throw e; bad.push([i, e.message]); continue; }
        }
      }
      for (const sd of own) tools.push({ ...sd, topo: moveTopo(sd.topo, place(i), `@${f.id}#${i}`) });
    }
    if (bad.length) fail(copiesFailed(bad));
    if (unused) notes.push(t('patternvals.warn.unused'));
    return { tools, ...(notes.length ? { warning: notes.join(' ') } : {}) };
  },
  async cpattern(f, ctx) {
    if (Array.isArray(f.faces)) throw new Fallback(f.id, 'feature_type', { label: t('pattern.faces.label') });   // 0.16 MW.1329
    const { o, d } = resolveDir(f.axis, ctx);
    const seeds = f.bodies?.length ? null : seedTools(f, ctx), tools = [];
    const ring = ringCopies(f, o, d, () => (seeds ? seeds.map((sd) => exactBoxOfTopo(sd.topo)) : ctx.bodyBoxes(f.bodies)));   // MW.1020: layers along the axis; MW.1107: rings
    if (ring.error) fail(ring.error);
    const cp = patternPlan(f, { part: ctx.part, frames: ctx.frames, total: ring.total, at: movedAt(f, ring.at, circleFrames(o, d, ring.at, () => (seeds ? seeds.map((sd) => exactBoxOfTopo(sd.topo)) : ctx.bodyBoxes(f.bodies)), f.reverse)), ring: ring.rings, boxes: () => (seeds ? seeds.map((sd) => exactBoxOfTopo(sd.topo)) : ctx.bodyBoxes(f.bodies)) });   // MW.1242
    if (cp.error) fail(cp.error);
    const step = ring.step, pattern = { axis: { o, d }, step, ...cp.info }, warn = cp.warning ? { warning: cp.warning } : {};
    if (f.bodies?.length) return { ...(await ctx.copies(cp.f, cp.at, cp.scaleOf)), pattern, ...warn };
    const skip = activeSkips(cp.f);   // 0.13 MW.5
    for (let i = 1; i < ring.total; i++) if (!skip.has(i)) for (const sd of seeds) tools.push({ ...sd, topo: moveSized(sd.topo, cp, i, `@${f.id}#${i}`) });
    return { tools, pattern, ...warn };   // 0.14 MW.540
  },
  async mirror(f, ctx) {
    if (Array.isArray(f.faces)) throw new Fallback(f.id, 'feature_type', { label: mirrorWords('mirror.faces.label') });   // 0.16 MW.1582: the mesh kernel builds it, and the history says so
    const frame = resolvePlane(f.plane, ctx), M4 = V.reflection(frame.o, frame.n);
    if (f.seeds === 'body') return ctx.mirrored(f, M4);
    return { tools: seedTools(f, ctx).map((sd) => ({ ...sd, topo: moveTopo(sd.topo, M4, `@${f.id}#m`) })) };
  },
};

/** 0.16 MW.1242: a copy moved and, with a size step, scaled: the scaling is done about the point that lands where it should. */
function moveSized(topo, cp, i, suffix) {
  const s = cp.scaleOf(i);
  if (s === 1) return moveTopo(topo, cp.at(i), suffix);
  const M = cp.at(i);   // column-major similarity: the motion after scaling by s about the origin is M with its 3×3 part divided by s
  const rigid = M.map((v, k) => (k < 12 && k % 4 !== 3 ? v / s : v));
  return moveTopo(scaleTopo(topo, [s, s, s], [0, 0, 0]), rigid, suffix);
}

function seedTools(f, ctx) {
  if (!f.seeds.length) fail(t('model.kernel.choose_seeds'));
  const out = [];
  for (const id of f.seeds) {
    const tl = ctx.tools.get(id), g = ctx.part.features.find((x) => x.id === id);
    if (!tl) fail(g ? t('model.kernel.seed_no_solid', { name: g.name }) : t('model.kernel.seed_no_solid_gone'));
    if (tl.some((x) => !x.topo)) throw new Refuse('seed_swept');   // a sweep's or a loft's solid lives in the smlib engine only: not copied
    out.push(...tl);
  }
  if (!out.length) fail(t('model.kernel.seeds_no_solid'));
  return out;
}

/** The engine's own refusals and failures → Fallback (the code the page words), anything else passes through. */
function refused(f, e) {
  if (e instanceof Fallback || e instanceof FeatureError) return e;
  if (e instanceof Refuse) return new Fallback(f.id, e.why, e.vars);
  if (e && typeof e.why === 'string' && !e.code) return new Fallback(f.id, e.why, e.vars || {});   // convert.js Refused
  if (e && typeof e.code === 'string' && e.code.startsWith('krn.err.')) {
    const v = e.vars || {}, why = e.code === 'krn.err.not_exact' ? (v.why || 'not_exact') : e.code === 'krn.err.failed' ? String(v.cause || 'failed').replace(/^nurbs\.err\./, '') : e.code === 'krn.err.unsupported' ? 'unsupported' : e.code.slice(8);
    return new Fallback(f.id, why, { ...(v.vars || {}), ...(v.cap ? { cap: v.cap } : {}), ...(v.status !== undefined ? { status: v.status } : {}) });
  }
  return e;
}
const boxesApart = (a, b, eps) => a.min[0] > b.max[0] + eps || b.min[0] > a.max[0] + eps || a.min[1] > b.max[1] + eps || b.min[1] > a.max[1] + eps || a.min[2] > b.max[2] + eps || b.min[2] > a.max[2] + eps;
/** Do the boxes overlap, or meet over an area? Solids in boxes that share a line or a point at most are never one solid (and a union along an edge is refused). */
const boxesMeet = (a, b, eps) => !boxesApart(a, b, eps) && [0, 1, 2].filter((k) => Math.min(a.max[k], b.max[k]) - Math.max(a.min[k], b.min[k]) > eps).length > 1;
/** The space between two boxes, 0 when they meet or overlap. */
const boxGap = (a, b) => Math.max(0, a.min[0] - b.max[0], b.min[0] - a.max[0], a.min[1] - b.max[1], b.min[1] - a.max[1], a.min[2] - b.max[2], b.min[2] - a.max[2]);

export async function buildExact(part, K, opts = {}) {
  if (part.mirrored) throw new Fallback(null, 'mirrored');   // 0.14 MW.232: the mirrored hand is built by the mesh kernel
  // part.meshOk === false: the person did not agree to the whole part becoming triangles. A step that would do that is left out
  // (said on the step, krn.held) and the part stays exact. Absent (every older file) or true: the mesh kernel builds the part.
  const held = new Map();
  // FIRST the usual routing (cc-nurbs for bodies it can hold exactly, smlib for the rest). When that refuses or crashes on a step, the
  // whole history is built again with smlib holding the bodies (`home`: nothing is handed from one engine to the other half way), and
  // only when that cannot either is the part built as before (said on the step, the mesh kernel). A history that failed both is not
  // tried again (K.smlibLost).
  const key = JSON.stringify([part.features, part.meshOk ?? null, opts.upTo ?? null]);
  let home = K.smlibLost === key ? 'lost' : K.prefer === 'smlib' ? 'smlib' : null;   // picked SMLib: it holds the bodies from the first feature
  for (;;) {
    try {
      return await build(part, K, { ...opts, held, smlibHome: home === 'smlib', retry: home === null || home === 'smlib' });
    } catch (e) {
      if (home === 'smlib') {
        // smlib could not either (or did not load): the usual routing, with its own reason
        home = 'lost'; if (!(K.prefer === 'smlib' && e?.why === 'load')) K.smlibLost = key; held.clear(); clearCheckpoints(); continue;
      }
      if (home === null && e instanceof Fallback && retryInSmlib(e)) { home = 'smlib'; held.clear(); clearCheckpoints(); continue; }
      // a checkpoint's solid is gone (the smlib engine lost its solids): everything is built again from the first feature, once
      if (e && e.code === 'krn.err.handle' && CP.list.length) { clearCheckpoints(); continue; }
      if (part.meshOk === false && e instanceof Fallback && e.feature && !held.has(e.feature)) { held.set(e.feature, { why: e.why, vars: e.vars }); clearCheckpoints(); continue; }
      throw e;
    }
  }
}

/** Is this Fallback one the other exact engine can be asked about? Not a feature no exact engine builds, and not a mirrored part.
 *  Not when the smlib engine's file did not load either: there is nothing to ask, and the history is not marked as one both
 *  routes failed on (K.smlibLost), so the next rebuild, with the file there, takes the usual routing again. */
const retryInSmlib = (e) => !!e.feature && e.why !== 'feature_type' && e.why !== 'mirrored' && e.why !== 'load';

async function build(part, K, { smlibHome = false, retry = false, upTo = null, progress = null, step = null, mesh: wantMesh = true, tol = null, checkpoints = true, mesher = null, linker = mesher, held = null } = {}) {   // linker: the mesh kernel, for a step of linked bodies alone (MW.1508)
  const t0 = performance.now(), E = K.reg.get('nurbs'), N = K.N;
  let S = K.reg.get('smlib'), body = null;   // body = { engine: 'nurbs' | 'smlib', h }
  if (S && !S.loaded) S = null;
  if (CP.K !== K) { clearCheckpoints(); CP.K = K; }
  const freshBox = () => ({ min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] });
  let box = freshBox();
  const grow = (b, pad = 0) => { for (let k = 0; k < 3; k++) { box.min[k] = Math.min(box.min[k], b.min[k] - pad); box.max[k] = Math.max(box.max[k], b.max[k] + pad); } };
  const ctx = {
    part, results: new Map(), frames: new Map(), rounds: new Map(), candidates: new Map(), axes: new Map(), holeAxes: new Map(), tools: new Map(), refGeom: new Map(), threads: new Map(),
    hasBody: () => bodies.some((e) => e.b), bodyBox: () => unionBox(),
  };
  let alias = new Map();   // an smlib face's stored name → the name PartCraft knows it by
  const notes = [];
  const pcName = (base) => { const n = alias.get(base); if (n !== undefined) return n; const s = stripSmlib(base); return alias.get(s) ?? s; };
  const engOf = (b) => (b.engine === 'smlib' ? S : E);
  if (smlibHome && !S) S = await K.smlib();
  /** A body made of plain topology, in the engine that holds bodies in this build. */
  const homeBody = (topo, name) => (smlibHome ? { engine: 'smlib', h: topoToSmlib(topo, name) } : { engine: 'nurbs', h: topoToNurbs(topo, name) });
  /** Free a solid this build made, unless a checkpoint still names it. */
  const drop = (b) => { if (b && !CP.held.has(b.h)) dispose(K, b); };
  // 0.13 ORS4.45: SEVERAL BODIES. `bodies` is every body of the part, in the order they were made: [{ id, b: { engine, h }, box }]. A body
  // is one solid handle of one engine (several shells inside it are still one body, as before). The feature being built works on ONE
  // body at a time: `body` / `box` are that body (the FOCUS, bodies[fi]); with one body (or none) it is focused for the whole feature, so
  // everything written for one body keeps working unchanged. Body ids follow brep-bodies.js trackBodies (bodies.js header).
  let bodies = [], fi = -1, fresh = 0, curF = null;
  let curFrac = () => {};
  let protect = new Set();   // the handles the feature found: never freed while it runs (an error puts them back)
  const unionBox = () => { const u = freshBox(); for (const [i, e] of bodies.entries()) { if (!e.b) continue; const bx = i === fi ? box : e.box; for (let k = 0; k < 3; k++) { u.min[k] = Math.min(u.min[k], bx.min[k]); u.max[k] = Math.max(u.max[k], bx.max[k]); } } if (fi < 0 && body) for (let k = 0; k < 3; k++) { u.min[k] = Math.min(u.min[k], box.min[k]); u.max[k] = Math.max(u.max[k], box.max[k]); } return u; };
  const setBody = (nb) => { if (body && !protect.has(body.h) && (!nb || nb.h !== body.h)) drop(body); body = nb; if (fi >= 0 && bodies[fi]) bodies[fi].b = nb; };
  const nextId = (f) => (fresh++ ? `${f.id}:${fresh}` : f.id);
  function focus(i) { unfocus(); fi = i; body = bodies[i].b; box = { min: bodies[i].box.min.slice(), max: bodies[i].box.max.slice() }; }
  /** Write the focused body back (or remove it: a cut took everything); a body made while nothing was focused becomes a new body. */
  function unfocus() {
    if (fi >= 0) { const e = bodies[fi]; if (body) { e.b = body; e.box = box; } else bodies.splice(fi, 1); }
    else if (body) bodies.push({ id: nextId(curF), b: body, box });
    fi = -1; body = null; box = freshBox();
  }
  const liveBodies = () => bodies.filter((e) => e.b).map((e) => e.b);
  const sig = (L) => L.map((e) => `${e.id}:${e.b.engine}:${e.b.h.n}`).join('|');
  let linked = [];   // MW.1508: what is linked from other part files, in step order (krn-linked.js); never one of `bodies`
  /** The faces and edges a reference may mean: every body's, then the linked ones. */
  const allRows = function* () { for (const bd of liveBodies()) yield rows(bd); for (const x of linked) yield x.rows; };

  const topoToNurbs = (topo, name = 'tool') => E.importSolid({ format: 'krn-solid', v: 1, name, 'krn.topo': topo }, { require: 'exact', measure: false }).solid;
  const topoToSmlib = (topo, name = 'tool') => {
    if (smlibHome && topo.recipe) { const h = nativeSmlib(topo); if (h) return h; }
    for (const x of topo.faces) alias.set(x.name, x.name);
    return topoToSmlibRaw(topo, name);
  };
  /** A straight prism or a solid of revolution built by smlib's own extrude and revolve (its own seams: what it takes in as
   *  topology it can trap on), its faces given the topology's names by the surface each lies on. → the solid, or null when smlib's
   *  faces do not answer to the topology's one for one (the topology is then taken in, as before). */
  function nativeSmlib(topo) {
    const R = topo.recipe, tag = `n${++nativeSeq}`, made = [];
    const solid = (how, args, name) => { const h = S.feature(how, null, { ...args, name }, { measure: false }).solid; made.push(h); return h; };
    const cut = (a, b) => { const h = S.boolean(a, b, 'subtract', SBOOL).solid; made.push(h); return h; };
    let out = null;
    try {
      if (R.kind === 'extrude') {
        const run = (loop, li, past) => {
          const at = { ...R.frame, o: V.add(R.frame.o, V.mul(R.frame.n, R.z0 - past)) };
          return solid('extrude', { profile: curves3(loop.segs, at, loop.circleCcw), direction: R.frame.n, distance: R.h + 2 * past }, `${tag}~${li}`);
        };
        out = run(R.group.outer, 0, 0);
        R.group.holes.forEach((loop, i) => { out = cut(out, run(loop, i + 1, 0.01 * R.h + 1e-3)); });
      } else {
        const at = (p) => V.add(V.add(R.A, V.mul(R.U, p[1])), V.mul(R.N, p[0]));
        const run = (poly, li) => solid('revolve', { base: R.A, axis: R.U, angle: R.angle, profile: poly.map((q, i) => {
          const p = q.p, to = poly[(i + 1) % poly.length].p, arc = q.arc;
          if (!arc) return { kind: 'line', a: at(p), b: at(to) };
          const sg = arc.ccw ? 1 : -1, r = Math.hypot(p[0] - arc.c[0], p[1] - arc.c[1]), aa = Math.atan2(p[1] - arc.c[1], p[0] - arc.c[0]), ab = Math.atan2(to[1] - arc.c[1], to[0] - arc.c[0]);
          return { kind: 'arc', c: at(arc.c), x: R.N, y: V.mul(R.U, sg), r, t0: sg * aa, t1: sg * aa + (wrap(sg * (ab - aa)) || TAU) };
        }) }, `${tag}~${li}`);
        out = run(R.loops[0], 0);
        for (let i = 1; i < R.loops.length; i++) out = cut(out, run(R.loops[i], i));
      }
      const size = Math.max(1, V.len(V.sub(topo.box.max, topo.box.min))), eps = 1e-6 * size;
      const bx = boxOfTopo(S.topology(out));
      const rows = S.faces(out).faces;
      if (rows.length !== topo.faces.length || [0, 1, 2].some((k) => bx.min[k] < topo.box.min[k] - eps || bx.max[k] > topo.box.max[k] + eps)) return null;
      const off = (s, p) => {
        const d = V.sub(p, s.o);
        if (s.kind === 'plane') return Math.abs(V.dot(d, s.n));
        const h = V.dot(d, s.z), rr = V.len(V.sub(d, V.mul(s.z, h)));
        if (s.kind === 'cylinder') return Math.abs(rr - s.r);
        if (s.kind === 'cone') return Math.abs(rr - h * Math.tan(s.a)) * Math.cos(s.a);
        if (s.kind === 'sphere') return Math.abs(V.len(d) - s.r);
        if (s.kind === 'torus') return Math.abs(Math.hypot(rr - s.R, h) - s.r);
        return Infinity;
      };
      const names = new Map(), taken = new Set();
      for (const row of rows) {
        const hit = topo.faces.map((x, k) => ({ x, k })).filter(({ x, k }) => !taken.has(k) && off(x.s, row.at) <= eps);
        if (!hit.length) return null;
        // several faces on one surface: the one whose corners are nearest the face's own point
        const far = ({ x }) => { const P = x.loops.flat().map((ce) => topo.edges[Math.abs(ce) - 1]).flatMap((e) => e.v.map((v) => topo.vertices[v])); return Math.min(...P.map((q) => V.len(V.sub(q, row.at)))); };
        const best = hit.length > 1 ? hit.reduce((a, b) => (far(b) < far(a) ? b : a)) : hit[0];
        const base = row.base ?? row.name;
        if (names.has(base) && names.get(base) !== best.x.name) return null;
        names.set(base, best.x.name); taken.add(best.k);
      }
      for (const [base, nm] of names) { alias.set(base, nm); alias.set(nm, nm); }
      made.splice(made.indexOf(out), 1);
      return out;
    } finally { for (const h of made) dispose(K, { engine: 'smlib', h }); }
  }
  const topoToSmlibRaw = (topo, name) => S.importSolid({ format: 'krn-solid', v: 1, name, 'krn.smlib': { v: 1, vertices: topo.vertices, edges: topo.edges.map(({ c, t: tt, v }) => ({ c, t: tt, v })), faces: topo.faces.map(({ name: nm, aka, s, out, loops }) => ({ name: nm, ...(aka ? { aka } : {}), s, out, loops })) } }, { measure: false }).solid;
  const nurbsTopo = (h) => { const d = E.exportSolid(h, { as: ['krn.topo'] }); if (!d['krn.topo']) throw new Refuse((d.notes && d.notes['krn.topo']) || 'no_topology'); return d['krn.topo']; };
  /** The body in the smlib engine (handed over as exact topology), loading the engine on first use. */
  async function inSmlib() {
    if (!S) S = await K.smlib();
    if (!body || body.engine === 'smlib') return;
    const names = new Set(E.faces(body.h).faces.map((x) => x.base ?? x.name));
    const r = await K.reg.transfer(body.h, 'smlib', { prefer: ['krn.nurbs'] });
    if (r.via !== 'krn.nurbs') { dispose(K, { engine: 'smlib', h: r.solid }); throw new Refuse('handover', { via: r.via }); }
    // a face keeps its name in the smlib engine; a name that ends in #<n> (a copy of a pattern, a piece of a split) is not one of its own #<k> marks
    for (const x of S.faces(r.solid).faces) { const b = x.base ?? x.name; if (names.has(b)) alias.set(b, b); }
    setBody({ engine: 'smlib', h: r.solid });
  }
  /** One Boolean of the body with a tool (plain topology), in the engine that holds the body. → false when nothing is left. */
  function bool(f, r, topo, op) {
    const en = engOf(body), tool = { engine: body.engine, h: body.engine === 'smlib' ? topoToSmlib(topo) : topoToNurbs(topo) };
    // two solids a hair apart are one solid to the exact engine (its tolerance): their shells are counted first, so that it can be said.
    // The tolerance grows with the size of the parts, and so does the widest gap looked at (the count is only taken then).
    const gap = op === 'add' ? boxGap(box, topo.box) : 0, size = (b) => V.len(V.sub(b.max, b.min));
    const apart = gap > 1e-9 && Number.isFinite(gap) && gap <= 1e-8 * Math.max(100, size(box) + size(topo.box)) ? shellsOf(body) + topoShells(topo) : 0;
    let out;
    try {
      out = body.engine === 'smlib' ? en.boolean(body.h, tool.h, OPS[op], SBOOL) : en.boolean(body.h, tool.h, OPS[op], { require: 'exact', display: false });
    } catch (e) {
      drop(tool);
      const cause = e && e.vars && e.vars.cause;
      if (cause === 'nurbs.err.bool_empty' || cause === 'bool_empty') { if (op === 'add') throw e; r.warning = t('model.kernel.nothing_left'); setBody(null); return false; }
      throw e;
    }
    drop(tool);
    // s-3329: the tool only touches the body somewhere (a hole on a wall, two holes that touch): built exactly, and said, because the
    // wall there has no thickness
    if (out.touches && op === 'cut' && !r.warning) r.warning = t('model.kernel.touches');
    if (apart && !r.warning && shellsOf({ engine: body.engine, h: out.solid }) < apart) r.warning = t('model.kernel.gap_closed', { gap: String(+gap.toPrecision(2)) });
    setBody({ engine: body.engine, h: out.solid });
    return true;
  }
  async function applySingle(f, r, tools) {
    let i = 0;
    while (i < tools.length) {
      const tl = tools[i];
      if (tl.engine === 'smlib') await inSmlib();
      if (tl.h) {
        // a solid made in the smlib engine (a sweep, a loft): joined there as it is, never taken out and put back
        if (!body) { if (tl.op !== 'add') fail(t(tl.op === 'intersect' ? 'model.kernel.nothing_to_intersect' : 'model.kernel.nothing_to_cut')); setBody({ engine: 'smlib', h: tl.h }); grow(tl.box); i++; continue; }
        let out;
        try { out = S.boolean(body.h, tl.h, OPS[tl.op], SBOOL); }
        catch (e) { dispose(K, { engine: 'smlib', h: tl.h }); const cause = e && e.vars && e.vars.cause; if (cause === 'bool_empty' && tl.op !== 'add') { r.warning = t('model.kernel.nothing_left'); setBody(null); i++; continue; } throw e; }
        dispose(K, { engine: 'smlib', h: tl.h });
        setBody({ engine: 'smlib', h: out.solid });
        if (tl.op === 'add') grow(tl.box);
        i++;
        continue;
      }
      if (!body) {
        if (tl.op !== 'add') fail(t(tl.op === 'intersect' ? 'model.kernel.nothing_to_intersect' : 'model.kernel.nothing_to_cut'));
        setBody(tl.engine === 'smlib' ? { engine: 'smlib', h: topoToSmlib(tl.topo, f.id) } : homeBody(tl.topo, f.id));
        grow(tl.topo.box); i++;
        continue;
      }
      // a run of tools of one kind whose boxes are clear of each other is ONE tool of several shells: one Boolean, the same solid
      // (the nurbs engine; a body in smlib takes them one at a time)
      let j = i + 1;
      if (body.engine === 'nurbs' && (tl.op === 'add' || tl.op === 'cut') && tl.engine !== 'smlib') {
        const eps = 1e-6 * Math.max(1, V.len(V.sub(box.max, box.min)));
        while (j < tools.length && tools[j].op === tl.op && tools[j].engine !== 'smlib' && tools.slice(i, j).every((o) => boxesApart(o.topo.box, tools[j].topo.box, eps))) j++;
      }
      const run = tools.slice(i, j);
      let done = false;
      if (run.length > 1) {
        const before = body;
        try { done = true; if (!bool(f, r, mergeTopo(run.map((x) => x.topo)), tl.op)) { i = j; continue; } }
        catch (e) { if (e && e.code === 'krn.err.handle') throw e; done = false; if (body !== before) setBody(before); }   // the engine refused the batch: one at a time, as before
      }
      if (!done) for (const x of run) { if (!body) fail(t('model.kernel.nothing_to_cut')); if (!bool(f, r, x.topo, x.op)) break; }
      if (tl.op === 'add') for (const x of run) grow(x.topo.box);
      i = j;
    }
  }

  /** A tool that becomes a body of its own (extrude / revolve / sweep / loft with New body). */
  function newBody(f, tl) {
    let nb, bx;
    if (tl.h) { nb = { engine: 'smlib', h: tl.h }; bx = tl.box; } else { nb = tl.engine === 'smlib' ? { engine: 'smlib', h: topoToSmlib(tl.topo, f.id) } : homeBody(tl.topo, f.id); bx = tl.topo.box; }
    bodies.push({ id: nextId(f), b: nb, box: { min: bx.min.slice(), max: bx.max.slice() } });
  }
  /** The number of separate shells of a body: its faces joined by their edges (Boolean results do not all say). */
  function shellsOf(b) {
    const en = engOf(b), F = en.faces(b.h).faces, Eg = en.edges(b.h).edges, par = new Map(F.map((x) => [x.name, x.name]));
    const find = (a) => { while (par.get(a) !== a) { par.set(a, par.get(par.get(a))); a = par.get(a); } return a; };
    for (const e of Eg) if (e.faces.length === 2 && par.has(e.faces[0]) && par.has(e.faces[1])) par.set(find(e.faces[0]), find(e.faces[1]));
    return new Set(F.map((x) => find(x.name))).size;
  }
  /** A tool added to several bodies: it joins the bodies it touches (one body, the earliest one's id), or is a body of its own. */
  async function addMulti(f, r, tl) {
    const eps = 1e-6 * Math.max(1, V.len(V.sub(tl.topo.box.max, tl.topo.box.min))), toolSh = topoShells(tl.topo);
    // which bodies does the tool touch (overlap, or meet on a face)? A body it touches is one shell fewer than the two apart.
    const touched = [];
    for (const e of bodies.slice()) {
      if (!boxesMeet(e.box, tl.topo.box, eps) || BD.isWeldBody(part, e.id)) continue;   // a weld bead never grows into another body
      const en = engOf(e.b), tool = { engine: e.b.engine, h: e.b.engine === 'smlib' ? topoToSmlib(tl.topo) : topoToNurbs(tl.topo) }, sh0 = shellsOf(e.b);
      let out;
      try { out = e.b.engine === 'smlib' ? en.boolean(e.b.h, tool.h, 'union', SBOOL) : en.boolean(e.b.h, tool.h, 'union', { require: 'exact', display: false }); } finally { drop(tool); }
      const sh1 = shellsOf({ engine: e.b.engine, h: out.solid });
      dispose(K, { engine: e.b.engine, h: out.solid });
      if (sh1 < sh0 + toolSh) touched.push(e);
    }
    if (!touched.length) { newBody(f, tl); return; }
    // the earliest body takes the tool; the others the tool bridges to join it (their ids go)
    const host = touched[0];
    focus(bodies.indexOf(host));
    bool(f, r, tl.topo, 'add'); grow(tl.topo.box);
    unfocus();
    for (const o of touched.slice(1)) await joinBodies(host, o);
  }
  /** Two bodies as one if they touch: keep gets the union (its id), gone is removed. → true when joined. */
  async function joinBodies(keep, gone) {
    if (smlibHome) {
      const A = await smlibCopy(keep), B = await smlibCopy(gone);
      let out = null;
      try { out = S.boolean(A.h, B.h, 'union', SBOOL); } finally { if (A.made) dispose(K, { engine: 'smlib', h: A.h }); if (B.made) dispose(K, { engine: 'smlib', h: B.h }); }
      if (shellsOf({ engine: 'smlib', h: out.solid }) >= shellsOf(keep.b) + shellsOf(gone.b)) { dispose(K, { engine: 'smlib', h: out.solid }); return false; }
      for (const x of [keep, gone]) if (!protect.has(x.b.h)) drop(x.b);
      keep.b = { engine: 'smlib', h: out.solid }; keep.box = { min: keep.box.min.map((v, k) => Math.min(v, gone.box.min[k])), max: keep.box.max.map((v, k) => Math.max(v, gone.box.max[k])) };
      bodies.splice(bodies.indexOf(gone), 1);
      return true;
    }
    const A = await inNurbs(keep), B = await inNurbs(gone);
    let out = null;
    try { out = E.boolean(A.h, B.h, 'union', { require: 'exact', display: false }); } finally { if (A.made) dispose(K, { engine: 'nurbs', h: A.h }); if (B.made) dispose(K, { engine: 'nurbs', h: B.h }); }
    if (shellsOf({ engine: 'nurbs', h: out.solid }) >= shellsOf(keep.b) + shellsOf(gone.b)) { dispose(K, { engine: 'nurbs', h: out.solid }); return false; }
    for (const x of [keep, gone]) if (!protect.has(x.b.h)) drop(x.b);
    keep.b = { engine: 'nurbs', h: out.solid }; keep.box = { min: keep.box.min.map((v, k) => Math.min(v, gone.box.min[k])), max: keep.box.max.map((v, k) => Math.max(v, gone.box.max[k])) };
    bodies.splice(bodies.indexOf(gone), 1);
    return true;
  }
  async function apply(f, r, tools) {
    const op = tools.length ? tools[0].op : null;
    if (tools.some((tl) => tl.op === 'new')) { for (const tl of tools) { if (tl.op !== 'new') throw new Refuse('new_body'); newBody(f, tl); } return; }
    if (bodies.length <= 1) {
      // an add that stays clear of the one body (its box does not meet the body's) is a body of its own, as in a part of several bodies
      const boxed = (tl) => tl.topo || tl.leaned;
      if (op === 'add' && body && tools.some(boxed)) {
        const eps = 1e-6 * Math.max(1, V.len(V.sub(box.max, box.min))), away = tools.filter((tl) => boxed(tl) && boxesApart(box, tl.topo ? tl.topo.box : tl.box, eps)), near = tools.filter((tl) => !away.includes(tl));
        // clear of the body as the step found it is not clear of the step's other tools: a copy may run into a copy, and a copy's
        // hole into that copy. Then the tools that are away are taken in turn, after the near ones have grown the body: an add joins
        // what it touches, as in a part of several bodies; a cut cuts the bodies it reaches (it is never a body of its own)
        if (away.every((tl) => tl.topo && tl.op !== 'intersect') && away.some((a) => a.op === 'cut' || tools.some((b) => b !== a && b.topo && boxesMeet(a.topo.box, b.topo.box, eps)))) {
          if (near.length) await applySingle(f, r, near);
          unfocus();
          for (const tl of away) {
            if (tl.op === 'add') { await addMulti(f, r, tl); continue; }
            for (const e of bodies.slice()) if (boxesMeet(e.box, tl.topo.box, eps)) { focus(bodies.indexOf(e)); await applySingle(f, r, [tl]); unfocus(); }
          }
          return undefined;
        }
        for (const tl of away) newBody(f, tl);
        return near.length ? applySingle(f, r, near) : undefined;
      }
      return applySingle(f, r, tools);
    }
    if (op === 'add' && (f.type === 'rib' || f.type === 'web')) { for (const tl of tools) await joinWall(f, r, tl); return; }   // MW.1602
    // several bodies: a cut or an intersect works on every body, an add joins what it touches (brep-bodies.js: the same rules)
    if (tools.some((tl) => tl.h)) throw new Refuse('bodies_tool_solid');
    // a pattern or mirror of a boss and its hole has both kinds: each tool by its own op, in order, as the mesh kernel takes them
    // (a hole's copy was joined as material when the boss came first; a boss's copy went into every body when the cut did)
    if (tools.some((tl) => tl.op !== op)) {
      for (const tl of tools) {
        if (tl.op === 'add') { await addMulti(f, r, tl); continue; }
        const eps = 1e-6 * Math.max(1, V.len(V.sub(tl.topo.box.max, tl.topo.box.min)));
        for (const e of bodies.slice()) if (tl.op !== 'cut' || !boxesApart(e.box, tl.topo.box, eps)) { focus(bodies.indexOf(e)); await applySingle(f, r, [tl]); unfocus(); }
      }
      return;
    }
    if (op === 'add') { for (const tl of tools) await addMulti(f, r, tl); return; }
    for (const e of bodies.slice()) { const i = bodies.indexOf(e); if (i < 0) continue; focus(i); await applySingle(f, r, tools); unfocus(); }
  }

  /** The body in the nurbs engine under PartCraft's own face names: { h, made } (made: a handle to free). */
  async function inNurbs(e) {
    if (e.b.engine === 'nurbs') return { h: e.b.h, made: false };
    if (!S) S = await K.smlib();
    const r = await K.reg.transfer(e.b.h, 'nurbs', { prefer: ['krn.nurbs'] });
    if (r.via !== 'krn.nurbs') { dispose(K, { engine: 'nurbs', h: r.solid }); throw new Refuse('handover', { via: r.via }); }
    const tp = E.exportSolid(r.solid, { as: ['krn.topo'] })['krn.topo'];
    dispose(K, { engine: 'nurbs', h: r.solid });
    if (!tp) throw new Refuse('no_topology');
    const named = renameTopo(tp, pcName);
    return { h: topoToNurbs(named, 'body'), made: true };
  }

  /** The body's rows with PartCraft's names: faces [{ row, name, aka, index }], edges [{ row, faces: [nameA, nameB], key, at, index }]. */
  function rows(bd = body) {
    const en = engOf(bd), smlib = bd.engine === 'smlib';
    const F = en.faces(bd.h).faces, Eg = en.edges(bd.h).edges;
    const nm = (x) => (smlib ? pcName(x.base ?? x.name) : x.base ?? x.name);
    const faces = F.map((x, i) => ({ row: x, name: nm(x), aka: (x.aka || []).map((a) => (smlib ? pcName(a) : a)), index: x.index ?? i }));
    const nameOf = new Map(F.map((x, i) => [x.name, faces[i].name])), byRow = new Map(F.map((x, i) => [x.name, faces[i]]));
    const edges = Eg.map((x, i) => { const fs = x.faces.map((n) => nameOf.get(n) ?? n).sort(); return { row: x, faces: fs, key: fs.join('|'), at: x.at, index: x.index ?? i, base: x.faces.map((n) => (byRow.get(n) || {}).row?.base ?? n), of: x.faces.map((n) => byRow.get(n)) }; });
    // MW.946: which piece of a split face each one is
    const recs = faces.map((x) => ({ name: x.name, at: x.row.at, n: x.row.n, axis: x.row.axis })), at = new Map(faces.map((x, i) => [x, i]));
    lineAll(recs, edges.map((e) => e.of.map((x) => at.get(x))));
    faces.forEach((x, i) => { if (recs[i].line) x.line = recs[i].line; });
    for (const e of edges) { if (!e.of[0] || !e.of[1]) continue; const l = edgeLines(e.of[0], e.of[1], e.faces); if (l) e.lines = l; }
    return { faces, edges };
  }
  function lineAll(recs, pairs) {
    const adj = recs.map(() => new Set());
    for (const [a, b] of pairs) if (a !== undefined && b !== undefined && a !== b) { adj[a].add(b); adj[b].add(a); }
    setLines(recs, adj, orderOf(part));
  }
  /** 0.14 MW.309: a feature with a rule gets its faces / edges now, from the focused body's exact faces and edges (a copy). */
  async function ruled(f) {
    if (!hasRules(f) || !body) return f;
    await inSmlib();
    const R = rows();
    try { return applyRules(f, { faces: R.faces.map((x) => ({ ...x.row, name: x.name })), edges: R.edges.map((x) => ({ ...x.row, faces: x.faces, at: x.at })) }); } catch (e) { if (e instanceof RuleError) fail(e.message); throw e; }
  }
  /** The face a FaceRef means now: its name, or a name it absorbed; nearest the reference's point. → the row, or null. */
  function resolveFace(R, ref) {
    let best = null, bd = Infinity, bs = 0;
    for (const pass of [0, 1]) {
      for (const fc of R.faces) {
        if (pass ? !fc.aka.includes(ref.name) : fc.name !== ref.name) continue;
        const d = ref.at ? V.len(V.sub(fc.row.at, ref.at)) : 0, s = lineScore(ref.line, fc.line);   // MW.946
        if (s && (s > bs || (s === bs && d < bd))) { bs = s; bd = d; best = fc; }
      }
      if (best) return best;
    }
    return null;
  }
  /** The edge an EdgeRef means now: between faces that carry (or absorbed) its two names; nearest its point. */
  function resolveEdge(R, ref) {
    const [a, b] = ref.faces, has = (fc, n) => fc && (fc.name === n || fc.aka.includes(n));
    let best = null, bd = Infinity, exact = false, bs = 0;
    for (const e of R.edges) {
      const [p, q] = e.of;
      if (!((has(p, a) && has(q, b)) || (has(p, b) && has(q, a)))) continue;
      const ex = (p.name === a && q.name === b) || (p.name === b && q.name === a), d = ref.at ? V.len(V.sub(e.at, ref.at)) : 0;
      const s = edgeScore(ref, e);   // MW.946
      if (s && ((ex && !exact) || (ex === exact && (s > bs || (s === bs && d < bd))))) { bd = d; bs = s; best = e; exact = ex; }
    }
    return best;
  }
  /** 0.15 MW.723: the center of volume of the body `ref`, or of every body that is not a reference body, as they stand now. */
  ctx.massCentre = (ref) => {
    let list = bodies.filter((e) => e.b);
    if (ref) {
      list = list.filter((e) => e.id === ref);
      if (!list.length) fail(t('model.brep_bodies.gone.body', { body: BD.bodyLabel(part, ref) }));
    } else {
      const out = new Set(BD.referenceIds(part, { results: ctx.results, bodies: list }));
      list = list.filter((e) => !out.has(e.id));
    }
    let vol = 0;
    const sum = [0, 0, 0];
    for (const e of list) {
      const en = engOf(e.b), m = en.measure(e.b.h);
      let v = m.volume, c = m.centroid;
      if (!c) { const g = meshMass(en.tessellate(e.b.h, { tol: 1e-4 * Math.max(1, V.len(V.sub(e.box.max, e.box.min))) }).mesh); v = g.volume; c = g.centre; }
      vol += v;
      for (let k = 0; k < 3; k++) sum[k] += c[k] * v;
    }
    return vol > 0 ? sum.map((x) => x / vol) : null;
  };
  /** 0.16 MW.1191: the unit normal of the flat face a FaceRef means now: null (gone) or 'curved'. */
  ctx.faceNormal = (ref) => {
    for (const R of allRows()) {
      const fc = resolveFace(R, ref);
      if (fc) return fc.row.type === 'plane' && fc.row.n ? fc.row.n : 'curved';
    }
    return null;
  };
  /** MW.1246: the round face a helix lies on: roundFace() of the live body's face, null (gone) or 'flat'. */
  ctx.faceRound = (ref) => {
    for (const bd of liveBodies()) {
      const fc = resolveFace(rows(bd), ref);
      if (!fc) continue;
      if (fc.row.type !== 'cylinder' && fc.row.type !== 'cone') return 'flat';
      const bx = unionBox(), mesh = engOf(bd).tessellate(bd.h, { tol: 1e-4 * Math.max(1, V.len(V.sub(bx.max, bx.min))) }).mesh;
      return (mesh.triFace && roundFace(fc.row, fc.index, mesh, mesh.triFace)) || 'flat';
    }
    return null;
  };
  /** MW.1526: the round face a sketch sits on, measured on the live body (sketch-round.js), or null. */
  ctx.roundGeom = (ref) => {
    for (const bd of liveBodies()) {
      const fc = resolveFace(rows(bd), ref);
      if (!fc) continue;
      const bx = unionBox(), mesh = engOf(bd).tessellate(bd.h, { tol: 1e-4 * Math.max(1, V.len(V.sub(bx.max, bx.min))) }).mesh;
      const P = mesh.positions, I = mesh.indices, tris = [];
      for (let ti = 0; mesh.triFace && ti < mesh.triFace.length; ti++) if (mesh.triFace[ti] === fc.index) tris.push(ti);
      const vert = (ti, k) => [P[I[ti * 3 + k] * 3], P[I[ti * 3 + k] * 3 + 1], P[I[ti * 3 + k] * 3 + 2]];
      const rec = fitRound(fc.row.type, fc.row.axis, tris, vert);
      return rec && measureRound(rec, tris, vert);
    }
    return null;
  };
  /** MW.1458: → the face resolver of a Tangent plane: the live body's face a FaceRef means, with near(p) from its exact surface. */
  ctx.faceAtFor = async (ref) => {
    for (const e of bodies) {
      if (!e.b || !resolveFace(rows(e.b), ref)) continue;
      const A = await inNurbs(e);
      try {
        const fc = resolveFace(rows({ engine: 'nurbs', h: A.h }), ref);
        if (!fc) break;
        const doc = E.exportSolid(A.h, { as: ['krn.nurbs'] })['krn.nurbs'].doc;
        const row = { ...fc.row, near: faceNear(N, doc, fc.index) };
        return () => row;
      } finally { if (A.made) dispose(K, { engine: 'nurbs', h: A.h }); }
    }
    return () => fail(t('model.bodies.line.face_gone'));
  };
  /** 0.16 MW.1548: the live body's face a FaceRef means, for the reference steps (or null). */
  ctx.faceRec = (ref) => {
    for (const R of allRows()) { const fc = resolveFace(R, ref); if (fc) return fc.row; }
    return null;
  };
  /** 0.16 MW.1548: the exact curves of the free edges a reference step uses, read before the step runs (the exact document). */
  ctx.curvesFor = async (f) => {
    const found = new Map();
    for (const ref of [f.edge, f.edge2, ...(f.points || []).map((p) => p?.edge)]) {
      if (!ref?.faces) continue;
      for (const e of bodies) {
        const hit = e.b && resolveEdge(rows(e.b), ref);
        if (!hit) continue;
        if (hit.row.type !== 'curve') break;
        const A = await inNurbs(e);
        try {
          const x = resolveEdge(rows({ engine: 'nurbs', h: A.h }), ref);
          const doc = x && E.exportSolid(A.h, { as: ['krn.nurbs'] })['krn.nurbs'].doc;
          const ed = doc?.solids?.[0]?.brep?.edges?.[x.index];
          if (ed) found.set(ref, { t0: ed.t[0], t1: ed.t[1], point: (t) => N.analytic.cpoint(ed.c, t), deriv: (t) => N.analytic.cderiv(ed.c, t) });
        } finally { if (A.made) dispose(K, { engine: 'nurbs', h: A.h }); }
        break;
      }
    }
    ctx.curveOf = (ref) => found.get(ref) || null;
  };
  /** MW.1246: the live body's edge an EdgeRef means (an axis Parallel through a point along a straight edge). */
  ctx.edgeOf = (ref) => {
    for (const R of allRows()) { const e = resolveEdge(R, ref); if (e) return e.row; }
    return fail(t('model.brep_design.edge_gone', { a: ref.faces[0], b: ref.faces[1] }));
  };
  ctx.pointOf = (ref) => {
    if (ref.kind === 'fixed') return [...ref.p];
    if (ref.kind === 'ref') { const q = ctx.refGeom.get(ref.feature); if (!q || q.kind !== 'point') fail(t('model.kernel.point_feature_not_built')); return q.p; }
    if (ref.kind === 'sketch') { const fr = ctx.frames.get(ref.sketch), sf = part.features.find((x) => x.id === ref.sketch); if (!fr || !sf) fail(t('model.kernel.point_sketch_not_built')); const q = ref.entity === 'O' ? [0, 0] : pointXY(sf.sketch, ref.entity); return V.toWorld(fr, q[0], q[1]); }
    if (ref.kind === 'vertex') {
      if (!liveBodies().length && !linked.length) fail(t('model.brep_design.edge_gone_no_body'));
      let e = null;
      for (const R of allRows()) { e = resolveEdge(R, ref.edge); if (e) break; }
      if (!e) fail(t('model.brep_design.edge_gone', { a: ref.edge.faces[0], b: ref.edge.faces[1] }));
      return V.len(V.sub(e.row.a, ref.p)) <= V.len(V.sub(e.row.b, ref.p)) ? e.row.a : e.row.b;
    }
    if (ref.kind === 'mark') { const m = markPoint(ref, markRefs()); if (m.lost) ctx.marksLost = (ctx.marksLost || 0) + 1; return m.p; }   // 0.16 MW.1327
    throw new Refuse('point_ref');
  };
  /** 0.16 MW.1327: what snap-marks.js asks to find a saved mark again in the exact bodies as they stand now. */
  function markRefs() {
    const faceRow = (x) => ({ name: x.name, type: x.row.type, at: x.row.at, n: x.row.n, axis: x.row.axis });
    const edgeRow = (e) => ({ faces: e.faces, type: e.row.type, a: e.row.a, b: e.row.b, at: e.row.at, len: e.row.len, circ: e.row.circ });
    const find = (resolve, ref) => { for (const R of allRows()) { const x = resolve(R, ref); if (x) return { x, R }; } return null; };
    const around = new Map();
    return {
      face: (r) => { const hit = find(resolveFace, r); if (!hit) return null; const f = faceRow(hit.x); around.set(f, hit.R); return f; },
      edge: (r) => { const hit = find(resolveEdge, r); return hit ? edgeRow(hit.x) : null; },
      edgesOfFace: (f) => edgesOfFace(f, around.get(f).edges.map(edgeRow)),
      box: (ids) => {
        const boxes = ids.map((id) => bodies.find((e) => e.id === id)?.box).filter(Boolean);
        return boxes.length === ids.length && boxes.length ? { min: [0, 1, 2].map((k) => Math.min(...boxes.map((b) => b.min[k]))), max: [0, 1, 2].map((k) => Math.max(...boxes.map((b) => b.max[k]))) } : null;
      },
    };
  }
  /** What a long prism and the body share (up to next): the faces of that solid with the points of their edges. */
  ctx.common = async (parts) => {
    const out = [];
    for (const topo of parts) for (const bd of liveBodies()) {
      const en = engOf(bd), tool = { engine: bd.engine, h: bd.engine === 'smlib' ? topoToSmlib(topo) : topoToNurbs(topo) };
      let hit = null;
      try { hit = bd.engine === 'smlib' ? en.boolean(bd.h, tool.h, 'intersect', { ...SBOOL, aka: false }) : en.boolean(bd.h, tool.h, 'intersect', { require: 'exact', display: false }); }
      catch (e) { const cause = e && e.vars && e.vars.cause; if (cause !== 'nurbs.err.bool_empty' && cause !== 'bool_empty') { drop(tool); throw e; } }
      drop(tool);
      if (!hit) continue;
      const F = en.faces(hit.solid).faces, Eg = en.edges(hit.solid).edges, smlib = bd.engine === 'smlib';
      for (const x of F) out.push({ name: smlib ? pcName(x.base ?? x.name) : x.base ?? x.name, row: x, ts: Eg.filter((e) => e.faces.includes(x.name)).flatMap((e) => [e.a, e.b, e.at]) });
      dispose(K, { engine: bd.engine, h: hit.solid });
    }
    return { faces: out };
  };
  /** 0.15 MW.387: what several prisms (plain topology) share, made in the smlib engine (curved faces meet there without a round trip) and handed back as a tool that stays there. */
  ctx.intersectedSolid = async (prisms, op, empty) => {
    await inSmlib();
    const made = [];
    try {
      let acc = null;
      for (const topo of prisms) {
        const h = topoToSmlib(topo); made.push(h);
        if (!acc) { acc = h; continue; }
        let out;
        try { out = S.boolean(acc, h, 'intersect', SBOOL); } catch (e) { const cause = e && e.vars && e.vars.cause; if (cause === 'bool_empty' || cause === 'nurbs.err.bool_empty') empty(); throw e; }
        made.push(out.solid); acc = out.solid;
      }
      const keep = made.splice(made.indexOf(acc), 1)[0];
      return smlibTool(keep, op, (n) => n);
    } finally { for (const h of made) dispose(K, { engine: 'smlib', h }); }
  };
  /** A prism cut back to a slab (both plain topology; exact, on the nurbs engine) → plain topology. */
  ctx.clipped = async (topo, slab) => {
    const a = topoToNurbs(topo), b = topoToNurbs(slab);
    let r;
    try { r = E.boolean(a, b, 'intersect', { require: 'exact', display: false }); } finally { E.dispose(a); E.dispose(b); }
    try { const tp = nurbsTopo(r.solid); return { ...tp, box: boxOfTopo(tp) }; } finally { E.dispose(r.solid); }
  };
  /** Each of the bodies `ids` copied under matrixOf(i), i = 1 .. count - 1, as a NEW body '<source>@<feature>#<i>' (brep-bodies.js: the same ids). */
  async function copyBodies(f, ids, count, matrixOf, scaleOf = null) {
    const skip = activeSkips(f);   // 0.13 MW.5
    const src = ids.map((id) => bodies.find((e) => e.id === id && e.b) || fail(t('model.brep_bodies.gone.body', { body: BD.bodyLabel(part, id) })));
    const made = [];
    try {
      for (const e of src) {
        const A = await inNurbs(e);
        try {
          for (let i = 1; i < count; i++) {
            if (skip.has(i)) continue;
            const M4 = matrixOf(i), s = scaleOf ? scaleOf(i) : 1, suffix = `@${f.id}#${i}`;   // i18n-ignore: a face-name suffix (identifier)
            let cp;
            if (s === 1) cp = E.transform(A.h, rowMajor(M4), { suffix, measure: false });
            else {   // 0.16 MW.1306: scaled about the origin, then moved by the motion with the scale taken out (as moveSized does)
              let h = null;
              try {
                h = E.importSolid({ format: 'krn-solid', v: 1, name: 'scaled', 'krn.topo': scaleTopo(nurbsTopo(A.h), [s, s, s], [0, 0, 0]) }, { require: 'exact', measure: false }).solid;
                cp = E.transform(h, rowMajor(M4.map((v, k) => (k < 12 && k % 4 !== 3 ? v / s : v))), { suffix, measure: false });
              } catch (x) { if (x instanceof Refuse || x instanceof Fallback) throw x; fail(t('pattern.bounds.err.body_copy', { n: i })); }
              finally { if (h !== null) dispose(K, { engine: 'nurbs', h }); }
            }
            const bx = freshBox(), b0 = e.box;
            for (const x of [b0.min[0], b0.max[0]]) for (const y of [b0.min[1], b0.max[1]]) for (const z of [b0.min[2], b0.max[2]]) { const p = V.applyMat(M4, [x, y, z]); for (let k = 0; k < 3; k++) { bx.min[k] = Math.min(bx.min[k], p[k]); bx.max[k] = Math.max(bx.max[k], p[k]); } }
            made.push({ id: `${e.id}@${f.id}#${i}`, b: { engine: 'nurbs', h: cp.solid }, box: bx });
          }
        } finally { if (A.made) dispose(K, { engine: 'nurbs', h: A.h }); }
      }
    } catch (x) { for (const m of made) dispose(K, m.b); throw x; }
    bodies.push(...made);
    return { count };
  }
  /** A pattern of bodies (0.13 ORS4.45): linear and circular patterns copy the listed bodies as new bodies. */
  ctx.copies = (f, matrixOf, scaleOf) => copyBodies(f, f.bodies, copyTotal(f), matrixOf, scaleOf);
  // 0.16 MW.1575: points of the surface of a seed's topology or of listed bodies, meshed to 0.002 mm (the gap form's sizes)
  ctx.topoPoints = (topo) => {
    let h = null;
    try {
      h = E.importSolid({ format: 'krn-solid', v: 1, name: 'sized', 'krn.topo': topo }, { require: 'exact', measure: false }).solid;
      return E.tessellate(h, { tol: 0.002 }).mesh.positions.slice();
    } catch (x) { if (x instanceof Refuse || x instanceof Fallback) throw x; return fail(gt('pattern.gapform.err.size')); }
    finally { if (h !== null) dispose(K, { engine: 'nurbs', h }); }
  };
  ctx.bodyPoints = (ids) => ids.map((id) => {
    const e = bodies.find((x) => x.id === id && x.b) || fail(t('model.brep_bodies.gone.body', { body: BD.bodyLabel(part, id) }));
    return engOf(e.b).tessellate(e.b.h, { tol: 0.002 }).mesh.positions.slice();
  });
  ctx.bodyBoxes = (ids) => ids.map((id) => (bodies.find((e) => e.id === id && e.b) || fail(t('model.brep_bodies.gone.body', { body: BD.bodyLabel(part, id) }))).box);   // 0.14 MW.171
  /** The body joined to its mirror image (the contract's transform with a reflection). */
  ctx.mirrored = async (f, M4) => {
    if (bodies.length > 1) throw new Refuse('bodies_mirror');   // the mirror of the whole part is one solid; with several bodies that is not built
    if (!body) fail(t('model.kernel.nothing_to_mirror'));
    const en = engOf(body), cp = en.transform(body.h, rowMajor(M4), { suffix: `@${f.id}#m`, measure: false });   // i18n-ignore: a face-name suffix (identifier)
    let out;
    try { out = body.engine === 'smlib' ? en.boolean(body.h, cp.solid, 'union', SBOOL) : en.boolean(body.h, cp.solid, 'union', { require: 'exact', display: false }); } finally { dispose(K, { engine: body.engine, h: cp.solid }); }
    setBody({ engine: body.engine, h: out.solid });
    const b0 = { min: box.min.slice(), max: box.max.slice() };
    for (const x of [b0.min[0], b0.max[0]]) for (const y of [b0.min[1], b0.max[1]]) for (const z of [b0.min[2], b0.max[2]]) { const p = V.applyMat(M4, [x, y, z]); grow({ min: p, max: p }); }
    return {};
  };

  /** New faces a feature made in smlib get PartCraft's names (brep.js: .blend:<k>, .bevel:<k>, .corner:<c>, <face>~<shell>). */
  function nameNew(f, picked) {
    const pre = f.id + '.';
    let extra = picked ? picked.length : 0, corner = 0, rim = 0;
    for (const x of S.faces(body.h).faces) {
      const base = x.base ?? stripSmlib(x.name);
      if (alias.has(base) || !base.startsWith(pre)) continue;
      const rest = base.slice(pre.length);
      let nm = null;
      if (rest.startsWith('fillet:') || rest.startsWith('chamfer:')) {
        const pair = rest.slice(rest.indexOf(':') + 1), k = picked.findIndex((p) => pair === p.base[0] + '|' + p.base[1] || pair === p.base[1] + '|' + p.base[0]);
        nm = `${f.id}.${f.type === 'fillet' ? 'blend' : 'bevel'}:${k >= 0 ? k : extra++}`;   // i18n-ignore: a face name (identifier)
      } else if (rest.startsWith('corner:')) nm = `${f.id}.corner:${corner++}`;   // i18n-ignore: a face name (identifier)
      else if (rest.startsWith('inner:') || rest.startsWith('outer:')) nm = `${pcName(rest.slice(6))}~${f.id}`;
      else if (rest.startsWith('rim:')) nm = pcName(rest.slice(4));   // what is left of an opened face keeps that face's name (as on the mesh kernel)
      else if (rest.startsWith('rim#')) nm = `${f.id}.rim:${rim++}`;   // i18n-ignore: a face name (identifier)
      if (nm) alias.set(base, nm);
    }
  }

  /** With several bodies: work on the body the feature's first picked edge or face is on (one body is focused already). */
  function owner(f, key) {
    if (bodies.length <= 1) return;
    const refs = f[key];
    let at = 0;
    if (refs && refs.length) for (const [i, e] of bodies.entries()) { const R = rows(e.b); if (key === 'faces' ? resolveFace(R, refs[0]) : resolveEdge(R, refs[0])) { at = i; break; } }
    focus(at);
  }
  const BODY = {
    async fillet(f) { if (f.keep === true) fail(t('model.brep.keep_kernel')); if (Array.isArray(f.full)) throw new Fallback(f.id, 'feature_type', { label: t('app.fillet.full') }); owner(f, 'edges'); f = await ruled(f); const old = sectionOf(f) === 'circular' && f.d2 === undefined && f.r2 === undefined && f.by !== 'width' ? chamferFits(f, true) : null, out = await edgeFeature(f, 'fillet'); return old ? { ...out, warning: old } : out; },   // 0.15 MW.891: a Full round is the mesh kernel's
    async chamfer(f) { if (f.mode === 'corner') throw new Fallback(f.id, 'feature_type', { label: t('model.corner.label') }); owner(f, 'edges'); f = await ruled(f); const old = chamferFits(f), out = await cornerChamfer(f); return old ? { ...out, warning: old } : out; },
    async shell(f) {
      owner(f, 'faces');
      if (!body) fail(t('model.brep.no_body_shell'));
      if (!(f.t > 0)) fail(t('model.brep.wall_positive'));
      if (f.walls?.length) fail(t('model.brep.shell_walls_kernel'));   // 0.15 MW.894
      f = await ruled(f);   // 0.14 MW.309
      if (!f.faces.length) fail(t('model.brep.shell_pick_faces'));
      await inSmlib();
      const R = rows();
      const open = f.faces.map((ref) => { const fc = resolveFace(R, ref); if (!fc) fail(t('model.brep.shell_face_gone', { face: ref.name })); return fc.index; });
      if (new Set(open).size >= R.faces.length) fail(t('model.brep.shell_all_open'));   // no wall would be left: the engine fails it, and the mesh fallback ran on for minutes
      const out = S.feature('shell', body.h,{ open, thickness: f.outward ? -f.t : f.t, name: f.id }, { measure: false });
      if (out.reseamed) notes.push({ feature: f.id, note: 'shell_reseamed', n: out.reseamed });
      setBody({ engine: 'smlib', h: out.solid });
      if (f.outward) grow(box, f.t);
      nameNew(f, null);
      return {};
    },
    async draft(f) {
      owner(f, 'faces');
      if (!body) fail(t('model.brep_design.no_body_draft'));
      if (f.kind) throw new Refuse('draft_chain');   // MW.1652: fixed edges and a parting line are the mesh kernel's (they may have no faces)
      if (f.chain || f.all) throw new Refuse('draft_chain');   // the tangent chain and every wall from the parting plane (no faces to pick) are the mesh kernel's too
      if (!f.faces.length) fail(t('model.brep_design.draft_pick_faces'));
      if (!(Math.abs(f.angle) > 0)) fail(t('model.brep_design.draft_angle_zero'));
      const neutral = resolvePlane(f.neutral, ctx), pull = f.pull ? V.norm(resolveDir(f.pull, ctx).d) : neutral.n, a = f.angle * Math.PI / 180;
      const R = rows(), smlib = body.engine === 'smlib';
      // the body's own exact topology; its faces are in the rows' order
      const topo = smlib ? S.exportSolid(body.h, { as: ['krn.smlib'] })['krn.smlib'] : nurbsTopo(body.h);
      const newPlane = new Map(), newName = new Map();
      f.faces.forEach((ref, i) => {
        const fc = resolveFace(R, ref);
        if (!fc) fail(t('model.brep_design.draft_face_gone', { face: ref.name }));
        if (newPlane.has(fc.index)) return;
        if (fc.row.type !== 'plane') { if (['cylinder', 'cone'].includes(fc.row.type)) throw new Refuse('draft_curved'); fail(t('kernel.mesh.draft_flat')); }
        const n = fc.row.n, np = V.sub(n, V.mul(pull, V.dot(n, pull)));
        if (V.len(np) < 1e-9) fail(t('model.brep_design.draft_neutral', { face: ref.name }));
        // the new normal: the face's direction square to the pull, leaned by the angle towards the pull (kernel.js draftTools: the same rule)
        const n2 = V.norm(V.add(V.mul(V.norm(np), Math.cos(a)), V.mul(pull, Math.sin(a))));
        // the hinge: where the face's plane meets the neutral plane
        const m = neutral.n, d1 = V.dot(fc.row.o, n), d2 = V.dot(neutral.o, m), nm = V.dot(n, m), den = 1 - nm * nm;
        if (Math.abs(den) < 1e-12) fail(t('model.brep_design.draft_neutral', { face: ref.name }));
        const q = V.add(V.mul(n, (d1 - d2 * nm) / den), V.mul(m, (d2 - d1 * nm) / den));
        newPlane.set(fc.index, { n: n2, d: V.dot(q, n2), o: q });
        newName.set(fc.index, `${f.id}.draft:${i}`);   // i18n-ignore: a face name (identifier)
      });
      // SMLib first: its draft turns the faces by Booleans; what it refuses is made by the plane edit below, as before
      if (await draftInSmlib(f, topo, newPlane, newName, neutral, pull, a)) return {};
      const moved = draftTopo(topo, newPlane);
      for (const [k, nm] of newName) { if (smlib) alias.set(nm, nm); moved.faces[k] = { ...moved.faces[k], name: nm }; delete moved.faces[k].aka; }
      setBody(smlib ? { engine: 'smlib', h: topoToSmlib(moved, f.id) } : { engine: 'nurbs', h: topoToNurbs(moved, f.id) });
      box = boxOfTopo(moved);
      return {};
    },
    async toolgroove(f) { return toolGrooveFeature(f); },   // MW.1530
    async sweep(f) {
      // 0.16 MW.943: a Helix path with Fixed up or a guide is carried here; following the path it stays the mesh kernel's screw
      if (f.helix && f.taper) fail(t('sweeptaper.err.helix'));   // 0.16 MW.1263
      if (f.helix) { if (f.orient !== 'binormal' && f.orient !== 'guide') throw new Refuse('sweep_helix'); return sweepAlong(f); }
      if (f.taper) return sweepAlong(f);   // MW.1263: the offset sections are placed one by one along the path
      if (f.path.some((it) => typeof it.curve === 'string' || sketch3dOf(it))) return sweepAlong(f);
      try { return await sweepFeature(f); } catch (e) {
        // what the planar sweep does not take is carried along the path piece by piece (sweep-frames.js); what it takes is built as before
        if (e instanceof Refuse && SWEEP_ALONG.has(e.why)) return sweepAlong(f);
        // the planar sweep could not be made: when the profile runs into itself there, say so and show the place
        if (!(e instanceof FeatureError || e instanceof Refuse)) await sweepAlong(f, true);
        throw e;
      }
    },   // 0.14 MW.536: a Helix as the path is a screw motion: the mesh kernel builds the part as a whole
    async pipe(f) { return pipeFeature(f); },
    async loft(f) { return loftFeature(f); },
    async offsetface(f) { return shiftFaces(f); },
    async moveface(f) { return shiftFaces(f); },
  };
  /**
   * Offset face and Move face (krn-face-shift.js) on the exact topology of each body the picked faces are on. Every body is worked out
   * and checked before one is changed. What the exact records cannot hold (Replace face, Turn, Copy, a wall that bends, a free-form
   * neighbor, three or more flat faces of one body moved along an axis: they may be a whole pocket) goes to the mesh kernel, as before.
   */
  function shiftFaces(f) {
    const ns = f.type, move = ns === 'moveface', other = () => new Fallback(f.id, 'feature_type', { label: t('model.kernel.this_kind', { label: FEATURE_LABELS[ns] }) });
    if (f.to || f.turn || f.copy) throw other();
    const prob = move ? movefaceProblem(f) : offsetfaceProblem(f), still = move && isVec(f.dir) && prob === 'moveface.err.zero';
    if (prob && !still) fail(t(prob));
    if (!f.faces?.length) fail(t(`${ns}.err.pick`));
    unfocus();
    if (!bodies.length) fail(t(`${ns}.err.no_body`));
    const all = bodies.map((e) => ({ e, R: rows(e.b) })), units = new Map(), list = [];
    for (const ref of f.faces) {
      const at = all.find((x) => resolveFace(x.R, ref)), fc = at && resolveFace(at.R, ref), type = fc?.row.type;
      if (!fc) fail(t(`${ns}.err.face_gone`, { face: ref.name }));
      if (move && type !== 'plane') {
        if (f.dir !== 'normal') throw other();   // a round face along an axis, an edge or by X, Y, Z, and a whole hole or boss
        fail(type === 'cylinder' ? t('moveface.err.round_wall') : vecWords('moveface.vec.err.curved_normal', { face: ref.name }));
      }
      if (!move && ['cone', 'sphere', 'torus'].includes(type)) throw other();   // ORS4.27: built by the mesh kernel (offsetturn-mesh.js)
      if (type !== 'plane' && type !== 'cylinder') fail(t('offsetface.err.round_kind', { face: wordsOfFace(part, ref.name) }));
      if (list.some((x) => x.at === at && x.fc === fc)) continue;
      const x = { ref, at, fc, n: fc.row.n };
      list.push(x); (units.get(at) || units.set(at, []).get(at)).push(x);
    }
    // the way of a Move face: each face's own, or one for all (an edge points out of the first face when it leans out of it)
    let way = null;
    if (move && isVec(f.dir)) way = still ? [0, 0, 1] : V.norm(f.dir.v);
    else if (move && f.dir?.edge) {
      const got = all.map((x) => resolveEdge(x.R, f.dir.edge)).find(Boolean);
      if (!got) fail(t('moveface.err.edge_gone'));
      if (got.row.type !== 'line') fail(t('moveface.err.edge_round'));
      const d = V.norm(V.sub(got.row.b, got.row.a)), k = V.dot(d, list[0].n);
      way = (Math.abs(k) > 1e-9 ? k : d.find((v) => Math.abs(v) > 1e-9)) < 0 ? V.mul(d, -1) : d;
    } else if (move && f.dir !== 'normal') way = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[f.dir];
    const dist = move && isVec(f.dir) ? V.len(f.dir.v) : f.distance;
    if (way && !still && [...units.values()].some((xs) => xs.length > 2)) throw other();
    for (const x of list) x.s = x.n && V.mul(way || x.n, still ? 0 : dist);
    const last = list[list.length - 1], names = list.map((x) => x.ref.name), vec = move && isVec(f.dir) ? { v: [...f.dir.v] } : {};
    const done = [], made = [];
    let seen = null, unsure = false;
    const free = () => { for (const h of made) dispose(K, h); };
    try {
      for (const [at, xs] of units) {
        const { e, R } = at, smlib = e.b.engine === 'smlib';
        let tp;
        // smlib writes the seam of a closed face as an edge; taken out, with a name per face so that no two pieces are joined and the rows' order holds
        try { tp = smlib ? S.exportSolid(e.b.h, { as: ['krn.smlib'] })['krn.smlib'] : nurbsTopo(e.b.h); if (smlib && tp) tp = seamless({ ...tp, faces: tp.faces.map((x, k) => ({ ...x, name: String(k) })) }); } catch (e1) { if (e1?.code === 'krn.err.handle') throw e1; throw other(); }
        const known = ['line', 'circle', 'ellipse'], solid = ['plane', 'cylinder', 'cone', 'sphere', 'torus'];
        if (!tp || tp.faces.length !== R.faces.length || tp.edges.some((x) => !known.includes(x.c?.kind)) || tp.faces.some((x) => !solid.includes(x.s?.kind))) throw other();
        for (const fc of R.faces) { const { aka, ...rest } = tp.faces[fc.index]; tp.faces[fc.index] = { ...rest, name: fc.name, ...(fc.aka.length ? { aka: fc.aka } : {}) }; }
        for (const x of xs) x.cen = x.n && FS.centreOf(tp, x.fc.index);
        if (move) seen ||= () => ({ face: last.ref.name, faces: names, ...vec, distance: dist, dir: [...(way || last.n)], at: V.add(last.cen || last.fc.row.at, last.s), beside: [] });
        if (still) continue;
        try {
          const by = (type, v) => new Map(xs.filter((x) => x.fc.row.type === type).map((x) => [x.fc.index, v(x)]));
          const out = move ? FS.moveTopoFaces(tp, by('plane', (x) => x.s)) : FS.offsetTopo(tp, by('plane', () => f.distance), by('cylinder', () => f.distance));
          const h = topoToNurbs(out.topo, f.id), b = { engine: 'nurbs', h };
          made.push(b);
          const bx = boxOfTopo(out.topo), chord = displayChord(Math.max(1e-6, V.len(V.sub(bx.max, bx.min))), tol), mesh = E.tessellate(h, { tol: chord }), volume = E.measure(h).volume;
          if (!mesh.closed || !mesh.mesh.triFace) throw other();
          if (!(volume > 0)) throw new FS.ShiftRefuse('folds', xs[0].fc.index);
          const draw = (k) => (k === 1 ? mesh.mesh : E.tessellate(h, { tol: chord / k }).mesh);
          if (FS.soundness(tp, out.topo, out.touched, draw, chord, () => { const was = topoToNurbs(tp, f.id); try { return E.tessellate(was, { tol: chord }).mesh; } finally { E.dispose(was); } }) === null) unsure = true;
          const own = smlib ? { engine: 'smlib', h: topoToSmlib(out.topo, f.id) } : b;
          if (smlib) { made.push(own); if (Math.abs(S.measure(own.h).volume - volume) > 1e-6 * volume) throw other(); }
          done.push({ at, xs, out, b: own, box: bx, volume, volume0: engOf(e.b).measure(e.b.h).volume });
        } catch (e1) {
          if (e1 instanceof Fallback || e1?.code === 'krn.err.handle') throw e1;
          if (!(e1 instanceof FS.ShiftRefuse) || e1.why === 'other') throw other();
          // the same words, and the same mark for "Use the largest that fits", as on the mesh kernel
          const rounds = xs.every((x) => !x.n), size = ['folds', 'cuts', 'round_gone'].includes(e1.why);
          const nm = (!(rounds && size) && tp.faces[e1.face]?.name) || xs[0].ref.name, face = wordsOfFace(part, nm), wall = (why) => t('offsetface.err.on_face', { why: t(`resizehole.err.${why}`, { face }), face });
          let why = e1.why === 'rim' ? wall(e1.vars.why) : rounds && e1.why === 'folds' ? wall('edge') : rounds && e1.why === 'cuts' ? wall('cuts')
            : t(`${move && size ? 'moveface' : 'offsetface'}.err.${e1.why}`, { face: e1.why.startsWith('round') ? face : nm });
          if (bodies.length > 1) why = t('offsetface.err.on_body', { why, face: wordsOfFace(part, xs[0].ref.name), body: BD.bodyLabel(part, e.id) });
          fail(why, { ...(size && !vec.v && !(rounds && e1.why !== 'round_gone') ? sizeFault(ns, e1.why) : { why: e1.why }), ...(move ? { movedFace: { ...seen(), refused: true } } : {}) });
        }
      }
    } catch (e1) { free(); throw e1; }
    const sum = (k) => done.reduce((s, d) => s + d[k], 0);
    if (still) { const v = [...units.keys()].reduce((s, { e }) => s + engOf(e.b).measure(e.b.h).volume, 0); return { info: { movedFace: { ...seen(), still: true, at: last.cen, volume0: v, volume: v } }, warning: vecWords('moveface.vec.waits') }; }
    // every body is there: now they change, and the planes later sketches sit on go with their faces
    const alone = (name, ok) => all.every((x) => x.R.faces.every((o) => o.name !== name || ok(x, o)));
    for (const d of done) {
      d.at.e.b = d.b; d.at.e.box = d.box;
      for (const x of d.xs) if (x.n && alone(x.fc.name, (at, o) => list.some((y) => y.at === at && y.fc === o && V.len(V.sub(y.s, x.s)) < 1e-9))) follow(ctx, x.fc.name, (fr) => (move || V.dot(fr.n, x.n) > 1 - 1e-6 ? { ...fr, o: V.add(fr.o, x.s) } : fr));
      for (const { k, plane } of d.out.beside || []) if (plane) {   // it leans, or it was carried along by the faces around it
        const fc = d.at.R.faces.find((o) => o.index === k), n = FS.outward(d.out.topo.faces[k]), o = d.out.topo.faces[k].s.o;
        if (alone(fc.name, (at, q) => q === fc)) follow(ctx, fc.name, (fr) => V.frameFor(n, V.sub(fr.o, V.mul(n, V.dot(V.sub(fr.o, o), n)))));
      }
    }
    for (const b of made) if (!done.some((d) => d.b === b)) dispose(K, b);
    // which faces were on which body, and the way: a body taken to the mesh kernel by a later step is built again from its own steps
    const own = { made: done.map((d) => ({ id: d.at.e.id, from: [d.at.e.id] })), ...(bodies.length > 1 ? { only: { faces: Object.fromEntries(done.map((d) => [d.at.e.id, d.xs.map((x) => x.ref)])), ...(way && f.dir.edge ? { dir: way } : {}) } } : {}) };
    const nameOf = (d, k) => d.at.R.faces.find((o) => o.index === k).name;
    const info = { faces: names, distance: dist, volume0: sum('volume0'), volume: sum('volume'), checked: !unsure,
      ...(done.length > 1 ? { bodies: done.map((d) => ({ id: d.at.e.id, name: BD.bodyLabel(part, d.at.e.id), faces: d.xs.length, volume0: d.volume0, volume: d.volume })) } : {}) };
    const warning = unsure ? { warning: t(`${ns}.warn.unchecked`) } : {};
    if (move) return { info: { movedFace: { ...seen(), ...info, area: list.reduce((s, x) => s + x.fc.row.area, 0), beside: done.flatMap((d) => d.out.beside.map(({ k, did }) => ({ name: nameOf(d, k), did }))) } }, ...own, ...warning };
    const walls = done.flatMap((d) => d.out.walls.map((w) => ({ ...w, face: d.xs.find((x) => x.fc.index === w.face).ref.name }))), flat = list.find((x) => x.n);
    return { info: { offsetFace: { ...info, ...(flat ? { dir: [...flat.n], at: V.add(flat.cen, flat.s) } : {}), ...(walls.length ? { round: walls[0].kind, d0: walls[0].d0, d: walls[0].d, walls, wallFirst: !list[0].n } : { replaced: false }) } }, ...own, ...warning };
  }
  /** The draft in the smlib engine (feature 'draft'), when its hinge is the same one: a neutral plane square to the pull.
   *  → false when SMLib does not take it (the caller then edits the planes itself); the body is changed only on true. */
  async function draftInSmlib(f, topo, newPlane, newName, neutral, pull, angle) {
    if (Math.abs(Math.abs(V.dot(neutral.n, pull)) - 1) > 1e-12) return false;
    // a face's plane in either record; `same` also takes the plane seen from its other side
    const same = (a, b) => { const k = V.dot(a.n, b.n); return Math.abs(Math.abs(k) - 1) < 1e-9 && Math.abs(a.d - b.d * Math.sign(k)) < 1e-7 * (1 + Math.abs(b.d)); };
    const planeOf = (s) => (s.kind === 'plane' ? { n: s.n || s.z, d: V.dot(s.o, s.n || s.z) } : null);
    let tmp = null, res = null;
    try {
      if (!S) S = await K.smlib();
      let h = body.h;
      if (body.engine !== 'smlib') {
        const r = await K.reg.transfer(body.h, 'smlib', { prefer: ['krn.nurbs'] });
        tmp = h = r.solid;
        if (r.via !== 'krn.nurbs') return false;
      }
      const theirs = S.exportSolid(h, { as: ['krn.smlib'] })['krn.smlib'], faces = [];
      for (const k of newPlane.keys()) {
        const want = planeOf(topo.faces[k].s), hit = theirs.faces.map((x, i) => [planeOf(x.s), i]).filter(([p]) => p && same(p, want));
        if (hit.length !== 1) return false;   // several faces in one plane: which one was picked is not said by the plane
        faces.push(hit[0][1]);
      }
      res = S.feature('draft', h, { faces, pull, neutral: V.dot(neutral.o, pull), angle }, { measure: false }).solid;
      const out = S.exportSolid(res, { as: ['krn.smlib'] })['krn.smlib'];
      // the names: every flat face of the result is the source face in its plane (a drafted one: in its new plane)
      const from = topo.faces.map((x, k) => ({ x, k, p: newPlane.has(k) ? newPlane.get(k) : planeOf(x.s) })), found = new Set();
      out.faces = out.faces.map((fc) => {
        const p = planeOf(fc.s), hit = p ? from.filter((q) => q.p && same(p, q.p)) : [];
        if (hit.length !== 1) return fc;
        const { x, k } = hit[0], name = newName.get(k) || x.name;
        found.add(k);
        const got = { ...fc, name };
        if (!newName.has(k) && x.aka) got.aka = x.aka; else delete got.aka;
        return got;
      });
      // every drafted face must still be there; one that went is draftTopo's to refuse (draft_fold)
      if ([...newPlane.keys()].some((k) => !found.has(k))) return false;
      for (const fc of out.faces) if (fc.name) alias.set(fc.name, fc.name);
      setBody({ engine: 'smlib', h: topoToSmlib(out, f.id) });
      box = boxOfTopo(out);
      return true;
    } catch (e) {
      if (e && typeof e.code === 'string' && e.code.startsWith('krn.err.')) return false;
      throw e;
    } finally { for (const x of [res, tmp]) if (x) { try { S.dispose(x); } catch { /* gone */ } } }
  }
  /**
   * MW.1623: what happens where three or more chamfered edges meet. With no choice made each engine builds as before, and the
   * result says how many such points there are and what was made there (the panel shows it). With a choice made the edges are
   * cut as wedges that run on (mitred) and, for Flat, each point is taken off by an exact pyramid under one flat face.
   */
  /** MW.1712: the room check of the mesh kernel on the exact solid, for straight edges between two flat faces whose own edges are
   *  all straight (their reach is then exact). Refuses in words; a chamfer saved before the rule passes and gets the warning. */
  function chamferFits(f, round = false) {
    const size = round ? f.r : f.d;
    if (!body || !(size > 0) || !f.edges.length) return null;
    const R = rows(), crows = [], seen = new Set();
    for (const ref of f.edges) {
      const e = resolveEdge(R, ref);
      if (!e || seen.has(e.index) || e.row.type !== 'line') continue;
      seen.add(e.index);
      const [fa, fb] = e.of;
      if (!fa || !fb || fa.row.type !== 'plane' || fb.row.type !== 'plane') continue;
      const own = (fc) => R.edges.filter((x) => x.of.includes(fc));
      if ([fa, fb].some((fc) => own(fc).some((x) => x.row.type !== 'line'))) continue;
      const first = [...ref.faces].sort()[!round && f.flip ? 1 : 0], one = fa.name === first || fa.aka.includes(first) ? fa : fb, two = one === fa ? fb : fa;
      const a = e.row.a, dir = V.norm(V.sub(e.row.b, e.row.a)), mid = V.add(a, V.mul(dir, V.len(V.sub(e.row.b, a)) / 2));
      const into = (fc) => { const w = V.norm(V.cross(fc.row.n, dir)); return V.dot(V.sub(fc.row.at, mid), w) < 0 ? V.mul(w, -1) : w; };
      const u1 = into(one), u2 = into(two);
      let d1 = f.d, d2 = f.d;
      if (round) [d1, d2] = setbacks(f.r, u1, u2, one.row.n, two.row.n);
      else if (f.mode === 'two') d2 = f.d2;
      else if (f.mode === 'angle') { const al = f.angle * Math.PI / 180; d2 = f.d * Math.sin(al) / Math.sin(Math.PI - al - Math.acos(Math.max(-1, Math.min(1, V.dot(u1, u2))))); }
      for (const [fc, u, s] of [[one, u1, d1], [two, u2, d2]]) {
        let reach = 0;
        for (const x of own(fc)) for (const p of [x.row.a, x.row.b]) reach = Math.max(reach, V.dot(V.sub(p, a), u));
        crows.push({ face: fc.name, a, u, s, reach, ...(round ? { of: f.r } : {}) });
      }
    }
    const tight = chamferRoom(crows, size, round);
    if (!tight) return null;
    if (!oldChamfer(f)) fail(tight.message, tight.info);
    return fitWords(round ? 'kernel.mesh.fillet_old' : 'kernel.mesh.chamfer_old');
  }
  async function cornerChamfer(f) {
    const before = body && f.edges.length ? rows() : null;
    const own = () => (f.mode === 'two' || f.mode === 'angle' ? wedgeChamfer(f) : edgeFeature(f, 'chamfer'));
    let meets = [], edges = [], idx = [];
    const worked = new Map();
    if (before) {
      edges = before.edges.map((x) => ({ a: x.row.a, b: x.row.b, type: x.row.type, faces: x.faces, of: x.of, key: x.key }));
      f.edges.forEach((ref, k) => { const e = resolveEdge(before, ref); if (e) { const i = before.edges.indexOf(e); idx.push(i); worked.set(i, { k, sides: [] }); } });
      meets = cornerMeets({ edges }, worked);
    }
    if (!meets.length) return own();
    if (!f.cornerCut) {
      const out = await own();
      const flat = rows().faces.some((x) => x.name?.startsWith(`${f.id}.corner:`) || x.aka.some((a) => a.startsWith(`${f.id}.corner:`)));
      return { ...out, cornerMeets: meets.length, cornerMade: flat ? 'flat' : 'miter' };
    }
    const other = (why) => new Fallback(f.id, 'feature_type', { label: cornerWords('ui.cornercut.label') + ' · ' + cornerWords(why) });
    const why = `ui.cornercut.${f.cornerCut}`;
    // the wedges are right only for straight outside edges between flat faces, with no run carrying on past a picked edge
    const faceOf = (e, name) => e.of.find((x) => x.name === name || x.aka.includes(name));
    const into = (e, one) => {
      const a = faceOf(e, one), b = e.of.find((x) => x !== a);
      return a && b && a.row.type === 'plane' && b.row.type === 'plane' && e.type === 'line' ? intoFace(edges, a.name, e.a, e.b, a.row.n, b.row.n) : null;
    };
    const isOutside = (x) => (into(edges[x.ei], edges[x.ei].faces[0]) && into(edges[x.ei], edges[x.ei].faces[1]) ? true : null);
    const distances = new Map();
    for (const [i, rec] of worked) {
      const e = edges[i], ref = f.edges[rec.k], first = [...ref.faces].sort()[f.flip ? 1 : 0];
      const one = faceOf(e, first) || e.of[0], two = e.of.find((x) => x !== one);
      const u1 = into(e, one.name)?.w, u2 = two && into(e, two.name)?.w;
      if (!u1 || !u2 || (f.run && edgeRun({ faces: before.faces.map((x) => ({ ...x.row, name: x.name })), edges }, i).length > 1)) throw other(why);
      let d2 = f.d;
      if (f.mode === 'two') d2 = f.d2;
      else if (f.mode === 'angle') { const al = f.angle * Math.PI / 180, th = Math.acos(Math.max(-1, Math.min(1, V.dot(u1, u2)))); d2 = f.d * Math.sin(al) / Math.sin(Math.PI - al - th); }
      if (!(f.d > 0) || !(d2 > 0)) return own();
      rec.sides = [{ face: one.name, u: u1, w: f.d }, { face: two.name, u: u2, w: d2 }];
      distances.set(rec.k, d2);
    }
    const pieces = [];
    if (f.cornerCut === 'flat') {
      for (const [n, meet] of meets.entries()) {
        const piece = flatPiece(null, meet, worked, isOutside);
        if (piece.error === 'room') fail(cornerWords('model.cornercut.room', { at: meet.p.map((x) => String(+x.toFixed(3))).join(', ') }));
        if (piece.error) throw other(why);
        pieces.push({ topo: pyramidTopo(piece, `${f.id}.corner:${n}`), op: 'cut' });   // i18n-ignore: a face name (identifier)
      }
    }
    const out = await wedgeChamfer(f, distances, pieces);
    return { ...out, cornerMeets: meets.length };
  }
  async function edgeFeature(f, kind) {
    // 0.14 MW.136: a radius per edge is the mesh kernel's: the whole part is built there and says why
    if (kind === 'fillet' && f.by === 'width') throw new Fallback(f.id, 'feature_type', { label: t('model.fillet.width_label') });
    if (kind === 'fillet' && (sectionOf(f) !== 'circular' || f.d2 !== undefined)) return sectionFillet(f);   // MW.1660
    if (!body) fail(t(kind === 'fillet' ? 'model.brep.no_body_round' : 'model.brep.no_body_chamfer'));
    const size = kind === 'fillet' ? f.r : f.d;
    if (!(size > 0)) fail(t(size < 0 ? (kind === 'fillet' ? 'model.brep.radius_negative' : 'model.brep.distance_negative') : kind === 'fillet' ? 'model.brep.radius_positive' : 'model.brep.distance_positive'));
    if (!f.edges.length) fail(t('model.brep.pick_edges'));
    const variable = kind === 'fillet' && typeof f.r2 === 'number';
    if (variable && !(f.r2 > 0)) fail(t('model.brep.radius_positive'));
    await inSmlib();
    const R = rows(), picked = [], seen = new Set();
    for (const ref of f.edges) {
      const e = resolveEdge(R, ref);
      if (!e) fail(t(kind === 'fillet' ? 'model.brep.round_edge_gone' : 'model.brep.chamfer_edge_gone', { a: ref.faces[0], b: ref.faces[1] }));
      if (seen.has(e.index)) continue;
      seen.add(e.index); picked.push(e);
    }
    // MW.1668: the engine's filleter does not make a round at an inside corner of two edges: the standard solid builds that step
    const rim = kind === 'fillet' ? cornersByOutline(R.edges.map((x) => ({ ...x.row, of: x.of })), picked.map((x) => ({ ...x.row, of: x.of }))) : null;
    if (rim?.inside) throw new Fallback(f.id, 'feature_type', { label: rimWords('ui.rimcorner.handed') });
    // a radius that changes along the edge: the kernel's own variable-radius round, from r at the edge's start to r2 at its end
    // (the kernel's edge direction; Flip swaps the two). Its faces are splines: the part is reported approximate.
    const args = kind === 'fillet' ? (variable ? { radius: f.flip ? f.r2 : f.r, radius2: f.flip ? f.r : f.r2 } : { radius: size }) : { distance: size };
    const out = S.feature(kind, body.h, { edges: picked.map((p) => p.index), ...args, chain: !variable, name: f.id }, { measure: false });
    if (variable) notes.push({ feature: f.id, note: 'fillet_variable_spline' });
    setBody({ engine: 'smlib', h: out.solid });
    nameNew(f, picked);
    return { count: picked.length, ...(rim?.outside ? { rimInside: 0, rimOutside: rim.outside } : {}) };
  }
  /**
   * MW.1660: a Fillet with a shaped section and/or a second distance: the section as one rational curve, pushed along a straight
   * edge between two flat faces or turned about the axis of a full round rim, then cut off (or added). Picked edges that meet, runs
   * and anything else are refused in words: no facets pass for exact.
   */
  async function sectionFillet(f) {
    if (!body) fail(t('model.brep.no_body_round'));
    const section = sectionOf(f), two = f.d2 !== undefined, rho = section === 'tangent' ? weightOf(f) : rhoOf(f);
    if (two && !(f.d2 > 0)) fail(t('model.brep.d2_positive'));
    if (two && typeof f.r2 === 'number') fail(secondWords('kernel.mesh.fillet_two_variable'));
    if (two && f.keep === true) fail(secondWords('kernel.mesh.fillet_two_keep'));
    if (two && section === 'circular') fail(secondWords('kernel.mesh.fillet_two_circular'));
    if (f.keep === true || typeof f.r2 === 'number' || Array.isArray(f.full)) fail(t(section === 'tangent' ? 'model.brep.fillet_tangent_exact' : 'model.brep.fillet_section_exact'));
    if (!(f.r > 0)) fail(t('model.brep.radius_positive'));
    if (!f.edges.length) fail(t('model.brep.pick_edges'));
    await inSmlib();
    const R = rows(), tools = [], seen = new Set(), used = [], named = [];
    const size = Math.max(1, V.len(V.sub(box.max, box.min)));
    const say = (v) => String(Math.round(v * 10) / 10);
    const tooBig = (s, room, max) => fail(two ? secondWords('kernel.mesh.fillet_two_room', { size: say(s), room: say(room), max: say(max) }) : t('kernel.mesh.round_too_big', { size: say(s), room: say(room), max: say(max) }), { code: 'round_no_fit', max: Math.floor(f.r * room / s * 10 + 1e-6) / 10, ratio: room / s });
    f.edges.forEach((ref, k) => {
      const e = resolveEdge(R, ref);
      if (!e) fail(t('model.brep.round_edge_gone', { a: ref.faces[0], b: ref.faces[1] }));
      if (seen.has(e.index)) return;
      seen.add(e.index);
      if (f.run && edgeRun({ faces: R.faces.map((x) => ({ ...x.row, name: x.name })), edges: R.edges.map((x) => ({ ...x.row, faces: x.faces, at: x.at })) }, e.index).length > 1) fail(secondWords('model.brep.fillet_shape_corner'));
      // corners where picked edges meet are not built on the exact path
      for (const p of [e.row.a, e.row.b]) if (e.row.type === 'line' && used.some((q) => V.len(V.sub(p, q)) <= 1e-7 * size)) fail(secondWords('model.brep.fillet_shape_corner'));
      used.push(e.row.a, e.row.b);
      const [fa, fb] = e.of;
      if (!fa || !fb) fail(secondWords('model.brep.fillet_shape_faces'));
      // the first size goes on the first face by name, or on the other one with Swap sides (the default solid's rule)
      const first = [...ref.faces].sort()[f.swap ? 1 : 0], one = fa.name === first || fa.aka.includes(first) ? fa : fb, other = one === fa ? fb : fa;
      const tag = `${f.id}~r${k}`;
      let made, run;
      if (e.row.type === 'line' && fa.row.type === 'plane' && fb.row.type === 'plane') {
        const a = e.row.a, dir = V.norm(V.sub(e.row.b, a)), L = V.len(V.sub(e.row.b, a)), mid = V.add(a, V.mul(dir, L / 2));
        /** The direction in face `fc`, square to the edge, that runs into it (towards the face's own point). */
        const into = (fc) => { const w = V.norm(V.cross(fc.row.n, dir)); return V.dot(V.sub(fc.row.at, mid), w) < 0 ? V.mul(w, -1) : w; };
        const uA = into(one), uB = into(other), nA = one.row.n, nB = other.row.n, convex = V.dot(uA, nB) < 0;
        const [sA, sB] = two ? [f.r, f.d2] : setbacks(f.r, uA, uB, nA, nB);
        if (!(sA > 0 && sB > 0)) fail(t('model.brep.round_no_fit', { size: f.r }), { code: 'round_no_fit' });
        for (const [fc, u, s] of [[one, uA, sA], [other, uB, sB]]) {
          let reach = 0;
          for (const x of R.edges) if (x.of.includes(fc)) for (const p of [x.row.a, x.row.b, x.at]) reach = Math.max(reach, V.dot(V.sub(p, a), u));
          if (s > reach * (1 + 1e-9)) tooBig(s, reach, s * reach / s);
        }
        // a cut runs a little past both ends, which is right only where the body ends there; an added round stops at the ends
        const m = convex ? 0.02 * L + 1e-3 * size : 0;
        if (convex) for (const [end, away] of [[e.row.a, V.mul(dir, -1)], [e.row.b, dir]]) {
          for (const fc of R.faces) {
            if (fc === fa || fc === fb) continue;
            const touches = R.edges.some((x) => x.of.includes(fc) && (V.len(V.sub(x.row.a, end)) <= 1e-9 * size || V.len(V.sub(x.row.b, end)) <= 1e-9 * size));
            if (touches && !(fc.row.type === 'plane' && V.dot(fc.row.n, away) > 1e-9)) fail(secondWords('model.brep.fillet_shape_end'));
          }
        }
        made = straightSection({ O: V.sub(a, V.mul(dir, m)), uA, uB, nA, nB, sA, sB, section, rho });
        run = () => S.feature('extrude', null, { profile: made.profile, direction: dir, distance: L + 2 * m, name: tag }, { measure: false }).solid;
      } else if (e.row.type === 'circle' && e.row.circ && [fa, fb].some((x) => x.row.type === 'plane') && [fa, fb].some((x) => x.row.type === 'cylinder')) {
        const flat = fa.row.type === 'plane' ? fa : fb, wall = flat === fa ? fb : fa, n = V.norm(flat.row.n), c = e.row.circ.c, Rr = e.row.circ.r;
        if (V.len(V.sub(e.row.a, e.row.b)) > 1e-7 * size) fail(secondWords('model.brep.fillet_shape_faces'));   // an arc: not a full rim
        const along = (p) => V.dot(V.sub(p, c), n), radial = (p) => { const v = V.sub(p, c); return V.len(V.sub(v, V.mul(n, V.dot(v, n)))); };
        const onFace = (fc) => R.edges.filter((x) => x.of.includes(fc)).flatMap((x) => [x.row.a, x.row.b, x.at]);
        const zs = onFace(wall).map(along), uz = Math.max(...zs) > -Math.min(...zs) ? 1 : -1, height = Math.max(...zs.map((z) => z * uz));
        const other2 = onFace(flat).map(radial).filter((r) => Math.abs(r - Rr) > 1e-7 * size);
        const ur = other2.length ? (Math.max(...other2) > Rr ? 1 : -1) : radial(flat.row.at) > Rr * (1 + 1e-7) ? 1 : -1;
        const room = ur < 0 ? Rr : other2.length ? Math.max(...other2) - Rr : Infinity;
        // the first size is along the face named first, the second along the other (both the radius without a second distance)
        const ds = !two ? f.r : one === flat ? f.r : f.d2, dw = !two ? f.r : one === flat ? f.d2 : f.r;
        if (dw > height * (1 + 1e-9)) fail(t('kernel.mesh.rim_wall', { what: FEATURE_LABELS.fillet, size: say(dw), room: say(height), max: say(height) }), { code: 'rim_no_fit', ratio: height / dw });
        if (ds > room * (1 + 1e-9)) fail(t(ur < 0 ? 'kernel.mesh.rim_radius' : 'kernel.mesh.rim_room', { what: FEATURE_LABELS.fillet, size: say(ds), room: say(room), max: say(room) }), { code: 'rim_no_fit', ratio: room / ds });
        const phase = V.norm(V.sub(V.sub(e.row.a, c), V.mul(n, along(e.row.a))));
        made = rimProfile({ c, n, phase, R: Rr, ur, uz, ds, dw, section, rho });
        run = () => S.feature('revolve', null, { profile: made.profile, base: c, axis: n, angle: TAU, name: tag }, { measure: false }).solid;
      } else fail(secondWords('model.brep.fillet_shape_faces'));
      let h;
      try { h = run(); } catch (err) { if (err instanceof Refuse) throw err; fail(secondWords('model.brep.fillet_shape_engine', { why: err.vars?.cause || err.code || err.message })); }
      const curved = `${tag}.side:${made.side}`, blend = `${f.id}.blend:${k}`;
      named.push(blend);
      tools.push(smlibTool(h, made.convex ? 'cut' : 'add', (base) => (base === curved ? blend : `${f.id}.fr${k}.${base.slice(tag.length + 1) || base}`)));
    });
    const r = {};
    // every cut first, then every add (apply works one kind at a time)
    for (const op of ['cut', 'add']) { const list = tools.filter((x) => x.op === op); if (list.length) await apply(f, r, list); }
    if (body) for (const n of named) alias.set(n, n);
    if (body && !rows().faces.some((x) => named.includes(x.name))) fail(secondWords('model.brep.fillet_shape_engine', { why: 'no_face' }));
    return { count: named.length, ...(r.warning ? { warning: r.warning } : {}) };
  }
  /**
   * A chamfer with two distances (or a distance and an angle): a wedge cut along a STRAIGHT edge between two FLAT faces, exact.
   * The wedge runs a little past both ends of the edge, which is right only where the body ends there (every other face at an end
   * faces away along the edge): anything else is refused, not approximated.
   */
  async function wedgeChamfer(f, distances = null, pieces = []) {
    if (!body) fail(t('model.brep.no_body_chamfer'));
    if (!(f.d > 0)) fail(t('model.brep.distance_positive'));
    if (f.mode === 'two' && !(f.d2 > 0)) fail(t('model.brep.d2_positive'));
    if (f.mode === 'angle' && !(f.angle > 0 && f.angle < 90)) fail(t('model.brep.chamfer_angle'));
    if (!f.edges.length) fail(t('model.brep.pick_edges'));
    const R = rows(), tools = [], seen = new Set();
    const size = Math.max(1, V.len(V.sub(box.max, box.min)));
    f.edges.forEach((ref, k) => {
      const e = resolveEdge(R, ref);
      if (!e) fail(t('model.brep.chamfer_edge_gone', { a: ref.faces[0], b: ref.faces[1] }));
      if (seen.has(e.index)) return;
      seen.add(e.index);
      const [fa, fb] = e.of;
      if (e.row.type !== 'line' || !fa || !fb || fa.row.type !== 'plane' || fb.row.type !== 'plane') throw new Refuse('chamfer_mode');
      // the face the first distance is measured on: faces[0] of the reference (sorted), or faces[1] when flipped (brep.js: the same rule)
      const first = [...ref.faces].sort()[f.flip ? 1 : 0], one = fa.name === first || fa.aka.includes(first) ? fa : fb, two = one === fa ? fb : fa;
      const d1 = f.d, d2 = distances ? distances.get(k) : f.mode === 'two' ? f.d2 : f.d * Math.tan(f.angle * Math.PI / 180);
      const dir = V.norm(V.sub(e.row.b, e.row.a)), L = V.len(V.sub(e.row.b, e.row.a));
      // in each face, the direction from the edge into the face (square to the edge, in the face's plane, away from the other face)
      const into = (fc, other) => { let w = V.norm(V.cross(fc.row.n, dir)); if (V.dot(w, other.row.n) > 0) w = V.mul(w, -1); return w; };
      const w1 = into(one, two), w2 = into(two, one);
      // free ends only: every other face at an end vertex must face away along the edge
      for (const [end, away] of [[e.row.a, V.mul(dir, -1)], [e.row.b, dir]]) {
        for (const fc of R.faces) {
          if (fc === fa || fc === fb) continue;
          const touches = R.edges.some((x) => x.of.includes(fc) && (V.len(V.sub(x.row.a, end)) <= 1e-9 * size || V.len(V.sub(x.row.b, end)) <= 1e-9 * size));
          if (touches && !(fc.row.type === 'plane' && V.dot(fc.row.n, away) > 1e-9)) throw new Refuse('chamfer_mode', { why: 'end' });
        }
      }
      // the wedge's triangle in a frame whose normal runs along the edge: the corner, d1 along the first face, d2 along the second
      const m = 0.02 * L + 1e-3 * size, y0 = V.cross(dir, w1), fr = frameOf(V.sub(e.row.a, V.mul(dir, m)), w1, y0);
      const P = [[0, 0], [d1, 0], [V.dot(w2, w1) * d2, V.dot(w2, y0) * d2]];
      if (P[2][1] < 0) { P[2] = [P[2][0], P[2][1]]; }
      const ccw = (P[1][0] - P[0][0]) * (P[2][1] - P[0][1]) - (P[1][1] - P[0][1]) * (P[2][0] - P[0][0]) > 0, pts = ccw ? P : [P[0], P[2], P[1]];
      const ids = ccw ? ['leg1', 'bevel', 'leg2'] : ['leg2', 'bevel', 'leg1'];
      const segs = pts.map((p, i) => ({ type: 'line', a: p, b: pts[(i + 1) % 3], id: ids[i] }));
      tools.push({ topo: prism({ outer: { segs, circleCcw: true }, holes: [] }, fr, 0, L + 2 * m, (kind, sg) => (kind === 'side' && sg.id === 'bevel' ? `${f.id}.bevel:${k}` : `${f.id}.wedge${k}.${kind}${sg ? ':' + sg.id : ''}`)), op: 'cut' });   // i18n-ignore: face names (identifiers)
    });
    const r = {};
    await apply(f, r, [...tools, ...pieces]);
    if (body && body.engine === 'smlib') for (let k = 0; k < f.edges.length; k++) alias.set(`${f.id}.bevel:${k}`, `${f.id}.bevel:${k}`);   // i18n-ignore: a face name (identifier)
    return { count: tools.length, ...(r.warning ? { warning: r.warning } : {}) };
  }

  /** A solid made in the smlib engine as a tool: it stays there (its handle), its faces get PartCraft's names through `alias`. */
  function smlibTool(h, op, rename) {
    for (const row of S.faces(h).faces) alias.set(row.base ?? row.name, rename(row.base ?? row.name, row));
    return { engine: 'smlib', op, h, box: boxOfTopo(S.topology(h)) };
  }

  /** 0.16: the outlines with round sides of an extrude along a line, each extruded along the line in the smlib engine (leaned()). */
  ctx.leanedSolids = async ({ f, frame, groups, lean, z0, h, name }) => {
    await inSmlib();
    // the direction per unit of height is lean.d / lean.cos; the engine takes the unit direction and the length along it
    const tools = [];
    for (const g of groups) {
      let solid = null;
      const run = (loop, li, from, to) => {
        const at = { ...frame, o: V.add(frame.o, V.mul(V.add(frame.n, lean.s), from)) };
        const tag = `${f.id}~${li}`;
        return S.feature('extrude', null, { profile: curves3(loop.segs, at, loop.circleCcw), direction: lean.d, distance: (to - from) / lean.cos, name: tag }, { measure: false }).solid;
      };
      try {
        solid = run(g.outer, 0, z0, z0 + h);
        // a hole is first cut cap to cap (its end edges stay true ellipses); when the engine refuses the two flat faces lying on
        // each other it is run past both caps instead, and those edges are then fitted curves
        for (let i = 0; i < g.holes.length; i++) {
          let cut = null;
          for (const past of [0, 1 + 0.01 * h]) {
            const core = run(g.holes[i], i + 1, z0 - past, z0 + h + past);
            try { cut = S.boolean(solid, core, 'subtract', SBOOL); } catch (e) { if (past) throw e; } finally { dispose(K, { engine: 'smlib', h: core }); }
            if (cut) break;
          }
          dispose(K, { engine: 'smlib', h: solid }); solid = cut.solid;
        }
      } catch (e) {
        if (solid) dispose(K, { engine: 'smlib', h: solid });
        if (e instanceof Refuse) throw e;
        throw new Refuse('extrude_along');
      }
      // the engine's own names do not tell the faces apart reliably (a cap or an arc's face can carry another curve's number), so
      // every face is named from its geometry and the solid is taken in again: a flat face square to the sketch normal at z0 or
      // z0 + h is a cap; any other face is the side of the segment its own point, carried back along the line, lies on
      const topo = S.exportSolid(solid, { as: ['krn.smlib'] })['krn.smlib'];
      const eps = 1e-7 * Math.max(1, h, V.len(V.sub(frame.o, [0, 0, 0])));
      const rows = S.faces(solid).faces, segs = [g.outer, ...g.holes].flatMap((l) => l.segs);
      const faces = topo.faces.map((x, k) => {
        const { aka, ...face } = x;
        const z = x.s.kind === 'plane' && Math.abs(V.dot(x.s.n, frame.n)) > 1 - 1e-9 ? V.dot(V.sub(x.s.o, frame.o), frame.n) : null;
        if (z !== null && Math.abs(z - z0) <= eps) return { ...face, name: name('start') };
        if (z !== null && Math.abs(z - z0 - h) <= eps) return { ...face, name: name('end') };
        const at = rows[k].at, up = V.dot(V.sub(at, frame.o), frame.n), p = V.toPlane(frame, V.sub(at, V.mul(lean.s, up)));
        let best = segs[0];
        for (const sg of segs) if (segDist(sg, p) < segDist(best, p)) best = sg;
        return { ...face, name: name('side', best) };
      });
      dispose(K, { engine: 'smlib', h: solid });
      // the box of the outline at both caps (the engine's vertices alone would miss how far a whole circle reaches)
      const ends = [z0, z0 + h].map((z) => curveBox(curves3(g.outer.segs, { ...frame, o: V.add(frame.o, V.mul(V.add(frame.n, lean.s), z)) }, g.outer.circleCcw)));
      const bx = { min: ends[0].min.map((v, k) => Math.min(v, ends[1].min[k])), max: ends[0].max.map((v, k) => Math.max(v, ends[1].max[k])) };
      tools.push({ engine: 'smlib', op: f.op, h: topoToSmlib({ ...topo, faces }, f.id), box: bx, leaned: true });
    }
    return tools;
  };

  /**
   * Sweep: a sketch profile along a path of lines and arcs in one plane, the profile square to the path at its start (the kernel's
   * planar-path sweep; corners of the path are mitred). The kernel carries the profile by the centre of its bounding box. So that
   * the solid is where the sketch is, the path handed over is the sketch's path moved by an EXACT rule: its parallel curve in its
   * own plane at the centre's distance to the side (lines moved sideways, arcs with a larger or smaller radius about the same
   * centres, corners mitred), lifted by the centre's height above the plane. A profile carried along that curve by its centre
   * sweeps exactly what the same profile sweeps along the sketch's path.
   */
  async function sweepFeature(f) {
    let { sk, frame } = sketchOf(ctx, f.sketch);
    const pc = profileCurves(sk);
    if (pc.error) fail(t('model.brep_design.sweep_profile_error', { why: pc.error[0].toLowerCase() + pc.error.slice(1) }));
    if (!pc.loops.length) fail(t('model.brep_design.sweep_no_loop'));
    if (f.path.some((it) => it.sketch === f.sketch)) fail(t('model.brep_design.sweep_path_same_sketch'));
    if (!OPS[f.op]) throw new Refuse('new_body');
    if (f.orient === 'guide' || f.orient === 'fixed') throw new Refuse('sweep_orient', { orient: f.orient });
    const path = pathOf(f.path, f.name);
    if (f.profileAt === 'start') frame = placedFrame(frame, path.segs[0].a, startTangent(path.segs[0], path.n), f.profileTurn);   // MW.1662: moved once, before the builder
    // the profile sits at one end of the path
    const sc = Math.max(1, V.len(V.sub(path.end, path.start))), off = (p) => Math.abs(V.dot(V.sub(p, frame.o), frame.n));
    let segs = path.segs;
    if (off(path.start) > 1e-6 * sc) {
      if (off(path.end) > 1e-6 * sc) fail(t('model.brep_design.sweep_profile_at_end'));
      segs = segs.slice().reverse().map((s) => (s.kind === 'line' ? { kind: 'line', a: s.b, b: s.a } : { ...s, a: s.b, b: s.a, ccw: !s.ccw }));
    }
    const P0 = segs[0].a, t0 = startTangent(segs[0], path.n);
    if (Math.abs(Math.abs(V.dot(t0, frame.n)) - 1) > 1e-9) throw new Refuse('sweep_oblique');
    if (f.orient === 'binormal') { const bn = f.binormal ? V.norm(resolveDir(f.binormal, ctx).d) : fail(t('model.brep_design.sweep_pick_binormal')); if (path.n && Math.abs(Math.abs(V.dot(bn, path.n)) - 1) > 1e-9) throw new Refuse('sweep_orient', { orient: 'binormal' }); }
    const groups = orientLoops(pc.loops), tools = [];
    await inSmlib();
    // 0.14 MW.226: a twist or an end scale: the profile's own copies along the path, skinned (turnedSweep)
    const turned = !!f.twist || Math.abs((f.scale ?? 1) - 1) > 1e-12;
    if (turned) for (const g of groups) tools.push(turnedSweep(f, g, frame, segs, path.n, sc));
    for (const g of turned ? [] : groups) {
      const loops = [g.outer, ...g.holes], prof = loops.flatMap((l) => curves3(l.segs, frame, l.circleCcw)), flat = loops.flatMap((l) => l.segs);
      const bb = curveBox(prof), C = V.mul(V.add(bb.min, bb.max), 0.5), dC = V.sub(C, P0);
      if (Math.abs(V.dot(dC, t0)) > 1e-9 * sc) throw new Refuse('sweep_anchor');   // the box's centre is not in the profile's plane
      // the path's plane: its own when it has one (an arc, or lines that turn), else any plane through the line
      const B = path.n || V.norm(Math.abs(V.dot(dC, dC)) > 1e-18 * sc * sc && V.len(V.cross(t0, dC)) > 1e-9 * sc ? V.cross(t0, dC) : V.cross(t0, Math.abs(t0[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]));
      const left = V.cross(B, t0), dn = V.dot(dC, left), db = V.dot(dC, B);
      const moved = offsetPath(segs, B, dn, sc).map((s) => (s.kind === 'line' ? { kind: 'line', a: V.add(s.a, V.mul(B, db)), b: V.add(s.b, V.mul(B, db)) } : { ...s, c: V.add(s.c, V.mul(B, db)) }));
      const made = S.feature('sweep', null, { profile: prof, path: moved, name: f.id }, { measure: false });
      // each side face is the face one profile curve sweeps: the face's own point, carried back along the path to the sketch
      const back = pullBack(segs, B, P0);
      tools.push(smlibTool(made.solid, f.op, (nm, row) => {
        const rest = nm.startsWith(f.id + '.') ? nm.slice(f.id.length + 1) : nm;
        if (rest === 'start' || rest === 'end') return `${f.id}.${rest}`;
        let best = null, bd = Infinity;
        for (const q of back(row.at)) { const p2 = V.toPlane(frame, q); for (const sg of flat) { const d = segDist(sg, p2); if (d < bd) { bd = d; best = sg; } } }
        return best && bd <= 1e-6 * sc ? `${f.id}.side:${best.id}` : `${f.id}.side:x${rest.replace(/\W/g, '')}`;   // i18n-ignore: face names (identifiers)
      }));
    }
    const r = {};
    ctx.tools.set(f.id, [{ op: f.op }]);
    await apply(f, r, tools);
    return r.warning ? { warning: r.warning } : {};
  }
  /**
   * MW.1530 Tool groove: the solid a flat, ball-end, bull-nose or plain ball tool leaves as its tip runs along the path
   * (tool-sweep.js writes one exact body per run of moves; here they are read by the exact engine and joined in pairs).
   */
  async function toolGrooveFeature(f) {
    await inSmlib();
    if (!S) S = await K.smlib();
    // the tool stands upright: along +Y (the part's up), or along the axis of the setup the moves came from. The moves are worked
    // out with that axis as their Z (a sketch's path is turned into those coordinates) and the solids are placed back.
    const fr = f.frame || { o: [0, 0, 0], x: [1, 0, 0], y: [0, 0, -1], z: [0, 1, 0] };
    const turn = (v) => [V.dot(v, fr.x), V.dot(v, fr.y), V.dot(v, fr.z)], at = (p) => turn(V.sub(p, fr.o));
    let moves = f.moves;
    if (!moves) {
      if (!f.path.length) fail(t('toolgroove.err.path'));
      moves = sweepPieces({ path: f.path, name: f.name }).pieces.map((p) => {
        if (p.kind === 'line') return { k: 'line', a: at(p.a), b: at(p.b) };
        if (p.kind === 'arc') {
          const n = turn(V.norm(p.n)), a = at(p.a), c = at(p.c), b = p.b ? at(p.b) : a;
          if (Math.abs(Math.abs(n[2]) - 1) < 1e-9 && Math.abs(a[2] - c[2]) < 1e-7) return { k: 'arc', a, b, c: [c[0], c[1]], sweep: n[2] > 0 ? p.sweep : -p.sweep };
          return { k: 'arc3', a, b, c, n, sweep: p.sweep };
        }
        return { k: 'curve', f: (u) => { const [q, d] = p.d(p.lo + (p.hi - p.lo) * u); return [at(q), turn(V.mul(d, p.hi - p.lo))]; } };
      });
    }
    // the tip runs below the path by the depth, along the tool's axis
    const drop = f.depth || 0, down = (p) => [p[0], p[1], p[2] - drop];
    moves = moves.map((m) => (m.k === 'curve' ? { k: 'curve', f: (u) => { const [p, d] = m.f(u); return [down(p), d]; } }
      : { ...m, a: down(m.a), b: down(m.b), ...(m.k === 'arc3' ? { c: down(m.c) } : {}) }));
    let low = Infinity, high = -Infinity;
    for (const m of moves) for (const p of m.k === 'curve' ? Array.from({ length: 65 }, (_, k) => m.f(k / 64)[0]) : [m.a, m.b]) { low = Math.min(low, p[2]); high = Math.max(high, p[2]); }
    const sphere = f.tool.kind === 'sphere', reach = Math.max(f.tool.d, 1);
    let top = high + (f.shank ?? reach);
    if (f.shank == null && liveBodies().length && !sphere) {
      // up past the body the groove is cut in, so it opens upward
      const bx = unionBox();
      for (let c = 0; c < 8; c++) {
        const w = [c & 1 ? bx.max[0] : bx.min[0], c & 2 ? bx.max[1] : bx.min[1], c & 4 ? bx.max[2] : bx.min[2]];
        top = Math.max(top, V.dot(V.sub(w, fr.o), fr.z) + 1);
      }
    }
    let pieces;
    try { pieces = TSW.pathPieces(f.tool, moves, top, f.id); } catch (e) {
      if (!(e instanceof TSW.SweepRefuse)) throw e;
      fail(t('toolgroove.err.' + (['top', 'corner', 'diameter', 'empty', 'fit'].includes(e.code) ? e.code : 'shape')));
    }
    const place = [fr.x[0], fr.y[0], fr.z[0], fr.o[0], fr.x[1], fr.y[1], fr.z[1], fr.o[1], fr.x[2], fr.y[2], fr.z[2], fr.o[2], 0, 0, 0, 1];
    const read = (topo) => {
      const data = { format: 'krn-solid', v: 1, name: f.id, 'krn.smlib': { v: 1, vertices: topo.vertices, edges: topo.edges.map(({ c, t: tt, v }) => ({ c, t: tt, v })), faces: topo.faces.map(({ name, s, out, loops }) => ({ name, s, out, loops })) } };
      // the engine's two ways of placing the seams of round faces: rings read best as they are, rods with the seams cleared
      const ways = !topo.ridge && topo.faces.some((x) => x.s.kind === 'torus') ? [{}, { seams: 'clear' }] : [{ seams: 'clear' }, {}];
      let err;
      for (const w of ways) {
        try {
          let h = S.importSolid(data, { measure: false, ...w }).solid;
          for (const m of [topo.place, place]) if (m) { const moved = S.transform(h, m, { measure: false }).solid; S.dispose(h); h = moved; }
          return h;
        } catch (e) { if (e && e.code === 'krn.err.handle') throw e; err = e; }
      }
      throw err;
    };
    // a body of overlapping round passes the engine refuses is written about another origin and read again
    const readAny = (topo) => {
      for (let k = 0; ; k++) {
        try { return read(k ? topo.retry(k) : topo); } catch (e) { if ((e && e.code === 'krn.err.handle') || !topo.retry || k === 3) throw e; }
      }
    };
    const total = 2 * pieces.length;
    let done = 0, list = [];
    const tick = () => { done++; curFrac(0.95 * done / total); };
    const free = () => { for (const x of list) S.dispose(x.h); };
    for (const p of pieces) {
      try { list.push({ h: readAny(p.topo), from: p.move + 1, to: p.move + 1 }); } catch (e) { if (e && e.code === 'krn.err.handle') throw e; free(); fail(t('toolgroove.err.move', { n: p.move + 1 })); }
      tick();
    }
    // in pairs, then pairs of pairs: each join is between bodies of about one size
    while (list.length > 1) {
      const next = [];
      for (let k = 0; k < list.length; k += 2) {
        if (k + 1 === list.length) { next.push(list[k]); continue; }
        const x = list[k], y = list[k + 1];
        let h = null;
        for (const [p, q] of [[x, y], [y, x]]) { try { h = S.boolean(p.h, q.h, OPS.add, SBOOL).solid; break; } catch (e) { if (e && e.code === 'krn.err.handle') throw e; } }
        if (h === null) { for (const z of [...next, ...list.slice(k)]) S.dispose(z.h); fail(t('toolgroove.err.join', { a: x.from, b: y.to })); }
        S.dispose(x.h); S.dispose(y.h);
        next.push({ h, from: x.from, to: y.to });
        tick();
      }
      list = next;
    }
    const made = smlibTool(list[0].h, f.op, (nm) => (nm.startsWith(f.id + '.') ? nm : `${f.id}.${nm.replace(/\W/g, '')}`));   // i18n-ignore: face names (identifiers)
    ctx.tools.set(f.id, [{ op: f.op }]);
    return { tools: [made], info: { toolgroove: { moves: moves.length, pieces: pieces.length, fit: pieces.some((p) => p.fit) ? TSW.FIT_TOL : null, top, low } } };
  }
  /** 0.16 MW.943: a path item list, or a Helix, as the pieces sweep-frames.js walks. */
  function sweepPieces(f) {
    if (f.helix) {
      const g = ctx.refGeom.get(f.helix);
      if (!g || g.kind !== 'helix') fail(t('helix.err.helix_not_built'));
      const h = g.dims.height, e = 1e-6 * h;
      const d = (u) => { const a = Math.max(0, u - e), b = Math.min(h, u + e); return [helixPoint(g.dims, g.frame, u), V.mul(V.sub(helixPoint(g.dims, g.frame, b), helixPoint(g.dims, g.frame, a)), 1 / (b - a))]; };
      return { pieces: [{ kind: 'param', lo: 0, hi: h, d }], closed: false };
    }
    const { pieces, closed } = pathOf3(f.path, f.name), out = [];
    // a spline with a knot it can bend sharply at is cut there, so a corner inside it is mitered like any other
    const spans = (knots, deg, lo, hi) => { const count = new Map(); for (const k of knots) if (k > lo && k < hi) count.set(k, (count.get(k) || 0) + 1); return [lo, ...[...count].filter(([, n]) => n >= deg).map(([k]) => k), hi]; };
    for (const s of pieces) {
      if (s.kind === 'line' || s.kind === 'arc') { out.push(s); continue; }
      const deg = s.kind === 'curve' ? s.bs.deg : s.curve.deg, knots = s.kind === 'curve' ? s.bs.knots : s.curve.knots;
      let [lo, hi] = s.kind === 'curve' ? SPL.domain(s.bs) : CRV.domain(s.curve);
      if (s.half === 0) hi = (lo + hi) / 2; else if (s.half === 1) lo = (lo + hi) / 2;
      const br = spans(knots, deg, lo, hi), list = [];
      const derivs = s.kind === 'curve'
        ? (u) => { const [p, d] = SPL.derivsAt(s.bs, u, 1); return [V.toWorld(s.frame, p[0], p[1]), V.add(V.mul(s.frame.x, d[0]), V.mul(s.frame.y, d[1]))]; }
        : (u) => { const [p, d] = CRV.derivs(s.curve, u, 1); return [[p[0], p[1], p[2]], [d[0], d[1], d[2]]]; };
      for (let i = 0; i + 1 < br.length; i++) {
        const a = br[i], b = br[i + 1];
        list.push({ kind: 'param', lo: a, hi: b, d: (u) => { const at = derivs(u); return u >= b && b < hi ? [at[0], derivs(b - 1e-9 * (b - a))[1]] : at; } });
      }
      out.push(...(s.rev ? list.reverse().map(SF.reversed) : list));
    }
    return { pieces: out, closed };
  }

  /**
   * 0.16 MW.943: Sweep along any path: splines, closed loops, paths in space, model edges and Surfaces curves, sharp corners
   * mitered. The frames come from sweep-frames.js. A straight piece with a steady frame is extruded and an arc revolved (exact
   * faces); every other piece is skinned through copies of the profile (approximate); the pieces are then joined.
   */
  async function sweepAlong(f, checkOnly = false) {
    let { sk, frame } = sketchOf(ctx, f.sketch);
    const pc = profileCurves(sk);
    if (pc.error) fail(t('model.brep_design.sweep_profile_error', { why: pc.error[0].toLowerCase() + pc.error.slice(1) }));
    if (!pc.loops.length) fail(t('model.brep_design.sweep_no_loop'));
    if (!f.helix && f.path.some((it) => it.sketch === f.sketch)) fail(t('model.brep_design.sweep_path_same_sketch'));
    if (!OPS[f.op]) throw new Refuse('new_body');
    if (!f.helix && !f.path.length) fail(t('model.brep_design.path_pick'));
    let { pieces, closed } = sweepPieces(f);
    const carried = f.profileAt === 'start';   // MW.1662: the profile is moved to the start of the path, which stays where it starts
    if (carried) { const w = SF.walker(pieces[0]).at(0); frame = placedFrame(frame, w.p, w.t, f.profileTurn); }
    const groups = orientLoops(pc.loops);
    const all = groups.flatMap((g) => curves3(g.outer.segs, frame, g.outer.circleCcw)), box = curveBox(all), mid = V.mul(V.add(box.min, box.max), 0.5);
    const sc = Math.max(1, V.len(V.sub(box.max, box.min)), ...pieces.map((p) => SF.walker(p).len));
    const off = (p) => Math.abs(V.dot(V.sub(p, frame.o), frame.n));
    // the path starts where the profile is drawn
    if (carried) { /* already there */ } else if (closed) {
      const hit = SF.planeCrossing(pieces, frame.o, frame.n, mid, 1e-6 * sc);
      if (!hit) fail(t('model.brep_design.sweep_profile_off_loop'));
      const len = SF.walker(pieces[hit.i]).len, rest = [...pieces.slice(hit.i + 1), ...pieces.slice(0, hit.i)];
      if (hit.s <= 1e-6 * sc) pieces = [pieces[hit.i], ...rest];
      else if (hit.s >= len - 1e-6 * sc) pieces = [...rest, pieces[hit.i]];
      else pieces = [SF.slice(pieces[hit.i], hit.s, len), ...rest, SF.slice(pieces[hit.i], 0, hit.s)];
    } else {
      const last = pieces[pieces.length - 1], w = SF.walker(last);
      if (off(SF.walker(pieces[0]).at(0).p) > 1e-6 * sc) {
        if (off(w.at(w.len).p) > 1e-6 * sc) fail(t('model.brep_design.sweep_profile_at_end'));
        pieces = pieces.slice().reverse().map(SF.reversed);
      }
    }
    if (Math.abs(V.dot(SF.walker(pieces[0]).at(0).t, frame.n)) < 0.1) fail(t('model.brep_design.sweep_profile_along'));
    const twist = f.helix ? 0 : f.twist || 0, scale = f.helix ? 1 : f.scale ?? 1;
    if (closed && (Math.abs(scale - 1) > 1e-12 || Math.abs(twist % 360) > 1e-9)) fail(t('model.brep_design.sweep_closed_turn'));
    const tn = f.taper ? Math.tan(f.taper * Math.PI / 180) : 0;   // MW.1263: sweep-taper.js
    if (tn && closed) fail(t('sweeptaper.err.closed'));
    if (tn && Math.abs(scale - 1) > 1e-12) fail(t('sweeptaper.err.scale'));
    const mode = f.orient === 'guide' ? 'guide' : f.orient === 'fixed' ? 'fixed' : f.orient === 'binormal' ? 'up' : 'rmf';
    let up = [0, 1, 0], guide = null;
    if (f.orient === 'binormal') up = f.binormal ? V.norm(resolveDir(f.binormal, ctx).d) : fail(t('model.brep_design.sweep_pick_binormal'));
    if (mode === 'guide') {
      if (!f.guide?.length) fail(t('model.brep_design.sweep_pick_guide'));
      const g = sweepPieces({ path: f.guide, name: f.name });
      guide = g.pieces.flatMap((p) => { const w = SF.walker(p), n = p.kind === 'line' ? 1 : 180; return Array.from({ length: n + 1 }, (_, i) => w.at(w.len * i / n).p); });
    }
    const where = (s, at) => ({ len: V.fmt(s, 2), at: at.map((v) => +v.toFixed(2)).join(', ') });
    const ring = (at, along, r) => { const x = V.norm(V.cross(along, Math.abs(along[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])); return { p: at, x, y: V.cross(along, x), r: Math.max(0.5, r) }; };
    const reach = Math.max(...all.map((c) => (c.kind === 'line' ? Math.max(V.len(V.sub(c.a, mid)), V.len(V.sub(c.b, mid))) : V.len(V.sub(c.c, mid)) + (c.r ?? c.a ?? 0))));
    let frames;
    try { frames = SF.sweepFrames(pieces, { closed, mode, up, guide, twist, scale }); } catch (e) {
      if (!(e instanceof SF.SweepProblem)) throw e;
      const m = t('model.brep_design.sweep_along.' + e.why, e.at ? where(e.s, e.at) : {});
      if (e.at) failAt(m, ring(e.at, [0, 0, 1], reach));
      fail(m);
    }
    const stations = frames.runs.flatMap((r) => r.pieces);
    if (tn) {
      const s = taperFailsAt(groups, tn, frames.length);
      if (s !== null) fail(t('sweeptaper.err.fails', { len: V.fmt(s, 2), total: V.fmt(frames.length, 2) }));
    }
    const tools = [];
    if (!checkOnly) await inSmlib();
    for (let gi = 0; gi < groups.length; gi++) {
      const g = groups[gi], loops = [g.outer, ...g.holes].map((l) => ({ l, curves: curves3(l.segs, frame, l.circleCcw) }));
      // MW.1263: a widening taper is checked against its widest outline
      const widest = tn > 0 ? curves3(offsetLoop(g.outer, tn * frames.length), frame, g.outer.circleCcw) : loops[0].curves;
      const outline = widest.flatMap((c) => {
        if (c.kind === 'line') return [c.a, V.add(c.a, V.mul(V.sub(c.b, c.a), 0.5))];
        const full = c.kind === 'circle', n = full ? 32 : 12, a0 = full ? 0 : c.t0, a1 = full ? TAU : c.t1;
        return Array.from({ length: full ? n : n + 1 }, (_, i) => { const th = a0 + (a1 - a0) * i / n; return V.add(c.c, V.add(V.mul(c.x, c.r * Math.cos(th)), V.mul(c.y, c.r * Math.sin(th)))); });
      });
      const bad = SF.selfHit(frames, outline, checkOnly);
      if (checkOnly && !bad) continue;
      if (bad) {
        const st = stations.flatMap((b) => b.stations).find((x) => x.p === bad.at);
        failAt(t('model.brep_design.sweep_along.' + bad.why, where(bad.s, bad.at)), ring(bad.at, st?.t || [0, 0, 1], 1.3 * reach));
      }
      if (checkOnly) continue;
      const sectionCurves = (ls, st) => ls.flatMap((l) => (tn ? curves3(offsetLoop(l.l, tn * st.s), frame, l.l.circleCcw) : l.curves));
      const section = (b, st, ls) => sectionCurves(ls, st).map((c) => {
        const put = (X) => SF.place(frames, b, st, X);
        const c2 = b.start || b.end ? SF.asNurbs(c) : c;
        if (c2.kind === 'line') return { kind: 'line', a: put(c2.a), b: put(c2.b) };
        if (c2.kind === 'nurbs') return { ...c2, cps: c2.cps.map(put) };
        const o = put(c2.c), dir = (v) => V.norm(V.sub(put(V.add(c2.c, v)), o));
        return { ...c2, c: o, x: dir(c2.x), y: dir(c2.y), r: c2.r * st.k };
      });
      let approximate = false;
      // how a piece is made: a straight move or a turn about the arc's axis when the profile's frame does just that, else a skin
      const exactly = (b) => {
        const first = b.stations[0], last = b.stations[b.stations.length - 1];
        if (twist || tn || Math.abs(scale - 1) > 1e-12 || b.start || b.end) return null;
        const turned = (v, n, a) => V.add(V.add(V.mul(v, Math.cos(a)), V.mul(V.cross(n, v), Math.sin(a))), V.mul(n, V.dot(n, v) * (1 - Math.cos(a))));
        if (b.piece.kind === 'line') return V.len(V.sub(first.u, last.u)) < 1e-9 ? 'extrude' : null;
        if (b.piece.kind === 'arc' && mode !== 'fixed' && V.len(V.sub(turned(first.u, V.norm(b.piece.n), b.piece.sweep), last.u)) < 1e-7) return 'revolve';
        return null;
      };
      const made = (b, ls, name) => {
        const how = exactly(b), first = b.stations[0];
        if (how === 'extrude') return S.feature('extrude', null, { profile: section(b, first, ls), direction: first.t, distance: b.len, name }, { measure: false }).solid;
        if (how === 'revolve') return S.feature('revolve', null, { profile: section(b, first, ls), base: b.piece.c, axis: V.norm(b.piece.n), angle: b.piece.sweep, name }, { measure: false }).solid;
        const cubic = b.stations.length >= 4;
        const out = S.feature('loft', null, { sections: b.stations.map((st) => section(b, st, ls)), degree: cubic ? 3 : 1, name }, { measure: false });
        if (cubic || out.method !== 'exact') approximate = true;
        return out.solid;
      };
      // each piece is made with its own holes cut out, then the pieces are joined (two closed rings are not cut from each other)
      // (a straight or round piece takes the holes in its one profile)
      const piece = (b, k) => {
        if (loops.length > 1 && exactly(b)) return made(b, loops, `${f.id}.op${k}`);
        let one = made(b, [loops[0]], `${f.id}.op${k}`);
        try {
          for (let j = 1; j < loops.length; j++) {
            const core = made(b, [loops[j]], `${f.id}.h${j}p${k}`);
            try { const cut = S.boolean(one, core, 'subtract', SBOOL); dispose(K, { engine: 'smlib', h: one }); one = cut.solid; } finally { dispose(K, { engine: 'smlib', h: core }); }
          }
        } catch (e) { dispose(K, { engine: 'smlib', h: one }); throw e; }
        return one;
      };
      let solid = null;
      try {
        stations.forEach((b, k) => {
          const one = piece(b, k);
          if (!solid) { solid = one; return; }
          try { const u = S.boolean(solid, one, 'union', SBOOL); dispose(K, { engine: 'smlib', h: solid }); solid = u.solid; } finally { dispose(K, { engine: 'smlib', h: one }); }
        });
      } catch (e) {
        if (solid) dispose(K, { engine: 'smlib', h: solid });
        if (e instanceof FeatureError || e instanceof Refuse) throw e;
        console.warn('sweep along the path:', e?.message || e);
        const hit = SF.selfHit(frames, outline, true);   // the engine failed: say it when the sweep runs through itself
        if (hit) failAt(t('model.brep_design.sweep_along.' + hit.why, where(hit.s, hit.at)), ring(hit.at, [0, 0, 1], 1.3 * reach));
        throw new Refuse('sweep_failed');
      }
      if (approximate) notes.push({ feature: f.id, note: 'loft_spline' });
      tools.push(smlibTool(solid, f.op, (nm) => {
        const m = /^(.*?)\.(o|h(\d+))p(\d+)\.(start|end|side[:#](\d+))$/.exec(nm);
        if (!m) return nm;
        if (m[5] === 'start') return !closed && +m[4] === 0 ? `${f.id}.start` : `${f.id}.joint`;
        if (m[5] === 'end') return !closed && +m[4] === stations.length - 1 ? `${f.id}.end` : `${f.id}.joint`;
        const sg = m[3] ? loops[+m[3]]?.l.segs[+m[6]] : loops.flatMap((l) => l.l.segs)[+m[6]];
        return sg ? `${f.id}.side:${sg.id}` : nm;
      }));
    }
    if (checkOnly) return null;
    const r = {};
    ctx.tools.set(f.id, [{ op: f.op }]);
    await apply(f, r, tools);
    return { sweepPath: { length: frames.length, ...(closed ? { closed: true } : {}) }, ...(r.warning ? { warning: r.warning } : {}) };
  }
  /**
   * 0.14 MW.243: Pipe: a circle of the outside diameter (and the bore's circle when it has a wall) swept by the same planar-path
   * sweep along the sketch's path, whose corners pipe-path.js rounds first. Capped hollow ends: the whole tube is swept solid and
   * the bore, swept along the path shortened by the wall at both ends, is cut out of it.
   */
  async function pipeFeature(f) {
    const mm = (x) => V.fmt(x, 3), R = f.d / 2, wall = f.wall || 0, bore = R - wall;
    if (!(f.d > 0)) fail(t('model.pipe.diameter'));
    if (wall > 0 && !(bore > 1e-9 * f.d)) fail(t('model.pipe.wall_thick', { wall: mm(wall), max: mm(R) }));
    if (!f.path.length) fail(t('model.pipe.pick_path'));
    if (!OPS[f.op]) throw new Refuse('new_body');
    // 0.15 MW.616: an open path of lines and arcs in ONE plane is the planar sweep below; every other path (model edges, sketches in
    // several planes, circles, splines, closed loops) is built piece by piece in pipe3Feature
    let path = null;
    if (f.path.some((it) => sketch3dOf(it))) return pipe3Feature(f);   // a 3D sketch is always built piece by piece
    try { path = pathOf(f.path, f.name); } catch (e) { if (!(e instanceof Refuse) || !['sweep_path_edge', 'sweep_path', 'sweep_path_closed', 'sweep_path_plane'].includes(e.why)) throw e; }
    if (!path) return pipe3Feature(f);
    const line = pipeLine(path.segs, path.n, { d: f.d, bend: f.bend || 0 });
    if (line.error) fail(t('model.pipe.' + line.error, Object.fromEntries(Object.entries(line.vars).map(([k, v]) => [k, k === 'n' || k === 'm' ? v : mm(v)]))));
    const segs = line.segs;
    {   // 0.15 MW.616: a path that crosses itself, or comes closer than the diameter, is refused with its places
      const toArc = (sg) => (sg.kind === 'line' ? sg : { kind: 'arc', a: sg.a, b: sg.b, c: sg.c, r: sg.r, n: sg.ccw ? path.n : V.mul(path.n, -1), sweep: arcAngle(sg, path.n) });
      const tight = path.n ? crossCheck(segs.map(toArc), f.d, false) : null;
      if (tight) fail(t('model.pipe.crosses', { a: mm(tight.at[0]), b: mm(tight.at[1]) }));
    }
    // the plane's normal is square to every piece; one straight line has no plane of its own
    const t0 = startTangent(segs[0], path.n);
    const B = path.n || V.norm(V.cross(t0, Math.abs(t0[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]));
    const inner = wall > 0 && f.capped ? trimEnds(segs, B, wall) : null;
    if (wall > 0 && f.capped && !inner) fail(t('model.pipe.caps_short', { len: mm(line.length), wall: mm(wall) }));
    await inSmlib();
    const swept = (along, radii, name) => {
      const at = along[0].a, u = startTangent(along[0], B), y = V.cross(u, B);
      const prof = radii.map((r, i) => ({ kind: 'circle', c: at, x: B, y: i ? V.mul(y, -1) : y, r }));
      return S.feature('sweep', null, { profile: prof, path: offsetPath(along, B, 0, Math.max(1, line.length)), name }, { measure: false }).solid;
    };
    let solid = null;
    try {
      if (inner) {
        solid = swept(segs, [R], f.id);
        const core = swept(inner, [bore], f.id + '.core');
        try { const cut = S.boolean(solid, core, 'subtract', SBOOL); dispose(K, { engine: 'smlib', h: solid }); solid = cut.solid; } finally { dispose(K, { engine: 'smlib', h: core }); }
      } else solid = swept(segs, wall > 0 ? [R, bore] : [R], f.id);
    } catch (e) {
      if (solid) dispose(K, { engine: 'smlib', h: solid });
      throw new Refuse('sweep_failed');
    }
    // face names: the tube's outside and bore, and its two ends (the discs and wall inside capped ends count as bore)
    const back = pullBack(segs, B, segs[0].a), P0 = segs[0].a;
    const tool = smlibTool(solid, f.op, (nm, row) => {
      if (nm === `${f.id}.start` || nm === `${f.id}.end`) return nm;
      if (nm.startsWith(f.id + '.core')) return `${f.id}.side:bore`;   // i18n-ignore: face names (identifiers)
      const outer = !(wall > 0) || back(row.at).some((q) => Math.abs(V.len(V.sub(q, P0)) - R) <= 1e-6 * Math.max(1, line.length));
      return outer ? `${f.id}.side:outer` : `${f.id}.side:bore`;   // i18n-ignore: face names (identifiers)
    });
    const r = {};
    ctx.tools.set(f.id, [{ op: f.op }]);
    await apply(f, r, [tool]);
    return { pipe: { length: line.length, bends: line.bends }, ...(r.warning ? { warning: r.warning } : {}) };
  }
  /**
   * 0.15 MW.616: Pipe along a path in space. The path (model edges and the lines, arcs, circles and splines of any sketches, joined
   * end to end, open or closed) is rounded by pipe-path3.js; every piece of the center line is then swept by the engine (a straight
   * piece, a turn about an axis, a spline) and the pieces are joined, so the volume is the circle's area times the center line.
   */
  /** 0.16 MW.1469: a path item that names a 3D sketch → its solved geometry, else null. */
  function sketch3dOf(it) {
    const g = typeof it.sketch === 'string' ? ctx.part.features.find((x) => x.id === it.sketch) : null;
    return g?.type === 'sketch3d' ? ctx.results.get(g.id)?.sketch3d || g.sketch3d : null;
  }
  function pathOf3(items, fname) {
    const raw = [], PI = Math.PI;
    const rotv = (v, n, ang) => V.add(V.add(V.mul(v, Math.cos(ang)), V.mul(V.cross(n, v), Math.sin(ang))), V.mul(n, V.dot(n, v) * (1 - Math.cos(ang))));
    const sweepOf = (c, n, a, b) => { const va = V.sub(a, c), vb = V.sub(b, c); return wrap(Math.atan2(V.dot(V.cross(va, vb), n), V.dot(va, vb))) || TAU; };
    const arcP = (c, n, a, b) => ({ kind: 'arc', a, b, c, r: V.len(V.sub(a, c)), n: V.norm(n), sweep: sweepOf(c, V.norm(n), a, b) });
    const halves = (c, n, a) => { const m = V.add(c, V.sub(c, a)); return [arcP(c, n, a, m), arcP(c, n, m, a)]; };
    const asCurve = (bs, frame) => { const [lo, hi] = SPL.domain(bs), W = (q) => V.toWorld(frame, q[0], q[1]); return { kind: 'curve', bs, frame, a: W(SPL.pointAt(bs, lo)), b: W(SPL.pointAt(bs, hi)) }; };
    for (const it of items) {
      if (typeof it.curve === 'string') {   // 0.16 MW.943: a Surfaces curve (a 3D spline) as part of a Sweep's path
        const found = findCurve(ctx.part, it);
        if (!found) fail(t('model.path_joined.gone', { name: it.name || it.curve }));
        let c;
        try { c = CRV.cleanCurve(found.curve); } catch { fail(t('model.path_joined.bad', { name: it.name || it.curve })); }
        const ends = CRV.endsOf(c), a = [...ends.start], b = [...ends.end];
        if (V.len(V.sub(a, b)) <= 1e-6 * Math.max(1, V.len(a))) {   // a closed curve goes in as two halves
          const [lo, hi] = CRV.domain(c), m = CRV.derivs(c, (lo + hi) / 2, 1)[0], mp = [m[0], m[1], m[2]];
          raw.push({ kind: 'curve3', curve: c, half: 0, a, b: mp }, { kind: 'curve3', curve: c, half: 1, a: mp, b: a });
        } else raw.push({ kind: 'curve3', curve: c, a, b });
        continue;
      }
      if (it.edge) {
        if (!liveBodies().length) fail(t('model.brep_design.edge_gone_no_body'));
        let e = null;
        for (const bd of liveBodies()) { e = resolveEdge(rows(bd), it.edge); if (e) break; }
        if (!e) fail(t('model.brep_design.edge_gone', { a: it.edge.faces[0], b: it.edge.faces[1] }));
        const r = e.row;
        if (r.type === 'line') raw.push({ kind: 'line', a: r.a, b: r.b });
        else if (r.type === 'circle' && r.circ) {
          const c = r.circ.c, n = V.norm(r.circ.n);
          if (V.len(V.sub(r.a, r.b)) <= 1e-9 * Math.max(1, r.circ.r)) raw.push(...halves(c, n, r.a));
          else raw.push(arcP(c, V.dot(V.cross(V.sub(r.a, c), V.sub(e.at, c)), n) > 0 ? n : V.mul(n, -1), r.a, r.b));
        } else fail(t('model.pipe.edge_kind', { type: String(r.type) }));
        continue;
      }
      const space = sketch3dOf(it);
      if (space) {
        const segs = pathSegments(space, it.entities || null);
        if (!segs.length) fail(t('model.brep_design.path_none', { name: fname }));
        for (const s of segs) {
          if (!s.curve) raw.push({ kind: 'line', a: s.a, b: s.b });
          else if (s.arc) raw.push(...(s.closed ? halves(s.arc.c, s.arc.n, s.a) : [arcP(s.arc.c, s.arc.n, s.a, s.b)]));   // MW.1509: a true arc
          else if (s.closed) {   // MW.1492: a closed spline goes in as two halves, like a closed Surfaces curve
            const [lo, hi] = CRV.domain(s.curve), m = CRV.point(s.curve, (lo + hi) / 2);
            raw.push({ kind: 'curve3', curve: s.curve, half: 0, a: s.a, b: m }, { kind: 'curve3', curve: s.curve, half: 1, a: m, b: s.b });
          } else raw.push({ kind: 'curve3', curve: s.curve, a: s.a, b: s.b });
        }
        continue;
      }
      const { sk, frame } = sketchOf(ctx, it.sketch), want = it.entities ? new Set(it.entities) : null, Wp = (q) => V.toWorld(frame, q[0], q[1]);
      let n = 0;
      for (const e of sk.entities) {
        if (want ? !want.has(e.id) : e.construction || e.type === 'point') continue;
        if (e.type === 'line') raw.push({ kind: 'line', a: Wp(pointXY(sk, e.p1)), b: Wp(pointXY(sk, e.p2)) });
        else if (e.type === 'arc') raw.push(arcP(Wp(pointXY(sk, e.c)), frame.n, Wp(pointXY(sk, e.s)), Wp(pointXY(sk, e.e))));
        else if (e.type === 'circle') { const c = pointXY(sk, e.c); raw.push(...halves(Wp(c), frame.n, Wp([c[0] + e.r, c[1]]))); }
        else if (['spline', 'ellipse', 'conic'].includes(e.type)) {
          const bs = curveBS(sk, e), [lo, hi] = SPL.domain(bs), closed = (e.type === 'spline' && !!e.closed) || (e.type === 'ellipse' && !e.s) || !!bs.periodic;
          if (closed) { const mid = (lo + hi) / 2; raw.push(asCurve(SPL.segment(bs, lo, mid), frame), asCurve(SPL.segment(bs, mid, hi), frame)); }
          else raw.push(asCurve(SPL.segment(bs, lo, hi), frame));
        } else continue;
        n++;
      }
      if (!n) fail(t('model.brep_design.path_none', { name: fname }));
    }
    const sc = Math.max(1, ...raw.flatMap((s) => [V.len(s.a), V.len(s.b)])), tolp = 1e-6 * sc, same = (p, q) => V.len(V.sub(p, q)) <= tolp;
    const degree = (p) => raw.reduce((k, s) => k + (same(s.a, p) ? 1 : 0) + (same(s.b, p) ? 1 : 0), 0);
    for (const s of raw) for (const p of [s.a, s.b]) if (degree(p) > 2) fail(t('model.brep_design.path_branch', { at: p.map((v) => +v.toFixed(3)).join(', ') }));
    const free = [];
    raw.forEach((s, i) => { if (degree(s.a) === 1) free.push([i, false]); if (degree(s.b) === 1) free.push([i, true]); });
    const closed = !free.length;
    const [first, rev] = closed ? [0, false] : free[0];
    const flip = (s) => (s.kind === 'line' ? { kind: 'line', a: s.b, b: s.a } : s.kind === 'arc' ? { ...s, a: s.b, b: s.a, n: V.mul(s.n, -1) } : s.kind === 'curve3' ? { ...s, a: s.b, b: s.a, rev: !s.rev } : { ...s, a: s.b, b: s.a, bs: SPL.reverse(s.bs) });
    const order = [rev ? flip(raw[first]) : raw[first]], used = new Set([first]);
    while (order.length < raw.length) {
      const tip = order[order.length - 1].b, k = raw.findIndex((s, i) => !used.has(i) && (same(s.a, tip) || same(s.b, tip)));
      if (k < 0) fail(t('model.brep_design.path_gap', { n: raw.length - order.length }));
      used.add(k); order.push(same(raw[k].a, tip) ? raw[k] : flip(raw[k]));
    }
    if (closed && !same(order[order.length - 1].b, order[0].a)) fail(t('model.brep_design.path_gap', { n: 1 }));
    return { pieces: order, closed, sc };
  }
  async function pipe3Feature(f) {
    const mm = (x) => V.fmt(x, 3), R = f.d / 2, wall = f.wall || 0, bore = R - wall;
    const { pieces, closed, sc } = pathOf3(f.path, f.name);
    // MW.1492: the Pipe's center line takes a spline in space forwards and whole, so halves are cut out and turned ones reversed
    const forward = pieces.map((s) => {
      if (s.kind !== 'curve3') return s;
      let c = s.curve;
      if (s.half !== undefined) { const [lo, hi] = CRV.domain(c), m = (lo + hi) / 2; c = s.half ? CRV.segment(c, m, hi) : CRV.segment(c, lo, m); }
      return { kind: 'curve3', a: s.a, b: s.b, curve: s.rev ? CRV.reverse(c) : c };
    });
    const line = pipeLine3(forward, { d: f.d, bend: f.bend || 0, closed });
    if (line.error) fail(t('model.pipe.' + line.error, Object.fromEntries(Object.entries(line.vars).map(([k, v]) => [k, k === 'n' || k === 'm' ? v : mm(v)]))));
    const segs = line.segs;
    const tight = crossCheck(segs, f.d, closed);
    if (tight) fail(t('model.pipe.crosses', { a: mm(tight.at[0]), b: mm(tight.at[1]) }));
    const inner = wall > 0 && f.capped && !closed ? trimEnds3(segs, wall) : null;
    if (wall > 0 && f.capped && !closed && !inner) fail(t('model.pipe.caps_short', { len: mm(line.length), wall: mm(wall) }));
    await inSmlib();
    const curveOf = (s) => {
      if (s.kind === 'line') return { kind: 'line', a: s.a, b: s.b };
      if (s.kind === 'curve3') return { kind: 'nurbs', degree: s.curve.deg, knots: s.curve.knots, cps: s.curve.cvs.map((q) => [q[0], q[1], q[2]]), ...(s.curve.w ? { w: s.curve.w } : {}) };
      if (s.kind === 'arc') { const x = V.norm(V.sub(s.a, s.c)); return { kind: 'arc', c: s.c, x, y: V.cross(s.n, x), r: s.r, t0: 0, t1: s.sweep }; }
      return { kind: 'nurbs', degree: s.bs.deg, knots: s.bs.knots, cps: s.bs.poles.map((q) => V.toWorld(s.frame, q[0], q[1])), ...(s.bs.w ? { w: s.bs.w } : {}) };
    };
    const tube = (s, radii, name) => {
      const u = tangent3(s, false), h = Math.abs(u[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
      // a spline is carried best by the kernel when the circle starts square to the spline's own plane (any start gives the same circle)
      const x = s.kind === 'curve' ? V.norm(V.cross(u, V.cross(s.frame.n ?? V.cross(s.frame.x, s.frame.y), u))) : V.norm(V.cross(u, h)), y = V.cross(u, x);
      const prof = radii.map((r, i) => ({ kind: 'circle', c: s.a, x, y: i ? V.mul(y, -1) : y, r }));
      return S.feature('sweep', null, { profile: prof, path: [curveOf(s)], name }, { measure: false }).solid;
    };
    const joined = (list, radii, tag) => {   // the pieces' tubes, joined one by one
      let acc = null;
      for (let k = 0; k < list.length; k++) {
        const one = tube(list[k], radii, `${f.id}.${tag}${k}`);
        if (!acc) { acc = one; continue; }
        try { const u = S.boolean(acc, one, 'union', SBOOL); dispose(K, { engine: 'smlib', h: acc }); acc = u.solid; } finally { dispose(K, { engine: 'smlib', h: one }); }
      }
      return acc;
    };
    let solid = null;
    try {
      if (inner) {
        solid = joined(segs, [R], 'p');
        const core = joined(inner, [bore], 'core');
        try { const cut = S.boolean(solid, core, 'subtract', SBOOL); dispose(K, { engine: 'smlib', h: solid }); solid = cut.solid; } finally { dispose(K, { engine: 'smlib', h: core }); }
      } else solid = joined(segs, wall > 0 ? [R, bore] : [R], 'p');
    } catch (e) {
      if (solid) dispose(K, { engine: 'smlib', h: solid });
      throw new Refuse('sweep_failed');
    }
    const last = segs.length - 1;
    const tool = smlibTool(solid, f.op, (nm) => {
      const m = /^(.*?)\.(p|core)(\d+)\.(start|end|side#(\d+))$/.exec(nm);
      if (!m) return nm;
      if (m[4] === 'start') return m[2] === 'p' && +m[3] === 0 ? `${f.id}.start` : `${f.id}.joint`;
      if (m[4] === 'end') return m[2] === 'p' && +m[3] === last ? `${f.id}.end` : `${f.id}.joint`;
      return m[2] === 'core' || m[5] === '1' ? `${f.id}.side:bore` : `${f.id}.side:outer`;   // i18n-ignore: face names (identifiers)
    });
    const r = {};
    ctx.tools.set(f.id, [{ op: f.op }]);
    await apply(f, r, [tool]);
    return { pipe: { length: line.length, bends: line.bends, ...(closed ? { closed: true } : {}) }, ...(r.warning ? { warning: r.warning } : {}) };
  }
  /**
   * 0.14 MW.226: a sweep that turns or changes size (one outline with its holes). The planar sweep of the engine takes neither, so
   * the profile is copied along the path — turned about the path's tangent by twist · s / L, sized about the path by
   * 1 + (scale − 1) · s / L (s = the length run) — and the copies, never more than 10° of turn or of bend apart, are skinned with a
   * cubic spline. The sides are splines fitted through the copies: the part is reported approximate. The path's pieces have to
   * run into each other without a sharp corner (a skin cannot miter one).
   */
  function turnedSweep(f, g, frame, segs, planeN, sc) {
    const P0 = segs[0].a, t0 = startTangent(segs[0], planeN), B = planeN || V.norm(V.cross(t0, Math.abs(t0[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]));
    const twist = (f.twist || 0) * Math.PI / 180, scale = f.scale ?? 1;
    const rot = (v, axis, ang) => { const c = Math.cos(ang), k = Math.sin(ang); return V.add(V.add(V.mul(v, c), V.mul(V.cross(axis, v), k)), V.mul(axis, V.dot(axis, v) * (1 - c))); };
    const pieces = segs.map((sg) => {
      if (sg.kind === 'line') return { sg, len: V.len(V.sub(sg.b, sg.a)), bend: 0 };
      const va = V.sub(sg.a, sg.c), vb = V.sub(sg.b, sg.c), ax = sg.ccw ? 1 : -1, ang = wrap(ax * Math.atan2(V.dot(V.cross(va, vb), B), V.dot(va, vb))) || TAU;
      return { sg, len: V.len(va) * ang, bend: ax * ang };
    });
    for (let i = 1; i < segs.length; i++) if (V.dot(endTangent(segs[i - 1], B), startTangent(segs[i], B)) < 1 - 1e-9) throw new Refuse('sweep_twist_corner');
    const loops = [g.outer, ...g.holes].map((l) => ({ l, curves: curves3(l.segs, frame, l.circleCcw) }));
    // how far the profile reaches from the path: it must stay inside every bend it is carried round
    const reach = Math.max(...loops[0].curves.map((c) => (c.kind === 'line' ? Math.max(V.len(V.sub(c.a, P0)), V.len(V.sub(c.b, P0))) : V.len(V.sub(c.c, P0)) + c.r))) * Math.max(1, scale);
    if (pieces.some((p) => p.bend && !(reach < p.sg.r - 1e-9 * sc))) throw new Refuse('sweep_offset');
    const L = pieces.reduce((a, p) => a + p.len, 0), STEP = 10 * Math.PI / 180;
    const stations = [{ at: P0, bend: 0, s: 0 }];
    let s0 = 0, bend0 = 0;
    for (const p of pieces) {
      const n = Math.max(pieces.length > 1 ? 4 : 6, Math.ceil(Math.max(Math.abs(twist) * p.len / L, Math.abs(p.bend)) / STEP - 1e-9));
      for (let i = 1; i <= n; i++) {
        const u = i / n;
        const at = p.sg.kind === 'line' ? V.add(p.sg.a, V.mul(V.sub(p.sg.b, p.sg.a), u)) : V.add(p.sg.c, rot(V.sub(p.sg.a, p.sg.c), B, p.bend * u));
        stations.push({ at, bend: bend0 + p.bend * u, s: s0 + p.len * u });
      }
      s0 += p.len; bend0 += p.bend;
    }
    const place = (st) => {
      const u = st.s / L, k = 1 + (scale - 1) * u, dir = (v) => rot(rot(v, t0, twist * u), B, st.bend);
      const pt = (x) => V.add(st.at, V.mul(dir(V.sub(x, P0)), k));
      return (c) => (c.kind === 'line' ? { kind: 'line', a: pt(c.a), b: pt(c.b) } : { ...c, c: pt(c.c), x: dir(c.x), y: dir(c.y), r: c.r * k });
    };
    const moves = stations.map(place);
    let solid = null, method = 'exact';
    try {
      loops.forEach(({ curves }, j) => {
        const made = S.feature('loft', null, { sections: moves.map((m) => curves.map(m)), degree: 3, name: j ? `${f.id}.h${j}` : f.id }, { measure: false });
        if (made.method !== 'exact') method = 'approximate';
        if (!j) { solid = made.solid; return; }
        const cut = S.boolean(solid, made.solid, 'subtract', SBOOL);
        dispose(K, { engine: 'smlib', h: made.solid }); dispose(K, { engine: 'smlib', h: solid });
        solid = cut.solid;
      });
    } catch (e) {
      if (solid) dispose(K, { engine: 'smlib', h: solid });
      throw new Refuse('sweep_twist_failed');
    }
    if (method !== 'exact') notes.push({ feature: f.id, note: 'loft_spline' });
    return smlibTool(solid, f.op, (nm) => {
      const m = /^(.*?)(?:\.h(\d+))?\.(start|end|side:(\d+))$/.exec(nm);
      if (!m) return nm;
      if (m[3] === 'start' || m[3] === 'end') return `${f.id}.${m[3]}`;
      const sg = loops[+(m[2] || 0)]?.l.segs[+m[4]];
      return sg ? `${f.id}.side:${sg.id}` : nm;
    });
  }
  /** The path items as one chain of 3-D lines and arcs: { segs, start, end, n (the plane's unit normal, null for one straight line) }. */
  function pathOf(items, fname) {
    const raw = [];
    for (const it of items) {
      if (it.edge) throw new Refuse('sweep_path_edge');
      const { sk, frame } = sketchOf(ctx, it.sketch), want = it.entities ? new Set(it.entities) : null, W = (p) => V.toWorld(frame, p[0], p[1]);
      let n = 0;
      for (const e of sk.entities) {
        if (want ? !want.has(e.id) : e.construction || e.type === 'point') continue;
        if (e.type === 'line') raw.push({ kind: 'line', a: W(pointXY(sk, e.p1)), b: W(pointXY(sk, e.p2)) });
        else if (e.type === 'arc') { const c = pointXY(sk, e.c), s = pointXY(sk, e.s), en = pointXY(sk, e.e); raw.push({ kind: 'arc', a: W(s), b: W(en), c: W(c), r: Math.hypot(s[0] - c[0], s[1] - c[1]), nrm: frame.n }); }   // counter-clockwise about the sketch's normal from s to e
        else if (want || ['spline', 'circle', 'ellipse', 'conic'].includes(e.type)) throw new Refuse('sweep_path', { type: e.type });   // ORS4.20
        else continue;
        n++;
      }
      if (!n) fail(t('model.brep_design.path_none', { name: fname }));
    }
    const sc = Math.max(1, ...raw.flatMap((s) => [V.len(s.a), V.len(s.b)])), tolp = 1e-6 * sc, same = (p, q) => V.len(V.sub(p, q)) <= tolp;
    const degree = (p) => raw.reduce((k, s) => k + (same(s.a, p) ? 1 : 0) + (same(s.b, p) ? 1 : 0), 0);
    for (const s of raw) for (const p of [s.a, s.b]) if (degree(p) > 2) fail(t('model.brep_design.path_branch', { at: p.map((v) => +v.toFixed(3)).join(', ') }));
    let first = 0, rev = false;
    const free = [];
    raw.forEach((s, i) => { if (degree(s.a) === 1) free.push([i, false]); if (degree(s.b) === 1) free.push([i, true]); });
    if (!free.length) throw new Refuse('sweep_path_closed');
    [first, rev] = free[0];
    const flip = (s) => ({ ...s, a: s.b, b: s.a, ...(s.kind === 'arc' ? { nrm: V.mul(s.nrm, -1) } : {}) });
    const order = [rev ? flip(raw[first]) : raw[first]], used = new Set([first]);
    while (order.length < raw.length) {
      const tip = order[order.length - 1].b, k = raw.findIndex((s, i) => !used.has(i) && (same(s.a, tip) || same(s.b, tip)));
      if (k < 0) fail(t('model.brep_design.path_gap', { n: raw.length - order.length }));
      used.add(k); order.push(same(raw[k].a, tip) ? raw[k] : flip(raw[k]));
    }
    // one plane: an arc's own, or the plane two lines that turn span; every piece must lie in it
    let n = null;
    for (const s of order) if (s.kind === 'arc' && !n) n = V.norm(s.nrm);
    if (!n) for (let i = 0; i + 1 < order.length && !n; i++) { const c = V.cross(V.sub(order[i].b, order[i].a), V.sub(order[i + 1].b, order[i + 1].a)); if (V.len(c) > 1e-9 * sc * sc) n = V.norm(c); }
    if (n) for (const s of order) for (const p of [s.a, s.b, s.c].filter(Boolean)) if (Math.abs(V.dot(V.sub(p, order[0].a), n)) > 1e-7 * sc) throw new Refuse('sweep_path_plane');
    return { segs: order.map((s) => (s.kind === 'line' ? { kind: 'line', a: s.a, b: s.b } : { kind: 'arc', a: s.a, b: s.b, c: s.c, r: s.r, ccw: !n || V.dot(s.nrm, n) > 0 })), start: order[0].a, end: order[order.length - 1].b, n };
  }
  const startTangent = (s, B) => (s.kind === 'line' ? V.norm(V.sub(s.b, s.a)) : V.norm(V.mul(V.cross(B, V.sub(s.a, s.c)), s.ccw ? 1 : -1)));
  const endTangent = (s, B) => (s.kind === 'line' ? V.norm(V.sub(s.b, s.a)) : V.norm(V.mul(V.cross(B, V.sub(s.b, s.c)), s.ccw ? 1 : -1)));
  /** The path's parallel curve at distance d to its left (in its plane, B up) as the curves the engine takes. */
  function offsetPath(segs, B, d, sc) {
    const leftAt = (s, end) => V.cross(B, end ? endTangent(s, B) : startTangent(s, B));
    const pts = [];
    for (let i = 0; i <= segs.length; i++) {
      if (i === 0) { pts.push(V.add(segs[0].a, V.mul(leftAt(segs[0], false), d))); continue; }
      if (i === segs.length) { pts.push(V.add(segs[i - 1].b, V.mul(leftAt(segs[i - 1], true), d))); continue; }
      const n1 = leftAt(segs[i - 1], true), n2 = leftAt(segs[i], false), c = V.dot(n1, n2);
      if (Math.abs(c - 1) <= 1e-9 || d === 0) pts.push(V.add(segs[i].a, V.mul(n2, d)));
      else if (segs[i - 1].kind === 'line' && segs[i].kind === 'line' && 1 + c > 1e-9) pts.push(V.add(segs[i].a, V.mul(V.add(n1, n2), d / (1 + c))));
      else throw new Refuse('sweep_corner');
    }
    return segs.map((s, i) => {
      const a = pts[i], b = pts[i + 1];
      if (s.kind === 'line') { if (!(V.dot(V.sub(b, a), V.sub(s.b, s.a)) > 1e-12 * sc * sc)) throw new Refuse('sweep_offset'); return { kind: 'line', a, b }; }
      // the left normal points to the centre of a counter-clockwise arc: its radius shrinks by d there, grows on a clockwise one
      const r = s.r - (s.ccw ? d : -d);
      if (!(r > 1e-9 * sc)) throw new Refuse('sweep_offset');
      const x = V.norm(V.sub(a, s.c)), ax = s.ccw ? B : V.mul(B, -1), sweep = wrap(Math.atan2(V.dot(V.cross(V.sub(s.a, s.c), V.sub(s.b, s.c)), ax), V.dot(V.sub(s.a, s.c), V.sub(s.b, s.c)))) || TAU;
      return { kind: 'arc', c: s.c, x, y: V.cross(ax, x), r, t0: 0, t1: sweep };
    });
  }
  /** → back(X): where a point of the swept solid started in the profile's plane, once per piece of the path it may lie beside. */
  function pullBack(segs, B, P0) {
    const rot = (v, ang) => V.add(V.add(V.mul(v, Math.cos(ang)), V.mul(V.cross(B, v), Math.sin(ang))), V.mul(B, V.dot(B, v) * (1 - Math.cos(ang))));
    const poses = [];
    let turn = 0, prev = null;
    for (const s of segs) {
      const ts = startTangent(s, B);
      if (prev) turn += Math.atan2(V.dot(V.cross(prev, ts), B), V.dot(prev, ts));   // a mitred corner turns the profile at once
      poses.push({ s, turn });
      if (s.kind === 'arc') { const va = V.sub(s.a, s.c), vb = V.sub(s.b, s.c), ax = s.ccw ? 1 : -1, sw = wrap(ax * Math.atan2(V.dot(V.cross(va, vb), B), V.dot(va, vb))) || TAU; turn += ax * sw; }
      prev = endTangent(s, B);
    }
    return (X) => poses.map(({ s, turn: q }) => {
      let Y;
      if (s.kind === 'line') { const tt = V.norm(V.sub(s.b, s.a)); Y = V.sub(X, V.mul(tt, V.dot(V.sub(X, s.a), tt))); }
      else { const er = V.norm(V.sub(s.a, s.c)), w = V.sub(X, s.c), ang = Math.atan2(V.dot(w, V.cross(B, er)), V.dot(w, er)); Y = V.add(s.c, rot(w, -ang)); }
      return V.add(P0, rot(V.sub(Y, s.a), -q));
    });
  }

  /**
   * Loft: through sketch sections (one closed loop each, or one outline with openings: MW.1771), on the smlib engine's skin. Ruled = straight between neighbours;
   * smooth = a spline through the sections (two sections are the same either way). Each loop is turned the same way round and
   * started at the corner nearest the first loop's start. Not built: a point or a face as a section. With guide curves or an end
   * condition (square, tangent) the faces are our own (loft-guided.js) and only the finished solid is handed to the engine.
   */
  async function loftFeature(f) {
    if (f.sections.length < 2) fail(t('model.brep_design.loft_two_sections'));
    if (!OPS[f.op]) throw new Refuse('new_body');
    const ring = f.closed === true;   // MW.1662: the last section joins the first; a ring has no ends, so their conditions rest
    const railed = !!(f.rails && f.rails.length);
    // MW.1775: sections the loft crosses square need our own faces
    const through = f.sections.some((s) => s.through), shaped = railed || (!ring && (through || !!(f.startCond || f.endCond)));
    if (through && f.ruled) fail(t('model.loft.through_ruled'));
    if (ring) {
      if (f.sections.length < 3) fail(loftWords('model.loft.closed_three'));
      if (f.sections.some((s) => s.point)) fail(loftWords('model.loft.closed_point'));
      if (f.centerline?.length) fail(loftWords('model.loft.closed_center'));
    }
    if (f.centerline?.length && (f.startCond?.kind === 'curvature' || f.endCond?.kind === 'curvature')) fail(loftWords('model.loft.curve_center'));
    // a point closes the loft to a tip: only the first or the last section, and it sets its own end
    let tip = null, order = f.sections.map((s, i) => [s, i]);
    const at = order.filter(([s]) => s.point).map(([, i]) => i);
    if (at.length) {
      if (at.some((i) => i !== 0 && i !== f.sections.length - 1)) fail(t('model.brep_design.loft_point_end'));
      if (at.length > 1) fail(t('model.loft.point_both'));
      const first = at[0] === 0;
      if (first ? f.startCond : f.endCond) fail(t('model.loft.point_end_cond'));
      tip = { first, cond: (first ? f.endCond : f.startCond) || null };
      order = order.filter(([s]) => !s.point);
      if (first) order.reverse();   // built towards the point
    }
    if (shaped && f.ruled) fail(t('model.loft.ruled_shaped'));
    const centred = !!(f.centerline && f.centerline.length);   // MW.1519
    if (centred && tip) fail(t('model.loft.center_point'));
    if (centred && f.ruled) fail(t('model.loft.center_ruled'));
    if (railed && f.rails.some((x) => !x.sketch)) fail(t('model.loft.rail_sketch_only'));
    let beside = null;   // MW.1716: the normal of the section before, so that a 3D loop's plane faces the same way
    const secs = order.map(([s, i]) => {
      if (s.face) throw new Refuse('loft_face');
      const { f: sf, sk, frame, space } = sectionSource(f, s, beside), pc = profileCurves(sk);
      beside = frame.n;
      const crossed = sectionMark(sk, frame, sf, i + 1);   // MW.920: before the loop checks, a figure eight is named for what it is
      if (crossed) failAt(t('model.loft.section_crosses', crossed.vars), crossed.at);
      if (pc.error) fail(t('model.brep_design.loft_section_error', { name: sf.name, why: pc.error }));
      const nest = nestLoops(pc.loops.map((l) => l.poly));   // MW.1771: the loop that holds the others is the outside
      if (nest.code === 'apart') fail(t('model.brep_design.loft_loops', { name: sf.name, n: pc.loops.length }));
      if (nest.code) fail(t('model.loft.open_' + nest.code, { name: sf.name }));   // i18n-keys: model.loft.open_island model.loft.open_cross
      const of = (l) => {
        const c2 = l.poly.reduce((a, p) => [a[0] + p[0] / l.poly.length, a[1] + p[1] / l.poly.length], [0, 0]);
        let ar = 0;
        for (let i = 0; i < l.poly.length; i++) { const p = l.poly[i], q = l.poly[(i + 1) % l.poly.length]; ar += p[0] * q[1] - q[0] * p[1]; }
        // MW.1716: a closed spline has no corner of its own: its seam stands for one
        const segs = space ? l.segs.map((g) => (g.type === 'spline' && g.closed ? closedSpline(g, g.bs.P) : g)) : l.segs;
        return { sf, sk, frame, segs, space, ccw: ar > 0, centre: V.toWorld(frame, c2[0], c2[1]), drawn: segs, idx: i };   // MW.1770: matching points count on the loop as drawn
      };
      const out = of(pc.loops[nest.outer]);
      out.through = s.through ? { n: frame.n, strength: s.throughStrength ?? 1 } : null;   // MW.1775
      out.holes = nest.holes.map((h) => ({ ...of(pc.loops[h]), through: out.through, at: loopCentre(pc.loops[h].poly) }));
      out.at = loopCentre(pc.loops[nest.outer].poly);
      return out;
    });
    // MW.1771: every section has the same number of openings; each opening is lofted through its own loop of every section
    const holed = secs.find((s) => s.holes.length);
    let pairing = [];
    if (holed) {
      const other = secs.find((s) => s.holes.length !== holed.holes.length);
      if (other) fail(t('model.loft.open_count', { name: other.sf.name, n: other.holes.length, first: holed.sf.name, m: holed.holes.length }));
      if (tip) fail(t('model.loft.open_point'));
      pairing = pairingFor(f.holes, secs.map((s) => ({ centre: s.at, holes: s.holes.map((h) => h.at) })));
    }
    const openings = pairing.map((o) => secs.map((s, i) => s.holes[o[i]]));
    if (tip) {
      const near = secs[secs.length - 1];
      if (near.space && near.segs.some((g) => g.type === 'spline')) fail(loft3Words('model.loft3.tip_spline'));
      tip.p = [...ctx.pointOf(f.sections[tip.first ? 0 : f.sections.length - 1].point)];
      const high = (p) => V.dot(V.sub(p, near.frame.o), near.frame.n), h = high(tip.p), eps = 1e-6 * Math.max(1, V.len(V.sub(tip.p, near.centre)));
      // the view's mark (loft-mark.js): a ring about the point, in the outline's plane
      const mark = { p: tip.p, x: near.frame.x, y: V.cross(near.frame.n, near.frame.x), r: Math.max(0.5, 0.06 * V.len(V.sub(tip.p, near.centre))), sketch: near.sf.id };
      if (Math.abs(h) <= eps) failAt(t('model.loft.point_flat', { name: near.sf.name }), mark);
      // the point on the same side as the section before it: the tip would fold back through the loft
      const h2 = secs.length > 1 ? high(secs[secs.length - 2].centre) : 0;
      if (Math.abs(h2) > eps && h2 * h > 0) failAt(t('model.loft.point_back', { name: near.sf.name }), mark);
    }
    // every loop runs counter-clockwise about the way from the first section to the last (or to the point)
    let D = V.sub(tip ? tip.p : secs[secs.length - 1].centre, secs[0].centre);
    if (V.len(D) < 1e-9) D = secs[0].frame.n;
    for (const [i, s] of [secs, ...openings].flatMap((list) => [...list.entries()])) {
      // round a ring each loop turns about the way the ring runs at its own place
      const way = ring ? V.sub(secs[(i + 1) % secs.length].centre, secs[(i + secs.length - 1) % secs.length].centre) : D;
      const want = V.dot(s.frame.n, way) > 0;
      s.along = V.mul(s.frame.n, want ? 1 : -1);
      if (s.segs.length === 1 && s.segs[0].type === 'circle') { s.circleCcw = want; continue; }
      if (s.ccw !== want) s.segs = reverseSegs(s.segs).map((g) => (!s.space || g.type !== 'spline' ? g : g.closed ? closedSpline(g, g.bs.P.slice().reverse()) : { ...g, bs: SPL.reverse(g.bs) }));
    }
    const W = (s, p) => V.toWorld(s.frame, p[0], p[1]);
    const open = openings.length ? (solid, namer) => cutOpenings(f, secs, openings, D, solid, namer) : (solid, namer) => ({ solid, namer });
    if (ring) { await inSmlib(); return ringLoft(f, secs, open); }
    if (centred) { await inSmlib(); return shapedLoft(f, secs, null, null, open); }
    return plainLoft(f, secs, D, open, tip, shaped);
  }

  /** A loft without a ring or centerline: the section curves, then the tip, the guided builder or the engine's own skin.
   *  `open` cuts the openings (MW.1771). */
  async function plainLoft(f, secs, D, open, tip, shaped) {
    const W = (s, p) => V.toWorld(s.frame, p[0], p[1]);
    // the corner the other loops are matched to: the start of the first section that is not a circle. Beside such a section a circle is
    // handed over as one arc per side, cut level with that section's corners, else the sides twist against each other (FX.890)
    const isCircle = (s) => s.segs.length === 1 && s.segs[0].type === 'circle';
    const lead = secs.find((s) => !isCircle(s)), first = lead ? W(lead, lead.segs[0].a) : null;
    // MW.1770: matching points say which point goes with which, in place of the start corner rule
    let matched = null;
    if (f.match?.length) { await inSmlib(); matched = matchSections(f, secs); matched.rings.forEach((r, i) => { secs[i].pts = sampleRing(K.N, r); }); }
    const sections = matched ? matched.rings : secs.map((s, i) => {
      if (s.segs.length === 1 && s.segs[0].type === 'circle') {
        const sg = s.segs[0], n = V.mul(s.frame.n, s.circleCcw ? 1 : -1), ref = lead ? V.sub(first, lead.centre) : secs[0].frame.x;
        let flat = V.sub(ref, V.mul(n, V.dot(ref, n)));
        // MW.1519: a plane that stands square to that direction: turn the direction with the plane instead (a zero direction builds nothing)
        if (V.len(flat) < 1e-6 * V.len(ref)) { const from = secs[0].frame.n, m = V.dot(from, n) < 0 ? V.mul(from, -1) : from, axis = V.cross(m, n), c = V.dot(m, n); flat = V.add(V.add(V.mul(ref, c), V.cross(axis, ref)), V.mul(axis, V.dot(axis, ref) / (1 + c))); }
        const x = V.norm(flat);
        const c = W(s, sg.c), y = V.cross(n, x);
        if (!lead || lead.segs.length < 2) return [{ kind: 'circle', c, x, y, r: sg.r }];
        // the corners' angles about their own centre, from the first corner; evenly spaced when they do not run one way round
        const N = lead.segs.length, at = lead.segs.map((l) => { const d = V.sub(W(lead, l.a), lead.centre); return (Math.atan2(V.dot(d, y), V.dot(d, x)) + TAU) % TAU; });
        at[0] = 0;
        const cut = at.every((a, k) => !k || a > at[k - 1] + 1e-6) ? at : at.map((_, k) => (TAU * k) / N);
        return cut.map((t0, k) => ({ kind: 'arc', c, x, y, r: sg.r, t0, t1: k + 1 < N ? cut[k + 1] : TAU }));
      }
      if (first && s !== lead) { let k = 0, bd = Infinity; s.segs.forEach((sg, j) => { const d = V.len(V.sub(W(s, sg.a), first)); if (d < bd) { bd = d; k = j; } }); s.segs = [...s.segs.slice(k), ...s.segs.slice(0, k)]; }
      // MW.1716: the seam of a closed spline goes to the control point nearest the first section's start corner
      if (first && s !== lead && s.space && s.segs.length === 1 && s.segs[0].type === 'spline') {
        const g = s.segs[0], P = g.bs.P;
        let best = null, bd = Infinity;
        P.forEach((_, k) => { const c = closedSpline(g, [...P.slice(k), ...P.slice(0, k)]), d = V.len(V.sub(W(s, c.a), first)); if (d < bd) { bd = d; best = c; } });
        s.segs = [best];
      }
      return sectionCurves3(s);
    });
    await inSmlib();
    // the loop whose curves name the side faces; with matching points one side of it may give several faces
    const named = matched ? { segs: matched.from.map((j) => secs[matched.lead].segs[j]) } : isCircle(secs[0]) && lead ? lead : secs[0];
    if (tip) return tipLoft(f, secs, sections, named, tip, D);
    if (shaped) return shapedLoft(f, secs, sections, named, open);
    const degree = f.ruled ? 1 : Math.min(3, sections.length - 1);
    // MW.920: two neighbors whose joining lines cross make a solid that cuts through itself: name the pair and the place
    const twist = () => {
      const x = twistMark(secs, D);
      if (x) failAt(t('model.loft.sections_twist', x.vars), x.at);
    };
    // with two flat, level sections of equal sides (or ruled), the sides are straight lines: the test is exact, so it also catches a solid that was built
    const straight = degree === 1 && secs.every((s) => Math.abs(V.dot(s.frame.n, secs[0].frame.n)) > 1 - 1e-9 && (matched || s.segs.length === secs[0].segs.length));
    if (straight) twist();
    let made;
    try { made = S.feature('loft', null, { sections, degree, name: f.id }, { measure: false }); }
    catch (e) { twist(); throw e; }
    const ids = named.segs.map((sg) => sg.id), used = new Set();
    let extra = 0;
    const cut = await open(made.solid, (nm) => {
      const rest = nm.startsWith(f.id + '.') ? nm.slice(f.id.length + 1) : nm, m = /^side:(\d+)$/.exec(rest);
      if (rest === 'start' || rest === 'end') return `${f.id}.${rest}`;
      const id = m ? ids[+m[1]] : undefined;
      if (id === undefined || used.has(id)) return `${f.id}.side:x${extra++}`;   // i18n-ignore: face names (identifiers)
      used.add(id);
      return `${f.id}.side:${id}`;
    });
    if (cut.raw) return { ...cut, method: made.method };
    const tools = [smlibTool(cut.solid, f.op, cut.namer)];
    const counts = secs.map((s) => s.segs.length), differ = new Set(secs.filter((s) => !(lead && isCircle(s))).map((s) => s.segs.length)).size > 1, r = {};
    if (made.method !== 'exact' || cut.spline) notes.push({ feature: f.id, note: 'loft_spline' });
    ctx.tools.set(f.id, [{ op: f.op }]);
    try { await apply(f, r, tools); } catch (e) { twist(); throw e; }
    const warning = differ && !matched ? t('model.krn.loft_sides_differ', { counts: counts.join(', ') }) : r.warning;
    return warning ? { warning } : {};
  }

  /** MW.1770: the loops turned and cut by the loft's matching points (loft-match.js); `rings` = the loops as built. */
  function matchSections(f, secs, rings = secs.map((s) => sectionCurves3(s, s.circleCcw))) {
    const drawn = secs.map((s) => sectionCurves3({ ...s, segs: s.drawn }, true));
    try { return matchLoops(K.N, { rings, drawn, lines: f.match, at: secs.map((s) => s.idx), names: secs.map((s) => s.sf.name) }); }
    catch (e) {
      if (e instanceof MatchRefuse) fail(t('model.loft.match_' + e.code, e.vars));   // i18n-keys: model.loft.match_lost model.loft.match_shared model.loft.match_order model.loft.match_counts
      throw e;
    }
  }

  /**
   * MW.1771: each opening is a loft of its own through one hole of every section — the same kind (ruled or smooth, closed, along
   * the centerline; guides and end conditions shape the outside only) — cut out of the outer loft. Its faces are named `.h<j>`
   * until the whole is named. What is left must be the outer volume less the openings': anything else means an opening runs into
   * the outside wall or into another opening.
   */
  async function cutOpenings(f, secs, openings, D, outer, outerName) {
    const raw = (solid, namer) => ({ raw: true, solid, namer }), made = [], names = [];
    const volume = (h) => Math.abs(S.measure(h).volume);
    let solid = outer, spline = false;
    try {
      let whole = volume(outer), taken = 0;
      for (const [k, list] of openings.entries()) {
        const id = `${f.id}.h${k + 1}`, g = { ...f, id, rails: undefined, startCond: undefined, endCond: undefined, match: undefined };   // matching points and guides are the outline's
        const hole = g.closed ? await ringLoft(g, list, raw) : g.centerline?.length ? await shapedLoft(g, list, null, null, raw, secs) : await plainLoft(g, list, D, raw, null, list.some((s) => s.through));
        made.push(hole.solid);
        if (hole.method && hole.method !== 'exact') spline = true;
        names.push({ id, name: hole.namer });
        taken += volume(hole.solid);
        const next = S.boolean(solid, hole.solid, 'subtract', { measure: false }).solid;
        if (solid !== outer) dispose(K, { engine: 'smlib', h: solid });
        solid = next;
      }
      const left = volume(solid), shells = shellsOf({ engine: 'smlib', h: solid });
      if (Math.abs(left - (whole - taken)) > Math.max(2e-3 * taken, 1e-6 * whole) || shells !== (f.closed ? 1 + openings.length : 1)) fail(t('model.loft.open_wall'));
    } catch (e) {
      if (solid !== outer) dispose(K, { engine: 'smlib', h: solid });
      dispose(K, { engine: 'smlib', h: outer });
      if (e instanceof FeatureError || e instanceof Refuse || e instanceof Fallback) throw e;
      fail(t('model.loft.open_wall'));
    } finally { for (const h of made) dispose(K, { engine: 'smlib', h }); }
    dispose(K, { engine: 'smlib', h: outer });
    return {
      solid, spline,
      namer: (nm) => {
        const o = names.find((x) => nm.startsWith(x.id + '.'));
        if (!o) return outerName(nm);
        const named = o.name(nm);   // the hole's own curve names the face; a face without one keeps the opening's number
        return named.startsWith(`${o.id}.side:x`) ? named : named.replace(o.id + '.', f.id + '.');
      },
    };
  }

  /** MW.1716: the guide curves in a 3D sketch: the listed ones, else all that are no section and no centerline of this loft. */
  function rails3(f, g, item) {
    const sk3 = ctx.results.get(g.id)?.sketch3d || g.sketch3d;
    const taken = new Set();
    for (const s of f.sections) if (s.sketch === g.id) for (const id of sectionOf3(sk3, s.entities || null).ids || []) taken.add(id);
    for (const c of f.centerline || []) if (c.sketch === g.id) for (const id of c.entities || []) taken.add(id);
    if (item.entities?.some((id) => taken.has(id))) fail(loft3Words('model.loft3.overlap', { name: g.name }));
    const ids = item.entities || pathSegments(sk3).map((c) => c.id).filter((id) => !taken.has(id));
    const r = chains3(sk3, ids);
    if (r.refusal) fail(loft3Words('model.loft3.' + r.refusal.code, { name: g.name, ...r.refusal.vars }));
    return r.chains.map((c) => samplerCurve(c.f, { closed: c.closed, breaks: c.breaks, seamBreak: c.closed, label: g.name }));
  }

  /** MW.1716: the plane sketch and frame of a section: a drawn sketch's own, or those of a flat loop of a 3D sketch. */
  function sectionSource(f, s, toward) {
    const g = ctx.part.features.find((x) => x.id === s.sketch);
    if (g?.type !== 'sketch3d') return sketchOf(ctx, s.sketch);
    const sk3 = ctx.results.get(g.id)?.sketch3d || g.sketch3d;
    const r = sectionOf3(sk3, s.entities || null, { toward });
    if (r.refusal) fail(loft3Words('model.loft3.' + r.refusal.code, { name: g.name, ...r.refusal.vars }));
    // one curve cannot be both a section and the centerline
    const used = new Set(r.ids);
    for (const item of f.centerline || []) {
      if (item.sketch !== g.id) continue;
      const taken = item.entities || pathSegments(sk3).map((c) => c.id);
      if (taken.some((id) => used.has(id))) fail(loft3Words('model.loft3.overlap', { name: g.name }));
    }
    return { f: g, sk: r.sk, frame: r.frame, space: true };
  }

  /** A loft's guide curves: one per chain of every ticked sketch, named by sketch (and curve, when a sketch holds several). */
  function guideCurves(f, apex = null) {
    const guides = [];
    for (const rail of f.rails || []) {
      let gf, found;
      const g3 = ctx.part.features.find((x) => x.id === rail.sketch);
      if (g3?.type === 'sketch3d') { gf = g3; found = rails3(f, g3, rail); }   // MW.1716
      else {
        const drawn = sketchOf(ctx, rail.sketch);
        gf = drawn.f;
        try { found = sketchCurves(drawn.sk, drawn.frame, { entities: rail.entities || null, label: gf.name }); }
        catch (e) { if (e instanceof GordonError) fail(e.message); throw e; }
      }
      // into a point, a chain that runs through it is two guides
      const list = apex ? splitAtPoint(found, apex) : found;
      list.forEach((c, i) => guides.push({ name: list.length > 1 ? t('model.loft.rail_numbered', { name: gf.name, n: i + 1 }) : gf.name, f: c.f, breaks: c.breaks }));
    }
    return guides;
  }

  const throughOf = (secs) => (secs.some((s) => s.through) ? secs.map((s) => s.through) : null);   // MW.1775

  /** A loft ending in a point (loft-tip.js): `secs` and `sections` run towards the point. */
  async function tipLoft(f, secs, sections, ids0, tip, D) {
    const near = secs[secs.length - 1], nearRing = sections[sections.length - 1];
    const twist = () => { const x = secs.length > 1 && twistMark(secs, D); if (x) failAt(t('model.loft.sections_twist', x.vars), x.at); };
    /** The edge of the neighboring outline a point lies on. */
    const segmentOf = (p) => {
      let best = 0, bd = Infinity;
      nearRing.forEach((g, i) => {
        let d;
        if (g.kind === 'line') { const ab = V.sub(g.b, g.a), u = Math.min(1, Math.max(0, V.dot(V.sub(p, g.a), ab) / V.dot(ab, ab))); d = V.len(V.sub(p, V.add(g.a, V.mul(ab, u)))); }
        else {
          let a = Math.atan2(V.dot(V.sub(p, g.c), g.y), V.dot(V.sub(p, g.c), g.x));
          if (g.kind === 'arc') while (a < g.t0 - 1e-6) a += TAU;
          d = g.kind === 'arc' && a > g.t1 + 1e-6 ? Infinity : V.len(V.sub(p, V.add(g.c, V.add(V.mul(g.x, g.r * Math.cos(a)), V.mul(g.y, g.r * Math.sin(a))))));
        }
        if (d < bd) { bd = d; best = i; }
      });
      return best;
    };
    let solid, spline = false, guided = null, pieces = null, ends = null;
    const guides = guideCurves(f, tip.p);
    try {
      let topo;
      if (guides.length) {
        // MW.1518: guide curves through every outline to the point; the start end keeps free, square or tangent
        twist();
        let start = null;
        if (tip.cond) {
          start = endCondition(tip.cond, secs[0]);
        }
        const out = tipGuided(K.N, sections, tip.p, guides, { name: f.id, start, names: secs.map((s) => s.sf.name), section: secs[0].sf.name, through: throughOf(secs) });
        topo = out.topo; pieces = out.pieces; guided = { dev: out.dev, guides: guides.length }; ends = out.ends || null;
        spline = true;
      } else if (secs.length === 1 && !tip.cond && !secs[0].through) topo = tipOnRing(K.N, nearRing, tip.p, { name: f.id, section: near.sf.name });
      else if (f.ruled && !tip.cond) {
        // straight sides: the other sections as the engine lofts them, its end face replaced by the tip
        twist();
        const rest = S.feature('loft', null, { sections, degree: 1, name: f.id }, { measure: false });
        try { topo = tipOnSolid(K.N, S.exportSolid(rest.solid, { as: ['krn.smlib'] })['krn.smlib'], `${f.id}.end`, tip.p, { name: f.id, segmentOf }); }
        finally { dispose(K, { engine: 'smlib', h: rest.solid }); }
        spline = rest.method !== 'exact';
      } else {
        twist();
        let start = null;
        if (tip.cond) {
          start = endCondition(tip.cond, secs[0]);
        }
        topo = tipSkin(K.N, sections, tip.p, { name: f.id, start, section: secs[0].sf.name, through: throughOf(secs), names: secs.map((s) => s.sf.name) });
        spline = true;
      }
      ends = topo.ends || ends;
      solid = S.importSolid({ format: 'krn-solid', v: 1, name: f.id, 'krn.smlib': { v: 1, vertices: topo.vertices, edges: topo.edges, faces: topo.faces } }, { measure: false }).solid;
    } catch (e) {
      if (e instanceof LoftRefuse && e.code === 'corner' && f.match?.length) fail(t('model.loft.match_guide', e.vars));
      if (e instanceof LoftRefuse) fail(loftWords(LOFT_WHY[e.code] || 'model.loft.point_failed', e.vars));
      if (e instanceof TipRefuse && e.code === 'sides') fail(t(guides.length ? 'model.loft.shaped_sides' : 'model.loft.point_sides', e.vars));
      if (e instanceof FeatureError || e instanceof Refuse || e instanceof Fallback) throw e;
      twist();
      fail(t('model.loft.point_failed'));
    }
    const ids = ids0.segs.map((sg) => sg.id), used = new Set();
    let extra = 0;
    const tools = [smlibTool(solid, f.op, (nm) => {
      const rest = nm.startsWith(f.id + '.') ? nm.slice(f.id.length + 1) : nm, m = /^side:(\d+)$/.exec(rest);
      // the cap stands where the outline is: at the start of the loft, or at its end when the point comes first
      if (rest === 'start' || rest === 'end') return `${f.id}.${tip.first ? 'end' : 'start'}`;
      const id = m ? ids[pieces ? pieces[+m[1]] : +m[1]] : undefined;
      if (id === undefined || used.has(id)) return `${f.id}.side:x${extra++}`;   // i18n-ignore: face names (identifiers)
      used.add(id);
      return `${f.id}.side:${id}`;
    })];
    if (spline) notes.push({ feature: f.id, note: 'loft_spline' });
    const r = {};
    ctx.tools.set(f.id, [{ op: f.op }]);
    await apply(f, r, tools);
    return { ...(r.warning ? { warning: r.warning } : {}), ...(guided ? { gordon: guided } : {}), ...(ends ? { loftEnds: ends } : {}) };
  }

  /** Loft with guide curves and / or end conditions: loft-guided.js makes the faces, the engine takes the finished solid. */
  /** A loft's centerline (MW.1519, loft-center.js): the sections made ready and the side faces built along the chain. */
  function centered(f, secs, names, start, end, about = null) {
    const { pieces, closed } = sweepPieces({ path: f.centerline, name: f.name });
    const rings = secs.map((s) => sectionCurves3(s, s.circleCcw));
    const planes = secs.map((s) => ({ o: s.frame.o, n: s.frame.n, name: s.sf.name }));
    const match = f.match?.length ? (loops) => matchSections(f, secs, loops) : null;   // MW.1770
    try { return centerLoft(K.N, { pieces, closed, rings, planes, start, end, match, standing: about && about.map((s) => sectionCurves3(s, s.circleCcw)), through: throughOf(secs) }); } catch (e) {
      if (e instanceof Refuse || e instanceof FeatureError || e instanceof Fallback) throw e;
      if (e instanceof CenterRefuse && e.code === 'sides') fail(t('model.loft.shaped_sides', e.vars));
      if (e instanceof CenterRefuse) {
        const words = t('model.loft.center_' + e.code, e.vars);   // i18n-keys: model.loft.center_corner model.loft.center_closed model.loft.center_miss model.loft.center_order model.loft.center_tight
        if (!e.at) fail(words);
        failAt(words, { p: e.at, x: [1, 0, 0], y: [0, 0, 1], r: Math.max(1, 0.03 * Math.max(...pieces.map((p) => SF.walker(p).len))), sketch: secs[0].sf.id });
      }
      throw e;
    }
  }

  /** How the loft leaves a section, as loft-guided.js takes it. Curvature also reads how the faces beside it bend (MW.1662). */
  function endCondition(c, sec) {
    if (!c) return null;
    const across = sec.frame.n, name = sec.sf.name;
    if (c.kind === 'square') return { kind: c.kind, strength: c.strength ?? 1, dir: () => across };
    const faces = neighborFaces();
    const cond = { kind: c.kind, strength: c.strength ?? 1, dir: (point, along) => tangentAway(faces, point, along, across, name) };
    if (c.kind === 'curvature') {
      cond.face = (point) => curvedAway(faces, point, across, name);
      cond.bend = (point, along, d1) => bendAway(cond.face(point), d1, along, name);
    }
    return cond;
  }

  /** MW.1662: a closed loft. The start corner of every section follows the one before it round the ring; what is left over when
   *  it comes round (sections not in one plane-turn) is shared out evenly. */
  async function ringLoft(f, secs, open) {
    const n = secs.length, W = (s, p) => V.toWorld(s.frame, p[0], p[1]);
    const isCircle = (s) => s.segs.length === 1 && s.segs[0].type === 'circle';
    const guides = guideCurves(f);
    if (f.ruled && guides.length) fail(t('model.loft.ruled_shaped'));
    const turn = (v, a, b) => { const axis = V.cross(a, b), c = V.dot(a, b); return 1 + c < 1e-9 ? v : V.add(V.add(V.mul(v, c), V.cross(axis, v)), V.mul(axis, V.dot(axis, v) / (1 + c))); };
    const flat = (v, nn) => V.sub(v, V.mul(nn, V.dot(v, nn)));
    const L = Math.max(0, secs.findIndex((s) => !isCircle(s))), lead = isCircle(secs[L]) ? null : secs[L];
    const order = Array.from({ length: n }, (_, j) => (L + j) % n);
    const matched = f.match?.length ? matchSections(f, secs) : null;   // MW.1770
    let r = V.norm(flat(lead ? V.sub(W(lead, lead.segs[0].a), lead.centre) : secs[L].frame.x, secs[L].along));
    const refs = [r];
    for (let j = 1; j <= n; j++) { r = V.norm(flat(turn(r, secs[order[j - 1]].along, secs[order[j % n]].along), secs[order[j % n]].along)); refs.push(r); }
    const over = Math.atan2(V.dot(V.cross(refs[n], refs[0]), secs[L].along), V.dot(refs[n], refs[0]));
    const sections = new Array(n);
    let cut = null;
    if (matched) matched.rings.forEach((ring, i) => { sections[i] = ring; });
    else order.forEach((i, j) => {
      const s = secs[i], nn = s.along, a = (over * j) / n;
      const x = V.norm(V.add(V.mul(refs[j], Math.cos(a)), V.mul(V.cross(nn, refs[j]), Math.sin(a)))), y = V.cross(nn, x);
      if (isCircle(s)) {
        const sg = s.segs[0], c = W(s, sg.c);
        if (!cut) sections[i] = [{ kind: 'circle', c, x, y, r: sg.r }];
        else sections[i] = cut.map((t0, k) => ({ kind: 'arc', c, x, y, r: sg.r, t0, t1: k + 1 < cut.length ? cut[k + 1] : TAU }));
        return;
      }
      let k = 0, best = -Infinity;
      s.segs.forEach((sg, q) => { const d = V.dot(V.norm(V.sub(W(s, sg.a), s.centre)), x); if (d > best + 1e-9) { best = d; k = q; } });
      s.segs = [...s.segs.slice(k), ...s.segs.slice(0, k)];
      sections[i] = sectionCurves3(s);
      if (i === L && s.segs.length > 1) {   // circles beside an outline with corners are cut level with them
        const N = s.segs.length, at = s.segs.map((l) => { const d = V.sub(W(s, l.a), s.centre); return (Math.atan2(V.dot(d, y), V.dot(d, x)) + TAU) % TAU; });
        at[0] = 0;
        cut = at.every((v, q) => !q || v > at[q - 1] + 1e-6) ? at : at.map((_, q) => (TAU * q) / N);
      }
    });
    // two neighbors whose joining lines cross make a solid that cuts through itself (MW.920), the last and the first too
    const points = (ring) => piecesOf(K.N, ring).flatMap((c) => { const [a, b] = K.N.curve.domain(c); return Array.from({ length: 16 }, (_, q) => K.N.curve.point(c, a + ((b - a) * q) / 16)); });
    const pts = sections.map(points);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      if (pts[i].length !== pts[j].length) continue;   // loft-guided.js refuses sides that differ
      const hit = twistCrossing(pts[i], pts[j], V.sub(secs[j].centre, secs[i].centre));
      if (hit) failAt(t('model.loft.sections_twist', { a: i + 1, b: j + 1, first: secs[i].sf.name, second: secs[j].sf.name }), { p: hit, x: secs[i].frame.x, y: V.cross(secs[i].frame.n, secs[i].frame.x), r: Math.max(0.5, 0.06 * V.len(V.sub(pts[i][0], secs[i].centre))), sketch: secs[i].sf.id });
    }
    const names = secs.map((s) => s.sf.name);
    let made;
    try {
      const out = loftGuided(K.N, { sections, guides, names, name: f.id, closed: true, ruled: f.ruled === true, through: throughOf(secs) });
      made = { ...out, solid: S.importSolid({ format: 'krn-solid', v: 1, name: f.id, 'krn.smlib': { v: 1, ...out.topo } }, { measure: false }).solid };
    } catch (e) {
      if (e instanceof LoftRefuse && e.code === 'corner' && matched) fail(t('model.loft.match_guide', e.vars));
      if (e instanceof LoftRefuse) fail(loftWords(LOFT_WHY[e.code] || 'model.loft.closed_failed', e.vars));
      if (e instanceof FeatureError || e instanceof Refuse || e instanceof Fallback) throw e;
      fail(t('model.loft.closed_failed'));
    }
    const ids = (matched ? matched.from.map((j) => secs[matched.lead].segs[j]) : secs[L].segs).map((sg) => sg.id), used = new Set();
    let extra = 0;
    const done = await open(made.solid, (nm) => {
      const rest = nm.startsWith(f.id + '.') ? nm.slice(f.id.length + 1) : nm, m = /^side:(\d+)$/.exec(rest);
      const id = m ? ids[made.pieces[+m[1]]] : undefined;
      if (id === undefined || used.has(id)) return `${f.id}.side:x${extra++}`;   // i18n-ignore: face names (identifiers)
      used.add(id);
      return `${f.id}.side:${id}`;
    });
    if (done.raw) return done;
    const tools = [smlibTool(done.solid, f.op, done.namer)];
    const res = {};
    ctx.tools.set(f.id, [{ op: f.op }]);
    await apply(f, res, tools);
    return { ...(res.warning ? { warning: res.warning } : {}), ...(guides.length ? { gordon: { dev: made.dev, guides: guides.length } } : {}), ...(made.cross ? { through: made.cross } : {}) };
  }

  async function shapedLoft(f, secs, sections, ids0, open, about = null) {
    const guides = guideCurves(f);
    const names = secs.map((s) => s.sf.name);
    let made, center = null;
    const start = endCondition(f.startCond, secs[0]), end = endCondition(f.endCond, secs[secs.length - 1]);
    try {
      if (f.centerline && f.centerline.length) { center = centered(f, secs, names, start, end, about); sections = center.sections; ids0 = secs[center.lead]; }
      const out = loftGuided(K.N, { sections, guides, start, end, names, name: f.id, along: center ? center.along : null, through: throughOf(secs) });
      made = { ...out, solid: S.importSolid({ format: 'krn-solid', v: 1, name: f.id, 'krn.smlib': { v: 1, ...out.topo } }, { measure: false }).solid };
    } catch (e) {
      if (e instanceof LoftRefuse && e.code === 'corner' && f.match?.length) fail(t('model.loft.match_guide', e.vars));
      if (e instanceof LoftRefuse) fail(loftWords(LOFT_WHY[e.code] || 'model.loft.shaped_failed', e.vars));
      if (e instanceof FeatureError || e instanceof Refuse || e instanceof Fallback) throw e;
      // MW.1775: the engine will not take a skin that cuts through itself
      const marked = secs.find((s) => s.through);
      if (marked) fail(t('model.loft.through_fold', { section: marked.sf.name }));
      fail(t('model.loft.shaped_failed'));
    }
    const ids = ids0.segs.map((sg) => sg.id), used = new Set();
    let extra = 0;
    const cut = await open(made.solid, (nm) => {
      const rest = nm.startsWith(f.id + '.') ? nm.slice(f.id.length + 1) : nm, m = /^side:(\d+)$/.exec(rest);
      if (rest === 'start' || rest === 'end') return `${f.id}.${rest}`;
      const id = m ? ids[center && center.from ? center.from[made.pieces[+m[1]]] : made.pieces[+m[1]]] : undefined;
      if (id === undefined || used.has(id)) return `${f.id}.side:x${extra++}`;   // i18n-ignore: face names (identifiers)
      used.add(id);
      return `${f.id}.side:${id}`;
    });
    if (cut.raw) return cut;
    const tools = [smlibTool(cut.solid, f.op, cut.namer)];
    const r = {};
    ctx.tools.set(f.id, [{ op: f.op }]);
    await apply(f, r, tools);
    // MW.1519: the card draws the loops put along the centerline faintly while the centerline is picked
    const shown = center ? { loft: { copies: center.stations.length - secs.length, loops: center.stations.map((s) => center.loops.loopAt(s, 12).map((p) => p.map((v) => +v.toFixed(3)))) } } : {};
    return { ...(r.warning ? { warning: r.warning } : {}), ...(guides.length ? { gordon: { dev: made.dev, guides: guides.length } } : {}), ...(made.ends && Object.keys(made.ends).length ? { loftEnds: made.ends } : {}), ...(made.cross ? { through: made.cross } : {}), ...shown };
  }
  /** The exact topology of every body as it stands (a tangent end reads the faces beside the section). */
  function neighborFaces() {
    const list = [];
    for (const bd of bodies.length > 1 ? bodies.map((e) => e.b) : [body]) {
      if (!bd) continue;
      const smlib = bd.engine === 'smlib', key = smlib ? 'krn.smlib' : 'krn.topo';
      const tp = (smlib ? S : E).exportSolid(bd.h, { as: [key] })[key];
      if (tp) list.push(tp);
    }
    return list;
  }

  // ---------------------------------------------------------------------------------------------- kept cut material (0.15 MW.680)
  /** `acc` (a nurbs solid or null) with `h` added; both are freed. */
  function unite(acc, h) {
    if (!acc) return h;
    try { return E.boolean(acc, h, 'union', { require: 'exact', display: false }).solid; }
    finally { dispose(K, { engine: 'nurbs', h: acc }); dispose(K, { engine: 'nurbs', h }); }
  }
  /** What the nurbs solids `a` and `b` share, as a new solid, or null when they share no volume. */
  function shared(a, b) {
    try { return E.boolean(a, b, 'intersect', { require: 'exact', display: false }).solid; }
    catch (e) { if (emptyBool(e)) return null; throw e; }
  }
  /** The kept piece as a body's solid: every face answers to '<name>@<feature>#0', so no name is in two bodies. Frees `h`. */
  function asRemoved(h, f) {
    try { return renamed(h, (n) => `${n}@${f.id}#0`, 'removed'); } finally { dispose(K, { engine: 'nurbs', h }); }
  }
  /** The kept pieces join the part as the feature's own bodies: '<feature>', '<feature>:2' … */
  function keepBodies(f, hs) { hs.forEach((h, i) => bodies.push({ id: i ? `${f.id}:${i + 1}` : f.id, b: { engine: 'nurbs', h }, box: boxOfNurbs(h) })); }
  /** What the cut tools of an extrude or revolve take out of each body as it stands (call it BEFORE the cut): one solid per body that loses something. */
  async function removedBy(f, tools) {
    const out = [];
    let acc = null;
    try {
      for (const e of bodies.slice()) {
        const A = await inNurbs(e);
        try {
          for (const tl of tools) {
            if (!tl.topo) throw new Refuse('bodies_tool_solid');
            if (boxesApart(e.box, tl.topo.box, 1e-9 * Math.max(1, V.len(V.sub(e.box.max, e.box.min))))) continue;
            const tool = topoToNurbs(tl.topo, f.id);
            let hit;
            try { hit = shared(A.h, tool); } finally { dispose(K, { engine: 'nurbs', h: tool }); }
            if (hit) { const have = acc; acc = null; acc = unite(have, hit); }
          }
        } finally { if (A.made) dispose(K, { engine: 'nurbs', h: A.h }); }
        if (acc) { const h = acc; acc = null; out.push(asRemoved(h, f)); }
      }
    } catch (e) { for (const h of [...out, ...(acc ? [acc] : [])]) dispose(K, { engine: 'nurbs', h }); throw e; }
    return out;
  }

  // ---------------------------------------------------------------------------------------------- body tools (0.13 ORS4.45, ORS4.28, MW.16)
  // Combine, Move body, Scale body, Split and Remove body on the Exact Solids engines. They work on the bodies list, in the nurbs
  // engine (a body held by the smlib engine crosses as exact topology under PartCraft's own face names, inNurbs), and keep the ids and
  // the face names of brep-bodies.js, so a file means the same on either kernel. A result is built from exact records only: what the
  // engines cannot do exactly (a curved sketch cutter, a non-uniform scale of a curved body) is refused, and the part falls back.
  const entryOf = (id, what) => bodies.find((x) => x.id === id && x.b) || fail(t(what === 'target' ? 'model.brep_bodies.gone.target' : what === 'tool' ? 'model.brep_bodies.gone.tool' : 'model.brep_bodies.gone.body', { body: BD.bodyLabel(part, id) }));
  const boxOfNurbs = (h) => boxOfTopo(nurbsTopo(h));
  /** A copy of a nurbs solid with every face name run through fn (the pieces of a split, the tool faces of a combine). */
  function renamed(h, fn, name) {
    const tp = nurbsTopo(h);
    return E.importSolid({ format: 'krn-solid', v: 1, name, 'krn.topo': renameTopo(tp, fn) }, { require: 'exact', measure: false }).solid;
  }
  /** A body's entry takes a new solid of the nurbs engine (the old one is freed unless the feature found it). */
  function put(e, h) {
    if (e.b && !protect.has(e.b.h)) drop(e.b);
    e.b = { engine: 'nurbs', h }; e.box = boxOfNurbs(h);
  }
  const tiny = (v0) => 1e-9 * Math.max(v0, 1e-300);
  const emptyBool = (e) => { const c = e && e.vars && e.vars.cause; return c === 'nurbs.err.bool_empty' || c === 'bool_empty'; };
  /** A plane reference as { o, n, center }: a named face of a body, else the kernel's own (base, reference, face of a feature, fixed). */
  function planeOf(ref) {
    if (ref.kind === 'face') {
      const name = refName(ref);
      for (const bd of liveBodies()) { const fc = rows(bd).faces.find((x) => x.name === name && x.row.type === 'plane'); if (fc) return { o: fc.row.o, n: fc.row.n, center: fc.row.at }; }
    }
    const fr = resolvePlane(ref, ctx);
    return { ...fr, center: ref.kind === 'ref' ? (ctx.refGeom.get(ref.feature)?.center || fr.o) : fr.o };
  }
  /** The 3-D bounding box of a body from its triangles (a body's own box is a safe over-estimate: this one is for centres). */
  function trueBox(h) {
    const P = E.tessellate(h, { tol: 0.01 * Math.max(1, V.len(V.sub(unionBox().max, unionBox().min))) }).mesh.positions, bx = freshBox();
    for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { bx.min[k] = Math.min(bx.min[k], P[i + k]); bx.max[k] = Math.max(bx.max[k], P[i + k]); }
    return bx;
  }

  // ---------------------------------------------------------------- rib (0.13 ORS4.45)
  /** Plain topology split into its shells (faces joined by shared edges): one topology per shell. */
  function shellTopos(tp) {
    const par = tp.faces.map((_, i) => i), find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; }, owner = new Map();
    tp.faces.forEach((fc, i) => { for (const L of fc.loops) for (const ce of L) { const e = Math.abs(ce), o = owner.get(e); if (o === undefined) owner.set(e, i); else par[find(o)] = find(i); } });
    const groups = new Map();
    tp.faces.forEach((_, i) => { const g = find(i); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(i); });
    return [...groups.values()].map((fl) => {
      const eMap = new Map(), vMap = new Map(), edges = [], vertices = [];
      const vx = (v) => { if (!vMap.has(v)) { vMap.set(v, vertices.length); vertices.push(tp.vertices[v]); } return vMap.get(v); };
      const ed = (e) => { if (!eMap.has(e)) { const o = tp.edges[e]; eMap.set(e, edges.length + 1); edges.push({ c: o.c, t: o.t.slice(), v: [vx(o.v[0]), vx(o.v[1])] }); } return eMap.get(e); };
      const faces = fl.map((i) => { const fc = tp.faces[i]; return { ...fc, loops: fc.loops.map((L) => L.map((ce) => (ce > 0 ? ed(ce - 1) : -ed(-ce - 1)))) }; });
      return { vertices, edges, faces, box: boxOf(vertices, edges, faces) };
    });
  }
  // 0.14 MW.384: a rib's sketch of lines and arcs as one open chain: [{ k: 'l' | 'a', a, b, c?, r?, mid? }] from one free end to the other, or null
  function ribChain(sk, ents) {
    const raw = ents.map((e) => {
      if (WALL_CURVES.includes(e.type)) return curvePiece(sk, e);   // MW.714: a whole ellipse or closed spline is a ring: no rib
      if (e.type === 'line') return { k: 'l', a: pointXY(sk, e.p1), b: pointXY(sk, e.p2) };
      const c = pointXY(sk, e.c), s0 = pointXY(sk, e.s), en = pointXY(sk, e.e), r = Math.hypot(s0[0] - c[0], s0[1] - c[1]);
      const a0 = Math.atan2(s0[1] - c[1], s0[0] - c[0]), sw = wrap(Math.atan2(en[1] - c[1], en[0] - c[0]) - a0) || TAU, am = a0 + sw / 2;
      return { k: 'a', a: s0, b: en, c, r, ccw: true, mid: [c[0] + r * Math.cos(am), c[1] + r * Math.sin(am)] };
    });
    if (raw.some((x) => x.ring)) return null;
    const sc = Math.max(1, ...raw.flatMap((x) => [Math.hypot(...x.a), Math.hypot(...x.b)])), tol = 1e-6 * sc, near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= tol;
    if (raw.some((x) => near(x.a, x.b))) return null;
    const deg = (p) => raw.reduce((m, x) => m + (near(x.a, p) ? 1 : 0) + (near(x.b, p) ? 1 : 0), 0);
    if (raw.some((x) => deg(x.a) > 2 || deg(x.b) > 2)) return null;
    const flip = flipPiece;
    const free = raw.flatMap((x, i) => [[i, false, x.a], [i, true, x.b]].filter(([, , p]) => deg(p) === 1));
    if (free.length !== 2) return null;
    free.sort((p, q) => p[2][0] - q[2][0] || p[2][1] - q[2][1]);
    const left = new Set(raw.keys()), ch = [free[0][1] ? flip(raw[free[0][0]]) : raw[free[0][0]]];
    left.delete(free[0][0]);
    for (let again = true; again;) { again = false; const tip = ch[ch.length - 1].b; for (const j of left) { const x = raw[j]; if (near(x.a, tip) || near(x.b, tip)) { ch.push(near(x.a, tip) ? x : flip(x)); left.delete(j); again = true; break; } } }
    return left.size ? null : ch;
  }
  /** Unit direction of travel of a chain piece at its start (false), end (true) or, for an arc, its middle ('mid'). */
  function ribTangent(x, at) {
    if (x.k === 's') return curveTangent(x, at);
    if (x.k === 'l') { const d = [x.b[0] - x.a[0], x.b[1] - x.a[1]], l = Math.hypot(...d); return [d[0] / l, d[1] / l]; }
    const p = at === 'mid' ? x.mid : at ? x.b : x.a, w = [p[0] - x.c[0], p[1] - x.c[1]], l = Math.hypot(...w), sg = (x.a[0] - x.c[0]) * (x.mid[1] - x.c[1]) - (x.a[1] - x.c[1]) * (x.mid[0] - x.c[0]) >= 0 ? 1 : -1;
    return [-sg * w[1] / l, sg * w[0] / l];
  }
  /** MW.714: the body holds a free-form face (a spline or ellipse wall, a sweep): it cannot be handed back to the nurbs engine. */
  let stockH = [];   // MW.1602: the bodies in the smlib engine while curveWalls cuts (the same order as stock())
  /**
   * 0.15 MW.714: a wall whose sides are free curves. The closed `profile` is extruded `height` along `dir` in the smlib engine,
   * the body is cut from it, the shells `keep(tp)` passes are offered to `pick` ([{ tp, h }] → the ones kept; `all`: every
   * shell's topology) and each comes back as a tool to
   * add. A shell that runs out of the part is never read back (the engine may not take such a piece): faces renamed by `name(i)`. `along`: points on the curved sides, so the tool's box holds their bulge.
   */
  async function curveWalls({ profile, dir, height, tag, empty, keep, pick, name, along, clip = null, solid = null }) {
    if (body) await inSmlib(); else if (!S) S = await K.smlib();
    const made = [], shells = [];
    stockH = [];
    try {
      if (body) stockH.push(body.h);
      else for (const e of stock()) { const c = await smlibCopy(e); if (c.made) made.push(c.h); stockH.push(c.h); }
      let slab = solid ? solid() : S.feature('extrude', null, { profile, direction: dir, distance: height, name: tag }, { measure: false }).solid;   // solid: MW.1478, a drafted web's ruled strip
      made.push(slab);
      if (clip) {   // a drafted rib: the slab is what the region shares with the wedge
        const w = topoToSmlibRaw(clip, 'wedge'); made.push(w);
        slab = S.boolean(slab, w, 'intersect', SBOOL).solid; made.push(slab);
      }
      let diff;
      diff = slab;
      for (const h of stockH) { try { diff = S.boolean(diff, h, 'subtract', SBOOL).solid; } catch (e) { if (emptyBool(e)) fail(empty()); throw e; } made.push(diff); }
      const all = shellTopos(S.topology(diff));
      for (const tp of all.filter(keep)) { const h = topoToSmlibRaw(tp, 'piece'); made.push(h); shells.push({ tp, h }); }
      let i = 0;
      return pick(shells, all).map(({ tp }) => {
        const named = { ...tp, faces: tp.faces.map((fc) => { const { aka, ...rest } = fc; return { ...rest, name: name(i++) }; }) };
        const h = topoToSmlib(named, tag), bx = boxOfTopo(S.topology(h));
        for (const p of along) for (let k = 0; k < 3; k++) { bx.min[k] = Math.min(bx.min[k], p[k]); bx.max[k] = Math.max(bx.max[k], p[k]); }
        return { engine: 'smlib', op: 'add', h, box: bx };
      });
    } finally { for (const h of made) dispose(K, { engine: 'smlib', h }); }
  }
  /**
   * Rib: an open chain of lines is carried on past both ends and swept to one side into a flat region; that region, t thick across the
   * sketch plane, is the slab. The slab less the body falls into shells; the rib is the one beside the chain (a probe point inside it).
   * A shell that reaches the slab's far side is open and refused. Faces `<id>.rib:<n>` (brep-rib.js: the same rule, built on the engine).
   */
  // MW.1602: what a rib or a web is fitted to: the one body, or in a part of several bodies all of them
  const stock = () => (body ? [{ b: body, box }] : bodies.filter((e) => e.b));
  const freeStock = () => stock().some((e) => e.b.engine === 'smlib' && S.topology(e.b.h).faces.some((x) => x.s.kind === 'nurbs'));
  /** The middle of the stock (volume-weighted over several bodies), or null. */
  function stockCentroid() {
    if (body) return engOf(body).measure(body.h).centroid;
    let sum = 0;
    const c = [0, 0, 0];
    for (const e of stock()) { const m = engOf(e.b).measure(e.b.h); if (!m.centroid) return null; const v = Math.abs(m.volume) || 0; sum += v; for (let k = 0; k < 3; k++) c[k] += v * m.centroid[k]; }
    return sum > 0 ? c.map((x) => x / sum) : null;
  }
  /** `slab` (nurbs) less every body of the stock. → the last Boolean's result; `empty()` words a slab with nothing left. The caller frees result.solid. */
  async function cutByStock(slab, empty) {
    let cur = slab, out = null;
    for (const e of stock()) {
      const A = await inNurbs(e);
      try { out = E.boolean(cur, A.h, 'subtract', { require: 'exact', display: false }); }
      catch (x) { if (emptyBool(x)) fail(empty()); throw x; }
      finally { if (A.made) dispose(K, { engine: 'nurbs', h: A.h }); if (cur !== slab) dispose(K, { engine: 'nurbs', h: cur }); }
      cur = out.solid;
    }
    return out;
  }
  /** A body as a solid of the smlib engine: { h, made } (made: a handle to free). The body itself is left as it is. */
  async function smlibCopy(e) {
    if (e.b.engine === 'smlib') return { h: e.b.h, made: false };
    if (!S) S = await K.smlib();
    const r = await K.reg.transfer(e.b.h, 'smlib', { prefer: ['krn.nurbs'] });
    if (r.via !== 'krn.nurbs') { dispose(K, { engine: 'smlib', h: r.solid }); throw new Refuse('handover', { via: r.via }); }
    return { h: r.solid, made: true };
  }
  /** Does the wall `tl` overlap this body or meet it on a face? (Their union then has fewer shells than the two apart.) */
  async function wallMeets(e, tl) {
    const bx = tl.topo ? tl.topo.box : tl.box, eps = 1e-6 * Math.max(1, V.len(V.sub(bx.max, bx.min)));
    if (boxesApart(e.box, bx, eps)) return false;
    let tool, A, out;
    try {
      if (tl.topo) {
        tool = { engine: e.b.engine, h: e.b.engine === 'smlib' ? topoToSmlib(tl.topo) : topoToNurbs(tl.topo) };
        const apart = shellsOf(e.b) + topoShells(tl.topo);
        out = e.b.engine === 'smlib' ? S.boolean(e.b.h, tool.h, 'union', SBOOL) : E.boolean(e.b.h, tool.h, 'union', { require: 'exact', display: false });
        return shellsOf({ engine: e.b.engine, h: out.solid }) < apart;
      }
      A = await smlibCopy(e);
      const apart = shellsOf({ engine: 'smlib', h: A.h }) + shellsOf({ engine: 'smlib', h: tl.h });
      out = S.boolean(A.h, tl.h, 'union', SBOOL);
      return shellsOf({ engine: 'smlib', h: out.solid }) < apart;
    } finally {
      if (out) dispose(K, { engine: tl.topo ? e.b.engine : 'smlib', h: out.solid });
      if (tool) drop(tool);
      if (A?.made) dispose(K, { engine: 'smlib', h: A.h });
    }
  }
  /** Join on, in a part of several bodies: each wall joins the one body it meets; a wall that meets two or more is refused. */
  async function joinWall(f, r, tl) {
    const met = [];
    for (const e of bodies.slice()) if (!BD.isWeldBody(part, e.id) && await wallMeets(e, tl)) met.push(e);
    if (met.length > 1) fail(ribWords('rib.err.join_many'));
    if (!met.length) fail(t(f.type === 'web' ? 'model.bodies.web.open' : 'rib.err.inside'));
    focus(bodies.indexOf(met[0]));
    await applySingle(f, r, [tl]);
    unfocus();
  }
  BODY.rib = async (f) => {
    if (!bodies.length) fail(t('rib.err.no_body'));
    const { sk, frame } = sketchOf(ctx, f.sketch);
    const ents = sk.entities.filter((e) => !e.construction && e.type !== 'point');
    if (ents.some((e) => e.type === 'conic')) fail(t('rib.err.conic'));
    if (!ents.length || ents.some((e) => !['line', 'arc', ...WALL_CURVES].includes(e.type))) fail(t('rib.err.chain'));
    // 0.15 MW.714: a spline or an ellipse in the chain: its sides are free curves, which only the smlib engine holds
    const wavy = ents.some((e) => WALL_CURVES.includes(e.type)), curved = wavy || ents.some((e) => e.type === 'arc');
    // 0.14 MW.384: a chain end to end, each piece as { k: 'l' | 'a' | 's', a, b, … } running from the chain's first end to its last
    const cch = curved ? ribChain(sk, ents) : null;
    if (curved && !cch) fail(t('rib.err.chain'));
    const pts = curved ? [cch[0].a, cch[cch.length - 1].b] : lineChain(ents.map((e) => [pointXY(sk, e.p1), pointXY(sk, e.p2)]));
    if (!pts) fail(t('rib.err.chain'));
    const xs = selfCrossing(curved ? chainPoints(cch) : pts);
    if (xs) fail(t('rib.err.self', { at: xs.map((v) => +v.toFixed(2)).join(', ') }));
    const bb = unionBox(), Eext = 4 * Math.max(1, V.len(V.sub(bb.max, bb.min)) + V.len(V.sub(V.mul(V.add(bb.max, bb.min), 0.5), frame.o)));
    const len2 = (a) => Math.hypot(a[0], a[1]), sub2 = (a, b) => [a[0] - b[0], a[1] - b[1]], unit = (a) => [a[0] / len2(a), a[1] / len2(a)];
    const n = pts.length, chord = unit(sub2(pts[n - 1], pts[0]));
    const d0 = curved ? ribTangent(cch[0], false) : unit(sub2(pts[1], pts[0])), d1 = curved ? ribTangent(cch[cch.length - 1], true) : unit(sub2(pts[n - 1], pts[n - 2]));
    if (curved) {   // the strip is swept square to the chord: the chain must run along it all the way, or it crosses itself
      for (const x of cch) for (const q of x.k === 'l' ? [false, true] : [false, true, 'mid']) { const tg = ribTangent(x, q); if (tg[0] * chord[0] + tg[1] * chord[1] < 0.02) fail(t('rib.err.crosses')); }
      for (const x of cch) if (x.k === 's') { const q = chainPoints([x]); for (let i = 1; i < q.length; i++) if ((q[i][0] - q[i - 1][0]) * chord[0] + (q[i][1] - q[i - 1][1]) * chord[1] < -1e-9) fail(t('rib.err.crosses')); }
    }
    const cmw = stockCentroid();
    if (!cmw) throw new Refuse('rib_centroid');
    const cm = V.toPlane(frame, cmw), left = [-chord[1], chord[0]], mid0 = [(pts[0][0] + pts[n - 1][0]) / 2, (pts[0][1] + pts[n - 1][1]) / 2];
    const toward = (cm[0] - mid0[0]) * left[0] + (cm[1] - mid0[1]) * left[1] >= 0 ? 1 : -1, side = toward * (f.flip ? -1 : 1), D = [left[0] * side, left[1] * side];
    const ext = [[pts[0][0] - d0[0] * Eext, pts[0][1] - d0[1] * Eext], ...pts.slice(1, -1), [pts[n - 1][0] + d1[0] * Eext, pts[n - 1][1] + d1[1] * Eext]];
    const far = ext.map((p) => [p[0] + D[0] * Eext, p[1] + D[1] * Eext]).reverse();
    const straight = [...ext, ...far];
    const lift = f.side === 'mid' ? -f.t / 2 : f.side === 'front' ? 0 : -f.t;
    // the shell beside the chain holds the point a little off the middle of a chain piece, at mid-thickness
    const k = Math.floor((n - 1) / 2), ms = curved ? cch[Math.floor(cch.length / 2)] : null;
    const mid2 = !ms ? [(pts[k][0] + pts[k + 1][0]) / 2, (pts[k][1] + pts[k + 1][1]) / 2] : ms.k === 'a' ? ms.mid : ms.k === 's' ? chainPoints([ms], 2)[Math.floor(chainPoints([ms], 2).length / 2)] : [(ms.a[0] + ms.b[0]) / 2, (ms.a[1] + ms.b[1]) / 2];
    const probe = V.add(V.toWorld(frame, mid2[0], mid2[1]), V.mul(frame.n, lift + f.t / 2));
    const h = 0.25 * f.t, pc = V.add(probe, V.add(V.mul(frame.x, D[0] * 0.5 * h), V.mul(frame.y, D[1] * 0.5 * h))), pf = { o: V.sub(pc, V.add(V.mul(frame.x, h), V.add(V.mul(frame.y, h), V.mul(frame.n, h)))), x: frame.x, y: frame.y, n: frame.n };   // a little off the chain, into the rib's side: the chain's plane does not run through the probe's corners
    const probeSquare = () => prism({ outer: { segs: [[0, 0], [2 * h, 0], [2 * h, 2 * h], [0, 2 * h]].map((p, i, a) => ({ type: 'line', a: p, b: a[(i + 1) % 4], id: 'p' + i })), circleCcw: true }, holes: [] }, pf, 0, 2 * h, () => 'probe');
    // 0.16: a draft. s = the distance along D from the chain's point farthest against D (the free edge)
    const drafted = f.draft > 0, s0 = drafted ? Math.min(...(curved ? chainPoints(cch, 720) : pts).map((p) => p[0] * D[0] + p[1] * D[1])) : 0;
    /** [least, most] s of a piece, from its surface mesh. */
    const sRange = (engine, hh) => {
      const P = engine.tessellate(hh, { tol: Math.max(1e-4, 1e-3 * f.t) }).mesh.positions;
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < P.length; i += 3) { const c = V.toPlane(frame, [P[i], P[i + 1], P[i + 2]]), s = c[0] * D[0] + c[1] * D[1] - s0; lo = Math.min(lo, s); hi = Math.max(hi, s); }
      return [lo, hi];
    };
    // open: the piece runs out to the far side of the slab, so the edge never meets the body on that side
    const openCheck = (rb) => { if (isOpen(rb)) fail(t('rib.err.open')); };
    const isOpen = (rb) => {
      const corners = [];
      for (const x of [rb.min[0], rb.max[0]]) for (const y of [rb.min[1], rb.max[1]]) for (const z of [rb.min[2], rb.max[2]]) corners.push(V.toPlane(frame, [x, y, z]));
      const reach = Math.max(...corners.map((c) => (c[0] - mid2[0]) * D[0] + (c[1] - mid2[1]) * D[1])), along = Math.max(...corners.map((c) => Math.abs((c[0] - mid2[0]) * chord[0] + (c[1] - mid2[1]) * chord[1])));
      return reach > 0.5 * Eext || along > 0.5 * Eext;
    };
    /** The rib's piece: the slab t thick, or with `w` (ribWedge) the region clipped by the wedge. → { tools, s }. */
    const build = async (w, other = false) => {
    const low = w ? lift + f.t / 2 - w.half - 1 : lift, high = w ? 2 * (w.half + 1) : f.t;   // where the region's prism starts and how tall it is
    let clip = null, s = null;
    if (w) {
      const S3 = V.add(V.mul(frame.x, D[0]), V.mul(frame.y, D[1])), back = s0 - (mid0[0] * D[0] + mid0[1] * D[1]);
      const o = V.add(V.toWorld(frame, mid0[0] + D[0] * back, mid0[1] + D[1] * back), V.mul(frame.n, lift + f.t / 2));
      clip = prism({ outer: { segs: w.poly.map((p, i, a) => ({ type: 'line', a: p, b: a[(i + 1) % a.length], id: 'w' + i })), circleCcw: true }, holes: [] },
        { o, x: S3, y: frame.n, n: V.cross(S3, frame.n) }, -3 * Eext, 6 * Eext, () => `${f.id}.wedge`);   // i18n-ignore: face names (identifiers)
    }
    if (other || wavy || (w && curved) || freeStock()) {   // a wall on a body with a free-form face is cut in the same engine
      const dd = (p) => [p[0] + D[0] * Eext, p[1] + D[1] * Eext], e0 = ext[0], e1 = ext[ext.length - 1], L = (a, b) => ({ k: 'l', a, b });
      const run = curved ? cch : pts.slice(1).map((p, i) => L(pts[i], p));
      const loop = [L(e0, pts[0]), ...run, L(pts[n - 1], e1), L(e1, dd(e1)), L(dd(e1), dd(e0)), L(dd(e0), e0)];
      const W = (p) => V.add(V.toWorld(frame, p[0], p[1]), V.mul(frame.n, low));
      const line = curved ? chainPoints(cch) : pts;   // the curve's own reach in the box (its vertices alone miss a bulge)
      const tools = await curveWalls({ profile: loop.map((x) => engineCurve(x.k === 'a' ? arcAsCurve(x) : x, W)), dir: frame.n, height: high, clip, tag: `${f.id}.slab`, empty: () => t('rib.err.inside'),
        keep: (tp) => !isOpen(tp.box),
        pick: (shells, all) => {
          const pr = topoToSmlibRaw(probeSquare(), 'probe');
          /** The volume the probe shares with a solid (0: they are apart). */
          const shared = (h) => { try { const o = S.boolean(h, pr, 'intersect', { measure: true }); dispose(K, { engine: 'smlib', h: o.solid }); return o.volume; } catch (e) { if (emptyBool(e) || e?.vars?.vars?.where === 'get_faces') return 0; throw e; } };   // two solids apart: the engine answers either way
          try {
            const hit = shells.find((sh) => shared(sh.h) > 0);
            // no closed piece beside the chain: it runs in the body, or the piece beside it is one that runs out of the part
            if (!hit) fail(t(all.some((tp) => isOpen(tp.box)) && !stock().some((e, i) => shared(stockH[i]) > 0.5 * (2 * h) ** 3) ? 'rib.err.open' : 'rib.err.inside'));
            if (drafted) s = sRange(S, hit.h);
            return [hit];
          } finally { dispose(K, { engine: 'smlib', h: pr }); }
        },
        name: (i) => `${f.id}.rib:${i}`, along: line.flatMap((p) => [W(p), V.add(W(p), V.mul(frame.n, high))]) });   // i18n-ignore: a face name (identifier)
      return { tools, s };
    }
    let area = 0, segs, poly = straight;
    if (curved) {   // the loop: tangent line in, the chain, tangent line out, across and back along the far side; oriented counter-clockwise
      const e0 = ext[0], e1 = ext[ext.length - 1], dd = (p) => [p[0] + D[0] * Eext, p[1] + D[1] * Eext];
      let loop = [{ k: 'l', a: e0, b: pts[0] }, ...cch, { k: 'l', a: pts[n - 1], b: e1 }, { k: 'l', a: e1, b: dd(e1) }, { k: 'l', a: dd(e1), b: dd(e0) }, { k: 'l', a: dd(e0), b: e0 }];
      const poly2 = loop.flatMap((x) => (x.k === 'l' ? [x.a] : [x.a, x.mid]));
      for (let i = 0; i < poly2.length; i++) { const p = poly2[i], q = poly2[(i + 1) % poly2.length]; area += p[0] * q[1] - q[0] * p[1]; }
      if (area < 0) loop = loop.reverse().map((x) => ({ ...x, a: x.b, b: x.a }));
      segs = loop.map((x, i) => (x.k === 'l' ? { type: 'line', a: x.a, b: x.b, id: 'r' + i } : { type: 'arc', a: x.a, b: x.b, c: x.c, r: x.r, mid: x.mid, id: 'r' + i }));   // i18n-ignore: ids
    } else {
      for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; area += p[0] * q[1] - q[0] * p[1]; }
      if (area < 0) poly = poly.reverse();
    }
    if (!curved) segs = poly.map((p, i) => ({ type: 'line', a: p, b: poly[(i + 1) % poly.length], id: 'r' + i })).filter((sg) => Math.hypot(sg.a[0] - sg.b[0], sg.a[1] - sg.b[1]) > 1e-9);
    let slab, diff, shells = [];
    const made = [];
    try {
      slab = topoToNurbs(prism({ outer: { segs, circleCcw: true }, holes: [] }, { o: V.add(frame.o, V.mul(frame.n, low)), x: frame.x, y: frame.y, n: frame.n }, 0, high, () => `${f.id}.slab`), 'slab'); made.push(slab);
      if (clip) {
        const wg = topoToNurbs(clip, 'wedge'); made.push(wg);
        slab = E.boolean(slab, wg, 'intersect', { require: 'exact', display: false }).solid;
        made.push(slab);
      }
      diff = await cutByStock(slab, () => t('rib.err.inside'));
      made.push(diff.solid);
      for (const tp of shellTopos(nurbsTopo(diff.solid))) {
        const h = topoToNurbs(tp, 'piece'); made.push(h);
        shells.push({ tp, h });
      }
      const pr = topoToNurbs(probeSquare(), 'probe'); made.push(pr);
      const hit = shells.find((sh) => { try { return E.boolean(sh.h, pr, 'intersect', { require: 'exact', display: false }).volume > 0; } catch (e) { if (emptyBool(e)) return false; throw e; } });
      if (!hit) fail(t('rib.err.inside'));
      openCheck(hit.tp.box);
      if (drafted) s = sRange(E, hit.h);
      let i = 0;
      const named = { ...hit.tp, faces: hit.tp.faces.map((fc) => ({ ...fc, name: `${f.id}.rib:${i++}` })) };   // i18n-ignore: a face name (identifier)
      return { tools: [{ topo: named, op: 'add' }], s };
    } catch (e) {
      if (e instanceof FeatureError) throw e;
      // 0.16: what this engine refuses (the chain's carried-on line through a corner of the body, a sloped face on a curved wall) is cut in the other
      return await build(w, true);
    } finally { for (const h of made) dispose(K, { engine: 'nurbs', h }); }
    };
    // MW.1602: join off = the same fit, and the wall is kept as a body of its own (apply(): op 'new')
    const kept = (tools) => (f.join === false ? tools.map((x) => ({ ...x, op: 'new' })) : tools);
    if (!drafted) return { tools: kept((await build(null)).tools) };
    // the rib without draft gives how deep it goes; the wedge is then built to fit that
    const drop = (tools) => { for (const x of tools) if (x.h !== undefined) dispose(K, { engine: x.engine, h: x.h }); };
    const first = await build(null);
    drop(first.tools);
    const edge = ribEdgeThickness(f, first.s[0], first.s[1]);
    if (edge.max !== undefined) fail(t('rib.err.draft_zero', { a: f.draft, t: f.t, max: edge.max }));
    for (let cap = first.s[1] + Math.max(f.t, 0.1 * first.s[1]), again = false; ; again = true) {
      let r;
      try { r = await build(ribWedge(f, edge, cap, 3 * Eext)); } catch (e) { if (e?.message === t('rib.err.open')) fail(t('rib.err.draft_wide')); throw e; }
      if (again || r.s[1] < cap - 1e-4) return { tools: kept(r.tools) };
      drop(r.tools);
      cap = 2 * r.s[1];
    }
  };

  // ---------------------------------------------------------------- path pattern (0.13 ORS4.45)
  /** The path items (sketch lines, arcs and circles; straight edges and circular edges of a body) as one chain with closed-form arc length. */
  function patternPath(items) {
    if (!items || !items.length) fail(t('model.brep_design.path_pick'));
    const raw = [];
    const line = (a, b) => ({ kind: 'line', a, b, len: V.len(V.sub(b, a)) });
    const arc = (c, n, a, b, sweep) => { const r = V.len(V.sub(a, c)), x = V.norm(V.sub(a, c)); return { kind: 'arc', c, n, a, b, r, x, y: V.cross(n, x), sweep, len: r * sweep }; };
    for (const it of items) {
      if (it.edge) {
        let hit = null;
        for (const bd of liveBodies()) { hit = resolveEdge(rows(bd), it.edge); if (hit) break; }
        if (!hit) fail(t('model.brep_design.edge_gone', { a: it.edge.faces[0], b: it.edge.faces[1] }));
        const x = hit.row;
        if (x.type === 'line') raw.push(line(x.a, x.b));
        else if (x.type === 'circle' && x.circ && x.circ.r > 0) {
          const c = x.circ.c, n0 = V.norm(x.circ.n), full = V.len(V.sub(x.a, x.b)) < 1e-9 * x.circ.r;
          if (full) raw.push(arc(c, n0, x.a, x.a, 2 * Math.PI));
          else {
            const mid = x.at, ccw = V.dot(V.cross(V.sub(x.a, c), V.sub(mid, c)), n0) > 0, n = ccw ? n0 : V.mul(n0, -1);
            const ang = (u, w) => wrap(Math.atan2(V.dot(V.cross(u, w), n), V.dot(u, w)));
            raw.push(arc(c, n, x.a, x.b, ang(V.sub(x.a, c), V.sub(x.b, c)) || 2 * Math.PI));
          }
        } else throw new Refuse('path_curve', { type: x.type });
        continue;
      }
      const { f: sf, sk, frame } = sketchOf(ctx, it.sketch), want = it.entities ? new Set(it.entities) : null, W = (p) => V.toWorld(frame, p[0], p[1]);
      let n = 0;
      for (const e of sk.entities) {
        if (want ? !want.has(e.id) : e.construction || e.type === 'point') continue;
        if (e.type === 'line') raw.push(line(W(pointXY(sk, e.p1)), W(pointXY(sk, e.p2))));
        else if (e.type === 'arc') { const c = pointXY(sk, e.c), s0 = pointXY(sk, e.s), en = pointXY(sk, e.e), a0 = Math.atan2(s0[1] - c[1], s0[0] - c[0]), a1 = Math.atan2(en[1] - c[1], en[0] - c[0]); raw.push(arc(W(c), frame.n, W(s0), W(en), wrap(a1 - a0) || 2 * Math.PI)); }
        else if (e.type === 'circle') { const c = pointXY(sk, e.c), a = W([c[0] + e.r, c[1]]); raw.push(arc(W(c), frame.n, a, a, 2 * Math.PI)); }
        else if (want || ['spline', 'ellipse', 'conic'].includes(e.type)) throw new Refuse('path_curve', { type: e.type });
        else continue;
        n++;
      }
      if (!n) fail(t('model.brep_design.path_none', { name: sf.name }));
    }
    const sc = Math.max(1, ...raw.flatMap((x) => [V.len(x.a), V.len(x.b)])), tolp = 1e-6 * sc, same = (p, q) => V.len(V.sub(p, q)) <= tolp;
    const degree = (p) => raw.reduce((k, x) => k + (same(x.a, p) ? 1 : 0) + (same(x.b, p) ? 1 : 0), 0);
    for (const x of raw) for (const p of [x.a, x.b]) if (degree(p) > 2) fail(t('model.brep_design.path_branches', { at: p.map((v) => +v.toFixed(3)).join(', ') }));
    const free = [];
    raw.forEach((x, i) => { if (degree(x.a) === 1) free.push([i, false]); if (degree(x.b) === 1) free.push([i, true]); });
    const [first, rev] = free.length ? free[0] : [0, false];
    const flip = (x) => (x.kind === 'line' ? line(x.b, x.a) : arc(x.c, V.mul(x.n, -1), x.b, x.a, x.sweep));
    const order = [rev ? flip(raw[first]) : raw[first]], used = new Set([first]);
    while (order.length < raw.length) {
      const tip = order[order.length - 1].b, k = raw.findIndex((x, i) => !used.has(i) && (same(x.a, tip) || same(x.b, tip)));
      if (k < 0) fail(t('model.brep_design.path_gap', { n: raw.length - order.length }));
      used.add(k); order.push(same(raw[k].a, tip) ? raw[k] : flip(raw[k]));
    }
    const closed = same(order[0].a, order[order.length - 1].b);
    const cum = [0];
    for (const x of order) cum.push(cum[cum.length - 1] + x.len);
    const L = cum[cum.length - 1];
    const at = (s0) => {
      s0 = Math.max(0, Math.min(L, s0));
      let i = order.findIndex((_, k) => cum[k + 1] >= s0 - 1e-15);
      if (i < 0) i = order.length - 1;
      const x = order[i], u = Math.max(0, Math.min(1, (s0 - cum[i]) / x.len));
      if (x.kind === 'line') return { p: V.add(x.a, V.mul(V.sub(x.b, x.a), u)), t: V.norm(V.sub(x.b, x.a)) };
      const th = x.sweep * u;
      return { p: V.add(x.c, V.add(V.mul(x.x, x.r * Math.cos(th)), V.mul(x.y, x.r * Math.sin(th)))), t: V.add(V.mul(x.x, -Math.sin(th)), V.mul(x.y, Math.cos(th))) };
    };
    const nearestS = (p) => {
      let best = 0, bd = Infinity;
      order.forEach((x, i) => {
        let u;
        if (x.kind === 'line') { const d = V.sub(x.b, x.a); u = Math.max(0, Math.min(1, V.dot(V.sub(p, x.a), d) / V.dot(d, d))); }
        else { const w = V.sub(p, x.c), th = wrap(Math.atan2(V.dot(w, x.y), V.dot(w, x.x))); u = x.sweep >= 2 * Math.PI - 1e-12 ? th / x.sweep : th <= x.sweep ? th / x.sweep : (th - x.sweep < 2 * Math.PI - th ? 1 : 0); }
        const s0 = cum[i] + u * x.len, q = at(s0).p, dd = V.len(V.sub(q, p));
        if (dd < bd - 1e-15) { bd = dd; best = s0; }
      });
      return best;
    };
    return { L, closed, at, nearestS };
  }
  BODY.pathpattern = async (f) => {
    const useBodies = !!(f.bodies && f.bodies.length);
    if (!useBodies && !f.seeds.length) fail(t('model.brep_bodies.path.pick_seeds'));
    const path = hasJoined(f.path) ? joinedPath(part, f.path) : patternPath(f.path);
    if (path.error) fail(path.error);
    if (!(path.L > 1e-9)) fail(t('model.brep_bodies.path.no_length'));
    let seeds = [], centre;
    if (useBodies) {
      unfocus();
      const es = f.bodies.map((id) => entryOf(id, 'body')), un = freshBox();
      for (const e of es) { const A = await inNurbs(e); try { const bx = trueBox(A.h); for (let k = 0; k < 3; k++) { un.min[k] = Math.min(un.min[k], bx.min[k]); un.max[k] = Math.max(un.max[k], bx.max[k]); } } finally { if (A.made) dispose(K, { engine: 'nurbs', h: A.h }); } }
      centre = V.mul(V.add(un.min, un.max), 0.5);
    } else {
      for (const id of f.seeds) { const g = part.features.find((x) => x.id === id); if (g && ['fillet', 'chamfer', 'shell', 'draft'].includes(g.type)) fail(t('model.brep_bodies.path.not_copyable', { name: g.name })); if (!ctx.tools.get(id)) fail(g ? t('model.brep_bodies.path.no_solid', { name: g.name }) : t('model.brep_bodies.path.no_solid_any')); }
      seeds = seedTools(f, ctx);
      const un = freshBox();
      for (const sd of seeds) for (let k = 0; k < 3; k++) { un.min[k] = Math.min(un.min[k], sd.topo.box.min[k]); un.max[k] = Math.max(un.max[k], sd.topo.box.max[k]); }
      centre = V.mul(V.add(un.min, un.max), 0.5);
    }
    const s0 = path.nearestS(centre), base = path.at(s0);
    const st = BD.pathStations({ L: path.L, s0, closed: path.closed, count: f.count, spacing: f.spacing, d: f.d, reverse: f.reverse, pointAt: (s) => path.at(s).p });
    if (st.error) fail(st.error);
    // the turn of each copy: the tangent carried along the path without twisting (exact for a flat path)
    const dir = f.reverse ? -1 : 1, offs = st.map((x) => { let o = (x - s0) * dir; if (path.closed) o = ((o % path.L) + path.L) % path.L; return Math.abs(o); });
    const turns = [];
    let R = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], tPrev = base.t, walked = 0;
    for (let i = 0; i < st.length; i++) {
      if (f.orient !== 'path' || i === 0) { turns.push(R); continue; }
      const dist = offs[i] - walked, n = Math.max(1, Math.ceil(dist / (path.L / 2000)));
      for (let k = 1; k <= n; k++) { let q = s0 + dir * (walked + dist * k / n); if (path.closed) q = ((q % path.L) + path.L) % path.L; const tt = path.at(q).t; R = BD.mat3Mul(BD.minimalRotation(tPrev, tt), R); tPrev = tt; }
      walked = offs[i]; turns.push(R);
    }
    const matrixOf = movedAt(f, (i) => BD.rigid(turns[i], base.p, V.sub(path.at(st[i]).p, base.p)), (i) => straightFrame(V.mul(path.at(st[i]).t, dir)));
    if (useBodies) return copyBodies(f, f.bodies, f.count, matrixOf);
    const tools = [];
    const skipP = activeSkips(f);   // 0.14 MW.540: copies of a Path pattern left out (bodies: copyBodies)
    for (let i = 1; i < f.count; i++) { if (skipP.has(i)) continue; const M4 = matrixOf(i); for (const sd of seeds) tools.push({ ...sd, topo: moveTopo(sd.topo, M4, `@${f.id}#${i}`) }); }   // i18n-ignore: a face-name suffix (identifier)
    return { tools };
  };

  /**
   * Bounding body (0.13 ORS4.28): a NEW body, a box or a cylinder, around the box (in the part's axes, exact) of the chosen bodies, or of
   * the whole part when none is chosen, with an even margin or one per side. A cylinder (axis X, Y or Z) has the radius of half the box's
   * diagonal across its axis plus `margin`, and takes its two axial sides from `sides` when they are typed. Rebuilt with the part.
   */
  BODY.envelope = async (f) => {
    unfocus();
    if (!bodies.length) fail(t('model.bodies.envelope.no_bodies'));
    const es = f.bodies.length ? f.bodies.map((id) => entryOf(id, 'body')) : bodies.slice(), un = freshBox();
    for (const e of es) { const A = await inNurbs(e); try { const bx = exactBoxOfTopo(nurbsTopo(A.h)); for (let k = 0; k < 3; k++) { un.min[k] = Math.min(un.min[k], bx.min[k]); un.max[k] = Math.max(un.max[k], bx.max[k]); } } finally { if (A.made) dispose(K, { engine: 'nurbs', h: A.h }); } }
    const sd = f.sides || [f.margin, f.margin, f.margin, f.margin, f.margin, f.margin];
    const lo = [un.min[0] - sd[0], un.min[1] - sd[2], un.min[2] - sd[4]], hi = [un.max[0] + sd[1], un.max[1] + sd[3], un.max[2] + sd[5]];
    for (let k = 0; k < 3; k++) if (!(hi[k] - lo[k] > 1e-9)) fail(t('model.bodies.envelope.flat', { axis: 'XYZ'[k] }));
    const name = (kind, sg) => `${f.id}.${kind}${sg ? ':' + sg.id : ''}`;   // i18n-ignore: face names (identifiers)
    let tp;
    if (f.shape === 'box') {
      const dx = hi[0] - lo[0], dy = hi[1] - lo[1], pts = [[0, 0], [dx, 0], [dx, dy], [0, dy]], ids = ['ymin', 'xmax', 'ymax', 'xmin'];
      tp = prism({ outer: { segs: pts.map((p, i) => ({ type: 'line', a: p, b: pts[(i + 1) % 4], id: ids[i] })), circleCcw: true }, holes: [] }, { o: lo, x: [1, 0, 0], y: [0, 1, 0], n: [0, 0, 1] }, 0, hi[2] - lo[2],
        (kind, sg) => (kind === 'start' ? `${f.id}.zmin` : kind === 'end' ? `${f.id}.zmax` : `${f.id}.${sg.id}`));   // i18n-ignore: face names (identifiers)
    } else {
      const ax = 'xyz'.indexOf(f.axis), u = (ax + 1) % 3, v = (ax + 2) % 3, E3 = (k) => [0, 1, 2].map((q) => (q === k ? 1 : 0));
      const cu = (un.min[u] + un.max[u]) / 2, cv = (un.min[v] + un.max[v]) / 2, r = Math.hypot(un.max[u] - un.min[u], un.max[v] - un.min[v]) / 2 + f.margin;
      const org = [0, 0, 0]; org[ax] = lo[ax]; org[u] = cu; org[v] = cv;
      tp = prism({ outer: { segs: [{ type: 'circle', c: [0, 0], r, id: 'side' }], circleCcw: true }, holes: [] }, { o: org, x: E3(u), y: E3(v), n: E3(ax) }, 0, hi[ax] - lo[ax], (kind) => `${f.id}.${kind}`);   // i18n-ignore: face names (identifiers)
    }
    bodies.push({ id: nextId(f), b: homeBody(tp, f.id), box: { min: tp.box.min.slice(), max: tp.box.max.slice() } });
    return {};
  };

  /**
   * Web (0.13 ORS4.28): every open chain of lines and arcs in the sketch is a thin wall. The chain is carried on past both ends by a
   * tangent line, offset to one side or both by the thickness (a line sideways, an arc to a larger or smaller radius about its centre,
   * corners between lines mitred, an arc must meet its neighbour tangentially), closed with square ends, and swept across the body's
   * whole extent along the sketch normal: a strip. The strip less the body falls into shells; the walls are the shells the body closes
   * in (their exact box lies inside the body's box), the rest run out of the part. join: added to the body; else each wall is a body.
   */
  BODY.web = async (f) => {
    if (!bodies.length) fail(t('rib.err.no_body'));
    if (!f.sketch) fail(t('model.bodies.web.no_sketch'));
    const { sk, frame } = sketchOf(ctx, f.sketch);
    const ents = sk.entities.filter((e) => !e.construction && e.type !== 'point');
    if (!ents.length) fail(t('model.bodies.web.curves'));
    const raw = [], rings = [];   // 0.14 MW.384: a circle is a closed thin wall (a ring)
    for (const e of ents) {
      if (e.type === 'circle') rings.push({ ring: true, c: pointXY(sk, e.c), r: e.r });
      else if (e.type === 'line') raw.push({ k: 'l', a: pointXY(sk, e.p1), b: pointXY(sk, e.p2) });
      else if (e.type === 'arc') { const c = pointXY(sk, e.c), s0 = pointXY(sk, e.s), en = pointXY(sk, e.e); raw.push({ k: 'a', a: s0, b: en, c, r: Math.hypot(s0[0] - c[0], s0[1] - c[1]), ccw: true }); }
      else if (WALL_CURVES.includes(e.type)) { const p = curvePiece(sk, e); if (p.ring) rings.push(p); else raw.push(p); }   // 0.15 MW.714
      else if (e.type === 'conic') throw new Refuse('web_curve', { type: e.type });
      else fail(t('model.bodies.web.curves'));
    }
    const sc = Math.max(1, ...raw.flatMap((x) => [Math.hypot(...x.a), Math.hypot(...x.b)])), tol = 1e-6 * sc, near2 = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= tol;
    const deg = (p) => raw.reduce((n, x) => n + (near2(x.a, p) ? 1 : 0) + (near2(x.b, p) ? 1 : 0), 0);
    for (const x of raw) for (const p of [x.a, x.b]) if (deg(p) > 2) fail(t('model.brep_design.path_branches', { at: p.map((v) => +v.toFixed(3)).join(', ') }));
    const flip2 = flipPiece;
    const left = new Set(raw.keys()), chains = [];
    if (!raw.length && !rings.length) fail(t('model.bodies.web.curves'));
    while (left.size) {   // chains, each from a free end (the lower-left one first), else the shape is closed
      const free = [...left].flatMap((i) => [[i, false], [i, true]].filter(([j, r]) => deg(r ? raw[j].b : raw[j].a) === 1));
      if (!free.length) fail(t('model.bodies.web.curves'));
      free.sort((p, q) => { const a = p[1] ? raw[p[0]].b : raw[p[0]].a, b = q[1] ? raw[q[0]].b : raw[q[0]].a; return a[0] - b[0] || a[1] - b[1]; });
      const [i0, r0] = free[0], ch = [r0 ? flip2(raw[i0]) : raw[i0]];
      left.delete(i0);
      for (let again = true; again;) { again = false; const tip = ch[ch.length - 1].b; for (const j of left) { const x = raw[j]; if (near2(x.a, tip) || near2(x.b, tip)) { ch.push(near2(x.a, tip) ? x : flip2(x)); left.delete(j); again = true; break; } } }
      chains.push(ch);
    }
    // the strip's extent along the sketch normal: the exact box of the body (bodies)
    const un = freshBox();
    if (freeStock()) {   // MW.714: its extent from the surface mesh (it cannot be handed back for the exact box)
      for (const e of stock()) {
        const c = await smlibCopy(e);
        try { const p = S.tessellate(c.h, { tol: 0.01 }).mesh.positions; for (let i = 0; i < p.length; i++) { const k = i % 3; un.min[k] = Math.min(un.min[k], p[i]); un.max[k] = Math.max(un.max[k], p[i]); } }
        finally { if (c.made) dispose(K, { engine: 'smlib', h: c.h }); }
      }
    } else for (const e of bodies) { const A = await inNurbs(e); try { const bx = exactBoxOfTopo(nurbsTopo(A.h)); for (let k = 0; k < 3; k++) { un.min[k] = Math.min(un.min[k], bx.min[k]); un.max[k] = Math.max(un.max[k], bx.max[k]); } } finally { if (A.made) dispose(K, { engine: 'nurbs', h: A.h }); } }
    let zlo = Infinity, zhi = -Infinity;
    for (const x of [un.min[0], un.max[0]]) for (const y of [un.min[1], un.max[1]]) for (const z of [un.min[2], un.max[2]]) { const d = V.dot(V.sub([x, y, z], frame.o), frame.n); zlo = Math.min(zlo, d); zhi = Math.max(zhi, d); }
    const Eext = 4 * Math.max(1, V.len(V.sub(un.max, un.min)) + V.len(V.sub(V.mul(V.add(un.max, un.min), 0.5), frame.o)));
    const [dl, dr] = f.side === 'mid' ? [f.t / 2, f.t / 2] : f.side === 'left' ? [f.t, 0] : f.side === 'right' ? [0, f.t] : [f.t, f.t];
    const tang0 = (x, end) => { if (x.k === 's') return curveTangent(x, end); if (x.k === 'l') { const d = [x.b[0] - x.a[0], x.b[1] - x.a[1]], l = Math.hypot(...d); return [d[0] / l, d[1] / l]; } const p = end ? x.b : x.a, w = [p[0] - x.c[0], p[1] - x.c[1]], l = Math.hypot(...w), sg = x.ccw ? 1 : -1; return [-sg * w[1] / l, sg * w[0] / l]; };
    // MW.1478: `tap` null = walls of one thickness; else the drafted walls (web-draft.js). → { pieces, walls, wallFaces }
    const strips = async (tap) => {
    const made = [];
    const pieces = [], walls = [];
    let wallFaces = 0;
    // the strip's height and how far each side has moved out at its two ends
    let za = zlo, zb = zhi, ga = 0, gb = 0;
    if (tap) {
      const margin = Math.min(0.02, tap.edge / (4 * tap.tan));   // past the free edge, never so far that the thin end closes
      if (tap.sg > 0) zb = Math.min(zhi, tap.free + margin); else za = Math.max(zlo, tap.free - margin);
      ga = tap.grow(za); gb = tap.grow(zb);
    }
    const slabOf = (group) => {
      const at = { o: V.add(frame.o, V.mul(frame.n, za)), x: frame.x, y: frame.y, n: frame.n };
      if (!tap) return prism(group, at, 0, zb - za, () => `${f.id}.web`);   // i18n-ignore: a face name (identifier)
      try { return prism(group, at, 0, zb - za, () => `${f.id}.web`, { d0: -ga, d1: -gb }); } catch { return fail(t('model.bodies.web.draft_wide', { a: f.draft })); }   // i18n-ignore: a face name (identifier)
    };
    try {
      for (const ch0 of [...chains, ...rings]) {
        if (!ch0.ring) { const xs = selfCrossing(chainPoints(ch0)); if (xs) fail(t('model.bodies.web.self', { at: xs.map((v) => +v.toFixed(2)).join(', ') })); }
        // 0.15 MW.714: a chain with a spline or an ellipse, or a whole one: its sides are free curves (curveWalls)
        if (freeStock() || ch0.bs || (!ch0.ring && ch0.some((x) => x.k === 's'))) { walls.push(...await curvedWeb(ch0, { frame, dl, dr, zlo: za, zhi: zb, taper: tap ? { ga, gb, a: f.draft } : null, un, Eext, sc, tang0, tag: `${f.id}.slab`, name: () => `${f.id}.web:${wallFaces++}` })); continue; }
        if (ch0.ring) {   // a closed curve: the wall is the ring between two circles, mid: ± t / 2 about the circle; left: inside it; right: outside it
          const rin = ch0.r - dl, rout = ch0.r + dr;
          if (!(rin > 1e-9 * sc)) fail(t('model.bodies.web.radius', { r: +ch0.r.toFixed(3) }));
          const ringSlab = topoToNurbs(slabOf({ outer: { segs: [{ type: 'circle', c: ch0.c, r: rout, id: 'wo' }], circleCcw: true }, holes: dl + dr > 0 ? [{ segs: [{ type: 'circle', c: ch0.c, r: rin, id: 'wi' }], circleCcw: false }] : [] }), 'web'); made.push(ringSlab);   // i18n-ignore: a face name (identifier)
          const diff0 = await cutByStock(ringSlab, () => t('model.bodies.web.inside'));
          made.push(diff0.solid);
          for (const tp of shellTopos(nurbsTopo(diff0.solid))) {
            const bx = exactBoxOfTopo(tp), e0 = 1e-7 * Math.max(1, V.len(V.sub(un.max, un.min)));
            if (bx.min.every((v, k) => v >= un.min[k] - e0) && bx.max.every((v, k) => v <= un.max[k] + e0)) pieces.push(tp);
          }
          continue;
        }
        // carried on past both ends by a tangent line
        const t0 = tang0(ch0[0], false), t1 = tang0(ch0[ch0.length - 1], true), p0 = ch0[0].a, p1 = ch0[ch0.length - 1].b;
        const ch = [{ k: 'l', a: [p0[0] - t0[0] * Eext, p0[1] - t0[1] * Eext], b: p0 }, ...ch0, { k: 'l', a: p1, b: [p1[0] + t1[0] * Eext, p1[1] + t1[1] * Eext] }];
        // the chain offset to its left by d (negative: to its right): the segments with their ends joined
        const offset = (d) => {
          const segs = ch.map((x) => {
            if (x.k === 'l') { const dd = [x.b[0] - x.a[0], x.b[1] - x.a[1]], l = Math.hypot(...dd), n = [-dd[1] / l, dd[0] / l]; return { k: 'l', a: [x.a[0] + n[0] * d, x.a[1] + n[1] * d], b: [x.b[0] + n[0] * d, x.b[1] + n[1] * d] }; }
            const r2 = x.ccw ? x.r - d : x.r + d;
            if (!(r2 > 1e-9 * sc)) throw new Refuse('web_offset');
            const k = r2 / x.r, mv = (p) => [x.c[0] + (p[0] - x.c[0]) * k, x.c[1] + (p[1] - x.c[1]) * k];
            return { ...x, a: mv(x.a), b: mv(x.b), r: r2 };
          });
          for (let i = 0; i + 1 < segs.length; i++) {   // the joint of segment i and i + 1
            const A = segs[i], B = segs[i + 1], ta = tang0(ch[i], true), tb = tang0(ch[i + 1], false), cr = ta[0] * tb[1] - ta[1] * tb[0], dt = ta[0] * tb[0] + ta[1] * tb[1];
            if (Math.abs(cr) < 1e-9 && dt > 0) { B.a = A.b; continue; }   // tangent: the ends already meet
            if (A.k !== 'l' || B.k !== 'l') throw new Refuse('web_corner');
            const da = [A.b[0] - A.a[0], A.b[1] - A.a[1]], db = [B.b[0] - B.a[0], B.b[1] - B.a[1]], den = da[0] * db[1] - da[1] * db[0];
            if (Math.abs(den) < 1e-12) throw new Refuse('web_corner');
            const u = ((B.a[0] - A.a[0]) * db[1] - (B.a[1] - A.a[1]) * db[0]) / den, m = [A.a[0] + da[0] * u, A.a[1] + da[1] * u];
            A.b = m; B.a = m;
          }
          return segs;
        };
        const L = offset(dl), R = offset(-dr).reverse().map((x) => (x.k === 'l' ? { k: 'l', a: x.b, b: x.a } : { ...x, a: x.b, b: x.a, ccw: !x.ccw }));
        const loop = [...L, { k: 'l', a: L[L.length - 1].b, b: R[0].a }, ...R, { k: 'l', a: R[R.length - 1].b, b: L[0].a }];
        const mid = (x) => { const a0 = Math.atan2(x.a[1] - x.c[1], x.a[0] - x.c[0]), a1 = Math.atan2(x.b[1] - x.c[1], x.b[0] - x.c[0]), sw = x.ccw ? wrap(a1 - a0) : -wrap(a0 - a1), am = a0 + sw / 2; return [x.c[0] + x.r * Math.cos(am), x.c[1] + x.r * Math.sin(am)]; };
        const pts = loop.flatMap((x) => (x.k === 'l' ? [x.a] : [x.a, mid(x)]));
        let area = 0;
        for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; area += p[0] * q[1] - q[0] * p[1]; }
        const oriented = area < 0 ? loop.slice().reverse().map((x) => (x.k === 'l' ? { k: 'l', a: x.b, b: x.a } : { ...x, a: x.b, b: x.a, ccw: !x.ccw })) : loop;
        const segs2 = oriented.map((x, i) => (x.k === 'l' ? { type: 'line', a: x.a, b: x.b, id: 'w' + i } : { type: 'arc', a: x.a, b: x.b, c: x.c, r: x.r, mid: mid(x), id: 'w' + i }));
        const slab = topoToNurbs(slabOf({ outer: { segs: segs2, circleCcw: true }, holes: [] }), 'web'); made.push(slab);   // i18n-ignore: a face name (identifier)
        const diff = await cutByStock(slab, () => t('model.bodies.web.inside'));
        made.push(diff.solid);
        for (const tp of shellTopos(nurbsTopo(diff.solid))) {
          const bx = exactBoxOfTopo(tp), e0 = 1e-7 * Math.max(1, V.len(V.sub(un.max, un.min)));
          if (bx.min.every((v, k) => v >= un.min[k] - e0) && bx.max.every((v, k) => v <= un.max[k] + e0)) pieces.push(tp);
        }
      }
    } finally { for (const h of made) dispose(K, { engine: 'nurbs', h }); }
    return { pieces, walls, wallFaces };
    };
    let out = await strips(null);
    if (f.draft > 0 && (out.pieces.length || out.walls.length)) {
      // the walls' extent along the normal, from the walls of one thickness
      let lo = Infinity, hi = -Infinity;
      const see = (x, y, z) => { const d = V.dot(V.sub([x, y, z], frame.o), frame.n); lo = Math.min(lo, d); hi = Math.max(hi, d); };
      for (const tp of out.pieces) for (const q of tp.vertices) see(...q);
      for (const w of out.walls) { const p = S.tessellate(w.h, { tol: 0.01 }).mesh.positions; for (let i = 0; i < p.length; i += 3) see(p[i], p[i + 1], p[i + 2]); }
      for (const w of out.walls) dispose(K, { engine: w.engine, h: w.h });
      const cmw = stockCentroid();
      if (!cmw) throw new Refuse('rib_centroid');
      const tap = webTaper(f, dl + dr, lo, hi, V.dot(V.sub(cmw, frame.o), frame.n));
      if (tap.max !== undefined) fail(t('model.bodies.web.draft_zero', { a: f.draft, t: +(dl + dr).toFixed(3), max: tap.max }));
      out = await strips(tap);
    }
    const { pieces, walls, wallFaces } = out;
    if (!pieces.length && !walls.length) fail(t('model.bodies.web.open'));
    let n = wallFaces;
    const named = pieces.map((tp) => ({ ...tp, faces: tp.faces.map((fc) => ({ ...fc, name: `${f.id}.web:${n++}` })) }));   // i18n-ignore: a face name (identifier)
    if (f.join) return { tools: [...walls, ...named.map((topo) => ({ topo, op: 'add' }))], count: named.length + walls.length };
    unfocus();
    for (const tl of walls) newBody(f, tl);
    for (const topo of named) newBody(f, { topo, engine: 'nurbs' });
    return { count: named.length + walls.length };
  };

  /**
   * 0.15 MW.714: one web wall along splines and ellipses (lines and arcs may join them tangentially), or a ring along a whole
   * ellipse or closed spline. A side at distance 0 is the sketch's own curve; an offset side is a cubic fitted to the true
   * offset within WEB_FIT mm (an offset of an ellipse or a spline is not itself one). A bend tighter than the offset is refused.
   * The walls kept are the shells the body closes in, as for every web. → tools.
   */
  const WEB_FIT = 1e-5;
  async function curvedWeb(ch0, { frame, dl: dl0, dr: dr0, zlo, zhi, un, Eext, sc, tang0, tag, name, taper = null }) {
    // MW.1478: a drafted wall is ruled between its outlines at the two ends of the strip
    const outlines = (dl, dr) => {
    const aside = (x, d) => {
      if (d === 0) return x;
      for (const [u0, u1] of SPL.spans(x.bs)) for (let i = 0; i <= 64; i++) {
        const kv = SPL.curvatureAt(x.bs, u0 + (u1 - u0) * i / 64);
        if (kv * d > 0 && Math.abs(d) >= 1 / Math.abs(kv) - 1e-9) fail(t('model.bodies.web.bend', { r: +(1 / Math.abs(kv)).toFixed(2) }));
      }
      let fit;
      try { fit = SPL.offsetFit(x.bs, d, WEB_FIT).curve; } catch { fail(t('model.bodies.web.fit')); }
      const [lo, hi] = SPL.domain(fit);
      return fit.periodic ? { ring: true, bs: fit } : { k: 's', a: SPL.pointAt(fit, lo), b: SPL.pointAt(fit, hi), bs: fit };
    };
    let loop, outer;
    if (ch0.ring && !ch0.bs) {   // a circle: its two sides are circles
      if (!(ch0.r - dl > 1e-9 * sc)) fail(t('model.bodies.web.radius', { r: +ch0.r.toFixed(3) }));
      const [cx, cy] = ch0.c;
      loop = [ch0.r + dr, ...(dl + dr > 0 ? [ch0.r - dl] : [])].flatMap((r) => [1, -1].map((u) => arcAsCurve({ a: [cx + u * r, cy], b: [cx - u * r, cy], c: [cx, cy], r, ccw: true })));
      outer = 2;
    } else if (ch0.ring) {
      const q = SPL.tessellate(ch0.bs, 32);
      let area = 0;
      for (let i = 0; i + 1 < q.length; i++) area += q[i][0] * q[i + 1][1] - q[i + 1][0] * q[i][1];
      const ccw = area > 0, sides = [aside(ch0, ccw ? -dr : dr), aside(ch0, ccw ? dl : -dl)].map((c) => ringHalves(c.bs));
      for (const h of sides) { const xs = selfCrossing(chainPoints(h), true); if (xs) fail(t('model.bodies.web.cross')); }
      loop = sides.flat();
      outer = sides[0].length;
    } else {
      const t0 = tang0(ch0[0], false), t1 = tang0(ch0[ch0.length - 1], true), p0 = ch0[0].a, p1 = ch0[ch0.length - 1].b;
      const ch = [{ k: 'l', a: [p0[0] - t0[0] * Eext, p0[1] - t0[1] * Eext], b: p0 }, ...ch0, { k: 'l', a: p1, b: [p1[0] + t1[0] * Eext, p1[1] + t1[1] * Eext] }];
      const offset = (d) => {
        const segs = ch.map((x) => {
          if (x.k === 'l') { const u = tang0(x, false), nx = -u[1] * d, ny = u[0] * d; return { k: 'l', a: [x.a[0] + nx, x.a[1] + ny], b: [x.b[0] + nx, x.b[1] + ny] }; }
          if (x.k === 's') return aside(x, d);
          const r2 = x.ccw ? x.r - d : x.r + d;
          if (!(r2 > 1e-9 * sc)) fail(t('model.bodies.web.bend', { r: +x.r.toFixed(2) }));
          const kk = r2 / x.r, mv = (p) => [x.c[0] + (p[0] - x.c[0]) * kk, x.c[1] + (p[1] - x.c[1]) * kk];
          return arcAsCurve({ ...x, a: mv(x.a), b: mv(x.b), r: r2 });
        });
        for (let i = 0; i + 1 < segs.length; i++) {
          const A = segs[i], B = segs[i + 1], ta = tang0(ch[i], true), tb = tang0(ch[i + 1], false), cr = ta[0] * tb[1] - ta[1] * tb[0];
          if (Math.abs(cr) < 1e-6 && ta[0] * tb[0] + ta[1] * tb[1] > 0) {   // tangent: the ends meet; make them one point
            if (B.k === 'l') B.a = A.b; else if (A.k === 'l') A.b = B.a;
            continue;
          }
          if (A.k !== 'l' || B.k !== 'l') fail(t('model.bodies.web.corner'));
          const da = [A.b[0] - A.a[0], A.b[1] - A.a[1]], db = [B.b[0] - B.a[0], B.b[1] - B.a[1]], den = da[0] * db[1] - da[1] * db[0];
          if (Math.abs(den) < 1e-12) fail(t('model.bodies.web.corner'));
          const u = ((B.a[0] - A.a[0]) * db[1] - (B.a[1] - A.a[1]) * db[0]) / den, m = [A.a[0] + da[0] * u, A.a[1] + da[1] * u];
          A.b = m; B.a = m;
        }
        return segs;
      };
      const L = offset(dl), R = offset(-dr).reverse().map(flipPiece);
      loop = [...L, { k: 'l', a: L[L.length - 1].b, b: R[0].a }, ...R, { k: 'l', a: R[R.length - 1].b, b: L[0].a }];
      if (selfCrossing(chainPoints(loop), true)) fail(t('model.bodies.web.cross'));
    }
    return { loop, outer };
    };
    const at = (z) => (p) => V.add(V.toWorld(frame, p[0], p[1]), V.mul(frame.n, z));
    const W = at(zlo);
    let loop, solid = null;
    if (!taper) loop = outlines(dl0, dr0).loop;
    else {
      // words name the curve: where it starts
      const where = (ch0.ring ? (ch0.c || SPL.pointAt(ch0.bs, SPL.domain(ch0.bs)[0])) : ch0[0].a).map((v) => +v.toFixed(2)).join(', ');
      const sorry = () => fail(t('model.bodies.web.draft_offset', { a: taper.a, at: where }));
      const ends = [taper.ga, taper.gb].map((g) => { try { return outlines(dl0 + g, dr0 + g); } catch (e) { if (e instanceof Refuse) throw e; return sorry(); } });
      loop = ends[0].loop;
      solid = () => {
        const loftOf = (from, to) => S.feature('loft', null, { sections: ends.map((e, i) => e.loop.slice(from, to).map((x) => engineCurve(x, at(i ? zhi : zlo)))), degree: 1, name: tag }, { measure: false }).solid;
        try {
          const n = ends[0].outer;
          if (n === undefined || n >= loop.length) return loftOf(0);
          const big = loftOf(0, n), hole = loftOf(n);
          try { return S.boolean(big, hole, 'subtract', SBOOL).solid; } finally { for (const h of [big, hole]) dispose(K, { engine: 'smlib', h }); }
        } catch { return sorry(); }
      };
    }
    const line = loop.filter((x) => x.k === 's').flatMap((x) => chainPoints([x], 16));
    return curveWalls({ solid, profile: loop.map((x) => engineCurve(x, W)), dir: frame.n, height: zhi - zlo, tag, empty: () => t('model.bodies.web.inside'), name,
      keep: (tp) => tp.vertices.every((q) => q.every((v, k) => v >= un.min[k] - 0.02 && v <= un.max[k] + 0.02)),   // its corners (tp.box takes a whole circle for an arc)
      pick: (shells) => shells.filter(({ h }) => {
        // the shell's own extent, from its surface mesh (vertices alone miss a curved side's bulge)
        const p = S.tessellate(h, { tol: 0.01 }).mesh.positions, e0 = 0.02;
        for (let i = 0; i < p.length; i++) if (p[i] < un.min[i % 3] - e0 || p[i] > un.max[i % 3] + e0) return false;
        return true;
      }),
      along: line.flatMap((p) => [W(p), V.add(W(p), V.mul(frame.n, zhi - zlo))]) });
  }

  /**
   * Cells (0.13 ORS4.28): the chosen body (or every body) cut by every plane in turn (a base or reference plane, a flat face, a fixed
   * plane); each cell the planes cut out is a body of its own, '<body>@<cells>#<n>', n = 1 + sum of 2^(k-1) over the planes k on whose
   * NEGATIVE side the cell lies (the plane's normal points to its positive side). Each cut is the exact half-space Common / Cut of the
   * Split, so the cells share their cut faces and their volumes add up to the body's. Cut faces: '<cells>.cut:<k>' + '@<cells>#<n>'.
   */
  BODY.cells = async (f) => {
    unfocus();
    if (!bodies.length) fail(t('model.brep_bodies.split.no_bodies'));
    if (f.planes.length < 2) fail(t('model.bodies.cells.pick_planes'));
    const planes = f.planes.map((ref) => { const pl = planeOf(ref), n = V.norm(pl.n); if (!n.every(Number.isFinite) || !pl.o.every(Number.isFinite)) fail(t('model.brep_bodies.split.tool_bad')); return { o: pl.o, n }; });
    const scope = f.body ? [entryOf(f.body, 'body')] : bodies.slice();
    let crossed = 0;
    for (const e of scope) {
      const A = await inNurbs(e), temp = [];
      let cells = [{ h: A.h, code: 0, own: false }];
      try {
        for (const [k, pl] of planes.entries()) {
          const fr = V.frameFor(pl.n, pl.o), bb = e.box, centre = V.mul(V.add(bb.min, bb.max), 0.5);
          const big = 2 * V.len(V.sub(bb.max, bb.min)) + 2 * Math.abs(V.dot(V.sub(centre, fr.o), pl.n)) + 1;
          const on = V.add(centre, V.mul(pl.n, -V.dot(V.sub(centre, fr.o), pl.n))), o = V.sub(V.sub(on, V.mul(fr.x, big)), V.mul(fr.y, big));
          const sq = [[0, 0], [2 * big, 0], [2 * big, 2 * big], [0, 2 * big]].map((p, i, a) => ({ type: 'line', a: p, b: a[(i + 1) % 4], id: 's' + i }));
          const tool = topoToNurbs(prism({ outer: { segs: sq, circleCcw: true }, holes: [] }, { o, x: fr.x, y: fr.y, n: fr.n }, 0, big, () => `${f.id}.cut:${k + 1}`), 'cut');   // i18n-ignore: a face name (identifier)
          temp.push(tool);
          const next = [];
          for (const c of cells) {
            const half = (op) => { try { return E.boolean(c.h, tool, op, { require: 'exact', display: false }); } catch (x) { if (emptyBool(x)) return null; throw x; } };
            const pos = half('intersect'), neg = half('subtract'), v0 = E.measure(c.h).volume;
            const hasPos = !!pos && pos.volume > tiny(v0), hasNeg = !!neg && neg.volume > tiny(v0);
            if (hasPos && hasNeg) { next.push({ h: pos.solid, code: c.code, own: true }, { h: neg.solid, code: c.code | (1 << k), own: true }); if (c.own) dispose(K, { engine: 'nurbs', h: c.h }); }
            else { if (pos) dispose(K, { engine: 'nurbs', h: pos.solid }); if (neg) dispose(K, { engine: 'nurbs', h: neg.solid }); next.push({ ...c, code: hasNeg && !hasPos ? c.code | (1 << k) : c.code }); }
          }
          cells = next;
        }
        if (cells.length < 2) continue;   // no plane crosses this body: it stays as it is
        crossed++;
        cells.sort((a, b) => a.code - b.code);
        const out = cells.map((c) => ({ id: `${e.id}@${f.id}#${c.code + 1}`, h: renamed(c.h, (nm) => `${nm}@${f.id}#${c.code + 1}`, 'cell') }));
        bodies.splice(bodies.indexOf(e), 1, ...out.map((x) => ({ id: x.id, b: { engine: 'nurbs', h: x.h }, box: boxOfNurbs(x.h) })));
        if (!protect.has(e.b.h)) drop(e.b);
      } finally { for (const c of cells) if (c.own) dispose(K, { engine: 'nurbs', h: c.h }); for (const h of temp) dispose(K, { engine: 'nurbs', h }); if (A.made) dispose(K, { engine: 'nurbs', h: A.h }); }
    }
    if (!crossed) fail(f.body ? t('model.brep_bodies.split.no_cross_body', { body: BD.bodyLabel(part, f.body) }) : t('model.brep_bodies.split.no_cross'));
    return { count: crossed };
  };

  /**
   * 0.15: which of the exact pieces are closed off by the surfaces. The cells found from triangles (boundaryfill.js fillMesh)
   * say so: a piece whose inner point lies in none is open, and pieces in the same cell (nothing real between them) are joined.
   * A cell no piece answers for, or a join the exact kernel cannot make: the mesh kernel builds the part.
   */
  async function closedPieces(f, raw, scope, planes, sheets, bool, read, temp) {
    const M = await K.manifold(), made = [], T = (m) => (made.push(m), m);
    try {
      const solids = [];
      for (const e of scope) {
        const A = await inNurbs(e);
        try {
          const m = E.tessellate(A.h, { tol: 0.01 }).mesh, mesh = new M.Mesh({ numProp: 3, vertProperties: Float32Array.from(m.positions), triVerts: Uint32Array.from(m.indices) });
          mesh.merge();
          solids.push(T(new M.Manifold(mesh)));
        } finally { if (A.made) dispose(K, { engine: 'nurbs', h: A.h }); }
      }
      const cells = fillMesh(M, solids, planes, T, sheets), groups = cells.map(() => []);
      for (const p of raw) {
        const at = interiorPoint(p.positions, p.indices), k = cells.findIndex((c) => insideMesh(at, c.positions, c.indices));
        if (k >= 0) groups[k].push(p);
      }
      if (groups.some((g) => !g.length)) throw new Fallback(f.id, 'fill_surface');
      return groups.map((g) => {
        if (g.length === 1) return g[0];
        const h = g.slice(1).reduce((a, p) => bool(a, p.h, 'union'), g[0].h), box = freshBox();
        for (const p of g) for (let k = 0; k < 3; k++) { box.min[k] = Math.min(box.min[k], p.box.min[k]); box.max[k] = Math.max(box.max[k], p.box.max[k]); }
        return read(h, box);
      });
    } catch (e) {
      if (e instanceof Fallback || e instanceof FeatureError) throw e;
      throw new Fallback(f.id, 'fill_surface');
    } finally { for (const m of made) { try { m.delete(); } catch { /* gone */ } } }
  }

  /**
   * Boundary fill (0.15, boundaryfill.js): the box round the picked bodies less each of them, cut by every plane, taken apart into
   * its separate solids; those that reach the box are open to the outside. A kept cell is a body of its own ('<id>' for cell 1,
   * '<id>:<n>' after), its faces suffixed '@<id>#<n>'; the bodies that enclose it stay.
   */
  BODY.boundaryfill = async (f) => {
    unfocus();
    const refs = f.surfaces || [];
    if (!bodies.length && !refs.length) fail(t('model.bodies.fill.no_body'));
    const scope = f.bodies.length ? f.bodies.map((id) => entryOf(id, 'body')) : bodies.slice();
    const planes = f.planes.map((ref) => { const pl = planeOf(ref), n = V.norm(pl.n); if (!n.every(Number.isFinite) || !pl.o.every(Number.isFinite)) fail(t('model.brep_bodies.split.tool_bad')); return { o: pl.o, n }; });
    // 0.15: surfaces. Flat and cylindrical ones cut with their true planes and cylinders; which spaces are closed is found from the
    // surfaces' triangles (below), so a surface that stops short leaves its space open. Any other shape: the mesh kernel.
    let sheets = null;
    if (refs.length) {
      sheets = fillSheets(part, refs, 0.02);
      if (sheets.missing) fail(t('model.bodies.fill.surface_gone', { names: sheets.missing.join(', ') }));
      if (sheets.shapes.some((s) => !s) || !K.manifold) throw new Fallback(f.id, 'fill_surface');
    }
    const cylinders = [], same = (a, b) => V.len(V.sub(a, b)) <= 1e-7;
    for (const s of sheets ? sheets.shapes : []) {
      if (s.kind === 'plane') { if (!planes.some((q) => V.len(V.cross(q.n, s.n)) <= 1e-9 && Math.abs(V.dot(V.sub(s.o, q.o), q.n)) <= 1e-7)) planes.push({ o: s.o, n: s.n }); continue; }
      if (!cylinders.some((c) => Math.abs(c.r - s.r) <= 1e-7 && V.len(V.cross(c.z, s.z)) <= 1e-9 && same(V.cross(V.sub(s.o, c.o), c.z), [0, 0, 0]))) cylinders.push(s);
    }
    const bx = freshBox(), temp = [];
    for (const e of scope) for (let k = 0; k < 3; k++) { bx.min[k] = Math.min(bx.min[k], e.box.min[k]); bx.max[k] = Math.max(bx.max[k], e.box.max[k]); }
    if (sheets) for (let k = 0; k < 3; k++) { bx.min[k] = Math.min(bx.min[k], sheets.box.min[k]); bx.max[k] = Math.max(bx.max[k], sheets.box.max[k]); }
    const margin = fillMargin(bx.min, bx.max), min = bx.min.map((x) => x - margin), max = bx.max.map((x) => x + margin);
    const block = (frame, w, h, depth, tag) => {
      const sq = [[0, 0], [w, 0], [w, h], [0, h]].map((p, i, a) => ({ type: 'line', a: p, b: a[(i + 1) % 4], id: 's' + i }));
      const s = topoToNurbs(prism({ outer: { segs: sq, circleCcw: true }, holes: [] }, frame, 0, depth, () => tag), 'fill');   // i18n-ignore: a face name (identifier)
      temp.push(s);
      return s;
    };
    const bool = (a, b, op) => {
      try {
        const r = E.boolean(a, b, op, { require: 'exact', display: false });
        temp.push(r.solid);
        return r.volume > 1e-9 * (max[0] - min[0]) * (max[1] - min[1]) * (max[2] - min[2]) ? r.solid : null;
      } catch (x) { if (emptyBool(x)) return null; throw x; }
    };
    try {
      let space = block({ o: min, x: [1, 0, 0], y: [0, 1, 0], n: [0, 0, 1] }, max[0] - min[0], max[1] - min[1], max[2] - min[2], `${f.id}.box`);
      for (const e of scope) { const A = await inNurbs(e); if (A.made) temp.push(A.h); space = space && bool(space, A.h, 'subtract'); }
      let parts = space ? [space] : [];
      for (const [k, pl] of planes.entries()) {
        const fr = V.frameFor(pl.n, pl.o), centre = V.mul(V.add(min, max), 0.5);
        const big = 2 * V.len(V.sub(max, min)) + 2 * Math.abs(V.dot(V.sub(centre, fr.o), pl.n)) + 1;
        const on = V.add(centre, V.mul(pl.n, -V.dot(V.sub(centre, fr.o), pl.n))), o = V.sub(V.sub(on, V.mul(fr.x, big)), V.mul(fr.y, big));
        const half = block({ o, x: fr.x, y: fr.y, n: fr.n }, 2 * big, 2 * big, big, `${f.id}.cut:${k + 1}`);
        parts = parts.flatMap((p) => [bool(p, half, 'intersect'), bool(p, half, 'subtract')].filter(Boolean));
      }
      for (const [k, c] of cylinders.entries()) {
        const centre = V.mul(V.add(min, max), 0.5), long = V.len(V.sub(max, min)) + 1;
        const mid = V.add(c.o, V.mul(c.z, V.dot(V.sub(centre, c.o), c.z))), fr = V.frameFor(c.z, V.sub(mid, V.mul(c.z, long)));
        const tool = topoToNurbs(prism({ outer: { segs: [{ type: 'circle', c: [0, 0], r: c.r, id: 'c' }], circleCcw: true }, holes: [] }, { o: V.sub(mid, V.mul(c.z, long)), x: fr.x, y: fr.y, n: fr.n }, 0, 2 * long, () => `${f.id}.round:${k + 1}`), 'fill');
        temp.push(tool);
        parts = parts.flatMap((p) => [bool(p, tool, 'intersect'), bool(p, tool, 'subtract')].filter(Boolean));
      }
      const tol = Math.min(0.02, Math.max(0.002, 1e-4 * V.len(V.sub(max, min))));
      const read = (h, box) => { const m = E.tessellate(h, { tol }).mesh; return { h, positions: Float64Array.from(m.positions), indices: Uint32Array.from(m.indices), volume: E.measure(h).volume, box }; };
      let raw = [];
      for (const p of parts) {
        for (const piece of sidePieces(nurbsTopo(p), E.tessellate(p, { tol }).mesh)) {
          if (reachesBox(piece.box, min, max)) continue;
          const h = topoToNurbs(piece.tp, 'cell');
          temp.push(h);
          raw.push(read(h, piece.box));
        }
      }
      if (sheets) raw = await closedPieces(f, raw, scope, planes.slice(0, f.planes.length), sheets, bool, read, temp);
      const found = matchKept(raw, f.keep), info = fillInfo(found);
      if (!found.cells.length) fail(t('model.bodies.fill.nothing'));
      for (const c of found.cells.filter((x) => x.n !== null).sort((a, b) => a.n - b.n)) {
        const h = renamed(c.h, (nm) => `${nm}@${f.id}#${c.n}`, 'cell');
        bodies.push({ id: c.n === 1 ? f.id : `${f.id}:${c.n}`, b: { engine: 'nurbs', h }, box: boxOfNurbs(h) });
      }
      return { info, ...(found.lost.length ? { warning: t('model.bodies.fill.lost', { cells: found.lost.join(', ') }) } : {}) };
    } finally { for (const h of temp) dispose(K, { engine: 'nurbs', h }); }
  };

  /**
   * Panels from a body (0.14 MW.427): the chosen block is peeled into boards, one step at a time. A step names a flat face of what is
   * left of the block by its outward direction and position (the nearest face in that direction), and cuts the board between
   * set-back and set-back + thickness off it with two half-space cuts (the Split's exact Common / Cut); what is left goes on to the
   * next step. Boards are '<body>@<panels>#<n>' (n = the step's number), what is left at the end '#0' (kept only on request). A step
   * whose face is gone, or that reaches past the block, is broken: the others still build. The sizes of a board (length, width,
   * thickness) are measured from its corners, for the cut list.
   */
  BODY.panels = async (f) => {
    unfocus();
    if (!bodies.length) fail(t('model.brep_bodies.split.no_bodies'));
    if (!f.body) fail(t('model.bodies.panels.pick_body'));
    if (!f.steps.some((s) => !s.skip)) fail(t('model.bodies.panels.no_steps'));
    const e = entryOf(f.body, 'body');
    const A = await inNurbs(e), made = [], boards = [], broken = [], out = [];
    let cur = A.h;
    const halfSpace = (n, p, tag) => {   // the half-space n.x >= p, as a big prism standing on its plane
      const fr = V.frameFor(n, V.mul(n, p)), bb = e.box, centre = V.mul(V.add(bb.min, bb.max), 0.5);
      const big = 2 * V.len(V.sub(bb.max, bb.min)) + 2 * Math.abs(V.dot(V.sub(centre, fr.o), n)) + 1;
      const on = V.add(centre, V.mul(n, -V.dot(V.sub(centre, fr.o), n))), o = V.sub(V.sub(on, V.mul(fr.x, big)), V.mul(fr.y, big));
      const sq = [[0, 0], [2 * big, 0], [2 * big, 2 * big], [0, 2 * big]].map((q, i, a) => ({ type: 'line', a: q, b: a[(i + 1) % 4], id: 's' + i }));
      return made[made.push(topoToNurbs(prism({ outer: { segs: sq, circleCcw: true }, holes: [] }, { o, x: fr.x, y: fr.y, n: fr.n }, 0, big, () => tag), 'cut')) - 1];
    };
    const bool = (a, b, op) => { try { const r = E.boolean(a, b, op, { require: 'exact', display: false }); made.push(r.solid); return r; } catch (x) { if (emptyBool(x)) return null; throw x; } };
    const sizeOf = (h, dn, vol) => {   // length >= width across the board (the smallest rectangle round its corners), thickness along dn
      const tp = nurbsTopo(h), vs = tp.vertices, fr = V.frameFor(dn, [0, 0, 0]);
      const dd = vs.map((v) => V.dot(v, dn)), th = Math.max(...dd) - Math.min(...dd);
      const pts = vs.map((v) => [V.dot(v, fr.x), V.dot(v, fr.y)]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
      const hull = [];
      for (const side of [0, 1]) { const st = hull.length; for (const q of side ? pts.slice().reverse() : pts) { while (hull.length >= st + 2 && cr(hull[hull.length - 2], hull[hull.length - 1], q) <= 1e-12) hull.pop(); hull.push(q); } hull.pop(); }
      let best = null;
      for (let i = 0; i < hull.length; i++) {
        const a = hull[i], b = hull[(i + 1) % hull.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (!(L > 0)) continue;
        const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], w = [-u[1], u[0]];
        const us = hull.map((q) => q[0] * u[0] + q[1] * u[1]), ws = hull.map((q) => q[0] * w[0] + q[1] * w[1]);
        const l = Math.max(...us) - Math.min(...us), wd = Math.max(...ws) - Math.min(...ws);
        if (!best || l * wd < best.l * best.w - 1e-9) best = { l, w: wd };
      }
      const [len, wid] = best ? [Math.max(best.l, best.w), Math.min(best.l, best.w)] : [0, 0];
      return { len, wid, t: th, area: th > 0 ? vol / th : 0, curved: tp.edges.some((x) => x.c && x.c.kind !== 'line') };
    };
    try {
      for (const st of f.steps) {
        if (st.skip) continue;
        if (!cur) { broken.push({ n: st.n, why: 'nothing_left' }); continue; }
        const dn = V.norm(st.dir);
        let best = null;
        for (const fc of nurbsTopo(cur).faces) {   // the face of what is left: outward direction first, then the nearest position
          if (!fc.s || fc.s.kind !== 'plane') continue;
          const no = V.mul(fc.s.n, fc.out < 0 ? -1 : 1);
          if (V.dot(no, dn) < 1 - 1e-6) continue;
          const p = V.dot(fc.s.o, dn), gap = st.d === null ? -p : Math.abs(p - st.d);   // d null: the outermost face that way
          if (!best || gap < best.gap - 1e-9) best = { p, gap };
        }
        if (!best) { broken.push({ n: st.n, why: 'no_face' }); continue; }
        const th = st.t ?? f.t, sb = st.setback || 0, v0 = E.measure(cur).volume;
        const toolLo = halfSpace(dn, best.p - sb - th, `${f.id}.cut:${st.n}`);   // i18n-ignore: a face name (identifier)
        const lo = bool(cur, toolLo, 'intersect'), rest = lo ? bool(cur, toolLo, 'subtract') : null;
        if (!lo || !(lo.volume > tiny(v0))) { broken.push({ n: st.n, why: 'beyond' }); continue; }
        let slice = lo;
        if (sb > 0) {
          slice = bool(lo.solid, halfSpace(dn, best.p - sb, `${f.id}.set:${st.n}`), 'subtract');   // i18n-ignore: a face name (identifier)
          if (!slice || !(slice.volume > tiny(v0))) { broken.push({ n: st.n, why: 'beyond' }); continue; }
        }
        const size = sizeOf(slice.solid, dn, slice.volume);
        const id = `${e.id}@${f.id}#${st.n}`;
        boards.push({ id, n: st.n, ...size, volume: slice.volume });
        out.push({ id, h: renamed(slice.solid, (nm) => `${nm}@${f.id}#${st.n}`, 'panel') });
        cur = rest && rest.volume > tiny(v0) ? rest.solid : null;
      }
      if (!out.length) fail(t('model.bodies.panels.none_built'));
      if (f.keepInside && cur) out.push({ id: `${e.id}@${f.id}#0`, h: renamed(cur, (nm) => `${nm}@${f.id}#0`, 'inside') });
      bodies.splice(bodies.indexOf(e), 1, ...out.map((x) => ({ id: x.id, b: { engine: 'nurbs', h: x.h }, box: boxOfNurbs(x.h) })));
      if (!protect.has(e.b.h)) drop(e.b);
    } catch (x) { for (const o of out) dispose(K, { engine: 'nurbs', h: o.h }); throw x; }
    finally { for (const h of made) dispose(K, { engine: 'nurbs', h }); if (A.made) dispose(K, { engine: 'nurbs', h: A.h }); }
    const why = (b) => t('model.bodies.panels.broken_' + b.why, { name: f.steps.find((s) => s.n === b.n)?.name || t('model.bodies.panel_n', { i: f.steps.findIndex((s) => s.n === b.n) + 1 }) });
    return { count: boards.length, boards, ...(broken.length ? { broken, warning: broken.map(why).join(' ') } : {}) };
  };

  // ---------------------------------------------------------------- Slide-in pocket (0.15 MW.735)
  /** The way out of a Slide-in pocket, a unit vector: a flat face's outward normal, a straight edge, a round face's axis or an axis. */
  function wayOut(f) {
    const d = f.dir;
    let v = null;
    if (d.kind === 'face') {
      for (const bd of liveBodies()) { const fc = resolveFace(rows(bd), d.face); if (!fc) continue; v = fc.row.type === 'plane' ? fc.row.n : (fc.row.type === 'cylinder' && fc.row.axis ? fc.row.axis.d : null); break; }
    } else if (d.kind === 'edge') {
      for (const bd of liveBodies()) { const e = resolveEdge(rows(bd), d.edge); if (!e) continue; const x = e.row; v = x.type === 'line' ? V.sub(x.b, x.a) : x.type === 'circle' && x.circ ? x.circ.n : null; break; }
    } else v = resolveDir(d, ctx).d;
    if (!v || !(V.len(v) > 1e-12)) fail(t('model.bodies.pocket.not_straight'));
    return V.mul(V.norm(v), f.flip ? -1 : 1);
  }
  BODY.slidepocket = async (f) => {
    unfocus();
    if (!bodies.length) fail(t('model.bodies.pocket.no_bodies'));
    if (!f.target) fail(t('model.bodies.pocket.pick_target'));
    if (!f.tools.length) fail(t('model.bodies.pocket.pick_tools'));
    if (f.tools.includes(f.target)) fail(t('model.bodies.pocket.target_is_tool'));
    const tgt = entryOf(f.target, 'target'), tls = f.tools.map((id) => entryOf(id, 'tool'));
    const d = wayOut(f);
    const A = await inNurbs(tgt), made = A.made ? [A.h] : [], warns = [];
    const meshOf = (h, box) => {   // the fine tessellation the outline is taken from; a coarser one when the engine cannot close the finer
      const size = V.len(V.sub(box.max, box.min));
      for (const k of [1e-3, 2e-3, 5e-3]) { const chord = Math.max(1e-4, k * size); try { return { ...E.tessellate(h, { tol: chord }).mesh, chord }; } catch { /* try coarser */ } }
      const chord = Math.max(1e-4, 1e-2 * size);
      return { ...E.tessellate(h, { tol: chord }).mesh, chord };
    };
    const cornersMax = (b) => { let hi = -Infinity; for (const x of [b.min[0], b.max[0]]) for (const y of [b.min[1], b.max[1]]) for (const z of [b.min[2], b.max[2]]) hi = Math.max(hi, V.dot([x, y, z], d)); return hi; };
    const step = (a, b, op) => {
      try { const r = E.boolean(a, b, op, { require: 'exact', display: false }); made.push(r.solid); return r.solid; }
      catch (x) { if (emptyBool(x)) return null; fail(t('model.bodies.pocket.cut_failed', { why: x && x.message ? x.message : String(x) })); }
    };
    let cur = A.h, fitErr = 0, straight = false, k = 0;
    try {
      const v0 = E.measure(cur).volume, far = cornersMax(tgt.box);
      for (const tl of tls) {
        const B = await inNurbs(tl);
        if (B.made) made.push(B.h);
        const word = BD.bodyLabel(part, tl.id), mesh = meshOf(B.h, tl.box), mid = V.mul(V.add(tl.box.min, tl.box.max), 0.5);
        let lo = Infinity, hi = -Infinity;
        for (let i = 0; i < mesh.positions.length; i += 3) { const s = mesh.positions[i] * d[0] + mesh.positions[i + 1] * d[1] + mesh.positions[i + 2] * d[2]; lo = Math.min(lo, s); hi = Math.max(hi, s); }
        const frame = V.frameFor(d, mid);
        const got = pocketRegions(mesh, frame, f.gap, mesh.chord);
        if (!got) fail(t('model.bodies.pocket.outline', { body: word }));
        fitErr = Math.max(fitErr, got.fitErr); straight ||= got.polygon;
        const prismOf = (region, from, to) => {
          const o = V.add(frame.o, V.mul(d, from - V.dot(frame.o, d)));
          const h = topoToNurbs(prism({ outer: region, holes: [] }, { o, x: frame.x, y: frame.y, n: d }, 0, to - from, () => `${f.id}.pocket:${k++}`), 'pocket');   // i18n-ignore: a face name (identifier)
          made.push(h); return h;
        };
        // does the body, with its gap, touch the target at all?
        const reach = Math.max(f.gap, 1e-3);
        if (!got.regions.some((r) => step(cur, prismOf(r, lo - reach, hi + reach), 'intersect'))) fail(t('model.bodies.pocket.no_touch', { body: word, target: BD.bodyLabel(part, f.target) }));
        const fit = f.back === 'fitted';
        const from = fit ? (lo + hi) / 2 : lo - f.gap, to = Math.max(far, hi + f.gap) + 1;
        for (const r of got.regions) { cur = step(cur, prismOf(r, from, to), 'subtract'); if (!cur) fail(t('model.bodies.pocket.cut_all')); }
        if (fit) {
          const T2 = renamed(B.h, (n) => `${n}@${f.id}`, 'tool'); made.push(T2);
          cur = step(cur, T2, 'subtract'); if (!cur) fail(t('model.bodies.pocket.cut_all'));
          if (backTooWide(mesh, frame, lo, hi)) warns.push(t('model.bodies.pocket.use_flat', { body: word }));
        }
      }
      const v1 = E.measure(cur).volume;
      if (!(v1 > tiny(v0))) fail(t('model.bodies.pocket.cut_all'));
      if (v0 - v1 <= 1e-9 * v0) warns.push(t('model.bodies.pocket.nothing'));
      if (straight) warns.push(t('model.bodies.pocket.polygon'));
      for (const h of made) if (h !== cur) dispose(K, { engine: 'nurbs', h });
      put(tgt, cur);
      const mid0 = V.mul(V.add(tls[0].box.min, tls[0].box.max), 0.5);
      return { count: tls.length, pocket: { d, o: V.add(mid0, V.mul(d, far - V.dot(mid0, d))), fitErr }, ...(warns.length ? { warning: warns.join(' ') } : {}) };
    } catch (e) { for (const h of made) dispose(K, { engine: 'nurbs', h }); throw e; }
  };

  /** A body as weld-joints.js reads it: its triangles, and its flat faces with their straight edges. */
  async function weldBody(e, sheets = false) {   // sheets (MW.1521, projections): each face's exact surface too
    let A;
    try { A = await inNurbs(e); } catch (x) {
      // MW.1521: a free-form sheet has no plain topology to hand over; a projection weld only reads its faces
      if (!sheets || !(x instanceof Refuse) || x.why !== 'no_topology') throw x;
      A = { h: (await K.reg.transfer(e.b.h, 'nurbs', { prefer: ['krn.nurbs'] })).solid, made: true };
    }
    const bd = { engine: 'nurbs', h: A.h };
    try {
      const size = V.len(V.sub(e.box.max, e.box.min));
      let mesh = null;
      for (const k of [1e-3, 2e-3, 5e-3, 1e-2]) { try { mesh = E.tessellate(A.h, { tol: Math.max(1e-4, k * size) }).mesh; break; } catch (x) { if (k === 1e-2) throw x; } }
      const R = rows(bd), P = mesh.positions, I = mesh.indices;
      const faces = R.faces.map((x) => ({ name: A.made ? pcName(x.name) : x.name, flat: x.row.type === 'plane', n: x.row.type === 'plane' ? V.norm(x.row.n) : null, o: x.row.o, tris: [], edges: [] }));
      const at = new Map(R.faces.map((x, k) => [x, k])), tris = [];
      for (let k = 0; k < mesh.triFace.length; k++) {
        const tri = [0, 1, 2].map((j) => { const v = I[3 * k + j]; return [P[3 * v], P[3 * v + 1], P[3 * v + 2]]; });
        tris.push(tri);
        if (mesh.triFace[k] >= 0 && faces[mesh.triFace[k]]) faces[mesh.triFace[k]].tris.push(tri);
      }
      for (const ed of R.edges) if (ed.row.type === 'line') for (const fc of ed.of) if (fc) faces[at.get(fc)].edges.push([ed.row.a, ed.row.b]);
      // 0.16: every edge of a flat face as a curve (lines and arcs), for the openings a plug or slot weld fills
      for (const ed of R.edges) {
        const r = ed.row, on = ed.of.filter(Boolean);
        if (on.length < 2 || on[0] === on[1]) continue;
        let c = null;
        if (r.type === 'line') c = { type: 'line', a: r.a, b: r.b };
        else if (r.type === 'circle' && r.circ) {
          const o = r.circ.c, turn = (p, q) => { const u = V.norm(V.sub(p, o)), v = V.norm(V.sub(q, o)); return Math.atan2(V.len(V.cross(u, v)), V.dot(u, v)); };
          const closed = r.closed || V.len(V.sub(r.a, r.b)) <= 1e-6, rad = r.circ.r ?? V.len(V.sub(r.a, o));
          c = { type: 'arc', a: r.a, b: closed ? r.a : r.b, c: o, r: rad, sweep: closed ? 2 * Math.PI : turn(r.a, r.at) + turn(r.at, r.b) };
        }
        for (const fc of on) if (faces[at.get(fc)].flat) (faces[at.get(fc)].curves ??= []).push(c || { type: 'other', a: r.a, b: r.b });
      }
      // 0.16: cylinder faces, for the laps of rolled sheets (seam welds)
      R.faces.forEach((x, k) => {
        const F = faces[k], row = x.row;
        if (row.type !== 'cylinder' || !row.axis || !F.tris.length) return;
        const d = V.norm(row.axis.d), radial = (p) => { const w = V.sub(p, row.axis.o); return V.sub(w, V.mul(d, V.dot(w, d))); };
        const onAxis = (p) => V.len(radial(p)) <= 1e-3;
        let turn = 0;   // out of the solid, away from the axis or towards it
        const mids = F.tris.map((t) => V.mul(V.add(V.add(t[0], t[1]), t[2]), 1 / 3));
        F.tris.forEach((t, i) => { turn += V.dot(V.cross(V.sub(t[1], t[0]), V.sub(t[2], t[0])), radial(mids[i])); });
        const round = { o: row.axis.o, d, r: row.r, out: turn > 0, circles: [], lines: [], mid: mids[0], area: row.area, plain: true };
        for (const ed of R.edges) {
          if (!ed.of.includes(x) || (ed.of[0] === x && ed.of[1] === x)) continue;
          const e = ed.row;
          if (e.type === 'line' && V.len(V.cross(V.sub(e.b, e.a), d)) <= 1e-6 * V.len(V.sub(e.b, e.a))) round.lines.push(e.a);
          else if (e.type === 'circle' && e.circ && V.len(V.cross(V.norm(e.circ.n), d)) <= 1e-6 && onAxis(e.circ.c)) round.circles.push(e.circ.c);
          else round.plain = false;
        }
        F.round = round;
      });
      const full = (n) => (A.made ? pcName(n) : n);
      const edgeRows = R.edges.map((x) => ({ ...x, faces: x.faces.map(full), of: x.of.map((y) => y && { ...y, name: full(y.name), aka: y.aka.map(full) }) }));   // picked edges are found by name
      if (sheets) {
        const doc = E.exportSolid(A.h, { as: ['krn.nurbs'] })['krn.nurbs'].doc, items = new Map(doc.items.map((it) => [it.id, it]));
        R.faces.forEach((x, k) => {
          const F = faces[k], row = x.row;
          F.o = row.o; if (row.type === 'sphere') F.ball = { c: row.c, r: row.r };
          F.surf = items.get(doc.solids[0].faces[k])?.surface || null;
        });
      }
      return { id: e.id, faces, tris, edgeRows };
    } finally { if (A.made) dispose(K, { engine: 'nurbs', h: A.h }); }
  }
  /**
   * Weld (0.15): fillet and edge weld beads on the straight joints between bodies (weld-joints.js), each bead or tack a body
   * of its own, never joined to the parts. Worked out again at every rebuild, so the beads follow the parts.
   */
  BODY.weld = async (f) => {   // f.seam (0.16): seam welds along lapped sheets
    unfocus();
    if (f.along) return weldAlong(f);   // MW.1690: a free bead along sketch curves
    const real = bodies.filter((e) => e.b && !BD.isWeldBody(part, e.id) && !BD.isReferenceBody(part, e.id));
    const picked = f.bodies.length ? f.bodies.map((id) => entryOf(id, 'body')).filter((e) => real.includes(e)) : real;
    // 0.16: plug, slot and stud welds; beads along picked edges. Both can work on one body.
    const plugging = f.plug === true, picking = f.picked === true;
    if (picked.length < (plugging || picking ? 1 : 2)) fail(t('model.bodies.weld.need'));
    // 0.16: projection welds under the points of a sketch, on the overlaps; no beads on the other joints
    const projecting = f.projections === true;
    let points = null, sketchFrame = null;
    if (projecting) {
      if (f.projShape === 'ring' && !(f.projRing < f.projDiameter / 2)) fail(t('model.bodies.weld.proj_ring_wide'));
      if (f.projShape === 'oval' && !(f.projLength >= f.projWidth)) fail(t('model.bodies.weld.proj_oval_short'));
      if (!f.projSketch) fail(t('model.bodies.weld.proj_no_sketch'));
      const { sk, frame } = sketchOf(ctx, f.projSketch);
      sketchFrame = frame;
      points = loosePoints(sk).filter((p) => !p.construction).map((p) => V.toWorld(frame, p.x, p.y));   // the places the Hole step takes
      if (!points.length) fail(t('model.bodies.weld.proj_no_points'));
    }
    if (real.length > WELD_MAX_BODIES) fail(t('model.bodies.weld.too_many', { n: WELD_MAX_BODIES }));
    const made = new Map();
    for (const e of real) made.set(e, await weldBody(e, projecting));
    // 0.16: how each bead's surface is drawn, by body id (the view only; the geometry is the same with and without)
    const process = f.surface !== false ? f.process || '' : '', surfaces = {};
    const surface = (bead) => { if (bead) surfaces[bodies[bodies.length - 1].id] = bead; };
    const drawn = () => (Object.keys(surfaces).length ? { surfaces } : {});
    if (plugging) return weldPlugs(f, picked.map((e) => made.get(e)), [...made.values()]);
    const spotting = f.spots === true;   // 0.16: a row of spot welds where sheets lap; no beads on the other joints
    const seaming = f.seam === true;   // 0.16: a seam weld strip inside lapped sheets; no beads on the other joints either
    if (spotting && f.spotBy !== 'count' && !(f.spotPitch >= f.spotDiameter)) fail(t('model.bodies.weld.spot_pitch_short'));
    const flaring = !spotting && !seaming && f.flare === true;   // 0.16 MW.1313: the grooves beside round faces only
    const found = picking ? pickedJoints(f, [...made.values()]) : findJoints(picked.map((e) => made.get(e)), { gap: f.gap, leg: f.leg, width: f.width, height: f.height, covers: [...made.values()], laps: spotting || seaming || projecting, round: seaming || projecting, ...(flaring ? { flares: true, fill: f.flareFill } : {}) });
    if (flaring) found.joints = found.joints.filter((J) => J.kind === 'flarebevel' || J.kind === 'flarev');
    if (spotting || seaming) found.joints.sort((a, b) => (b.kind === 'lap') - (a.kind === 'lap'));
    const off = new Set(f.off), list = [];
    if (projecting) {   // the ticks are on whole overlaps (two faces), not on their edges
      const laps = overlaps(found.joints), byBody = new Map([...made.values()].map((b) => [b.id, b]));
      // MW.1521: faces that lie on each other with no straight edge (discs, domes, cones, free-form sheets)
      laps.push(...sheetOverlaps(picked.map((e) => made.get(e)), { gap: f.gap, skip: new Set(laps.map((o) => o.key)) }));
      for (const o of laps) list.push({ key: o.key, kind: 'lap', overlap: true, ...(o.round ? { round: true } : {}), bodies: o.bodies, length: 0, on: !off.has(o.key) });
      const size = { shape: f.projShape, diameter: f.projDiameter, ringWidth: f.projRing, length: f.projLength, width: f.projWidth, turn: f.projTurn, into: f.projInto };
      const got = placeProjections(points, laps.filter((o) => !off.has(o.key)), byBody, size, { frame: sketchFrame, gap: f.gap, covers: [...made.values()] });
      got.welds.forEach((w, i) => {
        const topo = projectionTopo(w, size, (kind, n) => `${f.id}.weld${i + 1}:${kind}${n === null ? '' : n}`);
        const id = nextId(f), of = list.find((J) => J.key === w.key);
        if (of) (of.made ??= []).push(id);
        bodies.push({ id, b: homeBody(topo, f.id), box: { min: topo.box.min.slice(), max: topo.box.max.slice() } });
        const oval = size.shape === 'oval';
        surface(roundAxis(process, w.o, w.n, oval ? size.length : size.diameter, w.x, oval ? size.width : size.diameter));
      });
      const place = new Map(orderJoints(list, f.order).map((J, i) => [J.key, i + 1]));
      for (const J of list) J.n = place.get(J.key) ?? null;
      const warn = [...(laps.length ? [] : [t('model.bodies.weld.proj_no_lap', { gap: f.gap })]), ...(found.capped || got.capped ? [t('model.bodies.weld.capped')] : []), ...(got.deep ? [t('model.bodies.weld.proj_deep', { n: WELD_SPOT_MAX_DEPTH })] : [])];
      return { weld: { joints: list, beads: got.welds.length, total: 0, projections: got.welds.length, leftOut: { off: got.off, crowded: got.crowded, blocked: got.blocked, ...(got.bent ? { bent: got.bent } : {}) }, ...drawn() }, ...(warn.length ? { warning: warn.join(' ') } : {}) };
    }
    const seam = { seams: 0, off: 0, crowded: 0, blocked: 0, deep: false }, seamed = [];
    const spot = { spots: 0, off: 0, crowded: 0, blocked: 0, deep: false }, placed = [], byId = new Map([...made.values()].map((b) => [b.id, b]));
    if (f.stitch === true && !(f.stitchPitch >= f.stitchLength)) fail(t('model.bodies.weld.pitch_short'));
    const sides = f.stitch === true && f.stitchSides === 'staggered', paired = f.stitch === true ? pairSides(found.joints, picked.map((e) => made.get(e))) : null;
    let beads = 0, welds = 0, total = 0, capped = found.capped, fillCut = false;
    const passes = !spotting && !seaming && !flaring && f.passes > 1 ? f.passes : 1;
    // `made`: the bodies of each listed joint (a joint that stops being made is kept on screen, weld-kept.js)
    let from = bodies.length, last = null;
    const tally = () => { if (last) last.made = bodies.slice(from).map((e) => e.id); from = bodies.length; };
    for (const J of found.joints) {
      const on = !off.has(J.key);
      tally();
      list.push(last = { key: J.key, kind: J.kind, bodies: J.bodies, length: J.length, on, ...(picking ? { pick: J.pick } : {}), ...(J.kind === 'lap' ? { side: J.stretches[0].inward.map((x) => -x) } : {}), ...(J.round ? { round: true, ...(J.stretches[0].place ? { place: J.stretches[0].place } : {}) } : {}), ...(flaring ? { fill: J.stretches[0].fill } : {}) });   // side: the way the lap's edge faces
      if (!on) continue;
      if (flaring) {   // the two sides of one bar share their rhythm; staggered shifts the second
        const both = found.joints.filter((x) => x.pair === J.pair), all = both.flatMap((x) => x.stretches);
        const origin = Math.min(...all.map((s) => s.t0)), end = Math.max(...all.map((s) => s.t1)), shift = both[0] !== J && f.stitch === true && f.stitchSides === 'staggered' ? f.stitchPitch / 2 : 0;
        for (const s of J.stretches) {
          fillCut ||= s.cut;
          for (const [from, to] of f.stitch === true ? stitchSpans(s.t0, s.t1, f.stitchLength, f.stitchPitch, shift, origin, end, WELD_MAX_BEADS - beads + 1) : f.tacks ? tackSpans(s.t1 - s.t0, f.tackLength, f.pitch) : [[0, s.t1 - s.t0]]) {
            if (beads >= WELD_MAX_BEADS) { capped = true; break; }
            const k = beads + 1, topo = flareTopo(s, from, to, (kind, i) => `${f.id}.weld${k}:${kind}${i === null ? '' : i}`);
            bodies.push({ id: nextId(f), b: homeBody(topo, f.id), box: { min: topo.box.min.slice(), max: topo.box.max.slice() } });
            surface(flareAxis(process, s, from, to));
            beads++; welds++; total += to - from;
          }
        }
        continue;
      }
      if (seaming) {
        if (J.kind !== 'lap') continue;
        const size = { width: f.seamWidth, inset: f.seamInset, show: f.seamShow, into: f.seamInto };
        const got = seamSpans(J, byId, size, { covers: [...made.values()], placed: seamed, most: WELD_MAX_BEADS - beads });
        for (const key of ['off', 'crowded', 'blocked']) seam[key] += got[key];
        seam.deep ||= got.deep; capped ||= got.capped;
        for (const run of got.runs) {
          const k = beads + 1, topo = seamTopo(run, size, (kind, i) => `${f.id}.weld${k}:${kind}${i === null ? '' : i}`);
          bodies.push({ id: nextId(f), b: homeBody(topo, f.id), box: { min: topo.box.min.slice(), max: topo.box.max.slice() } });
          surface(seamAxis(process, run, size));
          beads++; seam.seams++; total += run.to - run.from;
        }
        continue;
      }
      if (spotting) {
        if (J.kind !== 'lap') continue;
        const got = placeSpots(J, byId, { diameter: f.spotDiameter, inset: f.spotInset, by: f.spotBy, pitch: f.spotPitch, count: f.spotCount }, { covers: [...made.values()], placed, most: WELD_MAX_BEADS - beads });
        for (const key of ['off', 'crowded', 'blocked']) spot[key] += got[key];
        spot.deep ||= got.deep; capped ||= got.capped;
        for (const s of got.spots) {
          const k = beads + 1, topo = spotTopo(s, f.spotDiameter, (kind) => `${f.id}.weld${k}:${kind}`);
          bodies.push({ id: nextId(f), b: homeBody(topo, f.id), box: { min: topo.box.min.slice(), max: topo.box.max.slice() } });
          surface(roundAxis(process, s.at, s.n, f.spotDiameter));
          beads++; spot.spots++;
        }
        continue;
      }
      const jr = J.stretches.length ? [Math.min(...J.stretches.map((s) => s.t0)), Math.max(...J.stretches.map((s) => s.t1))] : [0, 0];
      const pr = paired?.get(J.key), origin = pr ? pr.origin : jr[0], shift = pr && pr.side === 1 && sides ? f.stitchPitch / 2 : 0;
      for (const s of J.stretches) {
        const L = s.t1 - s.t0;
        for (const [from, to] of f.stitch === true ? stitchSpans(s.t0, s.t1, f.stitchLength, f.stitchPitch, shift, origin, jr[1], WELD_MAX_BEADS - beads + 1) : f.tacks ? tackSpans(L, f.tackLength, f.pitch) : [[0, L]]) {
          const n = s.kind === 'fillet' ? passes : 1;   // 0.16: a fillet's passes are bodies of their own, the root first
          if (beads + n > WELD_MAX_BEADS) { capped = true; break; }   // a weld is made whole or not at all
          const k = welds + 1;
          for (let p = 1; p <= n; p++) {
            const topo = beadTopo(s, from, to, f, (kind, i) => `${f.id}.weld${k}${n > 1 ? 'p' + p : ''}:${kind}${i === null ? '' : i}`, p, n);
            bodies.push({ id: nextId(f), b: homeBody(topo, f.id), box: { min: topo.box.min.slice(), max: topo.box.max.slice() } });
            surface(beadAxis(process, s, from, to, f, p, n));
            beads++;
          }
          welds++; total += to - from;
        }
      }
    }
    tally();
    const place = new Map(orderJoints(list, f.order).map((J, i) => [J.key, i + 1]));   // the beads are built as found; only the list says the order
    for (const J of list) J.n = place.get(J.key) ?? null;
    const warn = [...(found.joints.length || picking ? [] : [t(flaring ? 'model.bodies.weld.flare_none' : 'model.bodies.weld.none', { gap: f.gap })]), ...(fillCut ? [t('model.bodies.weld.flare_cut')] : []), ...(capped ? [passes > 1 ? t('model.bodies.weld.capped_passes', { n: passes }) : t('model.bodies.weld.capped')] : []),
      ...((spotting || seaming) && found.joints.length && !found.joints.some((J) => J.kind === 'lap') ? [t(seaming ? 'model.bodies.weld.seam_no_lap' : 'model.bodies.weld.no_lap', { gap: f.gap })] : []),
      ...(spot.deep ? [t('model.bodies.weld.spot_deep', { n: WELD_SPOT_MAX_DEPTH })] : []),
      ...(seam.deep ? [t('model.bodies.weld.seam_deep', { n: WELD_SPOT_MAX_DEPTH })] : []),
      ...(found.missing?.length ? [t('model.bodies.weld.pick_missing', { n: found.missing.length })] : []),
      ...(picking && !f.picks.length ? [t('model.bodies.weld.pick_none')] : [])];
    return { weld: { joints: list, beads, total, ...(picking ? { missing: found.missing } : {}), ...(flaring ? { flares: welds } : {}), ...(fillCut ? { fillCut } : {}), ...(passes > 1 ? { passes, welds, onePass: list.some((J) => J.on && J.kind === 'edge') } : {}), ...drawn(), ...(spotting ? { spots: spot.spots, leftOut: { off: spot.off, crowded: spot.crowded, blocked: spot.blocked } } : {}), ...(seaming ? { seams: seam.seams, leftOut: { off: seam.off, crowded: seam.crowded, blocked: seam.blocked } } : {}) }, ...(warn.length ? { warning: warn.join(' ') } : {}) };
  };

  /**
   * 0.16 MW.1690: Weld with Bead: Along a path: a bead swept along sketch curves, tied to no joint and no face (weld-path.js).
   * No other body is asked for. A chain the section cannot follow is refused alone; the others are built.
   */
  async function weldAlong(f) {
    if (f.stitch === true && !(f.stitchPitch >= f.stitchLength)) fail(t('model.bodies.weld.pitch_short'));
    const { curves, lost } = WP.pathCurves(f.along, (sid) => weldSketch(sid));
    const { chains, branched } = WP.chains(curves);
    const sec = WP.section({ shape: f.alongShape, d: f.alongD, leg: f.leg, turn: f.alongTurn });
    const off = new Set(f.off), list = [], tight = [];
    let beads = 0, total = 0, capped = false;
    for (const c of chains) {
      const on = !off.has(c.key), J = { key: c.key, kind: 'path', bodies: [], length: c.length, on, ids: c.curves.map((x) => x.id), sketch: c.curves[0].sketch };
      if (!on) { list.push(J); continue; }
      const spans = WP.weldSpans(f, c.length, WELD_MAX_BEADS - beads + 1), made = [];
      let bad = false;
      for (const [from, to] of spans) {
        if (beads >= WELD_MAX_BEADS) { capped = true; break; }
        const whole = from <= 0 && to >= c.length * (1 - 1e-9), closed = c.closed && whole;
        const pieces = whole ? c.pieces : WP.cutPieces(c.pieces, from, to);
        let tube;
        try { tube = WP.tube(pieces, c.normal, sec, closed); } catch (e) { if (!(e instanceof SF.SweepProblem)) throw e; bad = true; break; }
        if (tube.bad) { bad = true; break; }
        await inSmlib();
        const k = beads + 1;
        let solid = null;
        try { solid = sweptSection(tube, sec, closed, `${f.id}.weld${k}`); } catch (e) { if (e && e.code === 'krn.err.handle') throw e; bad = true; break; }
        const tool = smlibTool(solid, 'new', (nm) => `${f.id}.weld${k}:${/\.start$/.test(nm) ? 'start' : /\.end$/.test(nm) ? 'end' : 'side' + nm.replace(/\D/g, '')}`);   // i18n-ignore: face names (identifiers)
        const id = nextId(f);
        bodies.push({ id, b: { engine: 'smlib', h: solid }, box: { min: tool.box.min.slice(), max: tool.box.max.slice() } });
        made.push(id); beads++; total += to - from;
      }
      // a chain is welded whole or not at all
      if (bad) { tight.push(c.key); for (const id of made) { const i = bodies.findIndex((e) => e.id === id); drop(bodies[i].b); bodies.splice(i, 1); beads--; } total -= spans.slice(0, made.length).reduce((m, [a, b]) => m + b - a, 0); J.refused = 'tight'; }
      else J.made = made;
      list.push(J);
    }
    for (const c of branched) list.push({ key: c.key, kind: 'path', bodies: [], length: c.length, on: true, refused: 'branch', ids: [c.id], sketch: c.sketch });
    const place = new Map(orderJoints(list, f.order).map((J, i) => [J.key, i + 1]));
    for (const J of list) J.n = place.get(J.key) ?? null;
    return { weld: { joints: list, beads, total, along: true, curves: curves.map((c) => ({ key: c.key, sketch: c.sketch, id: c.id, length: c.length })), missing: [] }, ...WP.weldWarning(t, wa, f, { curves, lost, tight, branched, capped }) };
  }
  /** A sketch as weld-path.js reads it, when it is there and built. */
  function weldSketch(sid) {
    const g = ctx.part.features.find((x) => x.id === sid), r = g && ctx.results.get(sid);
    if (!g || r?.status !== 'ok') return null;
    if (g.type === 'sketch3d') { const sk = r.sketch3d || g.sketch3d; return sk ? { sk, space: true } : null; }
    return g.type === 'sketch' && ctx.frames.get(sid) ? sketchOf(ctx, sid) : null;
  }
  /** The exact solid of a section swept along a tube's frames (weld-path.js): straight pieces extruded, arcs revolved, the rest skinned, then joined. */
  function sweptSection(tube, sec, closed, name) {
    const { frames, put, U, up } = tube, p0 = frames.first.p;
    const curves = sec.round ? [{ kind: 'circle', c: p0, x: U, y: up, r: sec.round }] : sec.pts.map((q, i) => ({ kind: 'line', a: put(q), b: put(sec.pts[(i + 1) % sec.pts.length]) }));
    const stations = frames.runs.flatMap((r) => r.pieces);
    const section = (b, st) => curves.map((c) => {
      const at = (X) => SF.place(frames, b, st, X), c2 = b.start || b.end ? SF.asNurbs(c) : c;
      if (c2.kind === 'line') return { kind: 'line', a: at(c2.a), b: at(c2.b) };
      if (c2.kind === 'nurbs') return { ...c2, cps: c2.cps.map(at) };
      const o = at(c2.c), dir = (v) => V.norm(V.sub(at(V.add(c2.c, v)), o));
      return { ...c2, c: o, x: dir(c2.x), y: dir(c2.y) };
    });
    const turned = (v, n, a) => V.add(V.add(V.mul(v, Math.cos(a)), V.mul(V.cross(n, v), Math.sin(a))), V.mul(n, V.dot(n, v) * (1 - Math.cos(a))));
    const piece = (b, k) => {
      const first = b.stations[0], last = b.stations[b.stations.length - 1], tag = `${name}p${k}`;
      if (!b.start && !b.end) {
        if (b.piece.kind === 'line' && V.len(V.sub(first.u, last.u)) < 1e-9) return S.feature('extrude', null, { profile: section(b, first), direction: first.t, distance: b.len, name: tag }, { measure: false }).solid;
        if (b.piece.kind === 'arc' && V.len(V.sub(turned(first.u, V.norm(b.piece.n), b.piece.sweep), last.u)) < 1e-7) return S.feature('revolve', null, { profile: section(b, first), base: b.piece.c, axis: V.norm(b.piece.n), angle: b.piece.sweep, name: tag }, { measure: false }).solid;
      }
      return S.feature('loft', null, { sections: b.stations.map((st) => section(b, st)), degree: b.stations.length >= 4 ? 3 : 1, name: tag }, { measure: false }).solid;
    };
    let solid = null;
    try {
      stations.forEach((b, k) => {
        const one = piece(b, k);
        if (!solid) { solid = one; return; }
        try { const u = S.boolean(solid, one, 'union', SBOOL); dispose(K, { engine: 'smlib', h: solid }); solid = u.solid; } finally { dispose(K, { engine: 'smlib', h: one }); }
      });
    } catch (e) { if (solid) dispose(K, { engine: 'smlib', h: solid }); throw e; }
    return solid;
  }

  /** 0.16: Weld with Bead: Plug and slot: one bead filling each ticked opening, and studs at the points of a sketch. */
  function weldPlugs(f, scope, all) {
    const off = new Set(f.off), list = [], openings = findOpenings(scope, { gap: f.gap, covers: all });
    let beads = 0, capped = openings.capped;
    const leftOut = { off: 0, blocked: 0 };
    const process = f.surface !== false ? f.process || '' : '', surfaces = {};
    const add = (J, topoFor, round) => {
      list.push(J);
      if (!J.on) return;
      if (beads >= WELD_MAX_BEADS) { capped = true; return; }
      const k = ++beads, topo = topoFor((kind, i) => `${f.id}.weld${k}:${kind}${i === null || i === undefined ? '' : i}`), id = nextId(f);
      bodies.push({ id, b: homeBody(topo, f.id), box: { min: topo.box.min.slice(), max: topo.box.max.slice() } });
      J.made = [id];
      const bead = round && roundAxis(process, ...round);
      if (bead) surfaces[id] = bead;
    };
    for (const o of openings.list) {
      if (o.blocked) { leftOut.blocked++; continue; }
      add({ key: o.key, kind: o.kind, bodies: o.bodies, length: 0, on: !off.has(o.key), ...(o.kind === 'slot' ? { width: o.width, slot: o.length } : { diameter: o.diameter }) }, (name) => openingTopo(o, f.plugDepth || 0, name), [o.c, o.up, o.kind === 'slot' ? o.length : o.diameter, o.x, o.kind === 'slot' ? o.width : o.diameter]);
    }
    if (f.studSketch) {
      const { sk, frame } = sketchOf(ctx, f.studSketch);
      const points = loosePoints(sk).filter((p) => !p.construction).map((p) => ({ id: p.id, p: V.toWorld(frame, p.x, p.y) }));
      if (!points.length) fail(t('model.bodies.weld.stud_no_points'));
      const got = studPlaces(all, points, { diameter: f.studDiameter, length: f.studLength });
      leftOut.off += got.off; leftOut.blocked += got.blocked;
      for (const s of got.at) {
        const key = `stud|${f.studSketch}|${s.id}`;
        add({ key, kind: 'stud', bodies: [s.body, s.body], length: 0, on: !off.has(key), diameter: f.studDiameter, stud: f.studLength }, (name) => studTopo(s, f.studDiameter, f.studLength, name), [s.p, s.n, f.studDiameter]);
      }
    }
    const place = new Map(orderJoints(list, f.order).map((J, i) => [J.key, i + 1]));
    for (const J of list) J.n = place.get(J.key) ?? null;
    const warn = [...(list.length || f.studSketch ? [] : [t('model.bodies.weld.plug_none', { gap: f.gap })]), ...(capped ? [t('model.bodies.weld.capped')] : [])];
    return { weld: { joints: list, beads, total: 0, plugs: beads, leftOut, ...(Object.keys(surfaces).length ? { surfaces } : {}) }, ...(warn.length ? { warning: warn.join(' ') } : {}) };
  }

  /**
   * 0.16: the joints of Bead: Along picked edges, one per pick, read by the same loop that welds found joints. A pick is an
   * edge of a body, found again by its name, or a line of a sketch. `missing`: the picks that give nothing now.
   */
  function pickedJoints(f, all) {
    const joints = [], missing = [], seen = new Map(), byId = new Map(all.map((b) => [b.id, b]));
    f.picks.forEach((p, i) => {
      let ends = null, key = null;
      if (p.sketch) {
        const sk = ctx.frames.get(p.sketch) && ctx.part.features.find((g) => g.id === p.sketch)?.sketch, line = sk && sk.entities.find((x) => x.id === p.line && x.type === 'line');
        if (line) { const { frame } = sketchOf(ctx, p.sketch), at = (id) => V.toWorld(frame, ...pointXY(sk, id)); ends = [at(line.p1), at(line.p2)]; }
        key = `pick|sketch|${p.sketch}|${p.line}`;
      } else {
        const bd = byId.get(p.body), e = bd && resolveEdge({ edges: bd.edgeRows }, p.edge);
        if (e && e.row.type === 'line') ends = [e.row.a, e.row.b];
        key = `pick|edge|${p.body}|${p.edge.faces.join('&')}`;
      }
      const n = (seen.get(key) || 0) + 1;
      seen.set(key, n);
      if (n > 1) key += `|${n}`;
      const got = ends && pickedStretches(all, ends[0], ends[1], { gap: f.gap, leg: f.leg });
      if (!got) { missing.push({ pick: i, key, why: ends ? 'face' : 'gone' }); return; }
      joints.push({ key, kind: got.kind, bodies: got.bodies, stretches: got.stretches, length: got.stretches.reduce((m, s) => m + s.t1 - s.t0, 0), pick: i });
    });
    return { joints, missing, capped: false };
  }

  BODY.removebody = async (f) => {
    unfocus();
    if (!f.bodies.length) fail(t('model.bodies.remove.pick_bodies'));
    const es = f.bodies.map((id) => entryOf(id, 'body'));
    for (const e of es) { bodies.splice(bodies.indexOf(e), 1); if (!protect.has(e.b.h)) drop(e.b); }
    return { count: es.length };
  };

  /**
   * 0.16 MW.1207: Separate bodies. Each named body (none named = every body but weld beads and shape-locked ones) whose solid is in
   * several pieces becomes one body per piece: its closed shells grouped so that a void stays with the shell around it (sidePieces).
   * Largest volume first; equal ones by box center x, then y, then z. Ids '<body>@<separate>#1', '#2' …; faces keep their names (a face is
   * in one piece only), unlike Split, which suffixes them. A body in one piece keeps its own id and solid. Pieces that touch along an
   * edge or at a point share an edge in the topology, so they are ONE shell: one body.
   */
  BODY.separate = async (f) => {
    unfocus();
    if (!bodies.length) fail(t('model.bodies.separate.no_bodies'));
    const named = f.bodies.length > 0;
    if (named) for (const id of f.bodies) if (BD.isShapeLocked(part, id)) fail(t('bodies.locked.why', { name: BD.bodyLabel(part, id) }));
    const scope = named ? f.bodies.map((id) => entryOf(id, 'body')) : bodies.filter((e) => !BD.isWeldBody(part, e.id) && !BD.isShapeLocked(part, e.id));
    let made = 0, split = 0;
    for (const e of scope) {
      const A = await inNurbs(e);
      try {
        const tp = nurbsTopo(A.h), size = Math.max(1, V.len(V.sub(e.box.max, e.box.min)));
        if (tp.faces.length < 2) continue;
        const pieces = sidePieces(tp, E.tessellate(A.h, { tol: 1e-3 * size }).mesh);
        if (pieces.length < 2) continue;
        if (pieces.length > BD.SEPARATE_MAX_PIECES) fail(t('model.bodies.separate.too_many', { name: BD.bodyLabel(part, e.id), n: pieces.length, max: BD.SEPARATE_MAX_PIECES }));
        const eps = 1e-6 * size, mid = (p) => V.mul(V.add(p.box.min, p.box.max), 0.5);
        const order = pieces.map((p) => ({ ...p, c: mid(p) })).sort((a, b) => {
          if (Math.abs(a.vol - b.vol) > 1e-6 * Math.max(Math.abs(a.vol), Math.abs(b.vol), 1e-300)) return b.vol - a.vol;
          for (const k of [0, 1, 2]) if (Math.abs(a.c[k] - b.c[k]) > eps) return a.c[k] - b.c[k];
          return 0;
        });
        // a face keeps its name; one face of the sketch that the lumps share (a name found in two pieces) is told apart as Split does: '<name>@<step>#<piece>'
        const seen = new Map();
        for (const p of order) for (const nm of new Set(p.tp.faces.map((fc) => fc.name))) seen.set(nm, (seen.get(nm) || 0) + 1);
        const out = order.map((p, k) => {
          const sfx = (nm) => (seen.get(nm) > 1 ? `${nm}@${f.id}#${k + 1}` : nm);
          const tp = { ...p.tp, faces: p.tp.faces.map(({ aka, ...fc }) => ({ ...fc, name: sfx(fc.name), ...(aka && aka.length ? { aka: aka.map(sfx) } : {}) })) };
          return { id: `${e.id}@${f.id}#${k + 1}`, b: { engine: 'nurbs', h: topoToNurbs(tp, 'piece') }, box: p.box };
        });
        bodies.splice(bodies.indexOf(e), 1, ...out);
        if (!protect.has(e.b.h)) drop(e.b);
        made += out.length; split++;
      } finally { if (A.made) dispose(K, { engine: 'nurbs', h: A.h }); }
    }
    if (!split) return { count: 0, warning: t('model.bodies.separate.none') };
    return { count: made };
  };

  /**
   * 0.15: one body's whole solid offset by d (mm) in the smlib engine, as a NEW solid: { h, box }. The body is not changed.
   * A shape the kernel cannot offset (no result, a face lost or turned over, a result that cuts through itself) is a feature
   * error in words, so the part stays as it was.
   */
  /** MW.1443: the height direction a sideways offset keeps: a world axis, a flat face's normal, a round face's or a reference
   *  axis, or an edge; read again at every build, so it follows the model. null = every face is offset. */
  function heightOf(s) {
    if (!s) return null;
    if (s.axis) return { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[s.axis];
    const r = s.ref;
    let v = null;
    if (r.kind === 'face') {
      for (const bd of liveBodies()) { const fc = resolveFace(rows(bd), r.face); if (!fc) continue; v = fc.row.type === 'plane' ? fc.row.n : (fc.row.axis ? fc.row.axis.d : null); break; }
    } else if (r.kind === 'edge') {
      for (const bd of liveBodies()) { const x = resolveEdge(rows(bd), r.edge)?.row; if (!x) continue; v = x.type === 'line' ? V.sub(x.b, x.a) : x.type === 'circle' && x.circ ? x.circ.n : null; break; }
    } else v = resolveDir(r, ctx).d;
    if (!v || !(V.len(v) > 1e-12)) fail(t('model.bodies.offset.sides_ref'));
    return V.norm(v);
  }
  async function offsetSolidOf(e, d, axis = null) {
    if (!S) S = await K.smlib();
    let src = e.b.h, temp = false;
    if (e.b.engine !== 'smlib') {
      const names = new Set(E.faces(src).faces.map((x) => x.base ?? x.name));
      const r = await K.reg.transfer(src, 'smlib', { prefer: ['krn.nurbs'] });
      if (r.via !== 'krn.nurbs') { dispose(K, { engine: 'smlib', h: r.solid }); throw new Refuse('handover', { via: r.via }); }
      src = r.solid; temp = true;
      for (const x of S.faces(src).faces) { const b = x.base ?? x.name; if (names.has(b)) alias.set(b, b); }
    }
    const name = BD.bodyLabel(part, e.id);
    const no = () => fail(t(d > 0 ? 'model.bodies.offset.cannot_grow' : 'model.bodies.offset.cannot_shrink', { name, d: Math.abs(d) }));
    let out;
    try { out = S.feature('offset', src, { distance: d, ...(axis ? { sides: { axis } } : {}) }, { measure: false }); }
    catch (err) {
      const cause = err && err.code === 'krn.err.failed' ? (err.vars || {}).cause || '' : '';
      // MW.1443: sideways only says which of its refusals it is
      const why = /^offset_sides_(faces|turned|cuts|fit|whole|empty)$/.exec(cause);
      if (why) fail(t(`model.bodies.offset.sides_${why[1]}`, { name, d: `${d > 0 ? '+' : '−'}${Math.abs(d)}` }));
      if (/^offset_/.test(cause)) no();
      throw err;
    }
    finally { if (temp) dispose(K, { engine: 'smlib', h: src }); }
    const tm = S.tessellate(out.solid, {});
    if (!tm.closed || checkBody(tm.mesh).faults.some((x) => x.kind === 'selfcross' || x.kind === 'inverted')) { dispose(K, { engine: 'smlib', h: out.solid }); no(); }
    const box = freshBox(), P = tm.mesh.positions;
    for (let i = 0; i < P.length; i++) { const k = i % 3; if (P[i] < box.min[k]) box.min[k] = P[i]; if (P[i] > box.max[k]) box.max[k] = P[i]; }
    return { h: out.solid, box };
  }
  /** A Combine tool grown by the cut gap, as inNurbs hands a tool over. */
  async function grownTool(e, gap, axis) {
    const g = await offsetSolidOf(e, gap, axis);
    try { return await inNurbs({ b: { engine: 'smlib', h: g.h } }); } finally { dispose(K, { engine: 'smlib', h: g.h }); }
  }

  BODY.offsetbody = async (f) => {
    unfocus();
    if (!bodies.length) fail(t('model.bodies.offset.no_bodies'));
    if (!(Math.abs(f.d) >= 0.001 && Math.abs(f.d) <= BD.OFFSET_MAX)) fail(t('model.bodies.offset.range'));
    // none named = every body but the weld beads
    const es = f.bodies.length ? f.bodies.map((id) => entryOf(id, 'body')) : bodies.filter((e) => !BD.isWeldBody(part, e.id));
    const made = [];
    const axis = heightOf(f.sides);   // MW.1443
    try { for (const e of es) made.push(await offsetSolidOf(e, f.d, axis)); }
    catch (err) { for (const m of made) dispose(K, { engine: 'smlib', h: m.h }); throw err; }
    es.forEach((e, k) => { if (!protect.has(e.b.h)) drop(e.b); e.b = { engine: 'smlib', h: made[k].h }; e.box = made[k].box; });
    return { count: es.length };
  };

  BODY.combine = async (f) => {
    unfocus();
    if (!bodies.length) fail(t('model.brep_bodies.combine.no_bodies'));
    if (!f.target) fail(t('model.brep_bodies.combine.pick_target'));
    if (!f.tools.length) fail(t('model.brep_bodies.combine.pick_tools'));
    const ids = BD.combineTargets(f);   // MW.1779: the main target first
    if (ids.some((id) => f.tools.includes(id))) fail(t('model.brep_bodies.combine.target_is_tool'));
    const tgts = ids.map((id) => entryOf(id, 'target')), tls = f.tools.map((id) => entryOf(id, 'tool'));
    const gap = BD.cutGap(f);   // 0.15: what is cut out is each tool grown by the gap; the tool bodies themselves stay as they are
    const gapAxis = heightOf(BD.sidesOf(f));   // MW.1443
    const op = f.op === 'join' ? 'union' : f.op === 'cut' ? 'subtract' : 'intersect';
    const keeping = BD.keepsRemoved(f);   // 0.15 MW.680: the common part of the target and each tool, taken before the tool is
    const O = BD.combineOpts(f);   // 0.16 MW.1188: Options. This engine folds the tools one after another already and unites faces of one surface in every boolean, so Merge faces (at any level, MW.1309) changes nothing here and the panel says it always merges; a Tolerance is not used (said in the step's note)
    const named = (tl, why) => { const e = new FeatureError(t('model.brep_bodies.combine.tool_failed', { body: BD.bodyLabel(part, tl.id), why })); e.tool = tl.id; return e; };
    // 0.16 MW.1468: Shared faces. 'On one surface' is what this engine's boolean always does with faces on one surface. 'Identical'
    // joins bodies whose touching faces are identical by sewing them, with no boolean; otherwise the boolean below does it.
    const faceMode = BD.sharedFaces(f), started = performance.now();
    let isSewn = false, unmatched = 0;
    // MW.1779: a join makes ONE body of every target and tool (the other targets are used up like tools); a cut or an intersect
    // works each target with the same tools. Every result is made BEFORE any body changes: a failure leaves the part as it was.
    const joining = f.op === 'join';
    const mains = joining ? [tgts[0]] : tgts;
    const used = joining ? [...tgts.slice(1), ...tls] : tls;
    const temps = [], made = [], removed = [], originals = [];
    const free = (h) => { if (h) dispose(K, { engine: 'nurbs', h }); };
    const toolSolid = new Map();   // entry → its solid in the nurbs engine (grown by the gap), shared by the targets
    const solidOf = async (tl) => {
      if (!toolSolid.has(tl)) { const B = gap ? await grownTool(tl, gap, gapAxis) : await inNurbs(tl); toolSolid.set(tl, B); if (B.made) temps.push(B.h); }
      return toolSolid.get(tl);
    };
    const one = async (tgt, k) => {
      const A = await inNurbs(tgt);
      if (A.made) temps.push(A.h);
      let cur = A.h, curMade = false, taken = null, sewn = null;
      const mark = k ? `@${f.id}#${k + 1}` : `@${f.id}`;   // the tool faces it brings; the number keeps names apart between targets
      try {
        if (faceMode === 'identical' && joining) {
          try {
            const topos = [nurbsTopo(cur)];
            for (const tl of used) topos.push(renameTopo(nurbsTopo((await solidOf(tl)).h), (n) => `${n}${mark}`));
            const b = boxOfNurbs(cur), r = sewShared(topos, 1e-7 * Math.max(1, V.len(V.sub(b.max, b.min))));
            if (r?.topo) sewn = topoToNurbs(r.topo, 'body'); else unmatched = r?.unmatched || 0;
          } catch (e) {
            if (!(e instanceof Refuse) && !(e && typeof e.code === 'string')) throw e;   // a face the sewing cannot lay out: the boolean does it
            sewn = null;
          }
          if (sewn) { cur = sewn; curMade = true; isSewn = true; }
        }
        for (const tl of sewn ? [] : used) {
          const B = await solidOf(tl);
          let T = null, out;
          try {
            T = renamed(B.h, (n) => `${n}${mark}`, 'tool');   // the tool faces it brings gain @<combine> (brep-bodies.js)
            if (keeping) { const hit = shared(cur, T); if (hit) { const have = taken; taken = null; taken = unite(have, hit); } }
            try { out = E.boolean(cur, T, op, { require: 'exact', display: false }); }
            catch (e) {
              const why = t(f.op === 'cut' ? 'model.brep_bodies.combine.cut_all' : f.op === 'intersect' ? 'model.brep_bodies.combine.no_overlap' : 'model.brep_bodies.combine.no_solid');
              if (emptyBool(e)) { if (O.each) throw named(tl, why); fail(why); }
              if (O.each && !(e && e.code === 'krn.err.handle') && !(e instanceof FeatureError)) throw named(tl, t('model.brep_bodies.combine.tool_unfit'));
              throw e;
            }
          } finally { free(T); }
          if (curMade) free(cur);
          cur = out.solid; curMade = true;
        }
      } catch (e) {
        free(taken); if (curMade) free(cur);
        if (mains.length < 2 || !(e instanceof FeatureError)) throw e;
        const err = new FeatureError(t('model.brep_bodies.combine.target_failed', { body: BD.bodyLabel(part, tgt.id), why: e.message }));
        if (e.tool) err.tool = e.tool;
        throw err;
      }
      made.push({ tgt, cur });
      if (taken) removed.push(asRemoved(taken, f));
    };
    try {
      if (f.keepTarget) for (const e of tgts) {   // the untouched copies, as Move body with copy names them
        const A = await inNurbs(e);
        if (A.made) temps.push(A.h);
        originals.push({ of: e, h: renamed(A.h, (n) => `${n}@${f.id}#1`, 'body') });
      }
      for (let k = 0; k < mains.length; k++) await one(mains[k], k);
    } catch (e) {
      for (const m of made) free(m.cur);
      for (const h of removed) free(h);
      for (const o of originals) free(o.h);
      throw e;
    } finally { for (const h of temps) free(h); }
    for (const m of made) put(m.tgt, m.cur);
    for (const o of originals) bodies.splice(bodies.indexOf(o.of) + 1, 0, { id: BD.keptOriginalId(f, o.of.id), b: { engine: 'nurbs', h: o.h }, box: boxOfNurbs(o.h) });
    const gone = [...(joining ? tgts.slice(1) : []), ...(f.keep || gap ? [] : tls)];
    for (const e of gone) { bodies.splice(bodies.indexOf(e), 1); if (!protect.has(e.b.h)) drop(e.b); }
    if (removed.length) keepBodies(f, removed);
    const out = { info: { shared: { mode: faceMode || 'full', how: isSewn ? 'sewn' : faceMode === 'surface' ? 'always' : 'full', unmatched, ms: performance.now() - started } } };
    if (O.tol || O.merge || O.each) out.info.combine = { tol: 0, merge: O.merge, each: O.each, ...(O.tol ? { tolAsked: O.tol } : {}) };   // the report line: no tolerance was used here
    if (O.tol) out.warning = t('model.brep_bodies.combine.tol_not_here', { tol: O.tol });
    if (keeping && !removed.length) out.warning = t('model.bodies.removed_none');
    return out;
  };

  /** The axis of a rotation: a straight edge or the axis of a circle, a cylinder's axis, or a direction reference. */
  function axisOf(f) {
    if (f.byPoints) {   // 0.14 MW.328: the line through two picked points
      if (!f.from || !f.to) fail(t('model.brep_bodies.move.pick_points'));
      const o = ctx.pointOf(f.from), d = V.sub(ctx.pointOf(f.to), o);
      if (V.len(d) < 1e-9) fail(t('model.brep_bodies.move.pick_points'));
      return { o, d: V.norm(d) };
    }
    if (f.edge) {
      for (const bd of liveBodies()) { const e = resolveEdge(rows(bd), f.edge); if (!e) continue; const x = e.row; if (x.type === 'line') return { o: x.a, d: V.norm(V.sub(x.b, x.a)) }; if (x.type === 'circle' && x.circ) return { o: x.circ.c, d: V.norm(x.circ.n) }; fail(t('model.brep_bodies.move.pick_axis')); }
      fail(t('model.brep_bodies.move.pick_axis'));
    }
    if (f.face) {
      for (const bd of liveBodies()) { const fc = resolveFace(rows(bd), f.face); if (!fc) continue; if (fc.row.type === 'cylinder' && fc.row.axis) return { o: fc.row.axis.o, d: V.norm(fc.row.axis.d) }; fail(t('model.brep_bodies.move.pick_axis')); }
      fail(t('model.brep_bodies.move.pick_axis'));
    }
    if (f.axis) { const a = resolveDir(f.axis, ctx); return { o: a.o, d: V.norm(a.d) }; }
    return fail(t('model.brep_bodies.move.pick_axis'));
  }
  /** The column-major 4 x 4 a Move body applies (brep-bodies.js moveMatrix, the same rules). */
  function moveMatrix(f) {
    if (f.mode === 'translate') return V.translation([f.dx, f.dy, f.dz]);
    if (f.mode === 'points') {
      if (!f.from || !f.to) fail(t('model.brep_bodies.move.pick_points'));
      return V.translation(V.sub(ctx.pointOf(f.to), ctx.pointOf(f.from)));
    }
    if (f.mode === 'rotate') { const a = axisOf(f); return V.rotationAbout(a.o, a.d, f.angle); }
    if (f.mode === 'align') {
      if (f.align === 'line') {   // 0.14 MW.183: edges, round faces, axes
        if (!f.lines?.[0] || !f.lines[1]) fail(t('model.bodies.line.pick_both'));
        const R = moveRefs();
        const bx = freshBox();   // the middle of the moved bodies: where they turn
        for (const id of f.bodies) { const b = entryOf(id, 'body').box; for (let k = 0; k < 3; k++) { bx.min[k] = Math.min(bx.min[k], b.min[k]); bx.max[k] = Math.max(bx.max[k], b.max[k]); } }
        return BD.lineMatrix(BD.lineOf(f.lines[0], R), BD.lineOf(f.lines[1], R), f.flip, V.mul(V.add(bx.min, bx.max), 0.5));
      }
      if (f.align === 'edgeface') {   // 0.14 MW.555: a straight edge onto a flat face or a main plane
        if (!f.lines?.[0] || !f.planes?.[1]) fail(t('model.bodies.edgeface.pick_both'));
        const ed = f.lines[0].kind === 'edge' ? moveRefs().edge(f.lines[0].edge) : null;
        if (!ed || ed.type !== 'line') fail(t('model.bodies.edgeface.straight'));
        return BD.edgeOntoPlane(ed, planeOf(f.planes[1]), f.gap || 0, moveRefs());
      }
      if (f.planes.length < 2) fail(t('model.brep_bodies.move.pick_faces'));
      return BD.faceMatrix(planeOf(f.planes[0]), planeOf(f.planes[1]), f.flip, f.gap || 0);
    }
    return fail(t('model.brep_bodies.move.unknown'));
  }
  /** 0.16 MW.1327: an Align written by a dragged mark slides From onto To within what the faces or lines leave free. */
  function slid(f, M4) {
    if (!f.slide || f.mode !== 'align' || !f.from || !f.to) return M4;
    const along = f.align === 'line' ? { d: BD.lineOf(f.lines[1], moveRefs()).d } : { n: planeOf(f.planes[1]).n };
    return slideAfter(M4, ctx.pointOf(f.from), ctx.pointOf(f.to), along);
  }
  /** 0.14 MW.183: what bodies.js asks to work out a frame or a line, answered from the exact bodies. */
  function moveRefs() {
    const find = (resolve, ref) => { for (const bd of liveBodies()) { const R = rows(bd), x = resolve(R, ref); if (x) return x; } return null; };
    return {
      fail,
      point: (r) => ctx.pointOf(r),
      dir: (r) => resolveDir(r, ctx),
      edge: (r) => {
        const e = find(resolveEdge, r);
        if (!e) fail(t('model.brep_design.edge_gone', { a: r.faces[0], b: r.faces[1] }));
        const x = e.row;
        return { type: x.type, a: x.a, b: x.b, axis: x.type === 'circle' && x.circ ? { o: x.circ.c, d: x.circ.n } : null };
      },
      face: (r) => {
        const fc = find(resolveFace, r);
        if (!fc) fail(t('model.bodies.line.face_gone'));
        const x = fc.row;
        return { type: x.type, n: x.n, at: x.at, axis: x.axis, r: x.r ?? x.radius };
      },
    };
  }
  /** 0.14 MW.183: the bodies spread along a direction with equal gaps between their extents; the outer two stay. */
  async function spaceBodies(f, es) {
    if (es.length < 3) fail(t('model.bodies.space.three'));
    const d = V.norm(axisOf(f).d), turn = BD.alongX(d);
    const made = [];
    try {
      for (const e of es) made.push(await inNurbs(e));
      const items = es.map((e, i) => { const bx = exactBoxOfTopo(moveTopo(nurbsTopo(made[i].h), turn, '')); return { id: e.id, lo: bx.min[0], hi: bx.max[0] }; });
      const { gap, shifts } = BD.spaceShifts(items);
      const move = { gap, bodies: {} };
      es.forEach((e, i) => {
        const M4 = V.translation(V.mul(d, shifts[e.id]));
        move.bodies[e.id] = M4;
        if (shifts[e.id]) put(e, E.transform(made[i].h, rowMajor(M4), { suffix: '', measure: false }).solid);
      });
      return { count: es.length, move };
    } finally { for (const A of made) if (A.made) dispose(K, { engine: 'nurbs', h: A.h }); }
  }
  BODY.movebody = async (f) => {
    unfocus();
    if (!f.bodies.length) fail(t('model.brep_bodies.move.pick_bodies'));
    const es = f.bodies.map((id) => entryOf(id, 'body'));
    if (f.mode === 'space') return spaceBodies(f, es);
    const frames = f.mode === 'frames' ? BD.frameMove(f, moveRefs()) : null;
    ctx.marksLost = 0;
    const M4 = BD.withOffset(f, frames ? frames.M : slid(f, moveMatrix(f)));   // MW.1498: the free drag's offset
    if (!M4.every(Number.isFinite)) fail(t('model.brep_bodies.move.not_finite'));
    const move = { bodies: {}, ...(frames ? { from: frames.from, to: frames.to } : {}) };   // the page maps picks back and draws the frames
    if (f.mode === 'rotate') { const ax = axisOf(f); move.axis = { o: [...ax.o], d: [...ax.d] }; }   // 0.15 MW.875: the page puts the turn ring on it
    for (const e of es) {
      move.bodies[f.copy ? `${e.id}@${f.id}#1` : e.id] = M4;
      const A = await inNurbs(e);
      let cp;
      try { cp = E.transform(A.h, rowMajor(M4), { suffix: f.copy ? `@${f.id}#1` : '', measure: false }); } finally { if (A.made) dispose(K, { engine: 'nurbs', h: A.h }); }
      if (f.copy) bodies.splice(bodies.indexOf(e) + 1, 0, { id: `${e.id}@${f.id}#1`, b: { engine: 'nurbs', h: cp.solid }, box: boxOfNurbs(cp.solid) });
      else put(e, cp.solid);
    }
    return { count: es.length, move, ...(ctx.marksLost ? { warning: t('model.bodies.mark_lost') } : {}) };   // 0.16 MW.1327
  };

  /**
   * 0.16 MW.1187: Heal on exact faces, through the contract's own heal (the nurbs engine: lib/nurbs/heal.js). f.body '_' = every body.
   * A body held by the fillet and shell engine is handed to the nurbs engine first (transfer); one whose faces would lose their exact form is left
   * as it is and the report says why: 'engine' (the case a repair engine of that kind is for). The report is the step's info.exact.
   */
  BODY.heal = async (f) => {
    unfocus();
    const es = f.body === '_' || !bodies.some((e) => e.id === f.body) ? bodies.filter((e) => e.b) : [bodies.find((e) => e.id === f.body)];
    if (!es.length) fail(t('heal.err.no_body'));
    const total = { bodies: es.length, healed: 0, why: null };
    const add = (r) => { for (const [k, v] of Object.entries(r)) if (typeof v === 'number') total[k] = (total[k] || 0) + v; else if (typeof v === 'boolean') total[k] = total[k] === undefined ? v : total[k] && v; else if (typeof v === 'string') total[k] = v; };
    for (const e of es) {
      // MW.1192: a body held by the fillet and shell engine is repaired by that engine's own call when the loaded build carries it: rounds
      // and shells stay as built (nothing is handed over). That repair takes no distance, so the step's join/sliver values do not apply to it.
      if (e.b.engine === 'smlib' && S && S.caps && S.caps.heal && S.caps.heal !== 'none') {
        let r;
        try { r = S.heal(e.b.h, { measure: false }); }
        catch (e3) { if (e3 && e3.code === 'krn.err.failed') fail(t('app.heal.exact.refused', { why: t('app.heal.exact.err.' + ((e3.vars && e3.vars.cause) || 'invalid'), { limit: 0 }) })); throw e3; }
        add(r.report);
        if (r.solid !== e.b.h) { total.healed++; if (!protect.has(e.b.h)) drop(e.b); e.b = { engine: 'smlib', h: r.solid }; }
        total.engineRepair = 'smlib';
        continue;
      }
      let A;
      try { A = await inNurbs(e); } catch (e1) { if (e1 instanceof Refuse) { total.why = 'engine'; continue; } throw e1; }
      let r;
      try { r = E.heal(A.h, { join: f.join == null ? null : f.join, sliver: f.sliver, flip: f.flip !== false, closeLoops: f.close !== false, measure: false }); }
      catch (e2) { if (A.made) dispose(K, { engine: 'nurbs', h: A.h }); if (e2 && e2.code === 'krn.err.failed') fail(t('app.heal.exact.refused', { why: t('app.heal.exact.err.' + ((e2.vars && e2.vars.cause) || 'invalid'), { limit: 0 }) })); throw e2; }
      add(r.report);
      if (r.solid !== A.h) { total.healed++; if (A.made) dispose(K, { engine: 'nurbs', h: A.h }); put(e, r.solid); }
      else if (A.made) dispose(K, { engine: 'nurbs', h: A.h });
    }
    return { count: es.length, info: { exact: total } };
  };

  BODY.scalebody = async (f) => {
    unfocus();
    if (!f.bodies.length) fail(t('model.brep_bodies.scale.pick_bodies'));
    const es = f.bodies.map((id) => entryOf(id, 'body'));
    let s = [f.uniform ? f.s : f.sx, f.uniform ? f.s : f.sy, f.uniform ? f.s : f.sz], matched = null;
    if (f.match) {   // 0.14 MW.555: Match size (bodies.js matchScale: the same rules as the exact kernel)
      const R = { ...moveRefs(), bodyOf: (n) => { for (const e of bodies) if (e.b && rows(e.b).faces.some((x) => x.name === n || x.aka.includes(n))) return e.id; return null; } };
      matched = BD.matchScale(f, R, f.bodies);
      s = matched.s;
    }
    if (!s.every((v) => v > 0)) fail(t('model.brep_bodies.scale.factor_positive'));
    const made = [], union = freshBox();
    for (const e of es) { const A = await inNurbs(e); made.push(A); const bx = trueBox(A.h); for (let k = 0; k < 3; k++) { union.min[k] = Math.min(union.min[k], bx.min[k]); union.max[k] = Math.max(union.max[k], bx.max[k]); } }
    const c = BD.scaleCentre(f.point ? ctx.pointOf(f.point) : V.mul(V.add(union.min, union.max), 0.5), matched?.fixed || null);
    const outs = [];
    try {
      for (const A of made) {
        const tp = scaleTopo(nurbsTopo(A.h), s, c);
        outs.push(E.importSolid({ format: 'krn-solid', v: 1, name: 'scaled', 'krn.topo': tp }, { require: 'exact', measure: false }).solid);
      }
    } catch (e) { for (const h of outs) dispose(K, { engine: 'nurbs', h }); throw e; }
    finally { for (const A of made) if (A.made) dispose(K, { engine: 'nurbs', h: A.h }); }
    es.forEach((e, i) => put(e, outs[i]));
    return { count: es.length };
  };

  /**
   * Split into equal pieces (0.15 MW.640): f.pieces (2 to 10) slabs of equal thickness across each body's extent along the normal n; the
   * planes are cut one after the other with the Split's exact half-space Common / Cut, so the pieces share their cut faces and their
   * volumes add up. Piece i (1 = the lowest along n) is '<body>@<split>#<i>'; its cut faces are '<split>.cut:<i>-lo' / '-up'. With a
   * connector, every cut face between two pieces gets f.perFace pegs (on the piece above, into holes of the piece below) or holes in both
   * and separate dowel bodies '<split>:<k>'; a face that cannot hold them is left bare and said in the step's warning.
   */
  async function splitEqual(f, n, scope) {
    const N = f.pieces, cutTag = `${f.id}.cut`, join = f.connector === 'peg' || f.connector === 'dowel' ? f.connector : 'none';
    const D = f.connD, Lc = f.connL, clr = f.clearance, wall = f.wall, per = f.perFace, rp = D / 2, rh = D / 2 + clr, keepR = rh + wall;
    let crossed = 0, dowels = 0;
    const small = [];
    for (const e of scope) {
      const A = await inNurbs(e), made = [], kept = [];
      try {
        const bb = e.box, centre = V.mul(V.add(bb.min, bb.max), 0.5);
        let lo = Infinity, hi = -Infinity;
        for (const x of [bb.min[0], bb.max[0]]) for (const y of [bb.min[1], bb.max[1]]) for (const z of [bb.min[2], bb.max[2]]) { const s = V.dot([x, y, z], n); lo = Math.min(lo, s); hi = Math.max(hi, s); }
        if (!(hi - lo > 1e-9)) continue;
        const diag = V.len(V.sub(bb.max, bb.min)), th = (hi - lo) / N;
        const frameAt = (s) => { const po = V.mul(n, s), fr = V.frameFor(n, po); return { po, fr }; };
        // one cylinder along +n (dir 1) or -n (dir -1) from `from`, `len` long
        const cyl = (from, dir, r, len, tag) => {
          const fr = V.frameFor(n, from), nn = V.mul(n, dir), y = dir > 0 ? fr.y : V.mul(fr.y, -1);
          return topoToNurbs(prism({ outer: { segs: [{ type: 'circle', c: [0, 0], r, id: 'side' }], circleCcw: true }, holes: [] }, { o: from, x: fr.x, y, n: nn }, 0, len, () => tag), 'conn');
        };
        let rest = A.h;
        const slabs = [];   // { i, h } in order along n
        for (let k = 1; k < N; k++) {
          const s = lo + k * th, { fr } = frameAt(s);
          const off = s - V.dot(centre, n), big = 2 * diag + 2 * Math.abs(off) + 1;
          const on = V.add(centre, V.mul(n, off)), o = V.sub(V.sub(on, V.mul(fr.x, big)), V.mul(fr.y, big));
          const sq = [[0, 0], [2 * big, 0], [2 * big, 2 * big], [0, 2 * big]].map((p, i, a) => ({ type: 'line', a: p, b: a[(i + 1) % 4], id: 's' + i }));
          const tool = made[made.push(topoToNurbs(prism({ outer: { segs: sq, circleCcw: true }, holes: [] }, { o, x: fr.x, y: fr.y, n: fr.n }, 0, big, () => `${cutTag}.${k}`), 'cut')) - 1];
          const half = (op) => { try { return E.boolean(rest, tool, op, { require: 'exact', display: false }); } catch (x) { if (emptyBool(x)) return null; throw x; } };
          const v0 = E.measure(rest).volume, pos = half('intersect'), neg = half('subtract');
          if (pos) made.push(pos.solid); if (neg) made.push(neg.solid);
          if (neg && neg.volume > tiny(v0)) slabs.push({ i: k, h: neg.solid });
          if (pos && pos.volume > tiny(v0)) rest = pos.solid; else { rest = null; break; }
        }
        if (rest) slabs.push({ i: N, h: rest });
        if (slabs.length < 2) continue;   // the body is thinner than the pieces: it stays as it is
        crossed++;
        const pieces = slabs.map((sl) => ({ id: `${e.id}@${f.id}#${sl.i}`, i: sl.i, h: renamed(sl.h, (nm) => (nm === `${cutTag}.${sl.i}` ? `${cutTag}:${sl.i}-up` : nm === `${cutTag}.${sl.i - 1}` ? `${cutTag}:${sl.i}-lo` : `${nm}@${f.id}#${sl.i}`), 'piece') }));   // i18n-ignore: face names (identifiers)
        for (const p of pieces) kept.push(p.h);
        const extra = [];
        if (join !== 'none') {
          for (let q = 0; q + 1 < pieces.length; q++) {
            const lowP = pieces[q], upP = pieces[q + 1];
            if (upP.i !== lowP.i + 1) continue;   // a gap (an empty slab): the pieces do not touch
            const s = lo + lowP.i * th, { po, fr } = frameAt(s);
            const name = `${BD.bodyLabel(part, lowP.id)} / ${BD.bodyLabel(part, upP.id)}`;
            // the cut face: the part of both boxes that lies over each other, in the plane's own axes
            const span = (bx) => { const r = [[Infinity, -Infinity], [Infinity, -Infinity]]; for (const x of [bx.min[0], bx.max[0]]) for (const y of [bx.min[1], bx.max[1]]) for (const z of [bx.min[2], bx.max[2]]) { const d = V.sub([x, y, z], po); [fr.x, fr.y].forEach((ax, k) => { const u = V.dot(d, ax); r[k][0] = Math.min(r[k][0], u); r[k][1] = Math.max(r[k][1], u); }); } return r; };
            const sa = span(boxOfNurbs(lowP.h)), sb = span(boxOfNurbs(upP.h));
            const rg = [0, 1].map((k) => [Math.max(sa[k][0], sb[k][0]), Math.min(sa[k][1], sb[k][1])]);
            const need = join === 'peg' ? Lc + clr + wall : Lc / 2 + clr + wall;
            const dims = rg.map((r) => r[1] - r[0]);
            // where the connectors go: along the longer side (1 to 3), or 2 x 2 (4), at equal fractions of the face
            const long = dims[0] >= dims[1] ? 0 : 1, fr1 = { 1: [0.5], 2: [0.25, 0.75], 3: [1 / 6, 0.5, 5 / 6], 4: [0.25, 0.75] }[per];
            const at = (a, b) => { const uv = [0, 0]; uv[long] = rg[long][0] + a * dims[long]; uv[1 - long] = rg[1 - long][0] + b * dims[1 - long]; return V.add(V.add(po, V.mul(fr.x, uv[0])), V.mul(fr.y, uv[1])); };
            const pts = per === 4 ? fr1.flatMap((a) => fr1.map((b) => at(a, b))) : fr1.map((a) => at(a, 0.5));
            let fits = th >= need && dims.every((d) => d >= 2 * keepR);
            for (let a = 0; fits && a < pts.length; a++) {
              for (let b = a + 1; fits && b < pts.length; b++) if (V.len(V.sub(pts[a], pts[b])) < 2 * rh + wall) fits = false;
              for (const ax of [fr.x, fr.y]) { const u = V.dot(V.sub(pts[a], po), ax), k = ax === fr.x ? 0 : 1; if (u < rg[k][0] + keepR - 1e-9 || u > rg[k][1] - keepR + 1e-9) fits = false; }
            }
            // the disc round each connector must lie in the material (a round or notched face does not hold a connector near its edge)
            const probe = Math.min(0.5, th / 4);
            for (let a = 0; fits && a < pts.length; a++) {
              const d = cyl(V.add(pts[a], V.mul(n, 1e-3)), -1, keepR, probe + 1e-3, 'probe'); made.push(d);
              let r0 = null; try { r0 = E.boolean(lowP.h, d, 'intersect', { require: 'exact', display: false }); } catch (x) { if (!emptyBool(x)) throw x; }
              if (r0) made.push(r0.solid);
              if (!r0 || r0.volume < Math.PI * keepR * keepR * probe * (1 - 1e-6)) fits = false;
            }
            if (!fits) { small.push(name); continue; }
            const ov = Math.min(1, th / 4);
            let low = lowP.h, up = upP.h;
            const apply = (h, tool, op) => { const r = E.boolean(h, tool, op, { require: 'exact', display: false }); if (r.solid !== h) { if (kept.includes(h)) { kept.splice(kept.indexOf(h), 1); dispose(K, { engine: 'nurbs', h }); } kept.push(r.solid); } return r.solid; };
            for (const [j, p] of pts.entries()) {
              const tag = `${f.id}.${join}:${lowP.i}.${j + 1}`;
              if (join === 'peg') {
                const hole = cyl(V.add(p, V.mul(n, ov)), -1, rh, Lc + clr + ov, tag + '.hole'), peg = cyl(V.add(p, V.mul(n, ov)), -1, rp, Lc + ov, tag + '.peg'); made.push(hole, peg);
                low = apply(low, hole, 'subtract'); up = apply(up, peg, 'union');
              } else {
                const hl = cyl(V.add(p, V.mul(n, ov)), -1, rh, Lc / 2 + clr + ov, tag + '.hole'), hu = cyl(V.sub(p, V.mul(n, ov)), 1, rh, Lc / 2 + clr + ov, tag + '.hole'); made.push(hl, hu);
                low = apply(low, hl, 'subtract'); up = apply(up, hu, 'subtract');
                dowels++;
                const dw = cyl(V.sub(p, V.mul(n, Lc / 2)), 1, rp, Lc, `${f.id}.dowel${dowels}`);   // i18n-ignore: a face name (identifier)
                extra.push({ id: `${f.id}:${dowels}`, b: { engine: 'nurbs', h: dw }, box: boxOfNurbs(dw) });
              }
            }
            lowP.h = low; upP.h = up;
          }
        }
        const at = bodies.indexOf(e);
        bodies.splice(at, 1, ...pieces.map((x) => ({ id: x.id, b: { engine: 'nurbs', h: x.h }, box: boxOfNurbs(x.h) })), ...extra);
        for (const x of pieces) { const k = kept.indexOf(x.h); if (k >= 0) kept.splice(k, 1); }   // now owned by the body list
        if (!protect.has(e.b.h)) drop(e.b);
      } finally { for (const h of made) dispose(K, { engine: 'nurbs', h }); for (const h of kept) dispose(K, { engine: 'nurbs', h }); if (A.made) dispose(K, { engine: 'nurbs', h: A.h }); }
    }
    if (!crossed) fail(f.body ? t('model.brep_bodies.split.no_cross_body', { body: BD.bodyLabel(part, f.body) }) : t('model.brep_bodies.split.no_cross'));
    return { count: crossed, ...(small.length ? { warning: t('model.bodies.split.conn_small', { faces: small.join('; '), count: small.length }) } : {}) };
  }

  // ---------------------------------------------------------------- 0.15 MW.715: Split along a chain of sketch curves
  /** A body's solid in the smlib engine: its own handle when smlib holds it, else a hand-over made for this step (free it). */
  async function smlibCopy(e) {
    if (!S) S = await K.smlib();
    if (e.b.engine === 'smlib') return { h: e.b.h, made: false };
    const names = new Set(E.faces(e.b.h).faces.map((x) => x.base ?? x.name));
    const r = await K.reg.transfer(e.b.h, 'smlib', { prefer: ['krn.nurbs'] });
    if (r.via !== 'krn.nurbs') { dispose(K, { engine: 'smlib', h: r.solid }); throw new Refuse('handover', { via: r.via }); }
    for (const x of S.faces(r.solid).faces) { const b = x.base ?? x.name; if (names.has(b)) alias.set(b, b); }
    return { h: r.solid, made: true };
  }
  /** One side's solid as its separate pieces: [{ tp, box }]; a closed hollow (a void's shell) stays with the piece around it. */
  function sidePieces(tp, mesh) {
    const P = mesh.positions, I = mesh.indices;
    const shells = shellTopos({ ...tp, faces: tp.faces.map((fc, i) => ({ ...fc, _i: i })) }).map((sh) => {
      const mine = new Set(sh.faces.map((fc) => fc._i)), tris = [], box = freshBox();
      let vol = 0;
      for (let k = 0; k < mesh.triFace.length; k++) {
        if (!mine.has(mesh.triFace[k])) continue;
        const [a, b, c] = [0, 1, 2].map((j) => { const v = I[3 * k + j]; return [P[3 * v], P[3 * v + 1], P[3 * v + 2]]; });
        vol += V.dot(a, V.cross(b, c)) / 6;
        tris.push([a, b, c]);
        for (const p of [a, b, c]) for (let d = 0; d < 3; d++) { box.min[d] = Math.min(box.min[d], p[d]); box.max[d] = Math.max(box.max[d], p[d]); }
      }
      return { topo: { ...sh, faces: sh.faces.map(({ _i, ...fc }) => fc) }, tris, vol, box };
    });
    const solid = shells.filter((x) => x.vol > 0).map((x) => ({ ...x, voids: [] }));
    const dir = V.norm([0.5377, 0.6213, 0.5693]);   // a skew ray: it does not run along a face of an ordinary part
    const holds = (x, p) => x.tris.filter(([a, b, c]) => {
      const e1 = V.sub(b, a), e2 = V.sub(c, a), pv = V.cross(dir, e2), det = V.dot(e1, pv);
      if (Math.abs(det) < 1e-14) return false;
      const tv = V.sub(p, a), u = V.dot(tv, pv) / det, qv = V.cross(tv, e1), w = V.dot(dir, qv) / det;
      return u >= 0 && w >= 0 && u + w <= 1 && V.dot(e2, qv) / det > 0;
    }).length % 2 === 1;
    for (const hollow of shells.filter((x) => x.vol <= 0 && x.tris.length)) {
      const owner = solid.filter((x) => holds(x, hollow.tris[0][0])).sort((a, b) => a.vol - b.vol)[0];
      if (!owner) fail(t('model.brep_bodies.split.curve_failed'));
      owner.voids.push(hollow.topo);
    }
    return solid.map((x) => ({ tp: x.voids.length ? mergeTopo([x.topo, ...x.voids]) : x.topo, box: x.box, vol: x.vol }));
  }
  /**
   * The cut itself on one body: the body's common part with the region on the chain's left, and what is left without it, each as
   * pieces → { pieces: [{ side: 1 | 2, tp, box }], crossed, smlib }. Lines and arcs cut in the nurbs engine (exact surfaces);
   * a spline, an ellipse or a conic, or what that engine refuses, in smlib.
   */
  async function cutByRegion(e, region, frame, z0, h, cutTag, tol) {
    const W = (p) => V.add(V.toWorld(frame, p[0], p[1]), V.mul(frame.n, z0));
    const run = async (smlib) => {
      const en = smlib ? null : E, made = [];
      let A;
      try {
        A = smlib ? await smlibCopy(e) : await inNurbs(e);
        const engine = en || S;
        const tool = smlib
          ? S.feature('extrude', null, { profile: region.loop.map((x) => engineCurve(x.k === 'a' ? arcAsCurve(x) : x, W)), direction: frame.n, distance: h, name: cutTag }, { measure: false }).solid
          : topoToNurbs(prism({ outer: { segs: prismSegs(region.loop), circleCcw: true }, holes: [] }, { o: frame.o, x: frame.x, y: frame.y, n: frame.n }, z0, h, () => cutTag), 'cut');
        made.push(tool);
        const v0 = engine.measure(A.h).volume, pieces = [];
        let sum = 0, sides = 0;
        for (const [op, side] of [['intersect', 1], ['subtract', 2]]) {
          let r;
          try { r = smlib ? S.boolean(A.h, tool, op, SBOOL) : E.boolean(A.h, tool, op, { require: 'exact', display: false }); }
          catch (x) { if (emptyBool(x)) continue; throw x; }
          made.push(r.solid);
          const vol = engine.measure(r.solid).volume;
          if (!(vol > tiny(v0))) continue;
          sum += vol; sides++;
          const tp = smlib ? S.topology(r.solid) : nurbsTopo(r.solid);
          for (const p of sidePieces(tp, engine.tessellate(r.solid, { tol }).mesh)) pieces.push({ side, ...p });
        }
        if (!(Math.abs(sum - v0) <= 1e-4 * v0)) fail(t('model.brep_bodies.split.curve_sum'));
        return { pieces, crossed: sides === 2, smlib };
      } finally {
        const kind = smlib ? 'smlib' : 'nurbs';
        for (const h2 of made) dispose(K, { engine: kind, h: h2 });
        if (A && A.made) dispose(K, { engine: kind, h: A.h });
      }
    };
    if (region.loop.every((x) => x.k !== 's')) {
      try { return await run(false); }
      catch (x) { if (x instanceof Refuse === false && !(x && typeof x.code === 'string')) throw x; }   // an engine's refusal: the other engine tries
    }
    return run(true);
  }
  /**
   * The chain carried past its ends and closed round the part is a region on one side of it; its prism along the sketch normal
   * (through everything, or f.depth mm from the sketch plane toward the body) cuts each body into the pieces on the chain's left
   * and right, however many. Ids '<body>@<split>#<i>' in order of the piece's box centre in the sketch (x, then y), the same for
   * either Keep; faces '<name>@<split>#<i>', cut faces '<split>.cut:<i>-<n>'. An end that stops inside a body is refused.
   */
  async function splitChain(f, sk, frame, ents) {
    const chain = chainOfSketch(sk, ents), at = (p) => (p || [0, 0]).map((v) => +v.toFixed(2)).join(', ');
    if (chain.why) fail(t('model.brep_bodies.split.chain_' + chain.why, { at: at(chain.at) }));
    if ((f.pieces ?? 1) > 1) fail(t('model.brep_bodies.split.chain_pieces'));
    const scope = f.body ? [entryOf(f.body, 'body')] : bodies.slice();
    const cutTag = `${f.id}.cut`, local = (p) => { const d = V.sub(p, frame.o); return [V.dot(d, frame.x), V.dot(d, frame.y), V.dot(d, frame.n)]; };
    // every body as triangles in the sketch's own coordinates: its outline, and how far it reaches along the normal
    const seen = scope.map((e) => {
      const size = Math.max(1e-3, V.len(V.sub(e.box.max, e.box.min))), m = engOf(e.b).tessellate(e.b.h, { tol: 2e-4 * size }).mesh;
      const pts = [];
      for (let i = 0; i < m.positions.length; i += 3) pts.push(local([m.positions[i], m.positions[i + 1], m.positions[i + 2]]));
      const tris = [];
      for (let i = 0; i < m.indices.length; i += 3) tris.push([pts[m.indices[i]], pts[m.indices[i + 1]], pts[m.indices[i + 2]]]);
      const lo = pts.reduce((a, p) => Math.min(a, p[2]), Infinity), hi = pts.reduce((a, p) => Math.max(a, p[2]), -Infinity);
      const u = [pts.reduce((a, p) => Math.min(a, p[0]), Infinity), pts.reduce((a, p) => Math.max(a, p[0]), -Infinity)];
      const v = [pts.reduce((a, p) => Math.min(a, p[1]), Infinity), pts.reduce((a, p) => Math.max(a, p[1]), -Infinity)];
      return { e, size, tris, lo, hi, corners: [[u[0], v[0]], [u[1], v[0]], [u[1], v[1]], [u[0], v[1]]] };
    });
    const region = regionOfChain(chain.pieces, seen.flatMap((x) => x.corners));
    if (region.why) fail(t('model.brep_bodies.split.chain_ends'));
    for (const x of seen) if (endsInside(region.rays, x.tris, x.size)) fail(t('model.brep_bodies.split.chain_inside', { body: BD.bodyLabel(part, x.e.id) }));
    let crossed = 0;
    for (const { e, size, lo, hi } of seen) {
      const margin = 1 + 0.1 * (hi - lo);
      let z0 = lo - margin, h = hi - lo + 2 * margin;
      if (f.depth > 0) {   // from the sketch plane toward the body; a face the plane lies on is cleared by the margin
        if (lo + hi <= 0) { z0 = -f.depth; h = f.depth + (hi <= 1e-9 * size ? margin : 0); }
        else { z0 = lo >= -1e-9 * size ? -margin : 0; h = f.depth - z0; }
      }
      const cut = await cutByRegion(e, region, frame, z0, h, cutTag, 2e-4 * size);
      if (!cut.crossed) continue;
      crossed++;
      const eps = 1e-6 * size, mid = (p) => local(V.mul(V.add(p.box.min, p.box.max), 0.5));
      const order = cut.pieces.map((p) => ({ ...p, c: mid(p) })).sort((a, b) => { for (const k of [0, 1, 2]) if (Math.abs(a.c[k] - b.c[k]) > eps) return a.c[k] - b.c[k]; return 0; });
      const out = [];
      order.forEach((p, k) => {
        const i = k + 1;
        if ((f.keep === 'positive' && p.side !== 1) || (f.keep === 'negative' && p.side !== 2)) return;
        let j = 0;
        const known = cut.smlib ? pcName : (n) => n;
        const faces = p.tp.faces.map(({ aka, ...fc }) => (String(fc.name).startsWith(cutTag)
          ? { ...fc, name: `${cutTag}:${i}-${++j}` }
          : { ...fc, name: `${known(fc.name)}@${f.id}#${i}`, ...(aka && aka.length ? { aka: aka.map((n) => `${known(n)}@${f.id}#${i}`) } : {}) }));
        const tp = { ...p.tp, faces };
        const b = cut.smlib ? { engine: 'smlib', h: topoToSmlib(tp, 'piece') } : { engine: 'nurbs', h: topoToNurbs(tp, 'piece') };
        out.push({ id: `${e.id}@${f.id}#${i}`, b, box: p.box });
      });
      bodies.splice(bodies.indexOf(e), 1, ...out);
      if (!protect.has(e.b.h)) drop(e.b);
    }
    if (!crossed) fail(f.body ? t('model.brep_bodies.split.chain_no_cross_body', { body: BD.bodyLabel(part, f.body) }) : t('model.brep_bodies.split.chain_no_cross'));
    if (!bodies.length) fail(t('model.brep_bodies.split.nothing_left'));
    return { count: crossed };
  }

  /**
   * Split bodies with a plane (a base plane, a reference plane, a flat face, a fixed plane, or ONE straight line of a sketch: the plane
   * through it along the sketch normal). Piece 1 = Common(solid, half-space on the normal side), piece 2 = Cut(solid, the same
   * half-space): the pieces share the cut face exactly and their volumes add up to the solid's. Ids '<body>@<split>#1' / '#2', faces
   * '<name>@<split>#<side>', the cut face '<split>.cut:<side>' (brep-bodies.js). Any other sketch (several lines, arcs, splines, or a
   * line with a depth) is splitChain below.
   */
  BODY.split = async (f) => {
    unfocus();
    if (!bodies.length) fail(t('model.brep_bodies.split.no_bodies'));
    if (!f.tool) fail(t('model.brep_bodies.split.pick_tool'));
    let pl;
    if (f.tool.kind === 'sketch') {
      const { sk, frame } = sketchOf(ctx, f.tool.sketch);
      const ents = sk.entities.filter((x) => !x.construction && x.type !== 'point');
      if (!ents.length) fail(t('model.brep_bodies.split.sketch_empty'));
      if (!(ents.length === 1 && ents[0].type === 'line') || f.depth > 0) return splitChain(f, sk, frame, ents);   // 0.15 MW.715
      const a = V.toWorld(frame, ...pointXY(sk, ents[0].p1)), b = V.toWorld(frame, ...pointXY(sk, ents[0].p2)), d = V.sub(b, a);
      if (V.len(d) < 1e-12) fail(t('model.brep_bodies.split.line_no_length'));
      pl = { o: a, n: V.cross(d, frame.n) };
    } else pl = planeOf(f.tool);
    const n = V.norm(pl.n);
    if (!n.every(Number.isFinite) || !pl.o.every(Number.isFinite)) fail(t('model.brep_bodies.split.tool_bad'));
    // 0.15 MW.703: a single cut may be moved along the plane's normal; `split` (the unmoved plane) is where the drag arrow is measured from
    const off = (f.pieces ?? 1) > 1 ? 0 : f.offset || 0, split = { o: pl.o.slice(), n: n.slice() };
    const fr = V.frameFor(n, V.add(pl.o, V.mul(n, off))), cutTag = `${f.id}.cut`;
    const scope = f.body ? [entryOf(f.body, 'body')] : bodies.slice();
    if ((f.pieces ?? 1) > 1) return splitEqual(f, n, scope);   // 0.15 MW.640: equal pieces, with pegs or dowels
    let crossed = 0;
    const gone = [];   // bodies wholly on the side that is not kept, left out after the loop
    for (const e of scope) {
      const A = await inNurbs(e);
      const made = [];
      try {
        const bb = e.box, centre = V.mul(V.add(bb.min, bb.max), 0.5);
        const big = 2 * V.len(V.sub(bb.max, bb.min)) + 2 * Math.abs(V.dot(V.sub(centre, fr.o), n)) + 1;
        const on = V.add(centre, V.mul(n, -V.dot(V.sub(centre, fr.o), n)));   // the centre of the body's box, put on the plane
        const o = V.sub(V.sub(on, V.mul(fr.x, big)), V.mul(fr.y, big));
        const sq = [[0, 0], [2 * big, 0], [2 * big, 2 * big], [0, 2 * big]].map((p, i, a) => ({ type: 'line', a: p, b: a[(i + 1) % 4], id: 's' + i }));
        const tool = made[made.push(topoToNurbs(prism({ outer: { segs: sq, circleCcw: true }, holes: [] }, { o, x: fr.x, y: fr.y, n: fr.n }, 0, big, () => cutTag), 'cut')) - 1];
        const half = (op) => { try { return E.boolean(A.h, tool, op, { require: 'exact', display: false }); } catch (x) { if (emptyBool(x)) return null; throw x; } };
        const pos = half('intersect'), neg = half('subtract'), v0 = E.measure(A.h).volume;
        const hasPos = !!pos && pos.volume > tiny(v0), hasNeg = !!neg && neg.volume > tiny(v0);
        if (pos) made.push(pos.solid); if (neg) made.push(neg.solid);
        if (hasPos && hasNeg) {
          crossed++;
          const piece = (r, side) => ({ id: `${e.id}@${f.id}#${side}`, side, h: renamed(r.solid, (nm) => (nm === cutTag ? `${cutTag}:${side}` : `${nm}@${f.id}#${side}`), 'piece') });
          const out = [];
          if (f.keep !== 'negative') out.push(piece(pos, 1));
          if (f.keep !== 'positive') out.push(piece(neg, 2));
          const at = bodies.indexOf(e);
          bodies.splice(at, 1, ...out.map((x) => ({ id: x.id, b: { engine: 'nurbs', h: x.h }, box: boxOfNurbs(x.h) })));
          if (!protect.has(e.b.h)) drop(e.b);
        } else if ((hasPos && f.keep !== 'negative') || (hasNeg && f.keep !== 'positive')) { /* the plane misses this body: it stays as it is */ }
        else gone.push(e);
      } finally { for (const h of made) dispose(K, { engine: 'nurbs', h }); if (A.made) dispose(K, { engine: 'nurbs', h: A.h }); }
    }
    // 0.15 MW.703: an offset that takes the plane outside is a warning, and the bodies stay whole
    if (!crossed && off) return { count: 0, split, warning: t('model.bodies.split.offset_outside', { body: scope.map((e) => BD.bodyLabel(part, e.id)).join(', ') }) };
    for (const e of gone) { bodies.splice(bodies.indexOf(e), 1); if (!protect.has(e.b.h)) drop(e.b); }
    if (!crossed) fail(f.body ? t('model.brep_bodies.split.no_cross_body', { body: BD.bodyLabel(part, f.body) }) : t('model.brep_bodies.split.no_cross'));
    if (!bodies.length) fail(t('model.brep_bodies.split.nothing_left'));
    return { count: crossed, split };
  };

  // ---------------------------------------------------------------------------------------------- the history
  const built = upTo === null ? builtCount(part) : Math.min(upTo, part.features.length);
  let first = 0, cached = null;
  const keys = checkpoints && !part.layoutLinks?.some((l) => l.partLink.place?.onto) ? prefixKeys(part) : null;   // MW.1810: such a link moves its steps as it builds   // after solving the sketches, so a rebuild of an unchanged part hashes the same
  if (keys) {
    const q = CP.list.findIndex((c) => c.res !== part.resolution || c.n > keys.length || c.key !== keys[c.n - 1]);
    if (q >= 0) cpDrop(q);
    const c = CP.list.filter((x) => x.n <= built).pop();
    if (c) {
      first = c.n; bodies = c.bodies.map((e) => ({ id: e.id, b: e.b, box: { min: e.box.min.slice(), max: e.box.max.slice() } })); alias = new Map(c.alias);
      for (const [k, v] of c.results) ctx.results.set(k, { ...v });
      for (const k of ['frames', 'rounds', 'candidates', 'axes', 'holeAxes', 'tools', 'refGeom', 'threads']) for (const [a, b] of c[k]) ctx[k].set(a, b);
      notes.push(...c.notes);
      linked = c.linked.slice();
      for (const x of linked) if (x.placed) (ctx.placed ||= new Map()).set(x.id, x.placed);
      if (bodies.some((e) => e.b.engine === 'smlib') && !S) S = await K.smlib();
      if (c.n === built && c.tables) cached = c;
    }
  } else if (!checkpoints) clearCheckpoints(), CP.K = K;
  let lastCp = CP.list.length ? CP.list[CP.list.length - 1] : null;
  const cpTake = (n) => {
    if (!keys || CP.list.some((c) => c.n === n)) return;
    while (CP.list.length && CP.list[CP.list.length - 1].n > n) cpDrop(CP.list.length - 1);
    while (CP.list.length >= CP_MAX && cpThin());
    const c = { n, key: keys[n - 1], res: part.resolution, bodies: bodies.map((e) => ({ id: e.id, b: e.b, box: { min: e.box.min.slice(), max: e.box.max.slice() } })), alias: new Map(alias), notes: notes.slice(), linked: linked.slice(), results: new Map([...ctx.results].map(([k, v]) => [k, { ...v }])), tables: null };
    for (const k of ['frames', 'rounds', 'candidates', 'axes', 'holeAxes', 'tools', 'refGeom', 'threads']) c[k] = new Map(ctx[k]);
    for (const e of c.bodies) hold(e.b);
    CP.list.push(c); lastCp = c;
  };

  // 0.15 MW.802: what body-made.js compares a body by; read once per solid
  const looks = new WeakMap();
  const lookAt = (e) => {
    let l = looks.get(e.b);
    if (!l) {
      const smlib = e.b.engine === 'smlib', m = engOf(e.b).measure(e.b.h);
      l = { names: engOf(e.b).faces(e.b.h).faces.map((x) => (smlib ? pcName(x.base ?? x.name) : x.base ?? x.name)), volume: m.volume, box: [...e.box.min, ...e.box.max] };
      looks.set(e.b, l);
    }
    return l;
  };

  // ---- one body on the mesh kernel, the others exact -------------------------------------------------------------------------
  // A step the exact kernel cannot build takes only its own body to the mesh kernel: that body's steps are built by `mesher`
  // (the mesh kernel on a part of just those steps) and shown beside the exact bodies. Whenever it cannot be told for certain
  // which body a step belongs to, or the mesh build of that body does not match the exact one, the whole part falls back as before.
  const groups = [];   // [{ id, ids: Set(feature ids), box, run: the mesh build, err: the Fallback that began it }]
  const REF_TYPES = new Set(['sketch', 'sketch3d', 'plane', 'axis', 'point']);
  const WHOLE_OPS = new Set(['combine', 'movebody', 'scalebody', 'split', 'separate', 'removebody', 'pathpattern', 'weld', 'offsetbody', 'lpattern', 'cpattern', 'pointpattern', 'mirror']);
  const refIds = (ref, kind) => (kind === 'face' ? [ref.name] : ref.faces).map((n) => featureOf(n));
  const groupOfRef = (ref, kind) => groups.find((g) => refIds(ref, kind).some((id) => g.ids.has(id)));
  /** The exact bodies and the mesh groups a step names: { hit: Set(body id), mine: Set(group), lost }. */
  function namedBy(f) {
    const hit = new Set(), mine = new Set();
    let lost = false;
    const refs = new Map();
    walkRefs(f, (ref, path, kind) => { refs.set(ref, kind); });
    for (const x of f.faces || []) if (x?.name) refs.set(x, 'face');   // a reference by name alone (a script's part)
    for (const x of f.edges || []) if (x?.faces) refs.set(x, 'edge');
    for (const [ref, kind] of refs) {
      const e = bodies.find((x) => x.b && (kind === 'face' ? resolveFace(rows(x.b), ref) : resolveEdge(rows(x.b), ref)));
      if (e) { hit.add(e.id); continue; }
      const g = groupOfRef(ref, kind);
      if (g) mine.add(g); else lost = true;
    }
    for (const id of [f.body, ...(f.bodies || [])]) {
      if (!id) continue;
      const g = groups.find((x) => x.id === id);
      if (g) mine.add(g); else if (bodies.some((e) => e.id === id)) hit.add(id);
    }
    for (const id of dependsOn(f)) { const g = groups.find((x) => x.ids.has(id)); if (g && !REF_TYPES.has(part.features.find((x) => x.id === id)?.type)) mine.add(g); }
    return { hit, mine, lost };
  }
  /** The mesh kernel on the reference features and the steps `ids`: → its result when every one of them built, else null. */
  async function meshTry(ids, over) {
    const run = await mesher();
    return run({ ...part, rollback: null, features: part.features.filter((x, j) => j < built && (ids.has(x.id) || REF_TYPES.has(x.type))).map((x) => over?.get(x.id) || x).map((x) => (x.op === 'new' ? { ...x, op: 'add' } : x)) });   // the mesh kernel has one body: a body's first step adds
  }
  async function meshRun(ids, over) {
    const r = await meshTry(ids, over);   // over (MW.1494): steps cut down to the faces of this one body
    return r && r.mesh && r.faces && r.mesh.triFace && r.stats && [...ids].every((id) => r.results.get(id)?.status === 'ok') ? r : null;
  }
  const meshBox = (r) => ({ min: [...r.stats.bbox.min], max: [...r.stats.bbox.max] });
  /** The box of an exact body's own surface (the running `box` of a body may be wider: an arc counts as its whole circle). */
  function exactBox(b, size) {
    const P0 = engOf(b).tessellate(b.h, { tol: 1e-3 * size }).mesh.positions, min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < P0.length; i++) { const k = i % 3; if (P0[i] < min[k]) min[k] = P0[i]; if (P0[i] > max[k]) max[k] = P0[i]; }
    return { min, max };
  }
  /** Step f joins the mesh group g: → false when the mesh kernel cannot build that body with it. */
  async function joinMesh(g, f) {
    const ids = new Set([...g.ids, f.id]), r = await meshRun(ids, g.over);
    if (!r) return false;
    g.ids = ids; g.run = r; g.box = meshBox(r);
    return true;
  }
  const saidByMesh = (g, f) => ctx.results.set(f.id, { ...g.run.results.get(f.id), bodies: [g.id], made: [{ id: g.id, from: [g.id] }] });
  /** The step the exact kernel refused (err): its body goes to the mesh kernel → true; false: the whole part must. */
  async function toMesh(i, f, err) {
    if (!mesher || !(err instanceof Fallback) || err.feature !== f.id) return false;
    try {
      const { hit, mine, lost } = namedBy(f);
      if (!lost && spansBodies(f, hit, mine)) return await toSeveral(i, f, err);
      if (lost || hit.size + mine.size > 1) return false;
      if (mine.size) { const [g] = mine; if (!(await joinMesh(g, f))) return false; saidByMesh(g, f); return true; }
      let ids = new Set(), over = new Map();
      let body = null;
      if (hit.size) {
        body = bodies.find((e) => hit.has(e.id));
        const steps = await stepsOf(i, body);
        if (!steps) return false;
        ({ ids, over } = steps);
      }
      ids.add(f.id);
      const r = await meshRun(ids, over);
      if (!r) return false;
      // a step that names no body is a body of its own only when it says so or stays clear of every other one
      if (!body && f.op !== 'new' && [...bodies, ...groups].some((e) => !boxesApart(e.box, meshBox(r), 1e-6))) return false;
      if (body) { bodies.splice(bodies.indexOf(body), 1); drop(body.b); }
      const g = { id: body ? body.id : f.id, ids, over, run: r, box: meshBox(r), err };
      groups.push(g); saidByMesh(g, f);
      return true;
    } catch (e) { if (e && e.code === 'krn.err.handle') throw e; return false; }
  }

  /** The steps that made the exact body, when the mesh build of them is this body (the same volume and box within the facets' error):
   *  → { ids: Set, over: the steps on several bodies cut down to the faces of this one } | null. */
  async function stepsOf(i, body) {
    const ids = new Set(), need = new Set([body.id]), over = new Map();
    for (let j = i - 1; j >= 0; j--) {
      const made = (ctx.results.get(part.features[j].id)?.status === 'ok' && ctx.results.get(part.features[j].id).made) || [];
      const own = made.filter((m) => need.has(m.id));
      if (!own.length) continue;
      const x = part.features[j], only = ctx.results.get(x.id).only;
      ids.add(x.id);
      if (only) over.set(x.id, { ...x, faces: own.flatMap((m) => only.faces[m.id] || []), ...(only.dir ? { _dir: only.dir } : {}) });
      for (const m of own) for (const from of m.from) need.add(from);
    }
    const base = await meshRun(ids, over), vol = engOf(body.b).measure(body.b.h).volume;
    const size = Math.max(1e-9, V.len(V.sub(body.box.max, body.box.min))), box3 = exactBox(body.b, size);
    if (!base || Math.abs(base.stats.volume - vol) > 0.01 * vol || [0, 1, 2].some((k) => Math.abs(base.stats.bbox.min[k] - box3.min[k]) > 0.01 * size || Math.abs(base.stats.bbox.max[k] - box3.max[k]) > 0.01 * size)) return null;
    return { ids, over };
  }
  // 0.17 MW.1494: Offset face, Move face and Merge faces with faces on several bodies hand over every body they touch.
  const SEVERAL = new Set(['offsetface', 'moveface', 'mergefaces']);
  const everyBody = (f) => f.type === 'mergefaces' && f.all === true && !f.faces?.length;
  const spansBodies = (f, hit, mine) => SEVERAL.has(f.type) && !f.copy && (hit.size + mine.size > 1 || (everyBody(f) && bodies.length + groups.length > 1));
  /** Each touched body gets the step with its own faces. All of them build, or none is changed and the step says which body and why. */
  async function toSeveral(i, f, err) {
    if (!mesher) return false;
    const units = new Map();   // exact body or mesh group → its faces, the body of the first picked face first
    const unit = (x) => units.get(x) || units.set(x, []).get(x);
    for (const ref of f.faces || []) {
      const x = bodies.find((e) => e.b && resolveFace(rows(e.b), ref)) || groupOfRef(ref, 'face');
      if (!x) return false;
      unit(x).push(ref);
    }
    if (everyBody(f)) for (const x of [...bodies, ...groups]) unit(x);
    if (units.size < 2) return false;
    // an edge the step runs along or turns about may lie on any of the bodies: it is measured here, once
    let line = null;
    const edge = f.turn?.axis?.edge || f.dir?.edge;
    if (edge) {
      for (const e of bodies) {
        const got = e.b && resolveEdge(rows(e.b), edge);
        if (got && got.row.a && got.row.b && got.row.type === 'line') { line = { d: V.norm(V.sub(got.row.b, got.row.a)), a: got.row.a }; break; }
      }
      if (!line) return false;
    }
    const through = f.turn?.through?.p ? { kind: 'fixed', p: f.turn.through.p } : f.turn?.through;
    let turnAt = through, along = null;
    const done = [], name = (id) => BD.bodyLabel(part, id);
    const refuse = (why, x, faces, info) => {
      const r = ctx.results.get(f.id);
      // MW.1766: the panel reads the code: the body that refused says whether a smaller size may fit
      if (info?.code) r.info = { ...r.info, code: info.code }; else if (r.info?.code) delete r.info.code;
      r.status = 'error';
      r.message = faces.length ? t('offsetface.err.on_body', { why, face: wordsOfFace(part, faces[0].name), body: name(x.id) }) : why;
      return true;
    };
    for (const [x, faces] of units) {
      const exactOne = !x.run;
      const steps = exactOne ? await stepsOf(i, x) : { ids: new Set(x.ids), over: x.over };
      if (!steps) return refuse(t('moveface.err.krn_body', { body: name(x.id) }), x, faces);
      const { ids } = steps;
      ids.add(f.id);
      const copy = { ...f, ...(everyBody(f) ? {} : { faces }), ...(line ? { _line: line } : {}), ...(along ? { _dir: along } : {}) };
      if (copy.turn && turnAt) copy.turn = { ...copy.turn, through: turnAt };
      const over = new Map(steps.over || []).set(f.id, copy);
      const run = await meshTry(ids, over), got = run?.results.get(f.id);
      if (!run?.mesh || !run.faces || !run.mesh.triFace || !run.stats || [...ids].some((id) => run.results.get(id)?.status !== 'ok')) return refuse(got?.message || t('moveface.err.krn_body', { body: name(x.id) }), x, faces, got?.info);
      if (f.turn && !turnAt && got.info?.turnedFaces) turnAt = { kind: 'fixed', p: got.info.turnedFaces.through };
      if (edge && !f.turn && !along && got.info?.movedFace) along = got.info.movedFace.dir;
      done.push({ x, exactOne, ids, over, run, got, faces: faces.length, volume0: exactOne ? engOf(x.b).measure(x.b.h).volume : x.run.stats.volume });
    }
    // every body built: now they change
    for (const d of done) {
      const g = d.exactOne ? { id: d.x.id, err } : d.x;
      Object.assign(g, { ids: d.ids, over: d.over, run: d.run, box: meshBox(d.run) });
      if (d.exactOne) { bodies.splice(bodies.indexOf(d.x), 1); drop(d.x.b); groups.push(g); }
      d.id = g.id;
    }
    const key = { offsetface: 'offsetFace', moveface: f.turn ? 'turnedFaces' : 'movedFace', mergefaces: 'mergedFaces' }[f.type];
    const parts = done.map((d) => d.got.info?.[key]).filter(Boolean), sum = (k) => parts.reduce((s, p) => s + (p[k] || 0), 0), all = (k) => parts.flatMap((p) => p[k] || []);
    const info = parts.length ? { ...parts[parts.length - 1] } : {};
    if (f.type === 'mergefaces') Object.assign(info, { groups: sum('groups'), faces: sum('faces'), into: all('into'), gone: all('gone') });
    else Object.assign(info, { faces: all('faces'), checked: parts.every((p) => p.checked), ...(parts.some((p) => p.walls) ? { walls: all('walls') } : {}),
      bodies: done.map((d) => ({ id: d.id, name: name(d.id), faces: d.faces, volume0: d.volume0, volume: d.run.stats.volume })),
      volume0: done.reduce((s, d) => s + d.volume0, 0), volume: done.reduce((s, d) => s + d.run.stats.volume, 0), ...(key === 'movedFace' ? { area: sum('area'), moved: sum('moved') } : {}) });
    const warning = done.map((d) => d.got.warning).find(Boolean), made = done.map((d) => d.id);
    ctx.results.set(f.id, { status: 'ok', info: { [key]: info }, ...(warning ? { warning } : {}), bodies: made, made: made.map((id) => ({ id, from: [id] })) });
    return true;
  }

  // ---- 0.16 MW.1625: Deform, wrap round an axis, with several bodies ------------------------------------------------------------
  // Each chosen body is bent from its triangles as it stands in the build (so letters sketched on a plate need no plate to be rebuilt),
  // with one shared start, length and cut. From then on it is a body on the mesh side (groups), marked `wrap`: it keeps its id, name and
  // face names, and it cannot be rebuilt from its steps, so a later step that names it says so.
  const wrapGroup = () => groups.some((g) => g.wrap);
  function wrapBodies(i, f) {
    const r = ctx.results.get(f.id), refuse = (message) => { r.status = 'error'; r.message = message; };
    const prob = deformRefusal(f);
    if (prob) return refuse(t(prob.key, prob.vars));
    const name = (id) => BD.bodyLabel(part, id);
    let order = [];
    for (let j = i - 1; j >= 0; j--) { const x = ctx.results.get(part.features[j].id); if (x?.status === 'ok' && Array.isArray(x.bodies)) { order = x.bodies; break; } }
    const all = [...new Set([...order, ...bodies.map((e) => e.id), ...groups.map((g) => g.id)])];
    const picked = [];
    for (const id of all.filter((x) => f.bodies.includes(x))) {
      const x = bodies.find((e) => e.id === id), g = groups.find((e) => e.id === id);
      if (x || g) picked.push({ id, x, g });
    }
    const lost = f.bodies.find((id) => !picked.some((p) => p.id === id));
    if (lost) return refuse(deformWords('deform.err.body_gone', { name: name(lost) }));
    const locked = picked.find((p) => BD.isShapeLocked(part, p.id));
    if (locked) return refuse(t('bodies.locked.why', { name: name(locked.id) }));
    // every body's triangles, cut to the same chord
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const p of picked) { const b = p.x ? p.x.box : p.g.box; for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], b.min[k]); hi[k] = Math.max(hi[k], b.max[k]); } }
    const chord = tol || Math.min(0.05, Math.max(0.004, 2.5e-4 * Math.max(1e-6, V.len(V.sub(hi, lo)))));
    for (const p of picked) {
      if (p.g) { p.tb = { mesh: p.g.run.mesh, faces: p.g.run.faces, edges: p.g.run.edges, stats: p.g.run.stats }; continue; }
      p.tb = tables(p.x.b, engOf(p.x.b), { tol: chord, pcName, smlib: p.x.b.engine === 'smlib', order: orderOf(part) });
    }
    const eff = deformEff(f), ax = resolveDir(f.dir, ctx), frame = sharedFrame(eff, ax, picked.map((p) => p.tb.mesh));
    if (!frame) return refuse(t('deform.err.flat'));
    const at = stations(frame, picked.map((p) => p.tb.mesh));
    // all or none: every body is checked and built before one is changed
    let tris = 0;
    try {
      for (const p of picked) {
        const cut = sliceAt(p.tb.mesh, frame.origin, frame.axis, at);
        if ((tris += cut.indices.length / 3) > DEFORM_MAX_TRIS) throw Object.assign(new Error('deform: too many triangles'), { tooMany: true, tris });   // i18n-ignore: developer error, worded below
        const { R: rad, reach } = bendReach(cut.positions, frame.o);
        if (reach >= rad * 0.999) return refuse(deformWords(f.by === 'radius' ? 'deform.err.bend_radius_body_by' : 'deform.err.bend_radius_body', { name: name(p.id), radius: String(+rad.toFixed(3)), reach: String(+reach.toFixed(3)) }));
        p.out = bendTables(p.tb, frame, at);
        if (!(p.out.info.volume > 0)) return refuse(deformWords('deform.err.not_solid_body', { name: name(p.id) }));
      }
    } catch (e) {
      if (!e.tooMany) throw e;
      return refuse(t('deform.err.too_many', { tris: String(Math.round(e.tris)), cap: String(DEFORM_MAX_TRIS), edge: String(+frame.maxEdge.toFixed(3)) }));
    }
    let radius = 0;   // the farthest the bodies reach from the axis: the size the handles are drawn at
    for (const p of picked) {
      const P = p.tb.mesh.positions;
      for (let k = 0; k < P.length; k += 3) { const q = V.sub([P[k], P[k + 1], P[k + 2]], frame.origin); radius = Math.max(radius, V.len(V.sub(q, V.mul(frame.axis, V.dot(q, frame.axis))))); }
    }
    const err = new Fallback(f.id, 'feature_type', { label: FEATURE_LABELS[f.type] || f.type });
    for (const p of picked) {
      const g = p.g || { id: p.id };
      Object.assign(g, { wrap: true, err: g.err || err, ids: new Set([...(g.ids || [p.id, ...p.id.match(/f\d+/g)]), f.id]), run: { ...(g.run || {}), ...p.out.tb, results: new Map() }, box: { min: [...p.out.tb.stats.bbox.min], max: [...p.out.tb.stats.bbox.max] } });
      if (p.x) { bodies.splice(bodies.indexOf(p.x), 1); drop(p.x.b); groups.push(g); }
    }
    const sum = (k) => picked.reduce((s, p) => s + p.out.info[k], 0), made = picked.map((p) => p.id);
    const info = { origin: frame.origin, axis: frame.axis, radius, kind: f.kind, length: frame.length, maxEdge: frame.maxEdge, volume0: sum('volume0'), volume: sum('volume'), tris0: sum('tris0'), tris: sum('tris'), moved: sum('moved'), kept: sum('kept'), flat: sum('flat'), curved: sum('curved'),
      bodies: picked.map((p) => ({ id: p.id, name: name(p.id) })) };
    ctx.results.set(f.id, { status: 'ok', info: { deformed: info }, ...(frame.hi - frame.lo < 1e-9 * frame.length ? { warning: t('deform.warn.outside', { length: String(+frame.length.toFixed(3)) }) } : {}),
      bodies: all.filter((id) => bodies.some((e) => e.id === id) || groups.some((g) => g.id === id)), made: made.map((id) => ({ id, from: [id] })) });
  }

  // MW.1508: a step linked from another part file. Its bodies, or its faces and curves, stay beside the exact bodies (krn-linked.js).
  /** → false when they cannot be read here: the step then goes the way of every other import. */
  async function linkStep(f, r) {
    let tb;
    if (f.lref) {
      ctx.refs = [];   // kernel.js leaves the step here, moved to its place
      const out = KF.import(f, ctx);
      tb = appendRefs({ mesh: null, faces: [], edges: [] }, ctx.refs);
      if (out.warning) r.warning = out.warning;
    } else {
      if (!linker) return false;
      const run = (await linker())({ ...part, rollback: null, features: [{ ...f, buildWhen: undefined }] }), res = run.results.get(f.id);
      if (res?.status !== 'ok' || !run.mesh?.triFace || !run.faceBody) return false;
      tb = { mesh: run.mesh, faces: run.faces, edges: run.edges, faceBody: run.faceBody, bodies: run.bodies, stats: run.stats };
      ctx.candidates.set(f.id, run.candidates.get(f.id) || []);
      if (res.solids) r.solids = res.solids;
    }
    r.made = tb.bodies.map((b) => ({ id: b.id, from: [] }));   // the Bodies list and the tree put the step under its bodies (history-folders.js)
    linked.push({ ...LK.linkedEntry(f.id, tb), ...(ctx.placed?.has(f.id) ? { placed: ctx.placed.get(f.id) } : {}) });
    return true;
  }
  /** Does the mesh kernel refuse step i as well? What only the exact build cannot do with a linked face is no mistake in the step. */
  const refusedToo = async (i, f) => !!linker && (await linker())({ ...part, rollback: null, features: part.features.slice(0, i + 1) }).results.get(f.id)?.status !== 'ok';

  const when = conditionStates(part);   // 0.14 MW.227
  let holding = false;
  for (let i = first; i < part.features.length; i++) {
    const f = part.features[i];
    if (progress && built) progress(Math.min(1, i / built));
    if (step && i < built) step(f.id, i + 1, built);   // 0.16 MW.1349: the step the engine is on, for Stop
    const r = { status: 'ok' };
    ctx.results.set(f.id, r);
    if (i >= built) { r.status = 'rolled'; continue; }
    if (f.suppressed) { r.status = 'suppressed'; continue; }
    const w = when.get(f.id);
    if (w?.off) { r.status = 'suppressed'; r.when = true; continue; }
    if (w?.error) r.warning = t('when.error', { error: w.error });
    const blocked = (f.type === 'weld' && f.along ? [] : dependsOn(f.partLink ? { ...f, partLink: undefined } : f)).map((d) => [d, ctx.results.get(d)]).find(([, x]) => !x || x.status !== 'ok');   // MW.1690: a lost path is said by the step itself
    if (blocked) {
      const g = part.features.find((x) => x.id === blocked[0]);
      r.status = 'skipped';
      r.message = g ? t(NEEDS_KEY[blocked[1]?.status] || 'model.kernel.needs.not_built', { name: g.name }) : t('model.kernel.needs.gone');
      continue;
    }
    if (f.type === 'import' && f.reference === true && f.mesh) continue;   // 0.14 MW.248: a reference body is shown (refimport.js), never built: the exact kernel keeps going
    if (held?.has(f.id)) { r.status = 'skipped'; r.held = held.get(f.id); holding = true; continue; }
    const placeLost = placeLinks(f, ctx);   // MW.1810: before the step, with the exact build's own faces and points
    const onLink = linked.length > 0 && LK.usesLinked(f, linked);   // MW.1508
    if (f.type === 'import' && (f.lk || f.lref)) {
      if (placeLost) r.warning = placeLost;
      if (await linkStep(f, r)) { if (keys && !groups.length && !holding && i + 1 === built) cpTake(i + 1); continue; }
    } else if (onLink) {
      const apart = LK.linkedBody(f, linked);
      if (apart && BD.BODY_EXACT_ONLY.includes(f.type)) { r.status = 'error'; r.message = t('mw1508.apart', { body: BD.bodyLabel(part, apart) }); continue; }
      if (apart || !ON_LINKED.has(f.type)) throw new Fallback(f.id, 'feature_type', { label: FEATURE_LABELS[f.type] || f.type });
    }
    if (f.type === 'deform' && f.bodies?.length) { wrapBodies(i, f); continue; }   // 0.16 MW.1625
    if (groups.length) {
      const { hit, mine } = namedBy(f), every = WHOLE_OPS.has(f.type) && !f.bodies?.length && !f.features?.length && !f.faces?.length;
      if ([...mine].some((g) => g.wrap) || (every && wrapGroup())) { r.status = 'error'; r.message = deformWords('deform.err.after_wrap'); continue; }   // MW.1625
      if (spansBodies(f, hit, mine) && (mine.size || !KRN_BUILT.has(f.type)) && !hasRules(f)) { if (await toSeveral(i, f, groups[0].err)) continue; throw groups[0].err; }
      if (every || mine.size > 1 || (mine.size && (hit.size || REF_TYPES.has(f.type))) || (hasRules(f))) throw groups[0].err;
      if (mine.size) { const [g] = mine; if (!(await joinMesh(g, f))) throw g.err; saidByMesh(g, f); continue; }
    }
    // an import is built here only from its exact solids, while its triangles are the ones they were read with
    const exactImport = f.type === 'import' && f.topo && f.mesh && f.topoKey === meshKey(f.mesh) && !f.lk && !f.refSolids?.length;
    if (!KRN_BUILT.has(f.type) && !exactImport) {
      const e = new Fallback(f.id, 'feature_type', { label: FEATURE_LABELS[f.type] || f.type });
      if (await toMesh(i, f, e)) continue;
      throw e;
    }
    ctx.solveInfo = null;
    // MW.946: this step's face and edge references against the bodies as they are now (which piece; which are lost)
    let refs = 0;
    walkRefs(f, () => { refs++; });
    if (refs && (liveBodies().length || linked.length)) {
      try {
        const all = [...allRows()];
        const c = checkRefs(f, all.flatMap((R) => R.faces.map((x) => ({ name: x.name, at: x.row.at, line: x.line, aka: x.aka }))), all.flatMap((R) => R.edges.map((e) => ({ faces: e.faces, at: e.at, lines: e.lines }))));
        if (c.stamps.length) r.stamps = c.stamps;
        if (c.lost.length) r.lost = c.lost;
      } catch (e2) { if (e2 && e2.code === 'krn.err.handle') throw e2; }
    }
    // ORS4.20: a sketch's projected edges are found among the exact body's own edges (kernel.js's sketch step asks)
    ctx.edgesNow = () => { const L = [...allRows()]; return L.length ? L.flatMap((R) => R.edges.map((e) => ({ ...e.row, faces: e.faces, at: e.at }))) : null; };
    // 0.14 MW.360: the facets of the exact bodies as they stand (a cut or an outline in a sketch is found again in them)
    ctx.meshNow = () => {
      const L = liveBodies(), beside = LK.linkedFacets(linked);   // MW.1508: the linked bodies too, as on the mesh kernel
      if (!L.length && !beside.length) return null;
      const bx = unionBox(), tol = 0.001 * Math.max(1, V.len(V.sub(bx.max, bx.min))), pos = [], idx = [];
      for (const bd of L) {
        const m = engOf(bd).tessellate(bd.h, { tol }).mesh, base = pos.length / 3;
        for (const v of m.positions) pos.push(v);
        for (const i of m.indices) idx.push(i + base);
      }
      for (const m of beside) { const base = pos.length / 3; for (const v of m.positions) pos.push(v); for (const i of m.indices) idx.push(i + base); }
      return { positions: Float32Array.from(pos), indices: Uint32Array.from(idx) };
    };
    ctx.followed ||= new Map();
    const startList = bodies.map((e) => ({ id: e.id, b: e.b, box: { min: e.box.min.slice(), max: e.box.max.slice() } })), alias0 = new Map(alias), notes0 = notes.length;
    curFrac = (x) => { if (progress && built) progress(Math.min(1, (i + x) / built)); };   // MW.1530: how far the step itself is
    protect = new Set(startList.map((e) => e.b.h)); fresh = 0; curF = f; fi = -1; body = null; box = freshBox();
    if (bodies.length === 1) focus(0);   // one body: the whole feature works on it, as before; with several, each feature step picks its own
    try {
      let out;
      if (TOOLS[f.type]) out = await TOOLS[f.type](f, ctx);
      else if (BODY[f.type]) out = await BODY[f.type](f);
      else {
        ctx.faceAt = f.type === 'plane' && f.mode === 'tangent' && f.face ? await ctx.faceAtFor(f.face) : null;   // MW.1458
        if (f.type === 'plane' || f.type === 'axis' || f.type === 'point') await ctx.curvesFor(f);   // MW.1548
        out = KF[f.type](f, ctx) || {};
      }   // sketch, plane, axis, point: kernel.js's own (no solid is made)
      if (out.solve) r.solve = out.solve;
      if (out.sketch3d) r.sketch3d = out.sketch3d;   // 0.16 MW.1469
      if (placeLost) r.warning = placeLost;
      if (out.warning) r.warning = out.warning;
      if (out.count) r.count = out.count;
      if (out.cornerMeets) r.cornerMeets = out.cornerMeets;   // MW.1623
      if (out.rimInside !== undefined) { r.rimInside = out.rimInside; r.rimOutside = out.rimOutside; }   // MW.1668
      if (out.cornerMade) r.cornerMade = out.cornerMade;
      if (out.spinAngle) r.spinAngle = out.spinAngle;   // 0.15 MW.652
      if (out.rivet) r.rivet = out.rivet;   // 0.15 MW.734
      if (out.boards) r.boards = out.boards;   // 0.14 MW.427: the sizes of the boards, for the cut list
      if (out.broken) r.broken = out.broken;
      if (out.info) r.info = out.info;   // 0.15: Boundary fill's cells
      if (out.pattern) r.pattern = out.pattern;   // 0.14 MW.171
      if (out.split) r.split = out.split;   // 0.15 MW.703: the plane a Split's arrow is measured from
      if (out.pocket) r.pocket = out.pocket;   // 0.15 MW.735: the way out, for the view's arrow and the tree's value
      if (out.move) r.move = out.move;   // 0.14 MW.183
      if (out.pipe) r.pipe = out.pipe;   // 0.14 MW.243: the center line's length and bends, for the panel
      if (out.gordon) r.gordon = out.gordon;   // a loft's guide curves: how closely it follows them, for the panel
      if (out.loftEnds) r.loftEnds = out.loftEnds;   // MW.1662: the curvature ends as measured, for the panel
      if (out.through) r.through = out.through;   // MW.1775: the angle left at the sections crossed square
      if (out.loft) r.loft = out.loft;   // MW.1519: the loops along a centerline
      if (out.weld) r.weld = out.weld;   // 0.15: the joints found and what was welded, for the panel
      if (out.tools) {
        ctx.tools.set(f.id, out.tools);
        const keeping = BD.keepsRemoved(f), taken = keeping ? await removedBy(f, out.tools) : [];   // 0.15 MW.680
        const cutting = out.tools.length > 0 && out.tools.every((tl) => tl.op === 'cut');
        const volumeNow = () => { try { return bodies.reduce((a, e) => a + (e.b ? engOf(e.b).measure(e.b.h).volume : 0), 0); } catch (e1) { if (e1 && e1.code === 'krn.err.handle') throw e1; return null; } };
        unfocus();
        const before = cutting ? volumeNow() : null;
        if (bodies.length === 1) focus(0);
        try { await apply(f, r, out.tools); unfocus(); } catch (e) { for (const h of taken) dispose(K, { engine: 'nurbs', h }); throw e; }
        if (taken.length) keepBodies(f, taken); else if (keeping) r.warning = t('model.bodies.removed_none');
        unfocus();
        // a step that also reaches a body on the mesh kernel is built there too; one that would grow it cannot be kept apart
        let onMesh = false;
        for (const g of groups) {
          if (out.tools.every((tl) => tl.op === 'new')) break;   // MW.1602
          if (!out.tools.some((tl) => { const b = tl.topo?.box || tl.box; return f.end === 'through' || !b || !boxesApart(b, g.box, 1e-6); })) continue;
          if (g.wrap) fail(deformWords('deform.err.after_wrap'));   // MW.1625
          if (out.tools.some((tl) => tl.op === 'add') || !(await joinMesh(g, f))) throw g.err;
          onMesh = true;
        }
        const after = before === null ? null : volumeNow();
        if (cutting && !onMesh && !r.warning && after !== null && Math.abs(before - after) <= 1e-9 * Math.max(1, Math.abs(before))) r.warning = t('model.kernel.cut_missed');
      }
      unfocus();
      // 0.15 MW.802: which bodies this step changed or made, asked before the old solids go. A record only: a solid that cannot be measured never fails the step
      if (r.status === 'ok') { try { r.made = out.made || madeBy(f, startList, bodies, lookAt); if (out.only) r.only = out.only; if (r.made.gone?.length) r.gone = r.made.gone; } catch (e1) { if (e1 && e1.code === 'krn.err.handle') throw e1; } }
      // The smlib engine meshes a Boolean's result only when it holds spline geometry: an analytic result that came out open
      // (a face missing) would go on into the next step. Every smlib body this step made or changed is meshed once here, at the
      // chord of the view, and a body whose mesh does not close is refused on this step (the engine's own check, `bool_open`).
      // The last step's bodies are meshed for the view anyway (tables), which refuses the same way.
      if (r.status === 'ok' && S && !(i + 1 === built && wantMesh)) {
        const had = new Set(startList.map((e) => e.b.h));
        const changed = bodies.filter((e) => e.b && e.b.engine === 'smlib' && !had.has(e.b.h));
        if (changed.length) {
          const bx = unionBox(), chord = displayChord(Math.max(1e-6, V.len(V.sub(bx.max, bx.min))), tol);
          for (const e of changed) if (!S.tessellate(e.b.h, { tol: chord }).closed) throw new Refuse('bool_open');
        }
      }
      const live = new Set(bodies.map((e) => e.b.h));
      for (const e of startList) if (!live.has(e.b.h)) drop(e.b);
      if (r.status === 'ok') r.bodies = bodies.map((e) => e.id);
    } catch (e0) {
      const e = refused(f, e0);
      // whatever this feature made is freed; the bodies are the ones it found
      const mine = [...bodies.filter((e2) => e2.b).map((e2) => e2.b), ...(body ? [body] : [])];
      for (const b2 of mine) if (!protect.has(b2.h)) drop(b2);
      bodies = startList; body = null; fi = -1; box = freshBox(); alias = alias0; notes.length = notes0;
      if (e && e.code === 'krn.err.handle') throw e;
      if (e instanceof Fallback || !(e instanceof FeatureError)) {
        const fb = e instanceof Fallback ? e : new Fallback(f.id, 'error', { error: e && e.message ? e.message : String(e) });
        ctx.tools.delete(f.id);
        if (retry && retryInSmlib(fb)) throw fb;   // buildExact asks the smlib engine about the whole history first
        if (await toMesh(i, f, fb)) continue;
        throw fb;
      }
      if (onLink && !(await refusedToo(i, f))) { ctx.tools.delete(f.id); throw new Fallback(f.id, 'feature_type', { label: FEATURE_LABELS[f.type] || f.type }); }   // MW.1508
      // a mistake in the feature, as on the mesh kernel: it is skipped and the body stays as it was
      r.status = 'error'; r.message = e.message;
      if (e.at) r.at = e.at;
      if (e.info) r.info = e.info;   // MW.1712: a refused size says which and, where known, the largest
      if (e.tool) r.tool = e.tool;   // 0.16 MW.1188
      if ((f.type === 'sketch' || f.type === 'sketch3d') && ctx.solveInfo) r.solve = ctx.solveInfo;
      ctx.tools.delete(f.id);
    }
    protect = new Set();
    // keep the state after this feature when it changed the bodies (and after the last one built, whatever it was)
    if (keys && !groups.length && !holding && (i + 1 === built || !lastCp || sig(lastCp.bodies) !== sig(bodies))) cpTake(i + 1);
  }
  if (groups.length && !bodies.length && !wrapGroup()) throw groups[0].err;   // nothing is left exact: the whole part, as before (MW.1625: wrapped bodies stay as they are)
  for (const id of [...ctx.threads.keys()]) if (ctx.results.get(id)?.status !== 'ok') ctx.threads.delete(id);
  const tBuild = performance.now() - t0;
  const out = { resumed: first, ...(ctx.placed?.size ? { placed: [...ctx.placed] } : {}), ...(ctx.followed?.size ? { followed: [...ctx.followed] } : {}), results: ctx.results, mesh: null, stats: null, bodies: [], faceBody: [], frames: ctx.rounds.size ? new Map([...ctx.frames, ...ctx.rounds]) : ctx.frames, candidates: ctx.candidates, axes: ctx.axes, holeAxes: ctx.holeAxes, refGeom: ctx.refGeom, faces: null, edges: null, named: false, threads: ctx.threads,
    krn: { engine: bodies.some((e) => e.b.engine === 'smlib') ? 'smlib' : 'nurbs', method: 'exact', smlib: !!S, resumed: first, ...(notes.length ? { notes: notes.slice() } : {}), ms: { build: tBuild, tables: 0 } },
    solid: bodies.length ? { engine: bodies[0].b.engine, handle: bodies[0].b.h } : null, solids: bodies.map((e) => ({ id: e.id, engine: e.b.engine, handle: e.b.h })) };
  if (held?.size) out.krn.held = [...held].map(([feature, h]) => ({ feature, ...h }));
  if (groups.length) {
    const { feature, why, vars } = groups[0].err;
    out.krn.fallback = { feature, why, vars, partial: true, bodies: groups.map((g) => g.id), exact: bodies.length, ...(groups.every((g) => g.wrap) ? { wrap: true } : {}) };   // wrap (MW.1625): nothing went wrong, the bodies are wrapped
    for (const g of groups) for (const k of ['frames', 'threads', 'sheetmetal', 'toolBoxes']) for (const [a, b] of g.run[k] || []) if (g.ids.has(a)) (out[k] ||= new Map()).set(a, b);
  }
  if (linked.length) out.linked = LK.linkedSolids(linked);   // MW.1508: the file writers must know what is not among the solids
  if ((bodies.length || groups.length || linked.length) && wantMesh) {
    const own = bodies.length + groups.length > 0, bb = own ? unionBox() : { min: [0, 0, 0], max: [1, 1, 1] };
    for (const g of groups) for (let k = 0; k < 3; k++) { bb.min[k] = Math.min(bb.min[k], g.box.min[k]); bb.max[k] = Math.max(bb.max[k], g.box.max[k]); }
    const size = Math.max(1e-6, V.len(V.sub(bb.max, bb.min))), chord = displayChord(size, tol);
    if (step) step(null, built, built, 'display');   // the steps are built: what runs now is the picture and the tables (a part of very many faces takes its time here)
    let tb;
    if (!own) tb = LK.noTables(chord);
    else if (cached && cached.tables && cached.tables.tol === chord) tb = copyTables(cached.tables);
    else {
      const meshed = groups.map((g) => ({ e: { id: g.id }, tb: { mesh: g.run.mesh, faces: g.run.faces, edges: g.run.edges, stats: { ...g.run.stats, centroid: meshMass(g.run.mesh).centre, method: 'approximate', measured: { method: 'approximate', by: 'mesh', verified: true } } } }));
      try { tb = tablesAll(bodies, { tol: chord, pcName, engOf, order: orderOf(part), meshed }); }
      catch (e0) { const e = refused({ id: lastBuilt(part, ctx) }, e0); if (e && e.code === 'krn.err.handle') throw e; if (e instanceof Fallback) throw e; throw new Fallback(lastBuilt(part, ctx), 'error', { error: e && e.message ? e.message : String(e) }); }
      // the finished part's tables stay with its checkpoint (a copy: the page takes the arrays it is sent)
      const c = keys && CP.list.find((x) => x.n === built);
      if (c) { for (const x of CP.list) x.tables = null; c.tables = { ...copyTables(tb), tol: chord }; }
    }
    Object.assign(out, LK.withLinked(tb, linked));
    BD.paintRemoved(part, out);   // 0.15 MW.680
    out.named = true;
    out.krn.method = out.stats.method; out.krn.measure = out.stats.measured;
    if (out.stats.why) out.krn.why = out.stats.why;
    out.krn.ms.tables = performance.now() - t0 - tBuild;
  }
  if (!keys && bodies.length) { /* nothing keeps the bodies: the caller reads result.solids and frees them (freeBuild) */ }
  return out;
}
/** Free the solid of a build made without checkpoints (krn-worker.js, after it has read result.solid). */
export function freeBuild(K, result) { for (const x of (result && result.solids) || []) if (!CP.held.has(x.handle)) dispose(K, { engine: x.engine, h: x.handle }); }

const copyTables = (tb) => ({ mesh: Object.fromEntries(Object.entries(tb.mesh).map(([k, v]) => [k, ArrayBuffer.isView(v) ? v.slice() : Array.isArray(v) ? v.slice() : v])), stats: JSON.parse(JSON.stringify(tb.stats)), faces: tb.faces.map((x) => ({ ...x })), edges: tb.edges.map((x) => ({ ...x })), bodies: tb.bodies.map((x) => ({ ...x })), faceBody: tb.faceBody.slice() });
/**
 * The exact box of plain topology in the world axes: its vertices, and the extreme of every circle or ellipse arc along each axis
 * (where the arc reaches it), not the circle's bounding sphere. Sphere and torus faces are taken by their sphere (an over-estimate).
 */
export function exactBoxOfTopo(tp) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const put = (p) => { for (let k = 0; k < 3; k++) { if (p[k] < min[k]) min[k] = p[k]; if (p[k] > max[k]) max[k] = p[k]; } };
  for (const p of tp.vertices) put(p);
  for (const e of tp.edges) {
    const c = e.c;
    if (c.kind !== 'circle' && c.kind !== 'ellipse') continue;
    const a = c.a, b = c.b ?? c.a, at = (th) => [0, 1, 2].map((k) => c.c[k] + a * Math.cos(th) * c.x[k] + b * Math.sin(th) * c.y[k]);
    const [t0, t1] = e.t, span = t1 - t0, full = Math.abs(span) >= TAU - 1e-12;
    for (let k = 0; k < 3; k++) for (const th of [Math.atan2(b * c.y[k], a * c.x[k]), Math.atan2(b * c.y[k], a * c.x[k]) + Math.PI]) if (full || wrap(th - t0) <= span + 1e-12) put(at(full ? th : t0 + wrap(th - t0)));
  }
  for (const fc of tp.faces) if (fc.s.kind === 'sphere' && !tp.edges.some((e) => e.c.kind === 'circle')) { const r = fc.s.r; put([fc.s.o[0] - r, fc.s.o[1] - r, fc.s.o[2] - r]); put([fc.s.o[0] + r, fc.s.o[1] + r, fc.s.o[2] + r]); }
  return { min, max };
}
function boxOfTopo(tp) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const put = (p, r = 0) => { for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p[k] - r); max[k] = Math.max(max[k], p[k] + r); } };
  for (const p of tp.vertices) put(p);
  for (const e of tp.edges) if (e.c && (e.c.kind === 'circle' || e.c.kind === 'ellipse')) put(e.c.c, Math.max(e.c.a, e.c.b));
  for (const fc of tp.faces) if (fc.s.kind === 'sphere') put(fc.s.o, fc.s.r); else if (fc.s.kind === 'torus') put(fc.s.o, fc.s.R + fc.s.r);
  return { min, max };
}

/**
 * Draft on plain exact topology: the picked flat faces get their new planes (newPlane: Map(face number → { n, d, o })); every
 * corner one of them touches is the point its three planes now share, and every edge between moved corners the straight line
 * between them. Exact for what it takes: at every such corner exactly three faces meet and all three are flat, and every edge
 * there is straight. Anything else is refused (`draft_corner`, `draft_edge`), and a corner that would turn an edge round
 * (`draft_fold`): nothing is approximated.
 */
function draftTopo(topo, newPlane) {
  const nv = topo.vertices.length, at = Array.from({ length: nv }, () => new Set()), users = topo.edges.map(() => new Set());
  topo.faces.forEach((fc, k) => fc.loops.forEach((L) => L.forEach((ce) => { const e = topo.edges[Math.abs(ce) - 1]; users[Math.abs(ce) - 1].add(k); at[e.v[0]].add(k); at[e.v[1]].add(k); })));
  const planeOf = (k) => { if (newPlane.has(k)) return newPlane.get(k); const fc = topo.faces[k]; if (fc.s.kind !== 'plane') return null; return { n: fc.s.n, d: V.dot(fc.s.o, fc.s.n) }; };
  const vertices = topo.vertices.map((p, v) => {
    const fs = [...at[v]];
    if (!fs.some((k) => newPlane.has(k))) return p;
    if (fs.length !== 3) throw new Refuse('draft_corner', { faces: fs.length });
    const pl = fs.map(planeOf);
    if (pl.some((x) => !x)) throw new Refuse('draft_corner', { curved: true });
    const q = meet3(pl[0], pl[1], pl[2]);
    if (!q) throw new Refuse('draft_corner', { parallel: true });
    return q;
  });
  const edges = topo.edges.map((e, i) => {
    const a = vertices[e.v[0]], b = vertices[e.v[1]];
    if (a === topo.vertices[e.v[0]] && b === topo.vertices[e.v[1]] && ![...users[i]].some((k) => newPlane.has(k))) return e;
    if (!e.c || e.c.kind !== 'line') throw new Refuse('draft_edge', { kind: e.c && e.c.kind });
    const d = V.sub(b, a), L = V.len(d);
    if (!(L > 1e-9) || V.dot(d, e.c.d) <= 0) throw new Refuse('draft_fold');
    return { c: { kind: 'line', p: a, d: V.mul(d, 1 / L) }, t: [0, L], v: e.v.slice() };
  });
  const faces = topo.faces.map((fc, k) => {
    const pl = newPlane.get(k);
    if (!pl) return fc;
    // the face's outward normal is the new normal: a frame with that normal, out = 1
    const fr = V.frameFor(pl.n, pl.o);
    return { ...fc, s: { kind: 'plane', o: pl.o, x: fr.x, y: fr.y, n: V.cross(fr.x, fr.y) }, out: V.dot(V.cross(fr.x, fr.y), pl.n) > 0 ? 1 : -1 };
  });
  return { vertices, edges, faces };
}

const lastBuilt = (part, ctx) => { let id = null; for (const f of part.features) { const r = ctx.results.get(f.id); if (r && r.status === 'ok' && f.type !== 'sketch') id = f.id; } return id || (part.features[0] && part.features[0].id); };

/** The feature a face belongs to in the view (as the mesh kernel's triFeature): the last pattern, mirror or shell in its name, else its maker. */
function featureOf(name) {
  let last = null;
  for (const m of String(name).matchAll(/[@~](f\d+)/g)) last = m[1];
  if (last) return last;
  const m = /^(f\d+)\./.exec(name);
  return m ? m[1] : null;
}

function distToRow(e, p) {
  if (e.type === 'circle' && e.circ) {
    const d = V.sub(p, e.circ.c), h = V.dot(d, e.circ.n), rad = V.len(V.sub(d, V.mul(e.circ.n, h)));
    return Math.hypot(h, rad - e.circ.r) + (e.len < 2 * Math.PI * e.circ.r * 0.999 ? 1e-3 * Math.min(V.len(V.sub(p, e.at)), V.len(V.sub(p, e.a)), V.len(V.sub(p, e.b))) : 0);
  }
  if (e.type === 'line') { const ab = V.sub(e.b, e.a), L2 = V.dot(ab, ab) || 1, s = Math.max(0, Math.min(1, V.dot(V.sub(p, e.a), ab) / L2)); return V.len(V.sub(p, V.add(e.a, V.mul(ab, s)))); }
  return Math.min(V.len(V.sub(p, e.at)), V.len(V.sub(p, e.a)), V.len(V.sub(p, e.b)));
}

/**
 * The tables of every body, as one part (0.13 ORS4.45): each body is tessellated and read on its own (tables below), then the
 * triangles, faces and edges are laid end to end. Adds `bodies` ([{ id, solids, volume, bbox }]) and `faceBody` (the body id of each
 * face row), what the body list, the picking of a body and the hiding of one read. A face name is in one body only.
 */
function tablesAll(list, { tol, pcName, engOf, order, meshed = [] }) {
  const parts = [...list.map((e) => ({ e, tb: tables(e.b, engOf(e.b), { tol, pcName, smlib: e.b.engine === 'smlib', order }) })), ...meshed];
  const bodiesOut = parts.map(({ e, tb }) => ({ id: e.id, solids: tb.stats.bodies, volume: tb.stats.volume, bbox: tb.stats.bbox, ...(tb.stats.measured.verified === false ? { unverified: true } : {}) }));
  const faceBody = parts.flatMap(({ e, tb }) => tb.faces.map(() => e.id));
  if (parts.length === 1) { const { tb } = parts[0]; return { ...tb, bodies: bodiesOut, faceBody }; }
  const rank = { exact: 2, surface: 1, approximate: 0 };
  let nv = 0, nf = 0, ne = 0, nt = 0;
  const P = [], I = [], TF = [], featIds = [], featAt = new Map(), TFE = [], segs = [], segE = [];
  let segsOk = true;
  const faces = [], edges = [];
  for (const { tb } of parts) {
    const m = tb.mesh, nvp = m.positions.length / 3;
    P.push(m.positions); I.push(Uint32Array.from(m.indices, (v) => v + nv)); TF.push(Int32Array.from(m.triFace, (v) => (v < 0 ? -1 : v + nf)));
    const remap = m.featIds.map((id) => { let k = featAt.get(id); if (k === undefined) { k = featIds.length; featIds.push(id); featAt.set(id, k); } return k; });
    TFE.push(Int32Array.from(m.triFeature, (v) => (v < 0 ? -1 : remap[v])));
    if (m.edgeSegs && segsOk) { segs.push(m.edgeSegs); segE.push(Int32Array.from(m.segEdge, (v) => v + ne)); } else segsOk = false;
    faces.push(...tb.faces); edges.push(...tb.edges);
    nv += nvp; nf += tb.faces.length; ne += tb.edges.length; nt += m.indices.length / 3;
  }
  const cat = (A, C) => { const n = A.reduce((a, x) => a + x.length, 0), o = new C(n); let k = 0; for (const x of A) { o.set(x, k); k += x.length; } return o; };
  const mesh = { positions: cat(P, Float32Array), indices: cat(I, Uint32Array), triFeature: cat(TFE, Int32Array), featIds, triFace: cat(TF, Int32Array) };
  if (segsOk) Object.assign(mesh, { edgeSegs: cat(segs, Float32Array), segEdge: cat(segE, Int32Array) });
  const st = parts.map((x) => x.tb.stats), vol = st.reduce((a, x) => a + x.volume, 0);
  const worst = st.reduce((a, x) => (rank[x.method] < rank[a] ? x.method : a), 'exact');
  const bbox = { min: [0, 1, 2].map((k) => Math.min(...st.map((x) => x.bbox.min[k]))), max: [0, 1, 2].map((k) => Math.max(...st.map((x) => x.bbox.max[k]))) };
  const centroid = st.every((x) => x.centroid) && vol > 0 ? [0, 1, 2].map((k) => st.reduce((a, x) => a + x.centroid[k] * x.volume, 0) / vol) : null;
  const stats = { volume: vol, area: st.reduce((a, x) => a + x.area, 0), centroid, genus: st.reduce((a, x) => a + x.genus, 0), tris: nt, bodies: st.reduce((a, x) => a + x.bodies, 0), bbox, faces: faces.length, edges: edges.length,
    method: worst, measured: { method: worst, by: st[0].measured.by, verified: st.every((x) => x.measured.verified !== false), ...(st.some((x) => x.measured.pending) ? { pending: true } : {}) }, tol };
  const sp = st.reduce((a, x) => a + (x.spline || 0), 0);
  if (sp) { stats.spline = sp; const w = st.find((x) => x.why); if (w) stats.why = w.why; }
  return { mesh, stats, faces, edges, bodies: bodiesOut, faceBody };
}

/**
 * The display mesh and the tables of the finished body, read through the contract only: tessellate (with the face of each
 * triangle), faces, edges, measure. This tessellation is also the one display check of the whole rebuild.
 */
function tables(body, en, { tol, pcName, smlib, order = null }) {
  const F = en.faces(body.h).faces, Eg = en.edges(body.h).edges, m = en.measure(body.h);
  // faithful (as the benchmark runs ask): a mesh that does not close, or that encloses a volume more than 2 % off the measured
  // one, is not shown (krn.err.failed, cause mesh_open | mesh_volume). The measure is taken first, so this costs nothing more.
  const tm = en.tessellate(body.h, { tol, faithful: true });
  if (!tm.closed || !tm.mesh.triFace) throw new Refuse('display_open');
  // Is the number above one to rely on? cc-nurbs's exact measure is; the nurbs engine's 'surface' measure is (the benchmark's
  // require: 'surface'); SMLib's own integral of a solid with fitted geometry is not until it has been taken twice (measure's
  // verify, which runs for seconds on some solids: asked afterwards, see verifyBuild) and an approximate measure never is.
  const verified = smlib ? m.verified === true : m.method !== 'approximate';
  const P = tm.mesh.positions, I = tm.mesh.indices, slot = new Map(F.map((x, i) => [x.index ?? i, i]));
  const TF = Int32Array.from(tm.mesh.triFace, (v) => slot.get(v) ?? -1);
  const nm = (n) => (smlib ? pcName(n) : n);
  const names = F.map((x) => nm(x.base ?? x.name));
  const positions = Float32Array.from(P), indices = Uint32Array.from(I), nt = indices.length / 3;
  // each face's point: the middle of its triangles (as meshfaces.js), and the feature each triangle shows as
  const acc = F.map(() => [0, 0, 0, 0]), featIds = [], triFeature = new Int32Array(nt).fill(-1), featAt = new Map();
  const faceFeat = names.map((n) => { const id = featureOf(n); if (!id) return -1; let k = featAt.get(id); if (k === undefined) { k = featIds.length; featIds.push(id); featAt.set(id, k); } return k; });
  const pt = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
  const bmin = [Infinity, Infinity, Infinity], bmax = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { if (P[i + k] < bmin[k]) bmin[k] = P[i + k]; if (P[i + k] > bmax[k]) bmax[k] = P[i + k]; }
  for (let ti = 0; ti < nt; ti++) {
    const fi = TF[ti];
    if (fi < 0) continue;
    triFeature[ti] = faceFeat[fi];
    const a = pt(indices[ti * 3]), b = pt(indices[ti * 3 + 1]), c = pt(indices[ti * 3 + 2]), ar = V.len(V.cross(V.sub(b, a), V.sub(c, a))) / 2, q = acc[fi];
    q[0] += ar * (a[0] + b[0] + c[0]) / 3; q[1] += ar * (a[1] + b[1] + c[1]) / 3; q[2] += ar * (a[2] + b[2] + c[2]) / 3; q[3] += ar;
  }
  const faces = F.map((x, i) => {
    const row = { name: names[i], type: x.type, area: x.area, at: acc[i][3] > 0 ? [acc[i][0] / acc[i][3], acc[i][1] / acc[i][3], acc[i][2] / acc[i][3]] : x.at.slice() };
    for (const k of ['n', 'o', 'axis', 'r', 'k', 'c', 'R']) if (x[k] !== undefined) row[k] = x[k];
    if (row.area === undefined || row.area === null) row.area = acc[i][3];
    // the other names this face answers to (faces that merged into it): a reference to any of them means this face
    if (x.aka && x.aka.length) { const aka = [...new Set(x.aka.map(nm))].filter((n) => n !== row.name); if (aka.length) row.aka = aka; }
    return row;
  });
  const rowIndex = new Map(F.map((x, i) => [x.name, i]));
  if (order) {   // MW.946
    const adj = faces.map(() => new Set());
    for (const x of Eg) { const [a, b] = x.faces.map((n) => rowIndex.get(n)); if (a !== undefined && b !== undefined && a !== b) { adj[a].add(b); adj[b].add(a); } }
    setLines(faces, adj, order);
  }
  const pairs = new Map();
  const edges = Eg.map((x, j) => {
    const fi = x.faces.map((n) => rowIndex.get(n)), fs = fi.map((k) => names[k] ?? '?').sort();
    const key = Math.min(fi[0], fi[1]) + '|' + Math.max(fi[0], fi[1]);
    if (!pairs.has(key)) pairs.set(key, []);
    pairs.get(key).push(j);
    const row = { faces: fs, key: fs.join('|'), at: x.at, a: x.a, b: x.b, len: x.len, type: x.type };
    const lines = faces[fi[0]] && faces[fi[1]] ? edgeLines(faces[fi[0]], faces[fi[1]], fs) : null;
    if (lines) row.lines = lines;
    if (x.circ) row.circ = x.circ;
    return row;
  });
  // the edges the view draws: every mesh edge between triangles of two faces, on the edge row of that pair it lies along
  const half = new Map(), segs = [], segEdge = [];
  // MW.1521: a weld with curved ends is many flat faces; the lines between two facets of one surface are not drawn
  const facet = names.map((n) => /\.weld\d+:(end|start|side|hole)(?=\d+$)/.exec(n)?.[0]);
  for (let ti = 0; ti < nt; ti++) for (let k = 0; k < 3; k++) {
    const a = indices[ti * 3 + k], b = indices[ti * 3 + (k + 1) % 3], key = a < b ? a * 4294967296 + b : b * 4294967296 + a, o = half.get(key);
    if (o === undefined) { half.set(key, ti); continue; }
    const fa = TF[o], fb = TF[ti];
    if (fa === fb || fa < 0 || fb < 0 || (facet[fa] && facet[fa] === facet[fb])) continue;
    const list = pairs.get(Math.min(fa, fb) + '|' + Math.max(fa, fb));
    if (!list) continue;
    const pa = pt(a), pb = pt(b);
    let best = list[0];
    if (list.length > 1) { const mid = V.mul(V.add(pa, pb), 0.5); let bd = Infinity; for (const j of list) { const d = distToRow(Eg[j], mid); if (d < bd) { bd = d; best = j; } } }
    segs.push(pa[0], pa[1], pa[2], pb[0], pb[1], pb[2]); segEdge.push(best);
  }
  // connected pieces and handles, from the closed mesh
  const nv = positions.length / 3, par = new Int32Array(nv).map((_, i) => i), find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  const used = new Uint8Array(nv);
  for (let ti = 0; ti < nt; ti++) { const a = indices[ti * 3], b = indices[ti * 3 + 1], c = indices[ti * 3 + 2]; used[a] = used[b] = used[c] = 1; par[find(a)] = find(b); par[find(b)] = find(c); }
  let comps = 0, uv = 0;
  for (let i = 0; i < nv; i++) if (used[i]) { uv++; if (find(i) === i) comps++; }
  const genus = comps - (uv - half.size + nt) / 2;
  const mesh = { positions, indices, triFeature, featIds, triFace: TF };
  if (!TF.includes(-1)) Object.assign(mesh, { edgeSegs: Float32Array.from(segs), segEdge: Int32Array.from(segEdge) });
  const stats = { volume: m.volume, area: m.area, centroid: m.centroid || null, genus, tris: nt, bodies: comps, bbox: { min: bmin, max: bmax }, faces: faces.length, edges: edges.length,
    method: m.method, measured: { method: m.method, by: m.by || (smlib ? 'kernel' : 'nurbs'), verified, ...(!verified && smlib ? { pending: true } : {}) }, tol };
  // an smlib body that holds a spline edge or face is a B-rep but not certified to 1e-9: said, never hidden
  if (smlib) { const sp = Eg.filter((x) => x.type === 'curve').length + F.filter((x) => x.type === 'other').length; if (sp) { stats.spline = sp; if (m.method !== 'exact') stats.why = 'spline_geometry'; } }
  return { mesh, stats, faces, edges };
}

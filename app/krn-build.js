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
import { holeShapeProblem } from './hole-shape.js';   // 0.15 MW.649
import { thinFeature } from './thin-region.js';   // 0.14 MW.168: Thin wall
import { activeSkips, second, copyTotal } from './pattern-skip.js';   // 0.13 MW.5: copies of a pattern left out
import * as V from './vec.js';
import { madeBy } from './body-made.js';   // 0.15 MW.802
import { pointPlaces } from './pattern-points.js';   // 0.14 MW.540
import { copyPlan, holdNotes, copiesFailed, variableValues } from './pattern-values.js';   // 0.15 MW.783
import { patternPlaces, ringCopies } from './pattern-extent.js';   // 0.14 MW.171
import { hasJoined, joinedPath, findCurve } from './path-joined.js';   // 0.15: a Surfaces curve as a Path pattern's path
import { profile, insideLoops, loosePoints, byId, pointXY, curveBS } from './sketch.js';
import { builtCount, dependsOn, FEATURE_LABELS } from './part.js';
import { profileCurves, refName } from './brep.js';
import { orderOf, setLines, edgeLines, checkRefs, walkRefs, lineScore, edgeScore } from './lineage.js';   // MW.946
import * as SF from './sweep-frames.js';   // 0.16 MW.943: splines, closed paths and paths in space
import * as CRV from './nurbs/curve.js';
import { helixPoint } from './helix.js';
import { sectionMark, twistMark } from './loft-mark.js';   // MW.920: where a loft section or pair crosses
import { loftGuided, LoftRefuse } from './loft-guided.js';   // a loft with guide curves, or square / tangent ends
import { tangentAway } from './loft-neighbor.js';
import { sketchCurves, GordonError } from './gordon.js';
import { lineChain } from './sheetmetal.js';   // 0.13 ORS4.45: the rib's chain of lines
import { WALL_CURVES, curvePiece, flipPiece, curveTangent, chainPoints, selfCrossing, engineCurve, arcAsCurve, ringHalves } from './curve-wall.js';   // 0.15 MW.714: Rib and Web from splines and ellipses
import { regionsAt } from './brep-design.js';
import { outlineHalf, outlinesProblem } from './outlines.js';   // 0.15 MW.387: Solid from outlines on the exact kernel
import { fillMargin, reachesBox, matchKept, fillInfo, fillMesh, interiorPoint, insideMesh } from './boundaryfill.js';
import { fillSheets } from './fill-surfaces.js';   // 0.15: surfaces as boundaries
import { chainOfSketch, regionOfChain, prismSegs, endsInside } from './split-chain.js';   // 0.15 MW.715
import { pocketRegions, backTooWide } from './slide-pocket.js';   // 0.15 MW.735
import { startFrame, startMoves } from './start-offset.js';   // 0.13 MW.6
import { leanOf, isTakenKind, takenDir } from './extrude-dir.js';
// 0.16: Direction: Along a line
import { holeThread, holeMinor, threadCallout as holeCallout } from './design-features.js';
import { holeMade } from './threads.js';   // 0.14 MW.552
import { rivetProblem, rivetCheck } from './rivet-nut.js';   // 0.15 MW.734
import { farApplies } from './hole-far.js';   // 0.14 MW.189
import { KRN_SHARED } from './kernel.js';
import { meshMass } from './measure.js';   // 0.15 MW.723
import { revolveSpin, sweepStart } from './revolve-end.js';   // 0.15 MW.652
import { shapeProblem, shapeSweep, tubeProfiled, shapeHasFlare } from './shape.js';   // 0.15 MW.667, 0.16 MW.1049
import { ratchetProblem, ratchetSegs, boreSegs } from './gear-math.js';   // 0.16 MW.1072: the ratchet wheel as an exact prism
import { tubeSpecs, tubeOutline, tubeSides, tubeExact, tubeLoop } from './tube-profile.js';
import { orientLoops, groupsOf, reverseSegs, prism, revolved, moveTopo, mergeTopo, rowMajor, Refuse, scaleTopo, renameTopo, topoShells, boxOf } from './krn-tools.js';
import * as BD from './bodies.js';   // 0.13 ORS4.45: a body in words
import { checkBody } from './geom-check.js';   // 0.15: does an offset solid cut through itself?
import { findJoints, tackSpans, stitchSpans, pairSides, beadTopo, WELD_MAX_BEADS, WELD_MAX_BODIES } from './weld-joints.js';   // 0.15: weld beads
import { t } from './i18n.js';
import { applyRules, hasRules, RuleError } from './select-rules.js';   // 0.14 MW.309
import { pipeLine, trimEnds, arcAngle } from './pipe-path.js';   // 0.14 MW.243
import { pipeLine3, trimEnds3, tangent3, pieceLength3, crossCheck } from './pipe-path3.js';   // 0.15 MW.616: a path in space, closed paths, splines, model edges
import * as SPL from './sketch-spline.js';
import { conditionStates } from './build-when.js';   // 0.14 MW.227

const LOFT_WHY = { gap: 'model.loft.rail_gap', corner: 'model.loft.rail_corner', crossed: 'model.loft.rail_crossed', order: 'model.loft.rail_order', leave: 'model.loft.rail_leave', no_face: 'model.loft.end_no_face', flat: 'model.loft.end_flat', sides: 'model.loft.shaped_sides' };
const { FEATURES: KF, FeatureError, NEEDS_KEY, resolvePlane, resolveDir, sketchOf, sideCandidates, bodyRange, prefixKeys } = KRN_SHARED;
const fail = (m) => { throw new FeatureError(m); };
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
/** Features this build knows; any other type falls back. */
/** 0.16 MW.943: why the planar sweep refuses a path or an orientation that the sweep along the path (sweepAlong) then builds. */
const SWEEP_ALONG = new Set(['sweep_path_edge', 'sweep_path', 'sweep_path_closed', 'sweep_path_plane', 'sweep_orient', 'sweep_oblique', 'sweep_anchor', 'sweep_corner', 'sweep_offset', 'sweep_twist_corner']);
export const KRN_BUILT = new Set(['boundaryfill', 'sketch', 'plane', 'axis', 'point', 'extrude', 'revolve', 'hole', 'lpattern', 'cpattern', 'pointpattern', 'mirror', 'fillet', 'chamfer', 'shell', 'draft', 'sweep', 'pipe', 'loft', 'helix', 'combine', 'offsetbody', 'movebody', 'scalebody', 'split', 'separate', 'removebody', 'pathpattern', 'weld', 'rib', 'envelope', 'cells', 'web', 'panels', 'shape', 'gear', 'slidepocket', 'outlines', 'heal']);   // heal (0.16 MW.1187): the nurbs engine's own heal; shape (0.15 MW.667): the Tube only; any other ready shape, and a Tube cut to an angle, fall back   // helix (0.13 MW.2): a reference curve, no solid; coil is not here: it is built by the mesh kernel, so krn-build.js falls back (a spline sweep in smlib is approximate)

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
  ctx.candidates.set(f.id, f.kind === 'box' || f.kind === 'cylinder' ? [{ ref: { face: 'start' }, frame: V.frameFor(V.mul(up, -1), O) }, { ref: { face: 'end' }, frame: V.frameFor(up, V.add(O, V.mul(up, f.height))) }] : []);
  return { tools: [{ topo, op: f.op }] };
}

const TOOLS = {
  // 0.15 MW.667: a whole Tube of any profile as an exact prism (the same face names as shape-mesh.js); 0.16 MW.1026: a polygon
  // or rounded-end Tube cut by angle too
  async shape(f, ctx) {
    if (f.op === 'new' && wholeShape(f)) return wholeShapeTools(f, ctx);   // 0.16 MW.1189: a whole Box, Cylinder, Cone, Sphere or Torus as its own body (a STEP file's solids as shapes)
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
    const { sk, frame } = sketchOf(ctx, f.sketch);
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
    // the hole's section in (radius, depth): one solid of revolution per point, its faces named as the mesh kernel names them
    let section;
    if (f.kind === 'cbore') section = [[0, 0, 'mouth'], [f.cboreD / 2, 0, 'cbore'], [f.cboreD / 2, f.cboreDepth, 'cfloor'], [r, f.cboreDepth, 'wall'], [r, depth, 'floor'], [0, depth, '']];
    else if (f.kind === 'csink') {
      const R = f.csinkD / 2, hc = (R - r) / Math.tan(f.csinkAngle * Math.PI / 360);
      if (!(hc > 0) || hc >= depth) throw new Refuse('csink_depth');
      section = [[0, 0, 'mouth'], [R, 0, 'csink'], [r, hc, 'wall'], [r, depth, 'floor'], [0, depth, '']];
    } else section = [[0, 0, 'mouth'], [r, 0, 'wall'], [r, depth, 'floor'], [0, depth, '']];
    const poly = section.map(([rr, z]) => ({ p: [rr, z] }));
    const tools = pts.map((p) => ({ topo: revolved(poly, V.toWorld(frame, p.x, p.y), din, frame.x, (i) => `${f.id}.${section[i][2]}:${p.id}`), op: 'cut' }));   // i18n-ignore: face names (identifiers)
    ctx.holeAxes.set(f.id, pts.map((p) => ({ o: V.toWorld(frame, p.x, p.y), d: V.mul(frame.n, -sign) })));
    if (thread) {
      // the thread is cosmetic, as the mesh kernel draws it (dashed circles, the callout on the drawing)
      ctx.threads.set(f.id, { callout: holeCallout(f), modelled: false,
        list: pts.map((p) => ({ o: V.toWorld(frame, p.x, p.y), d: V.mul(frame.n, sign), r: thread[0] / 2, depth: f.threadDepth || (f.through ? depth - 1 : depth), r0: Math.min(thread[2], holeMinor(f.size)) / 2, r1: thread[0] / 2 })) });
    }
    if (f.kind !== 'rivetnut') return { tools, count: pts.length };
    // 0.15 MW.734: the wall and the edge distance, on the body's facets before the hole is cut
    const rivet = rivetCheck(f, ctx.meshNow(), pts.map((p) => V.toWorld(frame, p.x, p.y)), din, depth, t);
    return { tools, count: pts.length, rivet, ...(rivet.warnings.length ? { warning: rivet.warnings.join(' ') } : {}) };
  },

  async lpattern(f, ctx) {
    const { d } = resolveDir(f.dir, ctx), seeds = f.bodies?.length ? null : seedTools(f, ctx), tools = [];
    const pl = patternPlaces(f, { dir: V.mul(d, f.reverse ? -1 : 1), dir2: second(f) ? resolveDir(f.dir2, ctx).d : null, layerDir: f.layers > 1 && !second(f) && f.layerDir ? resolveDir(f.layerDir, ctx).d : null,
      plane: (r) => resolvePlane(r, ctx), point: (r) => ctx.pointOf(r), boxes: () => (seeds ? seeds.map((sd) => exactBoxOfTopo(sd.topo)) : ctx.bodyBoxes(f.bodies)) });
    if (pl.error) fail(pl.error);
    const at = (i) => V.translation(pl.offsets[i]), pattern = { spacing: pl.spacing, spacing2: pl.spacing2, dir: pl.dir };
    if (f.bodies?.length) return { ...(await ctx.copies(f, at)), pattern };
    const skip = activeSkips(f);   // 0.13 MW.5
    for (let i = 1; i < pl.total; i++) if (!skip.has(i)) for (const sd of seeds) tools.push({ ...sd, topo: moveTopo(sd.topo, at(i), `@${f.id}#${i}`) });
    return { tools, pattern };
  },
  async pointpattern(f, ctx) {   // 0.14 MW.540
    if (!f.sketch) fail(t('pointpattern.err.no_sketch'));
    const seeds = seedTools(f, ctx), { sk, frame } = sketchOf(ctx, f.sketch), tools = [];
    const pl = pointPlaces(f, sk, (x, y) => V.toWorld(frame, x, y));
    if (pl.error) fail(t('pointpattern.err.few'));
    const bad = [], notes = [], vars = f.values ? variableValues(ctx.part) : null;
    let unused = false;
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
      for (const sd of own) tools.push({ ...sd, topo: moveTopo(sd.topo, V.translation(pl.offsets[i]), `@${f.id}#${i}`) });
    }
    if (bad.length) fail(copiesFailed(bad));
    if (unused) notes.push(t('patternvals.warn.unused'));
    return { tools, ...(notes.length ? { warning: notes.join(' ') } : {}) };
  },
  async cpattern(f, ctx) {
    const { o, d } = resolveDir(f.axis, ctx);
    const seeds = f.bodies?.length ? null : seedTools(f, ctx), tools = [];
    const ring = ringCopies(f, o, d, () => (seeds ? seeds.map((sd) => exactBoxOfTopo(sd.topo)) : ctx.bodyBoxes(f.bodies)));   // MW.1020: layers along the axis; MW.1107: rings
    if (ring.error) fail(ring.error);
    const step = ring.step, at = ring.at;
    if (f.bodies?.length) return ctx.copies(f, at);
    const skip = activeSkips(f);   // 0.13 MW.5
    for (let i = 1; i < ring.total; i++) if (!skip.has(i)) for (const sd of seeds) tools.push({ ...sd, topo: moveTopo(sd.topo, at(i), `@${f.id}#${i}`) });
    return { tools, pattern: { axis: { o, d }, step } };   // 0.14 MW.540
  },
  async mirror(f, ctx) {
    const frame = resolvePlane(f.plane, ctx), M4 = V.reflection(frame.o, frame.n);
    if (f.seeds === 'body') return ctx.mirrored(f, M4);
    return { tools: seedTools(f, ctx).map((sd) => ({ ...sd, topo: moveTopo(sd.topo, M4, `@${f.id}#m`) })) };
  },
};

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

export async function buildExact(part, K, opts = {}) {
  if (part.mirrored) throw new Fallback(null, 'mirrored');   // 0.14 MW.232: the mirrored hand is built by the mesh kernel
  try { return await build(part, K, opts); } catch (e) {
    // a checkpoint's solid is gone (the smlib engine lost its solids): everything is built again from the first feature, once
    if (e && e.code === 'krn.err.handle' && CP.list.length) { clearCheckpoints(); return build(part, K, opts); }
    throw e;
  }
}

async function build(part, K, { upTo = null, progress = null, mesh: wantMesh = true, tol = null, checkpoints = true } = {}) {
  const t0 = performance.now(), E = K.reg.get('nurbs'), N = K.N;
  let S = K.reg.get('smlib'), body = null;   // body = { engine: 'nurbs' | 'smlib', h }
  if (S && !S.loaded) S = null;
  if (CP.K !== K) { clearCheckpoints(); CP.K = K; }
  const freshBox = () => ({ min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] });
  let box = freshBox();
  const grow = (b, pad = 0) => { for (let k = 0; k < 3; k++) { box.min[k] = Math.min(box.min[k], b.min[k] - pad); box.max[k] = Math.max(box.max[k], b.max[k] + pad); } };
  const ctx = {
    part, results: new Map(), frames: new Map(), candidates: new Map(), axes: new Map(), holeAxes: new Map(), tools: new Map(), refGeom: new Map(), threads: new Map(),
    hasBody: () => bodies.some((e) => e.b), bodyBox: () => unionBox(),
  };
  let alias = new Map();   // an smlib face's stored name → the name PartCraft knows it by
  const notes = [];
  const pcName = (base) => { const n = alias.get(base); if (n !== undefined) return n; const s = stripSmlib(base); return alias.get(s) ?? s; };
  const engOf = (b) => (b.engine === 'smlib' ? S : E);
  /** Free a solid this build made, unless a checkpoint still names it. */
  const drop = (b) => { if (b && !CP.held.has(b.h)) dispose(K, b); };
  // 0.13 ORS4.45: SEVERAL BODIES. `bodies` is every body of the part, in the order they were made: [{ id, b: { engine, h }, box }]. A body
  // is one solid handle of one engine (several shells inside it are still one body, as before). The feature being built works on ONE
  // body at a time: `body` / `box` are that body (the FOCUS, bodies[fi]); with one body (or none) it is focused for the whole feature, so
  // everything written for one body keeps working unchanged. Body ids follow brep-bodies.js trackBodies (bodies.js header).
  let bodies = [], fi = -1, fresh = 0, curF = null;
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

  const topoToNurbs = (topo, name = 'tool') => E.importSolid({ format: 'krn-solid', v: 1, name, 'krn.topo': topo }, { require: 'exact', measure: false }).solid;
  const topoToSmlib = (topo, name = 'tool') => { for (const x of topo.faces) alias.set(x.name, x.name); return topoToSmlibRaw(topo, name); };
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
    let out;
    try {
      out = body.engine === 'smlib' ? en.boolean(body.h, tool.h, OPS[op], { measure: false }) : en.boolean(body.h, tool.h, OPS[op], { require: 'exact', display: false });
    } catch (e) {
      drop(tool);
      const cause = e && e.vars && e.vars.cause;
      if (cause === 'nurbs.err.bool_empty' || cause === 'bool_empty') { if (op === 'add') throw e; r.warning = t('model.kernel.nothing_left'); setBody(null); return false; }
      throw e;
    }
    drop(tool);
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
        try { out = S.boolean(body.h, tl.h, OPS[tl.op], { measure: false }); }
        catch (e) { dispose(K, { engine: 'smlib', h: tl.h }); const cause = e && e.vars && e.vars.cause; if (cause === 'bool_empty' && tl.op !== 'add') { r.warning = t('model.kernel.nothing_left'); setBody(null); i++; continue; } throw e; }
        dispose(K, { engine: 'smlib', h: tl.h });
        setBody({ engine: 'smlib', h: out.solid });
        if (tl.op === 'add') grow(tl.box);
        i++;
        continue;
      }
      if (!body) {
        if (tl.op !== 'add') fail(t(tl.op === 'intersect' ? 'model.kernel.nothing_to_intersect' : 'model.kernel.nothing_to_cut'));
        setBody(tl.engine === 'smlib' ? { engine: 'smlib', h: topoToSmlib(tl.topo, f.id) } : { engine: 'nurbs', h: topoToNurbs(tl.topo, f.id) });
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
    if (tl.h) { nb = { engine: 'smlib', h: tl.h }; bx = tl.box; } else { nb = tl.engine === 'smlib' ? { engine: 'smlib', h: topoToSmlib(tl.topo, f.id) } : { engine: 'nurbs', h: topoToNurbs(tl.topo, f.id) }; bx = tl.topo.box; }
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
      if (boxesApart(e.box, tl.topo.box, eps) || BD.isWeldBody(part, e.id)) continue;   // a weld bead never grows into another body
      const en = engOf(e.b), tool = { engine: e.b.engine, h: e.b.engine === 'smlib' ? topoToSmlib(tl.topo) : topoToNurbs(tl.topo) }, sh0 = shellsOf(e.b);
      let out;
      try { out = e.b.engine === 'smlib' ? en.boolean(e.b.h, tool.h, 'union', { measure: false }) : en.boolean(e.b.h, tool.h, 'union', { require: 'exact', display: false }); } finally { drop(tool); }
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
        for (const tl of away) newBody(f, tl);
        return near.length ? applySingle(f, r, near) : undefined;
      }
      return applySingle(f, r, tools);
    }
    // several bodies: a cut or an intersect works on every body, an add joins what it touches (brep-bodies.js: the same rules)
    if (tools.some((tl) => tl.h)) throw new Refuse('bodies_tool_solid');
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
    for (const bd of liveBodies()) {
      const fc = resolveFace(rows(bd), ref);
      if (fc) return fc.row.type === 'plane' && fc.row.n ? fc.row.n : 'curved';
    }
    return null;
  };
  ctx.pointOf = (ref) => {
    if (ref.kind === 'fixed') return [...ref.p];
    if (ref.kind === 'ref') { const q = ctx.refGeom.get(ref.feature); if (!q || q.kind !== 'point') fail(t('model.kernel.point_feature_not_built')); return q.p; }
    if (ref.kind === 'sketch') { const fr = ctx.frames.get(ref.sketch), sf = part.features.find((x) => x.id === ref.sketch); if (!fr || !sf) fail(t('model.kernel.point_sketch_not_built')); const q = ref.entity === 'O' ? [0, 0] : pointXY(sf.sketch, ref.entity); return V.toWorld(fr, q[0], q[1]); }
    if (ref.kind === 'vertex') {
      if (!liveBodies().length) fail(t('model.brep_design.edge_gone_no_body'));
      let e = null;
      for (const bd of liveBodies()) { e = resolveEdge(rows(bd), ref.edge); if (e) break; }
      if (!e) fail(t('model.brep_design.edge_gone', { a: ref.edge.faces[0], b: ref.edge.faces[1] }));
      return V.len(V.sub(e.row.a, ref.p)) <= V.len(V.sub(e.row.b, ref.p)) ? e.row.a : e.row.b;
    }
    throw new Refuse('point_ref');
  };
  /** What a long prism and the body share (up to next): the faces of that solid with the points of their edges. */
  ctx.common = async (parts) => {
    const out = [];
    for (const topo of parts) for (const bd of liveBodies()) {
      const en = engOf(bd), tool = { engine: bd.engine, h: bd.engine === 'smlib' ? topoToSmlib(topo) : topoToNurbs(topo) };
      let hit = null;
      try { hit = bd.engine === 'smlib' ? en.boolean(bd.h, tool.h, 'intersect', { measure: false, aka: false }) : en.boolean(bd.h, tool.h, 'intersect', { require: 'exact', display: false }); }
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
        try { out = S.boolean(acc, h, 'intersect', { measure: false }); } catch (e) { const cause = e && e.vars && e.vars.cause; if (cause === 'bool_empty' || cause === 'nurbs.err.bool_empty') empty(); throw e; }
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
  async function copyBodies(f, ids, count, matrixOf) {
    const skip = activeSkips(f);   // 0.13 MW.5
    const src = ids.map((id) => bodies.find((e) => e.id === id && e.b) || fail(t('model.brep_bodies.gone.body', { body: BD.bodyLabel(part, id) })));
    const made = [];
    try {
      for (const e of src) {
        const A = await inNurbs(e);
        try {
          for (let i = 1; i < count; i++) {
            if (skip.has(i)) continue;
            const M4 = matrixOf(i), cp = E.transform(A.h, rowMajor(M4), { suffix: `@${f.id}#${i}`, measure: false });   // i18n-ignore: a face-name suffix (identifier)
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
  ctx.copies = (f, matrixOf) => copyBodies(f, f.bodies, copyTotal(f), matrixOf);
  ctx.bodyBoxes = (ids) => ids.map((id) => (bodies.find((e) => e.id === id && e.b) || fail(t('model.brep_bodies.gone.body', { body: BD.bodyLabel(part, id) }))).box);   // 0.14 MW.171
  /** The body joined to its mirror image (the contract's transform with a reflection). */
  ctx.mirrored = async (f, M4) => {
    if (bodies.length > 1) throw new Refuse('bodies_mirror');   // the mirror of the whole part is one solid; with several bodies that is not built
    if (!body) fail(t('model.kernel.nothing_to_mirror'));
    const en = engOf(body), cp = en.transform(body.h, rowMajor(M4), { suffix: `@${f.id}#m`, measure: false });   // i18n-ignore: a face-name suffix (identifier)
    let out;
    try { out = body.engine === 'smlib' ? en.boolean(body.h, cp.solid, 'union', { measure: false }) : en.boolean(body.h, cp.solid, 'union', { require: 'exact', display: false }); } finally { dispose(K, { engine: body.engine, h: cp.solid }); }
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
    async fillet(f) { if (f.keep === true) fail(t('model.brep.keep_kernel')); if (Array.isArray(f.full)) throw new Fallback(f.id, 'feature_type', { label: t('app.fillet.full') }); owner(f, 'edges'); return edgeFeature(await ruled(f), 'fillet'); },   // 0.15 MW.891: a Full round is the mesh kernel's
    async chamfer(f) { if (f.mode === 'corner') throw new Fallback(f.id, 'feature_type', { label: t('model.corner.label') }); owner(f, 'edges'); f = await ruled(f); return f.mode === 'two' || f.mode === 'angle' ? wedgeChamfer(f) : edgeFeature(f, 'chamfer'); },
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
      const out = S.feature('shell', body.h, { open, thickness: f.outward ? -f.t : f.t, name: f.id }, { measure: false });
      if (out.reseamed) notes.push({ feature: f.id, note: 'shell_reseamed', n: out.reseamed });
      setBody({ engine: 'smlib', h: out.solid });
      if (f.outward) grow(box, f.t);
      nameNew(f, null);
      return {};
    },
    async draft(f) {
      if (f.kind === 'under') throw new Fallback(f.id, 'feature_type', { label: t('ui.design.draft.type_under') });   // 0.16 MW.1737: the mesh kernel builds the fill
      owner(f, 'faces');
      if (!body) fail(t('model.brep_design.no_body_draft'));
      if (!f.faces.length) fail(t('model.brep_design.draft_pick_faces'));
      if (!(Math.abs(f.angle) > 0)) fail(t('model.brep_design.draft_angle_zero'));
      const neutral = resolvePlane(f.neutral, ctx), pull = f.pull ? V.norm(resolveDir(f.pull, ctx).d) : neutral.n, a = f.angle * Math.PI / 180;
      if (f.chain) throw new Refuse('draft_chain');   // 0.14 MW.355: the mesh kernel takes the tangent chain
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
      const moved = draftTopo(topo, newPlane);
      for (const [k, nm] of newName) { if (smlib) alias.set(nm, nm); moved.faces[k] = { ...moved.faces[k], name: nm }; delete moved.faces[k].aka; }
      setBody(smlib ? { engine: 'smlib', h: topoToSmlib(moved, f.id) } : { engine: 'nurbs', h: topoToNurbs(moved, f.id) });
      box = boxOfTopo(moved);
      return {};
    },
    async sweep(f) {
      // 0.16 MW.943: a Helix path with Fixed up or a guide is carried here; following the path it stays the mesh kernel's screw
      if (f.helix) { if (f.orient !== 'binormal' && f.orient !== 'guide') throw new Refuse('sweep_helix'); return sweepAlong(f); }
      if (f.path.some((it) => typeof it.curve === 'string')) return sweepAlong(f);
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
  };
  async function edgeFeature(f, kind) {
    // 0.14 MW.136: a radius per edge is the mesh kernel's: the whole part is built there and says why
    if (kind === 'fillet' && f.by === 'width') throw new Fallback(f.id, 'feature_type', { label: t('model.fillet.width_label') });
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
    // a radius that changes along the edge: the kernel's own variable-radius round, from r at the edge's start to r2 at its end
    // (the kernel's edge direction; Flip swaps the two). Its faces are splines: the part is reported approximate.
    const args = kind === 'fillet' ? (variable ? { radius: f.flip ? f.r2 : f.r, radius2: f.flip ? f.r : f.r2 } : { radius: size }) : { distance: size };
    const out = S.feature(kind, body.h, { edges: picked.map((p) => p.index), ...args, chain: !variable, name: f.id }, { measure: false });
    if (variable) notes.push({ feature: f.id, note: 'fillet_variable_spline' });
    setBody({ engine: 'smlib', h: out.solid });
    nameNew(f, picked);
    return { count: picked.length };
  }
  /**
   * A chamfer with two distances (or a distance and an angle): a wedge cut along a STRAIGHT edge between two FLAT faces, exact.
   * The wedge runs a little past both ends of the edge, which is right only where the body ends there (every other face at an end
   * faces away along the edge): anything else is refused, not approximated.
   */
  async function wedgeChamfer(f) {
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
      const d1 = f.d, d2 = f.mode === 'two' ? f.d2 : f.d * Math.tan(f.angle * Math.PI / 180);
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
    await apply(f, r, tools);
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
            try { cut = S.boolean(solid, core, 'subtract', { measure: false }); } catch (e) { if (past) throw e; } finally { dispose(K, { engine: 'smlib', h: core }); }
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
    const { sk, frame } = sketchOf(ctx, f.sketch);
    const pc = profileCurves(sk);
    if (pc.error) fail(t('model.brep_design.sweep_profile_error', { why: pc.error[0].toLowerCase() + pc.error.slice(1) }));
    if (!pc.loops.length) fail(t('model.brep_design.sweep_no_loop'));
    if (f.path.some((it) => it.sketch === f.sketch)) fail(t('model.brep_design.sweep_path_same_sketch'));
    if (!OPS[f.op]) throw new Refuse('new_body');
    if (f.orient === 'guide' || f.orient === 'fixed') throw new Refuse('sweep_orient', { orient: f.orient });
    const path = pathOf(f.path, f.name);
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
    const { sk, frame } = sketchOf(ctx, f.sketch);
    const pc = profileCurves(sk);
    if (pc.error) fail(t('model.brep_design.sweep_profile_error', { why: pc.error[0].toLowerCase() + pc.error.slice(1) }));
    if (!pc.loops.length) fail(t('model.brep_design.sweep_no_loop'));
    if (!f.helix && f.path.some((it) => it.sketch === f.sketch)) fail(t('model.brep_design.sweep_path_same_sketch'));
    if (!OPS[f.op]) throw new Refuse('new_body');
    if (!f.helix && !f.path.length) fail(t('model.brep_design.path_pick'));
    let { pieces, closed } = sweepPieces(f);
    const groups = orientLoops(pc.loops);
    const all = groups.flatMap((g) => curves3(g.outer.segs, frame, g.outer.circleCcw)), box = curveBox(all), mid = V.mul(V.add(box.min, box.max), 0.5);
    const sc = Math.max(1, V.len(V.sub(box.max, box.min)), ...pieces.map((p) => SF.walker(p).len));
    const off = (p) => Math.abs(V.dot(V.sub(p, frame.o), frame.n));
    // the path starts where the profile is drawn
    if (closed) {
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
    const tools = [];
    if (!checkOnly) await inSmlib();
    for (let gi = 0; gi < groups.length; gi++) {
      const g = groups[gi], loops = [g.outer, ...g.holes].map((l) => ({ l, curves: curves3(l.segs, frame, l.circleCcw) }));
      const outline = loops[0].curves.flatMap((c) => {
        if (c.kind === 'line') return [c.a, V.add(c.a, V.mul(V.sub(c.b, c.a), 0.5))];
        const full = c.kind === 'circle', n = full ? 32 : 12, a0 = full ? 0 : c.t0, a1 = full ? TAU : c.t1;
        return Array.from({ length: full ? n : n + 1 }, (_, i) => { const th = a0 + (a1 - a0) * i / n; return V.add(c.c, V.add(V.mul(c.x, c.r * Math.cos(th)), V.mul(c.y, c.r * Math.sin(th)))); });
      });
      const bad = SF.selfHit(frames, outline);
      if (checkOnly && !bad) continue;
      if (bad) {
        const st = stations.flatMap((b) => b.stations).find((x) => x.p === bad.at);
        failAt(t('model.brep_design.sweep_along.' + bad.why, where(bad.s, bad.at)), ring(bad.at, st?.t || [0, 0, 1], 1.3 * reach));
      }
      if (checkOnly) continue;
      const section = (b, st, curves) => curves.map((c) => {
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
        if (twist || Math.abs(scale - 1) > 1e-12 || b.start || b.end) return null;
        const turned = (v, n, a) => V.add(V.add(V.mul(v, Math.cos(a)), V.mul(V.cross(n, v), Math.sin(a))), V.mul(n, V.dot(n, v) * (1 - Math.cos(a))));
        if (b.piece.kind === 'line') return V.len(V.sub(first.u, last.u)) < 1e-9 ? 'extrude' : null;
        if (b.piece.kind === 'arc' && mode !== 'fixed' && V.len(V.sub(turned(first.u, V.norm(b.piece.n), b.piece.sweep), last.u)) < 1e-7) return 'revolve';
        return null;
      };
      const made = (b, curves, name) => {
        const how = exactly(b), first = b.stations[0];
        if (how === 'extrude') return S.feature('extrude', null, { profile: section(b, first, curves), direction: first.t, distance: b.len, name }, { measure: false }).solid;
        if (how === 'revolve') return S.feature('revolve', null, { profile: section(b, first, curves), base: b.piece.c, axis: V.norm(b.piece.n), angle: b.piece.sweep, name }, { measure: false }).solid;
        const cubic = b.stations.length >= 4;
        const out = S.feature('loft', null, { sections: b.stations.map((st) => section(b, st, curves)), degree: cubic ? 3 : 1, name }, { measure: false });
        if (cubic || out.method !== 'exact') approximate = true;
        return out.solid;
      };
      // each piece is made with its own holes cut out, then the pieces are joined (two closed rings are not cut from each other)
      // (a straight or round piece takes the holes in its one profile)
      const piece = (b, k) => {
        if (loops.length > 1 && exactly(b)) return made(b, loops.flatMap((l) => l.curves), `${f.id}.op${k}`);
        let one = made(b, loops[0].curves, `${f.id}.op${k}`);
        try {
          for (let j = 1; j < loops.length; j++) {
            const core = made(b, loops[j].curves, `${f.id}.h${j}p${k}`);
            try { const cut = S.boolean(one, core, 'subtract', { measure: false }); dispose(K, { engine: 'smlib', h: one }); one = cut.solid; } finally { dispose(K, { engine: 'smlib', h: core }); }
          }
        } catch (e) { dispose(K, { engine: 'smlib', h: one }); throw e; }
        return one;
      };
      let solid = null;
      try {
        stations.forEach((b, k) => {
          const one = piece(b, k);
          if (!solid) { solid = one; return; }
          try { const u = S.boolean(solid, one, 'union', { measure: false }); dispose(K, { engine: 'smlib', h: solid }); solid = u.solid; } finally { dispose(K, { engine: 'smlib', h: one }); }
        });
      } catch (e) {
        if (solid) dispose(K, { engine: 'smlib', h: solid });
        if (e instanceof FeatureError || e instanceof Refuse) throw e;
        console.warn('sweep along the path:', e?.message || e);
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
        try { const cut = S.boolean(solid, core, 'subtract', { measure: false }); dispose(K, { engine: 'smlib', h: solid }); solid = cut.solid; } finally { dispose(K, { engine: 'smlib', h: core }); }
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
    const line = pipeLine3(pieces, { d: f.d, bend: f.bend || 0, closed });
    if (line.error) fail(t('model.pipe.' + line.error, Object.fromEntries(Object.entries(line.vars).map(([k, v]) => [k, k === 'n' || k === 'm' ? v : mm(v)]))));
    const segs = line.segs;
    const tight = crossCheck(segs, f.d, closed);
    if (tight) fail(t('model.pipe.crosses', { a: mm(tight.at[0]), b: mm(tight.at[1]) }));
    const inner = wall > 0 && f.capped && !closed ? trimEnds3(segs, wall) : null;
    if (wall > 0 && f.capped && !closed && !inner) fail(t('model.pipe.caps_short', { len: mm(line.length), wall: mm(wall) }));
    await inSmlib();
    const curveOf = (s) => {
      if (s.kind === 'line') return { kind: 'line', a: s.a, b: s.b };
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
        try { const u = S.boolean(acc, one, 'union', { measure: false }); dispose(K, { engine: 'smlib', h: acc }); acc = u.solid; } finally { dispose(K, { engine: 'smlib', h: one }); }
      }
      return acc;
    };
    let solid = null;
    try {
      if (inner) {
        solid = joined(segs, [R], 'p');
        const core = joined(inner, [bore], 'core');
        try { const cut = S.boolean(solid, core, 'subtract', { measure: false }); dispose(K, { engine: 'smlib', h: solid }); solid = cut.solid; } finally { dispose(K, { engine: 'smlib', h: core }); }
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
        const cut = S.boolean(solid, made.solid, 'subtract', { measure: false });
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
   * Loft: through sketch sections (one closed loop each), on the smlib engine's skin. Ruled = straight between neighbours;
   * smooth = a spline through the sections (two sections are the same either way). Each loop is turned the same way round and
   * started at the corner nearest the first loop's start. Not built: a point or a face as a section. With guide curves or an end
   * condition (square, tangent) the faces are our own (loft-guided.js) and only the finished solid is handed to the engine.
   */
  async function loftFeature(f) {
    if (f.sections.length < 2) fail(t('model.brep_design.loft_two_sections'));
    if (!OPS[f.op]) throw new Refuse('new_body');
    const railed = !!(f.rails && f.rails.length), shaped = railed || !!(f.startCond || f.endCond);
    if (shaped && f.ruled) fail(t('model.loft.ruled_shaped'));
    if (railed && f.rails.some((x) => !x.sketch)) fail(t('model.loft.rail_sketch_only'));
    const secs = f.sections.map((s, i) => {
      if (s.point) throw new Refuse('loft_point');
      if (s.face) throw new Refuse('loft_face');
      const { f: sf, sk, frame } = sketchOf(ctx, s.sketch), pc = profileCurves(sk);
      const crossed = sectionMark(sk, frame, sf, i + 1);   // MW.920: before the loop checks, a figure eight is named for what it is
      if (crossed) failAt(t('model.loft.section_crosses', crossed.vars), crossed.at);
      if (pc.error) fail(t('model.brep_design.loft_section_error', { name: sf.name, why: pc.error }));
      if (pc.loops.length !== 1) fail(t('model.brep_design.loft_loops', { name: sf.name, n: pc.loops.length }));
      const l = pc.loops[0], c2 = l.poly.reduce((a, p) => [a[0] + p[0] / l.poly.length, a[1] + p[1] / l.poly.length], [0, 0]);
      let ar = 0;
      for (let i = 0; i < l.poly.length; i++) { const p = l.poly[i], q = l.poly[(i + 1) % l.poly.length]; ar += p[0] * q[1] - q[0] * p[1]; }
      return { sf, sk, frame, segs: l.segs, ccw: ar > 0, centre: V.toWorld(frame, c2[0], c2[1]) };
    });
    // every loop runs counter-clockwise about the way from the first section to the last
    let D = V.sub(secs[secs.length - 1].centre, secs[0].centre);
    if (V.len(D) < 1e-9) D = secs[0].frame.n;
    for (const s of secs) {
      const want = V.dot(s.frame.n, D) > 0;
      if (s.segs.length === 1 && s.segs[0].type === 'circle') { s.circleCcw = want; continue; }
      if (s.ccw !== want) s.segs = reverseSegs(s.segs);
    }
    const W = (s, p) => V.toWorld(s.frame, p[0], p[1]);
    // the corner the other loops are matched to: the start of the first section that is not a circle. Beside such a section a circle is
    // handed over as one arc per side, cut level with that section's corners, else the sides twist against each other (FX.890)
    const isCircle = (s) => s.segs.length === 1 && s.segs[0].type === 'circle';
    const lead = secs.find((s) => !isCircle(s)), first = lead ? W(lead, lead.segs[0].a) : null;
    const sections = secs.map((s, i) => {
      if (s.segs.length === 1 && s.segs[0].type === 'circle') {
        const sg = s.segs[0], n = V.mul(s.frame.n, s.circleCcw ? 1 : -1), ref = lead ? V.sub(first, lead.centre) : secs[0].frame.x, x = V.norm(V.sub(ref, V.mul(n, V.dot(ref, n))));
        const c = W(s, sg.c), y = V.cross(n, x);
        if (!lead || lead.segs.length < 2) return [{ kind: 'circle', c, x, y, r: sg.r }];
        // the corners' angles about their own centre, from the first corner; evenly spaced when they do not run one way round
        const N = lead.segs.length, at = lead.segs.map((l) => { const d = V.sub(W(lead, l.a), lead.centre); return (Math.atan2(V.dot(d, y), V.dot(d, x)) + TAU) % TAU; });
        at[0] = 0;
        const cut = at.every((a, k) => !k || a > at[k - 1] + 1e-6) ? at : at.map((_, k) => (TAU * k) / N);
        return cut.map((t0, k) => ({ kind: 'arc', c, x, y, r: sg.r, t0, t1: k + 1 < N ? cut[k + 1] : TAU }));
      }
      if (first && s !== lead) { let k = 0, bd = Infinity; s.segs.forEach((sg, j) => { const d = V.len(V.sub(W(s, sg.a), first)); if (d < bd) { bd = d; k = j; } }); s.segs = [...s.segs.slice(k), ...s.segs.slice(0, k)]; }
      return curves3(s.segs, s.frame);
    });
    await inSmlib();
    if (shaped) return shapedLoft(f, secs, sections, isCircle(secs[0]) && lead ? lead : secs[0]);
    const degree = f.ruled ? 1 : Math.min(3, sections.length - 1);
    // MW.920: two neighbors whose joining lines cross make a solid that cuts through itself: name the pair and the place
    const twist = () => {
      const x = twistMark(secs, D);
      if (x) failAt(t('model.loft.sections_twist', x.vars), x.at);
    };
    // with two flat, level sections of equal sides (or ruled), the sides are straight lines: the test is exact, so it also catches a solid that was built
    const straight = degree === 1 && secs.every((s) => Math.abs(V.dot(s.frame.n, secs[0].frame.n)) > 1 - 1e-9 && s.segs.length === secs[0].segs.length);
    if (straight) twist();
    let made;
    try { made = S.feature('loft', null, { sections, degree, name: f.id }, { measure: false }); }
    catch (e) { twist(); throw e; }
    const ids = (isCircle(secs[0]) && lead ? lead : secs[0]).segs.map((sg) => sg.id);
    let extra = 0;
    const tools = [smlibTool(made.solid, f.op, (nm) => {
      const rest = nm.startsWith(f.id + '.') ? nm.slice(f.id.length + 1) : nm, m = /^side:(\d+)$/.exec(rest);
      if (rest === 'start' || rest === 'end') return `${f.id}.${rest}`;
      return m && ids[+m[1]] !== undefined ? `${f.id}.side:${ids[+m[1]]}` : `${f.id}.side:x${extra++}`;   // i18n-ignore: face names (identifiers)
    })];
    const counts = secs.map((s) => s.segs.length), differ = new Set(secs.filter((s) => !(lead && isCircle(s))).map((s) => s.segs.length)).size > 1, r = {};
    if (made.method !== 'exact') notes.push({ feature: f.id, note: 'loft_spline' });
    ctx.tools.set(f.id, [{ op: f.op }]);
    try { await apply(f, r, tools); } catch (e) { twist(); throw e; }
    const warning = differ ? t('model.krn.loft_sides_differ', { counts: counts.join(', ') }) : r.warning;
    return warning ? { warning } : {};
  }

  /** Loft with guide curves and / or end conditions: loft-guided.js makes the faces, the engine takes the finished solid. */
  async function shapedLoft(f, secs, sections, ids0) {
    const guides = [];
    for (const rail of f.rails || []) {
      const { f: gf, sk, frame } = sketchOf(ctx, rail.sketch);
      let found;
      try { found = sketchCurves(sk, frame, { entities: rail.entities || null, label: gf.name }); }
      catch (e) { if (e instanceof GordonError) fail(e.message); throw e; }
      found.forEach((c, i) => guides.push({ name: found.length > 1 ? t('model.loft.rail_numbered', { name: gf.name, n: i + 1 }) : gf.name, f: c.f, breaks: c.breaks }));
    }
    const names = secs.map((s) => s.sf.name);
    const faces = [f.startCond, f.endCond].some((c) => c && c.kind === 'tangent') ? neighborFaces() : null;
    const condition = (c, k) => {
      if (!c) return null;
      const across = secs[k].frame.n;
      const dir = c.kind === 'square' ? () => across : (point, along) => tangentAway(faces, point, along, across, names[k]);
      return { kind: c.kind, strength: c.strength ?? 1, dir };
    };
    let made;
    try {
      const out = loftGuided(K.N, { sections, guides, start: condition(f.startCond, 0), end: condition(f.endCond, secs.length - 1), names, name: f.id });
      made = { ...out, solid: S.importSolid({ format: 'krn-solid', v: 1, name: f.id, 'krn.smlib': { v: 1, ...out.topo } }, { measure: false }).solid };
    } catch (e) {
      if (e instanceof LoftRefuse) fail(t(LOFT_WHY[e.code] || 'model.loft.shaped_failed', e.vars));
      if (e instanceof FeatureError || e instanceof Refuse || e instanceof Fallback) throw e;
      fail(t('model.loft.shaped_failed'));
    }
    const ids = ids0.segs.map((sg) => sg.id), used = new Set();
    let extra = 0;
    const tools = [smlibTool(made.solid, f.op, (nm) => {
      const rest = nm.startsWith(f.id + '.') ? nm.slice(f.id.length + 1) : nm, m = /^side:(\d+)$/.exec(rest);
      if (rest === 'start' || rest === 'end') return `${f.id}.${rest}`;
      const id = m ? ids[made.pieces[+m[1]]] : undefined;
      if (id === undefined || used.has(id)) return `${f.id}.side:x${extra++}`;   // i18n-ignore: face names (identifiers)
      used.add(id);
      return `${f.id}.side:${id}`;
    })];
    const r = {};
    ctx.tools.set(f.id, [{ op: f.op }]);
    await apply(f, r, tools);
    return { ...(r.warning ? { warning: r.warning } : {}), ...(guides.length ? { gordon: { dev: made.dev, guides: guides.length } } : {}) };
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
  const freeBody = () => !!body && body.engine === 'smlib' && S.topology(body.h).faces.some((x) => x.s.kind === 'nurbs');
  /**
   * 0.15 MW.714: a wall whose sides are free curves. The closed `profile` is extruded `height` along `dir` in the smlib engine,
   * the body is cut from it, the shells `keep(tp)` passes are offered to `pick` ([{ tp, h }] → the ones kept; `all`: every
   * shell's topology) and each comes back as a tool to
   * add. A shell that runs out of the part is never read back (the engine may not take such a piece): faces renamed by `name(i)`. `along`: points on the curved sides, so the tool's box holds their bulge.
   */
  async function curveWalls({ profile, dir, height, tag, empty, keep, pick, name, along }) {
    await inSmlib();
    const made = [], shells = [];
    try {
      const slab = S.feature('extrude', null, { profile, direction: dir, distance: height, name: tag }, { measure: false }).solid;
      made.push(slab);
      let diff;
      try { diff = S.boolean(slab, body.h, 'subtract', { measure: false }).solid; } catch (e) { if (emptyBool(e)) fail(empty()); throw e; }
      made.push(diff);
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
  BODY.rib = async (f) => {
    if (bodies.length > 1) throw new Refuse('rib_bodies');
    if (!body) fail(t('rib.err.no_body'));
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
    const cmw = engOf(body).measure(body.h).centroid;
    if (!cmw) throw new Refuse('rib_centroid');
    const cm = V.toPlane(frame, cmw), left = [-chord[1], chord[0]], mid0 = [(pts[0][0] + pts[n - 1][0]) / 2, (pts[0][1] + pts[n - 1][1]) / 2];
    const toward = (cm[0] - mid0[0]) * left[0] + (cm[1] - mid0[1]) * left[1] >= 0 ? 1 : -1, side = toward * (f.flip ? -1 : 1), D = [left[0] * side, left[1] * side];
    const ext = [[pts[0][0] - d0[0] * Eext, pts[0][1] - d0[1] * Eext], ...pts.slice(1, -1), [pts[n - 1][0] + d1[0] * Eext, pts[n - 1][1] + d1[1] * Eext]];
    const far = ext.map((p) => [p[0] + D[0] * Eext, p[1] + D[1] * Eext]).reverse();
    let poly = [...ext, ...far], area = 0;
    let segs;
    const lift = f.side === 'mid' ? -f.t / 2 : f.side === 'front' ? 0 : -f.t;
    // the shell beside the chain holds the point a little off the middle of a chain piece, at mid-thickness
    const k = Math.floor((n - 1) / 2), ms = curved ? cch[Math.floor(cch.length / 2)] : null;
    const mid2 = !ms ? [(pts[k][0] + pts[k + 1][0]) / 2, (pts[k][1] + pts[k + 1][1]) / 2] : ms.k === 'a' ? ms.mid : ms.k === 's' ? chainPoints([ms], 2)[Math.floor(chainPoints([ms], 2).length / 2)] : [(ms.a[0] + ms.b[0]) / 2, (ms.a[1] + ms.b[1]) / 2];
    const probe = V.add(V.toWorld(frame, mid2[0], mid2[1]), V.mul(frame.n, lift + f.t / 2));
    const h = 0.25 * f.t, pc = V.add(probe, V.add(V.mul(frame.x, D[0] * 0.5 * h), V.mul(frame.y, D[1] * 0.5 * h))), pf = { o: V.sub(pc, V.add(V.mul(frame.x, h), V.add(V.mul(frame.y, h), V.mul(frame.n, h)))), x: frame.x, y: frame.y, n: frame.n };   // a little off the chain, into the rib's side: the chain's plane does not run through the probe's corners
    const probeSquare = () => prism({ outer: { segs: [[0, 0], [2 * h, 0], [2 * h, 2 * h], [0, 2 * h]].map((p, i, a) => ({ type: 'line', a: p, b: a[(i + 1) % 4], id: 'p' + i })), circleCcw: true }, holes: [] }, pf, 0, 2 * h, () => 'probe');
    // open: the piece runs out to the far side of the slab, so the edge never meets the body on that side
    const openCheck = (rb) => { if (isOpen(rb)) fail(t('rib.err.open')); };
    const isOpen = (rb) => {
      const corners = [];
      for (const x of [rb.min[0], rb.max[0]]) for (const y of [rb.min[1], rb.max[1]]) for (const z of [rb.min[2], rb.max[2]]) corners.push(V.toPlane(frame, [x, y, z]));
      const reach = Math.max(...corners.map((c) => (c[0] - mid2[0]) * D[0] + (c[1] - mid2[1]) * D[1])), along = Math.max(...corners.map((c) => Math.abs((c[0] - mid2[0]) * chord[0] + (c[1] - mid2[1]) * chord[1])));
      return reach > 0.5 * Eext || along > 0.5 * Eext;
    };
    if (wavy || freeBody()) {   // a wall on a body with a free-form face is cut in the same engine
      const dd = (p) => [p[0] + D[0] * Eext, p[1] + D[1] * Eext], e0 = ext[0], e1 = ext[ext.length - 1], L = (a, b) => ({ k: 'l', a, b });
      const run = curved ? cch : pts.slice(1).map((p, i) => L(pts[i], p));
      const loop = [L(e0, pts[0]), ...run, L(pts[n - 1], e1), L(e1, dd(e1)), L(dd(e1), dd(e0)), L(dd(e0), e0)];
      const W = (p) => V.add(V.toWorld(frame, p[0], p[1]), V.mul(frame.n, lift));
      const line = curved ? chainPoints(cch) : pts;   // the curve's own reach in the box (its vertices alone miss a bulge)
      return { tools: await curveWalls({ profile: loop.map((x) => engineCurve(x.k === 'a' ? arcAsCurve(x) : x, W)), dir: frame.n, height: f.t, tag: `${f.id}.slab`, empty: () => t('rib.err.inside'),
        keep: (tp) => !isOpen(tp.box),
        pick: (shells, all) => {
          const pr = topoToSmlibRaw(probeSquare(), 'probe');
          /** The volume the probe shares with a solid (0: they are apart). */
          const shared = (h) => { try { const o = S.boolean(h, pr, 'intersect', { measure: true }); dispose(K, { engine: 'smlib', h: o.solid }); return o.volume; } catch (e) { if (emptyBool(e) || e?.vars?.vars?.where === 'get_faces') return 0; throw e; } };   // two solids apart: the engine answers either way
          try {
            const hit = shells.find((sh) => shared(sh.h) > 0);
            // no closed piece beside the chain: it runs in the body, or the piece beside it is one that runs out of the part
            if (!hit) fail(t(all.some((tp) => isOpen(tp.box)) && !(shared(body.h) > 0.5 * (2 * h) ** 3) ? 'rib.err.open' : 'rib.err.inside'));
            return [hit];
          } finally { dispose(K, { engine: 'smlib', h: pr }); }
        },
        name: (i) => `${f.id}.rib:${i}`, along: line.flatMap((p) => [W(p), V.add(W(p), V.mul(frame.n, f.t))]) }) };   // i18n-ignore: a face name (identifier)
    }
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
      slab = topoToNurbs(prism({ outer: { segs, circleCcw: true }, holes: [] }, { o: V.add(frame.o, V.mul(frame.n, lift)), x: frame.x, y: frame.y, n: frame.n }, 0, f.t, () => `${f.id}.slab`), 'slab'); made.push(slab);
      const A = await inNurbs({ b: body, box });
      try {
        try { diff = E.boolean(slab, A.h, 'subtract', { require: 'exact', display: false }); } catch (e) { if (emptyBool(e)) fail(t('rib.err.inside')); throw e; }
      } finally { if (A.made) dispose(K, { engine: 'nurbs', h: A.h }); }
      made.push(diff.solid);
      for (const tp of shellTopos(nurbsTopo(diff.solid))) {
        const h = topoToNurbs(tp, 'piece'); made.push(h);
        shells.push({ tp, h });
      }
      const pr = topoToNurbs(probeSquare(), 'probe'); made.push(pr);
      const hit = shells.find((sh) => { try { return E.boolean(sh.h, pr, 'intersect', { require: 'exact', display: false }).volume > 0; } catch (e) { if (emptyBool(e)) return false; throw e; } });
      if (!hit) fail(t('rib.err.inside'));
      openCheck(hit.tp.box);
      let i = 0;
      const named = { ...hit.tp, faces: hit.tp.faces.map((fc) => ({ ...fc, name: `${f.id}.rib:${i++}` })) };   // i18n-ignore: a face name (identifier)
      return { tools: [{ topo: named, op: 'add' }] };
    } finally { for (const h of made) dispose(K, { engine: 'nurbs', h }); }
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
    const matrixOf = (i) => BD.rigid(turns[i], base.p, V.sub(path.at(st[i]).p, base.p));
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
    bodies.push({ id: nextId(f), b: { engine: 'nurbs', h: topoToNurbs(tp, f.id) }, box: { min: tp.box.min.slice(), max: tp.box.max.slice() } });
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
    if (bodies.length > 1) throw new Refuse('web_bodies');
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
    if (freeBody()) {   // MW.714: its extent from the surface mesh (it cannot be handed back for the exact box)
      const p = S.tessellate(body.h, { tol: 0.01 }).mesh.positions;
      for (let i = 0; i < p.length; i++) { const k = i % 3; un.min[k] = Math.min(un.min[k], p[i]); un.max[k] = Math.max(un.max[k], p[i]); }
    } else for (const e of bodies) { const A = await inNurbs(e); try { const bx = exactBoxOfTopo(nurbsTopo(A.h)); for (let k = 0; k < 3; k++) { un.min[k] = Math.min(un.min[k], bx.min[k]); un.max[k] = Math.max(un.max[k], bx.max[k]); } } finally { if (A.made) dispose(K, { engine: 'nurbs', h: A.h }); } }
    let zlo = Infinity, zhi = -Infinity;
    for (const x of [un.min[0], un.max[0]]) for (const y of [un.min[1], un.max[1]]) for (const z of [un.min[2], un.max[2]]) { const d = V.dot(V.sub([x, y, z], frame.o), frame.n); zlo = Math.min(zlo, d); zhi = Math.max(zhi, d); }
    const Eext = 4 * Math.max(1, V.len(V.sub(un.max, un.min)) + V.len(V.sub(V.mul(V.add(un.max, un.min), 0.5), frame.o)));
    const [dl, dr] = f.side === 'mid' ? [f.t / 2, f.t / 2] : f.side === 'left' ? [f.t, 0] : f.side === 'right' ? [0, f.t] : [f.t, f.t];
    const tang0 = (x, end) => { if (x.k === 's') return curveTangent(x, end); if (x.k === 'l') { const d = [x.b[0] - x.a[0], x.b[1] - x.a[1]], l = Math.hypot(...d); return [d[0] / l, d[1] / l]; } const p = end ? x.b : x.a, w = [p[0] - x.c[0], p[1] - x.c[1]], l = Math.hypot(...w), sg = x.ccw ? 1 : -1; return [-sg * w[1] / l, sg * w[0] / l]; };
    const made = [];
    const pieces = [], walls = [];
    let wallFaces = 0;
    try {
      for (const ch0 of [...chains, ...rings]) {
        if (!ch0.ring) { const xs = selfCrossing(chainPoints(ch0)); if (xs) fail(t('model.bodies.web.self', { at: xs.map((v) => +v.toFixed(2)).join(', ') })); }
        // 0.15 MW.714: a chain with a spline or an ellipse, or a whole one: its sides are free curves (curveWalls)
        if (freeBody() || ch0.bs || (!ch0.ring && ch0.some((x) => x.k === 's'))) { walls.push(...await curvedWeb(ch0, { frame, dl, dr, zlo, zhi, un, Eext, sc, tang0, tag: `${f.id}.slab`, name: () => `${f.id}.web:${wallFaces++}` })); continue; }
        if (ch0.ring) {   // a closed curve: the wall is the ring between two circles, mid: ± t / 2 about the circle; left: inside it; right: outside it
          const rin = ch0.r - dl, rout = ch0.r + dr;
          if (!(rin > 1e-9 * sc)) fail(t('model.bodies.web.radius', { r: +ch0.r.toFixed(3) }));
          const ringSlab = topoToNurbs(prism({ outer: { segs: [{ type: 'circle', c: ch0.c, r: rout, id: 'wo' }], circleCcw: true }, holes: dl + dr > 0 ? [{ segs: [{ type: 'circle', c: ch0.c, r: rin, id: 'wi' }], circleCcw: false }] : [] }, { o: V.add(frame.o, V.mul(frame.n, zlo)), x: frame.x, y: frame.y, n: frame.n }, 0, zhi - zlo, () => `${f.id}.web`), 'web'); made.push(ringSlab);   // i18n-ignore: a face name (identifier)
          const A0 = await inNurbs({ b: body || bodies[0].b, box });
          let diff0;
          try { try { diff0 = E.boolean(ringSlab, A0.h, 'subtract', { require: 'exact', display: false }); } catch (e) { if (emptyBool(e)) fail(t('model.bodies.web.inside')); throw e; } } finally { if (A0.made) dispose(K, { engine: 'nurbs', h: A0.h }); }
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
        const slab = topoToNurbs(prism({ outer: { segs: segs2, circleCcw: true }, holes: [] }, { o: V.add(frame.o, V.mul(frame.n, zlo)), x: frame.x, y: frame.y, n: frame.n }, 0, zhi - zlo, () => `${f.id}.web`), 'web'); made.push(slab);   // i18n-ignore: a face name (identifier)
        const A = await inNurbs({ b: body || bodies[0].b, box });
        let diff;
        try { try { diff = E.boolean(slab, A.h, 'subtract', { require: 'exact', display: false }); } catch (e) { if (emptyBool(e)) fail(t('model.bodies.web.inside')); throw e; } } finally { if (A.made) dispose(K, { engine: 'nurbs', h: A.h }); }
        made.push(diff.solid);
        for (const tp of shellTopos(nurbsTopo(diff.solid))) {
          const bx = exactBoxOfTopo(tp), e0 = 1e-7 * Math.max(1, V.len(V.sub(un.max, un.min)));
          if (bx.min.every((v, k) => v >= un.min[k] - e0) && bx.max.every((v, k) => v <= un.max[k] + e0)) pieces.push(tp);
        }
      }
    } finally { for (const h of made) dispose(K, { engine: 'nurbs', h }); }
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
  async function curvedWeb(ch0, { frame, dl, dr, zlo, zhi, un, Eext, sc, tang0, tag, name }) {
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
    let loop;
    if (ch0.ring && !ch0.bs) {   // a circle: its two sides are circles
      if (!(ch0.r - dl > 1e-9 * sc)) fail(t('model.bodies.web.radius', { r: +ch0.r.toFixed(3) }));
      const [cx, cy] = ch0.c;
      loop = [ch0.r + dr, ...(dl + dr > 0 ? [ch0.r - dl] : [])].flatMap((r) => [1, -1].map((u) => arcAsCurve({ a: [cx + u * r, cy], b: [cx - u * r, cy], c: [cx, cy], r, ccw: true })));
    } else if (ch0.ring) {
      const q = SPL.tessellate(ch0.bs, 32);
      let area = 0;
      for (let i = 0; i + 1 < q.length; i++) area += q[i][0] * q[i + 1][1] - q[i + 1][0] * q[i][1];
      const ccw = area > 0, sides = [aside(ch0, ccw ? -dr : dr), aside(ch0, ccw ? dl : -dl)].map((c) => ringHalves(c.bs));
      for (const h of sides) { const xs = selfCrossing(chainPoints(h), true); if (xs) fail(t('model.bodies.web.cross')); }
      loop = sides.flat();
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
    const W = (p) => V.add(V.toWorld(frame, p[0], p[1]), V.mul(frame.n, zlo));
    const line = loop.filter((x) => x.k === 's').flatMap((x) => chainPoints([x], 16));
    return curveWalls({ profile: loop.map((x) => engineCurve(x, W)), dir: frame.n, height: zhi - zlo, tag, empty: () => t('model.bodies.web.inside'), name,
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
  async function weldBody(e) {
    const A = await inNurbs(e), bd = { engine: 'nurbs', h: A.h };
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
      return { id: e.id, faces, tris };
    } finally { if (A.made) dispose(K, { engine: 'nurbs', h: A.h }); }
  }
  /**
   * Weld (0.15): fillet and edge weld beads on the straight joints between bodies (weld-joints.js), each bead or tack a body
   * of its own, never joined to the parts. Worked out again at every rebuild, so the beads follow the parts.
   */
  BODY.weld = async (f) => {
    unfocus();
    const real = bodies.filter((e) => e.b && !BD.isWeldBody(part, e.id) && !BD.isReferenceBody(part, e.id));
    const picked = f.bodies.length ? f.bodies.map((id) => entryOf(id, 'body')).filter((e) => real.includes(e)) : real;
    if (picked.length < 2) fail(t('model.bodies.weld.need'));
    if (real.length > WELD_MAX_BODIES) fail(t('model.bodies.weld.too_many', { n: WELD_MAX_BODIES }));
    const made = new Map();
    for (const e of real) made.set(e, await weldBody(e));
    const found = findJoints(picked.map((e) => made.get(e)), { gap: f.gap, leg: f.leg, width: f.width, height: f.height, covers: [...made.values()] });
    const off = new Set(f.off), list = [];
    if (f.stitch === true && !(f.stitchPitch >= f.stitchLength)) fail(t('model.bodies.weld.pitch_short'));
    const sides = f.stitch === true && f.stitchSides === 'staggered', paired = f.stitch === true ? pairSides(found.joints, picked.map((e) => made.get(e))) : null;
    let beads = 0, total = 0, capped = found.capped;
    for (const J of found.joints) {
      const on = !off.has(J.key);
      list.push({ key: J.key, kind: J.kind, bodies: J.bodies, length: J.length, on });
      if (!on) continue;
      const jr = J.stretches.length ? [Math.min(...J.stretches.map((s) => s.t0)), Math.max(...J.stretches.map((s) => s.t1))] : [0, 0];
      const pr = paired?.get(J.key), origin = pr ? pr.origin : jr[0], shift = pr && pr.side === 1 && sides ? f.stitchPitch / 2 : 0;
      for (const s of J.stretches) {
        const L = s.t1 - s.t0;
        for (const [from, to] of f.stitch === true ? stitchSpans(s.t0, s.t1, f.stitchLength, f.stitchPitch, shift, origin, jr[1], WELD_MAX_BEADS - beads + 1) : f.tacks ? tackSpans(L, f.tackLength, f.pitch) : [[0, L]]) {
          if (beads >= WELD_MAX_BEADS) { capped = true; break; }
          const k = beads + 1, topo = beadTopo(s, from, to, f, (kind, i) => `${f.id}.weld${k}:${kind}${i === null ? '' : i}`);
          bodies.push({ id: nextId(f), b: { engine: 'nurbs', h: topoToNurbs(topo, f.id) }, box: { min: topo.box.min.slice(), max: topo.box.max.slice() } });
          beads++; total += to - from;
        }
      }
    }
    const warn = [...(found.joints.length ? [] : [t('model.bodies.weld.none', { gap: f.gap })]), ...(capped ? [t('model.bodies.weld.capped')] : [])];
    return { weld: { joints: list, beads, total }, ...(warn.length ? { warning: warn.join(' ') } : {}) };
  };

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
  async function offsetSolidOf(e, d) {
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
    try { out = S.feature('offset', src, { distance: d }, { measure: false }); }
    catch (err) { if (err && err.code === 'krn.err.failed' && /^offset_/.test((err.vars || {}).cause || '')) no(); throw err; }
    finally { if (temp) dispose(K, { engine: 'smlib', h: src }); }
    const tm = S.tessellate(out.solid, {});
    if (!tm.closed || checkBody(tm.mesh).faults.some((x) => x.kind === 'selfcross' || x.kind === 'inverted')) { dispose(K, { engine: 'smlib', h: out.solid }); no(); }
    const box = freshBox(), P = tm.mesh.positions;
    for (let i = 0; i < P.length; i++) { const k = i % 3; if (P[i] < box.min[k]) box.min[k] = P[i]; if (P[i] > box.max[k]) box.max[k] = P[i]; }
    return { h: out.solid, box };
  }
  /** A Combine tool grown by the cut gap, as inNurbs hands a tool over. */
  async function grownTool(e, gap) {
    const g = await offsetSolidOf(e, gap);
    try { return await inNurbs({ b: { engine: 'smlib', h: g.h } }); } finally { dispose(K, { engine: 'smlib', h: g.h }); }
  }

  BODY.offsetbody = async (f) => {
    unfocus();
    if (!bodies.length) fail(t('model.bodies.offset.no_bodies'));
    if (!(Math.abs(f.d) >= 0.001 && Math.abs(f.d) <= BD.OFFSET_MAX)) fail(t('model.bodies.offset.range'));
    // none named = every body but the weld beads
    const es = f.bodies.length ? f.bodies.map((id) => entryOf(id, 'body')) : bodies.filter((e) => !BD.isWeldBody(part, e.id));
    const made = [];
    try { for (const e of es) made.push(await offsetSolidOf(e, f.d)); }
    catch (err) { for (const m of made) dispose(K, { engine: 'smlib', h: m.h }); throw err; }
    es.forEach((e, k) => { if (!protect.has(e.b.h)) drop(e.b); e.b = { engine: 'smlib', h: made[k].h }; e.box = made[k].box; });
    return { count: es.length };
  };

  BODY.combine = async (f) => {
    unfocus();
    if (!bodies.length) fail(t('model.brep_bodies.combine.no_bodies'));
    if (!f.target) fail(t('model.brep_bodies.combine.pick_target'));
    if (!f.tools.length) fail(t('model.brep_bodies.combine.pick_tools'));
    if (f.tools.includes(f.target)) fail(t('model.brep_bodies.combine.target_is_tool'));
    const tgt = entryOf(f.target, 'target'), tls = f.tools.map((id) => entryOf(id, 'tool'));
    const gap = BD.cutGap(f);   // 0.15: what is cut out is each tool grown by the gap; the tool bodies themselves stay as they are
    const A = await inNurbs(tgt);
    let cur = A.h, curMade = A.made;
    const op = f.op === 'join' ? 'union' : f.op === 'cut' ? 'subtract' : 'intersect';
    const keeping = BD.keepsRemoved(f);   // 0.15 MW.680: the common part of the target and each tool, taken before the tool is
    const O = BD.combineOpts(f);   // 0.16 MW.1188: Options. This engine folds the tools one after another already and unites faces of one surface in every boolean, so Merge faces has nothing more to do; a Tolerance is not used (said in the step's note)
    const named = (tl, why) => { const e = new FeatureError(t('model.brep_bodies.combine.tool_failed', { body: BD.bodyLabel(part, tl.id), why })); e.tool = tl.id; return e; };
    let taken = null;
    try {
      for (const tl of tls) {
        const B = gap ? await grownTool(tl, gap) : await inNurbs(tl);
        let T = null, out;
        try {
          T = renamed(B.h, (n) => `${n}@${f.id}`, 'tool');   // the tool faces it brings gain @<combine> (brep-bodies.js)
          if (keeping) { const hit = shared(cur, T); if (hit) { const have = taken; taken = null; taken = unite(have, hit); } }
          try { out = E.boolean(cur, T, op, { require: 'exact', display: false }); }
          catch (e) {
            const why = t(f.op === 'cut' ? 'model.brep_bodies.combine.cut_all' : f.op === 'intersect' ? 'model.brep_bodies.combine.no_overlap' : 'model.brep_bodies.combine.no_solid');
            if (emptyBool(e)) { if (O.each) throw named(tl, why); fail(why); }
            if (O.each && !(e && e.code === 'krn.err.handle') && !(e instanceof FeatureError)) throw named(tl, t('model.brep_bodies.combine.tool_unfit'));
            throw e;
          }
        } finally { if (T) dispose(K, { engine: 'nurbs', h: T }); if (B.made) dispose(K, { engine: 'nurbs', h: B.h }); }
        if (curMade) dispose(K, { engine: 'nurbs', h: cur });
        cur = out.solid; curMade = true;
      }
    } catch (e) { if (taken) dispose(K, { engine: 'nurbs', h: taken }); if (curMade) dispose(K, { engine: 'nurbs', h: cur }); if (A.made && cur !== A.h) dispose(K, { engine: 'nurbs', h: A.h }); throw e; }
    if (A.made && cur !== A.h) dispose(K, { engine: 'nurbs', h: A.h });
    const removed = taken ? asRemoved(taken, f) : null;
    put(tgt, cur);
    if (!f.keep && !gap) for (const e of tls) { bodies.splice(bodies.indexOf(e), 1); if (!protect.has(e.b.h)) drop(e.b); }
    if (removed) keepBodies(f, [removed]);
    const out = {};
    if (O.tol || O.merge || O.each) out.info = { combine: { tol: 0, merge: O.merge, each: O.each, ...(O.tol ? { tolAsked: O.tol } : {}) } };   // the report line: no tolerance was used here
    if (O.tol) out.warning = t('model.brep_bodies.combine.tol_not_here', { tol: O.tol });
    if (keeping && !removed) out.warning = t('model.bodies.removed_none');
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
    const M4 = frames ? frames.M : moveMatrix(f);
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
    return { count: es.length, move };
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
          try { r = smlib ? S.boolean(A.h, tool, op, { measure: false }) : E.boolean(A.h, tool, op, { require: 'exact', display: false }); }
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
  const keys = checkpoints ? prefixKeys(part) : null;   // after solving the sketches, so a rebuild of an unchanged part hashes the same
  if (keys) {
    const q = CP.list.findIndex((c) => c.res !== part.resolution || c.n > keys.length || c.key !== keys[c.n - 1]);
    if (q >= 0) cpDrop(q);
    const c = CP.list.filter((x) => x.n <= built).pop();
    if (c) {
      first = c.n; bodies = c.bodies.map((e) => ({ id: e.id, b: e.b, box: { min: e.box.min.slice(), max: e.box.max.slice() } })); alias = new Map(c.alias);
      for (const [k, v] of c.results) ctx.results.set(k, { ...v });
      for (const k of ['frames', 'candidates', 'axes', 'holeAxes', 'tools', 'refGeom', 'threads']) for (const [a, b] of c[k]) ctx[k].set(a, b);
      notes.push(...c.notes);
      if (bodies.some((e) => e.b.engine === 'smlib') && !S) S = await K.smlib();
      if (c.n === built && c.tables) cached = c;
    }
  } else if (!checkpoints) clearCheckpoints(), CP.K = K;
  let lastCp = CP.list.length ? CP.list[CP.list.length - 1] : null;
  const cpTake = (n) => {
    if (!keys || CP.list.some((c) => c.n === n)) return;
    while (CP.list.length && CP.list[CP.list.length - 1].n > n) cpDrop(CP.list.length - 1);
    while (CP.list.length >= CP_MAX && cpThin());
    const c = { n, key: keys[n - 1], res: part.resolution, bodies: bodies.map((e) => ({ id: e.id, b: e.b, box: { min: e.box.min.slice(), max: e.box.max.slice() } })), alias: new Map(alias), notes: notes.slice(), results: new Map([...ctx.results].map(([k, v]) => [k, { ...v }])), tables: null };
    for (const k of ['frames', 'candidates', 'axes', 'holeAxes', 'tools', 'refGeom', 'threads']) c[k] = new Map(ctx[k]);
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

  const when = conditionStates(part);   // 0.14 MW.227
  for (let i = first; i < part.features.length; i++) {
    const f = part.features[i];
    if (progress && built) progress(Math.min(1, i / built));
    const r = { status: 'ok' };
    ctx.results.set(f.id, r);
    if (i >= built) { r.status = 'rolled'; continue; }
    if (f.suppressed) { r.status = 'suppressed'; continue; }
    const w = when.get(f.id);
    if (w?.off) { r.status = 'suppressed'; r.when = true; continue; }
    if (w?.error) r.warning = t('when.error', { error: w.error });
    const blocked = dependsOn(f).map((d) => [d, ctx.results.get(d)]).find(([, x]) => !x || x.status !== 'ok');
    if (blocked) {
      const g = part.features.find((x) => x.id === blocked[0]);
      r.status = 'skipped';
      r.message = g ? t(NEEDS_KEY[blocked[1]?.status] || 'model.kernel.needs.not_built', { name: g.name }) : t('model.kernel.needs.gone');
      continue;
    }
    if (f.type === 'import' && f.reference === true && f.mesh) continue;   // 0.14 MW.248: a reference body is shown (refimport.js), never built: the exact kernel keeps going
    if (!KRN_BUILT.has(f.type)) throw new Fallback(f.id, 'feature_type', { label: FEATURE_LABELS[f.type] || f.type });
    ctx.solveInfo = null;
    // MW.946: this step's face and edge references against the bodies as they are now (which piece; which are lost)
    let refs = 0;
    walkRefs(f, () => { refs++; });
    if (refs && liveBodies().length) {
      try {
        const all = liveBodies().map((bd) => rows(bd));
        const c = checkRefs(f, all.flatMap((R) => R.faces.map((x) => ({ name: x.name, at: x.row.at, line: x.line, aka: x.aka }))), all.flatMap((R) => R.edges.map((e) => ({ faces: e.faces, at: e.at, lines: e.lines }))));
        if (c.stamps.length) r.stamps = c.stamps;
        if (c.lost.length) r.lost = c.lost;
      } catch (e2) { if (e2 && e2.code === 'krn.err.handle') throw e2; }
    }
    // ORS4.20: a sketch's projected edges are found among the exact body's own edges (kernel.js's sketch step asks)
    ctx.edgesNow = () => { const L = liveBodies(); return L.length ? L.flatMap((bd) => rows(bd).edges.map((e) => ({ ...e.row, faces: e.faces, at: e.at }))) : null; };
    // 0.14 MW.360: the facets of the exact bodies as they stand (a cut or an outline in a sketch is found again in them)
    ctx.meshNow = () => {
      const L = liveBodies();
      if (!L.length) return null;
      const bx = unionBox(), tol = 0.001 * Math.max(1, V.len(V.sub(bx.max, bx.min))), pos = [], idx = [];
      for (const bd of L) {
        const m = engOf(bd).tessellate(bd.h, { tol }).mesh, base = pos.length / 3;
        for (const v of m.positions) pos.push(v);
        for (const i of m.indices) idx.push(i + base);
      }
      return { positions: Float32Array.from(pos), indices: Uint32Array.from(idx) };
    };
    ctx.followed ||= new Map();
    const startList = bodies.map((e) => ({ id: e.id, b: e.b, box: { min: e.box.min.slice(), max: e.box.max.slice() } })), alias0 = new Map(alias), notes0 = notes.length;
    protect = new Set(startList.map((e) => e.b.h)); fresh = 0; curF = f; fi = -1; body = null; box = freshBox();
    if (bodies.length === 1) focus(0);   // one body: the whole feature works on it, as before; with several, each feature step picks its own
    try {
      let out;
      if (TOOLS[f.type]) out = await TOOLS[f.type](f, ctx);
      else if (BODY[f.type]) out = await BODY[f.type](f);
      else out = KF[f.type](f, ctx) || {};   // sketch, plane, axis, point: kernel.js's own (no solid is made)
      if (out.solve) r.solve = out.solve;
      if (out.warning) r.warning = out.warning;
      if (out.count) r.count = out.count;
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
      if (out.weld) r.weld = out.weld;   // 0.15: the joints found and what was welded, for the panel
      if (out.tools) {
        ctx.tools.set(f.id, out.tools);
        const keeping = BD.keepsRemoved(f), taken = keeping ? await removedBy(f, out.tools) : [];   // 0.15 MW.680
        try { await apply(f, r, out.tools); unfocus(); } catch (e) { for (const h of taken) dispose(K, { engine: 'nurbs', h }); throw e; }
        if (taken.length) keepBodies(f, taken); else if (keeping) r.warning = t('model.bodies.removed_none');
      }
      unfocus();
      // 0.15 MW.802: which bodies this step changed or made, asked before the old solids go. A record only: a solid that cannot be measured never fails the step
      if (r.status === 'ok') { try { r.made = madeBy(f, startList, bodies, lookAt); if (r.made.gone?.length) r.gone = r.made.gone; } catch (e1) { if (e1 && e1.code === 'krn.err.handle') throw e1; } }
      const live = new Set(bodies.map((e) => e.b.h));
      for (const e of startList) if (!live.has(e.b.h)) drop(e.b);
      if (r.status === 'ok') r.bodies = bodies.map((e) => e.id);
    } catch (e0) {
      const e = refused(f, e0);
      // whatever this feature made is freed; the bodies are the ones it found
      const mine = [...bodies.filter((e2) => e2.b).map((e2) => e2.b), ...(body ? [body] : [])];
      for (const b2 of mine) if (!protect.has(b2.h)) drop(b2);
      bodies = startList; body = null; fi = -1; box = freshBox(); alias = alias0; notes.length = notes0;
      if (e instanceof Fallback) throw e;
      if (e && e.code === 'krn.err.handle') throw e;
      if (!(e instanceof FeatureError)) throw new Fallback(f.id, 'error', { error: e && e.message ? e.message : String(e) });
      // a mistake in the feature, as on the mesh kernel: it is skipped and the body stays as it was
      r.status = 'error'; r.message = e.message;
      if (e.at) r.at = e.at;
      if (e.tool) r.tool = e.tool;   // 0.16 MW.1188
      if (f.type === 'sketch' && ctx.solveInfo) r.solve = ctx.solveInfo;
      ctx.tools.delete(f.id);
    }
    protect = new Set();
    // keep the state after this feature when it changed the bodies (and after the last one built, whatever it was)
    if (keys && (i + 1 === built || !lastCp || sig(lastCp.bodies) !== sig(bodies))) cpTake(i + 1);
  }
  for (const id of [...ctx.threads.keys()]) if (ctx.results.get(id)?.status !== 'ok') ctx.threads.delete(id);
  const tBuild = performance.now() - t0;
  const out = { resumed: first, ...(ctx.followed?.size ? { followed: [...ctx.followed] } : {}), results: ctx.results, mesh: null, stats: null, bodies: [], faceBody: [], frames: ctx.frames, candidates: ctx.candidates, axes: ctx.axes, holeAxes: ctx.holeAxes, refGeom: ctx.refGeom, faces: null, edges: null, named: false, threads: ctx.threads,
    krn: { engine: bodies.some((e) => e.b.engine === 'smlib') ? 'smlib' : 'nurbs', method: 'exact', smlib: !!S, resumed: first, ...(notes.length ? { notes: notes.slice() } : {}), ms: { build: tBuild, tables: 0 } },
    solid: bodies.length ? { engine: bodies[0].b.engine, handle: bodies[0].b.h } : null, solids: bodies.map((e) => ({ id: e.id, engine: e.b.engine, handle: e.b.h })) };
  if (bodies.length && wantMesh) {
    const bb = unionBox(), size = Math.max(1e-6, V.len(V.sub(bb.max, bb.min))), chord = tol || Math.min(0.05, Math.max(0.004, 2.5e-4 * size));
    let tb;
    if (cached && cached.tables && cached.tables.tol === chord) tb = copyTables(cached.tables);
    else {
      try { tb = tablesAll(bodies, { tol: chord, pcName, engOf, order: orderOf(part) }); }
      catch (e0) { const e = refused({ id: lastBuilt(part, ctx) }, e0); if (e && e.code === 'krn.err.handle') throw e; if (e instanceof Fallback) throw e; throw new Fallback(lastBuilt(part, ctx), 'error', { error: e && e.message ? e.message : String(e) }); }
      // the finished part's tables stay with its checkpoint (a copy: the page takes the arrays it is sent)
      const c = keys && CP.list.find((x) => x.n === built);
      if (c) { for (const x of CP.list) x.tables = null; c.tables = { ...copyTables(tb), tol: chord }; }
    }
    Object.assign(out, tb);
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
function tablesAll(list, { tol, pcName, engOf, order }) {
  const parts = list.map((e) => ({ e, tb: tables(e.b, engOf(e.b), { tol, pcName, smlib: e.b.engine === 'smlib', order }) }));
  const bodiesOut = parts.map(({ e, tb }) => ({ id: e.id, solids: tb.stats.bodies, volume: tb.stats.volume, bbox: tb.stats.bbox }));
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
    method: worst, measured: { method: worst, by: st[0].measured.by }, tol };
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
  const tm = en.tessellate(body.h, { tol });
  if (!tm.closed || !tm.mesh.triFace) throw new Refuse('display_open');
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
  for (let ti = 0; ti < nt; ti++) for (let k = 0; k < 3; k++) {
    const a = indices[ti * 3 + k], b = indices[ti * 3 + (k + 1) % 3], key = a < b ? a * 4294967296 + b : b * 4294967296 + a, o = half.get(key);
    if (o === undefined) { half.set(key, ti); continue; }
    const fa = TF[o], fb = TF[ti];
    if (fa === fb || fa < 0 || fb < 0) continue;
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
    method: m.method, measured: { method: m.method, by: m.by || (smlib ? 'kernel' : 'nurbs') }, tol };
  // an smlib body that holds a spline edge or face is a B-rep but not certified to 1e-9: said, never hidden
  if (smlib) { const sp = Eg.filter((x) => x.type === 'curve').length + F.filter((x) => x.type === 'other').length; if (sp) { stats.spline = sp; if (m.method !== 'exact') stats.why = 'spline_geometry'; } }
  return { mesh, stats, faces, edges };
}

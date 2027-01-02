/* SPDX-License-Identifier: Apache-2.0 */
/**
 * brep.js — rebuilds a part as an exact boundary-representation solid with OpenCascade (OCCT,
 * LGPL-2.1, loaded as its own module: see assets/vendor/replicad-opencascadejs/current/SOURCE.txt).
 * DOM-free: the OCCT module object is passed in, so Node tests and the page's Web Worker run the
 * same code. Same feature history and the same plain-data result as kernel.js (manifold-3d), plus
 * what only a B-rep has: true curved faces, exact volumes, named faces and edges, fillets,
 * chamfers, shells and imported STEP solids.
 *
 *   regenerateBrep(part, oc, { upTo, keep }) → { exact: true, results, mesh, stats, frames, planes,
 *       axes, holeAxes, faces, edges, candidates, shape? (keep: the live TopoDS_Shape, caller deletes) }
 *
 * Topological naming (how references survive edits). Every face of the body carries a name made
 * from what generated it, never from its index:
 *   <feature>.<kind>[:<entity>]   start / end (extrude caps), side:<sketch curve id> (the face a
 *                                 profile curve sweeps), wall|floor|cbore|cfloor|top:<point id>
 *                                 (holes), blend:<k> / corner:<k> (fillet), bevel:<k> (chamfer),
 *                                 face:<i> (imported STEP, in file order)
 *   …@<feature>#<i>               the i-th copy made by a pattern (m = a mirror)
 *   …~<feature>                   the inner (offset) face a shell made from that face
 * Names are carried through every boolean, fillet and shell by OCCT's own history (Modified /
 * Generated / IsDeleted), so a face keeps its name when a dimension upstream changes its size or
 * position, and a face split in two keeps the name on both pieces. An edge is named by the two
 * faces it joins (a set of two names) plus the point where it was picked: when several edges join
 * the same two faces (a split face), the one nearest that point wins. A reference whose faces are
 * gone fails with a message naming them (it is never silently moved to another edge).
 */
import { installPlainThreadExact } from './plain-thread.js';   // 0.16 MW.1427
import { holeMade, threadDims, coneProblem, coneThinProblem } from './threads.js';   // 0.14 MW.552
import { rivetProblem, rivetCheck } from './rivet-nut.js';   // 0.15 MW.734
import { thinFeature } from './thin-region.js';   // 0.14 MW.168: Thin wall
import { picturedFeature } from './picture-params.js';   // 0.15 MW.690
import { activeSkips, second } from './pattern-skip.js';   // 0.13 MW.5: copies of a pattern left out
import * as V from './vec.js';
import { cornerMeets, flatPiece, intoFace } from './corner-meet.js';   // MW.1623
import { cornerWords } from './corner-meet-words.js';
import { worldAxisRefusal } from './refgeom.js';
import { lineScore, edgeScore } from './lineage.js';   // MW.946
import { asAp203 } from './step-ap203.js';
import { mirrorMaps } from './mirror-build.js';   // 0.14 MW.232
import { pointPlaces } from './pattern-points.js';   // 0.14 MW.540
import { copyPlan, holdNotes, copiesFailed, variableValues } from './pattern-values.js';   // 0.15 MW.783
import { patternPlaces, ringCopies, layerDirOf } from './pattern-extent.js';   // 0.14 MW.171
import { movedAt, linearFrames, circleFrames, sketchFrames } from './pattern-moved.js';   // 0.16 MW.1263: move single copies
import { patternPlan } from './pattern-bounds.js';   // 0.16 MW.1242
import { revolveSpin } from './revolve-end.js';   // 0.15 MW.652
import { startFrame, startMoves, holeStartBack } from './start-offset.js';   // 0.13 MW.6
import { byId, pointXY, arcAngles, extent, insideLoops, tessArc, tessCircle, loosePoints, splineCurve, curveBS, onlySingleLine } from './sketch.js';
import { placeFrame } from './sketch-place.js';   // 0.16 MW.1584: a whole sketch moved or turned
import * as SP from './sketch-spline.js';
import { allTextLoops } from './sketch-text.js';   // 0.13 MW.7
import { withDerived } from './sketch-block.js';   // 0.14 MW.334
import { solveSketch } from './solver.js';
import { builtCount, buildDeps, FEATURE_LABELS } from './part.js';
import { rebuild3d, meetWarning } from './sketch3d.js';   // 0.16 MW.1469
import { installDesign } from './brep-design.js';
import { followSpots } from './named-spots.js';   // 0.14 MW.270
import { holeThread, holeForm, holeMinor, threadCallout, faceAngle, filletRadiusForWidth } from './design-features.js';
import { edgeRun } from './edge-run.js';   // 0.15 MW.817
import { inReach, cutEdges } from './brep-edgecut.js';   // 0.15 MW.817
import { farApplies } from './hole-far.js';   // 0.14 MW.189
import { installSurface, sheetMeshes } from './surface.js';
import { installBodies } from './brep-bodies.js';
import { keepsRemoved, paintRemoved } from './bodies.js';   // 0.15 MW.680
import { installSheet } from './brep-sheet.js';
import { installRib } from './brep-rib.js';
import { installThread } from './brep-thread.js';
import { exactSurface } from './brep-surf.js';   // exact surfaces for the tet mesher (rec.surf)
import { t as tr } from './i18n.js';
import { conditionStates } from './build-when.js';   // 0.14 MW.227
import { applyRules, hasRules, RuleError } from './select-rules.js';   // 0.14 MW.309
import { sectionOf, rhoOf, weightOf } from './fillet-section.js';   // MW.1395
import { setbacks } from './fillet-exact.js';   // MW.1660
import { cornersByOutline } from './rim-corners.js';   // MW.1668
import { rimWords } from './rim-corners-words.js';
import { secondWords } from './fillet-second-words.js';

class FeatureError extends Error {}
const fail = (m, info) => { const e = new FeatureError(m); if (info) e.info = info; throw e; };
const HASH = 2147483647;
// "Needs X, which is …" per status of the feature it needs (keys; the text is looked up when the message is made)
const NEEDS_KEY = { error: 'model.brep.needs_failing', skipped: 'model.brep.needs_not_built', suppressed: 'model.brep.needs_suppressed', rolled: 'model.brep.needs_rolled_back' };

/** Plain-English text of anything OCCT throws (WebAssembly exceptions carry a C++ Standard_Failure). */
export function occtMessage(oc, e) {
  if (e instanceof FeatureError) return e.message;
  try {
    if (typeof WebAssembly !== 'undefined' && WebAssembly.Exception && e instanceof WebAssembly.Exception && oc.getExceptionMessage) {
      const [type, msg] = oc.getExceptionMessage(e);
      return (msg || type || tr('model.brep.occt_error')).trim();
    }
  } catch { /* fall through */ }
  return e && e.message ? e.message : String(e);
}

// ---------------------------------------------------------------- names

/** Feature ids a face name depends on (its maker, every pattern/mirror/shell in its suffixes). */
export function nameFeatures(name) {
  const out = new Set();
  const m = /^(f\d+)\./.exec(name || '');
  if (m) out.add(m[1]);
  for (const k of String(name || '').matchAll(/[@~](f\d+)/g)) out.add(k[1]);
  return [...out];
}
export const NAME_RE = /^f\d{1,16}\.[a-z]+(:[A-Za-z0-9_:-]{1,40})?([@~]f\d{1,16}(#(\d{1,4}|m))?){0,24}$/;

/** The face name a PlaneRef points at (old files: feature + face + entity). */
export function refName(ref) {
  if (!ref || ref.kind !== 'face') return null;
  if (ref.name) return ref.name;
  return ref.feature + '.' + ref.face + (ref.entity ? ':' + ref.entity : '');
}

/** A PlaneRef for a named planar face: the old {feature, face, entity} shape when it fits, else by name. */
export function refForName(name) {
  const m = /^(f\d+)\.(start|end|side)(?::([A-Za-z0-9_:-]+))?$/.exec(name);
  if (m && (m[2] !== 'side' || m[3])) return { kind: 'face', feature: m[1], face: m[2], ...(m[3] ? { entity: m[3] } : {}) };
  return { kind: 'face', feature: nameFeatures(name)[0], face: 'named', name };
}

/** The edge (index into a regen's `edges`) an EdgeRef means now: same two face names, nearest its point. -1 when gone. */
export function findEdge(edges, ref) {
  const key = [...ref.faces].sort().join('|');
  let best = -1, bd = Infinity, bs = 0;
  edges.forEach((e, i) => {
    if (e.key !== key && !e.alt?.includes(key)) return;   // alt: the names from before a Merge faces
    const s = edgeScore(ref, e), d = ref.at ? V.len(V.sub(e.at, ref.at)) : 0;   // MW.946: the piece of a split face first
    if (s && (s > bs || (s === bs && d < bd))) { bs = s; bd = d; best = i; }
  });
  return best;
}
/** Same for a FaceRef against a regen's `faces`. */
export function findFace(faces, ref) {
  let best = -1, bd = Infinity, bs = 0;
  faces.forEach((f, i) => {
    if (f.name !== ref.name && !f.was?.includes(ref.name)) return;   // was: a name a Merge faces took in
    const s = lineScore(ref.line, f.line), d = ref.at ? V.len(V.sub(f.at, ref.at)) : f.name === ref.name ? 0 : 1;   // MW.946
    if (s && (s > bs || (s === bs && d < bd))) { bs = s; bd = d; best = i; }
  });
  return best;
}
/** A reference to an edge of a regen, for a fillet or chamfer. */
export const edgeRef = (e) => ({ faces: [...e.faces], at: e.at.map((v) => +v.toFixed(6)), ...(e.lines ? { lines: [...e.lines] } : {}) });
export const faceRef = (f) => ({ name: f.name, at: f.at.map((v) => +v.toFixed(6)), ...(f.line ? { line: f.line } : {}) });

// ---------------------------------------------------------------- OCCT helpers

/** An arena: every OCCT object made during a rebuild is registered and deleted at the end. */
function makeArena() {
  const live = [];
  const T = (o) => { if (o && typeof o.delete === 'function') live.push(o); return o; };
  T.free = (keep = []) => {
    for (const o of live) {
      if (keep.includes(o)) continue;
      try { if (!o.isDeleted || !o.isDeleted()) o.delete(); } catch { /* already gone */ }
    }
    live.length = 0;
  };
  return T;
}

function helpers(oc, T) {
  const pnt = (p) => T(new oc.gp_Pnt(p[0], p[1], p[2]));
  const dir = (d) => T(new oc.gp_Dir(d[0], d[1], d[2]));
  const vec = (d) => T(new oc.gp_Vec(d[0], d[1], d[2]));
  const prog = () => T(new oc.Message_ProgressRange());
  const ENUM = oc.TopAbs_ShapeEnum;
  const hash = (s) => oc.ReplicadShapeHasher.HashCode(s, HASH);
  const explore = (shape, type) => {
    const out = [];
    const ex = T(new oc.TopExp_Explorer(shape, ENUM['TopAbs_' + type], ENUM.TopAbs_SHAPE));
    for (; ex.More(); ex.Next()) out.push(T(ex.Current()));
    return out;
  };
  /** Unique sub-shapes (an edge shared by two faces once). */
  const unique = (shape, type) => {
    const seen = new SMap(hash), out = [];
    for (const s of explore(shape, type)) if (seen.get(s) === undefined) { seen.set(s, out.length); out.push(s); }
    return out;
  };
  const list = (l) => {
    const out = [];
    if (!l) return out;
    T(l);
    const copy = T(new oc.NCollection_List_TopoDS_Shape(l));
    while (!copy.IsEmpty()) { const f = T(copy.First()); out.push(T(f.Oriented(f.Orientation()))); copy.RemoveFirst(); }
    return out;
  };
  const shapeList = (arr) => { const l = T(new oc.NCollection_List_TopoDS_Shape()); for (const s of arr) l.Append(s); return l; };
  const trsf = (m) => {
    // column-major 4×4 → gp_Trsf (rigid or a reflection)
    const t = T(new oc.gp_Trsf());
    t.SetValues(m[0], m[4], m[8], m[12], m[1], m[5], m[9], m[13], m[2], m[6], m[10], m[14]);
    return t;
  };
  const xyz = (p) => [p.X(), p.Y(), p.Z()];
  return { pnt, dir, vec, prog, hash, explore, unique, list, shapeList, trsf, xyz, ENUM };
}

/** A new handle to the same shape (TopoDS_Shape's copy constructor is not bound). */
export const copyShape = (s) => s.Oriented(s.Orientation());

/** A map keyed by OCCT shape identity (hash + IsSame). */
class SMap {
  constructor(hash) { this.hash = hash; this.m = new Map(); this.size = 0; }
  get(s) { const l = this.m.get(this.hash(s)); if (!l) return undefined; for (const e of l) if (e.s.IsSame(s)) return e.v; return undefined; }
  set(s, v) {
    const h = this.hash(s);
    let l = this.m.get(h);
    if (!l) { l = []; this.m.set(h, l); }
    for (const e of l) if (e.s.IsSame(s)) { e.v = v; return; }
    l.push({ s, v }); this.size++;
  }
  *entries() { for (const l of this.m.values()) for (const e of l) yield [e.s, e.v]; }
}

// ---------------------------------------------------------------- profiles with exact curves

/**
 * Closed loops of a sketch's non-construction lines, arcs and circles, keeping each curve:
 * → { loops: [{ segs: [{ id, type, a, b, mid?, c?, r? }], poly }] } or { error }.
 */
export function profileCurves(sk) {
  sk = withDerived(sk);   // 0.14 MW.334: sketch blocks
  const tol = 1e-6 * Math.max(1, extent(sk));
  const loops = [];
  const segs = [];
  for (const e of sk.entities) {
    if (e.construction) continue;
    if (e.type === 'circle') {
      if (!(e.r > tol)) return { error: tr('model.brep.circle_no_size') };
      const c = pointXY(sk, e.c);
      loops.push({ segs: [{ id: e.id, type: 'circle', c, r: e.r }], poly: tessCircle(c, e.r, 128) });
    } else if (e.type === 'line') {
      const a = pointXY(sk, e.p1), b = pointXY(sk, e.p2);
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) <= tol) return { error: tr('model.brep.line_no_length') };
      segs.push({ id: e.id, type: 'line', a, b, pts: [a, b] });
    } else if (e.type === 'arc') {
      const { c, r, a0, sweep } = arcAngles(sk, e);
      if (!(r > tol)) return { error: tr('model.brep.arc_no_size') };
      const pts = tessArc(sk, e, 128);
      segs.push({ id: e.id, type: 'arc', a: pts[0], b: pts[pts.length - 1], c, r, mid: [c[0] + r * Math.cos(a0 + sweep / 2), c[1] + r * Math.sin(a0 + sweep / 2)], pts });
    } else if (e.type === 'spline') {
      // exact B-spline (sketch-spline.js); the polyline only decides nesting
      let bs;
      try { bs = splineCurve(sk, e); } catch (err) { return { error: err.message }; }
      const pts = SP.tessellate(bs, 16);
      if (e.closed) { pts.pop(); loops.push({ segs: [{ id: e.id, type: 'spline', bs, closed: true }], poly: pts }); }
      else segs.push({ id: e.id, type: 'spline', a: pts[0], b: pts[pts.length - 1], bs, pts });
    } else if (e.type === 'ellipse' || e.type === 'conic') {   // ORS4.20: exact rational B-splines
      let bs;
      try { bs = curveBS(sk, e); } catch (err) { return { error: err.message }; }
      const pts = SP.tessellate(bs, 32), closed = !!bs.closed;
      if (closed) { pts.pop(); loops.push({ segs: [{ id: e.id, type: 'spline', bs, closed: true }], poly: pts }); }
      else segs.push({ id: e.id, type: 'spline', a: pts[0], b: pts[pts.length - 1], bs, pts });
    }
  }
  // 0.13 MW.7: the letters of a text are closed loops of straight pieces (the outline is flattened to a 0.12 % chord tolerance
  // when the text is made); each piece is a line edge named `<text id>.<loop>.<piece>`
  for (const tl of allTextLoops(sk)) {
    const L = tl.loop, n = L.length, ls = [];
    for (let i = 0; i < n; i++) { const a = L[i], b = L[(i + 1) % n]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) > tol) ls.push([a, b]); }
    if (ls.length < 3) return { error: tr('model.brep.loop_too_few') };
    loops.push({ segs: ls.map(([a, b], i) => ({ id: `${tl.id}.${tl.n}.${i}`, type: 'line', a, b })), poly: ls.map(([a]) => a) });
  }
  if (onlySingleLine(sk, loops.length, segs.map((x) => [x.a, x.b]), tol)) return { error: tr('model.sketch.text.no_area') };   // 0.16 MW.1777
  const nodes = [];
  const nodeOf = (p) => {
    for (let i = 0; i < nodes.length; i++) if (Math.hypot(nodes[i].p[0] - p[0], nodes[i].p[1] - p[1]) <= tol * 10) return i;
    nodes.push({ p, ends: [] });
    return nodes.length - 1;
  };
  for (const s of segs) {
    s.n0 = nodeOf(s.a); s.n1 = nodeOf(s.b);
    nodes[s.n0].ends.push(s); nodes[s.n1].ends.push(s);
  }
  const fx = (v) => String(+v.toFixed(3));
  for (const n of nodes) {
    if (n.ends.length === 1) return { error: tr('model.brep.profile_open', { x: fx(n.p[0]), y: fx(n.p[1]) }), at: n.p };
    if (n.ends.length > 2) return { error: tr('model.brep.profile_branches', { x: fx(n.p[0]), y: fx(n.p[1]) }), at: n.p };
  }
  const used = new Set();
  for (const s0 of segs) {
    if (used.has(s0)) continue;
    const out = [], poly = [];
    const start = s0.n0;
    let s = s0, from = start;
    for (let guard = 0; guard <= segs.length; guard++) {
      used.add(s);
      const fwd = s.n0 === from;
      const to = fwd ? s.n1 : s.n0;
      // both ends sit exactly on the shared node, so neighbouring edges meet at one vertex
      out.push({ id: s.id, type: s.type, a: nodes[from].p, b: nodes[to].p, mid: s.mid, c: s.c, r: s.r, bs: s.bs && (fwd ? s.bs : SP.reverse(s.bs)) });
      const pts = fwd ? s.pts : [...s.pts].reverse();
      for (let i = 0; i < pts.length - 1; i++) poly.push(pts[i]);
      if (to === start) break;
      const nx = nodes[to].ends.find((q) => q !== s);
      if (!nx || used.has(nx)) break;
      from = to; s = nx;
    }
    if (poly.length < 3) return { error: tr('model.brep.loop_too_few') };
    loops.push({ segs: out, poly });
  }
  return { loops };
}

/**
 * A sketch spline (sketch-spline.js curve) as an OCCT Geom_BSplineCurve in world space (W maps sketch → world);
 * `ends` = [a, b]: the open curve's end poles are put exactly on the shared profile vertices.
 */
export function splineGeom(oc, T, bs, W, ends = null) {
  const f = SP.occForm(bs);
  if (ends) { f.poles[0] = ends[0]; f.poles[f.poles.length - 1] = ends[1]; }
  const P = T(new oc.NCollection_Array1_gp_Pnt(1, f.poles.length));
  f.poles.forEach((q, i) => { const w = W(q); P.SetValue(i + 1, T(new oc.gp_Pnt(w[0], w[1], w[2]))); });
  const K = T(new oc.NCollection_Array1_double(1, f.knots.length));
  f.knots.forEach((k, i) => K.SetValue(i + 1, k));
  const M = T(new oc.NCollection_Array1_int(1, f.mults.length));
  f.mults.forEach((k, i) => M.SetValue(i + 1, k));
  if (f.w) {   // ORS4.20: rational (ellipse, conic, weighted spline)
    const Wt = T(new oc.NCollection_Array1_double(1, f.w.length));
    f.w.forEach((v, i) => Wt.SetValue(i + 1, v));
    return T(new oc.Geom_BSplineCurve(P, Wt, K, M, f.deg, f.periodic, true));
  }
  return T(new oc.Geom_BSplineCurve(P, K, M, f.deg, f.periodic));
}

function signedArea(poly) {
  let s = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) s += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1];
  return s / 2;
}

/**
 * Planar faces from a sketch region (even-odd: a loop inside another is a hole, a loop inside a
 * hole is an island) at frame `fr`, lifted by `lift` along its normal. Returns the faces and the
 * map sketch curve id → its TopoDS_Edge (for naming what the edge sweeps).
 */
function profileFaces(oc, T, H, loops, fr, lift = 0, regions = null) {
  const W = (p) => V.add(V.toWorld(fr, p[0], p[1]), V.mul(fr.n, lift));
  const edgeOf = new Map();
  // one vertex per profile node, shared by the two curves that meet there, so MakeWire keeps our edges as they are
  const verts = new Map();
  const vtx = (p) => {
    const k = p[0] + ',' + p[1];
    let v = verts.get(k);
    if (!v) { v = T(T(new oc.BRepBuilderAPI_MakeVertex(H.pnt(W(p)))).Vertex()); verts.set(k, v); }
    return v;
  };
  const wireOf = (loop) => {
    const mw = T(new oc.BRepBuilderAPI_MakeWire());
    for (const s of loop.segs) {
      let e;
      if (s.type === 'line') e = T(new oc.BRepBuilderAPI_MakeEdge(vtx(s.a), vtx(s.b))).Edge();
      else if (s.type === 'circle') {
        const ax = T(new oc.gp_Ax2(H.pnt(W(s.c)), H.dir(fr.n), H.dir(fr.x)));
        e = T(new oc.BRepBuilderAPI_MakeEdge(T(new oc.gp_Circ(ax, s.r)))).Edge();
      } else if (s.type === 'spline') {
        const curve = splineGeom(oc, T, s.bs, W, s.closed ? null : [s.a, s.b]);
        e = T(s.closed ? new oc.BRepBuilderAPI_MakeEdge(curve) : new oc.BRepBuilderAPI_MakeEdge(curve, vtx(s.a), vtx(s.b))).Edge();
      } else {
        const arc = T(T(new oc.GC_MakeArcOfCircle(H.pnt(W(s.a)), H.pnt(W(s.mid)), H.pnt(W(s.b)))).Value());
        e = T(new oc.BRepBuilderAPI_MakeEdge(arc, vtx(s.a), vtx(s.b))).Edge();
      }
      T(e);
      edgeOf.set(s.id, e);
      mw.Add(e);
    }
    if (!mw.IsDone()) fail(tr('model.brep.loop_not_closed'));
    return T(mw.Wire());
  };
  const n = loops.length;
  const depth = loops.map((L, i) => loops.reduce((k, M, j) => k + (j !== i && insideLoops([M.poly], innerPoint(L.poly)) ? 1 : 0), 0));
  const pln = T(new oc.gp_Pln(T(new oc.gp_Ax3(H.pnt(V.add(fr.o, V.mul(fr.n, lift))), H.dir(fr.n), H.dir(fr.x)))));
  const faces = [];
  for (let i = 0; i < n; i++) {
    // regions (picked contours, brep-design.js regionsAt): each { outer, holes } overrides the even-odd rule
    const reg = regions ? regions.find((g) => g.outer === i) : null;
    if (regions ? !reg : depth[i] % 2) continue;
    let w = wireOf(loops[i]);
    if (signedArea(loops[i].poly) < 0) w = T(oc.TopoDS.Wire(T(w.Reversed())));
    const mf = T(new oc.BRepBuilderAPI_MakeFace(pln, w, true));
    // its holes: loops one level deeper whose nearest container is this loop
    for (let j = 0; j < n; j++) {
      if (reg ? !reg.holes.includes(j) : depth[j] !== depth[i] + 1 || !insideLoops([loops[i].poly], innerPoint(loops[j].poly))) continue;
      let h = wireOf(loops[j]);
      if (signedArea(loops[j].poly) > 0) h = T(oc.TopoDS.Wire(T(h.Reversed())));
      mf.Add(h);
    }
    if (!mf.IsDone()) fail(tr('model.brep.profile_no_face'));
    faces.push(T(mf.Face()));
  }
  if (!faces.length) fail(tr('model.brep.profile_no_area'));
  return { faces, edgeOf };
}

/** A point just inside a loop polygon's first edge (for nesting tests that do not hit shared lines). */
function innerPoint(poly) {
  // the centroid of a triangle fan sample is fragile for concave loops; use a point a hair to the inner side of the longest edge
  let best = 0, bi = 0;
  for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > best) { best = l; bi = i; } }
  const a = poly[bi], b = poly[(bi + 1) % poly.length];
  const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const nx = -(b[1] - a[1]) / best, ny = (b[0] - a[0]) / best;
  const s = Math.sign(signedArea(poly)) || 1;   // left of the edge is inside for a CCW loop
  const eps = 1e-6 * Math.max(1, best);
  return [m[0] + nx * eps * s, m[1] + ny * eps * s];
}

// ---------------------------------------------------------------- the kernel

function resolvePlane(ref, ctx) {
  if (ref.kind === 'round') fail(tr('round.err.kernel'));   // MW.1526: wrapped sketches are the standard kernel's
  if (ref.kind === 'base') return V.BASE_PLANES[ref.name];
  if (ref.kind === 'fixed') return V.fixedFrame(ref);
  if (ref.kind === 'ref') {
    const g = ctx.refGeom.get(ref.feature), pf = ctx.part.features.find((f) => f.id === ref.feature);
    if (!g || g.kind !== 'plane') fail(pf ? tr('model.brep.plane_not_built', { name: pf.name }) : tr('model.brep.plane_gone'));
    return g.frame;
  }
  const owner = ctx.part.features.find((f) => f.id === ref.feature);
  for (const fid of nameFeatures(refName(ref))) {
    const r = ctx.results.get(fid);
    const g = ctx.part.features.find((f) => f.id === fid);
    if (!r || r.status !== 'ok') fail(g ? tr('model.brep.face_gone_not_built', { name: g.name }) : tr('model.brep.face_gone_deleted'));
  }
  const name = refName(ref);
  const hit = ctx.body ? ctx.faceTable().find((f) => f.name === name && f.type === 'plane') : null;
  if (!hit) fail(owner ? tr('model.brep.face_gone_from', { name: owner.name }) : tr('model.brep.face_gone_from_part'));
  return V.frameFor(hit.n, hit.o);
}

function resolveDir(ref, ctx) {
  if (ref.kind === 'world') return { o: [0, 0, 0], d: { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[ref.axis] };
  if (ref.kind === 'fixed') return { o: ref.o, d: V.norm(ref.d) };
  if (ref.kind === 'axis') {
    const a = ctx.axes.get(ref.feature);
    if (!a) fail(tr('model.brep.revolve_axis_not_built'));
    return a;
  }
  if (ref.kind === 'ref') {
    const g = ctx.refGeom.get(ref.feature), rf = ctx.part.features.find((f) => f.id === ref.feature);
    if (g && g.kind === 'axis') return { o: g.o, d: g.d };
    if (g && g.kind === 'plane') return { o: g.frame.o, d: g.frame.n };
    fail(rf ? tr('model.brep.ref_not_built', { name: rf.name }) : tr('model.brep.ref_axis_gone'));
  }
  const frame = ctx.frames.get(ref.sketch);
  const sf = ctx.part.features.find((f) => f.id === ref.sketch);
  if (!frame || !sf) fail(tr('model.brep.sketch_line_not_built'));
  const l = byId(sf.sketch, ref.entity);
  if (!l || l.type !== 'line') fail(tr('model.brep.line_gone_from', { name: sf.name }));
  const a = V.toWorld(frame, ...pointXY(sf.sketch, l.p1)), b = V.toWorld(frame, ...pointXY(sf.sketch, l.p2));
  if (V.len(V.sub(b, a)) < 1e-12) fail(tr('model.brep.line_uses_no_length'));
  return { o: a, d: V.norm(V.sub(b, a)) };
}

function sketchOf(ctx, id) {
  const f = ctx.part.features.find((g) => g.id === id);
  const frame = ctx.frames.get(id);
  if (!f || f.type !== 'sketch' || !frame) fail(tr('model.brep.sketch_not_built'));
  return { f, sk: f.sketch, frame };
}

function bodyRange(ctx, frame) {
  if (!ctx.body) return null;
  const bb = ctx.bbox(ctx.body);
  let lo = Infinity, hi = -Infinity;
  for (const x of [bb.min[0], bb.max[0]]) for (const y of [bb.min[1], bb.max[1]]) for (const z of [bb.min[2], bb.max[2]]) {
    const d = V.dot(V.sub([x, y, z], frame.o), frame.n);
    lo = Math.min(lo, d); hi = Math.max(hi, d);
  }
  return [lo, hi];
}

/** A tool made by sweeping profile faces: names its caps and every face a sketch curve swept. */
function nameSweep(ctx, mk, fid, edgeOf, caps) {
  const { H } = ctx;
  const names = new SMap(H.hash);
  for (const [id, e] of edgeOf) for (const g of H.list(mk.Generated(e))) if (g.ShapeType() === H.ENUM.TopAbs_FACE) names.set(g, `${fid}.side:${id}`);   // i18n-ignore: a face name (identifier)
  if (caps) {
    for (const [k, s] of [['start', mk.FirstShape()], ['end', mk.LastShape()]]) {
      ctx.T(s);
      if (s.IsNull()) continue;
      for (const f of H.explore(s, 'FACE')) names.set(f, `${fid}.${k}`);
    }
  }
  return names;
}

/** 0.14 MW.159: a nut pocket as a six-sided prism from the face into the material; its flats and floor named as kernel.js names them. */
function nutTool(ctx, f, p, P0, frame, din) {
  const { oc, T, H } = ctx;
  const R = f.nutAF / Math.sqrt(3);
  const corner = (k) => { const a = (f.turn + 60 * k) * Math.PI / 180; return V.add(V.add(P0, V.mul(frame.x, R * Math.cos(a))), V.mul(frame.y, R * Math.sin(a))); };
  const vs = Array.from({ length: 6 }, (_, k) => T(T(new oc.BRepBuilderAPI_MakeVertex(H.pnt(corner(k)))).Vertex()));
  const mw = T(new oc.BRepBuilderAPI_MakeWire()), edges = [];
  for (let k = 0; k < 6; k++) { const e = T(T(new oc.BRepBuilderAPI_MakeEdge(vs[k], vs[(k + 1) % 6])).Edge()); mw.Add(e); edges.push(e); }
  const pln = T(new oc.gp_Pln(T(new oc.gp_Ax3(H.pnt(P0), H.dir(frame.n), H.dir(frame.x)))));
  const face = T(T(new oc.BRepBuilderAPI_MakeFace(pln, T(mw.Wire()), true)).Face());
  const mk = T(new oc.BRepPrimAPI_MakePrism(face, H.vec(V.mul(din, f.nutDepth)), false, true));
  if (!mk.IsDone()) fail(tr('model.brep.hole_failed'));
  const names = new SMap(H.hash);
  edges.forEach((e, k) => { for (const g of H.list(mk.Generated(e))) if (g.ShapeType() === H.ENUM.TopAbs_FACE) names.set(g, `${f.id}.nut:${p.id}_${k}`); });   // i18n-ignore: face names (identifiers)
  names.set(T(mk.LastShape()), `${f.id}.cfloor:${p.id}`);   // i18n-ignore: face names (identifiers)
  return { shape: T(mk.Shape()), op: 'cut', names };
}

const FEATURES = {
  addonfeature() { fail(tr('addonfeat.mesh_only')); },   // 0.12 ORS4.18: an add-on's feature is built by the mesh kernel
  // 0.16 MW.1469: a sketch in space (sketch3d.js). Makes no solid.
  sketch3d(f, ctx) {
    const s = rebuild3d(f.sketch3d, { plane: (r) => resolvePlane(r, ctx), point: (r) => LIB.pointOf(r, ctx), edge: (r) => LIB.edgeAt(r, ctx), axis: (id) => resolveDir({ kind: 'axis', feature: id }, ctx) });
    const res = { solve: s.solve, sketch3d: s.sketch };
    ctx.solveInfo = res.solve;
    if (s.solve.conflicts.length) fail(tr('model.brep.over_defined_conflicts', { n: s.solve.conflicts.length }));
    if (s.solve.redundant.length) res.warning = tr('model.brep.over_defined_redundant', { n: s.solve.redundant.length });
    if (s.lost) res.warning = tr('s3d.lost', { n: s.lost });
    if (s.ended) res.warning = [tr('s3d.axis_lost', { n: s.ended }), s.lost ? res.warning : ''].filter(Boolean).join(' ');   // MW.1812
    const said = meetWarning(s.meets, tr);   // ORS4.25: intersection curves are not made again here; they stay as the other engines last made them
    if (said) res.warning = [res.warning, said].filter(Boolean).join(' ');
    return res;
  },

  sketch(f, ctx) {
    const frame = placeFrame(resolvePlane(f.plane, ctx), f.place);   // MW.1584
    ctx.frames.set(f.id, frame);
    followSpots(f.sketch, frame, ctx.refGeom);   // 0.14 MW.270: points that follow a named spot
    const s = solveSketch(f.sketch);
    const res = { solve: { status: s.status, dof: s.dof, conflicts: s.conflicts, redundant: s.redundant } };
    ctx.solveInfo = res.solve;
    if (s.conflicts.length) fail(tr('model.brep.over_defined_conflicts', { n: s.conflicts.length }));
    if (s.redundant.length) res.warning = tr('model.brep.over_defined_redundant', { n: s.redundant.length });
    return res;
  },

  extrude(f, ctx) {
    const { oc, T, H } = ctx;
    let { sk, frame: sketchFrame } = sketchOf(ctx, f.sketch);
    if (f.picture) ({ f, sk } = picturedFeature(ctx.part, f, sk, fail));   // 0.15 MW.690
    ({ f, sk } = thinFeature(f, sk, fail));   // MW.168: Thin wall
    // MW.6: the start plane; brep-design.js extrudeExt gets the moved frame, so every end condition is measured from it
    const frame = startFrame(f, sketchFrame, { fail, resolvePlane, ctx, run: (f.op === 'cut' ? -1 : 1) * (f.reverse ? -1 : 1) });
    const pr = profileCurves(sk);
    if (pr.error) fail(pr.error);
    if (!pr.loops.length) fail(tr('model.brep.no_profile_extrude'));
    if (f.op === 'cut' && (withDerived(sk).texts || []).some((r) => r.stencil?.height)) fail(tr('model.brep.stencil_height'));   // 0.13 MW.37: the bar height is the mesh kernel's step; the part falls back whole
    if (f.dir) fail(tr('model.extrude_dir.oracle'));   // 0.14 MW.549: built by the mesh kernel, never dropped to a square extrude here
    if (LIB.extrudeExtended(f)) return LIB.extrudeExt(f, ctx, pr, frame);
    const sign = (f.op === 'cut' ? -1 : 1) * (f.reverse ? -1 : 1);   // add, intersect and new bodies grow the same way
    let h = f.depth, z0;
    if (f.end === 'blind') z0 = sign > 0 ? 0 : -h;
    else if (f.end === 'mid') z0 = -h / 2;
    else {
      if (f.op !== 'cut') fail(tr('model.brep.through_all_cuts'));
      const rg = bodyRange(ctx, frame);
      if (!rg) fail(tr('model.brep.nothing_to_cut'));
      const margin = 1 + 0.01 * (rg[1] - rg[0]);
      if (sign > 0) { if (rg[1] <= 1e-9) fail(tr('model.brep.nothing_to_cut_side')); z0 = 0; h = rg[1] + margin; }
      else { if (rg[0] >= -1e-9) fail(tr('model.brep.nothing_to_cut_side')); h = -rg[0] + margin; z0 = -h; }
    }
    if (!(h > 0)) fail(tr('model.brep.depth_positive'));
    const { faces, edgeOf } = profileFaces(oc, T, H, pr.loops, frame, z0);
    const tools = [];
    for (const face of faces) {
      const mk = T(new oc.BRepPrimAPI_MakePrism(face, H.vec(V.mul(frame.n, h)), false, true));
      if (!mk.IsDone()) fail(tr('model.brep.extrude_failed'));
      const shape = T(mk.Shape());
      tools.push({ shape, op: f.op, names: nameSweep(ctx, mk, f.id, edgeOf, true) });
    }
    return { tools };
  },

  revolve(f, ctx) {
    const { oc, T, H } = ctx;
    let { sk, frame: sketchFrame } = sketchOf(ctx, f.sketch);
    const frame = startFrame(f, sketchFrame, { fail, resolvePlane, ctx });   // MW.6
    let axis, a2, b2;
    if (f.axis && typeof f.axis === 'object') {
      // an axis from outside the sketch (an axis feature, an edge): it must lie in the sketch's plane
      const ax = resolveDir(f.axis, ctx);
      const world = worldAxisRefusal(f.axis, ax, frame);   // MW.1246: Axis = World X / Y / Z
      if (world) fail(world);
      const sc = Math.max(1, V.len(V.sub(ax.o, frame.o)));
      if (Math.abs(V.dot(ax.d, frame.n)) > 1e-9 || Math.abs(V.dot(V.sub(ax.o, frame.o), frame.n)) > 1e-7 * sc) fail(startMoves(f) ? tr('model.start.axis_plane') : tr('model.brep.axis_in_plane'));
      a2 = V.toPlane(frame, ax.o); b2 = V.toPlane(frame, V.add(ax.o, ax.d));
      axis = { id: null, construction: true };
    } else {
      axis = f.axis ? byId(sk, f.axis) : sk.entities.find((e) => e.type === 'line' && e.construction);
      if (!axis || axis.type !== 'line') fail(f.axis ? tr('model.brep.axis_line_gone') : tr('model.brep.draw_centerline'));
      a2 = pointXY(sk, axis.p1); b2 = pointXY(sk, axis.p2);
    }
    const ul = Math.hypot(b2[0] - a2[0], b2[1] - a2[1]);
    if (ul < 1e-12) fail(tr('model.brep.axis_no_length'));
    const u = [(b2[0] - a2[0]) / ul, (b2[1] - a2[1]) / ul];
    const skNoAxis = axis.construction ? sk : { ...sk, entities: sk.entities.map((e) => (e.id === axis.id ? { ...e, construction: true } : e)) };
    if (f.thin) sk = thinFeature(f, skNoAxis, fail).sk;   // MW.168
    let pr = profileCurves(f.thin ? sk : skNoAxis);
    if (pr.error && !axis.construction && !f.thin) pr = profileCurves(sk);
    if (pr.error) fail(pr.error);
    if (!pr.loops.length) fail(tr('model.brep.no_profile_revolve'));
    const all = pr.loops.flatMap((l) => l.poly);
    const scale = Math.max(1, ...all.map((p) => Math.hypot(p[0] - a2[0], p[1] - a2[1])));
    let pos = 0, neg = 0;
    for (const p of all) {
      const s = -u[1] * (p[0] - a2[0]) + u[0] * (p[1] - a2[1]);
      if (s > 1e-7 * scale) pos++; else if (s < -1e-7 * scale) neg++;
    }
    if (pos && neg) fail(tr('model.brep.profile_crosses_axis'));
    const A = V.toWorld(frame, ...a2);
    const U3 = V.add(V.mul(frame.x, u[0]), V.mul(frame.y, u[1]));
    // same sweep sense as kernel.js: about U3 starting from the profile side (right-handed)
    const side = neg ? -1 : 1;
    const N3 = V.add(V.mul(frame.x, -u[1] * side), V.mul(frame.y, u[0] * side));
    const W3 = V.cross(U3, N3);
    // kernel.js sweeps from N3 towards W3 (manifold's revolve about +Z from +X towards +Y), i.e. about +U3
    const { faces, edgeOf } = profileFaces(oc, T, H, pr.loops, frame, 0);
    ctx.axes.set(f.id, { o: A, d: U3 });
    void W3;
    const rzl = pr.loops.map((l) => l.poly.map((q) => { const d = [q[0] - a2[0], q[1] - a2[1]]; return [Math.max(0, side * (-u[1] * d[0] + u[0] * d[1])), d[0] * u[0] + d[1] * u[1]]; }));
    const spin = revolveSpin(f, { A, U: U3, N: N3, loops: rzl }, { fail, plane: (r) => resolvePlane(r, ctx), point: (r) => LIB.pointOf(r, ctx) });
    const ax1 = T(new oc.gp_Ax1(H.pnt(A), H.dir(spin.back ? V.mul(U3, -1) : U3)));
    const full = Math.abs(spin.angle - 360) < 1e-9;
    const tools = [];
    for (const face of faces) {
      // Copy = true: with false, Generated() misses some faces of a full revolution in this OCCT build
      const mk = full ? T(new oc.BRepPrimAPI_MakeRevol(face, ax1, true)) : T(new oc.BRepPrimAPI_MakeRevol(face, ax1, spin.angle * Math.PI / 180, true));
      if (!mk.IsDone()) fail(tr('model.brep.revolve_failed'));
      tools.push({ shape: T(mk.Shape()), op: f.op, names: nameSweep(ctx, mk, f.id, edgeOf, !full) });
    }
    return { tools, ...(spin.found ? { spinAngle: spin.angle } : {}) };
  },

  hole(f0, ctx) {
    const f = holeMade(f0);   // 0.14 MW.552: a hole that follows the Print clearance is made larger
    const { oc, T, H } = ctx;
    const { sk, frame: sketchFrame } = sketchOf(ctx, f.sketch);
    const frame = startFrame(f, sketchFrame, { fail, resolvePlane, ctx, run: f.reverse ? 1 : -1 });   // MW.1754
    const pts = loosePoints(sk).filter((p) => !p.construction);
    if (!pts.length) fail(tr('model.brep.hole_points'));
    if (!(f.d > 0)) fail(tr('model.brep.hole_d_positive'));
    const thread = f.kind === 'tapped' ? holeThread(f.size) : null;
    if (f.kind === 'tapped' && !thread) fail(tr('model.brep.thread_size'));
    const sign = f.reverse ? 1 : -1;
    let depth = f.depth;
    if (f.through) {
      const rg = bodyRange(ctx, frame);
      if (!rg) fail(tr('model.brep.nothing_to_drill'));
      const margin = 1 + 0.01 * (rg[1] - rg[0]);
      depth = sign < 0 ? -rg[0] + margin : rg[1] + margin;
      if (depth <= margin) fail(tr('model.brep.nothing_to_drill_side'));
    }
    if (!(depth > 0)) fail(tr('model.brep.hole_depth_positive'));
    if (f.kind === 'cbore') {
      if (!(f.cboreD > f.d)) fail(tr('model.brep.cbore_wider'));
      if (!(f.cboreDepth > 0) || (!f.through && f.cboreDepth >= depth)) fail(tr('model.brep.cbore_shallower'));
    }
    const csH = f.kind === 'csink' ? (f.csinkD - f.d) / 2 / Math.tan(f.csinkAngle * Math.PI / 360) : 0;
    if (f.kind === 'csink') {
      if (!(f.csinkD > f.d)) fail(tr('model.brep.csink_wider'));
      if (!f.through && csH >= depth) fail(tr('model.brep.csink_deeper'));
    }
    if (thread && f.threadDepth && !f.through && f.threadDepth > depth) fail(tr('model.brep.thread_deeper'));
    if (f.kind === 'nut') {   // 0.14 MW.159
      if (!(f.nutAF > f.d)) fail(tr('model.kernel.nut_wider'));
      if (!(f.nutDepth > 0) || (!f.through && f.nutDepth >= depth)) fail(tr('model.kernel.nut_shallower'));
    }
    if (f.kind === 'rivetnut') { const bad = rivetProblem(f); if (bad) fail(tr(...bad)); }   // 0.15 MW.734
    if (f.corners || (f.kind === 'nut' && (f.nutSlot || f.nutSink))) fail(tr('model.extrude_dir.oracle'));   // 0.15 MW.741: built by the mesh kernel, never dropped here
    const din = V.mul(frame.n, sign);   // into the material
    // 0.14 MW.340: a taper narrows (+) or widens (−) a simple hole with depth (the diameter is the one at the face)
    const tpTan = (f.kind === 'simple' || f.kind === 'tapped') && f.taper ? Math.tan(f.taper * Math.PI / 180) : 0;
    const hd = thread ? thread[2] : f.d, rDeep = hd / 2 - depth * tpTan;
    if (tpTan && !(rDeep > 1e-3)) fail(tr('model.brep.taper_closes', { depth: +depth.toFixed(2), d: +hd.toFixed(3), angle: f.taper }));
    if (thread && tpTan) {   // 0.17 MW.1173: a tapered tapped hole: the same limits as a thread on a cone
      const form = holeForm(f.size), g = threadDims(form, f.size, false);
      const bad = coneProblem(form, -tpTan, false) || (g && coneThinProblem(g, -tpTan, hd / 2, Math.min(depth, f.threadDepth || depth)));
      if (bad) fail(tr(...bad));
    }
    const tools = [];
    const axes = [], threads = [];
    // MW.1754: a start under the surface is cut back to it
    const back = startMoves(f) && ctx.body ? holeStartBack(meshBody(ctx).mesh, frame, pts.map((p) => V.toWorld(frame, p.x, p.y)), V.mul(din, -1), f.kind === 'csink' ? f.csinkD / 2 : f.kind === 'cbore' ? f.cboreD / 2 : hd / 2) : 0;
    for (const p of pts) {
      const P0 = V.toWorld(frame, p.x, p.y);
      // the hole's half-section in (radius, depth) and the face each edge sweeps
      const r = (thread ? thread[2] : f.d) / 2;
      const prof = f.kind === 'csink'
        ? [[[0, 0], [f.csinkD / 2, 0], 'top'], [[f.csinkD / 2, 0], [r, csH], 'csink'], [[r, csH], [r, depth], 'wall'], [[r, depth], [0, depth], 'floor'], [[0, depth], [0, 0], null]]
        : f.kind === 'cbore'
        ? [[[0, 0], [f.cboreD / 2, 0], 'top'], [[f.cboreD / 2, 0], [f.cboreD / 2, f.cboreDepth], 'cbore'], [[f.cboreD / 2, f.cboreDepth], [r, f.cboreDepth], 'cfloor'], [[r, f.cboreDepth], [r, depth], 'wall'], [[r, depth], [0, depth], 'floor'], [[0, depth], [0, 0], null]]
        : tpTan ? [[[0, 0], [r, 0], 'top'], [[r, 0], [rDeep, depth], 'wall'], [[rDeep, depth], [0, depth], 'floor'], [[0, depth], [0, 0], null]]
        : [[[0, 0], [r, 0], 'top'], [[r, 0], [r, depth], 'wall'], [[r, depth], [0, depth], 'floor'], [[0, depth], [0, 0], null]];
      if (back) {
        const [[, rim]] = prof, next = prof[1];
        if (next[0][0] === next[1][0]) { prof[0] = [[0, -back], [rim[0], -back], prof[0][2]]; next[0] = [rim[0], -back]; }
        else prof.splice(0, 1, [[0, -back], [rim[0], -back], prof[0][2]], [[rim[0], -back], rim, 'entry']);   // i18n-ignore: face names (identifiers)
        prof[prof.length - 1][1] = [0, -back];
      }
      const Wp = ([rr, z]) => V.add(V.add(P0, V.mul(frame.x, rr)), V.mul(din, z));
      const mw = T(new oc.BRepBuilderAPI_MakeWire());
      const kinds = [];
      const vs = new Map();
      const vx = (q) => { const k = q.join(','); if (!vs.has(k)) vs.set(k, T(T(new oc.BRepBuilderAPI_MakeVertex(H.pnt(Wp(q)))).Vertex())); return vs.get(k); };
      for (const [a, b, kind] of prof) {
        const e = T(T(new oc.BRepBuilderAPI_MakeEdge(vx(a), vx(b))).Edge());
        mw.Add(e);
        if (kind) kinds.push([e, kind]);
      }
      const pln = T(new oc.gp_Pln(T(new oc.gp_Ax3(H.pnt(P0), H.dir(V.cross(frame.x, din)), H.dir(frame.x)))));
      const face = T(T(new oc.BRepBuilderAPI_MakeFace(pln, T(mw.Wire()), true)).Face());
      const mk = T(new oc.BRepPrimAPI_MakeRevol(face, T(new oc.gp_Ax1(H.pnt(P0), H.dir(din))), true));
      if (!mk.IsDone()) fail(tr('model.brep.hole_failed'));
      const names = new SMap(H.hash);
      for (const [e, kind] of kinds) for (const g of H.list(mk.Generated(e))) if (g.ShapeType() === H.ENUM.TopAbs_FACE) names.set(g, `${f.id}.${kind}:${p.id}`);
      tools.push({ shape: T(mk.Shape()), op: 'cut', names });
      if (f.kind === 'nut') tools.push(nutTool(ctx, f, p, P0, frame, din));   // 0.14 MW.159
      axes.push({ o: P0, d: V.mul(frame.n, -sign) });
      // the thread is cosmetic: drawn as the major diameter over the tap drill, and noted (ISO 261 / ISO 2306)
      if (thread) threads.push({ o: P0, d: din, r: thread[0] / 2, ...(tpTan ? { taper: -tpTan } : {}), depth: f.threadDepth || (f.through ? depth - 1 : depth), r0: Math.min(thread[2], holeMinor(f.size)) / 2, r1: thread[0] / 2 });
    }
    if (threads.length) ctx.threads.set(f.id, { callout: threadCallout(f), list: threads });
    ctx.holeAxes.set(f.id, axes);
    if (f.kind === 'rivetnut') {   // 0.15 MW.734: the wall and the edge distance, on the body's facets before the hole is cut
      const rivet = rivetCheck(f, ctx.body ? meshBody(ctx).mesh : null, pts.map((p) => V.toWorld(frame, p.x, p.y)), din, depth, tr);
      return { tools, count: pts.length, rivet, ...(rivet.warnings.length ? { warning: rivet.warnings.join(' ') } : {}) };
    }
    // a modelled thread (0.5 WL.29) is the mesh kernel's: here it stays cosmetic, and says so
    if (f.printShape && f.printShape !== 'round') return { tools, count: pts.length, warning: tr('holeshape.warn.exact') };   // 0.15 MW.649
    if (farApplies(f)) return { tools, count: pts.length, warning: tr('model.brep.far_not_built') };   // 0.14 MW.189
    return { tools, count: pts.length, ...(thread && f.modelled ? { warning: tr('thread.warn.exact') } : {}) };
  },

  lpattern(f, ctx) {
    if (Array.isArray(f.faces)) fail(tr('pattern.faces.err.mesh_only'));   // 0.16 MW.1329
    const { d } = resolveDir(f.dir, ctx);
    const seeds = f.bodies?.length ? null : seedTools(f, ctx);
    const pl = patternPlaces(f, { dir: V.mul(d, f.reverse ? -1 : 1), dir2: second(f) ? resolveDir(f.dir2, ctx).d : null, layerDir: layerDirOf(f) ? resolveDir(layerDirOf(f), ctx).d : null,   // 0.13 ORS4.28: a second direction
      plane: (r) => resolvePlane(r, ctx), point: (r) => LIB.pointOf(r, ctx), boxes: () => (seeds ? seeds.map((t) => ctx.bbox(t.shape)) : LIB.bodyBoxes(ctx, f.bodies)),
      points: () => (seeds ? seeds.map((t) => t.shape) : f.bodies.map((id) => LIB.bodyShape(ctx, id))).map((sh) => shapePoints(ctx, sh)) });   // MW.1575
    if (pl.error) fail(pl.error);
    const cp = patternPlan(f, { part: ctx.part, frames: ctx.frames, total: pl.total, at: movedAt(f, (i) => V.translation(pl.offsets[i]), linearFrames(pl, second(f) ? resolveDir(f.dir2, ctx).d : null)), boxes: () => (seeds ? seeds.map((t) => ctx.bbox(t.shape)) : LIB.bodyBoxes(ctx, f.bodies)) });   // MW.1242
    if (cp.error) fail(cp.error);
    const pattern = { spacing: pl.spacing, spacing2: pl.spacing2, between: pl.between, dir: pl.dir, dir2: pl.dir2, layer: pl.layer, ...cp.info }, warn = cp.warning ? { warning: cp.warning } : {};
    if (f.bodies?.length) return { ...LIB.bodyCopies(ctx, cp.f, pl.total, cp.at), pattern, ...warn };   // brep-bodies.js
    const tools = [], skip = activeSkips(cp.f);
    for (let i = 1; i < pl.total; i++) if (!skip.has(i)) tools.push(...seeds.map((t) => moveTool(ctx, t, cp.at(i), `@${f.id}#${i}`)));
    return { tools, pattern, ...warn };
  },

  pointpattern(f, ctx) {   // 0.14 MW.540: copies at the points of a sketch
    if (!f.sketch) fail(tr('pointpattern.err.no_sketch'));
    const seeds = seedTools(f, ctx), { sk, frame } = sketchOf(ctx, f.sketch), tools = [];
    const pl = pointPlaces(f, sk, (x, y) => V.toWorld(frame, x, y));
    if (pl.error) fail(tr('pointpattern.err.few'));
    const bad = [], notes = [], vars = f.values ? variableValues(ctx.part) : null;
    let unused = false;
    const place = movedAt(f, (k) => V.translation(pl.offsets[k]), sketchFrames(frame));   // MW.1263
    for (let i = 1; i < pl.total; i++) {
      if (pl.skip.has(i)) continue;
      let own = seeds;
      if (f.values?.[i]) {   // 0.15 MW.783: the seed is built again with this copy's sizes
        const plan = copyPlan(ctx.part, f, i, vars);
        unused ||= plan.unused.length > 0;
        if (plan.errors.length) { bad.push([i, plan.errors.join('; ')]); continue; }
        if (plan.clones.size) {
          try {
            own = f.seeds.flatMap((id) => {
              const c = plan.clones.get(id);
              if (!c) return ctx.tools.get(id);
              const undo = holdNotes(ctx, id);
              try { const out = FEATURES[c.type](c, ctx) || {}; if (out.warning) notes.push(tr('patternvals.warn.copy', { n: i, warning: out.warning })); return out.tools || []; } finally { undo(); }
            });
          } catch (e) { bad.push([i, e?.message || String(e)]); continue; }
        }
      }
      tools.push(...own.map((t) => moveTool(ctx, t, place(i), `@${f.id}#${i}`)));
    }
    if (bad.length) fail(copiesFailed(bad));
    if (unused) notes.push(tr('patternvals.warn.unused'));
    return { tools, ...(notes.length ? { warning: notes.join(' ') } : {}) };
  },

  cpattern(f, ctx) {
    if (Array.isArray(f.faces)) fail(tr('pattern.faces.err.mesh_only'));   // 0.16 MW.1329
    const { o, d } = resolveDir(f.axis, ctx);
    const seeds = f.bodies?.length ? null : seedTools(f, ctx);
    const ring = ringCopies(f, o, d, () => (seeds ? seeds.map((t) => ctx.bbox(t.shape)) : LIB.bodyBoxes(ctx, f.bodies)));   // MW.1020: layers along the axis; MW.1107: rings
    if (ring.error) fail(ring.error);
    const cp = patternPlan(f, { part: ctx.part, frames: ctx.frames, total: ring.total, at: movedAt(f, ring.at, circleFrames(o, d, ring.at, () => (seeds ? seeds.map((t) => ctx.bbox(t.shape)) : LIB.bodyBoxes(ctx, f.bodies)), f.reverse)), ring: ring.rings, boxes: () => (seeds ? seeds.map((t) => ctx.bbox(t.shape)) : LIB.bodyBoxes(ctx, f.bodies)) });   // MW.1242
    if (cp.error) fail(cp.error);
    const step = ring.step, pattern = { axis: { o, d }, step, ...cp.info }, warn = cp.warning ? { warning: cp.warning } : {};
    if (f.bodies?.length) return { ...LIB.bodyCopies(ctx, cp.f, ring.total, cp.at), pattern, ...warn };   // brep-bodies.js
    const tools = [], skip = activeSkips(cp.f);
    for (let i = 1; i < ring.total; i++) if (!skip.has(i)) tools.push(...seeds.map((t) => moveTool(ctx, t, cp.at(i), `@${f.id}#${i}`)));
    return { tools, pattern, ...warn };   // 0.14 MW.540
  },

  mirror(f, ctx) {
    if (Array.isArray(f.faces)) fail(tr('pattern.faces.err.mesh_only'));   // 0.16 MW.1582
    const frame = resolvePlane(f.plane, ctx);
    const M4 = V.reflection(frame.o, frame.n);
    if (f.seeds === 'body') {
      if (!ctx.body) fail(tr('model.brep.no_body_mirror'));
      return { tools: [moveTool(ctx, { shape: ctx.body, op: 'add', names: ctx.names }, M4, `@${f.id}#m`)] };
    }
    return { tools: seedTools(f, ctx).map((t) => moveTool(ctx, t, M4, `@${f.id}#m`)) };
  },

  fillet(f, ctx) { return edgeFeature(f, ctx, 'fillet'); },
  chamfer(f, ctx) { if (f.mode === 'corner') fail(tr('model.extrude_dir.oracle')); return edgeFeature(f, ctx, 'chamfer'); },   // MW.769: built by the mesh kernel, never dropped here

  shell(f, ctx) {
    const { oc, T, H } = ctx;
    if (!ctx.body) fail(tr('model.brep.no_body_shell'));
    if (!(f.t > 0)) fail(tr('model.brep.wall_positive'));
    if (f.walls?.length) fail(tr('model.brep.shell_walls_kernel'));   // 0.15 MW.894
    f = ruled(f, ctx);   // 0.14 MW.309
    if (!f.faces.length) fail(tr('model.brep.shell_pick_faces'));
    const table = ctx.faceTable();
    const remove = f.faces.map((ref) => {
      const cands = table.filter((x) => x.name === ref.name);
      if (!cands.length) fail(tr('model.brep.shell_face_gone', { face: describeName(ctx.part, ref.name) }));
      return nearest(cands, ref.at, (x) => x.at).face;
    });
    const mk = T(new oc.BRepOffsetAPI_MakeThickSolid());
    try { mk.MakeThickSolidByJoin(ctx.body, H.shapeList(remove), f.outward ? f.t : -f.t, 1e-3, oc.BRepOffset_Mode.BRepOffset_Skin, false, false, oc.GeomAbs_JoinType.GeomAbs_Arc, false, H.prog()); } catch (e) { fail(tr('model.brep.shell_failed_why', { why: occtMessage(oc, e) }), { code: 'shell_no_fit' }); }
    if (!mk.IsDone()) fail(tr('model.brep.shell_thickness'), { code: 'shell_no_fit' });
    const result = T(mk.Shape());
    if (result.IsNull()) fail(tr('model.brep.shell_failed'));
    // the faces it keeps are still there; each one's offset copy (the new inner wall) is Generated from it
    const names = new SMap(H.hash);
    const inResult = new SMap(H.hash);
    for (const rf of H.unique(result, 'FACE')) inResult.set(rf, true);
    for (const [face, name] of ctx.names.entries()) {
      if (inResult.get(face)) names.set(face, name);
      for (const g of H.list(mk.Generated(face))) if (inResult.get(g) && names.get(g) === undefined) names.set(g, `${name}~${f.id}`);
    }
    for (const [face, name] of ctx.names.entries()) for (const m of H.list(mk.Modified(face))) if (inResult.get(m) && names.get(m) === undefined) names.set(m, name);
    return { replace: { shape: result, names } };
  },

  generated() { fail(tr('kernel.mesh.import_exact')); },   // a Generated feature (CE.3) keeps a mesh body: built by the mesh kernel only

  member() { fail(tr('weld.err.exact')); },   // structural members (D7.50) are built by the mesh kernel only

  import(f, ctx) {
    const { T, H } = ctx;
    if (f.mesh) fail(tr('kernel.mesh.import_exact'));   // a body from a mesh (D7.49) is built by the mesh kernel only
    const base = ctx.importShape(f);
    // place: the file's Z up becomes PartCraft's Y up unless the file is already Y up
    const shape = f.up === 'y' ? base : T(new ctx.oc.BRepBuilderAPI_Transform(base, H.trsf(Z_TO_Y), true)).Shape();
    if (shape !== base) T(shape);   // a Y-up file uses the cached shape itself: freeing it here broke every later rebuild
    const names = new SMap(H.hash);
    H.unique(shape, 'FACE').forEach((face, i) => names.set(face, `${f.id}.face:${i}`));   // i18n-ignore: a face name (identifier)
    return { tools: [{ shape, op: 'add', names }] };
  },
};

// the Design features of brep-design.js (reference geometry, sweep, loft, draft, the extended extrude)
const LIB = { fail, SMap, profileCurves, profileFaces, nameSweep, sketchOf, resolvePlane, resolveDir, occtMessage, describeName, nearest, bodyRange, refName, splineGeom };   // splineGeom: brep-bodies.js (MW.16)
installDesign(FEATURES, LIB);
installPlainThreadExact(FEATURES, LIB);   // 0.16 MW.1427
// the freeform features of surface.js (form, patch, surface loft, stitch, thicken, offset/extend/trim surface)
installSurface(FEATURES, { ...LIB, splineGeom });
// the body tools of brep-bodies.js (body ids, Combine, Move/Copy, Scale, path pattern, body copies in patterns)
installBodies(FEATURES, LIB);
// sheet metal (brep-sheet.js, 0.4 P15/P16): base flange, edge flange
installSheet(FEATURES, LIB);
// the rib (brep-rib.js, 0.4 P20)
installRib(FEATURES, LIB);
// threads on round faces (brep-thread.js, 0.5 WL.29): cosmetic on this kernel
installThread(FEATURES, LIB);
FEATURES.kerfbend = () => LIB.fail(tr('kerfbend.err.mesh_only'));   // 0.14 MW.184: the Kerf bend is the mesh kernel's (kerfbend-mesh.js)
FEATURES.qrcode = () => LIB.fail(tr('qrcode.err.mesh_only'));   // 0.15 MW.648: the QR code is the mesh kernel's (qrcode-mesh.js)
FEATURES.braille = () => LIB.fail(tr('braille.err.mesh_only'));   // 0.16 MW.1234: the domes are the mesh kernel's (braille-mesh.js)
FEATURES.reblend = () => LIB.fail(tr('reblend.err.mesh_only'));   // 0.16 MW.1353: the mesh kernel's (reblend-mesh.js)
FEATURES.edgeprofile = () => LIB.fail(tr('edgeprofile.err.mesh_only'));   // 0.15 MW.335: the Edge profile is the mesh kernel's (edgeprofile-mesh.js)
FEATURES.helix = FEATURES.coil = FEATURES.outlines = (f) => LIB.fail(tr('kernel.feature.not_built', { label: FEATURE_LABELS[f.type] }));   // 0.13 MW.2: the Helix and the Coil are the mesh kernel's (helix-mesh.js); 0.15 MW.387: Solid from outlines is the mesh kernel's too (outlines-mesh.js), it said "FEATURES[f.type] is not a function" here

/** Z-up (STEP, STL, 3MF) → PartCraft's Y-up: (x, y, z) → (x, z, −y); column-major. */
export const Z_TO_Y = [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1];
/** Y-up → Z-up: (x, y, z) → (x, −z, y). */
export const Y_TO_Z = [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1];

function describeName(part, name) {
  const fid = nameFeatures(name)[0];
  const g = part.features.find((x) => x.id === fid);
  return g ? tr('model.brep.face_of', { name: g.name }) : tr('model.brep.face_of_deleted');
}

function nearest(list, at, pointOf) {
  if (!at || list.length === 1) return list[0];
  let best = list[0], bd = Infinity;
  for (const x of list) { const d = V.len(V.sub(pointOf(x), at)); if (d < bd) { bd = d; best = x; } }
  return best;
}

/** 0.14 MW.309: a feature with a rule gets its faces / edges now, from the body's tables (a copy; the part is not touched). */
function ruled(f, ctx) {
  if (!hasRules(f)) return f;
  try { return applyRules(f, { faces: ctx.faceTable(), edges: ctx.edgeTable() }); } catch (e) { if (e instanceof RuleError) fail(e.message); throw e; }
}
/**
 * MW.1660: a Fillet with a shaped section and/or a second distance: the corner between the two faces and the section's rational
 * curve, pushed along a straight edge or turned about a rim's axis, cut off (brep-edgecut.js). Outside edges only; picked edges
 * that meet, inside edges and anything else are refused in words.
 */
function sectionFillet(f, ctx) {
  const { oc, T, H } = ctx;
  const two = f.d2 !== undefined, section = sectionOf(f);
  if (!ctx.body) fail(tr('model.brep.no_body_round'));
  if (two && !(f.d2 > 0)) fail(tr('model.brep.d2_positive'));
  if (two && f.by === 'width') fail(secondWords('kernel.mesh.fillet_two_width'));
  if (two && typeof f.r2 === 'number') fail(secondWords('kernel.mesh.fillet_two_variable'));
  if (two && f.keep === true) fail(secondWords('kernel.mesh.fillet_two_keep'));
  if (two && section === 'circular') fail(secondWords('kernel.mesh.fillet_two_circular'));
  if (f.by === 'width' || f.keep === true || typeof f.r2 === 'number') fail(tr(section === 'tangent' ? 'model.brep.fillet_tangent_exact' : 'model.brep.fillet_section_exact'));
  if (!(f.r > 0)) fail(tr('model.brep.radius_positive'));
  f = ruled(f, ctx);
  if (!f.edges.length) fail(tr('model.brep.pick_edges'));
  const table = ctx.edgeTable(), items = [], used = [];
  f.edges.forEach((ref, k) => {
    const want = [...ref.faces].sort().join('|'), cands = table.filter((e) => e.key === want);
    if (!cands.length) fail(tr('model.brep.round_edge_gone', { a: describeName(ctx.part, ref.faces[0]), b: describeName(ctx.part, ref.faces[1]) }));
    const rec = nearest(cands, ref.at, (e) => e.at), at = table.indexOf(rec);
    if (items.some((x) => x.rec === rec)) return;
    if (f.run && edgeRun({ faces: ctx.faceTable(), edges: table }, at).length > 1) fail(secondWords('model.brep.fillet_shape_corner'));
    if (rec.type === 'line' && [rec.a, rec.b].some((p) => used.some((q) => V.len(V.sub(p, q)) < 1e-6))) fail(secondWords('model.brep.fillet_shape_corner'));
    used.push(rec.a, rec.b);
    items.push({ rec, e: rec.edge, k });
  });
  const env = { oc, T, H, body: ctx.body, names: ctx.names, faces: ctx.faceTable(), newNames: () => new SMap(H.hash) };
  const out = cutEdges(env, items, {
    fillet: false, section, rho: section === 'tangent' ? weightOf(f) : rhoOf(f), sizeOf: () => f.r,
    d2Of: (it, ua, ub, na, nb) => {
      if (!two) return setbacks(f.r, ua, ub, na, nb);
      // the first size goes on the face named first, or on the other one with Swap sides
      return f.swap ? [f.d2, f.r] : [f.r, f.d2];
    },
    name: (k) => `${f.id}.blend:${k}`,
  });
  if (!out) fail(secondWords('model.brep.fillet_shape_faces'));
  return { replace: out, count: items.length };
}

function edgeFeature(f, ctx, kind) {
  const { oc, T, H } = ctx;
  if (kind === 'fillet' && f.d2 === undefined && f.keep === true) fail(tr('model.brep.keep_kernel'));   // 0.15 MW.895: the mesh kernel's alone
  if (kind === 'fillet' && (sectionOf(f) !== 'circular' || f.d2 !== undefined)) return sectionFillet(f, ctx);   // MW.1660
  if (!ctx.body) fail(kind === 'fillet' ? tr('model.brep.no_body_round') : tr('model.brep.no_body_chamfer'));
  const byWidth = kind === 'fillet' && f.by === 'width';
  const size = kind === 'fillet' ? (byWidth ? f.w : f.r) : f.d;
  if (!(size > 0)) fail(byWidth ? tr('model.fillet.width_positive') : size < 0 ? tr(kind === 'fillet' ? 'model.brep.radius_negative' : 'model.brep.distance_negative') : kind === 'fillet' ? tr('model.brep.radius_positive') : tr('model.brep.distance_positive'));
  f = ruled(f, ctx);   // 0.14 MW.309
  if (!f.edges.length) fail(tr('model.brep.pick_edges'));
  const radii = [];   // 0.14 MW.136: by width, each straight edge between two flat faces gets its own radius
  const seedR = new Map();   // MW.817: the pieces an edge runs on into get the picked piece's radius
  const widthRadius = (e, i, keep = true) => {
    const faces = ctx.faceTable().filter((x) => H.explore(x.face, 'EDGE').some((g) => g.IsSame(e)));
    const line = ctx.edgeTable().find((x) => x.edge.IsSame(e))?.type === 'line';
    if (!line || faces.length !== 2 || faces.some((x) => x.type !== 'plane')) fail(tr('model.fillet.width_straight'));
    let r;
    try { r = filletRadiusForWidth(f.w, faceAngle(faces[0].n, faces[1].n), i + 1); } catch (err) { fail(err.message); }
    if (keep) { radii.push({ k: i, r }); seedR.set(i, r); }
    return r;
  };
  const table = ctx.edgeTable();
  const picked = f.edges.map((ref) => {
    const want = [...ref.faces].sort().join('|');
    const cands = table.filter((e) => e.key === want);
    if (!cands.length) fail(tr(kind === 'fillet' ? 'model.brep.round_edge_gone' : 'model.brep.chamfer_edge_gone', { a: describeName(ctx.part, ref.faces[0]), b: describeName(ctx.part, ref.faces[1]) }));
    return nearest(cands, ref.at, (e) => e.at).edge;
  });
  // MW.817: with `run`, each picked edge carries on into its other pieces (a notch's two sides, a tangent outline)
  const items = [];
  const solids = H.explore(ctx.body, 'SOLID').map((s) => H.explore(s, 'EDGE'));
  /** A run stays on the picked edge's own body (two bodies can touch end to end). */
  const sameBody = (e) => { const own = solids.length > 1 && solids.find((l) => l.some((g) => g.IsSame(e))); return own ? (i) => own.some((g) => g.IsSame(table[i].edge)) : undefined; };
  picked.forEach((e, k) => {
    const at = table.findIndex((x) => x.edge.IsSame(e));
    (f.run && !(kind === 'fillet' && typeof f.r2 === 'number') ? edgeRun({ faces: ctx.faceTable(), edges: table }, at, sameBody(e)) : [{ i: at, swapped: false }]).forEach((p, n) => items.push({ rec: table[p.i], e: table[p.i].edge, k, seed: !n, swapped: p.swapped }));
  });
  if (kind === 'fillet') {   // MW.1668: this builder's cuts stop short at an inside corner: it says so rather than leave the corner sharp
    const faces = new Map(ctx.faceTable().map((x) => [x.name, { row: { type: x.type, n: x.n } }]));
    const of = table.map((x) => ({ ...x, of: x.faces.map((n) => faces.get(n)) }));
    if (cornersByOutline(of, picked.map((e) => of[table.findIndex((x) => x.edge.IsSame(e))])).inside) fail(rimWords('model.rimcorner.developer'));
  }
  const sideName = (it) => it.rec.faces[!!f.flip !== it.swapped ? 1 : 0];   // the face a chamfer's first distance goes on
  const tag = kind === 'fillet' ? 'blend' : 'bevel';
  // MW.817: a hole or notch in the strip the blend needs breaks OCCT's own; the corner is then cut away directly (brep-edgecut.js)
  const cutEnv = { oc, T, H, body: ctx.body, names: ctx.names, faces: ctx.faceTable(), newNames: () => new SMap(H.hash) };
  const radiusOf = (it) => (it.seed ? widthRadius(it.e, it.k) : seedR.get(it.k));
  const reachOf = (it) => {
    if (kind === 'chamfer') return Math.max(size, f.mode === 'two' ? f.d2 : f.mode === 'angle' ? size * Math.tan(f.angle * Math.PI / 180) : size);
    const two = ctx.faceTable().filter((x) => x.type === 'plane' && H.explore(x.face, 'EDGE').some((g) => g.IsSame(it.e)));
    const r = byWidth ? widthRadius(items.find((x) => x.seed && x.k === it.k).e, it.k, false) : size;
    return two.length === 2 ? r / Math.tan(faceAngle(two[0].n, two[1].n) / 2) : r;
  };
  let sides = null;   // MW.1623: the faces, directions and distances the direct cut used
  const direct = () => {
    const done = new SMap(H.hash), list = items.filter((it) => !done.get(it.e) && (done.set(it.e, true), true));
    const out = cutEdges(cutEnv, list, {
      fillet: kind === 'fillet',
      sizeOf: (it) => (byWidth ? radiusOf(it) : size),
      d2Of: (it, ua, ub) => {
        const first = it.rec.faces.indexOf(sideName(it)), [u, v] = first ? [ub, ua] : [ua, ub];
        let other = size;
        if (f.mode === 'two') other = f.d2;
        else if (f.mode === 'angle') { const al = f.angle * Math.PI / 180, th = Math.acos(Math.max(-1, Math.min(1, V.dot(u, v)))); other = size * Math.sin(al) / Math.sin(Math.PI - al - th); }
        const pair = first ? [other, size] : [size, other];
        sides?.set(it, [{ face: it.rec.faces[0], u: ua, w: pair[0] }, { face: it.rec.faces[1], u: ub, w: pair[1] }]);
        return pair;
      },
      name: (k) => `${f.id}.${tag}:${k}`,
    });
    // two cuts meeting at a corner are mitred there, not blended as OCCT would: only then is it said
    const corner = list.some((a, i) => list.some((b, j) => j > i && a.k !== b.k && [a.rec.a, a.rec.b].some((p) => [b.rec.a, b.rec.b].some((q) => V.len(V.sub(p, q)) < 1e-6)) && Math.abs(V.dot(V.norm(V.sub(a.rec.b, a.rec.a)), V.norm(V.sub(b.rec.b, b.rec.a)))) < 1 - 1e-7));
    return out && { replace: out, count: list.length, ...(byWidth ? { radii } : {}), ...(corner ? { warning: tr('model.brep.round_cut_mitre', { what: FEATURE_LABELS[kind] }) } : {}) };
  };
  // MW.1623: a chosen corner shape: the edges are cut directly (they are mitred), and Flat takes each point off after
  if (kind === 'chamfer' && f.cornerCut) {
    const used = new Set(items.map((it) => table.findIndex((x) => x.edge.IsSame(it.e))));
    if (cornerMeets({ edges: table }, new Map([...used].map((i) => [i, {}]))).length) {
      sides = new Map();
      const out = direct();
      const done = out && (f.cornerCut === 'flat' ? flatCorners(f, ctx, table, sides, out.replace) : out.replace);
      if (!done) fail(tr('model.extrude_dir.oracle'));   // not made on this kernel: never dropped here
      return { replace: done, count: out.count, cornerMeets: cornerMeets({ edges: table }, new Map([...used].map((i) => [i, {}]))).length };
    }
  }
  const plain = !(kind === 'fillet' && typeof f.r2 === 'number');
  if (plain && inReach(cutEnv, items, reachOf, true)) { const out = direct(); if (out) return out; radii.length = 0; }
  const otherwise = (message) => { radii.length = 0; const out = plain && inReach(cutEnv, items, reachOf, false) ? direct() : null; return out || fail(message, { code: kind === 'fillet' ? 'round_no_fit' : 'chamfer_no_fit' }); };   // MW.1712
  const mk = kind === 'fillet' ? T(new oc.BRepFilletAPI_MakeFillet(ctx.body, oc.ChFi3d_FilletShape.ChFi3d_Rational)) : T(new oc.BRepFilletAPI_MakeChamfer(ctx.body));
  const seen = new SMap(H.hash);
  const faceOn = (it, e) => {
    // the face (of the two the edge joins) a chamfer distance is measured on: faces[0] (sorted), or faces[1] when flipped
    const name = sideName(it);
    const hit = ctx.faceTable().filter((x) => x.name === name).find((x) => H.explore(x.face, 'EDGE').some((g) => g.IsSame(e)));
    if (!hit) fail(tr('model.brep.chamfer_face_gone', { face: describeName(ctx.part, name) }));
    return T(oc.TopoDS.Face(hit.face));
  };
  if (kind === 'chamfer' && f.mode === 'two' && !(f.d2 > 0)) fail(tr('model.brep.d2_positive'));
  if (kind === 'chamfer' && f.mode === 'angle' && !(f.angle > 0 && f.angle < 90)) fail(tr('model.brep.chamfer_angle'));
  if (kind === 'fillet' && typeof f.r2 === 'number' && !(f.r2 > 0)) fail(tr('model.brep.r2_positive'));
  items.forEach((it) => {
    const { e, k } = it;
    if (seen.get(e)) return;
    seen.set(e, true);
    const E = T(oc.TopoDS.Edge(e));
    if (kind === 'chamfer' && f.mode === 'two') mk.Add(size, f.d2, E, faceOn(it, e));
    else if (kind === 'chamfer' && f.mode === 'angle') mk.AddDA(size, f.angle * Math.PI / 180, E, faceOn(it, e));
    else if (kind === 'fillet' && typeof f.r2 === 'number') { if (f.flip) mk.Add(f.r2, size, E); else mk.Add(size, f.r2, E); }
    else if (byWidth) mk.Add(radiusOf(it), E);
    else mk.Add(size, E);
  });
  try { mk.Build(H.prog()); } catch (e) { return otherwise(tr(kind === 'fillet' ? 'model.brep.fillet_failed_why' : 'model.brep.chamfer_failed_why', { why: occtMessage(oc, e) })); }
  if (!mk.IsDone()) return otherwise(kind === 'fillet' ? tr('model.brep.round_no_fit', { size: fmt(size) }) : tr('model.brep.chamfer_no_fit', { size: fmt(size) }));
  const result = T(mk.Shape());
  const names = new SMap(H.hash);
  for (const [face, name] of ctx.names.entries()) {
    if (mk.IsDeleted(face)) continue;
    const mods = H.list(mk.Modified(face));
    if (mods.length) for (const m of mods) names.set(m, name); else names.set(face, name);
  }
  items.forEach(({ e, k }) => { for (const g of H.list(mk.Generated(e))) if (g.ShapeType() === H.ENUM.TopAbs_FACE) names.set(g, `${f.id}.${tag}:${k}`); });
  let c = 0;
  for (const e of picked) for (const v of H.explore(e, 'VERTEX')) for (const g of H.list(mk.Generated(v))) if (g.ShapeType() === H.ENUM.TopAbs_FACE && names.get(g) === undefined) names.set(g, `${f.id}.corner:${c++}`);   // i18n-ignore: a face name (identifier)
  // MW.1623: with no choice made, say what was made where three or more chamfered edges meet (the panel shows it)
  const meets = kind === 'chamfer' ? cornerMeets({ edges: table }, new Map(items.map((it) => [table.findIndex((x) => x.edge.IsSame(it.e)), {}]))).length : 0;
  const made = meets ? { cornerMeets: meets, cornerMade: [...names.entries()].some(([, n]) => String(n).startsWith(`${f.id}.corner:`)) ? 'flat' : 'miter' } : {};
  return { replace: { shape: result, names }, count: seen.size, ...made, ...(byWidth ? { radii } : {}) };
}

const fmt = (v) => String(+Number(v).toFixed(4));

/** MW.1623: each point where three or more chamfered edges met is taken off by a pyramid under one flat face. null = not made. */
function flatCorners(f, ctx, table, sides, cutShape) {
  const { oc, T, H } = ctx;
  const worked = new Map(), faces = ctx.faceTable();
  for (const [it, two] of sides) worked.set(table.findIndex((x) => x.edge.IsSame(it.e)), { sides: two });
  const isOutside = (x) => {
    if (worked.has(x.ei)) return true;   // the direct cut takes outside edges only
    const e = table[x.ei], [a, b] = e.faces.map((n) => faces.find((y) => y.name === n && y.type === 'plane'));
    return a && b && intoFace(table, a.name, e.a, e.b, a.n, b.n) ? true : null;
  };
  const tools = [], toolNames = [];
  const line = (p, q) => T(T(new oc.BRepBuilderAPI_MakeEdge(T(T(new oc.BRepBuilderAPI_MakeVertex(H.pnt(p))).Vertex()), T(T(new oc.BRepBuilderAPI_MakeVertex(H.pnt(q))).Vertex()))).Edge());
  for (const [n, meet] of cornerMeets({ edges: table }, worked).entries()) {
    const piece = flatPiece(null, meet, worked, isOutside);
    if (piece.error === 'room') fail(cornerWords('model.cornercut.room', { at: meet.p.map((x) => String(+x.toFixed(3))).join(', ') }));
    if (piece.error) return null;
    const wire = T(new oc.BRepBuilderAPI_MakeWire());
    piece.ring.forEach((p, i) => wire.Add(line(p, piece.ring[(i + 1) % piece.ring.length])));
    const loft = T(new oc.BRepOffsetAPI_ThruSections(true, true, 1e-6));
    loft.AddWire(T(wire.Wire()));
    loft.AddVertex(T(T(new oc.BRepBuilderAPI_MakeVertex(H.pnt(piece.apex))).Vertex()));
    loft.Build(H.prog());
    if (!loft.IsDone()) return null;
    const tool = T(loft.Shape());
    for (const face of H.explore(tool, 'FACE')) toolNames.push([face, `${f.id}.corner:${n}`]);   // i18n-ignore: a face name (identifier)
    tools.push(tool);
  }
  const cut = T(new oc.BRepAlgoAPI_Cut());
  cut.SetArguments(H.shapeList([cutShape.shape]));
  cut.SetTools(H.shapeList(tools));
  cut.SetRunParallel(false);
  cut.Build(H.prog());
  if (!cut.IsDone() || cut.HasErrors()) { cut.Clear(); return null; }
  const result = T(cut.Shape()), names = new SMap(H.hash);
  for (const src of [[...cutShape.names.entries()], toolNames]) {
    for (const [face, name] of src) {
      if (cut.IsDeleted(face)) continue;
      const mods = H.list(cut.Modified(face));
      if (mods.length) for (const m of mods) names.set(m, name); else names.set(face, name);
    }
  }
  cut.Clear();
  return { shape: result, names };
}

function seedTools(f, ctx) {
  if (!f.seeds.length) fail(tr('model.brep.choose_seeds'));
  const out = [];
  for (const id of f.seeds) {
    const t = ctx.tools.get(id);
    const g = ctx.part.features.find((x) => x.id === id);
    if (g && ['fillet', 'chamfer', 'shell', 'draft'].includes(g.type)) fail(tr('model.brep.seed_not_copyable', { name: g.name }));
    if (!t) fail(g ? tr('model.brep.seed_no_solid', { name: g.name }) : tr('model.brep.seed_gone_no_solid'));
    out.push(...t);
  }
  if (!out.length) fail(tr('model.brep.seeds_no_solid'));
  return out;
}

function moveTool(ctx, t, M4, suffix) {
  const { oc, T, H } = ctx;
  const tr = T(new oc.BRepBuilderAPI_Transform(t.shape, H.trsf(M4), false, false));
  const shape = T(tr.Shape());
  const names = new SMap(H.hash);
  for (const [face, name] of t.names.entries()) {
    const m = T(tr.ModifiedShape(face));
    if (!m.IsNull()) names.set(m, name + suffix);
  }
  return { shape, op: t.op, names };
}

/** 0.14 MW.232: the whole body mirrored in the part's own YZ plane (mirror-build.js does the same for the mesh kernel). */
function mirrorBody(ctx) {
  const { oc, T, H } = ctx;
  const tr = T(new oc.BRepBuilderAPI_Transform(ctx.body, H.trsf([-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), false, false));
  const names = new SMap(H.hash);
  for (const [face, name] of ctx.names.entries()) { const m = T(tr.ModifiedShape(face)); if (!m.IsNull()) names.set(m, name); }
  const solids = ctx.bodyState?.solidBody;
  if (solids) {
    const next = new SMap(H.hash);
    for (const so of H.explore(ctx.body, 'SOLID')) { const id = solids.get(so), m = T(tr.ModifiedShape(so)); if (id !== undefined && !m.IsNull()) next.set(m, id); }
    ctx.bodyState.solidBody = next;
  }
  ctx.body = T(tr.Shape());
  ctx.names = names;
  ctx.dirty();
  mirrorMaps(ctx);
}

/** Apply tools to the body in order (runs of the same operation in one boolean); names follow OCCT's history. */
function applyTools(ctx, tools) {
  const { oc, T, H } = ctx;
  let i = 0;
  while (i < tools.length) {
    const op = tools[i].op;
    let j = i;
    while (j < tools.length && tools[j].op === op) j++;
    const run = tools.slice(i, j);
    i = j;
    if (!ctx.body) {
      if (op === 'cut') fail(tr('model.brep.nothing_to_cut'));
      if (op === 'intersect') fail(tr('model.brep.no_body_intersect'));
      if (run.length === 1) { ctx.body = run[0].shape; ctx.names = run[0].names; continue; }
      ctx.body = run[0].shape; ctx.names = run[0].names;
      run.shift();
    }
    if (op === 'new') {
      // a separate body: kept beside the others in one compound (later booleans act on every body)
      const b = T(new oc.TopoDS_Builder());
      const comp = T(new oc.TopoDS_Compound());
      b.MakeCompound(comp);
      for (const s of [ctx.body, ...run.map((t) => t.shape)]) for (const so of H.explore(s, 'SOLID')) b.Add(comp, so);
      const names = new SMap(H.hash);
      for (const src of [ctx.names, ...run.map((t) => t.names)]) for (const [face, name] of src.entries()) names.set(face, name);
      ctx.body = comp; ctx.names = names; ctx.dirty();
      continue;
    }
    const mk = T(op === 'add' ? new oc.BRepAlgoAPI_Fuse() : op === 'cut' ? new oc.BRepAlgoAPI_Cut() : new oc.BRepAlgoAPI_Common());
    mk.SetArguments(H.shapeList([ctx.body]));
    mk.SetTools(H.shapeList(run.map((t) => t.shape)));
    mk.SetRunParallel(false);
    try { mk.Build(H.prog()); } catch (e) { fail(tr('model.brep.boolean_failed_why', { why: occtMessage(oc, e) })); }
    if (!mk.IsDone() || mk.HasErrors()) fail(tr('model.brep.boolean_failed'));
    const result = T(mk.Shape());
    const names = new SMap(H.hash);
    for (const src of [ctx.names, ...run.map((t) => t.names)]) {
      for (const [face, name] of src.entries()) {
        if (mk.IsDeleted(face)) continue;
        const mods = H.list(mk.Modified(face));
        if (mods.length) for (const m of mods) names.set(m, name); else names.set(face, name);
      }
    }
    ctx.body = result; ctx.names = names;
    ctx.dirty();
    mk.Clear();   // frees the boolean's data structure; deleting the op alone leaks it in this build
  }
}

/** Faces of the body as plain data: name, kind of surface, plane (outward normal) or axis, a point on it. */
function faceTableOf(ctx) {
  const { oc, T, H } = ctx;
  const out = [];
  for (const face of H.unique(ctx.body, 'FACE')) {
    const name = ctx.names.get(face) || null;
    const F = T(oc.TopoDS.Face(face));
    const ad = T(new oc.BRepAdaptor_Surface(F, true));
    const type = ad.GetType();
    const rev = face.Orientation() === oc.TopAbs_Orientation.TopAbs_REVERSED;
    const rec = { face, name, type: 'other' };
    const gp = T(new oc.GProp_GProps());
    oc.BRepGProp.SurfaceProperties(face, gp, false, false);
    rec.area = gp.Mass();
    rec.at = H.xyz(T(gp.CentreOfMass()));
    if (type === 'GeomAbs_Plane') {
      const pl = T(ad.Plane());
      const ax = T(pl.Axis());
      // the surface normal is X × Y of the plane's frame: its axis when the frame is right-handed, else the opposite
      const d = V.mul(H.xyz(T(ax.Direction())), T(pl.Position()).Direct() ? 1 : -1);
      rec.type = 'plane'; rec.n = rev ? V.mul(d, -1) : d; rec.o = H.xyz(T(pl.Location()));
    } else if (type === 'GeomAbs_Cylinder') {
      const cy = T(ad.Cylinder());
      const ax = T(cy.Axis());
      rec.type = 'cylinder';
      rec.axis = { o: H.xyz(T(ax.Location())), d: H.xyz(T(ax.Direction())) };
      rec.r = cy.Radius();
      rec.v = [ad.FirstVParameter(), ad.LastVParameter()];   // its extent along the axis (threads.js)
      // material inside it: a shaft. The surface's normal points away from the axis when its frame is right-handed
      rec.outside = T(cy.Position()).Direct() !== rev;
    } else if (type === 'GeomAbs_Cone') rec.type = 'cone';   // gp_Cone is not bound in this build
    else if (type === 'GeomAbs_Sphere') rec.type = 'sphere';
    else if (type === 'GeomAbs_Torus') rec.type = 'torus';
    else if (type === 'GeomAbs_BSplineSurface' || type === 'GeomAbs_BezierSurface') rec.type = 'spline';
    if (rec.type !== 'plane' && rec.type !== 'cylinder') { try { const s = exactSurface(oc, T, F, ad); if (s) rec.surf = s; } catch { /* no exact form: the tet mesher follows the tessellation */ } }   // brep-surf.js
    if (rec.type === 'cone' && rec.surf) {   // 0.17 MW.1173: for a thread on it: the axis from the apex (d opening), k, its extent, shaft or bore
      const { o, d, r0, k, range } = rec.surf, um = (range[0] + range[1]) / 2, vm = (range[2] + range[3]) / 2;
      const P = H.xyz(T(ad.EvalD0(um, vm))), n = V.cross(H.xyz(T(ad.EvalDN(um, vm, 1, 0))), H.xyz(T(ad.EvalDN(um, vm, 0, 1))));
      const h = V.dot(V.sub(P, o), d), out = V.dot(n, V.sub(V.sub(P, o), V.mul(d, h))) * (rev ? -1 : 1);
      if (Math.abs(k) > 1e-9) {
        const flip = k < 0 ? -1 : 1, apex = V.sub(o, V.mul(d, r0 / k)), dir = V.mul(d, flip), cos = 1 / Math.hypot(1, k);
        const ends = [range[2], range[3]].map((v) => flip * ((v - vm) * cos + r0 / k));
        rec.cone = { o: apex, d: dir, k: Math.abs(k), v: [Math.min(...ends), Math.max(...ends)], outside: out > 0 };
      }
    }
    out.push(rec);
  }
  return out;
}

/** Edges with the names of the two faces they join and a point on them. */
function edgeTableOf(ctx) {
  const { oc, T, H } = ctx;
  const byEdge = new SMap(H.hash);
  const list = [];
  for (const rec of ctx.faceTable()) {
    for (const e of H.unique(rec.face, 'EDGE')) {
      let x = byEdge.get(e);
      if (x === undefined) { x = { edge: e, faces: [] }; byEdge.set(e, x); list.push(x); }
      x.faces.push(rec.name || '?');
    }
  }
  const out = [];
  for (const x of list) {
    if (x.faces.length !== 2) continue;            // seams join a face to itself (listed once), skip free edges too
    const E = T(oc.TopoDS.Edge(x.edge));
    if (oc.BRep_Tool.Degenerated(E)) continue;
    const c = T(new oc.BRepAdaptor_Curve(E));
    const t0 = c.FirstParameter(), t1 = c.LastParameter();
    const a = H.xyz(T(c.EvalD0(t0))), b = H.xyz(T(c.EvalD0(t1))), m = H.xyz(T(c.EvalD0((t0 + t1) / 2)));
    const type = c.GetType();
    const gp = T(new oc.GProp_GProps());
    oc.BRepGProp.LinearProperties(x.edge, gp, false, false);
    const rec = { edge: x.edge, faces: [...x.faces].sort(), key: [...x.faces].sort().join('|'), at: m, a, b, len: gp.Mass(), type: type === 'GeomAbs_Line' ? 'line' : type === 'GeomAbs_Circle' ? 'circle' : 'curve' };
    // a circle's exact centre / axis / radius (sketch Project uses them)
    if (rec.type === 'curve') { rec.pts = []; for (let i = 0; i <= 64; i++) rec.pts.push(H.xyz(T(c.EvalD0(t0 + (t1 - t0) * i / 64)))); }   // MW.360: samples of the exact curve, for projecting a free-form edge
    if (rec.type === 'circle') { const ci = T(c.Circle()), ax = T(ci.Axis()); rec.circ = { c: H.xyz(T(ci.Location())), n: H.xyz(T(ax.Direction())), r: ci.Radius() }; }
    out.push(rec);
  }
  return out;
}

/** The cache of imported STEP solids: text hash → TopoDS_Shape (kept between rebuilds, outside the arena). */
const importCache = new Map();
function hashText(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16) + ':' + s.length; }

/** Read STEP text into one shape (every solid in the file), cached. Throws FeatureError with a plain message. */
export function readStepShape(oc, text, { cache = true } = {}) {
  const key = hashText(text);
  if (cache && importCache.has(key)) return importCache.get(key);
  const T = makeArena();
  const H = helpers(oc, T);
  const path = '/import-' + key.replace(/[^0-9a-f]/g, '') + '.step';
  try {
    oc.FS.writeFile(path, text);
    const rd = T(new oc.STEPControl_Reader());
    const st = rd.ReadFile(path);
    if (st !== 'IFSelect_RetDone') fail(tr('model.brep.step_unreadable', { code: String(st).replace('IFSelect_Ret', '').toLowerCase() }));
    rd.TransferRoots(H.prog());
    const all = T(rd.OneShape());
    if (all.IsNull()) fail(tr('model.brep.step_no_shapes'));
    let solids = H.explore(all, 'SOLID');
    if (!solids.length) {
      // a closed shell written as a surface model: sew it and make it a solid
      const sew = T(new oc.BRepBuilderAPI_Sewing(1e-6, true, true, true, false));
      sew.Add(all); sew.Perform(H.prog());
      const sewn = T(sew.SewedShape());
      for (const sh of H.explore(sewn, 'SHELL')) {
        const ms = T(new oc.BRepBuilderAPI_MakeSolid(T(oc.TopoDS.Shell(sh))));
        if (ms.IsDone()) solids.push(T(ms.Solid()));
      }
      if (!solids.length) fail(tr('model.brep.step_no_solid'));
    }
    let shape;
    if (solids.length === 1) shape = copyShape(solids[0]);
    else {
      const b = T(new oc.TopoDS_Builder());
      const comp = new oc.TopoDS_Compound();
      b.MakeCompound(comp);
      for (const s of solids) b.Add(comp, s);
      shape = comp;
    }
    if (cache) {
      importCache.set(key, shape);
      while (importCache.size > 8) { const [k, v] = importCache.entries().next().value; importCache.delete(k); try { v.delete(); } catch { /* gone */ } }
    }
    return shape;
  } finally {
    try { oc.FS.unlink(path); } catch { /* not written */ }
    T.free();
  }
}

/**
 * Rebuild the part with OCCT. Mutates each sketch's geometry to its solved state. Never throws for a
 * feature problem. `keep`: also return the live body shape (`shape`, the caller deletes it) for exports.
 */
export function regenerateBrep(part, oc, { upTo = null, keep = false, mesh: meshOpts = {}, noMesh = false, onlyBody = null, step = null } = {}) {   // onlyBody (0.13 MW.16): `shape` holds that body alone
  const T = makeArena();
  const H = helpers(oc, T);
  let tableCache = null, edgeCache = null;
  const ctx = {
    part, oc, T, H, body: null, names: new SMap(H.hash),
    results: new Map(), frames: new Map(), axes: new Map(), holeAxes: new Map(), tools: new Map(), refGeom: new Map(), threads: new Map(), sheetmetal: new Map(),
    dirty: () => { tableCache = null; edgeCache = null; },
    faceTable: () => (tableCache ||= faceTableOf(ctx)),
    edgeTable: () => (edgeCache ||= edgeTableOf(ctx)),
    bbox: (s) => bboxOf(oc, T, s),
    importShape: (f) => readStepShape(oc, f.step),
  };
  const built = upTo === null ? builtCount(part) : Math.min(upTo, part.features.length);
  const when = conditionStates(part);   // 0.14 MW.227
  part.features.forEach((f, i) => {
    const r = { status: 'ok' };
    ctx.results.set(f.id, r);
    if (i >= built) { r.status = 'rolled'; return; }
    step?.(f.id, i + 1, built);   // 0.16 MW.1349: the step the engine is on, for Stop
    if (f.suppressed) { r.status = 'suppressed'; return; }
    const w = when.get(f.id);
    if (w?.off) { r.status = 'suppressed'; r.when = true; return; }
    if (w?.error) r.warning = tr('when.error', { error: w.error });
    const blocked = buildDeps(f).map((d) => [d, ctx.results.get(d)]).find(([, x]) => !x || x.status !== 'ok');
    if (blocked) {
      const g = part.features.find((x) => x.id === blocked[0]);
      r.status = 'skipped';
      r.message = g ? tr(NEEDS_KEY[blocked[1]?.status] || 'model.brep.needs_not_built', { name: g.name }) : tr('model.brep.needs_gone');
      return;
    }
    ctx.solveInfo = null;
    const before = { body: ctx.body, names: ctx.names };
    try {
      const out = FEATURES[f.type](f, ctx) || {};
      if (out.solve) r.solve = out.solve;
      if (out.sketch3d) r.sketch3d = out.sketch3d;   // 0.16 MW.1469
      if (out.warning) r.warning = out.warning;
      if (out.info) r.info = out.info;   // 0.14 MW.137: the flange length used
      if (out.count !== undefined) r.count = out.count;
      if (out.spinAngle) r.spinAngle = out.spinAngle;   // 0.15 MW.652
      if (out.rivet) r.rivet = out.rivet;   // 0.15 MW.734
      if (out.pattern) r.pattern = out.pattern;   // 0.14 MW.171
      if (out.split) r.split = out.split;   // 0.15 MW.703
      if (out.radii) r.radii = out.radii;   // 0.14 MW.136
      if (out.cornerMeets) r.cornerMeets = out.cornerMeets;   // MW.1623
      if (out.cornerMade) r.cornerMade = out.cornerMade;
      if (out.note) r.note = out.note;
      if (out.move) r.move = out.move;   // 0.14 MW.183: what a Move body did (frames, matrices, the equal gap)
      if (out.tools) {
        ctx.tools.set(f.id, out.tools);
        const keeping = keepsRemoved(f), taken = keeping ? LIB.removedEach(ctx, f, before, out.tools) : [];   // 0.15 MW.680
        applyTools(ctx, out.tools);
        if (taken.length) LIB.keepRemoved(ctx, f, taken); else if (keeping) r.warning = tr('model.bodies.removed_none');
      }
      if (out.replace) { ctx.body = out.replace.shape; ctx.names = out.replace.names; ctx.dirty(); }
      if (out.tools || out.replace) {
        const solids = H.explore(ctx.body, 'SOLID');
        if (!solids.length) { r.warning = tr('model.brep.nothing_left'); ctx.body = null; ctx.names = new SMap(H.hash); ctx.dirty(); }
      }
      if (out.tools || out.replace) LIB.trackBodies(ctx, f);   // which solid is which body (brep-bodies.js)
    } catch (e) {
      ctx.body = before.body; ctx.names = before.names; ctx.dirty();
      r.status = 'error';
      r.message = e instanceof FeatureError ? e.message : tr('model.brep.feature_failed', { why: occtMessage(oc, e) });
      if (e instanceof FeatureError && e.at) r.at = e.at;   // MW.920
      if (e instanceof FeatureError && e.info) r.info = e.info;   // MW.1712
      if (e instanceof FeatureError && e.tool) r.tool = e.tool;   // 0.16 MW.1188: the tool body a Combine, one at a time, failed on
      if ((f.type === 'sketch' || f.type === 'sketch3d') && ctx.solveInfo) r.solve = ctx.solveInfo;
    }
  });

  if (part.mirrored && ctx.body) mirrorBody(ctx);   // 0.14 MW.232: the opposite hand, faces, solids and all
  let mesh = null, stats = null, faces = [], edges = [], planes = {};
  if (ctx.body && !noMesh) {
    try {
      const out = meshBody(ctx, meshOpts);
      ({ mesh, stats, faces, edges } = out);
      for (const f of faces) if (f.type === 'plane' && f.name && !planes[f.name]) planes[f.name] = { n: f.n, o: f.o };
    } catch (e) {
      mesh = null; stats = null;
      for (const r of ctx.results.values()) if (r.status === 'ok') { r.warning = tr('model.brep.show_failed', { why: occtMessage(oc, e) }); break; }
    }
  }
  let shape = null;
  if (keep && ctx.body) { const one = onlyBody ? LIB.bodyShape(ctx, onlyBody) : ctx.body; shape = one ? copyShape(one) : null; }
  const sheets = noMesh ? [] : sheetMeshes(ctx);   // surface bodies (surface.js), for the view
  const { bodies, faceBody } = mesh ? LIB.bodyList(ctx) : { bodies: [], faceBody: [] };   // brep-bodies.js
  T.free();
  return paintRemoved(part, { exact: true, results: ctx.results, mesh, stats, frames: ctx.frames, planes, axes: ctx.axes, holeAxes: ctx.holeAxes, faces, edges, candidates: new Map(), shape, refGeom: ctx.refGeom, threads: ctx.threads, sheets, bodies, faceBody, sheetmetal: ctx.sheetmetal });
}

/** 0.16 MW.1575: the surface of a shape as points, flat x y z, meshed to 0.002 mm (the gap form's sizes). */
function shapePoints(ctx, shape) {
  const { oc, T } = ctx;
  const md = T(oc.ReplicadMeshExtractor.extract(shape, 0.002, 0.05, false));
  return new Float32Array(oc.wasmMemory.buffer, md.getVerticesPtr(), md.getVerticesSize()).slice();
}

function bboxOf(oc, T, s) {
  const b = T(new oc.Bnd_Box());
  oc.BRepBndLib.AddOptimal(s, b, false, false);
  return { min: [b.GetXMin(), b.GetYMin(), b.GetZMin()], max: [b.GetXMax(), b.GetYMax(), b.GetZMax()] };
}

/**
 * Triangles (welded, watertight, for the view, STL/3MF and the manifold assembly checks), per-triangle
 * face and feature, edge polylines, and exact properties.
 */
function meshBody(ctx, { angular = null, linear = null } = {}) {   // linear (0.15 MW.856): a chord tolerance, mm; it then decides
  const { oc, T, H, body, part } = ctx;
  const bb = bboxOf(oc, T, body);
  const diag = Math.max(1e-6, V.len(V.sub(bb.max, bb.min)));
  const lin = linear || diag * 2e-4;
  const ang = angular || (2 * Math.PI / (linear ? 16 : Math.max(16, part.resolution || 64)));
  const table = ctx.faceTable();
  const faceIndex = new SMap(H.hash);
  table.forEach((rec, i) => faceIndex.set(rec.face, i));
  const md = T(oc.ReplicadMeshExtractor.extract(body, lin, ang, false));
  const mem = () => oc.wasmMemory.buffer;
  const vs = new Float32Array(mem(), md.getVerticesPtr(), md.getVerticesSize()).slice();
  const ns = new Float32Array(mem(), md.getNormalsPtr(), md.getNormalsSize()).slice();
  const ts = new Int32Array(mem(), md.getTrianglesPtr(), md.getTrianglesSize()).slice();
  const fg = new Int32Array(mem(), md.getFaceGroupsPtr(), md.getFaceGroupsSize()).slice();
  // face groups come in the explorer's face order; match them by hash to be safe
  const facesInOrder = H.explore(body, 'FACE');
  const ntri = ts.length / 3;
  const triFace = new Int32Array(ntri).fill(-1);
  for (let g = 0; g < fg.length / 3; g++) {
    const start = fg[g * 3], count = fg[g * 3 + 1], h = fg[g * 3 + 2];
    let fi = -1;
    const cand = facesInOrder[g];
    if (cand && H.hash(cand) === h) fi = faceIndex.get(cand) ?? -1;
    if (fi < 0) { const k = table.findIndex((r) => H.hash(r.face) === h); fi = k; }
    for (let t = start / 3; t < (start + count) / 3; t++) triFace[t] = fi;
  }
  // weld by exact position (OCCT discretises a shared edge once, so both faces get the same points)
  const nv = vs.length / 3;
  const remap = new Int32Array(nv);
  const key = new Map();
  const pos = [];
  for (let i = 0; i < nv; i++) {
    const k = vs[i * 3] + ',' + vs[i * 3 + 1] + ',' + vs[i * 3 + 2];
    let w = key.get(k);
    if (w === undefined) { w = pos.length / 3; key.set(k, w); pos.push(vs[i * 3], vs[i * 3 + 1], vs[i * 3 + 2]); }
    remap[i] = w;
  }
  const idx = [];
  const tf = [];
  const cornerN = [];
  for (let t = 0; t < ntri; t++) {
    const a = remap[ts[t * 3]], b = remap[ts[t * 3 + 1]], c = remap[ts[t * 3 + 2]];
    if (a === b || b === c || a === c) continue;   // collapsed by the weld
    idx.push(a, b, c);
    tf.push(triFace[t]);
    for (let k = 0; k < 3; k++) { const v = ts[t * 3 + k]; cornerN.push(ns[v * 3], ns[v * 3 + 1], ns[v * 3 + 2]); }
  }
  const positions = new Float32Array(pos), indices = new Uint32Array(idx);
  const triFaceW = new Int32Array(tf);
  // feature of each triangle (the feature named first in its face's name)
  const featIds = [];
  const faceFeat = table.map((r) => {
    const fid = r.name ? nameFeatures(r.name)[0] : null;
    if (!fid) return -1;
    let k = featIds.indexOf(fid);
    if (k < 0) { featIds.push(fid); k = featIds.length - 1; }
    return k;
  });
  const triFeature = new Int32Array(triFaceW.length);
  for (let t = 0; t < triFaceW.length; t++) triFeature[t] = triFaceW[t] >= 0 ? faceFeat[triFaceW[t]] : -1;
  // edges: polylines from OCCT's own edge discretisation
  const edgeRecs = ctx.edgeTable();
  const edgeIndex = new SMap(H.hash);
  edgeRecs.forEach((e, i) => edgeIndex.set(e.edge, i));
  const ed = T(oc.ReplicadEdgeMeshExtractor.extract(body, lin, ang));
  const lines = new Float32Array(mem(), ed.getLinesPtr(), ed.getLinesSize()).slice();
  const eg = new Int32Array(mem(), ed.getEdgeGroupsPtr(), ed.getEdgeGroupsSize()).slice();
  const allEdges = H.unique(body, 'EDGE');
  const byHash = new Map();
  for (const e of allEdges) { const h = H.hash(e); if (!byHash.has(h)) byHash.set(h, []); byHash.get(h).push(e); }
  const segs = [], segEdge = [];
  for (let g = 0; g < eg.length / 3; g++) {
    const start = eg[g * 3], count = eg[g * 3 + 1], h = eg[g * 3 + 2];
    let ei = -1;
    for (const e of byHash.get(h) || []) { const k = edgeIndex.get(e); if (k !== undefined) { ei = k; break; } }
    for (let p = start; p < start + count - 1; p++) {
      segs.push(lines[p * 3], lines[p * 3 + 1], lines[p * 3 + 2], lines[p * 3 + 3], lines[p * 3 + 4], lines[p * 3 + 5]);
      segEdge.push(ei);
    }
  }
  // exact properties
  const gv = T(new oc.GProp_GProps());
  // spline edges (sketch splines): OCCT's default volume integration is ~1e-4 off there; the adaptive Gauss–Kronrod one is exact to ~1e-12
  if (edgeRecs.some((e) => e.type === 'curve')) oc.BRepGProp.VolumePropertiesGK(body, gv, 1e-12, false, true, false, false, false);
  else oc.BRepGProp.VolumeProperties(body, gv, false, false, false);
  const ga = T(new oc.GProp_GProps());
  oc.BRepGProp.SurfaceProperties(body, ga, false, false);
  const bodies = H.explore(body, 'SOLID').length;
  // genus from the welded mesh: χ = V − E + F, genus = bodies − χ/2
  const ek = new Set();
  for (let t = 0; t < indices.length / 3; t++) for (let k = 0; k < 3; k++) { const a = indices[t * 3 + k], b = indices[t * 3 + (k + 1) % 3]; ek.add(a < b ? a * 4294967296 + b : b * 4294967296 + a); }
  const chi = positions.length / 3 - ek.size + indices.length / 3;
  const stats = {
    volume: gv.Mass(), area: ga.Mass(), genus: Math.round(bodies - chi / 2), tris: indices.length / 3, bodies,
    bbox: bb, faces: table.length, edges: edgeRecs.length, exact: true,
  };
  // Drop the triangulation OCCT attached to the faces: some sub-shapes of a boolean result outlive their
  // last JS handle in this build, and their meshes would pile up rebuild after rebuild.
  oc.BRepTools.Clean(body, true);
  const faces = table.map(({ face, ...rest }) => rest);
  const edges = edgeRecs.map(({ edge, ...rest }) => rest);
  const mesh = { positions, indices, triFeature, featIds, triFace: triFaceW, cornerNormals: new Float32Array(cornerN), edgeSegs: new Float32Array(segs), segEdge: new Int32Array(segEdge) };
  return { mesh, stats, faces, edges };
}

// ---------------------------------------------------------------- STEP

/**
 * STEP text of a shape with its true curved surfaces (OCCT's STEP writer, AP242 by default, AP214, or AP203 edition 2: step-ap203.js).
 * Written Z up like the STL and 3MF exports (PartCraft's Y up turned so other CAD sees it standing).
 */
export function stepText(oc, shape, { name = 'Part', schema = 'AP242', motion = Y_TO_Z } = {}) {
  const T = makeArena();
  const H = helpers(oc, T);
  const path = '/export-' + Math.random().toString(36).slice(2) + '.step';
  try {
    const w = T(new oc.STEPControl_Writer());   // makes sure the STEP statics exist before they are set
    oc.Interface_Static.SetCVal('write.step.schema', schema === 'AP214' ? 'AP214IS' : 'AP242DIS');
    oc.Interface_Static.SetCVal('write.step.unit', 'MM');
    oc.Interface_Static.SetCVal('write.step.product.name', String(name).replace(/[^\x20-\x7e]/g, '_').slice(0, 80) || 'Part');
    const zUp = T(T(new oc.BRepBuilderAPI_Transform(shape, H.trsf(motion), true)).Shape());
    const st = w.Transfer(zUp, oc.STEPControl_StepModelType.STEPControl_AsIs, true, H.prog());
    if (st !== 'IFSelect_RetDone') throw new Error(tr('model.brep.step_writer_take'));
    if (w.Write(path) !== 'IFSelect_RetDone') throw new Error(tr('model.brep.step_writer_write'));
    const text = oc.FS.readFile(path, { encoding: 'utf8' });
    return schema === 'AP203' ? asAp203(text) : text;
  } finally {
    try { oc.FS.unlink(path); } catch { /* not written */ }
    T.free();
  }
}

/** Rebuild and write STEP in one go → { text, stats } (throws Error when there is no solid). */
export function exportStep(part, oc, opts = {}) {
  const { body = null, lay = null, ...rest } = opts;   // body: one body's id, exported alone (0.13 MW.16); lay (MW.1603): the print check's turn
  if (lay?.motions || lay?.bodies) return { text: laidText(part, oc, lay, rest) };
  if (lay?.motion) rest.motion = lay.motion;
  const r = regenerateBrep(part, oc, { keep: true, noMesh: true, onlyBody: body });
  if (!r.shape) throw new Error(tr('model.brep.no_solid_export'));
  try { return { text: stepText(oc, r.shape, { name: part.name, ...rest }) }; } finally { r.shape.delete(); }
}

/** MW.1603: the print check's file when bodies are left out or lie their own ways: each body built alone, moved, then written together.
 *  lay: { bodies: [ids to write], motion, motions: { id: motion } } */
function laidText(part, oc, lay, opts) {
  const T = makeArena();
  const H = helpers(oc, T);
  try {
    const b = T(new oc.TopoDS_Builder()), all = T(new oc.TopoDS_Compound());
    b.MakeCompound(all);
    let n = 0;
    for (const id of lay.bodies?.length ? lay.bodies : Object.keys(lay.motions || {})) {
      const r = regenerateBrep(part, oc, { keep: true, noMesh: true, onlyBody: id });
      if (!r.shape) continue;
      try {
        const moved = T(T(new oc.BRepBuilderAPI_Transform(r.shape, H.trsf(lay.motions?.[id] || lay.motion || Y_TO_Z), true)).Shape());
        for (const so of H.explore(moved, 'SOLID')) { b.Add(all, so); n++; }
      } finally { r.shape.delete(); }
    }
    if (!n) throw new Error(tr('model.brep.no_solid_export'));
    return stepText(oc, all, { name: part.name, ...opts, motion: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] });
  } finally { T.free(); }
}

/** Facts about STEP text read back by OCCT (for the import dialog and the tests). */
export function stepInfo(oc, text) {
  const T = makeArena();
  const H = helpers(oc, T);
  try {
    const shape = readStepShape(oc, text, { cache: false });
    T(shape);
    const g = T(new oc.GProp_GProps());
    oc.BRepGProp.VolumeProperties(shape, g, false, false, false);
    const surf = {};
    for (const f of H.unique(shape, 'FACE')) { const t = T(new oc.BRepAdaptor_Surface(T(oc.TopoDS.Face(f)), true)).GetType().replace('GeomAbs_', ''); surf[t] = (surf[t] || 0) + 1; }
    return { solids: H.explore(shape, 'SOLID').length, faces: H.unique(shape, 'FACE').length, volume: g.Mass(), surfaces: surf, bbox: bboxOf(oc, T, shape) };
  } finally { T.free(); }
}

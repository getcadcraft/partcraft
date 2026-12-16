/* SPDX-License-Identifier: Apache-2.0 */
/**
 * brep-draw.js — drawing views of the exact solid with OpenCascade's hidden-line removal (HLRBRep),
 * DOM-free. Each view is a parallel projection: sharp edges and the silhouettes ("outlines") of
 * curved faces, split by OCCT into visible and hidden parts, as 2D segments in model millimetres
 * (u to the view's right, v up). drawing.js lays the views out on the sheet.
 *
 *   drawingViews(part, oc, drawing) → { views: { front, top, right, iso, section? }, exact: true }
 *     view = { visible: [[u1,v1,u2,v2]…], hidden: […], box: { u0, v0, u1, v1 } }
 *     section (when drawing.section is set): the solid cut by a plane square to the chosen view's
 *       direction, the near half taken away (BRepAlgoAPI_Cut with a box), the rest projected the same
 *       way; `cut` = the boundary segments of the faces lying in the cutting plane (drawing.js hatches
 *       them), `line` = the cutting plane's trace for the view where it is seen edge-on.
 */
import * as V from './vec.js';
import { regenerateBrep } from './brep.js';
import { VIEWS, SECTION_TRACE, lookTrace, clipToCircle, BREAKOUT_INSIDE, crossView, onViewSection } from './drawing.js';
import { crossSegs, legSpan } from './drawing-cross.js';   // MW.752, MW.803
import { geometryViews, recipeOf, breakoutRecipe } from './drawing-views.js';   // ORS4.12
import { t as tr } from './i18n.js';
import { threadNotes } from './threads.js';

function arena() {
  const live = [];
  const T = (o) => { if (o && typeof o.delete === 'function') live.push(o); return o; };
  T.free = () => { for (const o of live) { try { o.delete(); } catch { /* gone */ } } live.length = 0; };
  return T;
}

const edgesOf = (oc, T, s) => {
  const out = [];
  if (!s || s.IsNull()) return out;
  const ex = T(new oc.TopExp_Explorer(s, oc.TopAbs_ShapeEnum.TopAbs_EDGE, oc.TopAbs_ShapeEnum.TopAbs_SHAPE));
  for (; ex.More(); ex.Next()) out.push(T(oc.TopoDS.Edge(T(ex.Current()))));
  return out;
};

/**
 * Points along an edge: the two ends of a straight one; for curves, even steps in the parameter
 * (at least every 3°-ish of a circle) with the points that sit on a straight run dropped again.
 */
function edgePoints(oc, T, e, size) {
  const c = T(new oc.BRepAdaptor_Curve(e));
  const t0 = c.FirstParameter(), t1 = c.LastParameter();
  const P = (t) => { const p = T(c.EvalD0(t)); return [p.X(), p.Y(), p.Z()]; };
  if (c.GetType() === 'GeomAbs_Line') return [P(t0), P(t1)];
  const n = c.GetType() === 'GeomAbs_Circle' ? Math.max(8, Math.ceil(Math.abs(t1 - t0) / (Math.PI / 60))) : 96;
  const pts = [];
  for (let i = 0; i <= n; i++) pts.push(P(t0 + (t1 - t0) * i / n));
  const tol = size * 1e-7;
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = out[out.length - 1], b = pts[i + 1], p = pts[i];
    const ab = V.sub(b, a), l = V.len(ab);
    const off = l > 0 ? V.len(V.cross(V.sub(p, a), ab)) / l : V.len(V.sub(p, a));
    if (off > tol) out.push(p);
  }
  out.push(pts[pts.length - 1]);
  return out;
}

function hlr(oc, T, shape, view, size) {
  const algo = T(new oc.HLRBRep_Algo());
  algo.Add(shape, 0);
  const ax = T(new oc.gp_Ax2(T(new oc.gp_Pnt(0, 0, 0)), T(new oc.gp_Dir(...view.dir)), T(new oc.gp_Dir(...view.right))));
  algo.Projector(T(new oc.HLRAlgo_Projector(ax)));
  algo.Update();
  algo.Hide();
  const h = T(new oc.HLRBRep_HLRToShape(algo));
  const segs = (compounds) => {
    const out = [];
    for (const s of compounds) {
      T(s);
      if (s.IsNull()) continue;
      oc.BRepLib.BuildCurves3d(s);   // HLR edges come with 2D curves only
      for (const e of edgesOf(oc, T, s)) {
        const pts = edgePoints(oc, T, e, size);
        for (let i = 0; i + 1 < pts.length; i++) out.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]]);
      }
    }
    return out;
  };
  const visible = segs([h.VCompound(), h.OutLineVCompound()]);
  const hidden = segs([h.HCompound(), h.OutLineHCompound()]);
  // MW.161: the visible smooth edges (G1: a round meeting the face beside it), kept apart; hidden ones are not asked for
  const tangent = segs([h.Rg1LineVCompound()]);
  return { visible, hidden, ...(tangent.length ? { tangent } : {}) };
}

/** The edges of the faces lying in the plane view.dir·p = at, as view segments (they bound the hatched area). */
function cutEdges(oc, T, shape, view, at, size) {
  const cutSegs = [];
  const ex = T(new oc.TopExp_Explorer(shape, oc.TopAbs_ShapeEnum.TopAbs_FACE, oc.TopAbs_ShapeEnum.TopAbs_SHAPE));
  for (; ex.More(); ex.Next()) {
    const F = T(oc.TopoDS.Face(T(ex.Current())));
    const ad = T(new oc.BRepAdaptor_Surface(F, true));
    if (ad.GetType() !== 'GeomAbs_Plane') continue;
    const pl = T(ad.Plane());
    const n = T(T(pl.Axis()).Direction());
    const p = T(pl.Location());
    if (Math.abs(Math.abs(V.dot([n.X(), n.Y(), n.Z()], view.dir)) - 1) > 1e-9) continue;
    if (Math.abs(V.dot([p.X(), p.Y(), p.Z()], view.dir) - at) > 1e-6 * size) continue;
    for (const e of edgesOf(oc, T, F)) {
      const pts = edgePoints(oc, T, e, size).map((q) => [V.dot(q, view.right), V.dot(q, view.up)]);
      for (let i = 0; i + 1 < pts.length; i++) cutSegs.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]]);
    }
  }
  return cutSegs;
}

/** MW.752: the segments that occur once (either way round). */
function onceOnly(segs) {
  const key = (x, y) => Math.round(x * 1e5) + ',' + Math.round(y * 1e5);
  const id = (s) => [key(s[0], s[1]), key(s[2], s[3])].sort().join(' ');
  const n = new Map();
  for (const s of segs) n.set(id(s), (n.get(id(s)) || 0) + 1);
  return segs.filter((s) => n.get(id(s)) === 1);
}

/**
 * ORS4.12: the added views and broken-out sections of a drawing from the exact solid, following the same recipes as the
 * mesh kernel (drawing-views.js), into data.views[id] and data.breakouts[id]; what could not be made is in data.missing.
 */
function addedViews(oc, T, shape, data, drawing, bbox, size) {
  data.breakouts = {};
  data.missing = [];
  data.refused = {};   // MW.803
  const centre = V.mul(V.add(bbox.min, bbox.max), 0.5);
  const big = size * 4 + 10;
  const square = (n) => V.norm(V.cross(n, Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]));
  const frame = (o, n, x) => T(new oc.gp_Ax2(T(new oc.gp_Pnt(...o)), T(new oc.gp_Dir(...n)), T(new oc.gp_Dir(...x))));
  const takeAway = (from, tool) => { const cut = T(new oc.BRepAlgoAPI_Cut(from, tool, T(new oc.Message_ProgressRange()))); const out = T(cut.Shape()); cut.Clear(); return out; };
  /** from, less everything with n·p > d */
  const trim = (from, { n, d }) => {
    const u = V.norm(n), k = d / V.len(n);
    const on = V.add(centre, V.mul(u, k - V.dot(centre, u)));
    const x = square(u), y = V.cross(u, x);
    const corner = V.sub(V.sub(on, V.mul(x, big)), V.mul(y, big));
    return takeAway(from, T(T(new oc.BRepPrimAPI_MakeBox(frame(corner, u, x), 2 * big, 2 * big, big)).Shape()));
  };
  const empty = (sh) => !sh || sh.IsNull() || !edgesOf(oc, T, sh).length;
  for (const q of geometryViews(drawing)) {
    try {
      const rc = recipeOf(drawing, q, bbox);
      if (!rc || rc.stepped) { data.missing.push(q.id); continue; }   // MW.193: a stepped section is not made here
      if (!rc.pieces) {
        const v = hlr(oc, T, shape, rc.basis, size);
        if (!rc.hidden) v.hidden = [];
        data.views[q.id] = { ...v, box: boxOf(v.visible.concat(v.hidden)), basis: rc.basis };
        continue;
      }
      const onLegs = q.cross === 'revolved' && !!rc.cross?.ats, legs = [];   // MW.803: each leg's outline is wanted by itself
      let rest = null;
      for (const piece of rc.pieces) {
        let m = shape;
        for (const h of piece.keep) m = trim(m, h);
        if (empty(m)) continue;
        if (piece.turn) {
          const tr0 = T(new oc.gp_Trsf());
          tr0.SetRotation(T(new oc.gp_Ax1(T(new oc.gp_Pnt(...piece.turn.o)), T(new oc.gp_Dir(...piece.turn.axis)))), piece.turn.angle);
          m = T(T(new oc.BRepBuilderAPI_Transform(m, tr0, true)).Shape());
        }
        if (onLegs) legs.push([{ segs: crossSegs(onceOnly(cutEdges(oc, T, m, rc.basis, rc.cutAt, size)), legSpan(rc.cross, rc.pieces.indexOf(piece))) }]);
        if (!rest) { rest = m; continue; }
        const fuse = T(new oc.BRepAlgoAPI_Fuse(rest, m, T(new oc.Message_ProgressRange())));
        const un = T(new oc.ShapeUpgrade_UnifySameDomain(T(fuse.Shape()), true, true, false));
        un.Build();
        rest = T(un.Shape());
      }
      if (empty(rest)) { data.missing.push(q.id); continue; }
      if (onLegs) { onViewSection(data, drawing, q, rc, legs, size); continue; }
      if (rc.cross) {   // MW.752: the cut shape alone; an edge two cut faces share is not part of its outline
        const shape = crossSegs(onceOnly(cutEdges(oc, T, rest, rc.basis, rc.cutAt, size)), rc.cross);
        if (shape.length) data.views[q.id] = crossView(rc, shape); else data.missing.push(q.id);
        continue;
      }
      const v = hlr(oc, T, rest, rc.basis, size);
      const cut = cutEdges(oc, T, rest, rc.basis, rc.cutAt, size);
      data.views[q.id] = { visible: v.visible, ...(v.tangent ? { tangent: v.tangent } : {}), hidden: [], cut, box: boxOf(v.visible.concat(cut)), basis: rc.basis, trace: rc.trace || lookTrace(q.look, rc, bbox, data.views), at: rc.cutAt };
    } catch { data.missing.push(q.id); }
  }
  for (const b of drawing.breakouts || []) {
    try {
      const rc = breakoutRecipe(drawing, b, bbox);
      if (!rc || rc.poly || rc.depth >= rc.top) { data.missing.push(b.id); continue; }   // MW.193: round windows only here
      const { right, up, dir } = rc.basis;
      const o = V.add(V.add(V.mul(right, rc.at[0]), V.mul(up, rc.at[1])), V.mul(dir, rc.depth));
      // MW.615: on a plain section view the part is cut at its plane first; an aligned or stepped section's window is made by the mesh kernel only
      const sec = rc.section;
      if (sec && (sec.pieces.length !== 1 || sec.pieces[0].turn || sec.pieces[0].shift)) { data.missing.push(b.id); continue; }
      let base = shape;
      if (sec) for (const h of sec.pieces[0].keep) base = trim(base, h);
      const rest = takeAway(base, T(T(new oc.BRepPrimAPI_MakeCylinder(frame(o, dir, right), rc.r, rc.top - rc.depth)).Shape()));
      if (empty(rest)) { data.missing.push(b.id); continue; }
      const v = hlr(oc, T, rest, rc.basis, size);
      data.breakouts[b.id] = { of: b.of, depth: sec ? rc.deep : rc.depth, visible: clipToCircle(v.visible, b.at, b.r * BREAKOUT_INSIDE), cut: cutEdges(oc, T, rest, rc.basis, rc.depth, size) };
    } catch { data.missing.push(b.id); }
  }
}

/** Extents of a shape seen along a view (from its exact bounding box corners, then the drawn segments). */
function boxOf(segs) {
  let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity;
  for (const s of segs) { u0 = Math.min(u0, s[0], s[2]); u1 = Math.max(u1, s[0], s[2]); v0 = Math.min(v0, s[1], s[3]); v1 = Math.max(v1, s[1], s[3]); }
  if (u0 === Infinity) return { u0: 0, v0: 0, u1: 1, v1: 1 };
  return { u0, v0, u1, v1 };
}

/** The views of the part's solid. Throws Error when there is no solid. */
export function drawingViews(part, oc, drawing = {}) {
  const r = regenerateBrep(part, oc, { keep: true, noMesh: true });
  if (!r.shape) throw new Error(tr('model.brep_draw.no_solid'));
  const T = arena();
  try {
    const shape = T(r.shape);
    const bb = T(new oc.Bnd_Box());
    oc.BRepBndLib.AddOptimal(shape, bb, false, false);
    const min = [bb.GetXMin(), bb.GetYMin(), bb.GetZMin()], max = [bb.GetXMax(), bb.GetYMax(), bb.GetZMax()];
    const size = Math.max(1e-6, V.len(V.sub(max, min)));
    const views = {};
    for (const k of ['front', 'top', 'right', 'iso']) {
      const v = hlr(oc, T, shape, VIEWS[k], size);
      views[k] = { ...v, box: boxOf(v.visible.concat(v.hidden)) };
    }
    const sec = drawing.section;
    if (sec && VIEWS[sec.of]) {
      const view = VIEWS[sec.of];
      const centre = V.mul(V.add(min, max), 0.5);
      const at = Number.isFinite(sec.at) ? sec.at : V.dot(centre, view.dir);
      const o = V.add(V.sub(centre, V.mul(view.dir, V.dot(centre, view.dir))), V.mul(view.dir, at));
      // a box on the viewer's side of the plane, larger than the part
      const big = size * 2 + 10;
      const ax = T(new oc.gp_Ax2(T(new oc.gp_Pnt(...V.sub(V.sub(o, V.mul(view.right, big)), V.mul(view.up, big)))), T(new oc.gp_Dir(...view.dir)), T(new oc.gp_Dir(...view.right))));
      const box = T(T(new oc.BRepPrimAPI_MakeBox(ax, 2 * big, 2 * big, big)).Shape());
      const cut = T(new oc.BRepAlgoAPI_Cut(shape, box, T(new oc.Message_ProgressRange())));
      const rest = T(cut.Shape());
      cut.Clear();
      const v = hlr(oc, T, rest, view, size);
      // faces in the cutting plane: their edges bound the hatched area
      const cutSegs = cutEdges(oc, T, rest, view, at, size);
      // where the plane shows edge-on: its trace in the neighbouring view (drawing.js draws the cutting-plane line there)
      const traceView = SECTION_TRACE[sec.of];
      const tv = VIEWS[traceView];
      const tb = views[traceView].box;
      // the plane's points project onto a line in that view: the direction in the plane square to the view's own direction
      const along = V.norm(V.cross(view.dir, tv.dir));
      const p0 = [V.dot(o, tv.right), V.dot(o, tv.up)];
      const d2 = [V.dot(along, tv.right), V.dot(along, tv.up)];
      const sight = [V.dot(V.mul(view.dir, -1), tv.right), V.dot(V.mul(view.dir, -1), tv.up)];
      views.section = { visible: v.visible, ...(v.tangent ? { tangent: v.tangent } : {}), hidden: [], cut: cutSegs, box: boxOf(v.visible.concat(cutSegs)), of: sec.of, at, trace: { view: traceView, p: p0, d: d2, sight, box: tb } };
    }
    // tapped holes (cosmetic threads): their callouts go on the sheet as notes
    const threads = threadNotes(r.threads);
    const data = { views, exact: true, bbox: { min, max }, threads, ...(['front', 'top', 'right', 'iso'].some((k) => views[k].tangent) ? { tangents: true } : {}) };
    if (drawing.views?.length || drawing.breakouts?.length) addedViews(oc, T, shape, data, drawing, { min, max }, size);
    return data;
  } finally {
    T.free();
  }
}

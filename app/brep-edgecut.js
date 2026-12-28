/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — no words for people here. */
/**
 * brep-edgecut.js: a fillet or chamfer on a convex edge as a direct cut, for Exact Solids (MW.817).
 *
 * The exact kernel's own blend fails, or leaves a wrong solid, when a hole or a notch reaches into the strip it needs. Then the
 * corner itself is made as a solid (the section between the two faces and the round or bevel, swept along a straight edge or
 * turned about an arc's axis) and cut away, which runs over whatever is there.
 *
 *   inReach(env, items, setbackOf, holesOnly)  is a hole (or, with holesOnly false, any other part of the two faces' outline)
 *                                              closer to a picked edge than the blend reaches?
 *   cutEdges(env, items, shape)                → { shape, names } | null when this way does not apply (an edge that is not
 *                                              straight or an arc, faces that are not flat or round, a concave edge, no room)
 *   env = { oc, T, H, body, names, faces: faceTable, edges: edgeTable }; items = [{ rec (edge table row), k }]
 *   shape = { fillet, sizeOf(item), d2Of(item, na, nb) → [distance on face 0, on face 1], name(k) }
 */
import * as V from './vec.js';
import { sectionCurve } from './fillet-section.js';

const facesOf = (env, edge) => env.faces.filter((x) => env.H.explore(x.face, 'EDGE').some((g) => g.IsSame(edge)));

export function inReach(env, items, setbackOf, holesOnly) {
  const { oc, T, H } = env;
  return items.some((it) => {
    const s = setbackOf(it), ends = H.explore(it.rec.edge, 'VERTEX');
    return facesOf(env, it.rec.edge).some((face) => {
      const F = T(oc.TopoDS.Face(face.face)), outer = T(oc.BRepTools.OuterWire(F));
      return H.explore(F, 'WIRE').some((w) => {
        const hole = !w.IsSame(outer);
        if (holesOnly && !hole) return false;
        return H.explore(w, 'EDGE').some((g) => {
          if (g.IsSame(it.rec.edge) || (!hole && H.explore(g, 'VERTEX').some((v) => ends.some((x) => x.IsSame(v))))) return false;
          const dist = T(new oc.BRepExtrema_DistShapeShape(it.rec.edge, g));
          return dist.IsDone() && dist.Value() < s - 1e-6;
        });
      });
    });
  });
}

/** The corner at the start of an edge: its point, both faces' outward normals and the directions into them. null: not for this way. */
function cornerAt(env, rec) {
  const { oc, T, H } = env;
  const faces = rec.faces.map((n) => facesOf(env, rec.edge).find((x) => x.name === n));
  if (faces.some((x) => !x)) return null;
  // the face is on the left of its boundary, seen from outside: into = normal × the edge's direction as that face runs it
  const turned = (x) => (H.explore(x.face, 'EDGE').find((g) => g.IsSame(rec.edge)).Orientation() === oc.TopAbs_Orientation.TopAbs_REVERSED ? -1 : 1);
  let d, na, nb, ua, ub, arc = null;
  if (rec.type === 'line') {
    if (faces.some((x) => x.type !== 'plane')) return null;
    d = V.norm(V.sub(rec.b, rec.a));
    [na, nb] = faces.map((x) => x.n);
    [ua, ub] = faces.map((x) => V.norm(V.cross(x.n, V.mul(d, turned(x)))));
  } else if (rec.type === 'circle' && rec.circ) {
    const p = faces.findIndex((x) => x.type === 'plane'), q = faces.findIndex((x) => x.type === 'cylinder');
    if (p < 0 || q < 0) return null;
    const { c } = rec.circ, flat = faces[p], wall = faces[q], n = flat.n;
    if (Math.abs(V.dot(V.norm(wall.axis.d), n)) < 1 - 1e-7 || V.len(V.sub(rec.a, rec.b)) < 1e-6) return null;
    d = V.norm(V.cross(rec.circ.n, V.sub(rec.a, c)));
    // turn about the axis so that it goes from a through the middle to b
    let axis = V.norm(rec.circ.n);
    const out = (x) => V.norm(V.sub(x, c));
    const turn = (x) => { const y = Math.atan2(V.dot(V.cross(out(rec.a), out(x)), axis), V.dot(out(rec.a), out(x))); return y < 0 ? y + 2 * Math.PI : y; };
    if (turn(rec.at) > turn(rec.b)) axis = V.mul(axis, -1);
    arc = { c, axis, angle: turn(rec.b) };
    const up = H.explore(wall.face, 'VERTEX').reduce((m, v) => m + V.dot(V.sub(H.xyz(T(oc.BRep_Tool.Pnt(T(oc.TopoDS.Vertex(v))))), rec.a), n), 0);
    const u = [], nn = [];
    u[p] = V.norm(V.cross(n, V.mul(d, turned(flat)))); nn[p] = n;
    u[q] = V.mul(n, up > 0 ? 1 : -1); nn[q] = V.norm(V.cross(V.mul(d, turned(wall)), u[q]));
    [ua, ub] = u; [na, nb] = nn;
  } else return null;
  if (!(V.dot(ua, nb) < -1e-6 && V.dot(ub, na) < -1e-6)) return null;   // a concave corner: not cut
  // the arc's sweep starts at rec.a, where the section is made
  const sweep = arc ? V.norm(V.cross(arc.axis, V.sub(rec.a, arc.c))) : d;
  return { O: rec.a, d: sweep, normals: [na, nb], u: [ua, ub], faces, arc };
}

export function cutEdges(env, items, shape) {
  const { oc, T, H } = env;
  const tools = [], toolNames = [], fits = [];
  for (const it of items) {
    const c = cornerAt(env, it.rec);
    if (!c) return null;
    const { O, u: [ua, ub], normals: [na, nb] } = c;
    const size = shape.sizeOf(it);
    let sa, sb, centre = null;
    if (shape.fillet) {
      const k = 1 - V.dot(na, nb);
      sa = (-size * k) / V.dot(ua, nb); sb = (-size * k) / V.dot(ub, na);
      centre = V.sub(V.add(O, V.mul(ua, sa)), V.mul(na, size));
    } else [sa, sb] = shape.d2Of(it, ua, ub, na, nb);
    if (!(sa > 0 && sb > 0)) return null;
    // each face must be that wide, and two blends on opposite sides of one face share it
    for (const [face, u, s] of [[c.faces[0], ua, sa], [c.faces[1], ub, sb]]) {
      if (!c.arc) {
        const reach = Math.max(...H.explore(face.face, 'VERTEX').map((v) => V.dot(V.sub(H.xyz(T(oc.BRep_Tool.Pnt(T(oc.TopoDS.Vertex(v))))), O), u)));
        if (s > reach + 1e-6) return null;
        if (fits.some((q) => q.face.face.IsSame(face.face) && V.dot(q.u, u) < -0.99 && V.dot(V.sub(O, q.O), q.u) > 0 && q.s + s > V.dot(V.sub(O, q.O), q.u) + 1e-6)) return null;
        fits.push({ face, O, u, s });
      }
    }
    const eps = 0.01 * Math.min(sa, sb);
    const ta = V.add(O, V.mul(ua, sa)), tb = V.add(O, V.mul(ub, sb));
    const points = [ta, V.add(ta, V.mul(na, eps)), V.add(O, V.mul(V.add(na, nb), eps)), V.add(tb, V.mul(nb, eps)), tb];
    const wire = T(new oc.BRepBuilderAPI_MakeWire());
    const verts = points.map((p) => T(T(new oc.BRepBuilderAPI_MakeVertex(H.pnt(p))).Vertex()));
    for (let i = 0; i + 1 < verts.length; i++) wire.Add(T(T(new oc.BRepBuilderAPI_MakeEdge(verts[i], verts[i + 1])).Edge()));
    let blend;
    if (shape.section) {   // MW.1660: the section as one rational curve from tb back to ta (fillet-section.js)
      const c = sectionCurve(ta, O, tb, shape.section, shape.rho), n = c.cvs.length - 1;
      const P = T(new oc.NCollection_Array1_gp_Pnt(1, n + 1)), Wt = T(new oc.NCollection_Array1_double(1, n + 1));
      c.cvs.slice().reverse().forEach((q, i) => P.SetValue(i + 1, T(new oc.gp_Pnt(q[0], q[1], q[2]))));
      c.w.slice().reverse().forEach((v, i) => Wt.SetValue(i + 1, v));
      const K = T(new oc.NCollection_Array1_double(1, 2)), M = T(new oc.NCollection_Array1_int(1, 2));
      K.SetValue(1, 0); K.SetValue(2, 1); M.SetValue(1, n + 1); M.SetValue(2, n + 1);
      blend = T(T(new oc.BRepBuilderAPI_MakeEdge(T(new oc.Geom_BSplineCurve(P, Wt, K, M, n, false, true)), verts[4], verts[0])).Edge());
    } else if (shape.fillet) {
      const mid = V.add(centre, V.mul(V.norm(V.sub(O, centre)), size));
      const curve = T(T(new oc.GC_MakeArcOfCircle(H.pnt(tb), H.pnt(mid), H.pnt(ta))).Value());
      blend = T(T(new oc.BRepBuilderAPI_MakeEdge(curve, verts[4], verts[0])).Edge());
    } else blend = T(T(new oc.BRepBuilderAPI_MakeEdge(verts[4], verts[0])).Edge());
    wire.Add(blend);
    const face = T(T(new oc.BRepBuilderAPI_MakeFace(T(wire.Wire()), true)).Face());
    const mk = c.arc
      ? T(new oc.BRepPrimAPI_MakeRevol(face, T(new oc.gp_Ax1(H.pnt(c.arc.c), H.dir(c.arc.axis))), c.arc.angle, false))
      : T(new oc.BRepPrimAPI_MakePrism(face, H.vec(V.sub(it.rec.b, it.rec.a)), false, true));
    const tool = T(mk.Shape());
    for (const g of H.list(mk.Generated(blend))) if (g.ShapeType() === H.ENUM.TopAbs_FACE) toolNames.push([g, shape.name(it.k)]);
    tools.push(tool);
  }
  const cut = T(new oc.BRepAlgoAPI_Cut());
  cut.SetArguments(H.shapeList([env.body]));
  cut.SetTools(H.shapeList(tools));
  cut.SetRunParallel(false);
  cut.Build(H.prog());
  if (!cut.IsDone() || cut.HasErrors()) { cut.Clear(); return null; }
  const result = T(cut.Shape()), names = env.newNames();
  for (const src of [[...env.names.entries()], toolNames]) {
    for (const [face, name] of src) {
      if (cut.IsDeleted(face)) continue;
      const mods = H.list(cut.Modified(face));
      if (mods.length) for (const m of mods) names.set(m, name); else names.set(face, name);
    }
  }
  cut.Clear();
  return { shape: result, names };
}

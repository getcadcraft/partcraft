// SPDX-License-Identifier: Apache-2.0
// bind_geom.cpp — CadCraft's binding to NVIDIA SMLib: scaling a solid, and faces built from free surfaces and curves sewn into a
// solid. Ours (Apache-2.0); SMLib does the geometry.
//
//   scaleSolid(handle, [cx, cy, cz], [fx, fy, fz])  → { solid }   a copy scaled about a point, by one factor or three
//   sew(faces)                                      → { solid, stitched, vertexGap, edgeGap }
//       faces: [{ surface: { degU, degV, knotsU, knotsV, cvs: [i][j] = [x,y,z], w: [i][j] | null } }     the whole patch
//              | { planar: [curve] }                                       flat faces bounded by the curves' loops
//              | { revolve: { curve, base, axis, angle } }                 the sheet a curve turns through
//              | { solid: handle }]                                        every face of a sheet or solid
//       Refused unless the faces close into one manifold solid.
#include "smlib_bind.h"

#include <SmApiGeneral.h>
#include <SmApiTrimmedSurfaces.h>

namespace krn {

namespace {

SmSurface* surfaceFrom(const val& s) {
  const ULONG du = (ULONG)num(s["degU"], "sew"), dv = (ULONG)num(s["degV"], "sew");
  const std::vector<double> ku = nums(s["knotsU"], "sew"), kv = nums(s["knotsV"], "sew");
  val rows = s["cvs"], w = s["w"];
  if (!rows.isArray() || du < 1 || dv < 1) refuse("krn.err.bad_surface", "sew");
  const unsigned nu = rows["length"].as<unsigned>(), nv = nu ? rows[0]["length"].as<unsigned>() : 0;
  if (nu < du + 1 || nv < dv + 1 || ku.size() != nu + du + 1 || kv.size() != nv + dv + 1) refuse("krn.err.bad_surface", "sew");
  SmTArray<SmPoint3d> pts; SmTArray<double> weights;
  const bool rational = !w.isNull() && !w.isUndefined();
  for (unsigned i = 0; i < nu; i++) {
    if (rows[i]["length"].as<unsigned>() != nv) refuse("krn.err.bad_surface", "sew");
    for (unsigned j = 0; j < nv; j++) {
      pts.Add(sm(vec3(rows[i][j], "sew")));
      if (rational) { double q = num(w[i][j], "sew"); if (!(q > 0)) refuse("krn.err.bad_surface", "sew"); weights.Add(q); }
    }
  }
  auto split = [](const std::vector<double>& k, SmTArray<double>& uk, SmTArray<ULONG>& mult) {
    for (size_t i = 0; i < k.size(); i++) {
      if (i && k[i] < k[i - 1]) refuse("krn.err.bad_surface", "sew");
      if (i && k[i] == k[i - 1]) mult[mult.GetSize() - 1]++; else { uk.Add(k[i]); mult.Add(1); }
    }
  };
  SmTArray<double> uu, vv; SmTArray<ULONG> um, vm; split(ku, uu, um); split(kv, vv, vm);
  SmBSplineSurface* r = nullptr;
  SmStatus st = SmBSplineSurface::CreateCanonical(ctx(), du, dv, pts, SM_SF_UNSPECIFIED, um, vm, uu, vv, SM_KT_UNSPECIFIED, rational ? &weights : nullptr, nullptr, r);
  if (st != SM_SUCCESS || !r) refuse("krn.err.bad_surface", "sew");
  return r;
}

/// One entry of the list as face(s) of `body` (every face is made in the one body: nothing has to be merged afterwards).
void addFaces(SmBrep* body, const val& f) {
  if (has(f, "solid")) {
    SmBrep* src = get((int)num(f["solid"], "sew"));
    SmBrep* c = copyOf(src); SmObjDelete sc(c);
    SmTArray<SmFace*> fs, made; faces(c, fs);
    if (c->CopyFaces(fs, body, &made, FALSE) != SM_SUCCESS) refuse("krn.err.sew_failed", "copy_faces");
    return;
  }
  if (has(f, "planar")) {
    Curves cs; curvesFrom(f["planar"], cs);
    SmTArray<SmFace*> made;
    if (body->CreatePlanarFacesWith3DCurves(body->GetInfiniteRegion(), cs.a, body->GetTolerance(), made) != SM_SUCCESS || !made.GetSize()) refuse("krn.err.sew_failed", "planar_faces");
    cs.a.ReSet();   // consumed by the kernel when it succeeds
    return;
  }
  SmSurface* s = nullptr;
  if (has(f, "surface")) s = surfaceFrom(f["surface"]);
  else if (has(f, "revolve")) {
    val r = f["revolve"];
    SmCurve* c = curveFrom(r["curve"]); SmObjDelete sc(c);
    SmBSplineCurve* bc = static_cast<SmBSplineCurve*>(c);   // every curve curveFrom makes is one
    check(SmApiCreateSurfaceRevolution(bc, sm(vec3(r["base"], "sew")), sm(unit(vec3(r["axis"], "sew"))), num(r["angle"], "sew") * DEG, s), "revolution", "krn.err.sew_failed");
  } else refuse("krn.err.bad_surface", "sew");
  if (!s) refuse("krn.err.sew_failed", "surface");
  SmFace* made = nullptr;
  if (body->CreateFaceFromSurface(s, s->GetNaturalUVDomain(), made) != SM_SUCCESS || !made) refuse("krn.err.sew_failed", "face_from_surface");
}

double sizeOfBox(SmBrep* b) { SmPoint3d lo, hi; check(SmApiBrepBoundingBox(b, FALSE, lo, hi), "bounding_box"); return len(from(hi) - from(lo)); }

/// Every open edge with another edge's end lying inside it is split there (SmBrep::MakeVertexSplitEdge).
void splitAtVertices(SmBrep* b, double tol) {
  for (int pass = 0; pass < 64; pass++) {
    SmTArray<SmEdge*> es; check(SmApiGetEdges(b, es), "get_edges");
    SmTArray<SmPoint3d> ends;
    for (ULONG i = 0; i < es.GetSize(); i++) {
      double t0 = 0, t1 = 0; SmPoint3d p;
      if (es[i]->IsLamina() != TRUE || !es[i]->GetCurve() || SmApiEdgeParameterRange(es[i], t0, t1) != SM_SUCCESS) continue;
      for (double t : { t0, t1 }) if (es[i]->GetCurve()->EvaluatePoint(t, p) == SM_SUCCESS) ends.Add(p);
    }
    bool split = false;
    for (ULONG i = 0; i < es.GetSize() && !split; i++) {
      double t0 = 0, t1 = 0; if (es[i]->IsLamina() != TRUE || !es[i]->GetCurve() || SmApiEdgeParameterRange(es[i], t0, t1) != SM_SUCCESS) continue;
      SmPoint3d a, z; if (es[i]->GetCurve()->EvaluatePoint(t0, a) != SM_SUCCESS || es[i]->GetCurve()->EvaluatePoint(t1, z) != SM_SUCCESS) continue;
      for (ULONG k = 0; k < ends.GetSize() && !split; k++) {
        if (len(from(ends[k]) - from(a)) <= tol || len(from(ends[k]) - from(z)) <= tol) continue;
        SmPoint3d on; double t = 0, d = 0;
        if (SmApiCurveClosestPoint(es[i]->GetCurve(), ends[k], on, t, d) != SM_SUCCESS || d > tol || !(t > t0 && t < t1)) continue;
        SmEdge* e1 = nullptr; SmEdge* e2 = nullptr; SmVertex* v = nullptr;
        if (b->MakeVertexSplitEdge(es[i], t, e1, e2, v) == SM_SUCCESS && e1 && e2) split = true;
      }
    }
    if (!split) return;
  }
}

}   // namespace

std::string opScaleSolid(int h, val center, val factors) {
  return runJson([&] {
    const V3 c = vec3(center, "scale"), k = vec3(factors, "scale");
    if (!(k.x > 0 && k.y > 0 && k.z > 0)) refuse("krn.err.bad_size", "scale");
    SmBrep* b = copyOf(get(h));
    if (SmApiScaleByPt(b, sm(c), sm(k)) != SM_SUCCESS) { delete b; refuse("krn.err.failed", "scale"); }
    return std::string("\"solid\":") + std::to_string(put(b));
  });
}

/// The diagonal and the middle of a solid's box.
std::string opModelExtent(int h) {
  return runJson([&] {
    SmPoint3d lo, hi; check(SmApiBrepBoundingBox(get(h), FALSE, lo, hi), "bounding_box");
    Json j; j.key("size").n(len(from(hi) - from(lo))).comma().key("center").v3((from(lo) + from(hi)) * 0.5);
    return j.s;
  });
}

std::string opSewFaces(val list) {
  return runJson([&]() -> std::string {
    if (!list.isArray()) refuse("krn.err.bad_surface", "sew");
    const unsigned n = list["length"].as<unsigned>();
    if (!n) refuse("krn.err.bad_surface", "sew");
    SmBrep* body = new (ctx()) SmBrep(); body->m_bEditingEnabled = TRUE;
    try {
      for (unsigned i = 0; i < n; i++) {
        addFaces(body, list[i]);
        SmTArray<SmFace*> fs; faces(body, fs);
        for (ULONG k = 0; k < fs.GetSize(); k++) if (nameOf(fs[k]).empty()) setName(fs[k], "sew.side#" + std::to_string(i));
      }
    } catch (...) { delete body; throw; }
    // Edges that meet part-way along one another (staggered seams) are split at each other's ends, then only edges that
    // coincide within a tight tolerance are glued: two openings that merely lie close to one another stay open.
    const double tol = 1e-7 * sizeOfBox(body);
    splitAtVertices(body, tol);
    SmBoolean solid = FALSE, ok = FALSE; ULONG stitched = 0, lamina = 0; double vg = 0, eg = 0;
    SmApiStatus st = SmApiStitchAdvanced(body, tol, FALSE, FALSE, TRUE, FALSE, stitched, lamina, vg, eg);
    if (st == SM_SUCCESS && !lamina) {
      SmApiBrepIsManifoldSolid(body, ok);
      if (ok != TRUE) { ULONG again = 0; double g0 = 0, g1 = 0; st = SmApiStitchIntoSolid(body, solid, again, g0, g1); if (st == SM_SUCCESS) SmApiBrepIsManifoldSolid(body, ok); }
    }
    if (ok != TRUE) {
      SmTArray<SmEdge*> es; SmApiGetEdges(body, es); long open = 0; for (ULONG i = 0; i < es.GetSize(); i++) if (es[i]->IsLamina() == TRUE) open++;
      delete body;
      throw Fail{ "krn.err.sew_open", (long)st, "stitch: " + std::to_string(open) + " open edges of " + std::to_string(es.GetSize()) };
    }
    canon(body);
    Json j; j.key("solid").i(put(body)).comma().key("stitched").i((long)stitched).comma().key("vertexGap").n(vg).comma().key("edgeGap").n(eg);
    return j.s;
  });
}

}   // namespace krn

EMSCRIPTEN_BINDINGS(cadcraft_smlib_geom) {
  emscripten::function("scaleSolid", &krn::opScaleSolid);
  emscripten::function("sewFaces", &krn::opSewFaces);
  emscripten::function("modelExtent", &krn::opModelExtent);
}

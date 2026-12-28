// SPDX-License-Identifier: Apache-2.0
// bind_draft.cpp — face draft over NVIDIA SMLib: the drafted faces get new surfaces (a plane turned about its line in the neutral
// plane, a cylinder along the pull made the cone through its circle there) and SMLib's own local operation (SmBrep::LocalOperation)
// extends and re-intersects the faces round them. Ours (Apache-2.0); it calls SMLib and copies none of its algorithms.
//
//   draftFaces(handle, faceIndex[], surfaceRecord[] (the topology's own, one per face), [px,py,pz], neutral, angle) → { solid }
//     pull: the unit pull direction; neutral: the height dot(p, pull) of the neutral plane; angle (radians) > 0: the face leans
//     into the material going along the pull. The topology is kept: a draft that would take a face or an edge away is refused.
#include "smlib_bind.h"

#include <set>

namespace krn {

namespace {

/// The unit normal of a face out of the solid's material at p; zero when the kernel cannot say.
V3 outOfSolid(SmFace* f, V3 p) {
  SmTArray<SmPoint2d> uv; SmPoint3d c; double d = 0; SmVector3d n;
  if (SmApiSurfaceClosestPoint(f->GetSurface(), sm(p), c, uv, d) != SM_SUCCESS || !uv.GetSize() || SmApiEvaluateSurfaceNormal(f->GetSurface(), uv[0], n) != SM_SUCCESS) return { 0, 0, 0 };
  SmFaceuse* a = nullptr; SmFaceuse* b = nullptr; f->GetFaceuses(a, b);
  auto outside = [](SmFaceuse* u) { if (!u) return false; SmRegion* r = u->GetRegion(); return r && (r->IsInfiniteRegion() == TRUE || r->IsVoid() == TRUE); };
  if (outside(a) == outside(b)) return { 0, 0, 0 };
  SmFaceuse* u = outside(a) ? a : b;
  return unit(from(n)) * (u->GetOrientation() == SM_OT_SAME ? 1.0 : -1.0);
}

/// Points along a face's edges.
std::vector<V3> edgePoints(SmFace* f) {
  std::vector<V3> out;
  SmTArray<SmEdge*> es; f->GetEdges(es);
  for (ULONG i = 0; i < es.GetSize(); i++) {
    double t0 = 0, t1 = 0; if (!es[i]->GetCurve() || SmApiEdgeParameterRange(es[i], t0, t1) != SM_SUCCESS) continue;
    for (int k = 0; k <= 16; k++) { SmPoint3d p; if (es[i]->GetCurve()->EvaluatePoint(t0 + (t1 - t0) * k / 16, p) == SM_SUCCESS) out.push_back(from(p)); }
  }
  return out;
}

/// The surface a drafted face goes to.
SmSurface* drafted(SmFace* f, const val& rec, V3 pull, double neutral, double angle, double size) {
  const SmSurface* s = f->GetSurface();
  if (s->IsKindOf(SmPlane_TYPE)) {
    const V3 p = insidePoint(f), n = outOfSolid(f, p);
    if (!(len(n) > 0) || std::fabs(dot(n, pull)) > 1e-9) refuse("krn.err.draft_face_across_pull", "draft");
    const V3 foot = p + pull * (neutral - dot(p, pull));                    // a point of the face's line at the neutral level
    const V3 n2 = n * std::cos(angle) + pull * std::sin(angle);
    const V3 along = unit(cross(n2, pull)), up = unit(cross(n2, along));
    const double reach = 1.5 * size;
    SmPlane* pl = nullptr; check(SmApiCreatePlane(SmVector3d(0, 0, 0), 2 * reach, 2 * reach, pl), "draft_plane");
    SmAxis2Placement at; at.SetCanonical(sm(foot - along * reach - up * reach), sm(along), sm(up));
    if (SmApiTransform(pl, at) != SM_SUCCESS) { delete pl; refuse("krn.err.draft_failed", "draft_plane"); }
    return pl;
  }
  if (rec["kind"].as<std::string>() == "cylinder") {
    const V3 o = vec3(rec["o"], "draft"), z = unit(vec3(rec["z"], "draft"));
    const double r = num(rec["r"], "draft");
    if (std::fabs(std::fabs(dot(z, pull)) - 1) > 1e-9) refuse("krn.err.draft_face_across_pull", "draft");
    const V3 x = unit(vec3(rec["x"], "draft"));
    const V3 p = insidePoint(f), n = outOfSolid(f, p), q = p - o, radial = q - z * dot(q, z);
    if (!(len(n) > 0) || !(len(radial) > 0)) refuse("krn.err.draft_failed", "draft_cylinder");
    const double side = dot(n, unit(radial)) > 0 ? 1.0 : -1.0;              // a boss (+1) or a hole (-1)
    const double k = -side * std::tan(angle);                               // the radius' growth per unit along the pull
    const V3 foot = o + pull * (neutral - dot(o, pull));        // on the axis at the neutral level
    double lo = 1e300, hi = -1e300;
    for (const V3& e : edgePoints(f)) { lo = std::min(lo, dot(e, pull) - neutral); hi = std::max(hi, dot(e, pull) - neutral); }
    if (!(hi > lo)) refuse("krn.err.draft_failed", "draft_cylinder");
    const double pad = 0.25 * (hi - lo) + 0.05 * r;
    lo -= pad; hi += pad;
    if (k < 0) hi = std::min(hi, r / -k * 0.999); else lo = std::max(lo, -r / k * 0.999);
    if (!(hi > lo)) refuse("krn.err.draft_failed", "draft_cone_vanishes");
    const V3 cx = unit(x - pull * dot(x, pull)), cy = cross(pull, cx);
    SmAxis2Placement at; at.SetCanonical(sm(foot + pull * lo), sm(cx), sm(cy));
    SmCone* cone = nullptr; double hgt = hi - lo;
    check(SmCone::CreateCanonical(ctx(), at, r + k * lo, std::atan(k) * DEG, cone, &hgt), "draft_cone");
    return cone;
  }
  refuse("krn.err.draft_surface_kind", "draft");
}

}   // namespace

std::string opDraftFaces(int h, val faceIdx, val records, val pullDir, double neutral, double angle) {
  return runJson([&] {
    SmBrep* src = get(h);
    const V3 pull = unit(vec3(pullDir, "draft"));
    if (!std::isfinite(neutral) || !(std::fabs(angle) > 0) || !(std::fabs(angle) < PI * 89 / 180)) refuse("krn.err.bad_size", "draft");
    SmTArray<SmFace*> fs; faces(src, fs);
    const std::vector<double> pick = nums(faceIdx, "draft");
    for (double d : pick) if (!(d >= 0) || d != std::floor(d) || d >= fs.GetSize()) refuse("krn.err.bad_face", "draft");
    if (pick.empty() || !records.isArray() || records["length"].as<unsigned>() != pick.size()) refuse("krn.err.bad_face", "draft");
    SmPoint3d lo, hi; check(SmApiBrepBoundingBox(src, FALSE, lo, hi), "bounding_box");
    const double size = len(from(hi) - from(lo)) * (1 + std::fabs(std::tan(angle)));
    SmBrep* c = copyOf(src);
    try {
      Editing edit(c);
      SmTArray<SmFace*> cf; faces(c, cf);
      std::vector<std::string> names; for (ULONG i = 0; i < cf.GetSize(); i++) names.push_back(nameOf(cf[i]));
      SmTArray<SmFace*> which; SmTArray<SmSurface*> to;
      for (unsigned k = 0; k < pick.size(); k++) { SmFace* f = cf[(ULONG)pick[k]]; which.Add(f); to.Add(drafted(f, records[k], pull, neutral, angle, size)); }
      if (c->LocalOperation(which, to) != SM_SUCCESS) refuse("krn.err.draft_failed", "local_operation");
      canon(c);                                                             // the new intersections back to circles and lines
      SmTArray<SmFace*> after; faces(c, after);
      if (after.GetSize() != names.size()) refuse("krn.err.draft_failed", "faces_changed");
      // the local operation leaves 2-D trim curves of the old surfaces on faces it moved: they are dropped, and made again on demand
      for (ULONG i = 0; i < after.GetSize(); i++) after[i]->RemoveUVTrimCurves();
      for (ULONG i = 0; i < after.GetSize(); i++) if (!nameIdOf(after[i])) setName(after[i], names[i]);
      SmBoolean solid = FALSE;
      if (SmApiBrepIsManifoldSolid(c, solid) != SM_SUCCESS || solid != TRUE) refuse("krn.err.not_solid", "draft");
    } catch (...) { delete c; throw; }
    return solidJson(put(c));
  });
}

}   // namespace krn

EMSCRIPTEN_BINDINGS(cadcraft_smlib_draft) {
  emscripten::function("draftFaces", &krn::opDraftFaces);
}

// SPDX-License-Identifier: Apache-2.0
// bind_offset.cpp — CadCraft's binding to NVIDIA SMLib: the kernel's own offset (rounded or extended corners), thicken, and the
// sheets a thicken starts from (extruded / turned open profiles, planar faces, sewn faces). Ours (Apache-2.0).
//
// Names: a face the kernel carried over from the source keeps its name; a face it created (a round corner, a side wall) is
// `<tag>.blend#<k>`; a sheet's faces are `<tag>.side#<k>`.

#include "smlib_bind.h"

#include <SmPrimitiveCreation.h>
#include <SmOffsetExecutive.h>
#include <SmOffsetGeometryCreation.h>

#include <algorithm>
#include <set>

namespace krn {

namespace {

double sizeOfB(const SmBrep* b) { SmPoint3d lo, hi; if (SmApiBrepBoundingBox(b, FALSE, lo, hi) != SM_SUCCESS) return 1; return std::max(1e-9, len(from(hi) - from(lo))); }

void nameFresh(SmBrep* b, const std::string& tag, const char* word) {
  SmTArray<SmFace*> fs; faces(b, fs); int k = 0;
  for (ULONG i = 0; i < fs.GetSize(); i++) if (!nameIdOf(fs[i])) setName(fs[i], tagOf(tag, std::string(word) + "#" + std::to_string(k++)));
}

std::string sheetDone(SmBrep* b, const std::string& tag) {
  SmTArray<SmFace*> fs; faces(b, fs);
  for (ULONG i = 0; i < fs.GetSize(); i++) setName(fs[i], tagOf(tag, "side#" + std::to_string(i)));
  return solidJson(put(b));
}

std::string solidOut(SmBrep* r, const std::string& tag) {
  SmBoolean s = FALSE;
  if (SmApiBrepIsManifoldSolid(r, s) != SM_SUCCESS || s != TRUE) { delete r; refuse("krn.err.not_solid", "offset"); }
  try { nameFresh(r, tag, "blend"); canon(r); } catch (...) { delete r; throw; }
  return solidJson(put(r));
}

/// SMLib's own offset geometry, with a distance of its own for chosen faces (matched by their surfaces): positive moves the
/// A copy of the sheet ready to be offset by d: the kernel offsets a sheet along its faces' orientation whatever the sign of the
/// distance, so for a negative one the surfaces' normals are turned first (SwapUV).
SmBrep* sided(int h, double d) {
  SmBrep* w = copyOf(get(h));
  if (d < 0 && w->SwapUV() != SM_SUCCESS) { delete w; refuse("krn.err.failed", "swap_uv"); }
  return w;
}

/// face the way the whole offset goes, negative the other way. The kernel's extend-and-intersect machinery is unchanged.
class PerFaceGeometry : public SmOffsetGeometryCreation {
public:
  std::unordered_map<const SmSurface*, double> own;
  PerFaceGeometry(double d, double tol) : SmOffsetGeometryCreation(d, tol) {}
  SmStatus FaceuseOffset(const SmContext& c, const SmFaceuse* fu, SmBoolean skip, SmSurface*& out, SmSSIData& self) const override {
    auto it = own.find(fu->GetFace()->GetSurface());
    if (it == own.end()) return SmOffsetGeometryCreation::FaceuseOffset(c, fu, skip, out, self);
    const double was = m_dOffsetDistance;
    const_cast<PerFaceGeometry*>(this)->m_dOffsetDistance = it->second;
    SmStatus s = SmOffsetGeometryCreation::FaceuseOffset(c, fu, skip, out, self);
    const_cast<PerFaceGeometry*>(this)->m_dOffsetDistance = was;
    return s;
  }
};

}   // namespace

/// For each point (flat x, y, z list): the distance to each of the named faces, a row per point. For checks of a wall's
/// thickness against the faces that stay.
std::string opFacesDistance(int h, val idx, val pts) {
  return runJson([&] {
    SmTArray<SmFace*> fs; faces(get(h), fs);
    std::vector<double> at = nums(idx, "faces_distance"), p = nums(pts, "faces_distance");
    Json j; j.key("d").raw("[");
    for (size_t i = 0; i + 2 < p.size(); i += 3) {
      if (i) j.comma(); j.raw("[");
      for (size_t k = 0; k < at.size(); k++) {
        if (!(at[k] >= 0) || at[k] >= fs.GetSize()) refuse("krn.err.bad_face", "faces_distance");
        if (k) j.comma();
        j.n(distToFace(fs[(ULONG)at[k]], { p[i], p[i + 1], p[i + 2] }));
      }
      j.raw("]");
    }
    j.raw("]");
    return j.s;
  });
}

/// The solid offset by `d` with faces `idx` moved `dist` instead (same sign convention as d), corners sharp: the cavity of a
/// wall with openings or with thicknesses of their own.
std::string opOffsetWall(int h, double d, val idx, val dist, std::string tag) {
  return runJson([&] {
    if (!(d != 0) || !std::isfinite(d)) refuse("krn.err.bad_size", "offset_faces");
    std::vector<double> at = nums(idx, "offset_faces"), by = nums(dist, "offset_faces");
    if (at.size() != by.size()) refuse("krn.err.bad_size", "offset_faces");
    SmBrep* w = copyOf(get(h));
    SmTArray<SmFace*> fs; faces(w, fs);
    const double a = std::fabs(d);
    // The kernel drops as "excess" any face nearer the source than 0.95 of its one distance: that one is the smallest asked,
    // and every face then carries its own.
    double base = a; for (double x : by) base = std::min(base, std::fabs(x));
    if (!(base > 0)) { delete w; refuse("krn.err.bad_size", "offset_faces"); }
    PerFaceGeometry geo(base, w->GetTolerance());
    for (ULONG i = 0; i < fs.GetSize(); i++) geo.own[fs[i]->GetSurface()] = a;
    for (size_t k = 0; k < at.size(); k++) {
      if (!(at[k] >= 0) || at[k] >= fs.GetSize() || at[k] != std::floor(at[k]) || !std::isfinite(by[k])) { delete w; refuse("krn.err.bad_face", "offset_faces"); }
      geo.own[fs[(ULONG)at[k]]->GetSurface()] = by[k];
    }
    SmBrep* r = nullptr; SmStatus s;
    {
      SmOffsetExecutive ex(ctx(), SM_OO_SOLID_OFFSET, geo, w);
      if (d < 0) ex.SetInset(TRUE);
      ex.SetExtendConvexEdges(TRUE);
      ex.SetMergeResults(TRUE);
      s = ex.DoSolidOffset(r);
      // (what the executive still holds of its own offset body after a failure, its destructor deletes: deleting it here as
      // well freed it twice, which trapped the release build on the next call through it)
    }
    if (r != w) delete w;
    if (s != SM_SUCCESS || !r) throw Fail{ "krn.err.offset_failed", (long)s, "offset_faces" };
    return solidOut(r, tag);
  });
}

/// The whole solid offset by d (+ outward, − inward). extended: convex gaps closed by extending the faces (sharp), else by the
/// kernel's round faces (every point within |d|). The source is not changed (the kernel may edit it, so it is given a copy).
std::string opOffsetBrep(int h, double d, bool extended, std::string tag) {
  return runJson([&] {
    if (!(d != 0) || !std::isfinite(d)) refuse("krn.err.bad_size", "offset");
    SmBrep* w = copyOf(get(h)); SmBrep* r = nullptr;
    SmApiStatus s = SmApiOffsetBrepFull(w, d, extended ? TRUE : FALSE, TRUE, r);
    if (r != w) delete w;
    if (s != SM_SUCCESS || !r) throw Fail{ "krn.err.offset_failed", (long)s, "offset_brep" };
    // The offset of a B-spline face comes back as an implicit offset surface, which nothing after this reads (no mesh, no
    // record). The kernel's own shell replaces those with its B-spline approximation before it hands its result out
    // (SmOffsetExecutive::ShellBrep); its plain offset does not, so the same step is taken here, held a hundred times tighter
    // than the body's tolerance. The engine checks the result against the source whichever way.
    if (SmOffsetExecutive::ReplaceImplicitOffsets(r, std::min((double)r->GetTolerance(), 1e-7 * std::max(1.0, std::fabs(d)))) != SM_SUCCESS) { delete r; throw Fail{ "krn.err.offset_failed", 0, "offset_surfaces" }; }
    return solidOut(r, tag);
  });
}

/// The faces `idx` of a solid (one whole shell of it) as a solid of their own, copied inside the kernel so that every face
/// keeps its own surface (a turned face stays a surface of revolution, which the kernel offsets as one; written out and read
/// back it would be a B-spline). The kernel orients what it stitches: the shell of a void comes out as the solid that fills it.
std::string opShellBody(int h, val faceIdx) {
  return runJson([&] {
    SmBrep* src = copyOf(get(h));
    SmBrep* t = new (ctx()) SmBrep(); t->SetTolerance(src->GetTolerance());
    struct Clean { SmBrep*& a; SmBrep*& b; ~Clean() { delete a; delete b; } } clean{ src, t };
    SmTArray<SmFace*> fs; faces(src, fs);
    SmTArray<SmFace*> some, made; std::set<ULONG> seen;
    for (double d : nums(faceIdx, "shell_body")) {
      if (!(d >= 0) || d != std::floor(d) || d >= fs.GetSize() || !seen.insert((ULONG)d).second) refuse("krn.err.bad_face", "shell_body");
      some.Add(fs[(ULONG)d]);
    }
    if (!some.GetSize()) refuse("krn.err.bad_face", "shell_body");
    if (src->CopyFaces(some, t, &made) != SM_SUCCESS) throw Fail{ "krn.err.offset_failed", 0, "shell_copy" };
    if (t->StitchAndOrient() != SM_SUCCESS) throw Fail{ "krn.err.offset_failed", 0, "shell_stitch" };
    SmBoolean solid = FALSE;
    if (SmApiBrepIsManifoldSolid(t, solid) != SM_SUCCESS || solid != TRUE) refuse("krn.err.not_solid", "shell_body");
    SmBrep* out = t; t = nullptr;
    return solidJson(put(out));
  });
}

/// A sheet (open body) given a thickness: offset by d (the sign picks the side of the face normals) and closed with side walls.
std::string opThickenSheet(int h, double d, bool extended, std::string tag) {
  return runJson([&] {
    if (!(d != 0) || !std::isfinite(d)) refuse("krn.err.bad_size", "thicken");
    SmTArray<const SmFace*> none; SmBrep* r = nullptr; SmBrep* w = sided(h, d);
    SmApiStatus s = SmApiShellBrepFull(w, std::fabs(d), extended ? TRUE : FALSE, TRUE, TRUE, none, r);
    delete w;
    if (s != SM_SUCCESS || !r) throw Fail{ "krn.err.thicken_failed", (long)s, "shell_brep_sheet" };
    return solidOut(r, tag);
  });
}

/// A sheet (or solid) offset by d as it is: the surfaces only, no side walls (the middle step of a both-sides thicken).
std::string opOffsetSheet(int h, double d, bool extended, std::string tag) {
  return runJson([&] {
    if (!(d != 0) || !std::isfinite(d)) refuse("krn.err.bad_size", "offset");
    SmTArray<const SmFace*> none; SmBrep* r = nullptr; SmBrep* w = sided(h, d);
    SmApiStatus s = SmApiShellBrepFull(w, std::fabs(d), extended ? TRUE : FALSE, TRUE, FALSE, none, r);
    delete w;
    if (s != SM_SUCCESS || !r) throw Fail{ "krn.err.offset_failed", (long)s, "offset_sheet" };
    try { nameFresh(r, tag, "off"); canon(r); } catch (...) { delete r; throw; }
    return solidJson(put(r));
  });
}

std::string opSheetExtrude(val curves, val dir, double dist, std::string tag) {
  return runJson([&] {
    Curves cs; curvesFrom(curves, cs);
    V3 d = unit(vec3(dir, "sheet_extrude"));
    if (!(dist > 0)) refuse("krn.err.bad_size", "sheet_extrude");
    SmBrep* b = nullptr;
    check(SmApiCreateLinearSweep(cs.a, sm(d), dist, FALSE, b), "linear_sweep", "krn.err.extrude_failed");
    if (!b) refuse("krn.err.extrude_failed", "linear_sweep");
    return sheetDone(b, tag);
  });
}

std::string opSheetRevolve(val curves, val base, val axis, double angle, std::string tag) {
  return runJson([&] {
    Curves cs; curvesFrom(curves, cs);
    V3 o = vec3(base, "sheet_revolve"), z = unit(vec3(axis, "sheet_revolve"));
    if (!(angle > 0) || angle > 2 * PI * (1 + 1e-12)) refuse("krn.err.bad_size", "sheet_revolve");
    SmBrep* b = nullptr;
    check(SmApiCreateRotationalSweep(cs.a, sm(o), sm(z), angle >= 2 * PI * (1 - 1e-12) ? 360.0 : angle * DEG, FALSE, b), "rotational_sweep", "krn.err.revolve_failed");
    if (!b) refuse("krn.err.revolve_failed", "rotational_sweep");
    return sheetDone(b, tag);
  });
}

/// Flat faces from closed planar loops (loops inside another become its holes).
std::string opSheetPlanar(val curves, std::string tag) {
  return runJson([&] {
    Curves cs; curvesFrom(curves, cs);
    SmBrep* b = nullptr;
    SmApiStatus s = SmApiCreatePlanarFaces(cs.a, b);
    if (s != SM_SUCCESS || !b) throw Fail{ "krn.err.failed", (long)s, "planar_faces" };
    cs.a.ReSet();                                       // consumed by the new faces
    return sheetDone(b, tag);
  });
}

/// Several sheets made one: merged into one body and stitched along the edges they share.
std::string opSheetSew(val handles, std::string tag) {
  return runJson([&] {
    std::vector<double> hs = nums(handles, "sew");
    if (hs.size() < 2) refuse("krn.err.bad_size", "sew");
    SmTArray<SmBrep*> list;
    for (double x : hs) list.Add(copyOf(get((int)x)));
    SmBrep* r = nullptr;
    SmApiStatus s = SmApiMergeBreps(list, SM_BO_MERGE, r);
    if (s != SM_SUCCESS || !r) throw Fail{ "krn.err.failed", (long)s, "merge_sheets" };
    SmBoolean wellFormed = FALSE; ULONG n = 0; double vg = 0, eg = 0;
    s = SmApiStitchIntoShell(r, wellFormed, 1e-6 * sizeOfB(r), n, vg, eg);
    if (s != SM_SUCCESS) { delete r; throw Fail{ "krn.err.failed", (long)s, "stitch_sheets" }; }
    SmTArray<SmFace*> fs, flipped; faces(r, fs);
    s = SmApiUnifyNormals(r, fs[0], 8, flipped);
    if (s != SM_SUCCESS) { delete r; throw Fail{ "krn.err.failed", (long)s, "unify_normals" }; }
    return sheetDone(r, tag);
  });
}

}   // namespace krn

EMSCRIPTEN_BINDINGS(cadcraft_smlib_offset) {
  using namespace emscripten;
  function("offsetBrep", &krn::opOffsetBrep);
  function("shellBody", &krn::opShellBody);
  function("offsetWall", &krn::opOffsetWall);
  function("facesDistance", &krn::opFacesDistance);
  function("thickenSheet", &krn::opThickenSheet);
  function("offsetSheet", &krn::opOffsetSheet);
  function("sheetExtrude", &krn::opSheetExtrude);
  function("sheetRevolve", &krn::opSheetRevolve);
  function("sheetPlanar", &krn::opSheetPlanar);
  function("sheetSew", &krn::opSheetSew);
}

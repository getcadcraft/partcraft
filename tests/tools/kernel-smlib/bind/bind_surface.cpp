// SPDX-License-Identifier: Apache-2.0
// bind_surface.cpp — CadCraft's binding to SMLib's free-form surface calls: solids from faces the caller describes (B-spline and
// Bezier patches, ruled, Coons, planar, extruded and revolved faces), the screw sweep of a planar profile, and the helix and
// interpolating curves. Ours (Apache-2.0).
//
// A face is plain data (curves as in bind_make.cpp):
//   { k: 'bspline', degU, degV, knotsU, knotsV, cps: [[[x, y, z]]] (cps[i][j], i along u), w?: [[w]], domain?: [u0, u1, v0, v1] }
//   { k: 'ruled', a: curve, b: curve }          either curve may be a point (a degree-1 spline with equal control points)
//   { k: 'coons', curves: [c0, c1, d0, d1] }    c0 = S(u,0), c1 = S(u,1), d0 = S(0,v), d1 = S(1,v); non-rational (SMLib)
//   { k: 'planar', loops: [[curve]] }           the outer loop first
//   { k: 'extrude', curve, vector }             { k: 'revolve', curve, base, axis, angle }
// The faces are built by SMLib, merged and stitched by SMLib, and the result is refused unless SMLib calls it a manifold solid.

#include "smlib_bind.h"

#include <SmPrimitiveCreation.h>
#include <SmShell.h>

#include <algorithm>
#include <unordered_map>

namespace krn {

namespace {

const double TAU = 2 * PI;

struct Sheets {
  SmTArray<SmBrep*> a;
  ~Sheets() { for (ULONG i = 0; i < a.GetSize(); i++) delete a[i]; }
};

SmBSplineCurve* spline(SmCurve* c, const char* where) {
  if (!c->IsKindOf(SmBSplineCurve_TYPE)) { delete c; refuse("krn.err.bad_curve", where); }
  return (SmBSplineCurve*)c;
}

/// One face around a surface (consumed) over `domain`, in a Brep of its own.
SmBrep* sheetOf(SmSurface* s, const SmExtent2d& domain) {
  SmBrep* b = new (ctx()) SmBrep();
  SmFace* f = nullptr;
  SmStatus st = b->CreateFaceFromSurface(s, domain, f);
  if (st != SM_SUCCESS || !f) { delete b; throw Fail{ "krn.err.surface", (long)st, "face_from_surface" }; }
  return b;
}

SmBSplineSurface* patch(ULONG degU, ULONG degV, const std::vector<double>& ku, const std::vector<double>& kv,
                        const std::vector<V3>& cps, const std::vector<double>& w, size_t nu, size_t nv) {
  if (degU < 1 || degV < 1 || degU > 17 || degV > 17 || nu < degU + 1 || nv < degV + 1 || cps.size() != nu * nv ||
      ku.size() != nu + degU + 1 || kv.size() != nv + degV + 1 || (!w.empty() && w.size() != nu * nv)) refuse("krn.err.bad_surface", "bspline");
  SmTArray<SmPoint3d> pts; for (const V3& p : cps) pts.Add(sm(p));
  SmTArray<double> uu, vv, ww; SmTArray<ULONG> mu, mv;
  auto knots = [](const std::vector<double>& k, SmTArray<double>& u, SmTArray<ULONG>& m) {
    for (size_t i = 0; i < k.size(); i++) {
      if (i && k[i] < k[i - 1]) refuse("krn.err.bad_surface", "knots");
      if (i && k[i] == k[i - 1]) m[m.GetSize() - 1]++; else { u.Add(k[i]); m.Add(1); }
    }
  };
  knots(ku, uu, mu); knots(kv, vv, mv);
  for (double x : w) { if (!(x > 0)) refuse("krn.err.bad_surface", "weights"); ww.Add(x); }
  SmBSplineSurface* s = nullptr;
  SmStatus st = SmBSplineSurface::CreateCanonical(ctx(), degU, degV, pts, SM_SF_UNSPECIFIED, mu, mv, uu, vv, SM_KT_UNSPECIFIED,
                                                  w.empty() ? nullptr : &ww, nullptr, s);
  if (st != SM_SUCCESS || !s) throw Fail{ "krn.err.surface", (long)st, "bspline" };
  return s;
}

SmBrep* planarSheet(SmTArray<SmCurve*>& curves) {   // curves consumed by the kernel when it succeeds
  SmBrep* b = new (ctx()) SmBrep();
  SmTArray<SmFace*> made;
  SmStatus st = b->CreatePlanarFacesWith3DCurves(nullptr, curves, 1e-7, made);
  if (st != SM_SUCCESS || made.GetSize() != 1) { delete b; throw Fail{ "krn.err.surface", (long)st, "planar" }; }
  return b;
}

struct Spl { ULONG deg; std::vector<double> knots, w; std::vector<V3> cps; };
Spl dataOf(const SmBSplineCurve* c) {
  ULONG dim = 0, deg = 0; SmTArray<SmPoint3d> p; SmBSplineCurveForm form; SmTArray<ULONG> m; SmTArray<double> u, w; SmKnotType kt;
  check(c->GetCanonical(dim, deg, p, form, m, u, kt, w), "curve_data");
  Spl s; s.deg = deg;
  for (ULONG i = 0; i < p.GetSize(); i++) s.cps.push_back(from(p[i]));
  for (ULONG i = 0; i < u.GetSize(); i++) for (ULONG k = 0; k < m[i]; k++) s.knots.push_back(u[i]);
  for (ULONG i = 0; i < w.GetSize(); i++) s.w.push_back(w[i]);
  return s;
}
void curveJson(Json& j, const Spl& s) {
  j.raw("{").key("kind").str("nurbs").comma().key("degree").i(s.deg).comma().key("knots").raw("[");
  for (size_t i = 0; i < s.knots.size(); i++) { if (i) j.comma(); j.n(s.knots[i]); }
  j.raw("],").key("cps").raw("[");
  for (size_t i = 0; i < s.cps.size(); i++) { if (i) j.comma(); j.v3(s.cps[i]); }
  j.raw("]");
  if (!s.w.empty()) { j.comma().key("w").raw("["); for (size_t i = 0; i < s.w.size(); i++) { if (i) j.comma(); j.n(s.w[i]); } j.raw("]"); }
  j.raw("}");
}

/// SMLib's helix (radius r0 → r1, linear in height) as spline data. SMLib fits about 64 points a turn whatever tolerance is asked
/// and caps the total, so a long helix is asked for one quarter turn at a time (each piece turned and lifted into place by its
/// own frame) and the pieces are joined; the result is then sampled against the true helix and refused if it misses `tol`.
Spl helixData(V3 o, V3 x, V3 z, double height, double r0, double r1, double turns, bool right, double tol) {
  V3 y = cross(z, x);
  const double hand = right ? 1.0 : -1.0;
  const int n = std::max(1, (int)std::ceil(turns * 4 - 1e-9));
  if (n > 1200) refuse("krn.err.bad_size", "helix_turns");
  Spl all; all.deg = 0; bool rational = false;
  for (int k = 0; k < n; k++) {
    const double t0 = k * 0.25, t1 = std::min(turns, (k + 1) * 0.25), h0 = height * t0 / turns, h1 = height * t1 / turns, a = hand * TAU * t0;
    V3 xk = x * std::cos(a) + y * std::sin(a);
    SmAxis2Placement frame(sm(o + z * h0), sm(xk), sm(cross(z, xk)));
    SmBSplineCurve* c = nullptr;
    SmStatus st = SmBSplineCurve::CreateHelixSegment(ctx(), frame, h1 - h0, r0 + (r1 - r0) * t0 / turns, r0 + (r1 - r0) * t1 / turns,
                                                     t1 - t0, right ? TRUE : FALSE, SmApproxTol3d(tol), c);
    if (st != SM_SUCCESS || !c) throw Fail{ "krn.err.helix", (long)st, "helix" };
    Spl s = dataOf(c);
    // sampled: every point of the piece against the true helix at its own height
    const SmExtent1d iv = c->GetNaturalInterval();
    double worst = 0;
    for (int q = 0; q <= 400; q++) {
      SmPoint3d p;
      if (c->EvaluatePoint(iv.GetMin() + (iv.GetMax() - iv.GetMin()) * q / 400.0, p) != SM_SUCCESS) { delete c; refuse("krn.err.helix", "evaluate"); }
      V3 d = from(p) - o; const double up = dot(d, z), turn = up / height * turns, r = r0 + (r1 - r0) * turn / turns, ang = hand * TAU * turn;
      worst = std::max(worst, len(d - z * up - (x * std::cos(ang) + y * std::sin(ang)) * r));
    }
    delete c;
    if (!(worst <= tol)) { char b[64]; snprintf(b, sizeof b, "helix: off %.3g, asked %.3g", worst, tol); throw Fail{ "krn.err.helix_inexact", 0, b }; }
    if (!k) { all = s; all.knots.clear(); all.cps.clear(); all.w.clear(); rational = !s.w.empty(); }
    else if (s.deg != all.deg || rational != !s.w.empty()) refuse("krn.err.helix", "pieces");
    // join: knots of piece k run on from the last; the shared end point is kept once
    const double from0 = s.knots.front(), span = s.knots.back() - from0;
    for (size_t i = k ? s.deg + 1 : 0; i < s.knots.size() - (k + 1 < n ? 1 : 0); i++) all.knots.push_back(k + (s.knots[i] - from0) / span);
    for (size_t i = k ? 1 : 0; i < s.cps.size(); i++) { all.cps.push_back(s.cps[i]); if (rational) all.w.push_back(s.w[i]); }
  }
  return all;
}

std::vector<double> flat(const val& rows, std::vector<V3>* pts, size_t& nu, size_t& nv) {
  std::vector<double> w;
  if (!rows.isArray()) refuse("krn.err.bad_surface", "net");
  nu = rows["length"].as<unsigned>();
  for (size_t i = 0; i < nu; i++) {
    val row = rows[(unsigned)i];
    if (!row.isArray()) refuse("krn.err.bad_surface", "net");
    size_t m = row["length"].as<unsigned>();
    if (i && m != nv) refuse("krn.err.bad_surface", "net");
    nv = m;
    for (size_t k = 0; k < m; k++) if (pts) pts->push_back(vec3(row[(unsigned)k], "net")); else w.push_back(num(row[(unsigned)k], "net"));
  }
  return w;
}

SmBrep* sheetFrom(const val& f) {
  val kv = f["k"]; if (!kv.isString()) refuse("krn.err.bad_surface", "face");
  std::string k = kv.as<std::string>();
  if (k == "bspline") {
    std::vector<V3> cps; size_t nu = 0, nv = 0, wu = 0, wv = 0;
    flat(f["cps"], &cps, nu, nv);
    std::vector<double> w;
    if (has(f, "w")) { w = flat(f["w"], nullptr, wu, wv); if (wu != nu || wv != nv) refuse("krn.err.bad_surface", "weights"); }
    SmBSplineSurface* s = patch((ULONG)num(f["degU"], "degU"), (ULONG)num(f["degV"], "degV"), nums(f["knotsU"], "knotsU"), nums(f["knotsV"], "knotsV"), cps, w, nu, nv);
    SmExtent2d dom = s->GetNaturalUVDomain();
    if (has(f, "domain")) {
      std::vector<double> d = nums(f["domain"], "domain");
      if (d.size() != 4 || !(d[1] > d[0]) || !(d[3] > d[2]) || d[0] < dom.GetMin().x || d[1] > dom.GetMax().x || d[2] < dom.GetMin().y || d[3] > dom.GetMax().y) { delete s; refuse("krn.err.bad_surface", "domain"); }
      dom = SmExtent2d(d[0], d[2], d[1], d[3]);
    }
    return sheetOf(s, dom);
  }
  if (k == "ruled") {
    SmBSplineCurve* a = spline(curveFrom(f["a"]), "ruled");
    SmBSplineCurve* b = nullptr;
    try { b = spline(curveFrom(f["b"]), "ruled"); } catch (...) { delete a; throw; }
    SmBSplineSurface* s = nullptr;
    SmStatus st = SmBSplineSurface::CreateRuledSurface(ctx(), *a, *b, SM_SP_V, s);
    delete a; delete b;
    if (st != SM_SUCCESS || !s) throw Fail{ "krn.err.surface", (long)st, "ruled" };
    return sheetOf(s, s->GetNaturalUVDomain());
  }
  if (k == "coons") {
    val cs = f["curves"]; if (!cs.isArray() || cs["length"].as<unsigned>() != 4) refuse("krn.err.bad_surface", "coons");
    Curves held; SmTArray<SmBSplineCurve*> bound, none;
    for (unsigned i : { 2u, 3u, 0u, 1u }) {                              // SMLib's order: left, right, bottom, top
      SmCurve* c = curveFrom(cs[i]); held.a.Add(c);
      if (!c->IsKindOf(SmBSplineCurve_TYPE)) refuse("krn.err.bad_curve", "coons");
      Spl s = dataOf((SmBSplineCurve*)c);
      if (!s.w.empty()) refuse("krn.err.surface", "coons_rational");
      // one parameter range for all four: the same curve, its knots mapped onto [0, 1]
      double a = s.knots.front(), e = s.knots.back();
      SmTArray<SmPoint3d> pts; for (const V3& p : s.cps) pts.Add(sm(p));
      SmTArray<double> uk; SmTArray<ULONG> m;
      for (size_t q = 0; q < s.knots.size(); q++) { double x = (s.knots[q] - a) / (e - a); if (q && s.knots[q] == s.knots[q - 1]) m[m.GetSize() - 1]++; else { uk.Add(x); m.Add(1); } }
      SmBSplineCurve* r = nullptr;
      check(SmApiCreateCanonicalCurve(pts, uk, m, nullptr, s.deg, SM_CF_UNSPECIFIED, r), "coons_curve");
      held.a.Add(r); bound.Add(r);
    }
    SmBSplineSurface* s = nullptr;
    SmStatus st = SmBSplineSurface::CreateCoonsPatch(ctx(), 1e-7, TRUE, bound, none, s);
    if (st != SM_SUCCESS || !s) throw Fail{ "krn.err.surface", (long)st, "coons" };
    return sheetOf(s, s->GetNaturalUVDomain());
  }
  if (k == "planar") {
    val loops = f["loops"]; if (!loops.isArray() || !loops["length"].as<unsigned>()) refuse("krn.err.bad_surface", "planar");
    SmTArray<SmCurve*> all;
    try { for (unsigned i = 0; i < loops["length"].as<unsigned>(); i++) { Curves c; curvesFrom(loops[i], c); all.Append(c.a); c.a.RemoveAll(); } return planarSheet(all); }
    catch (...) { for (ULONG i = 0; i < all.GetSize(); i++) delete all[i]; throw; }
  }
  if (k == "extrude") {
    V3 v = vec3(f["vector"], "extrude");
    SmBSplineCurve* c = spline(curveFrom(f["curve"]), "extrude");
    SmSurface* s = nullptr;
    SmApiStatus st = SmApiCreateExtrude(c, sm(v), s);
    delete c;
    if (st != SM_SUCCESS || !s) throw Fail{ "krn.err.surface", (long)st, "extrude" };
    return sheetOf(s, s->GetNaturalUVDomain());
  }
  if (k == "revolve") {
    V3 o = vec3(f["base"], "revolve"), z = unit(vec3(f["axis"], "revolve"));
    double angle = num(f["angle"], "revolve");
    if (!(angle > 0) || angle > TAU * (1 + 1e-12)) refuse("krn.err.bad_size", "revolve");
    SmBSplineCurve* c = spline(curveFrom(f["curve"]), "revolve");
    SmBSplineSurface* s = nullptr;
    SmStatus st = SmBSplineSurface::CreateSurfOfRevolution(ctx(), c, sm(o), sm(z), std::min(360.0, angle * DEG), s);
    delete c;
    if (st != SM_SUCCESS || !s) throw Fail{ "krn.err.surface", (long)st, "revolve" };
    return sheetOf(s, s->GetNaturalUVDomain());
  }
  refuse("krn.err.bad_surface", "kind");
}

/// The sheets (consumed) merged, stitched, checked to be a manifold solid with its normals outward; faces named `<tag>.f:<i>`.
std::string sewn(Sheets& sh, const std::vector<std::string>& names) {
  for (ULONG i = 0; i < sh.a.GetSize(); i++) { SmTArray<SmFace*> fs; faces(sh.a[i], fs); for (ULONG k = 0; k < fs.GetSize(); k++) setName(fs[k], names[i]); }
  SmBrep* body = nullptr;
  if (sh.a.GetSize() == 1) { body = sh.a[0]; sh.a.RemoveAll(); }
  else {
    SmApiStatus st = SmApiMergeBreps(sh.a, SM_BO_MERGE, body);
    if (st != SM_SUCCESS || !body) throw Fail{ "krn.err.sew", (long)st, "merge" };
    sh.a.RemoveAll();                                                        // consumed by the merge
  }
  try {
    SmBoolean solid = FALSE; ULONG stitched = 0; double vg = 0, eg = 0;
    SmApiStatus st = SmApiStitchIntoSolid(body, solid, stitched, vg, eg);
    if (st != SM_SUCCESS) throw Fail{ "krn.err.sew", (long)st, "stitch" };
    SmBoolean ok = FALSE; SmApiBrepIsManifoldSolid(body, ok);
    if (ok != TRUE) {
      SmTArray<SmEdge*> es; SmApiGetEdges(body, es); long open = 0; for (ULONG i = 0; i < es.GetSize(); i++) if (es[i]->IsLamina() == TRUE) open++;
      throw Fail{ "krn.err.sew_open", 0, "sew: " + std::to_string(open) + " open edges of " + std::to_string(es.GetSize()) };
    }
    SmBoolean maybeOpen = FALSE;
    SmStatus os = body->OrientTrimmedSurfaces(TRUE, maybeOpen, FALSE);
    if (os != SM_SUCCESS || maybeOpen == TRUE) throw Fail{ "krn.err.sew", (long)os, "orient" };
    canon(body);
  } catch (...) { delete body; throw; }
  return solidJson(put(body));
}

}   // namespace

// ------------------------------------------------------------------------------------------------ for bind_sweep.cpp
SmBrep* sweepSheetOf(SmSurface* s, const SmExtent2d& domain) { return sheetOf(s, domain); }
SmBSplineSurface* sweepNet(const std::vector<double>& ku, const std::vector<double>& kv, const std::vector<V3>& cps, size_t nu, size_t nv) {
  return patch(3, 3, ku, kv, cps, std::vector<double>(), nu, nv);
}
std::string sweepSewn(SmTArray<SmBrep*>& sheets, const std::vector<std::string>& names) {
  Sheets sh; sh.a.Append(sheets); sheets.RemoveAll();
  return sewn(sh, names);
}
/// The unit helix (radius 1 about z from o, starting on x, rising `height` over `angle` radians) as a clamped cubic spline with
/// uniform knots through `n`+1 exact points with the exact end derivatives: the parameter is linear in the angle, and the curve is
/// off the true helix by less than 5/384 (angle/n)^4.
Spl sweepHelix(V3 o, V3 x, V3 z, double angle, double height) {
  const V3 y = cross(z, x);
  const int n = std::max(8, (int)std::ceil(std::fabs(angle) / (PI / 128)));
  if (n > 20000) refuse("krn.err.bad_size", "solid_sweep_turns");
  const double h = angle / n;
  auto at = [&](double a) { return o + x * std::cos(a) + y * std::sin(a) + z * (height * a / angle); };   // angle < 0: a left hand
  auto der = [&](double a) { return y * std::cos(a) - x * std::sin(a) + z * (height / angle); };
  // control points d[0 … n+2]; d0 and d[n+2] are the ends, d1 and d[n+1] from the end derivatives; then a tridiagonal system
  std::vector<V3> d(n + 3);
  d[0] = at(0); d[n + 2] = at(angle);
  d[1] = d[0] + der(0) * (h / 3); d[n + 1] = d[n + 2] - der(angle) * (h / 3);
  // at knot i (1 … n-1): a d[i] + b d[i+1] + c d[i+2] = point; on a clamped uniform cubic the first and last spans differ
  std::vector<double> A(n - 1), B(n - 1), C(n - 1); std::vector<V3> R(n - 1);
  for (int i = 1; i < n; i++) {
    double a = 1.0 / 6, b = 4.0 / 6, c = 1.0 / 6;
    if (n >= 4 && i == 1) { a = 1.0 / 4; b = 7.0 / 12; c = 1.0 / 6; }
    if (n >= 4 && i == n - 1) { a = 1.0 / 6; b = 7.0 / 12; c = 1.0 / 4; }
    A[i - 1] = a; B[i - 1] = b; C[i - 1] = c; R[i - 1] = at(h * i);
  }
  R[0] = R[0] - d[1] * A[0]; R[n - 2] = R[n - 2] - d[n + 1] * C[n - 2];
  for (int i = 1; i < n - 1; i++) { const double m = A[i] / B[i - 1]; B[i] -= m * C[i - 1]; R[i] = R[i] - R[i - 1] * m; }
  d[n] = R[n - 2] * (1 / B[n - 2]);
  for (int i = n - 3; i >= 0; i--) d[i + 2] = (R[i] - d[i + 3] * C[i]) * (1 / B[i]);
  Spl s; s.deg = 3; s.cps = d;
  for (int k = 0; k < 4; k++) s.knots.push_back(0);
  for (int k = 1; k < n; k++) s.knots.push_back(k);
  for (int k = 0; k < 4; k++) s.knots.push_back(n);
  return s;
}

/// The surface a curve sweeps: slid by `u` (angle 0), turned by `angle` about (o, z) (no advance), or screwed (turned while
/// advancing by u, along z), the screw being the curve times SMLib's own helix of radius 1 within `tol` (as opScrew).
SmSurface* sweepCarried(SmBSplineCurve* c, V3 o, V3 z, double angle, V3 u, double tol) {
  if (angle == 0) {
    SmSurface* s = nullptr;
    SmApiStatus st = SmApiCreateExtrude(c, sm(u), s);
    if (st != SM_SUCCESS || !s) throw Fail{ "krn.err.sweep_solid", (long)st, "extrude" };
    return s;
  }
  const double up = dot(u, z);
  if (std::fabs(up) <= 1e-14) {
    SmBSplineSurface* s = nullptr;
    SmStatus st = SmBSplineSurface::CreateSurfOfRevolution(ctx(), c, sm(o), sm(z), std::min(360.0, angle * DEG), s);
    if (st != SM_SUCCESS || !s) throw Fail{ "krn.err.sweep_solid", (long)st, "revolve" };
    return s;
  }
  const Spl sp = dataOf(c);
  double rmax = 0;
  for (const V3& p : sp.cps) { V3 q = p - o; rmax = std::max(rmax, len(q - z * dot(q, z))); }
  V3 zz = up > 0 ? z : z * -1.0, x = perp(zz), y = cross(zz, x);
  // about zz the turn is right-handed when the advance runs along z, else left-handed
  const Spl hs = sweepHelix(o, x, zz, up > 0 ? angle : -angle, std::fabs(up));
  std::vector<V3> net; std::vector<double> w;
  for (size_t i = 0; i < sp.cps.size(); i++) for (size_t j = 0; j < hs.cps.size(); j++) {
    V3 q = sp.cps[i] - o, k = hs.cps[j] - o;
    const double px = dot(q, x), py = dot(q, y), pz = dot(q, zz), cs = dot(k, x), sn = dot(k, y), h = dot(k, zz);
    net.push_back(o + x * (px * cs - py * sn) + y * (px * sn + py * cs) + zz * (pz + h));
    if (!sp.w.empty() || !hs.w.empty()) w.push_back((sp.w.empty() ? 1.0 : sp.w[i]) * (hs.w.empty() ? 1.0 : hs.w[j]));
  }
  return patch(sp.deg, hs.deg, sp.knots, hs.knots, net, w, sp.cps.size(), hs.cps.size());
}

/// A solid whose boundary is the given faces.
std::string opSew(val list, std::string tag) {
  return runJson([&] {
    if (!list.isArray() || !list["length"].as<unsigned>()) refuse("krn.err.bad_surface", "faces");
    Sheets sh; std::vector<std::string> names;
    for (unsigned i = 0; i < list["length"].as<unsigned>(); i++) { sh.a.Add(sheetFrom(list[i])); names.push_back(tagOf(tag, "f:" + std::to_string(i))); }
    return sewn(sh, names);
  });
}

/// The boundary curves of one face, as spline data: what a neighbouring wall is built on.
std::string opFaceCurves(val face) {
  return runJson([&] {
    Sheets sh; sh.a.Add(sheetFrom(face));
    SmTArray<SmEdge*> es; SmApiGetEdges(sh.a[0], es);
    Json j; j.key("curves").raw("[");
    for (ULONG i = 0; i < es.GetSize(); i++) {
      SmBSplineCurve* c = nullptr;
      SmCurve* e = es[i]->GetCurve();
      SmExtent1d iv = es[i]->GetInterval();
      if (!e->IsKindOf(SmBSplineCurve_TYPE)) refuse("krn.err.surface", "edge_curve");
      SmCurve* copy = nullptr; check(e->Copy(ctx(), copy), "edge_curve");
      c = (SmBSplineCurve*)copy;
      SmStatus st = c->Trim(iv);
      Spl s;
      if (st == SM_SUCCESS) s = dataOf(c);
      delete c;
      if (st != SM_SUCCESS) throw Fail{ "krn.err.surface", (long)st, "edge_trim" };
      if (i) j.comma();
      curveJson(j, s);
    }
    j.raw("]");
    return j.s;
  });
}

/// A helix (radius r0 → r1, linear in height) about the frame's z, starting on its x axis, within `tol` of the true curve.
std::string opHelix(val base, val xdir, val axis, double height, double r0, double r1, double turns, bool right, double tol) {
  return runJson([&] {
    V3 o = vec3(base, "helix"), x = unit(vec3(xdir, "helix")), z = unit(vec3(axis, "helix"));
    if (std::fabs(dot(x, z)) > 1e-9) refuse("krn.err.frame", "helix");
    if (!(height > 0) || !(r0 >= 0) || !(r1 >= 0) || !(turns > 0) || !(tol >= 1e-9)) refuse("krn.err.bad_size", "helix");
    Spl s = helixData(o, x, z, height, r0, r1, turns, right, tol);
    Json j; j.key("curve"); curveJson(j, s);
    return j.s;
  });
}

/// The cubic spline SMLib interpolates through the points (at least 4), chord-length parameters.
std::string opInterpolate(val points) {
  return runJson([&] {
    if (!points.isArray() || points["length"].as<unsigned>() < 4) refuse("krn.err.bad_curve", "interpolate");
    SmTArray<SmPoint3d> p; for (unsigned i = 0; i < points["length"].as<unsigned>(); i++) p.Add(sm(vec3(points[i], "interpolate")));
    SmCurve* c = nullptr;
    SmApiStatus st = SmApiCreateCurveInterpPoints(p, c, SM_CP_CHORDLENGTH);
    if (st != SM_SUCCESS || !c) throw Fail{ "krn.err.bad_curve", (long)st, "interpolate" };
    if (!c->IsKindOf(SmBSplineCurve_TYPE)) { delete c; refuse("krn.err.bad_curve", "interpolate"); }
    Spl s = dataOf((SmBSplineCurve*)c); delete c;
    Json j; j.key("curve"); curveJson(j, s);
    return j.s;
  });
}

/// With `endScale` other than 1 the profile's distance from the axis grows linearly to that factor (SMLib's conical helix).
/// A planar profile screwed about an axis: turned by 2π·turns (right-handed about the axis when `right`) while it advances
/// `pitch` along it per turn. Each side face is the profile curve times SMLib's own helix of radius 1 (control point i, j is
/// the profile's control point i carried by the helix's control point j, weights multiplied), so it is off the true screw
/// surface by no more than the helix is off, times the radius; `tol` bounds that. The two ends are planar faces of the profile.
std::string opScrew(val profile, val base, val axis, double pitch, double turns, bool right, double endScale, double tol, std::string tag) {
  return runJson([&] {
    V3 o = vec3(base, "screw"), z = unit(vec3(axis, "screw")), x = perp(z), y = cross(z, x);
    if (!(pitch > 0) || !(turns > 0) || turns > 200 || !(endScale > 0) || !(tol == 0 || tol >= 1e-8)) refuse("krn.err.bad_size", "screw");
    Curves pr; curvesFrom(profile, pr);
    std::vector<Spl> sp;
    double rmax = 0;
    for (ULONG i = 0; i < pr.a.GetSize(); i++) {
      if (!pr.a[i]->IsKindOf(SmBSplineCurve_TYPE)) refuse("krn.err.bad_curve", "screw");
      sp.push_back(dataOf((SmBSplineCurve*)pr.a[i]));
      for (const V3& p : sp.back().cps) { V3 q = p - o; rmax = std::max(rmax, len(q - z * dot(q, z))); }
    }
    if (!(rmax > 0)) refuse("krn.err.bad_size", "screw");
    if (tol == 0) tol = 1e-6 * rmax * std::max(1.0, endScale);
    Spl hs = helixData(o, x, z, pitch * turns, 1.0, endScale, turns, right,
                       tol / rmax);                   // tol 0: one millionth of the radius
    auto carried = [&](V3 p, V3 hp) {                        // p turned and lifted as the helix point hp says
      V3 q = p - o, k = hp - o;
      double px = dot(q, x), py = dot(q, y), pz = dot(q, z), c = dot(k, x), s = dot(k, y), up = dot(k, z);
      return o + x * (px * c - py * s) + y * (px * s + py * c) + z * (pz + up);
    };
    Sheets sh; std::vector<std::string> names;
    for (size_t n = 0; n < sp.size(); n++) {
      const Spl& s = sp[n];
      std::vector<V3> net; std::vector<double> w;
      for (size_t i = 0; i < s.cps.size(); i++) for (size_t j = 0; j < hs.cps.size(); j++) {
        net.push_back(carried(s.cps[i], hs.cps[j]));
        if (!s.w.empty() || !hs.w.empty()) w.push_back((s.w.empty() ? 1.0 : s.w[i]) * (hs.w.empty() ? 1.0 : hs.w[j]));
      }
      SmBSplineSurface* srf = patch(s.deg, hs.deg, s.knots, hs.knots, net, w, s.cps.size(), hs.cps.size());
      sh.a.Add(sheetOf(srf, srf->GetNaturalUVDomain())); names.push_back(tagOf(tag, "side:" + std::to_string(n)));
    }
    for (int end = 0; end < 2; end++) {
      SmTArray<SmCurve*> loop;
      try {
        for (const Spl& s : sp) {
          SmTArray<SmPoint3d> pts; SmTArray<double> u, w; SmTArray<ULONG> m;
          for (const V3& p : s.cps) pts.Add(sm(end ? carried(p, hs.cps.back()) : carried(p, hs.cps.front())));
          for (size_t q = 0; q < s.knots.size(); q++) { if (q && s.knots[q] == s.knots[q - 1]) m[m.GetSize() - 1]++; else { u.Add(s.knots[q]); m.Add(1); } }
          for (double v : s.w) w.Add(v);
          SmBSplineCurve* c = nullptr;
          check(SmApiCreateCanonicalCurve(pts, u, m, s.w.empty() ? nullptr : &w, s.deg, SM_CF_UNSPECIFIED, c), "screw_end");
          loop.Add(c);
        }
        sh.a.Add(planarSheet(loop)); names.push_back(tagOf(tag, end ? "end" : "start"));
      } catch (...) { for (ULONG i = 0; i < loop.GetSize(); i++) delete loop[i]; throw; }
    }
    return sewn(sh, names);
  });
}

// ------------------------------------------------------------------------------------------------ a sweep by frames of its own
namespace {

struct H4 { V3 p; double w; };
inline H4 operator+(H4 a, H4 b) { return { a.p + b.p, a.w + b.w }; }
inline H4 operator-(H4 a, H4 b) { return { a.p - b.p, a.w - b.w }; }
inline H4 operator*(H4 a, double s) { return { a.p * s, a.w * s }; }

/// A spline curve (rational or not) read span by span with two derivatives: at a knot each side has its own.
struct PathEval {
  int deg; std::vector<double> U[3]; std::vector<H4> P[3];
  explicit PathEval(const Spl& s) : deg((int)s.deg) {
    U[0] = s.knots;
    for (size_t i = 0; i < s.cps.size(); i++) { double w = s.w.empty() ? 1.0 : s.w[i]; P[0].push_back({ s.cps[i] * w, w }); }
    for (int d = 1; d <= 2; d++) {                     // the derivative curves' own control points
      int p = deg - d + 1;
      if (p < 1) break;
      for (size_t i = 0; i + 1 < P[d - 1].size(); i++) { double h = U[d - 1][i + p + 1] - U[d - 1][i + 1]; P[d].push_back(h > 0 ? (P[d - 1][i + 1] - P[d - 1][i]) * (p / h) : H4{ { 0, 0, 0 }, 0 }); }
      U[d].assign(U[d - 1].begin() + 1, U[d - 1].end() - 1);
    }
  }
  H4 deBoor(int d, int k, double u) const {            // the piece of span k (of the curve's own knots) at u
    int p = deg - d; k -= d;
    if (p < 0) return { { 0, 0, 0 }, 0 };
    H4 q[18];
    for (int j = 0; j <= p; j++) q[j] = P[d][k - p + j];
    for (int r = 1; r <= p; r++) for (int j = p; j >= r; j--) {
      double a = (u - U[d][k - p + j]) / (U[d][k + 1 + j - r] - U[d][k - p + j]);
      q[j] = q[j - 1] * (1 - a) + q[j] * a;
    }
    return q[p];
  }
  void at(int k, double u, V3& c, V3& c1, V3& c2) const {
    H4 a = deBoor(0, k, u), a1 = deBoor(1, k, u), a2 = deBoor(2, k, u);
    if (!(a.w > 0)) refuse("krn.err.bad_curve", "sweep_path");
    c = a.p * (1 / a.w); c1 = (a1.p - c * a1.w) * (1 / a.w); c2 = (a2.p - c1 * (2 * a1.w) - c * a2.w) * (1 / a.w);
  }
};

/// One station of the path: where, which way, how the frame turns there (per unit of the parameter, from this side).
struct Station { V3 c, c1, t, x, y, wv; double speed, s; };

inline V3 hermite(V3 p0, V3 d0, V3 p1, V3 d1, double h, double f) {
  V3 b1 = p0 + d0 * (h / 3), b2 = p1 - d1 * (h / 3); double g = 1 - f;
  return p0 * (g * g * g) + b1 * (3 * g * g * f) + b2 * (3 * g * f * f) + p1 * (f * f * f);
}

}

/// A profile carried along a free curve by frames of this binding's own, for where SMLib's sweep along a curve is too far from
/// a sweep (it fits, to no tolerance one can set). The profile stays where it is given and rides rigidly with a frame that
/// starts as the path's own at its start and turns only as the tangent turns (rotation minimizing, by double reflection); on a
/// closed path the turn left over after the round is spread evenly along the length, so the surface closes. The surface is a
/// cubic through the true sections with their true rates of change, its stations added until it is within `tol` of the sections
/// everywhere between them (measured, not estimated). Refused (never built wrong): a path with a corner, a path bending tighter
/// than the profile reaches (`sweep_self`), a path passing within twice that reach of itself, an open path whose ends touch.
/// Names as opSweep's: `<tag>.start`, `<tag>.end` (an open path), `<tag>.side#<k>`.
std::string opSweepFramed(val profile, val path, double tol, std::string tag) {
  return runJson([&] {
    Curves pr, pa; curvesFrom(profile, pr); curvesFrom(path, pa);
    if (pa.a.GetSize() != 1 || !pa.a[0]->IsKindOf(SmBSplineCurve_TYPE) || !pr.a.GetSize()) refuse("krn.err.bad_curve", "sweep_framed");
    Spl ps = dataOf((SmBSplineCurve*)pa.a[0]);
    if (ps.deg < 1 || ps.deg > 17) refuse("krn.err.bad_curve", "sweep_framed");
    PathEval E(ps);
    std::vector<Spl> sp;
    for (ULONG i = 0; i < pr.a.GetSize(); i++) {
      if (!pr.a[i]->IsKindOf(SmBSplineCurve_TYPE)) refuse("krn.err.bad_curve", "sweep_framed");
      sp.push_back(dataOf((SmBSplineCurve*)pr.a[i]));
    }
    // the path's spans, and the tangent the same from both sides at every knot between them
    std::vector<int> spans;
    for (int k = (int)ps.deg; k < (int)ps.cps.size(); k++) if (ps.knots[k + 1] > ps.knots[k]) spans.push_back(k);
    if (spans.empty()) refuse("krn.err.bad_curve", "sweep_framed");
    const double ua = ps.knots[spans.front()], ub = ps.knots[spans.back() + 1];
    V3 c0, d0, dd0; E.at(spans.front(), ua, c0, d0, dd0);
    V3 cEnd, dEnd, ddEnd; E.at(spans.back(), ub, cEnd, dEnd, ddEnd);
    for (size_t i = 0; i + 1 < spans.size(); i++) {
      V3 c, l1, l2, r1, r2; double u = ps.knots[spans[i] + 1];
      E.at(spans[i], u, c, l1, l2); E.at(spans[i + 1], u, c, r1, r2);
      if (!(dot(unit(l1), unit(r1)) > 1 - 1e-12)) refuse("krn.err.sweep_corner", "sweep_framed");
    }
    const V3 t0 = unit(d0), x0 = perp(t0), y0 = cross(t0, x0);
    double reach = 0;                                    // how far the profile stands from the path's start
    std::vector<std::vector<V3>> local(sp.size());
    for (size_t n = 0; n < sp.size(); n++) for (const V3& p : sp[n].cps) { V3 q = p - c0; reach = std::max(reach, len(q)); local[n].push_back({ dot(q, x0), dot(q, y0), dot(q, t0) }); }
    if (!(reach > 0)) refuse("krn.err.bad_size", "sweep_framed");
    double size = 0; for (const V3& p : ps.cps) size = std::max(size, len(p - c0));
    if (!(size > 0)) refuse("krn.err.bad_size", "sweep_framed");
    if (!(tol > 0)) tol = 1e-7 * reach;
    if (tol < 1e-10 * (reach + size)) refuse("krn.err.bad_size", "sweep_framed");
    const bool closed = len(cEnd - c0) <= 1e-9 * size;
    if (closed && !(dot(unit(dEnd), t0) > 1 - 1e-10)) refuse("krn.err.sweep_corner", "sweep_framed");
    if (!closed && len(cEnd - c0) < 2 * reach) refuse("krn.err.sweep_self", "sweep_framed");

    // stations: (span, parameter) pairs; between two neighbours the frame goes in M steps of double reflection
    const int M = 8;
    struct Node { int k; double u; };
    std::vector<Node> nodes;
    for (int k : spans) for (int j = 0; j < 2; j++) nodes.push_back({ k, ps.knots[k] + (ps.knots[k + 1] - ps.knots[k]) * j / 2 });
    std::vector<Station> fine;                           // M per interval, both ends of each interval kept (its own side of a knot)
    std::vector<double> errs;
    auto build = [&]() {
      size_t n = nodes.size(); fine.assign(n * (M + 1), Station());
      V3 x = x0, t = t0, c = c0; double s = 0;
      for (size_t i = 0; i < n; i++) {
        double a = nodes[i].u, b = i + 1 < n && nodes[i + 1].k == nodes[i].k ? nodes[i + 1].u : ps.knots[nodes[i].k + 1];
        double prevSpeed = 0;
        for (int j = 0; j <= M; j++) {
          Station& f = fine[i * (M + 1) + j];
          V3 c2; E.at(nodes[i].k, a + (b - a) * j / M, f.c, f.c1, c2);
          f.speed = len(f.c1);
          if (!(f.speed > 1e-12 * size / (ub - ua))) refuse("krn.err.bad_curve", "sweep_path_stops");
          f.t = f.c1 * (1 / f.speed);
          V3 tp = (c2 - f.t * dot(c2, f.t)) * (1 / f.speed);          // dT/du
          if (len(tp) / f.speed * reach >= 1) refuse("krn.err.sweep_self", "sweep_framed");   // bends tighter than the profile reaches
          f.wv = cross(f.t, tp);
          if (i || j) {
            if (j) {                                     // double reflection from the point before (the same point at j = 0)
              V3 v1 = f.c - c; double c1 = dot(v1, v1);
              V3 xl = x - v1 * (2 / c1 * dot(v1, x)), tl = t - v1 * (2 / c1 * dot(v1, t));
              V3 v2 = f.t - tl; double c2n = dot(v2, v2);
              x = c2n > 0 ? xl - v2 * (2 / c2n * dot(v2, xl)) : xl;
            }
            x = unit(x - f.t * dot(x, f.t));
          }
          if (j) s += (b - a) / M * (prevSpeed + f.speed) / 2;        // corrected below by Simpson over pairs
          prevSpeed = f.speed; c = f.c; t = f.t;
          f.x = x; f.y = cross(f.t, x); f.s = s;
        }
        // Simpson for the length over this interval (M even), in place of the trapezoid
        double base = fine[i * (M + 1)].s, acc = 0;
        for (int j = 2; j <= M; j += 2) {
          acc += (b - a) / M / 3 * (fine[i * (M + 1) + j - 2].speed + 4 * fine[i * (M + 1) + j - 1].speed + fine[i * (M + 1) + j].speed);
          fine[i * (M + 1) + j].s = base + acc;
          fine[i * (M + 1) + j - 1].s = (fine[i * (M + 1) + j - 2].s + fine[i * (M + 1) + j].s) / 2 + (b - a) / M / 4 * (fine[i * (M + 1) + j - 2].speed - fine[i * (M + 1) + j].speed);
        }
        s = base + acc;
      }
      const double L = s;
      if (closed) {                                      // the turn left over, spread along the length
        const Station& e = fine.back();
        double alpha = std::atan2(dot(e.x, y0), dot(e.x, x0));
        for (Station& f : fine) {
          double phi = -alpha * f.s / L, cs = std::cos(phi), sn = std::sin(phi);
          V3 x2 = f.x * cs + f.y * sn; f.x = x2; f.y = cross(f.t, x2);
          f.wv = f.wv + f.t * (-alpha * f.speed / L);
        }
      }
      // how far the cubic through two neighbouring stations is from the true section between them, at every step inside
      errs.assign(n, 0);
      for (size_t i = 0; i < n; i++) {
        const Station& A = fine[i * (M + 1)]; const Station& B = fine[i * (M + 1) + M];
        double a = nodes[i].u, b = i + 1 < n && nodes[i + 1].k == nodes[i].k ? nodes[i + 1].u : ps.knots[nodes[i].k + 1], h = b - a;
        for (int j = 1; j < M; j++) {
          const Station& F = fine[i * (M + 1) + j]; double f = (double)j / M;
          double ec = len(hermite(A.c, A.c1, B.c, B.c1, h, f) - F.c);
          double ex = len(hermite(A.x, cross(A.wv, A.x), B.x, cross(B.wv, B.x), h, f) - F.x);
          double ey = len(hermite(A.y, cross(A.wv, A.y), B.y, cross(B.wv, B.y), h, f) - F.y);
          double et = len(hermite(A.t, cross(A.wv, A.t), B.t, cross(B.wv, B.t), h, f) - F.t);
          errs[i] = std::max(errs[i], ec + reach * (ex + ey + et));
        }
      }
      return L;
    };
    double L = 0;
    for (int round = 0;; round++) {
      L = build();
      std::vector<Node> next; bool split = false;
      for (size_t i = 0; i < nodes.size(); i++) {
        next.push_back(nodes[i]);
        if (errs[i] > tol / 2) {
          double b = i + 1 < nodes.size() && nodes[i + 1].k == nodes[i].k ? nodes[i + 1].u : ps.knots[nodes[i].k + 1];
          int parts = errs[i] > 16 * tol ? 4 : 2;        // an error in the fourth power of the step
          for (int q = 1; q < parts; q++) next.push_back({ nodes[i].k, nodes[i].u + (b - nodes[i].u) * q / parts });
          split = true;
        }
      }
      if (!split) break;
      if (round >= 24 || next.size() > 60000) refuse("krn.err.sweep_failed", "sweep_framed_stations");
      nodes.swap(next);
    }
    const size_t n = nodes.size();
    // the pipe does not pass through itself: no two points of the path (every step between stations is looked at) further
    // apart along it than half a turn of the tightest bend allowed are nearer than twice the reach, plus a step's length
    {
      double gap = 0; for (size_t i = 1; i < fine.size(); i++) gap = std::max(gap, fine[i].s - fine[i - 1].s);
      const double near = 2 * reach + gap, far = PI * reach;
      // a grid of cells `near` wide over the stations
      std::unordered_map<long long, std::vector<size_t>> cells;
      auto cell = [&](V3 p, int dx, int dy, int dz) {
        long long a = (long long)std::floor(p.x / near) + dx, b = (long long)std::floor(p.y / near) + dy, c = (long long)std::floor(p.z / near) + dz;
        return (a * 73856093LL) ^ (b * 19349663LL) ^ (c * 83492791LL);
      };
      for (size_t i = 0; i < fine.size(); i++) cells[cell(fine[i].c, 0, 0, 0)].push_back(i);
      for (size_t i = 0; i < fine.size(); i++) {
        const Station& A = fine[i];
        for (int dx = -1; dx <= 1; dx++) for (int dy = -1; dy <= 1; dy++) for (int dz = -1; dz <= 1; dz++) {
          auto it = cells.find(cell(A.c, dx, dy, dz));
          if (it == cells.end()) continue;
          for (size_t j : it->second) {
            if (j <= i) continue;
            const Station& B = fine[j];
            double along = B.s - A.s; if (closed) along = std::min(along, L - along);
            if (along > far && len(B.c - A.c) < near) refuse("krn.err.sweep_self", "sweep_framed");
          }
        }
      }
    }
    // the surfaces: one for a profile curve and a stretch of the path (a closed path in two stretches, so no face meets itself
    // across the join); along the path a cubic with a double knot at a station, a triple one where the path's speed jumps
    auto carried = [&](const Station& f, V3 q) { return f.c + f.x * q.x + f.y * q.y + f.t * q.z; };
    auto rate = [&](const Station& f, V3 q) { return f.c1 + cross(f.wv, f.x * q.x + f.y * q.y + f.t * q.z); };
    std::vector<std::pair<size_t, size_t>> stretches;
    if (closed && n >= 2) { stretches.push_back({ 0, n / 2 }); stretches.push_back({ n / 2, n }); } else stretches.push_back({ 0, n });
    Sheets sh; std::vector<std::string> names; int face = 0;
    for (size_t m = 0; m < sp.size(); m++) for (auto [i0, i1] : stretches) {
      const Spl& s = sp[m];
      std::vector<double> kv; std::vector<std::vector<V3>> cols(s.cps.size());
      double u = 0;                                      // the surface's own parameter along the path: the path's, stretch by stretch
      for (int q = 0; q < 4; q++) kv.push_back(u);
      for (size_t c = 0; c < s.cps.size(); c++) cols[c].push_back(carried(fine[i0 * (M + 1)], local[m][c]));
      for (size_t i = i0; i < i1; i++) {
        const Station& A = fine[i * (M + 1)]; const Station& B = fine[i * (M + 1) + M];
        double a = nodes[i].u, b = i + 1 < n && nodes[i + 1].k == nodes[i].k ? nodes[i + 1].u : ps.knots[nodes[i].k + 1], h = b - a;
        bool last = i + 1 == i1;
        bool smooth = !last && len(fine[(i + 1) * (M + 1)].c1 - B.c1) <= 1e-10 * len(B.c1);
        for (size_t c = 0; c < s.cps.size(); c++) {
          V3 q = local[m][c];
          cols[c].push_back(carried(A, q) + rate(A, q) * (h / 3));
          cols[c].push_back(carried(B, q) - rate(B, q) * (h / 3));
          if (last || !smooth) cols[c].push_back(carried(B, q));
        }
        u += h;
        for (int q = 0; q < (last ? 4 : smooth ? 2 : 3); q++) kv.push_back(u);
      }
      size_t nv = cols[0].size();
      std::vector<V3> net; std::vector<double> w;
      for (size_t c = 0; c < s.cps.size(); c++) for (size_t j = 0; j < nv; j++) { net.push_back(cols[c][j]); if (!s.w.empty()) w.push_back(s.w[c]); }
      SmBSplineSurface* srf = patch(s.deg, 3, s.knots, kv, net, w, s.cps.size(), nv);
      sh.a.Add(sheetOf(srf, srf->GetNaturalUVDomain())); names.push_back(tagOf(tag, "side#" + std::to_string(face++)));
    }
    if (!closed) for (int end = 0; end < 2; end++) {
      const Station& f = end ? fine.back() : fine.front();
      SmTArray<SmCurve*> loop;
      try {
        for (size_t m = 0; m < sp.size(); m++) {
          const Spl& s = sp[m];
          SmTArray<SmPoint3d> pts; SmTArray<double> uk, w; SmTArray<ULONG> mult;
          for (const V3& q : local[m]) pts.Add(sm(carried(f, q)));
          for (size_t q = 0; q < s.knots.size(); q++) { if (q && s.knots[q] == s.knots[q - 1]) mult[mult.GetSize() - 1]++; else { uk.Add(s.knots[q]); mult.Add(1); } }
          for (double v : s.w) w.Add(v);
          SmBSplineCurve* c = nullptr;
          check(SmApiCreateCanonicalCurve(pts, uk, mult, s.w.empty() ? nullptr : &w, s.deg, SM_CF_UNSPECIFIED, c), "sweep_framed_end");
          loop.Add(c);
        }
        sh.a.Add(planarSheet(loop)); names.push_back(tagOf(tag, end ? "end" : "start"));
      } catch (...) { for (ULONG i = 0; i < loop.GetSize(); i++) delete loop[i]; throw; }
    }
    return sewn(sh, names);
  });
}

}   // namespace krn

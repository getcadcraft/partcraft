// SPDX-License-Identifier: Apache-2.0
// bind_motion.cpp — CadCraft's sweep of a flat-faced solid (a polyhedron: planar faces, straight edges) through a rigid motion that
// changes from instant to instant (a turn seen from a turning frame, a planet on its carrier, a rack rolled round a blank, a screw
// of growing lead, a frame riding a curve). Ours (Apache-2.0); it uses SMLib's surfaces, planar faces, stitch, Booleans, closest
// point and point classification.
//
// The solid is cut into convex parts (by the planes of its own faces, with SMLib's Booleans). For one convex part K and a span of
// time [ta, tb], what K passes through is K where it starts together with what enters K through its faces: the regions swept by
// the faces as far as they move outward (N · V > 0, "front"). Such a region is bounded by
//
//   - the front of K where the span starts and where it ends;
//   - for every edge, the surface it sweeps while exactly one of its two faces is front there: ruled, its rulings the edge;
//   - for every face that is front in part, the surface swept by the line where N · V = 0 (a straight line in the face, the
//     "characteristic"): ruled as well, tangent to the face along each ruling, the face's envelope;
//   - a face that slides in its own plane all the time (the ends of a prism in a planar motion) leaves the flat region bounded by
//     the other surfaces' borders in that plane.
//
// N · V at a corner changes sign at isolated instants. Between two such instants the make-up does not change: every surface is
// ruled between two paths, each the path of a corner or of the point where a characteristic crosses an edge. The paths are cubic
// splines through exact points; neighbours use the same path, so the surfaces meet edge to edge and are stitched.
//
// Two ways from there (spanSolid):
//   direct   every envelope is boundary of what is swept (a point on the characteristic is outside the part just before and
//            after: Span::fold). Then the back of K where the span starts, the swept edges, the envelopes and the front of K
//            where it ends ARE the boundary: one stitched shell, no Boolean.
//   united   an envelope that runs inside what is swept (the usual case on the far side of a turning part) is no boundary. The
//            region is closed inside the part instead (a tent from the characteristic to a point within the part), each
//            connected region is stitched on its own and united with K at the start by SMLib's Booleans. Those unions meet
//            K's faces and edges exactly and SMLib often refuses them: then the span is refused and the caller halves it.
//
// Nothing is handed out before `motionPolyVerify` has held it against the definition of the swept set (exact for convex parts:
// a point is in a part at an instant when it is behind all its planes).

#include "smlib_bind.h"

#include <SmPointClass.h>
#include <SmShell.h>

#include <algorithm>
#include <map>

namespace krn {
extern int g_arrangeDebug;
extern double g_arrangeTouch;
namespace {

// ------------------------------------------------------------------------------------------------ the motion

struct Rigid {
  double r[9]; V3 d;
  V3 rot(V3 p) const { return { r[0] * p.x + r[1] * p.y + r[2] * p.z, r[3] * p.x + r[4] * p.y + r[5] * p.z, r[6] * p.x + r[7] * p.y + r[8] * p.z }; }
  V3 unrot(V3 p) const { return { r[0] * p.x + r[3] * p.y + r[6] * p.z, r[1] * p.x + r[4] * p.y + r[7] * p.z, r[2] * p.x + r[5] * p.y + r[8] * p.z }; }
  V3 at(V3 p) const { return rot(p) + d; }
  V3 back(V3 q) const { return unrot(q - d); }
};
Rigid identity() { return { { 1, 0, 0, 0, 1, 0, 0, 0, 1 }, { 0, 0, 0 } }; }
/// b after a
Rigid after(const Rigid& b, const Rigid& a) {
  Rigid c;
  for (int i = 0; i < 3; i++) for (int j = 0; j < 3; j++) c.r[i * 3 + j] = b.r[i * 3] * a.r[j] + b.r[i * 3 + 1] * a.r[3 + j] + b.r[i * 3 + 2] * a.r[6 + j];
  c.d = b.rot(a.d) + b.d;
  return c;
}
Rigid turnAbout(V3 o, V3 z, double a) {
  const double c = std::cos(a), s = std::sin(a), t = 1 - c;
  Rigid m{ { t * z.x * z.x + c, t * z.x * z.y - s * z.z, t * z.x * z.z + s * z.y, t * z.x * z.y + s * z.z, t * z.y * z.y + c, t * z.y * z.z - s * z.x, t * z.x * z.z - s * z.y, t * z.y * z.z + s * z.x, t * z.z * z.z + c }, { 0, 0, 0 } };
  m.d = o - m.rot(o);
  return m;
}

/// One step of a motion, t in [0, 1]: kind 1 a turn about the line (o, z) by a0 + a1 t + a2 t²; kind 0 a slide by v0 + v1 t + v2 t²;
/// kind 2 a frame riding a Bezier curve (control points cp, run from its start to its end): its origin the curve's point, its x
/// axis the tangent, its y axis `up` × tangent, and the solid carried rigidly from where the frame starts.
struct MStep { int kind; V3 o, z, v0, v1, v2; double a0, a1, a2; std::vector<V3> cp; V3 up; };

struct Mot {
  std::vector<MStep> steps;
  double rate = 1;                                   // how fast it turns, radians per unit of t (for difference steps)
  static void bezier(const std::vector<V3>& cp, double t, V3& p, V3& dp) {
    std::vector<V3> a = cp; const size_t n = a.size() - 1;
    std::vector<V3> b; for (size_t i = 0; i < n; i++) b.push_back((a[i + 1] - a[i]) * (double)n);
    for (size_t k = n; k > 0; k--) for (size_t i = 0; i < k; i++) a[i] = a[i] * (1 - t) + a[i + 1] * t;
    for (size_t k = n - 1; k > 0; k--) for (size_t i = 0; i < k; i++) b[i] = b[i] * (1 - t) + b[i + 1] * t;
    p = a[0]; dp = b[0];
  }
  static Rigid frame(const MStep& s, double t) {
    V3 p, dp; bezier(s.cp, t, p, dp);
    const V3 x = unit(dp), y = unit(cross(s.up, x)), z = cross(x, y);
    return { { x.x, y.x, z.x, x.y, y.y, z.y, x.z, y.z, z.z }, p };
  }
  Rigid at(double t) const {
    Rigid m = identity();
    for (const MStep& s : steps) {
      Rigid q;
      if (s.kind == 1) q = turnAbout(s.o, s.z, s.a0 + t * (s.a1 + t * s.a2));
      else if (s.kind == 0) { q = identity(); q.d = s.v0 + (s.v1 + s.v2 * t) * t; }
      else {
        const Rigid f = frame(s, t), f0 = frame(s, 0);
        Rigid inv; for (int i = 0; i < 3; i++) for (int j = 0; j < 3; j++) inv.r[i * 3 + j] = f0.r[j * 3 + i];
        inv.d = inv.rot(f0.d) * -1.0;
        q = after(f, inv);
      }
      m = after(q, m);
    }
    return m;
  }
  /// The velocity field at t as the solid sees it: V(p) = om × p + u for a point p of the solid (its own coordinates).
  void twist(double t, V3& om, V3& u) const {
    const double h = 2e-3 / std::max(1.0, rate);
    const Rigid a = at(t - 2 * h), b = at(t - h), c = at(t + h), e = at(t + 2 * h), m = at(t);
    double dr[9]; V3 dd = (a.d - e.d + (c.d - b.d) * 8) * (1 / (12 * h));
    for (int i = 0; i < 9; i++) dr[i] = (a.r[i] - e.r[i] + 8 * (c.r[i] - b.r[i])) / (12 * h);
    auto w = [&](int i, int j) { return m.r[i] * dr[j] + m.r[3 + i] * dr[3 + j] + m.r[6 + i] * dr[6 + j]; };     // (Rᵀ dR)[i][j]
    om = { 0.5 * (w(2, 1) - w(1, 2)), 0.5 * (w(0, 2) - w(2, 0)), 0.5 * (w(1, 0) - w(0, 1)) };
    u = m.unrot(dd);
  }
};

Mot motionFrom(const val& steps) {
  Mot g;
  const unsigned n = steps["length"].as<unsigned>();
  if (!n || n > 4000) refuse("krn.err.bad_size", "motion");
  unsigned i = 0;
  auto next = [&]() { if (i >= n) refuse("krn.err.bad_size", "motion"); const double x = steps[i++].as<double>(); if (!std::isfinite(x)) refuse("krn.err.bad_size", "motion"); return x; };
  auto v3 = [&]() { V3 p; p.x = next(); p.y = next(); p.z = next(); return p; };
  double rate = 0;
  while (i < n) {
    MStep s{}; s.kind = (int)next();
    if (s.kind == 1) { s.o = v3(); const V3 z = v3(); if (!(len(z) > 0)) refuse("krn.err.bad_size", "motion_axis"); s.z = unit(z); s.a0 = next(); s.a1 = next(); s.a2 = next(); rate += std::fabs(s.a1) + 2 * std::fabs(s.a2); }
    else if (s.kind == 0) { s.v0 = v3(); s.v1 = v3(); s.v2 = v3(); }
    else if (s.kind == 2) {
      s.up = v3(); if (!(len(s.up) > 0)) refuse("krn.err.bad_size", "motion_up");
      const int m = (int)next(); if (m < 2 || m > 12) refuse("krn.err.bad_size", "motion_path");
      for (int k = 0; k < m; k++) s.cp.push_back(v3());
      rate += 4 * PI;
    } else refuse("krn.err.bad_size", "motion_step");
    g.steps.push_back(s);
  }
  if (g.steps.size() > 8) refuse("krn.err.bad_size", "motion");
  g.rate = std::max(1.0, rate);
  return g;
}

// ------------------------------------------------------------------------------------------------ the polyhedron

struct PFace { V3 n; double d; std::vector<int> loop, ledge; };      // loop: corners counter-clockwise seen from outside; ledge[k] joins loop[k], loop[k+1]
struct PEdge { int a, b, f0, f1; };
struct Poly {
  std::vector<V3> v; std::vector<PFace> f; std::vector<PEdge> e;
  /// The signed distance from the part where p is inside (exact), a lower bound of the distance where it is outside.
  double phi(V3 p) const { double m = -1e300; for (const PFace& q : f) m = std::max(m, dot(q.n, p) - q.d); return m; }
};

int outward(const SmFace* f) {
  SmFaceuse* a = nullptr; SmFaceuse* b = nullptr; f->GetFaceuses(a, b);
  auto out = [](SmFaceuse* u) { if (!u) return false; SmRegion* r = u->GetRegion(); return r && (r->IsInfiniteRegion() == TRUE || r->IsVoid() == TRUE); };
  const bool oa = out(a), ob = out(b);
  if (oa == ob) refuse("krn.err.sweep_solid", "face_side");
  return (oa ? a : b)->GetOrientation() == SM_OT_SAME ? 1 : -1;
}
bool evalAt(const SmSurface* s, double u, double v, V3& p, V3& du, V3& dv) {
  SmVector3d q, a, b;
  if (SmApiEvaluateSurfaceDerivatives(s, SmPoint2d(u, v), q, a, b) != SM_SUCCESS) return false;
  p = from(q); du = from(a); dv = from(b); return true;
}
bool normalAt(const SmSurface* s, const SmExtent2d& d, double u, double v, V3& p, V3& n) {
  V3 du, dv;
  if (!evalAt(s, u, v, p, du, dv)) return false;
  V3 c = cross(du, dv);
  if (len(c) <= 1e-9 * (len(du) * len(du) + len(dv) * len(dv))) {
    V3 p2, a, b;
    const double uu = u + 1e-6 * (0.5 * (d.GetMin().x + d.GetMax().x) - u), vv = v + 1e-6 * (0.5 * (d.GetMin().y + d.GetMax().y) - v);
    if (!evalAt(s, uu, vv, p2, a, b)) return false;
    c = cross(a, b);
  }
  const double l = len(c);
  if (!(l > 0)) return false;
  n = c * (1 / l); return true;
}

/// The flat-faced solid `b` as plain data, one Poly for each connected part. convex: every part is convex (then the faces' loops
/// are filled in); otherwise (cn, cd) is the plane of a face that some corner of its own part lies in front of.
std::vector<Poly> polysOf(SmBrep* b, double size, bool& convex, V3& cn, double& cd) {
  const double tol = 1e-9 * size;
  SmTArray<SmFace*> fs; faces(b, fs);
  SmTArray<SmEdge*> es; check(SmApiGetEdges(b, es), "get_edges");
  if (fs.GetSize() < 4 || fs.GetSize() > 400 || es.GetSize() > 1200) refuse("krn.err.sweep_solid", "poly_tool");
  std::map<const SmFace*, int> fi; std::map<const SmVertex*, int> vi;
  std::vector<V3> fn(fs.GetSize()); std::vector<double> fd(fs.GetSize());
  for (ULONG i = 0; i < fs.GetSize(); i++) {
    const SmSurface* s = fs[i]->GetSurface();
    SmPoint3d pp; SmVector3d nn;
    if (!s || s->IsPlanar(tol, &pp, &nn) != TRUE) refuse("krn.err.sweep_solid", "poly_tool");
    const SmExtent2d d = fs[i]->GetUVDomain();
    V3 p, n;
    if (!normalAt(s, d, 0.5 * (d.GetMin().x + d.GetMax().x), 0.5 * (d.GetMin().y + d.GetMax().y), p, n)) refuse("krn.err.sweep_solid", "poly_tool");
    fn[i] = n * (double)outward(fs[i]); fd[i] = dot(fn[i], p); fi[fs[i]] = (int)i;
  }
  std::vector<V3> vp; std::vector<PEdge> ed;
  for (ULONG i = 0; i < es.GetSize(); i++) {
    const SmVertex* a = es[i]->GetStartVertex(); const SmVertex* z = es[i]->GetEndVertex();
    if (!a || !z || a == z || !es[i]->GetCurve()) refuse("krn.err.sweep_solid", "poly_tool");
    for (const SmVertex* w : { a, z }) if (!vi.count(w)) { vi[w] = (int)vp.size(); vp.push_back(from(w->GetPoint())); }
    const V3 p = vp[vi[a]], q = vp[vi[z]];
    const SmExtent1d iv = es[i]->GetInterval();
    for (double share : { 0.31, 0.5, 0.77 }) {
      SmPoint3d m; if (es[i]->GetCurve()->EvaluatePoint(iv.GetMin() + (iv.GetMax() - iv.GetMin()) * share, m) != SM_SUCCESS) refuse("krn.err.sweep_solid", "poly_tool");
      if (len(cross(from(m) - p, unit(q - p))) > tol) refuse("krn.err.sweep_solid", "poly_tool");
    }
    SmTArray<SmFace*> nf; es[i]->GetFaces(nf);
    if (nf.GetSize() != 2 || nf[0] == nf[1] || !fi.count(nf[0]) || !fi.count(nf[1])) refuse("krn.err.sweep_solid", "poly_tool");
    ed.push_back({ vi[a], vi[z], fi[nf[0]], fi[nf[1]] });
  }
  // connected parts, through the edges
  std::vector<int> part(fs.GetSize());
  for (size_t i = 0; i < part.size(); i++) part[i] = (int)i;
  std::function<int(int)> root = [&](int x) { while (part[x] != x) x = part[x] = part[part[x]]; return x; };
  for (const PEdge& e : ed) part[root(e.f0)] = root(e.f1);
  std::vector<Poly> out; std::map<int, int> which;
  convex = true;
  for (size_t i = 0; i < part.size(); i++) if (!which.count(root((int)i))) { which[root((int)i)] = (int)out.size(); out.push_back(Poly{}); }
  std::vector<int> fmap(fs.GetSize());
  for (size_t i = 0; i < part.size(); i++) { Poly& P = out[which[root((int)i)]]; fmap[i] = (int)P.f.size(); P.f.push_back({ fn[i], fd[i], {}, {} }); }
  std::vector<std::map<int, int>> vmap(out.size());
  for (const PEdge& e : ed) {
    const int k = which[root(e.f0)]; Poly& P = out[k];
    for (int w : { e.a, e.b }) if (!vmap[k].count(w)) { vmap[k][w] = (int)P.v.size(); P.v.push_back(vp[w]); }
    P.e.push_back({ vmap[k][e.a], vmap[k][e.b], fmap[e.f0], fmap[e.f1] });
  }
  for (Poly& P : out) {
    for (const PFace& f : P.f) for (const V3& w : P.v) if (dot(f.n, w) - f.d > 1e-8 * size && convex) { convex = false; cn = f.n; cd = f.d; }
  }
  if (!convex) return out;
  for (Poly& P : out) {
    for (size_t i = 0; i < P.f.size(); i++) {
      std::map<int, std::vector<int>> at;                       // corner -> the face's edges there
      int count = 0, first = -1;
      for (size_t k = 0; k < P.e.size(); k++) if (P.e[k].f0 == (int)i || P.e[k].f1 == (int)i) { at[P.e[k].a].push_back((int)k); at[P.e[k].b].push_back((int)k); count++; first = (int)k; }
      if (count < 3) refuse("krn.err.sweep_solid", "poly_tool");
      for (auto& q : at) if (q.second.size() != 2) refuse("krn.err.sweep_solid", "poly_tool");
      PFace& f = P.f[i];
      int e = first, w = P.e[e].a;
      for (int k = 0; k < count; k++) {
        f.loop.push_back(w); f.ledge.push_back(e);
        w = P.e[e].a == w ? P.e[e].b : P.e[e].a;
        const std::vector<int>& two = at[w]; e = two[0] == e ? two[1] : two[0];
      }
      if (w != f.loop[0]) refuse("krn.err.sweep_solid", "poly_tool");
      V3 area{ 0, 0, 0 };
      for (int k = 0; k < count; k++) area = area + cross(P.v[f.loop[k]] - P.v[f.loop[0]], P.v[f.loop[(k + 1) % count]] - P.v[f.loop[0]]);
      if (dot(area, f.n) < 0) {                                  // the other way round: corners reversed, edge k joins the new k, k+1
        std::reverse(f.loop.begin(), f.loop.end());
        std::reverse(f.ledge.begin(), f.ledge.end());
        std::rotate(f.ledge.begin(), f.ledge.begin() + 1, f.ledge.end());
      }
    }
  }
  return out;
}

struct Owned {
  SmTArray<SmBrep*> a;
  ~Owned() { for (ULONG i = 0; i < a.GetSize(); i++) delete a[i]; }
};

/// The solid's convex parts: a part that is not convex is cut by the plane of one of its faces, until none is left.
std::vector<Poly> convexParts(SmBrep* tool, double size) {
  std::vector<Poly> out;
  Owned work; work.a.Add(copyOf(tool));
  int cuts = 0;
  while (work.a.GetSize()) {
    SmBrep* b = work.a[work.a.GetSize() - 1]; work.a.RemoveAt(work.a.GetSize() - 1, 1);
    Owned mine; mine.a.Add(b);
    bool convex = true; V3 n{ 0, 0, 1 }; double d = 0;
    std::vector<Poly> ps = polysOf(b, size, convex, n, d);
    if (convex) { for (Poly& p : ps) out.push_back(p); if (out.size() > 64) refuse("krn.err.sweep_solid", "poly_parts"); continue; }
    if (++cuts > 64) refuse("krn.err.sweep_solid", "poly_parts");
    SmPoint3d lo, hi; check(SmApiBrepBoundingBox(b, TRUE, lo, hi), "box");
    const V3 mid = (from(lo) + from(hi)) * 0.5, c = mid - n * (dot(n, mid) - d), x = perp(n), y = cross(n, x);
    const double S = 4 * size;
    for (int side = 0; side < 2; side++) {
      SmBrep* box = nullptr; check(SmApiCreateBox(SmVector3d(0, 0, 0), 2 * S, 2 * S, 2 * S, box), "create_box");
      SmAxis2Placement pl;
      const V3 o = c - x * S - y * S - (side ? n * (2 * S) : V3{ 0, 0, 0 });
      if (pl.SetCanonical(sm(o), sm(x), sm(y)) != SM_SUCCESS || SmApiTransform(box, pl) != SM_SUCCESS) { delete box; refuse("krn.err.frame", "poly_split"); }
      SmBrep* half = copyOf(b); SmBrep* r = nullptr;
      if (SmApiBoolean(half, box, SM_BO_INTERSECTION, r) != SM_SUCCESS || !r) { delete half; delete box; refuse("krn.err.sweep_solid", "poly_split"); }
      SmTArray<SmFace*> fs; faces(r, fs);
      if (fs.GetSize() < 4) { delete r; continue; }
      canon(r);
      work.a.Add(r);
    }
  }
  if (out.empty()) refuse("krn.err.sweep_solid", "poly_parts");
  return out;
}

// ------------------------------------------------------------------------------------------------ splines and sheets

/// The cubic B-spline basis functions that are not zero at u (knots k, clamped), The NURBS Book A2.2; returns the span.
int basis(const std::vector<double>& k, int n, double u, double N[4]) {
  int span = 3;
  if (u >= k[n + 1]) span = n; else { while (span < n && u >= k[span + 1]) span++; }
  double left[4], right[4]; N[0] = 1;
  for (int j = 1; j <= 3; j++) {
    left[j] = u - k[span + 1 - j]; right[j] = k[span + j] - u;
    double saved = 0;
    for (int r = 0; r < j; r++) { const double t = N[r] / (right[r + 1] + left[j - r]); N[r] = saved + right[r + 1] * t; saved = left[j - r] * t; }
    N[j] = saved;
  }
  return span;
}
/// The cubic spline with knots 0, 1, … n (clamped) through q[0 … n] at those knots, with end derivatives d0 and dn (per knot step):
/// n + 3 control points.
std::vector<V3> clamped(const std::vector<V3>& q, V3 d0, V3 dn) {
  const int n = (int)q.size() - 1, m = n + 2;                  // control points 0 … m
  std::vector<double> k; for (int i = 0; i < 3; i++) k.push_back(0); for (int i = 0; i <= n; i++) k.push_back(i); for (int i = 0; i < 3; i++) k.push_back(n);
  std::vector<V3> c(m + 1), rhs(m + 1);
  std::vector<double> lo(m + 1, 0), di(m + 1, 1), up(m + 1, 0);
  c[0] = q[0]; c[m] = q[n]; c[1] = q[0] + d0 * (1.0 / 3); c[m - 1] = q[n] - dn * (1.0 / 3);
  // rows 2 … m - 2: the curve at knot j - 1 is q[j - 1]
  for (int j = 2; j <= m - 2; j++) {
    double N[4]; const int span = basis(k, m, (double)(j - 1), N);       // non-zero: span - 3 … span; at a knot the last is 0
    (void)span;
    lo[j] = N[0]; di[j] = N[1]; up[j] = N[2]; rhs[j] = q[j - 1];
  }
  if (m - 2 >= 2) {
    rhs[2] = rhs[2] - c[1] * lo[2]; lo[2] = 0;
    rhs[m - 2] = rhs[m - 2] - c[m - 1] * up[m - 2]; up[m - 2] = 0;
    for (int j = 3; j <= m - 2; j++) { const double w = lo[j] / di[j - 1]; di[j] -= w * up[j - 1]; rhs[j] = rhs[j] - rhs[j - 1] * w; }
    c[m - 2] = rhs[m - 2] * (1 / di[m - 2]);
    for (int j = m - 3; j >= 2; j--) c[j] = (rhs[j] - c[j + 1] * up[j]) * (1 / di[j]);
  }
  return c;
}

SmBrep* sheetOf(SmSurface* s) {
  SmBrep* b = new (ctx()) SmBrep();
  SmFace* f = nullptr;
  SmStatus st = b->CreateFaceFromSurface(s, s->GetNaturalUVDomain(), f);
  if (st != SM_SUCCESS || !f) { delete b; throw Fail{ "krn.err.surface", (long)st, "face_from_surface" }; }
  return b;
}
/// The surface ruled between two splines of clamped(): degree 1 across, cubic along.
SmBrep* ruled(const std::vector<V3>& a, const std::vector<V3>& b) {
  const int n = (int)a.size() - 3;
  SmTArray<SmPoint3d> pts; for (const V3& p : a) pts.Add(sm(p)); for (const V3& p : b) pts.Add(sm(p));
  SmTArray<double> uu, vv; SmTArray<ULONG> mu, mv;
  uu.Add(0); uu.Add(1); mu.Add(2); mu.Add(2);
  for (int i = 0; i <= n; i++) { vv.Add(i); mv.Add(i == 0 || i == n ? 4 : 1); }
  SmBSplineSurface* s = nullptr;
  SmStatus st = SmBSplineSurface::CreateCanonical(ctx(), 1, 3, pts, SM_SF_UNSPECIFIED, mu, mv, uu, vv, SM_KT_UNSPECIFIED, nullptr, nullptr, s);
  if (st != SM_SUCCESS || !s) throw Fail{ "krn.err.surface", (long)st, "ruled" };
  return sheetOf(s);
}
SmCurve* splineCurve(const std::vector<V3>& c) {
  const int n = (int)c.size() - 3;
  SmTArray<SmPoint3d> pts; for (const V3& p : c) pts.Add(sm(p));
  SmTArray<double> kk; SmTArray<ULONG> mm;
  for (int i = 0; i <= n; i++) { kk.Add(i); mm.Add(i == 0 || i == n ? 4 : 1); }
  SmBSplineCurve* r = nullptr;
  check(SmApiCreateCanonicalCurve(pts, kk, mm, nullptr, 3, SM_CF_UNSPECIFIED, r), "path_curve");
  return r;
}
SmCurve* lineCurve(V3 a, V3 b) { SmLine* l = nullptr; check(SmLine::CreateLineSegment(ctx(), 3, sm(a), sm(b), l), "line"); return l; }
/// Planar faces bounded by closed loops of curves (consumed), each in a Brep of its own.
void planarSheets(SmTArray<SmCurve*>& curves, SmTArray<SmBrep*>& out, int most) {
  SmBrep* b = new (ctx()) SmBrep();
  SmTArray<SmFace*> made;
  SmStatus st = b->CreatePlanarFacesWith3DCurves(nullptr, curves, 1e-7, made);
  if (st != SM_SUCCESS || made.GetSize() < 1 || (int)made.GetSize() > most) { delete b; for (ULONG i = 0; i < curves.GetSize(); i++) delete curves[i]; throw Fail{ "krn.err.surface", (long)st, "planar" }; }
  out.Add(b);
}

SmBrep* stitched(const SmTArray<SmBrep*>& sheets, const std::vector<std::string>& names, std::string& why) {
  for (double gap : { 0.0, 2.0, 30.0 }) {
    SmBrep* one = new (ctx()) SmBrep(); one->m_bEditingEnabled = TRUE;
    if (sheets.GetSize()) one->SetTolerance(sheets[0]->GetTolerance());
    try {
      bool copied = true;
      for (ULONG i = 0; i < sheets.GetSize() && copied; i++) {
        SmTArray<SmFace*> fs, made; faces(sheets[i], fs);
        for (ULONG k = 0; k < fs.GetSize(); k++) setName(fs[k], names[i]);
        copied = sheets[i]->CopyFaces(fs, one, &made, FALSE) == SM_SUCCESS;
      }
      if (!copied) { delete one; why = "copy_face"; return nullptr; }
      ULONG n = 0, lamina = 0; double vg = 0, eg = 0;
      SmBoolean solid = FALSE, maybeOpen = FALSE;
      SmApiStatus st = gap == 0 ? SmApiStitchIntoSolid(one, solid, n, vg, eg)
                                : SmApiStitchAdvanced(one, gap * one->GetTolerance(), TRUE, TRUE, TRUE, FALSE, n, lamina, vg, eg);
      if (st == SM_SUCCESS && !lamina && SmApiBrepIsManifoldSolid(one, solid) == SM_SUCCESS) {
        if (solid != TRUE) { ULONG q = 0; if (SmApiStitchIntoSolid(one, solid, q, vg, eg) != SM_SUCCESS) solid = FALSE; }
        if (solid == TRUE && one->OrientTrimmedSurfaces(TRUE, maybeOpen, FALSE) == SM_SUCCESS && maybeOpen != TRUE) { canon(one); return one; }
      }
      SmTArray<SmEdge*> es; SmApiGetEdges(one, es); long open = 0; for (ULONG i = 0; i < es.GetSize(); i++) if (es[i]->IsLamina() == TRUE) open++;
      why = "stitch: " + std::to_string(open) + " open edges of " + std::to_string(es.GetSize()) + ", " + std::to_string(sheets.GetSize()) + " faces";
      if (g_arrangeDebug && gap == 30.0) for (ULONG i = 0, shown = 0; i < es.GetSize() && shown < 40; i++) {
        if (es[i]->IsLamina() != TRUE) continue;
        shown++;
        SmTArray<SmFace*> nf; es[i]->GetFaces(nf);
        const SmVertex* a = es[i]->GetStartVertex(); const SmVertex* b = es[i]->GetEndVertex();
        const V3 pa = a ? from(a->GetPoint()) : V3{ 0, 0, 0 }, pb = b ? from(b->GetPoint()) : V3{ 0, 0, 0 };
        V3 mid = (pa + pb) * 0.5;
        if (SmCurve* c = es[i]->GetCurve()) { const SmExtent1d iv = es[i]->GetInterval(); SmPoint3d q; if (c->EvaluatePoint(0.5 * (iv.GetMin() + iv.GetMax()), q) == SM_SUCCESS) mid = from(q); }
        printf("  open edge of %s: (%.6g %.6g %.6g) over (%.6g %.6g %.6g) to (%.6g %.6g %.6g)\n", nf.GetSize() && nameIdOf(nf[0]) ? nameOf(nf[0]).c_str() : "?", pa.x, pa.y, pa.z, mid.x, mid.y, mid.z, pb.x, pb.y, pb.z);
      }
    } catch (...) { why = "stitch"; }
    delete one;
  }
  return nullptr;
}

// ------------------------------------------------------------------------------------------------ one convex part over one span

/// A point that rides the part: a corner (kind 0, v) or the point where face f's characteristic crosses edge e (kind 1).
struct Track { int kind, v, e, f; bool operator==(const Track& o) const { return kind == o.kind && v == o.v && e == o.e && f == o.f; } };

struct Span {
  const Poly& P; const Mot& m; double size, vmax = 0; V3 cen{ 0, 0, 0 };
  Span(const Poly& p, const Mot& mo, double s) : P(p), m(mo), size(s) { for (const V3& w : p.v) cen = cen + w * (1.0 / p.v.size()); }
  /// Does the point p of face f, on its characteristic at t, leave the part's half-space behind f just before and after
  /// (1: the face's envelope is boundary there), enter it (-1: the envelope runs inside what is swept), or neither (0)?
  int fold(int f, V3 p, double t) const {
    const double h = 0.02 / std::max(1.0, m.rate);
    const V3 q = m.at(t).at(p);
    const double a = dot(P.f[f].n, m.at(t - h).back(q)) - P.f[f].d, b = dot(P.f[f].n, m.at(t + h).back(q)) - P.f[f].d;
    const double tiny = 1e-12 * size;
    return a > tiny && b > tiny ? 1 : a < -tiny && b < -tiny ? -1 : 0;
  }
  /// N · V of face f at corner w, at t
  double g(int f, int w, double t) const { V3 om, u; m.twist(t, om, u); return dot(P.f[f].n, cross(om, P.v[w]) + u); }
  double share(int f, int e, double t) const {
    V3 om, u; m.twist(t, om, u);
    const double a = dot(P.f[f].n, cross(om, P.v[P.e[e].a]) + u), b = dot(P.f[f].n, cross(om, P.v[P.e[e].b]) + u);
    // where the whole face moves within its own plane for an instant (a and b both nothing) the place is the limit: how fast
    // each of them changes there
    const double h = 1e-4 / std::max(1.0, m.rate);
    V3 o1, u1, o2, u2; m.twist(t - h, o1, u1); m.twist(t + h, o2, u2);
    const double a1 = dot(P.f[f].n, cross(o1, P.v[P.e[e].a]) + u1), b1 = dot(P.f[f].n, cross(o1, P.v[P.e[e].b]) + u1);
    const double a2 = dot(P.f[f].n, cross(o2, P.v[P.e[e].a]) + u2), b2 = dot(P.f[f].n, cross(o2, P.v[P.e[e].b]) + u2);
    if (std::fabs(a - b) < 1e-3 * std::fabs((a2 - a1) - (b2 - b1))) return (a2 - a1) / ((a2 - a1) - (b2 - b1));
    return a / (a - b);
  }
  V3 body(const Track& k, double t) const {
    if (k.kind == 0) return P.v[k.v];
    if (k.kind == 2) { V3 a{ 0, 0, 0 }; for (int w : P.f[k.f].loop) a = a + P.v[w] * (1.0 / P.f[k.f].loop.size()); return (a + cen) * 0.5; }
    const double s = share(k.f, k.e, t);
    return P.v[P.e[k.e].a] * (1 - s) + P.v[P.e[k.e].b] * s;
  }
  V3 world(const Track& k, double t) const { return m.at(t).at(body(k, t)); }
};

struct Border { V3 a, mid, b; bool line; std::vector<V3> c; int uses; std::vector<int> users; };

struct Flat { V3 n, p; };                               // the plane a face slides in
struct Shell {
  Owned sheets; std::vector<std::string> names; std::vector<Border> borders; double tol;
  bool track = true;                                     // keep the borders (not needed when the sheets go to the arrangement)
  std::vector<Flat> flats;                               // the arrangement's: planes of faces that slide in themselves
  void border(V3 a, V3 mid, V3 b, bool line, const std::vector<V3>* c) {
    if (!track) return;
    if (len(a - b) < tol && len(a - mid) < tol) return;
    for (Border& q : borders) if (len(q.mid - mid) < tol && ((len(q.a - a) < tol && len(q.b - b) < tol) || (len(q.a - b) < tol && len(q.b - a) < tol))) { q.uses++; q.users.push_back((int)sheets.a.GetSize()); return; }
    borders.push_back({ a, mid, b, line, c ? *c : std::vector<V3>(), 1, { (int)sheets.a.GetSize() } });
  }
  void polygon(const std::vector<V3>& in, const char* name) {
    std::vector<V3> p;
    for (const V3& q : in) if (p.empty() || len(q - p.back()) > tol) p.push_back(q);
    while (p.size() > 1 && len(p.front() - p.back()) < tol) p.pop_back();
    if (p.size() < 3) return;
    V3 area{ 0, 0, 0 }; for (size_t k = 1; k + 1 < p.size(); k++) area = area + cross(p[k] - p[0], p[k + 1] - p[0]);
    if (len(area) < 1e-3 * tol * tol * 1e9) return;                       // no area
    SmTArray<SmCurve*> cs;
    for (size_t k = 0; k < p.size(); k++) { const V3 a = p[k], b = p[(k + 1) % p.size()]; cs.Add(lineCurve(a, b)); border(a, (a + b) * 0.5, b, true, nullptr); }
    planarSheets(cs, sheets.a, 1); names.push_back(name);
  }
};

/// The convex part P where it is at t, as a solid.
SmBrep* partAt(const Poly& P, const Mot& m, double t, double size) {
  Shell sh; sh.tol = 1e-7 * size;
  const Rigid at = m.at(t);
  for (const PFace& f : P.f) { std::vector<V3> poly; for (int w : f.loop) poly.push_back(at.at(P.v[w])); sh.polygon(poly, "sweep.start"); }
  std::string why;
  SmBrep* r = stitched(sh.sheets.a, sh.names, why);
  if (!r) throw Fail{ "krn.err.sew_open", 0, "part: " + why };
  return r;
}

/// What enters the convex part P through its faces over [ta, tb] (the region swept by the faces as far as they move outward), as
/// one stitched solid; with the part where it starts that is all it passes through (see the file header).
///
/// With `arr` nothing is sewn: the candidate faces of the swept solid's boundary are added to it for the arrangement
/// (bind_arrange.cpp) to cut and choose from: every face of the part where the span starts, the front of it where the span ends,
/// every swept edge and every envelope (whether it is boundary or runs inside), and the planes of faces that slide in themselves.
std::vector<SmBrep*> spanSolid(const Poly& P, const Mot& m, double ta, double tb, double size, bool& direct, Shell* arr = nullptr) {
  Span S(P, m, size);
  const int NG = std::min(4096, std::max(192, (int)std::ceil(96 * m.rate * (tb - ta))));
  const int nf = (int)P.f.size();
  // N · V of every face at each of its corners, on a grid of instants
  std::vector<std::vector<std::vector<double>>> val(nf);
  std::vector<double> T(NG + 1);
  double vmax = 0;
  for (int k = 0; k <= NG; k++) T[k] = ta + (tb - ta) * k / NG;
  for (int i = 0; i < nf; i++) val[i].assign(P.f[i].loop.size(), std::vector<double>(NG + 1));
  for (int k = 0; k <= NG; k++) {
    V3 om, u; m.twist(T[k], om, u);
    vmax = std::max(vmax, len(om) * size + len(u));
    for (int i = 0; i < nf; i++) for (size_t c = 0; c < P.f[i].loop.size(); c++) val[i][c][k] = dot(P.f[i].n, cross(om, P.v[P.f[i].loop[c]]) + u);
  }
  if (!(vmax > 0)) refuse("krn.err.sweep_solid", "poly_still");
  const double eps = 1e-9 * vmax;
  auto sign = [&](double x) { return x > eps ? 1 : x < -eps ? -1 : 0; };
  std::vector<double> events;
  auto bisect = [&](const std::function<double(double)>& fn, double a, double b, double fa) {
    for (int it = 0; it < 60; it++) { const double c = 0.5 * (a + b), fc = fn(c); if ((fc > 0) == (fa > 0)) a = c; else b = c; }
    events.push_back(0.5 * (a + b));
  };
  for (int i = 0; i < nf; i++) for (size_t c = 0; c < P.f[i].loop.size(); c++) {
    int last = 0, at = 0;
    for (int k = 0; k <= NG; k++) {
      const int s = sign(val[i][c][k]);
      if (!s) continue;
      if (last && s != last) { const int w = P.f[i].loop[c]; bisect([&](double t) { return S.g(i, w, t); }, T[at], T[k], val[i][c][at]); }
      last = s; at = k;
    }
  }
  // two characteristics crossing one edge at the same point
  auto cornerOf = [&](int f, int w) { for (size_t c = 0; c < P.f[f].loop.size(); c++) if (P.f[f].loop[c] == w) return (int)c; return -1; };
  for (size_t e = 0; e < P.e.size(); e++) {
    const PEdge& E = P.e[e];
    const int a0 = cornerOf(E.f0, E.a), b0 = cornerOf(E.f0, E.b), a1 = cornerOf(E.f1, E.a), b1 = cornerOf(E.f1, E.b);
    if (a0 < 0 || b0 < 0 || a1 < 0 || b1 < 0) refuse("krn.err.sweep_solid", "poly_tool");
    bool had = false; double before = 0; int at = 0;
    for (int k = 0; k <= NG; k++) {
      const double p = val[E.f0][a0][k], q = val[E.f0][b0][k], r = val[E.f1][a1][k], s = val[E.f1][b1][k];
      if (!(sign(p) * sign(q) < 0 && sign(r) * sign(s) < 0)) { had = false; continue; }
      const double d = p / (p - q) - r / (r - s);
      if (had && (d > 0) != (before > 0)) bisect([&](double t) { return S.share(E.f0, (int)e, t) - S.share(E.f1, (int)e, t); }, T[at], T[k], before);
      had = true; before = d; at = k;
    }
  }
  std::sort(events.begin(), events.end());
  std::vector<double> cut{ ta };
  const double gap = 1e-8 * (tb - ta) + 1e-12;
  for (double t : events) if (t > cut.back() + gap && t < tb - gap) cut.push_back(t);
  cut.push_back(tb);
  // no piece longer than a sixth of a turn
  std::vector<double> times{ ta };
  for (size_t k = 1; k < cut.size(); k++) {
    V3 om, u; m.twist(0.5 * (cut[k - 1] + cut[k]), om, u);
    const int parts = std::max(1, (int)std::ceil(len(om) * (cut[k] - cut[k - 1]) / (PI / 3)));
    for (int q = 1; q <= parts; q++) times.push_back(q == parts ? cut[k] : cut[k - 1] + (cut[k] - cut[k - 1]) * q / parts);
  }

  Shell mine; Shell& sh = arr ? *arr : mine; sh.tol = 1e-7 * size;
  std::vector<int> neutralSeen(nf, 0);
  const size_t pieces = times.size() - 1;
  // every split face of every piece: is its envelope boundary (1), inside what is swept (2: closed by a tent to the middle of
  // the part instead), or mixed (3)? With boundary envelopes only, the shell is built whole (direct), no uniting.
  std::vector<std::vector<int>> state(pieces, std::vector<int>(nf, 0));
  direct = true;
  for (size_t piece = 0; piece < pieces; piece++) {
    const double tm = 0.5 * (times[piece] + times[piece + 1]);
    V3 om, u; S.m.twist(tm, om, u);
    for (int i = 0; i < nf; i++) {
      const size_t c = P.f[i].loop.size();
      std::vector<int> sgn; int plus = 0, minus = 0;
      for (int w : P.f[i].loop) { const int q = sign(dot(P.f[i].n, cross(om, P.v[w]) + u)); sgn.push_back(q); if (q > 0) plus++; else if (q < 0) minus++; }
      if (!plus || !minus) continue;
      int good = 0, bad = 0;
      for (size_t k = 0; k < c; k++) {
        V3 p; bool on = false;
        if (sgn[k] * sgn[(k + 1) % c] < 0) { p = S.body({ 1, -1, P.f[i].ledge[k], i }, tm); on = true; }
        else if (sgn[k] == 0) { p = P.v[P.f[i].loop[k]]; on = true; }
        if (!on) continue;
        const int v = S.fold(i, p, tm);
        if (v > 0) good++; else if (v < 0) bad++; else { good++; bad++; }
      }
      state[piece][i] = bad == 0 ? 1 : good == 0 ? 2 : 3;
      if (state[piece][i] != 1) direct = false;
    }
  }
  std::vector<std::vector<int>> sgBefore;
  for (size_t piece = 0; piece < pieces; piece++) {
    const double t0 = times[piece], t1 = times[piece + 1], tm = 0.5 * (t0 + t1);
    V3 om, u; S.m.twist(tm, om, u);
    // signs at the middle (they hold over the piece)
    std::vector<std::vector<int>> sg(nf);
    std::vector<int> kind(nf);                                   // 1 front, -1 back, 2 split, 0 sliding in its plane
    for (int i = 0; i < nf; i++) {
      int plus = 0, minus = 0;
      for (int w : P.f[i].loop) { const int s = sign(dot(P.f[i].n, cross(om, P.v[w]) + u)); sg[i].push_back(s); if (s > 0) plus++; else if (s < 0) minus++; }
      kind[i] = plus && minus ? 2 : plus ? 1 : minus ? -1 : 0;
      if (!kind[i]) {
        if (arr && !neutralSeen[i]) { const Rigid at = m.at(tm); arr->flats.push_back({ at.rot(P.f[i].n), at.at(P.v[P.f[i].loop[0]]) }); }
        neutralSeen[i] = 1;
      } else if (arr) neutralSeen[i] = 0;                    // (the arrangement: one plane for each run of sliding)
    }
    // (the arrangement) a face whose every corner changes side at one instant moves, at that instant, wholly within its own
    // plane (N · V is linear over the face: nothing at three corners is nothing everywhere): the part comes to rest against
    // that plane and turns back, as where the path it rides bends the other way, and the face as it then stands may bound
    // what is swept
    if (arr && piece > 0) {
      const Rigid at = m.at(t0);
      for (int i = 0; i < nf; i++) {
        int flips = 0; for (size_t c = 0; c < sg[i].size(); c++) if (sg[i][c] * sgBefore[i][c] < 0) flips++;
        if (flips < 3) continue;
        std::vector<V3> poly; for (int w : P.f[i].loop) poly.push_back(at.at(P.v[w]));
        sh.polygon(poly, "sweep.rest");
      }
    }
    sgBefore = sg;
    auto sgAt = [&](int f, int w) { return sg[f][cornerOf(f, w)]; };
    // where face f's characteristic crosses edge e: a track, or none
    auto crossing = [&](int f, int e, Track& k) {
      const int a = sgAt(f, P.e[e].a), b = sgAt(f, P.e[e].b);
      if (a * b < 0) { k = { 1, -1, e, f }; return true; }
      return false;
    };
    const double angle = len(om) * (t1 - t0);
    // (as many places along a track as its bending asks: carried round one line while turned back about another the part may
    // not turn at all, and its corners still run on circles)
    const int n = std::min(96, std::max(6, (int)std::ceil(std::max(angle, m.rate * (t1 - t0)) / 0.025)));
    const double dt = (t1 - t0) / n, h = dt * 1e-3;
    auto path = [&](const Track& k) {
      std::vector<V3> q; for (int j = 0; j <= n; j++) q.push_back(S.world(k, j == n ? t1 : t0 + dt * j));
      auto deriv = [&](double t) { return (S.world(k, t - 2 * h) - S.world(k, t + 2 * h) + (S.world(k, t + h) - S.world(k, t - h)) * 8) * (dt / (12 * h)); };
      return clamped(q, deriv(t0), deriv(t1));
    };
    auto patch = [&](const Track& a, const Track& b, const char* name) {
      if (a == b) return;
      const std::vector<V3> ca = path(a), cb = path(b);
      const int z = (int)ca.size() - 1;
      double wide = 0, la = 0, lb = 0;
      for (int j = 0; j <= z; j++) { wide = std::max(wide, len(ca[j] - cb[j])); if (j) { la += len(ca[j] - ca[j - 1]); lb += len(cb[j] - cb[j - 1]); } }
      if (wide < sh.tol || std::max(la, lb) < sh.tol) return;       // no area: a line
      const V3 ma = S.world(a, tm), mb = S.world(b, tm);
      sh.border(ca[0], ma, ca[z], false, &ca); sh.border(cb[0], mb, cb[z], false, &cb);
      sh.border(ca[0], (ca[0] + cb[0]) * 0.5, cb[0], true, nullptr); sh.border(ca[z], (ca[z] + cb[z]) * 0.5, cb[z], true, nullptr);
      if (g_arrangeDebug > 2) printf("  sheet %d %s: piece %d (t %.6g .. %.6g), tracks [%d v%d e%d f%d] [%d v%d e%d f%d], from (%.5g %.5g %.5g)-(%.5g %.5g %.5g) to (%.5g %.5g %.5g)-(%.5g %.5g %.5g)\n", (int)sh.sheets.a.GetSize(), name, (int)piece, t0, t1, a.kind, a.v, a.e, a.f, b.kind, b.v, b.e, b.f, ca[0].x, ca[0].y, ca[0].z, cb[0].x, cb[0].y, cb[0].z, ca[z].x, ca[z].y, ca[z].z, cb[z].x, cb[z].y, cb[z].z);
      sh.sheets.a.Add(ruled(ca, cb)); sh.names.push_back(name);
    };
    // the faces' envelopes
    for (int i = 0; i < nf; i++) {
      if (kind[i] != 2) continue;
      std::vector<Track> x;
      const size_t c = P.f[i].loop.size();
      for (size_t k = 0; k < c; k++) {
        Track t; if (crossing(i, P.f[i].ledge[k], t)) x.push_back(t);
        if (sg[i][k] == 0 && sg[i][(k + c - 1) % c] * sg[i][(k + 1) % c] < 0) x.push_back({ 0, P.f[i].loop[k], -1, -1 });   // through a corner all along
      }
      if (x.size() != 2) refuse("krn.err.sweep_solid", "poly_characteristic");
      if (arr || state[piece][i] != 2) { patch(x[0], x[1], "sweep.envelope"); continue; }
      const Track C{ 2, -1, -1, i };
      patch(x[0], C, "sweep.inner"); patch(x[1], C, "sweep.inner");
      for (int end = 0; end < 2; end++) {
        const bool edge = end ? piece + 1 == pieces || state[piece + 1][i] != 2 : piece == 0 || state[piece - 1][i] != 2;
        if (!edge) continue;
        const double t = end ? t1 : t0;
        sh.polygon({ S.world(x[0], t), S.world(x[1], t), S.world(C, t) }, "sweep.inner");
      }
    }
    // the silhouette edges
    for (size_t e = 0; e < P.e.size(); e++) {
      const PEdge& E = P.e[e];
      if (!kind[E.f0] || !kind[E.f1]) continue;
      const int i0 = sgAt(E.f0, E.a), i1 = sgAt(E.f0, E.b), j0 = sgAt(E.f1, E.a), j1 = sgAt(E.f1, E.b);
      const bool xi = i0 * i1 < 0, xj = j0 * j1 < 0;
      const Track A{ 0, E.a, -1, -1 }, B{ 0, E.b, -1, -1 }, Xi{ 1, -1, (int)e, E.f0 }, Xj{ 1, -1, (int)e, E.f1 };
      // the sign a face has along the whole edge when its characteristic does not cross it
      auto whole = [](int a, int b) { return a ? a : b; };
      if (!xi && !xj) {
        const int si = whole(i0, i1), sj = whole(j0, j1);
        if (si * sj < 0 || (si != sj && (si == 0 || sj == 0))) patch(A, B, "sweep.side");
      } else if (xi != xj) {
        const int sc = xi ? whole(j0, j1) : whole(i0, i1);            // the constant one
        const int v0 = xi ? i0 : j0;                                  // the crossing one's sign at corner a
        const Track& X = xi ? Xi : Xj;
        if (sc == 0) { patch(A, X, "sweep.side"); patch(X, B, "sweep.side"); }
        else if (v0 * sc < 0) patch(A, X, "sweep.side"); else patch(X, B, "sweep.side");
      } else {
        if (i0 == j0) patch(Xi, Xj, "sweep.side");
        else {
          const bool iFirst = S.share(E.f0, (int)e, tm) < S.share(E.f1, (int)e, tm);
          patch(A, iFirst ? Xi : Xj, "sweep.side"); patch(iFirst ? Xj : Xi, B, "sweep.side");
        }
      }
    }
    // the part itself where the span starts (what moves inward) and where it ends (what moves outward)
    for (int end = 0; end < 2; end++) {
      if ((end == 0 && piece != 0) || (end == 1 && piece + 1 != pieces)) continue;
      const double t = end ? t1 : t0; const int want = end || !direct ? 1 : -1;
      if (arr && !end) {                                         // the arrangement: the part whole where the span starts
        for (int i = 0; i < nf; i++) {
          if (!kind[i]) continue;
          std::vector<V3> poly; for (int w : P.f[i].loop) poly.push_back(S.world({ 0, w, -1, -1 }, t));
          sh.polygon(poly, "sweep.start");
        }
        continue;
      }
      for (int i = 0; i < nf; i++) {
        if (!kind[i] || kind[i] == -want) continue;
        const size_t c = P.f[i].loop.size();
        std::vector<V3> poly;
        for (size_t k = 0; k < c; k++) {
          const int w0 = P.f[i].loop[k], e = P.f[i].ledge[k];
          const int s0 = sg[i][k], s1 = sg[i][(k + 1) % c];
          if (s0 * want >= 0) poly.push_back(S.world({ 0, w0, -1, -1 }, t));
          // along the edge from w0: the crossings of this face and of its neighbour, in order, as far as the kept part reaches
          const int other = P.e[e].f0 == i ? P.e[e].f1 : P.e[e].f0;
          const bool flip = P.e[e].a != w0;
          std::vector<std::pair<double, V3>> on;
          double own = -1;
          Track x;
          if (crossing(i, e, x)) { own = S.share(i, e, t); if (flip) own = 1 - own; on.push_back({ own, S.world(x, t) }); }
          if (kind[other] && crossing(other, e, x)) {
            double s = S.share(other, e, t); if (flip) s = 1 - s;
            const bool kept = own < 0 ? (s0 * want >= 0 && s1 * want >= 0) : (s0 * want > 0 ? s < own : s > own);
            if (kept && s > 0 && s < 1) on.push_back({ s, S.world(x, t) });
          }
          std::sort(on.begin(), on.end(), [](const std::pair<double, V3>& p, const std::pair<double, V3>& q) { return p.first < q.first; });
          for (auto& q : on) poly.push_back(q.second);
        }
        sh.polygon(poly, end ? "sweep.end" : "sweep.start");
      }
    }
  }
  if (arr) return {};
  // the flat regions left by faces that slide in their own planes: bounded by the borders used once
  std::vector<int> open;
  for (size_t k = 0; k < sh.borders.size(); k++) if (sh.borders[k].uses == 1) open.push_back((int)k);
  if (!open.empty()) {
    const Rigid at0 = m.at(ta);
    std::vector<char> used(sh.borders.size(), 0);
    for (int i = 0; i < nf; i++) {
      if (!neutralSeen[i]) continue;
      const V3 n = at0.rot(P.f[i].n), p0 = at0.at(P.v[P.f[i].loop[0]]);
      SmTArray<SmCurve*> cs; std::vector<int> mine;
      for (int k : open) {
        const Border& b = sh.borders[k];
        if (used[k] || std::fabs(dot(b.a - p0, n)) > sh.tol || std::fabs(dot(b.b - p0, n)) > sh.tol || std::fabs(dot(b.mid - p0, n)) > sh.tol) continue;
        used[k] = 1; mine.push_back(k);
        cs.Add(b.line ? lineCurve(b.a, b.b) : splineCurve(b.c));
      }
      if (!cs.GetSize()) continue;
      const ULONG was = sh.sheets.a.GetSize();
      planarSheets(cs, sh.sheets.a, 16);
      for (int k : mine) sh.borders[k].users.push_back((int)was);
      for (ULONG k = was; k < sh.sheets.a.GetSize(); k++) sh.names.push_back("sweep.flat");
    }
    for (int k : open) if (!used[k]) refuse("krn.err.sweep_solid", "poly_open");
  }
  if (!sh.sheets.a.GetSize()) refuse("krn.err.sweep_solid", "poly_empty");
  // the sheets that hang together by their borders make one solid each
  const int ns = (int)sh.sheets.a.GetSize();
  std::vector<int> grp(ns); for (int k = 0; k < ns; k++) grp[k] = k;
  std::function<int(int)> root = [&](int x) { while (grp[x] != x) x = grp[x] = grp[grp[x]]; return x; };
  for (const Border& b : sh.borders) for (int q : b.users) if (q < ns && b.users[0] < ns) grp[root(q)] = root(b.users[0]);
  for (int k = 1; k < ns; k++) if (!sh.borders.size()) grp[root(k)] = root(0);
  std::vector<SmBrep*> out;
  try {
    for (int g = 0; g < ns; g++) {
      if (root(g) != g) continue;
      SmTArray<SmBrep*> some; std::vector<std::string> names;
      for (int k = 0; k < ns; k++) if (root(k) == g) { some.Add(sh.sheets.a[k]); names.push_back(sh.names[k]); }
      std::string why;
      SmBrep* r = stitched(some, names, why);
      if (!r) throw Fail{ "krn.err.sew_open", 0, why };
      out.push_back(r);
    }
    if (direct && out.size() != 1) refuse("krn.err.sweep_solid", "poly_pieces");
  } catch (...) { for (SmBrep* b : out) delete b; throw; }
  return out;
}

// ------------------------------------------------------------------------------------------------ verification

struct Solid {
  SmBrep* b; double tol; V3 lo, hi;
  Solid(SmBrep* brep, double t) : b(brep), tol(t) {
    SmPoint3d a, c; check(SmApiBrepBoundingBox(brep, TRUE, a, c), "box");
    lo = from(a) - V3{ t, t, t }; hi = from(c) + V3{ t, t, t };
  }
  bool inBox(V3 p) const { return p.x >= lo.x && p.x <= hi.x && p.y >= lo.y && p.y <= hi.y && p.z >= lo.z && p.z <= hi.z; }
  bool inside(V3 p) const {
    if (!inBox(p)) return false;
    SmPointClassification pc(SmZoneTol3d(tol), &ctx());
    if (b->Point3DClassify(sm(p), SmZoneTol3d(tol), TRUE, pc) != SM_SUCCESS) refuse("krn.err.sweep_solid", "classify");
    if (pc.GetPointClass() != SM_PC_REGION) return true;
    SmRegion* r = (SmRegion*)pc.GetObject();
    return !(r->IsInfiniteRegion() == TRUE || r->IsVoid() == TRUE);
  }
  bool behindNearest(V3 p) const {
    SmTArray<SmFace*> fs; faces(b, fs);
    double best = 1e300; SmFace* f = nullptr;
    for (ULONG i = 0; i < fs.GetSize(); i++) { const double d = distToFace(fs[i], p); if (d < best) { best = d; f = fs[i]; } }
    if (!f) return false;
    SmTArray<SmPoint2d> uv; SmPoint3d c; double d = 0;
    V3 q, n;
    if (SmApiSurfaceClosestPoint(f->GetSurface(), sm(p), c, uv, d) != SM_SUCCESS || !uv.GetSize() || std::fabs(d - best) > tol) return false;
    if (!normalAt(f->GetSurface(), f->GetSurface()->GetNaturalUVDomain(), uv[0].x, uv[0].y, q, n)) return false;
    return dot(p - from(c), n) * outward(f) < 0;
  }
  double dist(V3 p) const {
    SmPoint3d c; double d = 1e300;
    if (SmApiGetClosestPoint(b, sm(p), c, d) != SM_SUCCESS) refuse("krn.err.sweep_solid", "distance");
    return d;
  }
};

/// Is q, at some instant of [ta, tb], deeper than `deep` inside one of the parts (1), at no instant (-1), or undecided (0)?
/// Branch and bound over t: a part's depth at M(t)⁻¹ q changes no faster than that point moves.
int member(const std::vector<Poly>& parts, const Mot& m, double ta, double tb, V3 q, double deep) {
  auto depth = [&](V3 p) { double best = 1e300; for (const Poly& P : parts) best = std::min(best, P.phi(p)); return best; };
  const bool many = parts.size() > 1;
  // x: the depth of M(t)⁻¹ q in the nearest part. Where parts meet, a point is deep in the solid without being deep in one
  // part: there it counts when it is in a part and so is every point `deep` and half of `deep` away from it along the axes
  // (s: the worst depth among those; all of them change no faster than the point moves).
  auto look = [&](double t, double& x, double& s) {
    const V3 p = m.at(t).back(q);
    x = s = depth(p);
    if (!many || x < -deep) return;
    for (int k = 0; k < 3; k++) for (double way : { deep, -deep, 0.5 * deep, -0.5 * deep }) { V3 o = p; (k == 0 ? o.x : k == 1 ? o.y : o.z) += way; s = std::max(s, depth(o)); }
  };
  const double edge = 1e-6 * deep;
  auto in = [&](double x, double s) { return x < -deep || (many && s < edge); };
  // how fast M(t)⁻¹ q moves: sampled, with a margin
  double L = 0;
  const int N = 48;
  for (int i = 0; i <= N; i++) { const double t = ta + (tb - ta) * i / N; V3 om, u; m.twist(t, om, u); L = std::max(L, len(cross(om, m.at(t).back(q)) + u)); }
  L *= 1.3;
  for (int i = 0; i <= N; i++) { double x, s; look(ta + (tb - ta) * i / N, x, s); if (in(x, s)) return 1; }
  struct Iv { double a, b; };
  std::vector<Iv> todo;
  for (int i = 0; i < N; i++) todo.push_back({ ta + (tb - ta) * i / N, ta + (tb - ta) * (i + 1) / N });
  int evals = 0;
  while (!todo.empty()) {
    const Iv v = todo.back(); todo.pop_back();
    const double mid = 0.5 * (v.a + v.b), half = 0.5 * (v.b - v.a);
    if (++evals > 200000) return 0;
    double x, s; look(mid, x, s);
    if (in(x, s)) return 1;
    if (x - L * half > -deep && (!many || s - L * half > edge)) continue;
    if (half < 1e-13) return 0;
    todo.push_back({ v.a, mid }); todo.push_back({ mid, v.b });
  }
  return -1;
}

std::vector<V3> facePoints(SmFace* f, int n, double tol) {
  const SmSurface* s = f->GetSurface(); const SmExtent2d d = f->GetUVDomain();
  std::vector<V3> out;
  try { out.push_back(insidePoint(f)); } catch (const Fail&) { }
  for (int i = 0; i < n; i++) for (int j = 0; j < n; j++) {
    V3 p, a, b;
    if (!evalAt(s, d.GetMin().x + (d.GetMax().x - d.GetMin().x) * (i + 0.5137) / n, d.GetMin().y + (d.GetMax().y - d.GetMin().y) * (j + 0.4871) / n, p, a, b)) continue;
    if (distToFace(f, p) < tol) out.push_back(p);
  }
  return out;
}

/// The result held against the definition of the swept set over [ta, tb]: stepped out of each face nothing is swept, stepped in
/// it is, and the parts at sample instants lie inside. Returns the number of points looked at.
int verify(SmBrep* result, const std::vector<Poly>& parts, const Mot& m, double ta, double tb, double size) {
  const Solid R(result, 1e-9 * size);
  const double step = 5e-4 * size;
  SmTArray<SmFace*> fs; faces(result, fs);
  const int per = fs.GetSize() > 200 ? 1 : fs.GetSize() > 60 ? 2 : fs.GetSize() > 24 ? 3 : fs.GetSize() > 8 ? 4 : 6;
  int looked = 0, undecided = 0;
  auto judge = [&](SmFace* f, int sg, V3 p) {
    const SmSurface* s = f->GetSurface();
    SmTArray<SmPoint2d> uv; SmPoint3d c; double d = 0;
    if (SmApiSurfaceClosestPoint(s, sm(p), c, uv, d) != SM_SUCCESS || !uv.GetSize()) return;
    V3 q, n;
    if (!normalAt(s, s->GetNaturalUVDomain(), uv[0].x, uv[0].y, q, n)) return;
    n = n * sg;
    const V3 out = p + n * step, in = p - n * step;
    if (R.dist(out) < 0.5 * step || R.dist(in) < 0.5 * step) return;    // too near another face to judge
    looked++;
    const int a = member(parts, m, ta, tb, out, 0.25 * step), b = member(parts, m, ta, tb, in, 0.25 * step);
    if (a == 1) refuse("krn.err.sweep_unverified", "outside_is_swept");
    if (b == -1) refuse("krn.err.sweep_unverified", "inside_is_not_swept");
    if (a == 0 || b == 0) undecided++;
  };
  for (ULONG i = 0; i < fs.GetSize(); i++) {
    const int sg = outward(fs[i]);
    for (const V3& p : facePoints(fs[i], per, 1e-7 * size)) judge(fs[i], sg, p);
    SmTArray<SmEdge*> es; fs[i]->GetEdges(es);
    for (ULONG k = 0; k < es.GetSize(); k++) {
      SmCurve* cu = es[k]->GetCurve(); const SmExtent1d iv = es[k]->GetInterval();
      if (!cu) continue;
      for (double u : { 0.137, 0.5, 0.831 }) {
        if (fs.GetSize() > 200 && u != 0.5) continue;
        const double t = iv.GetMin() + (iv.GetMax() - iv.GetMin()) * u, h = 1e-6 * (iv.GetMax() - iv.GetMin());
        SmPoint3d e, a, b;
        if (cu->EvaluatePoint(t, e) != SM_SUCCESS || cu->EvaluatePoint(t - h, a) != SM_SUCCESS || cu->EvaluatePoint(t + h, b) != SM_SUCCESS) continue;
        V3 along = from(b) - from(a);
        SmTArray<SmPoint2d> uv; SmPoint3d c; double d = 0;
        if (!(len(along) > 0) || SmApiSurfaceClosestPoint(fs[i]->GetSurface(), e, c, uv, d) != SM_SUCCESS || !uv.GetSize()) continue;
        V3 q, n;
        if (!normalAt(fs[i]->GetSurface(), fs[i]->GetSurface()->GetNaturalUVDomain(), uv[0].x, uv[0].y, q, n)) continue;
        const V3 side = cross(n, unit(along));
        if (!(len(side) > 0.5)) continue;
        for (double way : { 3.0, -3.0 }) {
          SmPoint3d on; double dd = 0;
          if (SmApiSurfaceClosestPoint(fs[i]->GetSurface(), sm(from(e) + unit(side) * (way * step)), on, uv, dd) != SM_SUCCESS) continue;
          if (distToFace(fs[i], from(on)) < 1e-7 * size) { judge(fs[i], sg, from(on)); break; }
        }
      }
    }
  }
  // completeness: just inside each part at sample instants is inside the result
  for (const Poly& P : parts) {
    V3 c{ 0, 0, 0 }; for (const V3& w : P.v) c = c + w; c = c * (1.0 / P.v.size());
    std::vector<V3> in;
    for (const V3& w : P.v) in.push_back(w + (c - w) * (3 * step / std::max(3 * step, len(c - w))));
    for (const PFace& f : P.f) { V3 a{ 0, 0, 0 }; for (int w : f.loop) a = a + P.v[w]; in.push_back(a * (1.0 / f.loop.size()) - f.n * step); }
    for (const V3& p : in) {
      if (P.phi(p) > -0.25 * step) continue;
      for (int k = 0; k <= 12; k++) {
        const double t = ta + (tb - ta) * (k + (k && k < 12 ? 0.137 : 0)) / 12.0;
        const V3 at = m.at(t).at(p);
        looked++;
        if (!R.inside(at) && !R.behindNearest(at)) refuse("krn.err.sweep_unverified", "swept_is_outside");
      }
    }
  }
  if (looked < 20 || undecided * 50 > looked) refuse("krn.err.sweep_unverified", "undecided");
  return looked;
}

double sizeOf(SmBrep* b) { SmPoint3d lo, hi; check(SmApiBrepBoundingBox(b, TRUE, lo, hi), "box"); return std::max(1e-9, len(from(hi) - from(lo))); }

// the convex parts of the last tools asked about (a solid's handle is not given out twice)
std::map<int, std::vector<Poly>> g_parts;
const std::vector<Poly>& partsOf(int h) {
  auto it = g_parts.find(h);
  if (it != g_parts.end()) return it->second;
  SmBrep* tool = get(h);
  SmBoolean solid = FALSE; SmApiBrepIsManifoldSolid(tool, solid);
  if (solid != TRUE) refuse("krn.err.not_solid", "motion_sweep");
  if (g_parts.size() > 16) g_parts.clear();
  return g_parts[h] = convexParts(tool, sizeOf(tool));
}

SmBrep* named(SmBrep* r, const std::string& tag) {
  SmTArray<SmFace*> rf; faces(r, rf);
  for (ULONG i = 0; i < rf.GetSize(); i++) { const std::string n = nameIdOf(rf[i]) ? nameOf(rf[i]) : "sweep.side"; setName(rf[i], tagOf(tag, n.rfind("sweep.", 0) == 0 ? n.substr(6) : n)); }
  return r;
}

}   // namespace

/// The convex parts of the flat-faced solid `h`: how many there are (refused, where "poly_tool", for a solid with a curved face
/// or edge).
std::string opMotionPolyParts(int h) {
  return runJson([&] { Json j; j.key("parts").i((long)partsOf(h).size()); return j.s; });
}

/// What convex part `part` of the flat-faced solid `h` passes through in the motion `steps` (see motionFrom) over [ta, tb] of its
/// time, as a solid. NOT verified: `motionPolyVerify` does that.
std::string opMotionPoly(int h, val steps, int part, double ta, double tb, std::string tag) {
  return runJson([&] {
    const Mot m = motionFrom(steps);
    if (!(ta >= 0 && tb <= 1 && tb > ta)) refuse("krn.err.bad_size", "motion_span");
    const std::vector<Poly>& parts = partsOf(h);
    if (part < 0 || part >= (int)parts.size()) refuse("krn.err.bad_size", "motion_part");
    const double size = sizeOf(get(h));
    bool direct = false;
    std::vector<SmBrep*> ws = spanSolid(parts[part], m, ta, tb, size, direct);
    if (direct) return solidJson(put(named(ws[0], tag)));
    SmBrep* r = nullptr;
    try { r = partAt(parts[part], m, ta, size); } catch (...) { for (SmBrep* w : ws) delete w; throw; }
    for (size_t k = 0; k < ws.size(); k++) {
      SmBrep* out = nullptr;
      SmApiStatus st = (SmApiStatus)-1;
      try { st = SmApiBoolean(r, ws[k], SM_BO_UNION, out); } catch (...) { st = (SmApiStatus)-1; out = nullptr; }
      if (st != SM_SUCCESS || !out) { delete r; for (size_t q = k; q < ws.size(); q++) delete ws[q]; throw Fail{ "krn.err.sweep_solid", (long)st, "poly_union" }; }
      r = out;
      SmBoolean solid = FALSE; SmApiBrepIsManifoldSolid(r, solid);
      if (solid != TRUE) { delete r; for (size_t q = k + 1; q < ws.size(); q++) delete ws[q]; throw Fail{ "krn.err.sweep_solid", (long)k, "poly_union_open: " + std::to_string(k) + " of " + std::to_string(ws.size()) }; }
    }
    return solidJson(put(named(r, tag)));
  });
}

/// What the flat-faced solid `h` (part `part`, or all of it: -1) passes through over [ta, tb], by our own arrangement
/// (bind_arrange.cpp): the candidate faces of every part (spanSolid with `arr`) are cut where they cross, the pieces with the
/// swept set on one side and not on the other are kept (the exact membership, asked 5e-4 of the solid's size off each piece) and
/// sewn. `fine`: the solid's size over the arrangement's mesh step. NOT verified: `motionPolyVerify` does that.
std::string opMotionPolyArranged(int h, val steps, int part, double ta, double tb, double fine, double near, std::string tag) {
  return runJson([&] {
    const Mot m = motionFrom(steps);
    if (!(ta >= 0 && tb <= 1 && tb > ta) || !(fine >= 8 && fine <= 512)) refuse("krn.err.bad_size", "motion_span");
    const std::vector<Poly>& all = partsOf(h);
    if (part < -1 || part >= (int)all.size()) refuse("krn.err.bad_size", "motion_part");
    std::vector<Poly> parts; if (part < 0) parts = all; else parts.push_back(all[part]);
    const double size = sizeOf(get(h)), step = (near > 0 ? near : 5e-4) * size;
    Shell sh; sh.track = false;
    for (const Poly& P : parts) { bool direct = false; spanSolid(P, m, ta, tb, size, direct, &sh); }
    // a plane for every face that slides in itself, once, wide enough for everything swept
    std::vector<Flat> planes;
    for (const Flat& f : sh.flats) {
      bool have = false;
      for (const Flat& q : planes) if (len(cross(q.n, f.n)) < 1e-9 && std::fabs(dot(q.n, f.p - q.p)) < sh.tol) have = true;
      if (!have) planes.push_back(f);
    }
    if (!planes.empty()) {
      std::vector<V3> at;
      const int N = std::min(2048, std::max(64, (int)std::ceil(48 * m.rate * (tb - ta))));
      for (int k = 0; k <= N; k++) { const Rigid r = m.at(ta + (tb - ta) * k / N); for (const Poly& P : parts) for (const V3& w : P.v) at.push_back(r.at(w)); }
      for (const Flat& f : planes) {
        const V3 x = perp(f.n), y = cross(f.n, x);
        double x0 = 1e300, x1 = -1e300, y0 = 1e300, y1 = -1e300;
        for (const V3& w : at) { const double a = dot(w - f.p, x), b = dot(w - f.p, y); x0 = std::min(x0, a); x1 = std::max(x1, a); y0 = std::min(y0, b); y1 = std::max(y1, b); }
        const double pad = 0.03 * size + 0.02 * std::max(x1 - x0, y1 - y0);
        x0 -= pad; x1 += pad; y0 -= pad; y1 += pad;
        sh.polygon({ f.p + x * x0 + y * y0, f.p + x * x1 + y * y0, f.p + x * x1 + y * y1, f.p + x * x0 + y * y1 }, "sweep.flat");
      }
    }
    if (!sh.sheets.a.GetSize()) refuse("krn.err.sweep_solid", "poly_empty");
    std::vector<SmFace*> fs; std::vector<std::string> names;
    for (ULONG i = 0; i < sh.sheets.a.GetSize(); i++) {
      SmTArray<SmFace*> f; faces(sh.sheets.a[i], f);
      if (f.GetSize() != 1) refuse("krn.err.sweep_solid", "poly_sheet");
      fs.push_back(f[0]); names.push_back(sh.names[i]);
    }
    auto in = [&](V3 x) { return member(parts, m, ta, tb, x, 0.25 * step) == 1; };
    Owned pieces; std::vector<std::string> pieceNames; std::string why;
    struct Touch { double was; Touch() : was(g_arrangeTouch) { g_arrangeTouch = 20; } ~Touch() { g_arrangeTouch = was; } } touch;
    if (!arrangeOuter(fs, names, size, in, step, pieces.a, pieceNames, why, fine)) throw Fail{ "krn.err.sew_open", 0, "arrange: " + why };
    SmBrep* r = stitched(pieces.a, pieceNames, why);
    if (!r) throw Fail{ "krn.err.sew_open", 0, "arrange: " + why };
    return solidJson(put(named(r, tag)));
  });
}

/// The solid `result` held against what the flat-faced solid `h` (part `part`, or all of it: -1) passes through over [ta, tb].
/// Refused (krn.err.sweep_unverified) when it is not that.
std::string opMotionPolyVerify(int result, int h, val steps, int part, double ta, double tb) {
  return runJson([&] {
    const Mot m = motionFrom(steps);
    if (!(ta >= 0 && tb <= 1 && tb > ta)) refuse("krn.err.bad_size", "motion_span");
    const std::vector<Poly>& all = partsOf(h);
    if (part < -1 || part >= (int)all.size()) refuse("krn.err.bad_size", "motion_part");
    std::vector<Poly> parts; if (part < 0) parts = all; else parts.push_back(all[part]);
    SmBrep* r = get(result);
    SmBoolean ok = FALSE; SmApiBrepIsManifoldSolid(r, ok);
    if (ok != TRUE) refuse("krn.err.sweep_unverified", "not_solid");
    const int looked = verify(r, parts, m, ta, tb, sizeOf(get(h)));
    Json j; j.key("looked").i(looked); return j.s;
  });
}

}   // namespace krn

EMSCRIPTEN_BINDINGS(cadcraft_smlib_motion) {
  using namespace emscripten;
  function("motionPolyParts", &krn::opMotionPolyParts);
  function("motionPoly", &krn::opMotionPoly);
  function("motionPolyVerify", &krn::opMotionPolyVerify);
  function("motionPolyArranged", &krn::opMotionPolyArranged);
}

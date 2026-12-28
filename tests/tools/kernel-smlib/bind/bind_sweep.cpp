// SPDX-License-Identifier: Apache-2.0
// bind_sweep.cpp — CadCraft's sweep of a SOLID along a rigid motion (SMLib has no such call). Ours (Apache-2.0); it uses SMLib's
// surfaces, imprint, face copy, merge, stitch, Booleans, closest point and point classification.
//
// The motion is a one-parameter group, t in [0, 1]: a slide (u), a turn (angle about a line) or a screw (a turn plus an advance
// along the same line). Its velocity field V(x) = w × (x − o) + u does not change with t, so the curve along which the moving
// solid touches its own envelope is fixed on the solid: it is the zero set of f = N · V (N the outward normal). Faces are split
// along it (imprint), the pieces are "front" (f > 0, material enters through them) or not, and
//
//   way 1:  one shell = the other faces where the motion starts + the front faces where it ends + the edges between the two
//           swept along the motion (no Boolean);
//   way 2:  the solid at its start united with, for the front faces, the solid bounded by them at both ends and their rim swept
//           (Sweep(B) = B(0) ∪ Sweep(front of B): a point enters a moving solid through its front).
//
// A long turn is cut into pieces of at most `step` radians, united one after another.
//
// NOTHING IS HANDED OUT UNVERIFIED. Points of every face of the result are stepped out and in along the outward normal and the
// membership of each in the swept set, "some t has M(t)^-1 q inside the solid", is decided by branch and bound over t with the
// signed distance to the solid (it moves no faster than the fastest point of the solid). Outside must be outside, inside inside,
// and points of the moving solid at sample times must not lie outside the result.

#include "smlib_bind.h"

#include <SmPointClass.h>
#include <SmPrimitiveCreation.h>
#include <SmShell.h>
#include <SmLoop.h>
#include <SmEdgeuse.h>
#include <SmLoopuse.h>

#include <algorithm>
#include <chrono>
#include <map>

#include <functional>

namespace krn {

SmBrep* sweepSheetOf(SmSurface* s, const SmExtent2d& domain);                                  // bind_surface.cpp
SmSurface* sweepCarried(SmBSplineCurve* c, V3 o, V3 z, double angle, V3 advance, double tol);   // bind_surface.cpp
std::string sweepSewn(SmTArray<SmBrep*>& sheets, const std::vector<std::string>& names);        // bind_surface.cpp
std::string opDispose(int h);                                                                    // bind_core.cpp
SmBSplineSurface* sweepNet(const std::vector<double>& ku, const std::vector<double>& kv, const std::vector<V3>& cps, size_t nu, size_t nv);   // bind_surface.cpp

bool arrangeOuter(const std::vector<SmFace*>& faces_, const std::vector<std::string>& names, double size, const std::function<bool(V3)>& in, double step, SmTArray<SmBrep*>& out, std::vector<std::string>& outNames, std::string& why, double fine);
bool arrangeCutFace(SmFace* face, const std::vector<std::vector<std::pair<double, double>>>& runs, const std::function<double(double, double)>* f, double size, double reach, SmTArray<SmBrep*>& out, std::vector<std::pair<double, double>>& samples, std::string& why, double fine);

extern int g_arrangeDebug;
namespace {

const double TAU = 2 * PI;

struct Motion {
  V3 o{ 0, 0, 0 }, z{ 0, 0, 1 }, u{ 0, 0, 0 };   // axis point, unit axis, the whole advance / slide
  double angle = 0;                                 // the whole turn (radians, >= 0)
  V3 turn(V3 p, double a) const {                   // p turned by a about the axis
    V3 q = p - o; const double c = std::cos(a), s = std::sin(a);
    return o + q * c + cross(z, q) * s + z * (dot(z, q) * (1 - c));
  }
  V3 at(V3 p, double t) const { return turn(p, angle * t) + u * t; }
  V3 back(V3 q, double t) const { return turn(q - u * t, -angle * t); }
  V3 vel(V3 x) const { return cross(z * angle, x - o) + u; }
  bool turning() const { return angle > 0; }
};

struct Owned {
  SmTArray<SmBrep*> a;
  ~Owned() { for (ULONG i = 0; i < a.GetSize(); i++) delete a[i]; }
};

void moveBrep(SmBrep* b, const Motion& m, double t) {
  const V3 p = m.at({ 0, 0, 0 }, t), x = m.turn(m.o + V3{ 1, 0, 0 }, m.angle * t) - m.o, y = m.turn(m.o + V3{ 0, 1, 0 }, m.angle * t) - m.o;
  SmAxis2Placement pl;
  if (pl.SetCanonical(sm(p), sm(unit(x)), sm(unit(y))) != SM_SUCCESS) refuse("krn.err.frame", "sweep_move");
  check(SmApiTransform(b, pl), "sweep_move");
}

int outward(const SmFace* f) {
  SmFaceuse* a = nullptr; SmFaceuse* b = nullptr; f->GetFaceuses(a, b);
  auto out = [](SmFaceuse* u) { if (!u) return false; SmRegion* r = u->GetRegion(); return r && (r->IsInfiniteRegion() == TRUE || r->IsVoid() == TRUE); };
  const bool oa = out(a), ob = out(b);
  if (oa == ob) refuse("krn.err.sweep_solid", "face_side");
  return (oa ? a : b)->GetOrientation() == SM_OT_SAME ? 1 : -1;
}

/// The surface at (u, v): point, its two derivatives. false where it cannot be evaluated.
bool evalAt(const SmSurface* s, double u, double v, V3& p, V3& du, V3& dv) {
  SmVector3d q, a, b;
  if (SmApiEvaluateSurfaceDerivatives(s, SmPoint2d(u, v), q, a, b) != SM_SUCCESS) return false;
  p = from(q); du = from(a); dv = from(b); return true;
}
/// The unit normal of the surface at (u, v), in SMLib's sense; at a pole the normal just inside the domain.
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

struct FaceFn {
  const SmSurface* s; SmExtent2d d; int sign; const Motion* m;
  double operator()(double u, double v) const {
    V3 p, n;
    if (!normalAt(s, d, u, v, p, n)) return 0;
    return dot(n, m->vel(p)) * sign;
  }
};

double speedScale(const Motion& m, V3 lo, V3 hi) {
  double v = 0;
  for (int i = 0; i < 8; i++) v = std::max(v, len(m.vel({ i & 1 ? hi.x : lo.x, i & 2 ? hi.y : lo.y, i & 4 ? hi.z : lo.z })));
  return v;
}

// ------------------------------------------------------------------------------------------------ the grazing curves of a face

struct UV { double u, v; };
struct Chain { std::vector<UV> p; bool closed = false; };

/// The zero set of f on the face's parameter box as polylines (marching squares, crossings bisected), periodic sides joined.
std::vector<Chain> zeroChains(const FaceFn& f, double eps, bool wrapU, bool wrapV, bool neat) {
  const int N = 96;
  // a side that is not periodic is sampled a hair inside: a face whose border itself grazes (f = 0 all along it) has no curve there
  // to cut, and its zeros would join the curves that do cut it
  const double iu = wrapU || !neat ? 0 : 1e-5 * (f.d.GetMax().x - f.d.GetMin().x), iv = wrapV || !neat ? 0 : 1e-5 * (f.d.GetMax().y - f.d.GetMin().y);
  const double u0 = f.d.GetMin().x + iu, u1 = f.d.GetMax().x - iu, v0 = f.d.GetMin().y + iv, v1 = f.d.GetMax().y - iv;
  // round a periodic side the grid starts part of a cell in, so that curves which cross at the usual places (a seam, a quarter)
  // cross inside a cell
  auto U = [&](double i) { double u = u0 + (u1 - u0) * (i + (wrapU && neat ? 0.3137 : 0)) / N; return wrapU && u > u1 ? u - (u1 - u0) : u; };
  auto V = [&](double j) { double v = v0 + (v1 - v0) * (j + (wrapV && neat ? 0.3137 : 0)) / N; return wrapV && v > v1 ? v - (v1 - v0) : v; };
  std::vector<double> val((N + 1) * (N + 1));
  auto at = [&](int i, int j) -> double& { return val[i * (N + 1) + j]; };
  for (int i = 0; i <= N; i++) for (int j = 0; j <= N; j++) { double x = f(U(i), V(j)); at(i, j) = std::fabs(x) <= eps ? 0 : x; }
  auto pos = [&](int i, int j) { return at(i, j) >= 0; };
  // a node key on a grid edge: horizontal (along u) 0, vertical 1
  auto key = [&](int dir, int i, int j) { if (wrapU && i == N) i = 0; if (wrapV && j == N) j = 0; return (long)((i * (N + 1) + j) * 2 + dir); };
  std::map<long, UV> node;
  auto cross_ = [&](int dir, int i, int j) {
    const long k = key(dir, i, j);
    if (node.count(k)) return k;
    double a = 0, b = 1; const bool pa = pos(i, j);
    for (int it = 0; it < 48; it++) {
      const double c = 0.5 * (a + b);
      double x = dir == 0 ? f(U(i + c), V(j)) : f(U(i), V(j + c));
      if (std::fabs(x) <= eps) x = 0;
      if ((x >= 0) == pa) a = c; else b = c;
    }
    const double c = 0.5 * (a + b);
    node[k] = dir == 0 ? UV{ U(i + c), V(j) } : UV{ U(i), V(j + c) };
    return k;
  };
  std::multimap<long, long> link;
  // do two branches of f = 0 cross in the cell (i, j): is there a point in it where f and its gradient both vanish?
  auto crossing = [&](int i, int j) {
    double a = 0.5, b = 0.5, big = 0;
    for (int k = 0; k < 4; k++) big = std::max(big, std::fabs(at(i + (k & 1), j + (k >> 1))));
    auto g = [&](double x, double y) { return f(U(i + x), V(j + y)); };
    const double h = 1e-3;
    for (int it = 0; it < 12; it++) {
      const double c = g(a, b), xp = g(a + h, b), xm = g(a - h, b), yp = g(a, b + h), ym = g(a, b - h);
      const double gx = (xp - xm) / (2 * h), gy = (yp - ym) / (2 * h), xx = (xp - 2 * c + xm) / (h * h), yy = (yp - 2 * c + ym) / (h * h);
      const double xy = (g(a + h, b + h) - g(a + h, b - h) - g(a - h, b + h) + g(a - h, b - h)) / (4 * h * h), det = xx * yy - xy * xy;
      if (det == 0) break;
      a -= (gx * yy - gy * xy) / det; b -= (gy * xx - gx * xy) / det;
      if (!(a > -0.5 && a < 1.5 && b > -0.5 && b < 1.5)) return false;
    }
    return std::fabs(g(a, b)) <= std::max(eps, 1e-6 * big);
  };
  for (int i = 0; i < N; i++) for (int j = 0; j < N; j++) {
    std::vector<long> x;
    const bool a = pos(i, j), b = pos(i + 1, j), c = pos(i + 1, j + 1), d = pos(i, j + 1);
    if (a != b) x.push_back(cross_(0, i, j));
    if (b != c) x.push_back(cross_(1, i + 1, j));
    if (c != d) x.push_back(cross_(0, i, j + 1));
    if (d != a) x.push_back(cross_(1, i, j));
    if (x.size() == 4 && neat && crossing(i, j)) { link.insert({ x[0], x[2] }); link.insert({ x[1], x[3] }); }   // two curves cross: straight on
    else if (x.size() == 4) {                                    // a saddle cell: paired by the middle's sign
      const bool mid = f(U(i + 0.5), V(j + 0.5)) >= 0;
      if (mid == a) { link.insert({ x[0], x[1] }); link.insert({ x[2], x[3] }); }
      else { link.insert({ x[0], x[3] }); link.insert({ x[1], x[2] }); }
    } else if (x.size() == 2) link.insert({ x[0], x[1] });
  }
  std::map<long, std::vector<long>> nb;
  for (auto& l : link) { nb[l.first].push_back(l.second); nb[l.second].push_back(l.first); }
  std::map<long, bool> used;
  std::vector<Chain> out;
  auto walk = [&](long start) {
    Chain ch; long prev = -1, cur = start;
    while (true) {
      used[cur] = true; ch.p.push_back(node[cur]);
      long next = -1;
      for (long q : nb[cur]) if (q != prev && !used[q]) { next = q; break; }
      if (next < 0) { for (long q : nb[cur]) if (q == start && q != prev && ch.p.size() > 2) ch.closed = true; break; }
      prev = cur; cur = next;
    }
    out.push_back(ch);
  };
  for (auto& e : nb) if (e.second.size() == 1 && !used[e.first]) walk(e.first);
  for (auto& e : nb) if (!used[e.first]) walk(e.first);
  return out;
}

/// A uv point moved onto f = 0 by Newton along f's gradient.
UV snap(const FaceFn& f, UV q) {
  const double hu = 1e-6 * (f.d.GetMax().x - f.d.GetMin().x), hv = 1e-6 * (f.d.GetMax().y - f.d.GetMin().y);
  for (int it = 0; it < 30; it++) {
    const double x = f(q.u, q.v);
    const double gu = (f(q.u + hu, q.v) - f(q.u - hu, q.v)) / (2 * hu), gv = (f(q.u, q.v + hv) - f(q.u, q.v - hv)) / (2 * hv);
    const double su = gu * (f.d.GetMax().x - f.d.GetMin().x), sv = gv * (f.d.GetMax().y - f.d.GetMin().y), g2 = su * su + sv * sv;
    if (!(g2 > 0)) break;
    const double du = -x * su / g2 * (f.d.GetMax().x - f.d.GetMin().x), dv = -x * sv / g2 * (f.d.GetMax().y - f.d.GetMin().y);
    q.u = std::min(f.d.GetMax().x, std::max(f.d.GetMin().x, q.u + du));
    q.v = std::min(f.d.GetMax().y, std::max(f.d.GetMin().y, q.v + dv));
    if (std::fabs(du) < 1e-13 && std::fabs(dv) < 1e-13) break;
  }
  return q;
}

SmBSplineCurve* interp(const std::vector<V3>& pts) {
  SmTArray<SmPoint3d> p; for (const V3& q : pts) p.Add(sm(q));
  SmCurve* c = nullptr;
  SmApiStatus st = SmApiCreateCurveInterpPoints(p, c, SM_CP_CHORDLENGTH);
  if (st != SM_SUCCESS || !c || !c->IsKindOf(SmBSplineCurve_TYPE)) { delete c; throw Fail{ "krn.err.sweep_solid", (long)st, "graze_curve" }; }
  return (SmBSplineCurve*)c;
}

/// A chain cut where it turns sharply on the surface (two curves of grazing meeting in a corner, at a pole say): each piece is
/// smooth, which its ribbon needs.
std::vector<Chain> atCorners(const FaceFn& f, const Chain& ch, double size) {
  std::vector<V3> p; std::vector<UV> q;
  for (const UV& w : ch.p) {
    V3 x, n;
    if (!normalAt(f.s, f.d, w.u, w.v, x, n)) continue;
    if (!p.empty() && len(x - p.back()) < 1e-6 * size) continue;
    p.push_back(x); q.push_back(w);
  }
  std::vector<Chain> out{ Chain{} };
  for (size_t i = 0; i < p.size(); i++) {
    out.back().p.push_back(q[i]);
    if (i && i + 1 < p.size() && dot(unit(p[i] - p[i - 1]), unit(p[i + 1] - p[i])) < 0.5) { out.push_back(Chain{}); out.back().p.push_back(q[i]); }
  }
  if (out.size() == 1) out[0].closed = ch.closed;
  return out;
}

/// How far (times the solid's size) a cutting ribbon steps off the face: smaller for a thin wall, where a long ribbon meets the far side.
double ribbonStep = 0.01;

/// The ribbon that cuts a face along one grazing chain: ruled between the chain's points stepped off the surface both ways.
SmBrep* ribbonOf(const FaceFn& f, const Chain& ch, double size) {
  const int PER = 240;
  std::vector<double> s{ 0 };
  std::vector<UV> q = ch.p;
  if (ch.closed) q.push_back(q.front());
  V3 prev, n;
  if (!normalAt(f.s, f.d, q[0].u, q[0].v, prev, n)) refuse("krn.err.sweep_solid", "graze_point");
  for (size_t i = 1; i < q.size(); i++) { V3 p; if (!normalAt(f.s, f.d, q[i].u, q[i].v, p, n)) p = prev; s.push_back(s.back() + len(p - prev)); prev = p; }
  const double L = s.back();
  if (!(L > 1e-7 * size)) return nullptr;
  const int count = std::max(16, (int)std::ceil(PER * std::min(1.0, L / size)));
  std::vector<V3> mid, nor;
  size_t k = 0;
  auto wrapStep = [&](double a, double b, double span, double t) { double d = b - a; if (std::fabs(d) > span / 2) d -= d > 0 ? span : -span; double r = a + d * t; return r; };
  for (int i = 0; i <= count; i++) {
    const double at = L * i / count;
    while (k + 2 < s.size() && s[k + 1] < at) k++;
    const double t = s[k + 1] > s[k] ? (at - s[k]) / (s[k + 1] - s[k]) : 0;
    const double spanU = f.d.GetMax().x - f.d.GetMin().x, spanV = f.d.GetMax().y - f.d.GetMin().y;
    UV w{ wrapStep(q[k].u, q[k + 1].u, spanU, t), wrapStep(q[k].v, q[k + 1].v, spanV, t) };
    if (w.u < f.d.GetMin().x) w.u += spanU; if (w.u > f.d.GetMax().x) w.u -= spanU;
    if (w.v < f.d.GetMin().y) w.v += spanV; if (w.v > f.d.GetMax().y) w.v -= spanV;
    w = snap(f, w);
    V3 p, nn;
    if (!normalAt(f.s, f.d, w.u, w.v, p, nn)) refuse("krn.err.sweep_solid", "graze_point");
    if (!mid.empty() && len(p - mid.back()) < 1e-9 * size) continue;
    mid.push_back(p); nor.push_back(nn);
  }
  if (mid.size() < 4) return nullptr;
  const double h = ribbonStep * size;
  const bool closed = ch.closed || len(mid.front() - mid.back()) < 1e-7 * size;
  if (!closed) {                                   // run on a little past both ends so the cut reaches the face's border
    const size_t z = mid.size() - 1;
    V3 a = mid[0] + unit(mid[0] - mid[1]) * h, b = mid[z] + unit(mid[z] - mid[z - 1]) * h;
    mid.insert(mid.begin(), a); nor.insert(nor.begin(), nor[0]);
    mid.push_back(b); nor.push_back(nor.back());
  } else { mid.back() = mid.front(); nor.back() = nor.front(); }
  std::vector<V3> lo, up;
  for (size_t i = 0; i < mid.size(); i++) { lo.push_back(mid[i] - nor[i] * h); up.push_back(mid[i] + nor[i] * h); }
  SmBSplineCurve* a = interp(lo); SmBSplineCurve* b = nullptr;
  try { b = interp(up); } catch (...) { delete a; throw; }
  SmBSplineSurface* srf = nullptr;
  SmStatus st = SmBSplineSurface::CreateRuledSurface(ctx(), *a, *b, SM_SP_V, srf);
  delete a; delete b;
  if (st != SM_SUCCESS || !srf) throw Fail{ "krn.err.sweep_solid", (long)st, "ribbon" };
  return sweepSheetOf(srf, srf->GetNaturalUVDomain());
}

/// Points of a face on a grid of its parameter box, kept where they lie on the face itself.
std::vector<V3> facePoints(SmFace* f, int n, double tol0 = 0) {      // tol0: 1e-7 (1 + the solid's box diagonal), when the caller has it
  const SmSurface* s = f->GetSurface(); const SmExtent2d d = f->GetUVDomain();
  std::vector<V3> out;
  try { out.push_back(insidePoint(f)); } catch (const Fail&) { }             // a face SMLib finds no point in: the grid alone
  double tol = tol0;
  if (!(tol > 0)) { SmPoint3d lo, hi; check(SmApiBrepBoundingBox(f->GetBrep(), TRUE, lo, hi), "box"); tol = 1e-7 * (1 + len(from(hi) - from(lo))); }
  for (int i = 0; i < n; i++) for (int j = 0; j < n; j++) {
    V3 p, a, b;
    if (!evalAt(s, d.GetMin().x + (d.GetMax().x - d.GetMin().x) * (i + 0.5137) / n, d.GetMin().y + (d.GetMax().y - d.GetMin().y) * (j + 0.4871) / n, p, a, b)) continue;
    if (distToFace(f, p) < tol) out.push_back(p);
  }
  return out;
}

/// f's sign over a face: 1 front, -1 back, 0 the face slides along itself. 2: both signs (not split).
int faceWay(SmFace* f, const Motion& m, double eps) {
  const int sg = outward(f);
  int plus = 0, minus = 0;
  for (const V3& p : facePoints(f, 7)) {
    SmTArray<SmPoint2d> uv; SmPoint3d c; double d = 0;
    if (SmApiSurfaceClosestPoint(f->GetSurface(), sm(p), c, uv, d) != SM_SUCCESS || !uv.GetSize()) continue;
    V3 q, n;
    if (!normalAt(f->GetSurface(), f->GetSurface()->GetNaturalUVDomain(), uv[0].x, uv[0].y, q, n)) continue;
    const double x = dot(n, m.vel(p)) * sg;
    if (x > eps) plus++; else if (x < -eps) minus++;
  }
  if (plus && minus) return 2;
  return plus ? 1 : minus ? -1 : 0;
}

/// (debug) every face's loops as their edges' ends in (u, v)
void dumpFaces(SmBrep* b, const char* label) {
  SmTArray<SmFace*> fs; faces(b, fs);
  for (ULONG i = 0; i < fs.GetSize(); i++) {
    const SmExtent2d d = fs[i]->GetUVDomain(); SmTArray<SmLoop*> loops; fs[i]->GetLoops(loops);
    printf("%s: face %d %s, domain u %.5g..%.5g v %.5g..%.5g, %s, %d loops\n", label, (int)i, nameIdOf(fs[i]) ? nameOf(fs[i]).c_str() : "?", d.GetMin().x, d.GetMax().x, d.GetMin().y, d.GetMax().y, fs[i]->GetSurface()->IsKindOf(SmBSplineSurface_TYPE) ? "spline" : "analytic", (int)loops.GetSize());
    for (ULONG l = 0; l < loops.GetSize(); l++) {
      SmTArray<SmEdgeuse*> eus; loops[l]->GetEdgeuses(eus);
      printf("   loop %d (%d edge uses):", (int)l, (int)eus.GetSize());
      for (ULONG k = 0; k < eus.GetSize(); k++) {
        SmBSplineCurve* c = nullptr; if (eus[k]->GetOrCreateUVTrimCurve(c) != SM_SUCCESS || !c) { printf(" [no uv]"); continue; }
        const SmExtent1d iv = c->GetNaturalInterval(); SmPoint3d a, e; c->EvaluatePoint(iv.GetMin(), a); c->EvaluatePoint(iv.GetMax(), e);
        const SmEdge* ed = eus[k]->GetEdge(); const SmVertex* va = ed->GetStartVertex(); const SmVertex* vb = ed->GetEndVertex();
        printf(" [%s (%.5g %.5g)>(%.5g %.5g) edge %p len3d %.4g]", eus[k]->GetOrientation() == SM_OT_SAME ? "+" : "-", a.x, a.y, e.x, e.y, (void*)ed, va && vb ? len(from(va->GetPoint()) - from(vb->GetPoint())) : -1.0);
      }
      printf("\n");
    }
  }
}

/// The solid with its faces split along the grazing curves of the motion.
SmBrep* split(const SmBrep* tool, const Motion& m, double size, double eps, bool neat) {
  SmBrep* b = copyOf(tool);
  // again for the faces an imprint left with both signs (it can miss a cut where curves cross): at most three rounds
  try { for (int round = 0; round < (neat ? 3 : 1); round++) {
    SmTArray<SmFace*> fs; faces(b, fs);
    Owned cuts;
    for (ULONG i = 0; i < fs.GetSize(); i++) {
      if (round && faceWay(fs[i], m, eps * 1e4) != 2) continue;
      const SmSurface* s = fs[i]->GetSurface();
      const SmExtent2d d = fs[i]->GetUVDomain();
      FaceFn f{ s, d, outward(fs[i]), &m };
      auto closedIn = [&](bool inU) {
        for (int k = 1; k < 5; k++) {
          V3 p, q, a, c;
          const double x = inU ? d.GetMin().y + (d.GetMax().y - d.GetMin().y) * k / 5.3 : d.GetMin().x + (d.GetMax().x - d.GetMin().x) * k / 5.3;
          if (!evalAt(s, inU ? d.GetMin().x : x, inU ? x : d.GetMin().y, p, a, c) || !evalAt(s, inU ? d.GetMax().x : x, inU ? x : d.GetMax().y, q, a, c)) return false;
          if (len(p - q) > 1e-7 * size) return false;
        }
        return true;
      };
      const bool roundU = closedIn(true), roundV = closedIn(false);
      for (const Chain& whole : zeroChains(f, neat ? eps * 1e-3 : eps, roundU, roundV, neat)) for (const Chain& ch : neat ? atCorners(f, whole, size) : std::vector<Chain>{ whole }) {
        if (ch.p.size() < 2) continue;
        // only where f really changes sign across the chain (a face touching zero is not cut); looked at in several places, as
        // one of them may be where two curves cross
        bool plus = false, minus = false;
        for (double share : neat ? std::vector<double>{ 0.5, 0.31, 0.73 } : std::vector<double>{ 0.5 }) {
          const size_t mid = std::min(ch.p.size() - 1, (size_t)(ch.p.size() * share));
          for (double step : { 0.02, -0.02 }) {
            const UV a = ch.p[mid ? mid - 1 : mid], c = ch.p[std::min(mid + 1, ch.p.size() - 1)], o = ch.p[mid];
            const double wu = d.GetMax().x - d.GetMin().x, wv = d.GetMax().y - d.GetMin().y;
            double tu = std::remainder(c.u - a.u, wu) / wu, tv = std::remainder(c.v - a.v, wv) / wv; const double l = std::hypot(tu, tv);
            if (!(l > 0)) continue;
            auto keep = [](double x, double lo, double hi, bool round) { if (round) { if (x < lo) x += hi - lo; else if (x > hi) x -= hi - lo; return x; } return std::min(hi, std::max(lo, x)); };
            const double x = f(keep(o.u - tv / l * step * wu, d.GetMin().x, d.GetMax().x, neat && roundU), keep(o.v + tu / l * step * wv, d.GetMin().y, d.GetMax().y, neat && roundV));
            if (x > eps) plus = true; else if (x < -eps) minus = true;
          }
        }
        if (!(plus && minus)) continue;
        SmBrep* r = ribbonOf(f, ch, size);
        if (r) cuts.a.Add(r);
      }
    }
    while (cuts.a.GetSize()) {
      SmBrep* r = cuts.a[cuts.a.GetSize() - 1];
      cuts.a.RemoveAt(cuts.a.GetSize() - 1, 1);
      SmBrep* out = nullptr;
      SmApiStatus st = SmApiBooleanWithOptions(b, r, SM_BO_UNION, FALSE, TRUE, FALSE, FALSE, FALSE, out);
      if (st != SM_SUCCESS || !out) { delete r; throw Fail{ "krn.err.sweep_solid", (long)st, "imprint" }; }
      b = out;
    }
  } } catch (...) { delete b; throw; }
  return b;
}

/// Faces of `b` (the ones listed) copied into a Brep of their own, one face each (so that the merge joins them).
/// A copied face keeps the part of its surface the face it was copied from uses. (CopyFaces hands back faces over their
/// surfaces' whole boxes; on a surface that closes on itself the kernel's ray then stops at the surface's first crossing, on
/// the far side of the face, and reports no hit: a point inside a correct solid was classified outside.)
/// Only for a sweep whose faces our own cut split (opSolidSweep sets it for that call): every other way is left exactly as it
/// was, so that nothing it builds, and nothing SMLib's cuts are handed, changes.
bool g_keepDomains = false;
struct KeepDomains { explicit KeepDomains(bool on) { g_keepDomains = on; } ~KeepDomains() { g_keepDomains = false; } };
void keepDomains(const SmTArray<SmFace*>& from, const SmTArray<SmFace*>& made) {
  if (!g_keepDomains || from.GetSize() != made.GetSize()) return;
  for (ULONG i = 0; i < from.GetSize(); i++) if (from[i]->GetSurface() && made[i]->GetSurface()) {
    const SmExtent2d a = from[i]->GetUVDomain(), z = made[i]->GetUVDomain(), n = from[i]->GetSurface()->GetNaturalUVDomain(), n2 = made[i]->GetSurface()->GetNaturalUVDomain();
    const bool same = n.GetMin().x == n2.GetMin().x && n.GetMax().x == n2.GetMax().x && n.GetMin().y == n2.GetMin().y && n.GetMax().y == n2.GetMax().y;
    const bool within = a.GetMin().x >= z.GetMin().x && a.GetMax().x <= z.GetMax().x && a.GetMin().y >= z.GetMin().y && a.GetMax().y <= z.GetMax().y && a.GetMax().x > a.GetMin().x && a.GetMax().y > a.GetMin().y;
    if (same && within) made[i]->SetUVDomain(a);
  }
}

void copies(SmBrep* b, const std::vector<SmFace*>& list, const Motion& m, double t, SmTArray<SmBrep*>& out) {
  for (SmFace* f : list) {
    SmBrep* one = new (ctx()) SmBrep(); one->SetTolerance(b->GetTolerance()); one->m_bEditingEnabled = TRUE; out.Add(one);
    SmTArray<SmFace*> some, made; some.Add(f);
    if (b->CopyFaces(some, one, &made, FALSE) != SM_SUCCESS) refuse("krn.err.sweep_solid", "copy_face");
    keepDomains(some, made);
    if (t != 0) moveBrep(one, m, t);
  }
}

/// A sweep that stays in one plane (a slide within the curve's plane, a turn square to the axis) as one planar face bounded by
/// the curve, the curve where it ends and the paths of its two ends: the sheet surface would be singular where the curve runs
/// along the motion. nullptr when the sweep is not planar.
SmBrep* planarSweep(const SmBSplineCurve* c, const Motion& m, double size) {
  if (len(m.u) > 0 && m.angle > 0) return nullptr;
  SmExtent1d iv = c->GetNaturalInterval();
  std::vector<V3> pts;
  for (int i = 0; i <= 12; i++) { SmPoint3d p; if (c->EvaluatePoint(iv.GetMin() + (iv.GetMax() - iv.GetMin()) * i / 12.0, p) != SM_SUCCESS) refuse("krn.err.sweep_solid", "edge_point"); pts.push_back(from(p)); }
  V3 n{ 0, 0, 0 };
  if (m.angle > 0) n = m.z;
  else {
    const V3 v = unit(m.u);
    for (const V3& p : pts) { V3 k = cross(v, p - pts[0]); if (len(k) > len(n)) n = k; }
    if (!(len(n) > 1e-9 * size)) return nullptr;
    n = unit(n);
  }
  for (const V3& p : pts) if (std::fabs(dot(p - pts[0], n)) > 1e-10 * size) return nullptr;
  SmTArray<SmCurve*> loop;
  try {
    SmCurve* a = nullptr; check(c->Copy(ctx(), a), "edge_copy"); loop.Add(a);
    SmCurve* b = nullptr; check(c->Copy(ctx(), b), "edge_copy"); loop.Add(b);
    const V3 p0 = m.at({ 0, 0, 0 }, 1), x = m.turn(m.o + V3{ 1, 0, 0 }, m.angle) - m.o, y = m.turn(m.o + V3{ 0, 1, 0 }, m.angle) - m.o;
    SmAxis2Placement pl;
    if (pl.SetCanonical(sm(p0), sm(unit(x)), sm(unit(y))) != SM_SUCCESS || ((SmBSplineCurve*)b)->Transform(pl) != SM_SUCCESS) refuse("krn.err.sweep_solid", "edge_move");
    for (const V3& e : { pts.front(), pts.back() }) {
      if (m.angle == 0) { SmLine* l = nullptr; check(SmLine::CreateLineSegment(ctx(), 3, sm(e), sm(e + m.u), l), "rail"); loop.Add(l); continue; }
      const V3 centre = m.o + m.z * dot(e - m.o, m.z), r = e - centre;
      if (!(len(r) > 1e-9 * size)) continue;                                    // on the axis: it stays
      loop.Add(new (ctx()) SmCircle(sm(centre), sm(unit(r)), sm(unit(cross(m.z, r))), SmExtent1d(0.0, std::min(360.0, m.angle * DEG)), len(r), 3, &ctx()));
    }
    SmBrep* sheet = new (ctx()) SmBrep(); SmTArray<SmFace*> made;
    SmStatus st = sheet->CreatePlanarFacesWith3DCurves(nullptr, loop, 1e-9 * size, made);
    if (st != SM_SUCCESS || made.GetSize() != 1) { delete sheet; throw Fail{ "krn.err.sweep_solid", (long)st, "planar_sweep" }; }
    return sheet;
  } catch (...) { for (ULONG i = 0; i < loop.GetSize(); i++) delete loop[i]; throw; }
}

/// The surface an edge sweeps in the motion (nullptr: the edge only slides along itself).
SmBrep* sweptCurve(SmBSplineCurve* spline, const Motion& m, double tol, double size) {   // consumes the curve
  try { SmBrep* flat = planarSweep(spline, m, size); if (flat) { delete spline; return flat; } } catch (...) { delete spline; throw; }
  SmSurface* s = nullptr;
  try { s = sweepCarried(spline, m.o, m.z, m.angle, m.u, tol); } catch (...) { delete spline; throw; }
  delete spline;
  return sweepSheetOf(s, s->GetNaturalUVDomain());
}

/// Where a turned curve meets the axis inside its ends: what it sweeps is pinched there, so it is swept in parts.
std::vector<double> axisMeets(const SmBSplineCurve* c, const Motion& m, double size) {
  std::vector<double> out;
  if (!(m.angle > 0) || len(m.u) > 0) return out;
  const SmExtent1d iv = c->GetNaturalInterval();
  const double a = iv.GetMin(), w = iv.GetMax() - a;
  auto off = [&](double t) { SmPoint3d p; if (c->EvaluatePoint(t, p) != SM_SUCCESS) return 1e300; const V3 r = from(p) - m.o; return len(r - m.z * dot(r, m.z)); };
  const int N = 400;
  for (int i = 1; i < N; i++) {
    const double y = off(a + w * i / N);
    if (!(y <= off(a + w * (i - 1) / N) && y < off(a + w * (i + 1) / N))) continue;
    double lo = a + w * (i - 1) / N, hi = a + w * (i + 1) / N;
    for (int it = 0; it < 80; it++) { const double x = lo + (hi - lo) / 3, z = hi - (hi - lo) / 3; if (off(x) < off(z)) hi = z; else lo = x; }
    const double t = 0.5 * (lo + hi);
    if (off(t) <= 1e-6 * size && t > a + 1e-3 * w && t < a + w - 1e-3 * w) out.push_back(t);
  }
  return out;
}

/// Where a curve that sweeps within a plane turns back on its own path (its tangent along the motion): each side of such a point
/// sweeps a region of its own, and in one surface they would lie folded over each other.
std::vector<double> foldPoints(const SmBSplineCurve* c, const Motion& m, double size) {
  std::vector<double> out;
  if (len(m.u) > 0 && m.angle > 0) return out;
  const SmExtent1d iv = c->GetNaturalInterval();
  const double a = iv.GetMin(), w = iv.GetMax() - a, h = 1e-7 * w;
  const int N = 200;
  std::vector<V3> pts;
  for (int i = 0; i <= N; i++) { SmPoint3d p; if (c->EvaluatePoint(a + w * i / N, p) != SM_SUCCESS) return out; pts.push_back(from(p)); }
  V3 n = m.angle > 0 ? m.z : V3{ 0, 0, 0 };
  if (!(m.angle > 0)) { for (const V3& p : pts) { V3 k = cross(unit(m.u), p - pts[0]); if (len(k) > len(n)) n = k; } if (!(len(n) > 1e-9 * size)) return out; n = unit(n); }
  for (const V3& p : pts) if (std::fabs(dot(p - pts[0], n)) > 1e-10 * size) return out;
  auto g = [&](double t) {
    SmPoint3d p, q; const double x = std::max(a, t - h), y = std::min(a + w, t + h);
    if (c->EvaluatePoint(x, p) != SM_SUCCESS || c->EvaluatePoint(y, q) != SM_SUCCESS) return 0.0;
    const V3 d = from(q) - from(p); const double l = len(d);
    return l > 0 ? dot(cross(d * (1 / l), m.vel(from(p))), n) / std::max(1e-12, len(m.vel(from(p)))) : 0.0;
  };
  for (int i = 0; i < N; i++) {
    double lo = a + w * (i + 0.013) / N, hi = a + w * (i + 1.013) / N; if (hi > a + w) hi = a + w;
    const double x = g(lo), y = g(hi);
    if (!((x > 1e-6 && y < -1e-6) || (x < -1e-6 && y > 1e-6))) continue;
    for (int it = 0; it < 60; it++) { const double mid = 0.5 * (lo + hi); if ((g(mid) > 0) == (x > 0)) lo = mid; else hi = mid; }
    const double t = 0.5 * (lo + hi);
    if (t > a + 1e-3 * w && t < a + w - 1e-3 * w) out.push_back(t);
  }
  return out;
}

void sweptSpline(SmBSplineCurve* spline, const Motion& m, double tol, double size, SmTArray<SmBrep*>& out);
void sweptEdge(const SmEdge* e, const Motion& m, double eps, double tol, double size, SmTArray<SmBrep*>& out) {
  SmCurve* cu = e->GetCurve(); SmExtent1d iv = e->GetInterval();
  if (!cu) return;
  double across = 0;
  const double h = 1e-6 * (iv.GetMax() - iv.GetMin());
  for (int i = 0; i <= 16; i++) {
    const double t = iv.GetMin() + (iv.GetMax() - iv.GetMin()) * i / 16.0;
    SmPoint3d p, a, c;
    if (cu->EvaluatePoint(t, p) != SM_SUCCESS || cu->EvaluatePoint(std::max(iv.GetMin(), t - h), a) != SM_SUCCESS || cu->EvaluatePoint(std::min(iv.GetMax(), t + h), c) != SM_SUCCESS) refuse("krn.err.sweep_solid", "edge_point");
    V3 d = from(c) - from(a); const double l = len(d);
    if (!(l > 0)) continue;
    across = std::max(across, len(cross(d * (1 / l), m.vel(from(p)))));
  }
  if (across <= eps) return;                               // also a degenerate edge (a pole)
  SmBSplineCurve* spline = nullptr;
  if (cu->IsKindOf(SmBSplineCurve_TYPE)) {
    SmCurve* k = nullptr; check(cu->Copy(ctx(), k), "edge_copy"); spline = (SmBSplineCurve*)k;
    if (spline->Trim(iv) != SM_SUCCESS) { delete spline; refuse("krn.err.sweep_solid", "edge_trim"); }
  } else {
    SmTArray<double> br; br.Add(iv.GetMin()); br.Add(iv.GetMax()); double gap = 0;
    if (cu->ApproximateCurve(ctx(), br, tol, gap, spline) != SM_SUCCESS || !spline) refuse("krn.err.sweep_solid", "edge_nurbs");
  }
  sweptSpline(spline, m, tol, size, out);
}

/// What a curve sweeps (consumes it), in parts where it meets the axis or folds over its own path.
void sweptSpline(SmBSplineCurve* spline, const Motion& m, double tol, double size, SmTArray<SmBrep*>& out) {
  std::vector<double> at = axisMeets(spline, m, size);
  for (double t : foldPoints(spline, m, size)) at.push_back(t);
  std::sort(at.begin(), at.end());
  if (at.empty()) { out.Add(sweptCurve(spline, m, tol, size)); return; }
  const SmExtent1d all = spline->GetNaturalInterval();
  at.insert(at.begin(), all.GetMin()); at.push_back(all.GetMax());
  try {
    for (size_t i = 0; i + 1 < at.size(); i++) {
      SmCurve* k = nullptr; check(spline->Copy(ctx(), k), "edge_copy");
      SmExtent1d part(at[i], at[i + 1]);
      if (((SmBSplineCurve*)k)->Trim(part) != SM_SUCCESS) { delete k; refuse("krn.err.sweep_solid", "edge_trim"); }
      out.Add(sweptCurve((SmBSplineCurve*)k, m, tol, size));
    }
  } catch (...) { delete spline; throw; }
  delete spline;
}

// ------------------------------------------------------------------------------------------------ membership in the swept set

long g_nDist = 0, g_nInside = 0, g_nBehind = 0, g_nMember = 0; double g_msDist = 0, g_msInside = 0;
struct Solid {
  SmBrep* b; double tol; V3 lo, hi;
  /// Points already classified, each with its distance to the boundary: everything nearer to one of them than that is on the
  /// same side (no boundary in between), and needs no classification of its own.
  struct Ball { V3 c; double r; bool in; };
  mutable std::vector<Ball> known; mutable size_t nextBall = 0;
  int sideKnown(V3 p) const { for (const Ball& k : known) { const V3 w = p - k.c; if (dot(w, w) < k.r * k.r) return k.in ? -1 : 1; } return 0; }
  void remember(V3 p, double d, bool in) const {
    const double r = d * (1 - 1e-9) - 2 * tol;
    if (!(r > 0)) return;
    if (known.size() < 1024) known.push_back({ p, r, in }); else { known[nextBall] = { p, r, in }; nextBall = (nextBall + 1) % known.size(); }
  }
  Solid(SmBrep* brep, double t) : b(brep), tol(t) {
    SmPoint3d a, c; check(SmApiBrepBoundingBox(brep, TRUE, a, c), "box");
    lo = from(a) - V3{ t, t, t }; hi = from(c) + V3{ t, t, t };
  }
  double boxDist(V3 p) const {
    const double x = std::max({ lo.x - p.x, 0.0, p.x - hi.x }), y = std::max({ lo.y - p.y, 0.0, p.y - hi.y }), z = std::max({ lo.z - p.z, 0.0, p.z - hi.z });
    return std::sqrt(x * x + y * y + z * z);
  }
  bool inside(V3 p) const {
    if (boxDist(p) > 0) return false;
    g_nInside++; const auto t0 = std::chrono::steady_clock::now();
    struct Tm { std::chrono::steady_clock::time_point t; ~Tm() { g_msInside += std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t).count(); } } tm{ t0 };
    SmPointClassification pc(SmZoneTol3d(tol), &ctx());
    if (b->Point3DClassify(sm(p), SmZoneTol3d(tol), TRUE, pc) != SM_SUCCESS) refuse("krn.err.sweep_solid", "classify");
    if (pc.GetPointClass() != SM_PC_REGION) return true;            // on the boundary
    SmRegion* r = (SmRegion*)pc.GetObject();
    return !(r->IsInfiniteRegion() == TRUE || r->IsVoid() == TRUE);
  }
  /// Is p behind the face nearest to it, along that face's normal? false also where the nearest point is on a face's border
  /// (the normal there says nothing).
  bool behindNearest(V3 p) const {
    g_nBehind++;
    SmTArray<SmFace*> fs; faces(b, fs);
    double best = 1e300; SmFace* f = nullptr;
    for (ULONG i = 0; i < fs.GetSize(); i++) { const double d = distToFace(fs[i], p); if (d < best) { best = d; f = fs[i]; } }
    if (!f) return false;
    SmTArray<SmPoint2d> uv; SmPoint3d c; double d = 0;
    V3 q, n;
    if (SmApiSurfaceClosestPoint(f->GetSurface(), sm(p), c, uv, d) != SM_SUCCESS || !uv.GetSize() || std::fabs(d - best) > tol) return false;
    if (distToFace(f, from(c)) > tol) return false;          // the foot is on the surface beyond the face: its normal says nothing
    if (!normalAt(f->GetSurface(), f->GetSurface()->GetNaturalUVDomain(), uv[0].x, uv[0].y, q, n)) return false;
    const V3 w = p - from(c);
    if (len(cross(w, n)) > 1e-4 * len(w) + tol) return false;   // the foot is on the surface's own edge, not square under p
    return dot(w, n) * outward(f) < 0;
  }
  double dist(V3 p) const {
    SmPoint3d c; double d = 1e300;
    g_nDist++; const auto t0 = std::chrono::steady_clock::now();
    if (SmApiGetClosestPoint(b, sm(p), c, d) != SM_SUCCESS) refuse("krn.err.sweep_solid", "distance");
    g_msDist += std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count();
    return d;
  }
};

/// A motion that is no one-parameter group: steps applied one after another to the solid, each a turn about a fixed line by an angle
/// a0 + a1 t + a2 t^2, or a slide by v0 + v1 t + v2 t^2, t in [0, 1] (a turn seen from a turning frame, a planet on a carrier, a
/// screw of growing lead).
struct Step { bool turn; V3 o, z, v0, v1, v2; double a0, a1, a2; };
struct GMotion {
  std::vector<Step> steps;
  static V3 rot(const Step& s, V3 r, double a) { const double c = std::cos(a), sn = std::sin(a); return r * c + cross(s.z, r) * sn + s.z * (dot(s.z, r) * (1 - c)); }
  V3 fwd(V3 p, double t, V3* dp) const {
    V3 d{ 0, 0, 0 };
    for (const Step& s : steps) {
      if (s.turn) { const double a = s.a0 + t * (s.a1 + t * s.a2), w = s.a1 + 2 * t * s.a2; const V3 r = rot(s, p - s.o, a); d = rot(s, d, a) + cross(s.z, r) * w; p = s.o + r; }
      else { p = p + s.v0 + (s.v1 + s.v2 * t) * t; d = d + s.v1 + s.v2 * (2 * t); }
    }
    if (dp) *dp = d;
    return p;
  }
  V3 at(V3 p, double t) const { return fwd(p, t, nullptr); }
  V3 back(V3 q, double t) const {
    for (size_t i = steps.size(); i-- > 0;) {
      const Step& s = steps[i];
      if (s.turn) q = s.o + rot(s, q - s.o, -(s.a0 + t * (s.a1 + t * s.a2)));
      else q = q - (s.v0 + (s.v1 + s.v2 * t) * t);
    }
    return q;
  }
};
/// A bound on the speed of M(t)^-1 q: every point met on the way stays within a radius that grows step by step.
double lipschitz(const GMotion& m, V3 q) {
  double r = len(q), v = 0;
  for (size_t i = m.steps.size(); i-- > 0;) {
    const Step& s = m.steps[i];
    if (s.turn) { v += std::max(std::fabs(s.a1), std::fabs(s.a1 + 2 * s.a2)) * (r + len(s.o)); r += 2 * len(s.o); }
    else { v += std::max(len(s.v1), len(s.v1 + s.v2 * 2)); r += len(s.v0) + len(s.v1) + len(s.v2); }
  }
  return v;
}
double lipschitz(const Motion& m, V3 q) { const V3 r = q - m.o; return m.angle * len(r - m.z * dot(r, m.z)) + len(m.u); }
/// Can the solid reach q at no instant of [mid - half, mid + half], going by the height along the axis alone? (A turn leaves the
/// height of M(t)^-1 q as it is: it changes only with the advance, however fast the turn.)
bool axisClear(const Motion& m, V3 lo, V3 hi, V3 q, double mid, double half) {
  if (!(m.angle > 0)) return false;
  double a = 1e300, b = -1e300;
  for (int c = 0; c < 8; c++) { const double x = dot(V3{ c & 1 ? hi.x : lo.x, c & 2 ? hi.y : lo.y, c & 4 ? hi.z : lo.z } - m.o, m.z); a = std::min(a, x); b = std::max(b, x); }
  const double uz = dot(m.u, m.z), s = dot(q - m.o, m.z) - mid * uz;
  return std::max(a - s, s - b) > std::fabs(uz) * half;
}
bool axisClear(const GMotion&, V3, V3, V3, double, double) { return false; }
int budget(const Motion&) { return 1500; }
int budget(const GMotion&) { return 20000; }

/// Is q in the swept set deeper than `deep` (1), provably nowhere deeper (-1), or undecided (0)? Branch and bound over t: the
/// signed distance of M(t)^-1 q to the solid changes no faster than L. A sign carried over from a sample no further off than its
/// distance needs no new classification.
template <class Mo>
int member(const Solid& tool, const Mo& m, V3 q, double deep, bool careful = false, double* when = nullptr) {
  const double L = lipschitz(m, q);
  // signed distance at t; `sign` known from a neighbour (0 = not)
  auto g = [&](double t, int sign) {
    const V3 p = m.back(q, t);
    const double d = tool.dist(p);
    if (d <= tool.tol) return 0.0;
    if (!sign) {
      int side = tool.sideKnown(p);
      if (!side) { const bool in = tool.inside(p); tool.remember(p, d, in); side = in ? -1 : 1; }
      sign = side < 0 || (careful && tool.behindNearest(p)) ? -1 : 1;
    }
    return sign * d;
  };
  struct Iv { double a, b, g; };                 // g: the signed distance at a sample within (b - a) of the middle
  std::vector<Iv> todo;
  const int N = 12;
  double before = 0, at = 0;
  for (int i = 0; i <= N; i++) {
    const double t = (double)i / N;
    if (tool.boxDist(m.back(q, t)) > L * 0.5 / N || axisClear(m, tool.lo, tool.hi, q, t, 0)) { before = 0; continue; }      // cannot be inside near here
    const double x = g(t, std::fabs(before) > L / N ? (before > 0 ? 1 : -1) : 0);
    if (x < -deep) { if (when) { when[0] = t; when[1] = x; } return 1; }
    before = x;
  }
  (void)at;
  for (int i = 0; i < N; i++) todo.push_back({ (double)i / N, (double)(i + 1) / N, 0 });
  int evals = 0;
  while (!todo.empty()) {
    const Iv v = todo.back(); todo.pop_back();
    const double mid = 0.5 * (v.a + v.b), half = 0.5 * (v.b - v.a);
    if (tool.boxDist(m.back(q, mid)) > L * half || axisClear(m, tool.lo, tool.hi, q, mid, half)) continue;
    if (++evals > budget(m)) return 0;
    const double x = g(mid, std::fabs(v.g) > L * 2 * half ? (v.g > 0 ? 1 : -1) : 0);
    if (x < -deep) { if (when) { when[0] = mid; when[1] = x; } return 1; }
    if (x - L * half > -deep) continue;
    todo.push_back({ v.a, mid, x }); todo.push_back({ mid, v.b, x });
  }
  return -1;
}

SmBrep* stitched(const SmTArray<SmBrep*>& sheets, const std::vector<std::string>& names) {
  // SMLib's own stitch into a solid, then its advanced stitch with the gap it may close widened step by step (the result is
  // verified against the swept set whichever way it was sewn)
  for (double gap : { 0.0, 2.0, 30.0, 300.0 }) {
    SmBrep* one = new (ctx()) SmBrep(); one->m_bEditingEnabled = TRUE;
    if (sheets.GetSize()) one->SetTolerance(sheets[0]->GetTolerance());
    try {
      bool copied = true;
      for (ULONG i = 0; i < sheets.GetSize() && copied; i++) {
        SmTArray<SmFace*> fs, made; faces(sheets[i], fs);
        for (ULONG k = 0; k < fs.GetSize(); k++) setName(fs[k], names[i]);
        copied = sheets[i]->CopyFaces(fs, one, &made, FALSE) == SM_SUCCESS;
        if (copied) keepDomains(fs, made);
      }
      if (!copied) { delete one; return nullptr; }
      auto doms = [&](const char* at) { if (g_arrangeDebug > 4) { SmTArray<SmFace*> f; faces(one, f); printf("stitched %s:", at); for (ULONG q = 0; q < f.GetSize(); q++) { const SmExtent2d d = f[q]->GetUVDomain(); printf(" [u %.4g..%.4g v %.4g..%.4g]", d.GetMin().x, d.GetMax().x, d.GetMin().y, d.GetMax().y); } printf("\n"); } };
      doms("copied");
      ULONG n = 0, lamina = 0; double vg = 0, eg = 0;
      SmBoolean solid = FALSE, maybeOpen = FALSE;
      SmApiStatus st = gap == 0 ? SmApiStitchIntoSolid(one, solid, n, vg, eg)
                                : SmApiStitchAdvanced(one, gap * one->GetTolerance(), TRUE, TRUE, TRUE, gap > 2 ? TRUE : FALSE, n, lamina, vg, eg);
      doms("sewn");
      if (st == SM_SUCCESS && !lamina && SmApiBrepIsManifoldSolid(one, solid) == SM_SUCCESS) {
        if (solid != TRUE) { ULONG q = 0; if (SmApiStitchIntoSolid(one, solid, q, vg, eg) != SM_SUCCESS) solid = FALSE; }
        // (a swept solid may enclose a hollow: the shell round it bounds a void, not a second solid inside the first)
        if (solid == TRUE && one->SetRegionIsVoidFlagsForNestedSolids() == SM_SUCCESS && one->OrientTrimmedSurfaces(TRUE, maybeOpen, FALSE) == SM_SUCCESS && maybeOpen != TRUE) {
          if (g_arrangeDebug) { SmTArray<SmFace*> f; faces(one, f); SmTArray<SmEdge*> e; SmApiGetEdges(one, e); printf("stitched: %d sheets sewn at gap %g x tolerance into %d faces, %d edges\n", (int)sheets.GetSize(), gap, (int)f.GetSize(), (int)e.GetSize()); }
          doms("oriented"); canon(one); doms("recognised"); return one;
        }
      }
    } catch (...) { }
    delete one;
  }
  return nullptr;
}

/// The candidate sheets cut against each other, and of the result only the faces with the swept set on one side and not on the
/// other: the boundary of the swept solid, however the sheets pass through one another. Consumes the sheets.
struct Outer { const Solid* tool; double step; bool own = false; double fine = 48; };

/// Of the faces of `bodies` (each cut already where the others cross it) those with the swept set on one side only, sewn into
/// one solid; nullptr when they do not close.
template <class Mo>
SmBrep* boundaryOf(const SmTArray<SmBrep*>& bodies, const Mo& m, const Outer& o, std::string& why) {
  Owned one; std::vector<std::string> names;
  std::vector<SmFace*> taken;                                             // boundary faces so far, to leave a second copy out
  ULONG seen = 0;
  for (ULONG k = 0; k < bodies.GetSize(); k++) {
    SmTArray<SmFace*> fs; faces(bodies[k], fs); seen += fs.GetSize();
    std::vector<SmFace*> outer;
    for (ULONG i = 0; i < fs.GetSize(); i++) {
      const SmSurface* s = fs[i]->GetSurface();
      V3 p;
      try { p = insidePoint(fs[i]); } catch (const Fail&) { const auto g = facePoints(fs[i], 9); if (g.empty()) continue; p = g[g.size() / 2]; }
      SmTArray<SmPoint2d> uv; SmPoint3d c; double d = 0;
      if (SmApiSurfaceClosestPoint(s, sm(p), c, uv, d) != SM_SUCCESS || !uv.GetSize()) continue;
      V3 q, n;
      if (!normalAt(s, s->GetNaturalUVDomain(), uv[0].x, uv[0].y, q, n)) continue;
      auto in = [&](V3 x) { return member(*o.tool, m, x, 0.25 * o.step) == 1 || member(*o.tool, m, x, 0.25 * o.step, true) == 1; };
      const bool a = in(p + n * o.step), b = in(p - n * o.step);
      if (a == b) continue;
      bool twice = false;
      for (SmFace* g : taken) if (distToFace(g, p) < 1e-3 * o.step) { twice = true; break; }
      if (!twice) { outer.push_back(fs[i]); taken.push_back(fs[i]); }
    }
    for (SmFace* f : outer) {      // a face that cannot be copied is left out: the shell then stays open and is refused
      const ULONG was = one.a.GetSize();
      try { copies(bodies[k], { f }, Motion{}, 0, one.a); }
      catch (const Fail&) { while (one.a.GetSize() > was) { delete one.a[one.a.GetSize() - 1]; one.a.RemoveAt(one.a.GetSize() - 1, 1); } continue; }
      names.push_back(nameIdOf(f) ? nameOf(f) : "sweep.side");
    }
  }
  why = "outer: " + std::to_string(one.a.GetSize()) + " of " + std::to_string(seen) + " faces do not close";
  if (!one.a.GetSize()) return nullptr;
  return stitched(one.a, names);
}

/// The same by our own arrangement (bind_arrange.cpp): the sheets cut where they cross by our own intersection curves, the
/// pieces chosen by the same question, sewn. Throws when the arrangement cannot be made or does not close.
template <class Mo>
SmBrep* arranged(const SmTArray<SmBrep*>& sheets, const Mo& m, const Outer& o, double size) {
  Owned one; std::vector<SmFace*> fs; std::vector<std::string> names;
  for (ULONG i = 0; i < sheets.GetSize(); i++) {
    SmTArray<SmFace*> f; faces(sheets[i], f);
    for (ULONG k = 0; k < f.GetSize(); k++) {
      const std::string nm = nameIdOf(f[k]) ? nameOf(f[k]) : "sweep.side";
      if (f.GetSize() == 1) { fs.push_back(f[k]); names.push_back(nm); continue; }
      const ULONG was = one.a.GetSize();
      copies(sheets[i], { f[k] }, Motion{}, 0, one.a);
      for (ULONG q = was; q < one.a.GetSize(); q++) { SmTArray<SmFace*> g; faces(one.a[q], g); for (ULONG x = 0; x < g.GetSize(); x++) { fs.push_back(g[x]); names.push_back(nm); } }
    }
  }
  auto in = [&](V3 x) {
    double w[2] = { 0, 0 };
    const int a = member(*o.tool, m, x, 0.25 * o.step, false, w);
    const int b = a == 1 ? 1 : member(*o.tool, m, x, 0.25 * o.step, true, w);
    if (g_arrangeDebug > 3) { const V3 p = m.back(x, w[0]); printf("    in (%.6g %.6g %.6g): plain %d careful %d at t %.6g depth %.4g (step %.4g), there (%.6g %.6g %.6g)\n", x.x, x.y, x.z, a, b, w[0], w[1], o.step, p.x, p.y, p.z); }
    return a == 1 || b == 1;
  };
  Owned parts; std::vector<std::string> partNames; std::string why;
  if (!arrangeOuter(fs, names, size, in, o.step, parts.a, partNames, why, o.fine)) throw Fail{ "krn.err.sew_open", 0, "arrange: " + why };
  if (SmBrep* r = stitched(parts.a, partNames)) {
    if (g_arrangeDebug) {
      SmTArray<SmFace*> f; faces(r, f);
      for (ULONG k = 0; k < f.GetSize(); k++) {
        try { outward(f[k]); } catch (const Fail&) { V3 p{ 0, 0, 0 };
          SmFaceuse* ua = nullptr; SmFaceuse* ub = nullptr; f[k]->GetFaceuses(ua, ub);
          SmRegion* ra = ua ? ua->GetRegion() : nullptr; SmRegion* rb = ub ? ub->GetRegion() : nullptr;
          SmTArray<SmEdge*> es; f[k]->GetEdges(es); std::string ec;
          for (ULONG q = 0; q < es.GetSize(); q++) { SmTArray<SmFace*> nf; es[q]->GetFaces(nf); ec += std::to_string(nf.GetSize()) + " "; }
          printf("  uses %d %d, regions %s %s (%s), faces at its edges: %s\n", ua ? 1 : 0, ub ? 1 : 0, ra ? (ra->IsInfiniteRegion() == TRUE ? "infinite" : ra->IsVoid() == TRUE ? "void" : "solid") : "none", rb ? (rb->IsInfiniteRegion() == TRUE ? "infinite" : rb->IsVoid() == TRUE ? "void" : "solid") : "none", ra == rb ? "the same" : "two", ec.c_str()); try { p = insidePoint(f[k]); } catch (const Fail&) { } printf("arrange: sewn face %s at (%.5g %.5g %.5g) has the same region on both sides\n", nameIdOf(f[k]) ? nameOf(f[k]).c_str() : "?", p.x, p.y, p.z); }
      }
    }
    return r;
  }
  if (g_arrangeDebug) {                              // where the pieces stay open
    SmBrep* one = new (ctx()) SmBrep(); one->m_bEditingEnabled = TRUE; one->SetTolerance(parts.a[0]->GetTolerance());
    for (ULONG i = 0; i < parts.a.GetSize(); i++) { SmTArray<SmFace*> f, made; faces(parts.a[i], f); for (ULONG k = 0; k < f.GetSize(); k++) setName(f[k], partNames[i] + "#" + std::to_string(i)); if (parts.a[i]->CopyFaces(f, one, &made, FALSE) == SM_SUCCESS) keepDomains(f, made); }
    ULONG n = 0, lamina = 0; double vg = 0, eg = 0;
    SmApiStitchAdvanced(one, 30 * one->GetTolerance(), TRUE, TRUE, TRUE, FALSE, n, lamina, vg, eg);
    SmTArray<SmEdge*> es; SmApiGetEdges(one, es); int open = 0;
    for (ULONG i = 0; i < es.GetSize(); i++) {
      if (es[i]->IsLamina() != TRUE) continue;
      open++;
      if (open > 40) continue;
      SmTArray<SmFace*> nf; es[i]->GetFaces(nf);
      const SmVertex* a = es[i]->GetStartVertex(); const SmVertex* b = es[i]->GetEndVertex();
      const V3 pa = a ? from(a->GetPoint()) : V3{ 0, 0, 0 }, pb = b ? from(b->GetPoint()) : V3{ 0, 0, 0 };
      printf("  open edge of %s: (%.5g %.5g %.5g) to (%.5g %.5g %.5g), ends %.3g apart\n", nf.GetSize() ? nameOf(nf[0]).c_str() : "?", pa.x, pa.y, pa.z, pb.x, pb.y, pb.z, len(pa - pb));
      if (SmCurve* c = es[i]->GetCurve()) { const SmExtent1d iv = c->GetNaturalInterval(); SmPoint3d m, q0; c->EvaluatePoint(0.5 * (iv.GetMin() + iv.GetMax()), m); c->EvaluatePoint(iv.GetMin(), q0); printf("      its middle (%.6g %.6g %.6g) is %.3g from its start\n", m.x, m.y, m.z, len(from(m) - from(q0))); }
    }
    printf("arrange: %d open edges of %d after sewing (tolerance %.3g)\n", open, (int)es.GetSize(), one->GetTolerance());
    delete one;
  }
  throw Fail{ "krn.err.sew_open", 0, "arrange: " + std::to_string(parts.a.GetSize()) + " pieces do not close" };
}

template <class Mo>
SmBrep* outerShell(SmTArray<SmBrep*>& sheets, const Mo& m, const Outer& o) {
  Owned keep;                                                             // the sheets themselves stay ours until merged
  keep.a.Append(sheets); sheets.RemoveAll();
  std::string why;
  if (o.own) {
    V3 lo{ 1e300, 1e300, 1e300 }, hi{ -1e300, -1e300, -1e300 };
    for (ULONG i = 0; i < keep.a.GetSize(); i++) {
      SmPoint3d a, b; check(SmApiBrepBoundingBox(keep.a[i], TRUE, a, b), "box");
      lo = { std::min(lo.x, a.x), std::min(lo.y, a.y), std::min(lo.z, a.z) }; hi = { std::max(hi.x, b.x), std::max(hi.y, b.y), std::max(hi.z, b.z) };
    }
    return arranged(keep.a, m, o, std::min(std::max(1e-9, len(hi - lo)), o.step / 5e-4));   // the grid by the moving solid's size, not by how far it goes
  }
  {                                                                       // SMLib's merge of all of them
    SmTArray<SmBrep*> all; for (ULONG i = 0; i < keep.a.GetSize(); i++) all.Add(copyOf(keep.a[i]));
    SmBrep* body = nullptr;
    if (all.GetSize() == 1) body = all[0];
    else if (SmApiMergeBreps(all, SM_BO_MERGE, body) != SM_SUCCESS) body = nullptr;
    if (body) {
      Owned own; own.a.Add(body);
      if (SmBrep* r = boundaryOf(own.a, m, o, why)) return r;
    }
  }
  // else each sheet is imprinted with every sheet near it, one pair at a time: a pair SMLib cannot intersect is left uncut
  // (a face that should have been cut then leaves the shell open, or fails the verification)
  Owned cut;
  std::vector<std::pair<V3, V3>> box;
  for (ULONG i = 0; i < keep.a.GetSize(); i++) {
    SmPoint3d lo, hi; check(SmApiBrepBoundingBox(keep.a[i], TRUE, lo, hi), "box"); box.push_back({ from(lo), from(hi) });
  }
  if (keep.a.GetSize() > 80) throw Fail{ "krn.err.sew", 0, "too_many_sheets" };
  for (ULONG i = 0; i < keep.a.GetSize(); i++) {
    SmBrep* cur = copyOf(keep.a[i]);
    for (ULONG j = 0; j < keep.a.GetSize(); j++) {
      const V3 a = box[i].first, b = box[i].second, c = box[j].first, d = box[j].second;
      if (i == j || a.x > d.x || c.x > b.x || a.y > d.y || c.y > b.y || a.z > d.z || c.z > b.z) continue;
      SmBrep* work = copyOf(cur); SmBrep* other = copyOf(keep.a[j]); SmBrep* r = nullptr;
      SmApiStatus st = SmApiBooleanWithOptions(work, other, SM_BO_UNION, FALSE, TRUE, FALSE, FALSE, FALSE, r);
      if (st == SM_SUCCESS && r) { delete cur; cur = r; }
      else { delete work; delete other; }
    }
    cut.a.Add(cur);
  }
  if (SmBrep* r = boundaryOf(cut.a, m, o, why)) return r;
  throw Fail{ "krn.err.sew_open", 0, why };
}

/// One sewn solid: `at0` faces where the motion starts, `at1` where it ends, and the swept rim between `front` and the rest.
SmBrep* shellOf(SmBrep* b, const std::vector<SmFace*>& at0, const std::vector<SmFace*>& at1, const std::vector<SmFace*>& front, const Motion& m, double eps, double tol, bool plain, const Outer* outerOf = nullptr) {
  Owned sheets;
  copies(b, at0, m, 0, sheets.a);
  copies(b, at1, m, 1, sheets.a);
  SmTArray<SmEdge*> es; check(SmApiGetEdges(b, es), "get_edges");
  auto in = [&](const SmFace* f) { for (SmFace* g : front) if (g == f) return true; return false; };
  for (ULONG i = 0; i < es.GetSize(); i++) {
    SmTArray<SmFace*> nf; es[i]->GetFaces(nf);
    int a = 0, o = 0;
    for (ULONG k = 0; k < nf.GetSize(); k++) { if (in(nf[k])) a++; else o++; }
    if (!a || (!o && a >= 2)) continue;          // not on the rim of the front faces
    if (!o && a == 1) continue;                  // a seam or a pole of one front face
    // for the outer-face selection the rim is swept in parts of at most a quarter turn, so that no sheet passes through itself
    const int subs = outerOf && m.angle > 0 ? std::max(1, (int)std::ceil(m.angle / (PI / 2) - 1e-9)) : 1;
    Motion part = m; part.angle = m.angle / subs; part.u = m.u * (1.0 / subs);
    const ULONG first = sheets.a.GetSize();
    sweptEdge(es[i], part, eps, tol, tol * 1e9, sheets.a);
    const ULONG last = sheets.a.GetSize();
    for (int k = 1; k < subs; k++) for (ULONG q = first; q < last; q++) { SmBrep* c = copyOf(sheets.a[q]); sheets.a.Add(c); moveBrep(c, part, k); }
  }
  std::vector<std::string> names(sheets.a.GetSize(), "");
  for (ULONG i = 0; i < sheets.a.GetSize(); i++) { SmTArray<SmFace*> fs; faces(sheets.a[i], fs); names[i] = fs.GetSize() && nameIdOf(fs[0]) ? nameOf(fs[0]) : "sweep.side"; }
  if (outerOf) return outerShell(sheets.a, m, *outerOf);
  // plain: the sheets meet in shared edges and nowhere else, so they are put into one Brep and only stitched (no intersecting);
  // else SMLib's merge, which also cuts the sheets against each other (a shell that passes through itself needs that)
  if (plain) {
    if (SmBrep* one = stitched(sheets.a, names)) return one;
    throw Fail{ "krn.err.sew_open", 0, "stitch" };
  }
  const std::string json = sweepSewn(sheets.a, names);      // consumes the sheets; throws when open
  const size_t at = json.find("\"solid\":");
  if (at == std::string::npos) refuse("krn.err.sweep_solid", "sew");
  const int h = std::atoi(json.c_str() + at + 8);
  SmBrep* r = copyOf(get(h));
  opDispose(h);
  return r;
}

/// The curves of a face where the motion grazes it (the face's own part of them), each as world points on the curve.
std::vector<std::vector<V3>> grazing(SmFace* face, const Motion& m, double size, double eps, bool neat) {
  std::vector<std::vector<V3>> out;
  const SmSurface* s = face->GetSurface();
  const SmExtent2d d = face->GetUVDomain();
  FaceFn f{ s, d, outward(face), &m };
  auto closedIn = [&](bool inU) {
    for (int k = 1; k < 5; k++) {
      V3 p, q, a, c;
      const double x = inU ? d.GetMin().y + (d.GetMax().y - d.GetMin().y) * k / 5.3 : d.GetMin().x + (d.GetMax().x - d.GetMin().x) * k / 5.3;
      if (!evalAt(s, inU ? d.GetMin().x : x, inU ? x : d.GetMin().y, p, a, c) || !evalAt(s, inU ? d.GetMax().x : x, inU ? x : d.GetMax().y, q, a, c)) return false;
      if (len(p - q) > 1e-7 * size) return false;
    }
    return true;
  };
  const bool roundU = closedIn(true), roundV = closedIn(false);
  const double spanU = d.GetMax().x - d.GetMin().x, spanV = d.GetMax().y - d.GetMin().y;
  const double onFace = 1e-7 * size;
  for (const Chain& whole : zeroChains(f, neat ? eps * 1e-3 : eps, roundU, roundV, neat)) for (const Chain& ch : atCorners(f, whole, size)) {
    if (ch.p.size() < 2) continue;
    std::vector<UV> q = ch.p;
    if (ch.closed) q.push_back(q.front());
    std::vector<double> len_{ 0 };
    V3 prev, n;
    if (!normalAt(f.s, f.d, q[0].u, q[0].v, prev, n)) continue;
    for (size_t i = 1; i < q.size(); i++) { V3 p; if (!normalAt(f.s, f.d, q[i].u, q[i].v, p, n)) p = prev; len_.push_back(len_.back() + len(p - prev)); prev = p; }
    const double L = len_.back();
    if (!(L > 1e-6 * size)) continue;
    const int count = std::max(24, (int)std::ceil(240 * std::min(1.0, L / size)));
    auto wrapStep = [&](double a, double b, double span, double t) { double dd = b - a; if (std::fabs(dd) > span / 2) dd -= dd > 0 ? span : -span; return a + dd * t; };
    // the point of the curve at arc length `at` (on f = 0), and whether it is on the face
    size_t k = 0;
    auto pointAt = [&](double at, V3& p) {
      k = 0; while (k + 2 < len_.size() && len_[k + 1] < at) k++;
      const double t = len_[k + 1] > len_[k] ? (at - len_[k]) / (len_[k + 1] - len_[k]) : 0;
      UV w{ wrapStep(q[k].u, q[k + 1].u, spanU, t), wrapStep(q[k].v, q[k + 1].v, spanV, t) };
      if (w.u < d.GetMin().x) w.u += spanU; if (w.u > d.GetMax().x) w.u -= spanU;
      if (w.v < d.GetMin().y) w.v += spanV; if (w.v > d.GetMax().y) w.v -= spanV;
      w = snap(f, w);
      V3 nn;
      if (!normalAt(f.s, f.d, w.u, w.v, p, nn)) return -1;
      return distToFace(face, p) < onFace ? 1 : 0;
    };
    std::vector<V3> run; double was = 0; int wasOn = -1;
    auto close = [&]() { if (run.size() >= 4) out.push_back(run); run.clear(); };
    for (int i = 0; i <= count; i++) {
      const double at = L * i / count; V3 p;
      const int on = pointAt(at, p);
      if (on < 0) { close(); wasOn = -1; continue; }
      if (wasOn >= 0 && on != wasOn) {             // the border between the two: bisected along the curve
        double a = was, b = at; V3 e = p;
        for (int it = 0; it < 40; it++) { const double c = 0.5 * (a + b); V3 x; const int o = pointAt(c, x); if (o == wasOn) a = c; else b = c; if (o == 1) e = x; }
        if (!run.empty() && len(e - run.back()) < 1e-9 * size) run.pop_back();
        if (on == 0) { run.push_back(e); close(); } else run.push_back(e);
      }
      if (on == 1 && (run.empty() || len(p - run.back()) > 1e-9 * size)) run.push_back(p);
      was = at; wasOn = on;
    }
    close();
  }
  return out;
}

/// The whole solid's candidates with no face split first: every face where the motion starts and where it ends (as far as it can
/// be boundary there), what the edges sweep, and what the grazing curves sweep (the envelope of each face that turns from
/// front to back). Our arrangement cuts them against each other and chooses.
SmBrep* unsplit(SmBrep* b, const Motion& m, double size, double eps, double tol, bool neat, const Outer& o) {
  Owned sheets;
  SmTArray<SmFace*> fs; faces(b, fs);
  std::map<const SmFace*, int> way;
  std::vector<SmFace*> at0, at1;
  for (ULONG i = 0; i < fs.GetSize(); i++) {
    const int w = faceWay(fs[i], m, eps * (neat ? 1e4 : 100)); way[fs[i]] = w;
    if (w != 1) at0.push_back(fs[i]);
    if (w == 1 || w == 2) at1.push_back(fs[i]);
  }
  if (at1.empty()) return copyOf(b);                 // the solid slides along itself
  copies(b, at0, m, 0, sheets.a);
  copies(b, at1, m, 1, sheets.a);
  const int subs = m.angle > 0 ? std::max(1, (int)std::ceil(m.angle / (PI / 2) - 1e-9)) : 1;
  Motion part = m; part.angle = m.angle / subs; part.u = m.u * (1.0 / subs);
  auto repeated = [&](ULONG first) {
    const ULONG last = sheets.a.GetSize();
    for (int k = 1; k < subs; k++) for (ULONG q = first; q < last; q++) { SmBrep* c = copyOf(sheets.a[q]); sheets.a.Add(c); moveBrep(c, part, k); }
  };
  SmTArray<SmEdge*> es; check(SmApiGetEdges(b, es), "get_edges");
  for (ULONG i = 0; i < es.GetSize(); i++) {
    SmTArray<SmFace*> nf; es[i]->GetFaces(nf);
    if (nf.GetSize() < 2 || nf[0] == nf[1]) continue;                 // a seam or a pole
    const int a = way[nf[0]], c = way[nf[1]];
    if (a != 2 && c != 2 && (a == 1) == (c == 1)) continue;           // both front, or neither: no rim
    const ULONG first = sheets.a.GetSize();
    sweptEdge(es[i], part, eps, tol, tol * 1e9, sheets.a);
    repeated(first);
  }
  for (ULONG i = 0; i < fs.GetSize(); i++) {
    if (way[fs[i]] != 2) continue;
    for (const std::vector<V3>& pts : grazing(fs[i], m, size, eps, neat)) {
      const ULONG first = sheets.a.GetSize();
      sweptSpline(interp(pts), part, tol, tol * 1e9, sheets.a);
      repeated(first);
    }
  }
  return outerShell(sheets.a, m, o);
}

// ------------------------------------------------------------------------------------------------ our own split of the faces

/// f = N · V at a point of a face with what tells the special points of its zero set: the size of f's gradient on the surface
/// (zero where two curves of grazing cross: a pinch), the part of the velocity in the surface (zero on the axis of a turn), and
/// `across`, the sine of the angle from the grazing curve to the velocity (zero where the curve runs along the motion: there the
/// sheet it sweeps folds back on itself, and the envelope touches the face to the second order).
struct Graze { double f = 0, grad = 0, vt = 0, across = 0; bool ok = false; };
Graze grazeAt(const FaceFn& f, double u, double v) {
  Graze g; V3 p, du, dv;
  if (!evalAt(f.s, u, v, p, du, dv)) return g;
  const double u0 = f.d.GetMin().x, u1 = f.d.GetMax().x, v0 = f.d.GetMin().y, v1 = f.d.GetMax().y;
  const double hu = 1e-6 * (u1 - u0), hv = 1e-6 * (v1 - v0);
  const double ua = std::max(u0, u - hu), ub = std::min(u1, u + hu), va = std::max(v0, v - hv), vb = std::min(v1, v + hv);
  g.f = f(u, v);
  const double fu = (f(ub, v) - f(ua, v)) / (ub - ua), fv = (f(u, vb) - f(u, va)) / (vb - va);
  const double E = dot(du, du), F = dot(du, dv), G = dot(dv, dv), det = E * G - F * F;
  if (!(det > 1e-18 * E * G) || !(det > 0)) return g;               // a pole: no directions to speak of
  const V3 vel = f.m->vel(p);
  const double x = dot(vel, du), y = dot(vel, dv), a = (G * x - F * y) / det, b = (E * y - F * x) / det;
  g.vt = std::sqrt(std::max(0.0, a * x + b * y));
  g.grad = std::sqrt(std::max(0.0, (G * fu * fu - 2 * F * fu * fv + E * fv * fv) / det));
  g.across = g.vt > 0 && g.grad > 0 ? (a * fu + b * fv) / (g.vt * g.grad) : 0;
  g.ok = true; return g;
}

/// The solid with its faces split along the grazing curves of the motion by our own cut of each face in its (u, v): the curves
/// are followed on f = 0 itself and parted at their special points, each solved for: where two of them cross (f and its
/// gradient both zero) and where one runs along the motion; they end on the face's border at the zeros of f along it.
SmBrep* splitOwn(SmBrep* tool, const Motion& m, double size, double eps) {
  Owned parts; std::vector<std::string> names;
  SmTArray<SmFace*> fs; faces(tool, fs);
  SmPoint3d blo, bhi; check(SmApiBrepBoundingBox(tool, TRUE, blo, bhi), "box");
  const double speed = speedScale(m, from(blo), from(bhi));
  for (ULONG i = 0; i < fs.GetSize(); i++) {
    const std::string nm = nameIdOf(fs[i]) ? nameOf(fs[i]) : "sweep.side";
    auto whole = [&]() { copies(tool, { fs[i] }, Motion{}, 0, parts.a); while (names.size() < parts.a.GetSize()) names.push_back(nm); };
    if (faceWay(fs[i], m, eps * 1e4) != 2) { whole(); continue; }
    const SmSurface* s = fs[i]->GetSurface();
    const SmExtent2d d = fs[i]->GetUVDomain();
    FaceFn f{ s, d, outward(fs[i]), &m };
    const double u0 = d.GetMin().x, u1 = d.GetMax().x, v0 = d.GetMin().y, v1 = d.GetMax().y, spanU = u1 - u0, spanV = v1 - v0;
    auto closedIn = [&](bool inU) {
      for (int k = 1; k < 5; k++) {
        V3 p, q, a, c;
        const double x = inU ? v0 + spanV * k / 5.3 : u0 + spanU * k / 5.3;
        if (!evalAt(s, inU ? u0 : x, inU ? x : v0, p, a, c) || !evalAt(s, inU ? u1 : x, inU ? x : v1, q, a, c)) return false;
        if (len(p - q) > 1e-7 * size) return false;
      }
      return true;
    };
    const bool roundU = closedIn(true), roundV = closedIn(false);
    auto wrapU = [&](double u) { if (roundU) { while (u < u0) u += spanU; while (u > u1) u -= spanU; } return std::min(u1, std::max(u0, u)); };
    auto wrapV = [&](double v) { if (roundV) { while (v < v0) v += spanV; while (v > v1) v -= spanV; } return std::min(v1, std::max(v0, v)); };
    auto F = [&](UV q) { return f(wrapU(q.u), wrapV(q.v)); };
    auto point = [&](UV q) { V3 p, a, b; if (!evalAt(s, wrapU(q.u), wrapV(q.v), p, a, b)) refuse("krn.err.sweep_solid", "graze_point"); return p; };
    // a point (not wrapped: a curve over a seam runs on) moved onto f = 0 along f's gradient, no further than `most` (in shares
    // of the box)
    auto onZero = [&](UV q, double most) {
      const double hu = 1e-6 * spanU, hv = 1e-6 * spanV; const UV from_ = q;
      for (int it = 0; it < 30; it++) {
        const double x = F(q);
        const double gu = (F({ q.u + hu, q.v }) - F({ q.u - hu, q.v })) / (2 * hu) * spanU, gv = (F({ q.u, q.v + hv }) - F({ q.u, q.v - hv })) / (2 * hv) * spanV, g2 = gu * gu + gv * gv;
        if (!(g2 > 0)) break;
        double du = -x * gu / g2, dv = -x * gv / g2; const double l = std::hypot(du, dv);
        if (l > most) { du *= most / l; dv *= most / l; }
        q.u += du * spanU; q.v += dv * spanV;
        if (!roundU) q.u = std::min(u1, std::max(u0, q.u));
        if (!roundV) q.v = std::min(v1, std::max(v0, q.v));
        if (l < 1e-14) break;
      }
      if (std::hypot((q.u - from_.u) / spanU, (q.v - from_.v) / spanV) > 4 * most) return from_;
      return q;
    };
    // where f and its gradient are both zero near q (Newton on the gradient); false when there is no such place by
    auto pinchNear = [&](UV& q, double within) {
      const double hu = 1e-4 * spanU, hv = 1e-4 * spanV; const UV from_ = q;
      for (int it = 0; it < 40; it++) {
        const double c = F(q), xp = F({ q.u + hu, q.v }), xm = F({ q.u - hu, q.v }), yp = F({ q.u, q.v + hv }), ym = F({ q.u, q.v - hv });
        const double gx = (xp - xm) / (2 * hu), gy = (yp - ym) / (2 * hv), xx = (xp - 2 * c + xm) / (hu * hu), yy = (yp - 2 * c + ym) / (hv * hv);
        const double xy = (F({ q.u + hu, q.v + hv }) - F({ q.u + hu, q.v - hv }) - F({ q.u - hu, q.v + hv }) + F({ q.u - hu, q.v - hv })) / (4 * hu * hv), det = xx * yy - xy * xy;
        if (det == 0) return false;
        const double du = -(gx * yy - gy * xy) / det, dv = -(gy * xx - gx * xy) / det;
        q.u += du; q.v += dv;
        if (std::hypot((q.u - from_.u) / spanU, (q.v - from_.v) / spanV) > within) return false;
        if (std::hypot(du / spanU, dv / spanV) < 1e-13) break;
      }
      // a crossing, not a hill or a hollow that f only touches zero at; and f zero there
      const double c = F(q), xx = (F({ q.u + hu, q.v }) - 2 * c + F({ q.u - hu, q.v })) / (hu * hu), yy = (F({ q.u, q.v + hv }) - 2 * c + F({ q.u, q.v - hv })) / (hv * hv);
      const double xy = (F({ q.u + hu, q.v + hv }) - F({ q.u + hu, q.v - hv }) - F({ q.u - hu, q.v + hv }) + F({ q.u - hu, q.v - hv })) / (4 * hu * hv);
      if (!(xx * yy - xy * xy < 0)) return false;
      return std::fabs(c) <= 1e-9 * speed;
    };
    std::vector<UV> pinches;
    std::vector<std::vector<std::pair<double, double>>> runs;
    for (const Chain& ch : zeroChains(f, eps * 1e-3, roundU, roundV, true)) {
      if (ch.p.size() < 2) continue;
      // the chain not wrapped (over a seam it runs on), then points evenly spaced along it, each on f = 0
      std::vector<UV> raw{ ch.p[0] };
      for (size_t k = 1; k <= ch.p.size(); k++) {
        if (k == ch.p.size() && !ch.closed) break;
        UV q = ch.p[k % ch.p.size()]; const UV b = raw.back();
        if (roundU) q.u += spanU * std::round((b.u - q.u) / spanU);
        if (roundV) q.v += spanV * std::round((b.v - q.v) / spanV);
        raw.push_back(q);
      }
      std::vector<double> len_{ 0 }; { V3 prev = point(raw[0]); for (size_t k = 1; k < raw.size(); k++) { const V3 p = point(raw[k]); len_.push_back(len_.back() + len(p - prev)); prev = p; } }
      const double L = len_.back();
      if (!(L > 1e-6 * size)) continue;
      const int count = std::max(32, (int)std::ceil(240 * std::min(1.0, L / size)));
      const double most = 2.0 / 96;                // (a grid cell of the tracing)
      auto atLen = [&](double at) {
        size_t k = 0; while (k + 2 < len_.size() && len_[k + 1] < at) k++;
        const double t = len_[k + 1] > len_[k] ? (at - len_[k]) / (len_[k + 1] - len_[k]) : 0;
        return onZero({ raw[k].u + (raw[k + 1].u - raw[k].u) * t, raw[k].v + (raw[k + 1].v - raw[k].v) * t }, most);
      };
      std::vector<UV> q; std::vector<double> at; std::vector<Graze> g;
      for (int k = 0; k <= count; k++) { at.push_back(L * k / count); q.push_back(atLen(at.back())); g.push_back(grazeAt(f, wrapU(q.back().u), wrapV(q.back().v))); }
      const bool closed = ch.closed;
      if (closed) q.back() = q.front();
      double gmax = 0; for (const Graze& x : g) gmax = std::max(gmax, x.grad);
      // the special points, each as a place along the chain and the point itself
      struct Cut { double at; UV q; };
      std::vector<Cut> cuts;
      const size_t n = q.size();
      for (size_t k = 0; k < n; k++) {
        // a crossing: the gradient at its least along the chain, and a point by where it and f are zero
        const size_t kb = k ? k - 1 : (closed ? n - 2 : k), ka = k + 1 < n ? k + 1 : (closed ? 1 : k);
        if (!g[k].ok || !(g[k].grad <= g[kb].grad && g[k].grad <= g[ka].grad && g[k].grad < 0.05 * gmax)) continue;
        if (closed && k == n - 1) continue;        // (the same point as the first)
        UV c = q[k];
        if (!pinchNear(c, 3.0 / 96)) continue;
        bool known = false;
        for (const UV& o : pinches) if (std::hypot((wrapU(o.u) - wrapU(c.u)) / spanU, (wrapV(o.v) - wrapV(c.v)) / spanV) < 1e-7) {
          UV oo = o;                                 // the very same point for every curve through it
          if (roundU) oo.u += spanU * std::round((c.u - o.u) / spanU);
          if (roundV) oo.v += spanV * std::round((c.v - o.v) / spanV);
          c = oo; known = true;
        }
        if (!known) pinches.push_back(c);
        // its place along the chain: the nearest of the two steps beside the sample
        double place = at[k];
        { const V3 x = point(c); double best = 1e300;
          for (size_t w : { kb, k }) { const size_t w2 = w == kb ? k : ka; if (w == w2) continue; const V3 a = point(q[w]), dd = point(q[w2]) - a; const double l2 = dot(dd, dd), t = l2 > 0 ? std::min(1.0, std::max(0.0, dot(x - a, dd) / l2)) : 0, r = len(a + dd * t - x);
            if (r < best) { best = r; const double a0 = w == kb && k == 0 ? at[kb] - L : at[w], a1 = w == k && k + 1 == n ? L + at[ka] : at[w2]; place = a0 + (a1 - a0) * t; } } }
        if (place < 0) place += L; if (place > L) place -= L;
        cuts.push_back({ place, c });
      }
      const size_t pinchCuts = cuts.size();
      auto nearPinch = [&](double x) { for (size_t c = 0; c < pinchCuts; c++) { double dd = std::fabs(cuts[c].at - x); if (closed) dd = std::min(dd, L - dd); if (dd < 2.5 * L / count) return true; } return false; };
      for (size_t k = 0; k + 1 < n; k++) {
        // the curve turning along the motion between two points: `across` changes sign
        if (!g[k].ok || !g[k + 1].ok || nearPinch(at[k]) || nearPinch(at[k + 1])) continue;
        if (g[k].across == 0 || g[k + 1].across == 0 || (g[k].across > 0) == (g[k + 1].across > 0)) continue;
        double a = at[k], b = at[k + 1]; const bool pa = g[k].across > 0; UV mid = q[k];
        for (int it = 0; it < 50; it++) { const double c = 0.5 * (a + b); mid = atLen(c); const Graze x = grazeAt(f, wrapU(mid.u), wrapV(mid.v)); if (!x.ok) break; if ((x.across > 0) == pa) a = c; else b = c; }
        cuts.push_back({ 0.5 * (a + b), atLen(0.5 * (a + b)) });
      }
      for (size_t k = 1; k + 1 < n; k++) {
        // the curve touching the motion's direction without turning through it
        if (!g[k].ok || !g[k - 1].ok || !g[k + 1].ok || nearPinch(at[k])) continue;
        const double x = std::fabs(g[k].across);
        if (!(x < 1e-4 && x <= std::fabs(g[k - 1].across) && x <= std::fabs(g[k + 1].across))) continue;
        if ((g[k - 1].across > 0) != (g[k + 1].across > 0)) continue;
        double a = at[k - 1], b = at[k + 1];
        auto val_ = [&](double c) { const UV w = atLen(c); return std::fabs(grazeAt(f, wrapU(w.u), wrapV(w.v)).across); };
        for (int it = 0; it < 60; it++) { const double c1 = a + (b - a) / 3, c2 = b - (b - a) / 3; if (val_(c1) < val_(c2)) b = c2; else a = c1; }
        if (val_(0.5 * (a + b)) < 1e-7) cuts.push_back({ 0.5 * (a + b), atLen(0.5 * (a + b)) });
      }
      std::sort(cuts.begin(), cuts.end(), [](const Cut& a, const Cut& b) { return a.at < b.at; });
      { std::vector<Cut> keep; for (const Cut& c : cuts) if (keep.empty() || c.at - keep.back().at > 1.5 * L / count) keep.push_back(c); cuts = keep; }
      if (g_arrangeDebug) for (const Cut& c : cuts) { const V3 p = point(c.q); const Graze x = grazeAt(f, wrapU(c.q.u), wrapV(c.q.v)); printf("split: face %d %s: special point at (%.9g %.9g %.9g), f %.3g, gradient %.3g of %.3g, across %.3g\n", (int)i, nm.c_str(), p.x, p.y, p.z, x.f, x.grad, gmax, x.across); }
      // the arcs between the special points
      auto arc = [&](double from_, const UV* a, double to, const UV* b) {
        std::vector<std::pair<double, double>> r;
        if (a) r.push_back({ wrapU(a->u), wrapV(a->v) });
        for (size_t k = 0; k < n; k++) {
          if (closed && k == n - 1 && !a && !b) { r.push_back(r.front()); break; }
          if (at[k] < from_ + (a ? 0.4 * L / count : -1e-12 * L) || at[k] > to - (b ? 0.4 * L / count : -1e-12 * L)) continue;
          r.push_back({ wrapU(q[k].u), wrapV(q[k].v) });
        }
        if (b) r.push_back({ wrapU(b->u), wrapV(b->v) });
        if (r.size() >= 2) runs.push_back(r);
      };
      if (cuts.empty()) { arc(0, nullptr, L, nullptr); continue; }
      if (closed) {
        // from the last special point over the chain's own start to the first
        std::vector<std::pair<double, double>> r; const Cut& a = cuts.back(); const Cut& b = cuts.front();
        r.push_back({ wrapU(a.q.u), wrapV(a.q.v) });
        for (size_t k = 0; k + 1 < n; k++) if (at[k] > a.at + 0.4 * L / count) r.push_back({ wrapU(q[k].u), wrapV(q[k].v) });
        for (size_t k = 0; k + 1 < n; k++) if (at[k] < b.at - 0.4 * L / count) r.push_back({ wrapU(q[k].u), wrapV(q[k].v) });
        r.push_back({ wrapU(b.q.u), wrapV(b.q.v) });
        runs.push_back(r);
      } else { arc(0, nullptr, cuts.front().at, &cuts.front().q); arc(cuts.back().at, &cuts.back().q, L, nullptr); }
      for (size_t c = 0; c + 1 < cuts.size(); c++) arc(cuts[c].at, &cuts[c].q, cuts[c + 1].at, &cuts[c + 1].q);
    }
    if (runs.empty()) { whole(); continue; }
    Owned cells; std::vector<std::pair<double, double>> samples; std::string why;
    const std::function<double(double, double)> fn = [&](double u, double v) { return f(u, v); };
    if (!arrangeCutFace(fs[i], runs, &fn, size, 2e-4 * size, cells.a, samples, why, 96)) throw Fail{ "krn.err.sweep_solid", 0, "split_own: " + why };
    if (g_arrangeDebug) printf("split: face %d %s: %d curves of grazing, %d pieces\n", (int)i, nm.c_str(), (int)runs.size(), (int)cells.a.GetSize());
    if (!cells.a.GetSize()) { whole(); continue; }
    if (g_arrangeDebug > 4) for (ULONG k = 0; k < cells.a.GetSize(); k++) dumpFaces(cells.a[k], "cell");
    for (ULONG k = 0; k < cells.a.GetSize(); k++) { parts.a.Add(cells.a[k]); names.push_back(nm); }
    cells.a.RemoveAll();
  }
  SmBrep* r = stitched(parts.a, names);
  if (!r) refuse("krn.err.sweep_solid", "split_own_open");
  return r;
}

SmBrep* join(SmBrep* body, SmBrep* tool) {       // consumes both
  SmBrep* r = nullptr;
  SmApiStatus st = SmApiBoolean(body, tool, SM_BO_UNION, r);
  if (st != SM_SUCCESS || !r) { delete body; delete tool; throw Fail{ "krn.err.sweep_solid", (long)st, "union" }; }
  return r;
}

/// One piece of the motion (the group property: every piece has the same velocity field, so `b`, split once, serves them all).
SmBrep* piece(SmBrep* b, const std::vector<int>& way, const Motion& m, int how, double eps, double tol, const Outer& outerOf) {
  SmTArray<SmFace*> fs; faces(b, fs);
  std::vector<SmFace*> front, rest;
  for (ULONG i = 0; i < fs.GetSize(); i++) (way[i] == 1 ? front : rest).push_back(fs[i]);
  if (front.empty()) return copyOf(b);             // the solid slides along itself
  if (how >= 5) return shellOf(b, rest, front, front, m, eps, tol, false, &outerOf);
  const bool plain = how > 2;
  if (how == 1 || how == 3) return shellOf(b, rest, front, front, m, eps, tol, plain);
  // way 2: the solid as it starts, united with each connected part of the front swept
  std::vector<int> part(front.size(), -1);
  int parts = 0;
  for (size_t i = 0; i < front.size(); i++) {
    if (part[i] >= 0) continue;
    std::vector<size_t> todo{ i }; part[i] = parts;
    while (!todo.empty()) {
      const size_t k = todo.back(); todo.pop_back();
      SmTArray<SmEdge*> es; front[k]->GetEdges(es);
      for (ULONG e = 0; e < es.GetSize(); e++) {
        SmTArray<SmFace*> nf; es[e]->GetFaces(nf);
        for (ULONG q = 0; q < nf.GetSize(); q++) for (size_t j = 0; j < front.size(); j++) if (front[j] == nf[q] && part[j] < 0) { part[j] = parts; todo.push_back(j); }
      }
    }
    parts++;
  }
  SmBrep* body = copyOf(b);
  for (int p = 0; p < parts; p++) {
    std::vector<SmFace*> group;
    for (size_t i = 0; i < front.size(); i++) if (part[i] == p) group.push_back(front[i]);
    SmBrep* tool = nullptr;
    try { tool = shellOf(b, group, group, group, m, eps, tol, plain); } catch (...) { delete body; throw; }
    body = join(body, tool);
  }
  return body;
}

// ------------------------------------------------------------------------------------------------ verification

/// The result held against the definition of the swept set. Returns the number of points looked at.
template <class Mo>
int verify(SmBrep* result, SmBrep* tool, const Mo& m, double size) {
  const Solid T(tool, 1e-9 * size), R(result, 1e-9 * size);
  const double step = 5e-4 * size;
  SmTArray<SmFace*> fs; faces(result, fs);
  const int per = fs.GetSize() > 60 ? 2 : fs.GetSize() > 24 ? 3 : fs.GetSize() > 8 ? 4 : 6;
  int looked = 0, undecided = 0;
  double tm[7] = { 0, 0, 0, 0, 0, 0, 0 };
  double onTol = 0; { SmPoint3d blo, bhi; check(SmApiBrepBoundingBox(result, TRUE, blo, bhi), "box"); onTol = 1e-7 * (1 + len(from(bhi) - from(blo))); }   // (once, not per face)
  auto now = []() { return std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now().time_since_epoch()).count(); };
  // one point p of face f: stepped out it is not swept, stepped in it is
  auto judge = [&](SmFace* f, int sg, V3 p) {
    const SmSurface* s = f->GetSurface();
    SmTArray<SmPoint2d> uv; SmPoint3d c; double d = 0;
    double t0 = now();
    if (SmApiSurfaceClosestPoint(s, sm(p), c, uv, d) != SM_SUCCESS || !uv.GetSize()) return;
    V3 q, n;
    if (!normalAt(s, s->GetNaturalUVDomain(), uv[0].x, uv[0].y, q, n)) return;
    tm[0] += now() - t0; t0 = now();
    n = n * sg;
    const V3 out = p + n * step, in = p - n * step;
    if (R.dist(out) < 0.5 * step || R.dist(in) < 0.5 * step) { tm[1] += now() - t0; return; }    // too near another face to judge
    tm[1] += now() - t0; t0 = now();
    looked++;
    const int a = member(T, m, out, 0.25 * step);
    int b = member(T, m, in, 0.25 * step);
    if (b == -1) b = member(T, m, in, 0.25 * step, true);        // asked again where SMLib's classification may have missed
    tm[2] += now() - t0;
    if (g_arrangeDebug && (a == 1 || b == -1)) printf("verify: face %s at (%.6g %.6g %.6g), outward (%.3g %.3g %.3g): outside %d, inside %d\n", nameIdOf(f) ? nameOf(f).c_str() : "?", p.x, p.y, p.z, n.x, n.y, n.z, a, b);
    if (a == 1) refuse("krn.err.sweep_unverified", "outside_is_swept");
    if (b == -1) refuse("krn.err.sweep_unverified", "inside_is_not_swept");
    if (a == 0 || b == 0) undecided++;
  };
  for (ULONG i = 0; i < fs.GetSize(); i++) {
    const int sg = outward(fs[i]);
    double t0 = now(); const std::vector<V3> fp = facePoints(fs[i], per, onTol); tm[3] += now() - t0;
    for (const V3& p : fp) judge(fs[i], sg, p);
    // beside every edge, a little way into the face: a piece of boundary that should not be there is bounded by edges
    SmTArray<SmEdge*> es; fs[i]->GetEdges(es);
    for (ULONG k = 0; k < es.GetSize(); k++) {
      SmCurve* cu = es[k]->GetCurve(); const SmExtent1d iv = es[k]->GetInterval();
      if (!cu) continue;
      for (double u : { 0.137, 0.5, 0.831 }) {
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
          double t1 = now();
          const bool got = SmApiSurfaceClosestPoint(fs[i]->GetSurface(), sm(from(e) + unit(side) * (way * step)), on, uv, dd) == SM_SUCCESS;
          tm[4] += now() - t1;
          if (!got) continue;
          // (a foot that stayed on the edge, where the surface ends there, is no point of the face's inside: at an edge sharper
          // than a right angle the step in along one face's normal leaves the solid through the other face)
          if (len(from(on) - from(e)) < 1.5 * step) continue;
          t1 = now(); const bool onFace = distToFace(fs[i], from(on)) < 1e-7 * size; tm[5] += now() - t1;
          if (onFace) { judge(fs[i], sg, from(on)); break; }
        }
      }
    }
  }
  const double tc = now();
  // completeness: just inside the moving solid at sample times is inside the result
  SmTArray<SmFace*> tf; faces(tool, tf);
  for (ULONG i = 0; i < tf.GetSize(); i++) {
    const int sg = outward(tf[i]);
    const SmSurface* s = tf[i]->GetSurface();
    for (const V3& p : facePoints(tf[i], tf.GetSize() > 12 ? 2 : 4)) {
      SmTArray<SmPoint2d> uv; SmPoint3d c; double d = 0;
      if (SmApiSurfaceClosestPoint(s, sm(p), c, uv, d) != SM_SUCCESS || !uv.GetSize()) continue;
      V3 q, n;
      if (!normalAt(s, s->GetNaturalUVDomain(), uv[0].x, uv[0].y, q, n)) continue;
      const V3 in = p - n * (sg * step);
      if (!T.inside(in) || T.dist(in) < 0.5 * step) continue;
      for (int k = 0; k <= 8; k++) {
        const V3 at = m.at(in, (k + (k && k < 8 ? 0.137 : 0)) / 8.0);
        looked++;
        // SMLib's point classification can miss (a ray through an edge): "outside" is held against the side of the nearest face
        if (!R.inside(at) && !R.behindNearest(at)) {
          if (g_arrangeDebug) { printf("verify: the solid's point (%.6g %.6g %.6g) at t %.4g is outside the result (%.4g from its boundary)\n", at.x, at.y, at.z, (k + (k && k < 8 ? 0.137 : 0)) / 8.0, R.dist(at));
            SmPointClassification pc(SmZoneTol3d(R.tol), &ctx()); R.b->Point3DClassify(sm(at), SmZoneTol3d(R.tol), TRUE, pc);
            SmTArray<SmRegion*> rg; R.b->GetRegions(rg);
            printf("  class %d (region %d), %d regions:", (int)pc.GetPointClass(), (int)SM_PC_REGION, (int)rg.GetSize());
            for (ULONG q = 0; q < rg.GetSize(); q++) printf(" [%s%s%s]", rg[q] == (SmRegion*)pc.GetObject() ? "HERE " : "", rg[q]->IsInfiniteRegion() == TRUE ? "infinite" : "finite", rg[q]->IsVoid() == TRUE ? " void" : "");
            for (const V3 dir : { V3{ 1, 0, 0 }, V3{ -1, 0, 0 }, V3{ 0, 1, 0 }, V3{ 0, 0, 1 }, V3{ 0.3, 0.5, 0.81 } }) { SmRegion* r = nullptr; SmPointClassification p2(SmZoneTol3d(R.tol), &ctx()); const SmStatus st = R.b->RayFire(sm(at), sm(dir), SmZoneTol3d(R.tol), r, p2); printf(" ray(%g %g %g): %s %s;", dir.x, dir.y, dir.z, st == SM_SUCCESS ? "ok" : "fails", r ? (r->IsInfiniteRegion() == TRUE ? "infinite" : "finite") : "none"); }
            printf("\n"); }
          refuse("krn.err.sweep_unverified", "swept_is_outside");
        }
      }
    }
  }
  tm[6] = now() - tc;
  if (g_arrangeDebug) printf("verify: ms: surface foot %.0f, distance to the result %.0f, membership %.0f, face points %.0f, beside-edge foot %.0f, on-face check %.0f, completeness %.0f; %d undecided of %d\n", tm[0], tm[1], tm[2], tm[3], tm[4], tm[5], tm[6], undecided, looked);
  if (looked < 20 || undecided * 50 > looked) refuse("krn.err.sweep_unverified", "undecided");
  return looked;
}


// ------------------------------------------------------------------------------------------------ a general motion of a smooth solid
//
// The solid is one closed smooth face (a ball, a torus, an ellipsoid, a free form). At every instant t the motion has a velocity field
// of its own, and the contact curves (N · V = 0) MOVE on the solid. As long as they stay the same number of closed loops, each loop
// is followed through time and the surface it passes over is interpolated (a tensor cubic spline); with the back half at the start
// and the front half at the end this closes. Where the sheets pass through one another the outer faces are selected. The result is
// verified against the swept set like every other sweep, or refused.

/// The motion's velocity at instant t as the solid sees it: itself a turn-and-slide field.
Motion instant(const GMotion& g, double t) {
  V3 d0, d[3]; const V3 p0 = g.fwd({ 0, 0, 0 }, t, &d0);
  V3 e[3], de[3];
  for (int i = 0; i < 3; i++) {
    const V3 x{ i == 0 ? 1.0 : 0.0, i == 1 ? 1.0 : 0.0, i == 2 ? 1.0 : 0.0 };
    e[i] = g.fwd(x, t, &d[i]) - p0; de[i] = d[i] - d0;
  }
  const V3 u{ dot(e[0], d0), dot(e[1], d0), dot(e[2], d0) };
  const V3 w{ dot(e[2], de[1]), dot(e[0], de[2]), dot(e[1], de[0]) };
  Motion m; m.u = u;
  const double l = len(w);
  if (l > 1e-12) { m.z = w * (1 / l); m.angle = l; }
  return m;
}

void moveG(SmBrep* b, const GMotion& g, double t) {
  const V3 p = g.at({ 0, 0, 0 }, t), x = g.at({ 1, 0, 0 }, t) - p, y = g.at({ 0, 1, 0 }, t) - p;
  SmAxis2Placement pl;
  if (pl.SetCanonical(sm(p), sm(unit(x)), sm(unit(y))) != SM_SUCCESS) refuse("krn.err.frame", "sweep_move");
  check(SmApiTransform(b, pl), "sweep_move");
}

/// A cubic spline with uniform knots through p[0 … n] with end derivatives (per knot step): n + 3 control points.
std::vector<V3> clamped(const std::vector<V3>& p, V3 m0, V3 mn) {
  const int n = (int)p.size() - 1;
  std::vector<V3> d(n + 3);
  d[0] = p[0]; d[n + 2] = p[n]; d[1] = p[0] + m0 * (1.0 / 3); d[n + 1] = p[n] - mn * (1.0 / 3);
  std::vector<double> A(n - 1), B(n - 1), C(n - 1); std::vector<V3> R(n - 1);
  for (int i = 1; i < n; i++) {
    double a = 1.0 / 6, b = 4.0 / 6, c = 1.0 / 6;
    if (i == 1) { a = 1.0 / 4; b = 7.0 / 12; }
    if (i == n - 1) { c = 1.0 / 4; b = 7.0 / 12; }
    A[i - 1] = a; B[i - 1] = b; C[i - 1] = c; R[i - 1] = p[i];
  }
  R[0] = R[0] - d[1] * A[0]; R[n - 2] = R[n - 2] - d[n + 1] * C[n - 2];
  for (int i = 1; i < n - 1; i++) { const double f = A[i] / B[i - 1]; B[i] -= f * C[i - 1]; R[i] = R[i] - R[i - 1] * f; }
  d[n] = R[n - 2] * (1 / B[n - 2]);
  for (int i = n - 3; i >= 0; i--) d[i + 2] = (R[i] - d[i + 3] * C[i]) * (1 / B[i]);
  return d;
}

struct Loop { std::vector<UV> uv; std::vector<V3> p; };

struct Surf {
  const SmSurface* s; SmExtent2d d; bool roundU, roundV; double size;
  UV wrap(UV q) const {
    auto w = [](double x, double lo, double hi, bool round) { if (round) { while (x < lo) x += hi - lo; while (x > hi) x -= hi - lo; return x; } return std::min(hi, std::max(lo, x)); };
    return { w(q.u, d.GetMin().x, d.GetMax().x, roundU), w(q.v, d.GetMin().y, d.GetMax().y, roundV) };
  }
  UV between(UV a, UV b, double t) const {
    double du = b.u - a.u, dv = b.v - a.v;
    if (roundU) du = std::remainder(du, d.GetMax().x - d.GetMin().x);
    if (roundV) dv = std::remainder(dv, d.GetMax().y - d.GetMin().y);
    return wrap({ a.u + du * t, a.v + dv * t });
  }
  V3 point(UV q) const { V3 p, a, b; if (!evalAt(s, q.u, q.v, p, a, b)) refuse("krn.err.sweep_solid", "graze_point"); return p; }
  UV snapped(const FaceFn& f, UV q) const {
    const double wu = d.GetMax().x - d.GetMin().x, wv = d.GetMax().y - d.GetMin().y, hu = 1e-6 * wu, hv = 1e-6 * wv;
    for (int it = 0; it < 30; it++) {
      const double x = f(q.u, q.v);
      const UV a = wrap({ q.u + hu, q.v }), b = wrap({ q.u - hu, q.v }), c = wrap({ q.u, q.v + hv }), e = wrap({ q.u, q.v - hv });
      const double su = (f(a.u, a.v) - f(b.u, b.v)) / 2e-6, sv = (f(c.u, c.v) - f(e.u, e.v)) / 2e-6, g2 = su * su + sv * sv;
      if (!(g2 > 0)) break;
      const double du = -x * su / g2 * wu, dv = -x * sv / g2 * wv;
      q = wrap({ q.u + du, q.v + dv });
      if (std::fabs(du) < 1e-12 * wu && std::fabs(dv) < 1e-12 * wv) break;
    }
    return q;
  }
  /// A closed chain made fine: points of f = 0 no further apart than `gap`.
  Loop fine(const FaceFn& f, const Chain& ch, double gap) const {
    Loop out;
    const size_t n = ch.p.size();
    for (size_t i = 0; i < n; i++) {
      const UV a = snapped(f, ch.p[i]), b = snapped(f, ch.p[(i + 1) % n]);
      const int k = std::max(1, (int)std::ceil(len(point(b) - point(a)) / gap));
      for (int j = 0; j < k; j++) {
        const UV q = j ? snapped(f, between(a, b, (double)j / k)) : a;
        const V3 p = point(q);
        if (!out.p.empty() && len(p - out.p.back()) < 1e-7 * size) continue;
        out.uv.push_back(q); out.p.push_back(p);
      }
    }
    if (out.p.size() > 2 && len(out.p.front() - out.p.back()) < 1e-6 * size) { out.p.pop_back(); out.uv.pop_back(); }
    return out;
  }
};

/// Open chains that end at one point of space (the two sides of a pole or of a seam) joined into loops.
std::vector<Chain> joined(const Surf& S, const std::vector<Chain>& in) {
  std::vector<Chain> open, out;
  for (const Chain& c : in) (c.closed || c.p.size() < 2 ? out : open).push_back(c);
  const double near = 0.02 * S.size;
  while (!open.empty()) {
    Chain c = open.back(); open.pop_back();
    while (true) {
      const V3 end = S.point(c.p.back());
      if (c.p.size() > 3 && len(end - S.point(c.p.front())) < near) { c.closed = true; break; }
      size_t pick = open.size(); bool turned = false; double best = near;
      for (size_t i = 0; i < open.size(); i++) {
        if (len(S.point(open[i].p.front()) - end) < best) { best = len(S.point(open[i].p.front()) - end); pick = i; turned = false; }
        if (len(S.point(open[i].p.back()) - end) < best) { best = len(S.point(open[i].p.back()) - end); pick = i; turned = true; }
      }
      if (pick == open.size()) break;
      if (turned) std::reverse(open[pick].p.begin(), open[pick].p.end());
      c.p.insert(c.p.end(), open[pick].p.begin(), open[pick].p.end());
      open.erase(open.begin() + pick);
    }
    out.push_back(c);
  }
  return out;
}

/// `count` points evenly spaced by arc length round the loop `l`, starting nearest to `from_` and running along `dir`.
Loop resample(const Surf& S, const FaceFn& f, Loop l, const Loop* before, int count) {
  const size_t n = l.p.size();
  double s0 = 0;
  std::vector<double> at{ 0 };
  if (before) {
    const V3 start = before->p[0], dir = before->p[1] - before->p[count - 1];
    size_t best = 0;
    for (size_t i = 1; i < n; i++) if (len(l.p[i] - start) < len(l.p[best] - start)) best = i;
    if (dot(l.p[(best + 1) % n] - l.p[(best + n - 1) % n], dir) < 0) { std::reverse(l.p.begin(), l.p.end()); std::reverse(l.uv.begin(), l.uv.end()); best = n - 1 - best; }
    for (size_t i = 1; i <= n; i++) at.push_back(at.back() + len(l.p[i % n] - l.p[i - 1]));
    // the foot of the old start on the new loop: on a chord beside the nearest point
    double bd = 1e300;
    for (size_t k : { (best + n - 1) % n, best }) {
      const V3 a = l.p[k], c = l.p[(k + 1) % n] - a;
      const double t = std::min(1.0, std::max(0.0, dot(start - a, c) / dot(c, c))), dd = len(a + c * t - start);
      if (dd < bd) { bd = dd; s0 = at[k] + t * (at[k + 1] - at[k]); }
    }
  } else for (size_t i = 1; i <= n; i++) at.push_back(at.back() + len(l.p[i % n] - l.p[i - 1]));
  const double total = at.back();
  Loop out;
  for (int j = 0; j < count; j++) {
    double s = s0 + total * j / count; if (s >= total) s -= total;
    const size_t k = std::min(n - 1, (size_t)(std::upper_bound(at.begin(), at.end(), s) - at.begin()) - 1);
    const double t = at[k + 1] > at[k] ? (s - at[k]) / (at[k + 1] - at[k]) : 0;
    const UV q = S.snapped(f, S.between(l.uv[k], l.uv[(k + 1) % n], t));
    out.uv.push_back(q); out.p.push_back(S.point(q));
  }
  return out;
}

/// The surfaces the contact loops pass over, one spline each (world points), followed through time.
std::vector<SmBSplineSurface*> envelope(SmFace* face, const GMotion& g, double size, int& nt, int& ns) {
  const SmSurface* s = face->GetSurface();
  const SmExtent2d d = face->GetUVDomain();
  auto closedIn = [&](bool inU) {
    for (int k = 1; k < 5; k++) {
      V3 p, q, a, c;
      const double x = inU ? d.GetMin().y + (d.GetMax().y - d.GetMin().y) * k / 5.3 : d.GetMin().x + (d.GetMax().x - d.GetMin().x) * k / 5.3;
      if (!evalAt(s, inU ? d.GetMin().x : x, inU ? x : d.GetMin().y, p, a, c) || !evalAt(s, inU ? d.GetMax().x : x, inU ? x : d.GetMax().y, q, a, c)) return false;
      if (len(p - q) > 1e-7 * size) return false;
    }
    return true;
  };
  const Surf S{ s, d, closedIn(true), closedIn(false), size };
  const int sg = outward(face);
  std::vector<std::vector<Loop>> rows;       // rows[k][c]: loop c at instant k
  auto loopsAt = [&](int k) {
    const Motion m = instant(g, (double)k / nt);
    FaceFn f{ s, d, sg, &m };
    double vmax = std::max(1e-12, m.angle * size + len(m.u));
    const std::vector<Chain> chains = zeroChains(f, 1e-11 * vmax, S.roundU, S.roundV, true);
    if (chains.empty()) refuse("krn.err.sweep_solid", "contact_none");
    std::vector<Loop> out;
    for (const Chain& ch : joined(S, chains)) {
      if (!ch.closed) refuse("krn.err.sweep_solid", "contact_open");
      Loop l = S.fine(f, ch, size / 600);
      if (l.p.size() < 8) refuse("krn.err.sweep_solid", "contact_small");
      out.push_back(l);
    }
    if (k && out.size() != rows.back().size()) refuse("krn.err.sweep_solid", "contact_changes");
    std::vector<Loop> ordered;
    std::vector<bool> used(out.size(), false);
    for (size_t c = 0; c < out.size(); c++) {
      size_t pick = c;
      if (k) {
        const V3 start = rows.back()[c].p[0]; double best = 1e300;
        for (size_t i = 0; i < out.size(); i++) {
          if (used[i]) continue;
          for (const V3& p : out[i].p) if (len(p - start) < best) { best = len(p - start); pick = i; }
        }
        if (best > 0.2 * size) refuse("krn.err.sweep_solid", "contact_jumps");
      }
      used[pick] = true;
      ordered.push_back(resample(S, f, out[pick], k ? &rows.back()[c] : nullptr, ns));
    }
    rows.push_back(ordered);
  };
  for (int k = 0; k <= nt; k++) loopsAt(k);
  std::vector<SmBSplineSurface*> out;
  for (size_t c = 0; c < rows[0].size(); c++) {
    // along each loop (periodic), then along time
    std::vector<std::vector<V3>> C;
    for (int k = 0; k <= nt; k++) {
      std::vector<V3> p;
      for (const V3& x : rows[k][c].p) p.push_back(g.at(x, (double)k / nt));
      p.push_back(p[0]);
      std::vector<V3> mm(ns, V3{ 0, 0, 0 });
      for (int it = 0; it < 40; it++) for (int i = 0; i < ns; i++) mm[i] = ((p[i + 1] - p[(i + ns - 1) % ns]) * 3 - mm[(i + ns - 1) % ns] - mm[(i + 1) % ns]) * 0.25;
      C.push_back(clamped(p, mm[0], mm[0]));
    }
    const size_t nv = C[0].size(), nu = nt + 3;
    std::vector<V3> net(nu * nv);
    for (size_t j = 0; j < nv; j++) {
      std::vector<V3> p; for (int k = 0; k <= nt; k++) p.push_back(C[k][j]);
      const V3 m0 = (p[0] * -25 + p[1] * 48 - p[2] * 36 + p[3] * 16 - p[4] * 3) * (1.0 / 12);
      const V3 m1 = (p[nt] * 25 - p[nt - 1] * 48 + p[nt - 2] * 36 - p[nt - 3] * 16 + p[nt - 4] * 3) * (1.0 / 12);
      const std::vector<V3> col = clamped(p, m0, m1);
      for (size_t i = 0; i < nu; i++) net[i * nv + j] = col[i];
    }
    std::vector<double> ku{ 0, 0, 0 }, kv{ 0, 0, 0 };
    for (int i = 0; i <= nt; i++) ku.push_back(i);
    for (int i = 0; i <= ns; i++) kv.push_back(i);
    for (int i = 0; i < 3; i++) { ku.push_back(nt); kv.push_back(ns); }
    out.push_back(sweepNet(ku, kv, net, nu, nv));
  }
  return out;
}

}   // namespace

/// A screw of many turns from a few: what the solid passes through at one height depends only on the turns during which the
/// solid reaches that height, so between two planes square to the axis one lead apart, clear of where the screw starts and ends,
/// every lead of the result is the same slab moved on. `build` makes the sweep of the first K turns; it is cut by the two
/// planes, and its faces below, the slab's faces (once for every lead) and its faces above (moved on) are sewn into one solid.
/// Not verified here: the caller holds the result against the whole motion.
template <class Build>
SmBrep* repeatedScrew(SmBrep* tool, const Motion& m, double size, Build build) {
  if (!(m.angle > 0) || !(len(m.u) > 1e-9 * size)) refuse("krn.err.sweep_solid", "not_periodic");
  const double N = m.angle / TAU;
  const V3 d = unit(m.u); const double lead = len(m.u) / N;
  SmPoint3d lo, hi; check(SmApiBrepBoundingBox(tool, TRUE, lo, hi), "box");
  double a = 1e300, b = -1e300;
  for (int c = 0; c < 8; c++) { const double x = dot(V3{ c & 1 ? hi.x : lo.x, c & 2 ? hi.y : lo.y, c & 4 ? hi.z : lo.z } - m.o, d); a = std::min(a, x); b = std::max(b, x); }
  // the lower plane: a little above the solid where it starts (a few heights are tried: a plane may shave a sliver off a face)
  const double offs[3] = { 0.0371, 0.1437, 0.2711 };
  const double reach = (b + offs[2] * lead - a) / lead;
  const int more = (int)std::floor(N - 1 - reach - 1e-9);            // leads that are copies
  if (more < 2) refuse("krn.err.sweep_solid", "not_periodic");
  const double K = N - more;
  Motion first = m; first.angle = m.angle * K / N; first.u = m.u * (K / N);
  Owned own;
  const auto t0 = std::chrono::steady_clock::now();
  auto since = [&]() { return (int)std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::steady_clock::now() - t0).count(); };
  own.a.Add(build(first));
  SmBrep* A = own.a[0];
  if (g_arrangeDebug) printf("repeat: %g turns as %g and %d leads more; the first built in %d ms\n", N, K, more, since());
  SmPoint3d alo, ahi; check(SmApiBrepBoundingBox(A, TRUE, alo, ahi), "box");
  const double S = 2 * len(from(ahi) - from(alo)) + 2 * len(from(alo) - m.o) + 2 * len(from(ahi) - m.o) + size;
  const V3 x = perp(d), y = cross(d, x);
  auto at = [&](double z1, std::string& why) -> SmBrep* {
  Owned own;
  auto between = [&](double h0, double h1) {
    SmBrep* box = nullptr; check(SmApiCreateBox(SmVector3d(0, 0, 0), 2 * S, 2 * S, h1 - h0, box), "create_box");
    SmAxis2Placement pl;
    const V3 o = m.o + d * h0 - x * S - y * S;
    if (pl.SetCanonical(sm(o), sm(x), sm(y)) != SM_SUCCESS || SmApiTransform(box, pl) != SM_SUCCESS) { delete box; refuse("krn.err.frame", "repeat_cut"); }
    SmBrep* part = copyOf(A); SmBrep* r = nullptr;
    SmApiStatus st = SmApiBoolean(part, box, SM_BO_INTERSECTION, r);
    if (st != SM_SUCCESS || !r) { delete part; delete box; throw Fail{ "krn.err.sweep_solid", (long)st, "repeat_cut" }; }
    own.a.Add(r);
    return r;
  };
  SmBrep* parts[3] = { between(z1 - S, z1), between(z1, z1 + lead), between(z1 + lead, z1 + lead + S) };
  Owned sheets; std::vector<std::string> names;
  const double flat = 1e-7 * size;
  for (int k = 0; k < 3; k++) {
    SmTArray<SmFace*> fs; faces(parts[k], fs);
    std::vector<SmFace*> keep;
    for (ULONG i = 0; i < fs.GetSize(); i++) {
      const SmSurface* sf = fs[i]->GetSurface();
      SmPoint3d pp; SmVector3d nn;
      if (sf && sf->IsPlanar(1e-9 * size, &pp, &nn) == TRUE && len(cross(unit(from(nn)), d)) < 1e-9) {
        const double h = dot(from(pp) - m.o, d);
        if (std::fabs(h - z1) < flat || std::fabs(h - z1 - lead) < flat) continue;          // a cut face
      }
      keep.push_back(fs[i]);
    }
    if (keep.empty()) refuse("krn.err.sweep_solid", "repeat_empty");
    const int from_ = k == 2 ? more : 0, to = k == 0 ? 0 : more;      // below: as it is; the slab: once for every lead; above: moved on
    for (int shift = from_; shift <= to; shift++) {
      const ULONG was = sheets.a.GetSize();
      copies(parts[k], keep, Motion{}, 0, sheets.a);
      for (ULONG q = was; q < sheets.a.GetSize(); q++) {
        if (shift) check(SmApiTranslate(sheets.a[q], sm(d * (lead * shift))), "translate");
        SmTArray<SmFace*> g; faces(sheets.a[q], g);
        names.push_back(g.GetSize() && nameIdOf(g[0]) ? nameOf(g[0]) : "sweep.side");
      }
    }
  }
  if (g_arrangeDebug) printf("repeat: cut at %d ms, %d faces to sew\n", since(), (int)sheets.a.GetSize());
  SmBrep* r = stitched(sheets.a, names);
  if (g_arrangeDebug) printf("repeat: sewn at %d ms: %s\n", since(), r ? "closed" : "open");
  if (!r) { why = "repeat: " + std::to_string(more + 1) + " leads of " + std::to_string(sheets.a.GetSize()) + " faces do not close"; return (SmBrep*)nullptr; }
  // every face must be one SMLib finds a point in (a sliver shaved off by a plane is not)
  SmTArray<SmFace*> rf; faces(r, rf); int poor = 0;
  for (ULONG i = 0; i < rf.GetSize(); i++) { try { insidePoint(rf[i]); } catch (const Fail&) { poor++; } }
  if (poor) { if (g_arrangeDebug) printf("repeat: %d faces with no inside point\n", poor); delete r; why = "repeat: sliver faces"; return (SmBrep*)nullptr; }
  return r;
  };
  std::string why;
  for (double off : offs) { if (SmBrep* r = at(b + off * lead, why)) return r; }
  throw Fail{ "krn.err.sew_open", 0, why };
}


/// Everything the solid `h` passes through: angle 0 = a slide by `advance`; otherwise a turn by `angle` radians (right-handed
/// about the line base + s·axis) with the advance along that line. how: 1 = one shell, 2 = front faces united (file header); 3, 4 = the same, the shells stitched and not merged;
/// 5 = the outer faces chosen (SMLib's cuts), 6, 7 = the same by our own arrangement (bind_arrange.cpp), 8 = our arrangement with no
/// face split first; + 10 = the grazing curves traced the careful way (crossings followed through, corners cut, grazing borders
/// left out); + 100 = a screw of many turns built from its first few (repeatedScrew).
std::string opSolidSweep(int h, val base, val axis, double angle, val advance, double step, int how0, std::string tag) {
  return runJson([&] {
    const bool repeat = how0 >= 100;
    const int how1 = repeat ? how0 - 100 : how0;
    Motion m;
    m.o = vec3(base, "solid_sweep"); m.z = unit(vec3(axis, "solid_sweep")); m.u = vec3(advance, "solid_sweep"); m.angle = angle;
    if (!(angle >= 0) || angle > 200 * TAU || (angle == 0 && !(len(m.u) > 0)) || (angle > 0 && len(cross(m.u, m.z)) > 1e-12 * (1 + len(m.u))) || !(step > 0) || (how1 % 10 < 1 || how1 % 10 > 8 || how1 / 10 > 2 || (how1 / 10 == 2 && how1 % 10 == 8))) refuse("krn.err.bad_size", "solid_sweep");
    SmBrep* tool = get(h);
    SmBoolean solid = FALSE; SmApiBrepIsManifoldSolid(tool, solid);
    if (solid != TRUE) refuse("krn.err.not_solid", "solid_sweep");
    SmPoint3d lo, hi; check(SmApiBrepBoundingBox(tool, TRUE, lo, hi), "box");
    const double size = std::max(1e-9, len(from(hi) - from(lo)));
    if (!(speedScale(m, from(lo), from(hi)) > 0)) return solidJson(put(copyOf(tool)));
    const double tol = 1e-9 * size;
    const bool ownSplit = how1 > 20;                 // + 20: the faces split by our own cut (splitOwn)
    const KeepDomains keeping(ownSplit);
    const bool neat = how1 > 10;
    const int how = how1 % 10 ? how1 % 10 : 10;
    // the sweep of the solid through one motion, a solid, not yet held against its definition
    auto build = [&](const Motion& mm) -> SmBrep* {
      const double eps = 1e-8 * speedScale(mm, from(lo), from(hi));
      const int pieces = mm.angle > 0 ? std::max(1, (int)std::ceil(mm.angle / step - 1e-9)) : 1;
      if (pieces > 400) refuse("krn.err.bad_size", "solid_sweep_pieces");
      const Solid T(tool, 1e-9 * size);
      SmBrep* result = nullptr;
      try {
        if (how >= 8) result = unsplit(tool, mm, size, eps, tol, true, Outer{ &T, 5e-4 * size, true, 48.0 });   // no face split first
        else {
          Owned own;
          SmBrep* parted = ownSplit ? splitOwn(tool, mm, size, eps) : split(tool, mm, size, eps, neat);
          if (g_arrangeDebug > 4) dumpFaces(parted, ownSplit ? "own split" : "split");
          own.a.Add(parted);
          SmTArray<SmFace*> fs; faces(parted, fs);
          std::vector<int> way;
          for (ULONG i = 0; i < fs.GetSize(); i++) { const int w = faceWay(fs[i], mm, eps * (neat ? 1e4 : 100)); if (w == 2) refuse("krn.err.sweep_solid", "unsplit_face"); way.push_back(w); }
          Motion part = mm; part.angle = mm.angle / pieces; part.u = mm.u * (1.0 / pieces);
          for (int k = 0; k < pieces; k++) {
            SmBrep* at = copyOf(parted);
            try { if (k) moveBrep(at, part, k); } catch (...) { delete at; throw; }
            own.a.Add(at);
            // the faces of the moved copy are in the same order
            SmBrep* one = piece(at, way, part, how, eps, tol, Outer{ &T, 5e-4 * size, how >= 6, how == 7 ? 96.0 : 48.0 });
            result = result ? join(result, one) : one;
          }
        }
        SmBoolean ok = FALSE; SmApiBrepIsManifoldSolid(result, ok);
        if (ok != TRUE) refuse("krn.err.sweep_unverified", "not_solid");
        canon(result);
      } catch (...) { delete result; throw; }
      return result;
    };
    const auto t0 = std::chrono::steady_clock::now();
    auto since = [&]() { return (int)std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::steady_clock::now() - t0).count(); };
    SmBrep* result = repeat ? repeatedScrew(tool, m, size, build) : build(m);
    if (g_arrangeDebug) { SmTArray<SmFace*> f; faces(result, f); double area = 0, volume = 0, mass = 0; SmPoint3d c(0, 0, 0); SmVector3d mi(0, 0, 0), pi(0, 0, 0);
      const bool got = SmApiBrepComputeMassProperties(result, 1e-6, 1.0, SmPoint3d(0, 0, 0), area, volume, mass, c, mi, pi) == SM_SUCCESS;
      printf("sweep: built in %d ms, %d faces, volume %.9g area %.9g%s\n", since(), (int)f.GetSize(), volume, area, got ? "" : " (not measured)"); }
    try {
      if (repeat) {
        SmBoolean ok = FALSE; SmApiBrepIsManifoldSolid(result, ok);
        if (ok != TRUE) refuse("krn.err.sweep_unverified", "not_solid");
        canon(result);
      }
      const int looked = verify(result, tool, m, size);
      if (g_arrangeDebug) printf("sweep: verified at %d ms, %d points; so far %ld distances (%.0f ms), %ld classifications (%.0f ms), %ld nearest-face checks\n", since(), looked, g_nDist, g_msDist, g_nInside, g_msInside, g_nBehind);
    } catch (...) { if (g_arrangeDebug) printf("sweep: refused at %d ms; so far %ld distances (%.0f ms), %ld classifications (%.0f ms), %ld nearest-face checks\n", since(), g_nDist, g_msDist, g_nInside, g_msInside, g_nBehind); delete result; throw; }
    SmTArray<SmFace*> rf; faces(result, rf);
    for (ULONG i = 0; i < rf.GetSize(); i++) if (!nameIdOf(rf[i])) setName(rf[i], tagOf(tag, "side"));
    Json j; j.s = solidJson(put(result));
    return j.s;
  });
}


/// Everything the one-faced smooth solid `h` passes through in the motion `steps` (GMotion), per step 10 numbers: turn = 1,
/// base, axis, a0, a1, a2; slide = 0, v0, v1, v2. pieces: the envelope is cut into this many spans of time (so that it can be cut
/// against itself); outer: go straight to the selection of the outer faces.
std::string opMotionSweep(int h, val steps, int pieces, int outer, std::string tag) {
  return runJson([&] {
    const unsigned n = steps["length"].as<unsigned>();
    if (!n || n % 10 || n > 80 || pieces < 1 || pieces > 24) refuse("krn.err.bad_size", "motion_sweep");
    GMotion g;
    for (unsigned i = 0; i < n; i += 10) {
      double a[10]; for (int k = 0; k < 10; k++) { a[k] = steps[i + k].as<double>(); if (!std::isfinite(a[k])) refuse("krn.err.bad_size", "motion_sweep"); }
      Step s{}; s.turn = a[0] == 1;
      if (s.turn) { s.o = { a[1], a[2], a[3] }; const V3 z{ a[4], a[5], a[6] }; if (!(len(z) > 0)) refuse("krn.err.bad_size", "motion_axis"); s.z = unit(z); s.a0 = a[7]; s.a1 = a[8]; s.a2 = a[9]; }
      else { s.v0 = { a[1], a[2], a[3] }; s.v1 = { a[4], a[5], a[6] }; s.v2 = { a[7], a[8], a[9] }; }
      g.steps.push_back(s);
    }
    SmBrep* tool = get(h);
    SmBoolean solid = FALSE; SmApiBrepIsManifoldSolid(tool, solid);
    if (solid != TRUE) refuse("krn.err.not_solid", "motion_sweep");
    SmTArray<SmFace*> tf; faces(tool, tf);
    if (tf.GetSize() != 1) refuse("krn.err.sweep_solid", "one_smooth_face");
    SmPoint3d lo, hi; check(SmApiBrepBoundingBox(tool, TRUE, lo, hi), "box");
    const double size = std::max(1e-9, len(from(hi) - from(lo)));
    // how far the fastest corner of the box travels sets the number of instants
    double path = 0;
    for (int c = 0; c < 8; c++) {
      const V3 p{ c & 1 ? hi.x : lo.x, c & 2 ? hi.y : lo.y, c & 4 ? hi.z : lo.z };
      double l = 0; V3 prev = g.at(p, 0);
      for (int k = 1; k <= 200; k++) { const V3 q = g.at(p, k / 200.0); l += len(q - prev); prev = q; }
      path = std::max(path, l);
    }
    if (!(path > 1e-9 * size)) return solidJson(put(copyOf(tool)));
    int nt = std::min(300, std::max(64, (int)std::ceil(path / size * 32))), ns = 96;
    Owned sheets;
    std::vector<std::string> names;
    std::vector<SmBSplineSurface*> env = envelope(tf[0], g, size, nt, ns);
    for (SmBSplineSurface* srf : env) {
      const SmExtent2d d = srf->GetNaturalUVDomain();
      for (int i = 0; i < pieces; i++) for (int j = 0; j < 2; j++) {
        SmSurface* copy = nullptr;
        SmExtent2d part(SmPoint2d(nt * (double)i / pieces, ns * j / 2.0), SmPoint2d(nt * (double)(i + 1) / pieces, ns * (j + 1) / 2.0));
        check(srf->Copy(ctx(), copy), "surface_copy");
        sheets.a.Add(sweepSheetOf(copy, part)); names.push_back("sweep.side");
      }
      delete srf;
    }
    // the solid's back half where the motion starts, its front half where it ends
    for (int end = 0; end < 2; end++) {
      const Motion m = instant(g, end);
      const double vmax = std::max(1e-12, m.angle * size + len(m.u));
      bool done = false;
      for (double step : { 0.01, 0.002, 0.0004 }) {
        ribbonStep = step;
        SmBrep* parted = nullptr;
        try { parted = split(tool, m, size, 1e-8 * vmax, true); } catch (...) { ribbonStep = 0.01; if (step < 0.001) throw; continue; }
        ribbonStep = 0.01;
        Owned own; own.a.Add(parted);
        SmTArray<SmFace*> fs; faces(parted, fs);
        std::vector<int> way;
        for (ULONG i = 0; i < fs.GetSize(); i++) way.push_back(faceWay(fs[i], m, 1e-4 * vmax));
        bool mixed = false; for (int w : way) mixed = mixed || w == 2 || w == 0;
        if (mixed) continue;
        for (ULONG i = 0; i < fs.GetSize(); i++) {
          if (way[i] != (end ? 1 : -1)) continue;
          const ULONG was = sheets.a.GetSize();
          copies(parted, { fs[i] }, Motion{}, 0, sheets.a);
          moveG(sheets.a[was], g, end);
          names.push_back("sweep.cap");
        }
        done = true;
        break;
      }
      if (!done) refuse("krn.err.sweep_solid", "unsplit_face");
    }
    const Solid T(tool, 1e-9 * size);
    SmBrep* result = nullptr;
    try {
      if (!outer) result = stitched(sheets.a, names);
      if (!result) result = outerShell(sheets.a, g, Outer{ &T, 5e-4 * size, outer >= 2, outer == 3 ? 96.0 : 48.0 });
      SmBoolean ok = FALSE; SmApiBrepIsManifoldSolid(result, ok);
      if (ok != TRUE) refuse("krn.err.sweep_unverified", "not_solid");
      canon(result);
      verify(result, tool, g, size);
    } catch (...) { delete result; throw; }
    SmTArray<SmFace*> rf; faces(result, rf);
    for (ULONG i = 0; i < rf.GetSize(); i++) if (!nameIdOf(rf[i])) setName(rf[i], tagOf(tag, "side"));
    return solidJson(put(result));
  });
}

}   // namespace krn

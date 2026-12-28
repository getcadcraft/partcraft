// SPDX-License-Identifier: Apache-2.0
// bind_arrange.cpp — CadCraft's own arrangement of a closed shell that passes through itself. Ours (Apache-2.0). SMLib is used to
// evaluate surfaces and trimming curves and to make a trimmed face from a surface and its loops; every intersection is ours.
//
// The shell is a set of faces, each with a side (its normal as the shell is walked, +1 = the surface's own Su × Sv), that close
// up as an IMMERSED surface: the boundary of a 3-chain that covers every point a whole number of times, never negatively (a swept
// solid's shell is one: the solid where the motion starts plus everything its front faces pass over). Where the faces cross each
// other the true boundary is the part of the shell with nothing on its outer side:
//
//   1. every face is meshed on a grid of its own parameters;
//   2. triangle pairs that cross give segments, joined into chains by the mesh edge and triangle that made each end (so the
//      chains' topology is exact), one predicate evaluated the same way whoever asks;
//   3. each chain point is moved onto both surfaces by Newton (S_a(u,v) = S_b(s,t) in the plane across the chain), points on a
//      border the two faces share are left out (neighbours meet there, they do not cross), runs are cut where they leave a
//      face's trimmed region, and their ends are put on the border curve they reach;
//   4. where two curves cross on a face (three surfaces meet) the point is solved for on all three and put into each curve;
//   5. on every face the curves and the border make a planar map in (u, v); its cells are the pieces of the face;
//   6. a cell is on the boundary when the winding number of the whole shell just off its outer side is 0;
//   7. each kept cell becomes a trimmed face (its loops as curves in (u, v): border pieces as they were, cuts as cubic splines
//      through the solved points); the caller sews them and holds the result against its definition.
//
// Nothing here knows what the shell is of. A shell that is not closed, a cell that cannot be judged, a curve that cannot be
// followed: the arrangement fails and says why; the caller refuses.

#include "smlib_bind.h"

#include <SmEdgeuse.h>
#include <SmLoop.h>
#include <SmLoopuse.h>
#include <SmTrimmingTools.h>

#include <algorithm>
#include <chrono>
#include <cstdint>
#include <functional>
#include <map>
#include <unordered_map>

namespace krn {

int g_arrangeDebug = 0;
/// The time one arrangement may take, ms (0: as long as it needs): past it the arrangement is given up (krn.err.arrange,
/// "time"), so that it can be tried before a slower or less sure way without holding that way up.
double g_arrangeBudget = 0;
/// How near its own border (in units of the tolerance) a nearly tangent crossing must run to be taken for that border lying on
/// the other face rather than for a crossing (0: within three mesh steps, as the sweep of a smooth solid needs).
double g_arrangeTouch = 0;
namespace {
std::chrono::steady_clock::time_point g_arrangeStart;
void arrangeTick() {
  if (!(g_arrangeBudget > 0)) return;
  if (std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - g_arrangeStart).count() > g_arrangeBudget) refuse("krn.err.arrange", "time");
}
}
#define ADBG(...) do { if (g_arrangeDebug) { printf(__VA_ARGS__); printf("\n"); } } while (0)

namespace {

using std::vector;

struct P2 { double x, y; };
inline P2 operator+(P2 a, P2 b) { return { a.x + b.x, a.y + b.y }; }
inline P2 operator-(P2 a, P2 b) { return { a.x - b.x, a.y - b.y }; }
inline P2 operator*(P2 a, double s) { return { a.x * s, a.y * s }; }
inline double len(P2 a) { return std::hypot(a.x, a.y); }
inline double cross2(P2 a, P2 b) { return a.x * b.y - a.y * b.x; }
inline P2 mix(P2 a, P2 b, double t) { return { a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t }; }
inline V3 mix(V3 a, V3 b, double t) { return a + (b - a) * t; }

struct Ev { V3 p, du, dv; };

/// One border edge of a face, as it runs round its loop.
struct BEdge {
  SmBSplineCurve* c = nullptr;       // the face's own trimming curve in (u, v) (the face keeps it)
  double t0 = 0, t1 = 0;             // walked from t0 to t1 (t0 > t1: against the curve)
  vector<P2> uv; vector<double> t;   // samples along the walk, raw (u, v)
  vector<V3> p;                      // the same in space
  int loop = 0;
  bool point = false;                // the edge is one point of space (a pole): places on it are told apart by t alone
};

struct Patch {
  SmFace* f = nullptr; const SmSurface* s = nullptr; std::string name;
  double u0 = 0, u1 = 1, v0 = 0, v1 = 1, su = 1, sv = 1;       // the (u, v) box; su, sv: lengths per unit of u, v
  int nu = 0, nv = 0, vbase = 0, tbase = 0;
  vector<V3> g;                      // (nu + 1) × (nv + 1) points
  vector<BEdge> be; int loops = 0;
  bool rect = false;                 // the region is the whole box
  V3 lo{ 0, 0, 0 }, hi{ 0, 0, 0 };
  int sign = 1;
  bool eval(P2 q, Ev& e) const {
    SmVector3d p, a, b;
    if (SmApiEvaluateSurfaceDerivatives(s, SmVector2d(q.x, q.y), p, a, b) != SM_SUCCESS) return false;
    e.p = from(p); e.du = from(a); e.dv = from(b); return true;
  }
  V3 point(P2 q) const { SmPoint3d p; if (s->EvaluatePoint(SmPoint2d(q.x, q.y), p) != SM_SUCCESS) refuse("krn.err.arrange", "evaluate"); return from(p); }
  P2 clampUV(P2 q) const { return { std::min(u1, std::max(u0, q.x)), std::min(v1, std::max(v0, q.y)) }; }
  P2 scaled(P2 q) const { return { (q.x - u0) * su, (q.y - v0) * sv }; }
  double wu = 0, wv = 0;             // the grid's lines drawn a little towards one side, differently on every face (see arrangeOuter)
  P2 gridUV(int i, int j) const { const double x = (double)i / nu, y = (double)j / nv; return { u0 + (u1 - u0) * (x + wu * x * (1 - x)), v0 + (v1 - v0) * (y + wv * y * (1 - y)) }; }
  /// Is the raw (u, v) point in the trimmed region (even-odd over the border samples)?
  bool inside(P2 q) const {
    if (rect) return q.x >= u0 && q.x <= u1 && q.y >= v0 && q.y <= v1;
    bool in = false;
    for (const BEdge& e : be) for (size_t k = 0; k + 1 < e.uv.size(); k++) {
      const P2 a = e.uv[k], b = e.uv[k + 1];
      if ((a.y > q.y) != (b.y > q.y) && q.x < a.x + (b.x - a.x) * (q.y - a.y) / (b.y - a.y)) in = !in;
    }
    return in;
  }
  /// The same for one edge.
  double edgeNear(V3 x, size_t e, double& at) const {
    double best = 1e300; at = 0;
    for (size_t k = 0; k + 1 < be[e].p.size(); k++) {
      const V3 a = be[e].p[k], d = be[e].p[k + 1] - a; const double dd = dot(d, d);
      const double s = dd > 0 ? std::min(1.0, std::max(0.0, dot(x - a, d) / dd)) : 0, r = len(a + d * s - x);
      if (r < best) { best = r; at = k + s; }
    }
    return best;
  }
  /// The nearest border sample segment to a point of space: edge, place along it (index + share), distance.
  double borderNear(V3 x, int& edge, double& at) const {
    double best = 1e300; edge = -1; at = 0;
    for (size_t e = 0; e < be.size(); e++) for (size_t k = 0; k + 1 < be[e].p.size(); k++) {
      const V3 a = be[e].p[k], d = be[e].p[k + 1] - a; const double dd = dot(d, d);
      const double s = dd > 0 ? std::min(1.0, std::max(0.0, dot(x - a, d) / dd)) : 0, r = len(a + d * s - x);
      if (r < best) { best = r; edge = (int)e; at = k + s; }
    }
    return best;
  }
};

P2 curveUV(const SmBSplineCurve* c, double t) { SmPoint3d p; if (c->EvaluatePoint(t, p) != SM_SUCCESS) refuse("krn.err.arrange", "trim_curve"); return { p.x, p.y }; }

/// How far a point is from a face's border, measured to the border curves themselves where the sampled border says it is
/// within `within` (the samples alone are off by their sag).
double borderTrue(const Patch& P, V3 x, double within) {
  int e; double at; const double d = P.borderNear(x, e, at);
  if (e < 0 || d > within) return d;
  const BEdge& b = P.be[e]; const size_t k = std::min(b.t.size() - 2, (size_t)at);
  double lo = b.t[k > 0 ? k - 1 : 0], hi = b.t[std::min(b.t.size() - 1, k + 2)], best = d;
  for (int it = 0; it < 40; it++) {
    const double m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3;
    const double d1 = len(P.point(P.clampUV(curveUV(b.c, m1))) - x), d2 = len(P.point(P.clampUV(curveUV(b.c, m2))) - x);
    if (d1 < d2) hi = m2; else lo = m1;
    best = std::min(best, std::min(d1, d2));
  }
  return best;
}

/// The same to one border edge, from the place `at` on it (sample index + share).
double edgeTrue(const Patch& P, size_t e, V3 x, double at) {
  const BEdge& b = P.be[e]; const size_t k = std::min(b.t.size() - 2, (size_t)at);
  double lo = b.t[k > 0 ? k - 1 : 0], hi = b.t[std::min(b.t.size() - 1, k + 2)], best = 1e300;
  for (int it = 0; it < 40; it++) {
    const double m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3;
    const double d1 = len(P.point(P.clampUV(curveUV(b.c, m1))) - x), d2 = len(P.point(P.clampUV(curveUV(b.c, m2))) - x);
    if (d1 < d2) hi = m2; else lo = m1;
    best = std::min(best, std::min(d1, d2));
  }
  return best;
}

bool solve(int n, double* A, double* b) {        // Gauss with partial pivoting, A row-major n × n; false when singular
  for (int c = 0; c < n; c++) {
    int piv = c; for (int r = c + 1; r < n; r++) if (std::fabs(A[r * n + c]) > std::fabs(A[piv * n + c])) piv = r;
    if (!(std::fabs(A[piv * n + c]) > 1e-300)) return false;
    if (piv != c) { for (int k = 0; k < n; k++) std::swap(A[c * n + k], A[piv * n + k]); std::swap(b[c], b[piv]); }
    for (int r = c + 1; r < n; r++) { const double f = A[r * n + c] / A[c * n + c]; if (f == 0) continue; for (int k = c; k < n; k++) A[r * n + k] -= f * A[c * n + k]; b[r] -= f * b[c]; }
  }
  for (int r = n - 1; r >= 0; r--) { double s = b[r]; for (int k = r + 1; k < n; k++) s -= A[r * n + k] * b[k]; b[r] = s / A[r * n + r]; }
  for (int r = 0; r < n; r++) if (!std::isfinite(b[r])) return false;
  return true;
}

/// A cubic spline with uniform knots 0 … n through p[0 … n] (n ≥ 5), its end slopes from the points: n + 3 control points.
template <class T> vector<T> cubicThrough(const vector<T>& p) {
  const int n = (int)p.size() - 1;
  const T m0 = (p[0] * -25.0 + p[1] * 48.0 + p[2] * -36.0 + p[3] * 16.0 + p[4] * -3.0) * (1.0 / 12);
  const T mn = (p[n] * 25.0 + p[n - 1] * -48.0 + p[n - 2] * 36.0 + p[n - 3] * -16.0 + p[n - 4] * 3.0) * (1.0 / 12);
  vector<T> d(n + 3);
  d[0] = p[0]; d[n + 2] = p[n]; d[1] = p[0] + m0 * (1.0 / 3); d[n + 1] = p[n] + mn * (-1.0 / 3);
  vector<double> A(n - 1), B(n - 1), C(n - 1); vector<T> R(n - 1);
  for (int i = 1; i < n; i++) {
    double a = 1.0 / 6, b = 4.0 / 6, c = 1.0 / 6;
    if (i == 1) { a = 1.0 / 4; b = 7.0 / 12; }
    if (i == n - 1) { c = 1.0 / 4; b = 7.0 / 12; }
    A[i - 1] = a; B[i - 1] = b; C[i - 1] = c; R[i - 1] = p[i];
  }
  R[0] = R[0] + d[1] * -A[0]; R[n - 2] = R[n - 2] + d[n + 1] * -C[n - 2];
  for (int i = 1; i < n - 1; i++) { const double f = A[i] / B[i - 1]; B[i] -= f * C[i - 1]; R[i] = R[i] + R[i - 1] * -f; }
  d[n] = R[n - 2] * (1 / B[n - 2]);
  for (int i = n - 3; i >= 0; i--) d[i + 2] = (R[i] + d[i + 3] * -C[i]) * (1 / B[i]);
  return d;
}

// ------------------------------------------------------------------------------------------------ the faces as patches

void borderOf(Patch& pa, double h) {
  SmTArray<SmLoop*> loops; pa.f->GetLoops(loops);
  struct Raw { SmBSplineCurve* c; double a, b; P2 pa, pb; };
  for (ULONG l = 0; l < loops.GetSize(); l++) {
    SmTArray<SmEdgeuse*> eus; loops[l]->GetEdgeuses(eus);
    if (!eus.GetSize()) continue;
    vector<Raw> raw;
    for (ULONG k = 0; k < eus.GetSize(); k++) {
      SmBSplineCurve* c = nullptr;
      if (eus[k]->GetOrCreateUVTrimCurve(c) != SM_SUCCESS || !c) refuse("krn.err.arrange", "trim_curve");
      const SmExtent1d iv = c->GetNaturalInterval();
      raw.push_back({ c, iv.GetMin(), iv.GetMax(), curveUV(c, iv.GetMin()), curveUV(c, iv.GetMax()) });
    }
    // each edge turned so that it starts where the one before ended (the loop's own order is kept)
    const size_t n = raw.size();
    auto d = [&](P2 a, P2 b) { return len(pa.scaled(a) - pa.scaled(b)); };
    if (n > 1) {
      const Raw& nx = raw[1];
      if (std::min(d(raw[0].pa, nx.pa), d(raw[0].pa, nx.pb)) < std::min(d(raw[0].pb, nx.pa), d(raw[0].pb, nx.pb))) { std::swap(raw[0].a, raw[0].b); std::swap(raw[0].pa, raw[0].pb); }
      for (size_t k = 1; k < n; k++) if (d(raw[k].pb, raw[k - 1].pb) < d(raw[k].pa, raw[k - 1].pb)) { std::swap(raw[k].a, raw[k].b); std::swap(raw[k].pa, raw[k].pb); }
    }
    for (size_t k = 0; k < n; k++) {
      BEdge e; e.c = raw[k].c; e.t0 = raw[k].a; e.t1 = raw[k].b; e.loop = pa.loops;
      // samples: enough for the length in space
      double L = 0; V3 prev = pa.point(pa.clampUV(raw[k].pa));
      for (int i = 1; i <= 16; i++) { const V3 q = pa.point(pa.clampUV(curveUV(e.c, e.t0 + (e.t1 - e.t0) * i / 16.0))); L += len(q - prev); prev = q; }
      const int m = std::min(4000, std::max(16, (int)std::ceil(2 * L / h)));
      for (int i = 0; i <= m; i++) { const double t = e.t0 + (e.t1 - e.t0) * i / m; const P2 q = pa.clampUV(curveUV(e.c, t)); e.t.push_back(t); e.uv.push_back(q); e.p.push_back(pa.point(q)); }
      e.point = L < 1e-9 * (1 + len(e.p.front()));
      pa.be.push_back(e);
    }
    pa.loops++;
  }
  if (pa.be.empty()) refuse("krn.err.arrange", "no_border");
  // the region is the whole box when every sample lies on the box's sides and one loop walks them
  bool onBox = pa.loops == 1;
  const double eu = 1e-9 * (pa.u1 - pa.u0), ev = 1e-9 * (pa.v1 - pa.v0);
  for (const BEdge& e : pa.be) for (const P2& q : e.uv) if (!(std::fabs(q.x - pa.u0) < eu || std::fabs(q.x - pa.u1) < eu || std::fabs(q.y - pa.v0) < ev || std::fabs(q.y - pa.v1) < ev)) onBox = false;
  double area = 0;
  for (const BEdge& e : pa.be) for (size_t k = 0; k + 1 < e.uv.size(); k++) area += cross2(e.uv[k], e.uv[k + 1]);
  pa.rect = onBox && std::fabs(0.5 * std::fabs(area) - (pa.u1 - pa.u0) * (pa.v1 - pa.v0)) < 1e-6 * (pa.u1 - pa.u0) * (pa.v1 - pa.v0);
}

/// Loops made to run with the region on their left (outer counter-clockwise in (u, v), holes clockwise).
void orientLoops(Patch& pa) {
  vector<double> area(pa.loops, 0);
  for (const BEdge& e : pa.be) for (size_t k = 0; k + 1 < e.uv.size(); k++) area[e.loop] += 0.5 * cross2(pa.scaled(e.uv[k]), pa.scaled(e.uv[k + 1]));
  int outer = 0; for (int l = 1; l < pa.loops; l++) if (std::fabs(area[l]) > std::fabs(area[outer])) outer = l;
  vector<BEdge> out;
  for (int l = 0; l < pa.loops; l++) {
    vector<BEdge> mine; for (const BEdge& e : pa.be) if (e.loop == l) mine.push_back(e);
    const bool flip = (l == outer) != (area[l] > 0);
    if (flip) {
      std::reverse(mine.begin(), mine.end());
      for (BEdge& e : mine) { std::swap(e.t0, e.t1); std::reverse(e.uv.begin(), e.uv.end()); std::reverse(e.t.begin(), e.t.end()); std::reverse(e.p.begin(), e.p.end()); }
    }
    for (BEdge& e : mine) out.push_back(e);
  }
  pa.be = out;
}

void meshOf(Patch& pa, double h) {
  // lengths along u and v from a coarse net
  const int K = 12; double Lu = 0, Lv = 0;
  vector<V3> q((K + 1) * (K + 1));
  for (int i = 0; i <= K; i++) for (int j = 0; j <= K; j++) q[i * (K + 1) + j] = pa.point({ pa.u0 + (pa.u1 - pa.u0) * i / K, pa.v0 + (pa.v1 - pa.v0) * j / K });
  for (int j = 0; j <= K; j++) { double l = 0; for (int i = 0; i < K; i++) l += len(q[(i + 1) * (K + 1) + j] - q[i * (K + 1) + j]); Lu = std::max(Lu, l); }
  for (int i = 0; i <= K; i++) { double l = 0; for (int j = 0; j < K; j++) l += len(q[i * (K + 1) + j + 1] - q[i * (K + 1) + j]); Lv = std::max(Lv, l); }
  pa.su = std::max(Lu, 1e-12) / (pa.u1 - pa.u0); pa.sv = std::max(Lv, 1e-12) / (pa.v1 - pa.v0);
  pa.nu = std::min(1200, std::max(6, (int)std::ceil(Lu / h))); pa.nv = std::min(1200, std::max(6, (int)std::ceil(Lv / h)));
  while ((double)pa.nu * pa.nv > 200000) { pa.nu = std::max(6, pa.nu * 3 / 4); pa.nv = std::max(6, pa.nv * 3 / 4); }
  pa.g.resize((pa.nu + 1) * (pa.nv + 1));
  pa.lo = { 1e300, 1e300, 1e300 }; pa.hi = { -1e300, -1e300, -1e300 };
  for (int i = 0; i <= pa.nu; i++) for (int j = 0; j <= pa.nv; j++) {
    const V3 p = pa.point(pa.gridUV(i, j)); pa.g[i * (pa.nv + 1) + j] = p;
    pa.lo = { std::min(pa.lo.x, p.x), std::min(pa.lo.y, p.y), std::min(pa.lo.z, p.z) }; pa.hi = { std::max(pa.hi.x, p.x), std::max(pa.hi.y, p.y), std::max(pa.hi.z, p.z) };
  }
}

// ------------------------------------------------------------------------------------------------ where the meshes cross

struct Mesh {
  const vector<Patch>* ps;
  vector<int> patchOfV, patchOfT;    // per patch: first vertex, first triangle (in the patches); these map an id back
  int patchOfVertex(int v) const { int lo = 0, hi = (int)ps->size() - 1; while (lo < hi) { const int m = (lo + hi + 1) / 2; if ((*ps)[m].vbase <= v) lo = m; else hi = m - 1; } return lo; }
  int patchOfTri(int t) const { int lo = 0, hi = (int)ps->size() - 1; while (lo < hi) { const int m = (lo + hi + 1) / 2; if ((*ps)[m].tbase <= t) lo = m; else hi = m - 1; } return lo; }
  void tri(int t, int v[3]) const {
    const Patch& p = (*ps)[patchOfTri(t)]; const int k = t - p.tbase, c = k / 2, i = c / p.nv, j = c % p.nv, w = p.nv + 1;
    const int a = p.vbase + i * w + j, b = a + w, d = b + 1, e = a + 1;
    if (k & 1) { v[0] = a; v[1] = d; v[2] = e; } else { v[0] = a; v[1] = b; v[2] = d; }
  }
  V3 pos(int v) const { const Patch& p = (*ps)[patchOfVertex(v)]; return p.g[v - p.vbase]; }
  P2 uv(int v) const { const Patch& p = (*ps)[patchOfVertex(v)]; const int k = v - p.vbase; return p.gridUV(k / (p.nv + 1), k % (p.nv + 1)); }
  /// The volume of (a, b, c, d), computed from the points in the order of their ids whoever asks: one answer per four points.
  double orient(int a, int b, int c, int d) const {
    int id[4] = { a, b, c, d }; bool odd = false;
    for (int i = 0; i < 3; i++) for (int j = 0; j < 3 - i; j++) if (id[j] > id[j + 1]) { std::swap(id[j], id[j + 1]); odd = !odd; }
    const V3 p0 = pos(id[0]), x = pos(id[1]) - p0, y = pos(id[2]) - p0, z = pos(id[3]) - p0;
    const double v = dot(cross(x, y), z);
    return odd ? -v : v;
  }
};

struct MPoint { int pe, pt; P2 uvE, uvT; V3 p; };      // a mesh edge of patch pe through a triangle of patch pt
struct PKey { int a, b, t; bool operator==(const PKey& o) const { return a == o.a && b == o.b && t == o.t; } };
struct PKeyHash { size_t operator()(const PKey& k) const { uint64_t h = (uint64_t)(unsigned)k.a * 0x9E3779B97F4A7C15ull; h ^= (uint64_t)(unsigned)k.b * 0xC2B2AE3D27D4EB4Full + (h << 6) + (h >> 2); h ^= (uint64_t)(unsigned)k.t * 0x165667B19E3779F9ull + (h << 6) + (h >> 2); return (size_t)h; } };

struct Chain { int A, B; vector<int> pts; bool closed = false; };

struct Crossings {
  vector<MPoint> pts; vector<std::pair<int, int>> segs; vector<std::pair<int, int>> segPatch; int odd = 0, flat = 0;
};

/// Every pair of mesh triangles that cross, as a segment between two keyed points.
void crossMeshes(const vector<Patch>& ps, const Mesh& M, double h, Crossings& X) {
  // a uniform hash of the triangles by their boxes
  int nt = 0; for (const Patch& p : ps) nt += 2 * p.nu * p.nv;
  if (nt > 1500000) refuse("krn.err.arrange", "too_many_triangles");
  vector<V3> lo(nt), hi(nt);
  V3 all{ 1e300, 1e300, 1e300 };
  for (int t = 0; t < nt; t++) {
    int v[3]; M.tri(t, v); const V3 a = M.pos(v[0]), b = M.pos(v[1]), c = M.pos(v[2]);
    lo[t] = { std::min({ a.x, b.x, c.x }), std::min({ a.y, b.y, c.y }), std::min({ a.z, b.z, c.z }) };
    hi[t] = { std::max({ a.x, b.x, c.x }), std::max({ a.y, b.y, c.y }), std::max({ a.z, b.z, c.z }) };
    all = { std::min(all.x, lo[t].x), std::min(all.y, lo[t].y), std::min(all.z, lo[t].z) };
  }
  const double cell = 2.0 * h;
  std::unordered_map<uint64_t, vector<int>> grid;
  auto key = [](int x, int y, int z) { return ((uint64_t)(x & 0x1FFFFF) << 42) | ((uint64_t)(y & 0x1FFFFF) << 21) | (uint64_t)(z & 0x1FFFFF); };
  for (int t = 0; t < nt; t++) {
    const int x0 = (int)((lo[t].x - all.x) / cell), x1 = (int)((hi[t].x - all.x) / cell), y0 = (int)((lo[t].y - all.y) / cell), y1 = (int)((hi[t].y - all.y) / cell), z0 = (int)((lo[t].z - all.z) / cell), z1 = (int)((hi[t].z - all.z) / cell);
    for (int x = x0; x <= x1; x++) for (int y = y0; y <= y1; y++) for (int z = z0; z <= z1; z++) grid[key(x, y, z)].push_back(t);
  }
  std::unordered_map<PKey, int, PKeyHash> pointOf;
  std::unordered_map<uint64_t, char> done;
  auto pierce = [&](const int e[2], int te, const int v[3], int tt, const double dpl[2], vector<int>& out) {
    // the edge e (of triangle te) through the triangle v (= tt); dpl: the edge's ends against v's plane
    if ((dpl[0] > 0) == (dpl[1] > 0)) return;
    const double e1 = M.orient(e[0], e[1], v[0], v[1]), e2 = M.orient(e[0], e[1], v[1], v[2]), e3 = M.orient(e[0], e[1], v[2], v[0]);
    if (!((e1 > 0) == (e2 > 0) && (e2 > 0) == (e3 > 0))) return;
    const PKey k{ std::min(e[0], e[1]), std::max(e[0], e[1]), tt };
    auto it = pointOf.find(k);
    if (it != pointOf.end()) { out.push_back(it->second); return; }
    const double t = dpl[0] / (dpl[0] - dpl[1]), sum = e1 + e2 + e3;
    MPoint m; m.pe = M.patchOfTri(te); m.pt = M.patchOfTri(tt);
    m.uvE = mix(M.uv(e[0]), M.uv(e[1]), t); m.p = mix(M.pos(e[0]), M.pos(e[1]), t);
    const P2 a = M.uv(v[0]), b = M.uv(v[1]), c = M.uv(v[2]);
    m.uvT = sum != 0 ? P2{ (a.x * e2 + b.x * e3 + c.x * e1) / sum, (a.y * e2 + b.y * e3 + c.y * e1) / sum } : a;
    pointOf[k] = (int)X.pts.size(); out.push_back((int)X.pts.size()); X.pts.push_back(m);
  };
  for (auto& cellOf : grid) {
    const vector<int>& ts = cellOf.second;
    for (size_t i = 0; i < ts.size(); i++) for (size_t j = i + 1; j < ts.size(); j++) {
      const int t1 = std::min(ts[i], ts[j]), t2 = std::max(ts[i], ts[j]);
      if (hi[t1].x < lo[t2].x || hi[t2].x < lo[t1].x || hi[t1].y < lo[t2].y || hi[t2].y < lo[t1].y || hi[t1].z < lo[t2].z || hi[t2].z < lo[t1].z) continue;
      int a[3], b[3]; M.tri(t1, a); M.tri(t2, b);
      bool shares = false; for (int x = 0; x < 3; x++) for (int y = 0; y < 3; y++) if (a[x] == b[y]) shares = true;
      if (shares) continue;
      const int pa = M.patchOfTri(t1);
      if (pa == M.patchOfTri(t2)) {              // one face against itself: only parts of it that are apart on the face
        const Patch& P = ps[pa]; const int c1 = (t1 - P.tbase) / 2, c2 = (t2 - P.tbase) / 2;
        if (std::abs(c1 / P.nv - c2 / P.nv) <= 2 && std::abs(c1 % P.nv - c2 % P.nv) <= 2) continue;
      }
      const uint64_t pk = ((uint64_t)(unsigned)t1 << 32) | (unsigned)t2;
      if (ts.size() > 2) { auto ins = done.emplace(pk, 1); if (!ins.second) continue; }
      double da[3], db[3];
      for (int k = 0; k < 3; k++) da[k] = M.orient(b[0], b[1], b[2], a[k]);
      if ((da[0] > 0) == (da[1] > 0) && (da[1] > 0) == (da[2] > 0)) continue;
      for (int k = 0; k < 3; k++) db[k] = M.orient(a[0], a[1], a[2], b[k]);
      if ((db[0] > 0) == (db[1] > 0) && (db[1] > 0) == (db[2] > 0)) continue;
      // two triangles in one plane do not cross (faces that lie on each other are dealt with by their borders)
      const double flat = 1e-7 * h * h * h;
      if (std::max({ std::fabs(da[0]), std::fabs(da[1]), std::fabs(da[2]) }) < flat || std::max({ std::fabs(db[0]), std::fabs(db[1]), std::fabs(db[2]) }) < flat) { X.flat++; continue; }
      vector<int> got;
      for (int k = 0; k < 3; k++) { const int e[2] = { a[k], a[(k + 1) % 3] }; const double d[2] = { da[k], da[(k + 1) % 3] }; pierce(e, t1, b, t2, d, got); }
      for (int k = 0; k < 3; k++) { const int e[2] = { b[k], b[(k + 1) % 3] }; const double d[2] = { db[k], db[(k + 1) % 3] }; pierce(e, t2, a, t1, d, got); }
      if (X.segs.size() > 600000) refuse("krn.err.arrange", "too_many_crossings");
      if (got.size() == 2) { X.segs.push_back({ got[0], got[1] }); X.segPatch.push_back({ M.patchOfTri(t1), M.patchOfTri(t2) }); }
      else if (!got.empty()) X.odd++;
    }
  }
}

/// The segments joined end to end by their shared points.
vector<Chain> chainsOf(const Crossings& X) {
  vector<vector<int>> at(X.pts.size());
  for (size_t s = 0; s < X.segs.size(); s++) { at[X.segs[s].first].push_back((int)s); at[X.segs[s].second].push_back((int)s); }
  vector<char> used(X.segs.size(), 0);
  vector<Chain> out;
  auto walk = [&](int start) {
    Chain c; int p = start;
    int first = -1; for (int s : at[p]) if (!used[s]) { first = s; break; }
    if (first < 0) return;
    c.A = X.segPatch[first].first; c.B = X.segPatch[first].second;
    c.pts.push_back(p);
    while (true) {
      int s = -1; for (int k : at[p]) if (!used[k]) { s = k; break; }
      if (s < 0) break;
      used[s] = 1; p = X.segs[s].first == p ? X.segs[s].second : X.segs[s].first;
      if (p == start) { c.closed = true; break; }
      c.pts.push_back(p);
    }
    if (c.pts.size() >= 2) out.push_back(c);
  };
  for (size_t p = 0; p < at.size(); p++) if (at[p].size() == 1) walk((int)p);
  for (size_t p = 0; p < at.size(); p++) if (at[p].size() >= 2) walk((int)p);
  return out;
}

// ------------------------------------------------------------------------------------------------ the curves, solved

struct CPt { P2 a, b; V3 p; bool node = false; };
struct End { int edge[2] = { -1, -1 }; double t[2] = { 0, 0 }; int kind() const { return (edge[0] >= 0 ? 1 : 0) + (edge[1] >= 0 ? 2 : 0); } };   // on a border edge of A ([0]) and / or of B ([1]); neither: free
struct Curve { int A, B; vector<CPt> pts; bool closed = false; End e0, e1; int E = -1, edge = -1; bool line = false; };   // line: a straight helper cut in (u, v) (arrangeCutFace)
// B < 0: a border edge (`edge` of face E) lying on face A, where the two faces lie on each other; its points keep the edge's
// parameter in b.x

struct Ctx {
  vector<Patch> ps; double size = 1, h = 1; std::string why;
  double on = 1e-6;                  // how far apart two things that are one may be: the model's own tolerance, or a millionth of the size
  bool tightU = false, tightV = false;   // a piece is made over the part of the surface it covers along u (v), not over the face's whole box
  vector<Curve> curves;
};

/// (a, b) moved onto both surfaces, staying in the plane through p0 across the direction T.
bool onBoth(const Patch& A, const Patch& B, P2& a, P2& b, V3 p0, V3 T, V3& out, double tol) {
  for (int it = 0; it < 25; it++) {
    Ev x, y;
    if (!A.eval(a, x) || !B.eval(b, y)) return false;
    const V3 r = x.p - y.p; const double g = dot(x.p - p0, T);
    if (len(r) < tol && std::fabs(g) < tol) { out = (x.p + y.p) * 0.5; return true; }
    double J[16] = { x.du.x, x.dv.x, -y.du.x, -y.dv.x, x.du.y, x.dv.y, -y.du.y, -y.dv.y, x.du.z, x.dv.z, -y.du.z, -y.dv.z, dot(T, x.du), dot(T, x.dv), 0, 0 };
    double rhs[4] = { -r.x, -r.y, -r.z, -g };
    if (!solve(4, J, rhs)) return false;
    // no step longer than a good part of the box
    double s = 1;
    const double lim[4] = { 0.2 * (A.u1 - A.u0), 0.2 * (A.v1 - A.v0), 0.2 * (B.u1 - B.u0), 0.2 * (B.v1 - B.v0) };
    for (int k = 0; k < 4; k++) if (std::fabs(rhs[k]) * s > lim[k]) s = lim[k] / std::fabs(rhs[k]);
    a = A.clampUV({ a.x + rhs[0] * s, a.y + rhs[1] * s }); b = B.clampUV({ b.x + rhs[2] * s, b.y + rhs[3] * s });
  }
  return false;
}

/// Where the border edge `e` of patch E (walked parameter t) meets the surface of patch O at (s, t): solved from a start.
bool borderHit(const Patch& E, const BEdge& e, const Patch& O, double& t, P2& o, V3& out, double tol) {
  const double tlo = std::min(e.t0, e.t1), thi = std::max(e.t0, e.t1), ht = 1e-6 * (thi - tlo);
  for (int it = 0; it < 30; it++) {
    const P2 q = E.clampUV(curveUV(e.c, t));
    const double ta = std::max(tlo, t - ht), tb = std::min(thi, t + ht);
    const P2 qa = E.clampUV(curveUV(e.c, ta)), qb = E.clampUV(curveUV(e.c, tb));
    Ev x, y;
    if (!E.eval(q, x) || !O.eval(o, y)) return false;
    const V3 r = x.p - y.p;
    if (len(r) < tol) { out = (x.p + y.p) * 0.5; return true; }
    const V3 dt = (x.du * (qb.x - qa.x) + x.dv * (qb.y - qa.y)) * (1 / (tb - ta));
    double J[9] = { dt.x, -y.du.x, -y.dv.x, dt.y, -y.du.y, -y.dv.y, dt.z, -y.du.z, -y.dv.z };
    double rhs[3] = { -r.x, -r.y, -r.z };
    if (!solve(3, J, rhs)) return false;
    double s = 1;
    const double lim[3] = { 0.2 * (thi - tlo), 0.2 * (O.u1 - O.u0), 0.2 * (O.v1 - O.v0) };
    for (int k = 0; k < 3; k++) if (std::fabs(rhs[k]) * s > lim[k]) s = lim[k] / std::fabs(rhs[k]);
    t = std::min(thi, std::max(tlo, t + rhs[0] * s)); o = O.clampUV({ o.x + rhs[1] * s, o.y + rhs[2] * s });
  }
  return false;
}

/// The parameter of border edge e at place `at` (sample index + share).
double edgeParam(const BEdge& e, double at) { const size_t k = std::min(e.t.size() - 2, (size_t)at); return e.t[k] + (e.t[k + 1] - e.t[k]) * (at - k); }

bool edgesMeet(const Patch& E, const BEdge& e, double& t, const Patch& O, const BEdge& o, double& s, V3& out, double& gap);
bool project(const Patch& O, P2& q, V3 p, double& dist);

void solveChains(Ctx& C, const Crossings& X, const vector<Chain>& chains) {
  // (g_arrangeTouch: faces that close in on each other, where a crossing runs beside two borders that are not one)
  const double tol = 1e-11 * C.size, shared = g_arrangeTouch > 0 ? 2 * C.on : 2e-4 * C.size, sharedRaw = g_arrangeTouch > 0 ? std::min(shared, 0.1 * C.h) : 0.1 * C.h;
  int dropped = 0, failed = 0, tangent = 0, along = 0;
  for (const Chain& ch : chains) {
    arrangeTick();
    const Patch& A = C.ps[ch.A]; const Patch& B = C.ps[ch.B];
    // the mesh points as (a, b): for a face against itself the two sides are told apart by following on
    vector<CPt> raw;
    for (int id : ch.pts) {
      const MPoint& m = X.pts[id]; CPt q; q.p = m.p;
      if (ch.A != ch.B) { if (m.pe == ch.A) { q.a = m.uvE; q.b = m.uvT; } else { q.a = m.uvT; q.b = m.uvE; } }
      else {
        q.a = m.uvE; q.b = m.uvT;
        if (!raw.empty()) {
          const double keep = len(A.scaled(q.a) - A.scaled(raw.back().a)) + len(A.scaled(q.b) - A.scaled(raw.back().b));
          const double swap = len(A.scaled(q.b) - A.scaled(raw.back().a)) + len(A.scaled(q.a) - A.scaled(raw.back().b));
          if (swap < keep) std::swap(q.a, q.b);
        }
      }
      raw.push_back(q);
    }
    bool closed = ch.closed;
    if (closed && ch.A == ch.B) {      // a loop of a face against itself that comes back with its sides exchanged is one open run
      const double keep = len(A.scaled(raw.front().a) - A.scaled(raw.back().a)), swap = len(A.scaled(raw.front().a) - A.scaled(raw.back().b));
      if (swap < keep) closed = false;
    }
    size_t n = raw.size();
    // solved points; a point that is not solved, or lies on a border of both faces, ends a run
    vector<CPt> ok(n); vector<char> good(n, 0);
    for (size_t i = 0; i < n; i++) {
      const V3 before = raw[closed ? (i + n - 1) % n : (i ? i - 1 : 0)].p, after = raw[closed ? (i + 1) % n : std::min(n - 1, i + 1)].p;
      V3 T = after - before; const double l = len(T);
      if (!(l > 0)) continue;
      T = T * (1 / l);
      CPt q = raw[i];
      { int e; double at; if (A.borderNear(q.p, e, at) < sharedRaw && B.borderNear(q.p, e, at) < sharedRaw) { dropped++; continue; } }   // where neighbours meet
      if (!onBoth(A, B, q.a, q.b, raw[i].p, T, q.p, tol)) { failed++; continue; }
      if (len(q.p - raw[i].p) > 3 * C.h) { failed++; continue; }               // it ran off to another branch
      { Ev x, y; if (!A.eval(q.a, x) || !B.eval(q.b, y)) { failed++; continue; }
        const V3 na = cross(x.du, x.dv), nb = cross(y.du, y.dv); const double la = len(na), lb = len(nb);
        if (!(la > 0) || !(lb > 0) || len(cross(na, nb)) < 1e-5 * la * lb) { tangent++; continue; }          // the faces touch or lie on each other here: no crossing
        // one face ending on the other where it touches it (a sheet leaving the face it envelops): that is the border lying on
        // the face, dealt with as such; what the meshes cross beside it is no curve
        if (len(cross(na, nb)) < 0.05 * la * lb) {
          bool touch = false;
          for (int who = 0; who < 2 && !touch; who++) {
            const Patch& X = who ? B : A; const Patch& Y = who ? A : B;
            int be; double bat; if (X.borderNear(q.p, be, bat) > (g_arrangeTouch > 0 ? g_arrangeTouch * C.on : 3 * C.h) || be < 0) continue;
            const BEdge& xb = X.be[be]; const size_t kk = std::min(xb.p.size() - 1, (size_t)(bat + 0.5));
            P2 on = who ? q.a : q.b; double dd = 0;
            if (project(Y, on, xb.p[kk], dd) && dd < C.on && Y.inside(on)) touch = true;
          }
          if (touch) { tangent++; continue; }
        } }
      if (ch.A == ch.B && len(A.scaled(q.a) - A.scaled(q.b)) < 0.5 * C.h) { failed++; continue; }   // one place, not a crossing
      int e; double at;
      (void)e; (void)at;
      if (borderTrue(A, q.p, 50 * shared) < shared && borderTrue(B, q.p, 50 * shared) < shared) { dropped++; continue; }
      ok[i] = q; good[i] = 1;
    }
    // runs of good points that are inside both regions
    // points left out or not solved are passed over: only a point outside a region ends a run
    { vector<CPt> ok2; vector<char> good2;
      size_t first = n; for (size_t i = 0; i < n; i++) if (good[i]) { first = i; break; }
      if (first == n) continue;
      size_t lastGood = first;
      for (size_t i = first; i < n; i++) {
        if (!good[i]) continue;
        if (len(ok[i].p - ok[lastGood].p) > 8 * C.h) { ok2.push_back(CPt{}); good2.push_back(0); }      // too far to bridge: a break
        ok2.push_back(ok[i]); good2.push_back(1); lastGood = i;
      }
      if (closed && len(ok[first].p - ok[lastGood].p) > 8 * C.h) closed = false;
      ok = ok2; good = good2; n = ok.size();
    }
    vector<char> in(n, 0);
    for (size_t i = 0; i < n; i++) in[i] = good[i] && A.inside(ok[i].a) && B.inside(ok[i].b);
    // a step that crosses a face's seam (its place in (u, v) jumps by half the box or more) ends a run too: jump[i] = between i and i + 1
    vector<char> jump(n, 0);
    auto far = [](const Patch& P, P2 x, P2 y) { return std::fabs(x.x - y.x) > 0.5 * (P.u1 - P.u0) || std::fabs(x.y - y.y) > 0.5 * (P.v1 - P.v0); };
    bool anyJump = false;
    for (size_t i = 0; i < n; i++) { const size_t j = (i + 1) % n; if ((closed || j) && in[i] && in[j] && (far(A, ok[i].a, ok[j].a) || far(B, ok[i].b, ok[j].b))) { jump[i] = 1; anyJump = true; } }
    size_t start = 0;
    if (closed) { bool all = !anyJump; for (size_t i = 0; i < n; i++) if (!in[i]) { all = false; start = i; } if (all && false) {} if (!all && anyJump) { bool gap = false; for (size_t i = 0; i < n; i++) if (!in[i]) gap = true; if (!gap) for (size_t i = 0; i < n; i++) if (jump[i]) start = (i + 1) % n; } if (all) { Curve cv; cv.A = ch.A; cv.B = ch.B; cv.closed = true; cv.pts = ok; C.curves.push_back(cv); continue; } }
    const size_t count = closed ? n : n;
    for (size_t k = 0; k < count;) {
      const size_t i = (start + k) % n;
      if (!in[i]) { k++; continue; }
      Curve cv; cv.A = ch.A; cv.B = ch.B;
      size_t first = k;
      while (k < count && in[(start + k) % n]) { cv.pts.push_back(ok[(start + k) % n]); k++; if (jump[(start + k - 1) % n]) break; }
      // its two ends: the neighbour beyond (if any) says which region was left; the end is put on that border
      for (int side = 0; side < 2; side++) {
        const bool have = side == 0 ? (closed || first > 0) : (closed || k < count);
        const size_t beyond = side == 0 ? (start + first + n - 1) % n : (start + k) % n;
        CPt& endPt = side == 0 ? cv.pts.front() : cv.pts.back();
        End& en = side == 0 ? cv.e0 : cv.e1;
        // every border edge of either face that passes near the end is tried; the meeting point furthest on along the run
        // (and near) is the end
        const V3 onward = cv.pts.size() > 1 ? (side == 0 ? cv.pts[0].p - cv.pts[1].p : cv.pts.back().p - cv.pts[cv.pts.size() - 2].p) : V3{ 0, 0, 0 };
        const double ol = len(onward);
        CPt hit; bool met = false; double bestScore = 1e300; End bestEnd;
        (void)have; (void)beyond;
        for (int who = 1; who <= 2; who++) {
          const Patch& E = who == 1 ? A : B; const Patch& O = who == 1 ? B : A;
          for (size_t eb = 0; eb < E.be.size(); eb++) {
            double at; if (E.edgeNear(endPt.p, eb, at) > 3 * C.h) continue;
            double t = edgeParam(E.be[eb], at); P2 o = who == 1 ? endPt.b : endPt.a; V3 p; int oe0; double oat0;
            if (!borderHit(E, E.be[eb], O, t, o, p, tol) || len(p - endPt.p) > 4 * C.h) continue;
            // (of a seam's two sides, one place in space, the side the run is on)
            const P2 onE0 = E.clampUV(curveUV(E.be[eb].c, t));
            if (far(E, onE0, who == 1 ? endPt.a : endPt.b)) continue;
            bool onO = false; { double bd = C.on; oe0 = -1; oat0 = 0;
              for (size_t oe = 0; oe < O.be.size(); oe++) { double at2; double dd = O.edgeNear(p, oe, at2); if (dd >= bd && dd < 50 * C.on && g_arrangeTouch > 0) dd = edgeTrue(O, oe, p, at2); if (dd >= bd) continue; const BEdge& ob = O.be[oe]; const size_t kk = std::min(ob.uv.size() - 1, (size_t)(at2 + 0.5)); if (far(O, ob.uv[kk], o)) continue; bd = dd; oe0 = (int)oe; oat0 = at2; onO = true; } }
            // where the border touches the other surface (it does not cross it) the place found is good across the surface and
            // loose along the border, by the square root of the tolerance: a border of the other face passing that near is met
            // there, and the place is where the two borders meet
            if (!onO) { const double loose = 1e-4 * C.size; double bd = loose; int oe1 = -1; double oat1 = 0;
              for (size_t oe = 0; oe < O.be.size(); oe++) { if (O.be[oe].point) continue; double at2; const double dd = O.edgeNear(p, oe, at2); if (dd >= bd) continue; const BEdge& ob = O.be[oe]; const size_t kk = std::min(ob.uv.size() - 1, (size_t)(at2 + 0.5)); if (far(O, ob.uv[kk], o)) continue; bd = dd; oe1 = (int)oe; oat1 = at2; }
              if (oe1 >= 0) { double so = edgeParam(O.be[oe1], oat1), tt = t, gap = 0; V3 pp;
                if (edgesMeet(E, E.be[eb], tt, O, O.be[oe1], so, pp, gap) && gap < C.on && len(pp - p) < loose) { p = pp; t = tt; o = O.clampUV(curveUV(O.be[oe1].c, so)); oe0 = oe1; oat0 = oat1; onO = true; } } }
            if (!onO && !O.inside(o)) continue;
            const double along = ol > 0 ? dot(p - endPt.p, onward) / ol : 0;
            if (along < -1.5 * C.h) continue;                        // behind the end: another crossing of that border
            const double score = len(p - endPt.p);
            if (score >= bestScore) continue;
            bestScore = score; met = true;
            hit.p = p; const P2 onE = E.clampUV(curveUV(E.be[eb].c, t));
            if (who == 1) { hit.a = onE; hit.b = o; } else { hit.b = onE; hit.a = o; }
            bestEnd = End{}; bestEnd.edge[who - 1] = (int)eb; bestEnd.t[who - 1] = t;
            if (onO) {                                                // a place on both borders
              double so = edgeParam(O.be[oe0], oat0), tt = t, gap = 0; V3 pp;
              if (edgesMeet(E, E.be[eb], tt, O, O.be[oe0], so, pp, gap) && gap < C.on && len(pp - p) < C.on) { bestEnd.edge[2 - who] = oe0; bestEnd.t[2 - who] = so; (who == 1 ? hit.b : hit.a) = O.clampUV(curveUV(O.be[oe0].c, so)); }
            }
          }
        }
        // where the two faces touch at the end (a border of each passes there and the surfaces are tangent: the place two
        // grazing curves cross, carried along) no border crosses the other surface: the border of the one touches it, and the
        // solver above does not come to rest. The end is then where the two borders themselves meet.
        if (!met) for (size_t ea = 0; ea < A.be.size(); ea++) {
          if (A.be[ea].point) continue;
          double ata; if (A.edgeNear(endPt.p, ea, ata) > 3 * C.h) continue;
          for (size_t eb = 0; eb < B.be.size(); eb++) {
            if (B.be[eb].point) continue;
            double atb; if (B.edgeNear(endPt.p, eb, atb) > 3 * C.h) continue;
            double t = edgeParam(A.be[ea], ata), s2 = edgeParam(B.be[eb], atb), gap = 0; V3 p;
            if (!edgesMeet(A, A.be[ea], t, B, B.be[eb], s2, p, gap) || gap > C.on || len(p - endPt.p) > 4 * C.h) continue;
            const P2 onA = A.clampUV(curveUV(A.be[ea].c, t)), onB = B.clampUV(curveUV(B.be[eb].c, s2));
            if (far(A, onA, endPt.a) || far(B, onB, endPt.b)) continue;
            if (ol > 0 && dot(p - endPt.p, onward) / ol < -1.5 * C.h) continue;
            const double score = len(p - endPt.p);
            if (score >= bestScore) continue;
            bestScore = score; met = true; hit.p = p; hit.a = onA; hit.b = onB;
            bestEnd = End{}; bestEnd.edge[0] = (int)ea; bestEnd.t[0] = t; bestEnd.edge[1] = (int)eb; bestEnd.t[1] = s2;
          }
        }
        if (!met) { if (g_arrangeDebug > 1) printf("  end: %s x %s side %d: no border met within %.3g\n", A.name.c_str(), B.name.c_str(), side, 4 * C.h); continue; }
        en = bestEnd;
        V3 p = hit.p;
        // the hit replaces the end when it is not beyond it along the run, else it is added
        const V3 inward = cv.pts.size() > 1 ? (side == 0 ? cv.pts[1].p - cv.pts[0].p : cv.pts[cv.pts.size() - 2].p - cv.pts.back().p) : V3{ 0, 0, 0 };
        if ((dot(p - endPt.p, inward) > 0 || len(p - endPt.p) < 1e-9 * C.size) && cv.pts.size() > 2) endPt = hit;
        else if (side == 0) cv.pts.insert(cv.pts.begin(), hit); else cv.pts.push_back(hit);
      }
      double L = 0; for (size_t q = 1; q < cv.pts.size(); q++) L += len(cv.pts[q].p - cv.pts[q - 1].p);
      { int na = 0, nb = 0, e; double at;                                // (dealt with as a border lying on a face)
        (void)e; (void)at;
        for (const CPt& q : cv.pts) { if (borderTrue(A, q.p, 50 * shared) < shared) na++; if (borderTrue(B, q.p, 50 * shared) < shared) nb++; }
        if (na == (int)cv.pts.size() || nb == (int)cv.pts.size()) { along++; continue; } }
      // (a run that leaves a corner of a border and comes back to it within a few mesh steps is the border itself, met beside its end)
      if (g_arrangeTouch > 0 && !cv.closed && len(cv.pts.front().p - cv.pts.back().p) < C.on && L < 4 * C.h) { along++; continue; }
      if (cv.pts.size() >= 2 && L > 1e-7 * C.size) C.curves.push_back(cv);
    }
  }
  if (g_arrangeDebug > 1) for (const Curve& cv : C.curves) { double L = 0; for (size_t q = 1; q < cv.pts.size(); q++) L += len(cv.pts[q].p - cv.pts[q - 1].p); printf("  curve %s x %s: %d points, length %.4g, %s, ends %d/%d\n", C.ps[cv.A].name.c_str(), cv.B < 0 ? "(border)" : C.ps[cv.B].name.c_str(), (int)cv.pts.size(), L, cv.closed ? "closed" : "open", cv.e0.kind(), cv.e1.kind()); }
  ADBG("arrange: %d chains, %d curves, %d points on shared borders left out, %d not solved, %d where faces touch, %d runs along a border", (int)chains.size(), (int)C.curves.size(), dropped, failed, tangent, along);
}

/// The point of face O nearest to p, from a start; false when it cannot be found.
bool project(const Patch& O, P2& q, V3 p, double& dist) {
  for (int it = 0; it < 40; it++) {
    Ev e; if (!O.eval(q, e)) return false;
    const V3 r = e.p - p;
    const double g1 = dot(e.du, r), g2 = dot(e.dv, r), a11 = dot(e.du, e.du), a12 = dot(e.du, e.dv), a22 = dot(e.dv, e.dv), det = a11 * a22 - a12 * a12;
    if (!(det > 1e-300)) break;
    double du = -(a22 * g1 - a12 * g2) / det, dv = -(a11 * g2 - a12 * g1) / det;
    const double lu = 0.2 * (O.u1 - O.u0), lv = 0.2 * (O.v1 - O.v0);
    double sc = 1; if (std::fabs(du) > lu) sc = lu / std::fabs(du); if (std::fabs(dv) * sc > lv) sc = lv / std::fabs(dv);
    const P2 was = q; q = O.clampUV({ q.x + du * sc, q.y + dv * sc });
    if (std::fabs(q.x - was.x) * O.su + std::fabs(q.y - was.y) * O.sv < 1e-14 * (1 + len(p))) break;
  }
  dist = len(O.point(q) - p);
  return true;
}

V3 onEdge(const Patch& E, const BEdge& e, double t) { return E.point(E.clampUV(curveUV(e.c, t))); }

/// Where two border edges meet in space (the nearest approach of the two), from a start.
bool edgesMeet(const Patch& E, const BEdge& e, double& t, const Patch& O, const BEdge& o, double& s, V3& out, double& gap) {
  const double tl = std::min(e.t0, e.t1), th = std::max(e.t0, e.t1), sl = std::min(o.t0, o.t1), sh = std::max(o.t0, o.t1);
  const double ht = 1e-6 * (th - tl), hs = 1e-6 * (sh - sl);
  for (int it = 0; it < 40; it++) {
    const V3 a = onEdge(E, e, t), b = onEdge(O, o, s), r = a - b;
    const double ta = std::max(tl, t - ht), tb = std::min(th, t + ht), sa = std::max(sl, s - hs), sb = std::min(sh, s + hs);
    const V3 dt = (onEdge(E, e, tb) - onEdge(E, e, ta)) * (1 / (tb - ta)), ds = (onEdge(O, o, sb) - onEdge(O, o, sa)) * (-1 / (sb - sa));
    const double a11 = dot(dt, dt), a12 = dot(dt, ds), a22 = dot(ds, ds), g1 = dot(dt, r), g2 = dot(ds, r), det = a11 * a22 - a12 * a12;
    if (!(det > 1e-12 * a11 * a22)) break;                              // they run along each other here
    double x = -(a22 * g1 - a12 * g2) / det, y = -(a11 * g2 - a12 * g1) / det;
    double sc = 1; if (std::fabs(x) > 0.2 * (th - tl)) sc = 0.2 * (th - tl) / std::fabs(x); if (std::fabs(y) * sc > 0.2 * (sh - sl)) sc = 0.2 * (sh - sl) / std::fabs(y);
    const double t1 = std::min(th, std::max(tl, t + x * sc)), s1 = std::min(sh, std::max(sl, s + y * sc));
    const bool still = std::fabs(t1 - t) < 1e-15 * (th - tl) && std::fabs(s1 - s) < 1e-15 * (sh - sl);
    t = t1; s = s1;
    if (still) break;
  }
  const V3 a = onEdge(E, e, t), b = onEdge(O, o, s);
  out = (a + b) * 0.5; gap = len(a - b);
  return true;
}

/// Faces that lie on each other: where a border edge of one face runs over another face (on its surface and inside its region)
/// the edge is a cut of that face.
void imprintBorders(Ctx& C) {
  const double onTol = C.on, shared = 2e-4 * C.size;
  // every grid point by its cell in space
  std::unordered_map<uint64_t, vector<std::pair<int, int>>> grid;
  V3 lo{ 1e300, 1e300, 1e300 };
  for (const Patch& p : C.ps) lo = { std::min(lo.x, p.lo.x), std::min(lo.y, p.lo.y), std::min(lo.z, p.lo.z) };
  const double cell = C.h;
  auto key = [](int x, int y, int z) { return ((uint64_t)(x & 0x1FFFFF) << 42) | ((uint64_t)(y & 0x1FFFFF) << 21) | (uint64_t)(z & 0x1FFFFF); };
  for (size_t pi = 0; pi < C.ps.size(); pi++) { const Patch& p = C.ps[pi]; for (size_t k = 0; k < p.g.size(); k++) grid[key((int)((p.g[k].x - lo.x) / cell), (int)((p.g[k].y - lo.y) / cell), (int)((p.g[k].z - lo.z) / cell))].push_back({ (int)pi, (int)k }); }
  int made = 0, doubled = 0; const double sameRun = std::max(10 * C.on, 1e-4 * C.size);
  for (size_t ei = 0; ei < C.ps.size(); ei++) {
    const Patch& E = C.ps[ei];
    arrangeTick();
    for (size_t be = 0; be < E.be.size(); be++) {
      const BEdge& e = E.be[be]; const size_t n = e.p.size();
      // per other face: the samples of this edge that lie on it
      struct On { vector<char> on, near; vector<P2> uv; };
      std::map<int, On> per;
      for (size_t k = 0; k < n; k++) {
        const V3 p = e.p[k];
        std::map<int, std::pair<double, int>> best;                       // face → nearest grid point
        const int cx = (int)((p.x - lo.x) / cell), cy = (int)((p.y - lo.y) / cell), cz = (int)((p.z - lo.z) / cell);
        for (int x = cx - 1; x <= cx + 1; x++) for (int y = cy - 1; y <= cy + 1; y++) for (int z = cz - 1; z <= cz + 1; z++) {
          auto it = grid.find(key(x, y, z)); if (it == grid.end()) continue;
          for (const auto& v : it->second) { if (v.first == (int)ei) continue; const double d = len(C.ps[v.first].g[v.second] - p); auto b = best.find(v.first); if (b == best.end() || d < b->second.first) best[v.first] = { d, v.second }; }
        }
        for (const auto& b : best) {
          const Patch& O = C.ps[b.first];
          On& o = per[b.first]; if (o.on.empty()) { o.on.assign(n, 0); o.near.assign(n, 0); o.uv.assign(n, P2{ 0, 0 }); }
          P2 q = O.gridUV(b.second.second / (O.nv + 1), b.second.second % (O.nv + 1)); double d = 0;
          if (k && o.on[k - 1]) { P2 q2 = o.uv[k - 1]; double d2 = 0; if (project(O, q2, p, d2) && d2 < onTol) { q = q2; d = d2; } else if (!project(O, q, p, d)) continue; }
          else if (!project(O, q, p, d)) continue;
          if (d > onTol || !O.inside(q)) continue;
          int oe; double at;
          (void)oe; (void)at;
          o.on[k] = 1; o.uv[k] = q; o.near[k] = borderTrue(O, p, 50 * shared) < shared;
        }
      }
      for (auto& po : per) {
        const Patch& O = C.ps[po.first]; On& o = po.second;
        if (g_arrangeDebug > 2) { int c = 0; for (size_t k = 0; k < n; k++) c += o.on[k]; if (c >= 3) { std::string pat; for (size_t k = 0; k < n; k++) pat += o.on[k] ? (o.near[k] ? 'b' : 'X') : '.'; printf("  edge %d of %s over %s: %s\n", (int)be, E.name.c_str(), O.name.c_str(), pat.c_str()); } }
        for (size_t k = 0; k < n;) {
          if (!o.on[k]) { k++; continue; }
          size_t k0 = k, k1 = k; int clear = 0;
          while (k1 < n && o.on[k1]) { if (!o.near[k1]) clear++; k1++; }
          k = k1; k1--;
          if (clear < 3) continue;
          // leave the parts at either end that only run along O's border
          while (k0 < k1 && o.near[k0] && o.near[k0 + 1]) k0++;
          while (k1 > k0 && o.near[k1] && o.near[k1 - 1]) k1--;
          Curve cv; cv.A = po.first; cv.B = -1; cv.E = (int)ei; cv.edge = (int)be;
          for (size_t q = k0; q <= k1; q++) { CPt c; c.p = e.p[q]; c.a = o.uv[q]; c.b = { e.t[q], 0 }; cv.pts.push_back(c); }
          // an end that is not a corner of the edge is where the edge crosses O's border: solved for, and put on that border
          for (int side = 0; side < 2; side++) {
            const size_t ke = side ? k1 : k0;
            const bool corner = side ? ke == n - 1 : ke == 0;
            CPt& endPt = side ? cv.pts.back() : cv.pts.front();
            End& en = side ? cv.e1 : cv.e0;
            int oe = -1; double at = 0;
            const V3 from_ = corner ? endPt.p : e.p[side ? ke + 1 : ke - 1];
            const double d = O.borderNear(corner ? endPt.p : (endPt.p + from_) * 0.5, oe, at);
            if (oe < 0 || d > (corner ? C.on : 4 * C.h)) continue;
            double t = corner ? endPt.b.x : 0.5 * (endPt.b.x + e.t[side ? ke + 1 : ke - 1]), sO = edgeParam(O.be[oe], at); V3 p; double gap = 0;
            if (corner) {                                               // the corner itself, if it is on O's border
              double bestS = sO, bestD = 1e300;
              const BEdge& ob = O.be[oe]; const size_t kk = std::min(ob.t.size() - 2, (size_t)at);
              double a = ob.t[kk > 0 ? kk - 1 : 0], b = ob.t[std::min(ob.t.size() - 1, kk + 2)];
              for (int it = 0; it < 60; it++) { const double m1 = a + (b - a) / 3, m2 = b - (b - a) / 3; const double d1 = len(onEdge(O, ob, m1) - endPt.p), d2 = len(onEdge(O, ob, m2) - endPt.p); if (d1 < d2) { b = m2; if (d1 < bestD) { bestD = d1; bestS = m1; } } else { a = m1; if (d2 < bestD) { bestD = d2; bestS = m2; } } }
              if (bestD > C.on) continue;
              en.edge[0] = oe; en.t[0] = bestS; endPt.a = O.clampUV(curveUV(ob.c, bestS));
              continue;
            }
            if (!edgesMeet(E, e, t, O, O.be[oe], sO, p, gap) || gap > C.on || len(p - endPt.p) > 4 * C.h) continue;
            CPt hit; hit.p = p; hit.a = O.clampUV(curveUV(O.be[oe].c, sO)); hit.b = { t, 0 };
            en.edge[0] = oe; en.t[0] = sO;
            const bool beyond = side ? (t - endPt.b.x) * (e.t1 - e.t0) > 0 : (t - endPt.b.x) * (e.t1 - e.t0) < 0;
            if (!beyond || len(p - endPt.p) < 1e-9 * C.size) endPt = hit;
            else if (side) cv.pts.push_back(hit); else cv.pts.insert(cv.pts.begin(), hit);
          }
          // the same run from another face (two neighbours share the edge that lies here) is one cut, not two
          bool twice = false;
          for (const Curve& o2 : C.curves) {
            if (o2.B >= 0 || o2.A != cv.A || o2.pts.size() < 2) continue;
            int near = 0;
            for (const CPt& q : cv.pts) {
              double best = 1e300;
              for (size_t k = 0; k + 1 < o2.pts.size() && best > sameRun; k++) { const V3 a = o2.pts[k].p, d = o2.pts[k + 1].p - a; const double dd = dot(d, d); const double sx = dd > 0 ? std::min(1.0, std::max(0.0, dot(q.p - a, d) / dd)) : 0; best = std::min(best, len(a + d * sx - q.p)); }
              if (best <= sameRun) near++;
            }
            if (near == (int)cv.pts.size()) { twice = true; break; }
          }
          if (twice) { doubled++; continue; }
          if (cv.pts.size() >= 2) { C.curves.push_back(cv); made++; }
        }
      }
    }
  }
  ADBG("arrange: %d border runs over other faces (%d more the same as one of them)", made, doubled);
}

// ------------------------------------------------------------------------------------------------ where curves cross on a face

struct Side { int curve, side; };   // side 0: the curve's a (patch A), 1: its b (patch B)

const P2& uvOf(const CPt& q, int side) { return side ? q.b : q.a; }

/// Three surfaces at one point: X(x) = Y(y) = Z(z).
bool tripleAt(const Patch& X, const Patch& Y, const Patch& Z, P2& x, P2& y, P2& z, V3& out, double tol) {
  for (int it = 0; it < 30; it++) {
    Ev a, b, c;
    if (!X.eval(x, a) || !Y.eval(y, b) || !Z.eval(z, c)) return false;
    const V3 r1 = a.p - b.p, r2 = a.p - c.p;
    if (len(r1) < tol && len(r2) < tol) { out = a.p; return true; }
    double J[36] = {
      a.du.x, a.dv.x, -b.du.x, -b.dv.x, 0, 0,  a.du.y, a.dv.y, -b.du.y, -b.dv.y, 0, 0,  a.du.z, a.dv.z, -b.du.z, -b.dv.z, 0, 0,
      a.du.x, a.dv.x, 0, 0, -c.du.x, -c.dv.x,  a.du.y, a.dv.y, 0, 0, -c.du.y, -c.dv.y,  a.du.z, a.dv.z, 0, 0, -c.du.z, -c.dv.z };
    double rhs[6] = { -r1.x, -r1.y, -r1.z, -r2.x, -r2.y, -r2.z };
    if (!solve(6, J, rhs)) return false;
    double s = 1;
    const double lim[6] = { 0.1 * (X.u1 - X.u0), 0.1 * (X.v1 - X.v0), 0.1 * (Y.u1 - Y.u0), 0.1 * (Y.v1 - Y.v0), 0.1 * (Z.u1 - Z.u0), 0.1 * (Z.v1 - Z.v0) };
    for (int k = 0; k < 6; k++) if (std::fabs(rhs[k]) * s > lim[k]) s = lim[k] / std::fabs(rhs[k]);
    x = X.clampUV({ x.x + rhs[0] * s, x.y + rhs[1] * s }); y = Y.clampUV({ y.x + rhs[2] * s, y.y + rhs[3] * s }); z = Z.clampUV({ z.x + rhs[4] * s, z.y + rhs[5] * s });
  }
  return false;
}

/// A point put into a curve at its place (between the two points nearest to it in space), as a node. Returns false when the
/// curve does not pass there.
bool nodeInto(Curve& cv, const CPt& q, double near, double same) {
  double best = 1e300; size_t at = 0; double share = 0;
  for (size_t k = 0; k + 1 < cv.pts.size(); k++) {
    const V3 a = cv.pts[k].p, d = cv.pts[k + 1].p - a; const double dd = dot(d, d);
    const double s = dd > 0 ? std::min(1.0, std::max(0.0, dot(q.p - a, d) / dd)) : 0, r = len(a + d * s - q.p);
    // the same place in (u, v) too: a curve of a face against itself passes one point of space twice
    if (r < best) { best = r; at = k; share = s; }
  }
  if (best > near) return false;
  const double tiny = same;
  if (len(cv.pts[at].p - q.p) < tiny) { cv.pts[at].node = true; return true; }
  if (len(cv.pts[at + 1].p - q.p) < tiny) { cv.pts[at + 1].node = true; return true; }
  CPt n = q; n.node = true;
  (void)share;
  cv.pts.insert(cv.pts.begin() + at + 1, n);
  return true;
}

void crossOnFaces(Ctx& C) {
  const double tol = 1e-11 * C.size, same = std::max(5e-5 * C.size, 3 * C.on);
  int found = 0, lost = 0;
  for (Curve& cv : C.curves) if (!cv.closed && !cv.pts.empty()) { cv.pts.front().node = true; cv.pts.back().node = true; }     // where a curve ends others may end too
  for (int round = 0; round < 2; round++) {
    struct Hit { int c1, s1, c2, s2; size_t i1, i2; double f1, f2; int patch; };
    vector<Hit> hits;
    for (size_t pi = 0; pi < C.ps.size(); pi++) {
      const Patch& P = C.ps[pi];
      vector<Side> sides;
      for (size_t c = 0; c < C.curves.size(); c++) { if (C.curves[c].A == (int)pi) sides.push_back({ (int)c, 0 }); if (C.curves[c].B == (int)pi) sides.push_back({ (int)c, 1 }); }
      arrangeTick();
      for (size_t x = 0; x < sides.size(); x++) for (size_t y = x; y < sides.size(); y++) {
        const Curve& c1 = C.curves[sides[x].curve]; const Curve& c2 = C.curves[sides[y].curve];
        for (size_t i = 0; i + 1 < c1.pts.size(); i++) {
          const P2 a = P.scaled(uvOf(c1.pts[i], sides[x].side)), b = P.scaled(uvOf(c1.pts[i + 1], sides[x].side));
          for (size_t j = (x == y ? i + 2 : 0); j + 1 < c2.pts.size(); j++) {
            const P2 c = P.scaled(uvOf(c2.pts[j], sides[y].side)), d = P.scaled(uvOf(c2.pts[j + 1], sides[y].side));
            if (std::max(a.x, b.x) < std::min(c.x, d.x) || std::max(c.x, d.x) < std::min(a.x, b.x) || std::max(a.y, b.y) < std::min(c.y, d.y) || std::max(c.y, d.y) < std::min(a.y, b.y)) continue;
            const double den = cross2(b - a, d - c);
            if (den == 0) continue;
            const double s = cross2(c - a, d - c) / den, t = cross2(c - a, b - a) / den;
            if (s < 0 || s > 1 || t < 0 || t > 1) continue;
            // two pieces that meet at a node already there do not cross again
            if ((c1.pts[i].node && s < 1e-6) || (c1.pts[i + 1].node && s > 1 - 1e-6) || (c2.pts[j].node && t < 1e-6) || (c2.pts[j + 1].node && t > 1 - 1e-6)) continue;
            { const V3 x1 = mix(c1.pts[i].p, c1.pts[i + 1].p, s);
              const bool n1 = (c1.pts[i].node && len(c1.pts[i].p - x1) < same) || (c1.pts[i + 1].node && len(c1.pts[i + 1].p - x1) < same);
              const bool n2 = (c2.pts[j].node && len(c2.pts[j].p - x1) < same) || (c2.pts[j + 1].node && len(c2.pts[j + 1].p - x1) < same);
              if (n1 && n2) continue; }
            hits.push_back({ sides[x].curve, sides[x].side, sides[y].curve, sides[y].side, i, j, s, t, (int)pi });
          }
        }
      }
    }
    if (hits.empty()) break;
    if (hits.size() > 20000) refuse("krn.err.arrange", "too_many_meetings");
    struct Ins { int curve; CPt q; };
    vector<Ins> ins;
    for (const Hit& hsh : hits) {
      const Curve& c1 = C.curves[hsh.c1]; const Curve& c2 = C.curves[hsh.c2];
      const Patch& X = C.ps[hsh.patch];
      const V3 guess = mix(c1.pts[hsh.i1].p, c1.pts[hsh.i1 + 1].p, hsh.f1);
      P2 x = mix(uvOf(c1.pts[hsh.i1], hsh.s1), uvOf(c1.pts[hsh.i1 + 1], hsh.s1), hsh.f1);
      V3 p;
      if (c1.B < 0 || c2.B < 0) {
        // a border edge lying on this face against another cut of it
        const bool both = c1.B < 0 && c2.B < 0;
        const Curve& cb = c1.B < 0 ? c1 : c2; const Curve& co = c1.B < 0 ? c2 : c1;
        const size_t ib = c1.B < 0 ? hsh.i1 : hsh.i2, io = c1.B < 0 ? hsh.i2 : hsh.i1; const double fb = c1.B < 0 ? hsh.f1 : hsh.f2, fo = c1.B < 0 ? hsh.f2 : hsh.f1;
        const int so = c1.B < 0 ? hsh.s2 : hsh.s1;
        double t = cb.pts[ib].b.x + (cb.pts[ib + 1].b.x - cb.pts[ib].b.x) * fb, d = 0;
        CPt qb, qo; bool ok = false;
        if (both) {
          double t2 = co.pts[io].b.x + (co.pts[io + 1].b.x - co.pts[io].b.x) * fo, gap = 0;
          ok = edgesMeet(C.ps[cb.E], C.ps[cb.E].be[cb.edge], t, C.ps[co.E], C.ps[co.E].be[co.edge], t2, p, gap) && gap < C.on;
          qo.b = { t2, 0 };
        } else {
          const int pz = so ? co.A : co.B; P2 z = mix(uvOf(co.pts[io], !so), uvOf(co.pts[io + 1], !so), fo);
          ok = borderHit(C.ps[cb.E], C.ps[cb.E].be[cb.edge], C.ps[pz], t, z, p, tol);
          (so ? qo.a : qo.b) = z;
        }
        if (!ok || len(p - guess) > 3 * C.h || !project(X, x, p, d) || d > C.on) { lost++; continue; }
        qb.p = qo.p = p; qb.a = x; qb.b = { t, 0 };
        if (both) qo.a = x; else (so ? qo.b : qo.a) = x;
        ins.push_back({ c1.B < 0 ? hsh.c1 : hsh.c2, qb }); ins.push_back({ c1.B < 0 ? hsh.c2 : hsh.c1, qo });
        found++;
        continue;
      }
      const int py = hsh.s1 ? c1.A : c1.B, pz = hsh.s2 ? c2.A : c2.B;
      const Patch& Y = C.ps[py]; const Patch& Z = C.ps[pz];
      P2 y = mix(uvOf(c1.pts[hsh.i1], !hsh.s1), uvOf(c1.pts[hsh.i1 + 1], !hsh.s1), hsh.f1);
      P2 z = mix(uvOf(c2.pts[hsh.i2], !hsh.s2), uvOf(c2.pts[hsh.i2 + 1], !hsh.s2), hsh.f2);
      if (!tripleAt(X, Y, Z, x, y, z, p, tol) || len(p - guess) > 3 * C.h) { lost++; continue; }
      CPt q1; q1.p = p; (hsh.s1 ? q1.b : q1.a) = x; (hsh.s1 ? q1.a : q1.b) = y;
      CPt q2; q2.p = p; (hsh.s2 ? q2.b : q2.a) = x; (hsh.s2 ? q2.a : q2.b) = z;
      ins.push_back({ hsh.c1, q1 }); ins.push_back({ hsh.c2, q2 });
      // the third curve, of Y against Z: every curve between those two faces that passes here
      for (size_t c = 0; c < C.curves.size(); c++) {
        Curve& c3 = C.curves[c];
        if (c3.B < 0 || !((c3.A == py && c3.B == pz) || (c3.A == pz && c3.B == py)) || (int)c == hsh.c1 || (int)c == hsh.c2) continue;
        CPt q3; q3.p = p;
        if (c3.A == py && c3.B == pz) { q3.a = y; q3.b = z; } else { q3.a = z; q3.b = y; }
        ins.push_back({ (int)c, q3 });
      }
      found++;
    }
    for (const Ins& i : ins) nodeInto(C.curves[i.curve], i.q, 0.5 * C.h, same);
  }
  // (g_arrangeTouch) where a cut ends ON another cut of the same face without crossing it (an envelope leaving a face of the
  // solid where the motion starts touches that face's border): the other cut gets a node there, or the piece between them
  // would be one face pinched at a point
  int touched = 0;
  if (g_arrangeTouch > 0) for (size_t pi = 0; pi < C.ps.size(); pi++) {
    const Patch& P = C.ps[pi];
    vector<Side> sides;
    for (size_t c = 0; c < C.curves.size(); c++) { if (C.curves[c].A == (int)pi) sides.push_back({ (int)c, 0 }); if (C.curves[c].B == (int)pi) sides.push_back({ (int)c, 1 }); }
    for (const Side& s1 : sides) {
      if (C.curves[s1.curve].closed || C.curves[s1.curve].pts.size() < 2) continue;
      for (int end = 0; end < 2; end++) {
        const CPt e = end ? C.curves[s1.curve].pts.back() : C.curves[s1.curve].pts.front();
        for (const Side& s2 : sides) {
          if (s2.curve == s1.curve) continue;
          Curve& c2 = C.curves[s2.curve];
          double best = 1e300; size_t at = 0;
          for (size_t k = 0; k + 1 < c2.pts.size(); k++) {
            const V3 a = c2.pts[k].p, d = c2.pts[k + 1].p - a; const double dd = dot(d, d);
            const double f = dd > 0 ? std::min(1.0, std::max(0.0, dot(e.p - a, d) / dd)) : 0, r = len(a + d * f - e.p);
            if (r < best) { best = r; at = k; }
          }
          if (best > 0.5 * C.h) continue;
          bool there = false; for (size_t k = at > 0 ? at - 1 : 0; k < c2.pts.size() && k <= at + 2; k++) if (c2.pts[k].node && len(c2.pts[k].p - e.p) < same) there = true;
          if (there) continue;
          CPt q; q.p = e.p; const P2 mine = uvOf(e, s1.side);
          if (c2.B < 0) {
            // a border edge lying on this face: its parameter nearest to the point
            const Patch& E = C.ps[c2.E]; const BEdge& be = E.be[c2.edge];
            double lo = c2.pts[at].b.x, hi = c2.pts[at + 1].b.x, d = 1e300;
            for (int it = 0; it < 60; it++) { const double m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3; const double d1 = len(onEdge(E, be, m1) - e.p), d2 = len(onEdge(E, be, m2) - e.p); if (d1 < d2) hi = m2; else lo = m1; d = std::min(d1, d2); }
            if (d > C.on) continue;
            q.a = mine; q.b = { 0.5 * (lo + hi), 0 };
          } else {
            const Patch& O = C.ps[s2.side ? c2.A : c2.B];
            P2 o = uvOf(c2.pts[at], !s2.side); double d = 0;
            if (!project(O, o, e.p, d) || d > C.on) continue;
            if (s2.side) { q.b = mine; q.a = o; } else { q.a = mine; q.b = o; }
          }
          if (nodeInto(c2, q, 0.5 * C.h, same)) touched++;
        }
      }
    }
  }
  ADBG("arrange: %d places where three surfaces meet, %d not solved, %d ends on another cut", found, lost, touched);
}

// ------------------------------------------------------------------------------------------------ the planar map of one face

struct Node { P2 uv; P2 s; int edge = -1; double t = 0; V3 p{ 0, 0, 0 }; };                   // s: scaled; edge ≥ 0: on that border edge at t
struct GEdge { int n0, n1; vector<P2> pl; int kind; int ref; int side; double ta, tb; bool dead = false; };   // kind 0 border (ref = edge), 1 cut (ref = arc)
struct Arc { int curve; size_t i0, i1; vector<CPt> pts; };                    // pts: evenly spaced, solved

struct Cell { vector<vector<int>> loops; P2 sample; bool have = false; double depth = 0, area = 0; };   // loops of half-edge ids (2·edge + dir)

struct FaceMap {
  vector<Node> nodes; vector<GEdge> edges; vector<Cell> cells; bool cut = false;
  /// The node at a place: one per place in SPACE (so that every face sees the same nodes), not per place in (u, v); but the two
  /// sides of a seam, one place in space, are two nodes of the face's map.
  int node(const Patch& P, P2 uv, V3 p, int edge, double t, double eps) {
    const P2 s = P.scaled(uv);
    for (size_t i = 0; i < nodes.size(); i++) if (len(nodes[i].p - p) < eps && std::fabs(nodes[i].s.x - s.x) < 0.25 * P.su * (P.u1 - P.u0) && std::fabs(nodes[i].s.y - s.y) < 0.25 * P.sv * (P.v1 - P.v0)) {
      // on a pole every place is one point of space: two places on it are one node only when they are one place in (u, v)
      if (((edge >= 0 && P.be[edge].point) || (nodes[i].edge >= 0 && P.be[nodes[i].edge].point)) && len(nodes[i].s - s) > 1e-6 * (P.su * (P.u1 - P.u0) + P.sv * (P.v1 - P.v0))) continue;
      if (edge >= 0 && nodes[i].edge < 0) { nodes[i].edge = edge; nodes[i].t = t; nodes[i].uv = uv; nodes[i].s = s; } return (int)i; }
    nodes.push_back({ uv, s, edge, t, p }); return (int)nodes.size() - 1;
  }
};

bool inLoop(const vector<P2>& poly, P2 q) {
  bool in = false;
  for (size_t k = 0; k < poly.size(); k++) {
    const P2 a = poly[k], b = poly[(k + 1) % poly.size()];
    if ((a.y > q.y) != (b.y > q.y) && q.x < a.x + (b.x - a.x) * (q.y - a.y) / (b.y - a.y)) in = !in;
  }
  return in;
}
double distToPoly(const vector<P2>& poly, P2 q) {
  double best = 1e300;
  for (size_t k = 0; k < poly.size(); k++) {
    const P2 a = poly[k], d = poly[(k + 1) % poly.size()] - a; const double dd = d.x * d.x + d.y * d.y;
    const double s = dd > 0 ? std::min(1.0, std::max(0.0, ((q.x - a.x) * d.x + (q.y - a.y) * d.y) / dd)) : 0;
    best = std::min(best, len(a + d * s - q));
  }
  return best;
}

bool project(const Patch& O, P2& q, V3 p, double& dist);

/// The cells of one face. arcsOf: the arcs with a side on this face, as (arc, side).
bool mapFace(Ctx& C, int pi, const vector<Arc>& arcs, const vector<std::pair<int, int>>& arcsOf, FaceMap& F) {
  const Patch& P = C.ps[pi];
  const double eps = std::max(5e-5 * C.size, 3 * C.on);
  // nodes: the corners of the border, then the ends of the arcs
  vector<int> corner(P.be.size());
  for (size_t e = 0; e < P.be.size(); e++) corner[e] = F.node(P, P.be[e].uv.front(), P.be[e].p.front(), (int)e, P.be[e].t0, eps);
  struct OnEdge { double t; int node; };
  vector<vector<OnEdge>> on(P.be.size());
  vector<GEdge> cuts;
  for (const auto& as : arcsOf) {
    const Arc& a = arcs[as.first]; const Curve& cv = C.curves[a.curve]; const int side = as.second;
    GEdge g; g.kind = 1; g.ref = as.first; g.side = side; g.ta = g.tb = 0;
    for (const CPt& q : a.pts) g.pl.push_back(P.scaled(uvOf(q, side)));
    int n[2];
    for (int w = 0; w < 2; w++) {
      const CPt& q = w ? a.pts.back() : a.pts.front();
      const bool atEnd = w ? a.i1 == cv.pts.size() - 1 : a.i0 == 0;
      const End& en = w ? cv.e1 : cv.e0;
      if (atEnd && !cv.closed && en.edge[side] >= 0) {
        const int ee = en.edge[side];
        n[w] = F.node(P, uvOf(q, side), q.p, ee, en.t[side], eps);
        if (F.nodes[n[w]].edge == ee) { bool have = false; for (const OnEdge& o : on[ee]) if (o.node == n[w]) have = true; if (!have) on[ee].push_back({ F.nodes[n[w]].t, n[w] }); }
      } else n[w] = F.node(P, uvOf(q, side), q.p, -1, 0, eps);
    }
    g.n0 = n[0]; g.n1 = n[1];
    if (g_arrangeDebug > 2) printf("  map %s: cut of %s x %s, arc %d..%d of %d, (%.5g %.5g %.5g) node %d (edge %d) to (%.5g %.5g %.5g) node %d (edge %d); curve ends on edges %d/%d and %d/%d\n", P.name.c_str(), C.ps[cv.A].name.c_str(), cv.B < 0 ? "(border)" : C.ps[cv.B].name.c_str(), (int)a.i0, (int)a.i1, (int)cv.pts.size(),
      a.pts.front().p.x, a.pts.front().p.y, a.pts.front().p.z, n[0], F.nodes[n[0]].edge, a.pts.back().p.x, a.pts.back().p.y, a.pts.back().p.z, n[1], F.nodes[n[1]].edge, cv.e0.edge[0], cv.e0.edge[1], cv.e1.edge[0], cv.e1.edge[1]);
    g.pl.front() = F.nodes[g.n0].s; g.pl.back() = F.nodes[g.n1].s;
    cuts.push_back(g);
  }
  // cuts that end in the open (no other cut and no border there) separate nothing: taken away until none is left
  for (bool again = true; again;) {
    again = false;
    vector<int> deg(F.nodes.size(), 0);
    for (const GEdge& g : cuts) if (!g.dead) { deg[g.n0]++; deg[g.n1]++; }
    for (GEdge& g : cuts) if (!g.dead && g.n0 != g.n1 && ((deg[g.n0] == 1 && F.nodes[g.n0].edge < 0) || (deg[g.n1] == 1 && F.nodes[g.n1].edge < 0))) {
      g.dead = true; again = true;
      if (g_arrangeDebug) { const Arc& a = arcs[g.ref]; const Curve& cv = C.curves[a.curve]; const bool at0 = deg[g.n0] == 1 && F.nodes[g.n0].edge < 0; const V3 x = at0 ? a.pts.front().p : a.pts.back().p;
        printf("  cut left out on %s (of %s x %s, %d points): it ends in the open at (%.5g %.5g %.5g)\n", P.name.c_str(), C.ps[cv.A].name.c_str(), cv.B < 0 ? "(border)" : C.ps[cv.B].name.c_str(), (int)a.pts.size(), x.x, x.y, x.z);
        if (g_arrangeDebug > 1) for (const Patch& O : C.ps) {            // which faces pass there
          double best = 1e300; size_t bk = 0; for (size_t k = 0; k < O.g.size(); k++) { const double d = len(O.g[k] - x); if (d < best) { best = d; bk = k; } }
          if (best > 2 * C.h) continue;
          P2 q = O.gridUV((int)(bk / (O.nv + 1)), (int)(bk % (O.nv + 1))); double d = 0; if (!project(O, q, x, d) || d > 1e-3 * C.size) continue;
          int oe; double oat; const double bd = O.borderNear(x, oe, oat);
          printf("      %s passes at %.3g, inside %d, its border at %.3g\n", O.name.c_str(), d, (int)O.inside(q), bd);
        } }
    }
  }
  int live = 0; for (const GEdge& g : cuts) if (!g.dead) live++;
  if (!live) { F.cut = false; return true; }
  F.cut = true;
  // the border in pieces between its nodes
  for (size_t e = 0; e < P.be.size(); e++) {
    const BEdge& be = P.be[e];
    vector<OnEdge> stops;
    for (const OnEdge& o : on[e]) { bool used = false; for (const GEdge& g : cuts) if (!g.dead && (g.n0 == o.node || g.n1 == o.node)) used = true; if (used && o.node != corner[e]) stops.push_back(o); }
    const double dir = be.t1 > be.t0 ? 1 : -1;
    std::sort(stops.begin(), stops.end(), [&](const OnEdge& a, const OnEdge& b) { return dir * a.t < dir * b.t; });
    // the next corner round the loop
    size_t nx = e + 1; if (nx == P.be.size() || P.be[nx].loop != be.loop) { nx = e; while (nx > 0 && P.be[nx - 1].loop == be.loop) nx--; }
    int from_ = corner[e]; double ta = be.t0;
    auto piece = [&](int to, double tb) {
      if (to == from_ && std::fabs(tb - ta) < 1e-12 * std::fabs(be.t1 - be.t0)) return;
      GEdge g; g.kind = 0; g.ref = (int)e; g.side = 0; g.n0 = from_; g.n1 = to; g.ta = ta; g.tb = tb;
      g.pl.push_back(F.nodes[from_].s);
      for (size_t k = 0; k < be.t.size(); k++) if (dir * be.t[k] > dir * ta + 1e-12 * std::fabs(be.t1 - be.t0) && dir * be.t[k] < dir * tb - 1e-12 * std::fabs(be.t1 - be.t0)) g.pl.push_back(P.scaled(be.uv[k]));
      g.pl.push_back(F.nodes[to].s);
      F.edges.push_back(g); from_ = to; ta = tb;
    };
    for (const OnEdge& o : stops) if (o.node != from_ && o.node != corner[nx]) piece(o.node, o.t);
    piece(corner[nx], be.t1);
  }
  for (const GEdge& g : cuts) if (!g.dead) F.edges.push_back(g);
  // a side shorter than what counts as one place joins its two ends into one node and goes
  {
    vector<int> rep(F.nodes.size()); for (size_t i = 0; i < rep.size(); i++) rep[i] = (int)i;
    auto top = [&](int x) { while (rep[x] != x) x = rep[x] = rep[rep[x]]; return x; };
    vector<GEdge> keep;
    for (const GEdge& g : F.edges) {
      double L = 0; for (size_t k = 1; k < g.pl.size(); k++) L += len(g.pl[k] - g.pl[k - 1]);
      if (L < 3 * C.on) { const int a = top(g.n0), b = top(g.n1); if (a != b) { if (F.nodes[b].edge >= 0 && F.nodes[a].edge < 0) rep[a] = b; else rep[b] = a; } continue; }
      keep.push_back(g);
    }
    F.edges.clear();
    for (GEdge& g : keep) {
      g.n0 = top(g.n0); g.n1 = top(g.n1); g.pl.front() = F.nodes[g.n0].s; g.pl.back() = F.nodes[g.n1].s;
      double L = 0; for (size_t k = 1; k < g.pl.size(); k++) L += len(g.pl[k] - g.pl[k - 1]);
      if (g.n0 == g.n1 && L < 4 * eps) continue;                       // from a node back to itself within the node's own size: nothing
      F.edges.push_back(g);
    }
    if (g_arrangeDebug > 1) for (const GEdge& g : F.edges) { double L = 0; for (size_t k = 1; k < g.pl.size(); k++) L += len(g.pl[k] - g.pl[k - 1]); if (L < 0.02 * C.h) {
      const V3 x = F.nodes[g.n0].p; printf("  short side on %s: %s %d, length %.3g, nodes %d-%d (on border edges %d, %d) at (%.6g %.6g %.6g)", P.name.c_str(), g.kind ? "cut" : "border", g.ref, L, g.n0, g.n1, F.nodes[g.n0].edge, F.nodes[g.n1].edge, x.x, x.y, x.z);
      if (g.kind) { const Curve& cv = C.curves[arcs[g.ref].curve]; printf(" of %s x %s", C.ps[cv.A].name.c_str(), cv.B < 0 ? "(border)" : C.ps[cv.B].name.c_str()); } printf("\n"); } }
  }
  // half-edges round each node by angle; a cut with one and the same loop on both its sides separates nothing (a spur, or a
  // bridge from an island to the rest): taken away, and the loops traced again
  struct Loop { vector<int> hes; vector<P2> poly; double area; bool outside; };
  vector<Loop> loops;
  for (int pass = 0;; pass++) {
  loops.clear();
  const size_t ne = F.edges.size();
  auto headOf = [&](int he) { return he & 1 ? F.edges[he / 2].n0 : F.edges[he / 2].n1; };
  auto tailOf = [&](int he) { return he & 1 ? F.edges[he / 2].n1 : F.edges[he / 2].n0; };
  auto dirOf = [&](int he) {
    const GEdge& g = F.edges[he / 2]; const size_t n = g.pl.size();
    const P2 o = he & 1 ? g.pl[n - 1] : g.pl[0];
    const double far = 0.02 * C.h;
    for (size_t k = 1; k < n; k++) { const P2 q = he & 1 ? g.pl[n - 1 - k] : g.pl[k]; if (len(q - o) > far || k == n - 1) return std::atan2(q.y - o.y, q.x - o.x); }
    return 0.0;
  };
  vector<vector<std::pair<double, int>>> round(F.nodes.size());
  for (size_t he = 0; he < 2 * ne; he++) round[tailOf((int)he)].push_back({ dirOf((int)he), (int)he });
  for (auto& r : round) std::sort(r.begin(), r.end());
  vector<int> next(2 * ne, -1);
  for (size_t he = 0; he < 2 * ne; he++) {
    const int twin = (int)he ^ 1; const auto& r = round[headOf((int)he)];
    size_t k = 0; while (k < r.size() && r[k].second != twin) k++;
    if (k == r.size()) { C.why = "map: half-edge lost"; return false; }
    next[he] = r[(k + r.size() - 1) % r.size()].second;          // the next one clockwise from the way back: the face stays on the left
  }
  vector<int> loopOf(2 * ne, -1);
  for (size_t he = 0; he < 2 * ne; he++) {
    if (loopOf[he] >= 0) continue;
    Loop L; L.area = 0; L.outside = false; int cur = (int)he; size_t guard = 0;
    while (loopOf[cur] < 0) {
      loopOf[cur] = (int)loops.size(); L.hes.push_back(cur);
      const GEdge& g = F.edges[cur / 2];
      if (g.kind == 0 && (cur & 1)) L.outside = true;                // a border walked backwards: the far side of it
      if (cur & 1) for (size_t k = g.pl.size(); k-- > 1;) L.poly.push_back(g.pl[k]); else for (size_t k = 0; k + 1 < g.pl.size(); k++) L.poly.push_back(g.pl[k]);
      cur = next[cur];
      if (++guard > 4 * ne + 8) { C.why = "map: loop does not close"; return false; }
    }
    if (cur != (int)he) { C.why = "map: loop does not close"; return false; }
    for (size_t k = 0; k < L.poly.size(); k++) L.area += 0.5 * cross2(L.poly[k], L.poly[(k + 1) % L.poly.size()]);
    loops.push_back(L);
  }
  vector<GEdge> keep; int gone = 0;
  for (size_t e = 0; e < ne; e++) { if (F.edges[e].kind == 1 && loopOf[2 * e] == loopOf[2 * e + 1]) gone++; else keep.push_back(F.edges[e]); }
  if (!gone || pass > 50) break;
  if (g_arrangeDebug > 1) printf("  on %s: %d cuts with one piece on both sides taken away\n", P.name.c_str(), gone);
  F.edges = keep;
  }
  { bool any = false; for (const GEdge& g : F.edges) if (g.kind == 1) any = true; if (!any) { F.cut = false; F.edges.clear(); return true; } }
  vector<int> cellOf(loops.size(), -1);
  vector<vector<P2>> outerPoly;
  // a loop whose area is less than its length times what counts as one place has nothing inside
  vector<double> thinOf(loops.size(), 0);
  for (size_t l = 0; l < loops.size(); l++) { double per = 0; for (size_t k = 0; k < loops[l].poly.size(); k++) per += len(loops[l].poly[(k + 1) % loops[l].poly.size()] - loops[l].poly[k]); thinOf[l] = std::max(1e-6 * C.h * C.h, per * 3 * C.on); }
  for (size_t l = 0; l < loops.size(); l++) if (!loops[l].outside && loops[l].area > thinOf[l]) { cellOf[l] = (int)F.cells.size(); Cell c; c.area = loops[l].area; c.loops.push_back(loops[l].hes); F.cells.push_back(c); outerPoly.push_back(loops[l].poly); }
  for (size_t l = 0; l < loops.size(); l++) {
    if (loops[l].outside || loops[l].area > thinOf[l]) continue;
    if (loops[l].area > -thinOf[l]) continue;                                  // two cuts along each other: nothing between them
    // a hole: it belongs to the smallest cell whose outer loop holds it
    int best = -1; double bestA = 1e300;
    for (size_t o = 0; o < loops.size(); o++) {
      if (cellOf[o] < 0) continue;
      bool same = false; for (int a : loops[o].hes) for (int b : loops[l].hes) if (a / 2 == b / 2) same = true;
      if (same) continue;
      if (inLoop(loops[o].poly, loops[l].poly[0]) && loops[o].area < bestA) { bestA = loops[o].area; best = cellOf[o]; }
    }
    if (best < 0) {
      if (g_arrangeDebug) { printf("  on %s: a loop of %d sides, area %.4g (h2 %.4g), in no piece:", P.name.c_str(), (int)loops[l].hes.size(), loops[l].area, C.h * C.h);
        for (int he : loops[l].hes) { const GEdge& g = F.edges[he / 2]; printf(" %s%d%s", g.kind ? "cut" : "border", g.ref, he & 1 ? "-" : "+"); } printf("\n"); }
      if (g_arrangeDebug > 1) {
        for (size_t o = 0; o < loops.size(); o++) { printf("    loop %d: area %.5g%s%s:", (int)o, loops[o].area, loops[o].outside ? " (far side of the border)" : "", cellOf[o] >= 0 ? " cell" : ""); for (int he : loops[o].hes) { const GEdge& g = F.edges[he / 2]; printf(" %s%d%s", g.kind ? "c" : "b", g.ref, he & 1 ? "-" : "+"); } printf("\n"); }
        for (const GEdge& g : F.edges) { const P2 a = g.pl.front(), b = g.pl.back(), m = g.pl[g.pl.size() / 2]; printf("    %s%d: node %d (%.4g %.4g) to node %d (%.4g %.4g) by (%.4g %.4g), %d points\n", g.kind ? "c" : "b", g.ref, g.n0, a.x, a.y, g.n1, b.x, b.y, m.x, m.y, (int)g.pl.size()); }
      }
      C.why = "map: a hole in no cell"; return false; }
    F.cells[best].loops.push_back(loops[l].hes);
  }
  // a point well inside each cell
  for (size_t c = 0; c < F.cells.size(); c++) {
    Cell& cell = F.cells[c];
    vector<vector<P2>> polys;
    for (const auto& lp : cell.loops) { vector<P2> poly; for (int he : lp) { const GEdge& g = F.edges[he / 2]; if (he & 1) for (size_t k = g.pl.size(); k-- > 1;) poly.push_back(g.pl[k]); else for (size_t k = 0; k + 1 < g.pl.size(); k++) poly.push_back(g.pl[k]); } polys.push_back(poly); }
    P2 lo{ 1e300, 1e300 }, hi{ -1e300, -1e300 };
    for (const P2& q : polys[0]) { lo = { std::min(lo.x, q.x), std::min(lo.y, q.y) }; hi = { std::max(hi.x, q.x), std::max(hi.y, q.y) }; }
    for (int n : { 9, 23, 61 }) {
      for (int i = 0; i < n; i++) for (int j = 0; j < n; j++) {
        const P2 q{ lo.x + (hi.x - lo.x) * (i + 0.5137) / n, lo.y + (hi.y - lo.y) * (j + 0.4871) / n };
        bool in = inLoop(polys[0], q); for (size_t k = 1; k < polys.size() && in; k++) if (inLoop(polys[k], q)) in = false;
        if (!in) continue;
        double d = 1e300; for (const auto& poly : polys) d = std::min(d, distToPoly(poly, q));
        if (d > cell.depth) { cell.depth = d; cell.sample = { P.u0 + q.x / P.su, P.v0 + q.y / P.sv }; cell.have = true; }
      }
      if (cell.have && cell.depth > 0.5 * C.h) break;
    }
    if (!cell.have) {                              // a sliver: just off the middle of one of its sides
      for (const auto& poly : polys) for (size_t k = 0; k < poly.size() && !cell.have; k++) {
        const P2 a = poly[k], b = poly[(k + 1) % poly.size()], d = b - a; const double l = len(d);
        if (!(l > 0)) continue;
        for (double off : { 1e-2, 1e-3, 1e-4 }) {
          const P2 q{ (a.x + b.x) / 2 - d.y / l * off * C.h, (a.y + b.y) / 2 + d.x / l * off * C.h };
          bool in = inLoop(polys[0], q); for (size_t j = 1; j < polys.size() && in; j++) if (inLoop(polys[j], q)) in = false;
          if (in) { cell.sample = { P.u0 + q.x / P.su, P.v0 + q.y / P.sv }; cell.depth = off * C.h; cell.have = true; break; }
        }
      }
    }
  }
  return true;
}

// ------------------------------------------------------------------------------------------------ a cell as a trimmed face

SmBSplineCurve* uvSpline(const vector<P2>& q) {
  vector<V3> p; for (const P2& x : q) p.push_back({ x.x, x.y, 0 });
  const vector<V3> d = cubicThrough(p);
  const int n = (int)p.size() - 1;
  SmTArray<SmPoint3d> cps; for (const V3& c : d) cps.Add(sm(c));
  SmTArray<double> knots; SmTArray<ULONG> mult;
  for (int i = 0; i <= n; i++) { knots.Add(i); mult.Add(i == 0 || i == n ? 4 : 1); }
  SmBSplineCurve* c = nullptr;
  SmStatus st = SmBSplineCurve::CreateCanonical(ctx(), 2, 3, cps, SM_CF_UNSPECIFIED, mult, knots, SM_KT_UNSPECIFIED, nullptr, nullptr, c);
  if (st != SM_SUCCESS || !c) throw Fail{ "krn.err.arrange", (long)st, "uv_spline" };
  return c;
}

SmBrep* cellFace(const Ctx& C, int pi, const FaceMap& F, const Cell& cell, const vector<Arc>& arcs) {
  const Patch& P = C.ps[pi];
  SmTArray<ULONG> counts; SmTArray<SmBSplineCurve*> uvs; SmTArray<SmOrientType> orient; SmTArray<SmPoint3d> none;
  try {
    for (const auto& lp : cell.loops) {
      ULONG n = 0;
      for (int he : lp) {
        const GEdge& g = F.edges[he / 2];
        if (g.kind == 0) {
          const BEdge& be = P.be[g.ref];
          if (be.point) continue;                                       // a pole has no edge of its own (as the kernel's own faces have none)
          SmCurve* k = nullptr; check(be.c->Copy(ctx(), k), "trim_copy");
          SmExtent1d part(std::min(g.ta, g.tb), std::max(g.ta, g.tb));
          const SmExtent1d all = ((SmBSplineCurve*)k)->GetNaturalInterval();
          // (a piece of no length, a cut that ends at a corner of the border: the loop closes without it)
          if (part.GetMax() - part.GetMin() < 1e-12 * (all.GetMax() - all.GetMin())) { delete k; continue; }
          if (part.GetMin() > all.GetMin() + 1e-14 * (all.GetMax() - all.GetMin()) || part.GetMax() < all.GetMax() - 1e-14 * (all.GetMax() - all.GetMin()))
            if (((SmBSplineCurve*)k)->Trim(part) != SM_SUCCESS) { ADBG("trim_part: face %s edge %d, part %.17g .. %.17g of %.17g .. %.17g (walked %.17g to %.17g)", P.name.c_str(), g.ref, part.GetMin(), part.GetMax(), all.GetMin(), all.GetMax(), be.t0, be.t1); delete k; refuse("krn.err.arrange", "trim_part"); }
          uvs.Add((SmBSplineCurve*)k); orient.Add(g.tb > g.ta ? SM_OT_SAME : SM_OT_OPPOSITE);
        } else {
          const Arc& a = arcs[g.ref];
          vector<P2> q; for (const CPt& x : a.pts) q.push_back(uvOf(x, g.side));
          q.front() = F.nodes[g.n0].uv; q.back() = F.nodes[g.n1].uv;
          if (he & 1) std::reverse(q.begin(), q.end());
          uvs.Add(uvSpline(q)); orient.Add(SM_OT_SAME);
        }
        n++;
      }
      counts.Add(n);
    }
    SmSurface* srf = nullptr; check(P.s->Copy(ctx(), srf), "surface_copy");
    SmBrep* out = nullptr;
    // the part of the surface the piece covers: on a surface that closes on itself a face that reaches the seam is not always
    // made from curves in (u, v) (which side of the seam an edge lies on is then not told); over a part of the surface it is
    double a0 = P.u0, a1 = P.u1, b0 = P.v0, b1 = P.v1;
    if (C.tightU || C.tightV) {
      P2 lo{ 1e300, 1e300 }, hi{ -1e300, -1e300 };
      for (const auto& lp : cell.loops) for (int he : lp) for (const P2& q : F.edges[he / 2].pl) { lo = { std::min(lo.x, q.x), std::min(lo.y, q.y) }; hi = { std::max(hi.x, q.x), std::max(hi.y, q.y) }; }
      const double pu = 0.05 * (P.u1 - P.u0), pv = 0.05 * (P.v1 - P.v0);
      if (C.tightU) { a0 = std::max(P.u0, P.u0 + lo.x / P.su - pu); a1 = std::min(P.u1, P.u0 + hi.x / P.su + pu); }
      if (C.tightV) { b0 = std::max(P.v0, P.v0 + lo.y / P.sv - pv); b1 = std::min(P.v1, P.v0 + hi.y / P.sv + pv); }
    }
    SmStatus st = SmTrimmingTools::TrimSurfaceWithParameterSpaceCurves(ctx(), 1e-7 * C.size, counts, uvs, orient, none, srf, SmExtent2d(a0, b0, a1, b1), SM_OT_SAME, TRUE, TRUE, out);
    uvs.RemoveAll();                                                  // consumed
    if (st != SM_SUCCESS || !out) {
      if (g_arrangeDebug) { printf("  trim of a piece of %s fails (%ld): %d loops\n", P.name.c_str(), (long)st, (int)cell.loops.size());
        for (const auto& lp : cell.loops) { printf("    loop:"); for (int he : lp) { const GEdge& g = F.edges[he / 2]; const Node& a = F.nodes[he & 1 ? g.n1 : g.n0]; const Node& b = F.nodes[he & 1 ? g.n0 : g.n1]; printf(" %s%d(%.6g %.6g > %.6g %.6g)", g.kind ? "cut" : (P.be[g.ref].point ? "pole" : "border"), g.ref, a.uv.x, a.uv.y, b.uv.x, b.uv.y); } printf("\n"); } }
      throw Fail{ "krn.err.arrange", (long)st, "trim_face" };
    }
    return out;
  } catch (...) { for (ULONG i = 0; i < uvs.GetSize(); i++) delete uvs[i]; throw; }
}

/// The points of a curve between two of its nodes, spaced evenly and solved again.
void evenArc(const Ctx& C, const Curve& cv, Arc& a) {
  const Patch& A = C.ps[cv.A];
  if (cv.B < 0) {                                  // along the border edge, evenly in its parameter
    const Patch& E = C.ps[cv.E]; const BEdge& e = E.be[cv.edge];
    double L = 0; for (size_t k = a.i0 + 1; k <= a.i1; k++) L += len(cv.pts[k].p - cv.pts[k - 1].p);
    const int m = std::min(600, std::max(8, (int)std::ceil(L / (0.5 * C.h))));
    const CPt& x = cv.pts[a.i0]; const CPt& y = cv.pts[a.i1];
    a.pts.clear(); a.pts.push_back(x);
    P2 q = x.a;
    for (int i = 1; i < m; i++) {
      CPt c; c.b = { x.b.x + (y.b.x - x.b.x) * i / m, 0 }; c.p = onEdge(E, e, c.b.x);
      double d = 0; if (!project(A, q, c.p, d)) refuse("krn.err.arrange", "border_on_face");
      c.a = q; a.pts.push_back(c);
    }
    a.pts.push_back(y);
    return;
  }
  const Patch& B = C.ps[cv.B];
  vector<double> s{ 0 };
  for (size_t k = a.i0 + 1; k <= a.i1; k++) s.push_back(s.back() + len(cv.pts[k].p - cv.pts[k - 1].p));
  const double L = s.back();
  const int m = std::min(600, std::max(8, (int)std::ceil(L / (0.5 * C.h))));
  a.pts.clear(); a.pts.push_back(cv.pts[a.i0]);
  size_t k = 0;
  for (int i = 1; i < m; i++) {
    const double at = L * i / m;
    while (k + 2 < s.size() && s[k + 1] < at) k++;
    const double t = s[k + 1] > s[k] ? (at - s[k]) / (s[k + 1] - s[k]) : 0;
    const CPt& x = cv.pts[a.i0 + k]; const CPt& y = cv.pts[a.i0 + k + 1];
    CPt q; q.a = mix(x.a, y.a, t); q.b = mix(x.b, y.b, t); q.p = mix(x.p, y.p, t);
    V3 T = y.p - x.p; const double l = len(T);
    if (l > 0) { V3 p; P2 qa = q.a, qb = q.b; if (onBoth(A, B, qa, qb, q.p, T * (1 / l), p, 1e-11 * C.size) && len(p - q.p) < C.h) { q.a = qa; q.b = qb; q.p = p; } }
    a.pts.push_back(q);
  }
  a.pts.push_back(cv.pts[a.i1]);
}

}   // namespace

/// The faces of a shell that passes through itself, cut where they cross, and of the pieces those with the set `in` on one
/// side and not on the other (asked `step` off the piece on either side). Each of `faces_` is the one face of its own Brep. Fills
/// `out` with one Brep per kept piece (the caller's to sew and to delete) and returns true; false with `why` when the arrangement
/// cannot be made.
bool arrangeOuter(const vector<SmFace*>& faces_, const vector<std::string>& names, double size, const std::function<bool(V3)>& in, double step, SmTArray<SmBrep*>& out, vector<std::string>& outNames, std::string& why, double fine) {
  g_arrangeStart = std::chrono::steady_clock::now();
  Ctx C; C.size = size; C.h = size / fine;
  C.on = 1e-6 * size; for (SmFace* f : faces_) C.on = std::max(C.on, 2 * f->GetBrep()->GetTolerance());
  int vb = 0, tb = 0;
  for (size_t i = 0; i < faces_.size(); i++) {
    Patch p; p.f = faces_[i]; p.s = p.f->GetSurface(); p.name = std::to_string(i) + ":" + names[i];
    const SmExtent2d d = p.f->GetUVDomain();
    p.u0 = d.GetMin().x; p.u1 = d.GetMax().x; p.v0 = d.GetMin().y; p.v1 = d.GetMax().y;
    if (!(p.u1 > p.u0) || !(p.v1 > p.v0)) { why = "a face with no extent"; return false; }
    borderOf(p, C.h);
    if (!p.rect) {                                 // the grid over the part of the surface the face covers, not over all of it
      P2 lo{ 1e300, 1e300 }, hi{ -1e300, -1e300 };
      for (const BEdge& e : p.be) for (const P2& q : e.uv) { lo = { std::min(lo.x, q.x), std::min(lo.y, q.y) }; hi = { std::max(hi.x, q.x), std::max(hi.y, q.y) }; }
      // (the samples only: a border that bulges between two of them needs a little room)
      const double pu = 0.02 * (hi.x - lo.x) + 1e-9 * (p.u1 - p.u0), pv = 0.02 * (hi.y - lo.y) + 1e-9 * (p.v1 - p.v0);
      const double a0 = std::max(p.u0, lo.x - pu), a1 = std::min(p.u1, hi.x + pu), b0 = std::max(p.v0, lo.y - pv), b1 = std::min(p.v1, hi.y + pv);
      if (a1 > a0 && b1 > b0) { p.u0 = a0; p.u1 = a1; p.v0 = b0; p.v1 = b1; }
    }
    arrangeTick();
    // (two faces ruled the same way, the walls of a prism's sweep, would have their grid lines at the same heights and cross
    // exactly edge on edge: each face's lines are drawn at places of its own)
    if (g_arrangeTouch > 0) { const double a = (i + 1) * 0.6180339887498949, b = (i + 1) * 0.7548776662466927; p.wu = 0.2 * (a - std::floor(a)); p.wv = 0.2 * (b - std::floor(b)); }
    meshOf(p, C.h);
    orientLoops(p);
    if (g_arrangeDebug > 2) {
      P2 lo{ 1e300, 1e300 }, hi{ -1e300, -1e300 };
      for (const BEdge& e : p.be) for (double t : e.t) { const P2 q = curveUV(e.c, t); lo = { std::min(lo.x, q.x), std::min(lo.y, q.y) }; hi = { std::max(hi.x, q.x), std::max(hi.y, q.y) }; }
      const SmExtent2d nd = p.s->GetNaturalUVDomain();
      printf("  face %s: box u %.6g..%.6g v %.6g..%.6g (surface u %.6g..%.6g v %.6g..%.6g), border u %.6g..%.6g v %.6g..%.6g, %d loops, %d edges, %s, grid %d x %d\n", p.name.c_str(), p.u0, p.u1, p.v0, p.v1, nd.GetMin().x, nd.GetMax().x, nd.GetMin().y, nd.GetMax().y, lo.x, hi.x, lo.y, hi.y, p.loops, (int)p.be.size(), p.rect ? "whole box" : "trimmed", p.nu, p.nv);
    }
    p.vbase = vb; p.tbase = tb; vb += (p.nu + 1) * (p.nv + 1); tb += 2 * p.nu * p.nv;
    C.ps.push_back(p);
  }
  Mesh M; M.ps = &C.ps;
  Crossings X; crossMeshes(C.ps, M, C.h, X);
  const vector<Chain> chains = chainsOf(X);
  ADBG("arrange: %d faces, %d triangles, %d crossing segments (%d odd, %d flat pairs)", (int)C.ps.size(), tb, (int)X.segs.size(), X.odd, X.flat);
  solveChains(C, X, chains);
  if (C.curves.size() > 3000) { why = "too many crossing curves"; return false; }
  arrangeTick();
  imprintBorders(C);
  if (C.curves.size() > 3000) { why = "too many curves"; return false; }
  arrangeTick();
  crossOnFaces(C);
  arrangeTick();
  // arcs between nodes; a closed curve with no node is one arc from its first point round to it
  vector<Arc> arcs; vector<vector<std::pair<int, int>>> arcsOf(C.ps.size());
  for (size_t c = 0; c < C.curves.size(); c++) {
    Curve& cv = C.curves[c];
    if (cv.closed) {
      // start at a node if there is one
      size_t at = 0; while (at < cv.pts.size() && !cv.pts[at].node) at++;
      if (at == cv.pts.size()) at = 0;
      std::rotate(cv.pts.begin(), cv.pts.begin() + at, cv.pts.end());
      cv.pts.push_back(cv.pts.front()); cv.pts.front().node = true; cv.pts.back().node = true;
    }
    cv.pts.front().node = true; cv.pts.back().node = true;
    size_t last = 0;
    for (size_t k = 1; k < cv.pts.size(); k++) {
      if (!cv.pts[k].node) continue;
      Arc a; a.curve = (int)c; a.i0 = last; a.i1 = k; evenArc(C, cv, a);
      arcsOf[cv.A].push_back({ (int)arcs.size(), 0 }); if (cv.B >= 0) arcsOf[cv.B].push_back({ (int)arcs.size(), 1 });
      arcs.push_back(a); last = k;
    }
  }
  vector<FaceMap> maps(C.ps.size());
  for (size_t i = 0; i < C.ps.size(); i++) if ((arrangeTick(), !mapFace(C, (int)i, arcs, arcsOf[i], maps[i]))) { why = C.why + " (face " + std::to_string(i) + ")"; return false; }
  int kept = 0, cellsAll = 0, whole = 0;
  auto outside = [&](const Patch& P, P2 uv, int& verdict) {
    Ev e; if (!P.eval(uv, e)) return false;
    V3 n = cross(e.du, e.dv); const double l = len(n);
    if (!(l > 0)) return false;
    n = n * (1 / l);
    arrangeTick();
    const bool a = in(e.p + n * step), b = in(e.p - n * step);
    if (g_arrangeDebug > 1) printf("  piece of %s at (%.5g %.5g %.5g), normal (%.3g %.3g %.3g): swept set %s outside it, %s inside it\n", P.name.c_str(), e.p.x, e.p.y, e.p.z, n.x, n.y, n.z, a ? "IS" : "is not", b ? "IS" : "is not");
    verdict = a != b ? 1 : 0; return true;
  };
  // a piece that lies on one kept already (two faces on each other, both on the boundary) is left out
  int twice = 0, slivers = 0;
  auto have = [&](const Patch& P, P2 uv) {
    const V3 p = P.point(uv);
    for (ULONG k = 0; k < out.GetSize(); k++) { SmTArray<SmFace*> g; faces(out[k], g); for (ULONG x = 0; x < g.GetSize(); x++) if (distToFace(g[x], p) < 1e-3 * step) return true; }
    return false;
  };
  try {
    for (size_t i = 0; i < C.ps.size(); i++) {
      const Patch& P = C.ps[i]; FaceMap& F = maps[i];
      if (!F.cut) {
        // the whole face: a point of it away from its border
        P2 best{ 0, 0 }; double depth = -1;
        for (int a = 0; a < 7; a++) for (int b = 0; b < 7; b++) {
          const P2 q{ P.u0 + (P.u1 - P.u0) * (a + 0.5137) / 7, P.v0 + (P.v1 - P.v0) * (b + 0.4871) / 7 };
          if (!P.inside(q)) continue;
          double d = 1e300; const P2 s = P.scaled(q);
          for (const BEdge& e : P.be) for (const P2& x : e.uv) d = std::min(d, len(P.scaled(x) - s));
          if (d > depth) { depth = d; best = q; }
        }
        int v = 0;
        if (depth < 0 || !outside(P, best, v)) { why = "a face that cannot be judged (face " + std::to_string(i) + ")"; throw 1; }
        cellsAll++; whole++;
        if (v && have(P, best)) { twice++; continue; }
        if (v) { out.Add(copyOf(P.f->GetBrep())); outNames.push_back(names[i]); kept++; }
        continue;
      }
      for (const Cell& cell : F.cells) {
        cellsAll++;
        int v = 0;
        if (!cell.have && cell.area < 1e-4 * C.h * C.h) { slivers++; continue; }       // no room in it: left out (the shell must still close)
        if (!cell.have || !outside(P, cell.sample, v)) { why = std::string(cell.have ? "a piece with no normal" : "a piece with no inside point") + " (face " + std::to_string(i) + ")"; throw 1; }
        if (!v) continue;
        if (have(P, cell.sample)) { twice++; continue; }
        out.Add(cellFace(C, (int)i, F, cell, arcs)); outNames.push_back(names[i]); kept++;
      }
    }
  } catch (int) { for (ULONG k = 0; k < out.GetSize(); k++) delete out[k]; out.RemoveAll(); outNames.clear(); return false; }
  catch (const Fail& f) { for (ULONG k = 0; k < out.GetSize(); k++) delete out[k]; out.RemoveAll(); outNames.clear(); if (f.where == "time") throw; why = "piece: " + f.where + " " + std::to_string(f.status); return false; }
  ADBG("arrange: %d pieces (%d whole faces), %d kept, %d left out as lying on another, %d slivers", cellsAll, whole, kept, twice, slivers);
  if (!kept) { why = "nothing kept"; return false; }
  return true;
}

// ------------------------------------------------------------------------------------------------ one face cut along given curves

namespace {

/// The border place nearest to a (u, v) point, measured in (u, v) by lengths on the surface: edge, parameter, distance.
double borderNearUV(const Patch& P, P2 q, int& edge, double& t) {
  double best = 1e300; edge = -1; t = 0; const P2 s = P.scaled(q);
  for (size_t e = 0; e < P.be.size(); e++) for (size_t k = 0; k + 1 < P.be[e].uv.size(); k++) {
    const P2 a = P.scaled(P.be[e].uv[k]), d = P.scaled(P.be[e].uv[k + 1]) - a; const double dd = d.x * d.x + d.y * d.y;
    const double x = dd > 0 ? std::min(1.0, std::max(0.0, ((s.x - a.x) * d.x + (s.y - a.y) * d.y) / dd)) : 0, r = len(a + d * x - s);
    if (r < best) { best = r; edge = (int)e; t = P.be[e].t[k] + (P.be[e].t[k + 1] - P.be[e].t[k]) * x; }
  }
  return best;
}

/// Where the step from a to b (in (u, v)) crosses the border: edge and parameter of the crossing nearest to a; false when none.
bool borderCrossUV(const Patch& P, P2 a, P2 b, int& edge, double& t) {
  const P2 sa = P.scaled(a), sb = P.scaled(b); double best = 2; edge = -1;
  for (size_t e = 0; e < P.be.size(); e++) for (size_t k = 0; k + 1 < P.be[e].uv.size(); k++) {
    const P2 c = P.scaled(P.be[e].uv[k]), d = P.scaled(P.be[e].uv[k + 1]);
    const double den = cross2(sb - sa, d - c);
    if (den == 0) continue;
    const double x = cross2(c - sa, d - c) / den, y = cross2(c - sa, sb - sa) / den;
    if (x < 0 || x > 1 || y < 0 || y > 1 || x >= best) continue;
    best = x; edge = (int)e; t = P.be[e].t[k] + (P.be[e].t[k + 1] - P.be[e].t[k]) * y;
  }
  return edge >= 0;
}

}   // namespace

/// One face cut along curves given in its own (u, v): each of `runs` is points of one curve in order, exact and close together;
/// the curves meet each other only at their ends (the caller has parted them where they cross). A run is kept where it is in
/// the face's region; where it leaves the region, steps over a seam, or stops within `reach` (a length on the surface) of the
/// border, its end is put on the border: at the zero of `f` along the border edge there when `f` is given (the curves are f = 0),
/// else at the nearest place. Fills `out` with one Brep per piece and `samples` with a (u, v) point well inside each; `out`
/// stays empty when the curves separate nothing. false with `why` when the pieces cannot be made.
bool arrangeCutFace(SmFace* face, const vector<vector<std::pair<double, double>>>& runs, const std::function<double(double, double)>* f, double size, double reach, SmTArray<SmBrep*>& out, vector<std::pair<double, double>>& samples, std::string& why, double fine) {
  g_arrangeStart = std::chrono::steady_clock::now();
  Ctx C; C.size = size; C.h = size / fine;
  C.on = std::max(1e-6 * size, 2 * face->GetBrep()->GetTolerance());
  struct Poles { vector<SmBSplineCurve*> own; ~Poles() { for (SmBSplineCurve* c : own) delete c; } } poles;
  {
    Patch p; p.f = face; p.s = face->GetSurface(); p.name = "0:cut";
    const SmExtent2d d = face->GetUVDomain();
    p.u0 = d.GetMin().x; p.u1 = d.GetMax().x; p.v0 = d.GetMin().y; p.v1 = d.GetMax().y;
    if (!(p.u1 > p.u0) || !(p.v1 > p.v0)) { why = "a face with no extent"; return false; }
    borderOf(p, C.h);
    meshOf(p, C.h);
    // a pole: where one edge of a loop ends and the next starts at one point of space but two places in (u, v). The side of
    // the box between the two is given an edge of its own here, so that a cut can end on it.
    { vector<BEdge> all;
      for (size_t e = 0; e < p.be.size(); e++) {
        all.push_back(p.be[e]);
        size_t nx = e + 1; if (nx == p.be.size() || p.be[nx].loop != p.be[e].loop) { nx = e; while (nx > 0 && p.be[nx - 1].loop == p.be[e].loop) nx--; }
        const P2 a = p.be[e].uv.back(), b = p.be[nx].uv.front();
        if (len(p.be[e].p.back() - p.be[nx].p.front()) > 1e-9 * size || len(p.scaled(a) - p.scaled(b)) < 1e-6 * size) continue;
        SmTArray<SmPoint3d> cps; cps.Add(SmPoint3d(a.x, a.y, 0)); cps.Add(SmPoint3d(b.x, b.y, 0));
        SmTArray<double> knots; SmTArray<ULONG> mult; knots.Add(0); knots.Add(1); mult.Add(2); mult.Add(2);
        SmBSplineCurve* c = nullptr;
        if (SmBSplineCurve::CreateCanonical(ctx(), 2, 1, cps, SM_CF_UNSPECIFIED, mult, knots, SM_KT_UNSPECIFIED, nullptr, nullptr, c) != SM_SUCCESS || !c) { why = "pole edge"; return false; }
        poles.own.push_back(c);
        BEdge pe; pe.c = c; pe.t0 = 0; pe.t1 = 1; pe.loop = p.be[e].loop; pe.point = true;
        for (int i = 0; i <= 64; i++) { const double t = i / 64.0; pe.t.push_back(t); pe.uv.push_back(mix(a, b, t)); pe.p.push_back(p.be[e].p.back()); }
        all.push_back(pe);
      }
      p.be = all; }
    orientLoops(p);
    C.ps.push_back(p);
  }
  const Patch& P = C.ps[0];
  for (int dir = 0; dir < 2; dir++) {              // (closed along u, along v: see cellFace)
    bool round = true;
    for (int k = 1; k < 5 && round; k++) {
      const double x = dir ? P.u0 + (P.u1 - P.u0) * k / 5.3 : P.v0 + (P.v1 - P.v0) * k / 5.3;
      if (len(P.point(dir ? P2{ x, P.v0 } : P2{ P.u0, x }) - P.point(dir ? P2{ x, P.v1 } : P2{ P.u1, x })) > 1e-7 * size) round = false;
    }
    (dir ? C.tightV : C.tightU) = round;
  }
  auto far = [&](P2 x, P2 y) { return std::fabs(x.x - y.x) > 0.5 * (P.u1 - P.u0) || std::fabs(x.y - y.y) > 0.5 * (P.v1 - P.v0); };
  // the end of a run on the border: from the edge and parameter found, to the zero of f along that edge nearest by
  auto onBorder = [&](int e, double t) {
    const BEdge& b = P.be[e]; const double lo = std::min(b.t0, b.t1), hi = std::max(b.t0, b.t1);
    if (f) {
      auto F = [&](double x) { const P2 q = P.clampUV(curveUV(b.c, x)); return (*f)(q.x, q.y); };
      const double step = (hi - lo) / std::max<size_t>(1, b.t.size() - 1);
      double bestA = 0, bestB = 0, bestD = 1e300; bool found = false;
      double x0 = std::max(lo, t - 3 * step), f0 = F(x0);
      for (int k = 1; k <= 24; k++) {
        const double x1 = std::min(hi, t - 3 * step + 6 * step * k / 24.0); if (!(x1 > x0)) continue;
        const double f1 = F(x1);
        if ((f0 > 0) != (f1 > 0)) { const double dd = std::fabs(0.5 * (x0 + x1) - t); if (dd < bestD) { bestD = dd; bestA = x0; bestB = x1; found = true; } }
        x0 = x1; f0 = f1;
      }
      if (found) {
        const bool pa = F(bestA) > 0;
        for (int it = 0; it < 60; it++) { const double mid = 0.5 * (bestA + bestB); if ((F(mid) > 0) == pa) bestA = mid; else bestB = mid; }
        t = 0.5 * (bestA + bestB);
      }
    }
    return std::min(hi, std::max(lo, t));
  };
  int cutsMade = 0;
  for (const auto& run : runs) {
    size_t n = run.size();
    if (n < 2) continue;
    vector<P2> q(n); vector<char> in(n); bool ring = false;
    for (size_t i = 0; i < n; i++) q[i] = { run[i].first, run[i].second };
    // a closed curve that steps over a seam is taken from there round to there (its own start is no end)
    if (n > 3 && q.front().x == q.back().x && q.front().y == q.back().y) {
      size_t j = n; for (size_t i = 0; i + 1 < n; i++) if (far(q[i], q[i + 1])) { j = i; break; }
      if (j < n) { vector<P2> r; for (size_t k = 1; k < n; k++) r.push_back(q[(j + k) % (n - 1)]); q = r; ring = true; }
    }
    n = q.size();
    // (a point on the border itself is not in the region: a curve that runs along the border cuts nothing there)
    for (size_t i = 0; i < q.size(); i++) { int e; double t; in[i] = P.inside(q[i]) && borderNearUV(P, q[i], e, t) > 1e-7 * size ? 1 : 0; }
    for (size_t i = 0; i < n;) {
      if (!in[i]) { i++; continue; }
      size_t a = i, b = i;
      while (b + 1 < n && in[b + 1] && !far(q[b], q[b + 1])) b++;
      i = b + 1;
      Curve cv; cv.A = 0; cv.B = -2;
      for (size_t k = a; k <= b; k++) { CPt c; c.a = q[k]; c.p = P.point(P.clampUV(q[k])); cv.pts.push_back(c); }
      double L = 0; for (size_t k = 1; k < cv.pts.size(); k++) L += len(cv.pts[k].p - cv.pts[k - 1].p);
      const double spacing = cv.pts.size() > 1 ? L / (cv.pts.size() - 1) : 0;
      for (int side = 0; side < 2; side++) {
        const size_t ke = side ? b : a;
        const bool last = side ? ke + 1 >= n : ke == 0;
        const bool more = !last || ring;                                // the run goes on beyond: it left the region or stepped over a seam
        const P2 beyond = !last ? q[side ? ke + 1 : ke - 1] : q[ke];
        int e = -1; double t = 0;
        if (!last && !far(q[ke], beyond) && borderCrossUV(P, q[ke], beyond, e, t)) { }
        else { const double d = borderNearUV(P, q[ke], e, t); if (e < 0 || (!more && d > reach) || (more && d > std::max(reach, 4 * spacing))) { if (more) { why = "a cut leaves the face with no border near"; return false; } continue; } }
        t = onBorder(e, t);
        CPt end; end.a = P.clampUV(curveUV(P.be[e].c, t)); end.p = P.point(end.a);
        End& en = side ? cv.e1 : cv.e0; en.edge[0] = e; en.t[0] = t;
        // points of the run nearer to the end than a part of a step go: the end takes their place
        auto near = [&](const CPt& c) { return len(P.scaled(c.a) - P.scaled(end.a)) < 0.3 * spacing; };
        if (side) { while (cv.pts.size() > 1 && near(cv.pts.back())) cv.pts.pop_back(); cv.pts.push_back(end); }
        else { while (cv.pts.size() > 1 && near(cv.pts.front())) cv.pts.erase(cv.pts.begin()); cv.pts.insert(cv.pts.begin(), end); }
      }
      if (cv.pts.size() < 2) continue;
      cv.closed = cv.e0.kind() == 0 && cv.e1.kind() == 0 && cv.pts.size() > 3 && len(cv.pts.front().p - cv.pts.back().p) < 1e-12 * size && !far(cv.pts.front().a, cv.pts.back().a);
      // the trimming spline needs six points: between two that are far apart one more, in the middle of the two in (u, v)
      while (cv.pts.size() < 6) {
        size_t w = 0; double far_ = -1;
        for (size_t k = 0; k + 1 < cv.pts.size(); k++) { const double d = len(P.scaled(cv.pts[k].a) - P.scaled(cv.pts[k + 1].a)); if (d > far_) { far_ = d; w = k; } }
        CPt c; c.a = mix(cv.pts[w].a, cv.pts[w + 1].a, 0.5); c.p = P.point(c.a);
        cv.pts.insert(cv.pts.begin() + w + 1, c);
      }
      C.curves.push_back(cv); cutsMade++;
    }
  }
  if (!cutsMade) return true;
  // A piece that runs all the way round a surface that closes on itself cannot be made from curves in (u, v) (see cellFace).
  // Such a face is cut once more along a line of constant u (or v) near the middle of its box, so that no piece runs all the
  // way round: the line is parted where the given curves cross it, and they are parted there too.
  for (int dir = 0; dir < 2; dir++) {
    const double lo = dir ? P.v0 : P.u0, hi = dir ? P.v1 : P.u1, olo = dir ? P.u0 : P.v0, ohi = dir ? P.u1 : P.v1;
    bool round = true;
    for (int k = 1; k < 5 && round; k++) { const double x = olo + (ohi - olo) * k / 5.3; if (len(P.point(dir ? P2{ x, lo } : P2{ lo, x }) - P.point(dir ? P2{ x, hi } : P2{ hi, x })) > 1e-7 * size) round = false; }
    if (!round) continue;
    { double a = 1e300, b = -1e300; for (const BEdge& e : P.be) for (const P2& q : e.uv) { a = std::min(a, dir ? q.y : q.x); b = std::max(b, dir ? q.y : q.x); } if (b - a < 0.75 * (hi - lo)) continue; }
    auto co = [&](P2 q) { return dir ? q.y : q.x; };
    auto oc = [&](P2 q) { return dir ? q.x : q.y; };
    // the line: where no point of a curve lies on it (a curve along it would lie on the new cut)
    double at = 0; bool have = false;
    for (double share : { 0.5, 0.47, 0.53, 0.44, 0.56, 0.41, 0.59, 0.38, 0.62 }) {
      const double x = lo + (hi - lo) * share; double near = 1e300;
      for (const Curve& cv : C.curves) for (const CPt& c : cv.pts) near = std::min(near, std::fabs(co(c.a) - x));
      if (near > 2e-5 * (hi - lo)) { at = x; have = true; break; }
    }
    if (!have) { why = "no line to part a closed face along"; return false; }
    // the curves parted where they cross it
    vector<double> stops;
    { vector<Curve> parted;
      for (const Curve& cv : C.curves) {
        Curve cur = cv; cur.pts.clear(); cur.e1 = End{}; cur.closed = false;
        bool first = true;
        for (size_t k = 0; k < cv.pts.size(); k++) {
          cur.pts.push_back(cv.pts[k]);
          if (k + 1 == cv.pts.size()) break;
          const double a = co(cv.pts[k].a) - at, b = co(cv.pts[k + 1].a) - at;
          if ((a > 0) == (b > 0) || far(cv.pts[k].a, cv.pts[k + 1].a)) continue;
          double o = oc(cv.pts[k].a) + (oc(cv.pts[k + 1].a) - oc(cv.pts[k].a)) * (a / (a - b));
          if (f && !cv.line) {                     // on the curve itself: the zero of f along the line between the two points (an earlier helper line is straight: crossed where the two lines cross)
            double x0 = oc(cv.pts[k].a), x1 = oc(cv.pts[k + 1].a);
            auto Fl = [&](double x) { return dir ? (*f)(x, at) : (*f)(at, x); };
            const double w = std::fabs(x1 - x0) + 1e-9 * (ohi - olo); x0 = std::max(olo, std::min(x0, x1) - w); x1 = std::min(ohi, x0 + 3 * w);
            const double f0 = Fl(x0), f1 = Fl(x1);
            if ((f0 > 0) != (f1 > 0)) { for (int it = 0; it < 60; it++) { const double mid = 0.5 * (x0 + x1); if ((Fl(mid) > 0) == (f0 > 0)) x0 = mid; else x1 = mid; } o = 0.5 * (x0 + x1); }
          }
          CPt c; c.a = dir ? P2{ o, at } : P2{ at, o }; c.p = P.point(c.a);
          stops.push_back(o);
          const double sp = len(P.scaled(cv.pts[k].a) - P.scaled(cv.pts[k + 1].a));
          while (cur.pts.size() > 1 && len(P.scaled(cur.pts.back().a) - P.scaled(c.a)) < 0.3 * sp) cur.pts.pop_back();
          cur.pts.push_back(c);
          if (first) { cur.e0 = cv.e0; first = false; } else cur.e0 = End{};
          if (cur.pts.size() >= 2) parted.push_back(cur);
          cur.pts.clear(); cur.pts.push_back(c);
          while (k + 2 < cv.pts.size() && len(P.scaled(cv.pts[k + 1].a) - P.scaled(c.a)) < 0.3 * sp) k++;
        }
        cur.e0 = first ? cv.e0 : End{}; cur.e1 = cv.e1; if (first) cur.closed = cv.closed;
        if (cur.pts.size() >= 2) parted.push_back(cur);
      }
      for (Curve& cv : parted) while (cv.pts.size() < 6) {
        size_t w = 0; double far_ = -1;
        for (size_t k = 0; k + 1 < cv.pts.size(); k++) { const double d = len(P.scaled(cv.pts[k].a) - P.scaled(cv.pts[k + 1].a)); if (d > far_) { far_ = d; w = k; } }
        CPt c; c.a = mix(cv.pts[w].a, cv.pts[w + 1].a, 0.5); c.p = P.point(c.a); cv.pts.insert(cv.pts.begin() + w + 1, c);
      }
      C.curves = parted; }
    // the line itself, from side to side of the box, in the region, parted at those places
    stops.push_back(olo); stops.push_back(ohi); std::sort(stops.begin(), stops.end());
    for (size_t k = 0; k + 1 < stops.size(); k++) {
      const double a = stops[k], b = stops[k + 1];
      if (!(b - a > 1e-9 * (ohi - olo))) continue;
      const P2 qa = dir ? P2{ a, at } : P2{ at, a }, qb = dir ? P2{ b, at } : P2{ at, b };
      const int m = std::max(8, (int)std::ceil(len(P.scaled(qa) - P.scaled(qb)) / (0.5 * C.h)));
      // the part of it in the region (of a face that is the whole box: all of it)
      vector<CPt> pts; vector<char> in;
      for (int i = 0; i <= m; i++) { CPt c; c.a = mix(qa, qb, (double)i / m); c.p = P.point(c.a); pts.push_back(c); in.push_back(P.rect || P.inside(mix(qa, qb, (i + (i == 0 ? 0.01 : i == m ? -0.01 : 0)) / m)) ? 1 : 0); }
      bool all = true; for (char x : in) if (!x) all = false;
      if (!all) { why = "a closed face that is not its whole box"; return false; }
      Curve cv; cv.A = 0; cv.B = -2; cv.pts = pts;
      for (int side = 0; side < 2; side++) {
        const double x = side ? b : a;
        if (x != olo && x != ohi) continue;       // (else it ends on a curve: a node by its place)
        int e = -1; double t = 0; const double d = borderNearUV(P, side ? qb : qa, e, t);
        if (e < 0 || d > 1e-7 * size) { why = "a parting line that does not reach the border"; return false; }
        End& en = side ? cv.e1 : cv.e0; en.edge[0] = e; en.t[0] = t;
      }
      cv.line = true; C.curves.push_back(cv);
    }
  }
  if (g_arrangeDebug > 1) for (const Curve& cv : C.curves) printf("  cut: (%.9g %.9g) to (%.9g %.9g), %d points, ends on border edges %d (t %.6g) and %d (t %.6g)%s\n", cv.pts.front().a.x, cv.pts.front().a.y, cv.pts.back().a.x, cv.pts.back().a.y, (int)cv.pts.size(), cv.e0.edge[0], cv.e0.t[0], cv.e1.edge[0], cv.e1.t[0], cv.closed ? ", closed" : "");
  vector<Arc> arcs; vector<std::pair<int, int>> arcsOf;
  // the points of each cut spaced evenly along it and put back on the curve: the pieces' edges are splines through them with
  // even knots, and a short step beside a long one (a point added where a cut was parted or met the border) made the spline
  // sway off the curve there
  if (f) for (Curve& cv : C.curves) {
    if (cv.line || cv.pts.size() < 4) continue;
    const size_t n = cv.pts.size(); vector<double> at(n, 0);
    for (size_t i = 1; i < n; i++) at[i] = at[i - 1] + len(cv.pts[i].p - cv.pts[i - 1].p);
    if (!(at.back() > 0)) continue;
    vector<CPt> even(n); even.front() = cv.pts.front(); even.back() = cv.pts.back();
    const double hu = 1e-6 * (P.u1 - P.u0), hv = 1e-6 * (P.v1 - P.v0);
    size_t k = 0; bool good = true;
    for (size_t i = 1; i + 1 < n && good; i++) {
      const double want = at.back() * i / (n - 1);
      while (k + 2 < n && at[k + 1] < want) k++;
      const double sh = at[k + 1] > at[k] ? (want - at[k]) / (at[k + 1] - at[k]) : 0;
      if (std::fabs(cv.pts[k + 1].a.x - cv.pts[k].a.x) > 0.5 * (P.u1 - P.u0) || std::fabs(cv.pts[k + 1].a.y - cv.pts[k].a.y) > 0.5 * (P.v1 - P.v0)) { good = false; break; }
      P2 q{ cv.pts[k].a.x + (cv.pts[k + 1].a.x - cv.pts[k].a.x) * sh, cv.pts[k].a.y + (cv.pts[k + 1].a.y - cv.pts[k].a.y) * sh };
      for (int it = 0; it < 4; it++) {                       // back onto the curve, across it
        const double v0 = (*f)(q.x, q.y);
        const double gu = ((*f)(std::min(P.u1, q.x + hu), q.y) - (*f)(std::max(P.u0, q.x - hu), q.y)) / (std::min(P.u1, q.x + hu) - std::max(P.u0, q.x - hu)) / P.su;
        const double gv = ((*f)(q.x, std::min(P.v1, q.y + hv)) - (*f)(q.x, std::max(P.v0, q.y - hv))) / (std::min(P.v1, q.y + hv) - std::max(P.v0, q.y - hv)) / P.sv;
        const double g2 = gu * gu + gv * gv;
        if (!(g2 > 0) || !std::isfinite(v0)) break;
        const P2 to = P.clampUV({ q.x - v0 * gu / g2 / P.su, q.y - v0 * gv / g2 / P.sv });
        // (no further than a step of the curve: at a pinch the gradient is nothing and the step would run off)
        if (len(P.scaled(to) - P.scaled(q)) > 0.5 * at.back() / (n - 1)) break;
        q = to;
      }
      even[i].a = q; even[i].b = q; even[i].p = P.point(q); even[i].node = false;
    }
    if (good) cv.pts = even;
  }
  for (size_t c = 0; c < C.curves.size(); c++) { Arc a; a.curve = (int)c; a.i0 = 0; a.i1 = C.curves[c].pts.size() - 1; a.pts = C.curves[c].pts; arcsOf.push_back({ (int)arcs.size(), 0 }); arcs.push_back(a); }
  FaceMap F;
  if (!mapFace(C, 0, arcs, arcsOf, F)) { why = C.why; return false; }
  if (!F.cut || F.cells.size() < 2) return true;
  try {
    for (const Cell& cell : F.cells) {
      if (!cell.have) { why = "a piece with no inside point"; throw 1; }
      out.Add(cellFace(C, 0, F, cell, arcs)); samples.push_back({ cell.sample.x, cell.sample.y });
    }
  } catch (int) { for (ULONG k = 0; k < out.GetSize(); k++) delete out[k]; out.RemoveAll(); samples.clear(); return false; }
  catch (const Fail& fl) { for (ULONG k = 0; k < out.GetSize(); k++) delete out[k]; out.RemoveAll(); samples.clear(); why = "piece: " + fl.where + " " + std::to_string(fl.status); return false; }
  ADBG("cut face: %d runs, %d cuts, %d pieces", (int)runs.size(), cutsMade, (int)out.GetSize());
  return true;
}

}   // namespace krn

// SPDX-License-Identifier: Apache-2.0
// bind_tol.cpp — CadCraft's binding to NVIDIA SMLib: what lib/kernel-smlib/scale.js needs to live with the kernel's absolute
// tolerance. Ours (Apache-2.0). SMLib works to a zone tolerance of 1e-5 mm, meant for models of 0.5 to 500 mm: features near that
// size are merged or lost, and integrals taken far from a small body cancel. Everything here is the kernel's own copy, uniform
// scale, translation and tight bounding box; no geometry is made outside the kernel.
#include "smlib_bind.h"

#include <SmApiGeneral.h>

#include <algorithm>

namespace krn {

namespace {
void tightBox(SmBrep* b, V3& lo, V3& hi) {
  SmPoint3d a, z; check(SmApiBrepBoundingBox(b, TRUE, a, z), "bounding_box"); lo = from(a); hi = from(z);
}
}

std::string opScaled(int h, double k) {
  return runJson([&] {
    if (!(k > 0) || !std::isfinite(k)) refuse("krn.err.bad_size", "scale");
    SmBrep* c = copyOf(get(h));
    SmApiStatus s = SmApiScale(c, SmVector3d(k, k, k));
    if (s != SM_SUCCESS) { delete c; check(s, "scale"); }
    return solidJson(put(c));
  });
}

/// A copy moved so the middle of its box is the origin, and the shift that was taken off (for measures).
std::string opCentred(int h) {
  return runJson([&] {
    SmBrep* c = copyOf(get(h));
    SmPoint3d a, z;
    if (SmApiBrepBoundingBox(c, FALSE, a, z) != SM_SUCCESS) { delete c; refuse("krn.err.kernel", "bounding_box"); }
    V3 m = (from(a) + from(z)) * 0.5;
    SmApiStatus s = SmApiTranslate(c, sm(m * -1.0));
    if (s != SM_SUCCESS) { delete c; check(s, "translate"); }
    Json j; j.key("solid").i(put(c)).comma().key("shift").v3(m); return j.s;
  });
}

std::string opExtent(int h, bool tight) {
  return runJson([&] {
    V3 lo, hi;
    if (tight) tightBox(get(h), lo, hi);
    else { SmPoint3d a, z; check(SmApiBrepBoundingBox(get(h), FALSE, a, z), "bounding_box"); lo = from(a); hi = from(z); } Json j; j.key("lo").v3(lo).comma().key("hi").v3(hi); return j.s; });
}

/// Do the two bodies' vertices hold coordinates that are apart by more than `lo` and less than `hi` (two features a hair from
/// each other, which the kernel's tolerance may take for one)?
std::string opHairline(int ha, int hb, double lo, double hi) {
  return runJson([&] {
    std::vector<double> c[3];
    for (SmBrep* b : { get(ha), get(hb) }) {
      SmTArray<SmVertex*> vs; b->GetVertices(vs);
      for (ULONG i = 0; i < vs.GetSize(); i++) { SmPoint3d p = vs[i]->GetPoint(); c[0].push_back(p.x); c[1].push_back(p.y); c[2].push_back(p.z); }
    }
    bool hair = false;
    for (auto& axis : c) {
      std::sort(axis.begin(), axis.end());
      for (size_t i = 1; i < axis.size() && !hair; i++) { double d = axis[i] - axis[i - 1]; hair = d > lo && d < hi; }
    }
    Json j; j.key("hair").raw(hair ? "true" : "false"); return j.s;
  });
}

/// The body's tolerance (and its edges') times `factor` (1e-6 to 1), in place: what the kernel then fits curves of intersection
/// to in a Boolean of this body. For a working copy (scale.js, TIGHT), never for a solid the caller holds.
std::string opTighten(int h, double factor) {
  return runJson([&] {
    if (!(factor >= 1e-6 && factor <= 1)) refuse("krn.err.bad_size", "tighten");
    SmBrep* w = get(h);
    w->SetTolerance(w->GetTolerance() * factor);
    SmTArray<SmEdge*> es; w->GetEdges(es); for (ULONG i = 0; i < es.GetSize(); i++) es[i]->SetTolerance(w->GetTolerance());
    Json j; j.key("tol").n(w->GetTolerance()); return j.s;
  });
}

}   // namespace krn

EMSCRIPTEN_BINDINGS(cadcraft_smlib_tol) {
  emscripten::function("tighten", &krn::opTighten);
  emscripten::function("scaled", &krn::opScaled);
  emscripten::function("centred", &krn::opCentred);
  emscripten::function("extent", &krn::opExtent);
  emscripten::function("hairline", &krn::opHairline);
}

// SPDX-License-Identifier: Apache-2.0
// bind_taper.cpp — CadCraft's binding to NVIDIA SMLib: a prism with drafted sides (SMLib's own taper extrusion). Ours (Apache-2.0).

#include "smlib_bind.h"

#include <SmPrimitiveCreation.h>

namespace krn {

/// The profile's closed loop moved along `dir` by `dist`, its sides leaning `angle` degrees: > 0 inward (the end is smaller than
/// the profile), < 0 outward. One loop. Names: `<tag>.start` (the profile's plane), `<tag>.end`, `<tag>.side#<k>`.
std::string opExtrudeTaper(val curves, val dir, double dist, double angle, std::string tag) {
  return runJson([&] {
    V3 d = unit(vec3(dir, "taper"));
    if (!(dist > 0) || !std::isfinite(dist)) refuse("krn.err.bad_size", "taper");
    if (!(std::fabs(angle) > 0 && std::fabs(angle) < 89)) refuse("krn.err.bad_size", "taper");
    Curves cs; curvesFrom(curves, cs);
    SmTArray<SmCurve*> use; use.Copy(cs.a); cs.a.RemoveAll();               // the kernel consumes the curves
    SmPoint3d p0; { SmExtent1d iv = use[0]->GetNaturalInterval(); if (use[0]->EvaluatePoint(iv.GetMin(), p0) != SM_SUCCESS) refuse("krn.err.bad_curve", "taper"); }
    SmBrep* b = new (ctx()) SmBrep();
    SmPrimitiveCreation pc(b->GetInfiniteRegion());
    SmVector3d n = sm(d);
    SmStatus s = pc.CreateTaperExtrude(use, dist, angle, 3, n);
    if (s != SM_SUCCESS) { delete b; throw Fail{ "krn.err.taper_failed", (long)s, "taper_extrude" }; }
    SmBoolean solid = FALSE;
    if (SmApiBrepIsManifoldSolid(b, solid) != SM_SUCCESS || solid != TRUE) { delete b; refuse("krn.err.not_solid", "taper"); }
    try {
      V3 a0 = from(p0);
      SmPoint3d lo, hi; check(SmApiBrepBoundingBox(b, FALSE, lo, hi), "bounding_box");
      const double tol = 1e-7 * (dist + len(from(hi) - from(lo)) + 1);
      SmTArray<SmFace*> fs; faces(b, fs); int k = 0;
      for (ULONG i = 0; i < fs.GetSize(); i++) {
        double h = dot(insidePoint(fs[i]) - a0, d);
        // the sides lie strictly between the two ends
        setName(fs[i], tagOf(tag, std::fabs(h) < tol ? "start" : (std::fabs(h - dist) < tol ? "end" : "side#" + std::to_string(k++))));
      }
      canon(b);
    } catch (...) { delete b; throw; }
    return solidJson(put(b));
  });
}

}   // namespace krn

EMSCRIPTEN_BINDINGS(cadcraft_smlib_taper) {
  emscripten::function("extrudeTaper", &krn::opExtrudeTaper);
}

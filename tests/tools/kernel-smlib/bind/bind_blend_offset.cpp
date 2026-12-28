// SPDX-License-Identifier: Apache-2.0
// bind_blend_offset.cpp — CadCraft's binding to NVIDIA SMLib: the whole solid offset by the kernel's own offset. Ours (Apache-2.0).

#include "smlib_bind.h"

namespace krn {

/// A copy of the solid offset by d (> 0 out, < 0 in). sharp: convex edges are carried out to where the offset faces cross;
/// else they come out round (the surface a ball of radius d sweeps). Refused unless the result is a manifold solid.
std::string opOffsetFull(int h, double d, bool sharp, std::string tag) {
  return runJson([&] {
    if (!(d != 0) || !std::isfinite(d)) refuse("krn.err.bad_size", "offset");
    SmBrep* src = copyOf(get(h)); SmBrep* r = nullptr;
    SmApiStatus s = SmApiOffsetBrepFull(src, d, sharp ? TRUE : FALSE, TRUE, r);
    delete src;
    if (s != SM_SUCCESS || !r) throw Fail{ "krn.err.offset_failed", (long)s, "offset_brep" };
    SmBoolean solid = FALSE;
    if (SmApiBrepIsManifoldSolid(r, solid) != SM_SUCCESS || solid != TRUE) { delete r; refuse("krn.err.not_solid", "offset"); }
    try {
      SmTArray<SmFace*> fs; faces(r, fs);
      for (ULONG i = 0; i < fs.GetSize(); i++) setName(fs[i], tagOf(tag, "face#" + std::to_string(i)));
      canon(r);
    } catch (...) { delete r; throw; }
    return solidJson(put(r));
  });
}

}   // namespace krn

EMSCRIPTEN_BINDINGS(cadcraft_smlib_blend_offset) {
  emscripten::function("offsetFull", &krn::opOffsetFull);
}

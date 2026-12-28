// SPDX-License-Identifier: Apache-2.0
// bind_edit.cpp — direct edits over NVIDIA SMLib: delete faces (and close the gap with the neighbours run on along their own
// surfaces), move faces and offset faces. Ours (Apache-2.0); it calls SMLib (SmFeatureExecutive defeaturing, SmBrep::LocalOperation,
// the face sweep, the sheet shell and the Booleans) and copies none of their algorithms. Every attempt works on a COPY; a result is
// handed out only after it passes the checks here (and the JS side's), else the next way is tried, else the call is refused
// (krn.err.edit_failed).
//
//   deleteFaces(handle, faceIndex[], way)          → { solid, way }   way 1 defeature · 4 rebuild from neighbours · 5 trim sheets · 6, 7 by cells (fill first, cut first)
//   moveFaces(handle, faceIndex[], [vx,vy,vz], way) → { solid, way }  way 1 push-pull · 2 local operation · 3 move a whole feature · 4 by cells
//   offsetFaces(handle, faceIndex[], distance, way) → { solid, way }  way 1 thicken · 2 local operation; distance > 0 = outward
#include "smlib_bind.h"

#include <SmFeatureExecutive.h>
#include <SmMerge.h>
#include <SmApiBrep.h>
#include <SmApiSurfaces.h>

#include <set>
#include <map>
#include <algorithm>

namespace krn {

namespace {

bool manifoldSolid(SmBrep* b) { SmBoolean s = FALSE; return SmApiBrepIsManifoldSolid(b, s) == SM_SUCCESS && s == TRUE; }

void neighbours(SmFace* f, SmTArray<SmFace*>& out) {
  out.ReSet();
  SmTArray<SmEdge*> es; f->GetEdges(es);
  for (ULONG i = 0; i < es.GetSize(); i++) { SmTArray<SmFace*> fs; es[i]->GetFaces(fs); for (ULONG j = 0; j < fs.GetSize(); j++) if (fs[j] != f) out.AddUnique(fs[j]); }
}

/// The faces at `idx` of b, split into edge-connected groups.
std::vector<std::vector<SmFace*>> groupsOf(SmBrep* b, const std::vector<ULONG>& idx) {
  SmTArray<SmFace*> fs; faces(b, fs);
  std::set<SmFace*> want; for (ULONG i : idx) want.insert(fs[i]);
  std::vector<std::vector<SmFace*>> groups; std::set<SmFace*> done;
  for (ULONG i : idx) {
    if (done.count(fs[i])) continue;
    std::vector<SmFace*> g{ fs[i] }; done.insert(fs[i]);
    for (size_t k = 0; k < g.size(); k++) { SmTArray<SmFace*> nb; neighbours(g[k], nb); for (ULONG q = 0; q < nb.GetSize(); q++) if (want.count(nb[q]) && !done.count(nb[q])) { done.insert(nb[q]); g.push_back(nb[q]); } }
    groups.push_back(g);
  }
  return groups;
}


bool defeature(SmBrep* w, const std::vector<ULONG>& idx, SmRebuildBrepType rb, std::string& why) {
  auto groups = groupsOf(w, idx);
  SmFeatureExecutive ex(ctx(), *w);
  std::vector<SmFeature*> features;
  for (auto& g : groups) {
    SmTArray<SmFace*> a; for (SmFace* f : g) a.Add(f);
    SmFeature* ft = ex.AddFeature(a, rb, SM_RB_NONE);
    if (!ft) { why = "add_feature"; return false; }
    features.push_back(ft);
  }
  SmBrep* base = nullptr; SmTArray<SmBrep*> parts; SmObjsDelete<SmBrep*> clean(&parts);
  if (ex.DoDefeature(base, &parts) != SM_SUCCESS) { why = "do_defeature"; return false; }
  for (SmFeature* ft : features) if (!ft->GetBaseWasApplied()) { why = "not_applied"; return false; }
  return true;
}

double sizeOfSolid(SmBrep* b) { SmPoint3d lo, hi; check(SmApiBrepBoundingBox(b, FALSE, lo, hi), "bounding_box"); return std::max(1e-9, len(from(hi) - from(lo))); }

/// The distance from p to the surface (its whole natural domain); 1e300 when the kernel cannot say.
double toSurface(const SmSurface* s, V3 p, double tol) {
  SmExtent2d d = s->GetNaturalUVDomain(); SmBoolean ok = FALSE, multi = FALSE; SmPoint2d uv; double gap = 1e300;
  if (s->DropPoint(sm(p), d, nullptr, ok, uv, gap, multi) == SM_SUCCESS && ok && gap <= tol) return gap;
  SmSolutionArray sols;
  if (s->GlobalPointSolve(d, SM_SO_MINIMIZE, sm(p), SmZoneTol3d(tol), nullptr, SM_SR_SINGLE, sols) != SM_SUCCESS || sols.GetSize() == 0) return 1e300;
  SmPoint3d q; if (s->EvaluatePoint(SmPoint2d(sols[0].m_vStart[0], sols[0].m_vStart[1]), q) != SM_SUCCESS) return 1e300;
  return len(from(q) - p);
}

/// Points that are on face f: one inside it and the middle of each of its edges.
std::vector<V3> pointsOf(SmFace* f) {
  std::vector<V3> out; SmPoint3d in; if (SmApiFaceInternalPoint(f, in) == SM_SUCCESS) out.push_back(from(in));
  SmTArray<SmEdge*> es; f->GetEdges(es);
  for (ULONG i = 0; i < es.GetSize(); i++) {
    if (!es[i]->GetCurve()) continue;
    double t0 = 0, t1 = 0; SmPoint3d p;
    if (SmApiEdgeParameterRange(es[i], t0, t1) == SM_SUCCESS && es[i]->GetCurve()->EvaluatePoint((t0 + t1) / 2, p) == SM_SUCCESS) out.push_back(from(p));
  }
  return out;
}

bool liesOn(SmFace* f, const SmSurface* s, double tol) { auto pts = pointsOf(f); for (const V3& p : pts) if (!(toSurface(s, p, tol) <= tol)) return false; return !pts.empty(); }
/// A solid's faces; an empty list when it has none (SmApiGetFaces calls that a failure).
void facesOf(SmBrep* b, SmTArray<SmFace*>& out) { out.ReSet(); b->GetFaces(out); }

/// Faces that are pieces of one surface, side by side, become one face (the kernel's own DeleteEdge): the patch the defeaturing
/// makes by running a surface on carries no name and is joined to the face whose surface it is.
int mergeSameSurface(SmBrep* b, double tol) {
  int merged = 0; std::set<SmEdge*> tried;
  for (bool again = true; again;) {
    again = false;
    SmTArray<SmEdge*> es; check(SmApiGetEdges(b, es), "get_edges");
    for (ULONG i = 0; i < es.GetSize() && !again; i++) {
      if (tried.count(es[i])) continue;
      SmTArray<SmFace*> ef; es[i]->GetFaces(ef);
      if (ef.GetSize() != 2 || ef[0] == ef[1]) continue;
      long a = nameIdOf(ef[0]), z = nameIdOf(ef[1]);
      if (a && z && a != z) continue;
      // two pieces of one named face on a surface that closes on itself stay two: without the edge between them SMLib's face has
      // two loops round the surface and no inside point of its own (measured on a doubled hole wall)
      if (a && z && (ef[0]->GetSurface()->IsClosed(ef[0]->GetSurface()->GetNaturalUVDomain(), SM_SP_U) || ef[0]->GetSurface()->IsClosed(ef[0]->GetSurface()->GetNaturalUVDomain(), SM_SP_V))) continue;
      SmFace* keep = a ? ef[0] : ef[1]; SmFace* other = a ? ef[1] : ef[0];
      if (!liesOn(other, keep->GetSurface(), tol) && !liesOn(keep, other->GetSurface(), tol)) continue;
      tried.insert(es[i]);
      std::string name = nameOf(keep);
      // the bigger surface is the one to keep: it holds both faces
      SmSurface* s = liesOn(other, keep->GetSurface(), tol) ? keep->GetSurface() : other->GetSurface();
      if (b->DeleteEdge(es[i], s) != SM_SUCCESS) continue;
      SmTArray<SmFace*> fs; faces(b, fs);
      for (ULONG k = 0; k < fs.GetSize(); k++) if (fs[k]->GetSurface() == s && !nameIdOf(fs[k])) setName(fs[k], name);
      // the edge taken away may have lain on the seam of a surface that closes on itself (two pieces of a torus either side of
      // its equator): the joined face then runs over the seam, which the kernel's faces cannot. Its own remedy is used: the
      // seam is moved off the face (the surface stays the same torus, cylinder, …; only where its parameters start changes).
      for (ULONG k = 0; k < fs.GetSize(); k++) {
        if (fs[k]->GetSurface() != s) continue;
        SmCurveClassification cu, cv; SmSurfParamType crossed = SM_SP_NEITHER, missing = SM_SP_NEITHER, nearMiss = SM_SP_NEITHER;
        if (!fs[k]->HasSeamProblem(cu, cv, crossed, missing, nearMiss) || missing == SM_SP_NEITHER || missing == SM_SP_UNKNOWN) continue;
        SmFixSeamPlanType ru = SM_FSP_UNKNOWN, rv = SM_FSP_UNKNOWN;
        fs[k]->MoveSeam(ru, rv, cu, cv, crossed, missing, nearMiss, FALSE, FALSE);   // out of the face or not at all; the checks judge
      }
      merged++; again = true; tried.clear();
    }
  }
  return merged;
}

/// Close the gap by rebuilding it from the neighbours' own surfaces: for each surface the deleted faces' neighbours lie on, a
/// sheet of that whole surface XOR the neighbour faces leaves the pieces they do not cover; the pieces bounded ONLY by edges the
/// deleted faces shared with those neighbours are the missing material's faces. They are sewn in where the deleted faces were.
/// (This is what closes a groove between two pieces of one cylinder or cone, which the kernel's defeaturing does not.)
bool rebuild(SmBrep* w, const std::vector<ULONG>& idx, double tol, std::string& why) {
  SmTArray<SmFace*> fs; faces(w, fs);
  SmTArray<SmFace*> gone; for (ULONG i : idx) gone.Add(fs[i]);
  std::vector<SmEdge*> rim; SmTArray<SmFace*> near;
  for (ULONG i = 0; i < gone.GetSize(); i++) {
    SmTArray<SmEdge*> es; gone[i]->GetEdges(es);
    for (ULONG k = 0; k < es.GetSize(); k++) {
      SmTArray<SmFace*> ef; es[k]->GetFaces(ef);
      for (ULONG q = 0; q < ef.GetSize(); q++) if (!gone.IsIn(ef[q])) { rim.push_back(es[k]); near.AddUnique(ef[q]); }
    }
  }
  if (near.GetSize() == 0) { why = "no_neighbour"; return false; }
  std::vector<std::vector<SmFace*>> onOne;
  for (ULONG i = 0; i < near.GetSize(); i++) {
    bool put_ = false;
    for (auto& g : onOne) if (liesOn(near[i], g[0]->GetSurface(), tol) && liesOn(g[0], near[i]->GetSurface(), tol)) { g.push_back(near[i]); put_ = true; break; }
    if (!put_) onOne.push_back({ near[i] });
  }
  std::vector<SmBrep*> patches; struct Clean { std::vector<SmBrep*>& v; ~Clean() { for (SmBrep* b : v) delete b; } } clean{ patches };
  auto onRim = [&](const SmEdge* e) {
    double t0 = 0, t1 = 0; SmPoint3d m;
    if (!e->GetCurve() || SmApiEdgeParameterRange(e, t0, t1) != SM_SUCCESS || e->GetCurve()->EvaluatePoint(t0 + (t1 - t0) * 0.37, m) != SM_SUCCESS) return false;
    for (SmEdge* r : rim) { SmPoint3d c; double t = 0, d = 1e300; if (SmApiEdgeClosestPoint(r, m, c, t, d) == SM_SUCCESS && d <= tol) return true; }
    return false;
  };
  for (auto& g : onOne) {
    SmSurface* copy = nullptr; const SmSurface* surf = g[0]->GetSurface();
    if (surf->Copy(ctx(), copy) != SM_SUCCESS || !copy) { why = "surface_copy"; return false; }
    SmBrep* sheet = new (ctx()) SmBrep(); sheet->SetTolerance(w->GetTolerance()); sheet->m_bEditingEnabled = TRUE; patches.push_back(sheet);
    SmFace* whole = nullptr;
    if (sheet->CreateFaceFromSurface(copy, copy->GetNaturalUVDomain(), whole) != SM_SUCCESS) { why = "sheet"; return false; }
    SmBrep* have = new (ctx()) SmBrep(); have->SetTolerance(w->GetTolerance()); have->m_bEditingEnabled = TRUE;
    SmTArray<SmFace*> some, made; for (SmFace* f : g) some.Add(f);
    if (w->CopyFaces(some, have, &made) != SM_SUCCESS) { delete have; why = "copy_faces"; return false; }
    SmMerge merge(ctx(), sheet, have);
    SmBrep* out = sheet;
    if (merge.ManifoldBoolean(SM_BO_EXCLUSIVE_OR, out) != SM_SUCCESS || !out) { why = "xor"; return false; }
    patches.back() = out;
    SmTArray<SmFace*> pieces; facesOf(out, pieces);
    SmTArray<SmFace*> drop;
    for (ULONG i = 0; i < pieces.GetSize(); i++) {
      SmTArray<SmEdge*> es; pieces[i]->GetEdges(es);
      bool all = true, any = false;
      for (ULONG k = 0; k < es.GetSize(); k++) {
        SmTArray<SmFace*> ef; es[k]->GetFaces(ef);
        if (ef.GetSize() == 1 && ef[0] == pieces[i]) { SmTArray<SmEdgeuse*> us; if (es[k]->IsLamina()) { if (!onRim(es[k])) all = false; else any = true; } }
      }
      if (!all || !any) drop.Add(pieces[i]);
      else setName(pieces[i], "");
    }
    out->m_bEditingEnabled = TRUE;
    if (drop.GetSize() && out->RemoveFaces(drop) != SM_SUCCESS) { why = "trim_patch"; return false; }
  }
  SmTemporaryChangeValue<SmBoolean> edit(w->m_bEditingEnabled, TRUE);
  if (w->RemoveFaces(gone) != SM_SUCCESS) { why = "remove_faces"; return false; }
  long added = 0;
  for (SmBrep* p : patches) {
    SmTArray<SmFace*> pieces; facesOf(p, pieces);
    if (!pieces.GetSize()) continue;
    if (w->MergeBrep(*p) != SM_SUCCESS) { why = "merge_patch"; return false; }
    added += pieces.GetSize();
  }
  if (w->StitchAndOrient() != SM_SUCCESS) { why = "stitch"; return false; }
  return true;
}

/// A surface of one of the kernel's own exact kinds run on as the SAME kind (the kernel's general extension hands back a spline,
/// which is no longer the neighbour's own surface): a cylinder or a cone by `reach` each way along its axis (a cone stops at its
/// apex), a torus as the whole torus, a sphere as it is. nullptr for any other surface.
SmSurface* sameKindRunOn(const SmSurface* surf, double reach) {
  const bool cone = surf->IsKindOf(SmCone_TYPE) == TRUE, torus = surf->IsKindOf(SmTorus_TYPE) == TRUE;
  if (!cone && !torus && !surf->IsKindOf(SmSphere_TYPE)) return nullptr;
  SmSurface* copy = nullptr;
  if (surf->Copy(ctx(), copy) != SM_SUCCESS || !copy) return nullptr;
  if (cone) {
    SmCone* c = (SmCone*)copy;
    const SmExtent2d d = c->GetSTEPUVDomain();
    double v0 = d.GetVMin() - reach, v1 = d.GetVMax() + reach;
    const double r0 = c->GetRadius(0), slope = c->GetRadius(1) - r0;   // the radius is linear in v
    if (std::fabs(slope) > 1e-14) { const double apex = -r0 / slope; if (slope > 0) v0 = std::max(v0, apex); else v1 = std::min(v1, apex); }
    if (!(v1 > v0) || c->AdjustSTEPUVDomain(SmExtent2d(d.GetUMin(), v0, d.GetUMax(), v1)) != SM_SUCCESS) { delete copy; return nullptr; }
  } else if (torus) {
    SmTorus* t = (SmTorus*)copy;
    const SmExtent2d d = t->GetSTEPUVDomain();
    if (d.GetUMax() - d.GetUMin() < 360 - 1e-9 || d.GetVMax() - d.GetVMin() < 360 - 1e-9) {
      if (t->AdjustSTEPUVDomain(SmExtent2d(0.0, 0.0, 360.0, 360.0)) != SM_SUCCESS) { delete copy; copy = nullptr; if (surf->Copy(ctx(), copy) != SM_SUCCESS) return nullptr; }
    }
  }
  return copy;
}

const char* const kSheetTag = "~krn.sheet";
const char* const kGoneTag = "~krn.gone:";
const char* const kMovedTag = "~krn.moved:";

/// The body after the neighbours' sheets were merged into it WITH the faces to delete still in place is a set of cells (the
/// kernel's regions). Each cell is inside the old solid or outside it (an old face is a wall between the two, a sheet is not).
/// Each group of faces to delete goes in one of two ways: the cells outside it are added to the solid (a round on an outer edge,
/// a pocket, a hole: `fill`), or the cells inside it are taken from the solid (a round in an inner corner, a boss: `cut`). A
/// group is filled only when no cell outside it is the unbounded one. first = 1 fills where that can be done, 2 cuts where that
/// leaves something. Every face that is not between a kept cell and a cell not kept is then taken away. The caller's checks
/// decide whether what is left is an answer.
/// A MOVE (moved given) has no choice to make: a cell outside the solid at a picked face is added when it is on the material
/// side of that face's sheet where it was asked to go (the face went outward past it), a cell inside the solid at a picked face
/// is taken away when it is on the sheet's empty side (the face went inward past it); a cell the sheets do not bound, or bound
/// from both sides, is left as it was. A picked face that then still bounds the solid makes the move a refusal.
struct MovedSheets { std::vector<std::string> names; std::vector<int> outward; };   // per sheet: the face's name; +1 when the face's outside is along its surface normal
bool keepCells(SmBrep* w, size_t groups, int first, const MovedSheets* mv, std::string& why) {
  SmTArray<SmFace*> all; facesOf(w, all);
  SmRegion* inf = w->GetInfiniteRegion();
  if (!inf) { why = "no_regions"; return false; }
  const std::string sheet = kSheetTag, goneTag = kGoneTag, movedTag = kMovedTag;
  struct Wall { SmRegion* a; SmRegion* b; bool old; int group; int moved; };
  std::vector<Wall> walls; std::set<SmRegion*> onMaterial, onEmpty;
  for (ULONG i = 0; i < all.GetSize(); i++) {
    SmFaceuse* a = nullptr; SmFaceuse* b = nullptr; all[i]->GetFaceuses(a, b);
    if (!a || !b || !a->GetRegion() || !b->GetRegion()) { why = "face_regions"; return false; }
    const std::string name = nameOf(all[i]);
    int g = -1; if (name.compare(0, goneTag.size(), goneTag) == 0) g = std::atoi(name.c_str() + goneTag.size());
    int m = -1; if (name.compare(0, movedTag.size(), movedTag) == 0) m = std::atoi(name.c_str() + movedTag.size());
    if (m >= 0 && (!mv || m >= (int)mv->names.size())) { why = "moved_tag"; return false; }
    if (m >= 0) {
      // the use of a face that runs with its surface looks out along the surface normal (as outwardAt reads it)
      if (a->GetOrientation() == b->GetOrientation()) { why = "sheet_sides"; return false; }
      SmFaceuse* along = a->GetOrientation() == SM_OT_SAME ? a : b; SmFaceuse* against = along == a ? b : a;
      onEmpty.insert((mv->outward[m] > 0 ? along : against)->GetRegion()); onMaterial.insert((mv->outward[m] > 0 ? against : along)->GetRegion());
    }
    walls.push_back({ a->GetRegion(), b->GetRegion(), name != sheet && m < 0, g, m });
  }
  // inside or outside the old solid, from the unbounded cell inwards
  std::map<SmRegion*, int> in; in[inf] = 0;
  for (bool again = true; again;) {
    again = false;
    for (const Wall& x : walls) {
      if (x.a == x.b) { if (x.old) { why = "old_face_in_one_cell"; return false; } continue; }
      for (int s = 0; s < 2; s++) {
        SmRegion* p = s ? x.b : x.a; SmRegion* q = s ? x.a : x.b;
        if (!in.count(p)) continue;
        const int v = x.old ? 1 - in[p] : in[p];
        if (!in.count(q)) { in[q] = v; again = true; }
        else if (in[q] != v) { why = "cells_disagree"; return false; }
      }
    }
  }
  for (const Wall& x : walls) if (!in.count(x.a) || !in.count(x.b)) { why = "cell_not_reached"; return false; }
  std::map<SmRegion*, int> keep = in;
  for (size_t g = 0; g < groups; g++) {
    std::set<SmRegion*> inside, outside; bool unbounded = false;
    for (const Wall& x : walls) if (x.group == (int)g) for (SmRegion* r : { x.a, x.b }) { if (in[r]) inside.insert(r); else { outside.insert(r); if (r == inf) unbounded = true; } }
    if (inside.empty() && outside.empty()) { why = "group_lost"; return false; }
    bool rest = false; for (auto& kv : in) if (kv.second && !inside.count(kv.first)) rest = true;
    if (mv) {
      for (SmRegion* r : outside) if (r != inf && onMaterial.count(r) && !onEmpty.count(r)) keep[r] = 1;
      for (SmRegion* r : inside) if (onEmpty.count(r) && !onMaterial.count(r)) keep[r] = 0;
      continue;
    }
    const bool canFill = !unbounded && !outside.empty(), canCut = rest && !inside.empty();
    if (!canFill && !canCut) { why = "no_cell"; return false; }
    const bool fill = first == 1 ? canFill : !canCut;
    if (fill) for (SmRegion* r : outside) keep[r] = 1; else for (SmRegion* r : inside) keep[r] = 0;
  }
  bool any = false; for (auto& kv : keep) if (kv.second) any = true;
  if (!any) { why = "nothing_left"; return false; }
  SmTArray<SmFace*> drop; bool moved = false;
  for (ULONG i = 0; i < all.GetSize(); i++) {
    if (keep[walls[i].a] == keep[walls[i].b]) drop.Add(all[i]);
    else if (walls[i].group >= 0) { why = "deleted_face_stays"; return false; }
    else if (walls[i].moved >= 0) { setName(all[i], mv->names[walls[i].moved]); moved = true; }
    else if (!walls[i].old) setName(all[i], "");
  }
  // a move leaves at least one face where the picked faces were asked to go
  if (mv && !moved) { why = "not_moved"; return false; }
  // a kept cell is material and any other is not (the kernel's own flag; cells that run together must agree on it)
  for (auto& kv : keep) if (kv.first != inf) kv.first->SetIsVoid(kv.second ? FALSE : TRUE);
  if (drop.GetSize() && w->RemoveFaces(drop) != SM_SUCCESS) { why = "prune"; return false; }
  return true;
}

/// The general case of closing the gap, where the pieces that fill it are bounded by each other's intersections: every
/// neighbour's surface is run on (the kernel's G1 extension; the surface itself where it has no more to give), laid as a sheet
/// less the neighbour faces themselves, all sheets are merged with the open solid so the kernel cuts them along each other, and
/// every new piece that still has a free edge is taken away until none has. What stays must pass the same checks as the other
/// ways (a closed solid on the old surfaces only).
/// With `move` the faces at idx are not deleted but moved by that vector: each one's own surface, carried there (and run on),
/// is one more sheet, and what is left of it in the result takes the face's name. (Cells only.)
bool trimSheets(SmBrep* w, const std::vector<ULONG>& idx, double tol, int cells, std::string& why, const V3* move = nullptr) {
  SmTArray<SmFace*> fs; faces(w, fs);
  SmTArray<SmFace*> gone; for (ULONG i : idx) gone.Add(fs[i]);
  const auto groups = cells ? groupsOf(w, idx) : std::vector<std::vector<SmFace*>>();
  SmTArray<SmFace*> near;
  for (ULONG i = 0; i < gone.GetSize(); i++) { SmTArray<SmFace*> nb; neighbours(gone[i], nb); for (ULONG q = 0; q < nb.GetSize(); q++) if (!gone.IsIn(nb[q])) near.AddUnique(nb[q]); }
  if (near.GetSize() == 0) { why = "no_neighbour"; return false; }
  std::vector<std::vector<SmFace*>> onOne;
  for (ULONG i = 0; i < near.GetSize(); i++) {
    bool put_ = false;
    for (auto& g : onOne) if (liesOn(near[i], g[0]->GetSurface(), tol) && liesOn(g[0], near[i]->GetSurface(), tol)) { g.push_back(near[i]); put_ = true; break; }
    if (!put_) onOne.push_back({ near[i] });
  }
  // by cells: a sheet is its surface less EVERY face the body has on it (a neighbour's surface may carry other faces too; a
  // sheet laid over one of them would be a second face in the same place)
  if (cells) for (auto& g : onOne) for (ULONG i = 0; i < fs.GetSize(); i++) {
    if (gone.IsIn(fs[i]) || std::find(g.begin(), g.end(), fs[i]) != g.end()) continue;
    if (fs[i]->GetSurface()->GetType() == g[0]->GetSurface()->GetType() && liesOn(fs[i], g[0]->GetSurface(), tol) && liesOn(g[0], fs[i]->GetSurface(), tol)) g.push_back(fs[i]);
  }
  const double reach = sizeOfSolid(w);
  std::vector<SmBrep*> patches; struct Clean { std::vector<SmBrep*>& v; ~Clean() { for (SmBrep* b : v) delete b; } } clean{ patches };
  for (auto& g : onOne) {
    const SmSurface* surf = g[0]->GetSurface();
    SmSurface* big = cells ? sameKindRunOn(surf, reach) : nullptr;
    if (!big && (const_cast<SmSurface*>(surf)->CreateExtendedSurface(ctx(), reach, SM_CT_G1, big) != SM_SUCCESS || !big)) { big = nullptr; if (surf->Copy(ctx(), big) != SM_SUCCESS || !big) { why = "surface_copy"; return false; } }
    SmBrep* sheet = new (ctx()) SmBrep(); sheet->SetTolerance(w->GetTolerance()); sheet->m_bEditingEnabled = TRUE; patches.push_back(sheet);
    SmFace* whole = nullptr;
    if (sheet->CreateFaceFromSurface(big, big->GetNaturalUVDomain(), whole) != SM_SUCCESS) { why = "sheet"; return false; }
    SmBrep* have = new (ctx()) SmBrep(); have->SetTolerance(w->GetTolerance()); have->m_bEditingEnabled = TRUE;
    SmTArray<SmFace*> some, made; for (SmFace* f : g) some.Add(f);
    if (w->CopyFaces(some, have, &made) != SM_SUCCESS) { delete have; why = "copy_faces"; return false; }
    SmMerge merge(ctx(), sheet, have);
    SmBrep* out = sheet;
    if (merge.ManifoldBoolean(SM_BO_EXCLUSIVE_OR, out) != SM_SUCCESS || !out) { why = "xor"; return false; }
    patches.back() = out;
    SmTArray<SmFace*> pieces; facesOf(out, pieces);
    for (ULONG i = 0; i < pieces.GetSize(); i++) setName(pieces[i], cells ? kSheetTag : "");
  }
  MovedSheets moved;
  if (move) for (ULONG i = 0; i < gone.GetSize(); i++) {
    SmFaceuse* ua = nullptr; SmFaceuse* ub = nullptr; gone[i]->GetFaceuses(ua, ub);
    auto outside = [](SmFaceuse* u) { if (!u) return false; SmRegion* r = u->GetRegion(); return r && (r->IsInfiniteRegion() == TRUE || r->IsVoid() == TRUE); };
    if (outside(ua) == outside(ub)) { why = "face_side"; return false; }
    moved.outward.push_back((outside(ua) ? ua : ub)->GetOrientation() == SM_OT_SAME ? 1 : -1);
    SmSurface* at = nullptr;
    if (gone[i]->GetSurface()->Copy(ctx(), at) != SM_SUCCESS || !at) { why = "surface_copy"; return false; }
    SmObjDelete sAt(at);
    SmAxis2Placement pl; if (pl.SetCanonical(sm(*move), SmVector3d(1, 0, 0), SmVector3d(0, 1, 0)) != SM_SUCCESS || at->Transform(pl) != SM_SUCCESS) { why = "surface_move"; return false; }
    // a face moved along its own surface goes nowhere: there is no gap to close and its sheet would lie on the face itself
    if (liesOn(gone[i], at, tol)) { why = "moved_on_itself"; return false; }
    SmSurface* big = sameKindRunOn(at, reach);
    if (!big && (at->CreateExtendedSurface(ctx(), reach, SM_CT_G1, big) != SM_SUCCESS || !big)) { big = nullptr; if (at->Copy(ctx(), big) != SM_SUCCESS || !big) { why = "surface_copy"; return false; } }
    SmBrep* sheet = new (ctx()) SmBrep(); sheet->SetTolerance(w->GetTolerance()); sheet->m_bEditingEnabled = TRUE; patches.push_back(sheet);
    SmFace* whole = nullptr;
    if (sheet->CreateFaceFromSurface(big, big->GetNaturalUVDomain(), whole) != SM_SUCCESS) { why = "sheet"; return false; }
    // less the faces the body already has there (a face moved flush with another)
    SmTArray<SmFace*> some, made;
    for (ULONG k = 0; k < fs.GetSize(); k++) if (!gone.IsIn(fs[k]) && fs[k]->GetSurface()->GetType() == at->GetType() && liesOn(fs[k], at, tol)) some.Add(fs[k]);
    if (some.GetSize()) {
      SmBrep* have = new (ctx()) SmBrep(); have->SetTolerance(w->GetTolerance()); have->m_bEditingEnabled = TRUE;
      if (w->CopyFaces(some, have, &made) != SM_SUCCESS) { delete have; why = "copy_faces"; return false; }
      SmMerge merge(ctx(), sheet, have);
      SmBrep* out = sheet;
      if (merge.ManifoldBoolean(SM_BO_EXCLUSIVE_OR, out) != SM_SUCCESS || !out) { why = "xor"; return false; }
      patches.back() = out;
    }
    SmTArray<SmFace*> pieces; facesOf(patches.back(), pieces);
    for (ULONG k = 0; k < pieces.GetSize(); k++) setName(pieces[k], kMovedTag + std::to_string(moved.names.size()));
    moved.names.push_back(nameOf(gone[i]));
  }
  if (cells) { for (size_t k = 0; k < groups.size(); k++) for (SmFace* f : groups[k]) setName(f, kGoneTag + std::to_string(k)); }
  else if (w->RemoveFaces(gone) != SM_SUCCESS) { why = "remove_faces"; return false; }
  for (SmBrep* p : patches) {
    SmTArray<SmFace*> pieces; facesOf(p, pieces);
    if (!pieces.GetSize()) continue;
    SmMerge merge(ctx(), w, p);
    SmBrep* out = w;
    p = nullptr;
    if (merge.ManifoldBoolean(SM_BO_MERGE, out) != SM_SUCCESS || out != w) { why = "merge_sheets"; patches.clear(); return false; }
  }
  patches.clear();   // the merge consumed them
  w->m_bEditingEnabled = TRUE;
  if (cells) {
    if (!keepCells(w, groups.size(), cells, move ? &moved : nullptr, why)) return false;
    if (w->StitchAndOrient() != SM_SUCCESS) { why = "stitch"; return false; }
    return true;
  }
  for (bool again = true; again;) {
    again = false;
    SmTArray<SmFace*> all; facesOf(w, all);
    SmTArray<SmFace*> drop;
    for (ULONG i = 0; i < all.GetSize(); i++) {
      if (nameIdOf(all[i])) continue;
      SmTArray<SmEdge*> es; all[i]->GetEdges(es);
      for (ULONG k = 0; k < es.GetSize(); k++) if (es[k]->IsLamina()) { drop.Add(all[i]); break; }
    }
    if (drop.GetSize()) { if (w->RemoveFaces(drop) != SM_SUCCESS) { why = "prune"; return false; } again = true; }
  }
  if (w->StitchAndOrient() != SM_SUCCESS) { why = "stitch"; return false; }
  return true;
}

/// How many separate sets of edge-joined faces the body is.
ULONG pieces(SmBrep* b) {
  SmTArray<SmFace*> fs; faces(b, fs); std::set<SmFace*> done; ULONG n = 0;
  for (ULONG i = 0; i < fs.GetSize(); i++) {
    if (done.count(fs[i])) continue;
    n++; std::vector<SmFace*> g{ fs[i] }; done.insert(fs[i]);
    for (size_t k = 0; k < g.size(); k++) { SmTArray<SmFace*> nb; neighbours(g[k], nb); for (ULONG q = 0; q < nb.GetSize(); q++) if (done.insert(nb[q]).second) g.push_back(nb[q]); }
  }
  return n;
}

/// What a solid left by a face delete must be: a manifold solid the kernel calls valid, holding only faces it had before (every
/// face keeps its name; none of the deleted ones is left), with a volume and a watertight mesh.
bool checkEdit(SmBrep* w, ULONG before, ULONG deleted, const std::set<long>& keptNames, double tol, ULONG piecesBefore, std::string& why) {
  if (!manifoldSolid(w)) { why = "not_solid"; return false; }
  SmTArray<SmFace*> fs; faces(w, fs);
  if (fs.GetSize() > before - deleted) { why = "faces_left"; return false; }
  for (ULONG i = 0; i < fs.GetSize(); i++) if (!keptNames.count(nameIdOf(fs[i]))) { why = "new_face"; return false; }
  SmTArray<SmEdge*> es; check(SmApiGetEdges(w, es), "get_edges");
  for (ULONG i = 0; i < es.GetSize(); i++) { SmTArray<SmFace*> ef; es[i]->GetFaces(ef); if (ef.GetSize() < 1) { why = "wire_edge"; return false; } }
  // one solid stays one solid: the faces, joined by their edges, are no more pieces than before
  if (pieces(w) > piecesBefore) { why = "pieces"; return false; }
  // every edge runs on each face it bounds (the surfaces are the old ones: an edge that leaves them is a poor fit, not an answer)
  for (ULONG i = 0; i < es.GetSize(); i++) {
    if (!es[i]->GetCurve()) continue;
    double t0 = 0, t1 = 0; if (SmApiEdgeParameterRange(es[i], t0, t1) != SM_SUCCESS) { why = "edge_range"; return false; }
    SmTArray<SmFace*> ef; es[i]->GetFaces(ef);
    for (int k = 0; k <= 16; k++) {
      SmPoint3d p; if (es[i]->GetCurve()->EvaluatePoint(t0 + (t1 - t0) * k / 16, p) != SM_SUCCESS) { why = "edge_point"; return false; }
      for (ULONG q = 0; q < ef.GetSize(); q++) { double d = toSurface(ef[q]->GetSurface(), from(p), tol); if (!(d <= tol)) { char t[64]; snprintf(t, sizeof t, "edge_off_surface %.3g/%.3g", d, tol); why = t; return false; } }
    }
  }
  return true;
}


// ------------------------------------------------------------------------------------------------ moved and offset faces

/// The outward unit normal of face f at (or nearest) the point p; zero when the kernel cannot say.
V3 outwardAt(const SmFace* f, V3 p) {
  const SmSurface* s = f->GetSurface(); SmTArray<SmPoint2d> uv; SmPoint3d c; double d = 0; SmVector3d n;
  if (SmApiSurfaceClosestPoint(s, sm(p), c, uv, d) != SM_SUCCESS || !uv.GetSize() || SmApiEvaluateSurfaceNormal(s, uv[0], n) != SM_SUCCESS) return { 0, 0, 0 };
  SmFaceuse* a = nullptr; SmFaceuse* b = nullptr; f->GetFaceuses(a, b);
  auto outside = [](SmFaceuse* u) { if (!u) return false; SmRegion* r = u->GetRegion(); return r && (r->IsInfiniteRegion() == TRUE || r->IsVoid() == TRUE); };
  if (outside(a) == outside(b)) return { 0, 0, 0 };
  SmFaceuse* u = outside(a) ? a : b;
  return from(n) * (u->GetOrientation() == SM_OT_SAME ? 1.0 : -1.0);
}

std::vector<ULONG> picked(const val& faceIdx, ULONG count, const char* where) {
  std::set<ULONG> pick;
  for (double d : nums(faceIdx, where)) { if (!(d >= 0) || d != std::floor(d) || d >= count) refuse("krn.err.bad_face", where); pick.insert((ULONG)d); }
  if (pick.empty()) refuse("krn.err.bad_face", where);
  return std::vector<ULONG>(pick.begin(), pick.end());
}

/// Join one tool solid (the material between a face and where it goes) to the body or take it away. Both are consumed.
bool join(SmBrep*& body, SmBrep* tool, bool add, std::string& why) {
  SmBrep* r = nullptr;
  if (SmApiBoolean(body, tool, add ? SM_BO_UNION : SM_BO_DIFFERENCE, r) != SM_SUCCESS || !r) { delete tool; why = "boolean"; return false; }
  body = r; return true;
}

/// The kernel's shell of one face as a sheet: the solid between the face and its offset by `dist` out of the body.
SmBrep* wallOf(SmBrep* w, SmFace* face, double dist, std::string& why) {
  const V3 p = insidePoint(face), out = outwardAt(face, p);
    SmBrep* sheet = new (ctx()) SmBrep(); sheet->SetTolerance(w->GetTolerance()); sheet->m_bEditingEnabled = TRUE;
    SmTArray<SmFace*> one, made; one.Add(face);
    if (w->CopyFaces(one, sheet, &made, FALSE) != SM_SUCCESS) { delete sheet; why = "copy_face"; return nullptr; }
    // the sheet's own normal against the solid's outward one: the shell's distance is along the former
    SmTArray<SmPoint2d> uv; SmPoint3d c; double d = 0; SmVector3d n;
    SmTArray<SmFace*> own; facesOf(sheet, own);
    if (own.GetSize() != 1 || SmApiSurfaceClosestPoint(own[0]->GetSurface(), sm(p), c, uv, d) != SM_SUCCESS || !uv.GetSize() || SmApiEvaluateSurfaceNormal(own[0]->GetSurface(), uv[0], n) != SM_SUCCESS) { delete sheet; why = "normal"; return nullptr; }
    SmFaceuse* a0 = nullptr; SmFaceuse* b0 = nullptr; own[0]->GetFaceuses(a0, b0);
    double along = dot(from(n), out) * (a0 && a0->GetOrientation() == SM_OT_SAME ? 1 : 1);
    SmTArray<const SmFace*> none; SmBrep* wall = nullptr;
    SmApiStatus st = SmApiShellBrepFull(sheet, along > 0 ? dist : -dist, TRUE, FALSE, TRUE, none, wall);
    delete sheet;
    if (st != SM_SUCCESS || !wall) { why = "thicken"; return nullptr; }
    return wall;
}

/// Push-pull: each moved face is swept along the move (the kernel's sweep of a face into a solid) and that solid is joined to the
/// body or taken from it. Right ONLY when every face beside the moved ones runs along the move (its normal square to it at every
/// point looked at) and each moved face goes wholly one way; else false.
bool sweepFaces(SmBrep*& w, const std::vector<ULONG>& idx, V3 v, std::string& why) {
  SmTArray<SmFace*> fs; faces(w, fs);
  SmTArray<SmFace*> moved; for (ULONG i : idx) moved.Add(fs[i]);
  const V3 dir = unit(v);
  std::vector<int> way;
  for (ULONG i = 0; i < moved.GetSize(); i++) {
    int plus = 0, minus = 0;
    for (const V3& p : pointsOf(moved[i])) { double c = dot(outwardAt(moved[i], p), dir); if (c > 1e-6) plus++; else if (c < -1e-6) minus++; }
    if ((plus && minus) || (!plus && !minus)) { why = "no_one_way"; return false; }
    way.push_back(plus ? 1 : -1);
    SmTArray<SmFace*> nb; neighbours(moved[i], nb);
    for (ULONG q = 0; q < nb.GetSize(); q++) {
      if (moved.IsIn(nb[q])) continue;
      for (const V3& p : pointsOf(nb[q])) { V3 n = outwardAt(nb[q], p); if (!(len(n) > 0) || std::fabs(dot(n, dir)) > 1e-9) { why = "neighbour_not_along_move"; return false; } }
    }
  }
  std::vector<SmBrep*> tools;
  struct Clean { std::vector<SmBrep*>& v; ~Clean() { for (SmBrep* b : v) delete b; } } clean{ tools };
  for (ULONG i = 0; i < moved.GetSize(); i++) {
    const V3 at = insidePoint(moved[i]), out = outwardAt(moved[i], at);
    if (moved[i]->GetSurface()->IsPlanar(1e-9 * sizeOfSolid(w)) && std::fabs(std::fabs(dot(out, dir)) - 1) < 1e-12) {
      // a flat face moved along its own normal sweeps the same solid as its thickening
      SmBrep* wall = wallOf(w, moved[i], dot(out, v), why);
      if (!wall) return false;
      tools.push_back(wall);
      SmTArray<SmFace*> all; facesOf(wall, all);
      const std::string name = nameOf(moved[i]);
      for (ULONG k = 0; k < all.GetSize(); k++) setName(all[k], distToFace(all[k], at + v) < 1e-7 * len(v) ? name : std::string());
      continue;
    }
    SmBrep* t = new (ctx()) SmBrep(); t->SetTolerance(w->GetTolerance()); t->m_bEditingEnabled = TRUE; tools.push_back(t);
    SmTArray<SmFace*> one, made; one.Add(moved[i]);
    if (w->CopyFaces(one, t, &made, FALSE) != SM_SUCCESS) { why = "copy_face"; return false; }
    SmTArray<SmFace*> sheet; facesOf(t, sheet);
    if (SmApiNonManifoldSweep(t, t, sm(dir), len(v), TRUE, TRUE, &sheet, nullptr, nullptr) != SM_SUCCESS) { why = "sweep"; return false; }
    // the far cap is the moved face: it takes that face's name
    const std::string name = nameOf(moved[i]);
    SmTArray<SmFace*> all; facesOf(t, all);
    V3 from0 = insidePoint(moved[i]) + v;
    for (ULONG k = 0; k < all.GetSize(); k++) setName(all[k], distToFace(all[k], from0) < 1e-7 * len(v) ? name : std::string());
  }
  for (size_t i = 0; i < tools.size(); i++) { SmBrep* t = tools[i]; tools[i] = nullptr; if (!join(w, t, way[i] > 0, why)) return false; }
  return true;
}

/// Offset faces that every neighbour meets squarely (a hole's wall in a plate): the face is thickened by the kernel's shell of a
/// sheet and that wall is joined to the body or taken from it. Faces that come to overlap are trimmed by the Boolean itself.
bool thickenFaces(SmBrep*& w, const std::vector<ULONG>& idx, double dist, std::string& why) {
  SmTArray<SmFace*> fs; faces(w, fs);
  SmTArray<SmFace*> moved; for (ULONG i : idx) moved.Add(fs[i]);
  std::vector<SmBrep*> tools;
  struct Clean { std::vector<SmBrep*>& v; ~Clean() { for (SmBrep* b : v) delete b; } } clean{ tools };
  for (ULONG i = 0; i < moved.GetSize(); i++) {
    SmTArray<SmEdge*> es; moved[i]->GetEdges(es);
    for (ULONG k = 0; k < es.GetSize(); k++) {
      SmTArray<SmFace*> ef; es[k]->GetFaces(ef);
      for (ULONG q = 0; q < ef.GetSize(); q++) {
        if (ef[q] == moved[i] || moved.IsIn(ef[q])) continue;
        double t0 = 0, t1 = 0; SmPoint3d p;
        if (!es[k]->GetCurve() || SmApiEdgeParameterRange(es[k], t0, t1) != SM_SUCCESS || es[k]->GetCurve()->EvaluatePoint((t0 + t1) / 2, p) != SM_SUCCESS) continue;
        V3 a = outwardAt(moved[i], from(p)), b = outwardAt(ef[q], from(p));
        if (!(len(a) > 0 && len(b) > 0) || std::fabs(dot(a, b)) > 1e-7) { why = "neighbour_not_square"; return false; }
      }
    }
    SmBrep* wall = wallOf(w, moved[i], dist, why);
    if (!wall) return false;
    tools.push_back(wall);
    SmTArray<SmFace*> all; facesOf(wall, all);
    const std::string name = nameOf(moved[i]); const V3 p = insidePoint(moved[i]), q = p + outwardAt(moved[i], p) * dist;
    for (ULONG k = 0; k < all.GetSize(); k++) setName(all[k], distToFace(all[k], q) < 1e-6 * std::fabs(dist) ? name : std::string());
  }
  for (size_t i = 0; i < tools.size(); i++) { SmBrep* t = tools[i]; tools[i] = nullptr; if (!join(w, t, dist > 0, why)) return false; }
  return true;
}

/// The kernel's own local operation (SmBrep::LocalOperation): new surfaces for some faces, the rest extended and re-intersected.
/// It keeps the topology, so it serves only where the move changes no face's neighbours.
bool newSurfaces(SmBrep* w, const std::vector<ULONG>& idx, V3 v, double dist, bool offset, std::string& why) {
  SmTArray<SmFace*> fs; faces(w, fs);
  SmTArray<SmFace*> which; SmTArray<SmSurface*> to; std::vector<std::string> names;
  for (ULONG i : idx) {
    SmSurface* s = nullptr;
    if (offset) {
      const V3 p = insidePoint(fs[i]), out = outwardAt(fs[i], p);
      SmTArray<SmPoint2d> uv; SmPoint3d c; double d = 0; SmVector3d n;
      if (SmApiSurfaceClosestPoint(fs[i]->GetSurface(), sm(p), c, uv, d) != SM_SUCCESS || !uv.GetSize() || SmApiEvaluateSurfaceNormal(fs[i]->GetSurface(), uv[0], n) != SM_SUCCESS) { why = "normal"; return false; }
      if (SmApiCreateOffsetSurface(const_cast<SmSurface*>(fs[i]->GetSurface()), dot(from(n), out) > 0 ? dist : -dist, s) != SM_SUCCESS || !s) { why = "offset_surface"; return false; }
    } else {
      if (fs[i]->GetSurface()->Copy(ctx(), s) != SM_SUCCESS || !s) { why = "surface_copy"; return false; }
      SmAxis2Placement pl; if (pl.SetCanonical(sm(v), SmVector3d(1, 0, 0), SmVector3d(0, 1, 0)) != SM_SUCCESS || s->Transform(pl) != SM_SUCCESS) { why = "surface_move"; return false; }
    }
    which.Add(fs[i]); to.Add(s);
  }
  std::vector<long> ids; for (ULONG i = 0; i < fs.GetSize(); i++) ids.push_back(nameIdOf(fs[i]));
  if (w->LocalOperation(which, to) != SM_SUCCESS) { why = "local_operation"; return false; }
  SmTArray<SmFace*> after; facesOf(w, after);
  if (after.GetSize() != fs.GetSize()) { why = "faces_changed"; return false; }
  return true;
}

/// What a solid after a move or an offset must be (the surfaces are checked by the caller, which knows where they went).
bool checkMoved(SmBrep* w, double tol, ULONG piecesBefore, std::string& why) {
  if (!manifoldSolid(w)) { why = "not_solid"; return false; }
  SmTArray<SmFace*> fs; faces(w, fs);
  for (ULONG i = 0; i < fs.GetSize(); i++) if (!nameIdOf(fs[i])) { why = "unnamed_face"; return false; }
  if (pieces(w) != piecesBefore) { why = "pieces"; return false; }
  SmTArray<SmEdge*> es; check(SmApiGetEdges(w, es), "get_edges");
  for (ULONG i = 0; i < es.GetSize(); i++) {
    if (!es[i]->GetCurve()) continue;
    double t0 = 0, t1 = 0; if (SmApiEdgeParameterRange(es[i], t0, t1) != SM_SUCCESS) { why = "edge_range"; return false; }
    SmTArray<SmFace*> ef; es[i]->GetFaces(ef);
    for (int k = 0; k <= 8; k++) {
      SmPoint3d p; if (es[i]->GetCurve()->EvaluatePoint(t0 + (t1 - t0) * k / 8, p) != SM_SUCCESS) { why = "edge_point"; return false; }
      for (ULONG q = 0; q < ef.GetSize(); q++) if (!(toSurface(ef[q]->GetSurface(), from(p), tol) <= tol)) { why = "edge_off_surface"; return false; }
    }
  }
  return true;
}

/// A move of a whole feature (a bore, a boss, a pocket): the faces are deleted (the body closed over), what that put back or took
/// away is read as a solid by the kernel's Boolean, moved, and applied again where it was asked to go.
bool moveFeature(SmBrep*& w, const std::vector<ULONG>& idx, V3 v, std::string& why) {
  SmTArray<SmFace*> fs; faces(w, fs);
  std::set<ULONG> pick(idx.begin(), idx.end()); std::set<long> names; for (ULONG i : idx) names.insert(nameIdOf(fs[i]));
  SmBrep* closed = copyOf(w); SmObjDelete sClosed(closed);
  { SmTemporaryChangeValue<SmBoolean> edit(closed->m_bEditingEnabled, TRUE);
    if (!defeature(closed, idx, SM_RB_EXTEND_SURFACE, why) || closed->StitchAndOrient() != SM_SUCCESS) return false;
    mergeSameSurface(closed, 1e-6 * sizeOfSolid(w)); closed->RemoveTopologicalEdgesAndVertices();
    if (!manifoldSolid(closed)) { why = "not_solid"; return false; } }
  double before = 0, after = 0;
  if (SmApiBrepComputeVolume(w, 1e-6, before) != SM_SUCCESS || SmApiBrepComputeVolume(closed, 1e-6, after) != SM_SUCCESS || before == after) { why = "volume"; return false; }
  const bool hole = after > before;
  SmBrep* a = copyOf(hole ? closed : w); SmBrep* b = copyOf(hole ? w : closed); SmBrep* plug = nullptr;
  if (SmApiBoolean(a, b, SM_BO_DIFFERENCE, plug) != SM_SUCCESS || !plug) { why = "plug"; return false; }
  if (SmApiTranslate(plug, sm(v)) != SM_SUCCESS) { delete plug; why = "move"; return false; }
  SmBrep* r = copyOf(closed);
  if (!join(r, plug, !hole, why)) { delete r; return false; }
  delete w; w = r; return true;
}

/// way: 1 = the face-solid way (sweep for a move, thickening for an offset), 2 = the kernel's local operation, 3 = a whole
/// feature moved, 4 = a move by cells (trimSheets with `move`).
std::string editFaces(int h, const val& faceIdx, V3 v, double dist, bool offset, int way) {
  return runJson([&] {
    SmBrep* src = get(h);
    SmTArray<SmFace*> fs; faces(src, fs);
    std::vector<ULONG> idx = picked(faceIdx, fs.GetSize(), offset ? "offset_faces" : "move_faces");
    const double tol = 1e-6 * sizeOfSolid(src);
    SmBrep* c = copyOf(src); std::string why; bool ok = false;
    try {
      SmTemporaryChangeValue<SmBoolean> edit(c->m_bEditingEnabled, TRUE);
      ok = way >= 4 ? (offset || way != 4 ? (why = "no_such_way", false) : trimSheets(c, idx, tol, 1, why, &v)) : way == 3 ? moveFeature(c, idx, v, why) : way == 2 ? newSurfaces(c, idx, v, dist, offset, why) : offset ? thickenFaces(c, idx, dist, why) : sweepFaces(c, idx, v, why);
    } catch (const Fail& e) { ok = false; why = e.code + "@" + e.where; }
    if (ok) {
      try {
        Editing edit(c);
        mergeSameSurface(c, tol); c->RemoveTopologicalEdgesAndVertices(); canon(c);
        ok = checkMoved(c, tol, pieces(src), why);
      } catch (const Fail& e) { ok = false; why = e.code + "@" + e.where; }
    }
    if (ok) { Json j; j.key("solid").i(put(c)).comma().key("way").i(way); return j.s; }
    delete c;
    throw Fail{ "krn.err.edit_failed", 0, why };
  });
}

}   // namespace

std::string opMoveFaces(int h, val faceIdx, val vector, int way) {
  V3 v{ 0, 0, 0 };
  std::string bad = runJson([&] { v = vec3(vector, "move_faces"); if (!(len(v) > 0)) refuse("krn.err.zero_vector", "move_faces"); return std::string(); });
  if (!(len(v) > 0)) return bad;
  return editFaces(h, faceIdx, v, 0, false, way);
}
std::string opOffsetFaces(int h, val faceIdx, double dist, int way) {
  if (!(std::isfinite(dist) && dist != 0)) return runJson([&]() -> std::string { refuse("krn.err.bad_size", "offset_faces"); });
  return editFaces(h, faceIdx, { 0, 0, 0 }, dist, true, way);
}

namespace {
}   // namespace

/// Delete the faces `idx` (indices into the solid's face list) and close the gap by running the neighbours on along their own
/// surfaces. `way`: 0 = try every way in turn, else one of those in the header.
std::string opDeleteFaces(int h, val faceIdx, int way) {
  return runJson([&] {
    SmBrep* src = get(h);
    SmTArray<SmFace*> fs; faces(src, fs);
    std::set<ULONG> pick;
    for (double d : nums(faceIdx, "delete_faces")) { if (!(d >= 0) || d != std::floor(d) || d >= fs.GetSize()) refuse("krn.err.bad_face", "delete_faces"); pick.insert((ULONG)d); }
    if (pick.empty() || pick.size() >= fs.GetSize()) refuse("krn.err.bad_face", "delete_faces");
    std::vector<ULONG> idx(pick.begin(), pick.end());
    std::set<long> kept; for (ULONG i = 0; i < fs.GetSize(); i++) if (!pick.count(i)) kept.insert(nameIdOf(fs[i]));
    std::string log;
    for (int w : { 1, 4, 5, 6, 7 }) {
      if (way && way != w) continue;
      SmBrep* c = copyOf(src); std::string why;
      const double was = c->GetTolerance(); c->SetTolerance(was * 0.01);   // tighter curve fits while editing (measured: 1e-6 of a volume)
      bool ok = false;
      try {
        Editing edit(c);
        const double tol = 1e-6 * sizeOfSolid(src);
        ok = w >= 5 ? trimSheets(c, idx, tol, w - 5, why) : w == 4 ? rebuild(c, idx, tol, why) : defeature(c, idx, SM_RB_EXTEND_SURFACE, why);
        if (ok && w == 1 && c->StitchAndOrient() != SM_SUCCESS) { ok = false; why = "stitch"; }
        if (ok) { mergeSameSurface(c, 1e-6 * sizeOfSolid(src)); c->RemoveTopologicalEdgesAndVertices(); canon(c); }
        if (ok) ok = checkEdit(c, fs.GetSize(), (ULONG)idx.size(), kept, tol, pieces(src), why);
      } catch (const Fail& e) { ok = false; why = e.code + "@" + e.where; }
      c->SetTolerance(was);
      if (ok) { Json j; j.key("solid").i(put(c)).comma().key("way").i(w).comma().key("log").str(log); return j.s; }
      delete c; log += std::to_string(w) + ":" + why + " ";
    }
    throw Fail{ "krn.err.edit_failed", 0, log };
  });
}

}   // namespace krn

EMSCRIPTEN_BINDINGS(cadcraft_smlib_edit) {
  emscripten::function("deleteFaces", &krn::opDeleteFaces);
  emscripten::function("moveFaces", &krn::opMoveFaces);
  emscripten::function("offsetFaces", &krn::opOffsetFaces);
}

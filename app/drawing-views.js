/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-views.js (0.12 ORS4.12): where the added views look from and how the part is cut for them. DOM-free and
 * kernel-neutral: a "recipe" says the view's basis, what is cut away and where the cut faces lie; drawing.js carries a
 * recipe out on the mesh kernel (facets), brep-draw.js on the exact kernel (hidden-line removal). The same recipes, so the
 * two cannot drift apart.
 *
 * A basis is { right, up, dir } (unit model vectors, right x up = dir, dir points at the viewer). A view square to a line
 * in its parent is the parent unfolded about that line (foldBasis): n is the 2D direction in the parent view toward the
 * side the new view is taken from. In third angle the new view goes on that side of the parent, in first angle on the
 * other side; the picture itself is the same either way.
 */
import * as V from './vec.js';
import { addedView, PROJ_SIDES, validFrame } from './drawing-model.js';
export { PROJ_SIDES, validFrame };   // MW.674
import { isStepped, outlinePoly } from './drawing-shapes2d.js';   // 0.14 MW.193
import { find } from './topo-refs.js';

const iso = () => { const d = V.norm([1, 1, 1]); const r = V.norm(V.cross([0, 1, 0], d)); return { right: r, up: V.cross(d, r), dir: d }; };
export const STD_BASIS = {
  front: { right: [1, 0, 0], up: [0, 1, 0], dir: [0, 0, 1] },
  back: { right: [-1, 0, 0], up: [0, 1, 0], dir: [0, 0, -1] },
  right: { right: [0, 0, -1], up: [0, 1, 0], dir: [1, 0, 0] },
  left: { right: [0, 0, 1], up: [0, 1, 0], dir: [-1, 0, 0] },
  top: { right: [1, 0, 0], up: [0, 0, -1], dir: [0, 1, 0] },
  bottom: { right: [1, 0, 0], up: [0, 0, 1], dir: [0, -1, 0] },
  iso: iso(),
};

// ---------------------------------------------------------------- MW.674: a view in any orientation
// A standard view with std 'free' keeps its own basis in view.frame; a 'proj' view is its parent seen from one side.
/** The frame made exactly orthonormal and right-handed: dir is kept, up is squared to it, right = up x dir. */
export function orthoFrame({ up, dir }) {
  const d = V.norm(dir), u = V.norm(V.sub(up, V.mul(d, V.dot(up, d))));
  return { right: V.cross(u, d), up: u, dir: d };
}
/** The view as a camera at `eye` looking at `target` with `up` on the screen sees it (dir points back at the viewer). */
export const frameFromCamera = ({ eye, target, up }) => orthoFrame({ up, dir: V.sub(eye, target) });
/**
 * MW.1272: the drawing views that use saved view `saved` whole (layout[id].saved.follow) take its direction and what it
 * hides, in place. The drawing keeps its own copy, so a view stays as last drawn when the saved view is deleted.
 * `ids`: only these views (a follow just ticked). → how many views were changed.
 */
export function followSaved(drawing, saved, ids = null) {
  let n = 0;
  for (const [k, l] of Object.entries(drawing?.layout || {})) {
    if (!l.saved || l.saved.id !== saved.id || !l.saved.follow || (ids && !ids.includes(k))) continue;
    l.saved.hide = { bodies: [...(saved.hide?.bodies || [])] };
    const v = drawing.views?.find((q) => q.id === k);
    if (v?.std === 'free') v.frame = frameFromCamera(saved.cam);
    n++;
  }
  return n;
}
/** MW.1272: saved view `id` is deleted: the views that used it stay as they are and no longer follow anything. */
export function forgetSaved(drawing, id) {
  for (const l of Object.values(drawing?.layout || {})) if (l.saved?.id === id) { l.saved.follow = false; l.saved.gone = true; }
}
/**
 * The frame after the part is turned `degrees` about one of the view's own axes ('right' across, 'up', 'dir' the looking
 * direction), by the right-hand rule with the thumb along that axis: the viewer's axes turn the other way.
 */
export function turnFrame(frame, axis, degrees) {
  const k = V.norm(frame[axis]), turn = { o: [0, 0, 0], axis: k, angle: -degrees * Math.PI / 180 };
  return orthoFrame({ up: turnPoint(frame.up, turn), dir: turnPoint(frame.dir, turn) });
}

const unit2 = (a) => { const l = Math.hypot(a[0], a[1]) || 1; return [a[0] / l, a[1] / l]; };
export const rot90 = ([x, y]) => [-y, x];

/** The basis of the view taken from the side n (2D, in the parent's view coordinates) of parent basis P. */
export function foldBasis(P, n2) {
  const n = unit2(n2), e = [n[1], -n[0]];
  const E = V.add(V.mul(P.right, e[0]), V.mul(P.up, e[1]));
  const away = V.mul(P.dir, -1);
  return {
    right: V.add(V.mul(E, e[0]), V.mul(away, n[0])),
    up: V.add(V.mul(E, e[1]), V.mul(away, n[1])),
    dir: V.add(V.mul(P.right, n[0]), V.mul(P.up, n[1])),
  };
}

/** The way a section looks (2D in its parent): to the left of the first leg of its line, or the other way when flipped. */
export function sectionSight(line, flip, leg = 0) {
  const e = unit2([line[leg + 1][0] - line[leg][0], line[leg + 1][1] - line[leg][1]]);
  const s = rot90(e);
  return flip ? [-s[0], -s[1]] : s;
}
/** The side an auxiliary view is taken from (2D in its parent): square to the chosen edge. */
export const auxSide = (v) => sectionSight(v.edge, v.flip);

/** 0.14 MW.193: the basis of a view looking square to a face with outward normal n: n at the viewer, the model's up kept up. */
export function faceBasis(n) {
  const dir = V.norm(n);
  let up = V.sub([0, 1, 0], V.mul(dir, dir[1]));
  if (V.len(up) < 1e-6) up = V.sub([0, 0, dir[1] > 0 ? -1 : 1], V.mul(dir, dir[1] > 0 ? -dir[2] : dir[2]));   // a face seen from above or below
  up = V.norm(up);
  return { right: V.cross(up, dir), up, dir };
}

/**
 * The drawing with every view taken on a face told where that face looks now (view.n), from the part's faces as built.
 * The stored face reference is a feature's own ({ name, at }); a face that is gone or no longer flat leaves no n, and the
 * view is then listed as not made. Nothing is written into the drawing that was given.
 */
export function withFaces(drawing, faces) {
  if (!(drawing?.views || []).some((v) => v.face)) return drawing;
  const table = { faces: (faces || []).filter((f) => f && f.name && f.at) };
  return { ...drawing, views: drawing.views.map((v) => {
    if (!v.face) return v;
    const { n: _old, ...rest } = v;
    const f = find('face', table, v.face);
    return f && f.type === 'plane' && f.n ? { ...rest, n: [...f.n] } : rest;
  }) };
}

/** The 2D direction in the parent from which view `id` is taken (what the "fold" alignment runs along), or null. */
export function foldSide(d, id) {
  if (id === 'top') return [0, 1];
  if (id === 'right') return [1, 0];
  const v = addedView(d, id);
  if (v?.type === 'aux') return v.face ? null : auxSide(v);
  if (v?.type === 'proj') return PROJ_SIDES[v.side] || null;   // MW.674
  if (v?.type === 'section' && v.line) { const s = sectionSight(v.line, v.flip); return [-s[0], -s[1]]; }
  return null;
}

/** The basis of any view of a drawing (null for a flat pattern, which is not a projection of the solid). */
export function basisOf(d, id, seen = new Set()) {
  if (seen.has(id)) return null;
  seen.add(id);
  if (STD_BASIS[id]) return STD_BASIS[id];
  if (id === 'section') return d.section ? STD_BASIS[d.section.of] : null;
  if (id === 'detail') return d.detail ? basisOf(d, d.detail.of, seen) : null;
  const v = addedView(d, id);
  if (!v) return null;
  if (v.type === 'standard') return v.std === 'free' ? { ...v.frame, turned: true } : STD_BASIS[v.std];   // MW.674: `turned` marks views whose figures may read short
  if (v.type === 'flat') return null;
  if (v.type === 'section' && v.look) return STD_BASIS[v.look];
  if (v.type === 'aux' && v.face) return v.n ? faceBasis(v.n) : null;   // MW.193: no parent view
  const P = basisOf(d, v.of, seen);
  if (!P) return null;
  if (v.type === 'detail') return P;
  return P.turned ? { ...foldBasis(P, foldSide(d, id)), turned: true } : foldBasis(P, foldSide(d, id));
}

const at3 = (P, [u, v]) => V.add(V.mul(P.right, u), V.mul(P.up, v));
const extent = (bbox, dir) => {
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < 8; i++) { const k = V.dot([bbox[i & 1 ? 'max' : 'min'][0], bbox[i & 2 ? 'max' : 'min'][1], bbox[i & 4 ? 'max' : 'min'][2]], dir); lo = Math.min(lo, k); hi = Math.max(hi, k); }
  return [lo, hi];
};

/**
 * How one view (or one broken-out section) is made from the solid. bbox = { min, max } of the solid.
 *   → { basis, hidden: boolean,
 *       pieces: [{ keep: [{ n, d }] (keep n·p <= d), turn?: { o, axis, angle } }] | null (the whole solid),
 *       cutAt: w along basis.dir where cut faces lie | null,
 *       trace: { view, pts: [[u,v]…] (parent view coords), sight: [2D at each end], letter } | null }
 *   A stepped section (MW.193) also has stepped: { axis: [2D in the view], at: [where each step is along it] } and each
 *   piece may have shift: [3D], the move along basis.dir that brings its cut face onto cutAt.
 */
export function recipeOf(d, v, bbox) {
  const basis = basisOf(d, v.id);
  if (!basis || v.type === 'flat' || v.type === 'detail') return null;
  if (v.type === 'standard') return { basis, hidden: v.std !== 'iso', pieces: null, cutAt: null, trace: null };
  if (v.type === 'aux' || v.type === 'proj') return { basis, hidden: true, pieces: null, cutAt: null, trace: null };
  if (v.look) {
    const [lo, hi] = extent(bbox, basis.dir);
    const at = Number.isFinite(v.at) ? v.at : (lo + hi) / 2;
    return { basis, hidden: false, pieces: [{ keep: [{ n: basis.dir, d: at }] }], cutAt: at, trace: null };
  }
  const P = basisOf(d, v.of);
  const line = v.line;
  const sightA = sectionSight(line, v.flip, 0);
  const trace = { view: v.of, pts: line.map((p) => [...p]), sight: [sightA, line.length === 3 ? sectionSight(line, v.flip, 1) : sightA], letter: v.letter };
  const cutAt = V.dot(basis.dir, at3(P, line[0]));
  // MW.752: a removed or revolved section keeps only the cut shape the drawn line reaches
  if (line.length === 2) return { basis, hidden: false, pieces: [{ keep: [{ n: basis.dir, d: cutAt }] }], cutAt, trace, ...(v.cross ? { cross: crossSpan(basis, P, line) } : {}) };
  if (isStepped(line)) return { ...steppedRecipe(basis, P, line, cutAt, trace), ...(v.cross ? { cross: steppedSpan(basis, P, line) } : {}) };   // MW.803
  // aligned: two legs meeting at line[1]; the second is turned about the axis there until it lies along the first
  const mid = at3(P, line[1]);
  const along = (leg) => { const e = unit2([line[leg + 1][0] - line[leg][0], line[leg + 1][1] - line[leg][1]]); return V.add(V.mul(P.right, e[0]), V.mul(P.up, e[1])); };
  const EA = along(0), EB = along(1);
  const sB = trace.sight[1];
  const dirB = V.mul(V.add(V.mul(P.right, sB[0]), V.mul(P.up, sB[1])), -1);
  const angle = Math.atan2(V.dot(V.cross(EB, EA), P.dir), V.dot(EB, EA));
  // MW.803: the cut shape alone, along the first leg and on along the second, which is turned onto it past the bend
  const bend = V.dot(EA, mid);
  const cross = v.cross ? { axis: [V.dot(EA, basis.right), V.dot(EA, basis.up)], from: V.dot(EA, at3(P, line[0])), to: bend + Math.hypot(line[2][0] - line[1][0], line[2][1] - line[1][1]), ats: [bend] } : null;
  return {
    basis, hidden: false, cutAt, trace, ...(cross ? { cross } : {}),
    pieces: [
      { keep: [{ n: basis.dir, d: cutAt }, { n: EA, d: V.dot(EA, mid) }] },
      { keep: [{ n: dirB, d: V.dot(dirB, mid) }, { n: V.mul(EB, -1), d: -V.dot(EB, mid) }], turn: { o: mid, axis: P.dir, angle } },
    ],
  };
}

/** MW.752: the stretch of the cutting line, in the section view's own coordinates. */
function crossSpan(basis, P, line) {
  const e = unit2([line[1][0] - line[0][0], line[1][1] - line[0][1]]);
  const E = V.add(V.mul(P.right, e[0]), V.mul(P.up, e[1]));
  const k = line.map((p) => V.dot(E, at3(P, p)));
  return { axis: [V.dot(E, basis.right), V.dot(E, basis.up)], from: Math.min(...k), to: Math.max(...k) };
}

/** MW.803: the stretch of a stepped cutting line in the section view, from its first point to its last, and where it steps. */
function steppedSpan(basis, P, line) {
  const e = unit2([line[1][0] - line[0][0], line[1][1] - line[0][1]]);
  const E = V.add(V.mul(P.right, e[0]), V.mul(P.up, e[1]));
  const at = (p) => V.dot(E, at3(P, p)), ats = [];
  for (let i = 1; i + 1 < line.length; i += 2) ats.push((at(line[i]) + at(line[i + 1])) / 2);
  return { axis: [V.dot(E, basis.right), V.dot(E, basis.up)], from: at(line[0]), to: at(line[line.length - 1]), ats };
}

/**
 * MW.193: a stepped section. Each leg keeps the slab of the part between its two step planes, is cut at its own plane and
 * is moved along the sight onto the first leg's plane, where the pieces are joined like an aligned section's two.
 */
function steppedRecipe(basis, P, line, cutAt, trace) {
  const e = unit2([line[1][0] - line[0][0], line[1][1] - line[0][1]]);
  const E = V.add(V.mul(P.right, e[0]), V.mul(P.up, e[1]));
  const steps = [];
  for (let i = 1; i + 1 < line.length; i += 2) steps.push((V.dot(E, at3(P, line[i])) + V.dot(E, at3(P, line[i + 1]))) / 2);
  const pieces = [];
  for (let k = 0; k * 2 < line.length; k++) {
    const level = V.dot(basis.dir, at3(P, line[2 * k]));
    const keep = [{ n: basis.dir, d: level }];
    if (k < steps.length) keep.push({ n: E, d: steps[k] });
    if (k > 0) keep.push({ n: V.mul(E, -1), d: -steps[k - 1] });
    pieces.push({ keep, ...(Math.abs(cutAt - level) > 1e-12 ? { shift: V.mul(basis.dir, cutAt - level) } : {}) });
  }
  return { basis, hidden: false, cutAt, trace, pieces, stepped: { axis: [V.dot(E, basis.right), V.dot(E, basis.up)], at: steps } };
}

/** The recipe of a broken-out section b of its view: a pocket opened from the viewer's side down to `depth`. */
export function breakoutRecipe(d, b, bbox) {
  const basis = basisOf(d, b.of);
  if (!basis) return null;
  const [lo, hi] = extent(bbox, basis.dir);
  const poly = outlinePoly(b);   // MW.193: a rectangle or a drawn outline, pushed in the same way
  const sec = sectionParent(d, b.of, basis, lo, hi, bbox);   // MW.615: on a section view the depth is measured from its cutting plane
  if (sec) {
    const deep = Number.isFinite(b.depth) ? b.depth : (hi - lo) / 4;
    return { basis, depth: sec.cutAt - deep, deep, top: Math.max(sec.cutAt, hi) + Math.max(1, (hi - lo) * 0.1), at: b.at, r: b.r, ...(poly ? { poly } : {}), section: sec };
  }
  const depth = Number.isFinite(b.depth) ? b.depth : (lo + hi) / 2;
  return { basis, depth, top: hi + Math.max(1, (hi - lo) * 0.1), at: b.at, r: b.r, ...(poly ? { poly } : {}) };
}

/**
 * MW.615: when view `id` is a section (sheet 1's, or an added one), how it is cut: { pieces, cutAt, stepped? } (the section's own
 * recipe, so a window is made on what the section shows, aligned and stepped sections too); null for any other view.
 */
export function sectionParent(d, id, basis, lo, hi, bbox) {
  if (id === 'section') {
    if (!d.section) return null;
    const at = Number.isFinite(d.section.at) ? d.section.at : (lo + hi) / 2;
    return { pieces: [{ keep: [{ n: basis.dir, d: at }] }], cutAt: at };
  }
  const v = addedView(d, id);
  if (!v || v.type !== 'section') return null;
  const rc = recipeOf(d, v, bbox);
  return rc && rc.pieces ? { pieces: rc.pieces, cutAt: rc.cutAt, ...(rc.stepped ? { stepped: rc.stepped } : {}) } : null;
}

/** Rotate point p about the line through o along unit axis k by `angle` radians. */
export function turnPoint(p, { o, axis, angle }) {
  const q = V.sub(p, o), c = Math.cos(angle), s = Math.sin(angle);
  return V.add(o, V.add(V.add(V.mul(q, c), V.mul(V.cross(axis, q), s)), V.mul(axis, V.dot(axis, q) * (1 - c))));
}

/** The added views of a drawing that need their own geometry (a detail is cut out of its parent when the sheet is composed). */
export const geometryViews = (d) => (d.views || []).filter((v) => v.type !== 'detail' && v.type !== 'flat');

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-dims.js (0.12 ORS4.11): dimensions, hole callouts, center marks and center lines on a drawing sheet. DOM-free.
 * Saved in part.drawing, beside the views (drawing-model.js):
 *
 *   dims: [{ id:'m<n>', view, type, refs:[anchor] (drawing-anchors.js), off:[x, y] (sheet mm from the dimension's own
 *            reference point to its figure), tol?, dec? (0-4 decimals), pre?, post?, paren?, basic?, src?, units? }]
 *     basic  MW.1244: a theoretically exact size: its figure stands in a thin box and no tolerance or brackets are drawn (the
 *            stored tolerance is kept); never beside paren
 *     units  this dimension's own unit (drawing-units.js, MW.256); absent = drawing.units, absent = millimeters
 *     type 'h' | 'v' | 'aligned'  two points, or one straight edge, or a point and an edge, or two parallel edges
 *          'angle'                two straight edges, or a corner and two more points
 *          'radius' | 'diameter'  one circle
 *          'callout'              one circle: what the Hole feature says about that hole, counted
 *          'model'                the part's own dimension, src { f: feature id, k: sketch dimension id } or
 *                                 { f, field: 'depth' | 'r' | 'chamfer' }; its value and its place come from the part
 *     tol  { kind:'sym', v } | { kind:'dev', plus, minus } | { kind:'limits', plus, minus } | { kind:'fit', code }
 *          plus and minus are signed millimetres (degrees on an angle). A fit code is printed as typed: no table is read.
 *     tan  'near' | 'far' (MW.737): a linear dimension between a circle or arc and a straight edge or another circle goes to
 *          the near or the far side of the circle(s); absent = to the center
 *   marks: [{ id:'c<n>', view, kind:'center' (a circle) | 'axis' (a round face seen from the side) | 'line' (between two)
 *             | 'boltCircle' (a ring of holes: one 'ring' anchor, MW.165), refs, past? (this mark's own reach past the edge) }]
 *   ordinates: [...]          ordinate dimensions: one number per point from one origin (drawing-ordinate.js, MW.188)
 *   centers: { past?, cross?, pattern? }   how far center marks and lines run, the middle cross, the dashes (MW.165)
 *   rings: true               All center marks and lines makes bolt circles for rings of holes (MW.165; new drawings)
 *   noOverall: true           the sheet's own overall dimensions are left off
 *
 * A figure is measured from the model through the view (a broken or rescaled view prints the true size). When what a
 * dimension is attached to is gone it is drawn where it last was, its figure ends in "(?)" and it is listed in
 * `lost` until it is attached again. Saving, reading and editing the list is drawing-dim-store.js (re-exported here).
 */
import { putEnd, resolveEnd, needsTail } from './drawing-ends.js';   // MW.1725
import { bodyHideTest } from './drawing-body-hide.js';   // MW.1580
import * as V from './vec.js';
import * as A from './drawing-anchors.js';
import { charAdvance } from './font.js';
import { fmtNum, drawingTol, sketchTol } from './dim-figures.js';
import * as DU from './drawing-units.js';   // MW.256: inches, fractions, feet and inches
import { locale, t } from './i18n.js';
import { profile, pointXY, byId, matchSig, ellipseOf, radiusOf, isEdgeDim, edgeEnds } from './sketch.js';

export * from './drawing-dim-store.js';
import { CENTER_PATTERN, TEXT_HEIGHT } from './drawing-dim-store.js';
import { bodyNumbers, bodyListRows } from './drawing-body-list.js';   // 0.15 FX.1026
const TXT = TEXT_HEIGHT, SMALL = 2.5;   // MW.654: at the usual height; another height scales the small figures, arrows and gaps with it

const r3 = (v) => Math.round(v * 1000) / 1000;
const sub2 = (a, b) => [a[0] - b[0], a[1] - b[1]];
const add2 = (a, b) => [a[0] + b[0], a[1] + b[1]];
const mul2 = (a, k) => [a[0] * k, a[1] * k];
const dot2 = (a, b) => a[0] * b[0] + a[1] * b[1];
const len2 = (a) => Math.hypot(a[0], a[1]);
const unit2 = (a) => { const l = len2(a) || 1; return [a[0] / l, a[1] / l]; };
const mid2 = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
export const textWidth = (s, size) => [...String(s)].reduce((a, ch) => a + charAdvance(ch), 0) * size / 1000;

// ---------------------------------------------------------------- the part as dimensions see it
/** What dimensions are worked out from. holes = drawing.js partHoles(part, regen). */
export function dimModel(part, regen, holes = null) {
  let bl = null, rows = null, was = null;   // 0.15 FX.1026: the bodies list and what a balloon on a body needs, made when a balloon or the list's table first asks
  const fresh = () => { const now = JSON.stringify([part.material, part.bodyInfo, part.features.map((f) => f.name)]); if (now !== was) { was = now; bl = rows = null; } };   // a material or a name changes without a rebuild
  const bodies = { numberOf: (id) => { fresh(); bl ||= bodyNumbers(part, regen); return bl.get(id) ?? null; },
    rows: () => { fresh(); return (rows ||= bodyListRows(part, regen)); },
    pointOn: (q, map) => (map.basis && Array.isArray(q.p) ? map.modelToSheet(q.p) : null) };
  return { part, regen, ix: A.anchorIndex(regen), frames: regen?.frames || new Map(), results: regen?.results || null, holes: holes || [], named: !!(regen?.edges && regen?.faces), bodies };
}

/** The segments a view draws (what a 'uv' anchor must still lie on). */
export function viewSegments(data, viewId, map) {
  if (map?.kind === 'flat') return data.flatSegs || [];
  const key = map?.kind === 'detail' ? map.parent : viewId;
  const v = data.views[key];
  return v ? [...v.visible, ...(v.hidden || []), ...(v.cut || [])] : [];
}

/** MW.1109: the circles, arcs and straight bend lines of a flat pattern view (made with the view's segments; here when not yet). */
export function flatParts(data) {
  if (!data.flatParts && data.flat) data.flatParts = A.flatPartsOf(data.flat);
  return data.flatParts || null;
}

/** The refs of a dimension or mark as the part is now → { refs (resolved, or null), lost: [index] }. */
export function resolveRefs(item, model, map, data) {
  let segs = null;
  const refs = item.refs.map((a) => {
    if (a.k === 'uv') { segs ||= viewSegments(data, item.view, map); return A.uvHolds(segs, a.uv, 0.05) ? { ...a } : null; }
    if (a.k === 'sk') {   // MW.1057: a point of a shape drawn in the view, as the shape is now
      const q = (model.part?.drawing?.items || []).find((x) => x.id === a.item && x.view === item.view);
      const pt = q && A.itemPoint(q, a.i);
      return pt ? { ...a, uv: [...pt.uv], ...(pt.r ? { r: pt.r } : {}) } : null;
    }
    if (a.k === 'fc' || a.k === 'fb') {   // MW.1109: a circle, arc or bend line of the flat pattern, as it is now
      if (map.kind !== 'flat') return null;
      const parts = flatParts(data);
      if (a.k === 'fc') { const g = parts && A.fcFind(parts, a); return g ? { ...a, c: [...g.c], r: g.r } : null; }
      const b = parts && A.fbFind(parts, a);
      return b ? { ...a, uv: [[...b.a], [...b.b]], ...(b.no ? { no: b.no } : {}) } : null;
    }
    if (a.k === 'il') {   // MW.1011: a drawn line
      if (a.item) {
        const side = A.itemSides((model.part?.drawing?.items || []).find((q) => q.id === a.item && q.view === item.view))[a.seg];
        return side ? { ...a, uv: side.map((p) => [...p]) } : null;
      }
      segs ||= viewSegments(data, item.view, map);
      return [a.uv[0], a.uv[1], [(a.uv[0][0] + a.uv[1][0]) / 2, (a.uv[0][1] + a.uv[1][1]) / 2]].every((p) => A.uvHolds(segs, p, 0.05)) ? { ...a } : null;
    }
    if (a.inst !== undefined) return model.resolve ? model.resolve(a, map.basis?.dir || null) : null;   // MW.1433: on a placed part of an assembly
    return model.ix.edges.length ? A.resolveAnchor(model.ix, a, map.basis?.dir || null) : null;
  });
  return { refs, lost: refs.map((r, i) => (r ? -1 : i)).filter((i) => i >= 0) };
}

/**
 * MW.1253: the edge a dimension 'along' takes its direction from → { u (unit, in view coordinates, the measuring direction:
 * square to the edge with dir.square), e3 (unit model direction of the edge, or null), lost } — u is null when there is no
 * direction to be had (no edge kept, or it is seen end on): the figure then stands as an aligned one. A lost edge keeps the
 * direction it had when it was attached.
 */
export function dirOfDim(m, model, map, data) {
  const was = m.dir?.ref;
  if (!was) return { u: null, e3: null, lost: true };
  const res = resolveRefs({ view: m.view, refs: [was] }, model, map, data);
  return { ...edgeDir(map, res.refs[0], was, !!m.dir.square), lost: res.lost.length > 0 };
}
/** MW.1253: an edge anchor (resolved or not) → { u, e3 }; u null when the view sees it end on. */
export function edgeDir(map, a, was, square = false) {
  if (was.k === 'l' && !map.basis) return { u: null, e3: null };
  const [p, q] = lineUv(map, a, was);
  const d = sub2(q, p), l = len2(d), e = a || was;
  const e3 = was.k === 'l' ? V.norm(V.sub(e.b, e.a)) : null;
  if (!(l > 1e-6)) return { u: null, e3 };
  let u = mul2(d, 1 / l);
  if (square) u = [-u[1], u[0]];
  return { u, e3 };
}

const uvOfPoint = (map, p) => map.project(p);
/** An anchor's place in view coordinates (resolved, or from its stored numbers). */
export function anchorUv(map, a, was) {
  if (was.k === 'uv') return [...was.uv];
  if (was.k === 'sk') return [...(a || was).uv];   // MW.1057
  if (was.k === 'fc') return [...(a || was).c];   // MW.1109: a circle of the flat pattern stands for its center
  const p = a ? a.pt : A.storedPoint(was, map.basis?.dir || null);
  return map.basis ? uvOfPoint(map, p) : null;
}
const point3 = (map, a, was) => (was.k === 'uv' || was.k === 'sk' || was.k === 'fc' ? null : a ? a.pt : A.storedPoint(was, map.basis?.dir || null));
const isLn = (w) => w.k === 'l' || w.k === 'il' || w.k === 'fb';
/** An edge's two ends in view coordinates. */
function lineUv(map, a, was) {
  const q = a || was;
  if (q.k === 'il' || q.k === 'fb') return q.uv.map((p) => [...p]);
  if (q.k === 'axis') return q.ends && map.basis ? q.ends.map((p) => map.project(p)) : null;   // MW.1109: same two points the center line is drawn through
  return [map.project(q.a), map.project(q.b)];
}
const footOn = (p, [a, b]) => { const d = unit2(sub2(b, a)); return add2(a, mul2(d, dot2(sub2(p, a), d))); };

/**
 * What a dimension measures, in view coordinates → one of
 *   { shape:'linear', a, b, value }            (dir 'h' | 'v' | along a→b)
 *   { shape:'angle', lines:[[p, q], [p, q]] }  (the value depends on where the figure is put: angleOf)
 *   { shape:'radial', c, r (model mm), value, mode:'radius'|'diameter'|'leader', text? }
 *   { shape:'leader', to, text, value }
 * or null when it cannot be worked out at all.
 */
export function measureDim(m, model, map, data, resolved = null) {
  if (m.type === 'model') return modelDim(m, model, map);
  const { refs, lost } = resolved || resolveRefs(m, model, map, data);
  const was = model.place ? m.refs.map(model.place) : m.refs, q = (i) => refs[i];   // MW.1433: on an assembly the stored numbers are the placed part's own
  const base = { lost: lost.length > 0, lostRefs: lost };
  if (m.type === 'radius' || m.type === 'diameter' || m.type === 'callout') {
    const a = q(0) || was[0];
    if (a.k === 'sk') {   // MW.1057: a drawn circle (true size: the shape's own numbers)
      if (!(a.r > 0) || m.type === 'callout') return null;
      return { ...base, shape: 'radial', c: [...a.uv], r: a.r, value: m.type === 'radius' ? a.r : 2 * a.r, mode: m.type };
    }
    if (a.k === 'fc') {   // MW.1109: a circle or arc of the flat pattern: its true size at any scale
      if (m.type === 'callout' || !(a.r > 0)) return null;
      return { ...base, shape: 'radial', c: [...a.c], r: a.r, value: m.type === 'radius' ? a.r : 2 * a.r, mode: m.type };
    }
    if (!a.o || !map.basis) return null;
    const c = map.project(a.o);
    if (m.type === 'callout') {
      const info = q(0) ? holeInfo(model, a, map.basis) : null;
      const text = info ? (info.count > 1 ? info.count + '× ' : '') + info.callout : m.last?.text || 'Ø' + fmtNum(2 * a.r, m.dec);
      return { ...base, shape: 'radial', c, r: a.r, value: 2 * a.r, mode: 'callout', text, hole: info };
    }
    return { ...base, shape: 'radial', c, r: a.r, value: m.type === 'radius' ? a.r : 2 * a.r, mode: m.type };
  }
  if (m.type === 'angle') {
    let lines;
    if (was.length === 3) {
      const [o, a, b] = [0, 1, 2].map((i) => anchorUv(map, q(i), was[i]));
      if (!o || !a || !b) return null;
      lines = [[o, a], [o, b]];
    } else {
      if (was.some((w) => w.k !== 'l' && w.k !== 'il' && w.k !== 'axis' && w.k !== 'fb') || (!map.basis && was.some((w) => w.k === 'l' || w.k === 'axis'))) return null;
      lines = [0, 1].map((i) => lineUv(map, q(i), was[i]));
      if (lines.some((l) => !l || !l[0] || !l[1])) return null;
      // MW.1109: an axis that points at the viewer shows as a point: no angle to take
      if (was.some((w, i) => w.k === 'axis' && len2(sub2(lines[i][1], lines[i][0])) < 0.01)) return null;
    }
    // MW.674: an angle between edges that leave a turned view's plane is not the true angle
    const legEnds = (e) => (e.k === 'axis' ? (e.ends || null) : e.a && e.b ? [e.a, e.b] : null);   // MW.1109: an axis leg: its two ends
    const ntl = !!map.basis?.turned && was.length === 2 && was.every((w, i) => legEnds(q(i) || w))
      && [0, 1].some((i) => { const g = legEnds(q(i) || was[i]); return Math.abs(V.dot(V.norm(V.sub(g[1], g[0])), map.basis.dir)) > 1e-6; });
    return { ...base, shape: 'angle', lines, ...(ntl ? { ntl, foreshortened: true } : {}) };
  }
  // linear
  let a, b, a3 = null, b3 = null, along = null;
  if (was.length === 1) {
    if (!(was[0].k === 'l' ? !!map.basis : was[0].k === 'il' ? !!was[0].item || map.kind === 'flat' : was[0].k === 'fb' && map.kind === 'flat')) return null;   // MW.1057: or a line drawn in the view
    [a, b] = lineUv(map, q(0), was[0]);
    if (was[0].k === 'l') { a3 = (q(0) || was[0]).a; b3 = (q(0) || was[0]).b; }
  } else if (isLn(was[0]) || isLn(was[1])) {
    if (!map.basis && (was[0].k === 'l' || was[1].k === 'l')) return null;
    const li = isLn(was[0]) ? 0 : 1, line = lineUv(map, q(li), was[li]);
    const other = 1 - li;
    const p = isLn(was[other]) ? mid2(...lineUv(map, q(other), was[other])) : anchorUv(map, q(other), was[other]);
    if (!p) return null;
    a = p; b = footOn(p, line);
    along = unit2(sub2(line[1], line[0]));
  } else {
    a = anchorUv(map, q(0), was[0]); b = anchorUv(map, q(1), was[1]);
    a3 = point3(map, q(0), was[0]); b3 = point3(map, q(1), was[1]);
    if (!a || !b) return null;
  }
  let value;
  if (m.type === 'h') value = Math.abs(b[0] - a[0]);
  else if (m.type === 'v') value = Math.abs(b[1] - a[1]);
  else if (map.kind === 'iso' && a3 && b3) value = V.len(V.sub(b3, a3));   // a pictorial view: the true length, not the foreshortened one
  else value = len2(sub2(b, a));
  // the two ends of one circle seen edge-on: its diameter, marked as one
  const dia = was.length === 2 && was.every((w) => w.k === 'q') && was[0].faces.join() === was[1].faces.join() && V.dot(was[0].side, was[1].side) < 0;
  let foreshortened = map.kind !== 'iso' && !!a3 && !!b3 && was.length === 1 && Math.abs(V.dot(V.norm(V.sub(b3, a3)), map.basis.dir)) > 1e-6;
  // MW.674: in a turned view a figure that is not the true length says so on the sheet (edges, point pairs, angles)
  let ntl = false;
  if (map.basis?.turned && a3 && b3 && !dia) { const real = V.len(V.sub(b3, a3)); ntl = Math.abs(value - real) > 1e-6 * Math.max(1, real); if (ntl) foreshortened = true; }
  // MW.737: between a circle seen face on and a straight edge or another circle, the center or a side of the circle
  // (with a straight edge among the two, `a` is the other pick and `b` the foot on the edge, whatever order they were picked in)
  const li = was.length === 2 ? was.findIndex((w) => w.k === 'l') : -1;
  const tangent = m.type === 'along' ? null : tangentSides(m, map, was, refs, a, b, along, li < 0 ? [0, 1] : [1 - li, li]);
  if (m.type === 'along') {   // MW.1253: the distance between the two points measured in the edge's direction (or square to it)
    const d = dirOfDim(m, model, map, data);
    const out = { ...base, lost: base.lost || d.lost, lostRefs: d.lost ? [...base.lostRefs, was.length] : base.lostRefs };
    if (d.u) {
      value = Math.abs(dot2(sub2(b, a), d.u));
      // in a turned view an edge that leaves the view's plane, or points at other depths, give a figure that is not the true one
      let off = false;
      if (map.basis?.turned && a3 && b3 && d.e3) {
        const d3 = V.sub(b3, a3), t = V.dot(d3, d.e3);
        const real = m.dir.square ? V.len(V.sub(d3, V.mul(d.e3, t))) : Math.abs(t);
        off = Math.abs(value - real) > 1e-6 * Math.max(1, real);
      }
      return { ...out, shape: 'linear', a, b, value, along: null, dirUv: d.u, dia: false, foreshortened: off, ...(off ? { ntl: true } : {}) };
    }
    return { ...out, shape: 'linear', a, b, value, along: null, dia, foreshortened, ...(ntl ? { ntl } : {}) };
  }
  if (tangent && m.tan) {
    const u = tangent.u, k = m.tan === 'near' ? 1 : -1;
    a = [a[0] + u[0] * tangent.ra * k, a[1] + u[1] * tangent.ra * k];
    b = [b[0] - u[0] * tangent.rb * k, b[1] - u[1] * tangent.rb * k];
    value = m.type === 'h' ? Math.abs(b[0] - a[0]) : m.type === 'v' ? Math.abs(b[1] - a[1]) : len2(sub2(b, a));
  }
  return { ...base, shape: 'linear', a, b, value, along, dia, foreshortened, ...(ntl ? { ntl } : {}), ...(tangent ? { tangent: true } : {}) };
}

/**
 * MW.737: may this linear dimension go to a side of a circle? → { u (unit, in the view, from a toward b), ra, rb (radius at
 * each end, 0 for what is not a circle) } or null. Needs two anchors, a circle or arc seen face on among them and the other
 * a circle or a straight edge; against an edge the dimension must run square to it.
 */
function tangentSides(m, map, was, refs, a, b, along, [ia, ib]) {
  if (was.length !== 2 || !map.basis || map.kind === 'iso') return null;
  const circle = (i) => was[i].k === 'c';
  if (!(circle(0) || circle(1)) || ![0, 1].every((i) => circle(i) || was[i].k === 'l')) return null;
  const radius = (i) => {
    if (!circle(i)) return 0;
    const c = refs[i] || was[i];
    return c.n && c.r > 0 && Math.abs(V.dot(V.norm(c.n), map.basis.dir)) > 1 - 1e-6 ? c.r : null;
  };
  const ra = radius(ia), rb = radius(ib);   // the radius at end a and at end b
  if (ra === null || rb === null) return null;
  const d = sub2(b, a);
  const u = m.type === 'h' ? [d[0] < -1e-9 ? -1 : 1, 0] : m.type === 'v' ? [0, d[1] < -1e-9 ? -1 : 1]
    : len2(d) > 1e-9 ? unit2(d) : along ? [-along[1], along[0]] : [1, 0];
  if (along && Math.abs(dot2(u, along)) > 1e-6) return null;
  return { u, ra, rb };
}

/** The hole of the part a circle anchor is the rim of → { callout, count, feature, dia } or null. */
export function holeInfo(model, a, basis) {
  if (!model.holes?.length) return null;
  const off = (h) => { const q = V.sub(a.o, h.o); return V.len(V.sub(q, V.mul(h.d, V.dot(q, h.d)))); };
  const h = model.holes.find((x) => Math.abs(V.dot(V.norm(a.n), x.d)) > 1 - 1e-6 && off(x) < 1e-2);
  if (!h) return null;
  const alike = model.holes.filter((x) => x.feature === h.feature && x.callout === h.callout && (!basis || Math.abs(Math.abs(V.dot(x.d, basis.dir)) - Math.abs(V.dot(h.d, basis.dir))) < 1e-6));
  return { callout: h.callout, count: alike.length, feature: h.feature, dia: h.dia, words: h.words };
}

// ---------------------------------------------------------------- the part's own dimensions
/** Is this sheet view square to the plane with normal n? */
export const facesPlane = (map, n) => !!map.basis && Math.abs(V.dot(V.norm(n), map.basis.dir)) > 1 - 1e-6;
const inPlane = (map, d) => !!map.basis && Math.abs(V.dot(V.norm(d), map.basis.dir)) < 1e-6;

/** The extrude's span along its sketch normal, as the kernels place it. */
function extrudeSpan(f) {
  if (f.end !== undefined && f.end !== 'blind' && f.end !== 'mid') return null;
  const sign = (f.op === 'cut' ? -1 : 1) * (f.reverse ? -1 : 1);
  return f.end === 'mid' ? [-f.depth / 2, f.depth / 2] : sign > 0 ? [0, f.depth] : [0, -f.depth];
}

/** A model dimension in a view → the same shapes as measureDim (with `source` words), or null when this view cannot show it. */
export function modelShape(src, model, map) {
  const f = model.part.features.find((x) => x.id === src.f);
  if (!f || f.suppressed || !map.basis) return null;
  if (src.k !== undefined) {
    if (f.type !== 'sketch') return null;
    const sk = f.sketch, c = sk.constraints.find((k) => k.id === src.k), frame = model.frames.get(f.id);
    if (!c || !frame || !facesPlane(map, frame.n)) return null;
    const ms = matchSig(sk, c.type, c.refs);
    if (!ms) return null;
    const r = ms.refs, uv = (p) => map.project(V.toWorld(frame, p[0], p[1]));
    const P = (id) => pointXY(sk, id), E = (id) => byId(sk, id), L = (id) => [P(E(id).p1), P(E(id).p2)];
    const out = { value: c.value, driven: !!c.driven, source: f.name };
    const own = drawingTol(c, c.value, t), dec = sketchTol(c).dec;   // MW.1169: the sketch dimension's tolerance and decimals
    if (own) out.tol = own;
    if (dec !== undefined) out.dec = dec;
    if (c.type === 'radius' || c.type === 'diameter') return { ...out, shape: 'radial', c: uv(P(E(r[0]).c)), r: radiusOf(sk, E(r[0])), mode: c.type };
    if (c.type === 'angle') return { ...out, shape: 'angle', lines: [L(r[0]).map(uv), L(r[1]).map(uv)] };
    if (c.type === 'major' || c.type === 'minor') {
      const el = ellipseOf(sk, E(r[0])), ang = el.phi + (c.type === 'major' ? 0 : Math.PI / 2), l = c.type === 'major' ? el.a : el.b;
      return { ...out, shape: 'linear', a: uv(el.c), b: uv([el.c[0] + l * Math.cos(ang), el.c[1] + l * Math.sin(ang)]), kind: 'aligned' };
    }
    if (c.type === 'distance' || c.type === 'hdistance' || c.type === 'vdistance' || (c.type === 'offset' && ms.sig === 'LL')) {
      let a, b;
      if (isEdgeDim(c.type, ms.sig)) [a, b] = edgeEnds(sk, c);   // MW.719: from the rim or centre the dimension was taken to
      else if (ms.sig === 'L') [a, b] = L(r[0]);
      else if (ms.sig === 'PP') { a = P(r[0]); b = P(r[1]); }
      else {
        const line = ms.sig === 'LL' ? L(r[1]) : L(ms.sig === 'PL' ? r[1] : r[0]);
        a = ms.sig === 'LL' ? mid2(...L(r[0])) : P(ms.sig === 'PL' ? r[0] : E(r[1]).p1);
        b = footOn(a, line);
      }
      const ua = uv(a), ub = uv(b);
      if (c.type === 'distance' || c.type === 'offset') return { ...out, shape: 'linear', a: ua, b: ub, kind: 'aligned' };
      // along the sketch's own x or y, as the view shows it
      const axis = c.type === 'hdistance' ? frame.x : frame.y;
      const dir = unit2([V.dot(axis, map.basis.right), V.dot(axis, map.basis.up)]);
      const kind = Math.abs(dir[0]) > 1 - 1e-6 ? 'h' : Math.abs(dir[1]) > 1 - 1e-6 ? 'v' : 'aligned';
      if (kind !== 'aligned') return { ...out, shape: 'linear', a: ua, b: ub, kind };
      return { ...out, shape: 'linear', a: ua, b: add2(ua, mul2(dir, dot2(sub2(ub, ua), dir))), kind };
    }
    return null;
  }
  if (src.field === 'depth') {
    if (f.type !== 'extrude' || f.two) return null;
    const span = extrudeSpan(f), frame = model.frames.get(f.sketch), sf = model.part.features.find((x) => x.id === f.sketch);
    if (!span || !frame || !sf || !inPlane(map, frame.n)) return null;
    // beside the profile: at its point farthest to one side as the view sees it
    const side = V.norm(V.cross(map.basis.dir, frame.n));
    const pr = profile(sf.sketch, 48);
    const pts = (pr.loops || []).flat().map((p) => V.toWorld(frame, p[0], p[1]));
    if (!pts.length) return null;
    const far = pts.reduce((best, p) => (V.dot(p, side) > V.dot(best, side) + 1e-9 ? p : best), pts[0]);
    const a = map.project(V.add(far, V.mul(frame.n, span[0]))), b = map.project(V.add(far, V.mul(frame.n, span[1])));
    const kind = Math.abs(b[1] - a[1]) < 1e-9 ? 'h' : Math.abs(b[0] - a[0]) < 1e-9 ? 'v' : 'aligned';
    return { shape: 'linear', a, b, kind, value: f.depth, source: f.name };
  }
  const tag = src.field === 'r' ? 'blend' : 'bevel';
  if ((src.field === 'r' && (f.type !== 'fillet' || f.by === 'width' || Array.isArray(f.full))) || (src.field === 'chamfer' && f.type !== 'chamfer')) return null;
  const mine = (name) => name.startsWith(f.id + '.' + tag + ':');
  if (src.field === 'r') {
    for (const e of model.ix.edges) {
      const c = A.circOf(e);
      if (!c || !e.faces.some(mine) || !facesPlane(map, c.n) || Math.abs(c.r - f.r) > 1e-2 * Math.max(1, f.r)) continue;
      return { shape: 'radial', c: map.project(c.c), r: f.r, mode: 'radius', value: f.r, toward: map.project(e.at), source: f.name };
    }
    return null;
  }
  // a chamfer note: a leader to the bevel where the view sees along it (its two long edges show as points)
  for (const face of model.ix.faces.filter((x) => x.name && mine(x.name))) {
    const ends = model.ix.edges.filter((e) => e.type === 'line' && e.faces.includes(face.name) && Math.abs(Math.abs(V.dot(V.norm(V.sub(e.b, e.a)), map.basis.dir)) - 1) < 1e-6);
    if (ends.length < 2) continue;
    const to = mid2(map.project(ends[0].at), map.project(ends[1].at));
    const text = f.mode === 'two' ? fmtNum(f.d) + ' × ' + fmtNum(f.d2) : fmtNum(f.d) + ' × ' + fmtNum(f.mode === 'angle' ? f.angle : 45) + '°';
    return { shape: 'leader', to, text, value: f.d, source: f.name, chamfer: { d: f.d, d2: f.mode === 'two' ? f.d2 : null, angle: f.mode === 'angle' ? f.angle : 45 } };
  }
  return null;
}

/** A saved model dimension: from the part, or, when its source is gone or no longer shows here, as it last was. */
function modelDim(m, model, map) {
  const g = modelShape(m.src, model, map);
  if (g) return { ...g, lost: false, lostRefs: [] };
  return m.last ? { shape: 'leader', to: m.last.at, text: m.last.text, value: m.last.value, lost: true, lostRefs: [0], stale: true } : null;
}

// ---------------------------------------------------------------- figures
export { fmtNum };   // MW.456: dim-figures.js
const signed = (v, dec) => (v > 0 ? '+' : '') + (Math.abs(v) < 5e-7 ? '0' : fmtNum(v, dec === undefined ? undefined : Math.max(dec, 0)));
const tolNum = (v) => String(Number(v.toFixed(4)));

// ---------------------------------------------------------------- MW.1244: a basic dimension's box
/** The room between a boxed figure and its box, per unit of text height; CAP = how tall figures are, per unit of font size. */
const BOX_GAP = 0.25, CAP = 0.72;
/** Is this dimension drawn boxed? A driven one keeps its brackets by rule, and brackets win over the box. */
export const isBasic = (m, g) => !!m.basic && !m.paren && !g?.driven && g?.mode !== 'callout';
/**
 * A figure in its box with words before and after it left outside → { w (whole width), parts: [{ text, u, frame? }] }, u
 * measured along the base line from the left end. A part's frame is { x, y, w, h } from its own base point, in its own axes
 * (x along the words, y up), so it turns with them.
 */
export function boxedRow(box, size) {
  const g = BOX_GAP * size, space = textWidth(' ', size), fig = textWidth(box.figure, size), parts = [];
  let u = 0;
  if (box.before) { parts.push({ text: box.before, u }); u += textWidth(box.before, size) + space; }
  parts.push({ text: box.figure, u: u + g, frame: { x: -g, y: -g, w: fig + 2 * g, h: CAP * size + 2 * g } });
  u += fig + 2 * g;
  if (box.after) { parts.push({ text: box.after, u: u + space }); u += space + textWidth(box.after, size); }
  return { w: u, parts };
}
/** The box of one composed text → its four corners on the sheet, going round. */
export function frameCorners(q) {
  const { x, y, w, h } = q.frame, a = (q.rot || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map(([u, v]) => [q.x + c * u - s * v, q.y + s * u + c * v]);
}
/** The boxes of these texts as segments, four to a box, each box closed. */
export function frameSegs(texts) {
  const out = [];
  for (const q of texts) {
    if (!q.frame) continue;
    const p = frameCorners(q);
    for (let i = 0; i < 4; i++) out.push([...p[i], ...p[(i + 1) % 4]]);
  }
  return out;
}

/** MW.1169: the tolerance a figure is drawn with: the one given on the drawing, else (a dimension of the part) the sketch's own,
 *  unless it was set to None here. */
export const tolOfDim = (m, g) => m.tol || (m.type === 'model' && !m.noTol ? g?.tol : undefined);

/** The words of a figure → { main, upper?, lower?, box? } (upper and lower are stacked, smaller; box: MW.1244, a basic figure). */
export function dimText(m, g) {
  const angle = g.shape === 'angle', unit = angle ? '°' : '';
  let main, upper = null, lower = null;
  const U = angle ? null : g.units || null;   // MW.256: null = millimeters, as always
  const tol = tolOfDim(m, g), dec = m.dec ?? g.dec;   // MW.1169
  const type = m.type === 'model' ? g.mode || g.kind : m.type;
  if (g.shape === 'radial' && g.mode === 'callout') main = g.text;
  else if (g.shape === 'leader') main = g.text;
  else {
    const sym = type === 'radius' ? 'R' : type === 'diameter' || g.dia ? 'Ø' : '';
    // under a size tolerance or a fit the size is never a rounded fraction
    main = U ? DU.figure(g.value, U, { dec, sym, mark: g.mark, exact: !!tol || isBasic(m, g) }) : sym + fmtNum(g.value, dec) + unit;
  }
  const boxed = isBasic(m, g);
  const o = boxed ? null : tol;   // MW.1244: a basic size has no tolerance
  if (o && g.shape !== 'leader' && g.mode !== 'callout' && U) {
    const sym = main.startsWith('Ø') ? 'Ø' : main.startsWith('R') ? 'R' : '';
    if (o.kind === 'limits') {
      [upper, lower] = DU.limitWords(g.value + Math.max(o.plus, o.minus), g.value + Math.min(o.plus, o.minus), U, sym);
      main = '';
    } else if (o.kind === 'dev') {
      [upper, lower] = [o.plus, o.minus].map((v) => { const [a, b] = DU.tolWords(v, U, { signed: true }); return b === null ? a : a + ' [' + b + ']'; });
    } else {
      const [a, b] = o.kind === 'sym' ? DU.tolWords(o.v, U) : [o.code, null];
      const words = o.kind === 'sym' ? ' ±' + a : ' ' + a;
      // dual: the tolerance goes before the bracket, and again inside it in the other unit
      const i = main.indexOf(' [');
      main = i < 0 ? main + words : main.slice(0, i) + words + main.slice(i, -1) + (b === null ? '' : ' ±' + b) + ']';
    }
  } else if (o && g.shape !== 'leader' && g.mode !== 'callout') {
    if (o.kind === 'sym') main += ' ±' + tolNum(o.v) + unit;
    else if (o.kind === 'fit') main += ' ' + o.code;
    else if (o.kind === 'dev') { upper = signed(o.plus) + unit; lower = signed(o.minus) + unit; }
    else {
      const sym = main.startsWith('Ø') ? 'Ø' : main.startsWith('R') ? 'R' : '';
      const places = Math.max(dec ?? 0, ...[o.plus, o.minus, g.value].map((v) => (tolNum(v).split('.')[1] || '').length));
      upper = sym + (g.value + Math.max(o.plus, o.minus)).toFixed(places) + unit;
      lower = sym + (g.value + Math.min(o.plus, o.minus)).toFixed(places) + unit;
      main = '';
    }
  }
  if (g.rules) {   // MW.385: zeros and the decimal mark by the drawing's settings (before the person's own words are added)
    const inch = !!U && DU.isInch(U) && U.style !== 'fraction', style = (s) => DU.styleFigure(s, g.rules, inch);
    main = main && style(main);
    if (upper !== null) { upper = style(upper); lower = style(lower); }
  }
  if (g.driven || m.paren) { if (main) main = '(' + main + ')'; }
  if (boxed && main) {   // the box goes round the first figure only: a second unit in square brackets stays outside
    const i = main.indexOf(' ['), figure = i < 0 ? main : main.slice(0, i);
    const after = [i < 0 ? '' : main.slice(i + 1), m.post, g.ntlWord, g.lost ? '(?)' : ''].filter(Boolean).join(' ');
    const before = m.pre || '';
    return { main: [before, figure, after].filter(Boolean).join(' '), upper: null, lower: null, box: { before, figure, after } };
  }
  if (m.pre) main = main ? m.pre + ' ' + main : m.pre;
  if (m.post) { if (upper !== null) lower += ' ' + m.post; else main += ' ' + m.post; }
  if (g.ntlWord) { if (!main && upper !== null) upper += ' ' + g.ntlWord; else main += ' ' + g.ntlWord; }   // MW.674
  if (g.lost) { if (!main && upper !== null) upper += ' (?)'; else main += ' (?)'; }
  return { main, upper, lower };
}
/** The figure in one line (lists, messages, tests). */
export const textLine = (x) => (x.upper !== null ? (x.main ? x.main + ' ' : '') + x.upper + ' / ' + x.lower : x.main.replace(/\n/g, ', '));

/** Width and height in sheet mm of a figure. */
function textSize(x, k = 1) {
  const TXT_ = TXT * k, SMALL_ = SMALL * k;
  const rows = x.main ? x.main.split('\n') : [];   // 0.14 MW.189: a hole callout with a far side has two lines
  const mw = x.box ? boxedRow(x.box, TXT_).w : rows.length ? Math.max(...rows.map((s) => textWidth(s, TXT_))) : 0;
  const sw = x.upper !== null ? Math.max(textWidth(x.upper, SMALL_), textWidth(x.lower, SMALL_)) : 0;
  return { w: mw + sw + (mw && sw ? k : 0), h: x.upper !== null ? 2 * SMALL_ + 0.8 * k : TXT_ + (TXT_ + 0.8 * k) * Math.max(0, rows.length - 1), mw, sw };
}
/** Texts for a figure whose middle of the base line is at p, running along angle `rot` (degrees). → [texts], box */
function placeText(x, p, rot = 0, k = 1) {
  const TXT_ = TXT * k, SMALL_ = SMALL * k, sz = textSize(x, k), a = rot * Math.PI / 180, ex = [Math.cos(a), Math.sin(a)], ey = [-Math.sin(a), Math.cos(a)];
  const at = (u, v) => [p[0] + ex[0] * u + ey[0] * v, p[1] + ex[1] * u + ey[1] * v];
  const texts = [];
  const put = (text, u, v, size) => { const q = at(u, v); texts.push({ x: q[0], y: q[1], size, text, anchor: 'start', ...(rot ? { rot } : {}) }); };
  const left = -sz.w / 2;
  if (x.box) for (const part of boxedRow(x.box, TXT_).parts) { put(part.text, left + part.u, 0, TXT_); if (part.frame) texts[texts.length - 1].frame = part.frame; }
  else if (x.main) x.main.split('\n').forEach((s, i, all) => put(s, left, (all.length - 1 - i) * (TXT_ + 0.8 * k), TXT_));
  if (x.upper !== null) { const u = left + (sz.mw ? sz.mw + k : 0); put(x.upper, u, SMALL_ + 0.8 * k, SMALL_); put(x.lower, u, 0, SMALL_); }
  const low = x.box ? -Math.max(0.8, BOX_GAP * TXT_ + 0.2) : -0.8;   // MW.1244
  const corners = [at(left - 0.6, low), at(left + sz.w + 0.6, low), at(left + sz.w + 0.6, sz.h + 0.4), at(left - 0.6, sz.h + 0.4)];
  const box = [Math.min(...corners.map((c) => c[0])), Math.min(...corners.map((c) => c[1])), Math.max(...corners.map((c) => c[0])), Math.max(...corners.map((c) => c[1]))];
  return { texts, box, w: sz.w, h: sz.h };
}

/** One end of a dimension line (MW.1725: drawing-ends.js); strokes go into the dimension's own segments. */
const endAt = (fills, segs, kind, at, dir, k = 1) => putEnd(fills, segs, kind, at, dir, { L: 3 * k, w: 0.9 * k });
const line = (segs, a, b) => { if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 1e-6) segs.push([a[0], a[1], b[0], b[1]]); };
/** An extension line from a feature point toward the dimension line: a 1 mm gap, 1.5 mm past it. */
function extension(segs, from, to, k = 1) {
  const d = sub2(to, from), l = len2(d);
  if (l < 1.2 * k) return;
  const u = unit2(d);
  line(segs, add2(from, mul2(u, k)), add2(to, mul2(u, 1.5 * k)));
}
/** MW.385: the parts of a segment outside a box [x0, y0, x1, y1] → [[a, b], …]. */
export function outsideBox(a, b, [x0, y0, x1, y1]) {
  const d = sub2(b, a);
  let t0 = 0, t1 = 1;
  for (const [p, q] of [[-d[0], a[0] - x0], [d[0], x1 - a[0]], [-d[1], a[1] - y0], [d[1], y1 - a[1]]]) {
    if (Math.abs(p) < 1e-12) { if (q < 0) return [[a, b]]; continue; }
    const r = q / p;
    if (p < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r);
  }
  if (t0 >= t1) return [[a, b]];
  const at = (t) => add2(a, mul2(d, t));
  return [...(t0 > 1e-9 ? [[a, at(t0)]] : []), ...(t1 < 1 - 1e-9 ? [[at(t1), b]] : [])];
}
/** A figure set level with its middle on `c`, and the box the line is broken by. → placeText's answer + { gap } */
function placeLevel(x, c, k = 1) {
  const sz = textSize(x, k), size = (x.upper !== null ? SMALL : TXT) * k;
  const placed = placeText(x, [c[0], c[1] - (sz.h - 0.28 * size) / 2], 0, k);
  return { ...placed, gap: [c[0] - sz.w / 2 - k, c[1] - sz.h / 2 - 0.6 * k, c[0] + sz.w / 2 + k, c[1] + sz.h / 2 + 0.6 * k] };
}
const readable = (deg) => (deg > 90 + 1e-6 ? deg - 180 : deg < -90 + 1e-6 ? deg + 180 : deg);

/** Where a dimension's figure offset is measured from, on the sheet. */
export function refPoint(g, map) {
  if (g.shape === 'linear') return mid2(map.toSheet(...g.a), map.toSheet(...g.b));
  if (g.shape === 'radial') return map.toSheet(...g.c);
  if (g.shape === 'leader') return map.toSheet(...g.to);
  const x = vertexOf(g.lines.map((l) => l.map((p) => map.toSheet(...p))));
  return x || map.toSheet(...g.lines[0][0]);
}
function vertexOf([[a1, b1], [a2, b2]]) {
  const d1 = sub2(b1, a1), d2 = sub2(b2, a2), den = d1[0] * d2[1] - d1[1] * d2[0];
  if (Math.abs(den) < 1e-9 * len2(d1) * len2(d2)) return null;
  const k = ((a2[0] - a1[0]) * d2[1] - (a2[1] - a1[1]) * d2[0]) / den;
  return add2(a1, mul2(d1, k));
}
/** The angle between two lines on the side where `at` is → { x, u1, u2 (unit, from x), value (degrees) } or null. */
export function angleOf(lines, at) {
  const x = vertexOf(lines);
  if (!x) return null;
  const dirs = lines.map(([a, b]) => unit2(len2(sub2(a, x)) > len2(sub2(b, x)) ? sub2(a, x) : sub2(b, x)));
  const rel = sub2(at, x), den = dirs[0][0] * dirs[1][1] - dirs[0][1] * dirs[1][0];
  const k1 = (rel[0] * dirs[1][1] - rel[1] * dirs[1][0]) / den, k2 = (dirs[0][0] * rel[1] - dirs[0][1] * rel[0]) / den;
  const u1 = mul2(dirs[0], k1 < 0 ? -1 : 1), u2 = mul2(dirs[1], k2 < 0 ? -1 : 1);
  return { x, u1, u2, value: Math.acos(Math.max(-1, Math.min(1, dot2(u1, u2)))) * 180 / Math.PI };
}

/**
 * MW.1011: Flip to the other angle. measured = { lines } in sheet millimetres (the two edges or legs, as picked) → the new
 * `off`: the figure turned about the vertex into the neighboring sector (the first line, and the second one carried on
 * past the corner), at the same distance, on that sector's bisector (so the value goes θ → 180 − θ → θ). null when there is no corner.
 */
export function flipAngle(dim, measured) {
  const x = vertexOf(measured.lines);
  if (!x) return null;
  const a = angleOf(measured.lines, add2(x, dim.off));
  const mid = sub2(a.u1, a.u2), l = len2(mid), rad = len2(dim.off);
  if (!(l > 1e-9) || !(rad > 1e-9)) return null;
  return mul2(mid, rad / l).map((v) => Math.round(v * 1e4) / 1e4);
}

/**
 * One dimension drawn on the sheet → { segs, fills, texts, box (its figure), ref, text, value, shape, s (the two sheet
 * points of a linear one), dir } or null.
 */
export function drawDim(m, g, map, height = TXT, sheet = null, drawing = null) {   // sheet, drawing (MW.1725): where an end not set on the dimension is chosen
  const k = height / TXT;   // MW.654
  const segs = [], fills = [];
  const end1 = resolveEnd(m.end1, m, sheet, drawing), end2 = resolveEnd(m.end2, m, sheet, drawing);   // MW.1725
  const ref = refPoint(g, map), L = add2(ref, m.off);
  if (g.shape === 'linear') {
    const s1 = map.toSheet(...g.a), s2 = map.toSheet(...g.b);
    const kind = m.type === 'model' ? g.kind : m.type;
    let dir = kind === 'h' ? [1, 0] : kind === 'v' ? [0, 1] : len2(sub2(s2, s1)) > 1e-6 ? unit2(sub2(s2, s1)) : [1, 0];
    // a point to an edge: square to the edge
    if (kind === 'aligned' && g.along && len2(sub2(s2, s1)) <= 1e-6) dir = [-g.along[1], g.along[0]];
    if (g.dirUv) dir = unit2(sub2(map.toSheet(g.a[0] + g.dirUv[0] * 1e-3, g.a[1] + g.dirUv[1] * 1e-3), s1));   // MW.1253: the picked edge's direction, taken beside the point so a break cannot bend it
    if (dir[0] < -1e-9 || (Math.abs(dir[0]) <= 1e-9 && dir[1] < 0)) dir = mul2(dir, -1);
    const onLine = (p) => add2(L, mul2(dir, dot2(sub2(p, L), dir)));
    const d1 = onLine(s1), d2 = onLine(s2), text = dimText(m, g);
    if (m.ext1 !== 'hide') extension(segs, s1, d1, k);   // MW.1755: either side may be left off
    if (m.ext2 !== 'hide') extension(segs, s2, d2, k);
    const span = len2(sub2(d2, d1)), u = span > 1e-6 ? unit2(sub2(d2, d1)) : dir;
    const level = !!g.rules?.level;   // MW.385: ASME, the figure level in a break of the line
    const lv = level ? placeLevel(text, L, k) : null;
    const dimLine = (a, b) => { for (const [p, q] of lv ? outsideBox(a, b, lv.gap) : [[a, b]]) line(segs, p, q); };
    // a level figure needs its own room along the line, beside the two arrows
    const room = lv ? Math.abs(u[0]) * (lv.gap[2] - lv.gap[0]) + Math.abs(u[1]) * (lv.gap[3] - lv.gap[1]) + 6 * k : 0;
    const inside = span >= Math.max(8 * k, room);
    dimLine(d1, d2);
    if (inside) { endAt(fills, segs, end1, d1, mul2(u, -1), k); endAt(fills, segs, end2, d2, u, k); }
    else {   // too short for the arrows: they come in from outside (a tick or a dot sits on the extension line, with no tail)
      endAt(fills, segs, end1, d1, u, k); endAt(fills, segs, end2, d2, mul2(u, -1), k);
      if (needsTail(end1)) dimLine(d1, add2(d1, mul2(u, -4.5 * k)));
      if (needsTail(end2)) dimLine(d2, add2(d2, mul2(u, 4.5 * k)));
    }
    // the line is carried out to a figure that sits past either end
    const sz = textSize(text, k), along = dot2(sub2(L, d1), u);
    if (along < 0) dimLine(d1, add2(L, mul2(u, lv ? 0 : -sz.w / 2)));
    else if (along > span) dimLine(d2, add2(L, mul2(u, lv ? 0 : sz.w / 2)));
    const rot = readable(Math.atan2(dir[1], dir[0]) * 180 / Math.PI);
    const up = [-Math.sin(rot * Math.PI / 180), Math.cos(rot * Math.PI / 180)];
    const placed = lv || placeText(text, add2(L, mul2(up, 1.2 * k)), rot, k);
    return { segs, fills, texts: placed.texts, box: placed.box, ref, text: textLine(text), value: g.value, shape: 'linear', s: [s1, s2], dir, w: placed.w, h: placed.h, rot: lv ? 0 : rot, level };
  }
  if (g.shape === 'angle') {
    const lines = g.lines.map((l) => l.map((p) => map.toSheet(...p)));
    const a = angleOf(lines, L);
    if (!a) return null;
    const rad = Math.max(4 * k, len2(sub2(L, a.x)));
    const a1 = Math.atan2(a.u1[1], a.u1[0]);
    let sweep = Math.atan2(a.u2[1], a.u2[0]) - a1;
    while (sweep > Math.PI) sweep -= 2 * Math.PI;
    while (sweep < -Math.PI) sweep += 2 * Math.PI;
    const pt = (q) => [a.x[0] + rad * Math.cos(q), a.x[1] + rad * Math.sin(q)];
    const n = Math.max(4, Math.ceil(Math.abs(sweep) * 24));
    const text = dimText(m, { ...g, value: m.type === 'model' ? g.value : a.value });
    const out = unit2(sub2(L, a.x));
    const lv = g.rules?.level ? placeLevel(text, add2(a.x, mul2(out, rad)), k) : null;   // MW.385: the arc is broken for the figure
    for (let i = 0; i < n; i++) for (const [p, q] of lv ? outsideBox(pt(a1 + sweep * i / n), pt(a1 + sweep * (i + 1) / n), lv.gap) : [[pt(a1 + sweep * i / n), pt(a1 + sweep * (i + 1) / n)]]) line(segs, p, q);
    const sg = Math.sign(sweep) || 1;
    endAt(fills, segs, end1, pt(a1), [Math.sin(a1) * sg, -Math.cos(a1) * sg], k);
    endAt(fills, segs, end2, pt(a1 + sweep), [-Math.sin(a1 + sweep) * sg, Math.cos(a1 + sweep) * sg], k);
    // witness lines out to the arc where the edges stop short of it
    for (const [i, u] of [[0, a.u1], [1, a.u2]]) {
      const reach = Math.max(...lines[i].map((p) => dot2(sub2(p, a.x), u)));
      // MW.1011: an edge that lies wholly on the other side is carried on through the corner to the arc
      if (reach < rad && m[i ? 'ext2' : 'ext1'] !== 'hide') extension(segs, add2(a.x, mul2(u, reach)), add2(a.x, mul2(u, rad)), k);
    }
    const placed = lv || placeText(text, add2(L, [out[0] * 2 * k, out[1] * 2 * k - k]), 0, k);
    return { segs, fills, texts: placed.texts, box: placed.box, ref, text: textLine(text), value: m.type === 'model' ? g.value : a.value, shape: 'angle', w: placed.w, h: placed.h };
  }
  const text = dimText(m, g), sz = textSize(text, k);
  let target;
  if (g.shape === 'radial') {
    const C = map.toSheet(...g.c), R = g.r * map.s;
    let u = len2(m.off) > 1e-6 ? unit2(m.off) : [Math.SQRT1_2, Math.SQRT1_2];
    // an arc's radius points at the arc itself
    if (g.toward && len2(m.off) <= 1e-6) u = unit2(sub2(map.toSheet(...g.toward), C));
    target = add2(C, mul2(u, R));
    const outside = len2(m.off) > R + 0.5;
    if (outside) { line(segs, L, target); endAt(fills, segs, end1, target, mul2(u, -1), k); }
    else { line(segs, C, target); endAt(fills, segs, end1, target, u, k); line(segs, L, add2(C, mul2(u, Math.min(R, len2(m.off))))); }
  } else {
    target = ref;
    if (len2(sub2(L, target)) > 1) { line(segs, L, target); endAt(fills, segs, end1, target, unit2(sub2(target, L)), k); }
  }
  // a short shoulder under the figure, away from the leader
  const side = L[0] >= target[0] ? 1 : -1;
  const level = !!g.rules?.level;   // MW.385: a short shoulder, the figure beside its end at the line's height
  line(segs, L, [L[0] + side * (level ? 3 * k : sz.w + 2 * k), L[1]]);
  const placed = level ? placeLevel(text, [L[0] + side * (sz.w / 2 + 4 * k), L[1]], k) : placeText(text, [L[0] + side * (sz.w / 2 + k), L[1] + (text.box ? 1.5 * k : k)], 0, k);
  return { segs, fills, texts: placed.texts, box: placed.box, ref, text: textLine(text), value: g.value, shape: g.shape, target, w: placed.w, h: placed.h };
}

/** Two strokes through c, each reaching m either way; with a middle cross size, a small cross and the strokes broken off it. */
function cross(segs, c, m, size, gap) {
  const arms = [[1, 0], [0, 1]];
  if (size === undefined || !(m > size + gap + 0.2)) {
    for (const [x, y] of arms) segs.push([c[0] - x * m, c[1] - y * m, c[0] + x * m, c[1] + y * m]);
    return;
  }
  for (const [x, y] of arms) {
    segs.push([c[0] - x * size, c[1] - y * size, c[0] + x * size, c[1] + y * size]);
    for (const k of [-1, 1]) segs.push([c[0] + x * k * (size + gap), c[1] + y * k * (size + gap), c[0] + x * k * m, c[1] + y * k * m]);
  }
}

/**
 * A center mark, a center line or a bolt circle → chain segments on the sheet. set = drawing.centers (absent values are
 * the fixed sizes drawings always had: a mark runs 2 mm past its circle, a line 3 mm past its ends). A bolt circle's
 * circle goes into `round` (one running line, so its dashes run on); without `round` it joins the strokes returned.
 */
export function drawMark(mark, resolved, map, set = null, round = null) {
  const segs = [];
  const q = (i) => resolved.refs[i] || mark.refs[i];
  const past = mark.past ?? set?.past;
  const gap = (set?.pattern || CENTER_PATTERN)[1];
  if (mark.kind === 'center') {
    const a = q(0);
    if (!a.o || !map.basis) return segs;
    const c = map.toSheet(...map.project(a.o)), m = a.r * map.s + (past ?? 2);
    cross(segs, c, m, set?.cross, gap);
  } else if (mark.kind === 'boltCircle') {
    const a = q(0);
    if (!a.holes || !map.basis) return segs;
    const c = map.toSheet(...map.project(a.o)), R = a.r * map.s;
    const n = Math.max(72, Math.min(720, Math.ceil(2 * Math.PI * R / 1.5)));
    const at = (i) => [c[0] + R * Math.cos(2 * Math.PI * (i % n) / n), c[1] + R * Math.sin(2 * Math.PI * (i % n) / n)];
    const into = round || segs;
    for (let i = 0; i < n; i++) { const p = at(i), r = at(i + 1); into.push([p[0], p[1], r[0], r[1]]); }
    for (const h of a.holes) {
      const p = map.toSheet(...map.project(h.o)), u = unit2(sub2(p, c)), m = h.r * map.s + (past ?? 2);
      segs.push([p[0] - u[0] * m, p[1] - u[1] * m, p[0] + u[0] * m, p[1] + u[1] * m]);
    }
    const m = set?.cross ?? 3;
    cross(segs, c, m, undefined, gap);
  } else if (mark.kind === 'axis') {
    const a = q(0);
    if (!a.ends || !map.basis) return segs;
    const [p, r] = a.ends.map((e) => map.toSheet(...map.project(e))), u = unit2(sub2(r, p)), k = past ?? 3;
    if (len2(sub2(r, p)) > 1e-6) segs.push([p[0] - u[0] * k, p[1] - u[1] * k, r[0] + u[0] * k, r[1] + u[1] * k]);
  } else {
    const pts = [0, 1].map((i) => anchorUv(map, resolved.refs[i], mark.refs[i]));
    if (pts.some((p) => !p)) return segs;
    const [p, r] = pts.map((x) => map.toSheet(...x)), u = unit2(sub2(r, p)), k = past ?? 3;
    if (len2(sub2(r, p)) > 1e-6) segs.push([p[0] - u[0] * k, p[1] - u[1] * k, r[0] + u[0] * k, r[1] + u[1] * k]);
  }
  return segs;
}

/**
 * Every dimension and mark of a drawing that belongs on the composed sheet (`maps`, its views).
 * → { thin: [segs], chain: [segs], fills, texts, items: [{ id, view, box, ref, text, value, shape, lost, lostRefs, … }], marks: [{ id, view, lost, segs }] }
 */
export function sheetDims(drawing, maps, data, model0, marksWords = null, sheet = null) {   // sheet (MW.1725): the sheet being composed   // marksWords (MW.674): { length, angle }, in the drawing's language
  // MW.1057: the shapes drawn in the view are those of the drawing being composed (a drawing in the middle of a drag, a clone), not only the saved one
  const model = model0 && model0.part?.drawing !== drawing ? { ...model0, part: { ...model0.part, drawing } } : model0;
  const out = { thin: [], chain: [], round: [], fills: [], texts: [], items: [], marks: [], boxes: new Map() };   // boxes (MW.1244): color ('' = the pen's own) → segments
  const rules = DU.dimRules(drawing, locale());   // MW.385
  const hid = bodyHideTest(drawing, model);   // MW.1580
  out.bodyHidden = [];
  for (const mark of drawing.marks || []) {
    const map = maps[mark.view];
    if (!map) continue;
    if ((mark.refs || []).some((a) => hid.ref(mark.view, a))) { out.bodyHidden.push({ id: mark.id, view: mark.view, kind: 'mark' }); continue; }
    const res = resolveRefs(mark, model, map, data);
    const round = [];
    const segs = drawMark(mark, res, map, drawing.centers, round);
    out.chain.push(...segs);
    out.round.push(...round);
    out.marks.push({ id: mark.id, view: mark.view, lost: res.lost.length > 0, segs: [...round, ...segs] });
  }
  for (const m of drawing.dims || []) {
    const map = maps[m.view];
    if (!map) continue;
    const g = inUnits(drawing, m, measureDim(m, model, map, data));
    if (g) g.rules = rules;
    if (g?.ntl && marksWords) g.ntlWord = g.shape === 'angle' ? marksWords.angle : marksWords.length;
    const p = g && drawDim(m, g, map, m.th || drawing.textHeight || TXT, sheet, drawing);   // MW.654
    if (hid.dim(m)) { out.bodyHidden.push({ id: m.id, view: m.view, kind: 'dim', text: p?.text || m.last?.text || '' }); continue; }   // MW.1580: kept, not lost
    if (!p) { out.items.push({ id: m.id, view: m.view, missing: true, lost: true, lostRefs: [0], text: m.last?.text || '' }); continue; }
    const ink = m.color ? { color: m.color } : null;   // MW.178: a colored dimension's lines are kept apart from the thin pen
    if (ink) {
      out.colored = out.colored || new Map();
      if (!out.colored.has(m.color)) out.colored.set(m.color, []);
      out.colored.get(m.color).push(...p.segs);
    } else out.thin.push(...p.segs);
    const boxes = frameSegs(p.texts);
    if (boxes.length) out.boxes.set(m.color || '', [...(out.boxes.get(m.color || '') || []), ...boxes]);
    out.fills.push(...(ink ? p.fills.map((q) => ({ ...q, ...ink })) : p.fills));
    out.texts.push(...(ink ? p.texts.map((q) => ({ ...q, ...ink })) : p.texts));
    out.items.push({ id: m.id, view: m.view, box: p.box, ref: p.ref, text: p.text, value: p.value, shape: p.shape, s: p.s, dir: p.dir, target: p.target, w: p.w, h: p.h, rot: p.rot || 0, level: !!p.level, lost: !!g.lost, lostRefs: g.lostRefs || [], ...(g.tangent ? { tangent: true } : {}), foreshortened: !!g.foreshortened, source: g.source, ...(g.driven ? { driven: true } : {}), ...(m.type === 'model' && g.tol ? { srcTol: g.tol } : {}), ...(g.units && g.shape !== 'angle' && !g.chamfer && g.mode !== 'callout' ? { rounded: DU.roundedFrom(g.value, g.units) } : {}) });
  }
  return out;
}

/**
 * MW.256: what measureDim gave, in the dimension's own unit: the unit for dimText, and the words of a hole callout, a
 * chamfer note or a figure kept from before said again (those are stored and measured in millimeters).
 */
export function inUnits(drawing, m, g) {
  const { units, mark } = DU.unitsOfDim(drawing, m);
  if (!g || !units) return g;
  const out = { ...g, units, mark };
  const len = (v, sym) => DU.figure(v, units, { dec: m.dec, sym, mark });
  if (g.hole?.words) out.text = (g.hole.count > 1 ? g.hole.count + '× ' : '') + g.hole.words((v) => DU.figure(v, units, { mark }));
  else if (g.mode === 'callout') out.text = len(g.value, 'Ø');
  else if (g.chamfer) out.text = len(g.chamfer.d) + ' × ' + (g.chamfer.d2 !== null ? len(g.chamfer.d2) : fmtNum(g.chamfer.angle) + '°');
  else if (g.stale) out.text = len(g.value, /^\(?([RØ])/.exec(g.text || '')?.[1] || '') + ' (?)';
  return out;
}

/** A GD&T or finish symbol as the part is now → { at: [u, v], lost }. One with no `ref` stays at its view point. */
export function noteAt(note, model, map) {
  if (!note.ref || !model || !map.basis) return { at: note.at, lost: false };
  const r = model.ix.edges.length ? A.resolveAnchor(model.ix, note.ref, map.basis.dir) : null;
  return r ? { at: map.project(r.pt), lost: false } : { at: note.at, lost: true };
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * fcstd-sketch.js — a sketch of an .FCStd document as a PartCraft sketch (0.12 ORS4.5; DOM-free).
 *
 *   mapSketch(obj, place) → { plane: PlaneRef, sketch, frame, facts: { curves, curvesLeft, relations, relationsLeft,
 *                             external, reference }, geo }   or null when the object holds no geometry list
 *     place = the 3×4 matrix of whatever holds the sketch (a body, a container) in the file's world, or null.
 *     Lengths are millimeters. The file's world is Z up: (x, y, z) there is (x, z, −y) here.
 *
 * What the numbers in a constraint mean was worked out from real files (which relation holds in the stored coordinates),
 * not from any program's source: Type 1 coincident, 2 horizontal, 3 vertical, 4 parallel, 5 tangent, 6 distance,
 * 7 horizontal distance, 8 vertical distance, 9 angle (radians), 10 perpendicular, 11 radius, 12 equal, 13 point on a
 * curve, 14 symmetric, 18 diameter. Geometry −1 is the sketch's X axis (its point 1 the origin), −2 its Y axis, −3 and
 * below are edges outside the sketch, −2000 means none. Point 1 = start, 2 = end, 3 = center.
 *
 * The stored coordinates are the truth: a relation is kept only when PartCraft's solver accepts it without moving the
 * drawing, without a conflict and without a redundancy. Dimensions take the value measured on the stored geometry.
 */
import * as S from './sketch.js';
import * as V from './vec.js';
import { solveSketch } from './solver.js';
import { mulM, movePoint, moveDir } from './fcstd/brep.js';
import { placement as readPlacement } from './fcstd/read.js';
import { kid, kidsOf } from './fcstd/xml.js';

export const toPC = (p) => [p[0], p[2], -p[1]];
const NONE = -2000;
export const MAX_ENTITIES = 3000;
export const MAX_RELATIONS = 3000;
const SOLVE_BUDGET_MS = 6000;

const clean = (v) => (Math.abs(v) < 1e-12 ? 0 : v);

/** The sketch's frame here: where its origin, X, Y and normal lie in PartCraft's world. */
export function sketchFrame(obj, place) {
  const m = mulM(place, readPlacement(obj));
  const o = toPC(movePoint(m, [0, 0, 0]));
  const x = V.norm(toPC(moveDir(m, [1, 0, 0]))), y = V.norm(toPC(moveDir(m, [0, 1, 0])));
  const n = V.norm(V.cross(x, y));
  return { o, x, y, n };
}

/** The PartCraft plane for a sketch frame: a base plane when it is one, else a fixed plane. → { ref, frame } */
function planeFor(f) {
  const through = Math.abs(V.dot(f.o, f.n)) < 1e-7;
  if (through) for (const name of ['front', 'top', 'right']) {
    const b = V.BASE_PLANES[name];
    if (V.dot(b.n, f.n) > 1 - 1e-10) return { ref: { kind: 'base', name }, frame: b };
  }
  const n = f.n.map((v) => (Math.abs(v) < 1e-12 ? 0 : Math.abs(Math.abs(v) - 1) < 1e-12 ? Math.sign(v) : v));
  const d = V.dot(f.o, n);
  const o = V.mul(n, d).map(clean);
  return { ref: { kind: 'fixed', o, n }, frame: V.frameFor(n, o) };
}

/** One <Geometry> element → { kind, … } in the sketch's own (u, v), or { kind: 'other' }. */
function readGeometry(g) {
  const construction = kid(g, 'Construction')?.a.value === '1';
  const num = (el, k) => { const v = Number(el.a[k]); return Number.isFinite(v) && Math.abs(v) < 1e7 ? v : NaN; };
  const line = kid(g, 'LineSegment');
  if (line) { const r = { kind: 'line', construction, a: [num(line, 'StartX'), num(line, 'StartY')], b: [num(line, 'EndX'), num(line, 'EndY')] }; return [...r.a, ...r.b].every(Number.isFinite) ? r : { kind: 'other', construction }; }
  const circle = kid(g, 'Circle');
  if (circle) { const r = { kind: 'circle', construction, c: [num(circle, 'CenterX'), num(circle, 'CenterY')], r: num(circle, 'Radius') }; return [...r.c, r.r].every(Number.isFinite) && r.r > 0 ? r : { kind: 'other', construction }; }
  const arc = kid(g, 'ArcOfCircle');
  if (arc) {
    const c = [num(arc, 'CenterX'), num(arc, 'CenterY')], r = num(arc, 'Radius'), a0 = num(arc, 'StartAngle'), a1 = num(arc, 'EndAngle');
    const turn = arc.a.AngleXU === undefined ? 0 : num(arc, 'AngleXU'), flipped = Number(arc.a.NormalZ ?? 1) < 0;
    if (![...c, r, a0, a1, turn].every(Number.isFinite) || !(r > 0)) return { kind: 'other', construction };
    const at = (t) => { const a = turn + (flipped ? -t : t); return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]; };
    return { kind: 'arc', construction, c, r, s: at(a0), e: at(a1), flipped };
  }
  const point = kid(g, 'GeomPoint');
  if (point) { const r = { kind: 'point', construction, c: [num(point, 'X'), num(point, 'Y')] }; return r.c.every(Number.isFinite) ? r : { kind: 'other', construction }; }
  return { kind: 'other', construction };
}

const prop = (obj, name, tag) => kid(obj.props.get(name), tag);

export function mapSketch(obj, place = null) {
  const list = prop(obj, 'Geometry', 'GeometryList');
  if (!list) return null;
  const geos = kidsOf(list, 'Geometry').slice(0, MAX_ENTITIES).map(readGeometry);
  const src = sketchFrame(obj, place);
  const { ref, frame } = planeFor(src);
  // the sketch's (u, v) → this plane's (u, v): a turn and a shift in the plane
  const move = (p) => V.toPlane(frame, V.toWorld(src, p[0], p[1])).map(clean);
  const ux = V.dot(src.x, frame.x), uy = V.dot(src.x, frame.y);
  const quarter = Math.abs(uy) < 1e-9 ? 0 : Math.abs(ux) < 1e-9 ? 1 : null;   // 0: X stays across; 1: X turns upright
  const sk = S.newSketch();
  const facts = { curves: 0, curvesLeft: 0, relations: 0, relationsLeft: 0, external: 0, reference: 0, otherConstruction: 0 };
  const geo = geos.map((g) => {
    const o = { construction: g.construction };
    if (g.kind === 'line') {
      const a = move(g.a), b = move(g.b);
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-9) { facts.curvesLeft++; return null; }
      const r = S.addLine(sk, a, b, o); facts.curves++;
      return { type: 'line', id: r.id, pts: { 1: r.p1, 2: r.p2 } };
    }
    if (g.kind === 'circle') { const r = S.addCircle(sk, move(g.c), g.r, o); facts.curves++; return { type: 'circle', id: r.id, pts: { 3: r.c } }; }
    if (g.kind === 'arc') {
      // PartCraft's arcs run counter-clockwise from s to e; a flipped one runs the other way in the file
      const s = move(g.flipped ? g.e : g.s), e = move(g.flipped ? g.s : g.e);
      const r = S.addArc(sk, move(g.c), s, e, o); facts.curves++;
      return { type: 'arc', id: r.id, pts: g.flipped ? { 1: r.e, 2: r.s, 3: r.c } : { 1: r.s, 2: r.e, 3: r.c } };
    }
    if (g.kind === 'point') { const [x, y] = move(g.c); const id = S.addPoint(sk, x, y, o); facts.curves++; return { type: 'point', id, pts: { 1: id } }; }
    if (g.construction) facts.otherConstruction++; else facts.curvesLeft++;
    return null;
  });

  // ---- relations
  const axes = {};
  const axis = (which) => {   // the sketch's own X (0) or Y (1) axis as a fixed construction line, made when first used
    if (axes[which] !== undefined) return axes[which];
    const r = S.addLine(sk, move([0, 0]), move(which ? [0, 10] : [10, 0]), { construction: true });
    return (axes[which] = r.id);
  };
  let originId = null;
  const origin = () => {
    if (originId) return originId;
    const [x, y] = move([0, 0]);
    if (Math.hypot(x, y) < 1e-12) return (originId = S.ORIGIN);
    originId = S.addPoint(sk, x, y, { construction: true });
    return originId;
  };
  const fixed = [];   // relations the helpers above need
  const point = (g, pos) => {
    if (g === -1 && pos === 1) return origin();
    return g >= 0 ? geo[g]?.pts[pos] ?? null : null;
  };
  const curve = (g) => (g === -1 || g === -2 ? axis(g === -1 ? 0 : 1) : g >= 0 && geo[g] && geo[g].type !== 'point' ? geo[g].id : null);
  const kindOf = (id) => { const e = S.byId(sk, id); return e.type === 'line' ? 'L' : e.type === 'point' ? 'P' : 'R'; };
  const wanted = [];   // each: a list of [type, refs] that stand for one relation of the file
  const rels = kidsOf(prop(obj, 'Constraints', 'ConstraintList'), 'Constrain').slice(0, MAX_RELATIONS);
  for (const c of rels) {
    const i = (k, d = NONE) => (c.a[k] === undefined ? d : Number(c.a[k]));
    const type = i('Type', 0), F = i('First'), Fp = i('FirstPos', 0), G = i('Second'), Gp = i('SecondPos', 0), H = i('Third'), Hp = i('ThirdPos', 0);
    if (type === 0 || type === 15) continue;   // none; the helper relations that hold a spline's or a conic's handles
    if (c.a.IsActive === '0') continue;
    if (c.a.IsDriving === '0') { facts.reference++; continue; }
    if ([F, G, H].some((g) => g <= -3 && g !== NONE)) { facts.external++; facts.relationsLeft++; continue; }
    const out = [];
    const want = (t, refs) => { if (refs.every(Boolean)) out.push([t, refs]); };
    const P1 = Fp ? point(F, Fp) : null, P2 = Gp ? point(G, Gp) : null;
    const C1 = !Fp ? curve(F) : null, C2 = !Gp && G !== NONE ? curve(G) : null;
    if (type === 1) want('coincident', [P1, P2]);
    else if (type === 2 || type === 3) {
      if (quarter !== null) {
        const t = (type === 2) === (quarter === 0) ? 'horizontal' : 'vertical';
        if (C1 && G === NONE) want(t, [C1]); else want(t, [P1, P2]);
      }
    } else if (type === 4) want('parallel', [C1, C2]);
    else if (type === 10) want('perpendicular', [C1, C2]);
    else if (type === 12) want('equal', [C1, C2]);
    else if (type === 5) {
      const A = curve(F), B = curve(G);
      if (P1 && P2) want('coincident', [P1, P2]);
      else if (P1 && B) want('coincident', [P1, B]);
      if (A && B && !(kindOf(A) === 'L' && kindOf(B) === 'L')) want('tangent', [A, B]);
    } else if (type === 6) {
      if (C1 && G === NONE) want('distance', [C1]);
      else if (P1 && P2) want('distance', [P1, P2]);
      else if (P1 && C2) want('distance', [P1, C2]);
    } else if (type === 7 || type === 8) {
      if (quarter !== null) {
        const t = (type === 7) === (quarter === 0) ? 'hdistance' : 'vdistance';
        if (C1 && G === NONE) want(t, [C1]);
        else if (P1 && G === NONE) want(t, [origin(), P1]);
        else want(t, [P1, P2]);
      }
    } else if (type === 9) {
      if (C1 && C2) want('angle', [C1, C2]);
      else if (C1 && G === NONE) want('angle', [axis(0), C1]);
    } else if (type === 11) want('radius', [curve(F)]);
    else if (type === 18) want('diameter', [curve(F)]);
    else if (type === 13) want('coincident', [P1, curve(G)]);
    else if (type === 14) {
      if (Hp) {
        const mid = point(H, Hp), line = F === G && geo[F]?.type === 'line' ? geo[F].id : null;
        if (line) want('midpoint', [mid, line]);
      } else want('symmetric', [P1, P2, curve(H)]);
    }
    if (out.length) wanted.push(out); else facts.relationsLeft++;
  }
  for (const id of Object.values(axes)) fixed.push(['fix', [id]]);
  if (originId && originId !== S.ORIGIN) fixed.push(['fix', [originId]]);

  // keep what the solver takes without moving the drawing
  const size = Math.max(1, S.extent(sk));
  const points = sk.entities.filter((e) => e.type === 'point').map((e) => [e, e.x, e.y]);
  const radii = sk.entities.filter((e) => e.type === 'circle').map((e) => [e, e.r]);
  const held = () => {
    const probe = S.clone(sk);
    const r = solveSketch(probe);
    if (r.conflicts.length || r.redundant.length) return false;
    const at = new Map(probe.entities.map((e) => [e.id, e]));
    return points.every(([e, x, y]) => Math.hypot(at.get(e.id).x - x, at.get(e.id).y - y) <= 2e-5 * size) && radii.every(([e, r0]) => Math.abs(at.get(e.id).r - r0) <= 2e-5 * size);
  };
  const add = (list2) => {
    const before = sk.constraints.length, seq = sk.seq;
    try { for (const [t, refs] of list2) S.addConstraint(sk, t, refs); } catch { sk.constraints.length = before; sk.seq = seq; return null; }
    return () => { sk.constraints.length = before; sk.seq = seq; };
  };
  for (const f of fixed) add([f]);
  const started = Date.now();
  const undoAll = [];
  const all = [];
  for (const group of wanted) { const u = add(group); if (u) { all.push(group); undoAll.push(u); } else facts.relationsLeft++; }
  if (held()) facts.relations = all.length;
  else {
    for (let k = undoAll.length - 1; k >= 0; k--) undoAll[k]();
    // in blocks, halving a block that does not hold, so a large sketch stays quick
    const take = (block) => {
      if (!block.length) return;
      if (Date.now() - started > SOLVE_BUDGET_MS) { facts.relationsLeft += block.length; return; }
      const undo = [];
      let ok = true;
      for (const g of block) { const u = add(g); if (!u) { ok = false; break; } undo.push(u); }
      if (ok && held()) { facts.relations += block.length; return; }
      for (let k = undo.length - 1; k >= 0; k--) undo[k]();
      if (block.length === 1) { facts.relationsLeft++; return; }
      const h = block.length >> 1;
      take(block.slice(0, h)); take(block.slice(h));
    };
    take(all);
  }
  return { plane: ref, sketch: sk, frame, source: src, facts, geo };
}

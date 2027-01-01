/* SPDX-License-Identifier: Apache-2.0 */
/**
 * loft-section3.js — MW.1716: a flat closed loop of a 3D sketch as a loft section (DOM-free).
 *   loopOf(sk3, entities?)          the curves of one closed loop, in order → { ids } | { refusal }
 *   sectionOf3(sk3, entities?, opt) → { sk, frame, flatness, ids } | { refusal: { code, vars } }
 *                                     sk is a plane sketch in `frame` with the same curves (lines, arcs with their true centers,
 *                                     circles, splines and blends by their control points), so the loft treats it as any drawn section.
 *   loopAround(sk3, id)             the closed loop that holds a curve (a pick in the view) → ids | null
 *   flatLoop(sk3)                   the ids when the whole sketch is exactly one flat closed loop, else null
 *   chains3(sk3, ids)               the listed curves as guide rails, one per chain → { chains: [{ f(t), breaks, closed }] } | { refusal }
 */
import * as S3 from './sketch3d.js';
import * as R from './path-runs.js';
import { fitPlane } from './refgeom.js';
import { sectionCrossing } from './loft-cross.js';
import * as V from './vec.js';
import * as CRV from './nurbs/curve.js';

const TOL = 1e-6;   // mm per mm of size (at least 1 mm): the tolerance profileCurves closes loops with
const dist = (a, b) => V.len(V.sub(a, b));
const no = (code, vars = {}) => ({ refusal: { code, vars } });
const where = (p) => p.map((v) => +v.toFixed(3)).join(', ');

/** The curves (all, or those listed) made into exactly one closed loop. */
export function loopOf(sk, entities = null) {
  const all = R.describe(sk), want = entities ? new Set(entities) : null;
  if (want && [...want].some((id) => !all.some((c) => c.id === id))) return no('gone');
  const curves = all.filter((c) => (want ? want.has(c.id) : !c.construction)).map((c) => ({ ...c, construction: false }));
  if (!curves.length) return no('empty');
  const closed = curves.filter((c) => !c.ends.length), open = curves.filter((c) => c.ends.length);
  if (closed.length) {
    const rest = open.length ? R.checkPath(open).parts : 0;
    if (closed.length + rest > 1) return no('loops', { n: closed.length + rest });
    return { ids: [closed[0].id] };
  }
  const path = R.checkPath(open);
  if (path.branch) return no('branch', { at: where(path.branch) });
  const tol = 1e-6 * Math.max(1, ...open.flatMap((c) => c.ends.map((p) => V.len(p))));
  const ends = [];
  for (const c of open) for (const p of c.ends) {
    const n = ends.find((x) => dist(x.p, p) <= tol);
    if (n) n.n++; else ends.push({ p, n: 1 });
  }
  const loose = ends.filter((x) => x.n === 1);
  if (loose.length) {
    // the gap: the closest two loose ends
    let pair = null, near = Infinity;
    for (let i = 0; i < loose.length; i++) for (let j = i + 1; j < loose.length; j++) if (dist(loose[i].p, loose[j].p) < near) { near = dist(loose[i].p, loose[j].p); pair = [loose[i].p, loose[j].p]; }
    return no('open', { a: where(pair[0]), b: where(pair[1]) });
  }
  if (path.parts > 1) return no('loops', { n: path.parts });
  return { ids: R.orderIds({ ...sk, ...plain(sk) }, open.map((c) => c.id)) };
}
/** Construction flags off, so that a listed construction curve is ordered with the others. */
function plain(sk) {
  const off = (l) => (l || []).map((e) => ({ ...e, construction: false }));
  return { lines: off(sk.lines), ...(sk.splines ? { splines: off(sk.splines) } : {}), ...(sk.arcs ? { arcs: off(sk.arcs) } : {}), ...(sk.circles ? { circles: off(sk.circles) } : {}), ...(sk.blends ? { blends: off(sk.blends) } : {}), ...(sk.meets ? { meets: off(sk.meets) } : {}) };
}

/** Points that lie in the plane of the loop when it is flat: ends, spline control points, points round arcs and circles. */
function cloud(sk, ids) {
  const out = [];
  const pt = (id) => S3.xyz(S3.byId(sk, id));
  for (const id of ids) {
    const line = sk.lines.find((l) => l.id === id), spline = (sk.splines || []).find((c) => c.id === id);
    if (line) out.push(pt(line.a), pt(line.b));
    else if (spline) out.push(...spline.pts.map(pt));
    else if (S3.blendById(sk, id)) out.push(...S3.blendCurveOf(sk, id).cvs.map((p) => [p[0], p[1], p[2]]));   // MW.1734
    else {
      const curve = S3.curveNurbs(sk, id), pts = S3.curvePoints(curve, 8);
      out.push(...pts.map((p) => [p[0], p[1], p[2]]));
    }
  }
  return out;
}

/** How far the loop is out of its plane, as a person would say it: when one point alone is off, its distance from the plane of the rest. */
function deviation(pts, tol, fit) {
  const uniq = [];
  for (const p of pts) if (!uniq.some((q) => dist(p, q) <= tol)) uniq.push(p);
  if (uniq.length >= 4 && uniq.length <= 400) {
    // the plane of all the points but one; of several, the one nearest to square with an axis (the way planes are drawn)
    let best = null;
    for (let i = 0; i < uniq.length; i++) {
      const rest = uniq.filter((_, j) => j !== i), f = fitPlane(rest);
      if (!f || f.maxDist > tol) continue;
      const score = Math.max(...V.norm(f.n).map(Math.abs));
      if (!best || score > best.score + 1e-12) best = { score, d: Math.abs(V.dot(V.sub(uniq[i], f.o), f.n)) };
    }
    if (best) return best.d;
  }
  return fit.maxDist;
}

export function sectionOf3(sk3, entities = null, { toward = null } = {}) {
  const loop = loopOf(sk3, entities);
  if (loop.refusal) return loop;
  const ids = loop.ids;
  if (ids.some((id) => S3.meetById(sk3, id))) return no('meet');   // ORS4.25: an intersection curve has no points a drawn section could hold
  const pts = cloud(sk3, ids);
  let lo = [...pts[0]], hi = [...pts[0]];
  for (const p of pts) { lo = lo.map((v, k) => Math.min(v, p[k])); hi = hi.map((v, k) => Math.max(v, p[k])); }
  const size = dist(lo, hi), tol = TOL * Math.max(1, size);
  const fit = fitPlane(pts);
  if (!fit) return no('small');
  if (fit.maxDist > tol) return no('flat', { d: +deviation(pts, tol, fit).toFixed(4) });
  // the normal: toward the neighbor when there is one, else along its largest part
  let n = V.norm(fit.n);
  const big = [0, 1, 2].reduce((a, k) => (Math.abs(n[k]) > Math.abs(n[a]) + 1e-9 ? k : a), 2);
  const side = toward ? V.dot(n, toward) : 0;
  if (Math.abs(side) > 1e-9 ? side < 0 : n[big] < 0) n = V.mul(n, -1);
  const snap = n.map((v) => (Math.abs(v) < 1e-12 ? 0 : v));
  n = V.norm(snap);
  const xAxis = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const x = V.norm(V.sub(xAxis, V.mul(n, V.dot(xAxis, n)))), y = V.cross(n, x);
  const o = V.mul(n, V.dot(fit.o, n));   // the foot of the world origin, as a plane sketch has it
  const frame = { o, x, y, n };
  const uv = (p) => { const d = V.sub(p, o); return [V.dot(d, x), V.dot(d, y)]; };

  const entitiesOut = [], made = new Map();
  let np = 0;
  // points: one per 3D point id, or per place for the ends of arcs
  const point = (id) => {
    let pid = made.get(id);
    if (!pid) { const [u, v] = uv(S3.xyz(S3.byId(sk3, id))); pid = `p${++np}`; made.set(id, pid); entitiesOut.push({ id: pid, type: 'point', x: u, y: v }); }
    return pid;
  };
  // MW.1734: the point of the sketch at an end of a blend's curve, so the outline closes through shared points
  const endPoint = ({ curve, end }) => {
    const e = sk3.lines.find((l) => l.id === curve) || (sk3.arcs || []).find((c) => c.id === curve);
    if (e) return e[end];
    const s = sk3.splines.find((c) => c.id === curve);
    return end === 'a' ? s.pts[0] : s.pts.at(-1);
  };
  for (const id of ids) {
    const blend = S3.blendById(sk3, id);
    if (blend) {   // MW.1734: a control spline of the blend's own degree, or a line when it only joins the two ends
      const { cvs, deg } = S3.blendCurveOf(sk3, blend), p1 = point(endPoint(blend.from)), p2 = point(endPoint(blend.to));
      const inner = cvs.slice(1, -1).map((p) => { const [u, v] = uv([p[0], p[1], p[2]]), pid = `p${++np}`; entitiesOut.push({ id: pid, type: 'point', x: u, y: v }); return pid; });
      entitiesOut.push(deg === 1 ? { id, type: 'line', p1, p2 } : { id, type: 'spline', kind: 'control', pts: [p1, ...inner, p2], closed: false, deg });
      continue;
    }
    const line = sk3.lines.find((l) => l.id === id), spline = (sk3.splines || []).find((c) => c.id === id);
    if (line) { entitiesOut.push({ id, type: 'line', p1: point(line.a), p2: point(line.b) }); continue; }
    if (spline) { entitiesOut.push({ id, type: 'spline', kind: 'control', pts: spline.pts.map(point), closed: !!spline.closed, deg: S3.splineDegree(spline) }); continue; }
    const e = S3.curveById(sk3, id);
    if (!e.a) { entitiesOut.push({ id, type: 'circle', c: point(e.c), r: e.r }); continue; }
    const turn = V.dot(e.n, n) > 0;   // the plane sketch's arc runs counterclockwise from s to e
    entitiesOut.push({ id, type: 'arc', c: point(e.c), s: point(turn ? e.a : e.b), e: point(turn ? e.b : e.a) });
  }
  const sk = { seq: np + 1, entities: entitiesOut, constraints: [] };
  if (crosses(sk3, ids, uv, tol)) return no('cross');
  return { sk, frame, flatness: fit.maxDist, ids };
}

/** Does the outline cross itself? The sampled curves, looked at as sectionMark looks at a drawn section. */
function crosses(sk3, ids, uv, tol) {
  const lines = R.polylines3d(sk3);
  const paths = ids.map((id) => lines.find((l) => l.id === id)?.pts.map(uv)).filter((p) => p && p.length > 1);
  return !!sectionCrossing(paths, tol * 10);
}

/** The loop a picked curve belongs to (construction curves are walked with their own kind). */
export function loopAround(sk3, id) {
  const run = R.wholeChain(sk3, id);
  if (!run.ids.length || !run.closed) return null;
  return run.ids.length === 1 ? run.ids : R.orderIds({ ...sk3, ...plain(sk3) }, run.ids);
}

/** The curve ids when the whole sketch is exactly one flat closed loop, else null. */
export function flatLoop(sk3) {
  const s = sectionOf3(sk3);
  return s.refusal ? null : s.ids;
}

/** Curves of a 3D sketch as guide rails: every chain joined end to end as one curve on [0, 1] by length, breaks at the joints. */
export function chains3(sk, ids) {
  const want = new Set(ids), curves = R.describe(sk).filter((c) => want.has(c.id));
  if (curves.length < want.size) return no('gone');
  if (!curves.length) return no('empty');
  const open = curves.filter((c) => c.ends.length), path = R.checkPath(open);
  if (path.branch) return no('branch', { at: where(path.branch) });
  const segs = new Map(S3.pathSegments(sk, ids).map((s) => [s.id, s]));
  const order = R.orderIds({ ...sk, ...plain(sk) }, ids).map((id) => segs.get(id)).filter(Boolean);
  const tol = 1e-6 * Math.max(1, ...order.flatMap((s) => [V.len([...s.a].slice(0, 3)), V.len([...s.b].slice(0, 3))]));
  const p3 = (p) => [p[0], p[1], p[2]], near = (p, q) => dist(p3(p), p3(q)) <= tol;
  const groups = [];
  for (const s of order) {
    const g = groups[groups.length - 1];
    if (g && !s.closed && !g[0].s.closed) {
      // the chain's first piece may have to turn to meet the second
      if (g.length === 1 && !near(g[0].s.b, s.a) && !near(g[0].s.b, s.b) && (near(g[0].s.a, s.a) || near(g[0].s.a, s.b))) g[0].rev = true;
      const last = g[g.length - 1], tip = last.rev ? last.s.a : last.s.b;
      if (near(tip, s.a) || near(tip, s.b)) { g.push({ s, rev: !near(tip, s.a) }); continue; }
    }
    groups.push([{ s, rev: false }]);
  }
  const at = (s, u) => {
    if (!s.curve) return p3(V.add(p3(s.a), V.mul(V.sub(p3(s.b), p3(s.a)), u)));
    const [lo, hi] = CRV.domain(s.curve);
    return p3(CRV.point(s.curve, lo + (hi - lo) * u));
  };
  return { chains: groups.map((g) => {
    const lens = g.map(({ s }) => (s.curve ? CRV.arcLength(s.curve) : dist(p3(s.a), p3(s.b)))), total = lens.reduce((a, b) => a + b, 0);
    const ts = [0];
    for (const l of lens) ts.push(ts[ts.length - 1] + l / total);
    ts[ts.length - 1] = 1;
    const first = g[0].rev ? g[0].s.b : g[0].s.a, end = g[g.length - 1].rev ? g[g.length - 1].s.a : g[g.length - 1].s.b;
    const closed = !!g[0].s.closed || (g.length > 1 && near(first, end));
    const f = (t0) => {
      const t = closed ? ((t0 % 1) + 1) % 1 : Math.min(1, Math.max(0, t0));
      let k = 0;
      while (k < g.length - 1 && t > ts[k + 1]) k++;
      const u = (t - ts[k]) / (ts[k + 1] - ts[k]);
      return at(g[k].s, g[k].rev ? 1 - u : u);
    };
    return { f, breaks: ts.slice(1, -1), closed };
  }) };
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-fillet.js — the sketch Fillet between curves other than two lines (0.14 MW.197; DOM-free): lines, arcs, circles and
 * elliptical arcs. The corner of two lines stays in sketch.js (filletCorner).
 *
 * The round's centre is r from both curves. Line / arc / circle: each curve is offset both ways (a parallel line, a circle of
 * radius R + r or |R − r|) and the offsets are intersected (sketch-intersect.js). With an elliptical arc (its offset is not an
 * ellipse): walk its eccentric angle, step r along each normal, and bisect for where that point is r from the other curve.
 * A candidate is kept when both tangent points leave some of their curve (between its far end and the corner, or past a curve's
 * end when they stop short of each other) and the round runs on from one curve into the other without doubling back; the one
 * nearest the clicks wins. Trimmed curves share their new end points with the round's arc, as the two-line fillet does.
 */
import * as S from './sketch.js';
import * as CV from './sketch-curves.js';
import { intersect, normAng } from './sketch-intersect.js';
import { lineKeeps, roundKeeps } from './sketch-tools.js';
import { t as tr } from './i18n.js';

const TAU = 2 * Math.PI;
const err = (key) => new Error(tr('model.sketch_fillet.' + key));
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const cross = (a, b) => a[0] * b[1] - a[1] * b[0];

/** Can this curve be one side of a round? (A whole ellipse is refused with its own message by filletCurves.) */
export const filletable = (e) => !!e && !e.construction && (e.type === 'line' || e.type === 'arc' || e.type === 'circle' || e.type === 'ellipse');

/** The curves with an end at point `pointId` (by position), not construction: [{ e, key }] — splines and conics included. */
export function curvesAt(sk, pointId) {
  const at = S.pointXY(sk, pointId);
  if (!at) return [];
  const tol = 1e-6 * Math.max(1, S.extent(sk));
  const out = [];
  for (const e of sk.entities) {
    if (e.type === 'point' || e.construction) continue;
    const hit = S.endsOf(e).find((p) => dist(S.pointXY(sk, p), at) <= tol);
    if (hit !== undefined) out.push({ e, end: hit });
  }
  return out;
}

/** A curve as a function of its own parameter s (0 at its start, `span` at its end; round ones by angle). */
function geom(sk, e) {
  const P = (id) => S.pointXY(sk, id);
  if (e.type === 'line') {
    const a = P(e.p1), b = P(e.p2), d = sub(b, a), l2 = d[0] * d[0] + d[1] * d[1];
    return { kind: 'line', a, b, span: 1, keys: ['p1', 'p2'], point: (s) => [a[0] + d[0] * s, a[1] + d[1] * s], deriv: () => d,
      param: (p) => ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / (l2 || 1e-300) };
  }
  if (e.type === 'ellipse') {
    const { el, t0, sweep, full } = S.ellipseRange(sk, e);
    if (full) throw err('full_ellipse');
    const co = Math.cos(el.phi), si = Math.sin(el.phi);
    return { kind: 'ellipse', span: sweep, periodic: true, keys: ['s', 'e'], el, point: (s) => CV.ellipsePoint(el, t0 + s),
      deriv: (s) => { const u = -el.a * Math.sin(t0 + s), v = el.b * Math.cos(t0 + s); return [co * u - si * v, si * u + co * v]; },
      param: (p) => normAng(CV.ellipseAngle(el, p) - t0) };
  }
  const full = e.type === 'circle';
  const { c, r: R, a0, sweep } = full ? { c: P(e.c), r: e.r, a0: 0, sweep: TAU } : S.arcAngles(sk, e);
  return { kind: 'round', c, R, whole: full, span: sweep, periodic: true, keys: full ? null : ['s', 'e'],
    point: (s) => [c[0] + R * Math.cos(a0 + s), c[1] + R * Math.sin(a0 + s)], deriv: (s) => [-R * Math.sin(a0 + s), R * Math.cos(a0 + s)],
    param: (p) => normAng(Math.atan2(p[1] - c[1], p[0] - c[0]) - a0) };
}

/** What "distance from this line or circle" means: g(q), and the values of g that are r away from it. */
function field(g, r) {
  if (g.kind === 'line') {
    const d = sub(g.b, g.a), l = Math.hypot(...d) || 1e-300;
    return { g: (q) => cross(d, sub(q, g.a)) / l, targets: r ? [r, -r] : [0] };
  }
  return { g: (q) => dist(q, g.c), targets: r ? [g.R + r, Math.abs(g.R - r)] : [g.R] };
}

/** All s in one turn where f(s) = 0, by sampling and bisecting every sign change to the last bit. */
function roots(f, n = 2880) {
  const out = [];
  let s0 = 0, f0 = f(0);
  for (let i = 1; i <= n; i++) {
    const s1 = TAU * i / n, f1 = f(s1);
    if (f0 === 0) out.push(s0);
    else if (f1 !== 0 && (f0 < 0) !== (f1 < 0)) {
      let a = s0, b = s1, fa = f0;
      for (let it = 0; it < 80; it++) {
        const m = (a + b) / 2, fm = f(m);
        if (m === a || m === b) break;
        if ((fm < 0) === (fa < 0)) { a = m; fa = fm; } else b = m;
      }
      out.push((a + b) / 2);
    }
    s0 = s1; f0 = f1;
  }
  return out;
}

/** The point of line / circle g where the circle (C, r) touches it, or null when it does not. */
function touchOn(g, C, r, tol) {
  if (g.kind === 'line') { const T = g.point(g.param(C)); return Math.abs(dist(T, C) - r) <= tol ? T : null; }
  const d = dist(C, g.c);
  if (!(d > tol)) return null;
  const u = [(C[0] - g.c[0]) / d, (C[1] - g.c[1]) / d];
  const T = [1, -1].map((k) => [g.c[0] + k * g.R * u[0], g.c[1] + k * g.R * u[1]]).sort((p, q) => Math.abs(dist(p, C) - r) - Math.abs(dist(q, C) - r))[0];
  return Math.abs(dist(T, C) - r) <= tol ? T : null;
}

/** Offsets of a line or circle by r, both ways, as sketch-intersect.js curves. */
function offsets(g, r, tol) {
  if (g.kind === 'line') {
    const d = sub(g.b, g.a), l = Math.hypot(...d) || 1e-300, n = [-d[1] / l * r, d[0] / l * r];
    return [1, -1].map((k) => ({ kind: 'line', a: [g.a[0] + k * n[0], g.a[1] + k * n[1]], b: [g.b[0] + k * n[0], g.b[1] + k * n[1]] }));
  }
  return [g.R + r, Math.abs(g.R - r)].filter((R) => R > tol).map((R) => ({ kind: 'circle', c: g.c, r: R }));
}

/** Every circle of radius r touching both (extended) curves: [{ C, TA, TB }]. */
function candidates(A, B, r, tol) {
  const out = [];
  const add = (C, TA, TB) => { if (TA && TB && dist(TA, TB) > tol && !out.some((o) => dist(o.C, C) <= tol && dist(o.TA, TA) <= tol && dist(o.TB, TB) <= tol)) out.push({ C, TA, TB }); };
  if (A.kind === 'ellipse' || B.kind === 'ellipse') {
    const swap = B.kind === 'ellipse', E = swap ? B : A, O = swap ? A : B;
    const F = field(O, r);
    for (const side of [1, -1]) {
      const centre = (s) => { const p = E.point(s), d = E.deriv(s), l = Math.hypot(...d) || 1e-300; return [p[0] - side * r * d[1] / l, p[1] + side * r * d[0] / l]; };
      for (const target of F.targets) for (const s of roots((s) => F.g(centre(s)) - target)) {
        const C = centre(s), TE = E.point(s), TO = touchOn(O, C, r, tol);
        if (swap) add(C, TO, TE); else add(C, TE, TO);
      }
    }
    return out;
  }
  for (const oa of offsets(A, r, tol)) for (const ob of offsets(B, r, tol)) for (const x of intersect(oa, ob, { infA: true, infB: true })) add(x.p, touchOn(A, x.p, r, tol), touchOn(B, x.p, r, tol));
  return out;
}

/** Where the two curves, run on past their ends, cross. */
function crossingsOf(A, B) {
  if (A.kind === 'ellipse' || B.kind === 'ellipse') {
    const E = A.kind === 'ellipse' ? A : B, O = E === A ? B : A, F = field(O, 0);
    return roots((s) => F.g(E.point(s)) - F.targets[0]).map((s) => E.point(s));
  }
  const cv = (g) => (g.kind === 'line' ? { kind: 'line', a: g.a, b: g.b } : { kind: 'circle', c: g.c, r: g.R });
  return intersect(cv(A), cv(B), { infA: true, infB: true }).map((x) => x.p);
}

/** Which end of A gives way ('start' | 'end'), from the corner's parameter sx (or the nearest approach) and the click. */
function movedEnd(A, sx, click, tolS) {
  const sc = A.param(click);
  const interior = () => (sc < sx ? 'end' : 'start');
  if (!A.periodic) return sx <= tolS ? 'start' : sx >= 1 - tolS ? 'end' : interior();
  if (sx <= tolS || TAU - sx <= tolS) return 'start';
  if (Math.abs(sx - A.span) <= tolS) return 'end';
  if (sx > A.span) return sx - A.span < TAU - sx ? 'end' : 'start';
  return interior();
}

/** The parameter of A where it comes closest to the curve B (for curves that never cross). */
function nearestApproach(A, B) {
  const off = (p) => (B.kind === 'line' ? dist(p, B.point(Math.max(0, Math.min(1, B.param(p))))) : B.kind === 'round' ? Math.abs(dist(p, B.c) - B.R) : dist(p, B.point(B.param(p))));
  let best = 0, bd = Infinity;
  for (let i = 0; i <= 400; i++) { const s = A.span * i / 400, d = off(A.point(s)); if (d < bd) { bd = d; best = s; } }
  return best;
}

/** How far along A from its far (kept) end the parameter s is. */
const along = (A, moved, s) => { const v = moved === 'end' ? s : A.span - s; return A.periodic ? normAng(v) : v; };

/**
 * Round the corner between curves idA and idB with radius r. atA / atB are where they were clicked; `corner` (a position) when
 * the corner point itself was clicked. Two lines that meet go to filletCorner. → { arc, dropped }; throws with a plain message.
 */
export function filletCurves(sk, idA, idB, r, { atA = null, atB = null, corner = null } = {}) {
  if (!(r > 0)) throw new Error(tr('model.sketch.fillet_radius_zero'));
  if (idA === idB) throw err('same_curve');
  const ents = [S.byId(sk, idA), S.byId(sk, idB)];
  if (!ents.every(filletable)) throw err('kind');
  if (ents.every((e) => e.type === 'ellipse')) throw err('two_ellipses');
  const scale = Math.max(1, S.extent(sk)), tol = 1e-7 * scale;
  const G = ents.map((e) => geom(sk, e));
  const mid = (g) => g.point(g.span / 2);
  const click = [corner || atA || mid(G[0]), corner || atB || mid(G[1])];
  const score = (p, q) => dist(p, click[0]) + dist(q, click[1]);

  // the corner: an end the two share, else where they would cross
  const endsXY = (e) => S.endsOf(e).map((p) => S.pointXY(sk, p));
  const shared = endsXY(ents[0]).filter((p) => endsXY(ents[1]).some((q) => dist(p, q) <= 1e-6 * scale));
  const nearest = (list) => list.slice().sort((p, q) => score(p, p) - score(q, q))[0] || null;
  const X = nearest(shared) || nearest(crossingsOf(G[0], G[1]));
  if (shared.length) {
    if (ents.every((e) => e.type === 'line')) {
      const at = curvesAt(sk, S.endsOf(ents[0]).find((p) => dist(S.pointXY(sk, p), X) <= 1e-6 * scale));
      return { arc: S.filletCorner(sk, at.find((c) => c.e.id === idA).end, r).arc, dropped: 0 };
    }
    const [dA, dB] = G.map((g) => g.deriv(g.param(X)));
    if (Math.abs(cross(dA, dB)) <= 1e-7 * Math.hypot(...dA) * Math.hypot(...dB)) throw err('smooth');
  }

  const moved = G.map((g, i) => {
    if (g.whole) return null;
    const sx = X ? g.param(X) : nearestApproach(g, G[1 - i]);
    return movedEnd(g, sx, click[i], tol / (Math.hypot(...g.deriv(sx)) || 1));
  });
  const all = candidates(G[0], G[1], r, tol);
  if (!all.length) throw err('no_round');
  const good = [];
  for (const c of all) {
    const turn = [null, null];
    let ok = true;
    [c.TA, c.TB].forEach((T, i) => {
      const g = G[i];
      if (!ok || g.whole) return;
      const s = g.param(T), tolS = tol / (Math.hypot(...g.deriv(s)) || 1), u = along(g, moved[i], s);
      const most = X ? along(g, moved[i], g.param(X)) + tolS : g.periodic ? g.span + (TAU - g.span) / 2 : Infinity;
      if (!(u > tolS && u <= most)) { ok = false; return; }
      const d = g.deriv(s), k = moved[i] === 'end' ? 1 : -1;
      turn[i] = Math.sign(cross(sub(T, c.C), [k * d[0], k * d[1]]));
    });
    if (!ok) continue;
    // sense > 0: counter-clockwise from the first tangent point to the second
    let sense = turn[0] ?? (turn[1] === null ? null : -turn[1]);
    if (turn[0] !== null && turn[1] !== null && turn[1] !== -turn[0]) continue;
    if (sense === null) sense = cross(sub(c.TA, c.C), sub(c.TB, c.C)) >= 0 ? 1 : -1;
    good.push({ ...c, sense });
  }
  if (!good.length) throw err('too_big');
  const best = good.sort((p, q) => score(p.TA, p.TB) - score(q.TA, q.TB))[0];
  return build(sk, ents, G, moved, best, r);
}

/** Trim or extend the curves to the tangent points and add the round with its relations and radius. */
function build(sk, ents, G, moved, { C, TA, TB, sense }, r) {
  const T = [TA, TB];
  const keys = G.map((g, i) => (g.whole ? null : g.keys[moved[i] === 'start' ? 0 : 1]));
  const old = ents.map((e, i) => (keys[i] ? e[keys[i]] : null));
  // relations that were about the whole length of a curve, or about the end that moves, cannot hold on what is left
  const before = new Set(sk.constraints.map((c) => c.id));
  ents.forEach((e, i) => {
    if (!keys[i]) return;
    const keep = (c) => {
      if (c.refs.includes(old[i])) return true;
      if (e.type === 'line') return lineKeeps(sk, c);
      if (e.type === 'arc') return roundKeeps(c);
      if (['major', 'minor', 'concentric', 'coincident', 'eminor'].includes(c.type)) return true;
      if (c.type !== 'tangent') return false;
      const meet = S.endMeet(sk, e, S.byId(sk, c.refs.find((q) => q !== e.id)));
      return !meet || meet[0] !== old[i];
    };
    S.removeConstraints(sk, sk.constraints.filter((c) => c.refs.includes(e.id) && !keep(c)).map((c) => c.id));
  });
  const dropped = before.size - sk.constraints.length;
  const pid = ents.map((e, i) => {
    if (!keys[i]) return S.addPoint(sk, ...T[i]);   // a whole circle stays whole: the round just ends on it
    let id = e[keys[i]];
    if (sk.entities.some((o) => o.type !== 'point' && o.id !== e.id && S.pointsOf(o).includes(id))) { id = S.addPoint(sk, ...T[i]); e[keys[i]] = id; }
    else {
      S.removeConstraints(sk, sk.constraints.filter((c) => c.refs.includes(id)).map((c) => c.id));   // they were about the corner
      const p = S.byId(sk, id); p.x = T[i][0]; p.y = T[i][1];
    }
    return id;
  });
  const centre = S.addPoint(sk, ...C);
  const arc = { id: S.newId(sk, 'arc'), type: 'arc', c: centre, s: sense > 0 ? pid[0] : pid[1], e: sense > 0 ? pid[1] : pid[0] };
  sk.entities.push(arc);
  ents.forEach((e, i) => {
    if (!keys[i]) S.addConstraint(sk, 'coincident', [pid[i], e.id]);
    S.addConstraint(sk, 'tangent', [e.id, arc.id]);
  });
  S.addConstraint(sk, 'radius', [arc.id], r);
  return { arc: arc.id, dropped };
}

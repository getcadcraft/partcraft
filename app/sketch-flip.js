/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — no words for people here. */
/**
 * sketch-flip.js: Flip curve (MW.653; DOM-free). A selected arc or spline bulges to the other side of the chord between its
 * ends. The ends do not move, so whatever joins them stays joined.
 *   arc     the centre is mirrored across the chord (same radius) and the two ends change roles, because an arc runs
 *           counter-clockwise from s to e. A centre point that another entity also uses is left where it is: the arc gets
 *           its own.
 *   spline  the points between the ends (fit or control points) are mirrored across the chord, and so are the end angles of
 *           a fit spline.
 *
 *   flipCurves(sk, ids) → { flipped: [ids], skipped: [{ id, why: 'closed' | 'straight' | 'copy' | 'kind' }],
 *                           dropped: [constraints] }   mutates sk
 * A relation or dimension that held before and cannot hold after (tangency at an end, a dimension to the old centre) is
 * removed and returned in `dropped`, so the solver does not move the ends to meet it. One that only changed sides (the
 * side it remembers in `sign`) is kept.
 */
import * as S from './sketch.js';
import * as LK from './sketch-link.js';

const HOLDS = 1e-7;

/** The reflection of p across the line through a with unit direction d. */
function mirror(p, a, d) {
  const x = p[0] - a[0], y = p[1] - a[1], along = x * d[0] + y * d[1];
  return [a[0] + 2 * along * d[0] - x, a[1] + 2 * along * d[1] - y];
}

/** The largest residual of each relation or dimension, as the sketch is now. */
function misses(sk) {
  const out = new Map();
  for (const r of S.equations(sk, [], new Map())) {
    let v;
    try { v = Math.abs(r.f()); } catch { v = Infinity; }
    out.set(r.cid, Math.max(out.get(r.cid) || 0, Number.isFinite(v) ? v : Infinity));
  }
  return out;
}

/** The point to move: pid itself, or a new point at its place when another entity uses pid too. */
function ownPoint(sk, e, pid) {
  if (!sk.entities.some((x) => x !== e && x.type !== 'point' && S.pointsOf(x).includes(pid))) return pid;
  const [x, y] = S.pointXY(sk, pid);
  return S.addPoint(sk, x, y, { construction: S.byId(sk, pid).construction });
}

function flipOne(sk, e) {
  const [ia, ib] = e.type === 'arc' ? [e.s, e.e] : [e.pts[0], e.pts[e.pts.length - 1]];
  const a = S.pointXY(sk, ia), b = S.pointXY(sk, ib), len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (!(len > 0)) return 'closed';
  const d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  const off = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-9 * Math.max(1, len);
  const move = (p, q) => { p.x = q[0]; p.y = q[1]; };
  if (e.type === 'arc') {
    const c = S.pointXY(sk, e.c), to = mirror(c, a, d);
    if (off(c, to)) { e.c = ownPoint(sk, e, e.c); move(S.byId(sk, e.c), to); }   // a half circle keeps its centre
    [e.s, e.e] = [e.e, e.s];
    return null;
  }
  const inner = e.pts.slice(1, -1).map((id) => S.pointXY(sk, id));
  const angled = e.kind === 'fit' && (Number.isFinite(e.a0) || Number.isFinite(e.a1));
  const theta = Math.atan2(d[1], d[0]), turned = (ang) => Math.atan2(Math.sin(2 * theta - ang), Math.cos(2 * theta - ang));
  if (!inner.some((p) => off(p, mirror(p, a, d))) && !(angled && ['a0', 'a1'].some((k) => Number.isFinite(e[k]) && Math.abs(Math.sin(e[k] - theta)) > 1e-9))) return 'straight';
  for (let i = 1; i < e.pts.length - 1; i++) {
    const p = S.pointXY(sk, e.pts[i]), to = mirror(p, a, d);
    if (!off(p, to)) continue;
    e.pts[i] = ownPoint(sk, e, e.pts[i]);
    move(S.byId(sk, e.pts[i]), to);
  }
  if (e.kind === 'fit') for (const k of ['a0', 'a1']) if (Number.isFinite(e[k])) e[k] = turned(e[k]);
  return null;
}

export function flipCurves(sk, ids) {
  const out = { flipped: [], skipped: [], dropped: [] };
  const linked = LK.copies(sk);
  const before = misses(sk);
  for (const id of ids) {
    const e = sk.entities.find((x) => x.id === id);
    if (!e || (e.type !== 'arc' && e.type !== 'spline')) { out.skipped.push({ id, why: 'kind' }); continue; }
    const why = linked.has(id) ? 'copy' : e.type === 'spline' && e.closed ? 'closed' : flipOne(sk, e);
    if (why) out.skipped.push({ id, why }); else out.flipped.push(id);
  }
  if (!out.flipped.length) return out;
  const broken = () => { const now = misses(sk); return sk.constraints.filter((c) => (now.get(c.id) || 0) > HOLDS && (before.get(c.id) || 0) <= HOLDS); };
  for (const c of broken()) {
    if (c.sign === undefined) continue;
    const was = c.sign;
    c.sign = -was;
    if (broken().includes(c)) c.sign = was;
  }
  out.dropped = broken();
  const gone = new Set(out.dropped.map((c) => c.id));
  if (gone.size) S.removeConstraints(sk, [...gone]);
  return out;
}

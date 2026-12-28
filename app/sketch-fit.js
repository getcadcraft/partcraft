/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-fit.js — 0.16 MW.1497: Fit to lines and arcs. A chain of short lines and arcs, or a spline (conic, ellipse), becomes
 * the fewest lines and arcs that stay within a distance. DOM-free.
 *
 *   plan(sk, ids, tol, { locked })  → { chains: [{ items, closed, pieces, far, skip }], from, to, far, sig }
 *   apply(sk, plan)                 → { from, to, far, made: [ids], dropped }
 *
 * A chain is cut where it turns more than 15 degrees. A run that is smooth (every join within 1 degree) keeps the direction of
 * the old curve where new pieces meet (line, arc, or two arcs); a run of short pieces with kinks gets the fewest lines and arcs
 * through its own ends. The ends of an open chain do not move; a closed chain stays closed.
 */
import * as S from './sketch.js';
import * as SP from './sketch-spline.js';
import * as TL from './sketch-tools.js';
import { t as tr } from './i18n.js';

const TAU = 2 * Math.PI, DEG = Math.PI / 180;
export const CORNER = 15 * DEG, SMOOTH = 1 * DEG;
const MAX_SAMPLES = 6000, MAX_BREAKS = 700;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];
const unit = (v) => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l]; };
const angle = (u, v) => Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]));
const norm = (a) => ((a % TAU) + TAU) % TAU;
const err = (key, p) => new Error(tr(key, p));
const CURVES = new Set(['line', 'arc', 'spline', 'conic', 'ellipse']);
const FREE = new Set(['spline', 'conic', 'ellipse']);

// ---------------------------------------------------------------- the chain as points

/** Points of one curve along its own direction: { p, t (unit direction), br (a piece may end here) }. */
function sample(sk, e) {
  const out = [];
  if (e.type === 'line') {
    const a = S.pointXY(sk, e.p1), b = S.pointXY(sk, e.p2), t = unit(sub(b, a));
    for (let i = 0; i <= 4; i++) out.push({ p: add(a, sub(b, a), i / 4), t, br: i === 0 || i === 4 });
  } else if (e.type === 'arc') {
    const { c, r, a0, sweep } = S.arcAngles(sk, e), n = Math.max(4, Math.ceil(sweep / (3 * DEG)));
    for (let i = 0; i <= n; i++) {
      const a = a0 + sweep * i / n;
      out.push({ p: [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)], t: [-Math.sin(a), Math.cos(a)], br: i === 0 || i === n });
    }
  } else {
    const bs = S.curveBS(sk, e), [lo, hi] = SP.domain(bs);
    const spans = e.type === 'spline' ? Math.max(1, e.pts.length - (e.closed ? 0 : 1)) : 8;
    const n = Math.min(MAX_BREAKS - 1, Math.max(64, spans * 24));
    for (let i = 0; i <= n; i++) {
      const u = lo + (hi - lo) * i / n, d = SP.derivsAt(bs, u, 1);
      out.push({ p: d[0], t: unit(d[1]), br: true });
      if (i < n) { const m = SP.derivsAt(bs, lo + (hi - lo) * (i + 0.5) / n, 1); out.push({ p: m[0], t: unit(m[1]), br: false }); }
    }
  }
  return out;
}

const reversed = (list) => list.slice().reverse().map((s) => ({ p: s.p, t: [-s.t[0], -s.t[1]], br: s.br }));

/** The chain's points in order, one per place, with `turn` (the bend between the curves that meet there). */
function walk(sk, chain) {
  const pts = [];
  for (const it of chain.items) {
    let list = sample(sk, S.byId(sk, it.id));
    if (!it.fwd) list = reversed(list);
    if (pts.length) {
      const last = pts[pts.length - 1];
      last.turn = angle(last.t, list[0].t); last.out = list[0].t; last.br = true;
      list = list.slice(1);
    }
    for (const s of list) pts.push({ ...s, turn: 0, out: s.t });
    if (pts.length > MAX_SAMPLES) throw err('model.sketch_edit.fit_many');
  }
  if (chain.closed && pts.length > 2) {   // the last point is the first again
    const last = pts.pop(), first = pts[0];
    first.turn = angle(last.t, first.t); first.out = first.t; first.t = last.t; first.br = true;
  }
  return pts;
}

// ---------------------------------------------------------------- one piece

function segDist(p, a, b) {
  const d = sub(b, a), l2 = d[0] * d[0] + d[1] * d[1];
  const f = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / l2)) : 0;
  return dist(p, add(a, d, f));
}

function lineDev(run, tol) {
  const a = run[0].p, b = run[run.length - 1].p;
  if (!(dist(a, b) > tol)) return null;
  let far = 0, along = 0;
  const d = unit(sub(b, a));
  for (const s of run) {
    far = Math.max(far, segDist(s.p, a, b));
    if (far > tol) return null;
    const w = (s.p[0] - a[0]) * d[0] + (s.p[1] - a[1]) * d[1];
    if (w < along - tol) return null;   // the run doubles back
    along = Math.max(along, w);
  }
  return { kind: 'line', a, b, far };
}

/** The arc from the run's first point to its last about c, when the run goes round it one way and stays within tol. */
function arcAbout(run, c, tol) {
  const a = run[0].p, b = run[run.length - 1].p, r = dist(a, c);
  let far = 0, turned = 0, way = 0, prev = Math.atan2(a[1] - c[1], a[0] - c[0]);
  const slack = 2 * tol / Math.max(r, tol);
  for (let i = 1; i < run.length; i++) {
    const p = run[i].p;
    far = Math.max(far, Math.abs(dist(p, c) - r));
    if (far > tol) return null;
    const now = Math.atan2(p[1] - c[1], p[0] - c[0]);
    let d = now - prev;
    while (d > Math.PI) d -= TAU;
    while (d < -Math.PI) d += TAU;
    prev = now; turned += d;
    if (!way && Math.abs(turned) > slack) way = Math.sign(turned);
    if (way && d * way < -slack) return null;
  }
  if (!way || Math.abs(turned) >= TAU - 1e-6) return null;
  return { kind: 'arc', a, b, c, r, ccw: way > 0, far };
}

/** The best arc with both ends fixed: its centre lies on the chord's bisector; the farthest point is made as near as can be. */
function arcFree(run, tol, size) {
  const a = run[0].p, b = run[run.length - 1].p, L = dist(a, b);
  if (run.length < 3 || !(L > tol)) return null;
  const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
  let num = 0, den = 0;
  for (const s of run) {
    const q = sub(s.p, m), v = q[0] * n[0] + q[1] * n[1], w = q[0] * q[0] + q[1] * q[1] - L * L / 4;
    num += v * w; den += v * v;
  }
  if (!(den > 0)) return null;
  const h0 = num / (2 * den);
  if (!Number.isFinite(h0) || Math.abs(h0) > 1e5 * size) return null;
  const worst = (h) => { const c = add(m, n, h), r = dist(a, c); let w = 0; for (const s of run) w = Math.max(w, Math.abs(dist(s.p, c) - r)); return w; };
  // ternary search round the least-squares centre
  let step = 0.02 * (Math.abs(h0) + L), lo = h0 - step, hi = h0 + step;
  for (let i = 0; i < 40; i++) { const x = lo + (hi - lo) / 3, y = hi - (hi - lo) / 3; if (worst(x) <= worst(y)) hi = y; else lo = x; }
  const h = (lo + hi) / 2;
  return arcAbout(run, add(m, n, worst(h) <= worst(h0) ? h : h0), tol);
}

/** The arc that leaves p along t and reaches q: centre, direction and the direction it arrives with. */
function tangentArc(p, t, q) {
  const n = [-t[1], t[0]], v = sub(q, p), d = n[0] * v[0] + n[1] * v[1], l2 = v[0] * v[0] + v[1] * v[1];
  if (Math.abs(d) < 1e-9 * l2 / Math.sqrt(l2 || 1)) return null;
  const k = l2 / (2 * d), c = add(p, n, k), ccw = k > 0, u = unit(sub(q, c));
  return { c, r: Math.abs(k), ccw, end: ccw ? [-u[1], u[0]] : [u[1], -u[0]] };
}

/** One or two pieces from the run's first point to its last that leave and arrive along the old curve's directions. */
function smoothPiece(run, tol, size) {
  const first = run[0], last = run[run.length - 1], a = first.p, b = last.p, t0 = first.out, t1 = last.t;
  const chord = unit(sub(b, a));
  if (angle(t0, chord) <= SMOOTH && angle(t1, chord) <= SMOOTH) { const l = lineDev(run, tol); if (l) return [l]; }
  const one = tangentArc(a, t0, b);
  if (one && one.r < 1e5 * size && angle(one.end, t1) <= SMOOTH) {
    const g = arcAbout(run, one.c, tol);
    if (g && g.ccw === one.ccw) return [g];
  }
  // two arcs of equal tangent length
  const v = sub(b, a), s = [t0[0] + t1[0], t0[1] + t1[1]], vv = v[0] * v[0] + v[1] * v[1];
  const vs = v[0] * s[0] + v[1] * s[1], k = 2 * (1 - (t0[0] * t1[0] + t0[1] * t1[1]));
  let d;
  if (k > 1e-12) d = (-vs + Math.sqrt(vs * vs + k * vv)) / k;
  else { const w = v[0] * t1[0] + v[1] * t1[1]; if (!(w > 0)) return null; d = vv / (4 * w); }
  if (!(d > 0)) return null;
  const j = [(a[0] + b[0] + d * (t0[0] - t1[0])) / 2, (a[1] + b[1] + d * (t0[1] - t1[1])) / 2];
  const g0 = tangentArc(a, t0, j), g1 = tangentArc(b, [-t1[0], -t1[1]], j);
  if (!g0 || !g1 || g0.r > 1e5 * size || g1.r > 1e5 * size) return null;
  const pieces = [
    { kind: 'arc', a, b: j, c: g0.c, r: g0.r, ccw: g0.ccw, far: 0 },
    { kind: 'arc', a: j, b, c: g1.c, r: g1.r, ccw: !g1.ccw, far: 0 },
  ];
  let far = 0;
  for (const p of run) { far = Math.max(far, Math.min(...pieces.map((g) => pieceDist(g, p.p)))); if (far > tol) return null; }
  for (const g of pieces) g.far = far;
  return pieces;
}

/** Distance of p from a line or arc piece (or a circle). */
function pieceDist(g, p) {
  if (g.kind === 'line') return segDist(p, g.a, g.b);
  if (g.kind === 'circle') return Math.abs(dist(p, g.c) - g.r);
  const [s, e] = g.ccw ? [g.a, g.b] : [g.b, g.a];
  const a0 = Math.atan2(s[1] - g.c[1], s[0] - g.c[0]), sweep = norm(Math.atan2(e[1] - g.c[1], e[0] - g.c[0]) - a0);
  const at = norm(Math.atan2(p[1] - g.c[1], p[0] - g.c[0]) - a0);
  return at <= sweep ? Math.abs(dist(p, g.c) - g.r) : Math.min(dist(p, s), dist(p, e));
}

export function piecePoints(g, n = 24) {
  if (g.kind === 'line') return Array.from({ length: n + 1 }, (_, i) => add(g.a, sub(g.b, g.a), i / n));
  if (g.kind === 'circle') return Array.from({ length: 4 * n + 1 }, (_, i) => [g.c[0] + g.r * Math.cos(TAU * i / (4 * n)), g.c[1] + g.r * Math.sin(TAU * i / (4 * n))]);
  const a0 = Math.atan2(g.a[1] - g.c[1], g.a[0] - g.c[0]), a1 = Math.atan2(g.b[1] - g.c[1], g.b[0] - g.c[0]);
  const sweep = g.ccw ? norm(a1 - a0) : -norm(a0 - a1);
  return Array.from({ length: n + 1 }, (_, i) => [g.c[0] + g.r * Math.cos(a0 + sweep * i / n), g.c[1] + g.r * Math.sin(a0 + sweep * i / n)]);
}

// ---------------------------------------------------------------- the fewest pieces through a run

/** Fewest pieces (then the closest) from run[0] to run[end] through the places where a piece may end. */
function fewest(run, smooth, tol, size, cache, offset, ring) {
  const breaks = [];
  for (let i = 0; i < run.length; i++) if (i === 0 || i === run.length - 1 || run[i].br) breaks.push(i);
  if (breaks.length > MAX_BREAKS) throw err('model.sketch_edit.fit_many');
  const best = new Array(breaks.length).fill(null);
  best[0] = { n: 0, q: 0, from: -1, g: null };
  for (let x = 0; x < breaks.length - 1; x++) {
    if (!best[x]) continue;
    let misses = 0;
    for (let y = x + 1; y < breaks.length && misses < 12; y++) {
      const i = breaks[x], j = breaks[y];
      const key = ring ? ((i + offset) % ring) + ':' + (j - i) : null;
      let got = key ? cache.get(key) : undefined;
      if (got === undefined) {
        const part = run.slice(i, j + 1);
        if (smooth) got = smoothPiece(part, tol, size);
        else { const l = lineDev(part, tol); const a = l ? null : arcFree(part, tol, size); got = l ? [l] : a ? [a] : null; }
        if (key) cache.set(key, got);
      }
      if (!got) { misses++; continue; }
      misses = 0;
      const n = best[x].n + got.length, q = best[x].q + got[0].far * got[0].far * (j - i);
      if (!best[y] || n < best[y].n || (n === best[y].n && q < best[y].q)) best[y] = { n, q, from: x, g: got };
    }
  }
  if (!best[breaks.length - 1]) return null;
  const out = [];
  for (let y = breaks.length - 1; y > 0; y = best[y].from) out.unshift(...best[y].g);
  return { pieces: out, n: best[breaks.length - 1].n, q: best[breaks.length - 1].q };
}

/** A circle through a closed smooth run: least squares centre, the radius half way between the nearest and farthest point. */
function wholeCircle(run, tol) {
  const n = run.length;
  if (n < 8) return null;
  let mx = 0, my = 0;
  for (const s of run) { mx += s.p[0] / n; my += s.p[1] / n; }
  let suu = 0, svv = 0, suv = 0, suuu = 0, svvv = 0, suvv = 0, svuu = 0;
  for (const s of run) {
    const u = s.p[0] - mx, v = s.p[1] - my;
    suu += u * u; svv += v * v; suv += u * v; suuu += u * u * u; svvv += v * v * v; suvv += u * v * v; svuu += v * u * u;
  }
  const det = suu * svv - suv * suv;
  if (!(Math.abs(det) > 1e-18)) return null;
  const r1 = (suuu + suvv) / 2, r2 = (svvv + svuu) / 2;
  const c = [mx + (r1 * svv - r2 * suv) / det, my + (r2 * suu - r1 * suv) / det];
  const d = run.map((s) => dist(s.p, c)), lo = Math.min(...d), hi = Math.max(...d), r = (lo + hi) / 2;
  if ((hi - lo) / 2 > tol) return null;
  let turned = 0;
  for (let i = 0; i < n; i++) {
    const a = sub(run[i].p, c), b = sub(run[(i + 1) % n].p, c);
    turned += Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]);
  }
  return Math.abs(Math.abs(turned) - TAU) < 1e-3 ? { kind: 'circle', c, r, far: (hi - lo) / 2 } : null;
}

function fitChain(pts, closed, tol, size) {
  const n = pts.length;
  const corners = [];
  for (let i = 0; i < n; i++) if ((closed || (i > 0 && i < n - 1)) && pts[i].turn > CORNER) corners.push(i);
  const isSmooth = (run) => run.slice(1, -1).every((s) => s.turn <= SMOOTH);
  const solve = (run, cache = new Map(), offset = 0, ring = 0) => {
    const got = fewest(run, isSmooth(run), tol, size, cache, offset, ring);
    if (!got) throw err('model.sketch_edit.fit_none');
    return got;
  };
  if (!closed) {
    const cuts = [0, ...corners, n - 1], out = [];
    for (let i = 1; i < cuts.length; i++) out.push(...solve(pts.slice(cuts[i - 1], cuts[i] + 1)).pieces);
    return out;
  }
  const loopFrom = (s, len) => Array.from({ length: len + 1 }, (_, i) => pts[(s + i) % n]);
  if (corners.length) {
    const out = [];
    corners.forEach((s, i) => {
      const e = corners[(i + 1) % corners.length];
      out.push(...solve(loopFrom(s, ((e - s + n - 1) % n) + 1)).pieces);
    });
    return out;
  }
  const circle = wholeCircle(pts, tol);
  if (circle) return [circle];
  // no corner to start at: try several places and keep the best
  const breaks = pts.map((s, i) => (s.br ? i : -1)).filter((i) => i >= 0);
  const tries = Math.min(breaks.length, breaks.length <= 100 ? breaks.length : 8);
  const smooth = pts.every((s) => s.turn <= SMOOTH), cache = new Map();
  let best = null;
  for (let k = 0; k < tries; k++) {
    const s = breaks[Math.floor(k * breaks.length / tries)];
    const got = fewest(loopFrom(s, n), smooth, tol, size, cache, s, n);
    if (got && (!best || got.n < best.n || (got.n === best.n && got.q < best.q - 1e-15))) best = got;
  }
  if (!best) throw err('model.sketch_edit.fit_none');
  return best.pieces;
}

/** The largest distance between the old chain and the new pieces, both ways. */
function farthest(pts, closed, pieces) {
  let far = 0;
  for (const s of pts) far = Math.max(far, Math.min(...pieces.map((g) => pieceDist(g, s.p))));
  const n = pts.length, last = closed ? n : n - 1;
  for (const g of pieces) for (const q of piecePoints(g, 12)) {
    let near = Infinity;
    for (let i = 0; i < last && near > far; i++) near = Math.min(near, segDist(q, pts[i].p, pts[(i + 1) % n].p));
    if (near > far && Number.isFinite(near)) far = near;
  }
  return far;
}

// ---------------------------------------------------------------- the plan and the change

/** Changes when anything the plan was made from changes. */
export function signature(sk, ids) {
  return JSON.stringify(ids.map((id) => { const e = S.byId(sk, id); return e ? [e, S.pointsOf(e).map((p) => S.pointXY(sk, p))] : id; }));
}

export function plan(sk, ids, tol, { locked = new Set() } = {}) {
  if (!(tol > 0) || !Number.isFinite(tol)) throw err('model.sketch_edit.doubles_tol');
  const picked = [...ids].map((id) => S.byId(sk, id)).filter((e) => e && CURVES.has(e.type) && !e.endless);
  if (!picked.length) throw err('model.sketch_edit.fit_pick');
  const size = Math.max(1, S.extent(sk));
  const done = new Set(), chains = [];
  let from = 0, to = 0, far = 0;
  const held = [];
  for (const e of picked) {
    if (done.has(e.id)) continue;
    const chain = TL.chainOf(sk, e.id);
    for (const it of chain.items) done.add(it.id);
    const curves = chain.items.map((it) => S.byId(sk, it.id));
    const free = curves.some((c) => FREE.has(c.type));
    const closed = chain.closed;
    const pts = walk(sk, chain);
    const pieces = fitChain(pts, closed, tol, size);
    const gain = free || pieces.length < curves.length;
    from += curves.length;
    to += gain ? pieces.length : curves.length;
    if (!gain) continue;
    // a curve something else uses can only be replaced one for one
    if (!(curves.length === 1 && pieces.length === 1)) held.push(...curves.filter((c) => locked.has(c.id)).map((c) => c.id));
    const d = farthest(pts, closed, pieces);
    far = Math.max(far, d);
    chains.push({ items: chain.items.map((it) => ({ ...it })), closed, pieces, far: d });
  }
  if (held.length) throw Object.assign(err('model.sketch_edit.fit_used', { n: held.length }), { ids: held });
  return { chains, from, to, far, sig: signature(sk, [...done]), ids: [...done] };
}

export function apply(sk, p) {
  if (signature(sk, p.ids) !== p.sig) throw err('model.sketch_edit.fit_changed');
  const made = [], before = sk.constraints.length;
  for (const chain of p.chains) {
    const items = chain.items.map((it) => ({ ...it, e: S.byId(sk, it.id) }));
    const construction = !!items[0].e.construction;
    const one = items.length === 1 && chain.pieces.length === 1 ? items[0].e : null;
    // the points at the two ends of an open chain stay as they are, with what hangs on them
    let first = null, last = null;
    if (!chain.closed) {
      const f = items[0], l = items[items.length - 1];
      first = S.endsOf(f.e)[f.fwd ? 0 : 1];
      last = S.endsOf(l.e)[l.fwd ? 1 : 0];
    }
    const keep = new Set([first, last].filter(Boolean));
    const oldPoints = new Set(items.flatMap((it) => S.pointsOf(it.e)).filter((q) => q !== S.ORIGIN && !keep.has(q)));
    const point = (xy) => S.addPoint(sk, xy[0], xy[1]);
    const built = [];
    chain.pieces.forEach((g, i) => {
      let ent;
      if (g.kind === 'circle') ent = { type: 'circle', c: point(g.c), r: g.r };
      else {
        const a = i === 0 && first ? first : point(g.a);
        const b = i === chain.pieces.length - 1 && last ? last : point(g.b);
        if (g.kind === 'line') ent = { type: 'line', p1: a, p2: b };
        else ent = { type: 'arc', c: point(g.c), s: g.ccw ? a : b, e: g.ccw ? b : a };
        built.push({ a, b });
      }
      ent.id = one ? one.id : S.newId(sk, ent.type);
      if (construction) ent.construction = true;
      chain.pieces[i].id = ent.id;
      chain.pieces[i].ent = ent;
    });
    const gone = items.map((it) => it.id);
    const ents = chain.pieces.map((g) => g.ent);
    for (const g of chain.pieces) delete g.ent;
    if (one) {   // the curve keeps its id: swap it in place, and drop what no longer has a meaning on it
      const at = sk.entities.indexOf(one), was = one.type;
      sk.entities[at] = ents[0];
      if (was !== ents[0].type) sk.constraints = sk.constraints.filter((c) => !c.refs.includes(one.id));
    } else {
      sk.constraints = sk.constraints.filter((c) => !c.refs.some((r) => gone.includes(r)));
      sk.entities = sk.entities.filter((e) => !gone.includes(e.id));
      sk.entities.push(...ents);
    }
    const inUse = new Set(sk.entities.filter((e) => e.type !== 'point').flatMap((e) => S.pointsOf(e)));
    const dead = [...oldPoints].filter((q) => !inUse.has(q) && S.byId(sk, q));
    if (dead.length) S.removeEntities(sk, dead);
    for (let i = 0; i + 1 < built.length; i++) S.addConstraint(sk, 'coincident', [built[i].b, built[i + 1].a]);
    if (chain.closed && built.length > 1) S.addConstraint(sk, 'coincident', [built[built.length - 1].b, built[0].a]);
    made.push(...ents.map((e) => e.id));
  }
  const joins = sk.constraints.filter((c) => c.type === 'coincident').length;
  return { from: p.from, to: p.to, far: p.far, made, dropped: 0, lost: Math.max(0, before - sk.constraints.length), joins };
}

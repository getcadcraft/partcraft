/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-link.js — pattern copies that stay linked to their originals (ORS4.20; DOM-free).
 *
 * A sketch keeps its linked patterns beside its geometry:
 *   sk.patterns = [{ id, kind: 'linear' | 'circular' | 'curve', count (originals included),
 *                    step: [dx, dy]                                   linear
 *                    count2, step2: [dx, dy]                          linear, optional (0.15): a second direction, so a grid of
 *                                                                     count × count2; copy i is column i % count, row floor(i / count)
 *                    center: point id | [x, y], angle (degrees)       circular (360 = evenly round)
 *                    path: curve id, at (0..1 along it), rev, spacing: mm | null (spread over the rest), align   curve
 *                    items: [source ids, points first], rows: [[copy id | null, …] for copy 1 … count − 1] }]
 *
 * A copy is ordinary geometry in `entities` (it draws, makes profiles, takes relations and dimensions), but it has no
 * solver variables of its own: its points ARE the transformed source points (sketch.js `equations` reads them through
 * `moved`), and its radius and spline end angles are the source's. So the copies can never differ from the originals,
 * a relation on a copy moves the original, and the free degrees count only what can really move.
 *
 * Along a curve, copy i sits `i · spacing` of arc length further along the path than the originals' place `at` (the point of
 * the path nearest the originals when the pattern was made); with `align` it is also turned by how far the path turned.
 * The arc length of a spline, ellipse or conic is integrated (Gauss), not read off a polyline.
 */
import * as SP from './sketch-spline.js';
import { t as tr } from './i18n.js';

// sketch.js imports this module, so this module must not import it back (a worker loads the modules as a tree: exact-client.js
// blobModules refuses a cycle). sketch.js hands over what is needed when it loads.
let S = null;
/** Called once by sketch.js with { ORIGIN, POINT_KEYS, byId, pointXY, pointsOf, curveBS, newId, removeEntities }. */
export function bindSketch(api) { S = api; }

export const MAX_COUNT = 200;
const TAU = 2 * Math.PI;
const wrap = (a) => { a %= TAU; return a < 0 ? a + TAU : a; };

/** How many places a pattern has, originals included: count, or count × count2 for a grid. */
export const total = (pat) => pat.count * (pat.count2 || 1);

/** 0.15: a sketch of the part fills a rectangle (a pattern with a second direction): an older PartCraft would drop it. */
export const usesGridPattern = (part) => part.features.some((f) => f.type === 'sketch' && (f.sketch?.patterns || []).some((p) => p.count2));

/** Which ids are copies: { has, pts: Map(copy → {pat, i, src}) } over points and curves. */
export function copies(sk) {
  const map = new Map();
  for (const pat of sk.patterns || []) {
    pat.rows.forEach((row, r) => row.forEach((id, k) => { if (id) map.set(id, { pat, i: r + 1, src: pat.items[k] }); }));
  }
  return map;
}

// ---------------------------------------------------------------- paths

const tableCache = new Map();
const G3 = [[-Math.sqrt(3 / 5), 5 / 9], [0, 8 / 9], [Math.sqrt(3 / 5), 5 / 9]];

/** A path as arc length: { len, closed, at(s) → [point, unit tangent], nearest(p) → s }. P: point getter, R: radius getter. */
export function pathOf(sk, e, P = (id) => S.pointXY(sk, id), G = undefined) {
  if (e.type === 'line') {
    const a = P(e.p1), b = P(e.p2), len = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / (len || 1e-300), (b[1] - a[1]) / (len || 1e-300)];
    return { len, closed: false, at: (s) => [[a[0] + u[0] * s, a[1] + u[1] * s], u], nearest: (p) => Math.max(0, Math.min(len, (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1])) };
  }
  if (e.type === 'circle' || e.type === 'arc') {
    const c = P(e.c);
    let r, a0 = 0, sweep = TAU;
    if (e.type === 'circle') r = G?.R ? G.R(e) : e.r;
    else { const s = P(e.s), q = P(e.e); r = Math.hypot(s[0] - c[0], s[1] - c[1]); a0 = Math.atan2(s[1] - c[1], s[0] - c[0]); sweep = wrap(Math.atan2(q[1] - c[1], q[0] - c[0]) - a0) || TAU; }
    const len = r * sweep, closed = e.type === 'circle';
    return {
      len, closed,
      at: (s) => { const th = a0 + s / (r || 1e-300); return [[c[0] + r * Math.cos(th), c[1] + r * Math.sin(th)], [-Math.sin(th), Math.cos(th)]]; },
      nearest: (p) => { const d = wrap(Math.atan2(p[1] - c[1], p[0] - c[0]) - a0); return r * (closed || d <= sweep ? d : (d - sweep < TAU - d ? sweep : 0)); },
    };
  }
  const bs = S.curveBS(sk, e, P, G);
  const key = JSON.stringify([bs.deg, bs.knots, bs.poles, bs.w || 0]);
  let tab = tableCache.get(key);
  if (!tab) {
    const us = [], ss = [0];
    const speed = (u) => { const d = SP.derivsAt(bs, u, 1)[1]; return Math.hypot(d[0], d[1]); };
    const piece = (a, b) => { const h = (b - a) / 2, m = (a + b) / 2; let s = 0; for (const [g, w] of G3) s += w * speed(m + h * g); return s * h; };
    for (const [u0, u1] of SP.spans(bs)) for (let i = 0; i < 64; i++) us.push(u0 + (u1 - u0) * i / 64);
    us.push(SP.domain(bs)[1]);
    for (let i = 1; i < us.length; i++) ss.push(ss[i - 1] + piece(us[i - 1], us[i]));
    tab = { us, ss, speed, piece };
    if (tableCache.size > 32) tableCache.delete(tableCache.keys().next().value);
    tableCache.set(key, tab);
  }
  const { us, ss, speed, piece } = tab, len = ss[ss.length - 1], closed = !!(bs.periodic || bs.closed);
  const uAt = (s) => {
    let lo = 0, hi = ss.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ss[m] <= s) lo = m; else hi = m; }
    let u = us[lo] + (us[hi] - us[lo]) * (s - ss[lo]) / ((ss[hi] - ss[lo]) || 1e-300);
    for (let it = 0; it < 4; it++) { const v = speed(u); if (!(v > 0)) break; u = Math.max(us[lo], Math.min(us[hi], u - (ss[lo] + piece(us[lo], u) - s) / v)); }
    return u;
  };
  return {
    len, closed,
    at: (s) => {
      const u = uAt(Math.max(0, Math.min(len, s)));
      const [q, d] = SP.derivsAt(bs, u, 1), l = Math.hypot(d[0], d[1]) || 1e-300, t = [d[0] / l, d[1] / l];
      const over = s < 0 ? s : s > len ? s - len : 0;   // past an open end: straight on
      return [[q[0] + t[0] * over, q[1] + t[1] * over], t];
    },
    nearest: (p) => {
      const u = SP.closestParam(bs, p);
      let lo = 0; while (lo + 1 < us.length && us[lo + 1] <= u) lo++;
      return ss[lo] + piece(us[lo], u);
    },
  };
}

// ---------------------------------------------------------------- the transform of copy i

/** → { f: [x, y] → [x, y], rot (radians, how far directions turn) }, at the current positions P. G: sketch.js getters. */
export function transformOf(sk, pat, i, P = (id) => S.pointXY(sk, id), G = undefined) {
  if (pat.kind === 'linear') {
    const a = pat.count2 ? i % pat.count : i, b = pat.count2 ? Math.floor(i / pat.count) : 0;
    const dx = pat.step[0] * a + (b ? pat.step2[0] * b : 0), dy = pat.step[1] * a + (b ? pat.step2[1] * b : 0); return { f: ([x, y]) => [x + dx, y + dy], rot: 0 }; }
  if (pat.kind === 'circular') {
    const c = typeof pat.center === 'string' ? P(pat.center) : pat.center;
    const th = stepAngle(pat) * i * Math.PI / 180, co = Math.cos(th), si = Math.sin(th);
    return { f: ([x, y]) => [c[0] + co * (x - c[0]) - si * (y - c[1]), c[1] + si * (x - c[0]) + co * (y - c[1])], rot: th };
  }
  const e = S.byId(sk, pat.path), path = pathOf(sk, e, P, G);
  const s0 = pat.at * path.len, dir = pat.rev ? -1 : 1;
  const s = s0 + dir * i * spacingOf(pat, path);
  const mod = (v) => (path.closed ? ((v % path.len) + path.len) % path.len : v);
  const [q0, t0] = path.at(mod(s0)), [q, tq] = path.at(mod(s));
  const th = pat.align ? Math.atan2(t0[0] * tq[1] - t0[1] * tq[0], t0[0] * tq[0] + t0[1] * tq[1]) : 0;
  const co = Math.cos(th), si = Math.sin(th);
  return { f: ([x, y]) => [q[0] + co * (x - q0[0]) - si * (y - q0[1]), q[1] + si * (x - q0[0]) + co * (y - q0[1])], rot: th };
}

export const stepAngle = (pat) => (pat.angle >= 360 ? 360 / pat.count : pat.angle / (pat.count - 1));

/** Arc length between neighbours: the typed spacing, else spread evenly over what is left of the path. */
export function spacingOf(pat, path) {
  if (pat.spacing > 0) return pat.spacing;
  if (path.closed) return path.len / pat.count;
  return (pat.rev ? pat.at * path.len : (1 - pat.at) * path.len) / (pat.count - 1);
}

/** Put every copy where its original puts it, with the original's radius, end angles and curve settings. */
export function applyPatterns(sk) {
  for (const pat of sk.patterns || []) {
    for (let r = 0; r < pat.rows.length; r++) {
      let T;
      try { T = transformOf(sk, pat, r + 1); } catch { continue; }   // a path that cannot be built: the copies stay
      pat.rows[r].forEach((id, k) => {
        const e = id && S.byId(sk, id), src = S.byId(sk, pat.items[k]);
        if (!e || !src || e.type !== src.type) return;
        if (e.type === 'point') { [e.x, e.y] = T.f([src.x, src.y]); return; }
        if (src.type === 'circle' || src.type === 'ellipse') e.r = src.r;
        if (src.type === 'conic') e.rho = src.rho;
        if (src.type === 'spline') {
          for (const key of ['a0', 'a1']) { if (Number.isFinite(src[key])) e[key] = Math.atan2(Math.sin(src[key] + T.rot), Math.cos(src[key] + T.rot)); else delete e[key]; }
          for (const key of ['deg', 'w', 'knots']) { if (src[key] !== undefined) e[key] = Array.isArray(src[key]) ? src[key].slice() : src[key]; else delete e[key]; }
        }
      });
    }
  }
}

// ---------------------------------------------------------------- fill a length (0.15 MW.738)

/** A direction in degrees from the sketch's X axis; the four square ones exactly. */
export function unitAt(deg) {
  const d = ((deg % 360) + 360) % 360;
  if (d % 90 === 0) return [[1, 0], [0, 1], [-1, 0], [0, -1]][d / 90];
  const a = d * Math.PI / 180;
  return [Math.cos(a), Math.sin(a)];
}

/** The largest value of p·u over a B-spline: sampled span by span, the best samples then narrowed by golden section. */
function farthest(c, u) {
  const f = (k) => { const q = SP.pointAt(c, k); return q[0] * u[0] + q[1] * u[1]; };
  let best = -Infinity;
  for (const [a, b] of SP.spans(c)) {
    const h = (b - a) / 64, v = [];
    for (let i = 0; i <= 64; i++) v.push(f(a + h * i));
    for (let i = 0; i <= 64; i++) {
      if ((i > 0 && v[i - 1] > v[i]) || (i < 64 && v[i + 1] > v[i])) continue;
      let lo = a + h * Math.max(0, i - 1), hi = a + h * Math.min(64, i + 1);
      const g = (Math.sqrt(5) - 1) / 2;
      for (let n = 0; n < 60; n++) { const x = hi - g * (hi - lo), y = lo + g * (hi - lo); if (f(x) > f(y)) hi = y; else lo = x; }
      best = Math.max(best, v[i], f((lo + hi) / 2));
    }
  }
  return best;
}

/** How long the picked geometry is along the unit direction u (0 when there is nothing to measure). */
export function extentAlong(sk, ids, u) {
  const reach = (e, d) => {
    const dot = (q) => q[0] * d[0] + q[1] * d[1], P = (id) => S.pointXY(sk, id);
    if (e.type === 'point') return dot([e.x, e.y]);
    if (e.type === 'line') return Math.max(dot(P(e.p1)), dot(P(e.p2)));
    if (e.type === 'circle') return dot(P(e.c)) + e.r;
    if (e.type === 'arc') {
      const c = P(e.c), a = P(e.s), b = P(e.e), r = Math.hypot(a[0] - c[0], a[1] - c[1]);
      const a0 = Math.atan2(a[1] - c[1], a[0] - c[0]), sweep = wrap(Math.atan2(b[1] - c[1], b[0] - c[0]) - a0) || TAU;
      if (wrap(Math.atan2(d[1], d[0]) - a0) <= sweep) return dot(c) + r;
      return Math.max(dot(a), dot(b));
    }
    return farthest(S.curveBS(sk, e), d);
  };
  const ents = ids.map((id) => S.byId(sk, id)).filter(Boolean);
  // a curve's own centre, apex or control points are not part of its length; a point picked by itself is
  const owned = new Set(ents.filter((e) => e.type !== 'point').flatMap((e) => S.pointsOf(e)));
  let hi = -Infinity, lo = -Infinity;
  for (const e of ents) {
    if (e.type === 'point' && owned.has(e.id)) continue;
    hi = Math.max(hi, reach(e, u)); lo = Math.max(lo, reach(e, [-u[0], -u[1]]));
  }
  return Number.isFinite(hi) ? Math.max(0, hi + lo) : 0;
}

/**
 * As many copies (the originals one of them) of a thing w long as fit in `length` with at least `gap` between neighbours,
 * the first starting and the last ending on the ends: n = floor((L + g) / (w + g)), step = (L − w) / (n − 1).
 * → { count, step, gap } or { bad: 'size' | 'length' | 'gap' | 'short' (need: the shortest length for two) | 'many' }
 */
export function fillLength(length, gap, w) {
  if (!(Number.isFinite(w) && w >= 0)) return { bad: 'size' };
  if (!(Number.isFinite(length) && length > 0)) return { bad: 'length' };
  if (!(Number.isFinite(gap) && gap >= 0) || !(w + gap > 0)) return { bad: 'gap' };
  const count = Math.floor((length + gap) / (w + gap) * (1 + 1e-12));   // a length that fits exactly counts
  if (count < 2) return { bad: 'short', need: 2 * w + gap };
  if (count > MAX_COUNT) return { bad: 'many', count };
  const step = (length - w) / (count - 1);
  if (!(step > 0)) return { bad: 'short', need: 2 * w + gap };
  return { count, step, gap: step - w };
}

// ---------------------------------------------------------------- making and changing

function checkSpec(sk, pat) {
  if (!Number.isInteger(pat.count) || pat.count < 2 || pat.count > MAX_COUNT) throw new Error(tr('model.sketch_tools.pattern_count'));
  if (pat.kind === 'linear' && !(Math.hypot(pat.step[0], pat.step[1]) > 0)) throw new Error(tr('model.sketch_link.no_step'));
  if (pat.kind === 'linear' && pat.count2 !== undefined) {
    if (!Number.isInteger(pat.count2) || pat.count2 < 2) throw new Error(tr('model.sketch_tools.pattern_count'));
    if (!pat.step2 || !(Math.hypot(pat.step2[0], pat.step2[1]) > 0)) throw new Error(tr('model.sketch_link.no_step'));
    if (total(pat) > MAX_COUNT) throw new Error(tr('model.sketch_link.grid_many', { n: total(pat), c: pat.count, r: pat.count2, max: MAX_COUNT }));
  }
  if (pat.kind === 'circular' && !(pat.angle > 0 && pat.angle <= 360)) throw new Error(tr('model.sketch_tools.pattern_angle'));
  if (pat.kind === 'curve') {
    const e = S.byId(sk, pat.path);
    if (!e || e.type === 'point') throw new Error(tr('model.sketch_link.pick_path'));
    const path = pathOf(sk, e);
    if (!(path.len > 0)) throw new Error(tr('model.sketch_link.pick_path'));
    if (pat.spacing !== null && !(pat.spacing > 0)) throw new Error(tr('model.sketch_link.spacing'));
    const need = spacingOf(pat, path) * (pat.count - 1);
    const room = path.closed ? path.len : (pat.rev ? pat.at : 1 - pat.at) * path.len;
    if (!(spacingOf(pat, path) > 0) || need > room * (1 + 1e-9) || (path.closed && need >= path.len * (1 - 1e-9))) {
      throw new Error(tr('model.sketch_link.too_long', { need: +need.toFixed(3), room: +room.toFixed(3) }));
    }
  }
}

function makeRow(sk, pat) {
  const map = new Map();
  const row = [];
  for (const id of pat.items) {
    const src = S.byId(sk, id);
    const n = JSON.parse(JSON.stringify(src));
    n.id = S.newId(sk, src.type);
    if (n.type !== 'point') {
      for (const k of S.POINT_KEYS) if (typeof n[k] === 'string') n[k] = map.get(n[k]) ?? n[k];
      if (n.pts) n.pts = n.pts.map((p) => map.get(p) ?? p);
    }
    sk.entities.push(n);
    map.set(id, n.id);
    row.push(n.id);
  }
  return row;
}

/**
 * Pattern the curves / points `ids` as linked copies. spec: { kind, count, step | center, angle | path, spacing, align }.
 * → { id, made: [ids], dropped: 0 }.
 */
export function addPattern(sk, ids, spec) {
  const taken = copies(sk);
  const want = new Set();
  for (const id of ids) {
    const e = S.byId(sk, id);
    if (!e || e.origin || id === spec.path) continue;
    if (e.type !== 'point') for (const p of S.pointsOf(e)) want.add(p);
    want.add(id);
  }
  want.delete(S.ORIGIN);
  if (!want.size) throw new Error(tr('model.sketch_link.select'));
  if ([...want].some((id) => taken.has(id))) throw new Error(tr('model.sketch_link.copy_of_copy'));
  const src = sk.entities.filter((e) => want.has(e.id));
  const items = [...src.filter((e) => e.type === 'point'), ...src.filter((e) => e.type !== 'point')].map((e) => e.id);
  const pat = { id: 'n' + (sk.seq++), kind: spec.kind, count: spec.count, items, rows: [] };
  if (spec.kind === 'linear') { pat.step = [spec.step[0], spec.step[1]]; if (spec.count2 !== undefined) { pat.count2 = spec.count2; pat.step2 = [spec.step2[0], spec.step2[1]]; } }
  else if (spec.kind === 'circular') { pat.center = typeof spec.center === 'string' ? spec.center : [spec.center[0], spec.center[1]]; pat.angle = spec.angle ?? 360; if (typeof pat.center === 'string' && want.has(pat.center)) throw new Error(tr('model.sketch_link.center_in_seed')); }
  else if (spec.kind === 'curve') {
    const e = S.byId(sk, spec.path);
    if (!e || e.type === 'point') throw new Error(tr('model.sketch_link.pick_path'));
    if (S.pointsOf(e).some((p) => want.has(p) || taken.has(p)) || taken.has(spec.path)) throw new Error(tr('model.sketch_link.path_in_seed'));
    const path = pathOf(sk, e);
    // the originals' place along the path: nearest the middle of their points
    const pts = items.map((id) => S.byId(sk, id)).filter((q) => q.type === 'point');
    const mid = [pts.reduce((a, q) => a + q.x, 0) / pts.length, pts.reduce((a, q) => a + q.y, 0) / pts.length];
    const at = path.nearest(mid) / (path.len || 1e-300);
    Object.assign(pat, { path: spec.path, at, rev: !path.closed && at > 0.5, spacing: spec.spacing > 0 ? spec.spacing : null, align: spec.align !== false });
    if (spec.rev !== undefined) pat.rev = !!spec.rev;
  } else throw new Error(tr('model.sketch_link.select'));
  checkSpec(sk, pat);
  for (let i = 1; i < total(pat); i++) pat.rows.push(makeRow(sk, pat));
  (sk.patterns ||= []).push(pat);
  applyPatterns(sk);
  return { id: pat.id, made: pat.rows.flat(), dropped: 0 };
}

/** Change a linked pattern's count, step, angle, spacing or turn-with-the-path. Copies that stay keep their ids. */
export function setPattern(sk, id, changes) {
  const pat = (sk.patterns || []).find((p) => p.id === id);
  if (!pat) throw new Error(tr('model.sketch_link.gone'));
  const next = { ...pat, ...changes, id: pat.id, items: pat.items, rows: pat.rows, kind: pat.kind };
  checkSpec(sk, next);
  // a grid keeps each copy in its column and row, so what is dimensioned stays where it is
  const grid = !!(pat.count2 || next.count2), was = pat.count, cell = new Map();
  if (grid) pat.rows.forEach((row, k) => cell.set((k + 1) % was + ',' + Math.floor((k + 1) / was), row));
  Object.assign(pat, next);
  if (grid) {
    const rows = [];
    for (let i = 1; i < total(pat); i++) { const key = i % pat.count + ',' + Math.floor(i / pat.count); rows.push(cell.get(key) || null); cell.delete(key); }
    const gone = [...cell.values()].flat().filter(Boolean);
    pat.rows = rows.map((row) => row || makeRow(sk, pat));   // new places first, so the pattern is never without copies
    if (gone.length) S.removeEntities(sk, gone);
  } else {
    while (pat.rows.length > pat.count - 1) {
      const row = pat.rows.pop().filter(Boolean);
      if (row.length) S.removeEntities(sk, row);
    }
    while (pat.rows.length < pat.count - 1) pat.rows.push(makeRow(sk, pat));
  }
  applyPatterns(sk);
  return pat;
}

/** The copies stay as they are and become ordinary free geometry. */
export function unlinkPattern(sk, id) {
  const before = (sk.patterns || []).length;
  sk.patterns = (sk.patterns || []).filter((p) => p.id !== id);
  if (!sk.patterns.length) delete sk.patterns;
  return before !== (sk.patterns || []).length;
}

/** After geometry was removed: a lost original frees its copies, a lost copy leaves its pattern, a lost path or centre ends it. */
export function prunePatterns(sk) {
  if (!sk.patterns) return;
  const have = new Set(sk.entities.map((e) => e.id));
  sk.patterns = sk.patterns.filter((pat) => {
    if (pat.kind === 'curve' && !have.has(pat.path)) return false;
    if (pat.kind === 'circular' && typeof pat.center === 'string' && pat.center !== S.ORIGIN && !have.has(pat.center)) return false;
    const keep = pat.items.map((id) => have.has(id));
    pat.items = pat.items.filter((_, k) => keep[k]);
    pat.rows = pat.rows.map((row) => row.filter((_, k) => keep[k]).map((id) => (id && have.has(id) ? id : null)));
    return pat.items.length && pat.rows.some((row) => row.some(Boolean));
  });
  if (!sk.patterns.length) delete sk.patterns;
}

/** Untrusted file data → clean patterns over the sketch `sk` (entities already read). Anything that does not fit is left out
 *  (its copies stay as ordinary geometry). */
export function readPatterns(sk, raw) {
  if (!Array.isArray(raw)) return;
  const ents = new Map(sk.entities.map((e) => [e.id, e]));
  const used = new Set();
  const num = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e9;
  const pair = (v) => Array.isArray(v) && v.length === 2 && v.every(num);
  for (const p of raw.slice(0, 200)) {
    if (!p || !['linear', 'circular', 'curve'].includes(p.kind) || !Number.isInteger(p.count) || p.count < 2 || p.count > MAX_COUNT) continue;
    const grid = p.kind === 'linear' && p.count2 !== undefined;
    if (grid && (!Number.isInteger(p.count2) || p.count2 < 2 || p.count * p.count2 > MAX_COUNT || !pair(p.step2))) continue;
    if (typeof p.id !== 'string' || !/^n\d+$/.test(p.id) || !Array.isArray(p.items) || !Array.isArray(p.rows) || p.rows.length !== p.count * (grid ? p.count2 : 1) - 1) continue;
    if (!p.items.every((id) => ents.has(id)) || new Set(p.items).size !== p.items.length) continue;
    if (!p.rows.every((row) => Array.isArray(row) && row.length === p.items.length && row.every((id, k) => id === null || (ents.has(id) && ents.get(id).type === ents.get(p.items[k]).type)))) continue;
    const ids = p.rows.flat().filter(Boolean);
    if (new Set(ids).size !== ids.length || ids.some((id) => used.has(id) || p.items.includes(id))) continue;
    const out = { id: p.id, kind: p.kind, count: p.count, items: p.items.slice(), rows: p.rows.map((row) => row.slice()) };
    if (p.kind === 'linear') { if (!pair(p.step)) continue; out.step = p.step.slice(); if (grid) { out.count2 = p.count2; out.step2 = p.step2.slice(); } }
    else if (p.kind === 'circular') {
      if (!num(p.angle) || !(p.angle > 0 && p.angle <= 360) || !(pair(p.center) || p.center === S.ORIGIN || ents.get(p.center)?.type === 'point')) continue;
      out.center = Array.isArray(p.center) ? p.center.slice() : p.center; out.angle = p.angle;
    } else {
      if (!ents.has(p.path) || ents.get(p.path).type === 'point' || ids.includes(p.path) || !num(p.at) || p.at < 0 || p.at > 1) continue;
      Object.assign(out, { path: p.path, at: p.at, rev: p.rev === true, spacing: num(p.spacing) && p.spacing > 0 ? p.spacing : null, align: p.align !== false });
    }
    // a copy is never another pattern's original (copies of copies are not made)
    if (out.items.some((id) => used.has(id))) continue;
    for (const id of ids) used.add(id);
    (sk.patterns ||= []).push(out);
    sk.seq = Math.max(sk.seq, +p.id.slice(1) + 1);
  }
}

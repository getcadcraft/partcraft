/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-lines.js (MW.1765): single lines of a drawing view hidden or colored. DOM-free, 64-bit floats.
 *
 * A choice is kept as drawing.layout[viewId].lines = [{ key, hide?, color? }]. The key is
 *   { t, faces:[a, b], p:[x, y, z] }        a named edge of the part (the two faces it lies between and its middle point, as
 *                                           dimensions hold it), whatever pieces it is drawn in; it follows the model
 *   { t, a:[u,v], b:[u,v], m:[u,v], n }     a line with no edge behind it (the outline of a round face, a free curve, an
 *                                           assembly, a flat pattern): the run of drawn pieces with these ends, middle and
 *                                           length in view millimeters; it holds through moving and scaling the view
 * t = the kind of line it was taken from: 'visible' | 'hidden' | 'tangent'.
 *
 * Nothing changes how lines are projected: a choice is turned into the segments it covers in the view (cover), and each
 * drawn segment is cut where a choice covers it, so pieces joined by the projection from different edges stay apart.
 */
import * as V from './vec.js';
import * as A from './drawing-anchors.js';

export const MAX_LINE_CHOICES = 500;
const KINDS = ['visible', 'hidden', 'tangent'];
const COLOR = /^#[0-9a-f]{6}$/;
const r4 = (v) => Math.round(v * 1e4) / 1e4;
const finite = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e9;
const vec = (v, n) => Array.isArray(v) && v.length === n && v.every(finite);
const NAME = (s) => typeof s === 'string' && s.length > 0 && s.length <= 300 && !/[\u0000-\u001f]/.test(s);

function readKey(k) {
  if (!k || typeof k !== 'object' || !KINDS.includes(k.t)) return null;
  if (k.faces !== undefined) return Array.isArray(k.faces) && k.faces.length === 2 && k.faces.every(NAME) && vec(k.p, 3) ? { t: k.t, faces: [...k.faces].sort(), p: [...k.p] } : null;
  return vec(k.a, 2) && vec(k.b, 2) && vec(k.m, 2) && finite(k.n) && k.n > 0 ? { t: k.t, a: [...k.a], b: [...k.b], m: [...k.m], n: k.n } : null;
}
/** The choices of one view from an untrusted file → clean ones (bad ones and those past the limit are dropped), or null. */
export function readLines(raw) {
  if (!Array.isArray(raw)) return null;
  const out = [];
  for (const c of raw.slice(0, MAX_LINE_CHOICES * 4)) {
    const key = readKey(c?.key);
    if (!key) continue;
    const o = { key };
    if (c.hide === true) o.hide = true;
    if (typeof c.color === 'string' && COLOR.test(c.color.toLowerCase())) o.color = c.color.toLowerCase();
    if (!o.hide && !o.color) continue;
    out.push(o);
    if (out.length >= MAX_LINE_CHOICES) break;
  }
  return out.length ? out : null;
}
export const keyText = (k) => (k.faces ? 'e|' + k.faces.join('|') + '|' + k.p.map(r4).join(',') : 'u|' + k.t + '|' + [...k.a, ...k.b, ...k.m, k.n].map(r4).join(','));
/** The view a detail view is a part of (its choices go to the lines they share), or null. */
export const parentViewOf = (d, id) => (id === 'detail' && d?.detail ? d.detail.of : d?.views?.find((v) => v.id === id && v.type === 'detail')?.of || null);
/** The choices that apply to view `id`: the parent's first (a detail view), then its own, which win. */
export function choicesFor(d, id) {
  const up = parentViewOf(d, id);
  return [...((up && d?.layout?.[up]?.lines) || []), ...(d?.layout?.[id]?.lines || [])];
}
export const usesDrawingLines = (d) => !!d?.layout && Object.values(d.layout).some((l) => l?.lines?.length);

const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
/** Distance from p to the segment a-b, and where on it (0..1). */
function near(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
  const k = L > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0;
  return [Math.hypot(p[0] - a[0] - dx * k, p[1] - a[1] - dy * k), k];
}

/**
 * What the choices of one view are found in. ix = drawing-anchors anchorIndex (null: no named edges), basis = the view's
 * { right, up, dir } (null: a flat pattern), src = the view's own line lists { visible, hidden, tangent, cut }.
 */
export function lineContext({ ix = null, basis = null, src }) {
  const segs = [...(src.visible || []), ...(src.cut || []), ...(src.hidden || []), ...(src.tangent || [])];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const g of segs) { x0 = Math.min(x0, g[0], g[2]); x1 = Math.max(x1, g[0], g[2]); y0 = Math.min(y0, g[1], g[3]); y1 = Math.max(y1, g[1], g[3]); }
  const tol = Math.max(0.002, Math.hypot(x1 - x0, y1 - y0) * 2e-4 || 0);
  const lists = { visible: [...(src.visible || []), ...(src.cut || [])], hidden: src.hidden || [], tangent: src.tangent || [] };
  return { ix: basis && ix?.edges?.length ? ix : null, basis, tol, lists, chains: {}, polys: new Map() };
}

/** An edge as seen in the view: { pts:[[u,v]…], w:[depth toward the viewer…], tol (how far a drawn chord may lie off) }. */
function polyOf(ctx, e) {
  let p = ctx.polys.get(e);
  if (p) return p;
  const c = A.circOf(e);
  const p3 = c ? A.circlePoly(e, c, 360) : e.pts?.length > 1 ? e.pts : [e.a, e.b];
  const { right, up, dir } = ctx.basis;
  p = { pts: p3.map((q) => [V.dot(q, right), V.dot(q, up)]), w: p3.map((q) => V.dot(q, dir)), tol: ctx.tol + (c ? c.r * 0.0025 : 0), e };
  p.straight = p.pts.every((q) => near(q, p.pts[0], p.pts[p.pts.length - 1])[0] <= ctx.tol);
  ctx.polys.set(e, p);
  return p;
}
/** The edge a named key means now (the nearest, between the same two faces), or null. */
function edgeOf(ctx, key) {
  let best = null, d = Infinity;
  for (const e of ctx.ix?.byKey.get(key.faces.join('|')) || []) { const q = V.len(V.sub(e.at, key.p)); if (q < d) { d = q; best = e; } }
  return best;
}
/** [distance, depth] of a point from a seen edge. */
function toPoly(p, poly) {
  let d = Infinity, w = 0;
  for (let i = 0; i + 1 < poly.pts.length; i++) {
    const [q, k] = near(p, poly.pts[i], poly.pts[i + 1]);
    if (q < d) { d = q; w = poly.w[i] + (poly.w[i + 1] - poly.w[i]) * k; }
  }
  return [d, w];
}

/**
 * The runs of the drawn lines of one kind: pieces joined end to end where exactly two meet and the direction holds
 * (less than 30 degrees), so a curve's chords are one line and a corner ends it.
 */
function chainsOf(ctx, kind) {
  if (ctx.chains[kind]) return ctx.chains[kind];
  const segs = ctx.lists[kind].filter((g) => Math.hypot(g[2] - g[0], g[3] - g[1]) > 1e-9), q = Math.max(1e-6, ctx.tol / 4);
  const nodes = new Map();
  const nodeAt = (x, y) => {
    const i = Math.floor(x / q), j = Math.floor(y / q);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const n = nodes.get((i + a) + ',' + (j + b)); if (n && Math.hypot(n.x - x, n.y - y) <= q) return n; }
    const n = { x, y, at: [] };
    nodes.set(i + ',' + j, n);
    return n;
  };
  const ends = segs.map((g, s) => { const a = nodeAt(g[0], g[1]), b = nodeAt(g[2], g[3]); a.at.push(s); b.at.push(s); return [a, b]; });
  const used = new Uint8Array(segs.length), chains = [];
  const dirFrom = (from, to) => { const l = Math.hypot(to.x - from.x, to.y - from.y) || 1; return [(to.x - from.x) / l, (to.y - from.y) / l]; };
  const step = (s, node) => {   // the piece that carries on from s through node, or -1
    if (node.at.length !== 2) return -1;
    const n = node.at[0] === s ? node.at[1] : node.at[0];
    if (n === s || used[n]) return -1;
    const far = (k) => (ends[k][0] === node ? ends[k][1] : ends[k][0]);
    const d0 = dirFrom(far(s), node), d1 = dirFrom(node, far(n));
    return d0[0] * d1[0] + d0[1] * d1[1] > 0.866 ? n : -1;
  };
  for (let s = 0; s < segs.length; s++) {
    if (used[s]) continue;
    used[s] = 1;
    const list = [segs[s]], pts = [[ends[s][0].x, ends[s][0].y], [ends[s][1].x, ends[s][1].y]];
    for (const side of [1, 0]) {
      let cur = s, node = ends[s][side];
      for (let n = step(cur, node); n >= 0; n = step(cur, node)) {
        used[n] = 1; list.push(segs[n]);
        node = ends[n][0] === node ? ends[n][1] : ends[n][0];
        if (side) pts.push([node.x, node.y]); else pts.unshift([node.x, node.y]);
        cur = n;
      }
    }
    let n = 0;
    const cum = [0];
    for (let i = 1; i < pts.length; i++) { n += dist(pts[i - 1], pts[i]); cum.push(n); }
    let i = 1; while (i < cum.length - 1 && cum[i] < n / 2) i++;
    const f = (n / 2 - cum[i - 1]) / Math.max(1e-12, cum[i] - cum[i - 1]);
    let m = [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f];
    let a = pts[0], b = pts[pts.length - 1];
    if (dist(a, b) <= q * 2 && pts.length > 3) {   // a closed run has no ends: its box stands for them
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      a = [Math.min(...xs), Math.min(...ys)]; b = [Math.max(...xs), Math.max(...ys)]; m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    }
    chains.push({ segs: list, a, b, m, n });
  }
  return (ctx.chains[kind] = chains);
}
const sameChain = (ctx, c, k) => {
  const t = Math.max(0.002, ctx.tol);
  return Math.abs(c.n - k.n) <= t * 4 && dist(c.m, k.m) <= t * 2 && ((dist(c.a, k.a) <= t * 2 && dist(c.b, k.b) <= t * 2) || (dist(c.a, k.b) <= t * 2 && dist(c.b, k.a) <= t * 2));
};

/** Each choice with what it covers in this view → [{ choice, lost, kind (null: every kind), cover:[segment], poly }]. */
export function resolveChoices(choices, ctx) {
  return (choices || []).map((choice) => {
    const k = choice.key;
    if (k.faces) {
      const e = edgeOf(ctx, k);
      return e ? { choice, lost: false, kind: null, poly: polyOf(ctx, e) } : { choice, lost: true };
    }
    const c = chainsOf(ctx, k.t).find((x) => sameChain(ctx, x, k));
    return c ? { choice, lost: false, kind: k.t, cover: c.segs } : { choice, lost: true };
  });
}

/** The stretches [t0, t1] of segment g that lie on one of the straight pieces `lines`. */
function alongLines(g, lines, tol) {
  const dx = g[2] - g[0], dy = g[3] - g[1], L = Math.hypot(dx, dy), out = [];
  for (const c of lines) {
    const cx = c[2] - c[0], cy = c[3] - c[1], l = Math.hypot(cx, cy);
    if (!(l > 1e-9)) continue;
    const off = (x, y) => Math.abs((x - c[0]) * cy - (y - c[1]) * cx) / l;
    if (off(g[0], g[1]) > tol || off(g[2], g[3]) > tol) continue;
    const at = (x, y) => ((x - g[0]) * dx + (y - g[1]) * dy) / (L * L);
    let t0 = at(c[0], c[1]), t1 = at(c[2], c[3]);
    if (t0 > t1) [t0, t1] = [t1, t0];
    t0 = Math.max(0, t0); t1 = Math.min(1, t1);
    if ((t1 - t0) * L > tol) out.push([t0, t1]);
  }
  return out;
}
/** The stretches of g that resolution r covers. */
function covered(g, r, ctx, kind) {
  if (r.lost || (r.kind && r.kind !== kind)) return [];
  if (r.poly) {
    const p = r.poly;
    if (p.straight) return alongLines(g, [[...p.pts[0], ...p.pts[p.pts.length - 1]], ...(p.e.type === 'circle' ? [spanOf(p)] : [])], ctx.tol);
    const m = [(g[0] + g[2]) / 2, (g[1] + g[3]) / 2];
    return [[g[0], g[1]], [g[2], g[3]], m].every((q) => toPoly(q, p)[0] <= p.tol) ? [[0, 1]] : [];
  }
  return alongLines(g, r.cover, ctx.tol);
}
/** A circle seen edge-on: the straight line from one extreme to the other (its two ends in the list of points may meet). */
function spanOf(p) {
  let best = [0, 0, 0, 0], d = 0;
  for (const q of p.pts) { const l = dist(q, p.pts[0]); if (l > d) { d = l; best = [p.pts[0][0], p.pts[0][1], q[0], q[1]]; } }
  let far = [best[2], best[3]], e = 0;
  for (const q of p.pts) { const l = dist(q, far); if (l > e) { e = l; best = [far[0], far[1], q[0], q[1]]; } }
  return best;
}

/** Segment g (view coordinates) cut where the resolved choices cover it → [[segment, choice | null]…]; a later choice wins. */
export function cutByChoices(g, kind, resolved, ctx) {
  const spans = [];
  for (const r of resolved) for (const [t0, t1] of covered(g, r, ctx, kind)) spans.push([t0, t1, r.choice]);
  if (!spans.length) return [[g, null]];
  const eps = Math.min(0.5, ctx.tol / Math.max(ctx.tol, Math.hypot(g[2] - g[0], g[3] - g[1])));
  const ts = [0, ...spans.flatMap((s) => [s[0], s[1]]).filter((t) => t > eps && t < 1 - eps), 1].sort((a, b) => a - b);
  const at = (t) => (t === 0 ? [g[0], g[1]] : t === 1 ? [g[2], g[3]] : [g[0] + (g[2] - g[0]) * t, g[1] + (g[3] - g[1]) * t]);
  const out = [];
  for (let i = 0; i + 1 < ts.length; i++) {
    if (ts[i + 1] - ts[i] < 1e-9) continue;
    const mid = (ts[i] + ts[i + 1]) / 2;
    let choice = null;
    for (const [t0, t1, c] of spans) if (mid >= t0 - eps && mid <= t1 + eps) choice = c;
    const last = out[out.length - 1];
    if (last && last[1] === choice) { const b = at(ts[i + 1]); last[0] = [last[0][0], last[0][1], b[0], b[1]]; } else out.push([[...at(ts[i]), ...at(ts[i + 1])], choice]);
  }
  return out;
}

/**
 * The key of the line that the drawn piece g (view coordinates) of kind `kind` belongs to, picked at point `at` of it: the
 * named edge it lies on (the one nearest the viewer where several are seen on one another), else the run it is part of.
 * `all` → every key that fits, best first (lines lying on each other).
 */
export function keysAt(g, kind, ctx, at = [(g[0] + g[2]) / 2, (g[1] + g[3]) / 2]) {
  const found = [];
  if (ctx.ix) {
    for (const e of ctx.ix.edges) {
      if (e.faces.includes('?')) continue;
      const p = polyOf(ctx, e);
      const [d, w] = toPoly(at, p);
      if (d > p.tol) continue;
      const key = { t: kind, faces: [...e.faces].sort(), p: [...e.at] };
      const hit = covered(g, { lost: false, poly: p }, ctx, kind).some(([t0, t1]) => { const t = ((at[0] - g[0]) * (g[2] - g[0]) + (at[1] - g[1]) * (g[3] - g[1])) / ((g[2] - g[0]) ** 2 + (g[3] - g[1]) ** 2 || 1); return t >= t0 - 0.05 && t <= t1 + 0.05; });
      if (hit) found.push({ key, d, w });
    }
    // on the line rather than beside it, then the nearest to the viewer
    found.sort((a, b) => (Math.abs(a.d - b.d) > ctx.tol ? a.d - b.d : b.w - a.w));
  }
  if (found.length) return found.map((f) => f.key);
  const c = chainsOf(ctx, kind).find((x) => x.segs.some((s) => alongLines(g, [s], ctx.tol).length));
  return c ? [{ t: kind, a: c.a.map(r4), b: c.b.map(r4), m: c.m.map(r4), n: r4(c.n) }] : [];
}

/** Do two keys mean the same line in this view? */
export function sameLine(a, b, ctx) {
  if (a.faces && b.faces) { const e = edgeOf(ctx, a); return a.faces.join('|') === b.faces.join('|') && (!e || e === edgeOf(ctx, b)); }
  if (a.faces || b.faces || a.t !== b.t) return false;
  return sameChain(ctx, { ...a }, b);
}

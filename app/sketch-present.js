/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-present.js — 0.16 MW.1594: what a sketch's Presentation shows. Only the lines (construction lines left out), the
 * words of the sketch, and the closed outlines filled in one soft color with their holes left open (even-odd). No grid, axes,
 * origin, points, relation symbols, sizes, previews, other sketches or selection marks.
 *
 *   presentCurves(sk)   → { sk (blocks opened out), curves: [entities drawn] }
 *   fillLoops(sk)       → loops [[[x, y] …] …] to fill; an open chain or a branching group is left out, the rest still fill
 *   drawPresent(ed, ctx, T, size, paper)   the picture itself (both views: ed.toScreen follows the camera)
 */
import * as S from './sketch.js';
import * as BL from './sketch-block.js';
import * as TX from './sketch-text.js';
import * as SHP from './sketch-draw-shapes.js';

export function presentCurves(sketch) {
  const sk = BL.withDerived(sketch);
  return { sk, curves: sk.entities.filter((e) => e.type !== 'point' && !e.construction) };
}

/** The two ends of an open curve, null for one with no ends (a circle, a closed curve, an endless line). */
function endsOf(sk, e) {
  try {
    if (e.type === 'circle' || (e.type === 'spline' && e.closed) || (e.type === 'ellipse' && !e.s)) return null;
    if (e.type === 'line') return [S.pointXY(sk, e.p1), S.pointXY(sk, e.p2)];
    const pts = e.type === 'arc' ? S.tessArc(sk, e, 16) : e.type === 'spline' ? S.tessSpline(sk, e, 8) : S.tessCurve(sk, e, 16);
    return [pts[0], pts[pts.length - 1]];
  } catch { return null; }   // points on top of each other
}

export function fillLoops(sketch) {
  const { sk, curves } = presentCurves(sketch);
  const box = S.bounds(sk);
  const tol = 1e-5 * Math.max(1, box ? Math.hypot(box.x1 - box.x0, box.y1 - box.y0) : 1);
  const nodes = [], closed = [], open = [];
  const nodeOf = (p) => {
    let i = nodes.findIndex((n) => Math.hypot(n[0] - p[0], n[1] - p[1]) <= tol);
    if (i < 0) i = nodes.push(p) - 1;
    return i;
  };
  for (const e of curves) {
    if (e.type === 'line' && e.endless) continue;
    const ends = endsOf(sk, e);
    if (ends) open.push({ e, a: nodeOf(ends[0]), b: nodeOf(ends[1]) }); else closed.push(e);
  }
  // take away whatever hangs loose (a chain with a free end can close nothing), again and again
  let kept = open;
  for (;;) {
    const deg = new Map();
    for (const s of kept) for (const n of [s.a, s.b]) deg.set(n, (deg.get(n) || 0) + 1);
    const next = kept.filter((s) => deg.get(s.a) > 1 && deg.get(s.b) > 1);
    if (next.length === kept.length) break;
    kept = next;
  }
  // each connected group on its own: one that branches is not filled, and does not stop the others
  const groups = [];
  for (const s of kept) {
    const touching = groups.filter((g) => g.nodes.has(s.a) || g.nodes.has(s.b));
    const g = touching.shift() || (groups.push({ nodes: new Set(), list: [] }), groups[groups.length - 1]);
    for (const other of touching) { other.list.forEach((q) => g.list.push(q)); other.nodes.forEach((n) => g.nodes.add(n)); groups.splice(groups.indexOf(other), 1); }
    g.list.push(s); g.nodes.add(s.a); g.nodes.add(s.b);
  }
  const points = sk.entities.filter((e) => e.type === 'point');
  const loops = [];
  for (const list of [...closed.map((e) => [e]), ...groups.map((g) => g.list.map((s) => s.e))]) {
    try {
      const got = S.profile({ ...sk, entities: [...points, ...list], texts: [], blocks: [] }, 180);
      if (got.loops) loops.push(...got.loops);
    } catch { /* no loop here: its lines are drawn all the same */ }
  }
  return loops;
}

export function drawPresent(ed, ctx, T, { w, h }, paper) {
  const { sk, curves } = presentCurves(ed.sk);
  const loops = fillLoops(ed.sk);
  const P = (q) => ed.toScreen(q);
  ctx.save();
  ctx.setLineDash([]);
  ctx.fillStyle = paper || T.paper;
  ctx.fillRect(0, 0, w, h);
  if (loops.length) {
    ctx.beginPath();
    for (const loop of loops) { loop.forEach((q, i) => { if (i) ctx.lineTo(...P(q)); else ctx.moveTo(...P(q)); }); ctx.closePath(); }
    ctx.globalAlpha = 0.22; ctx.fillStyle = T.under; ctx.fill('evenodd'); ctx.globalAlpha = 1;
  }
  ctx.strokeStyle = T.full; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  for (const e of curves) {
    ctx.beginPath();
    try {
      if (e.type === 'line') { const [a, b] = e.endless ? SHP.endlessScreen(ed, S.pointXY(sk, e.p1), S.pointXY(sk, e.p2)) : [P(S.pointXY(sk, e.p1)), P(S.pointXY(sk, e.p2))]; ctx.moveTo(...a); ctx.lineTo(...b); }
      else if (e.type === 'circle') ed.arcPath(ctx, S.pointXY(sk, e.c), e.r);
      else if (S.isBSCurve(e)) ed.splinePath(ctx, sk, e);
      else { const { c, r, a0, sweep } = S.arcAngles(sk, e); ed.arcPath(ctx, c, r, a0, a0 + sweep); }
    } catch { continue; }
    ctx.stroke();
  }
  for (const rec of sk.texts || []) {
    ctx.beginPath();
    for (const loop of TX.textLoops(rec)) { loop.forEach((q, i) => { if (i) ctx.lineTo(...P(q)); else ctx.moveTo(...P(q)); }); ctx.closePath(); }
    ctx.globalAlpha = 0.22; ctx.fillStyle = T.full; ctx.fill('evenodd'); ctx.globalAlpha = 1;
    ctx.lineWidth = 1.5; ctx.stroke();
    const open = TX.textStrokeLines(rec);   // 0.16 MW.1777
    if (open.length) { ctx.beginPath(); for (const l of open) l.forEach((q, i) => { if (i) ctx.lineTo(...P(q)); else ctx.moveTo(...P(q)); }); ctx.stroke(); }
  }
  ctx.restore();
  ed.lastPresent = { curves: curves.length, loops: loops.length, texts: (sk.texts || []).length };   // what the last picture held (the tests read it)
}

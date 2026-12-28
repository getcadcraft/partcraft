/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-dim-auto.js (0.12 ORS4.11): the commands that dimension a sheet for the person. DOM-free.
 *   bringModelDims  the sketch and feature dimensions of the part, each on the first view that shows it true
 *   autoCallouts    one callout for each Hole feature (and size) on a view that sees it end-on
 *   autoMarks       center marks on round edges seen face-on, center lines on round faces seen from the side, and with
 *                   drawing.rings a bolt circle for a ring of holes instead of a mark on each (MW.165)
 *   tidy            dimension lines put in rows outside their view (a chain shares a row, longer ones go further out),
 *                   leaders fanned out so figures do not lie on each other
 * Each changes the drawing it is given (the caller makes it one undo step) and says what it did.
 */
import * as V from './vec.js';
import * as A from './drawing-anchors.js';
import { findRings, plainRing } from './drawing-bolt-circle.js';   // MW.165
import { CONSTRAINTS } from './sketch.js';
import { addDim, addMark, modelShape, dimText, textLine, holeInfo, drawMark } from './drawing-dims.js';

const ORDER = ['front', 'top', 'right'];
/** The views of a composed sheet the commands may use, the main ones first (no pictorial, detail or flat pattern views). */
export function workViews(maps, only = null) {
  const list = Object.values(maps).filter((m) => m.basis && m.kind !== 'iso' && m.kind !== 'detail' && !m.unfold && (!only || m.id === only));
  const rank = (m) => (ORDER.includes(m.id) ? ORDER.indexOf(m.id) : m.kind === 'section' ? 8 : 5);
  return list.sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id));
}

/** Every dimension the part itself holds → [{ src, name }]. */
export function modelSources(model) {
  const out = [];
  const built = (f) => !f.suppressed && (!model.results || !model.results.get || !model.results.get(f.id) || model.results.get(f.id).status === 'ok');
  for (const f of model.part.features) {
    if (!built(f)) continue;
    if (f.type === 'sketch' && f.sketch) {
      // a sketch nothing is made from is not part of the part
      const used = model.part.features.some((g) => g !== f && built(g) && JSON.stringify(g).includes('"' + f.id + '"'));
      if (!used) continue;
      for (const c of f.sketch.constraints) if (CONSTRAINTS[c.type]?.dim) out.push({ src: { f: f.id, k: c.id }, name: f.name });
    }
    if (f.type === 'extrude' && !f.two && (f.end === undefined || f.end === 'blind' || f.end === 'mid')) out.push({ src: { f: f.id, field: 'depth' }, name: f.name });
    if (f.type === 'fillet' && f.by !== 'width') out.push({ src: { f: f.id, field: 'r' }, name: f.name });
    if (f.type === 'chamfer') out.push({ src: { f: f.id, field: 'chamfer' }, name: f.name });
  }
  return out;
}
const sameSrc = (a, b) => a.f === b.f && a.k === b.k && a.field === b.field;

/** The figure and place a model dimension is remembered by, should its source go. */
export function lastOf(m, g, map) {
  const at = g.shape === 'linear' ? [(g.a[0] + g.b[0]) / 2, (g.a[1] + g.b[1]) / 2] : g.shape === 'radial' ? g.c : g.shape === 'leader' ? g.to : g.lines[0][0];
  return { value: g.value, text: textLine(dimText({ ...m, tol: undefined, pre: undefined, post: undefined, paren: false, basic: false }, { ...g, tol: undefined, lost: false })), at: [Math.round(at[0] * 1e4) / 1e4, Math.round(at[1] * 1e4) / 1e4] };
}

/** The inside of a composed sheet's border, for tidy. */
export const insideBorder = (sheet) => [11, 11, sheet.w - 11, sheet.h - 11];

/** Bring the part's dimensions onto the sheet → { added: [ids], left: [{ src, name }] (no view here shows them true), there: n }. */
export function bringModelDims(drawing, maps, model, only = null) {
  const views = workViews(maps, only), added = [], left = [];
  let there = 0;
  for (const { src, name } of modelSources(model)) {
    if ((drawing.dims || []).some((m) => m.type === 'model' && sameSrc(m.src, src))) { there++; continue; }
    let hit = null;
    for (const map of views) {
      const g = modelShape(src, model, map);
      if (!g) continue;
      if (g.shape === 'linear' && Math.hypot(g.b[0] - g.a[0], g.b[1] - g.a[1]) < 1e-6) continue;
      hit = { g, map };
      break;
    }
    if (!hit) { left.push({ src, name }); continue; }
    const m = { view: hit.map.id, type: 'model', src, refs: [], off: [0, 0] };
    m.last = lastOf(m, hit.g, hit.map);
    added.push(addDim(drawing, m));
  }
  return { added, left, there };
}

/** The round edges of the part a view sees face-on → [{ anchor, uv, w, r }], the widest first. */
function facingCircles(model, map) {
  const out = [];
  const round = new Map(model.ix.faces.filter((f) => f.name && f.type === 'cylinder').map((f) => [f.name, f]));
  for (const e of model.ix.edges) {
    const c = A.circOf(e);
    if (!c || e.faces.includes('?') || Math.abs(V.dot(V.norm(c.n), map.basis.dir)) < 1 - 1e-6) continue;
    const cyl = e.faces.find((n) => round.has(n));
    const full = A.isClosed(e) || e.len >= Math.PI * c.r * 0.98;
    out.push({ anchor: { k: 'c', faces: e.faces, p: e.at, o: c.c, n: c.n, r: c.r }, uv: map.project(c.c), w: V.dot(c.c, map.basis.dir), r: c.r, cyl, full });
  }
  return out.sort((a, b) => b.r - a.r || b.w - a.w);
}

/** MW.165: the rings of holes a view sees face-on (drawing-bolt-circle.js), from the same round edges as the center marks. */
export const ringsIn = (model, map) => findRings(facingCircles(model, map).filter((c) => c.cyl && c.full));
/** A ring as a bolt circle (and a dimension on it) holds it. */
export function ringAnchor(ring) {
  const holes = ring.holes.map((h) => h.anchor), q = A.ringOf(holes);
  return q ? A.stored({ k: 'ring', holes, ...q }) : null;
}

/** Add a callout for every hole of the part that has none → { added: [ids], holes (Hole feature groups), noView }. */
export function autoCallouts(drawing, maps, model, only = null) {
  const added = [];
  const groups = new Map();
  for (const h of model.holes) { const k = h.feature + '|' + h.callout; (groups.get(k) || groups.set(k, []).get(k)).push(h); }
  const has = new Set((drawing.dims || []).filter((m) => m.type === 'callout').map((m) => {
    const r = A.resolveAnchor(model.ix, m.refs[0]), i = r && holeInfo(model, r, null);
    return i ? i.feature + '|' + i.callout : '';
  }));
  let noView = 0;
  for (const [key, holes] of groups) {
    if (has.has(key)) continue;
    let done = false;
    for (const map of workViews(maps, only)) {
      const rims = facingCircles(model, map).filter((c) => { const i = holeInfo(model, c.anchor, map.basis); return i && i.feature + '|' + i.callout === key; });
      if (!rims.length) continue;
      added.push(addDim(drawing, { view: map.id, type: 'callout', refs: [A.stored(rims[0].anchor)], off: [0, 0], last: { text: (holes.length > 1 ? holes.length + '× ' : '') + holes[0].callout.replace(/\n/g, ', ') } }));
      done = true;
      break;
    }
    if (!done) noView++;
  }
  return { added, holes: groups.size, noView };
}

/** Center marks and center lines on the views (all, or one) → { added: [ids] }. A place that already has one gets no second. */
export function autoMarks(drawing, maps, model, only = null) {
  const added = [];
  for (const map of workViews(maps, only)) {
    const places = [];
    const keyOf = (segs) => segs.map((g) => g.map((x) => x.toFixed(1)).join(',')).sort().join(';');
    const centers = [];
    const taken = (uv) => centers.some((c) => Math.hypot(c[0] - uv[0], c[1] - uv[1]) < 0.05);
    for (const m of (drawing.marks || []).filter((x) => x.view === map.id)) {
      if (m.kind === 'center') { const r = A.resolveAnchor(model.ix, m.refs[0], map.basis.dir) || m.refs[0]; centers.push(map.project(r.o)); }
      else if (m.kind === 'boltCircle') { const r = A.resolveAnchor(model.ix, m.refs[0], map.basis.dir) || m.refs[0]; for (const h of r.holes) centers.push(map.project(h.o)); }
      else places.push(keyOf(drawMark({ ...m, past: undefined }, { refs: [A.resolveAnchor(model.ix, m.refs[0], map.basis.dir)] }, map)));
    }
    for (const ring of drawing.rings ? ringsIn(model, map).filter(plainRing) : []) {   // MW.165
      const a = !ring.holes.some((h) => taken(h.uv)) && ringAnchor(ring);
      if (!a) continue;
      added.push(addMark(drawing, { view: map.id, kind: 'boltCircle', refs: [a] }));
      centers.push(...ring.holes.map((h) => h.uv));
    }
    for (const c of facingCircles(model, map)) {
      if (!c.cyl || !c.full || taken(c.uv)) continue;
      centers.push(c.uv);
      added.push(addMark(drawing, { view: map.id, kind: 'center', refs: [A.stored(c.anchor)] }));
    }
    for (const a of A.viewCandidates(model.ix, map.basis).axes) {
      // only a whole round face (a hole, a boss, a shaft) has a center line
      if (!model.ix.edges.some((e) => e.faces.includes(a.anchor.face) && A.circOf(e) && (A.isClosed(e) || e.len >= Math.PI * A.circOf(e).r * 0.98))) continue;
      const mark = { view: map.id, kind: 'axis', refs: [A.stored(a.anchor)] };
      const key = keyOf(drawMark(mark, { refs: [a.anchor] }, map));
      if (!key || places.includes(key)) continue;
      places.push(key);
      added.push(addMark(drawing, mark));
    }
  }
  return { added };
}

// ---------------------------------------------------------------- tidy
const overlap = (a, b) => a[0] < b[2] - 0.3 && a[2] > b[0] + 0.3 && a[1] < b[3] - 0.3 && a[3] > b[1] + 0.3;

/**
 * Lay the dimensions of a composed sheet out again. `items` = sheet.dims, `maps` = sheet.maps; `ids` (a Set) limits which
 * move, the others stay and are kept clear of. overall: the sheet's own overall dimensions are drawn; bounds [x0, y0, x1, y1]:
 * the inside of the border, which a leader's figure stays in. → how many moved.
 */
export function tidy(drawing, items, maps, { ids = null, overall = true, bounds = null } = {}) {
  let moved = 0;
  const byId = new Map((drawing.dims || []).map((m) => [m.id, m]));
  const set = (item, L) => {
    const m = byId.get(item.id);
    const off = [Math.round((L[0] - item.ref[0]) * 100) / 100, Math.round((L[1] - item.ref[1]) * 100) / 100];
    if (Math.abs(off[0] - m.off[0]) > 0.005 || Math.abs(off[1] - m.off[1]) > 0.005) { m.off = off; moved++; }
  };
  const mine = (it) => !it.missing && byId.has(it.id) && (!ids || ids.has(it.id));
  for (const map of Object.values(maps)) {
    const here = items.filter((it) => it.view === map.id && !it.missing);
    if (!here.some(mine)) continue;
    const box = [map.x, map.y, map.x + map.w, map.y + map.h], cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2;
    const figures = here.filter((it) => !mine(it)).map((it) => it.box);
    // straight rows below and above, left and right
    const rows = new Map();
    // is another view close on that side (axis 0 = x, 1 = y; side +1 = right or above)? Rows then go to the free side.
    const crowded = (axis, side) => Object.values(maps).some((o) => {
      if (o === map) return false;
      const a = [o.x, o.y, o.x + o.w, o.y + o.h], other = 1 - axis;
      if (a[other] >= box[other + 2] - 0.5 || a[other + 2] <= box[other] + 0.5) return false;
      const gap = side > 0 ? a[axis] - box[axis + 2] : box[axis] - a[axis + 2];
      return gap > -0.5 && gap < 28;
    });
    const level = (it) => it.shape === 'linear' && Math.abs(it.dir[0]) > 0.999;
    const upright = (it) => it.shape === 'linear' && Math.abs(it.dir[1]) > 0.999;
    const straight = here.filter((it) => mine(it) && (level(it) || upright(it)));
    const spanOf = (it, i) => { const a = Math.min(it.s[0][i], it.s[1][i]), b = Math.max(it.s[0][i], it.s[1][i]), mid = (a + b) / 2, half = Math.max(b - a, it.w + 2) / 2; return [mid - half, mid + half, b - a]; };
    straight.sort((a, b) => spanOf(a, level(a) ? 0 : 1)[2] - spanOf(b, level(b) ? 0 : 1)[2] || spanOf(a, level(a) ? 0 : 1)[0] - spanOf(b, level(b) ? 0 : 1)[0] || a.id.localeCompare(b.id));
    for (const it of straight) {
      const flat = level(it), i = flat ? 0 : 1, j = 1 - i, m = byId.get(it.id);
      const centre = flat ? cy : cx;
      const now = it.ref[j] + m.off[j];
      const placed = Math.hypot(m.off[0], m.off[1]) > 0.01;
      let side = placed ? (now >= centre ? 1 : -1) : flat ? (it.ref[j] > centre + 0.3 * (box[3] - box[1]) ? 1 : -1) : (it.ref[j] > centre + 0.3 * (box[2] - box[0]) ? 1 : -1);
      if (crowded(j, side) && !crowded(j, -side)) side = -side;
      const key = (flat ? 'h' : 'v') + side;
      const list = rows.get(key) || rows.set(key, []).get(key);
      const [lo, hi] = spanOf(it, i);
      let n = list.findIndex((r) => r.every(([a, b]) => hi <= a + 0.3 || lo >= b - 0.3));
      if (n < 0) { n = list.length; list.push([]); }
      list[n].push([lo, hi]);
      // clear of the overall dimensions the sheet draws below the front view and left of the front and top views
      const own = overall && side < 0 && ((flat && map.id === 'front') || (!flat && (map.id === 'front' || map.id === 'top')));
      const first = own ? (flat ? 22 : 16) : 10;
      const edge = flat ? (side > 0 ? box[3] : box[1]) : (side > 0 ? box[2] : box[0]);
      const L = [0, 0];
      L[i] = it.ref[i];
      L[j] = edge + side * (first + n * 8);
      set(it, L);
      const w = flat ? it.w : it.h, h = flat ? it.h : it.w;
      figures.push([L[0] - w / 2, L[1] - (flat ? 0 : h / 2), L[0] + w / 2, L[1] + (flat ? h + 1.2 : h / 2)]);
    }
    // slanted ones: square to their line, away from the middle of the view
    for (const it of here.filter((x) => mine(x) && x.shape === 'linear' && !level(x) && !upright(x))) {
      let n = [-it.dir[1], it.dir[0]];
      if ((it.ref[0] - cx) * n[0] + (it.ref[1] - cy) * n[1] < 0) n = [-n[0], -n[1]];
      const reach = Math.max(...[[box[0], box[1]], [box[2], box[1]], [box[0], box[3]], [box[2], box[3]]].map((p) => (p[0] - it.ref[0]) * n[0] + (p[1] - it.ref[1]) * n[1]));
      set(it, [it.ref[0] + n[0] * (Math.max(0, reach) + 8), it.ref[1] + n[1] * (Math.max(0, reach) + 8)]);
    }
    // leaders: out of the view toward the nearest corner, stepped further while a figure is in the way
    const leaders = here.filter((x) => mine(x) && (x.shape === 'radial' || x.shape === 'leader')).sort((a, b) => b.ref[1] - a.ref[1] || a.ref[0] - b.ref[0] || a.id.localeCompare(b.id));
    for (const it of leaders) {
      const first = [it.ref[0] >= cx - 0.01 ? 1 : -1, it.ref[1] >= cy - 0.01 ? 1 : -1];
      let L = null;
      const within = (f) => !bounds || (f[0] >= bounds[0] && f[1] >= bounds[1] && f[2] <= bounds[2] && f[3] <= bounds[3]);
      const figAt = (p, sx) => [sx > 0 ? p[0] : p[0] - it.w - 2, p[1], sx > 0 ? p[0] + it.w + 2 : p[0], p[1] + it.h + 1.5];
      for (const [sx, sy] of [first, [first[0], -first[1]], [-first[0], first[1]], [-first[0], -first[1]]]) {
        const u = [sx * Math.SQRT1_2, sy * Math.SQRT1_2];
        const tx = ((sx > 0 ? box[2] : box[0]) - it.ref[0]) / u[0], ty = ((sy > 0 ? box[3] : box[1]) - it.ref[1]) / u[1];
        let k = Math.max(0, Math.min(tx, ty)) + 7;
        for (let step = 0; step < 4 && !L; step++, k += 6) {
          const p = [it.ref[0] + u[0] * k, it.ref[1] + u[1] * k];
          const fig = figAt(p, sx);
          if (within(fig) && !figures.some((f) => overlap(f, fig))) { L = p; figures.push(fig); }
        }
        if (L) break;
      }
      if (!L) {   // no clear place: out toward the first corner, pulled inside the border
        L = [it.ref[0] + first[0] * 20, it.ref[1] + first[1] * 20];
        if (bounds) {
          const fig = figAt(L, L[0] >= it.ref[0] ? 1 : -1);
          L = [L[0] + Math.max(0, bounds[0] - fig[0]) - Math.max(0, fig[2] - bounds[2]), L[1] + Math.max(0, bounds[1] - fig[1]) - Math.max(0, fig[3] - bounds[3])];
        }
        figures.push(figAt(L, L[0] >= it.ref[0] ? 1 : -1));
      }
      set(it, L);
    }
  }
  return moved;
}

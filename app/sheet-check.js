/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-check.js — 0.14 MW.294: Check sheet metal. One review of a built sheet metal part: what a shop would send back, where it is
 * and, for the plain cases, the one number that mends it. DOM-free; the panel is sheet-check-ui.js.
 *
 *   checkSheetMetal(part, regen, limits?, opts?) → { items, flat, stock } — items: [{ code, severity: 'error'|'warning', featureId,
 *       where: { point: [x,y,z] | null (on the folded part), flat: [x,y] | null, radius }, value, limit, name?, why?, fix?: { featureId, key, value } }]
 *   Rules: radius-small, flange-short, hole-near-bend, form-near-bend, no-relief, walls-clash, flat-overlap, flat-too-big, no-flat, bump-strip, loft-strip.
 *   applyFix(part, item) → true when the feature's own number was set (the caller makes the undo step).
 *   limitsOf(part), defaultLimits(), cleanSheetCheck(j): the limits table and the stock size kept in the part (part.sheetCheck).
 *
 * The factors are starting values of ours, not a standard and not a maker's figure: the panel and the help say "check with your shop".
 * Nothing here blocks saving, exporting or Lay it flat; a check stores nothing but the table and the stock size.
 * Hole distances are measured on the flat pattern (the folded mesh is faceted). Walls clash when the middle surfaces of two walls
 * that are not neighbours across a bend cross.
 */
import { SHEET_TYPE_LIST, SHEET_STARTS, bumpPlan, bendOf } from './sheetmetal.js';
import { sheetState, flatFromRegen } from './sheet-unfold.js';
import { arcPoints } from './sheet-flat.js';
import { insideLoops } from './sketch.js';
import * as V from './vec.js';
import { t } from './i18n.js';
import { rollSpot } from './sheet-roll.js';

const EPS = 1e-9;
const up4 = (v) => Math.ceil(v * 1e4 - 1e-6) / 1e4;   // a fix lands on the limit, never a hair under it
const round = (v) => +(+v).toFixed(4);

export { DEFAULT_ROWS, defaultLimits, cleanSheetCheck, limitsOf, rowOf };
import { DEFAULT_ROWS, defaultLimits, cleanSheetCheck, limitsOf, rowOf, stretchLimit } from './sheet-limits.js';
export const hasSheet = (part) => part.features.some((f) => SHEET_TYPE_LIST.includes(f.type) && !f.suppressed);

// ---------------------------------------------------------------- 2-D helpers (flat pattern)
const segDist = (p, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  const k = l2 < EPS ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
  return Math.hypot(p[0] - a[0] - k * dx, p[1] - a[1] - k * dy);
};
const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const segsCross = (a, b, c, d) => cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0;
const segSegDist = (a, b, c, d) => (segsCross(a, b, c, d) ? 0 : Math.min(segDist(a, c, d), segDist(b, c, d), segDist(c, a, b), segDist(d, a, b)));

/** The holes of a flat: [{ circle: { c, r } } | { edges: [[a, b], …], c: centre of its box }] — every closed piece that lies inside another. */
export function holesOf(flat) {
  const tol = 1e-3 * Math.max(1, flat.box.x1 - flat.box.x0, flat.box.y1 - flat.box.y0) * 0.01 + 1e-4;
  const circles = flat.segs.filter((s) => s.type === 'circle');
  const rest = flat.segs.filter((s) => s.type !== 'circle');
  // join the other pieces into loops by their ends
  const pieces = rest.map((s) => (s.type === 'line' ? [s.a, s.b] : s.type === 'poly' ? s.pts : arcPoints(s, 16)));
  const parent = pieces.map((_, i) => i);
  const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const ends = pieces.map((p) => [p[0], p[p.length - 1]]);
  for (let i = 0; i < pieces.length; i++) for (let j = i + 1; j < pieces.length; j++) {
    if (ends[i].some((a) => ends[j].some((b) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= tol))) parent[find(i)] = find(j);
  }
  const groups = new Map();
  pieces.forEach((p, i) => { const g = find(i); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(p); });
  const comps = [...groups.values()].map((ps) => {
    const pts = ps.flat();
    const bx = { x0: Math.min(...pts.map((p) => p[0])), x1: Math.max(...pts.map((p) => p[0])), y0: Math.min(...pts.map((p) => p[1])), y1: Math.max(...pts.map((p) => p[1])) };
    const edges = [];
    for (const p of ps) for (let i = 0; i + 1 < p.length; i++) edges.push([p[i], p[i + 1]]);
    return { box: bx, edges };
  });
  const inBox = (inner, outer) => inner.x0 >= outer.x0 - tol && inner.x1 <= outer.x1 + tol && inner.y0 >= outer.y0 - tol && inner.y1 <= outer.y1 + tol;
  const items = [
    ...circles.map((c) => ({ circle: { c: c.c, r: c.r }, box: { x0: c.c[0] - c.r, x1: c.c[0] + c.r, y0: c.c[1] - c.r, y1: c.c[1] + c.r } })),
    ...comps.map((c) => ({ edges: c.edges, box: c.box })),
  ];
  const sameBox = (a, b) => Math.abs(a.x0 - b.x0) + Math.abs(a.x1 - b.x1) + Math.abs(a.y0 - b.y0) + Math.abs(a.y1 - b.y1) < tol * 4;
  return items.filter((it, i) => items.some((o, j) => j !== i && inBox(it.box, o.box) && !sameBox(it.box, o.box)));
}
const holeDistance = (h, a, b) => (h.circle ? Math.max(0, segDist(h.circle.c, a, b) - h.circle.r) : Math.min(...h.edges.map(([c, d]) => segSegDist(c, d, a, b))));

// ---------------------------------------------------------------- where things are on the folded part
const panelsOf = (state) => state.pieces.filter((p) => p.k === 'panel' && !p.virtual && p.region?.length && p.o);
const pieceById = (state, id) => state.pieces.find((p) => p.id === id);
const midPoint = (pc, th) => V.add(pc.o, V.mul(pc.nB, th / 2));
/** The folded point under a spot of the flat: on a wall whose flat frame holds it; else null. */
function foldedAt(state, pt) {
  for (const pc of panelsOf(state)) {
    if (!pc.flat) continue;
    const { fo, fx, fy } = pc.flat, det = fx[0] * fy[1] - fx[1] * fy[0];
    if (Math.abs(det) < 1e-12) continue;
    const dx = pt[0] - fo[0], dy = pt[1] - fo[1];
    const a = (dx * fy[1] - dy * fy[0]) / det, b = (fx[0] * dy - fx[1] * dx) / det;
    if (insideLoops(pc.region, [a, b])) return V.add(pc.o, V.add(V.mul(pc.x, a), V.add(V.mul(pc.y, b), V.mul(pc.nB, state.t / 2))));
  }
  return null;
}
/** The middle of a feature's own bend or wall on the folded part. */
function featureSpot(state, id) {
  const bends = state.pieces.filter((p) => p.k === 'bend' && p.fid === id && p.j);
  const walls = state.pieces.filter((p) => p.k === 'panel' && p.feat === id && p.j);
  const pc = bends[0] || walls[0];
  return pc ? { point: pc.j.slice(), flat: null, radius: Math.max(4 * state.t, bends[0] ? (bends[0].r3 || 0) * 3 : 0) } : null;
}

// ---------------------------------------------------------------- walls that cross
function wallClashes(state, part) {
  const th = state.t, panels = panelsOf(state).slice(0, 300);
  const adj = new Set(), key = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
  for (const pc of state.pieces) {
    if (pc.k !== 'panel' || !pc.parent) continue;
    const bend = pieceById(state, pc.parent);
    if (bend?.k === 'bend' && bend.parent) adj.add(key(pc.id, bend.parent));
    else if (bend) adj.add(key(pc.id, bend.id));
  }
  // walls the person closed on purpose with Corner share their corner: left out
  const closed = new Set(part.features.filter((f) => f.type === 'sheetcorner' && !f.suppressed).flatMap((f) => f.flanges || []));
  const loops3 = (pc) => pc.region.map((loop) => loop.map(([a, b]) => V.add(pc.o, V.add(V.mul(pc.x, a), V.add(V.mul(pc.y, b), V.mul(pc.nB, th / 2))))));
  const hits = (A, B) => {   // an edge of A through the middle surface of B
    const n = B.nB, o = midPoint(B, th);
    for (const loop of loops3(A)) for (let i = 0; i < loop.length; i++) {
      const p = loop[i], q = loop[(i + 1) % loop.length];
      const d0 = V.dot(V.sub(p, o), n), d1 = V.dot(V.sub(q, o), n);
      if (!(d0 * d1 < 0) || Math.min(Math.abs(d0), Math.abs(d1)) < 1e-4) continue;
      const x = V.add(p, V.mul(V.sub(q, p), d0 / (d0 - d1)));
      const l = V.sub(x, B.o);
      const a = V.dot(l, B.x), b = V.dot(l, B.y);
      if (insideLoops(B.region, [a, b])) return x;
    }
    return null;
  };
  const out = [];
  for (let i = 0; i < panels.length; i++) for (let j = i + 1; j < panels.length; j++) {
    const A = panels[i], B = panels[j];
    if (adj.has(key(A.id, B.id))) continue;
    if (closed.has(A.feat) && closed.has(B.feat)) continue;
    const x = hits(A, B) || hits(B, A);
    if (x) out.push({ A, B, at: x });
  }
  return out;
}

/** How wide a flat strip is at its widest: the farthest corner from the line of its longest edge. */
function wideAt(loop) {
  let a = loop[0], b = loop[0], long = 0;
  loop.forEach((p, i) => { const q = loop[(i + 1) % loop.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > long) { long = l; a = p; b = q; } });
  return Math.max(...loop.map((p) => Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / (long || 1)));
}

// ---------------------------------------------------------------- the check
/**
 * `regen` is the part's build (kernel.regenerate). `limits` the table (limitsOf(part) when left out). Returns { items, flat, stock, sheet }:
 * sheet false when the part has no sheet metal that built.
 */
export function checkSheetMetal(part, regen, limits = limitsOf(part), opts = {}) {
  const row = rowOf(limits), items = [];
  const out = { items, flat: null, stock: limits.stock, sheet: false, row };
  if (!hasSheet(part)) return out;
  out.sheet = true;
  const found = regen ? sheetState(part, regen) : null;
  const state = found?.state || null;
  const th = state?.t ?? 0;
  const feat = (id) => part.features.find((f) => f.id === id);
  const built = (f) => f && !f.suppressed && regen?.results.get(f.id)?.status === 'ok';
  const add = (it) => { items.push({ severity: 'warning', where: null, ...it }); };
  const spot = (id) => (state ? featureSpot(state, id) : null);

  if (state) {
    const base = found.base;
    // ---- 1 radius-small: the inside radius of the bends, each reported on the feature that owns the number
    const owners = new Map();
    for (const b of state.pieces) {
      if (b.k !== 'bend' || b.virtual || !(b.r >= 0)) continue;
      const f = feat(b.fid);
      if (!f || f.type === 'sheethem' || f.type === 'sheetseam' || f.type === 'sheetrip' || f.type === 'sheetcorner') continue;
      const own = (f.type === 'sheetjog' || f.type === 'sheetbend' || f.type === 'sheetjoin') && f.r !== null ? f : f.type === 'sheetconvert' ? f : base;
      const o = owners.get(own.id) || { f: own, r: Infinity, at: b.fid };
      if (b.r < o.r) { o.r = b.r; o.at = b.fid; }
      owners.set(own.id, o);
    }
    const minR = row.r * th;
    for (const { f, r, at } of owners.values()) if (r < minR - 1e-9) add({ code: 'radius-small', featureId: f.id, where: spot(at), value: round(r), limit: round(minR), fix: { featureId: f.id, key: f.type === 'sheetconvert' && f.bendR !== null && f.bendR !== undefined ? 'bendR' : 'r', value: up4(minR) } });   // MW.896: the radius the bends were rebuilt with
    // ---- 12 contour rolls (0.16 MW.1430): the radius rolled to, the corners of its section, and the stretch of an unrolled one
    for (const pc of state.pieces) {
      if (pc.k !== 'roll') continue;
      const where = { point: rollSpot(pc), flat: null, radius: 8 * th };
      if (pc.rollR < minR - 1e-9) add({ code: 'roll-radius', featureId: pc.fid, where, name: pc.name, value: round(pc.rollR), limit: round(minR) });
      if (pc.cuts.some((c) => c.corner) && pc.r < minR - 1e-9 && !items.some((i) => i.code === 'radius-small' && i.featureId === base.id)) add({ code: 'radius-small', featureId: base.id, where, value: round(pc.r), limit: round(minR), fix: { featureId: base.id, key: 'r', value: up4(minR) } });
      const worst = Math.max(pc.un.stretch, pc.un.shrink), most = stretchLimit(limits);
      if (worst > most + 1e-9) add({ code: 'roll-stretch', featureId: pc.fid, where, name: pc.name, value: round(worst), limit: round(most) });
    }
    // ---- 2 flange-short, 4 no-relief
    for (const f of part.features) {
      if (!built(f)) continue;
      if (f.type === 'sheetflange' || f.type === 'sheetmiter') {
        const bend = state.pieces.find((p) => p.k === 'bend' && p.fid === f.id);
        const r = bend ? bend.r : base.r;
        const used = f.segments ? Math.min(...f.segments.map((x) => x.length)) : regen.results.get(f.id)?.info?.lengthUsed ?? f.length;
        const need = row.f * th + r;
        if (used < need - 1e-9) add({ code: 'flange-short', featureId: f.id, where: spot(f.id), name: f.name, value: round(used), limit: round(need), ...(f.type === 'sheetflange' && !f.upTo && !f.segments && !f.profile ? { fix: { featureId: f.id, key: 'length', value: up4(need) } } : {}) });
      }
      if (f.type === 'sheetflange' && f.relief === 'none' && !f.segments) {
        // how far the bend stops short of the edge's ends: the offsets, or (with an outline) what its bend side leaves
        const i = regen.results.get(f.id)?.info, short = f.profile ? (i ? i.edgeLen - i.run : 0) : Math.max(...f.offsets);
        if (short > 1e-6) add({ code: 'no-relief', featureId: f.id, where: spot(f.id), name: f.name, value: round(short), limit: 0, fix: { featureId: f.id, key: 'relief', value: 'rect' } });
      }
    }
    // ---- 11 bump-strip (0.16): a row of small bends whose strips are under this material's smallest flange
    for (const f of part.features) {
      if (f.type !== 'sheetbend' || !f.bump || !built(f)) continue;
      const min = row.f * th, plan = bumpPlan(f.angle, f.bump.radius, th, f.r ?? base.r ?? state.r, f.bump, { k: state.k, minFlange: min, allow: (a) => bendOf(state, a, f.r ?? state.r).ba });
      if (plan.why === 'flange') add({ code: 'bump-strip', featureId: f.id, where: spot(f.id), name: f.name, value: round(plan.strip), limit: round(min) });
    }
    // ---- 13 loft-strip (0.16 MW.1431): bends of a lofted sheet closer together than the smallest flange
    for (const f of part.features) {
      if (f.type !== 'sheetloft' || f.output === 'formed' || !built(f)) continue;
      const min = row.f * th, widths = [];
      state.pieces.forEach((pc, i) => {
        if (pc.feat === f.id && pc.k === 'panel' && state.pieces[i - 1]?.k === 'bend' && state.pieces[i + 1]?.k === 'bend') widths.push(wideAt(pc.region[0]));
      });
      const narrow = widths.filter((w) => w < min - 1e-9);
      if (narrow.length) add({ code: 'loft-strip', featureId: f.id, where: spot(f.id), name: f.name, value: round(Math.min(...narrow)), limit: round(min), count: narrow.length });
    }
    // ---- 10 gusset (0.16): a gusset that no longer fits its bend (the bend is gone, a wall got shorter than its reach)
    for (const f of part.features) {
      const res = f.type === 'sheetgusset' && !f.suppressed ? regen.results.get(f.id) : null;
      if (res && res.status !== 'ok') add({ code: 'gusset', severity: 'error', featureId: f.id, where: spot(f.bend ? f.bend.slice(0, f.bend.lastIndexOf('.')) : ''), name: f.name, why: res.message, value: null, limit: null });
    }
    // ---- 5 walls-clash
    for (const c of wallClashes(state, part)) {
      const fa = feat(c.A.feat), fb = feat(c.B.feat);
      add({ code: 'walls-clash', severity: 'error', featureId: c.A.feat, where: { point: c.at, flat: null, radius: 4 * th }, name: `${fa?.name ?? ''} / ${fb?.name ?? ''}`, value: null, limit: null });
    }
  } else {
    add({ code: 'no-flat', severity: 'error', featureId: part.features.find((f) => SHEET_TYPE_LIST.includes(f.type) && !f.suppressed)?.id || null, why: failWhy(part, regen), value: null, limit: null });
    return out;
  }

  // ---- 14 form-bend (MW.1676): a shape across a bend that no longer fits after the bend or the sheet changed
  for (const f of part.features) {
    const r = regen?.results.get(f.id);
    if (f.type === 'sheetform' && f.place === 'bend' && !f.suppressed && r && r.status === 'error') add({ code: 'form-bend', severity: 'error', featureId: f.id, name: f.name, why: r.message || '', value: null, limit: null });
  }
  // ---- the flat pattern: 3 hole-near-bend, 6 flat-overlap, 7 flat-too-big, 8 no-flat
  let flat = null;
  try { flat = opts.flat || flatFromRegen(part, regen); } catch (e) {
    add({ code: 'no-flat', severity: 'error', featureId: found.base.id, why: e.message, value: null, limit: null });
    return out;
  }
  out.flat = flat;
  const holes = holesOf(flat);
  const seen = new Set();
  for (const b of flat.bends) {
    const need = row.h * th + b.r;
    for (let i = 0; i < holes.length; i++) {
      const d = holeDistance(holes[i], b.a, b.b);
      if (d >= need - 1e-9) continue;
      const k = i + '|' + b.fid;
      if (seen.has(k)) continue;
      seen.add(k);
      const c = holes[i].circle ? holes[i].circle.c : [(holes[i].box.x0 + holes[i].box.x1) / 2, (holes[i].box.y0 + holes[i].box.y1) / 2];
      add({ code: 'hole-near-bend', featureId: b.fid || found.base.id, where: { point: foldedAt(state, c) || spot(b.fid)?.point || null, flat: c, radius: holes[i].circle ? holes[i].circle.r * 2 : 4 * th }, value: round(d), limit: round(need), name: holes[i].circle ? t('sheet.check.hole_round', { d: round(holes[i].circle.r * 2) }) : t('sheet.check.hole_cut') });
    }
  }
  // ---- 9 form-near-bend: a formed shape nearer a bend line than the hole rule asks (factor × thickness + bend radius)
  for (const fm of flat.forms || []) {
    if (fm.kind === 'gusset' || fm.onBend) continue;   // 0.16: a gusset, or a shape pressed across a bend (MW.1676), is meant to cross it
    for (const b of flat.bends) {
      const need = row.h * th + b.r;
      const d = b.arc ? Infinity : Math.min(...fm.outline.map((p, i) => segSegDist(p, fm.outline[(i + 1) % fm.outline.length], b.a, b.b)));
      if (d >= need - 1e-9) continue;
      add({ code: 'form-near-bend', featureId: fm.fid, where: { point: foldedAt(state, fm.centre) || spot(fm.fid)?.point || null, flat: fm.centre, radius: 4 * th }, value: round(d), limit: round(need), name: fm.name });
    }
  }
  if (flat.overlap) add({ code: 'flat-overlap', severity: 'error', featureId: found.base.id, value: null, limit: null });
  const stock = limits.stock;
  if (stock) {
    const w = flat.box.x1 - flat.box.x0, h = flat.box.y1 - flat.box.y0;
    const fits = (w <= stock.w + 1e-9 && h <= stock.h + 1e-9) || (w <= stock.h + 1e-9 && h <= stock.w + 1e-9);   // turned 90 degrees too
    if (!fits) add({ code: 'flat-too-big', severity: 'error', featureId: found.base.id, value: `${round(w)} × ${round(h)}`, limit: `${round(stock.w)} × ${round(stock.h)}` });
  }
  const rank = { error: 0, warning: 1 };
  items.sort((a, b) => rank[a.severity] - rank[b.severity]);
  return out;
}

/** Why the part does not unfold: the first feature that did not build, in its own words. */
function failWhy(part, regen) {
  for (const f of part.features) {
    const r = regen?.results.get(f.id);
    if (r && r.status !== 'ok' && !f.suppressed && (SHEET_TYPE_LIST.includes(f.type) || SHEET_STARTS.includes(f.type))) return `${f.name}: ${r.message || ''}`.trim();
  }
  return t('sheet.flat.no_base');
}
export const closesOnItself = (part, regen) => part.features.some((f) => f.type === 'sheetconvert' && regen?.results.get(f.id)?.status === 'error');

/** Mend one plain case: the feature's own number. → true when set. The caller makes the undo step (and builds again). */
export function applyFix(part, item) {
  const fx = item?.fix;
  const f = fx && part.features.find((x) => x.id === fx.featureId);
  if (!f || !(fx.key in f)) return false;
  f[fx.key] = fx.value;
  return true;
}

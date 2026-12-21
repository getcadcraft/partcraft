/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-onestep.js (0.14 MW.252): Drawing in one step, DOM-free. A sheet with the front, top, right and isometric views,
 * the part's own dimensions, hole callouts and center marks, laid out in rows (drawing-dim-auto.js does those).
 *
 *   const plan = prepare(part.drawing || null)            the drawing to be, with its views (a new sheet when there is one)
 *   const data = views of plan.drawing                    meshViews() or the exact kernel's, as for any drawing
 *   const out  = fill(plan, data, model, { compose, size, scale, views })
 *   out.drawing  → what part.drawing becomes (one undo step is the caller's); out.report says what was placed
 *
 * The sheet and scale come from the part's box: a standard scale (ISO 5455) only, with room kept round the views for the
 * dimension rows. Several choices are tried and the first whose figures neither lie on each other nor leave the border wins.
 */
import { SCALES, PAPERS, paperOf } from './drawing.js';
import * as DM from './drawing-model.js';
import { bringModelDims, autoCallouts, autoMarks, tidy, insideBorder } from './drawing-dim-auto.js';

export const ONE_STEP_VIEWS = ['front', 'top', 'right', 'iso'];

const BORDER = 10;                // sheet border inset (drawing.js)
const TITLE_W = 180, TITLE_H = 40;
/** Millimeters kept for dimensions: left of and below the views, between two views, right of and above the last one. */
const ROOM = { left: 30, below: 32, gap: 30, gapY: 42, right: 24, top: 20 };   // gapY: dimension rows and the view's name
const ROOMY = { left: 40, below: 46, gap: 44, gapY: 58, right: 34, top: 30 };

const clone = (x) => JSON.parse(JSON.stringify(x));

/** The drawing to be: `base` (part.drawing or null) is never changed. With a drawing already, the views go on a new sheet. */
export function prepare(base) {
  const drawing = base ? clone(base) : { section: null, detail: null, notes: [], rings: true };   // MW.165
  if (!base) return { drawing, added: false, sheetId: 's1', ids: Object.fromEntries(ONE_STEP_VIEWS.map((k) => [k, k])) };
  const sheetId = DM.addSheet(drawing);
  const ids = {};
  for (const std of ONE_STEP_VIEWS) ids[std] = DM.addView(drawing, { type: 'standard', std }, sheetId);
  return { drawing, added: true, sheetId, ids };
}

const sizeOf = (box) => [box.u1 - box.u0, box.v1 - box.v0];

/**
 * Where the four views go on paper `key` at scale `s` → { at: { std: [x, y] (middle of the view) }, isoScale } or null when
 * they do not fit with `room` round them. `first`: first-angle projection (top below the front view, right view on its left).
 */
export function layoutAt(boxes, key, s, { first = false, room = ROOM, revH = 0 } = {}) {
  const [W, H] = paperOf(key);
  const [fw, fh] = sizeOf(boxes.front).map((v) => v * s), [tw, th] = sizeOf(boxes.top).map((v) => v * s), [rw, rh] = sizeOf(boxes.right).map((v) => v * s);
  const titleX = W - BORDER - TITLE_W, titleTop = BORDER + TITLE_H + 6;
  const colW = Math.max(fw, tw);
  const frontX = first ? BORDER + room.left + rw + room.gap : BORDER + room.left;
  const rightX = first ? BORDER + room.left : BORDER + room.left + colW + room.gap;
  // the lower row may reach down beside the title block, not over it
  const reaches = Math.max(frontX + colW, rightX + rw) + 4 > titleX;
  const low = (reaches ? titleTop : BORDER) + room.below;
  const gapY = room.gapY ?? room.gap;
  const frontY = first ? low + th + gapY : low;
  const topY = first ? low : low + fh + gapY;
  const rightY = frontY;
  const upper = first ? frontY + Math.max(fh, rh) : topY + th;
  if (upper + room.top > H - BORDER - revH) return null;
  if (Math.max(frontX + colW, rightX + rw) + room.right > W - BORDER) return null;
  const mid = (x, y, w, h) => [Math.round((x + w / 2) * 100) / 100, Math.round((y + h / 2) * 100) / 100];
  const at = { front: mid(frontX, frontY, fw, fh), top: mid(frontX, topY, tw, th), right: mid(rightX, rightY, rw, rh) };
  // the pictorial view: the largest free corner, at the sheet's scale or a smaller standard one
  const [iw, ih] = sizeOf(boxes.iso);
  const topEdge = H - BORDER - 8 - revH, rightEdge = W - BORDER - 8;
  const spots = first
    ? [[frontX + colW + room.gap, titleTop + 8, rightEdge, topEdge]]
    : [[BORDER + room.left + colW + room.gap, rightY + rh + room.gap, rightEdge, topEdge], [rightX + rw + room.gap, titleTop + 8, rightEdge, topEdge]];
  let iso = null;
  for (const q of SCALES.filter((v) => v <= s + 1e-12)) {
    const w = iw * q, h = ih * q;
    const sp = spots.find((p) => w <= p[2] - p[0] && h + 10 <= p[3] - p[1]);
    if (sp) { iso = { scale: q, at: mid(sp[0] + (sp[2] - sp[0] - w) / 2, sp[1] + 10 + (sp[3] - sp[1] - 10 - h) / 2, w, h) }; break; }
  }
  if (iso) at.iso = iso.at;
  return { at, isoScale: iso ? iso.scale : null };
}

/**
 * The sheets and scales worth trying, best first → [{ size, scale, at, isoScale }]. A part that goes on A4, A3 or A2 at full
 * size or larger takes the smallest of them; a larger part takes A3 (then A2 to A0) at the largest standard scale that fits.
 * `size` and `scale` fix either one.
 */
export function sheetChoices(boxes, { size = null, scale = null, first = false, revH = 0 } = {}) {
  const fits = (key, room) => {
    for (const s of scale ? [scale] : SCALES) {
      const L = layoutAt(boxes, key, s, { first, room, revH });
      // a pictorial view much smaller than the others (or none) says the sheet is too tight, unless the scale is the person's
      if (L && (scale || (L.isoScale && L.isoScale >= s / 5 - 1e-12))) return { size: key, scale: s, ...L };
    }
    return null;
  };
  const out = [];
  const take = (c) => { if (c && !out.some((q) => q.size === c.size && q.scale === c.scale && q.at.front[0] === c.at.front[0])) out.push(c); };
  if (size) { take(fits(size, ROOM)); take(fits(size, ROOMY)); }
  else {
    for (const key of ['a4', 'a3', 'a2']) { const c = fits(key, ROOM); if (c && c.scale >= 1) take(c); }
    for (const key of ['a3', 'a2', 'a1', 'a0']) take(fits(key, ROOM));
    for (const key of ['a3', 'a2', 'a1']) take(fits(key, ROOMY));
  }
  if (!out.length) {   // the fixed size or scale cannot hold the views with room: the nearest that holds them at all
    const key = size || 'a0', s = scale || SCALES[SCALES.length - 1];
    const L = layoutAt(boxes, key, s, { first, room: { left: 14, below: 24, gap: 12, right: 8, top: 8 }, revH });
    out.push({ size: key, scale: s, ...(L || { at: {}, isoScale: null }), tight: true });
  }
  return out;
}

const overlap = (a, b) => a[0] < b[2] - 0.3 && a[2] > b[0] + 0.3 && a[1] < b[3] - 0.3 && a[3] > b[1] + 0.3;

/** The figure boxes the sheet's own overall dimensions take (drawing.js draws them below and left of the first sheet's views). */
function overallBoxes(maps) {
  const out = [];
  const figure = 12;
  if (maps.front) {
    const m = maps.front;
    out.push([m.x + m.w / 2 - figure / 2, m.y - 13, m.x + m.w / 2 + figure / 2, m.y - 9]);
    out.push([m.x - 13, m.y + m.h / 2 - figure / 2, m.x - 9, m.y + m.h / 2 + figure / 2]);
  }
  if (maps.top) { const m = maps.top; out.push([m.x - 13, m.y + m.h / 2 - figure / 2, m.x - 9, m.y + m.h / 2 + figure / 2]); }
  return out;
}

/** How many figures of a composed sheet lie on each other, on another view, on the title block or off the paper. */
export function clashes(sheet, overall = true) {
  const boxes = sheet.dims.filter((q) => q.box).map((q) => ({ view: q.view, box: q.box }));
  const fixed = overall ? overallBoxes(sheet.maps) : [];
  const [x0, y0, x1, y1] = insideBorder(sheet);
  const title = [sheet.w - BORDER - TITLE_W, BORDER, sheet.w - BORDER, BORDER + TITLE_H];
  let n = 0;
  for (let i = 0; i < boxes.length; i++) {
    const a = boxes[i];
    for (let j = i + 1; j < boxes.length; j++) if (overlap(a.box, boxes[j].box)) n++;
    for (const f of fixed) if (overlap(a.box, f)) n++;
    if (a.box[0] < x0 - 1 || a.box[1] < y0 - 1 || a.box[2] > x1 + 1 || a.box[3] > y1 + 1 || overlap(a.box, title)) n++;
    for (const m of Object.values(sheet.maps)) if (m.id !== a.view && overlap(a.box, [m.x, m.y, m.x + m.w, m.y + m.h])) n++;
  }
  return n;
}

/**
 * True when the part's own dimensions on the sheet already give all three overall sizes (each along its own axis of the
 * model), so the sheet's overall dimensions would only say them twice.
 */
function givesOverall(sheet, data) {
  const f = data.views.front.box, size = [f.u1 - f.u0, f.v1 - f.v0, data.views.top.box.v1 - data.views.top.box.v0];
  const given = [false, false, false];
  for (const q of sheet.dims) {
    const basis = sheet.maps[q.view]?.basis;
    if (!basis || q.shape !== 'linear' || !q.dir) continue;
    const along = Math.abs(q.dir[0]) > 0.999 ? basis.right : Math.abs(q.dir[1]) > 0.999 ? basis.up : null;
    const axis = along ? along.findIndex((c) => Math.abs(c) > 0.999) : -1;
    if (axis >= 0 && Math.abs(q.value - size[axis]) <= 1e-6 * Math.max(1, size[axis])) given[axis] = true;
  }
  return given.every(Boolean);
}

/** One choice of sheet and scale, filled → { drawing, report, clashes, sheet }. */
function attempt(plan, choice, data, model, compose, wanted) {
  const d = clone(plan.drawing);
  const { sheetId, ids, added } = plan;
  if (added) DM.setSheet(d, sheetId, { size: choice.size, scale: choice.scale });
  else DM.setSheet(d, 's1', { size: choice.size, scale: choice.scale });
  if (added && choice.size === 'a3') d.sheets.find((q) => q.id === sheetId).size = 'a3';   // a3 is left out only for sheet 1
  const omitted = [];
  for (const std of ONE_STEP_VIEWS) {
    const id = ids[std];
    const show = wanted.includes(std) && (std !== 'iso' || !!choice.at.iso);
    if (!show) {
      if (wanted.includes(std)) omitted.push(std);
      if (added) DM.removeView(d, id); else DM.setLayout(d, id, { hidden: true, at: null });
      continue;
    }
    DM.setLayout(d, id, { at: choice.at[std] || null, ...(std === 'iso' && choice.isoScale !== choice.scale ? { scale: choice.isoScale } : {}) });
  }
  // the commands see only this sheet's views and none of the other sheets' dimensions, so a new sheet is a whole drawing
  const work = { ...clone(d), dims: [], marks: [] };
  const used = [...(d.views || []), ...(d.sheets || []), ...(d.breaks || []), ...(d.breakouts || []), ...(d.dims || []), ...(d.marks || []), ...(d.items || []), ...(d.ordinates || [])];
  work.nextId = Math.max(d.nextId || 1, 1, ...used.map((x) => Number(x.id.slice(1)) + 1));
  const mapsOf = (sheet) => Object.fromEntries(Object.entries(sheet.maps).filter(([id]) => id !== ids.iso));
  const maps = mapsOf(compose(work, sheetId));
  const dims = bringModelDims(work, maps, model);
  const calls = autoCallouts(work, maps, model);
  const marks = autoMarks(work, maps, model);
  let sheet = compose(work, sheetId);
  // sheet 1 draws overall dimensions of its own; left off (a switch in the panel) when the part's dimensions say them all
  if (!added && givesOverall(sheet, data)) { d.noOverall = true; work.noOverall = true; sheet = compose(work, sheetId); }
  const overall = !added && !work.noOverall;
  tidy(work, sheet.dims, mapsOf(sheet), { overall, bounds: insideBorder(sheet) });
  sheet = compose(work, sheetId);
  const merged = { ...d };
  if (work.dims.length) merged.dims = [...(d.dims || []), ...work.dims];
  if (work.marks.length) merged.marks = [...(d.marks || []), ...work.marks];
  if (work.nextId > (d.nextId || 1)) merged.nextId = work.nextId;
  const report = {
    sheet: sheetId, added, size: choice.size, scale: choice.scale,
    views: ONE_STEP_VIEWS.filter((v) => wanted.includes(v) && !omitted.includes(v)), omitted,
    dimensions: dims.added.length, callouts: calls.added.length, marks: marks.added.length,
    unplaced: dims.left.map((q) => ({ feature: q.name, what: q.src.field || 'sketch dimension' })),   // i18n-ignore: tool-report field for the assistant; the panel lists feature names only
    holesWithoutView: calls.noView, tight: !!choice.tight,
  };
  return { drawing: merged, report, clashes: clashes(sheet, overall) };
}

/**
 * Lay the planned drawing out → { drawing, report }. compose(drawing, sheetId) is drawing.js composeSheet with the views of
 * plan.drawing; model is drawing-dims.js dimModel. size: a PAPERS key; scale: one of SCALES; views: some of ONE_STEP_VIEWS.
 */
export function fill(plan, data, model, { compose, size = null, scale = null, views = null } = {}) {
  if (size && !PAPERS[size]) throw new Error('Unknown sheet size: ' + size);   // i18n-ignore: only an assistant or a script can send it
  if (scale && !DM.standardScale(scale)) throw new Error('Not a standard scale: ' + scale);   // i18n-ignore: as above
  const wanted = views && views.length ? ONE_STEP_VIEWS.filter((v) => views.includes(v)) : ONE_STEP_VIEWS;
  const boxes = Object.fromEntries(ONE_STEP_VIEWS.map((k) => [k, (data.views[plan.ids[k]] || data.views[k]).box]));
  const revs = Math.min((plan.drawing.revisions || []).length, 10), revH = revs ? 7 + 5 * revs : 0;
  const choices = sheetChoices(boxes, { size, scale, first: plan.drawing.projection === 'first', revH });
  let best = null;
  for (const c of choices.slice(0, 7)) {
    const r = attempt(plan, c, data, model, compose, wanted);
    if (!best || r.clashes < best.clashes) best = r;
    if (!r.clashes) break;
  }
  best.report.clashes = best.clashes;
  return { drawing: best.drawing, report: best.report };
}

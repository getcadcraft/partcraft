/* SPDX-License-Identifier: Apache-2.0 */
/**
 * template-pdf.js (MW.61): a flat outline printed at full size over several pages, to tape together and cut from. The outlines are
 * the ones the DXF export takes: a sheet metal flat pattern (bend lines dash-dot), a sketch (without construction geometry and
 * points), a flat face. The page grid, registration marks, labels and check ruler are plot-tile-grid.js (a synced copy of
 * CadCraft's, tools/plottiles/sync.mjs); the pages are written by drawing.js toPdf. Millimetres, 1:1, 64-bit.
 *
 *   outlineOfFlat(flat) · outlineOfSketch(sketch) · outlineOfLoops(loops, circles) → { cut: [polyline], bends: [polyline], box }
 *   templatePlan(outline, { paper, portrait, margin, overlap, skipEmpty }) → { grid, w, h, lines }
 *   templateSheets(outline, plan, { name, words }) → the sheets toPdf() takes, one per kept page
 *   openTemplateDialog(ctx)   ctx = { ask, el, status, download(bytes, name, type), name(), file(), sources: [{ id, label, outline() }] }
 */
import { boxFor, tileGrid, tileMarks, MAX_PAGES, DEFAULT_OVERLAP, TILE_MARGIN } from './plot-tile-grid.js';
import { toPdf, paperOf, sheetLabel, PAPERS } from './drawing.js';
import { pointXY, arcAngles, curveBS, isBSCurve } from './sketch.js';
import { tessellateTol } from './sketch-spline.js';
import { allTextLoops, allTextStrokes } from './sketch-text.js';
import { t } from './i18n.js';

/** Arcs go into the PDF as chords no further than this from the true curve (mm). */
export const CHORD_TOL = 0.005;
export const MIN_MARGIN = 8, MAX_MARGIN = 50;   // the labels and the ruler stand in the margin
const CUT_WIDTH = 0.35, BEND_WIDTH = 0.25, DASH_DOT = [8, 2, 1, 2], CAP = 0.718;   // CAP: Helvetica's cap height per em

/** Points along an arc about c from angle a0 through `sweep` (radians, CCW). */
export function arcLine(c, r, a0, sweep, tol = CHORD_TOL) {
  const step = r > tol ? 2 * Math.acos(1 - tol / r) : Math.PI / 4;
  const n = Math.max(2, Math.ceil(Math.abs(sweep) / Math.min(step, Math.PI / 4) - 1e-9));
  const out = [];
  for (let i = 0; i <= n; i++) { const a = a0 + sweep * i / n; out.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]); }
  return out;
}
const RAD = Math.PI / 180;
const degArc = (s) => arcLine(s.c, s.r, s.a0 * RAD, ((((s.a1 - s.a0) % 360) + 360) % 360 || 360) * RAD);
const circle = (c, r) => arcLine(c, r, 0, 2 * Math.PI);

function outline(cut, bends = []) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const l of [...cut, ...bends]) for (const [x, y] of l) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return { cut, bends, box: cut.length || bends.length ? { x0, y0, x1, y1 } : null };
}

export function outlineOfFlat(flat) {
  const cut = flat.segs.map((s) => (s.type === 'line' ? [s.a, s.b] : s.type === 'circle' ? circle(s.c, s.r) : s.type === 'arc' ? degArc(s) : s.pts));
  for (const s of flat.slits || []) cut.push([s.a, s.b]);
  return outline(cut, [...flat.bends, ...(flat.rollMarks || [])].map((b) => (b.arc ? degArc(b.arc) : [b.a, b.b])));
}

export function outlineOfSketch(sk) {
  const cut = [];
  for (const e of sk.entities) {
    if (e.construction) continue;
    if (e.type === 'line') cut.push([pointXY(sk, e.p1), pointXY(sk, e.p2)]);
    else if (e.type === 'circle') cut.push(circle(pointXY(sk, e.c), e.r));
    else if (e.type === 'arc') { const { c, r, a0, sweep } = arcAngles(sk, e); cut.push(arcLine(c, r, a0, sweep)); }
    else if (isBSCurve(e)) { try { cut.push(tessellateTol(curveBS(sk, e), CHORD_TOL)); } catch { /* a curve with too few points draws nothing, as in the DXF */ } }
  }
  for (const tl of allTextLoops(sk)) cut.push([...tl.loop, tl.loop[0]]);
  for (const tl of allTextStrokes(sk)) cut.push(tl.line);   // 0.16 MW.1777
  return outline(cut);
}

export function outlineOfLoops(loops, circles = null) {
  return outline(loops.map((l, i) => (circles?.[i] ? circle(circles[i].c, circles[i].r) : [...l, l[0]])));
}

/** A polyline as the "on" pieces of a dash pattern, measured from its start (so both pages of an overlap carry the same dashes). */
export function dashed(line, pattern = DASH_DOT) {
  const out = [];
  let k = 0, left = pattern[0];
  for (let i = 0; i + 1 < line.length; i++) {
    const [ax, ay] = line[i], [bx, by] = line[i + 1], len = Math.hypot(bx - ax, by - ay);
    for (let d = 0; len - d > 1e-9;) {
      const step = Math.min(left, len - d);
      if (k % 2 === 0) out.push([ax + (bx - ax) * d / len, ay + (by - ay) * d / len, ax + (bx - ax) * (d + step) / len, ay + (by - ay) * (d + step) / len]);
      d += step; left -= step;
      if (left <= 1e-9) { k = (k + 1) % pattern.length; left = pattern[k]; }
    }
  }
  return out;
}

/** The segment cut to the box (Liang–Barsky), or null. A segment lying on the box's edge is kept. */
export function clipSegment([x1, y1, x2, y2], b, eps = 1e-7) {
  let t0 = 0, t1 = 1;
  const dx = x2 - x1, dy = y2 - y1;
  for (const [p, q] of [[-dx, x1 - b.x0 + eps], [dx, b.x1 - x1 + eps], [-dy, y1 - b.y0 + eps], [dy, b.y1 - y1 + eps]]) {
    if (Math.abs(p) < 1e-15) { if (q < 0) return null; continue; }
    const r = q / p;
    if (p < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; }
  }
  return [x1 + dx * t0, y1 + dy * t0, x1 + dx * t1, y1 + dy * t1];
}

export function templatePlan(o, { paper = 'a4', portrait = false, margin = TILE_MARGIN, overlap = DEFAULT_OVERLAP, skipEmpty = false } = {}) {
  if (!o.box) throw new Error(t('tpl.nothing'));
  const [W, H] = paperOf(paper, portrait);
  const pb = boxFor(W, H, { left: margin, bottom: margin, right: margin, top: margin });
  const { x0, y0 } = o.box;
  const move = (s) => [s[0] - x0, s[1] - y0, s[2] - x0, s[3] - y0];
  const lines = {
    cut: o.cut.flatMap((l) => l.slice(1).map((p, i) => move([l[i][0], l[i][1], p[0], p[1]]))),
    bends: o.bends.flatMap((l) => dashed(l).map(move)),
  };
  const items = [...lines.cut, ...lines.bends].map(([ax, ay, bx, by]) => ({ x1: ax, y1: ay, x2: bx, y2: by }));
  const w = o.box.x1 - x0, h = o.box.y1 - y0;
  return { grid: tileGrid({ w, h }, pb, { overlap, skipEmpty, items }), w, h, lines, paper, portrait };
}

/** CadCraft-shaped marks (strokes of lines and arcs, texts, fills) as the parts of a drawing.js sheet. */
function marksOf(view) {
  const strokes = view.strokes.map((s) => ({ width: s.lw, dash: null, segs: s.prims.flatMap((q) => {
    if (q.k === 'L') return [[q.x1, q.y1, q.x2, q.y2]];
    const l = arcLine([q.cx, q.cy], q.r, q.a0, q.a1 - q.a0);
    return l.slice(1).map((p, i) => [l[i][0], l[i][1], p[0], p[1]]);
  }) }));
  const fills = view.fills.flatMap((f) => f.loops.map((l) => ({ pts: Array.from({ length: l.length / 2 }, (_, i) => [l[2 * i], l[2 * i + 1]]) })));
  const texts = view.texts.map(({ e }) => ({ x: e.x, y: e.y, size: e.h / CAP, text: e.s, anchor: e.ha === 'right' ? 'end' : e.ha === 'center' ? 'middle' : 'start' }));
  return { strokes, fills, texts };
}

export function templateSheets(o, plan, { name = 'part', words } = {}) {
  const { grid, lines } = plan, pb = grid.paper;
  const say = words || {
    page: (label, k, n) => t('tpl.page', { label, k, n, name: String(name).slice(0, 40) }),
    ruler: t('tpl.ruler'),
  };
  return grid.kept.map((pg, index) => {
    const b = pg.box, dx = pb.ml - b.x0, dy = pb.H - pb.mt - b.y1;
    const place = (segs) => segs.map((s) => clipSegment(s, b)).filter(Boolean).map((s) => [s[0] + dx, s[1] + dy, s[2] + dx, s[3] + dy]);
    const marks = marksOf(tileMarks(pg, grid, { index, words: say }));
    return {
      w: pb.W, h: pb.H, name, label: pg.label,
      strokes: [{ width: CUT_WIDTH, dash: null, segs: place(lines.cut) }, { width: BEND_WIDTH, dash: null, segs: place(lines.bends) }, ...marks.strokes],
      fills: marks.fills, texts: marks.texts,
    };
  });
}

// ---------------------------------------------------------------- the dialog

const safe = (s) => String(s || 'part').replace(/[^\p{L}\p{N}._ -]+/gu, '_').trim() || 'part';
const mm = (v) => String(+v.toFixed(1));
const last = { paper: 'a4', portrait: false, margin: TILE_MARGIN, overlap: DEFAULT_OVERLAP, skipEmpty: false };   // kept while the page is open

export async function openTemplateDialog(ctx) {
  const { el, sources } = ctx;
  if (!sources.length) { ctx.status(t('tpl.nothing'), true); return null; }
  const row = (label, input) => el('label', { className: 'pc-field' }, el('span', {}, label), input);
  const sel = (opts, value) => el('select', { className: 'pc-select' }, ...opts.map(([v, l]) => el('option', { value: v, selected: v === value }, l)));
  const num = (value, min, max) => el('input', { type: 'number', className: 'pc-input', value: String(value), min: String(min), max: String(max), step: 'any', inputMode: 'decimal' });
  const what = sel(sources.map((s) => [s.id, s.label]), sources[0].id);
  const paper = sel(Object.keys(PAPERS).map((k) => [k, sheetLabel(k)]), last.paper);
  const turn = sel([['landscape', t('tpl.landscape')], ['portrait', t('tpl.portrait')]], last.portrait ? 'portrait' : 'landscape');
  const margin = num(last.margin, MIN_MARGIN, MAX_MARGIN), overlap = num(last.overlap, 0, MAX_MARGIN);
  const skip = el('input', { type: 'checkbox', checked: last.skipEmpty });
  const info = el('p', { className: 'pc-note', dataset: { tplInfo: '1' }, role: 'status' });
  const exactness = el('p', { className: 'pc-note', hidden: true }, t('tpl.face_note'));
  what.dataset.tpl = 'what'; paper.dataset.tpl = 'paper'; turn.dataset.tpl = 'turn'; margin.dataset.tpl = 'margin'; overlap.dataset.tpl = 'overlap'; skip.dataset.tpl = 'skip';

  const cache = new Map();
  const outlineOf = (id) => { if (!cache.has(id)) cache.set(id, Promise.resolve().then(sources.find((s) => s.id === id).outline)); return cache.get(id); };
  const options = () => ({ paper: paper.value, portrait: turn.value === 'portrait', margin: Number(margin.value), overlap: Number(overlap.value), skipEmpty: skip.checked });
  const bad = (o) => (margin.value === '' || !(o.margin >= MIN_MARGIN && o.margin <= MAX_MARGIN) ? t('tpl.bad_margin', { min: MIN_MARGIN, max: MAX_MARGIN }) : overlap.value === '' || !(o.overlap >= 0 && o.overlap <= MAX_MARGIN) ? t('tpl.bad_overlap', { max: MAX_MARGIN }) : '');
  const describe = (p) => {
    const size = t('tpl.size', { w: mm(p.w), h: mm(p.h) });
    if (p.grid.tooMany) return size + ' ' + t('tpl.too_many', { n: p.grid.count, max: MAX_PAGES });
    const sheet = sheetLabel(p.paper);
    return size + ' ' + (p.grid.kept.length === 1 && p.grid.count === 1 ? t('tpl.one_page', { paper: sheet })
      : t(p.grid.kept.length < p.grid.count ? 'tpl.pages_some' : 'tpl.pages', { cols: p.grid.cols, rows: p.grid.rows, n: p.grid.kept.length, of: p.grid.count, paper: sheet }));
  };
  let turnNo = 0;
  const refresh = async () => {
    const mine = ++turnNo;
    exactness.hidden = what.value !== 'face';
    const o = options(), wrong = bad(o);
    if (wrong) { info.textContent = wrong; return; }
    try { const p = templatePlan(await outlineOf(what.value), o); if (mine === turnNo) info.textContent = describe(p); }
    catch (e) { if (mine === turnNo) info.textContent = e.message; }
  };
  const body = el('div', { className: 'pc-form', dataset: { tplForm: '1' } },
    el('p', { className: 'pc-note' }, t('tpl.intro')),
    row(t('tpl.what'), what), row(t('tpl.paper'), paper), row(t('tpl.turn'), turn), row(t('tpl.margin'), margin), row(t('tpl.overlap'), overlap), el('label', { className: 'pc-check' }, skip, t('tpl.skip')),
    info, exactness);
  for (const c of [what, paper, turn, margin, overlap, skip]) c.addEventListener('input', refresh);
  refresh();
  const key = await ctx.ask({ title: t('tpl.title'), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['save', t('tpl.save'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  if (key !== 'save') return null;
  const o = options(), wrong = bad(o);
  if (wrong) { ctx.status(wrong, true); return null; }
  Object.assign(last, o);
  try {
    const out = await outlineOf(what.value), plan = templatePlan(out, o);
    if (plan.grid.tooMany) { ctx.status(t('tpl.too_many', { n: plan.grid.count, max: MAX_PAGES }), true); return null; }
    const { bytes } = await toPdf(templateSheets(out, plan, { name: ctx.name() }));
    const file = safe(ctx.file()) + ' - template.pdf';   // i18n-ignore: a file name
    ctx.download(bytes, file, 'application/pdf');
    ctx.status(t('tpl.done', { file, n: plan.grid.kept.length }));
    return { file, pages: plan.grid.kept.length };
  } catch (e) { ctx.status(e.message, true); return null; }
}

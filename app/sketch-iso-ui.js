/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-iso-ui.js — the Surface line sketch tool (0.15 MW.642). sketchview.js (the editor `ed`) shows the card while the tool is
 * on: a surface of the Surfaces study, the line that runs along u or along v, and its place 0..1, with the line it would make drawn
 * in the sketch. A click on a surface in the view takes that surface and that place. Add makes one spline, one undo step
 * (sketch-iso.js). The tool stays on, so a second line can be added at once.
 */
import * as S from './sketch.js';
import * as ISO from './sketch-iso.js';
import { t } from './i18n.js';
import { el } from './ui-util.js';

const state = (ed) => ed.surfline || (ed.surfline = { sid: '', dir: 'u', share: 0.5, construction: false, card: null, cache: null, edges: new WeakMap() });
const items = (ed) => ed.host.surfaces?.() || [];
const chosen = (ed) => { const st = state(ed), list = items(ed); return list.find((i) => i.id === st.sid) || list[0] || null; };

/** The spline as it would be made, or why not: { g } | { why }. Kept until the surface, the plane or a choice changes. */
function shape(ed) {
  const st = state(ed), item = chosen(ed), frame = ed.host.frame();
  if (!item) return { why: t('ui.sketch.surfline.none') };
  const key = [dirKey(st), frame.o, frame.x, frame.y].join('|');
  if (!st.cache || st.cache.surface !== item.surface || st.cache.key !== key) {
    let r;
    try { r = { g: ISO.isoShape(frame, item.surface, st.dir, st.share) }; } catch (e) { r = { why: e.message }; }
    st.cache = { surface: item.surface, key, ...r };
  }
  return st.cache;
}
const dirKey = (st) => st.dir + ':' + st.share;

/** Take the surface at a screen point (and the place of the click on it). → whether there was one. */
export function takeAt(ed, x, y) {
  const hit = ISO.surfaceAt(ed.host.frame(), items(ed), ed.toSketch(x, y));
  if (!hit) return false;
  const st = state(ed);
  st.sid = hit.item.id;
  const share = st.dir === 'u' ? hit.shareV : hit.shareU;
  st.share = Math.min(1, Math.max(0, Math.round(share * 1000) / 1000));
  return true;
}

export function click(ed, x, y) {
  if (!takeAt(ed, x, y)) { ed.host.status(t(items(ed).length ? 'ui.sketch.surfline.hint' : 'ui.sketch.surfline.none')); return; }
  ed.draw();
}

export function add(ed) {
  const st = state(ed), item = chosen(ed);
  if (!item) { ed.host.status(t('ui.sketch.surfline.none')); return; }
  const frame = ed.host.frame();
  const r = ed.runTool(t('ui.sketch.op.surfline'), (sk) => ISO.projectIsocurve(sk, frame, item, st.dir, st.share, { construction: st.construction }),
    (m) => t('ui.sketch.surfline.done', { name: item.name || item.id, mm: +m.err.toPrecision(2) }) + (m.trimmed ? ' ' + t('ui.sketch.surfline.trimmed') : ''));
  if (r) { ed.sel = new Set(r.made); ed.host.changed(); }
  ed.draw();
}

/** The four edges of the surface, flat on the sketch, so it can be seen where the line lies. */
function edges(ed, item, frame) {
  const st = state(ed), key = [frame.o, frame.x, frame.y].join('|');
  const had = st.edges.get(item.surface);
  if (had && had.key === key) return had.lines;
  const lines = [];
  for (const dir of ['u', 'v']) for (const share of [0, 1]) {
    try { lines.push(ISO.isoShape(frame, item.surface, dir, share).dense); } catch { /* an edge with no length on this plane */ }
  }
  st.edges.set(item.surface, { key, lines });
  return lines;
}

export function preview(ed, ctx, T) {
  const item = chosen(ed);
  if (!item) return;
  const path = (pts) => { ctx.beginPath(); pts.forEach((q, i) => { const [x, y] = ed.toScreen(q); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.stroke(); };
  ctx.save();
  ctx.setLineDash([2, 4]); ctx.lineWidth = 1; ctx.strokeStyle = T.hover;
  for (const line of edges(ed, item, ed.host.frame())) path(line);
  const r = shape(ed);
  if (r.g) {
    const sk = S.newSketch(), sp = S.addSpline(sk, r.g.pts, { kind: 'fit', closed: r.g.closed });
    ctx.setLineDash([6, 4]); ctx.lineWidth = 2; ctx.strokeStyle = T.sel;
    path(S.tessSpline(sk, S.byId(sk, sp.id), 24));
  }
  ctx.restore();
}

function build(ed) {
  const st = state(ed);
  const row = (label, control) => el('div', { className: 'pc-blend-row' }, el('label', { htmlFor: control.id }, label), control);
  const surface = el('select', { className: 'pc-select', id: 'pc-surfline-surface', dataset: { surflineSurface: '' } });
  surface.addEventListener('change', () => { st.sid = surface.value; surface.blur(); ed.draw(); });
  const dir = el('select', { className: 'pc-select', id: 'pc-surfline-dir', dataset: { surflineDir: '' } },
    el('option', { value: 'u' }, t('ui.sketch.surfline.u')), el('option', { value: 'v' }, t('ui.sketch.surfline.v')));
  dir.value = st.dir;
  dir.addEventListener('change', () => { st.dir = dir.value; dir.blur(); ed.draw(); });
  const place = el('input', { type: 'number', min: 0, max: 1, step: 0.05, id: 'pc-surfline-place', className: 'pc-surfline-place', inputMode: 'decimal', dataset: { surflinePlace: '' } });
  const range = el('input', { type: 'range', min: 0, max: 1, step: 0.005, id: 'pc-surfline-range', dataset: { surflineRange: '' } });
  range.setAttribute('aria-label', t('ui.sketch.surfline.place'));
  // a number out of 0..1 or half typed is left as typed and the tool says why; the preview keeps the last good place
  const set = (v, from) => {
    const n = Number(v);
    if (String(v).trim() === '') return;   // nothing typed yet
    if (!(n >= 0 && n <= 1)) { ed.host.status(t('ui.sketch.surfline.err.place')); return; }
    st.share = n;
    if (from !== place) place.value = String(n);
    if (from !== range) range.value = String(n);
    ed.draw();
  };
  place.addEventListener('input', () => set(place.value, place));
  place.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); if (Number(place.value) === st.share && place.value.trim() !== '') add(ed); } if (e.key === 'Escape') place.blur(); });
  range.addEventListener('input', () => set(range.value, range));
  range.addEventListener('pointerup', () => range.blur());
  const construction = el('input', { type: 'checkbox', id: 'pc-surfline-construction', dataset: { surflineConstruction: '' } });
  construction.checked = st.construction;
  construction.addEventListener('change', () => { st.construction = construction.checked; construction.blur(); });
  const button = el('button', { type: 'button', className: 'pc-btn btn-plot btn-xs-cc is-primary', dataset: { surflineAdd: '' } }, t('ui.sketch.surfline.add'));
  button.addEventListener('click', () => { button.blur(); add(ed); });
  const why = el('p', { className: 'pc-blend-note', dataset: { surflineWhy: '' } });
  why.setAttribute('role', 'status');
  const node = el('div', { className: 'pc-blend pc-surfline', role: 'group', dataset: { surflineCard: '' } },
    row(t('ui.sketch.surfline.surface'), surface), row(t('ui.sketch.surfline.dir'), dir), row(t('ui.sketch.surfline.place'), place), range,
    row(t('ui.sketch.surfline.construction'), construction), why,
    el('p', { className: 'pc-blend-note' }, t('ui.sketch.surfline.note')), button);
  node.setAttribute('aria-label', t('ui.sketch.surfline.title'));
  ed.canvas.parentElement.append(node);
  return { node, surface, dir, place, range, why, button, list: '' };
}

/** Show the card while the tool is on. Called from draw(). */
export function sync(ed) {
  const on = ed.active && ed.tool === 'surfline';
  if (!on && !ed.surfline?.card) return;
  const st = state(ed), c = st.card || (st.card = build(ed));
  c.node.hidden = !on;
  if (!on) return;
  const list = items(ed), sig = JSON.stringify(list.map((i) => [i.id, i.name]));
  if (sig !== c.list) {
    c.list = sig;
    c.surface.replaceChildren(...list.map((i) => el('option', { value: i.id }, i.name || i.id)));
  }
  const item = chosen(ed);
  if (item) { st.sid = item.id; c.surface.value = item.id; }
  c.dir.value = st.dir;
  if (document.activeElement !== c.place) c.place.value = String(st.share);
  c.range.value = String(st.share);
  const r = shape(ed);
  c.why.textContent = r.why || '';
  c.why.hidden = !r.why;
  c.button.disabled = !r.g;
}

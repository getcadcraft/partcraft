/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-freehand-ui.js — the Freehand sketch tool (0.14 MW.273). sketchview.js (the editor `ed`) hands pointer events
 * here while the tool is on; the fitting is sketch-freehand.js. One stroke is one undo step. The tool card's Closeness
 * slider and "Keep as drawn" redo the last stroke in that same step, for as long as the sketch is as the stroke left it.
 * While a pen is down, touches are ignored (the palm); two fingers still pinch and pan.
 */
import * as FH from './sketch-freehand.js';
import * as S from './sketch.js';
import { t } from './i18n.js';
import { el } from './ui-util.js';

/** Closeness 1 … 10 → how far (screen px) the curve may pass from the stroke. */
export const LEVELS = [16, 12, 9, 7, 5, 4, 3, 2.25, 1.5, 1];
const SNAP = 10, CLOSE = 16, CORNER_SPAN = 12, TAP = 6;   // px, × the finger's reach

const state = (ed) => ed.freehand || (ed.freehand = { level: 5, keep: false, stroke: null, ignore: new Set(), last: null, card: null });

const reachOf = (e) => (e.pointerType === 'touch' ? 2.2 : 1);   // sketchview.js's TOUCH_REACH

/** The curve end (or the origin) within snapping reach of a screen point: { ref, xy } or null. */
function endAt(ed, x, y, reach) {
  const sk = ed.sk;
  let best = null;
  for (const id of FH.endPoints(sk)) {
    const xy = S.pointXY(sk, id), [px, py] = ed.toScreen(xy), d = Math.hypot(px - x, py - y);
    if (d <= SNAP * reach && (!best || d < best.d)) best = { ref: id, xy, d };
  }
  return best;
}

export function down(ed, e) {
  const st = state(ed);
  const type = e.pointerType || 'mouse';
  if (st.stroke) {
    if (type === 'touch' && st.stroke.type === 'pen') { st.ignore.add(e.pointerId); return true; }   // the palm
    if (type === 'pen' && st.stroke.type === 'touch') { st.ignore.add(st.stroke.id); ed.pointers.delete(st.stroke.id); st.stroke = null; }
    else if (type === 'touch' && st.stroke.type === 'touch') { st.stroke = null; return false; }   // a second finger: pinch
    else return true;
  }
  if (e.button !== 0) return false;
  if (ed.pointers.size) {
    if (type !== 'pen') return false;
    for (const id of ed.pointers.keys()) st.ignore.add(id);   // a hand already resting on the screen
    ed.pointers.clear(); ed.pinch = null;
  }
  const [x, y] = ed.local(e);
  ed.pointers.set(e.pointerId, [x, y]);
  try { ed.canvas.setPointerCapture?.(e.pointerId); } catch { /* the pointer is already gone */ }
  ed.reach = reachOf(e);
  st.stroke = { id: e.pointerId, type, reach: ed.reach, pts: [ed.toSketch(x, y)] };
  ed.snapAt = null;
  ed.draw();
  return true;
}

export function move(ed, e) {
  const st = state(ed);
  if (st.ignore.has(e.pointerId)) return true;
  if (ed.pan || ed.pinch) return false;
  const [x, y] = ed.local(e);
  const stroke = st.stroke;
  if (stroke && stroke.id !== e.pointerId) return true;
  ed.cursor = ed.toSketch(x, y);
  ed.host.coords(ed.cursor);
  if (stroke) {
    const all = e.getCoalescedEvents?.();
    for (const q of all && all.length ? all : [e]) stroke.pts.push(ed.toSketch(...ed.local(q)));
    ed.pointers.set(e.pointerId, [x, y]);
  }
  const end = endAt(ed, x, y, stroke?.reach || ed.reach);
  ed.snapAt = end ? { xy: end.xy, ref: end.ref } : null;
  ed.draw();
  return true;
}

export function up(ed, e) {
  const st = state(ed);
  if (st.ignore.delete(e.pointerId)) return true;
  const stroke = st.stroke;
  if (!stroke || stroke.id !== e.pointerId) return false;
  st.stroke = null;
  ed.pointers.delete(e.pointerId);
  ed.snapAt = null;
  stroke.pts.push(ed.toSketch(...ed.local(e)));
  finish(ed, stroke);
  ed.draw();
  return true;
}

/** Drop a stroke being drawn (Esc, a cancelled pointer, another tool). */
export function cancel(ed, pointerId = null) {
  const st = ed.freehand;
  if (!st) return false;
  if (pointerId !== null) st.ignore.delete(pointerId);
  if (!st.stroke || (pointerId !== null && st.stroke.id !== pointerId)) return false;
  ed.pointers.delete(st.stroke.id);
  st.stroke = null;
  return true;
}

function finish(ed, stroke) {
  const s = ed.view.s, pts = stroke.pts;
  const len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = len[len.length - 1];
  if (!(total * s >= TAP)) { ed.host.status(t('ui.sketch.hint.freehand')); return; }
  const a = endAt(ed, ...ed.toScreen(pts[0]), stroke.reach), b = endAt(ed, ...ed.toScreen(pts[pts.length - 1]), stroke.reach);
  // ends that snapped move onto their points, the rest of the stroke following by less the further it is from them
  const da = a ? [a.xy[0] - pts[0][0], a.xy[1] - pts[0][1]] : [0, 0];
  const db = b ? [b.xy[0] - pts[pts.length - 1][0], b.xy[1] - pts[pts.length - 1][1]] : [0, 0];
  const samples = pts.map((p, i) => { const f = len[i] / total; return [p[0] + da[0] * (1 - f) + db[0] * f, p[1] + da[1] * (1 - f) + db[1] * f]; });
  if (a) samples[0] = a.xy.slice();
  if (b) samples[samples.length - 1] = b.xy.slice();
  apply(ed, { samples, s, reach: stroke.reach, start: a?.ref || null, end: b?.ref || null }, null);
}

/** Fit a stroke and put it in the sketch; `redo` = the sketch before it, when the last stroke is being fitted again. */
function apply(ed, raw, redo) {
  const st = state(ed);
  const apart = raw.start && raw.end && raw.start !== raw.end;   // from one old point to another: not a ring
  const fit = FH.fitStroke(raw.samples, LEVELS[st.level - 1] / raw.s, { reach: apart ? 1e-9 / raw.s : CLOSE * raw.reach / raw.s, span: CORNER_SPAN * raw.reach / raw.s, keep: st.keep });
  if (!fit) { ed.host.status(t('ui.sketch.hint.freehand')); return; }
  const before = redo ?? JSON.stringify(ed.sk);
  try {
    ed.host.commit(t('ui.sketch.op.freehand'), (sk) => {
      if (redo !== null) { for (const k of Object.keys(sk)) delete sk[k]; Object.assign(sk, JSON.parse(redo)); }
      FH.addStroke(sk, fit, { start: raw.start, end: raw.end, auto: ed.autoRelations });
    }, redo === null ? undefined : { squash: true });
  } catch (err) { ed.host.status(err.message); return; }
  st.last = { raw, before, after: JSON.stringify(ed.sk), points: fit.points };
  const said = t('ui.sketch.freehand.done_' + fit.kind, { n: fit.points, runs: fit.runs.length });
  ed.host.status(fit.raised ? said + ' ' + t('ui.sketch.freehand.raised', { max: FH.MAX_POINTS }) : said);
  sync(ed);
}

const canRedo = (ed) => !!state(ed).last && JSON.stringify(ed.sk) === state(ed).last.after;

function redoLast(ed) {
  const st = state(ed);
  if (canRedo(ed)) apply(ed, st.last.raw, st.last.before);
  sync(ed);
  ed.draw();
}

export function preview(ed, ctx, T) {
  const st = state(ed);
  const P = (q) => ed.toScreen(q);
  if (st.stroke) {
    ctx.strokeStyle = T.sel; ctx.lineWidth = 2; ctx.setLineDash([]); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath();
    st.stroke.pts.forEach((q, i) => { if (i) ctx.lineTo(...P(q)); else ctx.moveTo(...P(q)); });
    ctx.stroke();
  }
  if (ed.snapAt?.ref) { const [x, y] = P(ed.snapAt.xy); ctx.strokeStyle = T.hover; ctx.lineWidth = 2; ctx.strokeRect(x - 6, y - 6, 12, 12); }
}

// ---------------------------------------------------------------- the tool card

function build(ed) {
  const range = el('input', { type: 'range', min: 1, max: LEVELS.length, step: 1, id: 'pc-freehand-close', dataset: { freehandCloseness: '' } });
  range.addEventListener('input', () => { state(ed).level = Number(range.value); redoLast(ed); });
  const keep = el('input', { type: 'checkbox', dataset: { freehandKeep: '' } });
  keep.addEventListener('change', () => { state(ed).keep = keep.checked; redoLast(ed); });
  // after a mouse, pen or finger the keys (S, Esc, undo) go back to the sketch; a keyboard user keeps the focus
  range.addEventListener('pointerup', () => range.blur());
  keep.addEventListener('click', (e) => { if (e.detail) keep.blur(); });
  const within = el('span', { dataset: { freehandWithin: '' } });
  const count = el('output', { dataset: { freehandPoints: '' } });
  const node = el('div', { className: 'pc-freehand', role: 'group', dataset: { freehandCard: '' } },
    el('div', { className: 'pc-freehand-row' }, el('label', { htmlFor: range.id }, t('ui.sketch.freehand.closeness')), within),
    range,
    el('label', { className: 'pc-check' }, keep, ' ', t('ui.sketch.freehand.keep')),
    count,
    el('p', { className: 'pc-freehand-note' }, t('ui.sketch.freehand.note')));
  node.setAttribute('aria-label', t('ui.sketch.freehand.title'));
  ed.canvas.parentElement.append(node);
  return { node, range, keep, within, count };
}

/** Show the card while the tool is on, with what it is set to and the last stroke's point count. Called from draw(). */
export function sync(ed) {
  const on = ed.active && ed.tool === 'freehand';
  if (!on && !ed.freehand?.card) return;
  const st = state(ed);
  const c = st.card || (st.card = build(ed));
  c.node.hidden = !on;
  if (!on) return;
  if (Number(c.range.value) !== st.level) c.range.value = String(st.level);
  c.keep.checked = st.keep;
  c.within.textContent = t('ui.sketch.freehand.within', { px: LEVELS[st.level - 1] });
  const text = canRedo(ed) ? t('ui.sketch.freehand.points', { n: st.last.points }) : t('ui.sketch.freehand.next');
  if (c.count.textContent !== text) c.count.textContent = text;
}

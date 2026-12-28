/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-fit-ui.js — 0.16 MW.1497: the Fit to lines and arcs card (a distance, a dashed preview, the counts and the largest
 * distance moved, Apply in one undo step) and the Merge regions command. The editor `ed` is sketchview.js; sketch-fit.js and
 * sketch-merge.js do the work.
 */
import * as F from './sketch-fit.js';
import * as M from './sketch-merge.js';
import * as D from './sketch-doubles.js';
import * as S from './sketch.js';
import * as PU from './part-units.js';
import { t } from './i18n.js';
import { el } from './ui-util.js';

const DEFAULT_TOL = 0.01;   // mm
const lockedIn = (ed, sk) => D.lockedCurves(sk, ed.host.namedOutside?.() || new Set());
const picked = (ed) => [...ed.sel].filter((id) => { const e = id !== S.ORIGIN && S.byId(ed.sk, id); return e && e.type !== 'point'; });
const len = (mm) => (PU.current() ? PU.label(mm) : String(Math.round(mm * 1e5) / 1e5) + ' mm');

/** Merge regions: the picked closed outlines, or all of them, become their union. One undo step. */
export function merge(ed) {
  close(ed);
  if (ed.tool !== 'select') ed.setTool('select');
  const ids = picked(ed), locked = lockedIn(ed, ed.sk);
  try { M.mergeRegions(S.clone(ed.sk), { ids, locked }); } catch (err) {   // tried on a copy, so a refusal changes nothing
    if (err.ids) { ed.sel = new Set(err.ids); ed.host.changed(); ed.draw(); }
    ed.host.status(err.message); return;
  }
  ed.sel.clear();
  const r = ed.runTool(t('ui.sketch.op.merge_regions'), (sk) => M.mergeRegions(sk, { ids, locked: lockedIn(ed, sk) }),
    (q) => t('ui.sketch.merge.done', { n: q.outlines, cut: q.cut, removed: q.removed }) + (q.skipped ? ' ' + t('ui.sketch.merge.skipped', { n: q.skipped }) : ''));
  if (r) { ed.host.changed(); ed.draw(); }
  ed.host.refocus?.();
}

export function start(ed) {
  close(ed);
  const ids = picked(ed);
  if (!ids.length) { ed.host.status(t('model.sketch_edit.fit_pick')); return; }
  if (ed.tool !== 'select') { ed.setTool('select'); ed.sel = new Set(ids); ed.host.changed(); }
  const first = ed.fitTol || DEFAULT_TOL;
  const input = el('input', { type: 'text', inputMode: 'decimal', id: 'pc-fit-tol', className: 'form-control form-control-sm', value: PU.current() ? PU.show(first, 'length') : String(first), autocomplete: 'off', dataset: { fitTol: '' } });
  const said = el('p', { className: 'pc-freehand-note', role: 'status', dataset: { fitSaid: '' } });
  const ok = el('button', { type: 'button', className: 'btn btn-sm btn-primary', dataset: { fitOk: '' } }, t('ui.sketch.fit.apply'));
  const no = el('button', { type: 'button', className: 'btn btn-sm btn-outline-secondary', dataset: { fitCancel: '' } }, t('ui.sketch.fit.cancel'));
  const unit = PU.current() ? PU.markOf() : 'mm';
  const node = el('div', { className: 'pc-freehand pc-fit', role: 'group', dataset: { fitCard: '' } },
    el('div', { className: 'pc-freehand-row' }, el('label', { htmlFor: 'pc-fit-tol' }, t('ui.sketch.fit.distance', { unit }))),
    input, said, el('div', { className: 'd-flex gap-2' }, ok, no));
  node.setAttribute('aria-label', t('ui.sketch.fit.title'));
  const st = { ids, node, input, said, ok, plan: null, sig: F.signature(ed.sk, ids), timer: null };
  ed.fitCard = st;
  input.addEventListener('input', () => { st.plan = null; ok.disabled = true; clearTimeout(st.timer); st.timer = setTimeout(() => measure(ed, st), 300); });
  const leave = () => { close(ed); ed.draw(); ed.host.refocus?.(); };
  node.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); leave(); } else if (e.key === 'Enter' && e.target === input) { e.preventDefault(); accept(ed, st); }
  });
  ok.addEventListener('click', () => accept(ed, st));
  no.addEventListener('click', leave);
  ed.canvas.parentElement.append(node);
  ok.disabled = true;
  said.textContent = t('ui.sketch.fit.working');
  st.timer = setTimeout(() => measure(ed, st), 30);
  setTimeout(() => { input.focus(); input.select(); }, 0);
}

const words = (p) => (p.chains.length ? t('ui.sketch.fit.result', { from: p.from, to: p.to, d: len(p.far) }) : t('ui.sketch.fit.nothing'));

function measure(ed, st) {
  clearTimeout(st.timer); st.timer = null;
  if (ed.fitCard !== st) return;
  st.plan = null; st.ok.disabled = true;
  const r = PU.read(st.input.value.trim(), 'length');
  if (!r.ok || !(r.value > 0)) { st.said.textContent = r.ok ? t('model.sketch_edit.doubles_tol') : r.why; ed.draw(); return; }
  try { st.plan = F.plan(ed.sk, st.ids, r.value, { locked: lockedIn(ed, ed.sk) }); } catch (err) {
    st.said.textContent = err.message;
    if (err.ids) { ed.sel = new Set(err.ids); ed.host.changed(); }
    ed.draw(); return;
  }
  ed.fitTol = r.value;
  st.said.textContent = words(st.plan);
  st.ok.disabled = !st.plan.chains.length;
  ed.draw();
}

function accept(ed, st) {
  if (ed.fitCard !== st) return;
  if (!st.plan) measure(ed, st);
  const p = st.plan;
  if (!p?.chains.length) return;
  close(ed);
  const r = ed.runTool(t('ui.sketch.fit.title'), (sk) => F.apply(sk, p), () => words(p));
  if (r) { ed.sel = new Set(r.made); ed.host.changed(); ed.draw(); }
  ed.host.refocus?.();
}

export function close(ed) {
  const st = ed.fitCard;
  if (!st) return;
  clearTimeout(st.timer);
  ed.fitCard = null;
  st.node.remove();
}

/** From draw(): the card goes when the sketch is left, another tool is chosen or a curve changes under it. */
export function sync(ed) {
  const st = ed.fitCard;
  if (st && (!ed.active || ed.tool !== 'select' || F.signature(ed.sk, st.ids) !== st.sig)) close(ed);
}

/** The new lines and arcs, dashed, with a dot where one ends. */
export function preview(ed, ctx, T) {
  const p = ed.fitCard?.plan;
  if (!p?.chains.length) return;
  ctx.save();
  ctx.lineWidth = 2; ctx.strokeStyle = T.sel; ctx.fillStyle = T.sel;
  for (const chain of p.chains) for (const g of chain.pieces) {
    const pts = F.piecePoints(g, 32).map((q) => ed.toScreen(q));
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    pts.forEach((s, i) => { if (i) ctx.lineTo(...s); else ctx.moveTo(...s); });
    ctx.stroke();
    ctx.setLineDash([]);
    if (g.kind !== 'circle') for (const [x, y] of [pts[0], pts[pts.length - 1]]) { ctx.beginPath(); ctx.arc(x, y, 3.5, 0, 2 * Math.PI); ctx.fill(); }
  }
  ctx.restore();
}

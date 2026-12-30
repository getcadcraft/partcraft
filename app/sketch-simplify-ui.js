/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-simplify-ui.js — the Simplify spline card (MW.1262): a tolerance, a preview of the new curve and its points in the
 * view, then OK (one undo step) or Cancel. sketchview.js (the editor `ed`) calls `sync` and `preview` from its draw.
 */
import * as SM from './sketch-simplify.js';
import * as S from './sketch.js';
import * as SP from './sketch-spline.js';
import * as PU from './part-units.js';
import { t } from './i18n.js';
import { el } from './ui-util.js';

const DEFAULT_TOL = 0.05;   // mm

/** The command: needs one picked spline. */
export function start(ed) {
  close(ed);
  const picked = [...ed.sel].filter((id) => S.byId(ed.sk, id)?.type === 'spline');
  if (picked.length !== 1) { ed.host.status(t('ui.sketch.simplify.pick')); return; }
  const id = picked[0], why = SM.whyNot(ed.sk, id);
  if (why) { ed.host.status(why); return; }
  if (ed.tool !== 'select') { ed.setTool('select'); ed.sel = new Set([id]); ed.host.changed(); }
  const input = el('input', { type: 'text', inputMode: 'decimal', id: 'pc-simplify-tol', className: 'form-control form-control-sm', value: PU.current() ? PU.show(ed.simplifyTol || DEFAULT_TOL, 'length') : String(ed.simplifyTol || DEFAULT_TOL), autocomplete: 'off', dataset: { simplifyTol: '' } });
  const said = el('p', { className: 'pc-freehand-note', role: 'status', dataset: { simplifySaid: '' } });
  const ok = el('button', { type: 'button', className: 'btn btn-sm btn-primary', dataset: { simplifyOk: '' } }, t('ui.sketch.simplify.ok'));
  const no = el('button', { type: 'button', className: 'btn btn-sm btn-outline-secondary', dataset: { simplifyCancel: '' } }, t('ui.sketch.simplify.cancel'));
  const unit = PU.current() ? PU.markOf() : 'mm';
  const node = el('div', { className: 'pc-freehand pc-simplify', role: 'group', dataset: { simplifyCard: '' } },
    el('div', { className: 'pc-freehand-row' }, el('label', { htmlFor: 'pc-simplify-tol' }, unit ? t('ui.sketch.simplify.tolerance', { unit }) : t('ui.sketch.simplify.title'))),
    input, said, el('div', { className: 'd-flex gap-2' }, ok, no));
  node.setAttribute('aria-label', t('ui.sketch.simplify.title'));
  const st = { id, node, input, said, ok, plan: null, timer: null };
  ed.simplify = st;
  input.addEventListener('input', () => { st.plan = null; ok.disabled = true; clearTimeout(st.timer); st.timer = setTimeout(() => measure(ed, st), 250); });
  node.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); close(ed); ed.draw(); ed.host.refocus?.(); }
    else if (e.key === 'Enter' && e.target === input) { e.preventDefault(); accept(ed, st); }
  });
  ok.addEventListener('click', () => accept(ed, st));
  no.addEventListener('click', () => { close(ed); ed.draw(); ed.host.refocus?.(); });
  ed.canvas.parentElement.append(node);
  ok.disabled = true;
  said.textContent = t('ui.sketch.simplify.working');
  st.timer = setTimeout(() => measure(ed, st), 30);
  setTimeout(() => { input.focus(); input.select(); }, 0);
}

function measure(ed, st) {
  clearTimeout(st.timer); st.timer = null;
  if (ed.simplify !== st) return;
  const r = PU.read(st.input.value.trim(), 'length');
  if (!r.ok || !(r.value > 0)) { st.plan = null; st.said.textContent = r.ok ? t('ui.sketch.simplify.positive') : r.why; st.ok.disabled = true; ed.draw(); return; }
  try { st.plan = SM.plan(ed.sk, st.id, r.value); } catch (err) { st.plan = null; st.said.textContent = err.message; st.ok.disabled = true; ed.draw(); return; }
  ed.simplifyTol = r.value;
  st.said.textContent = words(st.plan);
  st.ok.disabled = !st.plan.removed;
  ed.draw();
}

const len = (mm) => (PU.current() ? PU.label(mm) : String(Math.round(mm * 1e4) / 1e4) + ' mm');
function words(p) {
  const held = p.held ? ' ' + t('ui.sketch.simplify.kept', { n: p.held }) : '';
  return (p.removed ? t('ui.sketch.simplify.result', { from: p.from, to: p.to, d: len(p.worst) }) : t('ui.sketch.simplify.nothing')) + held;
}

function accept(ed, st) {
  if (ed.simplify !== st) return;
  if (!st.plan) measure(ed, st);
  const p = st.plan;
  if (!p || !p.removed) return;
  close(ed);
  ed.runTool(t('ui.sketch.simplify.title'), (sk) => SM.apply(sk, p), () => words(p));
  ed.sel = new Set([p.id]); ed.host.changed(); ed.draw();
  ed.host.refocus?.();
}

export function close(ed) {
  const st = ed.simplify;
  if (!st) return;
  clearTimeout(st.timer);
  ed.simplify = null;
  st.node.remove();
}

/** From draw(): the card goes when the sketch is left, another tool is chosen or the curve changes under it. */
export function sync(ed) {
  const st = ed.simplify;
  if (!st) return;
  if (!ed.active || ed.tool !== 'select' || (st.plan && SM.signature(ed.sk, st.id) !== st.plan.sig) || !S.byId(ed.sk, st.id)) close(ed);
}

/** The curve as it would be, dashed, with the points it keeps. */
export function preview(ed, ctx, T) {
  const p = ed.simplify?.plan;
  if (!p || !p.removed) return;
  const e = S.byId(ed.sk, p.id);
  const Q = p.ids.map((id) => S.pointXY(ed.sk, id));
  const curve = SP.interpFit(Q, { closed: !!e.closed, a0: Number.isFinite(p.a0) ? p.a0 : null, a1: Number.isFinite(p.a1) ? p.a1 : null });
  ctx.save();
  ctx.setLineDash([6, 4]); ctx.lineWidth = 2; ctx.strokeStyle = T.sel; ctx.fillStyle = T.sel;
  ctx.beginPath();
  SP.tessellate(curve, 24).forEach((q, i) => { const s = ed.toScreen(q); if (i) ctx.lineTo(...s); else ctx.moveTo(...s); });
  ctx.stroke();
  ctx.setLineDash([]);
  for (const q of Q) { const [x, y] = ed.toScreen(q); ctx.beginPath(); ctx.arc(x, y, 4.5, 0, 2 * Math.PI); ctx.fill(); }
  ctx.restore();
}

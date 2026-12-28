/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-doubles-ui.js — 0.16 MW.1317: the Remove doubles card (a distance, the curves it would take are selected, Remove in
 * one undo step or Cancel) and the Close with a line command. The editor `ed` is sketchview.js; sketch-doubles.js does the work.
 */
import * as D from './sketch-doubles.js';
import * as ED from './sketch-edit.js';
import * as S from './sketch.js';
import * as PU from './part-units.js';
import { t } from './i18n.js';
import { el } from './ui-util.js';
import { fmt } from './vec.js';

const find = (ed, tol) => D.findDoubles(ed.sk, tol, { locked: D.lockedCurves(ed.sk, ed.host.namedOutside?.()) });

export function start(ed) {
  close(ed);
  if (ed.tool !== 'select') ed.setTool('select');
  const first = D.suggestedTol(ed.sk);
  const input = el('input', { type: 'text', inputMode: 'decimal', id: 'pc-doubles-tol', className: 'form-control form-control-sm', value: PU.current() ? PU.show(first, 'length') : String(first), autocomplete: 'off', dataset: { doublesTol: '' } });
  const said = el('p', { className: 'pc-freehand-note', role: 'status', dataset: { doublesSaid: '' } });
  const ok = el('button', { type: 'button', className: 'btn btn-sm btn-primary', dataset: { doublesOk: '' } }, t('ui.sketch.doubles.remove'));
  const no = el('button', { type: 'button', className: 'btn btn-sm btn-outline-secondary', dataset: { doublesCancel: '' } }, t('ui.sketch.doubles.cancel'));
  const unit = PU.current() ? PU.markOf() : 'mm';
  const node = el('div', { className: 'pc-freehand pc-doubles', role: 'group', dataset: { doublesCard: '' } },
    el('div', { className: 'pc-freehand-row' }, el('label', { htmlFor: 'pc-doubles-tol' }, t('ui.sketch.doubles.distance', { unit }))),
    input, said, el('div', { className: 'd-flex gap-2' }, ok, no));
  node.setAttribute('aria-label', t('ui.sketch.doubles.title'));
  const st = { node, input, said, ok, tol: null, timer: null };
  ed.doubles = st;
  input.addEventListener('input', () => { st.tol = null; ok.disabled = true; clearTimeout(st.timer); st.timer = setTimeout(() => look(ed, st), 300); });
  const leave = () => { close(ed); ed.draw(); ed.host.refocus?.(); };
  node.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); leave(); } else if (e.key === 'Enter' && e.target === input) { e.preventDefault(); accept(ed, st); }
  });
  ok.addEventListener('click', () => accept(ed, st));
  no.addEventListener('click', leave);
  ed.canvas.parentElement.append(node);
  look(ed, st);
  setTimeout(() => { input.focus(); input.select(); }, 0);
}

function words(f) {
  const n = f.remove.length - f.short, out = [];
  if (n) out.push(n === 1 ? t('ui.sketch.doubles.found_one') : t('ui.sketch.doubles.found', { n }));
  if (f.short) out.push(t('ui.sketch.doubles.short', { n: f.short }));
  if (f.shorten.size) out.push(t('ui.sketch.doubles.shortened', { n: f.shorten.size }));
  if (!f.remove.length && !f.shorten.size) out.push(t('ui.sketch.doubles.none'));
  if (f.partial) out.push(t('ui.sketch.doubles.partial', { n: f.partial }));
  if (f.construction) out.push(t('ui.sketch.doubles.construction', { n: f.construction }));
  if (f.locked) out.push(t('ui.sketch.doubles.locked', { n: f.locked }));
  if (f.capped) out.push(t('ui.sketch.doubles.capped'));
  return out.join(' ');
}

function look(ed, st) {
  clearTimeout(st.timer); st.timer = null;
  if (ed.doubles !== st) return null;
  const r = PU.read(st.input.value.trim(), 'length');
  if (!r.ok || !(r.value > 0)) { st.tol = null; st.said.textContent = r.ok ? t('model.sketch_edit.doubles_tol') : r.why; st.ok.disabled = true; return null; }
  const found = find(ed, r.value);
  st.tol = r.value;
  st.said.textContent = words(found);
  st.ok.disabled = !found.remove.length && !found.shorten.size;
  ed.sel = new Set([...found.remove, ...found.shorten.keys()]);
  ed.host.changed(); ed.draw();
  return found;
}

function accept(ed, st) {
  if (ed.doubles !== st) return;
  const found = look(ed, st);   // from the sketch as it is now
  if (!found || (!found.remove.length && !found.shorten.size)) return;
  const tol = st.tol, named = ed.host.namedOutside?.();
  close(ed);
  ed.sel.clear();
  ed.runTool(t('ui.sketch.doubles.title'), (sk) => D.removeDoubles(sk, D.findDoubles(sk, tol, { locked: D.lockedCurves(sk, named) }), tol),
    (r) => [r.removed === 1 ? t('ui.sketch.doubles.done_one') : r.removed ? t('ui.sketch.doubles.done', { n: r.removed }) : '',
      r.shortened ? t('ui.sketch.doubles.shortened', { n: r.shortened }) : ''].filter(Boolean).join(' '));
  ed.host.changed(); ed.draw();
  ed.host.refocus?.();
}

export function close(ed) {
  const st = ed.doubles;
  if (!st) return;
  clearTimeout(st.timer);
  ed.doubles = null;
  st.node.remove();
}

/** From draw(): the card goes when the sketch is left or another tool is chosen. */
export function sync(ed) {
  if (ed.doubles && (!ed.active || ed.tool !== 'select')) close(ed);
}

/** Close with a line: two picked end points, or (none picked) every pair of open ends nearer than a typed gap. */
export function closeWithLine(ed) {
  close(ed);
  const points = [...ed.sel].filter((id) => id !== S.ORIGIN && S.byId(ed.sk, id)?.type === 'point');
  const draw = (arg, said) => {
    const r = ed.runTool(t('ui.sketch.op.close_line'), (sk) => D.closeWithLines(sk, arg), (q) => (q.made.length ? t('ui.sketch.edit.close_done', { n: q.made.length }) : said()));
    if (r) { ed.sel = new Set(r.made); ed.host.changed(); ed.draw(); }
  };
  if (ed.tool !== 'select') ed.setTool('select');
  if (points.length) {
    if (points.length !== 2) { ed.host.status(t('model.sketch_edit.close_open')); return; }
    draw({ ends: points }, () => '');
    return;
  }
  const loose = ED.profileCheck(ed.sk).loose;
  if (loose.length < 2) { ed.host.status(t('ui.sketch.edit.close_none')); return; }
  const size = Math.max(1, S.extent(ed.sk)), near = ED.closeGaps(ed.sk, 0.05 * size);
  const guess = near.length ? +(Math.max(...near.map((p) => p.d)) * 1.5).toPrecision(2) : +(0.02 * size).toPrecision(1);
  const { w, h } = ed.size();
  ed.askValue([w / 2, h / 2], guess, t('ui.sketch.edit.close_gap'), (gap) => draw({ gap }, () => t('ui.sketch.edit.tie_none_within', { gap: fmt(gap, 6) })), null, 'length');
}

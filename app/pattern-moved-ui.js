/* SPDX-License-Identifier: Apache-2.0 */
/**
 * pattern-moved-ui.js — the "Move a copy" rows of a pattern's panel, 0.16 MW.1263: the moved copies with Edit and Reset, and one
 * row to move a copy (its number, then along, across and up). The list is f.moved (pattern-moved.js).
 */
import { t } from './i18n.js';
import { el } from './ui-util.js';
import { cleanMoved, setMoved, NUMBER_MAX, MOVE_MAX } from './pattern-moved.js';
import { activeSkips } from './pattern-skip.js';

const num = (v) => String(+(+v).toFixed(6));

export function mountPatternMoved({ setFeature, field, status, btn, renderProps }) {
  let draft = null;   // { id, n, v: [along, across, up] } while a copy is being typed in

  /** Rows for the pattern panel: into `grid` (label / control pairs). `total` = places of the pattern, the original included. */
  function rows(f, grid, total) {
    const moved = cleanMoved(f.moved) || {};
    if (draft?.id !== f.id) draft = { id: f.id, n: '', v: ['0', '0', '0'] };
    const list = Object.entries(moved).map(([n, v]) => {
      const edit = btn(t('patternmove.edit'), () => { draft = { id: f.id, n, v: v.map(num) }; renderProps(); }, 'pc-btn btn-line btn-xs-cc');
      edit.dataset.movedEdit = n;
      const reset = btn(t('patternmove.reset'), () => setFeature(f.id, t('patternmove.undo'), (g) => setMoved(g, n, null)), 'pc-btn btn-line btn-xs-cc');
      reset.dataset.movedReset = n;
      const off = +n >= total ? ' ' + t('patternmove.beyond') : activeSkips({ ...f, count: f.type === 'pointpattern' ? total : f.count }).has(+n) ? ' ' + t('patternmove.skipped') : '';
      return el('div', { dataset: { movedRow: n } }, el('span', {}, `${n}: ${v.map(num).join(', ')}${off} `), edit, ' ', reset);
    });
    const input = (key, value, label, set) => {
      const i = el('input', { type: 'text', className: 'pc-input', value, 'aria-label': label, inputMode: 'decimal' });
      i.dataset.moveField = key;
      i.addEventListener('input', () => set(i.value));
      i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); apply(f, total); } });
      return i;
    };
    grid.push(el('span', { className: 'pc-props-sub' }, t('patternmove.title')), el('div', { className: 'span', dataset: { movedList: f.id } }, ...list, ...(list.length ? [] : [el('span', { className: 'pc-muted' }, t('patternmove.none'))])));
    grid.push(...field(t('patternmove.copy'), input('n', draft.n, t('patternmove.copy'), (v) => { draft.n = v; })));
    ['along', 'across', 'up'].forEach((k, c) => {
      const label = t(`patternmove.${k}`);
      grid.push(...field(label, input(k, draft.v[c], label, (v) => { draft.v[c] = v; })));
    });
    const go = btn(t('patternmove.apply'), () => apply(f, total), 'pc-btn btn-line btn-xs-cc');
    go.dataset.moveApply = f.id;
    grid.push(el('span', { className: 'span' }, go), el('span', { className: 'span pc-muted' }, t(`patternmove.hint.${f.type}`)));
  }

  function apply(f, total) {
    const n = Number(String(draft.n).trim());
    const max = Math.min(total - 1, NUMBER_MAX);
    if (!(Number.isInteger(n) && n >= 1 && n <= max)) { status(max >= 1 ? t('patternmove.err.number', { max }) : t('patternmove.err.no_copy'), true); return; }
    const v = draft.v.map((s) => { const x = String(s).trim().replace(',', '.'); return x === '' ? 0 : Number(x); });
    if (!v.every((x) => Number.isFinite(x) && Math.abs(x) <= MOVE_MAX)) { status(t('patternmove.err.offset'), true); return; }
    draft = null;
    setFeature(f.id, t('patternmove.undo'), (g) => setMoved(g, n, v));
  }

  return { rows };
}

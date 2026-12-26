/* SPDX-License-Identifier: Apache-2.0 */
/** pattern-values-ui.js — "Sizes per copy…" of a Point pattern, 0.15 MW.783: the row in Properties and its table. */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { commaRows, says } from './decimal-comma.js';   // MW.1746
import { formatNumber } from './expr.js';
import { patternPoints } from './pattern-points.js';
import { valueColumns, variableValues, cellValue, cleanValues, parseBlock, CELL_MAX } from './pattern-values.js';

const unit = (c) => (c.kind === 'angle' ? '°' : 'mm');
const title = (c) => `${c.seed.name}: ${c.label} (${unit(c)})`;   // i18n-ignore: a name, a translated label and a unit

/** The rows of the Point pattern's Properties grid. ph = { ctx, set, status }. */
export function sizesRows(f, grid, { ctx, set, status }) {
  const sk = ctx.part.features.find((g) => g.id === f.sketch);
  const total = sk ? patternPoints(sk.sketch, f.centers === true).length : 0;
  const cols = valueColumns(ctx.part, f), own = Object.keys(f.values || {}).length;
  const button = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', disabled: total < 2 || (!cols.length && !own), dataset: { patternSizes: f.id } }, t('patternvals.open'));
  button.addEventListener('click', () => open(f.id, { ctx, set, status }));
  grid.push(el('div', { className: 'span pc-actions' }, button));
  grid.push(el('span', { className: 'span pc-muted', dataset: { patternSizesNote: f.id } }, !cols.length && !own ? t('patternvals.none') : own ? t('patternvals.count', { n: own }) : t('patternvals.equal')));
}

async function open(id, { ctx, set, status }) {
  const f = ctx.part.features.find((g) => g.id === id);
  const sk = f && ctx.part.features.find((g) => g.id === f.sketch);
  if (!sk) return;
  const total = patternPoints(sk.sketch, f.centers === true).length;
  const cols = valueColumns(ctx.part, f), vars = variableValues(ctx.part), skip = new Set(f.skip || []);
  const keys = new Set(cols.map((c) => c.key));
  const stale = Object.values(f.values || {}).some((row) => Object.keys(row).some((k) => !keys.has(k)));
  const inputs = [];   // [row][column]
  const problem = el('p', { className: 'pc-msg is-error', role: 'alert', hidden: true, dataset: { sizesError: '' } });
  const rows = [];
  for (let n = 1; n < total; n++) {
    const line = cols.map((c) => el('input', { type: 'text', className: 'pc-input', value: f.values?.[n]?.[c.key] ?? '', placeholder: formatNumber(c.base), maxLength: CELL_MAX, spellcheck: false, autocomplete: 'off', 'aria-label': t('patternvals.cell', { n, column: title(c) }), dataset: { sizeCell: `${n}:${c.key}` } }));
    for (const box of line) box.dataset.comma = '';   // MW.1746
    inputs.push(line);
    rows.push(el('tr', {}, el('th', { scope: 'row' }, skip.has(n) ? t('patternvals.skipped', { n }) : String(n)), ...line.map((i) => el('td', {}, i))));
  }
  const table = el('table', {}, el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, t('patternvals.copy')), ...cols.map((c) => el('th', { scope: 'col' }, title(c))))), el('tbody', {}, ...rows));
  table.addEventListener('paste', (e) => {
    const r = inputs.findIndex((line) => line.includes(e.target));
    if (r < 0) return;
    const c = inputs[r].indexOf(e.target);
    let block = parseBlock(commaRows(e.clipboardData?.getData('text/plain') ?? ''), [...vars.keys()]);
    if (block.length === 1 && block[0].length === 1) return;   // one value: the box's own paste
    e.preventDefault();
    // a first column that counts the copies, as the spreadsheet may have it beside the sizes
    if (c === 0 && block[0].length === cols.length + 1 && block.every((row, i) => row[0] === String(r + 1 + i))) block = block.map((row) => row.slice(1));
    let left = 0;
    block.forEach((row, i) => row.forEach((v, j) => { const box = inputs[r + i]?.[c + j]; if (box) box.value = v.slice(0, CELL_MAX); else if (v) left++; }));
    if (left) status(t('patternvals.paste_left', { n: left }), true);
  });
  const clear = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { sizesClear: '' } }, t('patternvals.clear'));
  clear.addEventListener('click', () => { for (const line of inputs) for (const box of line) box.value = ''; });
  const body = el('div', { className: 'pc-copysizes' },
    el('p', { className: 'pc-note' }, says(t('patternvals.intro'))),
    stale ? el('p', { className: 'pc-note' }, t('patternvals.stale')) : null,
    el('div', { className: 'pc-table-scroll' }, table), problem, el('div', { className: 'pc-actions' }, clear));
  for (;;) {
    const choice = await ctx.ask({ title: t('patternvals.title', { name: f.name }), body, wide: true, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['apply', t('patternvals.apply'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    if (choice !== 'apply') return;
    const values = {};
    let first = '';
    inputs.forEach((line, r) => line.forEach((box, c) => {
      const s = box.value.trim();
      box.classList.remove('is-error');
      if (!s) return;
      const got = cellValue(s, cols[c].spec, vars);
      if (got.error) { box.classList.add('is-error'); first ||= t('patternvals.bad', { n: r + 1, column: title(cols[c]), error: got.error }); }
      (values[r + 1] ||= {})[cols[c].key] = s;
    }));
    problem.textContent = first;
    problem.hidden = !first;
    if (first) continue;
    // rows past the sketch's last point are kept, as the skip list is: more points bring them back
    for (const [n, row] of Object.entries(f.values || {})) if (+n >= total) values[n] = row;
    const next = cleanValues(values);
    if (JSON.stringify(next) === JSON.stringify(cleanValues(f.values))) return;
    set(t('patternvals.undo'), (g) => { if (next) g.values = next; else delete g.values; });
    return;
  }
}

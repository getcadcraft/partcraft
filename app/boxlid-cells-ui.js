/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels go through t(); the rest are identifiers. */
/**
 * boxlid-cells-ui.js — 0.16 MW.908: the Compartments fold of the Box and lid properties (see boxlid-cells.js), and the greying of the
 * choices that compartments and separate lids rule out. A setting at its start value is not written to the feature.
 */
import { t } from './i18n.js';
import { el } from './ui-util.js';
import { BOXLID_LIDS, CELL_KEYS, CELLS_MAX, LEAST_DIVIDER, cellsOf, cellsProblem, cellsFacts, hasDividers, separateLids } from './boxlid-cells.js';
import { postCentres } from './boxlid.js';

const R = (v) => String(+Number(v).toFixed(4));
let foldOpen = null;   // what the person last did with the fold (null: open when the box has compartments)

/** Drop what has gone back to its start value, and keep the group within the compartments along the length. */
function tidy(g) {
  if ((g.cellsL ?? 1) === 1) delete g.cellsL;
  if ((g.cellsW ?? 1) === 1) delete g.cellsW;
  if (g.divider === g.wall) delete g.divider;
  if (g.cellsL === undefined && g.cellsW === undefined) for (const k of CELL_KEYS) delete g[k];
  if (g.lids === 'group' && (g.cellsL ?? 1) < 2) delete g.lids;
  if (g.lids === 'one') delete g.lids;
  if (g.lids !== 'group') delete g.lidGroup;
  else if ((g.lidGroup ?? 2) > g.cellsL) g.lidGroup = g.cellsL;
  if (g.lidGroup === 2) delete g.lidGroup;
}

/** Why a change to the feature would be refused because of compartments or separate lids: the sentence, or ''. */
function why(f, change) {
  const g = { ...f, ...change };
  if (!hasDividers(g) && !separateLids(g)) return '';
  const p = cellsProblem(g, postCentres(g));
  return p ? t(p[0], p[1] || {}) : '';
}

const grey = (node, reason) => { if (!reason) return; node.disabled = true; node.title = t('boxlid.ui.not_with_cells', { why: reason }); };

/** Grey the options of a select whose choice the compartments rule out: change(value) is the change that choice would make. */
export function greyOptions(sel, f, change) {
  if (f.mode === 'opening' || (!hasDividers(f) && !separateLids(f))) return sel;
  for (const o of sel.options) if (!o.selected) grey(o, why(f, change(o.value)));
  const off = [...sel.options].find((o) => o.disabled);
  if (off) sel.title = off.title;
  return sel;
}

/** Grey an unticked box (latches, stacking, seal) that the compartments rule out. */
export function greyTick(label, f, key) {
  label.dataset.boxlidTick = key;
  if (f.mode !== 'opening' && !f[key] && (hasDividers(f) || separateLids(f))) {
    const reason = why(f, { [key]: true });
    if (reason) { grey(label.querySelector('input'), reason); label.title = label.querySelector('input').title; }
  }
  return label;
}

export function cellsRows(f, grid, { field, selectInput, numInput, set }) {
  const c = cellsOf(f), rows = [];
  const put = (change) => set(t('boxlid.undo.cells'), (g) => { change(g); tidy(g); });
  const whole = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v)));
  const num = (label, value, opts, apply, data) => { const i = numInput(value, apply, opts); i.dataset.boxlidCells = data; rows.push(...field(t(label), i)); };
  num('boxlid.ui.cells_l', c.nL, { min: 1, max: CELLS_MAX, step: 1, key: null }, (v) => put((g) => { g.cellsL = whole(v, 1, CELLS_MAX); }), 'l');
  num('boxlid.ui.cells_w', c.nW, { min: 1, max: CELLS_MAX, step: 1, key: null }, (v) => put((g) => { g.cellsW = whole(v, 1, CELLS_MAX); }), 'w');
  if (hasDividers(f)) num('boxlid.field.divider', c.d, { min: LEAST_DIVIDER, key: f.id + '.divider' }, (v) => put((g) => { g.divider = v; }), 'divider');
  if (hasDividers(f) || separateLids(f)) {
    const sel = greyOptions(selectInput(BOXLID_LIDS.map((k) => [k, t('boxlid.ui.lids.' + k)]), c.lids, (v) => put((g) => { g.lids = v; })), f, (v) => ({ lids: v, lidGroup: 2 }));
    sel.dataset.boxlidCells = 'lids';
    rows.push(...field(t('boxlid.ui.lids'), sel));
    if (c.lids === 'group') num('boxlid.ui.lid_group', c.group, { min: 2, max: Math.max(2, c.nL), step: 1, key: null }, (v) => put((g) => { g.lidGroup = whole(v, 2, Math.max(2, g.cellsL ?? 1)); }), 'group');
  }
  const fold = el('details', { className: 'span', open: foldOpen ?? (hasDividers(f) || separateLids(f)), dataset: { boxlidFold: '' } },
    el('summary', {}, t('boxlid.ui.compartments')), el('div', { className: 'pc-props' }, ...rows));
  fold.addEventListener('toggle', () => { foldOpen = fold.open; });
  grid.push(fold);
}

export function cellsNotes(f) {
  if (!hasDividers(f) && !separateLids(f)) return [];
  const F = cellsFacts(f), out = [];
  if (F.inside[0] > 0 && F.inside[1] > 0) out.push(el('p', { className: 'pc-note', dataset: { boxlidInside: F.inside.map(R).join(','), boxlidCount: String(F.compartments), boxlidLids: String(F.lids) } },
    t('boxlid.ui.cells_facts', { n: F.compartments, l: R(F.inside[0]), w: R(F.inside[1]), lids: F.lids })));
  out.push(el('p', { className: 'pc-note' }, t('boxlid.ui.cells_note')));
  return out;
}

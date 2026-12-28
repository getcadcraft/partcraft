/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels go through t(); the rest are identifiers. */
/**
 * boxlid-cells-ui.js — 0.16 MW.908: the Compartments fold of the Box and lid properties (see boxlid-cells.js), and the greying of the
 * choices that compartments and separate lids rule out. A setting at its start value is not written to the feature.
 */
import { t } from './i18n.js';
import { el } from './ui-util.js';
import { BOXLID_LIDS, CELL_KEYS, CELLS_MAX, LEAST_DIVIDER, cellsOf, cellsProblem, cellsFacts, hasDividers, separateLids, isDoors, DOOR_GAP_MIN, DOOR_GAP_MAX, LID_GAP } from './boxlid-cells.js';
import { boxlidDoorStrings } from './boxlid-doors-words.js';   // 0.16 MW.1606
import { postCentres } from './boxlid.js';
import { POCKET_SHAPES } from './magnet-shape.js';   // 0.16 MW.1552
import { LID_KEYS, LID_DEFAULTS, lidOf, lidsProblem, lidFacts, lidSpots } from './boxlid-lids.js';   // 0.16 MW.1102
export const lidsSeparate = separateLids;

const R = (v) => String(+Number(v).toFixed(4));
let foldOpen = null;   // what the person last did with the fold (null: open when the box has compartments)

/** Drop what has gone back to its start value, and keep the group within the compartments along the length. */
function tidy(g) {
  if ((g.cellsL ?? 1) === 1) delete g.cellsL;
  if ((g.cellsW ?? 1) === 1) delete g.cellsW;
  if (g.divider === g.wall) delete g.divider;
  if (g.lids !== 'doors' || g.doorGap === LID_GAP) delete g.doorGap;   // 0.16 MW.1606: two doors need no compartments
  if (g.cellsL === undefined && g.cellsW === undefined) for (const k of CELL_KEYS) if (!(g.lids === 'doors' && (k === 'lids' || k === 'doorGap'))) delete g[k];
  if (g.lids === 'group' && (g.cellsL ?? 1) < 2) delete g.lids;
  if (g.lids === 'one') delete g.lids;
  if (g.lids !== 'group') delete g.lidGroup;
  else if ((g.lidGroup ?? 2) > g.cellsL) g.lidGroup = g.cellsL;
  if (g.lidGroup === 2) delete g.lidGroup;
  // 0.16 MW.1102: the lids' extras only with separate lids, and none of their sizes at their start values
  if (g.lids === undefined) for (const k of LID_KEYS) delete g[k];
  if (!g.lidMagnet) for (const k of ['lidMagnet', 'magnetD', 'magnetT', 'magnetFit', 'magnetShape', 'magnetTurn']) delete g[k];
  if (g.magnetShape !== 'hex') delete g.magnetTurn;   // MW.1552
  if (!g.lidLabel) for (const k of ['lidLabel', 'labelL', 'labelW', 'labelDepth']) delete g[k];
  if (!g.lidHinge) delete g.lidHinge;
  for (const k of Object.keys(LID_DEFAULTS)) if (g[k] === LID_DEFAULTS[k]) delete g[k];
}

/** Why a change to the feature would be refused because of compartments or separate lids: the sentence, or ''. */
function why(f, change) {
  const g = { ...f, ...change };
  if (!hasDividers(g) && !separateLids(g)) return '';
  const p = cellsProblem(g, postCentres(g)) || lidsProblem(g);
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

export function cellsRows(f, grid, { field, selectInput, numInput, set, check }) {
  boxlidDoorStrings();
  const c = cellsOf(f), rows = [];
  const put = (change) => set(t('boxlid.undo.cells'), (g) => { change(g); tidy(g); });
  const whole = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v)));
  const num = (label, value, opts, apply, data) => { const i = numInput(value, apply, opts); i.dataset.boxlidCells = data; rows.push(...field(t(label), i)); };
  num('boxlid.ui.cells_l', c.nL, { min: 1, max: CELLS_MAX, step: 1, key: null }, (v) => put((g) => { g.cellsL = whole(v, 1, CELLS_MAX); }), 'l');
  num('boxlid.ui.cells_w', c.nW, { min: 1, max: CELLS_MAX, step: 1, key: null }, (v) => put((g) => { g.cellsW = whole(v, 1, CELLS_MAX); }), 'w');
  if (hasDividers(f)) num('boxlid.field.divider', c.d, { min: LEAST_DIVIDER, key: f.id + '.divider' }, (v) => put((g) => { g.divider = v; }), 'divider');
  {   // 0.16 MW.1606: offered without compartments too, for the two doors
    const kinds = hasDividers(f) || (separateLids(f) && !isDoors(f)) ? BOXLID_LIDS : ['one', 'doors'];
    const sel = greyOptions(selectInput(kinds.map((k) => [k, t('boxlid.ui.lids.' + k)]), c.lids, (v) => put((g) => { g.lids = v; if (v === 'doors') g.lidHinge = true; })), f, (v) => ({ lids: v, lidGroup: 2, ...(v === 'doors' ? { lidHinge: true } : {}) }));
    sel.dataset.boxlidCells = 'lids';
    rows.push(...field(t('boxlid.ui.lids'), sel));
    if (isDoors(f)) {
      num('boxlid.field.door_gap', c.gap, { min: DOOR_GAP_MIN, max: DOOR_GAP_MAX, key: f.id + '.doorGap' }, (v) => put((g) => { g.doorGap = v; }), 'gap');
      rows.push(el('p', { className: 'pc-note span', dataset: { boxlidDoorsNote: '' } }, t('boxlid.ui.doors_hinge_on')));
    }
    if (c.lids === 'group') num('boxlid.ui.lid_group', c.group, { min: 2, max: Math.max(2, c.nL), step: 1, key: null }, (v) => put((g) => { g.lidGroup = whole(v, 2, Math.max(2, g.cellsL ?? 1)); }), 'group');
  }
  if (separateLids(f) && check) {   // 0.16 MW.1102: magnets, label and hinge on the lids (the latch is the Latches tick above)
    const D = lidOf(f), tick = (key, label, undo) => {
      const box = check(t(label), !!f[key], (v) => set(t(undo), (g) => { if (v) g[key] = true; else delete g[key]; tidy(g); }));
      box.dataset.boxlidTick = key; if (key === 'lidHinge' && isDoors(f) && f[key]) { box.querySelector('input').disabled = true; box.title = t('boxlid.ui.doors_hinge_on'); }
      if (!f[key]) { const r = why(f, { [key]: true }); if (r) { box.querySelector('input').disabled = true; box.title = t('boxlid.ui.not_with_cells', { why: r }); } }
      rows.push(box);
    };
    const size = (label, key, min, data) => { const i = numInput(f[key] ?? D[key] ?? (key === 'labelL' ? +R(lidSpots(f)[0]?.label?.L) : key === 'labelW' ? +R(lidSpots(f)[0]?.label?.W) : undefined), (v) => set(t('boxlid.undo.lid_' + data), (g) => { g[key] = v; tidy(g); }), { min, key: f.id + '.' + key }); i.dataset.boxlidLid = key; rows.push(...field(t(label), i)); };
    tick('lidMagnet', 'boxlid.ui.lid_magnet', 'boxlid.undo.lid_magnet');
    if (f.lidMagnet) {
      size('boxlid.field.magnet_d', 'magnetD', 1e-6, 'magnet'); size('boxlid.field.magnet_t', 'magnetT', 1e-6, 'magnet'); size('boxlid.field.magnet_fit', 'magnetFit', 0, 'magnet');
      const shape = selectInput(POCKET_SHAPES.map((x) => [x, t('boxlid.ui.pocket_shape.' + x)]), D.magnetShape, (v) => set(t('boxlid.undo.lid_magnet'), (g) => { g.magnetShape = v; tidy(g); }));   // 0.16 MW.1552
      shape.dataset.boxlidLid = 'magnetShape';
      rows.push(...field(t('boxlid.ui.pocket_shape'), shape));
      if (D.magnetShape === 'hex') {
        rows.push(el('p', { className: 'pc-note span', dataset: { hexNote: '' } }, t('boxlid.ui.hex_note')));
        const turn = numInput(D.magnetTurn, (v) => set(t('boxlid.undo.lid_magnet'), (g) => { g.magnetTurn = v; tidy(g); }), { min: -360, max: 360, key: f.id + '.magnetTurn', kind: 'angle' });
        turn.dataset.boxlidLid = 'magnetTurn';
        rows.push(...field(t('boxlid.ui.pocket_turn'), turn));
      }
      rows.push(el('p', { className: 'pc-note span' }, t('boxlid.ui.magnet_note')));
    }
    tick('lidLabel', 'boxlid.ui.lid_label', 'boxlid.undo.lid_label');
    if (f.lidLabel) { size('boxlid.field.label_l', 'labelL', 1e-6, 'label'); size('boxlid.field.label_w', 'labelW', 1e-6, 'label'); size('boxlid.field.label_depth', 'labelDepth', 1e-6, 'label'); }
    tick('lidHinge', 'boxlid.ui.lid_hinge', 'boxlid.undo.lid_hinge');
  }
  const fold = el('details', { className: 'span', open: foldOpen ?? (hasDividers(f) || separateLids(f)), dataset: { boxlidFold: '' } },
    el('summary', {}, t('boxlid.ui.compartments')), el('div', { className: 'pc-props' }, ...rows));
  fold.addEventListener('toggle', () => { foldOpen = fold.open; });
  grid.push(fold);
}

export function cellsNotes(f) {
  if (!hasDividers(f) && !separateLids(f)) return [];
  boxlidDoorStrings();
  const F = cellsFacts(f), out = [];
  if (F.inside[0] > 0 && F.inside[1] > 0 && (hasDividers(f) || !isDoors(f))) out.push(el('p', { className: 'pc-note', dataset: { boxlidInside: F.inside.map(R).join(','), boxlidCount: String(F.compartments), boxlidLids: String(F.lids) } },
    t('boxlid.ui.cells_facts', { n: F.compartments, l: R(F.inside[0]), w: R(F.inside[1]), lids: F.lids })));
  const LF = lidFacts(f);
  if (isDoors(f)) {   // 0.16 MW.1606: the size of each door, the swing, the magnets
    const [l, w] = F.lidSizes[0] || [];
    if (LF && w > 0) out.push(el('p', { className: 'pc-note', dataset: { boxlidDoors: `${R(l)},${R(w)}`, boxlidGap: R(cellsOf(f).gap), boxlidOpen: String(LF.open), boxlidMagnets: String(LF.magnets) } },
      t('boxlid.ui.doors_facts', { l: R(l), w: R(w), gap: R(cellsOf(f).gap), open: LF.open }) + (LF.magnets ? ' ' + t('boxlid.ui.doors_magnets', { magnets: LF.magnets }) : '')));
  } else if (LF && (LF.magnets || LF.open)) out.push(el('p', { className: 'pc-note', dataset: { boxlidMagnets: String(LF.magnets), boxlidOpen: String(LF.open) } }, t('boxlid.ui.lids_facts', { magnets: LF.magnets, open: LF.open })));
  out.push(el('p', { className: 'pc-note' }, t('boxlid.ui.cells_note_2')));
  return out;
}

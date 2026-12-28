/* SPDX-License-Identifier: Apache-2.0 */
/**
 * screw-ui.js — the Hole panel's rows for a hole sized by its screw (0.14 MW.159): Screw size, Fit, the nut pocket's
 * numbers, and under them what is typed over (with Back to table), what has no table and what is only a starting value.
 * The model is screw-sizes.js. A size's label says "typed" or "starting value" itself, so it shows in the property grid too.
 */
import { t } from './i18n.js';
import { el } from './ui-util.js';
import { rivetNut, RIVET_SIZES, gripText } from './rivet-nut.js';
import { ALL_SIZES, ADDED_SIZES, isInch, FITS, SCREW_KINDS, FIT_KINDS, screwValues, isTyped, applyScrew, setScrew, backToTable, typeOver, THIN_NUT, CLEAR_KINDS, INCH_CLEARANCE_TABLE, INCH_FLAT_HEAD_TABLE } from './screw-sizes.js';

const STARTING = ['insert', 'selftap', 'rivetnut'];
const NAMES = { d: 'app.hole.diameter_mm', depth: 'app.props.depth_mm', cboreD: 'app.hole.cbore_d', cboreDepth: 'app.hole.cbore_depth', csinkD: 'ui.design.csink_d', csinkAngle: 'ui.design.csink_angle', nutAF: 'app.hole.nut_width', nutDepth: 'app.hole.nut_depth' };
/** The sizes the table fills for this hole that are on show. */
const filled = (f) => Object.keys(screwValues(f) || {}).filter((k) => k !== 'depth' || !f.through);

/** A size's label, saying when the number is typed over the table's, or is only a starting value. */
export function sizedLabel(f, key, label) {
  if (!f.screw || !filled(f).includes(key)) return label;
  if (isTyped(f, key)) return t('app.hole.typed_label', { label });
  return STARTING.includes(f.kind) ? t('app.hole.starting_label', { label }) : label;
}

/** 0.15 MW.844: an added size is offered only for a hole type that has its figures (the older sizes are offered as before). */
export const offers = (kind, size) => !ADDED_SIZES.includes(size) || !!screwValues({ kind, screw: size });

export function screwRows(f, grid, { field, selectInput, set }) {
  if (!SCREW_KINDS.includes(f.kind)) return;
  const sizes = f.kind === 'rivetnut'   // 0.15 MW.734: the table's sizes only (another one, from a file or a script, is shown as refused)
    ? [...(rivetNut(f.screw) ? [] : [[f.screw || '', t('app.hole.rivet_no_size', { size: f.screw || '—' })]]), ...RIVET_SIZES.map((s) => [s, s])]
    : [['', t('app.hole.screw_none')], ...ALL_SIZES.filter((s) => s === f.screw || offers(f.kind, s)).map((s) => [s, isInch(s) ? t('app.hole.screw_inch', { size: s }) : s])];   // 0.14 MW.340: the Unified inch series after the metric one
  const size = selectInput(sizes, f.screw || '', (v) => set(t('app.hole.screw'), (g) => setScrew(g, v || null)));
  size.dataset.holeScrew = '';
  grid.push(...field(t('app.hole.screw'), size));
  if (f.screw && FIT_KINDS.includes(f.kind)) {
    const fit = selectInput(FITS.map((k) => [k, t('app.hole.fit.' + k)]), f.fit || 'normal', (v) => set(t('app.hole.fit'), (g) => { g.fit = v; applyScrew(g); }));
    fit.dataset.holeFit = '';
    grid.push(...field(t('app.hole.fit'), fit));
  }
  if (isInch(f.screw) && CLEAR_KINDS.includes(f.kind)) {   // 0.17 MW.1173
    const table = f.clearFrom === 'table';
    const from = selectInput(['table', 'rule'].map((k) => [k, t('app.hole.clear_from.' + k)]), table ? 'table' : 'rule', (v) => set(t('app.hole.clear_from'), (g) => { if (v === 'table') g.clearFrom = 'table'; else delete g.clearFrom; applyScrew(g); }));
    from.dataset.holeClearFrom = '';
    grid.push(...field(t('app.hole.clear_from'), from));
    const missing = !table ? null : !INCH_CLEARANCE_TABLE[f.screw] ? 'app.hole.clear_unlisted' : f.kind === 'csink' && !INCH_FLAT_HEAD_TABLE[f.screw] ? 'app.hole.clear_no_head' : null;
    if (missing) grid.push(el('span', { className: 'span pc-muted', dataset: { holeClearNote: '' } }, t(missing, { size: f.screw })));
  }
  const rn = f.kind === 'rivetnut' && rivetNut(f.screw);
  if (rn) {   // 0.15 MW.734: the range follows the wall unless one is picked here
    const range = ([lo, hi]) => t('app.hole.rivet_range', { lo: gripText(lo), hi: gripText(hi) });
    const grip = selectInput([['', t('app.hole.rivet_auto')], ...rn.grips.map((g, i) => [String(i), range(g)])], f.grip === undefined ? '' : String(f.grip),
      (v) => set(t('app.hole.rivet_grip'), (g) => { if (v === '') delete g.grip; else g.grip = Number(v); }));
    grip.dataset.holeGrip = '';
    grid.push(...field(f.grip === undefined ? t('app.hole.rivet_grip') : t('app.hole.typed_label', { label: t('app.hole.rivet_grip') }), grip));
  }
}

/** 0.15 MW.741: Four corners, for a hole and a magnet pocket: a tick and the two edge distances. */
export function cornerRows(f, grid, { check, field, numInput, set }) {
  const tick = check(t('app.corners.on'), f.corners === true, (v) => set(t('app.corners.on'), (g) => {
    if (v) Object.assign(g, { corners: true, cornerU: g.cornerU ?? 5, cornerV: g.cornerV ?? 5 });
    else { delete g.corners; delete g.cornerU; delete g.cornerV; }
  }));
  grid.push(tick);
  if (f.corners !== true) return;
  for (const key of ['cornerU', 'cornerV']) {
    const label = t('app.corners.' + (key === 'cornerU' ? 'u' : 'v'));
    grid.push(...field(label, numInput(f[key], (v) => set(label, (g) => { g[key] = v; }), { min: 0.000001, key: f.id + '.' + key })));
  }
  grid.push(el('span', { className: 'span pc-muted', dataset: { cornersNote: '' } }, t(f.type === 'hole' ? 'app.corners.note_hole' : 'app.corners.note_pocket')));
}

export function nutRows(f, grid, { field, numInput, set, check }) {
  if (f.screw && THIN_NUT[f.screw]) grid.push(check(t('app.hole.nut_thin'), f.nutThin === true, (v) => set(t('app.hole.nut_thin'), (g) => { if (v) g.nutThin = true; else delete g.nutThin; applyScrew(g); })));   // 0.15 MW.741
  const row = (key, label, min, max) => grid.push(...field(sizedLabel(f, key, label),
    numInput(f[key], (v) => set(label, (g) => { g[key] = v; typeOver(g, key); if (key === 'gap') applyScrew(g); }), { min, max, key: f.id + '.' + key })));
  row('nutAF', t('app.hole.nut_width'), 0.000001, null);
  row('nutDepth', t('app.hole.nut_depth'), 0.000001, null);
  row('gap', t('app.hole.nut_gap'), 0, 5);
  row('turn', t('app.hole.nut_turn'), -360, 360);
  grid.push(...field(t('app.hole.nut_sink'), numInput(f.nutSink || 0, (v) => set(t('app.hole.nut_sink'), (g) => { if (v > 0) g.nutSink = v; else delete g.nutSink; }), { min: 0, key: f.id + '.nutSink' })));   // 0.15 MW.741
}

export function screwNotes(f, grid, { btn, set, result }) {
  if (!SCREW_KINDS.includes(f.kind)) return;
  const note = (key, vars, data) => grid.push(el('span', { className: 'span pc-muted', dataset: data || {} }, t(key, vars)));
  if (f.kind === 'insert') note('app.hole.insert_needs', {}, { holeInsertNeeds: '' });   // 0.14 MW.340: what the wall and floor check asks for
  if (!f.screw && f.kind === 'insert') note('app.hole.screw_custom', {}, { holeCustom: '' });
  if (!f.screw) return;
  if (!screwValues(f)) { note('app.hole.no_table', { size: f.screw }, { holeNoTable: '' }); return; }
  if (f.kind === 'rivetnut') {   // 0.15 MW.734: what the rebuild chose, and whose figures these are
    if (result?.rivet?.note) grid.push(el('span', { className: 'span', dataset: { holeRivet: '' } }, result.rivet.note));
    note('app.hole.start_rivet', {}, { holeStarting: '' });
    if (f.grip !== undefined) {
      const back = btn(t('app.hole.back'), () => set(t('app.hole.back'), (g) => { delete g.grip; }), 'pc-linkbtn');
      back.dataset.holeBack = 'grip';
      grid.push(el('span', { className: 'span pc-muted' }, t('app.hole.typed_line', { label: t('app.hole.rivet_grip') }), ' ', back));
    }
  }
  if (f.kind === 'insert') note('app.hole.start_insert', {}, { holeStarting: '' });
  else if (f.kind === 'selftap') note('app.hole.start_selftap', {}, { holeStarting: '' });
  else if (f.kind === 'cbore') note('app.hole.cbore_note');
  else if (f.kind === 'nut') { note('app.hole.nut_note'); if (f.nutThin) note('app.hole.nut_thin_note', {}, { holeThin: '' }); }
  for (const key of filled(f)) {
    if (!isTyped(f, key)) continue;
    const back = btn(t('app.hole.back'), () => set(t('app.hole.back'), (g) => backToTable(g, key)), 'pc-linkbtn');
    back.dataset.holeBack = key;
    grid.push(el('span', { className: 'span pc-muted' }, t('app.hole.typed_line', { label: t(NAMES[key]) }), ' ', back));
  }
}

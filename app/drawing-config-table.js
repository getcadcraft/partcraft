/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-config-table.js — the configuration table of a part drawing (0.14 MW.245; DOM-free): a row for each configuration, a column
 * for each ticked parameter, the configuration the part shows marked. It is a table item (drawing-items.js) with
 * `cfg: { cols: [parameter name], h: text height }`; the cells are made from the part each time the sheet is composed.
 *
 *   readTableCfg(raw) → clean cfg or null
 *   configRecord(part, cfg, { measure }) → { rec (a draftkit/tables.js record), marked (row index of the record, or -1), gone: [names] }
 *   parameterChoices(part) → [{ name, set }]     the driving parameters; set = a configuration has a value for it
 *   followColumns(items, before, after)          renamed parameters keep their columns
 * 0.14 MW.553: `cfg.props: [property name]` adds the part's own properties as columns after the parameters (the same value in every
 * row: a property belongs to the part, not to a configuration), and `cfg.asm: true` makes the table of an assembly drawing:
 *   assemblyRecord(bom, cfg, { measure }) → { rec, marked: -1, gone }   a row for each part placed (bom.js bomRows): name, quantity, the
 *                                                                      configuration in use, then the property columns
 *   propChoices(part) → [name]    the part's own property names;  asmPropChoices(bom) → [name]  those of the placed parts, once each
 */
import { tableFromRows } from './draftkit/tables.js';
import { rowMatches } from './configs.js';
import { checkRow } from './config-rules.js';
import { isDriving } from './params.js';
import { formatNumber } from './expr.js';
import { fieldsOf, valueText } from './part-props.js';
import { t } from './i18n.js';

export const TABLE_MAX_COLS = 14, TABLE_MAX_ROWS = 90;

export function readTableCfg(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.cols)) return null;
  const cols = [...new Set(raw.cols.filter((c) => typeof c === 'string' && /^[A-Za-z_]\w{0,63}$/.test(c)))].slice(0, TABLE_MAX_COLS);
  const asm = raw.asm === true;
  const props = [], seen = new Set();
  for (const n of Array.isArray(raw.props) ? raw.props : []) {
    const k = typeof n === 'string' ? n.toLowerCase() : '';
    if (typeof n === 'string' && n.length >= 1 && n.length <= 40 && !/[\u0000-\u001f\u007f-\u009f]/.test(n) && n.trim() === n && !seen.has(k)) { seen.add(k); props.push(n); }
  }
  const h = typeof raw.h === 'number' && Number.isFinite(raw.h) && raw.h >= 1 && raw.h <= 20 ? raw.h : 2.5;
  if (asm) cols.length = 0;
  props.length = Math.min(props.length, TABLE_MAX_COLS - cols.length);
  return { cols, ...(props.length ? { props } : {}), ...(asm ? { asm: true } : {}), h };
}

export function parameterChoices(part) {
  const rows = part?.configs?.rows || [];
  return (part?.params?.vars || []).filter(isDriving).map((v) => ({ name: v.name, set: rows.some((r) => r.values[v.name] !== undefined) }));
}

function shownRow(part) {
  const row = part.configs.rows.find((r) => r.name === part.configs.active);
  if (!row || !part.params) return -1;
  const off = new Set(part.rules ? checkRow(part.rules, part.params, part.features, row).off : []);
  return rowMatches(part.params, row, part.features.filter((f) => !off.has(f.id)), part.configs) ? part.configs.rows.indexOf(row) : -1;
}

const words = (s) => String(s).replace(/^=/, ' =');   // a name is a name: a leading "=" is not a formula

export function configRecord(part, cfg, { measure = null } = {}) {
  const rows = part?.configs?.rows || [];
  const known = new Set((part?.params?.vars || []).map((v) => v.name));
  const cols = cfg.cols.filter((c) => known.has(c));
  const shown = rows.length ? shownRow(part) : -1;
  const blank = cols.map(() => '');
  const own = fieldsOf(part), wanted = cfg.props || [];
  const mine = wanted.map((n) => own.find((f) => f.name.toLowerCase() === n.toLowerCase()) || null);   // 0.14 MW.553
  const shownProps = wanted.filter((n, i) => mine[i]);
  const propText = mine.filter(Boolean).map((f) => words(valueText(f)));
  const blank2 = [...blank, ...shownProps.map(() => '')];
  const body = rows.slice(0, TABLE_MAX_ROWS).map((r, i) => [words((i === shown ? '» ' : '') + r.name), ...cols.map((c) => (r.values[c] === undefined ? '–' : formatNumber(r.values[c]))), ...propText]);
  if (rows.length > TABLE_MAX_ROWS) body.push([t('mw245.table.more', { n: rows.length - TABLE_MAX_ROWS }), ...blank2]);
  if (!rows.length) body.push([t('mw245.table.none'), ...blank2]);
  const rec = tableFromRows([[t('mw245.table.name'), ...cols.map(words), ...mine.filter(Boolean).map((f) => words(f.name))], ...body], { h: cfg.h, header: true, measure });
  return { rec, marked: shown >= 0 && shown < TABLE_MAX_ROWS ? shown + 1 : -1, gone: [...cfg.cols.filter((c) => !known.has(c)), ...wanted.filter((n, i) => !mine[i])] };
}

export function followColumns(items, before, after) {
  const b = before?.vars || [], a = after?.vars || [];
  if (b.length !== a.length) return;
  const ren = new Map();
  b.forEach((v, i) => { if (v.name !== a[i].name && !a.some((x) => x.name === v.name)) ren.set(v.name, a[i].name); });
  if (ren.size) for (const q of items || []) if (q.cfg) q.cfg.cols = q.cfg.cols.map((c) => ren.get(c) || c);
}

export const propChoices = (part) => fieldsOf(part).map((f) => f.name);
export function asmPropChoices(bom) {
  const seen = new Map();
  for (const r of bom || []) for (const n of r.fields || []) if (!seen.has(n.toLowerCase())) seen.set(n.toLowerCase(), n);
  return [...seen.values()];
}

/** The table of an assembly drawing: each part placed with its quantity and the configuration in use (as saved when it has none). */
export function assemblyRecord(bom, cfg, { measure = null } = {}) {
  const rows = bom || [], wanted = cfg.props || [];
  const here = new Set(asmPropChoices(rows).map((n) => n.toLowerCase()));
  const shown = wanted.filter((n) => here.has(n.toLowerCase()));
  const body = rows.slice(0, TABLE_MAX_ROWS).map((r) => [words(r.name), String(r.qty), words(r.cfg || t('mw553.table.as_saved')), ...shown.map((n) => words(r.props?.get(n.toLowerCase()) ?? '–'))]);
  if (rows.length > TABLE_MAX_ROWS) body.push([t('mw245.table.more', { n: rows.length - TABLE_MAX_ROWS }), '', '', ...shown.map(() => '')]);
  if (!rows.length) body.push([t('mw553.table.none'), '', '', ...shown.map(() => '')]);
  const rec = tableFromRows([[t('mw553.table.part'), t('mw553.table.qty'), t('mw245.table.name'), ...shown.map(words)], ...body], { h: cfg.h, header: true, measure });
  return { rec, marked: -1, gone: wanted.filter((n) => !here.has(n.toLowerCase())) };
}

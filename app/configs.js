/* SPDX-License-Identifier: Apache-2.0 */
/**
 * configs.js — configurations: design-table rows saved in the part (0.4 P18; DOM-free, no part.js import).
 *
 *   part.configs (optional, file version 3; absent when there are no rows):
 *     { rows: [{ name, values: { <parameter name>: number }, off?: [<feature id>] }], active: <row name> | null }
 *   A row holds values for the part's driving parameters (plain numbers, params.js isDriving); applying it sets those
 *   parameters (applyOverrides) and marks it active. Equations and formula parameters follow as usual.
 *   0.16 MW.1149: a row may also hold `texts: { <word or choice name>: string }` (written only when the part has words or choices), its own
 *   value for each; applying the row sets them, and an older reader ignores the key.
 *   0.6 LC.14 (round 2): a row may also turn features off (`off`, written only when it has some). Once any row turns a
 *   feature off, the configurations control features: applying a row turns its `off` features off and every other
 *   feature on (a row without `off` = everything on). Such a part is file version 4 (part.js fileVersion).
 *
 *   readConfigs(raw, params, features)  untrusted file data → clean configs, or null (no rows); throws Error in words;
 *                                  `off` keeps only ids of `features` (the part's), in the part's order
 *   rowFromCurrent(params, name, features)  { name, values[, off] } of every driving parameter's current value and the
 *                                  features turned off now
 *   saveRow(cfg, row, {keepOff})   add, or replace the row of that name → cfg (keepOff: a replaced row keeps its own
 *                                  `off`, for design-table imports, which carry values only)
 *   applyRow(params, row)          the parameters take the row's values (throws for a parameter the part lacks)
 *   controlsFeatures(cfg)          does any row turn a feature off?
 *   featuresOff(cfg, row)          → Set of feature ids the row turns off, or null when the configurations don't control
 *                                  features (then applying a row leaves them as they are)
 *   rowMatches(params, row, features, cfg)  do the current values (and, when cfg controls features, the features turned
 *                                  off) equal the row's? (the active row is "changed" when not)
 *   renameRow / deleteRow          → cfg (null when the last row goes)
 *   followParams(cfg, before, after)  after a parameter edit: renamed parameters carry their values, deleted ones drop out
 *   rowsFromTable(csv, params)     a CSV design table (params.js readDesignTable) → rows
 *   tableScales(csv, params)       the "<name> scales" columns (yes / no) → Map(parameter → boolean); read when present, ignored when absent (0.14 MW.378)
 *   tableSources(csv, params)      where the values came from, when the table says → Map(parameter → { kind, how? })
 *   configsCsv(cfg, params)        the rows as CSV (name + one column per parameter any row sets; then, for each parameter
 *                                  of `params` with a recorded source, "<name> source", "… source note", "… source link", "… source page" and "… source quote")
 */
import { readDesignTable, isDriving, isText, checkTextValue, evaluateVars, splitCsv } from './params.js';
import { formatNumber } from './expr.js';
import { t } from './i18n.js';

export const CONFIG_MAX_ROWS = 500;
export const CONFIG_NAME_MAX = 60;
const CONTROL = /[\u0000-\u001f\u007f]/g;

export const cleanName = (s) => String(s ?? '').replace(CONTROL, '').trim().slice(0, CONFIG_NAME_MAX);
const varNames = (params) => new Set((params?.vars || []).map((v) => v.name));

const copyRow = (r) => ({ name: r.name, values: { ...r.values }, ...(r.off && r.off.length ? { off: [...r.off] } : {}), ...(r.texts && Object.keys(r.texts).length ? { texts: { ...r.texts } } : {}) });
const offNow = (features) => (features || []).filter((f) => f.suppressed).map((f) => f.id);

export function readConfigs(raw, params, features = null) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'object' || !Array.isArray(raw.rows) || raw.rows.length > CONFIG_MAX_ROWS) throw new Error(t('configs.err.list'));
  const names = varNames(params), seen = new Set(), rows = [];
  for (const r of raw.rows) {
    const name = r && typeof r.name === 'string' ? cleanName(r.name) : '';
    if (!name || seen.has(name.toLowerCase())) throw new Error(t('configs.err.name'));
    seen.add(name.toLowerCase());
    if (!r.values || typeof r.values !== 'object' || Array.isArray(r.values)) throw new Error(t('configs.err.values', { name }));
    const values = {};
    for (const [k, v] of Object.entries(r.values)) {
      if (!names.has(k)) throw new Error(t('configs.err.unknown', { name, param: String(k).slice(0, 40) }));
      if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(t('configs.err.number', { name, param: k }));
      values[k] = v;
    }
    const row = { name, values };
    if (r.texts !== undefined) {   // 0.16 MW.1149
      if (!r.texts || typeof r.texts !== 'object' || Array.isArray(r.texts)) throw new Error(t('configs.err.values', { name }));
      const texts = {};
      for (const [k, v] of Object.entries(r.texts)) {
        const w = (params?.vars || []).find((x) => x.name === k);
        if (!w || !isText(w)) throw new Error(t('configs.err.unknown', { name, param: String(k).slice(0, 40) }));
        const c = typeof v === 'string' ? checkTextValue(w, v) : { ok: false, error: t('configs.err.values', { name }) };
        if (!c.ok) throw new Error(`${name}: ${c.error}`);
        texts[k] = c.text;
      }
      if (Object.keys(texts).length) row.texts = texts;
    }
    // turned-off features: ids of the part's own features, once each, in the part's order (unknown ones dropped)
    if (Array.isArray(r.off) && features) {
      const want = new Set(r.off.filter((x) => typeof x === 'string'));
      const off = features.filter((f) => want.has(f.id)).map((f) => f.id);
      if (off.length) row.off = off;
    }
    rows.push(row);
  }
  if (!rows.length) return null;
  const active = typeof raw.active === 'string' && rows.some((r) => r.name === raw.active) ? raw.active : null;
  return { rows, active };
}

export function rowFromCurrent(params, name, features = null) {
  const vals = evaluateVars(params).values, values = {};
  for (const v of params?.vars || []) if (isDriving(v) && Number.isFinite(vals.get(v.name))) values[v.name] = vals.get(v.name);
  const off = offNow(features), texts = {};
  for (const v of params?.vars || []) if (isText(v)) texts[v.name] = v.text;   // 0.16 MW.1149
  return { name: cleanName(name), values, ...(off.length ? { off } : {}), ...(Object.keys(texts).length ? { texts } : {}) };
}

export function saveRow(cfg, row, { keepOff = false } = {}) {
  const out = cfg ? { rows: cfg.rows.map(copyRow), active: cfg.active } : { rows: [], active: null };
  const i = out.rows.findIndex((r) => r.name.toLowerCase() === row.name.toLowerCase());
  if (i >= 0) out.rows[i] = copyRow({ name: out.rows[i].name, values: row.values, off: keepOff ? out.rows[i].off : row.off, texts: keepOff ? out.rows[i].texts : row.texts });
  else { if (out.rows.length >= CONFIG_MAX_ROWS) throw new Error(t('configs.err.many', { n: CONFIG_MAX_ROWS })); out.rows.push(copyRow(row)); }
  return out;
}

export const controlsFeatures = (cfg) => !!cfg && cfg.rows.some((r) => r.off && r.off.length);
export const featuresOff = (cfg, row) => (controlsFeatures(cfg) ? new Set(row.off || []) : null);

export function applyRow(params, row) {
  for (const [k, v] of Object.entries(row.values)) {
    const w = (params?.vars || []).find((x) => x.name === k);
    if (!w) throw new Error(t('configs.err.missing', { name: row.name, param: k }));
    w.expr = formatNumber(v);
  }
  for (const [k, v] of Object.entries(row.texts || {})) {   // 0.16 MW.1149
    const w = (params?.vars || []).find((x) => x.name === k);
    if (!w || !isText(w)) throw new Error(t('configs.err.missing', { name: row.name, param: k }));
    const c = checkTextValue(w, v);
    if (!c.ok) throw new Error(`${row.name}: ${c.error}`);
    w.text = c.text;
  }
}

export function rowMatches(params, row, features = null, cfg = null) {
  const vals = evaluateVars(params).values;
  const sameText = Object.entries(row.texts || {}).every(([k, v]) => (params?.vars || []).find((x) => x.name === k)?.text === v);   // 0.16 MW.1149
  const same = sameText && Object.entries(row.values).every(([k, v]) => { const c = vals.get(k); return Number.isFinite(c) && Math.abs(c - v) <= 1e-12 * Math.max(1, Math.abs(v)); });
  const off = features && featuresOff(cfg, row);
  return same && (!off || (features || []).every((f) => !!f.suppressed === off.has(f.id)));
}

export function renameRow(cfg, from, to) {
  const name = cleanName(to);
  if (!name) throw new Error(t('configs.err.name'));
  if (cfg.rows.some((r) => r.name !== from && r.name.toLowerCase() === name.toLowerCase())) throw new Error(t('configs.err.taken', { name }));
  return { rows: cfg.rows.map((r) => (r.name === from ? copyRow({ ...r, name }) : copyRow(r))), active: cfg.active === from ? name : cfg.active };
}

export function deleteRow(cfg, name) {
  const rows = cfg.rows.filter((r) => r.name !== name).map(copyRow);
  return rows.length ? { rows, active: cfg.active === name ? null : cfg.active } : null;
}

/** Parameters renamed in place (same position, new name) carry their values; values of parameters that are gone drop. */
export function followParams(cfg, before, after) {
  if (!cfg) return null;
  const b = before?.vars || [], a = after?.vars || [];
  const ren = new Map();
  if (b.length === a.length) b.forEach((v, i) => { if (v.name !== a[i].name) ren.set(v.name, a[i].name); });
  const names = varNames(after);
  const rows = cfg.rows.map((r) => {
    const values = {};
    for (const [k, v] of Object.entries(r.values)) { const n = ren.get(k) || k; if (names.has(n)) values[n] = v; }
    const texts = {};
    for (const [k, v] of Object.entries(r.texts || {})) { const n = ren.get(k) || k; if (names.has(n)) texts[n] = v; }
    return copyRow({ name: r.name, values, off: r.off, texts });
  });
  return { rows, active: cfg.active };
}

export function rowsFromTable(csv, params) {
  const r = readDesignTable(csv, params);
  if (!r.ok) throw new Error(r.error);
  return r.rows.map((row) => ({ name: cleanName(row.name), values: Object.fromEntries(row.overrides) }));
}

/**
 * Cells copied from a spreadsheet (tabs between cells; 0.14 MW.245): the first row is `name` and parameter names. → rows, each with
 * only the values it filled in. Every unknown column is named; the numbers are checked as the CSV reader checks them.
 */
export function rowsFromPaste(text, params) {
  const lines = String(text).replace(/^\uFEFF/, '').split(/\r\n?|\n/).filter((l) => l.trim() !== '');
  const cells = lines.map((l) => splitCsv(l, '\t').map((c) => c.trim()));
  if (cells.length < 2) throw new Error(t('mw245.paste.err.shape'));
  const head = cells[0];
  while (head.length && head[head.length - 1] === '') head.pop();
  if (head.length < 2 || !/^(name|config|configuration)$/i.test(head[0])) throw new Error(t('mw245.paste.err.shape'));
  const known = varNames(params);
  const unknown = head.slice(1).filter((h) => !known.has(h) && !/^\S+ +(?:source( +note)?|scales)$/i.test(h));
  if (unknown.length) throw new Error(t('mw245.paste.err.unknown', { names: unknown.map((h) => h.slice(0, 40) || '?').join(', ') }));
  const driven = head.slice(1).filter((h) => known.has(h) && !isDriving(params.vars.find((v) => v.name === h)));
  if (driven.length) throw new Error(t('mw245.paste.err.formula', { names: driven.join(', ') }));
  const seen = new Set();
  cells.slice(1).forEach((row, i) => {
    const name = cleanName(row[0] ?? '');
    if (!name) throw new Error(t('mw245.paste.err.noname', { n: i + 2 }));
    if (seen.has(name.toLowerCase())) throw new Error(t('mw245.paste.err.twice', { name }));
    seen.add(name.toLowerCase());
  });
  if (seen.size > CONFIG_MAX_ROWS) throw new Error(t('configs.err.many', { n: CONFIG_MAX_ROWS }));
  const quoted = cells.map((row) => head.map((_, j) => `"${String(row[j] ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  return rowsFromTable(quoted, params);
}

/** 0.14 MW.378: the "<name> scales" columns of a design table → Map(parameter → false (Keeps) | true (Scales)); none when absent. */
export function tableScales(csv, params) {
  const r = readDesignTable(csv, params);
  if (!r.ok) throw new Error(r.error);
  return r.scales || new Map();
}

export function tableSources(csv, params) {
  const r = readDesignTable(csv, params);
  if (!r.ok) throw new Error(r.error);
  return r.sources;
}

/** One CSV cell. A text a spreadsheet would read as a formula gets a leading ' (as every CSV PartCraft writes). */
export const csvCell = (s) => { let x = String(s); if (/^'*[=+\-@\t\r]/.test(x) && !/^-?\d+([.,]\d+)?([eE][+-]?\d+)?$/.test(x)) x = "'" + x; return /[",;\r\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x; };

export function configsCsv(cfg, params = null) {
  const cols = [];
  for (const r of cfg?.rows || []) for (const k of Object.keys(r.values)) if (!cols.includes(k)) cols.push(k);
  const src = (params?.vars || []).filter((v) => v.from);
  const keeps = (params?.vars || []).filter((v) => v.scale === false);   // 0.14 MW.378: "<name> scales" = no, on every row
  const lines = [['name', ...cols, ...keeps.map((v) => `${v.name} scales`), ...src.flatMap((v) => [`${v.name} source`, `${v.name} source note`, `${v.name} source link`, `${v.name} source page`, `${v.name} source quote`])],   // i18n-ignore: design table column words the reader looks for
    ...(cfg?.rows || []).map((r) => [r.name, ...cols.map((c) => (r.values[c] === undefined ? '' : formatNumber(r.values[c]))), ...keeps.map(() => 'no'), ...src.flatMap((v) => [v.from.kind, v.from.how || '', v.from.link || '', v.from.page || '', v.from.quote || ''])])];
  return lines.map((l) => l.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

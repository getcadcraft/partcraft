/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-table.js — configurations of an assembly in a table (0.14 MW.493, lane 1: the model; DOM-free).
 *   asm.table = { cols: [{ id: 'c<n>', kind: 'in' | 'cfg' | 'joint', inst?, joint?, key? }],
 *                 rows: [{ id: 'r<n>', name, cells: { [col id]: true | false | 'configuration name' | number } }], use: row id | null }
 * A column is a placed part's In (true = in), a placed part's Configuration ('' = as saved) or one value of a joint (degrees or mm).
 * A cell left out of a row means: leave that as it is. A part that is out is `inst.out = true`; its pattern copies are out with it
 * (outSet). Lane 3 makes the parts list, mass, joints and file follow `out`; this file only says who is out and writes the values.
 * The assembly file version for a table is set by lane 3 (not here).
 *
 *   newTable() / addColumn(asm, spec) → col / removeColumn / addRow(asm, name?) → row / addRowFromNow(asm, name?) → row / deleteRow / renameRow
 *   setCell(asm, rowId, colId, value)         value as typed (text is read by the column's kind); '' clears the cell
 *   rowFromNow(asm) → { cells }                the assembly as it is, over the table's columns
 *   checkTable(asm, rowId?) → [{ row, col, cell, reason }]   reasons in words; an empty list = the row can be used
 *   applyRow(asm, rowId) → [changes]           throws (naming the cell) when a check fails; changes = [{ kind: 'in' | 'cfg' | 'joint', … }]
 *   rowInUse(asm) → row id | null              the row the assembly shows exactly now (asm.table.use when it still does)
 *   outSet(asm) → Set of instance ids that are out (own flag, or a pattern source that is out)
 *   heldOffJoints(asm) → Map(joint id → reason words)   joints with an end that is out
 *   toCSV(asm, sep = ',') → text   fromCSV(asm, text) → { cols, rows, problems }   (comma, semicolon or tab separated; quotes as usual)
 *   installCSV(asm, text) → { rows, problems }   replaces the table's rows from pasted text
 */
import * as A from './assembly.js';
import * as CF from './asm-config.js';
import { baseOf } from './asm-config-read.js';
import { t } from './i18n.js';

export const MAX_ROWS = 500, MAX_COLS = 400;
const clean = (s, max = 60) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
const lower = (s) => s.toLowerCase();
const isNum = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e9;
const YES = new Set(['yes', 'y', 'true', '1', 'in']), NO = new Set(['no', 'n', 'false', '0', 'out']);
const inst = (asm, id) => asm.instances.find((i) => i.id === id) || null;
const joint = (asm, id) => asm.joints.find((j) => j.id === id) || null;

export const newTable = () => ({ cols: [], rows: [], use: null });
const tab = (asm) => asm.table ||= newTable();

/** The words people see for a yes/no cell. */
export const inWord = (v) => t(v ? 'mw493.in' : 'mw493.out');
function readIn(text) {
  const s = lower(clean(text));
  if (YES.has(s) || s === lower(t('mw493.in')) || s === lower(t('mw493.yes'))) return true;
  if (NO.has(s) || s === lower(t('mw493.out')) || s === lower(t('mw493.no'))) return false;
  return null;
}

// ---------------------------------------------------------------- columns and rows

export function colHeader(asm, c) {
  if (c.kind === 'joint') { const j = joint(asm, c.joint); return (j ? j.name : '?') + ' | ' + c.key; }
  const i = inst(asm, c.inst);
  return (i ? i.name : '?') + ' | ' + t(c.kind === 'in' ? 'mw493.col_in' : 'mw493.col_cfg');
}

export function addColumn(asm, spec) {
  const tb = tab(asm);
  if (tb.cols.length >= MAX_COLS) throw new Error(t('mw493.err_too_many_cols', { max: MAX_COLS }));
  if (spec.kind === 'joint') {
    const j = joint(asm, spec.joint);
    if (!j) throw new Error(t('mw493.err_joint_gone'));
    if (!A.JOINT_DOF[j.type]?.includes(spec.key)) throw new Error(t('mw493.err_no_value', { name: j.name, key: String(spec.key) }));
  } else if (spec.kind === 'in' || spec.kind === 'cfg') {
    const i = inst(asm, spec.inst);
    if (!i) throw new Error(t('mw493.err_part_gone'));
    if (i.pat || i.mir || i.hs) throw new Error(t('mw493.err_copy', { name: i.name }));   // a copy follows its source
    if (spec.kind === 'cfg' && !CF.canPick(baseOf(asm.parts[i.part]))) throw new Error(t('mw493.err_one_cfg', { name: i.name }));
  } else throw new Error(t('mw493.err_kind'));
  const same = tb.cols.find((c) => c.kind === spec.kind && c.inst === spec.inst && c.joint === spec.joint && c.key === spec.key);
  if (same) return same;
  const col = { id: 'c' + asm.seq++, kind: spec.kind, ...(spec.kind === 'joint' ? { joint: spec.joint, key: spec.key } : { inst: spec.inst }) };
  tb.cols.push(col);
  return col;
}

export function removeColumn(asm, colId) {
  const tb = tab(asm);
  tb.cols = tb.cols.filter((c) => c.id !== colId);
  for (const r of tb.rows) delete r.cells[colId];
}

function freeRowName(asm, name) {
  const rows = tab(asm).rows, n = clean(name);
  if (n) {
    if (rows.some((r) => lower(r.name) === lower(n))) throw new Error(t('mw493.err_name_used', { name: n }));
    return n;
  }
  for (let k = rows.length + 1; ; k++) { const g = t('mw493.default_name', { n: k }); if (!rows.some((r) => lower(r.name) === lower(g))) return g; }
}

export function addRow(asm, name, cells = {}) {
  const tb = tab(asm);
  if (tb.rows.length >= MAX_ROWS) throw new Error(t('mw493.err_too_many_rows', { max: MAX_ROWS }));
  const row = { id: 'r' + asm.seq++, name: freeRowName(asm, name), cells: { ...cells } };
  tb.rows.push(row);
  return row;
}

export function renameRow(asm, rowId, name) {
  const tb = tab(asm), r = tb.rows.find((x) => x.id === rowId), n = clean(name);
  if (!r) throw new Error(t('mw493.err_row_gone'));
  if (!n) throw new Error(t('mw493.err_name_empty'));
  if (tb.rows.some((x) => x !== r && lower(x.name) === lower(n))) throw new Error(t('mw493.err_name_used', { name: n }));
  r.name = n;
  return r;
}

export function deleteRow(asm, rowId) {
  const tb = tab(asm);
  if (!tb.rows.some((r) => r.id === rowId)) throw new Error(t('mw493.err_row_gone'));
  tb.rows = tb.rows.filter((r) => r.id !== rowId);
  if (tb.use === rowId) tb.use = null;
}

/** The configuration name a placed part shows now ('' = as saved). */
const cfgNow = (asm, i) => asm.parts[i.part]?.cfg?.name || '';

function nowCell(asm, c) {
  if (c.kind === 'joint') { const j = joint(asm, c.joint); return j && typeof j[c.key] === 'number' ? j[c.key] : undefined; }
  const i = inst(asm, c.inst);
  if (!i) return undefined;
  return c.kind === 'in' ? !i.out : cfgNow(asm, i);
}

export function rowFromNow(asm) {
  const cells = {};
  for (const c of tab(asm).cols) { const v = nowCell(asm, c); if (v !== undefined) cells[c.id] = v; }
  return { cells };
}

export function addRowFromNow(asm, name) {
  const row = addRow(asm, name, rowFromNow(asm).cells);
  tab(asm).use = row.id;   // it is what the assembly shows
  return row;
}

export function setCell(asm, rowId, colId, value) {
  const tb = tab(asm), r = tb.rows.find((x) => x.id === rowId), c = tb.cols.find((x) => x.id === colId);
  if (!r || !c) throw new Error(t('mw493.err_row_gone'));
  if (value === '' || value === null || value === undefined) { delete r.cells[colId]; return; }
  r.cells[colId] = readCell(c, value);
}

/** Text as typed → the cell's value; text a column cannot read is kept as it is, and checkTable names it. */
function readCell(c, v) {
  if (c.kind === 'in') { if (typeof v === 'boolean') return v; const b = readIn(v); return b === null ? clean(v) : b; }
  if (c.kind === 'joint') {
    if (typeof v === 'number') return v;
    const s = clean(v).replace(',', '.');
    return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s) ? Number(s) : clean(v);
  }
  return clean(v);
}

// ---------------------------------------------------------------- checks

const allNames = (asm, i) => (baseOf(asm.parts[i.part])?.configs?.rows || []).map((r) => r.name);

function checkCell(asm, c, v) {
  if (c.kind === 'joint') {
    const j = joint(asm, c.joint);
    if (!j) return t('mw493.err_joint_gone');
    if (!isNum(v)) return t('mw493.err_not_number', { text: String(v) });
    const L = A.limitOf(j, c.key);
    if (L && (v < L.min || v > L.max)) return t('mw493.err_limits', { name: j.name, min: L.min, max: L.max });
    return '';
  }
  const i = inst(asm, c.inst);
  if (!i) return t('mw493.err_part_gone');
  if (c.kind === 'in') return typeof v === 'boolean' ? '' : t('mw493.err_not_yesno', { text: String(v) });
  if (typeof v !== 'string') return t('mw493.err_cfg_unknown', { name: String(v), part: i.name });
  if (v === '') return '';
  if (!allNames(asm, i).includes(v)) return t('mw493.err_cfg_unknown', { name: v, part: i.name });
  if (CF.choices(baseOf(asm.parts[i.part])).find((x) => x.name === v)?.refused.length) return t('mw493.err_cfg_refused', { name: v, part: i.name });
  return '';
}

export function checkTable(asm, rowId = null) {
  const tb = asm.table;
  if (!tb) return [];
  const out = [];
  for (const r of tb.rows) {
    if (rowId && r.id !== rowId) continue;
    for (const c of tb.cols) {
      if (!(c.id in r.cells)) continue;
      const reason = checkCell(asm, c, r.cells[c.id]);
      if (reason) out.push({ row: r.id, col: c.id, cell: `${r.name} / ${colHeader(asm, c)}`, reason });
    }
  }
  return out;
}

// ---------------------------------------------------------------- who is out, which joints are held off

/** Instances that are out: the flag, and the copies of a source that is out (patterns, mirrors, hole sets name their source). */
export function outSet(asm) {
  const out = new Set(asm.instances.filter((i) => i.out).map((i) => i.id));
  const patterns = new Map((asm.patterns || []).map((p) => [p.id, p]));
  for (const p of patterns.values()) if (p.source && out.has(p.source)) for (const c of p.copies || []) out.add(c);
  for (const m of asm.mirrors || []) if (out.has(m.source)) for (const c of [m.copy, ...(m.copies || [])]) if (c) out.add(c);
  for (const h of asm.holeSets || []) if (out.has(h.source)) for (const c of h.copies || []) out.add(c);
  return out;
}

/** Joints with an end that is out: held off (kept, not deleted) with the reason in words. */
export function heldOffJoints(asm) {
  const out = outSet(asm), held = new Map();
  for (const j of asm.joints) {
    const gone = [j.a.inst, j.b.inst].filter((id) => out.has(id)).map((id) => inst(asm, id)?.name).filter(Boolean);
    if (gone.length) held.set(j.id, t('mw493.held_off', { names: gone.join(', ') }));
  }
  return held;
}

/** Is the grounded part (the first instance) out? The assembly then needs another fixed part (the window says so). */
export const groundOut = (asm) => !!asm.instances[0]?.out;

// ---------------------------------------------------------------- using a row

/** What using the row would change (nothing is written). */
export function plan(asm, rowId) {
  const tb = asm.table, r = tb?.rows.find((x) => x.id === rowId);
  if (!r) throw new Error(t('mw493.err_row_gone'));
  const bad = checkTable(asm, rowId);
  if (bad.length) throw new Error(t('mw493.err_cell', { cell: bad[0].cell, reason: bad[0].reason }));
  const changes = [];
  for (const c of tb.cols) {
    if (!(c.id in r.cells)) continue;
    const v = r.cells[c.id];
    if (c.kind === 'in') { const i = inst(asm, c.inst); if (!!i.out === !v) continue; changes.push({ kind: 'in', inst: i.id, to: v }); }
    else if (c.kind === 'cfg') { const i = inst(asm, c.inst); if (cfgNow(asm, i) === v) continue; changes.push({ kind: 'cfg', inst: i.id, to: v }); }
    else { const j = joint(asm, c.joint); if (j[c.key] === v) continue; changes.push({ kind: 'joint', joint: j.id, key: c.key, to: v }); }
  }
  return changes;
}

/** Use the row: write the changes to the assembly and mark it as the row in use. Refuses (throws, naming the cell) a row that fails its checks. */
export function applyRow(asm, rowId) {
  const changes = plan(asm, rowId);
  for (const ch of changes) {
    if (ch.kind === 'in') { const i = inst(asm, ch.inst); if (ch.to) delete i.out; else i.out = true; }
    else if (ch.kind === 'cfg') CF.setConfig(asm, ch.inst, ch.to);
    else joint(asm, ch.joint)[ch.key] = ch.to;
  }
  asm.table.use = rowId;
  return changes;
}

/** The row the assembly shows now: the one in use while it still matches, else the first row that matches, else null. */
export function rowInUse(asm) {
  const tb = asm.table;
  if (!tb) return null;
  const shows = (r) => { try { return plan(asm, r.id).length === 0; } catch { return false; } };
  const used = tb.rows.find((r) => r.id === tb.use);
  if (used && shows(used)) return used.id;
  return tb.rows.find(shows)?.id || null;
}

/** Take away what names a part or joint that is not in the assembly any more (the columns go, with their cells). */
export function dropGone(asm) {
  const tb = asm.table;
  if (!tb) return 0;
  const gone = tb.cols.filter((c) => (c.kind === 'joint' ? !joint(asm, c.joint) : !inst(asm, c.inst)));
  for (const c of gone) removeColumn(asm, c.id);
  return gone.length;
}

// ---------------------------------------------------------------- CSV (a spreadsheet's pasted text is tab separated)

const cellText = (c, v) => (c.kind === 'in' ? inWord(v) : String(v));

function quote(s, sep) { return /["\r\n]/.test(s) || s.includes(sep) ? '"' + s.replace(/"/g, '""') + '"' : s; }

export function toCSV(asm, sep = ',') {
  const tb = tab(asm);
  const lines = [[t('mw493.col_name'), ...tb.cols.map((c) => colHeader(asm, c))]];
  for (const r of tb.rows) lines.push([r.name, ...tb.cols.map((c) => (c.id in r.cells ? cellText(c, r.cells[c.id]) : ''))]);
  return lines.map((l) => l.map((s) => quote(s, sep)).join(sep)).join('\r\n') + '\r\n';
}

/** Text → rows of cells; the separator is tab, semicolon or comma, whichever the first line uses most. Quotes and doubled quotes as usual. */
export function splitCSV(text) {
  const src = String(text).replace(/^﻿/, '');
  const first = src.split(/\r\n|\n|\r/)[0] || '';
  const sep = [['\t', 0], [';', 0], [',', 0]].map(([s]) => [s, first.split(s).length])
    .sort((a, b) => b[1] - a[1] || '\t;,'.indexOf(a[0]) - '\t;,'.indexOf(b[0]))[0][0];
  const rows = [];
  let row = [], cur = '', q = false;
  for (let k = 0; k < src.length; k++) {
    const ch = src[k];
    if (q) {
      if (ch === '"') { if (src[k + 1] === '"') { cur += '"'; k++; } else q = false; } else cur += ch;
    } else if (ch === '"' && cur === '') q = true;
    else if (ch === sep) { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && src[k + 1] === '\n') k++; row.push(cur); cur = ''; rows.push(row); row = []; }
    else cur += ch;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim() !== ''));
}

/** Pasted or opened text read against the assembly: the first line names the columns (as toCSV writes them). A column that names no part or
 *  joint here is a problem and is left out; a cell that cannot be read stays as typed and checkTable names it. */
export function fromCSV(asm, text) {
  const lines = splitCSV(text), problems = [];
  if (!lines.length) throw new Error(t('mw493.err_csv_empty'));
  if (lines.length - 1 > MAX_ROWS || lines[0].length - 1 > MAX_COLS) throw new Error(t('mw493.err_csv_big'));
  const tb = tab(asm), inWords = [lower(t('mw493.col_in')), 'in'], cfgWords = [lower(t('mw493.col_cfg')), 'configuration'];
  const cols = lines[0].slice(1).map((h, k) => {
    const [left, ...rest] = h.split(' | '), right = rest.join(' | ').trim();
    const i = asm.instances.find((x) => x.name === left.trim()), j = asm.joints.find((x) => x.name === left.trim());
    const found = tb.cols.find((c) => colHeader(asm, c) === h.trim());
    if (found) return found;
    const kind = inWords.includes(lower(right)) ? 'in' : cfgWords.includes(lower(right)) ? 'cfg' : null;
    try {
      if (kind && i) return addColumn(asm, { kind, inst: i.id });
      if (j && A.JOINT_DOF[j.type]?.includes(right)) return addColumn(asm, { kind: 'joint', joint: j.id, key: right });
      problems.push({ col: k + 1, reason: t('mw493.err_part_gone'), cell: h });
    } catch (e) { problems.push({ col: k + 1, reason: e.message, cell: h }); }
    return null;
  });
  const rows = [];
  for (const line of lines.slice(1)) {
    const cells = {};
    cols.forEach((c, k) => { if (c && (line[k + 1] ?? '').trim() !== '') cells[c.id] = readCell(c, line[k + 1]); });
    rows.push({ name: clean(line[0]), cells });
  }
  return { cols: cols.filter(Boolean), rows, problems };
}

/** Paste: the rows in the text replace the table's rows (names kept where a row has one); the columns it names are added. */
export function installCSV(asm, text) {
  const got = fromCSV(asm, text), tb = tab(asm), seen = new Set();
  const rows = got.rows.map((r) => {
    let name = r.name || t('mw493.default_name', { n: seen.size + 1 });
    for (let k = 2; seen.has(lower(name)); k++) name = clean(r.name || name) + ' (' + k + ')';
    seen.add(lower(name));
    return { id: 'r' + asm.seq++, name, cells: r.cells };
  });
  tb.rows = rows;
  if (!rows.some((r) => r.id === tb.use)) tb.use = null;
  return { rows, problems: got.problems };
}

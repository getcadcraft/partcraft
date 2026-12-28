/* SPDX-License-Identifier: Apache-2.0 */
/**
 * supplier-numbers.js (0.16 MW.1774): a person's supplier order numbers (DOM-free): read from a CSV file, matched to the
 * rows of a bill of materials, kept in this browser (localStorage "partcraft.supplierNumbers"), and the order list for one
 * supplier. An order number is text: leading zeros stay.
 *
 *   readTable(text) → { header, rows }           guessColumns(header) → { orderNo, supplier, number, name, description, std } (index or -1)
 *   readEntries(table, cols, supplierName) → { entries: [{ orderNo, supplier, number?, name?, description?, std? }], skipped }
 *   matchRows(entries, rows, asm) → [{ row, state: 'fill' | 'same' | 'differs' | 'multi' | 'none', entry?, candidates }]
 *   applyMatches(asm, results, { replace }) → rows changed      (one call inside one undo step)
 *   supplierNames(rows) · orderList(rows, supplier, count) → { lines, missing, units } · orderCsv(list)
 */
import { splitCSV } from './asm-table.js';
import { csvCell, readPartProps, setExtra } from './bom.js';
import { PART_FAMILIES, makePart } from './shapes/parts.js';
import { t } from './i18n.js';

export const STORE_KEY = 'partcraft.supplierNumbers', FORMAT = 'partcraft-supplier-numbers', VERSION = 1;
export const MAX_LINES = 20000, MAX_SUPPLIERS = 100, MAX_STORE = 2000000, MAX_COUNT = 1000000;
export const COLUMNS = ['orderNo', 'supplier', 'number', 'name', 'description', 'std'];
export const MATCH_COLUMNS = ['number', 'name', 'description', 'std'];
const MAX = { orderNo: 60, supplier: 60, number: 40, name: 120, description: 200, std: 120 };

const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max).trim();
/** Trimmed, case and inner spaces folded. */
export const fold = (s) => String(s ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
/** A standard size as typed: × or x, with or without spaces and brackets. */
const stdFold = (s) => fold(fold(s).replace(/[()]/g, ' ').replace(/×/g, 'x').replace(/ ?x ?/g, 'x'));

export function readTable(text) {
  const all = splitCSV(String(text ?? ''));
  if (all.length < 2) throw new Error(t('mw1774.err.empty'));
  if (all.length - 1 > MAX_LINES) throw new Error(t('mw1774.err.lines', { max: MAX_LINES }));
  return { header: all[0].map((h) => clean(h, 80)), rows: all.slice(1) };
}

// header words in English, German, French and Spanish supplier files
const GUESS = {   // i18n-ignore: words looked for in a file's first line
  orderNo: [/order|sku|article|artikel|bestell|référence|reference|pedido/],
  supplier: [/supplier|vendor|lieferant|fournisseur|proveedor/],
  number: [/part.?(number|no\b|nr|#)|^p\/?n$|teilenummer/],
  std: [/standard|size|norm/],
  name: [/name|bezeichnung|nom\b|nombre/],
  description: [/desc|beschreibung/],
};
export function guessColumns(header) {
  const out = Object.fromEntries(COLUMNS.map((c) => [c, -1])), taken = new Set();
  for (const key of Object.keys(GUESS)) {
    const at = header.findIndex((h, i) => !taken.has(i) && GUESS[key].some((re) => re.test(fold(h))));
    if (at >= 0) { out[key] = at; taken.add(at); }
  }
  return out;
}

export function readEntries(table, cols, supplierName = '') {
  if (!(cols.orderNo >= 0)) throw new Error(t('mw1774.err.no_order_col'));
  const match = MATCH_COLUMNS.filter((c) => cols[c] >= 0);
  if (!match.length) throw new Error(t('mw1774.err.no_match_col'));
  const entries = [];
  let skipped = 0;
  for (const line of table.rows) {
    const e = { orderNo: clean(line[cols.orderNo], MAX.orderNo), supplier: clean(cols.supplier >= 0 ? line[cols.supplier] : '', MAX.supplier) || clean(supplierName, MAX.supplier) };
    for (const c of match) { const v = clean(line[cols[c]], MAX[c]); if (v) e[c] = v; }
    if (e.orderNo && match.some((c) => e[c])) entries.push(e); else skipped++;
  }
  return { entries, skipped };
}

/** The ways a standard part's family and size may be written, folded ([] for a part that is not a standard part). */
export function stdKeys(part) {
  const p = part?.part;
  if (!p) return [];
  const std = p.stdPart, names = [p.name, part.name].filter(Boolean);
  const fam = PART_FAMILIES.find((f) => (std ? f.id === std.family : names.some((n) => fold(n).startsWith(fold(f.name + ' ' + f.standard)))));
  const sizes = [];
  if (std) {
    let size = std.length ? `${std.size} × ${std.length}` : String(std.size);
    if (fam && std.length) { const made = makePart(fam.id, std.size, { length: fam.units === 'mm' ? std.length : std.length / 25.4 }); if (made.ok) size = made.part.sizeText; }
    sizes.push(size);
  } else if (fam && part.cfg?.name) sizes.push(part.cfg.name);
  const heads = fam ? [fam.standard, fam.name, `${fam.name} ${fam.standard}`, ...names] : names;
  return [...new Set(sizes.flatMap((s) => heads.map((h) => stdFold(`${h} ${s}`))))];
}

const hit = (e, row, keys) => (e.number && row.number && fold(e.number) === fold(row.number))
  || (e.name && fold(e.name) === fold(row.name))
  || (e.description && row.description && fold(e.description) === fold(row.description))
  || (e.std && keys.includes(stdFold(e.std)));

/** Every listed row against the entries. A line of another supplier than the row's own is not a candidate. Sub-assembly lines are left out. */
export function matchRows(entries, rows, asm) {
  const out = [];
  for (const row of rows) {
    if (row.sub || row.harness) continue;
    const keys = row.own ? [] : stdKeys(asm.parts[row.pid]), seen = new Map();
    for (const e of entries) {
      if (row.supplier && e.supplier && fold(row.supplier) !== fold(e.supplier)) continue;
      if (hit(e, row, keys)) seen.set(e.orderNo + '\n' + fold(e.supplier), e);
    }
    const candidates = [...seen.values()], have = row.orderNo || '';
    const entry = candidates.length === 1 ? candidates[0] : undefined;
    const state = !candidates.length ? 'none' : !entry ? 'multi' : !have ? 'fill' : have === entry.orderNo ? 'same' : 'differs';
    out.push({ row, state, entry, candidates });
  }
  return out;
}

/** The rows that would change. */
export const changes = (results, replace = false) => results.filter((r) => r.state === 'fill' || (replace && r.state === 'differs'));

export function applyMatches(asm, results, { replace = false } = {}) {
  let n = 0;
  for (const { row, entry } of changes(results, replace)) {
    const orderNo = entry.orderNo, supplier = row.supplier ? '' : entry.supplier;
    if (row.own) {
      setExtra(asm, row.id, 'orderNo', orderNo);
      if (supplier) setExtra(asm, row.id, 'supplier', supplier);
    } else {
      const p = asm.parts[row.pid];
      if (!p) continue;
      Object.assign(p, readPartProps({ orderNo, ...(supplier ? { supplier } : {}) }));
    }
    n++;
  }
  return n;
}

// ------------------------------------------------------------------------------------------------ the tables kept in this browser
const store = () => { try { return globalThis.localStorage || null; } catch { return null; } };

/** Untrusted input (the kept text, an imported file) → [{ supplier, headers, entries }]. */
export function cleanTables(raw) {
  const out = [];
  for (const s of Array.isArray(raw?.suppliers) ? raw.suppliers : []) {
    if (out.length >= MAX_SUPPLIERS || !s || typeof s !== 'object' || !Array.isArray(s.entries)) continue;
    const supplier = clean(s.supplier, MAX.supplier), entries = [];
    for (const e of s.entries.slice(0, MAX_LINES)) {
      if (!e || typeof e !== 'object') continue;
      const x = { orderNo: typeof e.orderNo === 'string' ? clean(e.orderNo, MAX.orderNo) : '', supplier };
      for (const c of MATCH_COLUMNS) { if (typeof e[c] !== 'string') continue; const v = clean(e[c], MAX[c]); if (v) x[c] = v; }
      if (x.orderNo && MATCH_COLUMNS.some((c) => x[c])) entries.push(x);
    }
    const headers = {};
    for (const c of COLUMNS) if (typeof s.headers?.[c] === 'string') headers[c] = clean(s.headers[c], 80);
    if (entries.length && !out.some((o) => fold(o.supplier) === fold(supplier))) out.push({ supplier, headers, entries });
  }
  return out;
}
export function loadTables(storage = store()) {
  try { return cleanTables(JSON.parse(storage.getItem(STORE_KEY) || 'null')); } catch { return []; }
}
export const tablesJson = (tables) => JSON.stringify({ format: FORMAT, version: VERSION, suppliers: tables });
/** → false when the browser refuses (or the tables are over the size limit): nothing is changed. */
export function saveTables(tables, storage = store()) {
  const text = tablesJson(tables);
  if (text.length > MAX_STORE) return false;
  try { storage.setItem(STORE_KEY, text); return true; } catch { return false; }
}
export function readTablesFile(text) {
  let j;
  try { j = JSON.parse(String(text).replace(/^﻿/, '')); } catch { throw new Error(t('mw1774.err.file')); }
  if (j?.format !== FORMAT || !(j.version <= VERSION)) throw new Error(t('mw1774.err.file'));
  const tables = cleanTables(j);
  if (!tables.length) throw new Error(t('mw1774.err.file'));
  return tables;
}
/** `more` over `tables`: a supplier in both is replaced by the newer rows. */
export function mergeTables(tables, more) {
  const names = new Set(more.map((s) => fold(s.supplier)));
  return [...tables.filter((s) => !names.has(fold(s.supplier))), ...more].slice(-MAX_SUPPLIERS);
}
/** The entries read from a file, as one table for each supplier named in them, with the column choice by header name. */
export function tablesOf(entries, table, cols) {
  const headers = Object.fromEntries(COLUMNS.filter((c) => cols[c] >= 0).map((c) => [c, table.header[cols[c]]]));
  const by = new Map();
  for (const e of entries) {
    const k = fold(e.supplier);
    if (!by.has(k)) by.set(k, { supplier: e.supplier, headers, entries: [] });
    by.get(k).entries.push(e);
  }
  return [...by.values()];
}
export const allEntries = (tables) => tables.flatMap((s) => s.entries);
/** The column choice for a file: what was chosen last for a file with these headers, else the guess. */
export function columnsFor(header, tables) {
  for (const s of [...tables].reverse()) {
    const h = s.headers || {}, at = Object.fromEntries(COLUMNS.map((c) => [c, h[c] === undefined ? -1 : header.indexOf(h[c])]));
    if (at.orderNo >= 0 && COLUMNS.every((c) => h[c] === undefined || at[c] >= 0)) return at;
  }
  return guessColumns(header);
}

// ------------------------------------------------------------------------------------------------ the order list
export function supplierNames(rows) {
  const by = new Map();
  for (const r of rows) if (r.supplier && !by.has(fold(r.supplier))) by.set(fold(r.supplier), r.supplier);
  return [...by.values()].sort((a, b) => a.localeCompare(b));
}
/** A whole number of assemblies, 1 to 1,000,000, or null. */
export function readCount(v) {
  const s = String(v ?? '').trim();
  if (!/^\d{1,7}$/.test(s)) return null;
  const n = Number(s);
  return n >= 1 && n <= MAX_COUNT ? n : null;
}
const q3 = (v) => Math.round(v * 1000) / 1000;
/** Rows of one supplier, quantity × count, the same order number (and unit) added up; rows without one listed apart. */
export function orderList(rows, supplier, count = 1) {
  const lines = new Map(), missing = [];
  for (const r of rows) {
    if (r.harness || r.sub || fold(r.supplier) !== fold(supplier)) continue;
    const line = { orderNo: r.orderNo || '', qty: q3(r.qty * count), unit: r.unit || '', name: r.name || '', description: r.description || '', number: r.number || '' };
    if (!line.orderNo) { missing.push(line); continue; }
    const key = line.orderNo + '\n' + line.unit, was = lines.get(key);
    if (!was) { lines.set(key, line); continue; }
    was.qty = q3(was.qty + line.qty);
    for (const f of ['name', 'description', 'number']) if (line[f] && !was[f].split(' / ').includes(line[f])) was[f] = was[f] ? was[f] + ' / ' + line[f] : line[f];
  }
  const all = [...lines.values(), ...missing];
  return { lines: [...lines.values()], missing, units: all.some((l) => l.unit) };
}
/** CSV text of the order list. `heading` is the line over the rows with no order number. */
export function orderCsv(list, heading) {
  const head = ['Order number', 'Quantity', 'Name', 'Description', 'Part number', ...(list.units ? ['Unit'] : [])];   // i18n-ignore: CSV column headers (file content, like bom.js BOM_HEADER)
  const line = (l) => [csvCell(l.orderNo), csvCell(l.qty, { text: false }), csvCell(l.name), csvCell(l.description), csvCell(l.number), ...(list.units ? [csvCell(l.unit)] : [])].join(',');
  const out = [head.map((h) => csvCell(h)).join(','), ...list.lines.map(line)];
  if (list.missing.length) out.push('', csvCell(heading), ...list.missing.map(line));
  return '﻿' + out.join('\r\n') + '\r\n';
}

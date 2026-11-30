/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-parts-list.js (0.12 ORS4.14): the parts list on an assembly drawing, with an order, item numbers and wording that are
 * the drawing's own. DOM-free; it imports no heavy module (part files and assembly files are read through it).
 *
 *   drawing.partsList = { sheet?, at?: [x, y] (lower right corner, sheet mm), cols: [column…], order: [key…],
 *                         numbers: { key: item number }, edits: { key: { number?, name?, description?, material?, qty?, mass? } },
 *                         extra: [{ key: 'x<n>' }]  (rows typed by hand; their words are in edits) }
 * A key is a part's id in the assembly (one row for each part, as bom.js bomRows), or 'x<n>'. A number, once given, stays
 * with its part: parts added later take the next free number, and a removed part's number is not given away until the person
 * renumbers. The order of the rows and the numbers are separate: move rows, then Renumber to number them from the top.
 */
import { t } from './i18n.js';

export const PL_COLUMNS = ['item', 'qty', 'number', 'name', 'description', 'material', 'mass'];
export const PL_DEFAULT_COLUMNS = ['item', 'qty', 'number', 'name', 'material', 'mass'];
export const PL_FIELDS = ['number', 'name', 'description', 'material', 'qty', 'mass'];
export const MAX_ROWS = 2000, MAX_EXTRA = 100;
const KEY = /^[A-Za-z0-9_-]{1,40}$/;
const copy = (x) => JSON.parse(JSON.stringify(x));

export const newPartsList = () => ({ cols: [...PL_DEFAULT_COLUMNS], order: [], numbers: {}, edits: {}, extra: [] });
const massText = (g) => (g === null || g === undefined ? '' : g >= 1000 ? String(Number((g / 1000).toFixed(3))) + ' kg' : String(Number(g.toFixed(2))) + ' g');

const keysNow = (pl, bom) => { const live = new Set([...bom.map((r) => r.pid), ...pl.extra.map((x) => x.key)]); return pl.order.filter((k) => live.has(k)); };
const maxNumber = (pl) => Math.max(0, ...Object.values(pl.numbers));

/** Give every part of the assembly a place and a number. → true when something was added. */
export function syncPartsList(pl, bom) {
  let changed = false;
  for (const key of [...bom.map((r) => r.pid), ...pl.extra.map((x) => x.key)]) {
    if (!pl.order.includes(key)) { pl.order.push(key); changed = true; }
    if (pl.numbers[key] === undefined) { pl.numbers[key] = maxNumber(pl) + 1; changed = true; }
  }
  return changed;
}

/** The rows as listed: [{ key, item, qty, number, name, description, material, mass, hand, edited: [field…], modelQty }]. */
export function partsRows(pl, bom) {
  const by = new Map(bom.map((r) => [r.pid, r]));
  const list = copy(pl);
  syncPartsList(list, bom);   // a part added since the last edit is listed at once, with the number it will keep
  return keysNow(list, bom).map((key) => {
    const r = by.get(key), own = list.edits[key] || {};
    const base = r ? { qty: String(r.qty), number: r.number || '', name: r.name, description: r.description || '', material: r.material || '', mass: massText(r.massEach) }
      : { qty: '', number: '', name: '', description: '', material: '', mass: '' };
    return { key, item: list.numbers[key], ...base, ...own, hand: !r, edited: Object.keys(own), modelQty: r ? r.qty : null };
  });
}

export function movePart(pl, key, delta, bom) {
  syncPartsList(pl, bom);
  const shown = keysNow(pl, bom), i = shown.indexOf(key), j = i + delta;
  if (i < 0 || j < 0 || j >= shown.length) return false;
  const a = pl.order.indexOf(key), b = pl.order.indexOf(shown[j]);
  [pl.order[a], pl.order[b]] = [pl.order[b], pl.order[a]];
  return true;
}

/** Number the rows 1, 2, 3 … as they stand. The numbers of parts no longer in the assembly are forgotten. */
export function renumberParts(pl, bom) {
  syncPartsList(pl, bom);
  const shown = keysNow(pl, bom);
  pl.order = shown;
  pl.numbers = Object.fromEntries(shown.map((k, i) => [k, i + 1]));
}

/** Sort the rows by their item numbers. */
export function sortByNumber(pl, bom) {
  syncPartsList(pl, bom);
  pl.order.sort((a, b) => pl.numbers[a] - pl.numbers[b]);
}

/** Give a row a number; the row that had it takes the old one (two rows never share a number). */
export function setItemNumber(pl, key, n, bom) {
  syncPartsList(pl, bom);
  if (!Number.isInteger(n) || n < 1 || n > 9999 || pl.numbers[key] === undefined) throw new Error(t('draw.pl.err.number'));
  const other = Object.keys(pl.numbers).find((k) => k !== key && pl.numbers[k] === n);
  if (other) pl.numbers[other] = pl.numbers[key];
  pl.numbers[key] = n;
}

const words = (v, n = 120) => String(v ?? '').replace(/[\u0000-\u001f\u007f-\u009f]/g, '').slice(0, n);

/** Type over a cell of a row; null (or, for a part, the part's own value) goes back to what the model says. */
export function setPartText(pl, key, field, value, bom) {
  if (!PL_FIELDS.includes(field)) return;
  const own = { ...(pl.edits[key] || {}) };
  const r = bom.find((x) => x.pid === key);
  const model = r ? partsRows({ ...newPartsList() }, [r])[0][field] : '';
  if (value === null || words(value) === model) delete own[field]; else own[field] = words(value);
  if (Object.keys(own).length) pl.edits[key] = own; else delete pl.edits[key];
}

export function addHandRow(pl, bom) {
  if (pl.extra.length >= MAX_EXTRA) throw new Error(t('draw.pl.err.rows', { n: MAX_EXTRA }));
  let k = 1; while (pl.numbers['x' + k] !== undefined || pl.extra.some((x) => x.key === 'x' + k)) k++;
  pl.extra.push({ key: 'x' + k });
  syncPartsList(pl, bom);
  return 'x' + k;
}
export function removeHandRow(pl, key) {
  pl.extra = pl.extra.filter((x) => x.key !== key);
  pl.order = pl.order.filter((k) => k !== key);
  delete pl.numbers[key]; delete pl.edits[key];
}

export function setColumn(pl, col, on) {
  const want = new Set(pl.cols);
  if (on) want.add(col); else if (col !== 'item') want.delete(col);
  pl.cols = PL_COLUMNS.filter((c) => want.has(c));
}

/** drawing.partsList of an untrusted file → a clean copy, or null when it is not one. */
export function readPartsList(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.order) || raw.order.length > MAX_ROWS) return null;
  const out = newPartsList();
  if (Array.isArray(raw.cols)) { const c = PL_COLUMNS.filter((x) => x === 'item' || raw.cols.includes(x)); if (c.length > 1) out.cols = c; }
  out.order = [...new Set(raw.order.filter((k) => typeof k === 'string' && KEY.test(k)))];
  const used = new Set();
  for (const [k, v] of Object.entries(raw.numbers && typeof raw.numbers === 'object' ? raw.numbers : {}).slice(0, MAX_ROWS)) if (KEY.test(k) && k !== '__proto__' && Number.isInteger(v) && v >= 1 && v <= 9999 && !used.has(v)) { out.numbers[k] = v; used.add(v); }
  for (const [k, e] of Object.entries(raw.edits && typeof raw.edits === 'object' ? raw.edits : {}).slice(0, MAX_ROWS)) {
    if (!KEY.test(k) || k === '__proto__' || !e || typeof e !== 'object') continue;
    const own = {};
    for (const f of PL_FIELDS) if (typeof e[f] === 'string') own[f] = words(e[f]);
    if (Object.keys(own).length) out.edits[k] = own;
  }
  for (const x of (Array.isArray(raw.extra) ? raw.extra : []).slice(0, MAX_EXTRA)) if (x && typeof x.key === 'string' && /^x[1-9]\d{0,3}$/.test(x.key) && !out.extra.some((y) => y.key === x.key)) out.extra.push({ key: x.key });
  if (typeof raw.sheet === 'string' && /^s[1-9]\d{0,4}$/.test(raw.sheet)) out.sheet = raw.sheet;
  if (Array.isArray(raw.at) && raw.at.length === 2 && raw.at.every((v) => Number.isFinite(v) && Math.abs(v) <= 5000)) out.at = [...raw.at];
  if (raw.hidden) out.hidden = true;
  return out;
}

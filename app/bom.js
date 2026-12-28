/* SPDX-License-Identifier: Apache-2.0 */
/**
 * bom.js — part properties, materials and the bill of materials of an assembly (DOM-free).
 *
 *   asm.parts[pid] = { name, part, number?, description?, material?: { name, density } }   (assembly v2)
 *     number ≤ 40 characters, description ≤ 200, supplier ≤ 60 (0.14 MW.170), orderNo (the supplier's order number) ≤ 60 (0.16 MW.1774), material name ≤ 60, density in g/cm³, 0 < ρ ≤ 25.
 *   MATERIALS  materials with nominal densities in g/cm³: materials.js's list (Simulation, sourced there) plus cast
 *              iron, brass, copper, acetal, polycarbonate and dry oak (typical handbook values; a real grade varies
 *              by a few per cent; a custom density can be typed instead).
 *   readPartProps(raw) → { number?, description?, supplier?, material? }   (untrusted: files, clipboard)
 *   bomRows(asm, builds) → [{ item, pid, qty, number, name, description, supplier, material, density, volume, massEach,
 *       massTotal, exact, fastener ('' or 'screw' | 'nut' | 'washer'), inPatterns }]   one row per part in the order it first appears; volume is the part's built volume
 *       (exact with the exact kernel, of the tessellation with the mesh kernel); masses in grams, null without a material.
 *   0.14 MW.146: a row's number and description fall back to the part's own Part number / Description fields when the assembly has
 *       none typed; row.props = { field name in lower case: words }, row.fields = [field name] (part-props.js).
 *   0.16: a part with Pipe features that add material also has kind 'pipe', size, length (mm, one copy), bends, pipes (asm-pipe-rows.js).
 *   propColumns(rows) → the field names found on the placed parts, once each. bomCsv(rows, { columns: [name] }) adds them.
 *   MW.1012: asm.bomExtra = [{ id: 'x1', qty, unit, number, name, description, supplier }] rows of your own for things that are not
 *       modeled (at most 200; written only when there is one). bomRows(asm, builds, { extra: true }) appends them as { own: true, pid: 'x:x1' }.
 *   sortRows(rows, { col, dir }) · filterRows(rows, words, columns) · viewRows(fastenerView(…), { text, columns, sort }) change only the
 *       order and what is shown; item numbers are never changed.
 *   bomCsv(rows) → CSV text (RFC 4180: CRLF, fields with , " CR LF or edge spaces quoted, quotes doubled; text cells
 *       starting with = + - @ tab or CR get a leading ' so a spreadsheet does not run them as formulas; UTF-8 BOM).
 */
import { MATERIALS as SIM } from './materials.js';
import { fieldsOf, standardText, valueTextOf, setValue } from './part-props.js';   // 0.14 MW.146
import { labelOf, formWords } from './asm-config-read.js';   // 0.14 MW.245
import { outSet } from './asm-out.js';
import { subPath, subById } from './asm-sub-read.js';   // 0.14 MW.373
import { t } from './i18n.js';
import { exportBodies } from './bodies.js';
import { weighPart, hasBodyMaterials } from './body-material.js';   // 0.15 MW.798: a body's own material
import { readCard } from './own-materials.js';   // 0.14: a card a part carries
import { pipeFields, pipeLength, pipeTotals } from './asm-pipe-rows.js';   // 0.16: a part with pipes is listed as a pipe

// Simulation's materials (materials.js: kg/m³, with their sources) first, then a few more that only need a density.
// Names are getters (materials.js's too): read from the language file where they are shown, never frozen at import.
const named = (key, density) => ({ get name() { return t(key); }, density });
export const MATERIALS = [
  ...SIM.map((m) => ({ get name() { return m.name; }, density: m.density / 1000 })),
  named('xch.bom.mat.cast_iron', 7.2),
  named('xch.bom.mat.brass', 8.5),
  named('xch.bom.mat.copper', 8.96),
  named('xch.bom.mat.acetal', 1.41),
  named('xch.bom.mat.polycarbonate', 1.2),
  named('xch.bom.mat.oak', 0.75),
];
export const MAX_DENSITY = 25;
/** 0.14 MW.142: what a part can be marked as (asm-fasteners.js; asm.parts[pid].fastener = { kind, by }). */
export const FASTENER_KINDS = ['screw', 'nut', 'washer'];

/** The preset a part's stored material is (its index in MATERIALS), or −1. Parts store the name in the language they were
 *  saved in, so a name in another language falls back to the preset of exactly that density (no two presets share one). */
export function presetOf(material) {
  if (!material || material.card) return -1;   // a card of the person's is not a preset (even at a preset's density)
  const byName = MATERIALS.findIndex((m) => m.name === material.name && m.density === material.density);
  return byName >= 0 ? byName : MATERIALS.findIndex((m) => m.density === material.density && material.name !== 'Custom');   // i18n-ignore: the stored custom name
}

const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);

/** A material from untrusted input, or null. Throws on a bad density. */
export function readMaterial(m) {
  if (m === null || m === undefined) return null;
  if (typeof m !== 'object') throw new Error(t('xch.bom.bad_material'));
  const d = m.density;
  if (typeof d !== 'number' || !Number.isFinite(d) || d <= 0 || d > MAX_DENSITY) throw new Error(t('xch.bom.bad_density', { max: MAX_DENSITY }));
  const out = { name: clean(m.name, 60) || 'Custom', density: d };
  // 0.14 (own materials): the part keeps a copy of the card it uses, so the file opens anywhere. A bad card is dropped; name and density stay.
  if (m.card && typeof m.card === 'object') { try { const c = readCard(m.card); out.card = c; out.name = c.name; out.density = c.density / 1000;
    if (typeof m.lib === 'string' && m.lib) out.lib = clean(m.lib, 80);   // 0.16 MW.1273: the library the card came from
    if (typeof m.kept === 'string' && /^[0-9a-f]{1,16}$/.test(m.kept)) out.kept = m.kept; } catch { /* the plain material stays */ } }
  return out;
}

export function readPartProps(p) {
  const out = {};
  if (!p || typeof p !== 'object') return out;
  if (p.number !== undefined) { const v = clean(p.number, 40); if (v) out.number = v; }
  if (p.description !== undefined) { const v = clean(p.description, 200); if (v) out.description = v; }
  if (p.supplier !== undefined) { const v = clean(p.supplier, 60); if (v) out.supplier = v; }   // 0.14 MW.170
  if (p.orderNo !== undefined) { const v = clean(p.orderNo, 60); if (v) out.orderNo = v; }   // 0.16 MW.1774: text, leading zeros stay (no version change: an older PartCraft drops it)
  if (p.bought === true) out.bought = true;   // 0.17 ORS4.31: bought rather than made (no version change)
  const m = readMaterial(p.material);
  if (m) out.material = m;
  if (p.bomOut === true) out.bomOut = true;   // 0.14 MW.373: left out of the parts list (no version change)
  if (p.fastener && typeof p.fastener === 'object' && FASTENER_KINDS.includes(p.fastener.kind)) out.fastener = { kind: p.fastener.kind, by: p.fastener.by === 'found' ? 'found' : 'hand' };   // 0.14 MW.142: no version change (an older PartCraft drops it)
  return out;
}

/** Grams from mm³ and g/cm³. */
export const massOf = (volume, density) => volume * density / 1000;

/** 0.15 MW.798: a placed part whose bodies have materials of their own is weighed body by body (body-material.js); else null. */
function ownBodies(p, build) {
  if (!build?.stats || !p.part || !hasBodyMaterials(p.part)) return null;
  const w = weighPart(p.part, build, p.material || p.part.material || null);
  return w.own ? { ...w, names: [...new Set(w.bodies.map((b) => b.material?.name).filter(Boolean))] } : null;
}

/**
 * 0.14 MW.373: what the parts list does with each placed copy. Two marks, kept in the assembly file: a part's `bomOut` (asm.parts[pid]) and
 * a sub-assembly's `bomOne` (list it as one item) and `bomOut` (asm.subs[i]). → { gone: Set of instance ids not listed (left out by a mark
 * on the part or on any sub-assembly it sits in), one: Map instance id → the outermost "list as one item" group, lines: [{ key, gids, sig }] }
 * A one-item sub-assembly's copies that hold the same parts share a line (key 's_<first group id>', quantity = their number).
 */
export function listing(asm) {
  const gone = new Set(), one = new Map(), lines = new Map(), counted = new Set();
  const membersOf = new Map();
  for (const i of asm.instances) {
    if (asm.parts[i.part]?.bomOut) { gone.add(i.id); continue; }
    if (!i.sub) continue;
    const path = subPath(asm, i.sub);
    if (path.some((g) => g.bomOut)) { gone.add(i.id); continue; }
    const g = path.find((x) => x.bomOne);
    if (g) { one.set(i.id, g); (membersOf.get(g.id) || membersOf.set(g.id, []).get(g.id)).push(i); }
  }
  for (const [gid, mem] of membersOf) {
    const g = subById(asm, gid), sig = (g.source?.name || g.name) + '|' + mem.map((i) => i.part).sort().join(',');
    if (!lines.has(sig)) lines.set(sig, { key: 's_' + gid, sig, gids: [] });
    lines.get(sig).gids.push(gid); counted.add(gid);
  }
  const keyOf = new Map();
  for (const l of lines.values()) for (const gid of l.gids) keyOf.set(gid, l.key);
  return { gone, one, lines: [...lines.values()], keyOf };
}
/** The parts-list key of a placed copy: its part id, or the line of the one-item sub-assembly it sits in; null when left out. */
export function rowKeyOf(asm, inst, L = listing(asm)) {
  if (L.gone.has(inst.id)) return null;
  const g = L.one.get(inst.id);
  return g ? L.keyOf.get(g.id) : inst.part;
}
/** What is marked left out, as the list tells it: [{ kind: 'part' | 'sub', id, name, qty }] (a part once, a sub-assembly each copy). */
export function leftOutItems(asm) {
  const out = [];
  const subOut = (g) => subPath(asm, g.id).some((x) => x.bomOut) && !(g.parent && subPath(asm, g.parent).some((x) => x.bomOut));
  for (const [pid, p] of Object.entries(asm.parts)) if (p.bomOut && asm.instances.some((i) => i.part === pid)) out.push({ kind: 'part', id: pid, name: labelOf(p), qty: asm.instances.filter((i) => i.part === pid).length });
  for (const g of asm.subs || []) if (g.bomOut && subOut(g)) out.push({ kind: 'sub', id: g.id, name: g.name, qty: 1 });
  return out;
}

// ---------------------------------------------------------------- MW.1012: rows of your own (not modeled: grease, paint, fluids)
export const MAX_EXTRA_ROWS = 200;
export const EXTRA_TEXT = { unit: 12, number: 40, name: 120, description: 200, supplier: 60, orderNo: 60 };
/** A quantity, 0 to 1e6 with up to 3 decimals, or null. Accepts what was typed (a comma as the decimal mark too). */
function extraQty(v) {
  const s = typeof v === 'string' ? v.trim().replace(',', '.') : v;
  const n = typeof s === 'number' ? s : typeof s === 'string' && /^(\d+(\.\d*)?|\.\d+)$/.test(s) ? Number(s) : NaN;
  if (!Number.isFinite(n) || n < 0 || n > 1e6 || Math.abs(n * 1000 - Math.round(n * 1000)) > 1e-6) return null;
  return Math.round(n * 1000) / 1000;
}
/** Untrusted input (a file) → the rows that are well formed. */
export function cleanExtra(raw) {
  const out = [], ids = new Set();
  for (const r of Array.isArray(raw) ? raw : []) {
    if (out.length >= MAX_EXTRA_ROWS) break;
    if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !/^x[1-9]\d{0,8}$/.test(r.id) || ids.has(r.id)) continue;
    const qty = extraQty(r.qty);
    if (qty === null || Object.keys(EXTRA_TEXT).some((k) => r[k] !== undefined && typeof r[k] !== 'string')) continue;
    ids.add(r.id);
    out.push({ id: r.id, qty, ...Object.fromEntries(Object.entries(EXTRA_TEXT).map(([k, max]) => [k, clean(r[k], max)])) });
  }
  return out;
}
/** → the new row. Throws when the list is full. */
export function addExtra(asm) {
  const list = asm.bomExtra || [];
  if (list.length >= MAX_EXTRA_ROWS) throw new Error(t('mw1012.err.max', { max: MAX_EXTRA_ROWS }));
  const row = { id: 'x' + (list.reduce((m, r) => Math.max(m, Number(r.id.slice(1)) || 0), 0) + 1), qty: 1, unit: '', number: '', name: '', description: '', supplier: '', orderNo: '' };
  asm.bomExtra = [...list, row];
  return row;
}
/** → true when the row changed. Throws on a quantity that cannot be one (nothing changes). */
export function setExtra(asm, id, field, value) {
  const row = (asm.bomExtra || []).find((r) => r.id === id);
  if (!row || (field !== 'qty' && !(field in EXTRA_TEXT))) return false;
  const v = field === 'qty' ? extraQty(value) : clean(value, EXTRA_TEXT[field]);
  if (v === null) throw new Error(t('mw1012.err.qty'));
  if (row[field] === v) return false;
  row[field] = v;
  return true;
}
export function removeExtra(asm, id) {
  const list = (asm.bomExtra || []).filter((r) => r.id !== id);
  if (list.length) asm.bomExtra = list; else delete asm.bomExtra;
}
/** The rows of your own as parts-list rows, numbered on from `after`. */
export const extraRows = (asm, after = 0) => (asm.bomExtra || []).map((r, i) => ({ own: true, pid: 'x:' + r.id, id: r.id, item: after + i + 1, qty: r.qty, unit: r.unit, number: r.number, name: r.name, description: r.description, supplier: r.supplier, orderNo: r.orderNo || '',
  material: '', density: null, volume: null, massEach: null, massTotal: null, exact: true, fastener: '', inPatterns: 0 }));

// ---------------------------------------------------------------- MW.1012: the order and the filter of the list shown
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const NUMERIC = new Set(['item', 'qty', 'massEach']);
const cellOf = (r, col) => (col.startsWith('p:') ? propCell(r, col.slice(2)) : r[col]);
/** A new array in the order asked for. Empty cells are last in both directions; equal cells keep the order they had. */
export function sortRows(rows, { col, dir = 1 } = {}) {
  if (!col) return [...rows];
  const empty = (v) => v === null || v === undefined || v === '';
  return [...rows].sort((a, b) => {
    const x = cellOf(a, col), y = cellOf(b, col);
    if (empty(x) || empty(y)) return (empty(x) ? 1 : 0) - (empty(y) ? 1 : 0);
    const nx = Number(x), ny = Number(y);
    const c = NUMERIC.has(col) || (Number.isFinite(nx) && Number.isFinite(ny)) && col.startsWith('p:') ? nx - ny : collator.compare(String(x), String(y));
    return dir < 0 ? -c : c;
  });
}
/** The rows where every word of `text` is in at least one shown cell. A row of your own with nothing typed yet always shows. */
export function filterRows(rows, text, columns = []) {
  const words = String(text ?? '').toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [...rows];
  return rows.filter((r) => {
    if (r.own && !r.number && !r.name && !r.description && !r.supplier && !r.orderNo) return true;
    const cells = [r.item, r.qty, r.unit, r.number, r.name, r.description, r.supplier, r.orderNo, r.material, ...(r.kind === 'pipe' ? [t('pipelist.kind'), r.size] : []), ...columns.map((c) => propCell(r, c))].map((v) => String(v ?? '').toLocaleLowerCase());
    return words.every((w) => cells.some((c) => c.includes(w)));
  });
}
/** What the panel and its CSV show of a fastenerView: filtered and sorted, inside each group while fasteners are grouped. → { rows, from } */
export function viewRows({ rows, from }, { text = '', columns = [], sort = null } = {}) {
  const groups = from >= 0 ? [rows.filter((r) => !r.own && !r.fastener), rows.filter((r) => !r.own && r.fastener), rows.filter((r) => r.own)] : [rows];
  const out = groups.map((g) => sortRows(filterRows(g, text, columns), sort || {}));
  return { rows: out.flat(), from: from >= 0 && out[1].length ? out[0].length : -1 };
}

export function bomRows(asm, builds, { raw = false, extra = false } = {}) {
  const rows = [], byPid = new Map(), gone = outSet(asm);   // 0.14 MW.493: a part a configurations row leaves out is not listed (nor weighed)
  const L = raw ? { gone: new Set(), one: new Map(), lines: [], keyOf: new Map() } : listing(asm);   // 0.14 MW.373 (raw: every part, marks ignored)
  const lineRows = new Map();
  for (const inst of asm.instances) {
    if (gone.has(inst.id) || L.gone.has(inst.id)) continue;
    const grp = L.one.get(inst.id);
    const off = builds?.cutRemoved?.get(inst.id) || 0;   // MW.782: what an assembly cut takes from this copy (mm³)
    if (grp) {   // a part of a sub-assembly listed as one item: its mass goes to that line
      const key = L.keyOf.get(grp.id), p = asm.parts[inst.part], st = builds?.get(inst.part)?.stats;
      let r = lineRows.get(key);
      if (!r) {
        const line = L.lines.find((l) => l.key === key), g0 = subById(asm, line.gids[0]);
        r = { item: 0, pid: key, sub: true, qty: line.gids.length, number: line.gids.map((id) => subById(asm, id)?.bomNumber).find(Boolean) || '', name: g0.source?.name || g0.name, description: '', supplier: '', orderNo: '', material: '', density: null, volume: null, massEach: 0, massTotal: null, exact: true, fastener: '', cfg: '', inPatterns: 0, gids: line.gids };
        lineRows.set(key, r);
        r.first = true;
      }
      const per = r.gids.length || 1, vol = !st ? null : st.volume - off, mixed = ownBodies(p, builds?.get(inst.part)), dens = mixed ? mixed.density : p.material ? p.material.density : null;
      if (vol === null || dens === null || r.massEach === null) r.massEach = null; else r.massEach += massOf(vol, dens) / per;
      if (!st?.exact) r.exact = false;
      if (r.first) { r.first = false; rows.push(r); r.item = rows.length; }   // one line at the place its first part came
      continue;
    }
    let r = byPid.get(inst.part);
    if (!r) {
      const p = asm.parts[inst.part];
      const st = builds?.get(inst.part)?.stats;
      // 0.14 MW.248: a part's reference bodies are not part of it: their volume (so their weight) is not in the list
      const kept = st && builds.get(inst.part).faceBody ? exportBodies(p.part, builds.get(inst.part), { hidden: false }) : null;
      const volume = !st ? null : kept?.reference ? kept.volume : st.volume;
      const mixed = ownBodies(p, builds?.get(inst.part));   // MW.798
      const density = mixed ? mixed.density : p.material ? p.material.density : null;
      const own = fieldsOf(p.part);
      r = { item: rows.length + 1, pid: inst.part, qty: 0, number: p.number || standardText(p.part, 'number').slice(0, 40), name: labelOf(p), description: [p.description || standardText(p.part, 'description'), formWords(p)].filter(Boolean).join('; '), supplier: p.supplier || '', orderNo: p.orderNo || '', ...(p.bought ? { bought: true } : {}), material: mixed ? mixed.names.join(' + ') : p.material ? p.material.name : '', density: mixed && mixed.names.length > 1 ? null : density, ...(mixed ? { weighed: density } : {}), volume, massEach: volume !== null && density !== null ? massOf(volume, density) : null, massTotal: null, exact: !!st?.exact, fastener: p.fastener?.kind || '', cfg: p.cfg?.name || '', inPatterns: 0, ...(own.length ? { fields: own.map((x) => x.name), props: new Map(own.map((x) => [x.name.toLowerCase(), valueTextOf(p.part, x)])) } : {}), ...pipeFields(p.part, builds?.get(inst.part), asm) };   // inPatterns (0.13 MW.9): how many of qty are copies made by a component pattern
      byPid.set(inst.part, r); rows.push(r);
    }
    r.qty++; r.off = (r.off || 0) + off;
    if (inst.pat || (inst.hs && asm.holeSets?.some((h) => h.id === inst.hs && h.repeat))) r.inPatterns++;   // 0.14 MW.557: copies repeated on matching holes count too (not the screws of a hole set)
  }
  // MW.782: a line with cut copies weighs what they weigh together; Mass each is their average
  for (const r of rows) { if (r.off && r.massEach !== null) r.massEach -= massOf(r.off / r.qty, r.weighed ?? r.density); delete r.off; delete r.weighed; }
  for (const r of rows) { delete r.first; r.massTotal = r.massEach === null ? null : r.massEach * r.qty; }
  if (extra && !raw) rows.push(...extraRows(asm, rows.length));
  return rows;
}

/**
 * 0.14 MW.142: the rows as listed with fasteners grouped or left out. mode: '' (as they are) | 'group' (the other parts, then the
 * fasteners) | 'omit'. → { rows (numbered 1, 2, 3 … again when grouped or left out), from (index of the first fastener when grouped,
 * else -1), left (placed copies left out) }
 */
export function fastenerView(rows, mode = '') {
  if (mode !== 'group' && mode !== 'omit') return { rows, from: -1, left: 0 };
  const plain = rows.filter((r) => !r.fastener && !r.own), fast = rows.filter((r) => r.fastener), own = rows.filter((r) => r.own);   // MW.1012: rows of your own stay last
  const out = (mode === 'omit' ? [...plain, ...own] : [...plain, ...fast, ...own]).map((r, i) => ({ ...r, item: i + 1 }));
  return { rows: out, from: mode === 'group' && fast.length ? plain.length : -1, left: mode === 'omit' ? fast.reduce((s, r) => s + r.qty, 0) : 0 };
}

/** 0.14 MW.146: the names of the placed parts' own fields, once each (without regard to case), in the order first met. */
export function propColumns(rows) {
  const seen = new Map();
  for (const r of rows) for (const n of r.fields || []) if (!seen.has(n.toLowerCase())) seen.set(n.toLowerCase(), n);
  return [...seen.values()];
}
export const propCell = (row, name) => row.props?.get(name.toLowerCase()) ?? '';

/**
 * 0.14 MW.553: typing a part's own property in the list. `raw` is what was typed ('yes' / 'no' for a yes-or-no field, a choice for a
 * pick field). Both throw an Error in words (part-props.js checks by kind) and change nothing; `checkPropValue` never changes the part.
 */
const fieldNamed = (part, name) => fieldsOf(part).find((f) => f.name.toLowerCase() === String(name).toLowerCase()) || null;
const asValue = (f, raw) => (f.kind === 'yesno' ? (raw === true || raw === 'yes') : raw);
export const propField = (part, name) => { const f = fieldNamed(part, name); return f?.kind === 'formula' ? null : f; };   // MW.1021: a worked-out one is shown, not typed
export function checkPropValue(part, name, raw) {
  const f = fieldNamed(part, name);
  if (!f) throw new Error(t('mw553.err.gone', { name }));
  if (f.kind === 'formula') throw new Error(t('pprops.err.formula_typed', { name: f.name }));
  const probe = { props: { fields: structuredClone(fieldsOf(part)) } };
  return setValue(probe, f.id, asValue(f, raw)).value;
}
/** → true when the value changed. */
export function setPropValue(part, name, raw) {
  const f = fieldNamed(part, name);
  if (!f) throw new Error(t('mw553.err.gone', { name }));
  if (f.kind === 'formula') throw new Error(t('pprops.err.formula_typed', { name: f.name }));
  const was = JSON.stringify([f.value, f.stale]);
  setValue(part, f.id, asValue(f, raw));
  return JSON.stringify([f.value, f.stale]) !== was;
}

/** One CSV field. */
export function csvCell(v, { text = true } = {}) {
  let s = v === null || v === undefined ? '' : String(v);
  if (text && /^[=+\-@\t\r]/.test(s)) s = '\'' + s;
  return /[",\r\n]|^\s|\s$/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

const n3 = (v) => (v === null ? '' : String(Number(v.toFixed(3))));
// i18n-ignore: CSV column headers (file content)
export const BOM_HEADER = ['Item', 'Quantity', 'Part number', 'Name', 'Description', 'Supplier', 'Material', 'Density (g/cm³)', 'Volume each (mm³)', 'Mass each (g)', 'Mass total (g)', 'Order number'];

// 0.14 MW.569: the three columns of the screws' check (fastener-check-asm.js), when some row carries one
export const CHECK_HEADER = ['Class', 'Torque (N m)', 'Engagement ok'];   // i18n-ignore: CSV column headers (file content)
export const checkCells = (r) => (r.check ? [r.check.cls, r.check.torque === null ? '' : String(Number(r.check.torque.toFixed(2))), r.check.engage] : ['', '', '']);   // engage: 'yes' | 'short' | 'unknown' | '' (none)

export function bomCsv(rows, { fastenersFrom = -1, columns = [], asm = null } = {}) {
  const withCheck = rows.some((r) => r.check);
  const withUnit = rows.some((r) => r.own && r.unit);   // MW.1012: last, so the other columns stay where they were
  const harness = rows.some((r) => r.harness);   // MW.520: an add-on's rows bring the Kind and Length columns, last
  const pipes = rows.some((r) => r.kind === 'pipe');   // 0.16: pipes bring the same two, then Size and Bends
  const extraHead = harness || pipes ? ['Kind', 'Length', ...(pipes ? ['Size', 'Bends'] : [])] : [];   // i18n-ignore: CSV column headers (file content)
  const extra = (r) => (!harness && !pipes ? [] : r.kind === 'pipe' ? [csvCell('Pipe'), csvCell(pipeLength(r.length, asm)), csvCell(r.size), csvCell(r.bends, { text: false })] : [csvCell(r.harness ? 'Harness' : 'Part'), csvCell(r.harness ? r.length : ''), ...(pipes ? ['', ''] : [])]);   // i18n-ignore: file content, like BOM_HEADER
  const bought = rows.some((r) => r.bought);   // 0.17 ORS4.31: the column only when a part is marked
  const lines = [[...BOM_HEADER, ...(bought ? ['Bought'] : []), ...columns, ...(withCheck ? CHECK_HEADER : []), ...(withUnit ? ['Unit'] : []), ...extraHead].map((h) => csvCell(h)).join(',')];   // i18n-ignore: CSV column header (file content)
  const blank = [...(bought ? [''] : []), ...columns, ...(withCheck ? CHECK_HEADER : []), ...(withUnit ? [''] : []), ...extraHead].map(() => '');
  for (const [n, r] of rows.entries()) {
    if (n === fastenersFrom) lines.push(['', '', '', csvCell('Fasteners'), '', '', '', '', '', '', '', '', ...blank].join(','));   // i18n-ignore: file content, like BOM_HEADER
    lines.push([csvCell(r.item, { text: false }), csvCell(r.qty, { text: false }), csvCell(r.number), csvCell(r.name), csvCell(r.description), csvCell(r.supplier), csvCell(r.material),
      csvCell(r.density ?? '', { text: false }), csvCell(n3(r.volume), { text: false }), csvCell(n3(r.massEach), { text: false }), csvCell(n3(r.massTotal), { text: false }), csvCell(r.orderNo), ...(bought ? [csvCell(r.bought ? 'yes' : '')] : []), ...columns.map((c) => csvCell(propCell(r, c), { text: !/^-?[\d.]+(e[+-]?\d+)?$/i.test(propCell(r, c)) })), ...(withCheck ? checkCells(r).map((v, k) => csvCell(v, { text: k !== 1 })) : []), ...(withUnit ? [csvCell(r.unit || '')] : []), ...extra(r)].join(','));
  }
  const parts = rows.filter((r) => !r.own && !r.harness);   // MW.1012: rows of your own are not weighed or counted (nor MW.520's harness rows)
  const total = parts.every((r) => r.massTotal !== null) && parts.length ? parts.reduce((s, r) => s + r.massTotal, 0) : null;
  lines.push(['', csvCell(parts.reduce((s, r) => s + r.qty, 0), { text: false }), '', csvCell('Total'), '', '', '', '', '', '', csvCell(n3(total), { text: false }), '', ...blank].join(','));
  for (const p of pipeTotals(parts, asm)) lines.push(['', '', '', csvCell('Pipe total ' + p.size), '', '', '', '', '', '', '', '', ...blank.slice(0, blank.length - 4), csvCell('Pipe'), csvCell(pipeLength(p.length, asm)), csvCell(p.size), ''].join(','));   // i18n-ignore: file content
  return '﻿' + lines.join('\r\n') + '\r\n';
}

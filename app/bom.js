/* SPDX-License-Identifier: Apache-2.0 */
/**
 * bom.js — part properties, materials and the bill of materials of an assembly (DOM-free).
 *
 *   asm.parts[pid] = { name, part, number?, description?, material?: { name, density } }   (assembly v2)
 *     number ≤ 40 characters, description ≤ 200, supplier ≤ 60 (0.14 MW.170), material name ≤ 60, density in g/cm³, 0 < ρ ≤ 25.
 *   MATERIALS  materials with nominal densities in g/cm³: materials.js's list (Simulation, sourced there) plus cast
 *              iron, brass, copper, acetal, polycarbonate and dry oak (typical handbook values; a real grade varies
 *              by a few per cent; a custom density can be typed instead).
 *   readPartProps(raw) → { number?, description?, supplier?, material? }   (untrusted: files, clipboard)
 *   bomRows(asm, builds) → [{ item, pid, qty, number, name, description, supplier, material, density, volume, massEach,
 *       massTotal, exact, fastener ('' or 'screw' | 'nut' | 'washer'), inPatterns }]   one row per part in the order it first appears; volume is the part's built volume
 *       (exact with the exact kernel, of the tessellation with the mesh kernel); masses in grams, null without a material.
 *   0.14 MW.146: a row's number and description fall back to the part's own Part number / Description fields when the assembly has
 *       none typed; row.props = { field name in lower case: words }, row.fields = [field name] (part-props.js).
 *   propColumns(rows) → the field names found on the placed parts, once each. bomCsv(rows, { columns: [name] }) adds them.
 *   bomCsv(rows) → CSV text (RFC 4180: CRLF, fields with , " CR LF or edge spaces quoted, quotes doubled; text cells
 *       starting with = + - @ tab or CR get a leading ' so a spreadsheet does not run them as formulas; UTF-8 BOM).
 */
import { MATERIALS as SIM } from './materials.js';
import { fieldsOf, standardText, valueText, setValue } from './part-props.js';   // 0.14 MW.146
import { labelOf } from './asm-config-read.js';   // 0.14 MW.245
import { outSet } from './asm-out.js';
import { subPath, subById } from './asm-sub-read.js';   // 0.14 MW.373
import { t } from './i18n.js';
import { exportBodies } from './bodies.js';
import { weighPart, hasBodyMaterials } from './body-material.js';   // 0.15 MW.798: a body's own material
import { readCard } from './own-materials.js';   // 0.14: a card a part carries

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
  if (m.card && typeof m.card === 'object') { try { const c = readCard(m.card); out.card = c; out.name = c.name; out.density = c.density / 1000; } catch { /* the plain material stays */ } }
  return out;
}

export function readPartProps(p) {
  const out = {};
  if (!p || typeof p !== 'object') return out;
  if (p.number !== undefined) { const v = clean(p.number, 40); if (v) out.number = v; }
  if (p.description !== undefined) { const v = clean(p.description, 200); if (v) out.description = v; }
  if (p.supplier !== undefined) { const v = clean(p.supplier, 60); if (v) out.supplier = v; }   // 0.14 MW.170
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

export function bomRows(asm, builds, { raw = false } = {}) {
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
        r = { item: 0, pid: key, sub: true, qty: line.gids.length, number: line.gids.map((id) => subById(asm, id)?.bomNumber).find(Boolean) || '', name: g0.source?.name || g0.name, description: '', supplier: '', material: '', density: null, volume: null, massEach: 0, massTotal: null, exact: true, fastener: '', cfg: '', inPatterns: 0, gids: line.gids };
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
      r = { item: rows.length + 1, pid: inst.part, qty: 0, number: p.number || standardText(p.part, 'number').slice(0, 40), name: labelOf(p), description: p.description || standardText(p.part, 'description'), supplier: p.supplier || '', material: mixed ? mixed.names.join(' + ') : p.material ? p.material.name : '', density: mixed && mixed.names.length > 1 ? null : density, ...(mixed ? { weighed: density } : {}), volume, massEach: volume !== null && density !== null ? massOf(volume, density) : null, massTotal: null, exact: !!st?.exact, fastener: p.fastener?.kind || '', cfg: p.cfg?.name || '', inPatterns: 0, ...(own.length ? { fields: own.map((x) => x.name), props: new Map(own.map((x) => [x.name.toLowerCase(), valueText(x)])) } : {}) };   // inPatterns (0.13 MW.9): how many of qty are copies made by a component pattern
      byPid.set(inst.part, r); rows.push(r);
    }
    r.qty++; r.off = (r.off || 0) + off;
    if (inst.pat || (inst.hs && asm.holeSets?.some((h) => h.id === inst.hs && h.repeat))) r.inPatterns++;   // 0.14 MW.557: copies repeated on matching holes count too (not the screws of a hole set)
  }
  // MW.782: a line with cut copies weighs what they weigh together; Mass each is their average
  for (const r of rows) { if (r.off && r.massEach !== null) r.massEach -= massOf(r.off / r.qty, r.weighed ?? r.density); delete r.off; delete r.weighed; }
  for (const r of rows) { delete r.first; r.massTotal = r.massEach === null ? null : r.massEach * r.qty; }
  return rows;
}

/**
 * 0.14 MW.142: the rows as listed with fasteners grouped or left out. mode: '' (as they are) | 'group' (the other parts, then the
 * fasteners) | 'omit'. → { rows (numbered 1, 2, 3 … again when grouped or left out), from (index of the first fastener when grouped,
 * else -1), left (placed copies left out) }
 */
export function fastenerView(rows, mode = '') {
  if (mode !== 'group' && mode !== 'omit') return { rows, from: -1, left: 0 };
  const plain = rows.filter((r) => !r.fastener), fast = rows.filter((r) => r.fastener);
  const out = (mode === 'omit' ? plain : [...plain, ...fast]).map((r, i) => ({ ...r, item: i + 1 }));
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
export const propField = (part, name) => fieldNamed(part, name);
export function checkPropValue(part, name, raw) {
  const f = fieldNamed(part, name);
  if (!f) throw new Error(t('mw553.err.gone', { name }));
  const probe = { props: { fields: structuredClone(fieldsOf(part)) } };
  return setValue(probe, f.id, asValue(f, raw)).value;
}
/** → true when the value changed. */
export function setPropValue(part, name, raw) {
  const f = fieldNamed(part, name);
  if (!f) throw new Error(t('mw553.err.gone', { name }));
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
export const BOM_HEADER = ['Item', 'Quantity', 'Part number', 'Name', 'Description', 'Supplier', 'Material', 'Density (g/cm³)', 'Volume each (mm³)', 'Mass each (g)', 'Mass total (g)'];

// 0.14 MW.569: the three columns of the screws' check (fastener-check-asm.js), when some row carries one
export const CHECK_HEADER = ['Class', 'Torque (N m)', 'Engagement ok'];   // i18n-ignore: CSV column headers (file content)
export const checkCells = (r) => (r.check ? [r.check.cls, r.check.torque === null ? '' : String(Number(r.check.torque.toFixed(2))), r.check.engage] : ['', '', '']);   // engage: 'yes' | 'short' | 'unknown' | '' (none)

export function bomCsv(rows, { fastenersFrom = -1, columns = [] } = {}) {
  const withCheck = rows.some((r) => r.check);
  const lines = [[...BOM_HEADER, ...columns, ...(withCheck ? CHECK_HEADER : [])].map((h) => csvCell(h)).join(',')];
  const blank = [...columns, ...(withCheck ? CHECK_HEADER : [])].map(() => '');
  for (const [n, r] of rows.entries()) {
    if (n === fastenersFrom) lines.push(['', '', '', csvCell('Fasteners'), '', '', '', '', '', '', '', ...blank].join(','));   // i18n-ignore: file content, like BOM_HEADER
    lines.push([csvCell(r.item, { text: false }), csvCell(r.qty, { text: false }), csvCell(r.number), csvCell(r.name), csvCell(r.description), csvCell(r.supplier), csvCell(r.material),
      csvCell(r.density ?? '', { text: false }), csvCell(n3(r.volume), { text: false }), csvCell(n3(r.massEach), { text: false }), csvCell(n3(r.massTotal), { text: false }), ...columns.map((c) => csvCell(propCell(r, c), { text: !/^-?[\d.]+(e[+-]?\d+)?$/i.test(propCell(r, c)) })), ...(withCheck ? checkCells(r).map((v, k) => csvCell(v, { text: k !== 1 })) : [])].join(','));
  }
  const total = rows.every((r) => r.massTotal !== null) && rows.length ? rows.reduce((s, r) => s + r.massTotal, 0) : null;
  lines.push(['', csvCell(rows.reduce((s, r) => s + r.qty, 0), { text: false }), '', csvCell('Total'), '', '', '', '', '', '', csvCell(n3(total), { text: false }), ...blank].join(','));
  return '﻿' + lines.join('\r\n') + '\r\n';
}

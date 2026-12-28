/* SPDX-License-Identifier: Apache-2.0 */
/**
 * several-files.js — MW.382: one parts list and one export run over several PartCraft designs. DOM-free; the window is
 * several-files-ui.js, which hands in how a part is built and how each format is written. Our own design.
 *
 *   expandDesigns(inputs) → { files: [{ name, kind: 'part' | 'assembly', bytes() }], others }   inputs as file-pick.js gives them
 *       (files and zips); `others` = .json files that are not PartCraft designs and were left out
 *   loadDesign(text, file, { build(part) → regen, place(asm, builds) → world }) → design (throws with the reason in words)
 *   partsOf(design) → [{ key, number, name, description, supplier, material, density, volume, massEach, qty }]  (through bom.js)
 *   combineParts([{ label, items }]) → { labels, rows, qty, mass }   summed by part number, with none by the design of the part
 *   combinedCsv(table) → CSV text (bom.js's columns and quoting, then "Used in" and one quantity column per design)
 *   fileName(pattern, { name, config, rev, format }) / unused(name, used)
 *   exportDesign(design, { formats, pattern, used, writers, put }) → { written: [names], skipped: [], failed: [], notes: [] }
 *       writers[format](design) → { skip: why } | { files: [{ data, sheet? }], note? }; put(name, data) stores one file
 *   runFiles(files, work, { shouldStop, onState }) → [{ name, state: 'done' | 'warning' | 'failed' | 'notrun', lines: [] }]
 *   reportText(title, results, extra, words)
 */
import * as P from './part.js';
import * as A from './assembly.js';
import { bomRows, listing, BOM_HEADER, csvCell } from './bom.js';
import { failedFeatures } from './variants.js';
import { readZip } from './meshimport.js';
import { t } from './i18n.js';

export const FORMATS = ['step', '3mf', 'stl', 'pdf', 'dxf', 'flat'];
export const EXT = { step: 'step', '3mf': '3mf', stl: 'stl', pdf: 'pdf', dxf: 'dxf', flat: 'flat.dxf' };
export const DEFAULT_PATTERN = '{name}.{format}';
export const MAX_FILES = 500;

export const keepName = (n) => /\.(json|zip)$/i.test(n);
const OWN = /\.partcraft(-asm)?\.json$/i;
const base = (n) => String(n).split('/').pop();
export const stemOf = (n) => base(n).replace(/\.partcraft(-asm)?\.json$/i, '').replace(/\.json$/i, '');

function kindOf(name, head) {
  const f = /"format"\s*:\s*"(partcraft(?:-assembly)?)"/.exec(head);
  if (f) return f[1] === 'partcraft' ? 'part' : 'assembly';
  if (!OWN.test(name)) return null;
  return /\.partcraft-asm\.json$/i.test(name) ? 'assembly' : 'part';   // a damaged design keeps its row, and fails with the reason
}

const headOf = (bytes) => new TextDecoder().decode(bytes.subarray(0, 4000));

export async function expandDesigns(inputs) {
  const files = [];
  let others = 0;
  const add = async (name, bytes) => {
    let data = null, why = null;
    try { data = await bytes(); } catch (e) { why = e?.message || String(e); }
    const kind = data ? kindOf(name, headOf(data)) : OWN.test(name) ? kindOf(name, '') : null;
    if (!kind) { others++; return; }
    files.push({ name, kind, bytes: async () => { if (!data) throw new Error(why); return data; } });
  };
  for (const inp of inputs) {
    const name = String(inp.name || '');
    if (/\.zip$/i.test(name)) {
      let map;
      try { map = readZip(await inp.bytes()); } catch { files.push({ name, kind: 'part', bytes: async () => { throw new Error(t('several.err.zip')); } }); continue; }
      for (const [entry, read] of [...map].sort((a, b) => a[0].localeCompare(b[0]))) {
        if (!/\.json$/i.test(entry) || /(^|\/)(__MACOSX\/|\._)/.test(entry)) continue;
        await add(name + '/' + entry, read);
      }
    } else if (/\.json$/i.test(name)) await add(name, inp.bytes);
    else others++;
  }
  return { files: files.slice(0, MAX_FILES), others: others + Math.max(0, files.length - MAX_FILES) };
}

// ------------------------------------------------------------------------------------------------ one design

const revOf = (drawing) => { const d = drawing || {}, revs = d.revisions || []; return d.title?.rev || (revs.length ? String(revs[revs.length - 1].rev || '') : ''); };

/** A built part, or an Error with the reason. → warnings (features that failed while a solid was still made). */
function check(part, regen, label = '') {
  const bad = failedFeatures(part, regen).map((f) => f.name + ': ' + f.message);
  if (!regen?.mesh?.indices?.length) throw new Error((label ? label + ': ' : '') + (bad.join('; ') || t('several.err.no_solid')));
  return bad.map((b) => (label ? label + ': ' : '') + b);
}

export async function loadDesign(text, file, { build, place = null }) {
  const kind = kindOf(file, String(text).slice(0, 4000)) || 'part';
  if (kind === 'part') {
    const part = P.readPart(text);
    const regen = await build(part);
    const warnings = check(part, regen);
    return { kind, file, name: part.name || stemOf(file), part, regen, config: part.configs?.active || '', rev: revOf(part.drawing), warnings };
  }
  const asm = A.readAssembly(text);
  if (!asm.instances.length) throw new Error(t('several.err.empty_assembly'));
  const builds = new Map(), warnings = [];
  for (const [pid, p] of Object.entries(asm.parts)) {
    let regen;
    try { regen = await build(p.part); } catch (e) { throw new Error(p.name + ': ' + (e?.message || String(e))); }
    warnings.push(...check(p.part, regen, p.name));
    builds.set(pid, regen);
  }
  const world = place ? place(asm, builds) : null;
  return { kind, file, name: asm.name || stemOf(file), asm, builds, world, config: asm.table?.rows?.find((r) => r.id === asm.table.use)?.name || '', rev: revOf(asm.drawing), warnings };
}

// ------------------------------------------------------------------------------------------------ the parts list

/** What makes two parts with no part number the same: the part itself (its name, what builds it) and its material. */
function printOf(entry, material) {
  const p = entry.part || {};
  const s = JSON.stringify([p.name, p.features, p.params?.vars, p.resolution, !!p.mirrored, material?.name || '', material?.density || 0]);
  let a = 0x811c9dc5, b = 0x1000193;
  for (let i = 0; i < s.length; i++) { a = Math.imul(a ^ s.charCodeAt(i), 16777619) >>> 0; b = Math.imul(b + s.charCodeAt(i), 2246822519) >>> 0; }
  return a.toString(16) + '.' + b.toString(16) + '.' + s.length;
}

export function partsOf(design) {
  let asm, builds;
  if (design.kind === 'part') {
    asm = A.newAssembly(design.name);
    const inst = A.insertPart(asm, design.part);
    builds = new Map([[inst.part, design.regen]]);
  } else { asm = design.asm; builds = design.builds; }
  // a part with no material set in the assembly takes the one set on the part itself, so it sums with its own file
  asm = { ...asm, parts: Object.fromEntries(Object.entries(asm.parts).map(([pid, p]) => [pid, !p.material && p.part?.material ? { ...p, material: p.part.material } : p])) };
  const L = listing(asm);
  const prints = (pid) => printOf(asm.parts[pid], asm.parts[pid].material);
  return bomRows(asm, builds).map((r) => {
    const own = r.number ? 'n:' + r.number.toLowerCase()
      : r.sub ? 's:' + r.name + '|' + [...new Set(asm.instances.filter((i) => L.one.get(i.id)?.id === r.gids[0]).map((i) => prints(i.part)))].sort().join(',')
        : 'f:' + prints(r.pid);
    return { key: own, number: r.number, name: r.name, description: r.description, supplier: r.supplier, orderNo: r.orderNo, material: r.material, density: r.density, volume: r.volume, massEach: r.massEach, qty: r.qty };
  });
}

/** How many copies the parts list leaves out of a design by the assembly's marks. */
export const leftOutOf = (design) => (design.kind === 'assembly' ? listing(design.asm).gone.size : 0);

const same = (a, b) => (a === null || b === null ? a === b : Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b)));

export function combineParts(designs) {
  // designs of the same name are told apart by a number, so "used in" and the columns stay readable
  const used = new Set();
  const labels = designs.map((d) => { let n = d.label, i = 2; while (used.has(n.toLowerCase())) n = d.label + ' (' + i++ + ')'; used.add(n.toLowerCase()); return n; });
  const by = new Map();
  designs.forEach((d, at) => {
    for (const it of d.items) {
      let r = by.get(it.key);
      if (!r) {
        r = { key: it.key, number: it.number, names: [], descriptions: [], suppliers: [], orderNos: [], materials: [], density: it.density, volume: it.volume, massEach: it.massEach, massTotal: 0, qty: 0, per: labels.map(() => 0) };
        by.set(it.key, r);
      }
      for (const [list, v] of [[r.names, it.name], [r.descriptions, it.description], [r.suppliers, it.supplier], [r.orderNos, it.orderNo], [r.materials, it.material]]) if (v && !list.includes(v)) list.push(v);
      if (!same(r.density, it.density)) r.density = null;
      if (!same(r.volume, it.volume)) r.volume = null;
      if (!same(r.massEach, it.massEach)) r.massEach = null;
      r.massTotal = r.massTotal === null || it.massEach === null ? null : r.massTotal + it.massEach * it.qty;
      r.qty += it.qty; r.per[at] += it.qty;
    }
  });
  const rows = [...by.values()].map((r, i) => ({ item: i + 1, key: r.key, number: r.number, name: r.names.join(' / '), description: r.descriptions.join(' / '), supplier: r.suppliers.join(' / '), orderNo: r.orderNos.join(' / '), material: r.materials.join(' / '), density: r.density, volume: r.volume, massEach: r.massEach, massTotal: r.massTotal, qty: r.qty, per: r.per, usedIn: labels.filter((_, k) => r.per[k]) }));
  const mass = rows.length && rows.every((r) => r.massTotal !== null) ? rows.reduce((s, r) => s + r.massTotal, 0) : null;
  return { labels, rows, qty: rows.reduce((s, r) => s + r.qty, 0), mass };
}

const n3 = (v) => (v === null || v === undefined ? '' : String(Number(v.toFixed(3))));

export function combinedCsv(table) {
  // column headers are file content, like bom.js BOM_HEADER
  const lines = [[...BOM_HEADER, 'Used in', ...table.labels.map((l) => 'Quantity: ' + l)].map((h) => csvCell(h)).join(',')];   // i18n-ignore
  for (const r of table.rows) {
    lines.push([csvCell(r.item, { text: false }), csvCell(r.qty, { text: false }), csvCell(r.number), csvCell(r.name), csvCell(r.description), csvCell(r.supplier), csvCell(r.material),
      csvCell(r.density ?? '', { text: false }), csvCell(n3(r.volume), { text: false }), csvCell(n3(r.massEach), { text: false }), csvCell(n3(r.massTotal), { text: false }), csvCell(r.orderNo),
      csvCell(r.usedIn.join('; ')), ...r.per.map((q) => csvCell(q, { text: false }))].join(','));
  }
  lines.push(['', csvCell(table.qty, { text: false }), '', csvCell('Total'), '', '', '', '', '', '', csvCell(n3(table.mass), { text: false }), '', '',   // i18n-ignore: file content
    ...table.labels.map((_, k) => csvCell(table.rows.reduce((s, r) => s + r.per[k], 0), { text: false }))].join(','));
  return '﻿' + lines.join('\r\n') + '\r\n';
}

// ------------------------------------------------------------------------------------------------ file names

const tidy = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f\\/:*?"<>|]+/g, '_').trim().slice(0, 80);

/** The pattern filled in. An empty {config} or {rev} takes its separator with it; the format's ending is always there. */
export function fileName(pattern, { name, config = '', rev = '', format }) {
  const ext = EXT[format] || format;
  const tokens = { name: tidy(name), config: tidy(config), rev: tidy(rev), format: ext };
  const s = tidy(String(pattern || DEFAULT_PATTERN).replace(/[{](name|config|rev|format)[}]/g, (_, k) => (tokens[k] === '' ? '\u0001' : tokens[k])).replace(/[ _.-]*\u0001/g, ''));
  const tail = '.' + ext;
  // the stem without stray separators; a pattern that left none takes the design's name
  const stem = (s.toLowerCase().endsWith(tail.toLowerCase()) ? s.slice(0, -tail.length) : s).replace(/^[ ._-]+|[ ._-]+$/g, '');
  return (stem || tokens.name || 'design') + tail;
}

/** A name not in `used` (lower case) yet: "bracket (2).step". The name is added to `used`. */
export function unused(name, used, ext = '') {
  const tail = ext && name.toLowerCase().endsWith('.' + ext.toLowerCase()) ? name.slice(-ext.length - 1) : (/\.[^.]*$/.exec(name)?.[0] || '');
  const stem = name.slice(0, name.length - tail.length);
  let n = name, i = 2;
  while (used.has(n.toLowerCase())) n = stem + ' (' + i++ + ')' + tail;
  used.add(n.toLowerCase());
  return n;
}

// ------------------------------------------------------------------------------------------------ the export of one design

export async function exportDesign(design, { formats, pattern = DEFAULT_PATTERN, used, writers, put }) {
  const out = { written: [], skipped: [], failed: [], notes: [] };
  for (const format of FORMATS.filter((f) => formats.includes(f))) {
    const label = format === 'flat' ? t('several.format.flat') : format === 'pdf' || format === 'dxf' ? t('several.format.' + format) : format.toUpperCase();
    try {
      const made = await writers[format](design);
      if (made.skip) { out.skipped.push(label + ': ' + made.skip); continue; }
      for (const f of made.files) {
        let name = fileName(pattern, { name: design.name, config: design.config, rev: design.rev, format });
        if (f.sheet) { const tail = '.' + EXT[format]; name = name.slice(0, -tail.length) + ' - ' + f.sheet + name.slice(-tail.length); }
        name = unused(name, used, EXT[format]);
        await put(name, f.data);
        out.written.push(name);
      }
      if (made.note) out.notes.push(label + ': ' + made.note);
    } catch (e) { out.failed.push(label + ': ' + (e?.message || String(e))); }
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ the run

/** `work(file)` → { warnings?: [], lines?: [] , failed?: true }; a throw fails that file and the run goes on. */
export async function runFiles(files, work, { shouldStop = () => false, onState = () => {}, pause = () => new Promise((r) => setTimeout(r, 0)) } = {}) {
  const results = files.map((f) => ({ name: f.name, state: 'notrun', lines: [] }));
  for (let i = 0; i < files.length; i++) {
    await pause();
    if (shouldStop()) break;
    onState(i, 'working', results);
    await pause();
    const r = results[i];
    try {
      const got = await work(files[i], i);
      r.lines = [...(got.warnings || []), ...(got.lines || [])];
      r.state = got.failed ? 'failed' : got.warnings?.length ? 'warning' : 'done';
    } catch (e) { r.state = 'failed'; r.lines = [e?.message || String(e)]; }
    onState(i, r.state, results);
  }
  return results;
}

/** `words` renames a state for the run it was (an export says "written" where a parts list says "done"). */
export function reportText(title, results, extra = [], words = {}) {
  const word = (s) => t('several.state.' + (words[s] || s));
  const out = [title, '', ...extra, ...(extra.length ? [''] : [])];
  for (const r of results) {
    out.push(r.name + ': ' + word(r.state));
    for (const l of r.lines) out.push('  ' + l);
  }
  return out.join('\r\n') + '\r\n';
}

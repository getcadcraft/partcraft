/* SPDX-License-Identifier: Apache-2.0 */
/**
 * print-overview.js — 0.15 MW.758: every part with what printing one of it takes, and totals. No DOM.
 *
 *   assemblyEntries(asm, { buildPart }) → [{ key, name, count, color, mesh, material, down, turns, skip }]  one per different part
 *   bodyEntries(bodies [{ id, name, color, mesh }], choice) → the same shape, identical bodies of one material in one entry
 *   lay(entry, printer { bed: [x, y, z], shape }) → { mesh, size: [w, d, h], fits, tris, bed }   turned as Parts for printing turns it
 *   figure(result, job, material) → { seconds, grams, cost }      one copy
 *   workOut(entries, { printer, material, settings, slice, onStep, signal }) → rows   slices each distinct part once
 *   totals(rows) → { seconds, grams, cost, costMissing, parts, copies, left: [rows] }
 *   csvText(lines [[cell]]) → CSV text            clock(seconds) → h:mm:ss
 */
import * as PL from './asm-print-plate.js';
import { fitsBed } from './print-lists.js';

/** The materials CadCraft basic has temperatures for; density kg/m³ as the slicer's own, no price. */
export const BUILT_IN = [
  { id: 'pla', name: 'PLA', density: 1240 }, { id: 'petg', name: 'PETG', density: 1270 },
  { id: 'abs', name: 'ABS', density: 1040 }, { id: 'tpu', name: 'TPU', density: 1210 },
];
const SLICER_OF = { PLA: 'pla', PETG: 'petg', ABS: 'abs', ASA: 'abs', TPU: 'tpu' };
/** A print material of the lists (or a built-in one) → the slicer profile it is sliced with; null = not a filament. */
export const slicerMaterial = (m) => (m?.kind === 'resin' ? null : SLICER_OF[m?.kind] || (BUILT_IN.some((b) => b.id === m?.id) ? m.id : 'pla'));

const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;

export function assemblyEntries(asm, { buildPart }) {
  const pr = asm.print || {};
  return PL.printParts(asm, { buildPart }).map((e) => {
    const cfg = pr.parts?.[e.key] || {};
    return { key: e.key, name: e.name, count: e.count, color: e.color || null, mesh: e.mesh?.indices?.length ? e.mesh : null, material: cfg.material || null, down: cfg.down || asm.parts[e.key]?.part?.print?.down || null, turns: cfg.turns || 0, skip: !!cfg.skip };
  });
}

/** The same shape at another place: every corner measured from the mesh's own lowest corner, and the volume. */
function shapeSig(mesh) {
  const P = mesh.positions, lo = [Infinity, Infinity, Infinity];
  for (let i = 0; i < P.length; i++) if (P[i] < lo[i % 3]) lo[i % 3] = P[i];
  const at = new Set();
  for (let i = 0; i < P.length; i += 3) at.add(Math.round((P[i] - lo[0]) * 100) + ',' + Math.round((P[i + 1] - lo[1]) * 100) + ',' + Math.round((P[i + 2] - lo[2]) * 100));
  return Math.round(PL.meshVolumeOf(mesh)) + '|' + [...at].sort().join(';');
}

/** 0.15 MW.798: the print material a body's own material names ("PLA", "ABS (black)"…), of `lists` or the built-in ones; steel and the like name none. */
export function filamentNamed(name, lists = []) {
  const n = String(name || '').toLowerCase();
  return n ? [...lists, ...BUILT_IN].find((m) => { const x = m.name.toLowerCase(); return n === x || n.startsWith(x + ' ') || n.startsWith(x + ','); }) || null : null;
}

export function bodyEntries(bodies, choice = null) {
  const by = new Map(), out = [];
  for (const b of bodies) {
    const own = choice?.bodies?.[b.id] || b.material || null, mesh = b.mesh?.indices?.length ? b.mesh : null;
    const sig = mesh ? (own?.name || '') + '|' + shapeSig(mesh) : 'none|' + b.id;
    let e = by.get(sig);
    if (!e) { e = { key: String(b.id), name: b.name, count: 0, color: b.color || null, mesh, material: own, down: null, turns: 0, skip: false }; by.set(sig, e); out.push(e); }
    e.count++;
  }
  return out;
}

export function lay(entry, printer) {
  const down = entry.down || PL.suggestDown(entry.mesh).down;
  const round = printer.shape === 'round', bed = [printer.bed[0], round ? printer.bed[0] : printer.bed[1], printer.bed[2]];
  let mesh = PL.orientMesh(entry.mesh, PL.downRot(down, entry.turns));
  let box = PL.boxOf(mesh);
  const fits = fitsBed([box.w, box.d, box.h], printer);
  // a rectangular bed takes it the other way round when it only fits so
  if (fits && !round && !(box.w <= bed[0] + 1e-6 && box.d <= bed[1] + 1e-6)) { mesh = PL.orientMesh(entry.mesh, PL.downRot(down, entry.turns + 1)); box = PL.boxOf(mesh); }
  const size = [box.w, box.d, box.h];
  let tris = null;
  if (fits) {
    const P = mesh.positions, I = mesh.indices, dx = (bed[0] - box.w) / 2, dy = (bed[1] - box.d) / 2;
    const at = (i) => [P[i * 3] + dx, P[i * 3 + 1] + dy, P[i * 3 + 2]];
    tris = [];
    for (let k = 0; k < I.length; k += 3) tris.push([at(I[k]), at(I[k + 1]), at(I[k + 2])]);
  }
  return { mesh, size, fits, tris, bed };
}

/** Grams from the filament's length and the material's own density; cost from its price per kg (none = no cost). */
export function figure(result, job, material) {
  const volume = result.stats.filament * Math.PI * (job.filament / 2) ** 2;   // mm³
  const grams = r1(volume * material.density * 1e-6);
  return { seconds: Math.round(result.stats.seconds), grams, cost: material.price > 0 ? r2(grams / 1000 * material.price) : null };
}

const aborted = () => new DOMException('aborted', 'AbortError');

/**
 * slice(tris, job, { onProgress, signal }) → Promise<{ result, job }> (the 3D Print add-on's). settings = { quality, infill, supports }.
 * A row's status: 'ok' | 'too_big' | 'skipped' (unticked in Parts for printing) | 'failed' with `why`.
 */
export async function workOut(entries, { printer, material, settings, slice, onStep, signal }) {
  const rows = [];
  for (let n = 0; n < entries.length; n++) {
    if (signal?.aborted) throw aborted();
    const e = entries[n], mat = e.material || material;
    const row = { key: e.key, name: e.name, count: e.count, color: e.color, material: mat.name, ownMaterial: !!e.material, size: null, mesh: null, status: 'ok', why: null, seconds: null, grams: null, cost: null, overhang: false };
    rows.push(row);
    onStep?.({ i: n, n: entries.length, name: e.name, layer: 0, layers: 0 });
    await new Promise((r) => setTimeout(r, 0));   // the page draws between parts
    if (!e.mesh) { row.status = 'failed'; row.why = 'nomesh'; continue; }
    const laid = lay(e, printer);
    row.size = laid.size; row.mesh = laid.mesh;
    if (e.skip) { row.status = 'skipped'; continue; }
    if (!laid.fits) { row.status = 'too_big'; continue; }
    const profile = slicerMaterial(mat);
    if (!profile) { row.status = 'failed'; row.why = 'resin'; continue; }
    const job = { material: profile, bed: laid.bed, quality: settings.quality, infill: settings.infill, supports: !!settings.supports };
    if (printer.id) job.printer = printer.id;
    if (printer.nozzle) job.nozzle = printer.nozzle;
    try {
      const got = await slice(laid.tris, job, { signal, onProgress: (p) => onStep?.({ i: n, n: entries.length, name: e.name, layer: p.layer, layers: p.layers }) });
      const res = got.result;
      // a shell the slicer had to leave out means the time would be short of the part
      if (!res?.ok || !res.stats) { row.status = 'failed'; row.why = ['open', 'bed', 'empty'].includes(res?.error) ? res.error : 'slicer'; }
      else if (res.warnings?.some((w) => w.kind === 'skipped')) { row.status = 'failed'; row.why = 'open'; }
      else { Object.assign(row, figure(res, got.job, mat)); row.overhang = !!res.warnings?.some((w) => w.kind === 'overhang'); }
    } catch (err) {
      if (err?.name === 'AbortError') throw err;
      console.error(err);
      row.status = 'failed'; row.why = 'slicer';
    }
  }
  return rows;
}

export function totals(rows) {
  const s = { seconds: 0, grams: 0, cost: null, costMissing: 0, parts: 0, copies: 0, left: [] };
  for (const r of rows) {
    if (r.status !== 'ok') { s.left.push(r); continue; }
    s.parts++; s.copies += r.count;
    s.seconds += r.seconds * r.count;
    s.grams += r.grams * r.count;
    if (r.cost === null) s.costMissing++; else s.cost = (s.cost || 0) + r.cost * r.count;
  }
  s.grams = r1(s.grams);
  if (s.cost !== null) s.cost = r2(s.cost);
  return s;
}

export function clock(seconds) {
  const s = Math.round(seconds), pad = (v) => String(v).padStart(2, '0');
  return Math.floor(s / 3600) + ':' + pad(Math.floor(s / 60) % 60) + ':' + pad(s % 60);
}

// a cell a spreadsheet would read as a formula is written as text
const cell = (v) => {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

/** The lines are the same texts the table shows. A leading byte-order mark for Excel. */
export function csvText(lines) {
  return '﻿' + lines.map((l) => l.map(cell).join(',')).join('\r\n') + '\r\n';
}

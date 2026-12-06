/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-slow.js — 0.13 MW.119: "What makes it slow?" for an assembly (DOM-free, no three.js; Node-tested in test-asm-slow.mjs).
 * A report over numbers the app already holds: the build time of each part (measured in rebuildAsm(), kept on the build result
 * as `ms`), the triangles of each build once the copies are counted, and the time the joints took to place. Nothing in the
 * assembly is changed.
 *
 *   slowReport(asm, builds, { placeMs, lightweight, problems }) → { rows, totals, advice }
 *       asm      = the assembly (parts by id, each with its `part` source; instances; patterns)
 *       builds   = Map part id → build result ({ ms, mesh, stats }; the default kernel and the exact kernel both give mesh + stats)
 *       problems = the placing problems (ST.asmPlace.problems; the ones marked `free` are not counted)
 *   row    = { id, name, features, buildMs, trisEach, copies, trisAll, imported, shareBuild, shareTris, heavy }
 *            (a figure that cannot be read is null: shown as a dash, never 0; a share is null when its total is unknown)
 *   totals = { parts, copies, triangles, buildMs, placeMs }
 *   advice = [{ code, part?: id, values }]     fixed rules, thresholds below (stated in the help)
 *   table(report, words) → [[text …]] the heading row, one row per part, the totals row (the screen, Copy and the CSV all use it)
 *   csv(report, words) → text
 *
 * A sub-assembly is not a row of its own: the parts inside it are listed like any others and its members count as copies.
 */

// The thresholds of the advice rules (also in the help topic).
export const TRIS_SHARE = 0.30;        // many-tris-many-copies: share of all triangles ...
export const COPIES_MANY = 10;         // ... and more copies than this (also detail-in-copies)
export const BUILD_SHARE = 0.40;       // slow-build: share of all build time ...
export const BUILD_MS = 200;           // ... and more milliseconds than this
export const LOOSE_COPIES = 20;        // loose-copies: more copies than this, none held by a component pattern
export const LIGHT_TRIS = 200000;      // lightweight-off: more triangles in all than this with Lightweight display off
export const HEAVY_ROWS = 3;           // the rows marked heavy
export const MAX_TABLE_ROWS = 300;     // rows the screen lists (the CSV has all)
/** Feature types that put detail into a part (read from part.features[].type). */
export const DETAIL_TYPES = ['fillet', 'chamfer', 'thread', 'lpattern', 'cpattern', 'pathpattern'];

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Triangles of one build: the count the kernel recorded, else the mesh, else null. */
export function trisOf(b) {
  if (!b) return null;
  const s = num(b.stats?.tris);
  if (s !== null) return s;
  const n = b.mesh?.indices?.length;
  return Number.isFinite(n) ? Math.floor(n / 3) : null;
}

const pieces = (values) => values.filter((v) => v !== null);
const sum = (values) => pieces(values).reduce((s, v) => s + v, 0);
const share = (v, total) => (v === null || total === null || !(total > 0) ? null : v / total);
/** The figure rows are sorted by and heavy is decided on. */
const weight = (r) => Math.max(r.shareBuild ?? 0, r.shareTris ?? 0);

export function slowReport(asm, builds, { placeMs = null, lightweight = false, problems = [] } = {}) {
  const parts = asm?.parts || {}, insts = asm?.instances || [];
  const pats = asm?.patterns || [];
  const held = new Set(pats.flatMap((p) => [p.source, ...(p.copies || [])]));   // an instance in a pattern: its source or one of its copies
  const rows = [], loose = new Map();
  for (const [id, p] of Object.entries(parts)) {
    const mine = insts.filter((i) => i.part === id), b = builds?.get?.(id) || null;
    const feats = p.part?.features || [];
    const each = trisOf(b), ms = num(b?.ms);
    rows.push({
      id, name: p.name || id, features: feats.length, buildMs: ms, trisEach: each, copies: mine.length,
      trisAll: each === null ? null : each * mine.length, imported: feats.some((f) => f.type === 'import'),
      shareBuild: null, shareTris: null, heavy: false,
    });
    loose.set(id, mine.length > 0 && !mine.some((i) => i.pat || held.has(i.id)));
  }
  const total = { copies: insts.length, tris: rows.some((r) => r.trisAll !== null) ? sum(rows.map((r) => r.trisAll)) : null, build: rows.some((r) => r.buildMs !== null) ? sum(rows.map((r) => r.buildMs)) : null };
  for (const r of rows) { r.shareBuild = share(r.buildMs, total.build); r.shareTris = share(r.trisAll, total.tris); }
  rows.sort((a, b) => weight(b) - weight(a) || String(a.name).localeCompare(String(b.name)));
  rows.slice(0, HEAVY_ROWS).forEach((r) => { r.heavy = true; });
  const totals = { parts: rows.length, copies: total.copies, triangles: total.tris, buildMs: total.build, placeMs: num(placeMs) };

  const advice = [];
  for (const r of rows) {
    if (r.shareTris !== null && r.shareTris > TRIS_SHARE && r.copies > COPIES_MANY) advice.push({ code: 'many-tris-many-copies', part: r.id, values: { name: r.name, pct: pct(r.shareTris), copies: r.copies } });
    if (r.shareBuild !== null && r.shareBuild > BUILD_SHARE && r.buildMs > BUILD_MS) advice.push({ code: 'slow-build', part: r.id, values: { name: r.name, pct: pct(r.shareBuild), ms: Math.round(r.buildMs) } });
    if (r.copies > COPIES_MANY) {
      const kinds = [...new Set((parts[r.id].part?.features || []).map((f) => f.type).filter((k) => DETAIL_TYPES.includes(k)))];
      if (kinds.length) advice.push({ code: 'detail-in-copies', part: r.id, values: { name: r.name, copies: r.copies, kinds: kinds.join(', ') } });
    }
    if (r.copies > LOOSE_COPIES && loose.get(r.id)) advice.push({ code: 'loose-copies', part: r.id, values: { name: r.name, copies: r.copies } });
  }
  const open = (problems || []).filter((x) => x && !x.free).length;
  if (open) advice.push({ code: 'joints-open', values: { n: open } });
  if (totals.triangles !== null && totals.triangles > LIGHT_TRIS && !lightweight) advice.push({ code: 'lightweight-off', values: { tris: totals.triangles } });
  if (!advice.length) advice.push({ code: 'nothing', values: {} });
  return { rows, totals, advice };
}

/** A share as a percent with one place (0.4321 → 43.2). */
export const pct = (s) => Math.round(s * 1000) / 10;
const ms1 = (v) => Math.round(v * 10) / 10;

/** The text of the table: words = { head: [7 column names], total, dash }. Numbers are plain (no thousands marks) so Copy and CSV read back. */
export function table(report, words) {
  const dash = words.dash ?? '-', f = (v, fmt = String) => (v === null || v === undefined ? dash : fmt(v));
  const out = [words.head.slice()];
  for (const r of report.rows) out.push([r.name, String(r.features), f(r.buildMs, (v) => String(ms1(v))), f(r.trisEach), String(r.copies), f(r.trisAll), r.shareBuild === null && r.shareTris === null ? dash : pct(weight(r)) + ' %']);
  const T = report.totals;
  out.push([words.total, '', f(T.buildMs, (v) => String(ms1(v))), '', String(T.copies), f(T.triangles), '']);
  return out;
}

const quote = (s) => (/[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s);
export const csv = (report, words) => table(report, words).map((r) => r.map(quote).join(',')).join('\n') + '\n';

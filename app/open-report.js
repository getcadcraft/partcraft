/* SPDX-License-Identifier: Apache-2.0 */
/**
 * open-report.js — one report for every file opened from another program (MW.391; DOM-free).
 *
 *   newReport({ format, version, name, size, unit }) → report
 *   addItem(report, level, code, text, where)   level: 'error' | 'warning' | 'note'; text from a file is cut and stripped
 *   fromNotes(report, notes, t)                 maps a reader's notes [{ key, vars }] into items (none removed)
 *   checkMesh(report, { positions, indices }, { unit, statedBox })   closed / open bodies, open edges, flipped faces, box
 *   reportText(report) / reportJson(report)     plain text and JSON forms
 *   hasProblems(report) → { errors, warnings }
 *
 * Shape: { format, version, name, size, counts: {bodies, faces, ...}, items: [{ level, code, text, where }],
 *          check: { closed, open, openEdges, flipped, box: [x,y,z]|null } }
 */
import { t, has } from './i18n.js';
import { BIG_MM } from './open-levels.js';
export const LEVELS = ['error', 'warning', 'note'];
export const MAX_TEXT = 300, MAX_ITEMS = 500;

const clean = (s, n = MAX_TEXT) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

export function newReport({ format = '', version = '', name = '', size = 0, unit = null } = {}) {
  return { format: clean(format, 40), version: clean(version, 60), name: clean(name, 200), size: Number.isFinite(size) && size >= 0 ? size : 0, unit: unit ? clean(unit, 10) : null,
    level: '', tested: '', counts: {}, items: [], check: { closed: 0, open: 0, openEdges: 0, flipped: 0, box: null } };
}

export function addItem(r, level, code, text, where = null) {
  if (!LEVELS.includes(level)) level = 'note';
  if (r.items.length >= MAX_ITEMS) return r;
  const it = { level, code: clean(code, 80), text: clean(text) };
  if (where && typeof where === 'object') it.where = { x: +where.x || 0, y: +where.y || 0, z: +where.z || 0 };
  r.items.push(it);
  return r;
}

export function setCount(r, key, n) { r.counts[clean(key, 40)] = Number.isFinite(n) ? n : 0; return r; }

/** The support level line of a report that has one (open-levels.js). */
export const levelText = (r, tr) => tr('openreport.level_line', { level: tr('open.level.' + r.level), tested: tr('open.tested.' + r.tested), means: tr('open.tested.means.' + r.tested) });

/** A count as words: "faces 12". A key with no word stays as it is (the JSON keeps the keys). */
export const countText = ([k, v]) => `${has('openreport.count.' + k) ? t('openreport.count.' + k) : k} ${v}`;

/** The report of a reader that gives its findings as sentences (designs, drawings, boards): every list is kept as items.
 *  meta: newReport's argument; closed: bodies that were read closed; noCheck: there is no solid body to check (a sketch). */
export function reportFromLists(meta, { counts = {}, errors = [], warnings = [], notes = [], closed = 0, noCheck = false, code = 'reader' } = {}) {
  const r = newReport(meta);
  for (const [k, v] of Object.entries(counts)) if (v > 0) setCount(r, k, v);
  for (const x of errors) addItem(r, 'error', code + '.error', x);
  for (const x of warnings) addItem(r, 'warning', code + '.left_out', x);
  for (const x of notes) addItem(r, 'note', code + '.note', x);
  r.check.closed = closed;
  if (noCheck) r.check.none = true;
  return r;
}

/** Reader notes become items; `t(key, vars)` gives the words (the language system), else the key stays as the text. */
export function fromNotes(r, notes, t = null) {
  for (const n of notes || []) {
    const key = n && n.key ? String(n.key) : '';
    if (!key) continue;
    const text = t ? t(key, n.vars || {}) : key;
    addItem(r, /\.err\./.test(key) ? 'error' : /skipped|curves|holes_left|open_edges|non_manifold/.test(key) ? 'warning' : 'note', key, text);
  }
  return r;
}

/** A reader that cannot list what it left out says so (once). */
export function noListNote(r, text) { return addItem(r, 'note', 'report.no_list', text || 'this reader does not list what it leaves out'); }

/** Closed or open (edges used once), flipped faces (an edge used twice in the same direction), box against the stated units. */
export function checkMesh(r, { positions, indices }, { unit = null, statedBox = null, t = null } = {}) {
  const tr = t || ((k, v) => `${k} ${JSON.stringify(v)}`);
  const nt = Math.floor(indices.length / 3), dir = new Map();
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) for (let k = 0; k < 3; k++) { const v = positions[i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  let flipped = 0;
  const key = (a, b) => a * 4294967296 + b;
  for (let f = 0; f < nt; f++) for (let e = 0; e < 3; e++) {
    const a = indices[f * 3 + e], b = indices[f * 3 + (e + 1) % 3], k = key(a, b);
    dir.set(k, (dir.get(k) || 0) + 1);
  }
  let openEdges = 0;
  for (const [k, n] of dir) {
    const a = Math.floor(k / 4294967296), b = k - a * 4294967296;
    if (n > 1) flipped += n - 1;
    else if (!dir.has(key(b, a))) openEdges++;
  }
  const open = openEdges > 0 ? 1 : 0;
  r.check = { closed: nt && !open ? 1 : 0, open, openEdges, flipped, box: nt ? [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]] : null };
  setCount(r, 'triangles', nt);
  if (open) {
    let where = null;
    for (const [k, n] of dir) { const a = Math.floor(k / 4294967296), b = k - a * 4294967296; if (n === 1 && !dir.has(key(b, a))) { where = { x: positions[a * 3], y: positions[a * 3 + 1], z: positions[a * 3 + 2] }; break; } }
    addItem(r, 'warning', 'check.open', tr('openreport.open', { bodies: 1, edges: openEdges }), where);
  }
  if (flipped) addItem(r, 'warning', 'check.flipped', tr('openreport.flipped', { n: flipped }));
  if (statedBox && r.check.box) {
    const big = Math.max(...r.check.box), want = Math.max(...statedBox);
    if (want > 0 && (big > want * 1.01 || big < want * 0.99)) addItem(r, 'warning', 'check.box', tr('openreport.box', { got: big, want }));
  }
  return r;
}

export function hasProblems(r) {
  let errors = 0, warnings = 0;
  for (const i of r.items) { if (i.level === 'error') errors++; else if (i.level === 'warning') warnings++; }
  return { errors, warnings };
}

export function reportText(r) {
  const p = hasProblems(r), L = [];
  L.push(t('openreport.txt.file', { head: `${r.format}${r.version ? ' ' + r.version : ''}`, name: r.name, size: r.size }));
  if (r.level) L.push(levelText(r, t));
  L.push(t('openreport.txt.counts', { list: Object.entries(r.counts).map(countText).join(', ') || t('openreport.txt.none') }));
  const check = r.check.none ? t('openreport.check.none') : t('openreport.txt.check', { closed: r.check.closed, open: r.check.open, edges: r.check.openEdges, flipped: r.check.flipped });
  L.push(r.check.box ? t('openreport.txt.check_box', { check, size: r.check.box.map((v) => +v.toPrecision(6)).join(' x '), unit: r.unit ? ' ' + r.unit : '' }) : check);
  L.push(t('openreport.txt.totals', { errors: p.errors, warnings: p.warnings }));
  for (const i of r.items) L.push(`${t('openreport.level.' + i.level)}: ${i.text}${i.where ? ` @ ${i.where.x}, ${i.where.y}, ${i.where.z}` : ''}`);
  return L.join('\n') + '\n';
}
export const reportJson = (r) => JSON.stringify(r, null, 2);

/** A report read back from a part file: shape checked, strings cut. */
export function readReportObject(o) {
  if (!o || typeof o !== 'object') return null;
  const r = newReport(o);
  if (['bodies', 'names', 'colors'].includes(o.level) && ['good', 'partial', 'early'].includes(o.tested)) { r.level = o.level; r.tested = o.tested; }
  for (const [k, v] of Object.entries(o.counts || {})) if (Number.isFinite(v)) r.counts[clean(k, 40)] = v;
  for (const i of Array.isArray(o.items) ? o.items : []) addItem(r, i.level, i.code, i.text, i.where);
  const c = o.check || {};
  r.check = { closed: +c.closed || 0, open: +c.open || 0, openEdges: +c.openEdges || 0, flipped: +c.flipped || 0, box: Array.isArray(c.box) && c.box.length === 3 && c.box.every(Number.isFinite) ? c.box.slice() : null };
  if (c.none === true) r.check.none = true;
  return r;
}

/** The report of one import from the numbers the readers and repairMesh already give (MW.391).
 *  read: the reader's answer ({ format, unit, notes, step?, threedm? }); lines: [{ key, vars }] (meshimport reportLines); rep: repairMesh's report;
 *  box: the repaired mesh's size [x,y,z] in file units; mmPerUnit: the unit's size in mm (null = the file states none);
 *  where: a point in the part's own space for the open edges (or null); t: the language system. */
export function reportFromImport({ name, size, read, lines = [], rep, box = null, mmPerUnit = null, where = null, extraTexts = [], t = null }) {
  const tr = t || ((k, v) => `${k} ${JSON.stringify(v || {})}`);
  const src = read.source || null;   // MW.949: a CAD file read through the conversion engine says its format, version and support level
  const fmt = String(read.format || '').toUpperCase();
  const st = read.step || null;
  const r = newReport({ format: src ? src.label : fmt, version: src ? src.version || tr('openreport.version_none') : st && st.schema && st.schema !== 'other' ? st.schema : '', name, size, unit: read.unit || null });
  if (src) { r.level = src.level; r.tested = src.tested; }
  setCount(r, 'bodies', st ? st.counts.solids : 1);
  if (st) setCount(r, 'faces', st.counts.faces);
  if (read.threedm) setCount(r, 'objects', read.threedm.objects);
  setCount(r, 'triangles', rep.triangles); setCount(r, 'vertices', rep.vertices);
  if (rep.shells > 1) setCount(r, 'shells', rep.shells);
  if (st && st.counts.coloured) setCount(r, 'colors', st.counts.coloured);
  fromNotes(r, lines, t);
  for (const x of src?.warnings || []) addItem(r, 'warning', 'reader.missing', x);
  for (const x of extraTexts) if (!src?.warnings?.includes(x) && x !== src?.line) addItem(r, 'note', 'reader.note', x);
  const before = rep.openBefore || 0, edges = before || rep.openEdges || 0;
  r.check = { closed: rep.closed && !before ? 1 : 0, open: edges ? 1 : 0, openEdges: edges, flipped: rep.flipped || 0, box: box ? box.slice(0, 3) : null };
  if (edges) addItem(r, 'warning', 'check.open', tr('openreport.open', { bodies: 1, edges }), where);
  if (rep.nonManifold) addItem(r, 'warning', 'check.nonmanifold', tr('openreport.nonmanifold', { n: rep.nonManifold }));
  if (box && mmPerUnit) {
    const big = Math.max(...box) * mmPerUnit;
    if (src && big > BIG_MM) addItem(r, 'warning', 'check.unit', tr('openreport.big', { size: +(big / 1000).toPrecision(3) }));
    else if (big > 0 && (big < 0.01 || big > 1e5)) addItem(r, 'warning', 'check.box', tr('openreport.size', { size: +big.toPrecision(4), unit: r.unit || 'mm' }));
  }
  if (!read.unit && !st) addItem(r, 'note', 'check.nounit', tr('openreport.nounit'));
  if (!src && !['STL', 'OBJ', '3MF', 'STEP', 'STP', 'NASTRAN'].includes(fmt)) noListNote(r, tr('openreport.nolist'));
  return r;
}

/** MW.1210: the report of an IGES or STEP file read with exact surfaces (convert/exact.js): the faces that came in, the count left out, and the line that says so.
 *  r: exactFromEngine's answer; lines: [{ text }] one per kind left out; t: the language system. */
export function reportFromExact({ name, size, format, r, lines = [], t: tr }) {
  const left = (r.left || []).reduce((n, x) => n + x.n, 0);
  const rep = newReport({ format, name, size, unit: 'mm' });
  setCount(rep, 'bodies', r.solids); setCount(rep, 'faces', r.faces);
  addItem(rep, left ? 'warning' : 'note', 'exact.read', tr('openreport.exact_line', { n: r.faces, m: left }));
  for (const x of lines) addItem(rep, 'warning', 'exact.left_out', x);
  rep.check = { closed: r.solids, open: 0, openEdges: 0, flipped: 0, box: null };
  return rep;
}

/** A DXF read as a sketch (the dialog and the command line): what came in (`rep` of importSketch), what was skipped, the layers left off.
 *  info: describeDxf's answer; off: [{ name, count }] layers not brought in; unit: the unit picked, or 'auto'; t: the language system. */
export function reportFromDxf({ format = 'DXF', name, size, info, rep, off = [], unit = 'auto', t: tr }) {
  const m = rep.made, skipped = Object.entries(rep.skipped);
  return reportFromLists({ format, version: info.version || '', name, size, unit: unit === 'auto' ? info.unit.key || null : unit }, {
    counts: { sketches: 1, lines: m.line, arcs: m.arc, circles: m.circle, splines: m.spline, points: m.point },
    warnings: skipped.length ? [tr('dxf.sk.skipped', { what: skipped.map(([k, n]) => n + ' ' + k).join(', ') })] : [],
    notes: [...off.map((l) => tr('openreport.layer_off', { name: l.name, n: l.count })), ...rep.notes.map((n) => tr(n.key, { ...n.vars, dev: n.vars.dev !== undefined ? n.vars.dev.toPrecision(2) : '' })),
      ...(rep.ready ? [] : [tr('dxf.sk.loops_open', { n: rep.open.length })]), ...(unit === 'auto' && !info.unit.key ? [tr('openreport.nounit')] : [])], noCheck: true });
}

/** A small cross at a point, as line segments [x1,y1,z1,x2,y2,z2] (the window's "show me"). */
export function markerSegments(p, r) {
  const h = r > 0 ? r : 1;
  return [[p.x - h, p.y, p.z, p.x + h, p.y, p.z], [p.x, p.y - h, p.z, p.x, p.y + h, p.z], [p.x, p.y, p.z - h, p.x, p.y, p.z + h]];
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sldprt-part.js — a .sldprt as a PartCraft part, a .sldasm as a PartCraft assembly (0.12 ORS4.17; DOM-free, mesh kernel).
 *
 *   readSwBytes(bytes) → the document (sldprt/read.js)
 *   planPart(doc, { M, name, progress }) → Promise<{ part, report }>
 *   planAssembly(doc, { M, name, files: Map(lower-case file name → bytes), progress }) → Promise<{ assembly | null, report }>
 *
 * The geometry in these files is exact boundary data. PartCraft reads it, turns every face into triangles with its own
 * code, and keeps each body that closes as a body from a mesh (an `import` feature): faceted, not exact, with the true
 * flat and round surfaces kept beside the triangles. The feature list the file stores and its sketches are kept with the
 * part to read (history-imported.js); which faces and edges a feature used is not read, so no history is rebuilt.
 * An assembly file names its part files; it holds their places, not their shapes, so the part files are read beside it.
 * Mates are not read. Everything that does not come is listed (codes `ccsw.*` with their values; the app words them).
 */
import * as P from './part.js';
import * as K from './kernel.js';
import * as MI from './meshimport.js';
import * as A from './assembly.js';
import { t } from './i18n.js';
import { fromSldprt } from './history-imported.js';
import { listCallouts } from './part-pmi.js';
import { openSw, xtBodies, compose, SwError, LIMITS } from './sldprt/read.js';

export const MAX_BODIES = 100;
export const MAX_PARTS = 200;                // an assembly file of PartCraft holds up to this many different parts
export const MAX_PLACED = 2000;
const TIME_PER_PART_MS = 90000;
const TIME_PER_ASSEMBLY_MS = 240000;
/** In an assembly a body's note names its part file too. */
const NAMED_IN = { 'ccsw.note.faces_filled': 'ccsw.note.faces_filled_in', 'ccsw.note.gaps_closed': 'ccsw.note.gaps_closed_in' };

export const readSwBytes = (bytes) => openSw(bytes);

const nameOf = (s) => String(s).replace(/[\u0000-\u001f]/g, '').slice(0, 60);
export const stem = (s) => String(s).replace(/\.(sldprt|sldasm)$/i, '').replace(/[\u0000-\u001f]/g, '').slice(0, 120) || 'Part';
const dedupe = (list) => { const seen = new Set(); return list.filter((n) => { const k = n.key + JSON.stringify(n.vars); if (seen.has(k)) return false; seen.add(k); return true; }); };

/** What the file says about itself, for the report. */
export const aboutFile = (doc) => ({
  format: doc.format, saved: doc.saved, layout: doc.layout,
  config: doc.configs.find((c) => c.id === doc.config)?.name || null, configs: doc.configs.length,
});

/** The bodies of one configuration of a part as closed meshes, with what did not come. */
export async function partBodies(doc, { config = null, deadline = Date.now() + TIME_PER_PART_MS } = {}) {
  const geo = await doc.geometry(config);
  if (!geo) throw new SwError('ccsw.err.no_geometry', {});
  const rows = [], notes = [], bodies = [], codes = new Set();
  let wires = 0, tol = 0;
  for (const xt of geo.models) {
    const t = xtBodies(xt, { deadline });
    tol = Math.max(tol, t.tol);
    for (const code of t.notes.keys()) codes.add(code);
    for (const b of t.bodies) if (b.faces > 0) bodies.push(b); else wires++;
  }
  if (!bodies.length) throw new SwError('ccsw.err.no_geometry', {});
  if (geo.source === 'features') notes.push({ key: 'ccsw.note.from_features', vars: {} });
  if (bodies.length > MAX_BODIES) notes.push({ key: 'ccsw.note.too_many_bodies', vars: { max: MAX_BODIES, n: bodies.length } });
  let n = 0, triangles = 0;
  for (const b of bodies.slice(0, MAX_BODIES)) {
    const row = { n: ++n, kind: b.kind, faces: b.faces, unread: b.failed, unreadKinds: b.failedKinds, triangles: 0, how: 'none', why: null, mesh: null };
    rows.push(row);
    if (!b.indices.length) { row.why = { key: 'ccsw.why.faces_unread', vars: { n: b.faces } }; continue; }
    const fixed = MI.repairMesh(MI.meshFromStep({ solids: [b], notes: [] }));
    if (!fixed.report.closed) {
      row.why = { key: b.kind === 'sheet' ? 'ccsw.why.surface_only' : 'ccsw.why.open', vars: { n: fixed.report.openEdges + fixed.report.nonManifold, faces: b.failed } };
      continue;
    }
    // the repair fills flat holes: never to make a solid of a surface, or of a body with much of it unread
    if (b.kind !== 'solid' && fixed.report.holesFilled) { row.why = { key: 'ccsw.why.surface_only', vars: { n: fixed.report.holesFilled } }; continue; }
    if (b.failed > Math.max(2, b.faces * 0.05)) { row.why = { key: 'ccsw.why.too_much_unread', vars: { n: b.failed, faces: b.faces } }; continue; }
    row.mesh = fixed; row.how = 'shape'; row.triangles = fixed.report.triangles;
    triangles += row.triangles;
    if (triangles > MI.MAX_TRIS) throw new SwError('ccsw.err.too_many_triangles', { max: MI.MAX_TRIS });
    if (b.failed) notes.push({ key: 'ccsw.note.faces_filled', vars: { body: n, n: b.failed } });
    else if (fixed.report.holesFilled || fixed.report.gapsClosed) notes.push({ key: 'ccsw.note.gaps_closed', vars: { body: n } });
  }
  if (codes.has('step.face_coarse')) notes.push({ key: 'ccsw.note.coarse', vars: {} });
  if (codes.has('ccsw.note.curve_chord') || codes.has('ccsw.note.edge_no_curve')) notes.push({ key: 'ccsw.note.curve_chord', vars: {} });
  if (wires) notes.push({ key: 'ccsw.note.wires', vars: { n: wires } });
  return { rows, notes, tol, config: doc.config, source: geo.source };
}

function addBodies(part, rows, label) {
  const added = [];
  const kept = rows.filter((r) => r.how === 'shape');
  for (const row of kept) {
    const f = P.addFeature(part, 'import', { file: label, mesh: MI.encodeMesh(row.mesh), units: 'mm', up: 'y', op: 'add', report: row.mesh.report });
    f.name = nameOf(label + (kept.length > 1 ? ' ' + row.n : ''));
    added.push({ id: f.id, row });
  }
  return added;
}

/** Builds the part as PartCraft would on opening it; a body the kernel refuses is taken out and said. */
function checkBuild(part, added, M, left, label) {
  P.readPart(P.toJSON(part));
  for (let guard = 0; guard <= added.length; guard++) {
    const regen = K.regenerate(part, M, { checkpoints: false });
    const bad = part.features.find((f) => { const r = regen.results.get(f.id); return r && r.status !== 'ok'; });
    if (!bad) return regen;
    const at = added.find((a) => a.id === bad.id);
    const message = regen.results.get(bad.id).message || regen.results.get(bad.id).status;
    P.deleteFeatures(part, [bad.id]);
    if (at) { at.row.how = 'none'; at.row.why = { key: 'ccsw.why.kernel', vars: { message } }; }
    left.push({ name: label, why: { key: 'ccsw.why.kernel', vars: { message } } });
  }
  return null;
}

const bare = (rows) => rows.map(({ mesh, ...r }) => r);

export async function planPart(doc, { M, name = '', progress = null } = {}) {
  if (!M) throw new SwError('ccsw.err.no_kernel', {});
  if (doc.kind !== 'part') throw new SwError('ccsw.err.not_a_part', {});
  await progress?.(name);
  const label = stem(name);
  const got = await partBodies(doc);
  const part = P.newPart();
  part.name = label;
  const left = [];
  const added = addBodies(part, got.rows, label);
  const regen = checkBuild(part, added, M, left, label);
  if (!part.features.length) {
    const first = got.rows.find((r) => r.why);
    throw new SwError('ccsw.err.nothing', { why: first ? first.why : null });
  }
  const notes = got.notes;
  // the history the file stores, kept with the part to read; its sketches from the same configuration as the shapes
  let stored = null;
  try { stored = await doc.sketches(got.config); } catch (e) { if (!e?.code) throw e; }
  const history = fromSldprt(doc.features, stored);
  if (history.imported) part.imported = history.imported;
  let calls = null;   // MW.952: the tolerances and symbols the file stores
  try { calls = await doc.pmi?.(); } catch (e) { if (!e?.code) throw e; }
  const callN = listCallouts(part, calls);
  if (callN) notes.push({ key: 'pmi.sw.read', vars: { n: callN } });
  if (part.pmi?.left.length) notes.push({ key: 'pmi.left.line', vars: { list: part.pmi.left.map((x) => t('pmi.left.' + x.code, { n: x.n })).join('; ') } });
  const kept = got.rows.filter((r) => r.how === 'shape').length;
  if (regen?.stats && regen.stats.bodies < kept) notes.push({ key: 'ccsw.note.joined', vars: { n: kept, m: regen.stats.bodies } });
  if (doc.configs.length > 1) notes.push({ key: 'ccsw.note.configs', vars: { n: doc.configs.length, name: doc.configs.find((c) => c.id === got.config)?.name || String(got.config) } });
  return { part, report: { kind: 'part', file: aboutFile(doc), bodies: bare(got.rows), features: doc.features, sketches: history.rows, skipped: stored?.kinds || [], parts: [], missing: [], left, notes: dedupe(notes) } };
}

/** A component's matrix (rows; meters) as PartCraft's 16 numbers (column-major; millimeters). */
export const placeOf = (m) => [m[0], m[3], m[6], 0, m[1], m[4], m[7], 0, m[2], m[5], m[8], 0, m[9] * 1000, m[10] * 1000, m[11] * 1000, 1];

/** A rotation (no mirror, no scale): the only placement PartCraft's assembly holds. */
export function rigid(m) {
  const col = (k) => [m[k], m[3 + k], m[6 + k]];
  const [a, b, c] = [col(0), col(1), col(2)];
  const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const det = a[0] * (b[1] * c[2] - b[2] * c[1]) - b[0] * (a[1] * c[2] - a[2] * c[1]) + c[0] * (a[1] * b[2] - a[2] * b[1]);
  return Math.abs(dot(a, a) - 1) < 1e-6 && Math.abs(dot(b, b) - 1) < 1e-6 && Math.abs(dot(c, c) - 1) < 1e-6
    && Math.abs(dot(a, b)) < 1e-6 && Math.abs(dot(a, c)) < 1e-6 && Math.abs(dot(b, c)) < 1e-6 && det > 0;
}

export async function planAssembly(doc, { M, name = '', files = new Map(), progress = null } = {}) {
  if (!M) throw new SwError('ccsw.err.no_kernel', {});
  if (doc.kind !== 'assembly') throw new SwError('ccsw.err.not_an_assembly', {});
  const deadline = Date.now() + TIME_PER_ASSEMBLY_MS;
  const left = [], notes = [], missing = new Set();
  let suppressed = 0, hidden = 0, bytesRead = 0;

  // the leaves: a sub-assembly the top file does not look into is read from its own file, when that file is here
  const leaves = [];
  const opened = new Map();
  const walk = async (components, matrix, path, above) => {
    for (const c of components) {
      if (c.suppressed) { suppressed++; continue; }
      if (c.hidden) { hidden++; continue; }
      const at = c.matrix && matrix ? compose(matrix, c.matrix) : null;
      const where = [...path, ...c.path, c.name].join(' / ');
      if (!at) { left.push({ name: where, why: { key: 'ccsw.why.no_place', vars: {} } }); continue; }
      if (c.kind === 'assembly') {
        const key = c.file.toLowerCase();
        if (!files.has(key)) { missing.add(c.file); continue; }
        if (above.has(key) || above.size > 12) { left.push({ name: where, why: { key: 'ccsw.why.loop', vars: {} } }); continue; }
        try {
          if (!opened.has(key)) opened.set(key, await openSw(files.get(key)));
          const sub = opened.get(key);
          if (sub.kind !== 'assembly') { left.push({ name: where, why: { key: 'ccsw.err.not_an_assembly', vars: {} } }); continue; }
          await walk(sub.components, at, [...path, c.name], new Set([...above, key]));
        } catch (e) { if (!e?.code) throw e; left.push({ name: where, why: { key: e.code, vars: e.params || {} } }); }
        continue;
      }
      if (leaves.length >= MAX_PLACED) throw new SwError('ccsw.err.too_many_components', { max: MAX_PLACED });
      leaves.push({ ...c, matrix: at, where });
    }
  };
  await walk(doc.components, [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], [], new Set());

  const assembly = A.newAssembly(stem(name));
  const shapes = new Map();                  // file|configuration → { pid, part, row } | { why }
  const parts = [];
  let triangles = 0, placed = 0;
  for (const leaf of leaves) {
    const fileKey = leaf.file.toLowerCase();
    if (!files.has(fileKey)) { missing.add(leaf.file); continue; }
    const key = fileKey + '|' + leaf.config;
    let s = shapes.get(key);
    if (!s) {
      await progress?.(leaf.file);
      const row = { file: leaf.file, config: leaf.configName, bodies: 0, triangles: 0, placed: 0, why: null };
      parts.push(row);
      try {
        if (shapes.size >= MAX_PARTS) throw new SwError('ccsw.err.too_many_parts', { max: MAX_PARTS });
        if (Date.now() > deadline) throw new SwError('ccsw.err.too_slow', {});
        bytesRead += files.get(fileKey).length;
        if (bytesRead > LIMITS.file * 2) throw new SwError('ccsw.err.too_big', {});
        let sub = opened.get(fileKey);
        if (!sub) opened.set(fileKey, sub = await openSw(files.get(fileKey)));
        if (sub.kind !== 'part') throw new SwError('ccsw.err.not_a_part', {});
        const got = await partBodies(sub, { config: leaf.config, deadline: Math.min(deadline, Date.now() + TIME_PER_PART_MS) });
        // the file may no longer hold the configuration the assembly used: said, never passed over
        if (got.config !== leaf.config) notes.push({ key: 'ccsw.note.other_config', vars: { file: leaf.file, name: leaf.configName || String(leaf.config) } });
        const part = P.newPart();
        part.name = stem(leaf.file);
        const added = addBodies(part, got.rows, part.name);
        checkBuild(part, added, M, left, leaf.file);
        for (const r of got.rows) if (r.how === 'none') left.push({ name: leaf.file, why: r.why });
        for (const n of got.notes) notes.push({ key: NAMED_IN[n.key] || n.key, vars: { ...n.vars, file: leaf.file } });
        if (!part.features.length) throw new SwError('ccsw.err.nothing', {});
        row.bodies = part.features.length;
        row.triangles = got.rows.filter((r) => r.how === 'shape').reduce((a, r) => a + r.triangles, 0);
        s = { part, pid: null, row };
      } catch (e) {
        if (!e?.code) throw e;
        row.why = { key: e.code, vars: e.params || {} };
        s = { why: row.why, row };
      }
      shapes.set(key, s);
    }
    if (s.why) { left.push({ name: leaf.where, why: s.why }); continue; }
    if (!rigid(leaf.matrix)) { left.push({ name: leaf.where, why: { key: 'ccsw.why.not_rigid', vars: {} } }); continue; }
    triangles += s.row.triangles;
    if (triangles > MI.MAX_TRIS) throw new SwError('ccsw.err.too_many_triangles', { max: MI.MAX_TRIS });
    const inst = A.insertPart(assembly, s.part, { pid: s.pid, place: placeOf(leaf.matrix) });
    s.pid = inst.part;
    inst.name = leaf.name.slice(0, 80);
    s.row.placed++; placed++;
  }
  if (suppressed) notes.push({ key: 'ccsw.note.suppressed', vars: { n: suppressed } });
  if (hidden) notes.push({ key: 'ccsw.note.hidden', vars: { n: hidden } });
  if (placed) A.readAssembly(A.toJSON(assembly));       // it must open as an ordinary assembly file
  return {
    assembly: placed ? assembly : null,
    report: { kind: 'assembly', file: aboutFile(doc), bodies: [], features: doc.features, parts, missing: [...missing].sort(), placed, total: leaves.length, left, notes: dedupe(notes) },
  };
}

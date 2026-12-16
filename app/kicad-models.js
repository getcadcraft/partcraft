/* SPDX-License-Identifier: Apache-2.0 */
/**
 * kicad-models.js — the 3-D models of a board's parts, from files the person picks (0.15). DOM-free; test-kicad.mjs drives it in Node.
 * Our own design from the public file format: a footprint names a model by path; the path (and the variables in it) is never used, only the file
 * NAME, without its extension, matched against the picked files (a `.wrl` entry matches a `.step` / `.stp` of the same name). Picked files are
 * untrusted: size and count limits, read with the STEP reader PartCraft already has (step/read.js; the triangle reader, so the same on the default kernel
 * and with the Exact Solids add-on), each distinct file once, a copy placed per part.
 *
 *   modelKey(path)                       → the match key: file name, lower case, no extension
 *   matchModels(board, names)            → { rows: [{ ref, status: 'match' | 'none', key, name?, why? }] } (no file is read)
 *   loadModels(board, files, { thickness? }) → async { models: Map ref → { file, mesh, solids?, fcol? }, placed: [ref], boxes: [{ ref, why: { key, vars } }], notes: [{ key, vars }] }
 *     files = [{ name, size, bytes() }]
 */
import * as MI from './meshimport.js';
import { modelPoint } from './kicad.js';

export const MAX_FILE_BYTES = 20 * 1024 * 1024;     // one STEP file
export const MAX_TOTAL_BYTES = 100 * 1024 * 1024;   // all the STEP files read together
export const MAX_FILES = 2000;                       // names looked at in a folder
export const MAX_FILE_TRIS = 200000;                 // triangles in one model
export const MAX_TRIS = 500000;                      // triangles in all the copies placed
export const MAX_PLACED = 300;                       // parts built from a model

const baseName = (p) => String(p).split(/[\\/]/).pop();
export const modelKey = (p) => baseName(p).replace(/\.(step|stp|wrl|x3d|stpz)$/i, '').replace(/[\u0000-\u001f]/g, '').trim().toLowerCase();
const isStep = (n) => /\.(step|stp)$/i.test(n);
const isWrl = (n) => /\.(wrl|x3d)$/i.test(n);

/** For each part: the model block to use (the first one shown that has a matching STEP file) or why none. */
export function matchModels(board, names) {
  const step = new Map(), wrl = new Set();
  for (const n of names.slice(0, MAX_FILES)) {
    const k = modelKey(n);
    if (isStep(n) && !step.has(k)) step.set(k, n);
    else if (isWrl(n)) wrl.add(k);
  }
  const rows = board.parts.map((p) => {
    const shown = (p.models || []).filter((m) => !m.hidden);
    if (!shown.length) return { ref: p.ref, status: 'none', why: { key: 'kicad.models.why.none' } };
    for (const m of shown) { const k = modelKey(m.path); if (step.has(k)) return { ref: p.ref, status: 'match', key: k, name: step.get(k), model: m }; }
    const m = shown[0], k = modelKey(m.path), nm = baseName(m.path).slice(0, 80);
    return { ref: p.ref, status: 'none', why: wrl.has(k) ? { key: 'kicad.models.why.wrl_only', vars: { name: nm } } : { key: 'kicad.models.why.missing', vars: { name: nm } } };
  });
  return { rows };
}

/** Read the picked STEP files that the board's parts need (once each) and make a model per part. */
export async function loadModels(board, files, { thickness = board.thickness } = {}) {
  const byName = new Map(files.map((f) => [f.name, f]));
  const { rows } = matchModels(board, files.map((f) => f.name));
  const notes = [];
  if (files.length > MAX_FILES) notes.push({ key: 'kicad.models.note.many_files', vars: { n: MAX_FILES } });
  const cache = new Map();   // key → { mesh, styles } | { why }
  let total = 0, tris = 0, placedN = 0;
  const models = new Map(), placed = [], boxes = [];
  const partOf = new Map(board.parts.map((p) => [p.ref, p]));
  const readOne = async (row) => {
    if (cache.has(row.key)) return cache.get(row.key);
    const f = byName.get(row.name);
    let got;
    try {
      if (f.size > MAX_FILE_BYTES) got = { why: { key: 'kicad.models.why.big', vars: { name: row.name, mb: MAX_FILE_BYTES / 1048576 } } };
      else if (total + (f.size || 0) > MAX_TOTAL_BYTES) got = { why: { key: 'kicad.models.why.cap_bytes' } };
      else {
        const bytes = await f.bytes();
        total += bytes.length;
        if (bytes.length > MAX_FILE_BYTES) got = { why: { key: 'kicad.models.why.big', vars: { name: row.name, mb: MAX_FILE_BYTES / 1048576 } } };
        else if (!/^\s*ISO-10303-21;/.test(new TextDecoder('latin1').decode(bytes.subarray(0, 64)))) got = { why: { key: 'kicad.models.why.not_step', vars: { name: row.name } } };
        else {
          const read = MI.meshFromStep((await import('./step/read.js')).readStep(bytes));
          const fixed = MI.repairMesh({ positions: read.positions, indices: read.indices });
          if (!fixed.report.closed) got = { why: { key: 'kicad.models.why.open', vars: { name: row.name } } };
          else if (fixed.indices.length / 3 > MAX_FILE_TRIS) got = { why: { key: 'kicad.models.why.big_tris', vars: { name: row.name, n: MAX_FILE_TRIS } } };
          else {
            let styles = null;
            if (read.step) { styles = MI.stepColourRuns(read.step); if (styles && styles.solids[0].tris !== fixed.indices.length / 3) styles = null; }
            got = { positions: fixed.positions, indices: fixed.indices, styles, file: baseName(row.name).slice(0, 200) };
          }
        }
      }
    } catch (err) { got = { why: { key: 'kicad.models.why.unreadable', vars: { name: row.name, error: String(err && err.code ? err.code : err && err.message ? err.message : err).slice(0, 80) } } }; }
    cache.set(row.key, got);
    return got;
  };
  for (const row of rows) {
    if (row.status !== 'match') { boxes.push({ ref: row.ref, why: row.why }); continue; }
    const m = row.model, bad = m.scale.some((x) => !Number.isFinite(x) || x === 0);
    if (bad) { boxes.push({ ref: row.ref, why: { key: 'kicad.models.why.scale', vars: { name: row.name } } }); continue; }
    const got = await readOne(row);
    if (got.why) { boxes.push({ ref: row.ref, why: got.why }); continue; }
    const nt = got.indices.length / 3;
    if (placedN >= MAX_PLACED || tris + nt > MAX_TRIS) { boxes.push({ ref: row.ref, why: { key: 'kicad.models.why.cap' } }); if (!notes.some((n) => n.key === 'kicad.models.note.capped')) notes.push({ key: 'kicad.models.note.capped', vars: { parts: MAX_PLACED, tris: MAX_TRIS } }); continue; }
    const part = partOf.get(row.ref);
    const P = new Float64Array(got.positions.length);
    for (let i = 0; i < P.length; i += 3) { const q = modelPoint(part, m, thickness, [got.positions[i], got.positions[i + 1], got.positions[i + 2]]); P[i] = q[0]; P[i + 1] = q[1]; P[i + 2] = q[2]; }
    let I = got.indices;
    if (m.scale[0] * m.scale[1] * m.scale[2] < 0) { I = Uint32Array.from(got.indices); for (let k = 0; k < I.length; k += 3) { const x = I[k + 1]; I[k + 1] = I[k + 2]; I[k + 2] = x; } }   // a mirroring scale turns the triangles inside out
    models.set(row.ref, { file: got.file, mesh: MI.encodeMesh({ positions: P, indices: I }), ...(got.styles && I === got.indices ? { solids: got.styles.solids, fcol: got.styles.fcol } : {}) });
    placed.push(row.ref); placedN++; tris += nt;
  }
  return { models, placed, boxes, notes, files: cache.size };
}

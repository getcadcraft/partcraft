/* SPDX-License-Identifier: Apache-2.0 */
/**
 * kicad-models.js — the 3-D models of a board's parts, from files the person picks (0.15). DOM-free; test-kicad.mjs drives it in Node.
 * Our own design from the public file format: a footprint names a model by path; the path (and the variables in it) is never used, only the file
 * NAME, without its extension, matched against the picked files (a `.wrl` entry matches a `.step` / `.stp` of the same name). Picked files are
 * untrusted: size and count limits, read with the STEP reader PartCraft already has (step/read.js; the triangle reader, so the same on the default kernel
 * and with the Exact Solids add-on), each distinct file once, a copy placed per part.
 *
 *   modelKey(path)                       → the match key: file name, lower case, no extension
 *     resolve, missingKey (optional, kicad-project.js): where a part's model path leads in a whole project; rows and `how` then say 'path' or 'name'
 *   matchModels(board, names)            → { rows: [{ ref, status: 'match' | 'none', kind?: 'step' | 'vrml', key, name?, why? }] } (no file is read)
 *   loadModels(board, files, { thickness?, vrmlUnit? }) → async { models: Map ref → { file, mesh, solids?, fcol? }, placed: [ref], boxes: [{ ref, why: { key, vars } }], notes: [{ key, vars }] }
 *     files = [{ name, size, bytes() }]
 */
import * as MI from './meshimport.js';
import { modelPoint } from './kicad.js';
import { readVrml, readX3d } from './io/meshfmt/read-vrml.js';
import { mergeMeshes } from './io/meshfmt/core.js';

/* 0.16: a part with no STEP file takes the .wrl (then .x3d) file of the same name. A VRML file is read with the meshfmt reader (the same one ModelCraft uses):
 * only its raw numbers are used, times `vrmlUnit` millimeters per file unit (the reader's own unit and axis labels are not applied), then the same modelPoint
 * as a STEP model. It gives a display mesh (no exact solid). Inlines, textures and scripts are skipped and counted; an Inline is never fetched. */
export const VRML_UNITS = [2.54, 1, 25.4];   // mm per file unit offered: a tenth of an inch (the start value), a millimeter, an inch
export const SIZE_RATIO = 4;                  // a model box this many times larger or smaller than the part's own box gets a note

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
const isX3d = (n) => /\.x3d$/i.test(n);

/** For each part: the model block to use (the first one shown that has a matching STEP file) or why none. */
export function matchModels(board, names, { resolve = null, missingKey = 'kicad.models.why.missing' } = {}) {
  const step = new Map(), wrl = new Map(), x3d = new Map();
  for (const n of names.slice(0, MAX_FILES)) {
    const k = modelKey(n);
    if (isStep(n)) { if (!step.has(k)) step.set(k, n); }
    else if (isX3d(n)) { if (!x3d.has(k)) x3d.set(k, n); }
    else if (isWrl(n)) { if (!wrl.has(k)) wrl.set(k, n); }
  }
  const rows = board.parts.map((p) => {
    const shown = (p.models || []).filter((m) => !m.hidden);
    if (!shown.length) return { ref: p.ref, status: 'none', why: { key: 'kicad.models.why.none' } };
    for (const m of shown) {   // the STEP file when there is one, else the .wrl, else the .x3d, of that name
      const k = modelKey(m.path);
      if (resolve) {   // MW.1423: a whole project, matched by path
        const hit = resolve(m.path);
        if (hit) return { ref: p.ref, status: 'match', kind: isStep(hit.name) ? 'step' : 'vrml', key: k, name: hit.name, how: hit.how, model: m };
        continue;
      }
      if (step.has(k)) return { ref: p.ref, status: 'match', kind: 'step', key: k, name: step.get(k), model: m };
      const w = wrl.get(k) || x3d.get(k);
      if (w) return { ref: p.ref, status: 'match', kind: 'vrml', key: k, name: w, model: m };
    }
    const m = shown[0], nm = baseName(m.path).slice(0, 80);
    return { ref: p.ref, status: 'none', why: { key: missingKey, vars: { name: nm } } };
  });
  return { rows };
}

/** Read the picked STEP files that the board's parts need (once each) and make a model per part. */
export async function loadModels(board, files, { thickness = board.thickness, vrmlUnit = 2.54, resolve = null, missingKey, unplaced = false } = {}) {
  const byName = new Map(files.map((f) => [f.name, f]));
  const { rows } = matchModels(board, files.map((f) => f.name), { resolve, missingKey });
  const how = new Map();   // ref → 'path' | 'name' for a placed part of a project
  const notes = [];
  if (!resolve && files.length > MAX_FILES) notes.push({ key: 'kicad.models.note.many_files', vars: { n: MAX_FILES } });
  const cache = new Map();   // file → { positions, indices, styles } | { why }
  const unit = Number.isFinite(vrmlUnit) && vrmlUnit > 0 ? vrmlUnit : 2.54;
  let total = 0, tris = 0, placedN = 0;
  const models = new Map(), placed = [], boxes = [], byKind = { step: 0, vrml: 0 };
  const partOf = new Map(board.parts.map((p) => [p.ref, p]));
  const defs = new Map();   // MW.1644, unplaced: file and scale → the model as a part of an assembly: stored once, placed per reference
  const readVrmlModel = async (row, bytes) => {
    const name = baseName(row.name).slice(0, 200);
    let scene;
    try { scene = await (isX3d(row.name) ? readX3d(bytes) : readVrml(bytes)); } catch (err) { if (/no geometry/.test(String(err && err.message))) return { why: { key: 'kicad.models.why.no_faces', vars: { name } } }; return { why: { key: 'kicad.models.why.vrml_unreadable', vars: { name, error: String(err && err.message ? err.message : err).slice(0, 80) } } }; }
    const skipped = Object.values(scene.notes || {}).reduce((a, b) => a + b, 0) + (scene.points ? 1 : 0);
    if (skipped) notes.push({ key: 'kicad.models.note.vrml_skipped', vars: { name, n: skipped } });
    const meshes = scene.meshes.filter((m) => m && m.counts && m.counts.length);
    if (!meshes.length) return { why: { key: 'kicad.models.why.no_faces', vars: { name } } };
    let m = meshes.length > 1 ? mergeMeshes(meshes, name) : meshes[0];
    let nt = 0; for (const c of m.counts) nt += c - 2;
    if (nt > MAX_FILE_TRIS) return { why: { key: 'kicad.models.why.big_tris', vars: { name, n: MAX_FILE_TRIS } } };
    const P = new Float64Array(m.P.length); for (let i = 0; i < P.length; i++) P[i] = m.P[i] * unit;   // the file's own numbers, times millimeters per unit
    const I = new Uint32Array(nt * 3), hex = []; let q = 0, s = 0;
    for (let f = 0; f < m.counts.length; f++) {
      const n = m.counts[f];
      for (let k = 1; k + 1 < n; k++) {
        I[q * 3] = m.idx[s]; I[q * 3 + 1] = m.idx[s + k]; I[q * 3 + 2] = m.idx[s + k + 1]; q++;
        if (m.faceColors) hex.push(m.faceColors.subarray(f * 4, f * 4 + 3));
      }
      s += n;
    }
    const fixed = MI.repairMesh({ positions: P, indices: I });
    const lo3 = [Infinity, Infinity, Infinity], hi3 = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < fixed.positions.length; i += 3) for (let q = 0; q < 3; q++) { lo3[q] = Math.min(lo3[q], fixed.positions[i + q]); hi3[q] = Math.max(hi3[q], fixed.positions[i + q]); }
    if (!fixed.report.closed || !fixed.indices.length || hi3.some((h, q) => !(h - lo3[q] > 1e-9))) return { why: { key: 'kicad.models.why.open', vars: { name } } };   // an open surface, or a flat one a hole-filling would close into nothing
    if (fixed.indices.length / 3 > MAX_FILE_TRIS) return { why: { key: 'kicad.models.why.big_tris', vars: { name, n: MAX_FILE_TRIS } } };
    let styles = null;
    if (hex.length) {
      if (fixed.indices.length / 3 === hex.length) {
        const pal = [], ix = new Map(), r = []; let last = -2, run = 0;
        for (const c of hex) {
          const h = '#' + [c[0], c[1], c[2]].map((x) => Math.max(0, Math.min(255, Math.round(x * 255))).toString(16).padStart(2, '0')).join('');
          let i = ix.get(h); if (i === undefined) { i = pal.length; ix.set(h, i); pal.push(h); }
          if (i === last) run++; else { if (run) r.push(run, last); last = i; run = 1; }
        }
        if (run) r.push(run, last);
        if (pal.length <= 4096) styles = { solids: [{ name: '', tris: hex.length }], fcol: { p: pal, r } };
      } else notes.push({ key: 'kicad.models.note.vrml_nocolor', vars: { name } });   // the repair changed the triangles: the colors would not line up
    }
    // the size check: the model's box in the part's frame (X, Y) against the part's own box
    const bb = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < fixed.positions.length; i += 3) { bb[0] = Math.min(bb[0], fixed.positions[i]); bb[1] = Math.min(bb[1], fixed.positions[i + 1]); bb[2] = Math.max(bb[2], fixed.positions[i]); bb[3] = Math.max(bb[3], fixed.positions[i + 1]); }
    return { positions: fixed.positions, indices: fixed.indices, styles, file: name, dims: [bb[2] - bb[0], bb[3] - bb[1]] };
  };
  const sizeNote = (row, part, m, got) => {   // a note, never a refusal: the model is placed all the same
    if (row.kind !== 'vrml' || !got.dims || !part.size) return;
    const turn = Math.round(Math.abs(m.rotate[2]) / 90) % 2 === 1;
    let [w, h] = [Math.abs(got.dims[0] * m.scale[0]), Math.abs(got.dims[1] * m.scale[1])];
    if (turn) [w, h] = [h, w];
    let worst = 1;
    for (const [a, b] of [[w, part.size[0]], [h, part.size[1]]]) if (a > 0 && b > 0) { const r = a / b; if (Math.max(r, 1 / r) > Math.max(worst, 1 / worst)) worst = r; }
    if (worst > SIZE_RATIO || worst < 1 / SIZE_RATIO) notes.push({ key: worst > 1 ? 'kicad.models.note.too_large' : 'kicad.models.note.too_small', vars: { name: got.file, n: Math.round((worst > 1 ? worst : 1 / worst) * 10) / 10 } });
  };
  const sized = new Set();
  const readOne = async (row) => {
    if (cache.has(row.name)) return cache.get(row.name);   // by file: a project may hold two files of one name
    const f = byName.get(row.name);
    let got;
    try {
      if (f.size > MAX_FILE_BYTES) got = { why: { key: 'kicad.models.why.big', vars: { name: row.name, mb: MAX_FILE_BYTES / 1048576 } } };
      else if (total + (f.size || 0) > MAX_TOTAL_BYTES) got = { why: { key: 'kicad.models.why.cap_bytes' } };
      else {
        const bytes = await f.bytes();
        total += bytes.length;
        if (bytes.length > MAX_FILE_BYTES) got = { why: { key: 'kicad.models.why.big', vars: { name: row.name, mb: MAX_FILE_BYTES / 1048576 } } };
        else if (row.kind === 'vrml') got = await readVrmlModel(row, bytes);
        else if (!/^\s*ISO-10303-21;/.test(new TextDecoder('latin1').decode(bytes.subarray(0, 64)))) got = { why: { key: 'kicad.models.why.not_step', vars: { name: row.name } } };
        else {
          const read = MI.meshFromStep((await import('./step/read.js')).readStep(bytes));
          const fixed = MI.repairMesh({ positions: read.positions, indices: read.indices });
          if (!fixed.report.closed) got = { why: { key: 'kicad.models.why.open', vars: { name: row.name } } };
          else if (fixed.indices.length / 3 > MAX_FILE_TRIS) got = { why: { key: 'kicad.models.why.big_tris', vars: { name: row.name, n: MAX_FILE_TRIS } } };
          else {
            let styles = null;
            if (read.step) { styles = MI.stepColourRuns(read.step); if (styles && styles.solids[0].tris !== fixed.indices.length / 3) styles = null; }
            // MW.1644: the file's exact solids, read once per file; a repaired mesh that is not the file's own triangles keeps none
            const topo = unplaced ? (await import('./import-topo.js')).stepTopos(new TextDecoder().decode(bytes), fixed.positions, fixed.indices) : null;
            got = { positions: fixed.positions, indices: fixed.indices, styles, topo, file: baseName(row.name).slice(0, 200) };
          }
        }
      }
    } catch (err) { got = { why: { key: 'kicad.models.why.unreadable', vars: { name: row.name, error: String(err && err.code ? err.code : err && err.message ? err.message : err).slice(0, 80) } } }; }
    cache.set(row.name, got);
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
    if (!sized.has(row.name)) { sized.add(row.name); sizeNote(row, part, m, got); }
    if (unplaced) {
      const key = row.name + '|' + m.scale.join(',');
      if (!defs.has(key)) defs.set(key, await modelPart(got, m.scale));
      models.set(row.ref, { key, file: got.file, place: placement(part, m, thickness) });
      placed.push(row.ref); if (row.how) how.set(row.ref, row.how); placedN++; tris += nt; byKind[row.kind]++;
      continue;
    }
    const P = new Float64Array(got.positions.length);
    for (let i = 0; i < P.length; i += 3) { const q = modelPoint(part, m, thickness, [got.positions[i], got.positions[i + 1], got.positions[i + 2]]); P[i] = q[0]; P[i + 1] = q[1]; P[i + 2] = q[2]; }
    let I = got.indices;
    if (m.scale[0] * m.scale[1] * m.scale[2] < 0) { I = Uint32Array.from(got.indices); for (let k = 0; k < I.length; k += 3) { const x = I[k + 1]; I[k + 1] = I[k + 2]; I[k + 2] = x; } }   // a mirroring scale turns the triangles inside out
    models.set(row.ref, { file: got.file, mesh: MI.encodeMesh({ positions: P, indices: I }), ...(got.styles && I === got.indices ? { solids: got.styles.solids, fcol: got.styles.fcol } : {}) });
    placed.push(row.ref); if (row.how) how.set(row.ref, row.how); placedN++; tris += nt; byKind[row.kind]++;
  }
  return { models, ...(unplaced ? { defs } : {}), placed, how, boxes, notes, files: cache.size, byKind, unit, vrmlUnit: unit };
}

/** MW.1644: a model as it is stored once in a board assembly: its mesh in the file's own frame (Z up, mm) with the footprint's scale baked in,
 *  and its exact solids scaled the same way. A scale that is not one positive number for all three axes leaves it as triangles alone. */
async function modelPart(got, scale) {
  const P = new Float64Array(got.positions.length);
  for (let i = 0; i < P.length; i++) P[i] = got.positions[i] * scale[i % 3];
  let I = got.indices;
  if (scale[0] * scale[1] * scale[2] < 0) { I = Uint32Array.from(got.indices); for (let k = 0; k < I.length; k += 3) { const x = I[k + 1]; I[k + 1] = I[k + 2]; I[k + 2] = x; } }
  const uniform = scale[0] > 0 && Math.abs(scale[1] - scale[0]) < 1e-12 && Math.abs(scale[2] - scale[0]) < 1e-12;
  let topo = got.topo && uniform ? got.topo : null;
  if (topo && Math.abs(scale[0] - 1) > 1e-12) {
    const { scaleTopo } = await import('./krn-tools.js');
    try { topo = topo.map((t) => scaleTopo(t, scale, [0, 0, 0])); } catch { topo = null; }
  }
  return { file: got.file, mesh: MI.encodeMesh({ positions: P, indices: I }), topo, ...(got.styles && I === got.indices ? { solids: got.styles.solids, fcol: got.styles.fcol } : {}) };
}

/** MW.1644: where a copy of a stored model stands in the assembly: the rigid matrix (column-major) that takes the part (the model file's frame
 *  with its Z up turned to Y up, as the import step builds it) to its place on the board. The footprint's turns and offset are modelPoint's. */
export function placement(part, m, thickness) {
  const one = { ...m, scale: [1, 1, 1] };
  const at = (p) => modelPoint(part, one, thickness, p);
  const T = at([0, 0, 0]);
  const R = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((e) => at(e).map((v, k) => v - T[k]));   // columns
  const up = ([x, y, z]) => [x, z, -y];
  const c = [up(R[0]), up(R[2]), up(R[1].map((v) => -v)), up(T)];
  const clean = (v) => (Math.abs(v) < 1e-12 ? 0 : v);
  return [...c[0].map(clean), 0, ...c[1].map(clean), 0, ...c[2].map(clean), 0, ...c[3].map(clean), 1];
}

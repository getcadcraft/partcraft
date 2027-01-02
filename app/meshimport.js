/* SPDX-License-Identifier: Apache-2.0 */
/**
 * meshimport.js — STL / OBJ / 3MF meshes opened as solid bodies (0.7 D7.49, session part-08; DOM-free).
 *
 * A file is untrusted: every count and offset is checked against the bytes, sizes are capped, and a file that cannot be
 * read says why in words (Error.code = 'mesh.*' key). The three steps:
 *
 *   readMeshFile(bytes, name) → { format: 'stl'|'obj'|'3mf', positions: Float64Array, indices: Uint32Array, unit: null|UNIT,
 *                                  objects, notes: [{ key, vars }] }                                       (async: 3MF inflates)
 *   repairMesh({ positions, indices[, triTag, surfs, colours] }, { gap }) → { positions, indices, report[, round, from] }   weld, drop degenerate / doubled triangles,
 *       close small gaps (boundary points within `gap` of each other, default 1e-3 of the size), fill small holes, orient every
 *       shell consistently and outward. report = { vertices, triangles, welded, degenerate, duplicates, gapsClosed,
 *       holesFilled, holesLeft, openEdges, nonManifold, flipped, shells, closed }
 *   planarRegions(positions, indices) → { triPlane: Int32Array (plane index | −1), planes: [{ n, o, area, tris }] }
 *       flat faces merged across their triangles (neighbours within 0.05° and the size's tolerance of one plane), then every
 *       region on the same plane under one index: the faces a sketch can sit on (kernel.js names them `<feature>.flat:<k>`).
 *   encodeMesh / decodeMesh: the repaired mesh as it is kept in the part file ({ nv, nt, v: base64 float32, i: base64 uint32 }).
 *
 * Units: STL and OBJ carry none (the import asks; mm by default); 3MF says its unit. Positions stay in the file's units and
 * axes; kernel.js scales and turns them (feature fields `units`, `up`).
 */
import { isKeptName, FILE_MAX, ALL_MAX } from './slicer-keep.js';   // MW.1359

import { readRecord } from './part-free.js';
import { stlUnitNote, objUnitNote } from './io/meshfmt/unit-note.js';   // MW.1714
export const MAX_TRIS = 3000000;          // triangles in one import (a 3 M triangle STL is 150 MB)
export const MAX_BYTES = 200 * 1024 * 1024;
export const UNITS = { um: 0.001, mm: 1, cm: 10, m: 1000, in: 25.4, ft: 304.8 };
const UNIT_3MF = { micron: 'um', millimeter: 'mm', centimeter: 'cm', meter: 'm', inch: 'in', foot: 'ft' };

class MeshError extends Error { constructor(key, vars = {}) { super(key); this.code = key; this.vars = vars; } }
const fail = (key, vars) => { throw new MeshError(key, vars); };

/** The file's format by name, then by its first bytes; null when it is none of the three. */
export function meshFormat(name, bytes) {
  const m = /\.(stl|obj|ply|3mf)$/i.exec(name || '');
  if (m) return m[1].toLowerCase();
  if (bytes && bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b) return '3mf';
  return null;
}

export async function readMeshFile(bytes, name = '') {
  if (!(bytes instanceof Uint8Array)) bytes = new Uint8Array(bytes);
  if (bytes.length > MAX_BYTES) fail('mesh.err.too_big', { mb: Math.round(MAX_BYTES / 1048576) });
  const format = meshFormat(name, bytes);
  if (format === 'stl') return { format, ...readStl(bytes) };
  if (format === 'obj') return { format, ...readObj(bytes) };
  if (format === 'ply') return { format, ...readPly(bytes) };
  if (format === '3mf') return { format, ...(await read3mf(bytes)) };
  fail('mesh.err.unknown_kind');
}

// ---- PLY (MW.941) -------------------------------------------------------------------------------------------------------

const PLY_TYPE = { char: ['getInt8', 1], int8: ['getInt8', 1], uchar: ['getUint8', 1], uint8: ['getUint8', 1], short: ['getInt16', 2], int16: ['getInt16', 2], ushort: ['getUint16', 2], uint16: ['getUint16', 2],
  int: ['getInt32', 4], int32: ['getInt32', 4], uint: ['getUint32', 4], uint32: ['getUint32', 4], float: ['getFloat32', 4], float32: ['getFloat32', 4], double: ['getFloat64', 8], float64: ['getFloat64', 8] };

/** A PLY file, text or binary of either byte order: the vertex x, y, z and the faces' corner lists (a polygon is fanned). */
export function readPly(bytes) {
  const head = latin1(bytes.subarray(0, Math.min(bytes.length, 65536))), end = /(^|\n)end_header[ \t]*\r?\n/.exec(head);
  if (!/^ply\r?\n/.test(head) || !end) fail('mesh.err.ply_bad');
  let format = null; const elements = [];
  for (const line of head.slice(0, end.index).split(/\r?\n/)) {
    const w = line.trim().split(/\s+/);
    if (w[0] === 'format') format = w[1];
    else if (w[0] === 'element') elements.push({ name: w[1], count: Number(w[2]), props: [] });
    else if (w[0] === 'property' && elements.length) elements.at(-1).props.push(w[1] === 'list' ? { list: PLY_TYPE[w[2]], type: PLY_TYPE[w[3]], name: w[4] } : { type: PLY_TYPE[w[1]], name: w[2] });
  }
  if (!['ascii', 'binary_little_endian', 'binary_big_endian'].includes(format)) fail('mesh.err.ply_bad');
  for (const e of elements) if (!Number.isInteger(e.count) || e.count < 0 || e.count > bytes.length || !e.props.length || e.props.some((p) => !p.type || ('list' in p && !p.list))) fail('mesh.err.ply_bad');
  const start = end.index + end[0].length, little = format === 'binary_little_endian';
  let next;
  if (format === 'ascii') {
    const words = latin1(bytes.subarray(start)).split(/\s+/).filter(Boolean); let at = 0;
    next = () => { const v = Number(words[at++]); if (!Number.isFinite(v)) fail('mesh.err.ply_bad'); return v; };
  } else {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); let at = start;
    next = ([get, n]) => { if (at + n > bytes.length) fail('mesh.err.ply_bad'); const v = dv[get](at, little); at += n; return v; };
  }
  const pos = [], idx = [];
  for (const e of elements) for (let i = 0; i < e.count; i++) {
    const at = {}; let corners = null;
    for (const p of e.props) {
      if (p.list) {
        const n = next(p.list); if (!(n >= 0 && n <= 1000)) fail('mesh.err.ply_bad');
        const list = []; for (let k = 0; k < n; k++) list.push(next(p.type));
        if (p.name === 'vertex_indices' || p.name === 'vertex_index') corners = list;
      } else at[p.name] = next(p.type);
    }
    if (e.name === 'vertex') { if (!Number.isFinite(at.x) || !Number.isFinite(at.y) || !Number.isFinite(at.z)) fail('mesh.err.ply_bad'); pos.push(at.x, at.y, at.z); }
    else if (e.name === 'face' && corners) {
      for (let k = 1; k + 1 < corners.length; k++) idx.push(corners[0], corners[k], corners[k + 1]);
      if (idx.length / 3 > MAX_TRIS) fail('mesh.err.too_many', { max: MAX_TRIS });
    }
  }
  if (!idx.length) fail('mesh.err.empty');
  if (idx.some((v) => !Number.isInteger(v) || v < 0 || v >= pos.length / 3)) fail('mesh.err.ply_bad');
  return { positions: Float64Array.from(pos), indices: Uint32Array.from(idx), unit: null };
}

// ---- STL --------------------------------------------------------------------------------------------------------------

/** Binary when the size is exactly 84 + 50 n for the count it states (an ASCII file can start "solid" and still be binary). */
export function readStl(bytes) {
  if (bytes.length >= 84) {
    const n = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(80, true);
    if (84 + 50 * n === bytes.length) return stlBinary(bytes, n);
  }
  const head = latin1(bytes.subarray(0, Math.min(bytes.length, 512)));
  if (/^\s*solid\b/i.test(head) && /\bfacet\b|\bendsolid\b/i.test(latin1(bytes.subarray(0, Math.min(bytes.length, 4096))))) return stlAscii(latin1(bytes));
  if (bytes.length >= 84) fail('mesh.err.stl_size');   // binary by its look, but the count does not match the size: cut off
  fail('mesh.err.stl_bad');
}

function stlBinary(bytes, n) {
  if (n > MAX_TRIS) fail('mesh.err.too_many', { max: MAX_TRIS });
  if (n === 0) fail('mesh.err.empty');
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const positions = new Float64Array(n * 9), indices = new Uint32Array(n * 3);
  for (let t = 0; t < n; t++) {
    const at = 84 + 50 * t + 12;   // past the stored normal (not trusted: recomputed from the corners)
    for (let k = 0; k < 9; k++) positions[t * 9 + k] = dv.getFloat32(at + 4 * k, true);
    indices[t * 3] = t * 3; indices[t * 3 + 1] = t * 3 + 1; indices[t * 3 + 2] = t * 3 + 2;
  }
  return { positions, indices, unit: stlUnitNote(latin1(bytes.subarray(0, 80))), objects: 1, notes: [] };   // MW.1714: a unit our own header names
}

function stlAscii(text) {
  const pos = [];
  let solids = 0, facets = 0, bad = 0;
  const re = /\b(solid|vertex|endloop)\b/gi;
  let m, loop = [];
  const num = /\s*([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)/y;
  while ((m = re.exec(text))) {
    const w = m[1].toLowerCase();
    if (w === 'solid') { solids++; continue; }
    if (w === 'endloop') {
      if (loop.length === 9) { pos.push(...loop); facets++; if (facets > MAX_TRIS) fail('mesh.err.too_many', { max: MAX_TRIS }); }
      else bad++;
      loop = [];
      continue;
    }
    num.lastIndex = re.lastIndex;
    for (let k = 0; k < 3; k++) {
      const q = num.exec(text);
      if (!q) { bad++; break; }
      loop.push(+q[1]);
    }
    re.lastIndex = num.lastIndex || re.lastIndex;
  }
  if (!facets) fail(bad ? 'mesh.err.stl_bad' : 'mesh.err.empty');
  const positions = Float64Array.from(pos), indices = new Uint32Array(facets * 3).map((_, i) => i);
  const notes = [];
  if (bad) notes.push({ key: 'mesh.note.skipped_facets', vars: { n: bad } });
  return { positions, indices, unit: null, objects: Math.max(1, solids), notes };
}

// ---- OBJ --------------------------------------------------------------------------------------------------------------

/** v / f only (polygons fanned from their first corner; negative indices count back); texture, normals, curves ignored. */
export function readObj(bytes) {
  const text = typeof bytes === 'string' ? bytes : new TextDecoder('utf-8').decode(bytes);
  const pos = [], idx = [];
  let objects = 0, bad = 0, curves = 0;
  let lineStart = 0;
  const L = text.length;
  while (lineStart < L) {
    let end = text.indexOf('\n', lineStart);
    if (end < 0) end = L;
    const line = text.slice(lineStart, end).trim();
    lineStart = end + 1;
    if (!line || line[0] === '#') continue;
    const sp = line.split(/\s+/);
    const k = sp[0];
    if (k === 'v') {
      const x = +sp[1], y = +sp[2], z = +sp[3];
      if (!(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z))) { bad++; pos.push(NaN, NaN, NaN); continue; }
      pos.push(x, y, z);
      if (pos.length / 3 > MAX_TRIS * 3) fail('mesh.err.too_many', { max: MAX_TRIS });
    } else if (k === 'f') {
      const nv = pos.length / 3, c = [];
      for (let i = 1; i < sp.length; i++) {
        let q = parseInt(sp[i], 10);   // "7/2/5" → 7
        if (!Number.isFinite(q) || q === 0) { c.length = 0; break; }
        q = q < 0 ? nv + q : q - 1;
        if (q < 0 || q >= nv) { c.length = 0; break; }
        c.push(q);
      }
      if (c.length < 3) { bad++; continue; }
      for (let i = 1; i + 1 < c.length; i++) idx.push(c[0], c[i], c[i + 1]);
      if (idx.length / 3 > MAX_TRIS) fail('mesh.err.too_many', { max: MAX_TRIS });
    } else if (k === 'o' || k === 'g') objects++;
    else if (k === 'curv' || k === 'surf' || k === 'cstype') curves++;
  }
  if (!idx.length) fail(pos.length ? 'mesh.err.no_faces' : 'mesh.err.empty');
  const notes = [];
  if (bad) notes.push({ key: 'mesh.note.skipped_faces', vars: { n: bad } });
  if (curves) notes.push({ key: 'mesh.note.obj_curves' });
  return { positions: Float64Array.from(pos), indices: Uint32Array.from(idx), unit: objUnitNote(text), objects: Math.max(1, objects), notes };   // MW.1714
}

// ---- 3MF (a zip of XML parts; the 3MF Core Specification 1.3) ---------------------------------------------------------

/** Entries of a zip archive by name → () => Promise<Uint8Array>. Stored and deflated entries; zip64 and encryption refused. */
export function readZip(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) fail('mesh.err.zip_bad');
  const count = dv.getUint16(eocd + 10, true), cdSize = dv.getUint32(eocd + 12, true), cdAt = dv.getUint32(eocd + 16, true);
  if (count === 0xffff || cdAt === 0xffffffff) fail('mesh.err.zip64');
  if (cdAt + cdSize > eocd || count > 20000) fail('mesh.err.zip_bad');
  const out = new Map();
  let p = cdAt;
  for (let e = 0; e < count; e++) {
    if (p + 46 > bytes.length || dv.getUint32(p, true) !== 0x02014b50) fail('mesh.err.zip_bad');
    const flags = dv.getUint16(p + 8, true), method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true), usize = dv.getUint32(p + 24, true);
    const nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
    const lho = dv.getUint32(p + 42, true);
    if (p + 46 + nl > bytes.length) fail('mesh.err.zip_bad');
    const name = new TextDecoder('utf-8').decode(bytes.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + xl + cl;
    if (flags & 1) fail('mesh.err.zip_encrypted');
    if (lho + 30 > bytes.length || dv.getUint32(lho, true) !== 0x04034b50) fail('mesh.err.zip_bad');
    const start = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true);
    if (start + csize > bytes.length) fail('mesh.err.zip_cut');
    if (usize > MAX_BYTES) fail('mesh.err.too_big', { mb: Math.round(MAX_BYTES / 1048576) });
    const data = bytes.subarray(start, start + csize);
    out.set(name.replace(/^\/+/, ''), async () => {
      if (method === 0) return data;
      if (method !== 8) fail('mesh.err.zip_method');
      const got = await inflateRaw(data, usize);
      if (got.length !== usize) fail('mesh.err.zip_cut');
      return got;
    });
  }
  return out;
}

async function inflateRaw(data, expect) {
  if (typeof DecompressionStream === 'undefined') fail('mesh.err.zip_method');
  const ds = new DecompressionStream('deflate-raw');
  const w = ds.writable.getWriter();
  w.write(data).catch(() => {}); w.close().catch(() => {});
  const r = ds.readable.getReader(), parts = [];
  let n = 0;
  try {
    for (;;) {
      const { value, done } = await r.read();
      if (done) break;
      n += value.length;
      if (n > expect || n > MAX_BYTES) { r.cancel().catch(() => {}); fail('mesh.err.zip_bad'); }
      parts.push(value);
    }
  } catch (e) { if (e instanceof MeshError) throw e; fail('mesh.err.zip_cut'); }
  const out = new Uint8Array(n);
  let o = 0;
  for (const q of parts) { out.set(q, o); o += q.length; }
  return out;
}

const attrs = (tag) => { const a = {}; for (const m of tag.matchAll(/([\w:]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) a[m[1]] = m[3] ?? m[4]; return a; };
/** A 3MF transform "m00 m01 m02 m10 m11 m12 m20 m21 m22 m30 m31 m32" (row vectors: p' = [x y z 1] · M) → 12 numbers, or null. */
function transform3mf(s) {
  if (s === undefined) return null;
  const v = s.trim().split(/\s+/).map(Number);
  if (v.length !== 12 || !v.every(Number.isFinite)) fail('mesh.err.3mf_bad');
  return v;
}
const IDENT = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
/** a then b (both row-vector 4×3). */
function mul3mf(a, b) {
  const r = new Array(12);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j] + (i === 3 ? b[9 + j] : 0);
  return r;
}

// ---- 3MF colors (0.16 MW.1540): base materials and color groups, per object and per triangle --------------------------

export const MAX_3MF_COLORS = 4096;   // as many as a part file keeps (readImportStyles)
const RES_KIND = { basematerials: 'colour', colorgroup: 'colour', texture2dgroup: 'tex', compositematerials: 'mix', multiproperties: 'mix' };
// quoted values may hold ">" (a material's name): the alternation has one way to match each character, so it stays linear
const RES_TAG = /<(\/?)(?:[\w.-]{1,64}:)?(basematerials|colorgroup|texture2dgroup|compositematerials|multiproperties|base|color)(?=[\s/>])((?:[^<>"']|"[^"<]*"|'[^'<]*')*)>/g;

/** '#RRGGBB' or '#RRGGBBAA' (sRGB text, the alpha is dropped) → '#rrggbb', else null. */
const colour3mf = (s) => { const m = /^\s*#([0-9a-fA-F]{6})(?:[0-9a-fA-F]{2})?\s*$/.exec(s || ''); return m ? '#' + m[1].toLowerCase() : null; };

/** MW.1761: the alpha of '#RRGGBBAA' as 0…1; 1 when the text has none. */
const alpha3mf = (s) => { const m = /^\s*#[0-9a-fA-F]{6}([0-9a-fA-F]{2})\s*$/.exec(s || ''); return m ? parseInt(m[1], 16) / 255 : 1; };

/** One model part's property resources: id → { kind: 'colour' | 'tex' | 'mix', list: ['#rrggbb' | null], alpha: [0…1] }. */
function resources3mf(xml) {
  const out = new Map();
  let open = null;
  for (const m of xml.matchAll(RES_TAG)) {
    const [, close, name, tail] = m;
    if (name === 'base' || name === 'color') {
      if (!close && open && open.name === (name === 'base' ? 'basematerials' : 'colorgroup')) { const a = attrs(tail), text = name === 'base' ? a.displaycolor : a.color; open.res.list.push(colour3mf(text)); open.res.alpha.push(alpha3mf(text)); }
      continue;
    }
    if (close) { open = null; continue; }
    const id = attrs(tail).id, res = { kind: RES_KIND[name], list: [], alpha: [] };
    if (id !== undefined) out.set(id, res);
    open = tail.endsWith('/') ? null : { name, res };
  }
  return out;
}

// what a triangle's property comes to: a palette index ≥ 0, or why it has no color
const NO_PROP = -1, BAD_PROP = -2, TEX_PROP = -3, MIX_PROP = -4;

/** The color a resource id and entry name, as a code (above); `code` gives a color text its index in the file's one palette. */
function prop3mf(res, pid, ix, code) {
  if (pid === undefined || ix === undefined) return NO_PROP;
  const r = res.get(pid);
  if (!r) return BAD_PROP;
  if (r.kind !== 'colour') return r.kind === 'tex' ? TEX_PROP : MIX_PROP;
  if (!/^\d+$/.test(ix) || +ix >= r.list.length) return BAD_PROP;
  const c = r.list[+ix];
  return c ? code(c) : BAD_PROP;
}

/** MW.1761: the alpha of the color a resource id and entry name (1 when it names none). */
function propAlpha(res, pid, ix) {
  const r = pid === undefined ? null : res.get(pid);
  return r && r.kind === 'colour' && /^\d+$/.test(ix ?? '') && +ix < r.alpha.length ? r.alpha[+ix] : 1;
}

/** MW.1761: the lowest see-through a body can be drawn with (bodies.js OPACITY_MIN). */
export const ALPHA_MIN_3MF = 0.1;

/** MW.1761: one object's see-through, from the alpha of each of its triangles (`ta`) and their areas: the alpha that covers most of the
 *  area, rounded to a hundredth and raised to the floor → { alpha, floored, mixed } (mixed = the triangles did not all agree). */
function objectAlpha(vs, ts, ta) {
  const area = new Map();
  for (let t = 0; t < ta.length; t++) {
    const a = ts[t * 3] * 3, b = ts[t * 3 + 1] * 3, c = ts[t * 3 + 2] * 3;
    const ux = vs[b] - vs[a], uy = vs[b + 1] - vs[a + 1], uz = vs[b + 2] - vs[a + 2], vx = vs[c] - vs[a], vy = vs[c + 1] - vs[a + 1], vz = vs[c + 2] - vs[a + 2];
    const k = Math.round(ta[t] * 100) / 100;
    area.set(k, (area.get(k) || 0) + Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx));
  }
  let best = 1, most = -1;
  for (const [k, v] of area) if (v > most) { best = k; most = v; }
  return { alpha: Math.max(ALPHA_MIN_3MF, best), floored: best < ALPHA_MIN_3MF, mixed: area.size > 1 };
}

/** The file's palette cut to MAX_3MF_COLORS (the most used stay) and unused entries left out. `t` (palette index | −1) is rewritten. */
export function packColours(all, t, max = MAX_3MF_COLORS) {
  const n = new Array(all.length).fill(0);
  for (const c of t) if (c >= 0) n[c]++;
  let used = [];
  for (let i = 0; i < all.length; i++) if (n[i]) used.push(i);
  const dropped = used.length > max ? used.length - (max - 1) : 0;
  if (dropped) used = used.sort((a, b) => n[b] - n[a] || a - b).slice(0, max - 1).sort((a, b) => a - b);
  const map = new Int32Array(all.length).fill(-1);
  used.forEach((i, k) => { map[i] = k; });
  let painted = 0;
  for (let i = 0; i < t.length; i++) { t[i] = t[i] >= 0 ? map[t[i]] : -1; if (t[i] >= 0) painted++; }
  return { p: used.map((i) => all[i]), t, painted, dropped };
}

/** The colors of a read file (read.colours) laid onto the repaired mesh, in the shape stepColourRuns returns: one body, color
 *  runs over its triangles. `fixed.from` (repairMesh) names the file's triangle each one came from; a triangle the repair made
 *  has no color. → { solids: [{ name: '', tris }], fcol: { p, r } } | null. */
export function meshColourRuns(colours, fixed) {
  if (!colours || !fixed) return null;
  const nt = fixed.indices.length / 3, from = fixed.from;
  if (!from && colours.t.length !== nt) return null;
  const pal = [], ix = new Map(), r = [];
  let any = false, last = -2, run = 0;
  for (let t = 0; t < nt; t++) {
    const at = from ? from[t] : t, c = at >= 0 ? colours.t[at] : -1;
    let k = -1;
    if (c >= 0) { k = ix.get(c); if (k === undefined) { k = pal.length; ix.set(c, k); pal.push(colours.p[c]); } any = true; }
    if (k === last) run++; else { if (run) r.push(run, last); last = k; run = 1; }
  }
  if (run) r.push(run, last);
  return any && pal.length <= MAX_3MF_COLORS ? { solids: [{ name: '', tris: nt }], fcol: { p: pal, r } } : null;
}

/** MW.1761: see-through laid onto the repaired mesh. `see` is read3mf's [{ tris, alpha }] per object; `fixed` what repairMesh gave.
 *  One alpha for the whole file → { fixed, sizes: null, alphas: [a] } (the mesh stays one). Different per object → the triangles are
 *  put in object order (a triangle the repair made goes with a neighbour's object), so each object is a run of triangles:
 *  → { fixed, sizes: [triangles per object], alphas: [per object] }. null = nothing see-through, or more objects than a part keeps. */
export function meshSeeThrough(see, fixed, { max = SEE_BODIES_MAX } = {}) {
  if (!see?.length || !see.some((x) => x.alpha < 1) || !fixed) return null;
  if (see.every((x) => x.alpha === see[0].alpha)) return { fixed, sizes: null, alphas: [see[0].alpha] };
  const nt = fixed.indices.length / 3, from = fixed.from, total = see.reduce((n, x) => n + x.tris, 0);
  if (see.length > max || (from ? from.length !== nt : nt !== total)) return null;
  const ob = new Int32Array(total);
  for (let i = 0, t = 0; i < see.length; i++) for (let k = 0; k < see[i].tris; k++) ob[t++] = i;
  const of = new Int32Array(nt).fill(-1);
  for (let t = 0; t < nt; t++) { const at = from ? from[t] : t; if (at >= 0 && at < total) of[t] = ob[at]; }
  if (of.includes(-1)) {   // hole fills: the object of a triangle on a shared point
    const I = fixed.indices, at = new Map();
    for (let t = 0; t < nt; t++) if (of[t] >= 0) for (let k = 0; k < 3; k++) at.set(I[t * 3 + k], of[t]);
    for (let t = 0; t < nt; t++) if (of[t] < 0) of[t] = at.get(I[t * 3]) ?? at.get(I[t * 3 + 1]) ?? at.get(I[t * 3 + 2]) ?? 0;
  }
  const count = new Array(see.length).fill(0);
  for (let t = 0; t < nt; t++) count[of[t]]++;
  const next = [];
  for (let i = 0, n = 0; i < see.length; i++) { next.push(n); n += count[i]; }
  const indices = new Uint32Array(nt * 3), fr = from ? new Int32Array(nt) : null;
  for (let t = 0; t < nt; t++) {
    const to = next[of[t]]++;
    for (let k = 0; k < 3; k++) indices[to * 3 + k] = fixed.indices[t * 3 + k];
    if (fr) fr[to] = from[t];
  }
  const some = count.map((n, i) => [n, see[i].alpha]).filter(([n]) => n > 0);   // an object the repair left nothing of has no run
  return { fixed: { ...fixed, indices, ...(fr ? { from: fr } : {}) }, sizes: some.map(([n]) => n), alphas: some.map(([, a]) => a) };
}

/** MW.1761: a part keeps at most 500 entries of body display (bodies.js readBodyInfo). */
export const SEE_BODIES_MAX = 400;

export async function read3mf(bytes) {
  const zip = readZip(bytes);
  const text = async (name) => { const f = zip.get(name); if (!f) return null; return new TextDecoder('utf-8').decode(await f()); };
  let root = '3D/3dmodel.model';
  const rels = await text('_rels/.rels');
  if (rels) for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) { const a = attrs(m[0]); if (/3dmodel$/.test(a.Type || '') && a.Target) root = a.Target.replace(/^\/+/, ''); }
  const models = new Map();   // path → { unit, objects: Map(id → { mesh?, comps? }), build }
  const all = [], allIx = new Map();   // MW.1540: one palette for the whole file; resource ids are each model part's own
  const code = (c) => { let k = allIx.get(c); if (k === undefined) { k = all.length; all.push(c); allIx.set(c, k); } return k; };
  async function model(path) {
    if (models.has(path)) return models.get(path);
    const xml = await text(path);
    if (xml === null) fail(path === root ? 'mesh.err.3mf_no_model' : 'mesh.err.3mf_bad');
    const head = /<model\b[^>]*>/.exec(xml);
    if (!head) fail('mesh.err.3mf_bad');
    const md = { unit: UNIT_3MF[attrs(head[0]).unit || 'millimeter'] || null, objects: new Map(), build: [] };
    if (!md.unit) fail('mesh.err.3mf_unit');
    models.set(path, md);
    const res = resources3mf(xml);
    for (const om of xml.matchAll(/<object\b([^>]*)>([\s\S]*?)<\/object>/g)) {
      const a = attrs(om[1]);
      const body = om[2], ob = { type: a.type || 'model' };
      const mesh = /<mesh\b[^>]*>([\s\S]*?)<\/mesh>/.exec(body);
      if (mesh) {
        const vs = [], ts = [], tc = [];   // tc: each triangle's color code, kept only when the object or a triangle names a property
        let across = null, propped = a.pid !== undefined;
        const own = prop3mf(res, a.pid, a.pindex, code), ownAlpha = propAlpha(res, a.pid, a.pindex);
        const ta = [];   // MW.1761: each triangle's alpha
        for (const v of mesh[1].matchAll(/<vertex\b([^>]*?)\/?>/g)) { const q = attrs(v[1]); vs.push(+q.x, +q.y, +q.z); }
        const nv = vs.length / 3;
        for (const tr of mesh[1].matchAll(/<triangle\b([^>]*?)\/?>/g)) {
          const q = attrs(tr[1]);
          const i = [q.v1, q.v2, q.v3].map((x) => (/^\d+$/.test(x || '') ? +x : -1));
          if (i.some((x) => x < 0 || x >= nv)) fail('mesh.err.3mf_bad');
          ts.push(...i);
          if (q.p1 !== undefined) {
            const pid = q.pid ?? a.pid;
            tc.push(prop3mf(res, pid, q.p1, code));
            ta.push(propAlpha(res, pid, q.p1));
            if (((q.p2 !== undefined && q.p2 !== q.p1) || (q.p3 !== undefined && q.p3 !== q.p1)) && res.get(pid)?.kind === 'colour') (across ||= new Set()).add(tc.length - 1);
            propped = true;
          } else { tc.push(own); ta.push(ownAlpha); }
        }
        if (!vs.every(Number.isFinite)) fail('mesh.err.3mf_bad');
        ob.mesh = { vs, ts, tc: propped ? tc : null, across: across ? across.size : 0, see: ta.some((x) => x < 1) ? objectAlpha(vs, ts, ta) : null };
      }
      const comps = [...body.matchAll(/<component\b([^>]*?)\/?>/g)].map((c) => { const q = attrs(c[1]); return { id: q.objectid, path: (q['p:path'] || '').replace(/^\/+/, '') || null, M: transform3mf(q.transform) }; });
      if (comps.length) ob.comps = comps;
      md.objects.set(a.id, ob);
    }
    const build = /<build\b[^>]*>([\s\S]*?)<\/build>/.exec(xml);
    if (build) for (const it of build[1].matchAll(/<item\b([^>]*?)\/?>/g)) { const q = attrs(it[1]); md.build.push({ id: q.objectid, path: (q['p:path'] || '').replace(/^\/+/, '') || null, M: transform3mf(q.transform) }); }
    return md;
  }
  const top = await model(root);
  if (!top.build.length) fail('mesh.err.3mf_no_items');
  const pos = [], idx = [];
  let objects = 0, skipped = 0, across = 0;
  const see = [];   // MW.1761: one { tris, alpha } per placed object, in the order of the triangles
  let floored = 0, faced = 0;
  const tcol = [], lost = { [BAD_PROP]: 0, [TEX_PROP]: 0, [MIX_PROP]: 0 };
  const scale = UNITS[top.unit];
  async function place(path, id, M, depth) {
    if (depth > 16) fail('mesh.err.3mf_bad');
    const md = await model(path);
    const ob = md.objects.get(id);
    if (!ob) fail('mesh.err.3mf_bad');
    if (ob.type === 'support' || ob.type === 'surface' || ob.type === 'other') { skipped++; return; }   // not part of the solid
    const s = UNITS[md.unit] / scale;   // a part file in another unit, in the root's
    if (ob.mesh) {
      objects++;
      const base = pos.length / 3, { vs, ts, tc } = ob.mesh;
      for (let i = 0; i < vs.length; i += 3) {
        const x = vs[i] * s, y = vs[i + 1] * s, z = vs[i + 2] * s;
        pos.push(x * M[0] + y * M[3] + z * M[6] + M[9], x * M[1] + y * M[4] + z * M[7] + M[10], x * M[2] + y * M[5] + z * M[8] + M[11]);
      }
      for (const v of ts) idx.push(base + v);
      if (idx.length / 3 > MAX_TRIS) fail('mesh.err.too_many', { max: MAX_TRIS });
      for (let t = 0; t < ts.length / 3; t++) { const c = tc ? tc[t] : NO_PROP; tcol.push(c); if (c < NO_PROP) lost[c]++; }
      across += ob.mesh.across;
      if (ts.length) see.push({ tris: ts.length / 3, alpha: ob.mesh.see ? ob.mesh.see.alpha : 1 });
      if (ob.mesh.see?.floored) floored++;
      if (ob.mesh.see?.mixed) faced++;
    }
    for (const c of ob.comps || []) await place(c.path || path, c.id, c.M ? mul3mf(c.M, M) : M, depth + 1);
  }
  for (const it of top.build) await place(it.path || root, it.id, it.M || IDENT, 0);
  if (!idx.length) fail('mesh.err.empty');
  const notes = [];
  if (skipped) notes.push({ key: 'mesh.note.3mf_skipped', vars: { n: skipped } });
  let colours = null;
  if (all.length) {
    const pk = packColours(all, Int32Array.from(tcol));
    if (pk.painted) {
      colours = { p: pk.p, t: pk.t };
      notes.push({ key: 'mesh.note.3mf_colours', vars: { n: pk.p.length, tris: pk.painted } });
      if (pk.dropped) notes.push({ key: 'mesh.note.3mf_many_colours', vars: { n: pk.dropped, max: MAX_3MF_COLORS - 1 } });
      if (across) notes.push({ key: 'mesh.note.3mf_across', vars: { n: across } });
    }
  }
  const seeThrough = see.some((x) => x.alpha < 1);
  if (seeThrough) notes.push({ key: 'mesh.note.3mf_see', vars: { n: see.filter((x) => x.alpha < 1).length } });
  if (floored) notes.push({ key: 'mesh.note.3mf_see_floor', vars: { n: floored, min: Math.round(ALPHA_MIN_3MF * 100) } });
  if (faced) notes.push({ key: 'mesh.note.3mf_see_faces', vars: { n: faced } });
  if (lost[TEX_PROP]) notes.push({ key: 'mesh.note.3mf_textures', vars: { n: lost[TEX_PROP] } });
  if (lost[MIX_PROP]) notes.push({ key: 'mesh.note.3mf_mixed', vars: { n: lost[MIX_PROP] } });
  if (lost[BAD_PROP]) notes.push({ key: 'mesh.note.3mf_bad_colour', vars: { n: lost[BAD_PROP] } });
  // MW.1359: what a slicer left under Metadata/ is kept: the text parts that are not ours, at most 2 MB each and 8 MB together
  const kept = [], left = [];
  let total = 0;
  for (const name of zip.keys()) {
    if (!name.startsWith('Metadata/') || name.endsWith('/') || name === 'Metadata/cc-print.ini' || name === 'Metadata/cc-process.json') continue;
    if (!isKeptName(name)) { left.push(name.slice(9)); continue; }
    let body = null;
    try { const data = await zip.get(name)(); if (data.length <= FILE_MAX && total + data.length <= ALL_MAX) { body = new TextDecoder('utf-8', { fatal: true }).decode(data); total += data.length; } } catch { body = null; }
    if (body === null || body.includes('\u0000')) left.push(name.slice(9)); else kept.push({ name, text: body });
  }
  if (kept.length) notes.push({ key: 'mesh.note.3mf_kept', vars: { n: kept.length } });
  if (kept.length && left.length) notes.push({ key: 'mesh.note.3mf_left', vars: { list: left.slice(0, 8).join(', ') + (left.length > 8 ? ' …' : '') } });
  return { positions: Float64Array.from(pos), indices: Uint32Array.from(idx), unit: top.unit, objects, notes, ...(colours ? { colours } : {}), ...(seeThrough ? { see } : {}), ...(kept.length ? { kept } : {}) };
}

// ---- repair -----------------------------------------------------------------------------------------------------------

function sizeOf(P) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { const v = P[i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  return { lo, hi, size: Math.max(1e-12, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2])) };
}

/** Merge points within tol. A grid of 4·tol cells keyed by a numeric hash (collisions only cost a distance check); a point
 *  looks into a neighbouring cell only on the sides it is within tol of, so most points look into one cell. Old → new index.
 *  (MW.1534: the cells are linked lists in two typed arrays, nothing allocated per point: millions of corners.) */
function weld(P, tol, only = null) {
  const n = P.length / 3, map = new Int32Array(n), next = new Int32Array(n);
  for (let i = 0; i < n; i++) map[i] = i;
  const cell = Math.max(4 * tol, 1e-300), grid = new Map(), t2 = tol * tol;
  const key = (x, y, z) => (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) | 0;
  for (let i = 0; i < n; i++) {
    if (only && !only[i]) continue;
    const px = P[i * 3], py = P[i * 3 + 1], pz = P[i * 3 + 2];
    const cx = Math.floor(px / cell), cy = Math.floor(py / cell), cz = Math.floor(pz / cell);
    const ox = px - cx * cell, oy = py - cy * cell, oz = pz - cz * cell;
    const x0 = ox < tol ? -1 : 0, x1 = cell - ox < tol ? 1 : 0, y0 = oy < tol ? -1 : 0, y1 = cell - oy < tol ? 1 : 0, z0 = oz < tol ? -1 : 0, z1 = cell - oz < tol ? 1 : 0;
    let hit = -1, best = t2;
    for (let dx = x0; dx <= x1; dx++) for (let dy = y0; dy <= y1; dy++) for (let dz = z0; dz <= z1; dz++) {
      let j = grid.get(key(cx + dx, cy + dy, cz + dz));
      for (j = j === undefined ? -1 : j; j >= 0; j = next[j]) {
        const d = (P[j * 3] - px) ** 2 + (P[j * 3 + 1] - py) ** 2 + (P[j * 3 + 2] - pz) ** 2;
        if (d <= best && (hit < 0 || d < best || j < hit)) { best = d; hit = j; }
      }
    }
    if (hit >= 0) { map[i] = hit; continue; }
    const k = key(cx, cy, cz), head = grid.get(k);
    next[i] = head === undefined ? -1 : head;
    grid.set(k, i);
  }
  return map;
}

/** Which half edges (3 per triangle, h = 3 t + k from corner k to the next) lie on one edge, in typed arrays (MW.1534: a
 *  Map with a list for each of millions of edges was most of the time and the memory of a large file). → { first, count, other }:
 *  first[h] the edge's lowest half edge, count[first] how many share it, other[h] for an edge of two the other's triangle
 *  (other[first] also names the second triangle when more than two share it). */
export function halfEdges(I) {
  const n = I.length;
  let nv = 0;
  for (let h = 0; h < n; h++) if (I[h] >= nv) nv = I[h] + 1;
  const low = new Int32Array(n), high = new Int32Array(n), start = new Int32Array(nv + 1);
  for (let h = 0; h < n; h++) {
    const u = I[h], v = I[h % 3 === 2 ? h - 2 : h + 1];
    low[h] = u < v ? u : v; high[h] = u < v ? v : u;
    start[low[h] + 1]++;
  }
  for (let i = 0; i < nv; i++) start[i + 1] += start[i];
  const at = start.slice(0, nv), list = new Int32Array(n);
  for (let h = 0; h < n; h++) list[at[low[h]]++] = h;
  const first = new Int32Array(n), count = new Int32Array(n), other = new Int32Array(n).fill(-1);
  const byHigh = (a, b) => high[a] - high[b] || a - b;
  for (let i = 0; i < nv; i++) {
    const from = start[i], to = start[i + 1];
    // the lines from one corner, those to the same far corner next to each other (a fan of thousands is sorted, not searched)
    if (to - from > 24) list.subarray(from, to).sort(byHigh);
    else for (let a = from + 1; a < to; a++) { const h = list[a]; let b = a - 1; while (b >= from && byHigh(list[b], h) > 0) { list[b + 1] = list[b]; b--; } list[b + 1] = h; }
    for (let a = from; a < to;) {
      const h = list[a];
      let b = a + 1;
      while (b < to && high[list[b]] === high[h]) b++;
      for (let c = a; c < b; c++) first[list[c]] = h;
      count[h] = b - a;
      if (b - a > 1) other[h] = (list[a + 1] / 3) | 0;
      if (b - a === 2) other[list[a + 1]] = (h / 3) | 0;
      a = b;
    }
  }
  return { first, count, other };
}

/** Directed boundary half-edges (u → v with no v → u) and edges used by more than two triangles. */
function edgeCensus(I) {
  const { first, count } = halfEdges(I);
  const open = [];
  let nonManifold = 0;
  for (let h = 0; h < I.length; h++) {
    if (first[h] !== h) continue;
    if (count[h] > 2) { nonManifold++; continue; }
    if (count[h] === 1) open.push([I[h], I[h % 3 === 2 ? h - 2 : h + 1]]);
  }
  return { open, nonManifold };
}

/**
 * A triangle with three different corners and no area lies along one of its own sides: dropped alone it leaves its neighbors' edges
 * unmatched (a hole). The triangle across the long side is split at the middle corner instead, and the sliver goes. A round face
 * tessellated to a point (a cone to its apex) has them. → { I, tag, from, split: how many were removed }.
 */
function splitSlivers(P, I, areaTol, tag, from) {
  const nt = I.length / 3, n = P.length / 3, thin = [];
  const len2 = (a, b) => (P[a * 3] - P[b * 3]) ** 2 + (P[a * 3 + 1] - P[b * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[b * 3 + 2]) ** 2;
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2];
    if (a === b || b === c || a === c) continue;
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
    const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
    if (!(Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2 > areaTol)) thin.push(t);
  }
  if (!thin.length) return { I, tag, from, split: 0 };
  const tri = Array.from(I), tg = tag ? Array.from(tag) : null, fr = from ? Array.from(from) : null, dead = new Set();
  const edges = new Map(), key = (a, b) => a * n + b, flat = new Set(thin);
  const put = (t) => { for (let k = 0; k < 3; k++) edges.set(key(tri[t * 3 + k], tri[t * 3 + (k + 1) % 3]), t); };
  for (let t = 0; t < nt; t++) put(t);
  let split = 0;
  // a sliver may lie against another sliver: a few rounds, each taking what now has a neighbor with area
  for (let round = 0, left = thin; round < 8 && left.length; round++) {
    const later = [];
    for (const t of left) {
      const c = [tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]];
      let k = 0;
      for (let j = 1; j < 3; j++) if (len2(c[j], c[(j + 1) % 3]) > len2(c[k], c[(k + 1) % 3])) k = j;
      const x = c[k], y = c[(k + 1) % 3], m = c[(k + 2) % 3], o = edges.get(key(y, x));
      if (o === undefined || o === t || dead.has(o) || flat.has(o)) { later.push(t); continue; }
      const q = [tri[o * 3], tri[o * 3 + 1], tri[o * 3 + 2]], z = q.find((v) => v !== x && v !== y);
      if (z === undefined || z === m) { later.push(t); continue; }
      dead.add(t);
      for (let j = 0; j < 3; j++) if (edges.get(key(c[j], c[(j + 1) % 3])) === t) edges.delete(key(c[j], c[(j + 1) % 3]));
      edges.delete(key(y, x));
      tri[o * 3] = y; tri[o * 3 + 1] = m; tri[o * 3 + 2] = z;
      const u = tri.length / 3;
      tri.push(m, x, z);
      if (tg) tg.push(tg[o]);
      if (fr) fr.push(fr[o]);
      put(o); put(u);
      split++;
    }
    if (later.length === left.length) break;
    left = later;
  }
  const out = [], outTag = [], outFrom = [];
  for (let t = 0; t < tri.length / 3; t++) {
    if (dead.has(t)) continue;
    out.push(tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]);
    if (tg) outTag.push(tg[t]);
    if (fr) outFrom.push(fr[t]);
  }
  return { I: Uint32Array.from(out), tag: tg ? Int32Array.from(outTag) : null, from: fr ? Int32Array.from(outFrom) : null, split };
}

/** Drop triangles with a repeated corner or no area, and doubled ones (two the same way: one kept; opposite ways: both go). */
function cleanTris(P, I, areaTol, tag = null, from = null) {
  const nt = I.length / 3;
  let cap = 16;
  while (cap < nt * 2) cap *= 2;
  // the triangles kept, found again by their three corners (open addressing: MW.1534, no string or record per triangle)
  const slot = new Int32Array(cap).fill(-1), kt = new Int32Array(nt), gone = new Uint8Array(nt), par = new Uint8Array(nt);
  const sorted = new Int32Array(nt * 3);
  let kept = 0, degenerate = 0, duplicates = 0;
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2];
    if (a === b || b === c || a === c) { degenerate++; continue; }
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
    const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
    const ar = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    if (!(ar > areaTol)) { degenerate++; continue; }
    const s0 = Math.min(a, b, c), s2 = Math.max(a, b, c), s1 = a + b + c - s0 - s2;
    const p = ((a < b) + (b < c) + (c < a)) & 1;   // which way round, independent of the starting corner
    let h = (Math.imul(s0, 73856093) ^ Math.imul(s1, 19349663) ^ Math.imul(s2, 83492791)) & (cap - 1), q = -1;
    while (slot[h] >= 0) {
      const k = slot[h];
      if (sorted[k * 3] === s0 && sorted[k * 3 + 1] === s1 && sorted[k * 3 + 2] === s2) { q = k; break; }
      h = (h + 1) & (cap - 1);
    }
    if (q >= 0) { duplicates++; if (par[q] !== p) gone[q] = 1; continue; }
    slot[h] = kept; kt[kept] = t; par[kept] = p; sorted[kept * 3] = s0; sorted[kept * 3 + 1] = s1; sorted[kept * 3 + 2] = s2; kept++;
  }
  let left = 0;
  for (let k = 0; k < kept; k++) { if (gone[k]) { duplicates++; continue; } left++; }
  const out = new Uint32Array(left * 3), tags = tag ? new Int32Array(left) : null, src = from ? new Int32Array(left) : null;
  for (let k = 0, o = 0; k < kept; k++) {
    if (gone[k]) continue;
    const t = kt[k];
    out[o * 3] = I[t * 3]; out[o * 3 + 1] = I[t * 3 + 1]; out[o * 3 + 2] = I[t * 3 + 2];
    if (tags) tags[o] = tag[t];
    if (src) src[o] = from[t];
    o++;
  }
  return { I: out, degenerate, duplicates, tag: tags, from: src };
}

/** Boundary half-edges chained into loops (each walks u → v → …); edges at a pinch point may end in an open chain (skipped). */
function boundaryLoops(open) {
  const next = new Map();
  for (const [u, v] of open) { const l = next.get(u); if (l) l.push(v); else next.set(u, [v]); }
  const used = new Set(), loops = [];
  for (const [u0, v0] of open) {
    const k0 = u0 * 4294967296 + v0;
    if (used.has(k0)) continue;
    const loop = [u0];
    let u = u0, v = v0, ok = false;
    for (let guard = 0; guard < open.length + 1; guard++) {
      used.add(u * 4294967296 + v);
      if (v === u0) { ok = true; break; }
      loop.push(v);
      const nx = (next.get(v) || []).find((w) => !used.has(v * 4294967296 + w));
      if (nx === undefined) break;
      u = v; v = nx;
    }
    if (ok && loop.length >= 3) loops.push(loop);
  }
  return loops;
}

/** Triangles closing a loop: ear clipping in the loop's best plane; a centre fan when the projection folds. The loop runs the
 *  way its own triangles' edges run, so the new ones go the other way round. */
function fillLoop(P, loop, addPoint) {
  const pts = loop.map((i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]);
  const n = [0, 0, 0];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const nl = Math.hypot(...n);
  const tris = [];
  if (nl > 0) {
    const N = n.map((x) => x / nl), ax = Math.abs(N[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    const X = [N[1] * ax[2] - N[2] * ax[1], N[2] * ax[0] - N[0] * ax[2], N[0] * ax[1] - N[1] * ax[0]], xl = Math.hypot(...X);
    for (let k = 0; k < 3; k++) X[k] /= xl;
    const Y = [N[1] * X[2] - N[2] * X[1], N[2] * X[0] - N[0] * X[2], N[0] * X[1] - N[1] * X[0]];
    // the loop as its triangles' edges walk it: clockwise seen from outside the hole's fill, so reversed for a CCW polygon
    const q = pts.map((p) => [p[0] * X[0] + p[1] * X[1] + p[2] * X[2], p[0] * Y[0] + p[1] * Y[1] + p[2] * Y[2]]).reverse();
    const ids = loop.slice().reverse();
    let area = 0;
    for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; area += a[0] * b[1] - b[0] * a[1]; }
    if (area < 0) { q.reverse(); ids.reverse(); }
    const flip = area < 0;
    const live = q.map((_, i) => i);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    let guard = 0;
    while (live.length > 3 && guard++ < 4 * q.length * q.length) {
      let cut = -1;
      for (let i = 0; i < live.length; i++) {
        const ia = live[(i + live.length - 1) % live.length], ib = live[i], ic = live[(i + 1) % live.length];
        const a = q[ia], b = q[ib], c = q[ic];
        if (cross(a, b, c) <= 0) continue;
        let inside = false;
        for (const j of live) {
          if (j === ia || j === ib || j === ic) continue;
          const p = q[j];
          if (cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0) { inside = true; break; }
        }
        if (!inside) { cut = i; break; }
      }
      if (cut < 0) { tris.length = 0; break; }
      const ia = live[(cut + live.length - 1) % live.length], ib = live[cut], ic = live[(cut + 1) % live.length];
      tris.push(flip ? [ids[ic], ids[ib], ids[ia]] : [ids[ia], ids[ib], ids[ic]]);
      live.splice(cut, 1);
    }
    if (live.length === 3 && (tris.length || q.length === 3)) { const [ia, ib, ic] = live; tris.push(flip ? [ids[ic], ids[ib], ids[ia]] : [ids[ia], ids[ib], ids[ic]]); return tris; }
  }
  // a fan from the loop's centre (a warped or self-crossing hole)
  const c = pts.reduce((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + p[2]], [0, 0, 0]).map((x) => x / pts.length);
  const ci = addPoint(c);
  const out = [];
  for (let i = 0; i < loop.length; i++) out.push([loop[(i + 1) % loop.length], loop[i], ci]);
  return out;
}

/** Every point of the loop within tol of the loop's own best plane (Newell normal through its centre). */
function flatLoop(P, loop, tol) {
  const pts = loop.map((i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]);
  const n = [0, 0, 0], c = [0, 0, 0];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]);
    for (let k = 0; k < 3; k++) c[k] += a[k] / pts.length;
  }
  const l = Math.hypot(...n);
  if (!(l > 0)) return false;
  return pts.every((p) => Math.abs((p[0] - c[0]) * n[0] + (p[1] - c[1]) * n[1] + (p[2] - c[2]) * n[2]) / l <= tol);
}

/** Turn triangles so neighbours agree (an edge is walked once each way), then each closed shell so it encloses volume. */
function orient(P, I) {
  const nt = I.length / 3, { first, count, other } = halfEdges(I);
  const turned = new Uint8Array(nt);   // net: a triangle turned twice (to agree, then with its shell) is as it came
  const flipT = (t) => { const x = I[t * 3 + 1]; I[t * 3 + 1] = I[t * 3 + 2]; I[t * 3 + 2] = x; turned[t] ^= 1; };
  const has = (t, u, v) => { for (let k = 0; k < 3; k++) if (I[t * 3 + k] === u && I[t * 3 + (k + 1) % 3] === v) return true; return false; };
  const shell = new Int32Array(nt).fill(-1);
  let shells = 0;
  const shellTris = [];
  for (let s0 = 0; s0 < nt; s0++) {
    if (shell[s0] >= 0) continue;
    const id = shells++, list = [s0], q = [s0];
    shell[s0] = id;
    while (q.length) {
      const t = q.pop();
      for (let k = 0; k < 3; k++) {
        const u = I[t * 3 + k], v = I[t * 3 + (k + 1) % 3];
        const h = t * 3 + (turned[t] ? 2 - k : k);   // (the table was made before any turn: a turned triangle's edge k was its edge 2 − k)
        if (count[first[h]] !== 2) continue;   // open or non-manifold edges do not carry the orientation
        const o = other[h];
        if (shell[o] >= 0) continue;
        if (has(o, u, v)) flipT(o);
        shell[o] = id; list.push(o); q.push(o);
      }
    }
    shellTris.push(list);
  }
  // signed volume of each shell (about its own first point, so far-off coordinates keep their digits)
  const negative = [];
  for (const list of shellTris) {
    const o = I[list[0] * 3];
    const ox = P[o * 3], oy = P[o * 3 + 1], oz = P[o * 3 + 2];
    let vol = 0;
    for (const t of list) {
      const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2];
      const ax = P[a * 3] - ox, ay = P[a * 3 + 1] - oy, az = P[a * 3 + 2] - oz;
      const bx = P[b * 3] - ox, by = P[b * 3 + 1] - oy, bz = P[b * 3 + 2] - oz;
      const cx = P[c * 3] - ox, cy = P[c * 3 + 1] - oy, cz = P[c * 3 + 2] - oz;
      vol += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
    }
    if (vol < 0) negative.push(list);
  }
  // 0.16 MW.1086: a closed piece with negative volume that lies inside another piece is a hollow (a cavity): its faces already point
  // out of the material, so it is left as it came. A ray from the middle of one of its faces meets the other pieces an odd number of times.
  const hollowOf = (list) => {
    if (shells < 2 || negative.length > 50 || nt * negative.length > 2e7) return false;
    const mine = new Set(list);
    let t0 = list.find((t) => I[t * 3] !== I[t * 3 + 1] && I[t * 3 + 1] !== I[t * 3 + 2] && I[t * 3] !== I[t * 3 + 2]);
    if (t0 === undefined) return false;
    const pt = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], A = pt(I[t0 * 3]), B = pt(I[t0 * 3 + 1]), C = pt(I[t0 * 3 + 2]);
    const o = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3, (A[2] + B[2] + C[2]) / 3], d = [0.000123, 0.000457, 1];
    let hits = 0;
    for (let t = 0; t < nt; t++) {
      if (mine.has(t)) continue;
      const a = pt(I[t * 3]), b = pt(I[t * 3 + 1]), c = pt(I[t * 3 + 2]);
      const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
      const det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
      if (Math.abs(det) < 1e-18) continue;
      const f = 1 / det, sv = [o[0] - a[0], o[1] - a[1], o[2] - a[2]], u = f * (sv[0] * h[0] + sv[1] * h[1] + sv[2] * h[2]);
      if (u < 0 || u > 1) continue;
      const q = [sv[1] * e1[2] - sv[2] * e1[1], sv[2] * e1[0] - sv[0] * e1[2], sv[0] * e1[1] - sv[1] * e1[0]];
      const v = f * (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]);
      if (v < 0 || u + v > 1) continue;
      if (f * (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) > 1e-9) hits++;
    }
    return hits % 2 === 1;
  };
  for (const list of negative) if (!hollowOf(list)) for (const t of list) flipT(t);
  let flipped = 0;
  for (let t = 0; t < nt; t++) flipped += turned[t];
  return { flipped, shells };
}

/** Points no triangle uses go; indices renumbered. */
function compact(P, I) {
  const map = new Int32Array(P.length / 3).fill(-1);
  const pos = [];
  const out = new Uint32Array(I.length);
  for (let i = 0; i < I.length; i++) {
    const v = I[i];
    if (map[v] < 0) { map[v] = pos.length / 3; pos.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); }
    out[i] = map[v];
  }
  return { P: Float64Array.from(pos), I: out };
}

export const HOLE_MAX_EDGES = 2000;    // holes up to this many edges are filled
export const HOLE_MAX_SPAN = 0.25;     // … and no wider than this share of the mesh's size

export function repairMesh({ positions, indices, triTag = null, surfs = null, tol = 0, colours = null }, { gap = null, tags = false } = {}) {
  let P = positions, I = indices;
  // MW.1540: a file with colors: which of its triangles each repaired one came from (−1 = made by the repair); else not tracked
  let from = colours && colours.t.length === indices.length / 3 ? new Int32Array(indices.length / 3).map((_, i) => i) : null;
  // 0.9.1: each triangle's exact surface (a STEP file's round faces, meshFromStep) follows it through the repair; −1 = none
  // MW.1742: `tags`: the tags are the caller's own numbers (no surfaces): they follow the triangles and come back as triTag
  let tag = triTag && (tags || (surfs && surfs.length)) && triTag.length === indices.length / 3 ? Int32Array.from(triTag) : null;
  const report = { vertices: 0, triangles: 0, welded: 0, degenerate: 0, duplicates: 0, gapsClosed: 0, holesFilled: 0, holesLeft: 0, openEdges: 0, nonManifold: 0, flipped: 0, shells: 0, closed: false };
  // points that are not numbers: their triangles go
  const badPt = new Uint8Array(P.length / 3);
  for (let i = 0; i < P.length / 3; i++) if (!(Number.isFinite(P[i * 3]) && Number.isFinite(P[i * 3 + 1]) && Number.isFinite(P[i * 3 + 2]))) badPt[i] = 1;
  if (badPt.includes(1)) {
    const keep = [], keepTag = [], keepFrom = [];
    for (let t = 0; t < I.length / 3; t++) if (!badPt[I[t * 3]] && !badPt[I[t * 3 + 1]] && !badPt[I[t * 3 + 2]]) { keep.push(I[t * 3], I[t * 3 + 1], I[t * 3 + 2]); if (tag) keepTag.push(tag[t]); if (from) keepFrom.push(from[t]); } else report.degenerate++;
    I = Uint32Array.from(keep);
    if (tag) tag = Int32Array.from(keepTag);
    if (from) from = Int32Array.from(keepFrom);
    const fin = new Float64Array(P);
    for (let i = 0; i < badPt.length; i++) if (badPt[i]) fin[i * 3] = fin[i * 3 + 1] = fin[i * 3 + 2] = 0;
    P = fin;
  }
  if (!I.length) fail('mesh.err.empty');
  const { size } = sizeOf(compact(P, I).P);
  const exact = 1e-7 * size, gapTol = gap === null ? 1e-3 * size : gap;
  // 1. weld coincident corners (an STL repeats every corner for every triangle)
  {
    const map = weld(P, exact);
    let merged = 0;
    for (let i = 0; i < map.length; i++) if (map[i] !== i) merged++;
    report.welded = merged;
    I = I.map((v) => map[v]);
    const c = compact(P, I); P = c.P; I = c.I;
  }
  const areaTol = 1e-14 * size * size;
  { const got = splitSlivers(P, I, areaTol, tag, from); I = got.I; tag = got.tag; from = got.from; report.degenerate += got.split; }
  let cl = cleanTris(P, I, areaTol, tag, from);
  I = cl.I; tag = cl.tag; from = cl.from; report.degenerate += cl.degenerate; report.duplicates += cl.duplicates;
  // 2. small gaps: boundary points within gapTol of another boundary point are merged
  let census = edgeCensus(I);
  if (census.open.length) { report.openBefore = census.open.length; const v0 = census.open[0][0]; report.openAt = [P[v0 * 3], P[v0 * 3 + 1], P[v0 * 3 + 2]]; }   // MW.391: what the file had before gaps and holes were closed (the Open report says it)
  if (census.open.length && gapTol > exact) {
    const onEdge = new Uint8Array(P.length / 3);
    for (const [u, v] of census.open) { onEdge[u] = 1; onEdge[v] = 1; }
    const map = weld(P, gapTol, onEdge);
    let merged = 0;
    for (let i = 0; i < map.length; i++) if (map[i] !== i) merged++;
    if (merged) {
      I = I.map((v) => map[v]);
      cl = cleanTris(P, I, areaTol, tag, from); I = cl.I; tag = cl.tag; from = cl.from; report.degenerate += cl.degenerate; report.duplicates += cl.duplicates;
      const before = census.open.length;
      census = edgeCensus(I);
      report.gapsClosed = Math.max(0, before - census.open.length);
    }
  }
  // 3. orient first, so every hole's border runs one way round; then holes small enough are filled (each fill is made to
  // agree with its border), and the shells oriented again now that they are closed
  const o1 = orient(P, I);
  census = edgeCensus(I);
  if (census.open.length) {
    const pos = Array.from(P);
    const addPoint = (p) => { pos.push(p[0], p[1], p[2]); return pos.length / 3 - 1; };
    const extra = [];
    const loops = boundaryLoops(census.open);
    // two flat borders in one plane (a ring-shaped face gone: its outside and its hole) would each be filled over the hole:
    // left open and reported instead
    const planeOf = (loop) => {
      if (!flatLoop(P, loop, 1e-5 * size)) return null;
      const n = [0, 0, 0], c = [0, 0, 0];
      for (let i = 0; i < loop.length; i++) {
        const a = loop[i] * 3, b = loop[(i + 1) % loop.length] * 3;
        n[0] += (P[a + 1] - P[b + 1]) * (P[a + 2] + P[b + 2]); n[1] += (P[a + 2] - P[b + 2]) * (P[a] + P[b]); n[2] += (P[a] - P[b]) * (P[a + 1] + P[b + 1]);
        for (let k = 0; k < 3; k++) c[k] += P[a + k] / loop.length;
      }
      const l = Math.hypot(...n);
      return { n: n.map((x) => x / l), c };
    };
    const planes = loops.map(planeOf);
    const shared = loops.map((_, i) => !!planes[i] && planes.some((q, j) => j !== i && q && Math.abs(Math.abs(q.n[0] * planes[i].n[0] + q.n[1] * planes[i].n[1] + q.n[2] * planes[i].n[2]) - 1) < 1e-6
      && Math.abs((q.c[0] - planes[i].c[0]) * q.n[0] + (q.c[1] - planes[i].c[1]) * q.n[1] + (q.c[2] - planes[i].c[2]) * q.n[2]) <= 1e-5 * size));
    for (const [li, loop] of loops.entries()) {
      if (shared[li]) { report.holesLeft++; continue; }
      let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (const v of loop) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[v * 3 + k]); hi[k] = Math.max(hi[k], P[v * 3 + k]); }
      const span = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
      // a flat border is filled whatever its size (the missing face is exactly that flat region); a warped one only when small
      if (loop.length > HOLE_MAX_EDGES || (span > HOLE_MAX_SPAN * size && !flatLoop(P, loop, 1e-5 * size))) { report.holesLeft++; continue; }
      for (const tr of fillLoop(P, loop, addPoint)) extra.push(...tr);
      report.holesFilled++;
    }
    if (extra.length) {
      P = Float64Array.from(pos);
      const all = new Uint32Array(I.length + extra.length);
      all.set(I); all.set(extra, I.length);
      let allTag = null;
      if (tag) { allTag = new Int32Array(all.length / 3).fill(-1); allTag.set(tag); }   // a filled hole's triangles lie on no surface of the file
      let allFrom = null;
      if (from) { allFrom = new Int32Array(all.length / 3).fill(-1); allFrom.set(from); }
      cl = cleanTris(P, all, areaTol, allTag, allFrom); I = cl.I; tag = cl.tag; from = cl.from;
      census = edgeCensus(I);
    }
  }
  // holes the loop walk could not close (pinched boundaries) count too
  if (census.open.length && !report.holesLeft) report.holesLeft = Math.max(1, boundaryLoops(census.open).length);
  const o = orient(P, I);
  report.flipped = o1.flipped + o.flipped; report.shells = o.shells;
  const c = compact(P, I); P = c.P; I = c.I;
  report.openEdges = census.open.length; report.nonManifold = census.nonManifold;
  report.vertices = P.length / 3; report.triangles = I.length / 3;
  report.closed = !census.open.length && !census.nonManifold;
  const round = !tags && tag && tag.length === I.length / 3 && tag.some((x) => x >= 0) ? { surfs, triSurf: tag } : null;
  return { positions: P, indices: I, report, ...(round ? { round } : {}), ...(tags && tag ? { triTag: tag } : {}), ...(tol > 0 ? { tol } : {}), ...(from ? { from } : {}) };
}

// ---- flat faces -------------------------------------------------------------------------------------------------------

export const FLAT_ANGLE = 0.05;   // degrees between neighbouring triangles' normals on one flat face
export const SHARP_ANGLE = 20;    // degrees: a flat face's border is mostly edges at least this sharp
export const MAX_FLATS = 2000;    // named flat faces kept (the largest)

export function planarRegions(P, I) {
  const nt = I.length / 3, { size } = sizeOf(P);
  const tol = 2e-6 * size + 1e-7, cosA = Math.cos(FLAT_ANGLE * Math.PI / 180);
  const N = new Float64Array(nt * 3), A = new Float64Array(nt);
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2];
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
    const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
    A[t] = l / 2;
    if (l > 0) { N[t * 3] = nx / l; N[t * 3 + 1] = ny / l; N[t * 3 + 2] = nz / l; }
  }
  const parent = new Int32Array(nt).map((_, i) => i);
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  const { first, count, other } = halfEdges(I);   // (MW.1534: no list for each of millions of edges)
  for (let h = 0; h < nt * 3; h++) {
    if (first[h] !== h || count[h] < 2) continue;   // a third triangle on an edge: the first two are still judged
    const s = (h / 3) | 0, t = other[h];
    const d = N[s * 3] * N[t * 3] + N[s * 3 + 1] * N[t * 3 + 1] + N[s * 3 + 2] * N[t * 3 + 2];
    if (d < cosA) continue;
    // the other triangle's corners on this one's plane
    const o = I[s * 3];
    let ok = true;
    for (let q = 0; q < 3 && ok; q++) { const v = I[t * 3 + q]; ok = Math.abs((P[v * 3] - P[o * 3]) * N[s * 3] + (P[v * 3 + 1] - P[o * 3 + 1]) * N[s * 3 + 1] + (P[v * 3 + 2] - P[o * 3 + 2]) * N[s * 3 + 2]) <= tol; }
    if (ok) { const rs = find(s), rt = find(t); if (rs !== rt) parent[rs] = rt; }
  }
  // each region's border: how much of its length is a sharp edge (≥ SHARP_ANGLE, or open). A facet of a round surface meets its
  // neighbours at a few degrees along its long sides, so it is not a face; a real flat face is bounded mostly by sharp edges.
  const cosS = Math.cos(SHARP_ANGLE * Math.PI / 180);
  const border = new Map();   // region root → [sharp length, all length]
  const addB = (r, len, sharp) => { let b = border.get(r); if (!b) border.set(r, (b = [0, 0])); b[1] += len; if (sharp) b[0] += len; };
  for (let h = 0; h < nt * 3; h++) {
    if (first[h] !== h || count[h] > 2) continue;
    const u = I[h], v = I[h % 3 === 2 ? h - 2 : h + 1], l0 = (h / 3) | 0;
    if (count[h] === 2 && find(l0) === find(other[h])) continue;
    const len = Math.hypot(P[u * 3] - P[v * 3], P[u * 3 + 1] - P[v * 3 + 1], P[u * 3 + 2] - P[v * 3 + 2]);
    if (count[h] === 1) { addB(find(l0), len, true); continue; }
    const s = l0, t = other[h], rs = find(s), rt = find(t);
    const sharp = N[s * 3] * N[t * 3] + N[s * 3 + 1] * N[t * 3 + 1] + N[s * 3 + 2] * N[t * 3 + 2] < cosS;
    addB(rs, len, sharp); addB(rt, len, sharp);
  }
  // regions: area-weighted normal and centre, then every corner checked against that plane (a slow curve can chain along)
  const reg = new Map();
  for (let t = 0; t < nt; t++) {
    const r = find(t);
    let g = reg.get(r);
    if (!g) reg.set(r, (g = { tris: [], area: 0, n: [0, 0, 0], c: [0, 0, 0] }));
    g.tris.push(t); g.area += A[t];
    for (let k = 0; k < 3; k++) { g.n[k] += N[t * 3 + k] * A[t]; g.c[k] += (P[I[t * 3] * 3 + k] + P[I[t * 3 + 1] * 3 + k] + P[I[t * 3 + 2] * 3 + k]) / 3 * A[t]; }
  }
  const flats = [];
  for (const [root, g] of reg) {
    if (!(g.area > 0)) continue;
    const b = border.get(root);
    if (b && b[1] > 0 && b[0] < 0.5 * b[1]) continue;
    const nl = Math.hypot(...g.n);
    if (!(nl > 0)) continue;
    const n = g.n.map((x) => x / nl), c = g.c.map((x) => x / g.area);
    let ok = true;
    for (const t of g.tris) { for (let q = 0; q < 3 && ok; q++) { const v = I[t * 3 + q]; ok = Math.abs((P[v * 3] - c[0]) * n[0] + (P[v * 3 + 1] - c[1]) * n[1] + (P[v * 3 + 2] - c[2]) * n[2]) <= 4 * tol; } if (!ok) break; }
    if (ok) flats.push({ n, c, area: g.area, tris: g.tris });
  }
  // regions on one plane share an index (a face split by a boss is still one plane for a sketch)
  flats.sort((a, b) => b.area - a.area || a.c[0] - b.c[0] || a.c[1] - b.c[1] || a.c[2] - b.c[2]);
  const planes = [], triPlane = new Int32Array(nt).fill(-1);
  for (const f of flats) {
    let k = planes.findIndex((p) => p.n[0] * f.n[0] + p.n[1] * f.n[1] + p.n[2] * f.n[2] > cosA && Math.abs((f.c[0] - p.o[0]) * p.n[0] + (f.c[1] - p.o[1]) * p.n[1] + (f.c[2] - p.o[2]) * p.n[2]) <= 4 * tol);
    if (k < 0) {
      if (planes.length >= MAX_FLATS) continue;
      k = planes.length;
      planes.push({ n: f.n, o: f.c, area: 0, tris: 0 });
    }
    planes[k].area += f.area; planes[k].tris += f.tris.length;
    for (const t of f.tris) triPlane[t] = k;
  }
  return { triPlane, planes };
}

// ---- kept in the part file --------------------------------------------------------------------------------------------

function toB64(u8) {
  if (u8.toBase64) return u8.toBase64();   // MW.1534: the engine's own, where it has it (the same text, several times faster for a large mesh)
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromB64(s) {
  const bin = atob(s), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8;
}
const littleEndian = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1;
function leBytes(typed) {
  const u8 = new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength);
  if (littleEndian) return u8;
  const out = new Uint8Array(u8.length);
  for (let i = 0; i < u8.length; i += 4) { out[i] = u8[i + 3]; out[i + 1] = u8[i + 2]; out[i + 2] = u8[i + 1]; out[i + 3] = u8[i]; }
  return out;
}

export function encodeMesh({ positions, indices, round = null, tol = 0 }) {   // tol: the length the source file says its geometry is good to (mm)
  const out = { nv: positions.length / 3, nt: indices.length / 3, v: toB64(leBytes(Float32Array.from(positions))), i: toB64(leBytes(Uint32Array.from(indices))) };
  // 0.9.1: the exact surfaces a STEP file gave (s) and each triangle's (f, −1 = none), so the body keeps true planes, cylinders,
  // cones, spheres and tori; a reader that does not know them reads the triangles alone
  const r = round && readRound({ s: round.surfs, n: indices.length / 3 }, round.triSurf);
  if (r) { out.s = r.surfs; out.f = toB64(leBytes(Int32Array.from(r.triSurf))); if (posOk(tol)) out.t = tol; }
  return out;
}

export const MAX_ROUND = 200000;   // exact surfaces kept with one imported body
const vec3ok = (a) => Array.isArray(a) && a.length === 3 && a.every((x) => Number.isFinite(x) && Math.abs(x) < 1e12);
const dirOk = (a) => vec3ok(a) && Math.abs(Math.hypot(a[0], a[1], a[2]) - 1) < 1e-6;
const posOk = (x) => Number.isFinite(x) && x > 0 && x < 1e12;
/** One exact surface, checked (untrusted) and copied; null if it is not one we know. */
function readSurf(q) {
  if (!q || typeof q !== 'object') return null;
  if (q.type === 'plane' && dirOk(q.n) && vec3ok(q.o)) return { type: 'plane', n: [...q.n], o: [...q.o] };
  if (q.type === 'cylinder' && vec3ok(q.o) && dirOk(q.d) && posOk(q.r)) return { type: 'cylinder', o: [...q.o], d: [...q.d], r: q.r };
  if (q.type === 'cone' && vec3ok(q.o) && dirOk(q.d) && posOk(q.k)) return { type: 'cone', o: [...q.o], d: [...q.d], k: q.k };
  if (q.type === 'sphere' && vec3ok(q.c) && posOk(q.r)) return { type: 'sphere', c: [...q.c], r: q.r };
  if (q.type === 'torus' && vec3ok(q.c) && dirOk(q.d) && posOk(q.R) && posOk(q.r)) return { type: 'torus', c: [...q.c], d: [...q.d], R: q.R, r: q.r };
  return readRecord(q);   // 0.16 MW.1508: a free-form face of a linked body (bspline, revolution, extrusion)
}
/** The round surfaces kept with a mesh, checked: every surface one we know, every triangle's number in range. Anything wrong
 *  → null (the body is then its triangles alone, as before 0.9.1), never an error. */
function readRound({ s, n }, triSurf) {
  if (!Array.isArray(s) || !s.length || s.length > MAX_ROUND || !triSurf || triSurf.length !== n) return null;
  const surfs = s.map(readSurf);
  if (surfs.some((x) => !x)) return null;
  for (let t = 0; t < n; t++) { const k = triSurf[t]; if (!(Number.isInteger(k) && k >= -1 && k < surfs.length)) return null; }
  return { surfs, triSurf: Int32Array.from(triSurf) };
}

/** The mesh a part file keeps, checked (untrusted): counts against the data, every index in range, every number finite. */
export function decodeMesh(m) {
  if (!m || typeof m !== 'object' || !Number.isInteger(m.nv) || !Number.isInteger(m.nt) || m.nv < 3 || m.nt < 1 || m.nt > MAX_TRIS || m.nv > 3 * MAX_TRIS) fail('mesh.err.kept_bad');
  if (typeof m.v !== 'string' || typeof m.i !== 'string' || m.v.length !== 4 * Math.ceil(m.nv * 12 / 3) || m.i.length !== 4 * Math.ceil(m.nt * 12 / 3)) fail('mesh.err.kept_bad');
  let vb, ib;
  try { vb = fromB64(m.v); ib = fromB64(m.i); } catch { fail('mesh.err.kept_bad'); }
  if (vb.length !== m.nv * 12 || ib.length !== m.nt * 12) fail('mesh.err.kept_bad');
  const dv = new DataView(vb.buffer), di = new DataView(ib.buffer);
  const positions = new Float32Array(m.nv * 3), indices = new Uint32Array(m.nt * 3);
  for (let k = 0; k < positions.length; k++) { const x = dv.getFloat32(k * 4, true); if (!Number.isFinite(x)) fail('mesh.err.kept_bad'); positions[k] = x; }
  for (let k = 0; k < indices.length; k++) { const x = di.getUint32(k * 4, true); if (x >= m.nv) fail('mesh.err.kept_bad'); indices[k] = x; }
  let round = null;
  if (Array.isArray(m.s) && typeof m.f === 'string' && m.f.length === 4 * Math.ceil(m.nt * 4 / 3)) {
    try {
      const fb = fromB64(m.f);
      if (fb.length === m.nt * 4) { const df = new DataView(fb.buffer), tf = new Int32Array(m.nt); for (let k = 0; k < m.nt; k++) tf[k] = df.getInt32(k * 4, true); round = readRound({ s: m.s, n: m.nt }, tf); }
    } catch { round = null; }
  }
  return { positions, indices, ...(round ? { round, ...(posOk(m.t) ? { tol: m.t } : {}) } : {}) };
}

/** decodeMesh plus its flat faces, kept for the last few meshes (a rebuild decodes nothing it decoded before). */
const decoded = new Map();
export function meshOf(m) {
  const key = m.v;
  let d = decoded.get(key);
  // (the kept surfaces are part of what was decoded: the same triangles with other surfaces, or none, are another mesh)
  const sj = () => (Array.isArray(m.s) ? JSON.stringify(m.s) : '');
  if (d && d.i === m.i && d.f === m.f && d.t === m.t && (d.s === m.s || d.sj === sj())) { decoded.delete(key); decoded.set(key, d); return d.mesh; }
  const mesh = decodeMesh(m);
  mesh.flats = planarRegions(mesh.positions, mesh.indices);
  decoded.set(key, { i: m.i, f: m.f, t: m.t, s: m.s, sj: sj(), mesh });
  while (decoded.size > 4) decoded.delete(decoded.keys().next().value);
  return mesh;
}

/** The repair report as it is kept beside the mesh (numbers only, checked when read). */
export const REPORT_KEYS = ['vertices', 'triangles', 'welded', 'degenerate', 'duplicates', 'gapsClosed', 'holesFilled', 'holesLeft', 'openEdges', 'nonManifold', 'flipped', 'shells'];
export function readReport(r) {
  if (!r || typeof r !== 'object') return null;
  const out = {};
  for (const k of REPORT_KEYS) { const v = r[k]; out[k] = Number.isInteger(v) && v >= 0 && v <= 1e9 ? v : 0; }
  out.closed = r.closed === true;
  return out;
}

/** Everything the import says about a file, for the dialog and the status line: [{ key, vars }] (lang keys). */
export function reportLines(report, notes = []) {
  const out = [...notes];
  const add = (key, n) => { if (n) out.push({ key, vars: { n } }); };
  add('mesh.rep.welded', report.welded);
  add('mesh.rep.degenerate', report.degenerate);
  add('mesh.rep.duplicates', report.duplicates);
  add('mesh.rep.gaps', report.gapsClosed);
  add('mesh.rep.holes', report.holesFilled);
  add('mesh.rep.flipped', report.flipped);
  if (report.shells > 1) out.push({ key: 'mesh.rep.shells', vars: { n: report.shells } });
  if (!report.closed) {
    if (report.holesLeft) out.push({ key: 'mesh.rep.holes_left', vars: { n: report.holesLeft, edges: report.openEdges } });
    else if (report.openEdges) out.push({ key: 'mesh.rep.open_edges', vars: { n: report.openEdges } });
    if (report.nonManifold) out.push({ key: 'mesh.rep.non_manifold', vars: { n: report.nonManifold } });
  }
  return out;
}

/** A mesh that arrives closed (an add-on's STEP reader gives each solid as a watertight shell, meshFromStep's shape): checked, not repaired. The points stay
 *  as they are (no welding, no hole filling, no turning of shells); the report says what the check found, as repairMesh's does. closed = every edge is used by
 *  exactly two triangles, once in each direction. */
export function sealedMesh({ positions, indices, triTag = null, surfs = null, tol = 0 }) {
  const nt = indices.length / 3, nv = positions.length / 3;
  if (!nt) fail('mesh.err.empty');
  // every directed edge as one number (a * nv + b), sorted: closed = the list equals the list of the reversed edges, no edge twice (sorting typed arrays keeps a 2 M triangle mesh at about a second)
  const fwd = new Float64Array(nt * 3), rev = new Float64Array(nt * 3);
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) { const a = indices[t * 3 + k], b = indices[t * 3 + (k + 1) % 3]; fwd[t * 3 + k] = a * nv + b; rev[t * 3 + k] = b * nv + a; }
  fwd.sort(); rev.sort();
  let openEdges = 0, nonManifold = 0;
  for (let i = 0, j = 0; i < fwd.length; i++) {
    if (i && fwd[i] === fwd[i - 1]) { nonManifold++; continue; }   // an edge used twice the same way
    while (j < rev.length && rev[j] < fwd[i]) j++;
    if (j >= rev.length || rev[j] !== fwd[i]) openEdges++;          // no triangle runs back along it
  }
  // connected pieces (by shared points)
  const up = new Int32Array(nv).map((_, i) => i);
  const find = (x) => { while (up[x] !== x) { up[x] = up[up[x]]; x = up[x]; } return x; };
  for (let t = 0; t < nt; t++) { const a = find(indices[t * 3]); for (let k = 1; k < 3; k++) { const b = find(indices[t * 3 + k]); if (a !== b) up[b] = a; } }
  const roots = new Set();
  for (let t = 0; t < nt; t++) roots.add(find(indices[t * 3]));
  const report = { vertices: nv, triangles: nt, welded: 0, degenerate: 0, duplicates: 0, gapsClosed: 0, holesFilled: 0, holesLeft: 0, openEdges, nonManifold, flipped: 0, shells: roots.size, closed: !openEdges && !nonManifold };
  const round = triTag && surfs && surfs.length && triTag.length === nt && triTag.some((x) => x >= 0) ? { surfs, triSurf: Int32Array.from(triTag) } : null;
  return { positions, indices, report, ...(round ? { round } : {}), ...(tol > 0 ? { tol } : {}) };
}

/** 0.12: what an add-on's STEP reader says about each placed solid, as an import feature keeps it (part.js `solids`, `fcol`; kernel.js meshImport draws it).
 *  `step` = meshFromStep's `step` (the readStep-shaped answer: per solid name, colour [r,g,b] 0..1, faceColours per file face, triFace per triangle).
 *  → { solids: [{ name, colour?: '#rrggbb', tris }] in mesh order, fcol?: { p: ['#rrggbb'], r: [count, paletteIndex | -1, …] } per triangle } | null when the
 *  file gives no colour and no name. A face colour equal to its body's colour is not kept apart. */
const hex2 = (c) => '#' + c.map((x) => Math.max(0, Math.min(255, Math.round(x * 255))).toString(16).padStart(2, '0')).join('');
export const cleanSolidName = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 1000);   // MW.922: a long solid name is kept whole
export function stepStyles(step) {
  if (!step || !Array.isArray(step.solids)) return null;
  const solids = [], pal = [], palIx = new Map(), r = [];
  let any = false, anyFace = false, last = -2, run = 0;
  for (const s of step.solids) {
    const tris = s.indices.length / 3;
    const colour = ownColour(s);
    const name = cleanSolidName(s.name);
    solids.push({ name, ...(colour ? { colour } : {}), tris });
    if (colour || name) any = true;
    const fc = Array.isArray(s.faceColours) && s.faceColours.some((c) => Array.isArray(c) && c.length === 3) ? s.faceColours.map((c) => (Array.isArray(c) && c.length === 3 ? hex2(c) : null)) : null;
    const tf = s.triFace;
    for (let k = 0; k < tris; k++) {
      let ix = -1;
      if (fc && tf && tf[k] < fc.length) {
        const h = fc[tf[k]];
        if (h && h !== colour) { ix = palIx.get(h); if (ix === undefined) { ix = pal.length; palIx.set(h, ix); pal.push(h); } anyFace = true; }
      }
      if (ix === last) run++; else { if (run) r.push(run, last); last = ix; run = 1; }
    }
  }
  if (run) r.push(run, last);
  if (!any && !anyFace) return null;
  return { solids, ...(anyFace && pal.length <= 4096 ? { fcol: { p: pal, r } } : {}) };
}

/** A solid's color as hex, or null. MW.1549: the plain grey a see-through body with no color of its own is written with is none. */
function ownColour(s) {
  const hex = Array.isArray(s.colour) && s.colour.length === 3 ? hex2(s.colour) : null;
  return hex === '#c8ced6' && s.alpha < 1 ? null : hex;
}

/** 0.14 MW.418: a STEP file opened on its own (plain Open) as ONE body whose triangles carry the file's colours: { solids: [{ name: '', tris }], fcol } with a colour per
 *  triangle (its face's own, else its solid's), or null when the file gives no colour. Names stay unread on Open and the solids are not split into bodies. */
export function stepColourRuns(step) {
  if (!step || !Array.isArray(step.solids)) return null;
  const pal = [], palIx = new Map(), r = [];
  let tris = 0, any = false, last = -2, run = 0;
  for (const s of step.solids) {
    const nt = s.indices.length / 3, own = ownColour(s);
    const fc = Array.isArray(s.faceColours) ? s.faceColours : null, tf = s.triFace;
    for (let k = 0; k < nt; k++) {
      const f = fc && tf && tf[k] < fc.length ? fc[tf[k]] : null;
      const h = Array.isArray(f) && f.length === 3 ? hex2(f) : own;
      let ix = -1;
      if (h) { ix = palIx.get(h); if (ix === undefined) { ix = pal.length; palIx.set(h, ix); pal.push(h); } any = true; }
      if (ix === last) run++; else { if (run) r.push(run, last); last = ix; run = 1; }
    }
    tris += nt;
  }
  if (run) r.push(run, last);
  if (!any || pal.length > 4096) return null;
  return { solids: [{ name: '', tris }], fcol: { p: pal, r } };
}

/** The names and colours an import feature carries, from a saved file (untrusted). Anything that does not check out (a count that is not the mesh's, a colour that is
 *  not #rrggbb) is dropped, never an error: the body is then its triangles as before. → { solids?, fcol? } */
const HEX6 = /^#[0-9a-fA-F]{6}$/;
export function readImportStyles(f, nt) {
  const out = {};
  if (!f || !Array.isArray(f.solids) || !f.solids.length || f.solids.length > 50000) return out;
  let sum = 0;
  const solids = [];
  for (const s of f.solids) {
    if (!s || typeof s !== 'object' || !Number.isInteger(s.tris) || s.tris < 1) return out;
    sum += s.tris;
    solids.push({ name: cleanSolidName(s.name), ...(typeof s.colour === 'string' && HEX6.test(s.colour) ? { colour: s.colour.toLowerCase() } : {}), tris: s.tris });
  }
  if (sum !== nt) return out;
  out.solids = solids;
  const fc = f.fcol;
  if (fc && Array.isArray(fc.p) && Array.isArray(fc.r) && fc.p.length <= 4096 && fc.r.length % 2 === 0 && fc.r.length <= 4 * nt + 2 && fc.p.every((h) => typeof h === 'string' && HEX6.test(h))) {
    let n = 0, good = true;
    for (let i = 0; i < fc.r.length; i += 2) { const c = fc.r[i], x = fc.r[i + 1]; if (!Number.isInteger(c) || c < 1 || !Number.isInteger(x) || x < -1 || x >= fc.p.length) { good = false; break; } n += c; }
    if (good && n === nt) out.fcol = { p: fc.p.map((h) => h.toLowerCase()), r: fc.r.slice() };
  }
  return out;
}

/** A STEP file read by cc-step (step/read.js readStep, 0.7 D7.26) as one mesh in mm, shaped like readMeshFile's answer: every
 *  solid's triangles together (repairMesh welds them), the reader's notes, and the read itself as `step` for the dialog. */
export function meshFromStep(r) {
  let n = 0, t = 0;
  for (const s of r.solids) { n += s.positions.length; t += s.indices.length; }
  if (t / 3 > MAX_TRIS) throw new MeshError('mesh.err.too_many', { max: MAX_TRIS });
  const positions = new Float64Array(n), indices = new Uint32Array(t);
  // 0.9.1: the file's faces keep their exact surface (plane, cylinder, cone, sphere, torus); faces of one surface share one entry
  const surfs = [], surfIx = new Map(), triTag = new Int32Array(t / 3).fill(-1);
  // (a plane is keyed by its normal and its distance from the origin: two faces in one plane are one surface)
  const keyOf = (q) => q.type + ':' + (q.type === 'plane' ? [...q.n, q.n[0] * q.o[0] + q.n[1] * q.o[1] + q.n[2] * q.o[2]] : [...(q.o || q.c), ...(q.d || []), q.r ?? 0, q.R ?? 0, q.k ?? 0]).map((x) => (Math.abs(x) < 1e-9 ? 0 : x).toPrecision(12)).join(',');
  let pn = 0, ti = 0, tt = 0;
  for (const s of r.solids) {
    const base = pn / 3;
    positions.set(s.positions, pn);
    for (let i = 0; i < s.indices.length; i++) indices[ti++] = base + s.indices[i];
    pn += s.positions.length;
    const of = (s.surfs || []).map((q) => {
      const c = q ? readSurf(q) : null;
      if (!c || surfs.length >= MAX_ROUND) return -1;
      const k = keyOf(c);
      let g = surfIx.get(k);
      if (g === undefined) { g = surfs.length; surfIx.set(k, g); surfs.push(c); }
      return g;
    });
    const tf = s.triFace, nt = s.indices.length / 3;
    for (let k = 0; k < nt; k++) triTag[tt + k] = tf && tf.length === nt && tf[k] < of.length ? of[tf[k]] : -1;
    tt += nt;
  }
  return { positions, indices, format: 'step', unit: 'mm', notes: r.notes.slice(), step: r, ...(surfs.length ? { surfs, triTag } : {}), ...(r.uncertainty > 0 ? { tol: r.uncertainty } : {}) };
}

function latin1(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return s; }

export { MeshError };

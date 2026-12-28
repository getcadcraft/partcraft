/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: STEP record names, identifiers and a CSV whose headings are fixed for the program that reads it. */
/**
 * step-face-names.js — MW.1378: the name each face of a part is written with in a STEP file (DOM-free).
 *
 *   facePref                              { get() → { names, list }, set({ names?, list? }) }: the app sets it (the two ticks, kept with the settings)
 *   faceNames(part, regen, { isDefault }) → { labels, faces, numbered, cut }   labels[i] = the name of regen.faces[i] ('' when the face has none)
 *   nameList(part, regen, names, { used, map }) → CSV text                     used: the part-face indices the file holds; map: part → file axes
 *   nameByPlace(text, regen, labels)      → { text, named }                    for the writers that keep no record of which face they wrote
 *
 * The name of a face: the person's own (a kept selection of that one face, or a named spot on it), else the lasting name of
 * topo-refs.js. Two separate faces never share a name: faces with one name on different surfaces are numbered name, name~2,
 * name~3 in the order of their centers (X, then Y, then Z, the part's own axes). Pieces of one face (one name, one surface,
 * touching each other) keep one name. Names are plain ASCII, at most 255 characters.
 */
import * as TR from './topo-refs.js';
import { t } from './i18n.js';
import { lineScore } from './lineage.js';
import * as V from './vec.js';
import { point, direction } from './import-place.js';   // 0.16 MW.1648
import { readStep } from './step/read.js';
import { dist2, seeker } from './step-face-join.js';

export const MAX_NAME = 255;

let pref = { names: false, list: false };
export const facePref = { get: () => pref, set: (v) => { pref = { ...pref, ...v }; } };
/** A stored value → the clean pair of ticks. */
export const cleanFacePref = (v) => ({ names: v?.names === true, list: v?.list === true });

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** The plain ASCII a STEP string holds (the writers put '_' for anything else; done here so that a clash is seen). */
export const plain = (s) => String(s).replace(/[^\x20-\x7e]/g, '_');

function hash(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}
/** A name of more than 255 characters is cut, with a short hash of the whole at the end so that it stays its own. */
export const cutName = (s) => (s.length > MAX_NAME ? s.slice(0, MAX_NAME - 9) + '~' + hash(s) : s);

/** Are two face records on one surface? (Then two records of one name are pieces of one face.) */
function sameSurface(a, b, eps) {
  if (a.type !== b.type) return false;
  if (a.type === 'plane' && a.n && b.n) return dot(unit(a.n), unit(b.n)) > 1 - 1e-9 && Math.abs(dot(unit(a.n), sub(b.o || b.at, a.o || a.at))) <= eps;
  const onAxis = (p, o, d) => len(cross(sub(p, o), unit(d))) <= eps;
  const parallel = (u, v) => len(cross(unit(u), unit(v))) <= 1e-9;
  if (a.type === 'cylinder' && a.axis && b.axis) return Math.abs(a.r - b.r) <= eps && parallel(a.axis.d, b.axis.d) && onAxis(b.axis.o, a.axis.o, a.axis.d);
  const A = a.surf, B = b.surf;
  if (a.type === 'cone' && A && B) return Math.abs(A.k - B.k) <= 1e-9 && parallel(A.d, B.d) && onAxis(B.o, A.o, A.d) && len(sub(A.o, B.o)) <= eps;
  if (a.type === 'sphere' && A && B) return Math.abs(A.r - B.r) <= eps && len(sub(A.c, B.c)) <= eps;
  if (a.type === 'torus' && A && B) return Math.abs(A.R - B.R) <= eps && Math.abs(A.r - B.r) <= eps && parallel(A.d, B.d) && len(sub(A.c, B.c)) <= eps;
  return len(sub(a.at, b.at)) <= eps;   // no surface to compare: only one and the same place
}

/** The face a reference means now (brep.js findFace's rule, kept here: part.js imports this file, and an import of brep.js is a circle). */
function findFace(faces, ref) {
  let best = -1, bd = Infinity, bs = 0;
  faces.forEach((f, i) => {
    if (f.name !== ref.name && !f.was?.includes(ref.name)) return;
    const s = lineScore(ref.line, f.line), d = ref.at ? V.len(V.sub(f.at, ref.at)) : f.name === ref.name ? 0 : 1;
    if (s && (s > bs || (s === bs && d < bd))) { bs = s; bd = d; best = i; }
  });
  return best;
}

/** Which faces of the part touch: "i|j" (i < j) for every mesh edge between two of them. */
function touching(mesh) {
  const out = new Set(), seen = new Map();
  const I = mesh?.indices, F = mesh?.triFace;
  if (!I || !F) return out;
  for (let t = 0; t * 3 < I.length; t++) for (let k = 0; k < 3; k++) {
    const u = I[t * 3 + k], v = I[t * 3 + (k + 1) % 3], key = u < v ? u + ',' + v : v + ',' + u;
    const q = seen.get(key);
    if (q === undefined) { seen.set(key, F[t]); continue; }
    if (q !== F[t]) out.add(Math.min(q, F[t]) + '|' + Math.max(q, F[t]));
  }
  return out;
}

/** The person's own names: face index → name. A kept selection of one face first, else a named spot on the face. */
export function givenNames(part, regen, isDefault) {
  const out = new Map();
  const faces = regen.faces || [];
  const give = (i, name) => { const s = String(name || '').trim(); if (i >= 0 && s && !out.has(i) && !isDefault(s)) out.set(i, s); };
  for (const set of part?.selSets || []) if (set.items?.length === 1 && set.items[0].k === 'f') give(findFace(faces, set.items[0].ref), set.name);
  for (const f of part?.features || []) {
    if (f.type !== 'point' || f.suppressed || f.spot?.on?.kind !== 'face') continue;
    const rec = TR.find('face', TR.tables(regen), f.spot.on.ref);
    if (rec) give(rec.index, f.name);
  }
  return out;
}

const centerOrder = (a, b) => { for (let k = 0; k < 3; k++) { const d = Math.round(a[k] * 1e6) - Math.round(b[k] * 1e6); if (d) return d; } return 0; };

/** Is this a name the app gave ("Spot 2", "Selection 1") and not one the person chose? */
export function isDefaultName(s) {
  return ['spots.default_name', 'mw379.default'].some((k) => {
    const word = t(k, { n: '\u0001' }).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('\u0001', '\\d+');
    return new RegExp('^' + word + '$').test(s);
  });
}

export function faceNames(part, regen, { isDefault = isDefaultName } = {}) {
  const faces = regen?.faces || [];
  const given = givenNames(part, regen, isDefault);
  let size = 1;
  for (const f of faces) if (f?.at) size = Math.max(size, len(f.at));
  const eps = 1e-6 * size + 1e-6;
  // records of one name, on one surface, that touch each other are one face in pieces; all others are separate faces
  const adj = touching(regen?.mesh);
  const joined = (g, i) => g.ids.some((j) => adj.has(Math.min(i, j) + '|' + Math.max(i, j)));
  const byBase = new Map();
  faces.forEach((f, i) => {
    const base = given.get(i) ?? (f?.name && f.name !== '?' ? f.name : '');
    if (!base) return;
    let groups = byBase.get(base);
    if (!groups) byBase.set(base, groups = []);
    const g = groups.find((x) => sameSurface(faces[x.ids[0]], f, eps) && joined(x, i));
    if (g) g.ids.push(i); else groups.push({ base, ids: [i] });
  });
  const all = [];
  for (const groups of byBase.values()) {
    for (const g of groups) {
      let area = 0;
      const at = [0, 0, 0];
      for (const i of g.ids) { const a = faces[i].area || 0; area += a; for (let k = 0; k < 3; k++) at[k] += faces[i].at[k] * a; }
      g.area = area;
      g.at = area > 0 ? at.map((v) => v / area) : [...faces[g.ids[0]].at];
    }
    groups.sort((a, b) => centerOrder(a.at, b.at));
    all.push(...groups);
  }
  all.sort((a, b) => (a.base < b.base ? -1 : a.base > b.base ? 1 : centerOrder(a.at, b.at)));
  const used = new Set(), labels = faces.map(() => '');
  let numbered = 0, cut = 0;
  // a name that is some face's own stays with it: a number is never put where it would take another face's name
  const own = new Set(all.map((g) => plain(g.base)));
  const first = new Set();
  for (const g of all) {
    const base = plain(g.base);
    let name = base;
    if (first.has(base)) { let n = 2; while (used.has(cutName(base + '~' + n)) || own.has(base + '~' + n)) n++; name = base + '~' + n; numbered++; }
    first.add(base);
    if (name.length > MAX_NAME) cut++;
    name = cutName(name);
    used.add(name);
    g.name = name;
    for (const i of g.ids) labels[i] = name;
  }
  return { labels, faces: all, numbered, cut };
}

const csvCell = (v) => { let s = String(v); if (/^[=+\-@\t\r]/.test(s) && !Number.isFinite(Number(s))) s = "'" + s; return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };   // a name a spreadsheet would read as a formula is kept as text
const num = (v) => String(+v.toFixed(6));

/** The list of names: one line per name. `used` (a Set of part-face indices) leaves out faces the file does not hold. */
export function nameList(part, regen, names, { used = null, map = (p) => p } = {}) {
  const faces = regen.faces || [];
  const featureOf = (i) => { const id = TR.featuresOf(faces[i].name)[0]; return (part?.features || []).find((f) => f.id === id)?.name || id || ''; };
  const rows = [['name', 'kind', 'area_mm2', 'center_x', 'center_y', 'center_z', 'feature']];
  for (const g of names.faces) {
    if (used && !g.ids.some((i) => used.has(i))) continue;
    rows.push([g.name, faces[g.ids[0]].type, num(g.area), ...map(g.at).map(num), featureOf(g.ids[0])]);
  }
  return rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/** The part faces a mesh holds. */
export const facesIn = (mesh) => new Set(mesh?.triFace || []);

/**
 * The Exact Solids and OpenCascade writers keep no record of which face of the part each ADVANCED_FACE came from: the written
 * file is read back (step/read.js) and each of its faces takes the name of the part face it lies on. A face that lies on none
 * (a surface item) keeps the name the writer gave it. The writers turn the part Y up → Z up.
 */
export function nameByPlace(text, regen, labels) {
  const M = regen?.mesh;
  if (!M?.triFace) return { text, named: 0 };
  const solids = readStep(new TextEncoder().encode(text)).solids;
  const zUp = (p) => [p[0], -p[2], p[1]];
  const tris = [];
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let t = 0; t * 3 < M.indices.length; t++) {
    const f = M.triFace[t];
    if (f < 0 || !labels[f]) continue;
    const v = [0, 1, 2].map((k) => { const i = M.indices[t * 3 + k] * 3; return zUp([M.positions[i], M.positions[i + 1], M.positions[i + 2]]); });
    const box = [0, 1, 2].map((k) => Math.min(v[0][k], v[1][k], v[2][k])).concat([0, 1, 2].map((k) => Math.max(v[0][k], v[1][k], v[2][k])));
    for (let k = 0; k < 3; k++) { if (box[k] < lo[k]) lo[k] = box[k]; if (box[k + 3] > hi[k]) hi[k] = box[k + 3]; }
    tris.push({ v, n: unit(cross(sub(v[1], v[0]), sub(v[2], v[0]))), f, box });
  }
  const tol = Math.max(0.02, Math.hypot(...sub(hi, lo)) * 2e-3);
  const found = new Map();   // STEP instance → { d, name }
  for (const s of solids) {
    const P = s.positions, I = s.indices, largest = new Map();
    for (let t = 0; t * 3 < I.length; t++) {
      const v = [0, 1, 2].map((k) => { const i = I[t * 3 + k] * 3; return [P[i], P[i + 1], P[i + 2]]; });
      const n = cross(sub(v[1], v[0]), sub(v[2], v[0])), a = len(n), id = s.faceIds[s.triFace[t]];
      if (!largest.has(id) || largest.get(id).a < a) largest.set(id, { a, n: unit(n), p: [0, 1, 2].map((k) => (v[0][k] + v[1][k] + v[2][k]) / 3) });
    }
    for (const [id, q] of largest) {
      let best = tol * tol, name = '';
      for (const r of tris) {
        if (q.p[0] < r.box[0] - tol || q.p[1] < r.box[1] - tol || q.p[2] < r.box[2] - tol || q.p[0] > r.box[3] + tol || q.p[1] > r.box[4] + tol || q.p[2] > r.box[5] + tol) continue;
        const d = dist2(q.p, ...r.v);
        if (d > best || Math.abs(dot(q.n, r.n)) < 0.9) continue;
        best = d; name = labels[r.f];
      }
      if (name) found.set(id, name);
    }
  }
  let named = 0;
  const out = text.replace(/#(\d+)(\s*=\s*)ADVANCED_FACE\(\s*'(?:[^']|'')*'/g, (m, id, eq) => {
    const name = found.get(+id);
    if (name === undefined) return m;
    named++;
    return '#' + id + eq + "ADVANCED_FACE('" + name.replace(/\\/g, '\\\\').replace(/'/g, "''") + "'";
  });
  return { text: out, named };
}

/**
 * 0.17 ORS4.33: the colors given to single faces and history steps, written into a STEP text as a style on each face.
 * labels[i] = '#rrggbb' or null for face i of regen.mesh.triFace → { text, colored }. The faces of the file are found by where they lie.
 */
export function colorByPlace(text, regen, labels) {
  if (!labels?.some((c) => c)) return { text, colored: 0 };
  const tagged = nameByPlace(text, regen, labels.map((c) => (c ? 'CCRGB' + c.slice(1) : ''))).text;
  const faces = [...tagged.matchAll(/#(\d+)\s*=\s*ADVANCED_FACE\(\s*'CCRGB([0-9a-fA-F]{6})'/g)];
  return styleItems(text, faces.map((m) => [+m[1], '#' + m[2]]));
}

/** STYLED_ITEM records on a STEP text's faces and solids: items = [[record number, '#rrggbb']] → { text, colored }. */
export function styleItems(text, items) {
  const context = /#(\d+)\s*=\s*\(\s*GEOMETRIC_REPRESENTATION_CONTEXT/.exec(text)?.[1];
  const end = text.lastIndexOf('ENDSEC;');
  if (!items.length || !context || end < 0) return { text, colored: 0 };
  let id = 0;
  for (const m of text.matchAll(/^\s*#(\d+)\s*=/gm)) if (+m[1] > id) id = +m[1];
  const lines = [], styles = new Map();
  const add = (body) => { lines.push(`#${++id}=${body};`); return '#' + id; };
  const real = (v) => (Number.isInteger(v) ? v + '.' : v.toFixed(6));
  const styleOf = (hex) => {
    let use = styles.get(hex);
    if (!use) {
      const rgb = add(`COLOUR_RGB('',${[0, 2, 4].map((k) => real(parseInt(hex.slice(k, k + 2), 16) / 255)).join(',')})`);
      const area = add(`FILL_AREA_STYLE('',(${add(`FILL_AREA_STYLE_COLOUR('',${rgb})`)}))`);
      const side = add(`SURFACE_SIDE_STYLE('',(${add(`SURFACE_STYLE_FILL_AREA(${area})`)}))`);
      styles.set(hex, use = add(`PRESENTATION_STYLE_ASSIGNMENT((${add(`SURFACE_STYLE_USAGE(.BOTH.,${side})`)}))`));
    }
    return use;
  };
  const styled = items.map(([item, hex]) => add(`STYLED_ITEM('color',(${styleOf(hex.slice(1).toLowerCase())}),#${item})`));
  add(`MECHANICAL_DESIGN_GEOMETRIC_PRESENTATION_REPRESENTATION('',(${styled.join(',')}),#${context})`);
  return { text: text.slice(0, end) + lines.join('\n') + '\n' + text.slice(end), colored: items.length };
}

// ------------------------------------------------------------------------------------------------ names a file gave, read back

export const MAX_FILE_FACES = 20000;

/** The named faces of a STEP file as readStep() gives its solids → [{ n: name, p: point on the face, d: its direction }] in the file's own axes (mm). */
export function fileFaces(solids) {
  const out = [];
  for (const s of solids || []) {
    if (!s.faceNames) continue;
    const P = s.positions, I = s.indices, largest = new Map();
    for (let t = 0; t * 3 < I.length; t++) {
      const f = s.triFace[t], name = s.faceNames[f];
      if (!name || /^none$/i.test(name)) continue;
      const v = [0, 1, 2].map((k) => { const i = I[t * 3 + k] * 3; return [P[i], P[i + 1], P[i + 2]]; });
      const n = cross(sub(v[1], v[0]), sub(v[2], v[0])), a = len(n);
      if (a > 0 && (!largest.has(f) || largest.get(f).a < a)) largest.set(f, { a, n: name.slice(0, MAX_NAME), d: unit(n), p: [0, 1, 2].map((k) => (v[0][k] + v[1][k] + v[2][k]) / 3) });
    }
    for (const q of largest.values()) { if (out.length >= MAX_FILE_FACES) return out; out.push({ n: q.n, p: q.p.map((x) => +x.toFixed(6)), d: q.d.map((x) => +x.toFixed(6)) }); }
  }
  return out;
}

const vec3 = (p) => Array.isArray(p) && p.length === 3 && p.every((v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e9);
/** The `faceNames` a part file holds on an imported body → the clean list, or null. */
export function readFileFaces(raw) {
  if (!Array.isArray(raw)) return null;
  const out = [];
  for (const e of raw.slice(0, MAX_FILE_FACES)) if (e && typeof e.n === 'string' && e.n && vec3(e.p) && vec3(e.d)) out.push({ n: e.n.slice(0, MAX_NAME).replace(/[\u0000-\u001f]/g, '_'), p: [...e.p], d: [...e.d] });
  return out.length ? out : null;
}

const STEP_CACHE = new WeakMap();
/** An imported body's named faces: kept with it (a body read as facets), or read from the STEP text it holds (exact kernel). */
function entriesOf(f) {
  if (f.type !== 'import' || f.reference === true) return [];
  if (f.faceNames) return f.faceNames;
  if (!f.step || !/(?:ADVANCED_FACE|FACE_SURFACE)\s*\(\s*'[^']/.test(f.step)) return [];
  let got = STEP_CACHE.get(f);
  if (!got || got.step !== f.step) {
    let list = [];
    try { list = fileFaces(readStep(new TextEncoder().encode(f.step)).solids); } catch { /* the kernel read it; ours could not: no names */ }
    STEP_CACHE.set(f, got = { step: f.step, list });
  }
  return got.list;
}

const NAMES_CACHE = new WeakMap();
/** The names the files of the part's imported bodies gave their faces: Map face index of this rebuild → name. */
export function fileNames(part, regen) {
  if (!regen?.mesh?.triFace || !part?.features?.some((f) => f.type === 'import')) return new Map();
  let out = NAMES_CACHE.get(regen);
  if (out) return out;
  out = new Map();
  const M = regen.mesh, turn = (v) => [v[0], v[2], -v[1]];   // file Z up → part Y up
  let size = 1;
  for (let i = 0; i < M.positions.length; i++) size = Math.max(size, Math.abs(M.positions[i]));
  let seek = null;
  for (const f of part.features) {
    const list = f.suppressed ? [] : entriesOf(f);
    if (!list.length) continue;
    seek ||= seeker(M.positions, M.indices, Math.max(0.02, size * 2e-3));
    const zup = f.up !== 'y';
    for (const e of list) {
      const t = seek(point(f.place, zup ? turn(e.p) : e.p), direction(f.place, zup ? turn(e.d) : e.d)), face = t >= 0 ? M.triFace[t] : -1;
      if (face >= 0 && !out.has(face)) out.set(face, e.n);
    }
  }
  NAMES_CACHE.set(regen, out);
  return out;
}


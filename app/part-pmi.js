/* SPDX-License-Identifier: Apache-2.0 */
/**
 * part-pmi.js — the tolerances, datums and dimensions a file stores (step/pmi.js) put on the faces of the part (DOM-free).
 *
 * One model: each item that has a meaning becomes an ordinary annotation of part-annotations.js (a datum flag, a tolerance frame,
 * a size dimension, or a size note where the part cannot measure it), marked `from: 'file'`. The callouts the file only draws are
 * kept as lines in part.pmi = { source, drawn: [{ name, meaning, strokes: [[x, y, z, …]] }], left: [{ code, n }], show }.
 *
 *   facePoints(solids) → Map(faceId → [x, y, z] on that face, the file's axes, mm)
 *   applyPmi(part, regen, pmi, solids, { up, scale, source }) → { datum, fcf, dim, note, drawn, left: [{ code, n }] }
 *       regen = the part's rebuild with the imported body; up 'z' | 'y' and scale as the import feature has them.
 *   cleanPmi(raw) → the stored form, checked (a file is untrusted), or null
 *   applyNative(part, regen, got, { source }) → { dim, note, listed, unread, frames, letters, gtol, datums, left } (MW.953)
 *       got = native-pmi/ creo.js or inventor.js: toleranced dimensions with no face named. A face is found by size alone.
 *       Datums and tolerance frames have no size to find a face by: they are listed in words, on no face.
 */
import * as A from './part-annotations.js';
import * as G from './gdt.js';
import * as TR from './topo-refs.js';
import { isFit } from './dim-figures.js';
import { t } from './i18n.js';

export const MAX_STORED_POINTS = 60000;
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const num = (v) => String(Number(v.toFixed(4)));

/** For each face of the read solids: the middle of its largest triangle (a point that lies on the face). */
export function facePoints(solids) {
  const best = new Map();
  for (const s of solids || []) {
    const P = s.positions, I = s.indices, ids = s.faceIds;
    if (!ids || !s.triFace) continue;
    for (let t = 0; t * 3 < I.length; t++) {
      const id = ids[s.triFace[t]];
      if (id === undefined) continue;
      const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
      const have = best.get(id);
      if (have && have.area >= area) continue;
      best.set(id, { area, p: [(P[a] + P[b] + P[c]) / 3, (P[a + 1] + P[b + 1] + P[c + 1]) / 3, (P[a + 2] + P[b + 2] + P[c + 2]) / 3] });
    }
  }
  return new Map([...best].map(([k, v]) => [k, v.p]));
}

/** Squared distance from p to triangle abc (Ericson, Real-Time Collision Detection 5.1.5). */
function dist2(p, a, b, c) {
  const sub = (u, v) => [u[0] - v[0], u[1] - v[1], u[2] - v[2]], dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const at = (u, v, k) => [u[0] + v[0] * k, u[1] + v[1] * k, u[2] + v[2] * k], d2 = (q) => { const d = sub(p, q); return dot(d, d); };
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d22 = dot(ac, ap);
  if (d1 <= 0 && d22 <= 0) return d2(a);
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return d2(b);
  const vc = d1 * d4 - d3 * d22;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return d2(at(a, ab, d1 / (d1 - d3)));
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return d2(c);
  const vb = d5 * d22 - d1 * d6;
  if (vb <= 0 && d22 >= 0 && d6 <= 0) return d2(at(a, ac, d22 / (d22 - d6)));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return d2(at(b, sub(c, b), (d4 - d3) / (d4 - d3 + (d5 - d6))));
  const den = 1 / (va + vb + vc);
  return d2(at(at(a, ab, vb * den), ac, vc * den));
}

/** For each point the regen face (index) whose triangle lies nearest, within `tol` mm; else null. */
function facesNear(regen, points, tol) {
  const m = regen.mesh, P = m.positions, I = m.indices, out = points.map(() => null), best = points.map(() => tol * tol);
  if (!m.triFace) return out;
  for (let t = 0; t * 3 < I.length; t++) {
    if (m.triFace[t] < 0) continue;
    const i = I[t * 3] * 3, j = I[t * 3 + 1] * 3, k = I[t * 3 + 2] * 3;
    let box = null;
    for (let n = 0; n < points.length; n++) {
      const p = points[n], r = Math.sqrt(best[n]);
      if (!box) box = [0, 1, 2].map((d) => [Math.min(P[i + d], P[j + d], P[k + d]), Math.max(P[i + d], P[j + d], P[k + d])]);
      if (p[0] < box[0][0] - r || p[0] > box[0][1] + r || p[1] < box[1][0] - r || p[1] > box[1][1] + r || p[2] < box[2][0] - r || p[2] > box[2][1] + r) continue;
      const d = dist2(p, [P[i], P[i + 1], P[i + 2]], [P[j], P[j + 1], P[j + 2]], [P[k], P[k + 1], P[k + 2]]);
      if (d <= best[n]) { best[n] = d; out[n] = m.triFace[t]; }
    }
  }
  return out;
}

const bbox = (m) => { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < m.positions.length; i++) { const k = i % 3, v = m.positions[i]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; } return Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]); };

export function applyPmi(part, regen, pmi, solids, { up = 'z', scale = 1, source = 'STEP' } = {}) {
  const made = { datum: 0, fcf: 0, dim: 0, note: 0, drawn: 0, left: [] };
  const left = new Map();
  const leave = (code, n = 1) => left.set(code, (left.get(code) || 0) + n);
  const turn = (p) => (up === 'y' ? [p[0] * scale, p[1] * scale, p[2] * scale] : [p[0] * scale, p[2] * scale, -p[1] * scale]);
  const items = [...pmi.datums, ...pmi.tolerances, ...pmi.dims];
  const ids = [...new Set(items.flatMap((x) => [...(x.faces || []), ...(x.faces2 || [])]))];
  const pts = facePoints(solids), at = new Map();
  if (regen?.mesh && ids.length) {
    const want = ids.filter((id) => pts.has(id)), world = want.map((id) => turn(pts.get(id)));
    const found = facesNear(regen, world, Math.max(0.02, bbox(regen.mesh) * 2e-3));
    const tbl = TR.tables(regen), byIndex = new Map(tbl.faces.map((f) => [f.index, f]));
    want.forEach((id, i) => { const rec = byIndex.get(found[i]); if (rec) at.set(id, { rec, at: world[i] }); });
  }
  const first = (faces) => { for (const id of faces || []) { const h = at.get(id); if (h) return h; } return null; };
  const on = (h) => ({ kind: 'face', ref: TR.refOf('face', h.rec) });
  let n = 0;
  const off = () => { n++; return [46 + (n % 4) * 26, -34 - (n % 6) * 24]; };
  const keep = (a) => { if (a.error) return false; a.from = 'file'; return true; };
  const note = (h, spec) => {   // a size note: what the file says, where the part cannot measure it
    const a = A.addAnnotation(part, { kind: 'size', on: on(h), at: h.at, off: off(), ...spec, text: spec.text.slice(0, 40) });
    if (keep(a)) made.note++; else leave('refused');
  };

  for (const d of pmi.datums) {
    const h = first(d.faces);
    if (!h) { leave('no_face'); continue; }
    if (!G.DATUM_LETTERS.includes(d.letter)) { leave('letter'); continue; }
    if (keep(A.addAnnotation(part, { kind: 'datum', on: on(h), at: h.at, off: off(), letter: d.letter }))) made.datum++; else leave('refused');
  }
  for (const f of pmi.tolerances) {
    const h = first(f.faces), c = G.CHARACTERISTICS[f.char];
    if (!h) { leave('no_face'); continue; }
    if (!c) { leave('refused'); continue; }
    const datums = c.datums === 'none' ? [] : f.datums.map((d) => {   // a common datum "A-B": the second letter stands after the first
      const [letter, ...more] = d.letter.split('-');
      return { letter, mod: c.mod ? d.mod : '', ...(more.length ? { post: ('-' + more.join('-')).slice(0, 6) } : {}) };
    });
    const spec = { kind: 'fcf', on: on(h), at: h.at, off: off(), char: f.char, tol: f.tol, dia: !!(f.dia && c.dia), mod: c.mod ? f.mod : '', datums };
    if (keep(A.addAnnotation(part, spec))) made.fcf++;
    else note(h, { text: c.label.replace(/ \(.*\)$/, '') + ' ' + (f.dia ? '⌀' : '') + num(f.tol) });
  }
  for (const d of pmi.dims) {
    const h = first(d.faces), h2 = first(d.faces2);
    if (!h) { leave('no_face'); continue; }
    const k = d.type === 'angle' ? 1 : scale, v = d.value * k;
    const tol = {};
    for (const key of ['plus', 'minus', 'upper', 'lower']) if (d[key] !== undefined) tol[key] = +(d[key] * k).toFixed(6);
    // MW.1365: the fit class and the basic and reference marks go on the dimension (a basic or reference size carries no tolerance)
    const marks = {};
    if (d.basic) marks.basic = true; else if (d.ref) marks.ref = true;
    if (marks.basic || marks.ref) for (const key of Object.keys(tol)) delete tol[key];
    else if (d.fit && isFit(d.fit)) marks.fit = d.fit;
    let dim = null;
    const round = d.type === 'diameter' || d.type === 'radius';
    if (round || (d.type === 'distance' && h2 && h2.rec !== h.rec)) {
      const hr = round ? [at.get((d.faces || []).find((id) => at.get(id)?.rec.type === 'cylinder'))].filter(Boolean)[0] : h;
      if (hr) {
        const refs = (round ? [hr] : [h, h2]).map((x) => ({ kind: 'face', ref: TR.refOf('face', x.rec) }));
        const a = A.addDimension(part, regen, { mode: d.type, refs, ...tol, ...marks });
        if (!a.error) {
          if (Math.abs(a.val - v) <= Math.max(0.02, Math.abs(v) * 2e-3) && !(d.fit && !marks.fit && !marks.basic && !marks.ref)) dim = a;
          else A.removeAnnotation(part, a.id);   // the faces measure something else: the file's own numbers are kept as a note
        }
      }
    }
    if (dim) { dim.from = 'file'; made.dim++; continue; }
    const lead = d.type === 'diameter' ? '⌀' : d.type === 'radius' ? 'R' : '';
    const words = lead + num(v) + (d.type === 'angle' ? '°' : '') + (d.fit ? ' ' + d.fit : '');
    note(h, { text: d.basic ? '[' + words + ']' : d.ref ? '(' + words + ')' : words, ...tol });
  }

  // the drawn form, turned with the part
  let points = 0;
  const drawn = [];
  for (const c of pmi.drawn || []) {
    const strokes = [];
    for (const s of c.strokes) {
      if (points + s.length / 3 > MAX_STORED_POINTS) { leave('too_many_lines'); break; }
      points += s.length / 3;
      const out = [];
      for (let i = 0; i + 2 < s.length; i += 3) out.push(...turn([s[i], s[i + 1], s[i + 2]]).map((v) => +v.toFixed(3)));
      strokes.push(out);
    }
    if (strokes.length) drawn.push({ name: c.name, meaning: !!c.meaning, strokes });
  }
  for (const u of pmi.unread || []) leave(u.kind === 'dimension' ? 'no_value' : u.kind === 'callout' ? 'no_lines' : 'unread', u.n);
  made.drawn = drawn.length;
  made.left = [...left].map(([code, k]) => ({ code, n: k }));
  if (drawn.length || made.datum + made.fcf + made.dim + made.note + made.left.length) part.pmi = { source, drawn, left: made.left };
  return made;
}

/** A .sldprt's stored callouts (sldprt/pmi.js) → part.pmi as a list of lines to read; they name no face we can find. → how many. */
export function listCallouts(part, got, source = '.sldprt') {
  if (!got) return 0;
  const list = [];
  for (const d of got.dims) {
    const lead = d.type === 'diameter' ? '⌀' : d.type === 'radius' ? 'R' : '', unit = d.type === 'angle' ? '°' : '';
    let text = lead + num(d.value) + unit;
    if (d.tol) {
      const { hi, lo, tolType } = d.tol;
      text = tolType === 4 ? text + ' ±' + num(Math.abs(hi)) + unit : text + ' (' + num(d.value + lo) + unit + ' … ' + num(d.value + hi) + unit + ')';   // limits: no sign of a deviation is assumed
    }
    if (d.basic) text = '[' + text + ']';
    if (d.reference) text = '(' + text + ')';
    list.push((text + (d.name ? ' · ' + d.name : '')).slice(0, 80));
  }
  for (const s of got.symbols) list.push((s.kind === 'finish' ? t('pmi.sw.finish', { text: s.text }) : s.text).slice(0, 80));
  const left = [...(got.plain ? [{ code: 'sw_plain', n: got.plain }] : []), ...(got.unread ? [{ code: 'sw_unread', n: got.unread }] : [])];
  if (list.length || got.unread) part.pmi = { source, drawn: [], list: list.slice(0, 500), left };
  return list.length;
}

const CODES = ['nofit', 'gtol', 'datum', 'sw_plain', 'no_face', 'letter', 'refused', 'too_many_lines', 'no_value', 'no_lines', 'unread', 'sw_unread'];
export function cleanPmi(raw) {
  if (!raw || typeof raw !== 'object') return null;
  let points = 0;
  const drawn = [];
  for (const c of Array.isArray(raw.drawn) ? raw.drawn.slice(0, 2000) : []) {
    const strokes = [];
    for (const s of Array.isArray(c?.strokes) ? c.strokes : []) {
      if (!Array.isArray(s) || s.length < 6 || s.length % 3 || !s.every((v) => fin(v) && Math.abs(v) <= 1e7)) continue;
      if (points + s.length / 3 > MAX_STORED_POINTS) break;
      points += s.length / 3;
      strokes.push([...s]);
    }
    if (strokes.length) drawn.push({ name: String(c.name ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 60), meaning: !!c.meaning, strokes });
  }
  const left = (Array.isArray(raw.left) ? raw.left : []).filter((x) => x && CODES.includes(x.code) && Number.isInteger(x.n) && x.n > 0).map((x) => ({ code: x.code, n: x.n }));
  const list = (Array.isArray(raw.list) ? raw.list : []).slice(0, 500).filter((x) => typeof x === 'string').map((x) => x.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 80));
  if (!drawn.length && !left.length && !list.length && !raw.source) return null;
  return { source: String(raw.source || '').slice(0, 30), drawn, ...(list.length ? { list } : {}), left, ...(raw.hidden === true ? { hidden: true } : {}), ...(raw.all === true ? { all: true } : {}) };
}

// ------------------------------------------------------------------------------------------------ MW.953: dimensions that name no face

const TOL = ['plus', 'minus', 'upper', 'lower'];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };

/** The round faces of one radius, one per axis line (a hole read as two half faces is one hole). */
function holes(faces, r, near) {
  const out = [];
  for (const f of faces) {
    if (f.type !== 'cylinder' || !f.axis || Math.abs(f.r - r) > near) continue;
    const d = unit(f.axis.d);
    if (!out.some((g) => { const u = unit(g.axis.d), w = sub(f.axis.o, g.axis.o), along = dot(w, u); return Math.abs(Math.abs(dot(d, u)) - 1) < 1e-3 && Math.hypot(...sub(w, u.map((x) => x * along))) < 0.01; })) out.push(f);
  }
  return out;
}
/** Pairs of parallel flat faces that lie `gap` apart, one pair per pair of planes. */
function slabs(faces, gap, near) {
  const planes = [];
  for (const f of faces) {
    if (f.type !== 'plane' || !f.n) continue;
    let n = unit(f.n);
    if (n.find((x) => Math.abs(x) > 1e-4) < 0) n = n.map((x) => -x);
    const at = dot(n, f.at);
    if (!planes.some((g) => dot(g.n, n) > 0.9999995 && Math.abs(g.at - at) < 1e-3)) planes.push({ n, at, f });
  }
  const out = [];
  for (let i = 0; i < planes.length; i++) for (let j = i + 1; j < planes.length; j++) {
    const a = planes[i], b = planes[j];
    if (dot(a.n, b.n) > 0.99999 && Math.abs(Math.abs(a.at - b.at) - gap) <= near) out.push([a.f, b.f]);
  }
  return out;
}

const tolText = (d) => (d.upper !== undefined ? `${num(d.lower)} … ${num(d.upper)}` : d.plus === -d.minus ? `±${num(Math.abs(d.plus))}` : `+${num(d.plus)}/${d.minus === 0 ? '-0' : num(d.minus)}`);
const lead = (d) => (d.type === 'diameter' ? '⌀' : d.type === 'radius' ? 'R' : '');
const said = (d) => `${lead(d)}${num(d.value)}${d.type === 'angle' ? '°' : ''} ${tolText(d)}`;

/** One stored dimension as words: "⌀35 +0.2/-0". */
export const dimText = (d) => said(d);

/**
 * A stored dimension goes on a face only when its size says which: a round face of that diameter or radius, or the one pair of
 * parallel flat faces that far apart. A size that carries two different tolerances cannot be told apart and is only listed, as is
 * a size that fits nothing (or several pairs of faces). Listed dimensions keep their numbers in part.pmi.list, and so do the datums
 * and tolerance frames that were read. gtol and datums of the answer count the ones the file has and that were not read.
 */
export function applyNative(part, regen, got, { source = '' } = {}) {
  const made = { datum: 0, fcf: 0, dim: 0, note: 0, drawn: 0, listed: 0, unread: got.unread || 0, left: [] };
  const words = [...(got.letters || []).map((letter) => G.describe({ kind: 'datum', letter })), ...(got.frames || []).map((f) => G.describe({ kind: 'fcf', ...f }))];
  made.letters = (got.letters || []).length; made.frames = (got.frames || []).length;
  made.gtol = Math.max(got.framesUnread || 0, (got.gtol || 0) - made.frames); made.datums = Math.max(0, (got.datums || 0) - (got.flags || 0));
  const faces = TR.tables(regen).faces, list = [], key = (d) => `${d.type} ${Math.round(d.value * 20)}`;
  const kinds = new Map();
  for (const d of got.dims) kinds.set(key(d), (kinds.get(key(d)) || new Set()).add(TOL.map((k) => d[k]).join()));
  const used = new Map();
  let n = 0;
  for (const d of got.dims) {
    let refs = null, mode = d.type;
    if (kinds.get(key(d)).size === 1 && d.type !== 'angle') {
      const near = Math.max(0.02, Math.abs(d.value) * 6e-3);   // the file rounds what it shows (.438 in as .44)
      const round = d.type === 'diameter' || d.type === 'radius';
      const at = used.get(key(d)) || 0;
      if (round) {   // one entry per hole: the same stored tolerance again goes on the next hole of that size
        const found = holes(faces, d.type === 'radius' ? d.value : d.value / 2, d.type === 'radius' ? near : near / 2);
        if (at < found.length) refs = [found[at]];
      } else {   // 'distance', or a size the file gives no diameter or radius sign for: a length
        const pairs = slabs(faces, d.value, near);
        if (pairs.length === 1 && !at) { mode = 'distance'; refs = pairs[0]; }
      }
      if (refs) used.set(key(d), at + 1);
    }
    if (refs) {
      const tol = {};
      for (const k of TOL) if (d[k] !== undefined) tol[k] = d[k];
      const a = A.addDimension(part, regen, { mode, refs: refs.map((f) => ({ kind: 'face', ref: TR.refOf('face', f) })), ...tol });
      if (!a.error) { a.from = 'file'; made.dim++; continue; }
      const off = [46 + (++n % 4) * 26, -34 - (n % 6) * 24];
      const note = A.addAnnotation(part, { kind: 'size', on: { kind: 'face', ref: TR.refOf('face', refs[0]) }, at: [...refs[0].at], off, text: (lead(d) + num(d.value)).slice(0, 40), ...tol });
      if (!note.error) { note.from = 'file'; made.note++; continue; }
    }
    list.push(said(d).slice(0, 80));
    made.listed++;
  }
  list.push(...words.map((s) => s.slice(0, 80)));
  made.left = [['nofit', made.listed], ['unread', made.unread], ['gtol', made.gtol], ['datum', made.datums]].filter(([, k]) => k > 0).map(([code, k]) => ({ code, n: k }));
  if (made.dim + made.note + made.left.length + list.length) part.pmi = { source, drawn: [], ...(list.length ? { list: list.slice(0, 500) } : {}), left: made.left };
  return made;
}

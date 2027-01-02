/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-dim-store.js (0.12 ORS4.11): the saved list of dimensions and marks (the format is described in drawing-dims.js):
 * reading it from an untrusted file and editing it. It imports only drawing-anchors.js, because part.js reads files through
 * drawing-model.js.
 */
import { readColor } from './drawing-color.js';
import * as A from './drawing-anchors.js';
import { t } from './i18n.js';
import { readUnits } from './drawing-units.js';   // MW.256
import { isEnd } from './drawing-ends.js';   // MW.1725

export const DIM_TYPES = ['h', 'v', 'aligned', 'angle', 'radius', 'diameter', 'callout', 'model', 'along'];
export const LINEAR = ['h', 'v', 'aligned'];
/** MW.1253: does the drawing have a dimension measured along or square to an edge (an older PartCraft would refuse it)? */
export const usesAlongDims = (d) => !!d?.dims?.some((m) => m.type === 'along');
/** MW.1253: the kinds of edge a direction can be taken from: a model edge, a drawn line, a flat pattern's bend line. */
export const DIR_KINDS = ['l', 'il', 'fb'];
export const TOL_KINDS = ['sym', 'dev', 'limits', 'fit'];
export const MARK_KINDS = ['center', 'axis', 'line', 'boltCircle'];
// MW.165: the settings of center marks, center lines and bolt circles (drawing.centers, each written only when set)
export const CENTER_PATTERN = [8, 1.5, 1.5, 1.5];   // long dash, gap, short dash, gap (sheet mm): composeSheet's chain pen
export const CENTER_LIMITS = { past: [0, 50], cross: [0.5, 30], dash: [0.1, 50] };
// MW.654: the height of dimension figures, sheet mm: drawing.textHeight, and `th` on one dimension or ordinate series (absent = as before)
export const TEXT_HEIGHT = 3.5;
export const TEXT_HEIGHT_LIMITS = [1.5, 20];
export const readTextHeight = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= TEXT_HEIGHT_LIMITS[0] && v <= TEXT_HEIGHT_LIMITS[1] ? v : null);
// MW.724: the height of view names and of section, detail and view letters, sheet mm: drawing.labelHeight (absent = 3.5)
export const LABEL_HEIGHT = 3.5;
export const LABEL_HEIGHT_LIMITS = [2.5, 10];
export const readLabelHeight = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= LABEL_HEIGHT_LIMITS[0] && v <= LABEL_HEIGHT_LIMITS[1] && v !== LABEL_HEIGHT ? v : null);
const within = (v, [lo, hi]) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
export function readCenters(c) {
  if (!c || typeof c !== 'object') return null;
  const out = {};
  if (within(c.past, CENTER_LIMITS.past)) out.past = c.past;
  if (within(c.cross, CENTER_LIMITS.cross)) out.cross = c.cross;
  if (Array.isArray(c.pattern) && c.pattern.length === 4 && c.pattern.every((v) => within(v, CENTER_LIMITS.dash))) out.pattern = [...c.pattern];
  return Object.keys(out).length ? out : null;
}
export const usesBoltCircle = (d) => !!(d && (d.marks?.some((m) => m.kind === 'boltCircle') || d.dims?.some((m) => m.refs?.some((a) => a.k === 'ring'))));
export const MAX_DIMS = 800, MAX_MARKS = 800;
export const MAX_ORDINATES = 100, MAX_ORD_POINTS = 200;   // MW.188: series, and points in one
const r3 = (v) => Math.round(v * 1000) / 1000;

// ---------------------------------------------------------------- edits
export const dimById = (d, id) => (d?.dims || []).find((q) => q.id === id) || null;
export const markById = (d, id) => (d?.marks || []).find((q) => q.id === id) || null;
export function nextOf(d, prefix) {   // ORS4.13: drawing-items.js numbers its items here too
  // the same counter as the views and sheets (drawing-model.js newId): an id is never used twice
  const n = Math.max(d.nextId || 1, ...[...(d.views || []), ...(d.sheets || []), ...(d.breaks || []), ...(d.breakouts || []), ...(d.dims || []), ...(d.marks || []), ...(d.items || []), ...(d.ordinates || [])].map((x) => Number(x.id.slice(1)) + 1));
  d.nextId = n + 1;
  return prefix + n;
}
export function addDim(d, def) {
  if ((d.dims || []).length >= MAX_DIMS) throw new Error(t('draw.dim.err.too_many', { n: MAX_DIMS }));
  const q = { ...def, id: nextOf(d, 'm'), off: [r3(def.off?.[0] || 0), r3(def.off?.[1] || 0)] };
  d.dims = [...(d.dims || []), q];
  return q.id;
}
export function addMark(d, def) {
  if ((d.marks || []).length >= MAX_MARKS) throw new Error(t('draw.dim.err.too_many', { n: MAX_MARKS }));
  const q = { ...def, id: nextOf(d, 'c') };
  d.marks = [...(d.marks || []), q];
  return q.id;
}
const drop = (d, key, keep) => { if (!d[key]) return; d[key] = d[key].filter(keep); if (!d[key].length) delete d[key]; };
export const removeDim = (d, id) => { drop(d, 'dims', (q) => q.id !== id); dropFramesOf(d); };
/** MW.1755: a tolerance frame attached to a dimension goes with it. Every path that deletes dimensions calls this afterwards. */
export function dropFramesOf(d) {
  if (!d.notes?.some((n) => n.dim !== undefined)) return;
  const have = new Set((d.dims || []).map((q) => q.id));
  d.notes = d.notes.filter((n) => n.dim === undefined || have.has(n.dim));
}
/** MW.1755: a frame whose dimension is not there (or is on another view) is a free frame at its last place (read from a file). */
export function pruneFrames(out) {
  for (const n of out.notes || []) if (n.dim !== undefined && !(out.dims || []).some((q) => q.id === n.dim && q.view === n.view)) delete n.dim;
}
/** MW.1755: does the drawing leave an extension line off, or hang a frame on a dimension (an older PartCraft would not)? */
export const usesDimExtras = (d) => !!(d && (d.dims?.some((m) => m.ext1 || m.ext2) || d.notes?.some((n) => n.dim !== undefined)));
/** MW.1433: does the drawing have a dimension on the placed parts of an assembly (an older PartCraft would lose what it holds)? */
export const usesPlacedDims = (d) => !!d?.dims?.some((m) => m.refs?.some((a) => a.inst !== undefined));
export const removeMark = (d, id) => drop(d, 'marks', (q) => q.id !== id);

// MW.188: ordinate dimensions (drawing-ordinate.js)
export const ordById = (d, id) => (d?.ordinates || []).find((q) => q.id === id) || null;
export function addOrdinate(d, def) {
  if ((d.ordinates || []).length >= MAX_ORDINATES) throw new Error(t('draw.dim.err.too_many', { n: MAX_ORDINATES }));
  // the order readDims writes, so a file saves to the same text after it is read
  const q = { id: nextOf(d, 'o'), kind: 'ordinate', view: def.view, axis: def.axis, origin: def.origin, points: [...(def.points || [])], side: def.side, offset: r3(def.offset), ...(def.dec !== undefined ? { dec: def.dec } : {}) };
  d.ordinates = [...(d.ordinates || []), q];
  return q.id;
}
export const removeOrdinate = (d, id) => drop(d, 'ordinates', (q) => q.id !== id);
export function addOrdPoint(d, id, anchor) {
  const q = ordById(d, id);
  if (!q) return;
  if (q.points.length >= MAX_ORD_POINTS) throw new Error(t('draw.dim.err.too_many', { n: MAX_ORD_POINTS }));
  q.points = [...q.points, anchor];
}
/** Take point number n (1 = the first after the origin) away; the shifts of dragged numbers stay with their points. */
export function removeOrdPoint(d, id, n) {
  const q = ordById(d, id);
  if (!q || n < 1 || n > q.points.length) return;
  q.points = q.points.filter((_, k) => k !== n - 1);
  const jog = {};
  for (const [k, v] of Object.entries(q.jog || {})) if (Number(k) !== n) jog[Number(k) > n ? Number(k) - 1 : Number(k)] = v;
  if (Object.keys(jog).length) q.jog = jog; else delete q.jog;
}

// ---------------------------------------------------------------- reading an untrusted file
export function readDims(d, out) {
  const stamp = readStamp(d.stamp);
  if (stamp) out.stamp = stamp;
  const need = (c) => { if (!c) throw new Error(t('draw.err.file_bad')); };
  const num = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e7;
  const words = (v, n) => { need(typeof v === 'string'); return v.replace(/[\u0000-\u001f\u007f-\u009f]/g, '').slice(0, n); };
  const isView = (v) => typeof v === 'string' && /^(front|top|right|iso|section|detail|v[1-9]\d{0,4})$/.test(v);
  const ids = new Set();
  const idOf = (v, re) => { need(typeof v === 'string' && re.test(v) && !ids.has(v)); ids.add(v); return v; };
  const refs = (list, n) => { need(Array.isArray(list) && list.length >= n[0] && list.length <= n[1]); return list.map((a) => { const q = A.readAnchor(a); need(q); return q; }); };
  if (d.dims !== undefined && d.dims !== null) {
    need(Array.isArray(d.dims) && d.dims.length <= MAX_DIMS);
    const list = d.dims.map((m) => {
      need(m && typeof m === 'object' && DIM_TYPES.includes(m.type) && isView(m.view));
      need(Array.isArray(m.off) && m.off.length === 2 && m.off.every((v) => num(v) && Math.abs(v) <= 3000));
      const q = { id: idOf(m.id, /^m[1-9]\d{0,5}$/), view: m.view, type: m.type, off: [...m.off] };
      if (m.type === 'model') {
        const s = m.src;
        need(s && typeof s.f === 'string' && /^f\d{1,16}$/.test(s.f) && (typeof s.k === 'string' ? /^k\d{1,9}$/.test(s.k) : ['depth', 'r', 'chamfer'].includes(s.field)));
        q.src = s.k !== undefined ? { f: s.f, k: s.k } : { f: s.f, field: s.field };
        q.refs = [];
        if (m.last !== undefined) {
          need(m.last && typeof m.last === 'object' && num(m.last.value) && typeof m.last.text === 'string' && Array.isArray(m.last.at) && m.last.at.length === 2 && m.last.at.every(num));
          q.last = { value: m.last.value, text: words(m.last.text, 80), at: [...m.last.at] };
        }
      } else {
        const n = m.type === 'radius' || m.type === 'diameter' || m.type === 'callout' ? [1, 1] : m.type === 'angle' ? [2, 3] : m.type === 'along' ? [2, 2] : [1, 2];
        q.refs = refs(m.refs, n);
        if (m.last !== undefined) { need(m.last && typeof m.last.text === 'string'); q.last = { text: words(m.last.text, 160) }; }
      }
      if (m.noTol === true && m.type === 'model') q.noTol = true;   // MW.1169: the sketch's tolerance was taken off this figure
      if (m.tol !== undefined && m.tol !== null) {
        const o = m.tol;
        need(o && TOL_KINDS.includes(o.kind));
        if (o.kind === 'sym') { need(num(o.v) && o.v >= 0); q.tol = { kind: 'sym', v: o.v }; }
        else if (o.kind === 'fit') q.tol = { kind: 'fit', code: words(o.code, 12) };
        else { need(num(o.plus) && num(o.minus)); q.tol = { kind: o.kind, plus: o.plus, minus: o.minus }; }
      }
      if (m.type === 'along') {   // MW.1253: a direction that cannot be read is kept as a lost one (the figure then stands as aligned)
        const a = m.dir && typeof m.dir === 'object' ? A.readAnchor(m.dir.ref) : null;
        q.dir = { ref: a && DIR_KINDS.includes(a.k) ? a : null, ...(m.dir?.square === true ? { square: true } : {}) };
      }
      if (m.dec !== undefined) { need(Number.isInteger(m.dec) && m.dec >= 0 && m.dec <= 4); q.dec = m.dec; }
      for (const k of ['pre', 'post']) if (m[k] !== undefined) { const s = words(m[k], 40); if (s) q[k] = s; }
      if (m.tan !== undefined && m.tan !== null) { need(['near', 'far'].includes(m.tan) && ['h', 'v', 'aligned'].includes(m.type)); q.tan = m.tan; }   // MW.737: to the near or far side of a circle
      if (m.paren) q.paren = true;
      else if (m.basic === true && m.type !== 'callout') q.basic = true;   // MW.1244: brackets win
      if (m.type !== 'model' && typeof m.src === 'string' && /^[A-Za-z0-9_-]{1,24}$/.test(m.src)) q.src = m.src;   // MW.456: the dimension on the part this came from
      for (const k of ['end', 'end1', 'end2']) if (m[k] !== undefined && m[k] !== null) { need(isEnd(m[k])); q[k] = m[k]; }   // MW.1725: how its line ends
      for (const k of ['ext1', 'ext2']) if (m[k] !== undefined && m[k] !== null) { need(m[k] === 'hide'); q[k] = m[k]; }   // MW.1755: an extension line left off
      const color = readColor(m.color);   // MW.178
      if (color) q.color = color;
      if (readTextHeight(m.th)) q.th = m.th;   // MW.654
      if (m.units !== undefined && m.units !== null) { const u = readUnits(m.units); need(u); q.units = u; }   // MW.256
      return q;
    });
    if (list.length) out.dims = list;
  }
  if (d.marks !== undefined && d.marks !== null) {
    need(Array.isArray(d.marks) && d.marks.length <= MAX_MARKS);
    const list = d.marks.map((m) => {
      need(m && typeof m === 'object' && MARK_KINDS.includes(m.kind) && isView(m.view));
      const q = { id: idOf(m.id, /^c[1-9]\d{0,5}$/), view: m.view, kind: m.kind, refs: refs(m.refs, m.kind === 'line' ? [2, 2] : [1, 1]) };
      need((q.refs[0].k === 'ring') === (m.kind === 'boltCircle'));   // MW.165
      if (within(m.past, CENTER_LIMITS.past)) q.past = m.past;
      return q;
    });
    if (list.length) out.marks = list;
  }
  if (d.ordinates !== undefined && d.ordinates !== null) {   // MW.188
    need(Array.isArray(d.ordinates) && d.ordinates.length <= MAX_ORDINATES);
    const list = d.ordinates.map((m) => {
      need(m && typeof m === 'object' && m.kind === 'ordinate' && isView(m.view) && (m.axis === 'x' || m.axis === 'y') && (m.side === 1 || m.side === -1));
      need(num(m.offset) && m.offset >= 0 && m.offset <= 3000);
      const q = { id: idOf(m.id, /^o[1-9]\d{0,5}$/), kind: 'ordinate', view: m.view, axis: m.axis, origin: refs([m.origin], [1, 1])[0], points: refs(m.points, [0, MAX_ORD_POINTS]), side: m.side, offset: m.offset };
      if (m.dec !== undefined) { need(Number.isInteger(m.dec) && m.dec >= 0 && m.dec <= 4); q.dec = m.dec; }
      if (m.basic === true) q.basic = true;   // MW.1244
      if (m.jog !== undefined && m.jog !== null) {
        need(typeof m.jog === 'object' && !Array.isArray(m.jog));
        const jog = {};
        for (const [k, v] of Object.entries(m.jog)) { need(/^(0|[1-9]\d{0,2})$/.test(k) && Number(k) <= q.points.length && num(v) && Math.abs(v) <= 3000); jog[k] = v; }
        if (Object.keys(jog).length) q.jog = jog;
      }
      const color = readColor(m.color);
      if (color) q.color = color;
      if (readTextHeight(m.th)) q.th = m.th;   // MW.654
      if (typeof m.src === 'string' && /^[A-Za-z0-9_-]{1,24}$/.test(m.src)) q.src = m.src;   // MW.456
      return q;
    });
    if (list.length) out.ordinates = list;
  }
  if (d.noOverall) out.noOverall = true;
  if (readTextHeight(d.textHeight)) out.textHeight = d.textHeight;   // MW.654
  if (readLabelHeight(d.labelHeight)) out.labelHeight = d.labelHeight;   // MW.724
  const centers = readCenters(d.centers);   // MW.165
  if (centers) out.centers = centers;
  if (d.rings === true) out.rings = true;
}

/** The remembered look of the views (drawing-follow.js, ORS4.15) from a file; a damaged one is dropped. */
export function readStamp(s) {
  const hex = (v) => typeof v === 'string' && /^[0-9a-f]{16}$/.test(v);
  if (!s || typeof s !== 'object' || !['mesh', 'exact'].includes(s.kernel) || !hex(s.part) || !s.views || typeof s.views !== 'object') return null;
  const views = {};
  for (const [k, v] of Object.entries(s.views).slice(0, 80)) if (/^(front|top|right|iso|section|detail|v[1-9]\d{0,4})$/.test(k) && hex(v)) views[k] = v;
  return { kernel: s.kernel, part: s.part, views };
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-dim-store.js (0.12 ORS4.11): the saved list of dimensions and marks (the format is described in drawing-dims.js):
 * reading it from an untrusted file and editing it. It imports only drawing-anchors.js, because part.js reads files through
 * drawing-model.js.
 */
import * as A from './drawing-anchors.js';
import { t } from './i18n.js';

export const DIM_TYPES = ['h', 'v', 'aligned', 'angle', 'radius', 'diameter', 'callout', 'model'];
export const LINEAR = ['h', 'v', 'aligned'];
export const TOL_KINDS = ['sym', 'dev', 'limits', 'fit'];
export const MARK_KINDS = ['center', 'axis', 'line'];
export const MAX_DIMS = 800, MAX_MARKS = 800;
const r3 = (v) => Math.round(v * 1000) / 1000;

// ---------------------------------------------------------------- edits
export const dimById = (d, id) => (d?.dims || []).find((q) => q.id === id) || null;
export const markById = (d, id) => (d?.marks || []).find((q) => q.id === id) || null;
export function nextOf(d, prefix) {   // ORS4.13: drawing-items.js numbers its items here too
  // the same counter as the views and sheets (drawing-model.js newId): an id is never used twice
  const n = Math.max(d.nextId || 1, ...[...(d.views || []), ...(d.sheets || []), ...(d.breaks || []), ...(d.breakouts || []), ...(d.dims || []), ...(d.marks || []), ...(d.items || [])].map((x) => Number(x.id.slice(1)) + 1));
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
export const removeDim = (d, id) => drop(d, 'dims', (q) => q.id !== id);
export const removeMark = (d, id) => drop(d, 'marks', (q) => q.id !== id);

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
        const n = m.type === 'radius' || m.type === 'diameter' || m.type === 'callout' ? [1, 1] : m.type === 'angle' ? [2, 3] : [1, 2];
        q.refs = refs(m.refs, n);
        if (m.last !== undefined) { need(m.last && typeof m.last.text === 'string'); q.last = { text: words(m.last.text, 160) }; }
      }
      if (m.tol !== undefined && m.tol !== null) {
        const o = m.tol;
        need(o && TOL_KINDS.includes(o.kind));
        if (o.kind === 'sym') { need(num(o.v) && o.v >= 0); q.tol = { kind: 'sym', v: o.v }; }
        else if (o.kind === 'fit') q.tol = { kind: 'fit', code: words(o.code, 12) };
        else { need(num(o.plus) && num(o.minus)); q.tol = { kind: o.kind, plus: o.plus, minus: o.minus }; }
      }
      if (m.dec !== undefined) { need(Number.isInteger(m.dec) && m.dec >= 0 && m.dec <= 4); q.dec = m.dec; }
      for (const k of ['pre', 'post']) if (m[k] !== undefined) { const s = words(m[k], 40); if (s) q[k] = s; }
      if (m.paren) q.paren = true;
      return q;
    });
    if (list.length) out.dims = list;
  }
  if (d.marks !== undefined && d.marks !== null) {
    need(Array.isArray(d.marks) && d.marks.length <= MAX_MARKS);
    const list = d.marks.map((m) => {
      need(m && typeof m === 'object' && MARK_KINDS.includes(m.kind) && isView(m.view));
      return { id: idOf(m.id, /^c[1-9]\d{0,5}$/), view: m.view, kind: m.kind, refs: refs(m.refs, m.kind === 'line' ? [2, 2] : [1, 1]) };
    });
    if (list.length) out.marks = list;
  }
  if (d.noOverall) out.noOverall = true;
}

/** The remembered look of the views (drawing-follow.js, ORS4.15) from a file; a damaged one is dropped. */
export function readStamp(s) {
  const hex = (v) => typeof v === 'string' && /^[0-9a-f]{16}$/.test(v);
  if (!s || typeof s !== 'object' || !['mesh', 'exact'].includes(s.kernel) || !hex(s.part) || !s.views || typeof s.views !== 'object') return null;
  const views = {};
  for (const [k, v] of Object.entries(s.views).slice(0, 80)) if (/^(front|top|right|iso|section|detail|v[1-9]\d{0,4})$/.test(k) && hex(v)) views[k] = v;
  return { kernel: s.kernel, part: s.part, views };
}

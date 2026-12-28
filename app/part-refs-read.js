/* SPDX-License-Identifier: Apache-2.0 */
/**
 * part-refs-read.js — the saved form of a reference body of linked faces and curves (0.16 MW.1508; DOM-free, untrusted input;
 * only leaf imports, so that part.js can use it). The fields are described in part-refs.js.
 *
 *   readRefs(raw) → lref | null               readPicks(raw) → [pick]
 */
import { decodeMesh } from './meshimport.js';
import { readRecord, FREE_TYPES } from './part-free.js';

export const MAX_FACES = 500, MAX_CURVES = 3000, MAX_PTS = 240;

const num = (v) => Number.isFinite(v) && Math.abs(v) < 1e12;
const v3 = (a) => (Array.isArray(a) && a.length === 3 && a.every(num) ? [...a] : null);
const str = (s, max = 300) => (typeof s === 'string' ? s.slice(0, max) : '');
const count = (n) => Number.isInteger(n) && n >= 0 && n < 1e9;

function readSurfaceRecord(s) {
  if (!s) return null;
  if (FREE_TYPES.includes(s.type)) return readRecord(s);
  const d = v3(s.d);
  if (s.type === 'plane') return v3(s.n) && v3(s.o) ? { type: 'plane', n: v3(s.n), o: v3(s.o) } : null;
  if (s.type === 'cylinder') return v3(s.o) && d && s.r > 0 ? { type: 'cylinder', o: v3(s.o), d, r: +s.r } : null;
  if (s.type === 'cone') return v3(s.o) && d && s.k > 0 ? { type: 'cone', o: v3(s.o), d, k: +s.k } : null;
  if (s.type === 'sphere') return v3(s.c) && s.r > 0 ? { type: 'sphere', c: v3(s.c), r: +s.r } : null;
  if (s.type === 'torus') return v3(s.c) && d && s.r > 0 && s.R > s.r ? { type: 'torus', c: v3(s.c), d, R: +s.R, r: +s.r } : null;
  return null;
}

/** → the checked body, or null when anything in it is wrong. */
export function readRefs(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.faces) || !Array.isArray(raw.curves) || raw.faces.length > MAX_FACES || raw.curves.length > MAX_CURVES) return null;
  const faces = [], curves = [];
  for (const f of raw.faces) {
    if (!f || !count(f.n)) return null;
    try { decodeMesh(f.mesh); } catch { return null; }
    faces.push({ n: f.n, label: str(f.label, 200), s: readSurfaceRecord(f.s), mesh: { nv: f.mesh.nv, nt: f.mesh.nt, v: f.mesh.v, i: f.mesh.i } });
  }
  for (const c of raw.curves) {
    if (!c || !count(c.n) || !['line', 'circle', 'curve'].includes(c.type) || !v3(c.a) || !v3(c.b) || !v3(c.at)) return null;
    if (!Array.isArray(c.pts) || c.pts.length < 2 || c.pts.length > MAX_PTS || !c.pts.every(v3)) return null;
    const circ = c.type === 'circle' && c.circ && v3(c.circ.c) && v3(c.circ.n) && c.circ.r > 0 ? { c: v3(c.circ.c), n: v3(c.circ.n), r: +c.circ.r } : null;
    if (c.type === 'circle' && !circ) return null;
    curves.push({ n: c.n, ...(count(c.of) ? { of: c.of, tag: /^[A-Za-z0-9_]{1,90}$/.test(c.tag) ? c.tag : String(curves.length) } : {}), label: str(c.label, 200), type: c.type, a: v3(c.a), b: v3(c.b), at: v3(c.at), ...(circ ? { circ } : {}), pts: c.pts.map(v3) });
  }
  if (!faces.length && !curves.length) return null;
  const lost = Array.isArray(raw.lost) ? raw.lost.slice(0, 50).map((x) => str(x, 300)).filter(Boolean) : [];
  return { faces, curves, nn: count(raw.nn) ? raw.nn : faces.length + curves.length, ...(lost.length ? { lost } : {}) };
}
export function readPicks(raw) {
  const out = [];
  for (const p of Array.isArray(raw) ? raw.slice(0, MAX_FACES + MAX_CURVES) : []) {
    if (!p || !count(p.n)) continue;
    const base = { n: p.n, ...(p.label ? { label: str(p.label, 200) } : {}) };
    const line = Array.isArray(p.line) && p.line.length <= 20 && JSON.stringify(p.line).length < 600 ? { line: p.line } : {};
    if (p.k === 'face' && v3(p.at) && typeof p.name === 'string') out.push({ k: 'face', ...base, body: str(p.body, 1010), name: str(p.name), at: v3(p.at), ...line });
    else if (p.k === 'edge' && v3(p.at) && Array.isArray(p.faces) && p.faces.length === 2) out.push({ k: 'edge', ...base, faces: p.faces.map((x) => str(x)), at: v3(p.at), ...(Array.isArray(p.lines) && JSON.stringify(p.lines).length < 600 ? { lines: p.lines } : {}) });
    else if (p.k === 'sketch') out.push({ k: 'sketch', ...base, sketch: str(p.sketch, 40), ent: str(p.ent, 40) });
    else if (p.k === 'curve') out.push({ k: 'curve', ...base, item: str(p.item, 80) });
  }
  return out;
}


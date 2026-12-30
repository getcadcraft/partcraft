/* SPDX-License-Identifier: Apache-2.0 */
/**
 * part-pmi-out.js — MW.1365: the part's datums, tolerance frames, size notes and dimensions written into an exported STEP file as data
 * tied to their faces (DOM-free). step/pmi-write.js writes the records; this file says which face of the file each one stands on.
 *
 *   writePmi(text, { part, regen, faceIds?, edgeIds?, at? }) → { text, counts, leftOut: [{ id, why, letter? }] } | { why }
 *       faceIds / edgeIds: from step-exact.js (the file written from this very `regen`). Without them (the Exact Solids and OpenCascade
 *       writers) each face is found in the written file by where it lies.
 *   hasPmiToWrite(part) → is there anything on the part to write
 */
import * as TR from './topo-refs.js';
import * as D from './part-dimensions.js';
import { pmiRecords, frameOfStep, addPmi } from './step/pmi-write.js';
import { readStep } from './step/read.js';

export const hasPmiToWrite = (part) => (part.annotations || []).length > 0;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const zUp = (p) => [p[0], -p[2], p[1]];   // the turn every PartCraft STEP writer makes (part Y up → file Z up)

/** Squared distance from p to triangle abc (Ericson, Real-Time Collision Detection 5.1.5). */
function dist2(p, a, b, c) {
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

/** A point on face `index` of the rebuild: the middle of its largest triangle (a plane face's own middle may lie in a hole). */
function pointOn(regen, index) {
  const { positions: P, indices: I, triFace } = regen.mesh;
  let best = null, area = -1;
  for (let t = 0; t * 3 < I.length; t++) {
    if (triFace[t] !== index) continue;
    const v = [0, 1, 2].map((k) => { const i = I[t * 3 + k] * 3; return [P[i], P[i + 1], P[i + 2]]; });
    const n = cross(sub(v[1], v[0]), sub(v[2], v[0])), a = Math.hypot(...n);
    if (a > area) { area = a; best = { p: [0, 1, 2].map((k) => (v[0][k] + v[1][k] + v[2][k]) / 3), n: unit(n) }; }
  }
  return best;
}

/** Finds a face of the written file by a point on it and the way it faces → (index) => [instance numbers]. */
function finderIn(text, regen) {
  let solids = null, tol = 0;
  const read = () => {
    solids = readStep(new TextEncoder().encode(text)).solids;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const s of solids) for (let i = 0; i < s.positions.length; i++) { const k = i % 3, v = s.positions[i]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
    tol = Math.max(0.02, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) * 2e-3);
  };
  return (index) => {
    if (!solids) read();
    const on = pointOn(regen, index);
    if (!on) return [];
    const p = zUp(on.p), n = zUp(on.n);
    let found = null, best = tol * tol;
    for (const s of solids) {
      const P = s.positions, I = s.indices;
      for (let t = 0; t * 3 < I.length; t++) {
        const v = [0, 1, 2].map((k) => { const i = I[t * 3 + k] * 3; return [P[i], P[i + 1], P[i + 2]]; });
        const d = dist2(p, v[0], v[1], v[2]);
        if (d > best) continue;
        if (Math.abs(dot(unit(cross(sub(v[1], v[0]), sub(v[2], v[0]))), n)) < 0.9) continue;   // the face the point is on, not its neighbor at an edge
        best = d; found = s.faceIds[s.triFace[t]];
      }
    }
    return found === null || found === undefined ? [] : [found];
  };
}

export function writePmi(text, { part, regen, faceIds = null, edgeIds = null, at = null }) {   // at (MW.1603): `regen` with its mesh where the file has it
  const frame = frameOfStep(text);
  if (frame.why) return { why: frame.why };
  const tbl = TR.tables(regen);
  const seek = finderIn(text, at || regen);
  const find = faceIds ? (i) => faceIds.get(i) || seek(i) : seek;   // (a face written as flat facets is in no list: it is found by where it lies)
  const memo = new Map();
  const faceItems = (rec) => { let got = memo.get(rec.index); if (!got) memo.set(rec.index, got = find(rec.index)); return got.length ? { items: got } : { why: 'no_face' }; };
  const byName = (name) => tbl.faces.find((f) => f.name === name);
  const edgeItems = (rec) => {
    if (!edgeIds) return { why: 'edge' };
    const [a, b] = (rec.faces || []).map((n) => byName(n)?.index);
    const got = edgeIds.get([a, b].sort((x, y) => x - y).join('|'));
    return got ? { items: got } : { why: 'edge' };
  };
  /** A reference of an annotation or a dimension → the faces (or edges) of the file it stands on. */
  const itemsOf = (kind, ref) => {
    const rec = TR.find(kind, tbl, ref);
    if (!rec) return { why: 'lost' };
    if (kind === 'vertex') return { why: 'vertex' };
    if (kind === 'face') return faceItems(rec);
    if (rec.circ) {   // a hole or boss edge stands for the round face it closes
      const round = (rec.faces || []).map(byName).find((f) => f && f.type === 'cylinder' && Math.abs(f.r - rec.circ.r) <= 1e-6 * Math.max(1, rec.circ.r));
      if (round) return faceItems(round);
    }
    return edgeItems(rec);
  };
  /** The two flat faces at the ends of a straight edge (a length is the distance between them), or null. */
  const ends = (item) => {
    const m = item.refs[0], rec = TR.find(m.kind, tbl, m.ref);
    if (!rec || rec.circ || !rec.a) return null;
    const u = unit(sub(rec.b, rec.a));
    const at = (p) => tbl.faces.find((f) => f.type === 'plane' && f.n && Math.abs(dot(unit(f.n), u)) > 0.99999 && !(rec.faces || []).includes(f.name)
      && tbl.vertices.some((v) => v.faces.includes(f.name) && Math.hypot(...sub(v.at, p)) < 1e-6));
    const a = at(rec.a), b = at(rec.b);
    return a && b && a !== b ? [a, b] : null;
  };
  const ids = {
    ...frame,
    target(a, slot) {
      if (a.kind === 'dim') {
        const two = a.mode === 'length' ? ends(a) : null;
        if (two) return faceItems(two[slot]);
        const m = a.refs[slot];
        return m ? itemsOf(m.kind, m.ref) : { why: 'no_face' };
      }
      if (a.kind === 'ord') { const m = slot === 'origin' ? a.origin : a.members[+slot.slice(1) - 1]; return m ? itemsOf(m.kind, m.ref) : { why: 'no_face' }; }
      return itemsOf(a.on.kind, a.on.ref);
    },
    measure(a) {
      const m = D.measureDim(a, tbl);
      return m.error || m.lost ? { why: 'lost' } : { value: m.value, ...(a.mode === 'length' && ends(a) ? { ends: true } : {}) };
    },
    series(a) {
      const m = D.measureOrd(a, tbl);
      if (m.error) return { why: 'lost' };
      return { values: m.values.map((v, i) => ({ i, value: v.value })).filter((v) => v.i > 0) };
    },
  };
  const all = part.annotations || [];
  const got = pmiRecords(all.filter((a) => a.kind !== 'dim' && a.kind !== 'ord'), all.filter((a) => a.kind === 'dim' || a.kind === 'ord'), ids, { next: frame.next });
  return { text: addPmi(text, got.lines), counts: got.counts, leftOut: got.leftOut };
}

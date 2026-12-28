/* SPDX-License-Identifier: Apache-2.0 */
/**
 * motion-trace-read.js — the kept paths of an assembly file (`asm.traces`, 0.14 MW.262). DOM-free, no imports, so assembly.js can use it.
 *
 *   trace = { id: 't<n>', name, point: { inst, at: [x,y,z] | null (middle of the part), face?, off? }, study: { joint, key, from, to,
 *             duration, steps, law, stop?, stopVolume?, stopIgnore? }, relativeTo: inst | null, frame?: [16] (that part when kept),
 *             pts: [[x,y,z]…] mm (world, or the own coordinates of `relativeTo`), t: [seconds…], hidden?, stale? }
 *   readTraces(raw, take) → { traces, maxRef }   A trace whose part or joint is gone is KEPT (it is marked in the app, never dropped);
 *   maxRef is the highest part or joint number a trace names, so a new part never takes a deleted part's id.
 */
export const MAX_TRACES = 50;
export const MAX_TRACE_POINTS = 5000;

const fin = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e9;
const vec = (a, n = 3) => Array.isArray(a) && a.length === n && a.every(fin);
const ref = (v, letter) => typeof v === 'string' && new RegExp('^' + letter + '\\d{1,9}$').test(v);

export function readTraces(raw, take) {
  const traces = [];
  let maxRef = 0;
  const seen = (id) => { maxRef = Math.max(maxRef, +id.slice(1)); return id; };
  for (const r of Array.isArray(raw) ? raw.slice(0, MAX_TRACES) : []) {
    const p = r?.point, s = r?.study;
    if (!r || !p || !s || !ref(r.id, 't') || !ref(p.inst, 'i') || !ref(s.joint, 'j')) continue;
    if (!Array.isArray(r.pts) || r.pts.length < 1 || r.pts.length > MAX_TRACE_POINTS || !r.pts.every((q) => vec(q))) continue;
    if (!Array.isArray(r.t) || r.t.length !== r.pts.length || !r.t.every(fin)) continue;
    if (![s.from, s.to, s.duration, s.steps].every(fin)) continue;
    const rel = ref(r.relativeTo, 'i') ? seen(r.relativeTo) : null;
    traces.push({
      id: take(r.id, /^t\d{1,9}$/),
      name: typeof r.name === 'string' && r.name.trim() ? r.name.slice(0, 80) : r.id,
      point: { inst: seen(p.inst), at: vec(p.at) ? [...p.at] : null, ...(typeof p.face === 'string' && vec(p.off) ? { face: p.face.slice(0, 300), off: [...p.off] } : {}) },
      study: {
        joint: seen(s.joint), key: typeof s.key === 'string' && /^[a-z]{1,12}$/i.test(s.key) ? s.key : null, from: s.from, to: s.to, duration: s.duration, steps: s.steps,
        law: typeof s.law === 'string' && /^[a-z-]{1,16}$/.test(s.law) ? s.law : 'linear',
        ...(s.stop === true ? { stop: true, stopVolume: fin(s.stopVolume) ? s.stopVolume : 0.01, stopIgnore: (Array.isArray(s.stopIgnore) ? s.stopIgnore : []).filter((q) => Array.isArray(q) && q.length === 2 && q.every((x) => ref(x, 'i'))).slice(0, 200).map((q) => [q[0], q[1]]) } : {}),
      },
      relativeTo: rel, ...(vec(r.frame, 16) ? { frame: [...r.frame] } : {}),
      pts: r.pts.map((q) => [q[0], q[1], q[2]]), t: [...r.t],
      ...(Number.isInteger(r.samples) && r.samples >= 1 && r.samples <= 100000 ? { samples: r.samples } : {}),
      ...(r.hidden === true ? { hidden: true } : {}), ...(r.stale === true ? { stale: true } : {}),
    });
  }
  return { traces, maxRef };
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * fastener-check.js — 0.14 MW.569: for a screw, the preload, the tightening torque and the thread a tapped hole needs.
 * DOM-free, no geometry. Our own code from textbook formulas; it is not a design check of the joint (no loads in use, fatigue,
 * gaskets, inserts, hole clearance or friction scatter). Every result carries the inputs it was worked from.
 *
 *   CLASSES.metric / CLASSES.inch · CONDITIONS · TAPS · SHARE (default, min, max) · defaultClass(series)
 *   classData(cls) → { cls, series, tensile, yield|null, proof|null, proofRule } (MPa)  or null for an unknown class
 *   stressArea(d, P) → mm²   As = π/4 (d − 0.9382 P)²
 *   checkScrew({ series, d, P, cls?, cond?, share?, tapped?, engaged?, tapYield?, tapName? }) → result (see below)
 *   cleanCheck(raw) → { cls?, cond?, share?, tap? } | null     what a file may carry (untrusted); absent fields mean the defaults
 *
 * Formulas (d nominal diameter, P pitch, mm; MPa; N):
 *   tensile = first number × 100 (metric 4.6 … 12.9), yield = tensile × second number / 10; stainless A2-70, A4-80: the number is
 *     the tensile strength in tens of MPa, and no yield rule is stated here, so no proof, preload or torque is worked for them.
 *   proof is taken as 0.9 × yield (a stated approximation); inch grades use the published tensile and proof of SAE 5 and 8.
 *   preload F = share × proof × As · torque T = K d F, K 0.20 dry, 0.15 oiled, 0.12 coated; shown with ±25 % ("a hand wrench").
 *   engagement: length so the screw breaks before the thread strips, with the simplified shear areas per length
 *     external 0.5 π (d − 0.64952 P), internal 0.5 π d, shear strength 0.6 × tensile (screw) and 0.6 × yield (tapped material);
 *     needed = the larger of the two lengths, never less than 0.8 d.
 */
import { materialById } from './materials.js';

export const CLASSES = { metric: ['4.6', '8.8', '10.9', '12.9', 'A2-70', 'A4-80'], inch: ['sae5', 'sae8'] };
export const CONDITIONS = { dry: 0.20, oiled: 0.15, coated: 0.12 };   // the nut factor K
export const SHARE = { def: 0.75, min: 0.5, max: 0.9 };
export const PROOF_OF_YIELD = 0.9;
export const WRENCH = 0.25;
export const MIN_ENGAGE_D = 0.8;
export const SHEAR = 0.6;
export const KSI = 6.894757;   // MPa per ksi
// the three rows asked for when a tapped part has no material (rows of materials.js)
export const TAPS = { steel: 'steel', aluminium: 'al6061', plastic: 'abs' };
const INCH = { sae5: { tensile: 120, proof: 85 }, sae8: { tensile: 150, proof: 120 } };   // ksi, the common published values

export const defaultClass = (series) => (series === 'inch' ? 'sae5' : '8.8');
export const seriesOfClass = (cls) => (INCH[cls] ? 'inch' : 'metric');

export function classData(cls) {
  if (INCH[cls]) return { cls, series: 'inch', tensile: INCH[cls].tensile * KSI, yield: null, proof: INCH[cls].proof * KSI, proofRule: 'published' };
  let m = /^([1-9]|1[0-2])\.([1-9])$/.exec(cls);
  if (m && CLASSES.metric.includes(cls)) {
    const tensile = Number(m[1]) * 100, y = tensile * Number(m[2]) / 10;
    return { cls, series: 'metric', tensile, yield: y, proof: PROOF_OF_YIELD * y, proofRule: 'yield' };
  }
  m = /^A[24]-(\d+)$/.exec(cls);
  if (m && CLASSES.metric.includes(cls)) return { cls, series: 'metric', tensile: Number(m[1]) * 10, yield: null, proof: null, proofRule: 'none' };
  return null;
}

export const stressArea = (d, P) => Math.PI / 4 * (d - 0.9382 * P) ** 2;
const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

/** What a file may carry for one screw. Absent or bad parts are left out (the defaults then apply). */
export function cleanCheck(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {};
  if (typeof raw.cls === 'string' && classData(raw.cls)) out.cls = raw.cls;
  if (typeof raw.cond === 'string' && Object.hasOwn(CONDITIONS, raw.cond)) out.cond = raw.cond;
  if (num(raw.share, SHARE.min, SHARE.max)) out.share = raw.share;
  if (typeof raw.tap === 'string' && Object.hasOwn(TAPS, raw.tap)) out.tap = raw.tap;
  return Object.keys(out).length ? out : null;
}

/**
 * → { ok, series, cls, cond, share, K, d, P, As, tensile, yield, proof, proofRule, preload (N)|null, torque (N·m)|null,
 *     range: [lo, hi]|null, engagement: { state: 'none'|'ok'|'short'|'unknown', needed?, there?, short?, simplified: true,
 *     external?, internal?, tapYield?, tapName? }, inputs: {…}, notes: [key] }
 */
export function checkScrew(q) {
  const series = q.series === 'inch' ? 'inch' : 'metric';
  const c = classData(q.cls && seriesOfClass(q.cls) === series ? q.cls : defaultClass(series));
  const cond = Object.hasOwn(CONDITIONS, q.cond) ? q.cond : 'dry';
  const share = num(q.share, SHARE.min, SHARE.max) ? q.share : SHARE.def;
  const K = CONDITIONS[cond], { d, P } = q;
  const notes = [];
  const out = { ok: false, series, cls: c.cls, cond, share, K, d, P, tensile: c.tensile, yield: c.yield, proof: c.proof, proofRule: c.proofRule, notes,
    preload: null, torque: null, range: null, As: null, engagement: { state: 'none', simplified: true } };
  if (!(d > 0) || !(P > 0) || d <= 0.9382 * P) { notes.push('fcheck.note.size'); return out; }
  const As = stressArea(d, P);
  out.As = As;
  if (c.proof !== null) {
    out.preload = share * c.proof * As;
    out.torque = K * d * out.preload / 1000;
    out.range = [out.torque * (1 - WRENCH), out.torque * (1 + WRENCH)];
    notes.push(c.proofRule === 'yield' ? 'fcheck.note.proof_yield' : 'fcheck.note.proof_published');
  } else notes.push('fcheck.note.no_proof');
  if (series === 'inch') notes.push('fcheck.note.inch');
  if (q.tapped) {
    const e = out.engagement;
    e.there = Number.isFinite(q.engaged) ? q.engaged : null;
    if (!(q.tapYield > 0)) { e.state = 'unknown'; e.tapName = q.tapName || null; }
    else {
      const Ft = c.tensile * As;
      const aExt = 0.5 * Math.PI * (d - 0.64952 * P), aInt = 0.5 * Math.PI * d;
      e.external = Ft / (SHEAR * c.tensile * aExt);
      e.internal = Ft / (SHEAR * q.tapYield * aInt);
      e.needed = Math.max(e.external, e.internal, MIN_ENGAGE_D * d);
      e.tapYield = q.tapYield; e.tapName = q.tapName || null;
      if (e.there === null) e.state = 'unknown';
      else if (e.there + 1e-9 >= e.needed) e.state = 'ok';
      else { e.state = 'short'; e.short = e.needed - e.there; }
    }
  }
  out.ok = true;
  out.inputs = { d, P, cls: c.cls, cond, K, share, tensile: c.tensile, proof: c.proof };
  return out;
}

/** The yield (MPa) of one of the three asked-for rows, or null. */
export function tapYield(key) { const m = materialById(TAPS[key] || ''); return m ? { yield: m.yield, id: m.id } : null; }

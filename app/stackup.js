/* SPDX-License-Identifier: Apache-2.0 */
/**
 * stackup.js — tolerance stack-ups in an assembly (0.6 LC.18, session `lc-make`). DOM-free.
 *
 * A chain of dimensions, measured along one direction, closes on a gap (or any result dimension). Each link is a part's
 * dimension or an interface between two parts; each has a nominal, which way it adds, and a tolerance.
 *
 *   stack = { id 's<n>', name, dir: [x, y, z] (unit, assembly coordinates), spec: { min?, max? } | null (the gap's limits, mm),
 *             links: [link] }
 *   link  = { id 'l<n>', label, inst (assembly instance id | null), sign +1 | −1 (which way it adds round the loop),
 *             nominal (mm ≥ 0), up, lo (the deviations, mm: +0.1 / −0.05; up ≥ lo), sens (sensitivity, default 1),
 *             source 'typed' | 'gdt' | 'general' | 'interface' | 'measured' | 'dim', ref? (the GD&T note id or the general text) }
 *
 *   analyze(stack) → { nominal, mean, wc: {tol, min, max}, rss: {tol, sigma, min, max}, rows (ranked), spec checks }
 *     link i: a = sign·sens, mean m = nominal + (up + lo)/2, half tolerance t = (up − lo)/2.
 *     gap nominal Σ a·nominal, gap mean Σ a·m (unequal deviations shift the mean: the textbook "mean shift").
 *     worst case ± Σ|a|t;  RSS ± √Σ(a t)², each tolerance taken as ±3σ of a normal spread round its mean (σ = t/3).
 *     contributions: worst case |a|t / Σ|a|t, RSS (a t)² / Σ(a t)²; rows ranked by their RSS share, then worst case.
 *     against spec: worst case in or out; RSS: the share of assemblies expected outside the limits (normal), in ppm.
 *   fromPicks(picks, dir) → links   picks [{inst, at: [x, y, z] (assembly coordinates), label}] in the order clicked: s = dir·at;
 *     between picks on one instance a part dimension (nominal |Δs|, sign of Δs), between instances an interface (tolerance 0)
 *   GDT_CHAR → how a feature control frame's tolerance enters a stack; fromGdt(note) → { up, lo, kind, words[] } | null
 *   generalTol(text, nominal) → { up, lo, rule } | null   "±0.1", "+0.2/-0.1", "ISO 2768-m" (f, m, c, v; Table 1 linear)
 *   readStackups(raw, instIds) → [stack]   untrusted (a file): bad links dropped, numbers range-checked, at most 50 × 100
 *   Vector stacks (0.8 STACK-DIR): a chain whose links run in different directions. stack.outputs = [{ id 'o<n>', name, dir (unit), spec? }]
 *     (the directions the gap is judged along: X, Y, Z, an angle in the XY plane, the nominal gap itself); each link may carry
 *     dir (unit, the way it runs, sign applies) and ang { axis: [x, y, z], up, lo } (degrees: the link swings about its start,
 *     a hinge or a drawing's angular tolerance). Per output d, link i enters as a 1-D link with sensitivity u_i·d, and its swing as an extra
 *     link of ℓ·((axis × u)·d)·Δθ (first order, small angles) — the same analyze() runs on it, so a collinear vector stack and a
 *     1-D stack agree to the last digit. analyzeVector(stack) → { gap: nominal gap vector, outputs: [analyze result + id, name, dir] }.
 *     fromPicks3(picks) → links straight from pick to pick (3-D lengths); directionsFor('xy' | 'xyz' | angle…) → outputs.
 *   normalTail(z) = P(Z > z) · csv(stack, res) → text (RFC 4180, a leading ' before = + − @)
 */
import { t } from './i18n.js';
import { cross3 as cross, dot3 as dot } from './geom-vec.js';   // shared helpers (0.11 PERF.74; tools/perf/util-copies.mjs)
import { csvCell as cell } from './util.js';   // shared helpers (0.11 PERF.74; tools/perf/util-copies.mjs)

export const LIMITS = { stacks: 50, links: 100, mm: 1e6, tol: 1e4, label: 80, name: 60, outputs: 8 };
export const SOURCES = ['typed', 'gdt', 'general', 'interface', 'measured', 'dim'];   // 'dim' (0.16 MW.1128): tied to a drawing dimension, ref = its id (stack-follow.js); an older build reads it as typed

// ------------------------------------------------------------------------------------------------ analysis

/** P(Z > z) for a standard normal (erfc, fractional error < 1.2e-7 everywhere: Numerical Recipes' erfcc). */
export function normalTail(z) {
  const x = z / Math.SQRT2, ax = Math.abs(x);
  const k = 1 / (1 + 0.5 * ax);
  const r = k * Math.exp(-ax * ax - 1.26551223 + k * (1.00002368 + k * (0.37409196 + k * (0.09678418 + k * (-0.18628806 + k * (0.27886807 + k * (-1.13520398 + k * (1.48851587 + k * (-0.82215223 + k * 0.17087277)))))))));
  const erfc = x >= 0 ? r : 2 - r;
  return erfc / 2;
}

export function analyze(stack) {
  const rows = [];
  let nominal = 0, mean = 0, wc = 0, ss = 0;
  for (const l of stack.links || []) {
    const a = (l.sign < 0 ? -1 : 1) * (Number.isFinite(l.sens) ? l.sens : 1);
    const m = l.nominal + (l.up + l.lo) / 2, tt = (l.up - l.lo) / 2;
    nominal += a * l.nominal; mean += a * m; wc += Math.abs(a) * tt; ss += (a * tt) ** 2;
    rows.push({ link: l, a, mean: m, t: tt, wc: Math.abs(a) * tt, rss2: (a * tt) ** 2 });
  }
  const rss = Math.sqrt(ss);
  for (const r of rows) { r.wcShare = wc > 0 ? r.wc / wc : 0; r.rssShare = ss > 0 ? r.rss2 / ss : 0; }
  const ranked = rows.slice().sort((x, y) => y.rssShare - x.rssShare || y.wcShare - x.wcShare);
  ranked.forEach((r, i) => { r.rank = i + 1; });
  const out = { nominal, mean, wc: { tol: wc, min: mean - wc, max: mean + wc }, rss: { tol: rss, sigma: rss / 3, min: mean - rss, max: mean + rss }, rows: ranked };
  const sp = stack.spec;
  if (sp && (Number.isFinite(sp.min) || Number.isFinite(sp.max))) {
    const lo = Number.isFinite(sp.min) ? sp.min : -Infinity, hi = Number.isFinite(sp.max) ? sp.max : Infinity;
    const sigma = rss / 3;
    const below = Number.isFinite(lo) ? (sigma > 0 ? normalTail((mean - lo) / sigma) : (mean < lo ? 1 : 0)) : 0;
    const above = Number.isFinite(hi) ? (sigma > 0 ? normalTail((hi - mean) / sigma) : (mean > hi ? 1 : 0)) : 0;
    out.spec = {
      min: lo, max: hi,
      wcOk: out.wc.min >= lo - 1e-12 && out.wc.max <= hi + 1e-12,
      rssOk: out.rss.min >= lo - 1e-12 && out.rss.max <= hi + 1e-12,
      below, above, ppm: (below + above) * 1e6,
    };
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ building a chain

/** Picks in the order clicked → links (see the header). */
export function fromPicks(picks, dir, labels = {}) {
  const d = unit(dir);
  const links = [];
  for (let i = 0; i + 1 < picks.length; i++) {
    const a = picks[i], b = picks[i + 1];
    const ds = dot(d, b.at) - dot(d, a.at);
    const same = a.inst === b.inst;
    const nominal = round(Math.abs(ds));
    links.push({
      id: 'l' + (i + 1), label: same ? (labels.part ? labels.part(a, b) : (a.label || '') + ' → ' + (b.label || '')) : (labels.iface ? labels.iface(a, b) : ''),
      inst: same ? a.inst : null, sign: ds < 0 ? -1 : 1, nominal, up: 0, lo: 0, sens: 1, source: same ? 'measured' : 'interface',
    });
  }
  return links;
}
export const unit = (v) => { const L = Math.hypot(v[0], v[1], v[2]); return L > 1e-12 ? [v[0] / L, v[1] / L, v[2] / L] : [1, 0, 0]; };
const round = (v) => Math.round(v * 1e9) / 1e9;

// ------------------------------------------------------------------------------------------------ vector stacks (STACK-DIR)

const RAD = Math.PI / 180;
export const isVector = (stack) => !!(stack.outputs && stack.outputs.length) || (stack.links || []).some((l) => l.dir);

/** The output directions of a kind: 'x', 'xy', 'xyz', or a number (degrees from X in the XY plane), several joined by arrays. */
export function directionsFor(kind, names = {}) {
  const AX = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
  const list = Array.isArray(kind) ? kind : typeof kind === 'number' ? [kind] : String(kind).split('');
  return list.map((k, i) => (typeof k === 'number'
    ? { id: 'o' + (i + 1), name: names[k] || k + '°', dir: [Math.cos(k * RAD), Math.sin(k * RAD), 0], spec: null }
    : { id: 'o' + (i + 1), name: names[k] || k.toUpperCase(), dir: AX[k], spec: null }));
}

/** Per output direction, the 1-D stack the same analyze() takes: link i has sensitivity u_i·d, a swing is an extra link. */
export function projected(stack, d) {
  const links = [];
  for (const l of stack.links || []) {
    const u0 = l.dir ? unit(l.dir) : [1, 0, 0], g = l.sign < 0 ? -1 : 1;
    const u = u0.map((v) => v * g);
    links.push({ ...l, sign: 1, sens: dot(u, d) * (Number.isFinite(l.sens) ? l.sens : 1) });
    if (l.ang && (l.ang.up || l.ang.lo)) {
      const w = cross(unit(l.ang.axis || [0, 0, 1]), u), c = l.nominal * dot(w, d);   // mm per radian along d
      const hi = c * l.ang.up * RAD, lo = c * l.ang.lo * RAD;
      links.push({ id: l.id + 'a', label: (l.label || '') + ' ∠', inst: l.inst, sign: 1, nominal: 0, up: Math.max(hi, lo), lo: Math.min(hi, lo), sens: 1, source: 'typed', swing: true });
    }
  }
  return { ...stack, dir: d, links };
}

export function analyzeVector(stack) {
  const gap = [0, 0, 0];
  for (const l of stack.links || []) { const u = l.dir ? unit(l.dir) : [1, 0, 0], g = (l.sign < 0 ? -1 : 1) * l.nominal; for (let k = 0; k < 3; k++) gap[k] += g * u[k]; }
  const outs = (stack.outputs && stack.outputs.length ? stack.outputs : directionsFor('xy')).slice();
  const L = Math.hypot(...gap);
  if (L > 1e-9 && !outs.some((o) => o.id === 'gap')) outs.push({ id: 'gap', name: 'gap', dir: gap.map((v) => v / L), spec: null, resultant: true });
  return { gap, gapLength: L, outputs: outs.map((o) => ({ id: o.id, name: o.name, dir: unit(o.dir), ...analyze({ ...projected(stack, unit(o.dir)), spec: o.spec || null }) })) };
}

/** Picks → links straight from one pick to the next, as the vector between them (assembly coordinates, 3-D length). */
export function fromPicks3(picks, labels = {}) {
  const links = [];
  for (let i = 0; i + 1 < picks.length; i++) {
    const a = picks[i], b = picks[i + 1], v = [b.at[0] - a.at[0], b.at[1] - a.at[1], b.at[2] - a.at[2]], len = Math.hypot(...v);
    const same = a.inst === b.inst;
    links.push({ id: 'l' + (i + 1), label: same ? (labels.part ? labels.part(a, b) : (a.label || '') + ' → ' + (b.label || '')) : (labels.iface ? labels.iface(a, b) : ''),
      inst: same ? a.inst : null, sign: 1, nominal: round(len), dir: len > 1e-12 ? v.map((q) => round(q / len)) : [1, 0, 0], up: 0, lo: 0, sens: 1, source: same ? 'measured' : 'interface' });
  }
  return links;
}

// ------------------------------------------------------------------------------------------------ tolerances from the parts

/**
 * How each GD&T characteristic (gdt.js, ASME Y14.5) enters a one-direction stack. All give ± half the tolerance zone at the
 * controlled surface or axis; the kind decides the words shown:
 *   location / profile / runout: the surface or axis may lie anywhere in the zone — ±tol/2 (position and runout zones are
 *     round: along any one direction the axis still moves ±tol/2).
 *   orientation: the surface may tilt within the zone — ±tol/2 where the stack meets it, inside the size tolerance.
 *   form: usually inside the size tolerance already (Rule #1) — add it only when the stack meets the surface at a high point.
 * Material condition modifiers (Ⓜ, Ⓛ): the zone is taken at its stated size; the bonus a feature gains away from MMC/LMC is
 * not counted (say so). */
export const GDT_CHAR = {
  position: 'location', concentricity: 'location', symmetry: 'location',
  profileSurface: 'profile', profileLine: 'profile',
  circularRunout: 'runout', totalRunout: 'runout',
  perpendicularity: 'orientation', parallelism: 'orientation', angularity: 'orientation',
  flatness: 'form', straightness: 'form', circularity: 'form', cylindricity: 'form',
};

export function fromGdt(note) {
  if (!note || note.kind !== 'fcf' || !(note.tol > 0) || !GDT_CHAR[note.char]) return null;
  const kind = GDT_CHAR[note.char], h = note.tol / 2;
  const words = [t('stack.gdt.' + kind)];
  if (note.mod === 'M' || note.mod === 'L') words.push(t('stack.gdt.bonus'));
  return { up: h, lo: -h, kind, words };
}

/** ISO 2768-1 Table 1, linear dimensions: the permissible deviation (±) per tolerance class and nominal range. */
export const ISO2768 = {
  ranges: [3, 6, 30, 120, 400, 1000, 2000, 4000],   // upper ends; the first range starts at 0.5
  f: [0.05, 0.05, 0.1, 0.15, 0.2, 0.3, 0.5, null],
  m: [0.1, 0.1, 0.2, 0.3, 0.5, 0.8, 1.2, 2],
  c: [0.2, 0.3, 0.5, 0.8, 1.2, 2, 3, 4],
  v: [null, 0.5, 1, 1.5, 2.5, 4, 6, 8],
};

/** A title block's general tolerance → the deviations for one nominal size, or null when it says nothing usable. */
export function generalTol(text, nominal) {
  const s = String(text || '').replace(/−/g, '-').replace(/,/g, '.').trim();
  if (!s) return null;
  let m = /2768\s*[-–]?\s*([fmcv])\b/i.exec(s) || /2768\s*[-–]?\s*([fmcv])[hkl]?\b/i.exec(s);
  if (m) {
    const cls = m[1].toLowerCase(), n = Math.abs(nominal);
    if (n < 0.5 || n > 4000) return null;
    const i = ISO2768.ranges.findIndex((hi) => n <= hi);
    const dev = ISO2768[cls][i];
    return dev == null ? null : { up: dev, lo: -dev, rule: 'ISO 2768-' + cls };
  }
  m = /(?:±|\+\/-|\+-)\s*(\d*\.?\d+)/.exec(s);
  if (m) { const v = parseFloat(m[1]); return v >= 0 && v <= LIMITS.tol ? { up: v, lo: -v, rule: '±' + v } : null; }
  m = /\+\s*(\d*\.?\d+)\s*\/?\s*-\s*(\d*\.?\d+)/.exec(s);
  if (m) { const u = parseFloat(m[1]), l = parseFloat(m[2]); return u <= LIMITS.tol && l <= LIMITS.tol ? { up: u, lo: -l, rule: '+' + u + '/-' + l } : null; }
  return null;
}

// ------------------------------------------------------------------------------------------------ files

const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : null);
const text = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, max) : '');

/** Stack-ups read from a file (untrusted). instIds: the assembly's instance ids (a link to a missing one keeps its numbers). */
export function readStackups(raw, instIds = []) {
  if (!Array.isArray(raw)) return [];
  const ids = new Set(instIds);
  const out = [];
  for (const s of raw.slice(0, LIMITS.stacks)) {
    if (!s || typeof s !== 'object') continue;
    const vec3 = (v) => Array.isArray(v) && v.length === 3 && v.every((q) => num(q, -1e6, 1e6) !== null) && Math.hypot(...v) >= 1e-9;
    const outsRaw = Array.isArray(s.outputs) ? s.outputs.slice(0, LIMITS.outputs) : [];
    if (!vec3(s.dir) && !outsRaw.length) continue;
    const links = [];
    for (const l of (Array.isArray(s.links) ? s.links : []).slice(0, LIMITS.links)) {
      if (!l || typeof l !== 'object') continue;
      const nominal = num(l.nominal, 0, LIMITS.mm), up = num(l.up, -LIMITS.tol, LIMITS.tol), lo = num(l.lo, -LIMITS.tol, LIMITS.tol);
      if (nominal === null || up === null || lo === null || up < lo) continue;
      const sens = l.sens === undefined ? 1 : num(l.sens, -100, 100);
      if (sens === null) continue;
      const ang = l.ang && typeof l.ang === 'object' && num(l.ang.up, -180, 180) !== null && num(l.ang.lo, -180, 180) !== null && l.ang.up >= l.ang.lo
        ? { axis: vec3(l.ang.axis) ? unit(l.ang.axis) : [0, 0, 1], up: l.ang.up, lo: l.ang.lo } : null;
      links.push({
        id: /^l\d{1,6}$/.test(l.id) ? l.id : 'l' + (links.length + 1), label: text(l.label, LIMITS.label),
        inst: typeof l.inst === 'string' && ids.has(l.inst) ? l.inst : null, sign: l.sign === -1 ? -1 : 1, nominal, up, lo, sens,
        source: SOURCES.includes(l.source) && (l.source !== 'dim' || (typeof l.ref === 'string' && /^m[1-9]\d{0,5}$/.test(l.ref))) ? l.source : 'typed', ...(typeof l.ref === 'string' && (l.source !== 'dim' || /^m[1-9]\d{0,5}$/.test(l.ref)) ? { ref: text(l.ref, 60) } : {}),
        ...(vec3(l.dir) ? { dir: unit(l.dir) } : {}), ...(ang ? { ang } : {}),
      });
    }
    const spec = s.spec && typeof s.spec === 'object' ? { min: num(s.spec.min, -LIMITS.mm, LIMITS.mm), max: num(s.spec.max, -LIMITS.mm, LIMITS.mm) } : null;
    if (spec && spec.min !== null && spec.max !== null && spec.min > spec.max) continue;
    const outputs = [];
    for (const o of outsRaw) {
      if (!o || typeof o !== 'object' || !vec3(o.dir)) continue;
      const sp = o.spec && typeof o.spec === 'object' ? { min: num(o.spec.min, -LIMITS.mm, LIMITS.mm), max: num(o.spec.max, -LIMITS.mm, LIMITS.mm) } : null;
      if (sp && sp.min !== null && sp.max !== null && sp.min > sp.max) continue;
      outputs.push({ id: /^o\d{1,6}$/.test(o.id) || o.id === 'gap' ? o.id : 'o' + (outputs.length + 1), name: text(o.name, LIMITS.name) || 'Direction ' + (outputs.length + 1), // i18n-ignore: a fallback name in the file
        dir: unit(o.dir), spec: sp && (sp.min !== null || sp.max !== null) ? { ...(sp.min !== null ? { min: sp.min } : {}), ...(sp.max !== null ? { max: sp.max } : {}) } : null });
    }
    if (!vec3(s.dir) && !outputs.length) continue;
    out.push({
      id: /^s\d{1,6}$/.test(s.id) ? s.id : 's' + (out.length + 1), name: text(s.name, LIMITS.name) || 'Stack-up ' + (out.length + 1), // i18n-ignore: a fallback name in the file
      dir: vec3(s.dir) ? unit(s.dir) : outputs[0].dir, ...(outputs.length ? { outputs } : {}), spec: spec && (spec.min !== null || spec.max !== null) ? { ...(spec.min !== null ? { min: spec.min } : {}), ...(spec.max !== null ? { max: spec.max } : {}) } : null, links,
    });
  }
  return out;
}

const f4 = (v) => (Number.isFinite(v) ? String(+v.toFixed(4)) : '');

/** The stack-up as CSV: one row per link (ranked), then the results. */
export function csv(stack, res, instName = (id) => id || '') {
  const head = [t('stack.csv.rank'), t('stack.csv.link'), t('stack.csv.part'), t('stack.csv.sign'), t('stack.csv.nominal'), t('stack.csv.up'), t('stack.csv.lo'), t('stack.csv.mean'), t('stack.csv.tol'), t('stack.csv.wc'), t('stack.csv.rss'), t('stack.csv.source')];
  const lines = [head.map(cell).join(',')];
  for (const r of res.rows) lines.push([r.rank, r.link.label, instName(r.link.inst), r.a > 0 ? '+' : '-', f4(r.link.nominal), f4(r.link.up), f4(r.link.lo), f4(r.mean), f4(r.t), f4(r.wcShare * 100), f4(r.rssShare * 100), t('stack.source.' + r.link.source)].map(cell).join(','));
  lines.push('');
  lines.push([t('stack.csv.result'), t('stack.csv.nominal'), t('stack.csv.mean'), t('stack.csv.tol'), t('stack.csv.min'), t('stack.csv.max')].map(cell).join(','));
  lines.push([t('stack.r.wc'), f4(res.nominal), f4(res.mean), f4(res.wc.tol), f4(res.wc.min), f4(res.wc.max)].map(cell).join(','));
  lines.push([t('stack.r.rss'), f4(res.nominal), f4(res.mean), f4(res.rss.tol), f4(res.rss.min), f4(res.rss.max)].map(cell).join(','));
  return '﻿' + lines.join('\r\n') + '\r\n';
}

/** A vector stack-up as CSV: one row per link (its direction, nominal, tolerances, swing), then one result block per direction. */
export function csvVector(stack, vres, instName = (id) => id || '') {
  const head = [t('stack.csv.link'), t('stack.csv.part'), t('stack.csv.sign'), 'dx', 'dy', 'dz', t('stack.csv.nominal'), t('stack.csv.up'), t('stack.csv.lo'), t('stack.col.swing'), t('stack.csv.source')];
  const lines = [head.map(cell).join(',')];
  for (const l of stack.links) {
    const u = l.dir || [1, 0, 0];
    lines.push([l.label, instName(l.inst), l.sign < 0 ? '-' : '+', f4(u[0]), f4(u[1]), f4(u[2]), f4(l.nominal), f4(l.up), f4(l.lo), l.ang ? f4((l.ang.up - l.ang.lo) / 2) : '', t('stack.source.' + l.source)].map(cell).join(','));
  }
  lines.push('');
  lines.push([t('stack.csv.dir'), t('stack.csv.result'), t('stack.csv.nominal'), t('stack.csv.mean'), t('stack.csv.tol'), t('stack.csv.min'), t('stack.csv.max')].map(cell).join(','));
  for (const o of vres.outputs) {
    const name = o.id === 'gap' ? t('stack.out.gap') : o.name;
    lines.push([name, t('stack.r.wc'), f4(o.nominal), f4(o.mean), f4(o.wc.tol), f4(o.wc.min), f4(o.wc.max)].map(cell).join(','));
    lines.push([name, t('stack.r.rss'), f4(o.nominal), f4(o.mean), f4(o.rss.tol), f4(o.rss.min), f4(o.rss.max)].map(cell).join(','));
  }
  return '\ufeff' + lines.join('\r\n') + '\r\n';
}

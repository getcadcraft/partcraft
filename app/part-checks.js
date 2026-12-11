/* SPDX-License-Identifier: Apache-2.0 */
/**
 * part-checks.js — 0.14 MW.397: checks an assistant records about the part, kept in it (DOM-free).
 *
 *   part.checks = [{ id, text, kind, a?, b?, which?, limit: { value?, tol?, min?, max? }, found, state, checkedAt, by, reason?, basis }]
 *   part.checksAuto = true     (only when ticked: re-check after every change)
 *
 * kind: distance (a, b) · angle (a, b) · size (a; which = length | radius | diameter | area) · volume · mass · box (which = x | y | z, the
 * overall size of the solid) · no_clashes (the part inside an assembly). `a` and `b` are { kind: 'face'|'edge'|'point', ref } with the stable
 * reference of topo-refs.js (the lookup `measure` and the notes use); a point of no vertex is { kind: 'point', at }.
 * state: holds | stale (the part changed since: shown as "Out of date") | broken. A check that does not hold, or that cannot be measured,
 * is stored broken: when in doubt it fails. Evaluation calls the same functions the measure and mass_properties tools call (look-tools.js
 * measureOf, agents.js massOf, given in `fns`; this file imports neither, as part.js reads it and the exact kernel's worker takes no import cycle): there is no second copy of the maths. Numbers are as measureOf gives them (4 decimals).
 * `basis` is a fingerprint of the part (all but the checks and notes) when the state was written; `stateOf` shows a holds whose basis no
 * longer matches as stale, and the window writes that down after each rebuild (checks-ui.js), also after an undo.
 * Not a history step of the model; a file key `checks` an older reader ignores (no version change). Limits: 200 checks, text 2,000 characters.
 */
import * as TR from './topo-refs.js';

export const MAX_CHECKS = 200;
export const MAX_TEXT = 2000;
export const KINDS = ['distance', 'angle', 'size', 'volume', 'mass', 'box', 'no_clashes'];
export const STATES = ['holds', 'stale', 'broken'];
export const SIZE_WHICH = ['length', 'radius', 'diameter', 'area'];
export const UNIT = { distance: 'mm', angle: '°', volume: 'mm³', mass: 'g', box: 'mm', no_clashes: '' };
const SIZE_UNIT = { length: 'mm', radius: 'mm', diameter: 'mm', area: 'mm²' };
export const unitOf = (c) => (c.kind === 'size' ? SIZE_UNIT[c.which] || 'mm' : UNIT[c.kind] ?? '');
export const DEFAULT_TOL = 0.001;
const EPS = 1e-9;

const clean1 = (s, n) => String(s ?? '').replace(/[\u0000-\u0008\u000b-\u001f]/g, ' ').slice(0, n);
const num = (v) => (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e12 ? v : undefined);
const nowTime = () => new Date().toISOString().slice(0, 19) + 'Z';
const isoTime = (d) => (/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z)?$/.test(String(d)) ? String(d) : '');
const list = (part) => part.checks || [];

/** A fingerprint of the part: everything but the checks and notes (FNV-1a over the JSON, with its length). */
export function printOf(part) {
  const { checks, checksAuto, notes, ...rest } = part;
  const s = JSON.stringify(rest);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16) + '.' + s.length.toString(16);
}

/** An untrusted limit → clean, or null (nothing to hold to). */
export function cleanLimit(l) {
  if (!l || typeof l !== 'object') return null;
  const out = {};
  for (const k of ['value', 'tol', 'min', 'max']) { const v = num(l[k]); if (v !== undefined) out[k] = v; }
  if (out.tol !== undefined && out.tol < 0) return null;
  if (out.value === undefined && out.min === undefined && out.max === undefined) return null;
  if (out.min !== undefined && out.max !== undefined && out.min > out.max) return null;
  return out;
}

const cleanPoint = (p) => Array.isArray(p) && p.length === 3 && p.every((x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 1e7);
/** An untrusted `a` / `b` → clean, or null. */
export function cleanOn(on) {
  if (!on || typeof on !== 'object') return null;
  if (on.kind === 'point' && cleanPoint(on.at)) return { kind: 'point', at: on.at.map((v) => +v.toFixed(6)) };
  if (on.kind !== 'face' && on.kind !== 'edge' && on.kind !== 'point') return null;
  const ref = TR.cleanRef(on.kind === 'point' ? 'vertex' : on.kind, on.ref);
  return ref ? { kind: on.kind, ref } : null;
}
const NEEDS = { distance: 2, angle: 2, size: 1, volume: 0, mass: 0, box: 0, no_clashes: 0 };

/** A file's `checks` → the clean list (a broken check is dropped). */
export function cleanChecks(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [], ids = new Set();
  for (const r of raw) {
    if (out.length >= MAX_CHECKS) break;
    if (!r || typeof r !== 'object' || typeof r.text !== 'string' || !KINDS.includes(r.kind)) continue;
    const limit = r.kind === 'no_clashes' ? { value: 0 } : cleanLimit(r.limit);
    if (!limit) continue;
    const a = NEEDS[r.kind] >= 1 ? cleanOn(r.a) : null, b = NEEDS[r.kind] >= 2 ? cleanOn(r.b) : null;
    if ((NEEDS[r.kind] >= 1 && !a) || (NEEDS[r.kind] >= 2 && !b)) continue;
    const which = r.kind === 'size' ? (SIZE_WHICH.includes(r.which) ? r.which : null) : r.kind === 'box' ? (['x', 'y', 'z'].includes(r.which) ? r.which : null) : undefined;
    if (which === null) continue;
    const id = typeof r.id === 'string' && /^[A-Za-z0-9_-]{1,24}$/.test(r.id) && !ids.has(r.id) ? r.id : null;
    const found = num(r.found);
    out.push({ id, text: clean1(r.text, MAX_TEXT), kind: r.kind, ...(a ? { a } : {}), ...(b ? { b } : {}), ...(which ? { which } : {}), limit,
      found: found === undefined ? null : found, state: STATES.includes(r.state) ? r.state : 'stale', checkedAt: isoTime(r.checkedAt), by: clean1(r.by, 60),
      ...(r.reason ? { reason: clean1(r.reason, 400) } : {}), basis: clean1(r.basis, 40) });
    if (id) ids.add(id);
  }
  let seq = 1;
  for (const o of out) { if (!o.id) { while (ids.has('c' + seq)) seq++; o.id = 'c' + seq; ids.add(o.id); } }
  return out;
}

export const byId = (part, id) => list(part).find((c) => c.id === id) || null;
const nextId = (part) => { const used = new Set(list(part).map((c) => c.id)); let i = list(part).length + 1; while (used.has('c' + i)) i++; return 'c' + i; };

/** A part was just read from a file: the checks that hold are of the part as it now is (the print of a file's part is taken after reading, which normalises). */
export function rebaseChecks(part) {
  if (!part.checks) return;
  const b = printOf(part);
  for (const c of part.checks) c.basis = b;
}

/** The state a person is shown: a holds whose part changed since is stale. */
export const stateOf = (part, c) => (c.state === 'holds' && c.basis !== printOf(part) ? 'stale' : c.state);
export function counts(part) {
  const out = { holds: 0, stale: 0, broken: 0, all: 0 };
  for (const c of list(part)) { out[stateOf(part, c)]++; out.all++; }
  return out;
}

// ------------------------------------------------------------------------------------------------ evaluating

const pass = (limit, found) => Number.isFinite(found)
  && (limit.value === undefined || Math.abs(found - limit.value) <= (limit.tol ?? DEFAULT_TOL) + EPS)
  && (limit.min === undefined || found >= limit.min - EPS) && (limit.max === undefined || found <= limit.max + EPS);

/** What the limit says in numbers, for a refusal text or a card: "40 ± 0.1", "at least 3", "10 to 12". */
export function limitText(limit, unit = '') {
  const u = unit ? ' ' + unit : '';
  const parts = [];
  if (limit.value !== undefined) parts.push(limit.value + (limit.tol ? ' ± ' + limit.tol : (limit.tol === undefined ? ' ± ' + DEFAULT_TOL : '')) + u);
  if (limit.min !== undefined && limit.max !== undefined) parts.push(limit.min + ' to ' + limit.max + u);
  else if (limit.min !== undefined) parts.push('at least ' + limit.min + u);
  else if (limit.max !== undefined) parts.push('at most ' + limit.max + u);
  return parts.join(', ');
}

const WORD = { face: 'face', edge: 'edge', point: 'point' };
/** The handle of what a check is on, in this build, or { gone: reason }. */
export function resolveOn(regen, on) {
  if (on.kind === 'point' && !on.ref) return { pick: [...on.at] };
  const tbl = TR.tables(regen);
  const kind = on.kind === 'point' ? 'vertex' : on.kind;
  const rec = TR.find(kind, tbl, on.ref);
  if (!rec) return { gone: 'The ' + WORD[on.kind] + ' is not there any more.' };
  return { pick: on.kind === 'point' ? [...rec.at] : (on.kind === 'face' ? 'F' : 'E') + rec.index };
}

function meshBox(regen) {
  const P = regen.mesh?.positions;
  if (!P || !P.length) return null;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { const v = P[i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  return hi.map((h, k) => h - lo[k]);
}

/**
 * One check measured now → { found, state: 'holds'|'broken', reason? }. fns = { measureOf?, massOf(part, regen), clashes?() → count | null }.
 * Never throws: whatever cannot be measured is broken, with the reason.
 */
export function evaluate(part, c, regen, fns = {}) {
  const fail = (reason, found = null) => ({ found, state: 'broken', reason });
  try {
    if (!regen?.mesh) return fail('The part has no solid to measure.');
    let found;
    if (c.kind === 'distance' || c.kind === 'angle' || c.kind === 'size') {
      if (!regen.faces || !regen.edges) return fail('This build has no named faces and edges to measure.');
      const picks = [];
      for (const on of [c.a, ...(c.kind === 'size' ? [] : [c.b])]) {
        if (!on) return fail('The check names nothing to measure.');
        const r = resolveOn(regen, on);
        if (r.gone) return fail(r.gone);
        picks.push(r.pick);
      }
      const m = (fns.measureOf ? fns.measureOf(regen, picks[0], picks[1]) : fail('Measuring is not available here.'));
      found = c.kind === 'size' ? m.a?.[c.which] : c.kind === 'distance' ? m.between?.distance : m.between?.angle;
      if (!Number.isFinite(found)) return fail('That cannot be measured on these two things.');
    } else if (c.kind === 'volume' || c.kind === 'mass') {
      if (!fns.massOf) return fail('Mass properties are not available here.');
      const m = fns.massOf(part, regen);
      found = c.kind === 'volume' ? m.volume : m.mass;
      if (c.kind === 'mass' && found === null) return fail('The part has no material, so it has no mass.');
    } else if (c.kind === 'box') {
      const size = meshBox(regen);
      if (!size) return fail('The part has no solid to measure.');
      found = +size[{ x: 0, y: 1, z: 2 }[c.which]].toFixed(4);
    } else if (c.kind === 'no_clashes') {
      const n = fns.clashes ? fns.clashes() : null;
      if (!Number.isInteger(n)) return fail('Clashes are checked with the part placed in an assembly; none is open.');
      found = n;
    } else return fail('That kind of check is not known.');
    if (!Number.isFinite(found)) return fail('That cannot be measured.');
    return pass(c.limit, found) ? { found, state: 'holds' } : { found, state: 'broken', reason: 'Found ' + found + ' ' + unitOf(c) + ', the limit is ' + limitText(c.limit, unitOf(c)) + '.' };
  } catch (err) {
    return fail(String(err?.message || err).slice(0, 300));
  }
}

const write = (part, c, r, by) => {
  c.found = r.found; c.state = r.state; c.checkedAt = nowTime(); c.by = clean1(by, 60) || c.by || '';
  if (r.reason) c.reason = r.reason; else delete c.reason;
  c.basis = printOf(part);
};

/**
 * Record a check: { text, kind, a?, b?, which?, limit, by? } → the check (measured first: it holds or is stored broken) or { error }.
 * `a` / `b` are already clean { kind, ref }.
 */
export function addCheck(part, regen, fns, { text, kind, a, b, which, limit, by = '' } = {}) {
  const tx = clean1(text, MAX_TEXT).trim();
  if (!tx) return { error: 'checks.err.empty' };
  if (list(part).length >= MAX_CHECKS) return { error: 'checks.err.many' };
  if (!KINDS.includes(kind)) return { error: 'checks.err.kind' };
  const lim = kind === 'no_clashes' ? { value: 0 } : cleanLimit(limit);
  if (!lim) return { error: 'checks.err.limit' };
  const oa = NEEDS[kind] >= 1 ? cleanOn(a) : null, ob = NEEDS[kind] >= 2 ? cleanOn(b) : null;
  if ((NEEDS[kind] >= 1 && !oa) || (NEEDS[kind] >= 2 && !ob)) return { error: 'checks.err.where' };
  if (kind === 'size' && !SIZE_WHICH.includes(which)) return { error: 'checks.err.which' };
  if (kind === 'box' && !['x', 'y', 'z'].includes(which)) return { error: 'checks.err.which' };
  const c = { id: nextId(part), text: tx, kind, ...(oa ? { a: oa } : {}), ...(ob ? { b: ob } : {}), ...(kind === 'size' || kind === 'box' ? { which } : {}), limit: lim,
    found: null, state: 'broken', checkedAt: '', by: clean1(by, 60), basis: '' };
  write(part, c, evaluate(part, c, regen, fns), by);
  (part.checks = list(part).slice()).push(c);
  return c;
}

/** Check again: all, or the ids given. Writes holds or broken. → the checks it measured. */
export function verify(part, regen, fns, { ids = null, by = '' } = {}) {
  const done = [];
  for (const c of list(part)) { if (ids && !ids.includes(c.id)) continue; write(part, c, evaluate(part, c, regen, fns), by); done.push(c); }
  return done;
}

/** A change was made: every holds becomes stale (kept as the person's undo can bring the old part back). → how many changed. */
export function markStale(part) {
  let n = 0;
  for (const c of list(part)) if (c.state === 'holds') { c.state = 'stale'; n++; }
  return n;
}

export function removeCheck(part, id) {
  const c = byId(part, id);
  if (!c) return false;
  part.checks = list(part).filter((x) => x !== c);
  if (!part.checks.length) delete part.checks;
  return true;
}

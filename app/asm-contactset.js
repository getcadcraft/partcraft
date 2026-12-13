/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-contactset.js — contact sets: parts that stop a moving joint where they touch (0.14 MW.448; DOM-free).
 *
 *   asm.contactSets = [{ id: 'c<n>', name, parts: [instance ids] | null (null = all parts), on: boolean }]
 * Kept in the file with no version change (an older reader ignores the key). A sub-assembly picked into a set counts as its parts
 * (the caller expands it with subMembers before newSet). Pairs joined rigidly (a rigid joint, a rigid group, a sub-assembly's ties) are
 * never in the stop, and pairs that already touch or overlap at the start are left out of it and listed in `resting`.
 *
 *   newSet(asm, name, parts|null) · renameSet · setSetOn · deleteSet · setsOf(asm, instId) · setMembers(asm, set)
 *   readContactSets(raw, insts) · dropFromSets(asm) · setIgnore(asm, sets?) → [[a, b]] pairs that must NOT stop (outside every set, or rigidly joined)
 *   firstTouch(asm, builds, M, { joint, key, from, to, sets?, steps, halvings, budgetMs, resting? })
 *     → { value, stopped, a, b, resting: [[a, b]], timedOut } — value is the largest value toward `to` at which no pair of the sets is in contact
 *   An error is a code the app words: err.code 'contactset.*'.
 */
import { placeAll, interference, filterClashes, limitOf, JOINT_DOF } from './assembly.js';
import { couplingDriving } from './asm-couple.js';
import { t } from './i18n.js';
import { heldTies } from './asm-groups.js';

export const MAX_SETS = 200, TOUCH_TOL = 1e-3, FIRST_STEPS = 24, HALVINGS = 14;
const pk = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
const clean = (s, max = 60) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);
const fail = (code) => { const e = new Error(code); e.code = code; return e; };
const nextId = (asm) => { let n = 1; const have = new Set((asm.contactSets || []).map((s) => s.id)); while (have.has('c' + n)) n++; return 'c' + n; };

export const setById = (asm, id) => (asm.contactSets || []).find((s) => s.id === id) || null;
export const setMembers = (asm, s) => (s.parts ? s.parts.filter((id) => asm.instances.some((i) => i.id === id)) : asm.instances.map((i) => i.id));
export const setsOf = (asm, instId) => (asm.contactSets || []).filter((s) => !s.parts || s.parts.includes(instId));

export function newSet(asm, name, parts = null) {
  if ((asm.contactSets || []).length >= MAX_SETS) throw fail('contactset.too_many');
  const have = new Set(asm.instances.map((i) => i.id));
  const ids = parts === null ? null : [...new Set(parts)].filter((id) => have.has(id));
  if (ids && ids.length < 2) throw fail('contactset.need_two');
  const s = { id: nextId(asm), name: clean(name) || t('contactset.default_name'), parts: ids, on: true };
  (asm.contactSets ||= []).push(s);
  return s;
}
export function renameSet(asm, id, name) { const s = setById(asm, id); if (s && clean(name)) s.name = clean(name); }
export function setSetOn(asm, id, on) { const s = setById(asm, id); if (s) s.on = !!on; }
export function deleteSet(asm, id) { asm.contactSets = (asm.contactSets || []).filter((s) => s.id !== id); if (!asm.contactSets.length) delete asm.contactSets; }
/** After instances go: a set with fewer than two parts left is dropped. */
export function dropFromSets(asm) {
  if (!asm.contactSets) return;
  const have = new Set(asm.instances.map((i) => i.id));
  for (const s of asm.contactSets) if (s.parts) s.parts = s.parts.filter((id) => have.has(id));
  asm.contactSets = asm.contactSets.filter((s) => !s.parts || s.parts.length >= 2);
  if (!asm.contactSets.length) delete asm.contactSets;
}
export function readContactSets(raw, insts) {
  if (!Array.isArray(raw)) return [];
  const out = [], seen = new Set();
  for (const r of raw.slice(0, MAX_SETS)) {
    if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !/^c\d{1,6}$/.test(r.id) || seen.has(r.id)) continue;
    let parts = null;
    if (r.parts !== null && r.parts !== undefined) {
      if (!Array.isArray(r.parts)) continue;
      parts = [...new Set(r.parts.filter((x) => typeof x === 'string' && insts.has(x)))];
      if (parts.length < 2) continue;
    }
    seen.add(r.id);
    out.push({ id: r.id, name: clean(r.name) || t('contactset.default_name'), parts, on: r.on !== false });
  }
  return out;
}

/** Pairs joined rigidly: a rigid joint, a group's or sub-assembly's tie (their parts move as one). */
export function joinedPairs(asm) {
  const out = new Set();
  for (const j of asm.joints || []) if (j.type === 'rigid') out.add(pk(j.a.inst, j.b.inst));
  const ties = heldTies(asm);
  // parts held by one tie chain move as one: a group's members are all joined to each other
  const comp = new Map();
  const find = (x) => { while (comp.has(x) && comp.get(x) !== x) x = comp.get(x); return x; };
  for (const t of ties) { const ra = find(t.a), rb = find(t.b); if (!comp.has(t.a)) comp.set(t.a, t.a); if (!comp.has(t.b)) comp.set(t.b, t.b); if (ra !== rb) comp.set(find(t.b), find(t.a)); }
  const of = new Map();
  for (const x of comp.keys()) { const r = find(x); (of.get(r) || of.set(r, []).get(r)).push(x); }
  for (const list of of.values()) for (let x = 0; x < list.length; x++) for (let y = x + 1; y < list.length; y++) out.add(pk(list[x], list[y]));
  return out;
}

/** The sets a move is held to: the ones that are on (or the given ones). */
export const activeSets = (asm, sets) => (sets || asm.contactSets || []).filter((s) => s.on !== false);
/** Every pair that must not stop: not together in one active set, or rigidly joined. [] when no set is active. */
export function setIgnore(asm, sets) {
  const act = activeSets(asm, sets);
  if (!act.length) return [];
  const live = new Set(), joined = joinedPairs(asm);
  for (const s of act) { const m = setMembers(asm, s); for (let x = 0; x < m.length; x++) for (let y = x + 1; y < m.length; y++) live.add(pk(m[x], m[y])); }
  const ids = asm.instances.map((i) => i.id), out = [];
  for (let x = 0; x < ids.length; x++) for (let y = x + 1; y < ids.length; y++) { const k = pk(ids[x], ids[y]); if (!live.has(k) || joined.has(k)) out.push([ids[x], ids[y]]); }
  return out;
}

/**
 * The largest value toward `to` (from `from`) at which no pair of the active sets touches or overlaps: coarse steps, then halving,
 * on the overlap/touch test Clash uses. Pairs already in contact at `from` are left out (resting). Joint value is put back.
 */
export function firstTouch(asm, builds, M, { joint, key = null, from, to, sets = null, steps = FIRST_STEPS, halvings = HALVINGS, budgetMs = Infinity, resting = null } = {}) {
  const j = asm.joints.find((x) => x.id === joint);
  if (!j) throw fail('contactset.no_joint');
  key = key || JOINT_DOF[j.type]?.[0] || 'angle';
  if (couplingDriving(asm, j.id, key)) throw fail('contactset.driven');
  const L = limitOf(j, key);
  if (L) { from = Math.max(L.min, Math.min(L.max, from)); to = Math.max(L.min, Math.min(L.max, to)); }
  const skip = new Set(setIgnore(asm, sets).map(([a, b]) => pk(a, b)));
  const active = activeSets(asm, sets);
  const keep = j[key], hold = new Set([j.id + '.' + key]);
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0, now = () => (typeof performance !== 'undefined' ? performance.now() - t0 : 0);
  let start = null;
  const cache = new Map();   // each part's solid is made once for all the looks
  // only the parts of the active sets are looked at (the others cannot stop the move)
  const inSets = new Set(active.flatMap((x) => setMembers(asm, x)));
  const sub = { ...asm, instances: asm.instances.filter((i) => inSets.has(i.id)) };
  const touching = (v) => {
    j[key] = v;
    const { world, loops } = placeAll(asm, builds, { hold, start });
    start = loops?.values?.size ? loops.values : null;
    const list = filterClashes(asm, interference(sub, builds, world, M, { touch: true, touchTol: TOUCH_TOL, cache })).shown.filter((c) => c.kind !== 'thread' && !skip.has(pk(c.a, c.b)));
    return list;
  };
  try {
    if (!active.length || from === to) return { value: to, stopped: false, a: null, b: null, resting: [], timedOut: false };
    // pairs in contact at the start are named once and left out
    const rest = touching(from);
    for (const c of rest) skip.add(pk(c.a, c.b));
    const restList = rest.map((c) => [c.a, c.b]);
    if (resting) resting.push(...restList);
    let lo = from, hit = null, hi = from;
    for (let k = 1; k <= steps; k++) {
      if (now() > budgetMs) return { value: from, stopped: false, a: null, b: null, resting: restList, timedOut: true };
      const v = from + (to - from) * k / steps, h = touching(v);
      if (h.length) { hit = h[0]; hi = v; break; }
      lo = v;
    }
    if (!hit) return { value: to, stopped: false, a: null, b: null, resting: restList, timedOut: false };
    for (let n = 0; n < halvings; n++) {
      if (now() > budgetMs) return { value: from, stopped: false, a: null, b: null, resting: restList, timedOut: true };
      const mid = (lo + hi) / 2, h = touching(mid);
      if (h.length) { hi = mid; hit = h[0]; } else lo = mid;
    }
    return { value: lo, stopped: true, a: hit.a, b: hit.b, resting: restList, timedOut: false, within: Math.abs(hi - lo) };
  } finally { j[key] = keep; for (const m of cache.values()) { try { m.delete(); } catch { /* gone */ } } }
}

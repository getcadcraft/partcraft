/* SPDX-License-Identifier: Apache-2.0 */
/**
 * make-rules.js — 0.14 MW.361: the limits and the named rule sets of Check for machining and Check for molding (DOM-free, import-free:
 * part.js reads it when a file opens). part.makeRules = [{ name, kind: 'machining' | 'molding', limits }] — a file key an older reader ignores.
 *   cleanLimits(kind, limits), cleanSets(list), allSets(part), setByName(part, kind, name), DEFAULT_SETS, DIRS, DIR_KEYS
 */
export const DIRS = { '+x': [1, 0, 0], '-x': [-1, 0, 0], '+y': [0, 1, 0], '-y': [0, -1, 0], '+z': [0, 0, 1], '-z': [0, 0, -1] };
export const DIR_KEYS = Object.keys(DIRS);
export const MAX_SETS = 40;

export const DEFAULT_SETS = [
  { name: 'Machining, general', kind: 'machining', limits: { cutter: 6, reach: 25, wall: 1, depthRatio: 4, dirs: DIR_KEYS.slice() } },   // i18n-ignore: default rule-set name: stored in the part file and matched by name (setByName), data not interface text
  { name: 'Molding, general', kind: 'molding', limits: { pull: '+z', draft: 1, wallMin: 1, wallMax: 4, radius: 0.5 } },   // i18n-ignore: default rule-set name: stored in the part file and matched by name (setByName), data not interface text
];
const RANGE = { cutter: [0.01, 1000], reach: [0.01, 10000], wall: [0, 1000], depthRatio: [0.1, 1000], draft: [0, 45], wallMin: [0, 1000], wallMax: [0, 10000], radius: [0, 1000] };

const num = (v, k, d) => { const n = Number(v), [lo, hi] = RANGE[k]; return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const dirList = (v) => { const a = Array.isArray(v) ? v.filter((k) => DIRS[k]) : []; return [...new Set(a)]; };

/** limits of either kind, every field clamped, missing ones from the plain defaults. `dirs` may be 'fewest'. */
export function cleanLimits(kind, l = {}) {
  if (kind === 'molding') {
    const d = DEFAULT_SETS[1].limits, wallMin = num(l.wallMin, 'wallMin', d.wallMin);
    return { pull: DIRS[l.pull] ? l.pull : d.pull, draft: num(l.draft, 'draft', d.draft), wallMin, wallMax: Math.max(wallMin, num(l.wallMax, 'wallMax', d.wallMax)), radius: num(l.radius, 'radius', d.radius) };
  }
  const d = DEFAULT_SETS[0].limits, dirs = l.dirs === 'fewest' ? 'fewest' : dirList(l.dirs);
  return { cutter: num(l.cutter, 'cutter', d.cutter), reach: num(l.reach, 'reach', d.reach), wall: num(l.wall, 'wall', d.wall), depthRatio: num(l.depthRatio, 'depthRatio', d.depthRatio), dirs: dirs === 'fewest' || dirs.length ? dirs : d.dirs.slice() };
}

/** named rule sets kept with the part (or the app's one default): [{name, kind, limits}], names unique, at most MAX_SETS. */
export function cleanSets(list) {
  const out = [], seen = new Set();
  for (const s of Array.isArray(list) ? list : []) {
    if (!s || typeof s !== 'object') continue;
    const kind = s.kind === 'molding' ? 'molding' : s.kind === 'machining' ? 'machining' : null, name = String(s.name ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 80);
    if (!kind || !name || seen.has(kind + '\n' + name) || out.length >= MAX_SETS) continue;
    seen.add(kind + '\n' + name);
    out.push({ name, kind, limits: cleanLimits(kind, s.limits) });
  }
  return out;
}
/** the sets to offer: the two starting sets, then the part's own (a part's set of the same name replaces a starting one). */
export function allSets(part) {
  const mine = cleanSets(part?.makeRules), keep = DEFAULT_SETS.filter((d) => !mine.some((m) => m.kind === d.kind && m.name === d.name));
  return [...keep.map((d) => ({ ...d, limits: cleanLimits(d.kind, d.limits) })), ...mine];
}
export function setByName(part, kind, name) { return allSets(part).find((s) => s.kind === kind && s.name === name) || null; }


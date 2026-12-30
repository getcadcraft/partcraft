/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-align.js — Horizontal and Vertical for three or more points, or several lines, in one step (MW.1554).
 *
 *   alignMany(sk, refs)              'P' (three or more points) | 'L' (two or more lines) | null (not this form)
 *   alignPlan(sk, type, refs)        the relations still missing → [[id, id] | [id]]; points are each tied to the FIRST
 *   addAlign(sk, type, refs, name)   adds them all and solves once; → { added: [constraints] }. Throws, with nothing
 *                                    added, when one of them cannot be met. `name(id)` words an item for that message.
 */
import * as S from './sketch.js';
import { solveSketch, analyze } from './solver.js';
import { t } from './i18n.js';

const TYPES = ['horizontal', 'vertical'];

/** Which many-item form the picks are, or null. A mix of lines and points is neither. */
export function alignMany(sk, refs) {
  if (refs.length < 2 || new Set(refs).size !== refs.length) return null;
  const ents = refs.map((r) => S.byId(sk, r));
  if (ents.some((e) => !e)) return null;
  if (ents.every((e) => e.type === 'line')) return 'L';
  return refs.length >= 3 && ents.every((e) => e.type === 'point') ? 'P' : null;
}

/** Union-find over the points already held at one height (Horizontal) or one above the other (Vertical). */
function levels(sk, type) {
  const up = new Map();
  const find = (a) => { while (up.has(a)) a = up.get(a); return a; };
  const join = (a, b) => { const x = find(a), y = find(b); if (x !== y) up.set(y, x); };
  for (const c of sk.constraints) {
    if (c.type !== type && c.type !== 'coincident') continue;
    if (c.refs.length === 2 && c.refs.every((r) => S.byId(sk, r)?.type === 'point')) join(c.refs[0], c.refs[1]);
    else if (c.type === type && c.refs.length === 1) { const l = S.byId(sk, c.refs[0]); if (l?.type === 'line') join(l.p1, l.p2); }
  }
  return { find, join };
}

export function alignPlan(sk, type, refs) {
  const kind = TYPES.includes(type) ? alignMany(sk, refs) : null;
  if (!kind) return [];
  const { find, join } = levels(sk, type);
  const out = [];
  for (const id of kind === 'L' ? refs : refs.slice(1)) {
    const line = kind === 'L' ? S.byId(sk, id) : null;
    const [a, b] = line ? [line.p1, line.p2] : [refs[0], id];
    if (find(a) === find(b)) continue;
    out.push(line ? [id] : [a, b]);
    join(a, b);
  }
  return out;
}

const newOnes = (now, before) => now.filter((id) => !before.includes(id));

export function addAlign(sk, type, refs, name = (id) => id) {
  if (!TYPES.includes(type) || !alignMany(sk, refs)) throw new Error(t('model.sketch.not_apply', { relation: S.CONSTRAINTS[type]?.label || type }));
  const plan = alignPlan(sk, type, refs);
  if (!plan.length) return { added: [] };
  // the first point picked stays where it is while the others come to it (the solver lets it move when it must)
  const first = alignMany(sk, refs) === 'P' && refs[0] !== S.ORIGIN ? S.byId(sk, refs[0]) : null;
  const solve = () => solveSketch(sk, { pin: first ? new Map([[first.id, [first.x, first.y]]]) : null, tight: true });
  const before = analyze(sk);
  const start = JSON.stringify(sk);
  const back = (text) => { const was = JSON.parse(text); sk.entities.forEach((e, i) => Object.assign(e, was.entities[i])); sk.constraints = was.constraints; sk.seq = was.seq; };
  // add the first n and solve: the sketch afterwards, and whether they could all be met
  const attempt = (n) => {
    back(start);
    const made = plan.slice(0, n).map((p) => S.addConstraint(sk, type, p));
    const r = solve();
    return { made, r, met: r.ok && !newOnes(r.conflicts, before.conflicts).length };
  };
  const all = attempt(plan.length);
  if (all.met) {
    // one that another relation already says (two points fixed at one height) is left out without a word
    const surplus = new Set(newOnes(all.r.redundant, before.redundant));
    if (surplus.size) sk.constraints = sk.constraints.filter((c) => !surplus.has(c.id));
    return { added: all.made.filter((c) => !surplus.has(c.id)) };
  }
  // something is in the way: the first relation that does not fit, found by halving (a few solves, not one for each)
  let lo = 0, hi = plan.length;   // the first lo can be met, the first hi cannot
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (attempt(mid).met) lo = mid; else hi = mid; }
  const p = plan[hi - 1];
  back(start);
  const c = { type, refs: p };
  const theirs = new Set([...p, ...p.flatMap((id) => S.pointsOf(S.byId(sk, id)))]);
  const holds = sk.constraints.filter((k) => k.type !== 'coincident' && k.refs.some((x) => theirs.has(x) || S.pointsOf(S.byId(sk, x)).some((q) => theirs.has(q))));
  throw new Error(t('app.sketch.align_refused', { relation: S.describe(c), items: p.map(name).join(', '), others: holds.map((k) => S.describe(k) + ' (' + k.refs.map(name).join(', ') + ')').join('; ') || t('app.sketch.align_refused_shape') }));
}

/**
 * sketch-loose.js: what a sketch still leaves loose and what it says twice (0.14 MW.539; DOM-free).
 *
 *   looseOf(sk, { limit }) → { free: [pointId], spots (corners counted once), dof, redundant: [cid], conflicts: [cid], surplus: [cid], fully, tooBig }
 *
 * One rank pass over the relations (solver.js analyze) gives every answer: a point is free when a small move of it
 * is in the solver's free space. Above `limit` relations the pass is not run (a sentence says so).
 */
import { analyze } from './solver.js';

export const LOOSE_LIMIT = 1500;

export function looseOf(sk, { limit = LOOSE_LIMIT } = {}) {
  if (!sk || !Array.isArray(sk.entities)) return { free: [], dof: 0, redundant: [], conflicts: [], surplus: [], fully: false, tooBig: false };
  if (sk.constraints.length + sk.entities.length > limit) return { free: [], dof: 0, redundant: [], conflicts: [], surplus: [], fully: false, tooBig: true };
  const a = analyze(sk);
  const surplus = [...new Set([...a.redundant, ...a.conflicts])];
  // lines made by the rectangle tool end in points of their own, joined by Coincident: a corner counts once
  const up = new Map(), find = (x) => { while (up.has(x) && up.get(x) !== x) x = up.get(x); return x; };
  for (const c of sk.constraints) if (c.type === 'coincident' && c.refs.length === 2 && c.refs.every((q) => q === 'O' || sk.entities.some((e) => e.id === q && e.type === 'point'))) up.set(find(c.refs[0]), find(c.refs[1]));
  const free = a.freePts, spots = new Set(free.map(find)).size;
  return { free, spots, dof: a.dof, redundant: a.redundant, conflicts: a.conflicts, surplus, fully: a.dof === 0 && !a.freePts.length, tooBig: false };
}

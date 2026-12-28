/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-sizes.js — which dimensions of an open sketch are drawn (0.16 MW.1251). With "Show sizes always" on, all of them.
 * Off: a size shows when it, or a piece or point it measures, is picked or under the pointer; a size that is in conflict or
 * not solved always shows. Display only: the solver never looks here, so a hidden size still drives. No DOM.
 */
import * as S from './sketch.js';

/** The picked and pointed-at ids, with the points of the picked pieces and the points tied to them by Coincident. */
export function reachOf(sk, ids) {
  const out = new Set();
  for (const id of ids) {
    out.add(id);
    const e = id === S.ORIGIN ? null : S.byId(sk, id);
    if (e && e.type !== 'point') for (const p of S.pointsOf(e)) if (p !== S.ORIGIN) out.add(p);
  }
  for (let grew = true; grew;) {
    grew = false;
    for (const c of sk.constraints) {
      if (c.type !== 'coincident' || c.refs.some((r) => r !== S.ORIGIN && S.byId(sk, r)?.type !== 'point')) continue;
      const [a, b] = c.refs;
      for (const [x, y] of [[a, b], [b, a]]) if (out.has(x) && x !== S.ORIGIN && !out.has(y) && y !== S.ORIGIN) { out.add(y); grew = true; }
    }
  }
  return out;
}

/** Does a driving size measure something other than its value (the solver could not reach it)? */
export function unsolved(sk, c) {
  if (c.driven || !Number.isFinite(c.value)) return false;
  try {
    const got = S.measure(sk, c.type, c.refs, undefined, c).value;
    return Number.isFinite(got) && Math.abs(got - Math.abs(c.value)) > 1e-6 * Math.max(1, Math.abs(c.value));
  } catch { return true; }
}

/** The test "is this dimension drawn?" for one frame. picked: ids selected or pointed at; bad: ids in conflict or redundant. */
export function sizeFilter(sk, { always = true, picked = [], bad = new Set() } = {}) {
  if (always) return () => true;
  const ids = [...picked], direct = new Set(ids), reach = reachOf(sk, ids);
  return (c) => direct.has(c.id) || bad.has(c.id) || c.refs.some((r) => r !== S.ORIGIN && reach.has(r)) || unsolved(sk, c);
}

/** The ids of the dimensions drawn (for tests). */
export function sizesShown(sk, opts) {
  const show = sizeFilter(sk, opts);
  return sk.constraints.filter((c) => S.CONSTRAINTS[c.type].dim && show(c)).map((c) => c.id);
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-order.js — operations of a setup grouped by tool (0.15 MW.721). DOM-free. Only the order of the stored operations
 * changes; nothing else in the study does.
 *
 * What never moves, and is not counted: an operation that is suppressed, has no tool, or whose toolpath failed (`skip`).
 * Probing and part-off operations keep their places too, and nothing is carried across them (a probe sets or checks what
 * the neighbouring cuts need; after a part-off there is nothing left to cut). The same goes for a manual G-code step (the person
 * stops the machine there to do something by hand). With two sides each side is ordered on its
 * own, since every side A operation is made before the stock is turned. A rest pass (`restOf`) never goes before the
 * operation it follows. An Adaptive that goes down in drilled holes never goes before a drilling that comes before it now.
 */
import { HOLE_CYCLES } from './cam-cycle.js';
const BARRIER = new Set(['probe', 'turnpart', 'manual']);
// MW.1751: a tap, a reamer or a boring bar never goes before the drilling of the same holes that stands before it now
const finishes = (op) => op.type === 'drill' && HOLE_CYCLES.includes(op.params?.cycle);
// shared by MW.1751 and MW.1752 (keep one copy): may two operations cut the same holes?
function sameHoles(a, b) {
  const fa = a.geo?.faces || [], fb = b.geo?.faces || [];
  if (!fa.length || !fb.length) return true;   // holes chosen by size: which they are is not known here, so take it they are shared
  const key = (f) => f.name + ' ' + (f.at || []).map((v) => Math.round(v * 1000)).join(',');
  const set = new Set(fa.map(key));
  return fb.some((f) => set.has(key(f)));
}
const still = (op, skip) => !!(op.suppressed || !op.tool || (skip && skip(op)));
const sideOf = (op) => (op.side === 'b' ? 1 : 0);
// 0.16 MW.1752: nor does a bore or thread mill go ahead of a drill of the same holes that stands before it (sameHoles above)
const HOLE_MILLS = new Set(['bore', 'threadmill']);

/** How many times the tool differs from the one before, over the operations that are cut, in program order (side A, then B). */
export function toolChanges(ops, { skip = null, sides = false } = {}) {
  let n = 0, last = null;
  const list = ops.filter((o) => !still(o, skip));
  if (sides) list.sort((a, b) => sideOf(a) - sideOf(b));
  for (const o of list) { if (last !== null && o.tool !== last) n++; last = o.tool; }
  return n;
}

/**
 * One segment's operations in their new order. Tools come in the order of first use, operations of one tool keep their
 * order. `ready(op, done)` says a rest pass may go now. With `wait`, a tool that has a rest pass still blocked is put off
 * until what blocks it is done, so it needs loading once.
 */
function group(list, ready, wait) {
  const left = list.slice(), done = new Set(), out = [];
  let tool = null;
  while (left.length) {
    let k = left.findIndex((o) => o.tool === tool && ready(o, done, out.length));
    if (k < 0) {
      if (wait) {
        const blocked = new Set(left.filter((o) => !ready(o, done, out.length)).map((o) => o.tool));
        k = left.findIndex((o) => !blocked.has(o.tool) && ready(o, done, out.length));
      }
      if (k < 0) k = left.findIndex((o) => ready(o, done, out.length));
      if (k < 0) k = 0;   // rest passes that follow each other in a circle (only a hand-made file)
    }
    const [o] = left.splice(k, 1);
    tool = o.tool; done.add(o.id); out.push(o);
  }
  return out;
}

/**
 * The new order: {order (all the operations), before, after, moved (how many are at another place)}.
 * When it would not save a tool change, `order` is the present one and `moved` is 0.
 */
export function orderByTool(ops, { skip = null, sides = false } = {}) {
  const at = new Map(ops.map((o, i) => [o.id, i]));
  const solve = (wait) => {
    const order = ops.slice();
    for (const side of sides ? [0, 1] : [null]) {
      const mine = ops.map((o, i) => i).filter((i) => side === null || sideOf(ops[i]) === side);
      let slots = [];
      const flush = () => {
        if (!slots.length) return;
        const list = slots.map((i) => ops[i]), inList = new Set(list.map((o) => o.id)), here = slots;
        const ready = (o, done, n) => {
          // 0.16 MW.1753: an Adaptive that goes down in drilled holes waits for the drillings that come before it now
          if (o.type === 'adaptive' && o.params?.entry === 'drilled' && list.some((d) => d.type === 'drill' && !done.has(d.id) && at.get(d.id) < at.get(o.id) && sideOf(d) === sideOf(o))) return false;
          if (HOLE_MILLS.has(o.type) && list.some((d) => d.type === 'drill' && !done.has(d.id) && at.get(d.id) < at.get(o.id) && sameHoles(d, o))) return false;
          // MW.1751: a tap, reamer or boring bar waits for the drillings of its holes that stand before it now
          if (finishes(o) && list.some((d) => d.type === 'drill' && !finishes(d) && !done.has(d.id) && at.get(d.id) < at.get(o.id) && sameHoles(d, o))) return false;
          const p = o.restOf ? at.get(o.restOf) : undefined;
          if (p === undefined) return true;
          if (inList.has(o.restOf)) return done.has(o.restOf);
          return p > at.get(o.id) || here[n] > p;   // a parent that stays where it is: don't cross over it
        };
        group(list, ready, wait).forEach((o, k) => { order[here[k]] = o; });
        slots = [];
      };
      for (const i of mine) {
        // a manual G-code step has no tool, and holds its place even while switched off
        if (BARRIER.has(ops[i].type) && (ops[i].type === 'manual' || !still(ops[i], skip))) flush();
        else if (!still(ops[i], skip)) slots.push(i);
      }
      flush();
    }
    return order;
  };
  const before = toolChanges(ops, { skip, sides });
  let order = solve(false);
  let after = toolChanges(order, { skip, sides });
  const other = solve(true), n = toolChanges(other, { skip, sides });
  if (n < after) { order = other; after = n; }
  if (after >= before) return { order: ops.slice(), before, after: before, moved: 0 };
  return { order, before, after, moved: order.filter((o, i) => o !== ops[i]).length };
}

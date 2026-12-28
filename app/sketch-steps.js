/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-steps.js — the steps made in the open sketch (0.16 MW.1449; DOM-free, no words). It mirrors the part of the undo stack made
 * since the sketch was opened; it keeps no copy of the sketch, the undo stack is the store.
 *
 *   createSteps() → steps
 *   steps.open(depth)                  a sketch was opened with this many undo steps behind it: the list is empty
 *   steps.close()                      no sketch is open
 *   steps.pushed(label, depth, key)    a new step (key: the undo entry). Steps gone back past are dropped, as Undo / Redo does.
 *                                      A squashed edit is no new step, so nothing is called for it.
 *   steps.undone(depth) / redone(depth)  after an undo or redo, with the depth now. Below the opening depth the sketch itself is
 *                                      being undone: the list empties.
 *   steps.prune(alive)                 drop the steps whose entry the undo and redo stacks no longer hold (a failed edit, or the
 *                                      oldest steps past the history's limit). alive(key) → boolean
 *   steps.list() → [{ label, n, key, at: 'done' | 'ahead' }]
 *   steps.here                         how many of the listed steps are done (the current one is number `here`)
 *   steps.jump(i) → { undo: k } | { redo: k } | null      i counts from 0: go to the state just after step i
 */
export function createSteps() {
  let base = 0, here = 0, open = false, steps = [];
  const clear = (depth) => { base = depth; here = 0; steps = []; };
  return {
    get here() { return here; },
    open(depth) { open = true; clear(depth); },
    close() { open = false; clear(0); },
    pushed(label, depth, key = null) {
      if (!open) return;
      steps.length = here;
      steps.push({ label: String(label ?? ''), key });
      here = steps.length;
      base = depth - here;
    },
    undone(depth) {
      if (!open) return;
      if (depth < base) { clear(depth); return; }
      here = Math.min(depth - base, steps.length);
    },
    redone(depth) {
      if (!open) return;
      if (depth - base > steps.length) { if (!steps.length) base = depth; here = steps.length; return; }
      here = Math.max(0, depth - base);
    },
    prune(alive) {
      for (let i = steps.length - 1; i >= 0; i--) {
        if (steps[i].key === null || alive(steps[i].key)) continue;
        steps.splice(i, 1);
        if (i < here) here--;
      }
    },
    list() { return steps.map((s, i) => ({ label: s.label, key: s.key, n: i + 1, at: i < here ? 'done' : 'ahead' })); },
    jump(i) {
      if (!Number.isInteger(i) || i < 0 || i >= steps.length || i + 1 === here) return null;
      return i + 1 < here ? { undo: here - i - 1 } : { redo: i + 1 - here };
    },
  };
}

/**
 * What one step added or changed in a sketch, from the sketch before and after it: the ids of the new points and curves and
 * relations, the items those relations are on, and curves changed in themselves. Points only moved by the solver are left out unless
 * nothing else changed.
 */
export function touchedIds(before, after) {
  const out = new Set();
  const index = (list) => new Map((list || []).map((x) => [x.id, x]));
  const moved = [];
  for (const part of ['entities', 'constraints']) {
    const was = index(before?.[part]);
    for (const x of after?.[part] || []) {
      const old = was.get(x.id);
      const bare = (o) => JSON.stringify({ ...o, x: undefined, y: undefined, r: undefined });
      if (!old || bare(old) !== bare(x)) { out.add(x.id); if (part === 'constraints') for (const r of x.refs || []) out.add(r); }
      else if (JSON.stringify(old) !== JSON.stringify(x)) moved.push(x.id);
    }
  }
  if (!out.size) for (const id of moved) out.add(id);
  return out;
}

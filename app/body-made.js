/* SPDX-License-Identifier: Apache-2.0 */
/**
 * body-made.js — which bodies a build step changed or made, and which bodies went into each (0.15 MW.802; DOM-free, no imports).
 * krn-build.js calls it after every step and keeps the answer on the step's result (`made`); history-folders.js bodySteps reads it,
 * so that the history can show the steps of one body only. Nothing here touches the solids.
 *
 *   madeBy(f, before, after, look) → [{ id, from: [body ids] }] with `.gone` = [ids of bodies that were before and are no more] (0.16 MW.1046)
 *     before / after: [{ id, b }] the bodies before and after step f (`b` is the solid: the same object = not touched)
 *     look(entry) → { names: [face names], volume, box: [..] } of its solid
 *
 * A boolean that misses a body still hands back a new solid, so a new object alone does not count: the faces, the volume and the
 * place must differ. `from` follows face names (a step's own marks '@<step>', '@<step>#n' are taken off first: a copy, or the target
 * of a Combine, leads back to the body its faces came from), plus the bodies Combine was given, plus a body that vanished inside one.
 */
const same = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
const unchanged = (a, b) => a.names.length === b.names.length && same(a.volume, b.volume) && a.box.every((v, i) => same(v, b.box[i]))
  && a.names.slice().sort().join('\n') === b.names.slice().sort().join('\n');
const meet = (a, b) => [0, 1, 2].every((k) => a[k] <= b[k + 3] + 1e-6 && b[k] <= a[k + 3] + 1e-6);

export function madeBy(f, before, after, look) {
  if (before.length === after.length && after.every((e, i) => e.id === before[i].id && e.b === before[i].b)) return [];
  if (!before.length) return after.map((e) => ({ id: e.id, from: [] }));
  if (before.length === 1 && after.length === 1 && before[0].id === after[0].id) return [{ id: after[0].id, from: [after[0].id] }];
  const own = new RegExp('@' + f.id + '(#\\d+)?$');
  const old = new Map(before.map((e) => [e.id, e]));
  const owner = new Map();
  for (const e of before) for (const n of look(e).names) owner.set(n, e.id);
  const out = [];
  for (const e of after) {
    const was = old.get(e.id);
    if (was && (was.b === e.b || unchanged(look(was), look(e)))) continue;
    const from = new Set(was ? [e.id] : []);
    for (const n of look(e).names) {
      const id = owner.get(n) ?? owner.get(n.replace(own, ''));
      if (id !== undefined) from.add(id);
    }
    out.push({ id: e.id, from: [...from] });
  }
  if (f.type === 'combine') {
    // MW.1779: several targets; a join folds the other targets into the first
    const more = Array.isArray(f.targets) ? f.targets : [];
    const into = f.op === 'join' ? [f.target] : [f.target, ...more];
    const used = [...(f.op === 'join' ? more : []), ...(f.tools || [])].filter((id) => old.has(id));
    for (const to of out.filter((x) => into.includes(x.id))) to.from = [...new Set([...to.from, ...used])];
  }
  // a body swallowed whole by a join leaves no face behind: it went into the changed body whose box it met
  const used = new Set(out.flatMap((x) => x.from));
  const live = new Set(after.map((e) => e.id));
  for (const e of before) {
    if (live.has(e.id) || used.has(e.id) || f.type === 'removebody') continue;
    for (const x of out) if (meet(look(e).box, look(after.find((a) => a.id === x.id)).box)) x.from.push(e.id);
  }
  // 0.16 MW.1046: the ids that were there before and are in no later state (joined away, deleted, split off): `gone` is a property of the list
  // (an array's own field, so what bodySteps reads, the entries, is the same); krn-build.js also keeps it on the result as `gone`
  out.gone = before.filter((e) => !live.has(e.id)).map((e) => e.id);
  return out;
}

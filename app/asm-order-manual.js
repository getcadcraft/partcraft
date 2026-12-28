/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-order-manual.js — step names, and the manual made from a build order (DOM-free; 0.16 MW.1588): one saved view and one
 * instruction step per walk-through step, a sub-assembly's own steps before the step that puts it on. illustrate/ takes plain
 * data: views and steps with the ids each step adds.
 */
import * as MN from './illustrate/all.js';
import * as IN from './illustrate/instructions.js';
import { frames, walkOffsets } from './asm-order.js';
import { orderWords as W } from './asm-order-words.js';
import { howWords as H } from './asm-order-how-words.js';

export const EARLIER = '#c9ced4', PIECE = '#f2a33a', SCREW = '#3b7fd4';

/** "2 × post" for the ids, grouped by the name `nameOf` gives, in first-seen order. */
export function counted(ids, nameOf) {
  const n = new Map();
  for (const id of ids) { const name = nameOf(id); n.set(name, (n.get(name) || 0) + 1); }
  return [...n].map(([name, k]) => (k > 1 ? W('mw1588.times', { n: k, name }) : name)).join(', ');
}
const partName = (asm) => (id) => { const i = asm.instances.find((x) => x.id === id); return i ? asm.parts[i.part]?.name || i.name : id; };
export const subName = (asm, gid) => asm.subs?.find((g) => g.id === gid)?.name || gid;
export function withText(step) {
  if (!step.fasteners.length || step.loose) return '';
  const by = new Map(step.fasteners.map((f) => [f.inst, f.name]));
  return W('mw1588.with', { list: counted([...by.keys()], (id) => by.get(id)) });
}
/** A step's name: the person's title, else what it puts on. */
export function stepLabel(asm, step) {
  if (step.title) return step.title;
  if (step.loose) return W('mw1588.loose');
  if (step.sub) return W('mw1588.sub_put', { name: subName(asm, step.sub) });
  if (!step.adds.length) { const by = new Map(step.fasteners.map((f) => [f.inst, f.name])); return counted([...by.keys()], (id) => by.get(id)); }
  return counted(step.adds, partName(asm));
}
export const looseNames = (asm, step) => step.fasteners.map((f) => asm.instances.find((i) => i.id === f.inst)?.name || f.inst).join(', ');

/** made = { m, meshes } of the assembly (ws-illustrate.js manualFromAssembly). Adds the views and the instructions → made. */
export function orderManual(made, asm, steps, boxes, how = null) {   // how: asm-order-how.js howSteps (MW.1635)
  const { m, meshes } = made;
  const have = new Set(m.instances.map((i) => i.id));
  const out = [];
  const all = frames(steps);
  const glues = new Map();   // MW.1766: lower-cased glue name → { name, n: glued steps }
  for (const fr of all.slice(0, 200)) {
    const s = fr.step;
    const adds = s.adds.filter((id) => have.has(id)), screws = s.fasteners.map((f) => f.inst).filter((id) => have.has(id));
    const prior = new Set(fr.prior.filter((id) => have.has(id)));
    let title = stepLabel(asm, s);
    if (fr.inner) title = W('mw1588.sub_inner', { sub: subName(asm, fr.sub), label: title });
    const view = MN.addView(m, { name: title.slice(0, 120) });
    view.look = { style: 'flat', section: null, box: null, magnifier: null };
    const now = new Set([...adds, ...screws]);
    MN.setInstState(view, m.instances.filter((i) => !now.has(i.id) && !prior.has(i.id)).map((i) => i.id), { hide: true });
    MN.setInstState(view, [...prior], { color: EARLIER });
    MN.setInstState(view, adds, { color: PIECE });
    MN.setInstState(view, screws, { color: SCREW });
    for (const [id, o] of walkOffsets(s, boxes, 0)) { const half = o.map((v) => v / 2); if (have.has(id) && Math.hypot(...half) > 1e-9) view.moves[id] = half; }
    view.camera = MN.defaultCamera(MN.sceneBox(m, meshes, view), [1, 0.8, 1]);
    const h = how?.get(s);
    if (h?.kind === 'glue') for (const g of new Map((h.glues?.length ? h.glues : ['']).map((x) => [x.toLowerCase(), x]))) { const e = glues.get(g[0]) || { name: g[1] || H('mw1766.glue.word'), n: 0 }; e.n++; glues.set(g[0], e); }
    const notes = [h?.text || '', s.note || '', s.guess ? W('mw1588.guess') : '', s.loose ? W('mw1588.loose_note', { list: looseNames(asm, s) }) : ''].filter(Boolean).join('\n');
    out.push({ view: view.id, title: title.slice(0, 120), notes, warnings: h?.warnings || [], tools: h?.tools || [], picture: 'view', list: true, adds, fasteners: screws });
  }
  const doc = IN.defaultInstructions(m);
  doc.title = W('mw1588.doc_title', { name: asm.name }).slice(0, 120);
  doc.steps = out;
  if (glues.size) doc.supplies = [H('mw1766.glue.need', { list: [...glues.values()].map((e) => H(e.n === 1 ? 'mw1766.glue.need_1' : 'mw1766.glue.need_n', { name: e.name, n: e.n })).join(', ') })];
  m.instructions = IN.readInstructions(doc, { viewIds: new Set(m.views.map((v) => v.id)) });
  return { ...made, cut: all.length > 200 };
}

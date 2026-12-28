/* SPDX-License-Identifier: Apache-2.0 */
/** asm-gen-tools.js — 0.16 MW.1669: the two assistant tools for a sub-assembly built by a script (asm-gen.js). The script runs in its own sealed worker. */
import * as G from './asm-gen.js';
import * as SUB from './asm-sub.js';
import * as V from './vec.js';
import { createEngine } from './cs-client.js';
import { gw } from './asm-gen-words.js';

const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const bad = (m) => { throw new Error(m); };
const SHIPPED = ['wardrobe', 'shelf-unit', 'hinged-lid-frame'];
const RUN_MS = 60000;

let engine = null;
async function run(ctx, job) {
  engine ||= ctx.engine ? ctx.engine() : createEngine({ makeWorker: () => ctx.computeWorker(['cs-worker.js'], { name: 'PartCraft assistant sub-assembly script' }) });   // i18n-ignore: a worker's name
  let timer;
  const stop = new Promise((ok) => { timer = setTimeout(() => { engine.stop(); engine = null; ok({ ok: false, error: { message: gw('mw1669.ui.slow'), line: 0 } }); }, RUN_MS); });
  const r = await Promise.race([G.runScript(engine, job), stop]);
  clearTimeout(timer);
  if (!r.ok) bad((r.error.line ? 'line ' + r.error.line + ': ' : '') + r.error.message);   // i18n-ignore: read by the assistant
  return r;
}
const given = (values) => Object.fromEntries(Object.entries(values || {}).map(([k, v]) => [k, typeof v === 'boolean' ? v : String(v)]));
const typed = (lang, text, values, base) => {
  const r = G.valuesFromText(lang, text, given(values), base);
  if (r.unknown.length) bad('The script has no value "' + r.unknown[0] + '". It has: ' + (G.parseDeclared(lang, text).inputs || []).map((d) => d.key).join(', ') + '.');   // i18n-ignore: read by the assistant
  return r.values;
};
const answer = (asm, r, values, label) => ({ done: 'built', sub: { id: r.group.id, name: r.group.name, parts: SUB.subMembers(asm, r.group.id).length, joints: asm.joints.filter((j) => j.sub === r.group.id).map((j) => j.name) }, values, ...(r.lostJoints.length ? { removedJoints: r.lostJoints } : {}), undo: label });

export const GEN_TOOL_DEFS = [
  { name: 'assembly_generate', group: 'edit', title: 'Build a sub-assembly from a script', untrusted: true,
    description: 'Put a whole sub-assembly (parts, placements and joints) into the open assembly from a sub-assembly script and a few values. script: "wardrobe", "shelf-unit", "hinged-lid-frame", or the script text itself (calls asm_part, asm_box, asm_copy, asm_place, asm_joint; declare values as "% input name = default in min..max step s"). values: the declared values to change. at: where its origin goes, [x, y, z] mm (default the origin). One undo step; assembly_generated_set changes it later.',
    inputSchema: obj({ script: { type: 'string', maxLength: 200000, description: 'A shipped script name or the script text.' },
      lang: { type: 'string', enum: G.LANGS, description: 'Language of a script text (default craft).' },
      values: { type: 'object', description: 'Declared values by name.' },
      at: { type: 'array', minItems: 3, maxItems: 3, items: { type: 'number' }, description: 'Position of its origin, mm.' } }, ['script']),
    async preview(ctx, args) {   // the same run and the same answer on a copy: nothing is changed
      const copy = JSON.parse(JSON.stringify(await ctx.asm()));
      const { undo, ...r } = await this.exec({ ...ctx, asm: async () => copy, liveAsm: () => copy, commit: (l, fn) => fn(), rebuild: null }, args);
      return r;
    },
    async exec(ctx, args) {
      await ctx.asm();
      const name = String(args.script).trim(), shipped = SHIPPED.includes(name);
      const lang = shipped ? 'craft' : args.lang || 'craft';
      const text = shipped ? await (ctx.shipped ? ctx.shipped(name) : (await fetch(new URL('./subassemblies/' + name + '.craft', import.meta.url))).text()) : String(args.script);
      const r = await run(ctx, { lang, text, values: typed(lang, text, args.values), kernel: ctx.kernel?.() });
      const opts = { lang, text, title: shipped ? gw('mw1669.ex.' + name) : 'Script', values: r.values, gid: null, at: V.translation(args.at || [0, 0, 0]) };
      G.applyRecord(JSON.parse(JSON.stringify(ctx.liveAsm())), r.record, opts);   // tried on a copy: a refusal changes nothing
      const label = ctx.prefix + 'build a sub-assembly from a script';
      let made = null;
      ctx.commit(label, () => { made = G.applyRecord(ctx.liveAsm(), r.record, opts); });
      await ctx.rebuild?.();
      return answer(ctx.liveAsm(), made, r.values, label);
    } },
  { name: 'assembly_generated_set', group: 'edit', title: 'Change the values of a generated sub-assembly', untrusted: true,
    description: 'Run the script of a generated sub-assembly again with new values. Parts and joints whose keys stay keep their ids, so joints made to them stay; joints to a part that no longer exists are removed and listed. sub: its id or exact name. Refused when its parts were changed by hand unless discard_hand_edits is true. One undo step.',
    inputSchema: obj({ sub: { type: 'string', maxLength: 120, description: 'The sub-assembly: id or exact name.' }, values: { type: 'object', description: 'Declared values by name; the others stay.' },
      discard_hand_edits: { type: 'boolean', description: 'Build again even though parts inside were changed by hand.' } }, ['sub', 'values']),
    async preview(ctx, args) {   // the same run and the same answer on a copy: nothing is changed
      const copy = JSON.parse(JSON.stringify(await ctx.asm()));
      const { undo, ...r } = await this.exec({ ...ctx, asm: async () => copy, liveAsm: () => copy, commit: (l, fn) => fn(), rebuild: null }, args);
      return r;
    },
    async exec(ctx, args) {
      await ctx.asm();
      const live = ctx.liveAsm();
      const g = (live.subs || []).find((x) => x.id === args.sub || x.name === args.sub);
      if (!g) bad('No sub-assembly "' + args.sub + '".');   // i18n-ignore: read by the assistant
      if (!g.gen) bad(gw('mw1669.err.not_generated'));
      if (G.changedByHand(live, g.id) && !args.discard_hand_edits) bad('Parts inside ' + g.name + ' were changed by hand. Pass discard_hand_edits: true to build it again, or leave it.');   // i18n-ignore: read by the assistant
      const { lang, text, title } = g.gen;
      const r = await run(ctx, { lang, text, values: typed(lang, text, args.values, g.gen.values), kernel: ctx.kernel?.() });
      const opts = { lang, text, title, values: r.values, gid: g.id };
      G.applyRecord(JSON.parse(JSON.stringify(ctx.liveAsm())), r.record, opts);
      const label = ctx.prefix + 'change a generated sub-assembly';
      let made = null;
      ctx.commit(label, () => { made = G.applyRecord(ctx.liveAsm(), r.record, opts); });
      await ctx.rebuild?.();
      return answer(ctx.liveAsm(), made, r.values, label);
    } },
];

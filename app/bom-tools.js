/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program, not shown to the person (AGENTS-SPEC §5). */
/**
 * bom-tools.js — 0.14 MW.373: an assistant sets and clears the parts list marks and reads the list as a tree (DOM-free).
 *
 *   BOM_TOOL_DEFS: [{ name, group, title, description, inputSchema, exec(ctx, args) }]
 *   ctx = { prefix, asm(): Promise<assembly>, builds(): Map, commit(label, fn): one undo step }
 */
import { setPartOut, setSubMark, listTree, leftOutText } from './bom-marks.js';

const bad = (m) => { throw new Error(m); };
const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });

export const BOM_TOOL_DEFS = [
  { name: 'assembly_parts_list_mark', group: 'edit', title: 'Set or clear a parts list mark', untrusted: false,
    description: 'Mark a part or a sub-assembly of the open assembly for the parts list, or clear the mark. "one" (sub-assemblies only) lists a sub-assembly as one bought item: its inner parts are no rows and are not counted. "out" leaves a part or a sub-assembly out of the parts list, its totals, the CSV and the balloons. One undo step. Use assembly_describe for ids.',
    inputSchema: obj({
      kind: { type: 'string', enum: ['part', 'sub'], description: 'A part (id like "p1" or its name) or a sub-assembly (id like "g1" or its name).' },
      target: { type: 'string', maxLength: 120, description: 'The part or sub-assembly.' },
      mark: { type: 'string', enum: ['one', 'out'], description: 'Which mark.' },
      on: { type: 'boolean', description: 'true to set it, false to clear it.', default: true },
    }, ['kind', 'target', 'mark']),
    async exec(ctx, a) {
      const asm = await ctx.asm();
      const on = a.on !== false, ref = String(a.target ?? '');
      if (a.kind === 'part') {
        if (a.mark !== 'out') bad('A part can only be left out. List as one item is for sub-assemblies.');
        const hits = Object.entries(asm.parts).filter(([pid, p]) => pid === ref || p.name === ref);
        if (hits.length !== 1) bad(hits.length ? 'More than one part is called "' + ref + '": use its id.' : 'There is no part "' + ref + '" in the assembly.');
        let changed = false;
        ctx.commit(ctx.prefix + (on ? 'leave out of the parts list' : 'list again'), () => { changed = setPartOut(await_(asm, ctx), hits[0][0], on); });
        return { ok: true, changed, part: hits[0][0] };
      }
      const hits = (asm.subs || []).filter((g) => g.id === ref || g.name === ref);
      if (hits.length !== 1) bad(hits.length ? 'More than one sub-assembly is called "' + ref + '": use its id.' : 'There is no sub-assembly "' + ref + '" in the assembly.');
      let changed = false;
      ctx.commit(ctx.prefix + 'parts list mark', () => { changed = setSubMark(await_(asm, ctx), hits[0].id, a.mark, on); });
      return { ok: true, changed, sub: hits[0].id };
    } },
  { name: 'assembly_parts_list_tree', group: 'read', title: 'The parts list as a tree', untrusted: true,
    description: 'The parts list of the open assembly as a tree: sub-assemblies with their parts under them (a sub-assembly listed as one item has none), quantities, masses in grams, and what is left out by hand.',
    inputSchema: obj({}),
    async exec(ctx) {
      const asm = await ctx.asm();
      return { rows: listTree(asm, ctx.builds()).map((r) => ({ item: r.item, level: r.depth, kind: r.kind, name: r.name, quantity: r.qty, total: r.total, listedAsOne: r.one || undefined, massEachGrams: r.massEach, massTotalGrams: r.massTotal })), leftOut: leftOutText(asm) };
    } },
];
// the live assembly the commit edits (the read copy may be a snapshot): ctx.liveAsm when the window gives one
function await_(asm, ctx) { return ctx.liveAsm ? ctx.liveAsm() : asm; }

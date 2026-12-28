/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program, not shown to the person (AGENTS-SPEC §5). */
/**
 * bom-tools.js — 0.14 MW.373: an assistant sets and clears the parts list marks and reads the list as a tree (DOM-free).
 *
 *   BOM_TOOL_DEFS: [{ name, group, title, description, inputSchema, exec(ctx, args) }]
 *   ctx = { prefix, asm(): Promise<assembly>, builds(): Map, commit(label, fn): one undo step }
 */
import { setPartOut, setSubMark, setSubNumber, sameSubs, planMoveSub, moveSub, listTree, leftOutText } from './bom-marks.js';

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
  { name: 'assembly_sub_part_number', group: 'edit', title: 'Give a sub-assembly its own part number', untrusted: false,
    description: 'Set (or clear, with an empty number) the part number of a sub-assembly that is listed as one item: it shows in the Part number column of its line in every form of the parts list, the CSV and the drawing\'s parts list. Every copy that is the same line gets it. The sub-assembly must be marked "one" first (assembly_parts_list_mark).',
    inputSchema: obj({ target: { type: 'string', maxLength: 120, description: 'The sub-assembly: its id ("g1") or its name.' }, number: { type: 'string', maxLength: 40, description: 'The part number; empty clears it.' } }, ['target', 'number']),
    async exec(ctx, a) {
      const asm = await ctx.asm(), ref = String(a.target ?? '');
      const hits = (asm.subs || []).filter((g) => g.id === ref || g.name === ref);
      if (hits.length !== 1) bad(hits.length ? 'More than one sub-assembly is called "' + ref + '": use its id.' : 'There is no sub-assembly "' + ref + '" in the assembly.');
      if (!hits[0].bomOne) bad('"' + hits[0].name + '" is not listed as one item, so its line has no part number of its own. Mark it with assembly_parts_list_mark (mark "one") first.');
      let changed = false;
      ctx.commit(ctx.prefix + 'sub-assembly part number', () => { const live = await_(asm, ctx); for (const id of sameSubs(live, hits[0].id)) changed = setSubNumber(live, id, a.number) || changed; });
      return { ok: true, changed, sub: hits[0].id, number: String(a.number).trim().slice(0, 40) };
    } },
  { name: 'assembly_sub_move', group: 'edit', title: 'Move a sub-assembly into another or out to the top', untrusted: false,
    description: 'Move a whole sub-assembly into another sub-assembly, or out to the top of the assembly (into: empty or "top"), as dragging its line in the parts list tree does. Every part keeps its place; joints and rigid ties come along. Refused, in words, for a linked file, into itself, past the depth limit, or when it is all its sub-assembly holds.',
    inputSchema: obj({ target: { type: 'string', maxLength: 120, description: 'The sub-assembly to move: its id ("g1") or name.' }, into: { type: 'string', maxLength: 120, description: 'The sub-assembly it goes into (id or name), or "top".' } }, ['target', 'into']),
    async exec(ctx, a) {
      const asm = await ctx.asm();
      const find = (ref) => { const h = (asm.subs || []).filter((g) => g.id === ref || g.name === ref); if (h.length !== 1) bad(h.length ? 'More than one sub-assembly is called "' + ref + '": use its id.' : 'There is no sub-assembly "' + ref + '" in the assembly.'); return h[0]; };
      const g = find(String(a.target ?? '')), top = !a.into || String(a.into).toLowerCase() === 'top', to = top ? null : find(String(a.into));
      planMoveSub(asm, ctx.builds(), g.id, to ? to.id : null);   // refuses in words before anything changes
      ctx.commit(ctx.prefix + 'move sub-assembly', () => { moveSub(await_(asm, ctx), ctx.builds(), g.id, to ? to.id : null); });
      return { ok: true, sub: g.id, into: to ? to.id : 'top' };
    } },
  { name: 'assembly_parts_list_tree', group: 'read', title: 'The parts list as a tree', untrusted: true,
    description: 'The parts list of the open assembly as a tree: sub-assemblies with their parts under them (a sub-assembly listed as one item has none), quantities, masses in grams, and what is left out by hand. A part with pipes has kind "pipe" with its size (outside diameter x wall), lengthMm (center line of one copy, before later cuts), bends and pipes.',
    inputSchema: obj({}),
    async exec(ctx) {
      const asm = await ctx.asm();
      return { rows: listTree(asm, ctx.builds()).map((r) => ({ item: r.item, level: r.depth, kind: r.pipe ? 'pipe' : r.kind, ...(r.pipe || {}), name: r.name, quantity: r.qty, total: r.total, listedAsOne: r.one || undefined, massEachGrams: r.massEach, massTotalGrams: r.massTotal })), leftOut: leftOutText(asm) };
    } },
];
// the live assembly the commit edits (the read copy may be a snapshot): ctx.liveAsm when the window gives one
function await_(asm, ctx) { return ctx.liveAsm ? ctx.liveAsm() : asm; }

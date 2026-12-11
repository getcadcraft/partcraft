/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program, not shown to the person (AGENTS-SPEC §5). */
/**
 * asm-links-tools.js — 0.14 MW.359: an assistant lists the linked parts of the open assembly with their state and updates one or all.
 * The window (agents.js) runs this; the rules are asm-links.js, the same code the Links list uses.
 *
 *   LINK_TOOL_DEFS: [{ name, group, title, description, inputSchema, exec(ctx, args) }]
 *   ctx = { links(): the page's createPartLinks() object, asm(): the open assembly }
 */
import { listLinks } from './asm-links.js';

const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const rowsOf = (ctx) => listLinks(ctx.asm(), ctx.links().seen).map((r) => ({ file: r.file, part: r.name, state: r.state, copies: r.copies, editedHere: r.edited }));

export const LINK_TOOL_DEFS = [
  { name: 'assembly_links', group: 'read', title: 'List linked parts', untrusted: true,
    description: 'The parts of the open assembly that are linked to a file, each with the file, its state (current = same as the file, changed = the file has changed, missing = the file was not found, noaccess = the browser has not been allowed to read it yet) and how many placed copies use it. Looks at the files once (no permission prompt); changes nothing.',
    inputSchema: obj({}),
    async exec(ctx) { await ctx.links().check({ quiet: true }); return { links: rowsOf(ctx) }; } },
  { name: 'assembly_links_update', group: 'edit', title: 'Update linked parts', untrusted: false,
    description: 'Read a changed linked file again and replace the assembly\'s copy of that part (every placed copy), keeping the joints whose faces are still there; one undo step per file. Give `file` as listed by assembly_links, or all: true for every changed file. A part edited in the assembly is not touched by an assistant: say so to the person.',
    inputSchema: obj({ file: { type: 'string', maxLength: 300, description: 'One linked file, as assembly_links names it.' }, all: { type: 'boolean', description: 'Every file whose state is changed.' } }),
    async exec(ctx, a) {
      const l = ctx.links();
      await l.check({ quiet: true });
      const rows = listLinks(ctx.asm(), l.seen).filter((r) => (a.all ? r.state === 'changed' : r.file === a.file));
      if (!rows.length) throw new Error(a.all ? 'No linked file has changed.' : 'There is no linked file "' + String(a.file) + '". assembly_links lists them.');
      const skipped = [];
      for (const r of rows) {
        if (r.state !== 'changed') { skipped.push({ file: r.file, why: 'state is ' + r.state }); continue; }
        if (r.edited) { skipped.push({ file: r.file, why: 'edited in the assembly: the person must confirm the update' }); continue; }
        await l.update(r.file);
      }
      return { links: rowsOf(ctx), skipped };
    } },
];

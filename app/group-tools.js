/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program, not shown to the person (AGENTS-SPEC §5). */
/**
 * group-tools.js — 0.14 MW.366: an assistant makes, changes and dissolves Rigid groups of an assembly (DOM-free). The window (agents.js) runs
 * this; the rules and the solver hooks are asm-groups.js, the same code the Group button uses.
 *
 *   GROUP_TOOL_DEFS: [{ name, group: 'edit', title, description, inputSchema, exec(ctx, args) }]
 *   ctx = { prefix, asm(): Promise<assembly>, world(): Map|null (placeAll's world matrices), commit(label, fn): one undo step, rebuild?(): Promise }
 *
 * Parts are named by their id ("i3") or exactly by name, as assembly_describe lists them. Names come from the file and are only matched, never acted on.
 */
import * as G from './asm-groups.js';

const bad = (m) => { throw new Error(m); };
const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const PART = { type: 'string', maxLength: 120 };

function instOf(asm, ref) {
  const s = String(ref ?? '');
  const byId = asm.instances.find((i) => i.id === s);
  if (byId) return byId;
  const named = asm.instances.filter((i) => i.name === s);
  if (named.length === 1) return named[0];
  return bad(named.length ? 'More than one part is called "' + s + '": use its id from assembly_describe.' : 'There is no part "' + s + '" in the assembly. assembly_describe lists the ids and names.');
}
const idsOf = (asm, refs) => [...new Set((refs || []).map((r) => instOf(asm, r).id))];
function groupOf(asm, ref) {
  const s = String(ref ?? '');
  const g = (asm.groups || []).find((x) => String(x.id) === s) || (asm.groups || []).find((x) => x.name === s);
  return g || bad('There is no rigid group "' + s + '". assembly_describe lists the groups under rigidGroups.');
}
const row = (asm, g) => g ? { id: g.id, name: g.name, parts: g.parts.map((id) => ({ id, name: asm.instances.find((i) => i.id === id)?.name ?? null })) } : null;

export const GROUP_TOOL_DEFS = [
  { name: 'assembly_group', group: 'edit', title: 'Make or change a rigid group', untrusted: false,
    description: 'Lock parts of the open assembly together as a Rigid group, or change one. They keep their places relative to each other and move as one when any is dragged or driven by a joint; a joint between two members is held by the group. "make": two or more parts and an optional name, locked where they sit now. "add" or "remove": parts into or out of a group (a group left with fewer than two parts is dissolved). "rename". "dissolve": the parts stay where they are and become ordinary parts. A part is in one group only. One undo step each. Parts: ids or exact names from assembly_describe; a group: its id or name from assembly_describe rigidGroups.',
    inputSchema: obj({
      action: { type: 'string', enum: ['make', 'add', 'remove', 'rename', 'dissolve'], description: 'What to do.' },
      parts: { type: 'array', items: PART, maxItems: 500, description: 'make, add, remove: the parts.' },
      group: { type: 'string', maxLength: 120, description: 'add, remove, rename, dissolve: the group (id or name).' },
      name: { type: 'string', maxLength: 60, description: 'make: the name of the new group (optional); rename: the new name.' },
    }, ['action']),
    async exec(ctx, a) {
      const asm = await ctx.asm();
      const world = ctx.world();
      const label = ctx.prefix + a.action + ' rigid group';
      let made = null;
      if (a.action === 'make') {
        const ids = idsOf(asm, a.parts);
        if (ids.length < 2) bad('A group needs two or more parts.');
        ctx.commit(label, () => { made = G.makeGroup(ctx.liveAsm(), ids, world, a.name); });
        return { done: 'made', group: row(asm, G.groupById(ctx.liveAsm(), made.id)), undo: label };
      }
      const g = groupOf(asm, a.group);
      if (a.action === 'rename') {
        if (!a.name) bad('rename needs the new name.');
        ctx.commit(label, () => { G.renameGroup(ctx.liveAsm(), g.id, a.name); });
      } else if (a.action === 'dissolve') {
        ctx.commit(label, () => { G.dissolveGroup(ctx.liveAsm(), g.id, world); });
      } else if (a.action === 'add' || a.action === 'remove') {
        const ids = idsOf(asm, a.parts);
        if (!ids.length) bad(a.action + ' needs parts.');
        ctx.commit(label, () => { (a.action === 'add' ? G.addToGroup : G.removeFromGroup)(ctx.liveAsm(), g.id, ids, world); });
      } else bad('Unknown action.');
      if (ctx.rebuild) await ctx.rebuild();
      return { done: a.action, group: row(ctx.liveAsm(), G.groupById(ctx.liveAsm(), g.id)), undo: label };
    } },
];

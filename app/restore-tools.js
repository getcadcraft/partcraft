/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program or a script, not shown to the person (AGENTS-SPEC §5). */
/**
 * restore-tools.js — 0.14 MW.357: the restore points of the part as tools for an assistant (DOM-free; the data and the rules are restore-pc.js).
 *
 *   RESTORE_TOOL_DEFS: [{ name, group: 'read'|'edit', untrusted, title, description, inputSchema, exec(ctx, args, client) }]
 *   ctx = { prefix, part(), built(): Promise, change(label, fn) (one undo step, no rebuild), commit(label, fn) (one undo step, rebuilds),
 *           check?(), picture?() → a small JPEG data URL | null }
 *
 * Adding a point and restoring one are each ONE undo step here (the person's own Add is outside undo like other file data).
 * A point's name is words from a file: handed over marked untrusted, never acted on.
 */
import * as RP from './restore-pc.js';

const bad = (m) => { throw new Error(m); };
const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const SAY = { 'restore.err.count': 'The part already has the most restore points and every one is named: delete one in Restore points first.', 'restore.err.size': 'The restore points would be too large for the file: delete an older one in Restore points first.' };
const row = (p) => ({ id: p.id, name: p.name, at: new Date(p.at).toISOString(), automatic: !!p.auto, size_bytes: p.z.length + (p.img ? p.img.length : 0), has_picture: !!p.img });
const find = (list, key) => list.find((p) => p.id === String(key)) || (list.filter((p) => p.name === String(key)).length === 1 ? list.find((p) => p.name === String(key)) : null);

export const RESTORE_TOOL_DEFS = [
  { name: 'restore_points_list', group: 'read', untrusted: true, title: 'List the restore points of the part',
    description: 'The restore points kept in the part\'s file, newest first: id, name, time, whether a save made it, size. A restore point is a named version of the whole part.',
    inputSchema: obj({}),
    exec: async (ctx) => {
      const d = RP.readData(ctx.part());
      return { count: d.list.length, max: RP.LIMITS.maxPoints, point_at_every_save: d.auto, points: [...d.list].reverse().map(row) };
    } },
  { name: 'restore_point_add', group: 'edit', untrusted: true, rollbackPreview: true, title: 'Add a restore point',
    description: 'Name the part as it is now ("before the new hinge") so it can be brought back later. One undo step. The person sees it in File › Restore points and keeps it by saving the file.',
    inputSchema: obj({ name: { type: 'string', minLength: 1, maxLength: 80, description: 'The name of the version.' } }, ['name']),
    exec: async (ctx, a) => {
      ctx.check?.();
      await ctx.built();
      const name = String(a.name).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
      if (!name) bad('Give the restore point a name.');
      const point = await RP.makePoint(ctx.part(), name, { img: ctx.picture ? ctx.picture() : null });
      let r = null;
      const label = ctx.prefix + 'add restore point ' + name;
      ctx.change(label, () => { r = RP.addTo(ctx.part(), point); });
      if (!r.ok) bad(SAY[r.code] || r.code);
      return { added: row(point), undo: label };
    } },
  { name: 'restore_point_restore', group: 'edit', untrusted: true, rollbackPreview: true, title: 'Bring a restore point back',
    description: 'Put the part back as a restore point has it, in one undo step ("Restore: <name>"); the other restore points stay. Give the id from restore_points_list, or a name that only one point has.',
    inputSchema: obj({ id: { type: 'string', minLength: 1, maxLength: 80, description: 'The point\'s id, or its name when one point has it.' } }, ['id']),
    exec: async (ctx, a) => {
      ctx.check?.();
      const p = find(RP.readData(ctx.part()).list, a.id);
      if (!p) bad('There is no restore point "' + String(a.id).slice(0, 80) + '" (or two share that name). restore_points_list shows the ids.');
      let text; try { text = await RP.textOf(p); } catch { bad('That restore point cannot be read.'); }
      const label = ctx.prefix + 'Restore: ' + p.name;
      await ctx.commit(label, () => { RP.putBack(ctx.part(), text); });
      await ctx.built();
      return { restored: row(p), undo: label };
    } },
];

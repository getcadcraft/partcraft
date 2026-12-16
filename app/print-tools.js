/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program or a script, not shown to the person (AGENTS-SPEC §5). */
/**
 * print-tools.js — 0.14 MW.369: the printer and print material lists, and the choice a part keeps, as tools for an assistant (DOM-free).
 *   PRINT_TOOL_DEFS: [{ name, group: 'read'|'edit', title, description, inputSchema, exec(ctx, args) }]
 *   ctx = { part(), lists() → { printers, materials }, change(label, fn) (one undo step, no rebuild), setNozzle?(mm) }
 * Nothing is sent to a printer; the lists are the person's (Settings › Printers and print materials) and these tools only read them.
 */
import * as L from './print-lists.js';

const bad = (m) => { throw new Error(m); };
const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const find = (arr, name) => arr.find((x) => x.name.toLowerCase() === String(name).toLowerCase());

export const PRINT_TOOL_DEFS = [
  { name: 'print_lists', group: 'read', title: 'Printers and print materials', description: 'The named printers (bed, shape, nozzles) and print materials (density, price per kilogram, shrink) the person keeps, and what the open part keeps: the printer, nozzle and material it is meant for, and whether those copies still match the lists. Changes nothing.',
    inputSchema: obj({}),
    exec: (ctx) => {
      const lists = ctx.lists(), kept = ctx.part().printChoice || null;
      return { printers: lists.printers, materials: lists.materials, part: kept, state: kept ? L.choiceState(lists, kept) : { printer: 'none', material: 'none' } };
    } },
  { name: 'print_choice_set', group: 'edit', title: 'Set the printer and material of the part', description: 'Choose, by name from print_lists, the printer, nozzle width and print material the open part is meant for; the values are copied into the part. A body of the part may take its own material (body = its id). One undo step, no rebuild. Check for 3D printing, the gap ladder and the print plate then use them. Pass clear: true to forget the choice.',
    inputSchema: obj({ printer: { type: 'string', maxLength: 60 }, nozzle: { type: 'number', minimum: 0.1, maximum: 2, description: 'One of the printer\'s nozzle widths; the printer\'s default when left out.' }, material: { type: 'string', maxLength: 60 }, body: { type: 'string', maxLength: 40, description: 'Body id: the material then applies to this body only.' }, clear: { type: 'boolean', default: false } }),
    exec: (ctx, a = {}) => {
      const lists = ctx.lists(), part = ctx.part();
      if (a.clear) {   // MW.788: the named print settings are not part of this choice and stay
        ctx.change('Assistant: clear the print choice', () => { const s = part.printChoice?.settings; if (s) part.printChoice = { settings: s }; else delete part.printChoice; });
        return { cleared: true };
      }
      const printer = a.printer !== undefined ? find(lists.printers, a.printer) || bad('There is no printer "' + a.printer + '" in the list. print_lists shows them.') : null;
      const material = a.material !== undefined ? find(lists.materials, a.material) || bad('There is no print material "' + a.material + '" in the list. print_lists shows them.') : null;
      if (a.nozzle !== undefined && !(printer || part.printChoice?.printer)) bad('Choose a printer to give a nozzle for.');
      const base = part.printChoice || {};
      const nz = a.nozzle !== undefined ? a.nozzle : undefined, pr = printer || base.printer;
      if (nz !== undefined && !pr.nozzles.includes(nz)) bad('That printer\'s nozzles are ' + pr.nozzles.join(', ') + ' mm.');
      const next = JSON.parse(JSON.stringify(base));
      if (a.body !== undefined) {
        if (!material) bad('A body needs a material.');
        next.bodies = { ...(next.bodies || {}), [a.body]: { ...material } };
      } else if (printer || material) {
        const k = L.keepChoice(lists, { printer: printer?.name ?? base.printer?.name, nozzle: nz ?? (printer ? undefined : base.nozzle), material: material?.name ?? base.material?.name });
        if (!printer && base.printer) { k.printer = base.printer; k.nozzle = nz ?? base.nozzle; }
        if (!material && base.material) k.material = base.material;
        Object.assign(next, { printer: k.printer, nozzle: k.nozzle, material: k.material });
        for (const key of ['printer', 'nozzle', 'material']) if (next[key] === undefined) delete next[key];
      } else bad('Give a printer, a material, or clear: true.');
      const clean = L.cleanChoice(next);
      ctx.change('Assistant: set the print choice', () => { if (clean) part.printChoice = clean; else delete part.printChoice; });
      if (clean?.nozzle && ctx.setNozzle) ctx.setNozzle(clean.nozzle);
      return { choice: clean, state: clean ? L.choiceState(lists, clean) : null };
    } },
];

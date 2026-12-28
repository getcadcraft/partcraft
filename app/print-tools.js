/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program or a script, not shown to the person (AGENTS-SPEC §5). */
/**
 * print-tools.js — 0.14 MW.369: the printer and print material lists, and the choice a part keeps, as tools for an assistant (DOM-free).
 *   PRINT_TOOL_DEFS: [{ name, group: 'read'|'edit', title, description, inputSchema, exec(ctx, args) }]
 *   ctx = { part(), lists() → { printers, materials }, change(label, fn) (one undo step, no rebuild), setNozzle?(mm), light() → the print stage's Use less filament (MW.1640), study() → its Infill from study (MW.1800) }
 * Nothing is sent to a printer; the lists are the person's (Settings › Printers and print materials) and these tools only read them.
 */
import * as L from './print-lists.js';

const bad = (m) => { throw new Error(m); };
const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const find = (arr, name) => arr.find((x) => x.name.toLowerCase() === String(name).toLowerCase());

// MW.1640: the settings asked for, as print-light-ui.js takes them
const lightOpts = (a) => ({ level: a.level === 'typed' || a.walls !== undefined || a.infill !== undefined ? { walls: a.walls ?? 2, infill: a.infill ?? 10 } : a.level, margin: a.margin, off: a.leave_out });
const lightOf = async (ctx) => (await ctx.light?.()) || bad('The 3D Print add-on is not there, so there is no print stage.');
const lightSeen = (p) => ({ walls: p.job.walls, infill: p.job.infill, was: p.now, already_as_light: p.already, regions: p.regions, places: p.places.map((q) => ({ id: q.id, kind: q.what, label: q.label, on: q.body, kept: !p.off.includes(q.id) && p.kept.some((k) => k.place.id === q.id) })), joined: p.merged, not_on_the_bed: p.dropped.length });
// MW.1800: what Infill from study planned, without its bookkeeping
const studySeen = (p) => ({ load_cases_taken_together: p.cases > 1 ? p.cases : undefined, peak_share_of_yield: Math.round(p.peak / p.yield * 1000) / 1000, levels: p.levels.map((l) => ({ share_of_yield_percent: l.share, infill: l.infill, walls: l.walls, share_of_volume: Math.round(l.part * 10000) / 10000, boxes: l.boxes, left_out_because: l.why || undefined })), regions: p.regions });
const LIGHT_INPUT = { level: { type: 'string', enum: ['light', 'lighter', 'typed'], description: 'light: 2 walls, 10 % infill (the default); lighter: 2 walls, 5 %; typed: walls and infill.' }, walls: { type: 'integer', minimum: 1, maximum: 8 }, infill: { type: 'number', minimum: 0, maximum: 100 }, margin: { type: 'number', minimum: 0, maximum: 30, description: 'mm kept round each place (3 by default).' }, leave_out: { type: 'array', items: { type: 'string', maxLength: 200 }, maxItems: 500, description: 'Ids of places (from print_light_plan) that need not keep their strength.' } };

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
        ctx.change('Assistant: clear the print choice', () => { const { settings: s, more: m, extras: x, light: l, study: y } = part.printChoice || {}; if (s || m || x || l || y) part.printChoice = { ...(s ? { settings: s } : {}), ...(m ? { more: m } : {}), ...(x ? { extras: x } : {}), ...(l ? { light: l } : {}), ...(y ? { study: y } : {}) }; else delete part.printChoice; });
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
  { name: 'print_light_plan', group: 'read', title: 'Plan a print with less filament', description: 'What a lighter print would be: fewer walls and less infill everywhere except round the holes, threads, clips, screw seats and other fit places, which keep the walls and infill the print has now (as stronger regions). The outside shape is the same; no strength is checked. Slices the plate both ways with CadCraft basic and gives the grams, time and cost of each. Opens the print stage; changes nothing.',
    inputSchema: obj(LIGHT_INPUT),
    exec: async (ctx, a = {}) => {
      const r = await (await lightOf(ctx)).workOut(lightOpts(a));
      if (!r.ok) bad(r.why);
      return { ...lightSeen(r.plan), before: r.saving.before, after: r.saving.after, share_of_filament_saved: Math.round(r.saving.share * 1000) / 1000 };
    } },
  { name: 'print_light_apply', group: 'edit', title: 'Use less filament', description: 'Do what print_light_plan shows: set the print\'s walls and infill lower and add stronger regions round the fit places, so they stay as they are. One step of the print layout\'s undo; print_light_undo puts it back. The part\'s shape is not changed.',
    inputSchema: obj(LIGHT_INPUT),
    exec: async (ctx, a = {}) => {
      const r = (await lightOf(ctx)).apply(lightOpts(a));
      if (!r.ok) bad(r.why);
      return { applied: r.message, ...lightSeen(r.plan) };
    } },
  { name: 'print_light_undo', group: 'edit', title: 'Put the print settings back', description: 'Restore the walls and infill print_light_apply changed and remove only the stronger regions it added; regions the person made stay.',
    inputSchema: obj({}),
    exec: async (ctx) => { const r = (await lightOf(ctx)).putBack(); return { restored: r.ok, note: r.ok ? undefined : 'Nothing was made lighter.' }; } },
  { name: 'print_infill_from_study', group: 'edit', title: 'Infill from study', description: 'Stronger print regions placed where the part\'s solved static stress study needs them: up to three levels (by default 25, 50 and 75 % of the material\'s yield) with their own infill and walls, as boxes on the bed. Without apply it only plans and changes nothing; with apply: true the boxes are added as stronger regions (one step of the print layout\'s undo). Needs a current static study of the part; solve: true solves it first. A group of elements holding less than min_share percent of the volume is left out, so a single peak does not make a region. The study assumes solid material: this does not show that the print is strong enough. Opens the print stage.',
    inputSchema: obj({ apply: { type: 'boolean', default: false }, solve: { type: 'boolean', default: false, description: 'Solve the static study first when it has no current result.' }, levels: { type: 'array', maxItems: 3, items: obj({ share: { type: 'number', minimum: 1, maximum: 200, description: 'Percent of yield.' }, infill: { type: 'number', minimum: 0, maximum: 100 }, walls: { type: 'integer', minimum: 1, maximum: 20 } }, ['share', 'infill', 'walls']) }, min_size: { type: 'number', minimum: 0, maximum: 100, description: 'mm; a smaller box is merged or dropped (4).' }, min_share: { type: 'number', minimum: 0, maximum: 20, description: 'Percent of the part\'s volume (0.5).' }, put_back: { type: 'boolean', default: false, description: 'Remove the regions this tool or the window added; nothing else.' } }),
    exec: async (ctx, a = {}) => {
      const study = (await ctx.study?.()) || bad('The 3D Print add-on is not there, so there is no print stage.');
      if (a.put_back) return { restored: study.putBack().ok };
      if (a.solve && ['unsolved', 'stale'].includes(study.state().state)) await study.solve({});
      const opts = { levels: a.levels, minSize: a.min_size, minShare: a.min_share };
      const r = a.apply ? study.apply(opts) : study.plan(opts);
      if (!r.ok) bad(r.why);
      return a.apply ? { applied: r.message, ...studySeen(r.plan) } : studySeen(r);
    } },
];

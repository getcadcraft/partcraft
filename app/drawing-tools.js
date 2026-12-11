/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program or a script, not shown to the person (AGENTS-SPEC §5). */
/**
 * drawing-tools.js — FX.1027: the core of the drawing as assistant tools (DOM-free). drawing_make (agents.js, MW.252) makes the first
 * draft; these read and change the drawing the part already holds: the sheets, the views (standard, section, detail), the dimensions.
 * Every change is one undo step, on a copy first: a drawing the file reader would refuse is never kept.
 *
 *   DRAWING_TOOL_DEFS: [{ name, group, title, description, inputSchema, exec(ctx, args) }]
 *   ctx = { prefix, part(), regen(), built(): Promise, change(label, fn) (one undo step, no rebuild), refresh?() (the open sheet redraws) }
 *
 * Not here (written on FX.1027 as the opt-in rest): balloons, weld symbols and notes (drawing_item_add), alignment lines,
 * and exporting the PDF, SVG or DXF of a drawing that is already open.
 */
import * as DM from './drawing-model.js';
import * as DD from './drawing-dim-store.js';
import * as A from './drawing-anchors.js';
import { readPart } from './part.js';

const bad = (m) => { throw new Error(m); };
const clone = (x) => JSON.parse(JSON.stringify(x));
const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const r3 = (v) => Math.round(v * 1000) / 1000;
const PAPER_KEYS = ['a4', 'a3', 'a2', 'a1', 'a0', 'ansi-a', 'ansi-b', 'ansi-c', 'ansi-d', 'ansi-e'];
const SCALES = [10, 5, 2, 1, 0.5, 1 / 2.5, 0.2, 0.1, 0.05, 1 / 25, 0.02, 1 / 75, 0.01, 0.005, 0.002, 0.001];
const PT2 = { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 };
const VIEW = { type: 'string', maxLength: 12, description: 'A view id from drawing_describe: front, top, right, iso, section, detail, or v1, v2 …' };

const drawingOf = (ctx) => ctx.part().drawing || bad('The part has no drawing yet. drawing_make makes the first one.');
const viewKnown = (d, id) => DM.BUILTIN_VIEWS.includes(id) || !!DM.addedView(d, id);
const viewRow = (d, id) => {
  const v = DM.addedView(d, id), l = DM.layoutOf(d, id);
  return { id, type: v ? v.type : (id === 'section' || id === 'detail' ? id : 'standard'), ...(v?.std ? { std: v.std } : DM.STANDARD_VIEWS.includes(id) ? { std: id } : {}), ...(v?.letter ? { letter: v.letter } : {}),
    sheet: DM.viewSheet(d, id), ...(l.at ? { at: l.at.map(r3) } : {}), ...(l.scale ? { scale: l.scale } : {}), ...(l.hidden ? { hidden: true } : {}), ...(v?.of ? { of: v.of } : {}) };
};

/** The drawing as a copy, changed by fn(copy), checked by the file reader; then kept as one undo step. → fn's result */
async function edit(ctx, label, fn) {
  ctx.check?.();
  const part = ctx.part();
  const d = clone(drawingOf(ctx));
  const out = fn(d);
  const trial = clone(part); trial.drawing = d;
  try { readPart(trial); } catch (e) { bad('That drawing is not valid: ' + (e.message || e)); }
  ctx.change(ctx.prefix + label, () => { ctx.part().drawing = d; });
  if (ctx.refresh) await ctx.refresh();
  return { ...out, undo: ctx.prefix + label };
}

/** An anchor for a dimension from an edge handle ("E7", from edges_list): a line is the whole edge, a circle its center; ":mid" its middle. */
function anchorOf(regen, ref) {
  const m = /^E(\d{1,6})(:mid)?$/.exec(String(ref));
  const e = m && regen?.edges?.[+m[1]];
  if (!e) bad('"' + ref + '" is not an edge of the current build. edges_list gives the handles ("E7", or "E7:mid" for the middle of the edge).');
  if (e.faces.includes('?')) bad(ref + ' has no stable face names, so a dimension cannot hold to it.');
  if (m[2]) return A.stored({ k: 'm', faces: e.faces, p: e.at });
  const c = A.circOf(e);
  if (c) return A.stored({ k: 'c', faces: e.faces, p: e.at, o: c.c, n: c.n, r: c.r });
  if (e.type === 'line' && e.a && e.b) return A.stored({ k: 'l', faces: e.faces, p: e.at, a: e.a, b: e.b });
  return bad(ref + ' is a curve that is neither a straight edge nor a circle.');
}

export const DRAWING_TOOL_DEFS = [
  { name: 'drawing_describe', group: 'read', title: 'Describe the drawing',
    description: 'The part\'s drawing: its sheets (size, scale), every view (id, kind, sheet, place, scale), the dimensions (id, view, type, what they are attached to) and the counts of other things. Read this for the ids the other drawing tools take.',
    inputSchema: obj({}),
    exec: async (ctx) => {
      const d = ctx.part().drawing;
      if (!d) return { drawing: false, note: 'The part has no drawing yet. drawing_make makes the first one.' };
      return { drawing: true, sheets: DM.sheetsOf(d).map((s) => ({ ...s, ...(s.scale ? { scale: s.scale } : {}) })), views: DM.viewIds(d).map((id) => viewRow(d, id)),
        dimensions: (d.dims || []).map((q) => ({ id: q.id, view: q.view, type: q.type, ...(q.src ? { from: q.src } : {}), refs: (q.refs || []).map((r) => r.k), ...(q.last?.text ? { text: q.last.text } : {}) })),
        counts: { notes: (d.notes || []).length, items: (d.items || []).length, marks: (d.marks || []).length } };
    } },
  { name: 'drawing_view_add', group: 'edit', title: 'Add a view',
    description: 'Add a view to the drawing: a standard view (front, back, left, right, top, bottom, iso), a section (look: front, top or right, cut at a position along the viewing direction), or a detail (a circle of radius r at a point of its parent view, drawn larger). It goes on a sheet (default 1) at a place on it (sheet mm from the lower left corner) or where the sheet puts it.',
    inputSchema: obj({ kind: { type: 'string', enum: ['standard', 'section', 'detail'] }, std: { type: 'string', enum: DM.STANDARD_VIEWS, description: 'standard: which view.' },
      look: { type: 'string', enum: DM.LOOKS, description: 'section: which standard view it is cut from.' }, cut_at: { type: 'number', description: 'section: where the cut is, in mm along the viewing direction (default: the middle).' },
      of: { ...VIEW, description: 'detail: the view it enlarges.' }, center: { ...PT2, description: 'detail: the circle\'s center in the parent view\'s own mm (from its middle).' }, radius: { type: 'number', minimum: 0.001, description: 'detail: the circle\'s radius, mm.' },
      times: { type: 'number', description: 'detail: how many times larger than its parent (2, 2.5, 4, 5, 10 …).' },
      sheet: { type: 'string', maxLength: 6, description: 'The sheet id (default s1).' }, at: { ...PT2, description: 'The view\'s middle on the sheet, mm.' }, scale: { type: 'number', enum: SCALES, description: 'The view\'s own scale (default: the sheet\'s).' } }, ['kind']),
    exec: async (ctx, a) => edit(ctx, 'add view', (d) => {
      const sheet = a.sheet || 's1';
      if (!DM.sheetsOf(d).some((s) => s.id === sheet)) bad('There is no sheet "' + sheet + '". drawing_describe lists them.');
      let def;
      if (a.kind === 'standard') def = { type: 'standard', std: a.std || bad('A standard view needs "std".') };
      else if (a.kind === 'section') def = { type: 'section', look: a.look || bad('A section needs "look" (front, top or right).'), ...(typeof a.cut_at === 'number' ? { at: a.cut_at } : {}) };
      else {
        if (!a.of || !viewKnown(d, a.of)) bad('A detail needs "of": a view id from drawing_describe.');
        if (!a.center || typeof a.radius !== 'number') bad('A detail needs "center" and "radius".');
        def = { type: 'detail', of: a.of, at: a.center, r: a.radius, scale: a.times || 2 };
      }
      const id = DM.addView(d, def, sheet);
      if (a.at) DM.setLayout(d, id, { at: a.at });
      if (a.scale) DM.setLayout(d, id, { scale: a.scale });
      return { view: viewRow(d, id) };
    }) },
  { name: 'drawing_view_edit', group: 'edit', title: 'Move or re-scale a view',
    description: 'Change a view: its place on the sheet (at, sheet mm), the sheet it is on, its own scale, hide it or show it again (hidden). Only what is named changes.',
    inputSchema: obj({ view: VIEW, at: PT2, sheet: { type: 'string', maxLength: 6 }, scale: { type: 'number', enum: SCALES }, hidden: { type: 'boolean' } }, ['view']),
    exec: async (ctx, a) => edit(ctx, 'edit view ' + a.view, (d) => {
      if (!viewKnown(d, a.view)) bad('There is no view "' + a.view + '". drawing_describe lists them.');
      if (a.sheet !== undefined) { if (!DM.sheetsOf(d).some((s) => s.id === a.sheet)) bad('There is no sheet "' + a.sheet + '".'); DM.moveToSheet(d, a.view, a.sheet); }
      const patch = {};
      if (a.at) patch.at = a.at;
      if (a.scale) patch.scale = a.scale;
      if (a.hidden !== undefined) patch.hidden = a.hidden || null;
      DM.setLayout(d, a.view, patch);
      return { view: viewRow(d, a.view) };
    }) },
  { name: 'drawing_view_delete', group: 'edit', title: 'Delete a view',
    description: 'Take a view off the drawing, with the views made from it (a section, a detail) and the dimensions on them. One of the four standard views is hidden instead of deleted.',
    inputSchema: obj({ view: VIEW }, ['view']),
    exec: async (ctx, a) => edit(ctx, 'delete view ' + a.view, (d) => {
      if (!viewKnown(d, a.view)) bad('There is no view "' + a.view + '". drawing_describe lists them.');
      return { removed: DM.removeView(d, a.view) };
    }) },
  { name: 'drawing_dimension_add', group: 'edit', title: 'Add a dimension',
    description: 'Dimension a view. Three ways: (1) model: a dimension the part already holds (feature + dim "k3" from sketch_get, or field depth, r, chamfer), shown in this view; (2) a straight edge\'s length (edge "E7" from edges_list) as aligned, h or v; (3) two edges (their middles, or circle centers) as aligned, h or v; radius or diameter of a circular edge. The edge handles are valid until the next edit of the part.',
    inputSchema: obj({ view: VIEW, type: { type: 'string', enum: ['model', 'aligned', 'h', 'v', 'radius', 'diameter'] }, feature: { type: 'string', maxLength: 60, description: 'model: the feature\'s id ("f3") or name.' },
      dim: { type: 'string', maxLength: 12, description: 'model: the sketch dimension\'s id ("k3").' }, field: { type: 'string', enum: ['depth', 'r', 'chamfer'], description: 'model: a feature\'s own number.' },
      edges: { type: 'array', items: { type: 'string', maxLength: 12 }, minItems: 1, maxItems: 2, description: 'Edge handles: "E7" (a line: its length; a circle: its center), "E7:mid" (its middle).' }, offset: { ...PT2, description: 'Where the dimension line sits, sheet mm from the default place.' } }, ['view', 'type']),
    exec: async (ctx, a) => { await ctx.built?.(); return edit(ctx, 'add dimension', (d) => {
      if (!viewKnown(d, a.view)) bad('There is no view "' + a.view + '". drawing_describe lists them.');
      const off = a.offset || [0, 0];
      let def;
      if (a.type === 'model') {
        const f = ctx.part().features.find((x) => x.id === a.feature || x.name === a.feature) || bad('There is no feature "' + a.feature + '".');
        if (!a.dim === !a.field) bad('A model dimension needs "dim" (a sketch dimension id) or "field", one of them.');
        def = { view: a.view, type: 'model', off, src: a.dim ? { f: f.id, k: a.dim } : { f: f.id, field: a.field }, refs: [] };
      } else {
        if (!a.edges || !a.edges.length) bad('Give "edges": handles from edges_list.');
        const refs = a.edges.map((e) => anchorOf(ctx.regen(), e));
        if ((a.type === 'radius' || a.type === 'diameter') && (refs.length !== 1 || refs[0].k !== 'c')) bad(a.type + ' takes one circular edge.');
        if (a.type !== 'radius' && a.type !== 'diameter' && refs.length === 1 && refs[0].k !== 'l') bad('One edge gives a length only for a straight edge; give two edges for a distance.');
        def = { view: a.view, type: a.type, off, refs };
      }
      const id = DD.addDim(d, def);
      return { dimension: { id, view: a.view, type: a.type } };
    }); } },
  { name: 'drawing_dimension_delete', group: 'edit', title: 'Delete a dimension',
    description: 'Remove a dimension (its id from drawing_describe).',
    inputSchema: obj({ dimension: { type: 'string', maxLength: 12 } }, ['dimension']),
    exec: async (ctx, a) => edit(ctx, 'delete dimension', (d) => {
      if (!DD.dimById(d, a.dimension)) bad('There is no dimension "' + a.dimension + '". drawing_describe lists them.');
      DD.removeDim(d, a.dimension);
      return { removed: a.dimension };
    }) },
  { name: 'drawing_sheet_set', group: 'edit', title: 'Set a sheet',
    description: 'Change a sheet: its paper size, orientation, standard scale, or name (added sheets), or add a sheet (add: true). Sheet 1 is s1.',
    inputSchema: obj({ sheet: { type: 'string', maxLength: 6, description: 'The sheet id (default s1). With add: true, the new sheet gets these settings.' }, add: { type: 'boolean', default: false }, size: { type: 'string', enum: PAPER_KEYS }, portrait: { type: 'boolean' },
      scale: { type: 'number', enum: SCALES }, name: { type: 'string', maxLength: 40 } }),
    exec: async (ctx, a) => edit(ctx, a.add ? 'add sheet' : 'set sheet', (d) => {
      let id = a.sheet || 's1';
      const patch = {};
      if (a.size) patch.size = a.size;
      if (a.portrait !== undefined) patch.portrait = a.portrait || null;
      if (a.scale) patch.scale = a.scale;
      if (a.name !== undefined) patch.name = a.name;
      if (a.add) { id = DM.addSheet(d, {}); }
      else if (!DM.sheetsOf(d).some((s) => s.id === id)) bad('There is no sheet "' + id + '". drawing_describe lists them.');
      if (id === 's1') delete patch.name;
      DM.setSheet(d, id, patch);
      return { sheet: DM.sheetsOf(d).find((s) => s.id === id) };
    }) },
];

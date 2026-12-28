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
 * 0.15 (FX.1027, the rest): drawing_item_add (note, leader, balloon on a body, weld symbol, alignment line, the bodies list as a table),
 * drawing_item_delete, and drawing_export (PDF of every sheet, SVG, DXF or DWG of one sheet, to a path or a download).
 *   ctx also: compose?(d) → Promise<(d, sheetId) => composed sheet> (puts what sits on an alignment line on it), files?(format, sheet) → Promise<[{ name, bytes, mime }]>,
 *   write?(file, args) → Promise<{ path | downloaded }>, allowed?(group) → bool.
 */
import * as DM from './drawing-model.js';
import * as DD from './drawing-dim-store.js';
import * as A from './drawing-anchors.js';
import { occluder, depthPlaces, hitLength, withDepth } from './drawing-pick-stack.js';   // MW.1579
import { namer, edgeLabel } from './topo-names.js';
import { exportBodies } from './bodies.js';
import { readPart, TITLE_FIELDS } from './part.js';
import { t } from './i18n.js';
import * as I from './drawing-items.js';
import * as G from './gdt.js';
import * as BL from './drawing-body-list.js';
import { bodyLabel } from './bodies.js';   // MW.1580
import { basisOf } from './drawing-views.js';

const bad = (m) => { throw new Error(m); };
const clone = (x) => JSON.parse(JSON.stringify(x));
const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const r3 = (v) => Math.round(v * 1000) / 1000;
const PAPER_KEYS = ['a4', 'a3', 'a2', 'a1', 'a0', 'ansi-a', 'ansi-b', 'ansi-c', 'ansi-d', 'ansi-e', 'a4x3', 'a4x4', 'a4x5', 'a3x3', 'a3x4'];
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

/** MW.1580: the part's bodies as the views list them → [{ id, name }] ([] when the build keeps none apart). */
const partBodies = (ctx) => (ctx.regen?.() ? exportBodies(ctx.part(), ctx.regen(), { hidden: false }).kept.map((b) => ({ id: b.id, name: bodyLabel(ctx.part(), b.id) })) : []);
const viewBodies = (ctx, d, id, list = partBodies(ctx)) => { const hide = DM.viewHide(d, id); return list.map((b) => ({ ...b, shown: !hide.has(b.id) })); };
/** Names or ids → the body ids view `id` is to leave out; at least one body stays. */
function hideList(ctx, d, id, names) {
  const list = partBodies(ctx);
  if (!names.length) return [];
  if (!list.length) bad('This part\'s build keeps no bodies apart (Exact Solids does), so a view cannot leave one out.');
  const ids = names.map((n) => (list.find((b) => b.id === n) || list.find((b) => b.name === n))?.id || bad('"' + n + '" is not a body of the part. drawing_describe lists each view\'s bodies.'));
  const after = new Set([...ids, ...[...DM.viewHide(d, id)].filter((x) => !DM.ownHidden(d, id).includes(x))]);
  if (list.every((b) => after.has(b.id))) bad('A view needs one body: not every body can be hidden in it.');
  return ids;
}
const HIDE = { type: 'array', items: { type: 'string', maxLength: 300 }, maxItems: 200, description: 'The bodies this view leaves out, by name or id (the list replaces the view\'s own; [] shows all). drawing_describe lists each view\'s bodies. Needs a build that keeps bodies apart (Exact Solids).' };

/** The drawing as a copy, changed by fn(copy), checked by the file reader; then kept as one undo step. → fn's result */
async function edit(ctx, label, fn, { settle = false, onPart = null } = {}) {
  ctx.check?.();
  const part = ctx.part();
  const d = clone(drawingOf(ctx));
  const out = fn(d);
  if (settle && ctx.compose && I.guidesOf(d).length) await settleGuides(d, await ctx.compose(d));
  const trial = clone(part); trial.drawing = d;
  onPart?.(trial);
  try { readPart(trial); } catch (e) { bad('That drawing is not valid: ' + (e.message || e)); }
  ctx.change(ctx.prefix + label, () => { ctx.part().drawing = d; onPart?.(ctx.part()); });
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


/** MW.1579: the anchor at a point of a view, the hidden or the nth of the edges lying over each other there when asked for.
 *  → { anchor, candidates? } (the candidates are listed when there are several). */
function anchorAt(ctx, d, view, q, type, two) {
  const basis = basisOf(d, view);
  if (!basis) bad('View "' + view + '" has no viewing direction, so it has no points to pick from.');
  const regen = ctx.regen(), ix = A.anchorIndex(regen), v = DM.addedView(d, view);
  const cutAt = v?.type === 'section' && Number.isFinite(v.at) ? v.at : view === 'section' && Number.isFinite(d.section?.at) ? d.section.at : null;
  let mesh = null, test = null;
  const covered = (p) => { mesh ||= exportBodies(ctx.part(), regen, { hidden: false }).mesh; test ||= occluder(mesh, basis, { cutAt }); return test(p); };
  const want = type === 'radius' || type === 'diameter' ? ['circle', 'point'] : two ? ['point', 'circle', 'line'] : ['line'];
  const hits = A.pickAnchors(A.viewCandidates(ix, basis, { cutAt }), q.at, 1, want, covered);
  if (!hits.length) bad('Nothing of the part is within 1 mm of [' + q.at.join(', ') + '] in view "' + view + '". The point is in the view\'s own mm: the model seen from that side, u to the right and v up.');
  const places = depthPlaces(hits), say = namer(ctx.part());
  const list = hits.map((h, i) => ({ n: i + 1, kind: h.type, hidden: h.hidden, depth: places[i].place, faces: h.anchor.k === 'axis' ? say(h.anchor.face) : edgeLabel(say, h.anchor), ...(hitLength(h) === null ? {} : { length_mm: r3(hitLength(h)) }) }));
  let i = 0;
  if (q.pick !== undefined) { if (!(q.pick >= 1 && q.pick <= hits.length)) bad('"pick" is ' + q.pick + ', but ' + hits.length + ' things lie there: ' + JSON.stringify(list)); i = q.pick - 1; if (q.hidden !== undefined && hits[i].hidden !== q.hidden) bad('Candidate ' + q.pick + ' is ' + (hits[i].hidden ? 'hidden' : 'visible') + '.'); }
  else if (q.hidden !== undefined) { i = hits.findIndex((h) => h.hidden === q.hidden); if (i < 0) bad('No ' + (q.hidden ? 'hidden' : 'visible') + ' edge lies there: ' + JSON.stringify(list)); }
  const h = hits[i];
  list[i].taken = true;
  const anchor = hits.length > 1 ? withDepth(h.anchor, ix, h, basis.dir) : h.anchor;
  return { anchor: A.stored(anchor), ...(hits.length > 1 ? { candidates: list } : {}) };
}

const entriesOf = (sheet) => [...(sheet?.items || []), ...(sheet?.notes || []), ...(sheet?.dims || [])];
/** What sits on an alignment line goes onto it (the moves Align uses; Even writes the shared-out places). Several passes: a leader note's box changes sides. */
async function settleGuides(d, compose) {
  const sheets = [...new Set(I.guidesOf(d).map((g) => g.sheet))];
  const holder = (id) => I.itemById(d, id) || (d.notes || []).find((n) => n.id === id);
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (const sid of sheets) {
      let sheet;
      try { sheet = compose(d, sid); } catch { return; }
      const mine = new Set(I.guidesOf(d, sid).map((g) => g.id));
      const moves = I.allGuideMoves(d, entriesOf(sheet)).filter((m) => mine.has(holder(m.id)?.on));
      for (const m of moves) {
        const q = holder(m.id);
        if (I.itemById(d, m.id)) I.moveItem(q, m.dx, m.dy, q.view ? sheet.maps[q.view] : null);
        else q.off = [r3(q.off[0] + m.dx), r3(q.off[1] + m.dy)];
      }
      if (moves.length) { moved = true; I.setPlaces(d, moves); }
      else I.setPlaces(d, I.guidesOf(d, sid).flatMap((g) => I.guideMoves(d, g.id, entriesOf(sheet))));
    }
    if (!moved) break;
  }
}
const sheetKnown = (d, id) => DM.sheetsOf(d).some((s) => s.id === id);
const noteId = (d) => { const used = new Set((d.notes || []).map((n) => n.id)); let k = 1; while (used.has('g' + k)) k++; return 'g' + k; };
const WELD_SIDE = obj({ type: { type: 'string', enum: G.WELD_TYPES }, size: { type: 'string', maxLength: 12, description: 'Leg or depth, written as it is to read (for example "6").' }, length: { type: 'string', maxLength: 12, description: 'Length (and pitch), written as it is to read.' }, sizeKind: { type: 'string', enum: G.WELD_SIZE_KINDS, description: 'Fillet under ISO: the size is the throat (a, the default) or the leg (z).' }, count: { type: 'string', maxLength: 4, description: 'Intermittent weld under ISO: the number of welds.' }, pitch: { type: 'string', maxLength: 12, description: 'Intermittent weld: under ISO the spacing between welds, under AWS the pitch center to center.' } }, ['type']);
const weldSide = (v) => (v ? G.weldSideRecord(v) : null);

export const DRAWING_TOOL_DEFS = [
  { name: 'drawing_describe', group: 'read', title: 'Describe the drawing',
    description: 'The part\'s drawing: the title block fields filled in, its sheets (size, scale), every view (id, kind, sheet, place, scale), the dimensions (id, view, type, what they are attached to), the notes, balloons, leaders, alignment lines and welding symbols (id, kind, where), the bodies list (item number, quantity, body ids, name) and the counts of other things. Read this for the ids the other drawing tools take.',
    inputSchema: obj({}),
    exec: async (ctx) => {
      await ctx.built?.();
      const d = ctx.part().drawing;
      if (!d) return { drawing: false, weldStandard: ctx.part().weldStandard || 'none', note: 'The part has no drawing yet. drawing_make makes the first one.' };
      const list = partBodies(ctx);
      return { drawing: true, weldStandard: ctx.part().weldStandard || 'none', title: d.title || {}, sheets: DM.sheetsOf(d).map((s) => ({ ...s, ...(s.scale ? { scale: s.scale } : {}) })), views: DM.viewIds(d).map((id) => ({ ...viewRow(d, id), ...(list.length ? { bodies: viewBodies(ctx, d, id, list) } : {}) })),
        dimensions: (d.dims || []).map((q) => ({ id: q.id, view: q.view, type: q.type, ...(q.src ? { from: q.src } : {}), refs: (q.refs || []).map((r) => r.k), ...(q.last?.text ? { text: q.last.text } : {}) })),
        items: (d.items || []).map((q) => ({ id: q.id, kind: q.kind, ...(q.view ? { view: q.view } : { sheet: q.sheet }), ...(q.s ? { text: String(q.s).replace(/\\P/g, ' / ').slice(0, 80) } : {}), ...(q.body ? { body: q.body } : {}), ...(q.kind === 'guide' ? { a: q.a, b: q.b, spacing: q.spacing } : {}), ...(q.on ? { on: q.on, t: q.t } : {}) })),
        symbols: (d.notes || []).map((n) => ({ id: n.id, kind: n.kind, view: n.view, ...(n.kind === 'weld' ? { arrow: n.arrow, other: n.other, around: !!n.around, field: !!n.field, tail: n.tail || '', ...(n.dash ? { dash: n.dash } : {}) } : {}), ...(n.on ? { on: n.on, t: n.t } : {}) })),
        ...(ctx.regen?.() ? { bodies: BL.bodyGroups(ctx.part(), ctx.regen()).map((g) => ({ item: g.item, qty: g.qty, ids: g.ids, name: g.name })) } : {}),
        counts: { notes: (d.notes || []).length, items: (d.items || []).length, marks: (d.marks || []).length } };
    } },
  { name: 'drawing_view_add', group: 'edit', title: 'Add a view',
    description: 'Add a view to the drawing: a standard view (front, back, left, right, top, bottom, iso), a section (look: front, top or right, cut at a position along the viewing direction), or a detail (a circle of radius r at a point of its parent view, drawn larger). It goes on a sheet (default 1) at a place on it (sheet mm from the lower left corner) or where the sheet puts it.',
    inputSchema: obj({ kind: { type: 'string', enum: ['standard', 'section', 'detail'] }, std: { type: 'string', enum: DM.STANDARD_VIEWS, description: 'standard: which view.' },
      look: { type: 'string', enum: DM.LOOKS, description: 'section: which standard view it is cut from.' }, cut_at: { type: 'number', description: 'section: where the cut is, in mm along the viewing direction (default: the middle).' },
      of: { ...VIEW, description: 'detail: the view it enlarges.' }, center: { ...PT2, description: 'detail: the circle\'s center in the parent view\'s own mm (from its middle).' }, radius: { type: 'number', minimum: 0.001, description: 'detail: the circle\'s radius, mm.' },
      times: { type: 'number', description: 'detail: how many times larger than its parent (2, 2.5, 4, 5, 10 …).' },
      sheet: { type: 'string', maxLength: 6, description: 'The sheet id (default s1).' }, at: { ...PT2, description: 'The view\'s middle on the sheet, mm.' }, scale: { type: 'number', enum: SCALES, description: 'The view\'s own scale (default: the sheet\'s).' }, hideBodies: HIDE }, ['kind']),
    exec: async (ctx, a) => { await ctx.built?.(); return edit(ctx, 'add view', (d) => {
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
      if (a.hideBodies) DM.setHideBodies(d, id, hideList(ctx, d, id, a.hideBodies));
      return { view: viewRow(d, id) };
    }); } },
  { name: 'drawing_view_edit', group: 'edit', title: 'Move or re-scale a view',
    description: 'Change a view: its place on the sheet (at, sheet mm), the sheet it is on, its own scale, hide it or show it again (hidden), the bodies it leaves out (hideBodies). Only what is named changes.',
    inputSchema: obj({ view: VIEW, at: PT2, sheet: { type: 'string', maxLength: 6 }, scale: { type: 'number', enum: SCALES }, hidden: { type: 'boolean' }, hideBodies: HIDE }, ['view']),
    exec: async (ctx, a) => { await ctx.built?.(); return edit(ctx, 'edit view ' + a.view, (d) => {
      if (!viewKnown(d, a.view)) bad('There is no view "' + a.view + '". drawing_describe lists them.');
      if (a.sheet !== undefined) { if (!DM.sheetsOf(d).some((s) => s.id === a.sheet)) bad('There is no sheet "' + a.sheet + '".'); DM.moveToSheet(d, a.view, a.sheet); }
      const patch = {};
      if (a.at) patch.at = a.at;
      if (a.scale) patch.scale = a.scale;
      if (a.hidden !== undefined) patch.hidden = a.hidden || null;
      DM.setLayout(d, a.view, patch);
      if (a.hideBodies) DM.setHideBodies(d, a.view, hideList(ctx, d, a.view, a.hideBodies));
      return { view: viewRow(d, a.view), ...(a.hideBodies ? { bodies: viewBodies(ctx, d, a.view) } : {}) };
    }); } },
  { name: 'drawing_view_delete', group: 'edit', title: 'Delete a view',
    description: 'Take a view off the drawing, with the views made from it (a section, a detail) and the dimensions on them. One of the four standard views is hidden instead of deleted.',
    inputSchema: obj({ view: VIEW }, ['view']),
    exec: async (ctx, a) => edit(ctx, 'delete view ' + a.view, (d) => {
      if (!viewKnown(d, a.view)) bad('There is no view "' + a.view + '". drawing_describe lists them.');
      return { removed: DM.removeView(d, a.view) };
    }) },
  { name: 'drawing_dimension_add', group: 'edit', title: 'Add a dimension',
    description: 'Dimension a view. Three ways: (1) model: a dimension the part already holds (feature + dim "k3" from sketch_get, or field depth, r, chamfer), shown in this view; (2) a straight edge\'s length (edge "E7" from edges_list) as aligned, h or v; (3) two edges (their middles, or circle centers) as aligned, h or v; radius or diameter of a circular edge. Instead of "edges", "points" takes what is at a point of the view (view mm: the model seen from that side, u right, v up), one point for a straight edge (its length) or a circle, two for a distance; where edges lie over each other there, "hidden": true takes the hidden one, "pick": n the nth of the listed candidates, and the answer lists them. The edge handles are valid until the next edit of the part.',
    inputSchema: obj({ view: VIEW, type: { type: 'string', enum: ['model', 'aligned', 'h', 'v', 'radius', 'diameter'] }, feature: { type: 'string', maxLength: 60, description: 'model: the feature\'s id ("f3") or name.' },
      dim: { type: 'string', maxLength: 12, description: 'model: the sketch dimension\'s id ("k3").' }, field: { type: 'string', enum: ['depth', 'r', 'chamfer'], description: 'model: a feature\'s own number.' },
      edges: { type: 'array', items: { type: 'string', maxLength: 12 }, minItems: 1, maxItems: 2, description: 'Edge handles: "E7" (a line: its length; a circle: its center), "E7:mid" (its middle).' },
      points: { type: 'array', minItems: 1, maxItems: 2, items: obj({ at: { ...PT2, description: 'The point in the view\'s own mm.' }, hidden: { type: 'boolean' }, pick: { type: 'integer', minimum: 1, maximum: 100 } }, ['at']) },
      hidden: { type: 'boolean', description: 'points: take the hidden candidate (true) or the visible one (false) at every point that does not say.' }, pick: { type: 'integer', minimum: 1, maximum: 100, description: 'points: take the nth candidate at every point that does not say.' }, offset: { ...PT2, description: 'Where the dimension line sits, sheet mm from the default place.' } }, ['view', 'type']),
    exec: async (ctx, a) => { await ctx.built?.(); return edit(ctx, 'add dimension', (d) => {
      if (!viewKnown(d, a.view)) bad('There is no view "' + a.view + '". drawing_describe lists them.');
      const off = a.offset || [0, 0];
      let def, listed = null;
      if (a.type === 'model') {
        const f = ctx.part().features.find((x) => x.id === a.feature || x.name === a.feature) || bad('There is no feature "' + a.feature + '".');
        if (!a.dim === !a.field) bad('A model dimension needs "dim" (a sketch dimension id) or "field", one of them.');
        def = { view: a.view, type: 'model', off, src: a.dim ? { f: f.id, k: a.dim } : { f: f.id, field: a.field }, refs: [] };
      } else {
        if (!a.edges?.length === !a.points?.length) bad('Give "edges" (handles from edges_list) or "points" (places in the view), one of them.');
        const picks = a.points?.map((q) => anchorAt(ctx, d, a.view, { at: q.at, hidden: q.hidden ?? a.hidden, pick: q.pick ?? a.pick }, a.type, a.points.length === 2));   // MW.1579
        const refs = picks ? picks.map((q) => q.anchor) : a.edges.map((e) => anchorOf(ctx.regen(), e));
        if (picks) listed = picks.map((q) => q.candidates || null);
        if ((a.type === 'radius' || a.type === 'diameter') && (refs.length !== 1 || refs[0].k !== 'c')) bad(a.type + ' takes one circular edge.');
        if (a.type !== 'radius' && a.type !== 'diameter' && refs.length === 1 && refs[0].k !== 'l') bad('One edge gives a length only for a straight edge; give two edges for a distance.');
        def = { view: a.view, type: a.type, off, refs };
      }
      const id = DD.addDim(d, def);
      return { dimension: { id, view: a.view, type: a.type }, ...(listed?.some(Boolean) ? { candidates: listed } : {}) };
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
    description: 'Change a sheet: its paper size, orientation, standard scale, or name (added sheets), or add a sheet (add: true). Sheet 1 is s1. weld_standard sets how every drawing of the design draws welding symbols (iso, aws, or none for as before); it belongs to the design, not to one sheet.',
    inputSchema: obj({ sheet: { type: 'string', maxLength: 6, description: 'The sheet id (default s1). With add: true, the new sheet gets these settings.' }, add: { type: 'boolean', default: false }, size: { type: 'string', enum: PAPER_KEYS }, portrait: { type: 'boolean' },
      scale: { type: 'number', enum: SCALES }, name: { type: 'string', maxLength: 40 }, weld_standard: { type: 'string', enum: ['iso', 'aws', 'none'], description: 'The welding symbol standard of the design.' } }),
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
      if (!a.weld_standard || Object.keys(patch).length) DM.setSheet(d, id, patch);
      return { sheet: DM.sheetsOf(d).find((s) => s.id === id), ...(a.weld_standard ? { weldStandard: a.weld_standard } : {}) };
    }, a.weld_standard ? { onPart: (p) => { if (a.weld_standard === 'none') delete p.weldStandard; else p.weldStandard = a.weld_standard; } } : {}) },
  { name: 'drawing_title_set', group: 'edit', title: 'Fill in the title block',
    description: 'Fill in fields of the drawing\'s title block, the same on every sheet. Only the fields given change; "" clears one, which then shows what it does by itself (the title the part\'s name, the material and mass the part\'s own). drawing_describe returns the fields as they are.',
    inputSchema: obj(Object.fromEntries(Object.entries(TITLE_FIELDS).map(([k, max]) => [k, { type: 'string', maxLength: max, ...(k === 'date' ? { description: 'YYYY-MM-DD.' } : {}) }]))),
    exec: async (ctx, a) => edit(ctx, 'set title block', (d) => {
      const title = { ...d.title };
      for (const [k, v] of Object.entries(a)) { if (v.trim()) title[k] = v.trim(); else delete title[k]; }
      if (Object.keys(title).length) d.title = title; else delete d.title;
      return { title };
    }) },
  { name: 'drawing_item_add', group: 'edit', title: 'Add a note, balloon, weld symbol or alignment line',
    description: 'Put one thing on the drawing. kind: "note" (text on a sheet at a place, sheet mm from its lower left corner to the note\'s top left), "leader" (text with an arrow to a point of a view; at = the point in the view\'s own mm from its middle, off = where the text starts, sheet mm from the point), "balloon" (a numbered circle pointing at a body of the part: give body, an id from the bodies list of drawing_describe; its number is that body\'s line of the bodies list; it needs a view that shows the body), "weld" (a welding symbol on a view: arrow side and/or other side, around, field, tail), "guide" (an alignment line on a sheet, from a to b; never printed), "bodies_list" (the bodies list as a table on a sheet: identical bodies counted, with size, material and mass; its lines follow the part). A note, leader, balloon or weld symbol can sit on an alignment line (on = the line\'s id, t = 0 to 1 along it from a to b); an open sheet and this tool put it there.',
    inputSchema: obj({ kind: { type: 'string', enum: ['note', 'leader', 'balloon', 'weld', 'guide', 'bodies_list'] },
      sheet: { type: 'string', maxLength: 6, description: 'note, guide, bodies_list: the sheet id (default s1).' }, view: { ...VIEW, description: 'leader, balloon, weld: the view it is on.' },
      at: { ...PT2, description: 'note, bodies_list: the place on the sheet (mm). leader, weld: the point in the view (view mm). balloon: not needed, the point on the body is found.' },
      off: { ...PT2, description: 'leader, balloon, weld: where the text, balloon or symbol stands, sheet mm from the point (default 12, 12).' },
      text: { type: 'string', maxLength: 4000, description: 'note, leader: the words; a new line is "\\P" or a line break.' }, h: { type: 'number', minimum: 1, maximum: 100, description: 'note, leader: text height, mm (default 3.5).' },
      bold: { type: 'boolean' }, italic: { type: 'boolean', description: 'note, leader: slanted words (with bold: bold italic).' }, frame: { type: 'boolean', description: 'note, leader: a frame round the text.' }, head: { type: 'string', enum: I.HEADS, description: 'leader: how it ends (arrow, open, slash, dot, none). Left out = as the sheet (the sheet\'s choice, else the drawing\'s, else an arrow).' },
      body: { type: 'string', maxLength: 300, description: 'balloon: the body id.' },
      arrow: { ...WELD_SIDE, description: 'weld: the symbol on the arrow side.' }, other: { ...WELD_SIDE, description: 'weld: the symbol on the other side.' }, around: { type: 'boolean' }, field: { type: 'boolean' }, tail: { type: 'string', maxLength: 40 }, dash: { type: 'string', enum: G.WELD_DASHES, description: 'weld under ISO: where the dashed line lies (default below).' },
      a: { ...PT2, description: 'guide: the first end, sheet mm.' }, b: { ...PT2, description: 'guide: the other end, sheet mm.' }, spacing: { type: 'string', enum: I.SPACINGS, description: 'guide: free (each stays at its t) or even (shared out along the line).' },
      on: { type: 'string', maxLength: 8, description: 'note, leader, balloon, weld: the alignment line it sits on.' }, t: { type: 'number', minimum: 0, maximum: 1, description: 'The place along the line (0 to 1; default 0.5).' } }, ['kind']),
    exec: async (ctx, a) => { await ctx.built?.(); return edit(ctx, 'add ' + a.kind, (d) => {
      const sheet = a.sheet || 's1';
      const where = () => { if (!sheetKnown(d, sheet)) bad('There is no sheet "' + sheet + '". drawing_describe lists them.'); return sheet; };
      const onView = () => { if (!a.view || !viewKnown(d, a.view)) bad('This needs "view": a view id from drawing_describe.'); return a.view; };
      const off = a.off || [12, 12];
      let id, kind = 'item';
      if (a.kind === 'note') {
        if (!a.text) bad('A note needs "text".');
        id = I.addItem(d, { kind: 'note', sheet: where(), at: a.at || [20, 20], s: I.cleanText(a.text), h: a.h || 3.5, ...(a.bold ? { bold: true } : {}), ...(a.italic ? { italic: true } : {}), ...(a.frame ? { frame: true } : {}) });
      } else if (a.kind === 'leader') {
        if (!a.text || !a.at) bad('A leader needs "text" and "at".');
        id = I.addItem(d, { kind: 'leader', view: onView(), at: a.at, off, s: I.cleanText(a.text), h: a.h || 3.5, ...(a.head ? { head: a.head } : {}), ...(a.bold ? { bold: true } : {}), ...(a.italic ? { italic: true } : {}), ...(a.frame ? { frame: true } : {}) });
      } else if (a.kind === 'balloon') {
        const view = onView();
        const group = BL.bodyGroups(ctx.part(), ctx.regen()).find((g) => g.ids.includes(a.body));
        if (!a.body || !group) bad('"' + a.body + '" is not a body of the part. drawing_describe lists the bodies.');
        const basis = basisOf(d, view);
        if (!basis || DM.addedView(d, view)?.type === 'section' || view === 'section') bad('A balloon goes on a view that shows the part from one side (standard, isometric), not on a section or flat pattern.');
        const seen = BL.bodyPointInView(ctx.part(), ctx.regen(), a.body, basis);
        if (!seen) bad('The body "' + a.body + '" is not seen in view "' + view + '". Try another view.');
        id = I.addItem(d, { kind: 'balloon', view, body: a.body, p: seen.point, at: seen.uv, off });
      } else if (a.kind === 'weld') {
        if (!a.arrow && !a.other) bad('A weld symbol needs "arrow" or "other".');
        const view = onView();
        const note = G.newAnnotation('weld', { id: noteId(d), view, at: a.at || [0, 0], off, arrow: weldSide(a.arrow), other: weldSide(a.other), around: !!a.around, field: !!a.field, tail: a.tail || '', dash: a.dash });
        const why = G.validate(note);
        if (why) bad(why);
        d.notes = [...(d.notes || []), note];
        id = note.id; kind = 'symbol';
      } else if (a.kind === 'guide') {
        if (!a.a || !a.b) bad('An alignment line needs "a" and "b".');
        id = I.addItem(d, { kind: 'guide', sheet: where(), a: a.a, b: a.b, spacing: a.spacing || 'free' });
        delete d.hideGuides;
      } else {
        const rows = BL.bodyListRows(ctx.part(), ctx.regen());
        if (!rows.length) bad('The part holds fewer than two bodies, so there is no bodies list to place.');
        const rec = BL.bodyListRecord(rows, { measure: (str, hh) => str.length * hh * 0.55 });
        if (!rec) bad('The bodies list could not be made into a table.');
        id = I.addItem(d, { kind: 'table', sheet: where(), at: a.at || [20, 120], table: rec, bodies: true });
        return { item: id, kind: 'bodies_list', lines: rows.length - 1 };
      }
      if (a.on !== undefined) {
        const g = I.itemById(d, a.on), q = I.itemById(d, id) || (d.notes || []).find((n) => n.id === id);
        if (g?.kind !== 'guide') bad('There is no alignment line "' + a.on + '". drawing_describe lists them.');
        if (!I.canAttach(q)) bad('A ' + a.kind + ' cannot sit on an alignment line.');
        q.on = a.on; q.t = typeof a.t === 'number' ? a.t : 0.5;
      }
      return { item: id, kind: a.kind, ...(kind === 'symbol' ? { symbol: true } : {}) };
    }, { settle: true }); } },
  { name: 'drawing_item_delete', group: 'edit', title: 'Delete a note, balloon, weld symbol or alignment line',
    description: 'Remove one thing from the drawing: a note, leader, balloon, table, alignment line (what sat on it stays where it is) or welding symbol (its id from drawing_describe: "a3" for an item, "g2" for a symbol).',
    inputSchema: obj({ item: { type: 'string', maxLength: 8 } }, ['item']),
    exec: async (ctx, a) => edit(ctx, 'delete item', (d) => {
      const isItem = !!I.itemById(d, a.item), isNote = (d.notes || []).some((n) => n.id === a.item);
      if (!isItem && !isNote) bad('There is no note, balloon or symbol "' + a.item + '". drawing_describe lists them.');
      if (isItem) I.removeItem(d, a.item); else d.notes = d.notes.filter((n) => n.id !== a.item);
      return { removed: a.item };
    }) },
  { name: 'drawing_export', group: 'export', title: 'Export the open drawing',
    description: 'The part\'s drawing as it is now (open or not) as a file: pdf (every sheet in one file), svg, dxf or dwg (one sheet: sheet, default s1; a DXF or DWG holds no pictures and no alignment lines). With view (an id from drawing_describe) the file holds that one view alone, at the part\'s true size, with no border, title block or dimensions (svg, dxf, dwg); hidden_lines false leaves its hidden edges out and tangent (off, thin, on) sets its tangent edges, for that file only. With a path (Studio) it is written there, else it downloads. Needs the Export permission.',
    inputSchema: obj({ format: { type: 'string', enum: ['pdf', 'svg', 'dxf', 'dwg'] }, sheet: { type: 'string', maxLength: 6, description: 'svg, dxf, dwg: the sheet id (default s1).' }, path: { type: 'string', maxLength: 1000, description: 'Where to write the file (Studio only), ending in the format\'s extension.' },
      overwrite: { type: 'boolean', default: false, description: 'true replaces an existing file at the path.' },
      view: { ...VIEW, description: 'svg, dxf, dwg: save this one view alone at true size (a view id from drawing_describe, or current: the 3D view as it is turned now, without tangent or hidden edges unless asked; the drawing gets no new view).' }, hidden_lines: { type: 'boolean', description: 'With view: false leaves the hidden edges out of the file, true draws them; the drawing itself is not changed.' },
      tangent: { type: 'string', enum: ['off', 'thin', 'on'], description: 'With view: how the file draws tangent edges; the drawing itself is not changed.' } }, ['format']),
    exec: async (ctx, a) => {
      if (ctx.allowed && !ctx.allowed('export')) throw new Error('A drawing file needs the Export permission, which the person has not allowed.');
      if (a.view !== 'current') drawingOf(ctx);   // MW.1765: the 3D view needs no drawing
      if (a.path && !new RegExp('\\.' + a.format + '$', 'i').test(a.path)) bad('A ' + a.format.toUpperCase() + ' file ends in .' + a.format + '.');
      if (!ctx.files) bad('This window cannot write drawing files.');
      if (a.sheet && !sheetKnown(drawingOf(ctx), a.sheet)) bad('There is no sheet "' + a.sheet + '". drawing_describe lists them.');
      if (a.view === undefined && (a.hidden_lines !== undefined || a.tangent !== undefined)) bad('hidden_lines and tangent go with view: they change one view\'s file.');
      if (a.view !== undefined) {
        if (a.format === 'pdf') bad('A view alone is saved as svg, dxf or dwg, not as a PDF.');
        if (a.view !== 'current' && !viewKnown(drawingOf(ctx), a.view)) bad('There is no view "' + a.view + '". drawing_describe lists them.');
      }
      const [f] = await ctx.files(a.format, a.sheet || 's1', a.view !== undefined ? { view: a.view, hiddenLines: a.hidden_lines, tangent: a.tangent } : undefined);
      return { format: a.format, ...(a.view !== undefined ? { view: a.view } : {}), bytes: f.bytes.length, ...(ctx.write ? await ctx.write(f, a) : {}) };
    } },
];

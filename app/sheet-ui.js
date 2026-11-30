/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-ui.js — the Design workspace's panels for sheet metal (sheetmetal.js; 0.4 P15/P16, 0.12 ORS4.3). A UI module (text
 * reaches the DOM only through el()); partcraft.js hands in its state as `host` (getters, as for bodies-ui.js) and calls:
 *   create(type)        props for a new sheet feature (from the selected sketch, the picked edge(s) or face), or null + a status
 *   panel(f, grid, out) the right-panel rows
 *   onPick(hit, ev)     a click in the view while an edge slot waits (true = taken)
 *   cancel()            Esc: drop the waiting slot
 * Every panel of a part with a sheet ends with **Flat pattern** — Lay flat (host.flatPattern(): sheet-unfold.js on the mesh
 * kernel) → a preview (outline, dashed bend lines), size, area, the bends with their allowances, notes and Save DXF
 * (export.js dxfFlat; host.saveText). The result is kept for the rebuild it was made from (host.regen). The base flange and
 * Convert panels also hold the bend table (the person's own shop figures, pasted as rows; no values come with PartCraft).
 */
import * as P from './part.js';
import { edgeRef } from './brep.js';
import { SHEET_LABELS, SHEET_TYPE_LIST, RELIEFS, HEMS, CORNERS, TABLE_KINDS, sheetOf, parseTableText, tableText, cleanTable, LIMITS } from './sheetmetal.js';
import { dxfFlat } from './export.js';
import { dxf2000Flat } from './dxf2000-export.js';   // DC.125
import { t } from './i18n.js';

const SVGNS = 'http://www.w3.org/2000/svg';

export const SHEET_TYPES = new Set(Object.keys(SHEET_LABELS));
export const SHEET_ICONS = { sheetbase: 'file-earmark', sheetflange: 'arrow-90deg-up', sheetcontour: 'bezier2', sheetmiter: 'bounding-box-circles', sheethem: 'arrow-return-left', sheetjog: 'bar-chart-steps', sheetbend: 'slash-lg', sheetcorner: 'border-outer', sheetconvert: 'arrow-left-right' };
export const SHEET_MENU = [...SHEET_TYPE_LIST];
/** The features that wait for a click on an edge when none was picked first. */
export const SHEET_EDGE_PICK = new Set(['sheetflange', 'sheetcontour', 'sheethem', 'sheetmiter']);
export const sheetNeedsEdge = (f) => SHEET_EDGE_PICK.has(f.type) && (f.type === 'sheetmiter' ? !f.edges.length : !f.edge);

export function installSheetUI(host) {
  const { el } = host;
  let slot = null;   // { id }: the flange whose edge is being picked
  const set = (f, label, fn) => host.setFeature(f.id, label, fn);
  const num = (f, key, label, undoLabel, [min, max]) => host.field(label, host.numInput(f[key], (v) => set(f, undoLabel, (g) => { g[key] = v; }), { min, max, key: f.id + '.' + key }));

  function freeSketch() {
    const part = host.part, sel = host.sel;
    if (sel?.kind === 'feature') { const f = P.featureById(part, sel.id); if (f?.type === 'sketch') return f.id; }
    const used = new Set(part.features.filter((f) => typeof f.sketch === 'string').map((f) => f.sketch));
    const c = part.features.slice(0, P.builtCount(part)).filter((f) => f.type === 'sketch' && !used.has(f.id) && f.sketch.entities.some((e) => e.type !== 'point' && !e.construction));
    return c.length ? c[c.length - 1].id : null;
  }
  /** The edges picked before the command: Shift+click collects several, a plain click one. */
  const pickedEdges = () => [...(host.multi || []), ...(host.pick && !(host.multi || []).length ? [host.pick] : [])].filter((m) => m.kind === 'edge' && m.ref).map((m) => m.ref);

  function create(type) {
    const part = host.part;
    if (type === 'sheetbase') {
      const sketch = freeSketch();
      if (!sketch) { host.status(t('sheet.ui.no_sketch')); return null; }
      return { sketch };
    }
    if (type === 'sheetconvert') {
      const pk = host.pick;
      const name = pk?.kind === 'face' && pk.flat ? pk.info?.name : null;
      if (!name) { host.status(t('sheet.ui.convert_pick')); return null; }
      return { face: { name, at: pk.info.at.map((v) => +v.toFixed(6)) } };
    }
    if (!sheetOf(part, P.builtCount(part))) { host.status(t('sheet.err.no_base')); return null; }
    if (type === 'sheetjog' || type === 'sheetbend') {
      const sketch = freeSketch();
      if (!sketch) { host.status(t('sheet.ui.no_line_sketch')); return null; }
      return { sketch };
    }
    if (type === 'sheetcorner') {
      const fl = part.features.slice(0, P.builtCount(part)).filter((f) => f.type === 'sheetflange' && !f.suppressed);
      if (fl.length < 2) { host.status(t('sheet.corner.err.pick')); return null; }
      return { flanges: fl.slice(-2).map((f) => f.id) };
    }
    const edges = pickedEdges();
    if (type === 'sheetmiter') return { edges };
    if (type === 'sheetcontour') {
      const sketch = freeSketch();
      if (!sketch) { host.status(t('sheet.ui.no_profile_sketch')); return null; }
      return { sketch, edge: edges[0] || null };
    }
    return { edge: edges[0] || null };
  }

  function arm(f) {
    if (slot && slot.id === f.id) { slot = null; host.status(''); host.renderProps(); return; }
    slot = { id: f.id };
    host.status(t(f.type === 'sheetmiter' ? 'sheet.ui.pick_many_status' : 'sheet.ui.pick_status', { name: f.name }), true);
    host.renderProps();
    host.focusStage();
  }

  function onPick(h) {
    if (!slot) return false;
    const f = P.featureById(host.part, slot.id);
    if (!f || !SHEET_EDGE_PICK.has(f.type)) { slot = null; return false; }
    const regen = host.regen;
    const edge = h && h.kind === 'edge' && h.edge !== undefined && regen?.edges ? regen.edges[h.edge] : null;
    if (!edge || !(edge.type === 'line' || (edge.type === 'circle' && f.type === 'sheetflange'))) {
      host.status(t(f.type === 'sheetflange' ? 'sheet.ui.pick_edge_any' : 'sheet.ui.pick_straight') + ' ' + t('sheet.ui.esc_cancels'), true);
      return true;
    }
    if (f.type === 'sheetmiter') {
      // the slot stays open: each click adds an edge, a second click on one takes it out
      const ref = edgeRef(edge), key = (r) => [...r.faces].sort().join('|') + '@' + r.at.map((v) => v.toFixed(3)).join(',');
      const has = f.edges.some((r) => key(r) === key(ref));
      set(f, t('sheet.ui.undo.edge'), (g) => { g.edges = has ? g.edges.filter((r) => key(r) !== key(ref)) : [...g.edges, ref]; });
      host.status(t('sheet.ui.edges_n', { name: f.name, n: P.featureById(host.part, f.id).edges.length }), true);
      return true;
    }
    slot = null;
    set(f, t('sheet.ui.undo.edge'), (g) => { g.edge = edgeRef(edge); });
    host.status(t('sheet.ui.edge_set', { name: f.name }));
    return true;
  }

  function cancel() { if (!slot) return false; slot = null; host.status(''); host.renderProps(); return true; }

  // ---------------------------------------------------------------- the flat pattern (P17)
  let flat = null;   // { regen, result } | { regen, error } | { regen, busy }
  const fmt = (v) => String(+v.toFixed(3));
  const bendWords = (b) => t(b.up ? 'sheet.flat.bend_up' : 'sheet.flat.bend_down', { name: b.name, angle: fmt(b.angle), r: fmt(b.r) })
    + (b.ba === undefined ? '' : ' ' + (b.deduction === null || b.deduction === undefined ? t('sheet.flat.bend_ba', { ba: fmt(b.ba) }) : t('sheet.flat.bend_ba_bd', { ba: fmt(b.ba), bd: fmt(b.deduction) })));
  async function layFlat() {
    const regen = host.regen;
    flat = { regen, busy: true };
    host.renderProps();
    try { flat = { regen, result: await host.flatPattern() }; } catch (e) { flat = { regen, error: e.message }; }
    if (host.regen === regen) host.renderProps();
  }
  function preview(fl) {
    const doc = host.view?.canvas?.ownerDocument || document;
    const mk = (tag, attrs) => { const e = doc.createElementNS(SVGNS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); return e; };
    const { x0, y0, x1, y1 } = fl.box, w = Math.max(1e-6, x1 - x0), h = Math.max(1e-6, y1 - y0), m = 0.05 * Math.max(w, h);
    const svg = mk('svg', { viewBox: `${x0 - m} ${-(y1 + m)} ${w + 2 * m} ${h + 2 * m}`, class: 'pc-flat-svg', role: 'img', 'data-sheet-flat-svg': '1' });
    svg.setAttribute('aria-label', t('sheet.flat.preview_label', { w: fmt(w), h: fmt(h) }));
    const g = mk('g', { transform: 'scale(1,-1)', fill: 'none', 'vector-effect': 'non-scaling-stroke' });
    svg.append(g);
    const path = [];
    for (const sg of fl.segs) {
      if (sg.type === 'line') path.push(`M${sg.a[0]} ${sg.a[1]}L${sg.b[0]} ${sg.b[1]}`);
      else if (sg.type === 'circle') g.append(mk('circle', { cx: sg.c[0], cy: sg.c[1], r: sg.r, class: 'pc-flat-cut' }));
      else if (sg.type === 'arc') { const a0 = sg.a0 * Math.PI / 180, a1 = sg.a1 * Math.PI / 180, sw = ((sg.a1 - sg.a0) % 360 + 360) % 360; path.push(`M${sg.c[0] + sg.r * Math.cos(a0)} ${sg.c[1] + sg.r * Math.sin(a0)}A${sg.r} ${sg.r} 0 ${sw > 180 ? 1 : 0} 1 ${sg.c[0] + sg.r * Math.cos(a1)} ${sg.c[1] + sg.r * Math.sin(a1)}`); }
      else path.push('M' + sg.pts.map((p) => p.join(' ')).join('L'));
    }
    g.append(mk('path', { d: path.join(''), class: 'pc-flat-cut' }));
    for (const b of fl.bends) {
      if (!b.arc) { g.append(mk('line', { x1: b.a[0], y1: b.a[1], x2: b.b[0], y2: b.b[1], class: 'pc-flat-bend' })); continue; }
      const sw = ((b.arc.a1 - b.arc.a0) % 360 + 360) % 360, r = b.arc.r, c = b.arc.c, at = (a) => `${c[0] + r * Math.cos(a * Math.PI / 180)} ${c[1] + r * Math.sin(a * Math.PI / 180)}`;
      g.append(sw < 1e-6 ? mk('circle', { cx: c[0], cy: c[1], r, class: 'pc-flat-bend' }) : mk('path', { d: `M${at(b.arc.a0)}A${r} ${r} 0 ${sw > 180 ? 1 : 0} 1 ${at(b.arc.a1)}`, class: 'pc-flat-bend' }));
    }
    return svg;
  }
  function flatBlock() {
    const regen = host.regen;
    const kids = [el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('sheet.flat.title'))];
    const cur = flat && flat.regen === regen ? flat : null;
    if (!cur || cur.error) {
      if (cur?.error) kids.push(host.msg(cur.error, 'is-error'));
      kids.push(el('div', { className: 'pc-actions' }, host.btn(t('sheet.flat.lay'), () => layFlat(), 'pc-btn', { dataset: { sheetFlat: '1' }, title: t('sheet.flat.lay_title') })));
    } else if (cur.busy) kids.push(el('p', { className: 'pc-props-sub' }, t('sheet.flat.busy')));
    else {
      const fl = cur.result, w = fl.box.x1 - fl.box.x0, h = fl.box.y1 - fl.box.y0;
      kids.push(preview(fl));
      const dl = el('dl', { className: 'pc-dl', dataset: { sheetFlatFacts: '1' } });
      const rows = [[t('sheet.flat.size'), t('sheet.flat.size_v', { w: fmt(w), h: fmt(h) })], [t('sheet.flat.area'), t('sheet.flat.area_v', { a: fmt(fl.area) })], [t('sheet.flat.bends'), String(fl.bends.length)]];
      for (const [k, v] of rows) dl.append(el('dt', {}, k), el('dd', {}, v));
      kids.push(dl);
      if (fl.bends.length) kids.push(el('ul', { className: 'pc-flat-bends' }, ...fl.bends.map((b) => el('li', {}, bendWords(b)))));
      for (const n of fl.notes) kids.push(el('p', { className: 'pc-props-sub' }, n));
      kids.push(el('div', { className: 'pc-actions' }, host.btn(t('sheet.flat.dxf'), () => {
        const { text } = dxfFlat(fl, (b) => t(b.up ? 'sheet.flat.note_up' : 'sheet.flat.note_down', { angle: fmt(b.angle), r: fmt(b.r) }));
        host.saveText(t('sheet.flat.file', { name: host.fileBase() }), text, 'application/dxf');
      }, 'pc-btn', { dataset: { sheetDxf: '1' }, title: t('sheet.flat.dxf_title') }),
      host.btn(t('sheet.flat.dxf2000'), () => {   // DC.125: the same pattern as DXF R2000
        const { text } = dxf2000Flat(fl, (b) => t(b.up ? 'sheet.flat.note_up' : 'sheet.flat.note_down', { angle: fmt(b.angle), r: fmt(b.r) }));
        host.saveText(t('sheet.flat.file', { name: host.fileBase() }), text, 'application/dxf');
      }, 'pc-btn', { dataset: { sheetDxf2000: '1' }, title: t('sheet.flat.dxf2000_title') }),
      host.nest ? host.btn(t('nest.open'), () => host.nest(fl), 'pc-btn', { dataset: { sheetNest: '1' }, title: t('nest.open_title') }) : null));
    }
    return el('div', { className: 'pc-block', dataset: { sheetFlatBlock: '1' } }, ...kids);
  }

  // ---------------------------------------------------------------- the bend table (the person's own figures)
  const draft = new Map();   // feature id → { kind, text, error } while it is being typed
  function tableBlock(f) {
    const d = draft.get(f.id) || { kind: f.table?.kind || 'allowance', text: tableText(f.table), error: '' };
    const area = el('textarea', { className: 'pc-input pc-table-text', rows: 5, dataset: { sheetTable: '1' }, spellcheck: false, placeholder: t('sheet.table.placeholder') });
    area.value = d.text;
    area.setAttribute('aria-label', t('sheet.table.rows_label'));
    area.addEventListener('input', () => draft.set(f.id, { ...d, text: area.value, kind: (draft.get(f.id) || d).kind, error: '' }));
    const kind = host.selectInput(TABLE_KINDS.map((k) => [k, t('sheet.table.kind.' + k)]), d.kind, (v) => { draft.set(f.id, { ...(draft.get(f.id) || d), kind: v }); });
    const apply = () => {
      const now = draft.get(f.id) || d, res = parseTableText(now.text, now.kind);
      if (res.error) { draft.set(f.id, { ...now, error: t('sheet.table.err.' + res.error, { line: res.line }) }); host.renderProps(); return; }
      draft.delete(f.id);
      const tb = cleanTable({ kind: now.kind, rows: res.rows });
      set(f, t('sheet.table.undo'), (g) => { g.table = tb; });
      host.status(t('sheet.table.set', { n: tb.rows.length }));
    };
    const grid2 = el('div', { className: 'pc-props' }, ...host.field(t('sheet.table.kind'), kind));
    return el('details', { className: 'pc-block', open: !!(f.table || d.error || draft.has(f.id)), dataset: { sheetTableBlock: '1' } },
      el('summary', { className: 'pc-props-sub' }, f.table ? t('sheet.table.title_n', { n: f.table.rows.length }) : t('sheet.table.title')),
      el('p', { className: 'pc-props-sub' }, t('sheet.table.note')), grid2, area,
      d.error ? host.msg(d.error, 'is-error') : null,
      el('div', { className: 'pc-actions' }, host.btn(t('sheet.table.apply'), apply, 'pc-btn', { dataset: { sheetTableApply: '1' } }),
        f.table ? host.btn(t('sheet.table.remove'), () => { draft.delete(f.id); set(f, t('sheet.table.undo'), (g) => { delete g.table; }); }, 'pc-btn', { dataset: { sheetTableRemove: '1' } }) : null));
  }

  function panel(f, grid, out) {
    const part = host.part;
    const done = () => { out.push(el('div', { className: 'pc-props' }, ...grid)); grid.length = 0; };
    const sketchRow = () => { const sk = P.featureById(part, f.sketch); grid.push(el('span', { className: 'k' }, t('sheet.ui.sketch')), el('span', { className: 'v' }, sk ? sk.name : '—')); };
    const choose = (key, label, undo, list, prefix) => grid.push(...host.field(label, host.selectInput(list.map((k) => [k, t(prefix + k)]), f[key], (v) => set(f, undo, (g) => { g[key] = v; }))));
    const tick = (key, label, undo) => grid.push(host.check(label, f[key], (v) => set(f, undo, (g) => { g[key] = v; })));
    const edgeRow = () => {
      const picking = slot && slot.id === f.id, many = f.type === 'sheetmiter';
      const words = (e) => t('sheet.ui.edge_between', { a: host.faceWords(e.faces[0]), b: host.faceWords(e.faces[1]) });
      grid.push(el('span', { className: 'k' }, t(many ? 'sheet.ui.edges' : 'sheet.ui.edge')), el('span', { className: 'v pc-slot' },
        el('span', {}, many ? (f.edges.length ? t('sheet.ui.edges_count', { n: f.edges.length }) : t('sheet.ui.none')) : f.edge ? words(f.edge) : t('sheet.ui.none')),
        host.btn(picking ? t(many ? 'sheet.ui.picking_done' : 'sheet.ui.picking') : t('sheet.ui.pick'), () => arm(f), picking ? 'pc-btn is-primary' : 'pc-btn', { dataset: { sheetSlot: 'edge' } })));
    };
    const offsets = () => { for (const i of [0, 1]) grid.push(...host.field(t(i ? 'sheet.ui.offset_end' : 'sheet.ui.offset_start'), host.numInput(f.offsets[i], (v) => set(f, t('sheet.ui.undo.offset'), (g) => { g.offsets = i ? [g.offsets[0], v] : [v, g.offsets[1]]; }), { min: LIMITS.offset[0], max: LIMITS.offset[1] }))); };
    const ownRadius = () => {
      grid.push(host.check(t('sheet.ui.sheet_radius'), f.r === null, (v) => set(f, t('sheet.ui.undo.radius'), (g) => { g.r = v ? null : (sheetOf(host.part, P.indexOf(host.part, f.id))?.r ?? 1); })));
      if (f.r !== null) grid.push(...num(f, 'r', t('sheet.ui.radius'), t('sheet.ui.undo.radius'), LIMITS.r));
    };
    if (f.type === 'sheetbase') {
      sketchRow();
      grid.push(...num(f, 't', t('sheet.ui.thickness'), t('sheet.ui.undo.thickness'), LIMITS.t));
      grid.push(...num(f, 'r', t('sheet.ui.radius'), t('sheet.ui.undo.radius'), LIMITS.r));
      grid.push(...num(f, 'k', t('sheet.ui.k'), t('sheet.ui.undo.k'), LIMITS.k));
      grid.push(...num(f, 'depth', t('sheet.ui.depth'), t('sheet.ui.undo.depth'), LIMITS.depth));
      grid.push(host.check(t('sheet.ui.reverse'), f.reverse, (v) => set(f, t('sheet.ui.undo.side'), (g) => { g.reverse = v; })));
      done();
      out.push(el('p', { className: 'pc-props-sub' }, t('sheet.ui.base_note')), tableBlock(f), flatBlock());
      return;
    }
    if (f.type === 'sheetconvert') {
      grid.push(el('span', { className: 'k' }, t('sheet.ui.face')), el('span', { className: 'v' }, f.face ? host.faceWords(f.face.name) : t('sheet.ui.none')));
      grid.push(...num(f, 'r', t('sheet.ui.radius'), t('sheet.ui.undo.radius'), LIMITS.r));
      grid.push(...num(f, 'k', t('sheet.ui.k'), t('sheet.ui.undo.k'), LIMITS.k));
      done();
      const found = host.regen?.results.get(f.id)?.info?.sheet;
      if (found) out.push(el('p', { className: 'pc-props-sub', dataset: { sheetFound: '1' } }, t('sheet.ui.convert_found', { t: fmt(found.t), n: found.bends })));
      out.push(el('p', { className: 'pc-props-sub' }, t('sheet.ui.convert_note')), tableBlock(f), flatBlock());
      return;
    }
    const sheet = sheetOf(part, P.indexOf(part, f.id));
    let note = null;
    if (f.type === 'sheetflange') {
      edgeRow();
      grid.push(...num(f, 'angle', t('sheet.ui.angle'), t('sheet.ui.undo.angle'), LIMITS.angle));
      grid.push(...num(f, 'length', t('sheet.ui.length'), t('sheet.ui.undo.length'), LIMITS.length));
      tick('flip', t('sheet.ui.flip'), t('sheet.ui.undo.flip'));
      offsets();
      choose('relief', t('sheet.ui.relief'), t('sheet.ui.undo.relief'), RELIEFS, 'sheet.ui.relief.');
      if (f.relief === 'rect') grid.push(...num(f, 'reliefWidth', t('sheet.ui.relief_width'), t('sheet.ui.undo.relief'), LIMITS.t));
      if (sheet?.type === 'sheetbase') note = t('sheet.ui.from_base', { name: sheet.name, t: sheet.t, r: sheet.r, k: sheet.k });
    } else if (f.type === 'sheethem') {
      edgeRow();
      choose('hem', t('sheet.hem.kind'), t('sheet.hem.undo'), HEMS, 'sheet.hem.kind.');
      if (f.hem === 'open') grid.push(...num(f, 'gap', t('sheet.hem.gap'), t('sheet.hem.undo'), LIMITS.gap));
      if (f.hem === 'teardrop' || f.hem === 'rolled') {
        grid.push(...num(f, 'r', t('sheet.ui.radius'), t('sheet.ui.undo.radius'), LIMITS.r));
        grid.push(...num(f, 'angle', t('sheet.ui.angle'), t('sheet.ui.undo.angle'), LIMITS.hemAngle));
      }
      if (f.hem !== 'rolled') grid.push(...num(f, 'length', t('sheet.ui.length'), t('sheet.ui.undo.length'), LIMITS.length));
      tick('flip', t('sheet.ui.flip'), t('sheet.ui.undo.flip'));
      offsets();
      note = t('sheet.hem.note.' + f.hem);
    } else if (f.type === 'sheetcontour') {
      edgeRow(); sketchRow();
      tick('flip', t('sheet.ui.flip'), t('sheet.ui.undo.flip'));
      offsets();
      note = t('sheet.contour.note');
    } else if (f.type === 'sheetmiter') {
      edgeRow();
      grid.push(...num(f, 'angle', t('sheet.ui.angle'), t('sheet.ui.undo.angle'), LIMITS.angle));
      grid.push(...num(f, 'length', t('sheet.ui.length'), t('sheet.ui.undo.length'), LIMITS.length));
      grid.push(...num(f, 'gap', t('sheet.ui.gap'), t('sheet.ui.undo.gap'), LIMITS.gap));
      tick('flip', t('sheet.ui.flip'), t('sheet.ui.undo.flip'));
      note = t('sheet.miter.note');
    } else if (f.type === 'sheetjog' || f.type === 'sheetbend') {
      sketchRow();
      if (f.type === 'sheetjog') grid.push(...num(f, 'offset', t('sheet.jog.offset'), t('sheet.jog.undo'), LIMITS.jogOffset));
      grid.push(...num(f, 'angle', t('sheet.ui.angle'), t('sheet.ui.undo.angle'), f.type === 'sheetjog' ? LIMITS.jogAngle : LIMITS.bendAngle));
      ownRadius();
      tick('flip', t('sheet.line.flip'), t('sheet.ui.undo.flip'));
      tick('swap', t('sheet.line.swap'), t('sheet.line.undo_swap'));
      note = t(f.type === 'sheetjog' ? 'sheet.jog.note' : 'sheet.line.note');
    } else if (f.type === 'sheetcorner') {
      const list = part.features.slice(0, P.indexOf(part, f.id)).filter((g) => g.type === 'sheetflange').map((g) => [g.id, g.name]);
      for (const i of [0, 1]) grid.push(...host.field(t(i ? 'sheet.corner.second' : 'sheet.corner.first'), host.selectInput(list, f.flanges[i] || '', (v) => set(f, t('sheet.corner.undo'), (g) => { const a = [g.flanges[0] || v, g.flanges[1] || v]; a[i] = v; g.flanges = a; }))));
      choose('corner', t('sheet.corner.kind'), t('sheet.corner.undo'), CORNERS, 'sheet.corner.kind.');
      grid.push(...num(f, 'gap', t('sheet.ui.gap'), t('sheet.ui.undo.gap'), LIMITS.gap));
      note = t('sheet.corner.note');
    }
    done();
    out.push(el('p', { className: 'pc-props-sub' }, sheet ? note || '' : t('sheet.err.no_base')));
    if (sheet) out.push(flatBlock());
  }

  return { create, panel, onPick, cancel, pickEdge: (f) => { if (!(slot && slot.id === f.id)) arm(f); }, get picking() { return slot ? slot.id : null; } };
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-ui.js — the Design workspace's panels for sheet metal (sheetmetal.js; 0.4 P15/P16, 0.12 ORS4.3). A UI module (text
 * reaches the DOM only through el()); partcraft.js hands in its state as `host` (getters, as for bodies-ui.js) and calls:
 *   create(type)        props for a new sheet feature (from the selected sketch, the picked edge(s) or face), or null + a status
 *   panel(f, grid, out) the right-panel rows
 *   onPick(hit, ev)     a click in the view while an edge slot (or a flange's point slot) waits (true = taken)
 *   cancel()            Esc: drop the waiting slot
 *   refsForView()       0.14 MW.137: while a flange waits for its point, every sketch point as a cross to click
 * Every panel of a part with a sheet ends with **Flat pattern** — Lay flat (host.flatPattern(): sheet-unfold.js on the mesh
 * kernel) → a preview (outline, dashed bend lines), size, area, the bends with their allowances, notes and Save DXF
 * (export.js dxfFlat; host.saveText). The result is kept for the rebuild it was made from (host.regen). The base flange and
 * Convert panels also hold the bend table (the person's own shop figures, pasted as rows; no values come with PartCraft).
 */
import * as P from './part.js';
import { edgeRef } from './brep.js';
import { pointXY } from './sketch.js';
import * as V from './vec.js';
import { SHEET_LABELS, SHEET_TYPE_LIST, RELIEFS, HEMS, CORNERS, SEAMS, SEAM_RELIEFS, TABLE_KINDS, SHEET_STARTS, sheetOf, parseTableText, tableText, cleanTable, orderBends, moveBend, bendTableCsv, LIMITS } from './sheetmetal.js';
import { dxfFlat } from './export.js';
import { dxf2000Flat } from './dxf2000-export.js';   // DC.125
import { t } from './i18n.js';

const SVGNS = 'http://www.w3.org/2000/svg';

export const SHEET_TYPES = new Set(Object.keys(SHEET_LABELS));
export const SHEET_ICONS = { sheetbase: 'file-earmark', sheetflange: 'arrow-90deg-up', sheetcontour: 'bezier2', sheetmiter: 'bounding-box-circles', sheethem: 'arrow-return-left', sheetjog: 'bar-chart-steps', sheetbend: 'slash-lg', sheetcorner: 'border-outer', sheetseam: 'bounding-box', sheetrip: 'scissors', sheetconvert: 'arrow-left-right' };
export const SHEET_MENU = [...SHEET_TYPE_LIST];
/** The features that wait for a click on an edge when none was picked first. */
export const SHEET_EDGE_PICK = new Set(['sheetflange', 'sheetcontour', 'sheethem', 'sheetmiter', 'sheetrip', 'sheetseam']);
export const sheetNeedsEdge = (f) => SHEET_EDGE_PICK.has(f.type) && (f.type === 'sheetmiter' ? !f.edges.length : f.type === 'sheetseam' ? f.edges.length < 2 : f.type === 'sheetrip' ? !f.edge && !f.sketch : !f.edge);
/** 0.14 MW.277: a Rip added while a later Convert says the sheet closes on itself goes before that Convert, where it opens it. */
export function placeRip(part, f, regen) {
  if (f.type !== 'sheetrip' || !f.edge && f.sketch) return;
  const at = part.features.indexOf(f);
  const to = part.features.findIndex((g, i) => i < at && g.type === 'sheetconvert' && regen?.results.get(g.id)?.status === 'error');
  if (to >= 0 && !part.features.slice(0, to).some((g) => SHEET_STARTS.includes(g.type) && !g.suppressed)) { part.features.splice(at, 1); part.features.splice(to, 0, f); }
}

export function installSheetUI(host) {
  const { el } = host;
  let slot = null;   // { id, point? }: the flange whose edge (or end point) is being picked
  const wantPoint = new Set();   // flanges set to Up to point that have no point yet (nothing is written until one is picked)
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
    // 0.14 MW.277: Rip works on a thin solid too (before Convert); with one drawn line picked it parts a wall of the sheet
    if (type === 'sheetrip') {
      const picked = pickedEdges()[0];
      if (picked) return { edge: picked };
      const sk = sheetOf(part, P.builtCount(part)) && freeSketch();
      const g = sk && P.featureById(part, sk).sketch.entities.filter((e) => e.type !== 'point' && !e.construction);
      return g && g.length === 1 && g[0].type === 'line' ? { sketch: sk } : { edge: null };
    }
    if (!sheetOf(part, P.builtCount(part))) { host.status(t('sheet.err.no_base')); return null; }
    if (type === 'sheetseam') return { edges: pickedEdges().slice(0, 2) };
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
    if (slot && slot.id === f.id && !slot.point) { slot = null; host.status(''); host.renderProps(); return; }
    slot = { id: f.id };
    // a seam whose two walls are chosen starts again: the model shows the walls without it while they are picked
    if (f.type === 'sheetseam' && f.edges.length === 2) set(f, t('sheet.ui.undo.edge'), (g) => { g.edges = []; });
    host.status(t(f.type === 'sheetmiter' ? 'sheet.ui.pick_many_status' : f.type === 'sheetseam' ? 'sheet.seam.pick_status' : f.type === 'sheetrip' ? 'sheet.rip.pick_status' : 'sheet.ui.pick_status', { name: f.name }), true);
    host.renderProps();
    host.showRefs();
    host.focusStage();
  }

  // ---------------------------------------------------------------- 0.14 MW.137: a flange up to a point
  const nameOf = (id) => P.featureById(host.part, id)?.name || t('ui.design.deleted_feature');
  const pointKey = (r) => (r?.kind === 'sketch' ? `skpt|${r.sketch}|${r.entity}` : r?.kind === 'ref' ? `ref|${r.feature}` : r ? 'other' : '');
  const keyRef = (k) => { const [kind, a, b] = k.split('|'); return kind === 'skpt' ? { kind: 'sketch', sketch: a, entity: b } : kind === 'ref' ? { kind: 'ref', feature: a } : null; };
  const pointWords = (r) => (r.kind === 'sketch' ? (r.entity === 'O' ? t('ui.design.origin_of', { name: nameOf(r.sketch) }) : t('ui.design.point_of', { id: r.entity, name: nameOf(r.sketch) }))
    : r.kind === 'ref' ? nameOf(r.feature) : r.kind === 'vertex' ? t('ui.design.edge_end', { a: host.faceWords(r.edge.faces[0]), b: host.faceWords(r.edge.faces[1]) }) : '(' + r.p.map((v) => V.fmt(v, 3)).join(', ') + ')');
  /** The points of the sketches before f that a person draws as places: loose points and centres; and the point features. */
  function candidates(f) {
    const out = [];
    for (const g of host.part.features.slice(0, P.indexOf(host.part, f.id))) {
      if (g.type === 'point') out.push([`ref|${g.id}`, g.name]);
      if (g.type !== 'sketch') continue;
      const joined = new Set(g.sketch.entities.filter((e) => e.type === 'line').flatMap((e) => [e.p1, e.p2]));
      for (const e of g.sketch.entities) if (e.type === 'point' && !joined.has(e.id)) out.push([`skpt|${g.id}|${e.id}`, t('sheet.upto.point_item', { id: e.id, name: g.name })]);   // short: the list is narrow
    }
    return out.slice(-200);
  }
  function setPoint(f, ref) {
    slot = null;
    wantPoint.delete(f.id);
    set(f, t('sheet.upto.undo'), (g) => { g.upTo = ref; g.upOffset ??= 0; });
    host.status(t('sheet.upto.set', { name: f.name }));
    host.showRefs();
  }
  function armPoint(f) {
    if (slot && slot.id === f.id && slot.point) { slot = null; host.status(''); } else { slot = { id: f.id, point: true }; host.status(t('sheet.upto.pick_status', { name: f.name }), true); }
    host.renderProps();
    host.showRefs();
    if (slot) host.focusStage();
  }
  function pickPoint(f, h) {
    const regen = host.regen, nope = () => { host.status(t('sheet.upto.nope'), true); return true; };
    // a point that comes later in the history is refused, as other references are
    const earlier = (id) => { if (P.indexOf(host.part, id) < P.indexOf(host.part, f.id)) return true; host.status(t('sheet.upto.later', { source: nameOf(id), name: f.name }), true); return false; };
    if (h?.kind === 'ref') {
      const ref = String(h.id).startsWith('skpt|') ? keyRef(h.id) : P.featureById(host.part, h.id)?.type === 'point' ? { kind: 'ref', feature: h.id } : null;
      if (!ref) return nope();
      if (earlier(ref.sketch || ref.feature)) setPoint(f, ref);
      return true;
    }
    const edge = h?.kind === 'edge' && h.edge !== undefined && regen?.edges ? regen.edges[h.edge] : null;
    if (!edge) return nope();
    const mid = h.a && h.b ? V.mul(V.add(h.a, h.b), 0.5) : edge.at;
    const p = V.len(V.sub(edge.a, mid)) <= V.len(V.sub(edge.b, mid)) ? edge.a : edge.b;
    const ref = { kind: 'vertex', edge: edgeRef(edge), p: p.map((v) => +v.toFixed(6)) };
    // an edge this flange (or a later feature) made is not there when the flange is built
    const late = ref.edge.faces.flatMap((n) => P.nameFeatures(n)).find((id) => P.indexOf(host.part, id) >= P.indexOf(host.part, f.id));
    if (late) { host.status(t('sheet.upto.later', { source: nameOf(late), name: f.name }), true); return true; }
    setPoint(f, ref);
    return true;
  }
  function refsForView() {
    if (!slot?.point || !host.regen) return [];
    const out = [];
    for (const g of host.part.features) {
      const frame = g.type === 'sketch' && host.regen.results.get(g.id)?.status === 'ok' ? host.regen.frames.get(g.id) : null;
      if (!frame) continue;
      for (const e of g.sketch.entities) if (e.type === 'point') out.push({ id: `skpt|${g.id}|${e.id}`, kind: 'point', p: V.toWorld(frame, ...pointXY(g.sketch, e.id)) });
    }
    return out.slice(0, 2000);
  }
  /** The Length rows of an edge flange: Typed, or Up to point (the point, how far past it, the length used). */
  function lengthRows(f, grid) {
    const up = !!f.upTo || wantPoint.has(f.id);
    grid.push(...host.field(t('sheet.upto.mode'), host.selectInput([['typed', t('sheet.upto.mode.typed')], ['point', t('sheet.upto.mode.point')]], up ? 'point' : 'typed', (v) => {
      if (v === 'point') { wantPoint.add(f.id); armPoint(f); return; }
      wantPoint.delete(f.id);
      if (slot?.point) slot = null;
      if (f.upTo) set(f, t('sheet.upto.undo'), (g) => { delete g.upTo; delete g.upOffset; }); else host.renderProps();
      host.status('');
      host.showRefs();
    })));
    if (!up) { grid.push(...num(f, 'length', t('sheet.ui.length'), t('sheet.ui.undo.length'), LIMITS.length)); return; }
    const list = candidates(f), cur = pointKey(f.upTo);
    // a point not in the list: a corner or end picked in the view, an edge's end, or one that is gone
    if (!list.some(([k]) => k === cur)) list.unshift([cur, f.upTo ? pointWords(f.upTo) : t('sheet.upto.choose')]);
    const sel = host.selectInput(list, cur, (v) => { const ref = keyRef(v); if (ref) setPoint(f, ref); });
    sel.dataset.sheetPoint = '1';
    Object.assign(sel.style, { minWidth: '0', maxWidth: '100%' });   // a long point name stays inside the panel
    const picking = slot?.id === f.id && slot.point;
    grid.push(el('label', { htmlFor: sel.id }, t('sheet.upto.point')), el('span', { className: 'pc-slot' }, sel,
      host.btn(picking ? t('sheet.ui.picking') : t('sheet.ui.pick'), () => armPoint(f), picking ? 'pc-btn btn-plot btn-xs-cc is-primary' : 'pc-btn btn-line btn-xs-cc', { dataset: { sheetSlot: 'point' } })));
    if (!f.upTo) return;
    grid.push(...host.field(t('sheet.upto.offset'), host.numInput(f.upOffset || 0, (v) => set(f, t('sheet.upto.undo'), (g) => { g.upOffset = v; }), { min: LIMITS.upOffset[0], max: LIMITS.upOffset[1], key: f.id + '.upOffset' })));
    const info = host.regen?.results.get(f.id)?.info;
    grid.push(el('span', { className: 'k' }, t('sheet.upto.used')), el('span', { className: 'v', dataset: { sheetUsed: '1' } },
      info?.lengthUsed === undefined ? '—' : t(info.typed ? 'sheet.upto.used_typed' : 'sheet.upto.used_v', { len: fmt(info.lengthUsed) })));
  }

  function onPick(h) {
    if (!slot) return false;
    const f = P.featureById(host.part, slot.id);
    if (slot.point) { if (f?.type !== 'sheetflange') { slot = null; return false; } return pickPoint(f, h); }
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
    if (f.type === 'sheetseam') {   // 0.14 MW.277: two edges, one after the other; both are written together (one undo step)
      const ref = edgeRef(edge), first = slot.first || f.edges[0];
      if (!first) { slot.first = ref; host.status(t('sheet.seam.pick_second', { name: f.name }), true); host.renderProps(); return true; }
      slot = null;
      set(f, t('sheet.ui.undo.edge'), (g) => { g.edges = [first, ref]; });
      host.status(t('sheet.ui.edge_set', { name: f.name }));
      return true;
    }
    slot = null;
    set(f, t('sheet.ui.undo.edge'), (g) => { g.edge = edgeRef(edge); if (g.type === 'sheetrip') g.sketch = null; });
    host.status(t('sheet.ui.edge_set', { name: f.name }));
    return true;
  }

  function cancel() { if (!slot) return false; slot = null; host.status(''); host.renderProps(); host.showRefs(); return true; }

  // ---------------------------------------------------------------- the flat pattern (P17)
  let flat = null;   // { regen, result } | { regen, error } | { regen, busy }
  const fmt = (v) => String(+v.toFixed(3));
  const bendWords = (b) => t(b.up ? 'sheet.flat.bend_up' : 'sheet.flat.bend_down', { name: b.name, angle: fmt(b.angle), r: fmt(b.r) })
    + (b.ba === undefined ? '' : ' ' + (b.deduction === null || b.deduction === undefined ? t('sheet.flat.bend_ba', { ba: fmt(b.ba) }) : t('sheet.flat.bend_ba_bd', { ba: fmt(b.ba), bd: fmt(b.deduction) })));
  // 0.14 MW.399: the bend order is kept on the feature that starts the sheet; it changes no geometry, so a flat made before a
  // change of the order (or its undo or redo) is still the flat: the key is the part without its bend order.
  const startOf = () => host.part.features.find((f) => SHEET_STARTS.includes(f.type) && !f.suppressed) || null;
  const geoKey = () => JSON.stringify([host.part.features, host.part.params, host.part.configs, host.part.activeConfig], (k, v) => (k === 'bendOrder' ? undefined : v));
  const numbered = (fl) => orderBends(fl.bends, startOf()?.bendOrder);
  const dirWords = { up: t('sheet.flat.dir_up'), down: t('sheet.flat.dir_down') };
  const noteOf = (b) => t((b.up ? 'sheet.flat.note_up' : 'sheet.flat.note_down') + (b.no ? '_n' : ''), { no: b.no, angle: fmt(b.angle), r: fmt(b.r) });
  function setOrder(ids, status) {
    const st = startOf();
    if (!st) return;
    set(st, t('sheet.flat.order_undo'), (g) => { if (ids && ids.length) g.bendOrder = ids; else delete g.bendOrder; });
    if (status) host.status(status);
  }
  async function layFlat() {
    const regen = host.regen, key = geoKey();
    flat = { regen, busy: true };
    host.renderProps();
    try { flat = { regen, key, result: await host.flatPattern() }; } catch (e) { flat = { regen, error: e.message }; }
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
    const tag = (b, x, y) => {   // the bend's number in a small circle, turned upright (the group is flipped)
      const rr = 0.045 * Math.max(w, h), c = mk('g', { transform: `translate(${x} ${y}) scale(1,-1)`, class: 'pc-flat-no', 'data-bend-no': b.no });
      c.append(mk('circle', { cx: 0, cy: 0, r: rr, class: 'pc-flat-no-c' }));
      const tx = mk('text', { x: 0, y: 0, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': rr * 1.3, class: 'pc-flat-no-t', stroke: 'none' });
      tx.textContent = String(b.no);
      c.append(tx);
      g.append(c);
    };
    for (const b of orderBends(fl.bends, startOf()?.bendOrder)) {
      if (!b.arc) { g.append(mk('line', { x1: b.a[0], y1: b.a[1], x2: b.b[0], y2: b.b[1], class: 'pc-flat-bend' })); tag(b, (b.a[0] + b.b[0]) / 2, (b.a[1] + b.b[1]) / 2); continue; }
      const sw = ((b.arc.a1 - b.arc.a0) % 360 + 360) % 360, r = b.arc.r, c = b.arc.c, at = (a) => `${c[0] + r * Math.cos(a * Math.PI / 180)} ${c[1] + r * Math.sin(a * Math.PI / 180)}`;
      g.append(sw < 1e-6 ? mk('circle', { cx: c[0], cy: c[1], r, class: 'pc-flat-bend' }) : mk('path', { d: `M${at(b.arc.a0)}A${r} ${r} 0 ${sw > 180 ? 1 : 0} 1 ${at(b.arc.a1)}`, class: 'pc-flat-bend' }));
      const am = (b.arc.a0 + (sw > 0 ? sw : 360) / 2) * Math.PI / 180;
      tag(b, c[0] + r * Math.cos(am), c[1] + r * Math.sin(am));
    }
    return svg;
  }
  function flatBlock() {
    const regen = host.regen;
    const kids = [el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('sheet.flat.title'))];
    if (flat && flat.result && flat.regen !== regen && flat.key === geoKey()) flat.regen = regen;   // only the bend order changed
    const cur = flat && flat.regen === regen ? flat : null;
    if (!cur || cur.error) {
      if (cur?.error) kids.push(host.msg(cur.error, 'is-error'));
      kids.push(el('div', { className: 'pc-actions' }, host.btn(t('sheet.flat.lay'), () => layFlat(), 'pc-btn btn-line btn-xs-cc', { dataset: { sheetFlat: '1' }, title: t('sheet.flat.lay_title') })));
    } else if (cur.busy) kids.push(el('p', { className: 'pc-props-sub' }, t('sheet.flat.busy')));
    else {
      const fl = cur.result, w = fl.box.x1 - fl.box.x0, h = fl.box.y1 - fl.box.y0;
      kids.push(preview(fl));
      const dl = el('dl', { className: 'pc-dl', dataset: { sheetFlatFacts: '1' } });
      const rows = [[t('sheet.flat.size'), t('sheet.flat.size_v', { w: fmt(w), h: fmt(h) })], [t('sheet.flat.area'), t('sheet.flat.area_v', { a: fmt(fl.area) })], [t('sheet.flat.bends'), String(fl.bends.length)]];
      for (const [k, v] of rows) dl.append(el('dt', {}, k), el('dd', {}, v));
      kids.push(dl);
      const ord = numbered(fl), st = startOf();
      if (ord.length) {
        const ids = ord.map((b) => b.id);
        kids.push(el('ol', { className: 'pc-flat-bends', 'aria-label': t('sheet.flat.order_list'), dataset: { sheetBendList: '1' } }, ...ord.map((b, i) => el('li', { dataset: { bendNo: String(b.no) } },
          el('span', { className: 'pc-flat-bend-no' }, t('sheet.flat.bend_no', { no: b.no })), ' ', bendWords(b), ' ',
          host.btn(t('sheet.flat.move_up'), () => setOrder(moveBend(fl.bends, st?.bendOrder, i, -1), t('sheet.flat.order_status', { name: b.name, no: Math.max(1, b.no - 1) })), 'pc-btn btn-line btn-xs-cc', { disabled: i === 0, dataset: { bendUp: String(b.no) }, 'aria-label': t('sheet.flat.move_up_label', { no: b.no, name: b.name }) }),
          host.btn(t('sheet.flat.move_down'), () => setOrder(moveBend(fl.bends, st?.bendOrder, i, 1), t('sheet.flat.order_status', { name: b.name, no: Math.min(ids.length, b.no + 1) })), 'pc-btn btn-line btn-xs-cc', { disabled: i === ord.length - 1, dataset: { bendDown: String(b.no) }, 'aria-label': t('sheet.flat.move_down_label', { no: b.no, name: b.name }) })))));
        if (st?.bendOrder?.length) kids.push(el('div', { className: 'pc-actions' }, host.btn(t('sheet.flat.renumber'), () => setOrder(null, t('sheet.flat.renumbered')), 'pc-btn btn-line btn-xs-cc', { dataset: { sheetRenumber: '1' }, title: t('sheet.flat.renumber_title') })));
      }
      for (const n of fl.notes) kids.push(el('p', { className: 'pc-props-sub' }, n));
      kids.push(el('div', { className: 'pc-actions' }, host.btn(t('sheet.flat.dxf'), () => {
        const { text } = dxfFlat({ ...fl, bends: numbered(fl) }, noteOf);
        host.saveText(t('sheet.flat.file', { name: host.fileBase() }), text, 'application/dxf');
      }, 'pc-btn btn-line btn-xs-cc', { dataset: { sheetDxf: '1' }, title: t('sheet.flat.dxf_title') }),
      host.btn(t('sheet.flat.dxf2000'), () => {   // DC.125: the same pattern as DXF R2000
        const { text } = dxf2000Flat({ ...fl, bends: numbered(fl) }, noteOf);
        host.saveText(t('sheet.flat.file', { name: host.fileBase() }), text, 'application/dxf');
      }, 'pc-btn btn-line btn-xs-cc', { dataset: { sheetDxf2000: '1' }, title: t('sheet.flat.dxf2000_title') }),
      host.btn(t('sheet.flat.bend_table'), () => {   // 0.14 MW.399: CSV, one row a bend in the set order
        const sh = startOf() || {};
        const head = { no: t('sheet.flat.col_no'), name: t('sheet.flat.col_name'), dir: t('sheet.flat.col_dir'), angle: t('sheet.flat.col_angle'), r: t('sheet.flat.col_r'), ba: t('sheet.flat.col_ba'), ded: t('sheet.flat.col_ded'), t: t('sheet.flat.row_t'), k: t('sheet.flat.row_k'), table: t('sheet.flat.row_table') };
        host.saveText(t('sheet.flat.table_file', { name: host.fileBase() }), bendTableCsv(numbered(fl), sh, head, dirWords), 'text/csv;charset=utf-8');
      }, 'pc-btn btn-line btn-xs-cc', { dataset: { sheetBendTable: '1' }, title: t('sheet.flat.bend_table_title') }),
      host.nest ? host.btn(t('nest.open'), () => host.nest(fl), 'pc-btn btn-line btn-xs-cc', { dataset: { sheetNest: '1' }, title: t('nest.open_title') }) : null));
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
      el('div', { className: 'pc-actions' }, host.btn(t('sheet.table.apply'), apply, 'pc-btn btn-line btn-xs-cc', { dataset: { sheetTableApply: '1' } }),
        f.table ? host.btn(t('sheet.table.remove'), () => { draft.delete(f.id); set(f, t('sheet.table.undo'), (g) => { delete g.table; }); }, 'pc-btn btn-line btn-danger btn-xs-cc', { dataset: { sheetTableRemove: '1' } }) : null));
  }

  function panel(f, grid, out) {
    const part = host.part;
    const done = () => { out.push(el('div', { className: 'pc-props' }, ...grid)); grid.length = 0; };
    const sketchRow = () => { const sk = P.featureById(part, f.sketch); grid.push(el('span', { className: 'k' }, t('sheet.ui.sketch')), el('span', { className: 'v' }, sk ? sk.name : '—')); };
    const choose = (key, label, undo, list, prefix) => grid.push(...host.field(label, host.selectInput(list.map((k) => [k, t(prefix + k)]), f[key], (v) => set(f, undo, (g) => { g[key] = v; }))));
    const tick = (key, label, undo) => grid.push(host.check(label, f[key], (v) => set(f, undo, (g) => { g[key] = v; })));
    const edgeRow = () => {
      const picking = slot && slot.id === f.id && !slot.point, many = f.type === 'sheetmiter';
      const words = (e) => t('sheet.ui.edge_between', { a: host.faceWords(e.faces[0]), b: host.faceWords(e.faces[1]) });
      grid.push(el('span', { className: 'k' }, t(many ? 'sheet.ui.edges' : 'sheet.ui.edge')), el('span', { className: 'v pc-slot' },
        el('span', {}, many ? (f.edges.length ? t('sheet.ui.edges_count', { n: f.edges.length }) : t('sheet.ui.none')) : f.edge ? words(f.edge) : t('sheet.ui.none')),
        host.btn(picking ? t(many ? 'sheet.ui.picking_done' : 'sheet.ui.picking') : t('sheet.ui.pick'), () => arm(f), picking ? 'pc-btn btn-plot btn-xs-cc is-primary' : 'pc-btn btn-line btn-xs-cc', { dataset: { sheetSlot: 'edge' } })));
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
      if (found) {
        // MW.628: tongues and collars are listed with the bends, and the hole each collar is pierced to before it is bent
        const words = found.tongues || found.collars ? t(found.collars ? 'sheet.ui.convert_found_holes' : 'sheet.ui.convert_found_more', { t: fmt(found.t), n: found.bends, tongues: found.tongues || 0, collars: found.collars || 0, d: (found.holes || []).map(fmt).join(', ') }) : t('sheet.ui.convert_found', { t: fmt(found.t), n: found.bends });
        out.push(el('p', { className: 'pc-props-sub', dataset: { sheetFound: '1' } }, words));
      }
      out.push(el('p', { className: 'pc-props-sub' }, t('sheet.ui.convert_note')), tableBlock(f), flatBlock());
      return;
    }
    const sheet = sheetOf(part, P.indexOf(part, f.id));
    let note = null;
    // 0.14 MW.277: the smallest gap a rip or seam is built with, and Rip's own panel (it also stands before any sheet)
    const gapUsed = () => { const i = host.regen?.results.get(f.id)?.info; if (i?.gap !== undefined) grid.push(el('span', { className: 'k' }, t('sheet.gap.used')), el('span', { className: 'v', dataset: { sheetGap: '1' } }, t('sheet.gap.used_v', { gap: fmt(i.gap) }))); };
    if (f.type === 'sheetrip') {
      if (f.sketch) sketchRow(); else edgeRow();
      grid.push(host.check(t('sheet.rip.smallest'), f.gap === null, (v) => set(f, t('sheet.ui.undo.gap'), (g) => { g.gap = v ? null : +(host.regen?.results.get(f.id)?.info?.gap ?? 0.2).toFixed(4); })));
      if (f.gap !== null) grid.push(...num(f, 'gap', t('sheet.ui.gap'), t('sheet.ui.undo.gap'), LIMITS.gap));
      gapUsed();
      done();
      out.push(el('p', { className: 'pc-props-sub' }, t(f.sketch ? 'sheet.rip.note_line' : 'sheet.rip.note_edge')));
      if (sheet && P.indexOf(part, sheet.id) < P.indexOf(part, f.id) && host.regen?.results.get(sheet.id)?.status === 'ok') out.push(flatBlock());
      return;
    }
    if (f.type === 'sheetflange') {
      edgeRow();
      grid.push(...num(f, 'angle', t('sheet.ui.angle'), t('sheet.ui.undo.angle'), LIMITS.angle));
      lengthRows(f, grid);   // 0.14 MW.137
      tick('flip', t('sheet.ui.flip'), t('sheet.ui.undo.flip'));
      offsets();
      choose('relief', t('sheet.ui.relief'), t('sheet.ui.undo.relief'), RELIEFS, 'sheet.ui.relief.');
      if (f.relief === 'rect') grid.push(...num(f, 'reliefWidth', t('sheet.ui.relief_width'), t('sheet.ui.undo.relief'), LIMITS.t));
      if (sheet?.type === 'sheetbase') note = t('sheet.ui.from_base', { name: sheet.name, t: sheet.t, r: sheet.r, k: sheet.k });
      if (f.upTo || wantPoint.has(f.id)) note = [note, t('sheet.upto.note')].filter(Boolean).join(' ');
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
    } else if (f.type === 'sheetseam') {   // 0.14 MW.277
      const picking = slot && slot.id === f.id;
      grid.push(el('span', { className: 'k' }, t('sheet.seam.walls')), el('span', { className: 'v pc-slot' }, el('span', {}, t('sheet.seam.walls_n', { n: picking && slot.first ? 1 : f.edges.length })),
        host.btn(picking ? t('sheet.ui.picking') : t('sheet.ui.pick'), () => arm(f), picking ? 'pc-btn btn-plot btn-xs-cc is-primary' : 'pc-btn btn-line btn-xs-cc', { dataset: { sheetSlot: 'edge' } })));
      choose('seam', t('sheet.seam.kind'), t('sheet.seam.undo'), SEAMS, 'sheet.seam.kind.');
      grid.push(...num(f, 'gap', t('sheet.ui.gap'), t('sheet.ui.undo.gap'), LIMITS.gap));
      gapUsed();
      choose('relief', t('sheet.ui.relief'), t('sheet.ui.undo.relief'), SEAM_RELIEFS, 'sheet.seam.relief.');
      if (f.relief !== 'none') grid.push(...num(f, 'size', t('sheet.seam.size'), t('sheet.ui.undo.relief'), LIMITS.t));
      note = t('sheet.seam.note');
    }
    done();
    out.push(el('p', { className: 'pc-props-sub' }, sheet ? note || '' : t('sheet.err.no_base')));
    if (sheet) out.push(flatBlock());
  }

  return { create, panel, onPick, cancel, refsForView, pickEdge: (f) => { if (!(slot && slot.id === f.id)) arm(f); }, get picking() { return slot ? slot.id : null; } };
}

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
import { pointXY, newSketch, profile, addLine } from './sketch.js';
import { outlineRectangle } from './sheet-profile.js';
import * as V from './vec.js';
import { loadRules, saveRule, removeRule, applyRule, ruleFrom, MAX_NAME } from './sheet-rules.js';   // 0.17 ORS4.30
import { SHEET_LABELS, SHEET_TYPE_LIST, RELIEFS, HEMS, CORNERS, SEAMS, SEAM_RELIEFS, TABLE_KINDS, startsSheet, ROLL_UNROLL, LOFT_OUTPUTS, sheetOf, parseTableText, tableText, cleanTable, orderBends, moveBend, bendTableCsv, bendOf, bumpPlan, BUMP, LIMITS, freeSegment, SEGMENTS_MAX } from './sheetmetal.js';
import { loftProfile, loftPointAt, loftShareOf } from './sheet-loft.js';   // 0.16 MW.1431
import { limitsOf, rowOf } from './sheet-limits.js';
import { FORM_SHAPES, formDefaults, bendPlaceDefaults } from './sheet-form.js';
import { formWords } from './sheet-form-words.js';   // MW.1676
import { wa } from './weld-path-words.js';   // MW.1690
import { capturePunch, meshBodies, punchLocal, copyPunch } from './sheet-punch.js';
import { allForms, getForm, getList } from './sheet-forms-own.js';   // 0.16
import { saveAsForm, openFormsWindow } from './sheet-forms-own-ui.js';
import { gussetDefaults, GUSSET_STYLES, GUSSET_MAX } from './sheet-gusset.js';   // 0.16
import { dxfFlat } from './export.js';
import { sheetState } from './sheet-unfold.js';   // 0.16 MW.1523: the pieces a cut on the flat can be drawn on
import { flatPieces } from './sheet-flatcut.js';
import { rollFlat } from './sheet-roll.js';
import { panelFlat } from './sheet-mesh.js';
import { dxf2000Flat } from './dxf2000-export.js';   // DC.125
import { t } from './i18n.js';

const SVGNS = 'http://www.w3.org/2000/svg';

export const SHEET_TYPES = new Set(Object.keys(SHEET_LABELS));
export const SHEET_ICONS = { sheetbase: 'file-earmark', sheetloft: 'funnel', sheetflange: 'arrow-90deg-up', sheetcontour: 'bezier2', sheetroll: 'arrow-clockwise', sheetmiter: 'bounding-box-circles', sheethem: 'arrow-return-left', sheetjog: 'bar-chart-steps', sheetbend: 'slash-lg', sheetcorner: 'border-outer', sheetseam: 'bounding-box', sheetjoin: 'sign-turn-right', sheetrip: 'scissors', sheetform: 'record-circle', sheetgusset: 'triangle', sheetconvert: 'arrow-left-right', sheetflatcut: 'slash-circle', sheetprojcut: 'box-arrow-in-down' };
export const SHEET_MENU = [...SHEET_TYPE_LIST];
/** The features that wait for a click on an edge when none was picked first. */
export const SHEET_EDGE_PICK = new Set(['sheetflange', 'sheetcontour', 'sheetroll', 'sheethem', 'sheetmiter', 'sheetrip', 'sheetseam', 'sheetjoin']);
/** The features that take two edges, picked one after the other. */
const PAIR = new Set(['sheetseam', 'sheetjoin']);
export const sheetNeedsEdge = (f) => (f.type === 'sheetgusset' && !f.bend) || SHEET_EDGE_PICK.has(f.type) && !(f.type === 'sheetroll' && f.sketch) && (f.type === 'sheetmiter' ? !f.edges.length : PAIR.has(f.type) ? f.edges.length < 2 : f.type === 'sheetrip' ? !f.edge && !f.sketch : !f.edge);
/** 0.14 MW.277: a Rip added while a later Convert says the sheet closes on itself goes before that Convert, where it opens it. */
export function placeRip(part, f, regen) {
  if (f.type !== 'sheetrip' || !f.edge && f.sketch) return;
  const at = part.features.indexOf(f);
  const to = part.features.findIndex((g, i) => i < at && g.type === 'sheetconvert' && regen?.results.get(g.id)?.status === 'error');
  if (to >= 0 && !part.features.slice(0, to).some((g) => startsSheet(g) && !g.suppressed)) { part.features.splice(at, 1); part.features.splice(to, 0, f); }
}

export function installSheetUI(host) {
  const { el } = host;
  let slot = null;   // { id, point? }: the flange whose edge (or end point) is being picked
  const wantPoint = new Set();   // flanges set to Up to point that have no point yet (nothing is written until one is picked)
  const set = (f, label, fn) => host.setFeature(f.id, label, fn);
  const num = (f, key, label, undoLabel, [min, max]) => host.field(label, host.numInput(f[key], (v) => set(f, undoLabel, (g) => { g[key] = v; }), { min, max, key: f.id + '.' + key }));

  /** 0.16: the sketched bend as a row of small bends: the switch, the radius wanted, the count or the widest step, and what
   *  comes of them. A change renumbers this step's bends, so their place in a saved bend order is forgotten. */
  function bumpRows(f, grid) {
    const base = sheetOf(host.part, P.indexOf(host.part, f.id)), st = base && host.regen?.sheetmetal?.get(base.id);
    const change = (fn) => set(f, t('sheet.bump.undo'), (g) => {
      fn(g);
      if (base?.bendOrder) { const left = base.bendOrder.filter((id) => !id.startsWith(g.id + '.')); if (left.length) base.bendOrder = left; else delete base.bendOrder; }
    });
    const on = host.check(t('sheet.bump.on'), !!f.bump, (v) => change((g) => { if (v) g.bump = { radius: +(30 * (st?.t ?? base?.t ?? 2)).toFixed(3), count: 8 }; else delete g.bump; }));
    on.dataset.sheetBump = '1';
    grid.push(on);
    if (!f.bump) return;
    const b = f.bump, byCount = b.count !== undefined;
    const field = (key, label, range, pid, kind) => {
      const i = host.numInput(b[key], (v) => change((g) => { g.bump = { ...g.bump, [key]: key === 'count' ? Math.round(v) : v }; }), { min: range[0], max: range[1], key: f.id + '.' + pid, kind });
      i.dataset.sheetBumpField = key;
      grid.push(...host.field(label, i));
    };
    field('radius', t('sheet.bump.radius'), BUMP.radius, 'bumpRadius', 'length');
    let plan = null;
    if (st) {
      const r = f.r ?? st.r;
      plan = bumpPlan(f.angle, b.radius, st.t, r, b, { k: st.k, minFlange: rowOf(limitsOf(host.part)).f * st.t, allow: (a) => bendOf(st, a, r).ba });
    }
    const by = host.selectInput([['count', t('sheet.bump.by.count')], ['step', t('sheet.bump.by.step')]], byCount ? 'count' : 'step', (v) => change((g) => {
      const now = plan || { n: 8, pitch: 12 };
      g.bump = v === 'count' ? { radius: g.bump.radius, count: Math.min(BUMP.count[1], Math.max(BUMP.count[0], now.n)) } : { radius: g.bump.radius, step: +Math.max(BUMP.step[0], Math.ceil(now.pitch * 1000) / 1000).toFixed(3) };
    }));
    by.dataset.sheetBumpBy = '1';
    grid.push(...host.field(t('sheet.bump.by'), by));
    if (byCount) field('count', t('sheet.bump.count'), BUMP.count, 'bumpCount', 'count');
    else field('step', t('sheet.bump.step'), BUMP.step, 'bumpStep', 'length');
    if (!plan) return;
    const line = (key, label, text) => grid.push(el('span', { className: 'k' }, label), el('span', { className: 'v', dataset: { sheetBumpOut: key } }, text));
    const mm = (v, d = 3) => t('sheet.seg.mm', { v: String(+v.toFixed(d)) });
    line('n', t('sheet.bump.count'), String(plan.n));
    line('each', t('sheet.bump.each'), t('sheet.join.deg', { a: String(+plan.each.toFixed(3)) }));
    line('pitch', t('sheet.bump.pitch'), mm(plan.pitch));
    line('chord', t('sheet.bump.stray'), mm(plan.chordError));
  }

  function freeSketch() {
    const part = host.part, sel = host.sel;
    if (sel?.kind === 'feature') { const f = P.featureById(part, sel.id); if (f?.type === 'sketch') return f.id; }
    const used = new Set(part.features.flatMap((f) => [f.sketch, f.profile, f.outline]).filter((v) => typeof v === 'string'));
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
    if (type === 'sheetloft') {   // 0.16 MW.1431: the last two free sketches with curves, in the order they were drawn
      const taken = new Set(part.features.flatMap((f) => [f.sketch, f.profile, f.outline, ...(f.type === 'sheetloft' ? [f.a, f.b] : [])]).filter((v) => typeof v === 'string'));
      const list = part.features.slice(0, P.builtCount(part)).filter((f) => f.type === 'sketch' && !taken.has(f.id) && profileSketch(f));
      if (list.length < 2) { host.status(t('sheet.loft.no_sketches')); return null; }
      const [a, b] = list.slice(-2), sheet = sheetOf(part, P.builtCount(part)), pa = flatProfile(a);
      return { a: a.id, b: b.id, ...(sheet ? { t: sheet.t, r: sheet.r, k: sheet.k } : {}), ...(pa?.closed ? { seam: { at: +(pa.segs[0].len / 2 / pa.segs.reduce((q, g) => q + g.len, 0)).toFixed(6), gap: 1 } } : {}) };
    }
    if (type === 'sheetconvert') {
      const pk = host.pick;
      const round = pk?.kind === 'face' && (pk.info?.type === 'cylinder' || pk.info?.type === 'cone');   // MW.1523: a tube or a cone
      const name = pk?.kind === 'face' && (pk.flat || round) ? pk.info?.name : null;
      if (!name) { host.status(t('sheet.ui.convert_pick_round')); return null; }
      return { face: { name, at: pk.info.at.map((v) => +v.toFixed(6)) }, ...(round ? { round: true, ...(pk.point ? { rip: [...pk.point].map((v) => +v.toFixed(6)) } : {}) } : {}) };
    }
    // 0.14 MW.277: Rip works on a thin solid too (before Convert); with one drawn line picked it parts a wall of the sheet
    if (type === 'sheetrip') {
      const picked = pickedEdges()[0];
      if (picked) return { edge: picked };
      const sk = sheetOf(part, P.builtCount(part)) && freeSketch();
      const g = sk && P.featureById(part, sk).sketch.entities.filter((e) => e.type !== 'point' && !e.construction);
      return g && g.length === 1 && g[0].type === 'line' ? { sketch: sk } : { edge: null };
    }
    if (type === 'sheetroll') {   // 0.16 MW.1430: joined to the picked edge, else alone from a sketch, else waiting for an edge
      const sheet = sheetOf(part, P.builtCount(part)), picked = pickedEdges()[0];
      if (picked && sheet) return { edge: picked };
      const sketch = freeSketch();
      if (sketch) return sheet ? { sketch } : { sketch, t: 2, r: 2, k: 0.44 };
      if (sheet) return { edge: null };
      host.status(t('sheet.ui.no_roll_sketch'));
      return null;
    }
    if (!sheetOf(part, P.builtCount(part))) { host.status(t('sheet.err.no_base')); return null; }
    if (type === 'sheetjoin' && part.features.slice(0, P.builtCount(part)).filter((f) => startsSheet(f) && !f.suppressed).length < 2) { host.status(t('sheet.join.err.one_sheet')); return null; }
    if (PAIR.has(type)) return { edges: pickedEdges().slice(0, 2) };
    if (type === 'sheetprojcut') {   // 0.16 MW.1801: the selected sketch, else the newest one no feature reads
      const sketch = freeSketch();
      if (!sketch) { host.status(t('sheet.projcut.no_sketch'), true); return null; }
      return { sketch };
    }
    if (type === 'sheetjog' || type === 'sheetbend') {
      const sketch = freeSketch();
      if (!sketch) { host.status(t('sheet.ui.no_line_sketch')); return null; }
      return { sketch };
    }
    if (type === 'sheetform') {   // 0.15: a sketch of points on a flat wall
      const pts = (g) => {   // a sketch with a free point (one no line, arc or circle uses): a sketch of an outline is not a sketch of places
        if (g.type !== 'sketch') return false;
        const used = new Set();
        for (const e of g.sketch.entities) if (e.type !== 'point') for (const v of Object.values(e)) if (typeof v === 'string') used.add(v);
        return g.sketch.entities.some((e) => e.type === 'point' && !e.construction && !used.has(e.id));
      };
      const sel = host.sel?.kind === 'feature' ? P.featureById(part, host.sel.id) : null;
      const c = part.features.slice(0, P.builtCount(part)).filter(pts);
      const sk = sel && pts(sel) ? sel : c[c.length - 1];
      if (!sk) { host.status(t('sheet.form.no_sketch')); return null; }
      return { sketch: sk.id, ...formDefaults('dimple', sheetOf(part, P.builtCount(part))?.t ?? 1) };
    }
    if (type === 'sheetcorner') {
      const fl = part.features.slice(0, P.builtCount(part)).filter((f) => f.type === 'sheetflange' && !f.suppressed);
      if (fl.length < 2) { host.status(t('sheet.corner.err.pick')); return null; }
      return { flanges: fl.slice(-2).map((f) => f.id) };
    }
    if (type === 'sheetgusset') {   // 0.16: the bend picked before the command, else a click on one is waited for
      const th = sheetOf(part, P.builtCount(part))?.t ?? 1, pk = host.pick;
      const d = gussetDefaults(), at = pk?.kind === 'edge' ? host.regen?.edges?.findIndex((e) => pk.ref?.faces && pk.ref.faces.every((n) => e.faces?.includes(n))) : -1;
      const fi = pk?.kind === 'face' ? host.regen?.faces?.findIndex((x) => x.name === pk.info?.name) : -1;
      const bend = bendOfHit(P.builtCount(part), fi >= 0 ? { kind: 'face', face: fi } : at >= 0 ? { kind: 'edge', edge: at } : null);
      return { ...d, width: Math.max(d.width, +(4 * th).toFixed(3)), bend };
    }
    const edges = pickedEdges();
    if (type === 'sheetflange') {   // 0.17 ORS4.30: the relief of the sheet rule picked on the part
      const tag = sheetOf(part, P.builtCount(part))?.rule;
      return { edge: edges[0] || null, ...(tag?.relief ? { relief: tag.relief, reliefWidth: tag.reliefWidth } : {}) };
    }
    if (type === 'sheetmiter') return { edges };
    if (type === 'sheetcontour') {
      const sketch = freeSketch();
      if (!sketch) { host.status(t('sheet.ui.no_profile_sketch')); return null; }
      return { sketch, edge: edges[0] || null };
    }
    return { edge: edges[0] || null };
  }

  // ---------------------------------------------------------------- 0.16 MW.1676: a form from a body, and a shape across a bend
  const sizeWords = (b) => [0, 1, 2].map((a) => fmt(+(b.max[a] - b.min[a]).toFixed(2))).join(' × ');
  /** A punch just taken (from a body of this part, or a file) into the step. */
  function usePunch(f, punch) {
    set(f, t('sheet.form.undo'), (g) => { g.punch = punch; g.form = ''; });
    host.status(formWords('sheet.form.body.picked', { name: f.name }));
  }
  async function punchFromFile(f, file) {
    let punch = null;
    try {
      const other = P.readPart(await file.text()), regen = await host.buildPart(other), mesh = regen?.mesh;
      if (mesh?.indices?.length) {
        const got = capturePunch(mesh, meshBodies(mesh)[0].seed);
        if (got.error) { host.status(got.error); return; }
        punch = { ...got.punch, from: null };
      }
    } catch (e) { host.status(String(e?.message || e)); return; }
    if (!punch) { host.status(formWords('sheet.form.body.file_bad')); return; }
    usePunch(f, punch);
  }
  function punchFaceWords(L, face, n) {
    const d = face.n, side = d[2] > 0.7 ? 'top' : d[2] < -0.7 ? 'base' : Math.abs(d[0]) >= Math.abs(d[1]) ? (d[0] > 0 ? 'xp' : 'xn') : (d[1] > 0 ? 'yp' : 'yn');
    const vars = { n: n + 1, side: formWords('sheet.form.body.side.' + side) };
    if (!face.flat) return formWords('sheet.form.body.face_round', vars);
    const q = [...face.verts].map((k) => L.verts[k]), ext = [0, 1, 2].map((a) => Math.max(...q.map((p) => p[a])) - Math.min(...q.map((p) => p[a]))).sort((a, b) => b - a);
    return formWords('sheet.form.body.face', { ...vars, a: fmt(+ext[0].toFixed(2)), b: fmt(+ext[1].toFixed(2)) });
  }
  function bodyRows(f, grid) {
    const mesh = host.regen?.mesh, bodies = mesh?.indices?.length ? meshBodies(mesh).slice(1) : [];   // the largest is the sheet
    const L = f.punch ? punchLocal(f.punch) : null;
    const list = [['', f.punch ? (L?.error ? '—' : `${fmt(+L.size[0].toFixed(2))} × ${fmt(+L.size[1].toFixed(2))} × ${fmt(+L.height.toFixed(2))}`) : formWords('sheet.form.body.choose')],
      ...bodies.map((b, i) => [String(i), formWords('sheet.form.body.of_part', { n: i + 1, size: sizeWords(b) })])];
    grid.push(...host.field(formWords('sheet.form.body.pick'), host.selectInput(list, '', (v) => {
      if (v === '') return;
      const got = capturePunch(mesh, bodies[+v].seed);
      if (got.error) { host.status(got.error); return; }
      usePunch(f, got.punch);
    })));
    const clicking = slot && slot.id === f.id && slot.punch;
    if (bodies.length) grid.push(host.btn(clicking ? t('sheet.ui.picking') : formWords('sheet.form.body.pick_view'), () => armPunch(f), clicking ? 'pc-btn btn-plot btn-xs-cc is-primary span' : 'pc-btn btn-line btn-xs-cc span', { dataset: { punchPick: '' } }));
    const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, dataset: { punchFile: '' } });
    file.addEventListener('change', () => { if (file.files?.[0]) punchFromFile(f, file.files[0]); });
    grid.push(host.btn(formWords('sheet.form.body.from_file'), () => file.click(), 'pc-btn btn-line btn-xs-cc span', { dataset: { punchFromFile: '' } }), file);
    if (L && !L.error) {
      const flat = L.faces.map((x, n) => [x, n]).filter(([x]) => x.flat).slice(0, 16);
      grid.push(...host.field(formWords('sheet.form.body.rest'), host.selectInput(flat.map(([x, n]) => [String(x.g), punchFaceWords(L, x, n)]), String(f.punch.rest), (v) => set(f, t('sheet.form.undo'), (g) => { g.punch = { ...g.punch, rest: +v, through: g.punch.through.filter((k) => k !== +v) }; }))));
      grid.push(el('span', { className: 'k span' }, formWords('sheet.form.body.through')));
      for (const [x, n] of flat) if (x.g !== f.punch.rest) grid.push(host.check(punchFaceWords(L, x, n), f.punch.through.includes(x.g), (on) => set(f, t('sheet.form.undo'), (g) => { g.punch = { ...g.punch, through: on ? [...g.punch.through, x.g] : g.punch.through.filter((k) => k !== x.g) }; })));
    }
    const save = host.btn(formWords('sheet.form.body.save'), async () => {
      if (!f.punch) { host.status(formWords('sheet.form.err.body_none')); return; }
      const said = await saveAsForm(host, { punch: { ...f.punch, from: null } });
      if (said) { const name = getList().at(-1)?.name; if (name) set(f, t('sheet.form.undo'), (g) => { g.form = name; }); host.status(said); host.renderProps?.(); }
    }, 'pc-btn btn-line btn-xs-cc span', { dataset: { formSave: '' } });
    grid.push(save);
  }
  /** A click on the body in the view takes it as the punch. */
  function armPunch(f) {
    if (slot && slot.id === f.id && slot.punch) { slot = null; host.status(''); host.renderProps(); return; }
    slot = { id: f.id, punch: true };
    host.status(formWords('sheet.form.body.click', { name: f.name }), true);
    host.renderProps();
    host.focusStage();
  }
  function pickPunch(f, h) {
    const mesh = host.regen?.mesh, tri = h?.kind === 'face' && h.face !== undefined && mesh?.triFace ? mesh.triFace.indexOf(h.face) : -1;
    const all = tri >= 0 ? meshBodies(mesh).slice(1) : [];
    // the body the clicked triangle belongs to: the one of the others (the largest is the sheet) whose box holds it
    const at = tri >= 0 ? [0, 1, 2].map((a) => mesh.positions[mesh.indices[tri * 3] * 3 + a]) : null;
    const got = at && all.some((b) => at.every((v, a) => v >= b.min[a] - 1e-4 && v <= b.max[a] + 1e-4)) ? capturePunch(mesh, tri) : null;
    if (!got) { host.status(formWords('sheet.form.body.click_bad') + ' ' + t('sheet.ui.esc_cancels'), true); return true; }
    slot = null;
    if (got.error) { host.status(got.error); return true; }
    usePunch(f, got.punch);
    return true;
  }
  function armFormBend(f) {
    if (slot && slot.id === f.id && slot.formBend) { slot = null; host.status(''); host.renderProps(); return; }
    slot = { id: f.id, formBend: true };
    host.status(t('sheet.gusset.pick_status', { name: f.name }), true);
    host.renderProps();
    host.focusStage();
  }
  function pickFormBend(f, h) {
    const i = P.indexOf(host.part, f.id), id = bendOfHit(i, h);
    if (!id) { host.status(t('sheet.gusset.pick_bad') + ' ' + t('sheet.ui.esc_cancels'), true); return true; }
    const cut = id.lastIndexOf('.'), b = stateBefore(i)?.pieces.filter((p) => p.k === 'bend' && p.fid === id.slice(0, cut))[+id.slice(cut + 1)];
    slot = null;
    set(f, t('sheet.gusset.undo_bend'), (g) => { g.bend = id; if (b) g.from = +((b.s1 - b.s0) / 2).toFixed(3); });
    host.status('');
    return true;
  }
  function placeRows(f, grid) {
    grid.push(...host.field(formWords('sheet.form.place'), host.selectInput([['points', formWords('sheet.form.place.points')], ['bend', formWords('sheet.form.place.bend')]], f.place === 'bend' ? 'bend' : 'points', (v) => set(f, t('sheet.form.undo'), (g) => {
      if (v === 'bend') Object.assign(g, bendPlaceDefaults()); else for (const k of Object.keys(bendPlaceDefaults())) delete g[k];
    }))));
    if (f.place !== 'bend') return;
    const picking = slot && slot.id === f.id;
    grid.push(el('span', { className: 'k' }, t('sheet.gusset.bend')), el('span', { className: 'v pc-slot' }, el('span', { dataset: { formBend: f.bend || '' } }, bendName(f) || t('sheet.gusset.bend_none')),
      host.btn(picking ? t('sheet.ui.picking') : t('sheet.gusset.pick'), () => armFormBend(f), picking ? 'pc-btn btn-plot btn-xs-cc is-primary' : 'pc-btn btn-line btn-xs-cc', { dataset: { sheetSlot: 'bend' } })));
    const size = (key, label, lim) => grid.push(...num(f, key, formWords(label), t('sheet.form.undo'), lim));
    if (f.count === 1 || f.spacing !== 'even') size('from', 'sheet.form.bend.from', [0, 1e5]);   // an even row places itself
    size('across', 'sheet.form.bend.across', [-1e4, 1e4]);
    grid.push(...host.field(formWords('sheet.form.bend.count'), host.numInput(f.count, (v) => set(f, t('sheet.form.undo'), (g) => { g.count = Math.min(200, Math.max(1, Math.round(v))); }), { key: f.id + '.count', min: 1, max: 200, step: 1, kind: 'count' })));
    if (f.count > 1) {
      grid.push(...host.field(formWords('sheet.form.bend.spacing'), host.selectInput([['even', formWords('sheet.form.bend.spacing.even')], ['distance', formWords('sheet.form.bend.spacing.distance')]], f.spacing === 'even' ? 'even' : 'distance', (v) => set(f, t('sheet.form.undo'), (g) => { g.spacing = v === 'even' ? 'even' : 20; }))));
      if (f.spacing !== 'even') size('spacing', 'sheet.form.bend.distance', [0.1, 1e5]);
    }
  }

  // ---------------------------------------------------------------- 0.16: the bend of a gusset
  /** The sheet as it stands before the part's feature number i, or null. */
  function stateBefore(i) {
    const sm = host.regen?.sheetmetal;
    for (let j = i - 1; sm && j >= 0; j--) {
      const id = host.part.features[j]?.id, st = id && sm.get(id);
      if (st && host.regen.results.get(id)?.status === 'ok') return st;
    }
    return null;
  }
  const lastingBend = (state, b) => `${b.fid}.${state.pieces.filter((p) => p.k === 'bend' && p.fid === b.fid).indexOf(b)}`;
  /** The lasting id of the bend whose round face (or an edge of it) was clicked, among those the sheet has before feature i. */
  function bendOfHit(i, h) {
    const regen = host.regen, state = stateBefore(i);
    if (!state || !h) return null;
    let faces = [], at = null;
    if (h.kind === 'face' && h.face !== undefined && regen.faces?.[h.face]) faces = [h.face];
    else if (h.kind === 'edge' && regen.edges?.[h.edge]) { const e = regen.edges[h.edge]; faces = (e.faces || []).map((n) => regen.faces.findIndex((x) => x.name === n)); at = e.at; }
    const mesh = regen.mesh;
    for (const fi of faces) {
      const fc = regen.faces[fi];
      if (fc?.type !== 'cylinder') continue;
      const sum = [0, 0, 0];
      let n = 0;
      for (let q = 0; q < mesh.triFace.length; q++) {
        if (mesh.triFace[q] !== fi) continue;
        for (let k = 0; k < 3; k++) { const v = mesh.indices[q * 3 + k]; for (let c = 0; c < 3; c++) sum[c] += mesh.positions[v * 3 + c]; n++; }
      }
      const mid = at || (n ? sum.map((x) => x / n) : null);
      if (!mid) continue;
      for (const b of state.pieces) {
        if (b.k !== 'bend' || b.virtual || b.sec.arc) continue;
        const axis = V.add(b.sec.o, V.mul(b.sec.v, b.r3)), off = V.sub(fc.axis.o, axis), tol = 1e-3 * Math.max(1, state.t);
        if (Math.abs(Math.abs(V.dot(V.norm(fc.axis.d), b.sec.e)) - 1) > 1e-6 || V.len(V.sub(off, V.mul(b.sec.e, V.dot(off, b.sec.e)))) > tol) continue;
        if (Math.abs(fc.r - b.r3) > tol && Math.abs(fc.r - b.r3 - state.t) > tol) continue;
        const along = V.dot(V.sub(mid, b.sec.o), b.sec.e);
        if (along >= b.s0 - tol && along <= b.s1 + tol) return lastingBend(state, b);
      }
    }
    return null;
  }
  /** What a gusset's bend is called: the bend's own name, or null when it is gone. */
  function bendName(f) {
    const state = stateBefore(P.indexOf(host.part, f.id));
    if (!state || !f.bend) return null;
    const cut = f.bend.lastIndexOf('.');
    return state.pieces.filter((p) => p.k === 'bend' && p.fid === f.bend.slice(0, cut))[+f.bend.slice(cut + 1)]?.bendName || null;
  }
  function armGusset(f) {
    if (slot && slot.id === f.id && slot.gusset) { slot = null; host.status(''); host.renderProps(); return; }
    slot = { id: f.id, gusset: true };
    host.status(t('sheet.gusset.pick_status', { name: f.name }), true);
    host.renderProps();
    host.focusStage();
  }
  function pickGusset(f, h) {
    const id = bendOfHit(P.indexOf(host.part, f.id), h);
    if (!id) { host.status(t('sheet.gusset.pick_bad') + ' ' + t('sheet.ui.esc_cancels'), true); return true; }
    slot = null;
    set(f, t('sheet.gusset.undo_bend'), (g) => { g.bend = id; });
    host.status('');
    return true;
  }

  /** MW.896: wait for a click on a bend of the solid (its round face, or the edge of a sharp corner) for the Single bends list. */
  function armBend(f) {
    if (slot && slot.id === f.id && slot.bend) { slot = null; host.status(''); host.renderProps(); return; }
    slot = { id: f.id, bend: true };
    host.status(t('sheet.ui.bend_pick_status'), true);
    host.renderProps();
    host.focusStage();
  }
  function pickBend(f, h) {
    const regen = host.regen, edge = h?.kind === 'edge' && h.edge !== undefined ? regen?.edges?.[h.edge] : null, fc = h?.kind === 'face' && h.face !== undefined ? regen?.faces?.[h.face] : null;
    const at = edge && Array.isArray(edge.faces) ? edgeRef(edge) : fc?.name ? { name: fc.name, at: fc.at.map((v) => +v.toFixed(6)) } : null;
    if (!at) { host.status(t('sheet.ui.bend_pick_bad') + ' ' + t('sheet.ui.esc_cancels'), true); return true; }
    slot = null;
    set(f, t('sheet.ui.undo.bends'), (g) => { g.bends = [...(g.bends || []), { at, r: g.bendR > 0 ? g.bendR : g.r > 0 ? g.r : 2 }]; });
    host.status('');
    return true;
  }

  function arm(f) {
    if (slot && slot.id === f.id && !slot.point) { slot = null; host.status(''); host.renderProps(); return; }
    slot = { id: f.id };
    // a seam whose two walls are chosen starts again: the model shows the walls without it while they are picked
    if (PAIR.has(f.type) && f.edges.length === 2) set(f, t('sheet.ui.undo.edge'), (g) => { g.edges = []; });
    host.status(t(f.type === 'sheetmiter' ? 'sheet.ui.pick_many_status' : f.type === 'sheetseam' ? 'sheet.seam.pick_status' : f.type === 'sheetjoin' ? 'sheet.join.pick_status' : f.type === 'sheetrip' ? 'sheet.rip.pick_status' : 'sheet.ui.pick_status', { name: f.name }), true);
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

  // ---------------------------------------------------------------- 0.16 MW.1523: cut on the flat, and a round shell's rip
  const pieceName = (p, all) => t(p.k === 'roll' ? 'sheet.flatcut.piece_roll' : 'sheet.flatcut.piece_panel', { n: all.filter((q) => q.k === p.k).indexOf(p) + 1 });
  /** The piece's outline in flat coordinates, as closed runs of points. */
  function pieceOutline(pc) {
    if (pc.k === 'panel') return pc.region.map((l) => l.map(([a, b]) => panelFlat(pc, a, b)));
    const n = pc.un.kind === 'cone' ? 48 : 1, run = (y) => Array.from({ length: n + 1 }, (_, i) => rollFlat(pc, pc.phi * i / n, y));
    return [[...run(0), ...run(pc.total).reverse()]];
  }
  /** A new sketch with the piece's outline as reference lines, the cut feature that reads it, and the sketch opens. */
  function cutOnFlat() {
    const found = sheetState(host.part, host.regen), all = found ? flatPieces(found.state) : [];
    if (!all.length) { host.status(t('sheet.flatcut.no_sheet'), true); return; }
    // a picked flat wall is drawn on; else the first rolled piece (else the first wall)
    const pk = host.pick;
    const wall = pk?.kind === 'face' && pk.flat && pk.point ? all.find((p) => p.k === 'panel' && Math.abs(Math.abs(V.dot(p.nB, pk.info?.n || pk.normal || [0, 0, 0])) - 1) < 1e-4
      && [0, found.state.t].some((h) => Math.abs(V.dot(V.sub(pk.point, p.o), p.nB) - h) < 0.05)) : null;
    const pc = wall || all[0];
    const made = host.commit(t('sheet.flatcut.undo'), () => {
      const part = host.part, sk = newSketch();
      for (const loop of pieceOutline(pc)) {
        const first = addLine(sk, loop[0], loop[1], { construction: true });
        let prev = first;
        for (let i = 2; i < loop.length; i++) prev = addLine(sk, prev.p2, loop[i], { construction: true });
        addLine(sk, prev.p2, first.p1, { construction: true });
      }
      const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk, name: t('sheet.flatcut.sketch_name', { name: pieceName(pc, all) }) });
      s.hidden = true;   // drawn in flat coordinates: not shown over the formed part
      return { sketch: s.id, cut: P.addFeature(part, 'sheetflatcut', { sketch: s.id, piece: pc.id }).id };
    });
    host.editSketch(made.sketch);
    host.status(t('sheet.flatcut.status'));
  }
  function cutRows(f, grid, out, done) {
    const found = sheetState(host.part, host.regen), all = found ? flatPieces(found.state) : [];
    if (all.length) {
      const pick = host.selectInput(all.map((p) => [p.id, pieceName(p, all)]), f.piece || all[0].id, (v) => set(f, t('sheet.flatcut.undo'), (g) => { g.piece = v; }));
      pick.dataset.sheetCutPiece = '1';
      grid.push(...host.field(t('sheet.flatcut.piece'), pick));
    }
    grid.push(el('span', { className: 'k' }, ''), el('span', { className: 'v' }, host.btn(t('sheet.flatcut.sketch'), () => host.editSketch(f.sketch), 'pc-btn btn-line btn-xs-cc', { dataset: { sheetCutEdit: '1' } })));
    done();
    out.push(el('p', { className: 'pc-props-sub' }, t('sheet.flatcut.note')), flatBlock());
  }
  // ---------------------------------------------------------------- 0.16 MW.1801: projected cut
  function projRows(f, grid, out, done) {
    const part = host.part, undo = t('sheet.projcut.undo');
    const before = P.indexOf(part, f.id);
    const sketches = part.features.slice(0, before).filter((g) => g.type === 'sketch' && g.sketch.entities.some((e) => e.type !== 'point' && !e.construction));
    const pick = host.selectInput(sketches.map((g) => [g.id, g.name]), f.sketch || '', (v) => set(f, undo, (g) => { g.sketch = v; }));
    pick.dataset.sheetProjSketch = '1';
    grid.push(...host.field(t('sheet.projcut.sketch'), pick));
    grid.push(...host.field(t('sheet.projcut.through'), host.selectInput([['all', t('sheet.projcut.through_all')], ['first', t('sheet.projcut.through_first')]], f.through || 'all', (v) => set(f, undo, (g) => { g.through = v; }))));
    grid.push(host.check(t('sheet.projcut.flip'), !!f.flip, (v) => set(f, undo, (g) => { g.flip = v; })));
    grid.push(...host.field(t('sheet.projcut.tol'), host.numInput(f.tol ?? 0.005, (v) => set(f, undo, (g) => { g.tol = v; }), { min: 0.001, max: 1, key: f.id + '.tol' })));
    grid.push(el('span', { className: 'k' }, ''), el('span', { className: 'v' }, host.btn(t('sheet.projcut.edit'), () => host.editSketch(f.sketch), 'pc-btn btn-line btn-xs-cc', { dataset: { sheetProjEdit: '1' } })));
    done();
    out.push(el('p', { className: 'pc-props-sub' }, t('sheet.projcut.note')), flatBlock());
  }
  function roundRows(f, grid, out, done) {
    const info = host.regen?.results.get(f.id)?.info?.round;
    grid.push(el('span', { className: 'k' }, t('sheet.ui.face')), el('span', { className: 'v' }, f.face ? host.faceWords(f.face.name) : t('sheet.ui.none')));
    grid.push(...num(f, 'k', t('sheet.ui.k'), t('sheet.ui.undo.k'), LIMITS.k));
    if (!info || info.closed) {
      grid.push(...host.field(t('sheet.ui.round_gap'), host.numInput(f.gap || 0, (v) => set(f, t('sheet.ui.undo.gap'), (g) => { g.gap = v; }), { min: LIMITS.gap[0], max: LIMITS.gap[1], key: f.id + '.gap' })));
      const armed = slot && slot.id === f.id && slot.rip;
      grid.push(el('span', { className: 'k' }, t('sheet.ui.round_rip')), el('span', { className: 'v pc-slot' }, host.btn(armed ? t('sheet.ui.picking') : t('sheet.ui.round_rip_pick'), () => {
        slot = armed ? null : { id: f.id, rip: true };
        host.status(slot ? t('sheet.ui.round_rip_click') + ' ' + t('sheet.ui.esc_cancels') : '', !!slot);
        host.renderProps(); if (slot) host.focusStage();
      }, armed ? 'pc-btn btn-plot btn-xs-cc is-primary' : 'pc-btn btn-line btn-xs-cc', { dataset: { sheetSlot: 'rip' } })));
    }
    done();
    if (info) out.push(el('p', { className: 'pc-props-sub', dataset: { sheetRound: info.kind } }, info.kind === 'cone'
      ? t('sheet.ui.round_cone', { t: fmt(info.t), r1: fmt(info.r1), r2: fmt(info.r2), a: fmt(info.sector) })
      : t('sheet.ui.round_tube', { t: fmt(info.t), w: fmt(info.width), l: fmt(info.length) })));
    out.push(tableBlock(f), flatBlock());
  }

  function onPick(h) {
    if (!slot) return false;
    const f = P.featureById(host.part, slot.id);
    if (slot.punch) { if (f?.type !== 'sheetform') { slot = null; return false; } return pickPunch(f, h); }
    if (slot.formBend) { if (f?.type !== 'sheetform') { slot = null; return false; } return pickFormBend(f, h); }
    if (slot.gusset) { if (f?.type !== 'sheetgusset') { slot = null; return false; } return pickGusset(f, h); }
    if (slot.bend) { if (f?.type !== 'sheetconvert') { slot = null; return false; } return pickBend(f, h); }
    if (slot.rip) {
      if (f?.type !== 'sheetconvert') { slot = null; return false; }
      if (h?.kind !== 'face' || !h.point) { host.status(t('sheet.ui.round_rip_click') + ' ' + t('sheet.ui.esc_cancels'), true); return true; }
      slot = null;
      set(f, t('sheet.ui.undo.side'), (g) => { g.rip = [...h.point].map((v) => +v.toFixed(6)); });
      host.status('');
      return true;
    }
    if (slot.point) { if (f?.type !== 'sheetflange') { slot = null; return false; } return pickPoint(f, h); }
    if (slot.axis) { if (f?.type !== 'sheetroll') { slot = null; return false; } return pickAxis(f, h); }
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
    if (PAIR.has(f.type)) {   // 0.14 MW.277: two edges, one after the other; both are written together (one undo step)
      const ref = edgeRef(edge), first = slot.first || f.edges[0];
      if (!first) { slot.first = ref; host.status(t(f.type === 'sheetjoin' ? 'sheet.join.pick_second' : 'sheet.seam.pick_second', { name: f.name }), true); host.renderProps(); return true; }
      slot = null;
      set(f, t('sheet.ui.undo.edge'), (g) => { g.edges = [first, ref]; });
      host.status(t('sheet.ui.edge_set', { name: f.name }));
      return true;
    }
    slot = null;
    set(f, t('sheet.ui.undo.edge'), (g) => { g.edge = edgeRef(edge); if (g.type === 'sheetrip') g.sketch = null; if (g.type === 'sheetroll') joinRoll(g); });
    host.status(t('sheet.ui.edge_set', { name: f.name }));
    return true;
  }

  // ---------------------------------------------------------------- 0.16 MW.1430: contour roll
  /** A roll joined to an edge keeps no sheet of its own and no axis; its profile is the edge's end face until a sketch is chosen. */
  function joinRoll(g) { delete g.t; delete g.r; delete g.k; delete g.table; g.axis = null; g.sketch = null; }
  function pickAxis(f, h) {
    const edge = h && h.kind === 'edge' && h.edge !== undefined && host.regen?.edges ? host.regen.edges[h.edge] : null;
    if (!edge || edge.type !== 'line') { host.status(t('sheet.ui.pick_straight') + ' ' + t('sheet.ui.esc_cancels'), true); return true; }
    slot = null;
    set(f, t('sheet.roll.undo'), (g) => { g.axis = { kind: 'edge', edge: edgeRef(edge) }; });
    host.status('');
    return true;
  }
  // ---------------------------------------------------------------- 0.16 MW.1431: lofted sheet
  const profileSketch = (g) => g.sketch.entities.some((e) => e.type !== 'point' && e.type !== 'text' && !e.construction);
  /** A sketch's chain in its own plane (for the panel: is it closed, where the seam lies), or null when it is not one chain. */
  function flatProfile(g) {
    try { return loftProfile(g.sketch, { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], n: [0, 0, 1] }, 0.1); } catch { return null; }
  }
  /** Profile A drawn small: a click puts the seam there (snapping to a corner or the middle of a side). */
  function seamPicker(f, profile) {
    const NS = 'http://www.w3.org/2000/svg';
    const total = profile.segs.reduce((q, g) => q + g.len, 0);
    const pts = Array.from({ length: 241 }, (_, i) => loftPointAt(profile, i / 240));
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys), size = Math.max(Math.max(...xs) - x0, Math.max(...ys) - y0, 1), pad = size * 0.06;
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `${x0 - pad} ${-(y0 + size) - pad} ${size + 2 * pad} ${size + 2 * pad}`);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', t('sheet.loft.seam_picker'));
    svg.setAttribute('class', 'pc-loft-seam');
    svg.style.cssText = 'width:100%;max-width:220px;height:auto;cursor:crosshair;display:block;margin:0 auto';
    svg.dataset.loftSeamPicker = '1';
    const add = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); svg.append(n); return n; };
    add('polyline', { points: pts.map((p) => `${p[0]},${-p[1]}`).join(' '), fill: 'none', stroke: 'currentColor', 'stroke-width': size / 120 });
    const at = loftPointAt(profile, f.seam?.at ?? 0);
    add('circle', { cx: at[0], cy: -at[1], r: size / 30, fill: '#e8590c' });
    const snaps = [];
    let run = 0;
    for (const g of profile.segs) { snaps.push(run / total); if (profile.segs.length > 1) snaps.push((run + g.len / 2) / total); run += g.len; }
    svg.addEventListener('click', (ev) => {
      const m = svg.getScreenCTM();
      if (!m) return;
      const q = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(m.inverse()), p = [q.x, -q.y, 0];
      let share = loftShareOf(profile, p);
      const near = snaps.find((s) => { const a = loftPointAt(profile, s); return Math.hypot(a[0] - p[0], a[1] - p[1]) < size / 20; });
      if (near !== undefined) share = near;
      set(f, t('sheet.loft.undo'), (g) => { g.seam = { at: +share.toFixed(6), gap: g.seam?.gap ?? 1 }; });
    });
    return svg;
  }
  function loftRows(f, grid, out, done) {
    const part = host.part, before = part.features.slice(0, P.indexOf(part, f.id));
    const change = (fn) => set(f, t('sheet.loft.undo'), fn);
    const field = (key, label, lim) => grid.push(...host.field(label, host.numInput(f[key], (v) => change((g) => { g[key] = v; }), { min: lim[0], max: lim[1], ...(key === 'reliefWidth' ? {} : { key: f.id + '.' + key }) })));
    const sketches = before.filter((g) => g.type === 'sketch' && profileSketch(g)).map((g) => [g.id, g.name]);
    for (const [key, label] of [['a', t('sheet.loft.profile_a')], ['b', t('sheet.loft.profile_b')]]) {
      const s = host.selectInput(sketches, f[key] || '', (v) => change((g) => { g[key] = v; }));
      s.dataset.loftField = key;
      grid.push(...host.field(label, s));
    }
    field('tol', t('sheet.loft.tol_label'), LIMITS.tol);
    const output = host.selectInput(LOFT_OUTPUTS.map((k) => [k, t('sheet.loft.output.' + k)]), f.output, (v) => change((g) => { g.output = v; }));
    output.dataset.loftField = 'output';
    grid.push(...host.field(t('sheet.loft.output'), output));
    const sk = P.featureById(part, f.a), profile = sk ? flatProfile(sk) : null, closed = !!profile?.closed;
    if (closed) {
      grid.push(...host.field(t('sheet.loft.seam_at'), host.numInput(+((f.seam?.at ?? 0) * 100).toFixed(3), (v) => change((g) => { g.seam = { at: v / 100, gap: g.seam?.gap ?? 1 }; }), { min: 0, max: 100 })));
      grid.push(...host.field(t('sheet.loft.seam_gap'), host.numInput(f.seam?.gap ?? 0, (v) => change((g) => { g.seam = { at: g.seam?.at ?? 0, gap: v }; }), { min: LIMITS.seamGap[0], max: LIMITS.seamGap[1] })));
      grid.push(host.check(t('sheet.loft.start_auto'), typeof f.startB !== 'number', (v) => change((g) => { if (v) delete g.startB; else g.startB = 0; })));
      if (typeof f.startB === 'number') grid.push(...host.field(t('sheet.loft.start_b'), host.numInput(+(f.startB * 100).toFixed(3), (v) => change((g) => { g.startB = v / 100; }), { min: 0, max: 100 })));
    } else {
      for (const [key, label] of [['startA', t('sheet.loft.start_a_end')], ['startB', t('sheet.loft.start_b_end')]]) grid.push(host.check(label, f[key] >= 0.5, (v) => change((g) => { if (v) g[key] = 1; else delete g[key]; })));
    }
    grid.push(host.check(t('sheet.loft.flip_b'), f.flipB, (v) => change((g) => { g.flipB = v; })));
    grid.push(host.check(t('sheet.loft.reverse'), f.reverse, (v) => change((g) => { g.reverse = v; })));
    field('t', t('sheet.ui.thickness'), LIMITS.t);
    field('r', t('sheet.ui.radius'), LIMITS.r);
    field('k', t('sheet.ui.k'), LIMITS.k);
    if (f.output === 'bends') field('reliefWidth', t('sheet.loft.relief'), LIMITS.t);
    done();
    if (closed) out.push(el('p', { className: 'pc-props-sub' }, t('sheet.loft.seam_picker')), seamPicker(f, profile));
    const info = host.regen?.results.get(f.id)?.info?.loft;
    if (info) out.push(el('p', { className: 'pc-props-sub', dataset: { loftInfo: `${info.bends}` } }, f.output === 'formed' ? t('sheet.loft.info_formed', { n: info.chords }) : t('sheet.loft.info', { bends: info.bends, strips: info.chords, reliefs: info.reliefs })));
    out.push(el('p', { className: 'pc-props-sub' }, t(f.output === 'formed' ? 'sheet.loft.note_formed' : 'sheet.loft.note')), rulesBlock(f), tableBlock(f), flatBlock());
  }

  function rollRows(f, grid, out, done) {
    const part = host.part, at = P.indexOf(part, f.id), before = part.features.slice(0, at), sheet = sheetOf(part, at);
    const change = (fn) => set(f, t('sheet.roll.undo'), fn);
    const field = (key, label, lim) => grid.push(...host.field(label, host.numInput(f[key], (v) => change((g) => { g[key] = v; }), { min: lim[0], max: lim[1], key: f.id + '.' + key })));
    const select = (label, list, value, fn, id) => { const s = host.selectInput(list, value, fn); s.dataset.rollField = id; grid.push(...host.field(label, s)); };
    const box = (key, label) => grid.push(host.check(label, f[key], (v) => change((g) => { g[key] = v; })));
    const sketches = before.filter((g) => g.type === 'sketch' && g.sketch.entities.some((e) => (e.type === 'line' || e.type === 'arc') && !e.construction)).map((g) => [g.id, g.name]);
    const joinedNow = !!f.edge || (!f.sketch && !!sheet) || (slot?.id === f.id && !slot.axis);
    if (sheet) {
      select(t('sheet.roll.start'), [['alone', t('sheet.roll.start.alone')], ['edge', t('sheet.roll.start.edge')]], joinedNow ? 'edge' : 'alone', (v) => {
        if (v === 'edge') { change(joinRoll); arm(P.featureById(host.part, f.id)); return; }
        slot = null;
        change((g) => { g.edge = null; g.sketch = sketches.length ? sketches[sketches.length - 1][0] : null; });
      }, 'start');
    }
    if (joinedNow) {
      const picking = slot && slot.id === f.id && !slot.axis;
      grid.push(el('span', { className: 'k' }, t('sheet.ui.edge')), el('span', { className: 'v pc-slot' },
        el('span', {}, f.edge ? t('sheet.ui.edge_between', { a: host.faceWords(f.edge.faces[0]), b: host.faceWords(f.edge.faces[1]) }) : t('sheet.ui.none')),
        host.btn(picking ? t('sheet.ui.picking') : t('sheet.ui.pick'), () => arm(f), picking ? 'pc-btn btn-plot btn-xs-cc is-primary' : 'pc-btn btn-line btn-xs-cc', { dataset: { sheetSlot: 'edge' } })));
      select(t('sheet.roll.profile'), [['', t('sheet.roll.profile_edge')], ...sketches], f.sketch || '', (v) => change((g) => { g.sketch = v || null; }), 'profile');
      field('radius', t('sheet.roll.radius'), LIMITS.rollRadius);
    } else {
      select(t('sheet.roll.profile'), sketches.length ? sketches : [['', t('sheet.ui.none')]], f.sketch || '', (v) => change((g) => { g.sketch = v || null; }), 'profile');
      const sk = f.sketch ? P.featureById(part, f.sketch) : null;
      const centers = (sk?.sketch.entities || []).filter((e) => e.type === 'line' && e.construction);
      const axes = [['', t('sheet.roll.axis_center')], ...(centers.length > 1 ? centers.map((e, i) => ['line|' + e.id, t('sheet.roll.axis_line', { n: i + 1 })]) : []),
        ...before.filter((g) => g.type === 'axis').map((g) => ['ref|' + g.id, t('sheet.roll.axis_ref', { name: g.name })]), ['edge', t('sheet.roll.axis_edge')]];
      const cur = !f.axis ? '' : f.axis.kind === 'line' ? 'line|' + f.axis.entity : f.axis.kind === 'ref' ? 'ref|' + f.axis.feature : 'edge';
      if (!axes.some(([k]) => k === cur)) axes.push([cur, t('sheet.roll.axis')]);
      select(t('sheet.roll.axis'), axes, slot?.id === f.id && slot.axis ? 'edge' : cur, (v) => {
        if (v === 'edge') { slot = { id: f.id, axis: true }; host.status(t('sheet.ui.pick_straight') + ' ' + t('sheet.ui.esc_cancels'), true); host.renderProps(); host.showRefs(); host.focusStage(); return; }
        slot = null;
        change((g) => { g.axis = !v ? null : v.startsWith('line|') ? { kind: 'line', sketch: g.sketch, entity: v.slice(5) } : { kind: 'ref', feature: v.slice(4) }; });
      }, 'axis');
    }
    field('angle', t('sheet.roll.angle'), LIMITS.rollAngle);
    if (f.angle >= 360) field('gap', t('sheet.roll.gap'), LIMITS.rollGap);
    if (f.t !== undefined && !f.edge) {   // the first sheet feature of a part: the sheet's own numbers
      field('t', t('sheet.ui.thickness'), LIMITS.t);
      field('r', t('sheet.ui.radius'), LIMITS.r);
      field('k', t('sheet.ui.k'), LIMITS.k);
    }
    const info = host.regen?.results.get(f.id)?.info?.roll;
    if (info?.kind === 'rect') {   // corners or arcs: how long it is unrolled
      select(t('sheet.roll.unroll'), ROLL_UNROLL.map((k) => [k, t('sheet.roll.unroll.' + k)]), f.unroll, (v) => change((g) => {
        if (v === 'radius') g.unrollR = +info.radius.toFixed(4);
        if (v === 'length') g.unrollL = +info.unrolled.toFixed(4);
        g.unroll = v;
      }), 'unroll');
      if (f.unroll === 'radius') field('unrollR', t('sheet.roll.unroll_r'), LIMITS.rollRadius);
      if (f.unroll === 'length') field('unrollL', t('sheet.roll.unroll_l'), LIMITS.length);
    }
    box('reverse', t('sheet.roll.reverse'));
    if (joinedNow) grid.push(host.check(t('sheet.roll.flip_side'), f.flip, (v) => change((g) => { g.flip = v; })));
    else box('flip', t('sheet.roll.flip_turn'));
    if (joinedNow && !f.sketch) {
      for (const i of [0, 1]) grid.push(...host.field(t(i ? 'sheet.ui.offset_end' : 'sheet.ui.offset_start'), host.numInput(f.offsets[i], (v) => change((g) => { g.offsets = i ? [g.offsets[0], v] : [v, g.offsets[1]]; }), { min: LIMITS.offset[0], max: LIMITS.offset[1] })));
      select(t('sheet.ui.relief'), ['rect', 'none'].map((k) => [k, t('sheet.ui.relief.' + k)]), f.relief, (v) => change((g) => { g.relief = v; }), 'relief');
      if (f.relief === 'rect') field('reliefWidth', t('sheet.ui.relief_width'), LIMITS.t);
    }
    if (info) {
      const fact = (key, label, text) => grid.push(el('span', { className: 'k' }, label), el('span', { className: 'v', dataset: { rollFact: key } }, text));
      if (info.unrolled !== null) fact('length', t('sheet.roll.fact_length'), t('sheet.seg.mm', { v: fmt(info.unrolled) }));
      if (info.kind === 'rect') { fact('developed', t('sheet.roll.fact_developed'), t('sheet.seg.mm', { v: fmt(info.developed) })); fact('stretch', t('sheet.roll.fact_stretch'), t('sheet.roll.fact_stretch_v', { stretch: fmt(info.stretch), shrink: fmt(info.shrink) })); }
    }
    done();
    out.push(el('p', { className: 'pc-props-sub' }, t(joinedNow ? 'sheet.roll.note_joined' : 'sheet.roll.note')));
    if (f.t !== undefined && !f.edge) out.push(rulesBlock(f), tableBlock(f));
    else if (!sheet) out.push(el('p', { className: 'pc-props-sub' }, t('sheet.err.no_base')));
    out.push(flatBlock());
  }

  function cancel() { if (!slot) return false; slot = null; host.status(''); host.renderProps(); host.showRefs(); return true; }

  // ---------------------------------------------------------------- 0.15: a flange in segments
  const edgeLens = new Map();   // feature id → the edge's length at its last good build (kept while a segment is wrong)
  function edgeLen(f) {
    const v = host.regen?.results.get(f.id)?.info?.edgeLen;
    if (v > 0) edgeLens.set(f.id, v);
    return edgeLens.get(f.id) || (f.edge ? Math.max(0, ...(f.segments || []).map((x) => x.start + x.width)) : 0);
  }
  function split(f, on) {
    if (!on) { set(f, t('sheet.seg.undo'), (g) => { delete g.segments; }); return; }
    const len = edgeLen(f);
    if (!(len > 0)) { host.status(t('sheet.seg.need_edge'), true); host.renderProps(); return; }
    wantPoint.delete(f.id);
    if (slot?.point) slot = null;
    set(f, t('sheet.seg.undo'), (g) => {
      g.segments = [{ start: g.offsets[0], width: +Math.min(len / 4, Math.max(1, len - g.offsets[0] - g.offsets[1])).toFixed(3), length: g.length, angle: g.angle }];
      g.offsets = [0, 0];
      delete g.upTo; delete g.upOffset;
    });
  }
  function addSegment(f) {
    const len = edgeLen(f), last = f.segments[f.segments.length - 1];
    const next = f.segments.length < SEGMENTS_MAX && freeSegment(f.segments, len, Math.max(2 * f.reliefWidth, 2), last.length, last.angle);
    if (!next) { host.status(t('sheet.seg.no_room'), true); return; }
    set(f, t('sheet.seg.undo'), (g) => { g.segments = [...g.segments, next]; });
  }
  /** The rows of each segment: where it starts along the edge, how wide it is, its leg and its angle. */
  function segmentRows(f, grid) {
    const len = edgeLen(f);
    if (len > 0) grid.push(el('span', { className: 'k' }, t('sheet.seg.edge_length')), el('span', { className: 'v', dataset: { sheetEdgeLen: '1' } }, t('sheet.seg.mm', { v: fmt(len) })));
    f.segments.forEach((sg, i) => {
      grid.push(el('span', { className: 'k', dataset: { sheetSegment: String(i + 1) } }, t('sheet.seg.n', { n: i + 1 })), el('span', { className: 'v' },
        el('button', { type: 'button', className: 'pc-btn btn-icon-cc', disabled: f.segments.length < 2, dataset: { segRemove: String(i + 1) }, title: t('sheet.seg.remove', { n: i + 1 }), 'aria-label': t('sheet.seg.remove', { n: i + 1 }),
          onclick: () => set(f, t('sheet.seg.undo'), (g) => { g.segments = g.segments.filter((_, j) => j !== i); }) }, el('i', { className: 'bi bi-x', 'aria-hidden': 'true' }))));
      for (const [key, label, [min, max]] of [['start', 'sheet.seg.start', LIMITS.offset], ['width', 'sheet.seg.width', LIMITS.length], ['length', 'sheet.ui.length', LIMITS.length], ['angle', 'sheet.ui.angle', LIMITS.angle]]) {
        const input = host.numInput(sg[key], (v) => set(f, t('sheet.seg.undo'), (g) => { g.segments = g.segments.map((x, j) => (j === i ? { ...x, [key]: v } : x)); }), { min, max, kind: key === 'angle' ? 'angle' : 'length' });
        input.dataset.seg = `${i + 1}.${key}`;
        grid.push(...host.field(t(label), input));
      }
    });
    grid.push(el('span', { className: 'k' }, ''), el('span', { className: 'v' }, host.btn(t('sheet.seg.add'), () => addSegment(f), 'pc-btn btn-line btn-xs-cc', { dataset: { segAdd: '1' } })));
  }

  // ---------------------------------------------------------------- a flange whose outline and holes come from a sketch
  /** A new sketch holding the present rectangle and the fixed reference lines, put before the flange; then it opens. */
  function makeOutline(f) {
    const len = edgeLen(f);
    if (!(len > 0)) { host.status(t('sheet.seg.need_edge'), true); return; }
    let [o0, o1] = f.offsets;
    if (!(len - o0 - o1 > 1e-6)) { o0 = 0; o1 = 0; }
    const height = host.regen?.results.get(f.id)?.info?.lengthUsed ?? f.length;
    const id = host.commit(t('sheet.prof.undo'), () => {
      const part = host.part, g = P.featureById(part, f.id), sk = newSketch();
      outlineRectangle(sk, o0, len - o0 - o1, height, len);
      const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk, name: t('sheet.prof.sketch_name', { name: g.name }) });
      P.moveFeature(part, s.id, P.indexOf(part, g.id));
      g.profile = s.id;
      return s.id;
    });
    host.editSketch(id);
    host.status(t('sheet.prof.new_status'));
  }
  /** Outline: the rectangle, or one of the sketches that stands (or can stand) before the flange; and the sketch's button. */
  function outlineRows(f, grid) {
    const part = host.part, at = P.indexOf(part, f.id);
    const list = part.features.filter((g, i) => g.type === 'sketch' && (i < at || g.id === f.profile || P.canMove(part, g.id, at).ok)).map((g) => [g.id, g.name]);
    const pick = host.selectInput([['', t('sheet.prof.rect')], ...list], f.profile || '', (v) => set(f, t('sheet.prof.undo'), (g) => {
      if (!v) { delete g.profile; return; }
      const now = host.part, to = P.indexOf(now, g.id);
      if (P.indexOf(now, v) > to) P.moveFeature(now, v, to);   // a sketch drawn after the flange goes before it
      g.profile = v;
    }));
    pick.dataset.sheetOutline = '1';
    Object.assign(pick.style, { minWidth: '0', maxWidth: '100%' });
    grid.push(...host.field(t('sheet.prof.outline'), pick));
    grid.push(el('span', { className: 'k' }, ''), el('span', { className: 'v' }, f.profile
      ? host.btn(t('sheet.prof.edit'), () => host.editSketch(f.profile), 'pc-btn btn-line btn-xs-cc', { dataset: { sheetOutlineEdit: '1' } })
      : host.btn(t('sheet.prof.new'), () => makeOutline(f), 'pc-btn btn-line btn-xs-cc', { dataset: { sheetOutlineNew: '1' } })));
  }

  // ---------------------------------------------------------------- 0.16: one flange's own unfold figure
  const anglesDiffer = (f) => !!f.segments && f.segments.some((s) => Math.abs(s.angle - f.segments[0].angle) > 1e-9);
  function setUnfold(f, mode) {
    if (mode === 'allowance' && anglesDiffer(f)) { host.status(t('sheet.ownbend.err.angles'), true); host.renderProps(); return; }
    const part = host.part, sheet = sheetOf(part, P.indexOf(part, f.id));
    set(f, t('sheet.ownbend.undo'), (g) => {
      // equations on a figure that goes away go with it (the same undo step)
      const links = host.part.params?.links;
      if (links) host.part.params.links = links.filter((l) => !(mode !== 'k' && l.target === g.id + '.ownK') && !(mode !== 'allowance' && l.target === g.id + '.ownBa'));
      if (mode !== 'k') delete g.ownK;
      if (mode !== 'allowance') delete g.ownBa;
      if (mode === 'sheet') { delete g.unfold; return; }
      g.unfold = mode;
      // the figure starts where the bend is now, so choosing changes (next to) nothing until it is typed over
      if (mode === 'k') g.ownK = sheet?.k ?? 0.44;
      else {
        const theta = (g.segments ? g.segments[0].angle : g.angle) * Math.PI / 180;
        g.ownBa = +(sheet ? bendOf(sheet, theta, sheet.r ?? 0).ba : theta).toFixed(4);
      }
    });
  }
  function ownBendRows(f, grid) {
    grid.push(...host.field(t('sheet.ownbend.label'), host.selectInput(['sheet', 'k', 'allowance'].map((k) => [k, t('sheet.ownbend.' + k)]), f.unfold || 'sheet', (v) => setUnfold(f, v))));
    if (f.unfold === 'k') grid.push(...host.field(t('sheet.ownbend.k_field'), host.numInput(f.ownK, (v) => set(f, t('sheet.ownbend.undo'), (g) => { g.ownK = v; }), { min: LIMITS.k[0], max: LIMITS.k[1], kind: 'number', key: f.id + '.ownK' })));
    if (f.unfold === 'allowance') grid.push(...host.field(t('sheet.ownbend.ba_field'), host.numInput(f.ownBa, (v) => set(f, t('sheet.ownbend.undo'), (g) => { g.ownBa = v; }), { min: LIMITS.ownBa[0], max: LIMITS.ownBa[1], key: f.id + '.ownBa' })));
  }

  // ---------------------------------------------------------------- the flat pattern (P17)
  let flat = null;   // { regen, result } | { regen, error } | { regen, busy }
  const fmt = (v) => String(+v.toFixed(3));
  const bendWords = (b) => t(b.up ? 'sheet.flat.bend_up' : 'sheet.flat.bend_down', { name: b.name, angle: fmt(b.angle), r: fmt(b.r) })
    + (b.ba === undefined ? '' : ' ' + (b.deduction === null || b.deduction === undefined ? t('sheet.flat.bend_ba', { ba: fmt(b.ba) }) : t('sheet.flat.bend_ba_bd', { ba: fmt(b.ba), bd: fmt(b.deduction) })))
    + (b.from === 'own-k' ? ' ' + t('sheet.flat.own_k', { k: String(+b.ownK.toFixed(4)) }) : b.from === 'own-ba' ? ' ' + t('sheet.flat.own_ba') : '');
  // 0.14 MW.399: the bend order is kept on the feature that starts the sheet; it changes no geometry, so a flat made before a
  // change of the order (or its undo or redo) is still the flat: the key is the part without its bend order.
  const startOf = () => host.part.features.find((f) => startsSheet(f) && !f.suppressed) || null;
  const geoKey = () => JSON.stringify([host.part.features, host.part.params, host.part.configs, host.part.activeConfig], (k, v) => (k === 'bendOrder' ? undefined : v));
  const numbered = (fl) => orderBends(fl.bends, startOf()?.bendOrder);
  const dirWords = { up: t('sheet.flat.dir_up'), down: t('sheet.flat.dir_down') };
  const noteOf = (b) => b.roll ? t('sheet.roll.mark', { r: fmt(b.r) }) : t((b.up ? 'sheet.flat.note_up' : 'sheet.flat.note_down') + (b.no ? '_n' : ''), { no: b.no, angle: fmt(b.angle), r: fmt(b.r) });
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
    for (const s of fl.slits || []) g.append(mk('line', { x1: s.a[0], y1: s.a[1], x2: s.b[0], y2: s.b[1], class: 'pc-flat-cut', 'data-slit': '1' }));
    const tag = (b, x, y) => {   // the bend's number in a small circle, turned upright (the group is flipped)
      const rr = 0.045 * Math.max(w, h), c = mk('g', { transform: `translate(${x} ${y}) scale(1,-1)`, class: 'pc-flat-no', 'data-bend-no': b.no });
      c.append(mk('circle', { cx: 0, cy: 0, r: rr, class: 'pc-flat-no-c' }));
      const tx = mk('text', { x: 0, y: 0, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': rr * 1.3, class: 'pc-flat-no-t', stroke: 'none' });
      tx.textContent = String(b.no);
      c.append(tx);
      g.append(c);
    };
    for (const fm of fl.forms || []) {   // 0.15: formed shapes: the footprint (thin) and a cross at its centre
      const [cx, cy] = fm.centre, k = 0.25 * Math.max(0.5, Math.min(8, fm.circle ? fm.circle.r : 4));
      g.append(fm.circle ? mk('circle', { cx: cx, cy: cy, r: fm.circle.r, class: 'pc-flat-form', 'data-form': fm.kind }) : mk('polygon', { points: fm.outline.map((p) => p.join(',')).join(' '), class: 'pc-flat-form', 'data-form': fm.kind }));
      if (fm.kind !== 'gusset') g.append(mk('path', { d: `M${cx - k} ${cy}L${cx + k} ${cy}M${cx} ${cy - k}L${cx} ${cy + k}`, class: 'pc-flat-form', 'data-form-centre': '1' }));
      for (const [a, b] of fm.marks || []) g.append(mk('path', { d: `M${a[0]} ${a[1]}L${b[0]} ${b[1]}`, class: 'pc-flat-form', 'data-form-mark': '1' }));   // 0.16: tab places, a hinge
    }
    for (const m of fl.rollMarks || []) {   // MW.1430: where rolling starts and ends, with its radius
      g.append(mk('line', { x1: m.a[0], y1: m.a[1], x2: m.b[0], y2: m.b[1], class: 'pc-flat-bend', 'data-roll-mark': '1' }));
      const tx = mk('text', { x: (m.a[0] + m.b[0]) / 2, y: -(m.a[1] + m.b[1]) / 2, transform: 'scale(1,-1)', 'text-anchor': 'middle', 'font-size': 0.035 * Math.max(w, h), class: 'pc-flat-no-t', stroke: 'none' });
      tx.textContent = noteOf(m);
      g.append(tx);
    }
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
      const rows = [[t('sheet.flat.size'), t('sheet.flat.size_v', { w: fmt(w), h: fmt(h) })], [t('sheet.flat.area'), t('sheet.flat.area_v', { a: fmt(fl.area) })], [t('sheet.flat.bends'), String(fl.bends.length)], ...(fl.forms?.length ? [[t('sheet.form.title_n', { n: fl.forms.length }), fl.forms.map((x) => x.name).join(', ')]] : [])];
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
      // MW.1690: beads are bodies of their own and never part of the blank
      if (host.part.features.some((g) => g.type === 'weld' && !g.suppressed && regen.results?.get(g.id)?.weld?.beads)) kids.push(el('p', { className: 'pc-props-sub', dataset: { sheetWeldNote: '1' } }, wa('mw1690.flat')));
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

  // ---------------------------------------------------------------- your sheet rules (0.17 ORS4.30)
  const ruleDraft = new Map();   // feature id → { name, material, relief, reliefWidth } while it is being typed
  function rulesBlock(f) {
    const store = window.localStorage, rules = loadRules(store, cleanTable), tag = f.rule || null;
    const thick = f.type === 'sheetbase' || (f.type === 'sheetroll' && f.t !== undefined) ? f.t : host.regen?.results.get(f.id)?.info?.sheet?.t;
    const d = ruleDraft.get(f.id) || { name: tag?.name || '', material: tag?.material || '', relief: tag?.relief || 'rect', reliefWidth: tag?.reliefWidth || 2 };
    const note = (key, value) => ruleDraft.set(f.id, { ...(ruleDraft.get(f.id) || d), [key]: value });
    const text = (key, max) => { const i = el('input', { type: 'text', className: 'pc-input', value: d[key], maxLength: max, dataset: { sheetRule: key } }); i.addEventListener('input', () => note(key, i.value)); return i; };
    const pick = host.selectInput([['', t('sheet.rules.choose')], ...rules.map((r) => [r.name, t('sheet.rules.entry', { name: r.name, t: fmt(r.t), r: fmt(r.r), material: r.material || t('sheet.ui.none') })])], rules.some((r) => r.name === tag?.name) ? tag.name : '', (name) => {
      const rule = rules.find((r) => r.name === name);
      if (!rule) return;
      ruleDraft.delete(f.id);
      set(f, t('sheet.rules.undo'), (g) => applyRule(g, rule));
      host.status(f.type === 'sheetconvert' && Number.isFinite(thick) && Math.abs(thick - rule.t) > 1e-3 ? t('sheet.rules.thickness_differs', { rule: fmt(rule.t), solid: fmt(thick) }) : t('sheet.rules.applied', { name: rule.name }));
    });
    pick.dataset.sheetRulePick = '1';
    const width = el('input', { type: 'number', className: 'pc-input', value: d.reliefWidth, min: 0.01, max: 100, step: 'any', dataset: { sheetRule: 'reliefWidth' } });
    width.addEventListener('input', () => note('reliefWidth', Number(width.value)));
    const save = () => {
      const now = ruleDraft.get(f.id) || d;
      if (!now.name.trim()) { host.status(t('sheet.rules.need_name')); return; }
      const res = saveRule(store, ruleFrom(f, thick, now), cleanTable);
      if (!res.ok) { host.status(t('sheet.rules.err.' + res.why)); return; }
      ruleDraft.delete(f.id);
      const saved = res.list.find((r) => r.name === now.name.trim().replace(/\s+/g, ' '));
      if (saved) set(f, t('sheet.rules.undo'), (g) => applyRule(g, saved));
      host.status(t('sheet.rules.saved', { name: now.name.trim() }));
      host.renderProps();
    };
    const drop = () => { removeRule(store, tag.name, cleanTable); host.status(t('sheet.rules.removed', { name: tag.name })); host.renderProps(); };
    const grid = el('div', { className: 'pc-props' },
      ...host.field(t('sheet.rules.pick'), pick),
      ...host.field(t('sheet.rules.name'), text('name', MAX_NAME)),
      ...host.field(t('sheet.rules.material'), text('material', MAX_NAME)),
      ...host.field(t('sheet.rules.relief'), host.selectInput(RELIEFS.map((k) => [k, t('sheet.ui.relief.' + k)]), d.relief, (v) => note('relief', v))),
      ...host.field(t('sheet.rules.relief_size'), width));
    return el('details', { className: 'pc-block', open: !!(tag || ruleDraft.has(f.id)), dataset: { sheetRulesBlock: '1' } },
      el('summary', { className: 'pc-props-sub' }, tag ? t('sheet.rules.title_of', { name: tag.name }) : t('sheet.rules.title')),
      el('p', { className: 'pc-props-sub' }, t('sheet.rules.note')), grid,
      el('div', { className: 'pc-actions' }, host.btn(t('sheet.rules.save'), save, 'pc-btn btn-line btn-xs-cc', { dataset: { sheetRuleSave: '1' } }),
        rules.some((r) => r.name === tag?.name) ? host.btn(t('sheet.rules.delete'), drop, 'pc-btn btn-line btn-danger btn-xs-cc', { dataset: { sheetRuleDelete: '1' } }) : null));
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
      out.push(el('p', { className: 'pc-props-sub' }, t('sheet.ui.base_note')), rulesBlock(f), tableBlock(f), flatBlock());
      return;
    }
    if (f.type === 'sheetflatcut') { cutRows(f, grid, out, done); return; }
    if (f.type === 'sheetprojcut') { projRows(f, grid, out, done); return; }
    if (f.type === 'sheetconvert' && f.round) { roundRows(f, grid, out, done); return; }
    if (f.type === 'sheetconvert') {
      grid.push(el('span', { className: 'k' }, t('sheet.ui.face')), el('span', { className: 'v' }, f.face ? host.faceWords(f.face.name) : t('sheet.ui.none')));
      grid.push(...num(f, 'r', t('sheet.ui.radius'), t('sheet.ui.undo.radius'), LIMITS.r));
      grid.push(...num(f, 'k', t('sheet.ui.k'), t('sheet.ui.undo.k'), LIMITS.k));
      // MW.896: a new inside radius for every bend of the solid (empty = what the solid has) and a radius for single bends
      const rebuild = f.bendR !== null && f.bendR !== undefined;
      grid.push(host.check(t('sheet.ui.bendr_on'), rebuild, (v) => set(f, t('sheet.ui.undo.bendr'), (g) => { g.bendR = v ? (g.r > 0 ? g.r : 2) : null; })));
      if (rebuild) grid.push(...num(f, 'bendR', t('sheet.ui.bendr'), t('sheet.ui.undo.bendr'), LIMITS.r));
      grid.push(el('span', { className: 'k' }, t('sheet.ui.bends')), el('span', { className: 'v pc-slot' },
        host.btn(slot && slot.id === f.id && slot.bend ? t('sheet.ui.picking') : t('sheet.ui.bend_add'), () => armBend(f), slot && slot.id === f.id && slot.bend ? 'pc-btn btn-plot btn-xs-cc is-primary' : 'pc-btn btn-line btn-xs-cc', { dataset: { sheetSlot: 'bend' } })));
      (f.bends || []).forEach((b, i) => {
        const words = b.at.faces ? t('sheet.ui.edge_between', { a: host.faceWords(b.at.faces[0]), b: host.faceWords(b.at.faces[1]) }) : host.faceWords(b.at.name);
        grid.push(...host.field(words, host.numInput(b.r, (v) => set(f, t('sheet.ui.undo.bends'), (g) => { g.bends = g.bends.map((x, j) => (j === i ? { ...x, r: v } : x)); }), { min: LIMITS.r[0], max: LIMITS.r[1] })));
        grid.push(el('span', { className: 'k' }), el('span', { className: 'v' }, host.btn(t('sheet.ui.bend_remove'), () => set(f, t('sheet.ui.undo.bends'), (g) => { g.bends = g.bends.filter((_, j) => j !== i); }), 'pc-btn btn-line btn-xs-cc', { dataset: { sheetBendRemove: String(i) } })));
      });
      done();
      const found = host.regen?.results.get(f.id)?.info?.sheet;
      if (found?.rebuilt) out.push(el('p', { className: 'pc-props-sub', dataset: { sheetRebuilt: '1' } }, t('sheet.ui.convert_rebuilt', { n: found.rebuilt, from: (found.from || []).map(fmt).join(', ') })));
      if (rebuild || (f.bends || []).length) out.push(el('p', { className: 'pc-props-sub' }, t('sheet.ui.bendr_note')));
      if (found) {
        // MW.628: tongues and collars are listed with the bends, and the hole each collar is pierced to before it is bent
        const words = found.tongues || found.collars ? t(found.collars ? 'sheet.ui.convert_found_holes' : 'sheet.ui.convert_found_more', { t: fmt(found.t), n: found.bends, tongues: found.tongues || 0, collars: found.collars || 0, d: (found.holes || []).map(fmt).join(', ') }) : t('sheet.ui.convert_found', { t: fmt(found.t), n: found.bends });
        out.push(el('p', { className: 'pc-props-sub', dataset: { sheetFound: '1' } }, words));
        if (found.radii?.length) out.push(el('p', { className: 'pc-props-sub', dataset: { sheetRadii: found.radii.join(' ') } }, t('sheet.ui.convert_radii', { list: found.radii.map(fmt).join(', ') })));
      }
      out.push(el('p', { className: 'pc-props-sub' }, t('sheet.ui.convert_note')), rulesBlock(f), tableBlock(f), flatBlock());
      return;
    }
    if (f.type === 'sheetroll') { rollRows(f, grid, out, done); return; }
    if (f.type === 'sheetloft') { loftRows(f, grid, out, done); return; }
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
      if (!f.segments) outlineRows(f, grid);
      if (!f.profile) grid.push(host.check(t('sheet.seg.split'), !!f.segments, (v) => split(f, v)));
      if (f.segments && !f.profile) segmentRows(f, grid);
      else {
        grid.push(...num(f, 'angle', t('sheet.ui.angle'), t('sheet.ui.undo.angle'), LIMITS.angle));
        if (!f.profile) lengthRows(f, grid);   // 0.14 MW.137 (with an outline the sketch sets the leg)
        edgeLen(f);
      }
      tick('flip', t('sheet.ui.flip'), t('sheet.ui.undo.flip'));
      if (!f.segments && !f.profile) offsets();
      ownBendRows(f, grid);
      choose('relief', t('sheet.ui.relief'), t('sheet.ui.undo.relief'), RELIEFS, 'sheet.ui.relief.');
      if (f.relief === 'rect') grid.push(...num(f, 'reliefWidth', t('sheet.ui.relief_width'), t('sheet.ui.undo.relief'), LIMITS.t));
      if (sheet?.type === 'sheetbase') note = f.segments ? t('sheet.seg.note') : t(f.relief === 'slit' ? 'sheet.ui.from_base_slit' : 'sheet.ui.from_base', { name: sheet.name, t: sheet.t, r: sheet.r, k: sheet.k });
      if (f.profile) note = [note && t('sheet.prof.from_base', { name: sheet.name, t: sheet.t, r: sheet.r, k: sheet.k }), t('sheet.prof.note')].filter(Boolean).join(' ');
      else if (f.upTo || wantPoint.has(f.id)) note = [note, t('sheet.upto.note')].filter(Boolean).join(' ');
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
      if (f.type === 'sheetbend') bumpRows(f, grid);
      tick('flip', t('sheet.line.flip'), t('sheet.ui.undo.flip'));
      tick('swap', t('sheet.line.swap'), t('sheet.line.undo_swap'));
      note = t(f.type === 'sheetjog' ? 'sheet.jog.note' : 'sheet.line.note');
    } else if (f.type === 'sheetcorner') {
      const list = part.features.slice(0, P.indexOf(part, f.id)).filter((g) => g.type === 'sheetflange').map((g) => [g.id, g.name]);
      for (const i of [0, 1]) grid.push(...host.field(t(i ? 'sheet.corner.second' : 'sheet.corner.first'), host.selectInput(list, f.flanges[i] || '', (v) => set(f, t('sheet.corner.undo'), (g) => { const a = [g.flanges[0] || v, g.flanges[1] || v]; a[i] = v; g.flanges = a; }))));
      choose('corner', t('sheet.corner.kind'), t('sheet.corner.undo'), CORNERS, 'sheet.corner.kind.');
      grid.push(...num(f, 'gap', t('sheet.ui.gap'), t('sheet.ui.undo.gap'), LIMITS.gap));
      note = t(f.corner === 'trim' ? 'sheet.corner.note_trim' : 'sheet.corner.note');
    } else if (f.type === 'sheetjoin') {   // 0.15 MW.484
      const picking = slot && slot.id === f.id;
      grid.push(el('span', { className: 'k' }, t('sheet.seam.walls')), el('span', { className: 'v pc-slot' }, el('span', {}, t('sheet.seam.walls_n', { n: picking && slot.first ? 1 : f.edges.length })),
        host.btn(picking ? t('sheet.ui.picking') : t('sheet.ui.pick'), () => arm(f), picking ? 'pc-btn btn-plot btn-xs-cc is-primary' : 'pc-btn btn-line btn-xs-cc', { dataset: { sheetSlot: 'edge' } })));
      ownRadius();
      const res = host.regen?.results.get(f.id), j = res?.info?.join;
      if (j) {
        const words = (c) => (Math.abs(c) < 5e-4 ? t('sheet.join.kept') : t(c > 0 ? 'sheet.join.extended' : 'sheet.join.trimmed', { len: fmt(Math.abs(c)) }));
        grid.push(el('span', { className: 'k' }, t('sheet.join.angle')), el('span', { className: 'v', dataset: { joinAngle: fmt(j.angle) } }, t('sheet.join.deg', { a: fmt(j.angle) })));
        j.changes.forEach((c, i) => grid.push(el('span', { className: 'k' }, t('sheet.join.wall_n', { n: i + 1 })), el('span', { className: 'v', dataset: { joinWall: String(i + 1) } }, words(c))));
      }
      note = t('sheet.join.note');
    } else if (f.type === 'sheetform') {   // 0.15
      sketchRow();
      const th = sheetOf(host.part, P.indexOf(host.part, f.id))?.t ?? 1;
      const NEW_KEYS = ['tabs', 'tabWidth', 'offset', 'outline', 'form', 'loops', 'lean', 'open', 'punch'];
      const NEWER = ['knockout', 'lance', 'flange', 'own', 'body'];
      const forms = allForms();
      const shapes = [...FORM_SHAPES.map((k) => [k, k === 'body' ? formWords('sheet.form.shape.body') : t('sheet.form.shape.' + k)]), ...forms.map((e) => ['form:' + e.name, t('sheet.form.own.from_form', { name: e.name })]),
        ...((f.shape === 'own' || f.shape === 'body') && f.form && !forms.some((e) => e.name === f.form) ? [['form:' + f.form, t('sheet.form.own.from_form', { name: f.form })]] : [])];
      grid.push(...host.field(t('sheet.form.shape'), host.selectInput(shapes, (f.shape === 'own' || f.shape === 'body') && f.form ? 'form:' + f.form : f.shape, (v) => set(f, t('sheet.form.undo_switch'), (g) => {
        if (v.startsWith('form:')) {   // a form of your own, placed as a shape
          const e = getForm(v.slice(5));
          if (!e) return;
          for (const k of NEW_KEYS) delete g[k];
          if (e.punch) { Object.assign(g, formDefaults('body', th), { form: e.name, punch: copyPunch(e.punch) }); return; }
          Object.assign(g, formDefaults('own', th), { shape: 'own', outline: null, form: e.name, loops: e.loops.map((l) => l.map((q) => [...q])), depth: e.depth, lean: e.lean, open: e.open });
        } else if (NEWER.includes(v) || NEWER.includes(g.shape)) {   // the shapes of 0.16 start from their own numbers; the four older shapes keep theirs as before
          for (const k of NEW_KEYS) delete g[k];
          Object.assign(g, formDefaults(v, th));
        } else g.shape = v;
      }))));
      const fnum = (key, label, lim) => grid.push(...num(f, key, t(label), t('sheet.form.undo'), lim));
      if (f.shape === 'dimple' || f.shape === 'emboss') {
        fnum('diameter', 'sheet.form.diameter', [0.1, 1000]); fnum('depth', 'sheet.form.depth', [0.01, 1000]);
        if (f.shape === 'emboss') fnum('top', 'sheet.form.top', [0, 1000]);
      } else if (f.shape === 'knockout') {
        fnum('diameter', 'sheet.form.diameter', [0.1, 1000]);
        grid.push(...host.field(t('sheet.form.tabs'), host.selectInput([1, 2, 3, 4, 5, 6].map((k) => [String(k), String(k)]), String(f.tabs), (v) => set(f, t('sheet.form.undo'), (g) => { g.tabs = +v; }))));
        fnum('tabWidth', 'sheet.form.tab_width', [0.1, 1000]); fnum('offset', 'sheet.form.offset', [0.01, 1000]);
      } else if (f.shape === 'lance') {
        fnum('length', 'sheet.ui.length', [0.1, 1000]); fnum('width', 'sheet.form.width', [0.1, 1000]); fnum('height', 'sheet.form.height', [0.01, 1000]); fnum('angle', 'sheet.form.angle', [-360, 360]);
      } else if (f.shape === 'flange') {
        fnum('diameter', 'sheet.form.hole_diameter', [0.1, 1000]); fnum('height', 'sheet.form.collar', [0.01, 1000]);
      } else if (f.shape === 'body') {
        bodyRows(f, grid);
        fnum('angle', 'sheet.form.angle', [-360, 360]);
      } else if (f.shape === 'own') {
        const sketches = host.part.features.slice(0, P.builtCount(host.part)).filter((g) => g.type === 'sketch' && g.id !== f.sketch && g.sketch.entities.some((e) => e.type !== 'point' && !e.construction));
        if (!f.form) grid.push(...host.field(t('sheet.form.own.outline'), host.selectInput([['', t('sheet.form.own.none')], ...sketches.map((g) => [g.id, t('sheet.form.own.from_sketch', { name: g.name })])], f.outline || '', (v) => set(f, t('sheet.form.undo'), (g) => { g.outline = v || null; g.loops = []; }))));
        fnum('depth', 'sheet.form.depth', [0.01, 1000]); fnum('lean', 'sheet.form.lean', [5, 60]); fnum('angle', 'sheet.form.angle', [-360, 360]);
        tick('open', t('sheet.form.open_top'), t('sheet.form.undo'));
        const saveBtn = host.btn(t('sheet.form.own.save'), async () => {
          let loops = f.loops;
          if (f.outline) { const sk = P.featureById(host.part, f.outline), pr = sk ? profile(sk.sketch, 64) : null; loops = pr && !pr.error && pr.loops.length === 1 ? [pr.loops[0].map((q) => [q[0], q[1]])] : []; }
          if (!loops?.length) { host.status(t(f.outline ? 'sheet.form.err.own_inner' : 'sheet.form.err.own_none')); return; }
          const said = await saveAsForm(host, { loops, depth: f.depth, lean: f.lean, open: f.open });
          if (said) { host.status(said); host.renderProps?.(); }
        }, 'pc-btn btn-line btn-xs-cc span', { title: t('sheet.form.own.save_title'), dataset: { formSave: '' } });
        grid.push(saveBtn);
      } else {
        fnum('length', 'sheet.ui.length', [0.1, 1000]); fnum('width', 'sheet.form.width', [0.1, 1000]); fnum('height', 'sheet.form.height', [0.01, 1000]); fnum('angle', 'sheet.form.angle', [-360, 360]);
      }
      placeRows(f, grid);
      if (f.shape === 'own' || f.shape === 'body') grid.push(host.btn(t('sheet.form.own.your'), () => openFormsWindow(host), 'pc-btn btn-line btn-xs-cc span', { dataset: { formYours: '' } }));
      tick('flip', t('sheet.form.flip'), t('sheet.form.undo'));
      const n = host.regen?.results.get(f.id)?.info?.forms;
      if (n) grid.push(el('span', { className: 'k' }, t('sheet.form.places', { n })), el('span', { className: 'v', dataset: { formPlaces: String(n) } }, '✓'));
      note = f.place === 'bend' ? formWords('sheet.form.bend.note') : f.shape === 'body' ? formWords('sheet.form.body.note') : f.shape === 'own' ? t('sheet.form.own.note') : NEWER.includes(f.shape) ? t('sheet.form.help_new') : t('sheet.form.help');
    } else if (f.type === 'sheetgusset') {   // 0.16: a gusset across a bend
      const picking = slot && slot.id === f.id;
      grid.push(el('span', { className: 'k' }, t('sheet.gusset.bend')), el('span', { className: 'v pc-slot' }, el('span', { dataset: { gussetBend: f.bend || '' } }, bendName(f) || t('sheet.gusset.bend_none')),
        host.btn(picking ? t('sheet.ui.picking') : t('sheet.gusset.pick'), () => armGusset(f), picking ? 'pc-btn btn-plot btn-xs-cc is-primary' : 'pc-btn btn-line btn-xs-cc', { dataset: { sheetSlot: 'bend' } })));
      choose('style', t('sheet.gusset.style'), t('sheet.gusset.undo'), GUSSET_STYLES, 'sheet.gusset.style.');
      const size = (key, label, lim) => grid.push(...num(f, key, t(label), t('sheet.gusset.undo'), lim));
      size('width', 'sheet.gusset.width', [0.1, 1000]); size('reach', 'sheet.gusset.reach', [0.1, 1000]);
      grid.push(...host.field(t('sheet.gusset.count'), host.numInput(f.count, (v) => set(f, t('sheet.gusset.undo'), (g) => { g.count = Math.min(GUSSET_MAX, Math.max(1, Math.round(v))); }), { key: f.id + '.count', min: 1, max: GUSSET_MAX, step: 1, kind: 'count' })));
      grid.push(...host.field(t('sheet.gusset.spacing'), host.selectInput([['even', t('sheet.gusset.spacing.even')], ['distance', t('sheet.gusset.spacing.distance')]], f.spacing === 'even' ? 'even' : 'distance',
        (v) => set(f, t('sheet.gusset.undo'), (g) => { g.spacing = v === 'even' ? 'even' : Math.max(20, g.width + 2); }))));
      if (f.spacing !== 'even') {
        size('spacing', 'sheet.gusset.distance', [0.1, 1e5]); size('from', 'sheet.gusset.from', [0, 1e5]);
        tick('flip', t('sheet.gusset.flip'), t('sheet.gusset.undo'));
      }
      const n = host.regen?.results.get(f.id)?.info?.gussets;
      if (n) grid.push(el('span', { className: 'k' }, t('sheet.gusset.places', { n })), el('span', { className: 'v', dataset: { gussetPlaces: String(n) } }, '✓'));
      note = t('sheet.gusset.help');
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

  return { create, cutOnFlat, panel, onPick, cancel, refsForView, pickEdge: (f) => { if (!(slot && slot.id === f.id)) (f.type === 'sheetgusset' ? armGusset : arm)(f); }, get picking() { return slot ? slot.id : null; } };
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * named-selections-ui.js — the Selections list beside the tree: keep what is selected under a name, bring it back in a click,
 * show, hide, add to it and take from it (0.14 MW.379). The store is named-selections.js.
 *
 *   const ns = mountNamedSelections(ctx);   // ctx: see below
 *   ns.save()   Save selection…        ns.sync()   draw the list again when it has changed
 *
 * Choosing a row selects its members (Shift adds them to the selection). While a tool such as Fillet asks for edges or faces,
 * choosing a row gives the tool the members of the kind it asks for (ctx.pickFromSet). Every change of a set is one undo step;
 * choosing, highlighting, showing nothing new, is none. A part's sets hold faces, edges, points and bodies; an assembly's hold parts.
 */
import * as NS from './named-selections.js';
import { setBodiesHidden } from './bodies.js';
import { findFace, findEdge, faceRef, edgeRef } from './brep.js';
import { el } from './ui-util.js';
import { t } from './i18n.js';

export const FLASH_MS = 1200;
export const DRAG_TYPE = 'application/x-pc-inst';

export function mountNamedSelections(ctx) {
  const { ST, asmHist, commitView, renderAll, renderTree, renderProps, showMarks, edgePick, facePickAt, bodyOfHit, refFeature, refreshHidden, showInstances, asmSelect, pickFromSet, status, ask, notInDesign, named } = ctx;
  const sec = document.querySelector('[data-selsets-sec]');
  const list = sec?.querySelector('[data-selsets]');
  const saveBtn = sec?.querySelector('[data-selsets-save]');
  let openRow = null, drawn = '', flashTimer = null;

  const inAsm = () => ST.mode === 'assembly';
  const doc = () => (inAsm() ? ST.asm : ST.part);
  const usable = () => (ST.mode === 'model' || ST.mode === 'pick' || ST.mode === 'assembly') && !!doc() && !ST.view.sketchFrame;

  /** What the sets mean now: the rebuild's faces and edges, the bodies and the parts that exist. */
  function env() {
    const r = ST.regen;
    return {
      faces: named() ? r.faces : null, edges: named() ? r.edges : null, findFace, findEdge,
      bodies: new Set((r?.bodies || []).map((b) => b.id)), insts: new Set((ST.asm?.instances || []).map((i) => i.id)),
    };
  }
  const resolved = (set) => NS.resolve(set, env());

  /** The current selection as items; → { items, skipped } (skipped: picks that cannot be kept, e.g. a face with no name). */
  function currentItems() {
    const items = []; let skipped = 0;
    if (inAsm()) {
      if (ST.asmSel?.kind === 'inst') items.push({ k: 'i', id: ST.asmSel.id });
      return { items, skipped };
    }
    const src = ST.multi.length ? ST.multi : ST.pick ? [ST.pick] : [];
    for (const m of src) {
      if (m.kind === 'face' && m.face !== undefined && named() && ST.regen.faces[m.face]?.name) items.push({ k: 'f', ref: m.ref || faceRef(ST.regen.faces[m.face]) });
      else if (m.kind === 'edge' && m.edge !== undefined && named() && ST.regen.edges[m.edge]) items.push({ k: 'e', ref: m.ref || edgeRef(ST.regen.edges[m.edge]) });
      else if (m.kind === 'point' && m.p) items.push({ k: 'p', p: [...m.p] });
      else if (m.kind === 'body' && m.id) items.push({ k: 'b', id: m.id });
      else skipped++;
    }
    return { items, skipped };
  }

  /** One undo step that changes the list only. */
  function edit(label, fn) {
    if (inAsm()) { asmHist.push(ST.asm, label); fn(); ST.asmDirty = true; renderAll(); } else commitView(label, fn);
    sync();
  }

  async function askName(title, value, hint) {
    const input = el('input', { type: 'text', className: 'field-cc', value, maxLength: NS.NAME_MAX, autocomplete: 'off', dataset: { selsetName: '' } });
    const body = el('div', { className: 'pc-views-ask' }, el('label', {}, el('span', {}, t('mw379.name')), input), hint ? el('p', { className: 'pc-note' }, hint) : null);
    const answer = ask({ title, body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['ok', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); input.closest('dialog')?.querySelector('button[data-key="ok"]')?.click(); } });
    input.focus(); input.select();
    return (await answer) === 'ok' ? input.value : null;
  }

  async function save() {
    if (!usable() || notInDesign()) { status(t('mw379.model_only'), true); return; }
    const target = doc();
    if (NS.listSets(target).length >= NS.MAX_SETS) { status(t('mw379.status.full', { max: NS.MAX_SETS }), true); return; }
    const { items } = currentItems();   // as it was when asked
    if (!items.length) { status(t('mw379.nothing'), true); return; }
    const offered = NS.defaultName(target, (n) => t('mw379.default', { n }));
    const typed = await askName(t('mw379.save.title'), offered, t('mw379.save.hint', { n: items.length }));
    if (typed === null || doc() !== target) return;
    let made = null;
    edit(t('mw379.undo.save'), () => { made = NS.addSet(target, { name: NS.cleanName(typed) || offered, items }); });
    if (made) status(t('mw379.status.saved', { name: made.name, n: made.items.length }));
  }

  async function rename(id) {
    const target = doc(), set = NS.findSet(target, id);
    if (!set || notInDesign()) return;
    const typed = await askName(t('mw379.rename.title'), set.name);
    const name = typed === null ? '' : NS.cleanName(typed);
    if (!name || name === set.name || doc() !== target || !NS.findSet(target, id)) return;
    edit(t('mw379.undo.rename'), () => NS.renameSet(target, id, name));
    status(t('mw379.status.renamed', { name: NS.findSet(target, id).name }));
  }
  function remove(id) {
    const set = NS.findSet(doc(), id);
    if (!set || notInDesign()) return;
    openRow = null;
    edit(t('mw379.undo.delete'), () => NS.removeSet(doc(), id));
    status(t('mw379.status.deleted', { name: set.name }));
  }
  function addCurrent(id) {
    const set = NS.findSet(doc(), id), { items } = currentItems();
    if (!set || notInDesign()) return;
    if (!items.length) { status(t('mw379.nothing'), true); return; }
    let n = 0;
    edit(t('mw379.undo.add'), () => { n = NS.addItems(doc(), id, items); });
    status(n ? t('mw379.status.added', { name: set.name, n }) : t('mw379.status.nothing_new', { name: set.name }), true);
  }
  function takeCurrent(id) {
    const set = NS.findSet(doc(), id), { items } = currentItems();
    if (!set || notInDesign()) return;
    if (!items.length) { status(t('mw379.nothing'), true); return; }
    let n = 0;
    edit(t('mw379.undo.remove'), () => { n = NS.removeItems(doc(), id, items); });
    status(n ? t('mw379.status.removed', { name: set.name, n }) : t('mw379.status.nothing_in', { name: set.name }), true);
  }
  function clearLost(id) {
    const set = NS.findSet(doc(), id);
    if (!set || notInDesign()) return;
    let n = 0;
    edit(t('mw379.undo.lost'), () => { n = NS.removeLost(doc(), id, env()); });
    status(t('mw379.status.lost_cleared', { name: set.name, n }));
  }
  /** Parts dragged from the assembly tree onto a row. */
  function dropInst(id, instId) {
    const set = NS.findSet(doc(), id);
    if (!set || !inAsm() || !instId || notInDesign()) return;
    let n = 0;
    edit(t('mw379.undo.add'), () => { n = NS.addItems(doc(), id, [{ k: 'i', id: instId }]); });
    status(n ? t('mw379.status.added', { name: set.name, n }) : t('mw379.status.nothing_new', { name: set.name }), true);
  }

  /** Select the members; add: keep what is selected. */
  function select(id, add = false) {
    const set = NS.findSet(doc(), id);
    if (!set || !usable()) return;
    const r = resolved(set);
    if (ST.mode === 'pick') { pickFromSet(r, set); return; }   // a tool is asking: it takes the members of its kind
    const total = set.items.length - r.lost;
    if (inAsm()) {
      if (r.parts.length) asmSelect('inst', r.parts[0]);
      status(t(r.lost ? 'mw379.status.selected_lost' : 'mw379.status.selected', { name: set.name, n: total, lost: r.lost }) + (r.parts.length > 1 ? ' ' + t('mw379.status.first_part') : ''), true);
      return;
    }
    const multi = add ? ST.multi.slice() : [];
    if (add && !multi.length && ST.pick && (ST.pick.kind === 'face' || ST.pick.kind === 'edge')) multi.push(ST.pick);
    const has = (m) => multi.some((x) => x.kind === m.kind && (m.kind === 'edge' ? x.edge === m.edge : m.kind === 'face' ? x.face === m.face : !!x.p && x.p.every((v, i) => v === m.p[i])));
    const put = (m) => { if (m && !has(m)) multi.push(m); };
    for (const i of r.faces) put(facePickAt(i));
    for (const i of r.edges) put(edgePick(i));
    for (const p of r.points) put({ kind: 'point', p });
    ST.multi = multi; ST.pick = null; ST.view.setHighlight(null);
    if (r.bodies.length) {
      const bodies = r.bodies.map((b) => bodyTris(b)).filter(Boolean);
      if (bodies.length === 1 && !multi.length) ST.pick = { kind: 'body', id: bodies[0].id, comp: null, count: ST.regen.bodies?.length || 1, tris: bodies[0].tris };
      if (bodies.length) ST.view.setHighlight({ tris: bodies.flatMap((b) => b.tris) });
    }
    if (!refFeature()) { ST.sel = null; ST.view.setPlaneState(null, null); renderTree(); }
    showMarks(); renderProps();
    status(t(r.lost ? 'mw379.status.selected_lost' : 'mw379.status.selected', { name: set.name, n: total, lost: r.lost }), true);
  }
  function bodyTris(id) {
    const fi = ST.regen?.faceBody ? ST.regen.faceBody.findIndex((b) => b === id) : -1;
    if (fi < 0) return null;
    const h = bodyOfHit({ face: fi });
    return h ? { id, tris: h.tris } : null;
  }

  /** Flash the members without selecting them. */
  function flash(id) {
    const set = NS.findSet(doc(), id);
    if (!set || !usable()) return;
    const r = resolved(set);
    clearTimeout(flashTimer);
    const back = () => { showMarks(); if (inAsm()) ctx.highlightAsm?.(); else if (!ST.pick) ST.view.setHighlight(null); };
    if (inAsm()) {
      const o = ST.view.instances.find((x) => x.id === r.parts[0]);
      if (o) ST.view.setHighlight({ tris: [...Array(o.data.indices.length / 3).keys()], data: o.data, matrix: o.matrix });
    } else {
      if (r.faces.length || r.edges.length) ST.view.setMarks({ edges: r.edges, faces: r.faces });
      const bodies = r.bodies.map(bodyTris).filter(Boolean);
      if (bodies.length) ST.view.setHighlight({ tris: bodies.flatMap((b) => b.tris) });
    }
    flashTimer = setTimeout(back, FLASH_MS);
    status(t('mw379.status.flash', { name: set.name, n: set.items.length - r.lost }), true);
  }

  /** Show or hide the bodies (in an assembly the parts) of a set. */
  function visible(id, show) {
    const set = NS.findSet(doc(), id);
    if (!set || notInDesign()) return;
    const r = resolved(set);
    if (inAsm()) {
      const change = ST.asm.instances.filter((i) => r.parts.includes(i.id) && !!i.hidden === show);
      if (!change.length) { status(t('mw379.status.same'), true); return; }
      asmHist.adopt(ST.asm, () => { for (const i of change) { if (show) delete i.hidden; else i.hidden = true; } });
      ST.clashes = null; showInstances(); renderAll();
      status(t(show ? 'mw379.status.shown' : 'mw379.status.hid', { name: set.name, n: change.length }), true);
      return;
    }
    const now = (b) => ST.part.bodyInfo?.[b]?.hidden === true;
    const ids = r.bodies.filter((b) => now(b) === show);
    if (!ids.length) { status(t('mw379.status.same'), true); return; }
    commitView(t(show ? 'mw379.undo.show' : 'mw379.undo.hide'), () => setBodiesHidden(ST.part, ids, !show));
    status(t(show ? 'mw379.status.shown' : 'mw379.status.hid', { name: set.name, n: ids.length }), true);
    sync();
  }

  const close = () => {};
  const item = (label, attrs, fn) => el('button', { type: 'button', role: 'menuitem', ...attrs, onclick: (e) => { e.stopPropagation(); fn(); } }, label);

  function sync() {
    if (!list) return;
    const sets = inAsm() && !ST.asm ? [] : NS.listSets(doc());
    const on = usable();
    const asm = inAsm();
    const rows = sets.map((s) => { const r = on ? resolved(s) : null; return [s.id, s.name, s.items.length, r ? r.lost : 0, r ? r.bodies.length + r.parts.length : 0]; });
    const key = JSON.stringify([openRow, on, asm, ST.mode === 'pick', rows]);
    if (key === drawn) return;
    drawn = key;
    if (sec) sec.hidden = !on;
    if (saveBtn) saveBtn.disabled = !on;
    const empty = sec?.querySelector('[data-selsets-empty]');
    if (empty) empty.hidden = rows.length > 0;
    list.replaceChildren(...sets.map((s, i) => {
      const [, , count, lost, hideable] = rows[i];
      const toggle = () => { openRow = openRow === s.id ? null : s.id; sync(); list.querySelector(`[data-selset-more="${s.id}"]`)?.focus(); };
      const name = el('button', { type: 'button', className: 'pc-selset-go', dataset: { selset: s.id }, disabled: !on, title: t('mw379.row.title', { name: s.name, n: count - lost }), onclick: (e) => select(s.id, e.shiftKey) },
        el('span', { className: 'pc-selset-name' }, s.name), el('span', { className: 'pc-selset-n', dataset: { selsetCount: s.id } }, String(count - lost)), lost ? el('span', { className: 'pc-selset-lost', dataset: { selsetLost: s.id } }, t('mw379.lost', { n: lost })) : null);
      const more = el('button', { type: 'button', className: 'pc-views-more', 'aria-haspopup': 'true', 'aria-expanded': String(openRow === s.id), 'aria-label': t('mw379.more', { name: s.name }), dataset: { selsetMore: s.id }, onclick: (e) => { e.stopPropagation(); toggle(); } }, '⋯');
      const row = el('div', { className: 'pc-views-row pc-selset-row' }, name, more);
      row.addEventListener('contextmenu', (e) => { e.preventDefault(); toggle(); });
      if (asm) {   // parts dragged from the tree
        row.addEventListener('dragover', (e) => { if (e.dataTransfer?.types?.includes(DRAG_TYPE)) { e.preventDefault(); row.classList.add('is-drop'); } });
        row.addEventListener('dragleave', () => row.classList.remove('is-drop'));
        row.addEventListener('drop', (e) => { row.classList.remove('is-drop'); const id = e.dataTransfer?.getData(DRAG_TYPE); if (id) { e.preventDefault(); dropInst(s.id, id); } });
      }
      if (openRow !== s.id) return row;
      const why = !hideable ? t('mw379.hide.why') : '';
      const acts = el('div', { className: 'pc-views-acts', role: 'group', 'aria-label': t('mw379.more', { name: s.name }) },
        item(t('mw379.act.highlight'), { dataset: { selsetAct: 'highlight' }, disabled: !on }, () => { openRow = null; sync(); flash(s.id); }),
        item(t('mw379.act.show'), { dataset: { selsetAct: 'show' }, disabled: !on || !hideable, title: why }, () => { openRow = null; sync(); visible(s.id, true); }),
        item(t('mw379.act.hide'), { dataset: { selsetAct: 'hide' }, disabled: !on || !hideable, title: why }, () => { openRow = null; sync(); visible(s.id, false); }),
        item(t('mw379.act.add'), { dataset: { selsetAct: 'add' }, disabled: !on }, () => { openRow = null; sync(); addCurrent(s.id); }),
        item(t('mw379.act.remove'), { dataset: { selsetAct: 'remove' }, disabled: !on }, () => { openRow = null; sync(); takeCurrent(s.id); }),
        item(t('mw379.act.rename'), { dataset: { selsetAct: 'rename' } }, () => { openRow = null; sync(); rename(s.id); }),
        lost ? item(t('mw379.act.lost'), { dataset: { selsetAct: 'lost' }, disabled: !on }, () => { openRow = null; sync(); clearLost(s.id); }) : null,
        item(t('mw379.act.delete'), { dataset: { selsetAct: 'delete' } }, () => { close(); remove(s.id); }));
      return el('div', {}, row, acts);
    }));
  }

  saveBtn?.addEventListener('click', () => save());
  sync();
  return { save, select, sync, flash, visible, currentItems };
}

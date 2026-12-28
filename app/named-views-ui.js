/* SPDX-License-Identifier: Apache-2.0 */
/**
 * named-views-ui.js — View › Views: save the way you look at a part or an assembly under a name and go back to it
 * (0.14 MW.160). The store is named-views.js; the camera is read and moved by view3d.js (camState, moveTo).
 *
 *   const nv = mountNamedViews(ctx);   // ctx: see below
 *   nv.save()        Save view… (asks for the name at once, Enter keeps the offered one)
 *   nv.goIndex(i)    the i-th saved view (Alt+1 … Alt+4)
 *   nv.sync()        draw the menu's list again when it has changed
 *
 * Going to a view moves the camera and hides and shows what was hidden then; it is no undo step and does not mark the
 * file as changed. Saving, renaming, updating, moving and deleting a view are undo steps.
 */
import * as NV from './named-views.js';
import { followSaved, forgetSaved } from './drawing-views.js';   // MW.1272
import { setBodiesHidden, bodyFeatures } from './bodies.js';
import { setSketchesHidden, hiddenSketchIds } from './sketch-hide.js';   // 0.16 MW.1132
import { reducedMotion } from './viewcube.js';
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { mountViewShare } from './named-views-share.js';   // 0.16 MW.1132: views to a file, from a file, from another open part
import { mountViewsPanel } from './named-views-panel.js';

export const MOVE_MS = 300;

export function mountNamedViews(ctx) {
  const { ST, ui, hist, asmHist, settings, persistSettings, syncPlanes, updateTools, renderAll, commitView, refreshHidden, showInstances, status, ask, designWs, notInDesign, toolRunning } = ctx;
  const list = ui.tools.querySelector('[data-saved-views]');
  const menu = list?.closest('details');
  let openRow = null, drawn = '';
  const pics = new WeakMap();   // 0.16 MW.1132: a small picture per view, in memory only (never in the file)
  const thumbOf = (id) => pics.get(doc())?.get(id) || null;
  const setThumb = (id, url) => { const d = doc(); if (!pics.has(d)) pics.set(d, new Map()); if (url) pics.get(d).set(id, url); else pics.get(d).delete(id); };
  /** The 3D view as a small JPEG (96 x 72), or null. */
  function picture() {
    try {
      const c = ST.view?.renderer?.domElement; if (!c || !c.width || !c.height) return null;
      ST.view.render();
      const w = 96, h = 72, o = document.createElement('canvas'); o.width = w; o.height = h;
      const g = o.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
      const k = Math.max(w / c.width, h / c.height), dw = c.width * k, dh = c.height * k;
      g.drawImage(c, (w - dw) / 2, (h - dh) / 2, dw, dh);
      return o.toDataURL('image/jpeg', 0.6);
    } catch { return null; }
  }

  const inAsm = () => ST.mode === 'assembly';
  const doc = () => (inAsm() ? ST.asm : ST.part);
  const usable = () => ST.mode !== 'sketch' && ST.mode !== 'drawing' && !ST.asmDraw?.active && !ST.view.sketchFrame;
  const refuse = () => { if (usable()) return false; status(t('namedviews.model_only'), true); return true; };

  /** The camera and the hidden set as they are on screen now. */
  function capture() {
    const bodies = inAsm()
      ? ST.asm.instances.filter((i) => i.hidden).map((i) => i.id)
      : Object.keys(ST.part.bodyInfo || {}).filter((id) => ST.part.bodyInfo[id].hidden === true);
    return { cam: ST.view.camState(), hide: { bodies, sketches: inAsm() ? [] : hiddenSketchIds(ST.part.features), planes: inAsm() ? false : !settings.planes } };
  }

  /** Hide and show what the view had hidden. A body or part that is gone is passed over. */
  function applyHidden(view) {
    const want = new Set(view.hide.bodies);
    if (inAsm()) {
      const change = ST.asm.instances.filter((i) => !!i.hidden !== want.has(i.id));
      if (!change.length) return;
      asmHist.adopt(ST.asm, () => { for (const i of change) { if (want.has(i.id)) i.hidden = true; else delete i.hidden; } });
      ST.clashes = null;
      showInstances(); renderAll();
      return;
    }
    const ids = new Set(ST.part.features.map((f) => f.id));
    const now = Object.keys(ST.part.bodyInfo || {}).filter((id) => ST.part.bodyInfo[id].hidden === true);
    const show = now.filter((id) => !want.has(id));
    const hide = [...want].filter((id) => !now.includes(id) && bodyFeatures(id).length && bodyFeatures(id).every((x) => ids.has(x)));
    // 0.16 MW.1132: sketches the same way: the ones the view hid are hidden, the others shown; ids that are gone are skipped
    const skWant = new Set(view.hide.sketches), skNow = new Set(hiddenSketchIds(ST.part.features));
    const skShow = [...skNow].filter((id) => !skWant.has(id)), skHide = [...skWant].filter((id) => !skNow.has(id) && ST.part.features.some((f) => f.id === id && f.type === 'sketch'));
    if (show.length || hide.length || skShow.length || skHide.length) {
      hist.adopt(ST.part, () => { if (show.length) setBodiesHidden(ST.part, show, false); if (hide.length) setBodiesHidden(ST.part, hide, true); setSketchesHidden(ST.part.features, skShow, false); setSketchesHidden(ST.part.features, skHide, true); });
      refreshHidden();
      if (skShow.length || skHide.length) { ctx.show3DSketches?.(); ctx.renderTree?.(); }
    }
    if (settings.planes === view.hide.planes) {   // View › Base planes follows the view
      settings.planes = !view.hide.planes;
      persistSettings(); syncPlanes(); updateTools();
    }
  }

  function go(id) {
    if (refuse()) return;
    const view = NV.findView(doc(), id);
    if (!view) return;
    if (designWs()) applyHidden(view);   // another workspace keeps what it shows; only the camera moves
    ST.view.releaseView();   // 0.16 MW.1249: a named view ends a hold, without the turn back
    ST.view.moveTo(view.cam, reducedMotion() || document.hidden ? 0 : MOVE_MS);   // a tab in the background draws no frames
    status(t('namedviews.status.went', { name: view.name }));
  }
  function goIndex(i) {
    const view = NV.listViews(doc())[i];
    if (!view) { status(t('namedviews.status.none', { n: i + 1 })); return; }
    go(view.id);
  }

  /**
   * 0.16 MW.1385: another open part asks for its view to be shown here. reply() is called once with 'shown' (this document
   * has a view of that name: it is gone to, as on a click), 'camera' (it has none: the same direction and up, fitted to
   * this shape) or 'busy' (a sketch, a tool or a dialog is open: nothing is touched). Nothing is written to the document.
   */
  function receive(name, cam, reply) {
    if (inAsm() && !ST.asm) return;
    if (!usable() || ST.mode === 'pick' || toolRunning?.() || document.querySelector('dialog[open], .modal.show')) { reply('busy'); return; }
    const own = NV.findViewByName(doc(), name);
    reply(own ? 'shown' : 'camera');
    if (own) { go(own.id); return; }
    const f = NV.camFrame(cam);
    ST.view.releaseView();
    ST.view.lookFrom(f.dir, f.up, reducedMotion() || document.hidden ? 0 : MOVE_MS);
    status(t('namedviews.show.got', { name }));
  }

  /** One undo step that changes the list only. */
  function edit(label, fn) {
    if (inAsm()) { asmHist.push(ST.asm, label); fn(); ST.asmDirty = true; renderAll(); } else commitView(label, fn);
    sync();
  }

  /** Ask for a name; → the text, or null when cancelled. */
  async function askName(title, value, hint) {
    const input = el('input', { type: 'text', className: 'field-cc', value, maxLength: NV.NAME_MAX, autocomplete: 'off', dataset: { viewName: '' } });
    const body = el('div', { className: 'pc-views-ask' }, el('label', {}, el('span', {}, t('namedviews.name')), input), hint ? el('p', { className: 'pc-note' }, hint) : null);
    const answer = ask({ title, body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['ok', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); input.closest('dialog')?.querySelector('button[data-key="ok"]')?.click(); } });
    input.focus(); input.select();
    return (await answer) === 'ok' ? input.value : null;
  }

  async function save() {
    if (refuse() || notInDesign()) return;
    const target = doc();
    if (NV.listViews(target).length >= NV.MAX_VIEWS) { status(t('namedviews.status.full', { max: NV.MAX_VIEWS }), true); return; }
    const seen = capture(), pic = picture();   // as it looked when asked
    const offered = NV.defaultName(target, (n) => t('namedviews.default', { n }));
    const typed = await askName(t('namedviews.save.title'), offered, t('namedviews.save.hint'));
    if (typed === null || doc() !== target) return;
    let made = null;
    edit(t('namedviews.undo.save'), () => { made = NV.addView(target, { name: NV.cleanName(typed) || offered, ...seen }); });
    if (made) { setThumb(made.id, pic); status(t('namedviews.status.saved', { name: made.name })); panel.sync(); }
  }
  async function rename(id) {
    const target = doc(), view = NV.findView(target, id);
    if (!view || notInDesign()) return;
    const typed = await askName(t('namedviews.rename.title'), view.name);
    const name = typed === null ? '' : NV.cleanName(typed);
    if (!name || name === view.name || doc() !== target || !NV.findView(target, id)) return;
    edit(t('namedviews.undo.rename'), () => NV.renameView(target, id, name));
    status(t('namedviews.status.renamed', { name: NV.findView(target, id).name }));
  }
  function update(id) {
    const view = NV.findView(doc(), id);
    if (!view || refuse() || notInDesign()) return;
    const seen = capture(), pic = picture();
    edit(t('namedviews.undo.update'), () => { const done = NV.updateView(doc(), id, seen); if (done) followSaved(doc().drawing, NV.findView(doc(), id)); return done; });   // MW.1272: drawing views that follow it
    setThumb(id, pic); status(t('namedviews.status.updated', { name: view.name })); panel.sync();
  }
  function move(id, by) {
    const i = NV.listViews(doc()).findIndex((v) => v.id === id);
    if (i < 0 || i + by < 0 || i + by >= NV.listViews(doc()).length || notInDesign()) return;
    edit(t('namedviews.undo.move'), () => NV.moveView(doc(), id, by));
  }
  function remove(id) {
    const view = NV.findView(doc(), id);
    if (!view || notInDesign()) return;
    openRow = null; setThumb(id, null);
    const held = inAsm() && doc().exportSavedView === id;   // MW.1479: the exports chose this view
    edit(t('namedviews.undo.delete'), () => { const done = NV.removeView(doc(), id); if (done) forgetSaved(doc().drawing, id); return done; });
    status(t('namedviews.status.deleted', { name: view.name }) + (held ? ' ' + t('mw1479.deleted') : ''));
  }

  const close = () => { if (menu) menu.open = false; };
  const item = (label, attrs, fn) => el('button', { type: 'button', role: 'menuitem', ...attrs, onclick: (e) => { e.stopPropagation(); fn(); } }, label);

  function sync() {
    panel.sync();
    if (!list) return;
    const views = ST.mode === 'assembly' && !ST.asm ? [] : NV.listViews(doc());
    const on = usable();
    const key = JSON.stringify([openRow, on, views.map((v) => [v.id, v.name])]);
    if (key === drawn) return;
    drawn = key;
    list.replaceChildren(...views.map((v, i) => {
      const toggle = () => { openRow = openRow === v.id ? null : v.id; sync(); list.querySelector(`[data-view-more="${v.id}"]`)?.focus(); };
      const name = item(v.name, { dataset: { savedView: v.id }, disabled: !on, className: 'pc-views-go' }, () => { close(); go(v.id); });
      if (i < 4) name.append(el('kbd', {}, 'Alt+' + (i + 1)));   // i18n-ignore: a key's name
      const more = el('button', { type: 'button', className: 'pc-views-more', 'aria-haspopup': 'true', 'aria-expanded': String(openRow === v.id), 'aria-label': t('namedviews.more', { name: v.name }), dataset: { viewMore: v.id }, onclick: (e) => { e.stopPropagation(); toggle(); } }, '⋯');
      const row = el('div', { className: 'pc-views-row' }, name, more);
      row.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); toggle(); });
      if (openRow !== v.id) return row;
      const acts = el('div', { className: 'pc-views-acts', role: 'group', 'aria-label': t('namedviews.more', { name: v.name }) },
        item(t('namedviews.rename'), { dataset: { viewAct: 'rename' } }, () => { close(); openRow = null; sync(); rename(v.id); }),
        item(t('namedviews.update'), { dataset: { viewAct: 'update' }, disabled: !on }, () => { close(); openRow = null; update(v.id); sync(); }),
        item(t('homeview.set'), { dataset: { viewAct: 'home' } }, () => { close(); openRow = null; sync(); ctx.ST.homeView?.setFrom(v.id); }),   // MW.664
        item(t('namedviews.show'), { dataset: { viewAct: 'show-all' }, title: t('namedviews.show.hint') }, () => { close(); openRow = null; sync(); share.showAll(v.id); }),   // MW.1385
        item(t('namedviews.up'), { dataset: { viewAct: 'up' }, disabled: i === 0 }, () => move(v.id, -1)),
        item(t('namedviews.down'), { dataset: { viewAct: 'down' }, disabled: i === views.length - 1 }, () => move(v.id, 1)),
        item(t('namedviews.delete'), { dataset: { viewAct: 'delete' } }, () => { close(); remove(v.id); }));
      return el('div', {}, row, acts);
    }));
  }

  const share = mountViewShare({ ST, doc, status, edit, ask, el, notInDesign, receive, fileBase: (() => (doc()?.name || 'part').replace(/[^A-Za-z0-9 _.-]+/g, '_').trim().slice(0, 80) || 'part') });
  const panel = mountViewsPanel({ ST, ui, el, doc, usable, ask, thumbOf, actions: { go, rename, update, move, remove, showAll: share.showAll } });
  sync();
  return { save, go, goIndex, sync, capture, rename, update, move, remove, panel, share, saveFile: share.saveFile, loadFile: share.loadFile, copyFrom: share.copyFrom };
}

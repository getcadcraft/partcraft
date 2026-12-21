/* SPDX-License-Identifier: Apache-2.0 */
/**
 * tree-ui.js: partcraft.js's 7 bindings for this topic, moved out of init() unchanged (0.10 PERF.71, code-mains-10; no behaviour change).
 * mountTree(ctx) is called once by init(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables init() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { allVars } from './params.js';   // 0.14 MW.227
import { t } from './i18n.js';
import { el, swapChildren, fillDl } from './ui-util.js';
import * as V from './vec.js';
import * as P from './part.js';
import { treeValue } from './tree-value.js';
import * as PU from './part-units.js';
import { treeSearch } from './tree-search.js';
import { lookup as lookupFeatureType } from './addon-features.js';
import { PARAM_FIELDS, partAdapter } from './params-part.js';
import { paramUses } from './params-uses.js';
import * as HF from './history-folders.js';
import { bodyLabel, setBodiesHidden } from './bodies.js';
import { setSketchesHidden, folderBodies, folderHidden } from './sketch-hide.js';   // 0.16 MW.1132

export function mountTree(ctx) {
  const { ST, ui, status, commit, ask, built, startPick, endPick, startSketchOn, editSketch, exitSketch, moveSelected, rollTo, renderAll, f3 } = ctx;


  // ---------------------------------------------------------------- folders (0.13 MW.20; the rules are in history-folders.js)
  let dragId = null;
  const bar = el('div', { className: 'pc-hbar', role: 'toolbar', hidden: true, 'aria-label': t('folders.bar') });
  ui.tree.before(bar);
  const stepName = (id) => P.featureById(ST.part, id)?.name || '';
  const why = (r) => t(r.reason, r.vars || {});
  const focusNode = (sel) => setTimeout(() => ui.tree.querySelector(sel)?.focus(), 0);
  function pickMany(id, e) {
    const anchor = ST.sel?.kind === 'feature' ? ST.sel.id : null, cur = ST.hsel?.length ? ST.hsel : anchor ? [anchor] : [];
    const at = (x) => P.indexOf(ST.part, x);
    let next;
    if (e.shiftKey && anchor) {   // the steps from the one selected to this one
      const a = at(anchor), b = at(id), lo = Math.min(a, b), hi = Math.max(a, b);
      next = ST.part.features.slice(lo, hi + 1).map((f) => f.id);
    } else next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
    if (!next.length) next = [id];
    ST.hsel = next;
    selectFeature(next.includes(id) ? id : next[next.length - 1]);   // a step Ctrl+clicked out leaves the others picked
  }
  function renderBar(multi) {
    const ids = [...multi];
    bar.hidden = ids.length < 2 || ST.mode !== 'model';
    if (bar.hidden) return;
    const can = HF.canGroup(ST.part, ids), inF = [...new Set(ids.map((i) => HF.folderOf(ST.part, i)?.id).filter(Boolean))];
    const btn = (key, fn, off, name) => el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { act: name }, disabled: !!off, title: off || null, onclick: fn }, t(key));
    swapChildren(bar, [
      el('span', { className: 'pc-muted' }, t('folders.selected', { n: ids.length })),
      btn('folders.group', () => groupSelected(ids), can.ok ? '' : why(can), 'group'),
      btn('folders.ungroup', () => { for (const id of inF) ungroupFolder(id, true); }, inF.length ? '' : t('folders.why.no_folder'), 'ungroup'),
      btn('folders.suppress', () => suppressIds(ids, true), '', 'suppress'),
      btn('folders.unsuppress', () => suppressIds(ids, false), '', 'unsuppress'),
      btn('folders.move_up', () => moveMany(ids, -1), '', 'move-up'),   // 0.16 ORS4.35: move the picked steps together
      btn('folders.move_down', () => moveMany(ids, 1), '', 'move-down'),
      btn('folders.delete', () => deleteSteps(ids), '', 'delete'),
      can.ok ? null : el('p', { className: 'pc-hbar-why', role: 'status', 'data-why': '' }, why(can)),
    ].filter(Boolean));
  }
  function groupSelected(ids) {
    const c = HF.canGroup(ST.part, ids);
    if (!c.ok) { status(why(c)); return; }
    const fo = commit(t('folders.undo.group'), () => HF.group(ST.part, ids, t('folders.new_name')));
    ST.hsel = [];
    renderAll();
    status(t('folders.grouped', { n: ids.length }));
    renameFolder(fo.id);
  }
  function setFolderOpen(id, open) {   // fold and unfold are kept in the file but are not an undo step
    if (!HF.setOpen(ST.part, id, open)) return;
    ST.dirty = true; renderTree(); focusNode(`.pc-node[data-folder="${id}"]`);
  }
  function renameFolder(id) {
    const fo = HF.folderById(ST.part, id), row = ui.tree.querySelector(`.pc-node[data-folder="${id}"]`);
    if (!fo || !row || row.parentElement.querySelector('.pc-node-edit')) return;
    const inp = el('input', { type: 'text', className: 'pc-input pc-node-edit', value: fo.name, maxLength: HF.NAME_MAX, autocomplete: 'off', spellcheck: false, 'aria-label': t('folders.name_label', { name: fo.name }) });
    let done = false;
    const finish = (set) => {
      if (done) return;
      done = true;
      const v = inp.value.trim();
      if (set && v && v !== fo.name) commit(t('folders.undo.rename'), () => HF.rename(ST.part, id, v)); else renderTree();
      focusNode(`.pc-node[data-folder="${id}"]`);
    };
    inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); finish(true); } else if (e.key === 'Escape') { e.preventDefault(); finish(false); } });
    inp.addEventListener('blur', () => finish(true));
    row.after(inp); row.hidden = true;
    inp.focus(); inp.select();
  }
  function ungroupFolder(id, keepSel) {
    const keep = ST.hsel;
    commit(t('folders.undo.ungroup'), () => HF.ungroup(ST.part, id));
    if (keepSel) ST.hsel = keep;
  }
  /** 0.16 ORS4.35: the picked steps one place up or down together, in one undo step; refused whole (and says why) when any of them cannot go. */
  function moveMany(ids, delta) {
    const order = [...ids].sort((a, b) => (P.indexOf(ST.part, a) - P.indexOf(ST.part, b)) * (delta < 0 ? 1 : -1));
    const trial = JSON.parse(JSON.stringify(ST.part));
    for (const id of order) {
      const r = P.moveFeature(trial, id, P.indexOf(trial, id) + delta);
      if (!r.ok) { status(r.reason || t('folders.move_refused')); return; }
    }
    commit(t('folders.undo.move_steps'), () => { for (const id of order) P.moveFeature(ST.part, id, P.indexOf(ST.part, id) + delta); });
    status(t(delta < 0 ? 'folders.moved_up' : 'folders.moved_down', { n: order.length }));
  }
  function suppressIds(ids, on) {
    commit(on ? t('folders.undo.suppress') : t('folders.undo.unsuppress'), () => { for (const id of ids) { const f = P.featureById(ST.part, id); if (!f) continue; if (on) f.suppressed = true; else delete f.suppressed; } });
  }
  /** 0.16 MW.1132: hide or show the sketches and bodies of a folder: the same per-sketch and per-body flags, display only. */
  function hideFolder(ids, on) {
    const bodies = folderBodies(ids, ctx.bodyIds);
    ctx.commitView(t(on ? 'folders.undo.hide' : 'folders.undo.show'), () => { setSketchesHidden(ST.part.features, ids, on); setBodiesHidden(ST.part, bodies, on); });
    ctx.show3DSketches(); renderTree();
  }
  async function deleteSteps(ids, folderName) {
    const gone = new Set(ids), walk = (id) => { for (const g of P.dependents(ST.part, id)) if (!gone.has(g.id)) { gone.add(g.id); walk(g.id); } };
    for (const id of ids) walk(id);
    const title = folderName ? t('folders.delete_title', { name: folderName }) : t('folders.delete');
    const ch = await ask({ title, text: t('folders.delete_text', { n: gone.size }), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['delete', t('app.btn.delete_all'), 'pc-btn btn-plot btn-danger btn-xs-cc is-primary']] });
    if (ch !== 'delete') return;
    commit(folderName ? t('folders.undo.delete') : t('app.undo.delete'), () => P.deleteFeatures(ST.part, ids, true));
    ST.sel = null; ST.hsel = [];
    renderAll();
    status(t('folders.deleted', { n: gone.size }));
  }
  function deleteFolder(id) { const fo = HF.folderById(ST.part, id); if (fo) deleteSteps(HF.members(ST.part, fo), fo.name); }
  // ---------------------------------------------------------------- drag a step to a new place (0.14 MW.257; a mouse or pen: touch screens keep Move up / down)
  let dropRow = null;
  const clearDrop = () => { dropRow?.classList.remove('is-drop-before', 'is-drop-after'); dropRow = null; };
  const lowerHalf = (e) => { const r = e.currentTarget.getBoundingClientRect(); return e.clientY >= r.top + r.height / 2; };
  /** The place in the list (as moveFeature counts it) for a drop above or below the row of `overId`. */
  const dropPlace = (id, overId, after) => { const from = P.indexOf(ST.part, id), k = P.indexOf(ST.part, overId) + (after ? 1 : 0); return { from, to: k > from ? k - 1 : k }; };
  function dragOverStep(e, overId) {
    if (!dragId || !P.featureById(ST.part, dragId)) return;
    e.preventDefault();   // also over a place that will be refused: the drop is what says why
    clearDrop();
    const after = lowerHalf(e), { from, to } = dropPlace(dragId, overId, after);
    if (to === from) return;
    dropRow = e.currentTarget.parentElement;
    dropRow.classList.add(after ? 'is-drop-after' : 'is-drop-before');
  }
  function dropOnStep(e, overId) {
    if (!dragId) return;
    e.preventDefault(); e.stopPropagation();
    const id = dragId, { from, to } = dropPlace(id, overId, lowerHalf(e));
    dragId = null; clearDrop();
    if (from < 0 || to === from) return;
    const can = P.canMove(ST.part, id, to);
    if (!can.ok) { status(can.reason); return; }
    commit(t('app.undo.reorder'), () => P.moveFeature(ST.part, id, to));
    status(t(to < from ? 'app.feature.moved_up' : 'app.feature.moved_down', { name: stepName(id) }));
  }

  function dropOnFolder(stepId, folderId) {
    const fo = HF.folderById(ST.part, folderId);
    if (!fo) return;
    const inside = HF.folderOf(ST.part, stepId)?.id === folderId;
    const run = (part) => (inside ? HF.takeOut(part, stepId) : HF.takeIn(part, folderId, stepId));
    const r = run({ features: ST.part.features, folders: structuredClone(ST.part.folders) });   // asked on a copy first: a refused move is no undo step
    if (!r.ok) { status(why(r)); return; }
    commit(t('folders.undo.move'), () => run(ST.part));
    status(inside ? t('folders.moved_out', { name: stepName(stepId) }) : t('folders.moved_in', { name: stepName(stepId), folder: fo.name }));
  }

  // ---------------------------------------------------------------- tree
  const search = treeSearch(ui.tree, () => renderTree());
  // 0.14 MW.270: the named spots once more in a folder of their own, each with its mark when it is off its surface
  let spotsOpen = true;
  function spotLis() {
    const spots = ST.part.features.filter((f) => f.type === 'point' && f.spot);
    if (!spots.length) return [];
    const off = spots.filter((f) => ST.regen?.results.get(f.id)?.warning);
    // i18n-ignore: icon class names
    const head = el('button', { type: 'button', role: 'treeitem', className: 'pc-node pc-spots-head' + (off.length ? ' is-warn' : ''), dataset: { spotsFolder: '1' }, 'aria-expanded': String(spotsOpen), onclick: () => { spotsOpen = !spotsOpen; renderTree(); focusNode('[data-spots-folder]'); } },
      el('i', { className: 'bi bi-flag', 'aria-hidden': 'true' }), el('span', { className: 'pc-node-name' }, t('spots.folder')), el('span', { className: 'pc-node-val' }, String(spots.length)),
      el('span', { className: 'pc-node-flag' }, off.length ? '⚠ ' : '', el('i', { className: 'bi bi-chevron-' + (spotsOpen ? 'down' : 'up'), 'aria-hidden': 'true' })));
    const kids = el('ul', { role: 'group', className: 'pc-fgroup', hidden: !spotsOpen }, ...spots.map((f) => {
      const warn = ST.regen?.results.get(f.id)?.warning;
      // i18n-ignore: icon class names
      return el('li', { role: 'none' }, el('button', { type: 'button', role: 'treeitem', className: 'pc-node' + (warn ? ' is-warn' : ''), dataset: { spotItem: f.id }, title: warn || t('spots.state.on'), 'aria-selected': String(ST.sel?.kind === 'feature' && ST.sel.id === f.id), onclick: () => selectFeature(f.id) },
        el('i', { className: 'bi bi-' + (warn ? 'exclamation-triangle-fill' : 'flag-fill'), 'aria-hidden': 'true' }), el('span', { className: 'pc-node-name' }, f.name), el('span'), el('span', { className: 'pc-node-flag' }, warn ? '⚠' : '')));
    }));
    return [el('li', { role: 'none', className: 'pc-tree-sep' }), el('li', { role: 'none', className: 'pc-folder-li' }, head, kids)];
  }

  function renderTree() {
    ctx.preview?.hide(); clearDrop();   // a redrawn list: the row the pointer was on is gone
    if (ST.mode === 'assembly') { bar.hidden = true; ctx.renderAsmTree(); ctx.look?.refresh(); return; }
    if (ST.asmFlipsFor) { ST.asmFlipsFor = null; search.clear(); }   // back from an assembly: its search does not filter the features
    search.show(ST.part.features.length > 0);
    ui.partName.textContent = ST.editPartOf ? t('app.tree.part_in_asm', { part: ST.part.name, asm: ST.asm.name }) : ST.part.name;
    const items = [];
    for (const name of ['front', 'top', 'right']) {
      items.push(el('li', { role: 'none' }, el('button', {
        type: 'button', role: 'treeitem', className: 'pc-node', dataset: { plane: name }, 'aria-selected': String(ST.sel?.kind === 'plane' && ST.sel.name === name),
        onclick: () => { if (ST.mode === 'sketch') return; ST.sel = { kind: 'plane', name }; ST.pick = null; ST.view.setHighlight(null); ST.view.setPlaneState(name, null); renderAll(); if (ST.pendingSketch) startSketchOn({ kind: 'base', name }); },
      // i18n-ignore: icon class name
      }, el('i', { className: 'bi bi-square', 'aria-hidden': 'true' }), el('span', { className: 'pc-node-name' }, V.PLANE_NAMES[name]), el('span'))));
    }
    items.push(el('li', { role: 'none', className: 'pc-tree-sep' }));
    if (!search.query().text.trim()) items.push(...(ctx.imported?.treeLis() || []));   // the history an opened file stores
    const built = ST.mode === 'sketch' && ST.editing ? P.indexOf(ST.part, ST.editing) + 1 : ST.mode === 'pick' && ST.editing ? P.indexOf(ST.part, ST.editing) : P.builtCount(ST.part);
    const used = new Map();
    for (const f of ST.part.features) if (typeof f.sketch === 'string') used.set(f.sketch, f.id);
    for (const f of ST.part.features) if (typeof f.profile === 'string') used.set(f.profile, f.id);   // a flange's outline sketch
    // 0.13 MW.20: filters and folders. `q` is what the search box and its Filter menu ask for; a step passes when it meets all of it.
    const names = (ST.part.params ? allVars(ST.part.params) : []).map((v) => v.name);
    search.filters(!ST.asmFlipsFor, names);
    // 0.15 MW.802: the bodies the history can be narrowed to (a filtered body that a later step joined away, or deleted, lets go)
    const gone = search.bodies(bodyChoices());
    if (gone) status(t('tree.filter.body_gone', { name: gone }));
    const q = search.query(), asked = HF.active(q), at = new Map(ST.part.features.map((f, i) => [f.id, i]));
    let usesBy = null, dimNames = null;
    if (q.filters.has('param')) {
      usesBy = new Map();
      const add = (id, n) => { if (id == null) return; if (!usesBy.has(id)) usesBy.set(id, []); if (!usesBy.get(id).includes(n)) usesBy.get(id).push(n); };
      for (const [n, u] of paramUses(ST.part)) for (const x of [...u.direct, ...u.via, ...u.when]) add(x.feature, n);
      for (const f of ST.part.features) for (const id of [f.sketch, f.profile]) if (typeof id === 'string') for (const n of usesBy.get(id) || []) add(f.id, n);   // a step also uses what its sketch uses
    }
    if (q.text.trim()) {
      dimNames = new Map();
      for (const [, tg] of partAdapter.targets(ST.part)) if (tg.constraint && tg.feature != null) { if (!dimNames.has(tg.feature)) dimNames.set(tg.feature, []); dimNames.get(tg.feature).push(tg.label); }
    }
    const ofBody = q.filters.has('body') ? HF.bodySteps(ST.part, ST.regen.results, q.body, P.dependsOn) : null;
    const deeds = ofBody ? HF.stepDeeds(ST.part, ST.regen.results, q.body) : null;   // 0.16 MW.1046: the word on each listed step
    const fctx = { result: (id) => ST.regen?.results.get(id), usesOf: (id) => usesBy?.get(id) || [], names: (id) => dimNames?.get(id) || [], inBody: (id) => !!ofBody?.has(id), deedOf: (id) => deeds?.get(id) };
    const pass = (f) => !asked || HF.passes(f, q, fctx);
    // the selection of several steps (Shift / Ctrl-click): only while the click that made it is still the selection
    if (ST.hsel?.length && !(ST.sel?.kind === 'feature' && ST.hsel.includes(ST.sel.id))) ST.hsel = [];
    ST.hsel = (ST.hsel || []).filter((id) => at.has(id));
    const multi = new Set(ST.hsel.length > 1 ? ST.hsel : []);
    // 0.16 MW.1046: "made 2, changed" after the name while the body filter is on
    const deedWords = (id) => { const d = deeds?.get(id); return d ? HF.DEEDS.filter((w) => d[w]).map((w) => (d[w] > 1 ? t('tree.deed.n', { word: t('tree.deed.' + w), n: d[w] }) : t('tree.deed.' + w))).join(', ') : ''; };
    const stepLis = (f, i) => {
      const out = [];
      if (i === built && ST.part.rollback !== null && ST.mode !== 'sketch') out.push(el('li', { role: 'none' }, el('button', { type: 'button', className: 'pc-rollbar', title: t('app.tree.rollbar_title'), onclick: () => rollTo(ST.part.features.length) }, t('app.tree.rollbar'))));
      const r = ST.regen?.results.get(f.id) || { status: 'ok' };
      const lost = r.addonState ? t(r.addonState === 'newer' ? 'addonfeat.flag_newer' : 'addonfeat.flag_missing') : '';   // 0.12 ORS4.18
      const stoppedHere = ST.stopped?.id === f.id;   // 0.16 MW.1188: a build ended by Stop
      const flag = lost ? lost : stoppedHere ? t('ui.combine.stopped_mark') : r.status === 'error' ?t('app.tree.flag_error') : r.status === 'suppressed' ? (r.when ? '' : t('app.tree.flag_off')) : r.status === 'skipped' ? t('app.tree.flag_not_built') : r.warning ? '⚠' : '';
      // MW.653: a sketch that is not fully defined is marked before its name: (−) under, (+) over
      const solve = f.type === 'sketch' && ctx.sketchMarks ? (ST.mode === 'sketch' && ST.editing === f.id && ST.lastSolve) || r.solve : null;
      const mark = solve && { under: '(−)', over: '(+)' }[solve.status];
      const cls = ['pc-node', r.status === 'error' || r.status === 'skipped' ? 'is-error' : '', r.warning ? 'is-warn' : '', f.suppressed ? 'is-off' : '', r.when ? 'is-whenoff' : '', r.status === 'rolled' ? 'is-rolled' : '', f.type === 'sketch' && used.has(f.id) ? 'is-child' : '', multi.has(f.id) ? 'is-multi' : ''].join(' ');
      const val = treeValue(f, f3, PU.current() || PU.places() !== null ? { show: (v) => PU.show(v, 'length'), mark: PU.current()?.style === 'fraction' ? '' : PU.markOf() } : null);   // 0.15 MW.620: lengths in the part's unit
      const b = el('button', {
        type: 'button', role: 'treeitem', className: cls, dataset: { id: f.id }, 'aria-selected': String((ST.sel?.kind === 'feature' && ST.sel.id === f.id) || multi.has(f.id)),
        title: r.message || r.warning || (r.when ? t('when.tree.off', { when: f.buildWhen }) : '') || (f.type === 'sketch' && r.solve ? sketchStateWord(r.solve) : P.FEATURE_LABELS[f.type]),
        onclick: (e) => { if ((e.shiftKey || e.ctrlKey || e.metaKey) && ST.mode === 'model') { pickMany(f.id, e); return; } ST.hsel = []; if (!window.ccState?.select([{ kind: 'feature', id: f.id }])) selectFeature(f.id); },   // 0.11 UI.25: the tree row goes through the one state
        // a double-click on the value (or on a row with nothing else to open) edits the value in the row (0.6 PU.5)
        ondblclick: (e) => { if (ctx.MAIN_NUMBER[f.type] && (e.target.closest('.pc-node-val') || (f.type !== 'sketch' && !ctx.PICKERS.has(f.type)))) editTreeValue(f.id); else if (f.type === 'sketch') editSketch(f.id); else if (ctx.PICKERS.has(f.type)) startPick(f.id); },
        draggable: ST.mode === 'model' && !asked, ondragstart: (e) => { dragId = f.id; e.dataTransfer?.setData('text/plain', f.id); }, ondragend: () => { dragId = null; clearDrop(); },
        ondragover: (e) => dragOverStep(e, f.id), ondragleave: clearDrop, ondrop: (e) => dropOnStep(e, f.id),
        onpointerenter: (e) => { if (e.pointerType !== 'touch') ctx.preview?.point(f.id); }, onpointerleave: () => ctx.preview?.hide(),
        oncontextmenu: (e) => ctx.look?.menu(e, f.id),   // 0.14 MW.324: Save this step as a new part · Export this step
      // i18n-ignore: icon class name
      }, el('i', { className: 'bi bi-' + (r.status === 'error' ? 'exclamation-triangle-fill' : (f.type === 'addonfeature' && lookupFeatureType(f.addon, f.kind)?.def.icon) || ctx.ICONS[f.type]),'aria-hidden': 'true' }), el('span', { className: 'pc-node-name' }, f.type === 'sketch' && f.color ? el('span', { className: 'pc-sk-dot', role: 'img', 'aria-label': t('skcolor.dot'), style: 'background:' + f.color, dataset: { skDot: f.color } }) : null, mark ? el('span', { className: 'pc-sk-mark', title: sketchStateWord(solve), dataset: { skMark: solve.status } }, mark + ' ') : null, f.name, deedWords(f.id) ? el('span', { className: 'pc-node-deed', dataset: { deed: HF.DEEDS.find((w) => deeds.get(f.id)[w]) } }, ' ' + deedWords(f.id)) : null),
      el('span', { className: 'pc-node-val', title: val && ctx.MAIN_NUMBER[f.type] ? t('app.tree.val_title') : null }, val), el('span', { className: 'pc-node-flag' }, f.type === 'sketch' && f.nopick ? el('i', { className: 'bi bi-cursor', role: 'img', 'aria-label': t('nopick.tree'), title: t('nopick.tree'), dataset: { noPickMark: f.id } }) : null, f.buildWhen ? el('i', { className: 'bi bi-question-diamond pc-when-mark', role: 'img', 'aria-label': t(r.when ? 'when.tree.off' : 'when.tree.on', { when: f.buildWhen }), title: t(r.when ? 'when.tree.off' : 'when.tree.on', { when: f.buildWhen }), dataset: { whenMark: r.when ? 'off' : 'on' } }) : null, flag));   // i18n-ignore: icon class names
      if (f.type === 'sketch' && ST.mode === 'model') {   // 0.16 MW.1132: an eye on the sketch's row hides it in the 3D view (display only)
        const off = f.hidden === true, tip = t(off ? 'sketchhide.show' : 'sketchhide.hide', { name: f.name });
        const eye = el('button', { type: 'button', className: 'pc-fbtn pc-sk-eye' + (off ? ' is-off' : ''), title: tip, 'aria-label': tip, 'aria-pressed': String(off), dataset: { skHide: f.id }, onclick: (e) => { e.stopPropagation(); ctx.commitView(t(off ? 'folders.undo.show' : 'folders.undo.hide'), () => setSketchesHidden(ST.part.features, [f.id], !off)); ctx.show3DSketches(); renderTree(); } }, el('i', { className: 'bi bi-' + (off ? 'eye-slash' : 'eye'), 'aria-hidden': 'true' }));   // i18n-ignore: icon class name
        out.push(el('li', { role: 'none', className: 'pc-sk-li' }, b, eye));
      } else out.push(el('li', { role: 'none' }, b));
      if (stoppedHere) out.push(el('li', { role: 'none' }, el('button', { type: 'button', className: 'pc-rollbar', dataset: { retryStopped: f.id }, onclick: () => ST.retryStopped?.() }, t('ui.combine.retry'))));
      return out;
    };
    const shownIds = new Set(ST.part.features.filter(pass).map((f) => f.id));
    const issue = (id) => { const r = ST.regen?.results.get(id); return r && (r.status === 'error' || r.status === 'skipped' || r.warning); };
    const rowsList = HF.rows(ST.part, (id) => (asked && shownIds.has(id)) || (id === ST.part.features[built]?.id && ST.part.rollback !== null));   // a match, or the rollback bar, shows its folder open (stored state unchanged)
    for (let k = 0; k < rowsList.length; k++) {
      const row = rowsList[k];
      if (row.kind === 'step') { if (row.in) continue; const f = P.featureById(ST.part, row.id); if (pass(f)) items.push(...stepLis(f, at.get(f.id))); continue; }
      const fo = row.folder, hit = row.ids.filter((id) => shownIds.has(id));
      if (asked && !hit.length) continue;
      const gone = folderHidden(ST.part, row.ids, ctx.bodyIds);
      const bad = row.ids.some(issue), allOff = row.ids.every((id) => P.featureById(ST.part, id).suppressed);
      const kids = el('ul', { role: 'group', className: 'pc-fgroup', hidden: !row.open });
      if (row.open) for (const id of row.ids) { const f = P.featureById(ST.part, id); if (pass(f)) for (const li of stepLis(f, at.get(id))) kids.append(li); }
      const label = row.open ? t('folders.close', { name: fo.name }) : t('folders.open', { name: fo.name });
      const fb = (cls, icon, title, fn) => el('button', { type: 'button', className: 'pc-fbtn ' + cls, title, 'aria-label': title, onclick: (e) => { e.stopPropagation(); fn(); } }, el('i', { className: 'bi bi-' + icon, 'aria-hidden': 'true' }));   // i18n-ignore: icon class name
      const head = el('div', { className: 'pc-folder-row' },
        el('button', { type: 'button', className: 'pc-fbtn pc-twist', dataset: { twist: fo.id }, title: label, 'aria-label': label, 'aria-expanded': String(row.open), disabled: asked, onclick: (e) => { e.stopPropagation(); setFolderOpen(fo.id, !fo.open); } }, el('i', { className: 'bi bi-chevron-' + (row.open ? 'down' : 'right'), 'aria-hidden': 'true' })),   // i18n-ignore: icon class name
        el('button', {
          type: 'button', role: 'treeitem', className: 'pc-node pc-folder' + (bad ? ' is-warn' : ''), dataset: { folder: fo.id }, 'aria-expanded': String(row.open), 'aria-selected': 'false', 'aria-label': fo.name + ', ' + t('folders.count', { n: row.ids.length }),
          onclick: () => { setFolderOpen(fo.id, !fo.open); if (fo.use && ST.mode === 'model') selectFeature(row.ids[0]); }, ondblclick: (e) => { e.preventDefault(); renameFolder(fo.id); },
          ondragover: (e) => { if (dragId) { e.preventDefault(); e.currentTarget.classList.add('is-drop'); } }, ondragleave: (e) => e.currentTarget.classList.remove('is-drop'),
          ondrop: (e) => { e.preventDefault(); e.currentTarget.classList.remove('is-drop'); const id = dragId; dragId = null; if (id) dropOnFolder(id, fo.id); },
        // i18n-ignore: icon class name
        }, el('i', { className: 'bi bi-folder' + (row.open ? '2-open' : ''), 'aria-hidden': 'true' }), el('span', { className: 'pc-node-name' }, fo.name)),
        bad ? el('span', { className: 'pc-fflag', title: t('folders.flag_issue') }, '⚠') : null,
        el('span', { className: 'pc-fcount', title: t('folders.count', { n: row.ids.length }) }, String(row.ids.length)),
        fb('pc-f-hid', gone ? 'eye-slash' : 'eye', gone ? t('folders.show_all_view') : t('folders.hide_all_view'), () => hideFolder(row.ids, !gone)),   // 0.16 MW.1132
        fb('pc-f-sup', allOff ? 'toggle-off' : 'toggle-on', allOff ? t('folders.unsuppress_all') : t('folders.suppress_all'), () => suppressIds(row.ids, !allOff)),
        fb('pc-f-ung', 'box-arrow-up', t('folders.ungroup_row'), () => ungroupFolder(fo.id)),
        fb('pc-f-del', 'trash', t('folders.delete_row'), () => deleteFolder(fo.id)));
      items.push(el('li', { role: 'none', className: 'pc-folder-li' }, head, kids));
    }
    if (asked) search.shown(shownIds.size, ST.part.features.length); else search.shown(0, 0);
    {   // 0.14 MW.386: the count, and Select all matches (the steps that match, ready for the bar's Suppress, Group or Delete)
      const hit = ST.part.features.filter((f) => shownIds.has(f.id)).map((f) => f.id);
      search.found(asked ? q.text : '', t('tree.search.steps_found', { n: hit.length }), hit.length ? () => { ST.hsel = hit; ST.sel = { kind: 'feature', id: hit[0] }; ST.pick = null; renderAll(); status(t('tree.search.selected', { n: hit.length })); } : null);
    }
    renderBar(multi);
    if (asked) {   // a search or filter lists the steps that match, without the planes
      const first = items.findIndex((li) => li.querySelector?.('[data-id]'));
      items.splice(0, first < 0 ? items.length : first);
      if (first < 0) items.push(el('li', { role: 'none', className: 'pc-muted' }, t('tree.search.none', { query: q.text.trim() || t('tree.filter.label') })));
    }
    if (!ST.part.features.length) items.push(el('li', { role: 'none', className: 'pc-muted' }, t('app.tree.no_features')));
    if (!asked) items.push(...spotLis(), ...(ST.annot?.treeLis() || []), ...(ST.conn?.treeLis() || []));   // 0.14 MW.405: the Annotations folder
    swapChildren(ui.tree, items);
    ctx.look?.refresh();   // 0.14 MW.324: the history slider
  }

  /** 0.15 MW.802: [[body id, its name]] of the bodies on screen, or [] when this build cannot say which steps made which. */
  function bodyChoices() {
    if (!HF.knowsBodies(ST.regen?.results)) return [];
    return (ST.regen.bodies || []).map((b) => [b.id, bodyLabel(ST.part, b.id)]);
  }
  /** Right-click a body › Show its steps (the body list and the body's menu in the view). */
  function showBodySteps(id) {   // one id or a list (0.16 MW.1046)
    const want = (Array.isArray(id) ? id : [id]).filter((x) => bodyChoices().some(([b]) => b === x));
    if (ST.mode !== 'model' || !want.length) return;
    search.bodies(bodyChoices());
    if (want.length === 1) { search.showBody(want[0]); status(t('tree.filter.body_on', { name: bodyLabel(ST.part, want[0]) })); return; }
    search.showBodies(want);
    const names = want.map((x) => bodyLabel(ST.part, x)), shown = names.slice(0, 3).join(', ');
    status(t('tree.filter.bodies_on', { names: names.length > 3 ? shown + t('tree.filter.bodies_more', { n: names.length - 3 }) : shown }));
  }

  const sketchStateWord = (s) => ({ full: () => t('app.sketch.state_full'), under: () => t('app.sketch.state_under_title', { n: s.dof }), over: () => t('app.sketch.state_over'), empty: () => t('app.sketch.state_empty') }[s.status]?.());

  function selectFeature(id) {
    if (ST.mode === 'sketch') { if (id !== ST.editing) { exitSketch(); } else return; }
    if (ST.mode === 'pick') { if (id !== ST.editing) endPick(); else return; }
    if (ST.mode === 'drawing') ctx.leaveDrawing();
    ST.sel = { kind: 'feature', id };
    ST.view.setPlaneState(null, null);
    renderAll();
    announcePick();
  }
  // 0.8 SC.5 (part-model_PART_4): the picked feature is announced to the page (SuperCad Studio hears `cc-pick`); a pick from another panel
  // comes back through window.ccPickApply(refs). Both are inert outside Super.
  function announcePick() {
    try { window.dispatchEvent(new CustomEvent('cc-pick', { detail: { app: 'partcraft', ids: ST.sel && ST.sel.kind === 'feature' ? [String(ST.sel.id)] : [] } })); } catch { /* no window */ }
  }
  const pickApply = (refs) => {
    const r = (refs || []).find((x) => P.featureById(ST.part, x.id) || P.featureById(ST.part, Number(x.id)));
    if (!r) return false;
    selectFeature(P.featureById(ST.part, r.id) ? r.id : Number(r.id)); return true;
  };
  window.ccPickApply = pickApply;
  // SC.5 (sc-r5-select): the same adapter by app name (several apps share one page in Super), with a clear (the app's own Select none, in the model only)
  (window.ccPickers = window.ccPickers || {}).partcraft = { apply: pickApply, get: () => ({ ids: ST.sel && ST.sel.kind === 'feature' ? [String(ST.sel.id)] : [] }), clear: () => { if (ST.mode === 'model' && ST.sel?.kind === 'feature') ctx.modelEdit('select-none'); return true; } };

  /** Edit a feature's main value in its history row (0.6 PU.5): a box over the row's value; Enter (or leaving it) hands the
   *  text to the feature's main box in the properties panel — the same limits, =expressions and one undo step — Esc keeps
   *  the old value. */
  function editTreeValue(id) {
    const f = P.featureById(ST.part, id), main = f && (f.type === 'fillet' && f.by === 'width' ? 'w' : ctx.MAIN_NUMBER[f.type]);
    if (!main || ST.mode === 'assembly') return false;
    if (ST.sel?.kind !== 'feature' || ST.sel.id !== id || ST.mode !== 'model') selectFeature(id);
    const src = ui.props.querySelector(`[data-param-key="${id}.${main}"]`);
    const row = ui.tree.querySelector(`.pc-node[data-id="${id}"]`);
    if (!src || src.disabled || !row) { status(t('app.tree.val_none', { name: f.name })); return false; }
    const li = row.parentElement;
    const inp = el('input', { type: 'text', className: 'pc-input pc-node-edit', value: src.value, inputMode: 'decimal', autocomplete: 'off', spellcheck: false, 'aria-label': t('app.tree.val_label', { name: f.name, what: PARAM_FIELDS[f.type]?.[main]?.label || main }) });
    let done = false;
    const finish = (set) => {
      if (done) return;
      done = true;
      const v = inp.value.trim();
      inp.remove(); row.classList.remove('is-editing');
      if (set && v && v !== src.value && src.isConnected) { src.value = v; src.dispatchEvent(new Event('change', { bubbles: true })); }
      const back = () => { if (!document.activeElement || document.activeElement === document.body || !document.activeElement.isConnected) ui.tree.querySelector(`.pc-node[data-id="${id}"]`)?.focus(); };
      (ui.tree.querySelector(`.pc-node[data-id="${id}"]`) || row).focus();
      built().then(back);   // the exact kernel answers later and redraws the history: the row keeps the focus
    };
    inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); finish(true); } else if (e.key === 'Escape') { e.preventDefault(); finish(false); } });
    ctx.complete?.(inp);   // MW.4
    inp.addEventListener('blur', () => finish(true));
    row.classList.add('is-editing');
    li.append(inp);
    inp.focus(); inp.select();
    status(t('app.tree.val_editing', { name: f.name }), true);
    return true;
  }

  ui.tree.addEventListener('keydown', (e) => {
    const b = e.target.closest('.pc-node');
    if (!b) return;
    if (e.key === 'F2' && b.dataset.folder) { e.preventDefault(); renameFolder(b.dataset.folder); return; }
    if (e.key === 'F2' && b.dataset.id) { e.preventDefault(); editTreeValue(b.dataset.id); return; }
    // an assembly's group row: → opens it, ← closes it
    const open = b.getAttribute('aria-expanded') ?? b.parentElement.querySelector('[data-twist]')?.getAttribute('aria-expanded');
    if ((e.key === 'ArrowRight' && open === 'false') || (e.key === 'ArrowLeft' && open === 'true')) {
      const id = b.parentElement.querySelector('[data-twist]')?.dataset.twist, key = ['family', 'sub'].find((k) => b.dataset[k]), val = b.dataset[key];
      e.preventDefault(); b.parentElement.querySelector('[data-twist]')?.click();
      if (id && key) ui.tree.querySelector(`.pc-node[data-${key}="${CSS.escape(val)}"]`)?.focus();
      return;
    }
    const all = [...ui.tree.querySelectorAll('.pc-node')];
    const i = all.indexOf(b);
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); if (b.dataset.id) { if (ST.sel?.id !== b.dataset.id) selectFeature(b.dataset.id); moveSelected(e.key === 'ArrowUp' ? -1 : 1); } return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); all[Math.max(0, Math.min(all.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]?.focus(); }
  });

  // ---------------------------------------------------------------- facts
  function renderFacts() {
    if (ST.mode === 'assembly') { ctx.renderAsmFacts(); return; }
    const s = ST.regen?.stats;
    const errs = ST.regen ? [...ST.regen.results.values()].filter((r) => r.status === 'error').length : 0;
    if (!s) { fillDl(ui.facts, [[t('app.facts.solid'), ST.M ? t('app.facts.none_yet') : t('app.facts.loading_kernel')], [t('app.facts.features'), ST.part.features.length], [t('app.facts.failing'), errs || '']]); return; }
    const size = PU.measureWords(s.bbox.max.map((v, i) => v - s.bbox.min[i]), 1, f3);   // 0.15 MW.620: in the part's unit
    fillDl(ui.facts, [
      [t('app.facts.volume'), PU.measureWords(s.volume, 3, f3)], [t('app.facts.area'), PU.measureWords(s.area, 2, f3)], [t('app.facts.size'), size],
      [t('app.facts.through_holes'), s.bodies === 1 ? String(s.genus) : ''], [t('app.facts.bodies'), s.bodies], [t('app.facts.triangles'), s.tris.toLocaleString('en-US')],
      [t('app.facts.features'), ST.part.features.length], [t('app.facts.failing'), errs || ''],
    ]);
  }

  return { renderTree, sketchStateWord, selectFeature, announcePick, renderFacts, showBodySteps, canShowBodySteps: () => ST.mode === 'model' && bodyChoices().length > 0, clearTreeSearch: () => search.clear(), deleteSteps };
}

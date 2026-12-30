/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-define-ui.js: the screens of MW.233: the Fully define dialog (sketch-define.js plans it), the offer shown when a sketch
 * that is not fully defined is finished, and the right-click menu of an Offset dimension.
 * mountSketchDefine(ctx) → { open(), offer(featureId, solve), sync(), dimMenu(cid, x, y) }. Called once by partcraft.js.
 */
import { t } from './i18n.js';
import * as S from './sketch.js';
import * as SD from './sketch-define.js';
import * as P from './part.js';
import { solveSketch } from './solver.js';
import { setLabel } from './sketchview.js';
import { toggleDriven } from './sketch-entry-ui.js';
import { el } from './ui-util.js';

const ROWS = 300;   // a longer list is cut short on screen (all of it is still added)

export function mountSketchDefine({ ST, root, editor, settings, ask, status, sketchCommit, editingFeature, editSketch, f3, entityName }) {
  let bar = null, barFor = null, menu = null;

  // ---------------------------------------------------------------- the dialog

  async function open() {
    const f = editingFeature();
    if (!f) return;
    hide();
    if (editor.tool !== 'select') editor.setTool('select');
    const sk = f.sketch;
    const now = solveSketch(S.clone(sk));
    if (now.status === 'empty' || !sk.entities.length) { status(t('define.status_empty')); return; }
    if (now.status === 'over') { status(t('define.status_over'), true); return; }
    if (now.status === 'full') { status(t('define.status_full')); return; }

    const picked = [...editor.sel].find((id) => S.byId(sk, id)?.type === 'point' && id !== S.ORIGIN);
    const opts = { tol: { ...SD.TOL }, anchor: picked || null, straighten: false, skip: new Set() };
    const dimSkip = new Set();
    let plan = null;
    const body = el('div', { className: 'pc-define' });
    const label = (it) => {
      const names = it.refs.map((r) => entityName(sk, r)).join(', ');
      const what = it.value === undefined ? S.CONSTRAINTS[it.type].label : S.describe({ type: it.type, value: it.value }, f3);
      return t(it.nearly ? 'define.item_moves' : 'define.item', { what, names });
    };
    /** What is still free after adding the ticked items: { dof, names } (names only for sketches small enough to solve twice). */
    const leftOver = () => {
      // everything ticked reaches zero: nothing to name, and no need to solve the sketch again
      if (plan.curves > 400 || (!dimSkip.size && !plan.dofAfter)) return { dof: plan.dofAfter + dimSkip.size, names: [] };
      const trial = S.clone(sk);
      SD.apply(trial, plan, { skip: new Set(dimSkip) });
      const r = solveSketch(trial);
      const names = trial.entities.filter((e) => e.type !== 'point' && !r.determined.has(e.id)).map((e) => entityName(trial, e.id));
      return { dof: r.dof, names };
    };
    const after = el('p', { className: 'pc-note', dataset: { defineDof: '' } });
    const showAfter = () => {
      const l = leftOver();
      after.textContent = t('define.dof', { before: plan.dofBefore, after: l.dof })
        + (l.dof > 0 ? ' ' + t('define.left', { n: l.dof }) + (l.names.length ? ' ' + t('define.left_names', { names: l.names.slice(0, 8).join(', ') + (l.names.length > 8 ? ' …' : '') }) : '') : '');
    };
    const list = (kind, items, on, toggle) => {
      const rows = items.slice(0, ROWS).map((it) => el('li', {}, el('label', { className: 'pc-check' },
        el('input', { type: 'checkbox', checked: on(it), dataset: { defineItem: it.key }, onchange: (e) => toggle(it, e.target.checked) }), ' ', label(it))));
      return el('div', { className: 'pc-define-list' }, el('p', { className: 'pc-props-sub' }, t('define.' + kind, { n: items.length })),
        items.length ? el('ul', { className: 'pc-list', dataset: { defineList: kind } }, ...rows) : el('p', { className: 'pc-note' }, t('define.none')),
        items.length > ROWS ? el('p', { className: 'pc-note' }, t('define.more', { n: items.length - ROWS })) : null);
    };
    const num = (key) => el('label', { className: 'pc-define-tol' }, t('define.tol_' + key), el('input', { type: 'number', className: 'pc-input', min: 0, step: key === 'angle' || key === 'rel' ? 0.1 : 0.005, value: String(opts.tol[key]), dataset: { defineTol: key }, onchange: (e) => { const v = Number(e.target.value); if (Number.isFinite(v) && v >= 0) opts.tol[key] = v; render(); } }));
    let tolOpen = false;
    function render() {
      plan = SD.plan(sk, opts);
      const keys = new Set(plan.dimensions.map((d) => d.key));
      for (const k of dimSkip) if (!keys.has(k)) dimSkip.delete(k);
      const parts = [after];
      if (plan.limited) parts.push(el('p', { className: 'pc-note' }, t('define.limited', { n: SD.LIMIT })));
      if (plan.moved > 1e-9) parts.push(el('p', { className: 'pc-note', dataset: { defineMoved: '' } }, t('define.moved', { d: f3(plan.moved) })));
      parts.push(el('label', { className: 'pc-check' }, el('input', { type: 'checkbox', checked: opts.straighten, disabled: plan.straightenOff, dataset: { defineStraighten: '' }, onchange: (e) => { opts.straighten = e.target.checked; render(); } }), ' ', t(plan.straightenOff ? 'define.straighten_off' : 'define.straighten', { n: SD.STRAIGHTEN_LIMIT })));
      const tols = el('details', { className: 'pc-define-tols', open: tolOpen, ontoggle: () => { tolOpen = tols.open; } }, el('summary', {}, t('define.tolerances', { angle: opts.tol.angle, rel: opts.tol.rel, abs: opts.tol.abs, point: opts.tol.point })), el('div', { className: 'pc-define-tolrow' }, num('angle'), num('rel'), num('abs'), num('point')));
      parts.push(tols);
      if (plan.anchorChoices.length) {
        parts.push(el('label', { className: 'pc-define-tol' }, t('define.anchor'), el('select', { className: 'pc-input', dataset: { defineAnchor: '' }, onchange: (e) => { opts.anchor = e.target.value; render(); } },
          ...plan.anchorChoices.slice(0, 500).map((id) => { const q = S.pointXY(sk, id); return el('option', { value: id, selected: id === plan.anchor }, entityName(sk, id) + ' (' + f3(q[0]) + ', ' + f3(q[1]) + ')'); }))));
      }
      parts.push(list('relations', plan.relations, (r) => r.on, (r, on) => { if (on) opts.skip.delete(r.key); else opts.skip.add(r.key); render(); }));
      parts.push(list('dimensions', plan.dimensions, (d) => !dimSkip.has(d.key), (d, on) => { if (on) dimSkip.delete(d.key); else dimSkip.add(d.key); showAfter(); }));
      showAfter();
      const at = body.scrollTop;
      body.replaceChildren(...parts);
      body.scrollTop = at;
    }
    render();
    const pick = await ask({ title: t('define.title'), body, wide: true, buttons: [['ok', t('define.accept'), 'pc-btn btn-plot btn-xs-cc is-primary'], ['cancel', t('define.cancel'), 'pc-btn btn-line btn-xs-cc']] });
    if (pick !== 'ok' || editingFeature() !== f) return;
    const before = plan.dofBefore;
    let got = null;
    try {
      sketchCommit(t('define.undo'), (s2) => { got = SD.apply(s2, plan, { skip: dimSkip }); place(s2, got.made); });
    } catch (err) { status(err.message); return; }
    editor.sel.clear(); editor.draw();
    const s = ST.lastSolve;
    if (s && !s.conflicts.length && !s.redundant.length) status(t(s.dof ? 'define.done_left' : 'define.done', { r: got.relations, d: got.dimensions, before, after: s.dof }), true);
  }

  /** Horizontal distances in a row of their own below the sketch, vertical ones left of it, so the labels do not sit on each other. */
  function place(sk, ids) {
    const b = S.bounds(sk);
    if (!b) return;
    const step = 0.07 * Math.max(1, S.extent(sk));
    let h = 0, v = 0;
    for (const id of ids) {
      const c = sk.constraints.find((k) => k.id === id);
      if (!c || (c.type !== 'hdistance' && c.type !== 'vdistance')) continue;
      const a = S.pointXY(sk, c.refs[0]), z = S.pointXY(sk, c.refs[1]);
      setLabel(sk, c, c.type === 'hdistance' ? [(a[0] + z[0]) / 2, b.y0 - step * ++h] : [b.x0 - step * ++v, (a[1] + z[1]) / 2]);
    }
  }

  // ---------------------------------------------------------------- the offer when a sketch is finished

  function hide() { bar?.remove(); bar = null; barFor = null; }

  /** The sketch `id` was just finished with this solve: offer to fully define it (never done without the click). */
  function offer(id, solve) {
    hide();
    const f = P.featureById(ST.part, id);
    if (!settings.offerDefine || !f || solve?.status !== 'under' || !f.sketch.entities.some((e) => e.type !== 'point')) return;
    barFor = { part: ST.part, f, n: ST.part.features.length };
    bar = el('div', { className: 'pc-offer', role: 'status', dataset: { defineOffer: '' } },
      el('span', {}, t('define.offer', { name: f.name })),
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { defineYes: '' }, onclick: () => { const want = barFor; hide(); if (!want || ST.part !== want.part || !ST.part.features.includes(want.f)) return; editSketch(want.f.id); open(); } }, t('define.title')),
      el('button', { type: 'button', className: 'pc-linkbtn', 'aria-label': t('define.dismiss'), dataset: { defineNo: '' }, onclick: hide }, '×'));
    root.append(bar);
  }

  /** Drop the offer once the person has moved on: another mode, a feature added or removed, another part. */
  function sync() { if (bar && (ST.mode !== 'model' || ST.part !== barFor.part || ST.part.features.length !== barFor.n || !ST.part.features.includes(barFor.f))) hide(); }

  // ---------------------------------------------------------------- the Offset dimension's right-click menu

  function closeMenu() {
    if (!menu) return;
    menu.remove(); menu = null;
    window.removeEventListener('pointerdown', outside, true);
    window.removeEventListener('keydown', escape, true);
  }
  const outside = (e) => { if (menu && !menu.contains(e.target)) closeMenu(); };
  const escape = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMenu(); editor.host.refocus?.(); }
    else if ((e.key === 'Enter' || e.key === ' ') && menu?.contains(e.target)) e.stopPropagation();   // MW.1758: the focused entry's key, not the tool's
  };

  function dimMenu(cid, x, y) {
    closeMenu();
    const c = editingFeature()?.sketch.constraints.find((k) => k.id === cid);
    if (!c) return;
    const item = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', role: 'menuitem', dataset: { dimToggle: '' }, onclick: () => { closeMenu(); toggleDriven(editor, cid); editor.host.changed(); editor.draw(); } }, t(c.driven ? 'app.btn.make_driving' : 'app.btn.make_reference'));
    menu = el('div', { className: 'pc-dimmenu', role: 'menu', style: `left:${Math.round(x)}px;top:${Math.round(y)}px` }, item);
    root.append(menu);
    item.focus();
    window.addEventListener('pointerdown', outside, true);
    window.addEventListener('keydown', escape, true);
  }

  // 0.16 MW.1251: a right click on a rectangle: a level one can be freed to turn, a free one made level
  function rectMenu(st, x, y) {
    closeMenu();
    const mode = st.level ? 'free' : 'level';
    const item = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', role: 'menuitem', dataset: { rectTurn: mode }, onclick: () => { closeMenu(); editor.turnRect(st.lines, mode); editor.host.refocus?.(); } }, t(st.level ? 'ui.sketch.rect.free' : 'ui.sketch.rect.level'));
    menu = el('div', { className: 'pc-dimmenu', role: 'menu', style: `left:${Math.round(x)}px;top:${Math.round(y)}px` }, item);
    root.append(menu);
    item.focus();
    window.addEventListener('pointerdown', outside, true);
    window.addEventListener('keydown', escape, true);
  }

  // 0.16 MW.1758: a right click (or a long press) while something is half drawn: Finish keeps what can be kept, Cancel drops it
  function stepMenu(x, y, { finish, cancel }) {
    closeMenu();
    const item = (key, label, fn) => el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc d-block w-100', role: 'menuitem', dataset: { [key]: '' }, onclick: () => { closeMenu(); fn(); editor.host.refocus?.(); } }, label);
    menu = el('div', { className: 'pc-dimmenu', role: 'menu', style: `left:${Math.round(x)}px;top:${Math.round(y)}px`, dataset: { stepMenu: '' }, oncontextmenu: (e) => e.preventDefault() },
      item('stepFinish', t('ui.sketch.stepmenu.finish'), finish), item('stepCancel', t('ui.sketch.stepmenu.cancel'), cancel));
    root.append(menu);
    menu.firstChild.focus();
    window.addEventListener('pointerdown', outside, true);
    window.addEventListener('keydown', escape, true);
  }

  return { open, offer, sync, hide, dimMenu, rectMenu, stepMenu, closeMenu };
}

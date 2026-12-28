/* SPDX-License-Identifier: Apache-2.0 */
/**
 * named-views-panel.js — the Views panel (0.16 MW.1132): a section in the left panel, opened from View › Views, with a row per saved
 * view: a small picture (or its number), the name, and Go, Rename, Update, Move up, Move down, Delete, Show in every open part (0.16 MW.1385). It draws from the same list
 * as the menu (named-views-ui.js calls sync() whenever the menu's list is drawn). Keys on a row: arrows move, Enter goes, F2
 * renames, Delete asks first. The pictures live in memory only (never in the file).
 */
import * as NV from './named-views.js';
import { t } from './i18n.js';

export function mountViewsPanel(ctx) {
  const { ST, ui, el, doc, usable, actions, thumbOf, ask } = ctx;
  const sec = ui.tools.ownerDocument.querySelector('[data-views-sec]');
  const host = sec?.querySelector('[data-views-panel-list]');
  let want = '';   // the id whose row has the focus after a redraw

  const isOpen = () => !!sec && !sec.hidden;
  function open(on = true) { if (!sec) return; sec.hidden = !on; if (on) { drawn = ''; sync(); } ST.viewsPanelOpen = on; }
  const toggle = () => open(!isOpen());
  let drawn = '';

  async function confirmDelete(v) {
    const r = await ask({ title: t('namedviews.delete.title'), text: t('namedviews.delete.text', { name: v.name }), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['delete', t('namedviews.delete'), 'pc-btn btn-plot btn-danger btn-xs-cc is-primary']] });
    if (r === 'delete') actions.remove(v.id);
  }
  function sync() {
    if (!isOpen() || !host) return;
    const views = ST.mode === 'assembly' && !ST.asm ? [] : NV.listViews(doc());
    const on = usable();
    const key = JSON.stringify([on, views.map((v) => [v.id, v.name, thumbOf(v.id) ? 1 : 0])]);
    const had = host.contains(document.activeElement) ? document.activeElement.closest('[data-vp-row]')?.dataset.vpRow : '';
    if (key === drawn) return;
    drawn = key;
    const btn = (icon, label, act, fn, disabled = false) => el('button', { type: 'button', className: 'pc-fbtn pc-vp-btn', title: label, 'aria-label': label, disabled, tabindex: -1, dataset: { vpAct: act }, onclick: (e) => { e.stopPropagation(); fn(); } }, el('i', { className: 'bi bi-' + icon, 'aria-hidden': 'true' }));   // i18n-ignore: icon class name
    const rows = views.map((v, i) => {
      const pic = thumbOf(v.id);
      const row = el('li', { className: 'pc-vp-row', role: 'option', tabindex: i === 0 ? 0 : -1, 'aria-label': v.name, 'aria-selected': 'false', dataset: { vpRow: v.id } },
        pic ? el('img', { className: 'pc-vp-pic', src: pic, alt: '', width: 48, height: 36, dataset: { vpPic: v.id } }) : el('span', { className: 'pc-vp-pic pc-vp-num', dataset: { vpNum: v.id } }, String(i + 1)),
        el('span', { className: 'pc-vp-name', title: v.name }, v.name),
        btn('eye', t('namedviews.go'), 'go', () => actions.go(v.id), !on),
        btn('pencil', t('namedviews.rename'), 'rename', () => actions.rename(v.id)),
        btn('arrow-repeat', t('namedviews.update'), 'update', () => actions.update(v.id), !on),
        btn('arrow-up', t('namedviews.up'), 'up', () => actions.move(v.id, -1), i === 0),
        btn('arrow-down', t('namedviews.down'), 'down', () => actions.move(v.id, 1), i === views.length - 1),
        btn('trash', t('namedviews.delete'), 'delete', () => confirmDelete(v)),
        btn('window-stack', t('namedviews.show'), 'show-all', () => actions.showAll(v.id)));   // MW.1385: last, so the others stay where they were
      row.addEventListener('dblclick', () => actions.go(v.id));
      row.addEventListener('click', () => row.focus());
      row.addEventListener('keydown', (e) => {
        if (e.target !== row || e.altKey || e.ctrlKey || e.metaKey) return;
        const rowsNow = [...host.querySelectorAll('[data-vp-row]')], at = rowsNow.indexOf(row);
        const focus = (n) => { const r = rowsNow[Math.max(0, Math.min(rowsNow.length - 1, n))]; if (r) { for (const x of rowsNow) x.tabIndex = -1; r.tabIndex = 0; r.focus(); } };
        if (e.key === 'ArrowDown') { e.preventDefault(); focus(at + 1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); focus(at - 1); }
        else if (e.key === 'Home') { e.preventDefault(); focus(0); }
        else if (e.key === 'End') { e.preventDefault(); focus(rowsNow.length - 1); }
        else if (e.key === 'Enter') { e.preventDefault(); actions.go(v.id); }
        else if (e.key === 'F2') { e.preventDefault(); actions.rename(v.id); }
        else if (e.key === 'Delete') { e.preventDefault(); confirmDelete(v); }
      });
      return row;
    });
    host.replaceChildren(...rows);
    sec.querySelector('[data-views-panel-empty]').hidden = rows.length > 0;
    const back = had && host.querySelector(`[data-vp-row="${CSS.escape(had)}"]`);
    if (back) { for (const x of host.querySelectorAll('[data-vp-row]')) x.tabIndex = -1; back.tabIndex = 0; back.focus(); }
  }
  sec?.querySelector('[data-views-panel-close]')?.addEventListener('click', () => open(false));
  return { open, toggle, sync, isOpen };
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * deleted-items-ui.js — the Deleted items dialog (0.14 MW.295): what was deleted from the open part, newest first, with
 * Restore and Remove per item and "Empty the list". The list and the rules are deleted-items.js; every action is one undo step.
 *
 *   mountDeletedItems({ ST, P, hist, root, el, status, rebuild, renderAll }) → { open() }
 */
import { t, locale } from './i18n.js';
import * as DI from './deleted-items.js';
import { afterChange } from './history-folders.js';

export function mountDeletedItems({ ST, P, hist, root, el, status, rebuild, renderAll }) {
  const loc = () => (locale() === 'en-XA' ? 'en' : locale());
  const when = (iso) => new Date(iso).toLocaleString(loc(), { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' });
  const PM = { readPart: P.readPart, toJSON: P.toJSON, afterChange, builtCount: P.builtCount, buildDeps: P.buildDeps };

  function why(r) {
    if (r.message === 'needs') return r.needs ? t('deleted.needs', { name: r.name, needs: r.needs }) : t('deleted.needs_gone', { name: r.name });
    if (r.message === 'exists') return t('deleted.exists');
    if (r.message === 'bad') return t('deleted.bad', { detail: r.detail });
    return t('deleted.gone');
  }

  function open() {
    if (ST.mode === 'sketch' || ST.mode === 'drawing') { status(t('deleted.model_only')); return; }
    const dlg = el('dialog', { className: 'pc-dialog', 'aria-labelledby': 'pc-del-h', dataset: { deletedItems: '' } });
    const back = document.activeElement;
    const msg = el('p', { className: 'pc-note', role: 'status', dataset: { deletedMsg: '' } });
    const list = el('div', { dataset: { deletedList: '' } });

    const touch = (label, fn) => { hist.push(ST.part, label); fn(); ST.dirty = true; };
    function draw() {
      const rows = DI.rows(ST.part, P.FEATURE_LABELS);
      const kids = rows.map((r) => el('div', { className: 'pc-deleted-row', dataset: { deletedRow: r.id }, style: 'display:flex;gap:.5rem;align-items:center;justify-content:space-between;padding:.35rem 0;border-bottom:1px solid var(--line, #8884)' },
        el('div', { style: 'min-width:0' },
          el('strong', { dataset: { deletedName: '' } }, r.name), ' ', el('span', { className: 'pc-note' }, r.kind),
          el('div', { className: 'pc-note' }, when(r.at)),
          r.along.length ? el('div', { className: 'pc-note' }, t('deleted.along', { names: r.along.join(', ') })) : null),
        el('div', { style: 'display:flex;gap:.35rem;flex:none' },
          el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { deletedRestore: r.id }, onclick: () => restoreOne(r) }, t('deleted.restore')),
          el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { deletedRemove: r.id }, onclick: () => removeOne(r) }, t('deleted.remove')))));
      list.replaceChildren(...(kids.length ? kids : [el('p', { className: 'pc-note', dataset: { deletedNone: '' } }, t('deleted.none'))]));
      empty.disabled = !rows.length;
    }
    function restoreOne(r) {
      const part = ST.part;
      const probe = { ...part, features: part.features.slice(), deleted: (part.deleted || []).slice() };   // a dry run: refusing must not leave an undo step
      const res = DI.restore(probe, r.id, PM);
      if (!res.ok) { msg.textContent = why({ ...res }); draw(); return; }
      hist.push(part, t('deleted.undo_restore'));
      const done = DI.restore(part, r.id, PM);
      ST.dirty = true; ST.sel = null;
      rebuild(); renderAll();
      msg.textContent = t('deleted.restored', { names: done.names.join(', ') });
      status(msg.textContent);
      draw();
    }
    function removeOne(r) { touch(t('deleted.undo_remove'), () => DI.remove(ST.part, r.id)); msg.textContent = t('deleted.removed', { name: r.name }); draw(); }
    const empty = el('button', { type: 'button', className: 'pc-btn btn-line btn-danger btn-xs-cc', dataset: { deletedEmpty: '' }, onclick: () => { touch(t('deleted.undo_empty'), () => DI.empty(ST.part)); msg.textContent = t('deleted.emptied'); draw(); } }, t('deleted.empty'));
    const close = el('button', { type: 'button', className: 'pc-btn btn-plot btn-xs-cc is-primary', dataset: { deletedClose: '' }, onclick: () => dlg.close() }, t('deleted.close'));

    dlg.append(
      el('div', { className: 'pc-dialog-head' }, el('h2', { className: 'pc-h', id: 'pc-del-h' }, t('deleted.title'))),
      el('div', { className: 'pc-dialog-text', style: 'max-height:60vh;overflow:auto' }, el('p', { className: 'pc-note' }, t('deleted.intro', { n: DI.LIMIT })), list, msg),
      el('div', { className: 'pc-dialog-foot' }, empty, close));
    dlg.addEventListener('close', () => { dlg.remove(); if (back?.isConnected && back.focus) back.focus({ preventScroll: true }); });
    draw();
    root.append(dlg);
    dlg.showModal();
    close.focus();
  }
  return { open };
}

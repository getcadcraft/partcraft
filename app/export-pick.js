/* SPDX-License-Identifier: Apache-2.0 */
/**
 * export-pick.js — MW.1281: which bodies an export holds, "All / Shown only / Picked only". All and Shown only are the tick
 * "Leave hidden bodies out" (part.exportVisibleOnly, saved with the part as before); Picked only is for this visit and never
 * saved. Picked = the bodies Ctrl+clicked in the body list, plus the bodies of the faces (or the body) picked on the model.
 * DOM-free except exportMenuGroup (the three choices at the top of the Export menu).
 */
import { t } from './i18n.js';

export const CHOICES = Object.freeze(['all', 'shown', 'picked']);

/** The picked bodies, in the order the part lists them. `list`: Set of ids from the body list; `multi` / `pick`: the model's picks. */
export function pickedForExport({ regen, multi = [], pick = null, list = null }) {
  const fb = regen?.faceBody;
  if (!fb) return [];
  const ids = new Set(list || []);
  for (const m of [...multi, pick]) {
    if (m?.kind === 'face' && m.face !== undefined && fb[m.face]) ids.add(fb[m.face]);
    else if (m?.kind === 'body' && m.id) ids.add(m.id);
  }
  return (regen.bodies || []).map((b) => b.id).filter((id) => ids.has(id));
}
export const choiceOf = (part, pickedOnly) => (pickedOnly ? 'picked' : part?.exportVisibleOnly === true ? 'shown' : 'all');
/** Why "Picked only" cannot be chosen (a string key), or null. */
export const pickedWhy = (regen, ids) => (!regen?.faceBody ? 'mw1281.why.one_solid' : !ids.length ? 'mw1281.why.none' : null);

/**
 * The group at the top of the Export menu; drawn again each time the menu opens. `io`: { part, regen, picked() → ids,
 * pickedOnly() → bool, choose(choice) }. → the element, or null for a part with one body.
 */
export function exportMenuGroup(el, io) {
  if ((io.regen?.bodies?.length || 0) < 2) return null;
  const box = el('div', { dataset: { exportBodies: '' }, style: 'display:flex;flex-direction:column;align-items:stretch', role: 'group', 'aria-label': t('mw1281.export.bodies') });
  const draw = () => {
    const ids = io.picked(), why = pickedWhy(io.regen, ids), now = choiceOf(io.part, io.pickedOnly());
    box.replaceChildren(el('p', { className: 'pc-note' }, t('mw1281.export.bodies')), ...CHOICES.map((c) => el('button', {
      type: 'button', role: 'menuitemradio', 'aria-checked': String(c === now), disabled: c === 'picked' && !!why, title: c === 'picked' && why ? t(why) : '', dataset: { exportChoice: c },
      onclick: (e) => { e.preventDefault(); e.stopPropagation(); io.choose(c); draw(); box.querySelector(`[data-export-choice="${c}"]`)?.focus(); },
    }, (c === now ? '✓ ' : '') + t('mw1281.export.' + c, { n: ids.length }))), ...(why ? [el('p', { className: 'pc-note', dataset: { exportWhy: '' } }, t(why))] : []));
  };
  draw();
  return box;
}

/**
 * MW.1479: the same place for an assembly: Parts: All / As saved view "…" (only when a view is saved).
 * `io`: { asm() → the assembly, choose(view id or '') }. The menu stays open and is drawn again.
 */
export function exportPartsGroup(el, io) {
  if (!io.asm()?.savedViews?.length) return null;
  const box = el('div', { dataset: { exportBodies: '', exportParts: '' }, style: 'display:flex;flex-direction:column;align-items:stretch', role: 'group', 'aria-label': t('mw1479.parts') });
  const draw = () => {
    const a = io.asm(), now = (a.savedViews || []).find((v) => v.id === a.exportSavedView)?.id || '';
    box.replaceChildren(el('p', { className: 'pc-note' }, t('mw1479.parts')), ...[{ id: '', label: t('mw1479.all') }, ...a.savedViews.map((v) => ({ id: v.id, label: t('mw1479.saved', { name: v.name }) }))].map((c) => el('button', {
      type: 'button', role: 'menuitemradio', 'aria-checked': String(c.id === now), dataset: { exportParts: c.id || 'all' },
      onclick: (e) => { e.preventDefault(); e.stopPropagation(); io.choose(c.id); draw(); box.querySelector(`[data-export-parts="${c.id || 'all'}"]`)?.focus(); },
    }, (c.id === now ? '✓ ' : '') + c.label)));
  };
  draw();
  return box;
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * new-design-ui.js — 0.15 MW.675: "New designs" in the part's Properties (two buttons) and the start of a new design. The
 * record and its rules are new-design-defaults.js; partcraft.js keeps the settings and the sketch grid.
 *   mountNewDesign({ part(), change(label, fn), settings, persist(), applySettings(), getGrid(), setGrid(on), status, redraw() })
 *     → { start(part) → part, toggles(), block(), applyRec(rec, undoKey, statusKey) }
 *   0.16 MW.1080: ctx.policyRec() → the project policy's record or null; ctx.policyBlock() → its block (project-policy-ui.js)
 *   start(part)  the part's own settings (units, material, Print clearance, a grid spacing of one's own) onto a new part
 *   apply()      0.15 MW.796: the saved default onto the open design: its settings as one undo step (ctx.change), then the toggles
 *   toggles()    the sketch grid and the Sketching ticks, for New and Close (not for the page's first design: what the
 *                person ticked since stays as they left it over a reload)
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import * as N from './new-design-defaults.js';
import { readMaterial } from './bom.js';
import * as PU from './part-units.js';
import { stepWords } from './sketch-grid.js';
import { setPrintClearance } from './threads.js';

export function mountNewDesign(ctx) {
  const rec = () => N.clean(ctx.settings.newDesignDefaults);   // the person's own default (this computer's settings)
  // 0.16 MW.1080: while a project folder holds a policy, New and Close start from its record; the person's own default is not changed
  const startRec = () => (ctx.policyRec && ctx.policyRec()) || rec();

  function start(part) { return N.applyPart(part, startRec(), readMaterial); }
  function toggles() {
    const r = startRec();
    if (!r) return;
    if (r.grid !== undefined) ctx.setGrid(r.grid);
    let changed = false;
    for (const k of N.TICKS) if (r[k] !== undefined && ctx.settings[k] !== r[k]) { ctx.settings[k] = r[k]; changed = true; }
    if (changed) { ctx.persist(); ctx.applySettings(); }
  }
  // account sync (when signed in) otherwise looks only now and then: a tab closed right after would leave the old default on the account
  const send = () => { const a = window.ccAccountSync; a?.touch?.('settings', 'app-' + a.slug); };
  function use() {
    ctx.settings.newDesignDefaults = N.take(ctx.part(), { grid: ctx.getGrid(), settings: ctx.settings });
    ctx.persist(); send(); ctx.redraw(); ctx.status(t('ndd.status.use'));
  }
  function reset() {
    ctx.settings.newDesignDefaults = null;
    PU.rememberUnits(null);   // else New would start in the unit picked last
    ctx.setGrid(false);
    ctx.persist(); send(); ctx.redraw(); ctx.status(t('ndd.status.reset'));
  }
  function apply() { applyRec(rec(), 'ndd.apply.undo', 'ndd.status.apply'); }
  /** A record onto the open design: its settings as one undo step, then the toggles (the saved default and the project policy both). */
  function applyRec(r, undoKey, statusKey) {
    if (!r) return;
    ctx.change(t(undoKey), () => {
      const part = ctx.part();
      N.applyPart(part, r, readMaterial);
      if (r.printClearance !== undefined) setPrintClearance(part, r.printClearance);   // the threads and holes that follow it too
    });
    toggles();
    ctx.redraw(); ctx.status(t(statusKey));
  }
  function savedWords(r) {
    const u = t('pc.units.' + PU.choiceOf(r.sizeUnits));
    return [t('ndd.list.units', { unit: u }),
      r.material ? t('ndd.list.material', { name: r.material.name }) : t('ndd.list.no_material'),
      r.printClearance !== undefined ? t('ndd.list.clearance', { gap: r.printClearance }) : t('ndd.list.no_clearance'),
      t(r.grid ? 'ndd.list.grid_on' : 'ndd.list.grid_off'),
      ...(r.sketchGrid ? [t('ndd.list.spacing', { step: stepWords(r.sketchGrid.step, r.sizeUnits) })] : [])].join(', ');
  }
  function block() {
    const r = rec();
    const button = (words, fn, data, off = false) => { const b = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', disabled: off, dataset: data }, words); b.addEventListener('click', fn); return b; };
    return el('div', { className: 'pc-block', dataset: { newDesignBlock: '' } },
      el('p', { className: 'pc-props-sub' }, t('ndd.title')),
      el('div', { className: 'pc-actions' }, button(t('ndd.use'), use, { newDesignUse: '' }), button(t('ndd.apply'), apply, { newDesignApply: '' }, !r), button(t('ndd.reset'), reset, { newDesignReset: '' }, !r)),
      el('p', { className: 'pc-note', dataset: { newDesignSaved: r ? 'yes' : 'no' } }, r ? t('ndd.saved', { list: savedWords(r) }) : t('ndd.none')),
      el('p', { className: 'pc-note' }, t('ndd.note')),
      ...(ctx.policyBlock ? [ctx.policyBlock()] : []),
      ...(ctx.workshopBlock ? [ctx.workshopBlock()] : []));   // MW.1776: My workshop
  }
  return { start, toggles, block, applyRec };
}

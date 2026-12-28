/* SPDX-License-Identifier: Apache-2.0 */
/**
 * step-look.js — look back through the history with a slider, and take a past step as a part of its own or as a file (0.14 MW.324).
 *
 *   const L = mountStepLook({ ST, ui, status, ask, t, X, exact, download, openText, confirmDiscard, fileBase, preview })   // partcraft.js, once
 *   L.refresh()        the history list was drawn: show or hide the slider, mark the step on show
 *   L.menu(event, id)  right-click on a step: Color… (0.16 MW.1273; not on sketches and reference geometry) · Save this step as a new part · Export this step
 *
 * The slider has one stop per step; the last stop is the part as built. Moving it draws that step with the step preview
 * (step-preview.js) and nothing else: the rollback bar, the undo list and the part are not touched. Saving builds a deep copy of
 * the part up to the step (step-copy.js); the part being worked on is only read.
 */
import { meshUnitPref } from './export-mesh.js';   // 0.16 MW.1714: the unit of mesh files
import * as P from './part.js';
import { el } from './ui-util.js';
import { stepCopy } from './step-copy.js';
import { inStepUnit } from './step-unit.js';   // MW.1740

export function mountStepLook({ colorStep, stepActs, ST, ui, status, ask, t, X, exact, download, openText, confirmDiscard, fileBase, preview }) {
  const slider = el('input', { type: 'range', min: '1', max: '1', step: '1', value: '1', className: 'pc-hslider-in', dataset: { stepSlider: '' }, 'aria-label': t('stepcopy.slider') });
  const word = el('span', { className: 'pc-hslider-word pc-muted', role: 'status' });
  const openNow = el('input', { type: 'checkbox', dataset: { stepOpen: '' } });
  const saveBtn = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { stepSave: '' }, onclick: () => saveStep(current()) }, t('stepcopy.save'));
  const expBtn = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { stepExport: '' }, onclick: (e) => exportMenu(e.currentTarget, current()) }, t('stepcopy.export'));
  const wrap = el('div', { className: 'pc-hslider', hidden: true, dataset: { stepLook: '' } },
    el('label', { className: 'pc-hslider-row' }, el('span', { className: 'pc-hslider-lab' }, t('stepcopy.slider')), slider),
    word,
    el('div', { className: 'pc-hslider-acts' }, saveBtn, el('label', { className: 'pc-hslider-open' }, openNow, ' ' + t('stepcopy.open_now')), expBtn));
  ui.tree.before(wrap);

  const n = () => ST.part.features.length;
  const idAt = (v) => ST.part.features[v - 1]?.id;
  const current = () => (+slider.value >= n() ? null : idAt(+slider.value));   // the stop at the end is the part as built: no step is picked
  let marked = null;
  function mark(id) {
    marked = id;
    for (const b of ui.tree.querySelectorAll('.is-looked')) b.classList.remove('is-looked');
    if (id) ui.tree.querySelector(`[data-id="${id}"]`)?.classList.add('is-looked');
  }
  function say(v) {
    const f = ST.part.features[v - 1];
    const s = v >= n() || !f ? t('stepcopy.look_end') : t('stepcopy.look', { n: v, total: n(), name: f.name });
    word.textContent = s; slider.setAttribute('aria-valuetext', s);
    return s;
  }
  preview.onEnd = () => {   // Esc, a click elsewhere, a rebuild: back to the part as built
    slider.value = String(n()); say(n()); mark(null); status(t('stepcopy.look_end'));
  };
  slider.addEventListener('input', async () => {
    const v = +slider.value;
    if (v >= n()) { preview.hide(true); return; }
    const id = idAt(v);
    status(say(v)); mark(id);
    const drawn = await preview.look(id);
    if (!drawn && +slider.value === v && preview.held) status(t('stepcopy.look_none', { name: P.featureById(ST.part, id)?.name || '' }));
  });

  function refresh() {
    ST.links?.refresh();   // 0.16 MW.1318: the Needs and used by card follows the selection
    const on = ST.mode === 'model' && n() >= 2;
    wrap.hidden = !on;
    if (!on) { if (preview.held) preview.hide(true); return; }
    if (+slider.max !== n()) { if (preview.held) preview.hide(true); slider.max = String(n()); slider.value = String(n()); say(n()); }
    if (preview.held) mark(marked); else mark(null);
    saveBtn.disabled = expBtn.disabled = current() === null;
  }
  slider.addEventListener('input', () => { saveBtn.disabled = expBtn.disabled = current() === null; });

  /** → { ok, id, step } or refuses with a line in the status bar. */
  function allowed(id) {
    if (ST.mode === 'assembly' || /assembly/.test(String(ST.part?.format))) { status(t('stepcopy.no_assembly')); return null; }
    const f = id && P.featureById(ST.part, id);
    if (!f) return null;
    const r = ST.regen?.results.get(f.id);
    if (r && (r.status === 'error' || r.status === 'skipped')) { status(t('stepcopy.failed', { name: f.name })); return null; }
    return f;
  }
  const safe = (s) => String(s).replace(/[^A-Za-z0-9 _.,-]+/g, '_').trim().slice(0, 120);

  async function saveStep(id) {
    const f = allowed(id);
    if (!f) return;
    const c = stepCopy(ST.part, f.id);
    if (!c.ok) { status(t(c.reason, c.vars || {})); return; }
    const file = safe(c.name) + '.partcraft.json', text = P.toJSON(c.part);
    download(text, file, 'application/json');
    status(t('stepcopy.saved', { n: c.at, total: c.of, file }));
    if (openNow.checked && await confirmDiscard()) { preview.hide(true); await openText(text, file); }
  }

  async function exportStep(id, kind) {
    const f = allowed(id);
    if (!f) return;
    const at = P.indexOf(ST.part, f.id);
    const file = safe(`${fileBase()} - ${f.name}`);
    try {
      if (kind === 'step' && ST.useExact) {
        const pt = structuredClone(ST.part); pt.rollback = at + 1 >= pt.features.length ? null : at + 1;
        const { text } = await exact.call('step', { part: pt, schema: 'AP242' });
        download(inStepUnit(text, ST.part), file + '.step', 'model/step'); status(t('stepcopy.exported', { file: file + '.step', name: f.name })); return;
      }
      const r = await preview.build(f.id, 0);
      if (!r?.mesh) { status(t('stepcopy.no_solid', { name: f.name })); return; }
      const mesh = r.mesh;
      if (kind === 'stl') download(X.stlBinary(mesh, file, { unit: meshUnitPref.get() }), file + '.stl', 'model/stl');
      else if (kind === '3mf') download(X.threeMf(mesh, file, { unit: meshUnitPref.get() }), file + '.3mf', 'model/3mf');
      else download(inStepUnit(X.stepFaceted(mesh, file).text, ST.part), file + '.step', 'model/step');
      status(t('stepcopy.exported', { file: file + '.' + (kind === 'step' ? 'step' : kind), name: f.name }));
    } catch (err) { status(t('app.export.step_failed', { error: err.message })); }
  }

  async function openAt(anchor, name, items) {
    const { openMenu } = await import('/assets/js/app-workspace-popout.js');
    const m = openMenu(anchor, name, items);
    m.ul.dataset.stepLook = '';   // a click in the menu does not end the look
    return m;
  }
  const exportItems = (id) => [['STL', 'bi-filetype-stl', () => exportStep(id, 'stl')], ['3MF', 'bi-box', () => exportStep(id, '3mf')], [ST.useExact ? 'STEP' : t('stepcopy.step_faceted'), 'bi-file-earmark-code', () => exportStep(id, 'step')]];
  function exportMenu(anchor, id) { if (id) openAt(anchor, t('stepcopy.export'), exportItems(id)); }

  async function menu(e, id) {
    if (ST.mode !== 'model') return;
    e.preventDefault();
    const f = P.featureById(ST.part, id), at = { x: e.clientX, y: e.clientY }, row = e.currentTarget?.closest?.('button.pc-node');   // MW.1542: the row asked on
    const anchor = el('span', { style: `position:fixed;left:${e.clientX}px;top:${e.clientY}px;width:0;height:0` });
    document.body.append(anchor);
    const m = await openAt(anchor, f?.name || '', [...(f && stepActs ? stepActs(f) : []), ...(f && !f.linked && ST.renameRow && !(f.type === 'sketch' && row && ui.tree.contains(row)) ? [[t('mw1542.rename'), 'bi-pencil', () => setTimeout(() => ST.renameRow(f.id, row), 0)]] : []), ...(f && ST.isolate && f.type !== 'sketch' ? [[t('mw1274.isolate'), 'bi-eye', () => ST.isolate.start(ST.isolate.selection(id))]] : []), ...(f && colorStep && !['sketch', 'plane', 'axis', 'point'].includes(f.type) ? [[t('stepcolor.menu'), 'bi-palette', () => colorStep(id)]] : []), [t('stepcopy.save'), 'bi-save', () => saveStep(id)], [t('stepcopy.export'), 'bi-box-arrow-up', () => exportMenu(anchor, id)], ...(ST.notes?.addOn && f ? [[t('ui.notes.add_feature'), 'bi-chat-square-text', () => ST.notes.addOn({ kind: 'feature', ref: { feature: id } }, { x: at.x, y: at.y })]] : []), ...(f && ST.links ? [[t('mw1318.menu'), 'bi-diagram-3', () => ST.links.open(id)]] : [])]);   // 0.16 MW.1148: Add note
    m.ul.dataset.stepMenu = id;
    m.onClose = () => setTimeout(() => anchor.remove(), 500);
  }

  return { refresh, menu, saveStep, exportStep };   // stepActs(f) (0.16 MW.1336): Suppress and Roll back to here, at the top of the menu
}

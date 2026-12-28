/* SPDX-License-Identifier: Apache-2.0 */
/**
 * pptx-ui.js — Export › Presentation (.pptx) (MW.1661): the window, the choices kept with the document, the file saved by the same
 * route as the other exports.
 *
 *   mountPptx({ el, ask, status, download, app, doc, changed, menuButton }) → { open, sync }
 *     app: what pptx-make.js takes; doc(): the part or assembly open; changed(): the choices changed (the file is unsaved)
 */
import { presentationOf, PPTX_MIME } from './pptx-make.js';
import { cleanDeckChoices, DEFAULT_CHOICES } from './pptx-choices.js';
import { tw } from './pptx-words.js';
import { t } from './i18n.js';

export function mountPptx({ el, ask, status, download, app, doc, changed, menuButton }) {
  if (menuButton) { menuButton.textContent = tw('pptx.menu'); menuButton.title = tw('pptx.menu.title'); }

  /** The menu item is greyed in a drawing sheet (and while a sketch or a pick is open), with the reason. */
  function sync() {
    if (!menuButton) return;
    const mode = app.mode(), why = mode === 'drawing' ? tw('pptx.not_in_drawing') : mode === 'model' || mode === 'assembly' ? '' : tw('pptx.not_now');
    menuButton.disabled = !!why;
    const title = why || tw('pptx.menu.title');
    menuButton.title = title;
    if (menuButton.dataset.bsTitle !== undefined) { menuButton.dataset.bsTitle = title; menuButton.removeAttribute('title'); }   // the page's tooltips keep the title there
  }

  async function open() {
    const mode = app.mode();
    if (mode === 'drawing') { status(tw('pptx.not_in_drawing'), true); return; }
    if (mode !== 'model' && mode !== 'assembly') { status(tw('pptx.not_now'), true); return; }
    const d = doc(), asm = mode === 'assembly';
    const kept = cleanDeckChoices(d.pptx) || DEFAULT_CHOICES;
    const name = d.name || (asm ? 'assembly' : app.fileBase());
    const today = new Date().toLocaleDateString(document.documentElement.lang || undefined, { year: 'numeric', month: 'long', day: 'numeric' });
    const input = (value, max, key) => el('input', { type: 'text', className: 'pc-input', value, maxLength: max, dataset: { pptx: key } });
    const tick = (key, on) => el('input', { type: 'checkbox', checked: on, dataset: { pptx: key } });
    const row = (box, words) => el('label', { className: 'pc-check' }, box, el('span', {}, words));
    const group = (heading, ...rows) => el('div', { className: 'pc-checks' }, el('p', { className: 'pc-note' }, heading), ...rows);
    const field = (words, box) => el('label', { className: 'pc-field', style: 'display:grid;gap:.15rem' }, el('span', {}, words), box);
    const select = (key, value, options) => { const s = el('select', { className: 'pc-input', dataset: { pptx: key } }, ...options.map(([v, words]) => el('option', { value: v }, words))); s.value = value; return s; };
    const title = input(kept.title || name, 200, 'title');
    const subtitle = input(kept.subtitle || today, 200, 'subtitle');
    const views = ['front', 'top', 'right', 'iso', 'current'].map((v) => [v, tick('view-' + v, kept.views.includes(v))]);
    const section = tick('section', kept.section);
    const plane = select('plane', kept.plane, ['top', 'front', 'right'].map((p) => [p, tw('pptx.section.' + p)]));
    const facts = tick('facts', kept.facts), parameters = tick('parameters', kept.parameters), parts = tick('parts', kept.parts);
    const hasParams = !asm && !!d.params?.vars?.length;
    const hasParts = asm && d.instances.length > 0;
    const shape = select('shape', kept.shape, [['16:9', '16:9'], ['4:3', '4:3']]);
    const size = el('input', { type: 'number', className: 'pc-input', min: 200, max: 1600, step: 100, value: kept.size, dataset: { pptx: 'size' } });
    const notes = el('textarea', { className: 'pc-input', rows: 3, maxLength: 4000, value: kept.notes, dataset: { pptx: 'notes' } });
    const body = el('div', { className: 'pc-form', style: 'display:grid;gap:.6rem', dataset: { pptxForm: '1' } },
      el('p', { className: 'pc-note' }, tw('pptx.intro')),
      field(tw('pptx.f.title'), title),
      field(tw('pptx.f.subtitle'), subtitle),
      group(tw('pptx.pictures'), ...views.map(([v, box]) => row(box, tw('pptx.view.' + v))), row(section, tw('pptx.section'))),
      field(tw('pptx.section.plane'), plane),
      group(tw('pptx.slides'), ...[row(facts, tw('pptx.inc.facts')), hasParams ? row(parameters, tw('pptx.inc.parameters')) : null, hasParts ? row(parts, tw('pptx.inc.parts')) : null].filter(Boolean)),
      field(tw('pptx.shape'), shape),
      field(tw('pptx.size'), size),
      field(tw('pptx.notes'), notes));
    const key = await ask({ title: tw('pptx.title'), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['save', tw('pptx.save'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    if (key !== 'save') return;
    const next = cleanDeckChoices({
      views: views.filter(([, b]) => b.checked).map(([v]) => v), section: section.checked, plane: plane.value,
      facts: facts.checked, parameters: hasParams ? parameters.checked : kept.parameters, parts: hasParts ? parts.checked : kept.parts,
      shape: shape.value, size: Math.min(1600, Math.max(200, Math.round(Number(size.value)) || DEFAULT_CHOICES.size)),
      title: title.value === name ? '' : title.value, subtitle: subtitle.value === today ? '' : subtitle.value, notes: notes.value,
    });
    if (doc() === d && JSON.stringify(next) !== JSON.stringify(d.pptx || DEFAULT_CHOICES)) { d.pptx = next; changed(); }   // no undo step: the model is the same
    status(tw('pptx.making'));
    try {
      const made = await presentationOf(app, {
        title: title.value.trim(), subtitle: subtitle.value.trim(), views: next.views, section: next.section ? next.plane : null,
        include: { facts: next.facts, parameters: hasParams && next.parameters, parts: hasParts && next.parts },
        shape: next.shape, size: next.size, notes: next.notes,
      });
      download(made.bytes, made.file, PPTX_MIME);
      status(tw('pptx.done', { file: made.file, n: made.slides.length }));
    } catch (e) { status(tw('pptx.failed', { error: e?.message || String(e) }), true); }
  }

  return { open, sync };
}

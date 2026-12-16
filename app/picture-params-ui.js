/* SPDX-License-Identifier: Apache-2.0 */
/**
 * picture-params-ui.js — 0.15 MW.690: the picture parameters' rows in the Parameters table (params-panel.js puts them after
 * the number rows): the chooser, Add drawing, the Follows formula, the drawings and where they are used. Each change is one
 * undo step. DOM through ui-util el(); the data and the file are picture-params.js.
 *
 *   pictureRows({ host, render, complete }) → [tr]   pictureNew({ host, render }) → tr (the foot row that adds one)
 */
import { el } from './ui-util.js';
import * as PIC from './picture-params.js';
import * as PP from './params-part.js';
import { t } from './i18n.js';

const dataUrl = (svg) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
const stem = (file) => String(file).replace(/\.svg$/i, '');

/** One undo step on the part; equations and linked curves follow. → true when it was made. */
function change(host, label, op) {
  const probe = structuredClone(host.part());
  const tried = op(probe);
  if (tried && tried.ok === false) { host.status(tried.error, true); return false; }
  const res = host.commit(label, () => { const p = host.part(); op(p); return PP.applyPartParams(p); });
  if (res?.errors?.length) host.status(res.errors.map((e) => e.message).join(' '), true);
  return true;
}

/** Ask for one SVG file; `take(text, fileName)`. */
function pickSvg(host, take) {
  const inp = el('input', { type: 'file', accept: '.svg,image/svg+xml', hidden: true, dataset: { picFile: '' } });
  document.querySelectorAll('input[data-pic-file]').forEach((n) => n.remove());
  document.body.append(inp);
  inp.addEventListener('change', async () => {
    const f = inp.files?.[0];
    inp.remove();
    if (!f) return;
    if (f.size > PIC.PIC_LIMITS.svg) { host.status(t('picparam.err.too_big', { mb: PIC.PIC_LIMITS.svg / 1048576 }), true); return; }
    take(await f.text(), f.name);
  }, { once: true });
  inp.addEventListener('cancel', () => inp.remove(), { once: true });
  inp.click();
}

const added = (made, name) => [t('picparam.added', { drawing: made.item.name, name }), made.open ? t('picparam.open_lines') : '', made.texts ? t('picparam.has_text') : ''].filter(Boolean).join(' ');

/** A new drawing for parameter `name`; it becomes the one chosen (the artwork swaps at once). */
function addDrawing(host, name) {
  pickSvg(host, (text, file) => {
    const pp = PIC.picByName(host.part(), name);
    if (!pp) return;
    if (pp.items.length >= PIC.PIC_LIMITS.items) { host.status(t('picparam.err.too_many_drawings', { max: PIC.PIC_LIMITS.items }), true); return; }
    const made = PIC.makeDrawing(host.part(), pp.items, stem(file), text);
    if (!made.ok) { host.status(made.error, true); return; }
    if (change(host, t('picparam.undo.add_drawing', { name }), (p) => {
      const q = PIC.picByName(p, name);
      q.items.push({ ...made.item });
      q.chosen = q.items.length - 1;
      delete q.follow;
    })) host.status(added(made, name));
  });
}

export function pictureRows({ host, render, complete }) {
  const part = host.part();
  return PIC.picList(part).flatMap((pp) => {
    const c = PIC.choiceOf(part, pp);
    const name = el('input', { type: 'text', className: 'pc-input', value: pp.name, maxLength: 40, spellcheck: false, 'aria-label': t('ui.params.var.name_of', { name: pp.name }), dataset: { picName: pp.name } });
    name.addEventListener('change', () => {
      const to = name.value.trim();
      if (!to || to === pp.name || !change(host, t('picparam.undo.rename', { name: pp.name }), (p) => PIC.renamePicture(p, pp.name, to))) name.value = pp.name;
    });
    const chooser = el('select', { className: 'pc-select', 'aria-label': t('picparam.choose', { name: pp.name }), disabled: !!pp.follow && !c.why, dataset: { picChoose: pp.name } },
      ...pp.items.map((x, i) => el('option', { value: String(i), selected: i === c.index }, x.name)));
    chooser.addEventListener('change', () => {
      const i = Number(chooser.value);
      if (change(host, t('picparam.undo.choose', { name: pp.name }), (p) => { PIC.picByName(p, pp.name).chosen = i; })) host.status(t('picparam.chosen', { name: pp.name, drawing: pp.items[i].name }));
    });
    const thumb = c.item ? el('img', { className: 'pc-pic-thumb', src: dataUrl(c.item.svg), alt: t('picparam.thumb', { drawing: c.item.name }), dataset: { picThumb: pp.name } }) : null;
    const add = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', onclick: () => addDrawing(host, pp.name), dataset: { picAdd: pp.name } }, t('picparam.add_drawing'));
    const del = el('button', { type: 'button', className: 'pc-btn btn-line btn-danger btn-xs-cc pc-btn-sm is-danger', title: t('ui.params.var.delete', { name: pp.name }), 'aria-label': t('ui.params.var.delete', { name: pp.name }), dataset: { picDelete: pp.name },
      onclick: () => change(host, t('picparam.undo.delete', { name: pp.name }), (p) => PIC.removePicture(p, pp.name)) }, '×');

    const follow = el('input', { type: 'text', className: 'pc-input', value: pp.follow || '', maxLength: 1000, spellcheck: false, placeholder: t('picparam.follow_ph'), 'aria-label': t('picparam.follow_of', { name: pp.name }), dataset: { picFollow: pp.name } });
    complete(follow);
    follow.addEventListener('change', () => {
      const x = follow.value.trim().replace(/^=\s*/, '');
      if (x === (pp.follow || '')) return;
      const bad = x ? PIC.followProblem(host.part(), x) : null;
      if (bad) { host.status(t('picparam.err.follow', { name: pp.name, why: bad }), true); follow.value = pp.follow || ''; return; }
      change(host, t('picparam.undo.follow', { name: pp.name }), (p) => { const q = PIC.picByName(p, pp.name); if (x) q.follow = x; else { q.chosen = c.index; delete q.follow; } });
    });
    const drawings = el('ul', { className: 'pc-pic-list', dataset: { picDrawings: pp.name } }, ...pp.items.map((x, i) => el('li', { className: i === c.index ? 'is-on' : '' },
      el('span', {}, `${i + 1}. ${x.name}`),
      pp.items.length > 1 ? el('button', { type: 'button', className: 'pc-btn btn-line btn-danger btn-xs-cc pc-btn-sm is-danger', title: t('picparam.remove_drawing', { drawing: x.name }), 'aria-label': t('picparam.remove_drawing', { drawing: x.name }), dataset: { picRemove: pp.name + ':' + i },
        onclick: () => change(host, t('picparam.undo.remove_drawing', { name: pp.name }), (p) => PIC.removeDrawing(p, pp.name, i)) }, '×') : null)));
    const users = PIC.picUsers(part, pp.name);
    return [
      el('tr', { className: 'pc-ppic' + (c.why ? ' is-error' : ''), dataset: { pic: pp.name } },
        el('td', { colSpan: 6 }, el('div', { className: 'pc-pic-row' }, name, chooser, thumb, del),
          el('div', { className: 'pc-pic-acts' }, add), c.why ? el('div', { className: 'pc-perr', dataset: { picWhy: pp.name } }, c.why) : null)),
      el('tr', { className: 'pc-ppic-more', dataset: { picMore: pp.name } }, el('td', { colSpan: 6 },
        el('div', { className: 'pc-pic-follow' }, el('span', { className: 'pc-muted' }, t('picparam.follows')), follow),
        drawings,
        el('div', { className: 'pc-muted', dataset: { picUses: pp.name } }, users.length ? t('ui.params.uses.by') + ' ' + users.join(', ') : t('ui.params.uses.none')))),
    ];
  });
}

export function pictureNew({ host }) {
  const name = el('input', { type: 'text', className: 'pc-input', placeholder: t('picparam.new_ph'), maxLength: 40, spellcheck: false, 'aria-label': t('picparam.new_name'), dataset: { picNew: '' } });
  const go = () => {
    const n = name.value.trim();
    if (!n) { host.status(t('ui.params.need_name'), true); name.focus(); return; }
    const bad = PIC.picNameProblem(host.part(), n);
    if (bad) { host.status(bad, true); return; }
    if (PIC.picList(host.part()).length >= PIC.PIC_LIMITS.params) { host.status(t('picparam.err.too_many', { max: PIC.PIC_LIMITS.params }), true); return; }
    pickSvg(host, (text, file) => {
      const made = PIC.makeDrawing(host.part(), [], stem(file), text);
      if (!made.ok) { host.status(made.error, true); return; }
      if (change(host, t('picparam.undo.new', { name: n }), (p) => {
        const why = PIC.picNameProblem(p, n);
        if (why) return { ok: false, error: why };
        (p.picParams ||= []).push({ name: n, items: [{ ...made.item }], chosen: 0 });
      })) host.status(added(made, n));
    });
  };
  name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); go(); } });
  return el('tr', { className: 'pc-ppic-new' }, el('td', { colSpan: 2 }, name), el('td', { colSpan: 4 }, el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', onclick: go, dataset: { picNewAdd: '' } }, t('picparam.new_add'))));
}

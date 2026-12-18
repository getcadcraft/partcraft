/* SPDX-License-Identifier: Apache-2.0 */
/**
 * script-gallery.js: the Examples gallery of the Script workspace and the link that opens straight on one example
 * (?ws=script&example=<name>; `?workspace=` is the screen layout's, so it is not used here). ws-script.js draws the gallery
 * in its Library pane. Top level is DOM-free (Node imports it); cards are made with the caller's `el`.
 */
import { t } from './i18n.js';

export const EXAMPLES_GROUP = 'examples';

/** The page address's query → null (not a script link) | { example: string } ('' = none named: just the workspace). */
export function parseScriptLink(search = '') {
  let q;
  try { q = new URLSearchParams(String(search || '')); } catch { return null; }
  if (q.get('ws') !== 'script') return null;
  return { example: String(q.get('example') || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 80) };
}

/** The address that opens this page on one example (nothing else of the present address is carried over). */
export function scriptLink(href, name) {
  const u = new URL(href);
  u.search = ''; u.hash = '';
  u.searchParams.set('ws', 'script');
  u.searchParams.set('example', name);
  return u.href;
}

/** The gallery's examples from a read library index. */
export function examplesOf(groups) {
  const g = (groups || []).find((x) => x.id === EXAMPLES_GROUP);
  return g ? g.items : [];
}

/**
 * One card per example: picture, name, header text, the code in a folded block, Open, Run, Copy link.
 * h = { el, items, docs: Map name → { text, doc } | { error }, urlOf(file), open(item), run(item), copy(item), busy, linkShown: { name, url } | null }
 */
export function galleryCards(h) {
  const { el } = h;
  const button = (label, data, fn, disabled) => el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', disabled, dataset: data, onclick: fn }, label);
  return el('div', { className: 'cs-gallery', dataset: { csGallery: '1' } }, ...h.items.map((it) => {
    const d = h.docs.get(it.name), have = !!(d && d.text);
    const kids = [];
    if (it.picture) kids.push(el('img', { className: 'cs-card-pic', src: h.urlOf(it.picture), alt: '', width: 320, height: 200, loading: 'lazy' }));
    kids.push(el('h4', { className: 'cs-card-h' }, it.summary || it.name));
    kids.push(el('p', { className: 'cs-card-doc' }, d ? d.error || d.doc : t('script.ws.reading')));
    kids.push(el('details', { className: 'cs-card-code' }, el('summary', {}, t('script.gallery.code')), el('pre', { className: 'cs-doc', tabIndex: 0, dataset: { csCardCode: it.name } }, have ? d.text : '')));
    kids.push(el('div', { className: 'pc-actions' },
      button(t('script.gallery.open'), { csCardOpen: it.name }, () => h.open(it), !have),
      button(t('script.gallery.run'), { csCardRun: it.name }, () => h.run(it), !have || h.busy),
      button(t('script.gallery.copy_link'), { csCardLink: it.name }, () => h.copy(it), false)));
    if (h.linkShown && h.linkShown.name === it.name) kids.push(el('input', { type: 'text', className: 'pc-input cs-card-url', readOnly: true, value: h.linkShown.url, 'aria-label': t('script.gallery.link'), dataset: { csCardUrl: it.name }, onfocus: (e) => e.target.select() }));
    return el('section', { className: 'cs-card', dataset: { csCard: it.name } }, ...kids);
  }));
}

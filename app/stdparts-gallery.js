/* SPDX-License-Identifier: Apache-2.0 */
/**
 * stdparts-gallery.js — the gallery of standard parts (0.16 MW.1117): a card for each family with a line picture, the name, the
 * standard and the sizes, and a search box. The first half is DOM-free (cardsFor, searchCards: no kernel, no document); the second
 * half is the widget (galleryOf) and the pictures (pictureOf), which are built one at a time off the open part.
 *
 *   cardsFor(SP, t?)            → [{ id, name, standard, title, sizes: 'M3 to M24', words }]   one card for each template, in the list's order
 *   searchCards(cards, text)    → the cards that hold every typed word (case and spaces ignored; "m 8" finds M8; empty = all)
 *   galleryOf({ el, t, SP, value, onPick, picture? }) → { root, set(id), focus(), stop() }
 *   pictureOf(SP, id, build)    → SVG text of the family at a middle size, or null (the part is built by build(part) off to the side)
 */
import { previewSvg } from './variants.js';

const squash = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, '');
const wordsOf = (s) => String(s ?? '').toLowerCase().split(/\s+/).filter(Boolean);
const first = (name) => String(name).split(' × ')[0];

/** "M3 to M24" from the first and last size names (the length part dropped); one size is shown alone. */
export function sizeRange(sizes, say = (a, b) => a + ' to ' + b) {
  if (!sizes.length) return '';
  const a = first(sizes[0].name), b = first(sizes[sizes.length - 1].name);
  return a === b ? a : say(a, b);
}

export function cardsFor(SP, t = null) {
  const say = t ? (a, b) => t('std.gallery.range', { from: a, to: b }) : undefined;
  return SP.ALL_TEMPLATES.map((x) => {
    const sizes = SP.templateSizes(x.id), name = x.name, standard = x.standard;   // name and standard are read now (getters for the rivet nut)
    const title = typeof x.title === 'string' ? x.title : '';
    return { id: x.id, name, standard, title, sizes: sizeRange(sizes, say), words: [name, standard, title, ...sizes.map((z) => z.name)].join(' ').toLowerCase() };
  });
}

export function searchCards(cards, text) {
  const q = String(text ?? '').trim();
  if (!q) return cards.slice();
  const flat = squash(q), ws = wordsOf(q);
  const loose = ws.length > 1 && ws.every((w) => w.length > 1);   // one-letter words ("m 8") only mean the squashed text
  return cards.filter((c) => squash(c.words).includes(flat) || (loose && ws.every((w) => c.words.includes(w))));
}

// ---------------------------------------------------------------- the pictures (kept for the session; one build at a time)
const kept = new Map();      // id → svg text | null
const making = new Map();    // id → the promise of a picture being made

/** The picture of one family at a middle size. build(part) → the built part ({ mesh }); the open part is never touched. */
export function pictureOf(SP, id, build, P) {
  if (kept.has(id)) return Promise.resolve(kept.get(id));
  if (making.has(id)) return making.get(id);
  const job = (async () => {
    let svg = null;
    try {
      const sizes = SP.templateSizes(id);
      const part = P.readPart(P.toJSON(SP.makeTemplate(id, sizes[Math.min(5, sizes.length - 1)].size)));
      const made = await build(part);
      if (made?.mesh?.indices?.length) svg = previewSvg(made.mesh).replace(/stroke="#1b1f24"/, 'stroke="currentColor"').replace(/ width="480"/, '');
    } catch { svg = null; }
    kept.set(id, svg); making.delete(id);
    return svg;
  })();
  making.set(id, job);
  return job;
}

const ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9z"/><circle cx="12" cy="12" r="3.2"/></svg>';

export function galleryOf({ el, t, SP, value, onPick, picture = null }) {
  const cards = cardsFor(SP, t);
  let chosen = value && cards.some((c) => c.id === value) ? value : cards[0]?.id, shown = cards, stopped = false;
  const uid = 'pc-sg-' + (++galleryOf.count);
  const search = el('input', { type: 'search', className: 'pc-input pc-sg-search', id: uid + '-q', autocomplete: 'off', dataset: { stdSearch: '' } });
  search.setAttribute('aria-controls', uid + '-list');
  const label = el('label', { htmlFor: uid + '-q', className: 'pc-sg-label' }, t('std.gallery.search'));
  const hint = el('p', { className: 'pc-muted pc-sg-hint', id: uid + '-hint' }, t('std.gallery.hint'));
  search.setAttribute('aria-describedby', uid + '-hint');
  const none = el('p', { className: 'pc-muted pc-sg-none', role: 'status', hidden: true, dataset: { stdNone: '' } }, t('std.gallery.none'));
  const list = el('div', { className: 'pc-sg-list', role: 'listbox', id: uid + '-list', dataset: { stdGallery: '' } });
  list.setAttribute('aria-label', t('std.gallery.label'));
  const nodes = new Map();
  for (const c of cards) {
    const pic = el('div', { className: 'pc-sg-pic' });
    pic.innerHTML = ICON;
    const node = el('div', { className: 'pc-sg-card', role: 'option', id: uid + '-' + c.id, tabIndex: -1, dataset: { stdCard: c.id } },
      pic, el('strong', { className: 'pc-sg-name' }, c.name), el('span', { className: 'pc-sg-std' }, c.standard), el('span', { className: 'pc-sg-sizes pc-muted' }, c.sizes),
      el('span', { className: 'pc-sg-mark', 'aria-hidden': 'true' }, '✓'));
    node.addEventListener('click', () => pick(c.id));
    nodes.set(c.id, { node, pic, card: c });
  }
  list.append(...[...nodes.values()].map((n) => n.node));
  const visible = () => shown.map((c) => nodes.get(c.id).node);
  function paint() {
    const ids = new Set(shown.map((c) => c.id));
    const target = ids.has(chosen) ? chosen : shown[0]?.id;
    for (const [id, n] of nodes) {
      n.node.hidden = !ids.has(id);
      n.node.setAttribute('aria-selected', id === chosen ? 'true' : 'false');
      n.node.classList.toggle('is-on', id === chosen);
      n.node.tabIndex = id === target ? 0 : -1;
    }
    none.hidden = shown.length > 0;
  }
  function pick(id) { chosen = id; paint(); nodes.get(id)?.node.focus(); onPick?.(id); }
  search.addEventListener('input', () => { shown = searchCards(cards, search.value); paint(); });
  search.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown') { const v = visible(); if (v.length) { e.preventDefault(); (v.find((n) => n.tabIndex === 0) || v[0]).focus(); } } });
  list.addEventListener('keydown', (e) => {
    const v = visible(), at = v.indexOf(document.activeElement.closest?.('[role=option]') || document.activeElement);
    if (at < 0) return;
    const go = (i) => { e.preventDefault(); const n = v[Math.max(0, Math.min(v.length - 1, i))]; v.forEach((x) => { x.tabIndex = x === n ? 0 : -1; }); n.focus(); };
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') go(at + 1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') go(at - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(v.length - 1);
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(shown[at].id); }
  });
  paint();
  const root = el('div', { className: 'pc-sg', dataset: { stdGalleryRoot: '' } }, label, search, hint, list, none);
  // the pictures: one after the other once the window is up; a card keeps its icon until its picture arrives
  (async () => {
    if (!picture) return;
    await new Promise((r) => setTimeout(r, 60));
    for (const c of cards) {
      if (stopped || !root.isConnected) return;
      const svg = await picture(c.id);
      if (stopped || !svg) continue;
      const n = nodes.get(c.id);
      n.pic.innerHTML = svg;
      n.pic.dataset.hasPicture = '';
      const s = n.pic.querySelector('svg');
      if (s) { s.setAttribute('role', 'img'); s.setAttribute('aria-label', t('std.gallery.alt', { name: c.name })); }
    }
  })();
  return {
    root,
    set(id) { if (nodes.has(id)) { chosen = id; paint(); } },
    focus() { search.focus(); },
    stop() { stopped = true; },
  };
}
galleryOf.count = 0;

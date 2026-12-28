/* SPDX-License-Identifier: Apache-2.0 */
/**
 * tool-clips-ui.js — where the sketch tool pictures are seen (tool-clips.js plays them, tool-clips-data.js holds them):
 *   - a card after the pointer (or keyboard focus) rests on a sketch tool's button, in the ribbon, the toolbar, the More list
 *     or the marking menu. One delegated listener on the document; no handler per button, the native title stays.
 *   - the Tool guide, a second tab of the Lessons panel (ccLessons.setGuide).
 *   - the setting Settings › Interface "Show moving pictures on sketch tool buttons" (localStorage partcraft.toolclips).
 * mountToolClips({ ST, editor, run, tools }) is called once, from toolbar-ui.js. tools: command → the editor's tool name.
 */
import { CLIPS, GROUPS } from './tool-clips-data.js';
import { playClip, stopClip, W, H } from './tool-clips.js';
import { tc, stepWords } from './tool-clips-words.js';
import { COMMANDS } from './input-partcraft.js';
import { CMD_METHOD } from './sketch-arcs.js';
import { t } from './i18n.js';

export const STORE = 'partcraft.toolclips', WAIT = 800;

const byCmd = new Map();   // tool command → registry entry
const byId = new Map();    // registry id → tool command (the marking menu's buttons carry the id)
for (const c of COMMANDS) {
  const m = /^\[data-cmd="([^"]+)"\]$/.exec(c.sel);
  if (m && CLIPS[m[1]] && !byCmd.has(m[1])) { byCmd.set(m[1], c); byId.set(c.id, m[1]); }
}
export const cmdOf = (value) => (CLIPS[value] ? value : byId.get(value) || null);
export const nameOf = (cmd) => { const c = byCmd.get(cmd); return c ? t(c.label) : cmd; };
const iconOf = (cmd) => byCmd.get(cmd)?.icon || 'bi-pencil';
export const wordsOf = (clip) => clip.steps.map((s) => stepWords(s.say));
export const labelOf = (cmd) => tc('toolclips.label', { name: nameOf(cmd), steps: wordsOf(CLIPS[cmd]).join('. ') });

export const enabled = () => { try { return localStorage.getItem(STORE) !== 'off'; } catch { return true; } };
const setEnabled = (on) => { try { if (on) localStorage.removeItem(STORE); else localStorage.setItem(STORE, 'off'); } catch { /* private mode: this window only */ } };
const still = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const h = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'text') n.textContent = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return n;
};
const svgNode = () => document.createElementNS('http://www.w3.org/2000/svg', 'svg');

const CSS = `
.tcl-card-pop{position:fixed;z-index:2147482000;width:184px;padding:8px 11px;background:var(--sheet-2,#fff);color:var(--ink,#1d232b);border:1px solid var(--grid-major,#b8c2cc);border-radius:8px;box-shadow:0 6px 22px rgba(0,0,0,.28);pointer-events:none;font:12px var(--font,system-ui,sans-serif)}
.tcl-card-pop .tcl-head{display:flex;justify-content:space-between;gap:8px;margin-bottom:5px;font-weight:600}
.tcl-card-pop svg{width:160px;height:100px}
.tcl-tabs{display:flex;gap:6px;margin:0 0 8px}
.tcl-tabs button[aria-selected="true"]{box-shadow:inset 0 -2px 0 var(--layer-orange,#d9822b);font-weight:600}
.tcl-guide input[type=search]{width:100%}
.tcl-guide ul{list-style:none;margin:0 0 8px;padding:0}
.tcl-guide .tcl-row{display:flex;align-items:center;gap:8px;width:100%;text-align:left;padding:4px 6px;background:none;border:0;border-radius:4px;color:inherit;cursor:pointer}
.tcl-guide .tcl-row:hover,.tcl-guide .tcl-row:focus-visible{background:color-mix(in srgb,var(--ink,#1d232b) 10%,transparent)}
.tcl-guide h3{margin:8px 0 2px;font-size:.85em}
.tcl-guide .tcl-big{width:320px;max-width:100%}
.tcl-guide ol{padding-left:1.4em}
`;

export function mountToolClips({ ST, editor, run, tools }) {
  if (typeof document === 'undefined') return null;
  document.head.append(h('style', { id: 'tool-clips-ui-css', text: CSS }));

  // ---------------------------------------------------------------- the hover card
  let timer = 0, over = null, card = null;
  const target = (node) => {
    const b = node?.closest?.('button[data-cmd]');
    const cmd = b && !b.closest('.tcl-guide') ? cmdOf(b.dataset.cmd) : null;
    return cmd ? { b, cmd } : null;
  };
  function hide() {
    clearTimeout(timer); timer = 0; over = null;
    if (!card) return;
    stopClip(card.querySelector('svg')); card.remove(); card = null;
  }
  function show({ b, cmd }) {
    if (!b.isConnected || !b.getClientRects().length || !enabled()) return;
    const svg = svgNode(), key = CLIPS[cmd].key;
    card = h('div', { class: 'tcl-card-pop', role: 'tooltip', 'data-tool-clip-card': cmd },
      h('div', { class: 'tcl-head' }, h('span', { text: nameOf(cmd) }), key ? h('kbd', { text: key }) : null), svg);
    // inside an open dialog a card on the body would lie under it
    (b.closest('dialog[open]') || document.body).append(card);
    playClip(svg, CLIPS[cmd], { reduced: still(), label: labelOf(cmd) });
    const r = b.getBoundingClientRect(), c = card.getBoundingClientRect();
    const beside = !!b.closest('.pc-menu-list, [role="menu"]');
    let x = beside ? r.right + 8 : r.left, y = beside ? r.top : r.bottom + 8;
    if (beside && x + c.width > innerWidth - 4) x = r.left - c.width - 8;
    if (y + c.height > innerHeight - 4) y = beside ? innerHeight - c.height - 4 : r.top - c.height - 8;
    card.style.left = Math.max(4, Math.min(x, innerWidth - c.width - 4)) + 'px';
    card.style.top = Math.max(4, y) + 'px';
  }
  function arm(node) {
    const hit = target(node);
    if (!hit) { if (over) hide(); return; }
    if (over === hit.b) return;
    hide();
    if (!enabled()) return;
    over = hit.b;
    timer = setTimeout(() => show(hit), WAIT);
  }
  document.addEventListener('pointerover', (e) => { if (e.pointerType !== 'touch') arm(e.target); });
  document.addEventListener('pointerout', (e) => { if (over && over.contains(e.target) && !over.contains(e.relatedTarget)) hide(); });
  document.addEventListener('focusin', (e) => { if (e.target.matches?.(':focus-visible')) arm(e.target); });
  document.addEventListener('focusout', (e) => { if (e.target === over) hide(); });
  // Tab only moves the focus on; its focusin arms the next card
  document.addEventListener('keydown', () => hide(), true);
  document.addEventListener('pointerdown', () => { const b = over; hide(); over = b; }, true);   // not again until the pointer leaves

  // ---------------------------------------------------------------- the Tool guide
  const guide = h('div', { class: 'tcl-guide', 'data-tool-guide': true });
  const search = h('input', { type: 'search', class: 'field-cc', 'data-k': 'tool-search', placeholder: tc('toolclips.search'), 'aria-label': tc('toolclips.search'), oninput: () => list() });
  const count = h('p', { class: 'cct-note', 'data-tool-count': true, role: 'status' });
  const rows = h('div', {}), one = h('div', { hidden: true });
  const listing = h('div', {}, search, count, rows);
  guide.append(listing, one);
  let openSvg = null;

  function list() {
    const q = search.value.trim().toLowerCase();
    let n = 0;
    const out = [];
    for (const g of GROUPS) {
      const hits = Object.values(CLIPS).filter((c) => c.group === g && (!q || (nameOf(c.id) + ' ' + wordsOf(c).join(' ')).toLowerCase().includes(q)));
      if (!hits.length) continue;
      n += hits.length;
      out.push(h('h3', { text: tc('toolclips.group.' + g) }), h('ul', {}, hits.map((c) => h('li', {},
        h('button', { type: 'button', class: 'tcl-row', 'data-tool-row': c.id, onclick: () => open(c.id) },
          h('i', { class: 'bi ' + iconOf(c.id), 'aria-hidden': 'true' }), h('span', { text: nameOf(c.id) }))))));
    }
    count.textContent = n ? tc('toolclips.count', { n }) : tc('toolclips.none');
    rows.replaceChildren(...out);
  }

  function closeOne() {
    if (openSvg) stopClip(openSvg);
    openSvg = null;
    one.hidden = true; one.replaceChildren(); listing.hidden = false;
  }

  function open(cmd) {
    closeOne();
    const clip = CLIPS[cmd], svg = openSvg = svgNode();
    const said = h('p', { class: 'cct-note', role: 'status', 'data-tool-said': true });
    one.replaceChildren(...[
      h('button', { type: 'button', class: 'cct-btn btn-line btn-xs-cc', 'data-k': 'tool-back', onclick: () => { closeOne(); guide.querySelector(`[data-tool-row="${cmd}"]`)?.focus(); } }, tc('toolclips.back')),
      h('h3', { 'data-tool-name': cmd }, h('i', { class: 'bi ' + iconOf(cmd), 'aria-hidden': 'true' }), ' ' + nameOf(cmd)),
      h('div', { class: 'tcl-big' }, svg),
      clip.key ? h('p', { class: 'cct-note', text: tc('toolclips.key', { key: clip.key }) }) : null,
      h('p', { class: 'cct-note', text: tc('toolclips.steps') }),
      h('ol', {}, wordsOf(clip).map((w) => h('li', { text: w }))),
      h('div', { class: 'cct-bar' },
        h('button', { type: 'button', class: 'cct-btn cct-primary btn-plot btn-xs-cc', 'data-k': 'tool-try', onclick: () => { said.textContent = tryIt(cmd); } }, tc('toolclips.try')),
        h('button', { type: 'button', class: 'cct-btn btn-line btn-xs-cc', 'data-k': 'tool-read', onclick: () => readMore(clip) }, tc('toolclips.read'))),
      said].filter(Boolean));
    listing.hidden = true; one.hidden = false;
    playClip(svg, clip, { reduced: still(), label: labelOf(cmd) });
  }

  /** Starts the tool in the sketch that is open. Never makes a sketch and never changes the part by itself. */
  function tryIt(cmd) {
    if (ST.mode !== 'sketch') return tc('toolclips.need_sketch');
    const method = CMD_METHOD[cmd], name = method ? 'arc' : tools[cmd];
    // run() switches a tool off when it is chosen again
    if (method || editor.tool !== name) run(cmd);
    return tc('toolclips.started', { name: nameOf(cmd) });
  }

  async function readMore(clip) {
    if (!window.cadcraftHelp) return;
    await window.cadcraftHelp.open(clip.topic);
    if (clip.at) setTimeout(() => document.getElementById(clip.at)?.scrollIntoView({ block: 'start' }), 60);
  }

  const hand = () => window.ccLessons?.setGuide?.({
    label: tc('toolclips.tab'), lessonsLabel: tc('toolclips.tab_lessons'), element: guide,
    onShow: () => { if (!rows.childElementCount) list(); if (openSvg && !one.hidden) { const cmd = openSvg.dataset.clip; playClip(openSvg, CLIPS[cmd], { reduced: still(), label: labelOf(cmd) }); } },
    onHide: () => { if (openSvg) stopClip(openSvg); },
  });
  if (window.ccLessons) hand(); else document.addEventListener('cc-lessons-ready', hand, { once: true });

  // ---------------------------------------------------------------- the setting
  const box = document.querySelector('input[name="pcToolClips"]');
  if (box) {
    box.checked = enabled();
    box.addEventListener('change', () => { setEnabled(box.checked); if (!box.checked) hide(); });
    box.closest('dialog')?.addEventListener('cc-settings-reset', () => { setEnabled(true); box.checked = true; });
    window.addEventListener('storage', (e) => { if (e.key === STORE) box.checked = enabled(); });
  }
  return { open, list, tryIt, hide };
}
export { W, H };

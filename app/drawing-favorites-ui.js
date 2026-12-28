/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-favorites-ui.js (0.14 MW.330): the Favorites panel of the Drawing tools, "Add to favorites" and "Apply" for the selected
 * symbol or note, Save / Load of a .pcfav.json file, and "From this file" (the favorites kept inside the drawing).
 *
 *   mountFavorites({ ctx, el, btn, status, ask, download, drawingOf, commitDrawing, drawingTool, renderProps, composeShow, selectedItem })
 *     → { panel(), selectedBlock(q), pending(tool), used(d, fav), list() }
 *   selectedItem(): the selected symbol or note record of the drawing (or null).
 * Placing: a click on a favorite starts the placing tool of its kind with ctx.drawingState.fav set; the tool asks pending(tool).
 */
import * as F from './drawing-favorites.js';
import { annotationGeometry } from './gdt.js';
import { t } from './i18n.js';

const NS = 'http://www.w3.org/2000/svg';
const svg = (name, attrs = {}, ...kids) => { const n = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v)); n.append(...kids); return n; };

export function mountFavorites({ ctx, el, btn, status, ask, download, drawingOf, commitDrawing, drawingTool, renderProps, composeShow, selectedItem }) {
  let user = null, query = '';
  const list = () => (user ||= F.loadUser());
  const setList = (l) => { user = l; if (!F.saveUser(l)) status(t('drawing.fav.not_kept')); };
  const block = () => F.readBlock(drawingOf()?.favorites);
  const KIND_WORD = (k) => t('drawing.fav.kind.' + k);

  /** The small picture, drawn by the item's own geometry (symbols) at a fixed size; a note shows the start of its text. */
  function picture(f) {
    const W = 84, H = 26;
    const root = svg('svg', { class: 'pc-fav-pic', width: W, height: H, viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' });
    if (F.SYMBOL_KINDS.includes(f.kind)) {
      const q = F.toItem(f, { id: 'g1', view: 'front', at: [0, 0], off: [0, 0] });
      const g = annotationGeometry(q, [0, 0], { weld: ctx.part?.weldStandard });   // MW.1605: as this design draws it
      const b = g.box || [-5, -5, 5, 5];
      const k = Math.min((W - 4) / Math.max(b[2] - b[0], 1), (H - 4) / Math.max(b[3] - b[1], 1), 3);
      const ox = W / 2 - k * (b[0] + b[2]) / 2, oy = H / 2 + k * (b[1] + b[3]) / 2;   // sheet y runs up, the picture's runs down
      const X = (x) => +(ox + k * x).toFixed(2), Y = (y) => +(oy - k * y).toFixed(2);
      for (const s of g.strokes) for (const c of s.segs) root.append(svg('line', { x1: X(c[0]), y1: Y(c[1]), x2: X(c[2]), y2: Y(c[3]), stroke: 'currentColor', 'stroke-width': Math.max(0.6, s.width * k) }));
      for (const p of g.fills) root.append(svg('polygon', { points: p.pts.map((v) => X(v[0]) + ',' + Y(v[1])).join(' '), fill: 'currentColor' }));
      for (const x of g.texts) { const tx = svg('text', { x: X(x.x), y: Y(x.y), 'font-size': Math.max(4, x.size * k), 'text-anchor': x.anchor || 'start', fill: 'currentColor' }); tx.textContent = x.text; root.append(tx); }
    } else {
      root.append(svg('rect', { x: 1, y: 1, width: W - 2, height: H - 2, fill: 'none', stroke: 'currentColor', 'stroke-width': f.settings.frame ? 1.2 : 0.4 }));
      const tx = svg('text', { x: 4, y: 16, 'font-size': 9, fill: 'currentColor', 'font-weight': f.settings.bold ? 'bold' : 'normal' });
      tx.textContent = String(f.text || '').replace(/\\P/g, ' ').slice(0, 14); root.append(tx);
    }
    return root;
  }

  async function askName(title, value) {
    const input = el('input', { className: 'pc-input', type: 'text', maxLength: F.MAX_NAME, value, 'aria-label': t('drawing.fav.name'), dataset: { favName: '1' } });
    input.value = value;
    const body = el('div', {}, input);
    const key = await ask({ title, body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['ok', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    return key === 'ok' ? input.value.trim() : null;
  }

  /** The record of this favorite is kept in the drawing (so another computer can offer it under "From this file"). */
  function used(d, fav) {
    const b = d.favorites || (d.favorites = []);
    const i = b.findIndex((x) => x.id === fav.id);
    const rec = JSON.parse(JSON.stringify(fav));
    if (i >= 0) b[i] = rec; else b.push(rec);
  }

  function start(fav) {
    if (ctx.mode !== 'drawing' || !ctx.drawingState?.sheet) return;
    ctx.drawingState.tool = null;
    drawingTool(fav.kind);
    ctx.drawingState.fav = fav;
    status(t('drawing.fav.placing', { name: fav.name }), true);
  }

  async function add(q) {
    const name = await askName(t('drawing.fav.add_title'), F.suggestName(q));
    if (name === null) return;
    const fav = F.fromItem(q, name, list());
    setList([...list(), fav]);
    status(t('drawing.fav.added', { name: fav.name }));
    renderProps();
  }

  function apply(fav, withText) {
    const q = selectedItem();
    if (!q || q.kind !== fav.kind) { status(t('drawing.fav.apply_kind', { kind: KIND_WORD(fav.kind) }), true); return; }
    commitDrawing(t('drawing.fav.undo_apply', { name: fav.name }), (d) => {
      const target = (d.notes || []).find((x) => x.id === q.id) || (d.items || []).find((x) => x.id === q.id);
      if (target) { F.applyTo(target, fav, { withText }); used(d, fav); }
    });
    status(t('drawing.fav.applied', { name: fav.name }));
  }

  function move(fav, dir) {
    const l = [...list()], i = l.findIndex((x) => x.id === fav.id), j = i + dir;
    if (i < 0 || j < 0 || j >= l.length) return;
    [l[i], l[j]] = [l[j], l[i]]; setList(l); renderProps();
  }

  function row(fav, { fromFile = false } = {}) {
    const q = selectedItem();
    const li = el('li', { className: 'pc-fav-row', draggable: !fromFile, dataset: { favId: fav.id, favKind: fav.kind, favName: fav.name } });
    const open = el('button', { type: 'button', className: 'pc-fav-pick', title: t('drawing.fav.place_tip'), dataset: { favPlace: fav.id }, onclick: () => start(fav) }, picture(fav), el('span', { className: 'pc-fav-label' }, fav.name));
    li.append(open);
    const acts = el('span', { className: 'pc-fav-acts' });
    if (fromFile) acts.append(btn(t('drawing.fav.keep'), () => { setList(F.keep(list(), fav)); status(t('drawing.fav.kept', { name: fav.name })); renderProps(); }, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { favKeep: fav.id } }));
    else {
      const can = !!q && q.kind === fav.kind;
      acts.append(btn(t('drawing.fav.apply'), () => apply(fav, false), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { disabled: !can, dataset: { favApply: fav.id } }));
      if (fav.kind === 'note' || fav.kind === 'leader') acts.append(btn(t('drawing.fav.apply_text'), () => apply(fav, true), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { disabled: !can, dataset: { favApplyText: fav.id } }));
      acts.append(
        btn(t('drawing.fav.rename'), async () => { const n = await askName(t('drawing.fav.rename'), fav.name); if (n) { setList(list().map((x) => (x.id === fav.id ? { ...x, name: n.slice(0, F.MAX_NAME) } : x))); renderProps(); } }, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { favRename: fav.id } }),
        btn(t('drawing.fav.change'), () => { if (!can) { status(t('drawing.fav.apply_kind', { kind: KIND_WORD(fav.kind) }), true); return; } const n = F.fromItem(q, fav.name, []); setList(list().map((x) => (x.id === fav.id ? { ...n, id: fav.id } : x))); status(t('drawing.fav.changed', { name: fav.name })); renderProps(); }, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { favChange: fav.id } }),
        btn(t('drawing.fav.duplicate'), () => { const c = JSON.parse(JSON.stringify(fav)); c.id = F.nextId(list()); c.name = t('drawing.fav.copy_of', { name: fav.name }).slice(0, F.MAX_NAME); const l = [...list()]; l.splice(l.findIndex((x) => x.id === fav.id) + 1, 0, c); setList(l); renderProps(); }, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { favDuplicate: fav.id } }),
        btn('↑', () => move(fav, -1), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { title: t('drawing.fav.up'), 'aria-label': t('drawing.fav.up') }),
        btn('↓', () => move(fav, 1), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { title: t('drawing.fav.down'), 'aria-label': t('drawing.fav.down') }),
        btn(t('app.btn.delete'), () => { setList(list().filter((x) => x.id !== fav.id)); renderProps(); }, 'pc-btn btn-line btn-danger btn-xs-cc pc-btn-sm', { dataset: { favRemove: fav.id } }));
      li.addEventListener('dragstart', (e) => { e.dataTransfer?.setData('text/plain', fav.id); });
      li.addEventListener('dragover', (e) => e.preventDefault());
      li.addEventListener('drop', (e) => {
        e.preventDefault();
        const from = e.dataTransfer?.getData('text/plain'), l = [...list()], a = l.findIndex((x) => x.id === from), b = l.findIndex((x) => x.id === fav.id);
        if (a < 0 || b < 0 || a === b) return;
        const [m] = l.splice(a, 1); l.splice(b, 0, m); setList(l); renderProps();
      });
    }
    li.append(acts);
    return li;
  }

  const pickFile = () => new Promise((done) => {
    const inp = el('input', { type: 'file', accept: F.FILE_EXT + ',.json,application/json' });
    inp.addEventListener('change', () => done(inp.files?.[0] || null)); inp.click();
  });

  async function load() {
    const f = await pickFile(); if (!f) return;
    let inc; try { inc = F.readFileText(await f.text()); } catch (e) { status(e.message, true); return; }
    const clashes = [];
    const r = F.merge(list(), inc, (a, b) => { clashes.push([a, b]); return false; });
    let replaceAll = false;
    if (clashes.length) {
      const key = await ask({ title: t('drawing.fav.clash_title'), text: t('drawing.fav.clash_text', { n: clashes.length, names: clashes.slice(0, 5).map((c) => c[0].name).join(', ') }), buttons: [['keep', t('drawing.fav.clash_keep'), 'pc-btn btn-line btn-xs-cc'], ['replace', t('drawing.fav.clash_replace'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
      replaceAll = key === 'replace';
    }
    const m = replaceAll ? F.merge(list(), inc, () => true) : r;
    setList(m.list);
    status(t('drawing.fav.loaded', { added: m.added, replaced: m.replaced, kept: m.kept }));
    renderProps();
  }

  function panel() {
    const q = query.trim().toLowerCase();
    const all = list().filter((f) => !q || f.name.toLowerCase().includes(q));
    const search = el('input', { className: 'pc-input', type: 'search', value: query, placeholder: t('drawing.fav.search'), 'aria-label': t('drawing.fav.search'), dataset: { favSearch: '1' } });
    search.value = query;
    search.addEventListener('input', () => { query = search.value; const at = search.selectionStart; renderProps(); const again = document.querySelector('[data-fav-search]'); if (again) { again.focus(); again.setSelectionRange(at, at); } });
    const groups = F.FAV_KINDS.map((k) => {
      const rows = all.filter((f) => f.kind === k);
      return rows.length ? el('div', { className: 'pc-fav-group', dataset: { favGroup: k } }, el('p', { className: 'pc-props-sub' }, KIND_WORD(k)), el('ul', { className: 'pc-list pc-fav-list' }, ...rows.map((f) => row(f)))) : null;
    }).filter(Boolean);
    const inFile = F.fromThisFile(block(), list());
    return el('div', { className: 'pc-block', dataset: { favPanel: '1' } },
      el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('drawing.fav.title')),
      search,
      ...(groups.length ? groups : [el('p', { className: 'pc-note' }, list().length ? t('drawing.fav.none_found') : t('drawing.fav.empty'))]),
      ...(inFile.length ? [el('div', { className: 'pc-fav-group', dataset: { favFromFile: '1' } }, el('p', { className: 'pc-props-sub' }, t('drawing.fav.from_file')), el('ul', { className: 'pc-list pc-fav-list' }, ...inFile.map((f) => row(f, { fromFile: true }))))] : []),
      el('div', { className: 'pc-actions' },
        btn(t('drawing.fav.save_file'), () => { if (!list().length) { status(t('drawing.fav.empty'), true); return; } download(F.toFileText(list()), 'favorites' + F.FILE_EXT, 'application/json'); }, 'pc-btn btn-line btn-xs-cc', { dataset: { favSave: '1' } }),
        btn(t('drawing.fav.load_file'), () => load(), 'pc-btn btn-line btn-xs-cc', { dataset: { favLoad: '1' } })));
  }

  /** In the bar of a selected symbol or note. */
  function selectedBlock(q) {
    if (!q || !F.FAV_KINDS.includes(q.kind)) return null;
    return el('div', { className: 'pc-block pc-actions' }, btn(t('drawing.fav.add'), () => add(q), 'pc-btn btn-line btn-xs-cc', { dataset: { favAdd: '1' } }));
  }

  /** The favorite a tool should place with (set by a click on a favorite of that kind), or null. */
  const pending = (tool) => (ctx.drawingState?.fav && ctx.drawingState.fav.kind === tool ? ctx.drawingState.fav : null);
  return { panel, selectedBlock, selectedItemNow: () => selectedItem(), pending, used, list, add, start, setUser: (l) => { user = l; }, apply };
}

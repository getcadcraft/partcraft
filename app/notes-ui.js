/* SPDX-License-Identifier: Apache-2.0 */
/**
 * notes-ui.js — numbered notes pinned to the part (0.13 MW.65): the Note command, round markers in the view, the Notes panel.
 * UI module; the data and the rules are part-notes.js (Node-tested).
 *
 *   createNotes(ctx) → { cmdActive, pick(hit, ev) → bool, keydown(ev) → bool, toggleCommand(), togglePanel(), refresh(), update(), state }
 *   ctx = { view, THREE, el, stage, status, part() → part, regen() → rebuild, named() → bool, change(label, fn) (one undo step, no
 *           rebuild), author() → name, download(name, text, mime), after() (a change was made) }
 * Markers are HTML on a layer over the view: they follow the camera from view.onRender (update()). A marker behind the part is dimmed
 * (a ray test, after the camera rests); done notes are grey with a tick; lost notes have a dashed ring.
 */
import * as N from './part-notes.js';
import * as TR from './topo-refs.js';
import { t } from './i18n.js';

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export function createNotes(ctx) {
  const { view, THREE, el } = ctx;
  const st = { cmd: false, panel: false, show: true, filter: 'all', query: '', sel: null, box: null, occl: new Map(), cam: '' };
  let layer = null, card = null, occTimer = 0;

  const part = () => ctx.part();
  const list = () => part()?.notes || [];
  const ensureLayer = () => {
    if (layer) return layer;
    layer = el('div', { className: 'pc-notes-layer', 'data-notes-layer': '' });
    ctx.stage.append(layer);
    return layer;
  };
  const project = (p) => {
    const r = view.canvas.getBoundingClientRect(), v = new THREE.Vector3(p[0], p[1], p[2]).project(view.camera);
    if (v.z < -1 || v.z > 1) return null;
    return { x: (v.x + 1) / 2 * r.width, y: (1 - v.y) / 2 * r.height, cx: r.left + (v.x + 1) / 2 * r.width, cy: r.top + (1 - v.y) / 2 * r.height };
  };

  // ---------------------------------------------------------------- markers
  function markers() {
    const lay = ensureLayer();
    const shown = st.show && ctx.inModel() ? list() : [];
    const have = new Map([...lay.children].map((b) => [b.dataset.noteId, b]));
    for (const n of shown) {
      let b = have.get(n.id);
      if (!b) {
        b = el('button', { type: 'button', className: 'pc-note-mark', 'data-note-id': n.id });
        b.addEventListener('click', (e) => { e.stopPropagation(); select(n.id, { zoom: false }); });
        b.addEventListener('dblclick', (e) => { e.stopPropagation(); editBox(n.id); });
        lay.append(b);
      }
      have.delete(n.id);
      b.textContent = n.done ? '✓' : String(n.n);
      b.dataset.note = String(n.n);
      b.title = n.text + (n.lost ? '\n' + t('ui.notes.lost_hint') : '');
      b.setAttribute('aria-label', t('ui.notes.title') + ' ' + n.n + ': ' + n.text);
      b.classList.toggle('is-done', !!n.done);
      b.classList.toggle('is-lost', !!n.lost);
      b.classList.toggle('is-sel', st.sel === n.id);
    }
    for (const b of have.values()) b.remove();
    update();
  }

  /** After the camera moved: place every marker; the dimming is worked out once the camera rests. */
  function update() {
    if (!layer) return;
    const part0 = list();
    for (const b of layer.children) {
      const n = part0.find((x) => x.id === b.dataset.noteId);
      const s = n && project(n.at);
      if (!s) { b.style.display = 'none'; continue; }
      b.style.display = ''; b.style.left = s.x + 'px'; b.style.top = s.y + 'px';
    }
    const key = [...view.camera.matrixWorld.elements, view.camera.zoom].map((v) => v.toFixed(4)).join();
    if (key !== st.cam) { st.cam = key; clearTimeout(occTimer); occTimer = setTimeout(occlusion, 120); }
  }
  function occlusion() {
    if (!layer || !ctx.regen()?.mesh) return;
    const cam = view.camera, dir = new THREE.Vector3(); cam.getWorldDirection(dir);
    const eps = (view.viewHalf || 10) * 0.01;
    let n = 0;
    for (const b of layer.children) {
      if (b.style.display === 'none' || n++ > 80) continue;
      const nt = list().find((x) => x.id === b.dataset.noteId);
      const s = nt && project(nt.at);
      if (!s) continue;
      let behind = false;
      try {
        const h = view.pickAt(s.cx, s.cy, { planes: false });
        if (h && h.kind === 'face' && h.point) {
          const dm = new THREE.Vector3(nt.at[0], nt.at[1], nt.at[2]).sub(cam.position).dot(dir);
          const dh = new THREE.Vector3(h.point[0], h.point[1], h.point[2]).sub(cam.position).dot(dir);
          behind = dh < dm - eps;
        }
      } catch { /* a view without a pick: not dimmed */ }
      b.classList.toggle('is-behind', behind);
    }
  }

  // ---------------------------------------------------------------- selecting and showing
  function highlight(n) {
    view.setMarks?.(null);
    if (!n) { view.setHighlight(null); return; }
    const r = ctx.regen();
    if (!r) return;
    const tbl = TR.tables(r);
    if (n.on.kind === 'face') { const rec = TR.find('face', tbl, n.on.ref); if (rec && !n.lost) { view.setHighlight(null); view.setMarks?.({ faces: [rec.index], edges: [] }); return; } }
    else if (n.on.kind === 'edge') { const rec = TR.find('edge', tbl, n.on.ref); if (rec && !n.lost) { view.setHighlight(null); view.setMarks?.({ edges: [rec.index], faces: [] }); return; } }
    else if (n.on.kind === 'point') { view.setHighlight({ kind: 'point', p: [...n.at] }); return; }
    view.setHighlight(null);
  }
  function select(id, { zoom = true } = {}) {
    st.sel = id;
    const n = N.byId(part(), id);
    highlight(n);
    if (n && zoom) zoomTo(n.at);
    markers(); renderCard();
    if (n) ctx.status(n.n + ': ' + n.text);
  }
  function zoomTo(p) {
    const c = view.controls, cam = view.camera;
    const d = new THREE.Vector3(p[0], p[1], p[2]).sub(c.target);
    cam.position.add(d); c.target.add(d);
    cam.zoom = Math.max(cam.zoom, 2.5);
    cam.updateProjectionMatrix(); c.update(); view.render();
  }

  // ---------------------------------------------------------------- the small box at the pointer
  function closeBox() { st.box?.remove(); st.box = null; }
  function openBox({ x, y, text = '', title, onKeep }) {
    closeBox();
    const input = el('input', { type: 'text', className: 'pc-input pc-note-input', maxLength: N.MAX_TEXT, value: text, 'aria-label': t('ui.notes.input'), placeholder: t('ui.notes.input.placeholder'), 'data-note-input': '' });
    const box = el('div', { className: 'pc-note-box', 'data-note-box': '' }, input);
    const r = ctx.stage.getBoundingClientRect();
    box.style.left = Math.max(4, Math.min(x - r.left + 8, r.width - 260)) + 'px';
    box.style.top = Math.max(4, Math.min(y - r.top + 8, r.height - 40)) + 'px';
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); const v = input.value; closeBox(); onKeep(v); }
      else if (e.key === 'Escape') { e.preventDefault(); closeBox(); }
    });
    box.addEventListener('pointerdown', (e) => e.stopPropagation());
    ctx.stage.append(box); st.box = box;
    input.focus(); input.select();
  }
  function editBox(id) {
    const n = N.byId(part(), id);
    if (!n) return;
    const s = project(n.at);
    openBox({ x: s ? s.cx : 200, y: s ? s.cy : 200, text: n.text, onKeep: (v) => edit(n.id, { text: v }) });
  }

  // ---------------------------------------------------------------- changes (one undo step each; never a rebuild)
  function edit(id, patch, label = 'ui.notes.undo.edit') {
    const n = N.byId(part(), id);
    if (!n) return;
    if (patch.text !== undefined && !String(patch.text).trim()) { ctx.status(t('notes.err.empty'), true); return; }
    ctx.change(t(label), () => { N.editNote(part(), id, patch); });
    markers(); renderCard();
  }
  function remove(id) {
    ctx.change(t('ui.notes.undo.remove'), () => N.removeNote(part(), id));
    if (st.sel === id) { st.sel = null; highlight(null); }
    markers(); renderCard();
  }
  function renum() { ctx.change(t('ui.notes.undo.renumber'), () => N.renumber(part())); markers(); renderCard(); }

  /** What a click at a pointer position is on: a corner within 10 px, else the edge, else the face. → { on, at } or null. */
  function target(h, ev) {
    const r = ctx.regen();
    if (!h || !r || !ctx.named()) return null;
    const tbl = TR.tables(r);
    const cursor = ev ? { x: ev.clientX, y: ev.clientY } : null;
    const world = h.kind === 'face' ? h.point : h.kind === 'edge' ? (h.a && h.b ? h.a.map((v, i) => (v + h.b[i]) / 2) : null) : h.kind === 'point' ? h.p : null;
    if (!world) return null;
    if (cursor) {
      let best = null, bd = 10;
      for (const v of tbl.vertices) { const s = project(v.at); if (!s) continue; const d = Math.hypot(s.cx - cursor.x, s.cy - cursor.y); if (d < bd) { bd = d; best = v; } }
      if (best) return { on: { kind: 'point', ref: TR.refOf('vertex', best) }, at: [...best.at] };
    }
    if (h.kind === 'point') { const v = TR.nearest('vertex', tbl, h.p, 1e-3); return v ? { on: { kind: 'point', ref: TR.refOf('vertex', v) }, at: [...v.at] } : null; }
    if (h.kind === 'edge' && h.edge !== undefined && r.edges[h.edge]) {
      const rec = tbl.edges.find((e) => e.index === h.edge);
      if (!rec) return null;
      return { on: { kind: 'edge', ref: TR.refOf('edge', rec) }, at: world.map((v) => +v.toFixed(6)) };
    }
    if (h.kind === 'face' && h.face !== undefined) {
      const rec = tbl.faces.find((f) => f.index === h.face);
      if (!rec) return null;
      return { on: { kind: 'face', ref: TR.refOf('face', rec) }, at: world.map((v) => +v.toFixed(6)) };
    }
    return null;
  }

  function pick(h, ev) {
    if (!st.cmd) return false;
    const tg = target(h, ev);
    if (!tg) { ctx.status(t('notes.err.where')); return true; }
    openBox({ x: ev?.clientX ?? 200, y: ev?.clientY ?? 200, onKeep: (v) => {
      if (!String(v).trim()) { ctx.status(t('notes.err.empty'), true); return; }
      if (list().length >= N.MAX_NOTES) { ctx.status(t('notes.err.many'), true); return; }
      let made = null;
      ctx.change(t('ui.notes.undo.add'), () => { made = N.addNote(part(), { text: v, on: tg.on, at: tg.at, by: ctx.author() }); });
      st.panel = true;
      select(made.id, { zoom: false });
    } });
    return true;
  }

  // ---------------------------------------------------------------- the panel
  const whatOn = (n) => N.onLabel(part(), n);
  function csv() { ctx.download('notes.csv', N.notesCsv(part()), 'text/csv'); ctx.status(t('ui.notes.saved_csv')); }
  function renderCard() {
    if (!st.panel || !ctx.inModel()) { card?.remove(); card = null; return; }
    if (!card) { card = el('div', { className: 'pc-measure pc-notes', role: 'region', 'aria-label': t('ui.notes.title'), 'data-notes': '' }); ctx.stage.append(card); }
    const p = part(), k = N.counts(p);
    const head = el('div', { className: 'pc-measure-head' }, el('strong', { 'data-notes-tab': '' }, t('ui.notes.tab', { n: k.open })),
      el('button', { type: 'button', className: 'pc-btn pc-btn-sm', 'data-notes-close': '', onclick: () => { st.panel = false; renderCard(); } }, t('ui.measure.close')));
    const filter = el('select', { className: 'pc-select', 'aria-label': t('ui.notes.filter'), 'data-notes-filter': '' }, ...['all', 'open', 'done', 'lost'].map((f) => el('option', { value: f }, t('ui.notes.filter.' + f) + (f === 'all' ? '' : ' (' + k[f] + ')'))));
    filter.value = st.filter;
    filter.addEventListener('change', () => { st.filter = filter.value; renderCard(); });
    const search = el('input', { type: 'search', className: 'pc-input', value: st.query, 'aria-label': t('ui.notes.search'), placeholder: t('ui.notes.search'), 'data-notes-search': '' });
    search.addEventListener('input', () => { st.query = search.value; renderCard(search); });
    const show = el('label', { className: 'pc-check' }, el('input', { type: 'checkbox', checked: st.show, 'data-notes-show': '' }), ' ' + t('ui.notes.show'));
    show.querySelector('input').addEventListener('change', (e) => { st.show = e.target.checked; markers(); });
    const rows = N.filtered(p, { filter: st.filter, query: st.query });
    const ul = el('ul', { className: 'pc-notes-list', 'data-notes-list': '' });
    for (const n of rows) {
      const tick = el('input', { type: 'checkbox', checked: n.done, 'aria-label': t('ui.notes.done', { n: n.n }), 'data-note-done': n.id });
      tick.addEventListener('click', (e) => e.stopPropagation());
      tick.addEventListener('change', () => edit(n.id, { done: tick.checked }, 'ui.notes.undo.done'));
      const del = el('button', { type: 'button', className: 'pc-btn pc-btn-sm', title: t('ui.notes.delete.title', { n: n.n }), 'aria-label': t('ui.notes.delete.title', { n: n.n }), 'data-note-delete': n.id }, '×');
      del.addEventListener('click', (e) => { e.stopPropagation(); remove(n.id); });
      const li = el('li', { className: 'pc-notes-row' + (n.done ? ' is-done' : '') + (n.lost ? ' is-lost' : '') + (st.sel === n.id ? ' is-sel' : ''), 'data-note-row': String(n.n), tabindex: '0' },
        tick, el('span', { className: 'pc-notes-n' }, String(n.n)),
        el('span', { className: 'pc-notes-text' }, n.text, el('small', {}, whatOn(n) + (n.lost ? ' · ' + t('notes.state.lost') : '') + (n.by || n.date ? ' · ' + [n.by, n.date].filter(Boolean).join(' ') : ''))), del);
      li.addEventListener('click', () => select(n.id));
      li.addEventListener('dblclick', () => { const s = project(n.at); openBox({ x: s ? s.cx : 200, y: s ? s.cy : 200, text: n.text, onKeep: (v) => edit(n.id, { text: v }) }); });
      li.addEventListener('keydown', (e) => { if (e.key === 'Enter') select(n.id); });
      ul.append(li);
    }
    const empty = !p.notes?.length ? el('p', { className: 'pc-note' }, t('ui.notes.empty')) : !rows.length ? el('p', { className: 'pc-note' }, t('ui.notes.none_shown')) : null;
    const actions = el('div', { className: 'pc-actions' },
      el('button', { type: 'button', className: 'pc-btn pc-btn-sm', 'data-notes-renumber': '', disabled: !p.notes?.length, onclick: renum }, t('ui.notes.renumber')),
      el('button', { type: 'button', className: 'pc-btn pc-btn-sm', 'data-notes-csv': '', disabled: !p.notes?.length, onclick: csv }, t('ui.notes.csv')));
    card.replaceChildren(head, el('div', { className: 'pc-notes-bar' }, filter, search, show), ...(empty ? [empty] : []), ul, actions);
    const f = arguments[0];
    if (f && f === search) { const ns = card.querySelector('[data-notes-search]'); ns.focus(); ns.setSelectionRange(ns.value.length, ns.value.length); }
  }

  function toggleCommand() { st.cmd = !st.cmd; if (st.cmd) { st.panel = true; ctx.status(t('ui.notes.start'), true); } else closeBox(); renderCard(); ctx.changed?.(); }
  function togglePanel() { st.panel = !st.panel; renderCard(); ctx.changed?.(); }
  function keydown(e) {
    if (st.box) return false;
    if (e.key === 'Escape' && st.cmd) { toggleCommand(); return true; }
    return false;
  }
  /** After a rebuild or an undo: the notes follow what they are on, markers and panel are drawn again. */
  function refresh() {
    const r = ctx.regen();
    if (part()?.notes && r) N.resolveNotes(part(), r);
    if (st.sel && !N.byId(part(), st.sel)) st.sel = null;
    markers(); renderCard();
  }

  return {
    state: st, get cmdActive() { return st.cmd; }, get panelOpen() { return st.panel; },
    pick, keydown, toggleCommand, togglePanel, refresh, update, select, redraw: () => { markers(); renderCard(); },
    hover: (h) => (h && h.kind === 'edge' && h.edge !== undefined && ctx.named() ? { kind: 'edges', edges: [h.edge] } : h && h.kind === 'face' ? { tris: h.tris } : null),
    api: { edit, remove, renum, csv, editBox },
  };
}

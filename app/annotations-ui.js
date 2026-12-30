/* SPDX-License-Identifier: Apache-2.0 */
/**
 * annotations-ui.js — datum flags, tolerance frames and size notes on the faces of the part (0.14 MW.405 lane 2).
 * UI module; the data and the rules are part-annotations.js (Node-tested); every symbol is gdt.js's own display list.
 *
 *   createAnnotations(ctx) → { tool, picking, pick(h, ev) → bool, hover(h), keydown(ev) → bool, startTool(kind), toggleShow(),
 *                              refresh(), redraw(), update(), treeLis() → [li], select(id), edit(id), api }
 *   ctx = { view, THREE, el, stage, status, changed, part() → part, regen() → rebuild, mode() → 'model'|…, target(h) → { on, at } | null
 *           (notes-ui.js's pick of a face or edge), hover(h), change(label, fn) (one undo step, no rebuild), renderTree() }
 * The symbols are an SVG layer over the view: each sits at the pinned point plus a screen offset, so it always faces the reader and keeps
 * one readable size while the view turns; only a transform changes with the camera (update(); no rebuild of the model, no redraw of
 * the symbol). Behind the part: dimmed (a ray test once the camera rests); lost: dashed. Drag moves the offset (one undo step).
 */
import * as A from './part-annotations.js';
import * as G from './gdt.js';
import * as TR from './topo-refs.js';
import * as D from './part-dimensions.js';   // 0.14 MW.456
import { t } from './i18n.js';

const PX = 3;   // screen pixels to a millimetre of the gdt.js display list
const NS = 'http://www.w3.org/2000/svg';
const sv = (name, attrs = {}, ...kids) => { const e = document.createElementNS(NS, name); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); for (const c of kids) e.append(c); return e; };
const KIND_ICON = { datum: 'bi-flag', fcf: 'bi-border-outer', size: 'bi-arrows-expand', dim: 'bi-rulers', ord: 'bi-distribute-horizontal' };   // i18n-ignore: icon class names

export function createAnnotations(ctx) {
  const { view, THREE, el } = ctx;
  const st = { pend: null, tool: null, show: true, sel: null, box: null, menu: null, cam: '', shownKey: '', check: null, note: '' };
  let layer = null, occTimer = 0, treeOpen = true;

  const part = () => ctx.part();
  const inModel = () => ctx.mode() === 'model';
  const list = () => part()?.annotations || [];
  const shown = () => (st.show && inModel() ? list().filter((a) => !a.hidden) : []);
  const ensureLayer = () => {
    if (layer) return layer;
    layer = sv('svg', { class: 'pc-annot-layer', 'data-annot-layer': '', 'aria-hidden': 'false' });
    ctx.stage.append(layer);
    return layer;
  };
  const project = (p) => {
    const r = view.canvas.getBoundingClientRect(), v = new THREE.Vector3(p[0], p[1], p[2]).project(view.camera);
    if (v.z < -1 || v.z > 1) return null;
    return { x: (v.x + 1) / 2 * r.width, y: (1 - v.y) / 2 * r.height, cx: r.left + (v.x + 1) / 2 * r.width, cy: r.top + (1 - v.y) / 2 * r.height };
  };

  // ---------------------------------------------------------------- drawing one symbol (gdt.js geometry, y up → SVG y down)
  const gdtRecord = (a, off) => G.newAnnotation(a.kind, { ...a, id: 'g1', view: 'front', at: [0, 0], off: [off[0] / PX, -off[1] / PX] });
  /** MW.456: a dimension or an ordinate series stands on the part: witness lines between projected model points, the figure at a readable size. */
  function dimSymbol(a) {
    const g = sv('g', { class: 'pc-annot-sym pc-annot-dimsym' });
    g.dataset.box = '0,0,1,1';
    return g;
  }
  const tblNow = () => { const r = ctx.regen(); return r && r.faces ? TR.tables(r) : null; };
  const px = (p) => project(p);
  /** Redraw the lines and figures of one dimension group for the camera as it is now (only attributes change). */
  function layoutDim(root, a) {
    const g = root.querySelector('.pc-annot-dimsym'), tbl = tblNow();
    if (!g || !tbl) { if (g) g.replaceChildren(); return false; }
    let geo;
    if (a.kind === 'ord') {
      const m = D.measureOrd(a, tbl);
      let gap = 0;
      if (!m.error) { const p0 = px(m.origin), p1 = px([m.origin[0] + m.axis[0], m.origin[1] + m.axis[1], m.origin[2] + m.axis[2]]); if (p0 && p1) { const per = Math.hypot(p1.x - p0.x, p1.y - p0.y); if (per > 1e-6) gap = 15 / per; } }
      geo = D.geometryOrd(a, tbl, { textGap: gap, T: t });
    } else geo = D.geometryDim(a, tbl, t);
    g.replaceChildren();
    if (geo.error) { root.style.display = 'none'; return false; }
    root.style.display = '';
    for (const [p, q] of geo.segs) {
      const s1 = px(p), s2 = px(q);
      if (!s1 || !s2) continue;
      const ln = { x1: s1.x.toFixed(1), y1: s1.y.toFixed(1), x2: s2.x.toFixed(1), y2: s2.y.toFixed(1) };
      g.append(sv('line', { class: 'pc-annot-line', ...ln }), sv('line', { class: 'pc-annot-hit-line', ...ln }));
    }
    for (const [tip, toward] of geo.arrows || []) {
      const s1 = px(tip), s2 = px(toward);
      if (!s1 || !s2) continue;
      const dx = s2.x - s1.x, dy = s2.y - s1.y, l = Math.hypot(dx, dy);
      if (l < 14) continue;
      const ux = dx / l, uy = dy / l, ah = 8, aw = 3;
      g.append(sv('polygon', { class: 'pc-annot-fill', points: `${s1.x},${s1.y} ${s1.x + ux * ah - uy * aw},${s1.y + uy * ah + ux * aw} ${s1.x + ux * ah + uy * aw},${s1.y + uy * ah - ux * aw}` }));
    }
    const label = (at, text, extra = {}) => {
      const s1 = px(at);
      if (!s1) return;
      const w = Math.max(14, text.length * 6.6 + 8), h = 17;
      g.append(sv('rect', { class: 'pc-annot-back pc-annot-hit', x: (s1.x - w / 2).toFixed(1), y: (s1.y - h / 2).toFixed(1), width: w, height: h, rx: 3 }));
      const tx = sv('text', { class: 'pc-annot-text', x: s1.x.toFixed(1), y: (s1.y + 4).toFixed(1), 'text-anchor': 'middle', 'font-size': 12, ...extra }); tx.textContent = text; g.append(tx);
    };
    if (geo.label) label(geo.label.at, geo.label.text, { 'data-dim-figure': '' });
    if (geo.label?.basic) {   // MW.1365: a basic size stands in a box
      const s1 = px(geo.label.at), w = Math.max(14, geo.label.text.length * 6.6 + 8), h = 17;
      if (s1) g.append(sv('rect', { class: 'pc-annot-line', 'data-dim-basic': '', style: 'fill:none;pointer-events:none', x: (s1.x - w / 2).toFixed(1), y: (s1.y - h / 2).toFixed(1), width: w, height: h }));
    }
    for (const it of geo.items || []) if (it.row) label(it.row, it.text, { 'data-ord-figure': it.i });
    return true;
  }
  function symbol(a, off) {
    if (D && (a.kind === 'dim' || a.kind === 'ord')) return dimSymbol(a);
    const g = sv('g', { class: 'pc-annot-sym' });
    if (a.kind === 'size') {
      const label = A.describeAnnotation(a), w = Math.max(24, label.length * 6.6 + 12), h = 20;
      const cx = off[0], cy = off[1];
      g.append(sv('line', { class: 'pc-annot-leader', x1: cx, y1: cy, x2: 0, y2: 0 }), sv('circle', { class: 'pc-annot-dot', cx: 0, cy: 0, r: 2.5 }),
        sv('rect', { class: 'pc-annot-back', x: cx - w / 2, y: cy - h / 2, width: w, height: h, rx: 3 }));
      const tx = sv('text', { class: 'pc-annot-text', x: cx, y: cy + 4, 'text-anchor': 'middle', 'font-size': 12 }); tx.textContent = label;
      g.append(tx);
      g.dataset.box = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2].join();
      return g;
    }
    const geo = G.annotationGeometry(gdtRecord(a, off), [0, 0]);
    const [x0, y0, x1, y1] = geo.box, pad = 2;
    const bx = x0 * PX - pad, by = -y1 * PX - pad, bw = (x1 - x0) * PX + 2 * pad, bh = (y1 - y0) * PX + 2 * pad;
    g.append(sv('rect', { class: 'pc-annot-back', x: bx, y: by, width: bw, height: bh, rx: 2 }));
    for (const s of geo.strokes) for (const q of s.segs) g.append(sv('line', { class: s === geo.strokes[1] ? 'pc-annot-leader' : 'pc-annot-line', x1: q[0] * PX, y1: -q[1] * PX, x2: q[2] * PX, y2: -q[3] * PX, 'stroke-width': Math.max(1, s.width * PX) }));
    for (const f of geo.fills) g.append(sv('polygon', { class: 'pc-annot-fill', points: f.pts.map((p) => p[0] * PX + ',' + -p[1] * PX).join(' ') }));
    for (const x of geo.texts) { const tx = sv('text', { class: 'pc-annot-text', x: x.x * PX, y: -x.y * PX, 'text-anchor': x.anchor || 'start', 'font-size': x.size * PX }); tx.textContent = x.text; g.append(tx); }
    g.dataset.box = [bx, by, bx + bw, by + bh].join();
    return g;
  }

  function draw() {
    const lay = ensureLayer();
    const rows = shown(), bad = new Set(A.issues(part() || {}).map((i) => i.id));
    const drawnNow = fileLines();
    const key = JSON.stringify([rows.map((a) => ({ ...a, at: 0 })), st.sel, [...bad], drawnNow.length, drawnNow.reduce((n, c) => n + c.strokes.length, 0), drawnNow[0]?.strokes[0]?.slice(0, 3)]);   // the symbols do not depend on the pinned point: it only places them
    if (key === st.shownKey && !st.force) { update(); return; }
    st.shownKey = key; st.force = false;
    lay.replaceChildren();
    if (drawnNow.length) lay.append(sv('g', { class: 'pc-pmi-lines', 'data-pmi-lines': '' }, ...drawnNow.map((c) => { const p = sv('path', { class: 'pc-pmi-line', 'data-pmi-callout': c.name }), tip = sv('title'); tip.textContent = c.name; p.append(tip); return p; })));
    for (const a of rows) {
      let g;
      try { g = symbol(a, a.off); } catch { continue; }   // a record gdt.js refuses is left out of the view (the list still has it)
      const box = g.dataset.box.split(',').map(Number);
      const hit = A.isDim(a) ? sv('g') : sv('rect', { class: 'pc-annot-hit', x: box[0], y: box[1], width: box[2] - box[0], height: box[3] - box[1] });
      const root = sv('g', { class: 'pc-annot', 'data-annot-id': a.id, 'data-annot-kind': a.kind, tabindex: 0, role: 'button', 'aria-label': A.describeAnnotation(a) }, g, hit);
      root.classList.toggle('is-lost', !!a.lost); root.classList.toggle('is-sel', st.sel === a.id); root.classList.toggle('is-issue', bad.has(a.id));
      const tip = sv('title'); tip.textContent = A.describeAnnotation(a) + (a.lost ? '\n' + t('ui.annot.lost_hint') : ''); root.append(tip);
      root.addEventListener('pointerdown', (e) => down(e, a.id));
      root.addEventListener('dblclick', (e) => { e.stopPropagation(); edit(a.id); });
      root.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); menu(a.id, e.clientX, e.clientY); });
      root.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.stopPropagation(); select(a.id); } });
      lay.append(root);
    }
    update();
  }

  // ---------------------------------------------------------------- MW.952: the callouts the opened file draws, as it draws them
  /** Those shown now: by default only the ones no symbol stands for. */
  function fileLines() {
    const p = part()?.pmi;
    if (!p || p.hidden || !st.show || !inModel()) return [];
    return p.drawn.filter((c) => p.all || !c.meaning);
  }
  function layoutLines(group) {
    const rows = fileLines(), r = view.canvas.getBoundingClientRect(), v = new THREE.Vector3();
    [...group.children].forEach((path, i) => {
      let d = '';
      for (const s of rows[i]?.strokes || []) {
        let pen = 'M';
        for (let k = 0; k + 2 < s.length; k += 3) {
          v.set(s[k], s[k + 1], s[k + 2]).project(view.camera);
          if (v.z < -1 || v.z > 1) { pen = 'M'; continue; }
          d += pen + ((v.x + 1) / 2 * r.width).toFixed(1) + ' ' + ((1 - v.y) / 2 * r.height).toFixed(1);
          pen = 'L';
        }
      }
      path.setAttribute('d', d);
    });
  }
  function filePmi(change) {
    chg(t('ui.pmi.undo'), () => { const p = part().pmi; for (const [k, val] of Object.entries(change)) if (val) p[k] = true; else delete p[k]; });
    st.force = true; draw(); ctx.renderTree?.();
  }
  let fileOpen = true;
  function fileLis() {
    const p = inModel() ? part()?.pmi : null;
    if (!p || (!p.drawn.length && !p.left.length && !p.list?.length)) return [];
    const head = el('button', { type: 'button', role: 'treeitem', className: 'pc-node pc-annot-head', dataset: { pmiFolder: '1' }, 'aria-expanded': String(fileOpen), onclick: () => { fileOpen = !fileOpen; ctx.renderTree?.(); } },
      el('i', { className: 'bi bi-file-earmark-ruled', 'aria-hidden': 'true' }), el('span', { className: 'pc-node-name' }, t('ui.pmi.folder')), el('span', { className: 'pc-node-val' }, String(p.drawn.length + (p.list?.length || 0))),
      el('span', { className: 'pc-node-flag' }, el('i', { className: 'bi bi-chevron-' + (fileOpen ? 'down' : 'up'), 'aria-hidden': 'true' })));
    const btn = (icon, label, on, act, fn) => el('button', { type: 'button', className: 'pc-fbtn pc-annot-show', 'data-pmi-act': act, title: label, 'aria-label': label, 'aria-pressed': String(on), onclick: (e) => { e.stopPropagation(); fn(); } }, el('i', { className: 'bi ' + icon, 'aria-hidden': 'true' }));
    const buttons = p.drawn.length ? [btn(p.all ? 'bi-layers-fill' : 'bi-layers', t('ui.pmi.show_all'), !!p.all, 'all', () => filePmi({ all: !p.all, hidden: false })),
      btn(p.hidden ? 'bi-eye-slash' : 'bi-eye', t('ui.pmi.show'), !p.hidden, 'show', () => filePmi({ hidden: !p.hidden }))] : [];
    const rows = p.drawn.map((c, i) => el('li', { role: 'none' }, el('div', { className: 'pc-node', role: 'treeitem', dataset: { pmiItem: String(i) } },
      el('i', { className: 'bi bi-vector-pen', 'aria-hidden': 'true' }), el('span', { className: 'pc-node-name' }, c.name || t('ui.pmi.unnamed', { n: i + 1 })), el('span'), el('span', { className: 'pc-node-flag' }))));
    for (const text of p.list || []) rows.push(el('li', { role: 'none' }, el('div', { className: 'pc-node', role: 'treeitem', title: text, dataset: { pmiCallout: '' } }, el('i', { className: 'bi bi-card-text', 'aria-hidden': 'true' }), el('span', { className: 'pc-node-name' }, text), el('span'), el('span', { className: 'pc-node-flag' }))));
    if (p.left.length) rows.unshift(el('li', { role: 'none' }, el('p', { className: 'pc-note', 'data-pmi-left': '' }, t('pmi.left.line', { list: p.left.map((x) => t('pmi.left.' + x.code, { n: x.n })).join('; ') }))));
    return [el('li', { role: 'none', className: 'pc-folder-li' }, el('div', { className: 'pc-folder-row' }, head, ...buttons), el('ul', { role: 'group', className: 'pc-fgroup', hidden: !fileOpen }, ...rows))];
  }

  /** After the camera moved: only each symbol's place changes. The dimming is worked out once the camera rests. */
  function update() {
    if (!layer) return;
    layer.classList.toggle('is-picking', !!st.tool);   // while a command waits for a click, the symbols do not take it
    const have = new Map(list().map((a) => [a.id, a]));
    for (const g of layer.children) {
      if (g.hasAttribute('data-pmi-lines')) { layoutLines(g); continue; }   // MW.952
      const a = have.get(g.dataset.annotId);
      if (a && A.isDim(a)) { g.removeAttribute('transform'); layoutDim(g, a); continue; }   // MW.456: its lines are in the view's own pixels
      const s = a && project(a.at);
      if (!s) { g.style.display = 'none'; continue; }
      g.style.display = ''; g.setAttribute('transform', `translate(${s.x.toFixed(1)} ${s.y.toFixed(1)})`);
    }
    const key = [...view.camera.matrixWorld.elements, view.camera.zoom].map((v) => v.toFixed(4)).join();
    if (key !== st.cam) { st.cam = key; clearTimeout(occTimer); occTimer = setTimeout(occlusion, 120); }
  }
  function occlusion() {
    if (!layer || !inModel() || !ctx.regen()?.mesh) return;
    const cam = view.camera, dir = new THREE.Vector3(); cam.getWorldDirection(dir);
    const eps = (view.viewHalf || 10) * 0.01;
    let n = 0;
    for (const g of layer.children) {
      if (g.style.display === 'none' || g.hasAttribute('data-pmi-lines') || n++ > 120) continue;
      const a = list().find((x) => x.id === g.dataset.annotId), s = a && !A.isDim(a) && project(a.at);
      if (!s) continue;
      let behind = false;
      try {
        const h = view.pickAt(s.cx, s.cy, { planes: false }), hp = h && (h.worldPoint || h.point);
        if (h && h.kind === 'face' && hp) {
          const dm = new THREE.Vector3(a.at[0], a.at[1], a.at[2]).sub(cam.position).dot(dir);
          const dh = new THREE.Vector3(hp[0], hp[1], hp[2]).sub(cam.position).dot(dir);
          behind = dh < dm - eps;
        }
      } catch { /* a view without a pick: not dimmed */ }
      g.classList.toggle('is-behind', behind);
    }
  }

  // ---------------------------------------------------------------- select, drag, menu
  function highlight(a) {
    view.setMarks?.(null);
    if (!a || !inModel()) { view.setHighlight(null); return; }
    const r = ctx.regen();
    if (A.isDim(a) && r) {   // MW.456: every reference lights up
      const tbl = TR.tables(r), faces = [], edges = [];
      for (const m of a.kind === 'dim' ? a.refs : [a.origin, ...(a.dir.ref ? [a.dir.ref] : []), ...a.members]) {
        const rec = TR.find(m.kind, tbl, m.ref);
        if (rec && m.kind === 'face') faces.push(rec.index); else if (rec && m.kind === 'edge') edges.push(rec.index);
      }
      view.setHighlight(null); view.setMarks?.({ faces, edges });
      return;
    }
    if (!r || a.lost || !a.on) return;
    const tbl = TR.tables(r), rec = TR.find(a.on.kind === 'edge' ? 'edge' : 'face', tbl, a.on.ref);
    if (!rec) return;
    view.setHighlight(null);
    view.setMarks?.(a.on.kind === 'edge' ? { edges: [rec.index], faces: [] } : { faces: [rec.index], edges: [] });
  }
  function select(id) {
    st.sel = id;
    const a = A.byId(part(), id);
    draw(); ctx.renderTree?.();
    highlight(a);   // after the tree is drawn: drawing it sets the model's own marks again
    if (a) ctx.status(A.describeAnnotation(a));
  }
  function down(e, id) {
    if (e.button !== 0) return;
    e.stopPropagation(); closeMenu();
    const a = A.byId(part(), id);
    if (!a) return;
    if (A.isDim(a)) { const up0 = () => { window.removeEventListener('pointerup', up0); select(id); }; window.addEventListener('pointerup', up0); return; }   // MW.456: its figure sits where the model puts it
    const x0 = e.clientX, y0 = e.clientY, o0 = [...a.off], root = e.currentTarget;
    let moved = false;
    const mv = (ev) => {
      const dx = ev.clientX - x0, dy = ev.clientY - y0;
      if (!moved && Math.hypot(dx, dy) < 4) return;
      moved = true;
      const o = [Math.max(-1500, Math.min(1500, o0[0] + dx)), Math.max(-1500, Math.min(1500, o0[1] + dy))];
      const s = project(a.at);
      root.replaceChildren(...(() => { const g = symbol(a, o); const b = g.dataset.box.split(',').map(Number); return [g, sv('rect', { class: 'pc-annot-hit', x: b[0], y: b[1], width: b[2] - b[0], height: b[3] - b[1] })]; })());
      if (s) root.setAttribute('transform', `translate(${s.x.toFixed(1)} ${s.y.toFixed(1)})`);
      root.dataset.off = o.join();
    };
    const up = () => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up);
      if (!moved) { select(id); return; }
      const o = (root.dataset.off || '').split(',').map(Number);
      if (o.length === 2 && o.every(Number.isFinite)) chg(t('ui.annot.undo.move'), () => { A.editAnnotation(part(), id, { off: o }); });
      st.force = true; draw();
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  }
  function closeMenu() { st.menu?.remove(); st.menu = null; }
  function menu(id, x, y) {
    closeMenu(); select(id);
    const a = A.byId(part(), id);
    if (!a) return;
    const r = ctx.stage.getBoundingClientRect();
    const b = (label, fn, name) => el('button', { type: 'button', className: 'pc-menu-item', 'data-annot-act': name, onclick: (e) => { e.stopPropagation(); closeMenu(); fn(); } }, label);
    const m = el('div', { className: 'pc-annot-menu', role: 'menu', 'data-annot-menu': '' },
      b(t('ui.annot.edit'), () => edit(id), 'edit'),
      ...(A.isDim(a) ? [b(t('ui.annot.next_plane'), () => nextPlane(id), 'plane')] : []),
      ...(a.kind === 'ord' ? [b(t('ui.annot.ord.add_to'), () => continueSeries(id), 'ord-add'), b(t('ui.annot.ord.other'), () => otherDirection(id), 'ord-other')] : []),
      b(a.hidden ? t('ui.annot.show_one') : t('ui.annot.hide'), () => hide(id, !a.hidden), 'hide'), b(t('ui.annot.delete'), () => remove(id), 'delete'));
    m.style.left = Math.max(4, Math.min(x - r.left, r.width - 150)) + 'px'; m.style.top = Math.max(4, Math.min(y - r.top, r.height - 110)) + 'px';
    m.addEventListener('pointerdown', (e) => e.stopPropagation());
    ctx.stage.append(m); st.menu = m;
    setTimeout(() => window.addEventListener('pointerdown', closeMenu, { once: true }), 0);
  }

  // ---------------------------------------------------------------- changes (one undo step each; never a rebuild)
  const chg = (label, fn) => { ctx.change(label, fn); ctx.renderTree?.(); ctx.changed?.(); };
  function hide(id, hidden = true) {
    if (!A.byId(part(), id)) return;
    chg(t(hidden ? 'ui.annot.undo.hide' : 'ui.annot.undo.show'), () => A.hideAnnotation(part(), id, hidden));
    draw();
  }
  function remove(id) {
    if (!A.byId(part(), id)) return;
    closeBox();
    chg(t('ui.annot.undo.remove'), () => A.removeAnnotation(part(), id));
    if (st.sel === id) { st.sel = null; highlight(null); }
    draw();
  }
  function add(kind, tg) {
    let made = null;
    chg(t('ui.annot.undo.add_' + kind), () => { made = A.addAnnotation(part(), { kind, on: tg.on, at: tg.at }); });
    if (made?.error) { ctx.status(made.error, true); return null; }
    return made;
  }

  // ---------------------------------------------------------------- the commands
  function startTool(kind) {
    closeBox();
    if (!inModel()) { ctx.status(t('ui.annot.model_only')); return; }
    st.pend = null;
    if (kind === 'ord') {   // a series is selected: Ordinate carries on with it (more clicks add members)
      const cur = A.byId(part(), st.sel);
      if (st.tool !== 'ord' && cur && cur.kind === 'ord' && !cur.lost) { st.tool = 'ord'; st.pend = { step: 'add', id: cur.id }; ctx.status(t('ui.annot.ord.step_add'), true); update(); ctx.changed?.(); return; }
    }
    st.tool = st.tool === kind ? null : kind;
    if (st.tool === 'dim') { st.pend = { step: 'first' }; ctx.status(t('ui.annot.dim.step_first'), true); }
    else if (st.tool === 'ord') { st.pend = { step: 'origin' }; ctx.status(t('ui.annot.ord.step_origin'), true); }
    else if (st.tool) ctx.status(t('ui.annot.start.' + kind), true);
    update();
    ctx.changed?.();
  }
  function hover(h) {
    if (!st.tool) return null;
    if (st.tool === 'dim' || st.tool === 'ord') {
      if (h && h.kind === 'face') return { tris: h.tris };
      return h && h.kind === 'edge' && h.edge !== undefined ? { kind: 'edges', edges: [h.edge] } : null;
    }
    if (h && h.kind === 'face') return { tris: h.tris };
    return h && h.kind === 'edge' && h.edge !== undefined && st.tool === 'size' && ctx.named() ? { kind: 'edges', edges: [h.edge] } : null;
  }
  /** One more click of Dimension or Ordinate (MW.456). */
  function pickDim(h, ev) {
    const tg = ctx.target(h, ev), m = D.memberOf(tg);
    if (!m) { ctx.status(t('ui.annot.need_pick')); return; }
    const r = ctx.regen(), tbl = r ? TR.tables(r) : null;
    const rec = tbl && TR.find(m.kind, tbl, m.ref);
    if (!rec) { ctx.status(t('ui.annot.need_pick')); return; }
    const done = (made) => {
      if (!made || made.error) { ctx.status(made?.error || t('annot.err.where'), true); return null; }
      st.sel = made.id; highlight(made); st.force = true; draw(); ctx.changed?.(); return made;
    };
    if (st.tool === 'dim') {
      const round = (m.kind === 'edge' && rec.circ) || (m.kind === 'face' && rec.type === 'cylinder');
      if (st.pend.step === 'first') {
        if (round) {   // a round face or edge: its diameter at once (Edit changes it to a radius)
          let made = null; chg(t('ui.annot.undo.add_dim'), () => { made = A.addDimension(part(), r, { mode: 'diameter', refs: [m] }); });
          if (done(made)) { st.tool = null; st.pend = null; edit(made.id); }
          return;
        }
        st.pend = { step: 'second', first: m, line: m.kind === 'edge' };
        ctx.status(t(m.kind === 'edge' ? 'ui.annot.dim.step_second_edge' : 'ui.annot.dim.step_second'), true);
        return;
      }
      let made = null; chg(t('ui.annot.undo.add_dim'), () => { made = A.addDimension(part(), r, { mode: 'distance', refs: [st.pend.first, m] }); });
      if (done(made)) { st.tool = null; st.pend = null; edit(made.id); }
      else if (made?.error) { /* the first pick stays: try another second one */ }
      return;
    }
    // ordinate
    if (st.pend.step === 'origin') { st.pend = { step: 'dir', origin: m }; ctx.status(t('ui.annot.ord.step_dir'), true); return; }
    if (st.pend.step === 'dir') {
      let made = null; chg(t('ui.annot.undo.add_ord'), () => { made = A.addOrdinate(part(), r, { origin: st.pend.origin, dir: m }); });
      if (done(made)) { st.pend = { step: 'add', id: made.id }; ctx.status(t('ui.annot.ord.step_add'), true); }
      return;
    }
    const sid = st.pend.id;
    let res = null; chg(t('ui.annot.undo.add_member'), () => { res = A.addOrdinateMember(part(), r, sid, m); });
    if (res.error) { ctx.status(res.error, true); return; }
    st.force = true; draw(); highlight(res); ctx.changed?.();
  }
  /** The pending edge becomes a length (Enter after one straight edge). */
  function finishPending() {
    if (st.tool === 'dim' && st.pend?.step === 'second' && st.pend.line) {
      let made = null; chg(t('ui.annot.undo.add_dim'), () => { made = A.addDimension(part(), ctx.regen(), { mode: 'length', refs: [st.pend.first] }); });
      if (made?.error) { ctx.status(made.error, true); return true; }
      st.sel = made.id; st.tool = null; st.pend = null; highlight(made); st.force = true; draw(); ctx.changed?.(); edit(made.id);
      return true;
    }
    if (st.tool === 'ord') { st.tool = null; st.pend = null; ctx.status(''); update(); ctx.changed?.(); return true; }
    return false;
  }
  function pick(h, ev) {
    if (!st.tool || !inModel()) return false;
    if (st.tool === 'dim' || st.tool === 'ord') { pickDim(h, ev); return true; }
    if (st.tool === 'repick') { repickAt(h); return true; }   // MW.478
    const kind = st.tool;
    const tg = ctx.target(h, null);   // no pointer: a click near a corner still takes the face
    const okKind = tg && (tg.on.kind === 'face' || (kind === 'size' && tg.on.kind === 'edge'));
    if (!okKind) { ctx.status(t(kind === 'size' ? 'ui.annot.need_face_or_edge' : 'ui.annot.need_face')); return true; }
    const made = add(kind, tg);
    if (!made) return true;
    st.tool = null; st.sel = made.id; highlight(made); draw(); ctx.changed?.();
    if (kind !== 'datum') edit(made.id);   // a frame and a size note ask for their values at once; a datum takes the next free letter
    return true;
  }
  function nextPlane(id) {
    const a = A.byId(part(), id);
    if (!A.isDim(a) || !ctx.regen()) return;
    chg(t('ui.annot.undo.plane'), () => { A.cyclePlane(part(), ctx.regen(), id); });
    st.force = true; draw();
    ctx.status(t('ui.annot.plane_is', { plane: t('ui.annot.plane.' + A.byId(part(), id).plane) }));
  }
  function continueSeries(id) {
    st.sel = id; st.tool = 'ord'; st.pend = { step: 'add', id }; closeBox();
    ctx.status(t('ui.annot.ord.step_add'), true); update(); ctx.changed?.();
  }
  function otherDirection(id) {
    let made = null; chg(t('ui.annot.undo.add_ord'), () => { made = A.addOtherDirection(part(), ctx.regen(), id); });
    if (made?.error) { ctx.status(made.error, true); return; }
    st.sel = made.id; st.force = true; draw(); highlight(made); continueSeries(made.id);
  }
  function keydown(e) {
    if (st.box) return false;
    if (e.key === 'Escape' && st.tool) { startTool(st.tool); return true; }
    if (e.key === 'Enter' && st.tool && finishPending()) return true;
    return false;
  }
  /** Keys with a dimension or series selected and no command running (called by input-ui through `selectedKey`). */
  function selectedKey(e) {
    if (e.key !== 'p' && e.key !== 'P') return false;
    if (e.ctrlKey || e.metaKey || e.altKey || !A.isDim(A.byId(part(), st.sel))) return false;
    nextPlane(st.sel); return true;
  }
  function toggleShow() { st.show = !st.show; draw(); ctx.renderTree?.(); ctx.changed?.(); ctx.status(t(st.show ? 'ui.annot.shown' : 'ui.annot.hidden_all')); }

  // ---------------------------------------------------------------- the edit box (gdt.js's fields)
  function closeBox() { st.box?.remove(); st.box = null; }
  function edit(id) {
    closeBox();
    const a = A.byId(part(), id);
    if (!a) return;
    const work = JSON.parse(JSON.stringify(a));
    const s = project(a.at), r = ctx.stage.getBoundingClientRect();
    const msg = el('p', { className: 'pc-note is-error', 'data-annot-msg': '', role: 'alert' });
    const field = (label, ctrl) => el('label', { className: 'pc-annot-field' }, el('span', {}, label), ctrl);
    const sel = (opts, val, on, name) => { const c = el('select', { className: 'pc-input', 'data-annot': name, onchange: (e) => on(e.target.value) }, ...opts.map(([v, l]) => el('option', { value: v, selected: v === val }, l))); return c; };
    const numIn = (val, on, name) => el('input', { type: 'text', inputMode: 'decimal', className: 'pc-input', 'data-annot': name, value: val === undefined ? '' : String(val), onchange: (e) => { on(e.target.value.trim()); } });
    const body = el('div', { className: 'pc-annot-fields' });
    const head = t('ui.annot.dlg.' + a.kind);
    const setNum = (key) => (v) => { if (v === '') delete work[key]; else work[key] = Number(v.replace(',', '.')); if (v !== '' && !Number.isFinite(work[key])) work[key] = NaN; };
    const fill = () => {
      body.replaceChildren();
      if (a.kind === 'datum') body.append(field(t('ui.annot.dlg.letter'), sel(G.DATUM_LETTERS.map((L) => [L, L]), work.letter, (v) => { work.letter = v; }, 'letter')));
      else if (a.kind === 'fcf') {
        const C = G.CHARACTERISTICS[work.char];
        body.append(field(t('ui.annot.dlg.char'), sel(Object.entries(G.CHARACTERISTICS).map(([k, c]) => [k, c.label]), work.char, (v) => {
          work.char = v; const c = G.CHARACTERISTICS[v];
          if (!c.dia) work.dia = false; else if (v === 'position' && !work.dia && !(work.datums || []).length) work.dia = true;
          if (!c.mod) { work.mod = ''; work.datums = (work.datums || []).map((x) => ({ ...x, mod: '' })); }
          if (c.datums === 'none') work.datums = []; else if (c.datums === 'required' && !(work.datums || []).length) work.datums = [{ letter: A.lettersUsed(part())[0] || 'A', mod: '' }];
          fill();
        }, 'char')));
        body.append(field(t('ui.annot.dlg.tol'), numIn(work.tol, (v) => { work.tol = Number(v.replace(',', '.')); }, 'tol')));
        if (C.dia) body.append(el('label', { className: 'pc-annot-field' }, el('input', { type: 'checkbox', 'data-annot': 'dia', checked: !!work.dia, onchange: (e) => { work.dia = e.target.checked; } }), el('span', {}, t('ui.annot.dlg.dia'))));
        if (C.mod) body.append(field(t('ui.annot.dlg.mod'), sel([['', t('ui.annot.dlg.mod_rfs')], ['M', 'MMC (Ⓜ)'], ['L', 'LMC (Ⓛ)']], work.mod || '', (v) => { work.mod = v; }, 'mod')));
        if (C.datums !== 'none') for (let i = 0; i < 3; i++) {
          const cur = (work.datums || [])[i];
          body.append(field(t('ui.annot.dlg.datum_n', { n: i + 1 }), sel([['', t('ui.annot.dlg.datum_none')], ...G.DATUM_LETTERS.map((L) => [L, L])], cur ? cur.letter : '', (v) => {
            const ds = (work.datums || []).slice(); while (ds.length < i + 1) ds.push({ letter: '', mod: '' });
            ds[i] = { ...ds[i], letter: v }; work.datums = ds.filter((d) => d.letter);
          }, 'datum' + (i + 1))));
        }
      } else if (A.isDim(a)) {   // MW.456: tolerance (a dimension), digits, the gap to the part and the annotation plane
        if (a.kind === 'dim' && (a.mode === 'diameter' || a.mode === 'radius')) body.append(field(t('ui.annot.dlg.mode'), sel([['diameter', t('annot.dim.diameter')], ['radius', t('annot.dim.radius')]], work.mode, (v) => { work.mode = v; }, 'mode')));
        if (a.kind === 'dim') body.append(field(t('ui.annot.dlg.plus'), numIn(work.plus, setNum('plus'), 'plus')), field(t('ui.annot.dlg.minus'), numIn(work.minus, setNum('minus'), 'minus')),
          field(t('ui.annot.dlg.upper'), numIn(work.upper, setNum('upper'), 'upper')), field(t('ui.annot.dlg.lower'), numIn(work.lower, setNum('lower'), 'lower')));
        if (a.kind === 'dim') {   // MW.1365: fit class, basic and reference
          const tick = (key, label) => el('label', { className: 'pc-annot-field' }, el('input', { type: 'checkbox', 'data-annot': key, checked: !!work[key], onchange: (e) => { if (e.target.checked) work[key] = true; else delete work[key]; } }), el('span', {}, label));
          body.append(field(t('mw1365.dlg.fit'), el('input', { type: 'text', className: 'pc-input', maxLength: 6, 'data-annot': 'fit', value: work.fit || '', onchange: (e) => { const v = e.target.value.trim(); if (v) work.fit = v; else delete work.fit; } })),
            tick('basic', t('mw1365.dlg.basic')), tick('ref', t('mw1365.dlg.ref')));
        }
        body.append(field(t('ui.annot.dlg.dec'), numIn(work.dec, (v) => { if (v === '') delete work.dec; else work.dec = Number(v); }, 'dec')),
          field(t('ui.annot.dlg.gap'), numIn(work.gap, (v) => { work.gap = Number(v.replace(',', '.')); }, 'gap')),
          field(t('ui.annot.dlg.plane'), sel(['x', 'y', 'z'].map((p) => [p, t('ui.annot.plane.' + p)]), work.plane, (v) => { work.plane = v; }, 'plane')));
        if (a.kind === 'ord') {
          const cur = A.byId(part(), id);
          const lst = el('ul', { className: 'pc-annot-members', 'data-ord-members': '' }, ...cur.members.map((m, i) => el('li', {}, el('span', {}, t('ui.annot.ord.member', { n: i + 1 }) + (m.lost ? ' (?)' : '')),
            el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', 'data-ord-drop': i, onclick: () => { chg(t('ui.annot.undo.remove_member'), () => { D.removeMember(A.byId(part(), id), i); }); st.force = true; draw(); edit(id); } }, t('ui.annot.delete')))));
          body.append(lst);
        }
      } else {
        body.append(field(t('ui.annot.dlg.text'), el('input', { type: 'text', className: 'pc-input', maxLength: 40, 'data-annot': 'text', value: work.text || '', onchange: (e) => { work.text = e.target.value; } })));
        body.append(field(t('ui.annot.dlg.plus'), numIn(work.plus, setNum('plus'), 'plus')), field(t('ui.annot.dlg.minus'), numIn(work.minus, setNum('minus'), 'minus')),
          field(t('ui.annot.dlg.upper'), numIn(work.upper, setNum('upper'), 'upper')), field(t('ui.annot.dlg.lower'), numIn(work.lower, setNum('lower'), 'lower')));
      }
    };
    fill();
    const apply = () => {
      for (const i of body.querySelectorAll('input,select')) i.dispatchEvent(new Event('change'));   // a typed value not yet committed by Enter
      const patch = A.isDim(a) ? { ...Object.fromEntries(['plus', 'minus', 'upper', 'lower', 'dec', ...(a.kind === 'dim' ? ['fit', 'basic', 'ref'] : [])].map((k) => [k, work[k] === undefined ? '' : work[k]])), gap: work.gap, plane: work.plane, ...(work.mode !== a.mode && a.kind === 'dim' ? { mode: work.mode } : {}) } : work;
      const trial = JSON.parse(JSON.stringify(a)); const probe = A.editAnnotation({ annotations: [trial] }, trial.id, patch);
      if (probe && probe.error) { msg.textContent = probe.error; return; }
      closeBox();
      chg(t('ui.annot.undo.edit'), () => { A.editAnnotation(part(), id, patch); });
      st.force = true;
      draw(); ctx.status(A.describeAnnotation(A.byId(part(), id)));
    };
    const box = el('div', { className: 'pc-annot-dialog', 'data-annot-dialog': a.kind, role: 'dialog', 'aria-label': head },
      el('p', { className: 'pc-props-sub' }, head), body, msg,
      el('div', { className: 'pc-actions' }, el('button', { type: 'button', className: 'pc-btn btn-plot btn-xs-cc is-primary', 'data-annot-apply': '', onclick: apply }, t('ui.annot.dlg.apply')),
        el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', 'data-annot-cancel': '', onclick: closeBox }, t('ui.annot.dlg.cancel'))));
    box.style.left = Math.max(4, Math.min((s ? s.x : 120) + 20, r.width - 300)) + 'px';
    box.style.top = Math.max(4, Math.min((s ? s.y : 120) + 20, r.height - 260)) + 'px';
    box.addEventListener('pointerdown', (e) => e.stopPropagation());
    box.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); closeBox(); } else if (e.key === 'Enter' && e.target.tagName !== 'SELECT') { e.preventDefault(); apply(); } });
    ctx.stage.append(box); st.box = box;
    box.querySelector('select,input')?.focus();
  }

  // ---------------------------------------------------------------- Check annotations (MW.478): what is wrong, each with its fix
  const EDIT_ONLY = ['kind_face', 'needs_datum', 'tol_bad'];   // no fix button: the line says what to change and a click opens the edit box
  function closeCheck() { st.check?.remove(); st.check = null; st.note = ''; }
  /** The view turns to the annotation: along the face's normal for a flat face, else from the middle of the part toward the pinned point. */
  function turnTo(a) {
    if (!a || !a.at || !inModel() || typeof view.lookAlong !== 'function') return;
    const r = ctx.regen(), rec = r && r.faces && !a.lost && a.on ? TR.find(a.on.kind === 'edge' ? 'edge' : 'face', TR.tables(r), a.on.ref) : null;
    let d = rec && rec.n ? new THREE.Vector3(rec.n[0], rec.n[1], rec.n[2]) : new THREE.Vector3(a.at[0], a.at[1], a.at[2]).sub(view.controls.target);
    if (d.length() < 1e-9) return;
    d.normalize();
    view.lookAlong(d, Math.abs(d.z) > 0.95 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1));
    update();
  }
  function goTo(i) {
    const a = A.byId(part(), i.id);
    if (!a) return;
    select(i.id); turnTo(a);
    if (EDIT_ONLY.includes(i.code)) edit(i.id);
  }
  function repickAt(h) {
    const id = st.pend && st.pend.id, a = A.byId(part(), id);
    const tg = ctx.target(h, null);
    if (!a || !tg || (tg.on.kind !== 'face' && !(a.kind === 'size' && tg.on.kind === 'edge'))) { ctx.status(t(a && a.kind === 'size' ? 'ui.annot.need_face_or_edge' : 'ui.annot.need_face'), true); return; }
    let res = null; chg(t('ui.annot.undo.repick'), () => { res = A.repickAnnotation(part(), id, tg); });
    if (res && res.error) { ctx.status(res.error, true); return; }
    st.tool = null; st.pend = null; st.sel = id; st.force = true; resolve(); highlight(A.byId(part(), id)); draw(); ctx.changed?.(); ctx.status('');
    if (st.check) renderCheck();
  }
  function doFix(i) {
    if (i.fix === 'repick') {
      closeBox(); st.tool = 'repick'; st.pend = { step: 'repick', id: i.id }; select(i.id);
      ctx.status(t('ui.annot.fix.repick_step'), true); update(); ctx.changed?.();
      return;
    }
    let res = null;
    chg(t('ui.annot.undo.fix_' + i.fix), () => { res = A.applyFix(part(), i); });
    if (!res || res.error) { ctx.status(t('ui.annot.fix.failed'), true); return; }
    st.note = res.frames && res.frames.length ? t('ui.annot.fix.frames_named', { letter: res.letter, frames: res.frames.map((f) => A.describeAnnotation(A.byId(part(), f))).join('; ') }) : '';
    st.force = true; draw(); renderCheck();
  }
  function renderCheck() {
    if (!st.check) return;
    const found = A.issues(part() || {}, ctx.regen()), n = list().length;
    const rows = found.map((i) => el('li', { className: 'pc-annot-issue', 'data-annot-issue': i.code, 'data-annot-id': i.id },
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-annot-issue-line', 'data-annot-goto': i.id, onclick: () => goTo(i) }, A.issueText(i)),
      ...(i.fix ? [el('button', { type: 'button', className: 'pc-btn btn-plot btn-xs-cc', 'data-annot-fix': i.fix, onclick: () => doFix(i) }, t('ui.annot.fix.' + i.fix))] : [])));
    const kids = [el('p', { className: 'pc-props-sub' }, t('ui.annot.check.title')),
      found.length ? el('ul', { className: 'pc-annot-issues', role: 'list' }, ...rows) : el('p', { className: 'pc-note', 'data-annot-clear': '' }, t('ui.annot.check.clear', { n })),
      ...(st.note ? [el('p', { className: 'pc-note', 'data-annot-note': '' }, st.note)] : []),
      el('div', { className: 'pc-actions' }, el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', 'data-annot-check-close': '', onclick: closeCheck }, t('ui.annot.check.close')))];
    st.check.replaceChildren(...kids);
  }
  function openCheck() {
    if (!inModel()) { ctx.status(t('ui.annot.model_only')); return; }
    if (st.check) { closeCheck(); return; }
    st.check = el('div', { className: 'pc-annot-check', 'data-annot-check': '', role: 'dialog', 'aria-label': t('ui.annot.check.title') });
    st.check.addEventListener('pointerdown', (e) => e.stopPropagation());
    st.check.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); closeCheck(); } });
    ctx.stage.append(st.check);
    renderCheck();
  }

  // ---------------------------------------------------------------- the tree: an Annotations folder
  function treeLis() {
    const rows = inModel() ? list() : [];
    if (!rows.length) { const file = fileLis(); return file.length ? [el('li', { role: 'none', className: 'pc-tree-sep' }), ...file] : []; }
    const bad = new Map(); for (const i of A.issues(part())) if (!bad.has(i.id)) bad.set(i.id, A.issueText(i));
    const head = el('button', { type: 'button', role: 'treeitem', className: 'pc-node pc-annot-head' + (bad.size ? ' is-warn' : ''), dataset: { annotFolder: '1' }, 'aria-expanded': String(treeOpen), onclick: () => { treeOpen = !treeOpen; ctx.renderTree?.(); } },
      el('i', { className: 'bi bi-border-outer', 'aria-hidden': 'true' }), el('span', { className: 'pc-node-name' }, t('ui.annot.folder')), el('span', { className: 'pc-node-val' }, String(rows.length)),
      el('span', { className: 'pc-node-flag' }, bad.size ? '⚠ ' : '', el('i', { className: 'bi bi-chevron-' + (treeOpen ? 'down' : 'up'), 'aria-hidden': 'true' })));
    const showBtn = el('button', { type: 'button', className: 'pc-fbtn pc-annot-show', 'data-annot-show': '', title: t('ui.annot.show_all'), 'aria-label': t('ui.annot.show_all'), 'aria-pressed': String(st.show), onclick: (e) => { e.stopPropagation(); toggleShow(); } },
      el('i', { className: 'bi bi-' + (st.show ? 'eye' : 'eye-slash'), 'aria-hidden': 'true' }));
    const checkBtn = el('button', { type: 'button', className: 'pc-fbtn pc-annot-checkbtn', 'data-annot-check-open': '', title: t('ui.annot.check'), 'aria-label': t('ui.annot.check'), onclick: (e) => { e.stopPropagation(); openCheck(); } },
      el('i', { className: 'bi bi-clipboard-check', 'aria-hidden': 'true' }));
    const kids = el('ul', { role: 'group', className: 'pc-fgroup', hidden: !treeOpen }, ...rows.map((a) => {
      const warn = bad.get(a.id);
      const b = el('button', { type: 'button', role: 'treeitem', className: 'pc-node' + (warn ? ' is-warn' : '') + (a.hidden ? ' is-off' : '') + (a.lost ? ' is-lost' : ''), dataset: { annotItem: a.id }, 'aria-selected': String(st.sel === a.id),
        title: warn || (a.lost ? t('ui.annot.lost_hint') : A.describeAnnotation(a)),
        onclick: () => select(a.id), ondblclick: (e) => { e.preventDefault(); edit(a.id); },
        oncontextmenu: (e) => { e.preventDefault(); menu(a.id, e.clientX, e.clientY); } },
      el('i', { className: 'bi ' + KIND_ICON[a.kind], 'aria-hidden': 'true' }), el('span', { className: 'pc-node-name' }, A.describeAnnotation(a)), el('span'),
      el('span', { className: 'pc-node-flag' }, warn ? '⚠' : a.lost ? t('ui.annot.flag_lost') : a.hidden ? t('ui.annot.flag_hidden') : ''));
      return el('li', { role: 'none' }, b);
    }));
    return [el('li', { role: 'none', className: 'pc-tree-sep' }), el('li', { role: 'none', className: 'pc-folder-li' }, el('div', { className: 'pc-folder-row' }, head, checkBtn, showBtn), kids), ...fileLis()];
  }

  // ---------------------------------------------------------------- following a rebuild, an undo, a mode change
  function resolve() { if (part()?.annotations && ctx.regen()) A.resolveAnnotations(part(), ctx.regen()); }
  function refresh() {
    resolve();
    if (st.sel && !A.byId(part(), st.sel)) st.sel = null;
    if (!inModel() && st.tool) st.tool = null;
    if (!inModel()) closeCheck();
    draw();
    if (st.check) renderCheck();
  }

  return {
    state: st, get tool() { return st.tool; }, get picking() { return !!st.tool; }, get showing() { return st.show; },
    pick, hover, keydown, selectedKey, startTool, toggleShow, openCheck, refresh, redraw: () => { if (!inModel()) st.tool = null; draw(); }, update, treeLis, select, edit,
    api: { add, remove, hide, edit, select, closeBox, openCheck, closeCheck, doFix, goTo, nextPlane, continueSeries, otherDirection, finishPending },
  };
}

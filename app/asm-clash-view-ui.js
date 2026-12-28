/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-clash-view-ui.js — 0.16 MW.1266: the interference results in the view. The shared volume of each shown overlap is drawn
 * over the parts in the error color while the parts are paler; pointing at a row lights it and its two parts, choosing it
 * keeps it lit and frames it, Isolate hides every other part. All of it is view state: nothing goes into the assembly, the
 * file or undo, and a result that goes (a part moved, a new check) takes the drawing with it. The order and the caps are in
 * asm-clash-view.js (Node-tested); the sort and the Draw overlaps switch are kept while the page is open.
 *
 *   createClashView(ctx) → { sync(), drop(), fresh(), active, keydown(e) → bool, hides(id), rows(list), rowButton(c, words, bad), controls() }
 *   ctx = { ST, THREE(), el, btn, check, selectInput, instName(id), world(), shown(world), showInstances(), renderAll(), fill(rows) }
 */
import { t } from './i18n.js';
import { CLASH_SORTS, clashKey, hasSlab, sortClashes, overlapMeshes, MAX_SLAB_ROWS } from './asm-clash-view.js';
import { filterClashes } from './assembly.js';
import * as WS from './workspaces.js';

const OVERLAY = 'clash-slabs';

export function createClashView(ctx) {
  const { ST, el, btn } = ctx;
  const st = { sort: 'vol', draw: true, hover: null, chosen: null, iso: null, list: null, sig: '', left: 0 };
  const seen = new WeakMap();
  let serial = 0;
  const of = (o) => { if (!seen.has(o)) seen.set(o, ++serial); return seen.get(o); };

  const here = () => ST.mode === 'assembly' && ST.asm && (!ST.ws || ST.ws === WS.DESIGN) && !ST.asmDraw?.active;
  const shownRows = () => (here() && ST.clashes ? filterClashes(ST.asm, ST.clashes).shown : []);
  const rows = (list) => sortClashes(list, st.sort, ctx.instName);

  function clear() {
    const v = ST.view;
    if (st.sig) { v.setOverlay(OVERLAY, null); v.setInstancePale(false); st.sig = ''; v.render(); }
    st.left = 0;
  }
  /** Leaving the assembly (closed, another file, a part edited): nothing of the view state stays. */
  function drop() { st.hover = st.chosen = st.iso = null; st.list = null; clear(); }

  /** A new check: the choice and Isolate end before the panel is drawn again. */
  function fresh() {
    const was = !!st.iso;
    st.hover = st.chosen = st.iso = null;
    if (was) ctx.showInstances();
  }

  /** Bring the view in line with the results: called after the parts are placed and after the panel is drawn. */
  function sync() {
    if (ST.mode !== 'assembly' || !ST.asm) { drop(); return; }
    let replace = false;
    if (st.list !== ST.clashes) { replace = !!st.iso; st.list = ST.clashes; st.hover = st.chosen = st.iso = null; }   // a new check, or none
    const list = shownRows(), keys = new Set(list.map(clashKey));
    if (st.chosen && here() && !keys.has(st.chosen)) { replace = replace || !!st.iso; st.chosen = st.iso = null; }   // its row was hidden
    if (st.hover && !keys.has(st.hover)) st.hover = null;
    if (replace) { ctx.showInstances(); return; }   // the hidden parts come back (showInstances ends here again)
    draw(list);
  }

  function draw(list) {
    const { view } = ST, THREE = ctx.THREE();
    if (!list.length || !THREE || !ST.asmPlace) { clear(); return; }
    const ordered = rows(list);
    if (st.draw) ctx.fill(ordered.filter(hasSlab).slice(0, MAX_SLAB_ROWS).filter((c) => !c.mesh));   // a kind shown after the check
    const slabs = st.draw ? overlapMeshes(ordered) : { drawn: [], dropped: 0 };
    st.left = slabs.dropped;
    const world = ctx.world(), shown = ctx.shown(world), lit = st.hover || st.chosen;
    const litRow = lit && list.find((c) => clashKey(c) === lit);
    const sig = JSON.stringify([slabs.drawn.map((c) => of(c)), st.draw, lit, st.chosen, litRow ? [litRow.a, litRow.b] : null,
      ST.view.instances.map((r) => [r.id, of(r.data), Array.from(r.matrix, (v) => Math.round(v * 1e6))])]);
    view.setInstancePale(st.draw && slabs.drawn.length > 0);
    if (sig === st.sig) return;
    st.sig = sig;
    const group = new THREE.Group();
    const red = view.token('--layer-red', '#c0392b'), light = view.colors.pick;
    const geometry = (mesh) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(mesh.positions), 3));
      g.setIndex(new THREE.BufferAttribute(Uint32Array.from(mesh.indices), 1));
      return g;
    };
    const add = (o, order, data) => { o.renderOrder = order; o.raycast = () => {}; o.frustumCulled = false; Object.assign(o.userData, data); group.add(o); };
    for (const c of slabs.drawn) {
      const on = clashKey(c) === lit, g = geometry(c.mesh);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: red, transparent: true, opacity: on ? 0.95 : lit ? 0.4 : 0.75, side: THREE.DoubleSide, depthTest: false, depthWrite: false }));
      // the shared volume was found where the parts really are: an exploded view moves it with the first of the two
      const real = world.get(c.a), drawn = shown.get(c.a);
      if (real && drawn && drawn !== real) {
        m.matrixAutoUpdate = false;
        m.matrix.fromArray(drawn).multiply(new THREE.Matrix4().fromArray(real).invert());
      }
      add(m, 15, { clashSlab: clashKey(c), lit: on });
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(g, 25), new THREE.LineBasicMaterial({ color: on ? light : red, transparent: true, depthTest: false }));
      edges.matrixAutoUpdate = m.matrixAutoUpdate; edges.matrix.copy(m.matrix);
      add(edges, 16, { clashEdge: clashKey(c) });
    }
    if (litRow) {
      for (const id of [litRow.a, litRow.b]) {
        const r = view.instances.find((x) => x.id === id);
        if (!r) continue;
        const tint = new THREE.Mesh(geometry(r.data), new THREE.MeshBasicMaterial({ color: light, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
        tint.matrixAutoUpdate = false; tint.matrix.fromArray(r.matrix);
        add(tint, 9, { clashPart: id });
      }
    }
    view.setOverlay(OVERLAY, group);
    view.render();
  }

  /** The chosen row's two parts, framed. */
  function frame(c) {
    const THREE = ctx.THREE(), box = new THREE.Box3(), v = new THREE.Vector3(), m = new THREE.Matrix4();
    for (const r of ST.view.instances) {
      if (r.id !== c.a && r.id !== c.b) continue;
      m.fromArray(r.matrix);
      const P = r.data.positions;
      for (let k = 0; k < P.length; k += 3) box.expandByPoint(v.set(P[k], P[k + 1], P[k + 2]).applyMatrix4(m));
    }
    if (!box.isEmpty()) ST.view.frameBox(box.min.toArray(), box.max.toArray());
  }

  function choose(c) {
    const key = clashKey(c), off = st.chosen === key, was = !!st.iso;
    st.chosen = off ? null : key; st.hover = off ? null : key; st.iso = null;
    if (was) ctx.showInstances(); else draw(shownRows());
    ctx.renderAll();
    if (!off) frame(c);
  }
  function hover(key) { if (st.hover === key) return; st.hover = key; draw(shownRows()); }
  function isolate() {
    const c = shownRows().find((x) => clashKey(x) === st.chosen);
    if (st.iso) st.iso = null; else if (c) st.iso = new Set([c.a, c.b]); else return;
    ctx.showInstances(); ctx.renderAll();
    if (c && st.iso) frame(c);
  }
  /** Esc leaves Isolate first, then lets the chosen row go. */
  function keydown(e) {
    if (e.key !== 'Escape') return false;
    if (st.iso) { isolate(); return true; }
    if (st.chosen) { st.chosen = st.hover = null; draw(shownRows()); ctx.renderAll(); return true; }
    return false;
  }

  /** What a row of the list carries: its button (the words) with pointing and choosing. */
  function rowButton(c, words, bad) {
    const b = btn(words, () => choose(c), 'pc-linkbtn grow' + (bad ? ' is-bad' : ''), { style: 'text-align:left', dataset: { clashPick: '' }, 'aria-pressed': String(st.chosen === clashKey(c)) });
    b.addEventListener('pointerenter', () => hover(clashKey(c)));
    b.addEventListener('pointerleave', () => hover(null));
    b.addEventListener('focus', () => hover(clashKey(c)));
    b.addEventListener('blur', () => hover(null));
    return b;
  }

  /** Sort by · Draw overlaps · Isolate / Show all, and the line that says what the caps left out. */
  function controls() {
    const names = { vol: t('mw1266.sort.vol'), name: t('mw1266.sort.name'), kind: t('mw1266.sort.kind') };
    const sort = ctx.selectInput(CLASH_SORTS.map((k) => [k, names[k]]), st.sort, (v) => { st.sort = v; ctx.renderAll(); draw(shownRows()); });
    sort.dataset.clashSort = ''; sort.setAttribute('aria-label', t('mw1266.sort'));
    const box = ctx.check(t('mw1266.draw'), st.draw, (v) => { st.draw = v; draw(shownRows()); ctx.renderAll(); });
    box.dataset.clashDraw = '';
    const out = [el('div', { className: 'pc-actions', dataset: { clashView: '' } },
      el('label', {}, el('span', { className: 'pc-props-sub' }, t('mw1266.sort') + ' '), sort), box,
      btn(st.iso ? t('mw1266.show_all') : t('mw1266.isolate'), isolate, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { disabled: !st.iso && !st.chosen, title: t('mw1266.isolate_hint'), dataset: { clashIsolate: '' } }))];
    if (st.draw && st.left) out.push(el('p', { className: 'pc-note', dataset: { clashNotDrawn: String(st.left) } }, t('mw1266.not_drawn', { n: st.left })));
    return out;
  }

  return { sync, drop, fresh, keydown, rows, rowButton, controls, hides: (id) => !!st.iso && !st.iso.has(id), get active() { return !!(st.iso || st.chosen); } };
}

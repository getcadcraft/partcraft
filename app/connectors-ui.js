/* SPDX-License-Identifier: Apache-2.0 */
/**
 * connectors-ui.js — connectors on a part (0.14 MW.370): the Connector command, the Connectors folder in the tree, the panel of one
 * connector, and the three-arrow marks in the view with their names on hover. The data and the rules are connectors.js.
 * In an assembly the joints pick them: asm-connectors.js and asm-connectors-ui.js.
 */
import * as C from './connectors.js';
import * as TR from './topo-refs.js';
import { t } from './i18n.js';

const COLORS = [0xd9333f, 0x1f9d55, 0x2563eb];   // X, Y, Z
/** The three arrows of one frame { o, x, y, z }, k long (the axis, Z, longer). Used here and by the assembly (asm-connectors-ui.js). */
export function markLines(THREE, f, k, opacity = 1) {
  return [f.x, f.y, f.z].map((axis, i) => {
    const len = k * (i === 2 ? 1.5 : 0.8), side = i === 0 ? f.y : f.x;
    const at = (a, s = 0) => new THREE.Vector3(...[0, 1, 2].map((j) => f.o[j] + axis[j] * a + side[j] * s));
    const tip = at(len), geo = new THREE.BufferGeometry().setFromPoints([at(0), tip, tip, at(len * 0.75, len * 0.12), tip, at(len * 0.75, -len * 0.12)]);
    const line = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: COLORS[i], depthTest: false, transparent: true, opacity }));
    line.renderOrder = 18;
    return line;
  });
}
const KIND_KEYS = () => [['', t('connectors.joint.none')], ...C.JOINT_KINDS.map((k) => [k, t('connectors.joint.' + k)])];

export function createConnectors({ view, THREE, el, stage, status, commitView, renderAll, field, numInput, textInput, selectInput, check, btn, part, regen, pick, sel, select, inModel }) {
  let open = true;
  const list = () => part()?.connectors || [];
  const byId = (id) => list().find((c) => c.id === id) || null;
  const current = () => (sel()?.kind === 'connector' ? byId(sel().id) : null);
  const change = (label, fn) => { commitView(label, fn); renderAll(); };

  // ---------------------------------------------------------------- adding
  /** The reference and placement of what is picked in the view, or typed at the origin when nothing is. */
  function fromPick() {
    const p = pick(), r = regen(), tbl = TR.tables(r);
    let at = null, rec = null;
    if (p?.kind === 'face' && p.face !== undefined) {
      rec = tbl.faces.find((f) => f.index === p.face) || null;
      if (rec) at = rec.type === 'plane' ? 'face' : rec.axis ? 'round' : null;
      if (rec && !at) return null;   // a curved face with no axis
    } else if (p?.kind === 'edge' && p.edge !== undefined) {
      rec = tbl.edges.find((e) => e.index === p.edge) || null;
      if (rec) at = 'edge';
    } else if (p?.kind === 'point') {
      rec = TR.nearest('vertex', tbl, p.p, 0.01);
      if (rec) at = 'vertex';
      else return { place: { kind: 'vertex', p: [...p.p] } };
    }
    if (at) {
      const ref = { at, on: TR.refOf(at === 'round' ? 'face' : at, rec) };
      const got = C.placeFromRef(tbl, ref);
      return got ? { ref: { at, on: got.on }, place: got.place } : null;
    }
    if (p) return null;
    return { place: { kind: 'typed', origin: [0, 0, 0], angles: [0, 0] } };
  }

  function start() {
    if (!inModel()) return;
    if (list().length >= C.MAX_CONNECTORS) { status(t('connectors.status.full', { n: C.MAX_CONNECTORS }), true); return; }
    const got = fromPick();
    if (!got) { status(t('connectors.status.cannot'), true); return; }
    const id = C.nextId(part()), name = t('connectors.default_name', { n: +id.slice(1) });
    open = true;
    change(t('connectors.undo.add'), () => { (part().connectors ||= []).push({ id, name, ...got }); });
    select(id);
    status(t(got.ref ? 'connectors.status.added' : 'connectors.status.added_typed', { name }));
  }

  function remove(id) {
    const c = byId(id);
    if (!c) return;
    change(t('connectors.undo.delete'), () => {
      part().connectors = list().filter((x) => x.id !== id);
      if (!part().connectors.length) delete part().connectors;
    });
    if (sel()?.kind === 'connector' && sel().id === id) select(null);
    status(t('connectors.status.deleted', { name: c.name }));
  }

  const set = (id, fn) => change(t('connectors.undo.change'), () => { const c = byId(id); if (c) fn(c); });
  const setFlag = (c, key, on) => set(c.id, (g) => { if (on) g[key] = true; else delete g[key]; });

  // ---------------------------------------------------------------- the tree's folder
  function treeLis() {
    const all = list();
    if (!all.length) return [];
    const lost = all.filter((c) => c.lost).length, anyShown = all.some((c) => !c.hidden);
    const icon = (name) => el('i', { className: 'bi bi-' + name, 'aria-hidden': 'true' });
    const eye = (hidden, label, fn, data) => el('button', { type: 'button', className: 'pc-fbtn', title: label, 'aria-label': label, dataset: data, onclick: (e) => { e.stopPropagation(); fn(); } }, icon(hidden ? 'eye-slash' : 'eye'));
    const head = el('div', { className: 'pc-folder-row' },
      el('button', { type: 'button', role: 'treeitem', className: 'pc-node pc-spots-head' + (lost ? ' is-warn' : ''), dataset: { connectorsFolder: '1' }, 'aria-expanded': String(open), onclick: () => { open = !open; renderAll(); } },
        icon('plugin'), el('span', { className: 'pc-node-name' }, t('connectors.folder')), el('span', { className: 'pc-node-val' }, String(all.length)),
        el('span', { className: 'pc-node-flag' }, lost ? '⚠ ' : '', icon('chevron-' + (open ? 'down' : 'up')))),
      eye(!anyShown, anyShown ? t('connectors.hide_all') : t('connectors.show_all'), () => change(t('connectors.undo.change'), () => { for (const c of list()) { if (anyShown) c.hidden = true; else delete c.hidden; } }), { connectorsAll: '1' }));
    const kids = el('ul', { role: 'group', className: 'pc-fgroup', hidden: !open }, ...all.map((c) => el('li', { role: 'none' }, el('div', { className: 'pc-folder-row' },
      el('button', {
        type: 'button', role: 'treeitem', className: 'pc-node' + (c.lost ? ' is-warn' : ''), dataset: { connectorItem: c.id }, title: c.lost ? t('connectors.lost') : null,
        'aria-selected': String(current()?.id === c.id), onclick: () => select(c.id),
        onkeydown: (e) => { if (e.key === 'Delete') { e.preventDefault(); e.stopPropagation(); remove(c.id); } },
      }, icon(c.lost ? 'exclamation-triangle-fill' : 'plugin'), el('span', { className: 'pc-node-name' }, c.name), el('span'), el('span', { className: 'pc-node-flag' }, c.lost ? '⚠' : '')),
      eye(c.hidden, c.hidden ? t('connectors.show', { name: c.name }) : t('connectors.hide', { name: c.name }), () => setFlag(c, 'hidden', !c.hidden), { connectorEye: c.id })))));
    return [el('li', { role: 'none', className: 'pc-tree-sep' }), el('li', { role: 'none', className: 'pc-folder-li' }, head, kids)];
  }

  // ---------------------------------------------------------------- the panel of one connector
  /** → { head, nodes } for the Properties panel, or null when no connector is selected. */
  function panel() {
    const c = current();
    if (!c) return null;
    const grid = [];
    grid.push(...field(t('connectors.props.name'), textInput(c.name, (v) => { if (v) set(c.id, (g) => { g.name = v; }); }, { max: 80 })));
    const flip = check(t('connectors.props.flip'), c.flip, (on) => setFlag(c, 'flip', on));
    const num = (key, label, opt) => grid.push(...field(label, numInput(c[key] || 0, (v) => set(c.id, (g) => { if (v) g[key] = v; else delete g[key]; }), opt)));
    grid.push(flip);
    num('turn', t('connectors.props.turn'), { min: -360, max: 360, kind: 'angle' });
    num('offset', t('connectors.props.offset'), {});
    if (c.place.kind === 'typed') {
      const xyz = (i, label) => grid.push(...field(label, numInput(c.place.origin[i], (v) => set(c.id, (g) => { g.place.origin[i] = v; }))));
      xyz(0, 'X'); xyz(1, 'Y'); xyz(2, 'Z');
      const ang = (i, label) => grid.push(...field(label, numInput(c.place.angles?.[i] || 0, (v) => set(c.id, (g) => { g.place.angles = [...(g.place.angles || [0, 0])]; g.place.angles[i] = v; }), { min: -360, max: 360, kind: 'angle' })));
      ang(0, t('connectors.props.tilt_x')); ang(1, t('connectors.props.tilt_y'));
    }
    // a straight edge: Z along the edge, or square to one of its two faces
    if (c.ref?.at === 'edge' && c.place.kind === 'edge') {
      const faces = c.ref.on.faces;
      grid.push(...field(t('connectors.props.z'), selectInput([['', t('connectors.props.along_edge')], ...faces.map((n, i) => [n, t('connectors.props.face_normal', { n: i + 1 })])], c.ref.face || '', (v) => set(c.id, (g) => {
        if (v) g.ref.face = v; else delete g.ref.face;
        const got = C.placeFromRef(TR.tables(regen()), g.ref);
        if (got) { g.place = got.place; delete g.lost; }
      }))));
    }
    grid.push(...field(t('connectors.props.joint'), selectInput(KIND_KEYS(), c.kind || '', (v) => set(c.id, (g) => { if (v) g.kind = v; else delete g.kind; }))));
    const f = C.frame(c), n3 = (a) => a.map((v) => (Math.abs(v) < 5e-7 ? 0 : +v.toFixed(3))).join(', ');
    const nodes = [];
    if (c.lost) nodes.push(el('p', { className: 'pc-note is-warn', dataset: { connectorLost: c.id } }, t('connectors.lost')));
    nodes.push(el('div', { className: 'pc-props' }, ...grid),
      el('p', { className: 'pc-note', dataset: { connectorAt: c.id } }, t('connectors.props.where', { at: n3(f.o), dir: n3(f.z) })),
      el('p', { className: 'pc-note' }, t('connectors.props.note')),
      el('div', { className: 'pc-actions' }, btn(t('connectors.props.delete'), () => remove(c.id), 'pc-btn btn-line btn-xs-cc', { dataset: { connectorDelete: c.id } })));
    return { head: c.name, nodes };
  }

  // ---------------------------------------------------------------- marks in the view
  const group = new THREE.Group();
  view.scene.add(group);
  let shown = [], drawn = '';
  function draw() {
    const on = inModel();
    shown = on ? list().filter((c) => !c.hidden).map((c) => ({ c, f: C.frame(c) })) : [];
    const chosen = current()?.id || '', size = view.size * 0.07;
    const key = JSON.stringify([shown.map((s) => [s.c.id, s.f.o, s.f.x, s.f.z, s.c.lost === true]), chosen, size]);
    if (key === drawn) return;
    drawn = key;
    for (const o of [...group.children]) { o.geometry.dispose(); o.material.dispose(); o.removeFromParent(); }
    for (const { c, f } of shown) {
      group.add(...markLines(THREE, f, size * (c.id === chosen ? 1.35 : 1), c.lost ? 0.45 : 1));
    }
    view.render();
  }

  /** Right after a rebuild of this part (only then: an older rebuild may be another part's). Rolled back, the later faces are not there yet. */
  function follow() {
    if (regen() && inModel() && part().rollback === null) C.resolveConnectors(part(), regen());
    draw();
  }
  /** After a render of the page. */
  function sync() {
    if (sel()?.kind === 'connector' && !current()) select(null);
    draw();
  }

  // ---------------------------------------------------------------- picking a mark, its name on hover
  function under(x, y) {
    const r = view.canvas.getBoundingClientRect(), v = new THREE.Vector3();
    let best = null;
    for (const s of shown) {
      v.set(...s.f.o).project(view.camera);
      if (v.z < -1 || v.z > 1) continue;
      const d = Math.hypot(r.left + (v.x + 1) / 2 * r.width - x, r.top + (1 - v.y) / 2 * r.height - y);
      if (d <= 9 && (!best || d < best.d)) best = { d, c: s.c };
    }
    return best?.c || null;
  }
  const tag = el('div', { className: 'pc-conn-tag', hidden: true, style: 'position:absolute;pointer-events:none;z-index:5;padding:.1rem .4rem;font-size:.75rem;background:var(--sheet);border:1px solid var(--ink);color:var(--ink);white-space:nowrap' });
  stage.append(tag);
  view.canvas.addEventListener('pointermove', (e) => {
    const c = e.buttons ? null : under(e.clientX, e.clientY);
    tag.hidden = !c;
    if (!c) return;
    const r = stage.getBoundingClientRect();
    tag.textContent = c.name;
    tag.style.left = e.clientX - r.left + 14 + 'px';
    tag.style.top = e.clientY - r.top + 10 + 'px';
  });
  view.canvas.addEventListener('pointerleave', () => { tag.hidden = true; });
  /** A click in the view: true when it was on a mark (the connector is then selected). */
  function onPick(e) {
    if (!e || e.shiftKey || e.ctrlKey || e.metaKey || !inModel()) return false;
    const c = under(e.clientX, e.clientY);
    if (c) select(c.id);
    return !!c;
  }

  return { start, remove, treeLis, panel, follow, sync, onPick };
}

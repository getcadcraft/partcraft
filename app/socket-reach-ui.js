/* SPDX-License-Identifier: Apache-2.0 */
/**
 * socket-reach-ui.js — 0.14 MW.121: Assembly › Socket reach. A card over the stage: click a screw head or nut (or ask for all
 * standard fasteners), type the tool's sizes, read the answer, and see the tool drawn see-through in place with the parts in its
 * way marked. The check is socket-reach.js (Node-tested). Nothing is written to the assembly; the tool sizes the person types are
 * kept in the app's settings on this computer.
 *
 *   createSocketReach(ctx) → { active, open(), close(), toggle(), pick(hit) → bool, refresh(), state }
 *   ctx = { el, btn, field, numInput, stage, status(msg, keep), view, THREE, asm() (null outside assembly mode), builds(), world(),
 *           shown(world) → the matrices drawn (an exploded view), sizes() / saveSizes(s), download, fileBase(), changed() }
 */
import * as R from './socket-reach.js';
import * as V from './vec.js';
import { rigidInverse } from './assembly.js';
import { t } from './i18n.js';

const OVERLAY = 'socket-reach';
const GOOD = 0x2e9e4f, BAD = 0xd23b3b, BAD_LINE = 0xff1010;
const MAX_ROWS = 300;

export function createSocketReach(ctx) {
  const { el, btn, field, numInput, THREE } = ctx;
  const st = { active: false, asm: null, pick: null, f: null, tool: null, result: null, rows: null };
  let card = null;

  const mm = (v) => V.fmt(v, 2);
  const ready = () => { const a = ctx.asm(), w = ctx.world(); return !!a && !!w && a.instances.every((i) => ctx.builds().get(i.part)?.mesh && w.get(i.id)); };
  const toolOf = (f) => R.toolFor(f.af, R.typedFor(ctx.sizes(), f.af));
  const nameOf = (id) => ctx.asm()?.instances.find((i) => i.id === id)?.name || id;
  const clear = () => { st.pick = null; st.f = null; st.tool = null; st.result = null; st.rows = null; };

  function open() {
    if (!ctx.asm()) { ctx.status(t('sreach.needs_asm'), true); return; }
    st.active = true; st.asm = ctx.asm(); clear(); render(); draw();
    ctx.status(t('sreach.pick'), true);
  }
  function close() {
    if (!st.active) return;
    st.active = false; clear(); card?.remove(); card = null; ctx.view.setOverlay(OVERLAY, null); ctx.changed();
  }
  const toggle = () => (st.active ? close() : open());
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !st.active || document.querySelector('.pc-dialog')) return;
    e.preventDefault(); e.stopPropagation(); close();
  }, true);

  function check(pick) {
    const f = R.fastenerAt(ctx.asm(), ctx.builds(), ctx.world(), pick);
    if (f.error) return f.error;
    st.pick = pick; st.f = f; st.tool = toolOf(f); st.result = R.reach(ctx.asm(), ctx.builds(), ctx.world(), f, st.tool);
    return null;
  }

  /** A click in the view. → true when the card took it. */
  function pick(h) {
    if (!st.active || !h || h.kind !== 'face' || !h.inst) return false;
    if (!ready()) { ctx.status(t('sreach.building'), true); return true; }
    const cam = ctx.view.camera.position, to = ctx.view.controls.target;
    const error = check({ inst: h.inst, face: h.face, point: h.point, normal: h.normal, toward: V.add(h.worldPoint, [cam.x - to.x, cam.y - to.y, cam.z - to.z]) });
    if (error) { ctx.status(t(error), true); return true; }
    render(); draw();
    ctx.status(verdict(st.f, st.result), true);
    return true;
  }

  function all() {
    if (!ready()) { ctx.status(t('sreach.building'), true); return; }
    st.rows = R.reachMany(ctx.asm(), ctx.builds(), ctx.world(), null, toolOf);
    render();
    ctx.status(st.rows.length ? t('sreach.all_done', { n: st.rows.length, bad: st.rows.filter((r) => !r.result?.reaches).length }) : t('sreach.all_none'), true);
  }

  /** The assembly moved, changed or was rebuilt under the card. */
  function refresh() {
    if (!st.active) return;
    if (!ctx.asm()) { close(); return; }
    if (st.asm !== ctx.asm()) { st.asm = ctx.asm(); clear(); }
    if (!ready()) return;
    if (st.pick && check(st.pick)) { st.pick = null; st.f = null; st.result = null; }
    if (st.rows) st.rows = R.reachMany(ctx.asm(), ctx.builds(), ctx.world(), null, toolOf);
    render(); draw();
  }

  // ---------------------------------------------------------------- words
  const whereWords = (b) => (b.depth > 0.005 ? t('sreach.in_way_above', { name: b.name, mm: mm(b.depth) }) : t('sreach.in_way_beside', { name: b.name }));
  function verdict(f, r) {
    if (r.tooSmall) return t('sreach.too_small', { mm: mm(r.headAcross) });
    if (!r.reaches) return t('sreach.no', { list: r.blocks.map(whereWords).join('; ') });
    const clear_ = r.beyond ? t('sreach.clear_beyond', { mm: R.LOOK }) : t('sreach.clear', { mm: mm(Math.max(0, r.clearance)), name: r.at.name });
    const swing = r.swing === 0 ? t('sreach.swing_none') : t('sreach.swing', { deg: r.swing });
    return t('sreach.yes', { clear: clear_, swing });
  }

  // ---------------------------------------------------------------- sizes
  function setSize(key, v) {
    const s = R.cleanSizes(ctx.sizes());
    if (R.AF_KEYS.includes(key)) { const k = R.afKey(st.f.af); s.byAf[k] = { ...s.byAf[k], [key]: v }; } else s.all[key] = v;
    ctx.saveSizes(s);
    // drawn a moment later: redrawing inside the input's own change handler would remove it while the browser is still using it
    setTimeout(refresh, 0);
  }
  function estimate() {
    const s = R.cleanSizes(ctx.sizes());
    s.all = {};
    if (st.f) delete s.byAf[R.afKey(st.f.af)];
    ctx.saveSizes(s); refresh();
  }

  // ---------------------------------------------------------------- the card
  const csvWords = () => ({
    head: ['fastener', 'af', 'result', 'way', 'clearance', 'swing', 'socket'].map((k) => t('sreach.col.' + k)),
    yes: t('sreach.row_yes'), no: t('sreach.row_no'), more: (n) => t('sreach.row_more', { mm: n }), unknown: (k) => t(k),
  });
  const saveCsv = () => { ctx.download(R.reachCsv(st.rows, csvWords()), (ctx.fileBase() || 'assembly') + ' - socket reach.csv', 'text/csv'); ctx.status(t('sreach.saved')); };

  function tableNode() {
    const words = csvWords(), shown = st.rows.slice(0, MAX_ROWS);
    return el('table', { className: 'pc-asl-table', dataset: { sreachTable: String(st.rows.length) } },
      el('thead', {}, el('tr', {}, ...words.head.map((h) => el('th', { scope: 'col' }, h)))),
      el('tbody', {}, ...shown.map((row) => {
        const cells = R.rowCells(row, words);
        const name = el('td', {}, btn(cells[0], () => { const error = check({ inst: row.inst }); if (error) ctx.status(t(error), true); else { render(); draw(); ctx.status(verdict(st.f, st.result), true); } }, 'pc-btn btn-line btn-xs-cc pc-btn-sm pc-asl-pick', { dataset: { sreachPick: row.inst }, title: t('sreach.show') }));
        return el('tr', { dataset: { sreachRow: row.inst, sreachOk: row.result?.reaches ? '1' : '0' } }, name, ...cells.slice(1).map((c, k) => el('td', { className: k === 1 && !row.result?.reaches ? 'is-bad' : '' }, c)));
      })));
  }

  function render() {
    if (!st.active) return;
    if (!card) { card = el('div', { className: 'pc-measure pc-sreach', role: 'region', 'aria-label': t('sreach.title'), 'data-socket-reach': '' }); ctx.stage.append(card); }
    const kids = [el('div', { className: 'pc-measure-head' }, el('strong', {}, t('sreach.title')), btn(t('app.btn.close'), () => close(), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { sreachClose: '' } })),
      el('p', { className: 'pc-note' }, t('sreach.pick'))];
    kids.push(el('div', { className: 'pc-actions' }, btn(t('sreach.all'), () => all(), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { sreachAll: '' } })));
    const { f, result: r, tool } = st;
    if (f) {
      kids.push(el('p', { className: 'pc-props-sub', dataset: { sreachWhat: f.from } }, t(f.from === 'standard' ? 'sreach.what' : 'sreach.what_face', { name: nameOf(f.inst), mm: mm(f.af) })));
      kids.push(el('p', { className: 'pc-sreach-verdict ' + (r.reaches ? 'is-good' : 'is-bad'), role: 'status', dataset: { sreachVerdict: r.reaches ? 'yes' : 'no' } },
        el('i', { className: 'bi ' + (r.reaches ? 'bi-check-circle-fill' : 'bi-x-circle-fill'), 'aria-hidden': 'true' }), ' ', verdict(f, r)));
      for (const n of r.notes) kids.push(el('p', { className: 'pc-note', dataset: { sreachNote: n.key } }, t(n.key, n.vars)));
      kids.push(el('p', { className: 'pc-note', dataset: { sreachTol: String(r.tol) } }, t('sreach.facets', { mm: V.fmt(r.tol, 3) })));
      const grid = [];
      for (const k of R.TOOL_KEYS) {
        const input = numInput(+tool[k].toFixed(3), (v) => setSize(k, v), { min: 0.1, max: 10000 });
        input.dataset.sreachSize = k;
        grid.push(...field(t('sreach.size.' + k.replace(/[A-Z]/, (c) => '_' + c.toLowerCase())), input));
      }
      kids.push(el('div', { className: 'pc-props' }, ...grid),
        el('p', { className: 'pc-note', dataset: { sreachEstimate: '' } }, t('sreach.estimate_note')),
        el('p', { className: 'pc-note' }, t('sreach.kept_note', { mm: mm(f.af) })),
        el('div', { className: 'pc-actions' }, btn(t('sreach.estimate'), () => estimate(), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { sreachReset: '' } })));
    }
    if (st.rows) {
      if (!st.rows.length) kids.push(el('p', { className: 'pc-note' }, t('sreach.all_none')));
      else {
        kids.push(el('div', { className: 'pc-asl-scroll' }, tableNode()));
        if (st.rows.length > MAX_ROWS) kids.push(el('p', { className: 'pc-note' }, t('sreach.more_rows', { n: st.rows.length - MAX_ROWS })));
        kids.push(el('div', { className: 'pc-actions' }, btn(t('sreach.csv'), () => saveCsv(), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { sreachCsv: '' } })));
      }
    }
    // keep the typing place across a redraw
    const had = card.contains(document.activeElement) ? document.activeElement.dataset?.sreachSize : null;
    const scroll = card.scrollTop;
    card.replaceChildren(...kids);
    card.scrollTop = scroll;
    if (had) card.querySelector(`[data-sreach-size="${had}"]`)?.focus();
  }

  // ---------------------------------------------------------------- the see-through tool and the parts in its way
  function draw() {
    const { f, tool, result: r } = st;
    if (!st.active || !f || !r) { ctx.view.setOverlay(OVERLAY, null); return; }
    const world = ctx.world(), shown = ctx.shown(world);
    const colour = r.reaches ? GOOD : BAD;
    const group = new THREE.Group();
    group.userData.socketReach = { reaches: r.reaches, marked: r.blocks.map((b) => b.inst), axis: [...f.n], radius: tool.socketD / 2 };
    const toolGroup = new THREE.Group();
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...f.n));
    const cylinder = (radius, h0, h1, opacity) => {
      const g = new THREE.CylinderGeometry(radius, radius, h1 - h0, 48);
      const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity, depthWrite: false }));
      // the outline shows through parts: a part in front of the fastener must not hide the tool
      const lines = new THREE.LineSegments(new THREE.EdgesGeometry(g, 30), new THREE.LineBasicMaterial({ color: r.reaches ? GOOD : BAD_LINE, depthTest: false, transparent: true }));
      lines.renderOrder = 10;
      for (const o of [mesh, lines]) { o.quaternion.copy(turn); o.position.set(...V.add(f.o, V.mul(f.n, (h0 + h1) / 2))); toolGroup.add(o); }
    };
    const z1 = f.headTop + tool.socketL, z2 = z1 + tool.extL;
    cylinder(tool.socketD / 2, 0, z1, 0.35);   // drawn down over the head, as a socket sits
    cylinder(tool.extD / 2, z1, z2, 0.35);
    cylinder(tool.headD / 2, z2, z2 + tool.headH, 0.35);
    const own = shown.get(f.inst), at = world.get(f.inst);
    if (own && at && own !== at) { toolGroup.matrixAutoUpdate = false; toolGroup.matrix.fromArray(V.matMul(own, rigidInverse(at))); }
    group.add(toolGroup);
    for (const b of r.blocks) {
      const inst = ctx.asm().instances.find((i) => i.id === b.inst), mesh = ctx.builds().get(inst?.part)?.mesh;
      if (!mesh || inst.hidden) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(mesh.positions), 3));
      g.setIndex(new THREE.BufferAttribute(Uint32Array.from(mesh.indices), 1));
      const solid = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: BAD, transparent: true, opacity: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      const lines = new THREE.LineSegments(new THREE.EdgesGeometry(g, 30), new THREE.LineBasicMaterial({ color: BAD }));
      for (const o of [solid, lines]) { o.matrixAutoUpdate = false; o.matrix.fromArray(shown.get(inst.id)); group.add(o); }
    }
    ctx.view.setOverlay(OVERLAY, group);
  }

  return { get active() { return st.active; }, get state() { return st; }, open, close, toggle, pick, refresh };
}

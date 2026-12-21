/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-near-ui.js — 0.16 MW.1196: Assembly › Find nearby, a card over the stage: pick a part, type a distance, and the other parts within
 * that distance are listed nearest first (asm-near.js, a question put to the Clearance check). A row selects the two parts and draws a line
 * between the closest points. Nothing is saved and nothing in the assembly changes: no undo step.
 *
 *   createNear(ctx) → { active, start(instId?), stop(), toggle(), keydown(ev) → bool, refresh(), menuItem(instId) → [label, icon, run] }
 *   ctx = { el, btn, stage, status(msg, keep), asm(), builds(), world(), shown(world), M(), view, THREE, instName(id), selectPair([a, b] | null),
 *           selectedPart() → instance id | null, selectedElsewhere() → bool }
 */
import { nearParts } from './asm-near.js';
import { MAX_GAP } from './asm-clearance.js';
import { t } from './i18n.js';
import * as PU from './part-units.js';

const f = (v, dp = 4) => String(Number((Math.abs(v) < 1e-12 ? 0 : v).toFixed(dp)));
const LINE = '#d9822b';
const MAX_LISTED = 500;

export function createNear(ctx) {
  const { el, btn } = ctx;
  const st = { active: false, result: null, sig: '', part: null, dist: 150, onlyShown: true, sel: null };
  let card = null, body = null, distInput = null, uid = 0, buildSeq = 0;
  const seen = new WeakMap();
  const id = () => 'pc-near-' + (++uid);

  function signature() {
    const asm = ctx.asm();
    if (!asm) return '';
    const world = ctx.world(), builds = ctx.builds();
    const of = (b) => { if (!b) return 0; if (!seen.has(b)) seen.set(b, ++buildSeq); return seen.get(b); };
    return JSON.stringify([st.part, st.dist, st.onlyShown, asm.instances.map((i) => [i.id, !!i.hidden, of(builds.get(i.part)), Array.from(world?.get(i.id) || [], (v) => Math.round(v * 1e7))])]);
  }
  function unmark() { st.sel = null; ctx.view?.setOverlay?.('near', null); ctx.selectPair(null); }
  function drop() { st.result = null; if (st.sel) unmark(); }

  function start(instId) {
    if (!ctx.asm() || ctx.asm().instances.length < 2) { ctx.status(t(ctx.asm() ? 'asm.near.need_two' : 'asm.near.needs_asm'), true); return; }
    const pick = instId || ctx.selectedPart?.();
    if (pick && ctx.asm().instances.some((i) => i.id === pick)) st.part = pick;
    st.active = true; drop(); render();
    if (instId) find();
  }
  function stop() { if (!st.active) return; st.active = false; drop(); card?.remove(); card = null; }
  const toggle = () => (st.active ? stop() : start());
  function keydown(e) { if (!st.active || e.key !== 'Escape') return false; stop(); return true; }
  const menuItem = (instId) => (ctx.asm()?.instances.length > 1 ? [t('asm.near.menu'), 'bi-bullseye', () => start(instId)] : null);

  function find() {
    const asm = ctx.asm(), world = ctx.world();
    if (!asm || !world || !ctx.M()) { ctx.status(t('asm.near.not_ready'), true); return; }
    const v = PU.isMm() ? parseFloat(distInput.value) : PU.boxMm(distInput.value);
    if (!(v > 0) || !Number.isFinite(v)) { drop(); ctx.status(PU.say(t, 'asm.near.bad', { max: MAX_GAP }, { max: 'len' }), true); render(); return; }
    if (v > MAX_GAP) { drop(); ctx.status(PU.say(t, 'asm.near.toofar', { max: MAX_GAP }, { max: 'len' }), true); render(); return; }
    st.dist = v; unmark();
    if (!st.part || !asm.instances.some((i) => i.id === st.part)) st.part = asm.instances[0].id;
    ctx.status(t('asm.clear.working'), true);
    const only = st.onlyShown ? new Set(asm.instances.filter((i) => !i.hidden).map((i) => i.id)) : null;
    st.result = nearParts(asm, ctx.builds(), world, ctx.M(), st.part, v, { only });
    st.sig = signature();
    ctx.status(summary(), true);
    render();
  }
  const summary = () => {
    const r = st.result, n = r.rows.length, p = ctx.instName(st.part);
    return n ? PU.say(t, n === 1 ? 'asm.near.found_one' : 'asm.near.found', { n, part: p, d: f(st.dist) }, { d: 'len' }) : PU.say(t, 'asm.near.none', { part: p, d: f(st.dist) }, { d: 'len' });
  };

  function mark(r) {
    const { THREE, view } = ctx;
    if (!THREE || !view?.setOverlay) return;
    const asm = ctx.asm(), world = ctx.world(), shown = ctx.shown(world), group = new THREE.Group();
    const moved = (inst, p) => {
      const real = new THREE.Matrix4().fromArray(world.get(inst)), drawn = new THREE.Matrix4().fromArray(shown.get(inst) || world.get(inst));
      return new THREE.Vector3(...p).applyMatrix4(real.invert()).applyMatrix4(drawn).toArray();
    };
    for (const inst of [st.part, r.id]) {
      const b = ctx.builds().get(asm.instances.find((i) => i.id === inst)?.part);
      if (!b?.mesh) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(Float32Array.from(b.mesh.positions), 3));
      g.setIndex(new THREE.BufferAttribute(Uint32Array.from(b.mesh.indices), 1));
      const tint = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: LINE, transparent: true, opacity: 0.28, depthWrite: false }));
      tint.matrixAutoUpdate = false; tint.matrix.fromArray(shown.get(inst) || world.get(inst)); tint.renderOrder = 9;
      group.add(tint);
    }
    if (r.pointA && r.pointB) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([...moved(st.part, r.pointA), ...moved(r.id, r.pointB)], 3));
      const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: '#c53030', depthTest: false }));
      const pts = new THREE.Points(g.clone(), new THREE.PointsMaterial({ color: '#c53030', size: 9, sizeAttenuation: false, depthTest: false }));
      line.renderOrder = pts.renderOrder = 11;
      group.add(line, pts);
    }
    view.setOverlay('near', group); view.render?.();
  }
  function pickRow(r) {
    st.sel = r.id;
    ctx.selectPair([st.part, r.id]);
    mark(r);
    ctx.status(r.touching ? t('asm.near.picked_touch', { a: ctx.instName(st.part), b: r.name }) : PU.say(t, 'asm.near.picked', { a: ctx.instName(st.part), b: r.name, d: f(r.distance) }, { d: 'len' }), true);
    render();
  }

  function resultNodes() {
    const r = st.result, out = [];
    if (r.error) return [el('p', { className: 'pc-note', dataset: { nearError: r.error } }, PU.say(t, r.error === 'toofar' ? 'asm.near.toofar' : 'asm.near.bad', { max: MAX_GAP }, { max: 'len' }))];
    out.push(el('p', { dataset: { nearSummary: String(r.rows.length), nearChecked: String(r.checked) } }, summary()));
    if (r.rows.length) out.push(el('ul', { className: 'pc-list', dataset: { nearList: '' } }, ...r.rows.slice(0, MAX_LISTED).map((x) => el('li', { dataset: { nearRow: x.id, nearDistance: f(x.distance, 6), nearTouching: x.touching ? '1' : '0' } },
      btn(x.touching ? t('asm.near.row_touch', { name: x.name }) : PU.say(t, 'asm.near.row', { name: x.name, d: f(x.distance) }, { d: 'len' }), () => pickRow(x), 'pc-linkbtn grow', { style: 'text-align:left', dataset: { nearPick: x.id }, 'aria-pressed': String(st.sel === x.id) })))));
    if (r.rows.length > MAX_LISTED) out.push(el('p', { className: 'pc-props-sub' }, t('asm.clear.more', { n: r.rows.length - MAX_LISTED })));
    if (r.skipped.length) out.push(el('p', { className: 'pc-note', dataset: { nearSkipped: '1' } }, t('asm.clear.skipped', { list: r.skipped.slice(0, 20).join(', ') })));
    return out;
  }

  function build() {
    card = el('div', { className: 'pc-measure pc-stk pc-mot pc-clr', role: 'region', 'aria-label': t('asm.near.title'), 'data-asm-near': '' });
    distInput = el('input', { type: 'number', className: 'pc-input pc-mot-num', value: f(st.dist), step: 'any', min: '0', id: id(), dataset: { nearDist: '1' } });
    PU.boxFor(distInput, st.dist);
    distInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); find(); } });
    body = el('div', {});
    card.append(el('div', { className: 'pc-measure-head' }, el('strong', {}, t('asm.near.title')), btn(t('app.btn.close'), () => stop(), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { nearClose: '1' } })),
      el('p', { className: 'pc-props-sub' }, t('asm.near.intro')), body);
    ctx.stage.append(card);
  }
  function render() {
    if (!st.active) { card?.remove(); card = null; return; }
    if (!card) build();
    const asm = ctx.asm();
    if (!asm || asm.instances.length < 2) { body.replaceChildren(el('p', { className: 'pc-props-sub' }, t('asm.near.need_two'))); return; }
    if (!asm.instances.some((i) => i.id === st.part)) st.part = asm.instances[0].id;
    if (document.activeElement !== distInput) { distInput.value = f(st.dist); PU.boxFor(distInput, st.dist); }
    const sel = el('select', { className: 'pc-select pc-select-sm', id: id(), dataset: { nearPart: '1' } }, ...asm.instances.map((i) => el('option', { value: i.id, selected: i.id === st.part }, i.name)));
    sel.addEventListener('change', () => { st.part = sel.value; drop(); render(); });
    const only = el('input', { type: 'checkbox', checked: st.onlyShown, id: id(), dataset: { nearShown: '1' } });
    only.addEventListener('change', () => { st.onlyShown = only.checked; drop(); render(); });
    body.replaceChildren(
      el('div', { className: 'pc-stk-row' },
        el('label', { className: 'pc-stk-field', htmlFor: sel.id }, el('span', {}, t('asm.near.part')), sel),
        el('label', { className: 'pc-stk-field', htmlFor: distInput.id }, el('span', {}, PU.words(t('asm.near.dist'))), distInput),
        btn(t('asm.near.find'), () => find(), 'pc-btn btn-plot btn-xs-cc is-primary pc-btn-sm', { dataset: { nearRun: '1' } })),
      el('label', { className: 'pc-check', htmlFor: only.id }, only, ' ', t('asm.near.shown')),
      ...(st.result ? resultNodes() : []));
  }
  function refresh() {
    if (!st.active) return;
    if (!ctx.asm()) { stop(); return; }
    if (st.result && st.sig !== signature()) drop();
    if (st.sel && ctx.selectedElsewhere()) { st.sel = null; ctx.view?.setOverlay?.('near', null); }
    render();
  }
  return { get active() { return st.active; }, start, stop, toggle, keydown, refresh, menuItem };
}

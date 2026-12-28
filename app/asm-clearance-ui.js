/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-clearance-ui.js — 0.14 MW.174: Assembly › Clearance check, a card over the stage (like Contact). The check is asm-clearance.js
 * (Node-tested). A result row selects its two parts and draws a line between the closest points; nothing of a result is saved.
 *
 *   createClearance(ctx) → { active, start(), stop(), toggle(), keydown(ev) → bool, refresh() }
 *   ctx = { el, btn, stage, status(msg, keep), asm(), builds(), world(), shown(world) → what is drawn, M(), view, THREE, instName(id),
 *           edit(label, fn) (one undo step, saved with the assembly), selectPair([a, b] | null), selectedElsewhere() → bool,
 *           runClash(), download(text, name, type), fileBase(), copyText(text) → Promise<bool> }
 * A result is dropped as soon as the assembly it was measured on changes (a part, a placement, the gap or the chosen pairs).
 */
import * as A from './assembly.js';
import * as C from './asm-clearance.js';
import { facetTolerance } from './compare.js';   // 0.17 ORS4.36: how far the facets stand off the true round surfaces
import { t } from './i18n.js';
import * as PU from './part-units.js';   // 0.15 MW.745: lengths in the assembly's unit

const f = (v, dp = 4) => String(Number((Math.abs(v) < 1e-12 ? 0 : v).toFixed(dp)));
const LINE = '#d9822b';
const MAX_LISTED = 500;

export function createClearance(ctx) {
  const { el, btn } = ctx;
  const st = { active: false, result: null, sig: '', chosen: false, gap: C.DEFAULT_GAP, sel: null, a: null, b: null, pairGap: null };
  let card = null, uid = 0, buildSeq = 0;
  const seen = new WeakMap();
  const id = () => 'pc-clr-' + (++uid);

  /** What a result was measured on: change any of it and the result is gone. */
  function signature() {
    const asm = ctx.asm();
    if (!asm) return '';
    const world = ctx.world(), builds = ctx.builds();
    const of = (b) => { if (!b) return 0; if (!seen.has(b)) seen.set(b, ++buildSeq); return seen.get(b); };
    return JSON.stringify([asm.clearance || null, asm.instances.map((i) => [i.id, of(builds.get(i.part)), Array.from(world?.get(i.id) || [], (v) => Math.round(v * 1e7))])]);
  }
  function unmark() { st.sel = null; ctx.view?.setOverlay?.('clearance', null); ctx.selectPair(null); }
  function drop() { st.result = null; if (st.sel) unmark(); }

  function start() { if (!ctx.asm()) { ctx.status(t('asm.clear.needs_asm'), true); return; } st.active = true; drop(); render(); }
  function stop() { if (!st.active) return; st.active = false; drop(); card?.remove(); card = null; }
  const toggle = () => (st.active ? stop() : start());
  function keydown(e) { if (!st.active || e.key !== 'Escape') return false; stop(); return true; }

  function check(chosen) {
    const asm = ctx.asm(), world = ctx.world();
    if (!asm || !world || !ctx.M()) { ctx.status(t('asm.clear.not_ready'), true); return; }
    const c = C.clearanceOf(asm);
    if (chosen && !c.pairs.length) return;
    unmark();
    ctx.status(t('asm.clear.working'), true);
    st.result = C.checkClearance(asm, ctx.builds(), world, ctx.M(), chosen ? { pairs: c.pairs } : { gap: c.gap, only: ctx.only?.() || null });
    st.chosen = chosen; st.gap = c.gap; st.sig = signature();
    const v = C.viewClearance(asm, st.result);
    const used = new Set(asm.instances.filter((i) => !i.hidden).map((i) => i.part));
    st.facets = Math.max(0, ...[...ctx.builds()].filter(([pid, b]) => used.has(pid) && b.mesh).map(([, b]) => facetTolerance(b.mesh)));
    ctx.status(summary(v), true);
    render();
  }
  const summary = (v) => (st.chosen ? t('asm.clear.found_chosen', { n: v.rows.length }) : v.rows.length ? PU.say(t, 'asm.clear.found', { n: v.rows.length, gap: f(st.gap) }, { gap: 'len' }) : PU.say(t, 'asm.clear.none', { gap: f(st.gap) }, { gap: 'len' }))
    + (v.touching.length ? ' ' + t('asm.clear.touching', { n: v.touching.length }) : '');

  /** The two parts tinted and a line between the closest points, where the parts are drawn (an exploded view moves them). */
  function mark(r) {
    const { THREE, view } = ctx;
    if (!THREE || !view?.setOverlay) return;
    const asm = ctx.asm(), world = ctx.world(), shown = ctx.shown(world), group = new THREE.Group();
    const moved = (inst, p) => {
      const real = new THREE.Matrix4().fromArray(world.get(inst)), drawn = new THREE.Matrix4().fromArray(shown.get(inst) || world.get(inst));
      return new THREE.Vector3(...p).applyMatrix4(real.invert()).applyMatrix4(drawn).toArray();
    };
    for (const inst of [r.a, r.b]) {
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
      g.setAttribute('position', new THREE.Float32BufferAttribute([...moved(r.a, r.pointA), ...moved(r.b, r.pointB)], 3));
      const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: '#c53030', depthTest: false }));
      const pts = new THREE.Points(g.clone(), new THREE.PointsMaterial({ color: '#c53030', size: 9, sizeAttenuation: false, depthTest: false }));
      line.renderOrder = pts.renderOrder = 11;
      group.add(line, pts);
    }
    view.setOverlay('clearance', group); view.render?.();
  }
  function pickRow(r) {
    st.sel = r.a + '|' + r.b;
    ctx.selectPair([r.a, r.b]);
    mark(r);
    ctx.status(PU.say(t, 'asm.clear.picked', { a: ctx.instName(r.a), b: ctx.instName(r.b), d: f(r.distance) }, { d: 'len' }), true);
    render();
  }

  // ---------------------------------------------------------------- the file
  function csvRows() {
    const v = C.viewClearance(ctx.asm(), st.result);
    return C.csvText(v.rows.map((r) => ({ a: r.a, b: r.b, kind: 'clearance', value: r.distance, at: r.pointA })), (i) => ctx.instName(i));
  }
  async function copy() { ctx.status(t((await ctx.copyText(csvRows().slice(1))) ? 'asm.clear.copied' : 'asm.clear.copy_refused')); }
  const saveCsv = () => { ctx.download(csvRows(), t('asm.clear.csv.file', { name: ctx.fileBase() || 'assembly' }), 'text/csv'); ctx.status(t('asm.clear.saved')); };

  // ---------------------------------------------------------------- the card
  const num = (value, onchange, attrs = {}) => { const i = el('input', { type: 'number', className: 'pc-input pc-mot-num', value: f(value), step: 'any', min: '0', id: id(), ...attrs }); PU.boxFor(i, Number(f(value))); i.addEventListener('change', () => { const v = PU.isMm() ? parseFloat(i.value) : PU.boxMm(i.value); if (C.goodGap(v)) onchange(v); else { ctx.status(PU.say(t, 'asm.clear.bad_gap', { max: C.MAX_GAP }, { max: 'len' }), true); render(); } }); return i; };
  const labelled = (label, input) => el('label', { className: 'pc-stk-field', htmlFor: input.id }, el('span', {}, label), input);
  const partSelect = (value, onchange, attrs) => { const s = el('select', { className: 'pc-select pc-select-sm', id: id(), ...attrs }, ...ctx.asm().instances.map((i) => el('option', { value: i.id, selected: i.id === value }, i.name))); s.addEventListener('change', () => onchange(s.value)); return s; };

  function resultNodes() {
    const asm = ctx.asm(), v = C.viewClearance(asm, st.result), out = [];
    out.push(el('p', { dataset: { clrSummary: String(v.rows.length), clrChecked: String(st.result.checked) } },
      (st.chosen ? t('asm.clear.found_chosen', { n: v.rows.length }) : v.rows.length ? PU.say(t, 'asm.clear.found', { n: v.rows.length, gap: f(st.gap) }, { gap: 'len' }) : PU.say(t, 'asm.clear.none', { gap: f(st.gap) }, { gap: 'len' })) + ' ' + t('asm.clear.checked', { n: st.result.checked })));
    out.push(el('p', { className: 'pc-note', dataset: { clrFacets: f(st.facets || 0) } }, st.facets > 1e-4 ? PU.say(t, 'asm.clear.facets', { a: f(st.facets, 3) }, { a: 'len' }) : t('asm.clear.facets_flat')));
    if (v.touching.length) out.push(el('p', { className: 'pc-note', dataset: { clrTouching: String(v.touching.length) } }, t('asm.clear.touching', { n: v.touching.length }) + ' ', btn(t('ui.tb.assembly.asm_check'), () => ctx.runClash(), 'pc-linkbtn', { dataset: { clrClash: '1' } })));
    if (v.rows.length) out.push(el('ul', { className: 'pc-list', dataset: { clrList: '' } }, ...v.rows.slice(0, MAX_LISTED).map((r) => el('li', { dataset: { clrRow: r.a + '|' + r.b, clrDistance: f(r.distance, 6) } },
      btn(PU.say(t, st.chosen ? 'asm.clear.row_gap' : 'asm.clear.row', { a: ctx.instName(r.a), b: ctx.instName(r.b), d: f(r.distance), gap: f(r.gap) }, { d: 'len', gap: 'len' }), () => pickRow(r), 'pc-linkbtn grow', { style: 'text-align:left', dataset: { clrPick: '' }, 'aria-pressed': String(st.sel === r.a + '|' + r.b) }),
      btn(t('asm.clash.hide_pair'), () => { if (st.sel === r.a + '|' + r.b) unmark(); ctx.edit(t('asm.clash.undo.hide_pair'), () => A.setPairHidden(ctx.asm(), r.a, r.b, true)); }, 'pc-linkbtn', { dataset: { clrHide: '' } })))));
    if (v.rows.length > MAX_LISTED) out.push(el('p', { className: 'pc-props-sub' }, t('asm.clear.more', { n: v.rows.length - MAX_LISTED })));
    if (v.hidden) out.push(el('p', { className: 'pc-note', dataset: { clrHidden: String(v.hidden) } }, t('asm.clash.hidden', { n: v.hidden })));
    if (st.result.skipped.length) out.push(el('p', { className: 'pc-note', dataset: { clrSkipped: '1' } }, t('asm.clear.skipped', { list: st.result.skipped.slice(0, 20).map((i) => ctx.instName(i)).join(', ') })));
    out.push(el('div', { className: 'pc-actions' },
      btn(t('asm.clear.copy'), () => copy(), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { disabled: !v.rows.length, dataset: { clrCopy: '1' } }),
      btn(t('asm.clear.save'), () => saveCsv(), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { disabled: !v.rows.length, dataset: { clrCsv: '1' } })));
    return out;
  }

  let body = null, gapInput = null;
  /** The head, the gap and Check stay in place: a typed gap is taken on blur, and the Check button under the pointer must not be replaced then. */
  function build() {
    card = el('div', { className: 'pc-measure pc-stk pc-mot pc-clr', role: 'region', 'aria-label': t('asm.clear.title'), 'data-asm-clearance': '' });
    gapInput = num(C.DEFAULT_GAP, (g) => { if (C.setGap(ctx.asm(), g, false)) ctx.edit(t('asm.clear.undo.gap'), () => C.setGap(ctx.asm(), g)); }, { dataset: { clrGap: '1' } });
    body = el('div', {});
    card.append(el('div', { className: 'pc-measure-head' }, el('strong', {}, t('asm.clear.title')), btn(t('app.btn.close'), () => stop(), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { clrClose: '1' } })),
      el('p', { className: 'pc-props-sub' }, t('asm.clear.intro')),
      el('div', { className: 'pc-stk-row' }, labelled(PU.words(t('asm.clear.gap')), gapInput), btn(t('asm.clear.check'), () => check(false), 'pc-btn btn-plot btn-xs-cc is-primary pc-btn-sm', { dataset: { clrRun: '1' } })),
      body);
    ctx.stage.append(card);
  }

  function render() {
    if (!st.active) { card?.remove(); card = null; return; }
    if (!card) build();
    const asm = ctx.asm();
    if (!asm || asm.instances.length < 2) { body.replaceChildren(el('p', { className: 'pc-props-sub' }, t('asm.clear.need_two'))); return; }
    const c = C.clearanceOf(asm), kids = [];
    if (document.activeElement !== gapInput) gapInput.value = f(c.gap);

    const has = (i) => asm.instances.some((x) => x.id === i);
    if (!has(st.a)) st.a = asm.instances[0].id;
    if (!has(st.b) || st.b === st.a) st.b = asm.instances.find((x) => x.id !== st.a).id;
    kids.push(el('h4', { className: 'pc-asl-h' }, t('asm.clear.chosen')));
    kids.push(el('div', { className: 'pc-stk-row' },
      labelled(t('asm.clear.part_a'), partSelect(st.a, (v) => { st.a = v; }, { dataset: { clrA: '1' } })),
      labelled(t('asm.clear.part_b'), partSelect(st.b, (v) => { st.b = v; }, { dataset: { clrB: '1' } })),
      labelled(PU.words(t('asm.clear.pair_gap')), num(st.pairGap ?? c.gap, (g) => { st.pairGap = g; }, { dataset: { clrPairGap: '1' } })),
      btn(t('asm.clear.add'), () => {
        if (st.a === st.b) { ctx.status(t('asm.clear.two_parts'), true); return; }
        const g = st.pairGap ?? c.gap;
        if (C.setPair(asm, st.a, st.b, g, false)) ctx.edit(t('asm.clear.undo.add'), () => C.setPair(ctx.asm(), st.a, st.b, g));
      }, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { clrAdd: '1' } })));
    if (c.pairs.length) {
      kids.push(el('ul', { className: 'pc-mot-tracks', dataset: { clrPairs: String(c.pairs.length) } }, ...c.pairs.map((p) => el('li', {}, PU.say(t, 'asm.clear.pair_row', { a: ctx.instName(p.a), b: ctx.instName(p.b), gap: f(p.gap) }, { gap: 'len' }),
        btn('×', () => ctx.edit(t('asm.clear.undo.remove'), () => C.removePair(ctx.asm(), p.a, p.b)), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { 'aria-label': t('asm.clear.remove'), dataset: { clrRemove: p.a + '|' + p.b }, title: t('asm.clear.remove') })))));
      kids.push(el('div', { className: 'pc-actions' }, btn(t('asm.clear.check_chosen'), () => check(true), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { clrRunChosen: '1' } })));
    }
    if (st.result) kids.push(...resultNodes());
    body.replaceChildren(...kids);
  }

  /** Called when the assembly is drawn or its panels are: a stale result goes, a mark goes when something else is selected. */
  function refresh() {
    if (!st.active) return;
    if (!ctx.asm()) { stop(); return; }
    if (st.result && st.sig !== signature()) drop();
    if (st.sel && ctx.selectedElsewhere()) { st.sel = null; ctx.view?.setOverlay?.('clearance', null); }
    render();
  }

  return { get active() { return st.active; }, start, stop, toggle, keydown, refresh };
}

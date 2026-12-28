/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-ui.js — the assembly panel's tools (UI module): part properties, BOM (+ CSV), joint limits, exploded views
 * (steps, auto, slider, trails), moving unjoined parts by hand (typed values or three's TransformControls gizmo),
 * and the whole-assembly exports (STEP via the exact worker's asmStep, STL, 3MF, drawing PDF, BOM CSV).
 * The logic lives in assembly.js, bom.js, explode.js, asm-drawing.js and measure-brep.js (Node-tested).
 *
 *   createAsmTools(ctx) → { instSections(inst), jointSections(joint), rootSections(), displayWorld(world), afterShow(),
 *     pick(hit) → bool (true when a tool took the click), keydown(ev) → bool, exportCmd(cmd), printMesh(), reset(), state }
 * Exploded state (which view, slider position) is page state: it changes only what is drawn and what the drawing
 * shows, never joints or `place`.
 */
import { releaseHeld } from './asm-held.js';   // MW.1756
import { askRelease, heldInfo, heldNote, heldWhy } from './asm-held-ui.js';
import { meshUnitPref } from './export-mesh.js';   // 0.16 MW.1714: the unit of mesh files
import { uw } from './mesh-unit-words.js';
import { chordPref, chordShape, chordWords, chordWorst, cleanChord } from './export-chord.js';   // 0.15 MW.856
import { t } from './i18n.js';
import { runSlide } from './asm-slide-ui.js';   // 0.16 MW.1034
import * as PU from './part-units.js';   // 0.15 MW.745: lengths in the assembly's unit
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import * as BOM from './bom.js';
import { listRows, addonRows } from './asm-addon-rows.js';   // 0.14 MW.520: an add-on's rows after the parts
import { pipeLength, pipeTotals, listable } from './asm-pipe-rows.js';   // 0.16: parts with pipes
import { exportBodies, exportRegen } from './bodies.js';   // 0.14 MW.248: reference bodies stay out of exports
import { krnAddon, krnStep } from './krn-host.js';   // MW.1644: exact faces in an assembly's STEP file
import { askReference } from './refbody-ui.js';
import { asmExportView, exportCopies } from './asm-out.js';   // MW.1479: Parts: All / As saved view
import { standardText } from './part-props.js';   // 0.14 MW.146
import { createNumberingUi } from './asm-numbering-ui.js';   // 0.14 MW.170: numbering, and typing in the list
import { sharedNumbers } from './part-numbering.js';
import { pickColumns } from './partprops-ui.js';
import { setFastener } from './asm-fasteners.js';   // 0.14 MW.142
import { bomTree, bomTreeCsv } from './asm-sub.js';   // ORS4.4: the parts list with sub-assemblies
import { assemblyIfc } from './ifc-export.js';
import { pickIfcSchema, finishIfc } from './ifc-pick.js';
import { evaluateVars } from './params.js';
import { readPart } from './part.js';
import * as EX from './explode.js';
import { createAssemble } from './asm-order-ui.js';   // 0.16 MW.1588: Assemble, the build order step by step
import * as SV from './asm-state-view.js';   // 0.14 MW.396
import * as STT from './asm-states.js';   // 0.13 MW.8: named assembly states
import { createAsmParamsUi } from './asm-params-ui.js';   // 0.14 MW.556: Update for all the parts that link one parameter file
import { createTableUi } from './asm-table-ui.js';   // 0.14 MW.493: configurations of the assembly in a table
import { createPatternUi } from './asm-pattern-ui.js';   // 0.13 MW.9: component patterns
import { assemblyMesh, assembly3mf } from './asm-drawing.js';
import { upWords, upSay } from './mesh-up.js';   // 0.16 MW.1142
import { askUsdUp } from './usd-up-words.js';   // MW.1695
import { exactWhy } from './exact-client.js';
import * as PUI from './asm-print-ui.js';   // 0.13 MW.62: Parts for printing
import * as PPL from './asm-print-plate.js';
import { stepFaceted } from './export.js';   // MW.782
import { inStepUnit, inUnit, stepUnitOf, unitWords } from './step-unit.js';   // MW.1740
import { stepSchemaOf } from './step-ap203.js';
import * as PKU from './asm-pack-ui.js';   // 0.14 MW.442: Pack in a volume
import { annotateRows } from './fastener-check-asm.js';   // 0.14 MW.569
import { createBomViewUi } from './bom-view-ui.js';   // MW.1012
import { createSupplierUi } from './supplier-ui.js';   // 0.16 MW.1774: supplier order numbers from CSV, order list
import { createBomTreeUi } from './bom-tree-ui.js';   // 0.14 MW.373: parts list marks and the folding tree

const DIRS = { x: [1, 0, 0], '-x': [-1, 0, 0], y: [0, 1, 0], '-y': [0, -1, 0], z: [0, 0, 1], '-z': [0, 0, -1] };
/** The step direction choices (a function: labels come from the language file when shown). */
const dirLabels = () => [['x', '+X'], ['-x', '−X'], ['y', '+Y'], ['-y', '−Y'], ['z', '+Z'], ['-z', '−Z'], ['face', t('ui.asm.dir.face')], ['drag', t('ui.asm.dir.drag')]];

export function createAsmTools(ctx) {
  const { el, view, THREE, A, V } = ctx;
  const st = { stateId: null, viewId: null, t: 1, draft: null, awaitFace: null, printPick: null, gizmo: null, pivot: null, pivotPick: null, line: null, linePick: null, bomView: 'parts', bomFast: '', bomProps: [], bomScroll: 0, bomSort: null, bomFilter: '' };
  const f3 = (v) => V.fmt(v, 3);
  const asm = () => ctx.asm;
  const instName = (id) => asm().instances.find((i) => i.id === id)?.name || id;
  const patterns = createPatternUi(ctx);
  const tableUi = createTableUi(ctx);   // 0.14 MW.493
  const asmParams = createAsmParamsUi(ctx);   // 0.14 MW.556
  ctx.bomPropCols = () => st.bomProps;   // 0.14 MW.553: Tab goes on to the property columns shown
  const numbering = createNumberingUi(ctx);   // 0.14 MW.170
  const bomUi = createBomTreeUi(ctx, st);   // 0.14 MW.373
  ctx.bomUi = bomUi;
  const viewUi = createBomViewUi(ctx, st);   // MW.1012: sort, filter, rows of your own
  const supplierUi = createSupplierUi(ctx);   // MW.1774
  const assemble = createAssemble({ el: ctx.el, btn: ctx.btn, field: ctx.field, selectInput: ctx.selectInput, ask: ctx.ask, t, M: ctx.M, commitAsm: ctx.commitAsm, showInstances: ctx.showInstances, renderAll: ctx.renderAll,   // MW.1588
    get asm() { return ctx.asm; }, get builds() { return ctx.builds; }, get place() { return ctx.place; },
    entered: () => stopGizmo(),
    makeInstructions: (o) => { const made = ctx.orderManual(o); if (made) { assemble.leave(); ctx.openManual(made); } },
    savePdf: async (o) => { const made = ctx.orderManual(o); if (made) await ctx.savePdf(made); } });
  const activeView = () => (st.viewId ? (asm().views || []).find((v) => v.id === st.viewId) || null : null);

  // ---------------------------------------------------------------- what is drawn
  function displayWorld(world) {
    if (assemble.active()) return assemble.displayWorld(world);   // MW.1588
    const v = activeView();
    if (!v || !v.steps.length || st.gizmo?.purpose === 'move') return world;
    return EX.exploded(world, EX.offsets(v, st.t));
  }
  const centreOf = (inst, world) => {
    const b = ctx.builds.get(inst.part)?.stats?.bbox;
    return V.applyMat(world.get(inst.id) || inst.place, b ? V.mul(V.add(b.min, b.max), 0.5) : [0, 0, 0]);   // MW.747: a part just added is not placed until the build ends
  };
  function afterShow() {
    const v = activeView();
    if (v && ctx.place && st.t > 0 && !assemble.active()) {
      const centres = new Map(asm().instances.map((i) => [i.id, centreOf(i, ctx.place.world)]));
      const pts = [];
      for (const tr of EX.trails(v, centres, st.t)) for (let k = 0; k + 1 < tr.pts.length; k++) pts.push(...tr.pts[k], ...tr.pts[k + 1]);
      if (pts.length) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
        const line = new THREE.LineSegments(geo, new THREE.LineDashedMaterial({ color: ctx.tokens().ink || '#1d232b', dashSize: view.size / 40, gapSize: view.size / 80 }));
        line.computeLineDistances();
        view.setOverlay('asm-trails', line);
      } else view.setOverlay('asm-trails', null);
    } else view.setOverlay('asm-trails', null);
    if (st.gizmo) placeProxy();
    view.render();
  }

  // ---------------------------------------------------------------- the gizmo (TransformControls on a proxy at the parts' middle)
  function placeProxy() {
    const g = st.gizmo, shown = displayWorld(ctx.place.world);
    const cs = g.insts.map((id) => centreOf(asm().instances.find((i) => i.id === id), shown));
    let c = V.mul(cs.reduce((s, p) => V.add(s, p), [0, 0, 0]), 1 / cs.length);
    if (st.pivot && g.insts.length === 1 && st.pivot.id === g.insts[0]) c = [...st.pivot.p];   // 0.14 MW.328: the handle sits at the pivot the person set
    const ln = g.insts.length === 1 && g.mode === 'rotate' ? lineOf(g.insts[0]) : null;   // 0.15 MW.875: about a line: one ring round it
    if (ln) c = [...ln.a];
    if (!g.dragging) { g.proxy.position.set(c[0], c[1], c[2]); if (ln) g.proxy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...V.sub(ln.b, ln.a)).normalize()); else g.proxy.quaternion.identity(); g.proxy.updateMatrixWorld(true); g.start = g.proxy.matrixWorld.clone(); }
  }
  function startGizmo(insts, mode, purpose, onDone) {
    stopGizmo();
    const proxy = new THREE.Object3D();
    view.scene.add(proxy);
    const tc = new TransformControls(view.camera, view.canvas);
    tc.setMode(mode);
    tc.setSize(0.9);
    const g0 = insts.length === 1 && mode === 'rotate' ? lineOf(insts[0]) : null;
    if (g0) { tc.setSpace('local'); tc.showX = false; tc.showY = false; tc.showZ = true; }   // 0.15 MW.875
    const g = st.gizmo = { tc, proxy, insts, purpose, mode, dragging: false, start: null, base: null };
    placeProxy();
    tc.attach(proxy);
    tc.getHelper().userData.proxy = proxy;   // 0.14 MW.328: where the handle sits (read by the browser test)
    view.setOverlay('asm-gizmo', tc.getHelper());
    tc.addEventListener('dragging-changed', (e) => {
      view.controls.enabled = !e.value;
      g.dragging = e.value;
      if (e.value) g.base = new Map(view.instances.filter((o) => insts.includes(o.id)).map((o) => [o.id, [...o.matrix]]));
    });
    tc.addEventListener('change', () => view.render());
    tc.addEventListener('objectChange', () => {
      const d = deltaOf(g);
      view.setInstanceMatrices(new Map([...g.base].map(([id, b]) => [id, V.matMul(d, b)])));
      view.render();
    });
    tc.addEventListener('mouseUp', () => { const d = deltaOf(g); setTimeout(() => onDone(d), 0); });
    ctx.renderAll();
  }
  function deltaOf(g) {
    g.proxy.updateMatrixWorld(true);
    const m = g.proxy.matrixWorld.clone().multiply(g.start.clone().invert());
    return m.toArray().map((v) => (Math.abs(v) < 1e-12 ? 0 : v));
  }
  function stopGizmo() {
    const g = st.gizmo;
    if (!g) return;
    st.gizmo = null;
    g.tc.detach(); g.tc.dispose();
    view.setOverlay('asm-gizmo', null);
    g.proxy.removeFromParent();
    view.controls.enabled = true;
  }

  // ---------------------------------------------------------------- moving by hand
  /** MW.1756: the one undo step of a move; for a held part its joints go and the loose parts take their drawn places first. */
  function commitMove(id, place, label, held) {
    ctx.commitAsm(label, () => { if (held) releaseHeld(asm(), id, ctx.place.world, ctx.place.loops); A.moveInstance(asm(), id, place); });
  }
  /** `held`: the question was already answered (Slide). */
  async function moveBy(id, opts, label, quiet = false, answered = false) {
    const inst = asm().instances.find((i) => i.id === id);
    const info = heldInfo(asm(), id);
    try {
      // the stored place of a held part is stale: its move starts where it is drawn
      const np = A.movePlace(info.joints ? ctx.place.world.get(id) : inst.place, opts);
      if (info.joints && !answered && !(await askRelease(ctx.ask, info, inst.name))) return;
      commitMove(id, np, label, !!info.joints);
      if (!quiet) ctx.status(t(info.joints ? 'mw1756.done' : 'ui.asm.move.done', { name: inst.name, n: info.joints?.length }));
    } catch (err) { ctx.status(err.message); }
  }
  /** 0.16 MW.1034: Slide until it touches: the typed move, cut where the part first meets another (one undo step; the same call Move makes). */
  async function slideBy(inst, move) {
    const info = heldInfo(asm(), inst.id);
    let look = asm;
    if (info.joints) {   // MW.1756: ask first; the slide is worked out on a copy without those joints, the real one changes with the move
      if (!move.some((v) => Math.abs(v) > 1e-9)) return ctx.status(t('ui.asm.slide.none'));
      if (!(await askRelease(ctx.ask, info, inst.name))) return null;
      const copy = structuredClone(asm());
      releaseHeld(copy, inst.id, ctx.place.world, ctx.place.loops);
      look = () => copy;
    }
    return runSlide({ asm: look, builds: () => ctx.builds, M: () => ctx.M?.(), status: ctx.status }, { id: inst.id, name: inst.name, move, apply: (m) => moveBy(inst.id, { move: m }, t('ui.asm.slide.go'), true, true) });
  }
  /** 0.14 MW.328: the point the handle (and the typed Turn) turns the part about; remembered for this part until another is picked or Reset. */
  const pivotOf = (inst) => (st.pivot && st.pivot.id === inst.id ? st.pivot.p : null);
  /** 0.15 MW.875: "About a line": two picked points; the turn handle is then one ring round the line through them (kept for this part until Reset line). */
  const lineOf = (id) => (st.line && st.line.id === id ? st.line : null);
  function setLine(id, l) {
    st.line = l ? { id, a: l.a.map(Number), b: l.b.map(Number) } : null;
    st.linePick = null;
    const g = st.gizmo;
    if (g && g.insts[0] === id && g.mode === 'rotate') { const m = g.mode; stopGizmo(); startDrag(id, m); }   // the handle starts again with the ring
    ctx.renderAll();
    ctx.status(l ? t('mw875.about_line.set', { a: l.a.map(f3).join(', '), b: l.b.map(f3).join(', ') }) : t('mw875.about_line.reset_done'));
  }
  function setPivot(id, p) {
    st.pivot = p ? { id, p: p.map(Number) } : null;
    st.pivotPick = null;
    if (!p && lineOf(id)) st.line = null;   // 0.15 MW.875: Reset pivot also lets go of the line
    if (st.gizmo && st.gizmo.insts[0] === id) { placeProxy(); st.gizmo.tc.update?.(); view.render(); }
    ctx.renderAll();
    ctx.status(PU.say(t, p ? 'mw328.pivot.set' : 'mw328.pivot.reset', p ? { x: f3(p[0]), y: f3(p[1]), z: f3(p[2]) } : {}, { x: 'len', y: 'len', z: 'len' }));
  }
  function startDrag(id, mode) {
    if (st.gizmo?.purpose === 'move' && st.gizmo.insts[0] === id && st.gizmo.mode === mode) { stopGizmo(); ctx.renderAll(); return; }
    startGizmo([id], mode, 'move', async (d) => {
      const inst = asm().instances.find((i) => i.id === id);
      if (!inst || d.every((v, k) => Math.abs(v - [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1][k]) < 1e-12)) return;
      const info = heldInfo(asm(), id), label = mode === 'rotate' ? t('ui.asm.undo.turn_hand') : t('ui.asm.undo.move_hand');
      if (info.joints) {   // MW.1756
        const np = V.matMul(d, ctx.place.world.get(id)), yes = await askRelease(ctx.ask, info, inst.name);
        stopGizmo();
        if (!yes) { ctx.showInstances(); ctx.renderAll(); return; }   // drawn back where its joints put it
        try { commitMove(id, np, label, true); ctx.status(t('mw1756.done', { name: inst.name, n: info.joints.length })); } catch (err) { ctx.status(err.message); }
        return;
      }
      if (mode !== 'rotate' && ctx.snapDrop?.(id, V.matMul(d, inst.place))) { stopGizmo(); ctx.renderAll(); return; }   // ORS4.16: let go near a place it remembers
      try { ctx.commitAsm(label, () => A.moveInstance(asm(), id, V.matMul(d, inst.place))); } catch (err) { ctx.status(err.message); }
    });
    ctx.status(mode === 'rotate' ? t('ui.asm.drag.turn_hint') : t('ui.asm.drag.move_hint'), true);
  }

  function instSections(inst) {
    const out = [];
    const p = asm().parts[inst.part];
    const pid = inst.part;
    const setP = (label, fn) => ctx.commitAsm(label, () => fn(asm().parts[pid]));
    // properties of the part (shared by its copies)
    const num = el('input', { type: 'text', className: 'pc-input', id: 'pc-part-number', value: p.number || '', placeholder: standardText(p.part, 'number').slice(0, 40), maxLength: 40, 'data-part-number': '' });   // MW.146: empty = the part's own Part number field
    num.addEventListener('change', () => setP(t('ui.asm.part.number'), (x) => { const v = BOM.readPartProps({ number: num.value }).number; if (v) x.number = v; else delete x.number; }));
    const desc = el('input', { type: 'text', className: 'pc-input', id: 'pc-part-desc', value: p.description || '', placeholder: standardText(p.part, 'description'), maxLength: 200, 'data-part-desc': '' });
    desc.addEventListener('change', () => setP(t('ui.asm.part.description'), (x) => { const v = BOM.readPartProps({ description: desc.value }).description; if (v) x.description = v; else delete x.description; }));
    const sup = el('input', { type: 'text', className: 'pc-input', id: 'pc-part-supplier', value: p.supplier || '', maxLength: 60, 'data-part-supplier': '' });   // 0.14 MW.170
    sup.addEventListener('change', () => setP(t('pnum.supplier'), (x) => { const v = BOM.readPartProps({ supplier: sup.value }).supplier; if (v) x.supplier = v; else delete x.supplier; }));
    const known = BOM.presetOf(p.material);   // by name, or by density when the part was saved in another language
    const mat = ctx.selectInput([['', t('part.material.none')], ...BOM.MATERIALS.map((m, i) => [String(i), t('ui.asm.material.option', { name: m.name, density: m.density })]), ['custom', t('ui.asm.material.custom')]], p.material ? (known >= 0 ? String(known) : 'custom') : '', (v) => {
      if (v === 'custom') { setP(t('part.material.undo'), (x) => { x.material = { name: 'Custom', density: p.material?.density || 1 }; }); return; }   // i18n-ignore: 'Custom' is the material name stored in the file
      setP(t('part.material.undo'), (x) => { const m = v === '' ? null : BOM.MATERIALS[Number(v)]; if (m) x.material = { name: m.name, density: m.density }; else delete x.material; });
    });
    mat.dataset.partMaterial = '';
    const grid = [el('span', { className: 'pc-props-sub' }, t('ui.asm.part.props', { name: p.name })), ...ctx.field(t('ui.asm.part.number'), num), ...ctx.field(t('ui.asm.part.description'), desc), ...ctx.field(t('pnum.supplier'), sup), ...ctx.field(t('part.material'), mat)];
    if (p.material && !known) {
      const dn = ctx.numInput(p.material.density, (v) => setP(t('ui.asm.part.density_undo'), (x) => { x.material = BOM.readMaterial({ name: x.material?.name || 'Custom', density: v }); }), { min: 0.001, max: BOM.MAX_DENSITY, kind: 'number' });   // i18n-ignore: 'Custom' is the stored material name
      dn.dataset.partDensity = '';
      grid.push(...ctx.field(t('ui.asm.part.density'), dn));
    }
    const built = ctx.builds.get(pid), kept = built?.faceBody ? exportBodies(p.part, built, { hidden: false }) : null;   // MW.248
    const vol = kept?.reference ? kept.volume : built?.stats?.volume;
    if (p.material && vol) grid.push(el('span', { className: 'k' }, t('ui.asm.part.mass')), el('span', {}, t(ctx.builds.get(pid).exact ? 'ui.asm.mass' : 'ui.asm.mass_facets', { mass: f3(BOM.massOf(vol, p.material.density)) })));
    grid.push(ctx.check(t('asm.inplace.bought'), !!p.bought, (v) => setP(t('asm.inplace.undo_bought'), (x) => { if (v) x.bought = true; else delete x.bought; })));   // 0.17 ORS4.31
    out.push(el('div', { className: 'pc-block pc-props' }, ...grid));
    // moving by hand: only parts no joint ties to the grounded one
    const free = A.freeIds(asm()).has(inst.id);
    if (inst.pat) out.push(el('p', { className: 'pc-note' }, t('mw9.copy_fixed')));
    else if (inst.mir || inst.hs) out.push(el('p', { className: 'pc-note' }, t(inst.mir ? 'mw232.mirror.copy_fixed' : asm().holeSets?.some((h) => h.id === inst.hs && h.repeat) ? 'mw557.rep.copy_fixed' : 'mw232.holes.copy_fixed')));
    else if (asm().framePlaces?.some((p) => p.inst === inst.id)) out.push(el('p', { className: 'pc-note', dataset: { asmFrameHeld: '' } }, t('mw781.held_note')));   // MW.781
    else if (!free && !heldInfo(asm(), inst.id).joints) out.push(el('p', { className: 'pc-note', dataset: { asmHeldWhy: '' } }, heldWhy(heldInfo(asm(), inst.id).why, inst.name)));
    else {
      if (!free) out.push(el('p', { className: 'pc-note', dataset: { asmHeldNote: '' } }, heldNote(heldInfo(asm(), inst.id))));   // MW.1756
      const d = [0, 0, 0];
      const ins = ['X', 'Y', 'Z'].map((ax, k) => { const i = el('input', { type: 'number', className: 'pc-input', id: 'pc-move-' + ax.toLowerCase(), value: '0', step: 'any', 'data-move': ax.toLowerCase() }); i.dataset.pcNum = '1'; PU.boxFor(i, 0); i.addEventListener('change', () => { d[k] = PU.boxMm(i.value) || 0; }); return i; });
      const rot = { axis: 'y', angle: 90 };
      const ang = el('input', { type: 'number', className: 'pc-input', id: 'pc-turn-angle', value: '90', step: 'any', 'data-turn-angle': '' });
      ang.addEventListener('change', () => { rot.angle = Number(ang.value) || 0; });
      const axSel = ctx.selectInput([['x', 'X'], ['y', 'Y'], ['z', 'Z']], 'y', (v) => { rot.axis = v; });
      const c = () => pivotOf(inst) || centreOf(inst, ctx.place.world);   // 0.14 MW.328
      const pv = (pivotOf(inst) || centreOf(inst, ctx.place.world)).map((v) => +v.toFixed(6));
      const pvIn = ['X', 'Y', 'Z'].map((ax, k) => el('input', { type: 'number', className: 'pc-input', id: 'pc-pivot-' + ax.toLowerCase(), value: String(pv[k]), step: 'any', 'data-pivot': ax.toLowerCase() }));
      pvIn.forEach((i, k) => { i.dataset.pcNum = '1'; PU.boxFor(i, pv[k]); });
      const g = st.gizmo?.purpose === 'move' && st.gizmo.insts[0] === inst.id ? st.gizmo.mode : null;
      out.push(el('div', { className: 'pc-block pc-props' },
        el('span', { className: 'pc-props-sub' }, t(free ? 'ui.asm.move.title' : 'mw1756.move.title')),
        ...ctx.field(t('ui.asm.move.delta', { axis: 'X' }), ins[0]), ...ctx.field(t('ui.asm.move.delta', { axis: 'Y' }), ins[1]), ...ctx.field(t('ui.asm.move.delta', { axis: 'Z' }), ins[2]),
        el('span', { className: 'span pc-actions' }, ctx.btn(t('ui.asm.move.go'), () => { ins.forEach((i, k) => { d[k] = PU.boxMm(i.value) || 0; }); moveBy(inst.id, { move: [...d] }, t('ui.asm.move.go')); }, 'pc-btn btn-line btn-xs-cc', { 'data-move-go': '' }),
          ctx.btn(t('ui.asm.slide.go'), () => { ins.forEach((i, k) => { d[k] = PU.boxMm(i.value) || 0; }); slideBy(inst, [...d]); }, 'pc-btn btn-line btn-xs-cc', { 'data-slide-go': '' })),
        el('span', { className: 'pc-props-sub' }, t('mw328.pivot.title')),
        ...ctx.field(t('mw328.pivot.at', { axis: 'X' }), pvIn[0]), ...ctx.field(t('mw328.pivot.at', { axis: 'Y' }), pvIn[1]), ...ctx.field(t('mw328.pivot.at', { axis: 'Z' }), pvIn[2]),
        el('span', { className: 'span pc-actions' },
          ctx.btn(t('mw328.pivot.set_btn'), () => setPivot(inst.id, pvIn.map((i, k) => (i.value === PU.boxText(pv[k]) ? pv[k] : PU.boxMm(i.value) || 0))), 'pc-btn btn-line btn-xs-cc', { 'data-pivot-set': '' }),
          ctx.btn(t('mw328.pivot.pick'), () => { st.pivotPick = { id: inst.id }; ctx.status(t('mw328.pivot.pick_hint'), true); }, 'pc-btn btn-line btn-xs-cc', { 'data-pivot-pick': '' }),
          ctx.btn(t('mw328.pivot.reset_btn'), () => setPivot(inst.id, null), 'pc-btn btn-line btn-xs-cc', { 'data-pivot-reset': '', disabled: !pivotOf(inst) })),
        el('span', { className: 'span pc-actions' },
          ctx.btn(t('mw875.about_line'), () => { st.linePick = { id: inst.id, pts: [] }; st.pivotPick = null; ctx.status(t('mw875.about_line.pick'), true); }, 'pc-btn btn-line btn-xs-cc', { 'data-line-pick': '', 'aria-pressed': String(!!lineOf(inst.id)) }),
          ctx.btn(t('mw875.about_line.reset'), () => setLine(inst.id, null), 'pc-btn btn-line btn-xs-cc', { 'data-line-reset': '', disabled: !lineOf(inst.id) })),
        ...ctx.field(t('ui.asm.turn.about'), axSel), ...ctx.field(t('ui.asm.turn.angle'), ang),
        el('span', { className: 'span pc-actions' }, ctx.btn(t('ui.asm.turn.go'), () => { rot.angle = Number(ang.value) || 0; moveBy(inst.id, { rotate: { axis: DIRS[rot.axis], angle: rot.angle, about: c() } }, t('ui.asm.turn.go')); }, 'pc-btn btn-line btn-xs-cc', { 'data-turn-go': '' }),
          ctx.btn(g === 'translate' ? t('ui.asm.drag.stop_move') : t('ui.asm.drag.move'), () => startDrag(inst.id, 'translate'), 'pc-btn btn-line btn-xs-cc', { 'aria-pressed': String(g === 'translate'), 'data-drag-move': '' }),
          ctx.btn(g === 'rotate' ? t('ui.asm.drag.stop_turn') : t('ui.asm.drag.turn'), () => startDrag(inst.id, 'rotate'), 'pc-btn btn-line btn-xs-cc', { 'aria-pressed': String(g === 'rotate'), 'data-drag-turn': '' }))));
    }
    out.push(...patterns.instSections(inst));   // 0.13 MW.9
    const fast = ctx.selectInput([['', t('fast.kind.none')], ...BOM.FASTENER_KINDS.map((k) => [k, t('fast.kind.' + k)])], p.fastener?.kind || '', (v) => ctx.commitAsm(t('fast.undo.mark'), () => setFastener(asm(), pid, v || null, 'hand')));   // 0.14 MW.142
    fast.dataset.partFastener = '';
    out.push(el('div', { className: 'pc-block pc-props' }, ...ctx.field(t('fast.mark_as'), fast)));
    if (st.bomView === 'tree') out.push(el('div', { className: 'pc-block', dataset: { bomTreeBlock: '' } }, el('span', { className: 'pc-props-sub' }, t('ui.asm.bom.title')), bomUi.tree()));   // 0.14 MW.373: the picked part's row stays lit
    return out;
  }

  // ---------------------------------------------------------------- joint limits (one pair per value the joint lets move; 0.4 P19)
  function jointSections(j) {
    const dof = A.dofOf(j);
    if (!dof.length) return [];
    const setJ = (label, fn) => ctx.commitAsm(label, () => fn(asm().joints.find((x) => x.id === j.id)));
    const grid = [el('span', { className: 'pc-props-sub' }, t('asm.limits.title'))];
    /** The joint's limits as { value: {min, max} } (the one-value shape read as its first value). */
    const keyed = (x) => { const out = {}; for (const k of dof) { const L = A.limitOf(x, k); if (L) out[k] = { ...L }; } return out; };
    /** Written back in the one-value shape when only a revolute's / slider's own value is limited (version 2 files read it). */
    const store = (x, m) => { const ks = Object.keys(m); if (!ks.length) delete x.limits; else if (dof.length === 1 && ks[0] === dof[0]) x.limits = m[dof[0]]; else x.limits = m; };
    for (const k of dof) {
      const unit = A.VALUE_UNIT[k] === 'deg' ? '°' : PU.words('mm');
      const L = A.limitOf(j, k), name = t('asm.joint.value.' + k.toLowerCase());
      const box = ctx.check(t('asm.limits.hold', { value: name }), !!L, (on) => setJ(t('asm.limits.undo'), (x) => {
        const m = keyed(x);
        if (!on) delete m[k];
        else { const v = x[k] || 0, w = unit === '°' ? 90 : 50; m[k] = { min: Math.min(v, 0), max: Math.max(v, 0) + w }; }
        store(x, m);
      }));
      box.dataset.limitFor = k;
      grid.push(box);
      if (L) {
        const setL = (end) => (v) => { try { const m = keyed(j); A.readLimits({ ...m, [k]: { ...m[k], [end]: v } }, j.type); setJ(t('asm.limits.undo'), (x) => { const mm = keyed(x); mm[k] = { ...mm[k], [end]: v }; store(x, mm); }); } catch (err) { ctx.status(err.message); ctx.renderAll(); } };
        const lk = { kind: unit === '°' ? 'angle' : 'length' };
        const mn = ctx.numInput(L.min, setL('min'), lk), mx = ctx.numInput(L.max, setL('max'), lk);
        mn.dataset.limitMin = k; mx.dataset.limitMax = k;
        grid.push(...ctx.field(t('asm.limits.min', { value: name, unit }), mn), ...ctx.field(t('asm.limits.max', { value: name, unit }), mx));
      }
    }
    return [el('div', { className: 'pc-block pc-props' }, ...grid)];
  }

  // ---------------------------------------------------------------- BOM + exploded views (no selection)
  /** 0.14 MW.569: the screws' Class, Torque and Engagement ok, read from the placed parts (none until they are placed). */
  const annotateChecks = (rows) => (ctx.place?.world ? annotateRows(asm(), ctx.builds, ctx.place.world, rows) : rows);
  function bomSection() {
    if (!asm().subs?.length && st.bomView !== 'tree') st.bomView = 'parts';
    const listed = st.bomView === 'parts';   // MW.1012: sort, filter and rows of your own are this form's
    const all = annotateChecks(BOM.bomRows(asm(), ctx.builds)), anyFast = all.some((r) => r.fastener);
    const fv = BOM.fastenerView(listed ? [...all, ...BOM.extraRows(asm(), all.length)] : all, anyFast ? st.bomFast : ''), rows = fv.rows;   // 0.14 MW.142
    const withCheck = rows.some((r) => r.check);
    const checkTds = (r) => [r.check?.cls || '', r.check ? (r.check.torque === null ? '' : t('fcheck.torque_cell', { t: f3(r.check.torque) })) : '', r.check && r.check.engage ? t('fcheck.engage_cell.' + r.check.engage) : ''].map((x, k) => el('td', { 'data-bom-check': ['class', 'torque', 'engage'][k] }, x));
    const shared = sharedNumbers(all);   // 0.14 MW.170: a number two parts have is allowed, and marked on each
    const dup = () => el('i', { className: 'bi bi-exclamation-triangle-fill pc-bom-dup', role: 'img', tabIndex: 0, title: t('pnum.shared'), 'aria-label': t('pnum.shared'), 'data-bom-dup': '' });
    const wide = el('div', { style: 'overflow-x:auto' });   // 0.14 MW.170: drawing the panel again keeps the place scrolled to
    const under = el('div', {}), sums = el('div', {});
    const nChecks = withCheck ? 3 : 0;
    /** MW.1012: the table of the rows shown and what is said under it; a sort or a typed filter draws just these again. */
    function fill() {
      const view = listed ? BOM.viewRows(fv, { text: st.bomFilter, columns: st.bomProps, sort: st.bomSort }) : fv, shown = view.rows;
      const parts = shown.filter((r) => !r.own), numbered = parts;   // rows of your own are not parts: not weighed, counted or numbered through
      const col = (k, words) => viewUi.heading(k, words, fill);
      const plainTh = (h) => el('th', { scope: 'col' }, h);
      const head = el('tr', {}, col('item', t('ui.asm.bom.item')), col('qty', t('ui.asm.bom.qty')), col('number', t('ui.asm.part.number')), col('name', t('ui.asm.bom.name')), col('description', t('ui.asm.part.description')), col('supplier', t('pnum.supplier')), col('orderNo', t('mw1774.order_no')), col('material', t('part.material')), col('massEach', t('ui.asm.bom.mass_each')),
        ...st.bomProps.map((c) => col('p:' + c, c)), ...(withCheck ? ['class', 'torque', 'engage'].map((k) => plainTh(t('fcheck.col.' + k))) : []), plainTh(t('mw373.col.marks')));
      const subRow = (r) => el('tr', { 'data-bom-row': r.pid, 'data-bom-sub': '' }, el('td', {}, String(r.item)), el('td', {}, String(r.qty)), el('td', { className: 'pc-bom-edit' }, bomUi.numberCell(r)), el('td', {}, el('i', { className: 'bi bi-box-seam', role: 'img', title: t('mw373.mark.one'), 'aria-label': t('mw373.mark.one') }), ' ', r.name), el('td', {}, ''), el('td', {}, ''), el('td', {}, ''), el('td', {}, ''), el('td', {}, r.massEach === null ? '' : t('ui.asm.mass', { mass: f3(r.massEach) })), ...st.bomProps.map(() => el('td', {}, '')), ...(withCheck ? [0, 1, 2].map(() => el('td', {}, '')) : []), el('td', { className: 'pc-bom-marks' }, ...bomUi.marks(r)));   // 0.14 MW.373: a sub-assembly listed as one item
      const body = shown.map((r) => r.own ? viewUi.ownRow(r, { props: st.bomProps.length, checks: nChecks }) : r.sub ? subRow(r) : el('tr', { 'data-bom-row': r.pid }, el('td', {}, String(r.item)), el('td', {}, String(r.qty)), el('td', { className: 'pc-bom-edit' }, el('span', { className: 'pc-bom-num' }, ...numbering.cell(r, 'number', numbered), shared.has(r.pid) ? dup() : '')), el('td', {}, r.name, r.bought ? el('span', { className: 'pc-note', dataset: { bomBought: r.pid } }, ' ' + t('asm.inplace.bought_tag')) : ''), ...['description', 'supplier', 'orderNo'].map((f) => el('td', { className: 'pc-bom-edit' }, ...numbering.cell(r, f, numbered))), el('td', {}, r.material), el('td', {}, r.massEach === null ? '' : t('ui.asm.mass', { mass: f3(r.massEach) })), ...st.bomProps.map((c) => el('td', { 'data-bom-prop': c, className: BOM.propField(asm().parts[r.pid].part, c) ? 'pc-bom-edit' : '' }, ...(BOM.propField(asm().parts[r.pid].part, c) ? numbering.cell(r, 'p:' + c, numbered) : [BOM.propCell(r, c)]))), ...(withCheck ? checkTds(r) : []), el('td', { className: 'pc-bom-marks' }, ...bomUi.marks(r))));   // 0.14 MW.553: typed in the list
      const harness = listed ? harnessRows(asm(), rows) : [];
      for (const r of harness) body.push(el('tr', { 'data-bom-harness': r.length }, el('td', {}, String(r.item)), el('td', {}, String(r.qty)), el('td', {}, ''), el('td', {}, r.name), el('td', {}, r.description), ...[0, 1, 2, 3].map(() => el('td', {}, '')), ...st.bomProps.map(() => el('td', {}, '')), ...(withCheck ? [0, 1, 2].map(() => el('td', {}, '')) : []), el('td', {}, '')));
      if (view.from >= 0) body.splice(view.from, 0, el('tr', { 'data-bom-fasteners': '' }, el('th', { colSpan: 10 + st.bomProps.length + nChecks, scope: 'rowgroup' }, t('fast.heading'))));
      const left = wide.scrollLeft;
      const pipes = listed ? new Map(shown.filter((r) => r.kind === 'pipe').map((r) => [r.pid, r])) : new Map();
      if (listed) {
        const drawn = el('table', { className: 'pc-bom has-edit' + (st.bomProps.length ? ' has-props' : ''), 'data-bom': '' }, el('thead', {}, head), el('tbody', {}, ...body, ...bomUi.leftRows(10 + st.bomProps.length + nChecks)));
        if (harness.length || pipes.size) kindColumns(drawn, pipes);
        wide.replaceChildren(drawn);
        wide.scrollLeft = left || st.bomScroll;
        viewUi.afterDraw();
      }
      const filtered = listed && !!st.bomFilter.trim(), own = parts.length < shown.length;
      under.replaceChildren(...(filtered ? [el('p', { className: 'pc-note', 'data-bom-shown': '', role: 'status' }, t('mw1012.shown', { shown: shown.length, total: rows.length }))] : []));
      const total = parts.length && parts.every((r) => r.massTotal !== null) ? parts.reduce((s, r) => s + r.massTotal, 0) : null;
      const key = (parts.every((r) => r.exact) ? 'total_exact' : 'total');
      const say = !parts.length && (own || filtered) ? '' : total === null ? t('ui.asm.bom.no_mass') : t((filtered ? 'mw1012.' : 'ui.asm.bom.') + key, { mass: f3(total), n: parts.reduce((s, r) => s + r.qty, 0) });
      sums.replaceChildren(...(say ? [el('p', { className: 'pc-note', 'data-bom-total': '' }, say)] : []), ...(own ? [el('p', { className: 'pc-note', 'data-bom-own-note': '' }, t('mw1012.own_note'))] : []),
        ...(listed ? pipeTotals(parts, asm()).map((p) => el('p', { className: 'pc-note', 'data-bom-pipe-total': p.size }, t('pipelist.total', { size: p.size, length: pipeLength(p.length, asm()) }))) : []),
        ...(pipes.size ? [el('p', { className: 'pc-note', 'data-bom-pipe-hint': '' }, t('pipelist.hint'))] : []));
    }
    fill();
    let table = wide.firstChild;
    // ORS4.4: with sub-assemblies the list can also show them as lines (one level, or indented)
    let pickView = null;
    {   // 0.15 MW.765: the tree is there without sub-assemblies too (its line menu makes the first one)
      const sel = ctx.selectInput((asm().subs?.length ? ['parts', 'top', 'indented', 'tree'] : ['parts', 'tree']).map((v) => [v, t('asm.sub.bom.' + v)]), st.bomView, (v) => { st.bomView = v; ctx.renderAll(); });
      sel.dataset.bomView = '';
      pickView = el('div', { className: 'pc-props' }, ...ctx.field(t('asm.sub.bom.view'), sel));
      if (st.bomView === 'tree') table = bomUi.tree();   // 0.14 MW.373
      else if (st.bomView !== 'parts') {
        const h = el('tr', {}, ...[t('ui.asm.bom.item'), t('ui.asm.bom.qty'), t('ui.asm.part.number'), t('ui.asm.bom.name'), t('part.material'), t('ui.asm.bom.mass_each')].map((x) => el('th', { scope: 'col' }, x)));
        table = el('table', { className: 'pc-bom', 'data-bom': '', 'data-bom-tree': st.bomView }, el('thead', {}, h), el('tbody', {}, ...bomTree(asm(), ctx.builds, st.bomView).map((r) => el('tr', { 'data-bom-kind': r.kind },
          el('td', {}, r.item), el('td', {}, String(r.qty)), el('td', {}, r.number), el('td', { style: r.level ? 'padding-left:' + (r.level * 0.9 + 0.35) + 'rem' : '' }, r.kind === 'sub' ? el('strong', {}, r.name) : r.name), el('td', {}, r.material), el('td', {}, r.massEach === null ? '' : t('ui.asm.mass', { mass: f3(r.massEach) }))))));
      }
    }   // (a dangling "else st.bomView = 'parts'" from the MW.765 edit removed 2026-12-13 by lane mw671/675/692/632: the block above already sets 'parts', and it broke every PartCraft page)
    // 0.14 MW.142: fasteners grouped or left out (offered once a part is marked, in the Parts view), and Find fasteners
    const fastChecks = [];
    if (anyFast && st.bomView === 'parts') {
      for (const mode of ['group', 'omit']) {
        const x = ctx.check(t('fast.' + mode), st.bomFast === mode, (on) => { st.bomFast = on ? mode : ''; ctx.renderAll(); });
        x.dataset.bomFast = mode;
        fastChecks.push(x);
      }
      fastChecks.push(el('p', { className: 'span pc-note' }, t('fast.bom_note')));
      if (fv.left) fastChecks.push(el('p', { className: 'span pc-note', 'data-bom-left': '' }, t('fast.bom_left', { n: fv.left })));
    }
    if (st.bomView === 'parts' && addonRows(asm(), { all: true }).length) {   // MW.520: kept in the assembly file
      const x = ctx.check(t('mw520.rows'), asm().harnessRows !== false, (on) => ctx.commitAsm(t('mw520.undo.rows'), () => { if (on) delete asm().harnessRows; else asm().harnessRows = false; }));
      x.dataset.bomHarnessRows = '';
      fastChecks.push(x);
    }
    if (!listed) wide.replaceChildren(table);
    wide.addEventListener('scroll', () => { st.bomScroll = wide.scrollLeft; });
    const filterRow = listed ? viewUi.filterBox(fill) : '';
    if (st.bomScroll) queueMicrotask(() => { wide.scrollLeft = st.bomScroll; });
    return [el('div', { className: 'pc-block' }, el('span', { className: 'pc-props-sub' }, t('ui.asm.bom.title')), pickView || '', filterRow,
      wide, under, ...bomUi.leftNote(), fastChecks.length ? el('div', { className: 'pc-props' }, ...fastChecks) : '',
      sums,
      rows.some((r) => r.inPatterns) ? el('p', { className: 'pc-note', 'data-bom-patterns': '' }, t('mw9.bom_note', { n: rows.reduce((x, r) => x + r.inPatterns, 0) })) : '',
      el('div', { className: 'pc-actions' }, ...(st.bomView === 'parts' ? [...numbering.actions(), ctx.btn(t('mw1012.add'), viewUi.addRow, 'pc-btn btn-line btn-xs-cc', { 'data-bom-addrow': '' }), ...supplierUi.actions()] : []), ctx.btn(t('ui.asm.bom.csv'), () => exportCmd('export-bom'), 'pc-btn btn-line btn-xs-cc', { 'data-bom-csv': '' }), st.bomView === 'parts' ? ctx.btn(t('pprops.cols.open'), bomColumns, 'pc-btn btn-line btn-xs-cc', { 'data-bom-columns': '' }) : '', ctx.btn(t('fast.open'), () => ctx.findFasteners(), 'pc-btn btn-line btn-xs-cc', { 'data-fast-open': '' }), ctx.btn(t('draw.asm.open'), () => ctx.openDrawing(), 'pc-btn btn-plot btn-xs-cc is-primary', { 'data-asm-sheet': '' }), ctx.btn(t('ui.asm.bom.drawing'), () => exportCmd('export-drawing'), 'pc-btn btn-line btn-xs-cc', { 'data-asm-drawing': '' })))];   // ORS4.14
  }

  /** MW.520: the add-ons' rows under the parts (the Parts only form), with the words filter applied. */
  const harnessRows = (a, after) => {
    const rows = listRows(a, after.reduce((n, r) => Math.max(n, r.item), 0));
    const want = String(st.bomFilter || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
    return want.length ? rows.filter((r) => { const text = [r.item, r.kind, r.qty, r.name, r.description, r.length].join(' ').toLowerCase(); return want.every((w) => text.includes(w)); }) : rows;
  };
  /** The Kind column after Item and the Length column after Qty, put into the drawn table only when there are such rows;
   *  with parts that are pipes (pid → row) a Size column follows Length. */
  const kindColumns = (table, pipes = new Map()) => {
    const put = (tr, index, node) => tr.insertBefore(node, tr.children[index] || null);
    const [head] = table.tHead.rows, added = pipes.size ? 3 : 2;
    put(head, 1, el('th', { scope: 'col', 'data-bom-kind-head': '' }, t('mw520.kind')));
    put(head, 3, el('th', { scope: 'col', 'data-bom-length-head': '', ...(pipes.size ? { title: t('pipelist.hint') } : {}) }, t('mw520.length')));
    if (pipes.size) put(head, 4, el('th', { scope: 'col', 'data-bom-size-head': '' }, t('pipelist.size')));
    for (const tr of table.tBodies[0].rows) {
      if (tr.cells.length === 1 && tr.cells[0].tagName === 'TH') { tr.cells[0].colSpan += added; continue; }
      if (tr.dataset.bomLeftRow !== undefined) { tr.cells[2].colSpan += added; continue; }
      const h = tr.dataset.bomHarness !== undefined, p = pipes.get(tr.dataset.bomRow);
      put(tr, 1, el('td', { 'data-bom-kind-cell': '' }, t(h ? 'mw520.kind.harness' : p ? 'pipelist.kind' : 'mw520.kind.part')));
      put(tr, 3, el('td', { 'data-bom-length': '' }, h ? tr.dataset.bomHarness : p ? pipeLength(p.length, asm()) : ''));
      if (pipes.size) put(tr, 4, el('td', { 'data-bom-size': '' }, ...(p ? [p.size, el('span', { className: 'pc-muted', 'data-bom-bends': String(p.bends) }, ' ' + t('pipelist.bends', { n: p.bends }))] : [])));
    }
  };

  /** 0.14 MW.142: the saved parts list follows Group fasteners / Leave out fasteners. */
  const bomCsvView = (a) => {   // MW.1012: the Parts only form is saved as shown (filtered, sorted, with the rows of your own)
    const all = annotateChecks(BOM.bomRows(a, ctx.builds)), listed = st.bomView === 'parts';
    let v = BOM.fastenerView(listed ? [...all, ...BOM.extraRows(a, all.length)] : all, st.bomFast);
    if (listed) v = BOM.viewRows(v, { text: st.bomFilter, columns: st.bomProps, sort: st.bomSort });
    return BOM.bomCsv(listed ? [...v.rows, ...harnessRows(a, v.rows)] : v.rows, { fastenersFrom: v.from, columns: st.bomProps, asm: a });
  };

  /** 0.14 MW.146: the parts' own fields as columns of the list shown here. Like the fastener ticks, not saved with the assembly. */
  async function bomColumns() {
    const next = await pickColumns({ ask: ctx.ask, check: ctx.check }, BOM.propColumns(BOM.bomRows(asm(), ctx.builds)), st.bomProps, t('pprops.cols.session'));
    if (next) { st.bomProps = next; ctx.renderAll(); }
  }

  function explodeSection() {
    const views = asm().views || [];
    const v = activeView();
    const out = [el('span', { className: 'pc-props-sub' }, t('ui.asm.explode.title'))];
    const sel = ctx.selectInput([['', t('ui.asm.explode.none')], ...views.map((x) => [x.id, x.name])], v ? v.id : '', (id) => { st.viewId = id || null; st.t = 1; st.draft = null; ctx.showInstances(); ctx.renderAll(); });
    sel.dataset.explodeView = '';
    out.push(el('div', { className: 'pc-props' }, ...ctx.field(t('ui.asm.explode.view'), sel)));
    const items = () => asm().instances.map((i) => {
      const bb = ctx.builds.get(i.part)?.stats?.bbox, W = ctx.place.world.get(i.id);
      if (!bb) return { id: i.id, box: { min: [0, 0, 0], max: [0, 0, 0] } };
      const pts = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => V.applyMat(W, [k & 1 ? bb.max[0] : bb.min[0], k & 2 ? bb.max[1] : bb.min[1], k & 4 ? bb.max[2] : bb.min[2]]));
      return { id: i.id, box: { min: [0, 1, 2].map((c) => Math.min(...pts.map((p) => p[c]))), max: [0, 1, 2].map((c) => Math.max(...pts.map((p) => p[c]))) } };
    });
    const auto = (mode) => {
      if (asm().instances.length < 2) { ctx.status(t('ui.asm.explode.need_two')); return; }
      const steps = EX.autoSteps(items(), mode, { tree: mode === 'joints' ? A.jointTree(asm(), ctx.builds, ctx.place.world) : [] });
      if (!steps.length) { ctx.status(mode === 'joints' ? t('ui.asm.explode.no_joints') : t('ui.asm.explode.nothing')); return; }
      const nv = ctx.commitAsm(t('ui.asm.undo.auto'), () => { const w = EX.newView(asm(), t(mode === 'joints' ? 'ui.asm.explode.name_joints' : 'ui.asm.explode.name_radial', { n: (asm().views?.length || 0) + 1 })); for (const s of steps) EX.addStep(asm(), w, s.insts, s.dir, s.dist); return w; });
      st.viewId = nv.id; st.t = 1; ctx.showInstances(); ctx.renderAll();
      ctx.status(t('ui.asm.explode.made', { name: nv.name, n: steps.length }));
    };
    out.push(el('div', { className: 'pc-actions' },
      ctx.btn(t('ui.asm.explode.new'), () => { const nv = ctx.commitAsm(t('ui.asm.undo.new_view'), () => EX.newView(asm())); st.viewId = nv.id; st.t = 1; st.draft = { insts: new Set(), dir: 'y', dist: 50 }; ctx.showInstances(); ctx.renderAll(); }, 'pc-btn btn-line btn-xs-cc', { 'data-explode-new': '' }),
      ctx.btn(t('ui.asm.explode.auto_radial'), () => auto('radial'), 'pc-btn btn-line btn-xs-cc', { 'data-explode-auto': 'radial' }),
      ctx.btn(t('ui.asm.explode.auto_joints'), () => auto('joints'), 'pc-btn btn-line btn-xs-cc', { 'data-explode-auto': 'joints', disabled: !asm().joints.length })));
    if (!v) { out.push(el('p', { className: 'pc-note' }, t('ui.asm.explode.note'))); return [el('div', { className: 'pc-block' }, ...out)]; }
    const setV = (label, fn) => ctx.commitAsm(label, () => fn((asm().views || []).find((x) => x.id === v.id)));
    const name = el('input', { type: 'text', className: 'pc-input', id: 'pc-explode-name', value: v.name, maxLength: 60 });
    name.addEventListener('change', () => { const nm = name.value.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 60); if (nm) setV(t('ui.asm.undo.rename_view'), (x) => { x.name = nm; }); });
    const slider = el('input', { type: 'range', className: 'span pc-range', min: '0', max: '1', step: '0.01', value: String(st.t), 'aria-label': t('ui.asm.explode.slider'), 'data-explode-slider': '' });
    slider.addEventListener('input', () => { st.t = Number(slider.value); ctx.showInstances(); });
    out.push(el('div', { className: 'pc-props' }, ...ctx.field(t('ui.asm.bom.name'), name), el('span', { className: 'k' }, t('ui.asm.explode.assembled')), el('span', { className: 'pc-range-end' }, t('ui.asm.explode.exploded')), slider));
    out.push(el('ol', { className: 'pc-list', 'data-explode-steps': '' }, ...v.steps.map((s, k) => el('li', {},
      el('span', { className: 'grow' }, PU.say(t, 'ui.asm.explode.step', { n: k + 1, parts: s.insts.map(instName).join(', '), dist: f3(s.dist), dir: s.dir.map((c) => f3(c)).join(', ') }, { dist: 'len' })),
      ctx.btn(t('ui.asm.explode.remove'), () => setV(t('ui.asm.undo.remove_step'), (x) => { x.steps = x.steps.filter((y) => y.id !== s.id); }), 'pc-btn btn-line btn-danger btn-xs-cc pc-btn-sm')))));
    if (!v.steps.length) out.push(el('p', { className: 'pc-note' }, t('ui.asm.explode.no_steps')));
    // a new step: parts, direction, distance
    const d = st.draft ||= { insts: new Set(), dir: 'y', dist: 50 };
    const boxes = asm().instances.map((i) => ctx.check(i.name, d.insts.has(i.id), (on) => { if (on) d.insts.add(i.id); else d.insts.delete(i.id); }));
    boxes.forEach((b, k) => { b.dataset.stepInst = asm().instances[k].id; });
    const dirSel = ctx.selectInput(dirLabels(), d.dir, (val) => { d.dir = val; d.faceDir = null; ctx.renderAll(); });
    dirSel.dataset.stepDir = '';
    const dist = ctx.numInput(d.dist, (val) => { d.dist = val; });
    dist.dataset.stepDist = '';
    const grid = [el('span', { className: 'pc-props-sub' }, t('ui.asm.step.title')), ...boxes, ...ctx.field(t('ui.asm.step.direction'), dirSel)];
    if (d.dir !== 'drag') grid.push(...ctx.field(t('ui.asm.step.distance'), dist));
    if (d.dir === 'face') grid.push(el('span', { className: 'span pc-note' }, d.faceDir ? t('ui.asm.step.face_normal', { dir: d.faceDir.map((c) => f3(c)).join(', ') }) : t('ui.asm.step.click_face')));
    const add = () => {
      const insts = [...d.insts];
      if (!insts.length) { ctx.status(t('ui.asm.step.tick')); return; }
      if (d.dir === 'drag') {
        startGizmo(insts, 'translate', 'explode', (m) => {
          const vec = [m[12], m[13], m[14]], L = V.len(vec);
          stopGizmo();
          if (L < 1e-6) { ctx.renderAll(); return; }
          setV(t('ui.asm.undo.step'), (x) => EX.addStep(asm(), x, insts, vec, L));
          st.t = 1; ctx.status(PU.say(t, 'ui.asm.step.added', { dist: f3(L) }, { dist: 'len' }));
        });
        ctx.status(t('ui.asm.step.drag_hint'), true);
        return;
      }
      const dir = d.dir === 'face' ? d.faceDir : DIRS[d.dir];
      if (!dir) { ctx.status(t('ui.asm.step.face_first')); st.awaitFace = true; return; }
      try { setV(t('ui.asm.undo.step'), (x) => EX.addStep(asm(), x, insts, dir, d.dist)); st.t = 1; } catch (err) { ctx.status(err.message); }
    };
    grid.push(el('span', { className: 'span pc-actions' }, ctx.btn(d.dir === 'drag' ? t('ui.asm.step.drag_add') : t('ui.asm.step.add'), add, 'pc-btn btn-plot btn-xs-cc is-primary', { 'data-step-add': '' }),
      ctx.btn(t('ui.asm.explode.delete'), () => { setV(t('ui.asm.undo.delete_view'), () => { asm().views = asm().views.filter((x) => x.id !== v.id); }); st.viewId = null; st.draft = null; ctx.showInstances(); ctx.renderAll(); }, 'pc-btn btn-line btn-danger btn-xs-cc is-danger', { 'data-explode-delete': '' })));
    if (d.dir === 'face') st.awaitFace = true;
    out.push(el('div', { className: 'pc-props' }, ...grid));
    return [el('div', { className: 'pc-block' }, ...out)];
  }

  // ---------------------------------------------------------------- named states (0.13 MW.8)
  const stateById = (id) => (asm().states || []).find((x) => x.id === id) || null;
  /** One click: put every part and mate value back as the state saved them (one undo step). Mates still hold the parts they join. */
  function switchState(id) {
    const s = stateById(id);
    if (!s) return;
    let out;
    try { out = ctx.commitAsm(t('mw8.undo.switch', { name: s.name }), () => STT.applyState(asm(), id)); } catch (err) { ctx.status(err.message); return; }
    st.stateId = id;
    ctx.status(t('mw8.switched', { name: s.name }) + (s.colors === true ? ' ' + t('mw538.switched_colors', { n: out?.colored ?? 0 }) : ''));
    ctx.renderAll();
  }
  function stateSection() {
    const cur = stateById(st.stateId);
    let dropped = 0;   // MW.396: views the deleted state was ticked on
    if (!cur) st.stateId = null;
    const out = [el('span', { className: 'pc-props-sub' }, t('mw8.title'))];
    const name = el('input', { type: 'text', className: 'pc-input', id: 'pc-state-name', value: cur ? cur.name : '', maxLength: 60, placeholder: t('mw8.name_placeholder'), 'data-state-name': '' });
    out.push(el('div', { className: 'pc-props' }, ...ctx.field(t('mw8.name'), name)));
    const run = (label, fn, then) => { try { const r = ctx.commitAsm(label, fn); then?.(r); } catch (err) { ctx.status(err.message); } };
    const acts = [ctx.btn(t('mw8.save'), () => run(t('mw8.undo.save'), () => STT.captureState(asm(), name.value, st.keepNew !== false), (s) => { st.stateId = s.id; ctx.status(t('mw8.saved', { name: s.name })); ctx.renderAll(); }), 'pc-btn btn-plot btn-xs-cc is-primary', { 'data-state-save': '' })];
    if (cur) {
      acts.push(ctx.btn(t('mw8.rename'), () => run(t('mw8.undo.rename'), () => STT.renameState(asm(), cur.id, name.value), () => ctx.status(t('mw8.renamed', { name: name.value.trim() }))), 'pc-btn btn-line btn-xs-cc', { 'data-state-rename': '' }));
      acts.push(ctx.btn(t('mw8.update'), () => run(t('mw8.undo.update'), () => STT.updateState(asm(), cur.id), () => ctx.status(t('mw8.updated', { name: cur.name }))), 'pc-btn btn-line btn-xs-cc', { 'data-state-update': '' }));
      acts.push(ctx.btn(t('mw8.delete'), () => run(t('mw8.undo.delete'), () => { STT.deleteState(asm(), cur.id); dropped = SV.untick(asm().drawing, cur.id); }, () => { st.stateId = null; ctx.status(t('mw8.deleted', { name: cur.name }) + (dropped ? ' ' + t('mw396.dropped', { name: cur.name }) : '')); ctx.renderAll(); }), 'pc-btn btn-line btn-danger btn-xs-cc is-danger', { 'data-state-delete': '' }));
    }
    const keep = ctx.check(t('mw538.keep'), cur ? cur.colors === true : st.keepNew !== false, (on) => {
      if (!cur) { st.keepNew = on; return; }
      run(t('mw538.undo'), () => STT.setKeepColors(asm(), cur.id, on), () => { ctx.status(t(on ? 'mw538.on' : 'mw538.off', { name: cur.name })); ctx.renderAll(); });
    });
    keep.setAttribute?.('data-state-keep-colors', '');
    out.push(el('div', { className: 'pc-props' }, keep));
    out.push(el('div', { className: 'pc-actions' }, ...acts));
    out.push(el('p', { className: 'pc-note' }, cur ? t('mw8.note_active', { name: cur.name }) : t('mw8.note')));
    return [el('div', { className: 'pc-block', 'data-states-block': '' }, ...out)];
  }
  const rootSections = () => [...bomSection(), ...explodeSection(), ...assemble.section(), ...tableUi.section(), ...asmParams.section(), ...stateSection()];

  /** A click in the view while a tool waits for a face (explode step direction). */
  function pick(h) {
    if (st.linePick) {   // 0.15 MW.875: two clicks on a part's faces give the line
      const w = st.linePick;
      const p = h && h.kind === 'face' && h.inst ? (h.worldPoint || null) : null;
      if (!p) { ctx.status(t('mw875.about_line.pick'), true); return true; }
      w.pts.push(p.map(Number));
      if (w.pts.length < 2) { ctx.status(t('mw875.about_line.second'), true); return true; }
      if (V.len(V.sub(w.pts[1], w.pts[0])) < 1e-6) { w.pts.pop(); ctx.status(t('mw875.about_line.apart'), true); return true; }
      setLine(w.id, { a: w.pts[0], b: w.pts[1] });
      return true;
    }
    if (st.pivotPick) {   // 0.14 MW.328: a click on a part's face gives the pivot (the point under the pointer)
      const w = st.pivotPick;
      const p = h && h.kind === 'face' && h.inst ? (h.worldPoint || null) : null;
      if (!p) { ctx.status(t('mw328.pivot.pick_hint'), true); return true; }
      setPivot(w.id, p);
      return true;
    }
    if (st.printPick) {   // 0.13 MW.62: a face of a part clicked to go down on the bed
      const w = st.printPick;
      if (!h || h.kind !== 'face' || !h.inst || !h.normal) { ctx.status(t('mw62.pick_face')); return true; }
      const m = ctx.place?.world.get(h.inst), inst = asm().instances.find((x) => x.id === h.inst);
      if (!m || !inst || !w.pids.includes(inst.part)) { ctx.status(t('mw62.pick_other', { name: w.name })); return true; }
      st.printPick = null;
      w.done(PUI.setDownFromFace(V.norm(h.normal), m));
      return true;
    }
    if (!st.awaitFace || !st.draft || st.draft.dir !== 'face' || !activeView()) return false;
    if (!h || h.kind !== 'face' || !h.inst || !h.normal) { ctx.status(t('ui.asm.pick.face')); return true; }
    const n = V.norm(h.normal);
    st.draft.faceDir = n.map((c) => +c.toFixed(12));
    st.awaitFace = false;
    ctx.renderAll();
    ctx.status(t('ui.asm.pick.done', { dir: n.map((c) => f3(c)).join(', ') }));
    return true;
  }
  function keydown(e) {
    if (assemble.keydown(e)) return true;   // MW.1588
    if (e.key === 'Escape' && st.linePick) { st.linePick = null; ctx.status(t('ui.asm.stopped')); return true; }
    if (e.key === 'Escape' && st.pivotPick) { st.pivotPick = null; ctx.status(t('ui.asm.stopped')); return true; }
    if (e.key === 'Escape' && st.printPick) { const w = st.printPick; st.printPick = null; w.done(null); return true; }
    if (e.key === 'Escape' && st.gizmo) { stopGizmo(); ctx.showInstances(); ctx.renderAll(); ctx.status(t('ui.asm.stopped')); return true; }
    return false;
  }
  function reset() { assemble.reset(); numbering.reset(); viewUi.reset(); stopGizmo(); st.stateId = null; st.viewId = null; st.t = 1; st.draft = null; st.awaitFace = null; if (st.printPick) { const w = st.printPick; st.printPick = null; w.done(null); } view.setOverlay('asm-trails', null); }

  // ---------------------------------------------------------------- exports of the whole assembly
  // i18n-ignore: download file name
  const baseName = () => (asm().name || 'assembly').replace(/[^A-Za-z0-9 _.-]+/g, '_').trim().slice(0, 80) || 'assembly';
  /** 0.14 MW.248: every part's build as it leaves the app, and the copies that have anything to write. → { builds, a, left (reference bodies, counted once for each copy) } */
  function leaving(a, includeReference = false, from = ctx.builds) {   // from (0.15 MW.856): builds made for this export
    let builds = new Map(from);
    const per = new Map();
    for (const [pid, p] of Object.entries(a.parts)) {
      const b = from.get(pid);
      if (!b?.mesh || !b.faceBody) continue;
      per.set(pid, exportBodies(p.part, b, { includeReference, hidden: false }).reference);
      builds.set(pid, exportRegen(p.part, b, { includeReference, hidden: false }));
    }
    const instances = a.instances.filter((i) => builds.get(i.part)?.mesh?.indices.length !== 0);
    const kept = instances.length === a.instances.length ? a : { ...a, instances };
    // MW.782: a copy an assembly cut changes goes out as a part of its own, with the cut in it
    const cut = ctx.cuts?.()?.split(kept, builds, ctx.place.world) || { a: kept, builds, n: 0 };
    builds = cut.builds;
    return { includeReference, builds, a: cut.a, cuts: cut.n, left: a.instances.reduce((n, i) => n + (per.get(i.part) || 0), 0) };
  }
  /** MW.1479: the copies the exports hold now (Parts in the Export menu); for the writers that ask the assembly themselves. */
  const shownNow = () => exportCopies(asm());
  // opt (MW.1479, an assistant's export): { assist, view (saved view id), download, status }: no question is asked, the same file is written
  async function exportCmd(cmd, opt = {}) {
    const download = opt.download || ((...x) => ctx.download(...x)), status = opt.status || ((...x) => ctx.status(...x));
    let a = asm(), world = ctx.place?.world;
    const un = a ? a.instances.filter((i) => i.unloaded) : [];
    if (un.length && opt.assist) throw new Error('Some parts are unloaded: load them before the export.');   // i18n-ignore: read by the assistant
    if (un.length) {   // 0.14 MW.575: unloaded parts are not built: say so before anything is written, and let the person choose
      const ch = await ctx.ask({ title: t('mw575.export.title'), text: t('mw575.export.text', { n: un.length }), buttons: [['load', t('mw575.export.load'), 'pc-btn btn-plot btn-xs-cc is-primary'], ['without', t('mw575.export.without'), 'pc-btn btn-line btn-xs-cc'], ['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc']] });
      if (ch !== 'load' && ch !== 'without') return;
      if (ch === 'load') { await ctx.loadAll?.(); a = asm(); world = ctx.place?.world; }
      else { a = { ...a, instances: a.instances.filter((i) => !i.unloaded) }; status(t('mw575.export.left_out', { n: un.length })); }
    }
    // MW.1479: As saved view: only the copies that view shows are written; the screen is never changed
    const view = cmd === 'export-drawing' ? null : asmExportView(a, opt.view), total = a.instances.length;
    if (view) { a = exportCopies(a, view.id); if (!a.instances.length) { status(t('mw1479.nothing', { name: view.name })); return; } }
    const viewSaid = view ? ' ' + t('mw1479.written', { name: view.name, n: a.instances.length, total }) : (a.exportSavedView && cmd !== 'export-drawing' && opt.view === undefined ? ' ' + t('mw1479.gone') : '');
    if (cmd === 'export-bom' ? a.instances.some((i) => !listable(a.parts[i.part]?.part, ctx.builds.get(i.part))) : !world || a.instances.some((i) => !ctx.builds.get(i.part)?.mesh)) { status(t('ui.asm.export.building')); return; }   // 0.16: the parts list takes a pipe-only part, which has no mesh on the mesh engine
    const name = baseName();
    if (cmd === 'export-bom') {
      download(st.bomView !== 'parts' && a.subs?.length ? bomTreeCsv(bomTree(a, ctx.builds, st.bomView === 'tree' ? 'indented' : st.bomView)) : bomCsvView(a), name + ' - BOM.csv', 'text/csv');   // i18n-ignore: download file name; ORS4.4: the view shown is the one saved
      status(t('ui.asm.export.bom', { file: name + ' - BOM.csv', n: Object.keys(a.parts).length }) + viewSaid);
      return;
    }
    // MW.248: the files below hold the copies without their reference bodies (asked first when there are some)
    let X = leaving(a);
    if (X.left && ['export-usd', 'export-ifc', 'export-stl', 'export-fbx', 'export-obj', 'export-glb', 'export-gltf', 'export-ply', 'export-wrl', 'export-amf', 'export-scad', 'export-3mf'].includes(cmd)) {
      const choice = opt.assist ? { includeReference: false } : await askReference({ ask: ctx.ask, el }, X.left);
      if (!choice) return;
      if (choice.includeReference) X = leaving(a, true);
    }
    // 0.15 MW.856: with a chord tolerance typed, mesh files are written from builds as fine as it asks (export-chord.js)
    const tol = ['export-asm-print', 'export-stl', 'export-fbx', 'export-obj', 'export-glb', 'export-gltf', 'export-ply', 'export-wrl', 'export-amf', 'export-scad', 'export-3mf'].includes(cmd) ? cleanChord(chordPref.get()) : null;
    let fine = '', chordMade = null;   // chordMade (0.16 MW.1142): the finer builds, for the parts-for-printing zip
    if (tol) {
      status(t('mw856.working'), true);
      const made = new Map(ctx.builds), all = [];
      try {
        for (const [pid, p] of Object.entries(a.parts)) {
          const b = ctx.builds.get(pid);
          if (!b?.mesh) continue;
          const r = await chordShape(p.part && typeof p.part === 'object' ? p.part : p, b, tol);
          made.set(pid, r.regen); all.push(r);
        }
      } catch (e) { status(t('app.export.failed', { error: e && e.message ? e.message : String(e) }), true); return; }
      X = leaving(a, !!X.includeReference, made); chordMade = made;
      if (all.length) fine = ' ' + chordWords(tol, chordWorst(all));
    }
    const said = (X.left ? ' ' + t('refbody.left_out', { n: X.left }) : '') + fine + viewSaid;
    if (cmd === 'export-usd') {
      // 0.7 XF.8 (session usd): a prototype per part, an instance per placement (usd-partcraft.js on cc-usd, ./usd/)
      // MW.1695: the save window says the up axis; an assistant passes it (or takes the default) without a window
      const up = opt.assist ? opt.up : await askUsdUp({ ask: ctx.ask, el });
      if (!opt.assist && !up) return;
      const { assemblyUsd } = await import('./usd-partcraft.js');
      const r = assemblyUsd(X.a, X.builds, world, { format: 'usdz', name: name + '.usdz', up });
      download(new Blob([r.data], { type: 'model/vnd.usdz+zip' }), name + '.usdz', 'model/vnd.usdz+zip');
      status(t('usd.done', { name: name + '.usdz', n: r.report.instances }) + ' ' + t('mw1142.up.said', { axis: r.report.up.toUpperCase() }) + said);
      return;
    }
    if (cmd === 'export-ifc') {
      // IFC4 with every property: a type per part (its properties), an occurrence per instance (its values; 0.5 WL.32)
      const schema = await pickIfcSchema(ctx.ask);   // 0.11 IFC43.2: IFC 4.3 or IFC4
      if (!schema) return;
      const r = assemblyIfc(X.a, X.builds, world, { evaluate: evaluateVars, readPart, bom: BOM.bomRows(a, ctx.builds), fileName: name + '.ifc' });
      const f = await finishIfc(r.text, schema, name + '.ifc');
      if (f.text === null) { status(f.said); return; }
      download(f.text, name + '.ifc', 'application/x-step');
      status(t('ui.asm.export.ifc', { file: name + '.ifc', parts: Object.keys(a.parts).length, n: X.a.instances.length, props: r.counts.properties }) + (f.said ? ' ' + f.said : '') + said);
      return;
    }
    if (cmd === 'export-stl') {
      const m = assemblyMesh(X.a.instances.map((i) => ({ mesh: X.builds.get(i.part).mesh, matrix: world.get(i.id) })));
      const unit = opt.unit || meshUnitPref.get();   // 0.16 MW.1714
      download(ctx.X.stlBinary(m, name, { unit }), name + '.stl', 'model/stl');
      status((unit === 'mm' ? t('ui.asm.export.stl', { file: name + '.stl', n: m.indices.length / 3 }) : uw('mw1714.done.stl', { file: name + '.stl', n: m.indices.length / 3, unit: t('mw1087.unit.' + unit) })) + ' ' + upWords('stl') + said);
      window.ccLessons?.emit('print.export');
      return;
    }
    if (cmd === 'export-fbx') {   // 0.13 ORS5.2: every placement a named object, each part one geometry (fbx-partcraft.js)
      const { assemblyFbx } = await import('./fbx-partcraft.js');
      const r = assemblyFbx(X.a, X.builds, world, { name });
      download(r.bytes, name + '.fbx', 'application/octet-stream');
      status(t('ui.asm.export.fbx', { file: name + '.fbx', parts: Object.keys(a.parts).length, copies: X.a.instances.length, n: r.report.triangles }) + said);
      return;
    }
    if (cmd === 'export-obj' || cmd === 'export-glb' || cmd === 'export-gltf' || cmd === 'export-ply' || cmd === 'export-wrl' || cmd === 'export-amf' || cmd === 'export-scad') {   // 0.14 MW.169: a named object per shown copy (export-mesh.js)
      const { assemblyScene, writeMesh } = await import('./export-mesh.js');
      const kind = cmd.slice('export-'.length), scene = assemblyScene(X.a, X.builds, world, name), left = a.instances.filter((i) => i.hidden).length;
      if (!scene.objects.length) { status(t('mw169.nothing')); return; }
      const r = writeMesh(kind, scene, name, opt.unit ? { unit: opt.unit, gltfUnit: opt.unit === 'mm' ? 'mm' : 'm' } : {}), file = name + '.' + r.ext;
      download(r.data, file, r.mime);
      status((kind === 'wrl' || kind === 'amf' || kind === 'scad' ? t(kind === 'wrl' && r.up === 'z' ? 'mw1142.done.wrl' : 'mw1087.done.' + kind, { file, n: r.triangles, objects: r.objects, unit: t('mw1087.unit.' + r.unit) }) : kind === 'gltf' || (r.unit && r.unit !== (kind === 'glb' ? 'm' : 'mm')) ? uw('mw1714.done.mesh', { file, n: r.triangles, unit: t('mw1087.unit.' + r.unit) }) : t(kind === 'glb' ? 'mw169.done.glb' : 'mw169.done.mm', { file, n: r.triangles })) + (left ? ' ' + t('mw169.hidden_copies', { n: left }) : '') + upSay(kind) + said);
      return;
    }
    if (cmd === 'export-asm-print') { if (fine || viewSaid) status((fine + viewSaid).trim()); await partsForPrinting(name, chordMade); return; }
    if (cmd === 'export-print-overview') {   // 0.15 MW.758
      const [UI, O] = await Promise.all([import('./print-overview-ui.js'), import('./print-overview.js')]);
      const out = leaving(shownNow()), buildPart = (pid) => out.builds.get(pid)?.mesh;   // MW.248
      if (out.left || viewSaid) status(((out.left ? t('refbody.left_out', { n: out.left }) : '') + viewSaid).trim(), true);
      await UI.openPrintOverview({ el: ctx.el, ask: ctx.ask, status: ctx.status, download: ctx.download }, { baseName: name, mode: 'assembly', print: asm().print || null, entries: () => O.assemblyEntries(shownNow(), { buildPart }) });
      return;
    }
    if (cmd === 'export-flat-dxf') {   // 0.14 MW.343
      const FU = await import('./flat-parts-ui.js');
      if (viewSaid) status(viewSaid.trim());
      await FU.openFlatParts({ el: ctx.el, ask: ctx.ask, status: ctx.status, download: ctx.download }, { baseName: name, entries: FU.entriesOf(X.a, X.builds) });
      return;
    }
    if (cmd === 'export-asm-pack') { if (viewSaid) status(viewSaid.trim()); await packInVolume(name); return; }   // 0.14 MW.442
    if (cmd === 'export-3mf') {
      const { chosenColor, seeThroughMesh } = await import('./export-mesh.js');   // 0.14 MW.319: a part with a chosen finish color (or a copy with its own color) is a colored object
      const own = (p) => (p.part && typeof p.part === 'object' ? p.part : p);
      const parts = new Map(Object.entries(X.a.parts).filter(([pid]) => X.builds.get(pid)?.mesh && X.builds.get(pid).mesh.indices.length !== 0).map(([pid, p]) => [pid, { name: p.name, mesh: X.builds.get(pid).mesh, color: chosenColor(own(p)) }]));
      const items = X.a.instances.map((i) => ({ pid: i.part, name: i.name, matrix: world.get(i.id), color: i.color }));
      const { chooseColors3mf, asmObjectsRow, asmAsOne } = await import('./print-colors-choice.js');   // 0.14 MW.319: colors kept (names, merged) or one color
      const objectsRow = !opt.assist && items.length > 1 ? asmObjectsRow({ el, t }) : null;   // MW.1761
      const c = await chooseColors3mf({ ask: ctx.ask, el, t, quiet: !!opt.assist, colors: items.map((i) => (/^#[0-9a-f]{6}$/i.test(i.color || '') ? i.color : parts.get(i.pid)?.color)), rows: objectsRow ? [objectsRow.node] : [] });
      if (!c) return;
      const one = objectsRow ? objectsRow.keep() : opt.objects ? opt.objects === 'one' : asmAsOne();
      if (!c.oneColor) for (const [pid, p] of parts) { const q = X.a.parts[pid]; p.see = seeThroughMesh(own(q), X.builds.get(pid), p.mesh); }
      for (const i of items) i.color = c.of(/^#[0-9a-f]{6}$/i.test(i.color || '') ? i.color : parts.get(i.pid)?.color);
      for (const p of parts.values()) p.color = c.of(p.color);
      const unit = opt.unit || meshUnitPref.get();   // 0.16 MW.1714
      download(assembly3mf(a.name, parts, items, c.names, c.filaments, unit, { one }), name + '.3mf', 'model/3mf');
      status(t('ui.asm.export.3mf', { file: name + '.3mf', n: parts.size, copies: X.a.instances.length }) + (unit === 'mm' ? '' : ' ' + uw('mw1714.unit.set', { unit: t('mw1087.unit.' + unit) })) + ' ' + upWords('3mf') + said);
      window.ccLessons?.emit('print.export');
      return;
    }
    // 0.12 ORS4.14: the assembly drawing is a sheet of its own, made from the placed parts on the mesh kernel (asm-sheet.js)
    if (cmd === 'export-drawing') { await ctx.exportDrawingSheet(); return; }
    if (/^export-step(203|214)?$/.test(cmd)) await exportAsmStep({ cmd, opt, X, a, world, name, download, status, said, viewSaid });
  }

  /** MW.1644: a part built exact by the Exact Solids add-on is written from its own exact solid (parts[pid].stepText); one that cannot be
   *  keeps what the STEP writer below makes of its mesh. */
  async function exactTexts(parts, builds) {
    if (!krnAddon()) return;
    for (const [pid, p] of Object.entries(parts)) {
      const b = builds.get(pid);
      if (!p.part || !b?.krn || b.krn.fallback || b.cut) continue;
      try { const r = await krnStep(p.part, p.name, null, exportBodies(p.part, b, { includeReference: false }).skip); if (r.ok) p.stepText = r.text; } catch { /* the mesh's own writer */ }
    }
  }

  /** MW.1484: Export STEP of an assembly: the box asks As an assembly (parts and sub-assemblies kept) or As one part (what was written before). */
  async function exportAsmStep({ cmd, opt, X, a, world, name, download, status, said, viewSaid }) {
    const schema = stepSchemaOf(cmd);
    let as = opt.stepAs || 'assembly';
    if (!opt.assist) {
      const text = t('mw1484.ask.text') + (schema === 'AP203' ? ' ' + t('mw1484.ask.no_colors') : '') + (X.left ? ' ' + t('refbody.left_out', { n: X.left }) : '');
      as = await ctx.ask({ title: t('mw1484.ask.title', { schema }), text, buttons: [['assembly', t('mw1484.ask.assembly'), 'pc-btn btn-plot btn-xs-cc is-primary'], ['one', t('mw1484.ask.one'), 'pc-btn btn-line btn-xs-cc'], ['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc']] });
      if (as !== 'assembly' && as !== 'one') return;
    }
    if (as === 'assembly') {
      status(t('ui.asm.export.writing_step'), true);
      await new Promise((r) => setTimeout(r, 0));   // the line is painted before the parts are written
      try {
        const { assemblyStep } = await import('./step-asm-write.js');
        const instances = X.a.instances.filter((i) => world.get(i.id) && X.builds.get(i.part)?.mesh?.indices?.length).map((i) => ({ part: i.part, name: i.name, sub: i.sub, color: i.color, matrix: world.get(i.id) }));
        if (!instances.length) { status(t('app.export.no_solid')); return; }
        const parts = Object.fromEntries(Object.entries(X.a.parts).filter(([pid]) => instances.some((i) => i.part === pid)).map(([pid, p]) => {
          const part = typeof p.part === 'object' ? p.part : null;
          return [pid, { name: p.name, number: p.number, part, material: part?.material || p.material || null, regen: X.builds.get(pid) }];
        }));
        await exactTexts(parts, X.builds);
        const r = assemblyStep({ name, schema, parts, instances, subs: X.a.subs || [] });
        const out = inUnit(r.text, stepUnitOf(a));   // MW.1740: in the assembly's unit
        download(out.text, name + '.step', 'model/step');
        const c = r.counts, annotated = a.instances.some((i) => a.parts[i.part].part?.annotations?.length);
        const more = [schema === 'AP203' ? t('mw1484.ask.no_colors') : '', c.faceted ? t('mw1484.done.faceted', { n: c.faceted }) : '', c.mirrored ? t('mw1484.done.mirrored', { n: c.mirrored }) : '', annotated ? t('mw1484.done.annotations') : ''].filter(Boolean).join(' ');
        status(t('mw1484.done', { file: name + '.step', schema, parts: Object.keys(parts).length, n: instances.length }) + (more ? ' ' + more : '') + (out.why ? ' ' + t('app.export.step_mm_kept', { why: out.why }) : '') + said, !!more || !!out.why);
      } catch (err) { status(t('ui.asm.export.step_failed', { error: err.message })); }
      return;
    }
    // As one part. MW.782: exact STEP is written from the parts, which an assembly cut does not change: say so, and offer the facets with the cuts
    const faceted = () => {
      const solids = X.a.instances.map((i) => ({ name: i.name, color: i.color || '#9aa3ad', ...assemblyMesh([{ mesh: X.builds.get(i.part).mesh, matrix: world.get(i.id) }]) }));
      download(inStepUnit(stepFaceted(null, a.name, { solids, schema }).text, a), name + '.step', 'model/step');   // MW.1740
      return solids.length;
    };
    if (X.cuts) {
      const ch = ctx.useExact() && !opt.assist ? await ctx.ask({ title: t('mw782.step.title'), text: t('mw782.step.text', { n: X.cuts }), buttons: [['faceted', t('mw782.step.faceted'), 'pc-btn btn-plot btn-xs-cc is-primary'], ['exact', t('mw782.step.exact'), 'pc-btn btn-line btn-xs-cc'], ['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc']] }) : 'faceted';
      if (ch !== 'faceted' && ch !== 'exact') return;
      if (ch === 'faceted') { status(t('mw782.step.done', { file: name + '.step', n: faceted() }) + said); return; }
    }
    if (!ctx.useExact()) { const n = faceted(); status(t('mw1484.done.one', { file: name + '.step', schema, n }) + said); return; }
    status(t('ui.asm.export.writing_step'), true);
    try {
      const r = await ctx.exact.call('asmStep', { name: a.name, schema, items: a.instances.map((i) => ({ part: a.parts[i.part].part, matrix: world.get(i.id) })) });
      const out = inUnit(r.text, stepUnitOf(a));   // MW.1740: in the assembly's unit
      download(out.text, name + '.step', 'model/step');
      const annotated = a.instances.some((i) => a.parts[i.part].part?.annotations?.length);   // MW.1365: an assembly file holds its parts as one product
      status(unitWords(t('ui.asm.export.step', { file: name + '.step', n: r.solids, schema }), out.unit) + (out.why ? ' ' + t('app.export.step_mm_kept', { why: out.why }) : '') + (annotated ? ' ' + t('mw1365.asm') : '') + viewSaid, annotated || !!out.why);
    } catch (err) { status(t('ui.asm.export.step_failed', { error: err.message })); }
  }

  /** Export › Pack in a volume…: parts arranged in a box (0.14 MW.442); Keep stores the arrangement in the assembly. */
  async function packInVolume(name) {
    const out = leaving(shownNow()), buildPart = (pid) => out.builds.get(pid)?.mesh;
    if (out.left) ctx.status(t('refbody.left_out', { n: out.left }), true);
    const entries = PKU.packEntries(shownNow(), buildPart);
    await PKU.openPackInVolume(ctx, { baseName: name, entries, keep: { get: () => asm().pack || null, set: (pack) => ctx.commitAsm(t('mw442.undo'), () => { asm().pack = pack; }) } });
  }

  /** Export › Parts for printing…: the window; Pick the face goes out to the view and comes back (0.13 MW.62). */
  async function partsForPrinting(name, from = null) {   // from (0.16 MW.1142): builds made for the Facets choice
    const out = leaving(shownNow(), false, from || ctx.builds), buildPart = (pid) => out.builds.get(pid)?.mesh;   // MW.248
    if (out.left) ctx.status(t('refbody.left_out', { n: out.left }), true);
    for (let go = true; go;) {
      const r = await PUI.openPartsForPrinting(ctx, { baseName: name, buildPart });
      go = false;
      if (r && r.pick) {
        const e = PPL.printParts(asm(), { buildPart, extras: true }).find((x) => x.key === r.pick);
        if (!e) return;
        ctx.status(t('mw62.pick_prompt', { name: e.name }), true);
        const down = await new Promise((done) => { st.printPick = { key: e.key, pids: e.pids, name: e.name, done }; });
        if (down) ctx.commitAsm(t('mw62.undo'), () => { const a = asm(); a.print = { ...PPL.PRINT_DEFAULTS(), ...(a.print || {}), parts: { ...(a.print?.parts || {}) } }; a.print.parts[e.key] = { ...(a.print.parts[e.key] || {}), down }; delete a.print.parts[e.key].auto; });
        go = true;
      }
    }
  }

  /** The whole assembly as one mesh (model space, Y up, mm) for the 3D-printing check (0.5 SG.4), or null while parts build. */
  function printMesh() {
    const a = asm(), world = ctx.place?.world;
    if (!world || a.instances.some((i) => !ctx.builds.get(i.part)?.mesh)) return null;
    const out = leaving(a);   // MW.248
    return assemblyMesh(out.a.instances.map((i) => ({ mesh: out.builds.get(i.part).mesh, matrix: world.get(i.id) })));
  }
  return { asmParamsUpdate: asmParams.update, switchState, patternPanel: patterns.panel, instSections, jointSections, rootSections, displayWorld, afterShow, pick, keydown, exportCmd, printMesh, reset, stopGizmo, state: st, bomUi, assemble, get gizmo() { return st.gizmo; } };
}

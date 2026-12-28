/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-envelope-ui.js — 0.15 MW.632: Assembly › Envelope body. The outside of an assembly (or of chosen copies) as one light body kept in the
 * assembly file, drawn over the parts, remade by Update and saved as STL, 3MF or faceted STEP. Make, Update, Show and Remove are each one
 * undo step; "Show the body on its own" only changes what is drawn. The work is asm-simplify.js, the entry asm-envelope.js.
 *
 *   createEnvelope(ctx) → { active, open(), close(), toggle(), refresh(), offer(inAssembly) }
 *   ctx = createSimplify's, plus { THREE, view, commit(label, fn), reshow() (the parts drawn again), selected() → copy id | null }
 */
import { meshUnitPref } from './export-mesh.js';   // 0.16 MW.1714: the unit of mesh files
import * as SP from './asm-simplify.js';
import * as E from './asm-envelope.js';
import { readInstances } from './asm-simplify-ui.js';
import { stlBinary, threeMf, stepFaceted } from './export.js';
import { inStepUnit } from './step-unit.js';   // MW.1740
import { fmt } from './vec.js';
import { t } from './i18n.js';
import * as PU from './part-units.js';   // 0.15 MW.745: lengths in the assembly's unit

const OVERLAY = 'asm-envelope';
const COLOR = 0x3b82f6;
const HEX = '#3B82F6';

export function createEnvelope(ctx) {
  const { el, btn, check, numInput, THREE } = ctx;
  const st = { active: false, busy: false, error: null, alone: false, run: 0, form: null, formOf: null };
  let card = null, unregister = null, drawn = '';

  const entry = () => ctx.asm()?.envelope || null;
  const shownCopies = () => (ctx.asm()?.instances || []).filter((i) => !i.hidden && !i.out);
  const wanted = (parts) => shownCopies().filter((i) => !parts || parts.includes(i.id));
  const unbuilt = () => { const a = ctx.asm(), b = ctx.builds(); return a ? shownCopies().filter((i) => !i.unloaded && b.get(i.part)?.src !== a.parts[i.part]?.part).length : 0; };
  const instancesFor = (parts) => { const ids = new Set(wanted(parts).map((i) => i.id)); return readInstances(ctx.asm(), ctx.builds(), ctx.world()).filter((i) => ids.has(i.id)); };

  /** The card's choices: taken from the body in the file whenever that changes (Make, undo, another file). */
  function form() {
    const e = entry(), key = e ? [e.detail, e.under, (e.parts || []).join()].join('|') : '';
    if (!st.form || st.formOf !== key) {
      st.formOf = key;
      st.form = e ? { detail: e.detail, under: e.under, chosen: !!e.parts, parts: new Set(e.parts || []) } : { detail: st.form?.detail || 0, under: st.form?.under || 0, chosen: false, parts: new Set() };
    }
    return st.form;
  }

  // ------------------------------------------------------------ the view

  function undraw() { if (ctx.view.overlays?.has(OVERLAY)) ctx.view.setOverlay(OVERLAY, null); drawn = ''; }

  function draw() {
    const e = ctx.asm() ? entry() : null;
    if (!e || !e.show) { if (st.alone) { st.alone = false; if (ctx.asm()) ctx.reshow(); } undraw(); return; }
    if (st.alone) ctx.view.setInstances([]);
    const key = (st.alone ? '1' : '0') + e.sig + e.idx.length + e.pos.slice(-48) + e.detail;
    if (drawn === key && ctx.view.overlays?.has(OVERLAY)) return;
    const mesh = E.meshOf(e);
    if (!mesh) { undraw(); return; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(mesh.positions), 3));
    g.setIndex(new THREE.BufferAttribute(Uint32Array.from(mesh.indices), 1));
    const body = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: COLOR, flatShading: true, roughness: 0.8, metalness: 0, side: THREE.DoubleSide,
      transparent: !st.alone, opacity: st.alone ? 1 : 0.3, depthWrite: st.alone, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    const lines = new THREE.LineSegments(new THREE.EdgesGeometry(g, 25), new THREE.LineBasicMaterial({ color: st.alone ? 0x0b2a5b : COLOR }));
    const group = new THREE.Group();
    group.add(body, lines);
    group.userData.envelope = { tris: mesh.indices.length / 3, alone: st.alone };
    ctx.view.setOverlay(OVERLAY, group);
    drawn = key;
  }

  // ------------------------------------------------------------ make

  const forget = () => { st.error = null; st.busy = false; st.run++; };

  async function make() {
    if (st.busy || !ctx.asm() || unbuilt()) return;
    const f = form(), asm = ctx.asm(), run = ++st.run;
    const parts = f.chosen ? shownCopies().filter((i) => f.parts.has(i.id)).map((i) => i.id) : null;
    const detail = f.detail > 0 ? f.detail : 0, under = f.under > 0 ? f.under : 0;
    st.error = null;
    if (parts && !parts.length) { st.error = t('asm.env.err.none_chosen'); render(); return; }
    st.busy = true; render();
    ctx.status(t('asm.env.working'), true);
    const pause = () => new Promise((r) => setTimeout(r, 30));
    await pause();
    const stop = (key, vars) => { st.busy = false; st.error = t(key, vars); ctx.status(st.error, true); render(); };
    if (run !== st.run || ctx.asm() !== asm) return;
    try {
      const instances = instancesFor(parts), sig = E.signatureOf(instances);
      const steps = SP.simplifySteps(instances, { hidden: true, smallerThan: under, hollows: true });
      let s = steps.next(), last = performance.now();
      while (!s.done) {
        if (performance.now() - last > 50) { await pause(); if (run !== st.run || ctx.asm() !== asm) return; last = performance.now(); }
        s = steps.next();
      }
      const res = s.value;
      if (!res.kept.length) { stop('asm.env.err.nothing'); return; }
      const solid = SP.joined(ctx.M(), res.kept, { hollows: true });
      if (!solid.ok) { if (solid.names.length) stop('asm.env.err.not_solid', { names: solid.names.join(', ') }); else stop('asm.env.err.failed'); return; }
      const c = SP.coarsen(solid.mesh, detail);
      if (!c.indices.length) { stop('asm.env.err.nothing_at_detail'); return; }
      // what the detail size took off the outside: the envelope is then smaller than the parts, and the card says so
      const whole = SP.boxOf([solid.mesh]).size, left = SP.boxOf([c]).size, lost = whole.map((x, k) => (x - left[k] > 1e-6 ? x - left[k] : 0));
      const next = E.makeEntry({ mesh: c, detail, under, parts, sig,
        stats: { parts: res.stats.partsAfter, before: c.trisBefore, after: c.trisAfter, pieces: c.coarsened ? piecesOf(c) : solid.pieces, used: c.cell ? 2 * Math.max(...c.cell) : 0, lostx: lost[0], losty: lost[1], lostz: lost[2] } });
      if (entry()) next.show = entry().show;
      const label = t(entry() ? 'asm.env.undo.update' : 'asm.env.undo.make');
      st.busy = false;
      ctx.commit(label, () => { asm.envelope = next; });
      draw(); render();
      ctx.status(t('asm.env.done', { before: c.trisBefore, after: c.trisAfter }));
    } catch (err) {
      console.error(err);
      stop('asm.env.err.failed');
    }
  }

  /** Separate lumps of a closed mesh (shells with a volume above zero). */
  function piecesOf(m) {
    const P = m.positions, I = m.indices, parent = new Int32Array(P.length / 3);
    for (let i = 0; i < parent.length; i++) parent[i] = i;
    const root = (v) => { while (parent[v] !== v) { parent[v] = parent[parent[v]]; v = parent[v]; } return v; };
    for (let k = 0; k < I.length; k += 3) { const a = root(I[k]); parent[root(I[k + 1])] = a; parent[root(I[k + 2])] = a; }
    const vol = new Map();
    for (let k = 0; k < I.length; k += 3) {
      const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3, r = root(I[k]);
      vol.set(r, (vol.get(r) || 0) + P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) + P[a + 1] * (P[b + 2] * P[c] - P[b] * P[c + 2]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]));
    }
    return [...vol.values()].filter((v) => v > 0).length;
  }

  // ------------------------------------------------------------ save

  function save(kind) {
    const e = entry(), mesh = e && E.meshOf(e);
    if (!mesh) return;
    const base = (ctx.asm()?.name || ctx.fileBase() || 'assembly').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_') + '-envelope';
    const list = [{ name: base, color: HEX, positions: mesh.positions, indices: mesh.indices }], file = base + '.' + (kind === 'step' ? 'step' : kind);
    if (kind === 'stl') ctx.download(stlBinary(mesh, base, { unit: meshUnitPref.get() }), file, 'model/stl');
    else if (kind === '3mf') ctx.download(threeMf(null, base, { objects: list, unit: meshUnitPref.get() }), file, 'model/3mf');
    else ctx.download(inStepUnit(stepFaceted(null, base, { solids: list }).text, ctx.asm()), file, 'model/step');
    ctx.status(t('asm.env.saved', { file }));
  }

  // ------------------------------------------------------------ the card

  function figures(e) {
    const rows = [], s = e.stats, mesh = E.meshOf(e);
    const dl = el('dl', { className: 'pc-measure-dl pc-simp-dl', dataset: { envFigures: '1' } });
    const row = (key, value, name) => dl.append(el('dt', {}, t(key)), el('dd', { dataset: { envFig: name } }, value));
    row('asm.env.fig.parts', String(s.parts), 'parts');
    row('asm.env.fig.tris', `${s.before} → ${s.after}`, 'tris');
    if (mesh) row('asm.env.fig.size', PU.say(t, 'asm.simp.mm', { v: SP.boxOf([mesh]).size.map((x) => fmt(x, 2)).join(' × ') }, { v: 'len' }), 'size');
    rows.push(dl);
    const p = (text, name) => rows.push(el('p', { className: 'pc-simp-line', dataset: { envLine: name } }, text));
    if (s.pieces > 1) p(t('asm.env.pieces', { n: s.pieces }), 'pieces'); else p(t('asm.env.one'), 'one');
    if (e.detail > 0 && s.used > e.detail * 1.001) p(PU.say(t, 'asm.env.used', { v: fmt(s.used, 2) }, { v: 'len' }), 'used');
    if (s.lostx || s.losty || s.lostz) p(PU.say(t, 'asm.env.smaller', { v: [s.lostx, s.losty, s.lostz].map((x) => fmt(x || 0, 2)).join(' × ') }, { v: 'len' }), 'smaller');
    if (e.detail > 0 && s.after > s.before) p(t('asm.env.more_tris'), 'more');
    return rows;
  }

  function render() {
    if (!st.active || !ctx.asm()) { card?.remove(); card = null; return; }
    if (!card) { card = el('div', { className: 'pc-measure pc-stk pc-simp', role: 'region', 'aria-label': t('asm.env.title'), 'data-asm-envelope': '' }); ctx.stage.append(card); }
    const top = card.scrollTop, f = form(), e = entry(), waiting = unbuilt();
    const line = (text, name, extra = {}) => el('p', { className: 'pc-simp-line', dataset: { envLine: name }, ...extra }, text);
    const length = (name, key) => {
      const i = numInput(f[name], (v) => { f[name] = v; st.error = null; }, { min: 0, max: 1e7 });
      i.dataset.envOpt = name; i.setAttribute('aria-label', t(key));
      return el('label', { className: 'pc-simp-row' }, el('span', {}, t(key)), i, el('span', {}, PU.words('mm')));
    };
    const scope = el('select', { className: 'pc-select pc-select-sm', dataset: { envOpt: 'scope' } },
      el('option', { value: 'all', selected: !f.chosen }, t('asm.env.scope.all')), el('option', { value: 'chosen', selected: f.chosen }, t('asm.env.scope.chosen')));
    scope.addEventListener('change', () => { f.chosen = scope.value === 'chosen'; if (f.chosen && !f.parts.size && ctx.selected()) f.parts.add(ctx.selected()); st.error = null; render(); });
    const kids = [el('div', { className: 'pc-measure-head' }, el('strong', {}, t('asm.env.title')), btn(t('app.btn.close'), () => close(), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { envClose: '1' } })),
      line(t('asm.env.note'), 'note')];
    const opts = [el('label', { className: 'pc-simp-row' }, el('span', {}, t('asm.env.scope')), scope)];
    if (f.chosen) opts.push(el('ul', { className: 'pc-simp-list', dataset: { envPick: '1' } }, ...shownCopies().map((i) => {
      const c = check(i.name, f.parts.has(i.id), (v) => { if (v) f.parts.add(i.id); else f.parts.delete(i.id); st.error = null; });
      c.querySelector('input').dataset.envPart = i.id;
      return el('li', {}, c);
    })));
    opts.push(length('detail', 'asm.env.detail'), length('under', 'asm.env.under'));
    kids.push(el('div', { className: 'pc-simp-opts' }, ...opts));
    if (waiting) kids.push(line(t('asm.simp.unbuilt', { n: waiting }), 'unbuilt'), el('div', { className: 'pc-actions' }, btn(t('asm.simp.build'), async () => { await ctx.rebuild(); render(); }, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { envBuild: '1' } })));
    if (shownCopies().length < ctx.asm().instances.length) kids.push(line(t('asm.env.hidden_copies', { n: ctx.asm().instances.length - shownCopies().length }), 'hidden'));
    kids.push(el('div', { className: 'pc-actions' }, btn(t(e ? 'asm.env.update' : 'asm.env.make'), () => make(), 'pc-btn btn-plot btn-xs-cc pc-btn-sm is-primary', { disabled: st.busy || !!waiting || !shownCopies().length, dataset: { envMake: '1' } })));
    if (st.busy) kids.push(line(t('asm.env.working'), 'busy', { role: 'status' }));
    if (st.error) kids.push(el('p', { className: 'pc-simp-line pc-simp-refused', role: 'alert', dataset: { envError: '1' } }, st.error));
    if (e) {
      if (!waiting && e.sig !== E.signatureOf(instancesFor(e.parts))) kids.push(line(t('asm.env.stale'), 'stale', { role: 'status' }));
      kids.push(...figures(e));
      const show = check(t('asm.env.show'), e.show, (v) => { ctx.commit(t(v ? 'asm.env.undo.show' : 'asm.env.undo.hide'), () => { ctx.asm().envelope = { ...ctx.asm().envelope, show: v }; }); draw(); render(); });
      show.querySelector('input').dataset.envOpt = 'show';
      const alone = check(t('asm.env.alone'), st.alone, (v) => { st.alone = v; if (!v) ctx.reshow(); draw(); render(); });
      alone.querySelector('input').dataset.envOpt = 'alone';
      alone.querySelector('input').disabled = !e.show;
      kids.push(el('div', { className: 'pc-simp-opts' }, show, alone),
        el('h4', { className: 'pc-asl-h' }, t('asm.env.save')),
        el('div', { className: 'pc-actions' }, ...[['stl', 'STL'], ['3mf', '3MF'], ['step', t('asm.simp.step')]].map(([k, label]) => btn(label, () => save(k), 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { envSave: k } }))),
        el('div', { className: 'pc-actions' }, btn(t('asm.env.remove'), () => { ctx.commit(t('asm.env.undo.remove'), () => { delete ctx.asm().envelope; }); draw(); render(); }, 'pc-btn btn-line btn-danger btn-xs-cc pc-btn-sm is-danger', { dataset: { envRemove: '1' } })));
    }
    card.replaceChildren(...kids);
    card.scrollTop = top;
  }

  function open() {
    if (!ctx.asm()) { ctx.status(t('asm.env.needs_asm'), true); return; }
    st.active = true; st.form = null; st.error = null; draw(); render();
  }
  function close() {
    st.active = false; forget(); card?.remove(); card = null;
    if (st.alone) { st.alone = false; if (ctx.asm()) { ctx.reshow(); draw(); } }
  }
  const toggle = () => (st.active ? close() : open());
  /** Called after the assembly is shown again (a change, undo, a file opened): the body is drawn again and the card follows. */
  function refresh() {
    if (!ctx.asm()) { if (st.active) close(); undraw(); return; }
    draw();
    if (st.active) render();
  }

  function offer(inAssembly) {
    if (inAssembly && !unregister && window.ccPalette?.register) unregister = window.ccPalette.register([{ id: 'partcraft-asm-envelope', label: t('asm.env.title'), group: t('asm.simp.group'), keywords: t('asm.env.keywords'), run: () => open() }]);
    else if (!inAssembly) { if (unregister) { try { unregister(); } catch { /* the palette went away */ } unregister = null; } if (st.active) close(); st.alone = false; undraw(); }
  }

  return { get active() { return st.active; }, open, close, toggle, refresh, offer };
}

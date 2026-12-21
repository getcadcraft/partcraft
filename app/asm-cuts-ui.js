/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-cuts-ui.js — MW.782: Assembly › Assembly cut. Click a flat face, set the centre, shape and depth, tick the copies; the cut is
 * kept in the assembly (asm.cuts) and listed under the assembly with Edit and Delete. Geometry: asm-cuts.js.
 *
 *   createAsmCuts(ctx) → { active, start(), stop(), pick(hit) → taken?, panel() → { head, nodes } | null, rootNodes(), instNodes(inst),
 *       run() (the cut copies of the assembly as it stands, kept for ST.asmCut), buildOf(inst, build), meshFor(inst, mesh),
 *       split(asm, builds, world, faceBuilds?) → { a, builds, n } (for exports: each cut copy as a part of its own) }
 */
import { t } from './i18n.js';
import * as V from './vec.js';
import * as PU from './part-units.js';
import * as A from './assembly.js';
import * as C from './asm-cuts.js';
import { cutSizes, MAX_CUTS } from './asm-cuts-read.js';
import { dropCutFromMounts } from './asm-mount-read.js';   // MW.1082
import { THREE } from './view3d.js';
import { el } from './ui-util.js';

const OVERLAY = 'asm-cut';

export function createAsmCuts(ctx) {
  const { ST, btn, field, numInput, selectInput, check, msg, status, commitAsm, instById, mateFromHit } = ctx;
  let mode = null;   // { asm, draft | null }
  let cutter = null;
  const run = () => (cutter ||= ST.M ? C.createCutter(ST.M) : null);
  const asm = () => ST.asm;
  const redraw = () => { ctx.renderAll(); ctx.highlightAsm(); };
  const live = () => { if (mode && (ST.mode !== 'assembly' || mode.asm !== ST.asm)) { mode = null; preview(); } return mode; };

  /** The face's own frame in the part's axes (origin: the part's origin put on the face), or null. */
  function faceFrame(face) {
    const inst = instById(face.inst), build = inst && ST.asmBuilds.get(inst.part);
    if (!build?.mesh) return null;
    try {
      const m = A.mateFrame({ inst: inst.id, plane: face.plane }, build, asm().parts[inst.part].part);
      return { x: [m[0], m[1], m[2]], y: [m[4], m[5], m[6]], n: [m[8], m[9], m[10]], o: [m[12], m[13], m[14]] };
    } catch { return null; }
  }
  const atOf = (d) => { const f = faceFrame(d.face); return f ? V.add(f.o, V.add(V.mul(f.x, d.u), V.mul(f.y, d.v))) : null; };

  /** The draft as a cut record (null while its numbers cannot make one). */
  function cutOf(d) {
    const sizes = cutSizes({ shape: d.shape, d: d.d, length: d.length, width: d.width, angle: d.angle, depth: d.through ? null : d.depth });
    const at = atOf(d);
    return sizes && at ? { id: d.id || 'c0', name: d.name, face: d.face, at, ...sizes, parts: [...d.parts] } : null;
  }

  /** The copies the tool takes material from. */
  function met(cut) {
    const out = [], world = ST.asmPlace.world;
    let F;
    try { F = C.cutFrame(asm(), ST.asmBuilds, world, cut); } catch { return out; }
    const reach = C.reachOf(asm(), ST.asmBuilds, world, [F[12], F[13], F[14]]);
    for (const i of asm().instances) {
      const mesh = ST.asmBuilds.get(i.part)?.mesh, W = world.get(i.id);
      if (!mesh?.indices?.length || !W || i.unloaded) continue;
      try { if (C.meets(ST.M, mesh, { cut, matrix: V.matMul(A.rigidInverse(W), F) }, reach)) out.push(i.id); } catch { /* not closed: not a default; ticking it says why */ }
    }
    return out;
  }

  // ------------------------------------------------------------ the view
  function preview() {
    const d = mode?.draft, cut = d && cutOf(d);
    if (!cut || !ST.M) { if (ST.view.overlays?.has(OVERLAY)) ST.view.setOverlay(OVERLAY, null); return; }
    const live_ = [], keep = (x) => { live_.push(x); return x; };
    try {
      const F = C.cutFrame(asm(), ST.asmBuilds, ST.asmPlace.world, cut);
      const reach = C.reachOf(asm(), ST.asmBuilds, ST.asmPlace.world, [F[12], F[13], F[14]]);
      const gm = keep(C.toolSolid(ST.M, cut, reach, keep).transform(F)).getMesh();
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(gm.vertProperties), gm.numProp));
      g.setIndex(new THREE.BufferAttribute(Uint32Array.from(gm.triVerts), 1));
      const group = new THREE.Group();
      group.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xd9480f, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide })),
        new THREE.LineSegments(new THREE.EdgesGeometry(g, 25), new THREE.LineBasicMaterial({ color: 0xd9480f, depthTest: false })));
      ST.view.setOverlay(OVERLAY, group);
    } catch { ST.view.setOverlay(OVERLAY, null); } finally { for (const x of live_) x.delete(); }
  }

  // ------------------------------------------------------------ the tool
  function start() {
    if (live()) { stop(); return; }
    if (!ST.M) { status(t('mw782.err_no_kernel'), true); return; }
    if ((asm().cuts?.length || 0) >= MAX_CUTS) { status(t('mw782.err_many', { n: MAX_CUTS }), true); return; }
    mode = { asm: ST.asm, draft: null };
    ST.jointPick = null; ST.asmSel = null;
    redraw(); ctx.updateTools();
    status(t('mw782.pick'), true);
  }
  function stop() {
    if (!mode) return false;
    mode = null; preview(); redraw(); ctx.updateTools();
    return true;
  }
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !live() || document.querySelector('.pc-dialog')) return;
    e.preventDefault(); e.stopPropagation(); stop();
  }, true);

  function freshName() {
    const used = new Set((asm().cuts || []).map((c) => c.name));
    let n = 1;
    while (used.has(t('mw782.name', { n }))) n++;
    return t('mw782.name', { n });
  }

  function pick(h) {
    if (!live()) return false;
    if (!h || h.kind !== 'face' || !h.inst) { status(t('mw782.pick'), true); return true; }
    const end = mateFromHit(h);
    const f = end && faceFrame(end);
    if (!f) { status(t('mw782.err_curved'), true); return true; }
    const w = V.sub(h.point, f.o), u = Math.round(V.dot(w, f.x) * 100) / 100, v = Math.round(V.dot(w, f.y) * 100) / 100;
    const d = mode.draft || { id: null, name: freshName(), shape: 'round', d: 6, length: 20, width: 6, angle: 0, through: true, depth: 5, auto: true, parts: new Set() };
    Object.assign(d, { face: end, u, v });
    mode.draft = d;
    redraw();
    status(t('mw782.picked', { name: instById(end.inst).name }), true);
    return true;
  }

  function edit(id) {
    const c = asm().cuts?.find((x) => x.id === id);
    if (!c) return;
    const f = faceFrame(c.face);
    if (!f) { status(t('mw782.problem.face', { cut: c.name, name: instById(c.face.inst)?.name || '' }), true); return; }
    const w = V.sub(c.at, f.o), clean = (x) => Math.round(x * 1e9) / 1e9;
    mode = { asm: ST.asm, draft: { id: c.id, name: c.name, face: c.face, u: clean(V.dot(w, f.x)), v: clean(V.dot(w, f.y)), shape: c.shape, d: c.d ?? 6, length: c.length ?? 20, width: c.width ?? 6, angle: c.angle ?? 0, through: c.depth === null, depth: c.depth ?? 5, auto: false, parts: new Set(c.parts) } };
    ST.jointPick = null; ST.asmSel = null;
    redraw(); ctx.updateTools();
  }

  const problemText = (p, list = asm().cuts) => t('mw782.problem.' + p.code, { cut: list?.find((c) => c.id === p.cut)?.name || p.cut, name: instById(p.inst)?.name || p.inst });

  function apply() {
    const d = mode?.draft;
    if (!d) return;
    const cut = cutOf(d);
    if (!cut) { status(t(d.shape === 'slot' && d.length < d.width ? 'mw782.err_slot' : 'mw782.err_numbers'), true); return; }
    if (!cut.parts.length) { status(t('mw782.err_none'), true); return; }
    // tried first: a cut that would leave a copy not closed (or gone) is refused and the copy named
    const list = d.id ? asm().cuts.map((c) => (c.id === d.id ? cut : c)) : [...(asm().cuts || []), cut];
    const bad = run()({ ...asm(), cuts: list }, ST.asmBuilds, ST.asmPlace.world).problems.find((p) => p.cut === cut.id);
    if (bad) { status(problemText(bad, list), true); return; }
    const id = d.id;
    mode = null; preview();
    commitAsm(t(id ? 'mw782.undo.edit' : 'mw782.undo.add'), () => {
      if (id) asm().cuts = asm().cuts.map((c) => (c.id === id ? cut : c));
      else (asm().cuts ||= []).push({ ...cut, id: 'c' + asm().seq++ });
    });
    ctx.updateTools();
    status(t('mw782.done', { name: cut.name, n: cut.parts.length }), true);
  }

  function remove(id) {
    const c = asm().cuts?.find((x) => x.id === id);
    if (!c) return;
    commitAsm(t('mw782.undo.delete'), () => { asm().cuts = asm().cuts.filter((x) => x.id !== id); if (!asm().cuts.length) delete asm().cuts; dropCutFromMounts(asm(), id); });
    status(t('mw782.deleted', { name: c.name }));
  }

  function panel() {
    if (!live()) return null;
    const d = mode.draft;
    if (!d) return { head: t('mw782.title'), nodes: [msg(t('mw782.pick')), el('p', { className: 'pc-note' }, t('mw782.note')), el('div', { className: 'pc-actions' }, btn(t('app.btn.cancel'), stop, 'pc-btn btn-line btn-xs-cc', { dataset: { cutCancel: '' } }))] };
    if (!instById(d.face.inst)) { mode = null; preview(); return null; }
    if (d.auto) { const c = cutOf(d); d.parts = new Set(c ? met(c) : []); }
    preview();
    const set = (fn) => { fn(); redraw(); };
    const num = (key, value, apply_, opts) => { const i = numInput(value, (v) => set(() => apply_(v)), opts); i.dataset.cutNum = key; return i; };
    const length = { kind: 'length' }, positive = { kind: 'length', min: 0.001, max: 1e6 };
    const shape = selectInput(C_SHAPES.map((s) => [s, t('mw782.shape.' + s)]), d.shape, (v) => set(() => { d.shape = v; }));
    shape.dataset.cutShape = '';
    const through = check(t('mw782.through'), d.through, (v) => set(() => { d.through = v; }));
    through.dataset.cutThrough = '';
    const grid = [
      ...field(t('mw782.x'), num('u', d.u, (v) => { d.u = v; }, length)),
      ...field(t('mw782.y'), num('v', d.v, (v) => { d.v = v; }, length)),
      ...field(t('mw782.shape'), shape),
      ...(d.shape === 'round' ? field(t('mw782.diameter'), num('d', d.d, (v) => { d.d = v; }, positive))
        : [...field(t('mw782.length'), num('length', d.length, (v) => { d.length = v; }, positive)), ...field(t('mw782.width'), num('width', d.width, (v) => { d.width = v; }, positive)), ...field(t('mw782.angle'), num('angle', d.angle, (v) => { d.angle = v; }, { kind: 'angle' }))]),
      el('span', { className: 'span' }, through),
      ...(d.through ? [] : field(t('mw782.depth'), num('depth', d.depth, (v) => { d.depth = v; }, positive))),
    ];
    const boxes = asm().instances.map((i) => {
      const c = check(i.name, d.parts.has(i.id), (v) => set(() => { d.auto = false; if (v) d.parts.add(i.id); else d.parts.delete(i.id); }));
      c.querySelector('input').dataset.cutPart = i.id;
      return el('li', {}, c);
    });
    return { head: d.id ? d.name : t('mw782.title'), nodes: [
      el('p', { className: 'pc-note' }, t('mw782.on', { name: instById(d.face.inst).name })),
      el('div', { className: 'pc-props', dataset: { cutForm: '' } }, ...grid),
      el('p', { className: 'pc-props-sub' }, t('mw782.copies')),
      el('ul', { className: 'pc-list', dataset: { cutCopies: '' } }, ...boxes),
      d.auto ? null : el('button', { type: 'button', className: 'pc-linkbtn', dataset: { cutAuto: '' }, onclick: () => set(() => { d.auto = true; }) }, t('mw782.auto')),
      el('p', { className: 'pc-note' }, t('mw782.note')),
      el('div', { className: 'pc-actions' },
        btn(t(d.id ? 'mw782.apply' : 'mw782.make'), apply, 'pc-btn btn-plot btn-xs-cc is-primary', { dataset: { cutApply: '' } }),
        btn(t('app.btn.cancel'), stop, 'pc-btn btn-line btn-xs-cc', { dataset: { cutCancel: '' } })),
    ].filter(Boolean) };
  }

  const len = (v) => PU.measureWords(v, 1, String);
  const sizeWords = (c) => (c.shape === 'round' ? t('mw782.say.round', { d: len(c.d) }) : t('mw782.say.' + c.shape, { l: len(c.length), w: len(c.width) }))
    + ' · ' + (c.depth === null ? t('mw782.say.through') : t('mw782.say.depth', { d: len(c.depth) }));

  /** Under the assembly's own panel: the cuts, each with Edit and Delete, and what could not be cut. */
  function rootNodes() {
    const cuts = asm().cuts || [];
    if (!cuts.length) return [];
    return [el('div', { className: 'pc-block', dataset: { cutList: '' } }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('mw782.list')),
      el('ul', { className: 'pc-list' }, ...cuts.map((c) => el('li', { dataset: { cutRow: c.id } },
        el('span', { className: 'grow', style: 'white-space:normal' }, c.name + ': ' + sizeWords(c) + ' · ' + t('mw782.say.copies', { n: c.parts.length })),
        el('button', { type: 'button', className: 'pc-linkbtn', dataset: { cutEdit: c.id }, onclick: () => edit(c.id) }, t('mw782.edit')),
        el('button', { type: 'button', className: 'pc-linkbtn', dataset: { cutDelete: c.id }, onclick: () => remove(c.id) }, t('mw782.delete'))))),
      ...(ST.asmCut?.problems || []).map((p) => msg(problemText(p), 'is-error')))];
  }

  /** A copy's panel: the cuts made in it. */
  function instNodes(inst) {
    const mine = (asm().cuts || []).filter((c) => c.parts.includes(inst.id));
    return mine.length ? [el('p', { className: 'pc-note', dataset: { cutOfCopy: inst.id } }, t('mw782.copy_has', { names: mine.map((c) => c.name).join(', ') }))] : [];
  }

  const meshFor = (inst, mesh) => (asm()?.cuts?.length && run() ? run().meshFor(inst, mesh, asm(), ST.asmBuilds, ST.asmPlace.world) : mesh);

  function split(a, builds, world, faces = ST.asmBuilds) {   // faces: the parts' own builds, where the cut faces are read
    if (!a.cuts?.length || !run()) return { a, builds, n: 0 };
    const out = new Map(builds), parts = {}, instances = [];
    let n = 0;
    for (const i of a.instances) {
      const base = builds.get(i.part), mesh = base?.mesh && run().meshFor(i, base.mesh, a, faces, world);
      if (!mesh || mesh === base.mesh) { parts[i.part] = a.parts[i.part]; instances.push(i); continue; }
      const pid = i.part + '-cut-' + i.id;
      parts[pid] = { ...a.parts[i.part], name: t('mw782.cut_copy', { part: a.parts[i.part].name, name: i.name }) };
      out.set(pid, { ...base, mesh, cut: true, faceBody: undefined });
      instances.push({ ...i, part: pid });
      n++;
    }
    return n ? { a: { ...a, parts, instances }, builds: out, n } : { a, builds, n };
  }

  return {
    get active() { return !!live(); },
    start, stop, pick, panel, rootNodes, instNodes, meshFor, split,
    run: () => (ST.asm?.cuts?.length && run() ? run()(ST.asm, ST.asmBuilds, ST.asmPlace.world) : null),
    runWith: (a, b, w) => (run() ? run()(a, b, w) : null),   // MW.1082: the cut copies of an assembly not yet kept
    buildOf: (inst, build) => ST.asmCut?.builds.get(inst.id) || build,
  };
}

const C_SHAPES = ['round', 'slot', 'rect'];

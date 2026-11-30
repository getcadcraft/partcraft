/* SPDX-License-Identifier: Apache-2.0 */
/**
 * fasten-ui.js — the assembly panel's parts for 0.12 ORS4.16 (UI module): the Fasten tool (pick a hole, the window, placing), and
 * parts that remember how they mate (the part's and the joint's blocks, "click where it goes", snapping after a drag by hand or
 * when a part file is dropped on the view). The logic is in fastener-stack.js and mate-rules.js.
 */
import { t } from './i18n.js';
import * as A from './assembly.js';
import * as V from './vec.js';
import * as P from './part.js';
import * as F from './fastener-stack.js';
import * as MR from './mate-rules.js';
import { nominalLengths } from './shapes/parts.js';
import { isAssemblyText } from './asm-sub-ui.js';
import { el } from './ui-util.js';

const MAX_SEARCH = 2000;   // a mate's places are looked for in the panel only up to this many placed parts

export function createFasten(ctx) {
  const { ST, ui, btn, field, numInput, selectInput, check, msg, ask, status, commitAsm, instById, jointById } = ctx;
  let mode = null;   // { kind: 'fasten' | 'place', inst?, asm }
  const kept = {};   // the window's choices for the next hole (this visit only)
  const asm = () => ST.asm;
  const live = () => { if (mode && (ST.mode !== 'assembly' || mode.asm !== ST.asm || (mode.inst && !instById(mode.inst)))) mode = null; return mode; };
  const mm = (v) => V.fmt(v, 3);
  const world = () => ST.asmPlace?.world;
  const ready = () => !!world() && asm().instances.every((i) => ST.asmBuilds.get(i.part)?.mesh && world().get(i.id));
  const redraw = () => { ctx.renderAll(); ctx.highlightAsm(); };

  function cancel(say = null) {
    if (!mode) return false;
    mode = null; redraw();
    if (say) status(say);
    return true;
  }
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !live() || document.querySelector('.pc-dialog')) return;
    e.preventDefault(); e.stopPropagation();
    cancel(mode.kind === 'place' ? t('asm.mate.left', { name: instById(mode.inst).name }) : null);
  }, true);

  function start() {
    if (ST.mode !== 'assembly') return;
    if (live()?.kind === 'fasten') { cancel(); return; }
    mode = { kind: 'fasten', asm: ST.asm };
    ST.jointPick = null; ST.asmSel = null;
    redraw();
    status(t('asm.fasten.pick'), true);
  }

  /** The panel while a click is waited for, or null. */
  function panel() {
    if (!live()) return null;
    if (mode.kind === 'fasten') return { head: t('asm.fasten.head'), nodes: [msg(t('asm.fasten.pick')), el('p', { className: 'pc-note' }, t('asm.fasten.pick_note')), el('div', { className: 'pc-block pc-actions' }, btn(t('asm.fasten.cancel'), () => cancel(), 'pc-btn', { dataset: { fastenStop: '' } }))] };
    return { head: t('asm.mate.head'), nodes: [msg(t('asm.mate.placing', { name: instById(mode.inst).name })), el('div', { className: 'pc-block pc-actions' }, btn(t('asm.fasten.cancel'), () => cancel(t('asm.mate.left', { name: instById(mode?.inst)?.name || '' })), 'pc-btn', { dataset: { fastenStop: '' } }))] };
  }

  /** A click in the view. → true when this tool took it. */
  function pick(h) {
    if (!live()) return false;
    if (mode.kind === 'fasten') {
      if (!h || h.kind !== 'face' || !h.inst) { status(t('asm.fasten.err.pick'), true); return true; }
      if (!ready()) { status(t('asm.fasten.building'), true); return true; }
      const cam = ST.view.camera.position, to = ST.view.controls.target;
      const hole = F.holeAt(asm(), ST.asmBuilds, world(), { inst: h.inst, point: h.point, normal: h.normal, face: h.face, toward: V.add(h.worldPoint, [cam.x - to.x, cam.y - to.y, cam.z - to.z]) });
      if (hole.error) { status(t(hole.error), true); return true; }
      mode = null; redraw();
      fastenDialog(hole);
      return true;
    }
    const moving = instById(mode.inst);
    if (!h || !h.inst || h.inst === moving.id) { cancel(t('asm.mate.left', { name: moving.name })); return true; }
    if (!ready()) { status(t('asm.fasten.building'), true); return true; }
    const target = MR.nearest(MR.targetsFor(asm(), ST.asmBuilds, world(), moving.id), h.worldPoint, { inst: h.inst });
    if (!target) { status(t('asm.mate.no_place_on', { name: moving.name }), true); return true; }
    mode = null;
    snap(moving.id, target);
    return true;
  }

  // ---------------------------------------------------------------- the Fasten window
  async function fastenDialog(hole0) {
    const d = { ...F.DEFAULTS, ...kept, size: null, length: null, flip: false };
    const body = el('div', { dataset: { fastenDialog: '' } });
    let plan = null;
    const holeNow = () => (d.flip ? { ...hole0, n: V.mul(hole0.n, -1), s: -hole0.s } : hole0);
    const draw = () => {
      const S = F.SERIES[d.series];
      if (!S.screws.includes(d.screw)) d.screw = S.screws[0];
      plan = F.planStack(asm(), ST.asmBuilds, world(), holeNow(), d);
      const sel = (label, value, options, attr, set) => { const s = selectInput(options, value, (v) => { set(v); draw(); }); s.dataset[attr] = ''; return field(label, s); };
      const box = (label, key, attr, disabled = false) => { const c = check(label, !!d[key] && !disabled, (v) => { d[key] = v; draw(); }); c.dataset[attr] = ''; if (disabled) c.querySelector('input').disabled = true; return c; };
      // drawn a moment later: redrawing inside the input's own change handler would remove it while the browser is still using it
      const num = (label, key, attr) => { const i = numInput(d[key], (v) => { d[key] = v; setTimeout(draw, 0); }, { min: 0 }); i.dataset[attr] = ''; return field(label, i); };
      const sizes = plan.sizes.map((z) => [z.size, z.fits ? z.label : t('asm.fasten.size_fits_not', { size: z.label })]);
      const lengths = nominalLengths(d.screw).map((l) => [String(l), t('asm.fasten.length_mm', { mm: mm(l) })]);
      const grid = el('div', { className: 'pc-props' },
        ...sel(t('asm.fasten.series'), d.series, Object.keys(F.SERIES).map((k) => [k, t('asm.fasten.series.' + k)]), 'fastenSeries', (v) => { d.series = v; d.size = null; d.length = null; }),
        ...sel(t('asm.fasten.screw'), d.screw, S.screws.map((k) => [k, t('asm.fasten.screw.' + k)]), 'fastenScrew', (v) => { d.screw = v; d.length = null; }),
        ...sel(t('asm.fasten.size'), d.size || '', [['', plan.auto ? t('asm.fasten.size_auto', { size: plan.sizes.find((z) => z.size === plan.auto).label }) : t('asm.fasten.size_none')], ...sizes], 'fastenSize', (v) => { d.size = v || null; d.length = null; }),
        ...sel(t('asm.fasten.length'), d.length === null ? '' : String(d.length), [['', t('asm.fasten.length_auto')], ...lengths], 'fastenLength', (v) => { d.length = v ? Number(v) : null; }),
        box(t('asm.fasten.head_washer'), 'headWasher', 'fastenHeadWasher', !S.washer),
        box(t('asm.fasten.nut_washer'), 'nutWasher', 'fastenNutWasher', !S.washer || !!plan.tapped),
        ...(plan.tapped ? num(t('asm.fasten.engage'), 'engage', 'fastenEngage') : num(t('asm.fasten.past'), 'past', 'fastenPast')),
        box(t('asm.fasten.flip'), 'flip', 'fastenFlip'),
        el('p', { className: 'span pc-note' }, t('asm.fasten.defaults_note')));
      const layers = plan.layers.length ? [el('p', { className: 'pc-props-sub' }, t('asm.fasten.layers')),
        el('ul', { className: 'pc-list', dataset: { fastenLayers: '' } }, ...plan.layers.map((l) => el('li', {}, l.tapped ? t('asm.fasten.layer_tapped', { name: l.name }) : t('asm.fasten.layer', { name: l.name, mm: mm(l.top - l.bottom) })))),
        el('p', { className: 'pc-note', dataset: { fastenGrip: String(plan.grip) } }, t('asm.fasten.grip', { mm: mm(plan.grip || 0) }))] : [];
      const items = plan.ok ? [el('p', { className: 'pc-props-sub' }, t('asm.fasten.parts')), el('ul', { className: 'pc-list', dataset: { fastenItems: '' } }, ...plan.items.map((i) => el('li', { dataset: { fastenItem: i.role } }, i.name)))] : [];
      body.replaceChildren(grid, ...layers, ...items,
        ...plan.blocks.map((b) => { const m = msg(t(b.key, b.vars), 'is-error'); m.dataset.fastenBlock = b.key; return m; }),
        ...plan.notes.map((n) => el('p', { className: 'pc-note', dataset: { fastenNote: n.key } }, t(n.key, n.vars))));
      const okBtn = body.closest('.pc-dialog')?.querySelector('button[data-key="ok"]');
      if (okBtn) okBtn.disabled = !plan.ok;
    };
    draw();
    const asked = ask({ title: t('asm.fasten.title'), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn'], ['ok', t('asm.fasten.add'), 'pc-btn is-primary']] });
    body.closest('.pc-dialog').querySelector('button[data-key="ok"]').disabled = !plan.ok;
    const owner = ST.asm;
    if (await asked !== 'ok' || !plan.ok || ST.asm !== owner) return;
    for (const k of ['series', 'screw', 'headWasher', 'nutWasher', 'past', 'engage']) kept[k] = d[k];
    const made = commitAsm(t('asm.fasten.undo'), () => F.placeStack(asm(), ST.asmBuilds, world(), plan));
    ST.asmSel = { kind: 'inst', id: made.instances.find((i) => asm().parts[i.part].part.stdPart.length)?.id || made.instances[0].id };
    redraw();
    status(t('asm.fasten.done', { list: plan.items.map((i) => i.name).join(', ') }), true);
  }

  // ---------------------------------------------------------------- parts that remember how they mate
  const ruleOf = (id) => { const i = instById(id); return i ? asm().parts[i.part].part.mate || null : null; };
  const canMove = (id) => { const i = instById(id); return !!i && i !== asm().instances[0] && !i.sub && !asm().joints.some((j) => j.a.inst === id || j.b.inst === id) && A.freeIds(asm()).has(id); };

  function snap(id, target, label = t('asm.mate.undo.snap'), before = null, w = null) {
    let j;
    try {
      // tried on a copy first, so a refusal makes no undo step
      const trial = JSON.parse(JSON.stringify(asm()));
      before?.(trial);
      MR.snapTo(trial, ST.asmBuilds, w || world(), id, target);
      j = commitAsm(label, () => { before?.(asm()); return MR.snapTo(asm(), ST.asmBuilds, w || world(), id, target); });
    } catch (e) { status(e.message, true); redraw(); return false; }
    ST.asmSel = { kind: 'inst', id };
    redraw();
    status(t('asm.mate.snapped', { name: instById(id).name, target: target.name, d: mm(target.diameter), joint: j.name }), true);
    return true;
  }

  /** "Click where it goes" for a part that has a rule and is free to move. → true when it started. */
  async function startPlace(id) {
    const owner = ST.asm;
    await ctx.asmBuilt();
    if (ST.asm !== owner || !ruleOf(id) || !canMove(id) || !ready() || !MR.targetsFor(asm(), ST.asmBuilds, world(), id).some((q) => !q.taken)) return false;
    mode = { kind: 'place', inst: id, asm: ST.asm };
    ST.jointPick = null; ST.asmSel = null;
    redraw();
    status(t('asm.mate.placing', { name: instById(id).name }), true);
    return true;
  }

  /** A part let go after a drag by hand to `place`: snapped (one undo step with the move) when its place is within reach. */
  function snapDrop(id, place) {
    if (!ruleOf(id) || !canMove(id) || !ready()) return false;
    const w = new Map(world()); w.set(id, place);
    const seat = MR.ownSeat(asm(), ST.asmBuilds, w, id);
    if (!seat) return false;
    const target = MR.nearest(MR.targetsFor(asm(), ST.asmBuilds, w, id), seat.point, { within: MR.snapReach(ST.asmBuilds.get(instById(id).part)) });
    if (!target) return false;
    return snap(id, target, t('asm.mate.undo.snap'), (a) => A.moveInstance(a, id, place), w);
  }

  /** A part file dropped on the view while an assembly is open: when it remembers how it mates and lands on a part with a place
   *  for it, it comes in and snaps there. → true when handled (else the file opens as it always did). */
  async function dropFile(file, e) {
    if (ST.mode !== 'assembly' || !/\.json$/i.test(file.name) || file.size > 50 * 1024 * 1024 || !ready()) return false;
    const x = e.clientX, y = e.clientY;
    const text = await file.text();
    if (isAssemblyText(text)) return false;
    let part;
    try { part = P.readPart(text); } catch { return false; }
    if (!part.mate) return false;
    const hit = ST.view.pickAt(x, y, { planes: false, edges: false });
    if (!hit?.inst) return false;
    const r = await ctx.buildPart(part);
    if (!r.mesh) return false;
    const owner = ST.asm, json = P.toJSON(part);
    const pid = Object.keys(asm().parts).find((k) => P.toJSON(P.readPart(asm().parts[k].part)) === json) || null;
    const put = (a) => {
      const inst = A.insertPart(a, pid ? null : part, { pid, place: V.translation(hit.worldPoint) });
      return inst;
    };
    const tryIt = (a, builds) => {
      const inst = put(a);
      const b = new Map(builds);
      if (!b.has(inst.part)) b.set(inst.part, r);
      const w = new Map(world()); w.set(inst.id, inst.place);
      return { inst, builds: b, w, target: MR.nearest(MR.targetsFor(a, b, w, inst.id), hit.worldPoint, { inst: hit.inst }) };
    };
    const trial = tryIt(JSON.parse(JSON.stringify(asm())), ST.asmBuilds);
    if (!trial.target) { status(t('asm.mate.no_place_on', { name: part.name }), true); return true; }
    if (ST.asm !== owner) return true;
    const made = commitAsm(t('asm.mate.undo.insert'), () => {
      const q = tryIt(asm(), ST.asmBuilds);
      if (!pid) { r.src = asm().parts[q.inst.part].part; ST.asmBuilds.set(q.inst.part, r); }
      const j = MR.snapTo(asm(), ST.asmBuilds, q.w, q.inst.id, q.target);
      return { inst: q.inst, j, target: q.target };
    });
    ST.asmSel = { kind: 'inst', id: made.inst.id };
    redraw();
    status(t('asm.mate.snapped', { name: made.inst.name, target: made.target.name, d: mm(made.target.diameter), joint: made.j.name }), true);
    return true;
  }

  const ruleWords = (rule) => [t('asm.mate.rule.' + rule.into, { min: mm(rule.dmin), max: mm(rule.dmax) }), rule.thread ? t('asm.mate.rule.thread', { d: mm(rule.thread) }) : ''].filter(Boolean).join(' ');

  /** In a placed part's panel. */
  function instSections(i) {
    const rule = asm().parts[i.part].part.mate;
    if (!rule) return [];
    const pid = i.part;
    const nodes = [el('span', { className: 'pc-props-sub' }, t('asm.mate.head')), el('p', { className: 'pc-note', dataset: { mateRule: rule.into } }, ruleWords(rule))];
    const range = (label, key, attr) => {
      const input = numInput(rule[key], (v) => {
        const next = { ...rule, [key]: v };
        if (!(next.dmin > 0) || next.dmax < next.dmin) { status(t('asm.mate.bad_range')); ctx.renderAll(); return; }
        commitAsm(t('asm.mate.undo.range'), () => { asm().parts[pid].part = { ...asm().parts[pid].part, mate: next }; });
      }, { min: 0.001 });
      input.dataset[attr] = '';
      return field(label, input);
    };
    nodes.push(el('div', { className: 'pc-props' }, ...range(t('asm.mate.min'), 'dmin', 'mateMin'), ...range(t('asm.mate.max'), 'dmax', 'mateMax')));
    const free = canMove(i.id);
    let places = [];
    if (free && ready() && asm().instances.length <= MAX_SEARCH) places = MR.targetsFor(asm(), ST.asmBuilds, world(), i.id).filter((q) => !q.taken);
    const words = !free ? (asm().joints.some((j) => j.a.inst === i.id || j.b.inst === i.id) ? t('asm.mate.joined_note') : '') : places.length ? t('asm.mate.places', { n: places.length }) : t('asm.mate.none_here');
    if (words) nodes.push(el('p', { className: 'pc-note', dataset: { matePlaces: String(places.length) } }, words));
    nodes.push(el('div', { className: 'pc-actions' },
      btn(t('asm.mate.snap'), () => { const seat = MR.ownSeat(asm(), ST.asmBuilds, world(), i.id); const q = MR.nearest(places, seat ? seat.point : [0, 0, 0]); if (q) snap(i.id, q); }, 'pc-btn', { disabled: !places.length, dataset: { mateSnap: '' } }),
      btn(t('asm.mate.click'), () => startPlace(i.id), 'pc-btn', { disabled: !places.length, dataset: { mateClick: '' } }),
      btn(t('asm.mate.forget'), () => { commitAsm(t('asm.mate.undo.forget'), () => { const { mate, ...rest } = asm().parts[pid].part; asm().parts[pid].part = rest; }); }, 'pc-linkbtn', { dataset: { mateForget: '' } })));
    return [el('div', { className: 'pc-block', dataset: { mateBlock: '' } }, ...nodes)];
  }

  /** In a joint's panel: remember this joint on one of its parts. */
  function jointSections(j) {
    if (j.sub || !['rigid', 'revolute', 'cylindrical'].includes(j.type)) return [];
    const remember = (side) => {
      const inst = instById(j[side].inst);
      let rule;
      try { rule = MR.ruleFromJoint(asm(), ST.asmBuilds, world(), jointById(j.id), side); } catch (e) { status(e.message, true); return; }
      commitAsm(t('asm.mate.undo.remember'), () => { asm().parts[inst.part].part = { ...asm().parts[inst.part].part, mate: rule }; });
      status(t('asm.mate.remembered', { name: asm().parts[inst.part].name }), true);
    };
    return [el('div', { className: 'pc-block', dataset: { mateRemember: '' } }, el('p', { className: 'pc-note' }, t('asm.mate.remember_note')),
      el('div', { className: 'pc-actions' }, ...['b', 'a'].map((side) => btn(t('asm.mate.remember', { name: instById(j[side].inst).name }), () => remember(side), 'pc-btn', { disabled: !ready(), dataset: { mateRememberSide: side } }))))];
  }

  return { start, cancel, pick, panel, startPlace, snapDrop, dropFile, instSections, jointSections, get mode() { return live(); } };
}

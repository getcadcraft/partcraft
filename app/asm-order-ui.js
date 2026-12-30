/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-order-ui.js — Assemble, beside the exploded views (0.16 MW.1588): the build order as a list, the walk-through in the
 * view, and the person's changes to the order. The walk-through only changes what is drawn (which parts, where, what color);
 * nothing of the assembly moves, so leaving it shows the assembly as it was.
 *
 *   createAssemble(ctx) → { section(), active(), hides(id), tint(id), displayWorld(world), keydown(ev), reset() }
 */
import * as O from './asm-order.js';
import * as M from './asm-order-manual.js';
import * as V from './vec.js';
import { howSteps, HOW_CHOICES } from './asm-order-how.js';
import { howWords as H } from './asm-order-how-words.js';
import { orderWords as W } from './asm-order-words.js';

const PLAY_MS = 1600;

export function createAssemble(ctx) {
  const { el, btn, field } = ctx;
  const asm = () => ctx.asm;
  let walk = null;   // { i (frame), t, raf }
  let cache = null;
  let dragFrom = null;

  function order() {
    const a = asm(), world = ctx.place?.world;
    if (!a || !world) return null;
    if (a.instances.some((i) => !ctx.builds.get(i.part)?.mesh)) return cache?.asm === a ? cache : null;
    const key = JSON.stringify([a.instances.map((i) => [i.id, i.part, i.sub || '', i.name, i.hs || '', i.out ? 1 : 0, world.get(i.id)]), a.joints, a.holeSets || 0, a.subs?.map((g) => [g.id, g.name, g.parent]) || 0, a.order || 0, Object.values(a.parts).map((p) => [p.name, p.number || '', p.fastener?.kind || ''])]);
    if (cache && cache.key === key && cache.asm === a && cache.builds === ctx.builds) return cache;
    const fresh = O.buildOrder(a, ctx.builds, { world, M: ctx.M?.() });
    const kept = a.order?.edited ? O.reconcile(a.order, fresh, a) : null;
    const steps = kept ? kept.steps : fresh.steps;
    cache = { key, asm: a, builds: ctx.builds, steps, frames: O.frames(steps), how: howSteps(a, ctx.builds, steps, { world }), added: kept?.added || 0, removed: kept?.removed || 0, edited: !!kept, boxes: O.boxesOf(a, ctx.builds, world) };
    return cache;
  }
  // the cached order (section(), go() and displayWorld() refresh it): hides() and tint() are asked once per part per picture
  const frame = () => { const o = walk && (cache?.asm === asm() ? cache : order()); if (!o || !o.frames.length) return null; walk.i = Math.max(0, Math.min(o.frames.length - 1, walk.i)); return o.frames[walk.i]; };

  // ---------------------------------------------------------------- what is drawn
  const shown = (fr) => new Set([...fr.prior, ...fr.step.adds, ...fr.step.fasteners.map((f) => f.inst)]);
  let vis = null, visFor = null;
  const hides = (id) => { const fr = frame(); if (!fr) return false; if (visFor !== fr) { visFor = fr; vis = shown(fr); } return !vis.has(id); };
  const tint = (id) => {
    const fr = frame();
    if (!fr) return null;
    if (fr.step.adds.includes(id)) return M.PIECE;
    if (fr.step.fasteners.some((f) => f.inst === id)) return M.SCREW;
    return M.EARLIER;
  };
  function displayWorld(world) {
    const o0 = order(), fr = frame();
    if (!fr || !o0) return world;
    const offs = O.walkOffsets(fr.step, o0.boxes, walk.t);
    const out = new Map();
    for (const [id, m] of world) { const o = offs.get(id); out.set(id, o ? V.matMul(V.translation(o), m) : m); }
    return out;
  }

  // ---------------------------------------------------------------- walking
  const still = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  function stopPlay() { if (walk?.raf) cancelAnimationFrame(walk.raf); if (walk) walk.raf = 0; }
  function play() {
    if (!walk) return;
    stopPlay();
    if (still()) { walk.t = 1; ctx.showInstances(); return; }
    walk.t = 0;
    let t0 = null;
    const tick = (now) => {
      if (!walk) return;
      t0 ??= now;
      walk.t = Math.min(1, (now - t0) / PLAY_MS);
      ctx.showInstances();
      walk.raf = walk.t < 1 ? requestAnimationFrame(tick) : 0;
    };
    ctx.showInstances();
    walk.raf = requestAnimationFrame(tick);
  }
  function go(i) {
    const o = order();
    if (!walk || !o) return;
    walk.i = Math.max(0, Math.min(o.frames.length - 1, i));
    ctx.renderAll();
    play();
  }
  function enter() {
    if (!order()?.frames.length) return;
    walk = { i: 0, t: 0, raf: 0 };
    ctx.entered?.();
    go(0);
  }
  function leave(draw = true) {
    stopPlay();
    walk = null; vis = null; visFor = null;
    if (draw) { ctx.showInstances(); ctx.renderAll(); }
  }

  // ---------------------------------------------------------------- changing the order
  const copy = () => order().steps.map((s) => ({ ...s, adds: [...s.adds], fasteners: [...s.fasteners] }));
  /** Keep the changed list, then show the top step `at`. */
  function save(label, steps, at = null) {
    const clean = steps.filter((s) => s.adds.length || s.fasteners.length);
    ctx.commitAsm(label, () => { asm().order = O.storedOrder(clean); });
    cache = null;
    if (walk && at !== null) { const k = order()?.frames.findIndex((f) => !f.inner && f.top === at); if (k >= 0) walk.i = k; walk.t = 1; }
    ctx.showInstances(); ctx.renderAll();
  }
  function move(from, to) {
    const steps = copy();
    if (from === to || to < 0 || to >= steps.length || from < 0 || from >= steps.length) return;
    const [s] = steps.splice(from, 1);
    steps.splice(to, 0, s);
    save(W('mw1588.undo.move'), steps, to);
  }
  const canJoin = (steps, k) => k > 0 && !steps[k].sub && !steps[k - 1].sub && !steps[k].loose && !steps[k - 1].loose;
  function join(k) {
    const steps = copy();
    if (!canJoin(steps, k)) return;
    steps[k - 1].adds.push(...steps[k].adds); steps[k - 1].fasteners.push(...steps[k].fasteners);
    const note = [steps[k - 1].note, steps[k].note].filter(Boolean).join('\n');
    if (note) steps[k - 1].note = note;
    steps.splice(k, 1);
    save(W('mw1588.undo.join'), steps, k - 1);
  }
  function split(k) {
    const steps = copy(), s = steps[k];
    if (!s || s.sub || s.adds.length < 2) return;
    const parts = s.adds.map((id, n) => ({ adds: [id], fasteners: n === s.adds.length - 1 ? s.fasteners : [], ...(n === 0 && s.note ? { note: s.note } : {}), ...(s.how ? { how: s.how } : {}) }));
    steps.splice(k, 1, ...parts);
    save(W('mw1588.undo.split'), steps, k);
  }
  function moveFastener(k, inst, to) {
    const steps = copy();
    const f = steps[k]?.fasteners.find((x) => x.inst === inst);
    if (!f || !steps[to] || to === k) return;
    steps[k].fasteners = steps[k].fasteners.filter((x) => x !== f);
    steps[to].fasteners.push(f);
    delete steps[to].loose;
    save(W('mw1588.undo.fastener'), steps, k);
  }
  function setHow(k, value) {
    const steps = copy();
    if ((steps[k].how || '') === value) return;
    if (HOW_CHOICES.includes(value)) steps[k].how = value; else delete steps[k].how;
    save(H('mw1635.label'), steps, k);
  }
  function setText(k, key, value) {
    const steps = copy();
    const v = key === 'title' ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 120) : value.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').slice(0, 2000);
    if ((steps[k][key] || '') === v) return;
    if (v.trim()) steps[k][key] = v; else delete steps[k][key];
    save(W('mw1588.undo.text'), steps, k);
  }
  async function again() {
    const k = await ctx.ask({ title: W('mw1588.again'), text: W('mw1588.again_ask'), buttons: [['cancel', ctx.t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['go', W('mw1588.again'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    if (k !== 'go') return;
    ctx.commitAsm(W('mw1588.undo.again'), () => { delete asm().order; });
    cache = null;
    if (walk) { walk.i = 0; walk.t = 1; }
    ctx.showInstances(); ctx.renderAll();
  }

  // ---------------------------------------------------------------- the panel
  const small = 'pc-btn btn-line btn-xs-cc pc-btn-sm';
  function row(o, s, k, fr, warns) {
    const cur = fr && fr.top === k;
    // not a <button>: a row is dragged by its text, and a button inside a draggable does not start a drag in every browser
    const head = el('span', { role: 'button', tabIndex: 0, 'data-order-go': String(k), style: cur ? 'font-weight:700' : '' },
      (k + 1) + '. ' + (s.sub && !s.title ? W('mw1588.sub_build', { name: M.subName(asm(), s.sub), n: s.inner?.length || 0 }) : M.stepLabel(asm(), s)) + (M.withText(s) ? ', ' + M.withText(s) : ''));
    head.addEventListener('click', () => go(o.frames.findIndex((f) => !f.inner && f.top === k)));
    head.addEventListener('keydown', (e) => {
      if (!e.altKey && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); head.click(); return; }
      if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
      e.preventDefault(); e.stopPropagation();
      const to = k + (e.key === 'ArrowUp' ? -1 : 1);
      move(k, to);
      requestAnimationFrame(() => document.querySelector(`[data-order-go="${to}"]`)?.focus());
    });
    const li = el('li', { 'data-order-step': String(k), draggable: true, style: 'display:block;cursor:grab', ...(cur ? { 'aria-current': 'step' } : {}) }, el('div', {}, head));
    li.addEventListener('dragstart', (e) => { dragFrom = k; e.dataTransfer?.setData('text/plain', String(k)); });
    li.addEventListener('dragover', (e) => { if (dragFrom !== null) e.preventDefault(); });
    li.addEventListener('drop', (e) => { e.preventDefault(); const from = dragFrom; dragFrom = null; if (from !== null) move(from, k); });
    li.addEventListener('dragend', () => { dragFrom = null; });
    const how = o.how.get(s);
    if (how?.text) li.append(el('p', { className: 'pc-note', 'data-order-how': how.kind }, how.text));
    if (how?.tools.length) li.append(el('p', { className: 'pc-note', 'data-order-tools': '' }, H('mw1635.tools', { list: how.tools.join(', ') })));
    for (const x of how?.warnings || []) li.append(el('p', { className: 'pc-note', 'data-order-how-warn': '' }, x));
    if (s.sub && s.inner?.length) li.append(el('ol', { 'data-order-inner': '' }, ...s.inner.map((x, n) => el('li', { style: cur && fr.inner && fr.step === x ? 'font-weight:700' : '' }, (n + 1) + '. ' + M.stepLabel(asm(), x) + (M.withText(x) ? ', ' + M.withText(x) : ''), ...(o.how.get(x)?.text ? [el('div', { className: 'pc-note', 'data-order-how': o.how.get(x).kind }, o.how.get(x).text)] : [])))));
    if (s.guess) li.append(el('p', { className: 'pc-note', 'data-order-guess': '' }, W('mw1588.guess')));
    if (s.loose) li.append(el('p', { className: 'pc-note', 'data-order-loose': '' }, W('mw1588.loose_note', { list: M.looseNames(asm(), s) })));
    const w = warns.find((x) => x.step === k);
    if (w) li.append(el('p', { className: 'pc-note', 'data-order-warn': '' }, W('mw1588.before', { name: asm().instances.find((i) => i.id === w.onto)?.name || w.onto })));
    if (s.note && !cur) li.append(el('p', { className: 'pc-note' }, s.note));
    if (cur) li.append(...editor(o, s, k));
    return li;
  }
  function editor(o, s, k) {
    const title = el('input', { type: 'text', className: 'pc-input', id: 'pc-order-title', value: s.title || '', maxLength: 120, placeholder: M.stepLabel(asm(), { ...s, title: '' }), 'data-order-title': '' });
    title.addEventListener('change', () => setText(k, 'title', title.value));
    const note = el('textarea', { className: 'pc-input', id: 'pc-order-note', rows: 2, maxLength: 2000, 'data-order-note': '' });
    note.value = s.note || '';
    note.addEventListener('change', () => setText(k, 'note', note.value));
    const out = [el('div', { className: 'pc-props' }, ...field(W('mw1588.step_title'), title), ...field(W('mw1588.step_note'), note))];
    if (!s.loose) {
      const how = ctx.selectInput([['', H('mw1635.auto')], ...HOW_CHOICES.map((c) => [c, H('mw1635.choice.' + c)])], s.how || '', (val) => setHow(k, val));
      how.id = 'pc-order-how';
      how.dataset.orderHowPick = '';
      out.push(el('div', { className: 'pc-props' }, ...field(H('mw1635.label'), how)));
    }
    for (const f of s.fasteners) {
      const name = asm().instances.find((i) => i.id === f.inst)?.name || f.name;
      const sel = ctx.selectInput(o.steps.map((_, n) => [String(n), W('mw1588.step_n', { n: n + 1 })]), String(k), (val) => moveFastener(k, f.inst, Number(val)));
      sel.dataset.orderFastener = f.inst;
      sel.id ||= 'pc-order-f-' + f.inst;
      out.push(el('div', { className: 'pc-props' }, ...field(W('mw1588.move_to', { name }), sel)));
    }
    out.push(el('div', { className: 'pc-actions' },
      btn(W('mw1588.join'), () => join(k), small, { 'data-order-join': '', disabled: !canJoin(o.steps, k) }),
      btn(W('mw1588.split'), () => split(k), small, { 'data-order-split': '', disabled: !!s.sub || s.adds.length < 2 })));
    return out;
  }

  function section() {
    const a = asm();
    const out = [el('span', { className: 'pc-props-sub' }, W('mw1588.title'))];
    const wrap = () => [el('div', { className: 'pc-block', 'data-order-block': '' }, ...out)];
    if (a.instances.length < 2) { out.push(el('p', { className: 'pc-note' }, W('mw1588.need'))); return wrap(); }
    if (!walk) {
      out.push(el('div', { className: 'pc-actions' }, btn(W('mw1588.start'), enter, 'pc-btn btn-line btn-xs-cc', { 'data-order-start': '' })), el('p', { className: 'pc-note' }, W('mw1588.note')));
      return wrap();
    }
    const o = order(), fr = frame();
    if (!o || !fr) { out.push(el('div', { className: 'pc-actions' }, btn(W('mw1588.leave'), () => leave(), small, { 'data-order-leave': '' }))); return wrap(); }
    const icon = (key, text, fn, off) => btn(text, fn, small, { 'data-order-btn': key, title: W('mw1588.' + key), 'aria-label': W('mw1588.' + key), disabled: off });
    out.push(el('div', { className: 'pc-actions' },
      icon('first', '⏮', () => go(0), walk.i === 0), icon('back', '◀', () => go(walk.i - 1), walk.i === 0), icon('play', '▶', play, false),
      icon('next', '▶▏', () => go(walk.i + 1), walk.i >= o.frames.length - 1), icon('last', '⏭', () => go(o.frames.length - 1), walk.i >= o.frames.length - 1),
      el('span', { className: 'pc-muted', 'data-order-count': '', role: 'status' }, W('mw1588.count', { n: walk.i + 1, total: o.frames.length }))));
    out.push(el('p', { className: 'pc-note' }, W('mw1588.keys') + ' ' + W('mw1588.drag')));
    if (o.edited) out.push(el('p', { className: 'pc-note', 'data-order-edited': '' }, W('mw1588.edited')));
    if (o.added) out.push(el('p', { className: 'pc-note', 'data-order-added': String(o.added) }, W('mw1588.added_since', { n: o.added })));
    if (o.removed) out.push(el('p', { className: 'pc-note', 'data-order-removed': String(o.removed) }, W('mw1588.removed_since', { n: o.removed })));
    const warns = O.outOfOrder(o.steps);
    out.push(el('ol', { className: 'pc-list', 'data-order-list': '', style: 'list-style:none;padding-left:0' }, ...o.steps.map((s, k) => row(o, s, k, fr, warns))));
    out.push(el('div', { className: 'pc-actions' },
      btn(W('mw1588.again'), again, small, { 'data-order-again': '', disabled: !a.order }),
      btn(W('mw1588.make'), () => ctx.makeInstructions(o), small, { 'data-order-make': '' }),
      btn(W('mw1588.pdf'), () => ctx.savePdf(o), small, { 'data-order-pdf': '' }),
      btn(W('mw1588.leave'), () => leave(), small, { 'data-order-leave': '' })));
    return wrap();
  }

  function keydown(e) {
    if (!walk || e.ctrlKey || e.metaKey || e.altKey) return false;
    const tgt = e.target;
    const inView = !tgt || tgt === document.body || tgt.tagName === 'CANVAS';
    if (e.key === 'Escape') { leave(); return true; }
    if (!inView) return false;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { go(walk.i + 1); return true; }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { go(walk.i - 1); return true; }
    if (e.key === ' ') { play(); return true; }
    return false;
  }

  return { section, active: () => !!walk, hides, tint, displayWorld, keydown, leave, reset: () => leave(false), current: () => (walk ? { ...walk, frame: frame(), steps: order()?.steps } : null) };
}

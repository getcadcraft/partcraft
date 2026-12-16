/* SPDX-License-Identifier: Apache-2.0 */
/**
 * keep-place-ui.js — 0.15 MW.468: Keep placing. With the tick on, Printed hardware (every kind) and Hole stay armed: each
 * click on a face makes one piece there (its own undo step), Properties holds the sizes of the next one, and Done, Enter or
 * Esc ends the run. A piece the build refuses is taken back with its reason and the tool stays on. One path for both tools;
 * the run's state is keep-place.js. The tick is remembered per tool (settings keepPlaceHardware, keepPlaceHole).
 *
 * mountKeepPlace(ctx) → { active, takes(type, props) → bool, fromFace() → bool, stop(), done(), pick(h, e), hover(h, e),
 *   edit(fn), valid(), panel() → { head, nodes }, tickRow(tool, from?) → element, toggle(tool), syncMenu() }
 */
import { newRun, editDraft, placeSpot, placedCount } from './keep-place.js';
import * as P from './part.js';
import * as S from './sketch.js';
import { refForName } from './brep.js';
import { faceRefAt, planeFrame } from './kernel.js';
import { el } from './ui-util.js';
import { t } from './i18n.js';

const SETTING = { hardware: 'keepPlaceHardware', hole: 'keepPlaceHole' };

export function mountKeepPlace(ctx) {
  const { ST, ui, hist, settings, persistSettings, status, commit, built, rebuild, renderAll, showMarks, named, isFlatFace, focusStage, DESIGN } = ctx;
  let job = null;   // { run, part, tools, note, busy, queue, said, count, timer }

  const toolsOn = () => [!!ST.measure?.active, !!ST.section?.active, !!ST.draft?.active, !!ST.compare?.active, !!ST.notes?.cmdActive].join();
  const usable = () => ST.ws === DESIGN && ST.mode === 'model' && !!ST.view && !!ST.regen?.mesh && !ST.view.instances?.length;
  /** Nothing else was started or selected, and the part is still the one the run began on. */
  const valid = () => !!job && ST.part === job.part && ST.ws === DESIGN && ST.mode === 'model' && !ST.sel && !ST.pick && !ST.multi.length
    && !ST.pendingSketch && !ST.placing?.active && !ST.asmDraw?.active && toolsOn() === job.tools;

  const what = () => (job.run.tool === 'hole' ? P.FEATURE_LABELS.hole : t('ui.tb.fmore.hardware_' + job.run.draft.kind));
  const prompt = () => {
    const n = placedCount(ST.part, job.run);
    const line = n ? t('keepplace.prompt', { n }) : t('keepplace.prompt_first', { what: what() });
    return job.note ? job.note + ' ' + line : line;
  };
  function say() {
    if (!job) return;
    job.count = placedCount(ST.part, job.run);
    job.said = prompt();
    status(job.said, true);
    const p = ui.props.querySelector('[data-keep-prompt]');
    if (p) p.textContent = job.said;
  }

  function faceHit(x, y) {
    const v = ST.view, filter = v.selFilter;
    v.selFilter = null;   // placing needs faces whatever the selection filter says
    try { return v.pickHits(x, y, { planes: false, edges: false }).find((k) => k.hit.kind === 'face')?.hit || null; }
    finally { v.selFilter = filter; }
  }

  /** The stored plane of a click on a face, as a plain pick makes it (partcraft.js onPick). */
  function refOf(h) {
    const flat = isFlatFace(h), rec = named() && h.face !== undefined ? ST.regen.faces[h.face] : null;
    if (!flat) return { flat: false, normal: h.normal };
    const fixed = (o, n) => ({ kind: 'fixed', o: o.map((v) => +v.toFixed(9)), n: n.map((v) => +v.toFixed(12)) });
    if (rec) return { flat, ref: rec.name ? refForName(rec.name) : fixed(rec.o, rec.n), normal: rec.n };
    return { flat, ref: h.feature ? faceRefAt(ST.regen, h.feature, h.normal, h.point) : fixed(h.point, h.normal), normal: h.normal };
  }

  /** Where a click on this face puts a piece: { spot } | { curved: true }. A seating pad stands on a curved wall too. */
  function spotFor(h) {
    const f = refOf(h);
    if (job.run.draft.kind === 'seatpad') return { spot: { point: h.point, normal: h.normal } };
    const frame = f.flat && f.ref ? planeFrame(f.ref, ST.regen, ST.part) : null;
    return frame ? { spot: { plane: f.ref, frame, point: h.point, normal: f.normal } } : { curved: true };
  }

  async function place(spot) {
    const mine = job, { run } = mine;
    mine.busy = true;
    mine.note = '';
    const label = run.tool === 'hole' ? t('app.undo.face_hole') : t('ui.tb.fmore.hardware_' + run.draft.kind);
    const f = commit(label, () => placeSpot(ST.part, run, spot));
    say();
    await built();
    if (job !== mine) return;
    const r = ST.regen.results.get(f.id);
    if (r?.status === 'error' && P.featureById(ST.part, f.id)) {   // refused: take it back, say why, stay on
      const u = hist.undo(ST.part);
      if (u) { ST.part = u.part; mine.part = u.part; hist.redoStack = []; ST.dirty = true; run.ids.pop(); }
      mine.note = t('keepplace.refused', { why: r.message });
      rebuild(); renderAll();
      await built();
      if (job !== mine) return;
    } else if (r?.warning) mine.note = r.warning;
    mine.busy = false;
    say();
    const next = mine.queue.shift();
    if (next) clickAt(next);   // a click made while the last piece was building
  }

  function clickAt(at) {
    if (!job) return;
    if (!valid()) { stop(); return; }
    if (job.busy) { job.queue.push(at); return; }
    const h = faceHit(at.x, at.y);
    if (!h) { job.note = t('keepplace.no_face'); say(); return; }
    const { spot, curved } = spotFor(h);
    if (curved) { job.note = t('keepplace.curved'); say(); return; }
    ST.view.setHover(null);
    place(spot);
  }

  function pick(h, e) { if (job && e) clickAt({ x: e.clientX, y: e.clientY }); }

  function hover(h, e) {
    if (!job || !e || !ST.view) { ST.view?.setHover(null); return; }
    const hit = faceHit(e.clientX, e.clientY);
    ST.view.setHover(hit && (job.run.draft.kind === 'seatpad' || isFlatFace(hit)) ? { tris: hit.tris } : null);
  }

  function keys(e) {
    if (!job || (e.key !== 'Escape' && e.key !== 'Enter')) return;
    if (document.querySelector('dialog[open]') || ui.tools.querySelector('details[open]')) return;
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;   // a number being typed keeps its own Enter and Esc
    if (e.key === 'Enter' && (tag === 'BUTTON' || tag === 'SUMMARY' || tag === 'A')) return;
    e.preventDefault(); e.stopImmediatePropagation();
    done();
  }

  function stop() {
    if (!job) return;
    clearInterval(job.timer);
    window.removeEventListener('keydown', keys, true);
    const said = job.said;
    job = null;
    ST.view?.setHover(null);
    if (ui.status.textContent === said) status('');
    ctx.renderProps();
  }

  function done() {
    if (!job) return;
    const n = placedCount(ST.part, job.run);
    stop();
    status(t('keepplace.done', { n }));
    focusStage();
  }

  function start(tool, from = {}) {
    stop();
    if (!usable()) return false;
    ST.sel = null; ST.pick = null; ST.multi = []; ST.pendingSketch = false;
    showMarks(); ST.view.setHighlight(null); ST.view.setPlaneState(null, null);
    job = { run: newRun(ST.part, tool, from), part: ST.part, tools: toolsOn(), note: '', busy: false, queue: [], said: '', count: 0 };
    job.timer = setInterval(() => {
      if (!job) return;
      if (!valid()) stop();
      else if (!job.busy && placedCount(ST.part, job.run) !== job.count) { job.note = ''; say(); }   // Undo or Redo
    }, 150);
    window.addEventListener('keydown', keys, true);
    renderAll();
    focusStage();
    say();
    return true;
  }

  /** The sketch the Hole tool would drill today, if the person chose one (selected in the history). */
  const chosenSketch = () => {
    const f = ST.sel?.kind === 'feature' ? P.featureById(ST.part, ST.sel.id) : null;
    return f?.type === 'sketch' && S.loosePoints(f.sketch).length > 0;
  };

  /** newFeature(type) asks: does this start a run instead? Any other tool ends the one that is on. */
  function takes(type, props) {
    stop();
    if (!SETTING[type] || !settings[SETTING[type]] || !usable()) return false;
    if (type === 'hole' && chosenSketch()) return false;
    return start(type, type === 'hardware' ? { kind: props.kind } : {});
  }

  /** "Hole here" with the tick on: the clicked spot is the first piece. */
  function fromFace() {
    const pk = ST.pick;
    if (!settings[SETTING.hole] || !usable() || pk?.kind !== 'face' || !pk.flat || !pk.ref) return false;
    const frame = planeFrame(pk.ref, ST.regen, ST.part);
    if (!frame || !start('hole', {})) return false;
    place({ plane: pk.ref, frame, point: pk.point, normal: pk.normal });
    return true;
  }

  function syncMenu() {
    for (const b of ui.tools.querySelectorAll('[data-cmd="keep-place-hardware"]')) b.setAttribute('aria-checked', String(!!settings[SETTING.hardware]));
  }

  function remember(tool, on) { settings[SETTING[tool]] = on; persistSettings(); syncMenu(); }

  /** The Features menu's tick. */
  function toggle(tool) {
    const on = !settings[SETTING[tool]];
    remember(tool, on);
    if (!on && job?.run.tool === tool) done();
    else status(t(on ? 'keepplace.on' : 'keepplace.off'));
  }

  /** The tick in Properties. On a placed feature or a picked face, ticking it starts a run (from that feature's sizes). */
  function tickRow(tool, from = {}) {
    const box = el('input', { type: 'checkbox', checked: !!settings[SETTING[tool]] || !!(job && job.run.tool === tool), dataset: { keepTick: tool } });
    box.addEventListener('change', () => {
      remember(tool, box.checked);
      if (!box.checked) { if (job) done(); return; }
      start(tool, from);
    });
    return el('div', { className: 'pc-block pc-props' }, el('label', { className: 'pc-check span' }, box, t('keepplace.tick')));
  }

  function panel() {
    const doneBtn = ctx.btn(t('keepplace.done_btn'), done, 'pc-btn btn-plot btn-xs-cc is-primary');
    doneBtn.dataset.keepDone = '';
    return {
      head: t('keepplace.head', { what: what() }),
      nodes: [
        el('p', { className: 'pc-note', role: 'status', dataset: { keepPrompt: '' } }, prompt()),
        el('div', { className: 'pc-actions' }, doneBtn),
        tickRow(job.run.tool),
        el('p', { className: 'pc-note' }, t('keepplace.next_note')),
        ...ctx.featureProps(job.run.draft),
      ],
    };
  }

  function edit(fn) { if (!job) return; editDraft(job.run, fn); ctx.renderProps(); say(); }

  return { takes, fromFace, stop, done, pick, hover, edit, valid, panel, tickRow, toggle, syncMenu, get active() { return !!job; }, get count() { return job ? placedCount(ST.part, job.run) : 0; } };
}

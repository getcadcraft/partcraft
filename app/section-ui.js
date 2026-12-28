/* SPDX-License-Identifier: Apache-2.0 */
/**
 * section-ui.js — the live section view (View › Views › Section view, key X; 0.4 P13), in every workspace, on the part or
 * on an assembly's placed parts. UI module: the plane arithmetic is section.js, the cut and its caps are view3d.js
 * setSection. A card over the stage: the plane (front / top / right, or a flat face picked in the view), its position
 * (slider + mm), Flip (cut away the other side), Fill the cut (caps). Display only: nothing is saved or changed.
 * 0.15 MW.838: "Facing the view" keeps the plane square to the view, a typed depth from the middle of the model; it moves
 * with the camera through the view's own frames (sec.follow), and Freeze leaves it where it is as a custom plane.
 *
 * MW.1550: while the card is open, [ and ] step the cut 1 mm back or deeper, { and } (or Shift + bracket) 10 mm, and so
 * does Alt + the mouse wheel (Shift: 10 mm). Deeper = more of the model cut away.
 *
 * MW.1759 "Through picks": the plane through three points, a straight edge and a point, or two edges (section.js
 * planeFromPicks; what a click means: section-pick.js). While picking, the cut is off so nothing is hidden by it. The plane
 * is a Custom plane like a frozen one; the side toward the viewer is cut away first.
 *
 *   createSection(ctx) → { active, picking, start(), stop(), toggle(), pick(hit) → bool, keydown(ev) → bool, step(dir, big), refresh() }
 *   ctx = { view, el, stage, status(msg, keep), changed(), blocked() → '' | why, facePlane(hit) → { n, c } (throws a
 *           plain message for anything that is not a flat face), hidden?() → the model is covered (an assembly drawing),
 *           pickItem(x, y, wanted) → section-pick.js item | null, stamp() → changes when the model is rebuilt }
 */
import { SECTION_BASES, sectionRange, sectionStep, flipSection, viewSection, viewDepthRange, PICK_WAYS, picksWanted, planeFromPicks } from './section.js';
import { t } from './i18n.js';
import { wheelNotches } from './handle-math.js';

const BASE_KEYS = ['front', 'top', 'right'];
const WAYS = Object.keys(PICK_WAYS);
const STEP_KEYS = { '[': [-1, false], ']': [1, false], '{': [-1, true], '}': [1, true] };

// MW.1550: Alt + wheel. Added when the module loads, so it is ahead of every other capture wheel listener on the window
// (arrows held, the measure line, hole markers) and of the view's own: an event it takes reaches none of them.
let wheelTarget = null, altUsed = false;
if (typeof window !== 'undefined') {
  window.addEventListener('wheel', (e) => wheelTarget?.(e), { capture: true, passive: false });
  // letting go of Alt after a wheel step must not open the browser's menu
  window.addEventListener('keyup', (e) => { if (e.key === 'Alt' && altUsed) e.preventDefault(); if (e.key === 'Alt') altUsed = false; }, { capture: true });
}

export function createSection(ctx) {
  const { view, el } = ctx;
  // n, c: the plane (the cut removes n·p > c); base: 'front'|'top'|'right'|'view'|'face'. depth: 'view' only, mm from the
  // middle toward the eye. face: a picked face, or (frozen) the plane Freeze kept
  const st = { active: false, picking: false, base: 'front', n: SECTION_BASES.front, c: 0, depth: 0, face: null, flip: false, caps: true };
  // MW.1759: through picks. way: PICK_WAYS key or null; collect: waiting for clicks; why: the sentence of a refused set
  const pk = { way: null, items: [], collect: false, why: '', stamp: null };
  let card = null, acc = 0, atEnd = '';
  const covered = () => !!ctx.blocked() || !!ctx.hidden?.();

  const box = () => ({ min: view.box.min.toArray(), max: view.box.max.toArray() });
  const range = () => sectionRange(box(), st.n);
  const towardEye = () => { const d = view.camera.getWorldDirection(view.camera.position.clone()); return [-d.x, -d.y, -d.z]; };
  /** The plane facing the view as the camera stands now; st follows it. */
  const facing = () => { const s = viewSection(towardEye(), box(), st.depth); st.n = s.n; st.c = s.c; return s; };
  /** Asked by the view before each frame: the slider's ends are worked out again, the typed depth stays. */
  const follow = () => {
    const s = facing(), slider = card?.querySelector('[data-section-slider]');
    if (slider) {
      const [lo, hi] = viewDepthRange(s.n, box());
      slider.min = String(lo); slider.max = String(hi); slider.value = String(st.depth);
    }
    return s;
  };
  const apply = () => {
    if (!st.active || pk.collect) { view.setSection(null); return; }   // MW.1759: picks reach what the cut would hide
    if (st.base === 'view') { view.setSection({ ...facing(), caps: st.caps, follow }); return; }
    const s = st.flip ? flipSection({ n: st.n, c: st.c }) : { n: st.n, c: st.c };
    view.setSection({ ...s, caps: st.caps });
  };
  const middle = () => { const [lo, hi] = range(); st.c = (lo + hi) / 2; };
  const fmt = (v) => String(Number((Math.abs(v) < 1e-9 ? 0 : v).toFixed(3)));

  /** Leave the cut where it is now, as a plane of its own that the view turns round. */
  function freeze() {
    clearPicks();
    custom(facing());
    ctx.changed();
  }
  /** A plane of its own (Freeze, Through picks): kept as the "Custom plane" choice. */
  function custom(s) {
    st.face = { n: s.n, c: s.c, frozen: true }; st.flip = false;
    setBase('face');
  }
  function setBase(k) {
    pk.collect = false; pk.why = '';
    if (k === 'face') { if (st.face) { st.base = 'face'; st.n = st.face.n; st.c = st.face.c; } }
    else if (k === 'view') { st.base = k; st.depth = 0; st.picking = false; ctx.status(''); }
    else { st.base = k; st.n = SECTION_BASES[k]; middle(); }
    apply(); render();
  }

  /** MW.1550: move the cut dir (+1 deeper, −1 back) by 1 mm, or 10 mm when big, the same way a typed value does. */
  function step(dir, big = false) {
    if (!st.active || covered()) return false;
    const turning = st.base === 'view';
    if (turning) facing();
    const [lo, hi] = turning ? viewDepthRange(st.n, box()) : range();
    const r = sectionStep(turning ? st.depth : st.c, dir, big ? 10 : 1, lo, hi, !turning && st.flip);
    if (turning) st.depth = r.at; else st.c = r.at;
    const num = card?.querySelector('[data-section-at]'), slider = card?.querySelector('[data-section-slider]');
    if (num) num.value = fmt(r.at);
    if (slider) slider.value = String(r.at);
    apply();
    if (r.end) { atEnd = t(r.end === 'deep' ? 'section.step.end_deep' : 'section.step.end_back'); ctx.status(atEnd); }
    else if (atEnd) { atEnd = ''; ctx.status(''); }
    return true;
  }
  /** [ ] { } by what the key types (AltGr and Option layouts included); Shift + a bracket that stays a bracket = 10 mm. */
  function stepKey(e) {
    const k = STEP_KEYS[e.key];
    if (!k || e.metaKey || (e.ctrlKey && !e.altKey)) return false;
    return step(k[0], k[1] || e.shiftKey);
  }
  function wheel(e) {
    if (!st.active || !e.altKey || e.ctrlKey || e.metaKey || covered()) return;
    if (e.target !== view.canvas && !card?.contains(e.target)) return;
    if (document.querySelector('dialog[open]')) return;
    e.preventDefault(); e.stopImmediatePropagation();   // no zoom, and nothing else acts on this notch
    altUsed = true;
    const r = wheelNotches(acc, e);
    acc = r.acc;
    for (let i = 0; i < Math.abs(r.n); i++) step(Math.sign(r.n), e.shiftKey);   // the wheel pushed away goes deeper
  }
  wheelTarget = wheel;

  function render() {
    if (!st.active) { card?.remove(); card = null; return; }
    if (!card) {
      card = el('div', { className: 'pc-measure pc-section', role: 'region', 'aria-label': t('section.title'), 'data-section': '' }); ctx.stage.append(card);
      // the card's slider, plane list and checkboxes have nothing to type, so the keys work there too (not the number box)
      card.addEventListener('keydown', (e) => { if (!e.target.matches?.('input[type="number"], input[type="text"], textarea') && stepKey(e)) e.preventDefault(); });
    }
    const turning = st.base === 'view';
    if (turning) facing();
    const [lo, hi] = turning ? viewDepthRange(st.n, box()) : range(), span = Math.max(hi - lo, 1e-9);
    const at = () => (turning ? st.depth : st.c), put = (v) => { if (turning) st.depth = v; else st.c = v; };
    const sel = el('select', { className: 'pc-select', 'aria-label': t('section.plane'), 'data-section-plane': '' },
      ...BASE_KEYS.map((k) => el('option', { value: k, selected: st.base === k }, t('section.base.' + k))),
      el('option', { value: 'view', selected: turning }, t('section.base.view')),
      el('option', { value: 'face', selected: st.base === 'face', disabled: !st.face }, t(st.face?.frozen ? 'section.base.frozen' : 'section.base.face')));
    sel.addEventListener('change', () => { clearPicks(); setBase(sel.value); });
    const pickBtn = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm' + (st.picking ? ' is-primary' : ''), 'aria-pressed': String(!!st.picking), 'data-section-pick': '', onclick: arm },
      st.picking ? t('section.picking') : t('section.pick'));
    const slider = el('input', { type: 'range', className: 'pc-section-range', min: String(lo), max: String(hi), step: turning ? 'any' : String(span / 1000), value: String(at()), 'aria-label': t('section.position'), 'data-section-slider': '' });
    const num = el('input', { type: 'number', className: 'pc-input', step: 'any', value: fmt(at()), 'aria-label': t(turning ? 'section.depth_mm' : 'section.position_mm'), 'data-section-at': '' });
    slider.addEventListener('input', () => { put(Number(slider.value)); num.value = fmt(at()); apply(); });
    num.addEventListener('change', () => { const v = Number(num.value); if (num.value !== '' && Number.isFinite(v)) { put(v); slider.value = String(v); apply(); } else num.value = fmt(at()); });
    const flip = el('input', { type: 'checkbox', checked: !turning && st.flip, disabled: turning, 'data-section-flip': '' });
    flip.addEventListener('change', () => { st.flip = flip.checked; apply(); });
    const caps = el('input', { type: 'checkbox', checked: st.caps, 'data-section-caps': '' });
    caps.addEventListener('change', () => { st.caps = caps.checked; apply(); });
    card.replaceChildren(
      el('div', { className: 'pc-measure-head' }, el('strong', {}, t('section.title')),
        el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-section-close': '', title: t('section.close.title'), onclick: stop }, t('section.close'))),
      el('div', { className: 'pc-section-row' }, el('span', { className: 'k' }, t('section.plane')), sel, pickBtn),
      ...pickRows(),
      el('div', { className: 'pc-section-row' }, el('span', { className: 'k' }, t('section.position')), slider, num, el('span', { className: 'pc-muted' }, 'mm')),
      turning ? el('div', { className: 'pc-section-row' }, el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-section-freeze': '', title: t('section.freeze.title'), onclick: freeze }, t('section.freeze'))) : '',
      el('label', { className: 'pc-section-check' + (turning ? ' is-off' : ''), ...(turning ? { title: t('section.flip.off') } : {}) }, flip, el('span', {}, t('section.flip'))),
      el('label', { className: 'pc-section-check' }, caps, el('span', {}, t('section.caps'))),
      pk.collect ? '' : el('p', { className: 'pc-note', 'data-section-keys': '' }, t('section.step.hint')),   // MW.1759: a shorter card while picking, over less of the model
      pk.collect ? '' : el('p', { className: 'pc-note' }, st.picking ? t('section.pick.hint') : t(turning ? 'section.view.note' : 'section.note')));
  }

  // ---------------------------------------------------------------- MW.1759: the plane through picks
  const clearPicks = () => { pk.way = null; pk.items = []; pk.collect = false; pk.why = ''; };
  const wantedText = () => {
    const w = picksWanted(pk.way, pk.items), list = [];
    if (w.line) list.push(t('section.picks.need_edge', { n: w.line }));
    if (w.point) list.push(t('section.picks.need_point', { n: w.point }));
    return list.length ? t('section.picks.need', { list: list.join(', ') }) : t('section.picks.replace');
  };
  const say = () => ctx.status(pk.why || wantedText(), true);
  /** The buttons of the card: start a way, or (the same one while picking) give up. */
  function through(way) {
    if (pk.collect && pk.way === way) { cancelPicks(); return; }
    clearPicks();
    if (st.picking) { st.picking = false; }
    pk.way = way; pk.collect = true; pk.stamp = ctx.stamp?.();
    say(); apply(); render(); ctx.changed();
  }
  function cancelPicks() { clearPicks(); ctx.status(''); apply(); render(); ctx.changed(); }
  /** The set is complete: put the plane in, or say why it cannot be. */
  function solve() {
    const w = picksWanted(pk.way, pk.items);
    pk.why = '';
    if (w.point || w.line) return;
    try {
      const [lo, hi] = sectionRange(box(), [1, 0, 0]), size = Math.max(hi - lo, ...[[0, 1, 0], [0, 0, 1]].map((n) => { const r = sectionRange(box(), n); return r[1] - r[0]; }));
      const plane = planeFromPicks(pk.way, pk.items, towardEye(), size);
      custom(plane);   // setBase ends the picking
    } catch (e) { pk.why = e.message; }
  }
  function takeClick(ev) {
    if (!ev || ev.clientX === undefined) return;
    const way = PICK_WAYS[pk.way], full = picksWanted(pk.way, pk.items), done = !full.point && !full.line;
    // a full set that was refused: the next pick takes the place of the last one of its kind
    const wanted = done ? { point: way.point ? 1 : 0, line: way.line ? 1 : 0 } : full;
    const item = ctx.pickItem(ev.clientX, ev.clientY, wanted);
    if (!item) { ctx.status(t('section.picks.nothing', { need: wantedText() }), true); return; }
    if (pk.items.some((i) => i.key === item.key)) { ctx.status(t('section.picks.again'), true); return; }
    if (done) { let i = pk.items.length - 1; while (i >= 0 && pk.items[i].kind !== item.kind) i--; pk.items.splice(i, 1); }
    pk.items.push(item);
    solve();
    if (!pk.collect) ctx.status(t('section.picks.done')); else say();
    render(); ctx.changed();
  }
  /** A chip's ×: that pick goes and picking goes on. */
  function drop(i) {
    pk.items.splice(i, 1); pk.collect = true; pk.why = ''; st.picking = false;
    say(); apply(); render(); ctx.changed();
  }
  function pickRows() {
    const b = (way) => el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm' + (pk.collect && pk.way === way ? ' is-primary' : ''), 'aria-pressed': String(pk.collect && pk.way === way),
      title: t('section.picks.way.' + way + '.title'), 'data-section-through': way, onclick: () => through(way) }, t('section.picks.way.' + way));
    const rows = [el('div', { className: 'pc-section-row pc-section-ways' }, el('span', { className: 'k' }, t('section.picks.label')), ...WAYS.map(b))];
    if (!pk.way) return rows;
    if (pk.items.length) rows.push(el('ul', { className: 'pc-section-chips', 'data-section-chips': '' }, ...pk.items.map((item, i) => el('li', { className: 'pc-chip', dataset: { sectionChip: item.kind } },
      el('span', {}, item.label),
      el('button', { type: 'button', className: 'pc-chip-x', title: t('section.picks.remove', { item: item.label }), 'aria-label': t('section.picks.remove', { item: item.label }), 'data-section-unpick': String(i), onclick: () => drop(i) }, '×')))));
    if (pk.collect) rows.push(el('p', { className: 'pc-note', 'data-section-need': '' }, wantedText()), el('p', { className: 'pc-note' }, t('section.picks.hint')));
    if (pk.why) rows.push(el('p', { className: 'pc-note is-bad', role: 'alert', 'data-section-why': '' }, pk.why));
    return rows;
  }

  function arm() {
    if (pk.collect) clearPicks();
    st.picking = !st.picking;
    apply();
    ctx.status(st.picking ? t('section.pick.hint') : '', st.picking);
    render(); ctx.changed();
  }
  /** A view click while picking a face: true when taken. */
  function pick(hit, ev) {
    if (st.active && pk.collect) { takeClick(ev); return true; }
    if (!st.active || !st.picking) return false;
    try {
      const f = ctx.facePlane(hit);
      st.face = f; st.picking = false; clearPicks(); ctx.status('');
      setBase('face');
    } catch (e) { ctx.status(e.message, true); }
    ctx.changed();
    return true;
  }
  function start() {
    const why = ctx.blocked();
    if (why) { ctx.status(why); return; }
    st.active = true; st.picking = false; clearPicks();
    if (st.base === 'view') st.depth = 0;
    else if (st.base !== 'face') { st.n = SECTION_BASES[st.base]; middle(); }
    apply(); render(); ctx.changed();
  }
  function stop() {
    if (!st.active) return;
    st.active = false; st.picking = false; acc = 0; clearPicks();
    if (atEnd) { atEnd = ''; ctx.status(''); }
    apply(); render(); ctx.changed();
  }
  /** The model changed (rebuild, assembly moves): keep the plane, refresh the slider's ends. */
  function refresh() {
    if (!st.active) return;
    if (pk.way && pk.stamp !== ctx.stamp?.()) { pk.items = []; pk.why = ''; pk.stamp = ctx.stamp?.(); if (!pk.collect) pk.way = null; }   // picks of the old shape go; the plane stays
    apply(); render();
  }
  /** MW.1597: the card as it stands, for restore() to put back after an assistant has shown a spot. */
  const save = () => ({ ...st, n: [...st.n], face: st.face ? { ...st.face } : null, picking: false, picks: { way: pk.way, items: [...pk.items] } });
  function restore(s) { const { picks, ...rest } = s; Object.assign(st, rest, { picking: false }); Object.assign(pk, { way: picks?.way ?? null, items: [...(picks?.items || [])], collect: false, why: '', stamp: ctx.stamp?.() }); acc = 0; atEnd = ''; apply(); render(); ctx.changed(); }
  /** MW.1597: open the card on a base plane at c (flip: cut away the other side), as if the person had set it. */
  function planeAt(base, c, flip) { clearPicks(); Object.assign(st, { active: true, picking: false, base, n: SECTION_BASES[base], c, flip, caps: true }); apply(); render(); ctx.changed(); }
  function keydown(e) {
    if (!st.active) return false;
    if (stepKey(e)) return true;
    if (e.key !== 'Escape') return false;
    if (pk.collect) { cancelPicks(); return true; }
    if (st.picking) { arm(); return true; }
    stop(); return true;
  }
  return { start, stop, toggle: () => (st.active ? stop() : start()), pick, keydown, step, refresh, save, restore, planeAt, get active() { return st.active; }, get picking() { return st.picking || pk.collect; }, state: st, picks: pk };
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * named-spots-ui.js — named spots (0.14 MW.270): putting one on the part, the flags in the view, the card of a spot and what it can
 * do (put back on the surface, pick again, a hole at it, the table). The data and the checks are named-spots.js.
 *
 *   createSpots(ctx) → { picking, start(id?), cancel(), keydown(e), pick(hit, ev), nameAt(hit, ev), refresh(), redraw(), update(),
 *                        panel(f, grid, out), stateOf(id), list() }
 * The face, edge or corner under a click, and the little name box, are the ones the notes use (notes-ui.js).
 */
import * as NS from './named-spots.js';
import * as P from './part.js';
import * as S from './sketch.js';
import * as TR from './topo-refs.js';
import * as V from './vec.js';
import { planeFrame } from './kernel.js';
import { refForName } from './brep.js';
import { t } from './i18n.js';

const NAME_MAX = 60;
const cleanName = (s) => String(s ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, NAME_MAX);

export function createSpots(ctx) {
  const { view, THREE, el } = ctx;
  const st = { pick: null, states: new Map() };
  let layer = null;

  const part = () => ctx.part();
  const spot = (id) => { const f = P.featureById(part(), id); return NS.isSpot(f) ? f : null; };
  const built = (f) => ctx.regen()?.results.get(f.id)?.status === 'ok';
  const nameOf = (id) => P.featureById(part(), id)?.name || '';
  const num = (v) => V.fmt(v, 3);
  const stateWord = (s) => t(s ? 'spots.state.' + s.state : 'spots.state.not_built');

  /** What the card and the tree say of a spot that is off its surface. */
  function words(s) {
    if (!s || s.state === 'on') return '';
    const bits = [t(s.state === 'lost' ? 'spots.warn.lost' : 'spots.warn.moved')];
    if (s.distance !== null) bits.push(t('spots.warn.distance', { d: num(s.distance) }));
    if (s.since) bits.push(t('spots.warn.since', { name: nameOf(s.since) }));
    return bits.join(' ');
  }

  // ---------------------------------------------------------------- after a rebuild
  function refresh() {
    st.states = new Map();
    const regen = ctx.regen();
    for (const f of regen ? NS.spotsOf(part()) : []) {
      if (!built(f)) continue;
      const s = NS.spotState(f, regen, part());
      st.states.set(f.id, s);
      if (s.state === 'on') f.spot.last = [...s.pos];   // where it was last on the part (no undo step, no rebuild)
      else regen.results.get(f.id).warning = words(s);
    }
    redraw();
  }

  // ---------------------------------------------------------------- the flags in the view
  function project(p) {
    const r = view.canvas.getBoundingClientRect(), v = new THREE.Vector3(p[0], p[1], p[2]).project(view.camera);
    if (v.z < -1 || v.z > 1) return null;
    return { x: (v.x + 1) / 2 * r.width, y: (1 - v.y) / 2 * r.height, cx: r.left + (v.x + 1) / 2 * r.width, cy: r.top + (1 - v.y) / 2 * r.height };
  }
  function redraw() {
    if (!layer) {
      if (!st.states.size) return;
      layer = el('div', { className: 'pc-spots-layer', 'data-spots-layer': '' });
      ctx.stage.append(layer);
    }
    const have = new Map([...layer.children].map((b) => [b.dataset.spot, b]));
    for (const [id, s] of ctx.inModel() ? st.states : []) {
      if (!spot(id)) continue;
      let b = have.get(id);
      if (!b) {
        b = el('button', { type: 'button', className: 'pc-spot-flag', 'data-spot': id });
        b.addEventListener('click', (e) => { e.stopPropagation(); ctx.select(id); });
        layer.append(b);
      }
      have.delete(id);
      const warn = s.state !== 'on', label = nameOf(id) + (warn ? ': ' + words(s) : '');
      b.replaceChildren(el('i', { className: 'bi bi-' + (warn ? 'exclamation-triangle-fill' : 'flag-fill'), 'aria-hidden': 'true' }), el('span', {}, nameOf(id)));   // i18n-ignore: icon class name
      b.classList.toggle('is-warn', warn);
      b.classList.toggle('is-sel', ctx.selected() === id);
      b.dataset.state = s.state;
      b.title = label;
      b.setAttribute('aria-label', label);
    }
    for (const b of have.values()) b.remove();
    update();
  }
  function update() {
    if (!layer) return;
    const shown = ctx.inModel();
    for (const b of layer.children) {
      const s = shown && st.states.get(b.dataset.spot), at = s && project(s.pos);
      if (!at) { b.style.display = 'none'; continue; }
      b.style.display = ''; b.style.left = at.x + 'px'; b.style.top = at.y + 'px';
    }
  }

  // ---------------------------------------------------------------- putting a spot on the part
  function start(id = null) {
    if (st.pick && st.pick.id === id) return cancel();
    if (!ctx.named()) { ctx.status(t('spots.need_body')); return; }
    st.pick = { id };
    ctx.status(id ? t('spots.pick_again_start', { name: nameOf(id) }) : t('spots.start'), true);
    ctx.focusStage();
  }
  function cancel() { if (!st.pick) return false; st.pick = null; view.setHover(null); ctx.status(t('spots.cancelled')); return true; }
  const keydown = (e) => e.key === 'Escape' && cancel();

  /** A step made after the spot gave what it is on: the spot goes after it, unless something made from the spot is in between. */
  function afterAnchor(f) {
    const last = Math.max(-1, ...NS.anchorFeatures(f.spot).map((id) => P.indexOf(part(), id)));
    return last <= P.indexOf(part(), f.id) || P.moveFeature(part(), f.id, last).ok;
  }
  function place(id, p, on, label) {
    let ordered = true;
    ctx.commit(label, () => {
      const f = spot(id);
      f.p = [...p]; f.spot.on = on; delete f.spot.last;
      ordered = afterAnchor(f);
    });
    ctx.select(id);
    if (!ordered) ctx.status(t('spots.stays_early', { name: nameOf(id) }), true);
  }
  function create(tg, name) {
    let made = null;
    ctx.commit(t('spots.undo.add'), () => {
      let n = NS.spotsOf(part()).length + 1;
      while (!name && part().features.some((f) => f.name === t('spots.default_name', { n }))) n++;
      made = P.addFeature(part(), 'point', { name: name || t('spots.default_name', { n }), mode: 'xyz', p: [...tg.at], spot: { on: tg.on, tol: NS.SPOT_TOL } });
    });
    ctx.select(made.id);
    ctx.status(t('spots.added', { name: made.name }));
  }
  function askName(tg, ev) {
    ctx.nameBox({ x: ev?.clientX ?? 200, y: ev?.clientY ?? 200, label: t('spots.name'), placeholder: t('spots.name.placeholder'), maxLength: NAME_MAX, onKeep: (v) => create(tg, cleanName(v)) });
  }
  function pick(h, ev) {
    if (!st.pick) return false;
    const tg = ctx.target(h, ev);
    if (!tg) { ctx.status(t('spots.nowhere'), true); return true; }
    const { id } = st.pick;
    st.pick = null; view.setHover(null);
    if (id && spot(id)) { place(id, tg.at, tg.on, t('spots.undo.pick')); ctx.status(t('spots.moved_to', { name: nameOf(id) })); } else askName(tg, ev);
    return true;
  }
  function nameAt(h, ev) {
    const tg = ctx.target(h, ev);
    if (tg) askName(tg, ev); else ctx.status(t('spots.nowhere'), true);
  }

  // ---------------------------------------------------------------- what the card does
  function back(id) {
    const f = spot(id), fix = f && NS.putBack(f, ctx.regen());
    if (!fix) { ctx.status(t('spots.no_surface'), true); return; }
    place(id, fix.p, fix.on, t('spots.undo.back'));
  }
  /** The flat face a spot is on and the frame of a sketch on it, or null (a hole needs both). */
  function flatOf(f) {
    const regen = ctx.regen();
    const rec = f.spot.on.kind === 'face' && regen ? TR.find('face', TR.tables(regen), f.spot.on.ref) : null;
    if (!rec || rec.type !== 'plane' || !rec.n) return null;
    const plane = refForName(rec.name), frame = planeFrame(plane, regen, part());
    return frame ? { rec, plane, frame } : null;
  }
  function holeHere(id) {
    const f = spot(id), s = st.states.get(id), on = f && s?.state === 'on' ? flatOf(f) : null;
    if (!on) { ctx.status(t('spots.hole.needs'), true); return; }
    let hole = null;
    ctx.commit(t('spots.undo.hole'), () => {
      const sk = S.newSketch(), [x, y] = V.toPlane(on.frame, s.pos);
      S.byId(sk, S.addPoint(sk, x, y)).spot = id;
      const sf = P.addFeature(part(), 'sketch', { plane: on.plane, sketch: sk });
      hole = P.addFeature(part(), 'hole', { sketch: sf.id, through: true, ...(V.dot(on.frame.n, on.rec.n) < 0 ? { reverse: true } : {}) });
    });
    ctx.select(hole.id);
    ctx.status(t('spots.hole.added', { name: nameOf(id) }));
  }

  /** Every spot of the part: { id, name, pos, state } (a spot that is not built has its stored place). */
  const list = () => NS.spotsOf(part()).map((f) => { const s = st.states.get(f.id); return { id: f.id, name: f.name, pos: s ? s.pos : f.spot.last || f.p, state: stateWord(s), key: s?.state || 'not_built' }; });
  const head = () => [t('spots.table.name'), 'X', 'Y', 'Z', t('spots.table.state')];
  function copy() {
    const text = NS.spotsText(head(), list());
    Promise.resolve(navigator.clipboard?.writeText(text)).then(() => ctx.status(t('spots.copied')), () => ctx.status(t('spots.copy_failed'), true));
  }
  function table(cur) {
    const rows = list().map((r) => {
      const tr = el('tr', { className: (r.key === 'on' ? '' : 'is-warn') + (r.id === cur ? ' is-sel' : ''), 'data-spot-row': r.id });
      const b = el('button', { type: 'button', className: 'pc-linkbtn', onclick: () => ctx.select(r.id) }, r.name);
      tr.append(el('td', {}, b), ...r.pos.map((v) => el('td', { className: 'num' }, num(v))), el('td', {}, r.state));
      return tr;
    });
    return el('table', { className: 'pc-spots-table', 'data-spots-table': '' },
      el('thead', {}, el('tr', {}, ...head().map((h) => el('th', { scope: 'col' }, h)))), el('tbody', {}, ...rows));
  }

  /** The Properties card of a named spot. */
  function panel(f, grid, out) {
    const s = st.states.get(f.id);
    const line = (label, value, attr) => grid.push(el('span', { className: 'k' }, label), el('span', { className: 'v', ...(attr ? { [attr]: '' } : {}) }, value));
    line(t('spots.card.state'), stateWord(s), 'data-spot-state');
    if (s) {
      line(t('spots.card.at'), s.pos.map(num).join(', '), 'data-spot-at');
      if (s.state !== 'on' && s.distance !== null) line(t('spots.card.distance'), t('spots.card.mm', { d: num(s.distance) }), 'data-spot-distance');
      if (s.since) line(t('spots.card.since'), nameOf(s.since), 'data-spot-since');
    }
    grid.push(...ctx.field(t('spots.card.tol'), ctx.numInput(f.spot.tol, (v) => ctx.setFeature(f.id, t('spots.undo.tol'), (g) => { g.spot.tol = v; }), { key: f.id + '.spottol', min: NS.TOL_MIN, max: NS.TOL_MAX })));
    grid.push(el('span', { className: 'span pc-muted' }, t('spots.card.tol_note')));
    out.push(el('div', { className: 'pc-props' }, ...grid)); grid.length = 0;   // the state first, then what can be done
    const canHole = s?.state === 'on' && !!flatOf(f);
    out.push(el('div', { className: 'pc-actions' },
      ctx.btn(t('spots.card.back'), () => back(f.id), 'pc-btn btn-xs-cc ' + (s && s.state !== 'on' ? 'btn-plot is-primary' : 'btn-line'), { disabled: !s || s.state === 'on' || s.distance === null, 'data-spot-back': '' }),
      ctx.btn(t('spots.card.pick'), () => start(f.id), 'pc-btn btn-line btn-xs-cc', { 'data-spot-pick': '' }),
      ctx.btn(t('spots.card.hole'), () => holeHere(f.id), 'pc-btn btn-line btn-xs-cc', { disabled: !canHole, title: canHole ? t('spots.card.hole.title') : t('spots.hole.needs'), 'data-spot-hole': '' })));
    out.push(table(f.id), el('div', { className: 'pc-actions' }, ctx.btn(t('spots.card.copy'), copy, 'pc-btn btn-line btn-xs-cc', { 'data-spot-copy': '' })));
  }

  return {
    get picking() { return !!st.pick; }, start, cancel, keydown, pick, nameAt, refresh, redraw, update, panel, list,
    stateOf: (id) => st.states.get(id) || null,
  };
}

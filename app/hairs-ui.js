/* SPDX-License-Identifier: Apache-2.0 */
/**
 * hairs-ui.js — Views › Curvature hairs (0.14 MW.528): short lines standing on the part's faces that show how tightly they bend
 * (analysis.js curvatureHairs). Long where it bends tightly, a dot only where flat; convex hairs point out of the part, concave
 * ones into it. A card over the stage: Density, Scale (auto or a number), Mean or Largest, and the largest bending found as a
 * radius. On the selected faces, or the whole part when none is selected. Display only: nothing is saved or changed; it may be
 * on together with any colour map. It is made again after a rebuild, and when the selection changes.
 *
 *   createHairs(ctx) → { active, toggle(), stop(), refresh(), state }
 *   ctx = { view, el, stage, status, changed(), blocked() → '' | why, mesh() → the part's mesh | null, faces() → the face records,
 *           selected() → Set of face indices | null, THREE, color(token) → [r, g, b], units() }
 */
import { curvatureHairs } from './analysis.js';
import { isInch, perOf, markFor } from './drawing-units.js';
import { t } from './i18n.js';

const DENSITY = { coarse: 12, medium: 25, fine: 50 };   // hairs along the part's diagonal
const num = (v) => String(+v.toPrecision(3));

export function createHairs(ctx) {
  const { el } = ctx;
  const st = { active: false, density: 'medium', auto: true, scale: 1, measure: 'mean', res: null, key: '' };
  let card = null, timer = 0;
  const unit = () => { const u = ctx.units?.(); return isInch(u) ? { per: 25.4, mark: 'in' } : perOf(u) ? { per: perOf(u), mark: markFor(u) } : { per: 1, mark: 'mm' }; };   // 0.15 MW.620
  const keyOf = () => { const s = ctx.selected(); return s ? [...s].sort((a, b) => a - b).join(',') : ''; };

  function draw() {
    const mesh = st.active ? ctx.mesh() : null;
    if (!mesh) { st.res = null; ctx.view.setOverlay('curv-hairs', null); return; }
    const sel = ctx.selected();
    const r = curvatureHairs(mesh, { faces: ctx.faces(), faceSet: sel, across: DENSITY[st.density], scale: st.auto ? 'auto' : st.scale, measure: st.measure });
    st.res = r; st.sel = !!sel;
    const THREE = ctx.THREE, group = new THREE.Group();
    const segs = [[], []], dots = [];
    for (let i = 0; i < r.count; i++) {
      const f = [r.feet[i * 3], r.feet[i * 3 + 1], r.feet[i * 3 + 2]], e = [r.ends[i * 3], r.ends[i * 3 + 1], r.ends[i * 3 + 2]];
      dots.push(new THREE.Vector3(...f));
      segs[r.clipped[i] ? 1 : 0].push(new THREE.Vector3(...f), new THREE.Vector3(...e));
    }
    [['--ink', 0], ['--layer-ochre', 1]].forEach(([tok, k]) => {
      if (!segs[k].length) return;
      const line = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(segs[k]), new THREE.LineBasicMaterial({ color: new THREE.Color(...ctx.color(tok)), depthTest: false, transparent: true }));
      line.renderOrder = 18; line.userData.hairKind = k ? 'clipped' : 'hairs'; group.add(line);
    });
    if (dots.length) {
      const pts = new THREE.Points(new THREE.BufferGeometry().setFromPoints(dots), new THREE.PointsMaterial({ color: new THREE.Color(...ctx.color('--layer-green')), size: 4, sizeAttenuation: false, depthTest: false, transparent: true }));
      pts.renderOrder = 19; group.add(pts);
    }
    group.userData.curvHairs = { count: r.count, clipped: r.clippedCount, thinned: r.thinned, radius: r.radius, scale: r.scale, spacing: r.spacing, measure: st.measure, selection: !!sel, feet: r.feet, ends: r.ends };
    ctx.view.setOverlay('curv-hairs', group);
  }

  function render() {
    if (!st.active) { card?.remove(); card = null; return; }
    if (!card) { card = el('div', { className: 'pc-measure pc-section pc-draft', role: 'region', 'data-hairs': '' }); ctx.stage.append(card); }
    card.setAttribute('aria-label', t('hairs.title'));
    const sel = (aria, key, opts, val, on) => { const s = el('select', { className: 'pc-select', 'aria-label': aria, ...key }, ...opts.map(([v, l]) => el('option', { value: v, selected: v === val }, l))); s.addEventListener('change', () => on(s.value)); return s; };
    const head = el('div', { className: 'pc-measure-head' }, el('strong', {}, t('hairs.title')), el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-hairs-close': '', title: t('draft.close.title'), onclick: stop }, t('draft.close')));
    const dens = sel(t('hairs.density'), { 'data-hairs-density': '' }, Object.keys(DENSITY).map((k) => [k, t('hairs.density.' + k)]), st.density, (v) => { st.density = v; draw(); render(); });
    const meas = sel(t('hairs.measure'), { 'data-hairs-measure': '' }, [['mean', t('hairs.measure.mean')], ['max', t('hairs.measure.max')]], st.measure, (v) => { st.measure = v; draw(); render(); });
    const scl = sel(t('hairs.scale'), { 'data-hairs-scale-mode': '' }, [['auto', t('hairs.scale.auto')], ['number', t('hairs.scale.number')]], st.auto ? 'auto' : 'number', (v) => { st.auto = v === 'auto'; draw(); render(); });
    const rows = [head, el('div', { className: 'pc-section-row' }, el('span', { className: 'k' }, t('hairs.density')), dens),
      el('div', { className: 'pc-section-row' }, el('span', { className: 'k' }, t('hairs.scale')), scl)];
    if (!st.auto) {
      const uk = unit(), k2 = uk.per * uk.per, words = uk.mark === 'mm' ? t('hairs.scale.value') : t('hairs.scale.value_u', { u: uk.mark }), shown = () => String(+(st.scale / k2).toPrecision(4));   // 0.15 MW.620: in the part's unit
      const n = el('input', { type: 'number', className: 'pc-input', step: 'any', value: shown(), 'aria-label': words, 'data-hairs-scale': '' });
      n.addEventListener('change', () => { const v = Number(n.value); if (v > 0 && Number.isFinite(v)) { st.scale = v * k2; draw(); render(); } else n.value = shown(); });
      rows.push(el('div', { className: 'pc-section-row' }, el('span', { className: 'k' }, words), n));
    }
    rows.push(el('div', { className: 'pc-section-row' }, el('span', { className: 'k' }, t('hairs.measure')), meas));
    const r = st.res, u = unit();
    const lines = [];
    if (!r || !r.count) lines.push(t('hairs.none'));
    else {
      lines.push(t(st.sel ? 'hairs.count.faces' : 'hairs.count', { n: r.count }));
      lines.push(Number.isFinite(r.radius) ? t('hairs.radius', { r: num(r.radius / u.per) + ' ' + u.mark }) : t('hairs.flat'));
      lines.push(t('hairs.length', { s: num(r.scale / (u.per * u.per)), u: u.mark }));
      if (r.clippedCount) lines.push(t('hairs.clipped', { n: r.clippedCount }));
      if (r.thinned) lines.push(t('hairs.thinned', { n: r.count, s: num(r.spacing / u.per) + ' ' + u.mark }));
    }
    rows.push(el('p', { className: 'pc-note', 'data-hairs-note': '', dataset: { hairsCount: String(r?.count || 0), hairsRadius: r && Number.isFinite(r.radius) ? String(+r.radius.toPrecision(4)) : '', hairsClipped: String(r?.clippedCount || 0), hairsThinned: String(!!r?.thinned) } }, lines.join(' ')),
      el('p', { className: 'pc-note' }, t('hairs.note')));
    card.replaceChildren(...rows);
  }

  /** The selection can change without a rebuild: look every so often while the card is open. */
  function watch(on) {
    clearInterval(timer); timer = 0;
    if (on) timer = setInterval(() => { if (!st.active) return; const k = keyOf(); if (k !== st.key) { st.key = k; draw(); render(); } }, 250);
  }
  function start() {
    const why = ctx.blocked();
    if (why) { ctx.status(why); return; }
    if (!ctx.mesh()) { ctx.status(t('draft.no_part')); return; }
    st.active = true; st.key = keyOf(); watch(true);
    draw(); render(); ctx.changed();
  }
  function stop() {
    if (!st.active) return;
    st.active = false; watch(false);
    draw(); render(); ctx.changed();
  }
  /** The part was rebuilt: make the hairs again. */
  function refresh() {
    if (!st.active) return;
    if (ctx.blocked()) { stop(); return; }
    st.key = keyOf(); draw(); render();
  }
  const toggle = () => (st.active ? stop() : start());
  return { start, stop, toggle, refresh, get active() { return st.active; }, state: st };
}

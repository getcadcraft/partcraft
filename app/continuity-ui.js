/* SPDX-License-Identifier: Apache-2.0 */
/**
 * continuity-ui.js — Evaluate › Check continuity of the part (0.15 MW.641): a card over the stage. Tolerances for the gap, the angle and
 * the curvature (filled from nurbs TOL), the sharp-edge limit, and which class the edges should reach (tangent, or tangent with matching
 * curvature); Run measures every edge where two faces meet (solid-continuity.js), lists each miss in Problems (source
 * partcraft.continuity), and marks the edges in the view while the card is open: misses in ochre, edges that passed in green. Picking a
 * miss in Problems selects the edge and zooms to it. The settings stay for the session (the card closing does not reset them); after a
 * rebuild the check is run again with them. Display only: nothing is saved in the part.
 *
 *   createContinuity(ctx) → { active, toggle(), start(), stop(), refresh(), show(edge), problems(), state }
 *   ctx = { view, el, stage, status, changed(), blocked() → '' | why, build() → the part's regen | null, THREE, color(token) → [r, g, b],
 *           select(edgeIndex), problemsChanged() }
 */
import { TOL } from './nurbs/continuity.js';
import { solidEdgeReport, continuityProblems } from './solid-continuity.js';
import { t } from './i18n.js';

export const SRC_ID = 'partcraft.continuity';

export function createContinuity(ctx) {
  const { el } = ctx;
  const st = { active: false, gap: TOL.g0, angle: TOL.g1, dk: TOL.g2, sharp: 30, want: 'G1', res: null, ran: false, nothing: false, bad: '' };
  let card = null, probs = [];

  const tolOf = () => ({ ...TOL, g0: st.gap, g1: st.angle, g2: st.dk });

  function marks() {
    const r = st.res;
    if (!st.active || !r || !ctx.build()?.mesh?.edgeSegs) { ctx.view.setOverlay('cont-edges', null); return; }
    const mesh = ctx.build().mesh, bad = new Set(r.misses.map((m) => m.edge)), good = new Set(r.edges.filter((e) => !e.miss).map((e) => e.edge));
    const THREE = ctx.THREE, group = new THREE.Group(), segs = [[], []];
    for (let k = 0; k < mesh.segEdge.length; k++) {
      const e = mesh.segEdge[k], which = bad.has(e) ? 1 : good.has(e) ? 0 : -1;
      if (which < 0) continue;
      segs[which].push(new THREE.Vector3(mesh.edgeSegs[k * 6], mesh.edgeSegs[k * 6 + 1], mesh.edgeSegs[k * 6 + 2]), new THREE.Vector3(mesh.edgeSegs[k * 6 + 3], mesh.edgeSegs[k * 6 + 4], mesh.edgeSegs[k * 6 + 5]));
    }
    [['--layer-green', 0, 'ok'], ['--layer-ochre', 1, 'miss']].forEach(([tok, k, kind]) => {
      if (!segs[k].length) return;
      const line = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(segs[k]), new THREE.LineBasicMaterial({ color: new THREE.Color(...ctx.color(tok)), depthTest: false, transparent: true }));
      line.renderOrder = 18 + k; line.userData.contKind = kind; group.add(line);
    });
    group.userData.continuity = { misses: r.misses.length, ok: good.size, sharp: r.sharp, faceted: r.faceted, missEdges: [...bad] };
    ctx.view.setOverlay('cont-edges', group);
  }

  function run() {
    const build = ctx.build();
    st.bad = ''; st.nothing = false;
    const n = (v) => Number(v);
    if (![st.gap, st.angle, st.dk, st.sharp].every((v) => Number.isFinite(n(v)) && n(v) >= 0)) { st.bad = t('cont.bad'); st.res = null; probs = []; marks(); ctx.problemsChanged(); return; }
    if (!build || !build.mesh || !build.faces?.length || !build.edges?.length) { st.nothing = true; st.res = null; st.ran = true; probs = []; marks(); ctx.problemsChanged(); return; }
    st.res = solidEdgeReport(build, { tol: tolOf(), sharpDeg: st.sharp, want: st.want });
    st.ran = true;
    probs = continuityProblems(st.res, { source: SRC_ID });
    marks(); ctx.problemsChanged();
  }

  function render() {
    if (!st.active) { card?.remove(); card = null; return; }
    if (!card) { card = el('div', { className: 'pc-measure pc-section pc-draft', role: 'region', 'data-continuity': '' }); ctx.stage.append(card); }
    card.setAttribute('aria-label', t('cont.title'));
    const head = el('div', { className: 'pc-measure-head' }, el('strong', {}, t('cont.title')), el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-continuity-close': '', title: t('draft.close.title'), onclick: stop }, t('draft.close')));
    const num = (key, label, unit, min) => {
      const i = el('input', { type: 'number', className: 'pc-input', min: String(min ?? 0), step: 'any', inputMode: 'decimal', value: String(st[key]), 'aria-label': label, ['data-continuity-' + key]: '' });
      i.addEventListener('change', () => { const v = Number(i.value); if (i.value !== '' && Number.isFinite(v) && v >= 0) st[key] = v; else i.value = String(st[key]); });
      return el('div', { className: 'pc-section-row' }, el('span', { className: 'k' }, label + ' (' + unit + ')'), i);
    };
    const want = el('select', { className: 'pc-select', 'aria-label': t('cont.want'), 'data-continuity-want': '' },
      ...[['G1', t('cont.want.g1')], ['G2', t('cont.want.g2')]].map(([v, l]) => el('option', { value: v, selected: v === st.want }, l)));
    want.addEventListener('change', () => { st.want = want.value; });
    const runBtn = el('button', { type: 'button', className: 'pc-btn btn-plot btn-xs-cc is-primary', 'data-continuity-run': '', onclick: () => { run(); render(); } }, t('cont.run'));
    const rows = [head,
      el('div', { className: 'pc-section-row' }, el('span', { className: 'k' }, t('cont.want')), want),
      num('gap', t('cont.gap'), 'mm'), num('angle', t('cont.angle'), '°'), num('dk', t('cont.dk'), '1/mm'), num('sharp', t('cont.sharp'), '°'),
      el('p', { className: 'pc-note' }, t('cont.sharp.note')), runBtn];
    const r = st.res, lines = [];
    if (st.bad) lines.push(st.bad);
    else if (st.nothing) lines.push(t('cont.nothing'));
    else if (r) {
      lines.push(t('cont.result', { n: r.checked, m: r.misses.length, s: r.sharp }));
      if (r.faceted) lines.push(t('cont.faceted'));
      else if (r.want === 'G2' && r.unmeasured) lines.push(t('cont.unmeasured', { n: r.unmeasured }));
      if (r.skipped) lines.push(t('cont.skipped', { n: r.skipped }));
    }
    rows.push(el('p', { className: 'pc-note', 'data-continuity-note': '', dataset: { misses: String(r ? r.misses.length : ''), checked: String(r ? r.checked : ''), sharp: String(r ? r.sharp : ''), faceted: String(!!r?.faceted), nothing: String(st.nothing) } }, lines.join(' ')));
    if (r && r.misses.length) {
      const list = el('ul', { className: 'pc-note', 'data-continuity-list': '' });
      for (const m of r.misses.slice(0, 40)) {
        const what = m.miss === 'g0' ? t('cont.line.g0', { gap: +m.gap.toPrecision(4) }) : m.miss === 'g1' ? t('cont.line.g1', { angle: m.angle.toFixed(1) }) : t('cont.line.g2', { dk: +m.dk.toPrecision(4) });
        list.append(el('li', {}, el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-continuity-edge': String(m.edge), onclick: () => show(m.edge) }, m.faces.join(' / ') + ': ' + what)));
      }
      rows.push(list);
    }
    rows.push(el('p', { className: 'pc-note' }, t('cont.note')));
    card.replaceChildren(...rows);
  }

  /** Select the edge and bring the view to it (a Problems line, or a line of the card). */
  function show(edge) {
    const b = ctx.build(), e = b?.edges?.[edge];
    if (!e) return false;
    ctx.select(edge);
    const cam = ctx.view.camState(), len = Math.max(e.len || 0, 1);
    const target = e.at, dir = [cam.eye[0] - cam.target[0], cam.eye[1] - cam.target[1], cam.eye[2] - cam.target[2]];
    const d = Math.hypot(...dir) || 1;
    ctx.view.moveTo({ ...cam, target, eye: [target[0] + dir[0] / d * 100, target[1] + dir[1] / d * 100, target[2] + dir[2] / d * 100], half: Math.max(len * 0.75, 8) }, 250);
    return true;
  }

  function start() {
    const why = ctx.blocked();
    if (why) { ctx.status(why); return; }
    st.active = true;
    run(); render(); ctx.changed();
  }
  function stop() {
    if (!st.active) return;
    st.active = false; st.res = null; probs = [];
    marks(); render(); ctx.problemsChanged(); ctx.changed();
  }
  /** The part was rebuilt: measure again with the same settings. */
  function refresh() {
    if (!st.active) return;
    if (ctx.blocked()) { stop(); return; }
    if (st.ran) run();
    render();
  }
  const toggle = () => (st.active ? stop() : start());
  return { start, stop, toggle, refresh, show, problems: () => probs, get active() { return st.active; }, state: st };
}

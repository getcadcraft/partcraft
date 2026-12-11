/* SPDX-License-Identifier: Apache-2.0 */
/**
 * hinge-check-ui.js — 0.14 MW.460: what Properties shows under a printed hinge besides its numbers: the click-on clip's or the living strip's strain beside the typed
 * allowed strain (red when over), the print direction of a living hinge, and "Check for printing" with its lines; a click on a line lights the place in the view.
 *   hingeNotes(f, { el, R })            → [elements] the strain figures
 *   hingeCheckBox(f, ctx)               → one element: the three inputs' values, the button, the list. ctx = { el, R, part, regen, view, numInput, field, set }
 *   clearHingePlace(view)               puts the marker out
 */
import { THREE } from './view3d.js';
import { t } from './i18n.js';
import * as V from './vec.js';
import { planeFrame } from './kernel.js';
import { clickonFacts, livingFacts, hingeCheck } from './hardware.js';

const OVERLAY = 'hinge-check';
let shown = false;
export function clearHingePlace(view) { if (shown && view?.setOverlay) { shown = false; view.setOverlay(OVERLAY, null); view.render?.(); } }

/** The hinge's own frame point (pin along x, z up from the plane) as a world point: turn about the normal, move to the point, mirror when it is a cut or reversed, plane frame. */
export function hingeWorld(f, frame, p) {
  const a = (f.angle || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const u = p[0] * c - p[1] * s + f.at[0], v = p[0] * s + p[1] * c + f.at[1], w = (f.op === 'cut' || f.reverse) ? -p[2] : p[2];
  return V.add(frame.o, V.add(V.add(V.mul(frame.x, u), V.mul(frame.y, v)), V.mul(frame.n, w)));
}

export function hingeNotes(f, { el, R }) {
  const out = [];
  if (f.mode !== 'clickon' && f.mode !== 'living') return out;
  const note = (over, data, key, vars) => el('p', { className: 'pc-note' + (over ? ' is-over' : ''), dataset: data }, t(key, vars));
  if (f.mode === 'clickon') {
    const F = clickonFacts(f);
    if (Number.isFinite(F.strain)) {
      out.push(el('p', { className: 'pc-note', dataset: { clickonOpening: String(F.opening), clickonStrain: String(F.strain) } }, t('hardware.ui.facts.clickon', { opening: R(F.opening), pin: R(f.pin), narrower: R(F.narrower), thick: R(F.armThick), defl: R(F.deflection), strain: R(F.strain) })));
      if (f.allow > 0) out.push(note(F.over, { strainOver: F.over ? '1' : '0' }, F.over ? 'hardware.ui.strain_over' : 'hardware.ui.strain_ok', { allow: R(f.allow) }));
    }
  } else {
    const F = livingFacts(f);
    if (Number.isFinite(F.strain)) {
      out.push(el('p', { className: 'pc-note', dataset: { livingRadius: String(F.radius), livingStrain: String(F.strain) } }, t('hardware.ui.facts.living', { radius: R(F.radius), fold: R(F.fold), strain: R(F.strain) })));
      if (f.allow > 0) out.push(note(F.over, { strainOver: F.over ? '1' : '0' }, F.over ? 'hardware.ui.strain_over' : 'hardware.ui.strain_ok', { allow: R(f.allow) }));
    }
    out.push(el('p', { className: 'pc-note', dataset: { livingPrint: '1' } }, t('hardware.ui.living_print')));
  }
  return out;
}

export function hingeCheckBox(f, ctx) {
  const { el, R } = ctx;
  const least = ctx.part?.printClearance;
  const list = el('ul', { className: 'pc-hinge-lines', dataset: { hingeLines: '' } });
  const said = el('p', { className: 'pc-note', dataset: { hingeSaid: '' }, role: 'status' });
  const run = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { hingeCheck: '' } }, t('hardware.ui.check.btn'));
  const place = (line, row) => {
    for (const b of list.querySelectorAll('button')) b.classList.toggle('is-on', b === row);
    const { view } = ctx;
    if (!view?.setOverlay) return;
    let frame = null;
    try { frame = planeFrame(f.plane, ctx.regen, ctx.part); } catch { /* no frame: no marker */ }
    if (!frame) return;
    const w = hingeWorld(f, frame, line.at), g = new THREE.Group();
    const r = Math.max(0.6, Math.min(3, (line.size || 1) * 1.2));
    const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), new THREE.MeshBasicMaterial({ color: '#d33a2c', transparent: true, opacity: 0.85, depthTest: false }));
    ball.position.set(w[0], w[1], w[2]); ball.renderOrder = 12;
    g.add(ball);
    view.setOverlay(OVERLAY, g); shown = true; view.render?.();
    said.dataset.hingePlace = w.map((x) => +x.toFixed(3)).join(',');
  };
  run.addEventListener('click', () => {
    const lines = hingeCheck(f, { least });
    clearHingePlace(ctx.view);
    list.replaceChildren(...lines.map((ln) => {
      const key = 'hardware.check.' + ln.code + (ln.what ? '.' + ln.what : '');
      const b = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-hinge-line', dataset: { hingeLine: ln.code } }, t(key, { size: R(ln.size), min: R(ln.min), angle: R(ln.angle ?? 0) }));
      b.addEventListener('click', () => place(ln, b));
      return el('li', {}, b);
    }));
    list.dataset.count = String(lines.length);
    said.textContent = lines.length ? t('hardware.ui.check.found', { n: lines.length }) : t('hardware.ui.check.none');
    said.dataset.hingeState = lines.length ? 'lines' : 'none';
  });
  const gapNote = el('p', { className: 'pc-note', dataset: { hingeLeast: String(Number.isFinite(least) && least > 0 ? least : 2 * f.layer) } },
    t('hardware.ui.check.least', { gap: R(Number.isFinite(least) && least > 0 ? least : 2 * f.layer) }));
  const grid = el('div', { className: 'pc-props' },
    ...ctx.field(t('hardware.field.nozzle'), ctx.numInput(f.nozzle, (v) => ctx.set(t('hardware.undo.size'), (g) => { g.nozzle = v; }), { min: 0.05, key: f.id + '.nozzle' })),
    ...ctx.field(t('hardware.field.layer'), ctx.numInput(f.layer, (v) => ctx.set(t('hardware.undo.size'), (g) => { g.layer = v; }), { min: 0.01, key: f.id + '.layer' })),
    ...ctx.field(t('hardware.field.overhang'), ctx.numInput(f.overhang, (v) => ctx.set(t('hardware.undo.size'), (g) => { g.overhang = v; }), { min: 1, max: 89, key: f.id + '.overhang' })));
  return el('div', { className: 'pc-hinge-check', dataset: { hingeCheckBox: '' } },
    el('h3', { className: 'pc-h' }, t('hardware.ui.check.h')), grid, gapNote, el('div', { className: 'pc-actions' }, run), said, list);
}

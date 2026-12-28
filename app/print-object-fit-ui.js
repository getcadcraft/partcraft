/* SPDX-License-Identifier: Apache-2.0 */
/**
 * print-object-fit-ui.js: "Fit against the object" in Check for 3D printing (drawing-export-ui.js), and the window Show opens.
 * The calculation is object-fit.js; nothing here changes the part.
 *
 *   objectFitSection({ el, t, settings, refs, own, manifold, clearance() }) → { box, run(), last() → { result, ref } | null }
 *   openObjectFitWindow({ el, ask, view, loc }, { result, ref }, { testPiece: bool }) → 'testpiece' | 'cancel'
 */
import * as THREE from 'three';
import { objectFit, MAX_TRIS, PLAY_DEFAULT, PLAY_MAX_DEFAULT } from './object-fit.js';
import { fitWords as w } from './object-fit-words.js';

const nf = (loc, v, d = 2) => (Math.round(v * 10 ** d) / 10 ** d + 0).toLocaleString(loc());
const at3 = (loc, p) => ({ x: nf(loc, p[0], 1), y: nf(loc, p[1], 1), z: nf(loc, p[2], 1) });
const usable = (v) => Number.isFinite(v) && v >= 0 && v <= 100;

export function verdictText(loc, r) {
  const g = r.gap ? nf(loc, r.gap.distance) : '';
  if (r.verdict === 'nofit') return w('objfit.verdict.nofit', { v: nf(loc, r.overlap.volume, 1), d: nf(loc, r.overlap.places[0].depth) });
  if (r.verdict === 'tight') return w('objfit.verdict.tight', { g, play: nf(loc, r.play) });
  if (r.verdict === 'loose') return w('objfit.verdict.loose', { g, max: nf(loc, r.playMax) });
  return w('objfit.verdict.fits', { g });
}
/** The sentence about the way out: from above when that is blocked, else the way it comes out. */
export function wayText(loc, r) {
  const up = r.entry.dirs.find((d) => d.name === '+y');
  const say = (d) => (d.free ? w('objfit.free', { way: w('objfit.way.' + d.name) })
    : d.distance > 1e-6 ? w('objfit.blocked', { way: w('objfit.way.' + d.name), d: nf(loc, d.distance, 1) }) + ' ' + w('objfit.where', at3(loc, d.at))
      : w('objfit.blocked0', { way: w('objfit.way.' + d.name) }));
  if (up && !up.free) return r.entry.free ? say(up) + ' ' + say(r.entry) : say(up);
  return say(r.entry);
}

export function objectFitSection({ el, settings, refs, own, manifold, clearance, loc }) {
  const save = (k, v) => { settings[k] = v; try { const s = JSON.parse(localStorage.getItem('partcraft.settings') || '{}'); s[k] = v; localStorage.setItem('partcraft.settings', JSON.stringify(s)); } catch { /* this visit keeps it */ } };
  let typed = null, pick = 0, last = null, seq = 0;
  const playNow = () => (typed !== null ? typed : usable(clearance()) && clearance() > 0 ? clearance() : usable(settings.fitPlay) ? settings.fitPlay : PLAY_DEFAULT);
  let max = usable(settings.fitPlayMax) ? settings.fitPlayMax : PLAY_MAX_DEFAULT;
  const sel = el('select', { className: 'pc-select', dataset: { fitObject: '' } }, ...refs.map((r, i) => el('option', { value: String(i) }, r.name)));
  const play = el('input', { type: 'number', className: 'field-cc', min: '0', max: '100', step: '0.05', value: String(playNow()), title: w('objfit.play.tip'), dataset: { fitPlay: '' } });
  const playMax = el('input', { type: 'number', className: 'field-cc', min: '0', max: '100', step: '0.1', value: String(max), title: w('objfit.playmax.tip'), dataset: { fitPlayMax: '' } });
  const out = el('div', { role: 'status' });
  const box = el('div', { className: 'pc-print-objfit', dataset: { objectFit: '' } }, el('h3', { className: 'pc-h' }, w('objfit.h')),
    refs.length > 1 ? el('label', {}, w('objfit.object') + ' ', sel) : el('p', { className: 'pc-muted', dataset: { fitObjectName: '' } }, w('objfit.object') + ': ' + refs[0].name),
    el('p', {}, el('label', {}, w('objfit.play') + ' ', play), ' ', el('label', {}, w('objfit.playmax') + ' ', playMax)), out);
  const run = async () => {
    const my = ++seq, ref = refs[pick];
    last = null;
    out.replaceChildren(el('p', { className: 'pc-muted', dataset: { fitVerdict: 'checking' } }, w('objfit.checking')));
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
    if (my !== seq) return;
    if (play.value !== String(playNow()) && typed === null) play.value = String(playNow());
    let result;
    try { result = objectFit(manifold, own, ref.mesh, { play: playNow(), playMax: max }); } catch (e) {
      const text = e.code === 'too_big' ? w('objfit.err.too_big', { n: e.triangles.toLocaleString(loc()), max: MAX_TRIS.toLocaleString(loc()) }) : e.code === 'empty' ? w('objfit.err.empty') : w('objfit.err.other', { error: e.message || String(e) });
      out.replaceChildren(el('p', { dataset: { fitVerdict: 'error' } }, text));
      return;
    }
    last = { result, ref };
    const show = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { fitShow: '' } }, w('objfit.show'));
    show.addEventListener('click', () => box.dispatchEvent(new CustomEvent('objfit-show', { bubbles: true })));
    out.replaceChildren(...[
      el('p', { dataset: { fitVerdict: result.verdict, fitGap: result.gap ? String(result.gap.distance) : '', fitOverlap: String(result.overlap.volume) } }, verdictText(loc, result), result.gap && result.verdict !== 'nofit' ? ' ' + w('objfit.where', at3(loc, result.gap.at)) : ''),
      el('p', { dataset: { fitWay: result.entry.free ? 'free' : 'blocked' } }, wayText(loc, result)),
      result.estimated ? el('p', { className: 'pc-muted', dataset: { fitEstimated: '' } }, w('objfit.estimated')) : null,
      result.rests ? el('p', { className: 'pc-muted', dataset: { fitRests: '' } }, w('objfit.rests')) : null,
      el('p', {}, show)].filter(Boolean));
  };
  sel.addEventListener('change', () => { pick = Number(sel.value); run(); });
  play.addEventListener('change', () => { const v = play.value.trim() === '' ? NaN : Number(play.value); if (!usable(v)) { play.value = String(playNow()); return; } typed = v; save('fitPlay', v); run(); });
  playMax.addEventListener('change', () => { const v = playMax.value.trim() === '' ? NaN : Number(playMax.value); if (!usable(v)) { playMax.value = String(max); return; } max = v; save('fitPlayMax', v); run(); });
  return { box, run, last: () => last };
}

// ---------------------------------------------------------------- the view

const soup = (positions, color, order) => {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, depthTest: false, transparent: true, opacity: 0.6 }));
  mesh.renderOrder = order;
  mesh.raycast = () => {};
  return mesh;
};

function overlay(result, mesh) {
  const group = new THREE.Group();
  if (result.paint.tight) group.add(soup(result.paint.tight, 0xe8890c, 18));
  if (result.paint.overlap) group.add(soup(result.paint.overlap, 0xd01818, 19));
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], P = mesh.positions;
  for (let i = 0; i < P.length; i++) { const d = i % 3; lo[d] = Math.min(lo[d], P[i]); hi[d] = Math.max(hi[d], P[i]); }
  const mid = [0, 1, 2].map((d) => (lo[d] + hi[d]) / 2), size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 1);
  const dir = new THREE.Vector3(...result.entry.dir).normalize();
  const reach = Math.abs(dir.x) * (hi[0] - lo[0]) / 2 + Math.abs(dir.y) * (hi[1] - lo[1]) / 2 + Math.abs(dir.z) * (hi[2] - lo[2]) / 2;
  const arrow = new THREE.ArrowHelper(dir, new THREE.Vector3(...mid).addScaledVector(dir, reach), size * 0.6, result.entry.free ? 0x1f7a3a : 0xd01818, size * 0.16, size * 0.09);
  arrow.traverse((o) => { if (o.material) { o.material.depthTest = false; o.material.transparent = true; o.renderOrder = 20; o.raycast = () => {}; } });
  group.add(arrow);
  group.userData.objectFit = { overlap: result.paint.overlap?.length / 9 || 0, tight: result.paint.tight?.length / 9 || 0, arrow: result.entry.name, free: result.entry.free };
  return group;
}

/** Centre the camera on a place and turn it to look at it from the side its surface faces. */
function turnTo(view, place, extent) {
  const c = view.controls, cam = view.camera, p = new THREE.Vector3(...place.on);
  const n = new THREE.Vector3(...(place.normal || [0, 1, 0])).normalize().add(new THREE.Vector3(0.35, 0.55, 0.45)).normalize();
  const far = cam.position.distanceTo(c.target) || 500;
  c.target.copy(p);
  cam.position.copy(p).addScaledVector(n, far);
  cam.zoom = Math.max(0.01, Math.min((view.viewHalf || extent) / extent, 1000));
  cam.updateProjectionMatrix(); c.update(); view.render();
}

export async function openObjectFitWindow({ el, ask, view, loc }, { result: r, ref }, { testPiece = true } = {}) {
  view.setOverlay('object-fit', overlay(r, ref.mesh));
  const extent = (x) => Math.max(8, x.lo ? Math.max(x.hi[0] - x.lo[0], x.hi[1] - x.lo[1], x.hi[2] - x.lo[2]) * 1.5 : 8);
  const places = [
    ...r.overlap.places.map((p) => ({ ...p, kind: 'overlap', text: w('objfit.place.overlap', { d: nf(loc, p.depth), v: nf(loc, p.volume, 1), ...at3(loc, p.at) }) })),
    ...r.tight.map((p) => ({ ...p, kind: 'tight', text: w('objfit.place.tight', { g: nf(loc, p.gap), ...at3(loc, p.at) }) })),
  ];
  const rows = places.map((p) => {
    const b = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { fitRow: p.kind } }, p.text);
    b.addEventListener('click', () => turnTo(view, p, extent(p)));
    return el('li', {}, b);
  });
  const body = el('div', { className: 'pc-form', dataset: { fitWindow: r.verdict } },
    el('p', { dataset: { fitWindowVerdict: '' } }, verdictText(loc, r), r.gap && r.verdict !== 'nofit' ? ' ' + w('objfit.where', at3(loc, r.gap.at)) : ''),
    el('p', {}, wayText(loc, r)),
    el('p', { dataset: { fitHeld: '' } }, w('objfit.held', { near: nf(loc, r.held.near * 100, 0), mid: nf(loc, r.held.mid * 100, 0), play: nf(loc, r.play), max: nf(loc, r.playMax) })),
    r.estimated ? el('p', { className: 'pc-muted' }, w('objfit.estimated')) : null,
    r.rests ? el('p', { className: 'pc-muted' }, w('objfit.rests')) : null,
    el('h3', { className: 'pc-h' }, w('objfit.places.h')),
    rows.length ? el('ul', { dataset: { fitPlaceList: '' } }, ...rows) : el('p', { className: 'pc-muted' }, w('objfit.places.none')),
    el('h3', { className: 'pc-h' }, w('objfit.sides.h')),
    el('ul', { dataset: { fitSides: '' } }, ...['+x', '-x', '+y', '-y', '+z', '-z'].map((k) => el('li', { dataset: { fitSide: k } }, w('objfit.side.' + k) + ': ' + (r.sides[k] ? w('objfit.side.mm', { v: nf(loc, r.sides[k].play) }) : w('objfit.side.none'))))),
    el('h3', { className: 'pc-h' }, w('objfit.ways.h')),
    el('ul', { dataset: { fitWays: '' } }, ...r.entry.dirs.map((d) => el('li', { dataset: { fitWayRow: d.name, free: d.free ? '1' : '0' } }, d.free ? w('objfit.way.free', { way: w('objfit.way.' + d.name) })
      : w(d.distance > 1e-6 ? 'objfit.way.hit' : 'objfit.way.hit0', { way: w('objfit.way.' + d.name), d: nf(loc, d.distance, 1), ...at3(loc, d.at) })))),
    el('p', { className: 'pc-muted' }, w('objfit.legend')));
  queueMicrotask(() => body.closest('dialog')?.classList.add('pc-dialog-aside'));   // the window steps aside so the places show
  const can = testPiece && places.length;
  const key = await ask({ title: w('objfit.title', { name: ref.name }), body, buttons: [['cancel', w('objfit.close'), 'pc-btn btn-plot btn-xs-cc is-primary'], ...(can ? [['testpiece', w('objfit.testpiece'), 'pc-btn btn-line btn-xs-cc', w('objfit.testpiece.tip')]] : [])] });
  view.setOverlay('object-fit', null);
  return key;
}

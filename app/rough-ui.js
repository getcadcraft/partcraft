/* SPDX-License-Identifier: Apache-2.0 */
/**
 * rough-ui.js — 0.16 MW.1598: an assistant's rough sketch in the view (see-through faces, edges, size lines) and the bar over it:
 * Looks right, Change it, Remove. The sketch is a view overlay only (view3d.setOverlay): never picked, saved, exported or measured.
 * The work and the state are in rough-tools.js. DOM through ui-util el(); every word from the assistant or the person is text.
 *
 *   mountRough({ host: element, store, view(), docKey(), status(text, bad?) }) → { sync(), dispose() }
 */
import * as THREE from 'three';
import { el } from './ui-util.js';
import { t, has, fill } from "./i18n.js";
import { shapeMesh, sketchBox, NOTE_MAX } from './rough-tools.js';

export const ROUGH_OVERLAY = 'roughSketch';

// the English here is shown until a language file has the key
const EN = {
  'pc.rough.title': 'An assistant\u2019s rough sketch: {title}',
  'pc.rough.ok': 'Looks right',
  'pc.rough.change': 'Change it',
  'pc.rough.remove': 'Remove',
  'pc.rough.send': 'Send',
  'pc.rough.what': 'What should change?',
  'pc.rough.accepted': 'You said it looks right. The sketch stays, fainter, so you can compare.',
  'pc.rough.sent': 'Sent to the assistant: {words}',
  'pc.rough.note': 'This is not part of your part: it is not saved or exported. After \u201cChange it\u201d the assistant cannot change the part until it has read your words.',
};
const tr = (key, vars = {}) => (has(key) ? t(key, vars) : fill(EN[key], vars));

const V = (p) => new THREE.Vector3(p[0], p[1], p[2]);
const off = () => {};

/** A tag with words that keeps its size on screen whatever the zoom. */
function tag(text, at, color) {
  const canvas = document.createElement('canvas');
  const font = '600 26px system-ui, -apple-system, "Segoe UI", sans-serif';
  let g = canvas.getContext('2d');
  g.font = font;
  canvas.width = Math.ceil(g.measureText(text).width) + 20; canvas.height = 38;
  g = canvas.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, canvas.width, canvas.height);
  g.strokeStyle = color; g.lineWidth = 3; g.strokeRect(1.5, 1.5, canvas.width - 3, canvas.height - 3);
  g.font = font; g.textBaseline = 'middle'; g.fillStyle = '#111111'; g.fillText(text, 10, canvas.height / 2 + 1);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, depthWrite: false, transparent: true }));
  sprite.position.copy(V(at));
  sprite.renderOrder = 19; sprite.raycast = off; sprite.frustumCulled = false;
  sprite.userData.words = text;
  const size = new THREE.Vector2();
  sprite.onBeforeRender = (renderer, scene, camera) => {
    renderer.getSize(size);
    const perPx = camera.isOrthographicCamera ? (camera.top - camera.bottom) / camera.zoom / Math.max(1, size.y)
      : 2 * camera.position.distanceTo(sprite.position) * Math.tan((camera.fov * Math.PI) / 360) / Math.max(1, size.y);
    sprite.scale.set((canvas.width / 2) * perPx, (canvas.height / 2) * perPx, 1);
    sprite.updateMatrixWorld();
  };
  return sprite;
}

/** The sketch as scene objects. `colors` { own, cut, ink }; `dim` after Looks right. */
function buildGroup(sketch, colors, dim) {
  const group = new THREE.Group();
  const lines = (list, color, opacity) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(list, 3));
    const o = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthTest: false }));
    o.renderOrder = 17; o.raycast = off; o.frustumCulled = false;
    return o;
  };
  for (const s of sketch.shapes) {
    const m = shapeMesh(s), color = s.hole ? colors.cut : colors.own;
    const one = new THREE.Group();
    one.userData = { shape: s.kind, hole: s.hole };
    if (m.indices.length) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(m.positions, 3));
      geo.setIndex(m.indices);
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: dim ? 0.1 : 0.25, side: THREE.DoubleSide, depthWrite: false, depthTest: false }));
      mesh.renderOrder = 16; mesh.raycast = off; mesh.frustumCulled = false;
      one.add(mesh);
    }
    one.add(lines(m.lines, color, dim ? 0.45 : 1));
    group.add(one);
  }
  const box = sketchBox(sketch), reach = Math.hypot(...box.max.map((x, k) => x - box.min[k])) || 1;
  for (const s of sketch.sizes) {
    const d = V(s.to).sub(V(s.from)), len = d.length();
    const pts = [...s.from, ...s.to];
    if (len > 0) {   // a short cross tick at each end
      d.normalize();
      const side = new THREE.Vector3().crossVectors(d, Math.abs(d.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize().multiplyScalar(reach * 0.02);
      for (const p of [s.from, s.to]) pts.push(...V(p).add(side).toArray(), ...V(p).sub(side).toArray());
    }
    const line = lines(pts, colors.ink, dim ? 0.45 : 1);
    line.userData.size = s.text;
    group.add(line);
    const label = tag(s.text, s.from.map((x, k) => (x + s.to[k]) / 2), colors.own);
    label.material.opacity = dim ? 0.6 : 1;
    group.add(label);
  }
  group.userData.rough = { id: sketch.id, state: sketch.state, dim, shapes: sketch.shapes.length, holes: sketch.shapes.filter((s) => s.hole).length, sizes: sketch.sizes.length, box };
  return group;
}

export function mountRough(h) {
  let bar = null, drawn = null, timer = 0, asking = false, shownId = null, textures = [];
  const open = () => { const c = h.store.current(); return c && c.state !== 'removed' ? c : null; };

  function undraw() {
    for (const x of textures) x.dispose();
    textures = [];
    const view = h.view();
    if (view?.overlays.has(ROUGH_OVERLAY)) view.setOverlay(ROUGH_OVERLAY, null);
    drawn = null;
  }
  function draw(c) {
    const view = h.view();
    if (!view) return;
    const dim = c.state === 'ok', key = c.id + ':' + dim + ':' + !!view.dark;
    if (drawn === key && view.overlays.has(ROUGH_OVERLAY)) return;
    undraw();
    const hex = (n, d) => view.token(n, d);
    const group = buildGroup(c, { own: hex('--layer-magenta', '#9a1f86'), cut: hex('--layer-red', '#c0392b'), ink: view.dark ? '#f3f6f8' : '#1d232b' }, dim);
    group.traverse((o) => { if (o.material?.map) textures.push(o.material.map); });
    view.setOverlay(ROUGH_OVERLAY, group);
    drawn = key;
  }

  /** The assistant's bars stand one under the other in one column over the view. */
  function column() {
    let col = h.host.querySelector(':scope > [data-assist-bars]');
    if (!col) { col = el('div', { className: 'pc-assist-bars', dataset: { assistBars: '' } }); h.host.append(col); }
    return col;
  }

  function send(input) {
    if (h.store.change(input.value)) return;
    input.focus();
  }

  function renderBar(c) {
    if (!bar) {
      bar = el('div', { className: 'pc-rough', role: 'region', dataset: { rough: '' } });
      column().append(bar);
    }
    if (shownId !== c.id) { asking = false; shownId = c.id; }
    bar.dataset.roughState = c.state;
    bar.setAttribute('aria-label', tr('pc.rough.title', { title: c.title }));
    const btn = (key, name, onclick, primary) => el('button', { type: 'button', className: 'pc-btn btn-xs-cc ' + (primary ? 'btn-plot is-primary' : 'btn-line'), dataset: { [name]: '' }, onclick }, tr(key));
    const buttons = [];
    if (c.state === 'waiting') {
      buttons.push(btn('pc.rough.ok', 'roughOk', () => h.store.ok(), true));
      buttons.push(btn('pc.rough.change', 'roughChange', () => { asking = !asking; render(); bar?.querySelector('input')?.focus(); }));
    }
    buttons.push(btn('pc.rough.remove', 'roughRemove', () => h.store.remove('person')));
    let line = null;
    if (c.state === 'waiting' && asking) {
      const input = el('input', { type: 'text', className: 'pc-input', maxLength: NOTE_MAX, placeholder: tr('pc.rough.what'), 'aria-label': tr('pc.rough.what'), dataset: { roughWords: '' } });
      input.addEventListener('keydown', (e) => {
        e.stopPropagation();   // the app's own keys do not act while the person types
        if (e.key === 'Enter') { e.preventDefault(); send(input); } else if (e.key === 'Escape') { asking = false; render(); }
      });
      line = el('div', { className: 'pc-rough-line' }, input, el('button', { type: 'button', className: 'pc-btn btn-plot btn-xs-cc is-primary', dataset: { roughSend: '' }, onclick: () => send(input) }, tr('pc.rough.send')));
    }
    bar.replaceChildren(...[
      el('strong', { className: 'pc-rough-title', dataset: { roughTitle: '' } }, tr('pc.rough.title', { title: c.title })),
      el('div', { className: 'pc-rough-btns' }, ...buttons),
      line,
      c.state === 'ok' ? el('p', { className: 'pc-note', role: 'status', dataset: { roughSaid: '' } }, tr('pc.rough.accepted')) : null,
      c.state === 'change' ? el('p', { className: 'pc-note', role: 'status', dataset: { roughSaid: '' } }, tr('pc.rough.sent', { words: c.note })) : null,
      el('p', { className: 'pc-note' }, tr('pc.rough.note'))].filter(Boolean));
  }

  function removeBar() {
    if (!bar) return;
    const col = bar.parentElement;
    bar.remove(); bar = null;
    if (col && !col.childElementCount) col.remove();
  }

  function render() {
    const c = open();
    if (!c) { undraw(); removeBar(); if (timer) { clearInterval(timer); timer = 0; } return; }
    draw(c);
    renderBar(c);
    // leaving a workspace clears the overlays and another file in front drops the sketch: looked at while one is up
    if (!timer) timer = setInterval(() => { h.store.stale(h.docKey()); const now = open(); if (now) draw(now); }, 250);
  }

  const unsubscribe = h.store.subscribe(render);
  render();
  return { sync: () => h.store.stale(h.docKey()), dispose() { unsubscribe(); if (timer) clearInterval(timer); undraw(); removeBar(); } };
}

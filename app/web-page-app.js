/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: runs inside the saved file; every word it shows comes in data.words */
/**
 * web-page-app.js — what a page saved by "Save as a web page" runs (0.14 MW.157). Never imported by the app: web-page.js packs
 * it, with three.js and PartCraft's own STL, 3MF and STEP writers, into one HTML file. Nothing here talks to a server, and
 * everything from the part (names, messages) is written with textContent.
 *
 *   start(data)   data = what web-page.js buildPage() put in the page
 *   the part (drag to turn, right-drag or Shift to pan, wheel or pinch to zoom, Fit), a slider per size that snaps to the built
 *   steps (or a list of configurations), the volume and overall size of what is shown, and its downloads.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { stlBinary, threeMf, stepFaceted } from './export.js';

const bytes = (s) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k === 'text') n.textContent = v; else n.setAttribute(k, v); } for (const c of kids) if (c) n.append(c); return n; };
const fill = (s, v) => String(s || '').replace(/\{(\w+)\}/g, (all, k) => (k in v ? v[k] : all));
const stem = (s) => String(s).replace(/[^A-Za-z0-9 _.-]+/g, '_').trim().replace(/^\.+/, '').slice(0, 100) || 'part';
const shown = (v, dp = 4) => String(Number(Number(v).toFixed(dp)));

export const meshOf = (m) => ({
  positions: new Float32Array(bytes(m.P).buffer),
  indices: m.w === 16 ? Uint32Array.from(new Uint16Array(bytes(m.I).buffer)) : new Uint32Array(bytes(m.I).buffer),
});

/** One download of a mesh → { name, type, data }. `date` is the day the page was saved. */
export function writeFile(kind, mesh, name, date) {
  if (kind === 'stl') return { name: name + '.stl', type: 'model/stl', data: stlBinary(mesh, name) };
  if (kind === '3mf') return { name: name + '.3mf', type: 'model/3mf', data: threeMf(mesh, name) };
  return { name: name + '.step', type: 'model/step', data: stepFaceted(mesh, name, { date: new Date(date) }).text };
}

export function start(data) {
  const W = data.words || {};
  const stage = document.getElementById('stage'), side = document.getElementById('side');
  const configs = data.mode === 'configs';
  const at = [...data.start];
  const place = () => data.axes.reduce((n, a, i) => n * a.values.length + at[i], 0);

  // ---- the controls
  const controls = [];
  data.axes.forEach((a, i) => {
    if (configs) {
      const sel = el('select', { id: 'axis0', onchange: () => { at[0] = Number(sel.value); show(); } }, ...a.values.map((v, k) => el('option', { value: k, text: v })));
      sel.value = String(at[0]);
      controls.push(el('div', { class: 'axis' }, el('label', { for: 'axis0', text: W.configuration }), sel));
      return;
    }
    const value = el('output', { for: 'axis' + i });
    const range = el('input', { type: 'range', id: 'axis' + i, min: 0, max: a.values.length - 1, step: 1 });
    range.value = String(at[i]);
    const say = () => { const s = shown(a.values[at[i]]) + (a.unit ? ' ' + a.unit : ''); value.textContent = s; range.setAttribute('aria-valuetext', s); };
    range.addEventListener('input', () => { at[i] = Number(range.value); say(); show(); });
    say();
    controls.push(el('div', { class: 'axis', 'data-axis': a.name }, el('label', { for: 'axis' + i, text: a.name }), value, range));
  });
  const volume = el('dd', { 'data-volume': '' }), size = el('dd', { 'data-size': '' });
  const facts = el('dl', { 'aria-live': 'polite' }, el('dt', { text: W.size }), size, el('dt', { text: W.volume }), volume);
  const cannot = el('p', { id: 'cannot', role: 'status' });
  const buttons = [['step', 'STEP'], ['3mf', '3MF'], ['stl', 'STL']].map(([kind, label]) => el('button', { type: 'button', 'data-download': kind, text: label, onclick: () => save(kind) }));
  const date = new Date(data.date);
  side.append(
    el('h1', { text: data.name }), ...controls, facts, cannot,
    el('div', {}, el('p', { class: 'muted', text: W.download }), el('div', { class: 'downloads' }, ...buttons)),
    el('p', { class: 'muted', text: W.faceted }), el('p', { class: 'muted', text: W.held }),
    el('footer', { text: fill(W.foot, { name: data.name, date: date.toLocaleDateString(document.documentElement.lang || undefined, { year: 'numeric', month: 'long', day: 'numeric' }) }) }));

  // ---- the view
  const canvas = el('canvas', { 'aria-label': W.model, title: W.help, tabindex: 0 });
  stage.append(canvas);
  let renderer = null;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true }); } catch {
    stage.append(el('div', { id: 'msg', text: W.noWebgl }));   // the sizes and downloads still work
  }
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 1e7);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x70757c, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4); sun.position.set(0.5, 0.8, 1); camera.add(sun); scene.add(camera);
  const dark = window.matchMedia('(prefers-color-scheme: dark)');
  const skin = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0.05, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const ink = new THREE.LineBasicMaterial();
  const theme = () => { ink.color.set(dark.matches ? '#14171b' : '#1d232b'); draw(); };
  const grey = () => (dark.matches ? '#8c96a3' : '#c8ced6');   // the app's body colour on paper and on the dark space
  const orbit = renderer ? new OrbitControls(camera, canvas) : null;
  if (orbit) { orbit.screenSpacePanning = true; orbit.addEventListener('change', draw); }
  const group = new THREE.Group(); scene.add(group);
  let half = 1, current = null;

  const geos = new Map();
  function geometry(k) {
    let g = geos.get(k);
    if (g) return g;
    const m = data.meshes[k], mesh = meshOf(m);
    const indexed = new THREE.BufferGeometry();
    indexed.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3));
    indexed.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
    const flat = indexed.toNonIndexed(); flat.computeVertexNormals();
    const styles = m.k ? new Int32Array(bytes(m.k).buffer) : null;
    const box = new THREE.Box3().setFromBufferAttribute(flat.getAttribute('position'));
    g = { mesh, flat, edges: new THREE.EdgesGeometry(flat, 20), box, styles, colours: m.c || null };
    geos.set(k, g);
    return g;
  }
  function paint(g) {
    if (!g.styles) { skin.vertexColors = false; skin.color.set(grey()); skin.needsUpdate = true; return; }
    const col = new Float32Array(g.styles.length * 9), c = new THREE.Color();
    for (let t = 0; t < g.styles.length; t++) {
      c.set(g.colours[g.styles[t]] || grey());
      for (let j = 0; j < 3; j++) col.set([c.r, c.g, c.b], t * 9 + j * 3);
    }
    g.flat.setAttribute('color', new THREE.BufferAttribute(col, 3));
    skin.vertexColors = true; skin.color.set(0xffffff); skin.needsUpdate = true;
  }

  function resize() {
    if (!renderer) return;
    const w = Math.max(1, stage.clientWidth), h = Math.max(1, stage.clientHeight), a = w / h;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    const tall = a < 1 ? half / a : half;
    camera.left = -tall * a; camera.right = tall * a; camera.top = tall; camera.bottom = -tall;
    camera.updateProjectionMatrix();
    draw();
  }
  function draw() { renderer?.render(scene, camera); }
  /** The box fills the view, from the direction the view has now (an isometric one at the start). */
  function fit(around = current?.box) {
    if (!orbit || !around) return;
    const c = around.getCenter(new THREE.Vector3()), r = Math.max(around.getSize(new THREE.Vector3()).length() / 2, 1e-3);
    const dir = camera.position.clone().sub(orbit.target);
    if (dir.lengthSq() < 1e-12) dir.set(1, 1, 1);
    half = r * 1.08;
    camera.zoom = 1;
    camera.position.copy(c).add(dir.normalize().multiplyScalar(r * 10));
    camera.near = r * 0.01; camera.far = r * 200;
    orbit.target.copy(c);
    orbit.update();
    resize();
  }

  function show() {
    const p = data.parts[place()];
    const ok = p.m >= 0;
    for (const b of buttons) b.disabled = !ok;
    group.clear();
    current = null;
    cannot.textContent = ok ? '' : fill(W.cannot, { why: p.why });
    size.textContent = ok ? [[W.width, p.size[0]], [W.depth, p.size[1]], [W.height, p.size[2]]].map(([n, v]) => `${n} ${shown(v)}`).join(' × ') + ' mm' : '–';
    volume.textContent = ok && p.volume !== null ? shown(p.volume, 2) + ' mm³' : '–';
    if (ok) {
      current = geometry(p.m);
      paint(current);
      group.add(new THREE.Mesh(current.flat, skin), new THREE.LineSegments(current.edges, ink));
    }
    document.body.dataset.at = at.join(',');
    document.body.dataset.built = ok ? '1' : '0';
    draw();
  }

  function save(kind) {
    const p = data.parts[place()];
    if (p.m < 0) return;
    const values = configs ? [data.axes[0].values[at[0]]] : data.axes.map((a, i) => `${a.name} ${shown(a.values[at[i]])}`);
    const f = writeFile(kind, geometry(p.m).mesh, stem([data.name, ...values].join(' ')), data.date);
    const url = URL.createObjectURL(new Blob([f.data], { type: f.type }));
    const a = el('a', { href: url, download: f.name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  if (renderer) {
    stage.append(el('button', { type: 'button', id: 'fit', text: W.fit, onclick: () => fit() }));
    new ResizeObserver(resize).observe(stage);
  }
  dark.addEventListener('change', () => { theme(); if (current) paint(current); draw(); });
  show();
  theme();
  camera.position.set(1, 1, 1);
  // the page opens framing every position, so a slider never pushes the part out of view; Fit then frames the one shown
  const all = new THREE.Box3(), p3 = new THREE.Vector3();
  for (const m of data.meshes) { const P = new Float32Array(bytes(m.P).buffer); for (let i = 0; i < P.length; i += 3) all.expandByPoint(p3.set(P[i], P[i + 1], P[i + 2])); }
  fit(all);
  window.webPage = { data, at: () => [...at], camera: () => ({ zoom: camera.zoom, position: camera.position.toArray(), half }) };   // read by the browser check
}

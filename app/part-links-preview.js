/* SPDX-License-Identifier: Apache-2.0 */
/**
 * part-links-preview.js — "Pick faces, edges and curves" on the card of a link (0.16 MW.1508): the other file drawn in a small
 * view of its own, a pointer pick of faces, edges and curves, and the same things listed by name for the keyboard and touch.
 * The picks themselves are part-refs.js's.
 *
 *   mountPreview({ el, items, picked: Set(keys), words(name), onChange() }) → { node, dispose() }
 */
import { safe3d } from './safe3d.js';   // MW.1618
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { tangentEdges } from './select-chain.js';
import { t } from './i18n.js';

const KINDS = ['faces', 'edges', 'curves'];
const COLOR = { base: 0xa9b4bf, edge: 0x26323d, curve: 0x0a7f5a, pick: 0xe5601f, hover: 0x2f7fe0 };

export function mountPreview({ el, items, picked, words = (n) => n, onChange }) {
  const on = { faces: true, edges: true, curves: true };
  const kindOf = (key) => (key[0] === 'F' ? 'faces' : key[0] === 'E' ? 'edges' : 'curves');
  const nth = (() => {   // edges between the same two faces are numbered, so each has a name of its own
    const seen = new Map(), out = new Map();
    for (const e of items.edges) { const k = e.faces.map(words).sort().join('|'), n = (seen.get(k) || 0) + 1; seen.set(k, n); out.set(e.key, n); }
    return out;
  })();
  const label = (key) => {
    const x = items.byKey.get(key);
    if (key[0] === 'F') return words(x.name);
    if (key[0] === 'E') return t('mw1508.edge_name', { a: words(x.faces[0]), b: words(x.faces[1]) }) + (nth.get(key) > 1 ? ' ' + nth.get(key) : '');
    return t(x.kind === 'surfaces' ? 'mw1508.surface_curve_name' : 'mw1508.curve_name', { sketch: x.group, kind: t('mw1508.kind.' + x.kind), n: x.no || '' }).trim();
  };
  const canvas = el('canvas', { className: 'pc-link-view', dataset: { linkView: '' }, 'aria-label': t('mw1508.view_label') });
  const chosen = el('ul', { className: 'pc-list pc-link-chosen', dataset: { linkChosen: '' } });
  const listed = new Map();   // key → its checkbox in the list by name
  let hover = null, renderer = null, scene = null, camera = null, controls = null, meshObj = null, dead = false, frame = 0;
  const lines = new Map();    // key → THREE.Line (edges and curves)
  const faceObjs = new Map(); // key → highlight mesh

  function showChosen() {
    chosen.replaceChildren(...(picked.size ? [...picked].map((key) => el('li', { dataset: { linkPick: key } }, el('span', {}, label(key)),
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { linkRemove: key }, onclick: () => toggle(key, false) }, t('mw1508.remove'))))
      : [el('li', { className: 'pc-note' }, t('mw1508.none'))]));
    for (const [key, box] of listed) box.checked = picked.has(key);
  }
  function toggle(key, want = !picked.has(key)) {
    if (want === picked.has(key)) return;
    if (want) picked.add(key); else picked.delete(key);
    showChosen(); paint(); onChange?.();
  }

  function paint() {
    if (!scene) return;
    for (const [key, line] of lines) {
      const is = picked.has(key), over = hover === key;
      line.material.color.setHex(over ? COLOR.hover : is ? COLOR.pick : kindOf(key) === 'curves' ? COLOR.curve : COLOR.edge);
      line.material.depthTest = !(is || over || kindOf(key) === 'curves');
      line.renderOrder = is || over ? 3 : 1;
      line.visible = on[kindOf(key)] || is;
    }
    for (const [key, m] of faceObjs) { const is = picked.has(key); m.visible = is || hover === key; m.material.color.setHex(hover === key ? COLOR.hover : COLOR.pick); }
    draw();
  }
  function draw() { if (!frame && !dead && renderer) frame = requestAnimationFrame(() => { frame = 0; if (!dead) renderer.render(scene, camera); }); }

  function setup() {
    try { renderer = safe3d.renderer({ canvas, antialias: true }, (p) => new THREE.WebGLRenderer(p)); } catch { canvas.replaceWith(el('p', { className: 'pc-note' }, t('mw1508.no_view'))); return; }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf4f6f8);
    camera = new THREE.PerspectiveCamera(30, 1.6, 0.1, 1e7);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x667788, 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, 1.1); sun.position.set(1, 2, 3); scene.add(sun);
    const m = items.regen.mesh, box = new THREE.Box3();
    if (m?.indices?.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(m.positions), 3));
      g.setIndex(new THREE.BufferAttribute(Uint32Array.from(m.indices), 1));
      const flat = g.toNonIndexed(); flat.computeVertexNormals();
      meshObj = new THREE.Mesh(flat, new THREE.MeshStandardMaterial({ color: COLOR.base, side: THREE.DoubleSide, flatShading: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
      scene.add(meshObj); box.expandByObject(meshObj); g.dispose();
      for (const f of items.faces) {
        const pos = new Float32Array(f.tris.length * 9);
        f.tris.forEach((tri, i) => { for (let k = 0; k < 3; k++) for (let c = 0; c < 3; c++) pos[i * 9 + k * 3 + c] = m.positions[m.indices[tri * 3 + k] * 3 + c]; });
        const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const h = new THREE.Mesh(hg, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
        h.visible = false; faceObjs.set(f.key, h); scene.add(h);
      }
    }
    for (const x of [...items.edges, ...items.curves]) {
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(x.pts.map((p) => new THREE.Vector3(...p))), new THREE.LineBasicMaterial({ color: COLOR.edge }));
      lines.set(x.key, line); scene.add(line); box.expandByObject(line);
    }
    if (box.isEmpty()) box.set(new THREE.Vector3(-10, -10, -10), new THREE.Vector3(10, 10, 10));
    const c = box.getCenter(new THREE.Vector3()), r = Math.max(1, box.getSize(new THREE.Vector3()).length() / 2), d = r / Math.sin((camera.fov / 2) * Math.PI / 180);
    camera.position.copy(c).add(new THREE.Vector3(0.55, 0.75, 0.65).normalize().multiplyScalar(d));
    camera.near = d / 1000; camera.far = d * 100;
    controls = new OrbitControls(camera, canvas);
    controls.target.copy(c); controls.update();
    controls.addEventListener('change', draw);
    resize(); paint();
  }
  function resize() {
    if (!renderer) return;
    const w = canvas.clientWidth || 480, h = canvas.clientHeight || 300;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); draw();
  }

  const toScreen = (p, r) => { const q = new THREE.Vector3(...p).project(camera); return [(q.x + 1) / 2 * r.width, (1 - q.y) / 2 * r.height, q.z]; };
  /** The edge or curve within 7 px of the pointer (not one hidden behind the body), else the face under it. */
  function hit(ev) {
    if (!camera) return null;
    const r = canvas.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top;
    camera.updateMatrixWorld();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(x / r.width * 2 - 1, 1 - y / r.height * 2), camera);
    const face = meshObj ? ray.intersectObject(meshObj, false)[0] : null;
    let best = null;
    for (const item of [...items.curves, ...items.edges]) {
      const kind = kindOf(item.key);
      if (!on[kind]) continue;
      for (let i = 1; i < item.pts.length; i++) {
        const a = toScreen(item.pts[i - 1], r), b = toScreen(item.pts[i], r), dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
        const u = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l)) : 0;
        const dist = Math.hypot(a[0] + u * dx - x, a[1] + u * dy - y);
        if (dist > 7 || (best && dist >= best.dist - 0.5)) continue;
        const p = new THREE.Vector3(...item.pts[i - 1]).lerp(new THREE.Vector3(...item.pts[i]), u);
        const behind = face && p.distanceTo(camera.position) > face.distance * 1.01;
        if (behind && (kind === 'edges' || dist > 3)) continue;   // an edge at the back; a hidden sketch curve only when aimed at
        best = { key: item.key, dist };
      }
    }
    if (best) return best.key;
    if (!face || !on.faces) return null;
    const tf = items.regen.mesh.triFace[face.faceIndex];
    return items.byKey.has('F' + tf) ? 'F' + tf : null;
  }

  let downAt = null;
  canvas.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointermove', (e) => { if (e.buttons) return; const k = hit(e); if (k !== hover) { hover = k; canvas.title = k ? label(k) : ''; paint(); } });
  canvas.addEventListener('pointerup', (e) => {
    if (!downAt || e.button !== 0 || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 4) return;   // that was an orbit
    const k = hit(e);
    if (k && e.detail !== 2) toggle(k);
  });
  canvas.addEventListener('dblclick', (e) => {   // an edge: the whole tangent chain (the two clicks before it cancel each other)
    const k = hit(e);
    if (!k || k[0] !== 'E') return;
    for (const i of tangentEdges(items.regen, items.byKey.get(k).index)) toggle('E' + i, true);
  });

  const filters = el('div', { className: 'pc-actions', role: 'group', 'aria-label': t('mw1508.filters') }, ...KINDS.map((k) => {
    const box = el('input', { type: 'checkbox', checked: true, dataset: { linkFilter: k } });
    box.onchange = () => { on[k] = box.checked; paint(); };
    return el('label', { className: 'pc-check' }, box, ' ' + t('mw1508.filter.' + k));
  }));
  const group = (title, keys) => {
    if (!keys.length) return null;
    const list = el('ul', { className: 'pc-list' }), det = el('details', { dataset: { linkGroup: title } }, el('summary', {}, title), list);
    det.addEventListener('toggle', () => {   // filled when first opened: a large file has thousands of edges
      if (!det.open || list.childElementCount) return;
      for (const key of keys.slice(0, 1000)) {
        const box = el('input', { type: 'checkbox', checked: picked.has(key), dataset: { linkName: key } });
        box.onchange = () => toggle(key, box.checked);
        box.onfocus = () => { hover = key; paint(); };
        box.onblur = () => { hover = null; paint(); };
        listed.set(key, box);
        list.append(el('li', {}, el('label', { className: 'pc-check' }, box, ' ' + label(key))));
      }
    });
    return det;
  };
  const bodies = [...new Set(items.faces.map((f) => f.body))];
  const byName = el('div', { className: 'pc-link-names' },
    ...bodies.map((b) => group(t('mw1508.faces_of', { name: b || '-' }), items.faces.filter((f) => f.body === b).map((f) => f.key))),
    group(t('mw1508.filter.edges'), items.edges.map((e) => e.key)),
    group(t('mw1508.filter.curves'), items.curves.map((c) => c.key)));

  const node = el('div', { className: 'pc-link-preview', dataset: { linkPreview: '' } },
    el('p', { className: 'pc-note' }, t('mw1508.hint')), filters, canvas,
    el('h4', { className: 'pc-props-sub' }, t('mw1508.picked')), chosen,
    el('h4', { className: 'pc-props-sub' }, t('mw1508.by_name')), byName);
  showChosen();
  // for the browser check: where a thing is on screen
  canvas.pickPoint = (key) => {
    const x = items.byKey.get(key), r = canvas.getBoundingClientRect();
    camera.updateMatrixWorld();
    const p = key[0] === 'F' ? x.at : x.pts[Math.floor((x.pts.length - 1) / 2)].map((v, i) => (v + x.pts[Math.ceil((x.pts.length - 1) / 2)][i]) / 2);
    const s = toScreen(p, r);
    return [r.left + s[0], r.top + s[1]];
  };
  canvas.items = items;
  canvas.screenOf = (p) => { camera.updateMatrixWorld(); const r = canvas.getBoundingClientRect(), s = toScreen(p, r); return [r.left + s[0], r.top + s[1]]; };
  requestAnimationFrame(() => { if (!dead) setup(); });
  return {
    node,
    dispose() {
      dead = true;
      if (frame) cancelAnimationFrame(frame);
      controls?.dispose();
      scene?.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
      renderer?.dispose(); renderer?.forceContextLoss();
    },
  };
}

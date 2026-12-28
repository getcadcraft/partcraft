/* SPDX-License-Identifier: Apache-2.0 */
/**
 * dxf-space-view.js — the small picture of the curves in space in "Open a DXF" with Keep heights (MW.1693): lines colored by
 * height, a box of the overall size, an axis mark. Drag turns, the wheel zooms, double-click fits, the arrow keys turn it.
 * One WebGL context for the life of the window (only the lines are rebuilt); a flat SVG drawing when there is none.
 *
 *   mountSpaceView({ label, describedBy }) → { node, show({ lines, low, high, over }), hide(), dispose() }
 *     lines: [{ kind, pts: [[x, y, z]] }] in mm; low, high: the words for the two ends of the height scale; over: a line of text
 *     or null. The same color scale runs from the lowest to the highest drawn height.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { safe3d } from './safe3d.js';
import { boundsOf } from './dxf-space-lines.js';
import { el } from './ui-util.js';
import { picWords } from './dxf-space-words.js';

const LOW = [31, 95, 208], HIGH = [217, 83, 25];   // blue to orange: told apart without red and green
const NS = 'http://www.w3.org/2000/svg';
const FROM = new THREE.Vector3(0.62, -0.72, 0.55).normalize();   // the three-quarter view: from the front, the right and above
const FOV = 30;
const svgEl = (tag, attrs = {}) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
const rgb = (k) => LOW.map((v, i) => Math.round(v + (HIGH[i] - v) * k));
const css = (c) => 'rgb(' + c.join(',') + ')';

export function mountSpaceView({ label, describedBy } = {}) {
  const canvas = el('canvas', { className: 'pc-dxf-pic-view', tabindex: '0', role: 'img', 'aria-label': label, 'aria-describedby': describedBy, dataset: { dxfPicView: '' } });
  const axes = svgEl('svg', { class: 'pc-dxf-pic-axes', viewBox: '-24 -24 48 48', 'aria-hidden': 'true' });
  const stage = el('div', { className: 'pc-dxf-pic-stage' }, canvas);
  stage.append(axes);
  const low = el('span', { dataset: { dxfPicLow: '' } }), high = el('span', { dataset: { dxfPicHigh: '' } });
  const ramp = el('span', { className: 'pc-dxf-pic-ramp', 'aria-hidden': 'true' });
  ramp.style.background = `linear-gradient(90deg, ${css(LOW)}, ${css(HIGH)})`;
  const overLine = el('p', { className: 'text-danger', dataset: { dxfPicOver: '' }, hidden: true });
  const flatNote = el('p', { className: 'pc-muted', dataset: { dxfPicFlat: '' }, hidden: true }, picWords('dxf.sp.pic_flat'));
  const node = el('div', { className: 'pc-dxf-pic', dataset: { dxfPic: '' }, hidden: true },
    stage, el('div', { className: 'pc-dxf-pic-scale' }, low, ramp, high), overLine, flatNote);

  let renderer = null, scene = null, camera = null, controls = null, group = null, flat = null;
  let data = null, fitted = 0, frame = 0, dead = false, tried = false;

  function start() {
    if (tried) return;
    tried = true;
    // the app's graphics step is followed but never lowered from here: a second view that fails must not slow the main one.
    // At the processor step there is no second WebGL view (and the processor view draws surfaces, not lines).
    try { if (safe3d.step() !== 'cpu') renderer = new THREE.WebGLRenderer(safe3d.contextParams({ canvas, antialias: true })); }
    catch { renderer = null; }
    if (!renderer) {
      flat = svgEl('svg', { class: 'pc-dxf-pic-view', role: 'img', 'aria-label': label, 'data-dxf-pic-svg': '' });
      canvas.replaceWith(flat);
      flatNote.hidden = false;
      return;
    }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf4f6f8);
    camera = new THREE.PerspectiveCamera(FOV, 4 / 3, 0.1, 1e7);
    camera.up.set(0, 0, 1);   // heights are up
    controls = new OrbitControls(camera, canvas);
    controls.addEventListener('change', draw);
    canvas.addEventListener('dblclick', (e) => { e.preventDefault(); fit(); });
    canvas.addEventListener('keydown', (e) => {
      const az = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0, up = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
      if (!az && !up) return;
      e.preventDefault();
      turn(az * Math.PI / 18, up * Math.PI / 18);
    });
  }
  function turn(az, up) {
    const v = camera.position.clone().sub(controls.target), d = v.length();
    const a = Math.atan2(v.y, v.x) + az, e = Math.max(-1.5, Math.min(1.5, Math.asin(Math.max(-1, Math.min(1, v.z / d))) + up));
    camera.position.set(Math.cos(e) * Math.cos(a), Math.cos(e) * Math.sin(a), Math.sin(e)).multiplyScalar(d).add(controls.target);
    controls.update();
    draw();
  }

  const sizeOf = (b) => Math.max(1e-9, Math.hypot(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]));
  function fit() {
    const b = data && boundsOf(data.lines);
    if (!camera || !b) return;
    const c = new THREE.Vector3(...[0, 1, 2].map((k) => (b.min[k] + b.max[k]) / 2));
    const r = sizeOf(b) / 2, half = Math.atan(Math.tan(FOV * Math.PI / 360) * Math.min(1, camera.aspect));
    const d = r / Math.sin(half);
    camera.position.copy(FROM).multiplyScalar(d).add(c);
    camera.near = d / 1000; camera.far = d * 100; camera.updateProjectionMatrix();
    controls.target.copy(c); controls.update();
    fitted = sizeOf(b);
    draw();
  }

  function draw() {
    if (!frame && !dead && renderer) frame = requestAnimationFrame(() => { frame = 0; if (!dead && !node.hidden) { renderer.render(scene, camera); markAxes(camera.quaternion); } });
  }
  /** X, Y and Z as they lie on the screen, in the corner. */
  function markAxes(q) {
    const inv = q.clone().invert();
    axes.replaceChildren(...[['X', [1, 0, 0]], ['Y', [0, 1, 0]], ['Z', [0, 0, 1]]].flatMap(([name, v]) => {
      const s = new THREE.Vector3(...v).applyQuaternion(inv), x = s.x * 15, y = -s.y * 15;
      const text = svgEl('text', { x: x * 1.45, y: y * 1.45 + 3, 'text-anchor': 'middle' }); text.textContent = name;
      return [svgEl('line', { x1: 0, y1: 0, x2: x, y2: y }), text];
    }));
  }

  const colorAt = (z, b) => rgb(b.max[2] - b.min[2] > 1e-12 ? (z - b.min[2]) / (b.max[2] - b.min[2]) : 0);
  const boxEdges = (b) => {
    const at = (i) => [0, 1, 2].map((k) => ((i >> k) & 1 ? b.max[k] : b.min[k]));
    const out = [];
    for (let i = 0; i < 8; i++) for (let k = 0; k < 3; k++) if (!((i >> k) & 1)) out.push([at(i), at(i | (1 << k))]);
    return out;
  };

  function clear() {
    if (!group) return;
    group.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    scene.remove(group);
    group = null;
  }
  function drawGl(b) {
    clear();
    group = new THREE.Group();
    const color = new THREE.Color();
    for (const line of data.lines) {
      const pos = new Float32Array(line.pts.length * 3), col = new Float32Array(line.pts.length * 3);
      const mid = [0, 1, 2].map((k) => (b.min[k] + b.max[k]) / 2);   // 32-bit buffers: kept near zero, the line's place is added by the group
      line.pts.forEach((p, i) => {
        pos.set([p[0] - mid[0], p[1] - mid[1], p[2] - mid[2]], i * 3);
        const c = colorAt(p[2], b);
        color.setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace);
        col.set([color.r, color.g, color.b], i * 3);
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const obj = new THREE.Line(g, new THREE.LineBasicMaterial({ vertexColors: true }));
      obj.position.set(...mid);
      obj.name = 'curve';
      group.add(obj);
    }
    const mid = [0, 1, 2].map((k) => (b.min[k] + b.max[k]) / 2);
    const edges = boxEdges(b).flatMap((e) => e.map((p) => new THREE.Vector3(p[0] - mid[0], p[1] - mid[1], p[2] - mid[2])));
    const frameObj = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(edges), new THREE.LineBasicMaterial({ color: 0x8a949e, transparent: true, opacity: 0.6 }));
    frameObj.position.set(...mid);
    frameObj.name = 'box';
    group.add(frameObj);
    scene.add(group);
    const w = canvas.clientWidth || 320, h = canvas.clientHeight || 240;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    // the camera stays where the person turned it unless the overall size changed by more than a tenth
    if (!fitted || Math.abs(sizeOf(b) - fitted) > 0.1 * fitted) fit(); else draw();
  }

  function drawFlat(b) {
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(FROM, new THREE.Vector3(), new THREE.Vector3(0, 0, 1)));
    const inv = q.clone().invert(), v = new THREE.Vector3();
    const flatten = (p) => { v.set(p[0] - b.min[0], p[1] - b.min[1], p[2] - b.min[2]).applyQuaternion(inv); return [v.x, -v.y]; };
    const edges = boxEdges(b).map((e) => e.map(flatten));
    const xs = edges.flat().map((p) => p[0]), ys = edges.flat().map((p) => p[1]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0 || 1, h = Math.max(...ys) - y0 || 1, pad = 0.05 * Math.max(w, h);
    flat.setAttribute('viewBox', [x0 - pad, y0 - pad, w + 2 * pad, h + 2 * pad].join(' '));
    const seg = (a, c, stroke, cls) => svgEl('line', { x1: a[0], y1: a[1], x2: c[0], y2: c[1], stroke, class: cls });
    const total = data.lines.reduce((n, l) => n + l.pts.length, 0);
    flat.replaceChildren(...edges.map(([a, c]) => seg(a, c, '#8a949e', 'pc-dxf-pic-box')), ...data.lines.map((line) => {
      const g = svgEl('g', { 'data-curve': line.kind });
      const P = line.pts.map(flatten);
      if (total > 6000) {   // a large file: one path a curve, in the color of its middle height
        const z = line.pts.reduce((s, p) => s + p[2], 0) / line.pts.length;
        g.append(svgEl('polyline', { points: P.join(' '), stroke: css(colorAt(z, b)), fill: 'none' }));
      } else for (let i = 1; i < P.length; i++) g.append(seg(P[i - 1], P[i], css(colorAt((line.pts[i - 1][2] + line.pts[i][2]) / 2, b))));
      return g;
    }));
    markAxes(q);
  }

  // for the browser check: what is drawn, and where the camera is
  canvas.picture = () => ({
    curves: group ? group.children.filter((o) => o.name === 'curve').length : 0,
    box: data && boundsOf(data.lines),
    camera: camera ? camera.position.toArray() : null,
    lost: !!renderer?.getContext?.().isContextLost(),
  });

  return {
    node,
    show(next) {
      if (dead) return;
      data = next;
      const b = boundsOf(data.lines);
      node.hidden = !b;
      if (!b) { clear(); return; }
      start();
      low.textContent = data.low; high.textContent = data.high;
      overLine.textContent = data.over || ''; overLine.hidden = !data.over;
      node.dataset.curves = String(data.lines.length);
      if (flat) drawFlat(b); else drawGl(b);
    },
    hide() { node.hidden = true; },
    dispose() {
      if (dead) return;
      dead = true;
      if (frame) cancelAnimationFrame(frame);
      controls?.dispose();
      clear();
      renderer?.dispose(); renderer?.forceContextLoss?.();
    },
  };
}

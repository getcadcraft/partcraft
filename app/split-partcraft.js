/* SPDX-License-Identifier: Apache-2.0 */
/** split-partcraft.js — 0.17 ORS4.33: PartCraft's side of the views side by side (split-views.js). */
import * as THREE from 'three';
import { mountSplitViews } from './split-views.js';

const Y = [0, 1, 0];
const DIRS = {
  iso: { dir: [1, 0.8, 1], up: Y }, front: { dir: [0, 0, 1], up: Y }, back: { dir: [0, 0, -1], up: Y }, right: { dir: [1, 0, 0], up: Y },
  left: { dir: [-1, 0, 0], up: Y }, top: { dir: [0, 1, 0], up: [0, 0, -1] }, bottom: { dir: [0, -1, 0], up: [0, 0, 1] },
};

export function createSplitViews({ stage, getView, getCanvas, is3d, onBegin, t, say }) {
  let rt = null, rtW = 0, rtH = 0;
  const v = () => getView();
  function draw(s, ctx, w, h, pr) {
    const view = v(), r = view.renderer, W = Math.max(1, Math.round(w * pr)), H = Math.max(1, Math.round(h * pr));
    if (!rt || rtW !== W || rtH !== H) {
      rt?.dispose(); rtW = W; rtH = H;
      rt = new THREE.WebGLRenderTarget(W, H, { samples: 4, depthBuffer: true, stencilBuffer: true });
      rt.texture.colorSpace = THREE.SRGBColorSpace;
    }
    const half = s.half, a = W / H, dist = Math.max((view.size || 100) * 8, half * 8);
    const cam = new THREE.OrthographicCamera(-half * a, half * a, half, -half, 0.01, dist * 3);
    cam.up.fromArray(s.up);
    cam.position.fromArray(s.target).addScaledVector(new THREE.Vector3().fromArray(s.dir), dist);
    cam.lookAt(new THREE.Vector3().fromArray(s.target));
    cam.updateMatrixWorld(true);
    const buf = new Uint8Array(W * H * 4), was = r.getRenderTarget();
    r.setRenderTarget(rt); r.render(view.scene, cam); r.readRenderTargetPixels(rt, 0, 0, W, H, buf); r.setRenderTarget(was);
    const c = ctx.canvas;
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const img = ctx.createImageData(W, H), row = W * 4;
    for (let y = 0; y < H; y++) img.data.set(buf.subarray((H - 1 - y) * row, (H - y) * row), y * row);   // the target is upside down
    ctx.putImageData(img, 0, 0);
  }
  return mountSplitViews({
    app: 'partcraft', stage, t, say, is3d, onBegin, draw, dirs: DIRS, upAxis: Y,
    canvases: () => [getCanvas()],
    resize: () => v().resize(),
    render: () => v().render(),
    hook(fn) {
      const view = v(), prev = view.onRender;
      const mine = () => { prev?.(); fn(); };
      view.onRender = mine;
      return () => { if (view.onRender === mine) view.onRender = prev; };
    },
    stamp() {
      const view = v(), c = view.camera;
      return [view.mesh?.geometry.uuid, view.mesh?.material?.uuid, view.displayStyle, view.dark, c.zoom, ...c.position.toArray(), ...view.controls.target.toArray(), ...c.quaternion.toArray(), view.viewHalf].join();
    },
    main() {
      const view = v(), c = view.camera, e = c.matrixWorld.elements;
      return { target: view.controls.target.toArray(), dir: [e[8], e[9], e[10]], up: [e[4], e[5], e[6]], half: (c.top - c.bottom) / 2 / c.zoom };
    },
    box() { const b = v().box; return b ? { min: b.min.toArray(), max: b.max.toArray() } : null; },
  });
}

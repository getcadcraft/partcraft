/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view-look.js — 0.17 ORS4.33: switches for how PartCraft's 3D view shows things: perspective, floor grid, ground shadow, origin axes,
 * reference geometry and turning the view round continuously. View settings only; nothing is written to the part.
 *
 *   mountViewLook(view) → { set(look), turn(on) → on, turning, onTurnEnd }   look = { persp, floor, shadow, axes, refs, fov }   fov: the Perspective view's angle, degrees
 *
 * The camera stays the orthographic one the rest of the app reads (left / right / top / bottom / zoom); in perspective only its
 * projection matrix is replaced, so that at the distance of the point the view turns about everything is drawn at the same size as before.
 * The view is parallel while a sketch is open and for the pictures the picture tools take (they work out their rays for a parallel camera).
 */
import * as THREE from 'three';
import { cleanSoftness, sunHalfAngle } from './render/light-tune.js';

export const FOV_DEFAULT = 30, FOV_LOW = 10, FOV_HIGH = 90;   // degrees, top to bottom
export const cleanViewFov = (v) => (Number.isFinite(v) ? Math.min(FOV_HIGH, Math.max(FOV_LOW, v)) : FOV_DEFAULT);
const TURN_DEG_S = 24;    // degrees a second

export function mountViewLook(view) {
  const look = { persp: false, floor: false, shadow: false, axes: true, refs: true, fov: FOV_DEFAULT };
  const cam = view.camera;
  let held = 0;           // > 0: parallel for now (a sketch in the view as it is, a picture being taken)
  const flat = () => !look.persp || view.sketchFrame || held > 0;

  const parallel = cam.updateProjectionMatrix.bind(cam);
  cam.updateProjectionMatrix = () => {
    parallel();
    view.canvas.dataset.projection = flat() ? 'parallel' : 'perspective';
    view.canvas.dataset.viewFov = String(cleanViewFov(look.fov));
    if (flat()) return;
    const hw = (cam.right - cam.left) / 2 / cam.zoom, hh = (cam.top - cam.bottom) / 2 / cam.zoom;
    const cx = (cam.right + cam.left) / 2, cy = (cam.top + cam.bottom) / 2;
    const D = cam.position.distanceTo(view.controls.target) || 1, E = hh / Math.tan((cleanViewFov(look.fov) / 2) * Math.PI / 180);
    const near = E * 0.02, far = E + Math.max(cam.far - D, E * 4), k = near / E;
    const P = new THREE.Matrix4().makePerspective((cx - hw) * k, (cx + hw) * k, (cy + hh) * k, (cy - hh) * k, near, far);
    cam.projectionMatrix.copy(P).multiply(new THREE.Matrix4().makeTranslation(0, 0, D - E));
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  };

  /** A ray through (x, y) in -1..1 across the view, for either projection. */
  view.setRay = (ray, p) => {
    if (flat()) { ray.setFromCamera(p, cam); return ray; }
    const a = new THREE.Vector3(p.x, p.y, -1).unproject(cam), b = new THREE.Vector3(p.x, p.y, 1).unproject(cam);
    ray.set(a, b.sub(a).normalize());
    ray.camera = cam;
    return ray;
  };

  view.holdParallel = (on) => { held = on ? 1 : 0; cam.updateProjectionMatrix(); view.render(); };

  // MW.1543: a fit (view.view(), zoom to fit) is worked out for a parallel view; a wide Perspective view magnifies the near side,
  // so it steps back until the model's sphere is inside: half height ≥ radius / cos(angle / 2). At 30° nothing changes.
  const aim = view.aim.bind(view);
  view.aim = (d, up) => {
    aim(d, up);
    if (flat()) return;
    const need = (view.viewHalf / 1.1) * 1.02 / Math.cos((cleanViewFov(look.fov) / 2) * Math.PI / 180);   // aim() sets 1.1 × radius
    if (need > view.viewHalf) { view.viewHalf = need; view.updateFrustum(); view.camera.lookAt(view.controls.target); }
  };

  const frame = view.frame.bind(view);
  view.frame = (cb, name) => {
    if (flat()) return frame(cb, name);
    const was = held;
    held = 1; cam.updateProjectionMatrix();
    try { return frame(cb, name); } finally { held = was; cam.updateProjectionMatrix(); view.render(); }
  };

  // ---------------------------------------------------------------- floor grid and ground shadow
  const group = new THREE.Group();
  view.scene.add(group);
  // MW.1559: the ground shadow is SOFT_COPIES flat copies of the model, together as dark as one; with Shadow softness above the
  // usual 50 they stand a little apart, so the edge fades. Each copy marks its own value in the stencil's top bits, so a copy
  // never darkens a dot twice.
  const SOFT_COPIES = 8, DARK = 0.18;
  const shadowMats = Array.from({ length: SOFT_COPIES }, (_, i) => new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 1 - (1 - DARK) ** (1 / SOFT_COPIES), depthWrite: false, side: THREE.DoubleSide, stencilWrite: true, stencilRef: 0x80 | (i << 4), stencilFuncMask: 0xf0, stencilWriteMask: 0xf0, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp }));
  const hardMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: DARK, depthWrite: false, side: THREE.DoubleSide, stencilWrite: true, stencilRef: 0x80, stencilFuncMask: 0x80, stencilWriteMask: 0x80, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp });
  let shadows = [], grid = null, gridKey = '', stored;
  /** The softness of the lighting in use: the Render workspace sets view.lightSoftness; before it is opened, what it kept. */
  const softness = () => {
    if (view.lightSoftness !== undefined) return cleanSoftness(view.lightSoftness);
    if (stored === undefined) { try { stored = cleanSoftness(JSON.parse(localStorage.getItem('cc-pc-render') || '{}').choices?.softness); } catch { stored = 50; } }
    return stored;
  };

  const nice = (v) => { const p = 10 ** Math.floor(Math.log10(v)); return (v / p >= 5 ? 5 : v / p >= 2 ? 2 : 1) * p; };
  function sync() {
    for (const g of view.planes.children) if (g.userData.axes) g.visible = look.axes;
    view.refs.visible = look.refs;
    const mesh = view.mesh, geo = mesh?.geometry;
    let box = null;
    if (geo?.attributes?.position?.count) { if (!geo.boundingBox) geo.computeBoundingBox(); box = geo.boundingBox; }
    const span = box ? Math.max(box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z, 1) : view.size || 100;
    const ground = box ? box.min.y : 0;
    const cast = look.shadow && box && !view.sketchFrame && view.partVisible !== false;
    const soft = softness(), spread = span * 0.06 * (sunHalfAngle(soft, 0.75) > 0.75 ? (sunHalfAngle(soft, 0.75) - 0.75) / 4.25 : 0);
    const copies = spread > 0 ? SOFT_COPIES : 1;
    if (cast && (shadows.length !== copies || shadows[0].geometry !== geo)) {
      for (const m of shadows) group.remove(m);
      shadows = Array.from({ length: copies }, (_, i) => {
        const m = new THREE.Mesh(geo, copies > 1 ? shadowMats[i] : hardMat);
        m.raycast = () => {};
        m.renderOrder = -1 + i * 0.01;
        group.add(m);
        return m;
      });
    }
    shadows.forEach((m, i) => {
      m.visible = !!cast;
      const r = spread * Math.sqrt((i + 0.5) / copies), a = i * 2.399963;   // the golden angle spreads them evenly over a disc
      m.scale.set(1, 1e-6, 1);
      m.position.set(copies > 1 ? r * Math.cos(a) : 0, ground - span * (0.002 + i * 1e-5), copies > 1 ? r * Math.sin(a) : 0);
      m.updateMatrixWorld(true);
    });
    view.canvas.dataset.groundSoftness = String(soft);
    view.canvas.dataset.groundShadow = cast ? 'on' : 'off';
    const step = nice(span / 8), on = look.floor && !view.sketchFrame;
    const key = on ? [step, ground.toFixed(4), view.colors.body?.getHexString()].join() : '';
    if (key !== gridKey) {
      gridKey = key;
      if (grid) { grid.geometry.dispose(); grid.material.dispose(); group.remove(grid); grid = null; }
      if (on) {
        const n = 12, half = n * step, y = ground - span * 0.003, pts = [];
        for (let i = -n; i <= n; i++) pts.push(new THREE.Vector3(i * step, y, -half), new THREE.Vector3(i * step, y, half), new THREE.Vector3(-half, y, i * step), new THREE.Vector3(half, y, i * step));
        grid = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: view.colors.body, transparent: true, opacity: 0.6, depthWrite: false }));
        grid.raycast = () => {};
        grid.updateMatrixWorld(true);
        group.add(grid);
      }
    }
    view.canvas.dataset.viewFloor = on ? String(step) : '';
  }
  view.scene.onBeforeRender = sync;

  // ---------------------------------------------------------------- turning
  let raf = 0, last = 0;
  const api = {
    onTurnEnd: null,
    get turning() { return !!raf; },
    set(next) {
      Object.assign(look, next);
      cam.updateProjectionMatrix();
      sync();
      view.render();
    },
    turn(on) {
      if (!on) {
        if (raf) { cancelAnimationFrame(raf); raf = 0; view.canvas.dataset.turning = 'off'; api.onTurnEnd?.(); }
        return false;
      }
      if (raf || view.sketchFrame) return !!raf;
      last = 0;
      const step = (now) => {
        if (view.sketchFrame) { api.turn(false); return; }
        if (last) view.orbitBy(Math.min(now - last, 100) / 1000 * TURN_DEG_S, 0);
        last = now;
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
      view.canvas.dataset.turning = 'on';
      return true;
    },
  };
  // a touch, the wheel or a key stops the turning (a choice in the menu that started it does not reach the canvas)
  for (const type of ['pointerdown', 'wheel']) view.canvas.addEventListener(type, () => api.turn(false), { passive: true });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') api.turn(false); });
  return api;
}

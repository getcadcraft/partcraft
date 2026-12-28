/* SPDX-License-Identifier: Apache-2.0 */
/**
 * viewports-partcraft.js — the Multi-view interface style's four views of the model (0.12 FX.306, 2026-11-29; modelled on ModelCraft's
 * viewports-mc.js). The style (assets/workspaces/rhino.ccworkspace.json, block "viewports") calls the adapter's viewports.set('four') on
 * entering and set('single') on leaving (workspace-partcraft.js).
 *
 * Four panes in a 2 x 2 grid: Top and Isometric over Front and Right. ONE is active and is the app's real view: the 3D canvas (.pc-gl) is moved
 * into its quadrant, so picking, handles, snapping, the view cube and every key work as in a single view. The other three are plain 2D canvases
 * filled by the app's own renderer: the scene is drawn into an off-screen render target through a camera of that pane (Top, Front, Right fitted
 * to the model by View3D.view(), Isometric = the camera the view had), read back and put on the pane's canvas. They redraw when the main view
 * renders (View3D.onRender, chained), at most five times a second. A click or Enter on a pane makes it the active one (cameras swap).
 *
 * The 3D model view only: while a sketch is open, the drawing sheet is shown or an assembly sheet is, the area stays ONE view and splits again
 * when the model comes back (the wish is kept). set('single') gives back the camera the view had before and removes every node and style.
 *
 * The panes themselves are the shared viewports-four.js (source lib/viewports/); this file is what is PartCraft's own.
 *
 *   createViewports({ stage, getView, getCanvas, t })  → { set, activate, get layout/views/active, names }
 *   window.partcraftViewports = { layout: 'four'|'single', views: 4|1, active, activate(i) }   (tests)
 */
import * as THREE from 'three';
import { PANES, createPanes } from './viewports-four.js';

export { PANES };
const VIEW_OF = { top: 'top', front: 'front', right: 'right' };   // View3D.view(name)

export function createViewports({ stage, getView, getCanvas, t }) {
  // ---- the camera, as data (this view's camera is one orthographic camera) ----
  const snap = (v) => { const c = v.camera; return { pos: c.position.toArray(), up: c.up.toArray(), target: v.controls.target.toArray(), zoom: c.zoom, half: v.viewHalf, near: c.near, far: c.far }; };
  function apply(v, s) {
    const c = v.camera;
    c.up.fromArray(s.up); c.position.fromArray(s.pos); c.near = s.near; c.far = s.far; c.zoom = s.zoom; v.viewHalf = s.half;
    v.controls.target.fromArray(s.target);
    v.updateFrustum(); c.lookAt(v.controls.target); v.controls.update(); v.render();
  }
  /** Top, Front, Right: the view's own presets, then the camera it had comes back. */
  function fitted(v, key, homeCam) {
    v.view(VIEW_OF[key]); const s = snap(v); apply(v, homeCam); return s;
  }
  function paneCamera(s, aspect) {
    const half = s.half || 1, c = new THREE.OrthographicCamera(-half * aspect, half * aspect, half, -half, s.near, s.far);
    c.zoom = s.zoom; c.up.fromArray(s.up); c.position.fromArray(s.pos); c.updateProjectionMatrix(); c.lookAt(new THREE.Vector3().fromArray(s.target)); c.updateMatrixWorld(true);
    return c;
  }

  // ---- is the 3D model view what is on screen? ----
  const is3d = (v) => {
    const gl = getCanvas(), P = window.partcraft;
    return !!v && !!gl && !gl.hidden && !v.sketchFrame && !!P && ['model', 'pick', 'assembly'].includes(P.mode) && !P.asmSheet;
  };

  return createPanes({
    THREE, label: 'PartCraft', stage, getView, getCanvas, t, snap, apply, fitted, paneCamera, is3d,
    wrap: 'setSketch',
    onBegin: (v) => v.releaseView(),   // 0.16 MW.1249: a held view is one view; four views end the hold
  });
}

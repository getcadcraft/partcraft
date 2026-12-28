/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view3d.js — the 3D view (three.js). Orthographic camera, render on demand.
 *   Model mode: OrbitControls (left drag orbit, right/middle drag pan, wheel zoom at the cursor; setOrbitButton('middle')
 *   makes the middle button orbit instead; `isPad(e)` true = a two-finger swipe orbits, Shift + swipe pans),
 *   standard views, picking of faces (planar faces highlight whole), edges and the base planes.
 *   Sketch mode: the camera looks square onto the sketch plane and follows `sketchView`
 *   {cx, cy, s} (sketch units at the stage centre, pixels per unit), so the 2D overlay canvas and
 *   the model line up exactly. Colours come from the page tokens (Paper / Model themes).
 *
 *   const v = new View3D(canvas, { onPick(hit) });  v.setMesh(mesh); v.view('iso'); v.fit();
 *   hit = { kind:'face', tri, point, normal, featureIndex, group } | { kind:'edge', a, b } | { kind:'plane', name } | null
 *   Workspace hooks (workspaces.js): setOverlay(id, Object3D|null) (scene objects that survive setMesh), clearOverlays(),
 *   setFaceColors(Float32Array|null) (result plots on the part; cleared by setMesh; null brings back the part's own colours, mesh.styles + mesh.triStyle, 0.12), setPartVisible(bool).
 *   Base planes: setPlanesVisible(bool), setPlanesFaint(bool) (0.6 PU.4: faint planes are drawn but never picked).
 */
import { makeRenderer, PAGE_CHOICE, cardName } from './gfx-card.js';
import { safe3d } from './safe3d.js';   // MW.1278: safe graphics
import * as THREE from 'three';
import { boxFaces } from './pen-pc.js';   // MW.1664
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { BASE_PLANES, toWorld } from './vec.js';
import { belowAmount, belowFade, cleanBelow } from './view-below.js';   // MW.1551
import { planarGroups } from './faces.js';
import { accelerate, warm } from './raycast-bvh.js';   // PERF.81: hover / click picking through a box tree, not a walk over every triangle and edge segment
import { featureSegs, OUTLINE_TRIS } from './mesh-edges.js';   // MW.1534
import { smoothEdges, facesKnown } from './tangent-edges.js';   // MW.1545
import { applyThreeView, toCube } from './viewcube-three.js';
import { camFrame, blendFrame } from './named-views.js';   // 0.14 MW.160
import { onMouse } from './input-mouse.js';   // 0.5 IP.3: the menu style's buttons and wheel (input-partcraft.js)
import { cleanView, holdShift, mouseMap, chordAction, dragTurn, qFromVector, qMul, qRotate, qSnap, snapAngle, levelKey } from './view-turn.js';   // 0.14 MW.185: how the view turns
import * as VH from './view-hold.js';   // 0.16 MW.1249: the view held flat on a side
import { surfaceCorners, SURFACE_VERTEX, SURFACE_FRAGMENT_HEAD, SURFACE_FRAGMENT_BODY } from './weld-surface.js';   // 0.16: weld bead surfaces
import { resolveLights, isAimed, cleanAllLights, lightDirection, AIMED } from './view-lights.js';   // MW.1729: Light sources
import { LOOK_SETS, DEFAULT_LOOK, cleanLook3d, gradientColors, plainDrawing, contactWanted } from './view-style-set.js';   // MW.1679: Settings › 3D look
import { studioEnvironment, gradientTexture, ContactShade } from './view-contact.js';

const tv = (a) => new THREE.Vector3(a[0], a[1], a[2]);
/** 0.15 MW.856: the hover width setting → whole pixels added, 0 … 14. */
export const cleanHoverExtra = (v) => (Number.isFinite(v) ? Math.min(14, Math.max(0, Math.round(v))) : 0);
/**
 * A tube of radius r made `px` screen pixels thicker across, whatever the zoom and in every viewport: its points are pushed out
 * from the axis in the vertex shader (orthographic camera: one pixel is 2 / (projection[1][1] × viewport height) units).
 */
function widen(material, r, px) {
  const wide = { value: new THREE.Vector2(px / r, 1) }, port = new THREE.Vector4();
  material.onBeforeCompile = (sh) => {
    sh.uniforms.uWide = wide;
    sh.vertexShader = 'uniform vec2 uWide;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.xz *= 1.0 + uWide.x / (projectionMatrix[1][1] * uWide.y);');
  };
  material.customProgramCacheKey = () => 'pc-wide-edge';
  material.onBeforeRender = (renderer) => { wide.value.y = renderer.getCurrentViewport(port).w / renderer.getPixelRatio() || 1; };
  return material;
}

// 0.16 MW.898: the hidden-edge lines' strength, and the Manufacture simulation's scene objects they stay out of
const PEEK_OPACITY = 0.28;
const SIM_OVERLAYS = ['manufacture-stock', 'manufacture-tool', 'manufacture-finished', 'manufacture-turned', 'manufacture-gouges'];
export const DISPLAY_STYLES = ['shaded', 'plain', 'hidden', 'wire', 'see'];   // 0.16 ORS4.33

export { THREE };   // workspaces get it as host.THREE (their modules stay importable in Node)

// ORS4.46: frames slower than this while moving (20 a second) give something up; boxes only past the very slow one (5 a second)
export const LOD_SLOW_MS = 50, LOD_VERY_SLOW_MS = 200, LOD_BOXES = 3;

export class View3D {
  constructor(canvas, { onPick = () => {}, onHover = () => {} } = {}) {
    this.canvas = canvas;
    this.onPick = onPick;
    this.onHover = onHover;
    // stencil: section caps; 0.16 MW.995: the graphics card asked for in Settings (gfx-card.js; 'auto' adds no attribute)
    safe3d.begin();   // MW.1278; with safe graphics on no graphics card is asked for either
    // MW.1618: the step in use; a refused one goes down, at last to the view drawn by the processor
    this.renderer = safe3d.renderer({ canvas, antialias: true, preserveDrawingBuffer: true, stencil: true }, (p) => makeRenderer((q) => new THREE.WebGLRenderer(q), p, safe3d.safe().on ? 'auto' : PAGE_CHOICE));
    this.renderer.localClippingEnabled = true;
    this.renderer.setPixelRatio(safe3d.safe().on ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10000);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = false;
    this.controls.screenSpacePanning = true;
    this.controls.zoomToCursor = true;
    this.prefs = cleanView(null);   // 0.14 MW.185: Settings › PartCraft › Moving the view (setViewPrefs)
    this.stepOn = false;            // the touch bar's Step key
    this.held = null;               // 0.16 MW.1249: { side, before } while the view is held (holdView)
    this.onHoldChange = null; this.onHeldTurn = null;
    this.setOrbitButton('left');
    // the menu style's mouse (Settings › PartCraft › Menus, keys and mouse): its buttons win over the orbit setting when it
    // sets them (orbit3d), else the setting's; the wheel's speed and direction (a pinch, ctrl+wheel, is never turned round)
    this._inputOff = onMouse((mm) => { this._inputMouse = mm; this.setOrbitButton(this.orbitButton); this.controls.zoomSpeed = mm.zoomSpeed * this.prefs.zoomSpeed; this._wheelFlip = mm.wheel === -1; });
    canvas.addEventListener('wheel', (e) => {
      if (!this._wheelFlip || e.ctrlKey || e.ccFlipped) return;
      e.stopImmediatePropagation(); e.preventDefault();
      const f = new WheelEvent('wheel', { deltaX: e.deltaX, deltaY: -e.deltaY, deltaZ: e.deltaZ, deltaMode: e.deltaMode, clientX: e.clientX, clientY: e.clientY, screenX: e.screenX, screenY: e.screenY, shiftKey: e.shiftKey, altKey: e.altKey, metaKey: e.metaKey, bubbles: true, cancelable: true });
      f.ccFlipped = true;
      canvas.dispatchEvent(f);
    }, { capture: true, passive: false });
    this.controls.addEventListener('change', () => { this.holdTurn(); this.noteMoving(); this.render(); });
    this.controls.addEventListener('start', () => { this.stopMove(); this.holdBegin(); });
    this.controls.addEventListener('end', () => this.turnMark(false));   // 0.14 MW.160: a hand on the view ends a move to a saved view
    // trackpad (Settings › PartCraft › Scrolling): a two-finger swipe orbits, Shift + swipe pans; a pinch
    // (wheel + ctrlKey) is left to OrbitControls, which zooms. Caught on the way down, before OrbitControls sees it.
    this.isPad = null;
    canvas.parentElement?.addEventListener('wheel', (e) => {
      if (e.target !== canvas || this.sketchFrame || e.ctrlKey || !this.isPad || !this.isPad(e)) return;
      e.preventDefault(); e.stopPropagation();
      const k = e.deltaMode === 1 ? 16 : 1, r = canvas.getBoundingClientRect();
      const ps = this.prefs.panSpeed, ts = this.prefs.turnSpeed;
      // MW.1778: the Touchpad set with free turning: Alt + scroll rolls (scroll down = clockwise)
      if (e.altKey && this.map.pad && this.prefs.turnStyle === 'free') this.rollBy(e.deltaY * k * 0.25 * ts);
      else if (e.shiftKey) this.panBy(-e.deltaX * k * ps / Math.max(r.width, 1), -e.deltaY * k * ps / Math.max(r.height, 1));
      else this.orbitBy(-e.deltaX * k * 0.25 * ts, -e.deltaY * k * 0.25 * ts);
    }, { capture: true, passive: false });

    this.look3d = DEFAULT_LOOK;   // MW.1679: the look in use (setLook); every number of it comes from view-style-set.js
    this.lookSet = LOOK_SETS[DEFAULT_LOOK];
    this.hemi = new THREE.HemisphereLight(this.lookSet.hemi.sky, this.lookSet.hemi.ground, this.lookSet.hemi.intensity);
    this.scene.add(this.hemi);
    const sun = new THREE.DirectionalLight(this.lookSet.sun.color, this.lookSet.sun.intensity);
    this.sun = sun;
    this.scene.add(sun);
    this.camera.add(sun);
    sun.position.set(...this.lookSet.sun.position);
    this.scene.add(this.camera);
    // MW.1729: a fill and a back light (off until switched on); lights3d holds what the person changed, per look
    this.lights3d = {};
    this.originTarget = sun.target;
    this.camTarget = new THREE.Object3D();
    this.camera.add(this.camTarget);
    this.fillLight = new THREE.DirectionalLight(this.lookSet.sun.color, 0);
    this.backLight = new THREE.DirectionalLight(this.lookSet.sun.color, 0);
    for (const l of [this.fillLight, this.backLight]) { l.visible = false; this.camera.add(l); }

    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.planes = new THREE.Group();
    this.scene.add(this.planes);
    this.extra = new THREE.Group();   // sketches drawn in 3D, picked edge, axes
    this.refs = new THREE.Group();    // reference planes / axes / points (setRefs)
    this.scene.add(this.refs);
    this.scene.add(this.extra);
    this.overlayRoot = new THREE.Group();   // workspaces' own scene objects (setOverlay)
    this.scene.add(this.overlayRoot);
    this.overlays = new Map();
    this.partVisible = true;
    this.displayStyle = 'shaded';   // 0.16 ORS4.33: shaded | plain | hidden | wire | see (setDisplayStyle)
    this.mesh = null; this.edges = null; this.hl = null; this.hover = null;
    this.hideTangent = false; this.fullEdges = null;   // MW.1545: Tangent edges hidden (setTangentHidden); fullEdges = every edge line, for picking
    this.hoverHidden = false; this.peek = null; this.peekBody = null;   // 0.16 MW.898: the hidden edges under the pointer
    this.groups = null;
    this.size = 100;
    this.box = new THREE.Box3(new THREE.Vector3(-50, -50, -50), new THREE.Vector3(50, 50, 50));
    this.sketchFrame = null;
    this.sketchView = null;
    this.showPlanes = true;
    this.planesFaint = false;
    this.colors = {};
    this.applyTheme();
    new MutationObserver(() => this.applyTheme()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-space'] });
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas.parentElement);
    this.resizeObserver.observe(canvas);   // a workspace layout insets the canvas inside its host (0.7 WS.14)
    this.buildPlanes();
    this.resize();
    this.view('iso');
    this.bindTurning();
    this.bindPointer();
  }

  token(n, d) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim() || d; }

  applyTheme() {
    const c = (n, d) => new THREE.Color(this.token(n, d));
    this.colors = { bg: c('--sheet', '#f3f6f8'), ink: c('--ink', '#1d232b'), body: c('--grid', '#c9d1d9'), pick: c('--layer-orange', '#d9822b'), pin: c('--layer-magenta', '#9a1f86'), hover: c('--layer-cyan', '#1a9fb5'), plane: c('--layer-blue', '#2f6fd6'), sk: c('--layer-blue', '#2f6fd6') };
    this.tintAxes();
    const dark = document.documentElement.getAttribute('data-space') === 'model';
    this.dark = dark;
    this.applyBackground();
    // a light grey part on paper, a mid grey on the dark model space
    this.bodyColor = new THREE.Color(dark ? '#8c96a3' : '#c8ced6');
    if (this.mesh && !this.mesh.material.vertexColors) this.mesh.material.color.copy(this.bodyColor);
    else if (this.mesh && this.baseColors && !this.plotted) this.paintBase();   // 0.12: the part's own colours; the triangles with none take the new body colour
    this.syncClear();
    this.wireLines?.material.color.copy(this.colors.ink);
    if (this.edges) this.edges.material.color.copy(this.edgeColor());
    this.peek?.material.color.copy(this.colors.ink);
    if (this.batches?.length) this.paintInstances();
    for (const p of this.planes.children) this.tintPlane(p);
    for (const l of this.floor?.children || []) l.material.color.copy(this.colors.body);   // MW.745
    if (this.capQuad) this.capQuad.material.color.copy(this.capColor());
    this.render();
  }

  resize() {
    // the canvas's own box (a workspace layout insets it between its blocks, 0.7 WS.14); its host's when it has none yet
    const host = this.canvas.parentElement, c = this.canvas;
    const w = Math.max(1, c.clientWidth || host.clientWidth), h = Math.max(1, c.clientHeight || host.clientHeight);
    this.w = w; this.h = h;
    this.renderer.setSize(w, h, false);
    this.updateFrustum();
    // MW.1220: a changed canvas height would change the scale: actual size is kept (not after a browser zoom: press it again)
    if (this.actual && !this.sketchFrame && this.actual.dpr === (window.devicePixelRatio || 1)) {
      this.camera.zoom = this.actual.ppu * (this.camera.top - this.camera.bottom) / h;
      this.camera.updateProjectionMatrix();
    }
    this.onResize?.();
    this.render();
  }

  updateFrustum() {
    const cam = this.camera;
    if (this.sketchFrame && this.sketchView) {
      const { s } = this.sketchView;
      cam.left = -this.w / 2 / s; cam.right = this.w / 2 / s; cam.top = this.h / 2 / s; cam.bottom = -this.h / 2 / s;
      cam.zoom = 1;
    } else {
      const half = this.viewHalf || this.size;
      const a = this.w / this.h;
      cam.left = -half * a; cam.right = half * a; cam.top = half; cam.bottom = -half;
    }
    cam.updateProjectionMatrix();
  }

  render() {
    if (this._raf || this._held) return;
    this._raf = requestAnimationFrame(() => { this._raf = 0; const t0 = performance.now(); this.followSection(); this.followBelow(); if (this.actual) this.checkActual(); this.drawScene(); safe3d.drawn(); this.onRender?.(); if (this.moving) this.timeFrame(t0); });
  }
  /** ORS4.46: from the start of a frame drawn while moving to the browser's next one: the drawing and any wait for the card. */
  timeFrame(t0) {
    if (this._timing) return;
    this._timing = true;
    const shaded = this.canvas.dataset.contactShade === 'on';
    // counted even when the pause ran out meanwhile: that is just what happens when frames are very slow
    requestAnimationFrame(() => {
      this._timing = false;
      const ms = performance.now() - t0;
      // MW.1679: frames with contact shading that are slow while the view moves: it waits for the view to rest
      if (shaded && (this.frameCostForTest ?? ms) > LOD_SLOW_MS) this._aoSlow = true;   // timed only for frames drawn while moving
      if (this.instTris) this.noteFrameCost(ms);
    });
  }
  renderNow() { this.followSection(); this.followBelow(); this.drawScene(); safe3d.drawn(); }

  // ---------------------------------------------------------------- the 3D look (MW.1679)
  /** 'classic' | 'soft' (anything else: classic). Applied at once; kept across rebuilds. */
  setLook(name) {
    const look = cleanLook3d(name);
    if (look === this.look3d) return look;
    this.look3d = look;
    const set = (this.lookSet = LOOK_SETS[look]);
    if (set.hemi) { this.hemi.color.set(set.hemi.sky); this.hemi.groundColor.set(set.hemi.ground); this.hemi.intensity = set.hemi.intensity; }
    this.hemi.visible = !!set.hemi;
    this.sun.color.set(set.sun.color); this.sun.intensity = set.sun.intensity; this.sun.position.set(...set.sun.position);
    this.applyEnvironment();
    this.applyLights();
    for (const o of this.litObjects()) { o.material.roughness = set.roughness; o.material.metalness = set.metalness; }
    if (!set.contact) this.contact?.dropTargets();
    this._aoSlow = false;
    this.applyBackground();
    if (this.edges) this.edges.material.color.copy(this.edgeColor());
    for (const b of this.batches || []) b.edges.material.color.copy(this.edgeColor());
    this.canvas.dataset.look3d = look;
    this.render();
    return look;
  }
  litObjects() {
    return [this.mesh, ...(this.clearParts || []), ...(this.batches || []).flatMap((b) => [b.mesh, b.paint])].filter((o) => o?.material?.isMeshStandardMaterial);
  }
  /** The material numbers of the look in use, for a body's MeshStandardMaterial. */
  surface() { return { roughness: this.lookSet.roughness, metalness: this.lookSet.metalness }; }
  applyEnvironment() {
    const env = this.lookSet.env;
    if (!env || this.renderer.isCpuView) { this.scene.environment = null; if (env) this.cpuFill(); return; }
    try {
      if (!this.envTarget) this.envTarget = studioEnvironment(this.renderer);
      this.scene.environment = this.envTarget.texture;
      this.scene.environmentIntensity = env.intensity;
    } catch (e) { console.warn('3D look: no surround light', e?.message || e); this.scene.environment = null; this.cpuFill(); }
    if (!this._lookLost) {
      this._lookLost = () => { this.envTarget?.dispose(); this.envTarget = null; this.contact?.dropTargets(); this.applyEnvironment(); this.applyLights(); this.render(); };
      this.canvas.addEventListener('webglcontextrestored', this._lookLost);
    }
  }
  /** MW.1729: the stored light adjustments (all looks, untrusted); applied at once. */
  setLights(all) {
    const next = cleanAllLights(all), sig = JSON.stringify(next);
    if (sig === (this._lightSig || '{}')) return;
    this._lightSig = sig;
    this.lights3d = next;
    this.applyLights();
    this.render();
  }
  /** All four lights from the look in use and its adjustments. The safe view (drawn by the processor) keeps its own light. */
  applyLights() {
    if (this.renderer.isCpuView) return;
    const set = this.lookSet, cfg = resolveLights(this.look3d, this.lights3d[this.look3d]);
    const lamps = { main: this.sun, fill: this.fillLight, back: this.backLight };
    for (const name of AIMED) {
      const l = lamps[name], c = cfg[name];
      l.intensity = c.on ? c.strength : 0;
      l.visible = c.on && c.strength > 0;
      // the main light's direction left alone stays exactly the look's own (a point on the camera, aimed at the origin)
      const own = name === 'main' && !isAimed(this.look3d, cfg, name);
      const holder = own || c.follow === 'view' ? this.camera : this.scene;
      if (l.parent !== holder) holder.add(l);
      l.position.set(...(own ? set.sun.position : lightDirection(c.az, c.el)));
      l.target = !own && c.follow === 'view' ? this.camTarget : this.originTarget;
    }
    const around = cfg.around.on ? cfg.around.strength : 0;
    if (set.hemi) this.hemi.intensity = around;
    else if (this.scene.environment) this.scene.environmentIntensity = around;
    else { this.cpuFill(); this.hemi.intensity *= around / set.env.intensity; }
  }
  /** Where no surround can be made (the view drawn by the processor), Classic's two-color light stands in for it. */
  cpuFill() {
    const h = LOOK_SETS.classic.hemi;
    this.hemi.color.set(h.sky); this.hemi.groundColor.set(h.ground); this.hemi.intensity = h.intensity * 0.9; this.hemi.visible = true;
  }
  applyBackground() {
    this.gradient?.dispose(); this.gradient = null;
    if (this.lookSet.background !== 'gradient' || this.renderer.isCpuView) { this.scene.background = this.colors.bg; return; }
    const rgb = (c) => { const n = c.getHex(); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
    const g = gradientColors({ sheet: rgb(this.colors.bg), ink: rgb(this.colors.ink), dark: this.dark });
    this.gradient = gradientTexture(g.top, g.bottom);
    this.scene.background = this.gradient;
  }
  /** The ink of the body edges: lighter in a look that says so, where shaded faces are drawn under them. */
  edgeColor() {
    const fade = this.lookSet.edgeFade, st = this.displayStyle;
    if (!fade || st === 'hidden' || st === 'wire') return this.colors.ink;
    return this.colors.ink.clone().lerp(this.bodyColor, fade);
  }
  /** Contact shading is left out on the plain drawing path and where the processor draws (the settings line says so). */
  lookIsPlain() {
    if (this.contactForTest !== undefined) return !this.contactForTest;
    if (this._softName === undefined) this._softName = this.renderer.isCpuView ? '' : cardName(this.renderer.getContext());
    return plainDrawing({ safe: safe3d.safe().on, cpu: !!this.renderer.isCpuView, rendererName: this._softName });
  }
  /** One frame of the view, with the contact shading of the look when it is wanted. Classic is renderer.render and nothing else. */
  drawScene() {
    const want = contactWanted({ look: this.look3d, plain: !!this.lookSet.contact && this.lookIsPlain(), style: this.displayStyle }) && this.partVisible;
    if (want && !this.contact) this.contact = new ContactShade();
    // every body material carries the hook while the shading is wanted, and none otherwise
    for (const o of this.litObjects()) if (!!o.material.userData.contact !== want && !o.material.transparent) { o.material.userData.contact = want; this.hookShader(o.material, o.geometry); }
    let made = false;
    if (want && !(this.moving && this._aoSlow)) {
      const bodies = [this.mesh, ...(this.batches || []).flatMap((b) => [b.mesh, b.proxy])].filter((o) => o?.visible);
      if (bodies.length) {
        const c = this.lookSet.contact;
        this.scene.updateMatrixWorld();   // the camera hangs in the scene, the depth picture is drawn from the part alone
        try {
          this.contact.render(this.renderer, this.camera, this.root, bodies, this.section ? [this.sectionPlane()] : [], Math.max(this.size, 1e-6) * c.radius, c.strength);
          made = true;
        } catch (e) { console.warn('3D look: no contact shading', e?.message || e); }
      }
    }
    if (this.contact) this.contact.uniforms.uAoOn.value = made ? 1 : 0;
    this.canvas.dataset.contactShade = made ? 'on' : 'off';
    this.renderer.render(this.scene, this.camera);
    if (this.contact) this.contact.uniforms.uAoOn.value = 0;   // other drawings of this scene (side views) go without
  }

  // ---------------------------------------------------------------- base planes
  buildPlanes() {
    this.planes.clear();
    const s = this.size * 0.6;
    for (const [name, f] of Object.entries(BASE_PLANES)) {
      const g = new THREE.Group();
      g.userData.plane = name;
      const corners = [[-s, -s], [s, -s], [s, s], [-s, s]].map(([u, v]) => tv(toWorld(f, u, v)));
      const geo = new THREE.BufferGeometry().setFromPoints([corners[0], corners[1], corners[2], corners[0], corners[2], corners[3]]);
      geo.computeVertexNormals();
      const fill = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false }));
      fill.userData.plane = name;
      const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(corners), new THREE.LineBasicMaterial({ transparent: true, opacity: 0.6 }));
      g.add(fill, line);
      this.tintPlane(g);
      this.planes.add(g);
    }
    // origin triad
    const axes = new THREE.Group();
    const L = this.size * 0.15;
    // the triad takes the theme's red, green and blue: the same three as the view cube's edge colors (viewcube.js), so cube and scene agree (owner 2026-12-20)
    this.axisLines = [];
    for (const d of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
      const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), tv(d).multiplyScalar(L)]), new THREE.LineBasicMaterial({ color: 0x888888 }));
      axes.add(ln); this.axisLines.push(ln);
    }
    this.tintAxes();
    axes.userData.axes = true;
    this.planes.add(axes);
    this.planes.visible = this.showPlanes;
  }

  /** The origin triad in the theme's colors (X --layer-red, Y --layer-green, Z --layer-blue), also after a theme change. */
  tintAxes() {
    (this.axisLines || []).forEach((ln, i) => ln.material.color.set(this.token(['--layer-red', '--layer-green', '--layer-blue'][i], ['#c0392b', '#2e9e5b', '#2f6fd6'][i])));
  }

  tintPlane(g) {
    if (!g.userData.plane) return;
    const sel = this.selectedPlane === g.userData.plane, hov = this.hoverPlane === g.userData.plane;
    const col = sel ? this.colors.pick : hov ? this.colors.hover : this.colors.plane;
    g.children[0].material.color.copy(col);
    // MW.1551: from underneath only the ground (Top) plane's fill fades; a selected or pointed-at plane keeps its highlight
    const fade = sel || hov || g.userData.plane !== 'top' ? 1 : belowFade(this._below || 0, this.gridBelow ?? 100);
    g.children[0].material.opacity = (sel || hov ? 0.22 : this.planesFaint ? 0.015 : 0.07) * fade;
    g.children[0].material.visible = fade > 0.001;   // gone, not drawn at 0 (it stays pickable)
    g.children[1].material.color.copy(col);
    g.children[1].material.opacity = this.planesFaint && !sel ? 0.18 : 0.6;
  }
  setPlaneState(selected, hover) {
    this.selectedPlane = selected; this.hoverPlane = hover;
    for (const g of this.planes.children) this.tintPlane(g);
    this.render();
  }
  /** MW.1551: Settings > Grid and ground from below (0 … 100 %). */
  setGridBelow(percent) {
    const v = cleanBelow(percent);
    if (v === (this.gridBelow ?? 100)) return;
    this.gridBelow = v;
    for (const g of this.planes.children) this.tintPlane(g);
    this.render();
  }
  /** MW.1551: just before a frame: how far this camera looks at the ground from underneath. Nothing is built again. */
  followBelow() {
    const d = this.camera.getWorldDirection(this._viewDir || (this._viewDir = new THREE.Vector3()));
    const a = belowAmount([d.x, d.y, d.z], [0, 1, 0]);
    if (Math.abs(a - (this._below || 0)) < 1e-4 && (a > 0) === ((this._below || 0) > 0) && (a < 1) === ((this._below || 0) < 1)) return;
    this._below = a;
    for (const g of this.planes.children) this.tintPlane(g);
  }
  setPlanesVisible(on) { this.showPlanes = on; this.planes.visible = on; this.render(); }

  /** 0.15 MW.745: a grid on the ground (the Top plane) under an empty part: { step (mm), every } or null. Never picked. */
  setFloorGrid(spec) {
    const key = spec ? spec.step + '/' + spec.every : '';
    if (key === (this.floorKey || '')) return;
    this.floorKey = key;
    for (const l of this.floor?.children || []) { l.geometry.dispose(); l.material.dispose(); }
    if (this.floor) this.scene.remove(this.floor);
    this.floor = null;
    if (spec && spec.step > 0) {
      const { step } = spec, every = Math.max(1, spec.every), n = Math.min(200, every * Math.max(2, Math.ceil(200 / (step * every)))), half = n * step;
      const minor = [], major = [], dy = -step * 0.006;   // a hair below the Top plane: the grid's center lines lay exactly on the X and Z axis lines and fought them for depth (the red axis looked dithered)
      for (let i = -n; i <= n; i++) {
        const v = i * step;
        (i % every === 0 ? major : minor).push(tv([v, dy, -half]), tv([v, dy, half]), tv([-half, dy, v]), tv([half, dy, v]));
      }
      this.floor = new THREE.Group();
      for (const [points, opacity] of [[minor, 0.35], [major, 0.8]]) this.floor.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: this.colors.body, transparent: true, opacity, depthWrite: false })));
      this.scene.add(this.floor);
    }
    this.canvas.dataset.floorGrid = key;
    this.render();
  }
  /** 0.6 PU.4: once the part has a solid the base planes step back — drawn faint and not picked (the origin triad stays). */
  setPlanesFaint(on) {
    if (this.planesFaint === !!on) return;
    this.planesFaint = !!on;
    for (const g of this.planes.children) this.tintPlane(g);
    this.render();
  }

  // ---------------------------------------------------------------- the part
  setMesh(mesh) {
    this.clearInstances();
    if (this._ghost) this.clarifyGhost(null);   // 0.13 MW.12
    this.clearLook(); this._hidden = null; this._look = null;
    this.dropPeek();
    for (const o of [this.mesh, this.edges]) if (o) { o.geometry.dispose(); o.material.dispose(); o.removeFromParent(); }
    this.dropFullEdges();
    this.mesh = this.edges = null;
    this.setHighlight(null); this.setHover(null); this.setMarks?.(null); this.setPinMarks?.(null);
    this.data = mesh;
    this.groups = null;
    this.visTri = null;
    if (!mesh) { this.applySection(); this.render(); return; }
    // flat shading: one vertex per triangle corner
    const P = mesh.positions, I = mesh.indices, nt = I.length / 3;
    const pos = new Float32Array(nt * 9), own = mesh.cornerNormals && mesh.cornerNormals.length === pos.length;
    // MW.1534: a large mesh's corners, flat normals and box in one pass (the page is held while this runs)
    const flat = !own && nt > 100000 ? new Float32Array(nt * 9) : null;
    if (flat) cornersAndNormals(P, I, pos, flat);
    else for (let t = 0, o = 0; t < nt * 3; t++, o += 3) { const v = I[t] * 3; pos[o] = P[v]; pos[o + 1] = P[v + 1]; pos[o + 2] = P[v + 2]; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    // the exact kernel sends OpenCascade's surface normals per corner: curved faces shade smooth
    if (own) geo.setAttribute('normal', new THREE.BufferAttribute(mesh.cornerNormals, 3));
    else if (flat) geo.setAttribute('normal', new THREE.BufferAttribute(flat, 3));
    else geo.computeVertexNormals();
    if (nt > 100000) setBounds(geo, pos); else { geo.computeBoundingBox(); geo.computeBoundingSphere(); }   // MW.1534
    this.mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: this.bodyColor, ...this.surface(), polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
    accelerate(this.mesh);   // PERF.81: same hits as three.js's walk, found through a box tree on big parts
    this.root.add(this.mesh);
    this.edges = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: this.edgeColor() }));
    this.drawEdges(null);
    accelerate(this.edges);   // PERF.81
    this.root.add(this.edges);
    // PERF.81: build the trees in an idle moment after the rebuild, so the first hover does not pay for them
    if (nt < 1000000) { const m = this.mesh, e = this.edges; (window.requestIdleCallback || setTimeout)(() => { try { warm(m); warm(e); } catch { /* the first hover builds them */ } }); }   // MW.1534: above that the trees wait for the first hover: built unasked they hold the page as the result arrives
    this.mesh.visible = this.edges.visible = this.partVisible;
    this.applyDisplayStyle();
    this.plotted = false;
    this.baseColors = null;
    this.ownTri = null;   // 0.15 MW.746: face colors (setOwnColors) are given again after every rebuild
    if (mesh.triStyle && mesh.styles && mesh.styles.some((x) => x && x.colour)) this.paintBase();   // 0.12: an imported part's own colours
    this.box = geo.boundingBox.clone();
    this.applySection();
    const sz = this.box.getSize(new THREE.Vector3()).length();
    if (Math.abs(sz - this.size * 1.4) > this.size * 0.5 || !this.sizedOnce) { this.size = Math.max(10, sz / 1.4); this.sizedOnce = true; this.buildPlanes(); }
    if (nt > 1000000 && !this._held) { cancelAnimationFrame(this._raf); this._raf = 0; this._held = setTimeout(() => { this._held = 0; this.render(); }, 60); }   // MW.1534: the page answers between preparing a very large mesh and sending it to the card
    else this.render();
  }

  planarGroups() { if (!this.groups && this.data) this.groups = planarGroups(this.data); return this.groups; }

  // ---------------------------------------------------------------- workspace hooks
  /** Add (obj: any THREE.Object3D, in world mm) or remove (null) a scene object under an id. Replacing or removing
   *  disposes the old object's geometries and materials. Overlays survive setMesh; leaving a workspace clears them. */
  setOverlay(id, obj) {
    const old = this.overlays.get(id);
    if (old) { old.removeFromParent(); old.traverse((o) => { o.geometry?.dispose(); for (const m of [].concat(o.material || [])) m.dispose(); }); this.overlays.delete(id); }
    if (obj) { this.overlays.set(id, obj); this.overlayRoot.add(obj); if (SIM_OVERLAYS.includes(id)) this.hidePeek(); }
    this.render();
  }
  /** The box (min/max in mm) of scene objects that are not the part (an add-on's display bodies), so Fit and the views frame them; null clears it. */
  setExtraBounds(b) { this.extraBox = b ? new THREE.Box3(tv(b.min), tv(b.max)) : null; }
  clearOverlays() { for (const id of [...this.overlays.keys()]) this.setOverlay(id, null); }
  /** 0.14 MW.187: a flat colored ring drawn over the part: { o (centre, mm), x, y (unit axes of its plane), r (inner radius), color }; null removes it. */
  setRing(id, ring) {
    if (!ring) { if (this.overlays.has(id)) this.setOverlay(id, null); return; }
    const w = Math.max(0.5, ring.r * 0.22), pts = [], idx = [], n = ring.sides || 64, a0 = (ring.turn || 0) * Math.PI / 180;   // MW.1552: sides and turn draw a six-sided ring
    for (let i = 0; i <= n; i++) {
      const a = a0 + 2 * Math.PI * i / n;
      for (const r of [ring.r, ring.r + w]) pts.push(tv(ring.o.map((v, k) => v + r * (Math.cos(a) * ring.x[k] + Math.sin(a) * ring.y[k]))));
      if (i < n) { const j = 2 * i; idx.push(j, j + 1, j + 3, j, j + 3, j + 2); }
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: ring.color, side: THREE.DoubleSide, depthTest: false, transparent: true, opacity: 0.85 }));
    mesh.renderOrder = 19;
    mesh.userData.ring = ring;
    this.setOverlay(id, mesh);
  }
  /** MW.1519: faint closed loops in space (world mm), drawn over the part: a loft's outlines along its centerline; [] removes them. */
  setLoops(id, loops) {
    if (!loops.length) { if (this.overlays.has(id)) this.setOverlay(id, null); return; }
    const pts = [];
    for (const l of loops) for (let i = 0; i < l.length; i++) pts.push(tv(l[i]), tv(l[(i + 1) % l.length]));
    const lines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#2b6cb0', depthTest: false, transparent: true, opacity: 0.35 }));
    lines.renderOrder = 17;
    lines.userData.loops = loops.length;
    this.setOverlay(id, lines);
  }
  /** MW.1770: a loft's matching points over the part: { segs: [{ a, b, color }], points: [{ p, color }] } (world mm); null removes them.
   *  The dots keep their size on screen. The overlay stays while there is nothing to draw, so the panel knows it is shown. */
  setMatchMarks(id, marks) {
    if (!marks) { if (this.overlays.has(id)) this.setOverlay(id, null); return; }
    const group = new THREE.Group(), tint = new THREE.Color();
    const geo = (list) => {
      const g = new THREE.BufferGeometry().setFromPoints(list.map((x) => tv(x.p)));
      g.setAttribute('color', new THREE.Float32BufferAttribute(list.flatMap((x) => tint.set(x.color).toArray()), 3));
      return g;
    };
    if (marks.segs.length) {
      const lines = new THREE.LineSegments(geo(marks.segs.flatMap((s) => [{ p: s.a, color: s.color }, { p: s.b, color: s.color }])), new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true }));
      lines.renderOrder = 20;
      group.add(lines);
    }
    if (marks.points.length) {
      const dots = new THREE.Points(geo(marks.points), new THREE.PointsMaterial({ vertexColors: true, size: 11 * (window.devicePixelRatio || 1), sizeAttenuation: false, depthTest: false, transparent: true }));
      dots.renderOrder = 21;
      group.add(dots);
    }
    group.userData.marks = marks;
    this.setOverlay(id, group);
  }
  /** 0.14 MW.183: small axis triads (x red, y green, z blue), drawn over the part: frames [{ o, x, y, z, scale? }]; [] removes them. */
  setTriads(id, frames) {
    if (!frames.length) { if (this.overlays.has(id)) this.setOverlay(id, null); return; }
    const group = new THREE.Group();
    group.userData.triads = frames;
    for (const f of frames) {
      const L = this.size * 0.2 * (f.scale || 1), pts = [], cols = [];
      [[f.x, [0.9, 0.2, 0.2]], [f.y, [0.15, 0.7, 0.25]], [f.z, [0.2, 0.45, 0.95]]].forEach(([d, c], k) => {
        if (!d) return;
        const end = f.o.map((v, i) => v + d[i] * L * (k === 0 ? 1.25 : 1));   // x is the longer one, so it reads without color too
        pts.push(tv(f.o), tv(end)); cols.push(...c, ...c);
      });
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true }));
      lines.renderOrder = 18;
      group.add(lines);
    }
    this.setOverlay(id, group);
  }
  /** Colour the part (a result plot): RGB 0…1 per mesh vertex (length = mesh.positions.length) or per triangle corner
   *  (length = 9 × triangles); null = the plain body colour. setMesh (every rebuild) clears it. */
  /** 0.12: the part's own colours (mesh.styles: [{ colour '#rrggbb' | null }], mesh.triStyle: a style per triangle, -1 none) as per-corner colours: a triangle with no colour is
   *  the plain body colour. They come back whenever a result plot is cleared (setFaceColors(null)). */
  paintBase() {
    const m = this.data, geo = this.mesh.geometry, mat = this.mesh.material;
    const nt = m.indices.length / 3, col = new Float32Array(nt * 9);
    const own = (m.styles || []).map((x) => (x && x.colour ? new THREE.Color(x.colour) : null));
    const def = this.bodyColor, faces = new Map();
    const face = (hex) => { let c = faces.get(hex); if (!c) faces.set(hex, (c = new THREE.Color(hex))); return c; };
    for (let t = 0; t < nt; t++) {
      const k = m.triStyle ? m.triStyle[t] : -1, c = this.ownTri?.[t] ? face(this.ownTri[t]) : k >= 0 && own[k] ? own[k] : def;
      for (let j = 0; j < 3; j++) { const v = j === 0 ? c.r : j === 1 ? c.g : c.b; col[t * 9 + j] = v; col[t * 9 + 3 + j] = v; col[t * 9 + 6 + j] = v; }
    }
    this.baseColors = col;
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    mat.vertexColors = true; mat.color.set(0xffffff); mat.needsUpdate = true;
    this.syncClear();
  }
  /** 0.15 MW.746: the colors given to single faces: '#rrggbb' or null per triangle, or null for none. */
  setOwnColors(list) {
    const had = !!this.ownTri;
    this.ownTri = list && list.some(Boolean) ? list : null;
    if (!this.mesh || this.plotted || (!had && !this.ownTri)) return;
    if (this.ownTri || (this.data.triStyle && this.data.styles?.some((x) => x && x.colour))) this.paintBase();
    else {
      const geo = this.mesh.geometry, mat = this.mesh.material;
      this.baseColors = null;
      if (geo.getAttribute('color')) geo.deleteAttribute('color');
      mat.vertexColors = false; mat.color.copy(this.bodyColor); mat.needsUpdate = true; this.syncClear();
    }
    this.render();
  }
  setFaceColors(c) {
    if (!this.mesh) return;
    const geo = this.mesh.geometry, mat = this.mesh.material;
    if (this._beadOn) this._beadOn.value = c ? 0 : 1;
    if (!c) {
      this.plotted = false;
      if (this.ownTri || (this.baseColors && this.data.triStyle)) { this.paintBase(); this.render(); return; }
      if (geo.getAttribute('color')) geo.deleteAttribute('color');
      mat.vertexColors = false; mat.color.copy(this.bodyColor); mat.needsUpdate = true; this.syncClear(); this.render(); return;
    }
    this.plotted = true;
    const I = this.data.indices, nt = I.length / 3;
    let col;
    if (c.length === nt * 9) col = Float32Array.from(c);
    else if (c.length === this.data.positions.length) {
      col = new Float32Array(nt * 9);
      for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) col[t * 9 + k * 3 + j] = c[I[t * 3 + k] * 3 + j];
    } else throw new Error(`setFaceColors: ${c.length} values for ${this.data.positions.length / 3} vertices / ${nt} triangles.`);   // i18n-ignore: a programming error (wrong colour array), never shown to a person
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    mat.vertexColors = true; mat.color.set(0xffffff); mat.needsUpdate = true;
    this.syncClear();
    this.render();
  }
  /**
   * Faces of two bodies that lie on each other (flush-faces.js depthSteps): each corner of a body earlier in the list is drawn a
   * few steps of the depth buffer farther back, so the same face always wins. Only ever farther than the plain face depth, so
   * edges, decals and highlights keep their places. null = the drawing as it was. setMesh starts over.
   */
  setBodyDepth(steps) {
    const m = this.mesh;
    if (!m) return;
    const geo = m.geometry, mat = m.material;
    if (!steps) {
      if (!geo.getAttribute('bodyBack')) return;
      geo.deleteAttribute('bodyBack');
    } else geo.setAttribute('bodyBack', new THREE.BufferAttribute(steps, 1));
    this.hookShader(mat, geo);
    this.syncClear();
    this.render();
  }
  /** The part material's one shader hook: the depth steps of flush faces and the surfaces of weld beads, as the geometry carries them. */
  hookShader(mat, geo) {
    const back = !!geo.getAttribute('bodyBack'), bead = !!geo.getAttribute('beadUv'), shade = mat.userData.contact ? this.contact : null;   // MW.1679
    const key = (back ? 'bodyBack' : '') + (bead ? '+bead' : '') + (shade ? '+contact' : '');
    delete mat.onBeforeCompile; delete mat.customProgramCacheKey;
    if (key) {
      const on = (this._beadOn ||= { value: this.plotted ? 0 : 1 });
      mat.onBeforeCompile = (sh) => {
        shade?.hook(sh);
        if (back) sh.vertexShader = 'attribute float bodyBack;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position.z += bodyBack * 4.0e-6 * gl_Position.w;');
        if (!bead) return;
        sh.uniforms.uBeadOn = on;
        sh.vertexShader = SURFACE_VERTEX.head + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + SURFACE_VERTEX.body);
        sh.fragmentShader = SURFACE_FRAGMENT_HEAD + sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + SURFACE_FRAGMENT_BODY);
      };
      mat.customProgramCacheKey = () => key;
    }
    mat.needsUpdate = true;
  }
  /**
   * 0.16: draw weld beads with the surface of their process (weld-surface.js). `beadOf(t)` gives the bead of mesh triangle t
   * or null; null for all of it = every bead plain. Shading only: the mesh, picks, volumes and exports are untouched.
   * A result plot (setFaceColors) is drawn plain. setMesh starts over.
   */
  setBeadSurface(beadOf) {
    const m = this.mesh;
    if (!m) return;
    const geo = m.geometry, got = beadOf ? surfaceCorners(geo.getAttribute('position').array, beadOf) : null;
    if (!got && !geo.getAttribute('beadUv')) { this.canvas.dataset.weldSurface = '0'; return; }
    if (got) {
      geo.setAttribute('beadUv', new THREE.BufferAttribute(got.uv, 4));
      geo.setAttribute('beadHalf', new THREE.BufferAttribute(got.half, 1));
    } else { geo.deleteAttribute('beadUv'); geo.deleteAttribute('beadHalf'); }
    this.canvas.dataset.weldSurface = String(got?.count || 0);   // how many triangles carry a surface
    this.hookShader(m.material, geo);
    this.syncClear();
    this.render();
  }
  /** Surface bodies (surface.js / brep.js `sheets`: [{ feature, positions, indices }]) drawn see-through, both sides; in every workspace. */
  setSheets(list) {
    if (!this.sheetRoot) { this.sheetRoot = new THREE.Group(); this.scene.add(this.sheetRoot); }
    for (const o of [...this.sheetRoot.children]) { o.geometry.dispose(); o.material.dispose(); o.removeFromParent(); }
    for (const s of list || []) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(s.positions, 3));
      geo.setIndex(new THREE.BufferAttribute(s.indices, 1));
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: this.colors.plane, transparent: true, opacity: 0.55, side: THREE.DoubleSide, roughness: 0.6, depthWrite: false }));
      m.userData.sheet = s.feature;
      this.sheetRoot.add(m);
    }
    this.render();
  }
  /**
   * Hide exact faces and edges (hidden bodies: bodies.js hiddenGeometry → { faces: Set, edges: Set }; null shows all).
   * The mesh keeps its per-corner buffer (face colours stay valid) and draws through an index of the visible triangles;
   * `visTri` maps a drawn triangle back to the mesh's. Picks never land on hidden geometry. setMesh clears it.
   */
  setHidden(h, look = this._look) {
    if (!this.mesh || !this.data) return;
    this._hidden = h || null;
    this._look = look || null;
    this.applyLook();
    this.dropPeek();
    this.drawEdges(h?.edges?.size ? h.edges : null);
    this.render();
  }

  /**
   * MW.1545: the edge lines of the part. `hidden` = the edges of hidden bodies, left out of everything. With Tangent edges hidden the smooth
   * edges are left out of the drawn lines only: `fullEdges` (never in the scene) keeps them for picking, hover and corner points.
   */
  drawEdges(hidden) {
    const all = edgeGeometry(this.data, hidden);
    const smooth = this.hideTangent && all.edgeOfSeg ? smoothEdges(this.data) : null;
    const drawn = smooth?.size ? edgeGeometry(this.data, hidden, smooth) : all;
    this.dropFullEdges();
    this.edges.geometry.dispose(); this.edges.geometry = drawn.geo; this.edgeOfSeg = drawn.edgeOfSeg;
    if (drawn !== all) {
      this.fullEdges = new THREE.LineSegments(all.geo, this.edges.material);
      this.fullEdges.userData.edgeOfSeg = all.edgeOfSeg;
      accelerate(this.fullEdges);
    }
    this.canvas.dataset.tangentEdges = this.hideTangent ? 'hidden' : 'shown';
  }
  dropFullEdges() {
    if (!this.fullEdges) return;
    this.fullEdges.geometry.dispose();
    this.fullEdges = null;
  }
  /** MW.1545: the lines a pointer can meet: every edge, drawn or not → { lines, of (segment → edge number, or null) }. */
  pickLines() {
    const f = this.fullEdges;
    if (!f) return { lines: this.edges, of: this.edgeOfSeg };
    f.matrixWorld.copy(this.edges.matrixWorld);
    return { lines: f, of: f.userData.edgeOfSeg };
  }
  /** MW.1545: View > Tangent edges. A view setting: nothing in the part, nothing hidden from picking. */
  setTangentHidden(on) {
    on = !!on;
    if (this.hideTangent === on) return;
    this.hideTangent = on;
    this.canvas.dataset.tangentEdges = on ? 'hidden' : 'shown';
    if (this.mesh && this.edges && this.data) { this.dropPeek(); this.drawEdges(this._hidden?.edges?.size ? this._hidden.edges : null); }
    for (const b of this.batches || []) b.edges.geometry = this.batchEdges(b.data);
    this.render();
  }
  /** MW.1545: false when a shown body's faces are not known (the setting changes nothing for it). */
  tangentFacesKnown() {
    if (this.instMode && this.batches?.length) return this.batches.every((b) => facesKnown(b.data));
    return !this.data || facesKnown(this.data);
  }
  /** An assembly batch's edge lines, made once per build and per setting (geoCache). */
  batchEdges(data) {
    const g = this.geoCache.get(data);
    const smooth = this.hideTangent ? smoothEdges(data) : null;
    if (!smooth?.size) return g.edges;
    return (g.sharp ||= edgeGeometry(data, null, smooth).geo);
  }

  /**
   * How bodies are shown (setHidden's `look`: bodies.js bodyLook, or null): see-through faces are left out of the solid part and drawn again as
   * their own meshes (both sides, no depth writing, after the solid ones), not-pickable faces and edges are left out of
   * picking, and the triangle edges of chosen faces are drawn as thin lines. setMesh clears it.
   */
  clearLook() {
    for (const o of this.clearParts || []) { o.geometry.dispose(); o.material.dispose(); o.removeFromParent(); }
    this.clearParts = [];
    for (const o of this.cutMarks || []) { o.geometry.dispose(); o.material.dispose(); o.removeFromParent(); }   // MW.858
    this.cutMarks = [];
    if (this.wireLines) { this.wireLines.geometry.dispose(); this.wireLines.material.dispose(); this.wireLines.removeFromParent(); this.wireLines = null; }
    if (this.pickMesh) { this.pickMesh.geometry.dispose(); this.pickMesh.material.dispose(); this.pickMesh = null; this.pickTri = null; }
  }
  /** Mesh triangles that pass keep(face index) as { tri (their numbers), index (corner index over the flat buffer) }. */
  triIndex(keep) {
    const tf = this.data.triFace, n = this.data.indices.length / 3, tri = [];
    for (let t = 0; t < n; t++) if (keep(tf ? tf[t] : -1)) tri.push(t);
    const idx = new Uint32Array(tri.length * 3);
    tri.forEach((t, i) => { idx[3 * i] = 3 * t; idx[3 * i + 1] = 3 * t + 1; idx[3 * i + 2] = 3 * t + 2; });
    return { tri: Int32Array.from(tri), index: new THREE.BufferAttribute(idx, 1) };
  }
  applyLook() {
    if (this._ghost) this.clarifyGhost(null);
    this.clearLook();
    if (!this.mesh || !this.data) return;
    const geo = this.mesh.geometry, look = this._look;
    const hid = this._hidden?.faces?.size && this.data.triFace ? this._hidden.faces : null;
    const shown = (f) => !hid || !hid.has(f);
    const clear = look?.clear || [];
    const seeThrough = (f) => clear.some((c) => !c.faces || c.faces.has(f));
    if (hid || clear.length) { const d = this.triIndex((f) => shown(f) && !seeThrough(f)); geo.setIndex(d.index); this.visTri = d.tri; }
    else { geo.setIndex(null); this.visTri = null; }
    if (!look) return;
    for (const c of clear) {
      const g = new THREE.BufferGeometry();
      g.setIndex(this.triIndex((f) => shown(f) && (!c.faces || c.faces.has(f))).index);
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ ...this.surface(), transparent: true, opacity: c.opacity, side: THREE.DoubleSide, depthWrite: false }));
      m.renderOrder = 4; m.raycast = () => {};
      m.userData.seeThrough = c.opacity;
      if (c.tint) m.userData.tint = this.token('--layer-ochre', '#b7791f');   // MW.248: a reference body's fixed tint (the same see-through material)
      m.visible = this.partVisible;
      this.root.add(m); this.clearParts.push(m);
    }
    // picking has its own index: see-through faces are still picked, not-pickable ones never
    if (look.nopick || clear.length) {
      const p = this.triIndex((f) => shown(f) && look.nopick !== 'all' && !(look.nopick && look.nopick.has(f)));
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', geo.attributes.position);
      g.setIndex(p.index);
      this.pickMesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial());
      accelerate(this.pickMesh);   // PERF.81
      this.pickTri = p.tri;
    }
    if (look.wire) this.wireLines = this.makeWire(look.wire === 'all' ? shown : (f) => shown(f) && look.wire.has(f));
    this.syncClear();
    for (const o of [...this.clearParts, this.wireLines]) this.clipSection(o);
  }
  /** The see-through meshes share the part's own buffers: after a colour change they take them again. */
  syncClear() {
    if (!this.mesh) return;
    const src = this.mesh.geometry.attributes, from = this.mesh.material;
    for (const m of this.clearParts || []) {
      for (const k of ['position', 'normal', 'color', 'bodyBack', 'beadUv', 'beadHalf']) { if (src[k]) m.geometry.setAttribute(k, src[k]); else m.geometry.deleteAttribute(k); }
      this.hookShader(m.material, m.geometry);
      m.material.vertexColors = from.vertexColors && !m.userData.tint; if (m.userData.tint) m.material.color.set(m.userData.tint); else m.material.color.copy(from.color); m.material.needsUpdate = true;
    }
  }
  /** The triangle edges of the faces that pass keep(), each edge once per face pair, as thin lines. */
  makeWire(keep) {
    const P = this.data.positions, I = this.data.indices, tf = this.data.triFace, n = I.length / 3;
    const seen = new Set(), pos = [];
    const q = Math.max(this.size || 1, 1e-9) * 1e-6, at = (v) => Math.round(P[v * 3] / q) + ',' + Math.round(P[v * 3 + 1] / q) + ',' + Math.round(P[v * 3 + 2] / q);
    for (let t = 0; t < n; t++) {
      if (!keep(tf ? tf[t] : -1)) continue;
      for (let k = 0; k < 3; k++) {
        const a = I[t * 3 + k], b = I[t * 3 + (k + 1) % 3], ka = at(a), kb = at(b), key = ka < kb ? ka + '|' + kb : kb + '|' + ka;
        if (seen.has(key)) continue;
        seen.add(key);
        pos.push(P[a * 3], P[a * 3 + 1], P[a * 3 + 2], P[b * 3], P[b * 3 + 1], P[b * 3 + 2]);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const l = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: this.colors.ink, transparent: true, opacity: 0.4 }));
    l.raycast = () => {}; l.renderOrder = 5; l.userData.wire = pos.length / 6; l.visible = this.partVisible;
    this.root.add(l);
    return l;
  }

  /**
   * 0.13 MW.12 (clarify selection): make some faces see-through. `tris` (mesh triangles) are left out of the solid part and drawn
   * instead as a pale veil, so what lies behind them can be seen and lit. null puts everything back. Never kept: the clarify list
   * clears it when it closes, and any rebuild (setMesh) clears it too.
   */
  clarifyGhost(tris) {
    const was = this._ghost;
    if (was) {
      if (this.mesh) { this.mesh.geometry.setIndex(was.index); this.visTri = was.visTri; }
      was.veil?.geometry.dispose(); was.veil?.material.dispose(); was.veil?.removeFromParent();
      this._ghost = null;
    }
    if (tris?.length && this.mesh && this.data) {
      const geo = this.mesh.geometry, drop = new Set(tris), n = this.data.indices.length / 3;
      const vis = [];
      for (let j = 0, m = this.visTri ? this.visTri.length : n; j < m; j++) { const t = this.visTri ? this.visTri[j] : j; if (!drop.has(t)) vis.push(t); }
      const idx = new Uint32Array(vis.length * 3);
      vis.forEach((t, i) => { idx[3 * i] = 3 * t; idx[3 * i + 1] = 3 * t + 1; idx[3 * i + 2] = 3 * t + 2; });
      const veil = this.makeOverlay(null, { tris }, this.colors.hover, -1);
      if (veil) { veil.material.opacity = 0.14; veil.material.depthWrite = false; veil.renderOrder = 9; this.clipSection(veil); }
      this._ghost = { index: geo.index, visTri: this.visTri, veil };
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
      this.visTri = Int32Array.from(vis);
    }
    this.render();
  }

  /** Show or hide the part (mesh and edges); kept across rebuilds until set again. */
  setPartVisible(on) {
    this.partVisible = !!on;
    if (!on) this.hidePeek();
    for (const o of [this.mesh, this.edges, this.wireLines, ...(this.clearParts || [])]) if (o) o.visible = this.partVisible;
    this.applyDisplayStyle();
    this.render();
  }

  /**
   * 0.16 ORS4.33: how the part is drawn. shaded = faces and edges (as always) · plain = faces only · hidden = hidden line (edges, with the faces
   * hiding what is behind them but not drawn) · wire = edges only · see = faces see-through (about a third) with edges. Picking is unchanged in
   * every style. Kept across rebuilds; a view setting, not saved in the file.
   */
  setDisplayStyle(style) {
    this.displayStyle = DISPLAY_STYLES.includes(style) ? style : 'shaded';
    this.applyDisplayStyle();
    this.render();
    return this.displayStyle;
  }
  applyDisplayStyle() {
    const st = this.displayStyle || 'shaded', m = this.mesh, mat = m && m.material;
    if (!m || !mat || Array.isArray(mat) || m.isInstancedMesh) return;
    mat.colorWrite = st !== 'hidden';
    mat.transparent = st === 'see';
    mat.opacity = st === 'see' ? 0.32 : 1;
    mat.depthWrite = st !== 'see';
    mat.needsUpdate = true;
    this.edges?.material.color.copy(this.edgeColor());   // MW.1679
    if (this.partVisible) {
      m.visible = st !== 'wire';
      if (this.edges) this.edges.visible = st !== 'plain';
    }
    this.canvas.dataset.displayStyle = st;
  }

  /** Marks: exact edges and faces picked for a fillet, chamfer or shell ({ edges: [i], faces: [i] } or null). */
  setMarks(m) {
    for (const o of this.marks || []) { o.geometry.dispose(); o.material.dispose(); o.removeFromParent(); }
    this.marks = [];
    if (m && this.data) {
      if (m.edges?.length) this.marks.push(this.swapOverlay(null, { kind: 'edges', edges: m.edges }, this.colors.pick, -4));
      if (m.faces?.length && this.data.triFace) {
        const want = new Set(m.faces), tris = [];
        for (let t = 0; t < this.data.triFace.length; t++) if (want.has(this.data.triFace[t])) tris.push(t);
        if (tris.length) this.marks.push(this.swapOverlay(null, { tris }, this.colors.pick, -4));
      }
    }
    this.render();
  }

  /** 0.15 MW.604: the faces and edges pinned for the assistant, outlined in their own color (magenta, the pick color is orange): { edges: [i], faces: [i] } or null. */
  setPinMarks(m) {
    for (const o of this.pinMarks || []) { o.geometry.dispose(); o.material.dispose(); o.removeFromParent(); }
    this.pinMarks = [];
    if (m && this.data) {
      if (m.edges?.length) this.pinMarks.push(this.swapOverlay(null, { kind: 'edges', edges: m.edges }, this.colors.pin, -5));
      if (m.faces?.length && this.data.triFace) {
        const want = new Set(m.faces), tris = [];
        for (let t = 0; t < this.data.triFace.length; t++) if (want.has(this.data.triFace[t])) tris.push(t);
        if (tris.length) this.pinMarks.push(this.swapOverlay(null, { tris }, this.colors.pin, -5));
      }
    }
    this.pinMarks = this.pinMarks.filter(Boolean);
    this.render();
  }

  /**
   * 0.15 MW.858 (See-through in Split): what cuts, drawn over the see-through bodies: the faces the cut made ({ faces: [i] },
   * a tint and its outline) and/or the planes not cut yet ({ lines: [x,y,z, …] in pairs, mm }). null takes them away.
   */
  setCutMarks(m) {
    for (const o of this.cutMarks || []) { o.geometry.dispose(); o.material.dispose(); o.removeFromParent(); }
    this.cutMarks = [];
    const color = this.token('--layer-blue', '#1e48c8');
    const add = (o, order) => { o.renderOrder = order; o.raycast = () => {}; o.frustumCulled = false; this.scene.add(o); this.cutMarks.push(this.clipSection(o)); };
    const lines = (geo) => add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true })), 12);
    if (m?.faces?.length && this.data?.triFace) {
      const want = new Set(m.faces), P = this.data.positions, I = this.data.indices, pos = [];
      for (let t = 0; t < this.data.triFace.length; t++) if (want.has(this.data.triFace[t])) for (let k = 0; k < 3; k++) pos.push(P[I[t * 3 + k] * 3], P[I[t * 3 + k] * 3 + 1], P[I[t * 3 + k] * 3 + 2]);
      if (pos.length) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        lines(new THREE.EdgesGeometry(geo, 20));
        add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthTest: false, depthWrite: false })), 11);
      }
    }
    if (m?.lines?.length) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(m.lines, 3));
      lines(geo);
    }
    this.render();
  }

  /**
   * 0.16 MW.1152: the Combine / ready-shape preview: parts = [{ kind: 'added'|'removed'|'kept'|'tool'|'original', positions, indices, outline? }] drawn over the scene
   * (green, red, blue; the tool as a thin outline). Display only: not picked, saved, exported or measured. null takes it away.
   * this.previewInfo = { tris, kinds } is what a test reads.
   */
  setCombinePreview(parts) {
    for (const o of this.previewObjs || []) { o.geometry.dispose(); o.material.dispose(); o.removeFromParent(); }
    this.previewObjs = []; this.previewInfo = { tris: 0, kinds: {} };
    const look = { added: ['--layer-green', '#2e9b4e', 0.5], removed: ['--layer-red', '#c0392b', 0.82], kept: ['--layer-blue', '#1e48c8', 0.62], tool: ['--layer-ochre', '#b7791f', 0.0], original: ['--ink-3', '#6b7280', 0.14] };   // original (MW.1779): the kept target, a ghost
    for (const p of parts || []) {
      if (!p?.indices?.length) continue;
      const [tok, fb, op] = look[p.kind] || look.added;
      const color = this.token(tok, fb);
      const depthTest = !p.through;   // MW.1582: a mirrored hollow lies inside the body and is drawn through it
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(p.positions), 3));
      geo.setIndex(new THREE.BufferAttribute(Uint32Array.from(p.indices), 1));
      const add = (o, order) => { o.renderOrder = order; o.raycast = () => {}; o.frustumCulled = false; o.userData.combinePreview = p.kind; this.scene.add(o); this.previewObjs.push(o); };
      if (op > 0) {
        const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: p.through ? Math.min(op, 0.4) : op, side: THREE.DoubleSide, depthWrite: false, depthTest, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
        add(m, 13);
      }
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), new THREE.LineBasicMaterial({ color, transparent: true, opacity: op > 0 ? 1 : 0.9, depthTest }));
      add(edges, 14);
      this.previewInfo.tris += p.indices.length / 3;
      this.previewInfo.kinds[p.kind] = (this.previewInfo.kinds[p.kind] || 0) + p.indices.length / 3;
    }
    this.render();
  }

  /** Highlight a set of triangles (a picked face) or an edge segment. */
  setHighlight(sel) { this.hl = this.swapOverlay(this.hl, sel, this.colors.pick, -3); this.render(); }
  setHover(sel) {
    this.hoverSel = sel;
    const wide = this.hoverExtra && (sel?.kind === 'edges' || sel?.kind === 'edge');   // 0.15 MW.856: only an edge under the pointer
    this.hover = this.swapOverlay(this.hover, wide ? { ...sel, extra: this.hoverExtra } : sel, this.colors.hover, -2); this.render();
  }
  /** 0.15 MW.856: pixels added to the width of the edge highlighted under the pointer (0 = as it always was). */
  setHoverExtra(px) {
    const v = cleanHoverExtra(px);
    if (v === this.hoverExtra) return;
    this.hoverExtra = v;
    if (this.hover) this.setHover(this.hoverSel);
  }
  /**
   * 0.16 MW.898: Settings › PartCraft › Show hidden edges under the pointer. A second set of lines over the edge lines' own
   * positions, drawn only where the depth test fails against the faces, so a visible edge is never drawn twice. `peekBody(data,
   * { face, edge })` (given by the app) → { key, edges: Set of edge numbers } of the body under the pointer, or null = the whole part.
   */
  setHoverHidden(on) {
    this.hoverHidden = !!on;
    if (!on) { this.dropPeek(); this.render(); }
  }
  /** `under`: what the last pick met in the part ({ face, edge }), or null when the pointer is not over it. */
  showPeek(under) {
    if (!this.hoverHidden || !under || this._peekHeld || !this.edges || !this.partVisible || this.sketchFrame || SIM_OVERLAYS.some((id) => this.overlays.has(id))) { this.hidePeek(); return; }
    const body = this.edgeOfSeg ? this.peekBody?.(this.data, under) || null : null;
    const key = body ? body.key : '*';
    if (this.peek?.userData.key !== key) {
      this.dropPeek();
      const src = this.edges.geometry, geo = new THREE.BufferGeometry();
      geo.setAttribute('position', src.attributes.position);   // shared, not copied
      if (body) {
        const idx = [];
        for (let j = 0; j < this.edgeOfSeg.length; j++) if (body.edges.has(this.edgeOfSeg[j])) idx.push(2 * j, 2 * j + 1);
        geo.setIndex(idx);
      }
      this.peek = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: this.colors.ink, transparent: true, opacity: PEEK_OPACITY, depthFunc: THREE.GreaterDepth, depthWrite: false }));
      this.peek.renderOrder = 1;   // after the faces, before see-through bodies and highlights
      this.peek.raycast = () => {}; this.peek.frustumCulled = false;
      this.peek.userData = { key, segments: (body ? geo.index.count : src.attributes.position.count) / 2 };
      this.peek.visible = false;
      this.clipSection(this.peek);
      this.root.add(this.peek);
    }
    if (!this.peek.visible) { this.peek.visible = true; this.render(); }
  }
  hidePeek() { if (this.peek?.visible) { this.peek.visible = false; this.render(); } }
  dropPeek() {
    if (!this.peek) return;
    this.peek.geometry.deleteAttribute('position');   // the edge lines own it: disposing must not free it
    this.peek.geometry.dispose(); this.peek.material.dispose(); this.peek.removeFromParent();
    this.peek = null;
  }

  /** Highlights, hovers and marks follow the section's cut like the part (clipSection). */
  swapOverlay(old, sel, color, off) { return this.clipSection(this.makeOverlay(old, sel, color, off)); }
  clipSection(o) {
    if (o?.material) { o.material.clippingPlanes = this.section ? [this.sectionPlane()] : []; o.material.needsUpdate = true; }
    return o;
  }
  makeOverlay(old, sel, color, off) {
    if (old) { old.geometry.dispose(); old.material.dispose(); old.removeFromParent(); }
    const data = sel?.data || this.data;
    if (!sel || !data) return null;
    if (sel.kind === 'edge' && sel.extra) {   // 0.15 MW.856: a one-pixel line made wider: a tube half a pixel thin, plus the extra
      const a = tv(sel.a), b = tv(sel.b), d = b.clone().sub(a), L = d.length() || 1e-9;
      const r = Math.max(this.size, 1) * 1e-6;
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 8, 1, true), widen(new THREE.MeshBasicMaterial({ color, depthTest: false }), r, sel.extra + 1));
      tube.position.copy(a).add(b).multiplyScalar(0.5);
      tube.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(L));
      tube.scale.set(1, L, 1);
      tube.renderOrder = 20; tube.frustumCulled = false;
      this.scene.add(tube);
      return tube;
    }
    if (sel.kind === 'edges') {
      // whole exact edges, drawn as thin tubes (WebGL lines are one pixel wide): one cylinder per segment
      const want = new Set(sel.edges);
      const segs = [];
      if (data.edgeSegs) for (let k = 0; k < data.segEdge.length; k++) if (want.has(data.segEdge[k])) segs.push(k);
      const r = Math.max(this.size, 1) * 0.006;
      const tube = new THREE.InstancedMesh(new THREE.CylinderGeometry(r, r, 1, 8, 1, true), new THREE.MeshBasicMaterial({ color, depthTest: false }), Math.max(1, segs.length));
      const a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), m = new THREE.Matrix4(), q = new THREE.Quaternion();
      segs.forEach((k, i) => {
        a.fromArray(data.edgeSegs, k * 6); b.fromArray(data.edgeSegs, k * 6 + 3);
        const d = b.clone().sub(a), L = d.length() || 1e-9;
        q.setFromUnitVectors(up, d.divideScalar(L));
        m.compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, L, 1));
        tube.setMatrixAt(i, m);
      });
      tube.count = segs.length;
      tube.renderOrder = 20;
      if (sel.extra) { widen(tube.material, r, sel.extra); tube.frustumCulled = false; }   // 0.15 MW.856
      if (sel.matrix) { tube.matrixAutoUpdate = false; tube.matrix.fromArray(sel.matrix); }
      this.scene.add(tube);
      return tube;
    }
    if (sel.kind === 'point') {   // 0.13 MW.10: a corner picked by the "points" filter: a small ball on top of everything
      const r = Math.max(this.size, 1) * 0.012;
      const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), new THREE.MeshBasicMaterial({ color, depthTest: false }));
      ball.position.fromArray(sel.p);
      ball.renderOrder = 21;
      this.scene.add(ball);
      return ball;
    }
    if (sel.kind === 'edge') {
      const geo = new THREE.BufferGeometry().setFromPoints([tv(sel.a), tv(sel.b)]);
      const l = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, depthTest: false }));
      l.renderOrder = 20;
      this.scene.add(l);
      return l;
    }
    const tris = sel.tris || [sel.tri];
    const P = data.positions, I = data.indices;
    const pos = new Float32Array(tris.length * 9);
    tris.forEach((t, j) => { for (let k = 0; k < 3; k++) for (let c = 0; c < 3; c++) pos[j * 9 + k * 3 + c] = P[I[t * 3 + k] * 3 + c]; });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: off, polygonOffsetUnits: off }));
    if (sel.matrix) { m.matrixAutoUpdate = false; m.matrix.fromArray(sel.matrix); }
    m.renderOrder = 10;
    this.scene.add(m);
    return m;
  }

  // ---------------------------------------------------------------- assembly instances
  // 0.9 SU.749: one InstancedMesh (and one instanced LineSegments for the edges) per part, whatever the number of copies: the
  // draw calls follow the parts, not the copies. this.instances = [{ id, data, matrix, groups, batch, slot }] (light records);
  // this.batches = [{ data, mesh, edges, recs }].
  /** 0.15 MW.881: the colored faces of a part, drawn over its copies (batch.paint; `colors` = '#rrggbb' or null per triangle). A separate set of
   *  triangles with its own colors: each copy's tint would otherwise be laid over them. It shares the copies' places and takes no picks. */
  paintFaces(batch, colors) {
    const base = batch.mesh.geometry.attributes, pos = [], nor = [], col = [], c = new THREE.Color();
    colors.forEach((hex, t) => {
      if (!hex) return;
      c.set(hex);
      for (let k = t * 3; k < t * 3 + 3; k++) { pos.push(base.position.getX(k), base.position.getY(k), base.position.getZ(k)); nor.push(base.normal.getX(k), base.normal.getY(k), base.normal.getZ(k)); col.push(c.r, c.g, c.b); }
    });
    if (!pos.length) return;
    const geo = new THREE.BufferGeometry();
    for (const [name, a] of [['position', pos], ['normal', nor], ['color', col]]) geo.setAttribute(name, new THREE.Float32BufferAttribute(a, 3));
    const paint = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, ...this.surface() }), batch.mesh.count);
    paint.instanceMatrix = batch.mesh.instanceMatrix; paint.raycast = () => {};
    paint.frustumCulled = false; paint.matrixAutoUpdate = false;
    batch.paint = paint; this.root.add(paint);
  }

  clearInstances() {
    for (const b of this.batches || []) { for (const o of [b.mesh, b.edges, b.proxy]) { o.material.dispose(); o.dispose?.(); o.removeFromParent(); } }
    for (const b of this.batches || []) if (b.paint) { b.paint.geometry.dispose(); b.paint.material.dispose(); b.paint.dispose(); b.paint.removeFromParent(); }
    this.batches = [];
    this.instances = [];
    if (this.renderer) this.movingResolution(false);
  }

  /** Several parts at once: [{ id, data (kernel mesh), matrix (16) }]. Geometry is shared per part mesh; the copies of one part
   *  are drawn in one call. When only the matrices differ from the last call (same copies of the same parts), just those move. */
  setInstances(list) {
    this.clearLook(); this._hidden = null; this._look = null;
    this.dropPeek();
    for (const o of [this.mesh, this.edges]) if (o) { o.geometry.dispose(); o.material.dispose(); o.removeFromParent(); }
    this.dropFullEdges();
    this.mesh = this.edges = null; this.data = null; this.groups = null;
    this.setHighlight(null); this.setHover(null);
    const cur = this.instances;
    if (cur?.length && cur.length === list.length && this.instMode && list.every((it, k) => it.id === cur[k].id && it.data === cur[k].data && (it.color || null) === cur[k].color && (it.paint?.key || '') === cur[k].paintKey)) {   // ORS4.46; MW.881: and the same face colors
      this.moveInstances(list);
      return;
    }
    if (!cur?.length || list.length < cur.length) { this.moveLevel = 0; this._costs = []; this._warm = 0; }   // ORS4.46: another model: measured afresh
    this.clearInstances();
    this.geoCache = this.geoCache || new WeakMap();
    const box = new THREE.Box3(), tmp = new THREE.Box3(), mat = new THREE.Matrix4();
    const byData = new Map(), recOf = new Map();
    list.forEach((it) => {
      let b = byData.get(it.data);
      if (!b) { b = { data: it.data, recs: [] }; byData.set(it.data, b); }
      b.recs.push(it);
    });
    for (const [data, b] of byData) {
      let g = this.geoCache.get(data);
      if (!g) {
        const P = data.positions, I = data.indices, nt = I.length / 3;
        const pos = new Float32Array(nt * 9);
        for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) for (let c = 0; c < 3; c++) pos[t * 9 + k * 3 + c] = P[I[t * 3 + k] * 3 + c];
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.computeVertexNormals(); geo.computeBoundingBox(); geo.computeBoundingSphere();
        if (data.cornerNormals && data.cornerNormals.length === pos.length) geo.setAttribute('normal', new THREE.BufferAttribute(data.cornerNormals, 3));
        g = { geo, edges: edgeGeometry(data).geo, groups: planarGroups(data) };
        this.geoCache.set(data, g);
      }
      const n = b.recs.length;
      const mesh = new THREE.InstancedMesh(g.geo, new THREE.MeshStandardMaterial({ color: 0xffffff, ...this.surface(), polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }), n);
      const edges = new THREE.InstancedMesh(this.batchEdges(data), new THREE.LineBasicMaterial({ color: this.edgeColor() }), n);
      edges.isMesh = false; edges.isLine = true; edges.isLineSegments = true;   // three draws any InstancedMesh-flagged object once per copy: here as lines
      edges.raycast = () => {};
      // the lightweight stand-in: the part's bounding box, in the same places and colours (shared buffers), drawn while the view moves
      const bb = g.geo.boundingBox, bs = bb.getSize(new THREE.Vector3()), bc = bb.getCenter(new THREE.Vector3());
      const boxGeo = g.box || (g.box = new THREE.BoxGeometry(Math.max(bs.x, 1e-6), Math.max(bs.y, 1e-6), Math.max(bs.z, 1e-6)).translate(bc.x, bc.y, bc.z));
      const proxy = new THREE.InstancedMesh(boxGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), n);
      proxy.instanceMatrix = mesh.instanceMatrix; proxy.visible = false; proxy.raycast = () => {};
      const batch = { data, mesh, edges, proxy, recs: [], tris: g.geo.attributes.position.count / 3 };
      b.recs.forEach((it, slot) => {
        const rec = { id: it.id, data, matrix: it.matrix, groups: g.groups, batch, slot, n: 0, color: it.color || null, paintKey: it.paint?.key || '' };   // ORS4.46: color
        batch.recs.push(rec); recOf.set(it, rec);
        mesh.setMatrixAt(slot, mat.fromArray(it.matrix)); edges.instanceMatrix.array.set(it.matrix, slot * 16);
        tmp.copy(g.geo.boundingBox).applyMatrix4(mat); box.union(tmp);
      });
      for (const o of [mesh, edges, proxy]) { o.frustumCulled = false; o.matrixAutoUpdate = false; this.root.add(o); }
      const paint = b.recs.find((it) => it.paint)?.paint;
      if (paint) this.paintFaces(batch, paint.colors);
      this.batches.push(batch);
    }
    // the colour of each copy follows its place in the list (as the one-mesh-per-copy version did)
    this.instances = list.map((it, n) => { const r = recOf.get(it); r.n = n; return r; });   // in the caller's order (moveInstances relies on it)
    this.paintInstances();
    if (!box.isEmpty()) {
      this.box = box;
      const sz = box.getSize(new THREE.Vector3()).length();
      this.size = Math.max(10, sz / 1.4);
      this.buildPlanes();
    }
    this.instMode = true;
    this.instTris = this.batches.reduce((a, b) => a + b.tris * b.recs.length, 0);
    this.updateLod();
    this.applySection();
    this.render();
  }

  /** The tint of every copy: a pale cycle on paper, mid grey with a little variation on the dark model space. */
  paintInstances() {
    const palette = ['#c8ced6', '#b9c7d9', '#d6cbb9', '#c2d6c0', '#d6c0cd', '#c9c2d9'];
    const c = new THREE.Color();
    for (const b of this.batches || []) {
      for (const r of b.recs) {
        c.set(r.color || (this.dark ? '#8c96a3' : palette[r.n % palette.length]));   // ORS4.46: a copy's own color wins
        if (this.dark && !r.color) c.offsetHSL(0, 0, (r.n % 3) * 0.04);
        b.mesh.setColorAt(r.slot, c);
      }
      if (b.mesh.instanceColor) { b.mesh.instanceColor.needsUpdate = true; b.proxy.instanceColor = b.mesh.instanceColor; }
      b.edges.material.color.copy(this.edgeColor());
    }
  }

  /** Same copies of the same parts, new places: [{ id, matrix }]. Only the copies that moved are written. → batches touched */
  moveInstances(list) {
    const dirty = new Set(), m = new THREE.Matrix4();
    for (let k = 0; k < list.length; k++) {
      const r = this.instances[k], nm = list[k].matrix, om = r.matrix;
      let same = nm === om;
      if (!same) { same = true; for (let q = 0; q < 16; q++) if (nm[q] !== om[q]) { same = false; break; } }
      r.matrix = nm;
      if (same) continue;
      r.batch.mesh.setMatrixAt(r.slot, m.fromArray(nm)); r.batch.edges.instanceMatrix.array.set(nm, r.slot * 16);
      dirty.add(r.batch);
    }
    for (const b of dirty) { b.mesh.instanceMatrix.needsUpdate = true; b.edges.instanceMatrix.needsUpdate = true; b.mesh.boundingSphere = null; b.mesh.boundingBox = null; }   // MW.82: picking measures the moved copies again
    this.render();
    return dirty.size;
  }

  /** Put some copies elsewhere for now (a drag): Map id → matrix (16). */
  setInstanceMatrices(map) {
    const m = new THREE.Matrix4(), dirty = new Set();
    for (const r of this.instances || []) {
      const nm = map.get(r.id);
      if (!nm) continue;
      r.matrix = nm; r.batch.mesh.setMatrixAt(r.slot, m.fromArray(nm)); r.batch.edges.instanceMatrix.array.set(nm, r.slot * 16); dirty.add(r.batch);
    }
    for (const b of dirty) { b.mesh.instanceMatrix.needsUpdate = true; b.edges.instanceMatrix.needsUpdate = true; b.mesh.boundingSphere = null; b.mesh.boundingBox = null; }   // MW.82: picking measures the moved copies again
    this.render();
  }

  /** MW.1266: every copy drawn paler (the overlaps of an interference check are drawn over them), or as usual. */
  setInstancePale(on) {
    for (const b of this.batches || []) {
      for (const o of [b.mesh, b.proxy, b.paint]) {
        if (!o || !!o.userData.pale === !!on) continue;
        o.userData.pale = !!on;
        o.material.transparent = !!on; o.material.opacity = on ? 0.35 : 1; o.material.depthWrite = !on; o.material.needsUpdate = true;
      }
    }
    this.instPale = !!on;
    this.render();
  }

  /** 0.14 MW.551: the placed parts the pointer goes through (a Set of instance ids, or null): still drawn, never picked or hovered. */
  setInstNoPick(ids) { this.instNoPick = ids && ids.size ? new Set(ids) : null; }

  /** Hide or show every copy (an illustration drawn over them). */
  setInstancesVisible(on) { this.instHidden = !on; if (!on) for (const b of this.batches || []) { b.mesh.visible = b.edges.visible = b.proxy.visible = false; if (b.paint) b.paint.visible = false; } else this.updateLod(); this.render(); }

  // ---- lightweight display (0.9 SU.749; 0.12 ORS4.46: decided by how long frames really take, not by a triangle count)
  /**
   * 'auto' (the default): while the view moves the copies stay as their real shapes. Only when frames measured during
   * movement are slow does it give something up, one step at a time: first the edge lines, then resolution, and only if
   * frames are still very slow after both, boxes. At rest everything is drawn in full. 'full' never gives anything up.
   * 'light' (Views › Lightweight display) draws boxes all the time.
   */
  setLod(mode) { this.lodMode = ['full', 'light'].includes(mode) ? mode : 'auto'; this.updateLod(); this.render(); }
  noteMoving() {
    if ((!this.instTris && !this.lookSet.contact) || this.lodMode === 'full') return;   // MW.1679: contact shading watches a single part too
    const now = performance.now();
    if (!this.moving) {
      // after a real pause, a machine that fell back to boxes gets to try the real shapes again
      if (this.moveLevel >= LOD_BOXES && now - (this._stoppedAt || 0) > 2000) { this.moveLevel = LOD_BOXES - 1; this._costs = []; }
      this.moving = true;
    }
    clearTimeout(this._movingT);
    // a machine whose frames take longer than the pause must not look "stopped" between two of them
    this._movingT = setTimeout(() => { this.moving = false; this._stoppedAt = performance.now(); this.updateLod(); this.render(); }, Math.max(200, Math.min(1500, 2 * (this._lastCost || 0))));
    this.updateLod();
  }
  /** One frame drawn while moving took `ms` until the browser was ready for the next one (tests set frameCostForTest). */
  noteFrameCost(ms) {
    const cost = this.frameCostForTest ?? ms;
    this._lastCost = cost;
    if ((this._warm = (this._warm || 0) + 1) <= 2) return;   // the first frames of a model upload it to the graphics card
    const level = this.moveLevel || 0;
    (this._costs ||= []).push(cost);
    if (this._costs.length < 4) return;
    const sorted = this._costs.slice().sort((a, b) => a - b), median = (sorted[1] + sorted[2]) / 2;   // one hitch decides nothing
    this._costs = [];
    if (level < LOD_BOXES && median > (level === LOD_BOXES - 1 ? LOD_VERY_SLOW_MS : LOD_SLOW_MS)) { this.moveLevel = level + 1; this.updateLod(); this.render(); }
  }
  /** Which of the drawings of the copies shows now. -> true when boxes. */
  updateLod() {
    if (!this.batches?.length || this.instHidden) return false;
    const level = (this.lodMode || 'auto') === 'auto' && this.moving ? this.moveLevel || 0 : 0;
    const light = this.lodMode === 'light' || level >= LOD_BOXES;
    this.lightNow = light;
    this.lodLevelNow = level;
    for (const b of this.batches) { b.mesh.visible = !light; b.edges.visible = !light && level < 1; b.proxy.visible = light; if (b.paint) b.paint.visible = !light; }
    this.movingResolution(level >= 2 && !light);
    return light;
  }
  /** Half the resolution (never under 0.6) while a slow machine moves the view; the display's own otherwise. */
  movingResolution(low) {
    const base = safe3d.safe().on ? 1 : Math.min(window.devicePixelRatio || 1, 2), want = low ? Math.max(0.6, base * 0.5) : base;
    if (this.renderer.getPixelRatio() !== want) this.renderer.setPixelRatio(want);
  }

  // ---------------------------------------------------------------- live section (0.4 P13)
  /**
   * Cut the part (or every assembly instance) by a plane: sec = { n: [x,y,z] (unit, world), c (mm: points with n·p > c
   * are cut away), caps: bool } or null. Clipping planes on the body and edge materials; caps by the stencil buffer
   * (back faces +1, front faces −1 per closed body, then one quad on the plane where the count is not 0). Display only;
   * picks ignore what is cut away. Kept across setMesh / setInstances until set again. 0.15 MW.838: sec.follow() → { n, c }
   * is asked before every frame (followSection), for a plane that turns with the view.
   */
  setSection(sec) {
    this.section = sec ? { n: [...sec.n], c: sec.c, caps: sec.caps !== false, ...(sec.follow ? { follow: sec.follow } : {}) } : null;
    this.applySection();
    this.onSection?.();   // 0.15 MW.736: Measure lets go of arcs picked on the old cut
    this.render();
  }
  /** The section's plane in three.js form (keeps n·p + constant ≥ 0, i.e. n·p ≤ c), or null. */
  sectionPlane() {
    const s = this.section;
    if (!s) return null;
    // one object, shared by every material that is cut, so moving the cut rebuilds nothing
    const p = this._secPlane || (this._secPlane = new THREE.Plane());
    p.normal.set(-s.n[0], -s.n[1], -s.n[2]); p.constant = s.c;
    return p;
  }
  /** 0.15 MW.838: just before a frame is drawn, a cut that follows the view moves to where it belongs for this camera. */
  followSection() {
    const s = this.section;
    if (!s?.follow) return;
    const to = s.follow();
    if (Math.abs(to.c - s.c) < 1e-9 && to.n.every((v, i) => Math.abs(v - s.n[i]) < 1e-12)) return;   // a pan or zoom: it stays
    s.n = [...to.n]; s.c = to.c;
    this.sectionPlane();
    this.placeCap();
    this.onSection?.();
  }
  /** The filled quad lies on the plane, under the middle of the model. */
  placeCap() {
    const q = this.capQuad;
    if (!q) return;
    const n = new THREE.Vector3(...this.section.n), ctr = this.box.getCenter(new THREE.Vector3());
    q.position.copy(ctr).addScaledVector(n, this.section.c - n.dot(ctr));
    q.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
  }
  applySection() {
    for (const o of this.capParts || []) { o.material.dispose(); o.removeFromParent(); }
    if (this.capQuad) { this.capQuad.geometry.dispose(); this.capQuad.material.dispose(); this.capQuad.removeFromParent(); this.capQuad = null; }
    this.capParts = [];
    const plane = this.sectionPlane(), planes = plane ? [plane] : [];
    const bodies = this.instMode && this.batches?.length ? this.batches.map((b) => [b.mesh, b.edges]) : this.mesh ? [[this.mesh, this.edges]] : [];
    for (const [m, e] of bodies) for (const o of [m, e]) if (o) { o.material.clippingPlanes = planes; o.material.needsUpdate = true; }
    for (const b of this.batches || []) { b.proxy.material.clippingPlanes = planes; b.proxy.material.needsUpdate = true; if (b.paint) { b.paint.material.clippingPlanes = planes; b.paint.material.needsUpdate = true; } }
    for (const o of [this.hl, this.hover, ...(this.marks || []), ...(this.clearParts || []), ...(this.cutMarks || []), this.wireLines, this.peek, this.overlays.get('flushHatch')]) this.clipSection(o);
    if (!plane || !this.section.caps || !bodies.length) return;
    // stencil writers: same geometry and placement as each body, colour and depth untouched
    const writer = (side, op) => new THREE.MeshBasicMaterial({ side, clippingPlanes: planes, colorWrite: false, depthWrite: false, depthTest: false,
      stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, stencilFail: op, stencilZFail: op, stencilZPass: op });
    for (const [m] of bodies) {
      for (const [side, op] of [[THREE.BackSide, THREE.IncrementWrapStencilOp], [THREE.FrontSide, THREE.DecrementWrapStencilOp]]) {
        const w = m.isInstancedMesh ? new THREE.InstancedMesh(m.geometry, writer(side, op), m.count) : new THREE.Mesh(m.geometry, writer(side, op));
        if (m.isInstancedMesh) { w.instanceMatrix = m.instanceMatrix; w.frustumCulled = false; }   // the same places, shared
        w.matrixAutoUpdate = m.matrixAutoUpdate; w.matrix.copy(m.matrix); w.matrixWorldNeedsUpdate = true;
        w.renderOrder = 1; w.raycast = () => {};
        m.parent.add(w); this.capParts.push(w);
      }
      m.renderOrder = 3;
    }
    // the cap: a quad on the plane over the whole model, drawn where the stencil count is not 0, then the count is reset
    const L = Math.max(10, this.box.getSize(new THREE.Vector3()).length() * 1.5);
    const geo = new THREE.PlaneGeometry(L, L);
    const mat = new THREE.MeshStandardMaterial({ color: this.capColor(), roughness: 0.9, metalness: 0, side: THREE.DoubleSide,
      stencilWrite: true, stencilRef: 0, stencilFunc: THREE.NotEqualStencilFunc, stencilFail: THREE.ReplaceStencilOp, stencilZFail: THREE.ReplaceStencilOp, stencilZPass: THREE.ReplaceStencilOp });
    const q = new THREE.Mesh(geo, mat);
    q.renderOrder = 2; q.raycast = () => {};
    q.userData.sectionCap = true;
    this.root.add(q); this.capQuad = q;
    this.placeCap();
  }
  /** Cut faces read as solid material: the body colour shifted toward the theme's warm layer colour. */
  capColor() {
    const c = new THREE.Color(this.token('--layer-red', '#c0392b'));
    return (this.bodyColor || new THREE.Color('#c8ced6')).clone().lerp(c, 0.6);
  }

  /** Reference geometry (design-ui.js): [{ id, kind:'plane', corners:[4×xyz] } | { id, kind:'axis', a, b } | { id, kind:'point', p } | { id, kind:'helix', pts },
   *  each with selected?; planes are translucent quads, axes dashed lines, points small crosses. Picked as { kind:'ref', id }. */
  setRefs(list) {
    for (const o of [...this.refs.children]) { o.geometry?.dispose(); o.material?.dispose(); o.removeFromParent(); }
    for (const g of list || []) {
      const col = g.selected ? this.colors.pick : this.colors.plane;
      if (g.kind === 'plane') {
        const c = g.corners.map(tv);
        const fill = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([c[0], c[1], c[2], c[0], c[2], c[3]]), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: g.selected ? 0.22 : 0.1, side: THREE.DoubleSide, depthWrite: false }));
        fill.userData.ref = g.id;
        const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(c), new THREE.LineBasicMaterial({ color: col }));
        line.userData.ref = g.id;
        this.refs.add(fill, line);
      } else if (g.kind === 'helix') {   // 0.13 MW.2: a helix curve, a polyline, selectable like the other references
        const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(g.pts.map(tv)), new THREE.LineBasicMaterial({ color: col, depthTest: false }));
        l.renderOrder = 16;
        l.userData.ref = g.id;
        this.refs.add(l);
      } else {
        const s = this.size * 0.03;
        const segs = g.kind === 'axis' ? [g.a, g.b] : [0, 1, 2].flatMap((k) => { const d = [0, 0, 0]; d[k] = s; return [g.p.map((v, i) => v - d[i]), g.p.map((v, i) => v + d[i])]; });
        const geo = new THREE.BufferGeometry().setFromPoints(segs.map(tv));
        const l = new THREE.LineSegments(geo, g.kind === 'axis' ? new THREE.LineDashedMaterial({ color: col, dashSize: this.size / 30, gapSize: this.size / 60, depthTest: false }) : new THREE.LineBasicMaterial({ color: col, depthTest: false }));
        if (g.kind === 'axis') l.computeLineDistances();
        l.renderOrder = 16;
        l.userData.ref = g.id;
        this.refs.add(l);
      }
    }
    this.render();
  }

  /** Sketches shown in the model (world-space polylines), each { pts: [[x,y,z]…], color?, dashed? }. */
  setSketchLines(list) {
    for (const o of [...this.extra.children]) { o.geometry?.dispose(); o.material?.dispose(); o.removeFromParent(); }
    for (const s of list) {
      const geo = new THREE.BufferGeometry().setFromPoints(s.pts.map(tv));
      const mat = s.dashed ? new THREE.LineDashedMaterial({ color: s.color || this.colors.sk, dashSize: this.size / 40, gapSize: this.size / 60, depthTest: false })
        : new THREE.LineBasicMaterial({ color: s.color || this.colors.sk, depthTest: false });
      const l = new THREE.Line(geo, mat);
      if (s.dashed) l.computeLineDistances();
      if (s.sketch) l.userData.sketch = s.sketch;
      if (s.curve) l.userData.curve = s.curve;   // MW.1571
      if (s.nopick) l.userData.nopick = true;   // 0.14 MW.551: drawn, but the pointer goes through it
      l.renderOrder = 15;
      this.extra.add(l);
    }
    this.render();
  }

  /** 0.14 MW.162: the sketch whose shown line is within `tol` pixels of the pointer (the nearest), or null. */
  sketchAt(clientX, clientY, tol = 6) {
    const r = this.canvas.getBoundingClientRect(), v = new THREE.Vector3(), x = clientX - r.left, y = clientY - r.top;
    let best = null, near = tol;
    for (const l of this.extra.children) {
      const id = l.userData.sketch;
      if (!id || l.userData.nopick) continue;
      const a = l.geometry.attributes.position;
      let px = 0, py = 0;
      for (let i = 0; i < a.count; i++) {
        v.fromBufferAttribute(a, i).project(this.camera);
        const sx = (v.x + 1) / 2 * r.width, sy = (1 - v.y) / 2 * r.height;
        if (i) {
          const dx = sx - px, dy = sy - py, k = Math.max(0, Math.min(1, ((x - px) * dx + (y - py) * dy) / (dx * dx + dy * dy || 1)));
          const d = Math.hypot(x - px - k * dx, y - py - k * dy);
          if (d <= near) { near = d; best = id; }
        }
        px = sx; py = sy;
      }
    }
    return best;
  }

  /** MW.1571: the sketch curve shown within `tol` pixels of the pointer, the nearest in depth first → { sketch, id } or null. */
  curveAt(clientX, clientY, tol = 10, allows = null) {
    const r = this.canvas.getBoundingClientRect(), v = new THREE.Vector3(), x = clientX - r.left, y = clientY - r.top;
    this.camera.updateMatrixWorld();
    const found = [];
    for (const l of this.extra.children) {
      const sketch = l.userData.sketch, id = l.userData.curve;
      if (!sketch || !id || l.userData.nopick || (allows && !allows(sketch))) continue;
      const a = l.geometry.attributes.position;
      let px = 0, py = 0, pz = 0, best = null;
      for (let i = 0; i < a.count; i++) {
        v.fromBufferAttribute(a, i).applyMatrix4(this.camera.matrixWorldInverse);
        const depth = -v.z;
        v.applyMatrix4(this.camera.projectionMatrix);
        const sx = (v.x + 1) / 2 * r.width, sy = (1 - v.y) / 2 * r.height;
        if (i) {
          const dx = sx - px, dy = sy - py, k = Math.max(0, Math.min(1, ((x - px) * dx + (y - py) * dy) / (dx * dx + dy * dy || 1)));
          const d = Math.hypot(x - px - k * dx, y - py - k * dy);
          if (d <= tol && (!best || d < best.d)) best = { d, depth: pz + k * (depth - pz) };
        }
        px = sx; py = sy; pz = depth;
      }
      if (best) found.push({ sketch, id, ...best });
    }
    const same = Math.max(this.size || 1, 1) * 2e-3;   // two curves this close in depth are told apart on the screen
    found.sort((a, b) => (Math.abs(a.depth - b.depth) > same ? a.depth - b.depth : a.d - b.d));
    return found.length ? { sketch: found[0].sketch, id: found[0].id } : null;
  }

  // ---------------------------------------------------------------- camera
  view(name = 'iso') {
    this.lookAlong(...this.sideOf(name));
  }
  /** [direction towards the viewer, up] of a standard side. */
  sideOf(name) {
    const dirs = {
      iso: [1, 0.8, 1], front: [0, 0, 1], back: [0, 0, -1], top: [0, 1, 0], bottom: [0, -1, 0], right: [1, 0, 0], left: [-1, 0, 0],
    };
    const d = tv(dirs[name] || dirs.iso).normalize();
    const up = name === 'top' ? new THREE.Vector3(0, 0, -1) : name === 'bottom' ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    return [d, up];
  }

  /** 0.14 MW.253: draw one frame and hand the canvas to take() in the same task. With a side name the frame is drawn from
   *  that side, fitted, and the person's camera is put back before the screen shows anything (the controls are not told). */
  frame(take, name = null) {
    const cam = this.camera;
    const keep = name && !this.sketchFrame ? { position: cam.position.clone(), quaternion: cam.quaternion.clone(), up: cam.up.clone(), near: cam.near, far: cam.far, zoom: cam.zoom, viewHalf: this.viewHalf, target: this.controls.target.clone() } : null;
    try {
      if (keep) this.aim(...this.sideOf(name));
      this.renderNow();
      return take(this.canvas);
    } finally {
      if (keep) {
        cam.position.copy(keep.position); cam.quaternion.copy(keep.quaternion); cam.up.copy(keep.up);
        cam.near = keep.near; cam.far = keep.far; cam.zoom = keep.zoom; this.viewHalf = keep.viewHalf;
        this.controls.target.copy(keep.target);
        this.updateFrustum();
        this.renderNow();
      }
    }
  }

  // ---- held flat on a side (0.16 MW.1249, view-hold.js): no turning, by any hand; pan, zoom and another side go on
  /** The camera as view-hold.js keeps it. */
  holdState() {
    const s = this.camState();
    return { dir: s.target.map((x, i) => x - s.eye[i]), up: s.up, persp: false, target: s.target, zoom: s.half };
  }
  /** Hold the side looked from. → its name, or null (the view is not on a side). */
  holdView() {
    if (this.sketchFrame) return null;
    this.stopMove();
    const h = VH.hold(this.holdState());
    if (!h) return null;
    this.held = h;
    this.controls.enableRotate = false;
    this.controls.touches.TWO = THREE.TOUCH.DOLLY_PAN;
    this.onHoldChange?.();
    return h.side;
  }
  /** Let go of the view. back = turn back to where it was before the hold, in `ms`. → whether it was held. */
  releaseView({ back = false, ms = 300 } = {}) {
    const h = this.held;
    if (!h) return false;
    this.held = null;
    this.controls.enableRotate = true;
    this.controls.touches.TWO = this.prefs.touchTwo === 'turn' ? THREE.TOUCH.DOLLY_ROTATE : THREE.TOUCH.DOLLY_PAN;
    this.onHoldChange?.();
    if (back) {
      const v = VH.release(h), l = Math.hypot(...v.dir) || 1;
      this.moveTo({ eye: v.target.map((x, i) => x - v.dir[i] / l * 100), target: v.target, up: v.up, half: v.zoom, lens: 'parallel' }, ms);
    }
    return true;
  }
  /** After a move by a command: on a side the hold goes with it, anywhere else it ends (without the turn back). */
  keepHold(dir) {
    if (!this.held) return;
    const side = VH.sideOfDir(dir);
    if (!side) this.releaseView(); else this.heldTo(side);
  }
  heldTo(side) {
    if (!this.held || this.held.side === side) return;
    this.held = { ...this.held, side };
    this.onHoldChange?.();
  }
  /** Something tried to turn a held view. → true when it is held (the caller does not turn). */
  turnRefused() {
    if (!this.held) return false;
    this.onHeldTurn?.();
    return true;
  }

  // ---- saved views (0.14 MW.160, named-views.js)
  /** The camera as a saved view keeps it: { eye, target, up (screen up), half (half the height shown, mm), lens }. */
  camState() {
    const cam = this.camera;
    cam.updateMatrixWorld();
    const e = cam.matrixWorld.elements;
    return { eye: cam.position.toArray(), target: this.controls.target.toArray(), up: [e[4], e[5], e[6]], half: (this.viewHalf || this.size) / cam.zoom, lens: 'parallel' };
  }
  /** Put a frame ({ dir, up, target, half }, named-views.js camFrame) on the camera. last = settle it for orbiting. */
  putFrame(f, last = true) {
    const cam = this.camera, T = this.controls.target;
    const own = this.mesh || this.instances?.length ? this.box : null;
    const box = own && this.extraBox ? own.clone().union(this.extraBox) : own || this.extraBox || new THREE.Box3(new THREE.Vector3(-this.size * 0.6, -this.size * 0.6, -this.size * 0.6), new THREE.Vector3(this.size * 0.6, this.size * 0.6, this.size * 0.6));
    const r = Math.max(box.getSize(new THREE.Vector3()).length() / 2, 1);
    T.set(f.target[0], f.target[1], f.target[2]);
    // a parallel view looks the same from any distance: far enough out that nothing of the model is cut off
    const dist = r * 4 + T.distanceTo(box.getCenter(new THREE.Vector3()));
    cam.position.set(T.x - f.dir[0] * dist, T.y - f.dir[1] * dist, T.z - f.dir[2] * dist);
    applyThreeView(cam, this.controls, { dir: toCube(f.dir, true), up: toCube(f.up, true) }, { yUp: true, final: false });
    if (last) {
      // orbiting turns about +Y: keep that as the camera's up unless the saved picture was rolled (or looks straight down or up)
      const d = tv(f.dir).normalize(), u = tv(f.up).normalize();
      const level = new THREE.Vector3(0, 1, 0).addScaledVector(d, -d.y);
      if (Math.abs(d.y) > 0.9999) applyThreeView(cam, this.controls, { dir: toCube(f.dir, true), up: toCube(f.up, true) }, { yUp: true, final: true });
      else if (level.normalize().dot(u) > 0.99999) { cam.up.set(0, 1, 0); cam.lookAt(T); }
    }
    cam.near = 0.01 * r; cam.far = dist + r * 6;
    cam.zoom = 1;
    this.viewHalf = f.half;
    this.updateFrustum();
    if (last) this.controls.update();
    if (last) this.keepHold(f.dir);
    this.render();
  }
  /** Go to a saved camera, in `ms` (0 = at once), turning the short way round. Any other move of the view ends it. */
  moveTo(to, ms = 300) {
    if (this.sketchFrame) return;
    this.stopMove();
    const a = camFrame(this.camState()), b = camFrame(to);
    if (!(ms > 0)) { this.putFrame(b); return; }
    const t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, Math.max(0, (now - t0) / ms));
      this.putFrame(blendFrame(a, b, k), k >= 1);
      this._move = k < 1 ? requestAnimationFrame(step) : 0;
    };
    this._move = requestAnimationFrame(step);
  }
  stopMove() { if (this._move) { cancelAnimationFrame(this._move); this._move = 0; } }

  /** MW.1266: turn to nothing, slide and zoom so the box (min and max, mm) fills the view with some room around it. */
  frameBox(min, max, ms = 300) {
    const s = this.camState(), mid = min.map((v, k) => (v + max[k]) / 2), r = Math.hypot(...max.map((v, k) => v - min[k])) / 2;
    this.moveTo({ eye: s.eye.map((v, k) => v - s.target[k] + mid[k]), target: mid, up: s.up, half: Math.max(r * 1.25, 1e-3) }, ms);
  }

  /** MW.1385: turn to look along dir (from the eye into the model) with `up` up, fitted to what this document shows. */
  lookFrom(dir, up, ms = 300) {
    if (this.sketchFrame) return;
    const own = this.mesh || this.instances?.length ? this.box : null;
    const box = own && this.extraBox ? own.clone().union(this.extraBox) : own || this.extraBox || new THREE.Box3(new THREE.Vector3(-this.size * 0.6, -this.size * 0.6, -this.size * 0.6), new THREE.Vector3(this.size * 0.6, this.size * 0.6, this.size * 0.6));
    const mid = box.getCenter(new THREE.Vector3()).toArray(), r = Math.max(box.getSize(new THREE.Vector3()).length() / 2, 1);
    this.moveTo({ eye: mid.map((v, k) => v - dir[k] * r * 4), target: mid, up, half: r * 1.1 }, ms);
  }

  /** Look at the model from direction d (towards the viewer), fitted. */
  lookAlong(d, up = new THREE.Vector3(0, 1, 0)) {
    if (this.sketchFrame) return;
    this.stopMove();
    this.aim(d, up);
    this.controls.update();
    this.keepHold([-d.x, -d.y, -d.z]);
    this.render();
  }
  aim(d, up) {
    const own = this.mesh || this.instances?.length ? this.box : null;
    const box = own && this.extraBox ? own.clone().union(this.extraBox) : own || this.extraBox || new THREE.Box3(new THREE.Vector3(-this.size * 0.6, -this.size * 0.6, -this.size * 0.6), new THREE.Vector3(this.size * 0.6, this.size * 0.6, this.size * 0.6));
    const c = box.getCenter(new THREE.Vector3());
    const r = Math.max(box.getSize(new THREE.Vector3()).length() / 2, 1);
    this.camera.up.copy(up);
    this.camera.position.copy(c).addScaledVector(d, r * 4);
    this.camera.near = 0.01 * r; this.camera.far = r * 10;
    this.viewHalf = r * 1.1;
    this.camera.zoom = 1;
    this.controls.target.copy(c);
    this.updateFrustum();
    this.camera.lookAt(c);
  }
  /** Which mouse button turns the view (Settings › PartCraft): 'left' (left orbits, middle/right pan) or
   *  'middle' (middle orbits, Shift/Ctrl + middle or right pans; the left button only picks). */
  setOrbitButton(which) {
    this.orbitButton = which === 'middle' ? 'middle' : 'left';
    // 0.14 MW.185: the chosen set of mouse buttons; the PartCraft set is the style's buttons (IP.3), else the setting above
    this.map = mouseMap(this.prefs, this._inputMouse?.orbit3d, this.orbitButton);
    const o = this.map.orbit3d;
    this.controls.mouseButtons = { LEFT: mouseAct(o.left), MIDDLE: mouseAct(o.middle), RIGHT: mouseAct(o.right) };
  }
  // ---------------------------------------------------------------- how the view turns (0.14 MW.185, view-turn.js)
  /** The person's choices (partcraft.js): style, speeds, set of mouse buttons, two fingers, step. */
  setViewPrefs(v) {
    const was = this.prefs;
    this.prefs = cleanView(v);
    const c = this.controls, p = this.prefs;
    c.rotateSpeed = p.turnSpeed;
    c.panSpeed = p.panSpeed;
    c.zoomSpeed = (this._inputMouse?.zoomSpeed ?? 1) * p.zoomSpeed;
    c.touches = { ONE: THREE.TOUCH.ROTATE, TWO: p.touchTwo === 'turn' ? THREE.TOUCH.DOLLY_ROTATE : THREE.TOUCH.DOLLY_PAN };
    this.setOrbitButton(this.orbitButton);
    if (this.held) c.touches.TWO = THREE.TOUCH.DOLLY_PAN;
    if (was.turnStyle === 'free' && p.turnStyle === 'upright') this.levelView();
  }
  // ---------------------------------------------------------------- turn about the selection (0.14 MW.467)
  /** The middle of the box of what is picked (a face, edge, body or corner and the Shift picks), or null: nothing picked or the setting is off. */
  turnPoint() {
    if (!this.prefs.aboutSel || this.sketchFrame) return null;
    const box = new THREE.Box3(), one = new THREE.Box3();
    for (const o of [this.hl, ...(this.marks || [])]) if (o) { one.setFromObject(o); if (!one.isEmpty()) box.union(one); }
    return box.isEmpty() ? null : box.getCenter(new THREE.Vector3());
  }
  _camAxes() {
    this.camera.updateMatrixWorld();
    const e = this.camera.matrixWorld.elements;
    return { pos: this.camera.position.toArray(), right: [e[0], e[1], e[2]], up: [e[4], e[5], e[6]] };
  }
  /** Before a turn: remember where the turn point is on screen (the camera does not move, so the picture cannot jump). */
  holdBegin() {
    const P = this.turnPoint();
    this._hold = P ? { P: P.toArray(), c: this._camAxes(), q: this.camera.quaternion.clone() } : null;
  }
  /** After OrbitControls moved the camera: if it turned, slide it so the turn point is where it was on screen; else just note the new place. */
  holdTurn() {
    const h = this._hold;
    if (!h || this._holding) return;
    const c1 = this._camAxes();
    if (this.camera.quaternion.angleTo(h.q) > 1e-9) {
      const d = holdShift(h.P, h.c, c1);
      this._holding = true;
      this.camera.position.add(new THREE.Vector3(...d)); this.controls.target.add(new THREE.Vector3(...d));
      this.camera.updateMatrixWorld();
      this._holding = false;
      this.turnMark(true, h.P);
    }
    h.c = this._camAxes(); h.q = this.camera.quaternion.clone();
  }
  /** A small cross at the turn point while turning. */
  turnMark(on, P) {
    if (!on) { if (this._mark) { this._mark.visible = false; this.render(); } return; }
    if (!this._mark) {
      const g = new THREE.BufferGeometry().setFromPoints([[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1]].map((a) => tv(a)));
      this._mark = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: this.colors.pick, depthTest: false }));
      this._mark.renderOrder = 22; this._mark.userData.turnMark = true;
      this.scene.add(this._mark);
    }
    this._mark.position.fromArray(P);
    this._mark.scale.setScalar(Math.max(this.size, 1) * 0.03);
    this._mark.visible = true;
  }
  /** Back to up = +Y after free turning, looking the same way. */
  levelView() {
    if (this.sketchFrame) return;
    this.camera.updateMatrixWorld();
    const e = this.camera.matrixWorld.elements;
    applyThreeView(this.camera, this.controls, { dir: toCube([-e[8], -e[9], -e[10]], true), up: toCube([e[4], e[5], e[6]], true) }, { yUp: true, final: true });
    this.render();
  }
  /** What a turn starts from: the camera's offset from the pivot, its up and its screen axes, and how far it has turned. */
  turnBase() {
    this.camera.updateMatrixWorld();
    const e = this.camera.matrixWorld.elements, off = this.camera.position.clone().sub(this.controls.target);
    const radius = off.length() || 1;
    return { off: off.toArray(), up: this.camera.up.toArray(), axes: [[e[0], e[1], e[2]], [e[4], e[5], e[6]], [e[8], e[9], e[10]]], q: [0, 0, 0, 1],
      radius, theta: Math.atan2(off.x, off.z), phi: Math.acos(Math.min(1, Math.max(-1, off.y / radius))) };
  }
  placeTurn(off, up) {
    const t = this.controls.target;
    this.camera.position.set(t.x + off[0], t.y + off[1], t.z + off[2]);
    if (up) this.camera.up.set(up[0], up[1], up[2]);
    this.camera.lookAt(t);
  }
  /** Free turning: turn by a rotation vector in the turn's own screen axes (it turns the model; the camera goes the other way). */
  freeStep(turn, v, step = 0) {
    const [r, u, b] = turn.axes;
    const w = qRotate(turn.q, [0, 1, 2].map((i) => r[i] * v[0] + u[i] * v[1] + b[i] * v[2]));
    turn.q = qMul(qFromVector([-w[0], -w[1], -w[2]]), turn.q);
    const q = qSnap(turn.q, step);
    this.placeTurn(qRotate(q, turn.off), qRotate(q, turn.up));
  }
  /** One step of a turning drag (px in the canvas). → false = upright without a step: OrbitControls turns it as before. */
  turnDrag(prev, next, step) {
    this.holdBegin();
    const turn = this._turn || (this._turn = this.turnBase());
    const h = Math.max(this.canvas.clientHeight, 1), p = this.prefs;
    if (p.turnStyle === 'free') { this.freeStep(turn, dragTurn(prev, next, { w: this.canvas.clientWidth, h }, p.turnSpeed), step); return true; }
    const k = 2 * Math.PI * p.turnSpeed / h, EPS = 1e-6;
    turn.theta -= (next[0] - prev[0]) * k;
    turn.phi = Math.min(Math.PI - EPS, Math.max(EPS, turn.phi - (next[1] - prev[1]) * k));
    if (!step) return false;
    const theta = snapAngle(turn.theta, step), phi = Math.min(Math.PI - EPS, Math.max(EPS, snapAngle(turn.phi, step)));
    this.placeTurn([turn.radius * Math.sin(phi) * Math.sin(theta), turn.radius * Math.cos(phi), turn.radius * Math.sin(phi) * Math.cos(theta)], null);
    return true;
  }
  /** Hooks into the orbit control: free turning and the step, chords of mouse buttons, three fingers panning. */
  bindTurning() {
    const c = this.controls, canvas = this.canvas;
    const mouseStart = c._handleMouseDownRotate.bind(c), mouseMove = c._handleMouseMoveRotate.bind(c);
    const touchStart = c._handleTouchStartRotate.bind(c), touchMove = c._handleTouchMoveRotate.bind(c);
    c._handleMouseDownRotate = (e) => { this._turn = null; this._levelDown = false; mouseStart(e); };
    c._handleTouchStartRotate = (e) => { this._turn = null; touchStart(e); };
    const drag = (x, y, step) => {
      const r = canvas.getBoundingClientRect();
      const done = this.turnDrag([c._rotateStart.x - r.left, c._rotateStart.y - r.top], [x - r.left, y - r.top], step);
      if (done) c._rotateStart.set(x, y);
      return done;
    };
    // Shift pressed during a turn steps it; Shift held at the press keeps its old meaning (it swaps turn and pan)
    // 0.16 MW.1249: with the level key down, free turning is upright turning, after levelling the view once
    c._handleMouseMoveRotate = (e) => {
      if (this.prefs.turnStyle === 'free') {
        if (levelKey(e)) {
          if (!this._levelDown) { this._levelDown = true; this._turn = null; this.levelView(); }
          mouseMove(e);
          return;
        }
        if (this._levelDown) { this._levelDown = false; this._turn = null; }   // free turning goes on from here
      }
      if (drag(e.clientX, e.clientY, e.shiftKey && !this._shiftAtPress ? this.prefs.turnStep : 0)) c.update(); else mouseMove(e);
    };
    c._handleTouchMoveRotate = (e) => {
      let x = e.pageX, y = e.pageY;
      if (c._pointers.length > 1) { const o = c._getSecondPointerPosition(e); x = (x + o.x) / 2; y = (y + o.y) / 2; }
      const sx = window.scrollX, sy = window.scrollY, r = canvas.getBoundingClientRect();
      const done = this.turnDrag([c._rotateStart.x - sx - r.left, c._rotateStart.y - sy - r.top], [x - sx - r.left, y - sy - r.top], this.stepOn ? this.prefs.turnStep : 0);
      if (done) c._rotateStart.set(x, y); else touchMove(e);
    };

    const press = c._onMouseDown;
    c._onMouseDown = (e) => {
      if (e.pointerType === 'pen' && e.button === 0 && this.penStill?.()) {   // MW.1664: the pen never turns the view
        const keep = c.mouseButtons;
        c.mouseButtons = { ...keep, LEFT: null };
        press(e);
        c.mouseButtons = keep;
        return;
      }
      const act = [c.mouseButtons.LEFT, c.mouseButtons.MIDDLE, c.mouseButtons.RIGHT][e.button];
      const mod = e.ctrlKey || e.metaKey || e.shiftKey;
      if (this.held) this._heldPress = (act === THREE.MOUSE.ROTATE && !mod) || (act === THREE.MOUSE.PAN && mod) ? [e.clientX, e.clientY] : null;
      else if (act === THREE.MOUSE.ROTATE && this.prefs.turnStyle === 'free' && levelKey(e)) {
        press({ button: e.button, clientX: e.clientX, clientY: e.clientY, pageX: e.pageX, pageY: e.pageY, ctrlKey: false, metaKey: false, shiftKey: false, altKey: true });
        return;
      }
      press(e);
    };
    const heldMove = (e) => {   // the hint comes when a turn is really tried (the pointer moved), not on a click that picks
      const p = this._heldPress;
      if (p && this.held && Math.hypot(e.clientX - p[0], e.clientY - p[1]) > 4) { this._heldPress = null; this.turnRefused(); }
    };
    canvas.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') this._heldPress = this.held && fingers.size === 0 ? [e.clientX, e.clientY] : null; }, { capture: true });
    canvas.addEventListener('pointermove', heldMove);
    for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, () => { this._heldPress = null; });

    let held = 0, chorded = false;
    const fingers = new Map();
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') { fingers.set(e.pointerId, [e.clientX, e.clientY]); return; }
      this._shiftAtPress = e.shiftKey; held = e.buttons; chorded = false;
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') {
        if (!fingers.has(e.pointerId)) return;
        const was = fingers.get(e.pointerId);
        fingers.set(e.pointerId, [e.clientX, e.clientY]);
        // two fingers turn: three pan (the orbit control does nothing with three)
        if (fingers.size === 3 && this.prefs.touchTwo === 'turn' && c.enabled) {
          const k = this.prefs.panSpeed / 3;
          this.panBy((e.clientX - was[0]) * k / Math.max(canvas.clientWidth, 1), (e.clientY - was[1]) * k / Math.max(canvas.clientHeight, 1));
        }
        return;
      }
      if (e.buttons === held) return;
      held = e.buttons;
      if (!c.enabled || !held || !Object.keys(this.map.chords).length || !c._pointers.includes(e.pointerId)) return;
      const chord = (held & (held - 1)) !== 0;   // more than one button
      const act = chord ? chordAction(this.map, held) : chorded ? 'none' : chordAction(this.map, held);   // after a chord, nothing until all are up
      chorded = chorded || chord;
      if (act === 'none') { c.state = -1; return; }
      const keep = c.mouseButtons;
      c.mouseButtons = { LEFT: mouseAct(act) };
      c._onMouseDown({ button: 0, clientX: e.clientX, clientY: e.clientY });
      c.mouseButtons = keep;
    });
    for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, (e) => { fingers.delete(e.pointerId); });
  }
  /** Middle click (a set that centres): the point under the pointer becomes the pivot and the middle of the view. → done */
  centerAt(clientX, clientY) {
    if (this.sketchFrame || !this.controls.enabled) return false;
    let p = this.vertexAt(clientX, clientY)?.p;
    if (!p) {
      const h = this.pickAt(clientX, clientY, { planes: false });
      if (h?.kind === 'face') p = h.worldPoint || h.point;
      else if (h?.kind === 'edge') { const on = new THREE.Vector3(); this.ray(clientX, clientY).ray.distanceSqToSegment(tv(h.a), tv(h.b), null, on); p = on.toArray(); }
    }
    if (!p) return false;
    this.stopMove();
    const d = tv(p).sub(this.controls.target);
    this.camera.position.add(d); this.controls.target.add(d);
    this.controls.update();
    this.render();
    return true;
  }
  /** Keyboard navigation: turn about the target (degrees), pan (fractions of the view), zoom (factor). */
  orbitBy(yawDeg, pitchDeg) {
    if (this.sketchFrame || this.turnRefused()) return;   // 0.16 MW.1249: held
    this.holdBegin();
    clearTimeout(this._markT); this._markT = setTimeout(() => this.turnMark(false), 700);
    if (this.prefs.turnStyle === 'free') {   // 0.14 MW.185: about the screen's own axes (freeStep turns the model: the reverse of the camera)
      const turn = this.turnBase();
      this.freeStep(turn, [0, -yawDeg * Math.PI / 180, 0]);
      const next = this.turnBase();
      this.freeStep(next, [pitchDeg * Math.PI / 180, 0, 0]);
      this.controls.update(); this.render();
      return;
    }
    const t = this.controls.target, off = this.camera.position.clone().sub(t);
    const up = this.camera.up.clone().normalize();
    off.applyAxisAngle(up, yawDeg * Math.PI / 180);
    const right = new THREE.Vector3().crossVectors(up, off).normalize();
    const turned = off.clone().applyAxisAngle(right, -pitchDeg * Math.PI / 180);
    if (Math.abs(turned.clone().normalize().dot(up)) < 0.995) off.copy(turned);
    this.camera.position.copy(t).add(off);
    this.camera.lookAt(t);
    this.controls.update();
    this.render();
  }
  /** Free turning: roll the picture about the line of sight by deg (positive = clockwise). */
  rollBy(deg) {
    if (this.sketchFrame || this.turnRefused()) return;
    this.holdBegin();
    clearTimeout(this._markT); this._markT = setTimeout(() => this.turnMark(false), 700);
    this.freeStep(this.turnBase(), [0, 0, -deg * Math.PI / 180]);
    this.controls.update(); this.render();
  }
  panBy(fx, fy) {
    if (this.sketchFrame) return;
    const w = (this.camera.right - this.camera.left) / this.camera.zoom, h = (this.camera.top - this.camera.bottom) / this.camera.zoom;
    const m = this.camera.matrixWorld.elements;
    const right = new THREE.Vector3(m[0], m[1], m[2]), up = new THREE.Vector3(m[4], m[5], m[6]);
    const d = right.multiplyScalar(-fx * w).add(up.multiplyScalar(fy * h));
    this.camera.position.add(d); this.controls.target.add(d);
    this.controls.update();
    this.render();
  }
  zoomBy(k) {
    if (this.sketchFrame) return;
    this.camera.zoom = Math.max(0.01, Math.min(this.camera.zoom * k, 1000));
    this.camera.updateProjectionMatrix();
    this.controls.update();
    this.render();
  }

  fit() { const d = this.camera.position.clone().sub(this.controls.target).normalize(); this.lookAlong(d, this.camera.up.clone()); }
  /** MW.1220: CSS pixels per model unit across the view now (the same up and across: the camera is parallel). */
  pxPerUnit() { const c = this.camera; return this.h * c.zoom / (c.top - c.bottom); }
  /** MW.1220: zoom so one model unit covers pxPerMm × mmPerUnit CSS px; the target and the direction stay. */
  actualSize(pxPerMm, mmPerUnit = 1) {
    if (this.sketchFrame) return;
    this.stopMove();
    const ppu = pxPerMm * mmPerUnit, c = this.camera;
    c.zoom = ppu * (c.top - c.bottom) / this.h;
    c.updateProjectionMatrix();
    this.markActual(ppu);
    this.controls.update();
    this.render();
  }
  /** MW.1220: remember that the view is at actual size, until something changes the zoom (checkActual → onActualEnd). */
  markActual(ppu) { this.actual = { ppu, dpr: window.devicePixelRatio || 1 }; }
  checkActual() {
    if (Math.abs(this.pxPerUnit() - this.actual.ppu) <= this.actual.ppu * 1e-6) return;
    this.actual = null;
    this.onActualEnd?.();
  }
  normalTo(frame) { this.lookAlong(tv(frame.n), tv(frame.y)); }

  /** Enter / update / leave sketch mode. view = { cx, cy, s } */
  setSketch(frame, view) {
    this.stopMove();
    if (frame) this.releaseView();   // 0.16 MW.1249: starting a sketch ends a hold, without the turn back
    this.sketchFrame = frame;
    this.sketchView = view;
    if (frame) this.hidePeek();   // MW.898: the sketch canvas owns the pointer
    if (!frame) {
      this.controls.enabled = true;
      this.updateFrustum();
      this.render();
      return;
    }
    this.controls.enabled = false;
    const r = Math.max(this.size * 4, 1000);
    const c = tv(toWorld(frame, view.cx, view.cy));
    this.camera.up.copy(tv(frame.y));
    this.camera.position.copy(c).addScaledVector(tv(frame.n), r);
    this.camera.near = 0.01; this.camera.far = r * 3;
    this.camera.lookAt(c);
    this.controls.target.copy(c);
    this.updateFrustum();
    this.render();
  }

  // ---------------------------------------------------------------- a sketch in the view as it is (MW.1429, sketch-keep.js)
  /** The whole camera, to put back exactly. */
  saveCam() {
    const c = this.camera;
    return { pos: c.position.toArray(), quat: c.quaternion.toArray(), up: c.up.toArray(), target: this.controls.target.toArray(), zoom: c.zoom, half: this.viewHalf, near: c.near, far: c.far };
  }
  restoreCam(s) {
    if (!s) return;
    this.stopMove();
    const c = this.camera;
    c.position.fromArray(s.pos); c.quaternion.fromArray(s.quat); c.up.fromArray(s.up);
    this.controls.target.fromArray(s.target);
    c.zoom = s.zoom; this.viewHalf = s.half; c.near = s.near; c.far = s.far;
    this.updateFrustum();
    this.render();
  }
  /** The camera as sketch-map.js takes it, its picture placed on the canvas whose box is `over`. */
  mapCamera(over) {
    const c = this.camera, r = this.canvas.getBoundingClientRect();
    c.updateMatrixWorld();
    const e = c.matrixWorld.elements;
    return { camera: { eye: c.position.toArray(), right: [e[0], e[1], e[2]], up: [e[4], e[5], e[6]], fwd: [-e[8], -e[9], -e[10]], ppu: r.height * c.zoom / (c.top - c.bottom), ppux: r.width * c.zoom / (c.right - c.left), offset: [r.left - over.left, r.top - over.top] }, w: r.width, h: r.height };
  }
  /** Slide the picture by dx, dy CSS px. */
  screenPan(dx, dy) { const r = this.canvas.getBoundingClientRect(); this.panBy(dx / r.width, dy / r.height); }
  /** Zoom by k about (x, y) on the canvas whose box is `over`: what is under that place stays there. */
  screenZoom(k, x, y, over) {
    const r = this.canvas.getBoundingClientRect(), z = this.camera.zoom;
    this.zoomBy(k);
    const by = 1 - this.camera.zoom / z;
    this.screenPan((x - (r.left - over.left) - r.width / 2) * by, (y - (r.top - over.top) - r.height / 2) * by);
  }
  /** Turn the view as a drag of dx, dy CSS px does (a full turn is about the canvas's height). */
  screenTurn(dx, dy) { const k = 360 / Math.max(this.canvas.clientHeight, 1); this.orbitBy(-dx * k, dy * k); }

  // ---------------------------------------------------------------- picking
  /** MW.1664: the faces wholly inside a box dragged on screen ({ x0, y0, x1, y1 } client px) that face the viewer. */
  facesIn(rect) {
    const m = this.data;
    if (!m?.triFace || !this.mesh) return [];
    const r = this.canvas.getBoundingClientRect(), v = new THREE.Vector3();
    this.camera.updateMatrixWorld(); this.mesh.updateMatrixWorld();
    const project = (x, y, z) => {
      v.set(x, y, z).applyMatrix4(this.mesh.matrixWorld).project(this.camera);
      return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height];
    };
    return boxFaces(m.positions, m.indices, m.triFace, project, rect, this._hidden?.faces);
  }

  ray(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    const p = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.params.Line.threshold = (this.camera.right - this.camera.left) / this.camera.zoom / r.width * 5;
    if (this.setRay) this.setRay(ray, p); else ray.setFromCamera(p, this.camera);   // 0.17 ORS4.33: perspective (view-look.js)
    return ray;
  }

  /** Every hit not cut away by the section, nearest first. */
  keptHits(hits) {
    const s = this.section;
    return s ? hits.filter((h) => h.point.x * s.n[0] + h.point.y * s.n[1] + h.point.z * s.n[2] <= s.c + 1e-9) : hits;
  }

  /** The nearest hit not cut away by the section (null when every hit is). */
  keptHit(hits) {
    const s = this.section;
    if (!s) return hits[0] || null;
    return hits.find((h) => h.point.x * s.n[0] + h.point.y * s.n[1] + h.point.z * s.n[2] <= s.c + 1e-9) || null;
  }

  pickAt(clientX, clientY, opts = {}) {
    const hits = this.pickHits(clientX, clientY, opts);
    return hits.length ? hits[0].hit : null;
  }

  /**
   * Everything the pointer can pick, nearest first: [{ d, hit }]. pickAt takes the first. 0.13 MW.12 `all`: the clarify list asks for
   * every layer under the pointer (each face the ray crosses, each edge, the corners and reference items), the ones behind a face too,
   * still through the selection filter's kinds; a filter that is off lists every kind.
   */
  pickHits(clientX, clientY, { planes = this.planes.visible, edges = true, all = false } = {}) {
    const ray = this.ray(clientX, clientY);
    const hits = [];
    // 0.13 MW.10: the selection filter (selection-filter.js, set by the app) leaves out what it does not allow: the pointer sees through
    // to the next thing it does. F is null while the filter is off (or an app slot waits for any click), so nothing changes then.
    const F = this.selFilter?.isOn() ? this.selFilter : null;
    const ok = (k) => !F || F.allows(k);
    this._under = null;   // MW.898: the face and edge of the part this ray met, whatever the filter allows
    let faceD = Infinity;   // the nearest face under the pointer, filtered out or not: what hides an edge or a point behind it
    if (this.mesh && this.partVisible) {
      // clarify: the far side of the part (faces turned away from the eye) is a layer too, so the ray may meet back faces
      const target = this.pickMesh || this.mesh, triOf = this.pickMesh ? this.pickTri : this.visTri;   // see-through and not-pickable bodies
      const side = target.material.side;
      if (all) target.material.side = THREE.DoubleSide;
      const raw = ray.intersectObject(target, false);
      target.material.side = side;
      const meshHits = all ? this.keptHits(raw) : [this.keptHit(raw)];
      const seenGroup = new Set();
      for (const h of meshHits) {
        if (!h) continue;
        const tri = triOf ? triOf[h.faceIndex] : h.faceIndex;   // hidden bodies: drawn index → mesh triangle
        if (faceD === Infinity) { faceD = h.distance; this._under = { face: this.data.triFace ? this.data.triFace[tri] : undefined }; }
        const n = h.face.normal.clone();
        const fi = this.data.triFeature[tri];
        const grp = this.planarGroups();
        const g = grp.faceOf[tri];
        const group = grp.groups[g];
        const planar = group.tris.length > 1 || true;
        const face = this.data.triFace ? this.data.triFace[tri] : undefined;
        if (all) { const key = face !== undefined ? 'f' + face : 'g' + g; if (seenGroup.has(key)) continue; seenGroup.add(key); }
        if (face !== undefined) n.copy(triNormal3(this.data, tri));
        if (ok('faces') || ok('bodies')) hits.push({ d: h.distance, hit: { kind: 'face', tri, point: h.point.toArray(), normal: n.toArray(), featureIndex: fi, feature: fi >= 0 ? this.data.featIds[fi] : null, tris: group.tris, group: g, planar, face } });
      }
    }
    if (this.instances?.length) {
      const no = this.instNoPick;   // 0.14 MW.551: a not pickable part is passed over: the nearest hit of a part that is pickable
      const h = this.keptHit(no?.size ? ray.intersectObjects(this.batches.map((b) => b.mesh), false).filter((x) => !no.has(this.batches.find((b) => b.mesh === x.object).recs[x.instanceId].id)) : ray.intersectObjects(this.batches.map((b) => b.mesh), false));
      if (h) {
        const it = this.batches.find((b) => b.mesh === h.object).recs[h.instanceId];
        const tri = h.faceIndex;
        const inv = new THREE.Matrix4().fromArray(it.matrix).invert();
        const local = h.point.clone().applyMatrix4(inv);
        const g = it.groups.faceOf[tri];
        const fi = it.data.triFeature[tri];
        hits.push({ d: h.distance, hit: { kind: 'face', inst: it.id, tri, point: local.toArray(), normal: h.face.normal.toArray(), worldPoint: h.point.toArray(), featureIndex: fi, feature: fi >= 0 ? it.data.featIds[fi] : null, tris: it.groups.groups[g].tris, group: g, data: it.data, matrix: it.matrix, face: it.data.triFace ? it.data.triFace[tri] : undefined } });
      }
    }
    if (this.refPickOn?.()) {   // 0.14 MW.248: an imported reference body (see-through, drawn apart from the solid) can be picked, nearest first
      const objs = this.overlayRoot.children.filter((o) => o.userData.refImport !== undefined && o.visible);
      const h = objs.length ? this.keptHit(ray.intersectObjects(objs, false)) : null;
      if (h) hits.push({ d: h.distance, hit: { kind: 'refbody', id: h.object.userData.refImport, point: h.point.toArray(), tri: h.faceIndex } });   // tri: MW.1648, the triangle of the body clicked
    }
    if (edges && this.edges && this.partVisible && ok('edges') && this._look?.nopick !== 'all') {
      const { lines, of } = this.pickLines();   // MW.1545: a tangent edge that is not drawn is still picked
      const no = this._look?.noEdges, rawEdges = ray.intersectObject(lines, false).filter((h) => !no || !of || !no.has(of[h.index / 2]));
      const edgeHits = all ? this.keptHits(rawEdges) : [this.keptHit(rawEdges)];
      const seenEdge = new Set();
      for (const h of edgeHits) {
        if (!h || (!all && F && h.distance - this.camera.far * 1e-4 > faceD)) continue;   // filtered: an edge behind a face is not there (clarify lists it)
        if (all) { const k = of ? 'e' + of[h.index / 2] : 's' + h.index; if (seenEdge.has(k)) continue; seenEdge.add(k); }
        const a = h.object.geometry.attributes.position;
        const i = h.index;
        const A = [a.getX(i), a.getY(i), a.getZ(i)], B = [a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1)];
        const edge = of ? of[i / 2] : undefined;
        if (!this._under) this._under = { edge };
        // an edge wins over the face it bounds when the pointer is right on it
        hits.push({ d: h.distance - (this.camera.far * 1e-4), hit: { kind: 'edge', a: A, b: B, edge } });
      }
    }
    if ((all ? ok('points') : F && F.has('points')) && this.edges && this.mesh && this.partVisible && this._look?.nopick !== 'all') {
      const v = this.vertexAt(clientX, clientY, all);
      if (v) hits.push({ d: v.d - (this.camera.far * 5e-4), hit: { kind: 'point', p: v.p } });
    }
    if (this.refs.children.length && !this.sketchFrame && ok('sketch')) {
      const lines = this.refs.children.filter((o) => o.isLine);
      const hl = ray.intersectObjects(lines, false)[0];
      if (hl) hits.push({ d: hl.distance - (this.camera.far * 2e-4), hit: { kind: 'ref', id: hl.object.userData.ref } });
      const fills = this.refs.children.filter((o) => o.isMesh);
      const hf = ray.intersectObjects(fills, false)[0];
      if (hf) hits.push({ d: hf.distance + (this.mesh ? 1e9 : 0), hit: { kind: 'ref', id: hf.object.userData.ref } });
    }
    if (planes && this.planes.visible && !this.planesFaint && ok('sketch')) {
      const fills = this.planes.children.filter((g) => g.userData.plane).map((g) => g.children[0]);
      const h = ray.intersectObjects(fills, false)[0];
      if (h) hits.push({ d: h.distance + (this.mesh ? 1e9 : 0), hit: { kind: 'plane', name: h.object.userData.plane } });
    }
    hits.sort((p, q) => p.d - q.d);
    return hits;
  }

  /**
   * 0.13 MW.10: the corners of the part, for the "points" filter: the ends of each exact edge (a closed edge keeps one point), or on a
   * mesh part every end of a feature edge. Cached for the edge lines in use.
   */
  vertexPoints() {
    const { lines, of } = this.pickLines();
    const g = lines?.geometry;
    if (!g) return [];
    const no = this._look?.noEdges || null;
    if (this._vtx?.g === g && this._vtx.no === no) return this._vtx.pts;
    const pos = g.attributes.position, n = pos.count, q = Math.max(this.size || 1, 1e-9) * 1e-6;
    const key = (i) => Math.round(pos.getX(i) / q) + ',' + Math.round(pos.getY(i) / q) + ',' + Math.round(pos.getZ(i) / q);
    const pts = [];
    if (of) {
      const per = new Map();   // exact edge → Map(key → { p, n }): a chain's two ends are the points met once
      for (let i = 0; i < n; i++) {
        const e = of[i >> 1];
        if (no?.has(e)) continue;   // a not-pickable body's corners
        let m = per.get(e); if (!m) per.set(e, m = new Map());
        const k = key(i), r = m.get(k);
        if (r) r.n++; else m.set(k, { p: [pos.getX(i), pos.getY(i), pos.getZ(i)], n: 1 });
      }
      for (const m of per.values()) {
        const ends = [...m.values()].filter((r) => r.n % 2 === 1);
        const use = ends.length ? ends : [m.values().next().value];
        for (const r of use) pts.push(r.p);
      }
    } else {
      for (let i = 0; i < n; i++) pts.push([pos.getX(i), pos.getY(i), pos.getZ(i)]);
    }
    // one entry per place (edges meet at their corners)
    const seen = new Set(), out = [];
    for (const p of pts) { const k = p.map((x) => Math.round(x / q)).join(','); if (!seen.has(k)) { seen.add(k); out.push(p); } }
    this._vtx = { g, no, pts: out };
    return out;
  }

  /** The corner nearest the pointer within 10 px that is not behind the part: { p, d (distance along the view ray) } or null. */
  /** 0.14 MW.360: the reference plane, axis or point under the pointer (its feature id), also while a sketch is open: Project takes them. */
  refAt(clientX, clientY) {
    if (!this.refs.children.length) return null;
    const ray = this.ray(clientX, clientY);
    const lines = this.refs.children.filter((o) => o.isLine || o.isLineSegments), fills = this.refs.children.filter((o) => o.isMesh);
    const hl = ray.intersectObjects(lines, false)[0];
    if (hl) return hl.object.userData.ref;
    const hf = ray.intersectObjects(fills, false)[0];
    return hf ? hf.object.userData.ref : null;
  }

  vertexAt(clientX, clientY, through = false) {
    const r = this.canvas.getBoundingClientRect(), v = new THREE.Vector3();
    let best = null;
    for (const p of this.vertexPoints()) {
      v.set(p[0], p[1], p[2]).project(this.camera);
      if (v.z < -1 || v.z > 1) continue;
      const sx = r.left + (v.x + 1) / 2 * r.width, sy = r.top + (1 - v.y) / 2 * r.height;
      const d = Math.hypot(sx - clientX, sy - clientY);
      if (d <= 10 && (!best || d < best.px)) best = { px: d, p, sx, sy };
    }
    if (!best) return null;
    // hidden behind a face of the part? The ray through the corner meets the surface first by more than a hair
    const ray = this.ray(best.sx, best.sy), along = new THREE.Vector3().fromArray(best.p).sub(ray.ray.origin).dot(ray.ray.direction);
    const h = this.keptHit(ray.intersectObject(this.pickMesh || this.mesh, false));
    if (!through && h && h.distance < along - Math.max(this.size || 1, 1) * 1e-3) return null;   // `through`: the clarify list shows hidden corners too
    return { p: best.p, d: along };
  }

  bindPointer() {
    let down = null, mid = null;
    // 0.14 MW.185: a middle click that did not drag, in a set where it centres the view
    this.canvas.addEventListener('mousedown', (e) => { if (e.button === 1 && this.map.middleClick === 'center') e.preventDefault(); });   // no autoscroll
    this.canvas.addEventListener('pointerdown', (e) => { mid = e.button === 1 && e.pointerType !== 'touch' ? { x: e.clientX, y: e.clientY } : null; });
    this.canvas.addEventListener('pointermove', (e) => { if (mid && Math.hypot(e.clientX - mid.x, e.clientY - mid.y) > 4) mid = null; });
    this.canvas.addEventListener('pointerup', (e) => {
      const m = mid;
      mid = null;
      if (m && e.button === 1 && this.map.middleClick === 'center') this.centerAt(m.x, m.y);
    });
    this.canvas.addEventListener('pointerdown', (e) => { if (e.button === 0) down = { x: e.clientX, y: e.clientY }; this.skipPick = false; });
    this.canvas.addEventListener('pointerup', (e) => {
      if (this.sketchFrame) return;
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) { down = null; return; }
      down = null;
      if (this.clarifyHolding?.()) return;   // 0.13 MW.12: this click opened the clarify list; it picks nothing
      if (this.skipPick) { this.skipPick = false; return; }   // 0.16 MW.1307: the release of a handle moved by the wheel alone is not a click
      this.onPick(this.pickAt(e.clientX, e.clientY), e);
    });
    this.canvas.addEventListener('pointercancel', () => { down = null; mid = null; });   // MW.1664: a dropped press is no click
    // Hover picking ray-casts the whole model (no BVH), so it must not run once per pointer event: a 1000 Hz mouse over a
    // big part, or a large full-screen canvas, kept the main thread busy and the pointer stalled until Esc left full screen.
    // One pick per animation frame with the latest position, and the next one waits as long as the last one took.
    let hoverEv = null, hoverRaf = 0, hoverWait = 0;
    const runHover = () => {
      hoverRaf = 0;
      const e = hoverEv; hoverEv = null;
      if (!e || this.sketchFrame) return;
      const t0 = performance.now();
      const hit = this.pickAt(e.clientX, e.clientY);
      if (this.hoverHidden) this.showPeek(this._under);
      this.onHover(hit, e);
      hoverWait = Math.min(250, (performance.now() - t0) * 2);   // never more than 2/3 of the time busy picking
      if (hoverWait > 8) { hoverRaf = -1; setTimeout(() => { hoverRaf = 0; if (hoverEv) schedHover(); }, hoverWait); }
    };
    const schedHover = () => { if (!hoverRaf) hoverRaf = requestAnimationFrame(runHover); };
    this.canvas.addEventListener('pointermove', (e) => {
      if (this.sketchFrame || e.buttons) return;
      this._peekHeld = false;   // no button is down, whatever release was missed
      hoverEv = e;
      schedHover();
    });
    this.canvas.addEventListener('pointerleave', () => { hoverEv = null; this.hidePeek(); if (!this.sketchFrame) this.onHover(null); });
    // MW.898: no hidden edges while a button is down (a drag or an orbit); on release they are those under the pointer now
    this.canvas.addEventListener('pointerdown', () => { this._peekHeld = true; this.hidePeek(); });
    const release = (e) => {
      this._peekHeld = false;
      if (!this.hoverHidden || e.pointerType === 'touch') return;
      requestAnimationFrame(() => { if (this.sketchFrame || this._peekHeld) return; this.pickAt(e.clientX, e.clientY); this.showPeek(this._under); });
    };
    this.canvas.addEventListener('pointerup', release);
    this.canvas.addEventListener('pointercancel', release);
  }
}

/** A mouse set's action as the orbit control's mouse button value. */
function mouseAct(a) { return a === 'orbit' ? THREE.MOUSE.ROTATE : a === 'pan' ? THREE.MOUSE.PAN : a === 'zoom' ? THREE.MOUSE.DOLLY : null; }

/**
 * Lines for a part's edges: the exact kernel's own edge polylines (`edgeSegs`, minus seams), else the
 * mesh's feature edges (> 25°). → { geo, edgeOfSeg: Int32Array | null } (segment → exact edge index)
 */
function edgeGeometry(mesh, hidden = null, smooth = null) {
  if (mesh.edgeSegs && mesh.segEdge) {
    const keep = [];
    for (let k = 0; k < mesh.segEdge.length; k++) if (mesh.segEdge[k] >= 0 && !(hidden && hidden.has(mesh.segEdge[k])) && !(smooth && smooth.has(mesh.segEdge[k]))) keep.push(k);
    const pos = new Float32Array(keep.length * 6);
    const edgeOfSeg = new Int32Array(keep.length);
    keep.forEach((k, j) => { pos.set(mesh.edgeSegs.subarray(k * 6, k * 6 + 6), j * 6); edgeOfSeg[j] = mesh.segEdge[k]; });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return { geo, edgeOfSeg };
  }
  if (mesh.featureSegs || mesh.indices.length / 3 > OUTLINE_TRIS) {   // MW.1534: a large mesh's outline, found by the kernel's worker (here when the worker did not)
    mesh.featureSegs ||= featureSegs(mesh.positions, mesh.indices);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(mesh.featureSegs, 3));
    return { geo, edgeOfSeg: null };
  }
  const ig = new THREE.BufferGeometry();
  ig.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3));
  ig.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
  const geo = new THREE.EdgesGeometry(ig, 25);
  ig.dispose();
  return { geo, edgeOfSeg: null };
}

/** MW.1534: fills `pos` with each triangle's corners and `out` with its normal at each of them (what computeVertexNormals gives a
 *  mesh with a corner per triangle), in one pass with nothing allocated per triangle. */
function cornersAndNormals(P, I, pos, out) {
  for (let t = 0, i = 0; t < I.length; t += 3, i += 9) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    pos[i] = P[a]; pos[i + 1] = P[a + 1]; pos[i + 2] = P[a + 2]; pos[i + 3] = P[b]; pos[i + 4] = P[b + 1]; pos[i + 5] = P[b + 2]; pos[i + 6] = P[c]; pos[i + 7] = P[c + 1]; pos[i + 8] = P[c + 2];
    // from the stored (32-bit) corners, as three.js reads them
    const ux = pos[i + 6] - pos[i + 3], uy = pos[i + 7] - pos[i + 4], uz = pos[i + 8] - pos[i + 5], vx = pos[i] - pos[i + 3], vy = pos[i + 1] - pos[i + 4], vz = pos[i + 2] - pos[i + 5];
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    const l = Math.sqrt(x * x + y * y + z * z) || 1;
    x /= l; y /= l; z /= l;
    out[i] = out[i + 3] = out[i + 6] = x; out[i + 1] = out[i + 4] = out[i + 7] = y; out[i + 2] = out[i + 5] = out[i + 8] = z;
  }
}

/** MW.1534: the box and ball around the corners (what computeBoundingBox / computeBoundingSphere give), read straight from the array. */
function setBounds(geo, pos) {
  let ax = Infinity, ay = Infinity, az = Infinity, bx = -Infinity, by = -Infinity, bz = -Infinity;
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2];
    if (x < ax) ax = x; if (x > bx) bx = x; if (y < ay) ay = y; if (y > by) by = y; if (z < az) az = z; if (z > bz) bz = z;
  }
  const cx = (ax + bx) / 2, cy = (ay + by) / 2, cz = (az + bz) / 2;
  let r = 0;
  for (let i = 0; i < pos.length; i += 3) { const x = pos[i] - cx, y = pos[i + 1] - cy, z = pos[i + 2] - cz, d = x * x + y * y + z * z; if (d > r) r = d; }
  geo.boundingBox = new THREE.Box3(new THREE.Vector3(ax, ay, az), new THREE.Vector3(bx, by, bz));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), Math.sqrt(r));
}

/** A triangle's geometric normal (picking reports this, not the smoothed shading normal). */
function triNormal3(data, t) {
  const P = data.positions, I = data.indices;
  const p = (k) => new THREE.Vector3(P[I[t * 3 + k] * 3], P[I[t * 3 + k] * 3 + 1], P[I[t * 3 + k] * 3 + 2]);
  const a = p(0), b = p(1), c = p(2);
  return b.sub(a).cross(c.sub(a)).normalize();
}

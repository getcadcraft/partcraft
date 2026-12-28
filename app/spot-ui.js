/* SPDX-License-Identifier: Apache-2.0 */
/**
 * spot-ui.js — 0.16 MW.1597: what the person sees when an assistant shows a spot (spot_show; the choosing is spot-tools.js):
 * the view turned to the spot, the part cut open through the Section card when the spot is inside, an arrow with the
 * assistant's words, and a bar with Back to my view. Back, Esc, spot_clear, a change of tab or mode and opening a sketch
 * put the camera and the section back exactly as the person had them. Display only: the part and the selection stay.
 *
 *   createSpotUi({ ST, el, stage, THREE, asmBuilt, rebuilding(), tabs() }) → { show(args), clear(o?), active, allowed(), state() }
 */
import { spotOf, chooseView, chooseCut, angleDeg, AXES } from './spot-tools.js';
import { rayScene } from './ray-pick.js';
import { t, has } from './i18n.js';

export const SPOT_KEY = 'cadcraft.partcraft.spot';
const SWITCH = 'Let an assistant turn my view to show me a spot';
const EN = {
  'spot.bar': 'An assistant is showing: {text}',
  'spot.back': 'Back to my view',
  'spot.switch': SWITCH,
  'spot.switch_note': 'It points with an arrow and may cut the part open to show the inside. The part is not changed; Back to my view puts your view back.',
};
const word = (k, v) => (has(k) ? t(k, v) : EN[k].replace(/\{(\w+)\}/g, (m, n) => (v && n in v ? v[n] : m)));
const bad = (m) => { throw new Error(m); };

export function createSpotUi({ ST, el, stage, THREE, asmBuilt, rebuilding, tabs }) {
  let now = null;      // what is shown: { saved, mode, tab, name, marks: [{ at, group, label, n }], bar, layer, timer }
  let wrapped = null;  // the view and the tab control whose doors were wrapped

  const allowed = () => { try { return localStorage.getItem(SPOT_KEY) !== '0'; } catch { return true; } };
  const setAllowed = (on) => { try { localStorage.setItem(SPOT_KEY, on ? '1' : '0'); } catch { /* private window: the choice lasts until reload */ } if (!on) clear(); };

  // ---- Settings, Assistants: the switch, under Activity in the card
  (function placeTick() {
    const put = () => {
      const at = document.querySelector('[data-assistants-settings] [data-assist-activity]');
      if (!at) return false;
      const box = el('input', { type: 'checkbox', 'data-spot-allow': '' }), label = el('span', {}), note = el('p', { className: 'shell-hint-text' });
      at.after(el('div', { 'data-spot-allow-block': '' }, el('label', { className: 'shell-check' }, box, ' ', label), note));
      const show = () => { box.checked = allowed(); label.textContent = word('spot.switch'); note.textContent = word('spot.switch_note'); };
      box.addEventListener('change', () => setAllowed(box.checked));
      const dlg = at.closest('dialog');
      if (dlg) {
        new MutationObserver(show).observe(dlg, { attributes: true, attributeFilter: ['open'] });
        dlg.addEventListener('cc-settings-reset', () => { setAllowed(true); show(); });
      }
      show();
      return true;
    };
    if (!put()) { const watch = new MutationObserver(() => { if (put()) watch.disconnect(); }); watch.observe(document.body, { childList: true, subtree: true }); }
  })();

  window.addEventListener('keydown', (e) => {
    if (!now || e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
    e.preventDefault(); e.stopImmediatePropagation();   // Esc goes back; the person's selection stays
    clear();
  }, { capture: true });

  /** Doors that must put things back before they act: a sketch saves the camera it finds, a tab keeps it. */
  function wrap() {
    const view = ST.view, ctl = tabs?.();
    if (wrapped?.view !== view) {
      const setSketch = view.setSketch, onRender = view.onRender;
      view.setSketch = (frame, v) => { if (frame) clear(); return setSketch.call(view, frame, v); };
      view.onRender = (...a) => { onRender?.(...a); follow(); };
    }
    if (ctl && wrapped?.ctl !== ctl) {
      const switchTo = ctl.switchTo, parkForOpen = ctl.parkForOpen;   // both keep the camera they find with the tab
      ctl.switchTo = (id) => { clear(); return switchTo(id); };
      ctl.parkForOpen = () => { clear(); return parkForOpen(); };
    }
    wrapped = { view, ctl };
  }

  // ---- the arrows and labels
  function arrow(color) {
    const mat = () => new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true });
    const head = new THREE.ConeGeometry(0.09, 0.3, 20); head.rotateX(Math.PI); head.translate(0, 0.15, 0);   // tip at 0
    const shaft = new THREE.CylinderGeometry(0.028, 0.028, 0.72, 12); shaft.translate(0, 0.64, 0);
    const g = new THREE.Group();
    for (const geo of [head, shaft]) { const m = new THREE.Mesh(geo, mat()); m.renderOrder = 22; m.frustumCulled = false; g.add(m); }
    return g;
  }

  /** Arrows keep their place on the screen (tail to the upper right) and their size while the person turns the view. */
  function follow() {
    if (!now) return;
    const view = ST.view, cam = view.camera;
    cam.updateMatrixWorld();
    const e = cam.matrixWorld.elements, key = [...e, cam.zoom, cam.top, cam.bottom, view.canvas.clientWidth, view.canvas.clientHeight, !!view.section].join(',');
    if (key === now.key) return;
    now.key = key;
    const right = new THREE.Vector3(e[0], e[1], e[2]).normalize(), up = new THREE.Vector3(e[4], e[5], e[6]).normalize();
    const tail = right.clone().add(up).normalize(), high = (cam.top - cam.bottom) / cam.zoom;
    const r = view.canvas.getBoundingClientRect();
    for (const m of now.marks) {
      const L = high * (m.n === 1 ? 0.12 : 0.07);
      m.group.position.fromArray(m.at);
      m.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tail);
      m.group.scale.setScalar(L);
      const p = new THREE.Vector3().fromArray(m.at).addScaledVector(tail, L * 1.05).project(cam);
      const x = (p.x + 1) / 2 * r.width, y = (1 - p.y) / 2 * r.height;
      m.label.style.left = Math.max(0, Math.min(r.width - m.label.offsetWidth, x)) + 'px';   // held inside the view
      m.label.style.top = Math.max(m.label.offsetHeight, Math.min(r.height, y)) + 'px';
      m.label.hidden = p.z < -1 || p.z > 1;
    }
    if (now.lit) for (const o of now.lit.children) view.clipSection(o);
    view.render();
  }

  function draw(spots, text) {
    const view = ST.view, color = view.colors.pin;
    const overlay = new THREE.Group(), lit = new THREE.Group();
    const layer = el('div', { className: 'pc-notes-layer pc-spot-layer', 'data-spot-layer': '' });
    const marks = spots.map((s, i) => {
      const group = arrow(color);
      overlay.add(group);
      const label = el('div', { className: 'pc-spot-label' + (i ? ' is-num' : ''), 'data-spot-label': String(i + 1) }, i ? String(i + 1) : text);
      layer.append(label);
      const sel = s.spot.kind === 'edge' ? { kind: 'edges', edges: s.spot.edges } : s.spot.kind === 'point' ? { kind: 'point', p: s.spot.at } : null;
      let pick = sel;
      if (!pick && s.spot.kind !== 'whole') {
        const data = s.data || view.data, want = new Set(s.spot.faces), tris = [];
        for (let k = 0; data?.triFace && k < data.triFace.length; k++) if (want.has(data.triFace[k])) tris.push(k);
        if (tris.length) pick = { tris };
      }
      if (pick) {
        const o = view.makeOverlay(null, s.data ? { ...pick, data: s.data, ...(pick.kind === 'point' ? {} : { matrix: s.matrix }) } : pick, color, -5);
        if (o) lit.add(o);
      }
      return { at: s.spot.at, group, label, n: i + 1 };
    });
    overlay.userData.tips = marks.map((m) => m.at);
    view.setOverlay('spot', overlay);
    view.setOverlay('spot-lit', lit);
    stage.append(layer);
    return { marks, layer, lit };
  }

  function unDraw() {
    ST.view.setOverlay('spot', null);
    ST.view.setOverlay('spot-lit', null);
    now.layer?.remove();
  }

  function putBackSection(saved) {
    ST.section.restore(saved.card);
    if (!saved.card.active && saved.section) ST.view.setSection(saved.section);
  }

  /** Back to my view. camera: false when another file has come to the front with its own camera. */
  function clear({ camera = true } = {}) {
    if (!now) return false;
    const was = now;
    unDraw();
    clearInterval(was.timer);
    was.bar.remove();
    now = null;
    putBackSection(was.saved);
    if (camera) ST.view.restoreCam(was.saved.cam);
    ST.view.render();
    return true;
  }

  function watch() {
    if (!now) return;
    const id = tabs?.()?.frontId?.() ?? null;
    if (id !== now.tab || (ST.part?.name ?? '') !== now.name) { clear({ camera: false }); return; }
    if (ST.mode !== now.mode || ST.asmDraw?.active || !ST.view.overlays.has('spot')) clear();
  }

  // ---- what is asked
  function refusals() {
    if (!allowed()) bad('"' + SWITCH + '" is switched off in Settings, Assistants, so nothing was shown. Ask the person to switch it on.');
    if (ST.mode === 'sketch' || ST.view?.sketchFrame) bad('A sketch is being edited, so the view cannot be turned. Ask the person to finish the sketch.');
    if (ST.mode === 'drawing' || ST.asmDraw?.active) bad('A drawing sheet is open; a spot is shown in the 3D view. Ask the person to leave the drawing.');
    if (rebuilding()) bad('The part is rebuilding; try again in a moment.');
    if (!ST.view) bad('There is no 3D view to show a spot in.');
  }

  /** The spots on the part or the assembly, and the solid as drawn for the rays. */
  function resolve(a) {
    const asks = [a, ...(a.also || [])], view = ST.view;
    if (ST.mode !== 'assembly') {
      const spots = asks.map((q) => {
        if (q.part !== undefined) bad('part names a placed part of an assembly; a part is open. Leave part out.');
        return { spot: spotOf(ST.regen, ST.part, q) };
      });
      const mesh = view.data || ST.regen.mesh, hid = view._hidden?.faces;
      return { spots, items: [{ positions: mesh.positions, indices: mesh.indices, skip: hid?.size && mesh.triFace ? (k) => hid.has(mesh.triFace[k]) : null }] };
    }
    const asm = ST.asm, drawn = view.instances || [];
    const spots = asks.map((q) => {
      if (q.part === undefined) bad('An assembly is open: give part, the placed part by its id or name (assembly_describe lists them).');
      const key = String(q.part);
      let inst = asm.instances.find((i) => i.id === key);
      if (!inst) {
        const same = asm.instances.filter((i) => i.name === key);
        if (same.length > 1) bad('Several placed parts are named "' + key.slice(0, 60) + '": give the id, one of ' + same.slice(0, 12).map((i) => i.id).join(', ') + '.');
        inst = same[0];
      }
      if (!inst) bad('There is no part "' + key.slice(0, 60) + '" in this assembly. assembly_describe lists them.');
      const shown = drawn.find((i) => i.id === inst.id);
      if (!shown) bad('The part "' + inst.name + '" is not shown in the view (hidden or not loaded), so it cannot be pointed at.');
      const build = ST.asmBuilds.get(inst.part);
      return { spot: spotOf(build, asm.parts[inst.part].part, q, shown.matrix, { whole: true }), data: shown.data, matrix: shown.matrix };
    });
    return { spots, items: drawn.map((i) => ({ positions: i.data.positions, indices: i.data.indices, matrix: i.matrix })) };
  }

  async function show(a) {
    refusals();
    if (ST.mode === 'assembly') await asmBuilt();
    refusals();   // the person may have moved on while the assembly was built
    const view = ST.view, { spots, items } = resolve(a), spot = spots[0].spot;   // every refusal before anything moves
    wrap();
    view.stopMove();
    const e = view.camera.matrixWorld.elements;
    view.camera.updateMatrixWorld();
    const viewDir = new THREE.Vector3(e[8], e[9], e[10]).normalize().toArray();
    // the first show's view is the one Back returns to
    const saved = now ? now.saved : { cam: view.saveCam(), card: ST.section.save(), section: view.section ? { n: [...view.section.n], c: view.section.c, caps: view.section.caps, follow: view.section.follow } : null };
    if (now) { unDraw(); clearInterval(now.timer); now.bar.remove(); now = null; }
    if (ST.section.active) ST.section.stop();
    else if (view.section) view.setSection(null);

    const box = view.box, diag = Math.max(box.max.distanceTo(box.min), 1e-6);
    const scene = rayScene(items);
    const o = { far: diag * 3 + 10, tol: Math.max(diag * 3e-4, 0.01), off: Math.min(0.4, Math.max(0.02, diag * 0.002)) };
    const want = a.cut || 'auto';
    let pick = chooseView(scene, spot, viewDir, o), cut = null;
    if (want === 'yes' || (want === 'auto' && !pick.visible)) {
      cut = chooseCut(scene, spot, viewDir, o);
      if (cut) {
        const base = AXES['xyz'.indexOf(cut.axis)], sign = cut.n['xyz'.indexOf(cut.axis)];
        ST.section.planeAt(base, sign * cut.c, sign < 0);
        pick = { dir: cut.dir, visible: true };
      }
    }
    const rs = Math.hypot(...spot.box.max.map((v, k) => v - spot.box.min[k])) / 2;
    const half = Math.min(Math.max(3 * rs, 0.075 * diag) * 1.25, 0.8 * diag);
    const up = Math.abs(pick.dir[1]) > 0.99 ? [0, 0, -1] : [0, 1, 0];

    const text = String(a.text);
    const bar = el('div', { className: 'pc-spot-bar', role: 'status', 'data-spot-bar': '' },
      el('span', {}, word('spot.bar', { text })),
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-spot-back': '', onclick: () => clear() }, word('spot.back')));
    stage.append(bar);
    now = { saved, bar, mode: ST.mode, tab: tabs?.()?.frontId?.() ?? null, name: ST.part?.name ?? '', key: '', ...draw(spots, text) };
    now.timer = setInterval(watch, 200);
    const to = { eye: spot.at.map((v, k) => v + pick.dir[k] * diag * 4), target: spot.at, up, half, lens: 'parallel' }, mine = now;
    view.moveTo(to, document.hidden ? 0 : 400);   // a tab behind draws no frames: at once
    follow();
    view.render();
    // the answer comes when the view has arrived; a very slow machine is taken there
    for (let waited = 0; view._move && now === mine && waited < 3000; waited += 30) await new Promise((res) => setTimeout(res, 30));
    if (view._move && now === mine) view.moveTo(to, 0);
    follow();
    return { shown: true, visible: pick.visible, turned: +angleDeg(viewDir, pick.dir).toFixed(1), cut: cut ? { axis: cut.axis, at: cut.at } : null };
  }

  return { show, clear, allowed, get active() { return !!now; }, state: () => now && { tips: now.marks.map((m) => [...m.at]), saved: now.saved } };
}

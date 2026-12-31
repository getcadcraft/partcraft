/* SPDX-License-Identifier: Apache-2.0 */
/**
 * import-place-ui.js — 0.16 MW.1648: "Place a scan". An imported mesh is put where it belongs, four ways: typed move and turn,
 * three point pairs, a flat area of the scan onto a plane or flat face, or a best fit onto the bodies of the part. The numbers
 * live on the import step (import-place.js). While the panel is open the step holds a draft, shown at once; OK makes one undo
 * step, Esc or Cancel puts everything back.
 */
import { THREE } from './view3d.js';
import * as P from './part.js';
import * as PU from './part-units.js';
import * as V from './vec.js';
import * as IP from './import-place.js';
import * as C from './compare.js';
import { meshOf, UNITS } from './meshimport.js';
import { computeWorker } from './compute-worker.js';
import { busy, painted } from './app-busy.js';
import { marksOf } from './snap-marks.js';
import { t } from './i18n.js';
import { tp, registerScanWords } from './import-place-words.js';

const SNAP_PX = 12, ANGLE = 3;

export function mountImportPlace({ ST, el, stage, status, commit, rebuild, renderAll, showReferenceImports, selectFeature, editable }) {
  registerScanWords();
  let s = null;   // the open panel
  let offered = null;   // the small "Place it now?" card after an import

  const active = () => !!s;
  const feature = () => (s ? P.featureById(ST.part, s.id) : null);
  const placeable = (f) => !!(f && f.type === 'import' && f.mesh && !f.lk && !f.lref && !f.fixed && !f.layer);

  const num = (v) => PU.show(v, 'length');
  const size = (v) => PU.measureWords(v, 1, (x) => String(Number(x.toFixed(3))));   // with the unit, for sentences
  const deg = (v) => String(+v.toFixed(3));

  // ------------------------------------------------------------- the scan's triangles

  /** The mesh in the file's units and axes turned to the part's, WITHOUT a placement. */
  function bareScan(f) {
    const src = meshOf(f.mesh), { at } = IP.stepMaps({ ...f, place: undefined }, UNITS[f.units] ?? 1), P0 = src.positions, positions = new Float64Array(P0.length);
    for (let i = 0; i < P0.length; i += 3) positions.set(at(P0[i], P0[i + 1], P0[i + 2]), i);
    return { positions, indices: src.indices };
  }
  const placedScan = () => ({ positions: IP.movePositions(Float64Array.from(s.bare.positions), s.draft), indices: s.bare.indices });
  const boxMiddle = (P0) => {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < P0.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P0[i + k]); hi[k] = Math.max(hi[k], P0[i + k]); }
    return [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2);
  };

  // ------------------------------------------------------------- showing the draft

  function apply(place, say = '') {
    const f = feature();
    if (!f) return;
    s.draft = place;
    if (IP.isZero(place)) delete f.place; else f.place = place;
    s.pickMesh = null;
    rebuild();
    showReferenceImports();
    renderBody();
    marks();
    if (say) status(say, true);
  }

  // ------------------------------------------------------------- picking

  const screen = (p) => {
    const r = ST.view.canvas.getBoundingClientRect(), v = new THREE.Vector3(p[0], p[1], p[2]).project(ST.view.camera);
    return v.z < -1 || v.z > 1 ? null : [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height];
  };
  function scanHit(x, y) {
    if (!s.pickMesh) {
      const m = placedScan(), g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(m.positions), 3));
      g.setIndex(new THREE.BufferAttribute(Uint32Array.from(m.indices), 1));
      s.pickMesh = { mesh: new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), data: m };
    }
    ST.view.camera.updateMatrixWorld();
    const hit = new THREE.Raycaster(ST.view.ray(x, y).ray.origin, ST.view.ray(x, y).ray.direction).intersectObject(s.pickMesh.mesh, false)[0];
    return hit ? { tri: hit.faceIndex, point: hit.point.toArray(), data: s.pickMesh.data, distance: hit.distance } : null;
  }
  /** The nearest corner of the scan under the pointer, else the point on its surface. */
  function scanPoint(x, y) {
    const h = scanHit(x, y), m = s.pickMesh.data, near = [];
    for (let i = 0; i < m.positions.length; i += 3) {
      const p = [m.positions[i], m.positions[i + 1], m.positions[i + 2]], q = screen(p);
      if (!q) continue;
      const d = Math.hypot(q[0] - x, q[1] - y);
      if (d <= SNAP_PX) near.push({ p, d });
    }
    near.sort((a, b) => a.d - b.d);
    const ray = ST.view.ray(x, y).ray, far = (p) => (p[0] - ray.origin.x) * ray.direction.x + (p[1] - ray.origin.y) * ray.direction.y + (p[2] - ray.origin.z) * ray.direction.z;
    // a corner behind the surface under the pointer is not the one meant
    const seen = near.find((n) => !h || far(n.p) <= h.distance + Math.max(1e-3 * (ST.view.size || 100), 0.5));
    return seen ? seen.p : h ? h.point : null;
  }

  /** Corners, snap marks and sketch points of the part (not of the scan) near the pointer. */
  function partPoint(x, y) {
    const cands = [];
    const v = ST.view.mesh ? ST.view.vertexAt(x, y) : null;
    if (v) cands.push(v.p);
    for (const m of marksOf(ST.regen?.faces || [], ST.regen?.edges || [])) cands.push(m.p);
    for (const f of ST.part.features) {
      const frame = f.type === 'sketch' && !f.suppressed ? ST.regen?.frames?.get(f.id) : null;
      if (!frame || frame.round) continue;
      for (const e of f.sketch.entities) if (e.type === 'point' && Number.isFinite(e.x)) cands.push(V.toWorld(frame, e.x, e.y));
    }
    let best = null;
    for (const p of cands) {
      const q = screen(p);
      if (!q) continue;
      const d = Math.hypot(q[0] - x, q[1] - y);
      if (d <= SNAP_PX && (!best || d < best.d)) best = { p, d };
    }
    return best ? best.p.slice() : null;
  }

  // ------------------------------------------------------------- marks in the view

  function ball(p, color, r) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), new THREE.MeshBasicMaterial({ color, depthTest: false }));
    m.position.set(p[0], p[1], p[2]); m.renderOrder = 9;
    return m;
  }
  function marks() {
    if (!s || !ST.view) return;
    const group = new THREE.Group(), r = Math.max(0.6, (ST.view.size || 100) * 0.006);
    if (s.mode === 'three') {
      s.from.forEach((p) => { if (p) group.add(ball(IP.point(s.draft, p), '#d35400', r)); });
      s.to.forEach((p) => { if (p) group.add(ball(p, '#2471a3', r)); });
    }
    if (s.mode === 'flat' && s.area) {
      const m = placedScan(), pos = new Float32Array(s.area.tris.length * 9);
      s.area.tris.forEach((tri, i) => { for (let k = 0; k < 3; k++) { const v = m.indices[tri * 3 + k]; pos.set([m.positions[v * 3], m.positions[v * 3 + 1], m.positions[v * 3 + 2]], i * 9 + k * 3); } });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#d35400', transparent: true, opacity: 0.55, depthTest: false, side: THREE.DoubleSide }));
      mesh.renderOrder = 8;
      group.add(mesh);
    }
    ST.view.setOverlay('scanplace', group.children.length ? group : null);
  }

  // ------------------------------------------------------------- the panel

  const button = (text, onclick, data, primary) => el('button', { type: 'button', className: 'pc-btn ' + (primary ? 'btn-plot btn-xs-cc is-primary' : 'btn-line btn-xs-cc'), onclick, dataset: data || {} }, text);
  const field = (id, label, value, onchange) => {
    const inp = el('input', { type: 'text', className: 'pc-input', id, inputMode: 'decimal', autocomplete: 'off', spellcheck: false, value, dataset: { scanField: id } });
    inp.addEventListener('change', () => onchange(inp));
    return [el('label', { htmlFor: id }, label), inp];
  };

  function typedBody() {
    const pivot = s.pivot === 'middle' ? boxMiddle(s.bare.positions) : [0, 0, 0];
    const now = IP.typedOf(s.draft, pivot);
    const set = (which, k) => (inp) => {
      const r = PU.read(inp.value, which === 'angles' ? 'angle' : 'length');
      const next = { move: now.move.slice(), angles: now.angles.slice() };
      if (r.ok) next[which][k] = r.value;
      const place = r.ok ? IP.cleanPlace(IP.fromTyped(next, pivot)) : null;
      if (!place) { status(tp('mw1648.bad_number'), true); renderBody(); return; }
      apply(place);
    };
    const sel = el('select', { className: 'pc-input', dataset: { scanPivot: '' }, 'aria-label': tp('mw1648.about') },
      el('option', { value: 'middle', selected: s.pivot === 'middle' }, tp('mw1648.about.middle')), el('option', { value: 'origin', selected: s.pivot === 'origin' }, tp('mw1648.about.origin')));
    sel.addEventListener('change', () => { s.pivot = sel.value; renderBody(); });
    const rows = ['x', 'y', 'z'].flatMap((a, k) => field('pc-scan-move-' + a, PU.unitLabel(tp('mw1648.move_' + a)), num(now.move[k]), set('move', k)));
    const turns = ['x', 'y', 'z'].flatMap((a, k) => field('pc-scan-turn-' + a, tp('mw1648.turn_' + a), deg(now.angles[k]), set('angles', k)));
    return [el('label', { className: 'pc-mesh-row' }, el('span', {}, tp('mw1648.about')), sel), el('div', { className: 'pc-skplace-grid' }, ...rows, ...turns)];
  }

  function threeBody() {
    const next = s.from.findIndex((p) => !p), nextTo = s.to.findIndex((p) => !p);
    const want = next >= 0 ? tp('mw1648.three.click_scan', { n: next + 1 }) : nextTo >= 0 ? tp('mw1648.three.click_part', { n: nextTo + 1 }) : tp('mw1648.three.done');
    const rows = [0, 1, 2].flatMap((n) => {
      const left = s.left?.[n];
      const inp = el('input', { type: 'text', className: 'pc-input', id: 'pc-scan-to-' + n, autocomplete: 'off', spellcheck: false, placeholder: 'x, y, z', value: s.to[n] ? s.to[n].map(num).join(', ') : '', dataset: { scanTo: String(n) } });
      inp.addEventListener('change', () => typedPoint(n, inp));
      return [el('label', { htmlFor: inp.id }, tp('mw1648.three.pair', { n: n + 1 }) + (s.from[n] ? ' ✓' : '')), inp,
        el('small', { className: 'pc-muted', dataset: { scanLeft: String(n) }, style: 'grid-column: 1 / -1' }, left === undefined ? '' : tp('mw1648.three.left', { d: size(left) }))];
    });
    return [el('p', { className: 'pc-muted', dataset: { scanWant: '' }, role: 'status' }, want), el('div', { className: 'pc-skplace-grid' }, ...rows),
      el('div', { className: 'pc-actions' }, button(tp('mw1648.three.again'), () => { s.from = [null, null, null]; s.to = [null, null, null]; s.left = null; renderBody(); marks(); }, { scanDo: 'again' }))];
  }

  function typedPoint(n, inp) {
    const parts = inp.value.split(/[;,]|\s+/).map((x) => x.trim()).filter(Boolean);
    const got = parts.length === 3 ? parts.map((x) => PU.read(x, 'length')) : [];
    if (got.length !== 3 || got.some((r) => !r.ok)) { status(tp('mw1648.three.bad_point'), true); renderBody(); return; }
    s.to[n] = got.map((r) => r.value);
    solve();
  }

  function solve() {
    s.left = null;
    if (s.from.every(Boolean) && s.to.every(Boolean)) {
      // the scan points are kept without a placement, so a second solve starts from the same place
      const r = IP.threePoint(s.from, s.to);
      if (!r.ok) { status(tp('mw1648.three.' + r.why), true); renderBody(); marks(); return; }
      s.left = r.left;
      apply(r.place, tp('mw1648.three.applied', { d: size(Math.max(...r.left)) }));
      return;
    }
    renderBody();
    marks();
  }

  function planes() {
    const list = [['base:top', tp('mw1648.plane.top')], ['base:front', tp('mw1648.plane.front')], ['base:right', tp('mw1648.plane.right')]];
    for (const [id, g] of ST.regen?.refGeom || []) if (g?.kind === 'plane') list.push(['ref:' + id, P.featureById(ST.part, id)?.name || id]);
    return list;
  }
  const planeOf = (key) => {
    const [kind, id] = key.split(':');
    const fr = kind === 'base' ? V.BASE_PLANES[id] : ST.regen?.refGeom?.get(id)?.frame;
    return fr ? { o: fr.o, n: fr.n, toward: 'plane' } : null;
  };

  function flatBody() {
    const inp = el('input', { type: 'text', className: 'pc-input', id: 'pc-scan-angle', inputMode: 'decimal', value: String(s.angle), dataset: { scanAngle: '' } });
    inp.addEventListener('change', () => {
      const v = Number(inp.value.trim().replace(',', '.'));
      if (!(v > 0 && v <= 45)) { status(tp('mw1648.flat.bad_angle'), true); renderBody(); return; }
      s.angle = v;
      if (s.seed !== null) grow(s.seed); else renderBody();
    });
    const sel = el('select', { className: 'pc-input', dataset: { scanPlane: '' }, 'aria-label': tp('mw1648.flat.plane') },
      el('option', { value: '' }, tp('mw1648.flat.pick_plane')), ...planes().map(([v, l]) => el('option', { value: v, selected: v === s.planeKey }, l)));
    sel.disabled = !s.area;
    sel.addEventListener('change', () => { if (sel.value) { s.planeKey = sel.value; lay(planeOf(sel.value)); } });
    const flip = button(tp('mw1648.flat.flip'), () => { s.flip = !s.flip; lay(s.target); }, { scanDo: 'flip' });
    flip.disabled = !s.target;
    return [el('p', { className: 'pc-muted', dataset: { scanWant: '' }, role: 'status' }, s.area ? tp('mw1648.flat.then_plane', { n: s.area.tris.length, d: size(s.area.max) }) : tp('mw1648.flat.click_scan')),
      el('div', { className: 'pc-skplace-grid' }, el('label', { htmlFor: inp.id }, tp('mw1648.flat.angle')), inp, el('label', {}, tp('mw1648.flat.plane')), sel),
      el('div', { className: 'pc-actions' }, flip)];
  }

  function grow(seed) {
    const m = placedScan(), area = IP.flatRegion(m.positions, m.indices, seed, s.angle);
    s.seed = seed; s.target = null; s.planeKey = '';
    if (!area) { s.area = null; status(tp('mw1648.flat.none'), true); renderBody(); marks(); return; }
    const back = IP.inverse(s.draft);
    s.area = { tris: area.tris, max: area.max, o: IP.point(back, area.o), n: IP.direction(back, area.n) };
    s.base = s.draft;
    renderBody();
    marks();
  }

  function lay(target) {
    if (!s.area || !target) return;
    s.target = target;
    // from where the scan lay when the plane was picked, so Flip turns it over and nothing drifts
    const area = { o: IP.point(s.base, s.area.o), n: IP.direction(s.base, s.area.n) };
    const move = IP.ontoPlane(area, target, { toward: target.toward, flip: s.flip });
    apply(IP.compose(move, s.base), tp('mw1648.flat.applied'));
  }

  function fitBody() {
    const run = button(tp('mw1648.fit.go'), () => void bestFit(), { scanDo: 'fit' }, true);
    return [el('p', { className: 'pc-muted' }, tp('mw1648.fit.intro')), el('div', { className: 'pc-actions' }, run),
      s.fit ? el('p', { dataset: { scanFit: '' } }, tp('mw1648.fit.left', { d: size(s.fit.rms) })) : null,
      s.fit?.poor ? el('p', { className: 'pc-note', dataset: { scanPoor: '' } }, t('compare.fit.poor')) : null];
  }

  /** The bodies of the part without the scan itself (a solid import is one of them). */
  function otherBodies() {
    const m = ST.regen?.mesh;
    if (!m?.indices?.length) return null;
    const own = m.featIds ? m.featIds.indexOf(s.id) : -1;
    let indices = m.indices;
    if (own >= 0 && m.triFeature) {
      const kept = [];
      for (let i = 0; i < m.triFeature.length; i++) if (m.triFeature[i] !== own) kept.push(m.indices[i * 3], m.indices[i * 3 + 1], m.indices[i * 3 + 2]);
      indices = Uint32Array.from(kept);
    }
    return indices.length ? { positions: Float64Array.from(m.positions), indices: Uint32Array.from(indices) } : null;
  }

  async function bestFit() {
    const me = s, a = otherBodies();
    if (!a) { status(tp('mw1648.fit.nothing'), true); return; }
    const b = placedScan();
    b.indices = Uint32Array.from(b.indices);
    const r = await busy({ title: tp('mw1648.fit.working'), stop: true }, async (job) => {
      await painted();
      const w = computeWorker(['compare-worker.js'], { name: 'PartCraft place a scan' });   // i18n-ignore: a worker's name for developer tools
      let stopped = null;
      const stopping = new Promise((res) => { stopped = res; });
      job.signal.addEventListener('abort', () => { w.terminate(); stopped(null); });
      try {
        return await Promise.race([stopping, w.call('fitShapes', { a, b, tol: C.DEFAULT_TOL }, { onProgress: (v) => { job.progress(v.f); job.count(t('compare.fit.tried', { n: v.tried, of: v.of })); } })]);
      } catch (err) { if (job.stopped) return null; throw err; }
      finally { w.terminate(); }
    });
    if (s !== me) return;
    if (!r) { status(tp('mw1648.fit.stopped'), true); return; }
    s.fit = { rms: r.rms, poor: C.poorFit(r, C.DEFAULT_TOL) };
    apply(IP.compose({ r: Array.from(r.r), t: Array.from(r.t) }, s.draft), tp('mw1648.fit.left', { d: size(r.rms) }));
  }

  const BODIES = { typed: typedBody, three: threeBody, flat: flatBody, fit: fitBody };

  function renderBody() {
    if (!s) return;
    const focus = document.activeElement?.dataset?.scanField, held = document.activeElement?.dataset?.scanTo;
    s.tabs.querySelectorAll('button').forEach((b) => { const on = b.dataset.scanMode === s.mode; b.classList.toggle('is-primary', on); b.classList.toggle('btn-plot', on); b.classList.toggle('btn-line', !on); b.setAttribute('aria-pressed', String(on)); });
    s.body.replaceChildren(...BODIES[s.mode]().filter(Boolean));
    if (focus) s.body.querySelector(`[data-scan-field="${focus}"]`)?.focus();
    if (held !== undefined) s.body.querySelector(`[data-scan-to="${held}"]`)?.focus();
    const total = IP.typedOf(s.draft, boxMiddle(s.bare.positions));
    s.total.textContent = tp('mw1648.total', { x: size(total.move[0]), y: size(total.move[1]), z: size(total.move[2]), a: deg(IP.turnAngle(s.draft.r)) });
  }

  function start(id) {
    const f = id ? P.featureById(ST.part, id) : null;
    dropOffer();
    if (!placeable(f)) { status(tp('mw1648.pick'), true); return; }
    if (s) { if (s.id === id) return; cancel(); }
    if (!editable()) return;
    if (ST.sel?.kind !== 'feature' || ST.sel.id !== id) selectFeature(id);
    let bare;
    try { bare = bareScan(f); } catch { status(t('kernel.mesh.import_bad'), true); return; }
    s = { id, part: ST.part, was: f.place, draft: f.place ? { r: f.place.r.slice(), t: f.place.t.slice() } : IP.noPlace(), bare, mode: 'typed', pivot: 'middle', from: [null, null, null], to: [null, null, null], left: null,
      angle: ANGLE, seed: null, area: null, target: null, planeKey: '', flip: false, fit: null, pickMesh: null, down: null };
    build(f);
    renderBody();
    status(tp('mw1648.hint'), true);
  }

  function build(f) {
    const tabs = el('div', { className: 'pc-actions pc-scanplace-tabs', role: 'group', 'aria-label': tp('mw1648.how') },
      ...['typed', 'three', 'flat', 'fit'].map((m) => el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { scanMode: m }, onclick: () => { s.mode = m; renderBody(); marks(); } }, tp('mw1648.mode.' + m))));
    const body = el('div', { className: 'pc-scanplace-body' }), total = el('p', { className: 'pc-muted', dataset: { scanTotal: '' } });
    const panel = el('div', { className: 'pc-skplace pc-scanplace', role: 'group', 'aria-label': tp('mw1648.title', { name: f.name }), dataset: { scanPanel: f.id } },
      el('p', { className: 'pc-skplace-title' }, tp('mw1648.title', { name: f.name })), tabs, body, total,
      el('div', { className: 'pc-actions' }, button(tp('mw1648.ok'), () => ok(), { scanDo: 'ok' }, true), button(tp('mw1648.cancel'), () => cancel(true), { scanDo: 'cancel' }),
        button(tp('mw1648.clear'), () => { s.from = [null, null, null]; s.to = [null, null, null]; s.left = null; s.area = null; s.seed = null; s.target = null; s.planeKey = ''; s.flip = false; s.fit = null; apply(IP.noPlace(), tp('mw1648.cleared')); }, { scanDo: 'clear' })));
    stage.append(panel);
    Object.assign(s, { panel, tabs, body, total });
    const c = ST.view.canvas;
    c.addEventListener('pointerdown', onDown, true);
    c.addEventListener('pointerup', onUp, true);
    document.addEventListener('keydown', onKey, true);
  }

  // ------------------------------------------------------------- clicks in the view

  function onDown(e) { if (s && e.button === 0) s.down = { x: e.clientX, y: e.clientY }; }

  /** A click while the panel wants a point, an area or a plane: taken here, the view picks nothing. */
  function onUp(e) {
    if (!s || !s.down || e.button !== 0) return;
    const moved = Math.hypot(e.clientX - s.down.x, e.clientY - s.down.y);
    s.down = null;
    if (moved > 4) return;
    const x = e.clientX, y = e.clientY;
    if (s.mode === 'three') {
      const n = s.from.findIndex((p) => !p), m = s.to.findIndex((p) => !p);
      if (n < 0 && m < 0) return;
      ST.view.skipPick = true;
      if (n >= 0) {
        const p = scanPoint(x, y);
        if (!p) { status(tp('mw1648.three.miss_scan'), true); return; }
        s.from[n] = IP.point(IP.inverse(s.draft), p);
      } else {
        const p = partPoint(x, y);
        if (!p) { status(tp('mw1648.three.miss_part'), true); return; }
        s.to[m] = p;
      }
      solve();
    } else if (s.mode === 'flat') {
      ST.view.skipPick = true;
      const hit = scanHit(x, y);
      // the part's face or a plane under the pointer, through the see-through scan in front of it
      const solid = ST.view.pickHits(x, y, { planes: true }).map((h) => h.hit).find((h) => h.kind === 'plane' || h.kind === 'ref' || (h.kind === 'face' && h.feature !== s.id));
      const onScan = !s.area;
      if (onScan) { if (hit) grow(hit.tri); else status(tp('mw1648.flat.miss'), true); return; }
      if (solid?.kind === 'face') {
        const face = ST.regen?.faces?.[solid.face];
        if (face && face.type !== 'plane') { status(tp('mw1648.flat.not_flat'), true); return; }
        lay({ o: solid.worldPoint || solid.point, n: solid.normal, toward: 'face' });
      } else if (solid?.kind === 'plane') { s.planeKey = 'base:' + solid.name; lay(planeOf(s.planeKey)); } else if (solid?.kind === 'ref' && planeOf('ref:' + solid.id)) { s.planeKey = 'ref:' + solid.id; lay(planeOf(s.planeKey)); } else if (hit) grow(hit.tri);
      else status(tp('mw1648.flat.pick_plane'), true);
    }
  }

  function onKey(e) {
    if (!s || e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
    e.preventDefault(); e.stopPropagation();
    cancel(true);
  }

  // ------------------------------------------------------------- ending

  /** Put the step back as it was, in its own part also when another file is in front by now, and take the panel's things away. The step when its part is in front. */
  function close() {
    const was = s.was, own = P.featureById(s.part, s.id), f = ST.part === s.part ? own : null;
    const c = ST.view.canvas;
    c.removeEventListener('pointerdown', onDown, true);
    c.removeEventListener('pointerup', onUp, true);
    document.removeEventListener('keydown', onKey, true);
    s.panel.remove();
    ST.view.setOverlay('scanplace', null);
    if (own) { if (was) own.place = was; else delete own.place; }
    s = null;
    return f;
  }

  /** The assembly takes a copy of the part now: a move that is not kept yet is not in it. Nothing is built or drawn: the assembly comes to the front next. */
  function leave() {
    dropOffer();
    if (s) close();
  }

  function cancel(say = false) {
    dropOffer();
    if (!s) return;
    const changed = close();
    if (changed) { rebuild(); showReferenceImports(); }
    renderAll();
    if (say) status(tp('mw1648.put_back'), true);
  }

  function ok() {
    if (!s) return;
    const draft = s.draft, id = s.id, before = s.was || IP.noPlace();
    const f = close();
    if (!f) return;
    const same = draft.r.every((v, i) => v === before.r[i]) && draft.t.every((v, i) => v === before.t[i]);
    if (same) { rebuild(); renderAll(); showReferenceImports(); status(tp('mw1648.no_change')); return; }
    commit(tp('mw1648.name'), () => { const g = P.featureById(ST.part, id); if (IP.isZero(draft)) delete g.place; else g.place = draft; });
    showReferenceImports();
    status(tp('mw1648.done', { name: f.name }), true);
  }

  /** The step is no longer the selected one, the part changed, or an assembly is in front of it: an open panel is put back. */
  function check() {
    if (offered && (ST.mode === 'assembly' || offered.part !== ST.part || !P.featureById(ST.part, offered.id) || (ST.sel?.kind === 'feature' && ST.sel.id !== offered.id))) dropOffer();
    if (s && (s.part !== ST.part || !feature() || (ST.sel?.kind === 'feature' && ST.sel.id !== s.id) || ST.mode !== 'model')) cancel();
  }

  // ------------------------------------------------------------- the offer after an import

  function dropOffer() { offered?.node.remove(); offered = null; }

  /** After a mesh came in as a reference body: offered once, without getting in the way. */
  function offer(id) {
    dropOffer();
    const f = P.featureById(ST.part, id);
    if (!placeable(f)) return;
    const node = el('div', { className: 'pc-skplace pc-scanplace-offer', role: 'group', 'aria-label': tp('mw1648.name'), dataset: { scanOffer: id } },
      el('p', { className: 'pc-skplace-title' }, tp('mw1648.offer', { name: f.name })),
      el('div', { className: 'pc-actions' }, button(tp('mw1648.name'), () => start(id), { scanOfferDo: 'yes' }, true), button(tp('mw1648.not_now'), () => dropOffer(), { scanOfferDo: 'no' })));
    stage.append(node);
    offered = { id, part: ST.part, node };
  }

  return { start, cancel, leave, ok, check, offer, placeable, get active() { return active(); } };
}

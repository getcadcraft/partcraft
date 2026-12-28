/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-simwin.js — the stock simulation of Manufacture in a window of its own (0.14 MW.602).
 *
 * A small floating window with its own 3D view (a second WebGL renderer, drawn from the result the worker already made: nothing is
 * simulated again), play / pause / step / speed, a position bar that names the operation, the gouge list and the cycle time. The
 * main view stays as it is. The window keeps the result it was opened with; when the operations change it says "Changed: run again".
 * Window place and size are kept in the browser (localStorage), with the workspace.
 *
 * Top level is DOM-free (Node imports it for the position → operation mapping); the page is touched only in openSimWindow.
 */
import { makeRenderer } from './gfx-card.js';
import { safe3d } from './safe3d.js';   // MW.1278
import { t } from './i18n.js';

export const SPEEDS = [5, 20, 60, 200, 600];   // moves per second
export const STORE_KEY = 'pc.mfg.simwin';

/** The operation (its name) the 1-based move k belongs to; '' before the first move. all = cam-paths segments ({ op }). */
export function opNameAt(all, k, nameOf) {
  if (!all || !all.length || !(k > 0)) return '';
  const s = all[Math.min(all.length, Math.floor(k)) - 1];
  return s ? String(nameOf(s.op) || '') : '';
}
/** The runs of moves per operation in program order: [{ op, name, from, to }] (1-based, inclusive). */
export function opSpans(all, nameOf) {
  const out = [];
  (all || []).forEach((s, i) => {
    const last = out[out.length - 1];
    if (last && last.op === s.op) last.to = i + 1; else out.push({ op: s.op, name: String(nameOf(s.op) || ''), from: i + 1, to: i + 1 });
  });
  return out;
}
/** Playback position after dt seconds at `rate` moves a second; stops (done) at the last move. */
export function advance(k, n, dt, rate) {
  const next = Math.min(n, k + dt * rate);
  return { k: next, done: next >= n };
}
/** A saved place, cleaned: { open, x, y, w, h } with sizes the screen can hold. */
export function cleanPlace(raw, vw = 1280, vh = 800) {
  const o = raw && typeof raw === 'object' ? raw : {};
  const n = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Math.round(Number(v)))) : d);
  const w = n(o.w, 280, Math.max(280, vw), 360), h = n(o.h, 300, Math.max(300, vh), 460);
  return { open: !!o.open, x: n(o.x, 0, Math.max(0, vw - 80), 270), y: n(o.y, 0, Math.max(0, vh - 40), Math.max(60, vh - h - 50)), w, h };
}

/**
 * 0.15 MW.822: the tool at a pose {tip, up, rad, h, body (cam-holder toolOutline) | null, hit} as a scene object: a plain
 * cylinder, or with a holder the cutter, shank and holder turned from their outlines (the holder red where it hits).
 */
export function toolObject(THREE, p, color, opacity) {
  const up = new THREE.Vector3(...p.up), turn = (o) => o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
  const mat = (c, o) => new THREE.MeshLambertMaterial({ color: c, transparent: true, opacity: o, side: THREE.DoubleSide });
  if (!p.body) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(p.rad, p.rad, p.h, 24), mat(p.fixtureHit ? '#e0302a' : color, opacity));
    m.position.set(p.tip[0] + up.x * p.h / 2, p.tip[1] + up.y * p.h / 2, p.tip[2] + up.z * p.h / 2);
    turn(m);
    return m;
  }
  const g = new THREE.Group();
  for (const [name, c, o] of [['cut', p.fixtureHit ? '#e0302a' : color, opacity], ['shank', '#aab2bf', opacity], ['holder', p.hit ? '#e0302a' : '#d9b44a', p.hit ? 0.75 : 0.55]]) {
    if (!p.body[name]) continue;
    const m = new THREE.Mesh(new THREE.LatheGeometry(p.body[name].map(([r, h]) => new THREE.Vector2(r, h)), 32), mat(c, o));
    m.userData.part = name;
    if (name === 'holder') m.userData.hit = !!p.hit;
    g.add(m);
  }
  g.position.set(...p.tip);
  turn(g);
  return g;
}
/** Free the geometry and material of an object and of what it holds. */
const freeObject = (o) => o.traverse((x) => { x.geometry && x.geometry.dispose(); x.material && x.material.dispose(); });

/**
 * Open the window. io = {
 *   data(): the snapshot of the newest result (see ws-manufacture.simData) or null,
 *   key(): a string that changes when the operations change,
 *   rerun(): Promise (make the toolpaths and the simulation again, the newest request wins),
 *   place(): saved place, save(place) }
 * → { close(), update(), isOpen(), refresh() }   (refresh: take the machine table again, 0.16 MW.1036)
 */
export function openSimWindow(host, io) {
  const { el, THREE } = host;
  const place = cleanPlace(io.place(), window.innerWidth, window.innerHeight);
  place.open = true; io.save(place);
  let snap = io.data(), snapKey = io.key();
  let k = 0, playing = false, rate = SPEEDS[2], raf = 0, last = 0, closed = false;
  let renderer = null, scene = null, camera = null, stockMesh = null, sideMeshes = [], toolMesh = null, trail = null, yaw = 0.7, pitch = 0.6, dist = 100, center = new THREE.Vector3();

  const root = el('div', { className: 'pc-simwin', role: 'dialog', 'aria-label': t('mfg.simwin.title'), dataset: { msimwin: '1' } });
  root.style.cssText = `position:fixed;left:${place.x}px;top:${place.y}px;width:${place.w}px;height:${place.h}px;z-index:60;`;
  const head = el('div', { className: 'pc-simwin-head' }, el('span', { className: 'pc-simwin-title' }, t('mfg.simwin.title')));
  const closeBtn = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', title: t('mfg.simwin.close'), 'aria-label': t('mfg.simwin.close'), dataset: { msimwinClose: '1' } }, '×');
  head.append(closeBtn);
  const canvas = el('canvas', { className: 'pc-simwin-canvas', dataset: { msimwinCanvas: '1' } });
  const stale = el('div', { className: 'pc-simwin-stale', hidden: true, role: 'status', dataset: { msimwinStale: '1' } });
  const staleText = el('span', {}, t('mfg.simwin.changed'));
  const againBtn = el('button', { type: 'button', className: 'pc-btn btn-plot btn-xs-cc is-primary', dataset: { msimwinAgain: '1' } }, t('mfg.simwin.run_again'));
  stale.append(staleText, ' ', againBtn);
  const b = (label, title, data) => el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', title, 'aria-label': title, dataset: data }, label);
  const backBtn = b('⏮', t('mfg.simwin.step_back'), { msimwinBack: '1' });
  const playBtn = b('▶', t('mfg.simwin.play'), { msimwinPlay: '1' });
  const fwdBtn = b('⏭', t('mfg.simwin.step_fwd'), { msimwinFwd: '1' });
  const speed = el('select', { className: 'pc-select pc-select-sm', 'aria-label': t('mfg.simwin.speed'), dataset: { msimwinSpeed: '1' } }, ...SPEEDS.map((v) => el('option', { value: String(v) }, t('mfg.simwin.rate', { n: v }))));
  speed.value = String(rate);
  const bar = el('input', { type: 'range', min: '0', max: '0', step: '1', value: '0', className: 'pc-range', 'aria-label': t('mfg.simwin.position'), dataset: { msimwinBar: '1' } });
  const where = el('p', { className: 'pc-note pc-simwin-where', dataset: { msimwinWhere: '1' } });
  const facts = el('div', { className: 'pc-simwin-facts', dataset: { msimwinFacts: '1' } });
  const mark = el('div', { className: 'pc-simwin-turn', hidden: true, title: t('mfg.sides.turn_here'), dataset: { msimwinTurn: '1' } }, el('span', {}, '▲ ' + t('mfg.sides.turn_mark')));
  mark.style.cssText = 'position:relative;height:1.3em;font-size:.75rem;flex:none';
  root.append(head, stale, canvas, el('div', { className: 'pc-simwin-ctl' }, backBtn, playBtn, fwdBtn, speed), bar, mark, where, facts);
  document.body.append(root);

  // ---- own 3D view (WebGL; where it cannot start the window says so)
  let gl = true;
  try { renderer = safe3d.renderer({ canvas, antialias: true, preserveDrawingBuffer: true }, (p) => makeRenderer((q) => new THREE.WebGLRenderer(q), p)); } catch { gl = false; }   // MW.995: the same card as the view
  if (renderer) {
    renderer.setClearColor(0x1b2330, 1);
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100000);
    scene.add(new THREE.AmbientLight(0xffffff, 0.75));
    const d = new THREE.DirectionalLight(0xffffff, 0.8); d.position.set(1, 2, 1.5); scene.add(d);
  }
  const fit = () => {
    if (!renderer) return;
    const r = canvas.getBoundingClientRect(), w = Math.max(60, Math.round(r.width)), h = Math.max(60, Math.round(r.height));
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); paint();
  };
  let painting = 0;
  const paint = () => {   // one draw a frame at most, however many moves came in
    if (!renderer || closed || painting) return;
    painting = requestAnimationFrame(() => { painting = 0; drawNow(); });
  };
  const drawNow = () => {
    if (!renderer || closed) return;
    camera.position.set(center.x + dist * Math.cos(pitch) * Math.sin(yaw), center.y + dist * Math.sin(pitch), center.z + dist * Math.cos(pitch) * Math.cos(yaw));
    camera.lookAt(center);
    renderer.render(scene, camera);
  };
  const dispose = (o) => { if (!o) return; scene.remove(o); freeObject(o); };
  let redLines = null, fixtureMesh = null, machineObj = null;
  /** 0.16 MW.1036: the machine's table (gray, a little see-through) and travel box (thin line), kept apart from the stock so the switch can change them alone. */
  const buildMachine = () => {
    dispose(machineObj); machineObj = null;
    const m = snap && snap.machine;
    if (m) {
      const g = new THREE.Group(), tg = new THREE.BufferGeometry();
      tg.setAttribute('position', new THREE.BufferAttribute(m.table.pos, 3));
      tg.setIndex(new THREE.BufferAttribute(m.table.idx, 1));
      tg.computeVertexNormals();
      const tm = new THREE.Mesh(tg, new THREE.MeshLambertMaterial({ color: '#9aa1ab', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
      tm.renderOrder = -1;
      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.BufferAttribute(m.lines, 3));
      g.add(tm, new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: '#7d8794' })));
      machineObj = g; scene.add(g);
    }
    canvas.dataset.machtable = machineObj ? '1' : '';
  };
  /** The scene from the snapshot: the stock colored against the model, the path cut so far, the tool. */
  const build = () => {
    if (!renderer) return;
    dispose(stockMesh); sideMeshes.forEach(dispose); dispose(trail); dispose(toolMesh); dispose(redLines); dispose(fixtureMesh); fixtureMesh = null; buildMachine(); stockMesh = trail = toolMesh = redLines = null; sideMeshes = [];
    if (!snap) { paint(); return; }
    const meshOf = (g) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(g.pos, 3));
      geo.setIndex(new THREE.BufferAttribute(g.idx, 1));
      geo.computeVertexNormals();
      if (g.colors) geo.setAttribute('color', new THREE.BufferAttribute(g.colors, 3));
      const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial(g.colors ? { vertexColors: true, side: THREE.DoubleSide } : { color: '#c9a46a', side: THREE.DoubleSide }));
      scene.add(m);
      return m;
    };
    stockMesh = meshOf(snap.stock);
    if (snap.stockA) sideMeshes = [meshOf(snap.stockA), meshOf(snap.stockB)];   // 0.14 MW.476: side A alone, both sides turned over
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(snap.trail.pos, 3));
    tg.setDrawRange(0, 0);
    trail = new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ color: 0x35d0ff, depthTest: false }));
    trail.renderOrder = 5;
    scene.add(trail);
    if (snap.red && snap.red.length) {   // 0.15 MW.822: where the holder or shank hits
      const rg = new THREE.BufferGeometry();
      rg.setAttribute('position', new THREE.BufferAttribute(snap.red, 3));
      redLines = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xff3b30, depthTest: false }));
      redLines.renderOrder = 6;
      scene.add(redLines);
    }
    canvas.dataset.holderHits = String(snap.red ? snap.red.length / 6 : 0);
    if (snap.fixtures) {   // 0.16 MW.993: vises, clamps and blocks, plain gray
      const fg = new THREE.BufferGeometry();
      fg.setAttribute('position', new THREE.BufferAttribute(snap.fixtures.pos, 3));
      fg.setIndex(new THREE.BufferAttribute(snap.fixtures.idx, 1));
      const flat = fg.toNonIndexed(); flat.computeVertexNormals(); fg.dispose();
      fixtureMesh = new THREE.Mesh(flat, new THREE.MeshLambertMaterial({ color: '#8d939c', side: THREE.DoubleSide }));
      scene.add(fixtureMesh);
    }
    canvas.dataset.fixtures = String(snap.fixtures ? snap.fixtures.n : 0);
    canvas.dataset.fixtureHits = String(snap.fixtureHits || 0);
    const lo = snap.bbox[0], hi = snap.bbox[1];
    center.set((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2);
    dist = Math.max(20, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) * 1.5);
    fit();
  };
  const setTool = () => {
    if (!renderer) return;
    dispose(toolMesh); toolMesh = null;
    const p = snap && k > 0 ? snap.pose(Math.max(1, Math.round(k))) : null;
    if (!p) return;
    canvas.dataset.holder = p.body && p.body.holder ? (p.hit ? 'hit' : 'clear') : '';
    toolMesh = toolObject(THREE, p, '#c3ccd9', 0.85); scene.add(toolMesh);
  };

  // ---- the panel part
  const total = () => (snap ? snap.segs.length : 0);
  const say = () => {
    const n = total();
    if (!snap) where.textContent = t('mfg.simwin.no_result');
    else if (!(k > 0)) where.textContent = t('mfg.simwin.start', { n });
    else where.textContent = t('mfg.simwin.at', { k: Math.round(k), n, name: opNameAt(snap.segs, k, snap.nameOf) });
    where.dataset.op = snap && k > 0 ? opNameAt(snap.segs, k, snap.nameOf) : '';
    where.dataset.k = String(Math.round(k));
    bar.max = String(n); bar.value = String(Math.round(k));
    playBtn.textContent = playing ? '⏸' : '▶';
    playBtn.title = playBtn.ariaLabel = t(playing ? 'mfg.simwin.pause' : 'mfg.simwin.play');
    backBtn.disabled = fwdBtn.disabled = playBtn.disabled = !snap || !n;
    bar.disabled = !snap || !n;
  };
  const showFacts = () => {
    facts.replaceChildren();
    if (!gl) facts.append(el('p', { className: 'pc-note' }, t('mfg.simwin.no_webgl')));
    if (!snap) return;
    const dl = el('dl', { className: 'pc-dl' }, el('dt', {}, t('mfg.sim.cycle')), el('dd', { dataset: { msimwinTime: '1' } }, snap.cycle), el('dt', {}, t('mfg.gouges')),
      el('dd', {}, snap.sheet ? t('mfg.simwin.sheet') : snap.gougeTotal ? t('mfg.sim.gouges', { n: snap.gougeTotal, depth: snap.deepest }) : t('mfg.none')));
    facts.append(dl);
    const rows = snap.gouges.filter((g) => g.n > 0);
    if (rows.length) facts.append(el('ul', { className: 'pc-simwin-gl', dataset: { msimwinGouges: '1' } }, ...rows.map((g) => el('li', {}, t('mfg.simwin.gouge_row', { name: g.name, n: g.n })))));
  };
  /** The stock and the path for position k: with two sides, side A's stock up to the turn, then everything turned over. */
  const showAt = () => {
    if (!trail || !snap) return;
    const at = Math.round(k), two = sideMeshes.length === 2, phase = !two || !at ? 0 : at <= snap.turn ? 1 : 2;
    stockMesh.visible = phase === 0;
    if (two) { sideMeshes[0].visible = phase === 1; sideMeshes[1].visible = phase === 2; }
    const from = phase === 2 ? snap.trail.ends[snap.turn] : 0;
    trail.geometry.setDrawRange(from, (snap.trail.ends[at] || 0) - from);
    canvas.dataset.side = phase === 2 ? 'b' : phase === 1 ? 'a' : '';
  };
  const showMark = () => {
    mark.hidden = !(snap && snap.stockA && total());
    if (mark.hidden) return;
    const pc = (100 * snap.turn / total()).toFixed(2), s = mark.firstChild.style;
    s.position = 'absolute'; s.whiteSpace = 'nowrap'; s.left = pc + '%'; s.transform = `translateX(-${pc}%)`;
    mark.dataset.msimwinTurn = String(snap.turn);
  };
  const move = (v) => {
    const n = total();
    k = Math.min(n, Math.max(0, v));
    say(); setTool(); showAt();
    paint();
  };
  const stop = () => { playing = false; cancelAnimationFrame(raf); say(); };
  const tick = (now) => {
    if (!playing || closed) return;
    const dt = last ? Math.min(0.25, (now - last) / 1000) : 0.016;
    last = now;
    const a = advance(k, total(), dt, rate);
    move(a.k);
    if (a.done) { stop(); return; }
    raf = requestAnimationFrame(tick);
  };
  const play = () => {
    if (!total()) return;
    if (playing) { stop(); return; }
    if (k >= total()) move(0);
    playing = true; last = 0; say(); raf = requestAnimationFrame(tick);
  };
  playBtn.addEventListener('click', play);
  backBtn.addEventListener('click', () => { stop(); move(Math.max(0, Math.round(k) - 1)); });
  fwdBtn.addEventListener('click', () => { stop(); move(Math.round(k) + 1); });
  bar.addEventListener('input', () => { const v = Number(bar.value); stop(); move(v); });
  speed.addEventListener('change', () => { rate = Number(speed.value) || SPEEDS[2]; });

  const take = () => { snap = io.data(); snapKey = io.key(); k = Math.min(k, total()); build(); say(); showFacts(); setTool(); showAt(); showMark(); paint(); update(); };
  const update = () => {
    if (closed) return;
    // nothing yet: take the first result as it arrives
    if (!snap) { const d = io.data(); if (d) { take(); return; } }
    stale.hidden = !(snap && io.key() !== snapKey);
  };
  againBtn.addEventListener('click', async () => {
    againBtn.disabled = true;
    try { await io.rerun(); } finally { againBtn.disabled = false; }
    take();
  });

  // ---- move (the head), resize (css), orbit (drag in the view)
  const saveNow = () => { const r = root.getBoundingClientRect(); io.save({ open: !closed, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }); };
  head.addEventListener('pointerdown', (e) => {
    if (e.target === closeBtn) return;
    const r = root.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    head.setPointerCapture(e.pointerId);
    const mv = (ev) => { root.style.left = Math.max(0, Math.min(window.innerWidth - 80, ev.clientX - dx)) + 'px'; root.style.top = Math.max(0, Math.min(window.innerHeight - 40, ev.clientY - dy)) + 'px'; };
    const up = () => { head.removeEventListener('pointermove', mv); head.removeEventListener('pointerup', up); saveNow(); };
    head.addEventListener('pointermove', mv); head.addEventListener('pointerup', up);
  });
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    let px = e.clientX, py = e.clientY;
    const mv = (ev) => { yaw -= (ev.clientX - px) * 0.01; pitch = Math.max(-1.5, Math.min(1.5, pitch + (ev.clientY - py) * 0.01)); px = ev.clientX; py = ev.clientY; paint(); };
    const up = () => { canvas.removeEventListener('pointermove', mv); canvas.removeEventListener('pointerup', up); };
    canvas.addEventListener('pointermove', mv); canvas.addEventListener('pointerup', up);
  });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); dist = Math.max(5, dist * (e.deltaY > 0 ? 1.1 : 0.9)); paint(); }, { passive: false });
  let ro = null;
  if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(() => { fit(); if (!closed) saveNow(); }); ro.observe(root); }

  const close = (keepOpenFlag) => {
    if (closed) return;
    closed = true; stop(); cancelAnimationFrame(painting);
    if (ro) ro.disconnect();
    if (renderer) { dispose(stockMesh); sideMeshes.forEach(dispose); dispose(trail); dispose(toolMesh); dispose(redLines); dispose(fixtureMesh); dispose(machineObj); renderer.dispose(); }
    const r = root.getBoundingClientRect();
    io.save({ open: !!keepOpenFlag, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) });
    root.remove();
  };
  closeBtn.addEventListener('click', () => close(false));
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(false); });

  build(); say(); showFacts(); showAt(); showMark(); update();
  return { close, update, isOpen: () => !closed, root, refresh: () => { if (closed || !snap) return; const d = io.data(); if (d) { snap.machine = d.machine; buildMachine(); paint(); } } };
}

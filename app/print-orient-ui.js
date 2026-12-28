/* SPDX-License-Identifier: Apache-2.0 */
/**
 * print-orient-ui.js: Lay it down in Check for 3D printing (drawing-export-ui.js): up to 8 ways to lay the part on the bed
 * (print-orient.js), a preview of the turned part while a row is pointed at or focused, and Use this.
 * The preview is a drawing laid over the view: the part itself is never changed by it.
 * A part with several bodies also has Each body on its own (MW.1437).
 *
 *   laySection({ el, t, view, mesh, angle, current, bed, loc, aside, use }) → { box, end(), angle(a) }
 *     mesh { positions, indices } in the part's axes (Y up) · current = the kept down direction or null
 *     aside(on) moves the window out of the way while the list is open · use(down | null) keeps it (null: as drawn)
 */
import * as THREE from 'three';
import { stepWord } from './print-step-words.js';   // MW.1603
import { layWays, layAll, wayOf, turnedForFile, DRAWN_DOWN } from './print-orient.js';
import { wayTexts, wayPicker } from './print-lay-words.js';

const ID = 'print-lay';

export function laySection({ el, t, view, mesh, angle, current, bed, loc, aside, use, bodies = null }) {
  let at = angle, made = false, wasVisible = null;
  const list = el('div', {});
  const box = el('details', { className: 'pc-print-lay', dataset: { printLay: '' } }, el('summary', {}, t('app.print3d.lay.h')), list);
  const num = (v, p = 1) => v.toLocaleString(loc(), { maximumFractionDigits: p });

  const clear = () => {
    if (wasVisible === null) return;
    view.setOverlay(ID, null);
    view.setPartVisible(wasVisible);
    wasVisible = null;
    view.render();
  };

  /** The turned part standing where the part stands now, its lowest point on the part's lowest point, with the bed under it. */
  const preview = (down) => {
    const P = turnedForFile(mesh, down).positions, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    const mlo = [Infinity, Infinity, Infinity], mhi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < P.length; i++) {
      const k = i % 3;
      lo[k] = Math.min(lo[k], P[i]); hi[k] = Math.max(hi[k], P[i]);
      mlo[k] = Math.min(mlo[k], mesh.positions[i]); mhi[k] = Math.max(mhi[k], mesh.positions[i]);
    }
    const move = [(mlo[0] + mhi[0] - lo[0] - hi[0]) / 2, mlo[1] - lo[1], (mlo[2] + mhi[2] - lo[2] - hi[2]) / 2];
    const at3 = Float32Array.from(P, (v, i) => v + move[i % 3]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(at3, 3));
    geo.setIndex(new THREE.BufferAttribute(Uint32Array.from(mesh.indices), 1));
    const flat = geo.toNonIndexed();
    geo.dispose();
    flat.computeVertexNormals();
    const group = new THREE.Group();
    group.add(new THREE.Mesh(flat, new THREE.MeshStandardMaterial({ color: view.bodyColor.clone(), roughness: 0.6, side: THREE.DoubleSide })));
    group.add(new THREE.LineSegments(new THREE.EdgesGeometry(flat, 20), new THREE.LineBasicMaterial({ color: 0x34404e })));
    const w = bed ? bed[0] : (hi[0] - lo[0]) * 1.4 + 20, d = bed ? bed[1] : (hi[2] - lo[2]) * 1.4 + 20;
    const cx = (mlo[0] + mhi[0]) / 2, cz = (mlo[2] + mhi[2]) / 2, y = mlo[1];
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([a, b]) => new THREE.Vector3(cx + a * w / 2, y, cz + b * d / 2));
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(corners), new THREE.LineBasicMaterial({ color: 0x8a94a3 })));
    if (wasVisible === null) wasVisible = view.partVisible !== false;
    view.setPartVisible(false);
    view.setOverlay(ID, group);
    view.render();
  };

  const draw = () => {
    clear();
    const r = layWays(mesh, { angle: at, current: current || DRAWN_DOWN });
    const texts = wayTexts(t, r.ways, num);
    const rows = r.ways.map((w, i) => {
      const words = texts[i];
      const b = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { layUse: '' }, disabled: w.current }, t('app.print3d.lay.use'));
      b.addEventListener('click', () => { clear(); use(w.down); });
      const li = el('li', { tabIndex: 0, dataset: { layWay: w.side || 'slant', laySupport: String(Math.round(w.support)), layHeight: String(Math.round(w.height * 100) / 100), layCurrent: w.current ? '1' : '0' } },
        words, w.current ? el('strong', {}, ' ' + t('app.print3d.lay.current')) : '', ' ', b);
      const show = () => preview(w.down);
      li.addEventListener('pointerenter', show);
      li.addEventListener('pointerleave', clear);
      li.addEventListener('focusin', show);
      li.addEventListener('focusout', (e) => { if (!li.contains(e.relatedTarget)) clear(); });
      return li;
    });
    const back = current ? el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { layDrawn: '' } }, t('app.print3d.lay.as_drawn')) : null;
    back?.addEventListener('click', () => { clear(); use(null); });
    list.replaceChildren(...[
      el('ol', { dataset: { layList: '' } }, ...rows),
      back,
      r.decimated ? el('p', { className: 'pc-muted' }, t('app.print3d.lay.decimated', { n: r.sampled, all: r.total })) : null,
      el('p', { className: 'pc-muted' }, t('app.print3d.lay.how', { angle: num(at) })),
      el('p', { className: 'pc-muted' }, stepWord('mw1603.effect')),
    ].filter(Boolean));
    made = true;
  };

  const each = bodies && bodies.list.length > 1 ? eachBodySection({ el, t, num, bodies, angle: () => at }) : null;
  if (each) box.append(each.box);

  box.addEventListener('toggle', (e) => {
    if (e.target !== box) return;
    if (box.open && !made) draw();
    if (!box.open) clear();
    aside(box.open);
  });
  return { box, end: () => { clear(); each?.end(); }, angle: (a) => { at = a; made = false; if (box.open) draw(); each?.angle(); } };
}

/**
 * MW.1437: Each body on its own: every body's ranked ways, Lay all down for them, kept in part.print.bodies.
 *   bodies { list [{ id, name, mesh }], partDown, read() → part.print.bodies | null, write(map | null) (one undo step) }
 */
function eachBodySection({ el, t, num, bodies, angle }) {
  const ul = el('ul', { dataset: { layBodies: '' } }), progress = el('span', { className: 'pc-note', role: 'status', dataset: { layProgress: '' } });
  const tick = el('input', { type: 'checkbox', dataset: { layHand: '' } });
  const lay = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { layAll: '' } }, t('mw1437.lay_all'));
  const stopB = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', hidden: true, dataset: { layStop: '' } }, t('mw1437.stop'));
  const asOne = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', hidden: true, dataset: { layAsOne: '' } }, t('mw1437.as_one'));
  const box = el('details', { className: 'pc-print-lay', dataset: { layEach: '' } }, el('summary', {}, t('mw1437.each')),
    el('p', { className: 'pc-muted' }, t('mw1437.each.effect')),
    el('div', {}, lay, ' ', stopB, ' ', el('label', { className: 'pc-check' }, tick, t('mw1437.hand'))), progress, ul, asOne);
  let runs = null, running = false, stop = false, dead = false;
  const downOf = (id) => bodies.read()?.[id]?.down || bodies.partDown || DRAWN_DOWN;
  const handOf = (id) => { const own = bodies.read()?.[id]; return own ? !own.auto : !!bodies.partDown; };
  const items = () => bodies.list.map((b) => ({ key: b.id, name: b.name, mesh: b.mesh, current: downOf(b.id), picked: handOf(b.id) }));

  const draw = () => {
    asOne.hidden = !bodies.read();
    ul.replaceChildren(...bodies.list.map((b) => {
      const run = runs?.get(b.id), li = el('li', { dataset: { layBody: b.id } }, el('strong', {}, b.name), ' ');
      if (!run) return li;
      if (run.tooLarge) { li.append(el('span', { className: 'pc-note', dataset: { layBodyLarge: '' } }, t('mw1437.too_large'))); return li; }
      const down = downOf(b.id), now = wayOf(run.ways, down);
      const pick = wayPicker({ el, t, num, ways: run.ways, down, label: t('mw1437.way_of', { name: b.name }), choose: (d) => { bodies.write({ ...(bodies.read() || {}), [b.id]: { down: [...d] } }); draw(); } });
      li.append(pick.select, el('p', { className: 'pc-note', dataset: { layBodyWords: '', layBodySupport: now ? String(Math.round(now.support)) : '' } }, pick.words, handOf(b.id) ? el('strong', { dataset: { layBodyHand: '' } }, ' ' + t('mw1437.by_hand')) : ''));
      return li;
    }));
  };

  /** Ranks every body; `apply` also keeps the best way of each body not set by hand. */
  const run = async (apply) => {
    if (running) return;
    running = true; stop = false; lay.disabled = true; stopB.hidden = false;
    try {
      const all = tick.checked;
      const done = await layAll(items(), { all, angle: angle(), stopped: () => stop || dead || !box.isConnected, progress: (i, n, name) => { progress.textContent = t('mw1437.progress', { i: i + 1, n, name }); } });
      if (dead || !box.isConnected) return;
      if (!done) { progress.textContent = t('mw1437.stopped'); return; }
      runs = new Map(done.map((d) => [d.key, d]));
      progress.textContent = '';
      if (apply) {
        const next = { ...(bodies.read() || {}) }, changes = done.filter((d) => !d.kept && !d.tooLarge);
        for (const d of changes) next[d.key] = { down: d.best, auto: true };
        if (changes.length) bodies.write(next);
        progress.textContent = t('mw1437.done', { n: changes.length, kept: done.filter((d) => d.kept).length, large: done.filter((d) => d.tooLarge).length });
      }
      draw();
    } finally { running = false; lay.disabled = false; stopB.hidden = true; }
  };

  lay.addEventListener('click', () => run(true));
  stopB.addEventListener('click', () => { stop = true; });
  asOne.addEventListener('click', () => { bodies.write(null); progress.textContent = ''; draw(); });
  box.addEventListener('toggle', () => { if (box.open && !runs) run(false); });
  draw();
  return { box, end: () => { dead = true; }, angle: () => { runs = null; if (box.open) run(false); else draw(); } };
}

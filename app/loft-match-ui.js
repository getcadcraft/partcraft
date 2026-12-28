/* SPDX-License-Identifier: Apache-2.0 */
/**
 * loft-match-ui.js (MW.1770) — the Loft panel's matching points: the list, picking one point on each section, the markers and lines
 * in the view and dragging a marker along its section. The rule that uses them is loft-match.js; this file only chooses points.
 */
import { t } from './i18n.js';
import * as V from './vec.js';
import { profileCurves } from './brep.js';
import { nestLoops } from './loft-openings.js';
import { flatLoop, sectionOf3 } from './loft-section3.js';
import * as SPL from './sketch-spline.js';

const TAU = 2 * Math.PI, OVERLAY = 'loft-match', NEAR = 12, SNAP = 10;
const COLORS = ['#d9480f', '#1971c2', '#2f9e44', '#9c36b5', '#c2255c', '#0c8599', '#e67700', '#5f3dc4'];
const wrap = (a) => ((a % TAU) + TAU) % TAU;

/** One side of a sketch loop as points at equal steps of its own parameter (the parameter loft-match.js counts in). */
function sidePoints(s, N = 64) {
  if (s.type === 'line') return Array.from({ length: N + 1 }, (_, i) => [s.a[0] + ((s.b[0] - s.a[0]) * i) / N, s.a[1] + ((s.b[1] - s.a[1]) * i) / N]);
  if (s.type === 'circle') return Array.from({ length: N + 1 }, (_, i) => [s.c[0] + s.r * Math.cos((TAU * i) / N), s.c[1] + s.r * Math.sin((TAU * i) / N)]);
  if (s.type === 'arc') {
    const ang = (p) => Math.atan2(p[1] - s.c[1], p[0] - s.c[0]), aa = ang(s.a), sg = wrap(ang(s.mid) - aa) < wrap(ang(s.b) - aa) ? 1 : -1, sweep = wrap(sg * (ang(s.b) - aa)) || TAU;
    return Array.from({ length: N + 1 }, (_, i) => { const a = aa + (sg * sweep * i) / N; return [s.c[0] + s.r * Math.cos(a), s.c[1] + s.r * Math.sin(a)]; });
  }
  if (s.type === 'spline' && s.bs) {
    const bs = s.closed ? SPL.controlCurve(s.bs.P, { closed: true, deg: s.bs.deg }) : s.bs, [lo, hi] = SPL.domain(bs);
    return Array.from({ length: N + 1 }, (_, i) => SPL.pointAt(bs, lo + ((hi - lo) * i) / N));
  }
  return null;
}

export function mountLoftMatch(host, { before, set }) {
  const { el } = host;
  let current = null;   // the loft whose panel is shown
  let pick = null;      // { id, line: index | null (a new one), entries, todo: [section indices], at }
  let drag = null;      // { line, k, entry }
  let wired = false;

  const feature = () => host.part.features.find((g) => g.id === current);
  /** The loop of section k of loft f: { sides: [world points], round } or null. */
  function loopOf(f, k) {
    const s = f.sections[k], g = s?.sketch && host.part.features.find((x) => x.id === s.sketch);
    if (!g) return null;
    let sk = g.sketch, frame = host.regen?.frames.get(g.id);
    if (g.type === 'sketch3d') {
      const r = sectionOf3(host.regen?.results.get(g.id)?.sketch3d || g.sketch3d, s.entities || null, {});
      if (r.refusal) return null;
      sk = r.sk; frame = r.frame;
    }
    if (!sk || !frame) return null;
    let pc;
    try { pc = profileCurves(sk); } catch { return null; }
    const nest = pc.error || !pc.loops.length ? null : nestLoops(pc.loops.map((l) => l.poly));   // MW.1771: matching points go on the outline
    if (!nest || nest.code) return null;
    const segs = pc.loops[nest.outer].segs, sides = segs.map((x) => sidePoints(x));
    if (sides.some((x) => !x)) return null;
    return { sides: sides.map((pts) => pts.map((p) => V.toWorld(frame, p[0], p[1]))), round: segs.length === 1 && segs[0].type === 'circle', name: g.name };
  }
  const pointOf = (loop, entry) => {
    if (!loop || !entry) return null;
    if (entry.corner !== undefined) return loop.round ? null : loop.sides[entry.corner]?.[0] ?? null;
    const side = loop.sides[entry.side];
    if (!side) return null;
    const x = entry.t * (side.length - 1), i = Math.min(side.length - 2, Math.floor(x));
    return V.add(side[i], V.mul(V.sub(side[i + 1], side[i]), x - i));
  };

  // ---------------------------------------------------------------- screen
  function toScreen(p) {
    const box = host.view.canvas.getBoundingClientRect(), cam = host.view.camera, v = new (cam.position.constructor)(p[0], p[1], p[2]).project(cam);
    return [box.left + ((v.x + 1) / 2) * box.width, box.top + ((1 - v.y) / 2) * box.height];
  }
  const gap = (p, ev) => { const q = toScreen(p); return Math.hypot(q[0] - ev.clientX, q[1] - ev.clientY); };
  /** The place of a loop nearest the pointer: a corner first, then the middle of a side, then any point of a side → { entry, d }. */
  function hitLoop(loop, ev) {
    let best = null;
    loop.sides.forEach((pts, side) => {
      const s = pts.map(toScreen);
      for (let i = 0; i + 1 < s.length; i++) {
        const dx = s[i + 1][0] - s[i][0], dy = s[i + 1][1] - s[i][1], l = dx * dx + dy * dy;
        const u = l ? Math.min(1, Math.max(0, ((ev.clientX - s[i][0]) * dx + (ev.clientY - s[i][1]) * dy) / l)) : 0;
        const d = Math.hypot(s[i][0] + dx * u - ev.clientX, s[i][1] + dy * u - ev.clientY);
        if (!best || d < best.d) best = { d, side, t: (i + u) / (s.length - 1) };
      }
    });
    if (!loop.round) {
      let corner = null;
      loop.sides.forEach((pts, i) => { const d = gap(pts[0], ev); if (d <= SNAP && (!corner || d < corner.gap)) corner = { gap: d, i }; });
      if (corner) return { d: Math.min(best.d, corner.gap), entry: { corner: corner.i } };
    }
    if (!loop.round && gap(pointOf(loop, { side: best.side, t: 0.5 }), ev) <= SNAP) best.t = 0.5;
    return { d: best.d, entry: { side: best.side, t: +Math.min(1, Math.max(0, best.t)).toFixed(6) } };
  }

  // ---------------------------------------------------------------- markers and lines in the view
  function draw() {
    const f = feature();
    if (!f || !host.view) { host.view?.setMatchMarks?.(OVERLAY, null); return; }
    const loops = f.sections.map((s, k) => loopOf(f, k));
    const lines = [...(f.match || []).map((l) => l.slice())];
    if (drag && lines[drag.line]) lines[drag.line][drag.k] = drag.entry;
    if (pick) { const at = pick.line ?? lines.length; lines[at] = pick.entries; }
    const segs = [], points = [], outline = [];
    lines.forEach((line, j) => {
      const color = COLORS[j % COLORS.length], pts = f.sections.map((s, k) => pointOf(loops[k], line[k]));
      pts.forEach((p) => { if (p) points.push({ p, color }); });
      const on = pts.filter((p, k) => p || f.sections[k].sketch);
      for (let k = 0; k + 1 < on.length + (f.closed ? 1 : 0); k++) { const a = on[k], b = on[(k + 1) % on.length]; if (a && b) segs.push({ a, b, color }); }
    });
    // while picking, the loop to click on is drawn
    if (pick) { const loop = loops[pick.todo[pick.at]]; for (const side of loop?.sides || []) for (let i = 0; i + 1 < side.length; i++) outline.push({ a: side[i], b: side[i + 1], color: '#495057' }); }
    host.view.setMatchMarks(OVERLAY, { segs: [...segs, ...outline], points });
  }

  // ---------------------------------------------------------------- picking and dragging
  const sayPick = () => {
    const f = feature(), k = pick.todo[pick.at];
    host.status(t('ui.design.loft.match_pick', { section: loopOf(f, k)?.name ?? k + 1, k: pick.at + 1, n: pick.todo.length }), true);
  };
  function start(line) {
    const f = feature();
    if (!f) return;
    const have = line === null ? null : f.match[line];
    const todo = f.sections.map((s, k) => k).filter((k) => f.sections[k].sketch && (!have || !pointOf(loopOf(f, k), have[k])));
    if (!todo.length) return;
    pick = { id: f.id, line, todo, at: 0, entries: f.sections.map((s, k) => (todo.includes(k) ? null : have[k])) };
    host.renderProps();
    sayPick();
  }
  function cancel() {
    pick = null;
    host.status(t('ui.design.loft.match_cancelled'));
    host.renderProps();
  }
  function take(entry) {
    pick.entries[pick.todo[pick.at]] = entry;
    pick.at++;
    if (pick.at < pick.todo.length) { draw(); sayPick(); return; }
    const done = pick, f = feature();
    pick = null;
    const n = (done.line ?? f.match?.length ?? 0) + 1;
    set(f, t('ui.design.loft.match_undo_add'), (g) => { const l = g.match ? g.match.slice() : []; l[done.line ?? l.length] = done.entries; g.match = l; });
    host.status(t('ui.design.loft.match_added', { n }));
  }

  function wire() {
    if (wired || !host.view) return;
    wired = true;
    const canvas = host.view.canvas;
    const live = () => current && feature() && host.view.overlays.has(OVERLAY);
    let down = null;
    canvas.addEventListener('pointerdown', (e) => {
      down = null;
      if (e.button !== 0 || !live()) return;
      if (pick) { down = [e.clientX, e.clientY]; return; }   // a drag still turns the view; a click picks
      const f = feature();
      let best = null;
      (f.match || []).forEach((line, j) => line.forEach((entry, k) => {
        const p = entry && pointOf(loopOf(f, k), entry);
        if (p) { const d = gap(p, e); if (d <= NEAR && (!best || d < best.d)) best = { d, line: j, k, entry }; }
      }));
      if (!best) return;
      e.stopImmediatePropagation();   // the marker is dragged; the view does not turn
      e.preventDefault();
      canvas.setPointerCapture?.(e.pointerId);
      drag = { line: best.line, k: best.k, entry: best.entry, moved: false, x: e.clientX, y: e.clientY };
    }, { capture: true });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag) return;
      e.stopImmediatePropagation();
      if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) <= 3) return;
      const loop = loopOf(feature(), drag.k);
      if (!loop) return;
      drag.moved = true;
      drag.entry = hitLoop(loop, e).entry;
      draw();
    }, { capture: true });
    canvas.addEventListener('pointerup', (e) => {
      if (drag) {
        e.stopImmediatePropagation();
        const d = drag, f = feature();
        drag = null;
        if (d.moved && f?.match?.[d.line] && JSON.stringify(f.match[d.line][d.k]) !== JSON.stringify(d.entry)) set(f, t('ui.design.loft.match_undo_move'), (g) => { g.match = g.match.map((l, j) => (j === d.line ? l.map((x, k) => (k === d.k ? d.entry : x)) : l)); });
        else draw();
        return;
      }
      if (!pick || !down || !live()) return;
      const [x, y] = down;
      down = null;
      if (Math.hypot(e.clientX - x, e.clientY - y) > 4) return;
      host.view.skipPick = true;   // this click is ours: it selects nothing
      const loop = loopOf(feature(), pick.todo[pick.at]), hit = loop && hitLoop(loop, e);
      if (!hit || hit.d > NEAR) { host.status(t('ui.design.loft.match_miss', { section: loop?.name ?? '' }), true); return; }
      take(hit.entry);
    }, { capture: true });
    // Esc leaves picking first
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !pick || !live()) return;
      e.preventDefault(); e.stopImmediatePropagation();
      cancel();
    }, { capture: true });
  }

  /** The panel's block for loft f (Exact Solids). */
  function block(f) {
    wire();
    if (pick && pick.id !== f.id) pick = null;
    current = f.id;
    const sketched = f.sections.map((s, k) => k).filter((k) => f.sections[k].sketch);
    const items = (f.match || []).map((line, j) => {
      const lost = sketched.find((k) => !pointOf(loopOf(f, k), line[k]));
      const text = lost === undefined ? t('ui.design.loft.match_item', { n: j + 1 }) : t('ui.design.loft.match_missing', { n: j + 1, section: before(f).find((g) => g.id === f.sections[lost].sketch)?.name ?? lost + 1 });
      return el('li', { dataset: { loftMatchLine: String(j + 1), lost: lost === undefined ? '' : '1' } },
        el('span', { ariaHidden: 'true', style: `display:inline-block;width:.6rem;height:.6rem;border-radius:50%;margin-right:.35rem;background:${COLORS[j % COLORS.length]}` }),
        el('span', { className: 'grow' }, text),
        lost === undefined ? null : host.btn(t('ui.design.loft.match_repick'), () => start(j), 'pc-linkbtn', { dataset: { loftMatchRepick: String(j + 1) } }),
        host.btn('×', () => { pick = null; set(f, t('ui.design.loft.match_undo_remove'), (g) => { const l = g.match.filter((_, i) => i !== j); if (l.length) g.match = l; else delete g.match; }); }, 'pc-linkbtn', { ariaLabel: t('ui.design.remove'), dataset: { loftMatchRemove: String(j + 1) } }));
    });
    queueMicrotask(draw);
    return el('div', { className: 'pc-block', dataset: { loftMatch: String(items.length), picking: pick ? '1' : '' } },
      el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('ui.design.loft.match_title')),
      items.length ? el('ul', { className: 'pc-list' }, ...items) : el('p', { className: 'pc-muted' }, t('ui.design.loft.match_none')),
      el('div', { className: 'pc-actions' }, host.btn(t('ui.design.loft.match_add'), () => start(null), pick ? 'pc-btn btn-plot btn-xs-cc is-primary' : 'pc-btn btn-line btn-xs-cc', { dataset: { loftMatchAdd: '' }, disabled: sketched.length < 2 })),
      items.length ? el('p', { className: 'pc-note' }, t('ui.design.loft.match_note')) : null);
  }

  return { block, get picking() { return !!pick; } };
}

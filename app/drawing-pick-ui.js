/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-pick-ui.js (0.16 MW.1579): taking one of several edges or points that lie over each other in a drawing view.
 * While a tool waits for a pick and more than one thing lies under the pointer, a mark says "1 of 3", Tab (Shift+Tab back)
 * steps, the status line says what the current one is and it is drawn thick in the view. Shift+L or a held click lists them
 * (clarify-pick.js, as in the 3D view). Every tool picks through `choose`, so what was stepped to is what the click takes.
 * Mounted by drawing-dims-ui.js.
 */
import * as A from './drawing-anchors.js';
import { occluder, depthPlaces, hitLength, withDepth } from './drawing-pick-stack.js';
import { pw } from './drawing-pick-words.js';
import { namer, edgeLabel } from './topo-names.js';
import { exportBodies } from './bodies.js';
import { mountClarify } from './clarify-pick.js';
import { t } from './i18n.js';

export function mountPickStack({ ctx, status, model, candidates, cutOf, usesPoints, wantNow, noteNow, viewAt, click }) {
  const st = () => ctx.drawingState;
  let held = null;   // { view, sig, key, at: [x, y] (sheet), tol (sheet mm) }
  let shown = null;  // what is under the pointer now: { map, list, x, y, note }
  let list = null;   // the list (mounted when the sheet first is)

  // ------------------------------------------------ hidden or seen
  let meshOf = null, coveredOf = new WeakMap();
  function covered(map) {
    if (meshOf?.regen !== ctx.regen) { meshOf = { regen: ctx.regen, mesh: null }; coveredOf = new WeakMap(); }
    let f = coveredOf.get(map);
    if (!f) {
      let test = null;
      f = (p) => {
        meshOf.mesh ||= exportBodies(ctx.part, ctx.regen, { hidden: false }).mesh;
        test ||= occluder(meshOf.mesh, map.basis, { cutAt: cutOf(map) });
        return test(p);
      };
      coveredOf.set(map, f);
    }
    return f;
  }

  /** The stack at a view point → the hits, front of the rule first (pickAnchors). */
  const stack = (map, uv, tol, want) => A.pickAnchors(candidates(map), uv, tol, want, covered(map));
  /** The one a pick takes: the one stepped to when it is still under the pointer, else the first. → a hit, its anchor stored */
  function choose(map, uv, tol, want) {
    const hits = stack(map, uv, tol, want);
    if (!hits.length) return null;
    let hit = hits[0];
    if (held && held.view === map.id && hits.length > 1) {
      const at = map.toSheet(...uv);
      if (Math.hypot(at[0] - held.at[0], at[1] - held.at[1]) <= held.tol) hit = hits.find((h) => h.key === held.key) || hit;
    }
    return { ...hit, stackSize: hits.length };
  }
  /** The anchor the file keeps for a chosen hit, with the depth tiebreak where one is needed. */
  const keep = (map, hit, anchor = hit.anchor) => A.stored(hit.stackSize > 1 ? withDepth(anchor, model().ix, hit, map.basis.dir) : anchor);

  // ------------------------------------------------ words
  const say = () => namer(ctx.part);
  function nameOf(anchor) {
    const s = say();
    return anchor.k === 'axis' ? s(anchor.face) : edgeLabel(s, anchor);
  }
  const whatOf = (h) => (h.type === 'axis' ? pw('drawing.pick.axis') : pw('drawing.pick.' + (h.type === 'point' ? 'point' : 'edge') + (h.hidden ? '_hidden' : '_seen')));
  const placeWord = (p) => (p.of === 1 ? pw('drawing.pick.same_depth') : p.place === 1 ? pw('drawing.pick.front') : p.place === p.of ? pw('drawing.pick.back') : pw('drawing.pick.nth', { n: p.place }));
  const lengthWord = (h) => { const len = hitLength(h); return len === null ? '' : pw('drawing.pick.length', { len: String(Number(len.toFixed(2))) }); };

  // ------------------------------------------------ on screen
  const drawn = (map, h) => ({
    line: h.type === 'point' ? null : h.pts.map((p) => map.toSheet(...p)),
    point: h.type === 'point' ? map.toSheet(...h.uv) : null,
    hidden: h.hidden,
  });
  function paint(h, mark = null) {
    const sv = ctx.sheetView;
    if (!sv || !shown) return;
    sv.setPick(h ? { ...drawn(shown.map, h), mark, at: [shown.x, shown.y] } : null);
  }
  function current() {
    if (!shown) return -1;
    return Math.max(0, shown.list.findIndex((h) => h.key === held?.key));
  }
  function show() {
    const i = current(), h = shown?.list[i];
    if (!h) return;
    paint(h, pw('drawing.pick.mark', { i: i + 1, n: shown.list.length }));
  }
  function tell() {
    const i = current(), h = shown?.list[i];
    if (!h) return;
    status(pw('drawing.pick.status', { what: whatOf(h), depth: placeWord(depthPlaces(shown.list)[i]), name: nameOf(h.anchor) }), true);
  }
  function clear() {
    if (shown) ctx.sheetView?.setPick(null);
    shown = null;
  }
  const drop = () => { clear(); held = null; };

  /** What lies under a sheet point for the tool that is on → { map, list, tol (view mm), uv } or null. */
  function under(x, y) {
    if (!model()) return null;
    const note = noteNow();
    if (note) {
      const v = viewAt(x, y), map = v && st().sheet.maps[v.view];
      if (!map || usesPoints(map)) return null;
      return { map, uv: v.at, tol: 0.6 / map.s, list: stack(map, v.at, 0.6 / map.s, ['point', 'circle', 'line']), x, y };
    }
    const q = wantNow(x, y);
    if (!q || usesPoints(q.map)) return null;
    const uv = q.map.fromSheet(x, y), tol = 2.5 / q.map.s;
    for (const want of q.wants) {
      const found = stack(q.map, uv, tol, want);
      if (found.length) return { map: q.map, uv, tol, list: found, x, y };
    }
    return null;
  }
  /** The pointer moved while a tool is on. */
  function move(x, y) {
    if (list?.isOpen()) return;
    const u = under(x, y);
    if (!u || u.list.length < 2) { drop(); return; }
    const sig = u.map.id + '#' + u.list.map((h) => h.key).sort().join('#');
    const same = held?.sig === sig;
    const at = u.map.toSheet(...u.uv);
    held = { view: u.map.id, sig, key: same ? held.key : u.list[0].key, at, tol: u.tol * u.map.s };
    shown = u;
    show();
    if (!same) tell();
  }
  /** Tab while a stack is under the pointer → true (the key is taken). */
  function key(e) {
    if (e.key !== 'Tab' || e.ctrlKey || e.metaKey || e.altKey || !st()?.tool || !shown || !held || !ctx.sheetView?.pickEl) return false;   // not drawn: the sheet was redrawn and nothing is under the pointer any more
    const n = shown.list.length, i = (current() + (e.shiftKey ? n - 1 : 1)) % n;
    held.key = shown.list[i].key;
    show(); tell();
    return true;
  }

  // ------------------------------------------------ the list (Shift+L, or a held click)
  let listed = null;
  function gather(cx, cy) {
    const u = under(...ctx.sheetView.toSheet(cx, cy));
    listed = u;
    if (!u) return [];
    shown = u;
    const places = depthPlaces(u.list);
    return u.list.map((h, i) => ({
      icon: h.type === 'point' ? 'record-circle' : h.hidden ? 'border-width' : 'slash-lg',
      label: placeWord(places[i]) + ' · ' + nameOf(h.anchor),
      detail: [whatOf(h), lengthWord(h)].filter(Boolean).join(' · '),
      hit: h, place: places[i].place,
    })).sort((a, b) => a.place - b.place);
  }
  function ensureList() {
    if (list || !ctx.sheetView) return;
    const root = ctx.sheetView.host;
    list = mountClarify({
      root, t, gather,
      isView: (tg) => !!tg.closest?.('svg.pc-sheet-svg'),
      footer: pw('drawing.pick.keys'),
      show: (item) => paint(item.hit),
      clear: () => { if (shown && held) show(); else ctx.sheetView.setPick(null); },
      pick: (item) => {
        const u = listed;
        if (!u) return;
        const at = u.map.toSheet(...u.uv);
        held = { view: u.map.id, sig: u.map.id + '#' + u.list.map((h) => h.key).sort().join('#'), key: item.hit.key, at, tol: u.tol * u.map.s };
        click(u.x, u.y);
        clear();
      },
      canUse: () => ctx.mode === 'drawing' && !!st()?.tool && !!st().sheet,
    });
  }

  return { choose, keep, move, key, clear, drop, ensureList, holding: () => !!list?.holding() };
}

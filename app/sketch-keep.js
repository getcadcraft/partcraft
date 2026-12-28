/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-keep.js — MW.1429: what happens to the view when a sketch opens (Settings › PartCraft, "When a sketch opens").
 * 'square' (the default): the view turns square to the sketch plane. 'keep': the camera is left as it is and the sketch is
 * drawn and edited in the turned view (sketch-map.js). "Square to the sketch" (sketch bar, V) turns the view square and back
 * to the kept view at any time.
 *
 *   mountSketchKeep({ ST, button, editor, settings (read when used), frame: () => the open sketch's plane, t, status })
 *     opening()   before the camera moves for a sketch: remembers the view; → true when it is to be kept
 *     closing()   the sketch closes; → true when the view must be left alone (no turn back to the standard view)
 *     map()       the editor's map while the view is kept, else null
 *     toggle()    Square to the sketch, and back
 */
import { makeMap } from './sketch-map.js';
import { toWorld } from './vec.js';

export function mountSketchKeep(ctx) {
  const { ST, button, editor, frame, t, status } = ctx;
  let kept = false;   // the camera is the model view's own and the sketch follows it
  let back = null;    // the camera to come back to
  const sync = () => { button?.setAttribute('aria-pressed', String(ST.mode === 'sketch' && !kept)); button?.classList.toggle('is-on', ST.mode === 'sketch' && !kept); };

  function opening() {
    back = ST.view.saveCam();
    kept = ctx.settings.sketchOpen === 'keep';
    if (kept) ST.view.holdParallel?.(true);   // 0.17 ORS4.33: the sketch map is a parallel one
    queueMicrotask(sync);
    return kept;
  }

  function closing() {
    const keep = ctx.settings.sketchOpen === 'keep';
    if (keep && !kept && back) { ST.view.setSketch(null); ST.view.restoreCam(back); }
    kept = false; back = null;
    ST.view.holdParallel?.(false);
    editor.map = null;
    sync();
    return keep;
  }

  function map() {
    if (!kept || ST.mode !== 'sketch') return null;
    const f = frame();
    if (!f) return null;
    return makeMap({ frame: f, ...ST.view.mapCamera(editor.canvas.getBoundingClientRect()) });
  }

  function toggle() {
    const f = frame();
    if (ST.mode !== 'sketch' || !f) return;
    if (kept) {
      back = ST.view.saveCam();
      editor.syncMap();
      // square on, at the same scale, on what was in the middle (edge-on: there is no such point; the sketch's middle)
      const m = map(), r = editor.canvas.getBoundingClientRect(), v = m.view(r.width, r.height);
      if (v.cx === undefined) { const c = editor.fitCentre(); v.cx = c[0]; v.cy = c[1]; }
      kept = false;
      editor.map = null;
      editor.view = v;
      ST.view.setSketch(f, editor.view);
      status(t('mw1429.squared'));
    } else {
      kept = true;
      ST.view.holdParallel?.(true);
      ST.view.setSketch(null);
      ST.view.restoreCam(back);
      status(t('mw1429.kept'));
    }
    editor.mapSig = '';
    editor.draw();
    sync();
  }

  button?.addEventListener('click', () => { toggle(); editor.host.refocus?.(); });

  /** F and Fit: the sketch framed, seen the way the view looks now. */
  function fit(bounds) {
    const f = frame();
    if (!bounds || !f) { ST.view.fit(); return; }
    const pts = [[bounds.x0, bounds.y0], [bounds.x1, bounds.y0], [bounds.x1, bounds.y1], [bounds.x0, bounds.y1], [0, 0]].map(([u, v]) => toWorld(f, u, v));
    ST.view.frameBox([0, 1, 2].map((k) => Math.min(...pts.map((p) => p[k]))), [0, 1, 2].map((k) => Math.max(...pts.map((p) => p[k]))), 0);
  }

  return {
    opening, closing, map, toggle, fit,
    get kept() { return kept; },
    pan: (dx, dy) => ST.view.screenPan(dx, dy),
    zoom: (k, x, y) => ST.view.screenZoom(k, x, y, editor.canvas.getBoundingClientRect()),
    turn: (dx, dy) => ST.view.screenTurn(dx, dy),
    /** After every render of the model view. */
    rendered: () => { if (kept && ST.mode === 'sketch' && editor.active) editor.cameraMoved(); },
  };
}

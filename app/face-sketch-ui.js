/* SPDX-License-Identifier: Apache-2.0 */
/**
 * face-sketch-ui.js — 0.16 MW.1017: open the sketch that made a face, from the face's right-click menu, a Shift + double-click
 * on the face, or the command "Edit the sketch of the selected face" (which face the sketch is: face-sketch.js). Model mode of
 * the Design workspace only, and never while a tool or a pick slot is waiting.
 *
 * A Shift + double-click arrives as two Shift + clicks first (they add a face to the selection, then take it off again), so
 * the selection is kept at the first press and put back before anything is done.
 */
import { sketchOfFace } from './face-sketch.js';
import { tw } from './sketch-place-words.js';   // 0.16 MW.1584

export function mountFaceSketch({ ST, WS, t, status, named, editSketch, showMarks, renderProps, edgeHover, busy, editForm }) {
  const free = () => ST.mode === 'model' && ST.ws === WS.DESIGN && !ST.pendingSketch && !!ST.regen?.mesh && !busy();
  const nameOf = (id) => ST.part.features.find((f) => f.id === id)?.name || id;
  let open = null;

  async function choose(sketches, x, y) {
    const { openMenu } = await import('/assets/js/app-workspace-popout.js');
    open?.close();
    const anchor = document.createElement('span');
    anchor.style.cssText = `position:fixed;left:${x}px;top:${y}px;width:0;height:0`;
    document.body.append(anchor);
    open = openMenu(anchor, t('app.facesketch.title'), sketches.map((id) => [t('app.facesketch.menu_named', { name: nameOf(id) }), 'bi-pencil-square', () => editSketch(id)]));
    open.ul.dataset.faceSketchMenu = '';
    open.onClose = () => anchor.remove();
  }

  /** Open the sketch of a face (a regen face record, or null when this part's faces carry no names). */
  function openFor(face, x, y) {
    const { feature, sketches } = sketchOfFace(ST.part, named() ? face : null);
    if (!feature) status(t('app.facesketch.untraceable'));
    else if (!sketches.length) status(t('app.facesketch.none', { feature: feature.name || feature.id }));
    else if (sketches.length === 1) editSketch(sketches[0]);
    else choose(sketches, x, y);
  }

  /** The entries for the face's right-click menu (none when the face has no sketch or cannot be traced). */
  function menuItems(index) {
    if (!free() || !named()) return [];
    const { sketches } = sketchOfFace(ST.part, ST.regen.faces?.[index]);
    return [...sketches.map((id) => [sketches.length === 1 ? t('app.facesketch.menu') : t('app.facesketch.menu_named', { name: nameOf(id) }), 'bi-pencil-square', () => editSketch(id)]),
      ...sketches.map((id) => [sketches.length === 1 ? tw('mw1584.face_menu') : tw('mw1584.face_menu_named', { name: nameOf(id) }), 'bi-arrows-move', () => ST.skPlace.start(id)])];   // MW.1584
  }

  /** The command: acts on the selected face (one picked, or the only one of a Shift + click selection). */
  function command() {
    if (!free()) return;
    const face = ST.pick?.kind === 'face' ? ST.pick : ST.multi.length === 1 && ST.multi[0].kind === 'face' ? ST.multi[0] : null;
    if (!face) { status(t('app.facesketch.pick')); return; }
    const box = ST.view.canvas.getBoundingClientRect();
    openFor(named() ? ST.regen.faces?.[face.face] : null, box.left + box.width / 2, box.top + box.height / 3);
  }

  /** 0.16 MW.1584, the command Move sketch: the selected sketch, else the sketch of the selected face. */
  async function moveCommand() {
    if (ST.mode !== 'model' || ST.ws !== WS.DESIGN) return;
    const sel = ST.sel?.kind === 'feature' && ST.part.features.find((f) => f.id === ST.sel.id);
    if (sel?.type === 'sketch') { ST.skPlace.start(sel.id); return; }
    const face = ST.pick?.kind === 'face' ? ST.pick : null;
    const { sketches } = face && named() ? sketchOfFace(ST.part, ST.regen?.faces?.[face.face]) : { sketches: [] };
    if (sketches.length) ST.skPlace.start(sketches[0]); else status(tw('mw1584.pick'));
  }

  function highlight() {
    const p = ST.pick;
    ST.view.setHighlight(!p ? null : p.kind === 'edge' && p.edge !== undefined ? edgeHover({ kind: 'edge', edge: p.edge, a: p.a, b: p.b }) : p.tris ? { tris: p.tris } : null);
  }

  const cv = ST.view?.canvas;
  if (cv) {
    let kept = null, last = null;
    // capture phase: before the view's own pointerup turns the first click into a pick
    cv.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const again = last && e.timeStamp - last.at < 700 && Math.hypot(e.clientX - last.x, e.clientY - last.y) <= 6;
      if (!again) kept = e.shiftKey && free() ? { pick: ST.pick, multi: ST.multi.slice() } : null;
      last = { at: e.timeStamp, x: e.clientX, y: e.clientY };
    }, true);
    cv.addEventListener('dblclick', (e) => {
      // 0.16 MW.1106: a plain double-click on a face a Form made opens that Form again (every other face does what it did)
      if (!e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && e.button === 0 && editForm && free() && !ST.placing?.active && !ST.measure?.active) {
        const h = ST.view.pickAt(e.clientX, e.clientY, { planes: false });
        const feature = h?.kind === 'face' && h.face !== undefined && named() ? sketchOfFace(ST.part, ST.regen.faces?.[h.face]).feature : null;
        if (feature?.type === 'form') { e.preventDefault(); editForm(feature.id); }
        return;
      }
      if (!e.shiftKey || e.button !== 0 || e.ctrlKey || e.metaKey || !free()) return;
      const h = ST.view.pickAt(e.clientX, e.clientY, { planes: false });
      if (h?.kind !== 'face') return;
      if (kept) { ST.pick = kept.pick; ST.multi = kept.multi.slice(); kept = null; showMarks(); highlight(); renderProps(); }
      openFor(named() && h.face !== undefined ? ST.regen.faces?.[h.face] : null, e.clientX, e.clientY);
    });
  }
  return { menuItems, moveCommand, command };
}

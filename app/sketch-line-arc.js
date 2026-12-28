/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-line-arc.js — a tangent arc from inside the Line tool (0.14 MW.465). sketchview.js (the editor `ed`) hands the Line tool's
 * pointer events here: press on the chain's last point and drag to draw an arc tangent to the segment before it, or press G and click.
 * The arc is solved by arcs.js 'CON' (the function the Tangent arc tool calls); nothing is solved here. Keys: A and L already pick the
 * Arc and Line tools in a sketch, so this uses G (toggles an arc for the next segment) instead. No DOM beyond the editor's own methods.
 */
import * as Arcs from './arcs/arcs.js';
import * as S from './sketch.js';
import { tangentFrom, startOnCurve, aim, startPick } from './sketch-coords.js';
import { addSolvedArc } from './sketch-arcs.js';
import { t } from './i18n.js';

const SNAP = 10, DRAG = 5;   // px, × the finger's reach: how near the last point to press, and how far to drag before it is an arc
export const KEY = 'g';

/** What the next arc starts from: the end of the chain's last segment, or (MW.1764) the chain's first point when it was put along
 *  a curve; else null. */
export function startOf(ed) {
  const st = ed.step;
  if (ed.tool !== 'line' || !st?.a || (st.a.ref && !S.byId(ed.sk, st.a.ref))) return null;
  if (st.exclude) return st.a.ref ? tangentFrom(ed.sk, st.a.ref) : null;
  // the first point of a chain: a curve's end, or along a curve
  return (st.a.ref && tangentFrom(ed.sk, st.a.ref)) || startOnCurve(ed.sk, st.a);
}

/** A chain whose last segment was undone away goes back to the point before it (the step remembers it). */
export function heal(ed) {
  let st = ed.step;
  if (ed.tool !== 'line' || !st) return;
  while (st && st.a?.ref && !S.byId(ed.sk, st.a.ref)) st = st.back || null;
  if (st !== ed.step) ed.step = st;
}

/** Pointer down in the Line tool: true when it began an arc drag (at the last point). */
export function down(ed, e, x, y) {
  const from = startOf(ed);
  if (!from || e.button !== 0) return false;
  const [px, py] = ed.toScreen([from.x, from.y]);
  if (Math.hypot(px - x, py - y) > SNAP * ed.reach) return false;
  ed.lineArc = { id: e.pointerId, at: [x, y], moved: false };
  return true;
}

const resultAt = (ed, cur) => { const from = startOf(ed); if (!from) return null; try { return Arcs.drag('CON', [], { x: cur[0], y: cur[1] }, { from: aim(from, cur) }); } catch { return null; } };

/** Pointer move: true while the arc drag is on (the preview follows; the viewer's own pan does not start). */
export function move(ed, x, y) {
  const d = ed.lineArc;
  if (!d) return false;
  if (!d.moved && Math.hypot(x - d.at[0], y - d.at[1]) > DRAG * ed.reach) { d.moved = true; ed.cancelLongPress(); }
  ed.cursor = ed.toSketch(x, y); ed.snapAt = null;
  ed.draw();
  return d.moved;
}

/** Place the arc ending at the snap `sn` (a click after G, or the end of a drag). True when it was placed. */
export function place(ed, sn) {
  const start = startOf(ed);
  if (!start) return false;
  const from = aim(start, sn.xy), res = Arcs.solve('CON', [{ x: sn.xy[0], y: sn.xy[1] }], { from });
  if (!res.arc) { ed.host.status(t('ui.sketch.arc.err.' + res.error)); return false; }
  const picks = [startPick(from), { xy: sn.xy, ref: sn.ref, on: sn.on }];
  const back = ed.step;
  let made = null;
  ed.host.commit(t('ui.sketch.op.tarc'), (sk) => { made = addSolvedArc(sk, res.arc, picks, { auto: ed.autoRelations, tangentTo: from.entity }); });
  // an arc is kept going counter-clockwise, so a clockwise one starts at its far end: the chain goes on from the end that is not `from`
  const newEnd = made && Math.hypot(...S.pointXY(ed.sk, made.e).map((v, i) => v - [from.x, from.y][i])) > Math.hypot(...S.pointXY(ed.sk, made.s).map((v, i) => v - [from.x, from.y][i])) ? made.e : made?.s;
  if (made) ed.step = { a: { xy: S.pointXY(ed.sk, newEnd), ref: newEnd }, exclude: new Set([made.id, made.e, made.c, made.s]), back };
  ed.hideInput?.();
  ed.host.status(made?.failed || t('ui.sketch.linearc.done'));
  ed.draw();
  return !!made;
}

/** Pointer up: true when the press was an arc drag (placed, or dropped); false lets the normal click run. */
export function up(ed, x, y) {
  const d = ed.lineArc;
  if (!d) return false;
  ed.lineArc = null;
  if (!d.moved) return false;
  ed.downAt = null;
  ed.cursor = ed.toSketch(x, y);
  place(ed, ed.snap(x, y, ed.step?.exclude));
  return true;
}

/** Esc while dragging: only the arc is dropped. True when there was one. */
export function cancel(ed) {
  if (!ed.lineArc) return false;
  ed.lineArc = null; ed.downAt = null;
  return true;
}

/** G with the Line tool's last point: the next segment is an arc (again: a line). True when the key was used. */
export function toggle(ed) {
  if (!startOf(ed)) return false;
  ed.step.arc = !ed.step.arc;
  ed.host.status(t(ed.step.arc ? 'ui.sketch.linearc.next_arc' : 'ui.sketch.linearc.next_line'));
  ed.draw();
  return true;
}

/** The arc to show (dragged, or the next click's) for the Line tool's preview: { arc } | null. */
export function pending(ed, cur) {
  if (ed.tool !== 'line' || !ed.step) return null;
  if (!(ed.step.arc || ed.lineArc?.moved)) return null;
  return resultAt(ed, cur);
}

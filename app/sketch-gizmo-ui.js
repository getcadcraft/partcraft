/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-gizmo-ui.js — the drag handles of the sketch tools Move, Copy and Rotate on the canvas (MW.1120). sketchview.js (the
 * editor `ed`) hands the pointer and the keys here; the geometry is sketch-gizmo.js, the change is sketch-edit.js transform
 * (the same call the two-point way and the typed amounts make: one undo step, the same words, the same selection after).
 * The handles are a pointer way of the typed `@dx, dy` and the typed angle. A press that does not move past the click tolerance
 * is no drag: it is the first click of the two-point way. Nothing in the sketch changes until the handle is let go.
 */
import * as S from './sketch.js';
import * as ED from './sketch-edit.js';
import * as G from './sketch-gizmo.js';
import * as PU from './part-units.js';
import { listParts, says, active as commaRule } from './decimal-comma.js';   // MW.1746
import { fmt } from './vec.js';
import { t } from './i18n.js';

const TOL = 4;     // pixels a press must move to be a drag, not a click
const REACH = 7;   // pixels around a handle that count as on it
const KINDS = { emove: ['pivot', 'free', 'x', 'y', 'ring'], ecopy: ['pivot', 'free', 'x', 'y', 'ring'], erotate: ['pivot', 'ring'] };

/** Are the handles shown now: the three tools, something selected, and (Move, Copy) no point clicked yet. */
export function active(ed) {
  return !!KINDS[ed.tool] && ed.toolSel?.length > 0 && !(ed.tool !== 'erotate' && ed.step?.pts?.length);
}

/** The pivot: where it was dragged to for this use of the tool, else the middle of the selection. */
export function pivotOf(ed) {
  const key = ed.toolSel.join(',');
  if (ed.gzPivot && ed.gzPivot.key === key) return ed.gzPivot.xy;
  return G.selMiddle(ed.sk, ed.toolSel) || [0, 0];
}

const lenText = (v) => PU.label(v) ?? fmt(v, 4);
const angText = (a) => fmt(a, 4) + '°';

/** The tag text of the drag now. */
function tagOf(g) {
  if (g.part === 'pivot') return fmt(g.pivotNow[0], 4) + ', ' + fmt(g.pivotNow[1], 4);
  if (g.part === 'ring') return angText(g.ang);
  if (g.part === 'x') return lenText(g.delta[0]);
  if (g.part === 'y') return lenText(g.delta[1]);
  return lenText(g.delta[0]) + ', ' + lenText(g.delta[1]);
}

export function draw(ed, ctx, T) {
  let g = ed.gz;
  if (g?.typing && !ed.inputCb && !g.keep) { ed.gz = g = null; }
  if (!active(ed)) return;
  const s = ed.view.s, pv = g?.part === 'pivot' && g.moved ? g.pivotNow : pivotOf(ed);
  const P = G.gizmoParts(pv, s), at = ed.toScreen(pv);
  ctx.save();
  ctx.setLineDash([]);
  // the selection drawn moved or turned, from the sketch's own outlines (nothing in the sketch has changed yet)
  if (g && g.part !== 'pivot' && (g.moved || g.typing) && (g.delta || g.ang !== undefined)) {
    ctx.save();
    if (g.part === 'ring') { const c = ed.toScreen(g.pivot); ctx.translate(c[0], c[1]); ctx.rotate(-g.ang * Math.PI / 180); ctx.translate(-c[0], -c[1]); }
    else ctx.translate(g.delta[0] * s, -g.delta[1] * s);
    for (const id of ed.toolSel) { const e = S.byId(ed.sk, id); if (e) ed.outline(ctx, e, T.hover); }
    ctx.restore();
  }
  const show = KINDS[ed.tool], hot = g?.part;
  const col = (k) => (k === hot ? T.hover : T.sel);
  ctx.lineWidth = 2; ctx.lineCap = 'round';
  if (show.includes('ring')) { ctx.strokeStyle = col('ring'); ctx.beginPath(); ctx.arc(at[0], at[1], G.PX.ring, 0, Math.PI * 2); ctx.stroke(); }
  for (const k of ['x', 'y']) {
    if (!show.includes(k)) continue;
    const [dx, dy] = k === 'x' ? [1, 0] : [0, -1], h = G.PX.head, a = G.PX.arrow;
    ctx.strokeStyle = ctx.fillStyle = col(k);
    ctx.beginPath(); ctx.moveTo(at[0], at[1]); ctx.lineTo(at[0] + dx * a, at[1] + dy * a); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(at[0] + dx * a, at[1] + dy * a);
    ctx.lineTo(at[0] + dx * (a - h * 1.6) - dy * h * 0.6, at[1] + dy * (a - h * 1.6) + dx * h * 0.6);
    ctx.lineTo(at[0] + dx * (a - h * 1.6) + dy * h * 0.6, at[1] + dy * (a - h * 1.6) - dx * h * 0.6);
    ctx.closePath(); ctx.fill();
  }
  if (show.includes('free')) {
    const k = G.PX.squareAt, q = G.PX.square;
    ctx.strokeStyle = col('free'); ctx.fillStyle = ctx.strokeStyle; ctx.globalAlpha = 0.25;
    ctx.fillRect(at[0] + k - q, at[1] - k - q, 2 * q, 2 * q); ctx.globalAlpha = 1;
    ctx.strokeRect(at[0] + k - q, at[1] - k - q, 2 * q, 2 * q);
  }
  ctx.fillStyle = col('pivot'); ctx.strokeStyle = T.paper; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(at[0], at[1], G.PX.dot, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  if (g && (g.moved || g.typing) && (g.part === 'pivot' || g.delta || g.ang !== undefined)) ed.tag(ctx, T, g.part === 'ring' || g.part === 'pivot' ? at : ed.toScreen([pv[0] + (g.delta?.[0] ?? 0), pv[1] + (g.delta?.[1] ?? 0)]), tagOf(g));
  ctx.restore();
}

/** A press: on a handle it is noted (the click path goes on; a drag past the tolerance takes over in move()). */
export function down(ed, x, y) {
  ed.gz = null; ed.gzIgnoreUp = false;
  if (!active(ed)) return;
  const pv = pivotOf(ed), s = ed.view.s;
  const part = G.hitGizmo(G.gizmoParts(pv, s), ed.toSketch(x, y), REACH * (ed.reach || 1) / s, KINDS[ed.tool]);
  if (!part) return;
  ed.gz = { part, start: [x, y], from: ed.toSketch(x, y), pivot: pv, prevPivot: ed.gzPivot || null, held: true, moved: false, own: G.ownIds(ed.sk, ed.toolSel), ids: [...ed.toolSel], copy: ed.tool === 'ecopy', tool: ed.tool };
}

/** The pointer moved with a handle held: true once it is a drag (the normal move is skipped). */
export function move(ed, x, y, e) {
  const g = ed.gz;
  if (!g || g.typing || !g.held) return !!g?.typing;
  if (!g.moved) {
    if (Math.hypot(x - g.start[0], y - g.start[1]) < TOL) return false;
    g.moved = true; ed.downAt = null; ed.cancelLongPress(); ed.snapAt = null;
  }
  const cur = ed.toSketch(x, y);
  if (g.part === 'pivot') {
    const sn = ed.snap(x, y, new Set());
    g.pivotNow = sn.xy;
    ed.gzPivot = { xy: sn.xy, key: ed.toolSel.join(',') };
  } else if (g.part === 'ring') {
    g.ang = G.dragTurn(g.pivot, g.from, cur, { free: !!e.shiftKey, prev: g.ang ?? null });
  } else {
    let d = G.dragMove(g.part, g.from, cur);
    const sn = ed.snap(x, y, g.own);
    if (sn.ref || sn.grid) d = G.snapDelta(g.part, g.pivot, sn.xy);
    g.delta = d;
  }
  ed.draw();
  return true;
}

/** The change a handle (dragged or typed) makes: one undo step through the same transform the typed amounts use. */
function commit(ed, g, { move, rotate }) {
  const ids = g.ids, copy = g.copy;
  const op = rotate !== undefined ? { rotate, about: g.pivot, copy } : { move, copy };
  const words = () => {
    if (rotate !== undefined) return t(copy ? 'ui.sketch.gizmo.copied_turn' : 'ui.sketch.gizmo.turned', { v: fmt(rotate, 6) });
    if (g.part === 'x' || g.part === 'y') return t(copy ? 'ui.sketch.gizmo.copied_along' : 'ui.sketch.gizmo.moved_along', { v: lenText(g.part === 'x' ? move[0] : move[1]), axis: g.part.toUpperCase() });
    return t(copy ? 'ui.sketch.edit.done_copy' : 'ui.sketch.edit.done_move', { dx: fmt(move[0], 6), dy: fmt(move[1], 6) });
  };
  const label = t(rotate !== undefined ? 'ui.sketch.op.rotate' : copy ? 'ui.sketch.op.copy' : 'ui.sketch.op.move');
  const r = ed.runTool(label, (sk) => ED.transform(sk, ids, op), words);
  if (r) { ed.setTool('select'); ed.sel = new Set(copy ? r.made : ids.filter((id) => S.byId(ed.sk, id))); ed.host.changed(); }
  ed.draw();
}

/** The handle is let go. True when this release was the handle's (a plain click returns false and goes on as the first click). */
export function up(ed) {
  const g = ed.gz;
  if (!g) { if (ed.gzIgnoreUp) { ed.gzIgnoreUp = false; ed.downAt = null; return true; } return false; }
  g.held = false;
  if (g.typing) { ed.downAt = null; return true; }
  ed.gz = null;
  if (!g.moved) return false;
  ed.downAt = null;
  if (g.part === 'pivot') { ed.draw(); return true; }
  if (g.part === 'ring') { if (g.ang) commit(ed, g, { rotate: g.ang }); else { ed.host.status(t('ui.sketch.gizmo.no_change')); ed.draw(); } }
  else if (g.delta && (g.delta[0] || g.delta[1])) commit(ed, g, { move: g.delta });
  else { ed.host.status(t('ui.sketch.gizmo.no_change')); ed.draw(); }
  return true;
}

/** Esc: a handle held (or waiting for a typed number) is put back; the tool stays. True when there was one. */
export function cancel(ed) {
  const g = ed.gz;
  if (!g) return false;
  ed.gz = null; ed.downAt = null;
  if (g.part === 'pivot') ed.gzPivot = g.prevPivot;
  ed.gzIgnoreUp = g.held;
  ed.host.status(t('ui.sketch.gizmo.put_back'));
  return true;
}

/** A number typed while a handle is held (or just after it was pressed): the distance along it, the turn, or "dx, dy". True when taken. */
export function typedKey(ed, e) {
  const g = ed.gz;
  const k = e.key;
  if (!g || g.part === 'pivot' || ed.inputCb || !(/^[0-9.\-(]$/.test(k) || (k === ',' && commaRule()))) return false;
  g.typing = true; ed.downAt = null; ed.cancelLongPress();
  const at = ed.toScreen(g.part === 'ring' ? g.pivot : [g.pivot[0] + (g.delta?.[0] ?? 0), g.pivot[1] + (g.delta?.[1] ?? 0)]);
  const finish = (op) => { const gg = ed.gz; ed.gz = null; if (gg?.held) ed.gzIgnoreUp = true; ed.downAt = null; commit(ed, g, op); };
  const kind = g.part === 'ring' ? 'angle' : g.part === 'free' ? 'plain' : 'length';
  const label = g.part === 'ring' ? t('ui.sketch.gizmo.type_angle') : g.part === 'free' ? says(t('ui.sketch.gizmo.type_xy')) : t('ui.sketch.gizmo.type_dist');
  const cb = (v) => {
    if (g.part === 'ring') finish({ rotate: v });
    else if (g.part === 'x') finish({ move: [v, 0] });
    else if (g.part === 'y') finish({ move: [0, v] });
    else { ed.host.status(says(t('ui.sketch.gizmo.type_xy_two'))); g.typing = true; ed.askValue(at, 0, label, cb, v + (commaRule() ? '; ' : ', '), 'plain'); ed.inputRaw = raw; }
  };
  const raw = (txt) => {
    const n = listParts(txt).filter(Boolean);
    if (n.length !== 2) return false;
    const a = PU.read(n[0], 'length'), b = PU.read(n[1], 'length');
    if (!a.ok || !b.ok) return false;
    finish({ move: [a.value, b.value] });
    return true;
  };
  ed.askValue(at, 0, label, cb, k, kind);
  if (g.part === 'free') ed.inputRaw = raw;
  // the box closed without Enter (Esc, or the focus left): the handle's drag is put back
  const watch = setInterval(() => { if (ed.inputCb) return; clearInterval(watch); if (ed.gz === g) { ed.gz = null; ed.gzIgnoreUp = g.held; ed.draw(); } }, 120);
  return true;
}

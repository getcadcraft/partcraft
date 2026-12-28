/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-padlock-ui.js (MW.1544): the padlocks and light size labels on the sketch canvas (Select tool). Drawn on the screen only.
 *   draw(view, ctx, T, dimGeometry)   after the dimensions: fills view.padBoxes
 *   hit(view, x, y)                   the padlock or light number under the pointer, or null (a point or curve right under wins)
 *   press(view, box)                  what a click on it does
 */
import * as S from './sketch.js';
import * as PL from './sketch-padlock.js';
import { toggleDriven } from './sketch-entry-ui.js';
import { t } from './i18n.js';

const LOCK_W = 17;
const UNDER = 3;   // px: an entity this close to the click takes it

export function draw(view, ctx, T, dimGeometry) {
  view.padBoxes = [];
  if (view.tool !== 'select' || !view.sel.size || view.drag?.kind === 'bend') return;
  const sk = view.sk;
  for (const c of PL.padDims(sk, view.sel)) {
    const b = view.dimBoxes.find((q) => q.id === c.id);
    if (!b) continue;
    lock(view, ctx, T, b.x + b.w + 1, b.y + (b.h - 19), !c.driven, { kind: 'lock', id: c.id, driven: !!c.driven });
  }
  if (view.inputCb) return;   // a value being typed: nothing new is offered over its box
  const sizes = PL.shownSizes(sk, view.sel);
  const shapes = sizes.length ? [...view.sel].map((id) => S.byId(sk, id)).filter((e) => e && e.type !== 'point') : [];
  for (const size of sizes) {
    const g = dimGeometry(sk, { id: '', ...size });
    if (!g || !g.at) continue;
    let [x, y] = view.toScreen(g.at);
    ctx.font = '600 13px ' + T.font;
    const w = ctx.measureText(g.text).width + 8;
    // moved away from the picked curves until neither the number nor the padlock lies on one
    const pts = onScreen(view, shapes);
    const covers = () => pts.some(([px, py]) => px >= x - w / 2 - 3 && px <= x + w / 2 + LOCK_W + 3 && py >= y - 13 && py <= y + 12)
      || view.glyphBoxes.some((b) => b.x < x + w / 2 + LOCK_W && b.x + b.w > x - w / 2 && b.y < y + 9 && b.y + b.h > y - 10);   // nor on a relation mark
    if (covers()) {
      const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length, my = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      const d = Math.hypot(x - mx, y - my), ux = d > 1 ? (x - mx) / d : 0, uy = d > 1 ? (y - my) / d : -1;
      for (let i = 0; i < 40 && covers(); i++) { x += ux * 4; y += uy * 4; }
    }
    const taken = [...view.dimBoxes, ...view.padBoxes];
    for (let i = 0; i < 8 && taken.some((b) => b.x < x + w / 2 + LOCK_W && b.x + b.w > x - w / 2 && b.y < y + 9 && b.y + b.h > y - 10); i++) y -= 20;
    const box = { kind: 'size', size, text: g.text, x: x - w / 2, y: y - 10, w, h: 19 };
    ctx.save();
    ctx.fillStyle = T.paper; ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.globalAlpha = 0.75; ctx.strokeStyle = T.dim; ctx.lineWidth = 1; ctx.setLineDash([3, 2]); ctx.strokeRect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1);
    ctx.fillStyle = T.dim; ctx.fillText(g.text, x - (w - 8) / 2, y + 4.5);
    ctx.restore();
    view.padBoxes.push(box);
    lock(view, ctx, T, box.x + box.w + 1, box.y, false, { kind: 'open', size });
  }
}

/** Points along the curves as drawn, about 4 px apart. */
function onScreen(view, shapes) {
  const out = [];
  for (const e of shapes) {
    const run = view.samples(view.sk, e).map((p) => view.toScreen(p));
    for (let i = 0; i + 1 < run.length; i++) {
      const [ax, ay] = run[i], [bx, by] = run[i + 1];
      const n = Math.min(500, Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 4)));
      for (let k = 0; k <= n; k++) out.push([ax + (bx - ax) * k / n, ay + (by - ay) * k / n]);
    }
  }
  return out;
}

/** A padlock in a 17 × 19 box at (x, y): closed = both legs of the shackle in the body; open = the shackle lifted, one leg out. */
function lock(view, ctx, T, x, y, closed, box) {
  view.padBoxes.push({ ...box, closed, x, y, w: LOCK_W, h: 19 });
  ctx.save();
  ctx.setLineDash([]);
  ctx.fillStyle = T.paper; ctx.fillRect(x, y, LOCK_W, 19);
  ctx.strokeStyle = T.dim; ctx.fillStyle = T.dim; ctx.lineWidth = 1.5;
  const cx = x + LOCK_W / 2, lift = closed ? 0 : 3;
  ctx.beginPath();
  ctx.moveTo(cx - 3.5, y + 9 - lift);
  ctx.lineTo(cx - 3.5, y + 6.5 - lift);
  ctx.arc(cx, y + 6.5 - lift, 3.5, Math.PI, 0, false);
  ctx.lineTo(cx + 3.5, y + (closed ? 9 : 4.5));
  ctx.stroke();
  if (closed) ctx.fillRect(cx - 5.5, y + 9, 11, 8);
  else ctx.strokeRect(cx - 5, y + 9.5, 10, 7);
  ctx.restore();
}

export function hit(view, x, y) {
  if (view.tool !== 'select' || !view.padBoxes?.length) return null;
  const F = view.selFilter?.isOn() ? view.selFilter : null;
  if (F && (F.has('points') || F.has('edges')) && !F.has('relations') && !F.has('sketch')) return null;
  const m = view.reach > 1 ? 7 : 0;   // a finger is wider than the padlock
  const b = view.padBoxes.find((q) => x >= q.x && x <= q.x + q.w && y >= q.y - m && y <= q.y + q.h + m)
    || (m ? view.padBoxes.find((q) => x >= q.x - m && x <= q.x + q.w + m && y >= q.y - m && y <= q.y + q.h + m) : null);
  if (!b) return null;
  const under = view.hitAt(x, y, { labels: false });
  if (under && under.d !== undefined && under.d <= UNDER) return null;
  return b;
}

export async function press(view, box) {
  const host = view.host;
  if (box.kind === 'open') {
    let made = null, ran = false;
    try {
      host.commit(t('app.sketch.padlock.undo_lock'), (sk) => { ran = true; made = PL.lockSize(sk, box.size); if (!made) throw new Error(t('app.sketch.padlock.fixed')); });
      if (ran) host.status(t('app.sketch.padlock.locked'));
    } catch (err) { host.status(err.message); }
  } else if (box.kind === 'size') {
    // what the panel's button does: the dimension, then its value box
    const { type, refs } = box.size;
    const n = view.sk.constraints.length;
    view.addRelation(type, [...refs]);
    const c = view.sk.constraints[n];
    host.changed(); view.draw();
    if (c && c.type === type) view.editDimension(c.id);
    return;
  } else if (box.driven) {
    toggleDriven(view, box.id);
  } else {
    const c = view.sk.constraints.find((k) => k.id === box.id);
    if (!c) return;
    const why = host.equationOn?.(c.id) ? 'formula' : c.tol ? 'tolerance' : c.type === 'offset' ? 'offset' : null;
    // i18n-keys: app.sketch.padlock.ask.formula app.sketch.padlock.ask.tolerance app.sketch.padlock.ask.offset
    if (why && !(await host.askUnlock?.(t('app.sketch.padlock.ask.' + why)))) return;
    if (!view.sk.constraints.some((k) => k.id === box.id)) return;
    try {
      host.commit(t('app.sketch.padlock.undo_unlock'), (sk) => { S.removeConstraints(sk, [box.id]); });
      view.sel.delete(box.id);
      host.status(t('app.sketch.padlock.freed'));
    } catch (err) { host.status(err.message); }
  }
  host.changed(); view.draw();
}

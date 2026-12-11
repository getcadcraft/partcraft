/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-blend-ui.js — the Blend curve sketch tool (0.14 MW.421). sketchview.js (the editor `ed`) hands the clicks here while the
 * tool is on: click near an end of one curve, then near an end of another. The tool card sets the continuity at each end (G1 to
 * G4) and the bulge. The curve is made by sketch-blend.js and stays tied to both ends. One blend is one undo step.
 */
import * as S from './sketch.js';
import * as BL from './sketch-blend.js';
import { t } from './i18n.js';
import { el } from './ui-util.js';

const state = (ed) => ed.blend || (ed.blend = { ca: 'G2', cb: 'G2', bulge: 1, card: null });

/** The curve under a click and the end of it nearest the click: { id, end: 's' | 'e', xy } or null. */
function pickEnd(ed, x, y) {
  const h = ed.hitAt(x, y, { labels: false, points: false }), e = h && S.byId(ed.sk, h.id);
  if (!e) return { why: 'none' };
  if (!BL.blendable(e)) return { why: 'kind' };
  const [s, f] = S.endsOf(e).map((p) => S.pointXY(ed.sk, p));
  const d = (q) => { const [px, py] = ed.toScreen(q); return Math.hypot(px - x, py - y); };
  const end = d(s) <= d(f) ? 's' : 'e';
  return { id: e.id, end, xy: end === 's' ? s : f };
}

export function click(ed, x, y) {
  const st = state(ed), first = ed.step?.blend;
  const p = pickEnd(ed, x, y);
  if (p.why) { ed.host.status(t(p.why === 'kind' ? 'model.sketch_blend.kind' : first ? 'ui.sketch.blend.second' : 'ui.sketch.blend.first')); return; }
  if (!first) { ed.step = { blend: p }; ed.host.status(t('ui.sketch.blend.second')); ed.draw(); return; }
  if (first.id === p.id) { ed.host.status(t('model.sketch_blend.same_curve')); return; }
  ed.step = null;
  const bulge = st.bulge;
  ed.runTool(t('ui.sketch.op.blend'), (sk) => BL.addBlend(sk, { id: first.id, end: first.end }, { id: p.id, end: p.end }, { ca: st.ca, cb: st.cb, bulge: [bulge, bulge] }),
    (r) => t('ui.sketch.blend.done', { a: r.report.start.cls, b: r.report.end.cls, deg: r.deg }));
  ed.draw();
}

/** The first end picked, marked while the tool waits for the second. */
export function preview(ed, ctx, T) {
  const first = ed.step?.blend;
  const mark = (xy, color) => { const [x, y] = ed.toScreen(xy); ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.strokeRect(x - 6, y - 6, 12, 12); };
  if (first) { const e = S.byId(ed.sk, first.id); if (e) ed.outline(ctx, e, T.hover); mark(first.xy, T.sel); }
  const h = ed.hover && S.byId(ed.sk, ed.hover.id);
  if (h && BL.blendable(h) && ed.cursor) {
    const [s, f] = S.endsOf(h).map((p) => S.pointXY(ed.sk, p)), c = ed.toScreen(ed.cursor);
    const d = (q) => { const [px, py] = ed.toScreen(q); return Math.hypot(px - c[0], py - c[1]); };
    mark(d(s) <= d(f) ? s : f, T.hover);
  }
}

function build(ed) {
  const st = state(ed);
  const level = (key, label) => {
    const sel = el('select', { className: 'pc-select', id: 'pc-blend-' + key, dataset: { blendLevel: key } }, ...BL.LEVELS.map((g) => el('option', { value: g }, g)));
    sel.value = st[key];
    sel.addEventListener('change', () => { st[key] = sel.value; sync(ed); });
    sel.addEventListener('pointerup', () => sel.blur());
    return el('div', { className: 'pc-blend-row' }, el('label', { htmlFor: sel.id }, label), sel);
  };
  const range = el('input', { type: 'range', min: BL.BLEND_HI_BULGE.min, max: BL.BLEND_HI_BULGE.max, step: 0.05, id: 'pc-blend-bulge', dataset: { blendBulge: '' } });
  range.value = String(st.bulge);
  range.addEventListener('input', () => { st.bulge = Number(range.value); sync(ed); });
  range.addEventListener('pointerup', () => range.blur());
  const val = el('span', { dataset: { blendBulgeValue: '' } });
  const node = el('div', { className: 'pc-blend', role: 'group', dataset: { blendCard: '' } },
    level('ca', t('ui.sketch.blend.end1')), level('cb', t('ui.sketch.blend.end2')),
    el('div', { className: 'pc-blend-row' }, el('label', { htmlFor: range.id }, t('ui.sketch.blend.bulge')), val), range,
    el('p', { className: 'pc-blend-note' }, t('ui.sketch.blend.note', { lo: BL.BLEND_HI_BULGE.min, hi: BL.BLEND_HI_BULGE.max })));
  node.setAttribute('aria-label', t('ui.sketch.blend.title'));
  ed.canvas.parentElement.append(node);
  return { node, val };
}

/** Show the card while the tool is on. Called from draw(). */
export function sync(ed) {
  const on = ed.active && ed.tool === 'blend';
  if (!on && !ed.blend?.card) return;
  const st = state(ed), c = st.card || (st.card = build(ed));
  c.node.hidden = !on;
  if (on) c.val.textContent = st.bulge.toFixed(2);
}

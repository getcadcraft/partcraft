/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-block-ui.js — the Blocks card of the sketch editor (0.14 MW.334). sketchview.js (the editor `ed`) draws the instances and hands
 * the clicks here while the Insert block tool (`ed.tool === 'block'`) is on. The card has: Make block from the selection (a name and a base
 * point), the list of the part's blocks (picture, name, how many instances), and per block Insert, Edit, Rename, Delete, Save.
 * Edit block opens the definition alone (the part's own sketches are set aside until Finish or Cancel); Finish writes it back to every sketch.
 * The part's list and its sketches come from the host: blocks(), sketches(), blockEdit(), finishBlock(). Geometry: sketch-block.js.
 */
import * as S from './sketch.js';
import * as BL from './sketch-block.js';
import * as TX from './sketch-text.js';   // 0.15 MW.713
import { t } from './i18n.js';
import { el } from './ui-util.js';

const state = (ed) => ed.blockUi || (ed.blockUi = { card: null, id: null, angle: 0, scale: 1, open: false });

/** The curves of a sketch-like object `all` (entities of copies) as one path per curve, in screen coordinates through `toScreen`. */
function path(ed, ctx, all, e, toScreen, k) {
  ctx.beginPath();
  if (e.type === 'line') { ctx.moveTo(...toScreen(S.pointXY(all, e.p1))); ctx.lineTo(...toScreen(S.pointXY(all, e.p2))); }
  else if (e.type === 'circle') { if (ed) ed.arcPath(ctx, S.pointXY(all, e.c), e.r); else { const c = toScreen(S.pointXY(all, e.c)); ctx.arc(c[0], c[1], e.r * k, 0, Math.PI * 2); } }   // no editor: a card's small picture
  else if (e.type === 'arc') { const { c, r, a0, sweep } = S.arcAngles(all, e); if (ed) ed.arcPath(ctx, c, r, a0, a0 + sweep); else { const cs = toScreen(c); ctx.arc(cs[0], cs[1], r * k, -a0, -(a0 + sweep), true); } }
  else if (e.type === 'spline') { try { S.tessSpline(all, e, 24).forEach((q, i) => { if (i) ctx.lineTo(...toScreen(q)); else ctx.moveTo(...toScreen(q)); }); } catch { /* points on top of each other */ } }
}

function words(ctx, rec, toScreen) {
  ctx.beginPath();
  for (const loop of TX.textLoops(rec)) { loop.forEach((q, i) => { if (i) ctx.lineTo(...toScreen(q)); else ctx.moveTo(...toScreen(q)); }); ctx.closePath(); }
  for (const l of TX.textStrokeLines(rec)) l.forEach((q, i) => { if (i) ctx.lineTo(...toScreen(q)); else ctx.moveTo(...toScreen(q)); });   // 0.16 MW.1777
  ctx.stroke();
}

/** One definition placed on its own, outside any sketch: { sk (with the copy's geometry and texts), inst }. */
function placed(def, xy, angle, scale) {
  const inst = { id: 'z', block: def.id, at: 'at', angle, scale };
  return BL.withDerived({ entities: [{ id: 'at', type: 'point', x: xy[0], y: xy[1] }], constraints: [], blockDefs: [def], blocks: [inst] });
}

/** Draw the instances' geometry (the part of the sketch that comes from blocks). */
export function drawInstances(ed, ctx, T) {
  const sk = ed.sk;
  if (!BL.hasBlocks(sk)) return;
  const all = BL.withDerived(sk), screen = (q) => ed.toScreen(q);
  const lit = (id) => ed.sel.has(id) || (ed.hover && ed.hover.id === id);
  for (const inst of sk.blocks) {
    const on = lit(inst.at);
    for (const e of BL.instanceEntities(sk, inst)) {
      if (e.type === 'point') continue;
      const own = lit(e.id);
      ctx.strokeStyle = on || own ? T.sel : T.full; ctx.lineWidth = on || own ? 2.5 : 1.75;
      ctx.setLineDash(e.construction ? [8, 4, 2, 4] : []);
      path(ed, ctx, all, e, screen, ed.view.s);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.lineWidth = on ? 2.5 : 1.5;
    for (const r of BL.instanceTexts(sk, inst)) { ctx.strokeStyle = on ? T.sel : r.color || T.full; words(ctx, r, screen); }   // MW.1555: a text's own color
    // the parts' points show when one is picked or under the pointer
    for (const e of BL.instanceEntities(sk, inst)) {
      if (e.type !== 'point' || !lit(e.id)) continue;
      const [x, y] = screen([e.x, e.y]);
      ctx.fillStyle = T.sel; ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
    }
  }
}

/** The tools that take one part of a copy; every other tool takes the whole copy by its base point. */
const takesParts = (ed) => ed.tool === 'select' || ed.tool === 'dimension';

/** A click on an instance's geometry picks that line, arc, circle or spline (dragging it moves the whole instance); a text picks the
 *  instance by its base point: { kind, id, d } or null. */
export function hit(ed, p, reach, dist) {
  const sk = ed.sk;
  if (!BL.hasBlocks(sk)) return null;
  const all = BL.withDerived(sk);
  let best = null;
  for (const inst of sk.blocks) {
    for (const e of BL.instanceEntities(sk, inst)) {
      if (e.type === 'point') continue;
      const d = dist(all, e, p) * ed.view.s;
      if (d <= reach && (!best || d < best.d)) best = { kind: 'entity', id: takesParts(ed) ? e.id : inst.at, d };
    }
    for (const r of BL.instanceTexts(sk, inst)) {
      const d = reach * 0.9;
      if (TX.textHit(r, p, reach / ed.view.s) && (!best || d < best.d)) best = { kind: 'entity', id: inst.at, d };
    }
  }
  return best;
}

/** A point of a copy under the pointer (screen px), for the tools that take parts. */
export function hitPoint(ed, x, y, reach) {
  const sk = ed.sk;
  if (!takesParts(ed) || !BL.hasBlocks(sk)) return null;
  let best = null;
  for (const e of BL.derived(sk)) {
    if (e.type !== 'point') continue;
    const [px, py] = ed.toScreen([e.x, e.y]);
    const d = Math.hypot(px - x, py - y);
    if (d <= reach && (!best || d < best.d)) best = { kind: 'entity', id: e.id, d };
  }
  return best;
}

/** Insert tool: a click places the chosen block; the tool stays on, so several go in a row. */
export function click(ed, x, y, sn) {
  const st = state(ed);
  const blocks = ed.host.blocks();
  if (!blocks.some((b) => b.id === st.id)) { ed.host.status(t('ui.sketch.block.pick_first')); return; }
  const xy = sn ? [...sn.xy] : ed.toSketch(x, y);
  const angle = st.angle, scale = st.scale, id = st.id;
  ed.runTool(t('ui.sketch.block.op.insert'), (sk) => BL.insertBlock(sk, ed.host.blocks(), id, xy, angle, scale).error && (() => { throw new Error(t('model.block.bad_place')); })(),
    () => t('ui.sketch.block.inserted', { name: blocks.find((b) => b.id === id).name }));
  render(ed);
  ed.draw();
}

/** Where the tool's block would land, shown while the pointer moves. */
export function preview(ed, ctx, T) {
  const st = state(ed), def = ed.host.blocks().find((b) => b.id === st.id);
  if (!def || !ed.cursor) return;
  const all = placed(def, ed.cursor, st.angle, st.scale), screen = (q) => ed.toScreen(q);
  ctx.strokeStyle = T.hover; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]);
  for (const e of all.entities) if (e.derived && e.type !== 'point') { path(ed, ctx, all, e, screen, ed.view.s); ctx.stroke(); }
  for (const r of all.texts || []) words(ctx, r, screen);
  ctx.setLineDash([]);
}

/** A small picture of a definition. */
function picture(def) {
  const W = 56, H = 36, cv = el('canvas', { width: W, height: H, className: 'pc-block-pic', ariaHidden: 'true' });
  const g = cv.getContext('2d');
  const all = placed(def, def.base, 0, 1);
  const own = all.entities.filter((e) => e.derived);
  const bb = S.bounds({ entities: own, constraints: [], texts: all.texts });
  if (!bb) return cv;
  const k = Math.min((W - 8) / Math.max(bb.x1 - bb.x0, 1e-6), (H - 8) / Math.max(bb.y1 - bb.y0, 1e-6), 1e6);
  const P = ([x, y]) => [W / 2 + (x - (bb.x0 + bb.x1) / 2) * k, H / 2 - (y - (bb.y0 + bb.y1) / 2) * k];
  g.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--ink') || '#222'; g.lineWidth = 1.2;
  for (const e of own) if (e.type !== 'point') { path(null, g, all, e, P, k); g.stroke(); }
  g.lineWidth = 0.8;
  for (const r of all.texts || []) words(g, r, P);
  return cv;
}

function download(name, text) {
  const a = el('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function make(ed, nameInput, baseSel) {
  const ids = [...ed.sel].filter((id) => id !== S.ORIGIN && !BL.isCopyId(id));
  const name = nameInput.value;
  let base = null;
  const sk = ed.sk;
  if (baseSel.value === 'origin') base = [0, 0];
  else if (baseSel.value === 'center') { const b = S.bounds({ ...sk, blocks: [], entities: sk.entities.filter((e) => ids.includes(e.id) || (e.type === 'point' && sk.entities.some((c) => ids.includes(c.id) && S.pointsOf(c).includes(e.id)))), texts: (sk.texts || []).filter((r) => ids.includes(r.id)) }); if (b) base = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]; }
  const r = ed.runTool(t('ui.sketch.block.op.make'), (s) => {
    const m = BL.makeBlock(s, ed.host.blocks(), ids, name, base, S.removeEntities);
    if (m.error) throw new Error(m.error);
    return m;
  }, (m) => t('ui.sketch.block.made', { name: m.block.name }) + (m.droppedOuter ? ' ' + t('ui.sketch.block.outer_dropped', { n: m.droppedOuter }) : ''));
  if (r) { state(ed).id = r.block.id; ed.sel.clear(); nameInput.value = ''; }
  render(ed); ed.draw();
}

function build(ed) {
  const st = state(ed);
  const list = el('div', { className: 'pc-block-list', dataset: { blockList: '' } });
  const name = el('input', { type: 'text', className: 'pc-input', id: 'pc-block-name', maxLength: 60, placeholder: t('ui.sketch.block.name_ph'), dataset: { blockName: '' } });
  const base = el('select', { className: 'pc-select', id: 'pc-block-base', dataset: { blockBase: '' } },
    el('option', { value: 'first' }, t('ui.sketch.block.base_first')), el('option', { value: 'center' }, t('ui.sketch.block.base_center')), el('option', { value: 'origin' }, t('ui.sketch.block.base_origin')));
  const makeBtn = el('button', { type: 'button', className: 'pc-btn', dataset: { blockMake: '' } }, t('ui.sketch.block.make'));
  makeBtn.addEventListener('click', () => make(ed, name, base));
  const angle = el('input', { type: 'number', className: 'pc-input', id: 'pc-block-angle', value: '0', step: '15', dataset: { blockAngle: '' } });
  const scale = el('input', { type: 'number', className: 'pc-input', id: 'pc-block-scale', value: '1', step: '0.1', min: '0.001', dataset: { blockScale: '' } });
  angle.addEventListener('input', () => { st.angle = Number(angle.value) || 0; });
  scale.addEventListener('input', () => { const v = Number(scale.value); st.scale = v > 0 ? v : 1; });
  const load = el('input', { type: 'file', accept: '.json,application/json', hidden: true, dataset: { blockLoadFile: '' } });
  load.addEventListener('change', async () => {
    const f = load.files[0]; load.value = '';
    if (!f) return;
    try {
      const d = BL.blockFromFile(JSON.parse(await f.text()));
      ed.runTool(t('ui.sketch.block.op.load'), () => { const bl = ed.host.blocks(); d.id = BL.freeId(bl); d.name = BL.freeName(bl, d.name); bl.push(d); return d; }, (r) => t('ui.sketch.block.loaded', { name: r.name }));
    } catch (err) { ed.host.status(err.message); }
    render(ed);
  });
  const loadBtn = el('button', { type: 'button', className: 'pc-btn', dataset: { blockLoad: '' } }, t('ui.sketch.block.load'));
  loadBtn.addEventListener('click', () => load.click());
  const finish = el('button', { type: 'button', className: 'pc-btn', dataset: { blockFinish: '' } }, t('ui.sketch.block.finish'));
  const cancel = el('button', { type: 'button', className: 'pc-btn', dataset: { blockCancel: '' } }, t('ui.sketch.block.cancel'));
  const lost = el('p', { className: 'pc-blend-note', hidden: true, role: 'status', dataset: { blockLost: '' } });
  finish.addEventListener('click', () => {
    const said = ed.host.finishBlock(true);
    ed.sel.clear(); ed.host.status(said);
    // 0.15 MW.713: what the edit dropped stays readable on the card (the status bar moves on)
    const gone = said !== t('ui.sketch.block.edited');
    lost.hidden = !gone; lost.textContent = gone ? said : '';
    render(ed); ed.draw();
  });
  cancel.addEventListener('click', () => { ed.host.finishBlock(false); ed.sel.clear(); render(ed); ed.draw(); });
  const editing = el('div', { className: 'pc-block-editing', hidden: true, dataset: { blockEditing: '' } }, el('p', { dataset: { blockEditingName: '' } }), finish, cancel);
  const place = el('div', { className: 'pc-blend-row' }, el('label', { htmlFor: angle.id }, t('ui.sketch.block.angle')), angle, el('label', { htmlFor: scale.id }, t('ui.sketch.block.scale')), scale);
  const node = el('div', { className: 'pc-blend pc-block', role: 'group', dataset: { blockCard: '' } },
    el('strong', {}, t('ui.sketch.block.title')),
    editing, lost,
    el('div', { dataset: { blockMakeRow: '' } }, el('div', { className: 'pc-blend-row' }, name, base), makeBtn),
    list, place, loadBtn, load,
    el('p', { className: 'pc-blend-note' }, t('ui.sketch.block.note_parts')));
  node.setAttribute('aria-label', t('ui.sketch.block.title'));
  ed.canvas.parentElement.append(node);
  return { node, list, editing, makeRow: node.querySelector('[data-block-make-row]'), ename: editing.querySelector('p'), place, loadBtn };
}

/** Fill the list from the part. */
export function render(ed) {
  const st = state(ed), c = st.card;
  if (!c) return;
  const blocks = ed.host.blocks(), sketches = ed.host.sketches(), n = BL.counts(sketches);
  const edit = ed.host.blockEdit();
  c.editing.hidden = !edit; c.makeRow.hidden = !!edit; c.place.hidden = !!edit; c.loadBtn.hidden = !!edit;
  if (edit) c.ename.textContent = t('ui.sketch.block.editing', { name: edit.name });
  c.list.replaceChildren(...(edit ? [] : blocks.map((b) => {
    const count = n[b.id] || 0;
    const row = el('div', { className: 'pc-block-row', dataset: { blockRow: b.id, blockName: b.name, blockCount: String(count) } });
    const use = el('button', { type: 'button', className: 'pc-btn pc-block-use', 'aria-pressed': String(st.id === b.id && ed.tool === 'block'), dataset: { blockInsert: b.id } }, picture(b), el('span', {}, `${b.name} (${count})`));
    use.addEventListener('click', () => { st.id = b.id; ed.setTool('block'); render(ed); });
    const btn = (key, label, fn, disabled = false) => { const x = el('button', { type: 'button', className: 'pc-btn', disabled, dataset: { [key]: b.id } }, label); x.addEventListener('click', fn); return x; };
    const hasInst = (ed.sk.blocks || []).length > 0;
    row.append(use,
      btn('blockEdit', t('ui.sketch.block.edit'), () => { ed.setTool('select'); ed.host.blockEdit(b.id); ed.sel.clear(); render(ed); ed.fit?.(); ed.draw(); }),
      btn('blockRename', t('ui.sketch.block.rename'), () => {
        const nm = window.prompt(t('ui.sketch.block.rename_ask'), b.name);
        if (nm === null || !nm.trim()) return;
        ed.runTool(t('ui.sketch.block.op.rename'), () => { b.name = BL.freeName(blocks.filter((z) => z !== b), nm.trim().slice(0, 60)); for (const s of ed.host.sketches()) BL.syncDefs(s, blocks); }, () => t('ui.sketch.block.renamed'));
        render(ed);
      }),
      btn('blockExplode', t('ui.sketch.block.explode'), () => {
        const inst = (ed.sk.blocks || []).find((i) => (ed.sel.has(i.at) || [...ed.sel].some((id) => BL.instOfId(ed.sk, id) === i)) && i.block === b.id) || (ed.sk.blocks || []).find((i) => i.block === b.id);
        if (!inst) { ed.host.status(t('ui.sketch.block.none_here')); return; }
        ed.runTool(t('ui.sketch.block.op.explode'), (s) => { const r = BL.explode(s, inst.id); BL.syncDefs(s, blocks); if (r.error) throw new Error(r.error); return r; }, () => t('ui.sketch.block.exploded'));
        ed.sel.clear(); render(ed); ed.draw();
      }, !hasInst),
      btn('blockSave', t('ui.sketch.block.save'), () => download(`${b.name.replace(/[^A-Za-z0-9_-]+/g, '_') || 'block'}.pcblock.json`, JSON.stringify(BL.blockToFile(b), null, 1))),
      btn('blockDelete', t('ui.sketch.block.delete'), () => {
        if (count) return;
        ed.runTool(t('ui.sketch.block.op.delete'), () => { blocks.splice(blocks.indexOf(b), 1); if (st.id === b.id) st.id = null; }, () => t('ui.sketch.block.deleted', { name: b.name }));
        render(ed);
      }, count > 0));
    row.lastChild.title = count ? t('ui.sketch.block.delete_used', { n: count }) : '';
    const linked = ed.host.blockReadOnly?.(b.id);   // 0.16 MW.1489: a block that came with a layout link is not edited or renamed here
    if (linked) for (const x of row.querySelectorAll('[data-block-edit], [data-block-rename], [data-block-delete]')) { x.disabled = true; x.title = linked; }
    return row;
  })));
}

/** Show the card while the sketch editor is active. Called from draw(). */
export function sync(ed) {
  const st = state(ed);
  const on = ed.active && (ed.host.blocks().length > 0 || ed.sel.size > 0 || ed.tool === 'block' || ed.host.blockEdit());
  if (!on && !st.card) return;
  const c = st.card || (st.card = build(ed));
  const key = JSON.stringify([ed.host.blocks().map((b) => b.id + b.name), BL.counts(ed.host.sketches()), !!ed.host.blockEdit(), ed.tool, st.id, (ed.sk.blocks || []).length]);
  c.node.hidden = !on;
  if (on && st.key !== key) { st.key = key; render(ed); }
}

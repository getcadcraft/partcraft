/* SPDX-License-Identifier: Apache-2.0 */
/**
 * restore-pc-ui.js — 0.14 MW.357: Restore points… (File menu and Edit › History): the list with pictures, Add, Rename, Delete, Look and
 * Restore; a point at every save; Revert to the saved file. The store and the rules are restore-pc.js and restore-core.js.
 *
 *   mountRestorePc({ ST, hist, root, el, ask, status, rebuild, renderAll, steps }) → { open, add, look, leave, bring, revert, beforeSave, noteSaved, canRevert, list }
 *
 * 0.16 MW.1375: Compare with now on a point and Compare these two when two are ticked (restore-diff-ui.js).
 * 0.16 MW.1166: steps (assist-steps.js) is the session's list of what an assistant did; the window shows it under the points, with Look
 * (the part before the step as the same ghost) and Go back to before this step (one undo step, asked first).
 *
 * Adding, renaming, deleting and the "every save" switch are no undo steps (the list is kept in the file like other add-on data);
 * Restore and Revert are each ONE undo step, and the points stay. Rows can be ticked and deleted together (MW.1025, one step). Look draws the point's solid as a pale ghost over the empty view and
 * changes nothing until Restore is pressed.
 */
import { t, locale } from './i18n.js';
import * as RP from './restore-pc.js';
import { mountRestoreDiff } from './restore-diff-ui.js';   // 0.16 MW.1375
import * as P from './part.js';
import { regenerate } from './kernel.js';
import { exportMesh } from './bodies.js';
import { THREE } from './view3d.js';
import { computeWorker } from './compute-worker.js';
import * as A from './assembly.js';

export function mountRestorePc({ ST, hist, root, el, ask, status, rebuild, renderAll, steps = null, diff: diffCtx = null }) {
  const part = () => ST.part;
  const loc = () => (locale() === 'en-XA' ? 'en' : locale());
  const stamp = (at) => RP.RC.stampText(at, loc());
  let saved = null;      // the text of the part as the file has it (noted when saved or opened)
  let looking = null;    // { id, banner, stop? }
  let building = null;   // 0.16 MW.1512: the Look that is being built: { cancel() }
  const diff = diffCtx ? mountRestoreDiff({ ST, hist, el, status, rebuild, renderAll, stamp: (at) => stamp(at), ...diffCtx }) : null;   // 0.16 MW.1375
  async function compare(a, b) {
    if (!diff || modelOnly()) return false;
    if (looking) leave();
    return b ? diff.compareTwo(a, b) : diff.compareNow(a);
  }

  const modelOnly = () => {
    if (ST.mode === 'assembly' || ST.editPartOf) { status(t('restore.pc.part_only'), true); return true; }
    if (ST.mode === 'sketch' || ST.mode === 'drawing' || ST.mode === 'pick') { status(t('restore.pc.model_only'), true); return true; }
    return false;
  };

  /** The view as a small picture (about 160 x 120, JPEG), or null. */
  function picture() {
    try {
      const c = ST.view?.renderer?.domElement; if (!c || !c.width || !c.height) return null;
      ST.view.render();
      const { w, h } = RP.PICTURE, o = document.createElement('canvas'); o.width = w; o.height = h;
      const g = o.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
      const s = Math.max(w / c.width, h / c.height), dw = c.width * s, dh = c.height * s;
      g.drawImage(c, (w - dw) / 2, (h - dh) / 2, dw, dh);
      const url = o.toDataURL('image/jpeg', 0.6);
      return url.length <= RP.RC.MAX_IMG ? url : o.toDataURL('image/jpeg', 0.35);
    } catch { return null; }
  }

  async function askName(title, value) {
    const input = el('input', { type: 'text', className: 'field-cc', value, maxLength: 80, autocomplete: 'off', dataset: { restoreName: '' } });
    const body = el('div', { className: 'pc-views-ask' }, el('label', {}, el('span', {}, t('restore.pc.name')), input));
    const answer = ask({ title, body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['ok', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); input.closest('dialog')?.querySelector('button[data-key="ok"]')?.click(); } });
    input.focus(); input.select();
    return (await answer) === 'ok' ? input.value.trim() : null;
  }

  function put(p, say) {
    let r;
    hist.adopt(part(), () => { r = RP.addTo(part(), p); });
    ST.dirty = true;
    if (!r.ok) { status(t(r.code === 'restore.err.count' ? 'restore.pc.err.count' : 'restore.pc.err.size', { max: RP.LIMITS.maxPoints, size: RP.sizeText(RP.LIMITS.maxTotal) }), true); return false; }
    if (r.dropped) status(t('restore.pc.dropped', { n: r.dropped }), true);
    if (say) status(say);
    return true;
  }

  /** Add a restore point of the part as it is (name given by the assistant tools, asked here when not). */
  async function add(name) {
    if (modelOnly()) return null;
    if (looking) leave();
    const n = RP.readData(part()).list.length + 1;
    const nm = name ?? await askName(t('restore.pc.add_h'), t('restore.pc.default_name', { n }));
    if (!nm) return null;
    const p = await RP.makePoint(part(), nm, { img: picture() });
    return put(p, t('restore.pc.saved', { name: p.name })) ? p : null;
  }

  /** The part brought back to the text, as ONE undo step; the points stay. */
  async function applyText(text, label, keepPoints = true) {
    try { P.readPart(text); } catch (e) { status(t('restore.pc.err.read', { error: String(e?.message || e) }), true); return false; }
    hist.push(part(), label);
    try { RP.putBack(part(), text, keepPoints); } catch (e) { status(t('restore.pc.err.failed', { error: String(e?.message || e) }), true); return false; }
    ST.dirty = true; ST.sel = null; ST.pick = null; ST.multi = [];
    ST.view.setHighlight(null);
    rebuild(); renderAll();
    return true;
  }
  async function bring(id) {
    if (modelOnly()) return false;
    const p = RP.readData(part()).list.find((x) => x.id === id);
    if (!p) return false;
    let text; try { text = await RP.textOf(p); } catch { status(t('restore.pc.err.unpack', { name: p.name }), true); return false; }
    if (looking) leave();
    if (!(await applyText(text, t('restore.pc.undo', { name: p.name })))) return false;
    status(t('restore.pc.done', { name: p.name }));
    return true;
  }

  // ---- Look: the point's solid as a ghost, nothing changed
  function leave() {
    building?.cancel();
    if (!looking) return;
    looking.stop?.();
    ST.view.setOverlay('restore-look', null);
    if (!looking.asm) ST.view.setPartVisible(true); else ST.view.setInstancesVisible(true);
    looking.banner.remove();
    looking = null;
  }
  const bannerEl = (id, says, restoreLabel, restore) => el('div', { className: 'pc-restore-look', role: 'status', dataset: { restoreLook: id } },
    el('span', {}, says),
    el('button', { type: 'button', className: 'pc-btn btn-plot btn-xs-cc is-primary', style: 'white-space:nowrap', dataset: { restoreLookRestore: '' }, onclick: async () => { if (await restore()) leave(); } }, restoreLabel),
    el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { restoreLookLeave: '' }, onclick: () => { leave(); status(t('restore.pc.left')); } }, t('restore.pc.leave')));
  function ghostParts(geo, matrix = null) {
    const solid = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x6a9ad6, transparent: true, opacity: 0.55, roughness: 0.6, side: THREE.DoubleSide, depthWrite: false }));
    const out = [solid];
    // the edges of a very large mesh take longer to find than the solid takes to build
    if (geo.index.count < 600000) out.push(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), new THREE.LineBasicMaterial({ color: 0x24508f })));
    if (matrix) for (const o of out) { o.matrixAutoUpdate = false; o.matrix.fromArray(matrix); }
    return out;
  }
  const geometry = (mesh) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(mesh.positions), 3));
    geo.setIndex(new THREE.BufferAttribute(Uint32Array.from(mesh.indices), 1));
    geo.computeVertexNormals();
    return geo;
  };
  /** 0.16 MW.1512: the part built in a worker of its own (the front part's may be busy), with a progress line and Cancel; the window
   *  stays usable. → the regeneration, or null when cancelled. */
  async function buildAway(own) {
    building?.cancel();
    const here = () => regenerate(own, ST.M, { checkpoints: false });
    if (typeof Worker !== 'function') return here();
    const w = computeWorker(['mesh-kernel-worker.js'], { name: 'PartCraft look' });   // i18n-ignore: a worker's name for developer tools
    let cancelled = false, give = null;
    const text = el('span', {}, t('restore.pc.steps.building'));
    const line = el('div', { className: 'pc-restore-look', role: 'status', dataset: { restoreBuilding: '' } }, text,
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { restoreBuildCancel: '' }, onclick: () => { job.cancel(); status(t('restore.pc.steps.cancelled')); } }, t('app.btn.cancel')));
    const job = { cancel() { cancelled = true; w.terminate(); line.remove(); if (building === job) building = null; give?.(null); } };
    building = job;
    ST.view.canvas.parentElement.append(line);
    try {
      const gone = new Promise((r) => { give = r; });
      const made = w.call('meshRegen', { part: own, manifoldUrl: import.meta.resolve('manifold-3d'), threadSizes: diffCtx?.sizes?.() || [] }, { onProgress: (f) => { if (f && f.count) text.textContent = t('restore.pc.steps.building_n', { n: f.n, count: f.count }); } });
      return await Promise.race([made, gone]);
    } catch (e) {
      if (cancelled) return null;
      console.warn('look: the worker failed; building on the page', e);
      return here();
    } finally { w.terminate(); line.remove(); if (building === job) building = null; }
  }
  /** The text's solid as the ghost, with a banner. { id, name, text(), banner, restoreLabel, restore() → done } */
  async function ghost({ id, name, text, says, lookStatus, restoreLabel, restore }) {
    let own; try { own = P.readPart(await text()); } catch { status(t('restore.pc.err.unpack', { name }), true); return false; }
    leave();
    let mesh;
    try {
      const made = await buildAway(own);
      if (!made) return false;
      mesh = exportMesh(own, made);
    } catch (e) { status(t('restore.pc.err.failed', { error: String(e?.message || e) }), true); return false; }
    if (!mesh || !mesh.indices?.length) { status(t('restore.pc.look_empty', { name }), true); return false; }
    leave();
    const group = new THREE.Group();
    group.add(...ghostParts(geometry(mesh)));
    ST.view.setPartVisible(false);
    ST.view.setOverlay('restore-look', group);
    const banner = bannerEl(id, ST.useExact ? says + ' ' + t('restore.pc.steps.default_solid') : says, restoreLabel, restore);
    ST.view.canvas.parentElement.append(banner);
    looking = { id, banner };
    status(lookStatus);
    return true;
  }
  async function look(id) {
    if (modelOnly()) return false;
    const p = RP.readData(part()).list.find((x) => x.id === id);
    if (!p) return false;
    return ghost({ id, name: p.name, text: () => RP.textOf(p), says: t('restore.pc.looking', { name: p.name, when: stamp(p.at) }), lookStatus: t('restore.pc.look_status', { name: p.name }), restoreLabel: t('restore.pc.restore'), restore: () => bring(id) });
  }

  // ---- 0.16 MW.1166: the steps of the assistant
  const whoOf = (s) => s.who || t('restore.pc.steps.unnamed');
  function stepGone() { status(t('restore.pc.steps.gone'), true); return false; }
  /** Steps can be looked at on the part, in an assembly and on a drawing sheet; not while a sketch or a pick is open. */
  const stepBusy = () => { if (ST.mode === 'sketch' || ST.mode === 'pick') { status(t('restore.pc.model_only'), true); return true; } return false; };
  /** The assembly as it was: its parts placed as then, ghosted. */
  async function lookAsm(id, s) {
    let old; try { old = A.readAssembly(await steps.textOf(s)); } catch { status(t('restore.pc.err.unpack', { name: s.did }), true); return false; }
    leave();
    let cancelled = false;
    const line = el('div', { className: 'pc-restore-look', role: 'status', dataset: { restoreBuilding: '' } }, el('span', {}, t('restore.pc.steps.building')),
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { restoreBuildCancel: '' }, onclick: () => { job.cancel(); status(t('restore.pc.steps.cancelled')); } }, t('app.btn.cancel')));
    const job = { cancel() { cancelled = true; line.remove(); if (building === job) building = null; } };
    building = job;
    ST.view.canvas.parentElement.append(line);
    const builds = new Map(), group = new THREE.Group();
    try {
      for (const [pid, p] of Object.entries(old.parts)) {
        const now = ST.asm.parts[pid], have = ST.asmBuilds.get(pid);
        builds.set(pid, have && now && JSON.stringify(now.part) === JSON.stringify(p.part) ? have : await diffCtx.buildPart(p.part));
        await new Promise((r) => setTimeout(r, 0));
        if (cancelled) return false;
      }
      const { world } = A.placeAll(old, builds), geos = new Map();
      for (const i of old.instances) {
        const b = builds.get(i.part), w = world.get(i.id);
        if (i.hidden || !b?.mesh?.indices?.length || !w) continue;
        if (!geos.has(i.part)) geos.set(i.part, geometry(b.mesh));
        group.add(...ghostParts(geos.get(i.part), [...w]));
      }
    } catch (e) { status(t('restore.pc.err.failed', { error: String(e?.message || e) }), true); return false; } finally { job.cancel(); }
    ST.view.setInstancesVisible(false);
    ST.view.setOverlay('restore-look', group);
    const banner = bannerEl(id, t('restore.pc.steps.looking', { name: s.did, when: stamp(s.at) }), t('restore.pc.steps.back'), () => backStep(id));
    ST.view.canvas.parentElement.append(banner);
    looking = { id, banner, asm: true };
    status(t('restore.pc.steps.look_asm', { name: s.did }));
    return true;
  }
  /** A drawing step while the sheet is open: the sheet drawn from the drawing as it was, read only. */
  async function lookSheet(id, s) {
    let was; try { was = P.readPart(await steps.textOf(s)); } catch { status(t('restore.pc.err.unpack', { name: s.did }), true); return false; }
    leave();
    const st = ST.drawingState, d = was.drawing || { sheets: [] };
    let sheet; try { const make = await diffCtx.drawingCompose(d); sheet = make(d, st.sheetId); } catch (e) { status(t('restore.pc.err.failed', { error: String(e?.message || e) }), true); return false; }
    if (ST.drawingState !== st) return false;
    st.look = id;
    ST.sheetView.show(sheet, {});
    const banner = el('div', { dataset: { restoreSheetLook: id }, style: 'position:absolute;inset:0;z-index:30;pointer-events:auto' });
    const bar = bannerEl(id, t('restore.pc.steps.sheet', { name: s.did }), t('restore.pc.steps.back'), () => backStep(id));
    banner.append(bar);
    ST.view.canvas.parentElement.append(banner);
    const stop = () => { st.look = null; if (ST.drawingState === st) diffCtx.composeShow(); };
    looking = { id, banner, stop };
    status(t('restore.pc.steps.sheet', { name: s.did }));
    return true;
  }
  async function lookStep(id) {
    if (stepBusy()) return false;
    const s = steps?.get(id);
    if (!s) return stepGone();
    if (s.k === 'a') return ST.mode === 'assembly' && ST.drawingState == null ? lookAsm(id, s) : (status(t('restore.pc.model_only'), true), false);
    if (s.k === 'd' && ST.mode === 'drawing') return lookSheet(id, s);
    if (ST.mode === 'drawing') { status(t('restore.pc.model_only'), true); return false; }
    return ghost({ id, name: s.did, text: () => steps.textOf(s), says: t('restore.pc.steps.looking', { name: s.did, when: stamp(s.at) }), lookStatus: t('restore.pc.steps.look_status', { name: s.did }), restoreLabel: t('restore.pc.steps.back'), restore: () => backStep(id) });
  }
  /** The part (or assembly) as it was before the step, as ONE undo step, after asking (later changes, by hand too, go with it). */
  async function backStep(id) {
    if (stepBusy()) return false;
    const s = steps?.get(id);
    if (!s) return stepGone();
    const n = steps.laterByHand(id);
    const ch = await ask({ title: t('restore.pc.steps.back_h'), text: t(s.k === 'a' ? 'restore.pc.steps.back_ask_asm' : 'restore.pc.steps.back_ask', { name: s.did }) + (n ? ' ' + t('restore.pc.steps.back_hand', { n }) : ''),
      buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['back', t('restore.pc.steps.back'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    if (ch !== 'back') return false;
    let text; try { text = await steps.textOf(s); } catch { status(t('restore.pc.err.unpack', { name: s.did }), true); return false; }
    if (looking) leave();
    const label = t('restore.pc.steps.undo', { name: s.did });
    if (s.k === 'a') { try { diffCtx.putAsm(label, text); } catch (e) { status(t('restore.pc.err.failed', { error: String(e?.message || e) }), true); return false; } }
    else if (!(await applyText(text, label))) return false;
    if (ST.mode === 'drawing' && ST.drawingState) { ST.drawingState.key = null; diffCtx.redraw(); }
    status(t('restore.pc.steps.done', { name: s.did }));
    return true;
  }

  // ---- a point at every save, and Revert to the saved file
  /** Called by Save before the file is written: with "A point at every save" on, the file carries a new automatic point. */
  async function beforeSave() {
    if (ST.mode === 'assembly' || !RP.readData(part()).auto) return;
    if (looking) leave();
    const p = await RP.makePoint(part(), t('restore.pc.auto_name', { when: stamp(Date.now()) }), { img: picture(), auto: true });
    put(p, null);
  }
  function noteSaved() { try { saved = P.toJSON(ST.part); } catch { saved = null; } }
  function noteNew() { saved = null; }
  const canRevert = () => !!saved && ST.dirty;
  async function revert() {
    if (modelOnly()) return false;
    if (!saved) { status(t('restore.pc.revert.none'), true); return false; }
    if (!ST.dirty) { status(t('restore.pc.revert.clean')); return false; }
    const ch = await ask({ title: t('restore.pc.revert.h'), text: t('restore.pc.revert.ask'), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['revert', t('restore.pc.revert.go'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    if (ch !== 'revert') return false;
    if (looking) leave();
    if (!(await applyText(saved, t('restore.pc.revert.undo'), false))) return false;
    ST.dirty = false;
    status(t('restore.pc.revert.done'));
    return true;
  }

  /** 0.15 MW.731: all points away, after asking, as ONE undo step. */
  async function removeAll() {
    const d = RP.readData(part());
    if (!d.list.length) return false;
    const ch = await ask({ title: t('restore.pc.remove_all_h'), text: t('restore.pc.remove_all_ask', { n: d.list.length }), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['remove', t('restore.pc.remove_all_go'), 'pc-btn btn-line btn-danger btn-xs-cc']] });
    if (ch !== 'remove') return false;
    if (looking) leave();
    hist.push(part(), t('restore.pc.remove_all_undo'));
    RP.writeData(part(), { list: [], auto: d.auto, stopped: 0 });
    ST.dirty = true; renderAll();
    status(t('restore.pc.removed_all', { n: d.list.length }));
    return true;
  }

  /** MW.1025: the ticked points away, after asking with the count and the room they take, as ONE undo step (built as removeAll builds its). */
  async function removeTicked(ticked) {
    const gone = RP.readData(part()).list.filter((p) => ticked.has(p.id));
    if (!gone.length) return false;
    const n = gone.length, size = RP.sizeText(RP.RC.pointsBytes(gone));
    const ch = await ask({ title: t('restore.pc.del_sel_h'), text: t('restore.pc.del_sel_ask', { n, size }), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['remove', t('restore.pc.delete'), 'pc-btn btn-line btn-danger btn-xs-cc']] });
    if (ch !== 'remove') return false;
    const ids = gone.map((p) => p.id);
    if (looking && ids.includes(looking.id)) leave();   // the point shown is one of them
    hist.push(part(), t('restore.pc.del_sel_undo', { n }));
    RP.removeMany(part(), ids);
    ST.dirty = true; renderAll();
    status(t('restore.pc.del_sel_done', { n }));
    return true;
  }

  // ---- the list
  function open() {
    if (stepBusy()) return null;
    // an assembly, a part edited from one and a drawing sheet have the list of steps only: restore points are of a part
    const stepsOnly = ST.mode === 'assembly' || ST.mode === 'drawing' || !!ST.editPartOf || !!ST.drawingState;
    leave();
    const dlg = el('dialog', { className: 'pc-dialog pc-dialog-wide', 'aria-labelledby': 'pc-rp-h', dataset: { restoreDialog: '' } });
    const back = document.activeElement;
    const note = el('p', { className: 'pc-note', dataset: { restoreNote: '' } });
    const stopped = el('p', { className: 'pc-note', role: 'status', dataset: { restoreStopped: '' } });
    const list = el('div', { dataset: { restoreList: '' } });
    const autoBox = el('input', { type: 'checkbox', dataset: { restoreAuto: '' } });
    autoBox.addEventListener('change', () => { hist.adopt(part(), () => RP.setAuto(part(), autoBox.checked)); ST.dirty = true; status(t(autoBox.checked ? 'restore.pc.auto_on' : 'restore.pc.auto_off')); draw(); });
    const btn = (cls, data, label, fn) => el('button', { type: 'button', className: 'pc-btn btn-xs-cc ' + cls, dataset: data, onclick: fn }, label);
    // MW.1025: the ticks are view state of this window only (not saved). `order` = the ids as shown, `anchor` = the box ticked last.
    const ticked = new Set();
    let order = [], anchor = null, spaceShift = false, sayTimer = 0, said = 0;
    const headBox = el('input', { type: 'checkbox', dataset: { restoreTickAll: '' } });
    const headRow = el('label', { style: 'display:flex;gap:.4rem;align-items:center;margin-top:.4rem' }, headBox, t('restore.pc.tick_all'));
    const live = el('span', { className: 'pc-asl-sr', role: 'status', 'aria-live': 'polite', dataset: { restoreTickSay: '' } });
    const selB = btn('btn-line btn-danger', { restoreRemoveSelected: '' }, t('restore.pc.del_sel'), async () => {
      if (!(await removeTicked(ticked))) return;
      draw();
      (headRow.hidden ? addB : headBox).focus();   // the button is disabled now
    });
    const twoB = btn('btn-line', { restoreCompareTwo: '' }, t('restore.diff.compare_two'), async () => { const [a, b] = [...ticked]; dlg.close(); await compare(a, b); });
    twoB.hidden = true;
    function showTicks() {
      for (const b of list.querySelectorAll('[data-restore-tick]')) b.checked = ticked.has(b.dataset.restoreTick);
      const n = ticked.size;
      headBox.checked = n > 0 && n === order.length;
      headBox.indeterminate = n > 0 && n < order.length;
      selB.textContent = n ? t('restore.pc.del_sel_n', { n }) : t('restore.pc.del_sel');
      selB.disabled = !n;
      twoB.hidden = n !== 2 || !diff;
      clearTimeout(sayTimer);
      if (n !== said) sayTimer = setTimeout(() => { said = n; live.textContent = t('restore.pc.ticked', { n }); }, 400);   // one reading for a run of ticks
    }
    function tickClick(id, box, range) {
      const a = order.indexOf(anchor), b = order.indexOf(id);
      if (range && a >= 0) { for (const x of order.slice(Math.min(a, b), Math.max(a, b) + 1)) ticked.add(x); anchor = id; }
      else if (box.checked) { ticked.add(id); anchor = id; }
      else ticked.delete(id);
      showTicks();
    }
    const tickBox = (p) => {
      const box = el('input', { type: 'checkbox', 'aria-label': t('restore.pc.tick', { name: p.name }), style: 'flex:none', dataset: { restoreTick: p.id } });
      box.addEventListener('keydown', (e) => { if (e.key === ' ') spaceShift = e.shiftKey; });
      box.addEventListener('click', (e) => { tickClick(p.id, box, e.shiftKey || spaceShift); spaceShift = false; });
      return box;
    };
    const nameClick = (p) => (e) => {   // Ctrl or Cmd with a click on the name: that row's box only
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const box = list.querySelector('[data-restore-tick="' + CSS.escape(p.id) + '"]');
      box.checked = !box.checked;
      tickClick(p.id, box, false);
    };
    headBox.addEventListener('change', () => {
      ticked.clear();
      if (headBox.checked) for (const id of order) ticked.add(id);
      anchor = null;
      showTicks();
    });
    // 0.16 MW.1166: what an assistant did, under the points (nothing of it is in the file)
    const stepsBox = el('section', { dataset: { assistSteps: '' }, style: 'margin-top:.9rem' });
    function drawSteps(dlgToClose) {
      if (!steps) { stepsBox.hidden = true; return; }
      const list2 = steps.list();
      const firstOld = list2.findIndex((s) => s.earlier), size = steps.size;
      const mb = el('input', { type: 'number', min: '1', max: '200', step: '1', className: 'field-cc', value: String(Math.round(steps.maxBytes / 1e6)), style: 'width:5rem', dataset: { assistStepsMb: '' } });
      mb.addEventListener('change', () => { const v = Math.round(Number(mb.value)); if (!(v >= 1 && v <= 200)) { mb.value = String(Math.round(steps.maxBytes / 1e6)); return; } diffCtx?.keepSize?.(v); steps.setMax(v * 1e6); });
      stepsBox.replaceChildren(...[
        el('h3', { className: 'pc-h', dataset: { assistStepsHead: '' } }, t('restore.pc.steps.title')),
        el('p', { className: 'pc-note', dataset: { assistStepsNote: '' } }, list2.length ? t('restore.pc.steps.note_kept') : t('restore.pc.steps.empty')),
        steps.dropped ? el('p', { className: 'pc-note', dataset: { assistStepsDropped: '' } }, t('restore.pc.steps.dropped', { n: steps.dropped })) : null,
        el('div', { style: 'display:flex;gap:.6rem;align-items:center;flex-wrap:wrap' },
          el('label', { style: 'display:flex;gap:.4rem;align-items:center' }, t('restore.pc.steps.keep'), mb, 'MB'),
          el('button', { type: 'button', className: 'pc-btn btn-line btn-danger btn-xs-cc', disabled: !list2.length && !steps.dropped, dataset: { assistStepsClear: '' }, onclick: () => { steps.clear(); status(t('restore.pc.steps.cleared')); } }, t('restore.pc.steps.clear', { size: RP.sizeText(size) }))),
        ...list2.flatMap((s, i) => [i === firstOld ? el('p', { className: 'pc-note', dataset: { assistStepsEarlier: '' } }, t('restore.pc.steps.earlier')) : null, el('div', { className: 'pc-restore-row', dataset: { assistStep: s.id }, style: 'display:flex;gap:.6rem;align-items:center;padding:.4rem 0;border-bottom:1px solid var(--line, #8884);flex-wrap:wrap' },
          el('div', { style: 'min-width:0;flex:1;overflow-wrap:anywhere' },
            el('strong', { dataset: { assistStepDid: '' } }, s.did), s.in ? el('span', { className: 'pc-note', dataset: { assistStepIn: '' } }, ' · ' + t('restore.pc.steps.in', { name: s.in })) : null,
            el('div', { className: 'pc-note', dataset: { assistStepWhen: '' } }, stamp(s.at) + ' · ' + whoOf(s))),
          el('div', { style: 'display:flex;gap:.3rem;flex:none;flex-wrap:wrap;justify-content:flex-end' },
            btn('btn-line', { assistStepLook: s.id }, t('restore.pc.look'), async () => { dlgToClose.close(); await lookStep(s.id); }),
            btn('btn-plot', { assistStepBack: s.id }, t('restore.pc.steps.back'), async () => { if (await backStep(s.id)) dlgToClose.close(); })))]),
      ].filter(Boolean));
    }
    function draw() {
      const d = RP.readData(part());
      order = d.list.map((p) => p.id).reverse();
      for (const id of [...ticked]) if (!order.includes(id)) ticked.delete(id);
      autoBox.checked = d.auto;
      note.textContent = d.list.length ? t('restore.pc.note', { n: d.list.length, max: RP.LIMITS.maxPoints, size: RP.sizeText(RP.RC.pointsBytes(d.list)) }) : t('restore.pc.empty');
      stopped.textContent = d.stopped ? t('restore.pc.stopped', { when: stamp(d.stopped), max: RP.LIMITS.maxPoints }) : '';
      const rows = [...d.list].reverse().map((p) => el('div', { className: 'pc-restore-row', dataset: { restoreRow: p.id }, style: 'display:flex;gap:.6rem;align-items:center;padding:.4rem 0;border-bottom:1px solid var(--line, #8884)' },
        tickBox(p),
        p.img ? el('img', { src: p.img, width: 80, height: 60, alt: '', style: 'flex:none;border-radius:3px;background:#fff', dataset: { restorePic: '' } }) : el('span', { style: 'width:80px;height:60px;flex:none' }),
        el('div', { style: 'min-width:0;flex:1' },
          el('strong', { dataset: { restoreRowName: '' }, onclick: nameClick(p) }, p.name), p.auto ? el('span', { className: 'pc-note' }, ' · ' + t('restore.pc.auto_tag')) : null,
          el('div', { className: 'pc-note', dataset: { restoreRowWhen: '' } }, stamp(p.at) + ' · ' + RP.sizeText(p.z.length + (p.img ? p.img.length : 0)))),
        el('div', { style: 'display:flex;gap:.3rem;flex:none;flex-wrap:wrap;justify-content:flex-end' },
          btn('btn-line', { restoreLook: p.id }, t('restore.pc.look'), async () => { dlg.close(); await look(p.id); }),
          btn('btn-plot', { restoreBring: p.id }, t('restore.pc.restore'), async () => { if (await bring(p.id)) dlg.close(); }),
          diff ? btn('btn-line', { restoreCompare: p.id }, t('restore.diff.compare_now'), async () => { dlg.close(); await compare(p.id); }) : null,
          btn('btn-line', { restoreRename: p.id }, t('restore.pc.rename'), async () => { const nm = await askName(t('restore.pc.rename_h'), p.name); if (nm) { hist.adopt(part(), () => RP.rename(part(), p.id, nm)); ST.dirty = true; draw(); } }),
          btn('btn-line btn-danger', { restoreDelete: p.id }, t('restore.pc.delete'), () => { hist.adopt(part(), () => RP.remove(part(), p.id)); ST.dirty = true; draw(); }))));
      list.replaceChildren(...rows);
      wipeB.hidden = !d.list.length;
      selB.hidden = headRow.hidden = !d.list.length;
      headRow.style.display = d.list.length ? 'flex' : 'none';
      showTicks();
      drawSteps(dlg);
    }
    const addB = btn('btn-plot is-primary', { restoreAdd: '' }, t('restore.pc.add'), async () => { await add(); draw(); });
    const revB = btn('btn-line', { restoreRevert: '' }, t('restore.pc.revert.h'), async () => { dlg.close(); await revert(); });
    const wipeB = btn('btn-line btn-danger', { restoreRemoveAll: '' }, t('restore.pc.remove_all'), async () => { if (await removeAll()) draw(); });
    const closeB = btn('btn-line', { restoreClose: '' }, t('app.btn.close'), () => dlg.close());
    dlg.append(
      el('div', { className: 'pc-dialog-head' }, el('h2', { className: 'pc-h', id: 'pc-rp-h' }, t('restore.pc.title'))),
      el('div', { className: 'pc-dialog-text', style: 'max-height:60vh;overflow:auto' }, note, stopped, el('label', { style: 'display:flex;gap:.4rem;align-items:center' }, autoBox, t('restore.pc.auto_label')), el('p', { className: 'pc-note' }, t('restore.pc.auto_note')), headRow, list, live, stepsBox),
      el('div', { className: 'pc-dialog-foot' }, wipeB, selB, twoB, revB, addB, closeB));
    const offSteps = steps?.onChange(() => drawSteps(dlg));
    dlg.addEventListener('close', () => { offSteps?.(); dlg.remove(); if (back?.isConnected && back.focus) back.focus({ preventScroll: true }); });
    draw();
    root.append(dlg); dlg.showModal();
    if (stepsOnly) { for (const x of dlg.querySelector('.pc-dialog-text').children) if (x !== stepsBox) x.hidden = true; for (const x of [wipeB, selB, twoB, revB, addB]) x.hidden = true; headRow.style.display = 'none'; closeB.focus(); }
    else addB.focus();
    return dlg;
  }

  return { open, add, compare, diff, removeAll, removeTicked, look, lookStep, backStep, picture, leave, bring, revert, beforeSave, noteSaved, noteNew, canRevert, list: () => RP.readData(part()).list, isLooking: () => !!looking };
}

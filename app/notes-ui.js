/* SPDX-License-Identifier: Apache-2.0 */
/**
 * notes-ui.js — numbered notes pinned to the part (0.13 MW.65): the Note command, round markers in the view, the Notes panel.
 * UI module; the data and the rules are part-notes.js (Node-tested).
 *
 *   createNotes(ctx) → { cmdActive, pick(hit, ev) → bool, keydown(ev) → bool, toggleCommand(), togglePanel(), refresh(), update(), state }
 *   ctx = { view, THREE, el, stage, status, part() → part, regen() → rebuild, named() → bool, change(label, fn) (one undo step, no
 *           rebuild), author() → name, download(name, text, mime), after() (a change was made) }
 * Markers are HTML on a layer over the view: they follow the camera from view.onRender (update()). A marker behind the part is dimmed
 * (a ray test, after the camera rests); done notes are grey with a tick; lost notes have a dashed ring.
 * 0.14 MW.65 lane 2: in an assembly the Note command pins a note to a face of a placed part (kept on the assembly, `at` in the part's own
 * axes so the marker rides with the part when a joint moves it); the placed parts' own notes show in the same list, read-only, with the
 * part's name in front. In a sketch, the command pins a note to a sketch item; it shows while that sketch is open or drawn in the model.
 *   extra ctx: mode() → 'model'|'assembly'|'sketch'|…, asm() → assembly, instBuild(inst) → { part, regen, name } | null, instMatrix(inst)
 *   → 16 numbers (as drawn), changeAsm(label, fn), sketch: { canvas, editor, frame() → plane frame, editing() → feature id | null },
 *   sketchShown(featureId) → bool (the sketch is drawn in the model view)
 * 0.14 MW.251: each row has the For the assistant tick, the answers under the note (who, when) and Open again on a done note.
 * 0.15 MW.700: drawing on the picture (note-marks.js): in the note box from the moment the picture is ticked, and on a kept
 * note's picture by clicking it in the panel (every stroke is one undo step there).
 */
import * as N from './part-notes.js';
import * as TR from './topo-refs.js';
import { toWorld } from './vec.js';
import * as SK from './sketch.js';
import { markPad, renderMarked } from './note-marks.js';
import { itemCurve, itemExists } from './note-curves.js';
import { nw } from './note-s3d-words.js';
import { t, locale } from './i18n.js';

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export function createNotes(ctx) {
  const { view, THREE, el } = ctx;
  const st = { cmd: false, panel: false, show: true, filter: 'all', query: '', sel: null, box: null, occl: new Map(), cam: '' };
  let layer = null, card = null, occTimer = 0;

  const part = () => ctx.part();
  const mode = () => ctx.mode ? ctx.mode() : ctx.inModel() ? 'model' : null;
  const active = () => ['model', 'assembly', 'sketch'].includes(mode());
  /** The file the notes live in: the part (model, sketch) or the assembly. */
  const doc = () => (mode() === 'assembly' ? ctx.asm() : part());
  const list = () => doc()?.notes || [];
  const extra = () => (mode() === 'assembly' && ctx.asm() ? N.partNotesIn(ctx.asm()) : []);
  const keyOf = (n) => n.key || n.id;
  const byKey = (k) => list().find((x) => x.id === k) || extra().find((x) => x.key === k) || null;
  /** What is drawn now: all of them in the model (a sketch note when its sketch is drawn) and the assembly, a sketch's own in a sketch. */
  const visible = () => {
    const m = mode();
    if (m === 'assembly') return [...list(), ...extra()].filter((n) => n.on.kind !== 'sketch' && n.at);
    if (m === 'sketch') return list().filter((n) => n.on.kind === 'sketch' && n.on.ref.feature === ctx.sketch?.editing());
    return list().filter((n) => n.at && (n.on.kind !== 'sketch' || ctx.sketchShown?.(n.on.ref.feature) || inEditor(n)));   // 0.16 MW.1148: a note with no place has no marker
  };
  /** 0.16 MW.1710: is this note on the 3D sketch that is open in its editor? Its item is then where the editor has it. */
  const inEditor = (n) => mode() === 'model' && n.on.kind === 'sketch' && !n.on.inst && !!ctx.sk3?.()?.active && ctx.sk3().editing === n.on.ref.feature;
  const liveGone = (n) => inEditor(n) && !!n.on.ref.item && !itemExists({ type: 'sketch3d', sketch3d: ctx.sk3().sketch }, n.on.ref.item);
  const liveAt = (n) => {
    const c = n.on.ref.item ? itemCurve(part(), n.on.ref, ctx.regen(), ctx.sk3().sketch) : null;
    return c ? c.point || (n.on.ref.t !== undefined ? c.at(n.on.ref.t) : n.at) : n.at;
  };
  const mul = (M, p) => [M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12], M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13], M[2] * p[0] + M[6] * p[1] + M[10] * p[2] + M[14]];
  /** Where a note is in the view: a note on a placed part is in that part's axes. */
  const worldAt = (n) => { if (!n.at) return null; if (inEditor(n)) return liveAt(n); if (!n.on.inst) return n.at; const M = ctx.instMatrix?.(n.on.inst); return M ? mul(M, n.at) : null; };
  const chg = (label, fn) => (mode() === 'assembly' ? ctx.changeAsm(label, fn) : ctx.change(label, fn));
  const ensureLayer = () => {
    if (layer) return layer;
    layer = el('div', { className: 'pc-notes-layer', 'data-notes-layer': '' });
    ctx.stage.append(layer);
    return layer;
  };
  const project = (p) => {
    const r = view.canvas.getBoundingClientRect(), v = new THREE.Vector3(p[0], p[1], p[2]).project(view.camera);
    if (v.z < -1 || v.z > 1) return null;
    return { x: (v.x + 1) / 2 * r.width, y: (1 - v.y) / 2 * r.height, cx: r.left + (v.x + 1) / 2 * r.width, cy: r.top + (1 - v.y) / 2 * r.height };
  };

  // ---------------------------------------------------------------- markers
  function markers() {
    const lay = ensureLayer();
    const shown = st.show && active() ? visible() : [];
    const have = new Map([...lay.children].map((b) => [b.dataset.noteId, b]));
    for (const n of shown) {
      const key = keyOf(n);
      let b = have.get(key);
      if (!b) {
        b = el('button', { type: 'button', className: 'pc-note-mark', 'data-note-id': key });
        b.addEventListener('click', (e) => { e.stopPropagation(); select(key, { zoom: false }); });
        b.addEventListener('dblclick', (e) => { e.stopPropagation(); editBox(key); });
        lay.append(b);
      }
      have.delete(key);
      const who = n.ro ? n.partName + ' ' : '';
      b.textContent = n.done ? '✓' : String(n.n);
      b.dataset.note = String(n.n);
      b.title = who + n.text + (n.lost ? '\n' + t('ui.notes.lost_hint') : '');
      b.setAttribute('aria-label', t('ui.notes.title') + ' ' + who + n.n + ': ' + n.text);
      b.classList.toggle('is-done', !!n.done);
      b.classList.toggle('is-lost', !!n.lost || liveGone(n));
      b.classList.toggle('is-ro', !!n.ro);
      b.classList.toggle('is-sel', st.sel === key);
    }
    for (const b of have.values()) b.remove();
    update();
  }

  /** After the camera moved: place every marker; the dimming is worked out once the camera rests. */
  function update() {
    if (!layer) return;
    const part0 = [...list(), ...extra()];
    for (const b of layer.children) {
      const n = part0.find((x) => keyOf(x) === b.dataset.noteId);
      const w = n && worldAt(n);
      const s = w && project(w);
      if (!s) { b.style.display = 'none'; continue; }
      if (inEditor(n)) b.classList.toggle('is-lost', liveGone(n));
      b.style.display = ''; b.style.left = s.x + 'px'; b.style.top = s.y + 'px';
    }
    const key = [...view.camera.matrixWorld.elements, view.camera.zoom].map((v) => v.toFixed(4)).join();
    if (key !== st.cam) { st.cam = key; clearTimeout(occTimer); occTimer = setTimeout(occlusion, 120); }
  }
  function occlusion() {
    if (!layer || (mode() === 'model' && !ctx.regen()?.mesh)) return;
    const cam = view.camera, dir = new THREE.Vector3(); cam.getWorldDirection(dir);
    const eps = (view.viewHalf || 10) * 0.01;
    let n = 0;
    for (const b of layer.children) {
      if (b.style.display === 'none' || n++ > 80) continue;
      const nt = [...list(), ...extra()].find((x) => keyOf(x) === b.dataset.noteId);
      const w = nt && worldAt(nt);
      const s = w && project(w);
      if (!s) continue;
      let behind = false;
      try {
        const h = view.pickAt(s.cx, s.cy, { planes: false });
        const hp = h && (h.worldPoint || h.point);
        if (h && h.kind === 'face' && hp) {
          const dm = new THREE.Vector3(w[0], w[1], w[2]).sub(cam.position).dot(dir);
          const dh = new THREE.Vector3(hp[0], hp[1], hp[2]).sub(cam.position).dot(dir);
          behind = dh < dm - eps;
        }
      } catch { /* a view without a pick: not dimmed */ }
      b.classList.toggle('is-behind', behind);
    }
  }

  // ---------------------------------------------------------------- selecting and showing
  function highlight(n) {
    view.setMarks?.(null);
    if (!n || mode() !== 'model') { if (mode() !== 'sketch') view.setHighlight(null); return; }
    const r = ctx.regen();
    if (!r) return;
    const tbl = TR.tables(r);
    if (n.on.kind === 'face') { const rec = TR.find('face', tbl, n.on.ref); if (rec && !n.lost) { view.setHighlight(null); view.setMarks?.({ faces: [rec.index], edges: [] }); return; } }
    else if (n.on.kind === 'edge') { const rec = TR.find('edge', tbl, n.on.ref); if (rec && !n.lost) { view.setHighlight(null); view.setMarks?.({ edges: [rec.index], faces: [] }); return; } }
    else if (n.on.kind === 'point' || (n.on.kind === 'sketch' && !n.lost && P_feature(n.on.ref.feature)?.type === 'sketch3d')) { view.setHighlight({ kind: 'point', p: [...worldAt(n)] }); return; }
    view.setHighlight(null);
  }
  function select(id, { zoom = true, act = false } = {}) {
    st.sel = id;
    const n = byKey(id);
    if (act && n && !n.ro && mode() === 'model') reveal(n);
    highlight(n);
    const w = n && worldAt(n);
    if (w && zoom && mode() !== 'sketch') zoomTo(w);
    markers(); renderCard();
    if (n) ctx.status(n.n + ': ' + n.text);
  }
  /** 0.16 MW.1148: a click on a note about a feature, a parameter or a body shows it: the feature is selected in the tree, the Parameters tab opens with the row marked, the body is marked. */
  function reveal(n) {
    if (n.lost) return;
    const r = n.on.ref;
    if (n.on.kind === 'sketch' && P_feature(r.feature)?.type === 'sketch3d') {   // 0.16 MW.1710: the item is selected, or its sketch
      if (inEditor(n)) ctx.sk3().select(r.item); else if (!ctx.sk3?.()?.active) ctx.showFeature?.(r.feature);
      return;
    }
    if (n.on.kind === 'feature') ctx.showFeature?.(r.feature);
    else if (n.on.kind === 'param') ctx.showParam?.(r.name);
    else if (n.on.kind === 'body') ctx.showBody?.(r.body);
  }
  function zoomTo(p) {
    const c = view.controls, cam = view.camera;
    const d = new THREE.Vector3(p[0], p[1], p[2]).sub(c.target);
    cam.position.add(d); c.target.add(d);
    cam.zoom = Math.max(cam.zoom, 2.5);
    cam.updateProjectionMatrix(); c.update(); view.render();
  }

  // ---------------------------------------------------------------- the small box at the pointer
  function closeBox() { st.box?.remove(); st.box = null; st.pad = null; }
  const btn = (attr, label, onclick) => el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', [attr]: '', onclick }, label);
  /** The box inside the stage, however big it has grown. */
  function place(box, x, y) {
    const r = ctx.stage.getBoundingClientRect();
    box.style.left = Math.max(4, Math.min(x, r.width - box.offsetWidth - 4)) + 'px';
    box.style.top = Math.max(4, Math.min(y, r.height - box.offsetHeight - 4)) + 'px';
  }
  /** Keys and the pointer stay in the box: typing and drawing never reach the view or the app's shortcuts. */
  function boxEl(...kids) {
    const box = el('div', { className: 'pc-note-box', 'data-note-box': '', tabindex: '-1' }, ...kids);
    for (const type of ['pointerdown', 'click', 'dblclick', 'contextmenu', 'wheel']) box.addEventListener(type, (e) => e.stopPropagation());
    box.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); closeBox(); }
      else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && e.target.type !== 'text') { e.preventDefault(); st.pad?.undoStroke(); }
    });
    return box;
  }
  function openBox({ x, y, text = '', title, onKeep, picture = false, label = t('ui.notes.input'), placeholder = t('ui.notes.input.placeholder'), maxLength = N.MAX_TEXT }) {
    closeBox();
    const input = el('input', { type: 'text', className: 'pc-input pc-note-input', maxLength, value: text, 'aria-label': label, placeholder, 'data-note-input': '' });
    const keepPic = picture && ctx.shot ? el('input', { type: 'checkbox', 'data-note-keep-pic': '' }) : null;   // 0.15 MW.604
    const draw = keepPic ? el('div', { className: 'pc-note-draw' }) : null;
    let pic = '', marks = [];
    const box = boxEl(input, ...(keepPic ? [el('label', { className: 'pc-check pc-note-pic-tick' }, keepPic, ' ' + t('ui.notes.pic.keep')), draw] : []));
    const r = ctx.stage.getBoundingClientRect();
    const bx = x - r.left + 8, by = y - r.top + 8;
    const keep = () => { const v = input.value, ticked = !!keepPic?.checked; closeBox(); onKeep(v, ticked ? pic : '', ticked ? marks : []); };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); keep(); } });
    // 0.15 MW.700: the picture is taken when the tick is set (once), and drawn on before Keep
    keepPic?.addEventListener('change', () => {
      draw.replaceChildren(); st.pad = null;
      if (keepPic.checked) pic ||= ctx.shot() || '';
      const on = keepPic.checked && !!pic;
      box.classList.toggle('has-pic', on);
      if (keepPic.checked && !pic) ctx.status(t('ui.notes.draw.no_pic'), true);
      if (on) {
        st.pad = markPad({ el, t, pic, marks, say: (m) => ctx.status(m, true), onChange: (next) => { marks = next; box.dataset.dirty = next.length ? '1' : ''; } });
        const img = new Image();   // placed again once the picture has a size
        img.onload = () => requestAnimationFrame(() => { if (st.box === box) place(box, bx, by); });
        img.src = pic;
        draw.append(st.pad.node, el('div', { className: 'pc-actions' }, btn('data-note-keep', t('ui.notes.draw.keep'), keep), btn('data-note-cancel', t('ui.notes.draw.cancel'), closeBox)));
      }
      place(box, bx, by);
    });
    ctx.stage.append(box); st.box = box;
    place(box, bx, by);
    input.focus(); input.select();
  }
  function editBox(id) {
    const n = byKey(id);
    if (!n || n.ro) return;
    const w = worldAt(n), s = w && project(w);
    openBox({ x: s ? s.cx : 200, y: s ? s.cy : 200, text: n.text, onKeep: (v) => edit(n.id, { text: v }) });
  }
  /** 0.15 MW.700: draw more on a kept note's picture; each stroke, Undo last stroke and Clear is one undo step of the app. */
  function openPicture(id) {
    const n = byKey(id);
    if (!n || n.ro || !n.pic) return;
    closeBox();
    const pad = markPad({ el, t, pic: n.pic, marks: n.marks || [], say: (m) => ctx.status(m, true), onChange: (marks) => edit(n.id, { marks }, 'ui.notes.undo.draw') });
    const box = boxEl(el('strong', {}, t('ui.notes.draw.title', { n: n.n })), pad.node, el('div', { className: 'pc-actions' }, btn('data-note-close', t('ui.measure.close'), closeBox)));
    box.classList.add('has-pic');
    box.dataset.picNote = n.id; box.picOf = n.pic;
    ctx.stage.append(box); st.box = box; st.pad = pad;
    const r = ctx.stage.getBoundingClientRect();
    const centre = () => { if (st.box === box) place(box, (r.width - box.offsetWidth) / 2, (r.height - box.offsetHeight) / 2); };
    centre();
    const img = new Image(); img.onload = () => requestAnimationFrame(centre); img.src = n.pic;
    box.focus();
  }
  /** After an undo or another file: an open picture shows the note's marks as they are now, or closes. */
  function syncPicture() {
    const id = st.box?.dataset.picNote;
    if (!id) return;
    const n = byKey(id);
    if (!active() || !n || n.pic !== st.box.picOf) closeBox();
    else st.pad?.setMarks(n.marks || []);
  }
  /** The panel's small picture, with the marks drawn in. */
  const thumbs = new Map();
  function thumb(img, n) {
    if (!n.marks?.length) { img.src = n.pic; return; }
    const key = n.pic + JSON.stringify(n.marks);
    const put = (url) => { img.src = url; img.dataset.marked = String(n.marks.length); };
    const have = thumbs.get(key);
    if (typeof have === 'string') { put(have); return; }
    img.src = n.pic;
    if (thumbs.size > 40) thumbs.clear();
    const made = have || renderMarked(n.pic, n.marks);
    thumbs.set(key, made);
    made.then((url) => { thumbs.set(key, url); put(url); }, () => {});
  }

  // ---------------------------------------------------------------- changes (one undo step each; never a rebuild)
  function edit(id, patch, label = 'ui.notes.undo.edit') {
    const n = byKey(id);
    if (!n || n.ro) return;
    if (patch.text !== undefined && !String(patch.text).trim()) { ctx.status(t('notes.err.empty'), true); return; }
    chg(t(label), () => { N.editNote(doc(), id, patch); });
    markers(); renderCard();
  }
  function remove(id) {
    if (byKey(id)?.ro) return;
    chg(t('ui.notes.undo.remove'), () => N.removeNote(doc(), id));
    if (st.sel === id) { st.sel = null; highlight(null); }
    markers(); renderCard();
  }
  function renum() { chg(t('ui.notes.undo.renumber'), () => N.renumber(doc())); markers(); renderCard(); }

  /** What a click at a pointer position is on: a corner within 10 px, else the edge, else the face. → { on, at } or null. */
  function target(h, ev) {
    if (mode() === 'assembly') {   // a face of a placed part: named by the part's own build, `at` in the part's axes
      if (!h || h.kind !== 'face' || h.inst === undefined || h.face === undefined) return null;
      const b = ctx.instBuild(h.inst), tbl = b?.regen ? TR.tables(b.regen) : null, rec = tbl?.faces.find((f) => f.index === h.face);
      if (!rec) return null;
      return { on: { kind: 'face', ref: TR.refOf('face', rec), inst: h.inst }, at: h.point.map((v) => +v.toFixed(6)) };
    }
    const r = ctx.regen();
    if (!h || !r || !ctx.named()) return null;
    const tbl = TR.tables(r);
    const cursor = ev ? { x: ev.clientX, y: ev.clientY } : null;
    const world = h.kind === 'face' ? h.point : h.kind === 'edge' ? (h.a && h.b ? h.a.map((v, i) => (v + h.b[i]) / 2) : null) : h.kind === 'point' ? h.p : null;
    if (!world) return null;
    if (cursor) {
      let best = null, bd = 10;
      for (const v of tbl.vertices) { const s = project(v.at); if (!s) continue; const d = Math.hypot(s.cx - cursor.x, s.cy - cursor.y); if (d < bd) { bd = d; best = v; } }
      if (best) return { on: { kind: 'point', ref: TR.refOf('vertex', best) }, at: [...best.at] };
    }
    if (h.kind === 'point') { const v = TR.nearest('vertex', tbl, h.p, 1e-3); return v ? { on: { kind: 'point', ref: TR.refOf('vertex', v) }, at: [...v.at] } : null; }
    if (h.kind === 'edge' && h.edge !== undefined && r.edges[h.edge]) {
      const rec = tbl.edges.find((e) => e.index === h.edge);
      if (!rec) return null;
      return { on: { kind: 'edge', ref: TR.refOf('edge', rec) }, at: world.map((v) => +v.toFixed(6)) };
    }
    if (h.kind === 'face' && h.face !== undefined) {
      const rec = tbl.faces.find((f) => f.index === h.face);
      if (!rec) return null;
      return { on: { kind: 'face', ref: TR.refOf('face', rec) }, at: world.map((v) => +v.toFixed(6)) };
    }
    return null;
  }

  function pick(h, ev) {
    if (!st.cmd) return false;
    const tg = target(h, ev);
    if (!tg) { ctx.status(t('notes.err.where')); return true; }
    if (st.box?.dataset.dirty) { ctx.status(t('ui.notes.draw.busy'), true); return true; }   // a drawing is not thrown away by a click beside it
    openBox({ x: ev?.clientX ?? 200, y: ev?.clientY ?? 200, picture: mode() === 'model', onKeep: (v, pic, marks) => {
      if (!String(v).trim()) { ctx.status(t('notes.err.empty'), true); return; }
      if (list().length >= N.MAX_NOTES) { ctx.status(t('notes.err.many'), true); return; }
      let made = null;
      chg(t('ui.notes.undo.add'), () => { made = N.addNote(doc(), { text: v, on: tg.on, at: tg.at, by: ctx.author(), pic, marks }); });
      st.panel = true;
      select(made.id, { zoom: false });
    } });
    return true;
  }

  /** 0.16 MW.1148: a note on a feature, a body, a parameter or the whole part, from its own Add note entry. `at` = the pointer place for the box. */
  function addOn(on, at = null) {
    if (mode() !== 'model') { ctx.status(t('ui.notes.model_only')); return false; }
    if (st.box?.dataset.dirty) { ctx.status(t('ui.notes.draw.busy'), true); return false; }
    const r = ctx.stage.getBoundingClientRect();
    openBox({ x: at?.x ?? r.left + r.width / 3, y: at?.y ?? r.top + 80, picture: true, onKeep: (v, pic, marks) => {
      if (!String(v).trim()) { ctx.status(t('notes.err.empty'), true); return; }
      let made = null;
      chg(t('ui.notes.undo.add'), () => { made = N.addNote(doc(), { text: v, on, by: ctx.author(), pic, marks }); });
      if (made?.error) { ctx.status(t(made.error), true); return; }
      st.panel = true;
      select(made.id, { zoom: false });
    } });
    return true;
  }
  /** The name a body note shows: its own, else the feature that made it. */
  const bodyName = (id) => N.bodyWords(part(), id, (fid) => { const g = (part()?.features || []).find((x) => x.id === fid); return g ? (g.name || g.type) : fid; });

  // ---------------------------------------------------------------- the panel
  const whatOn = (n) => {
    if (n.ro) return n.label;
    if (mode() !== 'assembly' || !n.on.inst) return N.onLabel(part(), n, n.on.kind === 'body' ? bodyName : null);
    const b = ctx.instBuild(n.on.inst);
    return (b?.name ? b.name + ': ' : '') + N.onLabel(b?.part || { features: [] }, n);
  };
  /** An answer's UTC time in the person's own time and language; a bare day stays as written. */
  const when = (d) => { if (!String(d).includes('T')) return d || ''; try { return new Date(d).toLocaleString(locale(), { dateStyle: 'medium', timeStyle: 'short' }); } catch { return d; } };
  /** Under a note: its answers, the For the assistant tick and, when done, Open again. Clicks here do not select the row. */
  function more(n) {
    const answers = (n.replies || []).length ? el('ul', { className: 'pc-notes-replies', 'data-note-replies': n.id }, ...n.replies.map((r) => el('li', {}, el('span', {}, r.text), el('small', {}, [r.by, when(r.date)].filter(Boolean).join(' · '))))) : null;
    let pic = null;
    if (n.pic) {   // 0.15 MW.604; 0.15 MW.700: a click opens it to draw on
      const img = el('img', { className: 'pc-note-pic', alt: t('ui.notes.pic.alt'), 'data-note-pic': n.id });
      thumb(img, n);
      pic = el('button', { type: 'button', className: 'pc-note-pic-btn', title: t('ui.notes.draw.open'), 'aria-label': t('ui.notes.draw.open'), 'data-note-pic-open': n.id }, img);
      pic.addEventListener('click', (e) => { e.stopPropagation(); openPicture(n.id); });
      pic.addEventListener('dblclick', (e) => e.stopPropagation());
    }
    const ai = el('input', { type: 'checkbox', checked: !!n.ai, 'data-note-ai': n.id });
    ai.addEventListener('change', () => edit(n.id, { ai: ai.checked }, 'ui.notes.undo.ai'));
    const bar = el('span', { className: 'pc-notes-more' }, el('label', { className: 'pc-check', title: t('ui.notes.ai.title') }, ai, ' ' + t('ui.notes.ai')));
    if (n.done) bar.append(el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-note-reopen': n.id, onclick: () => edit(n.id, { done: false }, 'ui.notes.undo.reopen') }, t('ui.notes.reopen')));
    for (const type of ['click', 'dblclick']) bar.addEventListener(type, (e) => e.stopPropagation());
    return [...(pic ? [pic] : []), ...(answers ? [answers] : []), bar];
  }
  function csv() {
    const text = mode() === 'assembly'
      ? N.notesCsv({ notes: [], features: [] }, [...list().slice().sort((a, b) => a.n - b.n).map((n) => ({ ...n, label: whatOn(n) })), ...extra()])
      : N.notesCsv(part());
    ctx.download('notes.csv', text, 'text/csv'); ctx.status(t('ui.notes.saved_csv'));
  }
  function renderCard() {
    if (!st.panel || !active()) { card?.remove(); card = null; return; }
    if (!card) { card = el('div', { className: 'pc-measure pc-notes', role: 'region', 'aria-label': t('ui.notes.title'), 'data-notes': '' }); ctx.stage.append(card); }
    const p = doc() || { notes: [] }, ex = extra(), k = N.counts(p, ex);
    const head = el('div', { className: 'pc-measure-head' }, el('strong', { 'data-notes-tab': '' }, t('ui.notes.tab', { n: k.open })),
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-notes-close': '', onclick: () => { st.panel = false; renderCard(); } }, t('ui.measure.close')));
    const filter = el('select', { className: 'pc-select', 'aria-label': t('ui.notes.filter'), 'data-notes-filter': '' }, ...['all', 'open', 'done', 'lost'].map((f) => el('option', { value: f }, t('ui.notes.filter.' + f) + (f === 'all' ? '' : ' (' + k[f] + ')'))));
    filter.value = st.filter;
    filter.addEventListener('change', () => { st.filter = filter.value; renderCard(); });
    const search = el('input', { type: 'search', className: 'pc-input', value: st.query, 'aria-label': t('ui.notes.search'), placeholder: t('ui.notes.search'), 'data-notes-search': '' });
    search.addEventListener('input', () => { st.query = search.value; renderCard(search); });
    const show = el('label', { className: 'pc-check' }, el('input', { type: 'checkbox', checked: st.show, 'data-notes-show': '' }), ' ' + t('ui.notes.show'));
    show.querySelector('input').addEventListener('change', (e) => { st.show = e.target.checked; markers(); });
    const rows = N.filtered(p, { filter: st.filter, query: st.query, extra: ex });
    const ul = el('ul', { className: 'pc-notes-list', 'data-notes-list': '' });
    for (const n of rows) {
      const key = keyOf(n);
      const tick = el('input', { type: 'checkbox', checked: n.done, disabled: !!n.ro, 'aria-label': t('ui.notes.done', { n: n.n }), 'data-note-done': key });
      tick.addEventListener('click', (e) => e.stopPropagation());
      tick.addEventListener('change', () => edit(n.id, { done: tick.checked }, 'ui.notes.undo.done'));
      const del = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', title: t('ui.notes.delete.title', { n: n.n }), 'aria-label': t('ui.notes.delete.title', { n: n.n }), 'data-note-delete': key, disabled: !!n.ro }, '×');
      del.addEventListener('click', (e) => { e.stopPropagation(); remove(n.id); });
      const li = el('li', { className: 'pc-notes-row' + (n.done ? ' is-done' : '') + (n.lost ? ' is-lost' : '') + (n.ro ? ' is-ro' : '') + (st.sel === key ? ' is-sel' : ''), 'data-note-row': n.ro ? n.partName + ' ' + n.n : String(n.n), 'data-note-key': key, tabindex: '0' },
        tick, el('span', { className: 'pc-notes-n' }, n.ro ? n.partName + ' ' + n.n : String(n.n)),
        el('span', { className: 'pc-notes-text' }, el('span', { className: 'pc-notes-words' }, n.text), el('small', {}, whatOn(n) + (n.lost ? ' · ' + t('notes.state.lost') : '') + (n.by || n.date ? ' · ' + [n.by, n.date].filter(Boolean).join(' ') : '')), ...(n.ro ? [] : more(n))), del);
      li.addEventListener('click', () => select(key, { act: true }));
      li.addEventListener('dblclick', () => { if (!n.ro) editBox(key); });
      li.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === li) select(key, { act: true }); });
      ul.append(li);
    }
    const empty = !p.notes?.length && !ex.length ? el('p', { className: 'pc-note' }, t('ui.notes.empty')) : !rows.length ? el('p', { className: 'pc-note' }, t('ui.notes.none_shown')) : null;
    const actions = el('div', { className: 'pc-actions' },
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-notes-whole': '', disabled: mode() !== 'model', title: t('ui.notes.whole.title'), onclick: (e) => addOn({ kind: 'part', ref: {} }, { x: e.clientX, y: e.clientY }) }, t('ui.notes.whole')),
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-notes-renumber': '', disabled: !p.notes?.length, onclick: renum }, t('ui.notes.renumber')),
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-notes-csv': '', disabled: !p.notes?.length && !ex.length, onclick: csv }, t('ui.notes.csv')));
    card.replaceChildren(head, el('div', { className: 'pc-notes-bar' }, filter, search, show), ...(empty ? [empty] : []), ul, actions);
    const f = arguments[0];
    if (f && f === search) { const ns = card.querySelector('[data-notes-search]'); ns.focus(); ns.setSelectionRange(ns.value.length, ns.value.length); }
  }

  // ---------------------------------------------------------------- a note on a sketch item (0.14 MW.65 lane 2)
  /** While the Note command is on in a sketch, a click on a line, arc, circle or point pins a note to that item. */
  function sketchDown(e) {
    if (!st.cmd || mode() !== 'sketch' || e.button > 0) return;
    e.stopImmediatePropagation(); e.preventDefault();
    const sk = ctx.sketch, feat = sk.editing(), frame = sk.frame();
    if (!feat || !frame || st.box) return;
    const [x, y] = sk.editor.local(e), h = sk.editor.hitAt(x, y, { labels: false });
    if (!h || h.kind !== 'entity') { ctx.status(t('notes.err.where')); return; }
    const sketch = P_feature(feat)?.sketch;
    const ent = sketch && h.id !== SK.ORIGIN ? SK.byId(sketch, h.id) : null;   // a point is pinned at the point, any other item where it was clicked
    const uv = h.id === SK.ORIGIN ? [0, 0] : ent && ent.type === 'point' ? [ent.x, ent.y] : sk.editor.toSketch(x, y);
    const at = toWorld(frame, uv[0], uv[1]).map((v) => +v.toFixed(6));
    openBox({ x: e.clientX, y: e.clientY, onKeep: (v) => {
      if (!String(v).trim()) { ctx.status(t('notes.err.empty'), true); return; }
      if (list().length >= N.MAX_NOTES) { ctx.status(t('notes.err.many'), true); return; }
      let made = null;
      chg(t('ui.notes.undo.add'), () => { made = N.addNote(doc(), { text: v, on: { kind: 'sketch', ref: { feature: feat, item: h.id } }, at, by: ctx.author() }); });
      if (made?.error) { ctx.status(t(made.error), true); return; }
      st.panel = true;
      select(made.id, { zoom: false });
    } });
  }
  const P_feature = (id) => (part()?.features || []).find((f) => f.id === id);
  // ---------------------------------------------------------------- 0.16 MW.1710: a note on an item of a 3D sketch, from its editor
  /** The share of the curve's length under the pointer: the place whose picture is nearest the click. */
  function shareUnder(c, screen, x, y) {
    const d = (t) => { const s = screen(c.at(t)); return Math.hypot(s[0] - x, s[1] - y); };
    let best = 0, bd = Infinity;
    for (let i = 0; i <= 400; i++) { const v = d(i / 400); if (v < bd) { bd = v; best = i / 400; } }
    let lo = Math.max(0, best - 1 / 400), hi = Math.min(1, best + 1 / 400);
    for (let i = 0; i < 40; i++) { const a = lo + (hi - lo) / 3, b = hi - (hi - lo) / 3; if (d(a) < d(b)) hi = b; else lo = a; }
    return (lo + hi) / 2;
  }
  function pick3d(feat, item, sketch, screen, x, y, ev) {
    if (!feat) { ctx.status(nw('notes.s3d.unfinished'), true); return; }
    if (st.box) return;
    const c = item ? itemCurve(part(), { feature: feat, item }, ctx.regen(), sketch) : null;
    if (!c) { ctx.status(t('notes.err.where')); return; }
    const along = c.point ? undefined : +shareUnder(c, screen, x, y).toFixed(9);
    const at = (c.point || c.at(along)).map((v) => +v.toFixed(6));
    openBox({ x: ev.clientX, y: ev.clientY, onKeep: (v) => {
      if (!String(v).trim()) { ctx.status(t('notes.err.empty'), true); return; }
      if (list().length >= N.MAX_NOTES) { ctx.status(t('notes.err.many'), true); return; }
      let made = null;
      chg(t('ui.notes.undo.add'), () => { made = N.addNote(doc(), { text: v, on: { kind: 'sketch', ref: { feature: feat, item, ...(along === undefined ? {} : { t: along }) } }, at, by: ctx.author() }); });
      if (made?.error) { ctx.status(t(made.error), true); return; }
      st.panel = true;
      select(made.id, { zoom: false });
    } });
  }
  if (ctx.sketch?.canvas) for (const type of ['pointerdown', 'mousedown', 'click']) ctx.sketch.canvas.addEventListener(type, (e) => { if (st.cmd && mode() === 'sketch') { if (type === 'pointerdown') sketchDown(e); else { e.stopImmediatePropagation(); e.preventDefault(); } } }, true);

  function toggleCommand() { st.cmd = !st.cmd; if (st.cmd) { st.panel = true; ctx.status(t('ui.notes.start'), true); } else closeBox(); renderCard(); ctx.changed?.(); ctx.sk3?.()?.noteMode(); }
  function togglePanel() { st.panel = !st.panel; renderCard(); ctx.changed?.(); }
  function keydown(e) {
    if (e.key === 'Escape' && st.box?.dataset.picNote) { closeBox(); return true; }   // the open picture, wherever the focus went
    if (st.box) return false;
    if (e.key === 'Escape' && st.cmd) { toggleCommand(); return true; }
    return false;
  }
  /** After a rebuild or an undo: the notes follow what they are on, markers and panel are drawn again. */
  function refresh() {
    resolve();
    if (st.sel && !byKey(st.sel)) st.sel = null;
    markers(); renderCard(); syncPicture();
  }
  /** The notes follow what they are on: the part's by its build, the assembly's by each placed part's build. */
  function resolve() {
    if (mode() === 'assembly') { if (ctx.asm()?.notes) N.resolveAsmNotes(ctx.asm(), (id) => ctx.instBuild(id)); return; }
    const r = ctx.regen();
    // MW.1710: while a 3D sketch is open, its notes are judged when it is finished: it may hold items the part does not have yet
    if (part()?.notes && r) N.resolveNotes(part(), r, ctx.sk3?.()?.active ? part().notes.filter((n) => !n.on.inst && !inEditor(n)) : null);
  }

  return {
    state: st, get cmdActive() { return st.cmd; }, get panelOpen() { return st.panel; },
    pick, pick3d, markers, keydown, toggleCommand, togglePanel, refresh, update, select, redraw: () => { if (mode() === 'assembly') resolve(); markers(); renderCard(); syncPicture(); },
    hover: (h) => (h && h.kind === 'edge' && h.edge !== undefined && ctx.named() ? { kind: 'edges', edges: [h.edge] } : h && h.kind === 'face' ? { tris: h.tris } : null),
    api: { edit, remove, renum, csv, editBox, openPicture, addOn },
    addOn, bodyName, target, openBox,   // 0.14 MW.270: named spots pick the same way and name in the same box
  };
}

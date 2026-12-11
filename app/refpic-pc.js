/* SPDX-License-Identifier: Apache-2.0 */
/**
 * refpic-pc.js: reference pictures on a plane or a flat face, PartCraft's side (0.14 MW.206). The geometry is lib/refpic (./refpic.js, a
 * byte copy via tools/refpic/sync.mjs), the file is refpic-file.js. What is here:
 *   - each picture as a textured quad in the 3D view: behind the part's edges, never picked, never snapped to, never in the solid, a
 *     drawing or an export (it is its own group in the scene, and only in the Design workspace with a part shown);
 *   - while a sketch is open on the picture's plane, the same picture drawn under the sketch canvas with the sketch's own transform;
 *   - the "Reference pictures" panel (Views menu, command search): add from a file or paste, show / hide, lock, opacity, width, turn,
 *     flip, move (two clicks), scale (two clicks and the real distance), straighten (four corners and the real size), place on, delete;
 *   - every change is one step of PartCraft's own undo.
 *
 *   mountRefPics(ctx) -> { toggle(), open, sync(), underlay(g, toScreen), group, pics() }
 *   ctx = { ST, ui, THREE, hist, status, ask, el, run, renderProps(), planeFrame(ref), frameFor(n, o), planeNames, currentFrame(), editor, updateTools(), focusStage() }
 */
import * as R from './refpic.js';
import { picsOf, setPics, takeDropped } from './refpic-file.js';
import { t } from './i18n.js';
import { readBitmap, FILE_ACCEPT } from './picture-kind.js';   // 0.14 MW.546

const MAX_PX = 2048;
const err = (code, vars = {}) => Object.assign(new Error(code), { code, vars });
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const round = (v) => Math.round(v * 1e6) / 1e6;
const shownMm = (v) => Math.round(v * 1000) / 1000;   // in words; the number boxes and the file keep more
const UNIT_MM = { '': 1, mm: 1, cm: 10, m: 1000, in: 25.4, '"': 25.4, ft: 304.8 };

/** A typed length ("50", "2 in", "29,7 cm") in mm, or NaN. */
export function lengthMm(text) {
  const m = /^\s*(\d+(?:[.,]\d+)?|[.,]\d+)\s*(mm|cm|m|in|ft|")?\s*$/i.exec(String(text ?? ''));
  return m ? Number(m[1].replace(',', '.')) * UNIT_MM[(m[2] || '').toLowerCase()] : NaN;
}

/** The longer side, in pixels, of a straightened rw x rh picture: the one at or under `most` (never under half of it) whose whole pixels
 *  keep the typed proportions best, so that the height read back from the pixels is the typed one (210 x 297 -> 594, not 600). */
export function straightSide(rw, rh, most) {
  const ratio = Math.min(rw, rh) / Math.max(rw, rh);
  let best = most, off = Infinity;
  for (let m = most; m >= Math.max(1, most / 2); m--) {
    const e = Math.abs(Math.max(1, Math.round(m * ratio)) / m - ratio);
    if (e < off - 1e-12) { best = m; off = e; }
    if (off < 1e-12) break;
  }
  return best;
}

const newId = (p) => p + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36);

/** A picture file as { data, iw, ih }: cut to MAX_PX on its long side; a small PNG stays as it is, photos become JPEG. */
async function loadPictureFile(file) {
  const { kind, bitmap: img } = await readBitmap(file);   // 0.14 MW.546: the kind by the first bytes, decoded by the browser only
  try {
    let iw = img.width, ih = img.height;
    const k = Math.min(1, MAX_PX / Math.max(iw, ih));
    iw = Math.max(1, Math.round(iw * k)); ih = Math.max(1, Math.round(ih * k));
    const cv = document.createElement('canvas'); cv.width = iw; cv.height = ih;
    const g = cv.getContext('2d');
    if (kind !== 'png' && kind !== 'webp') { g.fillStyle = '#ffffff'; g.fillRect(0, 0, iw, ih); }   // stored as JPEG: see-through parts go white
    g.drawImage(img, 0, 0, iw, ih);
    let data;
    if (kind === 'png' && k === 1 && file.size <= 1.5 * 1024 * 1024) data = await new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.readAsDataURL(file); });
    else data = cv.toDataURL(kind === 'png' ? 'image/png' : 'image/jpeg', 0.88);
    if (data.length > R.MAX_PIC_BYTES) data = cv.toDataURL('image/jpeg', 0.7);
    if (data.length > R.MAX_PIC_BYTES) throw err('refpic.err.big');
    if (!/^data:image\/(png|jpeg|webp);base64,/.test(data)) throw err('refpic.err.file');
    return { data, iw, ih };
  } finally { img.close?.(); }
}

export function mountRefPics(ctx) {
  const { ST, ui, THREE, el } = ctx;
  const stage = ui.gl.parentElement;
  const group = new THREE.Group(); group.name = 'refpics';
  ST.view.scene.add(group);
  const meshes = new Map();   // picture id -> { mesh, data }
  const images = new Map();   // img id -> { data, img }
  let card = null, open = false, seen = '', seenPart = null, picking = null, placeOn = 'auto';

  const say = (m, bad) => ctx.status(m, bad);
  const errMsg = (e) => (e && String(e.code || '').startsWith('refpic.') ? t(e.code, e.vars || {}) : t('refpic.err.failed', { error: String(e?.message || e) }));
  const pics = () => picsOf(ST.part);
  const find = (id) => pics().find((p) => p.id === id);
  const name = (p) => p.name || p.id;
  /** The part's pictures are on show: the Design workspace, a part (not an assembly or a drawing sheet). */
  const shown = () => ST.ws.id === 'design' && ST.mode !== 'assembly' && ST.mode !== 'drawing' && !ST.asmDraw?.active;

  function commit(label, next, said) {
    ctx.hist.push(ST.part, label);
    setPics(ST.part, next);
    ST.dirty = true;
    sync(true);
    ctx.updateTools();
    if (said) say(said);
  }
  const change = (id, f, label, said) => commit(label, pics().map((p) => (p.id === id ? f(p) : p)), said);

  // ---- images ----
  function imageOf(p) {
    let e = images.get(p.img);
    if (!e || e.data !== p.data) {
      const img = new Image();
      e = { data: p.data, img };
      images.set(p.img, e);
      img.onload = () => { sync(true); if (ST.mode === 'sketch') ctx.editor.draw(); };
      img.src = p.data;
    }
    return e.img.complete && e.img.naturalWidth ? e.img : null;
  }

  // ---- the 3D view ----
  const dispose = (m) => { m.mesh.material.map?.dispose(); m.mesh.material.dispose(); m.mesh.geometry.dispose(); group.remove(m.mesh); };
  /** The picture lies in the plane of the open sketch: the sketch canvas draws it then, the 3D view does not. */
  function inSketchPlane(p, fr) {
    return !!fr && Math.abs(dot(p.plane.n, fr.n)) > 0.999999 && Math.abs(dot(sub(p.plane.o, fr.o), fr.n)) < 1e-4;
  }
  function draw(list) {
    const live = new Set();
    const fr = ST.mode === 'sketch' ? ctx.currentFrame() : null;
    for (const p of list) {
      live.add(p.id);
      let m = meshes.get(p.id);
      if (m && m.data !== p.data) { dispose(m); meshes.delete(p.id); m = null; }
      if (!m) {
        // polygonOffset between the solid's faces (1) and the lines (0): a picture on a face shows on it, the part's edges stay on top
        const mat = new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: 0.5, polygonOffsetUnits: 0.5, toneMapped: false });
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 1, 1, 1, 1, 0, 0, 0]), 2));
        geo.setIndex([0, 2, 1, 0, 3, 2]);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.renderOrder = -2; mesh.frustumCulled = false; mesh.raycast = () => {}; mesh.userData.refpic = p.id;
        group.add(mesh);
        m = { mesh, data: p.data };
        meshes.set(p.id, m);
      }
      const img = imageOf(p);
      if (img && !m.mesh.material.map) {
        const tex = new THREE.Texture(img); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.needsUpdate = true;
        m.mesh.material.map = tex; m.mesh.material.needsUpdate = true;
      }
      const a = m.mesh.geometry.attributes.position;
      R.corners(p).forEach((q, i) => a.setXYZ(i, q[0], q[1], q[2]));
      a.needsUpdate = true;
      m.mesh.material.opacity = p.opacity;
      m.mesh.visible = !p.hidden && !!m.mesh.material.map && !inSketchPlane(p, fr);
    }
    for (const [id, m] of [...meshes]) if (!live.has(id)) { dispose(m); meshes.delete(id); }
    for (const k of [...images.keys()]) if (!list.some((p) => p.img === k)) images.delete(k);
    group.visible = shown();
    ST.view.render();
  }

  /** Under the sketch (sketchview.js draw): the pictures lying in its plane, with the sketch's own transform. */
  function underlay(g, toScreen) {
    if (!ST.part.refpics || !shown()) return;
    const fr = ctx.currentFrame();
    for (const p of pics()) {
      if (p.hidden || !inSketchPlane(p, fr)) continue;
      const img = imageOf(p);
      if (!img) continue;
      const [tl, tr, , bl] = R.corners(p).map((w) => { const d = sub(w, fr.o); return toScreen([dot(d, fr.x), dot(d, fr.y)]); });
      g.save();
      g.globalAlpha = p.opacity;
      g.transform((tr[0] - tl[0]) / p.iw, (tr[1] - tl[1]) / p.iw, (bl[0] - tl[0]) / p.ih, (bl[1] - tl[1]) / p.ih, tl[0], tl[1]);
      g.drawImage(img, 0, 0, p.iw, p.ih);
      g.restore();
    }
  }

  // ---- where a new picture goes ----
  const planeFeatures = () => ST.part.features.filter((f) => f.type === 'plane' && ST.regen?.refGeom?.get(f.id));
  function facePlace() {
    const pk = ST.pick;
    if (!pk || pk.kind !== 'face' || !pk.flat) return null;
    const fr = (pk.ref && ctx.planeFrame(pk.ref)) || (pk.normal && pk.point ? ctx.frameFor(pk.normal, pk.point) : null);
    if (!fr) return null;
    // the middle of the picked face and its size, so the picture can be fitted inside it
    const mesh = ST.regen?.mesh, lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
    for (const tri of pk.tris || []) for (let k = 0; k < 3; k++) {
      const i = mesh.indices[tri * 3 + k] * 3, d = sub([mesh.positions[i], mesh.positions[i + 1], mesh.positions[i + 2]], fr.o);
      const u = dot(d, fr.x), v = dot(d, fr.y);
      lo[0] = Math.min(lo[0], u); lo[1] = Math.min(lo[1], v); hi[0] = Math.max(hi[0], u); hi[1] = Math.max(hi[1], v);
    }
    const has = Number.isFinite(lo[0]);
    return { frame: fr, center: has ? [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2] : null, size: has ? [hi[0] - lo[0], hi[1] - lo[1]] : null, where: t('refpic.plane.face') };
  }
  const basePlace = (k) => ({ frame: ctx.planeFrame({ kind: 'base', name: k }), where: ctx.planeNames[k] });
  const featurePlace = (id) => { const f = planeFeatures().find((x) => x.id === id); return f ? { frame: ctx.planeFrame({ kind: 'ref', feature: id }), where: f.name } : null; };
  /** 'auto' = the picked flat face, else the selected plane, else Top. -> { frame, center?, width?, where } or null */
  function placeFor(kind) {
    if (kind === 'face') return facePlace();
    if (kind === 'top' || kind === 'front' || kind === 'right') return basePlace(kind);
    if (kind !== 'auto') return featurePlace(kind);
    return facePlace() || (ST.sel?.kind === 'plane' ? basePlace(ST.sel.name) : null) || (ST.sel?.kind === 'feature' ? featurePlace(ST.sel.id) : null) || basePlace('top');
  }
  const onPlane = (fr, w) => { const d = sub(w, fr.o); return [dot(d, fr.x), dot(d, fr.y)]; };
  const frameCopy = (fr) => R.planeFrame([...fr.o], [...fr.n], [...fr.x]);

  // ---- commands ----
  async function addFile(file) {
    try {
      if (!shown()) { say(t('refpic.err.design'), true); return; }
      const list = pics();
      if (list.length >= R.MAX_PICS) throw err('refpic.err.count', { max: R.MAX_PICS });
      const sketching = ST.mode === 'sketch' ? ctx.currentFrame() : null;
      const at = sketching && placeOn === 'auto' ? { frame: sketching, where: t('refpic.plane.sketch') } : placeFor(placeOn);
      if (!at || !at.frame) throw err('refpic.err.no_face');
      const { data, iw, ih } = await loadPictureFile(file);
      if (list.reduce((n, p) => n + p.data.length, 0) + data.length > R.MAX_TOTAL_BYTES) throw err('refpic.err.total');
      const bb = ST.regen?.stats?.bbox || null;
      const width = at.size ? Math.min(at.size[0], at.size[1] * iw / ih) : bb ? Math.max(10, Math.hypot(bb.max[0] - bb.min[0], bb.max[1] - bb.min[1], bb.max[2] - bb.min[2])) : 100;
      const mid = bb ? [(bb.min[0] + bb.max[0]) / 2, (bb.min[1] + bb.max[1]) / 2, (bb.min[2] + bb.max[2]) / 2] : [0, 0, 0];
      const nm = String(file.name || t('refpic.pasted')).replace(/\.[A-Za-z0-9]+$/, '').slice(0, 80);
      const p = { ...R.newPic({ id: newId('r'), name: nm, data, iw, ih, plane: frameCopy(at.frame), width: round(width), center: at.center || onPlane(at.frame, mid) }), img: newId('i') };
      if (at.size) { ST.pick = null; ST.view.setHighlight(null); ST.view.setHover(null); ctx.renderProps(); }   // the face's selection tint would hide the picture just put on it
      commit(t('refpic.undo.add'), [...pics(), p], t('refpic.added', { name: nm, where: at.where, width: shownMm(p.width) }));
    } catch (e) { say(errMsg(e), true); }
  }

  // ---- clicks on a picture's plane ----
  function rayOnPlane(e, plane) {
    const r = ST.view.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
    const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, ST.view.camera);
    const n = new THREE.Vector3(...plane.n);
    const k = ray.ray.direction.dot(n);
    if (Math.abs(k) < 1e-6) return null;
    const s = new THREE.Vector3(...plane.o).sub(ray.ray.origin).dot(n) / k;
    const q = ray.ray.origin.clone().addScaledVector(ray.ray.direction, s);
    return [q.x, q.y, q.z];
  }
  const onCanvas = (e) => e.target === ui.gl || e.target === ui.sk;
  let downAt = null, marks = [];
  function mark(e) {
    const r = stage.getBoundingClientRect();
    const m = el('div', { className: 'pc-refpic-mark', 'data-refpic-mark': '' }, String(marks.length + 1));
    m.style.left = (e.clientX - r.left) + 'px'; m.style.top = (e.clientY - r.top) + 'px';
    stage.append(m); marks.push(m);
  }
  stage.addEventListener('pointerdown', (e) => {
    if (!picking || e.button !== 0 || !onCanvas(e)) return;
    e.stopPropagation(); e.preventDefault();
    downAt = [e.clientX, e.clientY];
  }, true);
  stage.addEventListener('pointerup', (e) => {
    if (!picking || e.button !== 0 || !onCanvas(e)) return;
    e.stopPropagation();
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) { downAt = null; return; }
    downAt = null;
    const q = rayOnPlane(e, picking.plane);
    if (!q) { say(t('refpic.err.edge_on'), true); return; }
    picking.pts.push(q); mark(e);
    if (picking.pts.length >= picking.need) endPicking(picking.pts); else { say(picking.hint(picking.pts.length)); render(); }
  }, true);
  function endPicking(pts) {
    const done = picking?.done;
    picking = null;
    for (const m of marks) m.remove();
    marks = [];
    sync(true);
    done?.(pts);
  }
  function pick(p, need, hint) {
    endPicking(null);
    if (!shown()) { say(t('refpic.err.design'), true); return Promise.resolve(null); }
    if (ST.mode !== 'sketch') { ST.measure?.stop(); ST.section?.stop?.(); }
    return new Promise((done) => { picking = { id: p.id, mode: ST.mode, plane: p.plane, need, hint, pts: [], done }; say(hint(0)); sync(true); });
  }

  /** A small dialog with number boxes -> the typed texts, or null. */
  async function askSizes(title, text, fields) {
    const inputs = fields.map((f) => el('input', { type: 'text', className: 'pc-input', inputMode: 'decimal', 'aria-label': f.label, 'data-refpic-input': f.key }));
    const body = el('div', {}, el('p', {}, text), ...fields.map((f, i) => el('label', { className: 'pc-refpic-ask' }, el('span', {}, f.label), inputs[i])));
    body.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); body.closest('dialog').querySelector('button[data-key="ok"]').click(); } });
    const answer = ctx.ask({ title, body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['ok', t('app.btn.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    inputs[0].focus();
    return (await answer) === 'ok' ? inputs.map((i) => i.value) : null;
  }

  async function doMove(id) {
    const p = find(id); if (!p || p.locked) return;
    const pts = await pick(p, 2, (n) => t(n ? 'refpic.move.to' : 'refpic.move.from'));
    const now = find(id);
    if (pts && now) change(id, (q) => R.moveBy(q, pts[0], pts[1]), t('refpic.undo.move'), t('refpic.moved', { name: name(now) }));
  }
  async function doScale(id) {
    const p = find(id); if (!p || p.locked) return;
    const pts = await pick(p, 2, (n) => t(n ? 'refpic.scale.second' : 'refpic.scale.first'));
    if (!pts || !find(id)) return;
    const typed = await askSizes(t('refpic.scale.h'), t('refpic.scale.text'), [{ key: 'distance', label: t('refpic.scale.label') }]);
    const now = find(id);
    if (!typed || !now) { say(t('refpic.cancelled')); return; }
    try {
      const r = R.scaleBy2(now, pts[0], pts[1], lengthMm(typed[0]));
      change(id, () => r.pic, t('refpic.undo.scale'), t('refpic.scaled', { factor: round(r.factor), width: shownMm(r.pic.width) }));
    } catch (e) { say(errMsg(e), true); }
  }
  async function doStraighten(id) {
    const p = find(id); if (!p || p.locked) return;
    const pts = await pick(p, 4, (n) => t('refpic.straight.n', { n: n + 1, corner: t('refpic.corner.' + ['tl', 'tr', 'br', 'bl'][Math.min(3, n)]) }));
    if (!pts || !find(id)) return;
    const typed = await askSizes(t('refpic.straight.h'), t('refpic.straight.text'), [{ key: 'w', label: t('refpic.straight.w') }, { key: 'h', label: t('refpic.straight.h_label') }]);
    const now = find(id);
    if (!typed || !now) { say(t('refpic.cancelled')); return; }
    const rw = lengthMm(typed[0]), rh = lengthMm(typed[1]);
    try {
      if (!(rw > 0 && rh > 0)) throw err('refpic.err.distance');
      const quad = pts.map((w) => R.worldToPic(now, w));
      const img = imageOf(now);
      if (!img) throw err('refpic.err.file');
      const cv = document.createElement('canvas'); cv.width = now.iw; cv.height = now.ih;
      const g = cv.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0, now.iw, now.ih);
      const out = R.rectify({ w: now.iw, h: now.ih, data: g.getImageData(0, 0, now.iw, now.ih).data }, quad, rw, rh, { maxPx: straightSide(rw, rh, Math.min(MAX_PX, Math.max(now.iw, now.ih))) });
      const oc = document.createElement('canvas'); oc.width = out.w; oc.height = out.h;
      oc.getContext('2d').putImageData(new ImageData(out.data, out.w, out.h), 0, 0);
      let data = oc.toDataURL('image/png');
      if (data.length > R.MAX_PIC_BYTES) data = oc.toDataURL('image/jpeg', 0.88);
      if (data.length > R.MAX_PIC_BYTES) throw err('refpic.err.big');
      if (pics().reduce((n, q) => n + (q.id === id ? 0 : q.data.length), 0) + data.length > R.MAX_TOTAL_BYTES) throw err('refpic.err.total');
      // it lies where the four clicks were, centred on them and level: turned to the quarter turn nearest the first two corners' direction
      const pl = now.plane;
      const c = onPlane(pl, [0, 1, 2].map((k) => (pts[0][k] + pts[1][k] + pts[2][k] + pts[3][k]) / 4));
      const across = sub(pts[1], pts[0]), down = sub(pts[3], pts[0]);
      const angle = Math.round(Math.atan2(dot(across, pl.y), dot(across, pl.x)) / (Math.PI / 2)) * 90;
      const flipV = dot(cross(across, down), pl.n) > 0;   // the corners were clicked from the back of the plane
      change(id, (q) => ({ ...q, img: newId('i'), data, iw: out.w, ih: out.h, width: rw, cx: c[0], cy: c[1], angle, flipH: false, flipV }), t('refpic.undo.straighten'), t('refpic.straightened', { w: shownMm(rw), h: shownMm(rh) }));
    } catch (e) { say(errMsg(e), true); }
  }
  const remove = (id) => { const p = find(id); if (p) commit(t('refpic.undo.delete'), pics().filter((q) => q.id !== id), t('refpic.deleted', { name: name(p) })); };
  const replace = (id, kind) => {
    const p = find(id), at = placeFor(kind);
    if (!p || p.locked) return;
    if (!at || !at.frame) { say(t('refpic.err.no_face'), true); return; }
    change(id, (q) => ({ ...q, plane: frameCopy(at.frame), cx: (at.center || [0, 0])[0], cy: (at.center || [0, 0])[1], angle: 0 }), t('refpic.undo.place'), t('refpic.placed', { name: name(p), where: at.where }));
  };

  // ---- the panel ----
  const places = (first) => [...(first ? [['auto', t('refpic.plane.auto')]] : [['', t('refpic.place_on')]]), ...['top', 'front', 'right'].map((k) => [k, ctx.planeNames[k]]), ...planeFeatures().map((f) => [f.id, f.name]), ['face', t('refpic.plane.face')]];
  function row(p) {
    const off = p.locked;
    const btn = (key, label, on, more = {}) => el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-refpic': key, onclick: on, ...more }, label);
    const num = (key, label, value, on) => el('label', { className: 'pc-refpic-num' }, el('span', {}, label),
      el('input', { type: 'text', inputMode: 'decimal', className: 'pc-input', value: String(round(value)), disabled: off, 'data-refpic': key, onchange: (e) => { try { on(e.target.value); } catch (er) { say(errMsg(er), true); sync(true); } } }));
    const range = el('input', { type: 'range', min: '5', max: '100', value: String(Math.round(p.opacity * 100)), 'data-refpic': 'opacity', 'aria-label': t('refpic.opacity') });
    range.addEventListener('input', () => { const m = meshes.get(p.id); if (m) { m.mesh.material.opacity = Number(range.value) / 100; ST.view.render(); } });
    range.addEventListener('change', () => change(p.id, (q) => R.setOpacity(q, Number(range.value) / 100), t('refpic.undo.opacity')));
    const where = el('select', { className: 'pc-select', disabled: off, 'data-refpic': 'place', 'aria-label': t('refpic.place_on') }, ...places(false).map(([k, label]) => el('option', { value: k }, label)));
    where.addEventListener('change', () => { if (where.value) replace(p.id, where.value); where.value = ''; });
    return el('div', { className: 'pc-refpic-row', 'data-refpic-row': p.id },
      el('div', { className: 'pc-refpic-line' }, el('strong', { className: 'pc-refpic-name' }, name(p)),
        btn('delete', '×', () => remove(p.id), { disabled: off, className: 'pc-btn btn-line btn-danger btn-xs-cc pc-btn-sm is-danger', 'aria-label': t('refpic.delete', { name: name(p) }), title: t('refpic.delete', { name: name(p) }) })),
      el('p', { className: 'pc-note' }, t('refpic.meta', { w: shownMm(p.width), h: shownMm(R.heightOf(p)), px: p.iw + ' × ' + p.ih })),
      el('div', { className: 'pc-refpic-line' },
        btn('hide', t(p.hidden ? 'refpic.show' : 'refpic.hide'), () => change(p.id, (q) => ({ ...q, hidden: !q.hidden }), t('refpic.undo.show')), { 'aria-pressed': String(p.hidden) }),
        btn('lock', t(p.locked ? 'refpic.unlock' : 'refpic.lock'), () => change(p.id, (q) => ({ ...q, locked: !q.locked }), t('refpic.undo.lock')), { 'aria-pressed': String(p.locked) })),
      el('label', { className: 'pc-refpic-line' }, el('span', {}, t('refpic.opacity')), range),
      el('div', { className: 'pc-refpic-line' },
        num('width', t('refpic.width'), p.width, (v) => change(p.id, (q) => R.setWidth(q, lengthMm(v)), t('refpic.undo.width'))),
        num('angle', t('refpic.angle'), p.angle, (v) => change(p.id, (q) => R.turnBy({ ...q, angle: 0 }, Number(String(v).replace(',', '.'))), t('refpic.undo.turn')))),
      el('div', { className: 'pc-refpic-line' },
        btn('turn', t('refpic.turn90'), () => change(p.id, (q) => R.turnBy(q, 90), t('refpic.undo.turn')), { disabled: off }),
        btn('fliph', t('refpic.flip_h'), () => change(p.id, (q) => R.flip(q, 'h'), t('refpic.undo.flip')), { disabled: off, 'aria-pressed': String(p.flipH) }),
        btn('flipv', t('refpic.flip_v'), () => change(p.id, (q) => R.flip(q, 'v'), t('refpic.undo.flip')), { disabled: off, 'aria-pressed': String(p.flipV) })),
      el('div', { className: 'pc-refpic-line' },
        btn('move', t('refpic.move'), () => doMove(p.id), { disabled: off }),
        btn('scale', t('refpic.scale'), () => doScale(p.id), { disabled: off, title: t('refpic.scale.title') }),
        btn('straighten', t('refpic.straighten'), () => doStraighten(p.id), { disabled: off, title: t('refpic.straighten.title') })),
      el('div', { className: 'pc-refpic-line' }, where));
  }
  function render() {
    if (!open || !shown()) { if (card) card.hidden = true; return; }
    if (!card) { card = el('div', { className: 'pc-measure pc-refpics', role: 'region', 'aria-label': t('refpic.title'), 'data-refpic-panel': '' }); stage.append(card); }
    card.hidden = false;
    if (picking) {   // while it waits for clicks the panel is small: the points can be anywhere on the picture
      card.replaceChildren(el('div', { className: 'pc-measure-head' }, el('strong', {}, t('refpic.title')), el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-refpic-stop': '', onclick: () => { endPicking(null); say(t('refpic.cancelled')); } }, t('refpic.stop'))),
        el('p', { className: 'pc-note', 'data-refpic-prompt': '' }, picking.hint(picking.pts.length)));
      return;
    }
    const scroll = card.scrollTop;
    const list = pics();
    const file = el('input', { type: 'file', accept: FILE_ACCEPT, hidden: true, 'data-refpic-file': '' });
    file.addEventListener('change', () => { const f = file.files[0]; file.value = ''; if (f) addFile(f); });
    const sel = el('select', { className: 'pc-select', 'data-refpic-plane': '', 'aria-label': t('refpic.plane.label') }, ...places(true).map(([k, label]) => el('option', { value: k }, label)));
    sel.value = places(true).some(([k]) => k === placeOn) ? placeOn : 'auto';
    placeOn = sel.value;
    sel.addEventListener('change', () => { placeOn = sel.value; });
    card.replaceChildren(...[
      el('div', { className: 'pc-measure-head' }, el('strong', {}, t('refpic.title')), el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', 'data-refpic-close': '', onclick: () => toggle(false) }, t('ui.measure.close'))),
      el('p', { className: 'pc-note' }, t('refpic.intro')),
      el('label', { className: 'pc-refpic-line' }, el('span', {}, t('refpic.plane.label')), sel),
      el('div', { className: 'pc-refpic-line' }, el('button', { type: 'button', className: 'pc-btn btn-plot btn-xs-cc pc-btn-sm is-primary', 'data-refpic-add': '', onclick: () => file.click() }, t('refpic.add')), file),
      list.length ? null : el('p', { className: 'pc-note', 'data-refpic-none': '' }, t('refpic.none')),
      ...list.map(row),
    ].filter(Boolean));
    card.scrollTop = scroll;
  }

  /** Called whenever the app redraws its tools: the pictures, the view and the panel follow the part, the mode and the workspace. */
  function sync(force = false) {
    const key = JSON.stringify([ST.part.refpics || null, ST.mode, ST.ws.id, ST.editing, !!ST.asmDraw?.active, planeFeatures().map((f) => [f.id, f.name])]);
    if (!force && key === seen && seenPart === ST.part) return;
    if (seenPart !== ST.part) { seenPart = ST.part; if (picking) endPicking(null); const n = takeDropped(); if (n) say(t('refpic.dropped', { n }), true); }
    seen = key;
    if (picking && (!find(picking.id) || ST.mode !== picking.mode || !shown())) { endPicking(null); return; }   // another tool took over
    draw(pics());
    render();
  }

  function toggle(on = !open) {
    open = on && true;
    if (!open && picking) endPicking(null);
    if (open && ST.ws.id !== 'design') { open = false; say(t('refpic.err.design'), true); }
    render();
    ctx.updateTools();
  }

  // ---- keys and the clipboard (only while the panel is open) ----
  const typing = (e) => { const x = e.target; return !!x && (x.tagName === 'INPUT' && x.type !== 'file' && x.type !== 'range' || x.tagName === 'TEXTAREA' || x.isContentEditable); };
  window.addEventListener('keydown', (e) => {
    if (document.querySelector('dialog[open]')) return;
    if (picking && e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); endPicking(null); say(t('refpic.cancelled')); return; }
    // Ctrl+V: let the browser's paste event happen (the app's own Paste would stop it); no picture there = the app's Paste as always
    if (open && shown() && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'v' && !typing(e)) e.stopImmediatePropagation();
  }, true);
  document.addEventListener('paste', (e) => {
    if (!open || !shown() || typing(e) || document.querySelector('dialog[open]')) return;
    const item = [...(e.clipboardData?.items || [])].find((i) => i.kind === 'file' && /^image\//.test(i.type));
    e.preventDefault();
    const f = item?.getAsFile();
    if (f) addFile(new File([f], t('refpic.pasted'), { type: f.type }));
    else ctx.run('paste');
  });

  // 0.14 MW.546: a picture file dropped on the view (panel open); the kind is read from its bytes in addFile
  stage.addEventListener('dragover', (e) => { if (open && shown() && [...(e.dataTransfer?.types || [])].includes('Files')) e.preventDefault(); });
  stage.addEventListener('drop', (e) => {
    if (!open || !shown() || !e.dataTransfer?.files?.length) return;
    e.preventDefault();
    addFile(e.dataTransfer.files[0]);
  });

  return { toggle, sync, underlay, group, pics, add: addFile, get open() { return open; }, get picking() { return picking ? picking.pts.length : null; } };
}

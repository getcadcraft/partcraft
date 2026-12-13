/* SPDX-License-Identifier: Apache-2.0 */
/**
 * decals-ui.js — MW.333: the Render workspace's Decals list and the picture work behind it (decals-pc.js is the data and the
 * geometry). Top level is DOM-free; pictures are decoded and drawn only when asked for.
 *
 *   pixelsFor(part) → (picId) → { w, h, data } | null      decoded pictures (filled by preparePictures)
 *   preparePictures(parts) → Promise                      decode what the parts' decals use
 *   loadFile(file) → Promise<{ name, w, h, src }>         PNG, JPEG or SVG (SVG drawn once, long side at most 4096)
 *   panel(host, K) → element                              the Decals block
 *   onPick(hit, host) → bool                              a face click while "Add decal", "Put on face" or "Copy to face" waits
 *   overlay(host)                                         the decals drawn on the model in the view
 *   clear()                                               the overlay removed (leaving Render)
 */
import * as DC from './decals-pc.js';
import * as PL from './decals-place.js';   // 0.15 MW.625: placed by hand in the view
import { t } from './i18n.js';

const PIX = new Map();   // picture key → { w, h, data } | null (decoding)
const keyOf = (id, p) => id + ':' + p.src.length + ':' + p.src.slice(-24);
export const pixelsFor = (part) => (id) => { const p = part?.decals?.pictures?.[id]; return p ? PIX.get(keyOf(id, p)) || null : null; };
export const _setPixels = (part, id, pix) => PIX.set(keyOf(id, part.decals.pictures[id]), pix);   // tests

async function decodeSrc(src) {
  const blob = await (await fetch(src)).blob();
  const bm = await createImageBitmap(blob);
  try {
    const cv = document.createElement('canvas'); cv.width = bm.width; cv.height = bm.height;
    const g = cv.getContext('2d', { willReadFrequently: true });
    g.drawImage(bm, 0, 0);
    return { w: bm.width, h: bm.height, data: g.getImageData(0, 0, bm.width, bm.height).data };
  } finally { bm.close?.(); }
}
export async function preparePictures(parts) {
  for (const part of parts) {
    for (const [id, p] of Object.entries(part?.decals?.pictures || {})) {
      const k = keyOf(id, p);
      if (PIX.get(k)) continue;
      try { PIX.set(k, await decodeSrc(p.src)); } catch { PIX.set(k, null); }
    }
  }
}

const KINDS = { 'image/png': 'png', 'image/jpeg': 'jpeg', 'image/svg+xml': 'svg' };
const readDataUrl = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
const fail = (code, vars = {}) => Object.assign(new Error(code), { code, vars });

export async function loadFile(file) {
  const kind = KINDS[file.type] || (/\.svg$/i.test(file.name) ? 'svg' : /\.png$/i.test(file.name) ? 'png' : /\.jpe?g$/i.test(file.name) ? 'jpeg' : null);
  if (!kind) throw fail('pcdecal.err.type');
  if (file.size > 20e6) throw fail('pcdecal.err.big');
  const url = URL.createObjectURL(kind === 'svg' && !file.type ? new Blob([file], { type: 'image/svg+xml' }) : file);
  try {
    const img = new Image();
    img.decoding = 'async';
    await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(fail('pcdecal.err.file')); img.src = url; });
    let w = img.naturalWidth || 300, h = img.naturalHeight || 150, scaled = false;
    if (kind === 'svg') { const k = Math.max(1, 2048 / Math.max(w, h)); w = Math.round(w * k); h = Math.round(h * k); }
    const cap = DC.cappedSize(w, h);
    scaled = cap.scaled;
    const cv = document.createElement('canvas'); cv.width = cap.w; cv.height = cap.h;
    cv.getContext('2d').drawImage(img, 0, 0, cap.w, cap.h);
    let src;
    if (kind === 'png' && !scaled && file.size <= 3e6) src = await readDataUrl(file);
    else src = cv.toDataURL(kind === 'jpeg' && !scaled && file.size <= 3e6 ? 'image/jpeg' : 'image/png');
    if (kind === 'jpeg' && !scaled && file.size <= 3e6) src = await readDataUrl(file);
    if (src.length > DC.MAX_SRC) throw fail('pcdecal.err.big');
    return { name: file.name.replace(/\.[^.]+$/, '').slice(0, 80), w: cap.w, h: cap.h, src, scaled };
  } finally { URL.revokeObjectURL(url); }
}

const S = { sel: null, pending: null, group: null, seen: '' };
export const _state = S;

function commitBlock(host, label, block) {
  host.commit(label, () => { if (block) host.part.decals = block; else delete host.part.decals; }, { rebuild: false });
}
const nameOf = (d) => d.name || t('pcdecal.unnamed');

function say(host, key, vars) { host.status(t(key, vars)); }

/** A pick of a face while something waits. → true when the click was used. */
export function onPick(hit, host) {
  const P = S.pending;
  if (!P) return false;
  if (!hit || hit.kind !== 'face') { say(host, 'pcdecal.pick.face'); return true; }
  const build = host.regen, fi = build?.mesh?.triFace ? build.mesh.triFace[hit.tri] : -1, F = build?.faces?.[fi];
  if (!F || typeof F.name !== 'string') { say(host, 'pcdecal.pick.named'); return true; }
  if (F.type !== 'plane' && F.type !== 'cylinder') { say(host, 'pcdecal.pick.kind'); return true; }
  const block = host.part.decals || null;
  S.pending = null;
  let r = null, label = '';
  if (P.kind === 'add') { r = DC.addDecal(block, P.pic, build, fi, P.pic.name); label = t('pcdecal.undo.add'); if (r) S.sel = r.id; }
  else if (P.kind === 'move') { const b = DC.moveToFace(block, P.id, build, fi); r = b && { block: b }; label = t('pcdecal.undo.move'); }
  else if (P.kind === 'copy') { r = DC.copyDecal(block, P.id, build, fi); label = t('pcdecal.undo.copy'); if (r) S.sel = r.id; }
  if (!r) { say(host, 'pcdecal.limit', { n: DC.LIMIT }); host.renderPanel(); return true; }
  commitBlock(host, label, r.block);
  host.renderPanel();
  return true;
}

function field(host, K, label, value, key, d, { min, max, data }) {
  return K.field(label, K.num(value, (v) => {
    const b = DC.updateDecal(host.part.decals, d.id, { [key]: v });
    if (b) { commitBlock(host, t('pcdecal.undo.edit', { name: nameOf(d) }), b); host.renderPanel(); }
  }, { min, max, data }));
}

export function panel(host, K, { readOnly = false } = {}) {
  const { el } = host, block = host.part?.decals || null;
  const box = el('div', { className: 'pc-block', dataset: { pcdecals: '' } }, el('h3', { className: 'pc-h' }, t('pcdecal.title')));
  if (readOnly) {
    box.append(el('p', { className: 'pc-note' }, t('pcdecal.assembly_note')));
    return box;
  }
  const fileIn = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/svg+xml,.png,.jpg,.jpeg,.svg', hidden: true, dataset: { pcdecalFile: '' } });
  fileIn.addEventListener('change', async () => {
    const f = fileIn.files?.[0];
    fileIn.value = '';
    if (!f) return;
    try {
      const pic = await loadFile(f);
      S.pending = { kind: 'add', pic };
      say(host, pic.scaled ? 'pcdecal.pick.scaled' : 'pcdecal.pick.go');
      host.renderPanel();
    } catch (e) { host.status(t(String(e.code || '').startsWith('pcdecal.') ? e.code : 'pcdecal.err.file', e.vars || {}), true); }
  });
  const add = K.btn(t('pcdecal.add'), () => fileIn.click(), 'pc-btn btn-plot btn-xs-cc is-primary', { dataset: { pcdecalAdd: '' } });
  box.append(fileIn, el('div', { className: 'pc-actions' }, add,
    ...(S.pending ? [K.btn(t('pcdecal.cancel'), () => { S.pending = null; host.renderPanel(); }, 'pc-btn btn-line btn-xs-cc', { dataset: { pcdecalCancel: '' } })] : [])));
  if (S.pending) box.append(el('p', { className: 'pc-note', role: 'status', dataset: { pcdecalWaiting: '' } }, t('pcdecal.waiting')));
  if (!block?.items.length) { box.append(el('p', { className: 'pc-note' }, t('pcdecal.none'))); return box; }
  const build = host.regen;
  for (const d of block.items) {
    const r = DC.resolve(d, build), open = S.sel === d.id;
    const row = el('div', { className: 'pc-props' + (open ? ' is-current' : ''), dataset: { pcdecal: d.id } });
    const nm = el('input', { type: 'text', className: 'pc-input', value: d.name, maxLength: 80, 'aria-label': t('pcdecal.name'), dataset: { pcdecalName: d.id } });
    nm.addEventListener('change', () => { const b = DC.updateDecal(host.part.decals, d.id, { name: nm.value }); if (b) { commitBlock(host, t('pcdecal.undo.rename'), b); host.renderPanel(); } });
    const pick = K.btn(open ? t('pcdecal.close') : t('pcdecal.edit'), () => { S.sel = open ? null : d.id; host.renderPanel(); }, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { pcdecalSelect: d.id } });
    const hide = K.check(t('pcdecal.hide'), !!d.hidden, (v) => { const b = DC.updateDecal(host.part.decals, d.id, { hidden: v }); if (b) { commitBlock(host, t(v ? 'pcdecal.undo.hide' : 'pcdecal.undo.show', { name: nameOf(d) }), b); host.renderPanel(); } }, { dataset: { pcdecalHide: d.id } });
    row.append(el('p', { className: 'pc-props-sub span' }, nm), pick, hide);
    if (!r.ok) row.append(el('p', { className: 'pc-note span', role: 'status', dataset: { pcdecalLost: d.id } }, t('pcdecal.lost')));
    if (open) {
      const f = (label, val, key, o) => row.append(...field(host, K, label, val, key, d, o));
      f(t('pcdecal.width'), d.width, 'width', { min: 0.01, max: 1e5, data: { pcdecalWidth: d.id } });
      f(t('pcdecal.height'), d.height, 'height', { min: 0.01, max: 1e5, data: { pcdecalHeight: d.id } });
      f(t('pcdecal.angle'), d.angle, 'angle', { min: -3600, max: 3600, data: { pcdecalAngle: d.id } });
      f(t('pcdecal.u'), d.u, 'u', { min: -1e6, max: 1e6, data: { pcdecalU: d.id } });
      f(t('pcdecal.v'), d.v, 'v', { min: -1e6, max: 1e6, data: { pcdecalV: d.id } });
      f(t('pcdecal.opacity'), d.opacity, 'opacity', { min: 0, max: 1, data: { pcdecalOpacity: d.id } });
      f(t('pcdecal.gloss'), d.gloss, 'gloss', { min: 0, max: 1, data: { pcdecalGloss: d.id } });
      row.append(K.check(t('pcdecal.over'), d.over, (v) => { const b = DC.updateDecal(host.part.decals, d.id, { over: v }); if (b) { commitBlock(host, t('pcdecal.undo.edit', { name: nameOf(d) }), b); host.renderPanel(); } }, { dataset: { pcdecalOver: d.id } }));
      row.append(el('p', { className: 'pc-note span' }, t('pcdecal.note')), el('p', { className: 'pc-note span', dataset: { pcdecalHand: '' } }, t('pcdecal.hand')));
      row.append(el('div', { className: 'pc-actions span' },
        K.btn(t('pcdecal.center'), () => { const b = DC.updateDecal(host.part.decals, d.id, { u: 0, v: 0 }); if (b) { commitBlock(host, t('pcdecal.undo.edit', { name: nameOf(d) }), b); host.renderPanel(); } }, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { pcdecalCenter: d.id } }),
        K.btn(t('pcdecal.duplicate'), () => { const c = DC.copyDecal(host.part.decals, d.id); if (!c) return say(host, 'pcdecal.limit', { n: DC.LIMIT }); S.sel = c.id; commitBlock(host, t('pcdecal.undo.copy'), c.block); host.renderPanel(); }, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { pcdecalDuplicate: d.id } }),
        K.btn(r.ok ? t('pcdecal.copy_to') : t('pcdecal.put_on'), () => { S.pending = { kind: r.ok ? 'copy' : 'move', id: d.id }; say(host, 'pcdecal.pick.go'); host.renderPanel(); }, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { pcdecalCopyTo: d.id } }),
        r.ok ? K.btn(t('pcdecal.move_to'), () => { S.pending = { kind: 'move', id: d.id }; say(host, 'pcdecal.pick.go'); host.renderPanel(); }, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { pcdecalMoveTo: d.id } }) : '',
        K.btn(t('pcdecal.remove'), () => { commitBlock(host, t('pcdecal.undo.remove', { name: nameOf(d) }), DC.removeDecal(host.part.decals, d.id)); if (S.sel === d.id) S.sel = null; host.renderPanel(); }, 'pc-btn btn-line btn-xs-cc pc-btn-sm', { dataset: { pcdecalRemove: d.id } })));
    }
    box.append(row);
  }
  return box;
}

// ---------------------------------------------------------------- the view: each decal drawn on its face
export function clear() { PL.clear(); clearGroup(); }
function clearGroup() {
  if (!S.group) return;
  S.group.removeFromParent?.();
  S.group.traverse?.((o) => { o.geometry?.dispose?.(); o.material?.map?.dispose?.(); o.material?.dispose?.(); });
  S.group = null; S.seen = '';
}
export async function overlay(host) {
  PL.setRedraw((h) => { S.seen = ''; overlay(h); });
  await overlayDraw(host);
  PL.sync(host, S);
}
async function overlayDraw(host) {
  const part = host.part, build = host.regen, THREE = host.THREE;
  if (host.mode === 'assembly' || !THREE || !host.view?.scene) return clearGroup();
  const items = (part?.decals?.items || []).filter((d) => !d.hidden);
  if (!items.length || !build?.mesh?.triFace) return clearGroup();
  await preparePictures([part]);
  const sig = JSON.stringify(part.decals) + '|' + (build.mesh.positions.length) + '|' + (build.mesh.positions[0] || 0) + '|' + build.faces?.length;
  if (S.group && S.seen === sig) return;
  clearGroup();
  const g = new THREE.Group(); g.name = 'pc-decals';
  const pix = pixelsFor(part);
  let big = 0;
  for (let i = 0; i < build.mesh.positions.length; i += 7) big = Math.max(big, Math.abs(build.mesh.positions[i]));
  for (const d of items) {
    const px = pix(d.pic), r = DC.resolve(d, build);
    if (!px || !r.ok) continue;
    const geo = DC.decalGeometry(DC.placed(d, r.frame), build, r.fi, Math.max(0.005, big * 2e-4) * (d.over ? 2 : 1));
    if (!geo.n) continue;
    const uv = new Float32Array(geo.uv.length);
    for (let i = 0; i < uv.length; i += 2) { uv[i] = geo.uv[i] / (d.width / 1000); uv[i + 1] = geo.uv[i + 1] / (d.height / 1000); }
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.BufferAttribute(geo.pos, 3));
    bg.setAttribute('normal', new THREE.BufferAttribute(geo.nor, 3));
    bg.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const cv = document.createElement('canvas'); cv.width = px.w; cv.height = px.h;
    cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px.data), px.w, px.h), 0, 0);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: d.opacity, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const m = new THREE.Mesh(bg, mat);
    m.userData.noPick = true; m.raycast = () => {};
    g.add(m);
  }
  host.view.scene.add(g);
  S.group = g; S.seen = sig;
  host.view.render?.();
}

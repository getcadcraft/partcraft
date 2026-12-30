/* SPDX-License-Identifier: Apache-2.0 */
/**
 * named-views.js — views saved by name in a part or an assembly (0.14 MW.160). DOM-free.
 *
 *   doc.savedViews = [{ id: 'v1', name, cam: { eye, target, up, half, lens: 'parallel' | 'perspective' },
 *                       hide: { bodies: [ids], sketches: [ids], planes: bool } }]
 *
 * cam: eye and target are points in the model (mm); up is the direction that points up on the screen; half is half the height
 * of what the view shows, in mm (the zoom, independent of the window). PartCraft draws parallel projection only, so it writes
 * lens 'parallel'. hide.bodies are body ids in a part and instance ids in an assembly.
 *
 * The key is `savedViews` and not `views` because an assembly's `views` already holds its exploded views.
 * A document with no saved views has no key, so an older file reads and writes as before. No file version: an older
 * PartCraft opens the file without the key.
 */
import { slerpView } from './viewcube.js';

export const MAX_VIEWS = 100, NAME_MAX = 80, MAX_HIDDEN = 50000;
const ID = /^v[1-9]\d{0,8}$/;

export const cleanName = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, NAME_MAX);
export const listViews = (doc) => doc?.savedViews || [];
export const findView = (doc, id) => listViews(doc).find((v) => v.id === id) || null;
/** 0.16 MW.1385: the view with this name (spaces around it and capitals do not matter), or null. */
export function findViewByName(doc, name) {
  const want = cleanName(name).toLocaleLowerCase();
  return (want && listViews(doc).find((v) => cleanName(v.name).toLocaleLowerCase() === want)) || null;
}
/** 0.16 MW.1385: what the other open parts answered to "show this view" → { own, camera, busy }; anything else is not counted. */
export function countAnswers(list) {
  const out = { own: 0, camera: 0, busy: 0 };
  for (const a of list) { if (a === 'shown') out.own++; else if (a === 'camera') out.camera++; else if (a === 'busy') out.busy++; }
  return out;
}

const sameName = (a, b) => a.toLocaleLowerCase() === b.toLocaleLowerCase();
const taken = (list, name, except) => list.some((v) => v.id !== except && sameName(v.name, name));
/** `name`, or when another view has it, `name 2`, `name 3` … (kept within NAME_MAX). */
export function uniqueName(doc, name, except = null) {
  const base = cleanName(name), list = listViews(doc);
  if (!base || !taken(list, base, except)) return base;
  for (let n = 2; ; n++) {
    const tail = ' ' + n, next = base.slice(0, NAME_MAX - tail.length) + tail;
    if (!taken(list, next, except)) return next;
  }
}
/** The name offered for a new view: its place in the list, "View 1", "View 2" …, or the next number no view has. */
export function defaultName(doc, word) {
  for (let n = listViews(doc).length + 1; ; n++) { const name = cleanName(word(n)); if (!taken(listViews(doc), name, null)) return name; }
}

const copyCam = (c) => ({ eye: [...c.eye], target: [...c.target], up: [...c.up], half: c.half, lens: c.lens === 'perspective' ? 'perspective' : 'parallel' });
const copyHide = (h) => ({ bodies: [...(h?.bodies || [])], sketches: [...(h?.sketches || [])], planes: h?.planes === true });

/** A new view at the end of the list → the view, or null when the list is full or the name is empty. */
export function addView(doc, { name, cam, hide }) {
  const list = listViews(doc);
  const nm = uniqueName(doc, name);
  if (list.length >= MAX_VIEWS || !nm || !goodCam(cam)) return null;
  const id = 'v' + (list.reduce((m, v) => Math.max(m, +v.id.slice(1)), 0) + 1);
  const view = { id, name: nm, cam: copyCam(cam), hide: copyHide(hide) };
  (doc.savedViews || (doc.savedViews = [])).push(view);
  return view;
}
export function renameView(doc, id, name) {
  const v = findView(doc, id), nm = uniqueName(doc, name, id);
  if (!v || !nm || nm === v.name) return false;
  v.name = nm;
  return true;
}
/** "Update to what I see now": the camera and the hidden set, the name stays. */
export function updateView(doc, id, { cam, hide }) {
  const v = findView(doc, id);
  if (!v || !goodCam(cam)) return false;
  v.cam = copyCam(cam); v.hide = copyHide(hide);
  return true;
}
/** Move a view up (-1) or down (+1) the list; the first four answer to the keys. */
export function moveView(doc, id, by) {
  const list = listViews(doc), i = list.findIndex((v) => v.id === id), j = i + by;
  if (i < 0 || j < 0 || j >= list.length) return false;
  [list[i], list[j]] = [list[j], list[i]];
  return true;
}
export function removeView(doc, id) {
  const list = listViews(doc), i = list.findIndex((v) => v.id === id);
  if (i < 0) return false;
  if (doc.homeView?.view === id) doc.homeView = { cam: copyCam(list[i].cam) };   // MW.664: the home view stays where it was
  list.splice(i, 1);
  if (doc.exportSavedView === id) delete doc.exportSavedView;   // MW.1272
  if (!list.length) delete doc.savedViews;
  return true;
}

/** Drop the ids of bodies and sketches that no longer exist (a test per kind: id → boolean); the views stay. */
export function cleanViews(doc, { body = null, sketch = null } = {}) {
  for (const v of listViews(doc)) {
    if (body) v.hide.bodies = v.hide.bodies.filter(body);
    if (sketch) v.hide.sketches = v.hide.sketches.filter(sketch);
  }
  return doc;
}

const num = (x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) < 1e12;
const vec = (a) => Array.isArray(a) && a.length === 3 && a.every(num);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** A camera that can be put on screen: finite numbers, eye away from the target, up not along the line of sight. */
export function goodCam(c) {
  if (!c || typeof c !== 'object' || !vec(c.eye) || !vec(c.target) || !vec(c.up) || !num(c.half) || !(c.half > 0)) return false;
  if (c.lens !== undefined && c.lens !== 'parallel' && c.lens !== 'perspective') return false;
  const d = sub(c.target, c.eye), l = Math.hypot(...d), u = Math.hypot(...c.up);
  return l > 1e-9 && u > 1e-9 && Math.hypot(...cross(d, c.up)) > 1e-6 * l * u;
}

/**
 * The list of an opened file → { views, bad }. A list that is not right (not a list, over MAX_VIEWS, a name over NAME_MAX,
 * a number that is not finite …) is dropped whole: { views: [], bad: true }; the document still opens.
 */
export function readViews(raw) {
  const bad = { views: [], bad: true };
  if (raw === undefined || raw === null) return { views: [], bad: false };
  if (!Array.isArray(raw) || raw.length > MAX_VIEWS) return bad;
  const ids = (a) => Array.isArray(a) && a.length <= MAX_HIDDEN && a.every((x) => typeof x === 'string' && x.length > 0 && x.length <= 400);
  const doc = { savedViews: [] }, seen = new Set();
  for (const v of raw) {
    if (!v || typeof v !== 'object' || !ID.test(v.id) || seen.has(v.id) || typeof v.name !== 'string' || v.name.length > NAME_MAX || !cleanName(v.name) || !goodCam(v.cam)) return bad;
    if (!v.hide || typeof v.hide !== 'object' || !ids(v.hide.bodies) || !ids(v.hide.sketches) || typeof v.hide.planes !== 'boolean') return bad;
    seen.add(v.id);
    doc.savedViews.push({ id: v.id, name: uniqueName(doc, v.name), cam: copyCam(v.cam), hide: copyHide(v.hide) });
  }
  return { views: doc.savedViews, bad: false };
}

// ---------------------------------------------------------------- views to a file and into another document (0.16 MW.1132)
/*
 * { format: 'partcraft-views', version: 1, print, views: [...] }. `print` says which document the views were made in: a hash of
 * its step ids, kinds and names (an assembly: its instance ids). Nothing in a part names it for good, so the print is the best
 * test there is: only when it equals the target's print are the hidden ids kept (otherwise the same id could hide another body).
 */
export const FILE_FORMAT = 'partcraft-views', FILE_VERSION = 1;
export function docPrint(doc) {
  const rows = doc?.features ? doc.features.map((f) => f.id + ':' + f.type + ':' + (f.name || '')) : (doc?.instances || []).map((i) => i.id + ':' + (i.name || i.part || ''));
  let h = 0x811c9dc5;
  for (const ch of rows.join('|')) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return (doc?.features ? 'p' : 'a') + rows.length + '-' + h.toString(16);
}
export function viewsFile(doc) {
  return { format: FILE_FORMAT, version: FILE_VERSION, print: docPrint(doc), views: listViews(doc).map((v) => ({ id: v.id, name: v.name, cam: copyCam(v.cam), hide: copyHide(v.hide) })) };
}
/** An opened views file (parsed JSON) → { ok: true, views, print } or { ok: false, why: lang key }. Nothing is half read. */
export function readViewsFile(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw.format !== FILE_FORMAT) return { ok: false, why: 'namedviews.file.not_views' };
  if (raw.version !== FILE_VERSION) return { ok: false, why: 'namedviews.file.version' };
  if (!Array.isArray(raw.views)) return { ok: false, why: 'namedviews.file.damaged' };
  if (raw.views.length > MAX_VIEWS) return { ok: false, why: 'namedviews.file.too_many' };
  const r = readViews(raw.views);
  if (r.bad) return { ok: false, why: 'namedviews.file.damaged' };
  const print = typeof raw.print === 'string' && raw.print.length <= 80 ? raw.print : '';
  return { ok: true, views: r.views, print };
}
/**
 * Add views (as read by readViews / readViewsFile) to a document. Names that exist get " 2"; ids are new. `same` = the views
 * were made in this very document: only then are the hidden lists kept (ids the document does not have are left out and
 * counted); otherwise they are dropped and the cameras and the planes flag come through.
 * body / sketch: id → boolean, the document's own ids. → { added, left, dropped, full } (full = views not added: the list is at MAX_VIEWS).
 */
export function mergeViews(doc, views, { body = () => false, sketch = () => false, same = false } = {}) {
  const out = { added: [], left: 0, dropped: false, full: 0 };
  for (const v of views) {
    if (listViews(doc).length >= MAX_VIEWS) { out.full++; continue; }
    let bodies = [], sketches = [];
    if (same) {
      bodies = v.hide.bodies.filter(body); sketches = v.hide.sketches.filter(sketch);
      out.left += (v.hide.bodies.length - bodies.length) + (v.hide.sketches.length - sketches.length);
    } else if (v.hide.bodies.length || v.hide.sketches.length) out.dropped = true;
    const made = addView(doc, { name: v.name, cam: v.cam, hide: { bodies, sketches, planes: v.hide.planes } });
    if (made) out.added.push(made.id);
  }
  return out;
}
/** Take views added by mergeViews away again (an undo done by hand in tests). */
export const removeMany = (doc, ids) => { for (const id of ids) removeView(doc, id); };

// ---------------------------------------------------------------- the home view (MW.664)
/*
 * doc.homeView = { cam } (a camera of its own) or { view: 'v1' } (a saved view: the home view follows it). No key = the
 * isometric view fitted, as before. Only the camera is used; what is hidden stays as it is. No file version, like savedViews.
 */
/** The camera of the home view, or null when the document has none (or names a view it does not have). */
export function homeCam(doc) {
  const h = doc?.homeView;
  if (!h) return null;
  if (h.view) return findView(doc, h.view)?.cam || null;
  return goodCam(h.cam) ? h.cam : null;
}
export function setHomeCam(doc, cam) {
  if (!goodCam(cam)) return false;
  doc.homeView = { cam: copyCam(cam) };
  return true;
}
export function setHomeView(doc, id) {
  if (!findView(doc, id)) return false;
  doc.homeView = { view: id };
  return true;
}
export function clearHome(doc) {
  if (!doc?.homeView) return false;
  delete doc.homeView;
  return true;
}
/** The home view of an opened file (doc.savedViews already read) → { home, bad }. A damaged one is left out. */
export function readHome(raw, doc) {
  if (raw === undefined || raw === null) return { home: null, bad: false };
  if (typeof raw === 'object' && typeof raw.view === 'string' && findView(doc, raw.view)) return { home: { view: raw.view }, bad: false };
  if (typeof raw === 'object' && goodCam(raw.cam)) return { home: { cam: copyCam(raw.cam) }, bad: false };
  return { home: null, bad: true };
}

// ---------------------------------------------------------------- the move from one camera to another
/** { dir (from the eye to the target), up, target, half } of a stored camera. */
export function camFrame(c) {
  const d = sub(c.target, c.eye), l = Math.hypot(...d);
  return { dir: d.map((x) => x / l), up: [...c.up], target: [...c.target], half: c.half };
}
/**
 * The frame part-way (t = 0…1, eased) from frame a to frame b: the view turns along the shortest rotation, the middle
 * of the view slides, and the zoom changes by the same factor each step.
 */
export function blendFrame(a, b, t) {
  if (t >= 1) return { dir: [...b.dir], up: [...b.up], target: [...b.target], half: b.half };
  const s = t <= 0 ? 0 : t * t * (3 - 2 * t);   // the same easing slerpView applies to the turn
  const turn = slerpView(a, b, t);
  return { dir: turn.dir, up: turn.up, target: a.target.map((x, i) => x + (b.target[i] - x) * s), half: a.half * Math.pow(b.half / a.half, s) };
}

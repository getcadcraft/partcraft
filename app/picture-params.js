/* SPDX-License-Identifier: Apache-2.0 */
/**
 * picture-params.js — 0.15 MW.690: the picture parameter (DOM-free; Node tests read it). A picture parameter holds named SVG
 * drawings, one of them chosen. It is not a number: no formula may use it.
 *
 *   part.picParams = [{ name, items: [{ name, svg }], chosen (index into items), follow? (formula of number parameters) }]
 *
 *   `follow`, when set, is worked out from the number parameters and gives the number of the drawing (1 = the first), so the
 *   choice can follow a condition: if(width > 60, 2, 1). `chosen` is what is used while it is absent or gives no usable number.
 *
 * Two uses:
 *   feature.picture = '<name>' (Emboss, Extrude)   the feature's sketch gives the plane and the box; the chosen drawing is
 *       fitted into the box (proportions kept, centred) each time the part is built (pictureSketch). Nothing is stored in the
 *       sketch, so switching back to the sketch's own shapes loses nothing.
 *   sketch.pictures = [{ param, cx, cy, w, h, angle, flipH, flipV, ids, key }]   curves put into a sketch from the parameter.
 *       syncSketchPictures swaps them (same place, same box) when the chosen drawing changes.
 */
import { evaluateVars, nameProblem, sharedOnly } from './params.js';
import { parse, evaluate, renameIn } from './expr.js';
import * as S from './sketch.js';
import { readSvg, addSvg, boundsOf, strokeCurves, placeTransform, ap } from './sketch-svg.js';
import { t } from './i18n.js';

export const PIC_LIMITS = Object.freeze({ params: 20, items: 30, svg: 2 * 1024 * 1024, total: 12 * 1024 * 1024, label: 60, curves: 4000 });
export const PICTURE_FEATURES = ['extrude', 'emboss'];

export const picList = (part) => part?.picParams || [];
export const picByName = (part, name) => picList(part).find((p) => p.name === name) || null;
export const usesPictures = (part) => picList(part).length > 0 || (part.features || []).some((f) => !!f.picture || !!f.sketch?.pictures?.length);

const cleanLabel = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, PIC_LIMITS.label);
/** A label for a drawing that no other drawing of the parameter has. */
export function freeLabel(items, wanted) {
  const base = cleanLabel(wanted) || t('picparam.drawing_n', { n: items.length + 1 });
  let name = base;
  for (let i = 2; items.some((x) => x.name.toLowerCase() === name.toLowerCase()); i++) name = `${base.slice(0, PIC_LIMITS.label - 6)} (${i})`;
  return name;
}

/** Why `name` cannot name a picture parameter, or null. `self`: the parameter being renamed. */
export function picNameProblem(part, name, self = null) {
  const bad = nameProblem(name);
  if (bad) return bad;
  const p = part.params;
  if (p && (p.vars.some((v) => v.name === name) || sharedOnly(p).some((v) => v.name === name))) return t('param.there_already_parameter_called', { name });
  if (picList(part).some((q) => q !== self && q.name === name)) return t('param.there_already_parameter_called', { name });
  return null;
}

/** The sentence when a formula names a picture parameter, or null. */
export function picUseProblem(part, src) {
  if (!picList(part).length) return null;
  const r = parse(String(src ?? ''));
  if (!r.ok) return null;
  const hit = r.uses.find((n) => picByName(part, n));
  return hit ? t('picparam.err.in_formula', { name: hit }) : null;
}

/** The formulas of a parameter table (variables and equations) that name a picture parameter → the sentence, or null. */
export function picUseInParams(part, params) {
  for (const v of params?.vars || []) {
    if (picByName(part, v.name)) return t('param.there_already_parameter_called', { name: v.name });
    const bad = picUseProblem(part, v.expr);
    if (bad) return bad;
  }
  for (const l of params?.links || []) { const bad = picUseProblem(part, l.expr); if (bad) return bad; }
  return null;
}

/** The number parameters a Follows formula uses. */
export const followUses = (pp) => { if (!pp.follow) return []; const r = parse(pp.follow); return r.ok ? r.uses : []; };

/** Why a Follows formula cannot be used (it must parse, and name only number parameters), or null. */
export function followProblem(part, src) {
  const own = picUseProblem(part, src);
  if (own) return own;
  const values = part.params ? evaluateVars(part.params).values : new Map();
  const r = parse(src, [...values.keys()]);
  if (!r.ok) return r.error;
  try { evaluate(r.ast, values); } catch (e) { return e.message; }
  return null;
}

/** The drawing in use: { index, item, why } — `why` says why a Follows formula was not used (null when it was, or is absent). */
export function choiceOf(part, pp) {
  const last = pp.items.length - 1;
  const own = Math.min(Math.max(0, pp.chosen | 0), Math.max(0, last));
  if (!pp.follow) return { index: own, item: pp.items[own] || null, why: null };
  const why = (w) => ({ index: own, item: pp.items[own] || null, why: w });
  const values = part.params ? evaluateVars(part.params).values : new Map();
  const r = parse(pp.follow, [...values.keys()]);
  if (!r.ok) return why(r.error);
  let v;
  try { v = evaluate(r.ast, values); } catch (e) { return why(e.message); }
  const n = Math.round(v);
  if (!Number.isFinite(v) || Math.abs(v - n) > 1e-9 || n < 1 || n > pp.items.length) return why(t('picparam.err.follow_range', { name: pp.name, n: pp.items.length, value: String(Number(Number(v).toPrecision(12))) }));
  return { index: n - 1, item: pp.items[n - 1], why: null };
}

// ---------------------------------------------------------------- the drawing

function hash(s) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  return (h2 >>> 0).toString(36) + (h1 >>> 0).toString(36) + ':' + s.length;
}

const READ = new Map();   // svg hash → the read drawing (a drawing is read once, not at every rebuild)
/** The read drawing: its curves (outlines of lines that have no fill among them), their box. Throws in words. */
export function readDrawingSvg(svg) {
  const key = hash(svg);
  let d = READ.get(key);
  if (d) return d;
  const data = readSvg(svg);
  const lines = (data.strokes || []).filter((s) => !s.fill);   // a filled shape keeps its own outline: only bare lines get a width
  const use = { ...data, strokes: lines };
  const curves = lines.length ? strokeCurves(use).curves : data.curves;
  if (!curves.length) throw new Error(t('picparam.err.no_shapes'));
  if (curves.length > PIC_LIMITS.curves) throw new Error(t('picparam.err.too_many_shapes', { n: curves.length, max: PIC_LIMITS.curves }));
  const box = boundsOf(curves);
  d = { data: use, box, strokes: lines.length > 0, texts: (data.texts || []).length };
  if (!(box.x1 > box.x0) || !(box.y1 > box.y0)) throw new Error(t('picparam.err.flat'));
  READ.set(key, d);
  if (READ.size > 40) READ.delete(READ.keys().next().value);
  return d;
}

/** A file's text as a drawing of a parameter: { ok, item, open (lines that do not close), texts } | { ok: false, error }. */
export function makeDrawing(part, items, label, svg) {
  if (typeof svg !== 'string' || svg.length > PIC_LIMITS.svg) return { ok: false, error: t('picparam.err.too_big', { mb: PIC_LIMITS.svg / 1048576 }) };
  const total = picList(part).reduce((a, p) => a + p.items.reduce((b, x) => b + x.svg.length, 0), 0) + svg.length;
  if (total > PIC_LIMITS.total) return { ok: false, error: t('picparam.err.total', { mb: PIC_LIMITS.total / 1048576 }) };
  let d;
  try { d = readDrawingSvg(svg); } catch (e) { return { ok: false, error: e.message }; }
  const sk = S.newSketch();
  addSvg(sk, d.data, [0, 0], null, { strokes: d.strokes });
  return { ok: true, item: { name: freeLabel(items, label), svg }, open: !!S.profile(sk, 16).error, texts: d.texts };
}

/** The key of what a picture parameter draws just now (name, drawing), for rebuild checkpoints and sketch copies. */
export function pictureKey(part, name) {
  const pp = picByName(part, name);
  if (!pp) return name + ':-';
  const c = choiceOf(part, pp);
  return name + ':' + (c.item ? hash(c.item.svg) : '-') + (c.why || '');
}

/** The box of a sketch's own closed shapes → { x0, y0, x1, y1 } or null. */
export function sketchBox(sk, resolution) {
  const pr = S.profile(sk, resolution);
  if (pr.error || !pr.loops.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const l of pr.loops) for (const [x, y] of l) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 > x0 && y1 > y0 ? { x0, y0, x1, y1 } : null;
}

/** The drawing fitted into the box (proportions kept, centred) as a sketch of its own. */
export function fittedSketch(svg, box) {
  const d = readDrawingSvg(svg);
  const aw = d.box.x1 - d.box.x0, ah = d.box.y1 - d.box.y0;
  const s = Math.min((box.x1 - box.x0) / aw, (box.y1 - box.y0) / ah);
  const at = [(box.x0 + box.x1) / 2 - s * (d.box.x0 + d.box.x1) / 2, (box.y0 + box.y1) / 2 - s * (d.box.y0 + d.box.y1) / 2];
  const sk = S.newSketch();
  addSvg(sk, d.data, at, s * d.data.size.w, { strokes: d.strokes });
  return sk;
}

/**
 * What an Emboss or Extrude with `picture` builds from, in place of its sketch `sk`: { sk } or { error }.
 */
export function pictureSketch(part, f, sk) {
  const pp = picByName(part, f.picture);
  if (!pp) return { error: t('picparam.err.gone', { name: f.picture }) };
  const c = choiceOf(part, pp);
  if (c.why) return { error: t('picparam.err.follow', { name: pp.name, why: c.why }) };
  if (!c.item) return { error: t('picparam.err.empty', { name: pp.name }) };
  const box = sketchBox(sk, part.resolution);
  if (!box) return { error: t('picparam.err.no_box', { name: pp.name }) };
  let out;
  try { out = fittedSketch(c.item.svg, box); } catch (e) { return { error: t('picparam.err.drawing', { drawing: c.item.name, name: pp.name, why: e.message }) }; }
  if (S.profile(out, part.resolution).error) return { error: t('picparam.err.open', { drawing: c.item.name, name: pp.name }) };
  return { sk: out };
}

/** The kernels' one call: the feature and sketch to build from (regions of the sketch's own shapes do not apply to a drawing). */
export function picturedFeature(part, f, sk, fail) {
  const r = pictureSketch(part, f, sk);
  if (r.error) fail(r.error);
  return { f: f.regions ? { ...f, regions: null } : f, sk: r.sk };
}

// ---------------------------------------------------------------- curves kept in a sketch

/**
 * Put the chosen drawing of `name` into the sketch at the place the person clicked, as sketch-svg addSvg does, and remember
 * it so that it can be swapped. Returns addSvg's result.
 */
export function insertPicture(sk, part, name, data, at, width, { angle = 0, flipH = false, flipV = false } = {}) {
  const pp = picByName(part, name);
  const c = pp && choiceOf(part, pp);
  if (!c?.item) throw new Error(t('picparam.err.gone', { name }));
  const d = readDrawingSvg(c.item.svg);
  const r = addSvg(sk, d.data, at, width, { angle, flipH, flipV, strokes: d.strokes });
  const s = width / d.data.size.w;
  const M = placeTransform(d.data, at, width, angle, flipH, flipV);
  const mid = ap(M, [(d.box.x0 + d.box.x1) / 2, (d.box.y0 + d.box.y1) / 2]);
  (sk.pictures ||= []).push({ param: name, cx: mid[0], cy: mid[1], w: (d.box.x1 - d.box.x0) * s, h: (d.box.y1 - d.box.y0) * s, angle, flipH, flipV, ids: [...r.ids], key: hash(c.item.svg) });
  return r;
}

/** Swap every sketch's picture curves whose drawing is not the chosen one. → how many were swapped. Mutates the part. */
export function syncSketchPictures(part) {
  let n = 0;
  for (const f of part.features || []) {
    const sk = f.sketch;
    if (!sk?.pictures?.length) continue;
    const have = new Set(sk.entities.map((e) => e.id));
    sk.pictures = sk.pictures.filter((slot) => slot.ids.some((id) => have.has(id)));   // every curve deleted: the link goes with them
    for (const slot of sk.pictures) {
      const pp = picByName(part, slot.param), c = pp && choiceOf(part, pp);
      if (!c?.item) continue;
      const key = hash(c.item.svg);
      if (key === slot.key) continue;
      let d;
      try { d = readDrawingSvg(c.item.svg); } catch { continue; }
      const aw = d.box.x1 - d.box.x0, ah = d.box.y1 - d.box.y0;
      const s = Math.min(slot.w / aw, slot.h / ah), width = s * d.data.size.w;
      const M = placeTransform(d.data, [0, 0], width, slot.angle, slot.flipH, slot.flipV);
      const mid = ap(M, [(d.box.x0 + d.box.x1) / 2, (d.box.y0 + d.box.y1) / 2]);
      S.removeEntities(sk, slot.ids);
      const r = addSvg(sk, d.data, [slot.cx - mid[0], slot.cy - mid[1]], width, { angle: slot.angle, flipH: slot.flipH, flipV: slot.flipV, strokes: d.strokes });
      slot.ids = [...r.ids];
      slot.key = key;
      n++;
    }
    if (!sk.pictures.length) delete sk.pictures;
  }
  return n;
}

// ---------------------------------------------------------------- edits (mutate the part; callers wrap them in one undo step)

/** The features and sketches that use a picture parameter, by name. */
export const picUsers = (part, name) => (part.features || []).filter((f) => f.picture === name || f.sketch?.pictures?.some((s) => s.param === name)).map((f) => f.name);

export function renamePicture(part, from, to) {
  const pp = picByName(part, from);
  if (!pp) return { ok: false, error: t('picparam.err.gone', { name: from }) };
  const bad = picNameProblem(part, to, pp);
  if (bad) return { ok: false, error: bad };
  pp.name = to;
  for (const f of part.features || []) {
    if (f.picture === from) f.picture = to;
    for (const s of f.sketch?.pictures || []) if (s.param === from) s.param = to;
  }
  return { ok: true };
}

export function removePicture(part, name) {
  const users = picUsers(part, name);
  if (users.length) return { ok: false, error: t('param.is_used_by', { name, v: users.join(', ') }) };
  part.picParams = picList(part).filter((p) => p.name !== name);
  if (!part.picParams.length) delete part.picParams;
  return { ok: true };
}

export function removeDrawing(part, name, index) {
  const pp = picByName(part, name);
  if (!pp?.items[index]) return { ok: false, error: t('picparam.err.gone', { name }) };
  if (pp.items.length === 1) return { ok: false, error: t('picparam.err.last', { name }) };
  pp.items.splice(index, 1);
  if (pp.chosen > index || pp.chosen >= pp.items.length) pp.chosen = Math.max(0, pp.chosen - 1);
  return { ok: true };
}

/** A renamed number parameter keeps its place in every Follows formula. */
export function renameInFollows(part, from, to) { for (const p of picList(part)) if (p.follow) p.follow = renameIn(p.follow, from, to); }

// ---------------------------------------------------------------- the file

/** Untrusted part.picParams → clean list (or throws). */
export function readPicParams(raw, part) {
  const bad = () => new Error(t('picparam.err.file'));
  if (!Array.isArray(raw) || raw.length > PIC_LIMITS.params) throw bad();
  const out = [], holder = { params: part.params, picParams: out };
  let total = 0;
  for (const p of raw) {
    if (!p || typeof p !== 'object' || picNameProblem(holder, p.name) || !Array.isArray(p.items) || !p.items.length || p.items.length > PIC_LIMITS.items) throw bad();
    const items = p.items.map((x) => {
      if (!x || typeof x.svg !== 'string' || x.svg.length > PIC_LIMITS.svg || !/<(?:[\w.-]+:)?svg\b/i.test(x.svg)) throw bad();
      total += x.svg.length;
      return { name: cleanLabel(x.name) || '?', svg: x.svg };
    });
    if (total > PIC_LIMITS.total) throw bad();
    const clean = { name: p.name, items, chosen: Number.isInteger(p.chosen) && p.chosen >= 0 && p.chosen < items.length ? p.chosen : 0 };
    if (typeof p.follow === 'string' && p.follow.trim() && p.follow.length <= 1000 && parse(p.follow).ok) clean.follow = p.follow;
    out.push(clean);
  }
  return out;
}

/** A sketch's picture links from a file: those that name a parameter of the part and curves of the sketch. */
export function readSlots(raw, sk, part) {
  if (!Array.isArray(raw)) return;
  const have = new Set(sk.entities.map((e) => e.id)), num = (x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 1e9;
  const slots = raw.slice(0, 100).filter((s) => s && picByName(part, s.param) && [s.cx, s.cy, s.w, s.h, s.angle].every(num) && s.w > 0 && s.h > 0 && Array.isArray(s.ids) && typeof s.key === 'string' && s.key.length <= 80)
    .map((s) => ({ param: s.param, cx: s.cx, cy: s.cy, w: s.w, h: s.h, angle: s.angle, flipH: s.flipH === true, flipV: s.flipV === true, ids: s.ids.filter((id) => have.has(id)), key: s.key }));
  if (slots.length) sk.pictures = slots;
}

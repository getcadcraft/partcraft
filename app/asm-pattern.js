/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-pattern.js — component patterns in an assembly (0.13 MW.9; DOM-free). One source part is repeated along a line or around an
 * axis; the copies are ordinary instances (so the parts list, the BOM, the exports, hiding and colours work on them as on any part),
 * each marked `pat: <pattern id>`, and one pattern record says how they are laid out:
 *   asm.patterns = [{ id: 'a<n>', name, source: instance id, kind: 'linear' | 'circular', count (the source counts: 5 = the source + 4 copies),
 *                     linear:   dir: [x,y,z] (a direction in the assembly's axes), spacing (mm, from one copy to the next)
 *                     circular: axisPoint: [x,y,z], axisDir: [x,y,z], angle (degrees: 360 = round the full circle, count equal steps;
 *                               less = from the source through that angle, count - 1 steps),
 *                     copies: [instance ids, in order: copies[k] is copy number k + 1] }]
 * A file with patterns is assembly file version 10 (assembly.js fileVersion; the released reader stops at 9 and refuses it by number).
 *
 * Rules (the help says the same):
 *   - The copies are placed by the pattern from where the SOURCE is placed (through its joints, or by hand), so they follow it when
 *     it moves, and they follow the PART when it changes (every copy is an instance of the source's part).
 *   - A copy cannot be moved by hand, removed one by one, or mated: mate the source, or Break the pattern (the copies become plain
 *     parts), then mate them.
 *   - A pattern is of one source, not of a copy, not of a member of a sub-assembly. One pattern per source.
 *
 *   addPattern(asm, sourceId, { kind, count, spacing?, dir?, axisPoint?, axisDir?, angle? }) → pattern
 *   editPattern(asm, id, changes) → pattern      (count, spacing, dir, axisPoint, axisDir, angle, name; copies are added or removed at the end)
 *   breakPattern(asm, id) → [instances]          the copies stay as plain parts where they are
 *   deletePattern(asm, id)                       the copies are removed, the source stays
 *   patternMatrix(p, k) → the transform of copy k (k = 0 is the source: identity)
 *   placePatterns(asm, world)                    puts every copy's world matrix (and place) from its source's
 *   patternDrop(asm, instId) → [instance ids to remove too]    called by removeInstance
 *   readPatterns(raw, asm, take) → clean patterns (untrusted file data; also marks the copies)
 *   patternOf(asm, instId) · patternQty(asm, pid) · AXES
 */
import * as V from './vec.js';
import { t } from './i18n.js';
import { removeInstance } from './assembly.js';

export const MAX_COUNT = 500, MAX_PATTERNS = 200;
export const AXES = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1], '-x': [-1, 0, 0], '-y': [0, -1, 0], '-z': [0, 0, -1] };
const num = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e9;
const vec = (v) => Array.isArray(v) && v.length === 3 && v.every(num);
const unit = (d) => { const l = V.len(d); return l > 0 ? [d[0] / l, d[1] / l, d[2] / l] : null; };
const byId = (asm, id) => asm.instances.find((i) => i.id === id) || null;
const clean = (s, max = 60) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);

export const patternOf = (asm, instId) => (asm.patterns || []).find((p) => p.source === instId || p.copies.includes(instId)) || null;
/** How many instances of a part are copies of a pattern (the BOM says "of which n in patterns"). */
export const patternQty = (asm, pid) => asm.instances.filter((i) => i.part === pid && i.pat).length;

/** Step between two neighbours of a circular pattern, in degrees. */
export const stepOf = (p) => (p.angle >= 360 ? 360 / p.count : p.angle / (p.count - 1));

/** The transform that takes the source to copy k (k = 0: the source itself). */
export function patternMatrix(p, k) {
  if (k === 0) return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  if (p.kind === 'linear') return V.translation(V.mul(unit(p.dir), p.spacing * k));
  return V.rotationAbout(p.axisPoint, p.axisDir, stepOf(p) * k);
}

function check(asm, p, source) {
  if (!Number.isInteger(p.count) || p.count < 2 || p.count > MAX_COUNT) throw new Error(t('mw9.err_count', { max: MAX_COUNT }));
  if (p.kind === 'linear') {
    if (!vec(p.dir) || !unit(p.dir)) throw new Error(t('mw9.err_dir'));
    if (!num(p.spacing) || p.spacing === 0) throw new Error(t('mw9.err_spacing'));
  } else if (p.kind === 'circular') {
    if (!vec(p.axisDir) || !unit(p.axisDir) || !vec(p.axisPoint)) throw new Error(t('mw9.err_axis'));
    if (!num(p.angle) || p.angle <= 0 || p.angle > 360) throw new Error(t('mw9.err_angle'));
    if (source) {   // a source on the axis would be repeated onto itself
      const o = V.applyMat(source.place, [0, 0, 0]), d = unit(p.axisDir), r = V.sub(o, p.axisPoint);
      if (V.len(V.sub(r, V.mul(d, V.dot(r, d)))) < 1e-6) throw new Error(t('mw9.err_on_axis', { name: source.name }));
    }
  } else throw new Error(t('mw9.err_kind'));
}

/** Instances for copies a (from) to b (to), exclusive of the source. */
function addCopies(asm, p, source, from, to) {
  for (let k = from; k < to; k++) {
    const id = 'i' + asm.seq++;
    const copy = { id, part: source.part, name: clean(source.name, 70) + ' #' + (k + 1), place: V.matMul(patternMatrix(p, k), source.place), pat: p.id };
    if (source.hidden) copy.hidden = true;
    if (source.color) copy.color = source.color;
    asm.instances.push(copy);
    p.copies.push(id);
  }
}

export function addPattern(asm, sourceId, o) {
  const source = byId(asm, sourceId);
  if (!source) throw new Error(t('mw9.err_source'));
  if (source.pat) throw new Error(t('mw9.err_source_copy', { name: source.name }));
  if (source.sub) throw new Error(t('mw9.err_source_sub', { name: source.name }));
  if (patternOf(asm, sourceId)) throw new Error(t('mw9.err_source_has', { name: source.name }));
  if ((asm.patterns?.length || 0) >= MAX_PATTERNS) throw new Error(t('mw9.err_too_many', { max: MAX_PATTERNS }));
  const kind = o.kind;
  const p = { id: 'a' + asm.seq++, name: '', source: sourceId, kind, count: o.count, copies: [] };
  if (kind === 'linear') { p.dir = [...(o.dir || [1, 0, 0])]; p.spacing = o.spacing; }
  else { p.axisPoint = [...(o.axisPoint || [0, 0, 0])]; p.axisDir = [...(o.axisDir || [0, 1, 0])]; p.angle = o.angle ?? 360; }
  check(asm, p, source);
  p.name = clean(o.name) || t(kind === 'linear' ? 'mw9.default_linear' : 'mw9.default_circular', { name: source.name });
  addCopies(asm, p, source, 1, p.count);
  (asm.patterns ||= []).push(p);
  return p;
}

export function editPattern(asm, id, ch) {
  const p = (asm.patterns || []).find((x) => x.id === id);
  if (!p) throw new Error(t('mw9.err_missing'));
  const source = byId(asm, p.source);
  const next = { ...p, ...ch };
  if (ch.name !== undefined) { const n = clean(ch.name); if (!n) throw new Error(t('mw9.err_name_empty')); next.name = n; }
  check(asm, next, source);
  Object.assign(p, next);
  const want = p.count - 1;
  if (p.copies.length > want) { for (const c of p.copies.splice(want)) removeInstance(asm, c); }
  else if (p.copies.length < want) addCopies(asm, p, source, p.copies.length + 1, p.count);
  for (const [k, c] of p.copies.entries()) { const i = byId(asm, c); i.place = V.matMul(patternMatrix(p, k + 1), source.place); }
  return p;
}

function forget(asm, p) {
  asm.patterns = asm.patterns.filter((x) => x !== p);
  if (!asm.patterns.length) delete asm.patterns;   // no patterns: the file goes back to the version its other contents need
}

export function breakPattern(asm, id) {
  const p = (asm.patterns || []).find((x) => x.id === id);
  if (!p) throw new Error(t('mw9.err_missing'));
  const out = p.copies.map((c) => byId(asm, c));
  for (const i of out) delete i.pat;
  forget(asm, p);
  return out;
}

export function deletePattern(asm, id) {
  const p = (asm.patterns || []).find((x) => x.id === id);
  if (!p) throw new Error(t('mw9.err_missing'));
  const copies = [...p.copies];
  forget(asm, p);
  for (const c of copies) removeInstance(asm, c);
}

/** removeInstance: the source takes its copies with it; a copy leaves its pattern (a pattern left with no copy goes). */
export function patternDrop(asm, instId) {
  const p = patternOf(asm, instId);
  if (!p) return [];
  if (p.source === instId) { const c = [...p.copies]; forget(asm, p); return c; }
  p.copies = p.copies.filter((c) => c !== instId);
  p.count = p.copies.length + 1;
  if (!p.copies.length) forget(asm, p);
  return [];
}

/** After the placement walk: every copy sits at the pattern's transform of where its source sits (world: Map instance id → matrix). */
export function placePatterns(asm, world) {
  if (!asm.patterns?.length) return;
  const index = new Map(asm.instances.map((i) => [i.id, i]));
  for (const p of asm.patterns) {
    const src = index.get(p.source);
    if (!src) continue;
    const W = world.get(p.source) || src.place;
    p.copies.forEach((c, k) => {
      const w = V.matMul(patternMatrix(p, k + 1), W);
      world.set(c, w);
      const i = index.get(c);
      if (i) i.place = [...w];
    });
  }
}

/** The patterns of an untrusted file; marks the copies (`pat`) on the instances. Throws on anything unreadable. */
export function readPatterns(raw, asm, take) {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw) || raw.length > MAX_PATTERNS) throw new Error(t('mw9.err_file'));
  const index = new Map(asm.instances.map((i) => [i.id, i]));
  const used = new Set();
  const out = raw.map((r) => {
    if (!r || typeof r !== 'object' || !Array.isArray(r.copies)) throw new Error(t('mw9.err_file'));
    const p = { id: take(r.id, /^a\d{1,9}$/), name: clean(r.name) || t('mw9.name_fallback'), source: r.source, kind: r.kind, count: r.count, copies: [...r.copies] };
    if (r.kind === 'linear') { p.dir = r.dir; p.spacing = r.spacing; } else { p.axisPoint = r.axisPoint; p.axisDir = r.axisDir; p.angle = r.angle; }
    const src = index.get(p.source);
    if (!src || src.sub || used.has(p.source)) throw new Error(t('mw9.err_file'));
    try { check(asm, p, null); } catch { throw new Error(t('mw9.err_file')); }
    if (p.copies.length !== p.count - 1) throw new Error(t('mw9.err_file'));
    used.add(p.source);
    for (const c of p.copies) {
      const i = index.get(c);
      if (!i || i.part !== src.part || used.has(c) || c === p.source) throw new Error(t('mw9.err_file'));
      used.add(c);
    }
    return p;
  });
  for (const p of out) for (const c of p.copies) index.get(c).pat = p.id;
  // a copy marked in the instance list but not in a pattern is a plain part (and a source is never a copy)
  for (const i of asm.instances) if (i.pat && !out.some((p) => p.id === i.pat)) delete i.pat;
  if (out.some((p) => index.get(p.source).pat)) throw new Error(t('mw9.err_file'));
  return out;
}

/** The copies' instance ids of every pattern, or [] (a joint on one of them is refused). */
export const isCopy = (asm, id) => !!byId(asm, id)?.pat;

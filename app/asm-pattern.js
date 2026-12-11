/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-pattern.js — component patterns in an assembly (0.13 MW.9; DOM-free). One source part is repeated along a line, around an
 * axis or (0.14 MW.232) along a path; the copies are ordinary instances (so the parts list, the BOM, the exports, hiding and colours work on them as on any part),
 * each marked `pat: <pattern id>`, and one pattern record says how they are laid out:
 *   asm.patterns = [{ id: 'a<n>', name, source: instance id, kind: 'linear' | 'circular', count (the source counts: 5 = the source + 4 copies),
 *                     linear:   dir: [x,y,z] (a direction in the assembly's axes), spacing (mm, from one copy to the next)
 *                     circular: axisPoint: [x,y,z], axisDir: [x,y,z], angle (degrees: 360 = round the full circle, count equal steps;
 *                               less = from the source through that angle, count - 1 steps),
 *                     path (0.14 MW.232): path: { inst, sketch } (a sketch of a part, asm-path.js), mode: 'equal' (count parts over the
 *                               whole path) | 'spacing' (spacing mm from the start; parts past the end are left out), turn (each copy turns
 *                               with the path), reverse (start at the other end). Copy k is the move from station 0 to station k, so
 *                               the source need not lie on the path.
 *                     copies: [instance ids, in order: copies[k] is copy number k + 1] }]
 *   A linear pattern may have a second direction (0.14 MW.557): dir2, count2 (rows), spacing2, and skip: [grid positions left out]. The
 *   grid positions are numbered k = i + j * count (i along dir, j along dir2; k = 0 is the source, which is never left out), so
 *   copies[n] is the copy at position cellsOf(p)[n]. Those keys are written only when used; a file with them is version 16.
 * A file with a path pattern is assembly file version 12.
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
import { worldPath, fitCount, turnBetween } from './asm-path.js';   // 0.14 MW.232
import { pathStations } from './bodies.js';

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

/** A first direction for rows: the assembly axis (Z, Y, X) that turns furthest from the given direction. */
export const otherAxis = (dir) => { const u = unit(dir) || [1, 0, 0]; return [[0, 0, 1], [0, 1, 0], [1, 0, 0]].map((a) => [a, Math.abs(V.dot(a, u))]).sort((x, y) => x[1] - y[1])[0][0]; };
/** Rows of a linear pattern (1 without a second direction). */
export const rowsOf = (p) => (p.kind === 'linear' && Number.isInteger(p.count2) && p.count2 > 1 ? p.count2 : 1);
/** Grid positions of a pattern, the source (0) counted. */
export const gridTotal = (p) => p.count * rowsOf(p);
/** The grid positions that have a copy, in order (positions 1 … total - 1 except the ones left out). */
export function cellsOf(p) {
  const skip = new Set(p.kind === 'linear' ? p.skip || [] : []), out = [];
  for (let k = 1; k < gridTotal(p); k++) if (!skip.has(k)) out.push(k);
  return out;
}

const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

/** How many parts a path pattern really lays on a path of that length (the source counted). */
export const pathFit = (p, L, closed = false) => (p.mode === 'spacing' ? Math.min(p.count, fitCount(L, p.spacing, closed)) : p.count);

/** The arc lengths of a path pattern's parts, measured from its start. */
export function pathAt(p, wp) {
  const n = pathFit(p, wp.L, wp.closed);
  if (n < 2) return [0];
  const st = pathStations({ L: wp.L, s0: 0, closed: wp.closed, count: n, spacing: p.mode === 'spacing' ? 'distance' : 'equal', d: p.mode === 'spacing' ? Math.min(p.spacing, wp.L / (n - 1)) : 0, reverse: false });
  return Array.isArray(st) ? st : [0];
}

/** The transform that takes the source to copy k (k = 0: the source itself). A path pattern also needs `wp` (worldPath) and
 *  `at` (pathAt): without them the copy stays on the source. */
export function patternMatrix(p, k, wp = null, at = null) {
  if (k === 0) return IDENT;
  if (p.kind === 'path') {
    if (!wp) return IDENT;
    const s = at || pathAt(p, wp);
    if (s[k] === undefined) return IDENT;
    const on = (x) => (p.reverse ? wp.L - x : x);
    const a = wp.at(on(s[0])), b = wp.at(on(s[k]));
    const move = V.translation(V.sub(b.p, a.p));
    if (!p.turn) return move;
    const sg = p.reverse ? -1 : 1;
    return V.matMul(move, V.rotationAbout(a.p, wp.n, turnBetween(wp.n, V.mul(a.t, sg), V.mul(b.t, sg))));
  }
  if (p.kind === 'linear') {
    const i = k % p.count, j = Math.floor(k / p.count), d = V.mul(unit(p.dir), p.spacing * i);
    return V.translation(j ? V.add(d, V.mul(unit(p.dir2), p.spacing2 * j)) : d);   // 0.14 MW.557: a second direction
  }
  return V.rotationAbout(p.axisPoint, p.axisDir, stepOf(p) * k);
}

function check(asm, p, source) {
  if (!Number.isInteger(p.count) || p.count < 2 || p.count > MAX_COUNT) throw new Error(t('mw9.err_count', { max: MAX_COUNT }));
  if (p.kind === 'linear') {
    if (!vec(p.dir) || !unit(p.dir)) throw new Error(t('mw9.err_dir'));
    if (!num(p.spacing) || p.spacing === 0) throw new Error(t('mw9.err_spacing'));
    if (p.count2 !== undefined || p.dir2 !== undefined || p.spacing2 !== undefined) {   // 0.14 MW.557
      if (!Number.isInteger(p.count2) || p.count2 < 1 || p.count2 > MAX_COUNT || p.count * p.count2 > MAX_COUNT) throw new Error(t('mw9.err_count', { max: MAX_COUNT }));
      if (p.count2 > 1) {
        if (!vec(p.dir2) || !unit(p.dir2)) throw new Error(t('mw9.err_dir'));
        if (!num(p.spacing2) || p.spacing2 === 0) throw new Error(t('mw9.err_spacing'));
        if (V.len(V.cross(unit(p.dir), unit(p.dir2))) < 1e-6) throw new Error(t('mw557.err_parallel'));
      }
    }
    if (p.skip !== undefined) {
      if (!Array.isArray(p.skip) || p.skip.length > MAX_COUNT || !p.skip.every((k) => Number.isInteger(k) && k >= 1 && k < gridTotal(p))) throw new Error(t('mw557.err_skip'));
      if (cellsOf(p).length < 1) throw new Error(t('mw557.err_skip_all'));
    }
  } else if (p.kind === 'circular') {
    if (!vec(p.axisDir) || !unit(p.axisDir) || !vec(p.axisPoint)) throw new Error(t('mw9.err_axis'));
    if (!num(p.angle) || p.angle <= 0 || p.angle > 360) throw new Error(t('mw9.err_angle'));
    if (source) {   // a source on the axis would be repeated onto itself
      const o = V.applyMat(source.place, [0, 0, 0]), d = unit(p.axisDir), r = V.sub(o, p.axisPoint);
      if (V.len(V.sub(r, V.mul(d, V.dot(r, d)))) < 1e-6) throw new Error(t('mw9.err_on_axis', { name: source.name }));
    }
  } else if (p.kind === 'path') {
    if (!p.path || typeof p.path.inst !== 'string' || typeof p.path.sketch !== 'string') throw new Error(t('mw232.path.err_none'));
    if (p.mode !== 'equal' && p.mode !== 'spacing') throw new Error(t('mw9.err_kind'));
    if (p.mode === 'spacing' && (!num(p.spacing) || !(p.spacing > 0))) throw new Error(t('mw9.err_spacing'));
    const on = byId(asm, p.path.inst);
    if (source) {
      if (!on) throw new Error(t('mw232.path.err_none'));
      if (on.id === source.id || p.copies.includes(on.id)) throw new Error(t('mw232.path.err_own'));
    }
  } else throw new Error(t('mw9.err_kind'));
}

/** Instances for copy numbers from … to - 1 (0-based, the source not counted); copy n sits at grid position cellsOf(p)[n]. */
function addCopies(asm, p, source, from, to) {
  const cells = cellsOf(p);
  for (let n = from; n < to; n++) {
    const k = cells[n];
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
  if (source.mir || source.hs) throw new Error(t('mw232.err_source_derived', { name: source.name }));
  if (source.sub) throw new Error(t('mw9.err_source_sub', { name: source.name }));
  if (patternOf(asm, sourceId)) throw new Error(t('mw9.err_source_has', { name: source.name }));
  if ((asm.patterns?.length || 0) >= MAX_PATTERNS) throw new Error(t('mw9.err_too_many', { max: MAX_PATTERNS }));
  const kind = o.kind;
  const p = { id: 'a' + asm.seq++, name: '', source: sourceId, kind, count: o.count, copies: [] };
  if (kind === 'linear') {
    p.dir = [...(o.dir || [1, 0, 0])]; p.spacing = o.spacing;
    if (o.count2 > 1) { p.count2 = o.count2; p.dir2 = [...(o.dir2 || otherAxis(p.dir))]; p.spacing2 = o.spacing2 ?? o.spacing; }
    if (o.skip?.length) p.skip = [...new Set(o.skip)].sort((a, b) => a - b);
  }
  else if (kind === 'path') { p.path = o.path ? { inst: o.path.inst, sketch: o.path.sketch } : null; p.mode = o.mode || 'equal'; p.spacing = o.spacing ?? 50; p.turn = o.turn !== false; p.reverse = o.reverse === true; }
  else { p.axisPoint = [...(o.axisPoint || [0, 0, 0])]; p.axisDir = [...(o.axisDir || [0, 1, 0])]; p.angle = o.angle ?? 360; }
  check(asm, p, source);
  p.name = clean(o.name) || t(kind === 'linear' ? 'mw9.default_linear' : kind === 'path' ? 'mw232.path.default_name' : 'mw9.default_circular', { name: source.name });
  addCopies(asm, p, source, 0, p.kind === 'path' ? p.count - 1 : cellsOf(p).length);
  (asm.patterns ||= []).push(p);
  return p;
}

export function editPattern(asm, id, ch) {
  const p = (asm.patterns || []).find((x) => x.id === id);
  if (!p) throw new Error(t('mw9.err_missing'));
  const source = byId(asm, p.source);
  const next = { ...p, ...ch };
  if (p.kind === 'linear') {   // 0.14 MW.557: the keys of a second direction exist only while they are used
    if (next.count2 !== undefined && !(next.count2 > 1)) { delete next.count2; delete next.dir2; delete next.spacing2; }
    else if (next.count2 > 1) { next.dir2 ||= otherAxis(next.dir); next.spacing2 ??= next.spacing; }
    if (next.skip) {   // a list that came with this edit is checked as it is; an older one loses the places that no longer exist
      next.skip = ch.skip !== undefined ? [...new Set(next.skip)] : next.skip.filter((k) => k < gridTotal(next));
      if (!next.skip.length) delete next.skip; else next.skip.sort((a, b) => a - b);
    }
  }
  if (ch.name !== undefined) { const n = clean(ch.name); if (!n) throw new Error(t('mw9.err_name_empty')); next.name = n; }
  check(asm, next, source);
  for (const k of ['count2', 'dir2', 'spacing2', 'skip']) if (p.kind === 'linear' && next[k] === undefined) delete p[k];
  Object.assign(p, next);
  setCopies(asm, p, source, p.kind === 'path' ? p.count - 1 : cellsOf(p).length);
  if (p.kind !== 'path') { const cells = cellsOf(p); for (const [n, c] of p.copies.entries()) { const i = byId(asm, c); i.place = V.matMul(patternMatrix(p, cells[n]), source.place); i.name = clean(source.name, 70) + ' #' + (cells[n] + 1); } }
  return p;
}

function setCopies(asm, p, source, want) {
  if (p.copies.length > want) { for (const c of p.copies.splice(want)) removeInstance(asm, c); }
  else if (p.copies.length < want) addCopies(asm, p, source, p.copies.length, want);
}

/** After a rebuild: a spaced path pattern has as many copies as fit on its path today. → true when copies were added or removed. */
export function syncPathPatterns(asm, builds, world) {
  let changed = false;
  for (const p of asm.patterns || []) {
    if (p.kind !== 'path') continue;
    const wp = worldPath(asm, builds, world, p.path), source = byId(asm, p.source);
    if (!wp || !source) continue;
    const want = Math.max(0, pathFit(p, wp.L, wp.closed) - 1);
    if (want !== p.copies.length) { setCopies(asm, p, source, want); changed = true; }
  }
  return changed;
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
  if (p.kind === 'linear' && rowsOf(p) > 1) {   // a grid: the place stays and is left out (0.14 MW.557)
    const k = cellsOf(p)[p.copies.indexOf(instId)];
    p.copies = p.copies.filter((c) => c !== instId);
    p.skip = [...new Set([...(p.skip || []), k])].sort((a, b) => a - b);
    if (!p.copies.length) forget(asm, p);
    return [];
  }
  p.copies = p.copies.filter((c) => c !== instId);
  if (p.kind === 'path' && p.mode === 'spacing') return [];   // the count is the number asked for; the next rebuild fills what fits
  p.count = p.copies.length + 1;
  if (!p.copies.length) forget(asm, p);
  return [];
}

/** After the placement walk: every copy sits at the pattern's transform of where its source sits (world: Map instance id → matrix). */
export function placePatterns(asm, world, builds = null) {
  if (!asm.patterns?.length) return;
  const index = new Map(asm.instances.map((i) => [i.id, i]));
  for (const p of asm.patterns) {
    const src = index.get(p.source);
    if (!src) continue;
    const W = world.get(p.source) || src.place;
    const wp = p.kind === 'path' ? worldPath(asm, builds, world, p.path) : null;
    if (p.kind === 'path' && !wp) {   // the sketch is gone or not built: the copies stay where they were
      for (const c of p.copies) { const i = index.get(c); if (i) world.set(c, [...i.place]); }
      continue;
    }
    const at = wp ? pathAt(p, wp) : null;
    const cells = cellsOf(p);
    p.copies.forEach((c, n) => {
      const w = V.matMul(patternMatrix(p, cells[n], wp, at), W);
      world.set(c, w);
      const i = index.get(c);
      if (i) i.place = [...w];
    });
  }
}

/** The patterns of an untrusted file; marks the copies (`pat`) on the instances. Throws on anything unreadable; a pattern of a
 *  kind this PartCraft does not know is left out (its copies open as plain parts) and counted in `notes.dropped`. */
export function readPatterns(raw, asm, take, notes = null) {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw) || raw.length > MAX_PATTERNS) throw new Error(t('mw9.err_file'));
  const index = new Map(asm.instances.map((i) => [i.id, i]));
  const used = new Set();
  const known = raw.filter((r) => { const ok = !r || typeof r !== 'object' || ['linear', 'circular', 'path'].includes(r.kind); if (!ok && notes) notes.dropped++; return ok; });
  const out = known.map((r) => {
    if (!r || typeof r !== 'object' || !Array.isArray(r.copies)) throw new Error(t('mw9.err_file'));
    const p = { id: take(r.id, /^a\d{1,9}$/), name: clean(r.name) || t('mw9.name_fallback'), source: r.source, kind: r.kind, count: r.count, copies: [...r.copies] };
    if (r.kind === 'path') {
      p.path = r.path && typeof r.path === 'object' && /^i\d{1,9}$/.test(r.path.inst) && /^f\d{1,16}$/.test(r.path.sketch) ? { inst: r.path.inst, sketch: r.path.sketch } : null;
      p.mode = r.mode; p.spacing = num(r.spacing) ? r.spacing : 50; p.turn = r.turn === true; p.reverse = r.reverse === true;
    } else if (r.kind === 'linear') {
      p.dir = r.dir; p.spacing = r.spacing;
      if (r.count2 !== undefined) { p.count2 = r.count2; p.dir2 = r.dir2; p.spacing2 = r.spacing2; }
      if (r.skip !== undefined) p.skip = r.skip;
    } else { p.axisPoint = r.axisPoint; p.axisDir = r.axisDir; p.angle = r.angle; }
    const src = index.get(p.source);
    if (!src || src.sub || used.has(p.source)) throw new Error(t('mw9.err_file'));
    try { check(asm, p, null); } catch { throw new Error(t('mw9.err_file')); }
    if (p.kind === 'path' && p.mode === 'spacing' ? p.copies.length > p.count - 1 : p.copies.length !== (p.kind === 'path' || p.kind === 'circular' ? p.count - 1 : cellsOf(p).length)) throw new Error(t('mw9.err_file'));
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

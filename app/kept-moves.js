/* SPDX-License-Identifier: Apache-2.0 */
/**
 * kept-moves.js — PartCraft's side of the control point moves kept on a surface (MW.1749), DOM-free. The list and its replay are the
 * library's (nurbs/moves.js). Here: the distance of a kept move as a parameter target ("surfmove:<move id>"), the surface shaped
 * again after the equations, an equation staying with its move through the Surfaces panel's own edits, and a formula typed for a move
 * that is not made yet. Loading this file registers the targets with params-part.js (surfaces-pc.js loads it, with the reader of the
 * surface set).
 */
import * as MV from './nurbs/moves.js';
import { movedNet } from './nurbs/tools.js';
import { allVars, cloneParams, emptyParams, hasParams, setLink } from './params.js';
import { MOVE_KEY, isMoveKey, registerSurfaceMoves } from './params-part.js';
import { picUseProblem } from './picture-params.js';
import { isFormula } from './typed-size.js';
import { t as tr } from './i18n.js';

const items = (part) => part?.studies?.nurbs?.items || [];

const dropLinks = (part, keys) => {
  if (!part.params) return;
  part.params.links = part.params.links.filter((l) => !keys.has(l.target));
  if (!hasParams(part.params)) delete part.params;
};

const varsNow = (part) => JSON.stringify(part.params?.vars || []);

/** A parameter target for every kept move of the part's surfaces. `remember(part, key, old)` is params-part.js's journal. */
export function moveTargets(part, out, remember) {
  for (const it of items(part)) it.moves?.list.forEach((m, k) => {
    const key = MOVE_KEY + m.id;
    if (out.has(key)) return;
    out.set(key, {
      label: tr('model.params_part.field.surface_move', { name: it.name || it.id, n: k + 1 }), kind: 'length', min: -1e6, max: 1e6, integer: false, surface: it.id, idle: false,
      get: () => m.distance, set: (v) => { remember(part, key, m.distance); m.distance = v; },
    });
  });
}

/**
 * After the equations set new distances: shape those surfaces again from their base nets. `old` holds the distances from before.
 * A list that no longer gave its surface is baked in instead (the newer shape stays, its equations go).
 * → [{ where, message, kept: true }] (kept: the Surfaces panel shows these)
 */
export function applyMoves(part, changed, old) {
  const ids = new Set(changed.filter(isMoveKey).map((k) => k.slice(MOVE_KEY.length)));
  const errors = [], list = items(part);
  if (!ids.size) return errors;
  list.forEach((it, k) => {
    if (!it.moves?.list.some((m) => ids.has(m.id))) return;
    const name = it.name || it.id;
    const was = { ...it, moves: { base: it.moves.base, list: it.moves.list.map((m) => (old.has(MOVE_KEY + m.id) ? { ...m, distance: old.get(MOVE_KEY + m.id) } : m)) } };
    if (!MV.holds(was, movedNet)) {
      dropLinks(part, new Set(it.moves.list.map((m) => MOVE_KEY + m.id)));
      const c = { ...it };
      delete c.moves;
      list[k] = c;
      errors.push({ where: name, message: tr('model.params_part.kept_baked', { name }), kept: true });
      return;
    }
    let r = MV.replay(it, movedNet);
    if (r.failed.length) {   // no direction for one of the moves at these distances: the old ones stay
      for (const m of it.moves.list) if (old.has(MOVE_KEY + m.id)) m.distance = old.get(MOVE_KEY + m.id);
      r = MV.replay(it, movedNet);
      errors.push({ where: name, message: tr('model.params_part.kept_no_way', { name }), kept: true });
    }
    list[k] = { ...it, surface: r.surface };
  });
  return errors;
}

/**
 * The distance typed for a move that is not made yet (Move points). → null when it is no formula (the panel reads the number),
 * { error } in words, or { value (mm), keep(id) }: keep puts the equation in `aside` under the id the move is about to get, and
 * followLinks gives it to the move in the same step.
 */
export function newDistance(part, text, aside) {
  const s = String(text ?? '').trim();
  if (!isFormula(s, part.params ? allVars(part.params).map((v) => v.name) : [])) return null;
  const expr = s.replace(/^=\s*/, ''), bad = expr ? picUseProblem(part, expr) : tr('ui.params.need_expr');
  if (bad) return { error: bad };
  // read as the box of a kept move reads it: an equation, tried on a copy of the part's parameters
  const box = { label: tr('nurbs.ui.poles.dist'), kind: 'length', min: -1e6, max: 1e6, integer: false };
  const r = setLink(part.params ? cloneParams(part.params) : emptyParams(), { targets: () => new Map([[MOVE_KEY, box]]) }, part, MOVE_KEY, expr);
  if (!r.ok) return { error: r.error };
  return { value: r.value, keep: (id) => { aside.set(MOVE_KEY + id, { expr, vars: varsNow(part) }); } };
}

/**
 * The Surfaces panel changed its set (`doc`): the equation of a move that is gone is dropped and put aside in `aside`; it comes
 * back with its move (the panel's Undo) while no parameter has changed since. → the expressions dropped.
 */
export function followLinks(part, doc, aside) {
  const keys = (list) => new Set(list.flatMap((i) => (i.moves ? i.moves.list.map((m) => MOVE_KEY + m.id) : [])));
  const ids = keys(doc.items), had = keys(items(part));   // had: what the part holds until `doc` is written to it
  const vars = varsNow(part), links = part.params?.links || [];
  const dropped = [], keep = [];
  for (const l of links) {
    if (isMoveKey(l.target) && !ids.has(l.target)) { aside.set(l.target, { expr: l.expr, vars }); dropped.push(l.expr); } else keep.push(l);
  }
  let back = 0;
  for (const [key, was] of aside) {
    if (!ids.has(key)) continue;
    if (had.has(key)) { aside.delete(key); continue; }   // the part's own Undo brought the move back: its equation is as the part has it
    if (was.vars !== vars || keep.some((l) => l.target === key)) continue;
    keep.push({ target: key, expr: was.expr }); aside.delete(key); back++;
  }
  if (dropped.length || back) {
    part.params ||= emptyParams();
    part.params.links = keep;
    if (!hasParams(part.params)) delete part.params;
  }
  return dropped;
}

/**
 * The surfaces whose kept moves a script does not give as they can be taken: a list the reader dropped (a number that is not one),
 * or one with an equation that is no longer the shape of its surface. `study`: the set as the script has it. → [names]
 */
export function staleSurfaces(part, study) {
  const driven = new Set((part.params?.links || []).map((l) => l.target));
  // the reader gives one item for each of the script's, in order (an item without a usable id is given one)
  const dropped = (it, k) => it.kind === 'surface' && !it.moves && !!study?.items?.[k]?.moves;
  const stale = (it) => it.moves?.list.some((m) => driven.has(MOVE_KEY + m.id)) && !MV.holds(it, movedNet);
  return items(part).filter((it, k) => dropped(it, k) || stale(it)).map((it) => it.name || it.id);
}

/** `doc` with the part's shape for every surface whose kept moves the equations changed or baked. The same `doc` when none. */
export function takeMoves(doc, part) {
  const at = new Map(items(part).map((i) => [i.id, i]));
  const ids = (x) => x.moves?.list.map((m) => m.id).join();
  let changed = false;
  const next = doc.items.map((i) => {
    const p = at.get(i.id);
    if (!p || (!i.moves && !p.moves) || JSON.stringify(p.moves) === JSON.stringify(i.moves)) return i;   // (a part Undo can bring a list back)
    changed = true;
    const n = { ...i, surface: structuredClone(p.surface) };
    if (p.moves) n.moves = structuredClone(p.moves); else delete n.moves;
    if (ids(p) !== ids(i)) {   // the part's Undo brought back another list: its trim belongs to that shape
      if (p.trim) n.trim = structuredClone(p.trim); else delete n.trim;
    }
    return n;
  });
  return changed ? { ...doc, items: next } : doc;
}

registerSurfaceMoves({ targets: moveTargets, apply: applyMoves, stale: staleSurfaces });

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * dim-name-pick.js (0.16 MW.1772): click a dimension while a value box is open to put its name in, so one size follows another.
 * DOM-free (tested by tools/partcraft-test/test-dim-name-pick.mjs); the clicking is dim-name-pick-ui.js and sketchview.js.
 * Expressions read named parameters only, so a clicked size becomes (or already is) a parameter:
 *
 *   planPick(part, boxKey, srcKey, taken?) → { ok:true, name, expr|null, literal }   | { ok:false, why, vars }
 *       boxKey: the target the open box drives ("f3.depth", "f1.k7"); srcKey: the clicked dimension ("f1.k5").
 *       expr null: the dimension already reads that bare parameter name; insert it, nothing is made.
 *       else: a new parameter `name` = expr (the dimension's formula, or its present value: literal) and the dimension reads it.
 *   applyPick(params, part, srcKey, plan) → { ok } | { ok:false, error }   (on a params copy; the caller commits)
 *   usedNames(text, names) → those of `names` the expression `text` uses
 */
import { parse } from './expr.js';
import * as PR from './params.js';
import * as PP from './params-part.js';
import * as S from './sketch.js';
import { literalFor } from './name-offer.js';
import { picByName } from './picture-params.js';

const BARE = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function usedNames(text, names) {
  const p = parse(String(text ?? '').trim().replace(/^=\s*/, ''));
  return p.ok ? [...names].filter((n) => p.uses.includes(n)) : [];
}

/** The word for what a dimension measures, for the new parameter's name (an identifier, so not translated). */
function kindWord(sk, c) {
  if (c.type === 'hdistance') return 'width';
  if (c.type === 'vdistance') return 'height';
  if (c.type === 'arclength') return 'arc_length';
  if (c.type !== 'distance') return c.type;
  const refs = c.refs || [], line = refs.length === 1 ? S.byId(sk, refs[0]) : null;
  const ids = line?.type === 'line' ? [line.p1, line.p2] : refs;
  if (ids.length !== 2 || ids.some((id) => S.byId(sk, id) && S.byId(sk, id).type !== 'point')) return 'distance';
  let a, b;
  try { [a, b] = ids.map((id) => S.pointXY(sk, id)); } catch { return 'distance'; }
  if (!a || !b) return 'distance';
  if (Math.abs(a[1] - b[1]) < 1e-6) return 'width';
  return Math.abs(a[0] - b[0]) < 1e-6 ? 'height' : 'length';
}

/** "Sketch1_width", else "Sketch1_d3" (the dimension's D number), made unique and legal. */
export function newName(part, sf, c, taken = []) {
  const params = part.params || PR.emptyParams();
  const have = new Set([...PR.allVars(params).map((v) => v.name), ...taken]);
  const free = (n) => !have.has(n) && !PR.nameProblem(n, params) && !picByName(part, n);
  let base = String(sf.name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9_]+/g, '_').replace(/^[^A-Za-z]+|_+$/g, '').slice(0, 20);
  if (!base) base = 'Sketch';   // i18n-ignore: identifier
  const d = sf.sketch.constraints.filter((k) => S.CONSTRAINTS[k.type]?.dim).findIndex((k) => k.id === c.id) + 1;
  for (const n of [`${base}_${kindWord(sf.sketch, c)}`, `${base}_d${d}`]) if (free(n)) return n;
  for (let i = 2; i < 10000; i++) if (free(`${base}_d${d}_${i}`)) return `${base}_d${d}_${i}`;
  return null;
}

const no = (why, vars = {}) => ({ ok: false, why, vars });

/** The dimension a key names: { sf, c } or null. */
export function dimOf(part, key) {
  const [fid, cid] = String(key).split('.');
  const sf = (part.features || []).find((f) => f.id === fid);
  const c = sf?.sketch?.constraints.find((k) => k.id === cid);
  return c && S.CONSTRAINTS[c.type]?.dim ? { sf, c } : null;
}

export function planPick(part, boxKey, srcKey, taken = []) {
  const at = dimOf(part, srcKey);
  if (!at) return no('gone');
  if (srcKey === boxKey) return no('own');
  if (at.c.driven) return no('reference');
  if (at.sf.linked) return no('linked');
  const targets = PP.partAdapter.targets(part), box = targets.get(boxKey), src = targets.get(srcKey);
  if (!box || !src) return no('gone');
  if ((src.kind === 'angle' && box.kind === 'length') || (src.kind === 'length' && box.kind === 'angle')) return no(src.kind === 'angle' ? 'angle_in_length' : 'length_in_angle');
  const link = PP.linkOf(part, srcKey), params = part.params || PR.emptyParams();
  const text = link ? String(link.expr).trim() : '';
  if (link && BARE.test(text) && PR.allVars(params).some((v) => v.name === text)) {
    return { ok: true, name: text, expr: null, literal: false };
  }
  const name = newName(part, at.sf, at.c, taken);
  if (!name) return no('name');
  const plan = { ok: true, name, expr: link ? text : literalFor(src.get(), src.kind), literal: !link };
  const trial = PR.cloneParams(params);
  const done = applyPick(trial, part, srcKey, plan);
  if (!done.ok) return done.cycle ? no('cycle', { name }) : no('failed', { error: done.error });
  return plan;
}

export function applyPick(params, part, srcKey, plan) {
  if (plan.expr === null) return { ok: true };
  const set = PR.setVar(params, plan.name, plan.expr);
  const bad = PR.evaluateVars(params).errors.get(plan.name);
  // the new parameter may close a ring with one that already named it before it existed
  if (!set.ok || bad) {
    return { ok: false, cycle: loops(params, plan.name, plan.expr), error: String(set.error || bad) };
  }
  const linked = PR.setLink(params, PP.partAdapter, part, srcKey, plan.name);
  return linked.ok ? { ok: true } : { ok: false, error: linked.error };
}

/** Does parameter `name` use itself, directly or through others? */
function loops(params, name, expr) {
  const vars = new Map(PR.allVars(params).map((v) => [v.name, v])).set(name, { expr });
  const seen = new Set(), todo = [name];
  while (todo.length) {
    const p = parse(String(vars.get(todo.pop())?.expr ?? '0'));
    for (const n of p.ok ? p.uses : []) {
      if (n === name) return true;
      if (vars.has(n) && !seen.has(n)) { seen.add(n); todo.push(n); }
    }
  }
  return false;
}

const SIZE_ALONE = /^\s*=?\s*-?\s*[\d.,]+\s*(?:mm|cm|m|in|ft|deg|°|"|')?\s*$/;

/** The text of a box after a name is put at the selection start..end. A box holding only a number gives way to the name: a name glued to a number reads as nothing. */
export function textWith(value, start, end, name) {
  if (start === end && SIZE_ALONE.test(value)) return { value: name, caret: name.length };
  return { value: value.slice(0, start) + name + value.slice(end), caret: start + name.length };
}

export function insertName(input, name) {
  const n = input.value.length, r = textWith(input.value, input.selectionStart ?? n, input.selectionEnd ?? n, name);
  input.value = r.value;
  input.setSelectionRange(r.caret, r.caret);
}

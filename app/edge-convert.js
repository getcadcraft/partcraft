/* SPDX-License-Identifier: Apache-2.0 */
/**
 * edge-convert.js — a fillet changed to a chamfer, or a chamfer to a fillet, in place in the history (0.16 MW.1232).
 * DOM-free, no imports. The feature keeps its id (later features name its faces by it), its edges, edge rule, Whole edge
 * tick, suppression, "Build when" and place; only its type, sizes and default name change.
 *
 *   canConvert(f)            → { ok: true } or { ok: false, why: <language key> }
 *   convertEdgeBreak(f)      → the feature after the change, as a new object (f is not changed)
 *   applyEdgeConvert(part, f) changes f in place (the caller runs it inside one undo step): the keys, the equations that drive
 *                            a size, and a default name (Fillet2 → Chamfer1). → { droppedAngle: <degrees> | null }
 *
 * Sizes: r ↔ d, and r2 ↔ d2 (two distances). `flip` stays as it is: on a chamfer it says which face takes the first
 * distance, on a two-radius fillet which end of the edge takes the first radius.
 */

/** Every key that belongs to a fillet or to a chamfer only: none of them outlives a change. */
const SIZE_KEYS = ['r', 'by', 'w', 'r2', 'full', 'keep', 'section', 'rho', 'weight', 'swap', 'd', 'mode', 'd2', 'angle', 'flip', 'corners', 'three', 'd3', 'cornerCut'];

export function canConvert(f) {
  if (f?.type === 'fillet') {
    if (Array.isArray(f.full)) return { ok: false, why: 'edgeconvert.why_full' };
    if (f.by === 'width') return { ok: false, why: 'edgeconvert.why_width' };
    return { ok: true };
  }
  if (f?.type === 'chamfer') return f.mode === 'corner' ? { ok: false, why: 'edgeconvert.why_corner' } : { ok: true };
  return { ok: false, why: 'edgeconvert.why_kind' };
}

export function convertEdgeBreak(f) {
  const can = canConvert(f);
  if (!can.ok) throw new Error(can.why);
  const out = {};
  for (const [k, v] of Object.entries(f)) if (!SIZE_KEYS.includes(k)) out[k] = v;
  if (f.type === 'fillet') {
    out.type = 'chamfer';
    out.d = f.r;
    if (typeof f.r2 === 'number') Object.assign(out, { mode: 'two', d2: f.r2, angle: 45, flip: f.flip === true });
    else if (typeof f.d2 === 'number') Object.assign(out, { mode: 'two', d2: f.d2, angle: 45, flip: f.swap === true });   // MW.1660
  } else {
    out.type = 'fillet';
    out.r = f.d;
    if (f.mode === 'two') Object.assign(out, { r2: f.d2, flip: f.flip === true });
  }
  return out;
}

/** The first free "Fillet<n>" / "Chamfer<n>" (part.js names a new feature the same way), for a feature still so named. */
function newName(part, f, type) {
  const old = f.type === 'fillet' ? /^Fillet[1-9]\d*$/ : /^Chamfer[1-9]\d*$/;
  if (!old.test(f.name)) return f.name;
  const base = type === 'fillet' ? 'Fillet' : 'Chamfer';   // i18n-ignore: a default name saved in the file (data)
  const taken = new Set(part.features.filter((g) => g !== f).map((g) => g.name));
  let n = 1;
  while (taken.has(base + n)) n++;
  return base + n;
}

/** Equations name a size as "<id>.<field>": they follow the size; one on a size that goes (a chamfer's angle) is removed. */
function moveEquations(part, f, next) {
  const links = part.params?.links;
  if (!links?.length) return;
  const to = next.type === 'chamfer' ? { r: 'd', r2: 'd2' } : { d: 'r', d2: 'r2' };
  const kept = [];
  for (const l of links) {
    const [id, field, more] = l.target.split('.');
    if (id !== f.id || more !== undefined || !SIZE_KEYS.includes(field)) kept.push(l);
    else if (to[field] && next[to[field]] !== undefined) kept.push({ ...l, target: `${id}.${to[field]}` });
  }
  part.params.links = kept;
}

export function applyEdgeConvert(part, f) {
  const next = convertEdgeBreak(f);
  const droppedAngle = f.type === 'chamfer' && f.mode === 'angle' ? f.angle : null;
  next.name = newName(part, f, next.type);
  moveEquations(part, f, next);
  for (const k of Object.keys(f)) if (!(k in next)) delete f[k];
  Object.assign(f, next);
  return { droppedAngle };
}

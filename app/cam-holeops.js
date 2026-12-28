/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-holeops.js — 0.16 MW.1037: the part's holes grouped by size, and the Drill operations (with their drills) that take them,
 * one per size, made in one step. DOM-free.
 *
 * A group is every hole of one diameter (alike within 1 µm, as holeSizes counts them). Its drill is the study's own drill of that
 * diameter (within 0.01 mm), else one from the person's library (a copy), else a new one long enough for the deepest hole.
 */
import { newOp, OP_TYPES, defaultParams } from './cam.js';
import { newTool, sameTool, profile } from './cam-tools.js';
import { HOLE_CYCLES } from './cam-cycle.js';
import { tapDrills, threadsForDrill, inDiameterRange } from './cam-holes.js';

export const GROUP_MAX = 60;       // lines listed; the rest are counted and left out
export const DRILL_TOL = 0.01;     // mm: a drill this near the hole's diameter is the drill for it
export const RANGE_HALF = 0.005;   // mm: the diameter range written on an operation is d ∓ this (inDiameterRange adds 1 µm)
const fmt = (v) => String(+Number(v).toFixed(3));
const isDrill = (x, d) => x && x.kind === 'drill' && Math.abs(x.d - d) <= DRILL_TOL + 1e-9;

/** A live Drill operation takes this group: its range holds d, its diameter is d, or its picked faces are all this group's holes. */
function takenBy(op, g, faceOf) {
  if (op.type !== 'drill' || op.suppressed || HOLE_CYCLES.includes(op.params?.cycle)) return false;   // MW.1751: a tap or ream is not the drilling
  const p = op.params || {}, lo = p.diaMin || 0, hi = p.diaMax || 0;
  const faces = (op.geo && op.geo.faces) || [];
  if (faces.length) {
    if (!faceOf) return false;
    const picked = new Set(faces.map((f) => faceOf(f)));
    return g.faces.length > 0 && g.faces.every((i) => picked.has(i));
  }
  if (lo > 0 || hi > 0) return !(hi > 0 && lo > hi) && inDiameterRange(g.d, lo, hi);
  return p.diameter > 0 && Math.abs(p.diameter - g.d) < 1e-3;
}

/**
 * holes [{d, top, bottom, through, face}] (machineModel(...).holes()), the study's tools, the person's library, the study's
 * operations → [{d, n, depth, through ('all'|'some'|'none'), threads, tool: {from, tool}, deep, done, faces}] by diameter, at
 * most GROUP_MAX of them; opts.stockTop = the top of the stock; opts.side = 'b' for the second side of a two-sided job (only that side's operations count as done); `.left` on the list says how many sizes were left out. opts.faceOf(ref) → the face index of a picked face.
 */
export function holeGroups(holes, tools = [], library = [], ops = [], opts = {}) {
  const sorted = holes.slice().sort((a, b) => a.d - b.d), by = [];
  for (const h of sorted) {
    const g = by[by.length - 1];
    if (g && h.d - g.d < 1e-3) g.list.push(h); else by.push({ d: h.d, list: [h] });
  }
  const table = tapDrills(), dp = defaultParams('drill'), top = opts.stockTop ?? -Infinity;
  const out = by.slice(0, GROUP_MAX).map((b) => {
    const depth = Math.max(0, ...b.list.map((h) => (h.top - h.bottom) || 0)), thr = b.list.filter((h) => h.through).length;
    const g = { d: b.d, n: b.list.length, depth, through: thr === b.list.length ? 'all' : thr ? 'some' : 'none', threads: threadsForDrill(b.d, table), faces: b.list.map((h) => h.face).filter((i) => i !== undefined) };
    // how far the drill reaches from the R plane, as the toolpath counts it (the stock may stand above the hole's top)
    const reach = (tip) => Math.max(...b.list.map((h) => Math.max(h.top, top) + dp.rPlane - (h.through ? h.bottom - dp.breakthrough - (dp.fullDiameter ? tip : 0) : h.bottom)));
    g.reach = reach(0.3 * b.d);
    const mine = tools.find((x) => isDrill(x, b.d)), lib = mine ? null : library.find((x) => isDrill(x, b.d));
    g.tool = mine ? { from: 'study', tool: mine } : lib ? { from: 'library', tool: { ...JSON.parse(JSON.stringify(lib)) } }
      : { from: 'new', tool: newTool('drill', { d: +b.d.toFixed(4), fluteLen: Math.ceil(Math.max(3 * b.d, reach(0.31 * b.d) + 0.5)) }) };
    g.reach = reach(profile(g.tool.tool).tip || 0);
    g.deep = g.reach > g.tool.tool.fluteLen + 1e-9;
    g.done = ops.some((o) => (o.side === 'b') === (opts.side === 'b') && takenBy(o, g, opts.faceOf));
    return g;
  });
  out.left = Math.max(0, by.length - GROUP_MAX);
  return out;
}

/** A copy of the tool with an id and a number the study (with the tools added so far) has not used. */
function freshTool(s, tool) {
  let i = 1;
  while (s.tools.some((x) => x.id === 'hd' + i)) i++;
  return { ...tool, id: 'hd' + i, number: Math.min(999, 1 + Math.max(0, ...s.tools.map((x) => x.number || 0))) };
}

/**
 * The tools and operations that take the ticked groups: groups (holeGroups), picked (Set or array of indices into groups), study.
 * → {tools: [new tools, numbers free in the study], ops: [Drill operations, one per group], toolOf: ids}. The study is not changed.
 */
export function holeOps(groups, picked, study) {
  const pick = new Set(picked), s = { tools: study.tools.slice() }, tools = [], ops = [], names = new Set(study.ops.map((o) => o.name));
  const byDrill = new Map();   // a library or new tool two groups share (diameters within 0.01 mm) is added once
  groups.forEach((g, i) => {
    if (!pick.has(i)) return;
    let tool;
    if (g.tool.from === 'study') tool = g.tool.tool;
    else {
      const key = g.tool.from + ':' + g.tool.tool.d;
      tool = byDrill.get(key);
      if (!tool) {
        tool = freshTool(s, g.tool.tool);
        s.tools.push(tool); tools.push(tool); byDrill.set(key, tool);
      }
    }
    let name = `${OP_TYPES.drill} ${fmt(g.d)}`;
    if (names.has(name)) { let k = 2; while (names.has(`${name} (${k})`)) k++; name = `${name} (${k})`; }
    names.add(name);
    const params = { diaMin: +(g.d - RANGE_HALF).toFixed(4), diaMax: +(g.d + RANGE_HALF).toFixed(4) };
    if (g.depth > 3 * g.d) params.cycle = 'peck';
    ops.push(newOp('drill', { name, tool: tool.id, params }));
  });
  return { tools, ops };
}
export { sameTool };

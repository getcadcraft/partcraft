/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-fixes.js — Fix buttons for the warnings that name their own remedy (0.16 MW.1039). DOM-free; the toolpath worker reaches it.
 *
 * A warning stays the finished sentence it always was. Beside it, the place that finds it may hand over a record
 *   {kind, …the figures the warning read…}
 * in a PARALLEL list: an operation's path carries `fixes: [{at, fix}]`, `at` being the index of the sentence in its `warnings`
 * (the pattern and the travel check carry their record on the line itself). The sentences are not objects, so the setup sheet,
 * the hold list, the assistant tools and every test read exactly what they read before. A part file never stores a record.
 *
 *   applyFix(study, fix) → {label, changed} | {refused}   pure; changes the study copy it is given
 *   fixLabel(fix, study) → {key, vars, kinds} | null       the words of the button (null: no button, e.g. no free pocket)
 *   fixWho(study, fix)   → [operation names]               the operations that use the tool a fix changes
 */
import { HOLDER_LIMITS } from './cam-holder.js';
import { placeProblems, placesOf, cleanPattern } from './cam-pattern.js';

export const FIX_KINDS = ['stickout', 'flute', 'spacing', 'sides_overlap', 'feed', 'pocket'];
const FLUTE_MAX = 500;   // the tool reader's limit (cam-tools.js)
const OVERLAP_MAX = 50;  // the two-sided reader's limit (cam.js, sides.overlap)

const up = (v, step) => Math.ceil(v / step - 1e-9) * step;
const clean = (v) => +v.toFixed(6);
const toolOf = (study, id) => (study && study.tools || []).find((x) => x.id === id) || null;
const same = (a, b) => typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 1e-6;

/** The record of a holder warning (cam-holder's holderWarnings): only the "a stickout of at least" kind has one. */
export function stickoutFix(tool, r) {
  if (!tool || r.status !== 'hit' || !(r.clears <= HOLDER_LIMITS.stickout)) return null;
  const to = up(r.clears, 0.5);
  if (!(to <= HOLDER_LIMITS.stickout) || !(to > r.stickout)) return null;
  return { kind: 'stickout', tool: tool.id, from: r.stickout, to: clean(to) };
}
/** The record of a "deeper than the flute length" warning. */
export function fluteFix(tool, depth) {
  if (!tool || !(depth > tool.fluteLen)) return null;
  const to = up(depth, 1);
  if (!(to <= FLUTE_MAX)) return null;
  return { kind: 'flute', tool: tool.id, from: tool.fluteLen, to: clean(to) };
}
/** The record of the two-sided ball cutter overlap warning. */
export function overlapFix(tool, overlap) {
  const to = up(tool.d / 2, 0.1);
  if (!(overlap < tool.d / 2 - 1e-9) || !(to <= OVERLAP_MAX)) return null;
  return { kind: 'sides_overlap', from: overlap, to: clean(to) };
}
/** The record of the program's overlap of places, from the part's box and the program's largest cutter; none for typed offsets. */
export function spacingFix(pattern, box, cutterD) {
  if (!pattern || pattern.kind !== 'grid' || !box) return null;
  const w = box.max[0] - box.min[0], h = box.max[1] - box.min[1], gap = cutterD + 1;
  const dx = pattern.nx > 1 ? up(w + gap, 1) : pattern.dx, dy = pattern.ny > 1 ? up(h + gap, 1) : pattern.dy;
  return { kind: 'spacing', nx: pattern.nx, ny: pattern.ny, from: [pattern.dx, pattern.dy], to: [clean(pattern.dx < 0 ? -dx : dx), clean(pattern.dy < 0 ? -dy : dy)], box: [w, h] };
}
/** The record of the travel check's feed line. */
export function feedFix(path, max) {
  if (!path.tool || !(max > 0)) return null;
  return { kind: 'feed', tool: path.tool.id, op: path.op.id, from: path.speeds.feed, toolFeed: path.tool.feed ?? null, to: max };
}
/** The record of the travel check's pockets line. */
export function pocketFix(path, pockets) {
  if (!path.tool) return null;
  return { kind: 'pocket', tool: path.tool.id, from: path.tool.number, pockets };
}

/** The lowest pocket 1…n that no tool of the study but `tool` stands in, or 0. */
function freePocket(study, tool, n) {
  const used = new Set((study.tools || []).filter((x) => x.id !== tool.id).map((x) => x.number));
  for (let i = 1; i <= n; i++) if (!used.has(i)) return i;
  return 0;
}

/** The operations (names) that use a tool. */
export function fixWho(study, fix) {
  if (!fix.tool) return [];
  return (study.ops || []).filter((o) => o.tool === fix.tool).map((o) => o.name || o.id);
}

/** The words of a button: a language key and its figures (millimeters; `kinds` says how the panel shows each in the part's unit). */
export function fixLabel(fix, study) {
  switch (fix.kind) {
    case 'stickout': return { key: 'mfg.fix1.stickout', vars: { to: fix.to }, kinds: { to: 'len' } };
    case 'flute': return { key: 'mfg.fix1.flute', vars: { to: fix.to }, kinds: { to: 'len' } };
    case 'sides_overlap': return { key: 'mfg.fix1.overlap', vars: { to: fix.to }, kinds: { to: 'len' } };
    case 'spacing': return fix.nx > 1 && fix.ny > 1
      ? { key: 'mfg.fix1.spacing', vars: { dx: Math.abs(fix.to[0]), dy: Math.abs(fix.to[1]) }, kinds: { dx: 'len', dy: 'len' } }
      : { key: 'mfg.fix1.spacing_one', vars: { d: Math.abs(fix.nx > 1 ? fix.to[0] : fix.to[1]) }, kinds: { d: 'len' } };
    case 'feed': return { key: 'mfg.fix1.feed', vars: { to: fix.to }, kinds: { to: 'feed' } };
    case 'pocket': {
      const tool = toolOf(study, fix.tool), n = tool ? freePocket(study, tool, fix.pockets) : 0;
      return n ? { key: 'mfg.fix1.pocket', vars: { to: n }, kinds: {} } : null;
    }
    default: return null;
  }
}

/**
 * Do the fix on `study` (a copy the caller owns). Checks that it is still valid on the study as it is NOW: the tool exists and still
 * has the value the warning read. → {label, changed: {what, from, to}} or {refused: 'stale' | 'limit'}.
 */
export function applyFix(study, fix) {
  if (!study || !fix || !FIX_KINDS.includes(fix.kind)) return { refused: 'stale' };
  const label = () => fixLabel(fix, study);
  if (fix.kind === 'stickout') {
    const tool = toolOf(study, fix.tool);
    if (!tool || !tool.holder || !same(tool.holder.stickout, fix.from)) return { refused: 'stale' };
    if (!(fix.to > 0 && fix.to <= HOLDER_LIMITS.stickout)) return { refused: 'limit' };
    tool.holder.stickout = fix.to;
    return { label: label(), changed: { what: 'stickout', from: fix.from, to: fix.to } };
  }
  if (fix.kind === 'flute') {
    const tool = toolOf(study, fix.tool);
    if (!tool || !same(tool.fluteLen, fix.from)) return { refused: 'stale' };
    if (!(fix.to > 0 && fix.to <= FLUTE_MAX)) return { refused: 'limit' };
    tool.fluteLen = fix.to;
    return { label: label(), changed: { what: 'flute', from: fix.from, to: fix.to } };
  }
  if (fix.kind === 'sides_overlap') {
    const sd = study.setup && study.setup.sides;
    if (!sd || !same(sd.overlap, fix.from)) return { refused: 'stale' };
    if (!(fix.to >= 0 && fix.to <= OVERLAP_MAX)) return { refused: 'limit' };
    sd.overlap = fix.to;
    return { label: label(), changed: { what: 'overlap', from: fix.from, to: fix.to } };
  }
  if (fix.kind === 'spacing') {
    const p = study.setup && study.setup.pattern;
    if (!p || p.kind !== 'grid' || p.nx !== fix.nx || p.ny !== fix.ny || !same(p.dx, fix.from[0]) || !same(p.dy, fix.from[1])) return { refused: 'stale' };
    let next;
    try { next = cleanPattern({ ...p, dx: fix.to[0], dy: fix.to[1] }); } catch { return { refused: 'limit' }; }
    // the very test the warning used, on the part's box at the new places
    const box = { min: [0, 0, 0], max: [fix.box[0], fix.box[1], 0] }, big = { min: [-1e9, -1e9, 0], max: [1e9, 1e9, 0] };
    if (placeProblems(box, big, placesOf(next)).overlap) return { refused: 'limit' };
    study.setup.pattern = next;
    return { label: label(), changed: { what: 'spacing', from: fix.from, to: fix.to } };
  }
  if (fix.kind === 'feed') {
    const tool = toolOf(study, fix.tool), def = study.setup && study.setup.machine && study.setup.machine.def;
    if (!tool || !def || !same(def.feedMax, fix.to) || (tool.feed ?? null) !== (fix.toolFeed ?? null)) return { refused: 'stale' };
    if (!(fix.to > 0 && fix.to < 1e6)) return { refused: 'limit' };
    tool.feed = fix.to;
    return { label: label(), changed: { what: 'feed', from: fix.from, to: fix.to } };
  }
  // pocket
  const tool = toolOf(study, fix.tool), def = study.setup && study.setup.machine && study.setup.machine.def;
  if (!tool || !def || tool.number !== fix.from || def.pockets !== fix.pockets) return { refused: 'stale' };
  const n = freePocket(study, tool, fix.pockets);
  if (!n) return { refused: 'limit' };
  tool.number = n;
  return { label: label(), changed: { what: 'pocket', from: fix.from, to: n } };
}

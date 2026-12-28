/* SPDX-License-Identifier: Apache-2.0 */
/**
 * wall-rule.js — ORS4.29: the part's Wall rule (DOM-free).
 *
 *   part.wallRule (optional; absent = no rule; no file version: an older reader ignores the key and opens the part unchanged)
 *     { wall?: mm > 0, draft?: ° 0 to 30, clearance?: mm 0 to 100, ribShare?: number > 0 to 10 }
 * Every number is typed. Nothing is shipped as a recommended value: an empty rule does nothing, and the rib share is 1 (a rib as thick as the
 * wall) only until you type another; the app says it is not checked against any source.
 *
 * What the rule does: it gives the STARTING values of a new Shell (thickness), Draft (angle), Lip and groove (gap) and Printed hardware (least wall,
 * gap of a hinge or spline, a standoff's rib thickness = wall × share and
 * the lean of its ribs' sides = the draft angle), and marks the feature `followWall: true`. Changing the rule rewrites only
 * the features marked so; one without the mark keeps its numbers. The numbers a feature builds from stay in the feature itself, so every reader
 * of a feature (and an older build) needs nothing from the rule.
 */
export const RULE_KEYS = ['wall', 'draft', 'clearance', 'ribShare'];
export const RULE_RANGE = { wall: [1e-6, 1e5], draft: [0, 30], clearance: [0, 100], ribShare: [1e-6, 10] };
/** Feature types that can follow the rule. */
export const FOLLOW_TYPES = ['shell', 'draft', 'lipgroove', 'hardware'];
export const DEFAULT_SHARE = 1;
const GAP_KINDS = ['hinge', 'spline'];

const good = (k, v) => typeof v === 'number' && Number.isFinite(v) && v >= RULE_RANGE[k][0] && v <= RULE_RANGE[k][1];

/** A rule from a file: only the numbers that are right are kept; null when none is. */
export function readWallRule(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  for (const k of RULE_KEYS) if (good(k, raw[k])) out[k] = raw[k];
  return Object.keys(out).length ? out : null;
}

/** The share of the wall a rib is as thick as. */
export const ribShare = (part) => part.wallRule?.ribShare ?? DEFAULT_SHARE;

/** The values the rule gives a feature of this kind: { field: value }, {} when it has none. 64-bit. */
export function ruleValues(part, f) {
  const r = part.wallRule || {};
  const o = {};
  // rib draft follows the rule's draft angle; a rule without one takes the lean off a standoff that had it
  if (f.type === 'hardware' && f.kind === 'standoff' && (r.draft !== undefined || f.ribDraft > 0)) o.ribDraft = r.draft ?? 0;
  if (f.type === 'shell' && r.wall !== undefined) o.t = r.wall;
  else if (f.type === 'draft' && r.draft !== undefined) { o.angle = r.draft; if (f.angle2 !== undefined) o.angle2 = r.draft; }   // MW.1773: both sides
  else if (f.type === 'lipgroove' && r.clearance !== undefined) o.gap = r.clearance;
  else if (f.type === 'hardware') {
    if (r.wall !== undefined) {
      o.wall = r.wall;
      if (f.kind === 'standoff') o.ribT = +(r.wall * ribShare(part)).toPrecision(12);
    }
    if (r.clearance !== undefined && GAP_KINDS.includes(f.kind)) o.gap = r.clearance;
  }
  return o;
}

/** A new feature: give it the rule's starting values and the mark. Only when the part has a rule that has something for it. */
export function startFromRule(part, f, given = {}) {
  if (!FOLLOW_TYPES.includes(f.type) || !part.wallRule) return false;
  const v = ruleValues(part, f);
  if (!Object.keys(v).length) return false;
  for (const [k, x] of Object.entries(v)) if (!(k in given)) f[k] = x;
  if (!('followWall' in given)) f.followWall = true;
  return true;
}

/** The rule changed: the marked features take the new numbers. → the ids that changed. Features that do not follow are left alone. */
export function applyWallRule(part) {
  const changed = [];
  for (const f of part.features) {
    if (f.followWall !== true || !FOLLOW_TYPES.includes(f.type)) continue;
    let did = false;
    for (const [k, x] of Object.entries(ruleValues(part, f))) if (f[k] !== x) { f[k] = x; did = true; }
    if (did) changed.push(f.id);
  }
  return changed;
}

/** Set (or, with null/'' , clear) one number of the rule. → null, or an error key. An emptied rule is removed from the part. */
export function setRuleValue(part, key, value) {
  if (!RULE_KEYS.includes(key)) return 'wallrule.err.key';
  const r = { ...(part.wallRule || {}) };
  if (value === null || value === '' || value === undefined) delete r[key];
  else if (!good(key, value)) return 'wallrule.err.' + key;
  else r[key] = value;
  if (Object.keys(r).length) part.wallRule = r; else delete part.wallRule;
  return null;
}

/** A typed text as a number, or NaN. Plain decimals only. */
export const typed = (s) => (/^\s*[+-]?(\d+(\.\d*)?|\.\d+)\s*$/.test(String(s)) ? Number(s) : NaN);

/** Count of the features that follow (for the words under the panel). */
export const followers = (part) => part.features.filter((f) => f.followWall === true && FOLLOW_TYPES.includes(f.type));

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * fastener-check-asm.js — 0.14 MW.569: fastener-check.js read for the screws placed in an assembly (DOM-free).
 *
 *   checkInstance(asm, builds, world, instId) → { res (fastener-check checkScrew result), tapped: { name, depth }|null } | null
 *       null when the instance is not a screw of the standard-part tables. A screw's own class, condition and share are
 *       asm.parts[pid].part.stdPart.check (absent = 8.8 or SAE 5, dry, 0.75).
 *   checkPart(asm, builds, world, pid) → the worst result among the placed copies of that part, or null   (a set shows the worst)
 *   setCheck(asm, pid, patch) → true   writes the choice into the part's stdPart (one place for every copy of that part)
 */
import * as V from './vec.js';
import * as F from './fastener-stack.js';
import * as C from './fastener-check.js';
import { partSizes } from './shapes/parts.js';
import { presetOf } from './bom.js';
import { MATERIALS as SIM } from './materials.js';

const SCREWS = new Set(['iso4017', 'iso4014', 'asme-hex-bolt']);
export const isScrewPart = (p) => !!p?.part?.stdPart && SCREWS.has(p.part.stdPart.family) && p.part.stdPart.length > 0;

/** The yield a placed part's material gives: { yield, name } or null (no material, or one materials.js has no row for). */
function materialYield(p) {
  if (!p?.material) return null;
  const k = presetOf(p.material);
  return k >= 0 && k < SIM.length ? { yield: SIM[k].yield, name: SIM[k].name } : null;
}

export function checkInstance(asm, builds, world, instId) {
  const inst = asm.instances.find((i) => i.id === instId), p = inst && asm.parts[inst.part];
  if (!isScrewPart(p) || !world?.get(instId)) return null;
  const sp = p.part.stdPart;
  const row = partSizes(sp.family).find((z) => z.size === sp.size);
  if (!row) return null;
  const W = world.get(instId), o = V.applyMat(W, [0, 0, 0]), n = V.norm(V.applyDir(W, [0, 1, 0]));
  let best = null;   // the stack the screw goes through: the candidate whose first layer lies nearest under the head
  for (const q of asm.instances) {
    if (q.id === instId || asm.parts[q.part]?.part?.stdPart) continue;
    const b = builds.get(q.part);
    if (!b?.mesh || !world.get(q.id) || !F.roundsOnLine(b, world.get(q.id), o, n).some((r) => r.inner)) continue;
    let m;
    try { m = F.measureStack(asm, builds, world, { inst: q.id, o, n, r: row.d / 2, s: 0 }); } catch { continue; }
    if (m.error || !m.layers.length) continue;
    if (!best || m.layers[0].top > best.layers[0].top) best = m;
  }
  const last = best?.layers[best.layers.length - 1];
  const tapped = last?.tapped ? { name: last.name, depth: last.tapped.depth, inst: last.inst } : null;
  const cfg = C.cleanCheck(sp.check) || {};
  let tapY = null, tapName = null;
  if (tapped) {
    const q = asm.instances.find((i) => i.id === tapped.inst);
    tapY = materialYield(q && asm.parts[q.part]);
    if (tapY) tapName = tapY.name;
    else if (cfg.tap) { const r = C.tapYield(cfg.tap); if (r) { tapY = r; tapName = cfg.tap; } }
  }
  const engaged = tapped ? Math.min(sp.length + last.top, tapped.depth) : null;
  const res = C.checkScrew({ series: sp.family === 'asme-hex-bolt' ? 'inch' : 'metric', d: row.d, P: row.P, cls: cfg.cls, cond: cfg.cond, share: cfg.share,
    tapped: !!tapped, engaged, tapYield: tapY ? tapY.yield : null, tapName });
  res.tapKey = cfg.tap || null;
  return { res, tapped };
}

const rank = (r) => (r.res.engagement.state === 'short' ? 0 : r.res.engagement.state === 'unknown' ? 1 : 2);
export function checkPart(asm, builds, world, pid) {
  let worst = null;
  for (const i of asm.instances) {
    if (i.part !== pid) continue;
    const r = checkInstance(asm, builds, world, i.id);
    if (!r) continue;
    if (!worst || rank(r) < rank(worst) || (rank(r) === rank(worst) && (r.res.engagement.short || 0) > (worst.res.engagement.short || 0))) worst = r;
  }
  return worst;
}

export function setCheck(asm, pid, patch) {
  const p = asm.parts[pid];
  if (!isScrewPart(p)) return false;
  const next = { ...(p.part.stdPart.check || {}), ...patch };
  for (const k of Object.keys(next)) if (next[k] === undefined || next[k] === null || next[k] === '') delete next[k];
  const { check, ...rest } = p.part.stdPart;
  const clean = C.cleanCheck(next);
  p.part = { ...p.part, stdPart: clean ? { ...rest, check: clean } : rest };
  return true;
}

/** 0.14 MW.569: parts-list rows (bom.js bomRows) of the screws get `check` = { cls, torque (N m)|null, engage: 'yes'|'short'|'unknown'|'' }. */
export function annotateRows(asm, builds, world, rows) {
  if (!world) return rows;
  for (const r of rows) {
    if (!isScrewPart(asm.parts[r.pid])) continue;
    const c = checkPart(asm, builds, world, r.pid);
    if (!c) continue;
    const s = c.res.engagement.state;
    r.check = { cls: c.res.cls, torque: c.res.torque, engage: s === 'ok' ? 'yes' : s === 'none' ? '' : s };
  }
  return rows;
}

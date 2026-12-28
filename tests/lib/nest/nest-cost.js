/* SPDX-License-Identifier: Apache-2.0 */
/**
 * nest-cost.js — the figures of one nest, for quoting (s-3218): cut length, pierce count, scrap share and, from the prices and speeds
 * the person types, plate cost and cut time. DOM-free; imports only nest.js. Canonical here (lib/nest); the copies in PartCraft and
 * CadCraft's Nesting add-on are written by `node tools/nest/sync.mjs`. Lengths are the caller's units (the same as the result's).
 *
 *   loopLength(loop) → the exact length of a closed loop (straight pieces and bulge arcs)
 *   nestFigures(result, sheet, { keep = true }) → { cutLength, pierces, sheetArea, partArea, keptArea, keptPct, scrapPct, newPlates, roll }
 *       cutLength = every outline and hole of every placed part, each cut once (no lead-ins, no shared edges); pierces = one per
 *       closed outline or hole; sheetArea = the whole of every plate and remnant used (a roll: the length used × its width);
 *       keptArea = the leftovers that become remnants (keep); scrapPct = what is neither a part nor kept, as a share of sheetArea.
 *   nestQuote(figures, { price, speed, pierce }) → { cost, cutMin, pierceMin, timeMin }
 *       Every input is optional and nothing is assumed: cost = price per new plate × new plates (null without a price, and for a
 *       roll; remnants used are not charged); cutMin = cutLength / speed (units per minute; null without a speed); pierceMin =
 *       pierces × pierce (seconds each; null when not given); timeMin = cutMin + pierceMin (rapid moves are not counted).
 */
import { loopArea, regionArea } from './nest.js';

export function loopLength(loop) {
  let s = 0;
  for (let i = 0; i < loop.length; i++) {
    const p = loop[i], q = loop[(i + 1) % loop.length];
    const chord = Math.hypot(q.x - p.x, q.y - p.y);
    const th = 4 * Math.atan(Math.abs(p.b || 0));
    s += th > 1e-9 ? (chord / (2 * Math.sin(th / 2))) * th : chord;
  }
  return s;
}

export function nestFigures(result, sheet, { keep = true } = {}) {
  const roll = !(Number(sheet.w) > 0) || !Number.isFinite(Number(sheet.w));
  let cutLength = 0, pierces = 0, partArea = 0;
  for (const p of result.placed) {
    for (const l of p.loops) { cutLength += loopLength(l); pierces++; }
    partArea += p.area ?? p.loops.reduce((a, l, i) => a + (i ? -1 : 1) * Math.abs(loopArea(l)), 0);
  }
  const shapes = result.sheetShapes || result.sheets.map(() => ({ w: roll ? result.length : Number(sheet.w), h: Number(sheet.h), loops: null }));
  const sheetArea = result.placed.length ? shapes.reduce((a, s) => a + (s.loops ? regionArea(s.loops) : s.w * s.h), 0) : 0;
  const keptArea = keep ? (result.remnants || []).reduce((a, r) => a + r.area, 0) : 0;
  const pct = (v) => (sheetArea > 0 ? Math.max(0, Math.min(100, (100 * v) / sheetArea)) : 0);
  return {
    cutLength, pierces, sheetArea, partArea, keptArea, keptPct: pct(keptArea), scrapPct: pct(sheetArea - partArea - keptArea),
    newPlates: roll ? 0 : result.plates ?? shapes.filter((s) => !s.stock).length, roll,
  };
}

const given = (v) => (v === '' || v === null || v === undefined || !Number.isFinite(Number(v)) || Number(v) < 0 ? null : Number(v));

export function nestQuote(fig, { price, speed, pierce } = {}) {
  const pr = given(price), sp = given(speed), pc = given(pierce);
  const cost = pr !== null && !fig.roll ? pr * fig.newPlates : null;
  const cutMin = sp ? fig.cutLength / sp : null;
  const pierceMin = pc !== null ? (fig.pierces * pc) / 60 : null;
  return { cost, cutMin, pierceMin, timeMin: cutMin === null ? null : cutMin + (pierceMin || 0) };
}

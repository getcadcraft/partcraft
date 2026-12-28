/* SPDX-License-Identifier: Apache-2.0 */
/**
 * toolgroove.js — the data of the Tool groove step (MW.1530; DOM-free): defaults, the untrusted-file reader, what it depends on,
 * the file marker, and an operation's tool moves as the step's path. The solid itself is tool-sweep.js; krn-build.js builds it.
 *
 *   { type: 'toolgroove', tool: { kind: 'flat'|'ball'|'bull'|'sphere', d, cornerR? }, path: [PathItem], moves?, frame?,
 *     depth (mm the tip runs below the path), shank (mm of shank above the highest tip; null = up past the body), op }
 *   moves: an operation's own tool path ({k:'line',a,b} | {k:'arc',a,b,c:[x,y],sweep}), in `frame` { o, x, y, z } (the setup)
 *
 * Words the step's card shows are in the language files under toolgroove.*.
 */
import { t as tr } from './i18n.js';
import { expandCycle } from './cam-cycle.js';

export const GROOVE_KINDS = ['flat', 'ball', 'bull', 'sphere'];
export const GROOVE_OPS = ['add', 'cut', 'intersect', 'new'];
export const GROOVE_MOVES_MAX = 500;
export const grooveDefaults = () => ({ tool: { kind: 'flat', d: 10 }, path: [], depth: 0, shank: null, op: 'cut' });
/** A part with this step: an older PartCraft refuses it by its version. */
export const usesToolGroove = (part) => part.features.some((f) => f.type === 'toolgroove');

const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const point = (p) => Array.isArray(p) && p.length === 3 && p.every((v) => num(v, -1e7, 1e7));

/** The fields of a step read from a file (checked), written into g. `need` and `readPath` throw in words. */
export function readToolGroove(f, g, { need, readPath }) {
  const tool = f.tool || {};
  need(GROOVE_KINDS.includes(tool.kind) && num(tool.d, 1e-3, 1e5) && (tool.kind !== 'bull' || (num(tool.cornerR, 1e-3, 1e5) && tool.cornerR <= tool.d / 2 + 1e-9)), 'toolgroove.file.tool');
  need(GROOVE_OPS.includes(f.op), 'model.file.bad.the_operation');
  need(num(f.depth ?? 0, -1e6, 1e6), 'model.file.bad.the_distance');
  need(f.shank === undefined || f.shank === null || num(f.shank, 1e-3, 1e6), 'model.file.bad.the_distance');
  Object.assign(g, { tool: { kind: tool.kind, d: tool.d, ...(tool.kind === 'bull' ? { cornerR: tool.cornerR } : {}), ...(typeof tool.name === 'string' && tool.name ? { name: tool.name.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 80) } : {}) },
    path: readPath(f.path ?? []), depth: f.depth ?? 0, shank: f.shank ?? null, op: f.op });
  if (f.moves !== undefined && f.moves !== null) {
    need(Array.isArray(f.moves) && f.moves.length >= 1 && f.moves.length <= GROOVE_MOVES_MAX
      && f.moves.every((m) => m && point(m.a) && point(m.b) && (m.k === 'line' || (m.k === 'arc' && Array.isArray(m.c) && m.c.length === 2 && m.c.every((v) => num(v, -1e7, 1e7)) && num(m.sweep, -1000, 1000)))), 'toolgroove.file.moves');
    g.moves = f.moves.map((m) => (m.k === 'line' ? { k: 'line', a: [...m.a], b: [...m.b] } : { k: 'arc', a: [...m.a], b: [...m.b], c: [...m.c], sweep: m.sweep }));
    if (f.frame) {
      need(['o', 'x', 'y', 'z'].every((k) => point(f.frame[k])), 'toolgroove.file.moves');
      g.frame = { o: [...f.frame.o], x: [...f.frame.x], y: [...f.frame.y], z: [...f.frame.z] };
    }
  }
}

/**
 * The cutting moves of an operation's tool paths (cam-paths.js): feed and arc moves and the plunges of its cycles; rapids are
 * left out. → { moves, count } (moves in the paths' own frame), or { problem } in words.
 */
export function movesOfPaths(paths) {
  const moves = [];
  let frame = null, count = 0, first = true;
  for (const ph of paths) {
    if (!ph.moves || !ph.moves.length) continue;
    const fr = ph.frame || null;
    if (first) { frame = fr; first = false; } else if (JSON.stringify(fr) !== JSON.stringify(frame)) return { problem: tr('toolgroove.op.frames') };
    let pos = null;
    for (const m0 of ph.moves) {
      if (m0.k === 'probeset' || m0.k === 'probe') continue;
      for (const m of m0.k === 'cycle' ? expandCycle(m0) : [m0]) {
        if (m.k === 'dwell' || !m.p) continue;
        if (pos && m.k !== 'rapid' && m.k !== 'probe') {
          const moved = Math.hypot(m.p[0] - pos[0], m.p[1] - pos[1], m.p[2] - pos[2]) > 1e-6;
          if (m.k === 'arc' && m.sw) { moves.push({ k: 'arc', a: [...pos], b: [...m.p], c: [m.c[0], m.c[1]], sweep: m.sw }); count++; }
          else if (moved) {
            // a peck goes down the same hole again: what is already swept is left out
            const inside = moves.some((o) => o.k === 'line' && Math.hypot(o.a[0] - o.b[0], o.a[1] - o.b[1]) < 1e-9 && Math.hypot(pos[0] - o.a[0], pos[1] - o.a[1]) < 1e-9 && Math.hypot(m.p[0] - o.a[0], m.p[1] - o.a[1]) < 1e-9
              && Math.min(pos[2], m.p[2]) >= Math.min(o.a[2], o.b[2]) - 1e-9 && Math.max(pos[2], m.p[2]) <= Math.max(o.a[2], o.b[2]) + 1e-9);
            if (!inside) { moves.push({ k: 'line', a: [...pos], b: [...m.p] }); count++; }
          }
        }
        pos = m.p;
      }
    }
  }
  if (!count) return { problem: tr('toolgroove.op.no_moves') };
  if (count > GROOVE_MOVES_MAX) return { problem: tr('toolgroove.op.too_many', { count, max: GROOVE_MOVES_MAX }) };
  return { moves, count, frame };
}

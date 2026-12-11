/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-pack-ops.js — 0.14 MW.442: the packing run for a compute worker (computeWorker(['asm-pack-ops.js'])). DOM-free.
 *   op packVolume({ pieces: [{ id, copy, positions, indices }], opts }) → { placed, notFitted, cell }
 *   progress messages carry { done, total, placed: [{ id, copy, rot, pos }] }, so a Cancel keeps the arrangement so far.
 */
import { addOps } from './worker-ops.js';
import { packVolume } from './asm-pack3d.js';

addOps({
  packVolume({ pieces, opts }, ctx) {
    const list = pieces.map((p) => ({ id: p.id, copy: p.copy, mesh: { positions: p.positions, indices: p.indices } }));
    const r = packVolume(list, { ...opts, onProgress: (done, total, n, pk) => ctx.progress({ done, total, cell: pk.cell, placed: pk.placed.map((q) => ({ id: q.id, copy: q.copy, rot: q.rot, pos: q.lo })) }) });
    return { placed: r.placed.map((q) => ({ id: q.id, copy: q.copy, rot: q.rot, pos: q.pos })), notFitted: r.notFitted, cell: r.cell };
  },
});

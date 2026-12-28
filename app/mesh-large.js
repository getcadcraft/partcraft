/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mesh-large.js — MW.1534: what the open box says about a mesh file above the measured size, and the lighter copy it offers.
 *   MEASURED            the largest size the whole walk passed (open, add, cut, intersect, later steps, save, Undo) and its times,
 *                       in seconds, the app's own code on a workstation without the drawing (docs/market-builds/MW.1534-log.md)
 *   largeRows(o)        → { node, reduce() } the lines and the tick for the box
 *   reduceMesh(o)       → the lighter copy, made in the kernel's worker under the shared card (with Stop)
 */
import { computeWorker } from './compute-worker.js';
import { busy } from './app-busy.js';
import { throwIfStopped } from './open-stop.js';

export const MEASURED = { tris: 2000000, open: 2.3, cut: 4.8, later: 6.4 };

export function largeRows({ t, el, triangles }) {
  const box = el('input', { type: 'checkbox', dataset: { meshReduce: '1' } });
  const n = MEASURED.tris.toLocaleString();
  const node = el('div', { dataset: { meshLarge: '' } },
    el('p', { className: 'pc-note' }, t('app.mesh.large_note', { n: triangles.toLocaleString(), m: n, open: MEASURED.open, cut: MEASURED.cut, later: MEASURED.later })),
    el('p', { className: 'pc-muted' }, t('app.mesh.large_confirm')),
    el('label', { className: 'pc-check pc-mesh-row' }, box, t('app.mesh.large_reduce', { m: n }), el('small', {}, t('app.mesh.large_reduce_hint'))));
  return { node, reduce: () => box.checked };
}

export async function reduceMesh({ t, positions, indices, target = MEASURED.tris }) {
  const w = computeWorker(['mesh-kernel-worker.js'], { name: 'PartCraft mesh kernel' });   // i18n-ignore: a worker's name for developer tools
  try {
    return await busy({ title: t('app.mesh.reducing'), delayMs: 100 }, async (job) => {
      job.stage(t('app.mesh.reducing'));
      job.signal.addEventListener('abort', () => w.terminate(), { once: true });
      try {
        return await w.call('meshReduce', { positions: Float32Array.from(positions), indices: Uint32Array.from(indices), target, manifoldUrl: import.meta.resolve('manifold-3d') });
      } finally { throwIfStopped(job); }
    });
  } finally { w.terminate(); }
}

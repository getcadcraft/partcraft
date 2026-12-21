/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-slide-ui.js — the page side of "Slide until it touches" (0.16 MW.1034): runs the search in asm-slide.js behind the shared
 * working card (Stop / Esc: nothing moves), then makes ONE undo step through the caller's own move, and says what happened.
 *
 *   runSlide(ctx, { id, name, move: [dx,dy,dz] (mm), apply(share-scaled move) }) → the result, or null when nothing was searched
 * ctx: { asm(), builds(), M(), status(msg, keep), busy? }. `apply` makes the undo step (the same call Move uses).
 */
import { t } from './i18n.js';
import * as PU from './part-units.js';
import { busy } from './app-busy.js';
import { slideSteps, movingSet } from './asm-slide.js';

const mm = (v) => String(+Number(v).toFixed(3));
const later = () => new Promise((r) => setTimeout(r, 0));

export async function runSlide(ctx, { id, name, move, apply }) {
  const say = (key, p = {}) => PU.say(t, key, p, { mm: 'len' });
  if (!move.some((v) => Math.abs(v) > 1e-9)) { ctx.status(t('ui.asm.slide.none')); return null; }
  const asm = ctx.asm(), M = ctx.M();
  if (!asm || !M) { ctx.status(t('asm.clear.not_ready')); return null; }
  const mine = movingSet(asm, id), outer = (a, b) => (mine.has(a) ? b : a);
  const nameOf = (i) => asm.instances.find((x) => x.id === i)?.name || i;
  const L = Math.hypot(...move), budgetMs = 2000;
  let r = null, stopped = false;
  try {
    r = await busy({ title: t('ui.asm.slide.working', { name }), delayMs: 300 }, async (job) => {
      const g = slideSteps(asm, ctx.builds(), M, { inst: id, move, budgetMs });
      try {
        for (;;) {
          if (job.signal?.aborted) { stopped = true; return null; }
          const s = g.next();
          if (s.done) return s.value;
          await later();
        }
      } finally { g.return?.(); }
    });
  } catch (err) {
    ctx.status(err?.code === 'slide.fixed' ? t('ui.asm.slide.err.fixed') : err?.code === 'slide.no_part' ? t('ui.asm.slide.err.no_part') : err?.code === 'slide.none' ? t('ui.asm.slide.none') : (err?.message || String(err)));
    return null;
  }
  if (stopped || !r) { ctx.status(t('ui.asm.slide.stopped')); return null; }
  const rest = r.resting.length ? ' ' + t('ui.asm.slide.resting', { list: [...new Set(r.resting.flat())].filter((i) => i !== id).map(nameOf).join(', ') }) : '';
  if (r.overlapping.length) { const [a, b] = r.overlapping[0]; ctx.status(t('ui.asm.slide.overlap', { name, other: nameOf(outer(a, b)) })); return r; }
  if (r.timedOut) { ctx.status(t('ui.asm.slide.timeout', { sec: String(budgetMs / 1000) })); return r; }
  const other = r.stopped ? nameOf(outer(r.a, r.b)) : '';
  if (r.stopped && r.share === 0) { ctx.status(t('ui.asm.slide.rests', { name, other }) + rest); return r; }
  apply(move.map((v) => v * r.share));
  ctx.status((r.stopped ? say('ui.asm.slide.met', { name, other, mm: mm(r.distance) }) : say('ui.asm.slide.free', { name, mm: mm(L) })) + rest);
  return r;
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * export-threads.js — "Cut cosmetic threads in the file": a mesh or STEP export with every cosmetic thread modelled, while the open
 * part keeps them cosmetic (DOM-free; the dialogs are export-threads-ui.js).
 *
 * A COPY of the part is made in which every cosmetic Thread feature and every tapped hole is Modelled with one clearance; the copy is
 * rebuilt by the mesh kernel (the one that cuts threads) and the file is written from that build. The copy is then dropped.
 *
 *   cosmeticThreads(part, regen?) → { list: [{ id, name, count }], count }   what would be cut (regen: only features that built)
 *   startClearance(part) → mm       the part's Print clearance, else the modelled thread's default
 *   threadedCopy(part, ids, clearance) → a deep copy with those features modelled
 *   buildThreaded({ part, regen, clearance, build }) → Promise<{ part, regen, ids, cut, refused: [{ id, name, why }] }>
 *       build(copy) → a rebuild of the copy. A thread the kernel cannot cut is left cosmetic and listed in `refused`; any other step
 *       that built in the open part and not in the copy throws ThreadExportError (no half part is ever written).
 */
import { DEFAULT_CLEARANCE, goodPrintClearance } from './threads.js';
import { t } from './i18n.js';

export const THREAD_WARN_COUNT = 40;
export const CLEARANCE_MAX = 5;

export class ThreadExportError extends Error {}

export const startClearance = (part) => (goodPrintClearance(part?.printClearance) ? part.printClearance : DEFAULT_CLEARANCE);
export const goodClearance = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= CLEARANCE_MAX;

const isCosmetic = (f) => !f.modelled && ((f.type === 'thread' && !!f.faces?.length) || (f.type === 'hole' && f.kind === 'tapped'));

export function cosmeticThreads(part, regen = null) {
  const list = [];
  for (const f of part?.features || []) {
    if (!isCosmetic(f)) continue;
    const res = regen?.results?.get(f.id);
    if (regen ? res?.status !== 'ok' : f.suppressed) continue;
    let count = regen?.threads?.get(f.id)?.list?.length || (f.type === 'thread' ? f.faces.length : 1);
    // a pattern or mirror of a tapped hole copies its cut, so its copies get threads too
    for (const p of part.features) {
      if (!p.seeds?.includes(f.id) || regen?.results?.get(p.id)?.status !== 'ok') continue;
      const made = regen.toolBoxes?.get(p.id)?.length || 0;
      const seeds = p.seeds.reduce((n, id) => n + (regen.toolBoxes?.get(id)?.length || 0), 0);
      if (made && seeds) count += (made / seeds) * (regen.threads?.get(f.id)?.list?.length || 1);
    }
    list.push({ id: f.id, name: f.name, count: Math.round(count) });
  }
  return { list, count: list.reduce((n, x) => n + x.count, 0) };
}

export function threadedCopy(part, ids, clearance) {
  const copy = structuredClone(part);   // deep: no array or object is shared with the open part
  const want = new Set(ids);
  for (const f of copy.features) {
    if (!want.has(f.id)) continue;
    f.modelled = true;
    f.clearance = clearance;
    delete f.followClearance;
  }
  // an equation that drives one of these clearances would write its own value over the chosen one
  if (copy.params?.links) copy.params.links = copy.params.links.filter((l) => !ids.some((id) => l.target === id + '.clearance'));
  return copy;
}

export async function buildThreaded({ part, regen, clearance, build }) {
  const found = cosmeticThreads(part, regen);
  let ids = found.list.map((x) => x.id);
  const refused = [];
  for (;;) {
    const copy = threadedCopy(part, ids, clearance);
    const r = await build(copy);
    if (!r || !r.results) throw new ThreadExportError(t('thread.export.err.no_build'));
    const bad = ids.filter((id) => r.results.get(id)?.status === 'error');
    if (bad.length) {
      for (const id of bad) refused.push({ id, name: found.list.find((x) => x.id === id).name, why: r.results.get(id).message || '' });
      ids = ids.filter((id) => !bad.includes(id));
      continue;
    }
    // every step that built in the open part must build in the copy
    for (const f of part.features) {
      if (regen?.results?.get(f.id)?.status !== 'ok') continue;
      const now = r.results.get(f.id);
      if (now?.status !== 'ok') throw new ThreadExportError(t('thread.export.err.step', { name: f.name, why: now?.message || t('thread.export.err.not_built') }));
    }
    if (regen?.mesh && !r.mesh) throw new ThreadExportError(t('thread.export.err.no_build'));
    const cut = found.list.filter((x) => ids.includes(x.id)).reduce((n, x) => n + x.count, 0);
    return { part: copy, regen: r, ids, cut, refused };
  }
}

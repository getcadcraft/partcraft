/* SPDX-License-Identifier: Apache-2.0 */
/**
 * tsrun.mjs — `partcraft run <part.ts>`: the steps a TypeScript script gathered with `part` (cs-ts-part.js) are added to a part
 * with no window open, through the same feature tools the Script workspace uses (ws-script-part.js, feature-edit.js). Nothing here
 * knows a part's rules; this only gives the tools a part, a history and a kernel.
 *
 *   createStepSession({ P, doc, build }) → Promise<{ part(), picture(), apply(records, stamp?) → Promise<{ ok, count, added, changed } | { ok: false, message, line }> }>
 *     doc: the part to add to (changed in place or replaced); build(part) → Promise<{ k, r }> on the kernel that checks the steps.
 *     added: the new features ({ name, type }) in order; changed: how many records changed what was there (MW.1613). A refused
 *     record leaves the part as it was.
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DEV = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), 'public_html/assets/apps/partcraft/dev/');

export async function createStepSession({ P, doc: start, build }) {
  const { applyPartSteps } = await import(pathToFileURL(DEV + 'ws-script-part.js').href);
  const { partPicture, partStamp } = await import(pathToFileURL(DEV + 'cs-ts-picture.js').href);
  const { ADD_TOOLS } = await import(pathToFileURL(DEV + 'cs-ts-part.js').href);
  let doc = start, cache = null;
  const hist = new P.History();
  const built = async () => { const key = JSON.stringify(doc); if (!cache || cache.key !== key) cache = { key, r: (await build(doc)).r }; };
  const env = {
    prefix: 'Script: ', part: () => doc, regen: () => cache.r, built,
    commit: (label, fn) => { hist.push(doc, label); return fn(); },
    undoDepth: () => hist.undoStack.length,
    squash: (n, label) => hist.squash(doc, n, label),
    relabelUndo: (label) => { const e = hist.undoStack[hist.undoStack.length - 1]; if (e) e.label = label; },
    undo: () => { const r = hist.undo(doc); if (r) doc = P.readPart(r.part); },
    dropRedo: () => { hist.redoStack.length = 0; },
    label: (n) => `Script: ${n} steps`,
    stamp: () => partStamp(doc),
  };
  return {
    part: () => doc,
    picture: () => partPicture(doc),
    async apply(records, stamp = null) {
      const had = new Set(doc.features.map((f) => f.id));
      await built();
      const r = await applyPartSteps(records, env, stamp);
      if (!r.ok) return r;
      return { ok: true, count: r.count, changed: records.filter((x) => !ADD_TOOLS.includes(x.tool)).length, added: doc.features.filter((f) => !had.has(f.id)).map((f) => ({ name: f.name, type: f.type })) };
    },
  };
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * stack-follow-ui.js — measures a part's drawing dimensions inside an assembly (0.16 MW.1128, the size that follows).
 *
 *   createMeasurer({ builds(), buildOf(inst) → the part's build (a regen result) | null, partOf(inst) → part | null, M(), again() })
 *     → { measureOf(inst, dimId) → { value (mm), lost } | undefined, forget() }
 * The assembly keeps one build per part (the regenerate result: mesh, frames, results, named edges and faces: all that
 * `dimModel` needs), so nothing is rebuilt. The part's sheets are composed off to the side the way the drawing check does
 * (meshViews → composeSheets → measureDim of each linear dimension, the drawing's own functions), once per part per build and
 * drawing, kept; `again()` is called when a measuring has finished so the card is drawn once more. The exact kernel's views are
 * not made here: with it the size stays the stored number (the mark then says only the tolerance follows).
 */
import { meshViews, composeSheets, partHoles, addReferenceLines } from './drawing.js';
import { dimModel, measureDim } from './drawing-dims.js';
import { exportBodies, referenceMesh } from './bodies.js';
import { threadNotes } from './threads.js';
import { LINEAR } from './stack-follow.js';

export function createMeasurer(h) {
  const cache = new WeakMap();   // build → { key, vals: Map(dim id → { value, lost }), running }
  const keyOf = (part) => part.drawing?.dims ? JSON.stringify([part.drawing.dims.map((m) => [m.id, m.type, m.view, m.refs, m.src]), part.drawing.views, part.drawing.section, part.drawing.breakouts, part.drawing.sheets]) : '';

  function measure(part, build) {
    const d = part.drawing || {};
    const mesh = exportBodies(part, build, { hidden: false }).mesh;
    const data = meshViews(mesh, { M: h.M(), section: d.section, drawing: d, faces: build.faces, faceBody: build.faceBody });
    Object.assign(data, addReferenceLines(data, referenceMesh(part, build)), { threads: threadNotes(build.threads) });
    const holes = partHoles(part, build), model = dimModel(part, build, holes);
    const sheets = composeSheets(data, { name: part.name, drawing: d, annotate: undefined, material: part.material?.name, holes, model });
    const maps = Object.assign({}, ...sheets.map((s) => s.maps));
    const vals = new Map();
    for (const m of d.dims || []) {
      if (!LINEAR.includes(m.type)) continue;
      const map = maps[m.view];
      let g = null;
      try { g = map ? measureDim(m, model, map, data) : null; } catch { g = null; }
      vals.set(m.id, g && Number.isFinite(g.value) ? { value: g.value, lost: !!g.lost } : { value: NaN, lost: true });
    }
    return vals;
  }

  function measureOf(inst, dimId) {
    const part = h.partOf(inst), build = h.buildOf(inst);
    if (!part?.drawing?.dims?.length || !build?.mesh || h.exact?.()) return undefined;
    const key = keyOf(part);
    let c = cache.get(build);
    if (!c || c.key !== key) { c = { key, vals: null, running: false }; cache.set(build, c); }
    if (!c.vals && !c.running) {
      c.running = true;
      // off the click: the sheets are composed once, then the card is drawn again
      Promise.resolve().then(() => { try { c.vals = measure(part, build); } catch { c.vals = new Map(); } c.running = false; h.again(); });
    }
    return c.vals ? c.vals.get(dimId) : undefined;
  }
  return { measureOf, forget() {} };
}

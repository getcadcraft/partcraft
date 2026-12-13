/* SPDX-License-Identifier: Apache-2.0 */
/**
 * outlines-mesh.js — 0.14 MW.387: Solid from outlines on the mesh kernel (DOM-free).
 * Each sketch's closed profile is extruded both ways along its plane normal by outlines.js' length rule; the solids are intersected
 * (any number up to three: the mesh kernel has no limit of two) and handed back as one tool with the feature's operation.
 * Result info: { outlines: n, volume (mm³ of the solid made), halves: [mm] }.
 */
import * as V from './vec.js';
import { profile } from './sketch.js';
import { outlineHalf, outlinesProblem } from './outlines.js';
import { t } from './i18n.js';

export function installOutlinesMesh(FEATURES, { fail }) {
  FEATURES.outlines = (f, ctx) => {
    const picks = [];
    for (const id of f.sketches) {
      const sf = ctx.part.features.find((g) => g.id === id);
      const frame = ctx.frames.get(id);
      if (!sf || sf.type !== 'sketch' || !frame) fail(t('outlines.err.gone'));
      const pr = profile(sf.sketch, ctx.part.resolution);
      const closed = !pr.error && pr.loops.length > 0;
      picks.push({ id, name: sf.name, frame, pr, closed, error: pr.error || null });
    }
    const prob = outlinesProblem(picks);
    if (prob) fail(t(prob.key, prob.vars));
    const pts = picks.map((p) => p.pr.loops.flat().map((q) => V.toWorld(p.frame, q[0], q[1])));
    const halves = outlineHalf(picks.map((p) => p.frame), pts);
    let solid = null;
    picks.forEach((p, i) => {
      const cs = ctx.T(new ctx.M.CrossSection(p.pr.loops, 'EvenOdd'));
      if (cs.isEmpty() || cs.area() < 1e-12) fail(t('outlines.err.open', { sketch: p.name }));
      const h = halves[i];
      const prism = ctx.T(ctx.T(ctx.T(cs.extrude(2 * h)).translate([0, 0, -h])).transform(V.frameMatrix(p.frame)));
      solid = solid ? ctx.T(solid.intersect(prism)) : prism;
    });
    if (!solid || solid.isEmpty() || !(solid.volume() > 1e-9)) fail(t('outlines.err.empty'));
    const volume = solid.volume();
    return { tools: [{ m: solid, op: f.op }], info: { outlines: picks.length, volume, halves } };
  };
}

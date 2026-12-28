/* SPDX-License-Identifier: Apache-2.0 */
/** mw1548-block.mjs — the MW.1548 test block for both kernels: 60 × 40 × 20 (Z up), a hole of 10 along Z at (20, 15), the vertical edge at (60, 40) filleted at 8. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { exactBuilder } from './mw1272-bodies.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const i18n = await import(DEV + 'i18n.js');
export const I18N = i18n.t;
i18n.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
export const S = await import(DEV + 'sketch.js'), P = await import(DEV + 'part.js'), B = await import(DEV + 'brep.js'), V = await import(DEV + 'vec.js');
const { regenerate } = await import(DEV + 'kernel.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();
const exact = await exactBuilder();

export const builders = {
  default: async (part) => regenerate(P.readPart(P.toJSON(part)), M, { checkpoints: false }),
  exact: async (part) => exact(P.readPart(P.toJSON(part))),
};

/** The block without the fillet, then the fillet on the edge the given kernel names (the part is the same file in both). */
export async function block(build, depth = 20) {
  const part = P.newPart('Block');
  const sk = S.newSketch();
  S.addRect(sk, [0, 0], [60, 40]);
  S.addCircle(sk, [20, 15], 5);
  const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
  const ex = P.addFeature(part, 'extrude', { sketch: s.id, depth });
  const r = await build(part);
  const e = r.edges.find((x) => x.type === 'line' && Math.abs(x.a[0] - 60) < 1e-6 && Math.abs(x.a[1] - 40) < 1e-6 && Math.abs(x.b[0] - 60) < 1e-6 && Math.abs(x.b[1] - 40) < 1e-6);
  if (!e) throw new Error('no vertical edge at (60,40): ' + r.edges.map((x) => x.type + ' ' + x.a + ' ' + x.b).join(' | ') + [...r.results.values()].map((x) => x.message).join());
  const fl = P.addFeature(part, 'fillet', { edges: [B.edgeRef(e)], r: 8 });
  return { part, sketch: s, extrude: ex, fillet: fl };
}

/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: STEP file content; the refusals are worded by the keys File > Export uses. */
/**
 * step-script.js — MW.1549: the open part (or a script's model) as STEP text, synchronously, for CraftScript's save('x.step', …)
 * in the script worker and in Node (DOM-free). The same writers and text passes as File > Export.
 *
 *   partStep(part, regen, { schema: 'ap242'|'ap214'|'ap203', faceted, bodiesAsProducts }) → { text, bodies, clear }
 *   modelStep(model mesh, name, opts) → { text }   (faceted: a script's model has triangles only)
 */
import { stepExact } from './step-exact.js';
import { stepFaceted } from './export.js';
import { exportRegen } from './bodies.js';
import { colorPlan } from './step-part-colors.js';
import { nameStepSolids } from './step-names.js';
import { finishStep } from './step-body-products.js';
import { asAp203 } from './step-ap203.js';
import { addStepMaterial } from './step-material.js';
import { t } from './i18n.js';

export const SCHEMAS = { ap242: 'AP242', ap214: 'AP214', ap203: 'AP203' };
const zUp = (mesh) => {
  const P = mesh.positions, up = new Float64Array(P.length);
  for (let i = 0; i < P.length; i += 3) { up[i] = P[i]; up[i + 1] = -P[i + 2]; up[i + 2] = P[i + 1]; }
  return { ...mesh, positions: up };
};
const schemaOf = (s) => {
  const v = SCHEMAS[String(s || 'ap242').toLowerCase()];
  if (!v) throw new Error(t('mw1549.script.schema', { schema: String(s).slice(0, 20) }));
  return v;
};

export function partStep(part, regen, { schema = 'ap242', faceted = false, bodiesAsProducts = false } = {}) {
  const sc = schemaOf(schema);
  if (!regen?.mesh?.indices?.length) throw new Error(t('app.export.no_solid'));
  const built = exportRegen(part, regen, { hidden: false });
  const name = String(part.name || 'Part');
  const plan = colorPlan(part, built), paint = plan && sc !== 'AP203' ? plan : null;
  const own = paint && !paint.fromFile;
  let text, material = part.material || null;
  if (!faceted) {
    try {
      const o = stepExact(paint && !own ? paint.regen : built, name, { schema: sc, segments: part.resolution || 64, material, faceGroups: paint && !own ? paint.groups : null });
      text = nameStepSolids(o.text, part, built);
      if (paint) text = own ? paint.place(text) : paint.apply(text, o.groupIds);
    } catch (err) {
      throw new Error(t('app.export.step_failed', { error: err.code === 'open' ? t('app.export.step_open') : err.code === 'no_solid' ? t('app.export.no_solid') : err.code === 'too_big' ? t('app.export.step_too_big', { n: Number(err.detail).toLocaleString('en') }) : err.message }));
    }
  } else {
    const s = stepFaceted(zUp(paint ? paint.regen.mesh : built.mesh), name, { schema: sc, faceGroups: paint?.groups || null });
    text = paint ? paint.apply(s.text, s.groupIds) : s.text;
    text = nameStepSolids(addStepMaterial(text, material).text, part, built);
    if (sc === 'AP203') text = asAp203(text);
  }
  const done = finishStep(text, { part, regen: built, bodiesAsProducts, material });
  return { ...done, text: sc === 'AP203' ? asAp203(done.text) : done.text };
}

export function modelStep(mesh, name, { schema = 'ap242' } = {}) {
  return { text: stepFaceted(zUp(mesh), name, { schema: schemaOf(schema) }).text };
}

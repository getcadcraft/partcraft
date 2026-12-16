/**
 * 0.14 MW.464: the mass cell of a drawing's title block. Pure functions (Node-tested in tools/partcraft-test/test-drawing-mass.mjs).
 *   massGrams({ volume mm³, density g/cm³ }) → grams or null (no volume or no density)
 *   asmMass(bomRows) → { g, partial } | null   total over the parts list rows; a part with no material counts 0 and sets partial
 *   massText(mass, { inch }) → the cell's text: grams under 1 kg, else kg; ounces under 1 lb, else lb (">= " in front when partial, "—" when unknown)
 *   cellWidths(hasStatus) → { material, mass } widths in the 180 mm block's units
 */
import { weighPart, hasBodyMaterials } from './body-material.js';   // 0.15 MW.798

const G_PER_OZ = 28.349523125, G_PER_LB = 453.59237;

export function massGrams({ volume, density } = {}) {
  if (!(Number.isFinite(volume) && volume > 0) || !(Number.isFinite(density) && density > 0)) return null;
  return volume * density / 1000;
}

export function asmMass(rows) {
  let g = 0, partial = false, any = false;
  for (const r of rows || []) {
    const each = r.massTotal;
    if (Number.isFinite(each) && each >= 0) { g += each; any = true; } else partial = true;
  }
  return any ? { g, partial } : null;
}

const fix = (v, d) => v.toFixed(d);

export function massText(mass, { inch = false } = {}) {
  if (!mass || !Number.isFinite(mass.g)) return '—';
  const g = mass.g, pre = mass.partial ? '>= ' : '';
  if (inch) {
    if (g < G_PER_LB) { const oz = g / G_PER_OZ; if (Number(fix(oz, oz < 10 ? 2 : 1)) < 16) return pre + fix(oz, oz < 10 ? 2 : 1) + ' oz'; }
    const lb = g / G_PER_LB;
    return pre + fix(lb, lb < 100 ? 2 : 1) + ' lb';
  }
  if (g < 1000) {
    const s = fix(g, g < 10 ? 1 : 0);
    if (Number(s) < 1000) return pre + s + ' g';
  }
  const kg = g / 1000;
  return pre + fix(kg, kg < 10 ? 3 : 2) + ' kg';
}

export const cellWidths = (hasStatus) => (hasStatus ? { material: 38, mass: 22 } : { material: 70, mass: 30 });

/** The mass { g, partial } of a part as built: its volume (reference bodies left out, as the parts list does) × its material's density; null with no material. `keep` = bodies.js exportBodies. */
export function partMass(part, regen, keep) {
  const st = regen?.stats;
  if (!st) return null;
  if (hasBodyMaterials(part)) {   // 0.15 MW.798: each body with its own density
    const w = weighPart(part, regen);
    if (w.own) return w.grams === null ? null : { g: w.grams, partial: false };
  }
  if (!part?.material) return null;
  const kept = regen.faceBody && keep ? keep(part, regen, { hidden: false }) : null;
  const g = massGrams({ volume: kept?.reference ? kept.volume : st.volume, density: part.material.density });
  return g === null ? null : { g, partial: false };
}

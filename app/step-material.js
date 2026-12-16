/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: STEP file content (the app words what is said about it). */
/**
 * step-material.js — the part's material and density as STEP records (DOM-free). Written from ISO 10303-41 / -45 entity
 * definitions (AP214 and AP242 share them):
 *   MATERIAL_DESIGNATION(name, (product_definition))
 *   PROPERTY_DEFINITION('material property','material name', pd) → a DESCRIPTIVE_REPRESENTATION_ITEM with the name
 *   PROPERTY_DEFINITION('material property','density', pd)       → a MEASURE_REPRESENTATION_ITEM in the derived unit
 *                                                                  kg · m⁻³ (NAME_ATTRIBUTE 'kg/m^3')
 * The part keeps its density in g/cm³; the file has kg/m³. The reader is step/read.js.
 */
import { formatString } from './step/part21.js';

/** The material as it can be written ({ name, density g/cm³ }), or null. */
export function writableMaterial(m) {
  if (!m || typeof m !== 'object' || typeof m.density !== 'number' || !Number.isFinite(m.density) || !(m.density > 0)) return null;
  const name = String(m.name ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 60);
  return { name: name || 'Custom', density: m.density };
}

const realText = (v) => { const s = String(Number(v.toPrecision(12))); return s.includes('e') ? s.toUpperCase().replace(/^(-?\d+)E/, '$1.E') : s.includes('.') ? s : s + '.'; };

/** Adds the records with `add(entity text) → '#n'`, about the product definition `pd` ('#n'). */
export function materialRecords(add, pd, material) {
  const m = writableMaterial(material);
  if (!m) return null;
  const name = formatString(m.name);
  add(`MATERIAL_DESIGNATION(${name},(${pd}))`);
  const ctx = add("REPRESENTATION_CONTEXT('material property','material property')");
  const property = (what, item) => {
    const def = add(`PROPERTY_DEFINITION('material property','${what}',${pd})`);
    const rep = add(`REPRESENTATION('${what}',(${item}),${ctx})`);
    add(`PROPERTY_DEFINITION_REPRESENTATION(${def},${rep})`);
  };
  property('material name', add(`DESCRIPTIVE_REPRESENTATION_ITEM(${name},${name})`));
  const kg = add('(MASS_UNIT()NAMED_UNIT(*)SI_UNIT(.KILO.,.GRAM.))');
  const metre = add('(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT($,.METRE.))');
  const unit = add(`DERIVED_UNIT((${add(`DERIVED_UNIT_ELEMENT(${kg},1.)`)},${add(`DERIVED_UNIT_ELEMENT(${metre},-3.)`)}))`);
  add(`NAME_ATTRIBUTE('kg/m^3',${unit})`);
  property('density', add(`MEASURE_REPRESENTATION_ITEM('density measure',POSITIVE_RATIO_MEASURE(${realText(m.density * 1000)}),${unit})`));
  return m;
}

/**
 * The records added to a STEP text another writer made (the exact kernel's). Only a file with exactly one product
 * definition takes them; anything else is returned as it is. → { text, material: written | null }
 */
export function addStepMaterial(text, material) {
  const none = { text, material: null };
  if (!writableMaterial(material)) return none;
  const pds = [...text.matchAll(/(#\d+)\s*=\s*PRODUCT_DEFINITION\s*\(/g)];
  const end = text.lastIndexOf('ENDSEC;');
  if (pds.length !== 1 || end < 0) return none;
  let n = 0;
  for (const x of text.matchAll(/#(\d+)\s*=/g)) n = Math.max(n, +x[1]);
  const lines = [];
  const written = materialRecords((s) => { lines.push(`#${++n}=${s};`); return '#' + n; }, pds[0][1], material);
  return { text: text.slice(0, end) + lines.join('\n') + '\n' + text.slice(end), material: written };
}

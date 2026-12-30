/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: STEP file content and reason codes (the app words them). */
/**
 * pmi-write.js — datums, geometric tolerances and dimensions written into a STEP AP242 file as data tied to faces, from the published
 * long-form EXPRESS schema (ISO 10303-47, -101) and public test files. DOM-free; the reader of the same records is pmi.js.
 *
 *   frameOfStep(text) → { pds, rep, context, lengthUnit, next, rest } | { why: 'schema'|'records'|'unit' }
 *   pmiRecords(annotations, dimensions, ids, { next }) → { lines, leftOut: [{ id, why }], counts: { datums, tolerances, dimensions } }
 *       ids = { pds, rep, lengthUnit,
 *               target(item, slot) → { items: [n of ADVANCED_FACE or EDGE_CURVE] } | { why },   slot 0/1 of a dimension, 'origin', 'm<i>'
 *               measure(item) → { value, ends?: true } | { why },  series(item) → { values: [{ i, value }] } | { why } }
 *   addPmi(text, lines) → the text with the lines appended at the end of its DATA section (nothing before them changes).
 */

export const TYPE_OF_CHAR = {
  straightness: 'STRAIGHTNESS_TOLERANCE', flatness: 'FLATNESS_TOLERANCE', circularity: 'ROUNDNESS_TOLERANCE', cylindricity: 'CYLINDRICITY_TOLERANCE',
  profileLine: 'LINE_PROFILE_TOLERANCE', profileSurface: 'SURFACE_PROFILE_TOLERANCE', perpendicularity: 'PERPENDICULARITY_TOLERANCE',
  angularity: 'ANGULARITY_TOLERANCE', parallelism: 'PARALLELISM_TOLERANCE', position: 'POSITION_TOLERANCE', concentricity: 'CONCENTRICITY_TOLERANCE',
  symmetry: 'SYMMETRY_TOLERANCE', circularRunout: 'CIRCULAR_RUNOUT_TOLERANCE', totalRunout: 'TOTAL_RUNOUT_TOLERANCE',
};
const MODIFIER = { M: '.MAXIMUM_MATERIAL_REQUIREMENT.', L: '.LEAST_MATERIAL_REQUIREMENT.' };
const fin = (v) => typeof v === 'number' && Number.isFinite(v);

/** A STEP real: always with a decimal point. */
export function real(v) {
  if (!fin(v) || Math.abs(v) < 1e-12) return '0.';
  let [m, e] = Number(v.toPrecision(12)).toExponential().toUpperCase().split('E');
  if (+e > -7 && +e < 15) { const s = String(Number(v.toPrecision(12))); return s.includes('.') ? s : s + '.'; }
  if (!m.includes('.')) m += '.';
  return `${m}E${parseInt(e, 10)}`;
}
/** A STEP string: printable ASCII as it is, everything else in \X2\ form. */
export function str(s) {
  const out = String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\\/g, '\\\\').replace(/'/g, "''")
    .replace(/[^\x20-\x7e]+/g, (run) => '\\X2\\' + [...Array(run.length).keys()].map((i) => run.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0')).join('') + '\\X0\\');
  return "'" + out + "'";
}

/** The records of a written part file the new records hang from. */
export function frameOfStep(text) {
  if (!/FILE_SCHEMA\s*\(\s*\(\s*'AP242/.test(text)) return { why: 'schema' };
  const pds = /(#\d+)\s*=\s*PRODUCT_DEFINITION_SHAPE\s*\(/.exec(text);
  const rep = /(#\d+)\s*=\s*ADVANCED_BREP_SHAPE_REPRESENTATION\s*\([^;]*?,\s*(#\d+)\s*\)\s*;/.exec(text);
  const lu = /(#\d+)\s*=\s*\(\s*LENGTH_UNIT\s*\(\s*\)\s*NAMED_UNIT\s*\(\s*\*\s*\)\s*SI_UNIT\s*\(\s*\.MILLI\.\s*,\s*\.METRE\.\s*\)\s*\)/.exec(text);
  if (!pds || !rep) return { why: 'records' };
  if (!lu) return { why: 'unit' };
  let max = 0;
  for (const m of text.matchAll(/^\s*#(\d+)\s*=/gm)) if (+m[1] > max) max = +m[1];
  return { pds: pds[1], rep: rep[1], context: rep[2], lengthUnit: lu[1], next: max + 1 };
}

export function addPmi(text, lines) {
  if (!lines.length) return text;
  const at = text.lastIndexOf('ENDSEC;');
  return text.slice(0, at) + lines.join('\n') + '\n' + text.slice(at);
}

/** A size note's text that says what it measures: "⌀10", "Ø10 H7", "R5", "width 8" → { type, value, fit? } or null. */
export function sizeFromText(text) {
  const m = /^\s*(⌀|Ø|ø|R|width|W)\s*([0-9]+(?:[.,][0-9]+)?)\s*(?:mm)?\s*([A-Za-z]{1,2}[0-9]{1,2})?\s*$/.exec(String(text || ''));
  if (!m) return null;
  const type = /^(⌀|Ø|ø)$/.test(m[1]) ? 'diameter' : m[1] === 'R' ? 'radius' : 'width';
  return { type, value: Number(m[2].replace(',', '.')), ...(m[3] ? { fit: m[3] } : {}) };
}

export function pmiRecords(annotations, dimensions, ids, { next }) {
  const lines = [], leftOut = [], counts = { datums: 0, tolerances: 0, dimensions: 0 };
  let n = next;
  const add = (body) => { const id = '#' + n++; lines.push(`${id}=${body};`); return id; };
  const leave = (a, why, extra) => leftOut.push({ id: a.id, why, ...extra });
  const { pds, rep, lengthUnit, context } = ids;
  const lengthOf = (v, positive) => `${positive ? 'POSITIVE_LENGTH_MEASURE' : 'LENGTH_MEASURE'}(${real(v)}),${lengthUnit}`;
  const measureItem = (v, label) => add(`(LENGTH_MEASURE_WITH_UNIT()MEASURE_REPRESENTATION_ITEM()MEASURE_WITH_UNIT(${lengthOf(v, v > 0)})REPRESENTATION_ITEM(${str(label)}))`);

  // ---- one aspect per set of faces, shared by everything on it; the sets that carry a datum are datum features
  const keyOf = (items) => items.slice().sort((a, b) => a - b).join(',');
  const aspects = new Map();
  const aspectOf = (items, feature = false) => {
    const key = keyOf(items);
    let got = aspects.get(key);
    if (got) return got;
    got = add(`${feature ? 'DATUM_FEATURE' : 'SHAPE_ASPECT'}('','',${pds},.T.)`);
    aspects.set(key, got);
    for (const f of items) add(`GEOMETRIC_ITEM_SPECIFIC_USAGE('','',${got},${rep},#${f})`);
    return got;
  };
  const targetOf = (a, slot = 0) => { const t = ids.target(a, slot); return t && t.items && t.items.length ? t : { why: t?.why || 'no_face' }; };

  // ---- datums first: their aspects are the datum features
  const datums = new Map();   // letter → DATUM
  for (const a of annotations.filter((x) => x.kind === 'datum')) {
    if (a.lost) { leave(a, 'lost'); continue; }
    const t = targetOf(a);
    if (t.why) { leave(a, t.why); continue; }
    if (datums.has(a.letter)) { leave(a, 'letter_twice'); continue; }
    const asp = aspectOf(t.items, true);
    // a set already made is a datum feature when a datum made it (datums are written first)
    const d = add(`DATUM('','',${pds},.F.,${str(a.letter)})`);
    add(`SHAPE_ASPECT_RELATIONSHIP('','',${asp},${d})`);
    datums.set(a.letter, d);
    counts.datums++;
  }

  // ---- geometric tolerances
  const systems = new Map();
  for (const a of annotations.filter((x) => x.kind === 'fcf')) {
    if (a.lost) { leave(a, 'lost'); continue; }
    const type = TYPE_OF_CHAR[a.char];
    if (!type || !(a.tol > 0)) { leave(a, 'value'); continue; }
    const t = targetOf(a);
    if (t.why) { leave(a, t.why); continue; }
    const wanted = (a.datums || []).map((d) => ({ d, letters: [d.letter, ...(/^(-[A-Z]{1,2})+$/.test(d.post || '') ? d.post.slice(1).split('-') : [])] }));
    const missing = wanted.flatMap((w) => w.letters).find((L) => !datums.has(L));
    if (missing) { leave(a, 'no_datum', { letter: missing }); continue; }
    let system = null;
    if (wanted.length) {
      const key = JSON.stringify(wanted.map((w) => [w.letters, w.d.mod || '']));
      system = systems.get(key);
      if (!system) {
        const parts = wanted.map(({ d, letters }) => {
          const base = letters.length === 1 ? datums.get(letters[0])
            : 'COMMON_DATUM_LIST((' + letters.map((L) => add(`DATUM_REFERENCE_ELEMENT('','',${pds},.F.,${datums.get(L)},$)`)).join(',') + '))';
          return add(`DATUM_REFERENCE_COMPARTMENT('','',${pds},.F.,${base},${MODIFIER[d.mod] ? `(SIMPLE_DATUM_REFERENCE_MODIFIER(${MODIFIER[d.mod]}))` : '$'})`);
        });
        system = add(`DATUM_SYSTEM('','',${pds},.F.,(${parts.join(',')}))`);
        systems.set(key, system);
      }
    }
    const value = add(`LENGTH_MEASURE_WITH_UNIT(${lengthOf(a.tol, false)})`);
    const words = [a.above, a.pre, a.post && !/^(-[A-Z]{1,2})+$/.test(a.post) ? a.post : '', ...(a.datums || []).flatMap((d) => [d.pre, /^(-[A-Z]{1,2})+$/.test(d.post || '') ? '' : d.post]), a.below].filter(Boolean).join(' ');
    const asp = aspectOf(t.items);
    const base = `${str('')},${str(words)},${value},${asp}`;
    let id;
    if (!system && !MODIFIER[a.mod]) id = add(`${type}(${base})`);
    else {
      const bits = { GEOMETRIC_TOLERANCE: base, [type]: '', ...(system ? { GEOMETRIC_TOLERANCE_WITH_DATUM_REFERENCE: `(${system})` } : {}), ...(MODIFIER[a.mod] ? { GEOMETRIC_TOLERANCE_WITH_MODIFIERS: `(${MODIFIER[a.mod]})` } : {}) };
      id = add('(' + Object.keys(bits).sort().map((k) => `${k}(${bits[k]})`).join('') + ')');   // a complex record: its parts in alphabetical order
    }
    if (a.dia) {
      const form = add(`TOLERANCE_ZONE_FORM('cylindrical or circular')`);
      add(`TOLERANCE_ZONE('','',${pds},.F.,(${id}),${form})`);
    }
    counts.tolerances++;
  }

  // ---- dimensions
  const toleranceOf = (a, dim) => {
    const plus = fin(a.plus), minus = fin(a.minus);
    if (plus || minus) {
      const hi = add(`LENGTH_MEASURE_WITH_UNIT(${lengthOf(plus ? Math.abs(a.plus) : 0, false)})`);
      const lo = add(`LENGTH_MEASURE_WITH_UNIT(${lengthOf(minus ? -Math.abs(a.minus) : 0, false)})`);
      add(`PLUS_MINUS_TOLERANCE(${add(`TOLERANCE_VALUE(${lo},${hi})`)},${dim})`);
    }
    const m = /^([A-Za-z]{1,2})([0-9]{1,2})$/.exec(a.fit || '');
    // limits_and_fits (form_variance, zone_variance, grade, source): a capital letter is a hole, a small one a shaft
    if (m && !plus && !minus) add(`PLUS_MINUS_TOLERANCE(${add(`LIMITS_AND_FITS(${str(m[1])},'${m[1] === m[1].toUpperCase() ? 'hole' : 'shaft'}',${str(m[2])},'')`)},${dim})`);
  };
  const represent = (a, dim, value) => {
    const items = [measureItem(value, 'nominal value')];
    if (fin(a.upper)) items.push(measureItem(a.upper, 'upper limit'));
    if (fin(a.lower)) items.push(measureItem(a.lower, 'lower limit'));
    if (a.basic) items.push(add(`DESCRIPTIVE_REPRESENTATION_ITEM('dimensional note','theoretical')`));
    else if (a.ref) items.push(add(`DESCRIPTIVE_REPRESENTATION_ITEM('dimensional note','auxiliary')`));
    const sdr = add(`SHAPE_DIMENSION_REPRESENTATION('',(${items.join(',')}),${context})`);
    add(`DIMENSIONAL_CHARACTERISTIC_REPRESENTATION(${dim},${sdr})`);
    toleranceOf(a, dim);
    counts.dimensions++;
  };
  for (const a of annotations.filter((x) => x.kind === 'size')) {
    if (a.lost) { leave(a, 'lost'); continue; }
    const s = sizeFromText(a.text);
    if (!s || !(s.value > 0)) { leave(a, 'note_text'); continue; }
    const t = targetOf(a);
    if (t.why) { leave(a, t.why); continue; }
    represent({ ...a, fit: s.fit }, add(`DIMENSIONAL_SIZE(${aspectOf(t.items)},'${s.type}')`), s.value);
  }
  for (const a of dimensions) {
    if (a.lost) { leave(a, 'lost'); continue; }
    if (a.kind === 'ord') {
      const s = ids.series(a);
      if (s.why) { leave(a, s.why); continue; }
      const origin = targetOf(a, 'origin');
      if (origin.why) { leave(a, origin.why); continue; }
      for (const v of s.values) {
        const t = targetOf(a, 'm' + v.i);
        if (t.why || !(v.value > 0)) { leave(a, t.why || 'value'); continue; }
        represent({}, add(`DIMENSIONAL_LOCATION('linear distance','',${aspectOf(origin.items)},${aspectOf(t.items)})`), v.value);
      }
      continue;
    }
    const m = ids.measure(a);
    if (m.why || !(m.value > 0)) { leave(a, m.why || 'value'); continue; }
    const round = a.mode === 'diameter' || a.mode === 'radius';
    const t0 = targetOf(a, 0);
    if (t0.why) { leave(a, t0.why); continue; }
    if (round) { represent(a, add(`DIMENSIONAL_SIZE(${aspectOf(t0.items)},'${a.mode}')`), m.value); continue; }
    if (a.mode === 'length' && !m.ends) { represent(a, add(`DIMENSIONAL_SIZE(${aspectOf(t0.items)},'curve length')`), m.value); continue; }
    const t1 = targetOf(a, 1);
    if (t1.why) { leave(a, t1.why); continue; }
    represent(a, add(`DIMENSIONAL_LOCATION('linear distance','',${aspectOf(t0.items)},${aspectOf(t1.items)})`), m.value);
  }
  return { lines, leftOut, counts };
}

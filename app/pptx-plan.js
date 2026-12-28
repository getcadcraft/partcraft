/* SPDX-License-Identifier: Apache-2.0 */
/**
 * pptx-plan.js — which slides a presentation holds (MW.1661). Pure: facts about the model and the person's choices in, the slide
 * list for pptx-write.js out. Numbers are written in the document's units by the app's own formatters.
 *
 *   facts    { kind: 'part'|'assembly', name, units, size: [x, y, z] mm, volume mm³, area mm², mass g | null, massPartial, material,
 *              bodies, partsCount, copies, parameters: [{ name, formula, value }], parts: [{ item, number, name, qty, material, mass g }],
 *              pictures: { front, top, right, iso, current, section: { data, width, height } } }
 *   choices  { title, subtitle, views: [..], section: null|'top'|'front'|'right', include: { facts, parameters, parts }, notes,
 *              extra: [{ title, paragraphs, bullets, notes }], place: 'start'|'end' }
 */
import * as PU from './part-units.js';
import { massText } from './drawing-mass.js';
import { tw } from './pptx-words.js';

export const DECK_VIEWS = ['front', 'top', 'right', 'iso', 'current'];
export const SECTION_PLANES = ['top', 'front', 'right'];

const plain = (v) => String(Number(Number(v).toFixed(3)) + 0);

/** The app's own formatters, in the units `units` names (null: millimeters). */
export function formats(units = null) {
  const u = units || undefined;   // undefined: the units in use now
  return {
    size: (s) => PU.measureWords(s, 1, plain, u),
    volume: (v) => PU.measureWords(v, 3, plain, u),
    area: (v) => PU.measureWords(v, 2, plain, u),
    mass: (g, partial = false) => massText({ g, partial }, { inch: PU.isInches(u) }),
    number: (v) => (Number.isFinite(v) ? String(Number(Number(v).toPrecision(10))) : ''),
  };
}

/** The picture the title slide shows: the angled one, else the first there is. */
export const titlePicture = (pictures = {}) => pictures.iso || DECK_VIEWS.map((v) => pictures[v]).find(Boolean) || pictures.section || null;

export function planDeck(facts, choices = {}, fmt = formats(facts.units || null)) {
  const inc = choices.include || {}, pics = facts.pictures || {};
  const title = String(choices.title || '').trim() || facts.name || '';
  const slides = [{ kind: 'title', title, subtitle: String(choices.subtitle || '').trim(), picture: titlePicture(pics), notes: choices.notes || '' }];
  const extra = (choices.extra || []).map((x) => ({ kind: 'text', title: String(x.title || ''), paragraphs: (x.paragraphs || []).map(String), bullets: !!x.bullets, notes: x.notes || '' }));
  if (choices.place === 'start') slides.push(...extra);
  for (const v of DECK_VIEWS) {
    if (!(choices.views || []).includes(v) || !pics[v]) continue;
    slides.push({ kind: 'picture', title: tw('pptx.view.' + v), picture: pics[v] });
  }
  if (choices.section && pics.section) slides.push({ kind: 'picture', title: tw('pptx.slide.section'), caption: tw('pptx.section.' + choices.section), picture: pics.section });
  if (inc.facts) {
    const rows = [];
    const put = (key, v) => { if (v !== undefined && v !== null && v !== '') rows.push([tw('pptx.fact.' + key), String(v)]); };
    if (facts.size) put('size', fmt.size(facts.size));
    if (Number.isFinite(facts.volume) && facts.volume > 0) put('volume', fmt.volume(facts.volume));
    if (Number.isFinite(facts.area) && facts.area > 0) put('area', fmt.area(facts.area));
    if (Number.isFinite(facts.mass) && facts.mass > 0) put('mass', fmt.mass(facts.mass, !!facts.massPartial));
    put('material', facts.material);
    if (facts.kind === 'assembly') { put('parts', facts.partsCount); put('copies', facts.copies); } else if (facts.bodies > 0) put('bodies', facts.bodies);
    if (rows.length) slides.push({ kind: 'facts', title: tw('pptx.slide.facts'), rows });
  }
  if (inc.parameters && facts.parameters?.length) {
    slides.push({ kind: 'table', title: tw('pptx.slide.parameters'), widths: [3, 2, 4], header: [tw('pptx.col.name'), tw('pptx.col.value'), tw('pptx.col.formula')],
      rows: facts.parameters.map((p) => [p.name, typeof p.value === 'number' ? fmt.number(p.value) : String(p.value ?? ''), String(p.formula ?? '')]) });
  }
  if (inc.parts && facts.parts?.length) {
    const numbered = facts.parts.some((p) => p.number), weighed = facts.parts.some((p) => Number.isFinite(p.mass)), made = facts.parts.some((p) => p.material);
    const cols = [['item', 1, (p) => String(p.item)], numbered && ['number', 2, (p) => p.number || ''], ['name', 4, (p) => p.name || ''], ['qty', 1.3, (p) => String(p.qty)],
      made && ['material', 2.2, (p) => p.material || ''], weighed && ['mass', 1.5, (p) => (Number.isFinite(p.mass) ? fmt.mass(p.mass) : '')]].filter(Boolean);
    slides.push({ kind: 'table', title: tw('pptx.slide.parts'), widths: cols.map((c) => c[1]), header: cols.map((c) => tw('pptx.col.' + c[0])), rows: facts.parts.map((p) => cols.map((c) => c[2](p))) });
  }
  if (choices.place !== 'start') slides.push(...extra);
  return slides;
}

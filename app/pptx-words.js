/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the English words of MW.1661 (Presentation), used until their keys are in the language files. */
/**
 * pptx-words.js — the words of the Presentation export (pptx-plan.js, pptx-ui.js).
 * Translator notes: a "slide" and a "presentation" are those of a slide show program; "deck" is not used. "Angled view" is the
 * view from a corner that shows three sides at once. "Section" is the part cut through so the inside shows. "Facts" is the slide
 * with the size, volume and mass. "Notes" are the speaker's notes under a slide. "{…}" are filled in by the program.
 */
import { t, has, fill } from './i18n.js';

export const PPTX_WORDS = {
  'pptx.menu': 'Presentation (.pptx)…',
  'pptx.menu.title': 'Save a presentation with pictures from each side, the sizes, the mass and the parts list',
  'pptx.cmd': 'Presentation (.pptx)…',
  'pptx.title': 'Save a presentation',
  'pptx.intro': 'A .pptx file of slides made from what is open. It opens in presentation programs. The view, the section and the selection stay as they are.',
  'pptx.f.title': 'Title',
  'pptx.f.subtitle': 'Subtitle',
  'pptx.pictures': 'Pictures, one slide each',
  'pptx.view.front': 'Front',
  'pptx.view.top': 'Top',
  'pptx.view.right': 'Right',
  'pptx.view.iso': 'Angled view',
  'pptx.view.current': 'The view as it is',
  'pptx.section': 'Section (through the middle)',
  'pptx.section.plane': 'Section plane',
  'pptx.section.top': 'Top plane',
  'pptx.section.front': 'Front plane',
  'pptx.section.right': 'Right plane',
  'pptx.slides': 'Other slides',
  'pptx.inc.facts': 'Facts',
  'pptx.inc.parameters': 'Parameters',
  'pptx.inc.parts': 'Parts list',
  'pptx.shape': 'Slide shape',
  'pptx.size': 'Picture size (pixels, 200 to 1600)',
  'pptx.notes': 'Notes for the title slide',
  'pptx.save': 'Save presentation',
  'pptx.making': 'Making the presentation…',
  'pptx.done': 'Presentation saved: {file}, {n} slides.',
  'pptx.failed': 'The presentation could not be saved: {error}',
  'pptx.not_in_drawing': 'A drawing sheet is open: leave the drawing to save a presentation (a drawing exports to PDF).',
  'pptx.not_now': 'Finish what is open in the window first, then save the presentation.',
  'pptx.nothing': 'There is no solid to show yet.',
  'pptx.continued': 'continued',
  'pptx.slide.facts': 'Facts',
  'pptx.slide.parameters': 'Parameters',
  'pptx.slide.parts': 'Parts list',
  'pptx.slide.section': 'Section',
  'pptx.fact.size': 'Size (X × Y × Z)',
  'pptx.fact.volume': 'Volume',
  'pptx.fact.area': 'Surface area',
  'pptx.fact.mass': 'Mass',
  'pptx.fact.material': 'Material',
  'pptx.fact.bodies': 'Bodies',
  'pptx.fact.parts': 'Different parts',
  'pptx.fact.copies': 'Placed parts',
  'pptx.fact.units': 'Units',
  'pptx.col.name': 'Name',
  'pptx.col.value': 'Value',
  'pptx.col.formula': 'Formula',
  'pptx.col.item': 'Item',
  'pptx.col.number': 'Part number',
  'pptx.col.qty': 'Quantity',
  'pptx.col.material': 'Material',
  'pptx.col.mass': 'Mass, all',
};

/** The string in the page's language, else the English above. */
export const tw = (key, vars = {}) => (has(key) ? t(key, vars) : fill(PPTX_WORDS[key], vars));

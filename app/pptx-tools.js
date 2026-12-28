/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program, not shown to the person (AGENTS-SPEC §5). */
/**
 * pptx-tools.js — MW.1661: the assistant tool that saves a presentation of what is open (agents.js registers it). The same deck as
 * Export › Presentation (.pptx) (pptx-make.js), with text slides the assistant writes itself. No undo step; the view stays.
 */
import { presentationOf, PPTX_MIME } from './pptx-make.js';

const VIEWS = ['front', 'top', 'right', 'iso', 'current'];
const INCLUDE = ['facts', 'parameters', 'parts_list'];
const text = (maxLength, description) => ({ type: 'string', maxLength, description });

export const PPTX_TOOL = {
  name: 'export_presentation', group: 'export', title: 'Save a presentation',
  description: 'Save a presentation file (.pptx) of the open part or assembly: a title slide with a picture, one picture slide for each view, optionally a section, then facts (size, volume, mass as the panels show), parameters, the parts list of an assembly, and any text slides you write (slides_extra). Changes nothing in the model or the view.',
  inputSchema: { type: 'object', additionalProperties: false, properties: {
    title: text(200, 'Title of the first slide (default: the document name).'),
    subtitle: text(200, 'Line under the title (default: today\'s date).'),
    views: { type: 'array', maxItems: 5, items: { type: 'string', enum: VIEWS }, description: 'Picture slides (default front, top, right, iso). iso is the angled view; current is the view as it is.' },
    section: { type: 'string', enum: ['top', 'front', 'right'], description: 'Adds a picture cut through the middle by this plane.' },
    include: { type: 'array', maxItems: 3, items: { type: 'string', enum: INCLUDE }, description: 'Default all three; a slide with nothing to say is left out.' },
    size: { type: 'string', enum: ['16:9', '4:3'], description: 'Slide shape (default 16:9).' },
    picture_size: { type: 'integer', minimum: 200, maximum: 1600, description: 'Longest side of the pictures in pixels (default 1200).' },
    notes: text(4000, 'Speaker notes of the title slide.'),
    slides_extra: { type: 'array', maxItems: 20, description: 'Text slides you write yourself (how it is made, what to decide).', items: { type: 'object', additionalProperties: false, required: ['title'], properties: {
      title: text(200, 'Slide title.'),
      text: text(4000, 'Plain paragraphs, one per line.'),
      bullets: { type: 'array', maxItems: 40, items: { type: 'string', maxLength: 600 }, description: 'Bulleted lines, instead of text.' },
      notes: text(4000, 'Speaker notes.'),
    } } },
    place: { type: 'string', enum: ['start', 'end'], description: 'Where slides_extra go: after the title slide (start) or at the end (default).' },
    path: { type: 'string', maxLength: 1024, description: 'Studio: where to write the .pptx inside the allowed folders; without it the file is handed over as a download.' },
    overwrite: { type: 'boolean', default: false, description: 'true replaces an existing file at the path.' },
  } },
};

/** The tool's work. out(bytes, name, mime, args) is agents.js's own route for the files it writes. */
export async function exportPresentation(app, a, out) {
  if (a.path && !/\.pptx$/i.test(a.path)) throw new Error('A presentation file ends in .pptx.');
  const include = a.include || INCLUDE;
  const extra = (a.slides_extra || []).map((s) => ({
    title: s.title, notes: s.notes || '', bullets: !!s.bullets?.length,
    paragraphs: s.bullets?.length ? s.bullets : String(s.text || '').split('\n'),
  }));
  const made = await presentationOf(app, {
    title: a.title?.trim() || '', subtitle: a.subtitle, views: a.views || ['front', 'top', 'right', 'iso'], section: a.section || null,
    include: { facts: include.includes('facts'), parameters: include.includes('parameters'), parts: include.includes('parts_list') },
    shape: a.size, size: a.picture_size, notes: a.notes || '', extra, place: a.place || 'end',
  });
  return { file: made.file, bytes: made.bytes.length, slides: made.slides, ...(await out(made.bytes, made.file, PPTX_MIME, a)) };
}

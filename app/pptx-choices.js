/* SPDX-License-Identifier: Apache-2.0 */
/**
 * pptx-choices.js — the Presentation window's choices kept with the document (MW.1661; no imports, so the file readers can use it).
 * A file without them, or with damaged ones, opens with the defaults; an older PartCraft ignores the key (no file version).
 */
export const DEFAULT_CHOICES = { views: ['front', 'top', 'right', 'iso'], section: false, plane: 'top', facts: true, parameters: true, parts: true, shape: '16:9', size: 1200, title: '', subtitle: '', notes: '' };
const VIEWS = ['front', 'top', 'right', 'iso', 'current'];

export function cleanDeckChoices(j) {
  if (!j || typeof j !== 'object' || Array.isArray(j)) return null;
  const D = DEFAULT_CHOICES;
  const flag = (v, d) => (typeof v === 'boolean' ? v : d);
  const text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
  return {
    views: Array.isArray(j.views) ? VIEWS.filter((v) => j.views.includes(v)) : [...D.views],
    section: flag(j.section, D.section), plane: ['top', 'front', 'right'].includes(j.plane) ? j.plane : D.plane,
    facts: flag(j.facts, D.facts), parameters: flag(j.parameters, D.parameters), parts: flag(j.parts, D.parts),
    shape: j.shape === '4:3' ? '4:3' : '16:9',
    size: Number.isInteger(j.size) && j.size >= 200 && j.size <= 1600 ? j.size : D.size,
    title: text(j.title, 200), subtitle: text(j.subtitle, 200), notes: text(j.notes, 4000),
  };
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * addon-code-templates.js — code templates that add-ons bring to Part from a code (0.16 MW.1332; DOM-free; docs/ADDONS-SPEC.md § 5.7.3).
 *
 *   registerTemplate(who { id, name }, raw) → off()   raw = the template object the help topic documents; checked by code-template.js
 *                                               (the same checker a template file goes through); a bad one throws with the reason
 *   addonTemplates() → [{ addon, title, template }] in the order they were added
 *
 * The templates belong to the add-on: they are never written into a part file's codeTemplates, and go when the add-on is switched off.
 * A template is known by add-on id + name, so two add-ons (or a file) may use the same name. A generator's script runs as the script
 * of any template does (the Engineer sandbox); nothing here runs code. A template whose target is a part file is refused.
 */
import { t } from './i18n.js';
import { checkTemplate, flatFields, MAX_TEMPLATES } from './code-template.js';
import { SHIPPED } from './code-part.js';
import { parseHeader } from './generated.js';

const list = new Map();   // '<add-on id>\n<name>' → { addon, title, template }

function reason(e) {
  const key = 'mw454.ed.err.' + e.code;
  const s = t(key, { field: (e.field ?? 0) + 1, option: e.option || '', max: e.max ?? '' });
  return s === key ? t('mw454.ed.err.other', { code: e.code || 'error' }) : s;
}

/** What an add-on's template must have beyond the form: something the app can make from it. → the reason, or '' */
function unusable(tpl) {
  const defs = flatFields(tpl).map((f, index) => ({ f, index })).filter((x) => x.f.sets);
  const tg = tpl.target;
  if (tg.kind === 'partfile') return t('mw1332.err.partfile');
  if (tg.kind === 'generator') {
    if (!tg.script) return t('mw454.err.no_script');
    const names = new Set(parseHeader(tg.script.text).inputs.map((i) => i.name));
    const miss = defs.find((x) => !names.has(x.f.sets));
    if (miss) return t('mw1332.err.no_input', { field: miss.index + 1, name: miss.f.sets });
  } else {
    if (!SHIPPED.some((x) => x.target.family === tg.family)) return t('mw1332.err.family', { family: tg.family });
    const miss = defs.find((x) => x.f.sets !== 'size' && x.f.sets !== 'length');
    if (miss) return t('mw1332.err.standard_sets', { field: miss.index + 1, name: miss.f.sets });
  }
  return '';
}

export function registerTemplate(who, raw) {
  const refuse = (name, why) => { throw new Error('codeTemplates.add: ' + (name ? '"' + name + '": ' : '') + why); };   // i18n-ignore: the call's name before the reason
  const c = checkTemplate(raw);
  if (!c.ok) refuse(typeof raw?.name === 'string' ? raw.name.slice(0, 60) : '', reason(c.error));
  const tpl = c.template, why = unusable(tpl);
  if (why) refuse(tpl.name, why);
  const key = who.id + '\n' + tpl.name;
  if (list.has(key)) refuse(tpl.name, t('mw1332.err.twice'));
  if ([...list.values()].filter((x) => x.addon === who.id).length >= MAX_TEMPLATES) refuse(tpl.name, t('mw1332.err.too_many', { max: MAX_TEMPLATES }));
  const entry = { addon: who.id, title: String(who.name || who.id).slice(0, 60), template: tpl };
  list.set(key, entry);
  return () => { if (list.get(key) === entry) list.delete(key); };
}

export const addonTemplates = () => [...list.values()];

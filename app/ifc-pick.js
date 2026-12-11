/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ifc-pick.js — PartCraft's IFC version question and the move to it (0.11 IFC43.2). The writers (ifc-export.js) write IFC4 as they always did;
 * this asks which version the person wants (ask() is the app's own dialog) and, for IFC 4.3, moves the finished text with cc-ifc's convert.js
 * (./ifc/, loaded on first use).
 *   pickIfcSchema(ask, o) → 'IFC4' | 'IFC4X3_ADD2' | null (cancelled)     o.ifcSchema (the Export set's answer) skips the question
 *   finishIfc(text, schema, file) → Promise<{ text, said }>                  text = what to save (null: refused, `said` explains); said = the status line's tail
 */
import { t } from './i18n.js';
import { IFC_CHOICES, exportInSchema, lastChoice, noteLines, rememberChoice } from './ifc/export-schema.js';

export async function pickIfcSchema(ask, o = {}) {
  if (o && IFC_CHOICES.includes(o.ifcSchema)) return o.ifcSchema;
  const last = lastChoice();
  const k = await ask({ title: t('ifc.schema.label'), text: t('ifc.schema.note.43'), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['IFC4', t('ifc.schema.4'), 'pc-btn btn-xs-cc ' + (last === 'IFC4' ? 'btn-plot is-primary' : 'btn-line')], ['IFC4X3_ADD2', t('ifc.schema.43'), 'pc-btn btn-xs-cc ' + (last === 'IFC4X3_ADD2' ? 'btn-plot is-primary' : 'btn-line')]] });
  if (!IFC_CHOICES.includes(k)) return null;
  rememberChoice(k);
  return k;
}

export async function finishIfc(text, schema, file) {
  if (schema === 'IFC4') return { text, said: '' };
  const r = await exportInSchema(text, schema);
  if (r.refused) return { text: null, said: t('ifc.schema.refused', { why: r.problems[0] ? r.problems[0].text : '' }) };
  return { text: r.text, said: t('ifc.schema.exported', { version: t('ifc.schema.43'), file }) + (r.n ? ' ' + t('ifc.schema.problems', { n: r.n }) + ' ' + noteLines(r, 3).join(' ') : '') };
}

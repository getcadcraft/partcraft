/* SPDX-License-Identifier: Apache-2.0 */
/**
 * pmi-ui.js — what an opened file stores about tolerances, after its body is in the part: the annotations are made
 * (part-pmi.js), and the words for the person are put together (the status line and the Open report). Loaded on first use.
 */
import { applyPmi, applyNative } from './part-pmi.js';
import { addItem } from './open-report.js';

/** The "Not read: …" sentence of part.pmi.left, or ''. */
export const leftText = (left, t) => (left?.length ? t('pmi.left.line', { list: left.map((x) => t('pmi.left.' + x.code, { n: x.n })).join('; ') }) : '');

export const madeText = (made, t) => t('pmi.read.made', { datum: made.datum, fcf: made.fcf, dim: made.dim, note: made.note, drawn: made.drawn });

/** Lines added to the Open report (kept with the part). → the words for the status line, or ''. */
function say(made, report, t) {
  const any = made.datum + made.fcf + made.dim + made.note + made.drawn;
  const said = any ? madeText(made, t) : '';
  const missed = leftText(made.left, t);
  if (report) {
    if (said) addItem(report, 'note', 'reader.note', said);
    if (missed) addItem(report, 'note', 'reader.note', missed);
  }
  return [said, missed].filter(Boolean).join(' ');
}

/** After a STEP file's body is built: → words for the person ('' = the file stores none). `part` gets the annotations. */
export async function importStepPmi({ part, regen, bytes, solids, up, scale, report, t }) {
  const { readStepPmi, hasPmi } = await import('./step/pmi.js');
  const pmi = readStepPmi(bytes);
  if (!hasPmi(pmi) && !pmi.unread.length) return '';
  return say(applyPmi(part, regen, pmi, solids, { up, scale, source: 'STEP AP242' }), report, t);
}

/** MW.953: after an Inventor or Creo part's body is built: the toleranced dimensions (Inventor: and tolerance frames) the file stores → words for the person. */
export async function importNativePmi({ part, regen, bytes, module, report, t }) {
  const got = module === 'creo' ? (await import('./native-pmi/creo.js')).readCreoPmi(bytes) : await (await import('./native-pmi/inventor.js')).readInventorPmi(bytes);
  if (!got || !(got.dims.length || got.unread || got.gtol || got.datums || got.frames?.length || got.framesUnread)) return '';
  const made = applyNative(part, regen, got, { source: module === 'creo' ? 'Creo' : 'Inventor' });
  const head = t(module === 'creo' ? 'pmi.native.read' : 'pmi.native.read_frames', { n: got.dims.length, faces: made.dim + made.note, listed: made.listed, frames: made.frames, datums: made.letters });
  const missed = leftText(made.left, t);
  if (report) {
    addItem(report, 'note', 'reader.note', head);
    if (missed) addItem(report, 'note', 'reader.note', missed);
  }
  return [head, missed].filter(Boolean).join(' ');
}

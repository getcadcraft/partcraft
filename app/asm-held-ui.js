/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-held-ui.js — MW.1756: the words and the question for moving a part that joints hold (the rules: asm-held.js).
 * Move by hand, the handles, Slide, the drop on a face and the refused drag all ask here, so the question is one.
 */
import { heldInfo } from './asm-held.js';
import { t } from './i18n.js';

const names = (info) => info.joints.map((j) => j.name).join(', ');

/** Why a part that is held is not offered a move. */
export function heldWhy(why, name) {
  if (why === 'ground') return t('mw1756.why.ground', { make: t('app.inst.make_grounded') });
  if (why === 'group') return t('mw1756.why.group', { name });
  if (why === 'sub') return t('mw1756.why.sub', { name });
  return t('ui.asm.move.joined');
}

/** The note beside the move tools of a held part. */
export const heldNote = (info) => t('mw1756.note', { n: info.joints.length, names: names(info) });

/** The one question. → true: move it and remove those joints. */
export async function askRelease(ask, info, name) {
  const got = await ask({ title: t('mw1756.ask.title', { name }), text: t('mw1756.ask.text', { n: info.joints.length, name, names: names(info) }),
    buttons: [['cancel', t('mw1756.ask.keep'), 'pc-btn btn-line btn-xs-cc'], ['move', t('mw1756.ask.move'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  return got === 'move';
}

export { heldInfo };

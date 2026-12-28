/* SPDX-License-Identifier: Apache-2.0 */
/**
 * param-form-pic.js — 0.16 MW.1504: a chosen file as a form picture: decoded by the browser (picture-kind.js), drawn on white at most
 * `side` pixels long and written as a small JPEG data address (part-notes.js cleanPic, 90,000 characters).
 *
 *   readFormPicture(file, side) → the data address; throws Error with words when the file is no picture or cannot be made small enough
 */
import { readBitmap } from './picture-kind.js';
import { cleanPic } from './part-notes.js';
import { t } from './i18n.js';

export async function readFormPicture(file, side = 384) {
  let bitmap;
  try { ({ bitmap } = await readBitmap(file)); } catch (e) { throw new Error(e.code ? t(e.code, e.vars) : e.message); }
  const k = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * k)); canvas.height = Math.max(1, Math.round(bitmap.height * k));
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  for (const q of [0.85, 0.7, 0.55, 0.4]) { const out = cleanPic(canvas.toDataURL('image/jpeg', q)); if (out) return out; }
  throw new Error(t('pform.err.pic_one'));
}

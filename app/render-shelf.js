/* SPDX-License-Identifier: Apache-2.0 */
/**
 * render-shelf.js — 0.12 ORS4.21: the pictures rendered in this session, so Illustrate can put one into a manual. DOM-free:
 * the caller encodes. Kept in memory only (a picture put into a manual is saved in the manual's own file); newest first.
 *
 *   keep({ name, src, w, h }) → the entry { id, name, src, w, h }     list() → entries     get(id)     clear()
 *   fitPicture(encode, { max }) → Promise<{ src, w, h }>   encode(type, quality, factor) → { src (data URL), w, h }
 *       the first of PNG, then JPEG, then smaller JPEGs whose data URL a manual accepts (annotate.js MAX_PICTURE)
 */
export const MAX_KEPT = 8;
/** A data URL no longer than this stays under the manual's own limit (illustrate/annotate.js: MAX_PICTURE × 1.4 characters). */
export const MAX_URL = Math.floor(512 * 1024 * 1.34);

const items = [];
let seq = 1;

export function keep({ name, src, w, h }) {
  if (typeof src !== 'string' || !/^data:image\/(png|jpeg);base64,/.test(src) || src.length > MAX_URL) return null;
  const e = { id: 'r' + seq++, name: String(name || '').slice(0, 80), src, w, h };
  items.unshift(e);
  items.length = Math.min(items.length, MAX_KEPT);
  return e;
}
export const list = () => items.slice();
export const get = (id) => items.find((e) => e.id === id) || null;
export const clear = () => { items.length = 0; };

export const TRIES = [['image/png', 1, 1], ['image/jpeg', 0.92, 1], ['image/jpeg', 0.85, 1], ['image/jpeg', 0.85, 0.75], ['image/jpeg', 0.8, 0.55], ['image/jpeg', 0.75, 0.4], ['image/jpeg', 0.7, 0.28], ['image/jpeg', 0.6, 0.18]];
export async function fitPicture(encode, { max = MAX_URL } = {}) {
  for (const [type, quality, factor] of TRIES) {
    const r = await encode(type, quality, factor);
    if (r && r.src.length <= max) return r;
  }
  return null;
}

/** Where a picture goes on a manual's view: [u0, v0, u1, v1] (fractions, from the bottom left), its own shape kept. */
export function pictureBox(mode, picture, view) {
  const rel = (picture.w / picture.h) / (view.w / view.h);   // the picture's shape against the view's
  const w = mode === 'fill' ? Math.min(1, rel) : 0.4 * Math.min(1, rel);
  const h = w / rel;
  if (mode === 'fill') return [(1 - w) / 2, (1 - h) / 2, (1 + w) / 2, (1 + h) / 2];
  return [0.02, 0.02, 0.02 + w, 0.02 + h];
}

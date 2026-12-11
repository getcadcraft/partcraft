/* SPDX-License-Identifier: Apache-2.0 */
/**
 * picture-kind.js: 0.14 MW.546: which kind of picture a file is, by its first bytes (never by its name or the type the browser
 * reports), and the decode through the browser's own decoder. DOM-free apart from readBitmap (createImageBitmap). No decoder is
 * bundled: HEIC / HEIF is read only where the system reads it.
 *   pictureKind(bytes) -> 'png'|'jpeg'|'webp'|'gif'|'bmp'|'avif'|'heic'|'heif'|null
 */
export const KINDS = ['png', 'jpeg', 'webp', 'bmp', 'gif', 'avif', 'heic', 'heif'];
export const KIND_NAME = { png: 'PNG', jpeg: 'JPEG', webp: 'WebP', bmp: 'BMP', gif: 'GIF', avif: 'AVIF', heic: 'HEIC', heif: 'HEIF' };
/** The formats named to the user (HEIC only where the system reads it, so it is said apart). */
export const LIST = 'PNG, JPEG, WebP, BMP, GIF, AVIF';
export const FILE_ACCEPT = 'image/png,image/jpeg,image/webp,image/bmp,image/gif,image/avif,image/heic,image/heif,.heic,.heif';
export const SNIFF_BYTES = 64;

const ascii = (b, at, s) => { if (b.length < at + s.length) return false; for (let i = 0; i < s.length; i++) if (b[at + i] !== s.charCodeAt(i)) return false; return true; };
const BMP_HEADERS = new Set([12, 40, 52, 56, 64, 108, 124]);
const HEIC_BRANDS = ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs'];

export function pictureKind(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || 0);
  if (b.length < 12) return null;
  if (b[0] === 0x89 && ascii(b, 1, 'PNG') && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return 'png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (ascii(b, 0, 'GIF87a') || ascii(b, 0, 'GIF89a')) return 'gif';
  if (ascii(b, 0, 'RIFF') && ascii(b, 8, 'WEBP')) return 'webp';
  if (ascii(b, 0, 'BM') && b.length >= 18 && BMP_HEADERS.has(b[14] | (b[15] << 8) | (b[16] << 16) | (b[17] << 24))) return 'bmp';
  if (ascii(b, 4, 'ftyp')) {
    const size = Math.min(b.length, ((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]) >>> 0 || b.length);
    const brands = [];
    for (let at = 8; at + 4 <= size; at += 4) if (at !== 12) brands.push(String.fromCharCode(b[at], b[at + 1], b[at + 2], b[at + 3]));
    if (brands.includes('avif') || brands.includes('avis')) return 'avif';
    if (brands.some((x) => HEIC_BRANDS.includes(x))) return 'heic';
    if (brands.includes('mif1') || brands.includes('msf1')) return 'heif';
  }
  return null;
}

/** A File / Blob -> { kind, bitmap }. Throws Error with .code 'refpic.err.format' (not a picture here) or 'refpic.err.cant[_heic]' (known, not readable here). */
export async function readBitmap(file) {
  const kind = pictureKind(new Uint8Array(await file.slice(0, SNIFF_BYTES).arrayBuffer()));
  const bad = (code, vars = {}) => Object.assign(new Error(code), { code, vars: { formats: LIST, ...vars } });
  if (!kind) throw bad('refpic.err.format');
  let bitmap = null;
  try { bitmap = await createImageBitmap(file); } catch { bitmap = null; }
  if (!bitmap || !bitmap.width || !bitmap.height) throw bad(kind === 'heic' || kind === 'heif' ? 'refpic.err.cant_heic' : 'refpic.err.cant', { format: KIND_NAME[kind] });
  return { kind, bitmap };
}

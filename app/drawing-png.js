/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-png.js (0.15 MW.654): a drawing sheet as a PNG picture at a chosen resolution. The sheet is written as its SVG
 * (drawing-svg.js) and drawn on a canvas, so a PNG shows what the SVG and the PDF show.
 *
 *   pngSize(wmm, hmm, dpi) → { w, h, dpi, capped }     DOM-free; pixels = millimeters / 25.4 × dpi
 *   withResolution(bytes, dpi) → bytes                 DOM-free; writes the resolution into the file (the pHYs chunk)
 *   await sheetPng(sheet, { title, dpi }) → { bytes, w, h, dpi, capped }     in a browser
 */
import { sheetSvg } from './drawing-svg.js';
import { crc32 } from './export.js';

export const PNG_DPI = [96, 150, 300];
/** The largest picture made: browsers refuse bigger canvases, or run out of memory on them. */
export const PNG_MAX_SIDE = 16384, PNG_MAX_PIXELS = 80e6;

export function pngSize(wmm, hmm, dpi) {
  const at = (d) => ({ w: Math.max(1, Math.round(wmm * d / 25.4)), h: Math.max(1, Math.round(hmm * d / 25.4)) });
  const want = at(dpi);
  if (Math.max(want.w, want.h) <= PNG_MAX_SIDE && want.w * want.h <= PNG_MAX_PIXELS) return { ...want, dpi, capped: false };
  // the whole number of dots per inch that still fits
  let d = Math.floor(Math.min(PNG_MAX_SIDE * 25.4 / Math.max(wmm, hmm), Math.sqrt(PNG_MAX_PIXELS / (wmm * hmm)) * 25.4));
  while (d > 1 && (Math.max(at(d).w, at(d).h) > PNG_MAX_SIDE || at(d).w * at(d).h > PNG_MAX_PIXELS)) d--;
  return { ...at(d), dpi: d, capped: true };
}

/** `bytes` (a PNG with no pHYs chunk, as a canvas writes it) with its resolution after the header. */
export function withResolution(bytes, dpi) {
  const HEAD = 8 + 25;   // signature + IHDR
  if (bytes.length < HEAD || String.fromCharCode(...bytes.subarray(12, 16)) !== 'IHDR') return bytes;
  if (String.fromCharCode(...bytes.subarray(HEAD + 4, HEAD + 8)) === 'pHYs') return bytes;
  const chunk = new Uint8Array(21), view = new DataView(chunk.buffer), perMetre = Math.round(dpi / 0.0254);
  view.setUint32(0, 9);
  chunk.set([0x70, 0x48, 0x59, 0x73], 4);   // pHYs
  view.setUint32(8, perMetre); view.setUint32(12, perMetre); chunk[16] = 1;
  view.setUint32(17, crc32(chunk.subarray(4, 17)) >>> 0);
  const out = new Uint8Array(bytes.length + chunk.length);
  out.set(bytes.subarray(0, HEAD), 0); out.set(chunk, HEAD); out.set(bytes.subarray(HEAD), HEAD + chunk.length);
  return out;
}

export async function sheetPng(sheet, { title = '', dpi = 150 } = {}) {
  const size = pngSize(sheet.w, sheet.h, dpi);
  // the picture is drawn at its own pixel size, not at the browser's size for millimeters
  const svg = sheetSvg(sheet, { title }).replace(/(<svg [^>]*?) width="[^"]*" height="[^"]*"/, '$1 width="' + size.w + '" height="' + size.h + '"');
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  const canvas = document.createElement('canvas');
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    canvas.width = size.w; canvas.height = size.h;
    const g = canvas.getContext('2d');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, size.w, size.h);
    g.drawImage(img, 0, 0, size.w, size.h);
    const blob = await new Promise((done) => canvas.toBlob(done, 'image/png'));
    if (!blob) throw new Error('canvas.toBlob');   // i18n-ignore: the caller words the failure
    return { bytes: withResolution(new Uint8Array(await blob.arrayBuffer()), size.dpi), ...size };
  } finally {
    canvas.width = canvas.height = 0;   // give the memory back before the next sheet
    URL.revokeObjectURL(url);
  }
}

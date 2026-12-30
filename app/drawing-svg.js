/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: SVG markup; the words on the sheet come composed from drawing.js. */
/**
 * drawing-svg.js — a drawing sheet (drawing.js composeSheet) as an SVG file (MW.167). DOM-free.
 * Written from the composed sheet, as the PDF is, not from the sheet on screen: no handles, outlines or selection marks.
 * The size is the paper's in millimeters and the viewBox is in the same millimeters (the sheet's y goes up, SVG's goes down,
 * so every y is written as height − y). Pens keep their widths and dashes, words stay words (<text>), pictures stay pictures.
 *
 *   sheetSvg(sheet, { title }) → the file's text
 */
import { escXmlClean as esc } from './util.js';
import { FACES } from './font.js';

const FONT_SANS = FACES.sans.css;
const n = (v) => String(Math.round(v * 1e4) / 1e4 || 0);

export function sheetSvg(sheet, { title = '' } = {}) {
  const W = sheet.w, H = sheet.h, FONT = FACES[sheet.font]?.css || FONT_SANS;   // MW.385: the font pick
  const X = (x) => n(x), Y = (y) => n(H - y);
  const out = ['<?xml version="1.0" encoding="UTF-8"?>',
    '<svg xmlns="http://www.w3.org/2000/svg" version="1.1" width="' + n(W) + 'mm" height="' + n(H) + 'mm" viewBox="0 0 ' + n(W) + ' ' + n(H) + '">',
    '<title>' + esc(title || sheet.name || '') + '</title>',
    ...(sheet.stampText && /^CCSTAMP1:[A-Za-z0-9_-]+$/.test(sheet.stampText) ? ['<metadata id="cc-stamp">' + sheet.stampText + '</metadata>'] : []),   // 0.14 MW.304: the stamp of the part this was made from
    '<rect x="0" y="0" width="' + n(W) + '" height="' + n(H) + '" fill="#ffffff"/>'];
  const text = (t, extra = '') => {
    const anchor = t.anchor === 'middle' || t.anchor === 'end' ? t.anchor : 'start';
    return '<text x="' + X(t.x) + '" y="' + Y(t.y) + '" font-size="' + n(t.size) + '" text-anchor="' + anchor + '"' + (t.bold ? ' font-weight="700"' : '') + (t.italic ? ' font-style="italic"' : '')
      + (t.rot ? ' transform="rotate(' + n(-t.rot) + ' ' + X(t.x) + ' ' + Y(t.y) + ')"' : '') + (t.color ? ' fill="' + esc(t.color) + '"' : '') + extra + ' xml:space="preserve">' + esc(t.text) + '</text>';
  };
  for (const q of sheet.images || []) {   // under the lines; only the checked JPEG data URL the sheet holds
    if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(String(q.data))) continue;
    out.push('<image x="' + X(q.x) + '" y="' + Y(q.y + q.h) + '" width="' + n(q.w) + '" height="' + n(q.h) + '" preserveAspectRatio="none" href="' + q.data + '"/>');
  }
  const stamp = sheet.statusStamp;   // MW.131: under the lines, in its own colour
  if (stamp) {
    const hex = esc(stamp.color.hex);
    out.push('<g data-layer="stamp" stroke="' + hex + '" stroke-width="' + n(stamp.width) + '" stroke-linecap="round" fill="none">');
    for (const [x1, y1, x2, y2] of stamp.segs) out.push('<line x1="' + X(x1) + '" y1="' + Y(y1) + '" x2="' + X(x2) + '" y2="' + Y(y2) + '"/>');
    out.push('<g font-family="' + FONT + '"' + (stamp.outline ? '' : ' stroke="none" fill="' + hex + '"') + '>');
    for (const t of stamp.texts) out.push(text(t));
    out.push('</g></g>');
  }
  out.push('<g data-layer="lines" fill="none" stroke="#000000" stroke-linecap="round" stroke-linejoin="round">');
  for (const s of sheet.strokes || []) {
    if (!s.segs?.length) continue;
    let d = '', end = null;   // MW.161: a chained pen (tangent edges) runs on, so its dashes do too
    for (const [i, g] of s.segs.entries()) {
      d += ((s.tangent || s.run) && end && end[2] === g[0] && end[3] === g[1] ? '' : 'M' + X(g[0]) + ' ' + Y(g[1])) + 'L' + X(g[2]) + ' ' + Y(g[3]);
      end = g;
      if (s.boxes && i % 4 === 3) { d += 'Z'; end = null; }   // MW.1244: each box is a closed path
    }
    out.push('<path stroke-width="' + n(s.width) + '"' + (s.color ? ' stroke="' + esc(s.color) + '"' : '') + (s.dash?.length ? ' stroke-dasharray="' + s.dash.map(n).join(' ') + '"' : '') + ' d="' + d + '"/>');
  }
  out.push('</g>');
  const fills = (sheet.fills || []).filter((f) => f.pts?.length >= 3);
  if (fills.length) {
    out.push('<g data-layer="fills" fill="#000000" stroke="none">');
    for (const f of fills) out.push('<path ' + (f.color ? 'fill="' + esc(f.color) + '" ' : '') + 'd="' + f.pts.map(([x, y], i) => (i ? 'L' : 'M') + X(x) + ' ' + Y(y)).join('') + 'Z"/>');
    out.push('</g>');
  }
  out.push('<g data-layer="words" fill="#000000" stroke="none" font-family="' + FONT + '">');
  for (const t of sheet.texts || []) if (String(t.text ?? '').trim()) out.push(text(t));
  out.push('</g>', '</svg>');
  return out.join('\n') + '\n';
}

// SPDX-License-Identifier: Apache-2.0
// Hand-made PDF and EPS files for the sketch's "page as curves" tests (Node and browser). Sizes in points; MM turns mm into points.
export const MM = 72 / 25.4;
const n = (v) => String(+v.toFixed(7));

/** A circle as four cubic curves, counter-clockwise from the right-hand point. → [[x1,y1,x2,y2,x,y] ×4] and the start */
export function circle(cx, cy, r) {
  const k = r * 4 / 3 * (Math.SQRT2 - 1);
  return { start: [cx + r, cy], c: [[cx + r, cy + k, cx + k, cy + r, cx, cy + r], [cx - k, cy + r, cx - r, cy + k, cx - r, cy], [cx - r, cy - k, cx - k, cy - r, cx, cy - r], [cx + k, cy - r, cx + r, cy - k, cx + r, cy]] };
}

/** The drawing: a 40 × 20 mm rectangle at (x, y) pt, an 8 mm circle in its middle (filled and stroked), one open cubic inside. */
export function drawing(x = 50, y = 50) {
  const c = circle(x + 20 * MM, y + 10 * MM, 4 * MM);
  return [
    `${n(x)} ${n(y)} ${n(40 * MM)} ${n(20 * MM)} re S`,
    `0.5 g ${c.start.map(n).join(' ')} m ${c.c.map((s) => s.map(n).join(' ') + ' c').join(' ')} h B`,
    `${n(x + 3 * MM)} ${n(y + 3 * MM)} m ${[x + 5 * MM, y + 9 * MM, x + 9 * MM, y + 1 * MM, x + 11 * MM, y + 6 * MM].map(n).join(' ')} c S`,
  ].join('\n');
}

/** What is left out: a word, a picture, and a shaded fill inside a clip. */
export const EXTRAS = 'BT /F1 9 Tf 60 40 Td (Note) Tj ET\nq 8 0 0 8 10 10 cm BI /W 1 /H 1 /CS /G /BPC 8 ID \x80 EI Q\nq 0 0 10 10 re W n /S1 sh Q';

/** pages: [{ content, w, h }] (points) → the bytes of a small PDF with an uncompressed content stream per page. */
export function makePdf(pages, { locked = false } = {}) {
  const obj = [];
  const add = (body) => { obj.push(body); return obj.length; };
  add('<< /Type /Catalog /Pages 2 0 R >>');
  add('');   // the page tree, once the page numbers are known
  const res = '<< /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> /Shading << /S1 << /ShadingType 2 /ColorSpace /DeviceRGB /Coords [0 0 10 0] /Function << /FunctionType 2 /Domain [0 1] /C0 [1 0 0] /C1 [0 0 1] /N 1 >> >> >> >>';
  const kids = [];
  for (const p of pages) {
    const body = p.content || '';
    const s = add(`<< /Length ${body.length} >>\nstream\n${body}\nendstream`);
    kids.push(add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(p.w ?? 210 * MM)} ${n(p.h ?? 297 * MM)}] /Resources ${res} /Contents ${s} 0 R >>`));
  }
  obj[1] = `<< /Type /Pages /Kids [${kids.map((k) => k + ' 0 R').join(' ')}] /Count ${kids.length} >>`;
  const enc = locked ? add(`<< /Filter /Standard /V 1 /R 2 /P -4 /O <${'ab'.repeat(32)}> /U <${'cd'.repeat(32)}> >>`) : 0;
  let out = '%PDF-1.5\n';
  const at = obj.map((body, i) => { const o = out.length; out += `${i + 1} 0 obj\n${body}\nendobj\n`; return o; });
  const xref = out.length;
  out += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n` + at.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  out += `trailer\n<< /Size ${obj.length + 1} /Root 1 0 R${enc ? ` /Encrypt ${enc} 0 R /ID [<${'11'.repeat(16)}> <${'11'.repeat(16)}>]` : ''} >>\nstartxref\n${xref}\n%%EOF\n`;
  return Uint8Array.from(out, (c) => c.charCodeAt(0) & 255);
}

/** The same shapes as an EPS with a short prolog of abbreviations; the rectangle is filled and then stroked. */
export function makeEps(x = 50, y = 50, extra = true) {
  const c = circle(x + 20 * MM, y + 10 * MM, 4 * MM), w = 40 * MM, h = 20 * MM;
  const text = `%!PS-Adobe-3.0 EPSF-3.0
%%BoundingBox: 0 0 200 150
%%EndComments
/m { moveto } bind def /l { lineto } bind def /c { curveto } bind def /h { closepath } bind def /S { stroke } bind def
${n(x)} ${n(y)} m ${n(x + w)} ${n(y)} l ${n(x + w)} ${n(y + h)} l ${n(x)} ${n(y + h)} l h gsave 0.9 setgray fill grestore S
${c.start.map(n).join(' ')} m ${c.c.map((s) => s.map(n).join(' ') + ' c').join(' ')} h S
${n(x + 3 * MM)} ${n(y + 3 * MM)} m ${[x + 5 * MM, y + 9 * MM, x + 9 * MM, y + 1 * MM, x + 11 * MM, y + 6 * MM].map(n).join(' ')} c S
${extra ? '/Helvetica findfont 9 scalefont setfont 60 40 m (Note) show\n0 0 10 10 rectclip\n' : ''}showpage
%%EOF
`;
  return Uint8Array.from(text, (ch) => ch.charCodeAt(0));
}

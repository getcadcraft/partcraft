/* SPDX-License-Identifier: Apache-2.0 */
/** A small reader of our .pptx files for the tests (MW.1661): stored zip entries, a strict XML check, the package's parts and
 *  relationships. Runs in node and in a page. */
export function unzipStored(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('not a zip');
  const n = v.getUint16(end + 10, true), files = new Map();
  let p = v.getUint32(end + 16, true);
  for (let i = 0; i < n; i++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error('bad central directory');
    if (v.getUint16(p + 10, true) !== 0) throw new Error('not stored');
    const size = v.getUint32(p + 24, true), nameLen = v.getUint16(p + 28, true), skip = v.getUint16(p + 30, true) + v.getUint16(p + 32, true), at = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLen));
    const data = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
    if (files.has(name)) throw new Error('twice in the zip: ' + name);
    files.set(name, bytes.subarray(data, data + size));
    p += 46 + nameLen + skip;
  }
  return files;
}

/** Strict enough for what we write: tags nest and close, attributes are quoted and unique, no bare & or <, no control characters. */
export function checkXml(text, name) {
  const fail = (why) => { throw new Error(name + ': ' + why); };
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/.test(text)) fail('control character');
  if (/&(?!(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/.test(text)) fail('bare &');
  const body = text.replace(/^<\?xml[^?]*\?>\s*/, '');
  const tag = /<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[A-Za-z_][\w:.-]*="[^"<]*")*)\s*(\/?)>/y;
  const stack = [];
  let i = 0, roots = 0;
  while (i < body.length) {
    if (body[i] !== '<') { const j = body.indexOf('<', i); const t = body.slice(i, j < 0 ? body.length : j); if (!stack.length && t.trim()) fail('text outside the root'); i += t.length; continue; }
    tag.lastIndex = i;
    const m = tag.exec(body);
    if (!m) fail('bad tag at ' + body.slice(i, i + 60));
    const names = [...m[3].matchAll(/([A-Za-z_][\w:.-]*)="/g)].map((a) => a[1]);
    if (new Set(names).size !== names.length) fail('attribute twice in ' + m[2]);
    if (m[1]) { if (stack.pop() !== m[2]) fail('unmatched </' + m[2] + '>'); }
    else { if (!stack.length) roots++; if (!m[4]) stack.push(m[2]); }
    i = tag.lastIndex;
  }
  if (stack.length || roots !== 1) fail('not one closed root');
}

const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');

/** Reads a deck: every part checked against [Content_Types].xml and every relationship target; → { files, slides: [{ texts, pictures, notes, rows }] } */
export function readDeck(bytes) {
  const files = unzipStored(bytes), dec = new TextDecoder('utf-8', { fatal: true });
  const text = (n) => { const d = files.get(n); if (!d) throw new Error('missing part ' + n); return dec.decode(d); };
  for (const [n] of files) if (/\.(xml|rels)$/.test(n)) checkXml(text(n), n);
  const types = text('[Content_Types].xml');
  const overrides = [...types.matchAll(/<Override PartName="\/([^"]+)"/g)].map((m) => m[1]);
  for (const o of overrides) if (!files.has(o)) throw new Error('listed but missing: ' + o);
  const defaults = [...types.matchAll(/<Default Extension="([^"]+)"/g)].map((m) => m[1]);
  for (const [n] of files) if (n !== '[Content_Types].xml' && !overrides.includes(n) && !defaults.includes(n.split('.').pop())) throw new Error('no content type: ' + n);
  const relsOf = (part) => {
    const at = part.replace(/([^/]*)$/, '_rels/$1.rels');
    const out = new Map();
    if (!files.has(at)) return out;
    for (const m of text(at).matchAll(/<Relationship Id="([^"]+)" Type="([^"]+)" Target="([^"]+)"/g)) {
      if (out.has(m[1])) throw new Error(at + ': id twice ' + m[1]);
      const target = new URL(m[3], 'file:///' + part).pathname.slice(1);
      if (!files.has(target)) throw new Error(at + ': missing target ' + target);
      out.set(m[1], { type: m[2].split('/').pop(), target });
    }
    return out;
  };
  for (const [n] of files) if (!n.endsWith('.rels')) relsOf(n);
  relsOf('');
  const pres = text('ppt/presentation.xml'), pr = relsOf('ppt/presentation.xml');
  const ids = [...pres.matchAll(/<p:sldId id="(\d+)" r:id="(rId\d+)"\/>/g)];
  ids.forEach((m, i) => { if (Number(m[1]) !== 256 + i) throw new Error('slide ids'); });
  const size = pres.match(/<p:sldSz cx="(\d+)" cy="(\d+)"/).slice(1).map(Number);
  const textsOf = (x) => [...x.matchAll(/<a:p>(.*?)<\/a:p>/g)].map((p) => [...p[1].matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((t) => unesc(t[1])).join('')).filter(Boolean);
  const slides = ids.map((m) => {
    const part = pr.get(m[2]).target, x = text(part), r = relsOf(part);
    const pictures = [...x.matchAll(/<p:pic>.*?r:embed="(rId\d+)".*?<a:off x="(\d+)" y="(\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/g)].map((p) => ({ data: files.get(r.get(p[1]).target), x: Number(p[2]), y: Number(p[3]), cx: Number(p[4]), cy: Number(p[5]) }));
    const notes = [...r.values()].find((v) => v.type === 'notesSlide');
    const rows = [...x.matchAll(/<a:tr [^>]*>(.*?)<\/a:tr>/g)].map((tr) => [...tr[1].matchAll(/<a:tc>(.*?)<\/a:tc>/g)].map((tc) => textsOf(tc[1]).join('\n')));
    for (const n of x.matchAll(/ (x|y|cx|cy)="([^"]*)"/g)) if (!/^\d+$/.test(n[2])) throw new Error(part + ': not a whole number ' + n[0]);
    return { title: textsOf(x)[0] || '', texts: textsOf(x), pictures, rows, notes: notes ? textsOf(text(notes.target)).join('\n') : '' };
  });
  return { files, size, slides };
}

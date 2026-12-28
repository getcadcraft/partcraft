/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: the strings here are the file format's own names; every word on a slide is passed in. */
/**
 * pptx-write.js — a presentation file (.pptx) from a list of slides (MW.1661). Our own writer of Office Open XML (ECMA-376,
 * PresentationML): no library, DOM-free, the same input gives the same bytes.
 *
 *   pptx({ title, slides, size = '16:9', date, continued = 'continued', author }) → Uint8Array
 *     size   '16:9' | '4:3'
 *     slides { kind: 'title',   title, subtitle, picture?, notes? }
 *            { kind: 'picture', title, picture, caption?, notes? }
 *            { kind: 'facts',   title, rows: [[name, value]], notes? }
 *            { kind: 'table',   title, header: [..], rows: [[..]], widths?: [relative..], notes? }
 *            { kind: 'text',    title, paragraphs: [string], bullets?: bool, notes? }
 *     picture { data: Uint8Array (PNG), width, height }
 *   A table (or facts, or text) longer than a slide holds goes on over more slides, "(continued)" in their titles; no row is lost.
 *   layoutSlides(deck) → the slides as they will be written (after the splitting).
 */
import { zipStored } from './export.js';

const EMU = 914400;
const SIZES = { '16:9': { cx: 12192000, cy: 6858000, type: '' }, '4:3': { cx: 9144000, cy: 6858000, type: 'screen4x3' } };
const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
const CT = 'application/vnd.openxmlformats-officedocument.';
const DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

/** Text for XML: characters XML cannot hold are removed (controls, lone surrogates, U+FFFE/FFFF), the rest escaped. */
export function xmlText(s) {
  return String(s ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u0084\u0086-\u009f\ufffe\uffff]/g, '')
    .replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const rtlText = (s) => /^[^A-Za-z\u00c0-\u024f\u0370-\u04ff]*[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/.test(String(s ?? ''));

/** One paragraph (line breaks inside stay in it). */
function para(text, { size = 1800, bold = false, color = null, align = null, bullet = false } = {}) {
  const rtl = rtlText(text);
  const al = align || (rtl ? 'r' : null);
  const rPr = `lang="en-US" sz="${size}"${bold ? ' b="1"' : ''} dirty="0"`;
  const fill = color ? `<a:solidFill><a:srgbClr val="${color}"/></a:solidFill>` : '';
  const pPr = `<a:pPr${bullet ? ' marL="285750" indent="-285750"' : ' marL="0" indent="0"'}${al ? ` algn="${al}"` : ''}${rtl ? ' rtl="1"' : ''}>${bullet ? '<a:buFont typeface="Arial"/><a:buChar char="&#8226;"/>' : '<a:buNone/>'}</a:pPr>`;
  const runs = xmlText(text).split('\n').map((line) => (line ? `<a:r><a:rPr ${rPr}>${fill}</a:rPr><a:t>${line}</a:t></a:r>` : '')).join(`<a:br><a:rPr ${rPr}/></a:br>`);
  return `<a:p>${pPr}${runs}<a:endParaRPr ${rPr}>${fill}</a:endParaRPr></a:p>`;
}

const xfrm = (b, tag = 'a:xfrm') => `<${tag}><a:off x="${Math.round(b.x)}" y="${Math.round(b.y)}"/><a:ext cx="${Math.round(b.cx)}" cy="${Math.round(b.cy)}"/></${tag}>`;

function textShape(id, name, box, paragraphs, { ph = null, anchor = 't' } = {}) {
  return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr${ph ? '' : ' txBox="1"'}>${ph ? '<a:spLocks noGrp="1"/>' : ''}</p:cNvSpPr><p:nvPr>${ph ? `<p:ph ${ph}/>` : ''}</p:nvPr></p:nvSpPr>`
    + `<p:spPr>${xfrm(box)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>`
    + `<p:txBody><a:bodyPr wrap="square" anchor="${anchor}"><a:normAutofit/></a:bodyPr><a:lstStyle/>${paragraphs.join('')}</p:txBody></p:sp>`;
}

/** The picture's frame inside a box: centred, its shape kept, whole EMU. */
export function fitBox(picture, box) {
  const w = Math.max(1, picture.width || 1), h = Math.max(1, picture.height || 1);
  const k = Math.min(box.cx / w, box.cy / h);
  const cx = Math.round(w * k), cy = Math.round(h * k);
  return { x: Math.round(box.x + (box.cx - cx) / 2), y: Math.round(box.y + (box.cy - cy) / 2), cx, cy };
}

const picShape = (id, rId, box, descr) => `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="Picture ${id}" descr="${xmlText(descr)}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>`
  + `<p:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${xfrm(box)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;

const ROW_H = 320040;   // 0.35 in

function cell(text, { head = false, shade = false, size = 1400 } = {}) {
  const line = (tag) => `<a:${tag} w="6350"><a:solidFill><a:srgbClr val="B8BEC6"/></a:solidFill></a:${tag}>`;
  const fill = head ? '2F3B4C' : shade ? 'F2F4F7' : 'FFFFFF';
  return `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>${para(text, { size, bold: head, color: head ? 'FFFFFF' : '1A1A1A' })}</a:txBody><a:tcPr marL="91440" marR="91440" marT="45720" marB="45720">${line('lnL')}${line('lnR')}${line('lnT')}${line('lnB')}<a:solidFill><a:srgbClr val="${fill}"/></a:solidFill></a:tcPr></a:tc>`;
}

function tableShape(id, box, header, rows, widths) {
  const n = widths.length, sum = widths.reduce((a, b) => a + b, 0);
  const cols = widths.map((w) => Math.floor(box.cx * w / sum));
  cols[n - 1] += Math.round(box.cx) - cols.reduce((a, b) => a + b, 0);
  const tr = (cells, opt) => `<a:tr h="${ROW_H}">${cols.map((_, i) => cell(cells[i] ?? '', opt)).join('')}</a:tr>`;
  return `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${id}" name="Table ${id}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>`
    + xfrm({ x: box.x, y: box.y, cx: box.cx, cy: ROW_H * (rows.length + (header ? 1 : 0)) }, 'p:xfrm')
    + `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr${header ? ' firstRow="1"' : ''} bandRow="1"/><a:tblGrid>${cols.map((c) => `<a:gridCol w="${c}"/>`).join('')}</a:tblGrid>`
    + (header ? tr(header, { head: true }) : '') + rows.map((r, i) => tr(r, { shade: i % 2 === 1 })).join('')
    + '</a:tbl></a:graphicData></a:graphic></p:graphicFrame>';
}

/** Split items into pages by how many lines each takes. */
function paginate(items, linesOf, max) {
  const pages = [[]];
  let used = 0;
  for (const it of items) {
    const n = Math.max(1, linesOf(it));
    if (used + n > max && pages.at(-1).length) { pages.push([]); used = 0; }
    pages.at(-1).push(it); used += n;
  }
  return pages;
}
const linesIn = (s, perLine) => String(s ?? '').split('\n').reduce((a, l) => a + Math.max(1, Math.ceil(l.length / perLine)), 0);

/** A text longer than one slide holds is cut at spaces, so no paragraph is taller than a slide. */
function pieces(s, max) {
  const out = [];
  let rest = String(s ?? '');
  while (rest.length > max) {
    let at = rest.lastIndexOf(' ', max);
    if (at < max / 2) at = max;
    if (/[\ud800-\udbff]/.test(rest[at - 1])) at -= 1;
    out.push(rest.slice(0, at)); rest = rest.slice(at).replace(/^ /, '');
  }
  out.push(rest);
  return out;
}

const geometry = (size) => {
  const S = SIZES[size] || SIZES['16:9'];
  const margin = Math.round(EMU * 0.5);
  return {
    S,
    title: { x: margin, y: Math.round(EMU * 0.3), cx: S.cx - 2 * margin, cy: Math.round(EMU * 0.8) },
    body: { x: margin, y: Math.round(EMU * 1.3), cx: S.cx - 2 * margin, cy: S.cy - Math.round(EMU * 1.6) },
  };
};

export function layoutSlides({ slides = [], size = '16:9', continued = 'continued' } = {}) {
  const G = geometry(size);
  const rowsMax = Math.floor(G.body.cy / ROW_H) - 1;
  const out = [];
  for (const s of slides) {
    const many = (pages, make) => pages.forEach((page, i) => out.push({ ...s, ...make(page), title: i ? `${s.title} (${continued})` : s.title, notes: i ? undefined : s.notes }));
    if (s.kind === 'table' || s.kind === 'facts') {
      const rows = s.rows || [];
      const widths = s.widths || (s.kind === 'facts' ? [1, 2] : (s.header || rows[0] || ['']).map(() => 1));
      const sum = widths.reduce((a, b) => a + b, 0);
      const perLine = widths.map((w) => Math.max(6, Math.floor((G.body.cx * w / sum) / 105000)));
      const cut = rows.map((r) => r.map((c) => String(c ?? '').slice(0, 600)));
      many(paginate(cut, (r) => Math.max(...r.map((c, i) => linesIn(c, perLine[i] || 20))), rowsMax), (page) => ({ rows: page, widths }));
    } else if (s.kind === 'text') {
      const perLine = Math.floor(G.body.cx / 140000), max = Math.floor(G.body.cy / 340000);
      const paras = (s.paragraphs || []).flatMap((p) => pieces(p, perLine * (max - 1)));
      many(paginate(paras, (p) => linesIn(p, perLine), max), (page) => ({ paragraphs: page }));
    } else out.push(s);
  }
  return out;
}

/** The shapes of one slide; media(picture) → relationship id of its picture in this slide. */
function shapes(s, G, media) {
  const out = [];
  let id = 2;
  if (s.kind === 'title') {
    const { S } = G, pic = s.picture;
    const left = { x: G.title.x, cx: pic ? Math.round(S.cx * 0.45) : G.title.cx };
    const centre = pic ? null : 'ctr';
    out.push(textShape(id++, 'Title', { x: left.x, y: Math.round(S.cy * 0.25), cx: left.cx, cy: Math.round(S.cy * 0.3) }, [para(s.title, { size: 4000, bold: true, align: centre })], { ph: 'type="title"', anchor: 'b' }));
    if (s.subtitle) out.push(textShape(id++, 'Subtitle', { x: left.x, y: Math.round(S.cy * 0.57), cx: left.cx, cy: Math.round(S.cy * 0.2) }, [para(s.subtitle, { size: 2000, color: '555F6D', align: centre })]));
    if (pic) out.push(picShape(id++, media(pic), fitBox(pic, { x: Math.round(S.cx * 0.52), y: G.title.y, cx: Math.round(S.cx * 0.44), cy: S.cy - 2 * G.title.y }), s.title));
    return out.join('');
  }
  out.push(textShape(id++, 'Title', G.title, [para(s.title, { size: 2800, bold: true })], { ph: 'type="title"', anchor: 'b' }));
  if (s.kind === 'picture') {
    const B = G.body, cap = s.caption ? Math.round(EMU * 0.45) : 0;
    if (s.picture) out.push(picShape(id++, media(s.picture), fitBox(s.picture, { ...B, cy: B.cy - cap }), s.caption || s.title));
    if (cap) out.push(textShape(id++, 'Caption', { x: B.x, y: B.y + B.cy - cap, cx: B.cx, cy: cap }, [para(s.caption, { size: 1400, color: '555F6D', align: 'ctr' })]));
  } else if (s.kind === 'table' || s.kind === 'facts') {
    out.push(tableShape(id++, G.body, s.kind === 'table' ? s.header : null, s.rows || [], s.widths));
  } else {
    const list = (s.paragraphs || []).map((p) => para(p, { size: 1800, bullet: !!s.bullets }));
    out.push(textShape(id++, 'Text', G.body, list.length ? list : [para('')]));
  }
  return out.join('');
}

const GRP = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
const rels = (list) => DECL + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + list.map(([id, type, target]) => `<Relationship Id="${id}" Type="${type.includes('://') ? type : REL + type}" Target="${target}"/>`).join('') + '</Relationships>';
const CLRMAP = 'bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"';

function theme() {
  const c = (name, v) => `<a:${name}><a:srgbClr val="${v}"/></a:${name}>`;
  const ph = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
  const ln = (w) => `<a:ln w="${w}">${ph}</a:ln>`;
  const font = '<a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/>';
  return DECL + '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Plain"><a:themeElements><a:clrScheme name="Plain">'
    + c('dk1', '000000') + c('lt1', 'FFFFFF') + c('dk2', '2F3B4C') + c('lt2', 'F2F4F7') + c('accent1', '2563EB') + c('accent2', 'D97706') + c('accent3', '059669') + c('accent4', '7C3AED') + c('accent5', 'DC2626') + c('accent6', '0891B2') + c('hlink', '1D4ED8') + c('folHlink', '6D28D9')
    + `</a:clrScheme><a:fontScheme name="Plain"><a:majorFont>${font}</a:majorFont><a:minorFont>${font}</a:minorFont></a:fontScheme>`
    + `<a:fmtScheme name="Plain"><a:fillStyleLst>${ph}${ph}${ph}</a:fillStyleLst><a:lnStyleLst>${ln(6350)}${ln(12700)}${ln(19050)}</a:lnStyleLst>`
    + `<a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${ph}${ph}${ph}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
}

const phShape = (id, name, ph, box, size) => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph ${ph}/></p:nvPr></p:nvSpPr><p:spPr>${xfrm(box)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="en-US" sz="${size}"/></a:p></p:txBody></p:sp>`;

export function pptx({ title = '', slides = [], size = '16:9', date = new Date(0), continued = 'continued', author = 'PartCraft' } = {}) {
  const G = geometry(size), { S } = G;
  const list = layoutSlides({ slides, size, continued });
  const files = [], types = [], mediaNames = new Map();
  const add = (name, data, type) => { files.push({ name, data }); if (type) types.push([name, type]); };
  const anyNotes = list.some((s) => String(s.notes || '').trim());
  const slideRels = [];
  list.forEach((s, i) => {
    const n = i + 1, r = [['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml']];
    const media = (pic) => {
      let file = mediaNames.get(pic.data);
      if (!file) { file = `image${mediaNames.size + 1}.png`; mediaNames.set(pic.data, file); add('ppt/media/' + file, pic.data); }
      const id = 'rId' + (r.length + 1);
      r.push([id, 'image', '../media/' + file]);
      return id;
    };
    const body = shapes(s, G, media);
    add(`ppt/slides/slide${n}.xml`, `${DECL}<p:sld ${NS}><p:cSld><p:spTree>${GRP}${body}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`, CT + 'presentationml.slide+xml');
    const notes = String(s.notes || '').trim();
    if (notes) {
      r.push(['rId' + (r.length + 1), 'notesSlide', `../notesSlides/notesSlide${n}.xml`]);
      add(`ppt/notesSlides/notesSlide${n}.xml`, `${DECL}<p:notes ${NS}><p:cSld><p:spTree>${GRP}`
        + '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide image"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp>'
        + `<p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>${notes.split('\n').map((l) => para(l, { size: 1200 })).join('')}</p:txBody></p:sp>`
        + '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>', CT + 'presentationml.notesSlide+xml');
      add(`ppt/notesSlides/_rels/notesSlide${n}.xml.rels`, rels([['rId1', 'notesMaster', '../notesMasters/notesMaster1.xml'], ['rId2', 'slide', `../slides/slide${n}.xml`]]));
    }
    slideRels.push(r);
    add(`ppt/slides/_rels/slide${n}.xml.rels`, rels(r));
  });
  // master, layout, theme
  const lvl = (sz) => `<a:lvl1pPr marL="0" algn="l"><a:defRPr sz="${sz}"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/></a:defRPr></a:lvl1pPr>`;
  add('ppt/slideMasters/slideMaster1.xml', `${DECL}<p:sldMaster ${NS}><p:cSld><p:bg><p:bgPr><a:solidFill><a:schemeClr val="bg1"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>${GRP}${phShape(2, 'Title', 'type="title"', G.title, 2800)}${phShape(3, 'Text', 'type="body" idx="1"', G.body, 1800)}</p:spTree></p:cSld><p:clrMap ${CLRMAP}/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle>${lvl(2800)}</p:titleStyle><p:bodyStyle>${lvl(1800)}</p:bodyStyle><p:otherStyle>${lvl(1800)}</p:otherStyle></p:txStyles></p:sldMaster>`, CT + 'presentationml.slideMaster+xml');
  add('ppt/slideMasters/_rels/slideMaster1.xml.rels', rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'theme', '../theme/theme1.xml']]));
  add('ppt/slideLayouts/slideLayout1.xml', `${DECL}<p:sldLayout ${NS} type="titleOnly" preserve="1"><p:cSld name="Title only"><p:spTree>${GRP}${phShape(2, 'Title', 'type="title"', G.title, 2800)}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`, CT + 'presentationml.slideLayout+xml');
  add('ppt/slideLayouts/_rels/slideLayout1.xml.rels', rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']]));
  add('ppt/theme/theme1.xml', theme(), CT + 'theme+xml');
  if (anyNotes) {
    add('ppt/notesMasters/notesMaster1.xml', `${DECL}<p:notesMaster ${NS}><p:cSld><p:spTree>${GRP}`
      + '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide image"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg" idx="2"/></p:nvPr></p:nvSpPr><p:spPr>' + xfrm({ x: 685800, y: 1143000, cx: 5486400, cy: 3086100 }) + '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:sp>'
      + phShape(3, 'Notes', 'type="body" sz="quarter" idx="1"', { x: 685800, y: 4400550, cx: 5486400, cy: 3600450 }, 1200)
      + `</p:spTree></p:cSld><p:clrMap ${CLRMAP}/></p:notesMaster>`, CT + 'presentationml.notesMaster+xml');
    add('ppt/notesMasters/_rels/notesMaster1.xml.rels', rels([['rId1', 'theme', '../theme/theme2.xml']]));
    add('ppt/theme/theme2.xml', theme(), CT + 'theme+xml');
  }
  // the presentation
  const presRels = [['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ['rId2', 'theme', 'theme/theme1.xml']];
  const ids = list.map((s, i) => { const id = 'rId' + (presRels.length + 1); presRels.push([id, 'slide', `slides/slide${i + 1}.xml`]); return `<p:sldId id="${256 + i}" r:id="${id}"/>`; });
  let notesList = '';
  if (anyNotes) { const id = 'rId' + (presRels.length + 1); presRels.push([id, 'notesMaster', 'notesMasters/notesMaster1.xml']); notesList = `<p:notesMasterIdLst><p:notesMasterId r:id="${id}"/></p:notesMasterIdLst>`; }
  add('ppt/presentation.xml', `${DECL}<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>${notesList}${ids.length ? `<p:sldIdLst>${ids.join('')}</p:sldIdLst>` : ''}<p:sldSz cx="${S.cx}" cy="${S.cy}"${S.type ? ` type="${S.type}"` : ''}/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`, CT + 'presentationml.presentation.main+xml');
  add('ppt/_rels/presentation.xml.rels', rels(presRels));
  const when = (date instanceof Date && Number.isFinite(date.getTime()) ? date : new Date(0)).toISOString().replace(/\.\d+Z$/, 'Z');
  add('docProps/core.xml', `${DECL}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xmlText(title)}</dc:title><dc:creator>${xmlText(author)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${when}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${when}</dcterms:modified></cp:coreProperties>`, 'application/vnd.openxmlformats-package.core-properties+xml');
  add('docProps/app.xml', `${DECL}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>${xmlText(author)}</Application><Slides>${list.length}</Slides></Properties>`, CT + 'extended-properties+xml');
  const contentTypes = DECL + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>'
    + types.map(([name, type]) => `<Override PartName="/${name}" ContentType="${type}"/>`).join('') + '</Types>';
  const root = rels([['rId1', 'officeDocument', 'ppt/presentation.xml'], ['rId2', 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml'], ['rId3', 'extended-properties', 'docProps/app.xml']]);
  return zipStored([{ name: '[Content_Types].xml', data: contentTypes }, { name: '_rels/.rels', data: root }, ...files]);
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * laser-ui.js — Export › Laser program… (0.7 SU.772, session `part-07` mounting make-07's panel): the flat parts' cut lines (and
 * bend lines, as their own layer) or outlines from a DXF go to lib/laser's panel (laser/laser-panel.js, a copy written by
 * tools/laser/sync.mjs): what each layer does, the preview, GRBL G-code to save, and — after a click — framing and sending over
 * Web Serial. The settings are saved in the part or assembly file (`laser`, cleaned by laser-model.js `cleanJob`).
 *
 *   flatInput(flats, outlines) → { shapes, pictures }   flats: sheet-flat.js patterns, outlines: nest-ui.js outlineParts() parts;
 *     layers CUT (closed outlines and holes) and BEND (open bend lines); pieces are laid side by side, 10 mm apart
 *   openLaser(ctx, flats) → Promise    the dialog; ctx = { ask, el, btn, status, download(text, name, type), fileBase(),
 *     getJob(), setJob(label, next), confirm(text) → Promise<boolean>,
 *     parts() → [{ id, name, part }] (MW.383: a sketch with text can be the tag), listKey() → object (the loaded CSV list stays with it) }
 */
import { laserPanel } from './laser/laser-panel.js';
import { loopsFromSegs, partsFromLoops, flatten } from './nest/nest.js';
import { outlineParts } from './nest-ui.js';
import { plateOf } from './plate-outline.js';                              // MW.1176: a STEP body that is a flat plate
import { bentPartOf } from './bent-part.js';                             // MW.1467: a STEP body that is one sheet with bends
import { t } from './i18n.js';
import { profile } from './sketch.js';                                       // MW.383: a tag drawn in a sketch
import { textLoops, textStrokeLines, isStrokeText } from './sketch-text.js';
import { layoutText, resolveText } from './text-font.js';

// MW.28: "My settings" of the Laser panel live in this browser (localStorage "cc-laser-settings", one list for CadCraft and PartCraft,
// like the units choice): never in the drawing, never on the server.
const PRESETS_KEY = 'cc-laser-settings';
const readPresets = () => { try { const v = JSON.parse(globalThis.localStorage?.getItem(PRESETS_KEY) || 'null'); return Array.isArray(v?.presets) ? v.presets : []; } catch { return []; } };
const writePresets = (list) => { try { globalThis.localStorage?.setItem(PRESETS_KEY, JSON.stringify({ v: 1, presets: list })); } catch { /* private window: the list lasts until the panel closes */ } };

const GAP = 10;
const MAX_STEP = 60 * 1024 * 1024;   // as File > Open (files over this are not read)

/**
 * MW.1176, the Cut check's "Check files…": one .dxf, .step or .stp read on its own (nothing goes into the open part or the job) →
 * one item for a DXF, one for each body of a STEP file, as laser-panel.js host.checkFiles.read gives them.
 */
export async function readCheckFile(file) {
  const name = String(file.name);
  if (/\.dxf$/i.test(name)) {
    const r = outlineParts(await file.text(), name.replace(/\.dxf$/i, ''));
    const loops = r.parts.flatMap((p) => p.loops);
    return [loops.length ? { shapes: [{ layer: 'CUT', loops, closed: true }], notes: r.notes } : { why: 'empty', notes: r.notes }];
  }
  if (file.size > MAX_STEP) return [{ reason: t('app.step.too_big') }];
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!/^\s*ISO-10303-21;/.test(new TextDecoder('latin1').decode(bytes.subarray(0, 4096)))) return [{ reason: t('app.step.not_step', { name }) }];
  const { readStep } = await import('./step/read.js');
  let solids;
  try { solids = readStep(bytes).solids; } catch (e) { return [{ reason: e?.code ? t(e.code, e.vars) : String(e?.message || e) }]; }
  if (!solids.length) return [{ reason: t('step.err.no_solids') }];
  const names = solids.map((s) => String(s.name || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 80));
  return solids.map((s, i) => {
    // a row for each body; bodies with no name, or one name between them, are numbered
    const own = names[i] && names.indexOf(names[i]) === names.lastIndexOf(names[i]);
    const label = solids.length > 1 ? (own ? names[i] : (names[i] ? names[i] + ' ' : '') + (i + 1)) : '';
    const p = plateOf(s);
    if (p.ok) return { label, thickness: p.thickness, shapes: [{ layer: 'CUT', loops: p.loops, closed: true }] };
    const b = bentPartOf(s);                                                  // MW.1467
    if (b.ok && b.bends.length) return { label, thickness: b.thickness, bent: b };
    return { label, why: b.ok || p.why === 'empty' ? p.why : b.why };
  });
}
const bb = (loops) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const l of loops) for (const p of flatten(l, 0.05)) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); } return { x0, y0, x1, y1 }; };
const move = (l, dx, dy) => l.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy }));

export function flatInput(flats = [], outlines = []) {
  const pieces = [];   // { loops, bends }
  for (const f of flats) {
    if (!f?.segs?.length) continue;
    const parts = partsFromLoops(loopsFromSegs(f.segs, 1e-4).loops);
    parts.forEach((p, k) => pieces.push({ loops: p.loops, bends: [...(f.bends || []), ...(f.rollMarks || [])], slits: k ? [] : f.slits || [] }));
  }
  for (const o of outlines) pieces.push({ loops: o.loops, bends: [] });
  const shapes = [], cut = [], bend = [], slit = [];
  let x = 0;
  for (const pc of pieces) {
    const b = bb(pc.loops), dx = x - b.x0, dy = -b.y0;
    for (const l of pc.loops) cut.push(move(l, dx, dy));
    for (const s of pc.slits || []) slit.push([{ x: s.a[0] + dx, y: s.a[1] + dy }, { x: s.b[0] + dx, y: s.b[1] + dy }]);
    for (const bn of pc.bends) {
      if (bn?.arc) {   // ORS4.3: a bend along a curved edge, as short pieces round its arc
        const sw = (((bn.arc.a1 - bn.arc.a0) % 360) + 360) % 360 || 360, n = Math.max(2, Math.ceil(sw / 3));
        bend.push(Array.from({ length: n + 1 }, (_, i) => { const a = (bn.arc.a0 + sw * i / n) * Math.PI / 180; return { x: bn.arc.c[0] + bn.arc.r * Math.cos(a) + dx, y: bn.arc.c[1] + bn.arc.r * Math.sin(a) + dy }; }));
      } else if (bn?.a && bn?.b) bend.push([{ x: bn.a[0] + dx, y: bn.a[1] + dy }, { x: bn.b[0] + dx, y: bn.b[1] + dy }]);
    }
    x += b.x1 - b.x0 + GAP;
  }
  if (cut.length) shapes.push({ layer: 'CUT', loops: cut, closed: true });
  if (slit.length) shapes.push({ layer: 'CUT', loops: slit, closed: false });   // slit bend reliefs: cut once, open
  for (const l of bend) shapes.push({ layer: 'BEND', loops: [l], closed: false });
  return { shapes, pictures: [] };
}

// MW.383: the sketches that carry text, as places a tag can come from
const tagSketches = (parts) => parts.flatMap(({ id, name, part }) => (part?.features || []).filter((f) => f.type === 'sketch' && f.sketch?.texts?.length)
  .map((f) => ({ id: id + f.id, label: (name ? name + ': ' : '') + (f.name || f.id), sketch: f.sketch })));

/** A sketch's closed outline (CUT), and where its texts go: beside `base` (the flat patterns and DXF outlines), else where drawn. */
export function tagInput(sketch, base) {
  const own = profile({ ...sketch, texts: [] }, 360);
  const loops = (own.loops || []).map((l) => l.map(([x, y]) => ({ x, y })));
  let dx = 0, dy = 0;
  const have = base.shapes.flatMap((s) => s.loops);
  if (have.length && loops.length) { const a = bb(have), b = bb(loops); dx = a.x1 + GAP - b.x0; dy = a.y0 - b.y0; }
  return { shapes: loops.length ? [{ layer: 'CUT', loops: loops.map((l) => move(l, dx, dy)), closed: true }] : [], dx, dy, error: own.error || '' };
}

export async function openLaser(ctx, flats = []) {
  const { el, btn, ask } = ctx;
  const outlines = [];
  const notes = el('div', { className: 'pc-nest-notes', 'aria-live': 'polite' });
  let version = 1, base = flatInput(flats, outlines);
  const sketches = tagSketches(ctx.parts?.() || []);
  // MW.383: the sketch in use: the one picked and kept with the file; else the first with text when nothing else is in the job
  const sourceId = () => { const v = ctx.getJob()?.vtext?.source; if (v) return sketches.some((q) => q.id === v) ? v : '-'; return !base.shapes.length && sketches.length ? sketches[0].id : '-'; };
  const tagNow = () => { const q = sketches.find((x) => x.id === sourceId()); return q ? { ...q, ...tagInput(q.sketch, base) } : null; };
  const inputNow = () => { const tag = tagNow(); return tag ? { shapes: [...base.shapes, ...tag.shapes], pictures: base.pictures } : base; };
  // the letters of other words are set by the part's own text code, in the text's own font
  const fonts = new Map(), letters = new Map();      // record → font | 'loading'; record → Map(words → loops)
  function textShapes(q, words) {
    const rec = q.rec;
    let mine = letters.get(rec);
    if (!mine) letters.set(rec, (mine = new Map([[rec.text, isStrokeText(rec) ? textStrokeLines(rec) : textLoops(rec)]])));   // 0.16 MW.1777: single-line text is open lines
    let loops = mine.get(words);
    if (!loops) {
      const font = fonts.get(rec);
      if (font === 'loading') return null;
      if (!font) {
        fonts.set(rec, 'loading');
        resolveText(rec).then((r) => { fonts.set(rec, r.font); version++; render(); }).catch((e) => { fonts.delete(rec); ctx.status(e.message); });
        return null;
      }
      let flat;
      if (!words.trim()) flat = [];
      else { try { flat = layoutText(font, { ...rec, text: words }); } catch { flat = layoutText(font, { ...rec, text: words, tracking: 0 }); } }   // tight letter spacing that would cross is set plain
      mine.set(words, (loops = isStrokeText(rec) ? textStrokeLines({ ...rec, strokes: flat, placed: undefined }) : textLoops({ ...rec, loops: flat })));
    }
    return loops.length ? [{ layer: 'TEXT', loops: loops.map((l) => l.map(([x, y]) => ({ x: x + q.dx, y: y + q.dy }))), closed: !isStrokeText(rec) }] : [];
  }
  const root = el('div', { className: 'pc-laser', dataset: { laser: '1' } });
  const fileIn = el('input', { type: 'file', accept: '.dxf', hidden: true, dataset: { laserFile: '1' } });
  fileIn.addEventListener('change', async () => {
    const f = fileIn.files?.[0];
    fileIn.value = '';
    if (!f) return;
    let text;
    try { text = await f.text(); } catch (e) { notes.replaceChildren(el('p', {}, e.message)); return; }
    const r = outlineParts(text, f.name.replace(/\.dxf$/i, ''));
    outlines.push(...r.parts);
    base = flatInput(flats, outlines); version++;
    notes.replaceChildren(el('p', {}, t('nest.dxf.added', { n: r.parts.length, name: f.name })), ...r.notes.map((n) => el('p', {}, n)));
    render();
  });
  const host = {
    el, t,
    cls: { block: 'pc-block', note: 'pc-note', head: 'pc-props-sub', table: 'pc-bom', btn: 'pc-btn btn-line btn-xs-cc', primary: 'pc-btn btn-plot btn-xs-cc is-primary', link: 'pc-linkbtn', select: 'pc-select', input: 'pc-input', error: 'pc-perr' },
    job: () => ctx.getJob() || {},
    setJob: (label, next) => { version++; const r = ctx.setJob(label, next); render(); return r; },
    layers: () => [...new Set(inputNow().shapes.map((s) => s.layer))],
    input: inputNow,
    version: () => version,
    texts: () => { const tag = tagNow(); return tag ? tag.sketch.texts.map((rec) => ({ layer: 'TEXT', words: rec.text, rec, dx: tag.dx, dy: tag.dy })) : []; },
    textShapes,
    ...(sketches.length ? { textSources: () => sketches.map(({ id, label }) => ({ id, label })), textSource: sourceId } : {}),
    ...(ctx.listKey ? { listKey: ctx.listKey } : {}),
    download: (name, data, type) => ctx.download(data, name, type),
    print: (text) => ctx.status(text),
    fileName: () => ctx.fileBase(),
    confirm: (text) => ctx.confirm(text),
    presets: readPresets,
    setPresets: (list) => { writePresets(list); render(); },
    serial: typeof navigator !== 'undefined' ? navigator.serial : undefined,
    rerender: render,
    checkFiles: { accept: '.dxf,.step,.stp', read: readCheckFile, bent: true },        // MW.1176, MW.1467
  };
  const panel = laserPanel(host);
  function render() {
    const tag = tagNow(), input = inputNow();
    root.replaceChildren(
      ...(tag?.error ? [el('p', { className: 'pc-note', dataset: { laserTagError: '' } }, tag.error)] : []),
      ...(!input.shapes.length && !tag ? [el('p', { className: 'pc-props-sub', dataset: { laserNone: '1' } }, t('pclaser.none_mesh'))] : []),
      el('div', { className: 'pc-actions' }, btn(t('nest.dxf.add'), () => fileIn.click(), 'pc-btn btn-line btn-xs-cc', { dataset: { laserAdd: '1' }, title: t('nest.dxf.add_title') }), fileIn),
      notes, ...panel.panel());
  }
  render();
  await ask({ title: t('pclaser.title'), body: root, buttons: [['cancel', t('app.btn.close'), 'pc-btn btn-line btn-xs-cc']] });
  panel.dispose?.();
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-entry-ui.js — the sketch panel's forms (ORS4.20): "Add by coordinates" (lines, rectangles, circles, points, arcs,
 * ellipses, conics and splines from typed x, y, @dx, dy and d<angle: sketch-coords.js; works without a pointer), and the
 * settings of what is selected: a linked pattern, a control spline's degree and weights, a conic's rho.
 */
import * as S from './sketch.js';
import * as SX from './sketch-coords.js';
import * as LK from './sketch-link.js';
import * as CV from './sketch-curves.js';
import * as TX from './sketch-text.js';
import { analyze } from './solver.js';
import { SWATCHES } from './sketch-color.js';   // 0.16 MW.1555
import { fontIfLoaded, hasStyle, knownMissing, BUNDLED, strokeMissing } from './text-font.js';
import { findFontFile, partFontFiles } from './text-font-file.js';   // 0.15 MW.708   // 0.14 MW.550: does the font have kerning pairs
import { textFontPicker } from './text-font-picker.js';   // 0.15 MW.655
import { el } from './ui-util.js';
import * as PU from './part-units.js';   // 0.15 MW.738
import { t } from './i18n.js';
import { tw } from './sketch-text-words.js';   // 0.16 MW.1620
import { pathIds, shownScale } from './sketch-text-path.js';   // 0.16 MW.1620
import { typed, pointText, commasAsPoints, says, active as commaRule } from './decimal-comma.js';   // MW.1746
import { fmt } from './vec.js';

const HINT = { point: '0, 0', points: '0, 0; @10, 5; @10<-30', size: '10', angle: '90', rho: '0.5' };
const HINT_SEMI = { ...HINT, point: '0; 0', points: '0 0; @10 5; @10<-30' };   // MW.1746: where 2,5 is a number
// what a typed field gives sketch-coords.js, which reads a decimal point
const asTyped = (text, type) => (type === 'point' ? pointText(text) : type === 'points' ? commasAsPoints(text) : typed(text));

/** The "Add by coordinates" block. h: { ST, selectInput, field, renderProps, sketchCommit, status, editingFeature, editor }. */
export function numericEntry(h) {
  const { ST, selectInput, field, renderProps, sketchCommit, status, editingFeature, editor } = h;
  if (!SX.KINDS[ST.numKind]) ST.numKind = 'line';
  const kind = selectInput(Object.keys(SX.KINDS).map((k) => [k, t('app.num.' + k)]), ST.numKind, (v) => { ST.numKind = v; renderProps(); });
  const inputs = SX.KINDS[ST.numKind].map(([key, type], i) => {
    const inp = el('input', { type: 'text', className: 'pc-input', id: 'pc-num-' + i, autocomplete: 'off', inputMode: 'decimal', placeholder: (commaRule() ? HINT_SEMI : HINT)[type], dataset: { numpadKeys: type === 'point' ? ', @' : type === 'points' ? ', ; @ <' : '' } });
    if (type !== 'point' && type !== 'points') inp.dataset.comma = '';
    const label = type === 'points' && commaRule() ? t('app.num.field.points_semi') : t('app.num.field.' + key);
    return [type === 'point' ? says(label) : label, inp];
  });
  const add = () => {
    const f = editingFeature();
    if (!f) return;
    const kindNow = ST.numKind;
    const last = ST.typedLast?.id === f.id ? ST.typedLast.at : SX.lastPointOf(f.sketch);
    const r = SX.readValues(kindNow, inputs.map(([, inp], i) => asTyped(inp.value, SX.KINDS[kindNow][i][1])), last);
    if (r.bad !== undefined) { status(t(commaRule() ? 'app.num.bad_field_semi' : 'app.num.bad_field', { field: inputs[r.bad][0] })); inputs[r.bad][1].focus(); return; }
    try {
      let done = null;
      sketchCommit(t('app.num.undo', { what: t('app.num.' + kindNow) }), (sk) => { done = SX.addTyped(sk, kindNow, r.values, { join: editor.autoRelations }); });
      if (done) { ST.typedLast = { id: f.id, at: done.last }; editor.lastPt = [...done.last]; }
      status(t('app.num.added', { what: t('app.num.' + kindNow), x: fmt(done.last[0], 3), y: fmt(done.last[1], 3) }));
    } catch (err) { status(err.message); }
  };
  const form = el('form', { className: 'pc-props', dataset: { numForm: '' }, onsubmit: (e) => { e.preventDefault(); add(); } },
    ...field(t('app.num.add'), kind), ...inputs.flatMap(([label, inp]) => field(label, inp)),
    el('span'), el('button', { type: 'submit', className: 'pc-btn btn-line btn-xs-cc' }, t('app.num.add')));
  return el('div', { className: 'pc-block' }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('app.num.title')), form, el('p', { className: 'pc-note' }, t(commaRule() ? 'app.num.note_semi' : 'app.num.note')));
}

/** 0.15 MW.738: "Fill a length" for the linear pattern, shown while that tool holds a selection: the length, the least gap and the
 *  direction give the count and the step (sketch-link.js fillLength); the result is an ordinary linked linear pattern.
 *  h: { sk, editor, field, status, renderProps, last: what was typed, kept across redraws }. */
export function fillBlock({ sk, editor, field, status, renderProps, last }) {
  const ids = editor.toolSel;
  const inp = (key, kind) => el('input', { type: 'text', className: 'pc-input', id: 'pc-fill-' + key, autocomplete: 'off', inputMode: 'decimal', value: last[key] ?? '', dataset: { fill: key, kind } });
  const length = inp('length', 'length'), gap = inp('gap', 'length'), angle = inp('angle', 'angle');
  if (!angle.value) angle.value = '0';
  // 0.15: an optional second direction (own length, least gap and angle) fills a rectangle
  const two = el('input', { type: 'checkbox', checked: !!last.two, dataset: { fillTwo: '1' } });
  const length2 = inp('length2', 'length'), gap2 = inp('gap2', 'length'), angle2 = inp('angle2', 'angle');
  if (!angle2.value) { const a = Number(angle.value.replace(',', '.')); angle2.value = String((Number.isFinite(a) ? a : 0) + 90); }
  const info = el('p', { className: 'pc-note', dataset: { fillInfo: '1' }, 'aria-live': 'polite' });
  const make = el('button', { type: 'submit', className: 'pc-btn btn-plot btn-xs-cc is-primary', dataset: { fillMake: '1' } }, t('app.sketch.fill.make'));
  const read = (i) => { const r = PU.read(i.value.trim(), i.dataset.kind); return r.ok ? r.value : NaN; };
  const show = (v) => (PU.current() ? PU.show(v, 'length') : fmt(v, 4));
  /** One direction: → { u, w, idle | bad | count, step, gap } */
  const along = (len, least, ang) => {
    const a = read(ang), u = LK.unitAt(Number.isFinite(a) ? a : 0), w = LK.extentAlong(sk, ids, u);
    if (!len.value.trim() || !least.value.trim()) return { u, w, idle: true };
    if (!Number.isFinite(a)) return { u, w, bad: 'angle' };
    return { u, w, ...LK.fillLength(read(len), read(least), w) };
  };
  const work = () => {
    last.length = length.value; last.gap = gap.value; last.angle = angle.value;
    last.two = two.checked; last.length2 = length2.value; last.gap2 = gap2.value; last.angle2 = angle2.value;
    const first = along(length, gap, angle);
    if (!two.checked) return first;
    const second = along(length2, gap2, angle2);
    if (first.idle || first.bad) return first;
    if (second.idle || second.bad) return { ...second, second: true };
    if (Math.abs(first.u[0] * second.u[1] - first.u[1] * second.u[0]) < 1e-6) return { ...second, second: true, bad: 'parallel' };
    if (first.count * second.count > LK.MAX_COUNT) return { ...first, bad: 'grid', c: first.count, r: second.count };
    return { ...first, two: second };
  };
  const words = (r) => (r.idle ? t('app.sketch.fill.size', { w: show(r.w) })
    : r.bad === 'short' ? t('app.sketch.fill.short', { w: show(r.w), need: show(r.need) })
      : r.bad === 'many' ? t('app.sketch.fill.many', { n: r.count, max: LK.MAX_COUNT })
        : r.bad === 'grid' ? t('app.sketch.fill.many_grid', { n: r.c * r.r, c: r.c, r: r.r, max: LK.MAX_COUNT })
          : r.bad ? t('app.sketch.fill.bad.' + r.bad)
            : r.two ? t('app.sketch.fill.result_two', { total: r.count * r.two.count, n: r.count, step: show(r.step), gap: show(r.gap), n2: r.two.count, step2: show(r.two.step), gap2: show(r.two.gap) })
              : t('app.sketch.fill.result', { n: r.count, step: show(r.step), gap: show(r.gap), w: show(r.w) }));
  const say = (r) => (r.second ? t('app.sketch.fill.second_says', { what: words(r) }) : words(r));
  const second = [...field(t('app.sketch.fill.length2'), length2), ...field(t('app.sketch.fill.gap2'), gap2), ...field(t('app.sketch.fill.angle2'), angle2)];
  const update = () => { for (const n of second) n.hidden = !two.checked; const r = work(); info.textContent = say(r); make.disabled = !!(r.idle || r.bad); return r; };
  for (const i of [length, gap, angle, length2, gap2, angle2]) i.addEventListener('input', update);
  two.addEventListener('change', update);
  const form = el('form', { className: 'pc-props', dataset: { fillForm: '1' }, onsubmit: (e) => {
    e.preventDefault();
    const r = update();
    if (r.idle || r.bad) { status(say(r)); return; }
    const spec = { kind: 'linear', count: r.count, step: [r.u[0] * r.step, r.u[1] * r.step], ...(r.two ? { count2: r.two.count, step2: [r.two.u[0] * r.two.step, r.two.u[1] * r.two.step] } : {}) };
    const done = editor.runTool(t('ui.sketch.op.lpattern'), (s2) => LK.addPattern(s2, ids, spec),
      () => (r.two ? t('app.sketch.fill.done_two', { total: r.count * r.two.count, n: r.count, n2: r.two.count }) : t('app.sketch.fill.done', { n: r.count, step: show(r.step) })));
    if (done) { editor.setTool('select'); editor.sel = new Set(done.made.filter((id) => S.byId(editor.sk, id)?.type !== 'point')); }
    renderProps(); editor.draw();
  } }, ...field(t('app.sketch.fill.length'), length), ...field(t('app.sketch.fill.gap'), gap), ...field(t('app.sketch.fill.angle'), angle),
  el('label', { className: 'pc-check', style: 'grid-column:1/-1' }, two, t('app.sketch.fill.two')), ...second, el('span'), make);
  update();
  return el('div', { className: 'pc-block', dataset: { fillBlock: '1' } }, el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, t('app.sketch.fill.title')), form, info, el('p', { className: 'pc-note' }, t('app.sketch.fill.note')));
}

/** The linked pattern any of these entities belongs to (as an original or a copy). */
export function patternsOf(sk, ids) {
  const hit = new Set(ids);
  return (sk.patterns || []).filter((p) => p.items.some((id) => hit.has(id)) || p.rows.some((row) => row.some((id) => hit.has(id))));
}

/** Make a dimension a reference (driven) one, or driving again. Refused, in words, when driving would over-define. */
export function toggleDriven(editor, id) {
  const c = editor.sk.constraints.find((k) => k.id === id);
  if (!c || !S.CONSTRAINTS[c.type].dim) return;
  const toDriven = !c.driven;
  // MW.233: an equation on an Offset dimension would be lost with it
  if (toDriven && c.type === 'offset' && editor.host.equationOn?.(id)) { editor.host.status(t('app.sketch.offset_has_equation')); return; }
  editor.runTool(t(toDriven ? 'app.sketch.op.make_reference' : 'app.sketch.op.make_driving'), (sk) => {
    const k = sk.constraints.find((q) => q.id === id);
    if (toDriven) k.driven = true;
    else {
      // MW.233: any new "too much", not only this dimension's own (a size added after it is the one that would be named)
      const before = analyze(sk).redundant.length;
      delete k.driven;
      const after = analyze(sk).redundant;
      if (after.includes(id) || after.length > before) { k.driven = true; throw new Error(t('app.sketch.cannot_drive')); }
    }
    return null;
  }, () => t(toDriven ? 'app.sketch.made_reference' : 'app.sketch.made_driving'));
}

/** 0.13 MW.7: the panel of each picked text: words, font, style, size, place, angle, alignment. Every change is one undo step and goes
 *  through editor.editText (the font loads first when the letters change). h: { sk, ids, editor, numInput, selectInput, renderProps }. */
export function textBlocks({ sk, ids, editor, numInput, selectInput, textLink = null }) {   // textLink(id, 'text' | 'font'): the link control of words / font (0.16 MW.1149)
  const out = [];
  for (const id of ids) {
    const r = TX.textById(sk, id);
    if (!r) continue;
    const sub = (text) => el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, text);
    const row = (label, input) => { input.setAttribute('aria-label', label); return el('div', { className: 'pc-dimrow' }, el('label', { htmlFor: input.id }, label), input); };
    const words = el('textarea', { className: 'pc-input', id: 'pc-text-words-' + id, rows: 3, maxLength: TX.MAX_CHARS, dataset: { textWords: id } }, r.text);
    words.value = r.text;
    const apply = () => editor.editText(id, { text: words.value });
    // MW.702: the font list writes these words and stays open while they are typed. Applying redraws the panel (and would take the
    // list with it), so words left with the list open are applied when it closes.
    let waiting = false;
    const fonts = textFontPicker({ el, id: 'pc-text-font-' + id, label: t('app.sketch.text.font'), font: r.font, family: r.family || '', file: r.file || '', fileName: r.fileName || '', files: partFontFiles(), onPick: (changes) => editor.editText(id, changes), onTry: (c) => editor.tryTextFont?.(id, c),
      sample: () => words.value, keep: (n) => n === words, onClose: () => { if (waiting) { waiting = false; apply(); } } });
    words.addEventListener('input', () => { editor.tryTextFont?.(id, null); fonts.refreshSample(); });   // MW.1118: typing clears a try showing (the words it was made from changed)
    words.addEventListener('change', () => { if (fonts.isOpen()) waiting = true; else apply(); });
    const wordsLink = textLink ? textLink(id, 'text') : null, fontLink = textLink ? textLink(id, 'font') : null;
    if (wordsLink?.dataset.linked) { words.readOnly = true; words.title = t('param.link.words_follow', { name: wordsLink.dataset.name }); }
    const rows = [
      el('div', { className: 'pc-dimrow' }, el('label', { htmlFor: words.id }, t('app.sketch.text.words')), words),
      ...(wordsLink ? [el('div', { className: 'pc-dimrow' }, el('span', { className: 'pc-muted' }, t('param.link.words')), wordsLink)] : []),
      el('div', { className: 'pc-actions' }, el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { textApply: id }, onclick: apply }, t('app.sketch.text.apply'))),
      el('div', { className: 'pc-dimrow' }, el('label', { htmlFor: `pc-text-font-${id}-btn` }, t('app.sketch.text.font')), fonts.root),
      ...(fontLink ? [el('div', { className: 'pc-dimrow' }, el('span', { className: 'pc-muted' }, t('param.link.font')), fontLink)] : []),
    ];
    // MW.708: a font file from disk, always offered (the answer where the browser cannot list the computer's fonts)
    const pickFile = el('input', { type: 'file', accept: '.ttf,.otf,font/ttf,font/otf', hidden: true, dataset: { textFontFile: id } });
    pickFile.addEventListener('change', () => { const f = pickFile.files && pickFile.files[0]; pickFile.value = ''; editor.useFontFile(id, f); });
    rows.push(el('div', { className: 'pc-actions' }, el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { textUseFile: id }, onclick: () => pickFile.click() }, t('app.sketch.text.use_file')), pickFile));
    if (r.file) rows.push(el('p', { className: 'pc-note', dataset: { textFontNote: id } }, t(findFontFile(r.file) ? 'app.sketch.text.font_file' : 'app.sketch.text.font_file_missing', { name: r.fileName, fallback: BUNDLED[r.font].name })));
    if (r.family) rows.push(el('p', { className: 'pc-note', dataset: { textFontNote: id } }, t(knownMissing(r.family) ? 'app.sketch.text.font_missing' : 'app.sketch.text.font_computer', { name: r.family, fallback: BUNDLED[r.font].name })));
    const tick = (label, on, key) => { const box = el('input', { type: 'checkbox', checked: on, dataset: { textFlag: key } }); box.addEventListener('change', () => editor.editText(id, { [key]: box.checked })); if ((key === 'bold' || key === 'italic') && (r.file || (!on && !r.family && !hasStyle(r.font, key === 'bold' || !!r.bold, key === 'italic' || !!r.italic)))) box.disabled = true; return el('label', { className: 'pc-check' }, box, label); };
    const single = TX.isStrokeText(r);   // 0.16 MW.1777: our own one-stroke letters
    rows.push(tick(t('app.sketch.text.bold'), !!r.bold, 'bold'), tick(t('app.sketch.text.italic'), !!r.italic, 'italic'));
    if (single) rows.push(el('p', { className: 'pc-note', dataset: { textSingleNote: id } }, t('app.sketch.text.single_note')));
    if (single && strokeMissing(r.text)) rows.push(el('p', { className: 'pc-note', dataset: { textMissing: id } }, t('app.sketch.text.single_missing', { n: strokeMissing(r.text) })));
    if (!single && !r.family && !r.file && !['bold', 'italic'].every((k) => hasStyle(r.font, k === 'bold', k === 'italic'))) rows.push(el('p', { className: 'pc-note', dataset: { textStyleNote: id } }, t('app.sketch.text.no_style', { name: BUNDLED[r.font].name })));
    const num = (key, label, opts) => { const i = numInput(r[key] ?? 0, (v) => editor.editText(id, { [key]: v }), opts); i.dataset.textField = key; if (r.path && ['x', 'y', 'angle'].includes(key)) i.disabled = true; return row(label, i); };
    rows.push(num('size', t('app.sketch.text.size'), { min: 0.01 }), num('x', t('app.sketch.text.x')), num('y', t('app.sketch.text.y')), num('angle', t('app.sketch.text.angle'), { kind: 'angle' }));
    const align = selectInput(TX.ALIGNS.map((a) => [a, t('app.sketch.text.align.' + a)]), r.align, (v) => editor.editText(id, { align: v }));
    if (r.path) align.disabled = true;
    rows.push(row(t('app.sketch.text.align'), align));
    rows.push(...colorRows({ sk, r, ids, editor }));   // 0.16 MW.1555
    rows.push(...pathRows({ sk, r, editor, numInput, selectInput, row }));   // 0.16 MW.1275
    // 0.14 MW.550: kerning from the font, letter spacing, equal-width figures
    if (single) rows.push(num('tracking', t('app.sketch.text.tracking'), { min: -20, max: 200 }));
    else rows.push(tick(t('app.sketch.text.kern'), !!r.kern, 'kern'), num('tracking', t('app.sketch.text.tracking'), { min: -20, max: 200 }), tick(t('app.sketch.text.tabular'), !!r.tabular, 'tabular'),
      el('p', { className: 'pc-note' }, t('app.sketch.text.spacing_note')));
    if (r.kern && fontIfLoaded(r.font, r.bold, r.italic, r.family, r.file)?.kernPairs === 0) rows.push(el('p', { className: 'pc-note', dataset: { textKernNone: id } }, t('app.sketch.text.kern_none')));
    // 0.13 MW.37: stencil bridges (sketch-text-stencil.js)
    const st = r.stencil, setSt = (changes) => { const n = { width: 1.5, count: 1, angle: 0, ...(st || {}), ...changes }; if (!n.height) delete n.height; return editor.editText(id, { stencil: n }); };
    const stBox = el('input', { type: 'checkbox', checked: !!st, dataset: { textStencil: id } });
    stBox.addEventListener('change', () => editor.editText(id, { stencil: stBox.checked ? { width: Math.max(0.5, +(r.size / 12).toFixed(1)), count: 1, angle: 0 } : null }));
    if (!single) rows.push(el('label', { className: 'pc-check' }, stBox, t('app.sketch.text.stencil')));
    if (st) {
      const w = numInput(st.width, (v) => setSt({ width: v }), { min: 0.01 }); w.dataset.textStencil = 'width';
      const a = numInput(st.angle, (v) => setSt({ angle: v }), { kind: 'angle' }); a.dataset.textStencil = 'angle';
      const hgt = el('input', { type: 'text', className: 'pc-input', id: 'pc-text-sh-' + id, value: st.height ? String(st.height) : '', dataset: { textStencil: 'height' } });
      hgt.addEventListener('change', () => { const v = hgt.value.trim() === '' ? 0 : Number(hgt.value.replace(',', '.')); setSt({ height: Number.isFinite(v) && v > 0 ? v : 0 }); });
      const cnt = selectInput([['1', t('app.sketch.text.stencil.one')], ['2', t('app.sketch.text.stencil.two')]], String(st.count || 1), (v) => setSt({ count: +v }));
      cnt.dataset.textStencil = 'count';
      const sr = TX.stencilOf(r);
      const line = !sr ? '' : sr.bridged + sr.skipped === 0 ? t('app.sketch.text.stencil.none') : [t('app.sketch.text.stencil.done', { n: sr.bridged }), sr.skipped ? t('app.sketch.text.stencil.left', { n: sr.skipped }) : ''].filter(Boolean).join(' ');
      rows.push(row(t('app.sketch.text.stencil.width'), w), row(t('app.sketch.text.stencil.count'), cnt), row(t('app.sketch.text.stencil.angle'), a), row(t('app.sketch.text.stencil.height'), hgt),
        el('p', { className: 'pc-note', dataset: { textStencilInfo: id } }, line));
    }
    out.push(el('div', { className: 'pc-block', dataset: { text: id } }, sub(t('app.sketch.text.title', { id })), el('div', { className: 'pc-checks' }, ...rows),
      el('div', { className: 'pc-actions' }, el('button', { type: 'button', className: 'pc-btn btn-line btn-danger btn-xs-cc is-danger', onclick: () => editor.deleteSelection() }, t('app.btn.delete'))),
      el('p', { className: 'pc-note' }, t(single ? 'app.sketch.text.single_use' : 'app.sketch.text.note'))));
  }
  return out;
}

/** 0.16 MW.1555: the Color row of a text: the sketch color's swatches and picker, and As the sketch. It sets every picked text. */
function colorRows({ sk, r, ids, editor }) {
  const texts = ids.map((id) => TX.textById(sk, id)).filter(Boolean);
  const now = texts.every((x) => x.color === texts[0].color) ? texts[0].color || null : undefined;
  const label = texts.length > 1 ? t('app.sketch.text.color_many', { n: texts.length }) : t('app.sketch.text.color');
  const set = (color) => editor.setTextColor(ids, color);
  const swatch = ([key, color]) => el('button', { type: 'button', role: 'radio', className: 'pc-skc-swatch', 'aria-checked': String(now === color), 'aria-label': t('skcolor.name.' + key), title: t('skcolor.name.' + key), style: 'background:' + color, dataset: { textColor: color }, onclick: () => set(color) });
  const other = el('input', { type: 'color', id: 'pc-text-color-' + r.id, value: now || SWATCHES[4][1], dataset: { textColorOther: r.id }, onchange: (e) => set(e.target.value) });
  return [el('div', { className: 'pc-textcolor', dataset: { textColorRow: r.id } },
    el('span', { className: 'pc-textcolor-label', title: t('app.sketch.text.color_title') }, label),
    el('div', { className: 'pc-skc-grid', role: 'radiogroup', 'aria-label': label }, ...SWATCHES.map(swatch)),
    el('label', { className: 'pc-skc-item pc-skc-other' }, el('span', {}, t('skcolor.other')), other),
    el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { textColorUsual: r.id }, disabled: texts.every((x) => !x.color), onclick: () => set(null) }, t('app.sketch.text.color_as_sketch')))];
}

/** 0.16 MW.1275: Along a curve: the button that picks the curve, or how the letters stand on it. */
function pathRows({ sk, r, editor, numInput, selectInput, row }) {
  const id = r.id, p = r.path;
  const button = (key, label, onclick) => el('div', { className: 'pc-actions' }, el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { [key]: id }, onclick }, label));
  const note = (key, text) => el('p', { className: 'pc-note', dataset: { [key]: id } }, text);
  if (!p) return [button('textPath', t('app.sketch.text.path'), () => editor.pickPath(id)), ...(r.pathLost ? [note('textPathLost', t('app.sketch.text.path.lost'))] : [])];
  const set = (changes) => editor.editText(id, { path: { ...p, ...changes } });
  const tick = (key, label) => {   // 0.16 MW.1620: upright letters, shrink to fit
    const box = el('input', { type: 'checkbox', checked: !!p[key], dataset: { textPathField: key } });
    box.addEventListener('change', () => set({ [key]: box.checked }));
    return el('label', { className: 'pc-check' }, box, label);
  };
  const start = selectInput(TX.PATH_STARTS.map((v) => [v, t('app.sketch.text.path.start.' + v)]), p.start, (v) => set({ start: v }));
  start.dataset.textPathField = 'start';
  const across = selectInput(TX.PATH_ACROSS.map((v) => [v, t('app.sketch.text.path.across.' + v)]), p.across, (v) => set({ across: v }));
  across.dataset.textPathField = 'across';
  const offset = numInput(p.offset, (v) => set({ offset: v }));
  offset.dataset.textPathField = 'offset';
  const other = el('input', { type: 'checkbox', checked: p.side === -1, dataset: { textPathField: 'side' } });
  other.addEventListener('change', () => set({ side: other.checked ? -1 : 1 }));
  const onPlain = pathIds(p).some((c) => { const e = S.byId(sk, c); return e && !e.construction; });
  const scale = shownScale(sk, r);
  return [
    row(t('app.sketch.text.path.start'), start), el('label', { className: 'pc-check' }, other, t('app.sketch.text.path.side')),
    row(t('app.sketch.text.path.across'), across), row(t('app.sketch.text.path.offset'), offset),
    tick('upright', tw('app.sketch.text.path.upright')), tick('fit', tw('app.sketch.text.path.fit')),
    ...(scale < 1 ? [note('textPathShown', tw('app.sketch.text.path.shown', { n: scale >= 0.995 ? (Math.floor(scale * 1000) / 10).toFixed(1) : Math.round(scale * 100) }))] : []),
    ...(r.pathShort ? [note('textPathShort', tw('app.sketch.text.path.short'))] : []),
    ...(r.dropped ? [note('textPathDropped', t(r.dropped === 1 ? 'app.sketch.text.path.dropped_one' : 'app.sketch.text.path.dropped', { n: r.dropped }))] : []),
    ...(r.tight ? [note('textPathTight', t('app.sketch.text.path.tight', { r: +r.radius.toFixed(2), size: +r.size.toFixed(2) }))] : []),
    ...(onPlain ? [note('textPathConstruction', t('app.sketch.text.path.construction'))] : []),
    button('textPathAgain', tw('app.sketch.text.path.again'), () => editor.pickPath(id)),
    button('textPathOff', t('app.sketch.text.path.off'), () => editor.editText(id, { path: null })),
  ];
}

/** Blocks for what is selected: linked patterns, a control spline's shape, a conic's rho. */
export function shapeBlocks({ sk, ids, editor, numInput, renderProps, status }) {
  const out = [];
  const sub = (text) => el('p', { className: 'pc-props-sub', style: 'margin-top:0' }, text);
  const row = (label, input) => { input.setAttribute('aria-label', label); return el('div', { className: 'pc-dimrow' }, el('label', { htmlFor: input.id }, label), input); };
  const run = (label, fn, done) => { editor.runTool(label, fn, done || (() => t('ui.sketch.done', { what: label }))); renderProps(); editor.draw(); };
  for (const pat of patternsOf(sk, ids).slice(0, 4)) {
    const change = (changes) => run(t('app.sketch.op.pattern_change'), (s2) => { LK.setPattern(s2, pat.id, changes); return null; });
    const rows = [row(t(pat.count2 ? 'app.sketch.pattern.count_first' : 'app.sketch.pattern.count'), numInput(pat.count, (v) => change({ count: Math.round(v) }), { min: 2, kind: 'count' }))];
    if (pat.kind === 'linear') rows.push(row(t('app.sketch.pattern.step_x'), numInput(pat.step[0], (v) => change({ step: [v, pat.step[1]] }))), row(t('app.sketch.pattern.step_y'), numInput(pat.step[1], (v) => change({ step: [pat.step[0], v] }))));
    if (pat.kind === 'linear' && pat.count2) {   // 0.15: the second direction of a grid
      const c2 = numInput(pat.count2, (v) => change({ count2: Math.round(v) }), { min: 2, kind: 'count' });
      const x2 = numInput(pat.step2[0], (v) => change({ step2: [v, pat.step2[1]] })), y2 = numInput(pat.step2[1], (v) => change({ step2: [pat.step2[0], v] }));
      c2.dataset.patternSecond = 'count'; x2.dataset.patternSecond = 'x'; y2.dataset.patternSecond = 'y';
      rows.push(row(t('app.sketch.pattern.count_second'), c2), row(t('app.sketch.pattern.step2_x'), x2), row(t('app.sketch.pattern.step2_y'), y2));
    }
    if (pat.kind === 'circular') rows.push(row(t('app.sketch.pattern.angle'), numInput(pat.angle, (v) => change({ angle: v }), { min: 0, kind: 'angle' })));
    if (pat.kind === 'curve') {
      const inp = numInput(pat.spacing ?? 0, (v) => change({ spacing: v > 0 ? v : null }), { min: 0 });
      rows.push(row(t('app.sketch.pattern.spacing'), inp));
      const tick = (label, on, key) => { const box = el('input', { type: 'checkbox', checked: on, dataset: { patternFlag: key } }); box.addEventListener('change', () => change({ [key]: box.checked })); return el('label', { className: 'pc-check' }, box, label); };
      rows.push(tick(t('app.sketch.pattern.align'), pat.align, 'align'), tick(t('app.sketch.pattern.reverse'), pat.rev, 'rev'));
    }
    out.push(el('div', { className: 'pc-block', dataset: { pattern: pat.id } }, sub(t('app.sketch.pattern.title.' + pat.kind)), el('div', { className: 'pc-checks' }, ...rows),
      el('div', { className: 'pc-actions' }, el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', onclick: () => run(t('app.sketch.op.unlink'), (s2) => { LK.unlinkPattern(s2, pat.id); return null; }, () => t('app.sketch.unlinked')) }, t('app.sketch.pattern.unlink')))));
  }
  const picked = ids.map((id) => S.byId(sk, id)).filter(Boolean);
  // a control spline: its degree, and the weight of each of its picked control points (or all, in order)
  const splines = sk.entities.filter((e) => e.type === 'spline' && e.kind === 'control' && (ids.includes(e.id) || e.pts.some((p) => ids.includes(p))));
  if (splines.length === 1) {
    const e = splines[0];
    const shape = (deg, w) => run(t('app.sketch.op.spline_shape'), (s2) => { S.setSplineShape(S.byId(s2, e.id), deg, w); S.splineCurve(s2, S.byId(s2, e.id)); return null; });
    const rows = [row(t('app.sketch.spline.degree'), numInput(e.deg || 3, (v) => shape(v, undefined), { min: 1, kind: 'count' }))];
    const w = () => (e.w ? e.w.slice() : e.pts.map(() => 1));
    const chosen = e.pts.map((p, i) => [p, i]).filter(([p]) => ids.includes(p));
    for (const [, i] of (chosen.length ? chosen : e.pts.map((p, i) => [p, i])).slice(0, 24)) {
      rows.push(row(t('app.sketch.spline.weight', { n: i + 1 }), numInput(w()[i], (v) => { const next = w(); next[i] = v; shape(undefined, next); }, { min: 0, kind: 'number' })));
    }
    const eff = Math.min(e.deg || 3, e.pts.length - 1);
    out.push(el('div', { className: 'pc-block', dataset: { splineShape: e.id } }, sub(t('app.sketch.spline.title', { id: e.id })), el('div', { className: 'pc-checks' }, ...rows),
      eff < (e.deg || 3) ? el('p', { className: 'pc-note' }, t('app.sketch.spline.degree_limited', { n: e.pts.length, deg: eff })) : null));
  }
  if (picked.length === 1 && picked[0].type === 'conic') {
    const e = picked[0];
    const inp = numInput(e.rho, (v) => {
      if (!(v >= CV.RHO_MIN && v <= CV.RHO_MAX)) { status(t('model.sketch.conic_rho')); renderProps(); return; }
      run(t('app.sketch.op.conic_rho'), (s2) => { S.byId(s2, e.id).rho = v; return null; });
    }, { min: 0, kind: 'number' });
    out.push(el('div', { className: 'pc-block', dataset: { conic: e.id } }, sub(t('app.sketch.conic.title', { kind: t('ui.sketch.conic.kind.' + CV.conicKind(e.rho)) })), el('div', { className: 'pc-checks' }, row(t('app.sketch.conic.rho'), inp))));
  }
  return out;
}

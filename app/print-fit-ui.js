/* SPDX-License-Identifier: Apache-2.0 */
/**
 * print-fit-ui.js — 0.13 MW.68: the windows of the fit test piece (the numbers are print-fit.js's).
 *   openFitDialog(ctx)  the list of places with ticks, margin, bed, the share of the part, Download 3MF / STL
 *   askDidItFit(ctx)    "Did it fit?" when a test piece was downloaded and not answered (never blocks: Not tried yet closes it)
 *   fitLine(ctx)        the "Fit: …" text for the print dialog and the part's properties
 *   ctx = { ask, el, status, download(bytes, name, type), part(), build(), name(), manifold, bed(), setFit(note, label), pickedFace() }
 */
import * as F from './print-fit.js';
import { runSplit, PRINT_DEFAULTS } from './print-features.js';
import { t, locale } from './i18n.js';

const nf = (v, d = 1) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString(locale() === 'en-XA' ? 'en' : locale());
const numIn = (el, value, step = 'any') => el('input', { type: 'number', className: 'pc-input', value: String(value), step, inputMode: 'decimal' });

/** The one line: state, the place of a "too tight", the features that changed. */
export function fitLine(ctx) {
  const v = F.fitView(ctx.part());
  if (v.stale.length) return t('pfit.line.changed', { state: t('pfit.state.untested'), names: v.stale.map((s) => s.name).join(', ') });
  if (!v.has) return t('pfit.line', { state: t('pfit.state.untested') });
  return v.place && v.state !== 'untested' && v.state !== 'fits' ? t('pfit.line.place', { state: t('pfit.state.' + v.state), place: v.place }) : t('pfit.line', { state: t('pfit.state.' + v.state) });
}

/** Store the note through the host (undo step, file marked changed). */
const store = (ctx, note, label) => ctx.setFit(note, label);

export async function askDidItFit(ctx) {
  const part = ctx.part(), v = F.fitView(part);
  if (!v.has) return null;
  const sync = F.fitSync(part);   // a changed feature is written into the note first, so the file says so
  if (sync && v.stale.length && JSON.stringify(sync) !== JSON.stringify(part.studies.fit)) store(ctx, sync, t('pfit.undo.changed'));
  if (!v.pending) return null;
  const { el } = ctx, places = part.studies.fit.places || [];
  const which = el('select', { className: 'pc-select', dataset: { fitWhich: '' } }, ...places.map((p) => el('option', { value: p }, p)));
  const body = el('div', { className: 'pc-form', dataset: { fitAsk: v.stale.length ? 'changed' : 'new' } },
    el('p', {}, v.stale.length ? t('pfit.ask.changed', { names: v.stale.map((s) => s.name).join(', ') }) : t('pfit.ask.text')),
    places.length ? el('label', { className: 'pc-field' }, el('span', {}, t('pfit.ask.which')), which) : null,
    el('p', { className: 'pc-muted' }, t('pfit.ask.never_blocks')));
  const key = await ctx.ask({ title: t('pfit.ask.title'), body, buttons: [['notyet', t('pfit.ask.notyet'), 'pc-btn btn-line btn-xs-cc'], ['loose', t('pfit.ask.loose'), 'pc-btn btn-line btn-xs-cc'], ['tight', t('pfit.ask.tight'), 'pc-btn btn-line btn-xs-cc'], ['fits', t('pfit.ask.fits'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  if (!['fits', 'tight', 'loose'].includes(key)) return null;
  const now = F.fitAnswer(ctx.part(), key, { place: key === 'fits' ? null : which.value || null, at: new Date().toISOString().slice(0, 10) });
  if (now) store(ctx, now, t('pfit.undo.answer'));
  return key;
}

export async function openFitDialog(ctx) {
  const { el } = ctx, part = ctx.part(), build = ctx.build();
  const mesh = build?.mesh;
  if (!mesh || !mesh.indices || !mesh.indices.length) { ctx.status(t('pexp.no_solid'), true); return null; }
  const margin0 = F.FIT_DEFAULTS.margin, height0 = F.FIT_DEFAULTS.maxHeight;
  const picked = ctx.pickedFace ? ctx.pickedFace() : null;
  let joints = null;   // 0.14 MW.68: the joints a Split of this part leaves, when asked for
  let places = F.fitPlaces(part, build, { margin: margin0, maxHeight: height0, pickedFace: picked });
  if (!places.length) {
    ctx.status(t('pfit.none'), true);
    await ctx.ask({ title: t('pfit.title'), body: el('div', { className: 'pc-form', dataset: { fitEmpty: '1' } }, el('p', {}, t('pfit.none')), el('p', { className: 'pc-muted' }, t('pfit.none.hint'))), buttons: [['cancel', t('app.btn.close'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    return null;
  }
  const bed = ctx.bed() || F.FIT_DEFAULTS.bed;
  const mIn = numIn(el, margin0), hIn = numIn(el, height0), bx = numIn(el, bed[0]), by = numIn(el, bed[1]);
  const format = el('select', { className: 'pc-select' }, el('option', { value: '3mf' }, '3MF'), el('option', { value: 'stl' }, 'STL'));
  const listEl = el('ul', { className: 'pc-fit-places', dataset: { fitPlaces: '' } });
  const ratioEl = el('p', { dataset: { fitRatio: '' } });
  const leftEl = el('p', { className: 'pc-muted', dataset: { fitLeft: '' } });
  const ticks = new Map();   // place id → checkbox
  let cut = { pieces: [], left: [] };
  const partVol = Math.abs(F.meshVolume({ positions: mesh.positions, indices: mesh.indices }));
  const redraw = () => {
    const on = cut.pieces.filter((p) => ticks.get(p.place.id)?.checked);
    const vol = on.reduce((s, p) => s + p.volume, 0), pct = partVol > 0 ? (100 * vol) / partVol : 0;
    ratioEl.dataset.fitRatio = String(+(vol / (partVol || 1)).toFixed(5));
    ratioEl.textContent = on.length ? t('pfit.ratio', { pct: nf(Math.max(pct, 0.1), pct < 10 ? 1 : 0), n: on.length }) : t('pfit.ratio.none');
    leftEl.textContent = cut.left.length ? t('pfit.left', { list: cut.left.map((l) => l.place.label).join(', ') }) : '';
  };
  const recut = () => {
    const margin = Math.max(0.5, Math.min(20, Number(mIn.value) || margin0)), maxHeight = Math.max(1, Math.min(30, Number(hIn.value) || height0));
    const prev = new Map([...ticks].map(([k, c]) => [k, c.checked]));
    places = F.fitPlaces(part, build, { margin, maxHeight, pickedFace: picked, joints });
    cut = F.fitPieces(ctx.manifold, mesh, places, { margin, maxHeight });
    ticks.clear();
    const rows = places.map((p, i) => {
      const left = cut.left.find((l) => l.place === p), box = el('input', { type: 'checkbox', checked: prev.has(p.id) ? prev.get(p.id) : !left && (!ctx.onlyPicked || p.kind === 'face'), disabled: !!left, dataset: { fitPlace: p.id } });
      ticks.set(p.id, box);
      box.addEventListener('change', redraw);
      return el('li', { dataset: { fitKind: p.kind } }, el('label', { className: 'pc-check' }, box, `${i + 1}. ${p.label}`), ' ',
        el('span', { className: 'pc-muted' }, left ? t('pfit.place.could_not') : t('pfit.place.size', { x: nf(p.size[0]), y: nf(p.size[1]), z: nf(p.size[2]) })));
    });
    listEl.replaceChildren(...rows);
    redraw();
  };
  mIn.addEventListener('change', recut); hIn.addEventListener('change', recut);
  const jointBox = el('input', { type: 'checkbox', dataset: { fitJoints: '' } }), jointNote = el('span', { className: 'pc-muted', dataset: { fitJointsNote: '' } });
  jointBox.addEventListener('change', async () => {
    jointNote.textContent = '';
    if (!jointBox.checked) { joints = null; recut(); return; }
    const bedMm = [Number(bx.value), Number(by.value), F.FIT_DEFAULTS.bed[2]];
    if (!(bedMm[0] >= 20 && bedMm[1] >= 20)) { jointBox.checked = false; ctx.status(t('pexp.split.bad_bed'), true); return; }
    jointNote.textContent = t('pfit.joints.working');
    try {
      const res = await runSplit(ctx.manifold, mesh.indices ? [...Array(mesh.indices.length / 3).keys()].map((k) => [0, 1, 2].map((j) => [0, 1, 2].map((a) => mesh.positions[mesh.indices[k * 3 + j] * 3 + a]))) : [], { ...PRINT_DEFAULTS.split(), mode: 'bed', bed: bedMm });
      joints = res.joints.filter((j) => j.lo);
      jointNote.textContent = joints.length ? t('pfit.joints.found', { n: joints.length, pieces: res.pieces.length }) : t('pfit.joints.none');
    } catch (e) { joints = null; jointBox.checked = false; jointNote.textContent = t('pfit.joints.failed'); }
    recut();
  });
  const body = el('div', { className: 'pc-form', dataset: { fitDialog: '1' } },
    el('p', { className: 'pc-note' }, t('pfit.intro')), listEl, leftEl,
    el('label', { className: 'pc-check' }, jointBox, ' ', t('pfit.joints.label')), ' ', jointNote,
    el('label', { className: 'pc-field' }, el('span', {}, t('pfit.margin')), mIn),
    el('label', { className: 'pc-field' }, el('span', {}, t('pfit.height')), hIn),
    el('label', { className: 'pc-field' }, el('span', {}, t('pfit.bed', { axis: 'X' })), bx),
    el('label', { className: 'pc-field' }, el('span', {}, t('pfit.bed', { axis: 'Y' })), by),
    ratioEl, part.printClearance === undefined ? null : el('p', { className: 'pc-muted', dataset: { fitClearance: String(part.printClearance) } }, t('pgap.fit.line', { gap: String(part.printClearance) })),
    el('p', { className: 'pc-muted', dataset: { fitNote: F.fitView(part).state } }, fitLine(ctx)));
  ctx.status(t('pfit.working'), true);
  await new Promise((r) => setTimeout(r, 0));
  recut();
  ctx.status(t('pfit.ready'));
  const key = await ctx.ask({ title: t('pfit.title'), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['stl', t('pfit.stl'), 'pc-btn btn-line btn-xs-cc'], ['3mf', t('pfit.3mf'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  if (key !== 'stl' && key !== '3mf') return null;
  const chosen = cut.pieces.filter((p) => ticks.get(p.place.id)?.checked);
  if (!chosen.length) { ctx.status(t('pfit.none_ticked'), true); return null; }
  const bedMm = [Number(bx.value), Number(by.value), F.FIT_DEFAULTS.bed[2]];
  if (!(bedMm[0] >= 20 && bedMm[1] >= 20)) { ctx.status(t('pexp.split.bad_bed'), true); return null; }
  const plate = F.fitPlate(ctx.manifold, chosen, { bed: bedMm });
  if (!plate.objects.length) { ctx.status(t('pfit.bed_small'), true); return null; }
  const out = F.fitFiles(plate, { format: key, name: ctx.name() });
  ctx.download(out.data, out.name, key === '3mf' ? 'model/3mf' : 'model/stl');
  const placed = plate.objects.map((o) => o.place);
  store(ctx, F.fitDownloaded(ctx.part(), placed, new Date().toISOString().slice(0, 10)), t('pfit.undo.download'));
  const where = plate.objects.filter((o) => !o.numbered).map((o) => t('pfit.where', { n: o.index, label: o.label, x: nf(o.at[0]), y: nf(o.at[1]) })).join('; ');
  ctx.status(t('pfit.saved', { file: out.name, n: plate.objects.length }) + (where ? ' ' + t('pfit.unnumbered', { where }) : ''));
  return { ...out, plate, ratio: F.volumeRatio({ volume: chosen.reduce((s, p) => s + p.volume, 0) }, partVol) };
}

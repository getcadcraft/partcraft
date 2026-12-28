/* SPDX-License-Identifier: Apache-2.0 */
/**
 * measured-object.js: a stand-in for a thing that was measured, not scanned: a box, cylinder or sphere made as an ordinary ready
 * shape (shape.js) in a body of its own and marked as a reference body (bodies.js), so its sizes stay editable and everything
 * that works on a reference body works on it.
 *
 *   addMeasuredObject(part, { kind, sizes, name, plane?, at? }) → the feature   (throws 'sizes' when a size is not above 0)
 *   openMeasuredObject({ ask, el, status, commit, part(), pickedPlace() → { plane, at } | null, exact(), why(what), cancelWord }) → the feature | null
 */
import * as P from './part.js';
import { setBodyReference, setBodyName, cleanBodyName } from './bodies.js';
import { fitWords as w } from './object-fit-words.js';

const FIELDS = { box: ['width', 'depth', 'height'], cylinder: ['diameter', 'height'], sphere: ['diameter'] };
const START = { width: 60, depth: 40, height: 50, diameter: 70 };

export function addMeasuredObject(part, { kind, sizes, name, plane = null, at = null }) {
  const want = FIELDS[kind];
  if (!want || !want.every((k) => Number.isFinite(sizes?.[k]) && sizes[k] > 0 && sizes[k] <= 1e6)) throw new Error('sizes');
  const props = { kind, op: 'new', plane: plane || { kind: 'base', name: 'top' }, at: at || [0, 0] };
  if (kind === 'box') Object.assign(props, { length: sizes.width, width: sizes.depth, height: sizes.height, centred: true });
  else Object.assign(props, { diameter: sizes.diameter, ...(kind === 'cylinder' ? { height: sizes.height } : {}) });
  const f = P.addFeature(part, 'shape', props);
  const own = cleanBodyName(name || '');
  if (own) { f.name = own.slice(0, 80); setBodyName(part, f.id, own); }
  setBodyReference(part, [f.id], true);
  return f;
}

export async function openMeasuredObject(ctx) {
  const { el, ask, status } = ctx;
  if (!ctx.exact()) { status(ctx.why(w('measured.title')), true); return null; }
  const place = ctx.pickedPlace();
  const name = el('input', { type: 'text', className: 'pc-input', value: w('measured.default_name'), maxLength: 80, dataset: { measuredName: '' } });
  const shape = el('select', { className: 'pc-select', dataset: { measuredShape: '' } }, ...Object.keys(FIELDS).map((k) => el('option', { value: k }, w('measured.' + k))));
  shape.value = 'cylinder';
  const inputs = {}, rows = {};
  for (const k of Object.keys(START)) {
    inputs[k] = el('input', { type: 'number', className: 'pc-input', min: '0', step: 'any', value: String(START[k]), inputMode: 'decimal', dataset: { measuredSize: k } });
    rows[k] = el('label', { className: 'pc-field' }, el('span', {}, w('measured.' + k)), inputs[k]);
  }
  const where = el('select', { className: 'pc-select', dataset: { measuredPlace: '' } }, el('option', { value: 'origin' }, w('measured.origin')), ...(place ? [el('option', { value: 'face' }, w('measured.face'))] : []));
  if (place) where.value = 'face';
  const show = () => { for (const k of Object.keys(rows)) rows[k].hidden = !FIELDS[shape.value].includes(k); };
  shape.addEventListener('change', show);
  show();
  const body = el('div', { className: 'pc-form', dataset: { measured: '' } },
    el('label', { className: 'pc-field' }, el('span', {}, w('measured.name')), name),
    el('label', { className: 'pc-field' }, el('span', {}, w('measured.shape')), shape),
    ...Object.values(rows),
    el('label', { className: 'pc-field' }, el('span', {}, w('measured.place')), where),
    el('p', { className: 'pc-muted' }, w('measured.note')));
  const key = await ask({ title: w('measured.title'), body, buttons: [['cancel', ctx.cancelWord, 'pc-btn btn-line btn-xs-cc'], ['add', w('measured.add'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
  if (key !== 'add') return null;
  const sizes = Object.fromEntries(FIELDS[shape.value].map((k) => [k, inputs[k].value.trim() === '' ? NaN : Number(inputs[k].value)]));
  if (!Object.values(sizes).every((v) => Number.isFinite(v) && v > 0 && v <= 1e6)) { status(w('measured.bad'), true); return openMeasuredObject(ctx); }
  const spot = where.value === 'face' ? place : null;
  const f = ctx.commit(w('measured.undo'), () => addMeasuredObject(ctx.part(), { kind: shape.value, sizes, name: name.value, plane: spot?.plane, at: spot?.at }));
  status(w('measured.done', { name: f.name }), true);
  return f;
}

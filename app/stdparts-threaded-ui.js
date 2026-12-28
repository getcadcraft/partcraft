/* SPDX-License-Identifier: Apache-2.0 */
/**
 * stdparts-threaded-ui.js — 0.16 MW.1171: the rows File › Standard part (files-ui.js) adds for the threaded rod, printed screw
 * and printed nut: thread family, length, head or shape, the head and nut measures, and the thread length from the tip.
 * The shapes, sizes and refusals are stdparts-threaded.js's.
 *
 *   threadedRowsUI({ el, t, kept, onChange, play }) → { nodes, show(id, size, modeled), options(id), load(stdPart) }
 * 0.16 MW.1577: the printed screw's Drive and Bit or key lists; play() is the open part's Print clearance; load() starts the
 * rows from the printed screw that is open.
 * `kept` is an object the caller holds until the page closes: what was chosen and typed is put back the next time.
 */
import { THREADED_IDS, FAMILIES, HEADS, NUT_SHAPES, DEFAULT_LENGTH, MIN_LENGTH, MAX_LENGTH, fieldsOf, familyName, headName, shapeName, startValues, threadedThread } from './stdparts-threaded.js';
import { words, drivesFor, driveOf, fits, bitOf, bitLabel, bitName } from './drive-sizes.js';   // 0.16 MW.1577

export function threadedRowsUI({ el, t, kept, onChange, play = () => 0 }) {
  const pair = (key, labelKey, control) => {
    control.id = 'pc-std-' + key;
    const label = el('label', { htmlFor: control.id, dataset: { stdThLabel: key } }, t(labelKey));
    return { key, label, control };
  };
  const select = (list, value, data) => { const s = el('select', { className: 'pc-select', dataset: data }, ...list.map(([v, text]) => el('option', { value: v }, text))); s.value = value; return s; };
  const number = (data, extra = {}) => el('input', { type: 'number', className: 'pc-input', min: '0', step: '0.1', dataset: data, ...extra });

  const family = pair('family', 'std.threaded.family', select(FAMILIES.map((f) => [f, familyName(f)]), kept.family || 'iso', { stdFamily: '' }));
  const head = pair('head', 'std.pscrew.head', select(HEADS.map((h) => [h, headName(h)]), kept.head || 'hex', { stdHead: '' }));
  const shape = pair('shape', 'std.pnut.shape', select(NUT_SHAPES.map((s) => [s, shapeName(s)]), kept.shape || 'hex', { stdShape: '' }));
  const length = pair('typedlen', 'std.threaded.length', number({ stdTypedLength: '' }, { min: String(MIN_LENGTH), max: String(MAX_LENGTH), step: '1' }));
  const threadLength = pair('threadlen', 'std.pscrew.threadlength', number({ stdThreadLength: '' }, { placeholder: t('std.pscrew.threadall'), value: kept.threadLength || '' }));
  const measures = Object.fromEntries(['s', 'k', 'dk', 'hk', 'sw', 'sd', 'height'].map((k) => [k, pair('th-' + k, 'std.pscrew.s', number({ stdMeasure: k }))]));
  // 0.16 MW.1577: the drive of the screw's recess, and the bit or key it is sized from
  const drive = pair('drive', 'std.pscrew.head', el('select', { className: 'pc-select', dataset: { stdDrive: '' } }));
  const bit = pair('bit', 'std.pscrew.head', el('select', { className: 'pc-select', dataset: { stdBit: '' } }));
  drive.label.textContent = words('std.pscrew.drive', 'Drive');
  bit.label.textContent = words('std.pscrew.bit', 'Bit or key');
  const bitLine = el('p', { className: 'pc-muted', dataset: { stdBitLine: '' } });
  const driveName = (d) => ({ none: words('std.pscrew.drive.none', 'None'), hex: words('std.pscrew.drive.hex', 'Hexagon socket'), lobe: words('std.pscrew.drive.lobe', 'Six-lobe'), square: words('std.pscrew.drive.square', 'Square drive'), slot: words('std.pscrew.drive.slot', 'Slot') }[d]);
  kept.drive = kept.drive || {};
  kept.bits = kept.bits || {};
  const fillDrive = () => {
    const h = head.control.value;
    drive.control.replaceChildren(...drivesFor(h).map((d) => el('option', { value: d }, driveName(d))));
    drive.control.value = driveOf(h, kept.drive[h]);
  };
  fillDrive();
  const none = el('p', { className: 'pc-muted', dataset: { stdNoYours: '' } }, t('std.threaded.no_yours'));
  const note = el('p', { className: 'pc-muted', dataset: { stdThHelp: '' } });

  let shown = null;   // the family id the rows are showing
  const labelText = (id, k) => {
    if (id === 'print-nut') return t('std.pnut.' + k);
    const d = drive.control.value;
    if (d === 'slot' && (k === 'sw' || k === 'sd')) return t(k === 'sw' ? 'std.pscrew.slotw' : 'std.pscrew.slotd');
    if (k === 'sw' && d === 'lobe') return words('std.pscrew.lobew', 'Across the lobes');
    if (k === 'sw' && d === 'square') return words('std.pscrew.squarew', 'Square across flats');
    if (k === 'sd' && d !== 'hex') return words('std.pscrew.recessd', 'Recess depth');
    return t('std.pscrew.' + k);
  };
  // a measure typed for one head is not another head's
  const slot = (id, k) => (id === 'print-nut' ? 'nut' : head.control.value) + '.' + k;
  kept.typed = kept.typed || {};
  kept.lengths = kept.lengths || {};

  family.control.addEventListener('change', () => { kept.family = family.control.value; onChange(); });
  head.control.addEventListener('change', () => { kept.head = head.control.value; fillDrive(); onChange(); });
  drive.control.addEventListener('change', () => { kept.drive[head.control.value] = drive.control.value; onChange(); });
  bit.control.addEventListener('change', () => { kept.bits[bitKey()] = { id: bit.control.value, auto: false }; bitLine.hidden = true; onChange(); });
  shape.control.addEventListener('change', () => { kept.shape = shape.control.value; onChange(); });
  length.control.addEventListener('input', () => { if (shown) kept.lengths[shown] = length.control.value; });
  length.control.addEventListener('change', () => onChange());
  threadLength.control.addEventListener('input', () => { kept.threadLength = threadLength.control.value; });
  for (const [k, m] of Object.entries(measures)) m.control.addEventListener('input', () => { if (shown) { kept.typed[slot(shown, k)] = m.control.value; if (k !== 'sw' && k !== 'sd') refresh(); } });

  const typedNumber = (input) => (input.value.trim() === '' ? undefined : Number(input.value));
  /** What the threaded families take, as stdparts.js's options: {} for any other family. */
  function options(id) {
    if (!THREADED_IDS.includes(id)) return {};
    const o = { family: family.control.value };
    if (id === 'print-screw') {
      o.head = head.control.value; o.threadLength = typedNumber(threadLength.control);
      o.drive = drive.control.value; o.play = play() || 0;
      if (!['none', 'slot'].includes(o.drive)) o.bit = bit.control.value || kept.bits[bitKey()]?.id;
    }
    if (id === 'print-nut') o.nutShape = shape.control.value;
    else o.length = typedNumber(length.control) ?? DEFAULT_LENGTH[id];
    for (const k of fieldsOf(id, o)) {
      if (o.bit && o.bit !== 'typed' && (k === 'sw' || k === 'sd')) continue;
      const v = typedNumber(measures[k].control); if (v !== undefined) o[k] = v;
    }
    return o;
  }

  const bitKey = () => head.control.value + '.' + drive.control.value;
  let last = null;   // what show() was last asked
  const refresh = () => { if (last) show(...last); };

  /** 0.16 MW.1577: the list of bits the head has room for, and which one is chosen. The largest to start; a chosen one stays
   *  while it fits, and when it no longer does the largest that fits is taken and a line says so. */
  function showBits(z) {
    const h = head.control.value, d = drive.control.value, on = !!z && !['none', 'slot'].includes(d);
    bit.label.hidden = bit.control.hidden = !on;
    bitLine.hidden = true;
    if (!on) { bit.control.replaceChildren(); return; }
    const values = { d: z.d, ...startValues('print-screw', h, z.d, d) };
    for (const k of ['s', 'k', 'dk', 'hk']) { const v = Number(kept.typed['print-screw.' + h + '.' + k] || NaN); if (v > 0) values[k] = v; }
    const gap = play() || 0, list = fits(h, d, values, gap), largest = list[list.length - 1];
    bit.control.replaceChildren(...list.map((b) => el('option', { value: b.id }, bitLabel(d, b, gap))), el('option', { value: 'typed' }, words('std.pscrew.bit.typed', 'Typed size')));
    const was = kept.bits[bitKey()];
    if (was?.id === 'typed') { bit.control.value = 'typed'; return; }
    const pick = was && !was.auto && list.some((b) => b.id === was.id) ? was.id : largest?.id;
    bit.control.value = pick || 'typed';
    if (!pick) {
      bitLine.textContent = words('std.pscrew.bit.none', 'No bit or key of this drive fits this head: type the size.');
      bitLine.hidden = false;
      return;
    }
    const old = was?.line && was.id === pick ? was.line : was && was.id !== pick && !list.some((b) => b.id === was.id) ? was.id : null;
    if (old && bitOf(d, old)) {
      bitLine.textContent = words('std.pscrew.bit.stepped', '{old} does not fit this head: {new} is chosen, the largest that does.', { old: bitName(d, bitOf(d, old)), new: bitName(d, bitOf(d, pick)) });
      bitLine.hidden = false;
    }
    kept.bits[bitKey()] = { id: pick, auto: !was || was.auto || was.id !== pick, ...(old ? { line: old } : {}) };
  }

  /** Start the rows from a printed screw's kept choices (part.stdPart). */
  function load(sp) {
    if (sp.threads && FAMILIES.includes(sp.threads)) family.control.value = kept.family = sp.threads;
    if (sp.head && HEADS.includes(sp.head)) head.control.value = kept.head = sp.head;
    const h = head.control.value;
    if (sp.drive) kept.drive[h] = sp.drive;
    fillDrive();
    if (sp.bit) kept.bits[bitKey()] = { id: sp.bit, auto: false };
    for (const k of Object.keys(measures)) { delete kept.typed['print-screw.' + h + '.' + k]; if (sp[k] > 0) kept.typed['print-screw.' + h + '.' + k] = String(sp[k]); }
    if (sp.length > 0) kept.lengths['print-screw'] = String(sp.length);
    shown = null;
  }

  /** Show the rows of family `id` (hide all for any other) at thread size `size`; `modeled`: the Modeled thread box is on. */
  function show(id, size, modeled) {
    last = [id, size, modeled];
    const on = THREADED_IDS.includes(id);
    if (shown !== id && on && id !== 'print-nut') length.control.value = kept.lengths[id] ?? String(DEFAULT_LENGTH[id]);
    shown = on ? id : null;
    const set = (row, visible) => { row.label.hidden = row.control.hidden = !visible; };
    set(family, on);
    set(head, id === 'print-screw');
    set(shape, id === 'print-nut');
    const z = on ? threadedThread(size, { family: family.control.value }) : null;
    drive.label.hidden = drive.control.hidden = id !== 'print-screw' || head.control.value === 'slot';
    showBits(id === 'print-screw' ? z : null);
    set(length, on && id !== 'print-nut');
    set(threadLength, id === 'print-screw' && modeled);
    const chosen = !bit.control.hidden && bit.control.value !== 'typed';
    const fields = on ? fieldsOf(id, { head: head.control.value, drive: drive.control.value }).filter((k) => !(chosen && (k === 'sw' || k === 'sd'))) : [];
    const start = z ? startValues(id, head.control.value, z.d, drive.control.value) : {};
    for (const [k, m] of Object.entries(measures)) {
      const visible = fields.includes(k);
      set(m, visible);
      if (!visible) { m.control.value = ''; continue; }
      m.label.textContent = labelText(id, k);
      m.control.value = kept.typed[slot(id, k)] ?? '';
      m.control.placeholder = start[k] === undefined ? '' : String(+start[k].toFixed(2));
    }
    none.hidden = !(on && family.control.value === 'yours' && !z);
    note.hidden = !on;
    note.textContent = on ? t(id === 'thread-rod' ? 'std.rod.note' : id === 'print-screw' ? 'std.pscrew.note' : 'std.pnut.note') : '';
    if (on && id === 'print-screw' && chosen) note.textContent = words('std.pscrew.note_bit', 'Head sizes are our own starting values, not a standard\'s. The recess is the nominal size of the bit or key plus the Print clearance of the part you have open ({gap} mm) on each side: try it with your tool. The length is measured from under the head.', { gap: String(+(play() || 0).toFixed(3)) })
      + (drive.control.value === 'lobe' ? ' ' + words('std.pscrew.note_lobe', 'The six-lobe outline is our own, drawn from the nominal size.') : '');
  }

  const rows = [family, head, shape, drive, bit, length, threadLength, ...Object.values(measures)];
  return { nodes: [...rows.flatMap((r) => [r.label, r.control]), bitLine, none, note], show, options, load };
}

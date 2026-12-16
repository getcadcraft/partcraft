/* SPDX-License-Identifier: Apache-2.0 */
/**
 * points-table-ui.js — Features › More › Points from a table (0.15 MW.738): paste x, y, z rows, see how many points they
 * make and which rows cannot be read, choose what they are measured from (the origin, a base or reference plane, or the flat
 * face picked before the dialog was opened) and make them as ordinary reference points in one undo step. The table reading
 * is refgeom.js pointsFromRows.
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import * as V from './vec.js';
import * as P from './part.js';
import * as PU from './part-units.js';
import { parseDelimited } from './draftkit/tables.js';
import { pointsFromRows, inFrame, MAX_TABLE_POINTS } from './refgeom.js';

const MAX_FEATURES = 2000;   // a part file holds no more (part.js)

/** h: { ST, root, status, commit, planeFrame(ref), faceWords(name), back() (focus the view), exitSketch() }. */
export function mountPointsTable(h) {
  function open() {
    const { ST } = h;
    if (ST.mode === 'sketch') h.exitSketch();
    const part = ST.part, pick = ST.pick;
    const choices = [['origin', t('app.points_table.from_origin'), null]];
    if (pick?.kind === 'face' && pick.flat && pick.ref) {
      const frame = h.planeFrame(pick.ref);
      if (frame) choices.push(['face', t('app.points_table.from_face'), frame]);
    }
    for (const k of ['front', 'top', 'right']) choices.push(['base:' + k, V.PLANE_NAMES[k], V.BASE_PLANES[k]]);
    for (const f of part.features.slice(0, P.builtCount(part))) {
      const g = f.type === 'plane' ? ST.regen?.refGeom?.get(f.id) : null;
      if (g?.kind === 'plane') choices.push(['ref:' + f.id, f.name, g.frame]);
    }
    const room = Math.max(0, Math.min(MAX_TABLE_POINTS, MAX_FEATURES - part.features.length));

    const paste = el('textarea', { className: 'pc-input', id: 'pc-pt-paste', rows: 10, spellcheck: false, style: 'width:100%;font-family:var(--bs-font-monospace,monospace)', placeholder: 'x, y, z\n0, 0, 0\n10, 5, 0', dataset: { pointsPaste: '1' } });
    const from = el('select', { className: 'pc-input', id: 'pc-pt-from', dataset: { pointsFrom: '1' } }, ...choices.map(([v, label]) => el('option', { value: v }, label)));
    if (choices[1]?.[0] === 'face') from.value = 'face';
    const info = el('p', { className: 'pc-note', dataset: { pointsInfo: '1' }, 'aria-live': 'polite' });
    const badLine = el('p', { className: 'pc-msg is-error', dataset: { pointsBad: '1' }, hidden: true });
    const where = el('p', { className: 'pc-note' });
    const make = el('button', { type: 'button', className: 'pc-btn btn-plot is-primary', dataset: { pointsMake: '1' } }, t('app.points_table.make'));
    const cancel = el('button', { type: 'button', className: 'pc-btn btn-line', dataset: { pointsCancel: '1' } }, t('app.points_table.cancel'));

    let got = { points: [], bad: [] };
    const read = () => {
      const { rows, delimiter } = parseDelimited(paste.value);
      got = pointsFromRows(rows, { max: room, num: (c) => { const r = PU.read(delimiter === ',' ? c : c.replace(',', '.'), 'length'); return r.ok ? r.value : NaN; } });
      const lines = [t('app.points_table.count', { n: got.points.length })];
      if (got.header) lines.push(t('app.points_table.header'));
      if (got.over) lines.push(t('app.points_table.over', { max: room, n: got.over }));
      info.textContent = lines.join(' ');
      badLine.hidden = !got.bad.length;
      badLine.textContent = got.bad.length ? t('app.points_table.bad', { rows: got.bad.slice(0, 20).join(', ') + (got.bad.length > 20 ? ', …' : ''), n: got.bad.length }) : '';
      where.textContent = t(from.value === 'origin' ? 'app.points_table.note_origin' : 'app.points_table.note_plane');
      make.disabled = !got.points.length;
    };
    paste.addEventListener('input', read);
    from.addEventListener('change', read);

    const dlg = el('dialog', { className: 'pc-dialog', 'aria-labelledby': 'pc-pt-h', dataset: { pointsTable: '1' } },
      el('div', { className: 'pc-dialog-head' }, el('h2', { className: 'pc-h', id: 'pc-pt-h' }, t('app.points_table.title'))),
      el('div', { className: 'pc-dialog-text' },
        el('label', { htmlFor: 'pc-pt-paste' }, t('app.points_table.paste', { max: MAX_TABLE_POINTS })), paste,
        el('label', { className: 'pc-mesh-row' }, el('span', {}, t('app.points_table.from')), from),
        where, info, badLine),
      el('div', { className: 'pc-dialog-foot' }, cancel, make));
    let done = false;
    cancel.addEventListener('click', () => dlg.close());
    make.addEventListener('click', () => {
      read();
      const n = got.points.length;
      if (!n) return;
      const frame = choices.find((c) => c[0] === from.value)?.[2] || null;
      const points = got.points.map((q) => inFrame(frame, q.p));
      done = true;
      dlg.close();
      h.commit(t('app.points_table.undo', { n }), () => { for (const p of points) P.addFeature(ST.part, 'point', { mode: 'xyz', p }); });
      h.status(t('app.points_table.made', { n }));
    });
    dlg.addEventListener('close', () => { dlg.remove(); h.back(); if (!done) h.status(''); });
    h.root.append(dlg);
    read();
    dlg.showModal();
    paste.focus();
  }
  return { open };
}

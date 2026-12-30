/* SPDX-License-Identifier: Apache-2.0 */
/**
 * print-choice-ui.js — 0.14 MW.369: "Printer and material" in Check for 3D printing: the printer, nozzle and material this part is meant
 * for (kept in the part file as copies), a body's own material, the bed line naming the printer, weight and cost per material.
 * The lists are print-lists.js's (Settings › Printers and print materials).
 *   choiceBox(ctx) → { box, refresh() }
 *   ctx = { el, lists(), kept(), size [x, y, z] | null, bodies(): [{ id, name, volume }], volume (mm³), set(next | null, label), setNozzle(mm), partNozzle() }
 */
import * as L from './print-lists.js';
import { t, locale } from './i18n.js';

const nf = (v, d = 1) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString(locale() === 'en-XA' ? 'en' : locale());

export function choiceBox(ctx) {
  const { el } = ctx;
  const box = el('div', { className: 'pc-print-choice', dataset: { printChoice: '' } });
  const opt = (v, l, sel) => el('option', { value: v, selected: !!sel }, l);

  /** The line about the bed: names the printer. */
  const bedLine = (kept) => {
    if (!kept?.printer) return el('p', { className: 'pc-muted', dataset: { choiceBed: 'none' } }, t('pcc.bed.none'));
    const p = kept.printer, bed = p.shape === 'round' ? t('pcc.bed.round', { d: nf(p.bed[0]), z: nf(p.bed[2]) }) : t('pcc.bed.rect', { x: nf(p.bed[0]), y: nf(p.bed[1]), z: nf(p.bed[2]) });
    if (!ctx.size) return el('p', { className: 'pc-muted', dataset: { choiceBed: 'unknown' } }, t('pcc.bed.line', { printer: p.name, bed }));
    const fits = L.fitsBed(ctx.size, p), s = { printer: p.name, bed, x: nf(ctx.size[0]), y: nf(ctx.size[1]), z: nf(ctx.size[2]) };
    return el('p', { dataset: { choiceBed: fits ? 'fits' : 'toobig' }, role: 'status' }, t(fits ? 'pcc.bed.fits' : 'pcc.bed.toobig', s));
  };

  const refresh = () => {
    const lists = ctx.lists(), kept = ctx.kept(), state = L.choiceState(lists, kept);
    const pSel = el('select', { className: 'pc-select', dataset: { choicePrinter: '' } }, opt('', t('pcc.none'), !kept?.printer),
      ...lists.printers.map((p) => opt(p.name, p.name, kept?.printer && p.name.toLowerCase() === kept.printer.name.toLowerCase())),
      ...(kept?.printer && state.printer === 'missing' ? [opt(kept.printer.name, t('pcc.kept_only', { name: kept.printer.name }), true)] : []));
    const nozzles = kept?.printer?.nozzles || [];
    const nSel = el('select', { className: 'pc-select', dataset: { choiceNozzle: '' }, disabled: !nozzles.length }, ...nozzles.map((n) => opt(String(n), t('pcc.nozzle_mm', { mm: n }), n === L.choiceNozzle(kept))));
    const mSel = el('select', { className: 'pc-select', dataset: { choiceMaterial: '' } }, opt('', t('pcc.none'), !kept?.material),
      ...lists.materials.map((m) => opt(m.name, m.name, kept?.material && m.name.toLowerCase() === kept.material.name.toLowerCase())),
      ...(kept?.material && state.material === 'missing' ? [opt(kept.material.name, t('pcc.kept_only', { name: kept.material.name }), true)] : []));
    const pick = (printer, nozzle, material, label, bodies) => {
      const fresh = L.keepChoice(lists, { printer, nozzle, material });
      // a printer or material that is only in the part (not in the list) stays as the part keeps it
      if (printer && !fresh.printer && kept?.printer?.name.toLowerCase() === printer.toLowerCase()) { fresh.printer = kept.printer; fresh.nozzle = nozzle ? Number(nozzle) : kept.nozzle; }
      if (material && !fresh.material && kept?.material?.name.toLowerCase() === material.toLowerCase()) fresh.material = kept.material;
      const b = bodies ?? kept?.bodies;
      if (b && Object.keys(b).length) fresh.bodies = b;
      if (kept?.settings) fresh.settings = kept.settings;   // MW.788: the named print settings stay
      if (kept?.more) fresh.more = kept.more;   // MW.1359: and the lines of the person's own
      if (kept?.extras) fresh.extras = kept.extras;   // MW.1640: the stronger regions, and the record of a lighter print
      if (kept?.light) fresh.light = kept.light;
      if (kept?.study) fresh.study = kept.study;   // MW.1800
      ctx.set(Object.keys(fresh).length ? fresh : null, label);
      if (fresh.nozzle && fresh.nozzle !== ctx.partNozzle()) ctx.setNozzle(fresh.nozzle);   // the part's nozzle width follows (Parameters stops snap, one step)
      refresh();
    };
    pSel.addEventListener('change', () => pick(pSel.value, '', mSel.value, t('pcc.undo')));
    nSel.addEventListener('change', () => pick(pSel.value, nSel.value ? Number(nSel.value) : '', mSel.value, t('pcc.undo')));
    mSel.addEventListener('change', () => pick(pSel.value, nSel.value ? Number(nSel.value) : '', mSel.value, t('pcc.undo')));
    const field = (label, c) => el('label', { className: 'pc-field' }, el('span', {}, label), c);

    // the line when the stored values differ from the list of the same name, or the list has no such entry
    const lines = [];
    const note = (what, st, name, key) => {
      if (st === 'differs') {
        const up = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { choiceUpdate: key } }, t('pcc.update'));
        up.addEventListener('click', () => { ctx.set(L.updateChoice(lists, ctx.kept()), t('pcc.undo')); refresh(); });
        lines.push(el('p', { className: 'pc-muted', dataset: { choiceState: key + ':differs' } }, t('pcc.differs', { what, name }), ' ', up));
      } else if (st === 'missing') lines.push(el('p', { className: 'pc-muted', dataset: { choiceState: key + ':missing' } }, t('pcc.missing', { what, name })));
    };
    if (kept?.printer) note(t('pcc.what.printer'), state.printer, kept.printer.name, 'printer');
    if (kept?.material) note(t('pcc.what.material'), state.material, kept.material.name, 'material');
    if (kept?.nozzle && ctx.partNozzle() !== kept.nozzle) lines.push(el('p', { className: 'pc-muted', dataset: { choiceState: 'nozzle:differs' } }, t('pcc.nozzle_differs', { kept: kept.nozzle, part: ctx.partNozzle() })));

    // a body's own material
    const bodies = ctx.bodies();
    let bodyRows = null;
    if (bodies.length > 1) {
      bodyRows = el('div', { dataset: { choiceBodies: String(bodies.length) } }, el('h4', { className: 'pc-h' }, t('pcc.bodies')),
        ...bodies.map((b) => {
          const own = L.bodyOwnMaterial(kept, b.id);
          const sel = el('select', { className: 'pc-select', dataset: { choiceBody: b.id } }, opt('', t('pcc.body.same'), !own),
            ...lists.materials.map((m) => opt(m.name, m.name, own && m.name.toLowerCase() === own.name.toLowerCase())),
            ...(own && !lists.materials.some((m) => m.name.toLowerCase() === own.name.toLowerCase()) ? [opt(own.name, t('pcc.kept_only', { name: own.name }), true)] : []));
          sel.addEventListener('change', () => {
            const cur = { ...(ctx.kept()?.bodies || {}) };
            if (!sel.value) delete cur[b.id];
            else { const m = lists.materials.find((x) => x.name.toLowerCase() === sel.value.toLowerCase()) || own; if (m) cur[b.id] = { ...m }; }
            pick(pSel.value, nSel.value ? Number(nSel.value) : '', mSel.value, t('pcc.undo.body'), cur);
          });
          return field(b.name, sel);
        }));
    }

    // weight and cost per material
    const rows = L.weights(bodies, kept, ctx.volume);
    const table = rows.length && rows.some((r) => r.material) ? el('table', { className: 'pc-table', dataset: { choiceWeights: String(rows.length) } },
      el('thead', {}, el('tr', {}, ...['pcc.col.material', 'pcc.col.volume', 'pcc.col.weight', 'pcc.col.cost'].map((k) => el('th', {}, t(k))))),
      el('tbody', {}, ...rows.map((r) => el('tr', { dataset: { choiceRow: r.material ? r.material.name : '' } },
        el('td', {}, r.material ? r.material.name : t('pcc.none')), el('td', {}, nf(r.volume / 1000) + ' cm³'),
        el('td', {}, r.grams === null ? '–' : nf(r.grams) + ' g'), el('td', {}, r.cost === null ? '–' : nf(r.cost, 2)))))) : null;

    box.replaceChildren(el('h3', { className: 'pc-h' }, t('pcc.h')),
      field(t('pcc.printer'), pSel), field(t('pcc.nozzle'), nSel), field(t('pcc.material'), mSel),
      ...(lists.printers.length || lists.materials.length ? [] : [el('p', { className: 'pc-muted' }, t('pcc.empty_lists'))]),
      ...lines, bedLine(kept), ...(bodyRows ? [bodyRows] : []), ...(table ? [table, el('p', { className: 'pc-muted' }, t('pcc.weight_how'))] : []));
  };
  refresh();
  return { box, refresh };
}

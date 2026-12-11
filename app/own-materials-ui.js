/* SPDX-License-Identifier: Apache-2.0 */
/**
 * own-materials-ui.js — "My materials": the list of a person's own material cards, the card editor, Import and Export.
 * The model, checks and files are own-materials.js; the list is kept in this browser (localStorage), never on the server.
 * openMyMaterials({ root, download, onSaved(card, wasName), status }) → resolves when the dialog is closed.
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { MATERIALS } from './materials.js';
import * as OM from './own-materials.js';
import * as SG from './steel-grades.js';   // FX.1032

const NUM_ROWS = [['density', 'kg/m³'], ['E', 'MPa'], ['E2', 'MPa'], ['nu', ''], ['yield', 'MPa'], ['tensile', 'MPa'], ['k', 'W/(m·K)'], ['cp', 'J/(kg·K)'], ['alpha', '1/K']];

/** The graph of a card's curve: strain % across, stress MPa up. */
export function drawCurve(canvas, curve) {
  const g = canvas.getContext('2d'); if (!g) return;
  const W = canvas.width, H = canvas.height, pad = 28;
  g.clearRect(0, 0, W, H);
  g.strokeStyle = '#888'; g.fillStyle = '#888'; g.lineWidth = 1; g.font = '10px sans-serif';
  g.beginPath(); g.moveTo(pad, 6); g.lineTo(pad, H - pad); g.lineTo(W - 6, H - pad); g.stroke();
  if (!curve || curve.length < 2) return;
  const sx = Math.max(...curve.map((p) => p[0])) || 1, sy = Math.max(...curve.map((p) => p[1])) || 1;
  const X = (v) => pad + (v / sx) * (W - pad - 8), Y = (v) => H - pad - (v / sy) * (H - pad - 10);
  g.fillText('%', W - 14, H - pad + 12); g.fillText('MPa', 2, 12);
  g.fillText(String(Number(sx.toPrecision(3))), W - 40, H - pad + 12); g.fillText(String(Number(sy.toPrecision(3))), 2, 24);
  g.strokeStyle = '#2a6fdb'; g.lineWidth = 2; g.beginPath();
  curve.forEach(([s, y], i) => (i ? g.lineTo(X(s), Y(y)) : g.moveTo(X(s), Y(y))));
  g.stroke();
}

export function openMyMaterials({ root = document.body, download, onSaved = () => {}, status = () => {} } = {}) {
  return new Promise((done) => {
    let cards = OM.loadCards(), cur = null, was = null;   // cur: the card in the form ({} for a new one); was: its name in the list
    const dlg = el('dialog', { className: 'pc-dialog pc-dialog-wide', 'aria-labelledby': 'pc-mym-h', dataset: { myMaterials: '1' } });
    const msg = el('p', { className: 'pc-note', role: 'status', 'aria-live': 'polite', dataset: { mymMsg: '1' } });
    const list = el('ul', { className: 'pc-list', dataset: { mymList: '1' } });
    const form = el('div', { className: 'pc-props', dataset: { mymForm: '1' } });
    const say = (s, bad = false) => { msg.textContent = s; msg.style.color = bad ? '#b00020' : ''; };
    const inp = (name, attrs = {}) => { const i = el('input', { type: 'text', className: 'pc-input', dataset: { mym: name }, ...attrs }); return i; };
    const F = {};   // the form's inputs
    const row = (label, ...cs) => el('div', { className: 'pc-mym-row' }, el('label', { className: 'k' }, label), ...cs);

    function fill(c) {
      cur = c; form.replaceChildren();
      if (!c) { form.append(el('p', { className: 'pc-note' }, t('mat.own.pick'))); return; }
      F.name = inp('name', { value: c.name || '', maxLength: 60 });
      form.append(row(t('mat.own.f.name'), F.name));
      for (const [k, unit] of NUM_ROWS) {
        F[k] = inp(k, { value: c[k] === undefined ? '' : String(c[k]) });
        F['src_' + k] = inp('src_' + k, { value: c.src?.[k] || '', placeholder: t('mat.own.source'), 'aria-label': t('mat.own.source_for', { what: t('mat.own.f.' + k.toLowerCase()) }), maxLength: 300 });
        F['src_' + k].classList.add('pc-mym-src');
        const r = row(t('mat.own.f.' + k.toLowerCase()) + (unit ? ' (' + unit + ')' : ''), F[k], F['src_' + k]);
        r.dataset.mymRow = k; form.append(r);
        if (k === 'E') {
          F.two = el('input', { type: 'checkbox', checked: c.E2 !== undefined, dataset: { mym: 'two' } });
          F.use = el('select', { className: 'pc-select', dataset: { mym: 'use' } }, el('option', { value: 'along' }, t('mat.own.dir.along')), el('option', { value: 'across' }, t('mat.own.dir.across')));
          F.use.value = c.use === 'across' ? 'across' : 'along';
          form.append(el('div', { className: 'pc-mym-row' }, el('label', { className: 'k' }, t('mat.own.two')), F.two, el('label', { className: 'k' }, t('mat.own.use')), F.use));
        }
      }
      const toggle = () => { for (const k of ['E2']) form.querySelector(`[data-mym-row="${k}"]`).hidden = !F.two.checked; F.use.disabled = !F.two.checked; };
      F.two.addEventListener('change', toggle); toggle();
      F.curve = el('textarea', { className: 'pc-input', rows: 6, dataset: { mym: 'curve' }, placeholder: t('mat.own.curve.hint') }); F.curve.value = OM.curveText(c.curve);
      F.src_curve = inp('src_curve', { value: c.src?.curve || '', placeholder: t('mat.own.source'), 'aria-label': t('mat.own.source_for', { what: t('mat.own.f.curve') }), maxLength: 300 });
      const cv = el('canvas', { width: 360, height: 160, dataset: { mymGraph: '1' }, 'aria-label': t('mat.own.graph') });
      const redraw = () => { try { drawCurve(cv, OM.parseCurve(F.curve.value)); cv.dataset.points = String(OM.parseCurve(F.curve.value).length); } catch { drawCurve(cv, null); cv.dataset.points = '0'; } };
      F.curve.addEventListener('input', redraw); redraw();
      form.append(el('p', { className: 'pc-props-sub' }, t('mat.own.curve.title')), el('p', { className: 'pc-note' }, t('mat.own.curve.note')), F.curve, row(t('mat.own.source'), F.src_curve), cv);
    }
    const val = (k) => { const s = F[k].value.trim().replace(',', '.'); return s === '' ? undefined : Number(s); };
    function fromForm() {
      const c = { name: F.name.value, src: {} };
      for (const [k] of NUM_ROWS) { if (k === 'E2' && !F.two.checked) continue; const v = val(k); if (v !== undefined) c[k] = v; else if (['density', 'E', 'nu', 'yield'].includes(k)) c[k] = NaN; }
      if (F.two.checked) c.use = F.use.value;
      for (const [k] of NUM_ROWS) { const s = F['src_' + k].value.trim(); if (s && (k !== 'E2' || F.two.checked)) c.src[k] = s; }
      if (F.src_curve.value.trim()) c.src.curve = F.src_curve.value.trim();
      if (F.curve.value.trim()) c.curve = OM.parseCurve(F.curve.value);
      return OM.readCard(c);
    }

    function paint() {
      list.replaceChildren(...(cards.length ? cards.map((c, i) => el('li', {}, el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc' + (c.name === was ? ' is-primary' : ''), dataset: { mymCard: c.name }, onclick: () => { was = c.name; fill(JSON.parse(JSON.stringify(c))); say(''); paint(); } }, c.name)))
        : [el('li', { className: 'pc-note' }, t('mat.own.none'))]));
    }
    const btn = (label, fn, data, cls = 'pc-btn btn-line btn-xs-cc') => el('button', { type: 'button', className: cls, dataset: data, onclick: fn }, label);

    const copySel = el('select', { className: 'pc-select', dataset: { mymCopy: '1' }, 'aria-label': t('mat.own.copy') }, ...MATERIALS.map((m) => el('option', { value: m.id }, m.name)));
    const packSel = el('select', { className: 'pc-select', dataset: { mymPack: '1' }, 'aria-label': t('mat.own.grades.label') }, ...SG.PACKS.map((p) => el('option', { value: p.id }, p.title)));
    function addGrades() {
      const r = SG.addPack(cards, SG.packById(packSel.value), OM.readCard, OM.sameName);
      cards = r.cards; OM.saveCards(cards); paint();
      say(t('mat.own.grades.added', { n: r.added, kept: r.kept }) + ' ' + t('mat.own.grades.check'));
    }
    const fileIn = el('input', { type: 'file', accept: '.json,.csv,application/json,text/csv', hidden: true, dataset: { mymFile: '1' } });

    async function save() {
      let c;
      try { c = fromForm(); } catch (e) { say(e.message, true); return; }
      const clash = cards.find((x) => OM.sameName(x.name, c.name) && !(was && OM.sameName(x.name, was)));
      if (clash) { say(t('mat.own.name_taken', { name: c.name }), true); return; }
      const old = was; cards = OM.putCard(cards, c, was);
      if (!OM.saveCards(cards)) { say(t('mat.own.not_kept'), true); }
      was = c.name; fill(c); paint();
      if (OM.saveCards(cards)) say(t('mat.own.saved', { name: c.name }));
      await onSaved(c, old);
    }
    function remove() {
      if (!was) return;
      cards = cards.filter((c) => !OM.sameName(c.name, was)); OM.saveCards(cards); say(t('mat.own.deleted', { name: was })); was = null; fill(null); paint();
    }
    function fresh(c) { was = null; fill(c); say(''); paint(); }
    async function importText(text) {
      let r;
      try { r = OM.readFile(text); } catch (e) { say(e.message, true); return; }
      const lines = r.refused.map((x) => t('mat.own.refused', { name: x.name, why: x.why }));
      let added = 0, replaced = 0, kept = 0;
      for (const c of r.cards) {
        const has = cards.some((x) => OM.sameName(x.name, c.name));
        if (has && !window.confirm(t('mat.own.replace_q', { name: c.name }))) { kept++; continue; }
        cards = OM.putCard(cards, c); if (has) replaced++; else added++;
      }
      OM.saveCards(cards); paint();
      say([t('mat.own.imported', { added, replaced, kept, refused: r.refused.length }), ...lines].join('\n'), r.refused.length > 0);
      msg.style.whiteSpace = 'pre-wrap';
      if (r.cards.length && was) { const c = cards.find((x) => OM.sameName(x.name, was)); if (c) fill(JSON.parse(JSON.stringify(c))); }
    }
    fileIn.addEventListener('change', async () => { const f = fileIn.files[0]; fileIn.value = ''; if (f) importText(await f.text()); });
    const exportCards = (kind, all) => {
      const pick = all ? cards : cards.filter((c) => was && OM.sameName(c.name, was));
      if (!pick.length) { say(t('mat.own.nothing'), true); return; }
      if (kind === 'json') download(OM.toJson(pick), 'my-materials.json', 'application/json');
      else { download(OM.toCsv(pick), 'my-materials.csv', 'text/csv'); say(t('mat.own.csv_no_curve')); }
    };

    const close = () => dlg.close();
    dlg.append(
      el('div', { className: 'pc-dialog-head' }, el('h2', { className: 'pc-h', id: 'pc-mym-h' }, t('mat.own.title'))),
      el('div', { className: 'pc-dialog-text' },
        el('p', { className: 'pc-note' }, t('mat.own.intro')),
        el('div', { className: 'pc-actions' }, btn(t('mat.own.new'), () => fresh({ name: '', density: 1000, E: 1000, nu: 0.3, yield: 10 }), { mymNew: '1' }), copySel,
          btn(t('mat.own.copy'), () => { const m = MATERIALS.find((x) => x.id === copySel.value); fresh({ name: m.name, density: m.density, E: m.E, nu: m.nu, yield: m.yield, k: m.k, cp: m.cp, alpha: m.alpha }); }, { mymCopyBtn: '1' }),
          btn(t('mat.own.delete'), remove, { mymDelete: '1' }), btn(t('mat.own.import'), () => fileIn.click(), { mymImport: '1' }),
          btn(t('mat.own.export_json'), () => exportCards('json', false), { mymExportJson: '1' }), btn(t('mat.own.export_csv'), () => exportCards('csv', false), { mymExportCsv: '1' }),
          btn(t('mat.own.export_all'), () => exportCards('json', true), { mymExportAll: '1' }), fileIn),
        // FX.1032: structural steel grade packs are opt-in: nothing is added until a pack is chosen here
        el('div', { className: 'pc-actions', dataset: { mymGrades: '1' } }, el('span', { className: 'pc-note' }, t('mat.own.grades.label')), packSel, btn(t('mat.own.grades.add'), addGrades, { mymGradesAdd: '1' })),
        el('div', { className: 'pc-mym-cols', style: 'display:grid;grid-template-columns:12rem 1fr;gap:12px;max-height:60vh;overflow:auto' }, list, form), msg),
      el('div', { className: 'pc-dialog-foot' }, btn(t('mat.own.save'), save, { mymSave: '1' }, 'pc-btn btn-plot btn-xs-cc is-primary'), btn(t('app.btn.done'), close, { mymClose: '1' })));
    dlg.addEventListener('close', () => { dlg.remove(); done(cards); });
    root.append(dlg); fill(null); paint(); dlg.showModal();
  });
}

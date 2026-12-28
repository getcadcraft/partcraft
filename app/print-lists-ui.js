/* SPDX-License-Identifier: Apache-2.0 */
/**
 * print-lists-ui.js — 0.14 MW.369: Settings › PartCraft › Printers and print materials (the fieldset is in settings.inc, the
 * lists and their rules are print-lists.js). Printers: add from the starter list, add or change by hand, remove. Materials: the same.
 * Both lists save to and read from one file of our own (.printers.json).
 *   mountPrintLists({ dlg, t, storage, status, download(bytes, name, type), getBed(), setBed(bed) }) → { sync(), bedChanged(bed), lists() }
 * The one bed typed under "3D printer" is the first printer, "My printer": typing there changes that entry, and a bed that is already set
 * becomes it the first time the lists open. Removing an entry never changes a part that kept it (the part holds its own copy).
 */
import * as L from './print-lists.js';
import { listParts, says } from './decimal-comma.js';   // MW.1746

const FLEX = 'display:flex;flex-wrap:wrap;align-items:center;gap:.4rem';
const num = (s) => (String(s).trim() === '' ? NaN : Number(s));

export function mountPrintLists({ dlg, t, storage, status, download, getBed, setBed }) {
  const box = dlg?.querySelector('[data-pc-printlists]');
  if (!box) return { sync() {}, bedChanged() {}, lists: () => ({ printers: [], materials: [] }) };
  let lists = { printers: [], materials: [] }, starter = null;
  const say = (text) => { msg.textContent = text; if (text) status?.(text); };
  const mk = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (k === 'dataset') Object.assign(n.dataset, v); else if (k in n && k !== 'list') n[k] = v; else n.setAttribute(k, v); }
    n.append(...kids.filter((x) => x !== null && x !== undefined));
    return n;
  };
  const btn = (label, data, fn, extra = '') => { const b = mk('button', { type: 'button', className: 'btn-line btn-sm-cc ' + extra, style: 'width:auto;flex:none', dataset: data }, label); b.addEventListener('click', fn); return b; };
  const field = (label, input) => mk('label', { style: FLEX }, label, input);
  const input = (type, name, w, extra = {}) => mk('input', { type, className: 'field-cc', style: w ? `width:${w}` : '', dataset: { plField: name }, autocomplete: 'off', ...extra });
  const opt = (v, l) => mk('option', { value: v }, l);

  const keep = (next, words) => {
    lists = L.cleanLists(next);
    const ok = L.saveLists(lists, storage);
    draw();
    say(ok ? words : t('pl.not_kept'));
  };
  const mm = (v) => String(+Number(v).toFixed(2));

  // ---- printers
  const pList = mk('ul', { style: 'list-style:none;margin:0;padding:0', dataset: { plPrinters: '' } });
  const starterSel = mk('select', { className: 'field-cc', dataset: { plStarter: '' } });
  const addStarter = btn(t('pl.add_starter'), { plAddStarter: '' }, () => {
    const e = starter?.printers?.[Number(starterSel.value)];
    const next = e && L.addEntry(lists.printers, e);
    if (!e) return;
    if (!next) { say(t('pl.exists', { name: e.name })); return; }
    keep({ ...lists, printers: next }, t('pl.added', { name: e.name }));
  });
  const f = { name: input('text', 'name', '11rem', { maxLength: 60 }), x: input('number', 'x', '5rem', { min: 10, max: 5000, step: 1 }), y: input('number', 'y', '5rem', { min: 10, max: 5000, step: 1 }), z: input('number', 'z', '5rem', { min: 10, max: 5000, step: 1 }),
    shape: mk('select', { className: 'field-cc', dataset: { plField: 'shape' } }, opt('rect', t('pl.shape.rect')), opt('round', t('pl.shape.round'))),
    origin: mk('select', { className: 'field-cc', dataset: { plField: 'origin' } }, opt('frontleft', t('pl.origin.frontleft')), opt('centre', t('pl.origin.centre'))),
    kind: mk('select', { className: 'field-cc', dataset: { plField: 'kind' } }, opt('filament', t('pl.kind.filament')), opt('resin', t('pl.kind.resin'))),
    nozzles: input('text', 'nozzles', '8rem', { placeholder: '0.4, 0.6' }), nozzle: input('number', 'nozzle', '4.5rem', { min: 0.1, max: 2, step: 0.05 }), suffix: input('text', 'suffix', '8rem', { maxLength: 60 }) };
  const saveHand = btn(t('pl.add_hand'), { plAddHand: '' }, () => {
    const nozzles = listParts(f.nozzles.value, /[;,\s]+/).filter(Boolean).map(Number);   // MW.1746
    const e = { name: f.name.value, bed: [num(f.x.value), num(f.y.value), num(f.z.value)], shape: f.shape.value, origin: f.origin.value, nozzles: nozzles.length ? nozzles : [0.4], kind: f.kind.value, suffix: f.suffix.value };
    if (num(f.nozzle.value) > 0) e.nozzle = num(f.nozzle.value);
    const clean = L.cleanPrinter(e);
    if (!clean) { say(t('pl.printer_bad')); return; }
    const had = lists.printers.some((x) => x.name.toLowerCase() === clean.name.toLowerCase());
    const next = had ? L.changeEntry(lists.printers, clean) : L.addEntry(lists.printers, clean);
    if (!next) { say(t('pl.list_full', { n: L.MAX })); return; }
    if (clean.name === L.MY_PRINTER) setBed?.(clean.bed);
    keep({ ...lists, printers: next }, t(had ? 'pl.changed' : 'pl.added', { name: clean.name }));
  });
  const edit = (p) => {
    f.name.value = p.name; [f.x.value, f.y.value, f.z.value] = p.bed.map(String); f.shape.value = p.shape; f.origin.value = p.origin; f.kind.value = p.kind;
    f.nozzles.value = p.nozzles.join(', '); f.nozzle.value = p.nozzle === undefined ? '' : String(p.nozzle); f.suffix.value = p.suffix || '';
    f.name.focus();
  };
  // ---- materials
  const mList = mk('ul', { style: 'list-style:none;margin:0;padding:0', dataset: { plMaterials: '' } });
  const mStarterSel = mk('select', { className: 'field-cc', dataset: { plMStarter: '' } });
  const addMStarter = btn(t('pl.add_starter'), { plAddMStarter: '' }, () => {
    const e = starter?.materials?.[Number(mStarterSel.value)];
    if (!e) return;
    const next = L.addEntry(lists.materials, e, 'materials');
    if (!next) { say(t('pl.exists', { name: e.name })); return; }
    keep({ ...lists, materials: next }, t('pl.added', { name: e.name }));
  });
  const g = { name: input('text', 'mname', '9rem', { maxLength: 60 }), kind: mk('select', { className: 'field-cc', dataset: { plField: 'mkind' } }, ...L.KINDS.map((k) => opt(k, k))),
    density: input('number', 'density', '5.5rem', { min: 100, max: 30000, step: 1 }), price: input('number', 'price', '5rem', { min: 0, step: 0.5 }),
    shrink: input('number', 'shrink', '4.5rem', { min: 0, max: 20, step: 0.1 }), wall: input('number', 'wall', '4.5rem', { min: 0.1, max: 10, step: 0.1 }),
    prusa: input('text', 'mpreset-prusa', '12rem', { maxLength: 60 }), orca: input('text', 'mpreset-orca', '12rem', { maxLength: 60 }) };   // MW.1359: the material's preset name in each slicer
  const saveMHand = btn(t('pl.add_hand'), { plAddMHand: '' }, () => {
    const e = { name: g.name.value, kind: g.kind.value, density: num(g.density.value), price: Math.max(0, num(g.price.value) || 0), shrink: Math.max(0, num(g.shrink.value) || 0), wall: num(g.wall.value) || 0.8, preset: { prusa: g.prusa.value, orca: g.orca.value } };
    const clean = L.cleanMaterial(e);
    if (!clean) { say(t('pl.material_bad')); return; }
    const had = lists.materials.some((x) => x.name.toLowerCase() === clean.name.toLowerCase());
    const next = had ? L.changeEntry(lists.materials, clean, 'materials') : L.addEntry(lists.materials, clean, 'materials');
    if (!next) { say(t('pl.list_full', { n: L.MAX })); return; }
    keep({ ...lists, materials: next }, t(had ? 'pl.changed' : 'pl.added', { name: clean.name }));
  });
  const editM = (m) => { g.name.value = m.name; g.kind.value = m.kind; g.density.value = String(m.density); g.price.value = String(m.price); g.shrink.value = String(m.shrink); g.wall.value = String(m.wall); g.prusa.value = m.preset?.prusa || ''; g.orca.value = m.preset?.orca || ''; g.name.focus(); };

  // ---- file
  const fileIn = mk('input', { type: 'file', accept: '.json,application/json', hidden: true, dataset: { plFile: '' } });
  fileIn.addEventListener('change', async () => {
    const file = fileIn.files[0];
    fileIn.value = '';
    if (!file) return;
    try {
      if (file.size > 400000) throw new Error('bad');
      const r = L.readListsFile(await file.text(), lists);
      keep(r.lists, t('pl.read_done', { n: r.n }));
    } catch (e) { say(t(e.message === 'empty' ? 'pl.file.empty' : 'pl.file.bad')); }
  });
  const saveFile = btn(t('pl.save_file'), { plSave: '' }, () => {
    if (!lists.printers.length && !lists.materials.length) { say(t('pl.nothing_to_save')); return; }
    download(new TextEncoder().encode(L.listsFileText(lists)), 'partcraft.printers.json', 'application/json');
    say(t('pl.saved', { file: 'partcraft.printers.json' }));
  });
  const readFile = btn(t('pl.read_file'), { plRead: '' }, () => fileIn.click());
  const clearAll = btn(t('pl.clear'), { plClear: '' }, () => keep({ printers: [], materials: [] }, t('pl.cleared')), 'btn-danger');
  const msg = mk('p', { className: 'shell-hint-text', role: 'status', dataset: { plMsg: '' } });

  const row = (...k) => mk('div', { className: 'shell-row', style: FLEX }, ...k);
  box.replaceChildren(
    mk('h4', { className: 'pc-h' }, t('pl.printers')), pList,
    row(field(t('pl.starter'), starterSel), addStarter),
    mk('p', { className: 'shell-hint-text' }, t('pl.starter.hint')),
    row(field(t('pl.name'), f.name), field(t('pl.bed_x'), f.x), field(t('pl.bed_y'), f.y), field(t('pl.bed_z'), f.z)),
    row(field(t('pl.shape'), f.shape), field(t('pl.origin'), f.origin), field(t('pl.kind'), f.kind)),
    row(field(says(t('pl.nozzles')), f.nozzles), field(t('pl.nozzle_default'), f.nozzle), field(t('pl.suffix'), f.suffix), saveHand),
    mk('h4', { className: 'pc-h' }, t('pl.materials')), mList,
    row(field(t('pl.starter'), mStarterSel), addMStarter),
    row(field(t('pl.name'), g.name), field(t('pl.kind'), g.kind), field(t('pl.density'), g.density), field(t('pl.price'), g.price)),
    row(field(t('pl.shrink'), g.shrink), field(t('pl.wall'), g.wall), saveMHand),
    row(field(t('pl.preset_prusa'), g.prusa), field(t('pl.preset_orca'), g.orca)),
    mk('p', { className: 'shell-hint-text' }, t('pl.preset.hint')),
    mk('h4', { className: 'pc-h' }, t('pl.file')),
    row(saveFile, readFile, clearAll, fileIn),
    mk('p', { className: 'shell-hint-text' }, t('pl.effects')),
    msg);

  function draw() {
    pList.replaceChildren(...(lists.printers.length ? lists.printers.map((p) => mk('li', { dataset: { plPrinter: p.name }, style: FLEX },
      mk('span', {}, t('pl.printer_line', { name: p.name, x: mm(p.bed[0]), y: mm(p.bed[1]), z: mm(p.bed[2]), shape: t('pl.shape.' + p.shape), nozzles: p.nozzles.join(', '), def: p.nozzle ?? p.nozzles[0] ?? '' })),
      btn(t('pl.edit'), { plEdit: p.name }, () => edit(p)),
      btn(t('pl.remove'), { plRemove: p.name }, () => { keep({ ...lists, printers: L.removeEntry(lists.printers, p.name) }, t('pl.removed', { name: p.name })); }, 'btn-danger'))) : [mk('li', { className: 'shell-hint-text' }, t('pl.printers.empty'))]));
    mList.replaceChildren(...(lists.materials.length ? lists.materials.map((m) => mk('li', { dataset: { plMaterial: m.name }, style: FLEX },
      mk('span', {}, t('pl.material_line', { name: m.name, kind: m.kind, density: mm(m.density), price: mm(m.price), shrink: mm(m.shrink), wall: mm(m.wall) })),
      btn(t('pl.edit'), { plMEdit: m.name }, () => editM(m)),
      btn(t('pl.remove'), { plMRemove: m.name }, () => { keep({ ...lists, materials: L.removeEntry(lists.materials, m.name) }, t('pl.removed', { name: m.name })); }, 'btn-danger'))) : [mk('li', { className: 'shell-hint-text' }, t('pl.materials.empty'))]));
  }
  const drawStarter = () => {
    starterSel.replaceChildren(...(starter?.printers || []).map((p, i) => opt(String(i), t('pl.starter_line', { name: p.name }))));
    mStarterSel.replaceChildren(...(starter?.materials || []).map((m, i) => opt(String(i), m.name)));
  };
  const loadStarter = async () => {
    if (starter) return;
    try { starter = L.cleanLists(await (await fetch(new URL('./print-printers.json', import.meta.url))).json()); } catch { starter = { printers: [], materials: [] }; }
    // the starter's own entries keep their order, but cleanLists drops the note: that is fine, the hint says it
    drawStarter();
  };
  return {
    sync() {
      lists = L.loadLists(storage);
      const bed = getBed?.();
      if (bed && !lists.printers.some((p) => p.name === L.MY_PRINTER) && !lists.printers.length) { lists = { ...lists, printers: L.migrateBed(bed) }; L.saveLists(lists, storage); }
      draw(); loadStarter();
    },
    bedChanged(bed) {
      lists = L.loadLists(storage);
      const mine = lists.printers.find((p) => p.name === L.MY_PRINTER);
      if (!bed) return;
      const next = mine ? L.changeEntry(lists.printers, { ...mine, bed }) : L.addEntry(lists.printers, { name: L.MY_PRINTER, bed, nozzles: [0.4] });
      if (next) { lists = { ...lists, printers: next }; L.saveLists(lists, storage); }
      draw();
    },
    lists: () => lists,
  };
}

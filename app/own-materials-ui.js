/* SPDX-License-Identifier: Apache-2.0 */
/**
 * own-materials-ui.js — "My materials": the list of a person's own material cards, the card editor, Import and Export.
 * The model, checks and files are own-materials.js; the list is kept in this browser (localStorage), never on the server.
 * MW.777: libraries in a folder the person picks (own-materials.js shelf): chosen, remembered and offered again here.
 * MW.804: several such folders at once, each added, remembered, offered again and taken off the list on its own.
 * openMyMaterials({ root, download, onSaved(card, wasName), status, ask }) → resolves when the dialog is closed.
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { MATERIALS } from './materials.js';
import * as OM from './own-materials.js';
import * as SG from './steel-grades.js';   // FX.1032
import { openBendTest } from './bend-test-ui.js';   // 0.16 MW.1636
import { bendWords } from './bend-test-words.js';
import { getHost } from "./host.js";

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

/* ---- the chosen folders, remembered (MW.777, MW.804): the list in localStorage [{ id, name, label, at, path? }], each folder's handle in
 * IndexedDB under `at` where the browser keeps one. A browser with the one folder of before (LAST, handle 'last') keeps it. ---- */
const LIST = 'partcraft.matlibs', LAST = 'partcraft.matlib';
const host = () => getHost({ app: 'partcraft' });
export const canPickFolder = () => !!(host().desktop ? host().desktop.openFolderDialog : globalThis.showDirectoryPicker);
export function remembered() {
  try {
    const raw = localStorage.getItem(LIST);
    if (raw !== null) return JSON.parse(raw).filter((e) => e && Number.isInteger(e.id) && typeof e.name === 'string' && typeof e.label === 'string' && typeof e.at === 'string');
    const name = localStorage.getItem(LAST);
    return name ? [{ id: 1, name, label: name, at: 'last' }] : [];
  } catch { return []; }
}
function keepList(list) {
  try { localStorage.setItem(LIST, JSON.stringify(list)); localStorage.removeItem(LAST); } catch { /* no storage */ }
}
const handles = new Map();   // entry id → the remembered folder handle, once read
function handleStore(mode, fn) {
  return new Promise((done) => {
    let open;
    try { open = indexedDB.open('partcraft-matlib', 1); } catch { done(null); return; }
    open.onupgradeneeded = () => open.result.createObjectStore('folder');
    open.onerror = () => done(null);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction('folder', mode), rq = fn(tx.objectStore('folder'));
        tx.oncomplete = () => { db.close(); done(rq.result ?? null); };
        tx.onerror = tx.onabort = () => { db.close(); done(null); };
      } catch { db.close(); done(null); }   // a handle this browser cannot store
    };
  });
}
async function handleOf(e) {
  if (!handles.has(e.id)) {
    const h = await handleStore('readonly', (st) => st.get(e.at));
    if (h && !handles.has(e.id)) handles.set(e.id, h);
  }
  return handles.get(e.id) || null;
}
const isSame = async (a, b) => { try { return !!a && !!b && await a.isSameEntry(b); } catch { return false; } };
/** The remembered entry a picked folder is, or undefined when it is a new one. */
async function entryFor(folder) {
  const list = remembered();
  for (const e of list) {
    if (folder.path) { if (e.path === folder.path) return e; continue; }
    const d = OM.shelfDir(e.id);
    if (await isSame(d?.folder.handle || await handleOf(e), folder.handle)) return e;
  }
  // one that could not be kept (no handle, no path): the same name is taken to be it
  for (const e of list) if (e.name === folder.name && !e.path && !OM.shelfDir(e.id) && !(await handleOf(e))) return e;
  return undefined;
}
/** Add a picked folder to the list and the shelf. → { dir, was: true when it was open already }. */
async function addFolder(folder) {
  const old = await entryFor(folder);
  if (old && OM.shelfDir(old.id)) return { dir: OM.shelfDir(old.id), was: true };
  const list = remembered();
  const e = old || { id: Math.max(0, ...list.map((x) => x.id)) + 1, name: folder.name, label: OM.freeLabel(folder.name, list.map((x) => x.label)) };
  e.at ||= 'folder-' + e.id;
  if (folder.path) e.path = folder.path;
  const dir = await OM.openShelf(folder, e);
  keepList([...list.filter((x) => x.id !== e.id), e].sort((a, b) => a.id - b.id));
  if (folder.handle) { handles.set(e.id, folder.handle); await handleStore('readwrite', (st) => st.put(folder.handle, e.at)); }
  return { dir, was: false };
}
/** Take a folder off the list. Nothing in it is changed. */
async function forgetFolder(e) {
  keepList(remembered().filter((x) => x.id !== e.id));
  OM.dropFolder(e.id);
  handles.delete(e.id);
  await handleStore('readwrite', (st) => st.delete(e.at));
}
/** Open one remembered folder through its handle (the browser has allowed it). */
async function openEntry(e, handle) {
  const { folderFromHandle } = await import("./host.js");
  await OM.openShelf(folderFromHandle(handle, true), e);
  if (!remembered().some((x) => x.id === e.id)) OM.dropFolder(e.id);   // taken off the list while it was being read
}
let restoring = null;
/** At start: open the remembered folders the browser still allows without asking. → true when one was opened. */
export function restoreFolder() {
  restoring ||= (async () => {
    if (host().desktop) return false;
    let got = false;
    for (const e of remembered()) {
      if (OM.shelfDir(e.id)) continue;
      try {
        const h = await handleOf(e);
        if (!h || (await h.queryPermission?.({ mode: 'readwrite' }) ?? 'granted') !== 'granted') continue;
        await openEntry(e, h); got = true;
      } catch { /* the folder is gone: it is offered again */ }
    }
    return got;
  })();
  return restoring;
}

/** 0.16 MW.1273: the mark on a material whose card has changed, with Update and Keep; null when the copy is current. `key` names it in the page. */
export function cardMark(material, key, apply) {
  const card = OM.newerCard(material);
  if (!card) return null;
  const b = (label, title, data, next) => el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', title, dataset: data, onclick: () => apply(next) }, label);
  return el('span', { className: 'pc-actions', dataset: { cardChanged: key } },
    el('span', { className: 'pc-note', role: 'status' }, t('matcard.changed')),
    b(t('matcard.update'), t('matcard.update_title'), { cardUpdate: key }, OM.updatedMaterial(material, card)),
    b(t('matcard.keep'), t('matcard.keep_title'), { cardKeep: key }, OM.keptMaterial(material, card)));
}

export function openMyMaterials({ root = document.body, download, onSaved = () => {}, status = () => {}, ask = null } = {}) {
  return new Promise((done) => {
    let cards = OM.loadCards(), cur = null, was = null;   // cur: the card in the form ({} for a new one); was: its name in the list
    let from = null, seen = null, busy = false;   // MW.777: from = the library file the card was opened from (null = this browser); seen = that file's text then
    const dlg = el('dialog', { className: 'pc-dialog pc-dialog-wide', 'aria-labelledby': 'pc-mym-h', dataset: { myMaterials: '1' } });
    const msg = el('p', { className: 'pc-note', role: 'status', 'aria-live': 'polite', dataset: { mymMsg: '1' } });
    const list = el('ul', { className: 'pc-list', dataset: { mymList: '1' } });
    const form = el('div', { className: 'pc-props', dataset: { mymForm: '1' } });
    const say = (s, bad = false) => { msg.textContent = s; msg.style.color = bad ? '#b00020' : ''; };
    const inp = (name, attrs = {}) => { const i = el('input', { type: 'text', className: 'pc-input', dataset: { mym: name }, ...attrs }); return i; };
    const F = {};   // the form's inputs
    const row = (label, ...cs) => el('div', { className: 'pc-mym-row' }, el('label', { className: 'k' }, label), ...cs);

    /** The choice of places, rebuilt in place so what the person typed stays. */
    function paintWhere(value = F.where?.value || '') {
      if (!F.where) return;
      F.where.replaceChildren(el('option', { value: '' }, t('mat.lib.browser')), ...OM.shelf.libs.map((l) => el('option', { value: l.key }, OM.libTitle(l))));
      F.where.value = OM.shelfLib(value) ? value : '';
      F.whereRow.hidden = !OM.shelf.libs.length;
    }
    function fill(c) {
      cur = c; form.replaceChildren();
      if (!c) { F.where = null; form.append(el('p', { className: 'pc-note' }, t('mat.own.pick'))); return; }
      F.name = inp('name', { value: c.name || '', maxLength: 60 });
      form.append(row(t('mat.own.f.name'), F.name));
      // MW.777: where Save puts it (shown once a folder has a library)
      F.where = el('select', { className: 'pc-select', dataset: { mym: 'where' }, 'aria-label': t('mat.lib.where') });
      F.copies = el('p', { className: 'pc-note', hidden: true, dataset: { mymCopies: '1' } }, t('mat.lib.copies'));
      F.where.addEventListener('change', () => { F.copies.hidden = !(was && F.where.value !== (from || '')); });
      F.whereRow = row(t('mat.lib.where'), F.where);
      form.append(F.whereRow, F.copies);
      paintWhere(from || '');
      for (const [k, unit] of NUM_ROWS) {
        F[k] = inp(k, { value: c[k] === undefined ? '' : String(c[k]) });
        F[k].dataset.comma = '';   // MW.1746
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
      // 0.16 MW.1636: the bend test of this card (a card not saved yet has nothing to write the stiffness to)
      form.append(el('div', { className: 'pc-actions' }, btn(bendWords('bendtest.open_from_material'), bendTest, { mymBendTest: '1' })));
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

    const cardsOf = (key) => (key ? OM.shelfLib(key)?.cards || [] : cards);
    function open(key, c) { from = key; was = c.name; seen = key ? OM.shelfLib(key).text : null; fill(JSON.parse(JSON.stringify(c))); say(''); paint(); }
    const item = (l, c) => { const key = l?.key || null; return el('li', {}, el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc' + (c.name === was && key === from ? ' is-primary' : ''), dataset: { mymCard: c.name, mymLib: l?.file || '', mymDir: l?.at || '' }, onclick: () => open(key, c) }, c.name)); };
    const none = () => el('li', { className: 'pc-note' }, t('mat.own.none'));
    const head = (label, data) => el('li', { className: 'pc-props-sub', dataset: data, style: 'list-style:none;overflow-wrap:anywhere' }, label);
    function paint() {
      const libs = OM.shelf.libs;
      list.replaceChildren(...(libs.length ? [head(t('mat.lib.browser'), { mymHead: '' })] : []), ...(cards.length ? cards.map((c) => item(null, c)) : [none()]),
        ...libs.flatMap((l) => [head(OM.libTitle(l), { mymHead: l.file, mymDir: l.at }), ...(l.cards.length ? l.cards.map((c) => item(l, c)) : [none()])]));
    }
    /* the folders' line of buttons and, under it, one line for each folder */
    const folderBar = el('div', { className: 'pc-actions', dataset: { mymFolder: '1' } }), folderNote = el('p', { className: 'pc-note', dataset: { mymFolderNote: '1' }, role: 'status' });
    const folderList = el('ul', { className: 'pc-list', style: 'list-style:none;padding-left:0;max-height:20vh;overflow:auto', dataset: { mymFolders: '1' } });
    const libName = el('input', { type: 'text', className: 'pc-input', maxLength: 60, placeholder: t('mat.lib.name'), 'aria-label': t('mat.lib.name'), style: 'width:12rem', dataset: { mymLibName: '1' } });
    const libDir = el('select', { className: 'pc-select', 'aria-label': t('mat.lib.into'), dataset: { mymLibDir: '1' } });
    function folderRow(e) {
      const d = OM.shelfDir(e.id);
      const words = d ? [t('mat.lib.folder', { name: e.label, n: OM.shelf.libs.filter((l) => l.dir === e.id).length }), ...(d.skipped ? [t('mat.lib.skipped', { n: d.skipped })] : [])].join(' ')
        : t('mat.lib.last', { name: e.label });
      return el('li', { className: 'pc-actions', dataset: { mymFolderRow: e.label } }, el('span', { className: 'pc-note', style: 'overflow-wrap:anywhere' }, words),
        ...(!d && handles.get(e.id) ? [btn(t('mat.lib.again', { name: e.label }), () => again(e), { mymFolderAgain: e.label })] : []),
        btn(t('mat.lib.remove'), () => removeFolder(e), { mymFolderRemove: e.label, title: t('mat.lib.remove_hint', { name: e.label }) }));
    }
    function paintFolder() {
      if (!canPickFolder()) { folderBar.replaceChildren(); folderList.replaceChildren(); folderNote.textContent = t('mat.lib.cannot'); return; }
      const list = remembered(), open = OM.shelf.folders, into = Number(libDir.value);
      libDir.replaceChildren(...open.map((d) => el('option', { value: String(d.id) }, d.label)));
      if (open.some((d) => d.id === into)) libDir.value = String(into);
      folderBar.replaceChildren(btn(t(list.length ? 'mat.lib.add' : 'mat.lib.choose'), choose, { mymFolderChoose: '1' }),
        ...(open.length ? [btn(t('mat.lib.reread'), rereadAll, { mymFolderReread: '1' }), libName, ...(open.length > 1 ? [libDir] : []), btn(t('mat.lib.new'), newLibrary, { mymLibNew: '1' })] : []));
      folderList.replaceChildren(...list.map(folderRow));
      folderNote.textContent = list.length ? '' : t('mat.lib.intro');
    }
    /** After a folder was read or taken off: the form lets go of a library that is not there, and every list is drawn again. */
    async function shown() {
      if (from && !OM.shelfLib(from)) { from = was = seen = null; fill(null); } else paintWhere();
      paintFolder(); paint(); await onSaved(null, null);
    }
    async function rereadAll() {
      for (const d of [...OM.shelf.folders]) {
        try { await OM.openShelf(d.folder, d); } catch (e) { OM.dropFolder(d.id); say(t('mat.lib.read_fail', { why: d.label + ': ' + e.message }), true); }
      }
      await shown();
    }
    async function choose() {
      let folder, r;
      try {
        folder = await host().pickFolder({ write: true, id: 'partcraft-materials', title: t('mat.lib.choose') });
        if (!folder) return;
        r = await addFolder(folder);
      } catch (e) { say(t('mat.lib.read_fail', { why: e.message }), true); return; }
      say(r.was ? t('mat.lib.already', { name: r.dir.label }) : '');
      await shown();
    }
    async function again(e) {
      const handle = handles.get(e.id);
      try {
        if ((await handle.requestPermission?.({ mode: 'readwrite' }) ?? 'granted') !== 'granted') return;
        say(''); await openEntry(e, handle);
      } catch (err) { say(t('mat.lib.read_fail', { why: err.message }), true); return; }
      await shown();
    }
    async function removeFolder(e) {
      if (busy) return; busy = true;
      try { await forgetFolder(e); say(t('mat.lib.removed', { name: e.label })); await shown(); } finally { busy = false; }
    }
    async function newLibrary() {
      if (busy) return; busy = true;
      try {
        const d = OM.shelfDir(Number(libDir.value)) || OM.shelf.folders[0];
        const lib = await OM.createLibrary(d.folder, libName.value);
        libName.value = ''; from = lib.key; was = seen = null; fill(null); paintFolder(); paint(); say(t('mat.lib.made', { file: OM.fileTitle(lib) }));
      } catch (e) { say(e.message, true); } finally { busy = false; }
    }
    /** The file is not what the card was opened from: the person decides. */
    const askFile = (l) => async (kind) => {
      const file = OM.fileTitle(l);
      const title = t('mat.lib.changed_title'), text = t('mat.lib.' + kind + '_q', { file });
      if (!ask) return false;   // no way to ask: the file is left as it is
      return (await ask({ title, text, buttons: [['cancel', t('mat.lib.leave'), 'pc-btn btn-line btn-xs-cc'], ['ok', t('mat.lib.write'), 'pc-btn btn-plot btn-xs-cc is-primary']] })) === 'ok';
    };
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
      const to = F.where ? F.where.value || null : from, moved = to !== from, wasThere = moved ? null : was;
      if (cardsOf(to).some((x) => OM.sameName(x.name, c.name) && !(wasThere && OM.sameName(x.name, wasThere)))) { say(t('mat.own.name_taken', { name: c.name }), true); return; }
      const old = wasThere, before = wasThere === null ? null : cardsOf(to).find((x) => OM.sameName(x.name, wasThere)) || null;
      if (to) {
        if (busy) return; busy = true;
        try {
          const lib = OM.shelfLib(to);
          if (!lib) { say(t('mat.lib.gone_lib'), true); return; }
          const r = await OM.writeLibrary(OM.shelfDir(lib.dir).folder, lib.file, { card: c, was: wasThere, seen: moved ? lib.text : seen ?? lib.text, ask: askFile(lib) });
          // left as it is: what the person typed stays in the form, and the next Save asks again
          if (!r.ok) { paintFolder(); paint(); say(t('mat.lib.left', { file: OM.fileTitle(lib) }), true); return; }
          from = to; was = c.name; seen = r.lib.text; fill(c); paintFolder(); paint(); say(t('mat.lib.saved', { name: c.name, file: OM.fileTitle(lib) }));
        } catch (e) { say(e.message, true); return; } finally { busy = false; }
      } else {
        cards = OM.putCard(cards, c, wasThere);
        const ok = OM.saveCards(cards);
        from = null; seen = null; was = c.name; fill(c); paint();
        say(ok ? t('mat.own.saved', { name: c.name }) : t('mat.own.not_kept'), !ok);
      }
      await onSaved(c, old, before);
    }
    /** 0.16 MW.1636: the test is checked on the saved card; "Save to my material" puts the stiffness in the form and saves as Save does. */
    async function bendTest() {
      const card = was === null ? null : cardsOf(from).find((x) => OM.sameName(x.name, was));
      if (!card) { say(bendWords('bendtest.save_first'), true); return; }
      const lib = from ? OM.shelfLib(from) : null;
      await openBendTest({
        root, ask, status, material: { name: card.name, lib, card },
        save: async (next) => {
          const key = next.E2 !== undefined && next.use === 'across' ? 'E2' : 'E';
          if (!F[key]) return false;
          F[key].value = String(next[key]); F['src_' + key].value = next.src?.[key] || '';
          await save();
          const kept = cardsOf(from).find((x) => was && OM.sameName(x.name, was));
          return !!kept && kept[key] === next[key];
        },
      });
    }
    async function remove() {
      if (!was) return;
      const name = was;
      if (from) {
        if (busy) return; busy = true;
        try {
          const lib = OM.shelfLib(from);
          if (!lib) { say(t('mat.lib.gone_lib'), true); return; }
          const r = await OM.writeLibrary(OM.shelfDir(lib.dir).folder, lib.file, { remove: name, seen, ask: askFile(lib) });
          if (!r.ok) { paintFolder(); paint(); say(t('mat.lib.left', { file: OM.fileTitle(lib) }), true); return; }
        } catch (e) { say(e.message, true); return; } finally { busy = false; }
      } else { cards = cards.filter((c) => !OM.sameName(c.name, name)); OM.saveCards(cards); }
      say(t('mat.own.deleted', { name })); from = was = seen = null; fill(null); paintFolder(); paint(); await onSaved(null, null);
    }
    function fresh(c) {
      // a new card goes where the person was last: the open card's library, else this browser
      if (from && !OM.shelfLib(from)) from = null;
      was = null; seen = from ? OM.shelfLib(from).text : null; fill(c); say(''); paint();
    }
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
      if (r.cards.length && was && !from) { const c = cards.find((x) => OM.sameName(x.name, was)); if (c) fill(JSON.parse(JSON.stringify(c))); }
    }
    fileIn.addEventListener('change', async () => { const f = fileIn.files[0]; fileIn.value = ''; if (f) importText(await f.text()); });
    const exportCards = (kind, all) => {
      const pick = all ? cards : cardsOf(from).filter((c) => was && OM.sameName(c.name, was));
      if (!pick.length) { say(t('mat.own.nothing'), true); return; }
      if (kind === 'json') download(OM.toJson(pick), 'my-materials.json', 'application/json');
      else { download(OM.toCsv(pick), 'my-materials.csv', 'text/csv'); say(t('mat.own.csv_no_curve')); }
    };

    const close = () => dlg.close();
    dlg.append(
      el('div', { className: 'pc-dialog-head' }, el('h2', { className: 'pc-h', id: 'pc-mym-h' }, t('mat.own.title'))),
      el('div', { className: 'pc-dialog-text' },
        el('p', { className: 'pc-note' }, t('mat.own.intro')),
        folderBar, folderNote, folderList,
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
    root.append(dlg); fill(null); paintFolder(); paint(); dlg.showModal();
    // the folders are read afresh each time the dialog opens; remembered ones come back if the browser still allows it
    restoreFolder().then(async () => {
      for (const e of remembered()) if (!OM.shelfDir(e.id) && !host().desktop) await handleOf(e);   // for the "open again" buttons
      if (dlg.isConnected) await rereadAll();
    });
  });
}

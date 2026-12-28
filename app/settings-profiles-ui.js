/* SPDX-License-Identifier: Apache-2.0 */
/**
 * settings-profiles-ui.js — 0.14 MW.479: Settings › PartCraft › Profiles (the fields are in settings.inc, the rules in
 * settings-profiles.js). partcraft.js keeps the settings; Apply and Undo hand it the next values and it sets them the way a
 * change from another tab is set.
 *   mountProfiles({ dlg, t, defaults, getSettings, adopt(next), storage, status }) → { sync(), state() }
 */
import * as P from './settings-profiles.js';
import { pw, penValueWords } from './pen-words.js';   // 0.16 MW.1664

const FLEX = 'display:flex;flex-wrap:wrap;align-items:center;gap:.4rem';
const WORDS = ['left', 'middle', 'right', 'key', 'none', 'auto', 'mouse', 'trackpad', 'cube', 'axes', 'upright', 'free', 'partcraft', 'both', 'click', 'own', 'turn', 'pan', 'high', 'low'];

/** One value in words (a setting's label is profiles.key.<name>). */
export function valueWords(v, t) {
  if (v === null || v === undefined) return t('profiles.val.unset');
  if (typeof v === 'boolean') return t(v ? 'profiles.val.on' : 'profiles.val.off');
  if (typeof v === 'string') return WORDS.includes(v) ? t('profiles.val.' + v) : v;
  if (typeof v === 'number') return String(+v.toFixed(3));
  if (Array.isArray(v)) return v.map((x) => String(+x.toFixed(3))).join(' × ');
  if (typeof v === 'object') {
    if (v.v === 1) return t('ndd.val.saved');   // 0.15 MW.675: the default for new designs
    const s = Object.entries(v);
    return s.length && s.every(([, x]) => typeof x === 'string' && WORDS.includes(x)) ? s.map(([k, x]) => `${k} ${t('profiles.val.' + x)}`).join(', ') : t('profiles.val.custom');
  }
  return String(v);
}

export function mountProfiles({ dlg, t, defaults, getSettings, adopt, storage, status }) {
  const box = dlg?.querySelector('[data-pc-profiles]');
  if (!box) return { sync() {}, state: () => P.emptyState() };
  const $ = (s) => box.querySelector(s);
  const nameIn = $('[data-pc-prof-name]'), listEl = $('[data-pc-prof-list]'), pendEl = $('[data-pc-prof-pending]'), msgEl = $('[data-pc-prof-msg]');
  const fileIn = $('[data-pc-prof-file]'), undoBtn = $('[data-pc-prof-undo]'), exAll = $('[data-pc-prof-exportall]');
  let st = P.emptyState(), pending = null;

  const load = () => { let raw = null; try { raw = storage?.getItem(P.STORE_KEY); } catch { /* private window */ } st = P.readState(raw, defaults); };
  const keep = (next) => { st = next; try { storage?.setItem(P.STORE_KEY, P.serialize(st)); } catch { /* this visit keeps them */ } };
  const say = (text) => { msgEl.textContent = text; if (text) status?.(text); };
  const fail = (code, name) => say(t('profiles.err.' + code, { name: name || '', max: P.MAX_PROFILES, len: P.MAX_NAME }));
  // MW.1685: the two names outside the settings have no catalog entry yet
  const MENU_WORDS = { menuStyle: 'Menu style', layout: 'Layout' };   // i18n-ignore: stands in until the catalog has the keys
  const label = (k) => { if (MENU_WORDS[k]) { const s = t('profiles.key.' + k.toLowerCase()); return s && s !== 'profiles.key.' + k.toLowerCase() ? s : MENU_WORDS[k]; } return k.startsWith('pen') ? pw('pen.key.' + k.toLowerCase()) : t('profiles.key.' + k.toLowerCase()); };
  const when = (n) => (n ? new Date(n).toLocaleDateString() : '');

  function button(text, attrs, cls = 'btn-line btn-sm-cc') {
    const b = document.createElement('button');
    b.type = 'button'; b.className = cls; b.style.cssText = 'width:auto;flex:none'; b.textContent = text;
    for (const [k, v] of Object.entries(attrs)) b.setAttribute(k, v);
    return b;
  }
  function render() {
    listEl.textContent = '';
    for (const p of P.list(st)) {
      const li = document.createElement('li');
      li.className = 'shell-row'; li.dataset.pcProfId = p.id; li.style.cssText = FLEX + ';padding:.25rem 0;border-top:1px solid var(--line, rgba(128,128,128,.25))';
      const nm = document.createElement('span'); nm.className = 'pc-prof-name'; nm.style.cssText = 'flex:1 1 8rem;min-width:6rem;font-weight:600;overflow-wrap:anywhere'; nm.textContent = p.name;
      const dt = document.createElement('span'); dt.className = 'shell-hint-text'; dt.textContent = when(p.saved);
      li.append(nm, dt);
      for (const [act, key] of [['apply', 'apply'], ['update', 'update'], ['rename', 'rename'], ['export', 'export'], ['delete', 'delete']]) {
        const b = button(t('profiles.btn.' + key), { 'data-pc-prof-act': act, 'aria-label': t('profiles.btn.' + key + '_for', { name: p.name }) });
        li.append(b);
      }
      listEl.append(li);
    }
    $('[data-pc-prof-empty]').hidden = st.profiles.length > 0;
    undoBtn.hidden = !st.before;
    exAll.disabled = !st.profiles.length;
    renderPending();
  }
  function renderPending() {
    pendEl.textContent = '';
    pendEl.hidden = !pending;
    if (!pending) return;
    const p = P.find(st, pending.id);
    const head = document.createElement('p'); head.textContent = pending.text; pendEl.append(head);
    if (pending.lines) {
      const ul = document.createElement('ul'); ul.setAttribute('data-pc-prof-lines', '');
      for (const l of pending.lines) { const li = document.createElement('li'); li.textContent = t('profiles.line', { label: label(l.key), from: penValueWords(l.key, l.from) ?? valueWords(l.from, t), to: penValueWords(l.key, l.to) ?? valueWords(l.to, t) }); ul.append(li); }
      pendEl.append(ul);
    }
    if (pending.kind === 'rename') {
      const inp = document.createElement('input'); inp.type = 'text'; inp.className = 'field-cc'; inp.maxLength = P.MAX_NAME; inp.value = p?.name || '';
      inp.setAttribute('data-pc-prof-newname', ''); inp.setAttribute('aria-label', t('profiles.name'));
      pendEl.append(inp);
    }
    const row = document.createElement('div'); row.className = 'shell-row'; row.style.cssText = FLEX;
    row.append(button(t('profiles.btn.' + pending.kind + '_go'), { 'data-pc-prof-go': '' }, 'btn-cc btn-sm-cc'), button(t('profiles.btn.cancel'), { 'data-pc-prof-cancel': '' }));
    pendEl.append(row);
    (pendEl.querySelector('input') || pendEl.querySelector('[data-pc-prof-go]')).focus?.();
  }
  const ask = (p) => { pending = p; say(''); renderPending(); };

  function saveNew() {
    const name = nameIn.value;
    const r = P.save(st, name, getSettings(), defaults);
    if (r.ok) { keep(r.state); nameIn.value = ''; pending = null; render(); say(t('profiles.saved', { name: r.profile.name })); return; }
    if (r.code === 'name_used') { const p = P.find(st, r.id); ask({ kind: 'update', id: r.id, text: t('profiles.ask.update', { name: p.name }) }); return; }
    fail(r.code, name);
  }
  function go() {
    const p = pending && P.find(st, pending.id);
    if (!p) { pending = null; render(); return; }
    if (pending.kind === 'apply') {
      const r = P.apply(st, p.id, getSettings(), defaults);
      if (!r.ok) return fail(r.code);
      const at = Date.now();
      keep(r.state); pending = null; adopt(r.settings); render(); say(t('profiles.applied', { name: p.name, n: r.changed.length }) + (window.ccHost?.refusedSince(at) ? ' ' + window.ccHost.note() : ''));   // MW.1685
    } else if (pending.kind === 'update') {
      const r = P.update(st, p.id, getSettings(), defaults);
      if (!r.ok) return fail(r.code);
      keep(r.state); pending = null; nameIn.value = ''; render(); say(t('profiles.updated', { name: p.name }));
    } else if (pending.kind === 'rename') {
      const r = P.rename(st, p.id, pendEl.querySelector('input')?.value);
      if (!r.ok) return fail(r.code, pendEl.querySelector('input')?.value);
      keep(r.state); pending = null; render(); say(t('profiles.renamed', { name: r.profile.name }));
    } else if (pending.kind === 'delete') {
      const r = P.remove(st, p.id);
      keep(r.state); pending = null; render(); say(t('profiles.deleted', { name: p.name }));
    }
  }
  function download(file, name) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  async function doImport(f) {
    if (!f) return;
    let text = '';
    try { text = await f.text(); } catch { return fail('format'); }
    const r = P.importFile(st, text, defaults);
    if (!r.ok) return fail(r.code);
    keep(r.state); render();
    let m = t('profiles.imported', { n: r.added });
    if (r.skipped) m += ' ' + t('profiles.skipped', { n: r.skipped });
    if (r.dropped) m += ' ' + t('profiles.dropped', { n: r.dropped, max: P.MAX_PROFILES });
    say(m);
  }

  box.addEventListener('click', (e) => {
    const tg = e.target.closest?.('button');
    if (!tg) return;
    if (tg.hasAttribute('data-pc-prof-save')) return saveNew();
    if (tg.hasAttribute('data-pc-prof-go')) return go();
    if (tg.hasAttribute('data-pc-prof-cancel')) { pending = null; renderPending(); return; }
    if (tg.hasAttribute('data-pc-prof-import')) { fileIn.click(); return; }
    if (tg.hasAttribute('data-pc-prof-exportall')) { download(P.exportFile(st), P.fileName(t('profiles.all_name'))); say(t('profiles.exported', { n: st.profiles.length })); return; }
    if (tg.hasAttribute('data-pc-prof-undo')) {
      const r = P.undo(st, getSettings(), defaults);
      if (!r.ok) return fail(r.code);
      keep(r.state); adopt(r.settings); render(); say(t('profiles.undone')); return;
    }
    const id = tg.closest('[data-pc-prof-id]')?.dataset.pcProfId, act = tg.dataset.pcProfAct, p = id && P.find(st, id);
    if (!p || !act) return;
    if (act === 'apply') {
      const lines = P.diff(p, getSettings(), defaults);
      if (!lines.length) { pending = null; renderPending(); say(t('profiles.same', { name: p.name })); return; }
      ask({ kind: 'apply', id, lines, text: t('profiles.ask.apply', { name: p.name, n: lines.length }) });
    } else if (act === 'update') ask({ kind: 'update', id, text: t('profiles.ask.update', { name: p.name }) });
    else if (act === 'rename') ask({ kind: 'rename', id, text: t('profiles.ask.rename', { name: p.name }) });
    else if (act === 'delete') ask({ kind: 'delete', id, text: t('profiles.ask.delete', { name: p.name }) });
    else if (act === 'export') { download(P.exportFile(st, [id]), P.fileName(p.name)); say(t('profiles.exported', { n: 1 })); }
  });
  box.addEventListener('change', (e) => { if (e.target === fileIn) { const f = fileIn.files?.[0]; fileIn.value = ''; doImport(f); } });
  box.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    if (e.target === nameIn) { e.preventDefault(); saveNew(); }
    else if (e.target.hasAttribute?.('data-pc-prof-newname')) { e.preventDefault(); go(); }
  });
  nameIn.maxLength = P.MAX_NAME;
  // another tab may have changed the list: read it again whenever the dialog opens or the storage entry changes
  storage && window.addEventListener('storage', (e) => { if (e.key === P.STORE_KEY) { load(); pending = null; render(); } });
  function sync() { load(); if (pending && !P.find(st, pending.id)) pending = null; render(); }
  sync();
  return { sync, state: () => st };
}

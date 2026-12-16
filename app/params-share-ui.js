/* SPDX-License-Identifier: Apache-2.0 */
/**
 * params-share-ui.js — Export / Import of the parameter list and the linked shared file, for the Parameters tab (0.14 MW.227;
 * DOM through ui-util el(): a file's names and notes reach the page as text only). The format and the rules are params-share.js.
 *
 *   mountShare({ host, edit, render }) → {
 *     actions()       the Export, Import and Link buttons
 *     banner()        the shared file's line (name, Update, Unlink, "changed", names a local one stands in front of), or null
 *   }
 *
 * 0.15 MW.556, "Follow the file" for a part opened on its own, on the assembly's rules (asm-params-ui.js): the kept file is
 * looked at every two seconds (and on focus) while nothing is being edited or typed, a change is one undo step, and a file
 * already taken is not taken again after Undo. The tick is kept with the link in the part. Host: idle(), alone(), fresh().
 *
 * Reading the linked file again: the desktop app keeps its path, a browser with file handles keeps the handle, both on this
 * device only (never in the part file); otherwise Update asks for the file again.
 */
import { el } from './ui-util.js';
import { getHost } from "./host.js";
import { LIMITS } from './params.js';
import * as PS from './params-share.js';
import { t } from './i18n.js';
import { orderedParams } from './params-groups.js';
import { planUpdate, changeWords } from './asm-params.js';

const DB = 'cadcraft-partcraft-shared', STORE = 'files';
const FOLLOW_MS = 2000;
const kept = new Map();   // link id → { handle } | { path }: also for a browser that cannot store a handle

function db() {
  return new Promise((done, fail) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => done(r.result);
    r.onerror = () => fail(r.error);
  });
}
async function remember(id, rec) {
  kept.set(id, rec);
  try {
    const d = await db();
    await new Promise((done, fail) => { const tx = d.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put(rec, id); tx.oncomplete = done; tx.onerror = tx.onabort = () => fail(tx.error); });
    d.close();
  } catch { /* this window still has it */ }
}
async function recall(id) {
  if (kept.has(id)) return kept.get(id);
  try {
    const d = await db();
    const rec = await new Promise((done, fail) => { const r = d.transaction(STORE).objectStore(STORE).get(id); r.onsuccess = () => done(r.result || null); r.onerror = () => fail(r.error); });
    d.close();
    return rec;
  } catch { return null; }
}

export function mountShare({ host, edit, render }) {
  const fileHost = () => getHost({ app: 'partcraft' });
  let checked = null;        // { part, id, hash }: the part whose file was last looked at
  let changed = false;
  window.addEventListener('focus', () => { if (checked) { checked = null; render(); } });
  const seen = new Map();   // link id → hash of the file's text last taken (or found unchanged): Undo must not be taken back by Follow

  /** Ask for a CSV file. → { name, text, rec } or null (cancelled, or too large: said). */
  async function pick() {
    const fh = fileHost();
    const [f] = await fh.openFile({ types: [{ description: t('share.types'), extensions: ['.csv'] }], title: t('share.types') });
    if (!f) return null;
    fh.recent?.refused?.(f);   // a parameter list is not a part: it stays off the recent files
    if (f.size > PS.MAX_FILE) { host.status(t('share.err.big'), true); return null; }
    return { name: f.name, text: await f.text(), rec: f.path ? { path: f.path } : f.handle ? { handle: f.handle } : null };
  }
  /** The linked file as it is now, from the kept path or handle. `ask`: a browser may prompt for permission (needs a click). */
  async function reread(shared, ask) {
    const rec = await recall(shared.id);
    if (!rec) return null;
    try {
      const fh = fileHost();
      if (rec.path) {
        if (fh.kind !== 'desktop') return null;
        return { name: shared.name, text: await fh.pathFile(rec.path).text(), rec };
      }
      const h = rec.handle;
      let ok = h.queryPermission ? await h.queryPermission({ mode: 'read' }) : 'granted';
      if (ok === 'prompt' && ask && h.requestPermission) ok = await h.requestPermission({ mode: 'read' });
      if (ok !== 'granted') return null;
      const file = await h.getFile();
      if (file.size > PS.MAX_FILE) return null;
      return { name: file.name, text: await file.text(), rec };
    } catch { return null; }   // moved, deleted or refused: the person is asked for it
  }

  const badList = (bad) => el('ul', { dataset: { shareBad: '' } }, ...bad.slice(0, 50).map((b) => el('li', {}, t('share.report.bad_line', { line: b.line, name: b.name || '?', why: b.why }))),
    bad.length > 50 ? el('li', {}, t('share.report.more', { n: bad.length - 50 })) : null);
  const group = (key, items, data) => (items.length ? [el('p', {}, el('strong', {}, t(key, { n: items.length }))), el('ul', { dataset: data }, ...items.slice(0, 50).map((x) => el('li', {}, x)), items.length > 50 ? el('li', {}, t('share.report.more', { n: items.length - 50 })) : null)] : []);

  // ---------------------------------------------------------------- the list out and in
  function exportList() {
    const p = host.part().params;
    if (!p || !(p.vars.length || p.shared)) { host.status(t('share.nothing'), true); return; }
    const file = host.fileBase() + ' parameters.csv';   // i18n-ignore: download file name
    host.download('﻿' + PS.listCsv(orderedParams(host.part())), file, 'text/csv');
    host.status(t('share.exported', { file }));
  }
  async function importList() {
    const got = await pick();
    if (!got) return;
    const rep = PS.importReport(got.text, host.part().params);
    if (!rep.ok) { host.status(rep.error, true); return; }
    const n = rep.added.length + rep.changed.length;
    const line = (c) => (c.expr !== c.was ? t('share.report.change', { name: c.name, was: c.was, now: c.expr }) : t('share.report.change_text', { name: c.name }));
    const body = el('div', { dataset: { shareReport: '' } },
      el('p', {}, t('share.report.summary', { added: rep.added.length, changed: rep.changed.length, same: rep.same.length, bad: rep.bad.length })),
      ...group('share.report.added', rep.added.map((a) => t('share.report.add', { name: a.name, value: a.expr })), { shareAdded: '' }),
      ...group('share.report.changed', rep.changed.map(line), { shareChanged: '' }),
      ...group('share.report.same', rep.same.length ? [rep.same.join(', ')] : [], { shareSame: '' }),
      rep.bad.length ? el('p', {}, el('strong', {}, t('share.report.bad', { n: rep.bad.length }))) : null,
      rep.bad.length ? badList(rep.bad) : null);
    const ch = await host.ask({ title: t('share.report.title', { file: got.name.slice(0, 120) }), body, wide: true,
      buttons: n ? [['cancel', t('ui.params.cancel'), 'pc-btn btn-line btn-xs-cc'], ['apply', t('share.apply'), 'pc-btn btn-plot btn-xs-cc is-primary']] : [['cancel', t('ui.params.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    if (ch !== 'apply' || !n) return;
    const r = edit(t('share.undo.import'), (p) => { PS.applyReport(p, rep); return { ok: true }; });
    if (r.ok === false) host.status(r.error, true);
    else if (!r.applied?.errors?.length) host.status(t('share.imported', { added: rep.added.length, changed: rep.changed.length }));
  }

  // ---------------------------------------------------------------- the shared file
  /** Take `got` as the part's shared file (a new link, or an update of the same one). */
  async function take(got, id, label, done) {
    const r = PS.readSharedText(got.text, got.name, id);
    if (!r.ok) {
      host.status(r.error, true);
      if (r.bad?.length) await host.ask({ title: r.error, body: badList(r.bad), wide: true, buttons: [['cancel', t('ui.params.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
      return;
    }
    if (r.bad.length) {
      const ch = await host.ask({ title: t('share.link.partly', { file: got.name.slice(0, 120), n: r.shared.vars.length }), body: badList(r.bad), wide: true,
        buttons: [['cancel', t('ui.params.cancel'), 'pc-btn btn-line btn-xs-cc'], ['link', t('share.link.anyway'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
      if (ch !== 'link') return;
    }
    const res = edit(label, (p) => { p.shared = p.shared?.follow ? { ...r.shared, follow: true } : r.shared; return { ok: true }; });
    if (res.ok === false) { host.status(res.error, true); return; }
    seen.set(id, r.shared.hash);
    changed = false;
    if (got.rec) await remember(id, got.rec);
    if (!res.applied?.errors?.length) host.status(t(done, { file: r.shared.name, n: r.shared.vars.length }));
    render();
  }
  async function link() {
    const got = await pick();
    if (got) await take(got, Math.random().toString(36).slice(2, 12).padEnd(10, '0'), t('share.undo.link'), 'share.linked');
  }
  async function update() {
    const shared = host.part().params?.shared;
    if (!shared) return;
    const got = (await reread(shared, true)) || (await pick());
    if (!got) return;
    if (PS.textHash(got.text) === shared.hash) {
      if (got.rec) await remember(shared.id, got.rec);
      changed = false;
      host.status(t('share.unchanged', { file: got.name }));
      render();
      return;
    }
    await take(got, shared.id, t('share.undo.update'), 'share.updated');
  }
  function unlink() {
    const name = host.part().params?.shared?.name;
    const r = edit(t('share.undo.unlink'), (p) => {
      PS.unlinkShared(p);
      return p.vars.length > LIMITS.vars ? { ok: false, error: t('share.err.many', { n: LIMITS.vars }) } : { ok: true };
    });
    if (r.ok === false) host.status(r.error, true); else host.status(t('share.unlinked', { file: name }));
  }

  // ---------------------------------------------------------------- Follow the file (0.15 MW.556)
  let looking = false, typing = null, held = false;   // a box half typed in, or the pointer held down (a slider or a drag)
  document.addEventListener('input', (e) => { if (e.target.matches?.('input, textarea')) typing = e.target; }, true);   // i18n-ignore: a selector
  document.addEventListener('change', () => { typing = null; }, true);
  window.addEventListener('pointerdown', () => { held = true; }, true);
  for (const ev of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(ev, () => { held = false; }, true);
  const busy = () => held || (typing && typing === document.activeElement) || !host.idle();

  /** The followed file has a new text: the same work as Update, without questions; lines not read are named. */
  function follow(part, got) {
    const { id, name } = part.params.shared;
    const plan = planUpdate({ instances: [{ part: id }], parts: { [id]: { part } } }, name, got.text);
    seen.set(id, PS.textHash(got.text));   // also a file that cannot be read: said once
    if (!plan.ok) { host.status(plan.error, true); return; }
    if (!plan.parts.length) return;
    const res = edit(t('mw556.undo.followed', { file: name }), (p) => { p.shared = plan.shared.get(id); return { ok: true }; });
    if (res.ok === false) { host.status(res.error, true); return; }
    changed = false;
    const errors = res.applied?.errors || [];
    const said = [t('mw556.part.followed', { file: name, values: changeWords(plan.changes) || t('mw556.no_values') })];
    if (plan.bad.length) said.push(t('mw556.left_out', { list: plan.bad.slice(0, 5).map((b) => t('share.report.bad_line', { line: b.line, name: b.name || '?', why: b.why })).join('; ') }));
    if (errors.length) said.push(t('mw556.failed', { list: errors.slice(0, 3).map((e) => e.message).join('; ') }));
    host.status(said.join(' '), !!(errors.length || plan.bad.length));
    render();
  }
  /** One look at the followed file. Nothing happens while something is being edited or typed. */
  async function look() {
    if (host.fresh()) seen.clear();   // a document just opened: no step yet to have undone
    const part = host.part(), shared = part?.params?.shared;
    if (looking || !shared?.follow || document.hidden || !host.alone() || busy()) return;
    looking = true;
    try {
      const got = await reread(shared, false);
      const now = host.part();
      if (!got || now !== part || now.params?.shared?.id !== shared.id || !now.params.shared.follow || busy()) return;
      const hash = PS.textHash(got.text);
      if (seen.get(shared.id) === hash) return;
      if (hash === now.params.shared.hash) { seen.set(shared.id, hash); return; }
      follow(now, got);
    } finally { looking = false; }
  }
  const run = () => { look().catch((e) => host.status(e.message, true)); };
  setInterval(run, FOLLOW_MS);
  window.addEventListener('focus', run);

  async function setFollow(on) {
    const r = edit(t('mw556.undo.follow'), (p) => {
      if (on) p.shared.follow = true; else delete p.shared.follow;
      return { ok: true };
    });
    if (r.ok === false) { host.status(r.error, true); render(); return; }
    render();
    if (!on) return;
    const shared = host.part().params.shared;
    seen.delete(shared.id);
    const got = await reread(shared, true);   // a click: the browser may ask for permission here
    if (!got) host.status(t('mw556.part.none', { file: shared.name }), true); else await look();
  }
  /** The tick and, when the file cannot be reached here, a line that says so. */
  function followBlock(shared) {
    if (!host.alone()) return [];   // a part of the assembly: the assembly's own tick follows the file
    const tick = el('input', { type: 'checkbox', checked: !!shared.follow, dataset: { shareFollow: '' } });
    tick.addEventListener('change', () => { setFollow(tick.checked).catch((e) => host.status(e.message, true)); });
    const away = el('p', { className: 'pc-note', hidden: true, dataset: { shareAway: '' } }, t('mw556.part.away'));
    if (shared.follow) reread(shared, false).then((got) => { away.hidden = !!got; }, () => { away.hidden = false; });
    return [el('label', { className: 'pc-check' }, tick, ' ' + t('mw556.follow')), away];
  }

  const button = (key, run, data) => el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc pc-btn-sm', title: t(key + '_title'), onclick: () => { Promise.resolve(run()).catch((e) => host.status(e.message, true)); }, dataset: data }, t(key));

  function actions() {
    return el('div', { className: 'pc-actions pc-share-actions' },
      button('share.btn.export', exportList, { paramsExport: '' }),
      button('share.btn.import', importList, { paramsImport: '' }),
      button('share.btn.link', link, { paramsLink: '' }));
  }
  function banner() {
    const part = host.part(), shared = part.params?.shared;
    if (!shared) { checked = null; changed = false; return null; }
    if (!checked || checked.part !== part || checked.id !== shared.id || checked.hash !== shared.hash) {
      const mine = checked = { part, id: shared.id, hash: shared.hash };
      changed = false;
      reread(shared, false).then((got) => { if (checked === mine && got && PS.textHash(got.text) !== shared.hash) { changed = true; render(); } });
    }
    const own = new Set(part.params.vars.map((v) => v.name));
    const front = shared.vars.filter((v) => own.has(v.name)).map((v) => v.name);
    return el('div', { className: 'pc-share', dataset: { shared: shared.name } },
      el('p', {}, el('i', { className: 'bi bi-link-45deg', 'aria-hidden': 'true' }), ' ', t('share.file', { file: shared.name, n: shared.vars.length })),   // i18n-ignore: icon class name
      changed ? el('p', { className: 'pc-perr', role: 'status', dataset: { sharedChanged: '' } }, t('share.changed')) : null,
      front.length ? el('p', { className: 'pc-muted', dataset: { sharedFront: front.join(' ') } }, t('share.local_wins', { names: front.join(', '), n: front.length })) : null,
      ...followBlock(shared),
      el('div', { className: 'pc-actions' }, button('share.btn.update', update, { paramsUpdate: '' }), button('share.btn.unlink', unlink, { paramsUnlink: '' })));
  }
  return { actions, banner };
}

/** The kept file handle or path of a link, for the assembly's Update (0.14 MW.556): the same store as the part's own. */
export const keepFile = remember;
export const keptFile = recall;

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * named-views-share.js — saved views to a file, from a file, and from another open part (0.16 MW.1132).
 *
 *   const sh = mountViewShare({ ST, doc, status, edit, ask, el, fileBase });
 *   sh.saveFile()     the views as `<part> - views.pcviews.json`
 *   sh.loadFile()     pick a views file; its views are added
 *   sh.copyFrom()     lists the other open parts that have saved views (same browser, other tabs) and copies from the one chosen
 *   sh.showAll(id)    0.16 MW.1385: every other open part shows this view (its own of that name, else the same camera
 *                     direction, fitted). Only the name and the camera are sent; nothing is written in any document.
 *
 * Other tabs are reached through a BroadcastChannel (same origin only; nothing leaves the browser). A tab answers "who has views?"
 * with the views of its own document, nothing else. To "show" it answers 'shown', 'camera' or 'busy'. Adding is one undo step; hidden things come along only when the views were
 * made in this very document (named-views.js docPrint), otherwise cameras and the base planes flag only, and the status line says so.
 */
import * as NV from './named-views.js';
import { bodyFeatures } from './bodies.js';
import { download } from './util.js';
import { t } from './i18n.js';

export const CHANNEL = 'partcraft-saved-views', EXT = '.pcviews.json', FILE_MAX = 2 * 1024 * 1024;

export function mountViewShare(ctx) {
  const { ST, doc, status, edit, ask, el, fileBase, notInDesign, receive } = ctx;
  const inAsm = () => ST.mode === 'assembly';
  const me = Math.random().toString(36).slice(2);
  let bc = null;
  try { bc = typeof BroadcastChannel === 'function' ? new BroadcastChannel(CHANNEL) : null; } catch { bc = null; }
  const label = () => (inAsm() ? ST.asm?.name : ST.part?.name) || '';
  const offer = () => {
    const d = doc();
    return d && NV.listViews(d).length && (ST.mode !== 'assembly' || ST.asm) ? { id: me, name: label(), file: NV.viewsFile(d) } : null;
  };
  if (bc) bc.onmessage = (e) => {
    const m = e.data;
    if (!m || typeof m !== 'object' || m.from === me) return;
    if (m.type === 'show') {   // 0.16 MW.1385
      const name = typeof m.name === 'string' ? NV.cleanName(m.name) : '';
      if (name && typeof m.from === 'string' && NV.goodCam(m.cam)) receive(name, m.cam, (answer) => bc.postMessage({ type: 'shown', to: m.from, seq: m.seq, answer }));
      return;
    }
    if (m.type !== 'ask') return;
    const o = offer();
    if (o) bc.postMessage({ type: 'offer', to: m.from, ...o });
  };

  /** Add views read from a file or another tab to this document: one undo step; → the status words. */
  function add(read, from) {
    const target = doc();
    if (!target || notInDesign()) return;
    if (!read.views.length) { status(t('namedviews.file.empty', { from }), true); return; }
    const same = !!read.print && read.print === NV.docPrint(target);
    let res = null;
    const ids = new Set(inAsm() ? target.instances.map((i) => i.id) : ST.part.features.map((f) => f.id));
    const sketches = new Set(inAsm() ? [] : ST.part.features.filter((f) => f.type === 'sketch').map((f) => f.id));
    const tests = inAsm() ? { body: (id) => ids.has(id), sketch: () => false } : { body: (id) => bodyFeatures(id).every((x) => ids.has(x)), sketch: (id) => sketches.has(id) };
    edit(t('namedviews.undo.add'), () => { res = NV.mergeViews(target, read.views, { ...tests, same }); });
    if (!res) return;
    const words = [t('namedviews.file.added', { n: res.added.length, from })];
    if (res.dropped) words.push(t('namedviews.file.dropped'));
    if (res.left) words.push(t('namedviews.file.left', { n: res.left }));
    if (res.full) words.push(t('namedviews.file.full', { n: res.full, max: NV.MAX_VIEWS }));
    status(words.join(' '), !res.added.length);
    return res;
  }

  function saveFile() {
    const d = doc();
    if (!d || !NV.listViews(d).length) { status(t('namedviews.file.none'), true); return; }
    download(JSON.stringify(NV.viewsFile(d), null, 1), `${fileBase()} - views${EXT}`, 'application/json');
    status(t('namedviews.file.saved', { n: NV.listViews(d).length, name: `${fileBase()} - views${EXT}` }));
  }

  /** Read the text of a views file → { ok, views, print } or { ok:false, why }. */
  function readText(text) {
    let raw;
    try { raw = JSON.parse(text); } catch { return { ok: false, why: 'namedviews.file.not_views' }; }
    return NV.readViewsFile(raw);
  }
  async function loadFile() {
    if (notInDesign()) return;
    const input = el('input', { type: 'file', accept: '.json,application/json', className: 'visually-hidden', tabindex: -1, 'aria-hidden': 'true', dataset: { viewsFileInput: '' } });
    document.body.append(input);
    const done = () => input.remove();
    input.addEventListener('cancel', done);
    input.addEventListener('change', async () => {
      const f = input.files?.[0];
      done();
      if (!f) return;
      if (f.size > FILE_MAX) { status(t('namedviews.file.big', { name: f.name }), true); return; }
      const r = readText(await f.text());
      if (!r.ok) { status(t(r.why, { name: f.name }), true); return; }
      add(r, f.name);
    });
    input.click();
  }

  /** The other open parts that have saved views. */
  function others(wait = 350) {
    if (!bc) return Promise.resolve([]);
    return new Promise((resolve) => {
      const got = [];
      const on = (e) => { const m = e.data; if (m && m.type === 'offer' && m.to === me && typeof m.name === 'string' && m.file) got.push(m); };
      bc.addEventListener('message', on);
      bc.postMessage({ type: 'ask', from: me });
      setTimeout(() => { bc.removeEventListener('message', on); resolve(got); }, wait);
    });
  }
  async function copyFrom() {
    if (notInDesign()) return;
    const list = await others();
    if (!list.length) { status(t('namedviews.copy.none'), true); return; }
    const buttons = list.map((o, i) => [String(i), `${o.name || t('namedviews.copy.unnamed')} (${t('namedviews.copy.count', { n: Array.isArray(o.file?.views) ? o.file.views.length : 0 })})`, 'pc-btn btn-line btn-xs-cc']);
    const pick = await ask({ title: t('namedviews.copy.title'), text: t('namedviews.copy.text'), buttons: [...buttons, ['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc']] });
    const o = list[Number(pick)];
    if (!o || pick === 'cancel' || pick === null || pick === undefined) return;
    const r = NV.readViewsFile(o.file);
    if (!r.ok) { status(t(r.why, { name: o.name }), true); return; }
    add(r, o.name || t('namedviews.copy.unnamed'));
  }
  /** 0.16 MW.1385: show this view in every other open part, and say how they took it. */
  let seq = 0;
  async function showAll(id, wait = 500) {
    const view = NV.findView(doc(), id);
    if (!view) return;
    const answers = [], mine = ++seq;
    if (bc) {
      await new Promise((resolve) => {
        const on = (e) => { const m = e.data; if (m && m.type === 'shown' && m.to === me && m.seq === mine) answers.push(m.answer); };
        bc.addEventListener('message', on);
        bc.postMessage({ type: 'show', from: me, seq: mine, name: view.name, cam: view.cam });
        setTimeout(() => { bc.removeEventListener('message', on); resolve(); }, wait);
      });
    }
    const n = NV.countAnswers(answers), words = [];
    if (n.own) words.push(t('namedviews.show.own', { n: n.own }));
    if (n.camera) words.push(t('namedviews.show.camera', { n: n.camera }));
    if (n.busy) words.push(t('namedviews.show.busy', { n: n.busy }));
    status(words.length ? t('namedviews.show.done', { name: view.name, list: words.join(', ') }) : t('namedviews.show.none'), !words.length);
    return n;
  }
  return { saveFile, loadFile, copyFrom, add, readText, others, showAll };
}

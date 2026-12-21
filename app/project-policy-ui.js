/* SPDX-License-Identifier: Apache-2.0 */
/**
 * project-policy-ui.js — 0.16 MW.1080: the design policy of a Documents project folder (project-policy.js) in PartCraft.
 *   mountProjectPolicy({ ST, el, t, ask, status, settings, getGrid, unitName }) → { rec(), block(), refresh(), beforeCheckin(rec), opened() }
 *   rec()            the folder's policy record (suggested or required) or null: New and Close start from it
 *   block()          the block under the New designs buttons (only while a project folder is chosen)
 *   refresh()        read the file again (the folder may have changed)
 *   beforeCheckin()  the Documents panel asks it before a design that is open is checked in: true to go on
 *   opened()         a design was opened from the folder: look at once
 * Nothing is applied by itself: the person presses Apply policy. Saving is never blocked.
 */
import * as PP from './project-policy.js';
import * as N from './new-design-defaults.js';
import { readMaterial } from './bom.js';
import { setPrintClearance } from './threads.js';

export function mountProjectPolicy({ ST, el, t, ask, status, settings, getGrid, unitName }) {
  const cur = { sig: '', kind: 'none', policy: null, fsx: null, folder: '' };   // kind: nofolder | cloud | none | ok | bad
  let line = null, dismissed = '', lastShown = '';
  const fsxOf = () => ST.vaultUi?.state?.fsx || null;
  const folderName = () => ST.vaultUi?.state?.folder || '';
  const who = () => ST.vaultUi?.state?.who?.user || '';

  async function refresh() {
    const fsx = fsxOf();
    let kind = 'nofolder', policy = null;
    if (fsx) {
      if (fsx.kind === 'cloud') kind = 'cloud';
      else {
        try {
          const bytes = await fsx.read(PP.FILE);
          if (!bytes) kind = 'none';
          else { policy = PP.readPolicy(bytes); kind = policy ? 'ok' : 'bad'; }
        } catch { kind = 'bad'; }
      }
    }
    const sig = kind + '|' + folderName() + '|' + (policy ? JSON.stringify(policy) : '');
    const changed = sig !== cur.sig;
    Object.assign(cur, { sig, kind, policy, fsx, folder: folderName() });
    if (changed) { dismissed = ''; lastShown = ''; ST.redrawProps?.(); }
    checkLine();
    return cur;
  }

  const rec = () => (cur.kind === 'ok' ? cur.policy.defaults : null);

  // ---- the design against a required policy
  const env = () => ({ grid: getGrid(), settings });
  const mine = () => (cur.kind === 'ok' && cur.policy.mode === 'required' && ST.mode !== 'assembly' && ST.part ? PP.differs(PP.diff(ST.part, cur.policy.defaults, env())) : []);
  const inFolder = () => { const r = ST.vaultRef; return !!r && !!cur.folder && r.folder === cur.folder; };
  function lineWords(list) {
    const w = list.slice(0, 2).map((d) => PP.diffWords(d, { t, unit: unitName }));
    return w.join('; ') + (list.length > 2 ? ' ' + t('ndd.pol.more', { n: list.length - 2 }) : '');
  }
  function checkLine() {
    const list = inFolder() ? mine() : [];
    const sig = list.map((d) => d.key).join(',');
    if (!list.length) { dismissed = ''; lastShown = ''; hideLine(); return; }
    if (dismissed === sig) { hideLine(); return; }
    if (lastShown === sig && line && !line.hidden) return;
    lastShown = sig;
    showLine(t('ndd.pol.line', { list: lineWords(list) }));
  }
  function hideLine() { if (line) { line.hidden = true; line.replaceChildren(); } }
  function showLine(text) {
    if (!line) {
      line = el('div', { className: 'pc-note pc-policy-line', role: 'status', dataset: { policyNotice: '' }, style: 'margin:.25rem .5rem;display:flex;gap:.5rem;align-items:center;flex-wrap:wrap' });
      const anchor = document.querySelector('[data-status]');
      if (anchor && anchor.parentElement) anchor.insertAdjacentElement('afterend', line); else document.body.append(line);
    }
    line.hidden = false;
    line.replaceChildren(el('span', { dataset: { policyNoticeText: '' } }, text),
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { policyNoticeApply: '' }, onclick: () => applyPolicy() }, t('ndd.pol.apply_short')),
      el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { policyNoticeLater: '' }, onclick: () => { dismissed = lastShown; hideLine(); } }, t('ndd.pol.later')));
  }
  function applyPolicy() {
    const r = rec();
    if (!r) return;
    ST.newDesign.applyRec(r, 'ndd.pol.undo', 'ndd.pol.status.applied');
    dismissed = ''; lastShown = ''; checkLine();
  }

  // ---- check-in from Documents
  async function beforeCheckin() {
    await refresh();
    const list = mine();
    if (!list.length) return true;
    const ch = await ask({ title: t('ndd.pol.ci_h'), text: t('ndd.pol.ci_ask', { list: list.map((d) => PP.diffWords(d, { t, unit: unitName })).join('; ') }),
      buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['anyway', t('ndd.pol.ci_anyway'), 'pc-btn btn-line btn-xs-cc'], ['apply', t('ndd.pol.ci_apply'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    if (ch === 'apply') { applyPolicy(); return true; }
    return ch === 'anyway';
  }

  // ---- saving and removing
  const failed = (e) => status(t('ndd.pol.status.write_failed', { why: String(e?.message || e || '') }), true);
  async function save() {
    await refresh();
    const fsx = cur.fsx;
    if (!fsx || cur.kind === 'cloud') return;
    if (cur.kind === 'ok' || cur.kind === 'bad') {
      const c = await ask({ title: t('ndd.pol.replace_h'), text: t(cur.kind === 'ok' ? 'ndd.pol.replace_ask' : 'ndd.pol.replace_bad'), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['replace', t('ndd.pol.replace'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
      if (c !== 'replace') return;
    }
    const mode = await ask({ title: t('ndd.pol.mode_h'), text: t('ndd.pol.mode_ask'), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['suggested', t('ndd.pol.mode_suggested'), 'pc-btn btn-line btn-xs-cc'], ['required', t('ndd.pol.mode_required'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    if (mode !== 'suggested' && mode !== 'required') return;
    try {
      const defaults = N.take(ST.part, env());
      await fsx.write(PP.FILE, PP.policyText({ mode, by: who(), defaults }));
    } catch (e) { failed(e); return; }
    await refresh();
    status(t('ndd.pol.status.saved', { mode: t('ndd.pol.' + mode) }));
  }
  async function remove() {
    if (!cur.fsx) return;
    const c = await ask({ title: t('ndd.pol.remove_h'), text: t('ndd.pol.remove_ask'), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['remove', t('ndd.pol.remove'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    if (c !== 'remove') return;
    try { await cur.fsx.remove(PP.FILE); } catch (e) { failed(e); return; }
    await refresh();
    status(t('ndd.pol.status.removed'));
  }

  // ---- the block
  function block() {
    if (!cur.fsx) return null;
    const btn = (words, fn, data, off = false) => { const b = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', disabled: off, dataset: data }, words); b.addEventListener('click', fn); return b; };
    const k = cur.kind;
    let words;
    if (k === 'cloud') words = t('ndd.pol.cloud', { folder: cur.folder });
    else if (k === 'bad') words = t('ndd.pol.bad', { folder: cur.folder });
    else if (k === 'ok') {
      const p = cur.policy, d = p.at ? new Date(p.at) : null;
      words = t('ndd.pol.is', { folder: cur.folder, mode: t('ndd.pol.' + p.mode), who: p.by || t('ndd.pol.unknown'), date: d && !Number.isNaN(+d) ? d.toLocaleDateString() : t('ndd.pol.unknown') });
    } else words = t('ndd.pol.none_in', { folder: cur.folder });
    const noFiles = k === 'cloud';
    return el('div', { className: 'pc-block', dataset: { policyBlock: '', policyState: k, policyMode: k === 'ok' ? cur.policy.mode : '' } },
      el('p', { className: 'pc-props-sub' }, t('ndd.pol.title')),
      el('p', { className: 'pc-note', dataset: { policyLine: '' } }, words),
      ...(noFiles ? [] : [el('div', { className: 'pc-actions' },
        btn(t('ndd.pol.save'), save, { policySave: '' }),
        btn(t('ndd.pol.apply'), applyPolicy, { policyApply: '' }, k !== 'ok'),
        btn(t('ndd.pol.remove'), remove, { policyRemove: '' }, k !== 'ok' && k !== 'bad'))]),
      ...(k === 'ok' ? [el('p', { className: 'pc-note', dataset: { policyNew: '' } }, t('ndd.pol.new_from'))] : []),
      el('p', { className: 'pc-note' }, t('ndd.pol.note')));
  }

  // the folder is chosen in Documents: look again when it changes, and keep the line true after an Undo
  setInterval(() => { if (ST.vaultUi) refresh().catch(() => {}); }, 1500);
  return { rec, block, refresh, beforeCheckin, opened: () => { dismissed = ''; lastShown = ''; return refresh(); }, state: cur };
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * open-link-ui.js: ?open=<address> and File › Open from a web address (0.14 MW.292). The reader and the guarded fetch are open-link.js.
 *   mountOpenLink({ ST, ask, status, el, confirmDiscard, openFile, busy })
 *     → { receive(), openAddress(text?), trusted(), forget() }
 * Nothing is fetched before the person has said yes (or the site is on the list of sites they said not to ask about again on this
 * computer); no HEAD request. The bytes go to the same open path as a dropped file, so the same readers and limits apply. The opened
 * model is untitled: no address is kept as a place to save to.
 */
import * as OL from './open-link.js';
import { t } from './i18n.js';

const KEY = 'partcraft.openLinkSites';
const word = (e) => t('openlink.err.' + (e && e.code ? e.code : 'blocked'), e && e.vars ? e.vars : {});

export function mountOpenLink(h) {
  const { ST, ask, status, el } = h;
  const trusted = () => { try { return OL.readTrusted(localStorage.getItem(KEY)); } catch { return []; } };
  const trust = (site) => { try { localStorage.setItem(KEY, JSON.stringify([...new Set([...trusted(), site])])); } catch { /* this visit only */ } };
  const forget = () => { try { localStorage.removeItem(KEY); } catch { /* nothing stored */ } status(t('openlink.forgot')); };

  /** Take the parameters out of the address bar, whatever the answer. */
  function clean() {
    try {
      const u = new URLSearchParams(location.search); u.delete(OL.QUERY); u.delete(OL.QUERY_VIEW);
      history.replaceState(null, '', location.pathname + (u.toString() ? '?' + u : '') + (location.hash || ''));
    } catch { /* an odd page */ }
  }

  async function question(p) {
    const site = OL.siteOf(p.url);
    const box = el('input', { type: 'checkbox', name: 'ol-trust' });
    const body = el('div', {},
      el('p', {}, t('openlink.q.text')),
      el('p', { style: 'word-break:break-all' }, el('code', { dataset: { openLinkAddress: '' } }, p.url)),
      el('p', {}, t('openlink.q.site') + ' ', el('strong', { dataset: { openLinkSite: '' } }, site)),
      el('label', {}, box, ' ' + t('openlink.q.trust')));
    const r = await ask({ title: t('openlink.q.title'), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['open', t('openlink.q.open'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    if (r !== 'open') return false;
    if (box.checked) trust(site);
    return true;
  }

  function applyView(name) {
    if (!name) return;
    const v = String(name).toLowerCase();
    if (OL.STANDARD_VIEWS.includes(v)) { ST.view.view(v); return; }
    const hit = (ST.part?.savedViews || []).find((s) => String(s.name).toLowerCase() === v);
    if (hit && ST.namedViews) ST.namedViews.go(hit.id); else status(t('openlink.noview', { name }));
  }

  /** Ask (unless the site is trusted), fetch, open. → true when a model was opened. */
  async function run(p) {
    const site = OL.siteOf(p.url);
    if (!trusted().includes(site) && !(await question(p))) return false;
    if (!(await h.confirmDiscard())) return false;
    let got;
    try {
      got = await h.busy({ title: t('openlink.busy', { name: p.name }), delayMs: 200 }, async (job) => {
        job.stage(site);
        return OL.fetchBounded(p.url, { signal: job.signal, onProgress: (n, total) => { job.count(total ? Math.round(n / 1048576 * 10) / 10 + ' / ' + Math.round(total / 1048576 * 10) / 10 + ' MB' : Math.round(n / 1048576 * 10) / 10 + ' MB'); job.progress(total ? n / total : null); } });
      });
    } catch (e) {
      if (e && e.code === 'aborted') { status(t('openlink.cancelled')); return false; }
      status(t('openlink.failed', { why: word(e) }), true); return false;
    }
    const f = new File([got.bytes], got.name, { type: 'application/octet-stream' });
    const was = ST.part;
    await h.openFile(f);
    if (ST.part !== was) ST.saveTarget = null;   // nothing remembers the address as a place to save to; a part still in front keeps its own file
    applyView(p.view);
    return true;
  }

  /** The page address: ?open=…, read once after the app is ready. Not when a live session or a BimCraft link is in the address. */
  async function receive() {
    const s = location.search || '';
    const q = new URLSearchParams(s);
    if (!q.has(OL.QUERY)) return false;
    if (/[#&?]live=/.test(location.hash + s) || q.has('partlink')) return false;
    const p = OL.parseOpenLink(s, location.hash);
    clean();
    if (!p) return false;
    if (p.refused) { status(t('openlink.failed', { why: word({ code: p.refused }) }), true); return false; }
    return run(p);
  }

  /** File › Open from a web address: one field. */
  async function openAddress(text = null) {
    let addr = text;
    if (addr == null) {
      const input = el('input', { type: 'text', name: 'ol-address', placeholder: 'https://', style: 'width:100%', dataset: { openLinkField: '' }, autocomplete: 'off', spellcheck: false });
      const r = await ask({ title: t('openlink.menu.title'), body: el('div', {}, el('p', {}, t('openlink.menu.text')), input), buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['go', t('openlink.menu.go'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
      if (r !== 'go') return false;
      addr = input.value;
    }
    const p = OL.parseAddress(addr);
    if (p.refused) { status(t('openlink.failed', { why: word({ code: p.refused }) }), true); return false; }
    return run(p);
  }

  document.addEventListener('click', (e) => { if (e.target.closest?.('[data-open-link-clear]')) forget(); });
  return { receive, openAddress, trusted, forget };
}

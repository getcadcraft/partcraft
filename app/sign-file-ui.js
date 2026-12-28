/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sign-file-ui.js — the card Sign and check files (View › Views, MW.1445): sign any file with a key kept in this browser, check a
 * file against its signature file, and keep the list of signers you know. Keys and records are sign-file.js; keeping them is
 * sign-file-store.js. Nothing is sent anywhere and the signed file is never changed.
 *
 *   mountSignFile({ el, t, ask, root, download, part(), isAssembly() }) → { open(), close() }
 */
import * as S from './sign-file.js';
import { signStore } from './sign-file-store.js';
import { findBySha, sha256Hex } from './export-record.js';
import { locale } from './i18n.js';

export function mountSignFile({ el, t, ask, root, download, part, isAssembly, store = signStore() }) {
  const st = { me: null, print: '', known: [], file: null, sig: null, result: null, exported: null, note: '', busy: false, fold: false };
  let dlg = null;

  const when = (iso) => {
    const d = new Date(iso);
    if (!iso || Number.isNaN(d.getTime())) return '';
    try { return new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeStyle: 'short' }).format(d); } catch { return d.toLocaleString(); }
  };

  async function load() {
    try {
      st.me = (await store.get('me')) || null;
      st.known = S.cleanKnown(await store.get('known'));
      st.print = st.me ? await S.keyPrint(await S.publicJwk(st.me.pair)) : '';
    } catch (e) {
      console.warn(e);
      st.me = null; st.known = []; st.print = '';
      st.note = t('sign.err.store');
    }
  }

  /** One action at a time; what went wrong is said on the card. */
  async function act(fn) {
    if (st.busy) return;
    st.busy = true; st.note = ''; render();
    try { await fn(); } catch (e) {
      if (e?.message === 'unavailable') st.note = t('sign.err.store');
      else if (e?.message === 'big') st.note = t('sign.err.big');
      else if (e?.name === 'NotReadableError' || e?.name === 'NotFoundError') st.note = t('sign.err.read');
      else { console.error(e); st.note = t('sign.err.failed'); }
    }
    st.busy = false; render();
  }

  const bytesOf = async (file) => {
    if (file.size > S.MAX_HASH_BYTES) throw new Error('big');
    return new Uint8Array(await file.arrayBuffer());
  };
  const textOf = async (file) => (file.size > S.MAX_TEXT ? '' : file.text());

  async function askName() {
    const input = el('input', { type: 'text', className: 'pc-input', maxLength: S.MAX_NAME, autocomplete: 'name', 'data-sign-name': '' });
    const body = el('div', {}, el('label', { className: 'pc-sign-field' }, el('span', {}, t('sign.name.label')), input), el('p', { className: 'pc-note' }, t('sign.name.key')));
    const asked = ask({ title: t('sign.name.title'), body, buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['ok', t('sign.name.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); input.closest('dialog')?.querySelector('button[data-key="ok"]')?.click(); } });
    input.focus();
    if (await asked !== 'ok') return null;
    return S.cleanName(input.value);
  }

  const signFile = (file) => act(async () => {
    const bytes = await bytesOf(file);
    await load();
    if (!st.me) {
      const name = await askName();
      if (name === null) return;
      if (!name) { st.note = t('sign.err.name'); return; }
      // the key is kept before anything is signed with it: a signature by a key that is gone could never be repeated
      st.me = await store.add('me', { pair: await S.makeKey(), name, at: new Date().toISOString() });
      st.print = await S.keyPrint(await S.publicJwk(st.me.pair));
    }
    const rec = await S.signBytes(st.me.pair, { name: file.name, bytes, signer: st.me.name });
    const out = file.name + '.sig.json';
    download(S.signatureText(rec), out, 'application/json', false);
    st.note = t('sign.saved', { file: out });
  });

  const saveCard = () => act(async () => {
    const card = await S.signerCard(st.me.name, await S.publicJwk(st.me.pair));
    const out = (st.me.name.replace(/[\\/:*?"<>|]+/g, '_') || 'signer') + '.signer.json';
    download(S.signatureText(card), out, 'application/json', false);
    st.note = t('sign.saved', { file: out });
  });

  const myCard = async () => (st.me ? [await S.signerCard(st.me.name, await S.publicJwk(st.me.pair))] : []);

  async function judge() {
    st.result = null; st.exported = null;
    if (!st.file || !st.sig) return;
    const bytes = await bytesOf(st.file);
    const rec = S.readSignature(await textOf(st.sig));
    st.result = await S.check(rec, bytes, [...await myCard(), ...st.known]);
    if (!isAssembly() && part()?.exportRecord) st.exported = findBySha(part(), await sha256Hex(bytes));
  }

  /** `as`: 'file' | 'sig' when a chooser says which it is; without it the two are told apart by what is in them. */
  const takeFiles = (files, as) => act(async () => {
    const list = [...files];
    if (!list.length) return;
    if (as) st[as] = list[0];
    else {
      for (const f of list.slice(0, 2)) {
        if (S.looksSignature(await textOf(f))) st.sig = f;
        else st.file = f;
      }
    }
    await load();
    await judge();
  });

  const addSigner = (card) => act(async () => {
    await load();
    const list = S.addKnown(st.known, card);
    if (!list) { st.note = t('sign.err.full', { n: S.MAX_KNOWN }); return; }
    await store.set('known', list);
    st.known = list;
    await judge();
  });

  async function confirmAdd(card) {
    const key = await ask({ title: t('sign.add.title'), body: el('div', {}, el('p', { className: 'pc-note' }, t('sign.add.ask', { name: card.name })), el('p', { className: 'pc-sign-print' }, S.showPrint(card.print))),
      buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['add', t('sign.add.ok'), 'pc-btn btn-plot btn-xs-cc is-primary']] });
    if (key === 'add') await addSigner(card);
  }

  const addCardFile = async (file) => {
    let card = null;
    await act(async () => { card = await S.readCard(await textOf(file)); if (!card) st.note = t('sign.err.card'); });
    if (card) await confirmAdd(card);
  };

  async function remove(k) {
    const key = await ask({ title: t('sign.remove.title'), body: el('p', { className: 'pc-note' }, t('sign.remove.ask', { name: k.name })),
      buttons: [['cancel', t('app.btn.cancel'), 'pc-btn btn-line btn-xs-cc'], ['remove', t('sign.remove'), 'pc-btn btn-line btn-danger btn-xs-cc is-danger']] });
    if (key !== 'remove') return;
    await act(async () => {
      await load();
      const list = S.removeKnown(st.known, k.print);
      await store.set('known', list);
      st.known = list;
      await judge();
    });
  }

  const btn = (label, attr, onclick, cls = 'pc-btn btn-line btn-xs-cc pc-btn-sm') => el('button', { type: 'button', className: cls, [attr]: '', disabled: st.busy, onclick }, label);
  const chooser = (key, multiple, take) => {
    const input = el('input', { type: 'file', hidden: true, multiple, 'data-sign-input': key });
    input.addEventListener('change', () => { const files = [...input.files]; input.value = ''; if (files.length) take(files); });
    return input;
  };

  // i18n-keys: sign.v.known sign.v.unknown sign.v.changed sign.v.bad
  function verdict() {
    const r = st.result;
    if (!r) return [];
    const name = r.knownAs ?? r.signer?.name ?? '';
    const out = [el('p', { className: 'pc-sign-verdict is-' + r.result, role: 'status', 'data-sign-verdict': r.result }, t('sign.v.' + r.result, { name }))];
    if (r.signer) {
      out.push(el('dl', { className: 'pc-sign-facts' },
        el('dt', {}, t('sign.fact.name')), el('dd', { 'data-sign-signer': '' }, r.signer.name),
        el('dt', {}, t('sign.fact.print')), el('dd', { className: 'pc-sign-print', 'data-sign-print': '' }, S.showPrint(r.signer.print)),
        el('dt', {}, t('sign.fact.time')), el('dd', { 'data-sign-time': '' }, when(r.at))));
      if (r.knownAs !== null && r.knownAs !== r.signer.name) out.push(el('p', { className: 'pc-note' }, t('sign.listed_as', { listed: r.knownAs, name: r.signer.name })));
      if (r.result === 'changed' && r.knownAs === null) out.push(el('p', { className: 'pc-note' }, t('sign.not_listed')));
    }
    if (st.exported) out.push(el('p', { className: 'pc-note', 'data-sign-export': '' }, t('sign.export_line', { date: when(st.exported.at) })));
    if (r.result === 'unknown') out.push(el('div', { className: 'pc-actions' }, btn(t('sign.add'), 'data-sign-add', () => confirmAdd({ app: S.APP, kind: 'signer', version: S.VERSION, ...r.signer }))));
    return out;
  }

  function render() {
    if (!dlg) return;
    const checkIn = chooser('check', true, (f) => takeFiles(f));
    const signIn = chooser('sign', false, (f) => signFile(f[0]));
    const fileIn = chooser('file', false, (f) => takeFiles(f, 'file'));
    const sigIn = chooser('sig', false, (f) => takeFiles(f, 'sig'));
    const cardIn = chooser('card', false, (f) => addCardFile(f[0]));
    const slot = (label, file, input, choose, attr) => el('div', { className: 'pc-sign-slot' }, el('span', { className: 'pc-sign-k' }, label),
      el('span', { className: 'pc-sign-file', [attr]: '' }, file ? file.name : t('sign.no_file')), btn(choose, attr + '-choose', () => input.click()));
    const fold = el('details', { className: 'pc-sign-known', 'data-sign-known': '', open: st.fold },
      el('summary', {}, t('sign.known.fold', { n: st.known.length })),
      el('ul', {}, ...st.known.map((k) => el('li', { 'data-sign-known-line': '' },
        el('span', { className: 'pc-sign-file' }, k.name),
        el('span', { className: 'pc-sign-print' }, S.showPrint(k.print)),
        el('span', { className: 'pc-muted' }, t('sign.known.added', { date: when(k.added) })),
        btn(t('sign.remove'), 'data-sign-remove', () => remove(k))))),
      el('div', { className: 'pc-actions' }, btn(t('sign.known.add'), 'data-sign-card-add', () => cardIn.click())));
    fold.addEventListener('toggle', () => { st.fold = fold.open; });
    const had = dlg.contains(document.activeElement) ? [...dlg.querySelectorAll('button')].indexOf(document.activeElement) : -1;
    dlg.replaceChildren(
      el('div', { className: 'pc-dialog-head' }, el('h2', { className: 'pc-h', id: 'pc-sign-h' }, t('sign.title'))),
      el('div', { className: 'pc-dialog-text pc-sign-body' },
        el('p', { className: 'pc-note' }, t('sign.intro')),
        el('div', { className: 'pc-actions' }, btn(t('sign.sign'), 'data-sign-sign', () => signIn.click(), 'pc-btn btn-plot btn-xs-cc pc-btn-sm is-primary'),
          btn(t('sign.check'), 'data-sign-check', () => checkIn.click())),
        st.me ? el('p', { className: 'pc-note' }, el('span', { 'data-sign-me': '' }, t('sign.me', { name: st.me.name, print: S.showPrint(st.print) })), ' ', btn(t('sign.card.save'), 'data-sign-card', saveCard)) : null,
        st.note ? el('p', { className: 'pc-note', role: 'status', 'data-sign-note': '' }, st.note) : null,
        st.file || st.sig ? slot(t('sign.slot.file'), st.file, fileIn, t('sign.choose.file'), 'data-sign-slot-file') : null,
        st.file || st.sig ? slot(t('sign.slot.sig'), st.sig, sigIn, t('sign.choose.sig'), 'data-sign-slot-sig') : null,
        ...verdict(),
        fold,
        signIn, checkIn, fileIn, sigIn, cardIn),
      el('div', { className: 'pc-dialog-foot' }, el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', 'data-sign-close': '', onclick: close }, t('sign.close'))));
    if (had >= 0) { const b = dlg.querySelectorAll('button')[had]; if (b && !b.disabled) b.focus(); }
  }

  function close() { dlg?.close(); }

  async function open() {
    if (dlg) return;
    const back = document.activeElement;
    dlg = el('dialog', { className: 'pc-dialog pc-sign', 'aria-labelledby': 'pc-sign-h', 'data-sign': '' });
    dlg.addEventListener('close', () => { dlg.remove(); dlg = null; if (back?.isConnected) back.focus?.({ preventScroll: true }); });
    Object.assign(st, { file: null, sig: null, result: null, exported: null, note: '' });
    root.append(dlg);
    render();
    dlg.showModal();
    await load();
    render();
  }

  return { open, close };
}

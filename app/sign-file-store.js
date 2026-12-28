/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — codes only; the words come from sign-file-ui.js. */
/**
 * sign-file-store.js — where the signing key and the signers a person knows are kept (MW.1445): IndexedDB database
 * cadcraft-signing, one store. A CryptoKey is stored as it is, so the private half never has to leave WebCrypto.
 *   'me'    { pair, name, at }      'known'   [signer card with .added]
 * get(k) → value | undefined · set(k, v) · add(k, v) → the value already there, else v (one transaction: two tabs make one key).
 * Every call rejects with Error('unavailable') when the browser keeps nothing (some private windows).
 */
const DB = 'cadcraft-signing';
const STORE = 'kv';

export function signStore(idb = (typeof indexedDB !== 'undefined' ? indexedDB : null)) {
  let db = null;
  const gone = () => new Error('unavailable');
  const open = () => db ? Promise.resolve(db) : new Promise((res, rej) => {
    let r;
    try { r = idb.open(DB, 1); } catch { rej(gone()); return; }
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE); };
    r.onsuccess = () => { db = r.result; db.onversionchange = () => { db.close(); db = null; }; res(db); };
    r.onerror = r.onblocked = () => rej(gone());
  });
  const run = async (mode, fn) => {
    const d = await open();
    return new Promise((res, rej) => {
      let out, t;
      try { t = d.transaction(STORE, mode); fn(t.objectStore(STORE), (v) => { out = v; }); } catch { rej(gone()); return; }
      t.oncomplete = () => res(out); t.onerror = t.onabort = () => rej(gone());
    });
  };
  return {
    get: (k) => run('readonly', (s, done) => { const r = s.get(k); r.onsuccess = () => done(r.result); }),
    set: (k, v) => run('readwrite', (s) => { s.put(v, k); }),
    add: (k, v) => run('readwrite', (s, done) => { const r = s.get(k); r.onsuccess = () => { if (r.result !== undefined) done(r.result); else { s.put(v, k); done(v); } }; }),
  };
}

/** The same three calls in memory (tests). */
export function memoryStore() {
  const m = new Map();
  return { get: async (k) => m.get(k), set: async (k, v) => { m.set(k, v); }, add: async (k, v) => { if (!m.has(k)) m.set(k, v); return m.get(k); } };
}

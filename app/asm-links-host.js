/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-links-host.js — finding a linked part's file again (0.14 MW.359). The rules are asm-links.js; this is the thin side that touches
 * files, and it takes everything it needs as arguments so a test can give it fakes.
 *
 *   createLinkHost({ fileHost, store, desktop }) → { choose(), read(file, { ask }) → answer, forget(file), kind }
 *   fileHost  the app's file host (openFile → HostFile with .path in Studio, .handle in Chromium)
 *   store     { get(key), put(key, handle), del(key) }: the handles of a browser, kept between sessions (linkStore() for IndexedDB)
 *   desktop   Studio's bridge ({ readFile(path), stat(path) }) or null
 *   choose({ types }) → { file, text, size, at } | null                 the person picks the file; remembered for next time
 *   read(file, { ask }) → { text, size, at } | { missing: true } | { denied: true } | { unavailable: true }
 *       Studio: by the saved path through the bridge the Documents panel uses (no new native call).
 *       A browser: the kept handle; the browser asks for permission only on a click, so without `ask` a handle that needs it answers
 *       { denied: true } ("no access yet") and with `ask` (a click on Check links) the browser's prompt is shown once.
 *       Nothing here polls: the page calls read() on open, on focus and on the button.
 */
export function linkStore(factory = globalThis.indexedDB) {
  const mem = new Map();
  if (!factory) return { kind: 'memory', async get(k) { return mem.get(k) || null; }, async put(k, h) { mem.set(k, h); }, async del(k) { mem.delete(k); } };
  let dbp = null;
  const open = () => dbp || (dbp = new Promise((resolve, reject) => {
    const req = factory.open('cadcraft-partcraft-links', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('handles');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { dbp = null; reject(req.error); };
  }));
  const run = async (mode, fn) => {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('handles', mode); let out;
      try { out = fn(tx.objectStore('handles')); } catch (e) { reject(e); return; }
      tx.oncomplete = () => resolve(out && 'result' in out ? out.result : null);
      tx.onerror = () => reject(tx.error);
    });
  };
  return { kind: 'indexeddb', get: (k) => run('readonly', (s) => s.get(k)).catch(() => null), put: (k, h) => run('readwrite', (s) => s.put(h, k)).catch(() => {}), del: (k) => run('readwrite', (s) => s.delete(k)).catch(() => {}) };
}

export function createLinkHost({ fileHost, store = linkStore(null), desktop = null }) {
  const kind = desktop && typeof desktop.readFile === 'function' ? 'studio' : 'browser';
  const decode = (bytes) => new TextDecoder().decode(bytes);
  return {
    kind,
    async choose({ types = [{ description: 'PartCraft part', extensions: ['.json'] }] } = {}) {   // i18n-ignore: a file type label the OS shows
      const [f] = await fileHost.openFile({ types });
      if (!f) return null;
      const text = await f.text();
      const file = f.path || f.name;
      if (!f.path && f.handle) await store.put(file, f.handle);
      return { file, text, size: f.size ?? text.length, at: f.lastModified ? new Date(f.lastModified).toISOString() : '' };
    },
    async read(file, { ask = false } = {}) {
      try {
        if (kind === 'studio') {
          if (typeof desktop.stat === 'function' && !(await desktop.stat(file).catch(() => null))) return { missing: true };
          const bytes = await desktop.readFile(file);
          return { text: decode(bytes), size: bytes.length, at: '' };
        }
        const h = await store.get(file);
        if (!h) return { unavailable: true };   // no handle: the person picks the file as before
        if (typeof h.queryPermission === 'function') {
          let p = await h.queryPermission({ mode: 'read' });
          if (p !== 'granted' && ask && typeof h.requestPermission === 'function') p = await h.requestPermission({ mode: 'read' });
          if (p !== 'granted') return { denied: true };
        }
        const f = await h.getFile();
        return { text: await f.text(), size: f.size, at: f.lastModified ? new Date(f.lastModified).toISOString() : '' };
      } catch (e) {
        if (e && (e.name === 'NotFoundError' || e.code === 'ENOENT' || /not.?found|no such file/i.test(e.message || ''))) return { missing: true };
        if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) return { denied: true };
        return { missing: true };
      }
    },
    forget: (file) => store.del(file),
    remember: (file, handle) => store.put(file, handle),
  };
}

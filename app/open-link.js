/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: every result carries a `code`; open-link-ui.js words it through the app's t() */
/**
 * open-link.js: open a model from a web address (0.14 MW.292). Pure and DOM-free; the question and the menu are open-link-ui.js.
 *
 *   parseOpenLink(search, hash?) → { url, view, name } | { refused: code }  | null (no ?open= at all)
 *   siteOf(url)                  → the origin shown to the person ('' when it is not an address)
 *   fetchBounded(url, { limit, fetchFn, onProgress, signal }) → { bytes: Uint8Array, name } or throws OpenLinkError(code)
 *   readLimited(response, limit, onProgress) → Uint8Array: the size guard (Content-Length first, then while the stream is read)
 *
 * Codes: 'scheme' (not https), 'credentials' (user:pass@), 'long', 'bad' (not an address), 'blocked' (the site did not allow it, or no network),
 * 'status' (the site answered with an error), 'toolarge', 'aborted'.
 * Rules: only https: (and http://localhost / 127.0.0.1 for tests); no cookies, no account token (credentials 'omit'), no referrer; no HEAD request.
 */
export const LIMIT = 250 * 1024 * 1024;   // bytes; the app has no wider open limit than this
export const MAX_ADDRESS = 2048;
export const MAX_NAME = 120;
export const QUERY = 'open', QUERY_VIEW = 'view';
export const STANDARD_VIEWS = ['front', 'back', 'top', 'bottom', 'left', 'right', 'iso'];

export class OpenLinkError extends Error { constructor(code, vars = {}) { super(code); this.code = code; this.vars = vars; } }

const isLocal = (u) => u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '[::1]');

/** The last path piece, decoded and cleaned (no controls, no path marks, at most MAX_NAME characters, the ending kept). */
export function nameOf(u) {
  let last = String(u.pathname || '').split('/').filter(Boolean).pop() || '';
  try { last = decodeURIComponent(last); } catch { /* keep it as it is */ }
  last = last.replace(/[\u0000-\u001f\u007f\\/:*?"<>|]/g, '').replace(/^\.+/, '').trim();
  if (last.length > MAX_NAME) { const m = /(\.[A-Za-z0-9]{1,12}(\.json)?)$/.exec(last); const end = m ? m[1] : ''; last = last.slice(0, MAX_NAME - end.length) + end; }
  return last || 'download';
}

export function siteOf(url) {
  try { const u = new URL(url); return u.origin === 'null' ? '' : u.origin; } catch { return ''; }
}

export function parseOpenLink(search = '', hash = '') {
  let q;
  try { q = new URLSearchParams(String(search || '')); } catch { return null; }
  if (!q.has(QUERY)) return null;
  const raw = String(q.get(QUERY) || '').trim();
  if (!raw) return { refused: 'bad' };
  if (raw.length > MAX_ADDRESS) return { refused: 'long' };
  let u;
  try { u = new URL(raw); } catch { return { refused: 'bad' }; }
  if (u.protocol !== 'https:' && !isLocal(u)) return { refused: 'scheme' };
  if (u.username || u.password) return { refused: 'credentials' };
  const view = String(q.get(QUERY_VIEW) || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 80) || null;
  return { url: u.href, view, name: nameOf(u) };
}

/** What a typed address (File › Open from a web address) means: the same rules as the link. */
export function parseAddress(text) {
  const raw = String(text || '').trim();
  if (!raw) return { refused: 'bad' };
  return parseOpenLink('?' + QUERY + '=' + encodeURIComponent(raw));
}

/** Read a Response's body, never more than `limit` bytes: Content-Length is checked first, the stream is counted while it is read. */
export async function readLimited(res, limit = LIMIT, onProgress = null, signal = null) {
  const declared = Number(res.headers?.get?.('content-length'));
  const total = Number.isFinite(declared) && declared > 0 ? declared : 0;
  if (total > limit) { try { await res.body?.cancel?.(); } catch { /* closed */ } throw new OpenLinkError('toolarge', { mb: Math.round(limit / 1048576) }); }
  const reader = res.body?.getReader?.();
  if (!reader) {   // no stream: the whole body, then the same check
    const all = new Uint8Array(await res.arrayBuffer());
    if (all.length > limit) throw new OpenLinkError('toolarge', { mb: Math.round(limit / 1048576) });
    onProgress?.(all.length, all.length);
    return all;
  }
  const parts = []; let got = 0;
  for (;;) {
    if (signal?.aborted) { try { await reader.cancel(); } catch { /* closed */ } throw new OpenLinkError('aborted'); }
    const { done, value } = await reader.read();
    if (done) break;
    got += value.length;
    if (got > limit) { try { await reader.cancel(); } catch { /* closed */ } throw new OpenLinkError('toolarge', { mb: Math.round(limit / 1048576) }); }
    parts.push(value); onProgress?.(got, total);
  }
  const out = new Uint8Array(got); let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

export async function fetchBounded(url, { limit = LIMIT, fetchFn = globalThis.fetch?.bind(globalThis), onProgress = null, signal = null } = {}) {
  const p = parseAddress(url);
  if (p.refused) throw new OpenLinkError(p.refused);
  let res;
  try { res = await fetchFn(p.url, { method: 'GET', credentials: 'omit', redirect: 'follow', referrerPolicy: 'no-referrer', cache: 'no-store', signal }); }
  catch (e) { if (signal?.aborted || e?.name === 'AbortError') throw new OpenLinkError('aborted'); throw new OpenLinkError('blocked'); }   // CORS and network failures read the same to a page
  if (!res.ok) throw new OpenLinkError('status', { status: res.status });
  try { return { bytes: await readLimited(res, limit, onProgress, signal), name: p.name }; }
  catch (e) { if (e instanceof OpenLinkError) throw e; if (signal?.aborted) throw new OpenLinkError('aborted'); throw new OpenLinkError('blocked'); }
}

/** The origins the person said not to ask about again: a clean list from stored text. */
export function readTrusted(text) {
  let v; try { v = JSON.parse(text || '[]'); } catch { return []; }
  return Array.isArray(v) ? [...new Set(v.filter((s) => typeof s === 'string' && /^https?:\/\/[^/\s]+$/.test(s)))].slice(0, 200) : [];
}

/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — DOM-free library: codes and records only; the words a person reads come from sign-file-ui.js (t()). */
/**
 * sign-file.js — sign a file with a key of your own, and check a signed file (MW.1445). DOM-free, WebCrypto only: ECDSA on P-256
 * with SHA-256. The private half of a key is made not extractable: nothing here can write it out.
 *
 *   makeKey() → CryptoKeyPair        publicJwk(pair) → { kty, crv, x, y }
 *   keyPrint(jwk) → SHA-256 hex of the public key      showPrint(print) → 'ab12 cd34 ef56 7890'
 *   cleanName(v) → the name as it is signed under ('' = not usable)
 *   signerCard(name, jwk) → { app, kind: 'signer', version, name, key, print }    readCard(text) → card | null
 *   signBytes(pair, { name, bytes, signer, at }) → signature record                signatureText(rec) → text
 *   readSignature(text) → record | null      looksSignature(text) → the text calls itself a signature file
 *   check(rec, bytes, known) → { result: 'known' | 'unknown' | 'changed' | 'bad', signer, at, knownAs }
 *   cleanKnown(v) → [card with .added]      addKnown(list, card, added)      removeKnown(list, print)
 *
 * The signature covers one line of text built by signedLine(): the version, the file's name, fingerprint and length, the signer's
 * name and key print and the time. `signer` in a check result is what the record says, with the print worked out here from its key.
 */
import { sha256Hex, MAX_HASH_BYTES } from './export-record.js';

export { MAX_HASH_BYTES };
export const VERSION = 1;
export const APP = 'PartCraft';
export const MAX_KNOWN = 200;
export const MAX_NAME = 80;
/** A signature file or a signer card is a few hundred bytes; nothing longer is read. */
export const MAX_TEXT = 8000;

const ALG = { name: 'ECDSA', namedCurve: 'P-256' };
const SIGN = { name: 'ECDSA', hash: 'SHA-256' };
const COORD = /^[A-Za-z0-9_-]{43}$/;
const HEX64 = /^[0-9a-f]{64}$/;
const SIG = /^[A-Za-z0-9+/]{86}==$/;   // the raw r and s, 64 bytes
const TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,3})?Z$/;
const subtle = () => globalThis.crypto.subtle;
const obj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

export function cleanName(v) {
  if (typeof v !== 'string') return '';
  // control characters and the marks that reorder text on screen have no place in a name a person compares
  const s = v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g, '').trim();
  return s.length <= MAX_NAME ? s : '';
}
const exactName = (v) => (typeof v === 'string' && v !== '' && cleanName(v) === v ? v : '');
const fileName = (v) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 255);

function cleanKey(k) {
  if (!obj(k) || k.d !== undefined || k.kty !== 'EC' || k.crv !== 'P-256') return null;
  if (typeof k.x !== 'string' || typeof k.y !== 'string' || !COORD.test(k.x) || !COORD.test(k.y)) return null;
  return { kty: 'EC', crv: 'P-256', x: k.x, y: k.y };
}

export const makeKey = () => subtle().generateKey(ALG, false, ['sign', 'verify']);

export async function publicJwk(pair) {
  const k = cleanKey(await subtle().exportKey('jwk', pair.publicKey));
  if (!k) throw new Error('key');
  return k;
}

export function keyPrint(jwk) {
  const k = cleanKey(jwk);
  if (!k) return Promise.reject(new Error('key'));
  return sha256Hex(JSON.stringify([k.crv, k.x, k.y]));
}

export const showPrint = (print) => String(print || '').slice(0, 16).replace(/(.{4})(?=.)/g, '$1 ');

export async function signerCard(name, jwk) {
  const n = cleanName(name), key = cleanKey(jwk);
  if (!n || !key) throw new Error(n ? 'key' : 'name');
  return { app: APP, kind: 'signer', version: VERSION, name: n, key, print: await keyPrint(key) };
}

function parse(text) {
  if (typeof text !== 'string' || text.length > MAX_TEXT) return null;
  try { const v = JSON.parse(text.replace(/^\ufeff/, '')); return obj(v) && v.app === APP && v.version === VERSION ? v : null; } catch { return null; }
}

export async function readCard(text) {
  const v = parse(text);
  if (!v || v.kind !== 'signer') return null;
  const name = exactName(v.name), key = cleanKey(v.key);
  if (!name || !key) return null;
  const print = await keyPrint(key);
  return v.print === print ? { app: APP, kind: 'signer', version: VERSION, name, key, print } : null;
}

const signedLine = (r) => JSON.stringify(['PartCraft signature', r.version, r.file.name, r.file.sha256, r.file.bytes, r.signer.name, r.signer.print, r.at]);

const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const encode = (s) => new TextEncoder().encode(s);

export async function signBytes(pair, { name, bytes, signer, at = new Date().toISOString() }) {
  const who = cleanName(signer);
  if (!who) throw new Error('name');
  if (bytes.byteLength > MAX_HASH_BYTES) throw new Error('big');
  const key = await publicJwk(pair);
  const rec = {
    app: APP, kind: 'signature', version: VERSION,
    file: { name: fileName(name), bytes: bytes.byteLength, sha256: await sha256Hex(bytes) },
    signer: { name: who, key, print: await keyPrint(key) },
    at,
  };
  rec.sig = b64(await subtle().sign(SIGN, pair.privateKey, encode(signedLine(rec))));
  return rec;
}

export const signatureText = (rec) => JSON.stringify(rec, null, 2) + '\n';

export const looksSignature = (text) => typeof text === 'string' && text.length <= MAX_TEXT && /"app"\s*:\s*"PartCraft"/.test(text) && /"kind"\s*:\s*"signature"/.test(text);

export function readSignature(text) {
  const v = parse(text);
  if (!v || v.kind !== 'signature' || !obj(v.file) || !obj(v.signer)) return null;
  const { file, signer, at, sig } = v;
  const key = cleanKey(signer.key), name = exactName(signer.name);
  if (!key || !name || typeof signer.print !== 'string' || !HEX64.test(signer.print)) return null;
  if (typeof file.name !== 'string' || fileName(file.name) !== file.name) return null;
  if (!Number.isSafeInteger(file.bytes) || file.bytes < 0 || file.bytes > MAX_HASH_BYTES) return null;
  if (typeof file.sha256 !== 'string' || !HEX64.test(file.sha256)) return null;
  if (typeof at !== 'string' || !TIME.test(at) || Number.isNaN(Date.parse(at)) || typeof sig !== 'string' || !SIG.test(sig)) return null;
  return { app: APP, kind: 'signature', version: VERSION, file: { name: file.name, bytes: file.bytes, sha256: file.sha256 }, signer: { name, key, print: signer.print }, at, sig };
}

export async function check(rec, bytes, known = []) {
  const out = (result, extra = {}) => ({ result, signer: null, at: null, knownAs: null, ...extra });
  const r = rec && readSignature(JSON.stringify(rec));
  if (!r) return out('bad');
  // first against the key inside the record; only then is that key looked up, by the print worked out here
  const print = await keyPrint(r.signer.key);
  if (print !== r.signer.print) return out('bad');
  let fits = false;
  try {
    const key = await subtle().importKey('jwk', r.signer.key, ALG, true, ['verify']);
    fits = await subtle().verify(SIGN, key, unb64(r.sig), encode(signedLine(r)));
  } catch { fits = false; }   // x and y that are no point on the curve
  if (!fits) return out('bad');
  let knownAs = null;
  for (const c of known) {
    const k = c && cleanKey(c.key), n = c && exactName(c.name);
    if (k && n && await keyPrint(k) === print) { knownAs = n; break; }
  }
  const signer = { name: r.signer.name, key: r.signer.key, print };
  const same = bytes.byteLength === r.file.bytes && await sha256Hex(bytes) === r.file.sha256;
  return out(!same ? 'changed' : knownAs !== null ? 'known' : 'unknown', { signer, at: r.at, knownAs });
}

export function cleanKnown(v) {
  const out = [], seen = new Set();
  for (const c of Array.isArray(v) ? v : []) {
    const name = c && exactName(c.name), key = c && cleanKey(c.key);
    if (!name || !key || typeof c.print !== 'string' || !HEX64.test(c.print) || seen.has(c.print)) continue;
    seen.add(c.print);
    out.push({ app: APP, kind: 'signer', version: VERSION, name, key, print: c.print, added: typeof c.added === 'string' && TIME.test(c.added) ? c.added : '' });
    if (out.length === MAX_KNOWN) break;
  }
  return out;
}

/** → the new list; a card with a print already there takes its place. null when the list is full. */
export function addKnown(list, card, added = new Date().toISOString()) {
  const [c] = cleanKnown([{ ...card, added }]);
  if (!c) return cleanKnown(list);
  const rest = cleanKnown(list).filter((k) => k.print !== c.print);
  return rest.length >= MAX_KNOWN ? null : [...rest, c];
}

export const removeKnown = (list, print) => cleanKnown(list).filter((k) => k.print !== print);

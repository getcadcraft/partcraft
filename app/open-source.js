/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: returns numbers and version text read from the file; no words for people. */
/**
 * open-source.js — what a CAD file says about itself, from its bytes (MW.949; DOM-free, Node tests).
 *   looksCut(bytes)               true when the file's own structure says it goes on past its end (a broken download or copy)
 *   sourceVersion(bytes, module)  the version of the program that saved it, as the file words it ('' when it does not say)
 */

const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
const u16 = (b, o) => b[o] | (b[o + 1] << 8);
const be32 = (b, o) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
const begins = (b, s) => { for (let i = 0; i < s.length; i++) if (b[i] !== s.charCodeAt(i)) return false; return true; };
const OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const latin1 = (b) => new TextDecoder('latin1').decode(b);

/** A compound file: every sector its allocation table calls used must start inside the file. */
function cutOle(b) {
  if (b.length < 512) return true;
  const shift = u16(b, 30);
  if (shift !== 9 && shift !== 12) return false;   // not a header we know: the reader decides
  const size = 1 << shift, per = size / 4, at = (n) => (n + 1) * size;
  const nFat = u32(b, 44), fat = [];
  for (let i = 0; i < Math.min(nFat, 109); i++) fat.push(u32(b, 76 + 4 * i));
  for (let s = u32(b, 68), guard = 0; fat.length < nFat && s < 0xfffffff0 && guard < 4096; guard++) {
    if (at(s) + size > b.length) return true;
    for (let i = 0; i < per - 1 && fat.length < nFat; i++) fat.push(u32(b, at(s) + 4 * i));
    s = u32(b, at(s) + 4 * (per - 1));
  }
  for (let i = 0; i < fat.length; i++) {
    if (at(fat[i]) + size > b.length) return true;
    for (let j = 0; j < per; j++) if (u32(b, at(fat[i]) + 4 * j) !== 0xffffffff && at(i * per + j) >= b.length) return true;
  }
  return false;
}

/** The position of a zip's end record, or -1. A record of a zip stored inside this one does not count: its index does not end where it starts. */
function zipEnd(b) {
  for (let i = b.length - 22; i >= 0 && i >= b.length - 65557; i--) if (b[i] === 0x50 && b[i + 1] === 0x4b && b[i + 2] === 5 && b[i + 3] === 6 && (u32(b, i + 16) === 0xffffffff || u32(b, i + 16) + u32(b, i + 12) === i || u32(b, i - 20) === 0x07064b50)) return i;
  return -1;
}

export function looksCut(b) {
  if (!b || !b.length) return true;
  if (OLE.every((v, i) => b[i] === v)) return cutOle(b);
  if (begins(b, 'PK\u0003\u0004')) return zipEnd(b) < 0;
  if (begins(b, 'V5_CFV2')) return b.length < 16 || be32(b, 8) + be32(b, 12) > b.length;   // where its index starts + how long it is
  if (begins(b, '#UGC:')) return !latin1(b.subarray(Math.max(0, b.length - 4096))).includes('#END_OF_UGC');
  return false;
}

/** Every match of `re` in the file's text, plain or two bytes a letter, a chunk at a time. */
function matches(b, re, limit = 48 * 1048576) {
  const out = [], chunk = 1048576, over = 256;
  for (let o = 0; o < Math.min(b.length, limit); o += chunk) {
    const s = latin1(b.subarray(o, o + chunk + over)).replace(/\0/g, '');
    for (const m of s.matchAll(re)) out.push(m);
    if (out.length > 2000) break;
  }
  return out;
}
const newest = (list) => list.sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).pop() || '';

/** The manifest version of a design archive: the first counted text of its top Manifest.dat. */
async function designVersion(b) {
  const end = zipEnd(b);
  if (end < 0) return '';
  let p = u32(b, end + 16);
  for (let i = 0, n = u16(b, end + 10); i < n && p + 46 <= b.length && u32(b, p) === 0x02014b50; i++) {
    const method = u16(b, p + 10), csize = u32(b, p + 20), nlen = u16(b, p + 28), local = u32(b, p + 42);
    const name = latin1(b.subarray(p + 46, p + 46 + nlen));
    p += 46 + nlen + u16(b, p + 30) + u16(b, p + 32);
    if (name !== 'Manifest.dat' || (method !== 0 && method !== 8) || local + 30 > b.length || csize > 65536) continue;
    const from = local + 30 + u16(b, local + 26) + u16(b, local + 28);
    let data = b.subarray(from, from + csize);
    if (method === 8) data = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    const len = data.length > 4 ? u32(data, 0) : 0;
    const text = len > 0 && len < 40 ? latin1(data.subarray(4, 4 + len)) : '';
    return /^\d+(-\d+)*$/.test(text) ? text.replace(/-/g, '.') : '';
  }
  return '';
}

export async function sourceVersion(b, module) {
  try {
    if (module === 'f3d') { const v = await designVersion(b); return v ? 'manifest ' + v : ''; }
    if (module === 'inventor') return newest(matches(b, /\b(20\d\d) \(Build \d+/g).map((m) => m[1]));
    if (module === 'catia') return newest(matches(b, /V5R\d{1,2}(?:SP\d+)?/g).map((m) => m[0]));
    if (module === 'creo') { const m = /#(?:Creo|Pro\/ENGINEER)\s+(?:TM\s+)?(\d+(?:\.\d+)?)/.exec(latin1(b.subarray(0, 65536))); return m ? m[1] : ''; }
    if (module === 'nx') return newest(matches(b, /\bNX (\d{1,4}(?:\.\d+)+)/g).map((m) => m[1]));
    if (module === 'solidedge') return newest(matches(b, /\b[12]\d\d\.\d\d\.\d\d\.\d\d\b/g).map((m) => m[0]));
    if (module === 'alibre') { const m = matches(b, /PRODUCTVERSION (\d+,\d+,\d+,\d+)/g)[0]; return m ? m[1].replace(/,/g, '.') : ''; }
  } catch { /* a file that cannot be read this way states no version */ }
  return '';
}

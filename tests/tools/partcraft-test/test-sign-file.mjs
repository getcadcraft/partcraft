#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-sign-file.mjs — MW.1445 lane A: keys, signatures, signer cards and the known list (Node, no browser).
 *   node tools/partcraft-test/test-sign-file.mjs
 */
const DEV = '../../public_html/assets/apps/partcraft/dev/';
const S = await import(DEV + 'sign-file.js');
const { memoryStore } = await import(DEV + 'sign-file-store.js');

let fails = 0, count = 0;
const ok = (c, what) => { count++; if (!c) fails++; console.log((c ? '  ok   ' : '  FAIL ') + what); };
const rejects = async (p) => { try { await p; return false; } catch { return true; } };
const res = async (...a) => (await S.check(...a)).result;

const store = memoryStore();
const me = await store.add('me', { pair: await S.makeKey(), name: 'Ada' });
ok((await store.add('me', { pair: await S.makeKey(), name: 'Bo' })) === me, 'the store keeps the first key');
const pair = me.pair;
const jwk = await S.publicJwk(pair);
ok(Object.keys(jwk).join() === 'kty,crv,x,y', 'the public key is kty, crv, x, y');
ok(pair.privateKey.extractable === false, 'the private half is not extractable');
ok(await rejects(crypto.subtle.exportKey('jwk', pair.privateKey)) && await rejects(crypto.subtle.exportKey('pkcs8', pair.privateKey)), 'exporting it fails');
const print = await S.keyPrint(jwk);
ok(print === await S.keyPrint({ y: jwk.y, x: jwk.x, crv: jwk.crv, kty: jwk.kty, ext: true }) && /^[0-9a-f]{64}$/.test(print), 'the print does not depend on key order');
ok(/^[0-9a-f]{4}( [0-9a-f]{4}){3}$/.test(S.showPrint(print)) && S.showPrint(print).replace(/ /g, '') === print.slice(0, 16), 'shown as 16 characters in fours: ' + S.showPrint(print));

const bytes = new TextEncoder().encode('solid plate\nfacet normal 0 0 1\nendsolid plate\n');
const rec = await S.signBytes(pair, { name: 'Plate.stl', bytes, signer: 'Ada', at: '2026-12-23T01:00:00.000Z' });
const text = S.signatureText(rec);
ok(text.endsWith('}\n') && text.includes('\n  "file"') && !/"d"\s*:/.test(text), 'the signature file is two-space JSON with no private part');
ok(rec.file.name === 'Plate.stl' && rec.file.bytes === bytes.length && /^[0-9a-f]{64}$/.test(rec.file.sha256) && rec.signer.name === 'Ada' && rec.signer.print === print && atob(rec.sig).length === 64, 'name, length, fingerprint, signer, time, 64-byte signature');
ok(S.looksSignature(text) && !S.looksSignature('solid x'), 'a signature file is told by its content');
const card = await S.signerCard('Ada', jwk);
const read = S.readSignature(text);
ok(read && await res(read, bytes, [card]) === 'known', 'signed and unchanged by a signer on the list');
ok(await res(read, bytes, []) === 'unknown', 'not on the list: unknown');
const renamed = await S.check(read, bytes, [{ ...card, name: 'Ada at work' }]);
ok(renamed.result === 'known' && renamed.knownAs === 'Ada at work' && renamed.signer.name === 'Ada', 'the name on your list, the record’s beside it');

const flipped = bytes.slice(); flipped[3] ^= 1;
ok(await res(read, flipped, [card]) === 'changed', 'one byte changed: changed');
ok(await res(read, bytes.slice(0, -1), [card]) === 'changed', 'one byte shorter: changed');
const other = await S.signBytes(pair, { name: 'Other.stl', bytes: flipped, signer: 'Ada' });
ok(await res(other, bytes, [card]) === 'changed', 'the signature of another file: changed');

const edit = async (fn) => { const j = JSON.parse(text); fn(j); const r = S.readSignature(JSON.stringify(j)); return r ? res(r, bytes, [card]) : 'null'; };
ok(await edit((j) => { j.signer.name = 'Eve'; }) === 'bad', 'the name edited: bad');
ok(await edit((j) => { j.at = '2026-12-24T01:00:00.000Z'; }) === 'bad', 'the time edited: bad');
ok(await edit((j) => { j.file.sha256 = '0'.repeat(64); }) === 'bad', 'the fingerprint edited: bad');
ok(await edit((j) => { j.file.bytes += 1; }) === 'bad', 'the length edited: bad');
ok(await edit((j) => { j.file.name = 'Plate2.stl'; }) === 'bad', 'the file name edited: bad');
ok(await edit((j) => { j.signer.print = 'a'.repeat(64); }) === 'bad', 'the print edited: bad');
ok(await edit((j) => { j.signer.key.x = 'A'.repeat(43); }) === 'bad', 'a key that is no point on the curve: bad');

const second = await S.makeKey();
const jwk2 = await S.publicJwk(second);
const theirs = await S.signBytes(second, { name: 'Plate.stl', bytes, signer: 'Ada' });
ok(await res(theirs, bytes, [card]) === 'unknown', 'another key under the same name is not known');
ok(await res({ ...theirs, signer: rec.signer }, bytes, [card]) === 'bad' && await res({ ...rec, sig: theirs.sig }, bytes, [card]) === 'bad', 'two keys never check each other’s signatures');

const cardText = S.signatureText(card);
ok((await S.readCard(cardText))?.print === print, 'the card reads back');
const withCard = async (fn) => { const j = JSON.parse(cardText); fn(j); return S.readCard(JSON.stringify(j)); };
ok(await withCard((j) => { j.key.d = 'A'.repeat(43); }) === null, 'a card with a private part is refused');
ok(await withCard((j) => { j.print = 'a'.repeat(64); }) === null, 'a card whose print does not fit its key');
ok(await withCard((j) => { j.name = ''; }) === null && await withCard((j) => { j.name = 'x'.repeat(81); }) === null && await withCard((j) => { j.name = 'Ada\u202e'; }) === null, 'a card with an empty, long or reordering name');
ok(await withCard((j) => { j.key.x = 'abc'; }) === null && await S.readCard('{') === null && await S.readCard(text) === null && await S.readCard(' '.repeat(9000) + cardText) === null, 'damaged, wrong kind, too long: null');
ok(S.readSignature('{}') === null && S.readSignature(text.slice(0, -5)) === null && S.readSignature(cardText) === null && S.readSignature(null) === null, 'a damaged signature gives null');
for (const [fn, what] of [[(j) => { j.file.bytes = -1; }, 'negative length'], [(j) => { j.file.bytes = S.MAX_HASH_BYTES + 1; }, 'too long a file'], [(j) => { j.sig = 'AAAA'; }, 'short signature'], [(j) => { j.signer.key.d = 'x'; }, 'private part in the record'], [(j) => { j.at = 'yesterday'; }, 'no time']]) {
  const j = JSON.parse(text); fn(j); ok(S.readSignature(JSON.stringify(j)) === null, 'refused: ' + what);
}
ok(await rejects(S.signBytes(pair, { name: 'a', bytes, signer: '   ' })), 'no name: nothing is signed');
ok(await rejects(S.signBytes(pair, { name: 'a', bytes: { byteLength: S.MAX_HASH_BYTES + 1 }, signer: 'Ada' })), 'over the size limit: refused');

let list = S.addKnown([], card, '2026-12-23T01:00:00.000Z');
list = S.addKnown(list, { ...card, name: 'Ada L.' });
ok(list.length === 1 && list[0].name === 'Ada L.', 'the same key twice is one line');
ok(S.cleanKnown('nonsense').length === 0 && S.cleanKnown([null, {}, card, card]).length === 1, 'cleanKnown drops what is not a card');
const many = Array.from({ length: 250 }, (_, i) => ({ ...card, print: i.toString(16).padStart(64, '0') }));
ok(S.cleanKnown(many).length === 200 && S.addKnown(many, { ...card, key: jwk2, print: await S.keyPrint(jwk2) }) === null, 'at most 200 signers');
ok(S.removeKnown(list, print).length === 0, 'remove');

console.log(`\n${count - fails}/${count} passed`);
process.exit(fails ? 1 : 0);

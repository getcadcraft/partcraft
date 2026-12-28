#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-sign-file.mjs — MW.1445 sign a part file or an export with your own key, and check it (/lab/partcraft, mesh kernel).
 * A plate is saved and exported as STL; View > Sign and check files signs the STL as Ada; the pair checks as known; a changed byte
 * and a new export are changed; an edited name is not valid; a second browser profile sees an unknown signer until Ada's card is
 * added; after a reload the key is still there; the signed part file opens as before.
 *   node tools/partcraft-test/browser-sign-file.mjs [--state <file>] [--out <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { page, ok, pc, built, shot, F } = h;
await page.route('**/api/v1/hardware', (r) => r.fulfill({ status: 204 }));
const DEV = '../../public_html/assets/apps/partcraft/dev/';
const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js');
const menu = (p, cmd) => p.evaluate((c) => document.querySelector(`[data-cmd="${c}"]`).click(), cmd);
const dl = async (p, act, name) => {
  const [d] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), act()]);
  const file = path.join(out, name ? name + '-' + d.suggestedFilename() : d.suggestedFilename());
  await d.saveAs(file);
  return file;
};
const openCard = async (p) => { if (!(await p.$('[data-sign]'))) await menu(p, 'view-sign-files'); await p.waitForSelector('[data-sign][open] [data-sign-sign]:not([disabled])'); };
const closeCard = async (p) => { await p.click('[data-sign-close]'); await p.waitForFunction(() => !document.querySelector('[data-sign]')); };
const give = (p, key, files) => p.setInputFiles(`[data-sign-input="${key}"]`, files);
const verdict = async (p, want) => {
  await p.waitForFunction((w) => document.querySelector('[data-sign-verdict]')?.dataset.signVerdict === w, want, { timeout: 30000 }).catch(() => {});
  return p.evaluate(() => { const e = document.querySelector('[data-sign-verdict]'); return e ? [e.dataset.signVerdict, e.textContent] : [null, null]; });
};
/** A fresh card each time, so an old verdict can not pass for the new one. */
const check = async (p, files, want) => { if (await p.$('[data-sign]')) await closeCard(p); await openCard(p); await give(p, 'check', files); return verdict(p, want); };
const text = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent ?? null, sel);

const base = P.newPart('Plate');
{
  const sk = F.blockSketch(60, 40).sk;
  S.addCircle(sk, [15, 20], 3); S.addCircle(sk, [45, 20], 3);
  const s = P.addFeature(base, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
  P.addFeature(base, 'extrude', { sketch: s.id, depth: 6 });
}
const open = async (t, name) => { await pc(([a, n]) => window.partcraft.openText(a, n), [t, name + '.partcraft.json']); await built(); };

try {
  await open(JSON.stringify(base), 'Plate');
  const posts = [], bodies = [];
  // the signed-in app's own start (and a reload) asks the library to connect and syncs the account's palettes; nothing else may leave,
  // and no request at all may carry anything of a signature (checked against the bodies below)
  page.on('request', (r) => { if (r.method() === 'GET') return; bodies.push(r.url() + ' ' + (r.postData() || '')); if (!/\/api\/(v1\/hardware|v1\/sets|library\/connect-auto|account\/library-session)/.test(r.url())) posts.push(r.method() + ' ' + r.url()); });

  console.log('\n== 1. save, export STL, sign it as Ada');
  const saved = await dl(page, () => menu(page, 'save'));
  const stl = await dl(page, () => menu(page, 'export-stl'));
  await page.waitForFunction(() => (window.partcraft.part.exportRecord || []).length === 1, null, { timeout: 30000 });
  await page.click('[data-views-menu] summary');
  ok(await page.isVisible('[data-views-menu] [data-cmd="view-sign-files"]'), 'the Views menu has the entry beside Compare with a file');
  await page.click('[data-views-menu] [data-cmd="view-sign-files"]');
  await page.waitForSelector('[data-sign][open] [data-sign-sign]:not([disabled])');
  ok(!(await page.$('[data-sign-me]')), 'no key yet: no name line');
  ok(/not which person holds that key/.test(await text(page, '[data-sign]')), 'the card says a signature shows the key, not the person');
  await give(page, 'sign', stl);
  await page.waitForSelector('[data-sign-name]');
  ok(/stays in this browser/.test(await text(page, 'dialog:has([data-sign-name])')), 'the first time it asks the name and says the key stays here');
  await shot('sign-1-name');
  await page.fill('[data-sign-name]', 'Ada');
  const sigFile = await dl(page, () => page.click('button[data-key="ok"]'));
  ok(path.basename(sigFile) === path.basename(stl) + '.sig.json', 'saved ' + path.basename(sigFile));
  const sigText = fs.readFileSync(sigFile, 'utf8'), sig = JSON.parse(sigText);
  ok(sig.file.name === path.basename(stl) && sig.file.bytes === fs.statSync(stl).size && /^[0-9a-f]{64}$/.test(sig.file.sha256) && sig.signer.name === 'Ada' && !!sig.at && !!sig.sig && !/"d"\s*:/.test(sigText), 'name, length, fingerprint, Ada, time, signature, no private part');
  const me = await text(page, '[data-sign-me]');
  const print = (/([0-9a-f]{4}(?: [0-9a-f]{4}){3})/.exec(me) || [])[1];
  ok(!!print && /Ada/.test(me), me);
  const kept = await pc(() => new Promise((res) => { const r = indexedDB.open('cadcraft-signing'); r.onsuccess = () => { const g = r.result.transaction('kv').objectStore('kv').get('me'); g.onsuccess = async () => { const k = g.result.pair.privateKey; let exported = 'no'; try { await crypto.subtle.exportKey('jwk', k); exported = 'yes'; } catch { /* meant to fail */ } res([k.extractable, exported, r.result.close()]); }; }; }));
  ok(kept[0] === false && kept[1] === 'no', 'the kept private key is not extractable and can not be exported');
  const cardFile = await dl(page, () => page.click('[data-sign-card]'));
  ok(path.basename(cardFile) === 'Ada.signer.json' && !/"d"\s*:/.test(fs.readFileSync(cardFile, 'utf8')), 'the signer card: Ada.signer.json');

  console.log('\n== 2. check the pair');
  let [v, t] = await check(page, [sigFile, stl], 'known');
  ok(v === 'known' && t === 'Signed by Ada, on your list. The file has not changed since it was signed.', t);
  ok((await text(page, '[data-sign-print]')) === print && !!(await text(page, '[data-sign-time]')), 'print and time of signing');
  ok(!!(await page.$('[data-sign-export]')), 'one more line: it is one of this part’s exports');
  await shot('sign-2-known');
  await closeCard(page);
  await openCard(page);
  await give(page, 'check', stl);
  await page.waitForSelector('[data-sign-slot-sig-choose]');
  ok(!(await page.$('[data-sign-verdict]')), 'the file alone: no verdict yet');
  await give(page, 'sig', sigFile);
  [v] = await verdict(page, 'known');
  ok(v === 'known', 'the two chosen one after the other');

  console.log('\n== 3. a changed file');
  const bytes = fs.readFileSync(stl); const flipped = Buffer.from(bytes); flipped[100] ^= 1;
  const f1 = path.join(out, 'one-byte.stl'); fs.writeFileSync(f1, flipped);
  [v, t] = await check(page, [f1, sigFile], 'changed');
  ok(v === 'changed' && t === 'The file has changed since Ada signed it.', 'one byte: ' + t);
  ok(!(await page.$('[data-sign-export]')), 'and not one of the exports');
  await closeCard(page);
  await pc(() => { const p = window.partcraft; p.commit('Hole', () => { p.part.features[0].sketch.entities.filter((e) => e.type === 'circle')[0].r = 4; }); });
  await built();
  const stl2 = await dl(page, () => menu(page, 'export-stl'), 'after');
  [v, t] = await check(page, [stl2, sigFile], 'changed');
  ok(v === 'changed', 'exported again after a change: ' + t);
  await shot('sign-3-changed');

  console.log('\n== 4. the name edited by hand');
  const bad = path.join(out, 'edited.sig.json'); fs.writeFileSync(bad, sigText.replace('"name": "Ada"', '"name": "Eve"'));
  [v, t] = await check(page, [stl, bad], 'bad');
  ok(v === 'bad' && /^Not a valid signature/.test(t) && !(await page.$('[data-sign-print]')), t);
  const cut = path.join(out, 'cut.sig.json'); fs.writeFileSync(cut, sigText.slice(0, -40));
  [v] = await check(page, [stl, cut], 'bad');
  ok(v === 'bad', 'a damaged signature file');
  await closeCard(page);

  console.log('\n== 5. a second browser profile');
  const ctx2 = await h.browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, storageState: await h.ctx.storageState() });
  const q = await ctx2.newPage();
  q.on('pageerror', (e) => h.problems.push('pageerror (second): ' + e.message));
  q.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) h.problems.push('console (second): ' + m.text()); });
  await q.route('**/api/v1/hardware', (r) => r.fulfill({ status: 204 }));
  await q.goto(h.BASE + '/lab/partcraft', { waitUntil: 'load' });
  await q.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 45000 });
  await q.evaluate(() => window.partcraft.built());
  [v, t] = await check(q, [stl, sigFile], 'unknown');
  ok(v === 'unknown' && /key that is not on your list/.test(t), t);
  ok((await text(q, '[data-sign-print]')) === print, 'the same print in both profiles: ' + print);
  ok(!(await q.$('[data-sign-me]')), 'checking makes no key');
  await q.screenshot({ path: path.join(out, 'sign-4-unknown.png') });
  await q.click('[data-sign-add]');
  await q.waitForSelector('button[data-key="add"]');
  ok((await q.textContent('dialog:has(button[data-key="add"])')).includes(print), 'it asks first, with the print to compare');
  await q.click('button[data-key="cancel"]');
  ok((await verdict(q, 'unknown'))[0] === 'unknown', 'Cancel adds nobody');
  await q.click('[data-sign-known] summary');
  await give(q, 'card', cardFile);
  await q.waitForSelector('button[data-key="add"]');
  await q.click('button[data-key="add"]');
  [v, t] = await verdict(q, 'known');
  ok(v === 'known', 'with Ada’s card added: ' + t);
  ok((await q.textContent('[data-sign-known] summary')) === 'Signers I know (1)' && (await q.textContent('[data-sign-known-line]')).includes(print), 'the list has Ada with the print and the date');
  await q.screenshot({ path: path.join(out, 'sign-5-listed.png') });
  await q.click('[data-sign-remove]');
  await q.click('button[data-key="remove"]');
  [v] = await verdict(q, 'unknown');
  ok(v === 'unknown', 'removed (after asking): unknown again');
  await q.click('[data-sign-add]');
  await q.click('button[data-key="add"]');
  ok((await verdict(q, 'known'))[0] === 'known', 'added from the verdict');
  await give(q, 'card', sigFile);
  await q.waitForSelector('[data-sign-note]');
  ok(/not a signer card/.test(await q.textContent('[data-sign-note]')), 'a file that is no card is refused in words');
  await ctx2.close();

  console.log('\n== 6. reload');
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 45000 });
  await built();
  await openCard(page);
  await page.waitForSelector('[data-sign-me]');
  ok((await text(page, '[data-sign-me]')).includes(print), 'the key is still there: ' + print);

  console.log('\n== 7. sign the saved part file and open it');
  const before = fs.readFileSync(saved);
  const sig2 = await dl(page, () => give(page, 'sign', saved));
  ok(!(await page.$('[data-sign-name]')) && JSON.parse(fs.readFileSync(sig2, 'utf8')).signer.print.slice(0, 16) === print.replace(/ /g, ''), 'a second signature with the same key, no name asked');
  [v] = await check(page, [saved, sig2], 'known');
  ok(v === 'known' && fs.readFileSync(saved).equals(before), 'the part file checks and was not altered');
  await closeCard(page);
  await open(before.toString('utf8'), 'Plate');
  ok(await pc(() => window.partcraft.part.features.length === 2), 'it opens as before');
  ok(posts.length === 0, 'nothing was sent: ' + posts.join(' | '));
  const secrets = [sig.sig, sig.signer.print, sig.file.sha256, sig.signer.key.x, print, '"signer"', 'sig.json'];
  ok(secrets.every(Boolean) && !bodies.some((b) => secrets.some((x) => b.includes(x))), `no request body carries the signature, the key or a fingerprint (${bodies.length} looked at)`);

  ok(h.problems.length === 0, 'no errors on the page: ' + h.problems.join(' | '));
} catch (err) { await h.failed(err); }
await h.finish();

#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-export-record.mjs — MW.1434 each export is remembered by its fingerprint (/lab/partcraft, mesh kernel). The plate of the
 * Compare help topic is exported as STL; Compare with a file says it is that file, unchanged, then changed after a hole grows; a changed
 * byte and a hand-written STL are not; MW.1439 (part 7 on): a print from an earlier state against the kept design, Open as a copy, the
 * setting and the size limit; a second export (3MF), Save, reload, open: both lines, CSV, undo keeps them, Clear the list.
 *   node tools/partcraft-test/browser-export-record.mjs [--state <file>] [--out <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { page, ok, pc, built, shot, F } = h;
await page.route('**/api/v1/hardware', (r) => r.fulfill({ status: 204 }));
const DEV = '../../public_html/assets/apps/partcraft/dev/';
const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), MI = await import(DEV + 'meshimport.js');
const menu = (cmd) => page.evaluate((c) => document.querySelector(`[data-cmd="${c}"]`).click(), cmd);
const dl = async (act, name) => {
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), act()]);
  const file = path.join(out, name + '-' + d.suggestedFilename());
  await d.saveAs(file);
  return file;
};
const recorded = (n) => page.waitForFunction((k) => (window.partcraft.part.exportRecord || []).length === k, n, { timeout: 30000 });
const open = async (text, name) => { await pc(([t, n]) => window.partcraft.openText(t, n), [text, name + '.partcraft.json']); await built(); };
const card = '[data-compare]';
const openCard = async () => { if (!(await page.$(card))) await menu('view-compare'); await page.waitForSelector(card); };
const choose = async (file) => {
  await page.setInputFiles('[data-compare-file]', file);
  await page.waitForFunction((n) => document.querySelector('[data-compare-name]')?.textContent === n && document.querySelector('[data-compare]').dataset.busy === '0', path.basename(file), { timeout: 60000 });
};
const line = async (want) => {
  await page.waitForFunction((w) => document.querySelector('[data-compare-record]')?.dataset.compareRecord === w, want, { timeout: 15000 }).catch(() => {});
  return page.evaluate(() => { const e = document.querySelector('[data-compare-record]'); return e ? [e.dataset.compareRecord, e.textContent] : [null, null]; });
};
const compare = async () => { await page.click('[data-compare-run]'); await page.waitForSelector('[data-compare-verdict]', { timeout: 60000 }); return page.textContent('[data-compare-verdict]'); };
const hole = (r) => pc((rr) => { const p = window.partcraft; p.commit('Hole', () => { p.part.features[0].sketch.entities.filter((e) => e.type === 'circle')[0].r = rr; }); }, r).then(built);

const base = P.newPart('Plate');
{
  const sk = F.blockSketch(60, 40).sk;
  S.addCircle(sk, [15, 20], 3); S.addCircle(sk, [45, 20], 3);
  const s = P.addFeature(base, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
  P.addFeature(base, 'extrude', { sketch: s.id, depth: 6 });
}

try {
  await open(JSON.stringify(base), 'Plate');
  console.log('\n== 1. export STL, choose it');
  ok(!(await pc(() => window.partcraft.part.exportRecord)), 'a new part has no record');
  await openCard();
  const stl = await dl(() => menu('export-stl'), 'first');
  await recorded(1);
  const rec = await pc(() => window.partcraft.part.exportRecord[0]);
  ok(rec.kind === 'stl' && rec.bytes === fs.statSync(stl).size && /^[0-9a-f]{64}$/.test(rec.sha256), `one line: ${rec.name}, ${rec.bytes} B, ${rec.sha256.slice(0, 12)}`);
  ok(await pc(() => window.partcraft.dirty === true), 'the part is marked as changed');
  await choose(stl);
  let [st, text] = await line('same');
  ok(st === 'same' && /^Exactly the file exported on .*; the part has not changed since\.$/.test(text), text);
  const v = await compare();
  ok(v === 'The same within 0.05 mm', 'Compare: ' + v);
  await shot('rec-1-same');

  console.log('\n== 2. a hole bigger');
  await hole(4);
  [st, text] = await line('changed');
  ok(st === 'changed', 'with the card open the line follows the change: ' + text);
  await choose(stl);
  [st, text] = await line('changed');
  ok(st === 'changed' && /the part has changed since/.test(text), text);
  const kept = await compare();
  ok(/^The same within 0\.05 mm, against the export of /.test(kept), 'MW.1439: that export is offered by itself: ' + kept);
  await page.selectOption('[data-compare-against]', '');
  const v2 = await compare();
  ok(v2 === 'Not the same within 0.05 mm', 'against the part as it is, Compare shows the hole: ' + v2);
  await shot('rec-2-changed');

  console.log('\n== 3. other files');
  const bytes = fs.readFileSync(stl); const flipped = Buffer.from(bytes); flipped[10] ^= 1;
  const f1 = path.join(out, 'one-byte.stl'); fs.writeFileSync(f1, flipped);
  await choose(f1);
  [st, text] = await line('none');
  ok(st === 'none' && text === 'Not a file this part exported.', 'one byte changed: ' + text);
  const f2 = path.join(out, 'hand.stl');
  const v0 = [0, 0, 0], v1 = [10, 0, 0], v2x = [0, 10, 0], v3 = [0, 0, 10];
  const facet = (a, b, c) => `facet normal 0 0 0\nouter loop\nvertex ${a.join(' ')}\nvertex ${b.join(' ')}\nvertex ${c.join(' ')}\nendloop\nendfacet\n`;
  fs.writeFileSync(f2, 'solid t\n' + facet(v0, v2x, v1) + facet(v0, v1, v3) + facet(v0, v3, v2x) + facet(v1, v2x, v3) + 'endsolid t\n');
  await choose(f2);
  [st] = await line('none');
  ok(st === 'none', 'an STL written by something else');

  console.log('\n== 4. a second export, save, reload, open');
  await dl(() => menu('export-3mf'), 'second');
  await recorded(2);
  ok((await page.textContent('[data-compare-exports] summary')) === 'Exports of this part (2)', 'the open card gets the new line at once');
  const saved = fs.readFileSync(await dl(() => menu('save'), 'saved'), 'utf8');
  ok(JSON.parse(saved).exportRecord?.length === 2, 'the saved part file holds two lines');
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 30000 });
  await built();
  await open(saved, 'Plate');
  ok(await pc(() => window.partcraft.part.exportRecord?.length === 2), 'reopened: both lines are there');
  await openCard();
  ok(!(await page.$('[data-compare-record]')), 'no file chosen: no line');
  await choose(stl);
  [st, text] = await line('changed');
  ok(st === 'changed', 'after the reload the same STL: ' + text);
  await hole(3);
  [st, text] = await line('same');
  ok(st === 'same', 'the hole back to 6 mm, after a reload: ' + text);
  await page.click('[data-compare-exports] summary');
  const items = await page.$$eval('[data-export-line]', (l) => l.map((x) => [...x.querySelectorAll(':scope > span')].map((y) => y.textContent).join(' ')));
  ok(items.length === 2 && /3MF/.test(items[0]) && /STL/.test(items[1]) && /[0-9a-f]{12}$/.test(items[1]), 'newest first: ' + items.join(' | '));
  await shot('rec-3-list');
  const csv = fs.readFileSync(await dl(() => page.click('[data-exports-csv]'), 'list'), 'utf8');
  const rows = csv.replace(/^\ufeff/, '').trimEnd().split('\r\n');
  ok(csv.startsWith('\ufeff') && rows.length === 3 && rows[0] === 'Name,Kind,Date,Size (bytes),Fingerprint (SHA-256)', 'CSV: ' + rows.join(' / '));
  ok(await pc(() => window.partcraft.part.exportRecord.length === 2), 'saving the CSV adds no line');

  console.log('\n== 5. undo and an older form');
  await hole(4);
  await dl(() => menu('export-obj'), 'third');
  await recorded(3);
  await menu('undo');
  await built();
  ok(await pc(() => { const p = window.partcraft.part; return p.features[0].sketch.entities.filter((e) => e.type === 'circle')[0].r === 3 && p.exportRecord.length === 3; }), 'Undo took back the hole, not the record');
  const old = JSON.parse(saved); delete old.exportRecord;
  ok(P.readPart(JSON.stringify(old)).exportRecord === undefined, 'a copy without the key opens');

  console.log('\n== 6. clear the list');
  await openCard();
  await choose(stl);
  [st] = await line('same');
  ok(st === 'same', 'the line is there');
  if (!(await page.$eval('[data-compare-exports]', (d) => d.open))) await page.click('[data-compare-exports] summary');
  await page.click('[data-exports-clear]');
  await page.waitForSelector('button[data-key="clear"]');
  await page.click('button[data-key="cancel"]');
  ok(await pc(() => window.partcraft.part.exportRecord.length === 3), 'it asks first; Cancel keeps the list');
  await page.click('[data-exports-clear]');
  await page.click('button[data-key="clear"]');
  await page.waitForFunction(() => !document.querySelector('[data-compare-record]') && !document.querySelector('[data-compare-exports]'), null, { timeout: 15000 });
  ok(await pc(() => !('exportRecord' in window.partcraft.part)), 'cleared: the line and the fold are gone, the key too');
  await shot('rec-4-cleared');

  console.log('\n== 7. MW.1439: a print from an earlier state');
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 30000 });
  await built();
  const block = P.newPart('Bracket');
  {
    const s = P.addFeature(block, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: F.blockSketch(40, 20).sk });
    P.addFeature(block, 'extrude', { sketch: s.id, depth: 10 });
  }
  const depth = (d) => pc((v) => { const p = window.partcraft; p.commit('Depth', () => { p.part.features[1].depth = v; }); }, d).then(built);
  const designs = () => pc(() => Object.values(window.partcraft.part.exportDesigns || {}).map((e) => ({ text: !!e.text, too: e.too || '', bytes: e.bytes })));
  const options = () => page.$$eval('[data-compare-against] option', (l) => l.map((o) => [o.value, o.textContent, o.selected]));
  await open(JSON.stringify(block), 'Bracket');
  await openCard();
  const first10 = await dl(() => menu('export-stl'), 'b10');
  await recorded(1);
  await depth(12);
  await dl(() => menu('export-stl'), 'b12');
  await recorded(2);
  await dl(() => menu('export-3mf'), 'b12');
  await recorded(3);
  let ds = await designs();
  ok(ds.length === 2 && ds.every((d) => d.text), 'three files of two states: two designs kept: ' + JSON.stringify(ds));
  // the test's stand-in for a scan: the 10 mm block's triangles, as they are, and turned a quarter turn and moved
  const tris = (buf) => Array.from({ length: buf.readUInt32LE(80) }, (_, i) => [0, 1, 2].map((v) => [0, 1, 2].map((k) => buf.readFloatLE(84 + i * 50 + 12 + v * 12 + k * 4))));
  const stlOf = (list, name) => { const b = Buffer.alloc(84 + list.length * 50); b.writeUInt32LE(list.length, 80); list.forEach((t, i) => t.forEach((p, v) => p.forEach((x, k) => b.writeFloatLE(x, 84 + i * 50 + 12 + v * 12 + k * 4)))); const file = path.join(out, name); fs.writeFileSync(file, b); return file; };
  const src = tris(fs.readFileSync(first10));
  const still = stlOf(src, 'scan.stl');
  const moved = stlOf(src.map((t) => t.map(([x, y, z]) => [-y + 100, x - 30, z + 7])), 'scan-moved.stl');
  const pickAgainst = (v) => page.selectOption('[data-compare-against]', v);
  const res = () => pc(() => { const r = window.partcraft.compare.state.result; return { same: r.same, maxAB: r.dist.maxAB, maxBA: r.dist.maxBA, size: r.a.size }; });
  await choose(still);
  await line('none');
  let opts = await options();
  ok(opts.length === 3 && opts[0][2] && opts[0][1] === 'The part as it is now' && /Bracket\.stl, Bracket\.3mf$/.test(opts[1][1]) && /, Bracket\.stl$/.test(opts[2][1]), 'Compare with: now, then the designs newest first: ' + opts.map((o) => o[1]).join(' | '));
  const say1 = await compare();
  let r = await res();
  ok(say1 === 'Not the same within 0.05 mm' && Math.abs(r.maxAB - 2) < 0.01, `the scan against the part as it is: ${say1}, ${r.maxAB} mm`);
  await shot('old-1-now');
  const undoBefore = await pc(() => [window.partcraft.part.features[1].depth, JSON.stringify(window.partcraft.part.features)]);
  await pickAgainst(opts[2][0]);
  await choose(moved);
  await line('none');
  await pickAgainst(opts[2][0]);
  await page.selectOption('[data-compare-align]', 'size');
  const say2 = await compare();
  r = await res();
  ok(/^The same within 0\.05 mm, against the export of /.test(say2) && Object.values(r.size).map((x) => Math.round(x * 1000) / 1000).sort((x, y) => x - y).join() === '10,20,40', `turned and moved, against line 1 (aligned): ${say2} ${JSON.stringify(r.size)}`);
  const head = await page.$$eval('[data-compare-table] thead th', (l) => l.map((x) => x.textContent));
  ok(/^Export of /.test(head[1]), 'the column reads ' + head[1]);
  ok(/export/.test(await page.textContent('[data-compare-facts]')), 'the report speaks of the export');
  await shot('old-2-line1');
  const csv2 = fs.readFileSync(await dl(() => page.click('[data-compare-csv]'), 'cmp'), 'utf8');
  ok(/against the export of/.test(csv2) && /Export of /.test(csv2), 'the CSV too');
  ok(await pc((u) => window.partcraft.part.features[1].depth === u[0] && JSON.stringify(window.partcraft.part.features) === u[1], undoBefore), 'the open part is as it was');
  await page.selectOption('[data-compare-align]', 'off');
  await choose(first10);
  await line('changed');
  await page.waitForFunction(() => document.querySelector('[data-compare-against]').value !== '', null, { timeout: 15000 }).catch(() => {});
  opts = await options();
  ok(opts[2][2], 'the first STL itself: its export is offered by itself');
  const say3 = await compare();
  ok(/^The same within 0\.05 mm, against the export of /.test(say3), say3);
  await pickAgainst('');
  ok(/Not the same within 0\.05 mm$/.test(await compare()), 'the person can still pick the part as it is now');

  console.log('\n== 8. Open as a copy');
  const steps = await pc(() => { const tab = window.partcraft.part; window.__orig = tab; return tab.features.length; });
  if (!(await page.$eval('[data-compare-exports]', (d) => d.open))) await page.click('[data-compare-exports] summary');
  await page.click('[data-export-line]:last-child [data-export-open]');
  await page.waitForFunction(() => window.partcraft.part !== window.__orig, null, { timeout: 30000 });
  await built();
  const copy = await pc(() => { const p = window.partcraft; return { name: p.part.name, depth: p.part.features[1].depth, dirty: p.dirty, record: !!p.part.exportRecord, names: p.part.features.map((f) => f.name) }; });
  ok(/^Bracket as exported /.test(copy.name) && copy.depth === 10 && copy.dirty && !copy.record, 'a new, unsaved 10 mm block: ' + JSON.stringify(copy));
  await shot('old-3-copy');
  await page.click('[data-ptabs] [role="tab"] >> nth=0');
  await page.waitForFunction(() => window.partcraft.part === window.__orig, null, { timeout: 30000 });
  await built();
  ok(await pc(() => window.partcraft.part.features[1].depth === 12), 'the open part is still 12 mm');
  await menu('undo'); await built();
  ok(await pc(() => window.partcraft.part.features[1].depth === 10 && window.partcraft.part.exportRecord.length === 3 && Object.keys(window.partcraft.part.exportDesigns).length === 2), 'its undo list is whole; Undo leaves the record and the designs');
  await menu('redo'); await built();

  console.log('\n== 9. save, reopen; the setting; a large import');
  const saved2 = fs.readFileSync(await dl(() => menu('save'), 'bracket-saved'), 'utf8');
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 30000 });
  await built();
  await open(saved2, 'Bracket');
  ds = await designs();
  ok(ds.length === 2 && ds.every((d) => d.text), 'reopened: both designs there');
  await pc(() => { window.__dlg = window.partcraft.exportOnSave.open(); });
  await page.waitForSelector('[data-eos-keep-design]');
  ok(await page.isChecked('[data-eos-keep-design]'), 'Keep the design with each export is on');
  await shot('old-4-setting');
  await page.uncheck('[data-eos-keep-design]');
  await page.click('button[data-key="save"]');
  await depth(14);
  await dl(() => menu('export-stl'), 'b14');
  await recorded(4);
  ok((await designs()).length === 2 && await pc(() => window.partcraft.part.keepExportDesigns === false), 'off: a third state keeps no design and removes none');
  // a part with a large imported mesh (about 3 MB of design text)
  const big = P.newPart('Big');
  {
    const n = 100, pos = [], idx = [];
    for (const [o, u, v] of [[[0, 0, 0], [0, 1, 0], [1, 0, 0]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, 0], [1, 0, 0], [0, 0, 1]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, 0, 0], [0, 0, 1], [0, 1, 0]], [[1, 0, 0], [0, 1, 0], [0, 0, 1]]]) {
      const base0 = pos.length / 3;
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) for (let k = 0; k < 3; k++) pos.push(30 * (o[k] + u[k] * i / n + v[k] * j / n));
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = base0 + j * (n + 1) + i, b = a + 1, c = a + n + 2, d = a + n + 1; idx.push(a, b, c, a, c, d); }
    }
    const map = new Map(), verts = [], re = [];   // the faces share their edge points
    for (let i = 0; i < pos.length; i += 3) { const key = pos.slice(i, i + 3).map((x) => x.toFixed(5)).join(); if (!map.has(key)) { map.set(key, verts.length / 3); verts.push(...pos.slice(i, i + 3)); } re.push(map.get(key)); }
    P.addFeature(big, 'import', { file: 'big.stl', mesh: MI.encodeMesh({ positions: Float64Array.from(verts), indices: Uint32Array.from(idx.map((i) => re[i])) }), units: 'mm', up: 'z', op: 'add', report: {} });
  }
  await open(P.toJSON(big), 'Big');
  await dl(() => menu('export-stl'), 'big');
  await recorded(1);
  ds = await designs();
  ok(ds.length === 1 && ds[0].too === 'large' && !ds[0].text && ds[0].bytes > 2e6, 'over 2 MB: ' + JSON.stringify(ds));
  await openCard();
  await choose(still);
  ok(!(await page.$('[data-compare-against]')), 'Compare lists no entry for it');
  if (!(await page.$eval('[data-compare-exports]', (d) => d.open))) await page.click('[data-compare-exports] summary');
  ok(/design too large to keep/.test(await page.textContent('[data-export-line]')) && !(await page.$('[data-export-open]')), 'its line says so');
  await shot('old-5-large');

  ok(h.problems.length === 0, 'no errors on the page: ' + h.problems.join(' | '));
} catch (err) { await h.failed(err); }
await h.finish();

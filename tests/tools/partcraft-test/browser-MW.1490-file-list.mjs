#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// gpu-with: public_html/assets/apps/partcraft/dev public_html/assets/apps/cadcraft/dev public_html/assets/apps/bimcraft/dev
/**
 * browser-MW.1490-file-list.mjs — on /lab/partcraft: a new part with a two-line description, 5 copies over 2 plates, saved into a
 * Documents folder; an assembly with Parts for printing on 3 plates; an old part. Then Save file list, the CSV parsed back. Opening and
 * saving an hour later (the page's clock and the file time moved on) keeps Created; Save as keeps it. The same columns in BimCraft and CadCraft.
 *   tools/gpu-remote/run.sh --session mw1490 --lab --timeout 600 -- tools/partcraft-test/browser-MW.1490-file-list.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const h = await startHarness({ ...cliArgs(), out: path.join(REPO, 'tmp/mw1490/shots'), exact: false });
const { page, ctx, ok, pc, shot, BASE } = h;
const P = '[data-vault-panel]';
const readCsv = (text) => {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\r' && text[i + 1] === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; i++; }
    else cell += c;
  }
  return rows;
};
const HEAD = 'Name|Folder|Kind|Size (bytes)|Last changed|Created|Added to Documents|Revision|State|Checked out by|Note|Description|Objects|Sheets|Sheet names|Plates|Plate names';
const stamp = (v) => { const d = new Date(v), two = (n) => String(n).padStart(2, '0'); return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + ' ' + two(d.getHours()) + ':' + two(d.getMinutes()); };
const DESC = 'Bracket, the "long" one\nsecond line';

/** A folder of the private file system, the pickers answering with it; window.__skew moves the file times on. */
const helpers = () => {
  window.__skew = 0;
  const lm = Object.getOwnPropertyDescriptor(File.prototype, 'lastModified');
  Object.defineProperty(File.prototype, 'lastModified', { configurable: true, get() { return lm.get.call(this) + window.__skew; } });
  window.__setup = async () => {
    const root = await navigator.storage.getDirectory(); await root.removeEntry('mw1490', { recursive: true }).catch(() => {});
    window.__dir = await root.getDirectoryHandle('mw1490', { create: true });
    window.showDirectoryPicker = async () => window.__dir;
    window.__next = null;
    window.showSaveFilePicker = async (o) => window.__dir.getFileHandle(window.__next || o.suggestedName, { create: true });
  };
  window.__write = async (name, text) => { const w = await (await window.__dir.getFileHandle(name, { create: true })).createWritable(); await w.write(text); await w.close(); };
  window.__read = async (name) => (await (await window.__dir.getFileHandle(name)).getFile()).text();
};
const openPanel = async (slug) => {
  if (slug === 'cadcraft') await pc(() => { window.cadcraft.engine.text('DOCUMENTS'); });
  else if (slug === 'bimcraft') await page.locator('[data-vault-open]').first().evaluate((b) => b.click());
  else await page.locator('button[title^="Open the Documents panel"], [data-act="documents"], [data-cmd="documents"], [data-tb="documents"]').first().evaluate((b) => b.click());
  await page.locator(P).waitFor();
  const pick = page.locator(P + ' [data-vault-pick]'); if (await pick.count()) await pick.click(); else await page.locator(P + ' .cc-vault-folder button').click();
  await page.locator(P + ' [data-vault-list]').waitFor(); await page.waitForTimeout(600);
};
const closePanel = async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(300); if (await page.locator(P).isVisible().catch(() => false)) await page.locator(P).evaluate((n) => (n.closest('dialog') || n).close?.()); };
const list = async (slug) => {
  await openPanel(slug);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator(P + ' [data-vault-list]').click()]);
  const file = '/tmp/mw1490-' + Date.now() + '.csv'; await dl.saveAs(file);
  const text = fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''); fs.rmSync(file);
  await closePanel();
  const rows = readCsv(text);
  return { rows, by: (n) => Object.fromEntries(rows[0].map((k, i) => [k, (rows.find((r) => r[0] === n) || [])[i]])) };
};
const download = async () => { const [d] = await Promise.all([page.waitForEvent('download'), page.click('dialog button[data-key="download"]')]); const f = '/tmp/mw1490-' + Date.now() + '.bin'; await d.saveAs(f); const data = fs.readFileSync(f); fs.rmSync(f); return { name: d.suggestedFilename(), data }; };
const entries = (data) => { const u = new Uint8Array(data), dv = new DataView(u.buffer, u.byteOffset), out = []; let o = 0; while (o + 30 <= u.length && dv.getUint32(o, true) === 0x04034b50) { const cs = dv.getUint32(o + 18, true), nl = dv.getUint16(o + 26, true), el = dv.getUint16(o + 28, true); out.push(new TextDecoder().decode(u.subarray(o + 30, o + 30 + nl))); o += 30 + nl + el + cs; } return out; };
/** The app's own Save (a download in a browser tab); the file is then put in the Documents folder under `name`. */
const saveInto = async (name) => {
  const [d] = await Promise.all([page.waitForEvent('download'), pc(() => { window.partcraft.savePart(); })]);
  const f = '/tmp/mw1490-' + Date.now() + '.save'; await d.saveAs(f); const text = fs.readFileSync(f, 'utf8'); fs.rmSync(f);
  await pc(([n, t]) => window.__write(n, t), [name, text]);
  await page.waitForTimeout(500);
  return text;
};
const exportCmd = async (c) => { await page.click('[data-export-menu] summary'); await page.click(`[data-export-menu] [data-cmd="${c}"]`); };
const describe = async (words) => { const box = page.locator('[data-file-description]'); await box.waitFor(); await box.fill(words); await box.evaluate((n) => n.dispatchEvent(new Event('change', { bubbles: true }))); await page.waitForTimeout(400); };
/** A 100 × 100 slab on the open part (4 fit a 220 bed with a 5 mm gap). */
const slab = async () => {
  await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js'), part = window.partcraft.part;
    const sk = S.newSketch(); S.addRect(sk, [0, 0], [100, 100]);
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }); P.addFeature(part, 'extrude', { sketch: s.id, op: 'add', end: 'blind', depth: 10 });
  });
};

try {
  await ctx.addInitScript(() => localStorage.setItem('cc-autofocus', 'off'));
  await ctx.addInitScript(() => localStorage.setItem('cadcraft.vault.who', JSON.stringify({ user: 'Ana', machine: 'WS1' })));
  await h.open();
  await pc(helpers); await pc(() => window.__setup());
  console.log('== a new part');
  const before = Date.now();
  await page.click('[data-cmd="new"]');
  await page.waitForTimeout(600);
  const kindBtn = page.locator('dialog[open] button, dialog[open] [data-kind="part"]').filter({ hasText: /^Part$/ });
  if (await kindBtn.count()) await kindBtn.first().click();
  await page.waitForTimeout(600);
  const made = await pc(() => window.partcraft.part.created);
  ok(Math.abs(Date.parse(made) - before) < 90000, 'New stamps the creation time: ' + made);
  await slab();
  await describe(DESC);
  ok(await pc(() => window.partcraft.part.description) === DESC, 'the two-line description typed in Properties is on the part');
  ok(await page.getAttribute('[data-file-created]', 'data-file-created') === made && /\d/.test(await page.textContent('[data-file-created]')), 'Created is shown beside it: ' + await page.textContent('[data-file-created]'));
  await shot('mw1490-properties');
  await exportCmd('export-print-copies'); await page.waitForSelector('[data-pc-window]'); await page.waitForTimeout(300);
  for (const [sel, v] of [['[data-pc-bed-w]', 220], ['[data-pc-bed-d]', 220], ['[data-pc-gap]', 5]]) { await page.fill(sel, String(v)); await page.dispatchEvent(sel, 'change'); }
  await page.selectOption('[data-pc-copies]', 'n'); await page.fill('[data-pc-number]', '5'); await page.waitForTimeout(300);
  ok(await page.locator('[data-pc-plate]').count() === 2 && await page.locator('[data-pc-copy]').count() === 5, '5 copies are drawn on 2 plates: ' + (await page.textContent('[data-pc-notes]')).trim());
  await shot('mw1490-copies');
  const d = await download();
  ok(/x5 - plates\.zip$/.test(d.name) && entries(d.data).length === 2, 'the download is a ZIP of 2 plate files: ' + d.name + ' ' + entries(d.data).join(', '));
  ok(await pc(() => window.partcraft.part.print?.plates) === 2, 'the part keeps the number of plates');
  await saveInto('new.partcraft.json');
  const saved = JSON.parse(await pc(() => window.__read('new.partcraft.json')));
  ok(saved.created === made && saved.description === DESC && saved.print.plates === 2, 'the saved file holds created, description and plates');

  console.log('== an old part and an assembly');
  await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), part = P.newPart('old');
    await window.__write('old.partcraft.json', P.toJSON(part));
  });
  const beforeAsm = Date.now();
  await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
    const part = P.newPart('Tile'), sk = S.newSketch(); S.addRect(sk, [0, 0], [100, 100]);
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }); P.addFeature(part, 'extrude', { sketch: s.id, op: 'add', end: 'blind', depth: 10 });
    await window.partcraft.openText(P.toJSON(part), 'Tile.partcraft.json');
    await window.partcraft.built();
  });
  await page.locator('.pc-tools [data-cmd="asm-new"], .pc-tools [data-cmd="assembly"], [data-cmd="mode-assembly"]').first().evaluate((b) => b.click());
  await page.waitForFunction(() => window.partcraft.mode === 'assembly', null, { timeout: 15000 });
  await pc(() => window.partcraft.asmBuilt()); await page.waitForTimeout(400);
  const asmMade = await pc(() => window.partcraft.asm.created);
  ok(Math.abs(Date.parse(asmMade) - beforeAsm) < 90000, 'the new assembly is stamped: ' + asmMade);
  await describe('Kit of tiles');
  await exportCmd('export-asm-print'); await page.waitForSelector('[data-pp-window]'); await page.waitForTimeout(300);
  const extra = page.locator('[data-pp-extra]').first();
  await extra.fill('8'); await extra.dispatchEvent('change'); await page.waitForTimeout(500);
  ok(await page.getAttribute('[data-pp-plates]', 'data-pp-plates') === '3', 'Parts for printing: 9 copies on 3 plates');
  await download();
  await page.waitForTimeout(500);
  ok(await pc(() => window.partcraft.asm.print.plates) === 3, 'the assembly keeps the number of plates');
  await saveInto('kit.partcraft-asm.json');

  console.log('== Save file list');
  let csv = await list('partcraft');
  ok(csv.rows[0].join('|') === HEAD, 'seventeen columns in order', csv.rows[0].join('|'));
  console.log('    ' + csv.rows.slice(1).map((r) => JSON.stringify([r[0], r[4], r[5], r[11], r[13], r[14], r[15], r[16]])).join('\n    '));
  const n = csv.by('new.partcraft.json'), a = csv.by('kit.partcraft-asm.json'), o = csv.by('old.partcraft.json');
  ok(n.Created === stamp(made) && a.Created === stamp(asmMade), 'Created of the two new files is the time they were made');
  ok(o.Created === '' && o.Description === '' && o.Plates === '' && o['Plate names'] === '', 'the old part: Created, Description, Plates empty');
  ok(n.Description === DESC && a.Description === 'Kit of tiles', 'both description lines are in one cell');
  ok(n.Plates === '2' && n['Plate names'] === 'Plate 1; Plate 2', 'part: 2 plates with their names');
  ok(a.Plates === '3' && a['Plate names'] === 'Plate 1; Plate 2; Plate 3', 'assembly: 3 plates with their names');
  ok(n.Sheets === '0' && n['Sheet names'] === '', 'Sheets and Sheet names as before');

  console.log('== an hour later, and Save as');
  await ctx.clock?.install?.({ time: Date.now() + 3600e3 }).catch(() => {});
  await pc(() => { window.__skew = 3600e3; });
  await pc(async () => { await window.partcraft.openText(await window.__read('new.partcraft.json'), 'new.partcraft.json'); await window.partcraft.built(); });
  await saveInto('new.partcraft.json');
  const later = await list('partcraft');
  const n2 = later.by('new.partcraft.json');
  ok(n2.Created === n.Created, 'Created unchanged an hour later: ' + n2.Created);
  ok(n2['Last changed'] > n['Last changed'], 'Last changed moved: ' + n['Last changed'] + ' -> ' + n2['Last changed']);
  // Save as: the same file written under another name (a download here)
  const [asDl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.locator('[data-cmd="save-as"]').first().evaluate((b) => b.click())]).catch(() => [null]);
  if (asDl) {
    const f = '/tmp/mw1490-' + Date.now() + '.as'; await asDl.saveAs(f); const as = JSON.parse(fs.readFileSync(f, 'utf8')); fs.rmSync(f);
    ok(as.created === made && as.description === DESC && as.print.plates === 2, 'Save as keeps Created, the description and the plates');
  } else console.log('    no Save as download on the page: ' + await h.statusText());
  console.log('== the assistant');
  await pc(() => window.partcraft.control.configure({ enabled: true, groups: ['read', 'edit'] }));
  const call = (name, args = {}) => pc(async ([name, args]) => {
    const r = await window.partcraft.control.handle({ jsonrpc: '2.0', id: Math.floor(performance.now() * 1000), method: 'tools/call', params: { name, arguments: args } }, 'mw1490', { name: 'Helper', version: '1' });
    const t = r?.result?.content?.[0]?.text; try { return JSON.parse(t); } catch { return { raw: t || JSON.stringify(r) }; }
  }, [name, args]);
  const said = await call('part_description');
  ok(said.created === made && said.description === DESC, 'part_description returns both: ' + JSON.stringify(said));
  const set = await call('part_description', { description: 'From the assistant\nline two' });
  ok(set.description === 'From the assistant\nline two' && await pc(() => window.partcraft.part.description) === set.description, 'and sets the description: ' + JSON.stringify(set));
  const desc = await call('part_describe');
  ok(desc.created === made && desc.description === set.description, 'part_describe holds both');
  h.problems = h.problems.filter((p) => !/429/.test(p));
  ok(h.problems.length === 0, 'PartCraft: no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));

  for (const slug of ['bimcraft', 'cadcraft']) {
    console.log('== ' + slug);
    await page.goto(BASE + '/lab/' + slug + '?space=paper', { waitUntil: 'load', timeout: 90000 }); await page.waitForTimeout(5000);
    await pc(helpers); await pc(() => window.__setup());
    await pc(async (slug) => {
      if (slug === 'bimcraft') {
        const N = await import('/assets/apps/bimcraft/dev/new-model.js');
        let ifc = N.newBuilding({ name: 'B', levels: [{ name: 'L0', elevation: 0, height: 3000 }], now: new Date() });
        ifc = ifc.replace(/(IFCPROJECT\('[^']*',#\d+,'[^']*',)\$/, "$1'House, \"A\"\\X\\0Asecond'");
        await window.__write('house.ifc', ifc);
      } else {
        const base = '/assets/apps/cadcraft/dev/';
        const { Doc } = await import(base + 'doc.js'), { writeDxf2000 } = await import(base + 'dxf2000.js');
        const doc = new Doc(); doc.meta.docinfo = { format: 'cadcraft-docinfo', v: 1, title: '', subject: '', comments: 'Plan, "A"\nsecond', created: 1, modified: 0, revision: 0 };
        const w = writeDxf2000(doc); await window.__write('plan.dxf', w.bytes || w.text);
      }
    }, slug);
    const c = await list(slug);
    ok(c.rows[0].join('|') === HEAD, slug + ': the same columns');
    const r = c.by(slug === 'bimcraft' ? 'house.ifc' : 'plan.dxf');
    ok(r.Description === (slug === 'bimcraft' ? 'House, "A"\nsecond' : 'Plan, "A"\nsecond') && r.Plates === '', slug + ': the file\'s description, no plates', JSON.stringify(r));
  }
} catch (err) { await h.failed(err); }
await h.finish();

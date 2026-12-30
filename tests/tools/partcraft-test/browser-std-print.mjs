#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-std-print.mjs — 0.16 MW.1171 in the lab page: File › Standard part's Threaded rod, Printed screw and Printed nut
 * (thread family, head or shape, typed length and measures, modeled thread), the refusals, and what M8 × 500 costs on the
 * mesh kernel and with the Exact Solids add-on on.
 *   tools/gpu-remote/run.sh --session <name> --lab -- tools/partcraft-test/browser-std-print.mjs
 *   (on the lab server: node tools/partcraft-test/browser-std-print.mjs)
 *   0.16 MW.1577: `drives` runs only the drive, bit or key checks of the printed screw.
 */
import fs from 'node:fs';
import path from 'node:path';
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
await h.ctx.addInitScript(() => { delete window.showSaveFilePicker; delete window.showOpenFilePicker; });   // Save downloads the file
const { page, ok, pc, built, shot } = h;
const dialogOk = (key) => page.click(`.pc-dialog button[data-key="${key}"]`);
const fresh = async () => { await h.open(); await built(); await page.waitForTimeout(800); const later = page.getByRole('button', { name: 'Not now' }); if (await later.count()) await later.first().click(); };   // the offer to recover the last session
const info = () => pc(() => {
  const p = window.partcraft, st = p.regen.stats;
  return { name: p.part.name, types: p.part.features.map((f) => f.type), configs: !!p.part.configs, std: p.part.stdPart || null, bad: [...p.regen.results.values()].filter((r) => r.status !== 'ok').map((r) => r.message), volume: st.volume, bbox: st.bbox, bodies: st.bodies, tris: p.regen.mesh.indices.length / 3, exact: !!p.regen.exact };
});
async function openDialog() {
  await page.click('.pc-tools [data-cmd="std-part"]');
  const ask = page.locator('.pc-dialog button[data-key="discard"]');
  if (await ask.count()) await ask.click();
  await page.waitForSelector('#pc-std-fam');
}
/** Pick the thread size whose key matches `re`. */
async function pickSize(re) {
  const v = await page.$$eval('#pc-std-size option', (l, src) => (l.find((o) => new RegExp(src).test(o.value)) || {}).value, re.source);
  if (v === undefined) throw new Error('no size ' + re);
  await page.selectOption('#pc-std-size', v);
  return v;
}
async function fill(family, o = {}) {
  await page.selectOption('#pc-std-fam', family);
  if (o.threads) await page.selectOption('[data-std-family]', o.threads);
  if (o.head) await page.selectOption('[data-std-head]', o.head);
  if (o.drive) await page.selectOption('[data-std-drive]', o.drive);
  if (o.shape) await page.selectOption('[data-std-shape]', o.shape);
  if (o.size) await pickSize(o.size);
  await page.locator('[data-std-thread]').setChecked(!!o.modeled);
  if (o.length !== undefined) await page.fill('[data-std-typed-length]', String(o.length));
  if (o.bit) await page.selectOption('[data-std-bit]', o.bit);
  for (const [k, v] of Object.entries(o.measures || {})) await page.fill(`[data-std-measure="${k}"]`, String(v));
  if (o.threadLength !== undefined) await page.fill('[data-std-thread-length]', String(o.threadLength));
}
async function openPart() {
  await pc(() => { window.__before = window.partcraft.part; window.__regen = window.partcraft.regen; });
  const t0 = Date.now();
  await dialogOk('open');
  await page.waitForFunction(() => !document.querySelector('.pc-dialog button[data-key="open"]') && window.partcraft.part !== window.__before, null, { timeout: 240000 });   // the new part, not the last one
  await built();
  // a long thread takes a while: wait for the new part's own build
  const late = await page.waitForFunction(() => { const p = window.partcraft; return p.regen && p.regen !== window.__regen && !!p.regen.stats; }, null, { timeout: 200000 }).then(() => null, () => pc(() => (document.querySelector('[data-status]')?.textContent || '') + ' | ' + Object.keys(window.partcraft.regen || {}).join(',')));
  if (late !== null) throw new Error('no build after ' + (Date.now() - t0) + ' ms: ' + late);
  const ms = Date.now() - t0;
  await pc(() => window.partcraft.view.view('iso'));
  await page.waitForTimeout(300);
  return { ...(await info()), ms };
}
async function make(family, o = {}, pic = '') {
  await openDialog();
  await fill(family, o);
  if (pic) await shot(pic + '-dialog');
  const r = await openPart();
  if (pic) await shot(pic);
  return r;
}
const tall = (r) => +(r.bbox.max[1] - r.bbox.min[1]).toFixed(3);
const good = (r) => !r.bad.length && r.bodies === 1 && r.volume > 0;
const visible = () => page.$$eval('.pc-std [data-std-th-label]', (l) => l.filter((x) => !x.hidden).map((x) => x.textContent));

/** 0.16 MW.1577: the recess of the open screw from its mesh: the loop round the recess on the head's top face, and its floor. */
const recess = (hk, dk) => pc(([hk, dk]) => {
  const P = window.partcraft.regen.mesh.positions, top = new Map(), rim = dk / 2 - 0.2;
  let floor = hk;
  for (let i = 0; i < P.length; i += 3) {
    const x = P[i], y = P[i + 1], z = P[i + 2], r = Math.hypot(x, z);
    if (r >= rim) continue;
    if (Math.abs(y - hk) < 1e-3) top.set(x.toFixed(4) + ' ' + z.toFixed(4), [x, z, r]);
    else if (y > 0.3 && y < floor) floor = y;
  }
  const v = [...top.values()].sort((a, b) => Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]));
  const rmax = Math.max(...v.map((p) => p[2])), rmin = Math.min(...v.map((p) => p[2]));
  // the outer arcs: runs of the loop near the largest radius
  const out = v.map((p) => p[2] > rmin + 0.6 * (rmax - rmin));
  const runs = out.filter((o, i) => o && !out[(i + out.length - 1) % out.length]).length;
  const xs = v.map((p) => p[0]), zs = v.map((p) => p[1]);
  return { across: 2 * rmax, inner: 2 * rmin, lobes: runs, wide: Math.max(...xs) - Math.min(...xs), tall: Math.max(...zs) - Math.min(...zs), depth: hk - floor, points: v.length };
}, [hk, dk]);
/** Every edge of the built mesh (and of an STL's triangles) shared by exactly two triangles. */
function openEdges(tris) {
  const n = new Map(), key = (p) => p.map((c) => Math.round(c * 1e4)).join(',');
  for (const t of tris) for (let k = 0; k < 3; k++) { const a = key(t[k]), b = key(t[(k + 1) % 3]); if (a === b) continue; const e = a < b ? a + ' ' + b : b + ' ' + a; n.set(e, (n.get(e) || 0) + (a < b ? 1 : -1)); }
  return [...n.values()].filter((x) => x !== 0).length;
}
const stlTris = (buf) => {
  const count = buf.readUInt32LE(80);
  if (84 + 50 * count === buf.length) return Array.from({ length: count }, (_, i) => [0, 1, 2].map((k) => [0, 1, 2].map((c) => buf.readFloatLE(84 + 50 * i + 12 + 12 * k + 4 * c))));
  const v = [...buf.toString('utf8').matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].map((m) => [+m[1], +m[2], +m[3]]);
  return Array.from({ length: v.length / 3 }, (_, i) => v.slice(3 * i, 3 * i + 3));
};
const opts = (sel) => page.$$eval(sel + ' option', (l) => l.map((o) => o.value));
const chosen = () => page.$eval('[data-std-bit]', (s) => ({ id: s.value, text: s.options[s.selectedIndex]?.textContent || '' }));
const line = () => page.$eval('[data-std-bit-line]', (p) => (p.hidden ? '' : p.textContent));
const gap = (g) => pc((g) => { window.partcraft.part.printClearance = g; }, g);

async function drives() {
  await fresh();
  console.log('\n== printed screw drives (MW.1577)');
  await gap(0.15);
  await openDialog();
  await fill('print-screw', { threads: 'iso', head: 'socket', size: /^M6$/, length: 20 });
  ok(await page.inputValue('[data-std-drive]') === 'hex', 'cylinder head: Drive starts on the hexagon socket');
  let c = await chosen(), list = await opts('[data-std-bit]');
  ok(c.id === 'i1/4' && !list.includes('m8') && !list.includes('m10') && list.includes('m5') && list.includes('i5/32') && list.at(-1) === 'typed', `M6 hex: ${c.text} chosen; no 8 or 10 mm key; ${list.length - 1} sizes and Typed size`);
  ok((await visible()).join('|') === 'Thread family|Head|Drive|Bit or key|Length (mm)|Head diameter|Head height', 'rows with a bit: ' + (await visible()).join(' | '));
  ok((await opts('[data-std-drive]')).join() === 'hex,lobe,square,slot', 'cylinder head drives: ' + (await opts('[data-std-drive]')).join());
  await page.selectOption('[data-std-drive]', 'lobe');
  c = await chosen();
  ok(c.id === 'T40' && /6\.65 \+ 2 × 0\.15/.test(c.text), 'six-lobe with 0.15 clearance: the largest that fits, ' + c.text);
  await shot('mw1577-1-dialog');
  await page.selectOption('[data-std-head]', 'csk');
  const socketN = { hex: list.length }, cskHex = await (async () => { await page.selectOption('[data-std-drive]', 'hex'); return opts('[data-std-bit]'); })();
  ok(cskHex.length < socketN.hex, `countersunk head: fewer hex keys (${cskHex.length - 1} of ${socketN.hex - 1})`);
  await page.selectOption('[data-std-head]', 'hex');
  ok((await opts('[data-std-drive]')).join() === 'none,hex,lobe,square,slot' && await page.inputValue('[data-std-drive]') === 'none' && await page.locator('[data-std-bit]').isHidden(), 'hexagon head: Drive starts on None and shows no bit list');
  await page.selectOption('[data-std-head]', 'slot');
  ok(await page.locator('[data-std-drive]').isHidden() && await page.locator('[data-std-bit]').isHidden() && (await visible()).includes('Slot width'), 'slotted head: no Drive or bit list, the slot fields as before');
  await page.selectOption('[data-std-head]', 'socket');
  await page.selectOption('[data-std-drive]', 'lobe');
  await page.selectOption('[data-std-bit]', 'T30');
  await shot('mw1577-2-t30');
  let r = await openPart();
  let m = await recess(6, 9);
  ok(good(r) && /M6×1 × 20 T30/.test(r.name) && r.std.drive === 'lobe' && r.std.bit === 'T30', 'T30 screw: ' + r.name + ' ' + r.bad);
  ok(Math.abs(m.across - 5.82) < 0.02 && m.lobes === 6 && Math.abs(m.depth - 0.45 * 5.52) < 0.01, `recess ${m.across.toFixed(3)} across the lobes (5.52 + 0.30), ${m.lobes} outer arcs, ${m.depth.toFixed(3)} deep, ${m.points} points on the loop`);
  await shot('mw1577-3-t30-part');
  await pc(() => window.partcraft.view.view('top')); await page.waitForTimeout(400); await shot('mw1577-4-t30-top');
  // STL through the Export menu
  await page.click('[data-export-menu] summary');
  const dl = page.waitForEvent('download', { timeout: 30000 });
  await page.click('[data-export-menu] [data-cmd="export-stl"]');
  const okBtn = page.locator('.pc-dialog button.is-primary');
  if (await okBtn.waitFor({ timeout: 3000 }).then(() => true, () => false)) await okBtn.click();
  const stl = stlTris(fs.readFileSync(await (await dl).path()));
  ok(stl.length > 100 && openEdges(stl) === 0, `STL of the T30 screw is closed: ${stl.length} triangles, ${openEdges(stl)} open edges`);
  // save, reopen, the window again
  const sdl = page.waitForEvent('download', { timeout: 30000 });
  await page.keyboard.press('Control+s');
  const saved = path.join(out, 'mw1577-t30.partcraft.json');
  fs.copyFileSync(await (await sdl).path(), saved);
  const file = JSON.parse(fs.readFileSync(saved, 'utf8'));
  ok(file.stdPart.bit === 'T30' && file.stdPart.drive === 'lobe' && file.stdPart.head === 'socket' && file.printClearance === 0.15, 'the saved file: ' + JSON.stringify(file.stdPart));
  await fresh();
  await page.setInputFiles('[data-file]', saved);
  await page.waitForFunction(() => window.partcraft.part.stdPart?.bit === 'T30', null, { timeout: 60000 });
  await built();
  await openDialog();
  c = await chosen();
  ok(await page.inputValue('#pc-std-fam') === 'print-screw' && await page.inputValue('[data-std-head]') === 'socket' && await page.inputValue('[data-std-drive]') === 'lobe' && c.id === 'T30' && await page.inputValue('#pc-std-size') === 'M6' && await page.inputValue('[data-std-typed-length]') === '20', 'reopened file: Standard part starts on the screw, ' + c.text);
  await pickSize(/^M3$/);
  c = await chosen();
  let said = await line();
  ok(c.id !== 'T30' && /T30 does not fit/.test(said) && said.includes(c.id), `M3: steps down to ${c.id}; "${said}"`);
  await shot('mw1577-5-stepped');
  await pickSize(/^M6$/);
  await page.selectOption('[data-std-drive]', 'square');
  await page.selectOption('[data-std-bit]', 'sq2');
  r = await openPart();
  m = await recess(6, 9);
  ok(good(r) && Math.abs(m.wide - 3.64) < 0.01 && Math.abs(m.tall - 3.64) < 0.01 && Math.abs(m.depth - 0.9 * 3.34) < 0.01 && /square 2/.test(r.name), `square 2: ${m.wide.toFixed(3)} × ${m.tall.toFixed(3)}, ${m.depth.toFixed(3)} deep; ${r.name}`);
  r = await make('print-screw', { head: 'socket', drive: 'hex', size: /^M6$/, length: 20, bit: 'i5/32' }, 'mw1577-6-hex532');
  m = await recess(6, 9);
  ok(good(r) && Math.abs(Math.min(m.wide, m.tall) - (3.96875 + 0.3)) < 0.01 && Math.abs(m.depth - 0.6 * 3.96875) < 0.01 && /hex 5\/32 in/.test(r.name), `hex 5/32 in: ${Math.min(m.wide, m.tall).toFixed(3)} across the flats, ${m.depth.toFixed(3)} deep; ${r.name}`);
  r = await make('print-screw', { head: 'csk', drive: 'lobe', size: /^M6$/, length: 20 }, 'mw1577-7-csk');
  ok(good(r) && /Countersunk screw .* T40/.test(r.name), 'countersunk six-lobe: ' + r.name + ' ' + r.bad);
  r = await make('print-screw', { head: 'hex', drive: 'lobe', size: /^M8$/, length: 20 }, 'mw1577-8-hexhead');
  ok(good(r) && r.std.head === 'hex' && r.std.drive === 'lobe', 'hexagon head with a six-lobe recess: ' + r.name + ' ' + r.bad);
  await openDialog();
  await fill('print-screw', { head: 'socket', drive: 'square', size: /^M6$/, bit: 'typed', measures: { sw: 3, sd: 2 } });
  ok((await visible()).includes('Square across flats') && (await visible()).includes('Recess depth'), 'Typed size shows the two fields: ' + (await visible()).join(' | '));
  r = await openPart();
  m = await recess(6, 9);
  ok(good(r) && Math.abs(m.wide - 3) < 0.01 && Math.abs(m.depth - 2) < 0.01 && r.std.bit === 'typed', `typed 3 × 2: ${m.wide.toFixed(3)} wide, ${m.depth.toFixed(3)} deep; ${r.name}`);
  r = await make('print-screw', { head: 'socket', drive: 'lobe', size: /^M6$/, length: 20, bit: 'T30', modeled: true }, 'mw1577-9-modeled');
  ok(good(r) && !r.configs && r.std.bit === 'T30' && r.std.thread === 'modelled' && /modeled thread$/.test(r.name), 'modeled thread keeps drive and bit: ' + r.name + ' ' + r.bad);
  await gap(0);
  await openDialog();
  await fill('print-screw', { head: 'socket', drive: 'lobe', size: /^M6$/, modeled: false });
  await page.selectOption('[data-std-bit]', 'T30');
  c = await chosen();
  ok(c.text === 'T30, 5.52 mm', 'no clearance on the open part: the nominal size, ' + c.text);
  await dialogOk('cancel');
}

const tail = process.argv.includes('tail');   // only the nuts, M8 × 500 and Exact Solids
try {
  if (process.argv.includes('drives')) {
    await drives();
    const bad = h.problems.filter((x) => !/status of 429/.test(x));
    ok(bad.length === 0, 'no console errors' + (bad.length ? ': ' + bad.join('; ') : ''));
    await h.finish();
  }
  await fresh();
  let r;
  if (!tail) {
  console.log('\n== the window');
  await openDialog();
  const fams = await page.$$eval('#pc-std-fam option', (l) => l.map((o) => o.value + ':' + o.textContent));
  ok(['thread-rod:Threaded rod', 'print-screw:Printed screw', 'print-nut:Printed nut'].every((x) => fams.some((f) => f.startsWith(x))), 'the family list has the three: ' + fams.slice(-3).join(' | '));
  ok((await visible()).length === 0, 'the ISO hex bolt shows none of the new rows');
  await page.selectOption('#pc-std-fam', 'thread-rod');
  const threads = await page.$$eval('[data-std-family] option', (l) => l.map((o) => o.textContent));
  ok(threads.length === 8 && /ISO metric coarse/.test(threads[0]) && /Whitworth/.test(threads.join()) && /Your sizes/.test(threads[7]), 'thread families: ' + threads.join(' | '));
  ok((await page.textContent('[data-std-note]')).trim() === 'PartCraft\'s own sizes', 'the line "PartCraft\'s own sizes"');
  ok((await visible()).join('|') === 'Thread family|Length (mm)', 'rod rows: ' + (await visible()).join(' | '));
  await page.selectOption('[data-std-family]', 'yours');
  ok(await page.locator('[data-std-no-yours]').isVisible(), 'Your sizes with none says how to add one');
  await page.selectOption('[data-std-family]', 'iso');
  await page.selectOption('#pc-std-fam', 'print-screw');
  for (const [head, want] of [['hex', 'Drive|Length (mm)|Head across flats|Head height'], ['socket', 'Drive|Bit or key|Length (mm)|Head diameter|Head height'], ['csk', 'Drive|Bit or key|Length (mm)|Head diameter'], ['thumb', 'Drive|Length (mm)|Head diameter|Head height'], ['slot', 'Length (mm)|Head diameter|Head height|Slot width|Slot depth']]) {
    await page.selectOption('[data-std-head]', head);
    const got = (await visible()).join('|');
    ok(got === 'Thread family|Head|' + want, head + ' fields: ' + got);
  }
  await page.selectOption('[data-std-head]', 'socket');
  await pickSize(/^M8$/);
  await page.selectOption('[data-std-bit]', 'typed');
  ok(await page.getAttribute('[data-std-measure="sw"]', 'placeholder') === '6.4' && await page.getAttribute('[data-std-measure="dk"]', 'placeholder') === '12', 'M8 starting values are shown: socket 6.4, head 12');
  await shot('mw1171-1-dialog-screw');
  await dialogOk('cancel');

  console.log('\n== threaded rods');
  r = await make('thread-rod', { size: /^M8$/, modeled: true, length: 60 }, 'mw1171-2-rod-m8');
  ok(good(r) && !r.configs && tall(r) === 60 && /M8.*60.*modeled thread$/.test(r.name), `M8 × 60: ${r.name}; ${r.tris} triangles ${r.bad}`);
  r = await make('thread-rod', { threads: 'unc', size: /^1\/4/, modeled: true, length: 50.8 });
  ok(good(r) && tall(r) === 50.8 && /1\/4-20/.test(r.name), `1/4-20 UNC × 2 in: ${r.name} ${r.bad}`);
  r = await make('thread-rod', { threads: 'bsw', size: /^3\/8/, modeled: true, length: 50 });
  ok(good(r) && tall(r) === 50 && /3\/8/.test(r.name) && /Whitworth/i.test(r.name), `3/8 Whitworth × 50: ${r.name} ${r.bad}`);
  r = await make('thread-rod', { threads: 'iso', size: /^M10$/, length: 45 });
  ok(good(r) && r.configs && tall(r) === 45 && !/modeled/.test(r.name), 'without Modeled thread: a parametric rod with a size list: ' + r.name);

  console.log('\n== printed screws');
  for (const [head, high] of [['hex', 5.2], ['socket', 8], ['csk', 4], ['thumb', 6.4], ['slot', 5.6]]) {
    r = await make('print-screw', { threads: 'iso', head, size: /^M8$/, modeled: true, length: 30 }, 'mw1171-3-screw-' + head);
    ok(good(r) && !r.configs && Math.abs(tall(r) - 30 - high) < 0.06 && /modeled thread$/.test(r.name) && r.std.family === 'print-screw', `${head}: ${r.name}; ${tall(r)} mm long overall, ${r.tris} triangles ${r.bad}`);
  }
  r = await make('print-screw', { head: 'socket', size: /^M8$/, length: 40, bit: 'typed', measures: { dk: 16, sd: 5 } });
  ok(good(r) && r.configs && tall(r) === 48 && Math.abs(r.bbox.max[0] - r.bbox.min[0] - 16) < 0.05, 'typed head diameter 16 and socket depth 5 are used: ' + r.name);
  r = await make('print-screw', { head: 'hex', size: /^M8$/, modeled: true, length: 30, threadLength: 10 }, 'mw1171-4-screw-thread10');
  const th = await pc(() => window.partcraft.part.features.find((f) => f.type === 'thread').length);
  ok(good(r) && th === 10, 'thread length 10 from the tip: the Thread step is ' + th + ' mm');
  await openDialog();
  await page.selectOption('#pc-std-fam', 'print-screw');
  ok(await page.inputValue('[data-std-typed-length]') === '30' && await page.inputValue('[data-std-head]') === 'hex' && await page.locator('[data-std-thread]').isChecked() && await page.inputValue('[data-std-thread-length]') === '10', 'the window remembers head, length, thread length and the box');
  await fill('print-screw', { head: 'socket', size: /^M8$/, modeled: false, bit: 'typed', measures: { sd: 7.5 } });
  await dialogOk('open');
  await page.waitForFunction(() => /leaves 0\.5 mm/.test(document.querySelector('.pc-dialog')?.textContent || ''), null, { timeout: 10000 });
  await shot('mw1171-5-refusal');
  ok(true, 'a socket that leaves 0.5 mm is refused in words');
  await dialogOk('cancel');
  for (const [name, o, re] of [['length under two pitches', { threads: 'iso', size: /^M36$/, length: 6 }, /shorter than two pitches/], ['countersunk M3', { threads: 'iso', head: 'csk', size: /^M8$/, length: 30 }, null]]) {
    await openDialog();
    if (re) {
      await fill('thread-rod', o);
      await dialogOk('open');
      await page.waitForFunction((s) => new RegExp(s).test(document.querySelector('.pc-dialog')?.textContent || ''), re.source, { timeout: 10000 });
      ok(true, name + ' is refused in words');
    } else {
      await fill('print-screw', o);
      const keys = await page.$$eval('#pc-std-size option', (l) => l.map((x) => x.value));
      ok(!keys.includes('M3') && keys.includes('M8'), 'a countersunk head is not offered on M3 (its socket leaves too little head)');
    }
    await dialogOk('cancel');
  }

  }
  if (process.argv.includes('screws')) await h.finish();   // the window, the rods and the screws only
  if (!process.argv.includes('exact')) {
  console.log('\n== printed nuts');
  for (const [shape, o] of [['hex', { threads: 'isof', size: /^M8×1$/ }], ['square', { threads: 'iso', size: /^M8$/ }]]) {
    r = await make('print-nut', { ...o, shape, modeled: true }, 'mw1171-6-nut-' + shape);
    ok(good(r) && !r.configs && Math.abs(tall(r) - 6.4) < 0.01 && new RegExp((shape === 'hex' ? '^Hexagon' : '^Square') + ' nut M8.*modeled thread$').test(r.name), `${shape}: ${r.name}; ${r.tris} triangles ${r.bad}`);
  }

  console.log('\n== long rods');
  await openDialog();
  await fill('thread-rod', { threads: 'iso', size: /^M8$/, modeled: true, length: 500 });
  await dialogOk('open');
  await page.waitForFunction(() => /at most 200 mm/.test(document.querySelector('.pc-dialog')?.textContent || ''), null, { timeout: 10000 });
  await shot('mw1171-7-too-long');
  ok(true, 'M8 × 500 with a modeled thread is refused in words');
  await dialogOk('cancel');
  r = await make('thread-rod', { threads: 'iso', size: /^M8$/, modeled: false, length: 500 });
  ok(good(r) && tall(r) === 500, `without a modeled thread 500 mm builds: ${r.tris} triangles`);
  r = await make('thread-rod', { threads: 'iso', size: /^M8$/, modeled: true, length: 200 }, 'mw1171-7-rod200');
  ok(good(r) && tall(r) === 200, `mesh kernel M8 × 200: ${r.tris} triangles, ${(r.ms / 1000).toFixed(1)} s to open ${r.bad}`);
  }
  await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
  await fresh();
  ok(await pc(() => !!(window.ccExactSolids && window.ccExactSolids.on)), 'Exact Solids is on');
  r = await make('thread-rod', { threads: 'iso', size: /^M8$/, modeled: true, length: 60 });
  ok(good(r) && tall(r) === 60, `Exact Solids M8 × 60: exact ${r.exact}, ${r.tris} triangles, ${(r.ms / 1000).toFixed(1)} s ${r.bad}`);
  r = await make('print-screw', { threads: 'iso', head: 'thumb', size: /^M8$/, modeled: true, length: 30 });
  console.log(`  note Exact Solids thumb screw: exact ${r.exact}, bodies ${r.bodies}, ${r.tris} triangles ${r.bad}`);
  ok(good(r), 'Exact Solids: the knurled thumb screw builds ' + r.bad);
  r = await make('print-screw', { threads: 'iso', head: 'slot', size: /^M8$/, modeled: true, length: 30 });
  ok(good(r), 'Exact Solids: the slotted screw builds ' + r.bad);
  r = await make('thread-rod', { threads: 'iso', size: /^M8$/, modeled: true, length: 200 });
  ok(good(r) && Math.abs(tall(r) - 200) < 0.01, `Exact Solids M8 × 200: exact ${r.exact}, ${r.tris} triangles, ${(r.ms / 1000).toFixed(1)} s ${r.bad}`);
  await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); delete (p.on || {})['exact-solids']; localStorage.setItem(k, JSON.stringify(p)); });
  const problems = h.problems.filter((x) => !/status of 429/.test(x));
  ok(problems.length === 0, 'no console errors' + (problems.length ? ': ' + problems.join('; ') : ''));
} catch (e) { await h.failed(e); }
await h.finish();

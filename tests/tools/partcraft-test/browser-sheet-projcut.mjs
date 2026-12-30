/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// time-limit: 300
/**
 * browser-sheet-projcut.mjs — 0.16 MW.1801 in /lab/partcraft: Projected cut from the menu across the bend of a U channel: the
 * flat pattern and DXF, First wall, editing the sketch, the other direction, save and reopen, a rolled tube, a refusal.
 *   tools/gpu-remote/run.sh --session mw1801 --lab -- tools/partcraft-test/browser-sheet-projcut.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const { launch, labCookie, machine, BASE } = await import('../gpu-remote/browser.mjs');
const { quietInit } = await import('./browser-harness.mjs');
const OUT = path.join(REPO, 'tmp/mw1801');
fs.mkdirSync(OUT, { recursive: true });
const PI = Math.PI;
let pass = 0, fail = 0;
// also kept in a file: the runner fetches tmp/ back even when the console output is lost
const say = (t) => { console.log(t); fs.appendFileSync(path.join(OUT, 'run.txt'), t + '\n'); };
const ok = (c, m) => { if (c) pass++; else fail++; say((c ? '  ok   ' : '  FAIL ') + m); };
for (const ev of ['uncaughtException', 'unhandledRejection']) process.on(ev, (e) => { say(ev + ': ' + (e?.stack || e)); process.exitCode = 1; });
fs.rmSync(path.join(OUT, 'run.txt'), { force: true });
say('start');
process.on('exit', (c) => fs.appendFileSync(path.join(OUT, 'run.txt'), 'exit ' + c + '\n'));
// ip=<the server holding this lab>: the workstation's Chrome goes there when the public name points elsewhere
const ip = process.argv.find((x) => x.startsWith('ip='))?.slice(3);
const browser = await launch({ webgl: true, ...(ip && process.env.CC_GPU_REMOTE === '1' ? { args: ['--host-resolver-rules=MAP getcadcraft.com ' + ip, '--ignore-certificate-errors'] } : {}) });
say('browser up');
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addCookies(labCookie());
await ctx.addCookies([{ name: 'cc_lang', value: 'en', domain: 'getcadcraft.com', path: '/' }]);
await ctx.addInitScript(() => { try { localStorage.removeItem('partcraft.exactKernel'); localStorage.removeItem('cc-workspace'); } catch { /* no storage */ } });
await quietInit(ctx);
const page = await ctx.newPage();
const problems = [];
page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const pc = (fn, a) => page.evaluate(fn, a);
const built = () => page.evaluate(() => window.partcraft.built());
const shot = async (n) => { await page.waitForTimeout(400); await page.screenshot({ path: path.join(OUT, n + '.png') }); };
const feats = () => pc(() => window.partcraft.part.features.map((f) => ({ ...f, status: window.partcraft.regen.results.get(f.id)?.status, message: window.partcraft.regen.results.get(f.id)?.message, info: window.partcraft.regen.results.get(f.id)?.info })));
const stats = () => pc(() => ({ v: window.partcraft.regen.stats.volume, bodies: window.partcraft.regen.stats.bodies }));
const look = async () => { await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await page.waitForTimeout(700); };
// the Features menu where the layout has it, else the Ribbon's Surfaces tab (the account's own layout decides)
const menu = async (cmd) => {
  if (await page.locator('[data-features-menu] > summary').isVisible()) { await page.click('[data-features-menu] > summary'); await page.click(`[data-features-menu] [data-cmd="${cmd}"]`); }
  else {
    await page.getByText('Surfaces', { exact: true }).first().click();
    const name = cmd === 'sheetprojcut' ? 'Projected cut' : 'Convert to sheet metal';
    const b = page.getByRole('button', { name: new RegExp(name) }).filter({ visible: true }).first();
    if (!(await b.count())) say('  ribbon buttons: ' + (await page.locator('button:visible').allTextContents()).join(' / '));
    await b.click({ timeout: 8000 });
    say('  (from the Ribbon, Surfaces tab)');
  }
  await built();
};
const openText = async (t) => { await pc((x) => window.partcraft.openText(x, 'Flat.partcraft.json'), t); await built(); await look(); };
/** A real click on the round face: the point of it that looks at the camera, at `along` on the axis (axis: 'y' or 'z'). */
const clickRound = async (axis, radius, along, turn = 0) => {
  const p = await pc(([ax, r, h, turn0]) => {
    const c = window.partcraft.view.camera.position, a = ax === 'z' ? [c.x, c.y] : [c.x, c.z], th = Math.atan2(a[1], a[0]) + turn0;
    const q = ax === 'z' ? [r * Math.cos(th), r * Math.sin(th), h] : [r * Math.cos(th), h, r * Math.sin(th)];
    const v = window.partcraft.view, s = c.clone().set(...q).project(v.camera), b = v.canvas.getBoundingClientRect();
    return [b.left + (s.x + 1) / 2 * b.width, b.top + (1 - s.y) / 2 * b.height];
  }, [axis, radius, along, turn]);
  await page.mouse.click(p[0], p[1]); await built();
};
const flatFacts = async () => {
  await page.click('[data-props] [data-sheet-flat]');
  await page.waitForSelector('[data-sheet-flat-svg], [data-sheet-flat-block] .pc-msg', { timeout: 30000 });
  return (await page.textContent('[data-sheet-flat-block]')).replace(/\s+/g, ' ');
};
const dxfOf = async (name) => {
  const [d] = await Promise.all([page.waitForEvent('download'), page.click('[data-props] [data-sheet-dxf]')]);
  const f = path.join(OUT, name); await d.saveAs(f);
  const t = fs.readFileSync(f, 'utf8').split(/\r?\n/).map((x) => x.trim()), out = [];
  let e = null;
  for (let i = 0; i + 1 < t.length; i += 2) { if (t[i] === '0') { if (e) out.push(e); e = { type: t[i + 1] }; } else if (e) e[t[i]] = t[i + 1]; }
  return out.filter((x) => x['8'] === 'OUTLINE');
};
const flatData = () => pc(async () => { const U = await import('/assets/apps/partcraft/dev/sheet-unfold.js'); const fl = U.flatFromRegen(window.partcraft.part, window.partcraft.regen); return { box: fl.box, area: fl.area, segs: fl.segs }; });
const select = (type) => pc((ty) => window.partcraft.selectFeature(window.partcraft.part.features.find((x) => x.type === ty).id), type);
const last = async (type) => (await feats()).filter((f) => f.type === type).pop();
const sk2page = (p) => pc((q) => { const e = window.partcraft.editor, r = e.canvas.getBoundingClientRect(), [x, y] = e.toScreen(q); return [r.left + x, r.top + y]; }, p);
const move = async (p) => { const [x, y] = await sk2page(p); await page.mouse.move(x, y, { steps: 4 }); };
const at = async (p) => { await move(p); const [x, y] = await sk2page(p); await page.mouse.click(x, y); await page.waitForTimeout(100); };
const tool = (n) => pc((x) => window.partcraft.editor.setTool(x), n);
const zoomTo = (cx, cy, s = 7) => pc((v) => { const e = window.partcraft.editor; Object.assign(e.view, v); e.draw(); }, { cx, cy, s });
const finish = async () => {
  const c = page.locator('[data-cmd="exit-sketch"]:visible');
  if (await c.count()) await c.first().click(); else await page.getByRole('button', { name: /Exit the sketch/ }).filter({ visible: true }).first().click();
  await built(); await page.waitForTimeout(400);
};
const flatShot = async (n) => { const e = page.locator('[data-sheet-flat-svg]').first(); await e.scrollIntoViewIfNeeded(); await e.screenshot({ path: path.join(OUT, n + '.png') }); };
const tubeJson = (extra) => pc((o) => {
  const { P, S } = window.partcraft, part = P.newPart('Tube'), sk = S.newSketch();
  S.addCircle(sk, [0, 0], 50); S.addCircle(sk, [0, 0], 48);
  const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
  P.addFeature(part, 'extrude', { sketch: s.id, op: 'add', depth: 150 });
  if (o.hole) { const h = S.newSketch(); S.addCircle(h, [0, -40], 6); const hs = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: h }); P.addFeature(part, 'extrude', { sketch: hs.id, op: 'cut', end: 'through' }); }
  return JSON.stringify(part);
}, extra || {});
/** A U channel (web 40 wide, two 90° flanges, t 2, r 2, 100 long), a plane above it and a circle on that plane. */
const channelJson = (o) => pc((o) => {
  const { P, S } = window.partcraft, part = P.newPart('Channel'), sk = S.newSketch();
  if (o.side) { S.addLine(sk, [20, 0], [-20, 0]); S.addLine(sk, [-20, 0], [-20, -30]); S.addLine(sk, [-20, -30], [20, -30]); }
  else { S.addLine(sk, [-20, -30], [-20, 0]); S.addLine(sk, [-20, 0], [20, 0]); S.addLine(sk, [20, 0], [20, -30]); }
  const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
  P.addFeature(part, 'sheetbase', { sketch: s.id, t: 2, r: 2, k: 0.44, depth: 100 });
  const pl = P.addFeature(part, 'plane', { method: 'offset', refs: [{ kind: 'base', name: 'top' }], d: 40, flip: false });
  const c = S.newSketch(); S.addCircle(c, [o.x, -50], o.r);   // on the plane, y points to world -Z
  P.addFeature(part, 'sketch', { plane: { kind: 'ref', feature: pl.id }, sketch: c });
  return JSON.stringify(part);
}, o);
const projInfo = async () => (await last('sheetprojcut'));
const setProp = async (label, value) => { await page.selectOption(`[data-props] select:near(:text("${label}"))`, value); await built(); };
const throughSelect = () => page.locator('[data-props] select').filter({ has: page.locator('option[value="first"]') });
try {
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.partcraft?.regen, null, { timeout: 90000 });
  say('machine: ' + await machine(page));
  if ((await pc(() => document.querySelector('main').dataset.activeWorkspace)) !== 'design') { await page.selectOption('[data-workspace]', 'design'); await page.waitForTimeout(300); }

  say('\n== (a) a U channel, a circle above the bend line, Projected cut from the menu');
  await openText(await channelJson({ x: 16, r: 3 }));
  const v0 = (await stats()).v;
  await menu('sheetprojcut');
  let f = await projInfo();
  ok(f && f.status === 'ok' && f.info?.projcut?.loops === 1 && f.info.projcut.walls === 2 && (await stats()).bodies === 1, `cut over the web and the bend, one outline: ${f?.message || ''} ${JSON.stringify(f?.info?.projcut && { loops: f.info.projcut.loops, walls: f.info.projcut.walls })}`);
  ok(v0 - (await stats()).v > 40, 'volume removed: ' + (v0 - (await stats()).v).toFixed(2));
  await look(); await shot('01-cut-across-bend');
  await select('sheetprojcut');
  const props = (await page.textContent('[data-props]')).replace(/\s+/g, ' ');
  ok(/Through all/.test(props) && /Flat outline tolerance/.test(props) && /Edit the sketch/.test(props), 'properties: ' + props.slice(0, 160));
  await flatFacts(); await flatShot('02-flat');
  let dxf = await dxfOf('channel.dxf');
  ok(dxf.filter((e) => e.type === 'ARC').length >= 2, 'DXF outline has arcs: ' + dxf.map((e) => e.type).join());
  let fl = await flatData();
  say('  flat segments: ' + fl.segs.map((s) => s.type).join());

  say('\n== (b) edit the sketch with the button: a second circle on the web');
  await page.click('[data-props] [data-sheet-proj-edit]');
  await page.waitForFunction(() => window.partcraft.mode === 'sketch', null, { timeout: 20000 });
  await page.waitForTimeout(800);
  await zoomTo(0, -50);
  await tool('circle'); await at([0, -50]); await at([5, -50]); await page.keyboard.press('Escape');
  await finish();
  f = await projInfo();
  ok(f?.status === 'ok' && f.info.projcut.loops === 2, `the cut follows the sketch: ${f?.info?.projcut?.loops} outlines ${f?.message || ''}`);
  await look(); await shot('03-two-openings');
  fl = await flatData();
  ok(fl.segs.some((s) => s.type === 'circle' && Math.abs(s.r - 5) < 1e-6), 'the circle on the web is a true circle in the flat');

  say('\n== (c) save, reopen');
  const v1 = (await stats()).v, saved = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await openText(saved);
  f = await projInfo();
  ok(f?.status === 'ok' && Math.abs((await stats()).v - v1) < 1e-6, 'saved, reopened, the same; file version ' + JSON.parse(saved).version);
  await select('sheetprojcut');
  await page.locator('[data-props] label').filter({ hasText: 'Other direction' }).click(); await built();
  f = await projInfo();
  ok(f?.status === 'error' && /nothing is cut/.test(f.message), 'the other direction says why: ' + f?.message);
  await page.keyboard.press('Control+z'); await built();
  ok((await projInfo())?.status === 'ok', 'undo puts it back');

  say('\n== (d) First wall on a channel lying on its side');
  await openText(await channelJson({ side: true, x: 0, r: 5 }));
  const v2 = (await stats()).v;
  await menu('sheetprojcut');
  const all = v2 - (await stats()).v;
  await select('sheetprojcut');
  await throughSelect().selectOption('first'); await built();
  const one = v2 - (await stats()).v;
  ok(Math.abs(all - 2 * PI * 25 * 2) < 0.2 && Math.abs(one - PI * 25 * 2) < 0.1, `through all ${all.toFixed(2)}, first wall ${one.toFixed(2)}`);
  await look(); await shot('04-first-wall');

  say('\n== (e) a slot in a rolled tube');
  await openText(await pc(() => {
    const { P, S } = window.partcraft, part = P.newPart('Tube'), sk = S.newSketch();
    S.addCircle(sk, [0, 0], 50); S.addCircle(sk, [0, 0], 48);
    const s = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
    P.addFeature(part, 'extrude', { sketch: s.id, op: 'add', depth: 150 });
    return JSON.stringify(part);
  }));
  await clickRound('z', 50, 75);
  await menu('sheetconvert');
  await pc(async () => {
    const { P, S } = window.partcraft;
    window.partcraft.commit('slot', () => {
      const part = window.partcraft.part;
      const pl = P.addFeature(part, 'plane', { method: 'offset', refs: [{ kind: 'base', name: 'top' }], d: 80, flip: false });
      const c = S.newSketch(); S.addRect(c, [-6, -110], [6, -40]);
      P.addFeature(part, 'sketch', { plane: { kind: 'ref', feature: pl.id }, sketch: c });
    });
  });
  await built();
  const v3 = (await stats()).v;
  await menu('sheetprojcut');
  await select('sheetprojcut');
  await throughSelect().selectOption('first'); await built();
  f = await projInfo();
  ok(f?.status === 'ok' && v3 - (await stats()).v > 1600 && v3 - (await stats()).v < 1800, `slot in the tube: ${(v3 - (await stats()).v).toFixed(1)} mm3 ${f?.message || ''}`);
  await look(); await shot('05-tube-slot');
  await flatFacts(); await flatShot('06-tube-flat');

  say('\n== (f) refused in words: the outline past the side flange');
  await openText(await channelJson({ x: 16, r: 6 }));
  await menu('sheetprojcut');
  f = await projInfo();
  ok(f?.status === 'error' && /runs along the projection/.test(f.message), f?.message);
  await shot('07-refused');
  ok(!problems.length, 'no console errors: ' + problems.join(' | '));
} catch (e) { ok(false, e.stack); await shot('99-error'); }
await browser.close();
say(`browser sheet projected cut: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev public_html/assets/scripts public_html/assets/vendor/manifold-3d
/**
 * browser-measure-round-points.mjs — MW.1252 on https://getcadcraft.com/lab/partcraft, by real clicks and keys: nearest, center
 * and farthest between two hole walls (and rim circles), the Main distance choice, keeping it as a parameter that follows the
 * part, inches; then points against a body from a sketch, a click and typed numbers, the hover line, Copy, Save as CSV, two
 * bodies and the assistant's measure tool. First on the mesh kernel, then with Exact Solids.
 *   tools/gpu-remote/run.sh --session mw1252 --lab -- tools/partcraft-test/browser-measure-round-points.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE, machine } from '../gpu-remote/browser.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(REPO, 'tmp/mw1252/shots'); fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
await ctx.addCookies([...labCookie(), { name: 'cc_lang', value: 'en', domain: 'getcadcraft.com', path: '/', secure: true }]);   // English whatever the shared test account last chose
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('cc-workspace', 'standard'); localStorage.removeItem('cc-workspace-app'); localStorage.setItem('cc-hint-closed:partcraft', '1'); } catch { /* no storage */ } });
const page = await ctx.newPage();
const problems = [];
let limited = 0;   // the site's rate limit answering 429 is not the app's error
page.on('console', (m) => { if (m.type() !== 'error' || /\/api\/(library|account)\//.test(m.location()?.url || '')) return; if (/status of 429/.test(m.text())) limited++; else problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
page.on('response', (r) => { if (r.status() >= 400) console.log('  note: ' + r.status() + ' ' + r.url()); });
const pc = (fn, a) => page.evaluate(fn, a);
const settle = async () => { await pc(() => window.partcraft.built()); await page.waitForTimeout(350); await pc(() => window.partcraft.built()); };
const idle = () => page.waitForFunction(() => !document.querySelector('[data-measure]')?.textContent.includes('Working it out'), null, { timeout: 30000 });
const noRecover = async () => { await page.waitForTimeout(600); await pc(() => document.querySelector('dialog[data-autosave-dialog]')?.close()); };
const shot = async (n) => { await page.waitForTimeout(250); await page.screenshot({ path: path.join(OUT, n + '.png') }); };
const rows = () => pc(() => [...document.querySelectorAll('[data-measure] dt')].map((d) => [d.textContent, d.nextElementSibling.textContent]));
const all = (r, k) => r.filter(([x]) => x === k).map(([, v]) => v);
const row = (r, k) => all(r, k)[0];
const show = (r) => r.map((x) => x.join(': ')).join(' · ');
const num = (s) => parseFloat(String(s).replace(/^[^\d−-]*/, ''));

const measureOn = async () => { if (!(await page.$('[data-measure]'))) { await page.focus('.pc-stage canvas'); await page.keyboard.press('m'); } await page.waitForSelector('[data-measure]'); };
const clear = async () => { await pc(() => { const b = document.querySelector('[data-measure-clear]'); if (b && !b.disabled) b.click(); }); };
const screen = (p) => pc((p) => { const cam = window.partcraft.view.camera, v = cam.position.clone().set(...p).project(cam), r = window.partcraft.view.canvas.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; }, p);
const still = async () => {
  let last = '';
  for (let i = 0; i < 40; i++) {
    const now = await pc(() => { const c = window.partcraft.view.camera; return [...c.position.toArray(), ...c.quaternion.toArray(), c.zoom].map((v) => v.toFixed(5)).join(); });
    if (now === last) return;
    last = now; await page.waitForTimeout(200);
  }
};
const click = async (p) => {
  await still();
  const [x, y] = await screen(p);
  const covered = await pc(([x, y]) => document.elementFromPoint(x, y) !== window.partcraft.view.canvas, [x, y]);
  if (covered) console.log('  note: a card covers ' + p.join(','));
  await page.mouse.move(x, y); await page.mouse.click(x, y); await page.waitForTimeout(150); await idle();
};
const marked = () => pc(() => { let n = 0; window.partcraft.view.overlays.get('measure')?.traverse((o) => { if (o.isPoints) n += o.geometry.attributes.position.count; }); return n; });

/** A part from sketches: [{ plane, draw, depth, op }] → opened in the app. */
let EXACT = false;
/** Exact Solids switched on from the kernel chip, as a person does it. */
const exactOn = async () => {
  const built = () => page.waitForFunction(() => window.partcraft.regen.krn, null, { timeout: 20000 }).then(() => true, () => false);
  if (await built()) return;
  try {
    await page.click('[aria-haspopup="menu"]:has-text("Mesh kernel")', { timeout: 5000 });
    await page.click('text="Exact Solids"', { timeout: 5000 });
    await built();
  } catch (e) { console.log('  note: kernel chip: ' + e.message.split('\n')[0]); }
};
const openPart = async (list, kernel = EXACT ? 'exact' : '') => {
  await pc(async ([list, kernel]) => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
    const part = P.newPart('T');
    for (const o of list) {
      const sk = S.newSketch();
      for (const r of o.rects || []) S.addRect(sk, r[0], r[1]);
      for (const c of o.circles || []) S.addCircle(sk, c[0], c[1]);
      for (const p of o.points || []) S.addPoint(sk, p[0], p[1]);
      const sf = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: o.plane || 'top' }, sketch: sk });
      if (o.depth) P.addFeature(part, 'extrude', { sketch: sf.id, depth: o.depth, ...(o.op ? { op: o.op } : {}) });
    }
    if (kernel) part.kernel = kernel;
    window.partcraft.openText(P.toJSON(part), 'T.partcraft.json');
  }, [list, kernel]);
  await open2();
  if (kernel === 'exact') { await exactOn(); await settle(); ok(await pc(() => !!window.partcraft.regen.krn && !window.partcraft.regen.krn.fallback), 'built on Exact Solids'); }
  console.log('  note: built by ' + await pc(() => { const k = window.partcraft.regen.krn; return k ? k.engine + (k.method ? ' ' + k.method : '') + (k.fallback ? ' (fallback)' : '') : window.partcraft.regen.exact ? 'exact worker' : 'the mesh kernel'; }));
};
const open2 = async () => {
  if (await page.$('dialog[open] button[data-key="discard"]')) await page.click('dialog[open] button[data-key="discard"]');
  await settle(); await noRecover();
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); });
  await page.waitForTimeout(400);
  await aside();
};
/** The part smaller and to the right of where the Measure card opens. */
const aside = async () => {
  await pc(() => {
    const v = window.partcraft.view, c = v.camera, r = v.canvas.getBoundingClientRect();
    c.zoom *= 0.6; c.updateProjectionMatrix(); c.updateMatrixWorld();
    const right = c.position.clone().setFromMatrixColumn(c.matrixWorld, 0).normalize();
    const at = v.controls.target.clone(), px = (q) => (q.clone().project(c).x + 1) / 2 * r.width;
    const mm = (r.width * 0.68 - px(at)) / (px(at.clone().addScaledVector(right, 10)) - px(at)) * 10;
    c.position.addScaledVector(right, -mm); v.controls.target.addScaledVector(right, -mm); v.controls.update(); v.render();
  });
  await page.waitForTimeout(400);
};
const figure = () => pc(() => document.querySelector('[data-measure-figure]')?.textContent || '');
/** The length of the line drawn between the two picks (mm). */
const drawn = () => pc(() => { let n = null; window.partcraft.view.overlays.get('measure')?.traverse((o) => { if (o.isLine && !o.isLineSegments && o.geometry.attributes.position.count === 2) { const a = o.geometry.attributes.position.array; n = Math.hypot(a[3] - a[0], a[4] - a[1], a[5] - a[2]); } }); return n; });
const plate = [{ rects: [[[0, 0], [80, 30]]], circles: [[[20, 15], 5], [[60, 15], 5]], depth: 5 }];
const wall = (cx) => [cx - 5 * 0.94, 3.5, -15 - 5 * 0.342];   // the far side of a hole, seen from the iso view

async function distances(label, exact) {
  EXACT = exact;
  const tag = label + ' ';
  console.log(`\n== ${label}: 1. two hole walls`);
  await openPart(plate);
  await measureOn(); await clear();
  await click(wall(20)); await click(wall(60));
  let r = await rows();
  console.log('  note: rows ' + show(r)); await shot(label + '-0-walls');
  ok(all(r, 'Face').join() === 'Cylinder,Cylinder' || all(r, 'Face').length === 2, tag + 'two walls picked: ' + all(r, 'Face').join());
  ok(/^30 mm/.test(row(r, 'Nearest')) && /^40 mm/.test(row(r, 'Center to center')) && /^50 mm/.test(row(r, 'Farthest')), `${tag}Nearest ${row(r, 'Nearest')}, center ${row(r, 'Center to center')}, farthest ${row(r, 'Farthest')}`);
  ok(row(r, 'Between the picked spots') !== undefined && row(r, 'Minimum distance') === undefined, tag + 'two clicked walls: the spot-to-spot row says so (' + row(r, 'Between the picked spots') + ')');
  await page.selectOption('[data-measure-main]', 'nearest'); await page.waitForTimeout(300);
  ok(/^30 mm/.test(await figure()) && Math.abs((await drawn()) - 30) < 1e-3, `${tag}Nearest: figure ${await figure()}, line ${await drawn()}`);
  await shot(label + '-1-nearest');
  await page.selectOption('[data-measure-main]', 'farthest'); await page.waitForTimeout(300);
  ok(/^50 mm/.test(await figure()) && Math.abs((await drawn()) - 50) < 1e-3, `${tag}Farthest: figure ${await figure()}, line ${await drawn()}`);
  await page.selectOption('[data-measure-main]', 'centre'); await page.waitForTimeout(300);
  ok(/^40 mm/.test(await figure()) && Math.abs((await drawn()) - 40) < 1e-3, `${tag}Center: figure ${await figure()}, line ${await drawn()}`);
  await shot(label + '-1-center');
  ok(await pc(() => JSON.parse(localStorage.getItem('partcraft.settings')).measureMain === 'centre'), tag + 'the choice is remembered');
  await page.selectOption('[data-measure-units]', 'in'); await page.waitForTimeout(300);
  ok(/^1\.5748 in \(40 mm\)/.test(await figure()), tag + 'inches: ' + await figure());
  await page.selectOption('[data-measure-units]', 'mm'); await page.waitForTimeout(300);
  await clear(); await click(wall(20)); await click(wall(60));
  ok(/^40 mm/.test(await figure()), tag + 'a new pair starts on the last choice: ' + await figure());

  console.log(`\n== ${label}: 2. keep it as a parameter, then move a hole`);
  await page.click('[data-measure-keep]');
  await page.fill('[data-measure-name]', 'gap');
  const offered = await pc(() => document.querySelector('[data-measure-which] option').textContent);
  ok(/center distance.*40 mm/.test(offered), tag + 'offered: ' + offered);
  await page.click('[data-measure-keep-ok]'); await settle();
  const kept = () => pc(() => { const v = window.partcraft.part.params?.vars?.[0]; return v ? { expr: v.expr, main: v.measure?.main } : null; });
  let k = await kept();
  ok(k && Number(k.expr) === 40 && k.main === 'centre', tag + 'kept ' + JSON.stringify(k));
  const version = await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js');
    const j = JSON.parse(P.toJSON(window.partcraft.part));
    const version = j.version;
    const sk = j.features.find((f) => f.type === 'sketch').sketch, c = sk.entities.filter((e) => e.type === 'circle')[1];
    sk.entities.find((e) => e.id === c.c).x = 65;
    window.partcraft.openText(JSON.stringify(j), 'T.partcraft.json');
    return version;
  });
  await open2(); await settle();
  k = await kept();
  ok(version === 167 && k && Number(k.expr) === 45, `${tag}file version ${version}; the hole moved 5: the parameter reads ${k?.expr}`);

  console.log(`\n== ${label}: 3. a flat face pair and a wall with a flat face have no choice`);
  await measureOn(); await clear();
  await click([40, 5, -15]); await click(wall(20));
  ok(!(await page.$('[data-measure-main]')) && !row(await rows(), 'Farthest'), tag + 'no main distance for a flat face and a wall');
  {
    console.log(`\n== ${label}: 4. the rim circles`);
    await openPart(plate); await measureOn(); await clear();
    const rim = (cx) => [cx + 5 * Math.cos(2.3), 5, -15 - 5 * Math.sin(2.3)];
    await click(rim(20)); await click(rim(60));
    r = await rows();
    ok(all(r, 'Edge').join() === 'Circle,Circle' && /^30 mm/.test(row(r, 'Nearest')) && /^40 mm/.test(row(r, 'Center to center')) && /^50 mm/.test(row(r, 'Farthest')), `${tag}${all(r, 'Edge').join()}: ${row(r, 'Nearest')}, ${row(r, 'Center to center')}, ${row(r, 'Farthest')}`);
    ok(all(r, 'Center to center').length === 1, tag + 'one center to center row');
    await shot(label + '-4-rims');
  }
}

const cell = (i, k) => pc(([i, k]) => document.querySelector(`[data-points-row="${i}"] [data-points-cell="${k}"]`)?.textContent || '', [i, k]);
const count = () => pc(() => document.querySelectorAll('[data-points-row]').length);

async function points(label, exact) {
  EXACT = exact;
  const tag = label + ' ';
  console.log(`\n== ${label}: 5. points against a block`);
  const block = [{ rects: [[[0, -15], [40, 15]]], depth: 20 }, { plane: 'front', points: [[20, 12], [52.5, 10], [40, 5]] }];
  await openPart(block);
  await measureOn(); await clear();
  await page.click('[data-measure-points]');
  await page.waitForSelector('[data-points-body]');
  const sk = await pc(() => [...document.querySelectorAll('[data-points-sketch] option')].map((o) => [o.value, o.textContent]));
  ok(sk.length === 3 && /\(3\)/.test(sk[2][1]), tag + 'the sketch with three points is offered: ' + JSON.stringify(sk));
  await page.selectOption('[data-points-sketch]', sk[2][0]);
  await page.waitForSelector('[data-points-row="2"]');
  const got = [];
  for (let i = 0; i < 3; i++) got.push([await cell(i, 'distance'), await cell(i, 'where'), await cell(i, 'near')]);
  ok(/^\u22128\.000 mm/.test(got[0][0]) && got[0][1] === 'inside', tag + 'inside: ' + got[0].join(' · '));
  ok(/^\+12\.500 mm/.test(got[1][0]) && got[1][1] === 'outside' && got[1][2] === '40.000, 10.000, 0.000', tag + 'outside: ' + got[1].join(' · '));
  ok(/^0\.000 mm/.test(got[2][0]) && got[2][1] === 'on the surface', tag + 'on a face: ' + got[2].join(' · '));
  await shot(label + '-5-table');
  await page.hover('[data-points-row="1"]'); await page.waitForTimeout(200);
  const line = await pc(() => window.partcraft.view.overlays.get('measure')?.userData.pointsLine);
  ok(line && Math.abs(Math.hypot(...line[0].map((v, i) => v - line[1][i])) - 12.5) < 1e-3, tag + 'hovering a row draws the short line: ' + JSON.stringify(line));
  await shot(label + '-5-hover');

  console.log(`\n== ${label}: 6. a click on a corner, a sketch point, a typed point`);
  await click([40, 20, 15]);
  await page.waitForSelector('[data-points-row="3"]');
  ok(await cell(3, 'where') === 'on the surface' && (await cell(3, 'at')) === '40.000, 20.000, 15.000', tag + 'the corner: ' + await cell(3, 'at'));
  await click([52.5, 10, 0]);
  await page.waitForSelector('[data-points-row="4"]');
  ok(await cell(4, 'at') === '52.500, 10.000, 0.000', tag + 'a click snaps to the sketch point: ' + await cell(4, 'at'));
  await page.fill('[data-points-x]', '20'); await page.fill('[data-points-y]', '10'); await page.fill('[data-points-z]', '0');
  await page.press('[data-points-z]', 'Enter');
  await page.waitForSelector('[data-points-row="5"]');
  ok(/^\u221210\.000 mm/.test(await cell(5, 'distance')), tag + 'typed 20, 10, 0: ' + await cell(5, 'distance'));
  await page.fill('[data-points-x]', 'abc'); await page.click('[data-points-add]');
  ok((await count()) === 6 && /three numbers/.test(await pc(() => document.querySelector('[data-points-bad]').textContent)), tag + 'a bad entry is refused in words');
  await page.click('[data-points-row="5"] [data-points-remove]');
  await page.waitForTimeout(400);
  ok((await count()) === 5, tag + 'a row is removed');

  console.log(`\n== ${label}: 7. Copy and Save as CSV`);
  await page.click('[data-points-copy]'); await page.waitForTimeout(200);
  const text = await pc(() => navigator.clipboard.readText());
  ok(text.split('\n').length === 6 && /\u22128\.000 mm.*\tinside\t/.test(text), tag + 'Copy: ' + text.split('\n')[1]);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-points-csv]')]);
  const csv = fs.readFileSync(await dl.path(), 'utf8').split('\r\n');
  ok(/- points\.csv$/.test(dl.suggestedFilename()) && csv[1].startsWith('1,20.000,12.000,0.000,-8.000,inside,') && /Nearest X \(mm\)/.test(csv[0]), tag + 'CSV: ' + csv[0] + ' | ' + csv[1]);
  await page.selectOption('[data-measure-units]', 'in'); await page.waitForTimeout(500);
  ok(/^\u22120\.3150 in/.test(await cell(0, 'distance')), tag + 'inches: ' + await cell(0, 'distance'));
  await page.selectOption('[data-measure-units]', 'mm'); await page.waitForTimeout(300);

  console.log(`\n== ${label}: 8. the assistant's measure tool`);
  await pc(() => window.partcraft.control.configure({ enabled: true, groups: ['read', 'edit'] }));
  const tool = await pc(async () => (await window.partcraft.control.handle({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'measure', arguments: { points: [[20, 12, 0], [52.5, 10, 0], [40, 5, 0]] } } }, 'mw1252', { name: 'Helper', version: '1' })).result);
  const said = tool.content?.[0]?.text || '';
  ok(!tool.isError && /-8\b/.test(said) && /12\.5\b/.test(said) && /"surface"/.test(said), tag + 'points and body → ' + said.slice(0, 260));
  await page.click('[data-points-back]');
  ok(!!(await page.$('[data-measure-points]')), tag + 'Back to Measure');
  await page.click('[data-measure-close]');

  if (exact) {
    console.log(`\n== ${label}: 9. two bodies`);
    await openPart([{ rects: [[[0, -15], [40, 15]]], depth: 20 }, { rects: [[[60, -5], [70, 5]]], depth: 10, op: 'new' }]);
    await measureOn(); await clear();
    await page.click('[data-measure-points]');
    await page.waitForSelector('[data-points-body]');
    ok(await pc(() => document.querySelector('[data-points-body]').options.length === 3 && !document.querySelector('[data-points-body]').value), tag + 'two bodies to choose from');
    await click([65, 10, 0]);
    ok(await pc(() => !!document.querySelector('[data-points-body]').value), tag + 'a click on the small body chooses it');
    await page.fill('[data-points-x]', '65'); await page.fill('[data-points-y]', '15'); await page.fill('[data-points-z]', '0');
    await page.click('[data-points-add]');
    await page.waitForSelector('[data-points-row="0"]');
    ok(/^\+5\.000 mm/.test(await cell(0, 'distance')), tag + '5 above the small body: ' + await cell(0, 'distance'));
    await shot(label + '-9-bodies');
    await page.click('[data-measure-close]');
  }
}

const open1 = async () => {
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.partcraft, null, { timeout: 60000 });
  await page.waitForTimeout(4000); await noRecover();
  if (problems.length) console.log('  note: at start ' + problems.slice(0, 6).join(' | '));
};
try {
  await open1();
  console.log('machine: ' + await machine(page));
  if (!process.argv.includes('exact')) { await distances('mesh', false); await points('mesh', false); }

  await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 90000 });
  await noRecover(); await pc(() => window.partcraft.exactReady()); await settle();
  await distances('exact', true);
  await points('exact', true);

  console.log('\n== help');
  const help = await pc(async () => (await (await fetch('/assets/apps/partcraft/dev/help/help.js', { cache: 'no-store' })).text()));
  ok(/Points against a body/.test(help), 'the Measure help topic tells about points against a body');
  ok(!problems.length, 'no errors on the page: ' + problems.slice(0, 4).join(' | '));
  console.log('  note: ' + limited + ' rate-limit (429) console lines set aside');
} catch (e) {
  fail++; console.log('  FAIL ' + (e.stack || e.message) + ' ' + problems.slice(0, 6).join(' | '));
  await shot('error').catch(() => {});
} finally {
  await browser.close();
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

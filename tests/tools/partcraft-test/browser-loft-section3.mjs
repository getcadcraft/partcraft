#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-loft-section3.mjs — MW.1716: a flat closed loop of a 3D sketch as a loft section, in /lab/partcraft with Exact Solids:
 * picked in the view and from the list, with the centerline of the same sketch, the refusals, mixed sections, save, reopen,
 * undo, redo and STEP.
 *   node tools/partcraft-test/browser-loft-section3.mjs [--state <file>] [--out <dir>]
 *   PART=1 … the two-section, centerline, refusal and STEP checks; PART=2 … guide rail, exact arcs, mixed sections (each fits
 *   five minutes on a busy server); unset runs both.
 */
import fs from 'node:fs';
import path from 'node:path';
import { startHarness, cliArgs } from './browser-harness.mjs';

const h = await startHarness({ ...cliArgs(), exact: false });
const { page, ok, pc, built, shot, problems } = h;
page.on('response', (r) => { if (r.status() >= 400) console.log('  HTTP ' + r.status() + ' ' + r.url()); });
const PI = Math.PI;
const wait = (ms = 400) => page.waitForTimeout(ms);
const openPart = async (build, arg) => {
  await pc(() => window.partcraft.selectFeature(null));
  const json = await pc(build, arg);
  for (let k = 0; k < 14 && (await page.locator('[data-ptab-close]').count()) > 4; k++) { await page.locator('[data-ptab-close]').first().dispatchEvent('click'); await wait(300); const d = page.locator('dialog[open] button', { hasText: 'Discard changes' }); if (await d.count()) { await d.first().click(); await wait(300); } }
  await pc((t) => { window.__old = window.partcraft.regen; return window.partcraft.openText(t, 'Sec.partcraft.json'); }, json);
  await built();
  await page.waitForFunction(() => { const p = window.partcraft; return p.regen !== window.__old && p.part.features.every((f) => p.regen.results.has(f.id)); }, null, { timeout: 45000 });
  await built(); await wait();
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); });
  await wait();
  return json;
};
const loft = () => pc(() => { const P = window.partcraft, f = P.part.features.find((g) => g.type === 'loft'), r = P.regen.results.get(f.id); return { ...JSON.parse(JSON.stringify(f)), status: r?.status, message: r?.message || '', volume: P.regen.stats?.volume ?? null, krn: !!P.regen.krn && !P.regen.krn.fallback }; });
const select = async () => { await pc(() => window.partcraft.selectFeature(window.partcraft.part.features.find((g) => g.type === 'loft').id)); await wait(); };
const slot = async (key) => { await page.locator(`[data-curve-slot="${key}"]:visible`).first().click(); await wait(); };
const at = async (sketch, curve, u = 0.5) => {
  const p = await pc(([name, id, frac]) => {
    const P = window.partcraft, v = P.view, sid = P.part.features.find((g) => g.name === name).id;
    const line = v.extra.children.find((l) => l.userData.sketch === sid && l.userData.curve === id);
    if (!line) return { missing: v.extra.children.map((l) => l.userData.sketch + ':' + l.userData.curve).join(' ') };
    const a = line.geometry.attributes.position, V3 = v.camera.position.constructor, pts = [];
    for (let i = 0; i < a.count; i++) pts.push(new V3().fromBufferAttribute(a, i));
    const lens = pts.slice(1).map((q, i) => q.distanceTo(pts[i])), total = lens.reduce((x, y) => x + y, 0);
    let left = frac * total, i = 0;
    while (i < lens.length - 1 && left > lens[i]) left -= lens[i++];
    const q = pts[i].clone().lerp(pts[i + 1], lens[i] ? left / lens[i] : 0).project(v.camera), box = v.canvas.getBoundingClientRect();
    return { x: box.left + (q.x + 1) / 2 * box.width, y: box.top + (1 - q.y) / 2 * box.height };
  }, [sketch, curve, u]);
  if (p.missing !== undefined) throw new Error(`${sketch}:${curve} is not drawn (${p.missing})`);
  return p;
};
const click = async (sketch, curve, u) => { const p = await at(sketch, curve, u); await wait(750); await page.mouse.click(p.x, p.y); await built(); await wait(600); };
const status = async () => (await h.statusText()) || '';
const items = () => pc(() => [...document.querySelectorAll('[data-props] ol.pc-list li .grow')].filter((e) => e.offsetParent).map((e) => e.textContent.trim()));
const addSelect = () => page.locator('[data-props] select:visible').filter({ has: page.locator('option', { hasText: 'Add a sketch' }) }).first();
const options = () => addSelect().locator('option').allTextContents();

/** One 3D sketch: a flat square at z 0, a flat circle at z 40 tilted 15 degrees, a line between their middles; an empty loft.
 *  o.lift moves a corner of the square out of flat; o.open leaves the square open. */
const main = (o = {}) => {
  const { P } = window.partcraft, part = P.newPart('Sec');
  const pt = [[-20, -20, 0], [20, -20, 0], [20, 20, o.lift || 0], [-20, 20, 0], [0, 0, 40], [0, 0, 0], [0, 0, 40]].map((p, i) => ({ id: 'P' + (i + 1), x: p[0], y: p[1], z: p[2] }));
  const t = 15 * Math.PI / 180;
  const lines = [['P1', 'P2'], ['P2', 'P3'], ['P3', 'P4'], ['P4', 'P1'], ['P6', 'P7']].map(([a, b], i) => ({ id: 'L' + (i + 1), a, b }));
  if (o.open) lines.splice(3, 1);
  const s = P.addFeature(part, 'sketch3d', { sketch3d: { points: pt, lines, circles: [{ id: 'O1', c: 'P5', r: 10, n: [Math.sin(t), 0, Math.cos(t)] }], constraints: [] } });
  part.features.find((g) => g.id === s.id).name = 'Space';
  P.addFeature(part, 'loft', { sections: o.sections ? o.sections.map((e) => ({ sketch: s.id, entities: e })) : [] });
  return JSON.stringify(part);
};

try {
  const exactItem = page.getByRole('menuitem', { name: /Exact Solids/ }).or(page.locator('button, a, li', { hasText: /^\s*Exact Solids\s*$/ })).first();
  for (let k = 0; k < 6; k++) {   // a busy server: the menu may not be wired yet
    await wait(2000);
    await page.click('[data-kernel]');
    if (await exactItem.isVisible()) break;
    await page.keyboard.press('Escape');
  }
  await exactItem.click();
  await page.waitForFunction(() => !!window.ccExactSolids && window.partcraft.regen.krn, null, { timeout: 90000 });
  await built();

  let v0 = 0;
  if (process.env.PART !== '2') {
  console.log('\n== picked in the view');
  await openPart(main);
  await select();
  ok((await options()).length === 1, 'a sketch that holds more than one loop is not in the list: ' + await options());
  await slot('sections');
  ok(/flat closed loop/.test(await status()), 'the button says what to click: ' + await status());
  await click('Space', 'L1');
  ok((await loft()).sections[0]?.entities?.length === 4, 'the whole loop of the clicked line: ' + JSON.stringify((await loft()).sections));
  await click('Space', 'O1', 0.3);
  let f = await loft();
  ok(f.sections.length === 2 && f.sections[0].entities.join() === 'L1,L2,L3,L4' && f.sections[1].entities.join() === 'O1', 'two sections of one sketch: ' + JSON.stringify(f.sections));
  ok(f.status === 'ok' && f.krn && f.volume > PI * 100 * 40 && f.volume < 1600 * 40, `a solid between the two prisms: ${f.status} ${f.message} ${f.volume}`);
  v0 = f.volume;
  let r = await items();
  ok(/Space, 4 curves/.test(r[0]) && /Space, 1 curve\b/.test(r[1]), 'the rows name the sketch and the curves: ' + r);
  await click('Space', 'L2');
  ok(/already in use/.test(await status()) && (await loft()).sections.length === 2, 'the same loop again is not added: ' + await status());
  await page.keyboard.press('Escape'); await wait();
  ok(!(await pc(() => !!document.querySelector('[data-curve-slot="sections"].is-primary'))), 'Esc ends picking');
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await wait();
  await shot('loft-section3-picked');

  console.log('\n== the centerline from the same sketch');
  await select();
  await page.locator('[data-props] select[data-loft-center]:visible').selectOption({ label: 'Space' });
  await built(); await wait();
  f = await loft();
  ok(f.status === 'ok' && f.centerline?.[0]?.entities?.join() === 'L5' && f.volume > PI * 100 * 40 && f.volume < 1600 * 40, `from the list: the curve the sections left over: ${JSON.stringify(f.centerline)} ${f.status} ${f.message} ${f.volume}`);
  await page.locator('[data-props] [data-loft-center-clear]:visible').first().click(); await built(); await wait();
  await slot('centerline');
  await click('Space', 'L5');
  f = await loft();
  ok(f.status === 'ok' && f.centerline?.[0]?.entities?.join() === 'L5', `picked in the view: ${JSON.stringify(f.centerline)} ${f.status} ${f.message}`);
  await page.keyboard.press('Escape'); await wait();
  await shot('loft-section3-centerline');

  console.log('\n== save, reopen, undo, redo');
  await pc(() => window.partcraft.selectFeature(null));
  const text = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  ok(JSON.parse(text).version === 249, 'file version ' + JSON.parse(text).version);
  const v1 = (await loft()).volume;
  await openPart((t) => t, text);
  f = await loft();
  ok(f.status === 'ok' && f.sections[0].entities.length === 4 && Math.abs(f.volume - v1) < 1e-6 * v1, `reopened: ${f.volume} (${v1})`);
  await select();
  await page.locator('[data-props] ol.pc-list li button:visible', { hasText: 'Remove' }).nth(1).click(); await built(); await wait();
  ok((await loft()).sections.length === 1, 'a section removed');
  await page.keyboard.press('Control+z'); await built(); await wait(700);
  f = await loft();
  ok(f.sections.length === 2 && f.status === 'ok', 'undo brings it back: ' + f.sections.length + ' ' + f.status);
  await page.keyboard.press('Control+y'); await built(); await wait(700);
  ok((await loft()).sections.length === 1, 'redo takes it out again');
  await page.keyboard.press('Control+z'); await built(); await wait(700);

  console.log('\n== a changed 3D sketch: out of flat, and back');
  const move = (z) => pc((v) => window.partcraft.commit('Move point', () => { window.partcraft.part.features.find((g) => g.type === 'sketch3d').sketch3d.points[2].z = v; }), z);
  await move(2); await built(); await wait(700);
  f = await loft();
  ok(f.status !== 'ok' && /not flat/.test(f.message) && /\b2 mm\b/.test(f.message), 'the loft is marked and says 2: ' + f.message);
  await move(0); await built(); await wait(700);
  f = await loft();
  ok(f.status === 'ok' && Math.abs(f.volume - v1) < 1e-6 * v1, 'put back, it builds: ' + f.status + ' ' + f.volume);

  console.log('\n== an open loop');
  await openPart(main, { open: true });
  await select(); await slot('sections');
  await click('Space', 'L1');
  ok(/open between \(/.test(await status()) && !(await loft()).sections.length, 'refused naming the gap: ' + await status());
  await page.keyboard.press('Escape'); await wait();
  await openPart(main, { open: true, sections: [['L1', 'L2', 'L3'], ['O1']] });
  f = await loft();
  ok(f.status !== 'ok' && /open between \(-20, -20, 0\) and \(-20, 20, 0\)/.test(f.message), 'and on the step: ' + f.message);

  console.log('\n== two 3D sketches from the list: a rounded rectangle and a closed spline');
  await openPart(() => {
    const { P } = window.partcraft, part = P.newPart('Two');
    const k = 10, hh = 15;
    const xy = [[-k, -hh], [k, -hh], [hh, -k], [hh, k], [k, hh], [-k, hh], [-hh, k], [-hh, -k], [k, -k], [k, k], [-k, k], [-k, -k]];
    const points = xy.map((p, i) => ({ id: 'P' + (i + 1), x: p[0], y: p[1], z: 0 }));
    const lines = [0, 2, 4, 6].map((i, n) => ({ id: 'L' + (n + 1), a: 'P' + (i + 1), b: 'P' + (i + 2) }));
    const arcs = [[9, 2, 3], [10, 4, 5], [11, 6, 7], [12, 8, 1]].map(([c, a, b], i) => ({ id: 'A' + (i + 1), c: 'P' + c, a: 'P' + a, b: 'P' + b, n: [0, 0, 1] }));
    const a = P.addFeature(part, 'sketch3d', { sketch3d: { points, lines, arcs, constraints: [] } });
    const sp = [0, 1, 2, 3, 4, 5].map((i) => ({ id: 'P' + (i + 1), x: 8 * Math.cos(i * Math.PI / 3), y: 8 * Math.sin(i * Math.PI / 3), z: 25 }));
    const b = P.addFeature(part, 'sketch3d', { sketch3d: { points: sp, lines: [], splines: [{ id: 'S1', pts: sp.map((p) => p.id), degree: 3, closed: true }], constraints: [] } });
    part.features.find((g) => g.id === a.id).name = 'Rounded';
    part.features.find((g) => g.id === b.id).name = 'Blob';
    P.addFeature(part, 'loft', { sections: [] });
    return JSON.stringify(part);
  });
  await select();
  ok((await options()).join('|').includes('Rounded|Blob'), 'both are offered: ' + await options());
  await addSelect().selectOption({ label: 'Rounded' }); await built(); await wait();
  await addSelect().selectOption({ label: 'Blob' }); await built(); await wait(700);
  f = await loft();
  ok(f.status === 'ok' && f.krn && f.volume > 5000, `builds: ${f.status} ${f.message} ${f.volume}`);
  r = await items();
  ok(/Rounded, 8 curves/.test(r[0]) && /Blob, 1 curve\b/.test(r[1]), 'rows: ' + r);
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); }); await wait();
  await shot('loft-section3-two');
  await pc(() => window.partcraft.selectFeature(null));
  const fstep = path.join(h.OUT, 'loft-section3.step');
  const coming = page.waitForEvent('download', { timeout: 60000 });
  await page.evaluate(() => document.querySelector('[data-cmd="export-step"]').click());
  const choose = page.locator('.pc-dialog button.btn-plot:visible, dialog[open] button.btn-plot:visible');
  const first = await Promise.race([coming.then(() => 'file'), choose.first().waitFor({ timeout: 8000 }).then(() => 'ask').catch(() => 'file')]);
  if (first === 'ask') await choose.first().click();
  await (await coming).saveAs(fstep);
  const step = fs.readFileSync(fstep, 'utf8');
  ok(/RATIONAL_B_SPLINE_CURVE\(\(/.test(step), 'STEP holds the corner arcs as rational curves (exact), not straight pieces');
  ok((step.match(/MANIFOLD_SOLID_BREP\(/g) || []).length === 1, 'STEP holds one solid');

  ok(v0 > 0, 'volume read');
  }
  let f;
  if (process.env.PART !== '1') {
  console.log('\n== a guide rail in the same 3D sketch: the tick, and a pick in the view');
  await openPart(() => {
    const { P } = window.partcraft, part = P.newPart('Rail');
    const sq = (a, z) => [[-a, -a, z], [a, -a, z], [a, a, z], [-a, a, z]];
    const points = [...sq(20, 0), ...sq(10, 30), [20, 20, 0], [20, 20, 15], [10, 10, 30]].map((p, i) => ({ id: 'P' + (i + 1), x: p[0], y: p[1], z: p[2] }));
    const lines = [[1, 2], [2, 3], [3, 4], [4, 1], [5, 6], [6, 7], [7, 8], [8, 5]].map(([a, b], i) => ({ id: 'L' + (i + 1), a: 'P' + a, b: 'P' + b }));
    const g = P.addFeature(part, 'sketch3d', { sketch3d: { points, lines, splines: [{ id: 'S1', pts: ['P9', 'P10', 'P11'], degree: 2 }], constraints: [] } });
    part.features.find((x) => x.id === g.id).name = 'Space';
    P.addFeature(part, 'loft', { sections: [{ sketch: g.id, entities: ['L1', 'L2', 'L3', 'L4'] }, { sketch: g.id, entities: ['L5', 'L6', 'L7', 'L8'] }] });
    return JSON.stringify(part);
  });
  await select();
  const bare = (await loft()).volume;
  await page.locator('[data-props] [data-loft-rail] input:visible').first().check(); await built(); await wait(700);
  f = await loft();
  ok(f.status === 'ok' && f.rails?.[0]?.entities?.join() === 'S1' && f.volume > bare + 100, `ticked: the curve left over is the guide: ${JSON.stringify(f.rails)} ${f.status} ${f.message} ${bare} → ${f.volume}`);
  await shot('loft-section3-rail');
  await page.locator('[data-props] [data-loft-rail] input:visible').first().uncheck(); await built(); await wait(700);
  await slot('rails'); await click('Space', 'S1');
  f = await loft();
  ok(f.status === 'ok' && f.rails?.[0]?.sketch && f.volume > bare + 100, `picked in the view: ${JSON.stringify(f.rails)} ${f.status} ${f.message} ${f.volume}`);
  await page.keyboard.press('Escape'); await wait();

  console.log('\n== exact arcs: two congruent rounded squares');
  await openPart(() => {
    const { P } = window.partcraft, part = P.newPart('Prism'), k = 10, hh = 15;
    const sk = (z) => {
      const points = [[-k, -hh], [k, -hh], [hh, -k], [hh, k], [k, hh], [-k, hh], [-hh, k], [-hh, -k], [k, -k], [k, k], [-k, k], [-k, -k]].map((p, i) => ({ id: 'P' + (i + 1), x: p[0], y: p[1], z }));
      const lines = [0, 2, 4, 6].map((i, n) => ({ id: 'L' + (n + 1), a: 'P' + (i + 1), b: 'P' + (i + 2) }));
      const arcs = [[9, 2, 3], [10, 4, 5], [11, 6, 7], [12, 8, 1]].map(([c, a, b], i) => ({ id: 'A' + (i + 1), c: 'P' + c, a: 'P' + a, b: 'P' + b, n: [0, 0, 1] }));
      return P.addFeature(part, 'sketch3d', { sketch3d: { points, lines, arcs, constraints: [] } }).id;
    };
    P.addFeature(part, 'loft', { ruled: true, sections: [{ sketch: sk(0) }, { sketch: sk(20) }] });
    return JSON.stringify(part);
  });
  f = await loft();
  const prism = (900 - (4 - PI) * 25) * 20;
  ok(f.status === 'ok' && Math.abs(f.volume - prism) < 1e-6 * prism, `area × height: ${f.volume} (${prism})`);

  console.log('\n== mixed: a drawn sketch, a 3D loop, a point tip');
  await openPart(() => {
    const { P, S } = window.partcraft, part = P.newPart('Mixed');
    const s = S.newSketch(); S.addRect(s, [-10, -10], [10, 10]);
    const base = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: s });
    const points = [[-15, -15], [15, -15], [15, 15], [-15, 15]].map((p, i) => ({ id: 'P' + (i + 1), x: p[0], y: p[1], z: 20 }));
    const a = P.addFeature(part, 'sketch3d', { sketch3d: { points, lines: [1, 2, 3, 4].map((i) => ({ id: 'L' + i, a: 'P' + i, b: 'P' + (i % 4 + 1) })), constraints: [] } });
    const q = P.addFeature(part, 'point', { mode: 'xyz', p: [0, 0, 45] });
    P.addFeature(part, 'loft', { sections: [{ sketch: base.id }, { sketch: a.id }, { point: { kind: 'ref', feature: q.id } }] });
    return JSON.stringify(part);
  });
  f = await loft();
  ok(f.status === 'ok' && f.volume > 1000, `mixed sections build: ${f.status} ${f.message} ${f.volume}`);
  const plain = await pc(() => { const { P, S } = window.partcraft, part = P.newPart('plain'), s = S.newSketch(); S.addCircle(s, [0, 0], 5); const a = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: s }); P.addFeature(part, 'loft', { sections: [{ sketch: a.id }] }); return JSON.parse(P.toJSON(part)).version; });
  ok(plain === 3, 'a loft without such a section keeps its old version number (3, as before): ' + plain);
  }
  const own = problems.filter((p) => !/status of 404/.test(p));   // the lab answers 404 to its own /lab/host.json probe
  ok(!own.length, 'no console or page errors ' + own.join(' | '));
} catch (e) {
  ok(false, 'threw ' + (e.stack || e));
  await shot('loft-section3-threw');
}
await h.finish();

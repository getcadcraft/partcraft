#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-sim-cases.mjs — MW.1799 in a real browser on /lab/partcraft: an L bracket held at its wall face, case A a force down on
 * the tip, case B a force sideways; Solve (Case 1 of 2), the list and the result switch, worst of all with the probe, out of date,
 * Undo of "add case", report, Keep, save and reopen, file versions.
 *   tools/gpu-remote/run.sh --session mw1799 --lab -- tools/partcraft-test/browser-sim-cases.mjs ip=<this server>
 *   (CC_LAB_COOKIE_FIXED = an own test account's session, so other runs do not sign this one out)
 */
import fs from 'node:fs';
import { BASE, launch, labCookie, machine } from '../gpu-remote/browser.mjs';

const OUT = 'tmp/shots/sim-cases';
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const near = (a, b, r = 1e-6) => Math.abs(a - b) <= r * Math.abs(b);

// ws11a resolves the public name to another server: ip=<this server> names the one that serves this /lab
const labIp = process.argv.find((a) => a.startsWith('ip='))?.slice(3);
const browser = await launch({ webgl: true, args: labIp ? ['--host-resolver-rules=MAP getcadcraft.com ' + labIp, '--ignore-certificate-errors'] : [] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true, ignoreHTTPSErrors: !!labIp });
const own = labCookie();
await ctx.addCookies([...own, { ...own[0], name: 'cc_lang', value: 'en', httpOnly: false }]);
await ctx.addInitScript(() => {
  try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-addons:partcraft', JSON.stringify({ off: { print3d: 'user' } })); localStorage.removeItem('cc-workspace'); } catch { /* no storage */ }
});
const page = await ctx.newPage();
page.setDefaultTimeout(60000);
const problems = [];
page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const pc = (fn, a) => page.evaluate(fn, a);
const shot = async (name) => { await page.waitForTimeout(200); await page.screenshot({ path: `${OUT}/${name}.png` }); };
const built = () => pc(() => window.partcraft.built());
const study = () => pc(() => window.partcraft.part.studies?.simulation || null);
const setNum = async (sel, v) => { await page.fill(sel, String(v)); await page.press(sel, 'Tab'); };
const attr = (sel, name) => page.getAttribute(sel, name);
const rowsOf = () => pc(() => [...document.querySelectorAll('[data-sim-case-row]')].map((r) => ({ name: r.dataset.simCaseRow, vm: Number(r.dataset.simCaseVm), stale: r.dataset.simCaseStale })));
const tableVm = () => attr('[data-sim-max-vm]', 'data-sim-max-vm').then(Number);
const colorSum = () => pc(() => { const o = window.partcraft.view.overlays.get('simulation-plot'); if (!o) return null; const c = o.geometry.getAttribute('color').array; let s = 0; for (let i = 0; i < c.length; i += 3) s += c[i] * 1.7 + c[i + 1] * 3.1 + c[i + 2]; return s; });
const arrows = () => pc(() => { const o = window.partcraft.view.overlays.get('simulation-markers'); const out = []; o?.traverse((x) => { if (x.type === 'ArrowHelper') { const v = new window.partcraft.host.THREE.Vector3(0, 1, 0).applyQuaternion(x.quaternion); out.push([v.x, v.y, v.z].map((q) => Math.round(q))); } }); return out; });
/** A screen point on the plane face with outward normal n whose x is past minX. */
const facePoint = (n, pick) => page.evaluate(([n, pick]) => {
  const pcw = window.partcraft, view = pcw.view, THREE = pcw.host.THREE, rg = pcw.regen, m = rg.mesh;
  const fi = rg.faces.findIndex((f) => f.type === 'plane' && f.n[0] * n[0] + f.n[1] * n[1] + f.n[2] * n[2] > 0.999 && (pick === 'far' ? f.at[0] > 50 : f.at[0] < 1));
  if (fi < 0) return null;
  const rect = view.canvas.getBoundingClientRect();
  for (let t = 0; t < m.triFace.length; t++) {
    if (m.triFace[t] !== fi) continue;
    for (const w of [[1 / 3, 1 / 3, 1 / 3], [0.6, 0.2, 0.2], [0.2, 0.6, 0.2], [0.2, 0.2, 0.6]]) {
      const p = [0, 1, 2].map((c) => w[0] * m.positions[3 * m.indices[3 * t] + c] + w[1] * m.positions[3 * m.indices[3 * t + 1] + c] + w[2] * m.positions[3 * m.indices[3 * t + 2] + c]);
      const v = new THREE.Vector3(...p).project(view.camera);
      const x = rect.left + (v.x + 1) / 2 * rect.width, y = rect.top + (1 - v.y) / 2 * rect.height;
      const hit = view.pickAt(x, y, { edges: false });
      if (hit && hit.kind === 'face' && hit.face === fi) return { x, y };
    }
  }
  return null;
}, [n, pick]);
const viewAs = async (name) => { await page.click('[data-views-menu] summary'); await page.click(`[data-views-menu] [data-cmd="view-${name}"]`); await page.waitForTimeout(200); };
/** Screen points on the bracket's plot, along the arm. */
const armPoints = () => pc(() => {
  const view = window.partcraft.view, THREE = window.partcraft.host.THREE, r = view.canvas.getBoundingClientRect();
  return [[8, 10, 20], [60, 10, 20]].map((p) => { const v = new THREE.Vector3(...p).project(view.camera); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height }; });
});
const probeAt = async (p) => { await page.mouse.move(p.x + 3, p.y + 3); await page.mouse.move(p.x, p.y); await page.waitForTimeout(100); return page.textContent('[data-sim-probe]'); };
const listClick = (i) => page.locator('[data-sim-case]').nth(i).click();

try {
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'load', timeout: 90000 });
  await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 90000 });
  console.log(await machine(page));
  const json = await pc(async () => {
    const S = await import('/assets/apps/partcraft/dev/sketch.js'), P = await import('/assets/apps/partcraft/dev/part.js');
    const part = P.newPart('Bracket'), sk = S.newSketch();
    const pts = [[0, 0], [100, 0], [100, 10], [10, 10], [10, 40], [0, 40]], lines = [];
    for (let i = 0; i < 6; i++) lines.push(S.addLine(sk, i ? lines[i - 1].p2 : pts[0], i === 5 ? lines[0].p1 : pts[i + 1]));
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
    P.addFeature(part, 'extrude', { sketch: s1.id, op: 'add', end: 'blind', depth: 20 });
    return P.toJSON(part);
  });
  const plainVersion = JSON.parse(json).version;
  await pc((t) => window.partcraft.openText(t, 'Bracket.partcraft.json'), json);
  await built();
  await page.selectOption('[data-workspace]', 'simulation');
  await page.click('[data-sim-new]');
  await page.waitForFunction(() => !!window.partcraft.part.studies?.simulation);
  await page.selectOption('[data-sim-material]', 'steel');
  await setNum('[data-sim-size]', 5);
  await viewAs('left');
  await page.click('.pc-tools [data-cmd="simulation-fixed"]');
  await page.waitForSelector('[data-sim-pick][aria-pressed="true"]');
  let p = await facePoint([-1, 0, 0], 'near');
  await page.mouse.click(p.x, p.y);
  await page.waitForFunction(() => window.partcraft.part.studies.simulation.constraints[0]?.faces.length === 1);
  await page.keyboard.press('Escape');
  const pickForce = async (dir, total) => {
    await viewAs('right');
    await page.click('.pc-tools [data-cmd="simulation-force"]');
    await page.waitForSelector('[data-sim-pick][aria-pressed="true"]');
    p = await facePoint([1, 0, 0], 'far');
    await page.mouse.click(p.x, p.y);
    await page.waitForFunction(() => window.partcraft.part.studies.simulation.loads[0]?.faces.length === 1);
    await page.keyboard.press('Escape');
    await page.selectOption('[data-sim-dir]', dir);
    await setNum('[data-sim-force]', total);
    await page.waitForFunction((v) => window.partcraft.part.studies.simulation.loads[0].total === v, total);
  };
  await pickForce('-y', 100);
  ok(await page.locator('[data-sim-case]').count() === 1 && (await study()).cases === undefined, 'one set of loads: the list shows Case 1 and the study has no case list yet');
  const versionPlain = await pc(() => JSON.parse(window.partcraft.host.P.toJSON(window.partcraft.part)).version);
  ok(versionPlain === plainVersion || versionPlain < 10, `a part without cases saves with file version ${versionPlain} (the plain part: ${plainVersion})`);

  console.log('\n== add a case, undo, rename');
  await page.click('[data-sim-case-add]');
  await page.waitForFunction(() => window.partcraft.part.studies.simulation.cases?.length === 2);
  let st = await study();
  ok(st.loads.length === 0 && st.cases[0].loads[0].total === 100 && st.caseShown === st.cases[1].id, 'Add case: the loads become Case 1, the new Case 2 is shown and empty');
  ok((await arrows()).length === 0, 'no arrows for the empty case');
  await page.click('.pc-tools [data-cmd="undo"], [data-cmd="undo"]');
  await page.waitForFunction(() => !window.partcraft.part.studies.simulation.cases);
  ok((await study()).loads[0].total === 100, 'one Undo takes "add case" back');
  await page.click('[data-cmd="redo"]');
  await page.waitForFunction(() => window.partcraft.part.studies.simulation.cases?.length === 2);
  await pickForce('z', 150);
  const b = await arrows();
  ok(b.length > 0 && b.every((v) => v[2] === 1), `markers show case 2 only (${b.length} arrows, all along +Z)`);
  await page.click('[data-sim-case-rename]');
  await page.fill('[data-case-name]', 'Sideways');
  await page.press('[data-case-name]', 'Enter');
  await page.waitForFunction(() => window.partcraft.part.studies.simulation.cases[1].name === 'Sideways');
  ok((await page.locator('[data-sim-case]').nth(1).textContent()).includes('Sideways'), 'Rename: the list shows Sideways');
  await listClick(0);
  await page.waitForFunction(() => window.partcraft.part.studies.simulation.loads[0].total === 100);
  const a = await arrows();
  ok(a.length > 0 && a.every((v) => v[1] === -1), 'switching the list to case 1 shows its downward arrows only');
  await viewAs('iso');

  console.log('\n== solve both');
  await pc(() => { window.__progress = []; new MutationObserver(() => { const e = document.querySelector('[data-sim-progress]'); if (e && window.__progress.at(-1) !== e.textContent) window.__progress.push(e.textContent); }).observe(document.body, { subtree: true, childList: true, characterData: true }); });
  await page.click('[data-sim-solve]');
  await page.waitForSelector('[data-sim-case-table]', { timeout: 150000 });
  const seen = await pc(() => window.__progress);
  ok(seen.some((s) => /Case 1 of 2/.test(s)), `progress says "${seen[0]}"${seen.some((s) => /Case 2 of 2/.test(s)) ? ' then "Case 2 of 2"' : ' (case 2 too quick to be seen)'}`);
  let rows = await rowsOf();
  ok(rows.length === 2 && rows.every((r) => r.vm > 0) && rows[0].vm !== rows[1].vm, `both results: ${rows.map((r) => r.name + ' ' + r.vm.toPrecision(5) + ' MPa').join(', ')}`);
  ok(near(await tableVm(), rows[0].vm), 'the table shows case 1');
  const sumA = await colorSum();
  await shot('case-1');
  const pts = await armPoints();
  const readVm = (text) => Number(/Mises[^0-9]*([0-9.e+-]+)/.exec(text)?.[1]);
  const probeA = [];
  for (const q of pts) probeA.push(await probeAt(q));
  await listClick(1);
  await page.waitForFunction(() => window.partcraft.part.studies.simulation.loads[0].total === 150);
  await page.waitForSelector('[data-sim-max-vm]');
  const sumB = await colorSum();
  ok(near(await tableVm(), rows[1].vm) && Math.abs(sumA - sumB) > 1, 'switching the list changes the peak and the picture');
  const probeB = [];
  for (const q of pts) probeB.push(await probeAt(q));
  await shot('case-2');

  console.log('\n== worst of all');
  await page.selectOption('[data-sim-result-case]', '*');
  await page.waitForFunction(() => !!document.querySelector('[data-sim-max-vm-case]'));
  const worstVm = await tableVm(), worstName = await attr('[data-sim-max-vm]', 'data-sim-max-vm-case'), top = rows[0].vm > rows[1].vm ? rows[0] : rows[1];
  ok(near(worstVm, top.vm) && worstName === top.name, `worst of all: ${worstVm.toPrecision(5)} MPa from ${worstName} (the higher of the two)`);
  for (let i = 0; i < pts.length; i++) {
    const text = await probeAt(pts[i]), va = readVm(probeA[i]), vb = readVm(probeB[i]);
    const got = await pc(() => ({ vm: Number(document.querySelector('[data-sim-probe]').dataset.simWorstVm), name: document.querySelector('[data-sim-probe]').dataset.simWorstCase }));
    ok(near(got.vm, Math.max(va, vb), 2e-3) && got.name === (va > vb ? 'Case 1' : 'Sideways') && text.includes(got.name), `probe ${i + 1}: A ${va}, B ${vb}, worst ${got.vm.toPrecision(4)} named ${got.name}`);
  }
  await shot('worst');
  await page.locator('[data-sim-results]').screenshot({ path: `${OUT}/results-block.png` });

  console.log('\n== the peak of A equals the same study with only A\'s load');
  const full = await pc(() => window.partcraft.host.P.toJSON(window.partcraft.part));
  const withCases = JSON.parse(full).version;
  ok(withCases >= 271, `with cases the part saves as file version ${withCases}`);

  console.log('\n== report, keep');
  const popup = page.waitForEvent('popup');
  await page.click('[data-sim-save-report]');
  const rep = await popup;
  await rep.waitForSelector('[data-r="worst"]');
  const info = await rep.evaluate(() => ({ cases: [...document.querySelectorAll('[data-r="case"]')].map((e) => ({ name: e.dataset.case, loads: e.querySelector('[data-r="loads"]').textContent, vm: e.querySelector('[data-num="maxVm"] td').textContent })), worst: document.querySelector('[data-r="worst"]').textContent, pics: document.querySelectorAll('[data-r="pictures"] img').length }));
  ok(info.cases.length === 2 && info.cases[1].name === 'Sideways' && /100 N/.test(info.cases[0].loads) && /150 N/.test(info.cases[1].loads) && info.pics === 4, `report: ${info.cases.map((c) => c.name + ' ' + c.vm).join(', ')}, a worst table and ${info.pics} pictures`);
  await rep.screenshot({ path: `${OUT}/report.png`, fullPage: true });
  await rep.close();
  await page.click('[data-sim-keep]');
  const keptName = await page.inputValue('[data-kept-name]');
  await page.click('dialog button[data-key="keep"]');
  await page.waitForFunction(() => window.partcraft.part.simKept?.length === 1);
  const kept = await pc(() => window.partcraft.part.simKept[0]);
  ok(/Worst of all/.test(keptName) && /Load case: Worst of all/.test(kept.words), `Keep: "${kept.name}" says which case`);

  console.log('\n== out of date');
  await page.selectOption('[data-sim-result-case]', (await study()).cases[0].id);
  await listClick(1);
  await page.waitForFunction(() => window.partcraft.part.studies.simulation.loads[0].total === 150);
  await page.locator('[data-sim-item]').last().click();
  await setNum('[data-sim-force]', 300);
  await page.waitForSelector('[data-sim-case-old]');
  rows = await rowsOf();
  ok(rows[0].stale === '0' && rows[1].stale === '1', 'editing B\'s force marks only B out of date');
  await shot('out-of-date');

  console.log('\n== save and reopen, compare with a plain study');
  await pc((t) => window.partcraft.openText(t, 'Again.partcraft.json'), full);
  await built();
  await page.selectOption('[data-workspace]', 'simulation');
  st = await study();
  ok(st.cases?.length === 2 && st.cases[1].name === 'Sideways' && st.cases[0].loads[0].total === 100 && st.cases[1].loads[0].total === 150, 'reopened: both cases are there');
  const only = await pc((t) => { const j = JSON.parse(t), s = j.studies.simulation; s.loads = s.cases[0].loads; delete s.cases; delete s.caseShown; j.version = 270; delete j.checksum; delete j.simKept; return JSON.stringify(j); }, full);
  await page.selectOption('[data-workspace]', 'design').catch(() => {});
  await pc((t) => window.partcraft.openText(t, 'OnlyA.partcraft.json'), only);
  await built();
  await page.selectOption('[data-workspace]', 'simulation');
  await page.click('[data-sim-solve]');
  await page.waitForFunction(() => !!document.querySelector('[data-sim-max-vm]') && !document.querySelector('[data-sim-case-table]'), null, { timeout: 150000 });
  const alone = await tableVm();
  ok(near(alone, top.name === 'Case 1' ? top.vm : rows[0].vm), `case 1 peak ${rows[0].vm} = the study with only A's load ${alone}`);
  ok(problems.length === 0, 'no console errors' + (problems.length ? ': ' + problems.join(' | ') : ''));
} catch (err) {
  fail++;
  console.log('  FAIL ' + (err && err.stack ? err.stack : err));
  if (problems.length) console.log('    ' + problems.join('\n    '));
  await shot('zz-failure').catch(() => {});
}
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

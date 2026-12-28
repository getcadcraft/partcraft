#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// gpu-with: public_html/assets/apps/partcraft/dev public_html/assets/scripts public_html/assets/vendor/manifold-3d
/**
 * browser-form-circular.mjs — MW.1428 in /lab/partcraft, by real clicks: a Form cylinder made circular about Y in 5 sectors (and
 * refused about Z), a rim point dragged (five move), a face pulled out (five bumps), a crease (five), Sectors 8, saved and opened
 * again, turned off (one moves), following a reference axis.
 *   tools/gpu-remote/run.sh --session mw1428 --lab --timeout 600 -- tools/partcraft-test/browser-form-circular.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export async function run(h) {
  const { page, ok, pc, shot } = h;
  const choose = async (id) => { await page.selectOption('[data-workspace]', id); await page.waitForFunction((id) => window.partcraft.workspace === id, id); };
  const cageNow = () => pc(() => window.partcraft.part.studies?.form?.cage || null);
  const screen = (p) => pc((p) => { const { view, host } = window.partcraft; const r = view.canvas.getBoundingClientRect(); const v = new host.THREE.Vector3(...p).project(view.camera); return [(v.x + 1) / 2 * r.width + r.left, (1 - v.y) / 2 * r.height + r.top]; }, p);
  const camDir = () => pc(() => { const { view, host } = window.partcraft; const d = new host.THREE.Vector3(); view.camera.getWorldDirection(d); return [d.x, d.y, d.z]; });
  const statusText = () => pc(() => document.body.innerText);
  let opened = 0;   // a name of its own each time: an earlier tab of the same name must not be the one shown
  const open = (extra) => { const name = 'CircTest' + (++opened); return pc(([x, n]) => window.partcraft.openText(JSON.stringify({ format: 'partcraft', version: 3, name: n, units: 'mm', resolution: 64, seq: 9, rollback: null, features: [], ...x }), n + '.partcraft.json'), [extra || {}, name]); };
  const rad = (p) => Math.hypot(p[0], p[2]);
  const moved = (a, b) => b.verts.map((p, i) => (Math.hypot(p[0] - a.verts[i][0], p[1] - a.verts[i][1], p[2] - a.verts[i][2]) > 1e-6 ? i : -1)).filter((i) => i >= 0);
  const sectorOf = (cage, p) => { const s = cage.sym, u = s.start, w = [s.axis[1] * u[2] - s.axis[2] * u[1], s.axis[2] * u[0] - s.axis[0] * u[2], s.axis[0] * u[1] - s.axis[1] * u[0]]; const a = Math.atan2(p[0] * w[0] + p[1] * w[1] + p[2] * w[2], p[0] * u[0] + p[1] * u[1] + p[2] * u[2]); return Math.floor(((a + 2 * Math.PI) % (2 * Math.PI)) / (2 * Math.PI / s.count) + 1e-6); };
  const clickAt = async (p) => { const [x, y] = await screen(p); await page.mouse.click(x, y); await page.waitForTimeout(150); };
  const panel = () => page.textContent('#main');
  /** Pick a rim vertex of the top that is in another sector than the first, and drag the gizmo's Y arrow up. */
  const dragPoint = async (cage) => {
    const d = await camDir(), top = Math.max(...cage.verts.map((p) => p[1]));
    const cands = cage.verts.map((p, i) => i).filter((i) => cage.verts[i][1] > top - 1 && rad(cage.verts[i]) > 20 && (!cage.sym || sectorOf(cage, cage.verts[i]) !== 0));
    cands.sort((a, b) => (cage.verts[a][0] * d[0] + cage.verts[a][2] * d[2]) - (cage.verts[b][0] * d[0] + cage.verts[b][2] * d[2]));
    const v = cands[0];
    await page.keyboard.press('Escape');
    await clickAt(cage.verts[v]);
    const up = await screen([cage.verts[v][0], cage.verts[v][1] + 14, cage.verts[v][2]]);
    await page.mouse.move(up[0], up[1]); await page.mouse.down();
    for (let k = 1; k <= 10; k++) await page.mouse.move(up[0], up[1] - 4 * k);
    await page.mouse.up(); await page.waitForTimeout(250);
    return v;
  };

  console.log('\n== form: circular symmetry (MW.1428)');
  await choose('design');
  await open();
  await pc(() => window.partcraft.exactReady());
  await choose('form');
  await page.click('[data-prim="cylinder"]');
  await page.waitForSelector('[data-sym]');
  const c0 = await cageNow();
  // run after the other Form tests: the gizmo mode, display and camera they left are put back
  await page.click('[data-gizmo="translate"]');
  await page.selectOption('[data-display]', 'smooth');
  await pc(() => window.partcraft.view.fit());
  await page.waitForTimeout(300);
  await page.selectOption('[data-sym]', 'circular');
  await page.waitForSelector('[data-circ-apply]');
  await page.selectOption('[data-circ-axis]', 'z');
  await page.fill('[data-circ-count]', '5'); await page.locator('[data-circ-count]').blur();
  await page.click('[data-circ-apply]'); await page.waitForTimeout(250);
  const t1 = await statusText();
  ok(/cannot be made circular/.test(t1) && JSON.stringify(await cageNow()) === JSON.stringify(c0), 'the cylinder about Z in 5 sectors is refused in words and nothing changes: ' + (/[^\n]*cannot be made circular[^\n]*/.exec(t1) || [''])[0]);
  await page.selectOption('[data-circ-axis]', 'y');
  await page.click('[data-circ-apply]');
  await page.waitForFunction(() => window.partcraft.part.studies?.form?.cage?.sym?.kind === 'circular');
  const c5 = await cageNow();
  ok(c5.sym.count === 5 && c5.version === 3 && /Circular symmetry on: 5 sectors/.test(await statusText()), `Circular about Y, 5 sectors (${c5.verts.length} points, ${c5.faces.length} faces)`);
  ok(await page.inputValue('[data-sym]') === 'circular' && /5 sectors round the axis/.test(await page.textContent('[data-sym-note]')), 'the panel says it is circular');
  await shot('circ-on');

  await dragPoint(c5);
  const c6 = await cageNow(), m = moved(c5, c6);
  const dy = m.map((i) => c6.verts[i][1] - c5.verts[i][1]);
  ok(m.length === 5 && Math.max(...dy) - Math.min(...dy) < 1e-6 && dy[0] > 1, `a rim point dragged in another sector: ${m.length} moved up by ${dy[0]?.toFixed(2)}`);
  ok(/done in 5 sectors/.test(await statusText()), 'the status line says in how many sectors');
  await shot('circ-dragged');

  // pull out a side face of another sector
  await page.keyboard.press('Escape');
  const d = await camDir();
  const cen = (cg, f) => [0, 1, 2].map((i) => f.reduce((s, v) => s + cg.verts[v][i], 0) / f.length);
  const sides = c6.faces.map((f, i) => ({ i, f, c: cen(c6, f) })).filter((x) => x.f.every((v) => rad(c6.verts[v]) > 20) && x.c[1] < 0 && sectorOf(c6, x.c) !== 0);
  sides.sort((a, b) => (a.c[0] * d[0] + a.c[2] * d[2]) - (b.c[0] * d[0] + b.c[2] * d[2]));
  await clickAt(sides[0].c);
  ok(/1 face/.test(await panel()), 'a face of another sector is picked');
  await page.click('[data-form-act="extrude"]'); await page.waitForTimeout(250);
  const c7 = await cageNow();
  const far = c7.verts.filter((p) => rad(p) > 55).length;
  ok(c7.faces.length === c6.faces.length + 20 && far === 20, `pulled out: five bumps (${c7.faces.length - c6.faces.length} new faces, ${far} points standing out)`);
  await shot('circ-bumps');

  // a crease
  await page.keyboard.press('Escape');
  const eds = [];
  for (const f of c7.faces) f.forEach((v, k) => { const w = f[(k + 1) % f.length], a = c7.verts[v], b = c7.verts[w]; const c = [0, 1, 2].map((i) => (a[i] + b[i]) / 2); if (c[1] < -20 && rad(c) > 30 && rad(c) < 52) eds.push(c); });
  eds.sort((a, b) => (a[0] * d[0] + a[2] * d[2]) - (b[0] * d[0] + b[2] * d[2]));
  for (const e of eds) { await page.keyboard.press('Escape'); await clickAt(e); if (/1 edge/.test(await panel())) break; }
  ok(/1 edge/.test(await panel()), 'an edge is picked');
  await page.click('[data-form-act="crease"]'); await page.waitForTimeout(250);
  const c8 = await cageNow();
  ok(c8.creases.length === 5, `crease: ${c8.creases.length} edges`);

  // sectors 8
  await page.keyboard.press('Escape');
  await page.fill('[data-circ-count]', '8'); await page.locator('[data-circ-count]').blur();
  await page.waitForTimeout(300);
  const c9 = await cageNow();
  ok(c9.sym.count === 8 && c9.creases.length === 8 && c9.verts.filter((p) => rad(p) > 55).length === 32, `Sectors 8: eight bumps, ${c9.creases.length} creases`);
  await shot('circ-eight');

  // mirror inside each sector and back by Undo
  await page.check('[data-circ-mirror]'); await page.waitForTimeout(300);
  const mi = await cageNow();
  ok(mi.sym.mirror === true && /each mirrored/.test(await statusText()), `Mirror inside each sector: ${mi.faces.length} faces`);
  await shot('circ-mirror');
  await page.keyboard.press('Control+z'); await page.waitForTimeout(300);
  ok(JSON.stringify(await cageNow()) === JSON.stringify(c9), 'one Undo takes it back');

  // save and open again
  const saved = await pc(() => JSON.stringify(window.partcraft.part));
  await choose('design');
  await open();
  await pc((s) => window.partcraft.openText(s, 'CircSaved.partcraft.json'), saved);
  await choose('form');
  await page.waitForSelector('[data-circ-count]');
  ok(JSON.stringify(await cageNow()) === JSON.stringify(c9) && await page.inputValue('[data-circ-count]') === '8' && await page.inputValue('[data-circ-axis]') === 'y', 'saved and opened again: the symmetry and the cage are as they were left');

  // off
  await page.selectOption('[data-sym]', ''); await page.waitForTimeout(250);
  const off = await cageNow();
  ok(!off.sym && off.verts.length === c9.verts.length && await page.locator('[data-circ-count]').count() === 0, 'Off: the whole cage stays, no sym');
  await dragPoint(off);
  const off2 = await cageNow();
  ok(moved(off, off2).length === 1, `after Off one point moves alone (${moved(off, off2).length})`);

  // follows a reference axis
  const axis = (x) => ({ id: 'f1', type: 'axis', name: 'Axis1', mode: '2pt', points: [{ kind: 'fixed', p: [x, 0, 0] }, { kind: 'fixed', p: [x, 100, 0] }] });
  await choose('design');
  await open({ features: [axis(0)], studies: { form: { cage: c0, editing: null } } });
  await choose('form');
  await page.waitForSelector('[data-sym]');
  await page.selectOption('[data-sym]', 'circular');
  await page.waitForSelector('[data-circ-axis] option[value="ref:f1"]', { state: 'attached' });
  await page.selectOption('[data-circ-axis]', 'ref:f1');
  await page.click('[data-circ-apply]'); await page.waitForTimeout(400);
  const rf = await cageNow();
  ok(rf?.sym?.ref?.feature === 'f1' && /round Axis1/.test(await page.textContent('[data-sym-note]')), 'circular about a reference axis: ' + JSON.stringify(rf?.sym?.ref));
  await shot('circ-ref');
  // the axis is moved in the part, as an edit of the reference axis does
  await pc(() => { const h = window.partcraft.host; h.commit('move axis', () => { const f = h.P.featureById(h.part, 'f1'); f.points = [{ kind: 'fixed', p: [30, 0, 0] }, { kind: 'fixed', p: [30, 100, 0] }]; }); });
  await page.waitForFunction(() => window.partcraft.part.studies?.form?.cage?.sym?.origin?.[0] === 30, null, { timeout: 20000 }).catch(() => {});
  const fl = await cageNow();
  ok(fl.sym.origin[0] === 30 && Math.abs(fl.verts[0][0] - rf.verts[0][0] - 30) < 1e-9, `the axis moved 30: the cage moved with it (origin ${JSON.stringify(fl.sym?.origin)}; ${(/[^\n]*(mirror|circular)[^\n]*moved[^\n]*/i.exec(await statusText()) || [''])[0]})`);

  // a typed axis, then two picked cage points (the two centres of the end caps)
  await choose('design');
  await open({ studies: { form: { cage: c0, editing: null } } });
  await choose('form');
  await page.waitForSelector('[data-sym]');
  await page.selectOption('[data-sym]', 'circular');
  await page.selectOption('[data-circ-axis]', 'typed');
  await page.waitForSelector('[data-circ-dir="y"]');
  await page.click('[data-circ-apply]'); await page.waitForTimeout(400);
  const ty = await cageNow();
  ok(ty?.sym?.count === 6 && ty.sym.axis[1] === 1, 'a typed point and direction: 6 sectors');
  const poles = ty.verts.map((p, i) => i).filter((i) => rad(ty.verts[i]) < 1e-9);
  await page.keyboard.press('Escape');
  await page.click('[data-sym] >> xpath=..').catch(() => {});
  await page.selectOption('[data-circ-axis]', 'points');
  await page.waitForTimeout(150);
  ok(poles.length === 2 && /click two cage points/i.test(await statusText()), 'Two picked cage points with nothing picked says what to pick');
  const top = poles.sort((a, b) => ty.verts[b][1] - ty.verts[a][1])[0];
  const topY = ty.verts[top][1];
  const rimTop = ty.verts.map((p, i) => i).find((i) => Math.abs(ty.verts[i][1] - topY) < 1e-6 && rad(ty.verts[i]) > 20);
  await page.click('[data-form-act="select-loop"]').catch(() => {});
  await page.keyboard.press('Escape');
  await clickAt(ty.verts[top]);
  const [bx, by] = await screen(ty.verts[rimTop]);
  await page.keyboard.down('Shift'); await page.mouse.click(bx, by); await page.keyboard.up('Shift'); await page.waitForTimeout(150);
  ok(/2 (vertices|points|corners)/i.test(await panel()), 'two cage points picked');
  await page.selectOption('[data-circ-axis]', 'points'); await page.waitForTimeout(300);
  const tp = await cageNow();
  const said = await h.statusText();
  ok(Math.abs(Math.hypot(...tp.sym.axis) - 1) < 1e-9 && /Circular symmetry on|cannot be made circular|Nothing of the cage/.test(said), 'two picked cage points as the axis, the answer in words: ' + said);

  // finish into the part
  await page.keyboard.press('Escape');
  await page.click('[data-form-act="finish"]');
  await page.waitForFunction(() => window.partcraft.part.features.some((f) => f.type === 'form'));
  await h.built();
  const res = await pc(() => { const f = window.partcraft.part.features.find((x) => x.type === 'form'); const r = window.partcraft.host.regen.results.get(f.id); return { status: r?.status, message: r?.message || '', sym: f.cage.sym?.kind }; });
  ok(res.status === 'ok' && res.sym === 'circular', `Finish: the circular cage becomes a form feature (${res.status} ${res.message})`);
  await shot('circ-finished');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  const h = await startHarness(cliArgs());
  try { await run(h); ok0(h); } catch (err) { await h.failed(err); }
  await h.finish();
}
function ok0(h) { h.ok(h.problems.length === 0, 'circular: no console errors' + (h.problems.length ? ':\n    ' + h.problems.join('\n    ') : '')); }

#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// time-limit: 300
/**
 * browser-MW.1485-s3d-copies.mjs — Mirror, Linear pattern and Circular pattern in a 3D sketch on /lab/partcraft, with the pointer and
 * the tool's cards: copies follow a drag, numbers change in the list, a copy is freed, undo and redo, save and reopen, a mirrored
 * chain swept into one body, and a pattern over the limit refused.
// gpu-with: public_html/assets/apps/partcraft/dev
 *   tools/gpu-remote/run.sh --session mw1485 --lab --timeout 600 -- tools/partcraft-test/browser-MW.1485-s3d-copies.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const h = await startHarness({ ...cliArgs(), out: path.join(REPO, 'tmp/mw1485/shots'), exact: false });
const { page, ok, pc } = h;
const settle = async () => { await h.built(); await page.waitForTimeout(300); };
const J = (v) => JSON.stringify(v);
const near = (p, q, e = 1e-4) => !!p && Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < e;
const sk = () => pc(() => { const s = window.partcraft.sketch3d.sketch; const P = (id) => { const p = s.points.find((q) => q.id === id); return [p.x, p.y, p.z]; };
  return { points: s.points.map((p) => ({ id: p.id, p: [p.x, p.y, p.z] })), lines: s.lines.map((l) => ({ id: l.id, a: l.a, b: l.b, pa: P(l.a), pb: P(l.b), len: Math.hypot(...P(l.a).map((v, k) => v - P(l.b)[k])) })), patterns: s.patterns || [], rels: s.constraints.length }; });
const free = () => page.getAttribute('[data-s3d-panel] [data-s3d-free]', 'data-s3d-free');
const at = async (p) => { const [x, y] = await pc((q) => window.partcraft.sketch3d.screen(q), p); const box = await page.locator('[data-s3d-layer]').boundingBox(); return [box.x + x, box.y + y]; };
const clickAt = async (p, shift = false) => { const [x, y] = await at(p); await page.mouse.move(x, y, { steps: 2 }); if (shift) await page.keyboard.down('Shift'); await page.mouse.click(x, y); if (shift) await page.keyboard.up('Shift'); await page.waitForTimeout(150); };
const drag = async (p, q) => { const a = await at(p), b = await at(q); await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(...b, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(150); };
const mid = (l) => [0, 1, 2].map((k) => l.pa[k] * 0.6 + l.pb[k] * 0.4);
const pickLines = async (ids) => { const s = await sk(); let first = true; for (const id of ids) { await clickAt(mid(s.lines.find((l) => l.id === id)), !first); first = false; } };
const field = async (k, v) => { const e = page.locator(`[data-s3d-field="${k}"]`); if (await e.evaluate((n) => n.tagName) === 'SELECT') await e.selectOption(v); else await e.fill(v); };
const note = () => page.textContent('[data-s3d-copy-note]');
const rowSet = async (key, v) => { const e = page.locator(`[data-s3d-key="${key}"]`).first(); await e.fill(v); await e.press('Tab'); await page.waitForTimeout(250); };
const ys = (s) => [...new Set(s.points.map((p) => +p.p[1].toFixed(3)))].sort((a, b) => a - b);
const openPart = async (pts, lines, extra = null) => {
  await pc(async ({ pts, lines, extra }) => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch3d.js'), K = await import('/assets/apps/partcraft/dev/sketch.js');
    const part = P.newPart('Copies'), s = S.newSketch3d();
    const ids = pts.map((p) => S.addPoint(s, p));
    for (const [a, b] of lines) S.addLine(s, ids[a], ids[b]);
    if (extra) { const c = K.newSketch(); K.addCircle(c, extra.c, extra.r); P.addFeature(part, 'sketch', { plane: extra.plane, sketch: c }); }
    P.addFeature(part, 'sketch3d', { sketch3d: s });
    await window.partcraft.openText(P.toJSON(part), 'Copies.partcraft.json');
  }, { pts, lines, extra });
  await settle();
};
const edit = async (keep = [[-50, 0, 0], [50, 120, 30], [10, 120, 0], [50, 0, 30]]) => {
  const id = await pc(() => window.partcraft.part.features.find((f) => f.type === 'sketch3d').id);
  await page.dblclick(`.pc-tree [data-id="${id}"]`); await settle();
  await page.click('.pc-tools [data-cmd="view-iso"]').catch(() => {});
  await page.waitForTimeout(600);
  // zoom out until the far copies are inside the view
  for (let i = 0; i < 14; i++) {
    const box = await page.locator('[data-s3d-layer]').boundingBox();
    const all = [];
    for (const p of keep) all.push(await at(p));
    if (all.every(([x, y]) => x > box.x + 340 && x < box.x + box.width - 20 && y > box.y + 20 && y < box.y + box.height - 20)) break;
    await page.mouse.move(box.x + box.width * 0.65, box.y + box.height * 0.5); await page.mouse.wheel(0, 120); await page.waitForTimeout(180);
  }
};
try {
  await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
  await h.open();
  // an L: 30 along Z, then 40 along X, clear of the YZ plane
  await openPart([[10, 0, 0], [10, 0, 30], [50, 0, 30]], [[0, 1], [1, 2]]);
  await edit();
  ok(await page.isVisible('[data-s3d-panel]') && (await page.locator('[data-s3d="mirror"], [data-s3d="linear"], [data-s3d="circular"]').count()) === 3, 'the tool has Mirror, Linear pattern and Circular pattern');
  await page.click('[data-s3d="select"]');
  const dof = await free();
  await pickLines(['L1', 'L2']);
  await page.click('[data-s3d="mirror"]');
  ok(await page.locator('[data-s3d-field="plane"]').inputValue() === 'right' && await page.locator('[data-s3d-layer] [data-preview="line"]').count() === 2, 'Mirror card: plane Right, two copies previewed: ' + await note());
  await h.shot('mw1485-mirror-card');
  await page.keyboard.press('Escape');
  ok(await page.locator('[data-s3d-copy]').count() === 0 && (await sk()).lines.length === 2, 'Escape leaves the card and makes nothing');
  await page.click('[data-s3d="mirror"]');
  await page.click('[data-s3d="copy-ok"]');
  let s = await sk();
  ok(s.lines.length === 4 && s.points.length === 6 && await free() === dof, `mirrored: two new lines, free count ${dof} -> ${await free()}`);
  // drag the corner: the copy follows mirrored
  await drag([10, 0, 30], [16, 0, 40]);
  s = await sk();
  const p2 = s.points.find((p) => p.id === 'P2').p, c2 = s.points.find((p) => p.id === s.patterns[0].copies[0].ids[1]).p;
  const len = (id) => s.lines.find((l) => l.id === id).len;
  ok(!near(p2, [10, 0, 30], 1) && near(c2, [-p2[0], p2[1], p2[2]]) && Math.abs(len('L1') - len(s.patterns[0].copies[0].ids[3])) < 1e-4 && Math.abs(len('L2') - len(s.patterns[0].copies[0].ids[4])) < 1e-4, 'the dragged corner and its copy stay mirrored, lengths equal: ' + J([p2, c2]));
  await h.shot('mw1485-mirror');
  await page.keyboard.press('Control+z');
  ok(near((await sk()).points[1].p, [10, 0, 30]), 'undo takes the drag back');
  await page.keyboard.press('Control+z');
  ok((await sk()).lines.length === 2 && !(await sk()).patterns.length, 'undo takes the mirror back');
  await page.keyboard.press('Control+y');
  ok((await sk()).lines.length === 4, 'redo brings the mirror back');
  await page.keyboard.press('Control+z');
  // linear pattern of the L along Y
  await pickLines(['L1', 'L2']);
  await page.click('[data-s3d="linear"]');
  await field('dir', 'y'); await field('n', '4'); await field('step', '25');
  await page.click('[data-s3d="copy-ok"]');
  s = await sk();
  ok(s.lines.length === 8 && J(ys(s)) === J([0, 25, 50, 75]) && await free() === dof, `linear 4 at 25: ${s.lines.length} lines, Y ${J(ys(s))}`);
  await rowSet('n', '5');
  s = await sk();
  ok(s.lines.length === 10, 'number 5: ' + s.lines.length + ' lines');
  await rowSet('step', '30');
  s = await sk();
  ok(J(ys(s)) === J([0, 30, 60, 90, 120]), 'spacing 30: ends at ' + J(ys(s)));
  await h.shot('mw1485-linear');
  await page.keyboard.press('Control+z');
  ok(J(ys(await sk())) === J([0, 25, 50, 75, 100]), 'undo gives spacing 25 back');
  await page.keyboard.press('Control+y');
  ok(J(ys(await sk())) === J([0, 30, 60, 90, 120]), 'redo gives spacing 30');
  // free one copy and drag it alone
  await clickAt([50, 120, 30]);
  ok(await page.locator('[data-s3d="free-copy"]').count() === 1, 'a picked copy offers Free this copy');
  await page.click('[data-s3d="free-copy"]');
  ok(+(await free()) === +dof + 9, 'the freed copy adds nine free movements: ' + await free());
  const before = await sk();
  await drag([50, 120, 30], [60, 120, 40]);
  s = await sk();
  const moved = s.points.filter((p, i) => !near(p.p, before.points[i].p, 1e-4));
  ok(moved.length === 1, 'only the freed point moved: ' + J(moved.map((p) => p.id)));
  await page.keyboard.press('Control+z'); await page.keyboard.press('Control+z');
  ok(await free() === dof && await page.locator('[data-s3d-pattern="linear"]').count() === 1, 'undo ties the copy again');
  // over the limit
  const eight = (await sk()).lines.length;
  await page.keyboard.press('Escape');
  await pickLines(['L1', 'L2']);
  await page.click('[data-s3d="linear"]');
  await field('dir', 'y'); await field('n', '200'); await page.check('[data-s3d-field="two"]'); await field('dir2', 'z'); await field('n2', '10'); await field('step2', '50');
  const said = await note();
  await page.click('[data-s3d="copy-ok"]');
  ok(/At most \d+ copies fit/.test(said) && (await sk()).lines.length === eight, 'a pattern over 2000 lines is refused with the number that fits: ' + said);
  await h.shot('mw1485-limit');
  await page.click('[data-s3d="copy-cancel"]');
  // circular pattern of one line about Z
  await page.keyboard.press('Escape');
  await pickLines(['L1']);
  await page.click('[data-s3d="circular"]');
  await field('axis', 'z'); await field('n', '6'); await field('angle', '360');
  await page.click('[data-s3d="copy-ok"]');
  s = await sk();
  const rec = s.patterns.find((r) => r.kind === 'circular');
  const radii = rec ? [10, ...rec.copies.map((e) => { const q = s.points.find((p) => p.id === e.ids[0]).p; return Math.hypot(q[0], q[1]); })] : [];
  ok(radii.length === 6 && radii.every((r) => Math.abs(r - 10) < 1e-6), 'circular 6 over 360: six ends on one circle: ' + J(radii.map((r) => +r.toFixed(4))));
  await h.shot('mw1485-circular');
  const total = s.lines.length;
  await page.keyboard.press('Control+z');
  ok((await sk()).lines.length === total - 5, 'undo takes the circle back');
  await page.keyboard.press('Control+y');
  ok((await sk()).lines.length === total, 'redo brings it back');
  // finish, save, reopen, edit the number
  await page.click('[data-s3d="finish"]'); await settle();
  const saved = await pc(async () => { const P = await import('/assets/apps/partcraft/dev/part.js'); return P.toJSON(window.partcraft.part); });
  ok(JSON.parse(saved).version === 204, 'the file says version 204: ' + JSON.parse(saved).version);
  await openPart([[0, 0, 0], [1, 0, 0]], [[0, 1]]);
  await pc(async (text) => { await window.partcraft.openText(text, 'Copies.partcraft.json'); }, saved);
  await settle(); await settle();
  const step = () => pc(() => { const f = window.partcraft.part.features.find((x) => x.type === 'sketch3d'); const r = window.partcraft.regen.results.get(f.id); return { status: r.status, lines: f.sketch3d.lines.length, patterns: f.sketch3d.patterns?.map((p) => p.kind + ' ' + p.n + (p.step ? ' @' + p.step : '')) }; });
  let g = await step();
  ok(g.status === 'ok' && g.lines === total && J(g.patterns) === J(['linear 5 @30', 'circular 6']), 'reopened with everything: ' + J(g));
  await edit();
  await rowSet('n', '3');
  await page.click('[data-s3d="finish"]'); await settle();
  g = await step();
  ok(g.status === 'ok' && g.lines === total - 4 && g.patterns[0] === 'linear 3 @30', 'editing the step changes the number: ' + J(g));
  // a mirrored chain as a sweep path, one chain through the plane; a 6 mm circle where the path starts (the originals' end)
  await openPart([[0, 0, 0], [30, 0, 0], [30, 0, 20]], [[0, 1], [1, 2]], { plane: { kind: 'fixed', o: [30, 0, 20], n: [0, 0, 1] }, c: [0, 0], r: 3 });
  await pc(async () => {
    const V = await import('/assets/apps/partcraft/dev/vec.js'), K = await import('/assets/apps/partcraft/dev/sketch.js');
    window.partcraft.commit('Circle', () => { const f = window.partcraft.part.features.find((x) => x.type === 'sketch'); const s = K.newSketch(); K.addCircle(s, V.toPlane(V.fixedFrame(f.plane), [30, 0, 20]), 3); f.sketch = s; });
  });
  await settle();
  await edit([]);   // the view as it opens: these lines are short
  await page.click('[data-s3d="select"]');
  await pickLines(['L1', 'L2']);
  await page.click('[data-s3d="mirror"]');
  console.log('     card says: ' + await note());
  await h.shot('mw1485-sweep-mirror');
  await page.click('[data-s3d="copy-ok"]');
  s = await sk();
  ok(s.lines.length === 4 && s.points.length === 5, 'the point on the plane is shared: ' + s.lines.length + ' lines, ' + s.points.length + ' points');
  await page.click('[data-s3d="finish"]'); await settle();
  const circle = await pc(() => window.partcraft.part.features.find((x) => x.type === 'sketch').id);
  await page.click(`.pc-tree [data-id="${circle}"]`); await settle();
  await page.click('.pc-tools [data-cmd="sweep"]').catch(async () => { await page.click('[data-features-menu] summary'); await page.click('[data-features-menu] [data-cmd="sweep"]'); });
  await settle(); await settle();
  const sw = await pc(() => { const f = window.partcraft.part.features.find((x) => x.type === 'sweep'); if (!f) return null; const R = window.partcraft.regen, r = R.results.get(f.id); return { status: r.status, message: r.message || r.warning || '', bodies: r.bodies?.length, volume: R.stats?.volume }; });
  const want = Math.PI * 9 * 100;
  ok(sw?.status === 'ok' && sw.bodies === 1 && Math.abs(sw.volume - want) < 0.06 * want, `the mirrored chain sweeps into one body: ${J(sw)} (about ${want.toFixed(0)})`);
  await h.shot('mw1485-sweep');
  // mirror about a flat face of the model: a cube 0..60, a line beside it, its +X face picked in the view
  await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), K = await import('/assets/apps/partcraft/dev/sketch.js'), S = await import('/assets/apps/partcraft/dev/sketch3d.js');
    const part = P.newPart('Face'), c = K.newSketch(); K.addRect(c, [0, 0], [60, 60]);
    const sk = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: c }); P.addFeature(part, 'extrude', { sketch: sk.id, depth: 60 });
    const s = S.newSketch3d(); S.addLine(s, S.addPoint(s, [80, 20, 30]), S.addPoint(s, [90, 50, 30])); P.addFeature(part, 'sketch3d', { sketch3d: s });
    await window.partcraft.openText(P.toJSON(part), 'Face.partcraft.json');
  });
  await settle(); await settle();
  await edit([]);
  await page.click('[data-s3d="select"]');
  await pickLines(['L1']);
  await page.click('[data-s3d="mirror"]');
  await page.click('[data-s3d="pick-face"]');
  await clickAt([60, 30, 30]);
  ok(await page.locator('[data-s3d-field="plane"]').inputValue() === 'face', 'a click on the cube names the face: ' + await note());
  await h.shot('mw1485-face');
  await page.click('[data-s3d="copy-ok"]');
  s = await sk();
  ok(s.lines.length === 2 && near(s.lines[1].pa, [40, 20, 30]) && near(s.lines[1].pb, [30, 50, 30]), 'mirrored about the face x = 60: ' + J([s.lines[1]?.pa, s.lines[1]?.pb]));
  await page.click('[data-s3d="finish"]'); await settle();
  await pc(async () => { const K = await import('/assets/apps/partcraft/dev/sketch.js'); window.partcraft.commit('Cube 70', () => { const [a, b] = window.partcraft.part.features; const c = K.newSketch(); K.addRect(c, [0, 0], [70, 70]); a.sketch = c; b.depth = 70; }); });
  await settle(); await settle();
  const fx = await pc(() => { const f = window.partcraft.part.features.find((x) => x.type === 'sketch3d'); const r = window.partcraft.regen.results.get(f.id); return { status: r.status, x: r.sketch3d.points.map((p) => +p.x.toFixed(3)) }; });
  ok(fx.status === 'ok' && J(fx.x) === J([80, 90, 60, 50]), 'cube 70: the face moves, the originals stay and the copies follow: ' + J(fx));
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
  await h.finish();
} catch (e) { await h.failed(e); await h.finish(); }

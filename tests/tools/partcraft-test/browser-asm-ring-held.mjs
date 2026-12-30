#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-asm-ring-held.mjs — MW.1756 at /lab/partcraft by real clicks: a joint on the center of a ring face (mesh, then Exact
 * Solids), and moving a part that joints hold (the question, Keep, Move and remove, Undo, the refused drag, the drop on a face).
 *   tools/gpu-remote/run.sh --session mw1756 --lab --timeout 280 -- tools/partcraft-test/browser-asm-ring-held.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE, machine } from '../gpu-remote/browser.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(REPO, 'tmp/mw1756/shots'); fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const near = (a, b, e = 1e-3) => !!a && a.every((v, i) => Math.abs(v - b[i]) < e);
// On a lab-only server (its public name is another machine) name the server to test: CC_LAB_IP or a first argument ip=<address>.
const IP = process.argv.find((a) => a.startsWith('ip='))?.slice(3) || process.env.CC_LAB_IP;
const browser = await launch({ webgl: true, args: IP ? ['--host-resolver-rules=MAP getcadcraft.com ' + IP, '--ignore-certificate-errors'] : [] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', ignoreHTTPSErrors: !!IP });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-newhere', 'skipped'); localStorage.setItem('cc-autofocus', 'off'); localStorage.removeItem('partcraft.exactKernel'); localStorage.setItem('cc-workspace', 'standard'); } catch { /* private */ } });
const page = await ctx.newPage();
page.setDefaultTimeout(20000);
const problems = [];
page.on('console', (m) => { if (m.type() === 'error' && !/\/api\/(library|account)\//.test(m.location()?.url || '') && !/429|Too Many/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const pc = (fn, a) => page.evaluate(fn, a);
const settle = async () => { await pc(() => window.partcraft.built()); await page.waitForTimeout(300); await pc(() => window.partcraft.built()); };
const wait = async () => { await page.waitForTimeout(700); await settle(); await page.waitForTimeout(300); };
const noRecover = async () => { await page.waitForTimeout(600); await pc(() => document.querySelector('dialog[data-autosave-dialog]')?.close()); };
const shot = async (n) => { await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, n + '.png') }); };
const openPage = async () => {
  await page.goto(BASE + '/lab/partcraft', { waitUntil: 'load', timeout: 90000 });
  await page.waitForFunction(() => window.partcraft && window.partcraft.regen, null, { timeout: 60000 });
  await settle(); await noRecover();
};
const openAsm = async (text) => {
  // while an engine is still starting, opening is refused with "Wait until the part has finished building": try again
  for (let i = 0; i < 40; i++) {
    await pc((x) => window.partcraft.openText(x, 'T.partcraft-asm.json'), text);
    if (await page.$('dialog[open] button[data-key="discard"]')) await page.click('dialog[open] button[data-key="discard"]');
    await page.waitForTimeout(i ? 4000 : 800);
    if (await pc(() => !!window.partcraft.asm)) break;
  }
  await wait(); await noRecover();
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit(); });
  await page.waitForTimeout(600);
};
const screen3d = (p) => pc((p) => { const v = new window.partcraft.host.THREE.Vector3(...p).project(window.partcraft.view.camera), r = window.partcraft.view.canvas.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; }, p);
const world = (k, p) => pc(async ([k, p]) => { const V = await import('/assets/apps/partcraft/dev/vec.js'); const i = window.partcraft.asm.instances[k]; return V.applyMat(window.partcraft.view.instances.find((x) => x.id === i.id).matrix, p); }, [k, p]);
const dir = (k, d) => pc(async ([k, d]) => { const V = await import('/assets/apps/partcraft/dev/vec.js'); const i = window.partcraft.asm.instances[k]; return V.applyDir(window.partcraft.view.instances.find((x) => x.id === i.id).matrix, d); }, [k, d]);
const hoverAt = async (k, local) => {
  const [x, y] = await screen3d(await world(k, local));
  await page.mouse.move(x - 3, y - 3); await page.mouse.move(x, y); await page.waitForTimeout(400);
  return { x, y, kind: await pc(() => window.partcraft.view.canvas.parentElement.dataset.jointOrigin || '') };
};
const clickAt = async (k, local) => { const h = await hoverAt(k, local); await page.mouse.click(h.x, h.y); await page.waitForTimeout(400); return h.kind; };
const joints = () => pc(() => JSON.parse(JSON.stringify(window.partcraft.asm.joints)));
const startJoint = async () => { await page.click('.pc-tools [data-cmd="asm-joint"]'); await page.waitForTimeout(300); };
const undo = async () => { await page.click('.pc-tools [data-cmd="undo"]'); await wait(); };
const toJSON = () => pc(async () => (await import('/assets/apps/partcraft/dev/assembly.js')).toJSON(window.partcraft.asm));
const statusText = () => pc(() => [...document.querySelectorAll('[data-partcraft] *')].filter((e) => e.matches('[role="status"]')).map((e) => e.textContent).join(' | '));

/** The wheel (groove at height y), the o-ring, and a block with a quarter-turn ring. */
const ringAsm = (y) => pc(async (y) => {
  const { P, S } = window.partcraft;
  const A = await import('/assets/apps/partcraft/dev/assembly.js'), V = await import('/assets/apps/partcraft/dev/vec.js');
  const turned = (name, draw, angle = 360) => {
    const p = P.newPart(name), sk = S.newSketch(), ax = S.addLine(sk, [0, -10], [0, 50], { construction: true });
    draw(sk);
    const s1 = P.addFeature(p, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
    P.addFeature(p, 'revolve', { sketch: s1.id, axis: ax.id, op: 'add', angle });
    return p;
  };
  const wheel = turned('Wheel', (sk) => {
    const L = (a, b) => S.addLine(sk, a, b);
    L([5, 0], [30, 0]); L([30, 0], [30, y - 3]); S.addArc(sk, [30, y], [30, y + 3], [30, y - 3]); L([30, y + 3], [30, 20]); L([30, 20], [5, 20]); L([5, 20], [5, 0]);
  });
  const asm = A.newAssembly('Rings');
  A.insertPart(asm, wheel);
  A.insertPart(asm, turned('Ring', (sk) => S.addCircle(sk, [28.5, 0], 1.5)), { place: V.translation([80, 0, 0]) });
  A.insertPart(asm, turned('Quarter', (sk) => S.addCircle(sk, [20, 0], 4), 90), { place: V.translation([-90, 0, 0]) });
  return A.toJSON(asm);
}, y);
const GROOVE = [27.9 * Math.SQRT1_2, 7.9, 27.9 * Math.SQRT1_2], ONRING = [28.5 * Math.SQRT1_2, 1.5, 28.5 * Math.SQRT1_2];
const together = async (y) => {
  const p = await world(0, [0, y, 0]), q = await world(1, [0, 0, 0]), a = await dir(0, [0, 1, 0]), b = await dir(1, [0, 1, 0]);
  return { ok: near(p, q) && Math.abs(Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) - 1) < 1e-6, words: p.map((v) => v.toFixed(3)) + ' / ' + q.map((v) => v.toFixed(3)) };
};

async function rings(tag) {
  console.log('ring face, ' + tag);
  await openAsm(await ringAsm(10));
  ok((await pc(() => window.partcraft.asm.version ?? 0)) !== 45, tag + ': the assembly without a ring joint is no version 45');
  if (tag === 'exact') console.log('  kernel: ' + await pc(() => document.querySelector('.pc-chip[data-krn], .pc-chip')?.textContent || '(none)'));
  const before = JSON.parse(await toJSON()).version;
  ok(before < 45, tag + ': no ring joint, the file keeps version ' + before);
  await startJoint();
  const h = await hoverAt(0, GROOVE);
  ok(h.kind === 'ring', tag + ': hovering the groove shows the ring center mark (' + h.kind + ')');
  await shot('ring-mark-' + tag);
  const quarter = await hoverAt(2, [(20 + 0) * Math.SQRT1_2, 4, -20 * Math.SQRT1_2]);
  ok(quarter.kind !== 'ring', tag + ': the quarter-turn ring face offers no center (' + (quarter.kind || 'nothing') + ')');
  await clickAt(0, GROOVE);
  const second = await clickAt(1, ONRING); await wait();
  let j = (await joints())[0];
  ok(j && j.a.origin?.at === 'torus' && j.b.origin?.at === 'torus', tag + ': a joint on both rings (' + second + ', ' + j?.type + ')');
  let m = await together(10);
  ok(m.ok, tag + ': rigid, the two centers and axes meet (' + m.words + ')');
  await shot('ring-joint-' + tag);
  const said = await pc(() => document.querySelector('[data-props]')?.textContent || '');
  ok(said.includes('the center of a ring'), tag + ': the panel says the center of a ring');
  const type = page.locator('[data-props] select').first();
  await type.selectOption('revolute'); await wait();
  m = await together(10);
  ok((await joints())[0].type === 'revolute' && m.ok, tag + ': revolute, still together (' + m.words + ')');
  const saved = await toJSON();
  ok(JSON.parse(saved).version === 45, tag + ': saved as version ' + JSON.parse(saved).version);
  await openAsm(saved);
  ok((await together(10)).ok && (await joints())[0].a.origin?.at === 'torus', tag + ': saved and reopened, the same');
  const id = await pc(() => window.partcraft.asm.instances[0].id);
  await page.click(`[data-inst="${id}"]`);
  await page.click('.pc-tools [data-cmd="asm-edit"]'); await wait();
  await pc(() => { const p = window.partcraft; p.commit('move groove', () => { const sk = p.part.features[0].sketch; for (const e of sk.entities) if (e.type === 'point' && (Math.abs(e.y - 7) < 1e-6 || Math.abs(e.y - 10) < 1e-6 || Math.abs(e.y - 13) < 1e-6) && Math.abs(e.x - 30) < 1e-6) e.y += 3; }); });
  await wait();
  await page.click('.pc-tools [data-cmd="asm-back"]'); await wait();
  m = await together(13);
  ok(m.ok, tag + ': the groove moved 3 up, the joint follows (' + m.words + ')');
  await shot('ring-follows-' + tag);
}

async function held() {
  console.log('a held part');
  const text = await pc(async () => {
    const { P, S } = window.partcraft;
    const A = await import('/assets/apps/partcraft/dev/assembly.js'), V = await import('/assets/apps/partcraft/dev/vec.js');
    const block = (name, w, d, h) => { const p = P.newPart(name), a = S.newSketch(); S.addRect(a, [0, 0], [w, d]); const s1 = P.addFeature(p, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: a }); const e1 = P.addFeature(p, 'extrude', { sketch: s1.id, depth: h }); return { p, f: e1.id }; };
    const base = block('Base', 80, 50, 10), arm = block('Arm', 60, 15, 8), pin = block('Pin', 30, 10, 6);
    const asm = A.newAssembly('Held');
    const i1 = A.insertPart(asm, base.p), i2 = A.insertPart(asm, arm.p, { place: V.translation([150, 0, 0]) }), i3 = A.insertPart(asm, pin.p, { place: V.translation([250, 0, 0]) });
    const end = (i, b, face) => ({ inst: i.id, plane: { kind: 'face', feature: b.f, face } });
    A.addJoint(asm, 'rigid', end(i1, base, 'end'), end(i2, arm, 'start'));
    A.addJoint(asm, 'revolute', end(i2, arm, 'end'), end(i3, pin, 'start'));
    return A.toJSON(asm);
  });
  await openAsm(text);
  const ids = await pc(() => window.partcraft.asm.instances.map((i) => i.id));
  const pick = async (k) => { await page.click(`[data-inst="${ids[k]}"]`); await page.waitForTimeout(400); };
  const corner = (k) => world(k, [0, 0, 0]);
  const P0 = [await corner(0), await corner(1), await corner(2)];
  const dlg = () => pc(() => document.querySelector('dialog[open]')?.textContent || '');
  const note = () => pc(() => (document.querySelector('[data-asm-held-note]') || document.querySelector('[data-asm-held-why]'))?.textContent || '');
  await pick(0);
  ok((await note()).includes('Make it the grounded part') && !(await page.$('#pc-move-x')), 'the grounded part: the refusal sentence, no Move (' + await note() + ')');
  await pick(1);
  ok((await note()).includes('Joints that hold it: 1') && !!(await page.$('#pc-move-x')), 'the arm: Move shows with the note (' + await note() + ')');
  await shot('held-note');
  const typeX = async () => { await page.fill('#pc-move-x', '20'); await page.press('#pc-move-x', 'Tab'); await page.click('[data-move-go]'); await page.waitForTimeout(500); };
  await typeX();
  ok((await dlg()).includes('Move Arm<1>?') && (await dlg()).includes('Rigid') && (await dlg()).includes('Keep the joints'), 'typed X 20: the question names the rigid joint (' + (await dlg()).slice(0, 140) + ')');
  await shot('held-question');
  await page.click('dialog[open] button[data-key="cancel"]'); await wait();
  ok((await joints()).length === 2 && near(await corner(1), P0[1]), 'Keep the joints: nothing moved');
  await pick(1); await typeX();
  await page.click('dialog[open] button[data-key="move"]'); await wait();
  let js = await joints();
  const P1 = [await corner(0), await corner(1), await corner(2)];
  ok(js.length === 1 && js[0].type === 'revolute', 'Move: the rigid joint is gone, the pin keeps its joint');
  ok(near(P1[0], P0[0]) && near(P1[1], [P0[1][0] + 20, P0[1][1], P0[1][2]]) && near(P1[2], [P0[2][0] + 20, P0[2][1], P0[2][2]]), 'the arm moved 20, the pin with it, the base stayed (' + P1.map((p, i) => p.map((v, k) => (v - P0[i][k]).toFixed(3))).join(' | ') + ')');
  await shot('held-moved');
  await undo();
  ok((await joints()).length === 2 && near(await corner(1), P0[1]) && near(await corner(2), P0[2]), 'one Undo restores everything');
  // Slide until it touches, and a typed Turn, ask the same question
  await pick(1);
  await page.fill('#pc-move-x', '20'); await page.press('#pc-move-x', 'Tab'); await page.click('[data-slide-go]'); await page.waitForTimeout(500);
  ok((await dlg()).includes('Move Arm<1>?'), 'Slide on a held part asks');
  await page.click('dialog[open] button[data-key="move"]'); await wait();
  ok((await joints()).length === 1 && near(await corner(1), [P0[1][0] + 20, P0[1][1], P0[1][2]]) && near(await corner(2), [P0[2][0] + 20, P0[2][1], P0[2][2]]), 'Slide: the rigid joint goes and the arm and pin slide 20');
  await undo();
  ok((await joints()).length === 2 && near(await corner(1), P0[1]), 'one Undo after Slide');
  await pick(1);
  await page.click('[data-turn-go]'); await page.waitForTimeout(500);
  ok((await dlg()).includes('Move Arm<1>?'), 'Turn on a held part asks');
  await page.click('dialog[open] button[data-key="cancel"]'); await wait();
  ok((await joints()).length === 2 && near(await corner(1), P0[1]), 'Turn, Keep: nothing turned');
  // the handles
  await pick(1);
  await page.click('[data-drag-move]'); await page.waitForTimeout(400);
  const handle = await pc(() => { const v = window.partcraft.view; let p = null; v.scene.traverse((o) => { if (o.userData?.proxy) p = o.userData.proxy.position.toArray(); }); return p; });
  if (handle) {
    const [hx, hy] = await screen3d(handle), [xx, xy] = await screen3d([handle[0] + 12, handle[1], handle[2]]);
    const ux = xx - hx, uy = xy - hy, L = Math.hypot(ux, uy);
    let asked = false;
    for (const r of [45, 60, 30, 75]) {
      const sx = hx + ux / L * r, sy = hy + uy / L * r;
      await page.mouse.move(sx, sy); await page.waitForTimeout(150); await page.mouse.down(); await page.mouse.move(sx + ux / L * 60, sy + uy / L * 60, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(500);
      if ((await dlg()).includes('Move Arm<1>?')) { asked = true; break; }
    }
    ok(asked, 'the move handle on a held part asks when it is let go');
    if (asked) { await page.click('dialog[open] button[data-key="cancel"]'); await wait(); ok((await joints()).length === 2 && near(await corner(1), P0[1]), 'handle, Keep: the arm is drawn back where its joint puts it'); }
  } else ok(false, 'the move handle was found');
  // the pin turns about its joint without a question
  await openAsm(text);
  await pick(2);
  const c2 = await screen3d(await world(2, [25, 5, 6]));
  await page.mouse.move(c2[0], c2[1]); await page.mouse.down(); await page.mouse.move(c2[0] + 30, c2[1] + 60, { steps: 10 }); await page.mouse.up(); await wait();
  ok(!(await dlg()) && (await joints()).length === 2 && !near(await world(2, [25, 5, 6]), await pc(() => [0, 0, 0]), 1e-3), 'dragging the pin about its joint never asks');
  // a fully held arm (the pin joint made rigid): the refused drag offers the same
  const stiff = JSON.parse(text); stiff.joints[1].type = 'rigid';
  await openAsm(JSON.stringify(stiff));
  await pick(1);
  const Q1 = await corner(1);
  const c1 = await screen3d(await world(1, [50, 7, 8]));
  const grab = [await screen3d(await world(1, [55, 7, 8])), c1];
  await page.mouse.move(grab[0][0], grab[0][1]); await page.mouse.down(); await page.mouse.move(grab[0][0] + 60, grab[0][1] + 40, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(500);
  const offer = await page.$('[data-held-offer]');
  ok(!!offer && (await statusText()).includes('held by its joints'), 'the refused drag says the part is held and offers the move');
  await shot('held-drag');
  if (offer) {
    await offer.click(); await page.waitForTimeout(400);
    ok((await dlg()).includes('Move Arm<1>?'), 'its button asks the same question');
    await page.click('dialog[open] button[data-key="move"]'); await wait();
    ok((await joints()).length === 1 && near(await corner(1), Q1), 'the joint is removed and nothing jumped');
    await undo();
    ok((await joints()).length === 2, 'Undo brings the joint back');
  }
  // drop on a face
  await openAsm(text);
  await pick(1);
  const open = await page.$(`[data-flush-open="${ids[1]}"]`);
  ok(!!open, 'the drop on a face is offered for the held arm');
  if (open) {
    await open.click(); await page.waitForTimeout(500);
    ok((await pc(() => document.querySelector('[data-asm-place] [data-asm-held-note]')?.textContent || '')).includes('Joints that hold it'), 'its card carries the note');
    const from = await screen3d(await world(1, [50, 7, 8])), to = await screen3d(await world(0, [65, 40, 10]));
    await page.mouse.move(from[0], from[1]); await page.mouse.down(); await page.mouse.move(to[0], to[1], { steps: 12 }); await page.waitForTimeout(500); await page.mouse.up(); await page.waitForTimeout(600);
    ok((await dlg()).includes('Move Arm<1>?'), 'the drop asks (' + (await statusText()).slice(0, 160) + ')');
    if (await page.$('dialog[open] button[data-key="move"]')) {
      await page.click('dialog[open] button[data-key="move"]'); await wait();
      js = await joints();
      ok(js.length === 2 && js.some((x) => x.type === 'planar') && js.some((x) => x.type === 'revolute'), 'dropped: the rigid joint is gone, a joint to the face is made, the pin keeps its own (' + js.map((x) => x.type) + ')');
      await shot('held-dropped');
      await undo();
      ok((await joints()).some((x) => x.type === 'rigid'), 'one Undo restores the rigid joint');
    }
  }
}

const part = process.argv.slice(2).find((a) => !a.startsWith('ip=')) || 'mesh';
try {
  // one page load per kernel: Exact Solids is switched on before the first one (its engine is a large download)
  if (part === 'exact') await ctx.addInitScript(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
  await openPage();
  console.log('machine: ' + await machine(page));
  if (part === 'exact') await rings('exact');
  else { await rings('mesh'); await held(); }
  ok(!problems.length, 'no page errors' + (problems.length ? ': ' + problems.slice(0, 4).join(' ; ') : ''));
} catch (e) { fail++; console.log('  FAIL ' + (e.stack || e.message)); console.log('  page: ' + problems.slice(0, 6).join(' ; ')); await shot('crash').catch(() => {}); }
finally { await browser.close(); }
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

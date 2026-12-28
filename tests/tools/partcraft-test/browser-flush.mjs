#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-flush.mjs: 0.16 MW.1592 on /lab/partcraft: Flush, Faces level and Center the faces. Two blocks, the second 30 mm above,
 * 12 mm aside and turned 10 degrees; faces clicked in the view; drag; tick, edit the first block's sketch, untick; the Code view;
 * the assistant tool; save and reopen; an older file.
 *   node tools/partcraft-test/browser-flush.mjs [--state file] [--out dir]      (PC_EXACT=1 for the exact test kernel)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const { state, out } = cliArgs();
const h = await startHarness({ state, out: process.argv.includes('--out') ? out : path.join(HERE, '../../tmp/shots/mw1592'), exact: process.env.PC_EXACT === '1' });
const { page, ctx, ok, pc, shot } = h;
const DEV = path.resolve(HERE, '../../public_html/assets/apps/partcraft/dev/');
(await import(DEV + '/i18n.js')).init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + '/lang/en.json', 'utf8')) });
const A = await import(DEV + '/assembly.js'), P = await import(DEV + '/part.js'), V = await import(DEV + '/vec.js');

const block = (name, w, d, hgt) => {
  const part = P.newPart(name), b = h.F.blockSketch(w, d);
  const sk = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: b.sk });
  const ex = P.addFeature(part, 'extrude', { sketch: sk.id, depth: hgt, op: 'add' });
  return { part, sk: sk.id, ex: ex.id, dw: b.dw };
};
const one = block('Base', 60, 40, 10), two = block('Lid', 30, 30, 20);
const tilt = V.matMul(V.translation([12, 40, 0]), V.rotationAbout([0, 0, 0], [1, 0, 0], 10));
const make = () => {
  const asm = A.newAssembly('Flush');
  const i1 = A.insertPart(asm, one.part), i2 = A.insertPart(asm, two.part, { place: [...tilt] });
  return { asm, i1, i2 };
};
const d = make();
const start = A.toJSON(d.asm);
const ID1 = d.i1.id, ID2 = d.i2.id;

const wait = async (ms = 500) => { await pc(() => window.partcraft.asmBuilt()); await page.waitForTimeout(ms); };
const openAsm = async (text, name, n = 2) => {
  await pc(([t, f]) => window.partcraft.openText(t, f), [text, name + '.partcraft-asm.json']);
  await page.waitForFunction((n) => window.partcraft.asm && window.partcraft.asmPlace?.world.size === n && window.partcraft.asm.instances.every((i) => window.partcraft.asmBuilds.get(i.part)?.mesh), n, { timeout: 60000 });
  await wait(600);
  if (await page.locator('dialog[open]').count()) { await page.locator('dialog[open] button').last().click(); await wait(900); }
};
const joint = () => pc(() => JSON.parse(JSON.stringify(window.partcraft.asm.joints[0] || null)));
const world = (id) => pc((i) => Array.from(window.partcraft.asmPlace.world.get(i)), id);
// points in part coordinates: the base's top face y = 10, the lid's bottom face y = 0 (a Top sketch: u is x, v is −z)
const mid1 = [30, 10, -20], mid2 = [15, 0, -15], centre2 = [15, 10, -15];
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const measure = async () => {
  const w1 = await world(ID1), w2 = await world(ID2);
  const top = V.applyMat(w1, mid1), bot = V.applyMat(w2, mid2), c = V.applyMat(w2, centre2);
  const n2 = [w2[4], w2[5], w2[6]];   // the lid's up direction
  return { gap: V.applyMat(w2, mid2)[1] - 10, up: n2[1], top, bot, c, aside: [c[0] - top[0], c[2] - top[2]] };
};
/** Click the middle of a flat face: seen from the face's own side, close enough to stand in the 30 mm between the blocks. */
const clickFace = async (id, local, normal) => {
  const spot = await pc(([id, p, n]) => {
    const v = window.partcraft.view, W = window.partcraft.asmPlace.world.get(id), T = v.camera.position.constructor;
    const at = (q, k) => [0, 1, 2].map((r) => W[r] * q[0] + W[4 + r] * q[1] + W[8 + r] * q[2] + k * W[12 + r]);
    const w = at(p, 1), dir = at(n, 0);
    v.lookAlong(new T(-dir[0], -dir[1], -dir[2]).add(new T(0.05, 0, 0.08)).normalize());
    v.camera.position.set(w[0] + dir[0] * 22 - 1, w[1] + dir[1] * 22, w[2] + dir[2] * 22 - 2);
    v.camera.lookAt(new T(...w)); v.camera.updateMatrixWorld(true); v.render();
    const q = new T(...w).project(v.camera), r = v.canvas.getBoundingClientRect();
    return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height];
  }, [id, local, normal]);
  await page.mouse.click(...spot);
  await page.waitForTimeout(300);
};
const newJoint = async (kind) => {
  await page.click('.pc-tools [data-cmd="asm-joint"]');
  await page.selectOption('[data-props] [data-joint-pick-kind]', kind);
  await page.waitForSelector(`[data-props] [data-joint-flush-note="${kind}"]`);
};
const typeSel = () => page.locator('[data-props] label', { hasText: /^Type$/ }).first().locator('xpath=following-sibling::*[1]/descendant-or-self::select[1]');
const undo = async () => { await page.click('.pc-tools [data-cmd="undo"]'); await wait(700); };
const undoDepth = () => pc(() => window.partcraft.asmHist.undoStack.length);

try {
  await ctx.addInitScript(() => localStorage.setItem('cc-autofocus', 'off'));
  await h.open();
  await openAsm(start, 'Flush');
  console.log('== Flush from two clicks');
  const before = await measure();
  console.log('   before: gap', before.gap.toFixed(3), 'aside', before.aside.map((v) => v.toFixed(3)).join(), 'up', before.up.toFixed(4));
  const u0 = await undoDepth();
  await newJoint('flush');
  await shot('flush-0-pick');
  await clickFace(ID1, mid1, [0, 1, 0]);
  await clickFace(ID2, mid2, [0, -1, 0]);
  await page.waitForFunction(() => window.partcraft.asm.joints.length === 1, null, { timeout: 20000 }).catch(async () => console.log('   status: ' + await h.statusText()));
  await wait(700);
  let j = await joint();
  let m = await measure();
  ok(j?.type === 'planar' && !j.level && !j.a.center, 'a planar joint was made: ' + j?.name);
  ok(near(m.gap, 0, 1e-6) && near(m.up, 1, 1e-9), `the faces touch (distance ${m.gap.toExponential(1)}) and the lid stands square`);
  ok(near(m.aside[0], before.aside[0], 1e-6) && near(m.aside[1], before.aside[1], 1e-6), `no sideways shift: centre aside ${m.aside.map((v) => v.toFixed(4)).join()} (was ${before.aside.map((v) => v.toFixed(4)).join()})`);
  ok((await undoDepth()) === u0 + 1, 'one undo step');
  await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(600);
  await shot('flush-1-made');

  console.log('== drag on the face');
  await page.click(`[data-inst="${ID2}"]`); await wait();
  const from = await pc((id) => { const v = window.partcraft.view, W = window.partcraft.asmPlace.world.get(id), r = v.canvas.getBoundingClientRect(); const w = [0, 1, 2].map((k) => W[k] * 15 + W[4 + k] * 20 + W[8 + k] * -15 + W[12 + k]); const q = new v.camera.position.constructor(...w).project(v.camera); return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height]; }, ID2);
  await page.mouse.move(...from); await page.mouse.down();
  for (let k = 1; k <= 8; k++) await page.mouse.move(from[0] + 8 * k, from[1]);
  await page.mouse.up(); await wait(900);
  const dragged = await measure();
  ok(V.len(V.sub(dragged.c, m.c)) > 2 && near(dragged.gap, 0, 1e-6), `the lid slides on the face (moved ${V.len(V.sub(dragged.c, m.c)).toFixed(2)} mm, still touching)`);

  console.log('== Center the faces');
  await page.click(`[data-joint="${j.id}"]`); await page.waitForSelector('[data-props] [data-joint-center]');
  ok(/turn but not slide/.test(await page.textContent('[data-joint-center-note]')), 'the card says what the tick does');
  const u1 = await undoDepth();
  await page.click('[data-props] [data-joint-center] input, [data-props] [data-joint-center]'); await wait(900);
  m = await measure(); j = await joint();
  ok(j.a.center && j.b.center && V.len(V.sub(m.top, m.bot)) < 1e-4, `the face middles coincide (${m.bot.map((v) => v.toFixed(4)).join()})`);
  ok((await undoDepth()) === u1 + 1 && (await page.locator('[data-props] [data-joint-value="dx"]').count()) === 0, 'one undo step; no X or Y while centred');
  await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(600);
  await shot('flush-2-centred');
  await undo();
  ok(!(await joint()).a.center, 'Undo takes the centring off');
  await page.click('.pc-tools [data-cmd="redo"]'); await wait(900);
  ok((await joint()).a.center === true, 'Redo puts it back');

  console.log('== the first block\'s sketch is edited: the top face grows to one side');
  const file = await pc(() => window.partcraft.A.toJSON(window.partcraft.asm));
  const wide = JSON.parse(file);
  const sk = Object.values(wide.parts).find((p) => p.part.name === 'Base').part.features.find((f) => f.id === one.sk).sketch;
  sk.constraints.find((c) => c.id === one.dw).value = 90;
  await openAsm(JSON.stringify(wide), 'Flush-wide');
  const w1 = await world(ID1), w2 = await world(ID2);
  const newMid = V.applyMat(w1, [45, 10, -20]), bot = V.applyMat(w2, mid2);
  ok(V.len(V.sub(newMid, bot)) < 1e-4, `the lid moved to the new middle: ${bot.map((v) => v.toFixed(3)).join()} (was 30, 10, -20)`);
  ok(wide.version === 40, 'a file with a centred joint is version ' + wide.version);

  console.log('== untick: stays');
  await page.click(`[data-joint="${j.id}"]`); await page.waitForSelector('[data-props] [data-joint-center]');
  await page.click('[data-props] [data-joint-center] input, [data-props] [data-joint-center]'); await wait(900);
  const w3 = await world(ID2);
  j = await joint();
  ok(!j.a.center && !j.b.center && V.len(V.sub(V.applyMat(w3, mid2), bot)) < 1e-5, `unticked: the lid stays (dx ${j.dx}, dy ${j.dy})`);
  await undo();
  ok((await joint()).a.center === true, 'back to centred');

  console.log('== Faces level on the card');
  await page.click(`[data-joint="${j.id}"]`); await page.waitForSelector('[data-props] [data-joint-center]');
  await typeSel().selectOption('level'); await wait(900);
  j = await joint();
  const l1 = await world(ID1), l2 = await world(ID2);
  ok(j.level === true && near(l2[5], -1, 1e-9) && near(V.applyMat(l2, mid2)[1], V.applyMat(l1, mid1)[1], 1e-6), `Faces level: the two faces point the same way on one plane (y ${V.applyMat(l2, mid2)[1].toFixed(4)})`);
  await shot('flush-3-level');
  await undo();
  ok(!(await joint()).level, 'Undo: one step back to Flush');

  console.log('== Code view');
  const placed = [await world(ID1), await world(ID2)];
  await page.click('.pc-tools [data-cmd="code-view"]'); await wait();
  const TA = '[data-asm-code-panel] textarea';
  const txt = await page.inputValue(TA);
  console.log(txt);
  ok(/^joint planar .* center to .* center /m.test(txt), 'the text shows the flush joint and center');
  const bare = JSON.parse(await pc(() => window.partcraft.A.toJSON(window.partcraft.asm)));
  bare.joints = []; bare.instances[1].place = [...tilt];
  await page.click('[data-asm-code-panel] [data-code-close]');
  await openAsm(JSON.stringify(bare), 'Flush-new');
  await page.click('.pc-tools [data-cmd="code-view"]'); await wait();
  await page.fill(TA, txt); await page.waitForTimeout(1600); await wait(1200);
  const again = await world(ID2);
  ok((await pc(() => window.partcraft.asm.joints.length)) === 1 && again.every((v, i) => near(v, placed[1][i], 1e-4)), 'pasted into a new assembly of the same parts: the same places (' + (await page.textContent('[data-asm-code-panel] [data-code-note]')).trim().slice(0, 80) + ')');
  await shot('flush-4-code');
  await page.click('[data-asm-code-panel] [data-code-close]');

  console.log('== assistant tool');
  await openAsm(start, 'Flush-tool');
  await pc(() => window.partcraft.control.configure({ enabled: true, groups: ['read', 'edit'] }));
  const call = (name, args = {}) => pc(async ([name, args]) => {
    const r = await window.partcraft.control.handle({ jsonrpc: '2.0', id: Math.floor(performance.now() * 1000), method: 'tools/call', params: { name, arguments: args } }, 'mw1592', { name: 'Helper', version: '1' });
    if (r.error) return { isError: true, text: r.error.message };
    return { isError: !!r.result.isError, text: r.result.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n'), data: r.result.structuredContent };
  }, [name, args]);
  const names = await pc(() => window.partcraft.asm.instances.map((i) => i.name));
  const u2 = await undoDepth();
  const made = await call('assembly_joint', { a: { part: names[0], face: one.ex + '.end' }, b: { part: names[1], face: two.ex + '.start' }, center: true });
  await wait(900);
  m = await measure();
  ok(!made.isError && V.len(V.sub(m.top, m.bot)) < 1e-4 && (await undoDepth()) === u2 + 1, 'assembly_joint makes the flush, centred joint in one undo step ' + made.text.slice(0, 200));
  const desc = await call('assembly_describe');
  ok(desc.data.joints[0].centered === true && desc.data.joints[0].type === 'planar', 'assembly_describe shows it');
  const wrong = await call('assembly_joint', { a: { part: names[0], face: 'f9.end' }, b: { part: names[1], face: two.ex + '.start' } });
  ok(wrong.isError && /no flat face/.test(wrong.text), 'an unknown face is refused: ' + wrong.text.slice(0, 100));

  console.log('== save and reopen, older file');
  const dl = page.waitForEvent('download');
  await pc(() => document.activeElement?.blur());
  await page.keyboard.press('Control+s');
  const got = await dl; const f = path.join(h.OUT, got.suggestedFilename()); await got.saveAs(f);
  const saved = JSON.parse(fs.readFileSync(f, 'utf8'));
  const was = await world(ID2);
  await openAsm(fs.readFileSync(f, 'utf8'), 'Flush-saved');
  ok(saved.version === 40 && (await world(ID2)).every((v, i) => near(v, was[i], 1e-6)), 'Ctrl+S: version 40; reopened in the same place');
  const old = make();
  A.addJoint(old.asm, 'planar', { inst: old.i1.id, plane: { kind: 'face', feature: one.ex, face: 'end' } }, { inst: old.i2.id, plane: { kind: 'face', feature: two.ex, face: 'start' } }, { dx: 3, dy: -4, angle: 25 });
  const oldText = A.toJSON(old.asm);
  await openAsm(oldText, 'Flush-old');
  const want = A.jointMotion(old.asm.joints[0]);
  j = await joint(); const o = await world(ID2);
  ok(JSON.parse(oldText).version === 3 && j.dx === 3 && j.dy === -4 && j.angle === 25 && !j.level && !j.a.center && near(o[13], 10, 1e-6) && want.length === 16, 'a file saved before (version 3, planar) opens unchanged');
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ': ' + h.problems.join(' | ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();

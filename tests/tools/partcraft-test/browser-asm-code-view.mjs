#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-asm-code-view.mjs — MW.1425 in /lab/partcraft: the Code view of an assembly. Three parts with a revolute and a slider
 * joint: the lines; a part dragged with the mouse changes and marks its line; a joint made with the mouse appears; a typed angle
 * turns the part and one Undo puts both back; a broken limit and an unknown part name are underlined and nothing changes; a
 * comment survives a mouse move; selection both ways; save and reopen; a pattern and a motion study survive a text edit; a part
 * still shows its script.
 * MW.1505 (fixtures/mw1505-sets): patterns, a mirrored copy, a hole set and sub-assembly blocks as text, both ways.
 *   tools/gpu-remote/run.sh --session mw1425 --lab -- tools/partcraft-test/browser-asm-code-view.mjs
 */
import { startHarness, cliArgs } from './browser-harness.mjs';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { state, out } = cliArgs();
const DEV = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/partcraft/dev');
const load = (f) => import(pathToFileURL(path.join(DEV, f)).href);
const I = await load('i18n.js');
I.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + '/lang/en.json', 'utf8')) });
const A = await load('assembly.js'), V = await load('vec.js'), PAT = await load('asm-pattern.js'), SC = await load('script.js');

const box = (name, w, d) => SC.scriptToPart(`pcscript 1
part "${name}"
sketch Base
  on top
  point p1 0, 0
  point p2 ${w}, 0
  point p3 ${w}, ${d}
  point p4 0, ${d}
  line l1 p1 p2
  line l2 p2 p3
  line l3 p3 p4
  line l4 p4 p1
extrude Extrude1
  sketch Base
  depth 10
`).part;
const face = (asm, inst, f) => ({ inst: inst.id, plane: { kind: 'face', feature: asm.parts[inst.part].part.features.find((x) => x.type === 'extrude').id, face: f } });
const make = () => {
  const asm = A.newAssembly('Code demo');
  const base = A.insertPart(asm, box('Base plate', 80, 60));
  const arm = A.insertPart(asm, box('Arm', 30, 20));
  const car = A.insertPart(asm, box('Carriage', 25, 25));
  base.name = 'Plate'; arm.name = 'Arm'; car.name = 'Car';
  const r = A.addJoint(asm, 'revolute', face(asm, base, 'end'), face(asm, arm, 'start'), { ox: 110 });
  r.limits = { min: -90, max: 90 };
  const s = A.addJoint(asm, 'slider', face(asm, base, 'end'), face(asm, car, 'start'), { offset: 20, ox: -70 });
  s.limits = { min: 0, max: 80 };
  return { asm, base, arm, car, r, s };
};

const h = await startHarness({ state, out, exact: false, width: 2200, height: 1100 });   // wide, so the docked panel never covers the parts
const { page, ctx, ok, pc, shot } = h;
const PANEL = '[data-asm-code-panel]', TA = PANEL + ' textarea';
const wait = async (ms = 500) => { await pc(() => window.partcraft.asmBuilt()); await page.waitForTimeout(ms); };
const text = () => page.inputValue(TA);
const note = () => page.textContent(PANEL + ' [data-code-note]');
const lineOf = async (re) => (await text()).split('\n').find((l) => re.test(l)) || '';
const marked = (cls) => pc((c) => [...document.querySelectorAll('[data-asm-code-panel] .cs-line.' + c)].map((x) => x.textContent), cls);
const state_ = () => pc(() => JSON.parse(JSON.stringify(window.partcraft.asm)));
const world = (id) => pc((i) => Array.from(window.partcraft.asmPlace.world.get(i)), id);
/** Type over `find` on the line that matches `on`. */
const retype = async (on, find, put) => {
  await page.click(TA);
  await pc(([sel, on, find]) => { const ta = document.querySelector(sel); const a = ta.value.indexOf(on), i = ta.value.indexOf(find, a); ta.setSelectionRange(i, i + find.length); }, [TA, on, find]);
  await page.keyboard.type(put);
};
const caretOn = async (on) => { await page.focus(TA); await pc(([sel, on]) => { const ta = document.querySelector(sel); const i = ta.value.indexOf(on); ta.setSelectionRange(i, i); }, [TA, on]); await page.keyboard.press('End'); await page.waitForTimeout(300); };
const toPage = (w) => pc((w) => { const v = window.partcraft.view, r = v.canvas.getBoundingClientRect(), p = new v.camera.position.constructor(...w).project(v.camera); return [r.left + (p.x + 1) / 2 * r.width, r.top + (1 - p.y) / 2 * r.height]; }, w);
/** A point of an instance's top face on screen (a sketch on Top: u is x, v is −z, the extrude goes up y). */
const topOf = async (id, u, v, h = 10) => toPage(V.applyMat(await world(id), [u, h, -v]));
const undo = async () => { await page.click('.pc-tools [data-cmd="undo"]'); await wait(); };

try {
  await ctx.addInitScript(() => { localStorage.setItem('cc-autofocus', 'off'); });
  await h.open();
  const d = make();
  await pc((t) => window.partcraft.openText(t, 'Code.partcraft-asm.json'), A.toJSON(d.asm));
  await wait();
  await page.click('.pc-tools [data-cmd="code-view"]'); await wait();
  await page.selectOption(PANEL + ' [data-code-dock]', 'right'); await wait();
  let t0 = await text();
  console.log(t0);
  ok(t0.split('\n').filter((l) => l.startsWith('part ')).length === 3 && t0.split('\n').filter((l) => l.startsWith('joint ')).length === 2 && !/matrix|\{/.test(t0), 'three part lines and two joint lines, no matrix');
  await shot('asmcode-1-open');

  console.log('== drag with the mouse');
  await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(600);
  const carBefore = await lineOf(/^part Car /);
  await page.click(`[data-inst="${d.car.id}"]`); await wait();   // the app drags a jointed part that is selected
  const from = await topOf(d.car.id, 12, 12);
  await page.mouse.move(...from); await page.mouse.down();
  for (let k = 1; k <= 12; k++) await page.mouse.move(from[0], from[1] - 6 * k);
  await page.mouse.up(); await wait(900);
  const carAfter = await lineOf(/^part Car /);
  ok(carAfter && carAfter !== carBefore, 'dragging the carriage changed its line: ' + carBefore + ' → ' + carAfter);
  ok((await marked('is-new')).some((l) => /^(part Car|joint slider)/.test(l)), 'the changed lines are marked: ' + (await marked('is-new')).join(' | '));
  await shot('asmcode-2-dragged');

  console.log('== comment above a joint line, then a mouse move');
  await page.click(TA);
  await pc((sel) => { const ta = document.querySelector(sel); const i = ta.value.indexOf('joint revolute'); ta.setSelectionRange(i, i); }, TA);
  await page.keyboard.type('# the hinge of the arm'); await page.keyboard.press('Enter');
  await page.waitForTimeout(1600); await wait();
  ok((await state_()).codeNotes && /# the hinge/.test(await text()), 'the comment is kept in the assembly');

  console.log('== a typed angle, one Undo');
  const armWorld = await world(d.arm.id), angle0 = (await state_()).joints[0].angle;
  await retype('joint revolute', `angle ${angle0}deg`, 'angle 45deg');
  await page.waitForTimeout(1600); await wait();
  ok((await state_()).joints[0].angle === 45 && JSON.stringify(await world(d.arm.id)) !== JSON.stringify(armWorld), 'the typed angle turned the arm: ' + await note());
  await shot('asmcode-3-angle');
  await page.locator(TA).blur(); await undo();
  ok((await state_()).joints[0].angle === angle0 && /angle 0deg/.test(await lineOf(/^joint revolute/)) && JSON.stringify(await world(d.arm.id)) === JSON.stringify(armWorld), 'one Undo put text and assembly back');
  ok(/# the hinge of the arm\njoint revolute/.test(await text()), 'the comment is still above the joint');

  console.log('== refused edits');
  const before = JSON.stringify(await state_());
  await retype('joint revolute', 'limit angle -90deg 90deg', 'limit angle 10deg 90deg');
  await page.waitForTimeout(1600); await wait();
  ok(JSON.stringify(await state_()) === before && /outside its limit/.test(await note()), 'a limit the value breaks: refused, ' + await note());
  ok(await page.locator(PANEL + ' .cs-diags li, ' + PANEL + ' .cs-diag').count() > 0, 'and underlined');
  await shot('asmcode-4-limit');
  await page.click(PANEL + ' [data-code-close]'); await page.click('.pc-tools [data-cmd="code-view"]'); await wait();
  await retype('joint slider', 'from Plate on', 'from Nobody on');
  await page.waitForTimeout(1600); await wait();
  ok(JSON.stringify(await state_()) === before && /no placed part named/.test(await note()), 'an unknown part name: refused, ' + await note());
  await page.click(PANEL + ' [data-code-close]'); await page.click('.pc-tools [data-cmd="code-view"]'); await wait();

  console.log('== selection both ways');
  await caretOn('joint slider');
  ok(await pc(() => window.partcraft.asmSel?.kind) === 'joint' && await pc(() => window.partcraft.asmSel?.id) === d.s.id, 'the caret on a joint line selects the joint');
  ok(await pc((id) => [...document.querySelectorAll(`[data-joint="${id}"]`)].some((x) => x.getAttribute('aria-selected') === 'true' || /is-sel|active|is-on/.test(x.className + ' ' + x.closest('li')?.className)), d.s.id), 'and it is selected in the tree');
  await page.locator(TA).blur(); await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(600);
  await page.mouse.click(...await topOf(d.base.id, 60, 45)); await page.waitForTimeout(500);
  ok((await marked('is-sel')).some((l) => /^part Plate /.test(l)), 'a part picked in the view has its line marked: ' + (await marked('is-sel')).join('|'));
  await shot('asmcode-5-selected');

  console.log('== a joint made with the mouse');
  const fourth = (await lineOf(/^part Arm /)).replace('part Arm ', 'part Arm2 ').replace(/ at [^a-z]*(turn [^a-z]*)?/, ' at 10, 110, 0 ').replace(/ joined/, '');
  await page.click(TA); await page.keyboard.press('Control+End'); await page.keyboard.type(fourth.trimEnd() + '\n');
  await page.waitForTimeout(1600); await wait(900);
  const a4 = await state_();
  ok(a4.instances.length === 4, 'a typed line added another copy of the arm: ' + await note());
  await page.locator(TA).blur(); await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(700);
  await page.click('.pc-tools [data-cmd="asm-joint"]');
  await page.waitForTimeout(900);
  await page.mouse.click(...await topOf(d.base.id, 40, 45)); await page.waitForTimeout(400);
  await page.mouse.click(...await topOf(a4.instances[3].id, 15, 10)); await wait(900);
  const lines = (await text()).split('\n').filter((l) => l.startsWith('joint '));
  ok((await state_()).joints.length === 3 && lines.length === 3, 'the joint made with the mouse appears as a line: ' + lines.at(-1));
  await shot('asmcode-6-joint');

  console.log('== save and reopen');
  await page.waitForTimeout(400);
  const saved = await pc(() => window.partcraft.asmText()), shownText = await text();
  await pc((t) => window.partcraft.openText(t, 'Code2.partcraft-asm.json'), saved);
  await wait(900);
  if (await page.locator('dialog[open]').count()) { await page.locator('dialog[open] button').last().click(); await wait(900); }
  if (!(await page.isVisible(PANEL))) { await page.click('.pc-tools [data-cmd="code-view"]'); await wait(); }
  ok(await text() === shownText, 'the reopened file shows the same text');

  console.log('== a pattern and a motion study');
  const p = make();
  const pin = A.insertPart(p.asm, box('Pin', 10, 10)); pin.name = 'Pin'; pin.place = V.translation([0, -60, 0]);
  PAT.addPattern(p.asm, pin.id, { kind: 'linear', count: 3, spacing: 20, dir: [1, 0, 0] });
  p.asm.motion = { joint: p.r.id, key: 'angle', from: 0, to: 60, duration: 2, steps: 24, law: 'linear', clearance: true, limit: null, tracks: [] };
  await pc((t) => window.partcraft.openText(t, 'Pattern.partcraft-asm.json'), A.toJSON(p.asm));
  await wait(900);
  if (await page.locator('dialog[open]').count()) { await page.locator('dialog[open] button').last().click(); await wait(900); }
  if (!(await page.isVisible(PANEL))) { await page.click('.pc-tools [data-cmd="code-view"]'); await wait(); }
  const keep = await pc(() => JSON.stringify([window.partcraft.asm.patterns, window.partcraft.asm.motion]));
  ok((await text()).split('\n').filter((l) => l.startsWith('part ')).length === 4, 'pattern copies are not written');
  await retype('joint revolute', 'angle 0deg', 'angle 30deg');
  await page.waitForTimeout(1600); await wait(900);
  const after = await state_();
  ok(after.joints[0].angle === 30 && after.instances.length === 6 && await pc(() => JSON.stringify([window.partcraft.asm.patterns, window.partcraft.asm.motion])) === keep, 'the edit applied; pattern copies and motion study are as before');
  await page.locator(TA).blur();
  await page.click('.pc-tools [data-cmd="asm-motion"]'); await page.waitForTimeout(800);
  ok(await page.locator('[data-motion-panel], [data-motion], .pc-motion').count() > 0, 'the motion study opens');
  await shot('asmcode-7-motion');
  await page.click('.pc-tools [data-cmd="asm-motion"]'); await page.waitForTimeout(400);

  console.log('== MW.1505: patterns, mirrored copies, hole sets and sub-assemblies');
  const sets = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures/mw1505-sets.partcraft-asm.json'), 'utf8');
  const openAsm = async (json, name) => {
    await pc(([t, n]) => window.partcraft.openText(t, n), [json, name]);
    await wait(1200);
    if (await page.locator('dialog[open]').count()) { await page.locator('dialog[open] button').last().click(); await wait(900); }
    if (!(await page.isVisible(PANEL))) { await page.click('.pc-tools [data-cmd="code-view"]'); await wait(); }
  };
  const settle = async () => { await page.waitForTimeout(1600); await wait(1200); };
  /** The whole text, changed by `fn`, typed in at once. */
  const rewrite = async (fn) => { const next = fn(await text()); await page.fill(TA, next); await settle(); };
  const count = (s, re) => s.instances.filter((i) => re.test(i.name)).length;
  await openAsm(sets, 'Sets.partcraft-asm.json');
  const s0 = await text();
  console.log(s0);
  ok(/^pattern linear Row1 of Bolt count 4 step 25mm along x$/m.test(s0) && /^mirror .* of Arm across Plate on Extrude1 start mode opposite$/m.test(s0) && /^holes H1 on Plate from /m.test(s0)
    && /^sub Gearbox<1> of "gearbox\.partcraft-asm\.json"$/m.test(s0) && /^sub Spare\nend sub$/m.test(s0) && !/Bolt #/.test(s0), 'the text shows the pattern, the mirrored copy, the hole set, the linked and the empty sub-assembly');
  await shot('asmcode-8-sets');
  const st0 = await state_();
  ok(count(st0, /^Bolt/) === 4 && st0.holeSets.length === 1, 'four bolts and the hole set');
  await rewrite((x) => x.replace('count 4 step', 'count 6 step'));
  ok(count(await state_(), /^Bolt/) === 6, 'count 6 typed: two more bolts; ' + await note());
  await shot('asmcode-9-count6');
  await page.locator(TA).blur(); await undo(); await page.waitForTimeout(600);
  ok(count(await state_(), /^Bolt/) === 4 && await text() === s0, 'one Undo removes them, and the text is as it was');
  const before2 = JSON.stringify(await state_());
  const copy = (await state_()).instances.find((i) => i.pat).name;
  await rewrite((x) => x + 'joint revolute Bad from Plate on Extrude1 end to ' + JSON.stringify(copy) + ' on Extrude1 start\n');
  ok(JSON.stringify(await state_()) === before2 && /Row1/.test(await note()), 'a joint onto a patterned bolt is refused and names the pattern: ' + await note());
  await shot('asmcode-10-copyjoint');
  await rewrite(() => s0);
  await rewrite((x) => x.replace(/^mirror .*\n/m, ''));
  const st1 = await state_();
  ok(!st1.mirrors && st1.instances.length === st0.instances.length - 1, 'the deleted mirror line takes the copy away: ' + await note());
  await page.locator(TA).blur(); await page.waitForTimeout(300);
  await rewrite((x) => { const l = x.split('\n').find((y) => y.startsWith('part Arm ')); return x.replace(l + '\n', '').replace('sub Spare\n', 'sub Spare\n  ' + l + '\n'); });
  const st2 = await state_();
  const spare = st2.subs?.find((g) => g.name === 'Spare');
  ok(!!spare && st2.instances.some((i) => i.sub === spare.id && /Arm$/.test(i.name)), 'the arm line moved into the empty block: the arm is in Spare; ' + await note());
  ok(await pc(() => /Spare \/ Arm/.test(document.body.innerText)), 'and the tree shows it there');
  await shot('asmcode-11-moved');
  await page.locator(TA).blur(); await page.waitForTimeout(400);
  await rewrite((x) => x.replace('sub Spare\n', 'sub Holder\n'));
  const st3 = await state_();
  ok(st3.subs.some((g) => g.name === 'Holder') && st3.instances.some((i) => i.name === 'Holder / Arm') && /part "Holder \/ Arm"/.test(await text()), 'the block renamed, its part with it: ' + await note());
  await page.locator(TA).blur(); await page.waitForTimeout(400);
  console.log('== MW.1505: a circular pattern made with the mouse, a comment above the pattern line');
  await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(600);
  const pinId = st3.instances.find((i) => i.name === 'Pin').id;
  await page.click(`[data-inst="${pinId}"]`); await wait(600);
  await page.click('[data-pattern-circular]'); await settle();
  ok(/^pattern circular .* of Pin count 6 about .* angle 360deg$/m.test(await text()), 'its line appears: ' + await lineOf(/^pattern circular/));
  await shot('asmcode-12-circular');
  await rewrite((x) => x.replace(/^pattern linear/m, '# the row of bolts\npattern linear'));
  const saved2 = await pc(() => window.partcraft.asmText()), shown2 = await text();
  await openAsm(saved2, 'Sets2.partcraft-asm.json');
  ok(/# the row of bolts\npattern linear Row1/.test(await text()) && await text() === shown2, 'the comment above the pattern line is there after save and reopen, and the text is the same');
  const again = await state_();
  await rewrite((x) => x + '\n');
  ok(JSON.stringify(await state_()) === JSON.stringify(again), 'applying the text unchanged changes nothing');
  await shot('asmcode-13-reopened');

  console.log('== a part still shows its script');
  await h.open();
  await page.click('[data-hint-sample]').catch(() => {}); await page.waitForTimeout(1500);
  await page.click('.pc-tools [data-cmd="code-view"]'); await page.waitForTimeout(800);
  ok(await page.isVisible('[data-code-panel]') && /^pcscript 1/.test(await page.inputValue('[data-code-panel] textarea')), 'a part shows the part script');
  ok(!h.problems.length, 'no console errors: ' + h.problems.join(' | '));
} catch (e) { await h.failed(e); }
await h.finish();

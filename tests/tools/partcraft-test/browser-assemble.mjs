#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-assemble.mjs — 0.16 MW.1588 on the page (https://getcadcraft.com/lab/partcraft, headless Chromium): Assemble, the build
 * order step by step, its changes, Save as PDF, Make instructions.
 *   PC_EXACT=0 node tools/partcraft-test/browser-assemble.mjs [--state <file>] [--out <dir>]
 * On a loaded server the whole run takes over five minutes; PC_SHORT=1 runs (a), (f), (h) and PC_ONLY_H=1 runs (h).
 * PC_HOW=1 runs only the MW.1635 check: how each step goes together.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';
import { makeOrderKit } from './test-asm-order.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const kit = await makeOrderKit(null);   // only part files are made here; the page builds them
const { A, prism, table, at, end } = kit;

const t = table();
const asm = t.asm;
{
  const g = 'g' + asm.seq++;
  const b = A.insertPart(asm, prism('bracket', 20, 20, 4)), k = A.insertPart(asm, prism('knob', 8, 8, 8));
  A.addJoint(asm, 'rigid', end(t.base.id, [0, 10, 0], true), end(b.id, [0, 0, 0], false));
  A.addJoint(asm, 'rigid', end(b.id, [0, 4, 0], true), end(k.id, [0, 0, 0], false));
  b.sub = g; k.sub = g;
  asm.subs = [{ id: g, name: 'Handle', root: b.id, ties: {} }];
  asm.instances.find((i) => i.id === t.post2.id).hidden = true;   // hidden by the person: must still be hidden after Assemble
}

const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { page, ctx, ok, pc, shot } = h;

const wait = async () => { await pc(() => window.partcraft.asmBuilt()); await page.waitForTimeout(400); };
const texts = () => page.$$eval('[data-order-list] > li > div:first-child', (l) => l.map((x) => x.textContent));
const count = async () => (await page.textContent('[data-order-count]')).trim();
const drawn = () => pc(() => Object.fromEntries(window.partcraft.view.instances.map((i) => [i.id, { color: i.color, y: i.matrix?.elements ? i.matrix.elements[13] : i.matrix?.[13] ?? null }])));
const settle = () => page.waitForTimeout(2200);
// drag a step's text onto another step's text; the rows are brought into view first
const drag = async (from, to) => {
  await page.locator(`[data-order-step="${to}"]`).scrollIntoViewIfNeeded();
  await page.dragAndDrop(`[data-order-go="${from}"]`, `[data-order-go="${to}"]`);
};
const snapshot = () => pc(() => JSON.stringify(window.partcraft.asm.instances.map((i) => [i.id, i.place, !!i.hidden])));
const pdfText = (file) => {
  const b = fs.readFileSync(file), s = b.toString('latin1');
  let out = '';
  const re = /<< \/Length (\d+) \/Filter \/FlateDecode >>\nstream\n/g;
  for (let m; (m = re.exec(s));) out += zlib.inflateSync(b.subarray(m.index + m[0].length, m.index + m[0].length + Number(m[1]))).toString('latin1');
  return { pages: Number(/\/Type \/Pages \/Kids \[[^\]]*\] \/Count (\d+)/.exec(s)?.[1]), text: out };
};
const download = async (click, name) => {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), click()]);
  const f = path.join(h.OUT, name || dl.suggestedFilename());
  await dl.saveAs(f);
  return f;
};

/** 0.16 MW.1635 (PC_HOW=1): a box with a snap lid, a plate held by four screws into inserts and a threaded cap; each step says how it goes together. */
async function howRun() {
  const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
  const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
  const M = await Module(); M.setup();
  const { K, P, SP } = await makeOrderKit(M);
  const S = await import(DEV + 'sketch.js');
  const holes = [[-30, -5], [-30, 5], [30, -5], [30, 5]];
  const asm = A.newAssembly('Case');
  const block = prism('block', 100, 30, 10);
  const sk = S.newSketch(); for (const [x, y] of holes) S.addPoint(sk, x, y);
  const s1 = P.addFeature(block, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
  P.addFeature(block, 'hole', { sketch: s1.id, reverse: true, through: false, depth: 6, kind: 'insert', screw: 'M3', size: 'M3', d: 4.2 });
  const base = A.insertPart(asm, block);
  const plate = A.insertPart(asm, prism('plate', 70, 30, 5, holes.map(([x, y]) => [x, y, 1.7])));
  A.addJoint(asm, 'rigid', end(base.id, [0, 10, 0], true), end(plate.id, [0, 0, 0], false));
  let spid = null;
  for (const [x, z] of holes) { const sc = A.insertPart(asm, spid ? null : SP.makeTemplate('iso4017', 'M3'), { pid: spid, place: kit.V.translation([x, 15, z]) }); spid = sc.part; }
  const cyl = (name, r, h, bore = 0) => {
    const part = P.newPart(name); const k = S.newSketch(); S.addCircle(k, [0, 0], r); if (bore) S.addCircle(k, [0, 0], bore);
    const f = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: k }); P.addFeature(part, 'extrude', { sketch: f.id, depth: h });
    const face = K.regenerate(part, M).faces.find((q) => q.type === 'cylinder' && Math.abs(q.r - (bore || r)) < 1e-3).name;
    P.addFeature(part, 'thread', { faces: [{ name: face }] });
    return part;
  };
  const neck = A.insertPart(asm, cyl('neck', 4, 10)), cap = A.insertPart(asm, cyl('cap', 8, 8, 3.4));
  A.addJoint(asm, 'rigid', end(base.id, [45, 10, 0], true), end(neck.id, [0, 0, 0], false));
  A.addJoint(asm, 'rigid', end(neck.id, [0, 2, 0], true), end(cap.id, [0, 0, 0], false));
  const boxPart = P.newPart('box'); P.addFeature(boxPart, 'boxlid', { mode: 'sizes', length: 40, width: 30, height: 20, style: 'snap' });
  const box = A.insertPart(asm, boxPart), lid = A.insertPart(asm, prism('lid', 40, 30, 3));
  A.addJoint(asm, 'rigid', end(base.id, [0, 0, -60], false), end(box.id, [0, 0, 0], false));
  A.addJoint(asm, 'rigid', end(box.id, [0, 20, 0], true), end(lid.id, [0, 0, 0], false));

  const hows = () => page.$$eval('[data-order-list] > li', (l) => l.map((x) => [x.querySelector('div').textContent, x.querySelector('[data-order-how]')?.textContent || '']));
  const open = async (json, name) => { await pc(([s, n]) => window.partcraft.openText(s, n), [json, name]); await wait(); await page.click('[data-order-start]'); await settle(); };
  await open(A.toJSON(asm), 'Case.partcraft-asm.json');
  const list = await hows();
  console.log('  ' + JSON.stringify(list));
  const line = (label) => list.find(([t]) => new RegExp('^\\d+\\. ' + label).test(t))?.[1] || '';
  const SCREWS_LINE = /^Press the heat-set inserts into their holes first, then fix it with 4 screws into the inserts\.$/;
  ok(SCREWS_LINE.test(line('plate, with 4')), 'the screw step: ' + line('plate, with 4'));
  const tools = await page.$$eval('[data-order-tools]', (l) => l.map((x) => x.textContent));
  ok(tools.join() === 'Tools: 8 mm wrench', 'the screw step names the tool: ' + tools.join());
  ok(line('lid') === 'Push the lid on until it clicks.', 'the snap lid step: ' + line('lid'));
  ok(/^Screw it on: turn it until it is tight\.$/.test(line('cap')), 'the threaded cap step: ' + line('cap'));
  ok(line('block') === 'Start with this piece.', 'the first step: ' + line('block'));
  await shot('mw1635-1-view');

  const tool = await pc(async () => {
    const MT = await import('/assets/apps/partcraft/dev/motion-tools.js'), PC = window.partcraft;
    const d = MT.MOTION_TOOL_DEFS.find((x) => x.name === 'assembly_order');
    return d.exec({ asm: async () => PC.asm, builds: () => PC.asmBuilds, manifold: () => null }, {});
  }).catch((e) => ({ error: e.message }));
  if (tool.error) console.log('  (tool in the page not run: ' + tool.error + ')');
  else ok(tool.steps.some((x) => SCREWS_LINE.test(x.how) && x.tools.join() === '8 mm wrench'), 'assembly_order reads the same line and tool');

  const pdf = pdfText(await download(() => page.click('[data-order-pdf]'), 'mw1635-order.pdf'));
  ok(['Push the lid on until it clicks.', 'Screw it on: turn it', 'heat-set inserts', '8 mm wrench'].every((x) => pdf.text.includes(x)), 'the PDF read back has the three lines and the wrench (' + pdf.pages + ' pages)');
  await page.click('[data-order-make]');
  await page.waitForFunction(() => window.partcraft.workspace === 'illustrate' && window.partcraft.WS.getWorkspace('illustrate')._state.doc, null, { timeout: 30000 });
  await page.waitForTimeout(800);
  const htmlFile = await download(() => page.click('[data-il-ins-html], [data-il-ins-html="1"]'), 'mw1635-instructions.html');
  const html = fs.readFileSync(htmlFile, 'utf8');
  ok(['Push the lid on until it clicks.', 'Screw it on: turn it until it is tight.', 'fix it with 4 screws into the inserts', '8 mm wrench'].every((x) => html.includes(x)), 'the web page has the same lines and the tool');
  await page.selectOption('[data-workspace]', 'design');
  await wait();

  console.log('\n== a chosen way, kept after reopening');
  await open(A.toJSON(asm), 'Case2.partcraft-asm.json');
  const k = (await hows()).findIndex(([t]) => /^\d+\. lid/.test(t));
  await page.click(`[data-order-go="${k}"]`); await settle();
  await page.selectOption('[data-order-how-pick]', 'glue'); await wait();
  ok((await hows())[k][1] === 'Glue it in place.', 'choosing Glue changes the line: ' + (await hows())[k][1]);
  await shot('mw1635-2-glue');
  const saved = await pc(() => window.partcraft.A.toJSON(window.partcraft.asm));
  ok(JSON.parse(saved).version === 42 && JSON.parse(saved).order.steps[k].how === 'glue', 'saved as version 42 with the choice');
  await open(saved, 'Case3.partcraft-asm.json');
  ok((await hows())[k][1] === 'Glue it in place.', 'still there after opening the saved file');
  await page.click(`[data-order-go="${k}"]`); await settle();
  ok((await page.inputValue('[data-order-how-pick]')) === 'glue', 'the step editor shows the choice');
  await page.selectOption('[data-order-how-pick]', ''); await wait();
  ok((await hows())[k][1] === 'Push the lid on until it clicks.', 'Worked out brings the line back');
}

try {
  page.on('response', (r) => { if (r.status() === 404) console.log('  (404 ' + r.url() + ')'); });
  await ctx.addInitScript(() => localStorage.setItem('cc-autofocus', 'off'));
  await h.open();
  await pc((s) => window.partcraft.openText(s, 'Table.partcraft-asm.json'), A.toJSON(asm));
  await wait();
  ok(await pc(() => window.partcraft.asm.instances.length) === 10, 'the test assembly opened with 10 parts');
  const before = await snapshot(), drawnBefore = Object.keys(await drawn()).sort().join();

  if (process.env.PC_HOW) await howRun();
  else {
  if (!process.env.PC_ONLY_H) {   // PC_ONLY_H=1: only the last check (a slow server)
  console.log('\n== (a) the steps');
  await page.click('[data-order-start]');
  await settle();
  const list = await texts();
  ok(list.length === 4 && /^1\. base$/.test(list[0]) && /^2\. Build sub-assembly Handle \(2 steps\)/.test(list[1]) && /^3\. 2 × post$/.test(list[2]) && /^4\. plate, with 4 × /.test(list[3]), 'base, the sub-assembly, 2 × post, plate with 4 screws: ' + JSON.stringify(list));
  ok((await count()) === '1 of 6', 'the count includes the sub-assembly’s own steps: ' + await count());
  ok(Object.keys(await drawn()).length === 1, 'step 1 draws the base alone (later steps hidden)');
  await shot('mw1588-1-start');

  if (!process.env.PC_SHORT) {   // PC_SHORT=1: skip the walk, the changes and the PDF (a slow server)
  console.log('\n== (b) walking through');
  const ids = { base: t.base.id, p1: t.post1.id, p2: t.post2.id, plate: t.plate.id, screws: t.fasteners.map((s) => s.id) };
  for (let k = 0; k < 4; k++) { await page.click('[data-order-btn="next"]'); await settle(); }
  let d = await drawn();
  ok((await count()) === '5 of 6' && d[ids.p1] && d[ids.p2] && !d[ids.plate], 'the posts step: both posts (also the one hidden by hand), no plate yet');
  await page.click('[data-order-btn="next"]');
  await page.waitForTimeout(120);
  const mid = await drawn();
  await shot('mw1588-2-plate-coming');
  await settle();
  d = await drawn();
  await shot('mw1588-3-plate-in');
  ok((await count()) === '6 of 6' && d[ids.plate] && ids.screws.every((i) => d[i]), 'the last step draws the plate and four screws');
  ok(mid[ids.plate].y > d[ids.plate].y + 1 && ids.screws.every((i) => mid[i].y > d[i].y + 1), `the plate comes down (${mid[ids.plate].y.toFixed(1)} → ${d[ids.plate].y.toFixed(1)}) and the screws go in`);
  ok(d[ids.plate].color !== d[ids.base].color && d[ids.screws[0]].color !== d[ids.plate].color, 'earlier pieces plain, this step bright, fasteners their own color');
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('ArrowLeft'); await settle();
  ok((await count()) === '5 of 6', 'the left arrow goes back');
  await page.keyboard.press('Space'); await settle();
  ok((await count()) === '5 of 6', 'Space plays the step');
  await page.click('[data-order-btn="first"]'); await settle();
  ok((await count()) === '1 of 6', 'first goes to step 1');

  console.log('\n== (c) changing the order');
  await drag(1, 2);
  await wait();
  const moved = await texts();
  ok(/^2\. 2 × post/.test(moved[1]) && /^3\. Build sub-assembly Handle/.test(moved[2]), 'the second step dragged below the third: ' + JSON.stringify(moved));
  await page.click('[data-order-btn="first"]'); await settle();
  await page.click('[data-order-btn="next"]'); await settle();
  d = await drawn();
  ok(d[ids.p1] && d[ids.p2] && Object.keys(d).length === 3, 'the walk follows: step 2 now puts on the posts');
  await page.fill('[data-order-title]', 'Legs'); await page.press('[data-order-title]', 'Tab'); await wait();
  await page.fill('[data-order-note]', 'Tighten by hand first'); await page.press('[data-order-note]', 'Tab'); await wait();
  const saved = await pc(() => window.partcraft.A.toJSON(window.partcraft.asm));
  ok(JSON.parse(saved).version === 39 && JSON.parse(saved).order.edited === true, 'the saved file keeps the order (version 39)');
  await pc((s) => window.partcraft.openText(s, 'Table2.partcraft-asm.json'), saved);
  await wait();
  await page.click('[data-order-start]').catch(() => {});
  await settle();
  const again = await texts();
  ok(/^2\. Legs/.test(again[1]) && /^3\. Build sub-assembly Handle/.test(again[2]), 'saved and opened again, the order and the title are kept: ' + JSON.stringify(again));
  await drag(3, 1); await wait();
  ok((await page.locator('[data-order-warn]').count()) === 1, 'the plate dragged before the posts: a quiet warning line');
  await page.click('[data-order-again]');
  await page.click('.pc-dialog [data-key="go"], dialog[open] [data-key="go"]');
  await wait(); await settle();
  const worked = await texts();
  ok(worked.join('|') === list.join('|') && !(await pc(() => window.partcraft.asm.order)), 'Work out again restores the worked-out order');

  console.log('\n== split, join, move a fastener');
  await page.click('[data-order-go="2"]'); await settle();
  await page.click('[data-order-split]'); await wait();
  ok((await texts()).length === 5, 'Split: one step per post');
  await page.click('[data-order-go="3"]'); await settle();
  await page.click('[data-order-join]'); await wait();
  ok((await texts()).length === 4 && /2 × post/.test((await texts())[2]), 'Join with the step above puts them together again');
  await page.click('[data-order-go="3"]'); await settle();
  await page.selectOption(`[data-order-fastener="${ids.screws[0]}"]`, '2'); await wait();
  const mv = await texts();
  ok(/post, with /.test(mv[2]) && /plate, with 3 × /.test(mv[3]), 'a screw moved to the posts’ step: ' + mv[2] + ' | ' + mv[3]);
  await page.click('[data-order-again]');
  await page.click('dialog[open] [data-key="go"]'); await wait();

  console.log('\n== (d) a part added');
  const addPart = (name, x) => pc(([partJson, x, baseId]) => {
    const PC = window.partcraft, A = PC.A;
    PC.commitAsm('add', () => {
      const i = A.insertPart(PC.asm, partJson);
      A.addJoint(PC.asm, 'rigid', { inst: baseId, plane: { kind: 'fixed', o: [x, 10, 0], n: [0, 1, 0] } }, { inst: i.id, plane: { kind: 'fixed', o: [0, 0, 0], n: [0, -1, 0] } });
    });
  }, [prism(name, 4, 4, 4), x, ids.base]);
  await addPart('cap', 45); await wait();
  let now = await texts();
  ok(now.length === 5 && /cap/.test(now[1]) && !(await page.locator('[data-order-added]').count()), 'with an unedited order it appears in its place: ' + JSON.stringify(now));
  await drag(1, 2); await wait();
  await addPart('peg', -45); await wait();
  now = await texts();
  ok(now.length === 6 && /^6\. peg/.test(now[5]) && (await page.getAttribute('[data-order-added]', 'data-order-added')) === '1', 'with an edited order it is a new last step, and a line says so: ' + JSON.stringify(now));
  await shot('mw1588-4-added');

  console.log('\n== (g) leaving');
  await page.click('[data-order-leave]'); await wait();
  await pc((s) => window.partcraft.openText(s, 'Table3.partcraft-asm.json'), A.toJSON(asm));
  await wait();
  await page.click('[data-order-start]'); await settle();
  await page.click('[data-order-btn="last"]'); await settle();
  await page.click('[data-order-leave]'); await wait();
  ok((await snapshot()) === before && Object.keys(await drawn()).sort().join() === drawnBefore && !(await page.locator('[data-order-list]').count()), 'after leaving, places and hidden states are as before');

  console.log('\n== (e) Save as PDF');
  await page.click('[data-order-start]'); await settle();
  const pdf = await download(() => page.click('[data-order-pdf]'), 'mw1588-order.pdf');
  const got = pdfText(pdf);
  ok(got.pages === 8, `cover, six steps, parts list: ${got.pages} pages`);
  ok(['(Step 1)', '(Step 6)', '(Added in this step)', '(plate)', '(post)', '(Handle: bracket)', '(Put on Handle)'].every((x) => got.text.includes(x)), 'the pages name the steps and what each adds');
  ok(/\(2\) Tj/.test(got.text) && /\(4\) Tj/.test(got.text), 'with counts (2 posts, 4 screws)');

  }

  console.log('\n== (f) Make instructions');
  if (!(await page.locator('[data-order-make]').count())) { await page.click('[data-order-start]'); await settle(); }
  await page.click('[data-order-make]');
  await page.waitForFunction(() => window.partcraft.workspace === 'illustrate' && window.partcraft.WS.getWorkspace('illustrate')._state.doc, null, { timeout: 20000 });
  await page.waitForTimeout(800);
  const ins = await pc(() => { const s = window.partcraft.WS.getWorkspace('illustrate')._state; return { views: s.doc.m.views.length, steps: s.doc.m.instructions.steps.map((q) => ({ title: q.title, adds: q.adds.length, f: q.fasteners.length })) }; });
  ok(ins.views === 6 && ins.steps.length === 6 && ins.steps[5].f === 4, 'Illustrate opens with a view and a step for each: ' + ins.steps.map((s) => s.title).join(' / '));
  await shot('mw1588-5-illustrate');
  const htmlFile = await download(() => page.click('[data-il-ins-html], [data-il-ins-html="1"]'), 'mw1588-instructions.html');
  const html = fs.readFileSync(htmlFile, 'utf8');
  ok((html.match(/<section class="step">/g) || []).length === 6 && (html.match(/<h3>Added in this step<\/h3>/g) || []).length === 6 && />4<\/td>/.test(html), 'the web page shows the same lists');
  await page.click('[data-il-view] .il-view-name >> nth=5');
  await page.waitForTimeout(600);
  await shot('mw1588-6-step-view');

  await page.selectOption('[data-workspace]', 'design');
  await wait();
  }

  console.log('\n== (h) a manual without step additions');
  {
    // a manual as one made before this row: views and steps, nothing said about what a step adds
    const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
    const M = await Module(); M.setup();
    const k2 = await makeOrderKit(M);
    const W = await import(path.join(REPO, 'public_html/assets/apps/partcraft/dev/ws-illustrate.js'));
    const MN = await import(path.join(REPO, 'public_html/assets/apps/partcraft/dev/illustrate/all.js'));
    const IN = await import(path.join(REPO, 'public_html/assets/apps/partcraft/dev/illustrate/instructions.js'));
    const builds = k2.buildsOf(asm), made = W.manualFromAssembly(asm, builds, A.placeAll(asm, builds).world);
    for (const name of ['One', 'Two']) MN.addView(made.m, { name, camera: MN.defaultCamera(MN.sceneBox(made.m, made.meshes, null)) });
    made.m.instructions = IN.defaultInstructions(made.m);
    const file = path.join(h.OUT, 'mw1588-old.partcraft-manual.json');
    fs.writeFileSync(file, MN.toJSON(made.m, made.meshes));
    await page.selectOption('[data-workspace]', 'illustrate');
    const yes = () => page.locator('dialog[open] [data-key="yes"]').click({ timeout: 4000 }).catch(() => {});   // unsaved instructions are asked about
    const chooserP = page.waitForEvent('filechooser', { timeout: 60000 });
    await page.click('.pc-tools [data-cmd="illustrate-open"]');
    await yes();
    await (await chooserP).setFiles(file);
    await yes();
    await page.waitForFunction(() => window.partcraft.WS.getWorkspace('illustrate')._state.doc?.m.views.length === 2);
    await page.waitForTimeout(600);
    if (!(await page.locator('[data-il-ins-pdf]').isVisible())) await page.click('[data-il-ins] > summary');
    const old = pdfText(await download(() => page.click('[data-il-ins-pdf]'), 'mw1588-old.pdf'));
    ok(old.pages === 4 && old.text.includes('(Parts)') && !old.text.includes('(Added in this step)'), `a manual made before opens and prints as before (${old.pages} pages)`);
  }

  }

  h.problems = h.problems.filter((p) => !/429/.test(p));
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ':\n    ' + h.problems.join('\n    ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();

#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// lane: browser
// time-limit: 300
/**
 * browser-MW.1697.mjs — on /lab/partcraft: an arc and a circle of a 3D sketch dimensioned by radius, diameter and length (the
 * choice, the labels, the list, one undo, an equation, save and reopen), and the diameter sign on the Measure card, the 2D
 * sketch's typing box and value box, and a measured parameter.
 *   node tools/partcraft-test/browser-MW.1697.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const h = await startHarness({ ...cliArgs(), out: path.join(REPO, 'tmp/mw1697/shots'), exact: false });
const { page, ok, pc } = h;
page.on('response', (r) => { if (r.status() >= 400) console.log('  note: ' + r.status() + ' ' + r.url()); });
const J = (v) => JSON.stringify(v);
const settle = async () => { await h.built(); await page.waitForTimeout(350); await h.built(); };
const near = (a, b, e = 1e-5) => Math.abs(a - b) <= e;
const panel = '[data-s3d-panel]';

/** Open a part that holds one 3D sketch made by `make` (run in the page), and open the sketch for editing. */
async function openSketch(make) {
  await pc(async (src) => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch3d.js');
    const sk = S.newSketch3d(); new Function('S', 'sk', src)(S, sk);
    const part = P.newPart('R'); P.addFeature(part, 'sketch3d', { sketch3d: sk });
    await window.partcraft.openText(P.toJSON(part), 'R.partcraft.json');
  }, make);
  if (await page.$('dialog[open] button[data-key="discard"]')) await page.click('dialog[open] button[data-key="discard"]');
  await settle(); await pc(() => document.querySelector('dialog[data-autosave-dialog]')?.close());
  await edit();
}
async function edit() {
  await page.dblclick('.pc-tree [data-id="f1"]'); await settle();
  await pc(() => { window.partcraft.view.view('front'); });
  await page.waitForTimeout(600);
  const box = await page.locator('[data-s3d-layer]').boundingBox();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.5);
  // zoom until the sketch's 10 mm are a good size on the screen
  for (let i = 0; i < 14; i++) {
    const [a, b] = await pc(() => [window.partcraft.sketch3d.screen([0, 0, 0]), window.partcraft.sketch3d.screen([10, 0, 0])]);
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 110) break;
    await page.mouse.wheel(0, -120); await page.waitForTimeout(150);
  }
  await page.waitForTimeout(300);
}
const at = async (p) => {
  const [x, y] = await pc((q) => window.partcraft.sketch3d.screen(q), p);
  const box = await page.locator('[data-s3d-layer]').boundingBox();
  return [box.x + x, box.y + y];
};
const clickAt = async (p) => { const [x, y] = await at(p); await page.mouse.move(x, y, { steps: 3 }); await page.mouse.click(x, y); await page.waitForTimeout(200); };
const sk = () => pc(() => window.partcraft.sketch3d.sketch);
const radiusNow = (id = 'A1') => pc((id) => { const S3 = window.partcraft.sketch3d.sketch, e = [...(S3.arcs || []), ...(S3.circles || [])].find((x) => x.id === id); if (!e.a) return e.r; const P = (i) => S3.points.find((p) => p.id === i), c = P(e.c), a = P(e.a); return Math.hypot(a.x - c.x, a.y - c.y, a.z - c.z); }, id);
const lengthNow = () => pc(async () => { const S = await import('/assets/apps/partcraft/dev/sketch3d.js'); return S.curveLength(window.partcraft.sketch3d.sketch, 'A1'); });
const kinds = () => page.$$eval(`${panel} [data-s3d-kind] option`, (o) => o.map((x) => x.textContent + (x.selected ? '*' : '')));
const label = (cid) => page.textContent(`[data-s3d-layer] [data-dim="${cid}"]`);
const dimCid = async () => (await sk()).constraints.filter((c) => c.value !== undefined).at(-1).id;
const dimension = async (kind, text) => {
  if (kind) await page.selectOption(`${panel} [data-s3d-kind]`, kind);
  await page.fill('[data-s3d-value]', text); await page.click('[data-s3d="dimension"]'); await page.waitForTimeout(250);
};
const QUARTER = "const c = S.addPoint(sk, [0,0,0]), a = S.addPoint(sk, [10,0,0]), b = S.addPoint(sk, [0,10,0]); S.addArc(sk, c, a, b, [0,0,1]); S.addConstraint(sk, 'fixed', [c]); S.addConstraint(sk, 'normalz', ['A1']);";
const MID = [10 * Math.SQRT1_2, 10 * Math.SQRT1_2, 0];

try {
  if (process.env.PART !== 'b') {
  console.log('== (a) arc: Diameter 30');
  await openSketch(QUARTER);
  await clickAt(MID);
  let k = await kinds();
  ok(k.join() === 'Radius*,Diameter,Length', 'one picked arc offers Radius (chosen), Diameter, Length: ' + k.join());
  ok(Math.abs(Number(await page.inputValue('[data-s3d-value]')) - 10) < 1e-6 && !(await page.$(`${panel} [data-s3d-sign]`)), 'the value box shows the radius 10, no sign');
  const reading = await page.textContent('[data-s3d-reading]');
  ok(/radius 10 mm, diameter Ø 20 mm, length 15\.7/.test(reading), 'the reading shows all three: ' + reading);
  await page.selectOption(`${panel} [data-s3d-kind]`, 'diameter');
  ok(await page.inputValue('[data-s3d-value]') === '20' && (await page.textContent(`${panel} [data-s3d-sign]`)) === 'Ø', 'Diameter shows 20 with the sign before the box');
  await dimension(null, 'Ø30');
  let cid = await dimCid();
  ok(near(await radiusNow(), 15, 1e-6), 'typed Ø30: the radius is 15: ' + await radiusNow());
  ok((await label(cid)) === 'Ø 30 mm' && !!(await page.$('[data-s3d-layer] [data-dia-line]')), 'label and line through the center: ' + await label(cid));
  await h.shot('mw1697-diameter');

  console.log('== (b) arc: Length 20, then an end dragged');
  await page.click(`${panel} [data-s3d-row="diameter"] .btn-close`); await page.waitForTimeout(200);
  await clickAt(await pc(() => { const s = window.partcraft.sketch3d.sketch, r = Math.hypot(s.points[1].x, s.points[1].y); return [r * Math.SQRT1_2, r * Math.SQRT1_2, 0]; }));
  if (!(await page.$(`${panel} [data-s3d-kind]`))) await clickAt([15 * Math.SQRT1_2, 15 * Math.SQRT1_2, 0]);
  await dimension('arclength', '20');
  cid = await dimCid();
  ok(near(await lengthNow(), 20, 1e-6), 'radius x sweep is 20: ' + await lengthNow());
  ok((await label(cid)) === '20 mm' && !!(await page.$('[data-s3d-layer] [data-arc-mark]')) && !!(await page.$('[data-s3d-layer] [data-arclen]')), 'arc mark over the value and a thin arc beside the curve');
  await h.shot('mw1697-length');
  const end = (await sk()).points[2], rBefore = await radiusNow();
  const [x0, y0] = await at([end.x, end.y, end.z]), [x1, y1] = await at([end.x * 1.4, end.y * 1.4 + 3, 0]);
  await page.mouse.move(x0, y0); await page.mouse.down(); await page.mouse.move(x1, y1, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(300);
  ok(Math.abs(await radiusNow() - rBefore) > 0.5 && near(await lengthNow(), 20, 1e-6), `an end dragged: radius ${rBefore.toFixed(3)} -> ${(await radiusNow()).toFixed(3)}, length still ${(await lengthNow()).toFixed(6)}`);

  console.log('== (c) circle');
  await pc(() => window.partcraft.view.view('top')); await page.waitForTimeout(900);
  ok(!!(await page.$('[data-s3d-layer] [data-leader]')), 'seen edge on, the number stands off on a leader');
  await h.shot('mw1697-edge-on');
  await page.click('[data-s3d="cancel"]'); await settle();
  await openSketch("S.addCircle(sk, S.addPoint(sk, [0,0,0]), 8, [0,0,1]);");
  await clickAt([8, 0, 0]);
  if (!(await page.$(`${panel} [data-s3d-kind]`))) await clickAt([0, 8, 0]);
  k = await kinds();
  ok(k.join() === 'Radius,Diameter*' && await page.inputValue('[data-s3d-value]') === '16', 'a circle offers Diameter first and no Length: ' + k.join());

  console.log('== (d) radius 5 changed to Diameter in the list; one undo');
  await dimension('radius', '5');
  cid = await dimCid();
  ok(near(await radiusNow('O1'), 5) && (await label(cid)) === 'R 5 mm', 'radius 5: ' + await label(cid));
  const before = JSON.stringify((await sk()).points);
  await page.selectOption(`${panel} [data-s3d-kind-edit="${cid}"]`, 'diameter'); await page.waitForTimeout(250);
  ok((await sk()).constraints.at(-1).value === 10 && JSON.stringify((await sk()).points) === before && near(await radiusNow('O1'), 5), 'it reads 10 and nothing moved');
  ok((await label(cid)) === 'Ø 10 mm' && await page.inputValue(`${panel} [data-s3d-edit="${cid}"]`) === '10', 'label and list: ' + await label(cid));
  await page.click('[data-s3d="undo"]'); await page.waitForTimeout(250);
  ok((await sk()).constraints.at(-1).type === 'radius' && (await sk()).constraints.at(-1).value === 5, 'one Undo gives the radius back');

  console.log('== (e) radius and diameter on one circle');
  await clickAt([5, 0, 0]);
  if (!(await page.$(`${panel} [data-s3d-kind]`))) await clickAt([0, 5, 0]);
  const t0 = Date.now();
  await dimension('diameter', '30');
  const words = await page.textContent('[data-status]');
  ok(/in conflict/.test(words) && Date.now() - t0 < 5000, 'over-defined, said, no hang: ' + words.trim() + ' ' + (Date.now() - t0) + ' ms');
  await page.click('[data-s3d="undo"]'); await page.waitForTimeout(250);

  console.log('== (g) the value d1 * 2; (h) save and reopen');
  await page.click('[data-s3d="cancel"]'); await settle();
  await pc(async () => { const PP = await import('/assets/apps/partcraft/dev/params-part.js'), PR = await import('/assets/apps/partcraft/dev/params.js'); window.partcraft.commit('d1', () => { PR.setVar(PP.paramsOf(window.partcraft.part), 'd1', '6'); }); });
  await settle(); await edit();
  await clickAt([8, 0, 0]);
  if (!(await page.$(`${panel} [data-s3d-kind]`))) await clickAt([0, 8, 0]);
  await dimension('diameter', 'd1 * 2');
  cid = await dimCid();
  ok(near(await radiusNow('O1'), 6) && await page.inputValue(`${panel} [data-s3d-edit="${cid}"]`) === 'd1 * 2', 'diameter d1 * 2 = 12, radius 6');
  await page.click('[data-s3d="finish"]'); await settle();
  const state = () => pc(() => { const f = window.partcraft.part.features[0]; return { r: f.sketch3d.circles[0].r, links: (window.partcraft.part.params?.links || []).map((l) => l.target + '=' + l.expr), status: window.partcraft.regen.results.get(f.id).status }; });
  let s = await state();
  ok(s.links.join() === 'f1.' + cid + '=d1 * 2' && near(s.r, 6), 'the equation is kept with the part: ' + J(s));
  await pc(async () => { const PR = await import('/assets/apps/partcraft/dev/params.js'), PP = await import('/assets/apps/partcraft/dev/params-part.js'); window.partcraft.commit('d1 9', () => { PR.setVar(window.partcraft.part.params, 'd1', '9'); PP.applyPartParams(window.partcraft.part); }); });
  await settle(); s = await state();
  ok(near(s.r, 9) && s.status === 'ok', 'the sketch follows the parameter: ' + J(s));
  const saved = await pc(async () => (await import('/assets/apps/partcraft/dev/part.js')).toJSON(window.partcraft.part));
  const version = await pc(async () => (await import('/assets/apps/partcraft/dev/part.js')).VERSION);
  ok(JSON.parse(saved).version === 248 && version >= 248, 'the file has the raised version ' + JSON.parse(saved).version);
  await pc(async (text) => { await window.partcraft.openText(text, 'R2.partcraft.json'); }, saved);
  if (await page.$('dialog[open] button[data-key="discard"]')) await page.click('dialog[open] button[data-key="discard"]');
  await settle(); await pc(() => document.querySelector('dialog[data-autosave-dialog]')?.close());
  s = await state();
  ok(s.links.length === 1 && near(s.r, 9), 'reopened: the same: ' + J(s));
  await edit();
  ok(await page.inputValue(`${panel} [data-s3d-edit="${cid}"]`) === 'd1 * 2' && (await label(cid)) === 'Ø 18 mm', 'editing again shows the equation and Ø 18');
  await h.shot('mw1697-equation');
  await page.click('[data-s3d="cancel"]'); await settle();

  }
  if (process.env.PART !== 'a') {
  console.log('== (j) Measure: the round edge of a 12 mm hole');
  await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
    const part = P.newPart('H'), k = S.newSketch(); S.addRect(k, [0, 0], [40, 30]); S.addCircle(k, [20, 15], 6);
    const f = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: k }); P.addFeature(part, 'extrude', { sketch: f.id, depth: 8 });
    await window.partcraft.openText(P.toJSON(part), 'H.partcraft.json');
  });
  if (await page.$('dialog[open] button[data-key="discard"]')) await page.click('dialog[open] button[data-key="discard"]');
  await settle(); await pc(() => { document.querySelector('dialog[data-autosave-dialog]')?.close(); window.partcraft.view.view('top'); window.partcraft.view.fit(); });
  await page.waitForTimeout(700);
  await page.focus('.pc-stage canvas'); await page.keyboard.press('m'); await page.waitForSelector('[data-measure]');
  const scr = (p) => pc((p) => { const cam = window.partcraft.view.camera, v = cam.position.clone().set(...p).project(cam), r = window.partcraft.view.canvas.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; }, p);
  const c = await pc(() => window.partcraft.regen.edges.find((x) => x.type === 'circle' && x.circ && Math.abs(x.circ.r - 6) < 0.01 && x.circ.c[1] > 7)?.circ.c || null);
  ok(!!c, 'the top rim of the hole is found');
  const rows = () => pc(() => [...document.querySelectorAll('[data-measure] dt')].map((d) => [d.textContent, d.nextElementSibling.textContent]));
  for (const p of [[c[0] + 6, c[1], c[2]], [c[0], c[1], c[2] + 6], [c[0] - 6, c[1], c[2]]]) {
    const [x, y] = await scr(p); await page.mouse.click(x, y); await page.waitForTimeout(600);
    if ((await rows()).some(([k]) => k === 'Diameter')) break;
  }
  const r = await rows();
  ok(r.some(([k, v]) => k === 'Diameter' && /^Ø 12(\.00)? mm/.test(v)), 'the card: Diameter reads Ø 12 mm: ' + r.map((x) => x.join(': ')).join(' · '));
  await h.shot('mw1697-measure');
  await page.keyboard.press('Escape');
  // a diameter taken from the part into the parameters wears the sign; the kind word stays
  const made = await pc(async () => {
    const PM = await import('/assets/apps/partcraft/dev/params-measure.js'), PR = await import('/assets/apps/partcraft/dev/params.js'), PP = await import('/assets/apps/partcraft/dev/params-part.js');
    const b = window.partcraft.regen, i = b.edges.findIndex((x) => x.type === 'circle' && x.circ && x.circ.c[1] > 7);
    const o = await PM.offers(b, [{ kind: 'edge', index: i }]), offer = o.list.find((x) => x.kind === 'diameter');
    if (!offer) return o;
    window.partcraft.commit('hole', () => { PP.paramsOf(window.partcraft.part).vars.push({ name: 'hole', expr: String(offer.value), from: { kind: 'measured' }, measure: PR.cleanMeasure(offer) }); });
    return { value: offer.value };
  });
  await settle();
  await page.getByRole('tab', { name: 'Parameters' }).click().catch(() => page.click('text=Parameters'));
  await page.waitForSelector('[data-measured-value="hole"]', { timeout: 20000 });
  const shown = await page.textContent('[data-measured-value="hole"]');
  ok(shown === 'Ø12' && /diameter/i.test(await page.textContent('[data-source-of="hole"].pc-pmeasured')), 'the measured parameter shows the sign: ' + shown + ' ' + J(made));

  console.log('== (k) 2D sketch: the typing box of a diameter');
  const fid = await pc(async () => {
    const P = await import('/assets/apps/partcraft/dev/part.js'), S = await import('/assets/apps/partcraft/dev/sketch.js');
    const k = S.newSketch(); S.addCircle(k, [60, 0], 8); S.addConstraint(k, 'diameter', [k.entities.find((e) => e.type === 'circle').id]);
    let id;
    window.partcraft.commit('D', () => { id = P.addFeature(window.partcraft.part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: k }).id; });
    return id;
  });
  await settle();
  await page.dblclick(`.pc-tree [data-id="${fid}"]`); await settle(); await page.waitForTimeout(600);
  await page.waitForFunction(() => window.partcraft.editor?.sk?.constraints?.some((c) => c.type === 'diameter'), null, { timeout: 60000 });
  const id = await pc(() => window.partcraft.editor.sk.constraints.find((c) => c.type === 'diameter')?.id ?? null);
  await pc((id) => window.partcraft.editor.editDimension(id), id);
  await page.waitForTimeout(300);
  ok(await page.isVisible('[data-dim-sign]') && (await page.textContent('[data-dim-sign]')) === 'Ø' && await page.inputValue('[data-dim-input]') === '16', 'the value box of a diameter has the sign before it and only the number in it');
  await h.shot('mw1697-2d-box');
  await page.fill('[data-dim-input]', 'Ø12'); await page.press('[data-dim-input]', 'Enter'); await page.waitForTimeout(300);
  ok(await pc((id) => window.partcraft.editor.sk.constraints.find((c) => c.id === id).value, id) === 12 && !(await page.isVisible('[data-dim-sign]')), '"Ø12" typed is 12, and the sign goes with the box');
  // dimension as you draw: the circle's box is labeled Diameter and wears the sign
  await pc(() => { const e = window.partcraft.editor; e.dimDraw = true; e.setTool('circle'); });
  const cv = await page.locator('[data-sketch-canvas]').boundingBox();
  await page.mouse.click(cv.x + cv.width * 0.75, cv.y + cv.height * 0.3); await page.waitForTimeout(150);
  await page.mouse.move(cv.x + cv.width * 0.75 + 60, cv.y + cv.height * 0.3, { steps: 4 });
  await page.keyboard.type('9'); await page.waitForTimeout(250);
  const boxed = await pc(() => ({ label: document.querySelector('[data-dim-input]').getAttribute('aria-label'), sign: !!document.querySelector('[data-dim-sign]:not([hidden])') }));
  ok(boxed.label === 'Diameter' && boxed.sign, 'the typing box while drawing: ' + J(boxed));
  await h.shot('mw1697-2d-typing');
  await page.fill('[data-dim-input]', '⌀14'); await page.press('[data-dim-input]', 'Enter'); await page.waitForTimeout(300);
  const radii = await pc(() => window.partcraft.editor.sk.entities.filter((e) => e.type === 'circle').map((e) => e.r));
  ok(radii.some((r) => near(r, 7, 1e-6)), '"⌀14" typed draws a circle of 14: ' + J(radii));

  }
  // /lab has no host.json (a 404 the browser writes to the console on every load there)
  const errors = h.problems.filter((p) => !/status of 404/.test(p));
  ok(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
  await h.finish();
} catch (e) { await h.failed(e); await h.finish(); }

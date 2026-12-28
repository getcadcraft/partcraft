#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev public_html/assets/scripts public_html/assets/vendor/manifold-3d tools/partcraft-test
/**
 * browser-import-place.mjs — MW.1648 on the lab page: an open one-sided scan of a block with a hole, moved and turned, is added as
 * a scan to model from and put on the block with Place a scan (Best fit, three point pairs, its top onto the block's top face,
 * typed move), saved and opened again, and undone in one step.
 *   node tools/partcraft-test/browser-import-place.mjs [--state file] [--out dir]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const src = (rel) => pathToFileURL(path.join(DEV, rel)).href;
const args = cliArgs();
if (!process.argv.includes('--out')) args.out = path.join(HERE, '../../tmp/shots/partcraft-import-place');
const TMP = path.join(args.out, 'files');
fs.mkdirSync(TMP, { recursive: true });

(await import(src('i18n.js'))).init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
const P = await import(src('part.js')), K = await import(src('kernel.js')), X = await import(src('export.js')), IP = await import(src('import-place.js'));
const { default: Module } = await import(pathToFileURL(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js')).href);
const M = await Module(); M.setup();

// the part: a 60 × 40 × 20 block (x ±30, z ±20, y 0..20) with a Ø10 hole down it, off center
const poly = (pts) => [...pts.map(([x, y], i) => ({ id: 'p' + i, type: 'point', x, y })), ...pts.map((_, i) => ({ id: 'l' + i, type: 'line', p1: 'p' + i, p2: 'p' + ((i + 1) % pts.length) }))];
const part = P.newPart('Block');
const sk = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: { entities: [...poly([[-30, -20], [30, -20], [30, 20], [-30, 20]]), { id: 'c0', type: 'point', x: -12, y: 6 }, { id: 'c1', type: 'circle', c: 'c0', r: 5 }], constraints: [] } });
P.addFeature(part, 'extrude', { sketch: sk.id, depth: 20, end: 'blind', op: 'add' });
const r = K.regenerate(part, M);
const bb = r.stats.bbox;

// the scan: the block's triangles without its bottom (open, one side never seen), turned 25° about the vertical and moved 40 mm
const Pm = r.mesh.positions, Im = r.mesh.indices, keep = [];
for (let t = 0; t < Im.length / 3; t++) if (![0, 1, 2].every((k) => Math.abs(Pm[Im[t * 3 + k] * 3 + 1] - bb.min[1]) < 1e-6)) keep.push(Im[t * 3], Im[t * 3 + 1], Im[t * 3 + 2]);
const moved = IP.fromTyped({ move: [40, 0, 0], angles: [0, 25, 0] }, [0, 10, 0]);
const scan = { positions: IP.movePositions(Float32Array.from(Pm), moved), indices: Uint32Array.from(keep) };
fs.writeFileSync(path.join(TMP, 'scan.stl'), Buffer.from(X.stlBinary(scan, 'scan')));

const h = await startHarness({ ...args, exact: false });
const { page, ok, pc, built, shot } = h;
const near = (a, b, e) => Math.abs(a - b) <= e;
const click = async (sel) => { await page.click(sel); await built(); await page.waitForTimeout(200); };
/** Where a model point is on the screen. */
const screen = (p) => pc((q) => {
  const v = window.partcraft.view3d, c = v.canvas.getBoundingClientRect();
  const s = v.camera.position.clone().set(q[0], q[1], q[2]).project(v.camera);
  return [c.left + (s.x + 1) / 2 * c.width, c.top + (1 - s.y) / 2 * c.height];
}, p);
const clickAt = async (p) => { const [x, y] = await screen(p); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.up(); await built(); await page.waitForTimeout(250); };
/** The scan as shown: the box of the reference body's points. */
const shownBox = () => pc(() => {
  const v = window.partcraft.view3d; let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const o of v.overlayRoot.children) if (o.userData.refImport !== undefined) { const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i++) for (let k = 0; k < 3; k++) { const x = a.getComponent(i, k); lo[k] = Math.min(lo[k], x); hi[k] = Math.max(hi[k], x); } }
  return { lo, hi };
});
const onBlock = (b, e) => [0, 1, 2].every((k) => near(b.lo[k], bb.min[k], e) && near(b.hi[k], bb.max[k], e));
const place = () => pc(() => window.partcraft.part.features.at(-1).place || null);
const total = () => page.textContent('[data-scan-total]');

try {
  console.log('\n== Place a scan (MW.1648)');
  await pc((t) => window.partcraft.openText(t, 'Block.partcraft.json'), P.toJSON(part));
  await built();
  await page.setInputFiles('[data-file]', path.join(TMP, 'scan.stl'));
  await page.waitForSelector('[data-mesh-import]', { timeout: 60000 });
  ok(!!(await page.$('[data-scan-keep-note]')), 'the import box says it can still be kept as a scan');
  ok((await page.getAttribute('[data-mesh-closed]', 'data-mesh-closed')) === '0' && !!(await page.$('[data-scan-picks] [data-mesh-pick="units"]')) && !!(await page.$('[data-scan-picks] [data-mesh-pick="up"]')), 'the open scan: does not close, its unit and up axis are asked');
  const keys = await page.$$eval('.pc-dialog button[data-key]', (bs) => bs.map((b) => b.dataset.key));
  ok(keys.includes('scanadd') && keys.includes('scan'), 'offered as a scan, to this part or a new one: ' + keys.join());
  await shot('import-box');
  await page.click('.pc-dialog button[data-key="scanadd"]');
  await page.waitForFunction(() => window.partcraft.part.features.length === 3, null, { timeout: 60000 });
  await built();
  await page.waitForTimeout(600);
  while (await page.$('dialog[open]')) { await page.keyboard.press('Escape'); await page.waitForTimeout(400); }   // the Open report for a mesh that does not close
  const added = await pc(() => { const f = window.partcraft.part.features.at(-1); return { type: f.type, ref: f.reference, units: f.units, place: f.place }; });
  ok(added.type === 'import' && added.ref === true && added.units === 'mm' && !added.place, 'kept as a reference body: ' + JSON.stringify(added));
  ok(!onBlock(await shownBox(), 1), 'it lies off the block');
  ok(!!(await page.waitForSelector('[data-scan-offer]', { timeout: 5000 }).catch(() => null)), 'Place a scan is offered once after the import');
  await shot('offer');
  await click('[data-scan-offer-do="yes"]');
  ok(!!(await page.$('[data-scan-panel]')) && !(await page.$('[data-scan-offer]')), 'the panel opens, the offer is gone');

  // a. best fit
  await page.click('[data-scan-mode="fit"]');
  await page.click('[data-scan-do="fit"]');
  await page.waitForSelector('[data-scan-fit]', { timeout: 120000 });
  await built(); await page.waitForTimeout(300);
  const fitSaid = await page.textContent('[data-scan-fit]');
  const left = parseFloat(fitSaid.replace(/^.*:\s*/, ''));
  let box = await shownBox();
  ok(left < 0.2 && onBlock(box, 0.3), `best fit: "${fitSaid.trim()}", on the block ${JSON.stringify(box)}; ${(await total()).trim()}`);
  await shot('bestfit');
  await click('[data-scan-do="clear"]');
  ok((await place()) === null && !onBlock(await shownBox(), 1), 'Clear placement: back where the file has it');

  // b. three point pairs on three top corners
  await page.click('[data-scan-mode="three"]');
  await pc(() => { window.partcraft.view3d.view('iso'); window.partcraft.view3d.fit?.(); });
  await page.waitForTimeout(700);
  const top = bb.max[1], corners = [[bb.min[0], top, bb.min[2]], [bb.max[0], top, bb.min[2]], [bb.max[0], top, bb.max[2]]];
  for (const c of corners) await clickAt(IP.point(moved, c));
  const wantPart = await page.textContent('[data-scan-want]');
  ok(/point 1 belongs/.test(wantPart), 'three points clicked on the scan, then asked where they belong: ' + wantPart.trim());
  await clickAt(corners[0]);
  await clickAt(corners[1]);
  await page.fill('[data-scan-to="2"]', corners[2].join(', '));
  await page.press('[data-scan-to="2"]', 'Enter');
  await built(); await page.waitForTimeout(400);
  const lefts = await page.$$eval('[data-scan-left]', (a) => a.map((x) => x.textContent));
  box = await shownBox();
  ok(onBlock(box, 0.3) && lefts.every((s) => /Left over/.test(s)), `three pairs (two clicked, one typed): on the block ${JSON.stringify(box)}; ${lefts.join(' | ')}`);
  await shot('three');
  // points on one line are refused
  await page.click('[data-scan-do="again"]');
  await click('[data-scan-do="clear"]');
  await page.click('[data-scan-mode="three"]');
  for (const c of [[bb.min[0], top, bb.min[2]], [bb.max[0], top, bb.min[2]], [bb.max[0], top, bb.max[2]]]) await clickAt(IP.point(moved, c));
  for (const [n, p] of [[0, [0, 0, 0]], [1, [10, 0, 0]], [2, [20, 0, 0]]]) { await page.fill(`[data-scan-to="${n}"]`, p.join(', ')); await page.press(`[data-scan-to="${n}"]`, 'Enter'); await page.waitForTimeout(200); }
  ok(/one line/.test(await h.statusText()) && (await place()) === null, 'three places on one line are refused in words: ' + (await h.statusText()).trim());
  await click('[data-scan-do="clear"]');

  // c. the scan's top onto the block's top face
  // the scan lifted 10 first, so laying it on the top face has something to do
  await page.click('[data-scan-mode="typed"]');
  await page.fill('#pc-scan-move-y', '10');
  await page.press('#pc-scan-move-y', 'Enter');
  await built(); await page.waitForTimeout(300);
  await page.click('[data-scan-mode="flat"]');
  await pc(() => { window.partcraft.view3d.view('iso'); window.partcraft.view3d.fit?.(); });
  await page.waitForTimeout(700);
  await clickAt(IP.point(moved, [15, top, -5]).map((v, k) => (k === 1 ? v + 10 : v)));
  const want = await page.textContent('[data-scan-want]');
  ok(/Flat area of \d+ triangles/.test(want), 'a click on the scan top finds the flat area: ' + want.trim());
  await shot('flat-area');
  await clickAt([15, top, 5]);
  box = await shownBox();
  ok(near(box.hi[1], top, 0.02), `the block's top face clicked: the scan's top lies on it (top ${box.hi[1].toFixed(3)} of ${top}); ${(await total()).trim()}`);
  // and onto a base plane from the list, then flipped
  await page.selectOption('[data-scan-plane]', 'base:top');
  await built(); await page.waitForTimeout(300);
  const onPlane = await shownBox();
  await click('[data-scan-do="flip"]');
  const flipped = await shownBox();
  ok(near(onPlane.hi[1], 0, 0.02) && near(flipped.lo[1], 0, 0.02), `onto the Top plane from the list (top at ${onPlane.hi[1].toFixed(3)}), Flip turns it over (bottom at ${flipped.lo[1].toFixed(3)})`);
  await click('[data-scan-do="clear"]');

  // d. typed: move up 10
  await page.click('[data-scan-mode="typed"]');
  const y0 = (await shownBox()).lo[1];
  await page.fill('#pc-scan-move-y', '10');
  await page.press('#pc-scan-move-y', 'Enter');
  await built(); await page.waitForTimeout(400);
  ok(near((await shownBox()).lo[1] - y0, 10, 0.01), 'typed: move Y 10, it rises 10; ' + (await total()).trim());
  await page.fill('#pc-scan-turn-y', '30');
  await page.press('#pc-scan-turn-y', 'Enter');
  await built(); await page.waitForTimeout(300);
  ok(near(IP.turnAngle((await place()).r), 30, 0.01), 'typed: turn 30° about Y; ' + (await total()).trim());
  // Escape restores
  await page.locator('[data-scan-mode="typed"]').focus();
  await page.keyboard.press('Escape');
  await built();
  ok(!(await page.$('[data-scan-panel]')) && (await place()) === null, 'Escape: the panel closes and the scan is where it was');

  // OK, one undo step, save and open again
  const row = async () => { await page.click(`[role="treeitem"][data-id="${await pc(() => window.partcraft.part.features.at(-1).id)}"]`); await page.waitForTimeout(300); };
  if (!(await page.$('[data-scan-place-row] button'))) await row();
  await click('[data-scan-place-row] button');
  await page.fill('#pc-scan-move-y', '10');
  await page.press('#pc-scan-move-y', 'Enter');
  await built();
  await click('[data-scan-do="ok"]');
  const kept = await place();
  ok(kept && near(kept.t[1], 10, 1e-6), 'OK keeps the placement: ' + JSON.stringify(kept));
  const text = await pc(() => window.partcraft.partText?.() ?? null) ?? P.toJSON(await pc(() => window.partcraft.part));
  ok(JSON.parse(text).version >= 238, 'the file says version ' + JSON.parse(text).version);
  await pc(() => window.partcraft.undoRedo(true));
  await built(); await page.waitForTimeout(300);
  ok((await place()) === null && (await pc(() => window.partcraft.part.features.length)) === 3, 'Undo once: back to before the panel');
  await pc(() => window.partcraft.undoRedo(false));
  await built();
  await pc((t) => window.partcraft.openText(t, 'Again.partcraft.json'), text);
  await built(); await page.waitForTimeout(500);
  const again = await place();
  ok(again && near(again.t[1], 10, 1e-6) && near((await shownBox()).lo[1], (await shownBox()).lo[1], 1e-6) && near((await shownBox()).hi[1], top + 10, 0.02), 'saved and opened again: the placement is kept');
  await shot('reopened');

  // Reference cannot be unticked on an open mesh
  if (!(await page.$('[data-ref-import-row]'))) await row();
  await page.click('[data-ref-import-row] input[type="checkbox"]');
  await page.waitForTimeout(400);
  ok((await pc(() => window.partcraft.part.features.at(-1).reference === true)) && /does not close/.test(await h.statusText()), 'unticking Reference on an open mesh is refused: ' + (await h.statusText()).trim());

  console.log('\n== a solid (not reference) mesh import placed too');
  const g2 = M.Manifold.cube([20, 30, 10]).getMesh();
  const zpos = Float32Array.from(g2.vertProperties), yup = new Float32Array(zpos.length);
  for (let i = 0; i < zpos.length; i += 3) { yup[i] = zpos[i]; yup[i + 1] = zpos[i + 2]; yup[i + 2] = -zpos[i + 1]; }
  fs.writeFileSync(path.join(TMP, 'closed.stl'), Buffer.from(X.stlBinary({ positions: yup, indices: Uint32Array.from(g2.triVerts) }, 'closed')));
  await pc((t) => window.partcraft.openText(t, 'Empty.partcraft.json'), P.toJSON(P.newPart('Empty')));
  await built();
  await page.setInputFiles('[data-file]', path.join(TMP, 'closed.stl'));
  await page.waitForSelector('[data-mesh-import]');
  await page.click('.pc-dialog button[data-key="new"]');
  await page.waitForFunction(() => window.partcraft.part.features.length === 1 && window.partcraft.part.features[0].type === 'import');
  await built(); await page.waitForTimeout(500);
  ok(!(await page.$('[data-scan-offer]')), 'a solid import is not offered Place a scan by itself');
  await click('[data-scan-place-row] button');
  await page.click('[data-scan-mode="fit"]');
  await page.click('[data-scan-do="fit"]');
  await page.waitForTimeout(500);
  ok(/no body to fit/.test(await h.statusText()), 'best fit never onto itself: ' + (await h.statusText()).trim());
  await page.click('[data-scan-mode="typed"]');
  await page.fill('#pc-scan-move-x', '25');
  await page.press('#pc-scan-move-x', 'Enter');
  await built(); await page.waitForTimeout(300);
  await click('[data-scan-do="ok"]');
  const solidBox = await pc(() => window.partcraft.regen.stats.bbox);
  ok(near(solidBox.min[0], 25, 1e-4) && near(solidBox.max[0], 45, 1e-4), 'the solid is moved 25 along X: ' + JSON.stringify(solidBox));
} finally {
  await h.finish();
}

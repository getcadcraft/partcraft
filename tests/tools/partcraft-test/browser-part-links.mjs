#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-part-links.mjs: bodies of another part file linked into a part (MW.1451) on https://getcadcraft.com/lab/partcraft, the mesh
 * kernel. The files are real File System Access handles (the origin's private folder stands in for the disk, as browser-mw359.mjs).
 * The face and the hole edge are clicked with the mouse.
 *   node tools/partcraft-test/browser-part-links.mjs [--state <file>] [--out <dir>]
 */
// gpu-with: public_html/assets/apps/partcraft/dev
import { startHarness, cliArgs } from './browser-harness.mjs';
import { sources } from './part-links-fixtures.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEV = pathToFileURL(path.join(REPO, 'public_html/assets/apps/partcraft/dev')).href + '/';   // a URL: the check also runs on Windows
const { state } = cliArgs();
const h = await startHarness({ state, out: path.join(REPO, 'tmp/mw1451/shots'), exact: false });
const { page, ctx, ok, pc, built, tool, shot } = h;
(await import(DEV + 'i18n.js')).init({ locale: 'en', strings: JSON.parse(fs.readFileSync(new URL(DEV + 'lang/en.json'), 'utf8')) });
const P = await import(DEV + 'part.js');
const F = await sources(DEV);
const wait = (ms = 300) => page.waitForTimeout(ms);

const disk = {
  write: (name, text) => pc(async ([n, x]) => { const r = await navigator.storage.getDirectory(); const f = await r.getFileHandle(n, { create: true }); const w = await f.createWritable(); await w.write(x); await w.close(); }, [name, text]),
  remove: (name) => pc(async (n) => { const r = await navigator.storage.getDirectory(); await r.removeEntry(n); }, name),
  next: (name) => pc((n) => { (window.__picks ||= []).push(n); }, name),
};
const text = (o) => P.toJSON(F.block(o));
const status = async () => (await page.textContent('[data-status]')).trim();
const rows = () => page.$$eval('[data-body-links] [data-link-row]', (n) => n.map((x) => ({ file: x.dataset.linkRow, state: x.dataset.linkState, text: x.textContent })));
const facts = () => pc(() => { const C = window.partcraft, r = C.regen, p = C.part; return {
  steps: p.features.map((f) => f.name), bodies: (r.bodies || []).map((b) => b.id), ref: Object.entries(p.bodyInfo || {}).filter(([, e]) => e.ref).map(([k]) => k),
  names: Object.values(p.bodyInfo || {}).map((e) => e.name), errors: p.features.filter((f) => r.results.get(f.id)?.status !== 'ok').map((f) => [f.name, r.results.get(f.id)?.message]),
  stl: C.exportBytes('stl').byteLength, volume: r.stats?.volume ?? 0, version: JSON.parse(C.P.toJSON(p)).version, link: !!p.features[0]?.partLink }; });
/** Inside diameter of the ring (the last extrude's smallest round face). */
const inside = () => pc(() => { const C = window.partcraft, ring = C.part.features.findLast((f) => f.type === 'extrude'); return 2 * Math.min(...C.regen.faces.filter((x) => x.name.startsWith(ring.id + '.') && x.type === 'cylinder').map((x) => x.r ?? x.axis?.r)); });
const dialog = async (key) => { await page.click(`dialog[open] button[data-key="${key}"]`); await wait(); await built(); await wait(); };
const card = async () => { await page.waitForSelector('dialog[open] [data-link-card]'); return page.$$eval('dialog[open] [data-link-body]', (n) => n.map((x) => [x.dataset.linkBody, x.checked, x.disabled])); };
const clickWorld = async (p) => {
  const [x, y] = await pc(([a]) => { const v = window.partcraft.view; v.renderNow(); const q = new v.camera.position.constructor(...a).project(v.camera), b = v.renderer.domElement.getBoundingClientRect(); return [b.left + (q.x + 1) / 2 * b.width, b.top + (1 - q.y) / 2 * b.height]; }, [p]);
  await page.mouse.move(x, y, { steps: 3 }); await wait(100); await page.mouse.click(x, y); await wait();
};
const nothing = async () => { await page.keyboard.press('Escape'); await wait(200); };
const undo = async () => { await page.click('.pc-tools [data-cmd="undo"]'); await wait(); await built(); await wait(); };

try {
  await ctx.addInitScript(() => {
    localStorage.setItem('cc-autofocus', 'off');
    window.showOpenFilePicker = async () => { const n = (window.__picks || []).shift(); const r = await navigator.storage.getDirectory(); return [await r.getFileHandle(n)]; };
  });
  await h.open();
  await disk.write('block.partcraft.json', text({}));
  await disk.write('moved.partcraft.json', text({ d: 16, dx: 5 }));
  await page.click('[data-cmd="new"]');
  if (await page.$('dialog[open]')) await page.click('dialog[open] button[data-key="discard"]');
  await page.waitForFunction(() => window.partcraft.part.features.length === 0);
  await built(); await wait();

  console.log('\n== 2, 3. Link from a part file');
  ok(await page.isVisible('[data-fixed-body="link"]'), 'the button is in the part panel of a new part');
  await disk.next('block.partcraft.json');
  await page.click('[data-fixed-body="link"]');
  let c = await card();
  ok(c.length === 2 && c.every((x) => x[1] && !x[2]), 'the card lists two bodies, both ticked: ' + JSON.stringify(c));
  ok(/block\.partcraft\.json/.test(await page.textContent('dialog[open] [data-link-card]')), 'with the file name');
  await shot('1-card');
  await dialog('link');
  let f = await facts();
  ok(f.steps.length === 1 && f.steps[0] === 'Linked: block', 'one step named after the file: ' + JSON.stringify(f.steps));
  ok(f.bodies.length === 2 && f.ref.length === 2 && !f.errors.length, 'two reference bodies: ' + JSON.stringify(f));
  ok((await page.$$('[data-body-ref-tag]')).length === 2, 'both carry the Reference body tag in the Bodies list');
  ok(f.stl <= 84 && Math.abs(f.volume) < 1e-9 && f.version === 189, `an STL export leaves them out (${f.stl} bytes), volume ${f.volume}`);
  let r = await rows();
  ok(r.length === 1 && r[0].state === 'current' && /block\.partcraft\.json/.test(r[0].text), 'Links: up to date: ' + JSON.stringify(r));
  ok(await page.isVisible('[data-link-check]') && await page.isVisible('[data-link-update]') && await page.isVisible('[data-link-relink]') && await page.isVisible('[data-link-break]'), 'Check links, Update, Relink, Break link');
  await shot('2-linked');

  console.log('\n== 4. sketch on the block top, project the hole edge, a ring');
  await pc(() => window.partcraft.view.fit?.()); await wait(500);
  await clickWorld([-20, 20, 10]);
  const pick = await pc(() => window.partcraft.pick);
  ok(!!pick, 'a face of the linked block can be picked: ' + JSON.stringify(pick)?.slice(0, 200));
  await tool('sketch');
  await page.waitForFunction(() => window.partcraft.mode === 'sketch'); await wait(500);
  const sid = await pc(() => window.partcraft.editing);
  const plane = await pc((i) => window.partcraft.part.features.find((x) => x.id === i).plane, sid);
  ok(plane.kind === 'face' && /^f1\.flat:\d+$/.test(plane.name || ''), 'the sketch is on a face of the linked body: ' + JSON.stringify(plane));
  const uv = (p) => pc(([a]) => { const fr = window.partcraft.editor.host.frame(), d = a.map((v, k) => v - fr.o[k]), dot = (e) => d[0] * e[0] + d[1] * e[1] + d[2] * e[2]; return [dot(fr.x), dot(fr.y)]; }, [p]);
  const centre = await uv([0, 20, 0]), onHole = await uv([0, 20, 5]), outer = await uv([0, 20, 14]);
  await pc(([x, y]) => window.partcraft.editor.setView({ cx: x, cy: y, s: 12 }), centre); await wait();
  const at = (p) => pc(([a]) => { const E = window.partcraft.editor, b = E.canvas.getBoundingClientRect(), q = E.toScreen(a); return [b.left + q[0], b.top + q[1]]; }, [p]);
  const click = async (p) => { const [x, y] = await at(p); await page.mouse.move(x + 2, y + 1, { steps: 4 }); await wait(100); await page.mouse.down(); await page.mouse.up(); await wait(250); };
  await page.click('[data-sketch-menu] > summary'); await page.click('[data-sketch-menu] [data-cmd="tool-project"]'); await wait();
  await click(onHole);
  const circles = () => pc((i) => window.partcraft.part.features.find((x) => x.id === i).sketch.entities.filter((e) => e.type === 'circle').map((e) => ({ r: e.r, proj: !!e.proj })), sid);
  let cs = await circles();
  ok(cs.length === 1 && cs[0].proj && Math.abs(cs[0].r - 5) < 0.01, 'the hole edge is projected and follows: ' + JSON.stringify(cs));
  await page.keyboard.press('Escape'); await page.keyboard.press('c'); await wait();
  await click(centre); await click(outer);
  await page.keyboard.press('Escape');
  cs = await circles();
  ok(cs.length === 2, 'the outer circle is drawn: ' + JSON.stringify(cs));
  await tool('exit-sketch'); await page.waitForFunction(() => window.partcraft.mode === 'model'); await built();
  await pc((i) => window.partcraft.commit('ring', () => window.partcraft.P.addFeature(window.partcraft.part, 'extrude', { sketch: i, depth: 5 })), sid);
  await built(); await wait();
  f = await facts();
  ok(f.bodies.length === 3 && f.ref.length === 2 && !f.errors.length, 'the ring is a body of this part, the linked ones stay apart: ' + JSON.stringify(f));
  ok(Math.abs(await inside() - 10) < 0.05, 'ring inside diameter 10: ' + await inside());
  ok(f.stl > 84, 'the ring is exported');
  await nothing();
  await shot('3-ring');

  console.log('\n== 6. the file changes; Check links, Update, Undo');
  await disk.write('block.partcraft.json', text({ d: 16, dx: 5 }));
  await page.click('[data-link-check]'); await wait(800);
  r = await rows(); ok(r[0]?.state === 'changed', 'changed: ' + JSON.stringify(r));
  await page.click('[data-link-update]'); await wait(800); await built(); await wait();
  f = await facts();
  ok(Math.abs(await inside() - 16) < 0.05 && !f.errors.length, 'the ring followed the hole: inside 16: ' + await inside() + ' ' + JSON.stringify(f.errors));
  ok(/replaced: 2, added: 0, gone: 0/.test(await status()), 'status: ' + await status());
  r = await rows(); ok(r[0]?.state === 'current', 'up to date again');
  await shot('4-updated');
  await undo();
  ok(Math.abs(await inside() - 10) < 0.05, 'one Undo brings the old bodies and the old ring back: ' + await inside());
  r = await rows(); ok(r[0]?.state === 'changed', 'and it shows changed again');
  await page.click('[data-link-update]'); await wait(800); await built(); await wait();
  ok(Math.abs(await inside() - 16) < 0.05, 'Update again');

  console.log('\n== 7. the cylinder is deleted in the file');
  await pc(async () => { const C = window.partcraft, b = C.regen.bodies.find((x) => x.id.endsWith(':2')), step = C.part.features[0];
    const c = C.regen.candidates.get(step.id).find((k) => k.frame.n[1] > 0.99 && Math.abs(k.frame.o[1] - 30) < 0.01);
    const sk = C.S.newSketch(); C.S.addCircle(sk, [0, 0], 2);
    C.commit('on the rod', () => C.P.addFeature(C.part, 'sketch', { name: 'On the rod', plane: { kind: 'face', feature: step.id, ...c.ref }, sketch: sk })); });
  await built(); await wait();
  ok(!(await facts()).errors.length, 'a sketch on the cylinder top builds');
  await disk.write('block.partcraft.json', text({ d: 16, dx: 5, rod: false }));
  await nothing();
  await page.click('[data-link-update]'); await wait(800); await built(); await wait();
  f = await facts();
  ok(f.bodies.length === 2 && /gone: 1\./.test(await status()), 'the cylinder is gone and the status line says so: ' + await status());
  ok(f.errors.length === 1 && f.errors[0][0] === 'On the rod' && !!f.errors[0][1], 'the step on it reports its face is missing: ' + JSON.stringify(f.errors));
  await shot('5-gone');
  await undo();
  ok((await facts()).bodies.length === 3, 'Undo brings the cylinder back');
  await page.click('[data-link-update]'); await wait(800); await built(); await wait();

  console.log('\n== 9. save, the file gone, open again');
  const saved = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await disk.remove('block.partcraft.json');
  await pc((t) => window.partcraft.openText(t, 'work.partcraft.json'), saved); await built(); await wait(1200);
  f = await facts(); r = await rows();
  ok(f.bodies.length === 2 && f.errors.length === 1 && f.link, 'opens complete without the file: ' + JSON.stringify(f));
  ok(['missing', 'noaccess'].includes(r[0]?.state), 'the link says not found / no access: ' + JSON.stringify(r));
  await shot('6-reopened');

  console.log('\n== 8. Relink, then Break link');
  await disk.next('moved.partcraft.json');
  await page.click('[data-link-relink]');
  c = await card();
  ok(c.length === 2 && c.filter((x) => x[1]).length >= 1, 'the Relink card lists the new file bodies, ticked by name: ' + JSON.stringify(c));
  await dialog('link');
  r = await rows(); f = await facts();
  ok(r.length === 1 && r[0].file === 'moved.partcraft.json' && r[0].state === 'current', 'relinked: ' + JSON.stringify(r) + ' ' + await status());
  ok(Math.abs(await inside() - 16) < 0.05, 'the ring stands after the relink');
  await page.click('[data-link-break]'); await wait(800); await built(); await wait();
  f = await facts();
  ok(!f.link && (await rows()).length === 0 && f.bodies.length >= 2 && f.ref.length >= 1, 'Break link: the bodies stay, still reference, the list is empty: ' + JSON.stringify(f));
  ok(/No linked files/.test(await page.textContent('[data-body-links]')), 'and it says so');
  await shot('7-broken');

  console.log('\n== the open part itself is refused; the command');
  await disk.write('self.partcraft.json', await pc(() => window.partcraft.P.toJSON(window.partcraft.part)));
  await disk.next('self.partcraft.json');
  await pc(() => { window.partcraft.run('body-link'); });   // not awaited: it waits for the person
  await page.waitForSelector('dialog[open]');
  ok(/A part cannot link its own bodies/.test(await page.textContent('dialog[open]')), 'refused in words (run as a command)');
  await dialog('cancel');

  console.log('\n== MW.1810: a linked part at a place of its own');
  const fresh = async () => {
    await nothing();
    await page.click('[data-cmd="new"]');
    if (await page.$('dialog[open]')) await page.click('dialog[open] button[data-key="discard"]');
    await page.waitForFunction(() => window.partcraft.part.features.length === 0);
    await built(); await wait();
  };
  /** The box of the bodies of link step `n` (0 = the first one), [x0 y0 z0 x1 y1 z1], rounded. */
  const linkBox = (n = 0) => pc((k) => { const C = window.partcraft, r = C.regen, f = C.part.features.filter((x) => x.lk)[k], m = r.mesh, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < m.triFace.length; i++) if (String(r.faceBody[m.triFace[i]]).split(':')[0] === f.id) for (let j = 0; j < 3; j++) for (let c = 0; c < 3; c++) { const v = m.positions[m.indices[i * 3 + j] * 3 + c]; lo[c] = Math.min(lo[c], v); hi[c] = Math.max(hi[c], v); }
    return [...lo, ...hi].map((v) => Math.round(v * 100) / 100 || 0); }, n);
  const viewBox = () => page.$eval('dialog[open] [data-link-place-view]', (c) => c.dataset.box || '');
  const settle = async (was) => { await page.waitForFunction((w) => { const c = document.querySelector('dialog[open] [data-link-place-view]'); return c?.dataset.box && c.dataset.box !== w; }, was, { timeout: 15000 }).catch(() => {}); await wait(300); return viewBox(); };
  const put = (key, v) => page.fill(`dialog[open] [data-link-place="${key}"]`, String(v));
  const pickRef = async (name, re) => {
    const value = await page.$eval(`dialog[open] [data-link-place-ref="${name}"]`, (s, src) => [...s.options].find((o) => new RegExp(src).test(o.textContent) && !o.disabled)?.value, re);
    if (value === undefined) throw new Error('no choice ' + re + ' in ' + name + ': ' + (await page.textContent(`dialog[open] [data-link-place-ref="${name}"]`)).slice(0, 600));
    await page.selectOption(`dialog[open] [data-link-place-ref="${name}"]`, value);
  };
  const editPlace = async (n = 0) => { await nothing(); await page.locator('[data-link-place-edit]').nth(n).click(); await page.waitForSelector('dialog[open] [data-link-place-section]'); await settle(''); };

  await fresh();
  await pc(() => { const C = window.partcraft;
    C.commit('plate', () => { const sk = C.S.newSketch(); C.S.addRect(sk, [0, 0], [200, 100]); const s = C.P.addFeature(C.part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk }); C.P.addFeature(C.part, 'extrude', { sketch: s.id, depth: 8 }); }); });
  await built(); await wait();
  await pc(() => { const C = window.partcraft, e = C.regen.edges.find((x) => x.type === 'line' && Math.abs(x.a[1] - 8) < 1e-6 && Math.abs(x.b[1] - 8) < 1e-6 && Math.abs(x.a[2] + 100) < 1e-6 && Math.abs(x.b[2] + 100) < 1e-6);
    const end = e.a[0] > e.b[0] ? e.a : e.b;
    C.commit('corner', () => C.P.addFeature(C.part, 'point', { name: 'Corner', mode: 'at', points: [{ kind: 'vertex', edge: { faces: [...e.faces], at: [...e.at] }, p: [...end] }] })); });
  await built(); await wait();
  await disk.write('bk.partcraft.json', text({ rod: false }));
  await disk.next('bk.partcraft.json');
  await pc(() => { window.partcraft.run('body-link'); });
  await page.waitForSelector('dialog[open] [data-link-place-section]');
  ok(await page.locator('dialog[open] [data-link-place]').count() === 6 && await page.locator('dialog[open] [data-link-place-ref]').count() === 2 && await page.isVisible('dialog[open] [data-link-place-reset]'), 'the link window has a Place section: six boxes, two pickers, Reset');
  await settle(''); await shot('p1-link-window');
  await dialog('link');
  ok(JSON.stringify(await linkBox()) === JSON.stringify([-30, 0, -20, 30, 20, 20]), 'with no place it arrives at the origin as before: ' + JSON.stringify(await linkBox()));
  ok((await facts()).version === 189, 'and the file keeps its version');

  await editPlace();
  let was = await viewBox();
  await put('move0', 40); await put('turn2', 90);
  const moved = await settle(was);
  ok(moved !== was && moved !== '', 'the preview moves as values change: ' + was + ' -> ' + moved);
  await shot('p2-preview-moved');
  await dialog('apply');
  ok(JSON.stringify(await linkBox()) === JSON.stringify([20, -30, -20, 40, 30, 20]), 'move X 40, turn Z 90: the body sits there: ' + JSON.stringify(await linkBox()));
  ok((await facts()).version === 277 && !(await facts()).errors.length, 'saved as the newer version, no errors');
  await undo();
  ok(JSON.stringify(await linkBox()) === JSON.stringify([-30, 0, -20, 30, 20, 20]), 'one Undo puts it back');
  await editPlace(); await put('move0', 40); await wait(400); await dialog('apply');

  // a hole drilled into the plate from a linked face, and it holds when the place changes
  await pc(() => { const C = window.partcraft, f = C.part.features.find((x) => x.lk);
    const c = C.regen.candidates.get(f.id).find((k) => k.frame.n[1] > 0.99);
    const fr = c.frame, uv = [(40 - fr.o[0]) * fr.x[0] + (20 - fr.o[1]) * fr.x[1] + (-10 - fr.o[2]) * fr.x[2], (40 - fr.o[0]) * fr.y[0] + (20 - fr.o[1]) * fr.y[1] + (-10 - fr.o[2]) * fr.y[2]];
    const sk = C.S.newSketch(); C.S.addCircle(sk, uv, 3);
    C.commit('hole', () => { const s = C.P.addFeature(C.part, 'sketch', { name: 'Hole spot', plane: { kind: 'face', feature: f.id, ...c.ref }, sketch: sk }); C.P.addFeature(C.part, 'extrude', { name: 'Drilled', sketch: s.id, depth: 40, op: 'cut' }); }); });
  await built(); await wait();
  const full = 200 * 100 * 8;
  ok(!(await facts()).errors.length && Math.abs((await facts()).volume - (full - Math.PI * 9 * 8)) < 5, 'a hole from a linked face goes into the plate: ' + (await facts()).volume);
  await editPlace(); await put('move0', 60); await wait(400); await dialog('apply');
  ok(!(await facts()).errors.length && (await facts()).volume < full - 100, 'and still builds after the place changes: ' + JSON.stringify((await facts()).errors));
  await shot('p3-hole');

  // on the corner point and the plate's top face
  await editPlace();
  await page.click('dialog[open] [data-link-place-reset]');
  await pickRef('point', '^Corner \\(');
  await pickRef('plane', 'end face \\(.*, 8,');
  await wait(600); await shot('p4-onto-preview');
  await dialog('apply');
  const corner = await pc(() => { const C = window.partcraft; return C.regen.refGeom.get(C.part.features.find((f) => f.name === 'Corner').id).p; });
  let box = await linkBox();
  const stands = (b, c) => Math.abs(b[0] - (c[0] - 30)) < 0.05 && Math.abs(b[1] - 8) < 0.05 && Math.abs(b[2] - (c[2] - 20)) < 0.05;
  ok(stands(box, corner), 'it stands on the plate at the corner: ' + JSON.stringify([box, corner]));
  await pc(() => { const C = window.partcraft, s = C.part.features[0];
    C.commit('longer', () => { for (const q of s.sketch.entities) if (q.type === 'point' && Math.abs(q.x - 200) < 1e-6) q.x = 260; }); });
  await built(); await wait(600);
  const corner2 = await pc(() => { const C = window.partcraft; return C.regen.refGeom.get(C.part.features.find((f) => f.name === 'Corner').id).p; });
  box = await linkBox();
  ok(Math.abs(corner2[0] - corner[0]) > 30 && stands(box, corner2), 'the plate grows and the bracket follows: ' + JSON.stringify([box, corner2]));
  await shot('p5-follows');

  // Update and Relink keep the place; the same file again at another place
  await disk.write('bk.partcraft.json', text({ rod: false, d: 16 }));
  await page.click('[data-link-check]'); await wait(800);
  await page.click('[data-link-update]'); await wait(800); await built(); await wait();
  ok(stands(await linkBox(), corner2), 'Update: the new bracket is at the same place');
  await disk.write('bk2.partcraft.json', text({ rod: false }));
  await disk.next('bk2.partcraft.json');
  await page.click('[data-link-relink]'); await page.waitForSelector('dialog[open] [data-link-card]');
  await dialog('link');
  ok((await rows())[0]?.file === 'bk2.partcraft.json' && stands(await linkBox(), corner2), 'Relink to another file: same place');
  await disk.next('bk2.partcraft.json');
  await pc(() => { window.partcraft.run('body-link'); });
  await page.waitForSelector('dialog[open] [data-link-place-section]');
  await settle(''); await put('move2', 100); await wait(500);
  await dialog('link');
  let r2 = await rows();
  ok(r2.length === 1 && await page.locator('[data-link-place-edit]').count() === 2 && /on a point; on a plane/.test(r2[0].text) && /moved 0, 0, 100/.test(r2[0].text), 'linked twice at two places, the list shows both: ' + r2[0]?.text);
  ok((await linkBox(1))[2] === 80, 'the second one is where it was put: ' + JSON.stringify(await linkBox(1)));
  await shot('p6-two');

  // save, reopen, Break link
  const kept = [await linkBox(0), await linkBox(1)];
  const file = await pc(() => window.partcraft.P.toJSON(window.partcraft.part));
  await pc((t) => window.partcraft.openText(t, 'placed.partcraft.json'), file); await built(); await wait(1200);
  ok(JSON.stringify([await linkBox(0), await linkBox(1)]) === JSON.stringify(kept), 'saved and reopened: the places are kept');
  await page.click('[data-link-break]'); await wait(800); await built(); await wait();
  ok((await rows()).length === 0 && JSON.stringify([await linkBox(0), await linkBox(1)]) === JSON.stringify(kept), 'Break link: the bodies stay where they are');

  console.log('\n== MW.1810: a layout link with a place; Flip; a later step is refused');
  await fresh();
  await disk.write('layout.partcraft.json', P.toJSON(F.layout()));
  await disk.next('layout.partcraft.json');
  await pc(() => { window.partcraft.run('body-link'); });
  await page.waitForSelector('dialog[open] [data-link-place-section]');
  await settle(''); await put('move0', 50); await wait(500);
  await dialog('link');
  const outline = () => pc(() => { const C = window.partcraft, f = C.part.features.find((x) => x.name === 'Outline'); return C.regen.frames.get(f.id).o.map((v) => Math.round(v * 100) / 100); });
  ok(JSON.stringify(await outline()) === '[50,0,0]' && await pc(() => window.partcraft.part.features.find((f) => f.name === 'Shelf').planes[0].o[0]) === 50, 'a sketch and a plane arrive moved: ' + await outline());
  await pc(() => { const C = window.partcraft, s = C.part.features.find((f) => f.name === 'Post'); C.commit('post', () => C.P.addFeature(C.part, 'extrude', { name: 'Tower', sketch: s.id, depth: 5 })); });
  await built(); await wait();
  const mid = () => pc(() => { const b = window.partcraft.regen.stats.bbox; return [0, 1, 2].map((i) => Math.round((b.min[i] + b.max[i]) / 2 * 10) / 10 || 0); });
  ok(JSON.stringify(await mid()) === '[75,42.5,0]', 'a feature stands on the linked sketch: ' + await mid());
  await editPlace(); await put('turn1', 90); await wait(500); await shot('p7-layout'); await dialog('apply');
  ok(!(await facts()).errors.length && JSON.stringify(await mid()) === '[50,42.5,-25]', 'and survives a change of place: ' + JSON.stringify([await mid(), (await facts()).errors]));
  await undo();
  ok(JSON.stringify(await mid()) === '[75,42.5,0]', 'one Undo');

  await fresh();
  await disk.write('bk.partcraft.json', text({ rod: false }));
  await disk.next('bk.partcraft.json');
  await pc(() => { window.partcraft.run('body-link'); });
  await page.waitForSelector('dialog[open] [data-link-place-section]');
  await settle(''); await dialog('link');
  await pc(() => { const C = window.partcraft; C.commit('late', () => C.P.addFeature(C.part, 'point', { name: 'Late', mode: 'xyz', p: [1, 2, 3] })); });
  await built(); await wait();
  await editPlace();
  ok(await page.$eval('dialog[open] [data-link-place-ref="point"]', (s) => [...s.options].some((o) => o.disabled && /Late.*after the link step/.test(o.textContent))), 'a point after the link step cannot be picked, and the list says why');
  await pickRef('plane', '^Top');
  await page.check('dialog[open] [data-link-place-flip]');
  await wait(500); await dialog('apply');
  ok(JSON.stringify(await linkBox()) === JSON.stringify([-30, -20, -20, 30, 0, 20]), 'Flip turns it over: ' + JSON.stringify(await linkBox()));

  h.problems = h.problems.filter((p) => !/429/.test(p));
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ':\n    ' + h.problems.join('\n    ') : ''));
} catch (err) { await h.failed(err); }
await h.finish();

#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev public_html/assets/scripts public_html/assets/vendor/manifold-3d
/**
 * browser-feature-links.mjs — 0.16 MW.1318 on the page as it ships: /lab/partcraft (headless Chromium, mesh kernel).
 * Needs and used by: Sketch1, Extrude1, Sketch2 on its top face, Extrude2 (cut), Fillet1 on an edge of Extrude1, parameter w on a
 * Sketch1 dimension. The card from the history's right-click, its lines, Follow, the selection, Mark them (also a folded folder),
 * Esc; the same card for the parameter.
 *   PC_EXACT=0 node tools/partcraft-test/browser-feature-links.mjs [--state <file>] [--out <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const { state, out } = cliArgs();
const h = await startHarness({ state, out: process.argv.includes('--out') ? out : path.join(REPO, 'tmp/mw1318/shots'), exact: false });
fs.mkdirSync(h.OUT, { recursive: true });
const { page, ok, pc, built, shot } = h;
await h.ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); } catch { /* no storage */ } });
const settle = async () => { await built(); await page.waitForTimeout(300); await built(); };

try {
  await h.open(); await settle();
  const json = await pc(() => {
    const { P, S } = window.partcraft, part = P.newPart('Links');
    const sk1 = S.newSketch(), r = S.addRect(sk1, [0, 0], [60, 40]);
    const dw = S.addConstraint(sk1, 'distance', [r.lines[0]], 60).id;
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk1 });
    const e1 = P.addFeature(part, 'extrude', { sketch: s1.id, depth: 10 });
    const sk2 = S.newSketch(); S.addCircle(sk2, [20, 20], 6);
    const s2 = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: e1.id, face: 'end' }, sketch: sk2 });
    P.addFeature(part, 'extrude', { sketch: s2.id, depth: 4, op: 'cut' });
    part.params = { vars: [{ name: 'w', expr: '60' }], links: [{ target: s1.id + '.' + dw, expr: 'w' }] };
    return JSON.stringify(part);
  });
  await pc((t) => window.partcraft.openText(t, 'Links.partcraft.json'), json); await settle();
  await pc(() => {   // the fillet's edge comes from the built part, as a pick gives it
    const { P } = window.partcraft, part = window.partcraft.part, ex = part.features[1];
    const e = window.partcraft.regen.edges.find((x) => x.type === 'line' && x.faces.every((n) => n.startsWith(ex.id + '.side:')));
    P.addFeature(part, 'fillet', { edges: [{ faces: [...e.faces], at: e.at.map((v) => +v.toFixed(6)) }], r: 3 });
    window.partcraft.rebuild();
  });
  await settle();
  const F = await pc(() => window.partcraft.part.features.map((f) => ({ id: f.id, name: f.name, status: window.partcraft.regen.results.get(f.id)?.status })));
  const [s1, e1, s2, e2, fil] = F;
  ok(F.length === 5 && F.every((f) => f.status === 'ok'), 'the part builds: ' + F.map((f) => f.name + ' ' + f.status).join(', '));

  const row = (f) => page.locator(`.pc-tree .pc-node[data-id="${f.id}"]`);
  const card = page.locator('[data-links-card]');
  const title = () => page.textContent('[data-links-title]');
  const lines = (side) => page.$$eval(`[data-links-list="${side}"] .pc-links-line`, (b) => b.map((x) => x.textContent.trim()));
  const reach = () => page.textContent('[data-links-reach]');
  const marked = () => page.$$eval('.pc-tree .pc-node.is-reached', (b) => b.map((x) => x.dataset.id || x.dataset.folder));
  const selectedRows = () => page.$$eval('.pc-tree .pc-node[data-id][aria-selected="true"]', (b) => b.map((x) => x.dataset.id));
  const openCard = async (f) => { await row(f).click({ button: 'right' }); await page.getByRole('menuitem', { name: 'Needs and used by' }).first().click(); await card.waitFor({ timeout: 8000 }); };

  await openCard(e1);
  ok((await title()) === `Needs and used by: ${e1.name}`, 'the card opens from the history’s right-click: ' + await title());
  ok(JSON.stringify(await lines('needs')) === JSON.stringify([`${s1.name}: its profile`]), 'Needs: ' + (await lines('needs')).join(' | '));
  ok(JSON.stringify(await lines('used')) === JSON.stringify([`${s2.name}: drawn on a face of this step`, `${fil.name}: rounds an edge of this step`]), 'Used by: ' + (await lines('used')).join(' | '));
  ok((await reach()) === 'A change here reaches 3 steps', 'foot: ' + await reach());
  await shot('1-card-extrude1');

  await page.click(`[data-link-step="${s2.id}"]`); await settle();
  ok(JSON.stringify(await selectedRows()) === JSON.stringify([s2.id]) && (await title()).endsWith(e1.name), `a line selects ${s2.name} and the card stays on ${e1.name}`);
  await page.click(`[data-link-step="${fil.id}"]`); await settle();
  ok(JSON.stringify(await selectedRows()) === JSON.stringify([fil.id]), 'a second line selects the fillet');
  await shot('2-line-selects-fillet');
  await page.click(`[data-link-follow="${s2.id}"]`); await settle();
  ok((await title()).endsWith(s2.name) && JSON.stringify(await selectedRows()) === JSON.stringify([s2.id]), 'Follow shows that step’s card and selects it');
  await page.click(`[data-link-step="${e1.id}"]`); await settle();
  await page.mouse.move(700, 800); await shot('2b-line-selects-extrude1');
  ok((await card.boundingBox()).y >= (await page.locator('.pc-tools').first().boundingBox()).y + 40, 'the card sits under the toolbar: ' + JSON.stringify(await card.boundingBox()));
  ok(JSON.stringify(await lines('needs')) === JSON.stringify([`${e1.name}: the face or plane it is drawn on`]) && JSON.stringify(await lines('used')) === JSON.stringify([`${e2.name}: takes its profile from this step`]),
    `Sketch2: ${await lines('needs')} / ${await lines('used')}`);

  await row(e1).click(); await settle();
  ok((await title()).endsWith(e1.name), 'the card follows a selection made in the history');
  await page.click('[data-links-mark]'); await page.waitForTimeout(200);
  ok(JSON.stringify(await marked()) === JSON.stringify([s2.id, e2.id, fil.id]) && (await page.getAttribute('[data-links-mark]', 'aria-pressed')) === 'true', 'Mark them tints the three rows: ' + await marked());
  await shot('3-marked');
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  ok((await card.count()) === 0 && (await marked()).length === 0, 'Esc closes the card and takes the marks away');

  await openCard(s1);
  ok(JSON.stringify(await lines('needs')) === JSON.stringify(['Parameter w: a dimension reads it']), 'Sketch1 needs: ' + await lines('needs'));
  ok((await reach()) === 'A change here reaches 4 steps', await reach());
  await openCard(fil);
  ok((await lines('used')).length === 0 && /No step uses this step/.test(await card.textContent()) && (await reach()) === 'A change here reaches no other step', 'the last step says it has no users');
  await page.click('[data-links-close]');
  ok((await card.count()) === 0, 'the × closes it');

  // a folded folder takes the mark of the steps inside it; a suppressed step is listed and marked as the history does
  await pc(([a, b]) => { const part = window.partcraft.part; part.folders = [{ id: 'd1', name: 'Hole', first: a, last: b, open: false }]; part.features[4].suppressed = true; window.partcraft.rebuild(); }, [s2.id, e2.id]);
  await settle();
  await openCard(e1);
  ok((await lines('used')).some((l) => l === `${fil.name}: rounds an edge of this step off`), 'the suppressed fillet is listed, marked off: ' + await lines('used'));
  await page.click('[data-links-mark]'); await page.waitForTimeout(200);
  ok((await marked()).includes('d1') && (await marked()).includes(fil.id), 'a step in a folded folder marks the folder: ' + await marked());
  await shot('4-folder-marked');
  await page.click('[data-links-close]');

  // the parameter
  await page.click('#pc-tab-params');
  await page.click('tr[data-var="w"] input >> nth=0', { button: 'right' });
  await page.getByRole('menuitem', { name: 'Needs and used by' }).click(); await card.waitFor({ timeout: 8000 });
  ok((await title()) === 'Needs and used by: parameter w', await title());
  ok(JSON.stringify(await lines('used')) === JSON.stringify([`${s1.name}: a dimension reads it`]) && /Its value uses no other parameter/.test(await card.textContent()), 'w is used by: ' + await lines('used'));
  ok((await reach()) === 'A change here reaches 5 steps', 'a change to w: ' + await reach());
  await shot('5-param-right-click');
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  ok((await card.count()) === 0, 'Esc closes the parameter card');
  await page.click('[data-param-links="w"]'); await card.waitFor({ timeout: 8000 });
  await page.click(`[data-link-step="${s1.id}"]`); await settle();
  ok(JSON.stringify(await selectedRows()) === JSON.stringify([s1.id]) && (await title()).endsWith('parameter w'), 'the row button opens the same card; a line selects Sketch1');
  await shot('6-param-button');

  await page.setViewportSize({ width: 390, height: 800 }); await page.waitForTimeout(400);
  const box = await card.boundingBox();
  ok(box && box.x >= 0 && box.x + box.width <= 391, 'at 390 px the card stays on the screen: ' + JSON.stringify(box));
  await shot('7-phone');

  // ------------------------------------------------------------- MW.1573: the names of the faces and edges each step follows
  await page.setViewportSize({ width: 1440, height: 900 }); await page.waitForTimeout(300);
  const json2 = await pc(() => {
    const { P, S } = window.partcraft, part = P.newPart('Names');
    const sk1 = S.newSketch(); S.addRect(sk1, [0, 0], [60, 40]);
    const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk1 });
    P.addFeature(part, 'extrude', { sketch: s1.id, depth: 10 });
    return JSON.stringify(part);
  });
  await pc((t) => window.partcraft.openText(t, 'Names.partcraft.json'), json2); await settle();
  await pc(() => {   // a fillet on a top edge, a circle sketched on the top face and cut, a chamfer on the cut's rim
    const { P, S } = window.partcraft, part = window.partcraft.part, ex = part.features[1];
    const e = window.partcraft.regen.edges.find((x) => x.type === 'line' && x.faces.includes(ex.id + '.end'));
    P.addFeature(part, 'fillet', { edges: [{ faces: [...e.faces], at: e.at.map((v) => +v.toFixed(6)) }], r: 2 });
    const c = S.newSketch(); S.addCircle(c, [30, 20], 6);
    const s2 = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: ex.id, face: 'end' }, sketch: c });
    P.addFeature(part, 'extrude', { sketch: s2.id, depth: 4, op: 'cut' });
    window.partcraft.rebuild();
  });
  await settle();
  await pc(() => {
    const { P } = window.partcraft, part = window.partcraft.part, [, ex, , , cut] = part.features;
    const e = window.partcraft.regen.edges.find((x) => x.faces.includes(ex.id + '.end') && x.faces.some((n) => n.startsWith(cut.id + '.')));
    P.addFeature(part, 'chamfer', { edges: [{ faces: [...e.faces], at: e.at.map((v) => +v.toFixed(6)) }], d: 1 });
    window.partcraft.rebuild();
  });
  await settle();
  const G = await pc(() => window.partcraft.part.features.map((f) => ({ id: f.id, name: f.name, status: window.partcraft.regen.results.get(f.id)?.status })));
  const [, ex, fl, sk, cut, ch] = G;
  ok(G.length === 6 && G.every((f) => f.status === 'ok'), 'the second part builds: ' + G.map((f) => f.name + ' ' + f.status).join(', '));
  const names = (owner, target) => page.$$eval(`[data-link-names="${owner.id}>${target.id}"] .pc-links-name`, (b) => b.map((x) => x.textContent.trim()));
  const nameBtn = (owner, target) => page.locator(`[data-link-names="${owner.id}>${target.id}"] .pc-links-name`).first();
  const lit = () => pc(() => { const h = window.partcraft.view.hl; if (!h) return null; if (!h.getMatrixAt) return { type: h.type, count: 0, tris: h.geometry.attributes.position.count / 3 };
    const m = h.matrix.clone(), pos = []; for (let i = 0; i < h.count; i++) { h.getMatrixAt(i, m); pos.push([m.elements[12], m.elements[13], m.elements[14]]); } return { type: h.type, count: h.count, pos }; });
  const settled = async () => { await page.waitForFunction(() => !document.querySelector('.pc-links-name.is-lost') || true); await page.waitForTimeout(900); };

  await openCard(fl); await settled();
  const fn = await names(fl, ex);
  ok(fn.length === 1 && /^Extrude1\.end \| Extrude1\.side:L\d$/.test(fn[0]), 'the fillet’s Extrude1 line shows one edge name: ' + fn.join(' ; '));
  await nameBtn(fl, ex).hover(); await page.waitForTimeout(300);
  const h1 = await lit();
  const at = await pc(() => window.partcraft.part.features[2].edges[0].at);
  // the lit tube lies on the edge the fillet follows: its middle is the stored point (the view's axes may be turned, so lengths are compared)
  const near = (p) => Math.min(...(p || []).map((q) => Math.abs(Math.hypot(...q) - Math.hypot(...at))));
  ok(h1 && h1.count >= 1 && near(h1.pos) < 1e-3, 'pointing at the name lights one edge, at the stored place: ' + JSON.stringify(h1));
  await shot('8-fillet-edge-lit');
  await nameBtn(fl, ex).click(); await page.waitForTimeout(400);
  ok((await nameBtn(fl, ex).getAttribute('aria-pressed')) === 'true' && (await lit())?.count >= 1, 'a click keeps it selected');
  await page.mouse.move(700, 850); await page.waitForTimeout(200);
  ok((await lit())?.count >= 1, 'and lit after the pointer leaves');

  await openCard(sk); await settled();
  ok(JSON.stringify(await names(sk, ex)) === JSON.stringify(['Extrude1.end']), 'the cut’s sketch names the top face: ' + await names(sk, ex));
  await nameBtn(sk, ex).hover(); await page.waitForTimeout(300);
  ok((await lit())?.tris >= 2, 'pointing at it lights the face: ' + JSON.stringify(await lit()));

  await openCard(ch); await settled();
  const c1 = await names(ch, ex), c2 = await names(ch, cut);
  ok(c1.length === 1 && c1[0] === c2[0] && /Extrude1\.end/.test(c1[0]) && /Extrude2\./.test(c1[0]), 'the chamfer’s edge is under both steps: ' + c1 + ' / ' + c2);
  await shot('9-chamfer');

  await openCard(ex); await settled();
  ok(JSON.stringify(await names(fl, ex)) === JSON.stringify(fn) && JSON.stringify(await names(sk, ex)) === '["Extrude1.end"]', 'used by: the fillet with its edge, the sketch with its face: ' + await names(fl, ex) + ' / ' + await names(sk, ex));
  await shot('10-used-by');

  // Copy names
  await h.ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.click('[data-links-copy]'); await page.waitForTimeout(300);
  const clip = await pc(() => navigator.clipboard.readText());
  ok(clip.split('\n').includes(fn[0]) && clip.split('\n').includes('Extrude1.end'), 'Copy names: ' + JSON.stringify(clip));

  // the person names the top face
  await pc(() => {
    const part = window.partcraft.part, ex = part.features[1], f = window.partcraft.regen.faces.find((x) => x.name === ex.id + '.end');
    part.selSets = [{ id: 's1', name: 'Lid', items: [{ k: 'f', ref: { name: f.name, at: f.at.map((v) => +v.toFixed(6)) } }] }];
    window.partcraft.rebuild();
  });
  await settle(); await openCard(sk); await settled();
  ok(JSON.stringify(await names(sk, ex)) === '["Lid (Extrude1.end)"]', 'the card shows the face’s given name: ' + await names(sk, ex));

  // the assistant's reading returns the same names
  const tool = await pc(async (id) => {
    const main = [...document.querySelectorAll('script[src]')].map((x) => x.src).find((n) => /\/partcraft\.js(\?|$)/.test(n)), src = new URL('feature-edit.js', main || new URL('/assets/apps/partcraft/dev/x.js', location.origin)).href;
    const FE = await import(src);
    const got = await FE.TOOL_DEFS.find((d) => d.name === 'feature_get').exec({ part: () => window.partcraft.part, regen: () => window.partcraft.regen, built: async () => {} }, { feature: id });
    return got.needs.map((n) => n.names);
  }, fl.id);
  ok(JSON.stringify(tool[0]) === JSON.stringify([fn[0].replace('Extrude1.end', 'Lid (Extrude1.end)')]) || /Extrude1\.side:L/.test(tool[0]?.[0] || ''), 'feature_get gives the names: ' + JSON.stringify(tool));

  // the sketch loses the line under the fillet's edge: the name is marked lost
  await pc(() => {
    const part = window.partcraft.part, ref = part.features[2].edges[0], sk1 = part.features[0].sketch;
    const id = ref.faces.map((n) => n.split(':')[1]).find(Boolean), old = sk1.entities.find((e) => e.id === id);
    const fresh = structuredClone(old); fresh.id = 'l99'; sk1.entities.splice(sk1.entities.indexOf(old), 1, fresh);
    sk1.constraints = sk1.constraints.filter((c) => !JSON.stringify(c).includes('"' + id + '"'));
    window.partcraft.rebuild();
  });
  await settle(); await openCard(fl); await settled();
  const lost = await names(fl, ex);
  ok(lost.length === 1 && /no longer there/.test(lost[0]) && (await page.locator(`[data-link-names="${fl.id}>${ex.id}"] .is-lost`).count()) === 1, 'the name of a vanished edge is marked lost: ' + lost);
  await shot('11-lost');
  await page.click('[data-links-close]');
  ok((await lit()) === null || (await lit()).count === 0, 'closing the card leaves no kept highlight: ' + JSON.stringify(await lit()));
  // fourteen names, one of them at two places: twelve are listed, the rest open
  await pc(() => {
    const part = window.partcraft.part, ex = part.features[1];
    const edges = Array.from({ length: 14 }, (_, k) => ({ faces: [ex.id + '.end', ex.id + '.side:x' + k], at: [k, 0, 0] }));
    edges.push({ faces: [ex.id + '.end', ex.id + '.side:x0'], at: [99, 0, 0] });
    part.features[2].edges = edges;
    window.partcraft.rebuild();
  });
  await settle(); await openCard(fl); await settled();
  const many = await names(fl, ex);
  ok(many.length === 13 && many[12] === 'and 2 more' && /× 2/.test(many[0]), 'twelve names, “and 2 more”, one with its count: ' + many.join(' ; '));
  await page.click(`[data-link-more="${fl.id}>${ex.id}"]`); await page.waitForTimeout(300);
  ok((await names(fl, ex)).length === 14, 'the rest open: ' + (await names(fl, ex)).length);
  await page.click('[data-links-close]');

  ok(h.problems.length === 0, 'no console or page errors: ' + h.problems.join(' | '));
} catch (err) { await h.failed(err); }
await h.finish();

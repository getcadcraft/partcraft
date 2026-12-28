/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-sketch-across.mjs — 0.16 MW.1250 on https://getcadcraft.com/lab/partcraft with the mouse and keyboard: Project copies
 * the curves of another sketch (following it, or as a fixed copy with Follow unticked), and Trim and Extend cut against them.
 *   node tools/partcraft-test/browser-sketch-across.mjs [--state <file>] [--out <dir>]     (the mesh kernel, which ships as the default)
 */
// gpu-with: public_html/assets/apps/partcraft/dev
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { state } = cliArgs();
const h = await startHarness({ state, out: path.join(REPO, 'tmp/mw1250/shots'), exact: false });   // the shipped default kernel
const { page, ok, pc, built, tool, shot, problems } = h;
const wait = (ms) => page.waitForTimeout(ms);

const view = async () => { await pc(() => window.partcraft.editor.setView({ cx: 22, cy: 14, s: 10 })); await wait(150); };
const at = (u, v) => pc(([a, b]) => { const E = window.partcraft.editor, r = E.canvas.getBoundingClientRect(), p = E.toScreen([a, b]); return [r.left + p[0], r.top + p[1]]; }, [u, v]);
/** Move to a sketch position, `dx, dy` pixels off it. */
const move = async (u, v, dx = 4, dy = -3) => { const [x, y] = await at(u, v); await page.mouse.move(x + dx, y + dy, { steps: 4 }); await wait(60); };
const click = async (u, v, dx, dy) => { await move(u, v, dx, dy); await page.mouse.down(); await page.mouse.up(); await wait(200); };
const key = async (k) => { await page.keyboard.press(k); await wait(100); };
const snap = () => pc(() => { const s = window.partcraft.editor.snapAt; return s ? { xy: s.xy, ref: s.ref || null, on: s.on || null, other: s.other || null } : null; });
const status = async () => (await page.textContent('[data-status]')).trim();
const open = () => pc(() => { const C = window.partcraft, f = C.part.features.find((x) => x.id === C.editing); return JSON.parse(JSON.stringify({ name: f.name, id: f.id, sketch: f.sketch })); });
const lineStart = async () => { const { sketch: s } = await open(); const l = s.entities.filter((e) => e.type === 'line').at(-1); const p = s.entities.find((e) => e.id === l.p1); return { l, xy: [p.x, p.y], tied: s.constraints.filter((c) => c.refs.includes(l.p1)).length }; };
const newSketch = async (plane) => {
  await page.click(`[data-plane="${plane}"]`);
  await tool('sketch');
  await page.waitForFunction(() => window.partcraft.mode === 'sketch');
  await wait(400);
  await view();
};
const exit = async () => { await tool('exit-sketch'); await page.waitForFunction(() => window.partcraft.mode === 'model'); await built(); await wait(300); };
/** A sketch on a plane given as numbers, opened (set-up only: the drawing in it is by the mouse). */
const sketchOn = async (plane) => {
  const id = await pc((p) => { const C = window.partcraft, part = C.part; const f = C.P.addFeature(part, 'sketch', { plane: p, sketch: C.S.newSketch() }); return f.id; }, plane);
  await pc(async () => { const C = window.partcraft; await C.openText(C.P.toJSON(C.part), 'T.partcraft.json'); });
  await built();
  await pc((i) => window.partcraft.editSketch(i), id);
  await page.waitForFunction(() => window.partcraft.mode === 'sketch');
  await wait(400);
  await view();
};

const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;
const ents = async (type) => (await open()).sketch.entities.filter((e) => e.type === type);
const pt = async (id) => { const p = (await open()).sketch.entities.find((e) => e.id === id); return [p.x, p.y]; };
const hover = () => pc(() => { const q = window.partcraft.editor.otherHover; return q ? { kind: q.shape.kind, sketch: q.sketch, entity: q.entity } : null; });
const project = async () => { if (await pc(() => window.partcraft.editor.tool === 'project')) return; await page.click('[data-sketch-menu] > summary'); await page.click('[data-sketch-menu] [data-cmd="tool-project"]'); await page.waitForFunction(() => window.partcraft.editor.tool === 'project'); await wait(150); };
const undo = async () => { await page.keyboard.press('Control+z'); await wait(500); };
const edit = async (id) => { await pc((i) => window.partcraft.editSketch(i), id); await page.waitForFunction(() => window.partcraft.mode === 'sketch'); await wait(500); await view(); };

await page.click('[data-cmd="new"]');
if (await page.$('dialog[open]')) await page.click('dialog[open] button[data-key="discard"]');
await page.waitForFunction(() => window.partcraft.part.features.length === 0);

console.log('\n== sketch 1 on the top plane: a circle and a slanted line');
await newSketch('top');
await key('c'); await click(30, 30, 0, 0); await click(36, 30, 0, 0); await key('Escape');
await key('l'); await click(0, -5, 0, 0); await click(16, 25, 0, 0); await key('Escape'); await key('Escape');
const s1 = await open();
const circle = s1.sketch.entities.find((e) => e.type === 'circle'), slant = s1.sketch.entities.find((e) => e.type === 'line');
ok(!!circle && near(circle.r, 6) && !!slant, 'Sketch 1 drawn: a circle of radius 6 and a slanted line');
await exit();

console.log('\n== sketch 2 on a plane 20 mm above: Project');
await sketchOn({ kind: 'fixed', n: [0, 1, 0], o: [0, 20, 0] });
const s2 = (await open()).id;
await key('l');
ok(!(await page.isVisible('[data-sketch-follow]')), 'the Follow tick is not on the sketch bar with the Line tool');
await key('Escape');
await project();
ok(await page.isVisible('[data-sketch-follow]') && (await page.getAttribute('[data-sketch-follow]', 'aria-pressed')) === 'true', 'Project: Follow is on the sketch bar, ticked');
ok(/Curves of the other sketches you can see can be clicked too/.test(await status()), `the hint says so ("${await status()}")`);
await move(36, 30, 0, 0);
let hv = await hover();
ok(hv?.kind === 'circle' && hv.entity === circle.id, 'the circle of Sketch 1 lights up under the pointer ' + JSON.stringify(hv));
await shot('1-project-hover');
await click(36, 30, 0, 0);
let got = await ents('circle');
ok(got.length === 1 && near(got[0].r, 6) && got[0].src?.entity === circle.id && got[0].src.sketch === s1.id && /follows that sketch/.test(await status()), `a projected circle, tied to Sketch 1 ("${await status()}")`);
await page.click('[data-sketch-follow]'); await wait(150);
ok((await page.getAttribute('[data-sketch-follow]', 'aria-pressed')) === 'false' && /fixed copy/.test(await status()), 'Follow unticked, said in the status line');
await click(36, 30, 0, 0);
got = await ents('circle');
ok(got.length === 2 && got.filter((e) => e.src).length === 1 && /fixed copy/.test(await status()), 'the second is a plain circle with no tie');
await undo();
ok((await ents('circle')).length === 1, 'one Undo takes the plain circle out');
await project();
await click(36, 30, 0, 0);
ok((await ents('circle')).filter((e) => !e.src).length === 1, 'put in again');
await move(8, 10, 0, 0);
ok((await hover())?.kind === 'line', 'the slanted line lights up too');
await page.click('[data-sketch-follow]'); await wait(150);
await click(8, 10, 0, 0);
ok((await ents('line')).some((e) => e.src?.entity === slant.id), 'the slanted line is projected and follows');
await undo();
await shot('2-projected');
await key('Escape');
await exit();

console.log('\n== change the diameter in sketch 1');
await edit(s1.id);
await project();
await move(36, 30, 0, 0);
ok(!(await hover()) && (await pc(() => window.partcraft.editor.otherCurves().length)) === 0, 'Sketch 2 is later in the history: nothing of it is offered in Sketch 1');
await key('Escape');
await key('d'); await click(36, 30, 0, 0); await click(42, 40, 0, 0);
await page.keyboard.type('16'); await page.keyboard.press('Enter'); await wait(600);
ok(near((await ents('circle'))[0].r, 8), 'Sketch 1: the circle is now 16 across (' + (await ents('circle'))[0].r + ')');
await key('Escape');
await exit();
await edit(s2);
got = await ents('circle');
ok(near(got.find((e) => e.src)?.r, 8) && near(got.find((e) => !e.src)?.r, 6), 'Sketch 2: the followed circle is 16 across, the fixed copy still 12 ' + JSON.stringify(got.map((e) => [e.r, !!e.src])));
await shot('3-followed');

console.log('\n== Trim and Extend against sketch 1');
await pc(async (i) => { const C = window.partcraft, f = C.part.features.find((x) => x.id === i); f.sketch = C.S.newSketch(); }, s2);
await exit(); await edit(s2);
await key('l'); await click(-5, 10, 0, 0); await click(25, 10, 0, 0); await key('Escape'); await key('Escape');
await key('l'); await click(52, 30, 0, 0); await click(45, 30, 0, 0); await key('Escape'); await key('Escape');
ok((await ents('line')).length === 2, 'two lines drawn in Sketch 2');
await key('t');
ok(/It also works against the curves of the other sketches you can see/.test(await status()), `Trim's hint says so ("${await status()}")`);
await move(20, 10, 0, 0);
await shot('4-trim-preview');
await click(20, 10, 0, 0);
let lines = await ents('line');
let end = await pt(lines[0].p2);
ok(near(end[0], 8) && near(end[1], 10) && !(await open()).sketch.constraints.some((c) => c.type === 'coincident'), `trimmed at the crossing with Sketch 1's line (${end})`);
await shot('5-trimmed');
await key('e');
ok(/other sketches you can see/.test(await status()), 'Extend\'s hint says so');
await click(46, 30, 0, 0);
lines = await ents('line');
end = await pt(lines[1].p2);
ok(near(end[0], 38) && near(end[1], 30), `extended on to Sketch 1's circle (${end}, ${await status()})`);
await shot('6-extended');
await undo();
ok(near((await pt((await ents('line'))[1].p2))[0], 45), 'one Undo takes the Extend back');
await undo();
ok(near((await pt((await ents('line'))[0].p2))[0], 25), 'one more takes the Trim back');
await key('Escape');
await exit();
await edit(s1.id);
ok((await ents('circle')).length === 1 && near((await ents('circle'))[0].r, 8) && (await ents('line')).length === 1, 'Sketch 1 is untouched');
await exit();

console.log('\n== hide sketch 1');
await page.click(`[data-sk-hide="${s1.id}"]`); await wait(300);
await edit(s2);
await project();
await move(38, 30, 0, 0);
ok(!(await hover()) && (await pc(() => window.partcraft.editor.otherCurves().length)) === 0 && !/other sketches you can see/.test(await status()), 'hidden: nothing is offered and the hint does not speak of it');
await key('e'); await click(46, 30, 0, 0);
ok(near((await pt((await ents('line'))[1].p2))[0], 45) && /nothing for that end/.test(await status()), 'hidden: Extend finds nothing');
await key('Escape');
await exit();
await page.click(`[data-sk-hide="${s1.id}"]`); await wait(300);

console.log('\n== sketch 3 on the front plane');
await newSketch('front');
await project();
await move(33, 0, 0, 0);
hv = await hover();
ok(hv?.kind === 'line' && hv.entity === circle.id, 'the circle seen edge on is offered as a line ' + JSON.stringify(hv));
await click(33, 0, 0, 0);
lines = await ents('line');
const a = lines.length ? await pt(lines[0].p1) : [0, 0], b = lines.length ? await pt(lines[0].p2) : [0, 0];
ok(lines.length === 1 && near(Math.abs(a[0] - b[0]), 16) && near(a[0] + b[0], 60) && near(a[1], 0) && lines[0].src?.entity === circle.id, `a line 16 long, the circle edge on (${a} → ${b})`);
await shot('7-front');
await key('Escape');
await exit();

ok(!problems.length, 'no page errors ' + problems.join(' | '));
await h.finish();

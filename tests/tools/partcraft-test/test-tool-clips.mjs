#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-tool-clips.mjs — MW.1651: every sketch tool and arc method has its own moving picture, and the player does what it says.
 *   node tools/partcraft-test/test-tool-clips.mjs
 */
import path from 'node:path'; import fs from 'node:fs'; import { fileURLToPath, pathToFileURL } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const APP = path.join(REPO, 'public_html/assets/apps/partcraft/dev');
const imp = (f) => import(pathToFileURL(path.join(APP, f)).href);
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + d + ')' : '')); } };

// a page just big enough for the player, with a clock and frames we turn ourselves
let clock = 0, frames = [], cancelled = 0;
const node = (tag) => ({
  tag, attrs: {}, kids: [], textContent_: '', dataset: {}, isConnected: true,
  setAttribute(k, v) { this.attrs[k] = String(v); }, append(...k) { this.kids.push(...k); },
  set textContent(v) { this.textContent_ = v; this.kids = []; }, get textContent() { return this.textContent_; },
});
const listeners = {};
globalThis.document = { hidden: false, createElementNS: (_n, t) => node(t), createElement: node, getElementById: () => null, head: node('head'), addEventListener: (e, f) => { listeners[e] = f; } };
globalThis.requestAnimationFrame = (f) => { frames.push(f); return frames.length; };
globalThis.cancelAnimationFrame = () => { frames = []; cancelled++; };
globalThis.performance = { now: () => clock };

const D = await imp('tool-clips-data.js');
const P = await imp('tool-clips.js');
const WD = await imp('tool-clips-words.js');
const { CMD_TOOLS } = await imp('sketch-draw-shapes.js');
const { CMD_METHOD } = await imp('sketch-arcs.js');
const { COMMANDS } = await imp('input-partcraft.js');
const src = fs.readFileSync(path.join(APP, 'toolbar-ui.js'), 'utf8');
const lit = /const SKETCH_TOOLS = \{([\s\S]*?)\.\.\.SHAPE_TOOLS/.exec(src)[1];
const base = [...lit.matchAll(/'(tool-[a-z0-9-]+)':/g)].map((m) => m[1]);

const want = [...new Set([...base, ...Object.keys(CMD_TOOLS), ...Object.keys(CMD_METHOD)])];
const missing = want.filter((c) => !D.CLIPS[c]);
ok(base.length >= 30, 'read the tool table of toolbar-ui.js', base.length);
ok(!missing.length, `every one of the ${want.length} tools and arc methods has a picture`, missing.join(' '));
const extra = Object.keys(D.CLIPS).filter((c) => !want.includes(c));
ok(!extra.length, 'no picture for a tool that does not exist', extra.join(' '));
const inRegistry = (c) => COMMANDS.some((x) => x.sel === `[data-cmd="${c}"]`);
ok(want.every(inRegistry), 'every tool has a registry entry (name and icon)', want.filter((c) => !inRegistry(c)).join(' '));
ok(new Set(Object.values(D.CLIPS)).size === Object.keys(D.CLIPS).length, 'no two tools share a script object');
const shapesOnly = (c) => JSON.stringify([c.given, c.steps.map((s) => [s.do, s.at, s.add])]);
const seen = new Map(); const twins = [];
for (const c of Object.values(D.CLIPS)) { const k = shapesOnly(c); if (seen.has(k)) twins.push(seen.get(k) + '=' + c.id); else seen.set(k, c.id); }
ok(!twins.length, 'no two pictures are the same', twins.join(' '));
ok(Object.values(D.CLIPS).every((c) => D.GROUPS.includes(c.group)), 'every picture is in a group of the guide');

const inBox = (x, y) => x >= 0 && x <= P.W && y >= 0 && y <= P.H;
function points(s) {
  const p = s.p, out = [];
  const round = (x, y, rx, ry, a0, a1) => { for (let i = 0; i <= 60; i++) { const a = (a0 + (a1 - a0) * i / 60) * Math.PI / 180; out.push([x + rx * Math.cos(a), y - ry * Math.sin(a)]); } };
  if (s.t === 'c') round(p[0], p[1], p[2], p[2], 0, 360);
  else if (s.t === 'a') round(p[0], p[1], p[2], p[2], p[3], p[4]);
  else if (s.t === 'e') round(p[0], p[1], p[2], p[3], ...(s.arc || [0, 360]));
  else if (s.t === 'card') out.push([p[0], p[1]], [p[0] + p[2], p[1] + p[3]]);
  else for (let i = 0; i < p.length; i += 2) out.push([p[i], p[i + 1]]);
  return out;
}
const SOLID = (s) => !s.d && !s.g && !['card', 'part'].includes(s.t);
const bad = { click: [], solid: [], box: [], words: [], shape: [], topic: [] };
for (const c of Object.values(D.CLIPS)) {
  if (!c.steps.some((s) => s.do === 'click' || s.do === 'drag')) bad.click.push(c.id);
  // something a step drew (not only what was given) is solid at the end
  const end = P.shapesAfter(c, c.steps.length);
  if (!end.some((s) => SOLID(s) && !c.given.includes(s))) bad.solid.push(c.id);
  for (const s of [...c.given, ...c.steps.flatMap((q) => [...(q.add || []), ...(q.pre || [])])]) {
    if (!points(s).every(([x, y]) => Number.isFinite(x) && Number.isFinite(y) && inBox(x, y))) bad.box.push(c.id + ':' + s.t);
  }
  for (const s of c.steps) {
    if (!WD.TC_EN['toolclips.step.' + s.say]) bad.words.push(c.id + ':' + s.say);
    if (s.at && !inBox(...s.at)) bad.box.push(c.id + ':at');
    for (const id of s.off || []) if (![...c.given, ...c.steps.flatMap((q) => q.add || [])].some((q) => q.id === id)) bad.shape.push(c.id + ':off ' + id);
  }
  const file = path.join(APP, 'help', c.topic + '.md');
  if (!fs.existsSync(file)) bad.topic.push(c.id + ':' + c.topic);
  else if (c.at) {
    const slugs = fs.readFileSync(file, 'utf8').split('\n').filter((l) => /^##+ /.test(l)).map((l) => l.replace(/^#+ /, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));
    if (!slugs.includes(c.at)) bad.topic.push(c.id + ':#' + c.at);
  }
}
ok(!bad.click.length, 'every script has a click or a drag', bad.click.join(' '));
ok(!bad.solid.length, 'every script ends with a solid shape it drew', bad.solid.join(' '));
ok(!bad.box.length, 'every point is inside the picture', bad.box.join(' '));
ok(!bad.words.length, 'every step has words', bad.words.join(' '));
ok(!bad.shape.length, 'every removed shape exists', bad.shape.join(' '));
ok(!bad.topic.length, 'every Read more link has its help topic and heading', bad.topic.join(' '));
const used = new Set(Object.values(D.CLIPS).flatMap((c) => c.steps.map((s) => 'toolclips.step.' + s.say)));
const idle = Object.keys(WD.TC_EN).filter((k) => k.startsWith('toolclips.step.') && !used.has(k));
ok(!idle.length, 'no step words are left over', idle.join(' '));

// the still form: as many numbered marks as the script has clicks
let marksOk = true; const marksBad = [];
for (const c of Object.values(D.CLIPS)) {
  const svg = node('svg');
  P.drawClip(svg, c, { reduced: true });
  const all = [], walk = (n) => { all.push(n); n.kids.forEach(walk); };
  walk(svg);
  const n = all.filter((k) => k.attrs.class === 'tcl-mark').length, clicks = c.steps.filter((s) => s.do === 'click' || s.do === 'drag').length;
  if (n !== clicks) { marksOk = false; marksBad.push(c.id); }
}
ok(marksOk, 'the still form numbers every click', marksBad.join(' '));

// the timeline: at step k's time exactly the shapes of k steps are there
const late = [];
for (const c of Object.values(D.CLIPS)) {
  const line = P.timeline(c);
  line.steps.forEach((s, k) => {
    const before = P.stateAt(c, s.event - 1, line).shapes, after = P.stateAt(c, s.event + 1, line).shapes;
    if (JSON.stringify(before) !== JSON.stringify(P.shapesAfter(c, k)) || JSON.stringify(after) !== JSON.stringify(P.shapesAfter(c, k + 1))) late.push(c.id + ':' + k);
  });
  if (line.total <= line.steps.at(-1).event + 900) late.push(c.id + ':no hold');
}
ok(!late.length, 'each step\'s shapes appear at its time, and the result is held', late.slice(0, 5).join(' '));

// frames: one loop for what is shown, none when stopped or hidden
const svg = node('svg');
P.playClip(svg, D.CLIPS['tool-line'], { label: 'x' });
ok(frames.length === 1 && P.playingCount() === 1 && svg.attrs['aria-label'] === 'x', 'playing asks for one frame');
const count = () => { const all = [], walk = (n) => { all.push(n); n.kids.forEach(walk); }; walk(svg); return all.filter((n) => /tcl-shape|tcl-point/.test(n.attrs.class || '')).length; };
const at0 = count();
for (clock = 100; clock < 3000; clock += 100) frames.splice(0).forEach((f) => f());
ok(count() > at0, 'the shape count grows over the first seconds', at0 + ' ' + count());
document.hidden = true; listeners.visibilitychange(); ok(frames.length === 0, 'a hidden tab stops the loop');
document.hidden = false; listeners.visibilitychange(); ok(frames.length === 1, 'and starts it again');
P.stopClip(svg);
ok(frames.length === 0 && P.playingCount() === 0, 'stopped: no frame is asked for');
P.playClip(node('svg'), D.CLIPS['tool-rect'], { reduced: true });
ok(frames.length === 0 && P.playingCount() === 0, 'reduced motion: no frame at all');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

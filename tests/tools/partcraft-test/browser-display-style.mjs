#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: public_html/assets/apps/partcraft/dev public_html/assets/scripts public_html/assets/vendor/manifold-3d
/**
 * browser-display-style.mjs — 0.16 ORS4.33 on https://getcadcraft.com/lab/partcraft: View > Shaded with edges / Shaded, no edges / Hidden line /
 * Wireframe / See-through. A box in the isometric view; each style is chosen with a real click on the View menu; the pixels in the middle of a
 * face say what is drawn (the face color, the background, a see-through mix) and the edges are looked for along the outline; a click in the
 * middle of the box picks its face in every style (picking is unchanged).
 * MW.1545 (tangentEdges below): View > Tangent edges on a block with one filleted edge and a cylinder with a filleted foot, with the mesh
 * kernel and with Exact Solids: the edge numbers drawn Shown and Hidden, hover and click on a hidden edge, wireframe and hidden line, an
 * assembly of two, and the choice kept over a reload.
 *   node tools/partcraft-test/browser-display-style.mjs [--state <file>] [--out <dir>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startHarness, cliArgs } from './browser-harness.mjs';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { state, out } = cliArgs();
const h = await startHarness({ state, out: process.argv.includes('--out') ? out : path.join(REPO, 'tmp/ors433/shots'), exact: false });
fs.mkdirSync(h.OUT, { recursive: true });
const { page, ok, pc, shot } = h;
const part = { format: 'partcraft', version: 2, name: 'Block', units: 'mm', resolution: 64, seq: 3, rollback: null, features: [{ id: 'f1', type: 'shape', kind: 'box', name: 'Box1', plane: { kind: 'base', name: 'top' }, at: [0, 0], op: 'add', length: 60, width: 40, height: 30, centred: false }] };
const style = async (cmd) => { await page.evaluate((c) => { const m = [...document.querySelectorAll('details.pc-menu')].find((d) => d.querySelector(`[data-cmd="${c}"]`)); m.open = true; m.querySelector(`[data-cmd="${c}"]`).click(); m.open = false; }, cmd); await page.waitForTimeout(250); };
/** What the render says: the center pixel of the canvas and how many pixels differ from the background (edge lines count). */
const look = () => pc(() => {
  const v = window.partcraft.view; v.render();
  const c = v.canvas, g = document.createElement('canvas'); g.width = c.width; g.height = c.height;
  const x = g.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0);
  const d = x.getImageData(0, 0, g.width, g.height).data, cx = Math.floor(g.width / 2), cy = Math.floor(g.height / 2);
  const px = (X, Y) => { const i = (Y * g.width + X) * 4; return [d[i], d[i + 1], d[i + 2]]; };
  const bg = px(4, 4); let diff = 0, dark = 0;
  for (let i = 0; i < d.length; i += 4) { if (Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) > 24) diff++; if (d[i] + d[i + 1] + d[i + 2] < 150) dark++; }
  return { mid: px(cx, cy), bg, diff, dark, style: c.dataset.displayStyle, meshVisible: v.mesh.visible, edgesVisible: v.edges.visible };
});
const dist = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
/** MW.1545. The parts are written by the script language and the mesh kernel in node, so a fillet's edge is named the way the app names it. */
async function tangentParts() {
  const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
  const I18N = await import(DEV + 'i18n.js');
  I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
  const SC = await import(DEV + 'script.js'), K = await import(DEV + 'kernel.js'), A = await import(DEV + 'assembly.js');
  const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
  const M = await Module(); M.setup();
  const base = 'pcscript 1\npart "Block"\nsketch S1\n  on top\n  point p1 0, 0\n  point p2 40, 0\n  point p3 40, 30\n  point p4 0, 30\n  line l1 p1 p2\n  line l2 p2 p3\n  line l3 p3 p4\n  line l4 p4 p1\nextrude E1\n  sketch S1\n  depth 20\n';
  const fillet = (part, id, e, r) => part.features.push({ id, type: 'fillet', name: id, edges: [{ faces: e.faces, at: e.at }], r });
  const block = SC.scriptToPart(base).part;
  fillet(block, 'f3', K.regenerate(block, M).edges.find((e) => Math.abs(e.a[1] - e.b[1]) > 10 && Math.abs(e.a[0] - 40) < 1e-6 && Math.abs(e.a[2]) < 1e-6), 5);   // the upright edge that faces the isometric view
  const cyl = SC.scriptToPart(base + 'sketch S2\n  on face E1 end\n  point c 20, 15\n  circle c1 c 8\nextrude E2\n  sketch S2\n  depth 10\n').part;
  fillet(cyl, 'f5', K.regenerate(cyl, M).edges.find((e) => e.faces.includes('f4.side:c1') && e.faces.includes('f2.end')), 3);
  const asm = A.newAssembly('Two');
  const first = A.insertPart(asm, JSON.parse(JSON.stringify(block)));
  A.insertPart(asm, null, { pid: first.part });
  asm.instances.forEach((i, k) => { i.place = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 60 * k, 0, 0, 1]; });
  return { block: JSON.stringify(block), cyl: JSON.stringify(cyl), asm: A.toJSON(asm) };
}

/** The edge numbers drawn and, of the build, the ones whose two faces are a round (cylinder or torus) and something else. */
const edgesNow = () => pc(() => {
  const w = window.partcraft, r = w.regen, v = w.view;
  const type = (n) => r.faces.find((f) => f.name === n).type;
  const round = r.edges.map((e, i) => ({ i, t: e.faces.map(type), f: e.faces, type: e.type }));
  return { drawn: [...new Set(v.edgeOfSeg)].sort((a, b) => a - b), all: [...new Set(v.pickLines().of)].sort((a, b) => a - b), edges: round, segs: v.edges.geometry.attributes.position.count / 2 };
});
const ticked = () => page.$eval('[data-cmd="view-tangent-edges"]', (b) => b.getAttribute('aria-checked'));
const openPart = async (text) => { await pc((t) => window.partcraft.openText(t, 'T.partcraft.json'), text); await pc(() => window.partcraft.built()); await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit?.(); }); await page.waitForTimeout(300); };
const gone = (on, off) => on.drawn.filter((i) => !off.drawn.includes(i));
const toggle = () => style('view-tangent-edges');

async function blockChecks(parts, kernel) {
  await openPart(parts.block);
  if (await ticked() !== 'true') await toggle();
  const on = await edgesNow();
  await toggle();
  const off = await edgesNow(); await shot('tangent-' + kernel + '-hidden');
  const g = gone(on, off);
  console.log('   ' + kernel + ': ' + on.drawn.length + ' edges drawn Shown, ' + off.drawn.length + ' Hidden, left out ' + g.join(','));
  ok(g.length === 2 && g.every((i) => { const e = on.edges[i]; return e.t.includes('cylinder') && e.t.includes('plane') && e.type === 'line'; }) && off.drawn.length === on.drawn.length - 2, kernel + ' (a): Hidden leaves out exactly the two edges where the fillet meets the flat faces (' + g.map((i) => on.edges[i].f.join('|')).join(' ; ') + ')');
  ok(off.all.length === on.drawn.length, kernel + ': every edge can still be picked (' + off.all.length + ')');
  ok(await ticked() === 'false', kernel + ': the menu tick is off');
  return g;
}

async function tangentEdges() {
  const parts = await tangentParts();
  const g = await blockChecks(parts, 'mesh');
  // (c) hover and click where a hidden edge lies
  const at = await pc((want) => {
    const v = window.partcraft.view, { lines, of } = v.pickLines(), p = lines.geometry.attributes.position, r = v.canvas.getBoundingClientRect();
    for (const e of want) for (let s = 0; s < of.length; s++) {
      if (of[s] !== e) continue;
      const q = v.box.min.clone().set((p.getX(2 * s) + p.getX(2 * s + 1)) / 2, (p.getY(2 * s) + p.getY(2 * s + 1)) / 2, (p.getZ(2 * s) + p.getZ(2 * s + 1)) / 2);
      const n = q.clone().project(v.camera), x = r.left + (n.x + 1) / 2 * r.width, y = r.top + (1 - n.y) / 2 * r.height;
      const hit = v.pickAt(x, y, {});
      if (hit?.kind === 'edge' && hit.edge === e) return { x, y, e };
    }
    return null;
  }, g);
  ok(!!at, 'mesh (c): a point on a hidden tangent edge picks that edge');
  if (at) {
    await page.mouse.move(at.x - 3, at.y - 3); await page.mouse.move(at.x, at.y); await page.waitForTimeout(200);
    ok(await pc(() => !!window.partcraft.view.hover), 'mesh (c): the hidden edge lights up under the pointer'); await shot('tangent-hover');
    await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(250);
    const p = await pc(() => { const k = window.partcraft.pick; return k ? { kind: k.kind, edge: k.edge } : null; });
    ok(p?.kind === 'edge' && p.edge === at.e, 'mesh (c): a click selects it (' + JSON.stringify(p) + ')'); await shot('tangent-selected');
    await page.keyboard.press('Escape'); await page.mouse.move(5, 5); await page.waitForTimeout(200);
  }
  // (d) hidden line and wireframe follow
  for (const [cmd, nm] of [['view-style-hidden', 'hidden line'], ['view-style-wire', 'wireframe']]) {
    await style(cmd); const off = await look(), so = await edgesNow(); await shot('tangent-' + nm.replace(' ', '-') + '-hidden');
    await toggle(); const on = await look(), sn = await edgesNow(); await toggle();
    ok(so.drawn.length === sn.drawn.length - 2 && off.diff < on.diff - 100, 'mesh (d): ' + nm + ' follows the setting (' + off.diff + ' drawn pixels Hidden, ' + on.diff + ' Shown)');
  }
  await style('view-style-shaded');
  // (b) the filleted foot of a cylinder
  await openPart(parts.cyl);
  const off = await edgesNow(); await shot('tangent-cyl-hidden'); await toggle(); const on = await edgesNow(); await toggle();
  const rings = gone(on, off), top = on.edges.find((e) => e.f.includes('f4.end'));
  ok(rings.length === 2 && rings.every((i) => on.edges[i].type === 'circle' && on.edges[i].t.includes('torus')) && off.drawn.includes(top.i), 'mesh (b): the two rings of the foot fillet go, the top circle of the cylinder stays (' + rings.map((i) => on.edges[i].f.join('|')).join(' ; ') + ')');
  // (g) the choice is kept over a reload
  await h.open(); await page.waitForTimeout(300);
  ok(await pc(() => window.partcraft.settings.tangentHidden === true && window.partcraft.view.hideTangent === true) && await ticked() === 'false', '(g): after a reload Tangent edges are still hidden');
  // (e) an assembly of two
  const asmState = () => pc(() => {
    const w = window.partcraft, b = w.view.batches[0], build = [...w.asmBuilds.values()][0];
    const smooth = build.edges.map((e, i) => ({ i, t: e.faces.map((n) => build.faces.find((f) => f.name === n).type), type: e.type })).filter((e) => e.type === 'line' && e.t.includes('cylinder') && e.t.includes('plane')).map((e) => e.i);
    const all = [...b.data.segEdge].filter((i) => i >= 0);
    return { copies: b.recs.length, batches: w.view.batches.length, segs: b.edges.geometry.attributes.position.count / 2, all: all.length, less: all.filter((i) => !smooth.includes(i)).length, smooth: smooth.length };
  });
  await pc((t) => window.partcraft.openText(t, 'Two.partcraft-asm.json'), parts.asm);
  await pc(() => window.partcraft.asmBuilt()); await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit?.(); }); await page.waitForTimeout(500);
  const a1 = await asmState(); await shot('tangent-asm-hidden');
  ok(a1.copies === 2 && a1.smooth === 2 && a1.less < a1.all && a1.segs === a1.less, 'mesh (e): both copies of an assembly are drawn without the tangent edges ' + JSON.stringify(a1));
  await toggle(); const a2 = await asmState(); await shot('tangent-asm-shown');
  ok(a2.segs === a2.all, 'mesh (e): Shown again, every line is back ' + JSON.stringify(a2));
  await toggle(); ok((await asmState()).segs === a1.less, 'mesh (e): and Hidden again');
  // (f) the same block with Exact Solids
  await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); p.on = { ...(p.on || {}), 'exact-solids': true }; localStorage.setItem(k, JSON.stringify(p)); });
  await h.open(); await openPart(parts.block);
  await page.waitForFunction(() => window.partcraft.regen?.bodies && window.partcraft.regen.stats?.method, null, { timeout: 60000 }).catch(() => {});
  const method = await pc(() => window.partcraft.regen.stats?.method || null);
  ok(!!method, '(f): the block was built by Exact Solids (method ' + method + ')');
  await blockChecks(parts, 'exact-solids');
  const hid = await pc(() => {   // hidden bodies go through the same drawing: their edges leave both the drawn lines and the pickable ones
    const v = window.partcraft.view, first = v.edgeOfSeg[0], before = new Set(v.edgeOfSeg).size;
    v.setHidden({ faces: new Set(), edges: new Set([first]) });
    const out = { before, drawn: new Set(v.edgeOfSeg).size, pick: new Set(v.pickLines().of).size };
    v.setHidden(null);
    return { ...out, after: new Set(v.edgeOfSeg).size };
  });
  ok(hid.drawn === hid.before - 1 && hid.pick === hid.before + 1 && hid.after === hid.before, 'with something of a body hidden the tangent edges stay undrawn ' + JSON.stringify(hid));
  await toggle();
  ok(await ticked() === 'true' && await pc(() => !window.partcraft.view.fullEdges), 'Shown again at the end: every edge drawn');
  await pc(() => { const k = 'cc-addons:partcraft', p = JSON.parse(localStorage.getItem(k) || '{}'); if (p.on) delete p.on['exact-solids']; localStorage.setItem(k, JSON.stringify(p)); });
}
try {
  await pc((t) => window.partcraft.openText(t, 'T.partcraft.json'), JSON.stringify(part)); await pc(() => window.partcraft.built());
  await pc(() => { window.partcraft.view.view('iso'); window.partcraft.view.fit?.(); }); await page.waitForTimeout(300);
  const cmds = await page.$$eval('[data-cmd^="view-style-"]', (b) => b.map((x) => x.dataset.cmd + ':' + x.textContent.trim()).join(' | '));
  console.log('   ' + cmds);
  ok(/view-style-shaded:Shaded with edges/.test(cmds) && /view-style-wire:Wireframe/.test(cmds) && /view-style-hidden:Hidden line/.test(cmds) && /view-style-see:See-through/.test(cmds) && /view-style-plain:Shaded, no edges/.test(cmds), 'the View menu lists the five display styles');
  const A = await look(); await shot('style-1-shaded');
  ok(A.style === 'shaded' && dist(A.mid, A.bg) > 40 && A.meshVisible && A.edgesVisible, 'Shaded with edges: the face is drawn (' + A.mid + ' on ' + A.bg + ')');
  await style('view-style-plain'); const B = await look(); await shot('style-2-plain');
  ok(B.style === 'plain' && !B.edgesVisible && B.dark < A.dark, 'Shaded, no edges: no edge lines (' + B.dark + ' dark pixels, were ' + A.dark + ')');
  await style('view-style-wire'); const W = await look(); await shot('style-3-wire');
  ok(W.style === 'wire' && !W.meshVisible && dist(W.mid, W.bg) < 12 && W.edgesVisible && W.dark > 100, 'Wireframe: the face is not drawn (middle = background) and the edges are (' + W.dark + ' dark pixels)');
  await style('view-style-hidden'); const H1 = await look(); await shot('style-4-hidden');
  ok(H1.style === 'hidden' && dist(H1.mid, H1.bg) < 12 && H1.dark > 100 && H1.dark < W.dark, 'Hidden line: faces hide the back edges without being drawn (' + H1.dark + ' dark pixels < ' + W.dark + ' of the wireframe)');
  await style('view-style-see'); const S = await look(); await shot('style-5-see');
  ok(S.style === 'see' && dist(S.mid, S.bg) > 6 && dist(S.mid, S.bg) < dist(A.mid, A.bg) - 10, 'See-through: the face is a lighter mix (' + S.mid + ' between ' + S.bg + ' and ' + A.mid + ')');
  // picking is unchanged in every style
  for (const [cmd, nm] of [['view-style-wire', 'wireframe'], ['view-style-hidden', 'hidden line'], ['view-style-see', 'see-through'], ['view-style-shaded', 'shaded']]) {
    await style(cmd);
    const hit = await pc(() => { const v = window.partcraft.view, r = v.canvas.getBoundingClientRect(), p = v.pickAt(r.left + r.width / 2, r.top + r.height / 2, {}); return p ? p.kind : null; });
    ok(hit === 'face', 'picking in ' + nm + ': the middle of the box picks a face (' + hit + ')');
  }
  // a rebuild keeps the style
  await style('view-style-wire'); await pc(() => window.partcraft.part && window.partcraft.regen && window.partcraft.commit?.call); 
  await pc(() => { const f = window.partcraft.part.features[0]; f.length = 70; window.partcraft.rebuild?.(); }); await pc(() => window.partcraft.built()); await page.waitForTimeout(300);
  const R = await look(); ok(R.style === 'wire' && !R.meshVisible, 'a rebuild of the part keeps Wireframe');
  await style('view-style-shaded');
  await tangentEdges();
  ok(h.problems.length === 0, 'no console errors ' + h.problems.join(' / '));
} catch (e) { await h.failed(e); }
await h.finish();

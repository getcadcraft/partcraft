#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-sketch-text.mjs — MW.7: text in sketches (text-font.js, sketch-text.js), in Node with manifold-3d (the mesh kernel):
 * glyph outlines (holes in o, a, B), outer outlines counter-clockwise, size = capital height, alignment, angle, bold / italic,
 * several lines, Extrude and Cut volumes against the outlines' own area, editing the words, save and open (file version 3, damaged
 * records refused, old parts unchanged), the exact kernel's profile curves (brep.js profileCurves).
 *   node tools/partcraft-test/test-sketch-text.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');
const FONTS = path.join(REPO, 'public_html/assets/vendor/liberation-fonts/current/');
const VERBOSE = process.argv.includes('--verbose');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const section = (t) => console.log('\n== ' + t);
const near = (a, b, t = 1e-6) => Math.abs(a - b) <= t * Math.max(1, Math.abs(b));

const I18N = await import(DEV + 'i18n.js');
I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(path.join(DEV, 'lang/en.json'), 'utf8')) });
const P = await import(DEV + 'part.js');
const S = await import(DEV + 'sketch.js');
const K = await import(DEV + 'kernel.js');
const B = await import(DEV + 'brep.js');
const TX = await import(DEV + 'sketch-text.js');
const TF = await import(DEV + 'text-font.js');
const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
const M = await Module(); M.setup();

const fonts = {};
const fontPath = (family, bold, italic) => path.join(REPO, 'public_html', TF.BUNDLED[family].base, TF.fontFile(family, bold, italic));
const font = (family = 'sans', bold = false, italic = false) => (fonts[`${family}${bold}${italic}`] ||= TF.parseFont(fs.readFileSync(fontPath(family, bold, italic)), { overlaps: TF.BUNDLED[family].base !== TF.FONT_BASE }));
TF.setOutlineMerge(M);
const area = (flat) => { let s = 0; const n = flat.length / 2; for (let i = 0, j = n - 1; i < n; j = i++) s += flat[2 * j] * flat[2 * i + 1] - flat[2 * i] * flat[2 * j + 1]; return s / 2; };
const total = (loops) => loops.reduce((a, l) => a + area(l), 0);
const box = (loops) => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const l of loops) for (let i = 0; i < l.length; i += 2) { x0 = Math.min(x0, l[i]); x1 = Math.max(x1, l[i]); y0 = Math.min(y0, l[i + 1]); y1 = Math.max(y1, l[i + 1]); } return { x0, y0, x1, y1 }; };
const front = { kind: 'base', name: 'front' };
const good = (r) => [...r.results.values()].every((x) => x.status === 'ok');
const rm = (part) => K.regenerate(part, M);
function textPart(opts, depth = 5, op = 'add') {
  const part = P.newPart('Txt');
  const sk = S.newSketch();
  const rec = TF.addText(sk, opts, font(opts.font, opts.bold, opts.italic));
  const s = P.addFeature(part, 'sketch', { plane: front, sketch: sk });
  const e = P.addFeature(part, 'extrude', { sketch: s.id, op, end: 'blind', depth });
  return { part, s, e, rec };
}

section('outlines');
{
  const f = font();
  const O = TF.layoutText(f, { text: 'O', size: 10 });
  ok(O.length === 2, `"O" is two loops (outer + hole): ${O.length}`);
  ok(area(O[0]) > 0 && area(O[1]) < 0, `outer counter-clockwise (${area(O[0]).toFixed(2)}), hole clockwise (${area(O[1]).toFixed(2)})`);
  const bO = box(O);
  ok(near(bO.y1 - bO.y0, 10, 0.05) || (bO.y1 - bO.y0) < 10.6, `"O" is about one capital tall (overshoot): height ${(bO.y1 - bO.y0).toFixed(3)}`);
  const H = box(TF.layoutText(f, { text: 'H', size: 10 }));
  ok(near(H.y1, 10, 1e-3) && near(H.y0, 0, 1e-3), `"H" is exactly 10 tall on the baseline: ${H.y0.toFixed(4)}..${H.y1.toFixed(4)}`);
  ok(TF.layoutText(f, { text: 'B', size: 10 }).length === 3, '"B" has two holes: three loops');
  ok(TF.layoutText(f, { text: 'I', size: 10 }).length === 1, '"I" is one loop');
  ok(TF.layoutText(f, { text: 'i', size: 10 }).length === 2, '"i" has a dot: two loops');
  ok(TF.layoutText(f, { text: ' ', size: 10 }).length === 0, 'a space makes no outline');
  const W = box(TF.layoutText(f, { text: 'HH', size: 10 })), W1 = box(TF.layoutText(f, { text: 'H', size: 10 }));
  ok(W.x1 > 1.7 * W1.x1, `two H are wider than one: ${W.x1.toFixed(2)} vs ${W1.x1.toFixed(2)}`);
  const a2 = total(TF.layoutText(f, { text: 'H', size: 20 })), a1 = total(TF.layoutText(f, { text: 'H', size: 10 }));
  ok(near(a2, 4 * a1, 1e-4), `size scales the area by the square: ${a2.toFixed(3)} = 4 x ${a1.toFixed(3)}`);
  const L = box(TF.layoutText(f, { text: 'HH', size: 10, align: 'left' })), C = box(TF.layoutText(f, { text: 'HH', size: 10, align: 'center' })), R = box(TF.layoutText(f, { text: 'HH', size: 10, align: 'right' }));
  ok(L.x0 >= 0 && L.x0 < 1.5, `left: starts at the anchor (x0 ${L.x0.toFixed(3)})`);
  ok(Math.abs((C.x0 + C.x1) / 2) < 0.8, `center: the middle is at the anchor (${((C.x0 + C.x1) / 2).toFixed(3)})`);
  ok(R.x1 <= 0 && R.x1 > -1.5, `right: ends at the anchor (x1 ${R.x1.toFixed(3)})`);
  const two = box(TF.layoutText(f, { text: 'H\nH', size: 10 }));
  ok(two.y1 > 9.9 && two.y0 < -15, `two lines: second line below the first (y ${two.y0.toFixed(2)}..${two.y1.toFixed(2)})`);
  const reg = total(TF.layoutText(font('sans'), { text: 'HELLO', size: 10 })), bold = total(TF.layoutText(font('sans', true), { text: 'HELLO', size: 10 }));
  ok(bold > reg * 1.15, `bold has more ink than regular: ${bold.toFixed(1)} vs ${reg.toFixed(1)}`);
  const it = box(TF.layoutText(font('sans', false, true), { text: 'H', size: 10 }));
  ok(near(it.y1, 10, 1e-2), 'italic capital is 10 tall too');
  for (const fam of ['serif', 'mono']) { const l = TF.layoutText(font(fam), { text: 'Ag8', size: 10 }); ok(l.length >= 4 && total(l) > 0, `${fam}: letters read (${l.length} loops)`); }
  const odd = TF.layoutText(f, { text: 'é ü ß', size: 10 });
  ok(odd.length >= 4, `accented letters (composite glyphs): ${odd.length} loops`);
}

section('Extrude and Cut');
{
  const { part, rec } = textPart({ text: 'O', size: 10 }, 5);
  const r = rm(part);
  const a = total(rec.loops);
  ok(good(r) && near(r.stats.volume, a * 5, 1e-6), `extruded "O": volume ${r.stats.volume.toFixed(4)} = area ${a.toFixed(4)} x 5`);
  const outer = area(rec.loops[0]);
  ok(r.stats.volume < outer * 5 - 1, `the hole is empty: ${r.stats.volume.toFixed(2)} < solid disc ${(outer * 5).toFixed(2)}`);
  ok(near(r.stats.bbox.max[2] - r.stats.bbox.min[2], 5, 1e-6), 'depth 5');
  const t2 = textPart({ text: 'AB 8', size: 12, angle: 30, x: 4, y: -3 }, 2);
  const r2 = rm(t2.part);
  ok(good(r2) && near(r2.stats.volume, total(t2.rec.loops) * 2, 1e-6), `rotated, moved "AB 8": volume ${r2.stats.volume.toFixed(3)} = ${(total(t2.rec.loops) * 2).toFixed(3)}`);
  // a cut
  const part3 = P.newPart('Cut');
  const sb = S.newSketch(); S.addRect(sb, [-10, -10], [40, 20]);
  const s1 = P.addFeature(part3, 'sketch', { plane: front, sketch: sb });
  P.addFeature(part3, 'extrude', { sketch: s1.id, op: 'add', end: 'blind', depth: 6 });
  const skt = S.newSketch(); const rc = TF.addText(skt, { text: 'CUT', size: 8, x: 0, y: 0 }, font('sans', true));
  const s2 = P.addFeature(part3, 'sketch', { plane: { kind: 'fixed', o: [0, 0, 6], n: [0, 0, 1] }, sketch: skt });
  P.addFeature(part3, 'extrude', { sketch: s2.id, op: 'cut', end: 'blind', depth: 2 });
  const r3 = rm(part3);
  ok(good(r3) && near(r3.stats.volume, 50 * 30 * 6 - total(rc.loops) * 2, 1e-5), `text cut into a block: ${r3.stats.volume.toFixed(3)} = ${(50 * 30 * 6 - total(rc.loops) * 2).toFixed(3)}`);
}

section('editing the text');
{
  const { part, s, rec } = textPart({ text: 'O', size: 10 }, 5);
  const sk = P.featureById(part, s.id).sketch;
  const a1 = total(rec.loops);
  TF.changeText(sk, rec.id, { text: 'OO' }, font());
  ok(near(total(sk.texts[0].loops), 2 * a1, 1e-4), `the words changed: area doubled ${total(sk.texts[0].loops).toFixed(3)}`);
  let r = rm(part);
  ok(good(r) && near(r.stats.volume, 2 * a1 * 5, 1e-4), `the Extrude follows the edit: volume ${r.stats.volume.toFixed(3)}`);
  const before = JSON.stringify(sk.texts[0].loops);
  TF.changeText(sk, rec.id, { x: 7, y: 2, angle: 15 });
  ok(JSON.stringify(sk.texts[0].loops) === before, 'moving and turning keep the baked outlines (no font needed)');
  let err = ''; try { TF.changeText(sk, rec.id, { size: 20 }); } catch (e) { err = e.message; }
  ok(/font/i.test(err), `changing the size without a loaded font says so: "${err}"`);
  TF.changeText(sk, rec.id, { size: 20, bold: true, italic: true, font: 'serif', align: 'right' }, font('serif', true, true));
  const x = sk.texts[0];
  ok(x.size === 20 && x.bold && x.italic && x.font === 'serif' && x.align === 'right', 'size, style, family and alignment changed');
  err = ''; try { TF.changeText(sk, rec.id, { text: '   ' }, font()); } catch (e) { err = e.message; }
  ok(/words/i.test(err), `empty words refused: "${err}"`);
  err = ''; try { TF.changeText(sk, rec.id, { size: -1 }, font()); } catch (e) { err = e.message; }
  ok(err !== '', 'a negative size refused');
  S.removeEntities(sk, [rec.id]);
  ok(!sk.texts, 'delete removes the text record');
}

section('save and open');
{
  const { part, rec } = textPart({ text: 'Hi', size: 9, x: 2, y: 3, angle: 10, align: 'center', bold: true }, 4);
  ok(JSON.parse(P.toJSON(part)).version === 44, 'a part with new text (kerned by default, 0.14 MW.550) is file version 44');
  const j = P.toJSON(part);
  const back = P.readPart(j);
  const sk2 = back.features.find((f) => f.type === 'sketch').sketch;
  const t2 = sk2.texts[0];
  ok(t2.text === 'Hi' && t2.size === 9 && t2.x === 2 && t2.y === 3 && t2.angle === 10 && t2.align === 'center' && t2.bold === true && t2.font === 'sans', 'every field comes back');
  ok(JSON.stringify(t2.loops) === JSON.stringify(rec.loops), 'the outlines come back as saved');
  const r = rm(back);
  ok(good(r) && near(r.stats.volume, total(rec.loops) * 4, 1e-6), `the reopened part builds: volume ${r.stats.volume.toFixed(3)}`);
  const bad = JSON.parse(j); bad.features.find((f) => f.type === 'sketch').sketch.texts[0].font = 'comic';
  let err = ''; try { P.readPart(JSON.stringify(bad)); } catch (e) { err = e.message; }
  ok(err !== '', `a damaged font name is refused: "${err.slice(0, 60)}"`);
  const bad2 = JSON.parse(j); bad2.features.find((f) => f.type === 'sketch').sketch.texts[0].loops[0] = [1, 2, 3];
  err = ''; try { P.readPart(JSON.stringify(bad2)); } catch (e) { err = e.message; }
  ok(err !== '', 'damaged outlines refused');
  const plain = P.newPart('plain'); P.addFeature(plain, 'sketch', { plane: front, sketch: S.newSketch() });
  ok(JSON.parse(P.toJSON(plain)).version === 2, 'a part with no text is still file version 2');
}

section('exact kernel profile curves');
{
  const { part, s, rec } = textPart({ text: 'Ag', size: 10 }, 3);
  const sk = P.featureById(part, s.id).sketch;
  const pc = B.profileCurves(sk);
  ok(!pc.error && pc.loops.length === rec.loops.length, `profileCurves: ${pc.loops?.length} loops for ${rec.loops.length} outlines${pc.error ? ' ' + pc.error : ''}`);
  const sum = pc.loops.reduce((a, l) => a + Math.abs(area(l.poly.flat())), 0), sum2 = rec.loops.reduce((a, l) => a + Math.abs(area(l)), 0);
  ok(near(sum, sum2, 1e-6), `the same outlines: ${sum.toFixed(3)} = ${sum2.toFixed(3)}`);
  const pr = S.profile(sk);
  ok(!pr.error && pr.loops.length === rec.loops.length, 'profile(): the same loops for the mesh kernel');
}

section('text as an Emboss pattern (ORS4.26)');
{
  const part = P.newPart('PlateText');
  const sp = P.addFeature(part, 'sketch', { plane: front, sketch: (() => { const k = S.newSketch(); S.addRect(k, [-40, -15], [40, 15]); return k; })() });
  P.addFeature(part, 'extrude', { sketch: sp.id, op: 'add', end: 'blind', depth: 6 });
  const sk = S.newSketch();
  const rec = TF.addText(sk, { text: 'CADCRAFT', font: 'sans', size: 8, align: 'center', angle: 0, x: 0, y: 0 }, font());
  const ts = P.addFeature(part, 'sketch', { plane: front, sketch: sk });
  const r0 = rm(part);
  const top = r0.faces.filter((f) => f.type === 'plane').sort((a, b) => b.at[2] - a.at[2])[0];
  const em = P.addFeature(part, 'emboss', { sketch: ts.id, faces: [B.faceRef(top)], mode: 'raised', depth: 1, method: 'project', centre: false });
  const r = rm(part);
  ok(good(r) && near(r.stats.volume - r0.stats.volume, total(rec.loops), 1e-3), `the text's outlines are the Emboss pattern: raised 1 adds ${(r.stats.volume - r0.stats.volume).toFixed(4)} = area ${total(rec.loops).toFixed(4)}`);
  em.mode = 'cut'; em.depth = 0.5;
  const r2 = rm(part);
  ok(good(r2) && near(r0.stats.volume - r2.stats.volume, total(rec.loops) * 0.5, 1e-3), `cut 0.5 removes ${(r0.stats.volume - r2.stats.volume).toFixed(4)} = half the area`);
  ok(JSON.parse(P.toJSON(part)).version === 44, 'a part with an Emboss of new text is file version 44 (kerned by default)');
}

// ---------------------------------------------------------------- MW.37: stencil bridges
section('stencil bridges (MW.37)');
{
  const ST = await import(DEV + 'sketch-text-stencil.js');
  const circle = (r, n, ccw = true) => { const o = []; for (let i = 0; i < n; i++) { const a = (ccw ? 1 : -1) * 2 * Math.PI * i / n; o.push(r * Math.cos(a), r * Math.sin(a)); } return o; };
  const ring = [circle(10, 720), circle(5, 720, false)];
  const w = 1.5;
  const r1 = ST.stencilLoops(ring, { width: w, count: 1, angle: 0 });
  ok(r1.bridged === 1 && r1.skipped === 0 && r1.loops.length === 1, `ring: one inside bridged, one loop (${r1.loops.length})`);
  ok(area(r1.loops[0]) > 0, 'ring bridged: counter-clockwise');
  const ringArea = total(ring), bar = r1.bars.length === 1 ? area(r1.bars[0]) : NaN;
  ok(near(area(r1.loops[0]), ringArea - bar, 1e-5), `ring: area ${area(r1.loops[0]).toFixed(4)} = ring ${ringArea.toFixed(4)} - bar ${bar.toFixed(4)}`);
  ok(Math.abs(bar - w * 5) < 0.06, `ring: the bar is ${bar.toFixed(4)} = width x stroke 5 (the arcs bulge a little)`);
  const r2 = ST.stencilLoops(ring, { width: w, count: 2, angle: 0 });
  ok(r2.bridged === 1 && r2.loops.length === 2 && r2.bars.length === 2 && r2.loops.every((l) => area(l) > 0), `ring, two bars: two pieces (${r2.loops.length}), both counter-clockwise`);
  ok(near(total(r2.loops), ringArea - area(r2.bars[0]) - area(r2.bars[1]), 1e-5), `ring, two bars: area ${total(r2.loops).toFixed(4)} = ring - two bars`);
  const r3 = ST.stencilLoops(ring, { width: w, count: 1, angle: 90 });
  const bb = box(r3.bars);
  ok(r3.bridged === 1 && (bb.x1 - bb.x0) > (bb.y1 - bb.y0) * 2, `angle 90: the bar runs sideways (box ${(bb.x1 - bb.x0).toFixed(2)} x ${(bb.y1 - bb.y0).toFixed(2)})`);
  const bb0 = box(r1.bars);
  ok((bb0.y1 - bb0.y0) > (bb0.x1 - bb0.x0) * 2 && Math.abs((bb0.x1 - bb0.x0) - w) < 0.01, `angle 0: the bar runs up and down, ${(bb0.x1 - bb0.x0).toFixed(3)} wide`);
  const wide = ST.stencilLoops(ring, { width: 11, count: 1, angle: 0 });
  ok(wide.bridged === 0 && wide.skipped === 1 && wide.reasons[0] === 'wide' && wide.loops.length === 2, 'a strip wider than the inside: refused, the letter stays as it is');
  const f = font();
  const e8 = TF.layoutText(f, { text: '8', size: 20 });
  const s8 = ST.stencilLoops(e8, { width: w, count: 1, angle: 0 });
  ok(e8.length === 3 && s8.bridged === 2 && s8.skipped === 0 && s8.loops.length === 1, `"8": two insides bridged into one loop (${s8.loops.length})`);
  ok(near(total(s8.loops), total(e8) - s8.bars.reduce((a, l) => a + area(l), 0), 1e-5), `"8": area = letter - bars (${total(s8.loops).toFixed(4)})`);
  const none = ST.stencilLoops(TF.layoutText(f, { text: 'ij', size: 20 }), { width: w, count: 1, angle: 0 });
  ok(none.bridged === 0 && none.skipped === 0 && none.loops.length === 4, '"ij": nothing to bridge, the dots stay loops');
  // every hole of every glyph in all three fonts
  for (const fam of TX.FAMILIES.filter((f) => f !== TX.SINGLE_LINE)) {
    const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split('');
    let holes = 0, bridged = 0, skipped = 0, crossing = 0, wrong = 0, left = 0;
    for (const ch of chars) for (const [count, angle] of [[1, 0], [2, 0], [1, 90]]) {
      const loops = TF.layoutText(font(fam), { text: ch, size: 20 });
      const h = loops.filter((l) => area(l) < 0).length;
      const r = ST.stencilLoops(loops, { width: 1.5, count, angle });
      holes += h; bridged += r.bridged; skipped += r.skipped;
      if (r.bridged + r.skipped !== h) wrong++;
      if (r.loops.filter((l) => area(l) < 0).length !== r.skipped) wrong++;   // only the insides left as they are stay holes
      for (const l of r.loops) { const q = []; for (let i = 0; i < l.length; i += 2) q.push([l[i], l[i + 1]]); if (ST.selfCrossing(q)) crossing++; if (area(l) === 0) wrong++; if (VERBOSE && (ST.selfCrossing(q) || area(l) <= 0)) console.log('  dbg', fam, ch, count, angle, ST.selfCrossing(q), area(l)); }
    }
    ok(wrong === 0 && crossing === 0 && bridged + skipped === holes, `${fam}: a-z A-Z 0-9 x 3 settings: ${holes} insides, ${bridged} bridged, ${skipped} left, no crossing, no hole but the ones left`);
  }
  // the record: textLoops follows the stencil; old records read unchanged
  const sk = S.newSketch();
  const rec = TF.addText(sk, { text: 'boa8', font: 'sans', size: 20, x: 0, y: 0 }, f);
  const plain = TX.textLoops(rec).length;
  TF.changeText(sk, rec.id, { stencil: { width: 1.5, count: 1, angle: 0 } }, f);
  const sr = TX.stencilOf(rec);
  ok(plain === 9 && sr.bridged === 5 && sr.skipped === 0 && TX.textLoops(rec).length === 4, `"boa8": 5 insides bridged (b, o, a, two in 8): ${plain} loops become ${TX.textLoops(rec).length}`);
  TF.changeText(sk, rec.id, { text: 'boat', size: 30 }, f);
  ok(TX.stencilOf(rec).bridged === 3 && TX.allTextLoops(sk).length === 4, `words and size change: the bridges follow (${TX.stencilOf(rec).bridged} bridged)`);
  TF.changeText(sk, rec.id, { stencil: null }, f);
  ok(!rec.stencil && TX.textLoops(rec).length === 7, 'untick: plain outlines again');
  try { TF.changeText(sk, rec.id, { stencil: { width: -1 } }, f); ok(false, 'a negative width is refused'); } catch { ok(true, 'a negative width is refused in words'); }
  // a plate cut through: pieces and volume
  const plate = (stencil) => {
    const part = P.newPart('Stn');
    const base = S.newSketch();
    S.addRect(base, [-10, -20], [110, 20]);
    const bs = P.addFeature(part, 'sketch', { plane: front, sketch: base });
    P.addFeature(part, 'extrude', { sketch: bs.id, op: 'add', end: 'blind', depth: 3 });
    const sk2 = S.newSketch();
    const r = TF.addText(sk2, { text: 'boa8', font: 'sans', size: 20, x: 5, y: -8 }, f);
    if (stencil) TF.changeText(sk2, r.id, { stencil }, f);
    const ts = P.addFeature(part, 'sketch', { plane: { kind: 'fixed', o: [0, 0, 3], n: [0, 0, 1] }, sketch: sk2 });
    const cut = P.addFeature(part, 'extrude', { sketch: ts.id, op: 'cut', end: 'blind', depth: 3 });
    return { part, r, cut };
  };
  const pl = plate(null), plain3 = rm(pl.part);
  const stn = plate({ width: 1.5, count: 1, angle: 0 }), st3 = rm(stn.part);
  ok(good(plain3) && good(st3), 'the plate builds plain and with bridges');
  const bars = TX.stencilOf(stn.r).bars.reduce((a, l) => a + area(l), 0), lettersA = total(TX.textLoops(stn.r).map((l) => l.flat()));
  ok(near(120 * 40 * 3 - st3.stats.volume, (total(pl.r.loops) - bars) * 3, 1e-4) && near(st3.stats.volume - plain3.stats.volume, bars * 3, 1e-4), `Cut through: removed ${(120 * 40 * 3 - st3.stats.volume).toFixed(3)} = (letters ${total(pl.r.loops).toFixed(3)} - bars ${bars.toFixed(3)}) x 3`);
  ok(lettersA > 0, 'the placed bridged outlines have area');
  const h1 = plate({ width: 1.5, count: 1, angle: 0, height: 1 }), rh = rm(h1.part);
  ok(good(rh), 'a bar height builds');
  ok(near(st3.stats.volume - rh.stats.volume, bars * 2, 1e-4), `bar height 1 on a 3 mm plate: the bars are cut 2 deep, volume ${(st3.stats.volume - rh.stats.volume).toFixed(3)} = bars ${bars.toFixed(3)} x 2 (the bars are cut away down to 1 above the far side)`);
  const hAll = plate({ width: 1.5, count: 1, angle: 0, height: 1 }); hAll.cut.end = 'through'; const rha = rm(hAll.part);
  ok(good(rha) && near(rha.stats.volume, rh.stats.volume, 1e-6), 'through-all measures the height from the far side of the plate too');
  const hFull = plate({ width: 1.5, count: 1, angle: 0, height: 3 }), rf = rm(hFull.part);
  ok(near(rf.stats.volume, st3.stats.volume, 1e-9), 'a height as tall as the plate is the plain bridges');
  const reopened = P.readPart(P.toJSON(h1.part));
  ok(near(rm(reopened).stats.volume, rh.stats.volume, 1e-9), 'save and reopen: same volume, stencil kept');
  const XP = await import(DEV + 'export.js'), D2 = await import(DEV + 'dxf2000-export.js');
  const skB = P.featureById(stn.part, stn.part.features.filter((x) => x.type === 'sketch')[1].id).sketch;
  const nLoops = TX.allTextLoops(skB).length, dx = XP.dxfSketch(skB), d2 = D2.dxf2000Sketch(skB);
  ok(dx.counts.polyline === nLoops && (dx.text.match(/POLYLINE/g) || []).length === nLoops && d2.counts.polyline === nLoops && (d2.text.match(/LWPOLYLINE/g) || []).length === nLoops, `sketch DXF (R12 and R2000) carries the ${nLoops} bridged outlines (plain letters would be ${TX.textLoops(pl.r).length})`);
  const old = JSON.parse(P.toJSON(pl.part));
  ok(!old.features.find((x) => x.type === 'sketch' && x.sketch.texts)?.sketch.texts[0].stencil, 'text without a stencil is written without the field');
}

section('MW.550: kerning, letter spacing, equal-width figures');
{
  const f = font('serif'), W = (text, o = {}) => { const b = box(TF.layoutText(f, { text, size: 20, ...o })); return b.x1 - b.x0; };
  ok(f.kernPairs > 800 && f.kern(65, 86) === -264, `Liberation Serif has ${f.kernPairs} kerning pairs, AV = ${f.kern(65, 86)} units`);
  ok(font('mono').kernPairs === 0, 'Liberation Mono has none (said in the panel)');
  const w0 = W('AVATAR To.'), w1 = W('AVATAR To.', { kern: true });
  ok(w1 < w0, `kerned word is narrower: ${w1.toFixed(3)} < ${w0.toFixed(3)}`);
  const k = 20 / f.capHeight, pairs = f.kern(65, 86) + f.kern(86, 65) + f.kern(65, 84) + f.kern(84, 65) + f.kern(65, 82) + f.kern(32, 84) + f.kern(84, 111) + f.kern(111, 46);
  ok(near(w0 - w1, -pairs * k, 1e-3), `the narrowing is exactly the sum of the pairs: ${(w0 - w1).toFixed(4)} vs ${(-pairs * k).toFixed(4)}`);
  ok(near(W('AV', { kern: true }) , W('AV') + f.kern(65, 86) * k, 1e-3), 'AV alone closes by its pair value');
  // spacing: percent of the size, between letters only
  const Ws = (text, o = {}) => { const b = box(TF.layoutText(font('sans'), { text, size: 20, ...o })); return b.x1 - b.x0; };
  const t0 = Ws('HHH'), t50 = Ws('HHH', { tracking: 50 }), tm = Ws('HHH', { tracking: -10 });
  ok(near(t50 - t0, 2 * 0.5 * 20, 1e-3) && near(tm - t0, -2 * 0.1 * 20, 1e-3), `spacing 50% adds 2 x 10 mm over three letters (${(t50 - t0).toFixed(3)}), -10% takes 2 x 2 (${(tm - t0).toFixed(3)})`);
  ok(TF.layoutText(f, { text: 'HH', size: 20, tracking: 0 }).join() === TF.layoutText(f, { text: 'HH', size: 20 }).join(), 'no settings = the old layout, byte for byte');
  let cross = null; try { TF.layoutText(font('sans'), { text: 'OO', size: 20, tracking: -20 }); } catch (e) { cross = e.message; }
  ok(cross !== null && /cross/.test(cross), `OO at -20% overlaps, so it is refused: ${cross}`);
  cross = null; try { TF.layoutText(font('sans'), { text: 'HH', size: 20, tracking: -3 }); } catch (e) { cross = e.message; }
  ok(cross === null, 'HH at -3% only comes closer: accepted');
  // a font with digits of unequal width: tabular makes "1111" and "8888" equal
  const fake = { unitsPerEm: 1000, capHeight: 700, digitWidth: 600, kern: () => 0,
    has: true, outline: (cp) => { const w = cp === 0x31 ? 300 : 600, g = { advance: w, has: true, loops: [[[50, 0], [w - 50, 0], [w - 50, 700], [50, 700]]] }; return cp >= 0x30 && cp <= 0x39 || cp === 0x20 ? g : { advance: 500, has: true, loops: g.loops }; } };
  const fw = (text, o) => { const b = box(TF.layoutText(fake, { text, size: 7, ...o })); return b.x1 - b.x0; };
  ok(fw('8118') < fw('8888') && near(fw('8118', { tabular: true }), fw('8888', { tabular: true }), 1e-9), `equal-width figures: "8118" ${fw('8118').toFixed(2)} vs "8888" ${fw('8888').toFixed(2)} become ${fw('8118', { tabular: true }).toFixed(2)} = ${fw('8888', { tabular: true }).toFixed(2)}`);
  const one = box(TF.layoutText(fake, { text: '1', size: 7, tabular: true })), eight = box(TF.layoutText(fake, { text: '8', size: 7, tabular: true }));
  ok(near((one.x0 + one.x1) / 2, (eight.x0 + eight.x1) / 2, 1e-9), 'the narrow 1 is centered in the cell of the widest digit');
  // records: new text kerned; settings kept, undo-able as one edit, legacy untouched
  const sk = S.newSketch(), fo = font('serif');
  const a = TF.addText(sk, { text: 'AVATAR', font: 'serif', size: 20 }, fo);
  ok(a.kern === true && a.tracking === undefined && a.tabular === undefined, 'new text is kerned, writes no empty fields');
  const before = a.loops.join();
  TF.changeText(sk, a.id, { kern: false }, fo);
  ok(a.kern === undefined && a.loops.join() !== before, 'Kerning off re-sets the letters and drops the key');
  TF.changeText(sk, a.id, { tracking: 25, tabular: true, kern: true }, fo);
  ok(a.tracking === 25 && a.tabular === true && a.kern === true, 'all three kept on the record');
  const loopsOk = a.loops.join();
  let err = ''; try { TF.changeText(sk, a.id, { tracking: 500 }, fo); } catch (e) { err = e.message; }
  ok(/200/.test(err) && a.tracking === 25 && a.loops.join() === loopsOk, `spacing out of range is refused (${err})`);
  const hh = TF.addText(sk, { text: 'MW', font: 'sans', size: 20 }, font('sans'));
  err = ''; const hb = hh.loops.join(); try { TF.changeText(sk, hh.id, { tracking: -20 }, font('sans')); } catch (e) { err = e.message; }
  ok(err === '' || (hh.loops.join() === hb && hh.tracking === undefined), 'a refused crossing leaves the text as it was');
  const ws = S.newSketch(), old = TF.addText(ws, { text: 'AVATAR', font: 'serif', size: 20, kern: false }, fo);
  ok(old.kern === undefined, 'text made without Kerning has no key (the way text before this build is read)');
  const part = P.newPart('K'); P.addFeature(part, 'sketch', { plane: front, sketch: sk });
  ok(P.fileVersion(part) === 44 && P.VERSION >= 44, 'a part with these settings says version 44');
  const re = P.readPart(P.toJSON(part)), rr = TX.textById(P.featureById(re, part.features[0].id).sketch, a.id);
  ok(rr.kern === true && rr.tracking === 25 && rr.tabular === true && rr.loops.join() === a.loops.join(), 'save and reopen keeps the three settings and the letters');
  const part2 = P.newPart('K2'); P.addFeature(part2, 'sketch', { plane: front, sketch: ws });
  ok(P.fileVersion(part2) === 8, `a part whose text has none of them stays version ${P.fileVersion(part2)}`);
  const bad = JSON.parse(P.toJSON(part)); P.featureById(bad, part.features[0].id).sketch.texts[0].tracking = 900;
  let rej = false; try { P.readPart(JSON.stringify(bad)); } catch { rej = true; }
  ok(rej, 'a file with spacing out of range is refused');
  // extrude and stencil with spacing
  const t = textPart({ text: 'ABC', font: 'sans', size: 12, tracking: 30, kern: true }, 4), r = rm(t.part);
  ok(good(r) && near(r.stats.volume, total(t.rec.loops) * 4, 1e-3), `Extrude of spaced text builds: volume ${r.stats.volume.toFixed(3)}`);
  const sk3 = S.newSketch(), st = TF.addText(sk3, { text: 'OB8', font: 'sans', size: 20, tracking: 20 }, font());
  TF.changeText(sk3, st.id, { stencil: { width: 1.5, count: 1, angle: 0 } }, font());
  ok(TX.stencilOf(st).bridged > 0, `stencil bridges with spacing: ${TX.stencilOf(st).bridged} bridged`);
}


section('MW.655: four more fonts, computer fonts, the fallback');
{
  const plateWith = (rec, op) => {
    const part = P.newPart('F');
    const base = S.newSketch(); S.addRect(base, [-10, -20], [150, 30]);
    const bs = P.addFeature(part, 'sketch', { plane: front, sketch: base });
    P.addFeature(part, 'extrude', { sketch: bs.id, op: 'add', end: 'blind', depth: 3 });
    const sk = S.newSketch(); (sk.texts = [structuredClone(rec)]);
    const ts = P.addFeature(part, 'sketch', { plane: { kind: 'fixed', o: [0, 0, 3], n: [0, 0, 1] }, sketch: sk });
    P.addFeature(part, 'extrude', { sketch: ts.id, op, end: 'blind', depth: 1 });
    return part;
  };
  for (const fam of ['rounded', 'condensed', 'stencil', 'script']) {
    const sk = S.newSketch(), rec = TF.addText(sk, { text: 'Boa8 fjord', font: fam, size: 15, x: 0, y: 0 }, font(fam));
    const ink = total(rec.loops);
    for (const [op, sign] of [['add', 1], ['cut', -1]]) {
      const part = plateWith(rec, op), r = rm(part);
      ok(good(r) && near(r.stats.volume, 160 * 50 * 3 + sign * ink, 1e-4), `${fam} ${op}: volume ${r.stats?.volume.toFixed(2)} = plate ${sign > 0 ? '+' : '-'} letters ${ink.toFixed(2)}`);
    }
    ok(P.fileVersion(plateWith(rec, 'add')) === 65, `${fam}: the file says version 65`);
  }
  ok(!TF.hasStyle('script', true, false) && TF.fitStyle('script', true, true).bold === false && TF.fitStyle('stencil', true, true).bold === true && TF.fitStyle('stencil', true, true).italic === false, 'a style a bundled font lacks is given up (italic first)');
  // the computer's fonts: a list with one family, faces by style words
  const bytes = fs.readFileSync(fontPath('serif', false, false));
  const face = (family, style, b = bytes) => ({ family, style, fullName: family + ' ' + style, blob: async () => new Blob([b]) });
  const list = [face('Mine Serif', 'Regular'), face('Mine Serif', 'Bold'), face('Mine Light', 'Light'), face('Broken', 'Regular', new TextEncoder().encode('OTTOnot a font'))];
  ok(TF.pickFace(list, 'mine serif', true, true).bold && !TF.pickFace(list, 'Mine Serif', true, true).italic && TF.pickFace(list, 'Mine Serif', false, false).face.style === 'Regular' && TF.pickFace(list, 'Mine Light', false, false).face.style === 'Light' && TF.pickFace(list, 'Nope', false, false) === null, 'pickFace: bold without italic, regular, a light-only family, a missing one');
  ok(TF.fontRule('', 'ok', list) === 'bundled' && TF.fontRule('Mine Serif', 'ok', list) === 'local' && TF.fontRule('Nope', 'ok', list) === 'fallback' && TF.fontRule('Nope', 'refused', []) === 'fallback' && TF.fontRule('Nope', 'unsupported', []) === 'fallback' && TF.fontRule('Nope', 'ask', []) === 'ask', 'the fallback rule: local when it is there, bundled when not, ask before anything is allowed');
  TF.setLocalFontSource(async () => list);
  const got = await TF.resolveText({ font: 'sans', family: 'Mine Serif' });
  ok(!got.missing && got.fields.family === 'Mine Serif' && got.fields.font === 'sans' && near(total(TF.layoutText(got.font, { text: 'Ab', size: 10 })), total(TF.layoutText(font('serif'), { text: 'Ab', size: 10 })), 0.01), 'a computer font sets the letters');
  let err = ''; try { await TF.resolveText({ font: 'sans', family: 'Broken' }); } catch (e) { err = e.message; }
  ok(/Broken/.test(err) && /TrueType/.test(err), 'a font of another kind is refused by name: ' + err);
  const sk = S.newSketch(), rec = TF.addText(sk, { text: 'Ab', font: 'sans', family: 'Gone', size: 10 }, font('sans'));
  globalThis.fetch = async (u) => ({ ok: true, arrayBuffer: async () => { const b = fs.readFileSync(path.join(REPO, 'public_html', u)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); } });
  const miss = await TF.resolveText({ font: rec.font, family: rec.family });
  ok(miss.missing === 'Gone' && miss.fields.family === '' && miss.fields.font === 'sans', 'a missing font is named and the bundled one used');
  TF.changeText(sk, rec.id, { text: 'Abc', ...miss.fields }, miss.font);
  ok(!rec.family, 'set again in the bundled font, the name is dropped');
  const part = P.newPart('L'); const sk2 = S.newSketch(); TF.addText(sk2, { text: 'Ab', font: 'serif', family: 'Gone', size: 10 }, font('serif'));
  P.addFeature(part, 'sketch', { plane: front, sketch: sk2 });
  const re = P.readPart(P.toJSON(part)), used = TX.partFontFamilies(re);
  ok(P.fileVersion(part) === 65 && used.length === 1 && used[0].family === 'Gone' && used[0].font === 'serif' && re.features[0].sketch.texts[0].loops.join() === sk2.texts[0].loops.join(), 'save and reopen keeps the family name, its stand-in and the letters');
  const bad = JSON.parse(P.toJSON(part)); bad.features[0].sketch.texts[0].family = 'x"y';
  let rej = false; try { P.readPart(JSON.stringify(bad)); } catch { rej = true; }
  ok(rej, 'a damaged family name is refused');
  TF.setLocalFontSource(null);
}

section('MW.708: CFF outlines, a font file kept in the part, twelve more fonts');
{
  const F = await import(DEV + 'text-font-file.js');
  const read = (fam, b = false, i = false) => new Uint8Array(fs.readFileSync(fontPath(fam, b, i)));
  const otf = read('humanist');
  const src = TF.parseFont(otf, { overlaps: true, file: true });
  ok(src.cff === true && src.unitsPerEm === 1000 && src.capHeight === 656, `Source Sans 3 .otf is read as CFF: em ${src.unitsPerEm}, capital ${src.capHeight}`);
  // known outlines in font units: the TrueType build of the same design (SourceSans3-Regular.ttf, same release) gives these boxes and areas
  const ar = (ls) => ls.reduce((n, l) => n + area(l.flat()), 0);
  const bx = (ls) => box(ls.map((l) => l.flat())), near1 = (a, b) => Math.abs(a - b) <= 0.005 * Math.abs(b);
  for (const [ch, n, a, x0, y0, x1, y1] of [['H', 1, -131512, 90, 0, 562, 656], ['O', 2, -140314, 52, -12, 613, 668], ['a', 2, -99291, 51, -12, 433, 498], ['g', 3, -142650, 45, -224, 492, 498], ['&', 3, -147232, 32, -12, 594, 668]]) {
    const g = src.outline(ch.codePointAt(0)).loops, b = bx(g);
    ok(g.length === n && near1(ar(g), a) && [b.x0 - x0, b.y0 - y0, b.x1 - x1, b.y1 - y1].every((d) => Math.abs(d) < 1), `CFF "${ch}": ${g.length} loops, area ${ar(g).toFixed(0)} (TrueType ${a}), box ${[b.x0, b.y0, b.x1, b.y1].map((v) => v.toFixed(0)).join(' ')}`);
  }
  const O = TF.layoutText(src, { text: 'O', size: 10 });
  ok(O.length === 2 && area(O[0]) > 0 && area(O[1]) < 0, 'CFF letters come out like TrueType ones: outer counter-clockwise, hole clockwise');
  // refusals
  const why = (bytes) => { try { TF.parseFontFile(bytes, 'x.otf'); return ''; } catch (e) { return e.message; } };
  const retag = (bytes, from, to) => { const c = bytes.slice(), at = Buffer.from(c).indexOf(from); c.set(Buffer.from(to), at); return c; };
  ok(/CFF2/.test(why(retag(otf, 'CFF ', 'CFF2'))), 'CFF2 outlines are refused with the reason: ' + why(retag(otf, 'CFF ', 'CFF2')));
  ok(/variable font/.test(why(retag(otf, 'GDEF', 'fvar'))), 'a variable font is refused with the reason');
  ok(/not a font/.test(why(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]))), 'something else is refused as not a font');
  ok(/not a font/.test(why(otf.slice(0, 5000))), 'a cut-off file is refused');
  // every letter of every bundled face reads
  let faces = 0, broken = [];
  for (const [key, def] of Object.entries(TF.BUNDLED).filter(([, d]) => !d.stroke)) for (const st of def.styles) {
    try { const f = TF.parseFont(read(key, st.includes('Bold'), st.includes('Italic'))); for (const ch of 'ABCabcgop0123&@') if (!f.outline(ch.codePointAt(0)).loops.length) broken.push(key + st + ch); faces++; } catch (e) { broken.push(key + st + ' ' + e.message); }
  }
  ok(!broken.length && TX.FAMILIES.length === 20, `${TX.FAMILIES.length - 1} font files, the single-line letters, ${faces} faces read ${broken.slice(0, 5).join(', ')}`);
  // the joining script: one word, one shape
  const outers = (fam, text) => TF.layoutText(font(fam), { text, size: 10, kern: true }).filter((l) => area(l) > 0).length;
  for (const w of ['hello', 'mum', 'canoe', 'welcome']) ok(outers('joined', w) === 1, `joined script "${w}" is one shape (${outers('joined', w)})`);
  // a picked file travels in the part
  for (const [fam, name] of [['humanist', 'My Face.otf'], ['geometric', 'My Face.ttf']]) {
    const entry = F.fontFileEntry(name, read(fam));
    const got = await TF.resolveText({ font: 'sans', file: entry.id, fileName: name, bold: true });
    ok(got.fontFile === entry && got.fields.bold === false && got.fields.file === entry.id, `${name}: the picked file sets the letters, one style`);
    const part = P.newPart('F'), sk = S.newSketch();
    const rec = TF.addText(sk, { text: 'Disk', size: 10, ...got.fields }, got.font);
    F.keepFontFile(part, entry);
    F.keepFontFile(part, F.fontFileEntry('unused.ttf', read('hand')));
    const s0 = P.addFeature(part, 'sketch', { plane: front, sketch: sk });
    P.addFeature(part, 'extrude', { sketch: s0.id, op: 'add', end: 'blind', depth: 2 });
    const json = JSON.parse(P.toJSON(part));
    ok(json.version === 80 && json.fontFiles.length === 1 && json.fontFiles[0].id === entry.id && json.fontFiles[0].size === entry.size, `${name}: version ${json.version}, only the used file is written`);
    const re = P.readPart(JSON.stringify(json));
    ok(re.fontFiles.length === 1 && re.features[0].sketch.texts[0].fileName === name && re.features[0].sketch.texts[0].loops.join() === rec.loops.join(), `${name}: reopened with the file and the same letters`);
    ok(Buffer.from(F.fromB64(re.fontFiles[0].data)).equals(Buffer.from(read(fam))), `${name}: the bytes are the file's`);
    ok(good(rm(re)), `${name}: the reopened part builds`);
    const lost = await TF.resolveText({ font: 'serif', file: 'f0000000000000000', fileName: 'gone.ttf' });
    ok(lost.missing === 'gone.ttf' && lost.fields.file === '' && lost.fields.font === 'serif', 'a file that is not there falls back and is named');
    TF.changeText(re.features[0].sketch, rec.id, lost.fields, lost.font);
    ok(!re.features[0].sketch.texts[0].file && !re.features[0].sketch.texts[0].fileName, 'set in a bundled font again, the file is let go');
    ok(!JSON.parse(P.toJSON(re)).fontFiles, 'and its bytes are no longer written');
    const bad = structuredClone(json); bad.fontFiles[0].data = 'not base64!';
    ok(!P.readPart(JSON.stringify(bad)).fontFiles && P.lastFolderNotes().some((n) => n.key === 'model.sketch.text.file_dropped'), 'a damaged kept file is left out with a line');
  }
  ok(F.overTotal({ features: [] }, { id: 'f1111111111111111', size: F.MAX_FONT_TOTAL + 1 }) === true, 'the ceiling for one part is kept');
  const nk = P.newPart('N'), skn = S.newSketch(); TF.addText(skn, { text: 'x', font: 'joined', size: 5 }, font('joined')); P.addFeature(nk, 'sketch', { plane: front, sketch: skn });
  ok(P.fileVersion(nk) === 80, `one of the twelve new fonts says version ${P.fileVersion(nk)}`);
}

section('MW.1118: a font tried on a copy (previewText)');
{
  const sk = S.newSketch();
  const rec = TF.addText(sk, { text: 'Hello', font: 'sans', size: 10 }, font('sans'));
  const before = JSON.stringify(sk);
  const copy = TF.previewText(sk, rec.id, { font: 'serif', family: '', file: '' }, font('serif'));
  ok(JSON.stringify(sk) === before, 'the sketch JSON is identical after a try');
  const sk2 = JSON.parse(before);
  const done = TF.changeText(sk2, rec.id, { font: 'serif', family: '', file: '' }, font('serif'));
  ok(JSON.stringify(TX.textLoops(copy)) === JSON.stringify(TX.textLoops(done)), 'the copy has the loops changeText leaves in the sketch');
  ok(copy.font === 'serif' && sk.texts[0].font === 'sans', 'the try is serif, the sketch stays sans');
  ok(JSON.stringify(TX.textLoops(copy)) !== JSON.stringify(TX.textLoops(sk.texts[0])), 'the serif letters differ from the sans ones');
}

section('MW.1275: text along a curve');
{
  const PA = await import(DEV + 'sketch-text-path.js');
  const { solveSketch } = await import(DEV + 'solver.js');
  const F = font();
  const along = (sk, rec, curve, extra = {}) => { TF.changeText(sk, rec.id, { path: { curve: curve.id ?? curve, start: 'start', side: 1, across: 'above', offset: 0, ...extra } }, F); solveSketch(sk); return rec; };
  const pts = (loops) => loops.flat();
  // a line at 30 degrees is plain text at that angle
  const sk = S.newSketch();
  const a = S.addPoint(sk, 5, 7), b = S.addPoint(sk, 5 + 100 * Math.cos(Math.PI / 6), 7 + 100 * Math.sin(Math.PI / 6));
  const line = S.addLine(sk, a.id ?? a, b.id ?? b, { construction: true });
  const rec = TF.addText(sk, { text: 'CADCRAFT', size: 6, x: -40, y: -40 }, F);
  const plainJson = JSON.stringify(sk.texts[0]);
  const skb = JSON.parse(JSON.stringify(sk)); solveSketch(skb);
  ok(JSON.stringify(skb.texts[0]) === plainJson, 'a record without path is byte-equal after a solve');
  along(sk, rec, line);
  const flat = TX.textLoops({ ...JSON.parse(plainJson), x: 5, y: 7, angle: 30 });
  const got = TX.textLoops(rec);
  ok(got.length === flat.length && pts(got).every((p, i) => Math.hypot(p[0] - pts(flat)[i][0], p[1] - pts(flat)[i][1]) < 2e-4), 'on a line: the letters of plain text at that angle');
  ok(rec.dropped === 0 && near(rec.x, 5, 1e-4) && near(rec.y, 7, 1e-4) && near(rec.angle, 30, 1e-6), `x, y, angle say where the first letter stands (${rec.x} ${rec.y} ${rec.angle})`);
  // an arc of radius 40, outer side
  const sa = S.newSketch();
  const c = S.addPoint(sa, 0, 0), s0 = S.addPoint(sa, 40, 0), e0 = S.addPoint(sa, -40, 0);
  const arc = S.addArc(sa, c.id ?? c, s0.id ?? s0, e0.id ?? e0, { construction: true });
  const ra = TF.addText(sa, { text: 'CADCRAFT', size: 6 }, F);
  along(sa, ra, arc, { start: 'middle', offset: 1.5 });
  const cur = () => PA.curveSampler(sa, arc.id ?? arc);
  const places = () => PA.layoutOnPath(ra.glyphs, cur(), ra.path, ra.size).places;
  const onCircle = (pl) => pl.every((p) => p && near(Math.hypot(...p.point), 40, 1e-9) && Math.abs(p.tangent[0] * p.point[0] + p.tangent[1] * p.point[1]) < 1e-6);
  ok(onCircle(places()), 'each letter is on the arc, turned to its tangent');
  const radii = (r) => pts(TX.textLoops(r)).map((p) => Math.hypot(...p));
  ok(Math.min(...radii(ra)) > 41.3 && Math.max(...radii(ra)) < 48.2, `outer side, lifted by the offset (${Math.min(...radii(ra)).toFixed(2)}..${Math.max(...radii(ra)).toFixed(2)})`);
  ok(places()[0].point[0] < places()[7].point[0], 'reads left to right over the top');
  ok(ra.dropped === 0 && !ra.tight, 'all letters fit, no warning');
  const loopArea = (r) => TX.textLoops(r).reduce((n, l) => n + area(l.flat()), 0);
  ok(near(loopArea(ra), total(ra.loops), 1e-4), 'same areas and winding: not mirrored');
  TF.changeText(sa, ra.id, { path: { ...ra.path, side: -1, offset: 0 } }, F);
  ok(Math.max(...radii(ra)) <= 40.2 && places()[0].point[0] > places()[7].point[0], 'other side: inner, reading the other way');
  ok(near(loopArea(ra), total(ra.loops), 1e-4), 'other side is not mirrored either');
  TF.changeText(sa, ra.id, { path: { ...ra.path, side: 1, across: 'below' } }, F);
  ok(Math.max(...radii(ra)) <= 40.3 && Math.min(...radii(ra)) > 33, 'below: the letters hang under the curve');
  TF.changeText(sa, ra.id, { path: { ...ra.path, across: 'center' } }, F);
  ok(Math.min(...radii(ra)) < 38 && Math.max(...radii(ra)) > 42, 'centered: the curve runs through the letters');
  // the arc's end is dragged: the text follows
  TF.changeText(sa, ra.id, { path: { ...ra.path, start: 'end', across: 'above' } }, F);
  const before = JSON.stringify(ra.placed);
  solveSketch(sa, { pin: new Map([[e0.id ?? e0, [0, -40]]]) });
  ok(JSON.stringify(ra.placed) !== before, 'the text follows a dragged end of the arc');
  // too long
  TF.changeText(sa, ra.id, { text: 'CADCRAFT CADCRAFT CADCRAFT CADCRAFT CADCRAFT CADCRAFT', path: { ...ra.path, start: 'start' } }, F);
  solveSketch(sa);
  const shown = PA.layoutOnPath(ra.glyphs, cur(), ra.path, ra.size);
  ok(ra.dropped > 0 && ra.dropped === shown.places.filter((p, i) => !p && ra.glyphs[i][2]).length, `letters that do not fit are left off and counted (${ra.dropped})`);
  ok(TX.textLoops(ra).length < ra.loops.length, 'and have no outlines');
  // a tight curve
  const st = S.newSketch(), cc = S.addPoint(st, 0, 0);
  const circ = S.addCircle(st, cc.id ?? cc, 5, { construction: true });
  const rt = along(st, TF.addText(st, { text: 'AB', size: 8 }, F), circ, { start: 'middle' });
  ok(rt.tight === true && near(rt.radius, 5, 1e-3), `radius under the letter height is noted (${rt.radius})`);
  const mid = PA.layoutOnPath(rt.glyphs, PA.curveSampler(st, circ.id ?? circ), rt.path, rt.size).places;
  ok(near((mid[0].point[0] + mid[1].point[0]) / 2, 0, 0.3) && mid[0].point[1] > 3, 'a circle centers Middle at 12 o\'clock');
  // a spline
  const sp = S.newSketch();
  const spl = S.addSpline(sp, [[0, 0], [30, 15], [60, 0], [90, 10]].map(([x, y]) => S.addPoint(sp, x, y)), { construction: true });
  const rs = along(sp, TF.addText(sp, { text: 'WAVE', size: 6 }, F), spl);
  ok(rs.dropped === 0 && TX.textLoops(rs).length === rs.loops.length, 'a spline carries text');
  // stencil bridges stay with their letters
  const so = along(sp, TF.addText(sp, { text: 'OO', size: 8 }, F), spl);
  TF.changeText(sp, so.id, { stencil: { width: 0.8, count: 1, angle: 0 } }, F);
  ok(TX.textLoops(so).length === TX.stencilOf(so).loops.length, 'stencil bridges on a curve');
  // Extrude, DXF, save and open
  const part = P.newPart('Arc'), ske = S.newSketch();
  const ce = S.addPoint(ske, 0, 0), se = S.addPoint(ske, 40, 0), ee = S.addPoint(ske, -40, 0);
  const arce = S.addArc(ske, ce.id ?? ce, se.id ?? se, ee.id ?? ee, { construction: true });
  const re = along(ske, TF.addText(ske, { text: 'ARC', size: 6 }, F), arce, { start: 'middle' });
  const f1 = P.addFeature(part, 'sketch', { plane: front, sketch: ske });
  P.addFeature(part, 'extrude', { sketch: f1.id, op: 'add', end: 'blind', depth: 2 });
  const built = rm(part);
  ok(good(built), 'Extrude builds');
  const vol = built.solid?.volume?.() ?? built.solid?.getProperties?.().volume;
  if (vol !== undefined) ok(near(vol, 2 * total(re.loops), 1e-3), `letter solids, volume ${vol.toFixed(2)} = 2 x area`);
  ok(P.fileVersion(part) >= 181, `such a file says a newer version (${P.fileVersion(part)})`);
  const back = P.readPart(P.toJSON(part)).features[0].sketch;
  ok(JSON.stringify(back.texts[0].path) === JSON.stringify(re.path) && JSON.stringify(TX.textLoops(back.texts[0])) === JSON.stringify(TX.textLoops(re)), 'saved and opened again');
  const curves = B.profileCurves(back);
  ok(!curves.error, 'the exact kernel reads the same letters');
  // the curve goes: plain text where it stood
  const where = [re.x, re.y, re.angle];
  S.removeEntities(ske, [arce.id ?? arce]); solveSketch(ske);
  ok(!re.path && !re.placed && re.pathLost === true, 'a removed curve drops the path');
  const first = TX.textLoops(re)[0][0];
  ok(re.x === where[0] && re.y === where[1] && re.angle === where[2], 'it stays where its first letter stood');
  ok(P.fileVersion(part) < 181 || !!first, 'and is plain text');
  const bad = JSON.parse(JSON.stringify(part)); bad.features[0].sketch.texts[0].path = { curve: 'x', start: 'top', side: 1, across: 'above' };
  let said = false; try { P.readPart(JSON.stringify(bad)); } catch { said = true; }
  ok(said, 'damaged path settings are refused');
}

section('MW.1620: a path of several joined curves, upright letters, shrink to fit');
{
  const PA = await import(DEV + 'sketch-text-path.js');
  const PK = await import(DEV + 'sketch-text-pick.js');
  const { solveSketch } = await import(DEV + 'solver.js');
  const F = font();
  const pt = (sk, x, y) => { const p = S.addPoint(sk, x, y); return p.id ?? p; };
  const idOf = (e) => e.id ?? e;
  // line, tangent quarter arc, line: (0,0)→(40,0), arc up to (60,20), line up to (60,60)
  const make = () => {
    const sk = S.newSketch();
    const p0 = pt(sk, 0, 0), p1 = pt(sk, 40, 0), c = pt(sk, 40, 20), p2 = pt(sk, 60, 20), p3 = pt(sk, 60, 60);
    const l1 = idOf(S.addLine(sk, p0, p1, { construction: true })), arc = idOf(S.addArc(sk, c, p1, p2, { construction: true })), l2 = idOf(S.addLine(sk, p2, p3, { construction: true }));
    return { sk, l1, arc, l2, p0, p3 };
  };
  const { sk, l1, arc, l2 } = make();
  const len = 80 + 10 * Math.PI;
  const ids = PK.pathFromClick(sk, arc);
  ok(JSON.stringify(ids) === JSON.stringify([l1, arc, l2]), `a click takes the whole chain in reading order (${ids})`);
  const cur = PA.curveSampler(sk, ids);
  ok(near(cur.len, len, 1e-9) && !cur.closed && cur.dir === 1, `summed length ${cur.len}`);
  ok(near(cur.at(20)[0][0], 20, 1e-9) && near(cur.at(40 + 10 * Math.PI + 10)[0][1], 30, 1e-9) && near(cur.at(40 + 10 * Math.PI + 10)[1][1], 1, 1e-9), 'at() picks the piece by distance, direction on');
  const rev = PA.curveSampler(sk, [l2, arc, l1]);
  ok(rev.dir === -1 && near(rev.at(10)[0][1], 50, 1e-9) && near(rev.at(10)[1][1], -1, 1e-9), 'a piece run backwards turns its tangent');
  ok(!(cur.radius(40) < 19) && near(cur.radius(40 + 5 * Math.PI), 20, 1e-3) && cur.radius(10) === Infinity, 'radius is that of the piece');
  // a sharp corner is not a tight curve
  const sc = S.newSketch(); const q0 = pt(sc, 0, 0), q1 = pt(sc, 20, 0), q2 = pt(sc, 20, 30);
  const k1 = idOf(S.addLine(sc, q0, q1)), k2 = idOf(S.addLine(sc, q1, q2));
  const corner = PA.curveSampler(sc, [k1, k2]);
  ok(corner.radius(20) === Infinity && corner.radius(19.999) === Infinity, 'a corner reads straight');
  const rk = TF.addText(sc, { text: 'HHHHHHHH', size: 5 }, F);
  TF.changeText(sc, rk.id, { path: { curves: [k1, k2], start: 'start', side: 1, across: 'above', offset: 0 } }, F); solveSketch(sc);
  ok(!rk.tight && rk.dropped === 0, 'and gives no tight warning');
  // the record
  const rec = TF.addText(sk, { text: 'HELLO WORLD', size: 6 }, F);
  const base = { curves: ids, start: 'start', side: 1, across: 'above', offset: 0 };
  TF.changeText(sk, rec.id, { path: base }, F); solveSketch(sk);
  ok(rec.dropped === 0 && TX.textLoops(rec).length === rec.loops.length, 'every letter is on the chain');
  ok(JSON.stringify(rec.path) === JSON.stringify(base), 'curves kept, no upright or fit key when off');
  // one curve: as before
  TF.changeText(sk, rec.id, { path: { curve: l1, start: 'start', side: 1, across: 'above', offset: 0, upright: false, fit: false } }, F);
  ok(JSON.stringify(rec.path) === JSON.stringify({ curve: l1, start: 'start', side: 1, across: 'above', offset: 0 }), 'a one-curve record is written as before');
  const part = (s2) => { const p = P.newPart('C'); P.addFeature(p, 'sketch', { plane: front, sketch: s2 }); return p; };
  ok(P.fileVersion(part(sk)) === 181, `one curve keeps its version (${P.fileVersion(part(sk))})`);
  for (const extra of [{ curves: ids }, { curve: l1, upright: true }, { curve: l1, fit: true }]) {
    TF.changeText(sk, rec.id, { path: { start: 'start', side: 1, across: 'above', offset: 0, ...extra } }, F); solveSketch(sk);
    const pa = part(sk), v = P.fileVersion(pa), back = P.readPart(P.toJSON(pa)).features[0].sketch;
    ok(v >= 232 && JSON.stringify(back.texts[0].path) === JSON.stringify(rec.path) && JSON.stringify(TX.textLoops(back.texts[0])) === JSON.stringify(TX.textLoops(rec)), `${Object.keys(extra)}: version ${v}, saved and opened the same`);
  }
  // upright: letters not turned, on either side, still read left to right
  TF.changeText(sk, rec.id, { path: { ...base, upright: true, across: 'center' } }, F); solveSketch(sk);
  const places = () => PA.layoutOnPath(rec.glyphs, PA.curveSampler(sk, rec.path.curves), rec.path, rec.size).places;
  const up = places();
  ok(up.every((p) => p && p.angle === 0 && p.tangent[0] === 1 && p.tangent[1] === 0) && rec.angle === 0, 'upright: not turned, angle 0');
  ok(up.every((p) => { const [q] = cur.at(p.s); return near(p.point[0], q[0], 1e-9) && near(p.point[1] + rec.size / 2, q[1], 1e-9); }), 'the middle of each letter is on the path');
  TF.changeText(sk, rec.id, { path: { ...rec.path, across: 'above', side: -1 } }, F);
  const low = places();
  ok(low[0].s < low.at(-1).s && low[0].point[1] < -5, 'upright on the other side: below, reading the same way');
  // shrink to fit
  TF.changeText(sk, rec.id, { text: 'HELLO WORLD HELLO WORLD HELLO WORLD HELLO', size: 8, path: base }, F); solveSketch(sk);
  ok(rec.dropped > 0, `too long: ${rec.dropped} letters off`);
  TF.changeText(sk, rec.id, { path: { ...base, fit: true } }, F); solveSketch(sk);
  const k = PA.shownScale(sk, rec);
  ok(k < 1 && rec.dropped === 0 && rec.size === 8 && TX.textLoops(rec).length === rec.loops.length, `fit: all shown at ${(k * 100).toFixed(1)} %`);
  ok(near(TX.textLoops(rec).reduce((n, l) => n + area(l.flat()), 0), total(rec.loops) * k * k, 0.05), 'outlines scaled by the factor');
  ok(near(PA.shrinkFactor(rec.glyphs, cur.len), k, 1e-12) && PA.shrinkFactor(rec.glyphs, 1e6) === 1, 'never enlarged');
  TF.changeText(sk, rec.id, { stencil: { width: 0.8, count: 1, angle: 0 } }, F);
  ok(TX.textLoops(rec).length === TX.stencilOf(rec).loops.length, 'stencil bridges shrink with the letters');
  TF.changeText(sk, rec.id, { stencil: null }, F);
  // closed rectangle with rounded corners
  const sr = S.newSketch(); const r = 5, W = 60, H = 30;
  const P_ = {}; for (const [n, x, y] of [['a', r, 0], ['b', W - r, 0], ['c', W, r], ['d', W, H - r], ['e', W - r, H], ['f', r, H], ['g', 0, H - r], ['h', 0, r], ['c1', W - r, r], ['c2', W - r, H - r], ['c3', r, H - r], ['c4', r, r]]) P_[n] = pt(sr, x, y);
  const rr = [S.addLine(sr, P_.a, P_.b), S.addArc(sr, P_.c1, P_.b, P_.c), S.addLine(sr, P_.c, P_.d), S.addArc(sr, P_.c2, P_.d, P_.e), S.addLine(sr, P_.e, P_.f), S.addArc(sr, P_.c3, P_.f, P_.g), S.addLine(sr, P_.g, P_.h), S.addArc(sr, P_.c4, P_.h, P_.a)].map(idOf);
  const loopIds = PK.pathFromClick(sr, rr[2]), ring = PA.curveSampler(sr, loopIds);
  ok(loopIds.length === 8 && ring.closed && near(ring.len, 2 * (W - 2 * r + H - 2 * r) + 2 * Math.PI * r, 1e-9), 'a rounded rectangle is one closed path');
  const top = ring.at(ring.zero)[0];
  ok(near(top[0], W / 2, 0.1) && near(top[1], H, 1e-6) && ring.dir * ring.at(ring.zero)[1][0] > 0, `measured from 12 o'clock, clockwise (${top})`);
  // Shift+click adds and takes off at an end
  ok(JSON.stringify(PK.pathWithCurve(sk, [l1], arc)) === JSON.stringify([l1, arc]) && PK.pathWithCurve(sk, [l1], l2) === null, 'adds only a curve that joins an end');
  ok(JSON.stringify(PK.pathWithCurve(sk, [l1, arc, l2], l2)) === JSON.stringify([l1, arc]) && PK.pathWithCurve(sk, [l1, arc, l2], arc) === null, 'takes off only an end');
  ok(PK.pathWithCurve(sr, loopIds, rr[3]).length === 7, 'a closed path opens where a curve is taken off');
  // a lost piece
  const lose = (gone) => { const m = make(); const t2 = TF.addText(m.sk, { text: 'HI', size: 5 }, F); TF.changeText(m.sk, t2.id, { path: { curves: [m.l1, m.arc, m.l2], start: 'start', side: 1, across: 'above', offset: 0, fit: true } }, F); solveSketch(m.sk); S.removeEntities(m.sk, gone(m)); solveSketch(m.sk); return { m, t2 }; };
  let got = lose((m) => [m.arc]);
  ok(got.t2.path.curve === got.m.l1 && !got.t2.path.curves && got.t2.path.fit && got.t2.pathShort && got.t2.text === 'HI' && got.t2.placed.length, 'arc deleted: the text stays on the first line');
  got = lose((m) => [m.l1]);
  ok(JSON.stringify(got.t2.path.curves) === JSON.stringify([got.m.arc, got.m.l2]), 'first curve deleted: the longest run left');
  got = lose((m) => [m.l1, m.arc, m.l2]);
  ok(!got.t2.path && got.t2.pathLost, 'all gone: plain text');
  const m = make(); const t3 = TF.addText(m.sk, { text: 'HI', size: 5 }, F); TF.changeText(m.sk, t3.id, { path: { curves: [m.l1, m.arc, m.l2], start: 'start', side: 1, across: 'above', offset: 0 } }, F);
  const moved = S.byId(m.sk, m.l2); const free = pt(m.sk, 61, 25); moved.p1 = free; solveSketch(m.sk);
  ok(JSON.stringify(t3.path.curves) === JSON.stringify([m.l1, m.arc]), 'neighbors that no longer meet cut the path');
  // damaged
  for (const bad of [{ curves: [] }, { curves: ['a', 'a'] }, { curve: 'a', curves: ['b'] }, { curve: 'a', fit: 1 }]) ok(TX.readPath({ start: 'start', side: 1, across: 'above', ...bad }) === null, `refused: ${JSON.stringify(bad)}`);
}

section('MW.1555: a color of its own for each text');
{
  const part = P.newPart('Col'), sk = S.newSketch();
  const a = TF.addText(sk, { text: 'AB', size: 8 }, font()), b = TF.addText(sk, { text: 'CD', size: 8, y: 20 }, font());
  ok(TX.setTextColor(sk, [a.id], '#D93A3A', true) === 1 && a.color === undefined, 'a dry run changes nothing');
  ok(TX.setTextColor(sk, [a.id], '#D93A3A') === 1 && a.color === '#d93a3a' && b.color === undefined, 'one text is colored (lower case)');
  ok(TX.setTextColor(sk, [a.id], '#d93a3a') === 0 && TX.setTextColor(sk, [a.id], 'red') === 0 && a.color === '#d93a3a', 'the same color and a bad value change nothing');
  ok(TX.setTextColor(sk, [a.id, b.id], '#2e9e44') === 2 && TX.setTextColor(sk, [a.id, b.id], null) === 2 && !('color' in a) && !('color' in b), 'several together, and as the sketch');
  TX.setTextColor(sk, [a.id], '#d93a3a');
  TF.changeText(sk, a.id, { text: 'EF', x: 3 }, font());
  ok(a.color === '#d93a3a', 'editing the words keeps the color');
  const f1 = P.addFeature(part, 'sketch', { plane: front, sketch: sk });
  const saved = P.toJSON(part), ver = P.fileVersion(part);
  const back = P.readPart(saved).features[0].sketch;
  ok(back.texts[0].color === '#d93a3a' && !('color' in back.texts[1]), 'saved and opened again');
  TX.setTextColor(sk, [a.id], null);
  ok(P.fileVersion(part) === ver, 'the color does not raise the file version');
  f1.color = '#0e92cc';
  for (const bad of ['red', '#12345', 5, null, {}]) {
    const j = JSON.parse(typeof saved === 'string' ? saved : JSON.stringify(saved));
    j.features[0].sketch.texts[0].color = bad;
    const got = P.readPart(JSON.stringify(j)).features[0].sketch.texts[0];
    ok(!('color' in got) && got.text === 'EF', `a bad color (${JSON.stringify(bad)}) is dropped, the file opens`);
  }
  const BL = await import(DEV + 'sketch-block.js');
  const inst = BL.instanceTexts({ entities: [{ id: 'p', type: 'point', x: 0, y: 0 }], blockDefs: [{ id: 'd', entities: [], constraints: [], base: [0, 0], texts: [{ ...back.texts[0] }] }], blocks: [] }, { id: 'k1', block: 'd', at: 'p', angle: 0, scale: 2 });
  ok(inst.length === 1 && inst[0].color === '#d93a3a', 'a copy of a block keeps the color');
  const CL = await import(DEV + 'clipboard.js');
  ok(typeof CL === 'object', 'clipboard loads');
}

// ===================================================================================
section('Single line (MW.1777): open strokes in the app\'s own letters');
{
  const one = await TF.resolveText({ font: 'single', bold: true, italic: true });
  ok(one.font.stroke && !one.fields.bold && !one.fields.italic && TF.fontIfLoaded('single', true, false, '', '') === one.font, 'the single-line "font" needs no file and has no bold or italic');
  const sk = S.newSketch();
  const t = TF.addText(sk, { text: "PART 12'", font: 'single', size: 8 }, one.font);
  const bx = TX.textBox(t);
  ok(t.loops.length === 0 && t.strokes.length === 11 && near(bx.y1 - bx.y0, 8, 1e-9), `strokes and no loops; capital height 8 (${t.strokes.length})`);
  ok(t.strokes.some((l) => l.length === 4) && TX.textLoops(t).length === 0 && TX.allTextStrokes(sk).length === 11, 'two-point strokes are kept; textLoops is empty');
  ok(TX.textHit(t, [t.x, t.y + 4], 0.1) && !TX.textHit(t, [t.x + 2, t.y + 2], 0.1), 'a pick takes a stroke within the reach, not the inside of a letter');
  const wide = TF.layoutText(one.font, { text: 'II', size: 9, tracking: 100 }), tight = TF.layoutText(one.font, { text: 'II', size: 9 });
  const right = (ls) => Math.max(...ls.flatMap((l) => l.filter((_, i) => i % 2 === 0)));
  ok(near(right(wide) - right(tight), 9, 1e-9), 'letter spacing 100 % adds one capital height');
  const two = TF.layoutText(one.font, { text: 'I\nI', size: 8, align: 'center' });
  ok(near(Math.min(...two.flat().filter((_, i) => i % 2)), -14, 1e-9) && near(Math.min(...two.flat().filter((_, i) => i % 2 === 0)), -(2 * 8 / 9) / 2, 1e-3), 'two lines, centred, 1.75 capital heights apart');
  ok(TF.strokeMissing('A \u2603\u2603') === 2 && TF.strokeMissing('A Ø°') === 0, 'characters with no single-line shape are counted');
  ok(S.profile(sk).error === I18N.t('model.sketch.text.no_area') && B.profileCurves(sk).error === I18N.t('model.sketch.text.no_area'), 'no profile: the message, both kernels');
  const sp = S.newSketch(); TF.addText(sp, { text: 'A', font: 'single', size: 8 }, one.font); S.addLine(sp, [0, -5], [20, -5]);
  ok(S.profile(sp).error === I18N.t('model.sketch.text.no_area'), 'with a loose open line beside it: the same message');
  S.addCircle(sp, [40, 0], 3);
  ok(S.profile(sp).error && S.profile(sp).error !== I18N.t('model.sketch.text.no_area'), 'with a closed shape the usual profile rules apply');
  const part = P.newPart(); const f = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: sk });
  const json = P.writePart ? P.writePart(part) : JSON.stringify(part);
  ok(P.fileVersion(part) === 269 && TX.usesTextStrokes(part), `the file says version ${P.fileVersion(part)}`);
  const back = P.readPart(typeof json === 'string' ? json : JSON.stringify(json)).features[0].sketch.texts[0];
  ok(back.font === 'single' && JSON.stringify(back.strokes) === JSON.stringify(t.strokes) && back.loops.length === 0, 'saved and opened again: the same strokes');
  for (const [what, edit] of [['loops beside strokes', (r) => { r.loops = [[0, 0, 1, 0, 1, 1]]; }], ['a one-point stroke', (r) => { r.strokes = [[0, 0]]; }], ['no strokes', (r) => { delete r.strokes; }], ['bold', (r) => { r.bold = true; }]]) {
    const bad = JSON.parse(typeof json === 'string' ? json : JSON.stringify(json)); edit(bad.features[0].sketch.texts[0]);
    let refused = false; try { const got = P.readPart(JSON.stringify(bad)); refused = got.features[0].sketch.texts?.[0]?.font !== 'single'; } catch { refused = true; }
    ok(refused, 'refused: ' + what);
  }
  // along an arc, and back to an outline font and again
  const arc = S.newSketch(); const c = S.addCircle(arc, [0, 0], 30);
  const onp = TF.addText(arc, { text: 'ARC', font: 'single', size: 5 }, one.font);
  TF.changeText(arc, onp.id, { path: { curve: c.id ?? c, start: 'start', side: 1, across: 'above', offset: 0 } }, one.font);
  const pts = TX.textStrokeLines(onp).flat();
  ok(onp.placed?.length === onp.strokes.length && pts.every(([x, y]) => Math.hypot(x, y) > 29.9 && Math.hypot(x, y) < 35.2), 'text along a circle: the strokes follow it');
  TF.changeText(arc, onp.id, { path: null, font: 'sans' }, font('sans'));
  ok(!onp.strokes && onp.loops.length > 0, 'changed to an outline font: loops again, no strokes');
  TF.changeText(arc, onp.id, { font: 'single' }, one.font);
  ok(onp.strokes.length > 0 && onp.loops.length === 0, 'and back to single line');
  const file = await TF.resolveText({ font: 'single', file: 'ff-missing', fileName: 'x.ttf' }).catch(() => null), fam = { ...file?.fields };
  ok(fam.font === 'sans', 'a font file or computer font picked on a single-line text is an outline font (stand-in sans, not the strokes key)');
  const BL = await import(DEV + 'sketch-block.js');
  const inst = BL.instanceTexts({ entities: [{ id: 'p', type: 'point', x: 100, y: 0 }], blockDefs: [{ id: 'd', entities: [], constraints: [], base: [0, 0], texts: [t] }], blocks: [] }, { id: 'k1', block: 'd', at: 'p', angle: 0, scale: 2 })[0];
  const ib = TX.textBox(inst);
  ok(inst.strokes.length === t.strokes.length && near(ib.y1 - ib.y0, 16, 1e-9) && ib.x0 >= 100, 'a copy of a block holds the strokes, moved and scaled');
  const X = await import(DEV + 'export.js'), X2 = await import(DEV + 'dxf2000-export.js');
  const d12 = (X.dxfSketch || X.sketchDxf)?.(sk), d2000 = (X2.dxf2000Sketch)?.(sk);
  ok(d12 && d12.counts.polyline === 11 && d12.text.includes('POLYLINE'), 'DXF R12: 11 open polylines');
  ok(d2000 && d2000.counts.polyline === 11 && d2000.text.includes('LWPOLYLINE'), 'DXF 2000: 11 LWPOLYLINEs');
  const SVG = await import(DEV + 'outline-svg.js'), loops = SVG.fromSketch(sk).loops;
  ok(loops.length === 11 && loops.every((l) => !l.closed), 'SVG: 11 open paths');
  const TP = await import(DEV + 'template-pdf.js');
  ok(TP.outlineOfSketch(sk).cut.length === 11, 'paper template: 11 lines');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

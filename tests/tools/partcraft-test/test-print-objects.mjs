#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-print-objects.mjs — 0.16 MW.1302: which bodies are printed as one object (print-objects.js), the 3MF written for it (export.js
 * threeMf, asm-print-plate.js plate3mf), the choice kept with the part. The meshes are a few boxes; every number is counted by hand.
 *   node tools/partcraft-test/test-print-objects.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEV = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/partcraft/dev/');
const O = await import(DEV + 'print-objects.js');
const X = await import(DEV + 'export.js');
const PL = await import(DEV + 'asm-print-plate.js');
const P = await import(DEV + 'part.js');
const EM = await import(DEV + 'export-mesh.js');
const CP = await import(DEV + 'print-copies-ui.js');

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const same = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ' — got ' + JSON.stringify(a));

// ---- meshes: quads with corners in the order seen from outside
const mesh = (quads) => {
  const positions = [], indices = [];
  for (const q of quads) { const n = positions.length / 3; positions.push(...q.flat()); indices.push(n, n + 1, n + 2, n, n + 2, n + 3); }
  return { positions: Float64Array.from(positions), indices: Uint32Array.from(indices) };
};
const faces = (x0, y0, z0, x1, y1, z1) => ({
  bottom: [[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]], top: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]],
  front: [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], back: [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]],
  left: [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], right: [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]],
});
const box = (...a) => mesh(Object.values(faces(...a)));
/** A 60 × 40 × 4 lid with a 20 × 10 × 1 pocket in its top face. */
const lid = () => {
  const o = faces(0, 0, 0, 60, 40, 4), p = faces(10, 10, 3, 30, 20, 4), top = (x0, y0, x1, y1) => faces(x0, y0, 0, x1, y1, 4).top;
  const turned = (q) => [...q].reverse();   // the pocket's walls look into the pocket
  return mesh([o.bottom, o.front, o.back, o.left, o.right, top(0, 0, 60, 10), top(0, 20, 60, 40), top(0, 10, 10, 20), top(30, 10, 60, 20),
    faces(10, 10, 2, 30, 20, 3).top, turned(p.front), turned(p.back), turned(p.left), turned(p.right)]);
};
const body = (id, name, color, m) => ({ id, name, color, positions: m.positions, indices: m.indices });
const goal = () => [body('a', 'Lid', '#8b8f94', lid()), body('b', 'Plate', '#c62828', box(10, 10, 3, 30, 20, 4)), body('c', 'Peg', '#1565c0', box(70, 0, 0, 74, 4, 10))];
const short = (g) => g.map((x) => [x.host, x.parts]);

// ---- finding the groups
same(short(O.findGroups(goal())), [['a', ['b']]], 'the Goal: the plate belongs to the lid, the peg to nothing');
same(O.findGroups(goal())[0].why, { b: 'in' }, 'because it sits in it');
same(short(O.findGroups([...goal()].reverse())), [['a', ['b']]], 'the order of the bodies does not matter');
same(short(O.findGroups(goal().map((b) => ({ id: b.id, mesh: { positions: b.positions, indices: b.indices } })))), [['a', ['b']]], 'a body may carry its mesh under mesh');
same(short(O.findGroups([body('big', 'Block', null, box(0, 0, 0, 20, 20, 20)), body('s', 'Core', null, box(5, 5, 5, 9, 9, 9))])), [['big', ['s']]], 'a body wholly inside another');
same(O.findGroups([body('a', 'A', null, box(0, 0, 0, 10, 10, 10)), body('b', 'B', null, box(10, 9.6, 0, 18, 17.6, 8))]), [], 'side by side touching on a small strip: not grouped');
same(O.findGroups([body('a', 'A', null, box(0, 0, 0, 10, 10, 10)), body('b', 'B', null, box(10, 10, 0, 18, 18, 8))]), [], 'touching on an edge only: not grouped');
same(O.findGroups([body('a', 'A', null, box(0, 0, 0, 10, 10, 10)), body('b', 'B', null, box(10.2, 0, 0, 18, 8, 8))]), [], 'a gap of 0.2 mm is not touching');
same(O.findGroups([body('a', 'A', null, box(0, 0, 0, 40, 40, 4)), body('p', 'Plate', null, box(5, 5, 4.02, 25, 15, 5.02))]).map((g) => g.why.p), ['flat'], 'a plate lying on top (gap 0.02) is grouped as lying flat');
same(O.findGroups([body('a', 'A', null, box(0, 0, 0, 40, 40, 4)), body('p', 'Post', null, box(5, 5, 4, 7, 7, 40))]), [], 'a tall post standing on it shares too little surface');
same(O.findGroups([body('a', 'A', null, box(0, 0, 0, 10, 10, 10)), body('b', 'B', null, box(20, 0, 0, 30, 10, 10))]), [], 'two equal bodies apart');
same(O.findGroups([body('a', 'A', null, box(0, 0, 0, 10, 10, 10)), body('b', 'B', null, box(10, 0, 0, 20, 10, 10))]), [], 'two equal bodies side by side: neither is the smaller');
same(O.findGroups([body('a', 'A', null, box(0, 0, 0, 30, 30, 10)), body('r', 'Rod', null, box(12, 12, -5, 14, 14, 15))]), [], 'a rod right through a solid body is not inside it');
same(short(O.findGroups([body('h', 'Host', null, box(0, 0, 0, 60, 40, 4)), body('i', 'One', null, box(2, 2, 3, 12, 12, 4)), body('j', 'Two', null, box(30, 2, 3, 40, 12, 4))])), [['h', ['i', 'j']]], 'a host with two inlays');
same(short(O.findGroups([body('h', 'Host', null, box(0, 0, 0, 40, 40, 10)), body('m', 'Mid', null, box(5, 5, 5, 25, 25, 10)), body('s', 'Small', null, box(6, 6, 9, 8, 8, 10))])), [['h', ['m', 's']]], 'a part of a part joins the top host');

// ---- the choice made by hand
const found = O.findGroups(goal()), ids = ['a', 'b', 'c'];
same(O.applyChoice(found, { alone: ['b'] }, ids), [], 'Print on its own');
same(short(O.applyChoice(found, { into: { c: 'a' } }, ids)), [['a', ['b', 'c']]], 'Put into');
same(O.applyChoice(found, { into: { c: 'a' } }, ids)[0].why.c, 'hand', 'and it says so');
same(short(O.applyChoice(found, { into: { a: 'c' } }, ids)), [['c', ['a', 'b']]], 'a host put into another takes its parts along (one level)');
same(short(O.applyChoice(found, { into: { a: 'b' } }, ids)), [['a', ['b']]], 'a host is not put into its own part');
same(O.applyChoice(found, { off: true }, ids), [], 'unticked');
same(short(O.applyChoice(found, { alone: ['gone'], into: { gone: 'a', c: 'gone' } }, ids)), [['a', ['b']]], 'deleted bodies drop out without an error');
same(O.applyChoice(found, null, ['a', 'c']), [], 'the plate deleted: no group is left');
same(O.cleanPrintObjects({ off: 'yes', alone: [1, 'b', 'b', null], into: { a: 1, b: 'b', c: 'a' }, more: 1 }), { alone: ['b'], into: { c: 'a' } }, 'the kept choice is cleaned');
same(O.cleanPrintObjects({ alone: [], into: [] }), null, 'nothing chosen is nothing kept');
same(O.cleanPrintObjects('x'), null, 'not an object');
{
  const part = P.newPart('Kept'); part.printObjects = { alone: ['b'], into: { c: 'a' }, junk: 1 };
  same(P.readPart(P.toJSON(part)).printObjects, { alone: ['b'], into: { c: 'a' } }, 'the choice is kept with the part and read back');
  same(P.readPart(P.toJSON(P.newPart('Plain'))).printObjects, undefined, 'a part without one has none');
}

// ---- the 3MF, read back
const unzip = (b) => { const d = Buffer.from(b), out = {}; let o = 0; while (o + 30 <= d.length && d.readUInt32LE(o) === 0x04034b50) { const cs = d.readUInt32LE(o + 18), nl = d.readUInt16LE(o + 26), xl = d.readUInt16LE(o + 28); out[d.subarray(o + 30, o + 30 + nl).toString()] = d.subarray(o + 30 + nl + xl, o + 30 + nl + xl + cs).toString('utf8'); o += 30 + nl + xl + cs; } return out; };
const model = (b) => unzip(b)['3D/3dmodel.model'];
const n = (s, re) => (s.match(re) || []).length;
const counts = (x) => [n(x, /<item /g), n(x, /<mesh>/g), n(x, /<components>/g)];
const colors = (x) => [...x.matchAll(/displaycolor="(#[0-9A-F]{6})FF"/g)].map((m) => m[1]).sort();
{
  const x = model(X.threeMf(null, 'lid', { objects: O.autoEntries(goal(), null) }));
  same(counts(x), [2, 3, 1], 'the Goal: 2 build items, 3 mesh objects, 1 components object');
  same(colors(x), ['#1565C0', '#8B8F94', '#C62828'], 'gray, red and blue');
  const objs = [...x.matchAll(/<object id="(\d+)" type="model" name="([^"]*)"( pid="1" pindex="\d+")?>/g)].map((m) => [m[1], m[2], !!m[3]]);
  same(objs, [['2', 'Lid', true], ['3', 'Plate', true], ['4', 'Peg', true], ['5', 'Lid', false]], 'the parts carry the colors, the whole carries none, and it comes after them');
  same([...x.matchAll(/<component objectid="(\d+)"/g)].map((m) => m[1]), ['2', '3'], 'the lid and the plate are its parts');
  same([...x.matchAll(/<item objectid="(\d+)"/g)].map((m) => m[1]), ['5', '4'], 'built: the whole and the peg');
  same(counts(model(X.threeMf(null, 'lid', { objects: O.autoEntries(goal(), { alone: ['b'] }) }))), [3, 3, 0], 'Print on its own: three build items');
  same(counts(model(X.threeMf(null, 'lid', { objects: O.autoEntries(goal(), { off: true }) }))), [3, 3, 0], 'unticked: three build items');
  ok(Buffer.from(X.threeMf(null, 'lid', { objects: O.autoEntries(goal(), { off: true }) })).equals(Buffer.from(X.threeMf(null, 'lid', { objects: goal() }))), 'unticked: the same bytes as without this row');
  let given = null;
  X.threeMf(null, 'lid', { objects: O.autoEntries(goal(), null), finish: (parts, objs_) => { given = objs_; return parts; } });
  same(given, [5, 4], 'per-object slicer settings are told the objects that are built');
  // MW.1761: the three choices
  const all = model(X.threeMf(null, 'lid', { objects: O.autoEntries(goal(), { one: true }, 'lid') }));
  same([counts(all), [...all.matchAll(/<component /g)].length, colors(all)], [[1, 3, 1], 3, ['#1565C0', '#8B8F94', '#C62828']], 'all as one: one build item, three components, colors kept');
  same([O.objectsMode(null), O.objectsMode({ off: true }), O.objectsMode({ one: true }), O.objectsMode({ one: true, off: true })], ['setup', 'each', 'one', 'each'], 'the three choices');
  same(O.cleanPrintObjects({ one: true, alone: ['b'] }), { one: true, alone: ['b'] }, 'the choice is kept, the hand choices with it');
  same(O.withObjectsMode({ printObjects: { off: true, alone: ['b'] } }, 'one').printObjects, { alone: ['b'], one: true }, 'a choice asked for replaces the kept one');
  ok(O.modeEntries(goal(), null, 'lid').length === 3, 'as set up: modeEntries leaves the list');
  const one = model(X.threeMf(null, 'lid', { objects: O.autoEntries(goal().map((b) => ({ ...b, color: null })), null) }));
  same([counts(one), colors(one)], [[2, 3, 1], []], 'one color: still one object of two parts');
}
{   // MW.1761: an assembly's 3MF: each copy its own build item as before, or all as components of one; see-through parts
  const AD = await import(DEV + 'asm-drawing.js');
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const asm = (see, opt) => { const parts = new Map([['p1', { name: 'A', mesh: box(0, 0, 0, 1, 1, 1), color: '#c62828', ...(see ? { see } : {}) }]]); return model(AD.assembly3mf('Two', parts, [{ pid: 'p1', matrix: I }, { pid: 'p1', matrix: I.map((v, i) => (i === 12 ? 5 : v)) }], null, null, 'mm', opt)); };
  same([asm(null) === asm(null, { one: false }), counts(asm(null)), counts(asm(null, { one: true }))], [true, [2, 1, 0], [1, 1, 1]], 'assembly: two items, or one object of two components');
  same([...asm(null, { one: true }).matchAll(/<component objectid="\d+" transform="[^"]+"/g)].length, 2, 'assembly: the components carry the placements');
  ok(asm({ alpha: 0.5 }).includes('displaycolor="#C6282880"'), 'assembly: a see-through part');
  const tri = asm({ tri: box(0, 0, 0, 1, 1, 1).indices.filter((_, i) => i % 3 === 0).reduce((out, _, i) => (out.push(i < 2 ? 0.25 : 1), out), []) });
  ok(tri.includes('displaycolor="#C6282840"') && tri.includes('displaycolor="#C62828FF"') && /<triangle [^>]*p1=/.test(tri), 'assembly: see-through bodies of one part, by triangle');
}
{   // bodies colored by their faces: in a grouped file each carries its one color itself, not a default under it
  const painted = goal().map((b) => ({ ...b, color: '#c8c8c8', triColors: new Array(b.indices.length / 3).fill(b.color) }));
  same(colors(model(X.threeMf(null, 'lid', { objects: O.autoEntries(painted, null) }))), ['#1565C0', '#8B8F94', '#C62828'], 'face colors, grouped: gray, red and blue only');
  ok(O.autoEntries(painted, { off: true }) === painted, 'unticked: the list as it came');
  const two = painted.map((b) => ({ ...b, triColors: b.triColors.map((c, t) => (t ? c : '#000000')) }));
  ok(O.autoEntries(two, null)[0].parts[0].triColors.length > 1, 'a body of two colors keeps them on its triangles');
}
{   // a Flush Emboss's fill is an object of the 3MF already: it is grouped with the body it sits in
  const part = P.newPart('Emboss'), l = lid(), plate = box(10, 10, 3, 30, 20, 4);
  const objects = EM.threeMfObjects(part, {}, l, 'Lid', [{ id: 'f1:0', name: 'Emboss inlay', color: '#d93025', ...plate }]);
  same(objects.map((o) => o.id), ['part', 'inlay:f1:0'], 'the body and the inlay have ids');
  same(counts(model(X.threeMf(null, 'emboss', { objects: O.autoEntries(objects, null) }))), [1, 2, 1], 'the inlay prints as a part of the body');
}

// ---- the plate of copies
{
  const g = goal(), entry = { name: 'Lid', parts: [{ name: 'Lid', mesh: g[0] }, { name: 'Plate', mesh: g[1] }], x: 5, y: 6 };
  const x = model(PL.plate3mf([entry, { ...entry, name: 'Lid 2', x: 80 }, { name: 'Peg', mesh: g[2], x: 0, y: 0 }]));
  same(counts(x), [3, 5, 2], 'a grouped object on a plate: each copy is one build item');
  same([...x.matchAll(/<item objectid="(\d+)"/g)].map((m) => m[1]), ['6', '7', '5'], 'and the items point at the right objects');
  const whole = { positions: Float64Array.from(g.flatMap((b) => [...b.positions])), indices: Uint32Array.from(g.flatMap((b, k) => [...b.indices].map((i) => i + g.slice(0, k).reduce((s, q) => s + q.positions.length / 3, 0)))) };
  const plan = CP.copiesPlan(whole, { bed: [220, 220], gap: 5, copies: 'n', n: 2, down: [0, 0, -1] });
  same(counts(model(CP.copiesFile(plan, 'Lid', 'lid').data)).slice(0, 1), [2], 'Several copies on a plate: one build item a copy, as before');
}

console.log(`print-objects: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

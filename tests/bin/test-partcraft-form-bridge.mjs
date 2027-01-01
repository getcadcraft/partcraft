#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-partcraft-form-bridge.mjs: MW.1732, Bridge in the Form workspace (form.js bridge): rows, twist, blend and openings
 * with different numbers of edges.
 *   node bin/test-partcraft-form-bridge.mjs [--build dev] [--verbose]
 * The cage edits, and the panel's status line against a stand-in page (no browser, no kernel). Ends with one line
 * "N passed, M failed".
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const APP = path.join(ROOT, 'public_html/assets/apps/partcraft', opt('--build', 'dev'));
const VERBOSE = args.includes('--verbose');
const load = (f) => import(pathToFileURL(path.join(APP, f)).href);
const I18n = await load('i18n.js');
I18n.init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
const F = await load('form.js');

let pass = 0, fail = 0;
const ok = (c, name, extra = '') => { if (c) { pass++; if (VERBOSE) console.log('  ok  ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' - ' + extra : '')); } };
const section = (s) => console.log('\n' + s);
const tried = (fn) => { try { return fn(); } catch (e) { return e; } };

/** A closed body moved by d, and several of them as one cage. */
const moved = (c, d) => ({ ...c, verts: c.verts.map((p) => p.map((x, i) => x + d[i])) });
function join(...cages) {
  const out = { ...F.emptyForm(), verts: [], faces: [] };
  for (const c of cages) { const n = out.verts.length; out.verts.push(...c.verts.map((p) => [...p])); out.faces.push(...c.faces.map((f) => f.map((v) => v + n))); }
  return out;
}
const mid = (cage, f) => f.reduce((s, v) => s.map((x, i) => x + cage.verts[v][i] / f.length), [0, 0, 0]);
/** The face whose centre is at `at`. */
const faceAt = (cage, at) => cage.faces.findIndex((f) => mid(cage, f).every((x, i) => Math.abs(x - at[i]) < 1e-6));
const same = (p, q) => p.every((x, i) => Math.abs(x - q[i]) < 1e-9);
const hasPoint = (cage, p) => cage.verts.findIndex((q) => same(p, q));
/** The faces that hold vertices from both heights y0 and y1, or lie between them. */
const between = (cage, y0, y1) => cage.faces.filter((f) => { const ys = f.map((v) => cage.verts[v][1]); return Math.min(...ys) >= y0 - 1e-9 && Math.max(...ys) <= y1 + 1e-9 && Math.max(...ys) - Math.min(...ys) > 1e-9; });
const closed = (cage) => F.formStats(cage).boundary === 0;
const edgeBetween = (cage, p, q) => { const a = hasPoint(cage, p), b = hasPoint(cage, q); return a >= 0 && b >= 0 && cage.faces.some((f) => f.some((v, i) => { const w = f[(i + 1) % f.length]; return (v === a && w === b) || (v === b && w === a); })); };

// a box under a box (both 4-sided), and a box under a cylinder with `n` sides; the gap runs from y = 5 to y = 25
const boxes = () => join(F.box(1, 1, 1, 10, 10, 10), moved(F.box(1, 1, 1, 10, 10, 10), [0, 30, 0]));
const boxCyl = (n) => join(F.box(1, 1, 1, 10, 10, 10), moved(F.cylinder(n, 1, 7, 10), [0, 30, 0]));
const low = (c) => ({ face: faceAt(c, [0, 5, 0]) });
const high = (c) => ({ face: faceAt(c, [0, 25, 0]) });
const sizes = (faces) => faces.map((f) => f.length).join('');

/**
 * The Form workspace's Bridge panel without a browser: pick the two faces by clicks, press Bridge, type each value in turn,
 * and return what the status line says after each.
 */
async function panelStatus(cage, faces, typed) {
  await load('ws-form.js');
  const ws = (await load('workspaces.js')).getWorkspace('form');
  const el = (tag, props = {}, ...kids) => ({ ...props, tag, dataset: { ...props.dataset }, style: {}, kids, on: {},
    addEventListener(type, fn) { this.on[type] = fn; }, append(...more) { this.kids.push(...more); }, focus() {}, select() {} });
  const find = (node, key, value) => (node?.dataset?.[key] === value ? node : (node?.kids || []).reduce((hit, k) => hit || find(k, key, value), null));
  class Any { constructor() { this.userData = {}; } setAttribute() {} setIndex() {} computeVertexNormals() {} add() {} }
  class Vector3 { project() { return { x: -1, y: 1 }; } }   // every point of the cage lands in one corner, away from the clicks
  const overlays = new Map(), said = [], heard = [];
  let study = { cage, editing: null }, box = null, face = 0;
  const host = {
    el, THREE: new Proxy({ Vector3 }, { get: (o, k) => o[k] || Any }), part: { features: [] }, P: { featureById: () => null },
    study: () => study, setStudy: (kind, next) => { study = next; }, status: (text) => said.push(text), focusStage() {},
    renderPanel() { box = el('div'); ws.renderPanel(host, box); }, renderAll() { host.renderPanel(); }, tokens: () => ({ sel: '#000', under: '#000' }),
    view: { overlays, setOverlay: (id, o) => overlays.set(id, o), setPartVisible() {}, render() {}, canvas: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 1000 }) },
      ray: () => ({ ray: { origin: { x: 0, y: 0, z: 0 }, direction: { x: 0, y: 0, z: 1 } }, intersectObject: (surface) => [{ faceIndex: surface.userData.faceOfTri.indexOf(face), distance: 1e9 }] }) },
  };
  host.renderPanel();
  for (const [i, f] of faces.entries()) { face = f; ws.onPick(null, host, { clientX: 500, clientY: 500, shiftKey: i > 0 }); }
  find(box, 'formAct', 'bridge').onclick();
  for (const [key, value] of typed) {
    const input = find(box, 'bridge', key);
    input.value = String(value);
    input.on.input();
    heard.push(said.at(-1));
  }
  return heard;
}

section('Equal numbers of edges, as before');
{
  const c = boxes(), r = F.bridge(c, low(c), high(c)), tube = between(r, 5, 25);
  ok(tube.length === 4 && tube.every((f) => f.length === 4) && closed(r), 'four faces join the two openings', sizes(tube));
  ok([[-5, -5], [-5, 5], [5, -5], [5, 5]].every(([x, z]) => edgeBetween(r, [x, 5, z], [x, 25, z])), 'each corner meets the corner above it');
  const rows = F.bridge(c, low(c), high(c), { segments: 4 });
  ok(rows.verts.length === c.verts.length + 12 && between(rows, 5, 25).length === 16 && closed(rows), 'four rows add three rings of points');
}

section('Twist');
{
  const c = boxes(), r = F.bridge(c, low(c), high(c), { twist: 1 });
  const corners = [[-5, -5], [-5, 5], [5, 5], [5, -5]];
  const step = corners.map(([x, z]) => corners.findIndex(([u, v]) => edgeBetween(r, [x, 5, z], [u, 25, v])));
  ok(step.every((s, i) => s >= 0 && s !== i) && new Set(step).size === 4 && new Set(step.map((s, i) => (s - i + 4) % 4)).size === 1, 'one step: every corner meets the next one round', String(step));
  ok(JSON.stringify(F.bridge(c, low(c), high(c), { twist: 4 })) === JSON.stringify(F.bridge(c, low(c), high(c))), 'a whole turn is no twist');
}

section('Different numbers of edges');
for (const [n, triangles] of [[8, 4], [6, 2], [7, 3]]) {
  const c = boxCyl(n);
  for (const [a, b, order] of [[low(c), high(c), 'box first'], [high(c), low(c), 'cylinder first']]) {
    const r = tried(() => F.bridge(c, a, b)), of = ' (4 and ' + n + ', ' + order + ')';
    if (r instanceof Error) { ok(false, 'joined' + of, r.message); continue; }
    const tube = between(r, 5, 25);
    ok(tube.length === n && tube.filter((f) => f.length === 3).length === triangles && tube.filter((f) => f.length === 4).length === 4 && closed(r), 'one face for each edge of the larger side, ' + triangles + ' of them triangles' + of, sizes(tube));
    ok(r.verts.length === c.verts.length && c.faces.length - 2 + n === r.faces.length, 'no point is added with one row' + of);
  }
}
{
  // spread evenly: going round the tube, the triangles are as far apart as the count allows
  const c = boxCyl(8), r = F.bridge(c, low(c), high(c));
  const tube = between(r, 5, 25).map((f) => ({ n: f.length, a: Math.atan2(mid(r, f)[2], mid(r, f)[0]) })).sort((p, q) => p.a - q.a);
  ok(tube.every((x, i) => x.n !== tube[(i + 1) % tube.length].n), 'triangles and squares take turns', tube.map((x) => x.n).join(''));
}
{
  const c = boxCyl(8), r = F.bridge(c, low(c), high(c), { segments: 3 });
  const tube = between(r, 5, 25);
  ok(r.verts.length === c.verts.length + 16 && tube.length === 24 && tube.filter((f) => f.length === 3).length === 4 && closed(r), 'three rows: two rings of eight points, the triangles in the last row', sizes(tube));
  ok(tried(() => (F.patches(r), F.limitMesh(r, 2), true)) === true, 'the smooth surface and its patches are made');
}
{
  // twist 0 is the shortest pairing of the points that are really joined: an eight-sided opening turned by 25 degrees
  const turn = 25 * Math.PI / 180, cyl = F.cylinder(8, 1, 12, 10);
  const c = join(F.box(1, 1, 1, 10, 10, 10), moved({ ...cyl, verts: cyl.verts.map(([x, y, z]) => [x * Math.cos(turn) + z * Math.sin(turn), y, z * Math.cos(turn) - x * Math.sin(turn)]) }, [0, 30, 0]));
  const spans = (twist) => {
    const r = F.bridge(c, low(c), high(c), { twist }), seen = new Map();
    for (const f of between(r, 5, 25)) f.forEach((v, i) => { const w = f[(i + 1) % f.length], p = r.verts[v], q = r.verts[w]; if (Math.abs(p[1] - q[1]) > 1) seen.set(F.ek(v, w), p.reduce((s, x, k) => s + (x - q[k]) ** 2, 0)); });
    return [...seen.values()].reduce((s, d) => s + d, 0);
  };
  const all = [-4, -3, -2, -1, 0, 1, 2, 3].map(spans);
  ok(all.every((d) => spans(0) <= d + 1e-9), 'unequal counts: no twist gives shorter joins than twist 0', all.map((d) => d.toFixed(1)).join(' '));
}
{
  // nor does it hang on where a loop starts: whichever open edge names each hole, the joins are as short (4 and 5 edges)
  const turn = 10 * Math.PI / 180, cyl = F.cylinder(5, 1, 7, 10);
  const c = join(F.box(1, 1, 1, 10, 10, 10), moved({ ...cyl, verts: cyl.verts.map(([x, y, z]) => [x * Math.cos(turn) + z * Math.sin(turn), y, z * Math.cos(turn) - x * Math.sin(turn)]) }, [0, 30, 0]));
  const taken = [low(c).face, high(c).face], cage = { ...c, faces: c.faces.filter((_, i) => !taken.includes(i)) };
  const edgesOf = (i) => c.faces[i].map((v, k) => F.ek(v, c.faces[i][(k + 1) % c.faces[i].length]));
  const lengths = (r) => {
    const seen = new Map();
    for (const f of between(r, 5, 25)) f.forEach((v, i) => { const w = f[(i + 1) % f.length], p = r.verts[v], q = r.verts[w]; if (Math.abs(p[1] - q[1]) > 1) seen.set(F.ek(v, w), p.reduce((s, x, k) => s + (x - q[k]) ** 2, 0)); });
    return [...seen.values()].reduce((s, d) => s + d, 0);
  };
  const got = new Set();
  for (const a of edgesOf(taken[0])) for (const b of edgesOf(taken[1])) got.add(lengths(F.bridge(cage, { edge: a }, { edge: b })).toFixed(6));
  ok(got.size === 1, 'unequal counts: any edge of either hole gives the same joins', [...got].join(' '));
}

section('Openings, named by one open edge each');
{
  const edgeKey = (a, b) => Math.min(a, b) + ',' + Math.max(a, b);
  /** The cage with those faces taken away, and one open edge of each hole. */
  const opened = (c, ...faces) => ({ cage: { ...c, faces: c.faces.filter((_, i) => !faces.includes(i)) }, picks: faces.map((i) => ({ edge: edgeKey(c.faces[i][0], c.faces[i][1]) })) });
  const b = boxes(), o = opened(b, low(b).face, high(b).face), r = F.bridge(o.cage, ...o.picks), tube = between(r, 5, 25);
  ok(tube.length === 4 && tube.every((f) => f.length === 4) && closed(r), 'two openings of four edges are joined', sizes(tube));
  ok([[-5, -5], [-5, 5], [5, -5], [5, 5]].every(([x, z]) => edgeBetween(r, [x, 5, z], [x, 25, z])), 'corner to corner');
  const c = boxCyl(7), p = opened(c, low(c).face, high(c).face), u = tried(() => F.bridge(p.cage, ...p.picks));
  const odd = u instanceof Error ? [] : between(u, 5, 25);
  ok(odd.length === 7 && odd.filter((f) => f.length === 3).length === 3 && closed(u), 'openings of four and seven edges: three triangles', u instanceof Error ? u.message : sizes(odd));
  const s = join(F.box(1, 1, 1, 10, 10, 10), moved(F.box(1, 1, 1, 10, 10, 10), [30, 0, 0]));
  const q = opened(s, faceAt(s, [0, 5, 0]), faceAt(s, [30, 5, 0])), bent = F.bridge(q.cage, ...q.picks, { segments: 4, blend: 1 });
  ok(bent.verts.slice(q.cage.verts.length).every((v) => v[1] > 5 + 1e-6) && closed(bent), 'with blend the tube rises out of the openings, not into the boxes');
}

section('Blend: the tube leaves each opening straight on');
{
  // two openings that face the same way: the tops of two boxes side by side
  const c = join(F.box(1, 1, 1, 10, 10, 10), moved(F.box(1, 1, 1, 10, 10, 10), [30, 0, 0]));
  const a = { face: faceAt(c, [0, 5, 0]) }, b = { face: faceAt(c, [30, 5, 0]) };
  const ring = (r) => r.verts.slice(c.verts.length);   // the points the rows add
  const flat = F.bridge(c, a, b, { segments: 4 });
  ok(ring(flat).length === 12 && ring(flat).every((p) => Math.abs(p[1] - 5) < 1e-9), 'with no blend the rows run straight across');
  const bent = F.bridge(c, a, b, { segments: 4, blend: 1 });
  ok(ring(bent).every((p) => p[1] > 5 + 1e-6) && closed(bent), 'with blend they rise from the openings before they cross', String(Math.min(...ring(bent).map((p) => p[1]))));
  const half = F.bridge(c, a, b, { segments: 4, blend: 0.5 });
  ok(ring(half).every((p, i) => Math.abs(p[1] - (5 + (ring(bent)[i][1] - 5) / 2)) < 1e-9), 'half blend goes half as far');
  ok(JSON.stringify(F.bridge(c, a, b, { blend: 1 })) === JSON.stringify(F.bridge(c, a, b)), 'one row has nothing to bend');
  const s = boxes();
  const straight = F.bridge(s, low(s), high(s), { segments: 4 }), facing = F.bridge(s, low(s), high(s), { segments: 4, blend: 1 });
  ok(facing.verts.every((p, i) => same(p, straight.verts[i])), 'openings that face each other stay straight');
  // top to bottom of one box: the tube runs through the body, so blend leaves inwards and nothing folds
  const big = F.box(1, 1, 1, 100, 100, 100), top = { face: faceAt(big, [0, 50, 0]) }, bottom = { face: faceAt(big, [0, -50, 0]) };
  const hole = F.bridge(big, top, bottom, { segments: 8 }), bentHole = F.bridge(big, top, bottom, { segments: 8, blend: 1 });
  ok(bentHole.verts.every((p, i) => same(p, hole.verts[i])) && closed(bentHole), 'a tube through the body is not turned outwards by blend', String(Math.max(...bentHole.verts.map((p) => Math.abs(p[1])))));
  // from the left half of a flat slab's top to the right half of its bottom: still through the body, so blend stays inside
  const slab = F.box(2, 1, 1, 100, 10, 100);
  const inside = F.bridge(slab, { face: faceAt(slab, [-25, 5, 0]) }, { face: faceAt(slab, [25, -5, 0]) }, { segments: 8, blend: 1 });
  ok(inside.verts.every((p) => Math.abs(p[1]) < 5 + 1e-9) && closed(inside), 'offset openings on opposite sides: blend stays inside the slab', String(Math.max(...inside.verts.map((p) => Math.abs(p[1])))));
  // two tops tilted a hundredth of a degree away from each other still arch over: only a real angle turns a tube inwards
  const pair = join(F.box(1, 1, 1, 10, 10, 10), moved(F.box(1, 1, 1, 10, 10, 10), [30, 0, 0]));
  const tilted = { ...pair, verts: pair.verts.map((p) => (p[1] > 0 && (p[0] === 5 || p[0] === 25) ? [p[0], p[1] + 0.002, p[2]] : p)) };
  const arch = F.bridge(tilted, { face: faceAt(tilted, [0, 5.001, 0]) }, { face: faceAt(tilted, [30, 5.001, 0]) }, { segments: 8, blend: 1 });
  ok(arch.verts.slice(tilted.verts.length).every((p) => p[1] > 5), 'a slight tilt apart does not send the tube into the boxes', String(Math.min(...arch.verts.slice(tilted.verts.length).map((p) => p[1]))));
  // every pair of faces on two sides of a box, right angles included, and on long and thin ones: blend keeps inside it
  for (const [nx, ny, nz, sx, sy, sz] of [[2, 2, 2, 100, 100, 100], [4, 1, 1, 200, 10, 10], [4, 1, 2, 200, 4, 40]]) {
    const b = F.box(nx, ny, nz, sx, sy, sz), half = [sx / 2, sy / 2, sz / 2];
    const mids = b.faces.map((face) => [0, 1, 2].map((k) => face.reduce((s, v) => s + b.verts[v][k], 0) / face.length));
    const side = (m) => [0, 1, 2].find((k) => Math.abs(Math.abs(m[k]) - half[k]) < 1e-9) * 2 + (m.some((x, k) => x >= half[k] - 1e-9) ? 1 : 0);
    let tried = 0, worst = 0;
    for (let i = 0; i < b.faces.length; i++) for (let j = i + 1; j < b.faces.length; j++) {
      if (side(mids[i]) === side(mids[j]) || b.faces[i].some((v) => b.faces[j].includes(v))) continue;
      const made = F.bridge(b, { face: i }, { face: j }, { segments: 8, blend: 1 });
      for (const p of made.verts) for (let k = 0; k < 3; k++) worst = Math.max(worst, Math.abs(p[k]) - half[k]);
      tried++;
    }
    ok(tried > 0 && worst < 1e-9, `blend keeps a tube through a ${sx}×${sy}×${sz} box inside it (${tried} pairs)`, String(worst));
  }
  // sides of a twelve-sided cylinder that are exactly 60° apart: every such pair goes through, none left to rounding
  const drum = F.cylinder(12, 3, 50, 100), apo = 50 * Math.cos(Math.PI / 12);
  const reach = (p) => Math.max(...Array.from({ length: 12 }, (_, i) => p[0] * Math.cos((i + 0.5) * Math.PI / 6) + p[2] * Math.sin((i + 0.5) * Math.PI / 6)));
  let out = 0;
  for (let j = 0; j < 3; j++) for (let i = 0; i < 12; i++) {
    const made = F.bridge(drum, { face: j * 12 + i }, { face: j * 12 + (i + 2) % 12 }, { segments: 8, blend: 1 });
    if (made.verts.slice(drum.verts.length).some((p) => reach(p) > apo + 1e-9)) out++;
  }
  ok(out === 0, 'faces 60° apart on a cylinder are all treated alike: through it', out + ' of 36 leave it');
}

section('Symmetry and refusals');
{
  // boxes to the right of x = 0, mirrored: a bridge on one side is made on both
  const half = join(moved(F.box(1, 1, 1, 10, 10, 10), [20, 0, 0]), moved(F.cylinder(8, 1, 7, 10), [20, 30, 0]), moved(F.box(1, 1, 1, 10, 10, 10), [-20, 0, 0]));
  const c = F.setSymmetry(half, 'x', 0, 1);   // keeps the right side and mirrors it
  const a = { face: faceAt(c, [20, 5, 0]) }, b = { face: faceAt(c, [20, 25, 0]) };
  const r = F.bridge(c, a, b, { segments: 2 });
  ok(r.verts.every((p) => hasPoint(r, [-p[0], p[1], p[2]]) >= 0) && between(r, 5, 25).length === 32 && closed(r), 'both halves are bridged, mirrored', String(between(r, 5, 25).length));
  // sides 5 from the mirror and 40 apart: a blend handle of a third of that would cross it, and the far faces would be lost
  const boxAt = (x, y) => moved(F.box(1, 1, 1, 10, 10, 10), [x, y, 0]);
  const near = F.setSymmetry(join(boxAt(10, 0), boxAt(10, 40), boxAt(-10, 0)), 'x', 0, 1);
  const bent = F.bridge(near, { face: faceAt(near, [5, 0, 0]) }, { face: faceAt(near, [5, 40, 0]) }, { segments: 8, blend: 1 });
  ok(bent.faces.length === 84 && closed(bent) && bent.verts.every((p) => Math.abs(p[0]) > 1), 'with blend the tube stops short of the mirror and stays whole', bent.faces.length + ' faces, ' + F.formStats(bent).boundary + ' open edges');
  // openings that touch the mirror and lean away from it (a raised ridge): the seam stays on the mirror, so no inner wall is left
  const two = join(F.box(2, 1, 1, 20, 10, 10), moved(F.box(2, 1, 1, 20, 10, 10), [0, 20, 0]));
  const ridge = F.setSymmetry({ ...two, verts: two.verts.map((p) => (p[0] === 0 && p[1] === 5 ? [0, 5.5, p[2]] : p)) }, 'x', 0, 1);
  const seamed = F.bridge(ridge, { face: faceAt(ridge, [5, 5.25, 0]) }, { face: faceAt(ridge, [5, 15, 0]) }, { segments: 8, blend: 1 });
  ok(seamed.faces.length === 64 && closed(seamed), 'openings on the mirror: blend leaves no wall along it', seamed.faces.length + ' faces');
  // two openings on the mirror: a box above a box, both cut by it
  const twin = F.setSymmetry(join(boxAt(0, 0), boxAt(0, 30)), 'x', 0, 1);
  const pick = (cage, p, q) => ({ edge: F.ek(hasPoint(cage, p), hasPoint(cage, q)) });
  const pointOn = (cage, p, q) => F.insertPoint(cage, pick(cage, p, q).edge, 0.5);
  const without = (cage, at) => F.deleteFaces(cage, [faceAt(cage, at)]);
  const whole = (r) => closed(r) && r.verts.length - F.formStats(r).edges + r.faces.length === 2 && r.verts.every((p) => hasPoint(r, [-p[0], p[1], p[2]]) >= 0);
  const joins = (cage, a, b, faces, name) => {
    for (const segments of [1, 4]) {
      const r = tried(() => F.bridge(cage, a, b, { segments }));
      ok(!(r instanceof Error) && whole(r) && r.faces.length === 16 + faces * segments, `${name}, ${segments} rows: one closed tube, mirrored`, r instanceof Error ? r.message : r.faces.length + ' faces, ' + F.formStats(r).boundary + ' open edges');
    }
  };
  // holes across it (the facing sides taken away): six edges each, then eight and ten against six
  const holes = without(without(twin, [2.5, 5, 0]), [2.5, 25, 0]);
  const more = pointOn(holes, [5, 5, -5], [5, 5, 5]), most = pointOn(more, [0, 5, 5], [5, 5, 5]);
  for (const [c, n] of [[holes, 6], [more, 8], [most, 10]]) joins(c, pick(c, [0, 5, -5], [5, 5, -5]), pick(c, [0, 25, -5], [5, 25, -5]), n, `holes across the mirror, ${n} and 6 edges`);
  const turned = tried(() => F.bridge(holes, pick(holes, [0, 5, -5], [5, 5, -5]), pick(holes, [0, 25, -5], [5, 25, -5]), { twist: 1 }));
  ok(turned instanceof Error && turned.message === I18n.t('form.err.bridge_mirror_twist'), 'a twist between openings on the mirror is refused', turned instanceof Error ? turned.message : F.formStats(turned).boundary + ' open edges');
  // through one box, top to bottom, eight edges against ten
  const cube = F.box(1, 1, 1, 10, 10, 10);
  const bored = without(without(F.setSymmetry(cube, 'x', 0, 1), [2.5, 5, 0]), [2.5, -5, 0]);
  const uneven = pointOn(pointOn(pointOn(bored, [5, 5, -5], [5, 5, 5]), [5, -5, -5], [5, -5, 5]), [0, -5, -5], [5, -5, -5]);
  const bore = tried(() => F.bridge(uneven, pick(uneven, [0, 5, -5], [5, 5, -5]), pick(uneven, [0, -5, 5], [5, -5, 5]), { segments: 4 }));
  ok(!(bore instanceof Error) && closed(bore) && bore.verts.length - F.formStats(bore).edges + bore.faces.length === 0, 'a tunnel through the body with eight and ten edges stays closed', bore instanceof Error ? bore.message : F.formStats(bore).boundary + ' open edges');
  // the upper box turned about the mirror's own axis: the shortest pairing of the points would not be the mirrored one
  const angle = 135 * Math.PI / 180, turn = ([x, y, z]) => [x, y * Math.cos(angle) - z * Math.sin(angle), y * Math.sin(angle) + z * Math.cos(angle)];
  const up = (p) => turn(p).map((x, i) => x + [0, 30, 0][i]);
  const tipped = F.setSymmetry(join(cube, moved({ ...cube, verts: cube.verts.map(turn) }, [0, 30, 0])), 'x', 0, 1);
  const facing = without(without(tipped, [2.5, 5, 0]), up([2.5, -5, 0]));
  joins(facing, pick(facing, [0, 5, -5], [5, 5, -5]), pick(facing, up([0, -5, -5]), up([5, -5, -5])), 6, 'holes turned against each other');
  // faces with an edge on it, with points added: on an edge that leaves the mirror, on the edge lying on it, and one on each face
  const beside = [[0, 5, 5], [5, 5, 5]], along = [[0, 5, -5], [0, 5, 5]], above = [[0, 25, -5], [5, 25, -5]];
  const keptAt = (c, y) => ({ face: c.faces.findIndex((f) => f.every((v) => Math.abs(c.verts[v][1] - y) < 1e-9 && c.verts[v][0] > -1e-9)) });
  for (const [edges, n, what] of [[[beside], 8, 'a point beside the mirror'], [[along], 6, 'a point on the mirror'], [[beside, above], 8, 'points on opposite sides']]) {
    const c = edges.reduce((cage, [p, q]) => pointOn(cage, p, q), twin);
    joins(c, keptAt(c, 5), keptAt(c, 25), n, `faces on the mirror, ${what}`);
  }
  // a face that comes back to the mirror between its two ends: the point added on its far edge, moved onto it (and welded)
  const rim = pointOn(twin, [5, 5, -5], [5, 5, 5]), kept = hasPoint(rim, [5, 5, 0]), image = hasPoint(rim, [-5, 5, 0]);
  const dented = { ...rim, verts: rim.verts.map((p, i) => (i === kept || i === image ? [0, 5, 0] : p)), faces: rim.faces.map((f) => f.map((v) => (v === image ? kept : v))) };
  const back = tried(() => F.bridge(dented, keptAt(dented, 5), keptAt(dented, 25), { segments: 2 }));
  ok(back instanceof Error && back.message === I18n.t('form.err.bridge_mirror_shape'), 'an opening that meets the mirror between its ends is refused', back instanceof Error ? back.message : F.formStats(back).boundary + ' open edges');
  // two of a face's points on the mirror and one of the other face's there: a triangle between them would lie in the
  // mirror and be dropped with its image, which left a cage with no open edge, pinched and a face short. The pairing
  // passes over joins that would run in the mirror, and a Twist that asks for that face is refused
  const cut = F.setSymmetry(F.box(2, 2, 2, 100, 100, 100), 'x', 0, 1);
  const peak = F.weld(cut, [hasPoint(cut, [0, 50, 0]), hasPoint(cut, [0, 50, -50])]);
  const footed = pointOn(pointOn(peak, [0, -50, -50], [50, -50, -50]), [50, -50, -50], [50, -50, 0]);
  const faceWith = (c, ...pts) => ({ face: c.faces.findIndex((f) => pts.every((p) => f.includes(hasPoint(c, p)))) });
  const ends = [faceWith(footed, [25, -50, -50], [50, -50, -25]), faceWith(footed, [0, 50, -25], [50, 50, 0], [50, 50, -50])];
  for (const [segments, faces] of [[1, 32], [2, 44]]) {
    const r = tried(() => F.bridge(footed, ...ends, { segments }));
    ok(!(r instanceof Error) && closed(r) && r.faces.length === faces, `an edge on the mirror and a point on it, ${segments} rows: the joins keep out of the mirror`, r instanceof Error ? r.message : r.faces.length + ' faces, ' + F.formStats(r).boundary + ' open edges');
  }
  const walled = tried(() => F.bridge(footed, ...ends, { twist: -2 }));
  ok(walled instanceof Error && walled.message === I18n.t('form.err.bridge_mirror_face'), 'a Twist that needs a face in the mirror is refused', walled instanceof Error ? walled.message : walled.faces.length + ' faces');
  // the same in the panel: the refusal is said while the setting holds, and no longer once it is put right
  {
    const said = await panelStatus(footed, ends.map((x) => x.face), [['twist', -2], ['twist', 0]]);
    const refused = I18n.t('form.status.failed', { label: I18n.t('form.act.bridge'), msg: I18n.t('form.err.bridge_mirror_face') });
    ok(said[0] === refused && said[1] === I18n.t('form.bridge.placing'), 'the panel drops a refusal once the setting is put right', said.join(' | '));
  }
  // a hole across the mirror and a face off to one side of it cannot be joined symmetrically
  const apart = without(F.setSymmetry(join(boxAt(0, 0), boxAt(20, 30)), 'x', 0, 1), [2.5, 5, 0]);
  const lone = tried(() => F.bridge(apart, pick(apart, [0, 5, -5], [5, 5, -5]), { face: faceAt(apart, [20, 25, 0]) }, { segments: 4 }));
  ok(lone instanceof Error && lone.message === I18n.t('form.err.bridge_mirror'), 'a hole across the mirror needs a partner on it', lone instanceof Error ? lone.message : F.formStats(lone).boundary + ' open edges');
  const box = F.box(1, 1, 1, 10, 10, 10);
  const e = tried(() => F.bridge(box, { face: 0 }, { face: box.faces.findIndex((f, i) => i && f.some((v) => box.faces[0].includes(v))) }));
  ok(e instanceof Error && e.message === I18n.t('form.err.bridge_share'), 'two sides that share a point are still refused', String(e.message));
}

section('Round pattern (circular symmetry): the same tube in every sector');
{
  const H = Math.SQRT1_2;
  /** Bodies in the first sector, copied round the Y axis. The first sector begins at +X and runs towards −Z. */
  const round = (count, mirror, ...bodies) => F.setSymmetryCircular(join(...bodies), { origin: [0, 0, 0], axis: [0, 1, 0], start: [1, 0, 0], count, mirror });
  /** A body turned about its own Y axis by deg, then put at distance 40 from the axis, ang degrees round, and y up. */
  const place = (c, deg, ang, y) => {
    const a = deg * Math.PI / 180, b = ang * Math.PI / 180;
    return moved({ ...c, verts: c.verts.map(([p, q, r]) => [p * Math.cos(a) + r * Math.sin(a), q, r * Math.cos(a) - p * Math.sin(a)]) }, [40 * Math.cos(b), y, -40 * Math.sin(b)]);
  };
  const cube = F.box(1, 1, 1, 10, 10, 10);
  const flatAt = (c, y) => c.faces.flatMap((f, i) => (f.every((v) => Math.abs(c.verts[v][1] - y) < 1e-9) ? [i] : []));
  /** The upper face right above face i. */
  const above = (c, i) => { const m = mid(c, c.faces[i]), far = (j) => { const q = mid(c, c.faces[j]); return Math.hypot(q[0] - m[0], q[2] - m[2]); }; return flatAt(c, 25).sort((p, q) => far(p) - far(q))[0]; };
  /** Volume: every face cut into triangles round its middle (for a twisted four-sided face this is its ruled surface). */
  const volume = (c) => c.faces.reduce((s, f) => { const m = mid(c, f); return s + f.reduce((x, v, i) => { const p = c.verts[v], q = c.verts[f[(i + 1) % f.length]]; return x + (m[0] * (p[1] * q[2] - p[2] * q[1]) + m[1] * (p[2] * q[0] - p[0] * q[2]) + m[2] * (p[0] * q[1] - p[1] * q[0])) / 6; }, 0); }, 0);
  /** Every point has its twin one sector on, and with mirrored sectors also across the X axis. */
  const even = (c, count, mirror) => { const a = 2 * Math.PI / count, twin = (p) => c.verts.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 1e-6); return c.verts.every(([x, y, z]) => twin([x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)]) && (!mirror || twin([x, y, -z]))); };
  const check = (name, r, { count, mirror = false, faces, verts, triangles = 0, vol }) => {
    if (r instanceof Error) { ok(false, name, r.message); return; }
    const three = r.faces.filter((f) => f.length === 3).length, v = volume(r);
    ok(closed(r) && even(r, count, mirror) && r.faces.length === faces && r.verts.length === verts && three === triangles && Math.abs(v - vol) < 1e-6 * vol, name,
      r.faces.length + ' faces, ' + r.verts.length + ' points, ' + three + ' triangles, volume ' + v.toFixed(3) + ' (by hand ' + vol.toFixed(3) + '), ' + F.formStats(r).boundary + ' open edges');
  };

  // 4 sectors, a cube of 10 under another, 20 apart: four posts of 10 × 10 × 40. Each has 6 + 6 − 2 sides and 4 for each row
  const posts = round(4, false, place(cube, 0, 45, 0), place(cube, 0, 45, 30));
  for (const segments of [1, 4]) check('four posts, ' + segments + ' rows', tried(() => F.bridge(posts, { face: flatAt(posts, 5)[0] }, { face: above(posts, flatAt(posts, 5)[0]) }, { segments })), { count: 4, faces: 4 * (10 + 4 * segments), verts: 4 * (16 + 4 * (segments - 1)), vol: 4 * 4000 });

  // the upper cube turned by 45°: each corner has two corners above it at the same distance, and every sector has to take
  // the same one. At the share t of the way up the tube is a square whose half diagonal squared is
  // 50 ((1 − t)² + t² + 2 t (1 − t) cos 45°), so its mean area is 100 (2 + cos 45°) / 3
  const turnedPost = 2000 + 20 * 100 * (2 + H) / 3;
  for (const count of [3, 5, 6, 8]) {
    const c = round(count, false, place(cube, 0, 180 / count, 0), place(cube, 45, 180 / count, 30)), all = flatAt(c, 5);
    const made = all.map((i) => tried(() => F.bridge(c, { face: i }, { face: above(c, i) })));
    const bad = made.find((r) => r instanceof Error);
    check('two ways equally short, ' + count + ' sectors, picked in any of them', bad || made[0], { count, faces: 14 * count, verts: 16 * count, vol: count * turnedPost });
  }

  // 4 edges under 8 and under 6: a cylinder of radius 7 over the square of 100. Each tube has a face for each edge of the
  // cylinder, the edges over four of them triangles. Mean area (cylinder + between + square) / 3, where "between" adds up, for
  // each face of the tube, 7 · √50 / 4 times the sines of the angles from a corner of one outline to the next corner of the other:
  // 45° eight times and 90° four times under 8; 45° four times, 15° twice and 75° six times under 6
  const sin = (deg) => Math.sin(deg * Math.PI / 180);
  const post = (area, sines) => 1000 + 10 * area + 20 * (area + 7 * Math.sqrt(50) * sines / 4 + 100) / 3;
  const over = { 8: post(4 * 49 * sin(45), 8 * sin(45) + 4), 6: post(3 * 49 * sin(60), 4 * sin(45) + 2 * sin(15) + 6 * sin(75)) };
  for (const [n, count, mirror] of [[8, 6, false], [8, 3, true], [6, 3, true], [6, 4, true]]) {
    const all = count * (mirror ? 2 : 1), c = round(count, mirror, place(cube, 0, 180 / all, 0), place(F.cylinder(n, 1, 7, 10), 0, 180 / all, 30)), i = flatAt(c, 5)[0], b = above(c, i);
    const want = { count, mirror, faces: (6 + 2 * n) * all, verts: (8 + 2 * n) * all, triangles: (n - 4) * all, vol: all * over[n] };
    const where = ', ' + count + (mirror ? ' mirrored' : '') + ' sectors';
    check('4 edges under ' + n + where, tried(() => F.bridge(c, { face: i }, { face: b })), want);
    check(n + ' edges over 4' + where, tried(() => F.bridge(c, { face: b }, { face: i })), want);
  }
  {
    // mirrored sectors with a twist, rows, blend and weights: each of the six tubes holds what the one that was picked holds
    const c = round(3, true, place(cube, 0, 30, 0), place(F.cylinder(8, 1, 7, 10), 10, 30, 30)), i = flatAt(c, 5)[0], opts = { segments: 3, twist: 1, blend: 0.5 };
    const w = F.setWeights(c, c.faces[i], 3), r = tried(() => F.bridge(w, { face: i }, { face: above(c, i) }, opts));
    const one = F.bridge(F.clearSymmetry(w), { face: i }, { face: above(c, i) }, opts);
    check('mirrored sectors, a twisted tube of 4 and 8 edges', r, { count: 3, mirror: true, faces: 6 * (14 + 24), verts: 6 * (24 + 16), triangles: 6 * 4, vol: volume(c) + 6 * (volume(one) - volume(c)) });
    ok(!(r instanceof Error) && r.weights.length === w.weights.length + 6 * (one.weights.length - w.weights.length) && r.weights.slice(24).every(([, x]) => x === 2), 'and the points of its rows take the same weights in every sector', String(r.weights?.length));
  }

  // each block to the next one round: a closed ring. Between two blocks, seen from above, four corners: (35, 5), (45, 5),
  // (5, 45), (5, 35), which is 30√2 and 40√2 long and 10/√2 wide, so 350
  {
    const c = round(4, false, { ...cube, verts: place(cube, 0, 0, 0).verts.map(([x, y, z]) => [x * H + z * H, y, z * H - x * H]) }), at = ([x, z]) => faceAt(c, [x * H + z * H, 0, z * H - x * H]);
    for (const segments of [1, 3]) {
      const r = tried(() => F.bridge(c, { face: at([40, -5]) }, { face: at([5, -40]) }, { segments }));
      check('a ring of four blocks, ' + segments + ' rows', r, { count: 4, faces: 4 * (4 + 4 * segments), verts: 4 * (8 + 4 * (segments - 1)), vol: 4 * (1000 + 3500) });
    }
  }

  // two sectors, each low block to the high block across the axis. Seen from above the tube goes from (20, −20) to (−10, 30)
  // and its twin the other way: halfway up their squares touch in one corner, on the axis, and nowhere else. A row of points
  // there would pinch the two tubes together, so 2 rows are refused; 3 rows have none there. Each tube is a leaning 100 × 20
  {
    const c = round(2, false, moved(cube, [20, 0, -20]), moved(cube, [10, 30, -30])), go = (segments) => tried(() => F.bridge(c, { face: faceAt(c, [20, 5, -20]) }, { face: faceAt(c, [-10, 25, 30]) }, { segments })), r = go(2);
    ok(r instanceof Error && r.message === I18n.t('form.err.circ_edit'), 'tubes of two sectors that touch at a point of a row are refused', r instanceof Error ? r.message : r.verts.length + ' points');
    check('the same with no row at that height', go(3), { count: 2, faces: 2 * (10 + 4 * 3), verts: 2 * (16 + 4 * 2), vol: 2 * 4000 });
  }

  // 64 sectors of two twelve-sided cylinders: 48 points and 12 more for each row after the first. 23 rows make 19,968 points;
  // 24 would make 20,736, more than the reader takes, so the file could not be opened again
  {
    const a = -Math.PI / 64, drum = F.cylinder(12, 1, 7, 10), to = (y) => [300 * Math.cos(a), y, 300 * Math.sin(a)];
    const c = F.setSymmetryCircular(join(moved(drum, to(0)), moved(drum, to(30))), { origin: [0, 0, 0], axis: [0, 1, 0], start: [1, 0, 0], count: 64 });
    const go = (segments) => tried(() => F.bridge(c, { face: faceAt(c, to(5)) }, { face: faceAt(c, to(25)) }, { segments })), most = go(23), over = go(24);
    ok(!(most instanceof Error) && most.verts.length === 19968 && F.readForm(F.toJSON(most)).verts.length === 19968, 'a bridge just under the limit of points is made and reads back', most instanceof Error ? most.message : most.verts.length + ' points');
    ok(over instanceof Error && over.message === I18n.t('form.file.max_verts', { n: F.MAX_VERTS }), 'one over the limit is refused', over instanceof Error ? over.message : over.verts.length + ' points');
  }

  // two six-sided drums on the axis. Their ends are cut into six wedges: side by side the tubes would have a wall in
  // common, so that is refused. With the facing ends deleted it is one tube round the axis, 40 high in all
  {
    const drum = F.cylinder(6, 1, 30, 10), c = round(6, false, drum, moved(drum, [0, 30, 0])), low = flatAt(c, 5), high = flatAt(c, 25);
    for (const segments of [1, 2]) {
      const r = tried(() => F.bridge(c, { face: low[0] }, { face: above(c, low[0]) }, { segments }));
      ok(low.length === 6 && r instanceof Error && r.message === I18n.t('form.err.circ_edit'), 'wedges side by side are refused, ' + segments + ' rows', r instanceof Error ? r.message : r.faces.length + ' faces');
    }
    const open = F.deleteFaces(c, [low[0], high[0]]), rim = (y) => [...F.topo(F.meshOf(open)).E.values()].find((e) => e.f.length === 1 && Math.abs(open.verts[e.a][1] - y) < 1e-9).key;
    for (const segments of [1, 2]) check('two openings round the axis are joined by one tube, ' + segments + ' rows', tried(() => F.bridge(open, { edge: rim(5) }, { edge: rim(25) }, { segments })), { count: 6, faces: 12 + 12 + 6 * segments, verts: 2 * 13 + 6 * (segments - 1), triangles: 12, vol: 40 * 900 * 1.5 * Math.sqrt(3) });
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

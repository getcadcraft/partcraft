// MW.1304: faces of two bodies that lie on each other (flush-faces.js).  node tools/partcraft-test/test-flush-faces.mjs
import assert from 'node:assert/strict';
import { FLUSH_MODES, cleanMode, bodyOrder, depthSteps, meshBodies, sharedAreas, MAX_RANKS } from '../../public_html/assets/apps/partcraft/dev/flush-faces.js';

let n = 0;
const test = (name, fn) => { fn(); n++; console.log('ok', name); };

/** An axis box as a body with six faces of two triangles each, wound outward. */
function box(id, [x0, y0, z0], [x1, y1, z1], turn = null) {
  const c = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]].map((p) => (turn ? turn(p) : p));
  const quads = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [0, 4, 7, 3]];
  return { id, faces: quads.map(([a, b, d, e], i) => ({ face: id + ':' + i, tris: [[c[a], c[b], c[d]], [c[a], c[d], c[e]]] })) };
}
const total = (r) => r.areas.reduce((s, a) => s + a.area, 0);
const block = box('a', [-20, -20, 0], [20, 20, 10]);
const small = box('b', [10, -10, 5], [30, 10, 10]);   // 5 high: only the two tops share a plane

test('cleanMode', () => {
  assert.deepEqual(FLUSH_MODES, ['hatch', 'calm', 'flicker']);
  for (const m of FLUSH_MODES) assert.equal(cleanMode(m), m);
  for (const v of [undefined, null, 'x', 3, {}]) assert.equal(cleanMode(v), 'hatch');
});

test('order: the body later in the list wins, capped', () => {
  assert.deepEqual([...bodyOrder([{ id: 'a' }, { id: 'b' }])], [['a', 0], ['b', 1]]);
  assert.equal(bodyOrder(Array.from({ length: 12 }, (_, i) => ({ id: 'n' + i }))).get('n11'), MAX_RANKS - 1);
  const mesh = { indices: [0, 1, 2, 3, 4, 5], triFace: [0, 1] };
  assert.deepEqual([...depthSteps(mesh, ['a', 'b'], [{ id: 'a' }, { id: 'b' }])], [1, 1, 1, 0, 0, 0]);
  assert.equal(depthSteps(mesh, ['a', 'a'], [{ id: 'a' }]), null);
  assert.equal(depthSteps(mesh, null, [{ id: 'a' }, { id: 'b' }]), null);
});

test('meshBodies groups by body and face', () => {
  const mesh = { positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2, 0, 1, 2], triFace: [0, 1] };
  const r = meshBodies(mesh, ['a', 'b'], ['a', 'b']);
  assert.deepEqual(r.map((b) => [b.id, b.faces.length, b.faces[0].face]), [['a', 1, 0], ['b', 1, 1]]);
});

test('the shared 10 x 20 area', () => {
  const r = sharedAreas([block, small]);
  assert.equal(r.areas.length, 1);
  assert.ok(Math.abs(total(r) - 200) < 2, String(total(r)));
  assert.ok(r.areas[0].tris.every((t) => t.every((p) => Math.abs(p[2] - 10) < 1e-9)));
  assert.deepEqual([r.areas[0].a.body, r.areas[0].b.body], ['a', 'b']);
});

test('a small body as tall as the block shares top and bottom', () => {
  const r = sharedAreas([block, box('b', [10, -10, 0], [30, 10, 10])]);
  assert.equal(r.areas.length, 2);
  assert.ok(Math.abs(total(r) - 400) < 4);
});

test('faces that look away from each other are not counted', () => {
  assert.equal(sharedAreas([block, box('b', [-5, -5, 10], [5, 5, 20])]).areas.length, 0);
});

test('0.5 mm apart is not counted', () => {
  assert.equal(sharedAreas([block, box('b', [10, -10, 5.5], [30, 10, 10.5])]).areas.length, 0);
});

test('edges that only meet are not an area', () => {
  assert.equal(sharedAreas([block, box('b', [20, -10, 5], [30, 10, 10])]).areas.length, 0);
});

test('a tilted pair', () => {
  const c = Math.cos(0.7), s = Math.sin(0.7);
  const turn = ([x, y, z]) => [x * c - z * s + 3, y, x * s + z * c - 2];
  const r = sharedAreas([box('a', [-20, -20, 0], [20, 20, 10], turn), box('b', [10, -10, 5], [30, 10, 10], turn)]);
  assert.equal(r.areas.length, 1);
  assert.ok(Math.abs(total(r) - 200) < 2, String(total(r)));
});

test('three bodies, only the picked ones, order of input does not matter', () => {
  const third = box('c', [-30, -5, 5], [-10, 5, 10]);
  const all = sharedAreas([block, small, third]);
  assert.equal(all.areas.length, 2);
  assert.equal(sharedAreas([block, small, third], { only: ['b'] }).areas.length, 1);
  assert.equal(sharedAreas([block, small, third], { only: ['a'] }).areas.length, 2);
  assert.equal(sharedAreas([block, small, third], { only: [] }).areas.length, 0);
  const key = (r) => r.areas.map((a) => a.a.face + '|' + a.b.face + '|' + a.area.toFixed(6)).sort();
  assert.deepEqual(key(sharedAreas([third, small, block])), key(all));
});

test('caps are counted, never silent', () => {
  assert.ok(sharedAreas([block, small], { maxFaces: 1 }).skipped >= 10);
  assert.equal(sharedAreas([block, small], { maxBodies: 1 }).skipped, 6);
  const r = sharedAreas([block, small], { maxPairs: 1 });
  assert.equal(r.areas.length, 0);
  assert.equal(r.skipped, 1);
});

console.log(n, 'tests passed');

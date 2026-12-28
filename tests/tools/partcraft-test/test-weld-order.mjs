#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-weld-order.mjs — 0.16: the welding order of a Weld step (weld-order.js): the list, a move, the CSV, the file check, and on
 * a part built by the EXACT SOLIDS engines (the order changes the numbers only, never the beads).
 *   node tools/partcraft-test/test-weld-order.mjs
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = pathToFileURL(path.join(REPO, 'public_html/assets/apps/partcraft/dev/')).href;

let passed = 0, failed = 0;
const ok = (c, m) => { if (c) passed++; else failed++; console.log((c ? '  ok   ' : '  FAIL ') + m); };
await import('./fixtures.mjs');
const S = await import(DEV + 'sketch.js');
const P = await import(DEV + 'part.js');
const BD = await import(DEV + 'bodies.js');
const W = await import(DEV + 'weld-joints.js');
const O = await import(DEV + 'weld-order.js');
const N = await import(DEV + 'nurbs/index.js');
const KRN = await import(DEV + 'kernel/index.js');
const { createNurbsEngine } = await import(DEV + 'kernel/engine-nurbs.js');
const { createSmlibEngine } = await import(DEV + 'kernel-smlib/index.js');
const { buildExact, freeBuild } = await import(DEV + 'krn-build.js');
const reg = KRN.createRegistry(); reg.register(createNurbsEngine(N));
const { modulePath } = await import(pathToFileURL(path.join(REPO, 'tools/kernel-smlib/engine-node.mjs')).href);
const K = { N, reg, async smlib() { const e = reg.get('smlib') || reg.register(createSmlibEngine({ nurbs: N, load: () => import(pathToFileURL(modulePath).href).then((m) => m.default()) })); if (!e.loaded) await e.ready(); return e; } };
const near = (a, b, r = 1e-6) => Math.abs(a - b) <= r * Math.max(1, Math.abs(b));
const front = { kind: 'base', name: 'front' };

console.log('the order of a list');
{
  const J = (keys) => keys.map((k) => ({ key: k[0], on: k[1] !== 'x' }));
  const names = (l) => l.map((j) => j.key).join('');
  const js = J(['a', 'b', 'cx', 'd']);
  ok(names(O.orderJoints(js, undefined)) === 'abd', 'no order: the ticked joints as found');
  ok(names(O.orderJoints(js, ['d', 'c', 'a'])) === 'dab', 'named ones first in that order, the rest as found, unticked left out');
  ok(names(O.orderJoints(js, ['z', 'd'])) === 'dab', 'a key with no joint is skipped');
  ok(names(O.orderJoints(J(['a', 'b', 'd', 'z']), ['z', 'd'])) === 'zdab', 'and has its place again when the joint is back');
  ok(names(O.orderJoints(J(['e', 'a', 'b', 'd']), ['d', 'b', 'a'])) === 'dbae', 'a new joint is last, wherever it is found');
  const later = O.moveJoint(undefined, js, 'a', 1);
  ok(names(O.orderJoints(js, later)) === 'bad' && later.length === 4, `Later on the first: ${later}`);
  ok(names(O.orderJoints(js, O.moveJoint(later, js, 'd', -1))) === 'bda', 'Earlier on the last moves it up one');
  ok(O.moveJoint(undefined, js, 'a', -1) === null && O.moveJoint(undefined, js, 'd', 1) === null, 'at the ends there is no move');
  ok(O.moveJoint(undefined, js, 'c', 1) === null && O.moveJoint(undefined, js, 'zz', 1) === null, 'nor for an unticked or unknown joint');
  const gone = O.moveJoint(['z', 'b', 'a', 'd'], js, 'b', 1);
  ok(gone[0] === 'z' && names(O.orderJoints(js, gone)) === 'abd', `a gone key stays in the list through a move (${gone})`);
  const many = O.moveJoint(['g1', 'g2', 'g3', 'a', 'b'], js, 'a', 1, 5);
  ok(many.length === 5 && many.includes('g3') && !many.includes('g1') && names(O.orderJoints(js, many)) === 'bad', `at the bound the oldest gone keys are let go (${many})`);
}

console.log('the CSV');
{
  const words = { n: 'Number', kind: 'Weld', a: 'Body 1', b: 'Body 2', length: 'Joint length (mm)', size: 'Weld size (mm)' };
  const csv = O.orderCsv([{ n: 1, kind: 'Fillet', a: '=SUM(A1)', b: 'Rib, left', length: '100', size: '4' }, { n: 2, kind: 'Edge weld', a: 'the "big" one', b: '-x\ny', length: '5', size: '6 x 2' }], words);
  ok(csv === 'Number,Weld,Body 1,Body 2,Joint length (mm),Weld size (mm)\r\n1,Fillet,\'=SUM(A1),"Rib, left",100,4\r\n2,Edge weld,"the ""big"" one","\'-x\ny",5,6 x 2\r\n', 'heading, quoting and the leading apostrophe: ' + JSON.stringify(csv));
  ok(O.orderCsv([{ n: 1, kind: 'k', a: '+a', b: '@b', length: '1', size: '1' }], words).includes("'+a,'@b"), '+ and @ too');
}

const rect = (part, plane, a, b, depth, op) => { const sk = S.newSketch(); S.addRect(sk, a, b); const s = P.addFeature(part, 'sketch', { plane, sketch: sk }); return P.addFeature(part, 'extrude', { sketch: s.id, depth, ...(op ? { op } : {}) }); };
/** A base [-20,180] x [-20,30] x [0,10] and an upright plate [0,L] x [0,5] x [10+lift, 60+lift]. */
const upright = (L = 100, lift = 0, block = false) => {
  const part = P.newPart('Weld');
  const base = rect(part, front, [-20, -20], [180, 30], 10);
  const at = P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d: 10 + lift });
  const plate = rect(part, { kind: 'ref', feature: at.id }, [0, 0], [L, 5], 50, 'new');
  let third = null;
  if (block) { const z = P.addFeature(part, 'plane', { mode: 'offset', planes: [front], d: 10 }); third = rect(part, { kind: 'ref', feature: z.id }, [40, -10], [60, 15], 20, 'new'); }
  return { part, base, plate, third };
};
const weld = (part, props = {}) => P.addFeature(part, 'weld', { ...BD.BODY_DEFAULTS.weld(), ...props });
const run = async (part) => { const r = await buildExact(part, K, { checkpoints: false }); return r; };
const info = (r, f) => r.results.get(f.id);
const beadsOf = (r, f) => r.bodies.filter((b) => b.id.split(':')[0] === f.id);
const vol = (list) => list.reduce((a, b) => a + b.volume, 0);
const bad = (r) => [...r.results].filter(([, x]) => x.status !== 'ok').map(([k, x]) => `${k}: ${x.message}`).join('; ');

console.log('on a built part');
{
  const { part } = upright();
  rect(part, { kind: 'ref', feature: part.features.find((x) => x.type === 'plane').id }, [120, 0], [125, 100 / 4], 50, 'new');
  const f = weld(part);
  let r = await run(part);
  ok(!bad(r), 'builds ' + bad(r));
  let J = info(r, f).weld.joints;
  ok(J.length === 8 && J.every((j, i) => j.n === i + 1), `two uprights: eight joints numbered as found (${J.map((j) => j.n)})`);
  const beads = beadsOf(r, f).map((b) => b.id + ' ' + b.volume.toFixed(3)).join();
  f.order = O.moveJoint(f.order, J, J[0].key, 1);
  r = await run(part);
  const moved = info(r, f).weld.joints;
  ok(moved[0].n === 2 && moved[1].n === 1 && moved.map((j) => j.key).join() === J.map((j) => j.key).join(), 'Later on joint 1: it is 2 and the other 1; the list stays as found');
  ok(beadsOf(r, f).map((b) => b.id + ' ' + b.volume.toFixed(3)).join() === beads, 'the beads are built the same and keep their ids');
  const text = P.toJSON(part), again = P.readPart(JSON.parse(text));
  ok(JSON.stringify(again.features.at(-1).order) === JSON.stringify(f.order), 'the order is kept in the file');
  ok(JSON.parse(text).version === 115, 'no new file version (an older app drops only the order)');
  const off = J[2].key;
  f.off = [off];
  r = await run(part);
  J = info(r, f).weld.joints;
  ok(J.find((j) => j.key === off).n === null && J.filter((j) => j.on).map((j) => j.n).sort((a, b) => a - b).join() === '1,2,3,4,5,6,7', 'unticked: no number, the others close up');
  f.off = [];
  // the first upright made longer: the same joints, the same order
  for (const e of part.features.filter((x) => x.type === 'sketch')[1].sketch.entities) if (e.type === 'point' && Math.abs(e.x - 100) < 1e-9) e.x = 110;
  r = await run(part);
  J = info(r, f).weld.joints;
  ok(J.length === 8 && J.find((j) => j.key === moved[0].key)?.n === 2 && J.find((j) => j.key === moved[1].key)?.n === 1, 'a longer upright: the order holds');
  // a fourth body before the Weld step
  const at = part.features.find((x) => x.type === 'plane');
  rect(part, { kind: 'ref', feature: at.id }, [150, 0], [155, 20], 50, 'new');
  part.features.push(...part.features.splice(part.features.indexOf(f), 1));
  r = await run(part);
  ok(!bad(r), 'builds with a fourth body ' + bad(r));
  const all = info(r, f).weld.joints, fresh = all.filter((j) => !J.some((k) => k.key === j.key));
  ok(all.length === 12 && fresh.length === 4 && fresh.map((j) => j.n).sort((a, b) => a - b).join() === '9,10,11,12', `the new joints have the last numbers (${fresh.map((j) => j.n)})`);
  freeBuild(r, K);
  for (const [order, what] of [[[1], 'a number'], ['a', 'not a list'], [['x'.repeat(701)], 'a key too long'], [Array(1001).fill('k'), 'too many keys']]) {
    let refused = false;
    try { const j = JSON.parse(P.toJSON(part)); j.features.at(-1).order = order; P.readPart(j); } catch { refused = true; }
    ok(refused, 'a file with a bad order is refused: ' + what);
  }
}

console.log('path beads (MW.1690)');
{
  const words = { n: 'Number', kind: 'Weld', a: 'Body 1', b: 'Body 2', length: 'Length', size: 'Size' };
  const lines = O.orderCsv([{ n: 1, kind: 'Path', a: '', b: '', length: '150', size: 'round 6' }], words).split('\r\n');
  ok(lines[1] === '1,Path,,,150,round 6', 'a path bead is a row with no bodies, its length and its size: ' + lines[1]);
  const joints = [{ key: 'along|s|l1', on: true }, { key: 'along|s|l2', on: true }];
  ok(O.orderJoints(joints, ['along|s|l2']).map((J) => J.key).join() === 'along|s|l2,along|s|l1', 'path beads take a welding order like any joint');
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

/* SPDX-License-Identifier: Apache-2.0 */
// MW.1496: every step type is in the restart table or in the left-out list, and settingsOf() keeps numbers, not picks.
// node tools/partcraft-test/test-again.mjs
globalThis.window = globalThis;
const DEV = new URL('../../public_html/assets/apps/partcraft/dev/', import.meta.url).href;
const P = await import(DEV + 'part.js'), A = await import(DEV + 'again.js');

let pass = 0, fail = 0;
const ok = (c, what) => { if (c) pass++; else { fail++; console.log('FAIL', what); } };
const PICKED = ['face', 'edge', 'ref', 'sketch', 'axis', 'vertex', 'line', 'feature', 'entity', 'fixed'];

const types = Object.keys(P.FEATURE_LABELS);
for (const type of types) ok(A.AGAIN_TYPES.has(type) !== (type in A.AGAIN_LEFT_OUT), type + ': in exactly one of the table and the left-out list');
for (const type of [...A.AGAIN_TYPES, ...Object.keys(A.AGAIN_LEFT_OUT)]) ok(types.includes(type), type + ': a step type');

for (const type of A.AGAIN_TYPES) {
  const part = P.newPart(), f = P.addFeature(part, type, {}), rule = A.AGAIN_TOOLS[type];
  Object.assign(f, { sketch: 'f9', edges: [{ faces: ['a', 'b'] }], faces: [{ name: 'a' }], suppressed: true });
  for (const k of rule.picks || []) f[k] = 'picked';
  const s = A.settingsOf(f);
  for (const k of ['id', 'name', 'type', 'sketch', 'edges', 'faces', 'suppressed', ...(rule.picks || [])]) ok(!(k in s), type + ': ' + k + ' is not carried');
  for (const [k, v] of Object.entries(s)) ok(!(v && typeof v === 'object' && PICKED.includes(v.kind)), type + ': ' + k + ' holds no pick');
  if (rule.modes) ok(!('mode' in s) || rule.modes.includes(s.mode), type + ': its mode needs no pick');
  // the restarted step is one the file reader accepts wherever the restart writes empty picks itself
  if (rule.blank) {
    const next = P.newPart();
    P.addFeature(next, type, A.restartProps(f));
    let why = '';
    try { P.readPart(JSON.parse(P.toJSON(next))); } catch (e) { why = e.message; }
    ok(!why, type + ': an empty restart reads back ' + why);
  }
}

const lp = A.restartProps({ id: 'f2', type: 'lpattern', seeds: ['f1'], dir: { kind: 'world', axis: 'y' }, count: 4, spacing: 7, skip: [1] });
ok(lp.count === 4 && lp.spacing === 7 && lp.dir.axis === 'y' && lp.seeds.length === 0 && !('skip' in lp), 'linear pattern: numbers and world direction kept, nothing to repeat picked');
ok(!('axis' in A.settingsOf({ type: 'cpattern', seeds: [], axis: { kind: 'ref', feature: 'f4' }, count: 6, angle: 90 })), 'circular pattern: a picked axis is not carried');
ok(A.restartProps({ type: 'mirror', seeds: 'body', plane: { kind: 'base', name: 'top' } }).seeds === 'body', 'mirror of the whole body stays that');
const sw = A.settingsOf({ type: 'sweep', sketch: 'f1', path: [{ sketch: 'f2' }], scale: 1.5, op: 'cut', orient: 'corrected', binormal: null, guide: null });
ok(sw.scale === 1.5 && sw.op === 'cut' && !('path' in sw) && !('sketch' in sw), 'sweep: scale and operation kept');
const pl = A.settingsOf({ type: 'plane', mode: 'offset', planes: [{ kind: 'face' }], d: 12, flip: true });
ok(pl.d === 12 && pl.flip === true && pl.mode === 'offset' && !('planes' in pl), 'offset plane: distance kept');
ok(!('mode' in A.settingsOf({ type: 'plane', mode: 'tangent', d: 1 })), 'a mode that needs a pick is not carried');

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

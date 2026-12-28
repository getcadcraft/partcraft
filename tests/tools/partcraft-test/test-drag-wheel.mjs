#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** test-drag-wheel.mjs — MW.1307, drag-wheel.js: the one step rule of every drag, steps along a direction, a trackpad's small deltas.
 *    node tools/partcraft-test/test-drag-wheel.mjs */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const DEV = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/partcraft/dev') + '/';
const W = await import(DEV + 'drag-wheel.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}: ${JSON.stringify(a)}, wanted ${JSON.stringify(b)}`);

eq(W.dragStep({ size: 40 }), 1, 'automatic length step of a 40 mm thing');
eq(W.dragStep({ size: 40, shift: true }), 10, 'Shift is ten times');
eq(W.dragStep({ size: 40, ctrl: true }), 0.1, 'Ctrl is a tenth');
eq(W.dragStep({ size: 3 }), 0.1, 'a small thing steps finer');
eq(W.dragStep({ kind: 'angle' }), 1, 'angle: one degree');
eq(W.dragStep({ kind: 'factor', size: 40 }), 0.1, 'a factor steps 0.1');
W.setStepSource(() => ({ lengthStep: 2.5, angleStep: 5 }));
eq(W.dragStep({ size: 40 }), 2.5, 'the Length step setting');
eq(W.dragStep({ kind: 'angle', shift: true }), 50, 'the Angle step setting');
eq(W.dragStep({ kind: 'factor' }), 0.1, 'the Length step does not apply to a factor');
eq(W.dragStep({ size: 40, lengthStep: 4 }), 4, 'a step passed in wins');
W.setStepSource(() => ({ lengthStep: null, angleStep: 1 }));
eq(W.alongDrag([0, 0], [3, 4], 1, 5), [3, 4], 'along the drag direction');
eq(W.alongDrag([3, 4], [3, 4], -1, 5), [0, 0], 'a notch down is a step back');
eq(W.alongDrag([1, 1], [0, 0], 2, 1), [3, 1], 'no direction: along X');
eq(W.alongDrag([0, 0, 0], undefined, 1, 2), [2, 0, 0], 'no direction in 3D: along X');
eq(W.heading([0, 0], [0.001, 0], 0.01), [1, 0], 'not moved yet: X');
eq(W.heading([1, 1], [1, 3]), [0, 1], 'heading');
const ev = (deltaY, more = {}) => ({ deltaY, deltaMode: 0, preventDefault() { this.stopped = true; }, stopImmediatePropagation() {}, ...more });
const held = {};
let e = ev(-100); eq(W.takeNotch(held, e), 1, 'wheel up is +1'); ok(e.stopped, 'the event is taken (no zoom)');
eq(W.takeNotch(held, ev(100)), -1, 'wheel down is -1');
let n = 0; for (let i = 0; i < 25; i++) n += W.takeNotch(held, ev(-8));
eq(n, 2, 'a swipe of 25 small deltas is a few steps');
eq(W.takeNotch(held, ev(0, { deltaY: 0, deltaX: -100 })), 1, 'Shift + wheel arriving sideways');
// 0.16 MW.1498: the measure end rule and the freely dragged body
eq(W.roundStep(23.4, 1, 1), 24, 'up to the next whole step');
eq(W.roundStep(23.4, 3, 1), 26, 'three notches: 24, 25, 26');
eq(W.roundStep(26, 1, 10), 30, 'Shift from 26: the next multiple of 10');
eq(W.roundStep(23.4, -1, 1), 23, 'down to the step below');
eq(W.roundStep(23, -2, 1), 21, 'from a round value');
eq(W.roundStep(0.4, -3, 1, 1), 1, 'not below one step');
eq(W.roundStep(1.2, 1, 0.5), 1.5, 'a 0.5 step');
const BD = await import(DEV + 'bodies.js');
const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 0, 0, 1];
eq(BD.withOffset({ mode: 'points', offset: [1, 2, 3] }, I).slice(12, 15), [6, 2, 3], 'the offset is added after the move');
eq(BD.withOffset({ mode: 'translate', offset: [1, 2, 3] }, I), I, 'translate keeps it in dx, dy, dz');
eq(BD.withOffset({ mode: 'align' }, I), I, 'no offset: as before');
const P = await import(DEV + 'part.js');
const part = { features: [{ type: 'movebody', mode: 'points', offset: [1, 0, 0] }] };
ok(BD.usesMoveOffset(part) && !BD.usesMoveOffset({ features: [{ type: 'movebody', mode: 'translate' }] }), 'only a part with an offset asks for the new file version');
eq(P.fileVersion({ ...P.newPart('v'), features: part.features }), 208, 'version 208');
console.log(`test-drag-wheel: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

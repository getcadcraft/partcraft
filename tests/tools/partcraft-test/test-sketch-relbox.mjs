#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// MW.1541: the selection filter's Relations kind in a sketch: when a box takes marks, when all are drawn, which lie inside.
import assert from 'node:assert/strict';
import { SF_KINDS, relationsOnly, boxTakesRelations, marksInBox } from '../../public_html/assets/apps/partcraft/dev/sketch-relbox.js';
import { createSelFilter } from '../../public_html/assets/apps/partcraft/dev/selection-filter.js';

const F = createSelFilter(SF_KINDS);
const state = () => [relationsOnly(F), boxTakesRelations(F)];
assert.deepEqual(state(), [false, false], 'filter off: as before');
F.set(['relations']); assert.deepEqual(state(), [true, true]);
F.set(['edges', 'relations']); assert.deepEqual(state(), [false, true]);
F.set(['edges']); assert.deepEqual(state(), [false, false]);
F.set(SF_KINDS); assert.deepEqual(state(), [false, false], 'every kind on: a box takes what it took before');
F.clear(); for (let i = 0; i < SF_KINDS.length; i++) F.cycle(1);
assert.deepEqual(F.active, ['relations'], 'Shift+F reaches Relations last');
F.cycle(1); assert.equal(F.isOn(), false);
assert.equal(relationsOnly(undefined), false);

const marks = [{ id: 'in', x: 20, y: 20, w: 15, h: 15 }, { id: 'edge', x: 10, y: 10, w: 15, h: 15 }, { id: 'cross', x: 90, y: 20, w: 15, h: 15 }, { id: 'out', x: 200, y: 200, w: 15, h: 15 }];
for (const [a, b] of [[[10, 10], [100, 100]], [[100, 100], [10, 10]], [[100, 10], [10, 100]]]) assert.deepEqual(marksInBox(marks, a, b), ['in', 'edge'], 'wholly inside, any drag direction');
console.log('test-sketch-relbox: ok');

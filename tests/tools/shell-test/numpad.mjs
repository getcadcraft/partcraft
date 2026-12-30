#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** numpad.js, the pure parts: key to text and caret, where the pad goes, when it may open, which boxes it serves. */
import { applyKey, mayOpen, placePad, isNumberBox } from '../../public_html/assets/scripts/numpad.js';

let pass = 0, fail = 0;
const ok = (c, w) => { if (c) pass++; else { fail++; console.log('  FAIL ' + w); } };
const eq = (a, b, w) => ok(JSON.stringify(a) === JSON.stringify(b), `${w}: ${JSON.stringify(a)}`);

eq(applyKey('', 0, 0, '1'), { value: '1', caret: 1 }, 'first key');
eq(applyKey('15', 1, 1, '2'), { value: '125', caret: 2 }, 'insert at the caret');
eq(applyKey('10 mm', 0, 5, '-'), { value: '-', caret: 1 }, 'a selection is replaced');
eq(applyKey('125', 2, 2, '', true), { value: '15', caret: 1 }, 'backspace before the caret');
eq(applyKey('125', 0, 2, '', true), { value: '5', caret: 0 }, 'backspace of a selection');
eq(applyKey('125', 0, 0, '', true), { value: '125', caret: 0 }, 'backspace at the start');
eq(applyKey('12', null, null, '3'), { value: '123', caret: 3 }, 'a box with no caret takes keys at the end');

eq([mayOpen('auto', false), mayOpen('auto', true), mayOpen('always', true), mayOpen('never', false), mayOpen(null, false)], [true, false, true, false, true], 'auto / always / never');

const inside = (s, size, v) => s.left >= v.left && s.top >= v.top && s.left + size.width <= v.left + v.width && s.top + size.height <= v.top + v.height;
const over = (s, size, b) => s.left < b.left + b.width && b.left < s.left + size.width && s.top < b.top + b.height && b.top < s.top + size.height;
const desk = { left: 0, top: 0, width: 1200, height: 800 }, size = { width: 244, height: 271 };
eq(placePad({ left: 100, top: 300, width: 100, height: 30 }, size, desk).side, 'right', 'right first');
eq(placePad({ left: 1100, top: 300, width: 90, height: 30 }, size, desk).side, 'left', 'then left');
// the two layouts' sizes on a phone held up and turned: every box position has a place, never over the box
for (const v of [{ left: 0, top: 0, width: 360, height: 640 }, { left: 0, top: 0, width: 640, height: 360 }]) {
  const sizes = [{ width: 244, height: 271 }, { width: 340, height: 224 }];
  for (let x = 0; x <= v.width - 100; x += 20) for (let y = 0; y <= v.height - 30; y += 10) {
    const box = { left: x, top: y, width: 100, height: 30 };
    const hit = sizes.map((s) => ({ s, p: placePad(box, s, v) })).find((h) => h.p);
    if (!hit || !inside(hit.p, hit.s, v) || over(hit.p, hit.s, box)) { ok(false, `no good place in ${v.width}x${v.height} for a box at ${x},${y}`); x = y = 1e9; }
  }
  ok(true, 'placed');
}
ok(placePad({ left: 0, top: 0, width: 10, height: 10 }, { width: 400, height: 100 }, { left: 0, top: 0, width: 360, height: 640 }) === null, 'a pad wider than the window has no place');
ok(inside(placePad({ left: 500, top: 500, width: 80, height: 30 }, size, { left: 300, top: 200, width: 400, height: 640 }), size, { left: 300, top: 200, width: 400, height: 640 }), 'inside a zoomed visual viewport');

const box = (attrs, tag = 'INPUT') => ({ tagName: tag, disabled: false, readOnly: false, dataset: {}, getAttribute: (n) => attrs[n] ?? null });
ok(isNumberBox(box({ inputmode: 'decimal' })) && isNumberBox(box({ inputmode: 'numeric' })) && isNumberBox(box({ type: 'number' })) && isNumberBox(box({ 'data-numpad': '' })), 'number boxes');
ok(!isNumberBox(box({})) && !isNumberBox(box({ inputmode: 'text' })), 'a text box is not one');
ok(!isNumberBox(box({ inputmode: 'decimal', 'data-numpad': 'off' })), 'off');
for (const type of ['password', 'search', 'file', 'checkbox', 'range']) ok(!isNumberBox(box({ type, inputmode: 'decimal' })), type);
ok(!isNumberBox(box({ inputmode: 'numeric', name: 'user_name' })), 'a name box');
ok(!isNumberBox(box({ inputmode: 'decimal' }, 'TEXTAREA')), 'not a textarea');

console.log(`numpad: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

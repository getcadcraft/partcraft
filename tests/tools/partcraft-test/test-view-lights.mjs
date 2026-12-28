#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** MW.1729: the light sources' data module (lib/view-lights/view-lights.js): clean, defaults, Balanced, per-look storage. */
import * as L from '../../lib/view-lights/view-lights.js';
import { LOOK_SETS } from '../../public_html/assets/apps/partcraft/dev/view-style-set.js';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const near = (a, b, e = 0.002) => a.every((x, i) => Math.abs(x - b[i]) < e);
const unit = (v) => v.map((x) => x / Math.hypot(...v));

for (const look of ['classic', 'soft']) {
  const d = L.defaultsFor(look), set = LOOK_SETS[look];
  ok(d.main.on && d.main.strength === set.sun.intensity && d.main.follow === 'view', look + ': main as the look has it');
  ok(near(L.lightDirection(d.main.az, d.main.el), unit(set.sun.position)), look + ': main direction is the look position');
  ok(d.around.on && d.around.strength === (set.hemi ? set.hemi.intensity : set.env.intensity), look + ': surrounding as the look has it');
  ok(!d.fill.on && !d.back.on, look + ': fill and back off');
}
const m = L.defaultsFor('model'), [x, y, z] = [0.45, -0.75, 1];   // ModelCraft view3d.js, Z up
ok(m.main.strength === 1.4 && m.around.strength === 1.9 && m.main.follow === 'model', 'model: sun 1.4 and hemisphere 1.9');
const [vx, vy, vz] = L.lightDirection(m.main.az, m.main.el);
ok(near([vx, -vz, vy], unit([x, y, z])), 'model: the sun direction');
ok(same(L.defaultsFor('nope'), L.defaultsFor('classic')), 'unknown look is classic');

ok(same(L.cleanLights({ main: { on: 1, strength: 9, az: 500, el: -500, follow: 'sun', junk: 1 }, other: {}, around: { az: 3, strength: -1 } }),
  { main: { strength: 3, az: 180, el: -90 }, around: { strength: 0 } }), 'clamped, unknown dropped');
ok(same(L.cleanLights(null), {}) && same(L.cleanLights([1]), {}) && same(L.cleanAllLights({ x: {}, classic: { main: { strength: NaN } } }), {}), 'junk gives nothing');
ok(same(L.resolveLights('soft', {}), L.defaultsFor('soft')), 'nothing stored = defaults');

let all = L.withLight({}, 'classic', 'fill', 'on', true);
all = L.withLight(all, 'classic', 'fill', 'strength', 0.8);
ok(same(all, { classic: { fill: { on: true, strength: 0.8 } } }), 'only what was changed is kept');
all = L.withLight(all, 'soft', 'main', 'on', false);
ok(L.resolveLights('classic', all.classic).main.on && !L.resolveLights('soft', all.soft).main.on, 'each look keeps its own');
ok(same(L.withLight(all, 'soft', 'main', 'on', true).soft, undefined), 'back to the default leaves no entry');
const bal = L.withSet(all, 'classic', L.BALANCED);
const b = L.resolveLights('classic', bal.classic);
ok(b.main.strength === 1.1 && b.fill.on && b.fill.strength === 0.5 && b.back.on && b.back.strength === 0.4 && b.around.strength === 1, 'balanced numbers');
ok(b.fill.az < 0 && b.fill.el < b.main.el && Math.abs(b.back.az) > 90 && b.back.el > 0, 'fill opposite and lower, back behind and above');
ok(same(bal.soft, all.soft) && L.withSet(bal, 'classic', null).classic === undefined, 'balanced and defaults act on one look only');
ok(!L.isAimed('classic', L.defaultsFor('classic'), 'main') && L.isAimed('classic', L.resolveLights('classic', { main: { az: -120 } }), 'main'), 'aimed');
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

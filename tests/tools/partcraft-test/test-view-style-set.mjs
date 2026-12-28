#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// MW.1679: the looks of the 3D view (view-style-set.js). Classic must be the view's numbers as they were before the looks.
//   node tools/partcraft-test/test-view-style-set.mjs
import fs from 'node:fs';
const DEV = new URL('../../public_html/assets/apps/partcraft/dev/', import.meta.url);
const S = await import(new URL('view-style-set.js', DEV));
const P = await import(new URL('settings-profiles.js', DEV));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL ' + m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`);

eq(S.LOOKS, ['classic', 'soft'], 'two looks');
eq(S.DEFAULT_LOOK, 'classic', 'classic is the default');
// the literals view3d.js held before MW.1679
eq(S.LOOK_SETS.classic, { hemi: { sky: 0xffffff, ground: 0x7d838c, intensity: 2.0 }, sun: { color: 0xffffff, intensity: 1.5, position: [0.4, 0.8, 1] }, env: null, roughness: 0.75, metalness: 0.05, background: 'flat', contact: null, edgeFade: 0 }, 'classic numbers');
const soft = S.LOOK_SETS.soft;
ok(soft.env && !soft.hemi && soft.sun.intensity < S.LOOK_SETS.classic.sun.intensity && soft.background === 'gradient' && soft.contact && soft.edgeFade > 0, 'soft: surround light, weaker camera light, gradient, contact shading, lighter edges');
ok(Object.isFrozen(soft.sun.position), 'the sets are frozen');
for (const v of [undefined, null, 'Soft', 'x', 3, {}]) eq(S.cleanLook3d(v), 'classic', 'cleanLook3d(' + String(v) + ')');
eq(S.cleanLook3d('soft'), 'soft', 'cleanLook3d(soft)');

const lum = (c) => c[0] * 0.21 + c[1] * 0.72 + c[2] * 0.07;
for (const dark of [false, true]) {
  const g = S.gradientColors(dark ? { sheet: [28, 33, 40], ink: [228, 233, 238], dark } : { sheet: [243, 246, 248], ink: [29, 35, 43], dark });
  ok(lum(g.top) > lum(g.bottom) + 8, (dark ? 'dark' : 'light') + ' gradient: lighter above');
  ok(dark ? lum(g.top) < 90 : lum(g.bottom) > 180, (dark ? 'dark' : 'light') + ' gradient stays in the theme');
}
ok(S.isSoftwareRenderer('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device), SwiftShader driver)') && S.isSoftwareRenderer('llvmpipe (LLVM 15, 256 bits)'), 'software renderers');
ok(!S.isSoftwareRenderer('ANGLE (NVIDIA GeForce RTX 3060)') && !S.isSoftwareRenderer(''), 'graphics cards');
ok(S.plainDrawing({ safe: true }) && S.plainDrawing({ cpu: true }) && !S.plainDrawing({ rendererName: 'Mesa Intel UHD' }), 'plain drawing');
for (const style of ['shaded', 'plain']) ok(S.contactWanted({ look: 'soft', style }), 'contact in ' + style);
for (const style of ['hidden', 'wire', 'see']) ok(!S.contactWanted({ look: 'soft', style }), 'no contact in ' + style);
ok(!S.contactWanted({ look: 'classic' }) && !S.contactWanted({ look: 'soft', plain: true }), 'no contact in classic or on the plain path');

// settings profiles (export and import) carry the choice
const defaults = { look3d: 'classic', orbit: 'left' };
ok(P.profileKeys(defaults).includes('look3d'), 'profiles carry look3d');
eq(P.cleanValues({ look3d: 'soft' }, defaults).values ?? P.cleanValues({ look3d: 'soft' }, defaults), { look3d: 'soft' }, 'soft round trip');
ok(!JSON.stringify(P.cleanValues({ look3d: 'glossy' }, defaults)).includes('glossy'), 'an unknown look is refused');
const src = fs.readFileSync(new URL('settings-profiles.js', DEV), 'utf8');
ok(/look3d: \(v\) => LOOKS\.includes\(v\)/.test(src), 'a profile file value is checked');
const app = fs.readFileSync(new URL('partcraft.js', DEV), 'utf8');
ok(app.includes('out.look3d = cleanLook3d(v.look3d)') && app.includes('settings.look3d = cleanLook3d(v.look3d)'), 'loaded and adopted through cleanLook3d');
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

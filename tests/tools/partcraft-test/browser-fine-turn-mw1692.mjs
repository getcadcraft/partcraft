#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-fine-turn-mw1692.mjs — MW.1692 at /lab/partcraft: Alt + Shift + an arrow turns the view one degree (Alt + Up / Down too
 * with the view focused), held keeps turning; Alt + Left still rolls; the feature list keeps Alt + Up.
 *   PC_NAV_MS=120000 node tools/partcraft-test/browser-fine-turn-mw1692.mjs [--state <file>] [--out <dir>]
 */
import { startHarness, cliArgs } from './browser-harness.mjs';

const { state, out } = cliArgs();
const h = await startHarness({ state, out, exact: false });
const { page, ok, pc, F } = h;
const D = 180 / Math.PI;
const missing = [];
page.on('response', (r) => { if (r.status() === 404 && !/host\.json/.test(r.url())) missing.push(r.url()); });
const cam = () => pc(() => { const v = window.partcraft.view; v.camera.updateMatrixWorld(); const e = v.camera.matrixWorld.elements; return { f: [-e[8], -e[9], -e[10]], u: [e[4], e[5], e[6]] }; });
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(a, b) / Math.hypot(...a) / Math.hypot(...b)))) * D;
const az = (c) => Math.atan2(-c.f[0], -c.f[2]) * D, el = (c) => Math.asin(Math.max(-1, Math.min(1, -c.f[1]))) * D;
const d = (a, b) => ({ az: ((az(b) - az(a) + 540) % 360) - 180, el: el(b) - el(a), f: angle(a.f, b.f), u: angle(a.u, b.u) });
const near = (v, w, what, e = 0.01) => ok(Math.abs(v - w) <= e, `${what}: ${v.toFixed(4)}`);
// a tap: the keyup is sent without waiting for the page to draw the keydown (else a slow headless draw makes a tap a hold)
const tap = async (k) => { const keys = k.split('+'), last = keys.pop(); for (const m of keys) await page.keyboard.down(m); await Promise.all([page.keyboard.down(last), page.keyboard.up(last)]); for (const m of keys.reverse()) await page.keyboard.up(m); await page.waitForTimeout(60); };
const press = async (k) => { const a = await cam(); await tap(k); return d(a, await cam()); };
const focusView = () => pc(() => window.partcraft.view.canvas.focus({ preventScroll: true }));
const iso = async () => { await pc(() => window.partcraft.view.view('iso')); await page.waitForTimeout(150); await focusView(); };

try {
  await pc(() => { localStorage.removeItem('partcraft.settings'); localStorage.removeItem('partcraft.input'); });
  await h.open();
  // a last sketch that uses nothing, so the feature list has one it can move
  const part = F.flange().part;
  part.features.push({ ...structuredClone(part.features[0]), id: 'f99', name: 'Loose sketch' });
  await pc((t) => window.partcraft.openText(t, 'Flange.partcraft.json'), JSON.stringify(part));
  await h.built();
  const url = page.url();

  console.log('\n== one press is one degree');
  await iso();
  let t = await press('Alt+Shift+ArrowLeft'); near(Math.abs(t.az), 1, 'Alt+Shift+Left: heading'); const left = Math.sign(t.az); near(t.el, 0, 'and no pitch');
  t = await press('Alt+Shift+ArrowRight'); near(t.az, -left, 'Alt+Shift+Right: the other way');
  t = await press('Alt+Shift+ArrowUp'); near(t.f, 1, 'Alt+Shift+Up: 1 degree'); near(Math.abs(t.el), 1, 'in pitch'); const up = Math.sign(t.el);
  t = await press('Alt+Shift+ArrowDown'); near(t.el, -up, 'Alt+Shift+Down: back');
  t = await press('Alt+ArrowUp'); near(t.el, up, 'Alt+Up in the view: the fine turn, not the 15 degree one');
  t = await press('Alt+ArrowDown'); near(t.el, -up, 'Alt+Down in the view');
  t = await press('ArrowUp'); near(t.f, 15, 'the plain arrow still turns 15');
  await pc(() => window.partcraft.view.setViewPrefs && null);
  await iso();
  t = await press('Alt+ArrowLeft'); near(t.u, 15, 'Alt+Left still rolls by the roll step'); near(t.f, 0, 'about the line of sight');

  console.log('\n== held');
  await iso();
  await pc(() => { window.__t = {}; for (const n of ['keydown', 'keyup']) window.addEventListener(n, (e) => { if (e.key.startsWith('Arrow')) window.__t[n] ??= e.timeStamp; }, { capture: true }); });
  let a = await cam();
  await page.keyboard.down('Alt'); await page.keyboard.down('Shift'); await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(1900);
  await page.keyboard.up('ArrowLeft'); await page.keyboard.up('Shift'); await page.keyboard.up('Alt');
  await page.waitForTimeout(100);
  let b = await cam(); t = d(a, b);
  const secs = await pc(() => (window.__t.keyup - window.__t.keydown) / 1000), want = 1 + 30 * (secs - 0.3);
  ok(Math.abs(Math.abs(t.az) - want) < 1, `held ${secs.toFixed(2)} s: ${Math.abs(t.az).toFixed(2)} degrees, 30 a second after 0.3 s (${want.toFixed(2)})`);
  await page.waitForTimeout(500); near(d(b, await cam()).f, 0, 'nothing after the keys are let go');

  console.log('\n== a held view, a value box, the feature list');
  await pc(() => window.partcraft.view.view('front')); await page.waitForTimeout(150); await focusView();
  const heldSide = await pc(() => window.partcraft.view.holdView());
  t = await press('Alt+Shift+ArrowLeft'); ok(!!heldSide && t.f === 0 && t.u === 0, `view held on ${heldSide}: the fine turn does not turn it`);
  await pc(() => window.partcraft.view.releaseView());
  await iso();
  await pc(() => { const i = document.createElement('input'); i.id = 'mw1692box'; document.body.append(i); i.focus(); });
  t = await press('Alt+Shift+ArrowLeft'); const t2 = await press('Alt+ArrowUp');
  ok(t.f < 1e-6 && t2.f < 1e-6, 'a text box focused: no turn');
  await pc(() => document.getElementById('mw1692box').remove());
  const ids = () => pc(() => [...document.querySelectorAll('.pc-tree .pc-node[data-id]')].map((x) => x.dataset.id));
  const before = await ids();
  a = await cam();
  let moved = false; const said = [];
  for (const id of [...before].reverse()) {
    await pc((id) => document.querySelector(`.pc-tree .pc-node[data-id="${id}"]`).focus(), id);
    await tap('Alt+ArrowUp'); await h.built(); await page.waitForTimeout(100);
    said.push((await h.statusText()).trim());
    if (/moved up/i.test(said.at(-1)) || JSON.stringify(await ids()) !== JSON.stringify(before)) { moved = true; break; }
  }
  if (!moved) console.log('    nodes ' + before.join(',') + ' | ' + said.join(' | '));
  ok(moved, 'Alt+Up in the feature list still moves a feature');
  near(d(a, await cam()).f, 0, 'and does not turn the view');

  console.log('\n== the step, the key list, another key');
  await page.click('[data-settings-open]');
  await page.waitForSelector('dialog[data-app-settings][open]');
  ok(await pc(() => { const i = document.querySelector('input[name="pcFineStep"]'); if (!i || i.value !== '1') return false; i.value = '0.5'; i.dispatchEvent(new Event('change', { bubbles: true })); i.value = '9'; i.dispatchEvent(new Event('change', { bubbles: true })); return i.value === '0.5'; }), 'the Fine turn step box: 1 at the start, takes 0.5, keeps it when 9 is typed');
  await pc(() => document.querySelector('dialog[data-app-settings]').close());
  await iso();
  t = await press('Alt+Shift+ArrowLeft'); near(t.az, left * 0.5, 'step 0.5: one press');
  const reg = await pc(() => window.ccInput.commands.filter((c) => c.id.startsWith('view.turn-')).map((c) => c.id + ':' + c.defKeys.join('/')).join(' '));
  ok(/turn-left:Alt\+Shift\+ArrowLeft/.test(reg) && /turn-down:Alt\+Shift\+ArrowDown/.test(reg), 'the four commands and their keys (' + reg + ')');
  const keys = await pc(() => window.ccInput.current().keys);
  await pc((k) => window.ccInput.importText(JSON.stringify({ format: 'cadcraft-input', version: 1, name: 'Mine', base: 'partcraft', keys: { ...k, 'view.turn-left': ['Ctrl+Alt+J'] } })), keys);
  await iso();
  t = await press('Control+Alt+j'); near(t.az, left * 0.5, 'the command on Ctrl+Alt+J: one step');
  a = await cam(); await page.keyboard.down('Control'); await page.keyboard.down('Alt'); await page.keyboard.down('j'); await page.waitForTimeout(1300);
  await page.keyboard.up('j'); await page.keyboard.up('Alt'); await page.keyboard.up('Control'); await page.waitForTimeout(100);
  t = d(a, await cam()); ok(Math.abs(t.az) > 15, `held on the new key it keeps turning (${t.az.toFixed(2)})`);
  t = await press('Alt+Shift+ArrowLeft'); near(t.f, 0, 'the old key no longer turns in that style');
  await pc(() => window.ccInput.setStyle('partcraft'));
  await iso();
  a = await cam(); await pc(() => window.ccInput.run('view.turn-right')); await page.waitForTimeout(150); near(d(a, await cam()).az, -left * 0.5, 'run from the command list: one step');
  ok(page.url() === url, 'the page did not navigate');
  await h.shot('mw1692');
  const bad = h.problems.filter((p) => !/status of 404/.test(p)); ok(!bad.length, 'no page errors ' + bad.slice(0, 3).join(' | '));
  ok(!missing.length, 'no missing files but the optional host.json ' + missing.join(' '));
} catch (e) { await h.failed(e); }
await h.finish();

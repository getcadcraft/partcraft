#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-sim-report.mjs — MW.1763: the study report (sim-report.js): the data and the page per kind from made-up results, escaping,
 * pictures filtered, the warnings, a result older than the study, no result.
 *   node tools/partcraft-test/test-sim-report.mjs
 */
import fs from 'node:fs';
import './fixtures.mjs';

const DEV = new URL('../../public_html/assets/apps/partcraft/dev/', import.meta.url).href;
const I = await import(DEV + 'i18n.js');
I.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(new URL(DEV + 'lang/en.json'), 'utf8')) });
const R = await import(DEV + 'sim-report.js');
const W = await import(DEV + 'ws-simulation.js');
const F = await import(DEV + 'flow-ui.js');

let n = 0, bad = 0;
const ok = (c, what, extra) => { n++; if (!c) { bad++; console.log('  FAIL ' + what + (extra !== undefined ? ' — ' + JSON.stringify(extra) : '')); } };

const face = { name: 'f1.end', at: [0, 0, 0] };
const study = { v: 1, kind: 'static', material: 'al6061', h: null, elem: 'h8i', modes: 4, seq: 3, constraints: [{ id: 'c1', type: 'fixed', faces: [face] }, { id: 'c2', type: 'frictionless', faces: [face] }], loads: [{ id: 'l3', type: 'force', faces: [face], total: 250, dir: 'normal' }] };
const summary = { mesher: 'tet', elements: 1234, nodes: 2345, dofs: 7035, h: 3, mass: 0.05, volume: 18000, quality: { minDihedral: 12.5, maxDihedral: 150, maxAspect: 4.2, meanAspect: 1.8 } };
const stat = { kind: 'static', maxVm: { value: 87.654, at: [1, 2, 3] }, maxDisp: { value: 0.12345, at: [0, 0, 0] }, minSafety: 3.14, reaction: [0, 250, 0], loadTotal: [0, -250, 0], groupReactions: [[0, 200, 0], [0, 50, 0]], errorPct: 4.2, material: { name: 'Aluminum <6061>', E: 69000, nu: 0.33, density: 2700, yield: 276 }, summary };

const solved = R.snapshotOf(study, null);
ok(!R.studyChanged(solved, study, null), 'the study as solved is not stale');
ok(!R.studyChanged(solved, { ...study, seq: 9 }, null), 'the id counter alone does not make it stale');
ok(R.studyChanged(solved, { ...study, loads: [{ ...study.loads[0], total: 300 }] }, null), 'an edited load makes it stale');
ok(R.studyChanged(solved, study, { g: 1.6 }), 'an edited environment makes it stale');
ok(R.studyChanged(null, study, null), 'no snapshot counts as stale');

const data = R.reportData({ study, env: null, result: stat, partName: 'Bracket <b>&', date: '2026-12-26', warnings: ['careful <x>'], stale: true, coarse: true });
const html = R.reportHtml(data, { pictures: [{ src: 'data:image/png;base64,AAAA', caption: 'von Mises stress' }, { src: 'data:image/png;base64,BBBB', caption: 'b' }, { src: 'data:image/png;base64,CCCC', caption: 'c' }, { src: 'javascript:alert(1)', caption: 'x' }] });
ok(html.startsWith('<!doctype html>') && !/<script/i.test(html) && !/(src|href)="https?:/.test(html), 'a self-contained page with no script and no outside link');
ok(html.includes('Bracket &lt;b&gt;&amp;') && !html.includes('<b>&') && html.includes('Aluminum &lt;6061&gt;') && html.includes('careful &lt;x&gt;'), 'names are escaped');
ok((html.match(/<img /g) || []).length === 3, 'three pictures, the bad source dropped');
ok(html.includes('data-r="stale"') && /older than the study/.test(html), 'the stale result is said');
ok(/Coarse live result/.test(html), 'the coarse live result is said');
ok(html.includes('1,234') && html.includes('2,345'), 'mesh counts');
ok(data.conditions[0].lines.length === 2 && data.conditions[1].lines.length === 1 && /250/.test(data.conditions[1].lines[0]), 'two supports and one load in words', data.conditions);
ok(data.numbers.find((x) => x.id === 'maxVm').text === '87.65 MPa', 'the highest stress is written as the panel writes it', data.numbers);
ok(data.reactions.rows.length === 2 && data.reactions.total[1] === '250' && data.reactions.load[1] === '-250' && data.reactions.totalMag === data.reactions.loadMag, 'reactions per group against the load', data.reactions);
ok(html.includes('data-r="error"') && html.includes('4.2 %'), 'the error estimate');
ok(!R.reportHtml(R.reportData({ study, result: stat, partName: 'p', date: 'd' }), {}).includes('data-r="stale"'), 'a fresh result has no stale line');

const hot = R.conditions({ ...study, thermalLoad: { mode: 'uniform', dT: 40, Tref: 20 } });
ok(hot[1].lines.length === 2 && /40 K/.test(hot[1].lines[1]) && hot.length === 2, 'a uniform temperature rise is listed with the loads', hot);
ok(R.conditions({ ...study, thermalLoad: { mode: 'none', dT: 40, Tref: 20 } })[1].lines.length === 1, 'no temperature load, no line');

const modal = { kind: 'modal', freqs: [123.456, 250, 400], shapes: [], summary };
const md = R.reportData({ study: { ...study, kind: 'modal' }, result: modal, partName: 'p', date: 'd' });
ok(md.numbers.length === 3 && md.numbers[0].name === 'Frequency of mode 1' && md.numbers[0].text === '123.5 Hz' && md.reactions === null, 'modal: a frequency table', md.numbers);
const th = { kind: 'thermal', minT: { value: 20 }, maxT: { value: 100 }, maxFlux: 5000, balance: { inflow: 26, outflow: 26 }, material: { name: 'Al', k: 167, cp: 900, E: 69000, nu: 0.33, density: 2700, yield: 276 }, summary };
const td = R.reportData({ study: { ...study, kind: 'thermal', constraints: [], loads: [], heat: [{ id: 'h1', type: 'temperature', faces: [face], value: 100 }] }, result: th, partName: 'p', date: 'd' });
ok(td.conditions.length === 1 && td.conditions[0].key === 'heat' && td.numbers.some((x) => x.text === '100 °C'), 'thermal: heat conditions and temperatures', td);
const bk = R.reportData({ study: { ...study, kind: 'buckling' }, result: { kind: 'buckling', factors: [2.5, 4], loadTotal: [0, -10, 0], summary, material: stat.material }, partName: 'p', date: 'd' });
ok(bk.numbers[0].name === 'Load factor of mode 1' && bk.numbers[0].text === '2.5 ×', 'buckling: load factors', bk.numbers);
const flow = { kind: 'flow', type: 'internal', dp: 12.5, Re: 900, vmax: 0.8, pmin: 0, pmax: 13, fluid: { name: 'Water', density: 998, viscosity: 0.001 }, mesh: { fluid: 4000, h: 0.5 }, converged: true };
const fs2 = { ...study, kind: 'flow', flow: { type: 'internal', fluid: 'water', openings: [{ id: 'o1', role: 'inlet', faces: [face], spec: 'velocity', value: 0.5 }, { id: 'o2', role: 'outlet', faces: [face], p: 0 }] } };
const fd = R.reportData({ study: fs2, result: flow, partName: 'p', date: 'd' });
const fh = R.reportHtml(fd, {});
ok(fd.conditions[0].key === 'openings' && fd.conditions[0].lines.length === 2 && fh.includes('12.5 Pa') && fh.includes('Water') && /4,000 fluid cells/.test(fh), 'flow: openings, fluid, cells and pressure drop', fd);

// no result: the workspaces give no source, so there is nothing to report
const host = { regen: { mesh: {} }, study: () => null };
ok(W.reportSource(host) === null && F.reportSource(host) === null, 'no result, no report');
// a result on screen: stale once the study differs from the one it was solved for
Object.assign(W._state, { result: stat, resultMesh: host.regen.mesh, solved: R.snapshotOf(study, null), quality: null });
let cur = study;
const h2 = { regen: host.regen, study: (k) => (k === 'simulation' ? cur : null) };
ok(W.reportSource(h2).stale === false, 'the source is fresh after a solve');
cur = { ...study, loads: [] };
ok(W.reportSource(h2).stale === true && W.reportSource(h2).study.loads.length === 1, 'edited without solving: stale, and the report words the study as solved');
ok(W.reportSource({ regen: { mesh: {} }, study: h2.study }) === null, 'a part built again has no result to report');

console.log(`${n - bad} passed, ${bad} failed`);
process.exit(bad ? 1 : 0);

#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-motion.mjs — 0.8 EG.7: motion studies (motion.js) on a real assembly (two flanges from fixtures.mjs, mesh kernel), against closed forms:
 *   - a revolute joint driven 0 → 90° in 2 s (linear): a point on a 75 mm radius moves at r·ω = 58.905 mm/s all the way, with the centripetal
 *     acceleration r·ω² = 46.27 mm/s², along an arc of length r·π/2 = 117.81 mm, and stays 75 mm from the axis
 *   - a slider −5 → 20 mm in 5 s: constant 5 mm/s; the gap between the two discs is the offset itself, so the least gap is 0 where they touch,
 *     the five steps with a negative offset clash and the first is reported at −5 mm
 *   - the laws: smoothstep peaks at 1.5 × the average speed, the sine law at π/2 ×, the round trip returns to where it started at 2 ×
 *   - limits hold the range; the joint value is put back; refusals say what to try; the plot and the CSV
 *   node tools/partcraft-test/test-motion.mjs [--verbose]    (or runMotionTests() from bin/test-partcraft.mjs)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');

export async function runMotionTests({ ok, section, M }) {
  const [A, K, V, MO, F, I18N] = await Promise.all(['assembly.js', 'kernel.js', 'vec.js', 'motion.js'].map((f) => import(DEV + f)).concat([import(path.join(HERE, 'fixtures.mjs')), import(DEV + 'i18n.js')]));
  I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
  const near = (a, b, rel = 1e-9) => Math.abs(a - b) <= rel * Math.max(1, Math.abs(b));
  const code = (fn) => { try { fn(); return ''; } catch (e) { return e.code || 'plain'; } };
  const fl = F.flange();
  const setup = (type, values = {}) => {
    const asm = A.newAssembly('Motion');
    const i1 = A.insertPart(asm, fl.part);
    const i2 = A.insertPart(asm, fl.part, { pid: i1.part, place: V.translation([300, 0, 0]) });
    const builds = new Map([[i1.part, K.regenerate(asm.parts[i1.part].part, M)]]);
    const bottom = { kind: 'face', feature: fl.ids.revolve, face: 'side', entity: fl.lines[0] };
    const j = A.addJoint(asm, type, { inst: i1.id, plane: bottom }, { inst: i2.id, plane: bottom }, values);
    return { asm, builds, j, i1, i2 };
  };

  section('EG.7 motion: a revolute joint');
  {
    const s = setup('revolute');
    const r = 75, w = (Math.PI / 2) / 2;
    const st = MO.motionStudy(s.asm, s.builds, M, { joint: s.j.id, from: 0, to: 90, duration: 2, steps: 90, tracks: [{ inst: s.i2.id, at: [r, 0, 0], name: 'Bolt hole' }], clashes: false });
    ok(st.rows.length === 91 && st.rows[0].time === 0 && near(st.rows[90].time, 2) && st.key === 'angle' && st.unit === 'deg', '91 rows for 90 steps, 0 → 2 s, driving the angle');
    const sp = st.rows.map((q) => q.tracks[0].speed);
    const worst = Math.max(...sp.map((v) => Math.abs(v / (r * w) - 1)));
    ok(worst < 5e-4, `speed r·ω = ${(r * w).toFixed(4)} mm/s at every step (worst relative error ${(worst * 100).toFixed(4)} %)`);
    const acMid = Math.hypot(...st.rows[45].tracks[0].acc);
    ok(near(acMid, r * w * w, 2e-3), `centripetal acceleration r·ω² = ${(r * w * w).toFixed(3)} mm/s² (read ${acMid.toFixed(3)})`);
    ok(near(st.summary.peaks[0].travel, r * Math.PI / 2, 1e-3), `path length ${st.summary.peaks[0].travel.toFixed(3)} mm vs r·π/2 = ${(r * Math.PI / 2).toFixed(3)}`);
    const p0 = st.rows[0].tracks[0].pos, p1 = st.rows[90].tracks[0].pos, chord = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
    ok(near(chord, r * Math.SQRT2, 1e-9), `0° to 90°: the point has moved by the chord r·√2 = ${(r * Math.SQRT2).toFixed(4)} mm (read ${chord.toFixed(4)})`);
    ok(near(st.rows[45].rate, 45, 1e-9) && near(st.rows[45].value, 45, 1e-12), 'the joint value is 45° at half time and its rate 45°/s');
    ok(s.j.angle === 0 || s.j.angle === undefined, 'the joint\'s own value is put back');
  }

  section('EG.7 motion: a slider, clearance and clashes');
  {
    const s = setup('slider');
    const st = MO.motionStudy(s.asm, s.builds, M, { joint: s.j.id, from: -5, to: 20, duration: 5, steps: 25, tracks: [{ inst: s.i2.id, at: [0, 0, 0], name: 'Origin' }], clearance: { limit: 2, search: 50 } });
    const sp = st.rows.map((q) => q.tracks[0].speed);
    ok(sp.every((v) => near(v, 5, 1e-6)), 'constant 5 mm/s: 25 mm in 5 s');
    const neg = st.rows.filter((q) => q.value < -1e-9), zero = st.rows.find((q) => Math.abs(q.value) < 1e-9);
    ok(neg.length === 5 && neg.every((q) => q.clashes.length === 1 && q.clashes[0].kind === 'overlap'), 'the five steps with a negative offset clash (the discs overlap)');
    ok(!zero.clashes.length, 'at offset 0 the faces touch: no clash');
    const overlapVol = neg[0].clashes[0].volume, slab = 5 * (Math.PI * (100 ** 2 - 34 ** 2) - 8 * Math.PI * 49) * F.facetFactor(64) / Math.PI;
    ok(near(overlapVol, slab, 1e-3), `at −5 mm the shared volume is ${overlapVol.toFixed(0)} mm³: a 5 mm slab of the disc with its bore and eight holes, π(100² − 34²) − 8π·7², × the 64-gon factor = ${slab.toFixed(0)}`);
    ok(st.summary.firstClash && st.summary.firstClash.k === 0 && near(st.summary.firstClash.value, -5), 'the first clash is reported at step 0, −5 mm');
    const g = (v) => st.rows.find((q) => Math.abs(q.value - v) < 1e-9).gaps[0].gap;
    ok(near(g(10), 10, 1e-6) && near(g(3), 3, 1e-6) && near(g(20), 20, 1e-6), 'clearance = the offset: gap 3 at 3 mm, 10 at 10 mm, 20 at 20 mm');
    ok(st.summary.minGap && near(st.summary.minGap.gap, 0, 1e-9), 'the least gap over the sweep is 0 (touching or overlapping)');
    const lim = MO.motionStudy(s.asm, s.builds, M, { joint: s.j.id, from: -5, to: 20, duration: 5, steps: 25, clearance: { limit: 1.5 } });
    ok(lim.summary.gapFlags === 7, 'steps with a gap under a 1.5 mm limit are counted: offsets −5 … 1 (seven steps)');
    ok(lim.rows.every((q) => q.tracks.length === 0) && lim.summary.peaks.length === 0, 'no tracks asked, none recorded');
    const far = MO.motionStudy(s.asm, s.builds, M, { joint: s.j.id, from: 30, to: 40, duration: 1, steps: 2, clearance: { search: 10 } });
    ok(far.rows.every((q) => q.gaps.length === 0) && far.summary.minGap === null, 'a pair farther than the search length is not listed (the gap is "far")');
    const named = MO.motionStudy(s.asm, s.builds, M, { joint: s.j.id, from: 30, to: 40, duration: 1, steps: 2, clearance: { search: 10, pairs: [[s.i1.id, s.i2.id]] } });
    ok(named.rows.every((q) => q.gaps.length === 1 && q.gaps[0].gap === 10), 'a pair asked for by name is listed even when far: the gap is the search length, 10');
    ok(s.j.offset === 0 || s.j.offset === undefined, 'the joint\'s own value is put back');
  }

  section('EG.7 motion: the laws');
  {
    const s = setup('slider');
    const peak = (law, steps = 200) => { const st = MO.motionStudy(s.asm, s.builds, M, { joint: s.j.id, from: 0, to: 20, duration: 4, steps, law, tracks: [{ inst: s.i2.id, at: [0, 0, 0] }], clashes: false }); return { st, sp: Math.max(...st.rows.map((q) => q.tracks[0].speed)) }; };
    const avg = 5;
    const e = peak('ease'), si = peak('sine'), rt = peak('round-trip');
    ok(near(e.sp, 1.5 * avg, 1e-3), `smoothstep: peak ${e.sp.toFixed(4)} mm/s = 1.5 × the average (${1.5 * avg})`);
    ok(near(si.sp, Math.PI / 2 * avg, 1e-3), `sine: peak ${si.sp.toFixed(4)} mm/s = π/2 × the average (${(Math.PI / 2 * avg).toFixed(4)})`);
    ok(near(rt.sp, 2 * avg, 1e-6) && near(rt.st.rows[200].value, 0, 1e-12) && near(rt.st.rows[100].value, 20, 1e-12), 'round trip: 2 × the average speed, 20 at half time, back at 0 at the end');
    ok(e.st.rows[0].tracks[0].speed < 0.1 && e.st.rows[200].tracks[0].speed < 0.1 && near(e.st.rows[200].value, 20, 1e-12), 'smoothstep starts and ends at rest and arrives at 20');
    ok(near(e.st.summary.peaks[0].speedAt, 2, 0.02), 'the peak speed is in the middle of the run (2 s)');
  }

  section('EG.7 motion: limits, refusals, plots and the file');
  {
    const s = setup('slider', {});
    s.j.limits = { min: 0, max: 10 };
    const st = MO.motionStudy(s.asm, s.builds, M, { joint: s.j.id, from: -5, to: 20, duration: 1, steps: 10 });
    ok(st.clamped && st.rows[0].value === 0 && st.rows[10].value === 10 && st.notes.some((n) => /limits/.test(n)), 'a range outside the joint\'s limits is held inside them, and the notes say so');
    const bad = (spec) => code(() => MO.motionStudy(s.asm, s.builds, M, { joint: s.j.id, from: 0, to: 1, ...spec }));
    ok(bad({ joint: 'jx' }) === 'not_found' && bad({ steps: 401 }) === 'invalid_argument' && bad({ law: 'wobble' }) === 'invalid_argument' && bad({ key: 'angle' }) === 'invalid_argument' && bad({ tracks: [{ inst: 'nope' }] }) === 'not_found' && bad({ duration: 0 }) === 'invalid_argument' && bad({ from: NaN }) === 'invalid_argument', 'unknown joint, too many steps, an unknown law, a value the joint lacks, an unknown track, zero duration, NaN: each refused with its code');
    const r = setup('rigid');
    ok(code(() => MO.motionStudy(r.asm, r.builds, M, { joint: r.j.id, from: 0, to: 1 })) === 'unsupported', 'a rigid joint has nothing to drive: unsupported');
    try { MO.motionStudy(s.asm, s.builds, M, { joint: s.j.id, from: 0, to: 1, key: 'angle' }); } catch (e) { ok(e.next.length && /offset/.test(e.next.join()), 'and the refusal says which value to use'); }
    const free = setup('slider', {});
    const run = MO.motionStudy(free.asm, free.builds, M, { joint: free.j.id, from: 0, to: 20, duration: 2, steps: 20, tracks: [{ inst: free.i2.id, at: [0, 0, 0], name: '<b>Slide</b>' }], clearance: { search: 50 } });
    const pos = MO.series(run, 'position'), sp = MO.series(run, 'speed'), val = MO.series(run, 'value'), cl = MO.series(run, 'clearance');
    ok(pos.length === 3 && pos[1].points.length === 21 && near(pos[1].points[20][1], -20, 1e-9) && sp.length === 1 && val.length === 2 && cl.length === 1 && near(cl[0].points[20][1], 20, 1e-6), 'series: x, y, z of the track (y runs 0 → −20), its speed, the value and its rate, the clearance of the pair');
    const svg = MO.plotSvg(sp, { title: 'Speed <t>', xLabel: 's', yLabel: 'mm/s' });
    ok(/^<svg /.test(svg) && /<path d="M/.test(svg) && !/<b>/.test(svg) && /&lt;b&gt;Slide&lt;\/b&gt;/.test(svg) && /Speed &lt;t&gt;/.test(svg), 'the plot is SVG with a line, and names are escaped');
    const csv = MO.csv(run);
    const lines = csv.split('\r\n').filter(Boolean);
    ok(csv.charCodeAt(0) === 0xfeff && lines.length === 22 && /Slide/.test(lines[0]) && lines[1].split(',').length === lines[0].split(',').length, 'CSV: a byte-order mark, a header and 21 rows of the same width');
    const evil = MO.csv({ ...run, tracks: [{ ...run.tracks[0], name: '=cmd()' }] });
    ok(/'=cmd\(\) x/.test(evil), 'a name that starts with = is quoted so a spreadsheet does not run it');

    // 0.14 MW.342: Save video — the frame plan, the stop-at-contact cut, the settings round trip
    const MV = await import(DEV + 'motion-video.js');
    const hinge = setup('revolute');
    const study = MO.motionStudy(hinge.asm, hinge.builds, M, { joint: hinge.j.id, from: 0, to: 90, duration: 2, steps: 24, clearance: undefined });
    const own = MV.framePlan(study, 0);
    ok(own.frames.length === 25 && own.frames[0].time === 0 && near(own.frames[24].time, 2) && near(own.fps * 2, 24, 1e-9) && own.frames.every((fr, i) => fr.i === i && (i === 0 || fr.time > own.frames[i - 1].time)), 'video plan, own time: one frame per step (25), in order, from 0 to 2 s, played at steps ÷ time');
    const f24 = MV.framePlan(study, 24);
    ok(f24.frames.length === 49 && f24.fps === 24 && near(f24.frames[12].time, 0.5) && near(f24.frames[12].value, 22.5, 1e-9) && near(f24.frames[48].value, 90, 1e-9), 'video plan at 24 per second: 49 frames over 2 s; the value at 0.5 s is 22.5° (interpolated)');
    const cut = { ...study, rows: study.rows.slice(0, 10) };
    const pc = MV.framePlan(cut, 0), pf = MV.framePlan(cut, 30);
    ok(pc.frames.length === 10 && near(pc.duration, study.rows[9].time) && near(pf.frames[pf.frames.length - 1].value, study.rows[9].value, 1e-9) && pf.frames.length === Math.round(study.rows[9].time * 30) + 1, 'a run that stopped at contact (rows cut) is planned up to the stop, in either mode');
    ok(MV.framePlan({ rows: [] }, 0).frames.length === 0, 'no run, no frames');
    const sset = MV.videoSettings({ format: 'gif', width: 1920, fps: 24, text: true });
    ok(JSON.stringify(sset) === JSON.stringify(MV.videoSettings(JSON.parse(JSON.stringify(sset)))) && sset.format === 'gif' && sset.text === true, 'settings: a round trip through JSON keeps them');
    const junk = MV.videoSettings({ format: 'exe', width: 7, fps: -1, text: 'yes' });
    ok(junk.format === 'webm' && junk.width === 1280 && junk.fps === 0 && junk.text === false, 'settings: unknown values fall back to the defaults');
    const saved = { ...hinge.asm, motion: { joint: hinge.j.id, key: 'angle', from: 0, to: 90, duration: 2, steps: 24, law: 'linear', clearance: true, limit: null, tracks: [], video: sset } };
    const back = A.readAssembly(A.toJSON(saved));
    ok(back.motion?.video?.format === 'gif' && back.motion.video.fps === 24 && back.motion.video.text === true && back.motion.video.width === 1920, 'the last Save video choices are kept with the study in the assembly file');
    const say = (k, v) => (k.startsWith('asm.joint') ? 'Angle (°)' : JSON.stringify(v));
    ok(/"time":"0.5"/.test(MV.overlayText(f24.frames[12], study, say)) && /"key":"Angle"/.test(MV.overlayText(f24.frames[12], study, say)), 'the corner text carries the time and the value\'s name without its unit');
  }
  section('MW.67 motion from a script: the tools');
  {
    const [T, P, FX] = await Promise.all([import(DEV + 'motion-tools.js'), import(DEV + 'part.js'), import(path.join(HERE, 'fixtures-mw67.mjs'))]);
    const tool = Object.fromEntries(T.MOTION_TOOL_DEFS.map((d) => [d.name, d]));
    const world = (c) => {
      const builds = new Map(Object.entries(c.asm.parts).map(([pid, q]) => [pid, K.regenerate(q.part, M)]));
      const commits = [];
      return { ctx: { prefix: 'Script: ', asm: async () => c.asm, builds: () => builds, manifold: () => M, commit: (l, fn) => { commits.push(l); return fn(); } }, builds, commits };
    };
    const c = FX.crankAssembly(), w = world(c);
    const list = await tool.assembly_joints.exec(w.ctx, {});
    ok(list.total === 1 && list.joints[0].name === 'Crank pivot' && list.joints[0].values[0].key === 'angle' && list.joints[0].values[0].min === -90 && list.joints[0].values[0].max === 90, 'assembly_joints: the joint, its value and its limits');
    const free = A.toJSON(c.asm);
    const args = { joint: 'Crank pivot', from: 0, to: 90, duration: 3, steps: 30, law: 'ease', follow: { part: c.crank.id, point: [60, 0, 5] } };
    const got = await tool.assembly_motion_study.exec(w.ctx, args);
    const card = MO.motionStudy(c.asm, w.builds, M, { joint: c.joint.id, key: 'angle', from: 0, to: 90, duration: 3, steps: 30, law: 'ease', stop: false, tracks: [{ inst: c.crank.id, at: [60, 0, 5], name: 'Crank 1' }], clearance: { search: 50 } });
    ok(got.rows.length === 31 && got.rowsTotal === 31 && near(got.rows[17].speed, card.rows[17].tracks[0].speed, 1e-5) && near(got.summary.peak.travel, card.summary.peaks[0].travel, 1e-5) && got.summary.firstClash === null && card.summary.firstClash === null, 'assembly_motion_study: the rows and peaks are the card\'s');
    ok(A.toJSON(c.asm) === free && !w.commits.length, 'a study changes nothing in the assembly and makes no undo step');
    const page2 = await tool.assembly_motion_study.exec(w.ctx, { ...args, offset: 28, limit: 2 });
    ok(page2.rows.length === 2 && page2.rows[0].k === 28 && page2.nextOffset === 30, 'offset and limit page through the rows');
    const big = await tool.assembly_motion_study.exec(w.ctx, { ...args, steps: 400 });
    ok(big.rows.length === T.ROW_LIMIT && big.rowsTotal === 401 && JSON.stringify(big).length < 64 * 1024, 'the longest study stays under one reply\'s size', JSON.stringify(big).length);
    const b = FX.crankAssembly([-42, -42, 5]), wb = world(b);
    const hit = await tool.assembly_motion_study.exec(wb.ctx, { joint: b.joint.id, from: 0, to: 90, duration: 2, steps: 45 });
    ok(hit.summary.firstClash && hit.summary.firstClash.time > 0 && hit.summary.firstClash.parts.includes('Block<1>') && hit.summary.text.includes('First clash at ' + hit.summary.firstClash.time + ' s'), 'a part in the path: the summary names the first clash time', hit.summary.text);
    const past = await tool.assembly_joint_set.exec(w.ctx, { joint: 'Crank pivot', value: 120 }).then(() => '', (e) => e.message);
    ok(/past the limit/.test(past) && /-90° to 90°/.test(past) && c.joint.angle === 0, 'a value past the limit is refused in words', past);
    const none = await tool.assembly_joint_set.exec(w.ctx, { joint: 'Elbow', value: 1 }).then(() => '', (e) => e.message);
    ok(/There is no joint "Elbow"/.test(none), 'a missing joint is refused in words', none);
    const prev = await tool.assembly_joint_set.preview(w.ctx, { joint: c.joint.id, value: 30 });
    ok(prev.value === 30 && c.joint.angle === 0 && !w.commits.length, 'preview changes nothing');
    const h = new P.History();
    w.ctx.commit = (l, fn) => { h.push(c.asm, l); return fn(); };
    const d0 = h.undoStack.length;
    await tool.assembly_joint_set.exec(w.ctx, { joint: c.joint.id, value: 30 });
    await tool.assembly_joint_set.exec(w.ctx, { joint: c.joint.id, value: 60 });
    c.asm.name = 'Renamed';   // a second chunk, changed only by the newest step
    ok(c.joint.angle === 60, 'assembly_joint_set sets the value');
    h.push(c.asm, 'x'); c.asm.seq += 5; h.settle(c.asm);
    h.squash(c.asm, h.undoStack.length - d0, 'Python script');
    ok(h.undoStack.length === d0 + 1, 'the run\'s steps are one');
    const seq = c.asm.seq;
    h.undo(c.asm);
    ok(c.asm.joints[0].angle === 0 && c.asm.seq === seq - 5, 'one undo takes the whole run back', JSON.stringify([c.asm.joints[0].angle, c.asm.seq]));
    h.redo(c.asm);
    ok(c.asm.joints[0].angle === 60 && c.asm.seq === seq, 'redo puts the run back');
  }
  section('MW.1383 an episode from a script: the tools');
  {
    const [T, FX, R] = await Promise.all([import(DEV + 'motion-tools.js'), import(path.join(HERE, 'fixtures-mw67.mjs')), import(DEV + 'asm-robot.js')]);
    const tool = Object.fromEntries(T.MOTION_TOOL_DEFS.map((d) => [d.name, d]));
    const world = (c) => {
      const builds = new Map(Object.entries(c.asm.parts).map(([pid, q]) => [pid, K.regenerate(q.part, M)]));
      return { builds, ctx: { asm: async () => c.asm, builds: () => builds, manifold: () => M, commit: () => { throw new Error('an episode must not change the model'); } } };
    };
    const run = (w, name, a = {}) => tool['assembly_episode_' + name].exec(w.ctx, a);
    const why = (p) => p.then(() => '', (e) => e.message);

    const one = FX.barChain([60]);
    one.asm.joints[0].limits = { min: -90, max: 90 };
    const w = world(one), before = A.toJSON(one.asm);
    ok(['reset', 'step', 'observe'].every((n) => tool['assembly_episode_' + n]?.group === 'read'), 'three tools, group read');
    ok(/no episode yet/.test(await why(run(w, 'step'))) && /no episode yet/.test(await why(run(w, 'observe'))), 'a step before a reset is refused in words');
    const r0 = await run(w, 'reset', { dt: 0.001 });
    ok(r0.joints.Shoulder === 0 && r0.speeds.Shoulder === 0 && r0.efforts[0].effort === 'N·m' && r0.efforts[0].value === 'deg', 'reset: the joint where it stands, degrees and N·m');
    const matches = async (angle, label) => {
      const copy = JSON.parse(before); copy.joints[0].angle = angle;
      const at = A.placeAll(copy, w.builds).world.get(one.parts[1].id);
      const got = (await run(w, 'reset', { joints: { Shoulder: angle } })).parts.Upper;
      const gotName = got || Object.values((await run(w, 'observe')).parts)[1];
      const err = Math.max(...[0, 1, 2].map((r) => Math.abs(gotName.position[r] - at[12 + r])), ...[0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => Math.abs(gotName.rotation[r * 3 + c] - at[c * 4 + r]))));
      ok(err < 1e-5, label + ': the part\'s position and rotation are those the assembly places it at (off ' + err.toExponential(1) + ')');
    };
    await matches(30, 'at 30°');
    await matches(-75, 'at -75°');
    // gravity's moment at level, from the arm's own mass and center
    const model = R.robotModel(one.asm, w.builds), link = [...model.robot.links.values()].find((l) => l.mass && l.inst === one.parts[1].id);
    const com = model.robot.fk([0]).get(link.name), c = [0, 1, 2].map((i) => com.p[i] + com.R[i * 3] * link.com[0] + com.R[i * 3 + 1] * link.com[1] + com.R[i * 3 + 2] * link.com[2]);
    const pivot = model.robot.fk([0]).get(model.robot.joints[0].parent), o = model.robot.joints[0].origin.p, ox = pivot.R[0] * o[0] + pivot.R[1] * o[1] + pivot.R[2] * o[2] + pivot.p[0];
    const hold = link.mass * 9.81 * (c[0] - ox);
    await run(w, 'reset', { dt: 0.001 });
    const held = await run(w, 'step', { efforts: { Shoulder: hold }, steps: 1000 });
    ok(Math.abs(held.joints.Shoulder) < 0.01 && held.time === 1, 'm·g·d = ' + hold.toExponential(4) + ' N·m holds it level for 1 s (moved ' + held.joints.Shoulder + '°)');
    await run(w, 'reset');
    const up = await run(w, 'step', { efforts: { Shoulder: 2 * Math.abs(hold) }, steps: 10 });
    ok(up.joints.Shoulder > 0 && up.speeds.Shoulder > 0, 'a positive effort raises the value');
    await run(w, 'reset');
    const hard = await run(w, 'step', { efforts: { Shoulder: 100 * Math.abs(hold) }, steps: 2000 });
    ok(hard.joints.Shoulder <= 90 && hard.ok, 'held inside the limits');
    await run(w, 'reset');
    let top = null;
    for (let i = 0; i < 200 && !top; i++) { const s = await run(w, 'step', { efforts: { Shoulder: 20 * Math.abs(hold) }, steps: 5 }); if (s.limited.length) top = s; }
    ok(top && top.joints.Shoulder === 90 && top.speeds.Shoulder === 0 && top.limited.join() === 'Shoulder', 'at the limit: 90°, speed 0, named');
    const a1 = await run(w, 'reset', { noise: 5, seed: 3 }), s1 = await run(w, 'step', { efforts: { Shoulder: hold }, steps: 200 });
    const a2 = await run(w, 'reset', { noise: 5, seed: 3 }), s2 = await run(w, 'step', { efforts: { Shoulder: hold }, steps: 200 }), a3 = await run(w, 'reset', { noise: 5, seed: 4 });
    ok(JSON.stringify([a1, s1]) === JSON.stringify([a2, s2]) && a3.joints.Shoulder !== a1.joints.Shoulder && Math.abs(a1.joints.Shoulder) <= 5, 'the same seed gives the same numbers, another seed another start (' + a1.joints.Shoulder + '°, ' + a3.joints.Shoulder + '°)');
    ok(/past the limit/.test(await why(run(w, 'reset', { joints: { Shoulder: 120 } }))) && /no episode yet/.test(await why(run(w, 'observe'))), 'a start past the limit is refused, and leaves no episode');
    ok(/no moving joint "Knee"/.test(await why(run(w, 'reset', { joints: { Knee: 1 } }))), 'an unknown joint is refused in words');
    ok(A.toJSON(one.asm) === before, 'the assembly is not changed');

    const rev = world(FX.barChain([60], { reversed: true }));
    const rr = await run(rev, 'reset'), ru = await run(rev, 'step', { efforts: { Shoulder: 1 }, steps: 20 });
    ok(rr.joints.Shoulder === 0 && ru.joints.Shoulder > 0, 'a joint picked from the moving part to the fixed one: the same sense');

    const two = FX.barChain([60, 50]), w2 = world(two);
    two.asm.joints[1].angle = 20;
    const t0 = await run(w2, 'reset'), tn = await run(w2, 'step', { efforts: { Elbow: 0.001 }, steps: 500 });
    ok(t0.joints.Elbow === 20 && Object.keys(t0.parts).length === 3 && tn.ok && tn.time === 1 && Math.abs(tn.energy.total - t0.energy.total) < 1, 'a two-bar arm starts from the values it has and steps');

    const loop = world(FX.barChain([30, 70, 50], { close: true }));
    ok(/close a loop.*not built yet for closed loops/.test(await why(run(loop, 'reset'))), 'a four-bar (closed loop) is refused in words');
    const bare = world(FX.barChain([60], { density: null }));
    const no = await why(run(bare, 'reset'));
    ok(/has no mass/.test(no) && /"(Base|Upper)"/.test(no) && /Material/.test(no), 'a part without a mass is refused by name, with where a material is set: ' + no);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const VERBOSE = process.argv.includes('--verbose');
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok  ' + m); } else { fail++; console.log('  FAIL ' + m); } };
  const H = await import(path.join(REPO, 'tools/cli/headless/part.mjs'));
  const M = (await H.partModules()).man;
  await runMotionTests({ ok, section: (m) => { if (VERBOSE) console.log(m); }, M });
  console.log(`motion: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}

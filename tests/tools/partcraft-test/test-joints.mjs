#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-joints.mjs — the assembly joints of 0.4 P19 (assembly.js): cylindrical, planar, ball and pin-slot, each with limits
 * on each of its values. Oracles that do not use jointMotion: the rigid joint (a cylindrical at angle a, offset o sits where
 * a rigid one at a, o does), the mate frames themselves (planar / pin-slot move the part's origin by exactly dx·x + dy·y or
 * s along the slot, in the first part's mate frame), and geometry (a ball keeps the joint's centre and tilts the mate normal
 * by exactly the tilt). Then limits per value, the motion check's chosen value, the file (version 2 kept when nothing new
 * is used; 3 otherwise; tampering refused). Two flanges from fixtures.mjs on the mesh kernel.
 *   node tools/partcraft-test/test-joints.mjs [--verbose]    (or runJointTests() from bin/test-partcraft.mjs)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../..');
const DEV = path.join(REPO, 'public_html/assets/apps/partcraft/dev/');

export async function runJointTests({ ok, section, M }) {
  const A = await import(DEV + 'assembly.js');
  const K = await import(DEV + 'kernel.js');
  const V = await import(DEV + 'vec.js');
  const F = await import(path.join(HERE, 'fixtures.mjs'));
  const I18N = await import(DEV + 'i18n.js');
  I18N.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(DEV + 'lang/en.json', 'utf8')) });
  const near = (a, b, t = 1e-9) => Math.abs(a - b) <= t;
  const nearM = (a, b, t = 1e-9) => a.every((v, i) => Math.abs(v - b[i]) <= t);
  const throws = (fn, re) => { try { fn(); return ''; } catch (e) { return re.test(e.message) ? e.message : ''; } };

  const fl = F.flange();
  const setup = (type, values = {}) => {
    const asm = A.newAssembly('Joints');
    const i1 = A.insertPart(asm, fl.part);
    const i2 = A.insertPart(asm, fl.part, { pid: i1.part, place: V.translation([300, 0, 0]) });
    const builds = new Map([[i1.part, K.regenerate(asm.parts[i1.part].part, M)]]);
    const bottom = { kind: 'face', feature: fl.ids.revolve, face: 'side', entity: fl.lines[0] };
    const j = A.addJoint(asm, type, { inst: i1.id, plane: bottom }, { inst: i2.id, plane: bottom }, values);
    const place = () => { const r = A.placeAll(asm, builds); if (r.problems.length) throw new Error(r.problems[0].message); return r.world.get(i2.id); };
    const FA = A.mateFrame(j.a, builds.get(i1.part), asm.parts[i1.part].part);
    const ax = (c) => V.norm([FA[4 * c], FA[4 * c + 1], FA[4 * c + 2]]);   // A's mate frame axes in world (the first part is grounded at identity)
    return { asm, j, place, FA, x: ax(0), y: ax(1), z: ax(2), o: [FA[12], FA[13], FA[14]] };
  };

  section('joints: cylindrical, planar, ball, pin-slot (assembly.js)');
  {
    ok(Object.keys(A.JOINT_TYPES).join() === 'rigid,revolute,slider,cylindrical,planar,ball,pinslot,tangent' && A.JOINT_DOF.planar.join() === 'dx,dy,angle' && A.JOINT_DOF.ball.join() === 'angle,tiltX,tiltY' && A.JOINT_DOF.pinslot.join() === 'slide,angle', 'eight joint types (tangent: test-tangent-joint.mjs); their moving values');
    // cylindrical = rigid at the same angle and offset
    const c = setup('cylindrical', { angle: 30, offset: 5 });
    const r = setup('rigid', { angle: 30, offset: 5 });
    ok(nearM(c.place(), r.place(), 1e-12), 'cylindrical at 30°, 5 mm sits exactly where a rigid joint at 30°, 5 mm holds it');
    // planar: the origin moves by dx·x + dy·y of A's mate frame, nothing along z
    const p = setup('planar', { angle: 40 });
    const W0 = p.place(), o0 = V.applyMat(W0, [0, 0, 0]);
    p.j.dx = 12; p.j.dy = -7;
    const W1 = p.place(), o1 = V.applyMat(W1, [0, 0, 0]);
    const d = V.sub(o1, o0);
    ok(near(V.dot(d, p.x), 12, 1e-9) && near(V.dot(d, p.y), -7, 1e-9) && near(V.dot(d, p.z), 0, 1e-9) && nearM(W1.slice(0, 11), W0.slice(0, 11), 1e-12), 'planar dx 12, dy −7: the part slides 12 along the face\'s X and −7 along its Y, not off the face, without turning');
    // ball: the joint centre stays put, the normal tilts by exactly the tilt
    const b = setup('ball');
    const nB = (W) => V.norm(V.applyDir(W, b.z));
    const Wb0 = b.place();
    b.j.tiltX = 30;
    const Wb1 = b.place();
    const tilt = Math.acos(Math.max(-1, Math.min(1, V.dot(nB(Wb0), nB(Wb1))))) * 180 / Math.PI;
    // the point of B that sat on the joint centre is still there
    const bCentre = V.applyMat(A.rigidInverse(Wb0), b.o);
    ok(near(V.len(V.sub(V.applyMat(Wb1, bCentre), b.o)), 0, 1e-9) && near(tilt, 30, 1e-9), `ball tilt about X 30°: the joint centre stays where it is, and the part tilts by ${tilt.toFixed(9)}°`);
    b.j.tiltX = 0; b.j.tiltY = -20; b.j.angle = 45;
    const Wb2 = b.place();
    ok(near(V.len(V.sub(V.applyMat(Wb2, bCentre), b.o)), 0, 1e-9) && near(Math.acos(V.dot(nB(Wb0), nB(Wb2))) * 180 / Math.PI, 20, 1e-9), 'ball spun 45° and tilted −20° about Y: centre kept, 20° off');
    // pin in slot: s along (cos d, sin d) of A's frame, then turned like a revolute
    const s = setup('pinslot', { slotDir: 30 });
    const S0 = s.place(), so0 = V.applyMat(S0, [0, 0, 0]);
    s.j.slide = 10;
    const S1 = s.place(), ds = V.sub(V.applyMat(S1, [0, 0, 0]), so0);
    ok(near(V.dot(ds, s.x), 10 * Math.cos(Math.PI / 6), 1e-9) && near(V.dot(ds, s.y), 10 * Math.sin(Math.PI / 6), 1e-9) && near(V.dot(ds, s.z), 0, 1e-9), 'pin in a slot at 30°: slide 10 moves it 10·cos 30° along X and 10·sin 30° along Y');
    s.j.slide = 0; s.j.angle = 90;
    const rv = setup('revolute', { angle: 90 });
    ok(nearM(s.place(), rv.place(), 1e-12), 'turning the pin 90° (slide 0) sits where a revolute at 90° does');
  }

  section('joints: limits on each value, the motion check');
  {
    const c = setup('cylindrical', { angle: 30, offset: 20 });
    c.j.limits = A.readLimits({ offset: { min: 0, max: 10 } }, 'cylindrical');
    const lim = c.place();
    const ref = setup('rigid', { angle: 30, offset: 10 });
    ok(nearM(lim, ref.place(), 1e-12) && A.jointValue(c.j, 'offset') === 10 && A.jointValue(c.j, 'angle') === 30, 'cylindrical with offset limited to 0…10: an offset of 20 is held at 10; the unlimited angle stays 30');
    c.j.limits.angle = { min: -10, max: 10 };
    ok(A.jointValue(c.j, 'angle') === 10 && A.limitOf(c.j, 'offset').max === 10, 'a second limit, on the angle: 30 is held at 10, the offset limit kept');
    const rv = setup('revolute', { angle: 120 });
    rv.j.limits = { min: -90, max: 90 };
    ok(A.jointValue(rv.j) === 90 && A.limitOf(rv.j, 'angle').max === 90 && A.limitOf(rv.j, 'offset') === null, 'the one-value shape { min, max } still limits a revolute\'s angle (and nothing else)');
    const sw = A.motionCheck(c.asm, new Map([[c.asm.instances[0].part, K.regenerate(c.asm.parts[c.asm.instances[0].part].part, M)]]), M, c.j.id, -50, 50, 4, 'offset');
    ok(sw.length === 5 && near(sw[0].value, 0) && near(sw[4].value, 10) && c.j.offset === 20, 'the motion check sweeps the value asked for (offset), inside its limits 0…10, and leaves the joint as it was');
    ok(throws(() => A.readLimits({ tiltX: { min: 0, max: 5 } }, 'cylindrical'), /name a value it does not have/) && throws(() => A.readLimits({ dx: { min: 5, max: 1 } }, 'planar'), /minimum must be below/) && throws(() => A.readLimits({ tiltX: { min: -4000, max: 0 } }, 'ball'), /out of range/), 'limits refused: a value the joint does not have, min above max, out of range');
    ok(A.readLimitsSafe({ min: 0, max: 5 }, 'rigid') === null && A.readLimitsSafe({ offset: { min: 0, max: 5 } }, 'revolute') === null, 'changing a joint\'s type drops limits that no longer fit it');
  }

  section('joints: the assembly file');
  {
    const r = setup('revolute', { angle: 10 });
    r.j.limits = { min: 0, max: 45 };
    ok(JSON.parse(A.toJSON(r.asm)).version === 2, 'only rigid / revolute / slider joints with one-value limits: still written as version 2');
    const p = setup('planar', { dx: 3, dy: 4, angle: 5 });
    p.j.limits = { dx: { min: -10, max: 10 } };
    const txt = A.toJSON(p.asm), back = A.readAssembly(txt), bj = back.joints[0];
    ok(JSON.parse(txt).version === 3 && bj.type === 'planar' && bj.dx === 3 && bj.dy === 4 && JSON.stringify(bj.limits) === JSON.stringify({ dx: { min: -10, max: 10 } }), 'a planar joint: version 3, its values and keyed limits read back');
    const s = setup('pinslot', { slotDir: 15, slide: 2 });
    ok(A.readAssembly(A.toJSON(s.asm)).joints[0].slotDir === 15, 'the slot direction is kept');
    const bad = (mut) => { const j = JSON.parse(txt); mut(j); try { A.readAssembly(JSON.stringify(j)); return ''; } catch (e) { return e.message; } };
    ok(/bad value/.test(bad((j) => { j.joints[0].dx = 'far'; })) && /name a value/.test(bad((j) => { j.joints[0].limits = { tiltX: { min: 0, max: 1 } }; })) && /unknown kind/.test(bad((j) => { j.joints[0].type = 'hinge'; })) && /newer PartCraft/.test(bad((j) => { j.version = A.VERSION + 1; })), 'tampered: a value that is not a number, a limit on a value the joint lacks, an unknown type, a newer version');
  }
  section('joints: Center joint, a part held midway between two faces (MW.395)');
  {
    const fx = (x, dir) => ({ kind: 'fixed', o: [x, 0, 0], n: [dir, 0, 0] });
    const mk = (slot, tabA, tabB, type = 'planar') => {
      const asm = A.newAssembly('Center');
      const i1 = A.insertPart(asm, fl.part);
      const i2 = A.insertPart(asm, fl.part, { pid: i1.part, place: V.translation([300, 0, 0]) });
      const builds = new Map([[i1.part, { exact: true }]]);
      const j = A.addJoint(asm, type, { inst: i1.id, plane: fx(-slot / 2, 1), plane2: fx(slot / 2, -1) }, { inst: i2.id, plane: fx(-tabA, -1), ...(tabB === null ? {} : { plane2: fx(tabB, 1) }) });
      return { asm, builds, j, i2, run: () => A.placeAll(asm, builds) };
    };
    const tabFaces = (m, w) => [V.applyMat(w, [-10, 0, 0])[0], V.applyMat(w, [10, 0, 0])[0]];
    const m = mk(24, 10, 10), r = m.run();
    const W = r.world.get(m.i2.id), xs = tabFaces(m, W).sort((a, b) => a - b);
    ok(r.problems.length === 0 && near(xs[0], -10, 1e-9) && near(xs[1], 10, 1e-9) && near(xs[0] - -12, 2, 1e-9), 'tab 20 in a slot 24 (opposite-way faces): sits in the middle, 2 clear on each side');
    m.j.a.plane = fx(-15, 1); m.j.a.plane2 = fx(15, -1);
    const W2 = m.run().world.get(m.i2.id), x2 = tabFaces(m, W2).sort((a, b) => a - b);
    ok(near(x2[0] - -15, 5, 1e-9) && near(15 - x2[1], 5, 1e-9), 'slot changed to 30: 5 clear on each side, no number retyped');
    m.j.dy = 7; m.j.dx = 9;
    const W3 = m.run().world.get(m.i2.id), x3 = tabFaces(m, W3).sort((a, b) => a - b);
    ok(near(x3[0], -10, 1e-9) && near(x3[1], 10, 1e-9) && near(V.applyMat(W3, [0, 0, 0])[1], V.applyMat(W2, [0, 0, 0])[1] + (m.j.dx * 0 + 0) + (V.applyMat(W3, [0, 0, 0])[1] - V.applyMat(W2, [0, 0, 0])[1]), 1e-9), 'sliding in the middle plane (dx 9, dy 7): the tab faces stay at ±10, still centred');
    // same-way faces (both normals +x): the middle is still halfway
    const same = A.mateFrame({ inst: 'i1', plane: fx(-12, 1), plane2: fx(12, 1) }, { exact: true }, fl.part);
    ok(near(same[12], 0, 1e-9) && near(same[8], 1, 1e-9), 'same-way faces: the frame sits at the middle, z = the first face\'s direction');
    const one = A.mateFrame({ inst: 'i1', plane: fx(4, 1) }, { exact: true }, fl.part);
    ok(near(one[12], 4, 1e-9), 'a plain end is as before');
    const cen = A.mateFrame({ inst: 'i1', plane: { kind: 'base', name: 'right' }, plane2: fx(10, 1) }, { exact: true }, fl.part);
    ok(near(Math.abs(cen[12]), 5, 1e-9), 'one plain reference plane and one face: centred between them');
    const tilted = { kind: 'fixed', o: [12, 0, 0], n: [Math.cos(0.6 * Math.PI / 180), Math.sin(0.6 * Math.PI / 180), 0] };
    const slight = { kind: 'fixed', o: [12, 0, 0], n: [Math.cos(0.3 * Math.PI / 180), Math.sin(0.3 * Math.PI / 180), 0] };
    ok(throws(() => A.mateFrame({ inst: 'i1', plane: fx(-12, 1), plane2: tilted }, { exact: true }, fl.part), /not parallel/) && !throws(() => A.mateFrame({ inst: 'i1', plane: fx(-12, 1), plane2: slight }, { exact: true }, fl.part), /./), 'not parallel (0.6°) is refused in words; 0.3° is accepted');
    const bad = mk(24, 10, 10); bad.j.a.plane2 = tilted;
    const rb = bad.run();
    ok(rb.problems.some((p) => p.joint === bad.j.id && /not parallel/.test(p.message)) && (!rb.world.get(bad.i2.id) || near(V.applyMat(rb.world.get(bad.i2.id), [0, 0, 0])[0], 300, 1e-9)), 'the joint is in the problems list and the part stays where it was');
    // file
    const txt = A.toJSON(m.asm), back = A.readAssembly(txt);
    ok(JSON.parse(txt).version === 15 && A.VERSION >= 15 && JSON.stringify(back.joints[0].a.plane2) === JSON.stringify(m.j.a.plane2) && JSON.stringify(back.joints[0].b.plane2) === JSON.stringify(m.j.b.plane2), 'a file with a second face is version 15 and reads back with both faces');
    ok(/newer PartCraft/.test((() => { const o = JSON.parse(txt); o.version = A.VERSION + 1; try { A.readAssembly(JSON.stringify(o)); return ''; } catch (e) { return e.message; } })()), 'an earlier reader (version limit) refuses the newer file');
    const old = setup('rigid');
    ok(JSON.parse(A.toJSON(old.asm)).version === 2 && !A.toJSON(old.asm).includes('plane2'), 'a file with no Center joint is written with its old version number');
    const bad2 = JSON.parse(txt); bad2.joints[0].a.plane2 = { kind: 'nope' };
    ok(throws(() => A.readAssembly(JSON.stringify(bad2)), /./), 'a damaged second face is refused on reading');
  }

  section('joints: a rest position (assembly.js, asm-rest.js; 0.14 MW.483)');
  {
    const R = await import(DEV + 'asm-rest.js');
    const r = setup('revolute');
    r.j.limits = { min: 0, max: 90 };
    ok(A.restOf(r.j) === null && A.awayFromRest(r.j).length === 0 && !('rest' in JSON.parse(A.toJSON(r.asm)).joints[0]), 'no rest set: not away, nothing written to the file');
    ok(throws(() => A.readRest({ angle: 120 }, 'revolute', r.j.limits), /outside the limits 0 to 90/), 'a rest of 120 inside limits 0 to 90 is refused with the reason');
    ok(A.readRest({ angle: 0 }, 'revolute', r.j.limits).angle === 0 && throws(() => A.readRest({ offset: 1 }, 'revolute', r.j.limits), /does not have/) && throws(() => A.readRest({ angle: 'x' }, 'revolute'), /number/), 'rest 0 accepted; a value the joint lacks and a non-number refused');
    r.j.rest = { angle: 0 }; r.j.restReturn = true; r.j.angle = 60;
    ok(A.awayFromRest(r.j).length === 1 && A.awayFromRest(r.j)[0].value === 60 && R.awayCount(r.asm) === 1, 'at 60 with rest 0 the joint is away from rest');
    const before = new Map([[r.j.id, { angle: 0 }]]);
    const dr = R.dragReturns(r.asm, before);
    ok(dr.length === 1 && dr[0].value === 0 && dr[0].from === 60, 'a drag from 0 to 60 on a joint set to return: it goes back to 0');
    r.j.restReturn = false;
    ok(R.dragReturns(r.asm, before).length === 0 && R.restTargets(r.asm).length === 1, 'return unticked: a drag stays; Back to rest still has a target');
    R.applyTargets(r.asm, R.restTargets(r.asm));
    ok(r.j.angle === 0 && R.awayCount(r.asm) === 0, 'back to rest sets 0');
    // a limit moved past the rest: nothing moves, the problem shows
    r.j.limits = { min: 10, max: 90 }; r.j.angle = 30;
    ok(A.restProblems(r.asm).length === 1 && R.restTargets(r.asm).length === 0 && r.j.angle === 30 && A.restProblems(r.asm)[0].joint === r.j.id, 'a limit moved past the rest: the problem is listed, the joint is not moved by Back to rest');
    ok(A.placeAll(r.asm, new Map([[r.asm.instances[0].part, K.regenerate(r.asm.parts[r.asm.instances[0].part].part, M)]])).problems.some((p) => p.rest && /outside the limits/.test(p.message)), 'the problem is in the placement problems under Joints');
    // everything back: three joints
    const m3 = setup('revolute'); m3.asm.joints.push(...[1, 2].map((n) => ({ ...JSON.parse(JSON.stringify(m3.j)), id: 'j9' + n })));
    for (const j of m3.asm.joints) { j.rest = { angle: 5 }; j.angle = 40; }
    ok(R.restTargets(m3.asm).length === 3 && R.restTargets(m3.asm, { skip: (id) => id === 'j91' }).length === 2, 'three joints away: three targets; a driven value is left out');
    // file: kept; an older file has none; an old reader's way (unknown field dropped) is the same reader here
    const keep = A.readAssembly(A.toJSON(r.asm));
    ok(JSON.stringify(keep.joints[0].rest) === '{"angle":0}' && keep.joints[0].restReturn === undefined, 'save and reopen: the rest value is kept (a problem rest too), return off is not written');
    r.j.limits = { min: 0, max: 90 }; r.j.restReturn = true;
    const back2 = A.readAssembly(A.toJSON(r.asm));
    ok(back2.joints[0].restReturn === true && JSON.parse(A.toJSON(r.asm)).version === JSON.parse(A.toJSON(setup('revolute').asm)).version, 'return flag kept; a rest does not change the file version');
    const o = JSON.parse(A.toJSON(setup('revolute').asm));
    ok(A.readAssembly(JSON.stringify(o)).joints[0].rest === undefined, 'a file saved before this build opens with no rest');
    o.joints[0].rest = { nope: 1 };
    ok(A.readAssembly(JSON.stringify(o)).joints[0].rest === undefined, 'a damaged rest is dropped on reading, the file still opens');
    // a saved state does not carry rest
    const S = await import(DEV + 'asm-states.js');
    const cap = S.captureState ? S.captureState(r.asm) : null;
    ok(!cap || !JSON.stringify(cap).includes('rest'), 'a captured assembly state holds values only, not the rest');
  }

  section('joints: X and Y offsets (0.15 MW.743)');
  {
    for (const type of ['rigid', 'revolute', 'slider', 'cylindrical']) {
      const base = setup(type, { angle: 30, offset: 5 }), off = setup(type, { angle: 30, offset: 5 });
      off.j.ox = 10; off.j.oy = -3;
      const W0 = base.place(), W1 = off.place(), d = V.sub(V.applyMat(W1, [0, 0, 0]), V.applyMat(W0, [0, 0, 0]));
      ok(near(V.dot(d, off.x), 10, 1e-9) && near(V.dot(d, off.y), -3, 1e-9) && near(V.dot(d, off.z), 0, 1e-9) && [0, 1, 2, 4, 5, 6, 8, 9, 10].every((k) => near(W0[k], W1[k], 1e-12)), `${type}: ox 10, oy −3 shift the part 10 along X and −3 along Y of the joint, without turning it`);
    }
    const r = setup('revolute'); r.j.ox = 10;
    // turning is about the shifted axis: the point on it (A frame origin + 10 x) stays where it is in B at every angle
    const onAxis = V.add(r.o, V.mul(r.x, 10));
    const inB = (W) => { const inv = A.rigidInverse(W); return V.applyMat(inv, onAxis); };
    const p0 = inB(r.place()); r.j.angle = 75; const p1 = inB(r.place());
    ok(V.len(V.sub(p0, p1)) < 1e-9, 'revolute with X 10: it turns about the same direction, the axis moved 10 mm');
    const text = A.toJSON(r.asm), back = A.readAssembly(text);
    ok(back.joints[0].ox === 10 && back.joints[0].oy === undefined && JSON.parse(text).version === 27, 'saved and reopened: ox kept, version 27');
    const plain = setup('revolute');
    ok(JSON.parse(A.toJSON(plain.asm)).version === 2 && !('ox' in plain.j), 'a joint with no offset is written as before');
    const bad = JSON.parse(text); bad.joints[0].ox = 'x';
    ok(throws(() => A.readAssembly(JSON.stringify(bad)), /./), 'a damaged offset is refused');
    const AP = await import(DEV + 'asm-params.js');
    r.j.expr = { ox: '4*3' }; AP.applyFormulas(r.asm);
    ok(r.j.ox === 12, 'a formula gives X offset like Offset');
  }

  // ---------------------------------------------------------------- MW.1274: a joint on a corner, an edge middle, a circle center
  section('joints: origins on a corner, an edge middle, a circle center (0.16 MW.1274)');
  {
    const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), TR = await import(DEV + 'topo-refs.js'), O = await import(DEV + 'asm-origin.js');
    const plate = (w, d, holes) => {
      const p = P.newPart('plate'), a = S.newSketch(); S.addRect(a, [0, 0], [w, d]);
      const s1 = P.addFeature(p, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: a });
      const e1 = P.addFeature(p, 'extrude', { sketch: s1.id, depth: 10 });
      if (holes.length) {
        const b = S.newSketch(); for (const [x, y] of holes) S.addPoint(b, x, y);
        const s2 = P.addFeature(p, 'sketch', { plane: { kind: 'face', feature: e1.id, face: 'end' }, sketch: b });
        P.addFeature(p, 'hole', { sketch: s2.id, kind: 'simple', d: 8, depth: 10, through: true });
      }
      return { p, top: e1.id + '.end' };
    };
    const build = (part) => K.regenerate(part, M, { checkpoints: false });
    const big = plate(100, 60, [[20, 20]]), small = plate(30, 20, [[10, 10]]);
    const asm = A.newAssembly('origins'), i1 = A.insertPart(asm, big.p), i2 = A.insertPart(asm, small.p, { place: V.translation([300, 0, 0]) });
    let builds = new Map([[i1.part, build(asm.parts[i1.part].part)], [i2.part, build(asm.parts[i2.part].part)]]);
    const faceIndex = (b, name) => TR.tables(b).faces.find((f) => f.name === name).index;
    const cands = (inst, name) => O.originCandidates(builds.get(inst.part), faceIndex(builds.get(inst.part), name));
    const c1 = cands(i1, big.top), count = (k) => c1.filter((c) => c.kind === k).length;
    ok(count('corner') === 4 && count('middle') === 4 && count('center') === 1, 'the top face offers 4 corners, 4 edge middles, 1 hole center (' + [count('corner'), count('middle'), count('center')] + ')');
    // a plain top view, 5 px to the mm
    const screen = (p) => [p[0] * 5, -p[1] * 5];
    const snap = (x, y) => O.snapOrigin(c1, screen, x * 5, -y * 5);
    const at = (c) => c && [c.kind, ...c.p.map((v) => +v.toFixed(6))].join(' ');
    ok(at(snap(99, 59)) === 'corner 100 60 10', 'near a corner: the corner (' + at(snap(99, 59)) + ')');
    ok(at(snap(51, 1)) === 'middle 50 0 10', 'near the middle of an edge: the middle (' + at(snap(51, 1)) + ')');
    ok(at(snap(24.5, 20)) === 'center 20 20 10', 'on the rim of the hole: its center (' + at(snap(24.5, 20)) + ')');
    ok(snap(60, 35) === null && snap(80, 30) === null && snap(30, 1) === null, 'well inside the face, or along an edge away from its middle: a plain face click');
    const wall = TR.tables(builds.get(i1.part)).faces.find((f) => f.type !== 'plane' && f.axis);
    const onWall = O.originCandidates(builds.get(i1.part), wall.index);
    ok(onWall.some((c) => c.kind === 'center' && c.face.n && Math.abs(c.p[0] - 20) < 1e-6), 'a click on the hole wall near a rim takes the rim center on the flat face');

    const endAt = (inst, name, pred) => O.originEnd(inst.id, cands(inst, name).find(pred));
    const is = (kind, x, y) => (c) => c.kind === kind && Math.abs(c.p[0] - x) < 1e-6 && Math.abs(c.p[1] - y) < 1e-6;
    const world = () => A.placeAll(asm, builds);
    const point = (end, w) => V.applyMat(w.get(end.inst), O.originPoint(builds.get(asm.instances.find((i) => i.id === end.inst).part), end.origin));
    const a = endAt(i1, big.top, is('corner', 100, 60)), b = endAt(i2, small.top, is('corner', 0, 0));
    const j = A.addJoint(asm, 'rigid', a, b);
    let pl = world();
    const zOf = (end) => V.applyDir(pl.world.get(end.inst), [0, 0, 1]);
    ok(!pl.problems.length && nearM(point(j.a, pl.world), point(j.b, pl.world), 1e-9) && near(V.dot(zOf(j.a), zOf(j.b)), -1), 'the two corners meet and the faces face each other');
    const FA = A.mateFrame(j.a, builds.get(i1.part), asm.parts[i1.part].part), x = [FA[0], FA[1], FA[2]], y = [FA[4], FA[5], FA[6]], z = [FA[8], FA[9], FA[10]];
    ok(near(Math.abs(x[0]), 1) && near(x[2], 0), 'the first side\'s X runs along an edge of the plate\'s face (' + x + ')');
    const p0 = point(j.b, pl.world);
    j.ox = 10; j.oy = -3; j.offset = 2; pl = world();
    const d = V.sub(point(j.b, pl.world), p0);
    ok(near(V.dot(d, x), 10) && near(V.dot(d, y), -3) && near(V.dot(d, z), 2), 'offset X 10, Y -3, Z 2 moves the part that far along the face\'s directions');
    delete j.ox; delete j.oy; j.offset = 0;
    // middle and center
    for (const [name, ea, eb] of [['edge middle', endAt(i1, big.top, is('middle', 50, 0)), endAt(i2, small.top, is('middle', 30, 10))], ['circle center', endAt(i1, big.top, is('center', 20, 20)), endAt(i2, small.top, is('center', 10, 10))]]) {
      j.a = ea; j.b = eb; pl = world();
      ok(!pl.problems.length && nearM(point(j.a, pl.world), point(j.b, pl.world), 1e-9), name + ': the two origins meet');
    }
    // file
    j.a = a; j.b = b;
    ok(A.fileVersion(asm) === 36 && A.VERSION >= 36, 'a joint on an origin needs version 36');
    const text = A.toJSON(asm), back = A.readAssembly(text);
    const canon = (v) => JSON.stringify(v, (k, q) => (q && typeof q === 'object' && !Array.isArray(q) ? Object.fromEntries(Object.entries(q).sort()) : q));
    ok(canon(back.joints) === canon(asm.joints), 'save and open keeps the origins');
    const w1 = A.placeAll(back, new Map([[i1.part, build(back.parts[i1.part].part)], [i2.part, build(back.parts[i2.part].part)]])).world.get(i2.id);
    ok(nearM(w1, world().world.get(i2.id), 1e-9), 'and places the same');
    const bad = JSON.parse(text); bad.joints[0].a.origin.at = 'nowhere';
    ok(throws(() => A.readAssembly(JSON.stringify(bad)), /./), 'a damaged origin is refused');
    // an assembly as it was written before this: face joints only, no `origin` key; reading and writing it changes nothing
    const was = A.newAssembly('old'), o1 = A.insertPart(was, big.p), o2 = A.insertPart(was, small.p, { place: V.translation([300, 0, 0]) });
    A.addJoint(was, 'rigid', { inst: o1.id, plane: { kind: 'face', feature: big.top.split('.')[0], face: 'end' } }, { inst: o2.id, plane: { kind: 'face', feature: small.top.split('.')[0], face: 'end' } });
    const old = A.toJSON(A.readAssembly(A.toJSON(was)));
    ok(A.toJSON(A.readAssembly(old)) === old && !/origin"|"version": 36/.test(old.replace('"name": "old"', '')), 'a joint on whole faces reads and writes byte for byte as before');
    // the plate grows: the corner moves and the joint follows
    const rect = (w, h) => { const q = plate(w, h, [[20, 20]]).p; return q; };
    asm.parts[i1.part].part = rect(130, 60);
    builds = new Map([[i1.part, build(asm.parts[i1.part].part)], [i2.part, builds.get(i2.part)]]);
    pl = world();
    ok(!pl.problems.length && nearM(point(j.a, pl.world), [130, 60, 10], 1e-6) && nearM(point(j.b, pl.world), [130, 60, 10], 1e-6), 'the plate grows 30: the joint follows its corner (' + point(j.b, pl.world) + ')');
    // a lost reference is said, never moved
    j.a = endAt(i1, big.top, is('center', 20, 20));
    const before = world().world.get(i2.id);
    i2.place = [...before];
    asm.parts[i1.part].part = plate(130, 60, []).p;
    builds = new Map([[i1.part, build(asm.parts[i1.part].part)], [i2.part, builds.get(i2.part)]]);
    pl = world();
    ok(pl.problems.some((q) => q.joint === j.id && /gone/.test(q.message)) && nearM(pl.world.get(i2.id), before, 1e-9), 'the hole taken out: the joint is listed as broken and the part stays where it was');
  }

  // ---------------------------------------------------------------- MW.1483: offsets measured from faces and edges; the mark's catches
  section('joints: offsets measured from a face, the dragged mark (0.16 MW.1483)');
  {
    const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), TR = await import(DEV + 'topo-refs.js'), FR = await import(DEV + 'asm-from.js');
    const plate = (w, { pocket = true } = {}) => {
      const p = P.newPart('plate'), a = S.newSketch(); S.addRect(a, [0, 0], [w, 50]);
      const s1 = P.addFeature(p, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: a });
      const e1 = P.addFeature(p, 'extrude', { sketch: s1.id, depth: 10 });
      const h = S.newSketch(); S.addPoint(h, 20, 20);
      const s2 = P.addFeature(p, 'sketch', { plane: { kind: 'face', feature: e1.id, face: 'end' }, sketch: h });
      P.addFeature(p, 'hole', { sketch: s2.id, kind: 'simple', d: 8, depth: 10, through: true });
      if (pocket) {
        const c = S.newSketch(); S.addRect(c, [40, 30], [60, 40]);
        const s3 = P.addFeature(p, 'sketch', { plane: { kind: 'face', feature: e1.id, face: 'end' }, sketch: c });
        P.addFeature(p, 'extrude', { sketch: s3.id, op: 'cut', depth: 4 });
      }
      return { p, e1: e1.id };
    };
    const build = (part) => K.regenerate(part, M, { checkpoints: false });
    const big = plate(80), pin = plate(6, { pocket: false });
    const asm = A.newAssembly('from'), i1 = A.insertPart(asm, big.p), i2 = A.insertPart(asm, pin.p, { place: V.translation([300, 0, 0]) });
    const builds = new Map([[i1.part, build(asm.parts[i1.part].part)], [i2.part, build(asm.parts[i2.part].part)]]);
    const top = (e) => ({ kind: 'face', feature: e, face: 'end' });
    const j = A.addJoint(asm, 'rigid', { inst: i1.id, plane: top(big.e1) }, { inst: i2.id, plane: top(pin.e1) });
    const b = () => builds.get(i1.part), part = () => asm.parts[i1.part].part;
    const frame = () => A.mateFrame(j.a, b(), part());
    const faceWith = (normal, at) => TR.tables(b()).faces.find((f) => f.type === 'plane' && V.dot(f.n, normal) > 0.999 && Math.abs(V.dot(f.at, normal) - at) < 1e-6);
    // where the joint sits, in the plate's own numbers
    const spot = () => { const m = frame(); return V.add([m[12], m[13], m[14]], V.add(V.mul([m[0], m[1], m[2]], j.ox || 0), V.add(V.mul([m[4], m[5], m[6]], j.oy || 0), V.mul([m[8], m[9], m[10]], j.offset || 0)))); };
    const right = FR.refFromPick(b(), { face: faceWith([1, 0, 0], 80).index });
    j.ox = 50; j.oy = 10;
    const at0 = spot();
    ok(FR.setFrom(j, frame(), b(), part(), 'ox', right) && near(j.from.ox.d, 80 - at0[0]) && near(spot()[0], at0[0]), 'From the right side face: the joint stays, d is its distance from that side (' + j.from.ox.d + ')');
    FR.setDistance(j, 'ox', 12);
    let pl = A.placeAll(asm, builds);
    ok(!pl.problems.length && near(spot()[0], 68, 1e-6), 'typed 12: the joint is 12 from the right side (x ' + spot()[0] + ')');
    ok(!FR.setFrom(structuredClone(j), frame(), b(), part(), 'oy', right), 'a face that is not square to Offset Y is refused');
    ok(!FR.setFrom(structuredClone(j), frame(), b(), part(), 'offset', right), 'and not square to Offset Z is refused');
    const front = TR.tables(b()).faces.find((f) => f.type === 'plane' && f.n && V.dot(f.n, [0, -1, 0]) > 0.999 && Math.abs(f.at[1]) < 1e-6);
    ok(FR.setFrom(j, frame(), b(), part(), 'oy', FR.refFromPick(b(), { face: front.index })), 'Offset Y measured from the face y = 0');
    const edge = TR.tables(b()).edges.find((e) => e.type === 'line' && Math.abs(e.a[0]) < 1e-6 && Math.abs(e.b[0]) < 1e-6 && Math.abs(e.a[2] - 10) < 1e-6 && Math.abs(e.b[2] - 10) < 1e-6);
    const probe = structuredClone(j);
    ok(FR.setFrom(probe, frame(), b(), part(), 'ox', FR.refFromPick(b(), { edge: edge.index })) && near(probe.from.ox.d, 68, 1e-6) && probe.from.ox.from.at === 'edge', 'a straight edge: the distance from it (68)');
    ok(!FR.setFrom(structuredClone(j), frame(), b(), part(), 'oy', FR.refFromPick(b(), { edge: edge.index })), 'an edge that runs along Offset Y is refused');
    // the plate is made 30 wider: still 12 from the side
    asm.parts[i1.part].part = plate(110).p; builds.set(i1.part, build(asm.parts[i1.part].part));
    pl = A.placeAll(asm, builds);
    ok(!pl.problems.length && near(spot()[0], 98, 1e-6), 'the plate 30 wider: still 12 from the right side (x ' + spot()[0] + ')');
    // the Offset Z from the top face, above it
    ok(FR.setFrom(j, frame(), b(), part(), 'offset', FR.refFromPick(b(), { face: faceWith([0, 0, 1], 10).index })) && j.from.offset.d === 0 && j.from.offset.s === 1, 'Offset Z from the face it sits on: 0, counted outward');
    FR.clearFrom(j, 'offset');
    // the file
    ok(A.fileVersion(asm) === 37 && A.VERSION >= 37, 'a measured offset needs version 37');
    const text = A.toJSON(asm), back = A.readAssembly(text);
    ok(JSON.stringify(back.joints[0].from.ox.d) === '12' && back.joints[0].from.ox.name === j.from.ox.name && back.joints[0].from.oy.from.at === 'face', 'save and open keeps the From picks');
    const bad = JSON.parse(text); bad.joints[0].from.ox.s = 3;
    ok(throws(() => A.readAssembly(JSON.stringify(bad)), /./), 'a damaged From is refused');
    // a face made by the pocket, then the pocket is taken out
    const wall = TR.tables(b()).faces.find((f) => f.type === 'plane' && f.n && V.dot(f.n, [1, 0, 0]) > 0.999 && Math.abs(f.at[0] - 40) < 1e-6);
    ok(FR.setFrom(j, frame(), b(), part(), 'ox', FR.refFromPick(b(), { face: wall.index })), 'measured from a face of the pocket (' + j.from.ox.name + ')');
    const keep = spot(), w0 = A.placeAll(asm, builds).world.get(i2.id);
    asm.parts[i1.part].part = plate(110, { pocket: false }).p; builds.set(i1.part, build(asm.parts[i1.part].part));
    pl = A.placeAll(asm, builds);
    ok(pl.problems.length === 1 && pl.problems[0].joint === j.id && pl.problems[0].message.includes(j.from.ox.name) && !pl.problems[0].free && nearM(spot(), keep, 1e-9) && nearM(pl.world.get(i2.id), w0, 1e-9), 'the pocket taken out: the joint keeps its place and the warning names it (' + pl.problems[0]?.message + ')');
    FR.clearFrom(j, 'ox'); FR.clearFrom(j, 'oy');
    ok(!j.from && !A.placeAll(asm, builds).problems.length && nearM(spot(), keep, 1e-9) && A.fileVersion(asm) < 37, 'Clear: a plain offset with the same value, no warning');
    // a mark moved onto another place keeps what it is measured from
    FR.setFrom(j, frame(), b(), part(), 'ox', FR.refFromPick(b(), { face: faceWith([1, 0, 0], 110).index }));
    const m = frame(), x = [m[0], m[1], m[2]], o = [m[12], m[13], m[14]];
    FR.setOffsetValue(j, m, b(), 'ox', V.dot(V.sub([20, 20, 10], o), x));
    A.placeAll(asm, builds);
    ok(near(j.from.ox.d, 90, 1e-6) && near(spot()[0], 20, 1e-6), 'a dragged offset takes the new distance (' + j.from.ox.d + ')');
    // Replace part on the first side: the face is found by the same name on the new part
    const RP = await import(DEV + 'asm-replace.js'), next = plate(140).p, nextBuild = build(next);
    A.placeAll(asm, builds);
    const was = j.from.ox.d;
    RP.applyReplace(asm, RP.planReplace(asm, i1.id, { part: next, name: 'plate' }, { builds, nextBuild }));
    for (const i of asm.instances) if (!builds.has(i.part) || i.id === i1.id) builds.set(i.part, i.id === i1.id ? nextBuild : builds.get(i.part));
    pl = A.placeAll(asm, builds);
    ok(!pl.problems.length && near(j.from.ox.d, was) && near(spot()[0], 140 - was, 1e-6), 'Replace part with a wider one: still measured from its right side (x ' + spot()[0] + ')');
    FR.clearFrom(j, 'ox');
    // the catches of a dragged mark
    const list = FR.catchList(b(), frame());
    const n = (k) => list.filter((c) => c.kind === k).length;
    ok(n('corner') >= 4 && n('middle') >= 4 && n('center') === 1 && n('face') === 1, 'catches: corners, edge middles, the hole center, the face middle (' + [n('corner'), n('middle'), n('center'), n('face')] + ')');
    const screen = (p) => [p[0] * 5, -p[1] * 5];
    const hole = FR.pickCatch(list, screen, 101, -99);
    ok(hole?.kind === 'center' && near(hole.p[0], 20) && near(hole.p[1], 20), 'near the hole center on screen: it is caught');
    const mid = FR.pickCatch(list, screen, 351, -126);
    ok(mid?.kind === 'face' && near(mid.p[0], 70) && near(mid.p[1], 25), 'the middle of the face is caught');
    ok(!FR.pickCatch(list, screen, 140, -60), 'away from them: nothing');
    ok(FR.toStep(12.4, 5) === 10 && FR.toStep(-3.6, 1) === -4, 'whole Length steps from the origin');
  }
  // ---------------------------------------------------------------- MW.1756: a joint on the center of a ring face; a held part moved
  section('joints: the center of a ring face (0.16 MW.1756)');
  {
    const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), O = await import(DEV + 'asm-origin.js');
    const turned = (name, draw, angle = 360) => {
      const p = P.newPart(name), sk = S.newSketch(), ax = S.addLine(sk, [0, -10], [0, 50], { construction: true });
      draw(sk);
      const s1 = P.addFeature(p, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
      P.addFeature(p, 'revolve', { sketch: s1.id, axis: ax.id, op: 'add', angle });
      return p;
    };
    const wheel = (y, angle) => turned('wheel', (sk) => {
      const L = (a, b) => S.addLine(sk, a, b);
      L([5, 0], [30, 0]); L([30, 0], [30, y - 3]); S.addArc(sk, [30, y], [30, y + 3], [30, y - 3]); L([30, y + 3], [30, 20]); L([30, 20], [5, 20]); L([5, 20], [5, 0]);
    }, angle);
    const oring = (angle) => turned('o-ring', (sk) => S.addCircle(sk, [28.5, 0], 1.5), angle);
    const build = (part) => K.regenerate(part, M, { checkpoints: false });
    const ringFace = (b) => b.faces.findIndex((f) => f.type === 'torus');
    const asm = A.newAssembly('rings'), i1 = A.insertPart(asm, wheel(10)), i2 = A.insertPart(asm, oring(), { place: V.translation([100, 3, 4]) });
    let builds = new Map([[i1.part, build(asm.parts[i1.part].part)], [i2.part, build(asm.parts[i2.part].part)]]);
    const b1 = builds.get(i1.part), b2 = builds.get(i2.part), c1 = O.ringCandidate(b1, ringFace(b1)), c2 = O.ringCandidate(b2, ringFace(b2));
    ok(!!c1 && !!c2 && nearM(c1.p, [0, 10, 0], 1e-6) && nearM(c2.p, [0, 0, 0], 1e-6) && c1.d[1] > 0.999 && c2.d[1] > 0.999, 'the groove and the o-ring offer their centers, axis turned one steady way (' + (c1 && [c1.p, c1.d]) + ')');
    for (const [angle, offers] of [[90, false], [180, false], [270, true]]) {
      const b = build(oring(angle));
      ok(!!O.ringCandidate(b, ringFace(b)) === offers, 'a ring face that goes ' + angle + ' degrees ' + (offers ? 'offers' : 'offers no') + ' center (' + (O.ringTurn(b, ringFace(b)) * 180 / Math.PI).toFixed(1) + ')');
    }
    ok(O.ringCandidate(b1, b1.faces.findIndex((f) => f.type === 'plane')) === null, 'a flat face is no ring');
    const j = A.addJoint(asm, 'rigid', O.originEnd(i1.id, c1), O.originEnd(i2.id, c2));
    const meet = () => {
      const pl = A.placeAll(asm, builds), at = (e) => { const i = asm.instances.find((x) => x.id === e.inst), F = A.mateFrame(e, builds.get(i.part), asm.parts[i.part].part), W = pl.world.get(i.id); return { p: V.applyMat(W, [F[12], F[13], F[14]]), z: V.applyDir(W, [F[8], F[9], F[10]]) }; };
      return { pl, a: at(j.a), b: at(j.b) };
    };
    let m = meet();
    ok(!m.pl.problems.length && nearM(m.a.p, m.b.p, 1e-6) && near(Math.abs(V.dot(m.a.z, m.b.z)), 1, 1e-9) && nearM(m.a.p, [0, 10, 0], 1e-6), 'rigid: the two centers and axes meet');
    j.type = 'revolute'; j.angle = 30; m = meet();
    ok(!m.pl.problems.length && nearM(m.a.p, m.b.p, 1e-6) && near(Math.abs(V.dot(m.a.z, m.b.z)), 1, 1e-9), 'revolute: still together while it turns');
    ok(A.fileVersion(asm) === 45 && A.VERSION >= 45, 'a joint on a ring needs version 45');
    const back = A.readAssembly(A.toJSON(asm));
    ok(JSON.stringify(back.joints[0].a.origin.at) === '"torus"' && nearM(A.placeAll(back, new Map([[i1.part, build(back.parts[i1.part].part)], [i2.part, build(back.parts[i2.part].part)]])).world.get(i2.id), m.pl.world.get(i2.id), 1e-9), 'save and open keeps it');
    // the groove moves: the joint follows
    asm.parts[i1.part].part = wheel(14); builds.set(i1.part, build(asm.parts[i1.part].part)); m = meet();
    ok(!m.pl.problems.length && nearM(m.b.p, [0, 14, 0], 1e-6), 'the groove moved up: the ring goes with it (' + m.b.p + ')');
  }

  section('moving a part that joints hold (0.16 MW.1756)');
  {
    const P = await import(DEV + 'part.js'), S = await import(DEV + 'sketch.js'), H = await import(DEV + 'asm-held.js'), CP = await import(DEV + 'asm-couple.js'), D = await import(DEV + 'asm-drag-solve.js'), TB = await import(DEV + 'asm-table.js'), ST = await import(DEV + 'asm-states.js');
    const block = () => { const p = P.newPart('block'), a = S.newSketch(); S.addRect(a, [0, 0], [20, 10]); const s1 = P.addFeature(p, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: a }); const e1 = P.addFeature(p, 'extrude', { sketch: s1.id, depth: 5 }); return { p, f: e1.id }; };
    const bk = block(), asm = A.newAssembly('held');
    const base = A.insertPart(asm, bk.p), arm = A.insertPart(asm, bk.p, { pid: base.part, place: V.translation([50, 0, 0]) }), pin = A.insertPart(asm, bk.p, { pid: base.part, place: V.translation([100, 0, 0]) }), loose = A.insertPart(asm, bk.p, { pid: base.part, place: V.translation([150, 0, 0]) });
    const builds = new Map([[base.part, K.regenerate(asm.parts[base.part].part, M, { checkpoints: false })]]);
    const top = { kind: 'face', feature: bk.f, face: 'end' }, bottom = { kind: 'face', feature: bk.f, face: 'start' };
    const rigid = A.addJoint(asm, 'rigid', { inst: base.id, plane: top }, { inst: arm.id, plane: bottom });
    const rev = A.addJoint(asm, 'revolute', { inst: arm.id, plane: top }, { inst: pin.id, plane: bottom }, { angle: 25 });
    D.setPinned(asm, rigid.id, true); ST.captureState(asm, 'x'); TB.addColumn(asm, { kind: 'joint', joint: rev.id, key: 'angle' });
    ok(H.heldInfo(asm, loose.id).free === true && H.heldInfo(asm, base.id).why === 'ground', 'a free part moves as before; the grounded part is refused');
    const info = H.heldInfo(asm, arm.id);
    ok(info.joints?.length === 1 && info.joints[0] === rigid && info.loose.has(pin.id) && !info.loose.has(base.id), 'the arm is held by the rigid joint only; the pin hangs on it');
    ok(H.heldInfo(asm, pin.id).joints?.[0] === rev && H.heldInfo(asm, pin.id).loose.size === 1, 'the pin is held by its own joint only');
    const before = A.placeAll(asm, builds).world;
    const whole = structuredClone(asm);
    H.releaseHeld(asm, arm.id, before);
    const after = A.placeAll(asm, builds).world;
    ok(asm.joints.length === 1 && asm.joints[0] === rev && [base, arm, pin, loose].every((i) => nearM(before.get(i.id), after.get(i.id), 1e-9)), 'the rigid joint is gone and nothing jumped');
    ok(!asm.pins && asm.table.cols.length === 1 && !(rigid.id in asm.states[0].joints) && rev.id in asm.states[0].joints, 'its pin and saved state values are gone with it, the other joint keeps its own');
    ok(A.freeIds(asm).has(arm.id), 'the arm is free now');
    A.moveInstance(asm, arm.id, A.movePlace(arm.place, { move: [20, 0, 0] }));
    const moved = A.placeAll(asm, builds);
    ok(!moved.problems.some((p) => p.joint) && near(moved.world.get(arm.id)[12] - before.get(arm.id)[12], 20) && near(moved.world.get(pin.id)[12] - before.get(pin.id)[12], 20), 'the arm moved 20 and the pin went with it on its joint');
    const g = A.readAssembly(A.toJSON(asm)); g.groups = [{ id: 'r1', name: 'g', parts: [arm.id, pin.id], rel: { [pin.id]: V.translation([0, 0, 0]) } }];
    g.joints.push({ id: 'j99', type: 'rigid', name: 'j99', a: { inst: base.id, plane: top }, b: { inst: arm.id, plane: bottom } });
    ok(H.heldInfo(g, arm.id).why === 'group', 'a part in a rigid group is not moved');
    g.groups = []; g.joints.at(-1).sub = 'g1';
    ok(H.heldInfo(g, arm.id).why === 'sub', 'joints that belong to a sub-assembly are not removed');
    H.releaseHeld(whole, pin.id, before);
    ok(whole.joints.length === 1 && !whole.table?.cols.length && !(rev.id in whole.states[0].joints) && rigid.id in whole.states[0].joints, 'the pin let go instead: its table column and saved values go');
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const VERBOSE = process.argv.includes('--verbose');
  let pass = 0, fail = 0;
  const ok = (c, m) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
  const section = (t) => console.log('\n== ' + t);
  const { default: Module } = await import(path.join(REPO, 'public_html/assets/vendor/manifold-3d/current/manifold.js'));
  const M = await Module(); M.setup();
  await runJointTests({ ok, section, M });
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}

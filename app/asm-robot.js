/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-robot.js — an assembly with its joints as a robot description: URDF, MJCF and SDF (0.12 ORS4.6). DOM-free.
 * The writers are the shared motion library's (lib/motion: urdf.js, mjcf.js, sdf.js, copied to ./motion/ by tools/motion/sync.mjs);
 * this file only turns an assembly into that library's tree of links and joints.
 *
 * What is written:
 *   - one link per placed part, named after it; units metres, kilograms, radians; Z up (PartCraft's Y up is turned). The link of the
 *     grounded part is the root, its frame at the assembly's origin.
 *   - each joint's coordinate is the number PartCraft shows for it (degrees written as radians, mm as metres): q = 0 is the value 0.
 *     With closed loops the zero is the pose exported instead (a pose at 0 need not close), and limits are shifted to match.
 *   - a joint with several values becomes that many one-value joints in a row (in-between links named <link>__<value>).
 *   - limits as set; a free turn is `continuous`. URDF requires an effort and a velocity on a limited joint, and limits on every
 *     slider: PartCraft has no such data, so the numbers the person confirms in the export window are written and listed in the report.
 *   - gear, rack and screw couplings as mimic (URDF, SDF 1.11) or a joint equality (MJCF). Cams are not linear: left out, listed.
 *   - a sub-assembly's rigid ties and parts nothing joins: fixed joints where they are.
 *   - a closed loop: URDF holds trees only, so its closing joint is left out and listed; SDF writes it as a joint; MJCF as two
 *     connect points (a hinge) or a weld (rigid); other kinds are left out of both and listed.
 *   - meshes: one binary STL per different part, in the part's own coordinates in mm (scale 0.001), used as visual and collision
 *     shape. With PartCraft's mesh kernel round faces are facets: masses and meshes are those of the facets, not exact surfaces.
 *   - mass, center of mass and inertia from each mesh and its material's density. A part with no material has no mass written unless
 *     the person gives a density for such parts.
 *
 *   robotModel(asm, builds, { density = null, travel = null }) → { robot (Robot), meshes: Map(file → pid), loops, coords, zero, report }
 *   exportRobot(asm, builds, { formats, density, effort, velocity, travel, packageName, stl, srdf }) → { files: [{ name, data }], model, notes }
 *       stl(mesh, name) → bytes (export.js stlBinary)
 *       srdf: null, or { M (manifold), names: { tip link → group name }, poses? } → <name>.srdf beside the URDF (lib/motion/srdf.js):
 *       one planning group per chain, the saved positions as named states, the end effector, a virtual joint to the world, and
 *       collision checking off for adjacent links and for pairs that did not touch in any sampled pose
 *   srdfGroups(model, names) → [{ name, chain }]
 */
import * as A from './assembly.js';
import * as V from './vec.js';
import { subTies } from './asm-sub-read.js';
import { coupledValues, ratioOf, unitOf } from './asm-couple.js';
import { meshMass } from './measure.js';
import { meetTester } from './asm-clearance.js';
import { Robot } from './motion/robot.js';
import { writeUrdf } from './motion/urdf.js';
import { writeMjcf } from './motion/mjcf.js';
import { writeSdf } from './motion/sdf.js';
import { chainsOf, adjacentPairs, samplePoses, neverPairs, writeSrdf } from './motion/srdf.js';
import * as M from './motion/math.js';
import { t } from './i18n.js';

export const FORMATS = ['urdf', 'mjcf', 'sdf'];
export const DEFAULTS = { effort: 100, velocity: 1 };   // placeholders URDF requires; shown and changeable in the export window
const MM = 0.001;
const FLIP = [1, 0, 0, 0, 0, -1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1];   // assembly.js: B faces A
const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const Z_UP = [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1];   // (x, y, z) → (x, −z, y)
/** A column-major 4 × 4 in mm → the library's { R (row-major), p (m) }. */
export const toT = (m) => ({ R: [m[0], m[4], m[8], m[1], m[5], m[9], m[2], m[6], m[10]], p: [m[12] * MM, m[13] * MM, m[14] * MM] });
const unitScale = (key) => (unitOf(key) === 'deg' ? Math.PI / 180 : MM);
const AXIS = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };

/** A name a robot file takes: letters, digits and _, not starting with a digit, used once. */
function namer() {
  const used = new Set(['world', 'world_fixed']);
  return (raw, fallback) => {
    let s = String(raw || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 64) || fallback;
    if (!/^[A-Za-z_]/.test(s)) s = fallback + '_' + s;
    let out = s;
    for (let n = 2; used.has(out.toLowerCase()); n++) out = s + '_' + n;
    used.add(out.toLowerCase());
    return out;
  };
}

/** One end's motion as a fixed part and one-value moves in order: M(values) = fixed × move1(v1) × move2(v2) × … */
function stepsOf(j) {
  const val = (k) => A.jointValue(j, k);
  const turn = (k, ax) => ({ key: k, type: 'revolute', axis: AXIS[ax] });
  const slide = (k, axis) => ({ key: k, type: 'prismatic', axis });
  switch (j.type) {
    case 'revolute': return { fixed: V.translation([j.ox || 0, j.oy || 0, val('offset')]), steps: [turn('angle', 'z')] };   // ox, oy: 0.15 MW.743
    case 'slider': return { fixed: V.matMul(V.translation([j.ox || 0, j.oy || 0, 0]), V.rotationAbout([0, 0, 0], [0, 0, 1], val('angle'))), steps: [slide('offset', AXIS.z)] };
    case 'cylindrical': return { fixed: V.translation([j.ox || 0, j.oy || 0, 0]), steps: [slide('offset', AXIS.z), turn('angle', 'z')] };
    case 'planar': return { fixed: ID, steps: [slide('dx', AXIS.x), slide('dy', AXIS.y), turn('angle', 'z')] };
    case 'ball': return { fixed: ID, steps: [turn('tiltX', 'x'), turn('tiltY', 'y'), turn('angle', 'z')] };
    case 'pinslot': { const d = (j.slotDir || 0) * Math.PI / 180; return { fixed: ID, steps: [slide('slide', [Math.cos(d), Math.sin(d), 0]), turn('angle', 'z')] }; }
    default: return { fixed: A.jointMotion(j), steps: [] };   // rigid
  }
}
const moveMatrix = (step, v) => (step.type === 'revolute' ? V.rotationAbout([0, 0, 0], step.axis, v) : V.translation(V.mul(step.axis, v)));

/** The size of the assembly in mm: the diagonal of everything's box. */
function sizeOf(asm, builds, world) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const i of asm.instances) {
    const b = builds.get(i.part)?.stats?.bbox;
    if (!b) continue;
    for (let c = 0; c < 8; c++) {
      const p = V.applyMat(world.get(i.id), [c & 1 ? b.max[0] : b.min[0], c & 2 ? b.max[1] : b.min[1], c & 4 ? b.max[2] : b.min[2]]);
      for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
    }
  }
  return Number.isFinite(lo[0]) ? Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) : 1000;
}

export function robotModel(asm, builds, { density = null, travel = null } = {}) {
  if (!asm.instances.length) throw new Error(t('asm.robot.err.empty'));
  if (density !== null && !(Number.isFinite(density) && density > 0 && density <= 25)) throw new Error(t('xch.bom.bad_density', { max: 25 }));
  const missing = asm.instances.find((i) => !builds.get(i.part)?.mesh);
  if (missing) throw new Error(t('asm.robot.err.not_built', { name: missing.name }));
  const placed = A.placeAll(asm, builds);
  const world = placed.world;
  const report = [];
  const say = (key, vars) => report.push(t('asm.robot.note.' + key, vars));
  const looped = A.loopJoints(asm).onLoop.size > 0;
  const solved = looped ? placed.loops?.values : null;
  const coupledNow = coupledValues(asm, solved);
  const jointNow = (j) => {   // the joint as it stands in the exported pose
    const o = { ...j, ...(solved?.get(j.id) || {}), ...(coupledNow.get(j.id) || {}) };
    for (const k of A.dofOf(j)) o[k] = A.jointValue(o, k);
    return o;
  };
  /** The value that is q = 0. */
  const zeroOf = (j, key) => (looped ? jointNow(j)[key] : 0);
  if (looped) say('zero_pose');

  // meshes and masses, once per part
  const meshName = namer(), meshOf = new Map(), meshes = new Map(), props = new Map(), massless = [], assumed = [];
  for (const [pid, p] of Object.entries(asm.parts)) {
    const file = meshName(p.name, 'part') + '.stl';
    meshOf.set(pid, file); meshes.set(file, pid);
    const rho = p.material ? p.material.density : density;
    const mm = meshMass(builds.get(pid).mesh);
    if (!(mm.volume > 0) || rho === null || rho === undefined) { massless.push(p.name); continue; }
    if (!p.material) assumed.push(p.name);
    props.set(pid, { mass: mm.volume * rho * 1e-6, centre: mm.centre, tensor: mm.tensor.map((r) => r.map((v) => v * rho * 1e-12)) });   // g/cm³ × mm³ → kg; mm⁵ → kg·m²
  }
  if (massless.length) say('no_mass', { parts: massless.join(', ') });
  if (assumed.length) say('density', { parts: assumed.join(', '), density });
  say(asm.instances.every((i) => builds.get(i.part).exact) ? 'mesh_exact_kernel' : 'mesh_facets');

  const linkName = namer(), jName = namer();
  const links = [], joints = [], names = new Map(), partIn = new Map(), coords = new Map();   // partIn: instance → part coordinates in its link frame (mm)
  const addLink = (inst, inLink) => {
    const name = names.get(inst.id) || linkName(inst.name, 'link');
    names.set(inst.id, name);
    partIn.set(inst.id, inLink);
    const origin = toT(inLink);
    const shape = { mesh: meshOf.get(inst.part), scale: [MM, MM, MM], origin };
    const link = { name, visual: [shape], collision: [shape], inst: inst.id };
    const pr = props.get(inst.part);
    if (pr) {
      const c = V.applyMat(inLink, pr.centre), R = origin.R;
      const I = [].concat(...pr.tensor);
      Object.assign(link, { mass: pr.mass, com: c.map((v) => v * MM), inertia: M.mmul(M.mmul(R, I), M.mT(R)) });
    }
    links.push(link);
  };
  const inst = new Map(asm.instances.map((i) => [i.id, i]));
  const ground = asm.instances[0];
  addLink(ground, V.matMul(Z_UP, world.get(ground.id)));
  const baseLink = names.get(ground.id);   // the root link's frame is the assembly's origin, Z up

  const frames = new Map();
  const tangent = asm.joints.filter((j) => j.type === 'tangent');   // MW.82: no format here holds a face on a face
  if (tangent.length) say('tangent', { names: tangent.map((j) => j.name).join(', ') });
  for (const j of asm.joints) {
    if (j.type === 'tangent') continue;
    try {
      const ia = inst.get(j.a.inst), ib = inst.get(j.b.inst);
      frames.set(j.id, [A.mateFrame(j.a, builds.get(ia.part), asm.parts[ia.part].part), A.mateFrame(j.b, builds.get(ib.part), asm.parts[ib.part].part)]);
    } catch (e) { say('joint_broken', { name: j.name, why: e.message }); }
  }
  const fixedTo = (parentLink, child, origin, inLink, label) => {   // a fixed joint: the child's link frame at the joint
    addLink(child, inLink);
    joints.push({ name: jName(label || 'fixed_' + names.get(child.id), 'fixed'), type: 'fixed', parent: parentLink, child: names.get(child.id), origin: toT(origin) });
  };
  /** A tree joint from the placed end to the other. */
  const treeJoint = (j, fromA) => {
    const [FA, FB] = frames.get(j.id);
    const parent = inst.get(fromA ? j.a.inst : j.b.inst), child = inst.get(fromA ? j.b.inst : j.a.inst);
    const { fixed, steps } = stepsOf(jointNow(j));
    let start, moves, end;
    if (fromA) { start = V.matMul(FA, fixed); moves = steps; end = V.matMul(FLIP, A.rigidInverse(FB)); }
    else {
      // the other way round: B's mate frame (turned to face A), the moves undone in reverse order, then back through A's
      start = V.matMul(FB, FLIP);
      moves = [...steps].reverse().map((s) => ({ ...s, axis: V.mul(s.axis, -1) }));
      end = V.matMul(A.rigidInverse(fixed), A.rigidInverse(FA));
    }
    const base = V.matMul(partIn.get(parent.id), start);
    if (!moves.length) { fixedTo(names.get(parent.id), child, base, end, j.name); return; }
    const childName = linkName(child.name, 'link');
    names.set(child.id, childName);
    let from = names.get(parent.id);
    moves.forEach((s, n) => {
      const last = n === moves.length - 1;
      const to = last ? childName : linkName(childName + '__' + s.key, 'link');
      if (!last) links.push({ name: to, dummy: true });
      const k = unitScale(s.key), z0 = zeroOf(j, s.key);
      const at = moveMatrix(s, z0);
      const name = jName(moves.length > 1 ? j.name + '_' + s.key : j.name, 'joint');
      const L = A.limitOf(j, s.key);
      const rj = { name, parent: from, child: to, origin: toT(n === 0 ? V.matMul(base, at) : at), axis: s.axis,
        type: s.type === 'prismatic' ? 'prismatic' : L ? 'revolute' : 'continuous' };
      if (L) rj.limit = { lower: (L.min - z0) * k, upper: (L.max - z0) * k };
      if (L && (L.min - z0 > 1e-9 || L.max - z0 < -1e-9)) say('zero_outside', { name });
      joints.push(rj);
      coords.set(j.id + '.' + s.key, { robot: name, scale: k, zero: z0, reversed: !fromA });
      from = to;
    });
    addLink(child, end);
  };

  const done = new Set(), loops = [], ties = asm.subs ? subTies(asm) : [];
  const spread = (internalOnly) => {
    for (let grew = true; grew;) {
      grew = false;
      for (const j of asm.joints) {
        if (done.has(j.id) || !frames.has(j.id) || (internalOnly && !j.sub)) continue;
        const ha = partIn.has(j.a.inst), hb = partIn.has(j.b.inst);
        if (!ha && !hb) continue;
        done.add(j.id);
        if (ha && hb) loops.push({ joint: j }); else { treeJoint(j, ha); grew = true; }
      }
      for (const x of ties) {
        if (done.has(x.id)) continue;
        const ha = partIn.has(x.a), hb = partIn.has(x.b);
        if (!ha && !hb) continue;
        done.add(x.id);
        if (ha && hb) { loops.push({ tie: x }); continue; }
        const [p, c, rel] = ha ? [x.a, x.b, x.rel] : [x.b, x.a, A.rigidInverse(x.rel)];
        fixedTo(names.get(p), inst.get(c), V.matMul(partIn.get(p), rel), ID);
        grew = true;
      }
    }
  };
  spread(false);
  // what nothing ties to the grounded part is fixed to it where it stands
  const adrift = [];
  const stand = (i) => { adrift.push(i.name); fixedTo(baseLink, i, V.matMul(Z_UP, world.get(i.id)), ID); };
  for (const g of asm.subs || []) if (!g.parent && !partIn.has(g.root)) { stand(inst.get(g.root)); spread(true); }
  for (const i of asm.instances) if (!partIn.has(i.id)) { stand(i); spread(true); }
  if (adrift.length) say('adrift', { parts: adrift.join(', ') });
  const unused = asm.joints.filter((j) => frames.has(j.id) && !done.has(j.id));
  if (unused.length) say('joints_unused', { names: unused.map((j) => j.name).join(', ') });

  // loops: the joint that closes each, described for the formats that can hold it
  const closing = loops.map(({ joint: j, tie }) => {
    if (tie) {
      return { name: jName('tie_loop', 'loop'), label: names.get(tie.b), type: 'fixed', a: names.get(tie.a), b: names.get(tie.b), sdf: { pose: toT(ID), axis: AXIS.z } };
    }
    const [FA, FB] = frames.get(j.id);
    const now = jointNow(j);
    const atA = V.matMul(partIn.get(j.a.inst), V.matMul(FA, A.jointMotion(now)));   // the joint's frame in a's link
    const atB = V.matMul(partIn.get(j.b.inst), V.matMul(FB, FLIP));                 // the same frame in b's link
    const dof = A.dofOf(j);
    const type = j.type === 'rigid' ? 'fixed' : j.type === 'revolute' ? 'revolute' : j.type === 'slider' ? 'prismatic' : j.type;
    const L = dof.length === 1 ? A.limitOf(j, dof[0]) : null;
    const k = dof.length === 1 ? unitScale(dof[0]) : 1;
    const limit = L ? { lower: (L.min - zeroOf(j, dof[0])) * k, upper: (L.max - zeroOf(j, dof[0])) * k } : null;
    return { name: jName(j.name, 'loop'), label: j.name, type: type === 'revolute' && !limit ? 'continuous' : type, a: names.get(j.a.inst), b: names.get(j.b.inst),
      anchor: [atA[12] * MM, atA[13] * MM, atA[14] * MM], axis: [atA[8], atA[9], atA[10]], limit, sdf: { pose: toT(atB), axis: AXIS.z } };
  });

  // couplings → mimic (linear ones whose two values have a coordinate)
  const cams = [], off = [];
  for (const c of asm.couplings || []) {
    const s = coords.get(c.driver.joint + '.' + c.driver.key), d = coords.get(c.driven.joint + '.' + c.driven.key);
    if (c.type === 'cam') { cams.push(c.name); continue; }
    if (!s || !d) { off.push(c.name); continue; }
    const k = ratioOf(c, unitOf(c.driver.key));
    const rj = joints.find((x) => x.name === d.robot);
    rj.mimic = { joint: s.robot, multiplier: k * d.scale / s.scale, offset: ((c.phase || 0) + k * s.zero - d.zero) * d.scale };
  }
  if (cams.length) say('cams', { names: cams.join(', ') });
  if (off.length) say('couplings_off', { names: off.join(', ') });

  const robot = new Robot({ name: namer()(asm.name, 'assembly'), links, joints });
  const bad = robot.problems.filter((p) => p.severity === 'error');
  if (bad.length) throw new Error(t('asm.robot.err.tree', { why: bad.map((p) => p.text || p.message).join(' ') }));
  return { robot, meshes, loops: closing, coords, looped, travel: travel ?? Math.ceil(2 * sizeOf(asm, builds, world)) * MM, massless, report };
}

/** The same tree with what URDF requires filled in: limits on every slider, effort and velocity on every limited joint. */
function forUrdf(model, effort, velocity, say) {
  const open = [], limited = [];
  const joints = model.robot.joints.map((j) => {
    if (j.type !== 'revolute' && j.type !== 'prismatic') return j;
    limited.push(j.name);
    let lim = j.limit;
    if (!lim) { open.push(j.name); lim = { lower: -model.travel, upper: model.travel }; }
    return { ...j, limit: { ...lim, effort, velocity } };
  });
  if (limited.length) say('effort', { effort, velocity });
  if (open.length) say('travel', { names: open.join(', '), travel: +model.travel.toFixed(4) });
  return new Robot({ name: model.robot.name, links: [...model.robot.links.values()], joints });
}

// ---------------------------------------------------------------- the semantic description (SRDF) beside the URDF

/** The planning groups: one per chain, named arm (or arm_1, arm_2 …) unless the person named it. Keyed by the chain's last link. */
export function srdfGroups(model, names = {}) {
  const chains = chainsOf(model.robot);
  return chains.map((chain, n) => ({ name: String(names[chain.tip] ?? '').trim() || (chains.length > 1 ? 'arm_' + (n + 1) : 'arm'), chain }));
}

function checkGroupNames(groups) {
  const used = new Set();
  for (const g of groups) {
    if (!/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(g.name)) throw new Error(t('asm.robot.err.group_name', { name: g.name }));
    for (const n of g.chain.tool.length ? [g.name, g.name + '_tool'] : [g.name]) {
      if (used.has(n.toLowerCase())) throw new Error(t('asm.robot.err.group_twice', { name: n }));
      used.add(n.toLowerCase());
    }
  }
}

/** Each saved position of the assembly as the robot's joint coordinates: Map(state name → Map(joint → value)). */
function savedPoses(asm, builds, model) {
  return (asm.states || []).map((state) => {
    const then = { ...asm, joints: asm.joints.map((j) => ({ ...j, ...(state.joints[j.id] || {}) })), instances: asm.instances.map((i) => (state.parts[i.id] ? { ...i, place: [...state.parts[i.id].place] } : i)) };
    const solved = model.looped ? A.placeAll(then, builds).loops?.values : null;
    const coupled = coupledValues(then, solved);
    const q = new Map();
    for (const j of then.joints) {
      const now = { ...j, ...(solved?.get(j.id) || {}), ...(coupled.get(j.id) || {}) };
      for (const k of A.dofOf(j)) {
        const c = model.coords.get(j.id + '.' + k);
        if (c) q.set(c.robot, (A.jointValue(now, k) - c.zero) * c.scale);
      }
    }
    return { name: state.name, q };
  });
}

function srdfFile(asm, builds, model, robot, { M: manifold, names = {}, poses = 0 }, say) {
  const groups = srdfGroups(model, names);
  checkGroupNames(groups);
  const states = [];
  for (const { name, q } of savedPoses(asm, builds, model)) {
    for (const g of groups) {
      // a joint that follows another (mimic) is the planner's to work out
      const joints = g.chain.joints.filter((jn) => q.has(jn) && !robot.joints.find((x) => x.name === jn).mimic).map((jn) => [jn, q.get(jn)]);
      if (joints.length) states.push({ name, group: g.name, joints });
    }
  }
  // collision pairs: each link's mesh where the joint values put it (mm)
  const inst = new Map(asm.instances.map((i) => [i.id, i]));
  const shape = new Map([...robot.links.values()].filter((l) => l.collision).map((l) => [l.name, { pid: inst.get(l.inst).part, origin: l.collision[0].origin }]));
  const tester = meetTester(manifold, new Map([...shape.values()].map((x) => [x.pid, builds.get(x.pid).mesh])));
  const world = (link, T) => {
    const o = shape.get(link).origin, W = M.T_mul(T.get(link), o), R = W.R;
    return [R[0], R[3], R[6], 0, R[1], R[4], R[7], 0, R[2], R[5], R[8], 0, W.p[0] / MM, W.p[1] / MM, W.p[2] / MM, 1];
  };
  const pairs = shape.size * (shape.size - 1) / 2;
  const count = poses || (robot.dof ? Math.max(500, Math.min(3000, Math.round(300000 / Math.max(1, pairs)))) : 1);
  let found;
  try {
    const list = samplePoses(robot, { count, travel: model.travel }).slice(0, count);
    found = neverPairs(robot, list, (a, b, T) => tester.meets(shape.get(a).pid, world(a, T), shape.get(b).pid, world(b, T)));
  } finally { tester.free(); }
  const adjacent = adjacentPairs(robot);
  const disabled = [...adjacent.map(([a, b]) => [a, b, 'Adjacent']), ...found.never.map(([a, b]) => [a, b, 'Never'])];
  const out = writeSrdf(robot, { groups, states, disabled, notes: ['Written by PartCraft beside the URDF of the same name. Read export-report.txt.'] });   // i18n-ignore: file content
  say(groups.length ? 'srdf_groups' : 'srdf_no_groups', { names: groups.map((g) => g.name).join(', ') });
  const bare = groups.filter((g) => !g.chain.tool.length);
  if (bare.length) say('srdf_no_tool', { names: bare.map((g) => g.name).join(', ') });
  if (!states.length) say('srdf_no_states');
  say('srdf_pairs', { adjacent: adjacent.length, never: found.never.length, poses: count });
  if (found.always.length) say('srdf_always', { pairs: found.always.map(([a, b]) => a + ' + ' + b).join(', ') });
  return { text: out.text, groups, states, disabled, found, poses: count };
}

export function exportRobot(asm, builds, { formats = FORMATS, density = null, effort = DEFAULTS.effort, velocity = DEFAULTS.velocity, travel = null, packageName = '', stl, srdf = null } = {}) {
  const want = FORMATS.filter((f) => formats.includes(f));
  if (!want.length) throw new Error(t('asm.robot.err.no_format'));
  if (![effort, velocity].every((v) => Number.isFinite(v) && v > 0)) throw new Error(t('asm.robot.err.effort'));
  if (packageName && !/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(packageName)) throw new Error(t('asm.robot.err.package'));
  if (srdf && !want.includes('urdf')) throw new Error(t('asm.robot.err.srdf_urdf'));
  const model = robotModel(asm, builds, { density, travel });
  const name = model.robot.name;
  const notes = [...model.report];
  const say = (key, vars) => notes.push(t('asm.robot.note.' + key, vars));
  const files = [];
  let semantic = null;
  /** The tree with each mesh's address as a format wants it. */
  const addressed = (robot, prefix) => {
    const links = [...robot.links.values()].map((l) => (l.visual ? { ...l, visual: l.visual.map((s) => ({ ...s, mesh: prefix + s.mesh })), collision: l.collision.map((s) => ({ ...s, mesh: prefix + s.mesh })) } : l));
    return new Robot({ name: robot.name, links, joints: robot.joints });
  };
  const header = ['Written by PartCraft. Meters, kilograms, radians, Z up. Read export-report.txt beside this file.'];   // i18n-ignore: file content
  if (want.includes('urdf')) {
    // i18n-ignore: URDF mesh URI written into the robot file
    const limited = forUrdf(model, effort, velocity, say);
    const r = addressed(limited, packageName ? `package://${packageName}/meshes/` : 'meshes/');
    files.push({ name: name + '.urdf', data: writeUrdf(r).replace('<?xml version="1.0"?>\n', '<?xml version="1.0"?>\n<!-- ' + header[0] + ' -->\n') });
    if (model.loops.length) say('urdf_loops', { names: model.loops.map((l) => l.label).join(', ') });
    if (srdf) {
      semantic = srdfFile(asm, builds, model, limited, srdf, say);
      files.push({ name: name + '.srdf', data: semantic.text });
    }
  }
  if (want.includes('mjcf')) {
    const w = writeMjcf(model.robot, { meshDir: 'meshes', loops: model.loops, notes: header });
    files.push({ name: name + '.mjcf.xml', data: w.text });
    if (w.omitted.length) say('mjcf_loops', { names: w.omitted.map((o) => o.what).join(', ') });
    if (model.massless.length) say('mjcf_mass');
    say('mjcf_hull');
  }
  if (want.includes('sdf')) {
    const w = writeSdf(addressed(model.robot, 'meshes/'), { loops: model.loops.map((l) => ({ name: l.name, type: l.type, a: l.a, b: l.b, pose: l.sdf.pose, axis: l.sdf.axis, limit: l.limit })), notes: header });
    files.push({ name: name + '.sdf', data: w.text });
    if (w.omitted.length) say('sdf_loops', { names: w.omitted.map((o) => o.what).join(', ') });
    if (model.massless.length) say('sdf_mass');
    if ([...model.robot.links.values()].some((l) => l.dummy)) say('sdf_dummy');
  }
  for (const [file, pid] of model.meshes) {
    // export.js writes STL turned to Z up; the mesh goes in turned the other way, so the file holds the part's own coordinates
    const mesh = builds.get(pid).mesh, p = Float64Array.from(mesh.positions);
    for (let i = 0; i < p.length; i += 3) { const y = p[i + 1]; p[i + 1] = p[i + 2]; p[i + 2] = -y; }
    files.push({ name: 'meshes/' + file, data: stl({ positions: p, indices: mesh.indices }, file) });
  }
  const dummies = [...model.robot.links.values()].filter((l) => l.dummy).length;
  const summary = t('asm.robot.summary', { links: model.robot.links.size - dummies, joints: model.robot.joints.filter((j) => j.type !== 'fixed').length, fixed: model.robot.joints.filter((j) => j.type === 'fixed').length, meshes: model.meshes.size });
  files.push({ name: 'export-report.txt', data: [asm.name, summary, '', ...notes.map((n) => '- ' + n), ''].join('\r\n') });
  return { files, model, notes, summary, name, srdf: semantic };
}

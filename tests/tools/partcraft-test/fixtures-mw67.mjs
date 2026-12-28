/* SPDX-License-Identifier: Apache-2.0 */
/** MW.67: a crank on a fixed bar with one revolute joint (limits -90 to 90 degrees), and a block that can be put in its path. */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DEV = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/partcraft/dev/');
const [A, P, S] = await Promise.all(['assembly.js', 'part.js', 'sketch.js'].map((f) => import(pathToFileURL(DEV + f).href)));

const bar = (name, at) => {
  const part = P.newPart(name);
  const sk = S.newSketch(); S.addRect(sk, [Math.min(...at) - 8, -8], [Math.max(...at) + 8, 8]);
  const s1 = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'front' }, sketch: sk });
  const e1 = P.addFeature(part, 'extrude', { sketch: s1.id, depth: 5 });
  const hk = S.newSketch(); for (const x of at) S.addPoint(hk, x, 0);
  const s2 = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: e1.id, face: 'end' }, sketch: hk });
  const h = P.addFeature(part, 'hole', { sketch: s2.id, kind: 'simple', d: 4, depth: 5, through: true });
  return { part, e: e1.id, h: h.id };
};

/** { asm, joint, crank, block }. blockAt: [x, y, z] mm to place the block (null = no block). The crank is 60 mm from hole to hole. */
export function crankAssembly(blockAt = null) {
  const asm = A.newAssembly('Crank');
  const base = bar('Base', [0]), arm = bar('Crank', [0, 60]);
  const ib = A.insertPart(asm, base.part), ic = A.insertPart(asm, arm.part);
  const joint = A.addJoint(asm, 'revolute', { inst: ib.id, plane: { kind: 'face', feature: base.e, face: 'end' }, axis: { feature: base.h, index: 0 } },
    { inst: ic.id, plane: { kind: 'face', feature: arm.e, face: 'start' }, axis: { feature: arm.h, index: 0 } }, { angle: 0 });
  joint.limits = { min: -90, max: 90 };
  joint.name = 'Crank pivot';
  const block = blockAt ? A.insertPart(asm, bar('Block', [0]).part, { place: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, blockAt[0], blockAt[1], blockAt[2], 1] }) : null;
  return { asm, joint, crank: ic, block };
}

/** MW.1383: a chain of bars on a fixed one, each turning on the hole of the one before; `lengths` mm hole to hole. close = true joins the last back (a four-bar loop). */
export function barChain(lengths = [60, 50], { close = false, density = 2.7, reversed = false } = {}) {
  const asm = A.newAssembly('Arm');
  const base = bar('Base', [0, 80]);
  let prev = { ...A.insertPart(asm, base.part), bar: base, at: 0 };
  const first = prev;
  const names = ['Shoulder', 'Elbow', 'Wrist'];
  const end = (b, i, face) => ({ inst: i, plane: { kind: 'face', feature: b.e, face } });
  const parts = [prev];
  lengths.forEach((len, n) => {
    const arm = bar(['Upper', 'Fore', 'Hand'][n], [0, len]);
    const inst = A.insertPart(asm, arm.part);
    const a = { ...end(prev.bar, prev.id, 'end'), axis: { feature: prev.bar.h, index: prev.at } };
    const b = { ...end(arm, inst.id, 'start'), axis: { feature: arm.h, index: 0 } };
    const j = reversed ? A.addJoint(asm, 'revolute', b, a, { angle: 0 }) : A.addJoint(asm, 'revolute', a, b, { angle: 0 });
    j.name = names[n];
    prev = { ...inst, bar: arm, at: 1 };
    parts.push(prev);
  });
  if (close) {
    const j = A.addJoint(asm, 'revolute', { ...end(prev.bar, prev.id, 'end'), axis: { feature: prev.bar.h, index: 1 } }, { ...end(base, first.id, 'start'), axis: { feature: base.h, index: 1 } }, { angle: 0 });
    j.name = 'Closing';
  }
  if (density) for (const p of Object.values(asm.parts)) p.material = { name: 'Aluminum', density };
  return { asm, parts };
}

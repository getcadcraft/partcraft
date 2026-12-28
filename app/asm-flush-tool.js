/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program, not shown to the person (AGENTS-SPEC §5). */
/**
 * asm-flush-tool.js — 0.16 MW.1592: an assistant joins two named faces of two placed parts (Flush, Faces level, Center the faces
 * or an ordinary joint). DOM-free; the window (agents.js) runs it. The geometry is the app's own (assembly.js, asm-inplace.js).
 *
 *   FLUSH_TOOL_DEFS: [{ name, group: 'edit', title, description, inputSchema, exec(ctx, args) }]
 *   ctx = { prefix, asm(): Promise<assembly>, liveAsm(), world(), builds(), commit(label, fn), rebuild?() }
 */
import * as A from './assembly.js';
import { flushFit } from './asm-inplace.js';
import { refForName } from './brep.js';

const bad = (m) => { throw new Error(m); };
const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const END = obj({ part: { type: 'string', maxLength: 120, description: 'A placed part: its id or exact name (assembly_describe).' }, face: { type: 'string', maxLength: 200, description: 'A flat face of it: a face name such as "f2.end", or a handle such as "F3" from faces_list of that part.' } }, ['part', 'face']);
const KINDS = ['planar', 'rigid', 'revolute', 'slider', 'cylindrical', 'ball', 'pinslot'];

function instOf(asm, ref) {
  const s = String(ref ?? '');
  const byId = asm.instances.find((i) => i.id === s);
  if (byId) return byId;
  const named = asm.instances.filter((i) => i.name === s);
  if (named.length === 1) return named[0];
  return bad(named.length ? 'More than one part is called "' + s + '": use its id from assembly_describe.' : 'There is no part "' + s + '" in the assembly. assembly_describe lists the ids and names.');
}

function endOf(asm, builds, side, which) {
  if (!side || typeof side !== 'object') bad(which + ' needs { part, face }.');
  const inst = instOf(asm, side.part), build = builds.get(inst.part), s = String(side.face ?? '');
  const h = /^F(\d{1,6})$/.exec(s);
  const face = h ? build?.faces?.[+h[1]] : null;
  if (h && !(face?.type === 'plane' && face.name)) bad(which + ': ' + s + ' is not a named flat face of ' + inst.name + '.');
  const end = { inst: inst.id, plane: refForName(h ? face.name : s) };
  try { A.mateFrame(end, build, asm.parts[inst.part].part); } catch { bad(which + ': ' + inst.name + ' has no flat face "' + s + '".'); }
  return end;
}

export const FLUSH_TOOL_DEFS = [
  { name: 'assembly_joint', group: 'edit', title: 'Join two faces', untrusted: true,
    description: 'Make one joint between a flat face of one placed part (a) and a flat face of another (b) in the open assembly; b moves unless it is already held. kind: planar (default), rigid, revolute, slider, cylindrical, ball or pinslot. For planar only: flush (default true) turns the moving part the least it can until the faces oppose and then moves it straight onto the other face, so it does not slide sideways; level does the same with both faces pointing the same way (on one plane); center keeps the middles of the two faces together, also after a part is edited. With flush false and level false the joint starts at the face origins. One undo step. assembly_describe then lists the joint.',
    inputSchema: obj({ a: { ...END, description: 'The first end.' }, b: { ...END, description: 'The second end.' },
      kind: { type: 'string', enum: KINDS, description: 'Joint kind (default planar).' },
      flush: { type: 'boolean', description: 'planar: bring the faces together without sliding sideways (default true).' },
      level: { type: 'boolean', description: 'planar: faces point the same way, on one plane.' },
      center: { type: 'boolean', description: 'planar: keep the middles of the faces together.' } }, ['a', 'b']),
    async exec(ctx, args) {
      const asm = await ctx.asm(), builds = ctx.builds(), kind = args.kind || 'planar';
      const planar = kind === 'planar';
      if (!KINDS.includes(kind)) bad('Unknown kind.');
      if (!planar && (args.flush || args.level || args.center)) bad('flush, level and center are for a planar joint.');
      const a = endOf(asm, builds, args.a, 'a'), b = endOf(asm, builds, args.b, 'b');
      if (a.inst === b.inst) bad('The two faces must be on two different parts.');
      const level = !!args.level, flush = planar && (level || args.flush !== false);
      let values = {};
      if (flush) {
        const fit = flushFit(asm, builds, ctx.world(), a, b, { level });
        if (!fit) bad('A planar joint cannot hold these two faces.');
        const { mover: _mover, ...v } = fit;
        values = { ...v, level };
      }
      if (args.center) { a.center = true; b.center = true; values = { ...values, dx: 0, dy: 0 }; }
      let made = null;
      const label = ctx.prefix + 'join two faces';
      ctx.commit(label, () => { made = A.addJoint(ctx.liveAsm(), kind, a, b, values); });
      await ctx.rebuild?.();
      const problem = ctx.problems?.().find((p) => p.joint === made.id)?.message;
      return { done: 'made', joint: { id: made.id, name: made.name, type: made.type, ...(made.level ? { level: true } : {}), ...(A.centeredFaces(made) ? { centered: true } : {}) }, ...(problem ? { problem } : {}), undo: label };
    } },
];

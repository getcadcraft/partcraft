/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program, not shown to the person (AGENTS-SPEC §5). */
/**
 * asm-drag-tools.js — 0.14 MW.455: an assistant moves a point of a part to coordinates; the joints pose the mechanism (DOM-free).
 * The window (agents.js) runs this; the solve is asm-drag-solve.js movePointTo, the same code as the panel's Move point button.
 *
 *   POSE_TOOL_DEFS: [{ name, group: 'edit', title, description, inputSchema, exec(ctx, args) }]
 *   preview(ctx, args): the same answer with nothing changed and no undo step (the assistant's preview).
 *   ctx = { prefix, asm(): Promise<assembly>, liveAsm(), builds(): Map, commit(label, fn): one undo step, rebuild?(): Promise }
 */
import * as D from './asm-drag-solve.js';
import { placeAll, dofOf } from './assembly.js';
import * as V from './vec.js';

const bad = (m) => { throw new Error(m); };
const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const XYZ = (description) => ({ type: 'array', items: { type: 'number', minimum: -1e7, maximum: 1e7 }, minItems: 3, maxItems: 3, description });
const r6 = (v) => Math.round(v * 1e6) / 1e6;

export const POSE_TOOL_DEFS = [
  { name: 'assembly_move_point', group: 'edit', title: 'Move a point of a part by its joints', untrusted: false,
    description: 'Pose a mechanism in the open assembly: move one point of a jointed part to coordinates. Every free joint between the part and the grounded part takes the value that brings the point there, inside its limits; closed loops stay closed; pinned joints keep their values. One undo step. When the place cannot be reached the nearest pose is kept and offByMm says how far off it is. Refused for the grounded part, a pattern or mirror copy, a part with no joint and a mechanism whose joints are all pinned. Contact sets do not stop it (check with assembly_clashes). Parts, joints and positions: assembly_describe.',
    inputSchema: obj({
      part: { type: 'string', maxLength: 120, description: 'The part to move: its id (like "i3") or exact name.' },
      to: XYZ('Where the point should go: X, Y, Z in mm, in the assembly\'s axes.'),
      point: XYZ('The point of the part that is moved, in mm in the part\'s own axes (default 0, 0, 0: the part\'s origin, whose position assembly_describe gives).'),
    }, ['part', 'to']),
    async preview(ctx, a) {
      const asm = await ctx.asm();
      const copy = JSON.parse(JSON.stringify(asm));   // the solve and the answer on a copy: the open assembly is not touched
      const { undo, ...r } = await this.exec({ prefix: ctx.prefix, asm: async () => copy, builds: ctx.builds, commit: (l, fn) => fn() }, a);
      return r;
    },
    async exec(ctx, a) {
      const asm = await ctx.asm();
      const ref = String(a.part ?? '');
      const hits = asm.instances.filter((i) => i.id === ref);
      if (!hits.length) hits.push(...asm.instances.filter((i) => i.name === ref));
      if (hits.length !== 1) bad(hits.length ? 'More than one part is called "' + ref + '": use its id from assembly_describe.' : 'There is no part "' + ref + '" in the assembly. assembly_describe lists the ids and names.');
      const inst = hits[0];
      const xyz = (v, what) => (Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n)) ? v : bad(what + ' needs three numbers [x, y, z] in mm.'));
      const to = xyz(a.to, 'to'), local = a.point === undefined ? [0, 0, 0] : xyz(a.point, 'point');
      if (inst === asm.instances[0]) bad('That part is the grounded one: it does not move.');
      if (inst.pat || inst.mir || inst.hs) bad('That part is a pattern, mirror or repeated copy: move the part it follows.');
      const builds = ctx.builds();
      const path = D.pathJoints(asm, builds, placeAll(asm, builds, { solve: false }).world, inst.id);
      if (!path || !asm.joints.some((j) => j.a.inst === inst.id || j.b.inst === inst.id)) bad('No chain of joints leads from "' + inst.name + '" to the grounded part.');
      if (!path.some((j) => !D.isPinned(asm, j.id) && dofOf(j).length)) bad('Every joint that moves "' + inst.name + '" is pinned (or has no value): unpin one first.');
      const ans = D.movePointTo(asm, builds, { inst: inst.id, local, target: to });
      if (ans.error || !ans.unknowns) bad('No joint on the way to "' + inst.name + '" is free to move it.');
      const label = ctx.prefix + 'move a point';
      const before = new Map(asm.joints.map((j) => [j.id, JSON.stringify(dofOf(j).map((k) => r6(j[k] || 0)))]));
      const live = () => (ctx.liveAsm ? ctx.liveAsm() : asm);
      const moves = [...ans.values].some(([id, o]) => { const j = asm.joints.find((x) => x.id === id); return j && Object.entries(o).some(([k, v]) => Math.abs((j[k] || 0) - v) > 1e-9); });
      if (moves) { ctx.commit(label, () => { D.applyDragValues(live(), ans); }); if (ctx.rebuild) await ctx.rebuild(); }
      const now = live();
      const at = V.applyMat(placeAll(now, ctx.builds()).world.get(inst.id), local);
      const off = V.len(V.sub(to, at));
      const reached = off <= 1e-3;
      return {
        reached, offByMm: r6(off), point: at.map(r6), undo: moves ? label : undefined,
        message: reached ? 'The point is at the place asked for.' : 'Cannot be reached: the nearest pose is shown, off by ' + r6(off) + ' mm.',
        joints: now.joints.filter((j) => before.get(j.id) !== JSON.stringify(dofOf(j).map((k) => r6(j[k] || 0))))
          .map((j) => ({ id: j.id, name: j.name, ...Object.fromEntries(dofOf(j).map((k) => [k, r6(j[k] || 0)])) })),
        atLimit: ans.atLimit,
      };
    } },
];

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cs-lib-asm.js — the calls a script makes to build a whole sub-assembly (0.16 MW.1669). DOM-free: script worker and Node.
 * The calls only RECORD plain data on the run (runtime.asm); nothing here touches an assembly. asm-gen.js turns the record into parts
 * and joints. The same calls work in every language (CraftScript by name; Lua, Python and TypeScript as cs.name or name).
 *
 *   asm_part(key, name)                        a part; the calls below give it bodies (coordinates of the part, mm)
 *   asm_box(key, [x y z], [w h d])             a box from its low corner
 *   asm_cylinder(key, [x y z], 'x'|'y'|'z', radius, length)     from the centre of one end
 *   asm_prism(key, [x y z], points, depth)     the outline (n×2, relative to the corner, in x y) pushed depth along z
 *   asm_mesh(key, mesh)                        any mesh the other calls make
 *   asm_copy(source_key, key)                  the same part again (one line in the parts list)
 *   asm_place(key, [x y z], [rx ry rz])        where it stands in the sub-assembly (turns in degrees, x then y then z)
 *   asm_joint(kind, key, a, b, 'at', P, 'axis', N, 'min', m, 'max', M, 'value', v, 'of', 'a'|'b', 'atB', Q)
 *       kind: fixed hinge slider cylindrical planar ball pinslot; P = [x y z] (in the sub-assembly, or the part's with 'of') or a
 *       face / edge of part a ('left' 'right' 'bottom' 'top' 'back' 'front' 'center'; an edge is two faces: 'left front')
 *   asm_couple(type, driver_joint_key, driven_joint_key, 'za', n, 'zb', n, 'diameter', d, 'lead', l, 'reverse', 1)
 *
 * A KEY names a thing for good: a later run that gives the same key means the same part or joint (and keeps its place in the assembly).
 */
import { registerBuiltin } from './cs-runtime.js';
import { CsError, typeOf, isTensor, describe } from './cs-values.js';
import { gw } from './asm-gen-words.js';

export const MAX_ASM_PARTS = 200, MAX_ASM_BODIES = 2000, MAX_ASM_JOINTS = 200;
export const KEY_RE = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,39}$/;
export const JOINT_KINDS = { fixed: 'rigid', rigid: 'rigid', hinge: 'revolute', revolute: 'revolute', slider: 'slider', cylindrical: 'cylindrical', planar: 'planar', ball: 'ball', pinslot: 'pinslot' };
export const FACES = ['left', 'right', 'bottom', 'top', 'back', 'front', 'center'];
export const COUPLE_KINDS = ['gear', 'rack', 'screw'];

const fail = (key, params) => { throw new CsError(gw('mw1669.err.' + key, params)); };
const record = (ctx) => (ctx.runtime.asm ||= { parts: [], places: {}, joints: [], couplings: [], bodies: 0, keys: new Set(), jkeys: new Set() });
const text = (v, what) => (typeof v === 'string' ? v : fail('text', { what }));
const number = (v, what) => {
  const n = typeof v === 'number' ? v : typeof v === 'boolean' ? Number(v) : isTensor(v) && v.data.length === 1 ? v.data[0] : null;
  if (n === null || !Number.isFinite(n) || Math.abs(n) > 1e6) fail('number', { what });
  return n;
};
const positive = (v, what) => { const n = number(v, what); if (!(n > 0)) fail('positive', { what }); return n; };
const vec = (v, what, len = 3) => {
  if (!isTensor(v) || v.data.length !== len) fail('vector', { what, n: len, got: describe(v) });
  return Array.from(v.data, (x) => (Number.isFinite(x) && Math.abs(x) <= 1e6 ? x : fail('number', { what })));
};
const keyOf = (v, what) => { const k = text(v, what); if (!KEY_RE.test(k)) fail('key', { key: k.slice(0, 50) }); return k; };
const partOf = (ctx, v, call) => {
  const k = keyOf(v, call);
  const p = record(ctx).parts.find((x) => x.key === k);
  return p || fail('no_part', { key: k });
};
const newPartRec = (ctx, key, name) => {
  const r = record(ctx);
  if (r.keys.has(key)) fail('dup', { key });
  if (r.parts.length >= MAX_ASM_PARTS) fail('many_parts', { max: MAX_ASM_PARTS });
  r.keys.add(key);
  const p = { key, name, bodies: [] };
  r.parts.push(p);
  return p;
};
const addBody = (ctx, p, body) => {
  const r = record(ctx);
  if (++r.bodies > MAX_ASM_BODIES) fail('many_bodies', { max: MAX_ASM_BODIES });
  if (p.copyOf) fail('copy_body', { key: p.key });
  p.bodies.push(body);
};

const def = (name, fn, args) => registerBuiltin(name, fn, { args, module: 'assembly', doc: () => gw('script.doc.' + name) });

def('asm_part', (a, ctx) => {
  const key = keyOf(a[0], 'asm_part');
  const name = a.length > 1 ? text(a[1], 'name').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 60) : '';
  newPartRec(ctx, key, name || key);
  record(ctx).current = key;   // TypeScript `part` calls from here on are steps of this part
  return key;
}, 'key, name');
def('asm_box', (a, ctx) => {
  const p = partOf(ctx, a[0], 'asm_box');
  const at = vec(a[1], 'corner'), size = vec(a[2], 'size');
  if (size.some((v) => !(v > 0.001))) fail('positive', { what: 'size' });
  addBody(ctx, p, { kind: 'box', at, size });
  return p.key;
}, 'key, corner, size');
def('asm_cylinder', (a, ctx) => {
  const p = partOf(ctx, a[0], 'asm_cylinder');
  const axis = text(a[2], 'axis').toLowerCase();
  if (!['x', 'y', 'z'].includes(axis)) fail('axis_name', {});
  addBody(ctx, p, { kind: 'cyl', at: vec(a[1], 'center'), axis, r: positive(a[3], 'radius'), len: positive(a[4], 'length') });
  return p.key;
}, 'key, center, axis, radius, length');
def('asm_prism', (a, ctx) => {
  const p = partOf(ctx, a[0], 'asm_prism');
  const at = vec(a[1], 'corner'), m = a[2];
  if (!isTensor(m) || m.shape.length !== 2 || m.shape[1] !== 2 || m.shape[0] < 3 || m.shape[0] > 500) fail('points', {});
  const n = m.shape[0];
  const pts = [];
  for (let i = 0; i < n; i++) pts.push([number(m.data[i], 'points'), number(m.data[i + n], 'points')]);   // column-major
  addBody(ctx, p, { kind: 'prism', at, pts, depth: positive(a[3], 'depth') });
  return p.key;
}, 'key, corner, points, depth');
def('asm_mesh', (a, ctx) => {
  const p = partOf(ctx, a[0], 'asm_mesh');
  const v = a[1], m = v && typeOf(v) === 'model' ? v.mesh : v;
  if (!m || typeOf(m) !== 'mesh' || m.kind !== 'tri') fail('mesh', {});
  if (m.nodes.length > 600000) fail('mesh', {});
  addBody(ctx, p, { kind: 'mesh', nodes: Array.from(m.nodes.data || m.nodes), elems: Array.from(m.elems.data || m.elems) });
  return p.key;
}, 'key, mesh');
def('asm_copy', (a, ctx) => {
  const src = partOf(ctx, a[0], 'asm_copy');
  const key = keyOf(a[1], 'asm_copy');
  const p = newPartRec(ctx, key, src.name);
  p.copyOf = src.copyOf || src.key;
  return key;
}, 'source_key, key');
def('asm_place', (a, ctx) => {
  const p = partOf(ctx, a[0], 'asm_place');
  record(ctx).places[p.key] = { at: vec(a[1], 'position'), turn: a.length > 2 ? vec(a[2], 'turn') : [0, 0, 0] };
  return p.key;
}, 'key, position, turn');

/** 'name', value pairs after the fixed arguments. */
function pairs(a, from, allowed, call) {
  const out = {};
  for (let i = from; i < a.length; i += 2) {
    const k = text(a[i], call).toLowerCase();
    const name = allowed.find((x) => x.toLowerCase() === k);
    if (!name || i + 1 >= a.length) fail('option', { call, name: k });
    out[name] = a[i + 1];
  }
  return out;
}
const pointSpec = (v, what) => {
  if (typeof v !== 'string') return vec(v, what);
  const w = v.toLowerCase().split(/\s+/).filter(Boolean);
  if (!w.length || w.length > 2 || w.some((x) => !FACES.includes(x))) fail('face', { face: v.slice(0, 30) });
  return w.join(' ');
};
def('asm_joint', (a, ctx) => {
  const kind = text(a[0], 'kind').toLowerCase();
  if (kind === 'tangent') fail('tangent', {});
  const type = JOINT_KINDS[kind];
  if (!type) fail('kind', { kind, list: Object.keys(JOINT_KINDS).join(', ') });
  const key = keyOf(a[1], 'asm_joint');
  const pa = partOf(ctx, a[2], 'asm_joint'), pb = partOf(ctx, a[3], 'asm_joint');
  if (pa === pb) fail('same_part', { key });
  const r = record(ctx);
  if (r.jkeys.has(key)) fail('dup', { key });
  if (r.joints.length >= MAX_ASM_JOINTS) fail('many_joints', { max: MAX_ASM_JOINTS });
  const o = pairs(a, 4, ['at', 'atB', 'axis', 'min', 'max', 'value', 'offset', 'of'], 'asm_joint');
  if (o.at === undefined) fail('no_at', { key });
  const j = { type, key, a: pa.key, b: pb.key, at: pointSpec(o.at, 'at') };
  if (o.atB !== undefined) j.atB = pointSpec(o.atB, 'atB');
  if (o.axis !== undefined) { j.axis = vec(o.axis, 'axis'); if (!(Math.hypot(...j.axis) > 1e-9)) fail('axis_zero', {}); }
  if (o.of !== undefined) { j.of = text(o.of, 'of').toLowerCase(); if (j.of !== 'a' && j.of !== 'b') fail('of', {}); }
  for (const k of ['min', 'max', 'value', 'offset']) if (o[k] !== undefined) j[k] = number(o[k], k);
  if ((j.min === undefined) !== (j.max === undefined) || j.min > j.max) fail('limits', { key });
  r.jkeys.add(key);
  r.joints.push(j);
  return key;
}, "kind, key, part_a, part_b, 'at', point, 'axis', direction, 'min', m, 'max', M");
def('asm_couple', (a, ctx) => {
  const type = text(a[0], 'type').toLowerCase();
  if (!COUPLE_KINDS.includes(type)) fail('couple_kind', { list: COUPLE_KINDS.join(', ') });
  const r = record(ctx);
  const driver = keyOf(a[1], 'asm_couple'), driven = keyOf(a[2], 'asm_couple');
  for (const k of [driver, driven]) if (!r.jkeys.has(k)) fail('no_joint', { key: k });
  const o = pairs(a, 3, ['za', 'zb', 'diameter', 'lead', 'reverse'], 'asm_couple');
  const c = { type, driver, driven };
  for (const k of ['za', 'zb', 'diameter', 'lead']) if (o[k] !== undefined) c[k] = positive(o[k], k);
  if (o.reverse !== undefined && number(o.reverse, 'reverse')) c.reverse = true;
  if (r.couplings.length >= 50) fail('many_joints', { max: 50 });
  r.couplings.push(c);
  return driven;
}, "type, driver_joint, driven_joint, 'za', n, 'zb', n");

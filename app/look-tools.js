/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program, not shown to the person (AGENTS-SPEC §5). */
/**
 * look-tools.js — an assistant checks its own work (0.14 MW.253): measure in the part, and ask an assembly what is in it, how
 * it is joined and what collides. DOM-free; read-only: nothing here changes a part or an assembly.
 *
 *   LOOK_TOOL_DEFS            [measure] — the window (agents.js) and the headless core (tools/cli/headless/tools.mjs) run the same
 *   measureOf(regen, a, b?)   one thing's sizes, or two things' distance, angle and gaps. The math is measure.js, the Measure tool's.
 *   describeAssembly(asm, place, { offset, limit })   place = assembly.js placeAll's answer (world matrices, problems)
 *   assemblyClashes(asm, builds, world, M)            assembly.js interference (the app's Clash check) behind its filters
 */
import * as ME from './measure.js';
import * as MP from './measure-points.js';   // MW.1252
import * as A from './assembly.js';
import { checkClearance, viewClearance, clearanceOf, goodGap, closestPoints, MAX_GAP } from './asm-clearance.js';   // 0.14 MW.174
import { nearParts } from './asm-near.js';   // 0.16 MW.1196
import { stateMatches } from './asm-states.js';
import { ToolError } from './host.js';

const bad = (message) => { throw new ToolError('failed', message); };
/** Rounded as the Measure panel shows it: 4 decimals (angles 6), no −0. */
const num = (v, dp = 4) => (typeof v === 'number' && Number.isFinite(v) ? Number(v.toFixed(dp)) || 0 : null);
const vec = (p, dp = 4) => p.map((v) => num(v, dp));
const MAX_PAIRS = 4e7;   // facet pairs the nearest-distance search looks at before it would hold the window for too long

// ---------------------------------------------------------------- measure

const WHAT = 'A face: a handle ("F3") or name ("f2.end") from faces_list, or its ref { name, at }. An edge: a handle ("E7") from edges_list, or its ref { faces: [name, name], at }. A point: [x, y, z] in mm (model Y up), such as an edge\'s from or to.';
const HINT = ' faces_list and edges_list give the handles and names; handles are valid until the next edit.';

const nearestOf = (list, indices, at) => {
  if (!Array.isArray(at)) return indices.length === 1 ? indices[0] : -2;
  let best = -1, bd = Infinity;
  for (const i of indices) { const p = list[i].at, d = Math.hypot(p[0] - at[0], p[1] - at[1], p[2] - at[2]); if (d < bd) { bd = d; best = i; } }
  return best;
};

/** What the assistant named → a Measure pick ({ kind, index?, local }) of the current build. */
function pickOf(regen, v, which) {
  const faces = regen.faces || [], edges = regen.edges || [];
  const gone = () => bad(which + ': there is no such face or edge in the current build (' + JSON.stringify(v).slice(0, 80) + ').' + HINT);
  const face = (i) => (faces[i] ? { kind: 'face', index: i, local: faces[i].at, handle: 'F' + i } : gone());
  const edge = (i) => (edges[i] ? { kind: 'edge', index: i, at: edges[i].at, local: edges[i].at, handle: 'E' + i } : gone());
  const named = (list, indices, at, make, letter) => {
    if (!indices.length) return gone();
    const i = nearestOf(list, indices, at);
    if (i === -2) bad(which + ': several have that name (' + indices.slice(0, 12).map((k) => letter + k).join(', ') + '). Give one handle, or the ref with its at point.');
    return make(i);
  };
  const all = (list, test) => list.reduce((out, x, i) => { if (x && test(x)) out.push(i); return out; }, []);
  const edgeName = (e) => [...(e.faces || [])].sort().join('|');
  if (Array.isArray(v)) {
    if (v.length !== 3 || !v.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 1e9)) bad(which + ': a point is [x, y, z] in millimeters.');
    return { kind: 'point', local: [...v] };
  }
  if (typeof v === 'string') {
    const h = /^([FE])(\d{1,6})$/.exec(v);
    if (h) return h[1] === 'F' ? face(+h[2]) : edge(+h[2]);
    const f = all(faces, (x) => x.name === v);
    if (f.length) return named(faces, f, null, face, 'F');
    return named(edges, v.includes('|') ? all(edges, (e) => edgeName(e) === v.split('|').sort().join('|')) : [], null, edge, 'E');
  }
  if (v && typeof v === 'object') {
    if (typeof v.name === 'string' && !Array.isArray(v.faces)) return named(faces, all(faces, (x) => x.name === v.name), v.at, face, 'F');
    if (Array.isArray(v.faces) && v.faces.length === 2) { const key = [...v.faces].sort().join('|'); return named(edges, all(edges, (e) => edgeName(e) === key), v.at, edge, 'E'); }
  }
  return bad(which + ': ' + WHAT);
}

function boxOf(geometry) {
  if (!geometry.pts.length) return null;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of geometry.pts) for (let k = 0; k < 3; k++) { if (p[k] < lo[k]) lo[k] = p[k]; if (p[k] > hi[k]) hi[k] = p[k]; }
  return { min: vec(lo), max: vec(hi), size: vec(hi.map((h, k) => h - lo[k])) };
}

/** One pick's facts, in the assistant's words. */
function factsOf(regen, pick, info, geometry) {
  if (pick.kind === 'point') return { kind: 'point', point: vec(info.p) };
  const out = { kind: pick.kind, handle: pick.handle, name: pick.kind === 'edge' ? (regen.edges[pick.index].faces || []).join('|') : info.name, type: info.type };
  if (info.area !== undefined) out.area = num(info.area);
  if (info.length !== undefined) out.length = num(info.length);
  if (info.r !== undefined) Object.assign(out, { radius: num(info.r), diameter: num(2 * info.r) });
  if (info.centre) out.center = vec(info.centre);
  if (info.n) out.normal = vec(info.n, 6);
  if (info.dir) out.direction = vec(info.dir, 6);
  if (info.axisLine) out.axis = { origin: vec(info.axisLine.o), direction: vec(info.axisLine.d, 6) };
  const box = boxOf(geometry);
  if (box) out.box = box;
  return out;
}

/** → { units, a, b?, between? } for one or two things of a built part. */
export function measureOf(regen, a, b) {
  if (!regen?.mesh) bad('The part has no solid yet.');
  if (!regen.faces || !regen.edges) bad('This build has no named faces and edges to measure.');
  const picks = [pickOf(regen, a, 'a'), ...(b === undefined || b === null ? [] : [pickOf(regen, b, 'b')])];
  const infos = picks.map((p) => ME.info(regen, p));
  const geos = picks.map((p) => ME.geometryOf(regen, p));
  const out = { units: 'mm, degrees; model Y up', a: factsOf(regen, picks[0], infos[0], geos[0]) };
  if (picks.length < 2) return out;
  out.b = factsOf(regen, picks[1], infos[1], geos[1]);
  out.between = betweenOf(picks, infos, geos);
  return out;
}

/** 0.16 MW.1252: the rows of Points against a body. body: a body's id, name or number (1 = the first); exact(faces, points)
 *  → the exact worker's distances, or null. */
export async function pointsOf(regen, part, { points, body } = {}, exact = null) {
  if (!regen?.mesh) bad('The part has no solid yet.');
  if (!Array.isArray(points) || !points.length || !points.every((p) => Array.isArray(p) && p.length === 3 && p.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 1e9))) bad('points: a list of [x, y, z] in millimeters.');
  if (points.length > MP.MAX_POINTS) bad('points: at most ' + MP.MAX_POINTS + ' at a time.');
  const bodies = MP.bodiesOf(part, regen);
  const names = () => bodies.map((b, i) => (i + 1) + ' "' + b.name + '" (' + b.id + ')').join(', ');
  const found = body === undefined || body === null ? (bodies.length === 1 ? bodies[0] : null)
    : typeof body === 'number' ? bodies[body - 1] : bodies.find((b) => b.id === body) || bodies.find((b) => b.name === body);
  if (!found) bad('body: give one of ' + (names() || 'the bodies (there is none)') + '.');
  let dist = null;
  if (exact) { try { dist = await exact(MP.facesOf(regen, found.tris), points); } catch { dist = null; } }
  const rows = MP.signedDistances(regen, points, { tris: found.tris, exact: dist });
  return { units: 'mm; distance is negative inside the body; model Y up', body: { id: found.id, name: found.name },
    points: rows.map((r) => ({ point: vec(r.p), distance: num(r.d), where: r.d === 0 ? 'surface' : r.inside ? 'inside' : 'outside', nearest: vec(r.near), ...(r.approximate ? { approximate: true } : {}) })) };
}

/** The figures between two picks (the part tool's and the assembly tool's alike). */
function betweenOf(picks, infos, geos) {
  const [pa, pb] = picks, points = ME.isPointPick(pa) && ME.isPointPick(pb);
  const size = (g) => g.pts.length + g.segs.length + g.tris.length;
  if (!points && size(geos[0]) * size(geos[1]) > MAX_PAIRS) bad('These two are too finely divided to search for the nearest distance. Measure edges or points of them instead.');
  const r = ME.pair({ ...pa, geometry: geos[0] }, { ...pb, geometry: geos[1] }, infos[0], infos[1]);
  const t = {};
  if (r.distance !== undefined && Number.isFinite(r.distance)) {
    Object.assign(t, { distance: num(r.distance), method: r.method, delta: vec(r.delta), closest: [vec(r.p1), vec(r.p2)] });
    const curved = infos.some((i) => (i.kind === 'face' && i.type !== 'plane') || (i.kind === 'edge' && i.type !== 'line'));
    if (r.method === 'facets' && curved) t.note = 'Curved faces and edges are measured on their facets: the distance is approximate.';
  }
  if (r.angle !== undefined) t.angle = num(r.angle, 6);
  if (r.planeGap !== undefined) t.planeGap = num(r.planeGap);
  if (r.centre !== undefined) t.centerToCenter = num(r.centre);
  if (r.axisGap !== undefined) t.axisToAxis = num(r.axisGap);
  if (r.round) Object.assign(t, { nearest: num(r.round.nearest), centerDistance: num(r.round.centre), farthest: num(r.round.farthest) });   // MW.1252
  return t;
}

const THING = { type: ['string', 'object', 'array'], maxLength: 400, maxItems: 3, items: { type: 'number' } };
export const LOOK_TOOL_DEFS = [
  { name: 'measure', group: 'read', untrusted: true, title: 'Measure faces, edges and points',
    description: 'Measure in the built part, as the Measure tool does. a alone: its area or length, radius and diameter if round, normal or direction, and bounding box. With b too: the least distance and the closest points, the angle (between two flat faces: between their outward normals, 0 to 180 degrees, so opposite faces of a block read 180; edges and axes: 0 to 90), the gap between parallel planes, center to center for circles, axis to axis for parallel round faces; for two round things with parallel axes also nearest, centerDistance and farthest (square to the axes). With points instead of a: how far each point lies inside (negative) or outside a body and the nearest point on it. Millimeters and degrees. Changes nothing.',
    inputSchema: { type: 'object', additionalProperties: false, properties: { a: { ...THING, description: WHAT }, b: { ...THING, description: 'The second thing, given the same ways. Leave it out to size a alone.' }, points: { type: 'array', maxItems: MP.MAX_POINTS, items: { type: 'array', minItems: 3, maxItems: 3, items: { type: 'number' } }, description: 'Points [x, y, z] in mm (model Y up) to test against a body.' }, body: { type: ['string', 'number'], description: 'With points: the body by id, name or number (1 is the first). Leave out when there is one body.' } } },
    exec: async (ctx, args) => {
      ctx.check?.(); await ctx.built();
      if (args.points !== undefined) return pointsOf(ctx.regen(), ctx.part?.(), args, ctx.exactPoints || null);
      if (args.a === undefined || args.a === null) bad('Give a (and b), or points.');
      return measureOf(ctx.regen(), args.a, args.b);
    } },
];

// ---------------------------------------------------------------- the assembly

/** The rotation of a rigid column-major matrix as one turn: { angle (degrees, 0 to 180), axis }. */
export function turnOf(m) {
  const R = [[m[0], m[4], m[8]], [m[1], m[5], m[9]], [m[2], m[6], m[10]]];
  const s = [R[2][1] - R[1][2], R[0][2] - R[2][0], R[1][0] - R[0][1]];
  const sin = Math.hypot(...s) / 2, cos = (R[0][0] + R[1][1] + R[2][2] - 1) / 2;
  const angle = Math.atan2(sin, cos) * 180 / Math.PI;
  if (angle < 1e-7) return { angle: 0 };
  let axis;
  if (sin > 1e-6) axis = s.map((v) => v / (2 * sin));
  else {   // a half turn: the axis from the largest diagonal term
    const k = [0, 1, 2].reduce((b, i) => (R[i][i] > R[b][b] ? i : b), 0);
    const col = [0, 1, 2].map((i) => R[i][k] + (i === k ? 1 : 0)), L = Math.hypot(...col);
    axis = col.map((v) => v / L);
  }
  return { angle: num(angle, 6), axis: vec(axis, 6) };
}

function groupsOf(asm, id) {
  const chain = [];
  for (let g = (asm.subs || []).find((x) => x.id === id); g && chain.length < 32; g = (asm.subs || []).find((x) => x.id === g.parent)) chain.unshift(g);
  return chain;
}

export function describeAssembly(asm, place, { offset = 0, limit = 200 } = {}) {
  const about = { created: asm.created || null, description: asm.description || null };   // 0.16 MW.1490
  const free = A.freeIds(asm), world = place?.world;
  const names = new Map(asm.instances.map((i) => [i.id, i.name]));
  const joined = new Set(asm.joints.flatMap((j) => [j.a.inst, j.b.inst]));
  const counts = new Map();
  for (const i of asm.instances) counts.set(i.part, (counts.get(i.part) || 0) + 1);
  const sourceOf = (pid) => {
    const i = asm.instances.find((x) => x.part === pid), g = i?.sub ? groupsOf(asm, i.sub).pop() : null;
    if (g?.source) return g.source.linked ? { from: 'linked sub-assembly file', file: g.source.file || g.source.name } : { from: 'sub-assembly', name: g.source.name };
    return { from: asm.parts[pid].part?.stdPart ? 'standard part' : 'embedded in this assembly' };
  };
  const rows = asm.instances.slice(offset, offset + limit).map((i, k) => {
    const m = world?.get(i.id) || i.place;
    const ground = offset + k === 0;
    return { id: i.id, name: i.name, part: i.part, position: vec([m[12], m[13], m[14]]), turn: turnOf(m),
      held: ground ? 'fixed (the grounded first part)' : i.pat ? 'placed by a component pattern' : free.has(i.id) ? 'free' : joined.has(i.id) ? 'placed by joints' : 'placed with its sub-assembly',
      ...(i.hidden ? { hidden: true } : {}), ...(i.sub ? { sub: groupsOf(asm, i.sub).map((g) => g.name) } : {}) };
  });
  const end = (e) => ({ id: e.inst, name: names.get(e.inst) ?? null });
  const joints = asm.joints.slice(offset, offset + limit).map((j) => {
    const values = {}, limits = {};
    for (const key of [...A.dofOf(j), ...A.setupOf(j)]) values[key] = num(j[key] ?? 0, 6);
    for (const key of A.dofOf(j)) { const l = A.limitOf(j, key); if (l) limits[key] = { ...l }; }
    return { id: j.id, name: j.name, type: j.type, ...(j.level ? { level: true } : {}), ...(A.centeredFaces(j) ? { centered: true } : {}), a: end(j.a), b: end(j.b), values, ...(Object.keys(limits).length ? { limits } : {}) };
  });
  return { ...about,
    name: asm.name, units: 'mm, degrees; model Y up',
    counts: { parts: asm.instances.length, partDefinitions: Object.keys(asm.parts).length, joints: asm.joints.length },
    definitions: Object.entries(asm.parts).map(([pid, p]) => ({ part: pid, name: p.name, count: counts.get(pid) || 0, ...sourceOf(pid) })),
    parts: rows, joints,
    ...(asm.couplings?.length ? { couplings: asm.couplings.map((c) => ({ ...c, driver: { ...c.driver }, driven: { ...c.driven }, ...(c.points ? { points: c.points.length } : {}) })) } : {}),
    ...(asm.groups?.length ? { rigidGroups: asm.groups.map((g) => ({ id: g.id, name: g.name, parts: g.parts.map((id) => ({ id, name: names.get(id) ?? null })), jointsHeldByGroup: asm.joints.filter((j) => g.parts.includes(j.a.inst) && g.parts.includes(j.b.inst)).map((j) => j.id) })) } : {}),   // 0.14 MW.366: parts locked together move as one
    states: (asm.states || []).map((s) => ({ id: s.id, name: s.name, current: stateMatches(asm, s.id) })),
    problems: (place?.problems || []).slice(0, 50).map((p) => p.message),
    ...(offset + limit < Math.max(asm.instances.length, asm.joints.length) ? { next_offset: offset + limit } : {}),
  };
}

export function assemblyClashes(asm, builds, world, M, { limit = 500 } = {}) {
  if (!M || !world) bad('The assembly is still being built; try again in a moment.');
  let found;
  try { found = A.interference(asm, builds, world, M, { touch: true }); } catch (e) { bad('The clash check could not run: ' + (e?.message || e)); }
  const { shown, hidden } = A.filterClashes(asm, found);
  const names = new Map(asm.instances.map((i) => [i.id, i.name]));
  const row = (c) => ({ a: { id: c.a, name: names.get(c.a) }, b: { id: c.b, name: names.get(c.b) }, volume: num(c.volume), kind: c.kind });
  const clashes = shown.filter((c) => c.kind !== 'touch'), touching = shown.filter((c) => c.kind === 'touch');
  const skipped = asm.instances.filter((i) => !builds.get(i.part)?.mesh).map((i) => i.name);
  return {
    units: 'volume in mm³', checked: asm.instances.length - skipped.length,
    clashes: clashes.slice(0, limit).map(row),
    touching: touching.slice(0, limit).map((c) => ({ a: row(c).a, b: row(c).b })),
    total: { clashes: clashes.length, touching: touching.length },
    hiddenByFilters: hidden.length,
    ...(skipped.length ? { notChecked: skipped.slice(0, 50) } : {}),
  };
}

/** 0.14 MW.174: the app's Clearance check, shaped like assemblyClashes. gap omitted = the gap saved with the assembly. */
export function assemblyClearance(asm, builds, world, M, { gap, chosen = false, limit = 500 } = {}) {
  if (!M || !world) bad('The assembly is still being built; try again in a moment.');
  const c = clearanceOf(asm), g = gap ?? c.gap;
  if (!goodGap(g)) bad('gap is a number of mm above 0.');
  if (chosen && !c.pairs.length) bad('The assembly has no chosen pairs; leave chosen out to check every pair.');
  let found;
  try { found = checkClearance(asm, builds, world, M, chosen ? { pairs: c.pairs } : { gap: g }); } catch (e) { bad('The clearance check could not run: ' + (e?.message || e)); }
  const v = viewClearance(asm, found);
  const names = new Map(asm.instances.map((i) => [i.id, i.name]));
  const side = (id) => ({ id, name: names.get(id) });
  return {
    units: 'distance, gap and points in mm (model Y up)', ...(chosen ? {} : { gap: g }), checked: found.checked,
    pairs: v.rows.slice(0, limit).map((r) => ({ a: side(r.a), b: side(r.b), distance: num(r.distance), pointA: r.pointA && vec(r.pointA), pointB: r.pointB && vec(r.pointB), ...(chosen ? { gap: r.gap } : {}) })),
    touching: v.touching.slice(0, limit).map((r) => ({ a: side(r.a), b: side(r.b), kind: r.kind })),
    total: { pairs: v.rows.length, touching: v.touching.length },
    hiddenByFilters: v.hidden,
    ...(found.skipped.length ? { notChecked: found.skipped.slice(0, 50).map((id) => names.get(id)) } : {}),
  };
}

/** 0.16 MW.1196: Find nearby, the rows of the app's panel: every other part within `distance` mm of one part, nearest first (rows come from the Clearance check). */
export function assemblyNear(asm, builds, world, M, { part, distance, includeHidden = false, limit = 500 } = {}) {
  if (!M || !world) bad('The assembly is still being built; try again in a moment.');
  if (part === undefined || part === null || part === '') bad('part is the id or name of a placed part (assembly_describe lists them).');
  const key = String(part);
  let inst = asm.instances.find((i) => i.id === key);
  if (!inst) {
    const same = asm.instances.filter((i) => i.name === key);
    if (same.length > 1) bad(same.length + ' parts are named "' + key.slice(0, 60) + '"; give the id: ' + same.slice(0, 12).map((i) => i.id).join(', ') + '.');
    inst = same[0];
  }
  if (!inst) bad('there is no part "' + key.slice(0, 60) + '" in this assembly. assembly_describe lists the parts with their ids and names.');
  if (typeof distance !== 'number' || !(distance > 0)) bad('distance is a number of mm above 0.');
  const shown = includeHidden ? null : new Set(asm.instances.filter((i) => !i.hidden).map((i) => i.id));
  let r;
  try { r = nearParts(asm, builds, world, M, inst.id, distance, { only: shown }); } catch (e) { bad('Find nearby could not run: ' + (e?.message || e)); }
  if (r.error === 'toofar') bad('distance is at most ' + MAX_GAP + ' mm (the limit of the Clearance check).');
  if (r.error) bad('distance is a number of mm above 0.');
  return {
    units: 'distance and points in mm (model Y up); the distance is the gap between surfaces', part: { id: inst.id, name: inst.name }, distance, checked: r.checked,
    near: r.rows.slice(0, limit).map((x) => ({ id: x.id, name: x.name, distance: num(x.distance), touching: x.touching, pointA: x.pointA && vec(x.pointA), pointB: x.pointB && vec(x.pointB) })),
    total: r.rows.length,
    ...(r.skipped.length ? { notChecked: r.skipped.slice(0, 50) } : {}),
  };
}

// ---------------------------------------------------------------- 0.16 MW.1133: measure between things of two placed parts

const SIDE = 'A side is { part, thing } (the part\'s id or name; thing a face or edge name or handle, or [x, y, z] in that part\'s own coordinates; leave thing out for the whole part), or [x, y, z] in assembly coordinates.';

/**
 * → { units, a, b?, between?, notes? } for one or two things of the placed parts of an assembly. Every point, direction and box is in
 * assembly coordinates: each part's own world matrix (place.world) is the pick's matrix, so mirrored, patterned and sub-assembly copies work.
 */
export function assemblyMeasure(asm, builds, world, a, b) {
  if (!world) bad('The assembly is still being built; try again in a moment.');
  const notes = [];
  const sideOf = (v, which) => {
    if (Array.isArray(v)) {
      if (v.length !== 3 || !v.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 1e9)) bad(which + ': a point is [x, y, z] in millimeters.');
      return { pick: { kind: 'point', local: [...v] }, build: null, part: null };
    }
    if (!v || typeof v !== 'object' || (typeof v.part !== 'string' && typeof v.part !== 'number')) bad(which + ': ' + SIDE);
    const key = String(v.part);
    let inst = asm.instances.find((i) => i.id === key);
    if (!inst) {
      const same = asm.instances.filter((i) => i.name === key);
      if (same.length > 1) bad(which + ': ' + same.length + ' parts are named "' + key.slice(0, 60) + '"; give the id: ' + same.slice(0, 12).map((i) => i.id).join(', ') + '.');
      inst = same[0];
    }
    if (!inst) bad(which + ': there is no part "' + key.slice(0, 60) + '" in this assembly. assembly_describe lists the parts with their ids and names.');
    const build = builds.get(inst.part), m = world.get(inst.id) || inst.place;
    if (!build?.mesh) bad(which + ': part "' + inst.name + '" has no solid yet, so it cannot be measured.');
    const part = { id: inst.id, name: inst.name, ...(inst.hidden ? { hidden: true } : {}) };
    if (inst.hidden) notes.push(which + ': part "' + inst.name + '" is hidden; it is measured all the same.');
    let pick;
    if (v.thing === undefined || v.thing === null) pick = { kind: 'body', local: [0, 0, 0] };
    else {
      if (!build.faces || !build.edges) bad(which + ': part "' + inst.name + '" has no named faces and edges to measure; leave thing out to measure the whole part.');
      try { pick = pickOf(build, v.thing, which); } catch (e) {
        if (!(e instanceof ToolError)) throw e;
        const names = [...new Set((build.faces || []).map((f) => f && f.name).filter(Boolean))].slice(0, 12);
        bad(e.message + ' This is part "' + inst.name + '"' + (names.length ? '; some of its face names: ' + names.join(', ') : '') + '. Its faces_list shows them all (open the part, or its file, to see them).');
      }
    }
    return { pick: { ...pick, matrix: m, inst: inst.id }, build, part, whole: pick.kind === 'body' };
  };
  const sides = [sideOf(a, 'a'), ...(b === undefined || b === null ? [] : [sideOf(b, 'b')])];
  const infos = sides.map((s) => (s.build ? ME.info(s.build, s.pick) : { kind: 'point', p: s.pick.local }));
  const geos = sides.map((s) => (s.build ? ME.geometryOf(s.build, s.pick) : { pts: [s.pick.local], segs: [], tris: [] }));
  const facts = (s, i) => {
    const o = s.whole ? { kind: 'part', ...(infos[i].volume != null ? { volume: num(infos[i].volume) } : {}), ...(boxOf(geos[i]) ? { box: boxOf(geos[i]) } : {}) }
      : s.build ? factsOf(s.build, s.pick, infos[i], geos[i]) : factsOf(null, s.pick, infos[i], geos[i]);
    return s.part ? { part: s.part, ...o } : o;
  };
  const out = { units: 'mm, degrees; model Y up; assembly coordinates', a: facts(sides[0], 0) };
  if (sides.length > 1) {
    out.b = facts(sides[1], 1);
    if (sides[0].whole && sides[1].whole) {
      if (sides[0].pick.inst === sides[1].pick.inst) bad('a and b are the same part. Give two different parts, or leave b out.');
      const r = closestPoints(sides[0].build, sides[0].pick.matrix, sides[1].build, sides[1].pick.matrix, 0);
      if (!r) bad('The two parts have no facets to measure between.');
      const pa = r.pointA, pb = r.pointB;
      out.between = { distance: num(r.distance), method: 'facets', delta: vec(pb.map((v, k) => v - pa[k])), closest: [vec(pa), vec(pb)] };
      if (r.distance < 1e-6) out.between.note = 'The two parts touch or overlap; see assembly_clashes.';
    } else {
      out.between = betweenOf(sides.map((s) => s.pick), infos, geos);
      if (sides.some((s) => s.whole)) out.between.note = 'The distance to a whole part is measured on its facets.';
    }
  }
  if (notes.length) out.notes = notes;
  return out;
}

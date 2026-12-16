/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program or the person's script, not shown as the app's own words (AGENTS-SPEC §5). */
/**
 * motion-tools.js — motion driven from a script or an assistant (DOM-free): list the joints of the open assembly, run a motion study and
 * read it back as numbers, set a joint value, show a study on the Motion card. The window (agents.js) runs these, so the Python add-on
 * has them as cadcraft.assembly_joints() and so on. The study is motion.js motionStudy, the same code the card runs.
 *
 *   MOTION_TOOL_DEFS: [{ name, group, title, description, inputSchema, untrusted, exec(ctx, args), preview?(ctx, args) }]
 *   ctx = { prefix, asm(): Promise<assembly>, liveAsm(), builds(): Map, manifold(), commit(label, fn): one undo step, rebuild?(): Promise,
 *           show?(settings): opens the card with the settings, runs and plays; returns the study or { error } }
 */
import * as A from './assembly.js';
import * as MO from './motion.js';
import { couplingDriving } from './asm-couple.js';

const bad = (m) => { throw new Error(m); };
const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const r6 = (v) => (Number.isFinite(v) ? Math.round(v * 1e6) / 1e6 : v);
const unitWord = (u) => (u === 'deg' ? '°' : ' mm');
export const ROW_LIMIT = 300;   // one reply stays under the host's size limit; offset pages through the rest

const nameOf = (asm, id) => asm.instances.find((i) => i.id === id)?.name || id;
function one(list, ref, what, listTool) {
  const hits = list.filter((x) => x.id === ref);
  if (!hits.length) hits.push(...list.filter((x) => x.name === ref));
  if (hits.length === 1) return hits[0];
  return bad(hits.length ? 'More than one ' + what + ' is called "' + ref + '": use its id.' : 'There is no ' + what + ' "' + ref + '" in the assembly. ' + listTool + ' lists them.');
}
function jointAndKey(asm, a) {
  const j = one(asm.joints, String(a.joint ?? ''), 'joint', 'assembly_joints');
  const dof = A.dofOf(j);
  if (!dof.length) bad('The joint "' + (j.name || j.id) + '" (' + j.type + ') does not move.');
  const key = a.key || dof[0];
  if (!dof.includes(key)) bad('A ' + j.type + ' joint has no value "' + key + '": it moves ' + dof.join(', ') + '.');
  return { j, key, unit: A.VALUE_UNIT[key] || '' };
}

/** The joints of an assembly, each with the values it moves. */
export function listJoints(asm) {
  return asm.joints.map((j) => ({
    id: j.id, name: j.name || j.id, type: j.type, parts: [nameOf(asm, j.a.inst), nameOf(asm, j.b.inst)],
    values: A.dofOf(j).map((k) => {
      const L = A.limitOf(j, k), by = couplingDriving(asm, j.id, k);
      return { key: k, unit: A.VALUE_UNIT[k] || '', now: r6(j[k] || 0), min: L ? r6(L.min) : null, max: L ? r6(L.max) : null, ...(by ? { drivenBy: by.name } : {}) };
    }),
  }));
}

/** A tool's arguments as the Motion card's settings (the shape asm.motion has in the file). */
export function cardSettings(asm, a) {
  const { j, key } = jointAndKey(asm, a);
  const tracks = [];
  if (a.follow) {
    const inst = one(asm.instances, String(a.follow.part ?? ''), 'part', 'assembly_describe');
    const at = a.follow.point === undefined ? null : a.follow.point;
    tracks.push({ inst: inst.id, at, name: a.follow.name || (inst.name || inst.id) + ' 1' });
  }
  return {
    joint: j.id, key, from: a.from, to: a.to, duration: a.duration ?? 2, steps: a.steps ?? 24, law: a.law || 'linear',
    clearance: a.clearance !== false, limit: a.minGap ?? null, stop: a.stop === true, tracks,
  };
}

/** The card's settings as motion.js's spec: the card and the tools go through this, so their numbers are the same. */
export const studySpec = (s) => ({
  joint: s.joint, key: s.key, from: s.from, to: s.to, duration: s.duration, steps: s.steps, law: s.law,
  tracks: (s.tracks || []).map((q) => ({ inst: q.inst, at: q.at, name: q.name })),
  stop: !!(s.stop || s.stopSets), stopSets: !!s.stopSets, stopVolume: s.stopVolume, stopIgnore: s.stopIgnore,
  clearance: s.clearance ? { search: Math.min(MO.LIMITS.search, Math.max(50, +s.limit || 0)), ...(s.limit !== null && s.limit !== undefined && s.limit !== '' && Number.isFinite(+s.limit) ? { limit: +s.limit } : {}) } : undefined,
});

/** A study as plain rows and a summary. offset / limit page through the rows. */
export function studyAnswer(asm, st, { offset = 0, limit = ROW_LIMIT } = {}) {
  const name = (id) => nameOf(asm, id), u = unitWord(st.unit), s = st.summary;
  const j = asm.joints.find((x) => x.id === st.spec.joint);
  const off = Math.max(0, offset | 0), n = Math.max(0, Math.min(ROW_LIMIT, limit ?? ROW_LIMIT));
  const rows = st.rows.slice(off, off + n).map((r) => ({
    k: r.k, time: r6(r.time), value: r6(r.value), rate: r6(r.rate),
    ...(r.tracks.length ? { point: r.tracks[0].pos.map(r6), speed: r6(r.tracks[0].speed), acc: r6(Math.hypot(...r.tracks[0].acc)) } : {}),
    clashes: r.clashes.map((c) => [name(c.a), name(c.b)]),
    ...(st.spec.clearance ? { gap: r.gaps.length ? r6(Math.min(...r.gaps.map((g) => g.gap))) : null } : {}),
  }));
  const first = s.firstClash && { time: r6(s.firstClash.time), value: r6(s.firstClash.value), parts: s.firstClash.pair.map(name), volume: r6(s.firstClash.volume) };
  const gap = s.minGap && { gap: r6(s.minGap.gap), time: r6(s.minGap.time), value: r6(s.minGap.value), parts: [name(s.minGap.a), name(s.minGap.b)] };
  const p = s.peaks[0];
  const peak = p ? { point: p.name, speed: r6(p.speed), speedAt: r6(p.speedAt), acc: r6(p.acc), accAt: r6(p.accAt), travel: r6(p.travel) } : null;
  const stopped = s.stopped ? { time: r6(s.stopped.time), value: r6(s.stopped.value), parts: [name(s.stopped.a), name(s.stopped.b)] } : null;
  const text = [
    st.rows.length + ' rows: ' + (j?.name || st.spec.joint) + ' ' + st.key + ' from ' + r6(st.spec.from) + u + ' to ' + r6(st.spec.to) + u + ' in ' + r6(st.spec.duration) + ' s.' + (st.clamped ? ' The range was held inside the joint\'s limits.' : ''),
    first ? 'First clash at ' + first.time + ' s (' + first.value + u + '): ' + first.parts.join(' and ') + '; ' + s.clashSteps + ' of ' + st.rows.length + ' rows clash.' : 'No clashes.',
    ...(gap ? ['Least gap ' + gap.gap + ' mm at ' + gap.time + ' s between ' + gap.parts.join(' and ') + '.'] : []),
    ...(st.spec.clearance?.limit !== undefined ? [s.gapFlags + ' rows are under the smallest allowed gap of ' + st.spec.clearance.limit + ' mm.'] : []),
    ...(peak ? [peak.point + ': top speed ' + peak.speed + ' mm/s at ' + peak.speedAt + ' s, top acceleration ' + peak.acc + ' mm/s², path ' + peak.travel + ' mm.'] : []),
    ...(st.spec.stop ? [stopped ? 'Stopped at ' + stopped.time + ' s (' + stopped.value + u + '): ' + stopped.parts.join(' and ') + ' touch.' : 'No new contact stopped the study.'] : []),
  ].join('\n');
  return {
    joint: { id: st.spec.joint, name: j?.name || st.spec.joint }, key: st.key, unit: st.unit, from: r6(st.spec.from), to: r6(st.spec.to), time: st.spec.duration, steps: st.spec.steps, law: st.spec.law,
    rows, rowsTotal: st.rows.length, ...(off + rows.length < st.rows.length ? { nextOffset: off + rows.length } : {}),
    summary: { clashSteps: s.clashSteps, firstClash: first || null, minGap: gap || null, gapFlags: s.gapFlags, peak, open: s.open, ...(st.spec.stop ? { stopped } : {}), text },
    notes: st.notes,
  };
}

export const SETTINGS = {
  joint: { type: 'string', maxLength: 120, description: 'The joint driven: its id or exact name (assembly_joints lists them).' },
  key: { type: 'string', maxLength: 20, description: 'Which value of the joint, for a joint with more than one (default: its first).' },
  from: { type: 'number', minimum: -1e6, maximum: 1e6, description: 'Start value, degrees or mm. Held inside the joint\'s limits.' },
  to: { type: 'number', minimum: -1e6, maximum: 1e6, description: 'End value, degrees or mm. Held inside the joint\'s limits.' },
  duration: { type: 'number', minimum: 0.001, maximum: MO.LIMITS.duration, description: 'Time of the motion in seconds (default 2).' },
  steps: { type: 'integer', minimum: 1, maximum: MO.LIMITS.steps, description: 'Number of steps (default 24); the study has one row more.' },
  law: { type: 'string', enum: Object.keys(MO.LAWS), description: 'How the value moves in time (default linear).' },
  follow: { type: 'object', additionalProperties: false, required: ['part'], description: 'One point to follow: {part: id or name, point: [x, y, z] in the part\'s own mm (default the middle of the part), name}.',
    properties: { part: { type: 'string', maxLength: 120 }, point: { type: 'array', items: { type: 'number', minimum: -1e7, maximum: 1e7 }, minItems: 3, maxItems: 3 }, name: { type: 'string', maxLength: 80 } } },
  clearance: { type: 'boolean', description: 'Measure the gaps between parts (default true, as on the Motion card).' },
  minGap: { type: 'number', minimum: 0, maximum: 1e4, description: 'Smallest allowed gap in mm: rows under it are counted.' },
  stop: { type: 'boolean', description: 'End the study where two parts first touch (default false).' },
};
export const SETTING_NEEDS = ['joint', 'from', 'to'];

export const MOTION_TOOL_DEFS = [
  { name: 'assembly_joints', group: 'read', title: 'List the joints', untrusted: true,
    description: 'The joints of the open assembly: id, name, type, the two parts, and each value a joint moves with its unit, the value now and the limits (null = no limit). Changes nothing.',
    inputSchema: obj({ offset: { type: 'integer', minimum: 0, default: 0, description: 'How many joints to skip.' }, limit: { type: 'integer', minimum: 1, maximum: 200, default: 100, description: 'Most joints in one call.' } }),
    async exec(ctx, a) {
      const all = listJoints(await ctx.asm()), off = a.offset || 0, n = a.limit || 100;
      return { joints: all.slice(off, off + n), total: all.length };
    } },
  { name: 'assembly_motion_study', group: 'read', title: 'Run a motion study', untrusted: true,
    description: 'Drive one joint value from one number to another in a time and read the study back: a row per step (time, value, the followed point with its speed and acceleration, the clashing parts, the least gap) and a summary with the first clash. The same study as the Motion card. Changes nothing: the parts stay where they are and nothing is written to the file.',
    inputSchema: obj({ ...SETTINGS, offset: { type: 'integer', minimum: 0, default: 0, description: 'First row returned.' }, limit: { type: 'integer', minimum: 0, maximum: ROW_LIMIT, description: 'Most rows returned (default ' + ROW_LIMIT + ').' } }, SETTING_NEEDS),
    async exec(ctx, a) {
      const asm = await ctx.asm();
      const st = MO.motionStudy(asm, ctx.builds(), ctx.manifold(), studySpec(cardSettings(asm, a)));
      return studyAnswer(asm, st, { offset: a.offset, limit: a.limit });
    } },
  { name: 'assembly_joint_set', group: 'edit', title: 'Set a joint value', untrusted: true,
    description: 'Set one value of a joint of the open assembly (degrees or mm); the parts move there. One undo step (all the changes of one script run are one step). Refused past the joint\'s limits, for a value a coupling or a formula drives, and for a joint that does not move.',
    inputSchema: obj({ joint: SETTINGS.joint, value: { type: 'number', minimum: -1e6, maximum: 1e6, description: 'The new value, degrees or mm.' }, key: SETTINGS.key }, ['joint', 'value']),
    async preview(ctx, a) {
      const asm = JSON.parse(JSON.stringify(await ctx.asm()));   // on a copy: the open assembly is not touched
      const { undo, ...r } = await this.exec({ prefix: ctx.prefix, asm: async () => asm, builds: ctx.builds, commit: (l, fn) => fn() }, a);
      return r;
    },
    async exec(ctx, a) {
      const asm = await ctx.asm();
      const { j, key, unit } = jointAndKey(asm, a);
      const label = j.name || j.id, u = unitWord(unit), v = a.value;
      if (typeof v !== 'number' || !Number.isFinite(v)) bad('value needs a number.');
      const by = couplingDriving(asm, j.id, key);
      if (by) bad('The coupling "' + by.name + '" drives this value of "' + label + '": set the joint that drives it.');
      if (j.expr?.[key] !== undefined && !j.sub) bad('This value of "' + label + '" is typed as a formula: change the formula in the joint\'s panel.');
      const L = A.limitOf(j, key);
      if (L && (v < L.min - 1e-9 || v > L.max + 1e-9)) bad(v + u + ' is past the limit of "' + label + '": it moves from ' + r6(L.min) + u + ' to ' + r6(L.max) + u + '.');
      const before = j[key] || 0;
      const changed = Math.abs(before - v) > 1e-9;
      const stepLabel = ctx.prefix + 'set a joint';
      if (changed) {
        ctx.commit(stepLabel, () => {
          const live = ctx.liveAsm ? ctx.liveAsm() : asm, x = live.joints.find((q) => q.id === j.id);
          x[key] = v;
          A.applySolved(live, A.placeAll(live, ctx.builds(), { hold: new Set([j.id + '.' + key]) }).loops);
        });
        if (ctx.rebuild) await ctx.rebuild();
      }
      const now = (ctx.liveAsm ? ctx.liveAsm() : asm).joints.find((q) => q.id === j.id);
      return { joint: { id: j.id, name: label }, key, unit, value: r6(now[key] || 0), before: r6(before), undo: changed ? stepLabel : undefined };
    } },
  { name: 'assembly_motion_show', group: 'read', title: 'Show a motion study', untrusted: true,
    description: 'Open the Motion card with these settings, run the study and play it, so the person sees it and can use Save video. Takes the settings of assembly_motion_study. The card\'s settings are not written to the file.',
    inputSchema: obj(SETTINGS, SETTING_NEEDS),
    async exec(ctx, a) {
      const asm = await ctx.asm();
      if (!ctx.show) bad('There is no window to show the study in.');
      const st = await ctx.show(cardSettings(asm, a));
      if (st?.error) bad(st.error);
      return { shown: true, summary: studyAnswer(asm, st, { limit: 0 }).summary };
    } },
];

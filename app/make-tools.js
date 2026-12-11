/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program or a script, not shown to the person (AGENTS-SPEC §5). */
/**
 * make-tools.js — 0.14 MW.361: Check for machining and Check for molding as tools for an assistant (DOM-free). The window (agents.js) and
 * the headless CLI (tools/cli/headless/tools.mjs) call the same `exec`; the checks are make-check.js, the rule sets make-rules.js.
 *
 *   MAKE_TOOL_DEFS: [{ name, group: 'read', title, description, inputSchema, exec(ctx, args) }]
 *   ctx = { part(), regen(), built(): Promise }      Nothing is changed in the part and nothing is painted.
 */
import * as MC from './make-check.js';
import { t } from './i18n.js';

const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const bad = (m) => { throw new Error(m); };
const DIRS = { type: 'array', items: { type: 'string', enum: MC.DIR_KEYS }, maxItems: 6, description: 'machining: the directions the part may be held in (default all six), or the text "fewest" to find the fewest.' };

export const MAKE_TOOL_DEFS = [
  { name: 'make_rules_list', group: 'read', title: 'List the rule sets for the machining and molding checks',
    description: 'The named rule sets (limits) Check for machining and Check for molding can run with: the two starting sets, "Machining, general" and "Molding, general" (plain round defaults, nobody\'s shop or standard), and the ones saved in this part.',
    inputSchema: obj({}),
    exec: async (ctx) => { await ctx.built(); return { sets: MC.allSets(ctx.part()) }; } },
  { name: 'make_check_run', group: 'read', title: 'Check the part for machining or for molding',
    description: 'Test the built solid against limits and give the findings as data: each has rule (corner, depth, ratio, wall, reach, draft, undercut, thick, radius), state (fail or pass), place [x, y, z] in mm, value, limit, unit, estimate (true: read from the facets, not an exact face), area and one line of advice. Machining also gives the number of setups for a three-axis machine (not a process plan). Give the name of a rule set, or the limits. The directions are the part\'s own axes. Advice on shape only: not a quote.',
    inputSchema: obj({
      kind: { type: 'string', enum: ['machining', 'molding'], description: 'Which check.' },
      rule_set: { type: 'string', maxLength: 80, description: 'The name of a rule set from make_rules_list. Without it and without limits, the starting set of that kind.' },
      limits: obj({ cutter: { type: 'number', description: 'machining: smallest cutter diameter, mm.' }, reach: { type: 'number', description: 'machining: cutter length below the holder, mm.' },
        wall: { type: 'number', description: 'machining: least wall, mm.' }, depthRatio: { type: 'number', description: 'machining: deepest pocket or hole as a multiple of its width.' },
        dirs: { oneOf: [DIRS, { type: 'string', enum: ['fewest'] }] }, pull: { type: 'string', enum: MC.DIR_KEYS, description: 'molding: the direction the mold opens.' },
        draft: { type: 'number', description: 'molding: least draft, degrees.' }, wallMin: { type: 'number', description: 'molding: least wall, mm.' },
        wallMax: { type: 'number', description: 'molding: greatest wall, mm.' }, radius: { type: 'number', description: 'molding: least inside radius, mm.' } }) }, ['kind']),
    exec: async (ctx, a) => {
      await ctx.built();
      const kind = a.kind === 'molding' ? 'molding' : 'machining', mesh = ctx.regen()?.mesh;
      if (!mesh?.indices?.length) bad('The part has no built solid to check.');
      let limits = a.limits || null, name = null;
      if (a.rule_set) { const s = MC.setByName(ctx.part(), kind, a.rule_set); if (!s) bad('No ' + kind + ' rule set called "' + a.rule_set + '". make_rules_list gives the names.'); limits = { ...s.limits, ...(a.limits || {}) }; name = s.name; }
      else if (!limits) { const d = MC.DEFAULT_SETS.find((x) => x.kind === kind); limits = d.limits; name = d.name; }
      const r = (kind === 'molding' ? MC.moldingCheck : MC.machiningCheck)({ positions: mesh.positions, indices: mesh.indices }, limits);
      return { kind, rule_set: name, limits: r.limits, tolerance: r.tolerance, problems: r.failed, estimates: r.estimates, sampled: r.sampled, setups: r.setups ? { count: r.setups.count, list: r.setups.list.map((s) => ({ dir: s.dir, area_mm2: s.area })), note: r.setups.note } : undefined,
        findings: r.findings.map((f) => ({ rule: f.rule, state: f.state, place: f.place, value: f.value, limit: f.limit, unit: f.unit, estimate: f.estimate, area_mm2: f.area, advice: t(f.advice.key, f.advice.params) })),
        note: 'Advice on shape, not a quote or a process plan. Radii are estimates read from facets.' };
    } },
];

/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program, not shown to the person (AGENTS-SPEC §5). */
/**
 * stack-tools.js — 0.16 MW.1798: an assistant reads the tolerance stack-ups of the open assembly and their results. Changes nothing.
 * The window (agents.js) runs this; the maths is stackup.js, the same the Stack-up card uses.
 *
 *   STACK_TOOL_DEFS: [{ name, group, title, description, inputSchema, exec(ctx, args) }]
 *   ctx = { asm(): the open assembly, partOf(inst id) → part, measureOf?(inst id, dimension id) }
 */
import * as SU from './stackup.js';
import { followStack } from './stack-follow.js';

const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const r6 = (v) => (Number.isFinite(v) ? Math.round(v * 1e6) / 1e6 : null);
const stacks = (ctx) => ctx.asm()?.stackups || [];

export const STACK_TOOL_DEFS = [
  { name: 'stackup_list', group: 'read', title: 'List tolerance stack-ups', untrusted: true,
    description: 'The tolerance stack-ups of the open assembly: id, name, how many links and turn links, and the directions judged. Changes nothing.',
    inputSchema: obj({}),
    async exec(ctx) {
      return { stackups: stacks(ctx).map((s) => ({ id: s.id, name: s.name, links: s.links.length, turns: s.links.filter((l) => l.turn).length, directions: (s.outputs || []).map((o) => o.name) })) };
    } },
  { name: 'stackup_analyze', group: 'read', title: 'Analyze a tolerance stack-up', untrusted: true,
    description: 'The results of one stack-up (id from stackup_list), lengths in mm: per direction the nominal value, the worst case (first order) or, for chains with turns or swings, the guaranteed range with the slack reached in percent, the statistical (RSS, three sigma, first order) range, and for every input its effect (mm per mm, or mm per degree) and its share (0 to 1). "gap" is measured along the nominal gap direction, not as a true distance. Changes nothing.',
    inputSchema: obj({ id: { type: 'string', maxLength: 20, description: 'The stack-up id, such as s1.' } }, ['id']),
    async exec(ctx, a) {
      const s = stacks(ctx).find((x) => x.id === a.id);
      if (!s) throw new Error('There is no stack-up "' + String(a.id) + '". stackup_list lists them.');
      const S = followStack(s, (i) => ctx.partOf?.(i), ctx.measureOf).stack;
      const range = (o) => ({ min: r6(o.min), max: r6(o.max) });
      if (!SU.isVector(S)) {
        const r = SU.analyze(S);
        return { id: s.id, name: s.name, nominal: r6(r.nominal), mean: r6(r.mean), worstCase: range(r.wc), statistical: range(r.rss),
          inputs: r.rows.map((q) => ({ link: q.link.id, label: q.link.label, kind: 'len', tolerance: r6(q.t), effect: r6(q.a), share: r6(q.rssShare) })),
          ...(r.spec ? { limits: { insideWorstCase: r.spec.wcOk, partsPerMillionOutside: r6(r.spec.ppm) } } : {}) };
      }
      const v = SU.analyzeVector(S), table = SU.inputTable(S, v);
      const angles = SU.hasAngles(S);
      return { id: s.id, name: s.name, ...(v.turns ? { end: v.end.map(r6) } : {}), gap: r6(v.gapLength),
        inputs: table.map((q) => ({ link: q.link.id, label: q.link.label, kind: q.kind, tolerance: r6(q.t) })),
        outputs: v.outputs.map((o, k) => {
          const g = v.turns ? o.guaranteed : angles ? SU.guaranteedRange(S, o.dir) : null;
          return { name: o.name, direction: o.dir.map(r6), nominal: r6(o.nominal), mean: r6(o.mean), ...(v.turns ? {} : { worstCase: range(o.wc) }),
            ...(g ? { guaranteed: { ...range(g), marginPercent: r6(g.margin) } } : {}), statistical: range(o.rss),
            effects: table.map((q) => r6(q.per[k].effect)), shares: table.map((q) => r6(q.per[k].share)),
            ...(o.spec ? { limits: { inside: o.spec.wcOk, partsPerMillionOutside: r6(o.spec.ppm) } } : {}) };
        }) };
    } },
];

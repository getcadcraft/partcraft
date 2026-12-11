/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program or a script, not shown to the person (AGENTS-SPEC §5). */
/**
 * code-tools.js — 0.14 MW.454: the code templates of Part from a code as read tools for an assistant (DOM-free). Nothing is changed:
 * making a part from a code follows the rules of the standard-part command.
 *   CODE_TOOL_DEFS: [{ name, group: 'read', untrusted, title, description, inputSchema, exec(ctx, args) }]   ctx = { part() }
 */
import { SHIPPED, standardValues } from './code-part.js';
import { matchCode, readCode, flatFields } from './code-template.js';

const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const all = (ctx) => [...SHIPPED, ...((ctx.part && ctx.part()?.codeTemplates) || [])];
const brief = (t) => ({ name: t.name, target: t.target.kind === 'standard' ? 'standard part ' + t.target.family : t.target.kind, fields: flatFields(t).filter((f) => f.sets).map((f) => ({ sets: f.sets, kind: f.kind, unit: f.unit || '', min: f.min, max: f.max, choices: f.kind === 'choice' ? f.options.map((o) => o.code).slice(0, 60) : undefined })) });

export const CODE_TOOL_DEFS = [
  { name: 'code_templates_list', group: 'read', untrusted: true, title: 'List the code templates',
    description: 'The templates Part from a code reads ordering codes with: the standard designations that ship (bolts, screws, nuts, washers, pins, keys, bearings) and the ones saved in the open part. Each lists its fields (what it sets, kind, unit, range or choices). Changes nothing. Template names come from the file.',
    inputSchema: obj({}),
    exec: async (ctx) => ({ templates: all(ctx).map(brief) }) },
  { name: 'code_parse', group: 'read', untrusted: true, title: 'Read an ordering code',
    description: 'Read a code such as "ISO 4017 M8x30" with every template and return the template(s) that read it and the field values, or, when none reads it, the error of the template that got furthest (code, which field, the values allowed). For a standard part the table is checked as well. Changes nothing; it makes no part.',
    inputSchema: obj({ code: { type: 'string', minLength: 1, maxLength: 200, description: 'The ordering code as typed.' } }, ['code']),
    exec: async (ctx, a) => {
      const code = String(a.code).slice(0, 200), list = all(ctx), hits = matchCode(list, code);
      if (hits.length) return { matches: hits.map((h) => ({ template: h.template.name, values: h.values, table: h.template.target.kind === 'standard' ? standardValues(h.template.target.family, h.values) : { ok: true } })) };
      let best = null;
      for (const t of list) { const r = readCode(t, code); if (!r.ok && (!best || (r.error.at ?? -1) > (best.error.at ?? -1))) best = { template: t.name, error: r.error }; }
      return { matches: [], closest: best };
    } },
];

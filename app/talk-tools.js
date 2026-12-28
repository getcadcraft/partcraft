/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program or a script, not shown to the person (AGENTS-SPEC §5). */
/**
 * talk-tools.js — 0.16 MW.1447: the conversation kept with the part, as tools for an assistant (DOM-free). agents.js registers
 * them beside the note tools; the data and its rules are part-talk.js.
 *
 *   TALK_TOOL_DEFS: [{ name, group, untrusted, title, description, inputSchema, exec(ctx, args, client) }]
 *   ctx = { part(), handIn({ who, asked, answered }) → Promise<turn | null>, check?(), items?() → null | [{ name, path, part, unread? }],
 *           assembly?() → null | { name, own, subs: [{ name, path, holder }] } }
 *   items() gives the placed parts of the open assembly (MW.1448), null while a part is open. While an assembly is open (MW.1502)
 *   part() is the assembly itself (it keeps the conversation) and assembly() describes it.
 *
 * The turns are words from a file or from an assistant: they are handed over marked untrusted and never acted on.
 */
import * as TK from './part-talk.js';

export const OFF_REASON = 'Keeping the conversation is off for this part. The person can switch it on in Settings › Assistants: tick "Keep the conversation with this part". Until then nothing is kept.';
const bad = (m) => { throw new Error(m); };
const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
/** MW.1502: said in every answer while an assembly is open. */
const of = (ctx) => (ctx.assembly?.() ? { of: 'assembly' } : {});
export const OFF_REASON_ASM = OFF_REASON.replaceAll('this part', 'this assembly');
const view = (t) => ({ id: t.id, at: t.at, assistant: t.who, asked: t.asked, answered: t.answered, steps: t.steps.map((s) => ({ did: s.label, tool: s.tool, at: s.at, ...(s.point ? { restore_point: s.point } : {}) })) });

export const TALK_TOOL_DEFS = [
  { name: 'conversation_keep', group: 'edit', untrusted: true, title: 'Keep this turn with the part',
    description: 'Call this once at the end of each of your turns, when the person has switched on keeping the conversation for the part, or for the assembly while an assembly is open (conversation_state says). Give asked: the person\'s request as they wrote it, and answered: a short account of what you did. The steps you made on the part since the last call are put under the turn. It is saved in the part or assembly file and travels with it. It changes nothing in the model. While the switch is off this refuses and keeps nothing.',
    inputSchema: obj({ asked: { type: 'string', maxLength: 100000, description: 'The person\'s request, as they wrote it (8,000 characters are kept).' }, answered: { type: 'string', maxLength: 100000, description: 'A short account of what you did (8,000 characters are kept).' } }, ['asked', 'answered']),
    exec: async (ctx, a, client) => {
      ctx.check?.();
      if (!TK.isKeeping(ctx.part())) bad(ctx.assembly?.() ? OFF_REASON_ASM : OFF_REASON);
      if (!String(a.asked).trim() && !String(a.answered).trim()) bad('Give the request (asked) or the account of what was done (answered).');
      const turn = await ctx.handIn({ who: String(client || '').trim() || 'Assistant', asked: a.asked, answered: a.answered });
      if (!turn) bad('The turn could not be kept.');
      return { kept: true, ...of(ctx), id: turn.id, steps_under_it: turn.steps.length, turns: TK.turnsOf(ctx.part()).length };
    } },
  { name: 'conversation_list', group: 'read', untrusted: true, title: 'The conversation kept with the part',
    description: 'The turns kept with the part (while an assembly is open: with the assembly itself; conversation_find also reaches its sub-assemblies and parts), newest last: who, when, what was asked and answered, and the steps made. Without from, the newest ones are returned. from is the position of the first turn to return (0 is the oldest); find keeps the turns that hold every word given. Changes nothing.',
    inputSchema: obj({ from: { type: 'integer', minimum: 0, maximum: 2000 }, limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 }, find: { type: 'string', maxLength: 200 } }),
    exec: async (ctx, a) => {
      const all = a.find ? TK.findTurns(ctx.part(), a.find) : TK.turnsOf(ctx.part());
      const limit = a.limit || 20, from = a.from ?? Math.max(0, all.length - limit);
      const rows = all.slice(from, from + limit);
      return { ...of(ctx), on: TK.isKeeping(ctx.part()), count: all.length, from, dropped: TK.droppedOf(ctx.part()), turns: rows.map(view) };
    } },
  { name: 'conversation_find', group: 'read', untrusted: true, title: 'Find in the conversations kept with the assembly and the parts',
    description: 'Search the kept turns, newest first. In an assembly it searches, in this order, the assembly\'s own conversation, then each sub-assembly\'s, then every placed part, those in sub-assemblies too (a part or sub-assembly placed several times once, with the count); in says which of the three a hit is from, with its name and path. In a part it searches that part. find keeps the turns that hold every word given (without it, the newest turns). part narrows to parts whose name holds those letters; where: "assembly" narrows to the assembly and its sub-assemblies. Parts that keep no conversation, and parts that are not loaded, are given only as counts. Read only: nothing is changed or loaded.',
    inputSchema: obj({ find: { type: 'string', maxLength: 200 }, part: { type: 'string', maxLength: 200 }, where: { type: 'string', enum: ['assembly'] }, limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 } }),
    exec: async (ctx, a) => {
      const placed = ctx.items?.() || null;
      const own = placed ? null : ctx.part();
      const info = placed ? ctx.assembly?.() || null : null;
      const opts = { limit: a.limit, part: a.part, where: a.where };
      const r = info ? TK.findInAssembly(info, placed, a.find, opts) : TK.findAcross(placed || [{ name: own.name, path: '', part: own }], a.find, opts);
      const spots = (paths) => paths.map((p) => p || '(top)');
      const hit = (h) => {
        if (h.in === 'assembly') return { in: 'assembly', name: h.name, path: '', ...view(h.turn) };
        if (h.in === 'sub') return { in: 'sub', name: h.name, path: h.path, ...(h.placed > 1 ? { places: h.paths, placed_times: h.placed } : {}), ...view(h.turn) };
        const where = h.paths.some(Boolean) ? { places: spots(h.paths) } : {};
        return { ...(info ? { in: 'part', name: h.partName, path: h.paths[0] || '' } : {}), part: h.partName, ...where, ...(placed ? { placed_times: h.placed } : {}), ...view(h.turn) };
      };
      return { searched: placed ? 'assembly' : 'part', found: r.found,
        parts: { total: r.parts, keep_a_conversation: r.withTalk, keep_none: r.parts - r.withTalk - r.notRead, not_loaded: r.notRead }, turns_kept: r.turns,
        ...(info ? { assembly_turns: TK.turnsOf(info.own).length, sub_assemblies_with_turns: r.subs } : {}), hits: r.hits.map(hit) };
    } },
  { name: 'conversation_state', group: 'read', title: 'Is the conversation kept',
    description: 'Whether the person has switched on keeping the conversation with this part (or, while one is open, this assembly), and how many turns are kept. Changes nothing.',
    inputSchema: obj({}),
    exec: async (ctx) => ({ ...of(ctx), on: TK.isKeeping(ctx.part()), turns: TK.turnsOf(ctx.part()).length, dropped: TK.droppedOf(ctx.part()) }) },
];

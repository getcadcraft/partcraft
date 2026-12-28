/* SPDX-License-Identifier: Apache-2.0 */
// parts-open-cases.mjs: MW.1406, parts_open and expect_part through the real dispatcher, with a stand-in window of two tabs.
// Used by part-tabs-test.mjs (quick) and bin/test-agents.mjs.
import { installAgents } from '../../public_html/assets/apps/partcraft/dev/agents.js';
import * as P from '../../public_html/assets/apps/partcraft/dev/part.js';

export async function partsOpenCases(ok) {
  const part = P.newPart(); part.name = 'Bracket';
  const parts = [{ id: 't1', name: 'Bracket', front: true, unsaved: false, kind: 'part' }, { id: 't2', name: 'Lid', front: false, unsaved: true, kind: 'part' }];
  let running = 0, held = 0, commits = 0;
  const tabs = { parts: () => parts, frontId: () => 't1', toolStart: () => { running++; held++; return () => { running--; }; } };
  const app = { tabs: () => tabs, part: () => part, mode: () => 'model', regen: () => null, built: async () => {}, commit: (label, fn) => { commits++; fn(); }, undoDepth: () => 0, asmUndoDepth: () => 0, undo: () => {}, foldUndo: () => {} };
  const C = installAgents(app);
  const was = C.groups;
  C.configure({ groups: ['read', 'edit'], enabled: true });
  const tools = C.list();
  const tool = (n) => tools.find((d) => d.name === n);
  ok(tool('parts_open') && tool('parts_open').annotations?.readOnlyHint !== false, 'parts_open is listed');
  const data = async (name, args = {}) => { const r = await C.call(name, args, { client: { name: 'test' } }); return { r, text: r.content.map((c) => c.text || '').join(' '), sc: r.structuredContent }; };
  let x = await data('parts_open');
  ok(!x.r.isError && x.sc.parts.length === 2 && x.sc.parts.filter((p) => p.front).length === 1 && x.sc.parts[0].id === 't1', 'parts_open lists both with the front one marked');
  ok(x.r._meta?.['com.getcadcraft/untrusted'] === true, 'its names are marked as not to be trusted');
  ok(held === 0 && !tool('parts_open').inputSchema.properties?.expect_part, 'it only reads: no expect_part, holds nothing');
  x = await data('app_info');
  ok(x.sc.tab === 't1', 'app_info says the front tab id');
  const change = tools.find((d) => d.name === 'param_set');
  ok(change && change.inputSchema.properties.expect_part, 'a change tool takes expect_part');
  const before = P.toJSON(part);
  const args = { name: 'w', value: 12 };
  x = await data('param_set', { ...args, expect_part: 't2' });
  ok(x.r.isError && x.sc.error.code === 'conflict' && /"Lid" \(t2\)/.test(x.text) && /"Bracket" \(t1\)/.test(x.text), 'the part behind: refused, both named: ' + x.text.slice(0, 200));
  ok(P.toJSON(part) === before && commits === 0, 'and nothing changed');
  x = await data('param_set', { ...args, expect_part: 't9' });
  ok(x.r.isError && /not open/.test(x.text) && commits === 0, 'a tab that is not open: refused');
  x = await data('param_set', { ...args, expect_part: 't1' });
  ok(!/expect_part|Not run/.test(x.text), 'the front part: the call goes on to the tool: ' + x.text.slice(0, 160));
  ok(held === 1 && running === 0, 'a change holds the tabs while it runs and lets go');
  C.configure({ groups: was });
}

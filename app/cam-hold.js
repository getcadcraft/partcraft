/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-hold.js — what holds back posting a program (DOM-free; 0.16 MW.901). It checks nothing itself: it gathers what the simulation,
 * the holder check and the travel check already found.
 *   postProblems(result, study, {madeFrom, travel, partChanged, nameOf}) → {list, stale, unchecked}
 *   list: [{op, name, kind: 'gouge'|'holder'|'fixture'|'rapid'|'travel', n, depth?, holder?, against?, fixtures?, line?}], in the program's order;
 *   op null is a gouge of the whole program that no single operation reports.
 *   stale: the results were made from an older state of the operations, tools, setup or part
 *   unchecked: the simulation has not run for this program (a sheet program, turned off, or no result yet); alone it holds nothing
 */
/** The part of a study that shapes the toolpaths. The control, the operator's note and the switch itself are read at posting time and change nothing. */
export function holdKey(study) {
  if (!study) return '';
  const { holdPost, note, machine, ...setup } = study.setup || {};
  const { post, ...mc } = machine || {};
  return JSON.stringify([study.ops || [], study.tools || [], setup, mc]);
}

export function postProblems(result, study, { madeFrom = study, travel = [], partChanged = false, nameOf = null } = {}) {
  if (!result) return { list: [], stale: false, unchecked: true };
  const off = new Set((madeFrom?.ops || []).filter((o) => o.suppressed).map((o) => o.id));
  const name = (id) => (madeFrom?.ops || []).find((o) => o.id === id)?.name || (nameOf && nameOf(id)) || id;
  const order = [], found = new Map();
  const add = (op, kind, n, more = {}) => {
    const key = kind + ':' + op, f = found.get(key);
    if (!order.includes(op)) order.push(op);
    if (!f) { found.set(key, { op, name: op === null ? '' : name(op), kind, n, ...more }); return; }
    f.n += n;   // the same operation cut at more places
    if (more.fixtures) f.fixtures = [...new Set([...f.fixtures, ...more.fixtures])];
    if (more.depth > f.depth) f.depth = more.depth;
    if (more.holder === 'hit' && f.holder !== 'hit') Object.assign(f, more);
  };
  let simulated = false;
  for (const p of result.paths || []) {
    const id = typeof p.op === 'string' ? p.op : p.op?.id;
    if (p.suppressed || off.has(id) || p.error) continue;
    if (p.sim) {
      simulated = true;
      if (p.sim.gouges > 0) add(id, 'gouge', p.sim.gouges, { depth: p.sim.deepest || 0 });
    }
    const h = p.holder;
    if (h && (h.status === 'hit' || h.status === 'shank')) add(id, 'holder', 1, { holder: h.status, ...(h.against ? { against: h.against } : {}) });
    const x = p.fixture;   // 0.16 MW.993
    if (x && x.status === 'hit') add(id, 'fixture', 1, { fixtures: x.list.map((q) => q.name) });
    if (p.sim && p.sim.rapidCuts > 0) add(id, 'rapid', p.sim.rapidCuts);
  }
  for (const line of travel) if ((line.kind === 'travel' || line.kind === 'rotary') && !off.has(line.op)) add(line.op, 'travel', 1, { line });
  const rep = result.report;
  if (!result.sheet && rep && rep.gouges > 0 && ![...found.values()].some((f) => f.kind === 'gouge')) add(null, 'gouge', rep.gouges, { depth: rep.deepest || 0 });
  const list = order.flatMap((op) => ['gouge', 'holder', 'fixture', 'rapid', 'travel'].map((k) => found.get(k + ':' + op)).filter(Boolean));
  return { list, stale: !!partChanged || holdKey(study) !== holdKey(madeFrom), unchecked: !!result.sheet || !simulated };
}

/** The comment a program posted over open findings begins with (file content: ASCII, English) → string or null. */
export function holdNote({ list, stale }) {
  const out = [];
  if (list.length) out.push(`posted with ${list.length} open ${list.length === 1 ? 'finding' : 'findings'} of the check`);   // i18n-ignore: G-code comment
  if (stale) out.push('toolpaths older than the operations');   // i18n-ignore: G-code comment
  return out.length ? out.join('; ') : null;
}

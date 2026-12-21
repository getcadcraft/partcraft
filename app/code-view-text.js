/* SPDX-License-Identifier: Apache-2.0 */
/**
 * code-view-text.js — 0.16 MW.936: the pure half of the Code view (code-view-ui.js). The text is the part script (script.js)
 * with the person's own comments and blank lines kept with the statement they precede: on the step (feature.codeNote), or,
 * for a line that is not a step (part, param, material …), in part.codeNotes. No DOM and no words here.
 *
 *   statements(text) → { list, tail }              the script cut into statements, each with the comments that belong to it
 *   compose(canonical, part) → text                the generated script with the part's kept comments put back
 *   takeNotes(userText, canonical, part)           read the comments of userText into part (steps and codeNotes)
 *   idHints(text, part) → Map(line → id)           the live ids for the steps a text names, so a text edit keeps them
 *   mergeText(live, before, after) → part          the live part with only what the text changed
 *   diffLines(a, b) · mapOffset(a, b, pos) · changedLines(a, b)
 */

const FEATURE_HEAD = (kw, types) => !!types[kw];

/** The part of a line before a comment (a # outside quotes, at the start or after a space) and the comment. */
export function splitComment(line) {
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '\\') i++; else if (c === '"') q = false; continue; }
    if (c === '"') q = true;
    else if (c === '#' && (i === 0 || /\s/.test(line[i - 1]))) return [line.slice(0, i), line.slice(i)];
  }
  return [line, ''];
}

// comment lines the writer makes itself (they come back by themselves) and the "#@…" lines, which are data
const GENERATED = /^\s*#(@| text is not written here| linked patterns are not written here| The next steps were changed by hand)/;

const words = (s) => s.trim().match(/"(?:\\.|[^"\\])*"?|[^\s]+/g) || [];
const unquote = (s) => { if (!s?.startsWith('"')) return s; try { return JSON.parse(s); } catch { return s; } };

/** What names a line inside a statement, so a note stays by it when its values change. */
function innerKey(body) {
  const w = words(body);
  if (['point', 'line', 'circle', 'arc', 'spline', 'ellipse', 'conic', 'text', 'pattern'].includes(w[0])) return w.slice(0, 2).join(' ');
  if (w[1] && /^[A-Za-z]/.test(w[1]) && /^[a-z]+$/.test(w[0]) && w.length >= 3) return w.slice(0, 3).join(' ');
  return w[0] || '';
}

export function statements(text) {
  const raw = String(text ?? '').replace(/^\uFEFF/, '').split(/\r\n|\n|\r/);
  if (raw.length && raw[raw.length - 1] === '') raw.pop();
  const list = [], seen = new Map();
  let pending = [], cur = null;   // pending: comment and blank lines, with their line numbers
  const counted = (map, k) => { const n = map.get(k) || 0; map.set(k, n + 1); return n ? `${k}#${n + 1}` : k; };
  raw.forEach((line, i) => {
    const [code, comment] = splitComment(line);
    if (!code.trim()) {
      if (!GENERATED.test(line)) pending.push({ n: i + 1, text: line.replace(/\s+$/, '') });
      else if (cur && /^\s/.test(line)) cur.end = i + 1;
      return;
    }
    if (!/^\s/.test(code)) {
      const w = words(code);
      const head = w.slice(0, 2).join(' ');
      cur = { kw: w[0], name: unquote(w[1] || ''), key: counted(seen, w[0] === 'pcscript' || w[0] === 'part' ? w[0] : head), line: i + 1, end: i + 1, lead: pending.map((p) => p.text), leadLine: pending[0]?.n ?? i + 1, header: line.replace(/\s+$/, ''), rows: [], keys: new Map() };
      cur.rows.push({ key: '', text: cur.header, comment: comment.trim(), before: [] });
      list.push(cur);
      pending = [];
      return;
    }
    if (!cur) return;
    cur.rows.push({ key: counted(cur.keys, innerKey(code)), text: line.replace(/\s+$/, ''), comment: comment.trim(), before: pending.map((p) => p.text) });
    cur.end = i + 1;
    pending = [];
  });
  return { list, tail: pending.map((p) => p.text), raw };
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** The note of one statement: what the person's text has that the generated one does not (null when nothing). */
function noteOf(user, gen) {
  const note = {};
  if (!same(user.lead, gen ? gen.lead : [''])) note.lead = user.lead;
  const inner = [], trail = [];
  const genRow = new Map((gen?.rows || []).map((r) => [r.key, r]));
  for (const r of user.rows) {
    const before = r.before.filter((l) => l.trim() || r.before.some((x) => x.trim()));
    if (before.length) inner.push([r.key, before]);
    if (r.comment && !GENERATED.test(r.comment) && r.comment !== genRow.get(r.key)?.comment) trail.push([r.key, r.comment]);
  }
  if (inner.length) note.in = inner;
  if (trail.length) note.trail = trail;
  return Object.keys(note).length ? note : null;
}

/** Which step a statement is: the live steps by type and name, each taken once, in order. */
function stepFinder(part) {
  const left = new Map();
  for (const f of part.features || []) { const k = f.type + '\n' + f.name; if (!left.has(k)) left.set(k, []); left.get(k).push(f); }
  return (st) => left.get(st.kw + '\n' + st.name)?.shift() || null;
}

export function takeNotes(userText, canonical, part) {
  const user = statements(userText);
  const gen = new Map(statements(canonical).list.map((s) => [s.key, s]));
  const find = stepFinder(part), other = {};
  for (const f of part.features || []) delete f.codeNote;
  for (const st of user.list) {
    const f = find(st);
    const note = noteOf(st, gen.get(st.key));
    if (!note) continue;
    if (f) f.codeNote = note;
    else other[st.key] = note;
  }
  if (user.tail.length) other['\nend'] = { lead: user.tail };
  if (Object.keys(other).length) part.codeNotes = other; else delete part.codeNotes;
  return part;
}

export function compose(canonical, part) {
  const gen = statements(canonical);
  const find = stepFinder(part), other = part.codeNotes || {};
  const out = [];
  for (const st of gen.list) {
    const f = find(st);
    const note = (f ? f.codeNote : other[st.key]) || {};
    const inner = new Map(note.in || []), trail = new Map(note.trail || []);
    out.push(...(note.lead || st.lead));
    for (const row of st.rows) {
      if (row.key) out.push(...(inner.get(row.key) || row.before));
      inner.delete(row.key);
      const add = trail.get(row.key);
      out.push(add && !row.comment ? `${row.text}   ${add}` : row.text);
    }
    // the writer's own "#@…" lines were not kept as rows: put them back after the statement
    out.push(...gen.raw.slice(st.line, st.end).filter((l) => GENERATED.test(l)));
    for (const [k, lines] of inner) if (k) out.push(...lines.filter((l) => l.trim()));   // the line they sat above is gone: kept at the step's end
  }
  out.push(...(other['\nend']?.lead || gen.tail));
  return out.filter((l) => !LOOPS.test(l)).join('\n') + '\n';   // 0.16 MW.1098: the letters' outline data is kept out of the editor; apply puts it back (withLoops)
}

const LOOPS = /^\s*#@loops[ \t]/;

/** 0.16 MW.1098: typed text + the generated script → { text, back(line) }: the text with the `#@loops` data lines of each `text` line put back after it
 *  (the editor does not show them). The reader keeps them only for a text whose words and font still fit (script-text.js stamp). */
export function withLoops(text, canonical) {
  const gen = statements(canonical), user = statements(text);
  const data = new Map();   // sketch key → text id → lines
  for (const st of gen.list) {
    for (const l of gen.raw.slice(st.line, st.end)) {
      const m = /^\s*#@loops[ \t]+(\S+)/.exec(l);
      if (m) { const by = data.get(st.key) || data.set(st.key, new Map()).get(st.key); (by.get(m[1]) || by.set(m[1], []).get(m[1])).push(l); }
    }
  }
  if (!data.size) return { text, back: (n) => n };
  const out = [], origin = [];
  const stOf = (n) => user.list.find((s) => n >= s.line && n <= s.end);
  user.raw.forEach((l, i) => {
    if (LOOPS.test(l)) return;
    out.push(l); origin.push(i + 1);
    const m = /^\s+text[ \t]+(\S+)/.exec(l), st = m && stOf(i + 1);
    const lines = st && data.get(st.key)?.get(m[1]);
    if (lines) for (const x of lines) { out.push(x); origin.push(i + 1); }
  });
  return { text: out.join('\n') + (/\n$/.test(text) ? '\n' : ''), back: (n) => origin[n - 1] ?? n };
}

export function idHints(text, part, types) {
  const list = statements(text).list.filter((s) => FEATURE_HEAD(s.kw, types));
  const live = part.features || [];
  const find = stepFinder(part), hit = new Map();
  for (const st of list) { const f = find(st); if (f) hit.set(st, f.id); }
  // a renamed step: the one unmatched live step of its type, when the text has one unmatched step of that type
  const used = new Set(hit.values());
  const freeLive = live.filter((f) => !used.has(f.id));
  const freeText = list.filter((s) => !hit.has(s));
  for (const st of freeText) {
    const c = freeLive.filter((f) => f.type === st.kw);
    if (c.length === 1 && freeText.filter((s) => s.kw === st.kw).length === 1) hit.set(st, c[0].id);
  }
  let next = Math.max(Number(part.seq) || 1, ...live.map((f) => Number(String(f.id).slice(1)) + 1).filter(Number.isFinite));
  const out = new Map();
  for (const st of list) out.set(st.line, hit.get(st) || 'f' + next++);
  return out;
}

const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const stable = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((key) => [key, x[key]])) : x));
const eq = (a, b) => (a === undefined || b === undefined ? a === b : stable(a) === stable(b));

/** `live` with the keys that differ between `before` and `after` (both read from text) taken from `after`. */
function overlay(live, before, after, skip = []) {
  const out = clone(live);
  for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (skip.includes(k) || eq(before[k], after[k])) continue;
    if (after[k] === undefined) delete out[k]; else out[k] = clone(after[k]);
  }
  return out;
}

export function mergeText(live, before, after) {
  const out = overlay(live, before, after, ['features', 'params', 'seq', 'format', 'version', 'codeNotes']);
  const by = (list) => new Map((list || []).map((f) => [f.id, f]));
  const liveBy = by(live.features), wasBy = by(before.features);
  out.features = (after.features || []).map((f) => {
    const l = liveBy.get(f.id), w = wasBy.get(f.id);
    if (!l || !w || l.type !== f.type) return clone(f);
    const g = overlay(l, w, f);
    return g;
  });
  if (!eq(before.params, after.params) && after.params) {
    const lv = new Map((live.params?.vars || []).map((v) => [v.name, v])), bv = new Map((before.params?.vars || []).map((v) => [v.name, v]));
    out.params = overlay(live.params || {}, before.params || {}, after.params, ['vars']);
    out.params.vars = (after.params.vars || []).map((v) => (lv.has(v.name) && bv.has(v.name) ? overlay(lv.get(v.name), bv.get(v.name), v) : clone(v)));
  }
  out.seq = Math.max(Number(live.seq) || 1, Number(after.seq) || 1);
  return out;
}

/** The model in a part, without the kept comments (to tell a comment edit from a change that needs a rebuild). */
export const modelOf = (part) => stable({ ...part, codeNotes: undefined, seq: undefined, features: (part.features || []).map((f) => ({ ...f, codeNote: undefined })) });

/** Line diff → [{ a0, a1, b0, b1 }] changed runs (line indices, ends excluded). */
export function diffLines(a, b) {
  const x = a.split('\n'), y = b.split('\n');
  let p = 0;
  while (p < x.length && p < y.length && x[p] === y[p]) p++;
  let s = 0;
  while (s < x.length - p && s < y.length - p && x[x.length - 1 - s] === y[y.length - 1 - s]) s++;
  const n = x.length - p - s, m = y.length - p - s;
  if (!n && !m) return [];
  if (n * m > 4e6) return [{ a0: p, a1: p + n, b0: p, b1: p + m }];
  const L = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = x[p + i] === y[p + j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const runs = [];
  let i = 0, j = 0, run = null;
  while (i < n || j < m) {
    if (i < n && j < m && x[p + i] === y[p + j]) { run = null; i++; j++; continue; }
    if (!run) runs.push((run = { a0: p + i, a1: p + i, b0: p + j, b1: p + j }));
    if (j >= m || (i < n && L[i + 1][j] >= L[i][j + 1])) run.a1 = p + ++i; else run.b1 = p + ++j;
  }
  return runs;
}

/** Where the character position `pos` of text a is in text b: the same line and column where the line stays. */
export function mapOffset(a, b, pos) {
  const head = a.slice(0, pos).split('\n');
  let line = head.length - 1, col = head[line].length, delta = 0;
  for (const r of diffLines(a, b)) {
    if (line < r.a0) break;
    if (line < r.a1) { const k = Math.min(line - r.a0, Math.max(0, r.b1 - r.b0 - 1)); line = r.b0 + k - delta; break; }
    delta += (r.b1 - r.b0) - (r.a1 - r.a0);
  }
  const y = b.split('\n');
  const to = Math.max(0, Math.min(y.length - 1, line + delta));
  let at = 0;
  for (let i = 0; i < to; i++) at += y[i].length + 1;
  return at + Math.min(col, y[to].length);
}

/** The 1-based lines of b that are new or changed against a (blank lines left out). */
export function changedLines(a, b) {
  const y = b.split('\n'), out = [];
  for (const r of diffLines(a, b)) for (let i = r.b0; i < r.b1; i++) if (y[i].trim()) out.push(i + 1);
  return out;
}

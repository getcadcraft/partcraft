/* SPDX-License-Identifier: Apache-2.0 */
/**
 * part-talk.js — the conversation an assistant hands in, kept with the part (0.16 MW.1447; DOM-free, no words of its own).
 *
 *   part.talk = { keep: true, turns: [{ id, at, who, asked, answered, steps: [{ label, tool, at, point? }] }], dropped? }
 *
 * `at` is a UTC time "2026-12-23T08:00:00Z". The key is written only while the person's tick is on or turns are there (so the tick
 * itself is kept); an older build builds the part from the keys it knows and ignores it (no version change). Nothing here is an
 * undo step of the model and nothing asks for a rebuild: the caller changes the part outside the undo history and marks it changed.
 * The app reads nobody's chat: only what is handed to the tool is kept. `point` is the id of a restore point that holds the part as
 * it was before the step; no packed state is ever written here.
 */
export const LIMITS = Object.freeze({ turns: 2000, chars: 8000, steps: 50, label: 200, who: 40, tool: 60 });
export const CUT = ' […]';
/** Steps made with no turn handed in become a turn of their own after this long. */
export const HOLD_MS = 10 * 60 * 1000;

const BAD = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g;
/** Words from outside: no control or direction characters; line breaks and tabs stay. */
function words(s, max) {
  const v = String(s ?? '').replace(/\r\n?/g, '\n').replace(BAD, ' ');
  if (v.length <= max) return v;
  let head = v.slice(0, max - CUT.length);
  if (/[\ud800-\udbff]$/.test(head)) head = head.slice(0, -1);   // never half of a character pair
  return head + CUT;
}
const line = (s, max) => words(s, 4 * max).replace(/\s+/g, ' ').trim().slice(0, max);
const isTime = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(s);
export const utc = (ms = Date.now()) => new Date(ms).toISOString().slice(0, 19) + 'Z';
const timeOf = (v) => (isTime(v) ? v : typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 8e15 ? utc(v) : '');
const isId = (s) => typeof s === 'string' && /^t[a-z0-9]{1,30}$/.test(s);
const newId = () => 't' + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36);
const obj = (v) => v && typeof v === 'object' && !Array.isArray(v);

function cleanStep(s) {
  if (!obj(s)) return null;
  const label = line(s.label, LIMITS.label);
  if (!label) return null;
  const out = { label, tool: line(s.tool, LIMITS.tool), at: timeOf(s.at) };
  if (typeof s.point === 'string' && /^p[a-z0-9]{1,40}$/.test(s.point)) out.point = s.point;
  return out;
}
const cleanSteps = (list) => (Array.isArray(list) ? list : []).slice(0, 4 * LIMITS.steps).map(cleanStep).filter(Boolean).slice(-LIMITS.steps);

function cleanTurn(v) {
  if (!obj(v)) return null;
  const t = { id: isId(v.id) ? v.id : newId(), at: timeOf(v.at), who: line(v.who, LIMITS.who), asked: words(v.asked, LIMITS.chars), answered: words(v.answered, LIMITS.chars), steps: cleanSteps(v.steps) };
  return t.asked || t.answered || t.steps.length ? t : null;
}

/** A file's `talk` → clean, or null when there is nothing to keep (tick off and no turns). */
export function cleanTalk(v) {
  if (!obj(v)) return null;
  const all = (Array.isArray(v.turns) ? v.turns : []).map(cleanTurn).filter(Boolean);
  const over = Math.max(0, all.length - LIMITS.turns);
  const turns = all.slice(over);
  const ids = new Set();
  for (const t of turns) { while (ids.has(t.id)) t.id = newId(); ids.add(t.id); }
  const dropped = (Number.isSafeInteger(v.dropped) && v.dropped > 0 ? v.dropped : 0) + over;
  const keep = v.keep === true;
  if (!keep && !turns.length) return null;
  return { keep, turns, ...(dropped ? { dropped } : {}) };
}

export const isKeeping = (part) => part?.talk?.keep === true;
export const turnsOf = (part) => part?.talk?.turns || [];
export const droppedOf = (part) => part?.talk?.dropped || 0;
export const turnById = (part, id) => turnsOf(part).find((t) => t.id === id) || null;

/** The person's tick. Off with no turns: the key goes. */
export function setKeep(part, on) {
  if (on) { part.talk = part.talk || { keep: true, turns: [] }; part.talk.keep = true; return; }
  if (!part.talk) return;
  part.talk.keep = false;
  if (!part.talk.turns.length) delete part.talk;
}

/** Add one turn (the oldest go past the limit and are counted). → the turn, or null when there is nothing in it. */
export function addTurn(part, { who = '', asked = '', answered = '', at = Date.now(), steps = [] } = {}) {
  const turn = cleanTurn({ who, asked, answered, at: timeOf(at) || utc(), steps });
  if (!turn) return null;
  const talk = part.talk || (part.talk = { keep: false, turns: [] });
  while (talk.turns.some((t) => t.id === turn.id)) turn.id = newId();
  talk.turns.push(turn);
  const over = talk.turns.length - LIMITS.turns;
  if (over > 0) { talk.turns.splice(0, over); talk.dropped = (talk.dropped || 0) + over; }
  return turn;
}

/** More steps under a turn (50 at most: the newest stay). */
export function addSteps(part, id, steps) {
  const turn = turnById(part, id);
  if (!turn) return null;
  turn.steps = [...turn.steps, ...cleanSteps(steps)].slice(-LIMITS.steps);
  return turn;
}

export function removeTurn(part, id) {
  const list = turnsOf(part), i = list.findIndex((t) => t.id === id);
  if (i < 0) return false;
  list.splice(i, 1);
  if (!list.length && !part.talk.keep) delete part.talk;
  return true;
}

/** All turns away and the dropped count with them; the tick stays. */
export function clearTalk(part) {
  if (!part.talk) return;
  if (part.talk.keep) part.talk = { keep: true, turns: [] }; else delete part.talk;
}

/** Turns that hold every word (any case) somewhere in what was asked, answered or in the steps. */
export function findTurns(part, query) {
  const want = String(query ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!want.length) return turnsOf(part).slice();
  return turnsOf(part).filter((t) => {
    const hay = [t.asked, t.answered, ...t.steps.map((s) => s.label)].join('\n').toLowerCase();
    return want.every((w) => hay.includes(w));
  });
}

/**
 * 0.16 MW.1448: the conversations of the parts of an assembly, read only. items = one row per placed copy:
 *   { name, path, part, unread? }   path = the sub-assembly names joined ('' at the top); unread = not loaded, so it is not searched.
 * The same part placed several times is searched once (`placed` counts its copies, `paths` their places).
 * → { list: [{ partName, path, paths, placed, part }] (the parts read), parts, withTalk, turns, notRead }
 */
export function partsAcross(items = []) {
  const byKey = new Map(), ids = new Map();
  let serial = 0;
  for (const it of items) {
    const part = it?.part;
    if (!part) continue;
    if (!ids.has(part)) ids.set(part, ++serial);
    // copies of one file kept as two definitions (two configurations) hold the same turns: one part
    const key = turnsOf(part).length ? JSON.stringify([it.name, turnsOf(part).map((t) => t.id)]) : ids.get(part);
    let row = byKey.get(key);
    if (!row) byKey.set(key, row = { partName: String(it.name ?? ''), path: String(it.path ?? ''), paths: [], placed: 0, part: null });
    row.placed++;
    if (!row.paths.includes(String(it.path ?? ''))) row.paths.push(String(it.path ?? ''));
    if (!it.unread && !row.part) row.part = part;
  }
  const all = [...byKey.values()], list = all.filter((r) => r.part);
  return {
    list, parts: all.length, notRead: all.length - list.length,
    withTalk: list.filter((r) => isKeeping(r.part) || turnsOf(r.part).length).length,
    turns: list.reduce((n, r) => n + turnsOf(r.part).length, 0),
  };
}

/** Turns of all those parts that hold every word, newest first. → { hits: [{ partName, path, paths, placed, turn }], found, parts, withTalk, turns, notRead } */
export function findAcross(items, query = '', { limit = 20, part: name = '' } = {}) {
  const { list, ...counts } = partsAcross(items);
  const want = String(name ?? '').trim().toLowerCase();
  const all = [];
  for (const row of list) {
    if (want && !row.partName.toLowerCase().includes(want)) continue;
    const { part, ...where } = row;
    for (const turn of findTurns(part, query)) all.push({ ...where, turn });
  }
  all.reverse();   // of two turns with the same time the later one comes first
  all.sort((a, b) => (b.turn.at > a.turn.at ? 1 : b.turn.at < a.turn.at ? -1 : 0));
  const max = limit >= 100000 ? all.length : Math.min(100, Math.max(1, Math.floor(Number(limit)) || 20));   // 100000: all (findInAssembly)
  return { hits: all.slice(0, max), found: all.length, ...counts };
}

/**
 * 0.16 MW.1502: the name of a sub-assembly's place. A group taken from a file already carries its parent's name in front.
 */
export const placeName = (names = []) => names.reduce((at, n) => (!at || String(n).startsWith(at + ' / ') ? String(n) : at + ' / ' + n), '');

/**
 * 0.16 MW.1502: an assembly keeps a conversation of its own (asm.talk, the same shape as a part's) and each sub-assembly taken from a
 * file carries that file's (asm.subs[i].talk). asm = { name, own: asm, subs: [{ name, path, holder }] }.
 * Occurrences of one file (the same turns) are one row. → { own, subs: [{ name, path, paths, placed, holder }] }
 */
export function assemblyRows({ name = '', own = null, subs = [] } = {}) {
  const byKey = new Map();
  for (const s of subs) {
    if (!turnsOf(s.holder).length) continue;
    const key = JSON.stringify(turnsOf(s.holder).map((t) => [t.id, t.at]));
    let row = byKey.get(key);
    if (!row) byKey.set(key, row = { name: String(s.name ?? ''), path: String(s.path ?? ''), paths: [], placed: 0, holder: s.holder });
    row.placed++;
    row.paths.push(String(s.path ?? ''));
  }
  return { own: { name: String(name ?? ''), path: '', holder: own }, subs: [...byKey.values()] };
}
const newestFirst = (turns) => turns.slice().reverse().sort((a, b) => (b.at > a.at ? 1 : b.at < a.at ? -1 : 0));

/**
 * What an assembly's search finds, in this order: its own turns, each sub-assembly's, then the placed parts (findAcross), newest
 * first inside each. part = narrow to parts (leaves the assembly's out); where 'assembly' = the assembly and its sub-assemblies only.
 * → { hits: [{ in: 'assembly' | 'sub' | 'part', name, path, paths?, placed?, partName?, turn }], found, parts, withTalk, turns, notRead, subs }
 */
export function findInAssembly(asm, items, query = '', { limit = 20, part = '', where = '' } = {}) {
  const { own, subs } = assemblyRows(asm);
  const all = [], narrow = String(part ?? '').trim();
  if (!narrow) {
    for (const turn of newestFirst(findTurns(own.holder, query))) all.push({ in: 'assembly', name: own.name, path: '', turn });
    for (const { holder, ...row } of subs) for (const turn of newestFirst(findTurns(holder, query))) all.push({ in: 'sub', ...row, turn });
  }
  const p = findAcross(where === 'assembly' ? [] : items, query, { limit: 100000, part: narrow });
  for (const h of p.hits) all.push({ in: 'part', name: h.partName, ...h });
  const max = Math.min(100, Math.max(1, Math.floor(Number(limit)) || 20));
  return {
    hits: all.slice(0, max), found: all.length, parts: p.parts, withTalk: p.withTalk, notRead: p.notRead,
    turns: p.turns + turnsOf(own.holder).length + subs.reduce((n, r) => n + turnsOf(r.holder).length, 0), subs: subs.length,
  };
}

/** Plain text for Save as text, oldest first. head = { title, asked, answered, steps, when(at) } (the words come from the caller). */
export function talkText(part, head = {}) {
  const h = { title: '', asked: 'Asked', answered: 'Answered', steps: 'Steps', when: (at) => at, ...head };
  const out = h.title ? [h.title, ''] : [];
  turnsOf(part).forEach((t, i) => {
    out.push((i + 1) + '. ' + [h.when(t.at), t.who].filter(Boolean).join(' · '));
    if (t.asked) out.push(h.asked + ':', t.asked);
    if (t.answered) out.push(h.answered + ':', t.answered);
    if (t.steps.length) out.push(h.steps + ':', ...t.steps.map((s) => '- ' + s.label));
    out.push('');
  });
  return out.join('\n');
}

/**
 * The steps of a turn that is not handed in yet, per part and assistant. A step waits here; hand-in takes it. A step that waited
 * `wait` since the last one becomes a turn of its own (asked and answered empty), so steps are never lost. flush() does that at
 * once (before the part is saved); a turn handed in afterwards within the wait fills that same turn.
 *
 *   createHold({ write(part, fn), wait, setTimer, clearTimer }) → { step(part, who, step), handIn(part, data) → turn | null,
 *     flush(part), drop(part), pending(part) }
 *   write(part, fn) runs fn, the one place a change of the part happens here (the app keeps it out of the undo history).
 */
export function createHold({ write = (part, fn) => fn(), wait = HOLD_MS, setTimer = (f, ms) => setTimeout(f, ms), clearTimer = (h) => clearTimeout(h) } = {}) {
  let rows = [];   // { part, who, steps, open, timer }
  const find = (part, who) => rows.find((r) => r.part === part && r.who === who);
  const stop = (r) => { if (r.timer !== null) clearTimer(r.timer); r.timer = null; };
  const gone = (r) => { stop(r); rows = rows.filter((x) => x !== r); };
  function settle(r) {
    if (!r.steps.length || !isKeeping(r.part)) return null;
    const steps = r.steps; r.steps = [];
    let turn = null;
    write(r.part, () => {
      turn = r.open && turnById(r.part, r.open) ? addSteps(r.part, r.open, steps) : addTurn(r.part, { who: r.who, at: steps[0].at || undefined, steps });
    });
    r.open = turn?.id || null;
    return turn;
  }
  function arm(r, ms) {
    stop(r);
    r.timer = setTimer(() => { r.timer = null; settle(r); gone(r); }, ms);
  }
  return {
    wait,
    set waitFor(ms) { wait = ms; for (const r of rows) if (r.steps.length) arm(r, ms); },
    step(part, who, step) {
      if (!isKeeping(part)) return;
      const name = line(who, LIMITS.who);
      let r = find(part, name);
      if (!r) rows.push(r = { part, who: name, steps: [], open: null, timer: null });
      r.steps = [...r.steps, step].slice(-LIMITS.steps);
      arm(r, wait);
    },
    handIn(part, { who = '', asked = '', answered = '', at = Date.now() } = {}) {
      const name = line(who, LIMITS.who), r = find(part, name);
      const steps = r ? r.steps : [];
      let turn = null;
      write(part, () => {
        const open = r?.open ? turnById(part, r.open) : null;
        if (open && !open.asked && !open.answered) {
          open.asked = words(asked, LIMITS.chars); open.answered = words(answered, LIMITS.chars);
          turn = addSteps(part, open.id, steps);
        } else turn = addTurn(part, { who: name, asked, answered, at, steps });
      });
      if (r && turn) gone(r);
      return turn;
    },
    flush(part) { return rows.filter((r) => r.part === part).map(settle).filter(Boolean); },
    /** Forget what waits for this part (the person switched the tick off, or cleared). */
    drop(part) { for (const r of rows.filter((x) => x.part === part)) gone(r); },
    /** The same file read back as a new object (an assembly's undo, MW.1502): what waits moves with it. */
    move(from, to) { for (const r of rows) if (r.part === from) r.part = to; },
    pending: (part) => rows.filter((r) => r.part === part).reduce((n, r) => n + r.steps.length, 0),
  };
}

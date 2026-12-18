/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-fixtures.js — vises, clamps and blocks of a setup (DOM-free; 0.16 MW.993): the record, its solids, the check of the
 * toolpaths against them and the named fixtures kept in the browser.
 *
 *   setup.fixtures: at most 24 of {id, name, kind 'vise'|'clamp'|'block', x, y, z, turn (degrees about Z), …sizes (mm)}
 *     vise   jawW, jawH, jawT, opening, base   two jaw plates across Y at turn 0, the base under them
 *     clamp  l, w, h, boltD, boltH             a bar (l along X at turn 0) with the bolt standing boltH above its middle
 *     block  l, w, h
 *   (x, y) is the middle of the fixture, z its underside. They are numbers in the machine's axes about the part's model origin,
 *   not about the work origin, so choosing another work origin moves no fixture off the stock; the panel and the sheet show
 *   them in work coordinates (stored − origin).
 *
 * The check. No move may touch a fixture: the cutter (a disc of its radius at the tip, taken to go on upward for ever), the
 * shank and the holder are tested against the fixture's triangles along cutting moves and fast moves alike, with no side
 * allowance. A fixture stands once on the table: a pattern repeats the program, not the vise.
 */
import { t } from './i18n.js';
import { partTop, holderDiscs } from './cam-holder.js';

/** The language key of a size field (keys are lower case). */
export const sizeKey = (k) => 'mfg.fix.f.' + k.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase());
export const FIXTURES_MAX = 24;
export const FIXTURES_KEY = 'partcraft.fixtures';
export const LIBRARY_MAX = 200;
export const LIBRARY_BYTES = 5e5;
export const FIXTURE_SAMPLE_CAP = 200000;
const RED_CAP = 3000, TOL_Z = 0.02;

/** kind → [[field, lowest, highest, default]] */
export const FIXTURE_SIZES = {
  vise: [['jawW', 5, 1000, 100], ['jawH', 1, 500, 40], ['jawT', 1, 500, 20], ['opening', 0, 2000, 60], ['base', 0, 500, 50]],
  clamp: [['l', 1, 1000, 60], ['w', 1, 1000, 20], ['h', 0.5, 500, 12], ['boltD', 1, 100, 10], ['boltH', 0, 500, 20]],
  block: [['l', 0.5, 2000, 40], ['w', 0.5, 2000, 40], ['h', 0.5, 2000, 20]],
};

const clean = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 60);
const inRange = (v, lo, hi, what) => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) throw new Error(t('mfg.tool.err.range', { what }));
  return v;
};

/** A fixture from untrusted data (part files, libraries): every field range-checked, nothing else kept. */
export function readFixture(j) {
  if (!j || typeof j !== 'object' || !Object.hasOwn(FIXTURE_SIZES, j.kind)) throw new Error(t('mfg.fix.err.kind'));
  if (typeof j.id !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(j.id)) throw new Error(t('mfg.fix.err.kind'));
  const what = t('mfg.fix.title');
  const out = { id: j.id, name: clean(j.name), kind: j.kind, x: inRange(j.x, -1e5, 1e5, 'X'), y: inRange(j.y, -1e5, 1e5, 'Y'), z: inRange(j.z, -1e5, 1e5, 'Z'), turn: inRange(j.turn ?? 0, -360, 360, t('mfg.fix.turn')) };
  for (const [key, lo, hi] of FIXTURE_SIZES[j.kind]) out[key] = inRange(j[key], lo, hi, `${what}: ${t(sizeKey(key))}`);
  return out;
}

export function readFixtures(list) {
  if (!Array.isArray(list) || list.length > FIXTURES_MAX) throw new Error(t('mfg.fix.err.many', { max: FIXTURES_MAX }));
  const out = list.map(readFixture);
  if (new Set(out.map((f) => f.id)).size !== out.length) throw new Error(t('mfg.fix.err.kind'));
  return out;
}

/** A new fixture of a kind with the first sizes; `more` overrides. */
export function newFixture(kind, id, more = {}) {
  const sizes = Object.fromEntries(FIXTURE_SIZES[kind].map(([k, , , d]) => [k, d]));
  return { id, name: '', kind, x: 0, y: 0, z: 0, turn: 0, ...sizes, ...more };
}
export const fixtureName = (f) => f.name || t('mfg.fix.kind.' + f.kind);

/** A vise around a stock box (stored frame): the jaws on its two Y faces, the jaw top `grip` below the stock top. */
export function viseAroundStock(f, min, max, grip) {
  return { ...f, x: +((min[0] + max[0]) / 2).toFixed(4), y: +((min[1] + max[1]) / 2).toFixed(4), z: +(max[2] - grip - f.jawH - f.base).toFixed(4), turn: 0, opening: +(max[1] - min[1]).toFixed(4) };
}

// ---------------------------------------------------------------- solids

/** The boxes and cylinders a fixture is made of, about its own middle and underside, before the turn. */
function solids(f) {
  const box = (cx, cy, z0, sx, sy, sz) => ({ cx, cy, z0, sx, sy, sz });
  if (f.kind === 'vise') {
    const y = f.opening / 2 + f.jawT / 2;
    const out = [box(0, -y, f.base, f.jawW, f.jawT, f.jawH), box(0, y, f.base, f.jawW, f.jawT, f.jawH)];
    if (f.base > 0) out.push(box(0, 0, 0, f.jawW, f.opening + 2 * f.jawT, f.base));
    return out;
  }
  if (f.kind === 'clamp') {
    const out = [box(0, 0, 0, f.l, f.w, f.h)];
    if (f.boltH > 0) out.push({ cx: 0, cy: 0, z0: f.h, r: f.boltD / 2, sz: f.boltH });
    return out;
  }
  return [box(0, 0, 0, f.l, f.w, f.h)];
}
/** The smallest width across a fixture: a path sampled more coarsely than this could step over it. */
export const smallestWidth = (f) => (f.kind === 'vise' ? Math.min(f.jawT, f.jawW) : f.kind === 'clamp' ? Math.min(f.l, f.w, f.boltH > 0 ? f.boltD : f.w) : Math.min(f.l, f.w));

const SEG = 32;
/** Closed triangles of one fixture → {positions (Float64Array), indices (Uint32Array)}; `origin` is taken off every point. */
export function fixtureMesh(f, origin = [0, 0, 0]) {
  const P = [], I = [];
  const c = Math.cos((f.turn * Math.PI) / 180), s = Math.sin((f.turn * Math.PI) / 180);
  const vert = (x, y, z) => { P.push(f.x + c * x - s * y - origin[0], f.y + s * x + c * y - origin[1], f.z + z - origin[2]); return P.length / 3 - 1; };
  /** A prism over an outline given counter-clockwise: walls and both ends, faces outward. */
  const prism = (outline, z0, z1) => {
    const n = outline.length, lo = outline.map(([x, y]) => vert(x, y, z0)), hi = outline.map(([x, y]) => vert(x, y, z1));
    for (let i = 0; i < n; i++) { const k = (i + 1) % n; I.push(lo[i], lo[k], hi[k], lo[i], hi[k], hi[i]); }
    for (let i = 1; i + 1 < n; i++) I.push(hi[0], hi[i], hi[i + 1], lo[0], lo[i + 1], lo[i]);
  };
  for (const q of solids(f)) {
    if (q.r) prism(Array.from({ length: SEG }, (_, i) => { const a = (2 * Math.PI * i) / SEG, R = q.r / Math.cos(Math.PI / SEG); return [q.cx + R * Math.cos(a), q.cy + R * Math.sin(a)]; }), q.z0, q.z0 + q.sz);   // outside the circle: never too small
    else if (q.sy > 0) prism([[q.cx - q.sx / 2, q.cy - q.sy / 2], [q.cx + q.sx / 2, q.cy - q.sy / 2], [q.cx + q.sx / 2, q.cy + q.sy / 2], [q.cx - q.sx / 2, q.cy + q.sy / 2]], q.z0, q.z0 + q.sz);
  }
  return { positions: Float64Array.from(P), indices: Uint32Array.from(I) };
}
/** Every fixture's triangles as one mesh. */
export function fixturesMesh(list, origin) {
  const P = [], I = [];
  for (const f of list) {
    const m = fixtureMesh(f, origin), at = P.length / 3;
    for (const v of m.positions) P.push(v);
    for (const i of m.indices) I.push(i + at);
  }
  return { positions: Float64Array.from(P), indices: Uint32Array.from(I) };
}

// ---------------------------------------------------------------- the check

/** Why fixtures are drawn but not checked in this study → 'turn' | 'sides' | 'rotary' | null. `groups` = cam.js OP_GROUPS. */
export function fixtureRefusal(study, groups) {
  const s = study.setup, ops = study.ops.filter((o) => !o.suppressed);
  if (ops.some((o) => groups[o.type] === 'turn')) return 'turn';
  if (s.sides) return 'sides';
  if ((s.machine.kin || 'none') !== 'none' || ops.some((o) => groups[o.type] === 'multi')) return 'rotary';
  return null;
}

const lengthOf = (s) => (s.k !== 'arc' ? Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1], s.b[2] - s.a[2]) : Math.hypot(Math.abs(s.sw) * Math.hypot(s.a[0] - s.c[0], s.a[1] - s.c[1]), s.b[2] - s.a[2]));
const pointAt = (s, u) => {
  if (s.k !== 'arc') return [s.a[0] + (s.b[0] - s.a[0]) * u, s.a[1] + (s.b[1] - s.a[1]) * u, s.a[2] + (s.b[2] - s.a[2]) * u];
  const r = Math.hypot(s.a[0] - s.c[0], s.a[1] - s.c[1]), an = Math.atan2(s.a[1] - s.c[1], s.a[0] - s.c[0]) + s.sw * u;
  return [s.c[0] + r * Math.cos(an), s.c[1] + r * Math.sin(an), s.a[2] + (s.b[2] - s.a[2]) * u];
};

/** The fixtures ready to be looked at, in the work frame. */
export function obstacles(list, origin) {
  return list.map((f) => {
    const mesh = fixtureMesh(f, origin), P = mesh.positions;
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], P[i + k]); max[k] = Math.max(max[k], P[i + k]); }
    return { id: f.id, name: fixtureName(f), thin: smallestWidth(f), mesh, min, max };
  });
}

/**
 * One operation's moves against the fixtures. `segs` as cam-paths.segments gives them, `tool` with or without a holder.
 * → {status 'clear'|'hit'|'unchecked', list [{id, name, at, depth, part 'cutter'|'shank'|'holder', fast}], red, hits, capped?, samples}
 */
export function checkFixtureMoves(tool, fixtures, segs, cap = FIXTURE_SAMPLE_CAP) {
  const discs = [{ h: 0, r: tool.d / 2, part: 'cutter' }];
  if (tool.holder) {
    const { shank, holder } = holderDiscs(tool);
    discs.push(...shank.map((d) => ({ ...d, part: 'shank' })), ...holder.map((d) => ({ ...d, part: 'holder' })));
  }
  const reach = Math.max(...discs.map((d) => d.r));
  const thin = Math.min(...fixtures.map((f) => f.thin));
  const fine = Math.max(0.1, Math.min(1, Math.max(0.25, tool.d / 6), thin / 2));
  // only moves that pass over or beside a fixture, and go below its top, are sampled
  const near = [];
  for (const s of segs) {
    const rad = s.k === 'arc' ? Math.hypot(s.a[0] - s.c[0], s.a[1] - s.c[1]) : 0;
    const lo = [0, 1].map((k) => (s.k === 'arc' ? s.c[k] - rad : Math.min(s.a[k], s.b[k])) - reach);
    const hi = [0, 1].map((k) => (s.k === 'arc' ? s.c[k] + rad : Math.max(s.a[k], s.b[k])) + reach);
    const low = Math.min(s.a[2], s.b[2]);
    if (fixtures.some((f) => low < f.max[2] && lo[0] <= f.max[0] && hi[0] >= f.min[0] && lo[1] <= f.max[1] && hi[1] >= f.min[1])) near.push(s);
  }
  const total = near.reduce((n, s) => n + lengthOf(s), 0);
  const step = Math.max(fine, total / Math.max(1, cap - near.length));
  const capped = step > thin + 1e-9 ? step : null;
  const found = new Map(), red = [], hits = [];
  let samples = 0;
  const sample = (p, fast) => {
    const [x, y, z] = p;
    let hit = false;
    samples++;
    for (const f of fixtures) {
      if (z >= f.max[2] || x + reach < f.min[0] || x - reach > f.max[0] || y + reach < f.min[1] || y - reach > f.max[1]) continue;
      for (const d of discs) {
        const floor = z + d.h + TOL_Z;
        if (floor >= f.max[2]) continue;
        const top = partTop(f.mesh, x, y, d.r - 1e-6, floor);
        if (!(top > floor)) continue;
        hit = true;
        const depth = top - z - d.h;
        const was = found.get(f.id);
        if (!was) found.set(f.id, { id: f.id, name: f.name, at: p, depth, part: d.part, fast });
        else { if (depth > was.depth) Object.assign(was, { at: p, depth, part: d.part }); if (fast) was.fast = true; }
      }
    }
    return hit;
  };
  for (const s of near) {
    const n = Math.max(1, Math.ceil(lengthOf(s) / step)), fast = s.k === 'rapid';
    let prev = null, prevHit = false;
    for (let i = 0; i <= n; i++) {
      const p = pointAt(s, i / n), hit = sample(p, fast);
      if (hit && red.length < RED_CAP * 6) {
        const q = prev && (prevHit || i > 0) ? prev : pointAt(s, Math.min(1, (i + 1) / n));
        red.push(q[0], q[1], q[2], p[0], p[1], p[2]);
      }
      prev = p; prevHit = hit;
    }
    if (prevHit && hits.length < RED_CAP) hits.push(s.b.slice());
  }
  const list = [...found.values()];
  return { status: list.length ? 'hit' : capped ? 'unchecked' : 'clear', list, red, hits, ...(capped ? { capped } : {}), samples };
}

/** The sentences for an operation's warning list (lengths in millimeters; the panel shows them in the part's unit). */
export function fixtureWarnings(r) {
  const f = (v) => String(+v.toFixed(2));
  const out = (r.list || []).map((h) => t('mfg.fix.warn.' + h.part, { name: h.name, x: f(h.at[0]), y: f(h.at[1]), z: f(h.at[2]), depth: f(h.depth) }) + (h.fast ? ' ' + t('mfg.fix.warn_fast') : ''));
  if (r.capped) out.push(t('mfg.fix.warn_capped', { step: f(r.capped) }));
  if (r.reason === 'tilted') out.push(t('mfg.fix.warn_tilted'));
  return out;
}

/**
 * The whole program against the setup's fixtures, after a pattern has put the moves at every place. The first section of each
 * operation gets the record `fixture` for all its places, and its warnings. `segmentsOf` = cam-paths.segments, `frameKey` its own.
 */
export function checkProgramFixtures(paths, { fixtures, origin, groups, segmentsOf, refused = null }) {
  if (!fixtures?.length) return paths;
  const solid = refused ? null : obstacles(fixtures, origin);
  const byOp = new Map();
  let last = null;
  for (const p of paths) {
    const kind = groups[p.op.type];
    if (!p.moves?.length || p.error || p.suppressed || !p.tool || (kind !== 'mill' && kind !== 'probe')) { if (p.moves?.length) last = null; continue; }
    let rec = byOp.get(p.op.id);
    if (!rec) { rec = { first: p, result: { status: 'clear', list: [], red: [], hits: [] } }; byOp.set(p.op.id, rec); }
    const tilted = !!p.frame?.Q;
    if (refused || tilted) { rec.result.status = 'unchecked'; rec.result.reason = refused || 'tilted'; last = null; continue; }
    const segs = segmentsOf([p], last && last.tool === p.tool.id ? last.at : null);
    const r = checkFixtureMoves(p.tool, solid, segs), all = rec.result;
    for (const h of r.list) {
      const was = all.list.find((x) => x.id === h.id);
      if (!was) all.list.push(h);
      else { const fast = was.fast || h.fast; if (h.depth > was.depth) Object.assign(was, h); was.fast = fast; }
    }
    for (const v of r.red) if (all.red.length < RED_CAP * 6) all.red.push(v);
    for (const v of r.hits) if (all.hits.length < RED_CAP) all.hits.push(v);
    if (r.capped) all.capped = Math.max(all.capped || 0, r.capped);
    all.status = all.list.length ? 'hit' : all.capped ? 'unchecked' : all.status === 'unchecked' ? 'unchecked' : 'clear';
    if (segs.length) last = { tool: p.tool.id, at: segs[segs.length - 1].b };
  }
  for (const { first, result } of byOp.values()) {
    first.fixture = result;
    if (result.reason === 'tilted' || !result.reason) first.warnings.push(...fixtureWarnings(result));
  }
  return paths;
}

// ---------------------------------------------------------------- named fixtures kept in the browser

/** Our own round sizes, a place to start from: not any maker's vise. */
export function starterFixtures() {
  return [100, 125, 150].map((w) => newFixture('vise', 'start' + w, { name: t('mfg.fix.starter', { w }), jawW: w, jawH: Math.round(w * 0.4), jawT: Math.round(w * 0.2), opening: w, base: Math.round(w * 0.5) }));
}
const store = () => { try { return globalThis.localStorage || null; } catch { return null; } };
export function savedFixtures(storage = store()) {
  try {
    const raw = storage && storage.getItem(FIXTURES_KEY);
    if (!raw || raw.length > LIBRARY_BYTES) return [];
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list.slice(0, LIBRARY_MAX).map((f) => { try { return readFixture(f); } catch { return null; } }).filter((f) => f && f.name) : [];
  } catch { return []; }
}
/** Keep a named fixture; one of the same name is replaced. Its place is not part of it. → true when the browser kept it */
export function saveFixture(fixture, storage = store()) {
  if (!storage || !fixture.name) return false;
  const list = savedFixtures(storage).filter((f) => f.name !== clean(fixture.name));
  if (list.length >= LIBRARY_MAX) return false;
  list.push(readFixture({ ...fixture, x: 0, y: 0, z: 0 }));
  try { const raw = JSON.stringify(list); if (raw.length > LIBRARY_BYTES) return false; storage.setItem(FIXTURES_KEY, raw); return true; } catch { return false; }
}
export function deleteFixture(name, storage = store()) {
  if (!storage) return false;
  const list = savedFixtures(storage), left = list.filter((f) => f.name !== name);
  if (left.length === list.length) return false;
  try { storage.setItem(FIXTURES_KEY, JSON.stringify(left)); return true; } catch { return false; }
}
/** What the library offers: the saved ones, or the starters while there is none. */
export const libraryFixtures = (storage = store()) => { const own = savedFixtures(storage); return own.length ? own : starterFixtures(); };

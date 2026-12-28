/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-tools.js — PartCraft's cutting tools and feeds/speeds (DOM-free).
 *
 *   tool {id, number (T word, 1–999), kind flat|ball|bull|drill|chamfer|face|turn|groove|probe, name, d (mm), flutes, fluteLen,
 *         cornerR (bull), angle (included: drill point 118, chamfer 90), tipD (chamfer), coating material
 *         carbide|hss, vc (m/min) | null, fz (mm/tooth; drills: mm/rev) | null, rpm | null, feed (mm/min) | null}
 *   speeds(tool, material, machine) → {rpm, feed, plunge, ramp, vc, fz, clamped, source}
 *
 * Spindle speed n = 1000·vc / (π·d) and feed = n · z · fz (drills: feed = n · f, f per revolution) — the
 * standard relations. When n passes the machine's maximum it is clamped and the feed follows it (chip load
 * kept). Plunge = feed / 3, ramp = feed / 2.
 *
 * Default cutting speeds and chip loads are STARTING VALUES (carbide end mills; HSS at 0.35 × the cutting
 * speed), taken toward the conservative end of the ranges in Machinery's Handbook (speeds and feeds
 * tables) and end-mill makers' published charts (Harvey Tool, Kennametal). They are not tuned for any
 * machine; check your tool maker's chart and override vc/fz/rpm/feed per tool.
 *
 * 0.11 CAM.5/CAM.6 — lathe tools and the probe reuse the same record:
 *   turn    a turning insert: cornerR = nose radius, angle = the insert's included angle (55, 80 …), lead = the cutting edge
 *           angle against the feed direction (93 = the usual facing-and-turning holder), d = the insert's size (not used by paths)
 *   groove  a grooving / parting blade: d = the blade's WIDTH, cornerR = corner radius, fluteLen = how deep it can go
 *   probe   a touch probe: d = the stylus ball's diameter, fluteLen = the stylus length; it never turns (rpm 0), feed = probing feed
 * Lathe feeds are per revolution (fz, mm/rev) and the speed is a surface speed (vc, m/min) the control holds (G96), or a fixed
 * rpm when the tool has one. LATHE_FEED holds the starting feeds per revolution.
 */
import { t } from './i18n.js';
import { readHolder } from './cam-holder.js';   // 0.15 MW.822: a tool may carry its holder

// labels are getters (read on use: workers import this before their language catalog arrives)
export const KINDS = {
  flat: { get label() { return t('mfg.tool.kind.flat'); }, mills: true },
  ball: { get label() { return t('mfg.tool.kind.ball'); }, mills: true },
  bull: { get label() { return t('mfg.tool.kind.bull'); }, mills: true },
  drill: { get label() { return t('mfg.tool.kind.drill'); }, mills: false },
  chamfer: { get label() { return t('mfg.tool.kind.chamfer'); }, mills: true },
  face: { get label() { return t('mfg.tool.kind.face'); }, mills: true },
  turn: { get label() { return t('mfg.tool.kind.turn'); }, mills: false, lathe: true },
  groove: { get label() { return t('mfg.tool.kind.groove'); }, mills: false, lathe: true },
  probe: { get label() { return t('mfg.tool.kind.probe'); }, mills: false, probe: true },
  // MW.1751: the tools that finish a drilled hole (their Drill cycles: tap, ream, bore)
  tap: { get label() { return t('mfg.tool.kind.tap'); }, mills: false, holes: true },
  reamer: { get label() { return t('mfg.tool.kind.reamer'); }, mills: false, holes: true },
  bore: { get label() { return t('mfg.tool.kind.bore'); }, mills: false, holes: true },
  threadmill: { get label() { return t('mfg.tool.kind.threadmill'); }, mills: false },   // 0.16 MW.1752
};
/** Starting feeds per revolution (mm/rev) for lathe tools, and the probing feed (mm/min). */
export const LATHE_FEED = { turn: 0.2, groove: 0.08 };
export const PROBE_FEED = 100;

// vc: m/min for carbide milling; fzk: chip load per mm of diameter (mm/tooth), clamped to [fzMin, fzMax];
// drill: vc factor for drilling and feed per rev per mm of diameter.
export const MATERIALS = {
  aluminum: { get label() { return t('mfg.material.aluminum'); }, vc: 200, fzk: 0.005, fzMin: 0.008, fzMax: 0.1, drillVc: 0.6, frk: 0.02 },
  steel: { get label() { return t('mfg.material.steel'); }, vc: 100, fzk: 0.0035, fzMin: 0.006, fzMax: 0.08, drillVc: 0.6, frk: 0.015 },
  stainless: { get label() { return t('mfg.material.stainless'); }, vc: 70, fzk: 0.003, fzMin: 0.005, fzMax: 0.06, drillVc: 0.55, frk: 0.012 },
  brass: { get label() { return t('mfg.material.brass'); }, vc: 180, fzk: 0.005, fzMin: 0.008, fzMax: 0.1, drillVc: 0.6, frk: 0.02 },
  plastic: { get label() { return t('mfg.material.plastic'); }, vc: 250, fzk: 0.008, fzMin: 0.02, fzMax: 0.2, drillVc: 0.6, frk: 0.03 },
  wood: { get label() { return t('mfg.material.wood'); }, vc: 400, fzk: 0.015, fzMin: 0.03, fzMax: 0.3, drillVc: 0.5, frk: 0.04 },
};
// English, kept for importers; the UI and speeds() use speedsSource() (in the reader's language)
export const SPEEDS_SOURCE = 'Starting values toward the conservative end of the ranges in Machinery’s Handbook and end-mill makers’ charts (Harvey Tool, Kennametal); check your tool maker’s numbers.';   // i18n-ignore: English constant kept for importers; text from speedsSource()
export const speedsSource = () => t('mfg.tool.speeds_source');
export const HSS_FACTOR = 0.35;
// 0.16 MW.1038: a material is a ready key or a record of the person's own (has a name and a base); the source text then names it
const matOf = (m) => (m && typeof m === 'object' ? m : MATERIALS[m] || MATERIALS.aluminum);
const srcOf = (M) => (M && typeof M.name === 'string' && typeof M.base === 'string' ? t('mfg.cutmat.source', { name: M.name }) : speedsSource());

let seq = 0;
export function newTool(kind = 'flat', props = {}) {
  const base = {
    id: props.id || 't' + (++seq) + Math.random().toString(36).slice(2, 6), number: 1, kind, name: '', d: 6, flutes: 3, fluteLen: 20,
    cornerR: 0, angle: kind === 'drill' ? 118 : kind === 'chamfer' ? 90 : 0, tipD: kind === 'chamfer' ? 0 : 0, material: 'carbide',
    vc: null, fz: null, rpm: null, feed: null, lead: 93,
  };
  if (kind === 'drill') { base.flutes = 2; base.fluteLen = 40; }
  if (kind === 'face') { base.d = 50; base.flutes = 5; base.fluteLen = 6; }
  if (kind === 'chamfer') { base.d = 12; base.flutes = 4; base.fluteLen = 6; }
  if (kind === 'bull') base.cornerR = 1;
  if (kind === 'turn') { base.d = 12.7; base.flutes = 1; base.fluteLen = 12; base.cornerR = 0.4; base.angle = 55; }
  if (kind === 'groove') { base.d = 3; base.flutes = 1; base.fluteLen = 15; base.cornerR = 0.2; }
  if (kind === 'probe') { base.d = 6; base.flutes = 1; base.fluteLen = 50; }
  if (kind === 'tap') { base.d = 8; base.pitch = 1.25; base.flutes = 3; base.fluteLen = 25; base.material = 'hss'; }
  if (kind === 'reamer') { base.d = 10; base.flutes = 6; base.fluteLen = 40; base.material = 'hss'; }
  if (kind === 'bore') { base.d = 30; base.flutes = 1; base.fluteLen = 60; }
  if (kind === 'threadmill') { base.d = 12; base.flutes = 3; base.fluteLen = 30; base.pitch = 0; base.rows = 1; }   // 0.16 MW.1752: pitch 0 = a single point, any pitch
  const t = { ...base, ...props, kind };
  if (!t.name) t.name = describeTool(t);
  return t;
}

const fmt = (v) => String(+Number(v).toFixed(3));
// The default tool NAME (data saved in the study, and written into G-code comments by cam-post.js): kept in English.
const KIND_WORD = { flat: 'flat end mill', ball: 'ball end mill', face: 'face mill' };   // i18n-ignore: tool name data / G-code comment
export function describeTool(t) {
  const k = KIND_WORD[t.kind] || t.kind;
  if (t.kind === 'bull') return `⌀${fmt(t.d)} bull nose R${fmt(t.cornerR)}`;   // i18n-ignore: tool name data / G-code comment
  if (t.kind === 'chamfer') return `⌀${fmt(t.d)} chamfer mill ${fmt(t.angle)}°`;   // i18n-ignore: tool name data / G-code comment
  if (t.kind === 'drill') return `⌀${fmt(t.d)} drill ${fmt(t.angle)}°`;   // i18n-ignore: tool name data / G-code comment
  if (t.kind === 'turn') return `turning insert ${fmt(t.angle)}° R${fmt(t.cornerR)}`;   // i18n-ignore: tool name data / G-code comment
  if (t.kind === 'groove') return `grooving blade ${fmt(t.d)} mm`;   // i18n-ignore: tool name data / G-code comment
  if (t.kind === 'probe') return `⌀${fmt(t.d)} touch probe`;   // i18n-ignore: tool name data / G-code comment
  if (t.kind === 'tap') return `⌀${fmt(t.d)} tap x${fmt(t.pitch)}${t.leftHand ? ' left hand' : ''}`;   // i18n-ignore: tool name data / G-code comment
  if (t.kind === 'reamer') return `⌀${fmt(t.d)} reamer`;   // i18n-ignore: tool name data / G-code comment
  if (t.kind === 'bore') return `⌀${fmt(t.d)} boring bar`;   // i18n-ignore: tool name data / G-code comment
  if (t.kind === 'threadmill') return `⌀${fmt(t.d)} thread mill${t.pitch > 0 ? ` P${fmt(t.pitch)}` : ''}`;   // i18n-ignore: tool name data / G-code comment
  return `⌀${fmt(t.d)} ${k}`;
}

/** Problems with a tool (null when fine). */
export function validateTool(tool) {
  const T = tool;
  if (!KINDS[T.kind]) return t('mfg.tool.err.kind');
  if (!(T.d > 0.05 && T.d <= 250)) return t('mfg.tool.err.d');
  if (!(Number.isInteger(T.number) && T.number >= 1 && T.number <= 999)) return t('mfg.tool.err.number');
  if (!(Number.isInteger(T.flutes) && T.flutes >= 1 && T.flutes <= 20)) return t('mfg.tool.err.flutes');
  if (!(T.fluteLen > 0 && T.fluteLen <= 500)) return t('mfg.tool.err.flute_len');
  if (T.kind === 'bull' && !(T.cornerR > 0 && T.cornerR < T.d / 2)) return t('mfg.tool.err.corner');
  if (T.kind === 'drill' && !(T.angle >= 60 && T.angle <= 180)) return t('mfg.tool.err.drill_angle');
  if (T.kind === 'chamfer' && !(T.angle >= 20 && T.angle <= 150)) return t('mfg.tool.err.chamfer_angle');
  if (T.kind === 'chamfer' && !(T.tipD >= 0 && T.tipD < T.d)) return t('mfg.tool.err.tip');
  if (T.kind === 'turn' && !(T.cornerR > 0 && T.cornerR <= 5)) return t('mfg.tool.err.nose');
  if (T.kind === 'turn' && !(T.angle >= 20 && T.angle <= 100)) return t('mfg.tool.err.insert_angle');
  if (T.kind === 'turn' && !(T.lead >= 45 && T.lead <= 120)) return t('mfg.tool.err.lead');
  if (T.kind === 'turn' && !(T.lead + T.angle < 180)) return t('mfg.tool.err.lead_insert');
  if (T.kind === 'groove' && !(T.cornerR >= 0 && T.cornerR <= T.d / 2)) return t('mfg.tool.err.groove_corner');
  if (T.kind === 'threadmill' && !((T.pitch || 0) >= 0 && (T.pitch || 0) <= 50 && Number.isInteger(T.rows ?? 1) && (T.rows ?? 1) >= 1 && (T.rows ?? 1) <= 50)) return t('mfg.tool.err.thread_teeth');
  if (T.kind === 'tap' && !(T.pitch >= 0.05 && T.pitch <= 10)) return t('mfg.tool.err.pitch');
  if (T.holder) { try { readHolder(T.holder); } catch (e) { return e.message; } }
  for (const k of ['vc', 'fz', 'rpm', 'feed']) if (T[k] !== null && !(T[k] > 0 && T[k] < 1e6)) return t('mfg.tool.err.override', { name: k });
  return null;
}

const num = (v, lo, hi, what) => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) throw new Error(t('mfg.tool.err.range', { what }));
  return v;
};
const optNum = (v, what) => (v === null || v === undefined ? null : num(v, 1e-6, 1e6, what));

/** A tool from untrusted data (study files) — every field range-checked. */
export function readTool(j) {
  if (!j || typeof j !== 'object') throw new Error(t('mfg.tool.err.not_object'));
  if (typeof j.id !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(j.id)) throw new Error(t('mfg.tool.err.id'));
  if (!KINDS[j.kind]) throw new Error(t('mfg.tool.err.unknown_kind'));
  const w = (key) => t('mfg.tool.f.' + key);
  const tool = {
    id: j.id, kind: j.kind, number: num(j.number, 1, 999, w('number')), name: String(j.name || '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 80),
    d: num(j.d, 0.05, 250, w('diameter')), flutes: num(j.flutes, 1, 20, w('flutes')), fluteLen: num(j.fluteLen, 0.01, 500, w('flute_length')),
    cornerR: num(j.cornerR ?? 0, 0, 125, w('corner_radius')), angle: num(j.angle ?? 0, 0, 180, w('angle')), tipD: num(j.tipD ?? 0, 0, 250, w('tip_diameter')),
    material: j.material === 'hss' ? 'hss' : 'carbide',
    vc: optNum(j.vc, 'vc'), fz: optNum(j.fz, 'fz'), rpm: optNum(j.rpm, 'rpm'), feed: optNum(j.feed, 'feed'),
    lead: num(j.lead ?? 93, 0, 180, w('lead')),
  };
  if (j.holder !== undefined && j.holder !== null) tool.holder = readHolder(j.holder);   // written only when used
  if (j.kind === 'tap') { tool.pitch = num(j.pitch, 0.05, 10, w('pitch')); if (j.leftHand) tool.leftHand = true; }   // MW.1751
  if (j.kind === 'threadmill') { tool.pitch = num(j.pitch ?? 0, 0, 50, t('mfg.param.pitch')); tool.rows = num(j.rows ?? 1, 1, 50, t('mfg.tools.rows')); }   // 0.16 MW.1752
  if (!Number.isInteger(tool.number) || !Number.isInteger(tool.flutes)) throw new Error(t('mfg.tool.err.whole'));
  const v = validateTool(tool);
  if (v) throw new Error(t('mfg.tool.err.bad', { why: v }));
  if (!tool.name) tool.name = describeTool(tool);
  return tool;
}

/** Spindle speed and feeds for a tool in a material on a machine {maxRpm, minRpm}. */
export function speeds(tool, material = 'aluminum', machine = {}) {
  const M = matOf(material);
  if (tool.kind === 'probe') {
    const feed = round1(tool.feed ?? PROBE_FEED);
    return { rpm: 0, feed, plunge: feed, ramp: feed, vc: 0, fz: 0, clamped: null, source: speedsSource(), probe: true };
  }
  if (KINDS[tool.kind] && KINDS[tool.kind].lathe) return latheSpeeds(tool, material, machine, 50);
  if (KINDS[tool.kind] && KINDS[tool.kind].holes) return holeSpeeds(tool, M, machine);
  const drill = tool.kind === 'drill';
  const hss = tool.material === 'hss' ? HSS_FACTOR : 1;
  // a chamfer or ball cuts at a smaller effective diameter; we use the nominal one (conservative for rpm)
  const vc = tool.vc ?? M.vc * hss * (drill ? M.drillVc : 1);
  const fz = tool.fz ?? (drill ? M.frk * tool.d : Math.min(M.fzMax, Math.max(M.fzMin, M.fzk * tool.d)));
  let rpm = tool.rpm ?? (1000 * vc) / (Math.PI * tool.d);
  const maxRpm = machine.maxRpm || 24000, minRpm = machine.minRpm || 0;
  let clamped = null;
  if (rpm > maxRpm) { rpm = maxRpm; clamped = 'max'; } else if (rpm < minRpm) { rpm = minRpm; clamped = 'min'; }
  rpm = Math.round(rpm);
  const feed = tool.feed ?? (drill ? rpm * fz : rpm * tool.flutes * fz);
  return {
    rpm, feed: round1(feed), plunge: round1(drill ? feed : feed / 3), ramp: round1(feed / 2),
    vc: (Math.PI * tool.d * rpm) / 1000, fz, clamped, source: srcOf(M),
  };
}
const round1 = (v) => Math.round(v * 10) / 10;

/**
 * MW.1751: starting speeds of a tap, a reamer and a boring bar: a share of the material's milling speed; a tap feeds its pitch
 * each turn (not rounded), a reamer as much as a drill of its size, a boring bar (one point) 0.08 mm a turn.
 */
const HOLE_VC = { tap: 0.25, reamer: 0.4, bore: 0.6 };
function holeSpeeds(tool, M, machine) {
  const vc = tool.vc ?? M.vc * (tool.material === 'hss' ? HSS_FACTOR : 1) * HOLE_VC[tool.kind];
  const maxRpm = machine.maxRpm || 24000, minRpm = machine.minRpm || 0;
  let rpm = tool.rpm ?? (1000 * vc) / (Math.PI * tool.d), clamped = null;
  if (rpm > maxRpm) { rpm = maxRpm; clamped = 'max'; } else if (rpm < minRpm) { rpm = minRpm; clamped = 'min'; }
  rpm = Math.max(1, Math.round(rpm));
  const fz = tool.kind === 'tap' ? tool.pitch : tool.fz ?? (tool.kind === 'reamer' ? M.frk * tool.d : 0.08);
  const feed = tool.kind === 'tap' ? rpm * fz : round1(tool.feed ?? rpm * fz);
  return { rpm, feed, plunge: feed, ramp: feed, vc: (Math.PI * tool.d * rpm) / 1000, fz, clamped, source: srcOf(M) };
}

/**
 * Speeds for a lathe tool at a reference diameter (mm): the surface speed the control is asked to hold (css, m/min; null when the
 * tool has a fixed rpm), the rpm at that diameter, the feed per revolution (mm/rev). rpmAt(d) gives the rpm at any diameter.
 */
export function latheSpeeds(tool, material = 'aluminum', machine = {}, refD = 50) {
  const M = matOf(material);
  const hss = tool.material === 'hss' ? HSS_FACTOR : 1;
  const vc = tool.vc ?? M.vc * hss * (tool.kind === 'groove' ? 0.6 : 1);
  const maxRpm = machine.maxRpm || 24000;
  const fixed = tool.rpm ?? null;
  const fr = tool.fz ?? LATHE_FEED[tool.kind] ?? 0.1;
  const sp = { feed: fr, plunge: Math.round(fr * 500) / 1000, ramp: fr, fz: fr, source: srcOf(M), lathe: true, css: fixed !== null ? null : Math.round(vc), fixedRpm: fixed !== null ? Math.min(fixed, maxRpm) : null, maxRpm, refD };
  sp.rpm = latheRpm(sp, refD);
  sp.vc = fixed !== null ? (Math.PI * refD * sp.rpm) / 1000 : vc;
  sp.clamped = sp.rpm >= maxRpm ? 'max' : null;
  return sp;
}
/** The spindle speed of a lathe speeds record at diameter d (mm): the surface speed held up to the machine's maximum, or the fixed rpm. */
export function latheRpm(sp, d) {
  if (sp.fixedRpm !== null && sp.fixedRpm !== undefined) return Math.round(sp.fixedRpm);
  return Math.round(Math.min(sp.maxRpm, (1000 * sp.css) / (Math.PI * Math.max(d, 0.5))));
}

/**
 * The tool's tip profile: h(ρ) = height of the cutting surface above the tip at radius ρ (∞ beyond the
 * cutting radius). Used by the stock simulation and the 3D drop cutter.
 */
export function profile(tool) {
  const R = tool.d / 2;
  switch (tool.kind) {
    case 'probe':
    case 'ball': return { R, h: (p) => (p > R ? Infinity : R - Math.sqrt(Math.max(0, R * R - p * p))) };
    case 'bull': {
      const rc = tool.cornerR, a = R - rc;
      return { R, h: (p) => (p > R ? Infinity : p <= a ? 0 : rc - Math.sqrt(Math.max(0, rc * rc - (p - a) * (p - a)))) };
    }
    // MW.1751: in the stock a tap clears its core only (the thread is cut into the wall of the tap-drill hole, which is not a gouge)
    case 'tap': { const c = R - 0.6134 * tool.pitch; return { R: c, h: (p) => (p > c ? Infinity : 0) }; }
    case 'drill': {
      const k = 1 / Math.tan((tool.angle / 2) * Math.PI / 180);
      return { R, h: (p) => (p > R ? Infinity : p * k), tip: R * k };
    }
    case 'chamfer': {
      const rt = tool.tipD / 2, k = 1 / Math.tan((tool.angle / 2) * Math.PI / 180);
      return { R, h: (p) => (p > R ? Infinity : p <= rt ? 0 : (p - rt) * k) };
    }
    default: return { R, h: (p) => (p > R ? Infinity : 0) };
  }
}

/** A starter library (one of each kind) with T numbers 1–6. */
export function starterLibrary() {
  return [
    newTool('flat', { id: 'em6', number: 1, d: 6, flutes: 3, fluteLen: 20 }),
    newTool('flat', { id: 'em3', number: 2, d: 3, flutes: 2, fluteLen: 12 }),
    newTool('ball', { id: 'bm6', number: 3, d: 6, flutes: 2, fluteLen: 18 }),
    newTool('bull', { id: 'bn8', number: 4, d: 8, flutes: 4, fluteLen: 22, cornerR: 1 }),
    newTool('drill', { id: 'dr14', number: 5, d: 14, fluteLen: 60 }),
    newTool('chamfer', { id: 'ch90', number: 6, d: 12, angle: 90, tipD: 0, fluteLen: 6 }),
    newTool('face', { id: 'fm50', number: 7, d: 50, flutes: 5, fluteLen: 6 }),
  ];
}

// ---------------------------------------------------------------- tool libraries (0.7 LC.15)

export const LIBRARY_FORMAT = 'partcraft-tool-library';
export const LIBRARY_VERSION = 1;
export const LIBRARY_MAX = 500;
export const LIBRARY_BYTES = 2e6;
/** Where a person's own tools are kept between parts (browser storage; a file via exportLibrary is the way to move them). */
export const LIBRARY_KEY = 'partcraft.toollib';
/** MW.1751: my saved taps, reamers and boring bars (an older build cannot read these kinds, and would lose the whole list). */
export const HOLE_LIBRARY_KEY = 'partcraft.toollib.holes';

/** The tools as a library file (JSON text). Ids are left out: the file's tools get new ones where they land. */
export function exportLibrary(tools, name = '') {
  return JSON.stringify({ format: LIBRARY_FORMAT, version: LIBRARY_VERSION, name: String(name || '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 80), speedsNote: SPEEDS_SOURCE, tools: tools.map(({ id, ...rest }) => rest) }, null, 1) + '\n';
}
/** A library file (JSON text or an object) → tools with ids of their own; every tool range-checked like a study's. */
export function readLibrary(src) {
  let j = src;
  if (typeof src === 'string') {
    if (src.length > LIBRARY_BYTES) throw new Error(t('mfg.lib.err.big'));
    try { j = JSON.parse(src); } catch { throw new Error(t('mfg.lib.err.json')); }
  }
  if (!j || typeof j !== 'object' || j.format !== LIBRARY_FORMAT) throw new Error(t('mfg.lib.err.format'));
  // version 2 (0.15 MW.335) adds router bits, which edgeprofile.js reads; the milling tools are read here either way
  if (j.version !== LIBRARY_VERSION && j.version !== 2) throw new Error(j.version > 2 ? t('mfg.lib.err.newer') : t('mfg.lib.err.version'));
  if (!Array.isArray(j.tools) || j.tools.length > LIBRARY_MAX) throw new Error(t('mfg.lib.err.list'));
  return j.tools.filter((x) => !(j.version === 2 && x?.kind === 'router')).map((x, k) => readTool({ ...x, id: 'lib' + k }));
}
export const sameTool = (a, b) => ['kind', 'd', 'flutes', 'fluteLen', 'cornerR', 'angle', 'tipD', 'material', 'vc', 'fz', 'rpm', 'feed', 'lead', 'pitch', 'leftHand'].every((k) => a[k] === b[k]) && (a.kind !== 'threadmill' || (a.pitch === b.pitch && a.rows === b.rows)) && JSON.stringify(a.holder || null) === JSON.stringify(b.holder || null);
/**
 * Put tools into a list: a tool that is already there (same kind, size, flutes and overrides) is skipped; one whose T number is
 * taken gets the next free number; ids are made new. → {tools (the whole list), added, skipped, renumbered [{name, from, to}]}
 */
export function mergeTools(existing, incoming) {
  const out = existing.slice(), added = [], skipped = [], renumbered = [];
  const ids = new Set(out.map((x) => x.id)), nums = new Set(out.map((x) => x.number));
  let seq = 1;
  for (const tl of incoming) {
    if (out.some((x) => sameTool(x, tl))) { skipped.push(tl); continue; }
    let id;
    do { id = 'tl' + (seq++).toString(36) + Math.random().toString(36).slice(2, 5); } while (ids.has(id));
    let number = tl.number;
    if (nums.has(number)) {
      let n = 1;
      while (nums.has(n) && n <= 999) n++;
      if (n > 999) throw new Error(t('mfg.lib.err.numbers'));
      renumbered.push({ name: tl.name, from: number, to: n });
      number = n;
    }
    const copy = { ...tl, id, number };
    ids.add(id); nums.add(number); out.push(copy); added.push(copy);
  }
  return { tools: out, added, skipped, renumbered };
}
const store = () => { try { return globalThis.localStorage || null; } catch { return null; } };
/** My saved tools (empty where the browser keeps nothing; never throws). */
export function savedLibrary(storage = store()) {
  const read = (key) => {
    try {
      const raw = storage && storage.getItem(key);
      return raw ? readLibrary(raw) : [];
    } catch { return []; }
  };
  const holes = read(HOLE_LIBRARY_KEY);
  return [...read(LIBRARY_KEY), ...holes.map((x, k) => ({ ...x, id: 'libh' + k }))];
}
// MW.1752: a thread mill is kept there too, for the same reason
const apart = (x) => KINDS[x.kind]?.holes || x.kind === 'threadmill';
function writeLibrary(list, storage) {
  const holes = list.filter(apart);
  if (holes.length || storage.getItem(HOLE_LIBRARY_KEY)) storage.setItem(HOLE_LIBRARY_KEY, exportLibrary(holes));
  storage.setItem(LIBRARY_KEY, exportLibrary(list.filter((x) => !apart(x))));
}
/** Add tools to my saved library (the same rules as mergeTools). → {ok, added, skipped, renumbered} */
export function saveToLibrary(tools, storage = store()) {
  const m = mergeTools(savedLibrary(storage), tools);
  try {
    if (!storage) return { ok: false, added: [], skipped: [], renumbered: [] };
    writeLibrary(m.tools, storage);
    return { ok: true, added: m.added, skipped: m.skipped, renumbered: m.renumbered };
  } catch { return { ok: false, added: [], skipped: [], renumbered: [] }; }
}
/** Take the tool at `index` out of my saved library. */
export function removeFromLibrary(index, storage = store()) {
  const list = savedLibrary(storage);
  if (!(index >= 0 && index < list.length)) return false;
  list.splice(index, 1);
  try { writeLibrary(list, storage); return true; } catch { return false; }
}

// ---------------------------------------------------------------- tool cribs (0.15 MW.863): named sets of tools, added to a part in one step

/** Where the cribs are kept, beside my saved tools. A crib's export is an ordinary tool library file (its name field = the crib's). */
export const CRIB_KEY = 'partcraft.toolcribs';
export const CRIB_MAX = 50;
const cribName = (s) => String(s || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80).trim();
const sameName = (a, b) => cribName(a).toLocaleLowerCase() === cribName(b).toLocaleLowerCase();
const stripIds = (tools) => tools.map(({ id, ...rest }) => rest);
/** A stored crib → {name, tools} or null when it cannot be read. */
function readCrib(e) {
  try {
    const name = cribName(e?.name);
    if (!name) return null;
    return { name, tools: readLibrary({ format: LIBRARY_FORMAT, version: LIBRARY_VERSION, tools: e.tools }) };
  } catch { return null; }
}
/** The store as it lies: entries we cannot read stay in `all`, so writing back never drops them. */
function cribStore(storage) {
  let raw = null;
  try { raw = storage && storage.getItem(CRIB_KEY); } catch { return { all: [], broken: null }; }
  if (!raw) return { all: [], broken: null };
  try {
    const j = JSON.parse(raw);
    if (Array.isArray(j?.cribs)) return { all: j.cribs, broken: null };
  } catch { /* not JSON */ }
  return { all: [], broken: raw };
}
function writeCribs(st, storage) {
  try {
    if (!storage) return false;
    if (st.broken !== null) storage.setItem(CRIB_KEY + '.damaged', st.broken);   // keep what could not be read
    storage.setItem(CRIB_KEY, JSON.stringify({ version: 1, cribs: st.all }));
    return true;
  } catch { return false; }
}
const cribAt = (all, name) => all.findIndex((e) => sameName(e?.name, name) && readCrib(e));
/** The saved cribs. → {list [{name, tools}], damaged (true: something in the store could not be read)}; never throws. */
export function savedCribs(storage = store()) {
  const st = cribStore(storage), read = st.all.map(readCrib);
  return { list: read.filter(Boolean), damaged: st.broken !== null || read.some((c) => !c) };
}
/** Save tools as a crib. → {ok, why: 'name'|'empty'|'many'|'exists'|'full'|'storage', name}; `replace` overwrites one of that name. */
export function saveCrib(name, tools, storage = store(), { replace = false } = {}) {
  const n = cribName(name);
  if (!n) return { ok: false, why: 'name' };
  if (!tools.length) return { ok: false, why: 'empty' };
  if (tools.length > LIBRARY_MAX) return { ok: false, why: 'many' };
  const st = cribStore(storage), at = cribAt(st.all, n);
  if (at >= 0 && !replace) return { ok: false, why: 'exists', name: cribName(st.all[at].name) };
  if (at < 0 && st.all.length >= CRIB_MAX) return { ok: false, why: 'full' };
  const entry = { name: n, tools: stripIds(tools) };
  if (!readCrib(entry)) return { ok: false, why: 'tools' };
  if (at >= 0) st.all[at] = entry; else st.all.push(entry);
  return writeCribs(st, storage) ? { ok: true, name: n } : { ok: false, why: 'storage' };
}
/** → {ok, why: 'name'|'gone'|'exists'|'storage', name} */
export function renameCrib(from, to, storage = store()) {
  const n = cribName(to);
  if (!n) return { ok: false, why: 'name' };
  const st = cribStore(storage), at = cribAt(st.all, from), other = cribAt(st.all, n);
  if (at < 0) return { ok: false, why: 'gone' };
  if (other >= 0 && other !== at) return { ok: false, why: 'exists', name: cribName(st.all[other].name) };
  st.all[at] = { ...st.all[at], name: n };
  return writeCribs(st, storage) ? { ok: true, name: n } : { ok: false, why: 'storage' };
}
export function deleteCrib(name, storage = store()) {
  const st = cribStore(storage), at = cribAt(st.all, name);
  if (at < 0) return false;
  st.all.splice(at, 1);
  return writeCribs(st, storage);
}
/**
 * A tool library file as a new crib, named by the file's name field, else `fallback`; a taken name gets a number, so nothing is
 * overwritten. Throws readLibrary's reasons. → {ok, why: 'empty'|'full'|'storage', name, count}
 */
export function importCrib(src, fallback, storage = store()) {
  const tools = readLibrary(src);
  if (!tools.length) return { ok: false, why: 'empty' };
  let file = '';
  try { file = cribName((typeof src === 'string' ? JSON.parse(src) : src).name); } catch { /* read above */ }
  const base = file || cribName(fallback) || 'Crib';   // i18n-ignore: a name of last resort
  const st = cribStore(storage);
  let name = base;
  for (let k = 2; cribAt(st.all, name) >= 0; k++) name = base.slice(0, 74).trim() + ' (' + k + ')';
  const r = saveCrib(name, tools, storage);
  return r.ok ? { ok: true, name: r.name, count: tools.length } : { ok: false, why: r.why };
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-text-sets.js — 0.16 MW.1505: the lines of an assembly's Code view that stand for things which place parts of their own:
 * component patterns, mirrored copies and hole sets. No DOM and no words (mistakes are thrown as asm-text.js's). The copies and
 * fasteners they place are not written: they belong to their line.
 *
 *   pattern linear NAME of PART count N step 30mm along x|y|z|-x|-y|-z|X Y Z [and count N step 50mm along …] [skip 3, 5]
 *   pattern circular NAME of PART count N about DIR through X, Y, Z angle 360deg      (or: about PART on FACE, read only)
 *   pattern path NAME of PART count N along PART on SKETCH equal|spacing step 50mm [turn] [reverse]
 *   mirror NAME of PART across xy|yz|zx [offset 5mm] | across PART on FACE  mode copy|opposite
 *   mirror NAME of sub SUB across … mode auto|opposite
 *   holes NAME on PART from HOLE pattern|face head DIR with "M6 x 16" [screw "ISO 4014"] [series inch] [no-head-washer]
 *         [no-nut-washer] [past 2mm] [engage 1] [thread] [clearance 0.2mm] [skip HOLE, HOLE]
 *   holes NAME on PART repeat PART [from HOLE pattern|face head DIR] [skip …]
 */
import * as V from './vec.js';
import * as PAT from './asm-pattern.js';
import * as MI from './asm-mirror.js';
import * as HS from './asm-holeset.js';
import * as F from './fastener-stack.js';
import { nominalLengths } from './shapes/parts.js';
import { planeFrame } from './kernel.js';
import { num, word, refs, endText, readEnd, featureWord, featureId, value, bad } from './asm-text.js';

export const SET_WORDS = new Set(['pattern', 'mirror', 'holes']);
const PLANE_OF = { x: 'yz', y: 'zx', z: 'xy' };
const AXIS_OF = { yz: 'x', zx: 'y', xz: 'y', xy: 'z' };
const SCREW_NAME = { iso4017: 'ISO 4017', iso4014: 'ISO 4014', 'asme-hex-bolt': 'ASME B18.2.1' };   // i18n-ignore: standard numbers
const jsonEq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const q = (s) => JSON.stringify(String(s));

/** The placed parts' names, the written ones first (so theirs are the same as on their lines), then the copies. */
export const allRefs = (asm) => refs([...asm.instances.filter((i) => !i.pat && !i.mir && !i.hs), ...asm.instances.filter((i) => i.pat || i.mir || i.hs)], (i) => i.name);
const groupRefs = (asm) => refs([...(asm.subs || []), ...(asm.emptySubs || [])], (g) => g.name);
export const writtenHoleSets = (asm) => (asm.holeSets || []).filter((s) => !asm.mounts?.some((m) => m.set === s.id));   // a mount's screws are the mount's
/** Mirrors as lines: one per single mirror, one per mirrored sub-assembly. */
export function mirrorItems(asm) {
  const out = [], sets = new Set();
  for (const m of asm.mirrors || []) {
    if (!m.set || !(asm.subs || []).some((g) => g.id === m.sub)) out.push({ id: m.id, m });
    else if (!sets.has(m.set)) { sets.add(m.set); out.push({ id: m.set, set: m.set, m, all: MI.mirrorSetOf(asm, m.set) }); }
  }
  return out;
}

const vecText = (d) => Object.entries(PAT.AXES).find(([, v]) => v.every((x, k) => x === d[k]))?.[0] || d.map(num).join(', ');
const featuresOfInst = (asm, instId) => asm.parts[asm.instances.find((i) => i.id === instId)?.part]?.part?.features || [];
/** A hole's name as written: the feature's name in front of what tells the holes of one feature apart. */
function holeText(fs, key) {
  const m = /^(f\d{1,16})(.*)$/.exec(key);
  if (!m) return q(key);
  const f = fs.find((x) => x.id === m[1]);
  return q((f?.name && fs.filter((x) => x.name === f.name).length === 1 && !/^f\d+$/.test(f.name) ? f.name : m[1]) + m[2]);
}
function holeKey(fs, s) {
  const named = fs.filter((f) => f.name && (s === f.name || (s.startsWith(f.name) && /^[.:@]/.test(s.slice(f.name.length))))).sort((a, b) => b.name.length - a.name.length)[0];
  return named ? named.id + s.slice(named.name.length) : s;
}

/** Is the hole a set was made from gone from its part? (false while that cannot be told) */
export function seedLost(asm, builds, set) {
  const inst = asm.instances.find((i) => i.id === set.inst), build = inst && builds?.get(inst.part);
  if (!build?.mesh) return false;
  const key = set.seed.key;
  if (key.startsWith('at:')) return false;
  return !HS.holesOf(build).some((h) => h.key === key);
}

// ---------------------------------------------------------------- writing
function patternLine(asm, p, name, ir) {
  let s = `pattern ${p.kind} ${name} of ${ir.get(p.source).text} count ${p.count}`;
  if (p.kind === 'linear') {
    s += ` step ${num(p.spacing)}mm along ${vecText(p.dir)}`;
    if (p.count2 > 1) s += ` and count ${p.count2} step ${num(p.spacing2)}mm along ${vecText(p.dir2)}`;
    if (p.skip?.length) s += ' skip ' + p.skip.map((k) => k + 1).join(', ');
  } else if (p.kind === 'circular') s += ` about ${vecText(p.axisDir)} through ${p.axisPoint.map(num).join(', ')} angle ${num(p.angle)}deg`;
  else s += ` along ${ir.get(p.path.inst)?.text || q(p.path.inst)} on ${featureWord(featuresOfInst(asm, p.path.inst), p.path.sketch)} ${p.mode} step ${num(p.spacing)}mm` + (p.turn ? ' turn' : '') + (p.reverse ? ' reverse' : '');
  return s;
}

function planeText(asm, plane, ir) {
  if (plane.kind === 'base') return PLANE_OF[plane.axis] + (plane.offset ? ` offset ${num(plane.offset)}mm` : '');
  return `${ir.get(plane.inst).text} on ${endText(asm, { inst: plane.inst, plane: plane.plane })}`;
}

function mirrorLine(asm, x, ir, gr) {
  const m = x.m;
  if (x.set) return `mirror ${word('M' + x.set.slice(2))} of sub ${gr.get(m.sub).text} across ${planeText(asm, m.plane, ir)} mode ${x.all.some((y) => y.mode === 'same') ? 'auto' : 'opposite'}`;
  const copy = ir.get(m.copy);
  return `mirror ${copy.text} of ${ir.get(m.source).text} across ${planeText(asm, m.plane, ir)} mode ${m.mode === 'same' ? 'copy' : 'opposite'}`;
}

function holesLine(asm, set, name, ir) {
  const fs = featuresOfInst(asm, set.inst), o = set.opts;
  let s = `holes ${name} on ${ir.get(set.inst).text}` + (set.repeat ? ` repeat ${ir.get(set.repeat.source).text}` : '');
  s += ` from ${holeText(fs, set.seed.key)} ${set.holes} head ${vecText(set.seed.n)}`;
  if (!set.repeat) {
    const size = o.size || 'auto';
    s += ' with ' + (o.length !== null ? q(`${size} x ${num(o.length)}`) : word(size));
    if (o.screw && SCREW_NAME[o.screw]) s += ' screw ' + q(SCREW_NAME[o.screw]);
    if (o.series === 'inch') s += ' series inch';
    if (!o.headWasher) s += ' no-head-washer';
    if (!o.nutWasher) s += ' no-nut-washer';
    if (o.past !== F.DEFAULTS.past) s += ` past ${num(o.past)}mm`;
    if (o.engage !== F.DEFAULTS.engage) s += ` engage ${num(o.engage)}`;
    if (o.thread) s += ' thread';
    if (o.thread && o.clearance !== F.DEFAULTS.clearance) s += ` clearance ${num(o.clearance)}mm`;
  }
  if (set.off.length) s += ' skip ' + set.off.map((k) => holeText(fs, k)).join(', ');
  return s;
}

/** The lines after the joints: patterns, mirrored copies, hole sets. `warn(set)` gives the note above a set whose hole is gone. */
export function setLines(asm, { builds = null, warn = null } = {}) {
  const ir = allRefs(asm), gr = groupRefs(asm), out = [];
  const pr = refs(asm.patterns || [], (p) => p.name);
  const written = (p) => ['linear', 'circular', 'path'].includes(p.kind) && ir.has(p.source) && (p.kind !== 'path' || ir.has(p.path?.inst));
  for (const p of (asm.patterns || []).filter(written)) out.push({ kind: 'pattern', id: p.id, sel: p.source, text: patternLine(asm, p, pr.get(p.id).text, ir) });
  for (const x of mirrorItems(asm).filter((y) => ir.has(y.m.source) && (y.set || ir.has(y.m.copy)))) out.push({ kind: 'mirror', id: x.id, sel: x.m.copy, text: mirrorLine(asm, x, ir, gr) });
  const hr = refs(writtenHoleSets(asm), (s) => s.name);
  for (const s of writtenHoleSets(asm)) {
    const lost = warn && builds && seedLost(asm, builds, s);
    out.push({ kind: 'holes', id: s.id, sel: s.inst, text: holesLine(asm, s, hr.get(s.id).text, ir), ...(lost ? { warn: '#! ' + warn(s) } : {}) });
  }
  return out;
}

// ---------------------------------------------------------------- reading
const need = (tk) => { if (!tk) throw bad('set_shape'); return tk; };
const is = (tk, w) => !!tk && !tk.q && tk.s === w;
const whole = (tk) => { const n = Number(need(tk).s); if (!Number.isInteger(n) || n < 0 || n > 1e6) throw bad('number', { word: tk.raw }); return n; };
const plain = (tk) => { const n = Number(need(tk).s); if (!Number.isFinite(n) || Math.abs(n) > 1e9) throw bad('number', { word: tk.raw }); return n; };
function vecAt(tk, k) {
  if (tk[k] && Object.hasOwn(PAT.AXES, tk[k].s)) return [[...PAT.AXES[tk[k].s]], k + 1];
  return [[0, 1, 2].map((n) => plain(tk[k + n])), k + 3];
}

/** The line's head, before the parts are known. */
export function readSetHead(tk) {
  const kind = tk[0].s;
  if (kind === 'pattern') {
    if (!['linear', 'circular', 'path'].includes(tk[1]?.s) || !is(tk[3], 'of') || !tk[4]) throw bad('set_shape');
    return { kind, sub: false, type: tk[1].s, ref: tk[2], source: tk[4], k: 5 };
  }
  if (kind === 'mirror') {
    if (!is(tk[2], 'of') || !tk[3]) throw bad('set_shape');
    const sub = is(tk[3], 'sub') && !!tk[4] && !is(tk[4], 'across');
    return { kind, sub, ref: tk[1], source: tk[sub ? 4 : 3], k: sub ? 5 : 4 };
  }
  if (!is(tk[2], 'on') || !tk[3]) throw bad('set_shape');
  const repeat = is(tk[4], 'repeat');
  return { kind, sub: false, ref: tk[1], source: tk[3], repeat: repeat ? need(tk[5]) : null, k: repeat ? 6 : 4 };
}

/**
 * The rest of the line, once the parts are known. `find(token)` → placed part id, `group(token)` → sub-assembly id; `builds`,
 * `world` are only needed where a face or a hole has to be looked at.
 */
export function readSetBody(asm, tk, head, { find, group, builds, world, stored = false }) {
  const part = (t) => { const id = find(t); if (!id) throw bad('no_part', { name: t.s }); return id; };
  let k = head.k;
  if (head.kind === 'pattern') {
    const x = { kind: head.type, source: part(head.source), count: 0 };
    if (!is(tk[k], 'count')) throw bad('set_shape');
    x.count = whole(tk[k + 1]);
    k += 2;
    if (head.type === 'linear') {
      const leg = () => {
        if (!is(tk[k], 'step') || !is(tk[k + 2], 'along')) throw bad('set_shape');
        const step = value(tk[k + 1], 'mm');
        const [dir, next] = vecAt(tk, k + 3);
        k = next;
        return [step, dir];
      };
      [x.spacing, x.dir] = leg();
      x.count2 = 1;
      if (is(tk[k], 'and')) {
        if (!is(tk[k + 1], 'count')) throw bad('set_shape');
        x.count2 = whole(tk[k + 2]);
        k += 3;
        [x.spacing2, x.dir2] = leg();
      }
      x.skip = [];
      if (is(tk[k], 'skip')) for (k++; k < tk.length; k++) x.skip.push(whole(tk[k]) - 1);
      x.skip.sort((a, b) => a - b);
    } else if (head.type === 'circular') {
      if (!is(tk[k], 'about')) throw bad('set_shape');
      k++;
      if (is(tk[k + 1], 'on')) {   // about the axis through a face, along its normal (kept as numbers)
        const id = part(tk[k]), got = readEnd(asm, id, tk, k + 2);
        const inst = asm.instances.find((i) => i.id === id), build = builds?.get(inst.part), W = world?.get(id) || inst.place;
        const f = got && build?.mesh && planeFrame(got[0].plane, build, asm.parts[inst.part].part);
        if (!f) throw bad('end');
        x.axisPoint = V.applyMat(W, f.o).map((v) => Number(v.toFixed(6)));
        x.axisDir = V.norm(V.applyDir(W, f.n)).map((v) => Number(v.toFixed(9)));
        k = got[1];
        if (is(tk[k], 'axis')) k++;
      } else {
        [x.axisDir, k] = vecAt(tk, k);
        x.axisPoint = [0, 0, 0];
        if (is(tk[k], 'through')) { x.axisPoint = [1, 2, 3].map((n) => plain(tk[k + n])); k += 4; }
      }
      x.angle = 360;
      if (is(tk[k], 'angle')) { x.angle = value(tk[k + 1], 'deg'); k += 2; }
    } else {
      if (!is(tk[k], 'along') || !is(tk[k + 2], 'on') || !tk[k + 3]) throw bad('set_shape');
      const inst = part(tk[k + 1]), sketch = featureId(featuresOfInst(asm, inst), tk[k + 3]);
      if (!sketch) throw bad('end');
      x.path = { inst, sketch };
      k += 4;
      x.mode = 'equal'; x.spacing = 50; x.turn = false; x.reverse = false;
      if (is(tk[k], 'equal') || is(tk[k], 'spacing')) x.mode = tk[k++].s;
      if (is(tk[k], 'step')) { x.spacing = value(tk[k + 1], 'mm'); k += 2; }
      if (is(tk[k], 'turn')) { x.turn = true; k++; }
      if (is(tk[k], 'reverse')) { x.reverse = true; k++; }
    }
    if (k < tk.length) throw bad('word', { word: tk[k].raw });
    return x;
  }
  if (head.kind === 'mirror') {
    const x = { sub: head.sub, source: head.sub ? group(head.source) : part(head.source) };
    if (!x.source) throw bad('no_sub', { name: head.source.s });
    if (!is(tk[k], 'across')) throw bad('set_shape');
    k++;
    if (is(tk[k + 1], 'on')) {
      const id = part(tk[k]), got = readEnd(asm, id, tk, k + 2);
      if (!got || got[0].axis || got[0].at) throw bad('end');
      x.plane = { kind: 'face', inst: id, plane: got[0].plane };
      k = got[1];
    } else {
      const axis = tk[k] && !tk[k].q && Object.hasOwn(AXIS_OF, tk[k].s) ? AXIS_OF[tk[k].s] : null;
      if (!axis) throw bad('plane', { word: tk[k]?.raw || '' });
      x.plane = { kind: 'base', axis, offset: 0 };
      k++;
      if (is(tk[k], 'offset')) { x.plane.offset = value(tk[k + 1], 'mm'); k += 2; }
    }
    x.mode = head.sub ? 'auto' : 'opposite';
    if (is(tk[k], 'mode')) {
      x.mode = need(tk[k + 1]).s;
      if (!(head.sub ? ['auto', 'opposite'] : ['copy', 'opposite']).includes(x.mode)) throw bad('word', { word: tk[k + 1].raw });
      k += 2;
    }
    if (k < tk.length) throw bad('word', { word: tk[k].raw });
    return x;
  }
  // holes
  const x = { inst: part(head.source), repeat: head.repeat ? part(head.repeat) : null, from: null, holes: null, head: null, off: [], opts: { ...F.DEFAULTS } };
  const fs = featuresOfInst(asm, x.inst);
  const hole = (t) => holeKey(fs, t.q ? t.s : t.raw);
  if (x.repeat) delete x.opts;
  const opt = (name, v, n) => { if (!x.opts) throw bad('word', { word: name }); x.opts[v[0]] = v[1]; k += n; };
  let size = null, length = null, screwAt = null;
  while (k < tk.length) {
    const t = tk[k], w = t.q ? '' : t.s;
    if (w === 'from') { x.from = hole(need(tk[k + 1])); k += 2; }
    else if (w === 'pattern' || w === 'face') { x.holes = w; k++; }
    else if (w === 'head') [x.head, k] = vecAt(tk, k + 1);
    else if (w === 'skip') { for (k++; k < tk.length; k++) x.off.push(hole(tk[k])); }
    else if (w === 'with') {
      const m = /^\s*(.+?)(?:\s+x\s+([\d.]+))?\s*$/.exec(need(tk[k + 1]).s);
      if (!m) throw bad('set_shape');
      size = m[1] === 'auto' ? null : m[1];
      length = m[2] === undefined ? null : Number(m[2]);
      opt(w, ['size', size], 2);
      x.opts.length = length;
    } else if (w === 'screw') {
      const hit = Object.keys(SCREW_NAME).find((key) => SCREW_NAME[key] === need(tk[k + 1]).s || key === tk[k + 1].s);
      if (!hit) throw bad('screw', { word: tk[k + 1].s });
      screwAt = tk[k + 1];
      opt(w, ['screw', hit], 2);
    } else if (w === 'series') { if (!['metric', 'inch'].includes(need(tk[k + 1]).s)) throw bad('word', { word: tk[k + 1].raw }); opt(w, ['series', tk[k + 1].s], 2); }
    else if (w === 'no-head-washer') opt(w, ['headWasher', false], 1);
    else if (w === 'no-nut-washer') opt(w, ['nutWasher', false], 1);
    else if (w === 'thread') opt(w, ['thread', true], 1);
    else if (w === 'past') opt(w, ['past', value(tk[k + 1], 'mm')], 2);
    else if (w === 'engage') opt(w, ['engage', plain(tk[k + 1])], 2);
    else if (w === 'clearance') opt(w, ['clearance', value(tk[k + 1], 'mm')], 2);
    else throw bad('word', { word: t.raw });
  }
  if (x.opts && !stored) {   // a line the app wrote from the record is taken as it is
    const series = F.SERIES[x.opts.series], screw = x.opts.screw || series.screws[0];
    if (!series.screws.includes(screw)) throw bad('screw', { word: screwAt?.s || screw });
    if (size !== null && !F.sizesFor(x.opts.series, screw).some((z) => z.size === size || z.label === size)) throw bad('size', { word: size });
    if (size !== null) x.opts.size = F.sizesFor(x.opts.series, screw).find((z) => z.size === size || z.label === size).size;
    if (length !== null && !nominalLengths(screw).some((l) => Math.abs(l - length) < 1e-6)) throw bad('length', { word: String(length) });
  }
  return x;
}

/** The seed of a new (or moved) hole set: the named hole of the part, or the first hole of the named feature. */
function seedFor(asm, builds, world, x) {
  const inst = asm.instances.find((i) => i.id === x.inst), build = builds?.get(inst.part);
  if (!build?.mesh) throw bad('building');
  const list = HS.holesOf(build);
  const h = x.from ? list.find((y) => y.key === x.from) || list.find((y) => y.group === x.from || /^[.:@]/.test(y.key.startsWith(x.from) ? y.key.slice(x.from.length) : '')) : list[0];
  if (!h) throw bad('no_hole', { name: inst.name, word: x.from || '' });
  const side = (s) => { const n = V.mul(V.norm(h.d), s); return { key: h.key, at: h.tops[s].map((v) => Math.round(v * 1e6) / 1e6), n: n.map((v) => (Math.abs(v) < 1e-12 ? 0 : v)) }; };
  const sides = x.head ? [V.dot(h.d, x.head) >= 0 ? 1 : -1] : [1, -1];
  return sides.map(side);
}

/** A new hole set from its line. Throws in words when nothing can be placed. → set */
export function addHoles(asm, builds, world, x, name) {
  if (x.repeat) {
    const set = HS.addRepeat(asm, builds, world, { source: x.repeat, host: x.inst, name });
    for (const key of x.off) HS.setOff(asm, set.id, key, true);
    return set;
  }
  const seeds = seedFor(asm, builds, world, x);
  const by = x.holes || (HS.holesOf(builds.get(asm.instances.find((i) => i.id === x.inst).part)).filter((h) => h.group !== null && seeds[0].key.startsWith(h.group)).length > 1 ? 'pattern' : 'face');
  let last = null;
  for (const seed of seeds) {
    try { return HS.addHoleSet(asm, builds, world, { inst: x.inst, seed, holes: by, off: x.off, opts: x.opts, name }); }
    catch (e) { last = e; }
  }
  throw last;
}

/** A hole set's line changed: the record takes the new choices (the fasteners follow in syncHoleSets). */
export function changeHoles(asm, builds, world, set, x, was) {
  for (const k of Object.keys(x.opts || {})) if (!jsonEq(x.opts[k], was.opts[k])) set.opts = { ...set.opts, [k]: x.opts[k] };   // what the line does not say stays
  if (!jsonEq(x.holes, was.holes) && x.holes) set.holes = x.holes;
  if (!jsonEq(x.from, was.from) || !jsonEq(x.head, was.head)) {
    if (set.repeat) throw bad('repeat_hole');
    set.seed = seedFor(asm, builds, world, x)[0];
  }
  if (!jsonEq(x.off, was.off)) set.off = [...new Set(x.off)];
  if (!set.repeat) {
    const plans = HS.planSet(asm, builds, world, set);
    if (!plans) throw bad('building');
    if (!plans.some((p) => p.plan.ok && !set.off.includes(p.key))) throw bad('no_hole_left', { name: set.name });
  }
}

export function patternChanges(x, was) {
  const ch = {};
  for (const k of Object.keys(x)) if (k !== 'kind' && k !== 'source' && !jsonEq(x[k], was[k])) ch[k] = x[k];
  if ('count2' in ch && x.count2 > 1) { ch.dir2 = x.dir2; ch.spacing2 = x.spacing2; }
  if ('skip' in ch) ch.skip = x.skip.length ? x.skip : [];
  return ch;
}

export function addMirrorFrom(asm, builds, x, name) {
  if (x.sub) return MI.addMirrorSub(asm, x.source, { plane: x.plane, mode: x.mode === 'opposite' ? 'hand' : 'auto', builds });
  const source = asm.instances.find((i) => i.id === x.source);
  let sym = null;
  if (x.mode === 'copy') {
    const build = builds?.get(source.part);
    if (!build?.mesh) throw bad('building');
    sym = MI.symmetryPlane(build);
  }
  const m = MI.addMirror(asm, x.source, { plane: x.plane, mode: x.mode === 'copy' ? 'same' : 'hand', sym });
  if (name) asm.instances.find((i) => i.id === m.copy).name = name;
  return m;
}

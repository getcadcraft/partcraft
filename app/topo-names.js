/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: face and edge names (identifiers built from the person's own feature names) and checks a script's author reads. */
/**
 * topo-names.js — MW.922: the names a person or a script uses for faces and edges (DOM-free). The app's hover, the tools
 * (names_list), Python (part.face / part.edge) and `partcraft names` all take them from here, so they are the same everywhere.
 *
 *   face   <Feature>.<kind>[:<curve>][suffix]    Extrude1.end · Extrude1.side:L1 · Hole1.wall:P2 · Extrude1.side:bottom@Pattern1#2
 *   edge   the two faces it lies between          Extrude1.end | Extrude1.side:L1   (plus a point when several edges join them)
 *
 * A curve is shown by the name it was given in the sketch, else by its letter and its place among the sketch's curves of that
 * kind (L lines, C circles, A arcs, P points …), counted from 1. What a feature of the part STORES is still the internal name
 * (f2.side:l5), so a reference made through a name here holds through later edits.
 */
const KINDS = { line: 'L', circle: 'C', arc: 'A', point: 'P', spline: 'S', ellipse: 'E', conic: 'Q', text: 'T' };

/** sketch entity id → the label shown for it, and (in .also) every other word it may be called: its letter and place, each name it was given. */
export function curveLabels(sk) {
  const out = new Map(), count = {}, given = new Map();
  out.also = new Map();
  const taken = new Set();
  for (const [n, id] of Object.entries(sk?.names || {})) {
    taken.add(n);
    if (!given.has(id) || (n.includes('.') && !given.get(id).includes('.'))) given.set(id, n);   // 'r.bottom' says more than 'r'
  }
  for (const e of sk?.entities || []) {
    const letter = KINDS[e.type];
    if (!letter) continue;
    count[letter] = (count[letter] || 0) + 1;
    const nth = letter + count[letter];
    out.set(e.id, given.get(e.id) ?? (taken.has(nth) ? e.id : nth));
    out.also.set(e.id, [...Object.entries(sk.names || {}).filter(([, id]) => id === e.id).map(([n]) => n), ...(taken.has(nth) ? [] : [nth])]);
  }
  return out;
}

/** → a function: internal face name → the name shown. */
export function namer(part) {
  const features = part?.features || [];
  const byId = new Map(features.map((f) => [f.id, f]));
  const uses = new Map();
  for (const f of features) uses.set(f.name, (uses.get(f.name) || 0) + 1);
  const word = (id) => { const f = byId.get(id); return f && f.name && uses.get(f.name) === 1 && !/[|@~]/.test(f.name) ? f.name : id; };
  const curves = new Map();
  const curve = (f, ent) => {
    const sid = typeof f?.sketch === 'string' ? f.sketch : null;
    if (!sid) return ent;
    let m = curves.get(sid);
    if (!m) curves.set(sid, m = curveLabels(byId.get(sid)?.sketch));
    return m.get(ent) ?? ent;
  };
  const PARTS = /^(f\d+)\.([A-Za-z_]+)(?::([^@~]*))?(.*)$/;
  const tailWords = (tail) => tail.replace(/([@~])(f\d+)/g, (_, c, i) => c + word(i));
  const say = (name) => {
    const m = PARTS.exec(String(name ?? ''));
    if (!m) return String(name ?? '');
    const [, id, kind, ent, tail] = m;
    return word(id) + '.' + kind + (ent === undefined ? '' : ':' + curve(byId.get(id), ent)) + tailWords(tail);
  };
  /** The other ways of writing a face's name (another name of its curve, or the curve's letter and place). */
  say.also = (name) => {
    const m = PARTS.exec(String(name ?? ''));
    if (!m || m[3] === undefined) return [];
    const [, id, kind, ent, tail] = m;
    curve(byId.get(id), ent);
    return (curves.get(byId.get(id)?.sketch)?.also.get(ent) || []).map((w) => word(id) + '.' + kind + ':' + w + tailWords(tail));
  };
  return say;
}

/** The label of one edge record of a rebuild (two face names). */
export const edgeLabel = (say, edge) => (edge?.faces || []).map(say).sort().join(' | ');

const known = (n) => typeof n === 'string' && n !== '' && n !== '?';
const r6 = (v) => +v.toFixed(6);
const p3 = (p) => p.map(r6);

/** Every named face and edge of a rebuild: { faces: [{ name, ref: {name, at}, type }], edges: [{ name, faces, ref: {faces, at}, type, length }] }. */
export function namedTopology(part, regen) {
  const say = namer(part);
  const faces = [], edges = [];
  (regen?.faces || []).forEach((f) => { if (f && known(f.name) && f.at) faces.push({ name: say(f.name), ref: { name: f.name, at: p3(f.at) }, type: f.type }); });
  (regen?.edges || []).forEach((e) => {
    if (!e || !e.at || !Array.isArray(e.faces) || e.faces.length !== 2 || !e.faces.every(known)) return;
    const names = e.faces.map(say).sort();
    edges.push({ name: names.join(' | '), faces: names, ref: { faces: [...e.faces], at: p3(e.at) }, type: e.type, length: r6(e.len) });
  });
  return { faces, edges };
}

/** A written face name (shown, or internal) → the internal names it can mean in this build (usually one). */
export function internalNames(part, regen, written) {
  const say = namer(part);
  const want = String(written ?? '').trim();
  const all = [...new Set((regen?.faces || []).map((f) => f?.name).filter(known))];
  const byId = new Map((part?.features || []).map((f) => [f.id, f.name]));
  const byWords = (n) => n.replace(/^(f\d+)(?=\.)/, (m) => byId.get(m) ?? m).replace(/([@~])(f\d+)/g, (_, c, i) => c + (byId.get(i) ?? i));   // feature names, curve ids
  for (const hit of [
    all.filter((n) => n === want),
    all.filter((n) => say(n) === want),
    all.filter((n) => byWords(n) === want),
    all.filter((n) => say.also(n).includes(want)),
    all.filter((n) => say(n).toLowerCase() === want.toLowerCase()),
  ]) if (hit.length) return hit;
  return [];
}

function oneInternal(part, regen, written) {
  const hit = internalNames(part, regen, written);
  if (hit.length === 1) return hit[0];
  const say = namer(part);
  if (hit.length > 1) throw new Error('"' + written + '" means several faces: ' + hit.map(say).join(', ') + '.');
  const all = [...new Set((regen?.faces || []).map((f) => f?.name).filter(known))].map(say);
  const head = String(written).split('.')[0].toLowerCase();
  const near = all.filter((n) => n.toLowerCase().startsWith(head + '.'));
  throw new Error('There is no face "' + written + '" in the part as built. ' + (near.length ? 'Faces there: ' : 'Faces: ') + (near.length ? near : all).slice(0, 30).join(', ') + '.');
}

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const point = (at) => Array.isArray(at) && at.length === 3 && at.every((x) => typeof x === 'number' && Number.isFinite(x));

/** A face by its name → the reference a feature stores: { name, at }. Several pieces of one name: the one nearest `at`, else the largest. */
export function faceByName(part, regen, written, at = null) {
  const name = oneInternal(part, regen, written);
  const list = regen.faces.filter((f) => f?.name === name && f.at);
  if (!list.length) throw new Error('"' + written + '" has no place in the build.');
  const best = point(at) ? list.reduce((a, b) => (dist(b.at, at) < dist(a.at, at) ? b : a)) : list.reduce((a, b) => (b.area > a.area ? b : a));
  return { name, at: p3(best.at) };
}

/** The edge between two faces → the reference a feature stores: { faces, at }. Several such edges need `at` (the nearest wins). */
export function edgeByNames(part, regen, a, b, at = null) {
  const fa = oneInternal(part, regen, a), fb = oneInternal(part, regen, b);
  const list = (regen?.edges || []).filter((e) => e?.at && Array.isArray(e.faces) && ((e.faces[0] === fa && e.faces[1] === fb) || (e.faces[0] === fb && e.faces[1] === fa)));
  if (!list.length) throw new Error('There is no edge between "' + a + '" and "' + b + '".');
  if (list.length > 1 && !point(at)) throw new Error(list.length + ' edges lie between "' + a + '" and "' + b + '": give at=[x, y, z] near one of them: ' + list.slice(0, 8).map((e) => '[' + p3(e.at).join(', ') + ']').join(' ') + '.');
  const best = list.length > 1 ? list.reduce((x, y) => (dist(y.at, at) < dist(x.at, at) ? y : x)) : list[0];
  return { faces: [...best.faces], at: p3(best.at) };
}

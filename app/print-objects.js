/* SPDX-License-Identifier: Apache-2.0 */
/**
 * print-objects.js — 0.16 MW.1302: which bodies of a part are printed together as one object. A body set into a bigger one (an inlay,
 * a color part in a pocket) is saved in the 3MF as a part of that object, with its own color. DOM-free; the window is print-objects-ui.js.
 *
 *   findGroups(bodies, { tol }) → [{ host, parts: [id], why: { id: 'in' | 'flat' } }]
 *       body = { id, mesh: { positions, indices } } (or positions / indices on the body itself). A body goes into a host when it is
 *       smaller by volume and either (a) its box lies in the host's box grown by tol and every sampled corner lies inside or on the host
 *       ('in'), or (b) at least a tenth of its own surface lies flat on the host with no gap above tol ('flat'). The biggest fitting
 *       host wins; a part of a part joins the top host (one level only). The order of the bodies does not matter.
 *   applyChoice(groups, choice, ids) → groups with the choice made by hand: choice = { off, alone: [id], into: { id: hostId } };
 *       a body that is not in `ids` (deleted since) is left out without a word.
 *   cleanPrintObjects(raw) → the choice as it may be kept with the part, or null (untrusted input)
 *   groupEntries(objects, groups) → the list for export.js threeMf: a plain object as it came, a group as { name, parts: [object] }
 *   autoEntries(objects, choice, name) → the list by the choice: as set up (findGroups + applyChoice + groupEntries), each object on its
 *       own, or all of them as the parts of one object called `name` (MW.1761)
 *   objectsMode(choice) → 'setup' | 'each' | 'one'; modeEntries(objects, choice, name) = autoEntries, but 'setup' leaves the list as it is
 */

export const TOL = 0.05;           // mm: a gap up to this is touching
export const FLAT_SHARE = 0.1;     // (b): this part of the body's own surface
const INSIDE_SAMPLES = 240, CONTACT_SAMPLES = 600, LIMIT = 2000;

const meshOf = (b) => b.mesh || b;

/** Box, volume, area and triangles (flat array, 9 numbers each) with unit normals. */
function read(body) {
  const { positions: P, indices: I } = meshOf(body), n = I.length / 3;
  const T = new Float64Array(n * 9), N = new Float64Array(n * 3), A = new Float64Array(n);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) {
    const v = I[t * 3 + k] * 3;
    for (let c = 0; c < 3; c++) { const x = P[v + c]; T[t * 9 + k * 3 + c] = x; if (x < min[c]) min[c] = x; if (x > max[c]) max[c] = x; }
  }
  let volume = 0, area = 0;
  const o = n ? [T[0], T[1], T[2]] : [0, 0, 0];   // the tetrahedra from a corner of the body, so that far-off bodies keep their digits
  for (let t = 0; t < n; t++) {
    const i = t * 9;
    const ax = T[i] - o[0], ay = T[i + 1] - o[1], az = T[i + 2] - o[2], bx = T[i + 3] - o[0], by = T[i + 4] - o[1], bz = T[i + 5] - o[2], cx = T[i + 6] - o[0], cy = T[i + 7] - o[1], cz = T[i + 8] - o[2];
    volume += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
    A[t] = l / 2; area += l / 2;
    if (l > 0) { N[t * 3] = nx / l; N[t * 3 + 1] = ny / l; N[t * 3 + 2] = nz / l; }
  }
  return { id: String(body.id), n, T, N, A, min, max, volume: Math.abs(volume), area };
}

/** Squared distance from p to the triangle at T[i…i+8] (the closest point by regions of the triangle). */
function dist2(px, py, pz, T, i) {
  const ax = T[i], ay = T[i + 1], az = T[i + 2], abx = T[i + 3] - ax, aby = T[i + 4] - ay, abz = T[i + 5] - az, acx = T[i + 6] - ax, acy = T[i + 7] - ay, acz = T[i + 8] - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const at = (s, t) => { const x = apx - abx * s - acx * t, y = apy - aby * s - acy * t, z = apz - abz * s - acz * t; return x * x + y * y + z * z; };
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) return at(0, 0);
  const bpx = apx - abx, bpy = apy - aby, bpz = apz - abz, d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) return at(1, 0);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return at(d1 / (d1 - d3), 0);
  const cpx = apx - acx, cpy = apy - acy, cpz = apz - acz, d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) return at(0, 1);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return at(0, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); return at(1 - w, w); }
  const den = 1 / (va + vb + vc);
  return at(vb * den, vc * den);
}

/** Is p on the surface of m (within tol)? With `normal`, only on a face that lies the same way or the opposite way (a flat contact). */
function onSurface(m, p, tol, normal = null) {
  const { T, N, box } = m, t2 = tol * tol;
  for (let t = 0; t < m.n; t++) {
    const j = t * 6;
    if (p[0] < box[j] - tol || p[0] > box[j + 3] + tol || p[1] < box[j + 1] - tol || p[1] > box[j + 4] + tol || p[2] < box[j + 2] - tol || p[2] > box[j + 5] + tol) continue;
    if (normal && Math.abs(N[t * 3] * normal[0] + N[t * 3 + 1] * normal[1] + N[t * 3 + 2] * normal[2]) < 0.99) continue;
    if (dist2(p[0], p[1], p[2], T, t * 9) <= t2) return true;
  }
  return false;
}

/** Ray parity along a skew direction: a ray that would run along the faces of a box part is not used. */
function inside(m, p) {
  const dx = 0.5773123, dy = 0.5774911, dz = 0.5772474, { T } = m;
  let hits = 0;
  for (let t = 0; t < m.n; t++) {
    const i = t * 9, ex = T[i + 3] - T[i], ey = T[i + 4] - T[i + 1], ez = T[i + 5] - T[i + 2], fx = T[i + 6] - T[i], fy = T[i + 7] - T[i + 1], fz = T[i + 8] - T[i + 2];
    const hx = dy * fz - dz * fy, hy = dz * fx - dx * fz, hz = dx * fy - dy * fx, det = ex * hx + ey * hy + ez * hz;
    if (Math.abs(det) < 1e-14) continue;
    const sx = p[0] - T[i], sy = p[1] - T[i + 1], sz = p[2] - T[i + 2], u = (sx * hx + sy * hy + sz * hz) / det;
    if (u < 0 || u > 1) continue;
    const qx = sy * ez - sz * ey, qy = sz * ex - sx * ez, qz = sx * ey - sy * ex, v = (dx * qx + dy * qy + dz * qz) / det;
    if (v < 0 || u + v > 1) continue;
    if ((fx * qx + fy * qy + fz * qz) / det > 0) hits++;
  }
  return hits % 2 === 1;
}

const boxes = (m) => {
  const box = new Float64Array(m.n * 6);
  for (let t = 0; t < m.n; t++) for (let c = 0; c < 3; c++) {
    const a = m.T[t * 9 + c], b = m.T[t * 9 + 3 + c], d = m.T[t * 9 + 6 + c];
    box[t * 6 + c] = Math.min(a, b, d); box[t * 6 + 3 + c] = Math.max(a, b, d);
  }
  return box;
};

/** The corners of a body, spread evenly over the list when there are many. Not the middles of its faces: the open face of a flush inlay lies over the pocket, on nothing. */
function insidePoints(m) {
  const seen = new Set(), all = [];
  for (let i = 0; i < m.T.length; i += 3) {
    const k = m.T[i] + ',' + m.T[i + 1] + ',' + m.T[i + 2];
    if (!seen.has(k)) { seen.add(k); all.push([m.T[i], m.T[i + 1], m.T[i + 2]]); }
  }
  if (all.length <= INSIDE_SAMPLES) return all;
  const step = all.length / INSIDE_SAMPLES;
  return Array.from({ length: INSIDE_SAMPLES }, (_, i) => all[Math.floor(i * step)]);
}

/** The part of m's surface that lies flat on host: every triangle cut into k × k small ones by its share of the area, each asked at its center. */
function flatShare(m, host, tol) {
  if (!(m.area > 0)) return 0;
  const stride = Math.max(1, Math.ceil(m.n / CONTACT_SAMPLES));   // a very fine mesh: every stride-th triangle speaks for the rest
  let touching = 0, asked = 0;
  for (let t = 0; t < m.n; t += stride) {
    if (!(m.A[t] > 0)) continue;
    const i = t * 9, normal = [m.N[t * 3], m.N[t * 3 + 1], m.N[t * 3 + 2]];
    const k = Math.max(1, Math.min(8, Math.round(Math.sqrt(CONTACT_SAMPLES * m.A[t] / m.area / 2)) * 2));
    const at = (a, b) => [0, 1, 2].map((c) => m.T[i + c] + (m.T[i + 3 + c] - m.T[i + c]) * a + (m.T[i + 6 + c] - m.T[i + c]) * b);
    let hit = 0, total = 0;
    for (let u = 0; u < k; u++) for (let v = 0; u + v < k; v++) {
      total++; if (onSurface(host, at((u + 1 / 3) / k, (v + 1 / 3) / k), tol, normal)) hit++;
      if (u + v < k - 1) { total++; if (onSurface(host, at((u + 2 / 3) / k, (v + 2 / 3) / k), tol, normal)) hit++; }
    }
    touching += m.A[t] * hit / total; asked += m.A[t];
  }
  return asked > 0 ? touching / asked : 0;
}

/** How m belongs in host: 'in', 'flat' or null. */
function fits(m, host, tol) {
  if (!(m.volume < host.volume * (1 - 1e-9)) || !m.n) return null;
  if ([0, 1, 2].some((c) => m.min[c] > host.max[c] + tol || m.max[c] < host.min[c] - tol)) return null;
  host.box ||= boxes(host);
  const boxed = [0, 1, 2].every((c) => m.min[c] >= host.min[c] - tol && m.max[c] <= host.max[c] + tol);
  if (boxed && insidePoints(m).every((p) => onSurface(host, p, tol) || inside(host, p))) return 'in';
  return flatShare(m, host, tol) >= FLAT_SHARE ? 'flat' : null;
}

const byId = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

export function findGroups(bodies, { tol = TOL } = {}) {
  const list = (bodies || []).map(read).sort((a, b) => b.volume - a.volume || byId(a.id, b.id));   // biggest first: the first host that fits wins
  const hostOf = new Map(), why = new Map();
  list.forEach((m, i) => {
    for (let h = 0; h < i; h++) {
      const how = fits(m, list[h], tol);
      if (!how) continue;
      const top = hostOf.get(list[h].id) || list[h].id;   // a part of a part joins the top host (that one was settled earlier: it is bigger)
      hostOf.set(m.id, top); why.set(m.id, how);
      break;
    }
  });
  return collect(hostOf, why);
}

function collect(hostOf, why) {
  const groups = new Map();
  for (const [id, host] of hostOf) {
    if (!groups.has(host)) groups.set(host, { host, parts: [], why: {} });
    const g = groups.get(host);
    g.parts.push(id); g.why[id] = why.get(id);
  }
  return [...groups.values()].sort((a, b) => byId(a.host, b.host)).map((g) => ({ ...g, parts: g.parts.sort(byId) }));
}

export function cleanPrintObjects(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const good = (s) => typeof s === 'string' && s.length > 0 && s.length <= 200 && s !== '__proto__';
  const out = {};
  if (raw.off === true) out.off = true;   // 'each' (the key older versions know)
  if (raw.one === true && !out.off) out.one = true;   // MW.1761: all bodies as one object
  const alone = Array.isArray(raw.alone) ? [...new Set(raw.alone.filter(good))].slice(0, LIMIT) : [];
  if (alone.length) out.alone = alone.sort(byId);
  const into = raw.into && typeof raw.into === 'object' && !Array.isArray(raw.into) ? Object.entries(raw.into).filter(([k, v]) => good(k) && good(v) && k !== v).slice(0, LIMIT) : [];
  if (into.length) out.into = Object.fromEntries(into.sort((a, b) => byId(a[0], b[0])));
  return Object.keys(out).length ? out : null;
}

export function applyChoice(groups, choice, ids = null) {
  const c = cleanPrintObjects(choice) || {};
  if (c.off) return [];
  const known = new Set(ids || (groups || []).flatMap((g) => [g.host, ...g.parts]));
  const hostOf = new Map(), why = new Map();
  for (const g of groups || []) for (const id of g.parts) if (known.has(id) && known.has(g.host)) { hostOf.set(id, g.host); why.set(id, g.why?.[id] || 'in'); }
  for (const id of c.alone || []) hostOf.delete(id);
  for (const [id, to] of Object.entries(c.into || {})) {
    if (!known.has(id) || !known.has(to)) continue;
    const top = hostOf.get(to) || to;
    if (top === id) continue;
    hostOf.set(id, top); why.set(id, 'hand');
    for (const [k, v] of hostOf) if (v === id) hostOf.set(k, top);   // one level only: what was in it goes along
  }
  return collect(hostOf, why);
}

/** A body colored all over one color (face or step colors) carries it as its own: a program that gives colors by part reads that one. */
function ownColor(o) {
  if (!o.triColors?.length) return o;
  const first = String(o.triColors[0] || o.color || '').toLowerCase();
  if (!first || !o.triColors.every((c) => String(c || o.color || '').toLowerCase() === first)) return o;
  const { triColors, ...rest } = o;
  return { ...rest, color: first };
}

export function groupEntries(objects, groups) {
  if (groups?.length) objects = objects.map(ownColor);   // only when something is grouped: else the list is as it came
  const at = new Map(objects.map((o) => [String(o.id), o]));
  const hosts = new Map((groups || []).map((g) => [g.host, g]));
  const taken = new Set((groups || []).flatMap((g) => g.parts));
  return objects.filter((o) => !taken.has(String(o.id))).map((o) => {
    const g = hosts.get(String(o.id)), parts = g ? g.parts.map((id) => at.get(id)).filter(Boolean) : [];
    if (!parts.length) return o;
    const order = objects.filter((x) => parts.includes(x));   // as the objects were listed
    return { id: o.id, name: o.name, parts: [o, ...order] };
  });
}

/** The groups of the objects of a 3MF (objects without an id are never grouped), with the part's kept choice. */
export function autoGroups(objects) {
  const able = (objects || []).filter((o) => o.id !== undefined && o.indices?.length);
  return able.length > 1 ? findGroups(able) : [];
}

export const objectsMode = (choice) => { const c = cleanPrintObjects(choice); return c?.off ? 'each' : c?.one ? 'one' : 'setup'; };

/** MW.1761: all of `objects` as the parts of one object, each with its own color. One object stays as it is. */
export const oneEntry = (objects, name = 'part') => (objects.length < 2 ? objects : [{ name, parts: objects.map(ownColor) }]);

export const modeEntries = (objects, choice, name) => (objectsMode(choice) === 'setup' ? objects : autoEntries(objects, choice, name));

/** MW.1761: the part with the choice asked for on a command line or by an assistant (the part itself is not changed). */
export function withObjectsMode(part, mode) {
  const { off, one, ...rest } = cleanPrintObjects(part?.printObjects) || {};
  return { ...part, printObjects: { ...rest, ...(mode === 'each' ? { off: true } : mode === 'one' ? { one: true } : {}) } };
}

export function autoEntries(objects, choice, name = 'part') {
  const mode = objectsMode(choice);
  if (!objects || objects.length < 2 || mode === 'each') return objects;
  if (mode === 'one') return oneEntry(objects, name);
  return groupEntries(objects, applyChoice(autoGroups(objects), choice, objects.filter((o) => o.id !== undefined).map((o) => String(o.id))));
}

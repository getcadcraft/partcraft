/* SPDX-License-Identifier: Apache-2.0 */
/**
 * thread-class.js — 0.16 MW.1135: the limits of an ISO metric thread's tolerance class, worked out from the tolerance
 * system's own formulas (DOM-free), so a modeled thread can be made at the middle of its class instead of at the basic profile.
 *
 * Units: P and d in mm in, limits in mm out; the formulas themselves are in micrometers.
 *   fundamental deviations   shaft es: h 0 · g −(15 + 11 P) · f −(30 + 11 P) · e −(50 + 11 P)      bore EI: H 0 · G +(15 + 11 P)
 *   grade 6 tolerances       Td (major, shaft) = 180 P^(2/3) − 3.15 / √P · Td2 (pitch, shaft) = 90 P^0.4 d^0.1 · TD2 = 1.32 Td2
 *                            TD1 (minor, bore) = 433 P − 190 P^1.22 for P ≤ 0.8, else 230 P^0.7
 *   other grades             grade 6 times 0.5 (3), 0.63 (4), 0.8 (5), 1.25 (7), 1.6 (8), 2 (9)
 * A class is the pitch-diameter grade and letter, then the crest grade and letter when it differs ("4g6g"; "6g" means both).
 * The limits are worked out, not read from the standard's tables (which round to preferred values and use the mean of a
 * diameter range): they can differ from the tables by a few micrometers. For inspection use the standard's tables.
 */
const UM = 1e-3;
const GRADE = { 3: 0.5, 4: 0.63, 5: 0.8, 6: 1, 7: 1.25, 8: 1.6, 9: 2 };
const ES = { h: () => 0, g: (p) => -(15 + 11 * p), f: (p) => -(30 + 11 * p), e: (p) => -(50 + 11 * p) };
const EI = { H: () => 0, G: (p) => 15 + 11 * p };
/** The crest grades each side has; pitch grades are 3 to 9 (shaft) and 4 to 8 (bore). */
const CREST_EXT = [4, 6, 8], CREST_INT = [4, 5, 6, 7, 8];
/** What the Thread panel offers (the first of each is the usual). */
export const SHAFT_CLASSES = ['6g', '6h', '4h', '6e', '8g'];
export const BORE_CLASSES = ['6H', '5H', '7H', '6G'];
/** The classes written in words for a message. */
export const classList = () => `${SHAFT_CLASSES.join(', ')} · ${BORE_CLASSES.join(', ')} (${'4g6g'}, ${'5H6H'} …)`;

/** "6g", "4g6g", "6H" → { external, pitchGrade, crestGrade, letter, crestLetter } or null (not a class this table knows). */
export function parseClass(text) {
  const m = /^([3-9])([a-zA-Z])(?:([3-9])([a-zA-Z]))?$/.exec(typeof text === 'string' ? text.trim() : '');
  if (!m) return null;
  const pg = +m[1], l1 = m[2], cg = m[3] ? +m[3] : pg, l2 = m[4] ?? l1;
  const external = Object.hasOwn(ES, l1), internal = Object.hasOwn(EI, l1);
  if (!external && !internal) return null;
  if (l2 !== l1) return null;   // both parts of a class carry the same letter
  if (external ? !(pg in GRADE) || !CREST_EXT.includes(cg) : !(pg >= 4 && pg <= 8) || !CREST_INT.includes(cg)) return null;
  return { external, pitchGrade: pg, crestGrade: cg, letter: l1, text: m[3] ? `${pg}${l1}${cg}${l2}` : `${pg}${l1}` };
}

/** The class a thread of the other kind takes: a shaft class for a bore (g → G, h → H, e and f → G) and the other way round. */
export function classFor(cls, external) {
  const c = parseClass(cls);
  if (!c) return null;
  if (c.external === external) return c.text;
  const letter = external ? c.letter.toLowerCase() : (c.letter === 'h' ? 'H' : 'G');
  return c.crestGrade === c.pitchGrade ? `${c.pitchGrade}${letter}` : `${c.pitchGrade}${letter}${c.crestGrade}${letter}`;
}

const td = (p, g) => (180 * p ** (2 / 3) - 3.15 / Math.sqrt(p)) * GRADE[g] * UM;
const td2 = (p, d, g) => 90 * p ** 0.4 * d ** 0.1 * GRADE[g] * UM;
const tD1 = (p, g) => (p <= 0.8 ? 433 * p - 190 * p ** 1.22 : 230 * p ** 0.7) * GRADE[g] * UM;

/**
 * The limits of class `cls` for an ISO metric thread of major diameter d and pitch p (mm): `external` a shaft (limits of the
 * major and pitch diameters) or a bore (pitch and minor); each [max, min]; `mid` the middle of each; `dev` the fundamental
 * deviation (mm; es of a shaft, EI of a bore). null when the class is not known for that side.
 */
export function classLimits(d, p, cls, external) {
  const c = parseClass(cls);
  if (!c || c.external !== external || !(d > 0) || !(p > 0)) return null;
  const mid = ([a, b]) => (a + b) / 2;
  const d2 = d - 0.649519 * p, d1 = d - 1.082532 * p;
  if (external) {
    const es = ES[c.letter](p) * UM;
    const major = [d + es, d + es - td(p, c.crestGrade)], pitch = [d2 + es, d2 + es - td2(p, d, c.pitchGrade)];
    return { cls: c.text, external, dev: es, major, pitch, minor: null, mid: { major: mid(major), pitch: mid(pitch), minor: null } };
  }
  const ei = EI[c.letter](p) * UM;
  const pitch = [d2 + ei + 1.32 * td2(p, d, c.pitchGrade), d2 + ei], minor = [d1 + ei + tD1(p, c.crestGrade), d1 + ei];
  return { cls: c.text, external, dev: ei, major: null, pitch, minor, mid: { major: null, pitch: mid(pitch), minor: mid(minor) } };
}

const TAN30 = Math.tan(Math.PI / 6);

/**
 * The ISO profile over one pitch made at the middle of its class: [[u, r]…], u ∈ [0, p], crest first, as profileCorners makes it.
 * The pitch diameter is at its middle (the whole profile moves by half the change of d2); the crest of a shaft (major) or of a
 * bore (minor) is at its own middle, by changing that flat (flanks stay at 30° from the radius), the other end keeps its basic
 * distance from the pitch line. `shift` is the print gap, applied after (a radial move of everything).
 */
export function classCorners(d, p, lim, shift = 0) {
  const d2 = d - 0.649519 * p, R0 = d / 2, r0 = (d - 1.082532 * p) / 2;
  const move = (lim.mid.pitch - d2) / 2;   // the radial move that puts the pitch diameter at the middle
  const Rp = lim.mid.pitch / 2;
  const Rc = lim.external ? lim.mid.major / 2 : R0 + move, Rr = lim.external ? r0 + move : lim.mid.minor / 2;
  const wc = p / 2 - 2 * (Rc - Rp) * TAN30, wr = p / 2 - 2 * (Rp - Rr) * TAN30, f = (Rc - Rr) * TAN30;
  if (!(wc > 1e-6 * p && wr > 1e-6 * p)) return null;
  const u1 = p / 16 - wc / 2;   // the crest keeps its centre (the basic crest is p/8 wide from 0)
  const base = [[0, Rc], [wc, Rc], [wc + f, Rr], [wc + f + wr, Rr], [p, Rc]];
  const at = (u) => {
    const w = (((u - u1) % p) + p) % p;
    for (let k = 1; k < base.length; k++) {
      const [a, ra] = base[k - 1], [b, rb] = base[k];
      if (w <= b + 1e-15) return b - a < 1e-15 ? rb : ra + (rb - ra) * (w - a) / (b - a);
    }
    return Rc;
  };
  const us = new Set([0]);
  for (const [u] of base.slice(0, 4)) { const w = (((u + u1) % p) + p) % p; if (w > 1e-12 * p && p - w > 1e-12 * p) us.add(w); }
  const sorted = [...us].sort((a, b) => a - b);
  return [...sorted, p].map((u) => [u, at(u) + shift]);
}

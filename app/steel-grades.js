/* SPDX-License-Identifier: Apache-2.0 */
/**
 * steel-grades.js (0.14 FX.1032): optional packs of structural steel grades that go into My materials as ordinary cards (own-materials.js).
 * Nothing here is on by default: a person adds a pack from the My materials window, then picks a grade as the part's material, which sets
 * its density (and the yield and tensile strength a study reads). DOM-free.
 *
 * VALUES: the grade's minimum yield and tensile strength (MPa) are the figures usually quoted for the standard, written from memory of the
 * standards, NOT read from the printed standards: check each against the standard you work to before relying on it. Yield falls with thickness
 * in every one of these standards; the figure here is the grade's nominal yield, so check the thickness band you use. Density 7850 kg/m³ and E 200 GPa are the usual design values (AS 4100, EN 1993-1-1, AISC); Poisson's ratio
 * 0.25 in AS 4100, 0.30 in EN 1993-1-1 and AISC 360.
 * pack: { id, standards, cards: [{ name, density, E, nu, yield, tensile, src }] }
 */
const SRC = (std) => ({ yield: std + '; minimum, from memory, not checked against the printed standard', tensile: std + '; minimum, from memory, not checked against the printed standard' });
const card = (nu, std, name, fy, fu, note = '') => ({ name, density: 7850, E: 200000, nu, yield: fy, tensile: fu, src: { ...SRC(std + (note ? ' ' + note : '')), density: 'usual design value' } });   // i18n-ignore: provenance note copied into the user's own material source fields, with the standard names

export const PACKS = [
  { id: 'asnzs', title: 'AS/NZS 1163, AS/NZS 3678', cards: [
    card(0.25, 'AS/NZS 1163', 'AS/NZS 1163 C250L0', 250, 320), card(0.25, 'AS/NZS 1163', 'AS/NZS 1163 C350L0', 350, 430), card(0.25, 'AS/NZS 1163', 'AS/NZS 1163 C450L0', 450, 500),
    card(0.25, 'AS/NZS 3678', 'AS/NZS 3678-250', 250, 410), card(0.25, 'AS/NZS 3678', 'AS/NZS 3678-350', 350, 450),
  ] },
  { id: 'en', title: 'EN 10025, EN 10219', cards: [
    card(0.3, 'EN 10025-2', 'EN S235JR', 235, 360), card(0.3, 'EN 10025-2', 'EN S275JR', 275, 410), card(0.3, 'EN 10025-2', 'EN S355JR', 355, 470), card(0.3, 'EN 10025-2', 'EN S355J2', 355, 470),
    card(0.3, 'EN 10025-3', 'EN S420N', 420, 520), card(0.3, 'EN 10025-3', 'EN S460N', 460, 540),
    card(0.3, 'EN 10219-1', 'EN S235JRH', 235, 360), card(0.3, 'EN 10219-1', 'EN S275J0H', 275, 410), card(0.3, 'EN 10219-1', 'EN S355J2H', 355, 470),
  ] },
  { id: 'astm', title: 'ASTM A36, A572, A992, A500, A53', cards: [
    card(0.3, 'ASTM A36', 'ASTM A36', 250, 400), card(0.3, 'ASTM A572', 'ASTM A572 Gr 50', 345, 450), card(0.3, 'ASTM A992', 'ASTM A992', 345, 450),
    card(0.3, 'ASTM A500', 'ASTM A500 Gr B (shaped)', 317, 400), card(0.3, 'ASTM A500', 'ASTM A500 Gr C (shaped)', 345, 427), card(0.3, 'ASTM A53', 'ASTM A53 Gr B', 241, 414),   // i18n-ignore: grade names from the standards tables (data)
  ] },
];

export const packById = (id) => PACKS.find((p) => p.id === id) || null;

/** The pack's cards put into `cards` (own-materials.js putCard rules): a card whose name is already there is left as the person has it.
 *  → { cards, added, kept } */
export function addPack(cards, pack, readCard, sameName) {
  let list = [...cards], added = 0, kept = 0;
  for (const c of pack.cards) {
    if (list.some((x) => sameName(x.name, c.name))) { kept++; continue; }
    list = [...list, readCard(c)]; added++;
  }
  return { cards: list, added, kept };
}

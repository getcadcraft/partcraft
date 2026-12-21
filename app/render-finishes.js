/* SPDX-License-Identifier: Apache-2.0 */
/**
 * render-finishes.js — 0.12 ORS4.21: PartCraft's one table from a part's material to what the shared renderer draws, the
 * finishes a person can put on a part (bare metals, anodized, painted, plastics), and the lighting sets. DOM-free, no
 * three.js; every engine (render/render-core.js fast, render/render-pt.js path tracer) reads the same material entry,
 * registered through render/materials.js setDocumentMaterials. The colors, roughness and coat figures are our own choices
 * of how a surface looks: they are not measured reflectance data and nothing is calculated from them.
 *
 *   FINISHES [{ id, group, color, rough, metal, glass, coat, coatRough, colorable, lib? }]   lib = a library material id
 *   PRESET_FINISH   finish per bom.js MATERIALS preset (same order; the test checks the two stay in step)
 *   finishForMaterial(material) → { finish, from: 'material' | 'name' | 'none' }
 *   readAppearance(raw) → { finish?, color? } | null          part.studies.render (untrusted: part files)
 *   resolveAppearance(part, material) → { finish, color, from: 'chosen' | 'material' | 'name' | 'none' }
 *   lookKey(app) → 'mat:<id>'     materialEntry(app, name) → a render/materials.js document-material entry | null (library)
 *   LIGHTING [{ id, sky, exposure, ground, sun: {az, el} | null, lamps: [{kind, az, el, dist, lumens, color, size}] }]
 *   lightingSettings(id, base) → render settings (looks.js cleanSettings)
 *   floorLook(id) → { color, rough, metal } | null   the floor a lighting set gives itself (Dark studio), else null
 *   lightingRig(id, camAz) → { sun: [x,y,z] | null, lamps }    Y up, the part inside a sphere of radius 1 on the ground
 */
import { cleanSettings, parseGlow, GLOW_DEFAULT } from './render/looks.js';
import { hexToAp1 } from './render/pt-spec.js';
import { presetOf } from './bom.js';

const F = (id, group, color, o = {}) => Object.freeze({ id, group, color, rough: 0.5, metal: 0, glass: 0, coat: 0, coatRough: 0, colorable: false, ...o });

export const GROUPS = ['bare', 'anodized', 'painted', 'plastic', 'other'];
export const FINISHES = Object.freeze([
  F('steel', 'bare', '#a9adb1', { rough: 0.38, metal: 1 }),
  F('stainless', 'bare', '#c2c4c4', { rough: 0.28, metal: 1 }),
  F('aluminium', 'bare', '#d6d8da', { rough: 0.36, metal: 1 }),
  F('titanium', 'bare', '#968e86', { rough: 0.42, metal: 1 }),
  F('cast-iron', 'bare', '#6d6f71', { rough: 0.66, metal: 1 }),
  F('brass', 'bare', '#d9b866', { rough: 0.3, metal: 1 }),
  F('copper', 'bare', '#dd9a7c', { rough: 0.3, metal: 1 }),
  F('chrome', 'bare', '#dcdee0', { rough: 0.05, metal: 1 }),
  F('anodized-clear', 'anodized', '#cdd0d3', { rough: 0.46, metal: 1, coat: 0.5, coatRough: 0.28 }),
  F('anodized-black', 'anodized', '#2a2c30', { rough: 0.42, metal: 1, coat: 0.6, coatRough: 0.25 }),
  F('anodized-color', 'anodized', '#2c64b4', { rough: 0.4, metal: 1, coat: 0.6, coatRough: 0.22, colorable: true }),
  F('paint-gloss', 'painted', '#b3261e', { rough: 0.4, coat: 1, coatRough: 0.04, colorable: true }),
  F('paint-satin', 'painted', '#2f6f4e', { rough: 0.46, coat: 0.5, coatRough: 0.3, colorable: true }),
  F('paint-matte', 'painted', '#4a515a', { rough: 0.85, colorable: true }),
  F('paint-metallic', 'painted', '#4d79a8', { rough: 0.42, metal: 0.75, coat: 1, coatRough: 0.05, colorable: true }),
  F('powder-coat', 'painted', '#e0a21a', { rough: 0.62, coat: 0.25, coatRough: 0.45, colorable: true }),
  F('abs', 'plastic', '#e6e0cf', { rough: 0.45, colorable: true }),
  F('pla', 'plastic', '#d8672a', { rough: 0.5, colorable: true }),
  F('nylon', 'plastic', '#e8e3d4', { rough: 0.62, colorable: true }),
  F('acetal', 'plastic', '#ecebe6', { rough: 0.34, colorable: true }),
  F('polycarbonate', 'plastic', '#e4eef2', { rough: 0.05, glass: 0.88, colorable: true }),
  F('plastic-gloss', 'plastic', '#2b2d31', { rough: 0.18, colorable: true }),
  F('plastic-matte', 'plastic', '#8b9096', { rough: 0.8, colorable: true }),
  F('oak', 'other', '#a97c4f', { rough: 0.55, lib: 'wood-oak' }),
  F('neutral', 'other', '#b9bcc0', { rough: 0.55, colorable: true }),
  F('glowing', 'other', '#ffd9a0', { rough: 0.6, colorable: true, glow: true }),   // MW.1127: a surface that is a light (brightness in cd/m², part.studies.render.glow)
]);
const BY_ID = new Map(FINISHES.map((f) => [f.id, f]));
export const finishById = (id) => BY_ID.get(id) || null;

/** One finish per preset of bom.js MATERIALS, in its order (materials.js's seven, then bom.js's six). */
export const PRESET_FINISH = Object.freeze(['steel', 'stainless', 'aluminium', 'titanium', 'abs', 'pla', 'nylon', 'cast-iron', 'brass', 'copper', 'acetal', 'polycarbonate', 'oak']);

// a typed or foreign material name: English and common trade words only; anything else stays neutral
const NAME_RULES = [
  [/stainless|\b(304|316)l?\b/, 'stainless'], [/alumin(i)?um|\b(6061|6082|7075|5083|2024)\b/, 'aluminium'], [/titanium|ti-?6al/, 'titanium'],
  [/cast iron|ductile iron/, 'cast-iron'], [/steel/, 'steel'], [/brass/, 'brass'], [/copper/, 'copper'], [/chrome|chromium/, 'chrome'],
  [/polycarbonate/, 'polycarbonate'], [/acetal|\bpom\b|delrin/, 'acetal'], [/nylon|\bpa ?(6|66|12)\b/, 'nylon'], [/\babs\b/, 'abs'], [/\bpla\b/, 'pla'], [/\boak\b/, 'oak'],
];

export function finishForMaterial(material) {
  if (!material) return { finish: 'neutral', from: 'none' };
  const name = String(material.name || '').toLowerCase();
  const i = presetOf(material);
  if (i >= 0 && PRESET_FINISH[i]) return { finish: PRESET_FINISH[i], from: 'material' };
  const hit = NAME_RULES.find(([re]) => re.test(name));
  return hit ? { finish: hit[1], from: 'name' } : { finish: 'neutral', from: 'none' };
}

const HEX = /^#[0-9a-f]{6}$/;
const hexOf = (c) => (typeof c === 'string' && HEX.test(c.toLowerCase()) ? c.toLowerCase() : '');

/** part.studies.render from anything: the chosen finish and its color. Nothing chosen → null (the key is then removed). */
export function readAppearance(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  if (typeof raw.finish === 'string' && BY_ID.has(raw.finish)) out.finish = raw.finish;
  const c = hexOf(raw.color);
  if (c) out.color = c;
  const g = parseGlow(raw.glow);
  if (g !== null) out.glow = g;
  return Object.keys(out).length ? out : null;
}

/** What a part is drawn as. A color kept without a finish colors the material's own finish (when that finish takes one). */
export function resolveAppearance(part, material = part?.material) {
  const chosen = readAppearance(part?.studies?.render);
  const byMaterial = finishForMaterial(material);
  const f = BY_ID.get(chosen?.finish || byMaterial.finish);
  return { finish: f.id, color: f.colorable && chosen?.color ? chosen.color : f.color, ...(f.glow ? { glow: chosen?.glow ?? GLOW_DEFAULT } : {}), from: chosen ? 'chosen' : byMaterial.from };
}

const entryId = (a) => 'pcf-' + a.finish + '-' + a.color.slice(1) + (a.glow ? '-g' + a.glow : '');
export function lookKey(a) { const f = BY_ID.get(a.finish) || BY_ID.get('neutral'); return 'mat:' + (f.lib || entryId({ finish: f.id, color: a.color, glow: f.glow ? a.glow : 0 })); }

/** The material entry the renderer reads (render/materials.js): the plain numbers for the fast engine, OpenPBR for the path tracer. */
export function materialEntry(a, name = a.finish) {
  const f = BY_ID.get(a.finish) || BY_ID.get('neutral');
  if (f.lib) return null;
  const color = hexOf(a.color) || f.color, ap1 = hexToAp1(color);
  const pbr = { base_color: ap1, base_metalness: f.metal, specular_roughness: f.rough };
  if (f.coat > 0) Object.assign(pbr, { coat_weight: f.coat, coat_roughness: f.coatRough, coat_ior: 1.5 });
  if (f.glow) Object.assign(pbr, { emission_color: ap1, emission_luminance: a.glow || GLOW_DEFAULT });   // MW.1127: the tracer turns it into lights
  if (f.glass > 0) Object.assign(pbr, { transmission_weight: f.glass, transmission_color: ap1, specular_ior: 1.58 });
  return { id: entryId({ finish: f.id, color, glow: f.glow ? a.glow || GLOW_DEFAULT : 0 }), cat: 'mine', name, color, rough: f.rough, metal: f.metal, glass: f.glass, tex: null, bump: 0, pbr };
}

// ---------------------------------------------------------------- lighting sets
const sun = (az, el) => Object.freeze({ az, el });
const lamp = (kind, az, el, dist, lumens, color, size) => Object.freeze({ kind, az, el, dist, lumens, color, size });
/**
 * Angles in degrees: `az` from the camera's own direction about the vertical (positive to the right), `el` above the ground.
 * `dist` and `size` in part radii (the stage is scaled so the part fits a sphere of radius 1), so every size of part is lit alike.
 */
export const LIGHTING = Object.freeze([
  Object.freeze({ id: 'softbox', sky: 'white', exposure: -0.5, ground: true, sun: sun(-40, 52), lamps: Object.freeze([]) }),
  Object.freeze({ id: 'daylight', sky: 'clear', exposure: 0, ground: true, sun: sun(38, 40), lamps: Object.freeze([]) }),
  Object.freeze({ id: 'overcast', sky: 'overcast', exposure: 0, ground: true, sun: sun(-20, 65), lamps: Object.freeze([]) }),
  Object.freeze({ id: 'evening', sky: 'dusk', exposure: 0.5, ground: true, sun: sun(72, 14), lamps: Object.freeze([]) }),
  Object.freeze({ id: 'dark-studio', sky: 'clear', exposure: 0.5, ground: true, sun: null, lamps: Object.freeze([
    lamp('area', -42, 42, 3, 3000, '#fff2e0', 1.8), lamp('area', 55, 18, 3.4, 1100, '#e2ecff', 2.4), lamp('area', 155, 48, 2.8, 2200, '#ffffff', 1.2),
  ]) }),
]);
export const lightingById = (id) => LIGHTING.find((l) => l.id === id) || LIGHTING[0];
/** FX.1091: the floor of a lighting set that has a look of its own (only Dark studio: a dark, slightly shiny floor close to its
 *  dark background, so the contact shadow still reads); null = the renderer's usual light matte floor. */
const DARK_FLOOR = Object.freeze({ color: '#171b24', rough: 0.34, metal: 0.12 });
export const floorLook = (id) => (id === 'dark-studio' ? DARK_FLOOR : null);

export function lightingSettings(id, base = {}) {
  const L = lightingById(id);
  return cleanSettings({ ...base, sky: L.sky, exposure: L.exposure, ground: L.ground, edges: false, sun: null });
}

/** Unit vector at (az from camAz, el), Y up; azimuth 0 = +Z, 90° = +X. */
export function direction(camAz, az, el) {
  const a = camAz + (az * Math.PI) / 180, e = (el * Math.PI) / 180;
  return [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
}

export function lightingRig(id, camAz = 0, center = [0, 1, 0]) {
  const L = lightingById(id);
  return {
    sun: L.sun ? direction(camAz, L.sun.az, L.sun.el) : null,
    lamps: L.lamps.map((x, i) => {
      const d = direction(camAz, x.az, x.el), p = d.map((v, k) => center[k] + v * x.dist);
      return { kind: x.kind, name: 'set-' + (i + 1), p, dir: d.map((v) => -v), color: x.color, lumens: x.lumens, size: [x.size, x.size], on: true };
    }),
  };
}

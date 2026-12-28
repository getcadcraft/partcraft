/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view-style-set.js — MW.1679: the looks of PartCraft's 3D view (Settings › PartCraft › 3D look), each as one named set of numbers.
 * view3d.js reads the set in use; nothing else holds these numbers. DOM-free, no three.js, no words.
 *
 *   LOOKS                        'classic' (the default: the view as it has always been drawn), 'soft'
 *   cleanLook3d(v)               a stored value, untrusted → one of LOOKS (anything else: 'classic')
 *   LOOK_SETS[name]              hemi {sky, ground, intensity} | null · sun {color, intensity, position} · env {intensity} | null ·
 *                                roughness, metalness · background 'flat' | 'gradient' · contact {strength, radius} | null ·
 *                                edgeFade (0 = the ink color, towards 1 = lighter)
 *   gradientColors({ sheet, ink, dark }) → { top, bottom }: [r, g, b] 0…255 from the theme's colors (same scale in)
 *   isSoftwareRenderer(name)     true for a WebGL renderer name that draws on the processor
 *   plainDrawing({ safe, cpu, rendererName }) true when contact shading is left out
 *   contactWanted({ look, plain, style })     true when this frame gets contact shading
 */
export const LOOKS = Object.freeze(['classic', 'soft']);
export const DEFAULT_LOOK = 'classic';
export const cleanLook3d = (v) => (LOOKS.includes(v) ? v : DEFAULT_LOOK);

const freeze = (o) => { for (const v of Object.values(o)) if (v && typeof v === 'object') freeze(v); return Object.freeze(o); };

export const LOOK_SETS = freeze({
  classic: {
    hemi: { sky: 0xffffff, ground: 0x7d838c, intensity: 2.0 },
    sun: { color: 0xffffff, intensity: 1.5, position: [0.4, 0.8, 1] },
    env: null,
    roughness: 0.75, metalness: 0.05,
    background: 'flat',
    contact: null,
    edgeFade: 0,
  },
  soft: {
    hemi: null,
    sun: { color: 0xffffff, intensity: 0.65, position: [0.4, 0.8, 1] },
    env: { intensity: 0.85 },
    roughness: 0.75, metalness: 0.05,
    background: 'gradient',
    contact: { strength: 1.7, radius: 0.09 },   // radius as a share of the view's model size
    edgeFade: 0.35,
  },
});

const mix = (a, b, k) => a.map((x, i) => Math.round(x + (b[i] - x) * k));

/** Light theme: near white above, a little of the ink below. Dark theme: a little lifted above, darker below. */
export function gradientColors({ sheet, ink, dark }) {
  return dark
    ? { top: mix(sheet, ink, 0.14), bottom: mix(sheet, [0, 0, 0], 0.35) }
    : { top: mix(sheet, [255, 255, 255], 0.7), bottom: mix(sheet, ink, 0.16) };
}

export const isSoftwareRenderer = (name) => /swiftshader|llvmpipe|softpipe|software|basic render/i.test(String(name || ''));

export const plainDrawing = ({ safe = false, cpu = false, rendererName = '' } = {}) => !!(safe || cpu || isSoftwareRenderer(rendererName));

/** Shading is drawn in shaded and plain; see-through faces let what lies behind show, so no contact shading there. */
export const contactWanted = ({ look, plain = false, style = 'shaded' }) =>
  !!LOOK_SETS[cleanLook3d(look)].contact && !plain && (style === 'shaded' || style === 'plain');

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * gfx-card.js — 0.16 MW.995: Settings › PartCraft › Graphics card. A computer with two graphics cards can be asked for the
 * faster or the power-saving one (the `powerPreference` attribute of a WebGL context). The request counts only when a context
 * is made, so the choice this page was loaded with (PAGE_CHOICE) is what every renderer of the page asks for; a change in
 * Settings waits for a reload. The browser may ignore the request. DOM-free; holds no words.
 *
 *   CHOICES                          'auto' (the browser decides: no attribute at all), 'high', 'low'
 *   readChoice(v)                    a stored value, untrusted → one of CHOICES (anything else: 'auto')
 *   storedChoice(storage)            the choice in localStorage 'partcraft.settings' (never throws)
 *   withChoice(params, choice)       the renderer parameters with the request ('auto': params unchanged)
 *   makeRenderer(make, params, choice)   make(params) with the request; if that throws, once more without it
 *   declined()                       true when a renderer of this page only started without the request
 *   cleanName(v)                     a card name as plain, short text ('' when there is none)
 *   cardName(gl)                     the name the renderer-info extension gives for a live context, or ''
 */
export const CHOICES = Object.freeze(['auto', 'high', 'low']);
export const MAX_NAME = 120;
const PREFERENCE = { high: 'high-performance', low: 'low-power' };

export const readChoice = (v) => (CHOICES.includes(v) ? v : 'auto');

export function storedChoice(storage) {
  try { return readChoice(JSON.parse(storage.getItem('partcraft.settings') || '{}')?.graphicsCard); } catch { return 'auto'; }
}

export const PAGE_CHOICE = (() => { try { return storedChoice(globalThis.localStorage); } catch { return 'auto'; } })();

export function withChoice(params, choice) {
  const c = readChoice(choice);
  return c === 'auto' ? params : { ...params, powerPreference: PREFERENCE[c] };
}

let refused = false;
export const declined = () => refused;

export function makeRenderer(make, params, choice = PAGE_CHOICE) {
  if (readChoice(choice) === 'auto') return make(params);
  try { return make(withChoice(params, choice)); } catch {
    const r = make(params);   // still failing: the caller's own "no 3D view" path gets the error
    refused = true;
    return r;
  }
}

export function cleanName(v) {
  if (typeof v !== 'string') return '';
  // control, format (bidirectional overrides, zero width) and unpaired surrogate characters go; spaces are squeezed
  const s = v.slice(0, 1000).replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, ' ').replace(/[\p{Cf}\p{Cs}]/gu, '').replace(/\s+/g, ' ').trim();
  const chars = Array.from(s);
  return chars.length > MAX_NAME ? chars.slice(0, MAX_NAME - 1).join('').trimEnd() + '…' : s;
}

export function cardName(gl) {
  try {
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    return ext ? cleanName(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
  } catch { return ''; }
}

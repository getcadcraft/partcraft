/* SPDX-License-Identifier: Apache-2.0 */
/**
 * usd-up-step.js (MW.1695) — a USD file that says Y up, opened through the conversion engine. The engine hands over the file's own
 * numbers and takes them as Z up; PartCraft's STEP import then turns Z up into its Y up, so a Y-up file would arrive lying on its
 * side. Here the engine's STEP is turned first: (x, y, z) → (x, −z, y), a turn of +90° about X (never a mirror), on every 3D point,
 * direction, tessellated coordinate and normal, so everything read from it (and kept of it) agrees. DOM-free.
 *
 *   usdSaysY(bytes) → true when the file's own layer says upAxis = "Y" (a file that says nothing stays as it came)
 *   turnStepYUp(stepBytes) → Uint8Array
 */
import { readLayer } from './usd/index.js';

export function usdSaysY(bytes) {
  try { return readLayer(bytes).meta('upAxis') === 'Y'; } catch { return false; }   // not readable here: the engine's own answer stands
}

const neg = (s) => { s = s.trim(); return s[0] === '-' ? s.slice(1) : '-' + (s[0] === '+' ? s.slice(1) : s); };
const TRIPLE = /\(\s*([-+0-9.Ee]+)\s*,\s*([-+0-9.Ee]+)\s*,\s*([-+0-9.Ee]+)\s*\)/g;
const turn = (text) => text.replace(TRIPLE, (m, x, y, z) => `(${x},${neg(z)},${y})`);

export function turnStepYUp(stepBytes) {
  // latin-1 keeps every byte of names as it is; the numbers and keywords are ASCII
  let text = '';
  for (let i = 0; i < stepBytes.length; i += 32768) text += String.fromCharCode.apply(null, stepBytes.subarray(i, i + 32768));
  const str = "'(?:[^']|'')*'";
  // points and directions: (name, (x, y, z)); 2D ones (pcurves) have two numbers and are left alone
  text = text.replace(new RegExp(`\\b(CARTESIAN_POINT|DIRECTION)(\\s*\\(\\s*${str}\\s*,\\s*)(\\([^()]*\\))`, 'g'), (m, kind, head, list) => kind + head + turn(list));
  // tessellated points: (name, count, ((x, y, z), …))
  text = text.replace(new RegExp(`\\b(COORDINATES_LIST\\s*\\(\\s*${str}\\s*,\\s*\\d+\\s*,\\s*)(\\((?:\\s*\\([^()]*\\)\\s*,?)*\\s*\\))`, 'g'), (m, head, list) => head + turn(list));
  // tessellated normals: the fourth value of a (complex) triangulated face; the triangle lists after it are whole numbers and stay
  text = text.replace(new RegExp(`\\b((?:COMPLEX_)?TRIANGULATED_FACE\\s*\\(\\s*${str}\\s*,\\s*#\\d+\\s*,\\s*\\d+\\s*,\\s*)(\\((?:\\s*\\([^()]*\\)\\s*,?)*\\s*\\))`, 'g'), (m, head, list) => head + turn(list));
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i) & 255;
  return out;
}

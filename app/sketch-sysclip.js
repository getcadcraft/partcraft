/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sketch-sysclip.js — MW.1322: sketch curves to and from 2D drawings through the system clipboard. DOM-free; the browser side is
 * sketch-sysclip-ui.js. PartCraft's own clip (clipboard.js) stays as it is; this is the way in and out of it.
 *
 *   dxfTextOf(clip)                 → the DXF text (millimeters) of a sketch clip's curves, written to the system clipboard as text
 *   readSystem({ custom, svg, text }) → { kind:'drawing'|'dxf', clip|null, time, left:{ n, types }, text } | { error } | null (no drawing there)
 *   curvesFromDrawingClip(json)     → the same from a drawing's copied objects (their JSON text)
 *   curvesFromDxfText(text)         → the same from DXF text
 *   chooseSystem(sys, own, mark)    → true when the system clipboard's drawing is newer than PartCraft's own copy
 *   textMark(text)                  → a short fingerprint of a written text
 *
 * Everything read is untrusted: lengths and counts are capped and every number checked. Nothing here reaches the page as HTML.
 */
import { dxfSketch } from './export.js';
import { dxfModelOf, importSketch } from './dxf-sketch.js';
import { copySketch } from './clipboard.js';

export const DRAWING_TYPE = 'web application/x-cadcraft-clip+json';   // the type a drawing puts its objects under
const DRAWING_FORMAT = 'cadcraft-clipboard';
const DRAWING_NS = 'urn:cadcraft:clip';
export const MAX_JSON = 4e6, MAX_TEXT = 5e6;
export const MAX_OBJECTS = 20000;          // after blocks are opened out
const MAX_BLOCKS = 2000, MAX_PTS = 20000, MAX_SPLINE = 4000, NUM = 1e9;
const MM = { millimeters: 1, centimeters: 10, meters: 1000, kilometers: 1e6, inches: 25.4, feet: 304.8, yards: 914.4, miles: 1609344, mils: 0.0254, microinches: 0.0000254, microns: 0.001, decimeters: 100, ussurveyfeet: 1200000 / 3937 };
const KNOWN_LEFT = new Set(['text', 'dim', 'hatch', 'mleader', 'xline', 'ray', 'tolerance', 'spline', 'ellipse', 'insert', 'viewport']);

export const dxfTextOf = (clip) => (clip?.kind === 'sketch' ? dxfSketch(clip.sketch).text : '');

export function textMark(text) {
  const s = String(text || '').replace(/\r/g, '').trim();
  let a = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) a = Math.imul(a ^ s.charCodeAt(i), 16777619);
  return s.length + ':' + (a >>> 0).toString(16);
}

/** Is this DXF text: group code lines are integers, and it opens a section. */
export function isDxfText(text) {
  const s = String(text || '');
  if (s.length < 12 || s.length > MAX_TEXT) return false;
  return /^\s*0\s*\r?\n\s*SECTION\s*\r?\n/i.test(s.slice(0, 200));
}

class Bad extends Error {}
const bad = (why = 'bad') => { throw new Bad(why); };
const num = (v) => (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < NUM ? v : bad());
const opt = (v, d) => (v === undefined || v === null ? d : num(v));
const xy = (p) => (p && typeof p === 'object' ? { x: num(p.x), y: num(p.y) } : bad());
const list = (v, max) => (Array.isArray(v) && v.length <= max ? v : bad(Array.isArray(v) ? 'big' : 'bad'));

/** One drawing object as the DXF reader's model writes it (dxf-sketch.js collect()); anything else is counted as left out. */
function modelEntity(e, budget) {
  if (!e || typeof e !== 'object' || typeof e.type !== 'string') bad();
  const layer = typeof e.layer === 'string' && /^construction$/i.test(e.layer) ? 'CONSTRUCTION' : '0';
  const z = { x: 0, y: 0, z: 1 };
  const out = (type, rest) => ({ type, layer, extrusion: z, ...rest });
  switch (e.type) {
    case 'line': return out('LINE', { start: { x: num(e.x1), y: num(e.y1) }, end: { x: num(e.x2), y: num(e.y2) } });
    case 'circle': return num(e.r) > 0 ? out('CIRCLE', { center: { x: num(e.cx), y: num(e.cy) }, radius: e.r }) : bad();
    case 'arc': return num(e.r) > 0 ? out('ARC', { center: { x: num(e.cx), y: num(e.cy) }, radius: e.r, startAngle: num(e.a0), endAngle: num(e.a1) }) : bad();
    case 'point': return out('POINT', { position: { x: num(e.x), y: num(e.y) } });
    case 'ellipse': return out('ELLIPSE', { center: { x: num(e.cx), y: num(e.cy) }, majorAxis: { x: num(e.mx), y: num(e.my) }, ratio: num(e.ratio), startParam: num(e.t0), endParam: num(e.t1) });
    case 'poly': {
      const pts = list(e.pts, MAX_PTS);
      budget.pts -= pts.length;
      if (budget.pts < 0) bad('big');
      return out('LWPOLYLINE', { closed: !!e.closed, vertices: pts.map((p) => ({ ...xy(p), bulge: opt(p.b, 0) })) });
    }
    case 'spline': {
      const degree = opt(e.degree, 3);
      if (!Number.isInteger(degree) || degree < 1 || degree > 11) bad();
      const control = list(e.ctrl ?? [], MAX_SPLINE).map(xy), fit = list(e.fit ?? [], MAX_SPLINE).map(xy);
      const knots = list(e.knots ?? [], MAX_SPLINE + 12).map(num), weights = list(e.weights ?? [], MAX_SPLINE).map(num);
      budget.pts -= control.length + fit.length;
      if (budget.pts < 0) bad('big');
      return out('SPLINE', { degree, control, fit, knots, weights: weights.length === control.length ? weights : null, rational: weights.length === control.length, closed: !!e.closed, periodic: !!e.periodic });
    }
    case 'insert': {
      if (typeof e.block !== 'string') bad();
      return out('INSERT', { block: 'b:' + e.block, insert: { x: num(e.x), y: num(e.y) }, scale: { x: opt(e.sx, 1), y: opt(e.sy, 1) }, rotation: opt(e.rot, 0) });
    }
    default: return { type: 'left:' + (KNOWN_LEFT.has(e.type) ? e.type : 'other'), layer: '0' };
  }
}

/** The sketch the DXF reader makes of a model, as a PartCraft sketch clip, and what was left out of it. */
function clipOfModel(model) {
  const { sketch, report } = importSketch(model, { join: 0.01 });
  const types = {};
  let n = 0;
  for (const [k, v] of Object.entries(report.skipped)) {
    const name = k.startsWith('left:') ? k.slice(5) : k.toLowerCase();
    const known = { dimension: 'dim', mtext: 'text', leader: 'mleader', multileader: 'mleader' }[name] || (KNOWN_LEFT.has(name) ? name : 'other');
    types[known] = (types[known] || 0) + v;
    n += v;
  }
  const clip = sketch.entities.length ? copySketch(sketch, sketch.entities.map((e) => e.id)) : null;
  return { clip, left: { n, types: Object.keys(types) } };
}

export function curvesFromDrawingClip(json) {
  try {
    if (typeof json !== 'string' || !json) bad();
    if (json.length > MAX_JSON) bad('big');
    const v = JSON.parse(json);
    if (!v || v.format !== DRAWING_FORMAT || v.version !== 1) bad();
    const budget = { pts: 200000 };
    const top = list(v.entities, MAX_OBJECTS);
    const blocksIn = list(v.blocks ?? [], MAX_BLOCKS);
    const blocks = new Map();
    for (const b of blocksIn) {
      if (!b || typeof b.name !== 'string' || b.name.length > 260) bad();
      blocks.set('b:' + b.name, { name: 'b:' + b.name, base: b.base === undefined ? { x: 0, y: 0 } : xy(b.base), entities: list(b.entities, MAX_OBJECTS).map((e) => modelEntity(e, budget)) });
    }
    const entities = top.map((e) => modelEntity(e, budget));
    // how much there is once every block reference is opened out; a block that holds itself is refused
    const sizes = new Map();
    const size = (ents, depth) => {
      let n = 0;
      for (const e of ents) {
        n += 1;
        if (e.type === 'INSERT') {
          const b = blocks.get(e.block);
          if (!b) continue;
          if (depth > 8) bad();
          if (!sizes.has(e.block)) sizes.set(e.block, size(b.entities, depth + 1));
          n += sizes.get(e.block);
        }
        if (n > MAX_OBJECTS) bad('big');
      }
      return n;
    };
    size(entities, 0);
    // the drawing's units to millimeters: the whole copy goes in as one scaled reference (no units set: millimeters)
    const k = MM[v.units] || 1;
    const root = { name: 'root', base: { x: 0, y: 0 }, entities };
    const model = {
      header: { INSUNITS: 4 }, tables: { layers: [] },
      blocks: [{ name: '*Model_Space', base: { x: 0, y: 0 }, entities: [{ type: 'INSERT', layer: '0', extrusion: { x: 0, y: 0, z: 1 }, block: 'root', insert: { x: 0, y: 0 }, scale: { x: k, y: k }, rotation: 0 }] }, root, ...blocks.values()],
    };
    return { kind: 'drawing', ...clipOfModel(model), time: Number.isFinite(v.time) ? v.time : 0 };
  } catch (err) { return { error: err instanceof Bad && err.message === 'big' ? 'big' : 'bad' }; }
}

export function curvesFromDxfText(text) {
  if (String(text || '').length > MAX_TEXT) return { error: 'big' };
  try {
    const { model } = dxfModelOf(new TextEncoder().encode(text));
    let n = 0;
    for (const b of model.blocks) n += b.entities.length;
    if (n > MAX_OBJECTS) return { error: 'big' };
    return { kind: 'dxf', ...clipOfModel(model), time: 0, text };
  } catch { return { error: 'bad' }; }
}

const unescapeXml = (s) => s.replace(/&#x([0-9a-f]{1,6});/gi, (m, h) => String.fromCodePoint(Math.min(0x10ffff, parseInt(h, 16)))).replace(/&#(\d{1,7});/g, (m, d) => String.fromCodePoint(Math.min(0x10ffff, +d))).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

/** The objects a drawing put inside its SVG picture (a browser that refuses the objects' own type still takes the SVG). */
export function jsonFromSvg(svg) {
  const s = String(svg || '');
  if (!s || s.length > MAX_TEXT) return '';
  const at = s.indexOf(DRAWING_NS);
  if (at < 0) return '';
  const lt = s.lastIndexOf('<', at), head = s.slice(lt, s.indexOf('>', at) + 1);
  const name = /^<((?:[\w-]+:)?clip)\b/.exec(head)?.[1];
  if (!name || /\/\s*>$/.test(head)) return '';
  const a = lt + head.length, b = s.indexOf('</' + name + '>', a);
  return b < 0 ? '' : unescapeXml(s.slice(a, b));
}

/** What the system clipboard holds of a drawing: its copied objects first, then the objects inside its SVG, then DXF text. */
export function readSystem({ custom = '', svg = '', text = '' } = {}) {
  if (custom) return curvesFromDrawingClip(custom);
  const json = jsonFromSvg(svg) || jsonFromSvg(text);
  if (json) return curvesFromDrawingClip(json);
  return isDxfText(text) ? curvesFromDxfText(text) : null;
}

/**
 * Which is newer. mark = what PartCraft noted at its own last copy: { at, wrote (text mark, '' when the system clipboard refused it) }.
 * A drawing's objects carry their time. DXF text carries none: it is newer unless it is the text PartCraft itself wrote, or the
 * own copy never reached the system clipboard (then what is there is older).
 */
export function chooseSystem(sys, own, mark = null) {
  if (!sys || sys.error) return false;
  if (sys.kind === 'dxf' && mark?.wrote && textMark(sys.text) === mark.wrote) return false;
  if (!own) return true;
  if (sys.kind === 'drawing') return sys.time > (Number(mark?.at) || 0);
  return !!mark?.wrote;
}

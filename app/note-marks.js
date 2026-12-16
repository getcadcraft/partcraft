/* SPDX-License-Identifier: Apache-2.0 */
/**
 * note-marks.js — 0.15 MW.700: drawing on the picture kept on a note. The strokes are data on the note (`note.marks`, cleaned by
 * part-notes.js cleanMarks); the picture itself stays clean and the marks are drawn over it when it is shown or handed out.
 *
 *   drawMarks(g, marks)            draw the strokes on a 2D context in picture coordinates (DOM-free: any context-like object)
 *   renderMarked(pic, marks)       → Promise of a JPEG data address with the marks drawn in (pic itself when there are none)
 *   markPad({ el, t, pic, marks, onChange, say }) → { node, marks(), setMarks(list), undoStroke() }   the picture with its tools
 */
import { MARK_COLORS, MARK_KINDS, MARK_WIDTHS, MAX_MARKS, MAX_MARK_POINTS } from './part-notes.js';

export const INK = { red: '#e0201b', yellow: '#ffd400', blue: '#1560d6', black: '#000000' };
const MAX_STROKE_POINTS = 600;

export function drawMarks(g, marks) {
  for (const m of marks || []) {
    const pts = m.points, [ax, ay] = pts[0], [bx, by] = pts[pts.length - 1];
    g.save();
    g.strokeStyle = g.fillStyle = INK[m.color] || INK.red;
    g.lineWidth = m.width; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath();
    if (m.kind === 'box') { g.rect(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay)); g.stroke(); }
    else if (m.kind === 'oval') { g.ellipse((ax + bx) / 2, (ay + by) / 2, Math.abs(bx - ax) / 2, Math.abs(by - ay) / 2, 0, 0, Math.PI * 2); g.stroke(); }
    else if (m.kind === 'arrow') {   // drawn from the first point to the second, the head on the second
      const len = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / len, uy = (by - ay) / len;
      const head = Math.min(len, Math.max(11, m.width * 3.5)), half = head * 0.55, cx = bx - ux * head, cy = by - uy * head;
      g.moveTo(ax, ay); g.lineTo(cx, cy); g.stroke();
      g.beginPath(); g.moveTo(bx, by); g.lineTo(cx - uy * half, cy + ux * half); g.lineTo(cx + uy * half, cy - ux * half); g.closePath(); g.fill();
    } else {
      g.moveTo(ax, ay);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
      g.stroke();
    }
    g.restore();
  }
}

const load = (src) => new Promise((done, fail) => { const i = new Image(); i.onload = () => done(i); i.onerror = () => fail(new Error('The picture on the note cannot be read.')); i.src = src; });

export async function renderMarked(pic, marks) {
  if (!marks?.length) return pic;
  const img = await load(pic);
  const c = document.createElement('canvas');
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  drawMarks(g, marks);
  return c.toDataURL('image/jpeg', 0.85);
}

/** The tool, color and thickness stay as chosen for the next picture (this session). */
const chosen = { kind: 'pen', color: 'red', width: MARK_WIDTHS[0] };

/** `onChange(list)` after every stroke, Undo last stroke and Clear; `say(message)` when the picture can take no more. */
export function markPad({ el, t, pic, marks = [], onChange, say = () => {} }) {
  let list = marks.slice(), draft = null, img = null;
  const canvas = el('canvas', { className: 'pc-mark-canvas', role: 'img', 'aria-label': t('ui.notes.draw.canvas'), 'data-mark-canvas': '' });
  const g = canvas.getContext('2d');
  const paint = () => {
    if (!img) return;
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.drawImage(img, 0, 0);
    drawMarks(g, draft ? [...list, draft] : list);
    canvas.dataset.marks = String(list.length);
  };
  load(pic).then((i) => { img = i; canvas.width = i.naturalWidth; canvas.height = i.naturalHeight; paint(); }, () => {});

  const groups = [];
  const choice = (key, value, props, ...kids) => {
    const b = el('button', { type: 'button', ...props }, ...kids);
    groups.push({ b, key, value });
    b.addEventListener('click', () => { chosen[key] = value; pressed(); });
    return b;
  };
  const pressed = () => { for (const x of groups) x.b.setAttribute('aria-pressed', String(chosen[x.key] === x.value)); };
  const BTN = 'pc-btn btn-line btn-xs-cc pc-btn-sm pc-mark-btn';
  const kinds = MARK_KINDS.map((k) => choice('kind', k, { className: BTN, 'data-mark-tool': k }, t('ui.notes.draw.' + k)));
  const colors = MARK_COLORS.map((c) => choice('color', c, { className: 'pc-mark-swatch', title: t('ui.notes.draw.' + c), 'aria-label': t('ui.notes.draw.' + c), 'data-mark-color': c, style: 'background:' + INK[c] }));
  const widths = MARK_WIDTHS.map((w, i) => choice('width', w, { className: BTN, 'data-mark-width': String(w) }, t(i ? 'ui.notes.draw.thick' : 'ui.notes.draw.thin')));
  const undo = el('button', { type: 'button', className: BTN, 'data-mark-undo': '' }, t('ui.notes.draw.undo'));
  const clear = el('button', { type: 'button', className: BTN, 'data-mark-clear': '' }, t('ui.notes.draw.clear'));
  const able = () => {
    // a button that is about to be disabled would drop the focus out of the box, and Esc with it
    if (!list.length && (document.activeElement === undo || document.activeElement === clear)) node.closest('[data-note-box]')?.focus();
    undo.disabled = clear.disabled = !list.length;
  };
  const change = (next) => { list = next; able(); paint(); onChange?.(list.slice()); };
  const undoStroke = () => { if (list.length) change(list.slice(0, -1)); };
  undo.addEventListener('click', undoStroke);
  clear.addEventListener('click', () => { if (list.length) change([]); });

  // strokes are kept in picture coordinates, so they stay put at any size on screen
  const at = (e) => {
    const r = canvas.getBoundingClientRect();
    const hold = (v, max) => +Math.min(max, Math.max(0, v)).toFixed(1);
    return [hold((e.clientX - r.left) / r.width * canvas.width, canvas.width), hold((e.clientY - r.top) / r.height * canvas.height, canvas.height)];
  };
  const stretch = (e) => {
    let p = at(e);
    if (draft.kind === 'pen') {
      const q = draft.points[draft.points.length - 1];
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 2) return;
      draft.points.push(p);
      if (draft.points.length > MAX_STROKE_POINTS) draft.points = draft.points.filter((_, i, all) => i % 2 === 0 || i === all.length - 1);
      return;
    }
    const a = draft.points[0];
    if (e.shiftKey && draft.kind !== 'arrow') {   // Shift: a true circle or a square
      const s = Math.max(Math.abs(p[0] - a[0]), Math.abs(p[1] - a[1]));
      p = [+(a[0] + (p[0] < a[0] ? -s : s)).toFixed(1), +(a[1] + (p[1] < a[1] ? -s : s)).toFixed(1)];
    }
    draft.points = [a, p];
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || !img || draft) return;
    e.preventDefault();
    if (list.length >= MAX_MARKS) { say(t('ui.notes.draw.full')); return; }
    try { canvas.setPointerCapture(e.pointerId); } catch { /* a pointer that cannot be captured still draws inside the picture */ }
    draft = { kind: chosen.kind, color: chosen.color, width: chosen.width, points: [at(e)], pointer: e.pointerId };
  });
  canvas.addEventListener('pointermove', (e) => { if (draft && e.pointerId === draft.pointer) { stretch(e); paint(); } });
  const end = (e) => {
    if (!draft || e.pointerId !== draft.pointer) return;
    if (e.type === 'pointerup') stretch(e);
    const { pointer, ...stroke } = draft; draft = null;
    const a = stroke.points[0], far = stroke.points.some((p) => Math.hypot(p[0] - a[0], p[1] - a[1]) >= 4);
    if (e.type !== 'pointerup' || !far) { paint(); return; }   // a click without a drag draws nothing
    if (list.reduce((n, m) => n + m.points.length, stroke.points.length) > MAX_MARK_POINTS) { say(t('ui.notes.draw.full')); paint(); return; }
    change([...list, stroke]);
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);

  const bar = (cls, label, ...kids) => el('div', { className: 'pc-mark-group ' + cls, role: 'group', 'aria-label': label }, ...kids);
  const node = el('div', { className: 'pc-mark-pad', 'data-mark-pad': '' },
    el('div', { className: 'pc-mark-tools', role: 'toolbar', 'aria-label': t('ui.notes.draw.tools') },
      bar('is-kinds', t('ui.notes.draw.tools'), ...kinds), bar('is-colors', t('ui.notes.draw.color'), ...colors), bar('is-widths', t('ui.notes.draw.width'), ...widths), bar('is-acts', t('ui.notes.draw.tools'), undo, clear)),
    canvas);
  pressed(); able();
  return { node, marks: () => list.slice(), setMarks: (next) => { list = (next || []).slice(); draft = null; able(); paint(); }, undoStroke };
}

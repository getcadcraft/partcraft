/* SPDX-License-Identifier: Apache-2.0 */
/**
 * print-layers-ui.js — "Checked layer by layer" in Export › Check for 3D printing (0.14 MW.239): the typed limits (kept in
 * this browser), the findings from the bed up with Show, the weakest layer, and "Keep with the part". The cutting and the
 * checks are print-layers.js; drawing-export-ui.js puts the section under the wall check.
 *
 *   layersSection({ el, mesh (welded printer mesh), paintMesh (the view's own triangles in printer axes), bodies, closed,
 *     view, paintable, keep: null | { read(), write(record | null) }, toView, dirView }) → { box, run() }
 */
import { t, locale } from './i18n.js';
import { checkLayers, findingTriangles, cleanLimits, keptFrom, LAYER_RANGES } from './print-layers.js';
import { triMesh, rayNearest } from './print-geom.js';

const KEY = 'partcraft.printLayers';
const load = () => { try { return cleanLimits(JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { return cleanLimits(null); } };

export function layersSection({ el, mesh, paintMesh, bodies = 1, closed, view, paintable, keep,
  toView = (p) => [p[0], p[2], -p[1]], dirView = toView }) {   // 0.16: the part may lie another way on the bed (print-orient.js)
  const limits = load();
  const loc = () => (locale() === 'en-XA' ? 'en' : locale());
  const num = (v, d = 1, min = 0) => v.toLocaleString(loc(), { maximumFractionDigits: d, minimumFractionDigits: min });
  const at = (z) => num(z, 2, 1);
  const out = el('div', {});   // rebuilt on each run; the fields stay put
  const field = (key, label, step) => {
    const [lo, hi] = LAYER_RANGES[key];
    const input = el('input', { type: 'number', className: 'field-cc', min: String(lo), max: String(hi), step: String(step), value: String(limits[key]), style: 'width:6rem', dataset: { layerLimit: key } });
    input.addEventListener('change', () => {
      const v = Number(input.value);
      if (input.value === '' || !(v >= lo && v <= hi)) { input.value = String(limits[key]); return; }
      limits[key] = v;
      try { localStorage.setItem(KEY, JSON.stringify(limits)); } catch { /* this visit keeps it */ }
      run();
    });
    return el('label', { style: 'display:flex;justify-content:space-between;align-items:center;gap:.5rem' }, el('span', {}, label), input);
  };
  const tick = keep ? el('input', { type: 'checkbox', checked: !!keep.read(), dataset: { layerKeep: '' } }) : null;
  let result = null;
  tick?.addEventListener('change', () => { keep.write(tick.checked && result ? keptFrom(result) : null); });
  const box = el('div', { className: 'pc-print-layers', dataset: { printLayers: '' } },
    el('h3', { className: 'pc-h' }, t('mw239.h')),
    closed ? el('div', {},
      field('height', t('mw239.height'), 0.05),
      field('tipRatio', t('mw239.lim.tip'), 0.5),
      field('liftLength', t('mw239.lim.lift_length'), 10),
      field('liftShare', t('mw239.lim.lift_share'), 1),
      field('weakRatio', t('mw239.lim.weak'), 0.05),
      field('bridge', t('mw239.lim.bridge'), 1)) : null,
    out,
    closed && tick ? el('div', {}, el('label', {}, tick, ' ', t('mw239.keep')), el('p', { className: 'pc-muted' }, t('mw239.keep_note'))) : null);

  const sentence = (f) => {
    if (f.kind === 'island') return t('mw239.f.island', { z: at(f.z), w: num(f.w), d: num(f.d) });
    if (f.kind === 'tip') return f.reason === 'outside' ? t('mw239.f.tip_out') : t('mw239.f.tip_tall', { tall: num(f.tall), width: num(f.width) });
    if (f.kind === 'lift') return [t('mw239.f.lift'),
      f.length ? t('mw239.f.lift_long', { length: num(f.length) }) : null,
      f.sharp ? t('mw239.f.lift_sharp', { n: f.sharp }) : null,
      f.share ? t('mw239.f.lift_share', { share: num(f.share) }) : null,
      t('mw239.f.lift_brim')].filter(Boolean).join(' ');
    if (f.kind === 'weak') return t('mw239.f.weak', { z: at(f.z), area: num(f.area), ratio: num(f.ratio, 2) });
    return t('mw239.f.bridge', { z: at(f.z), span: num(f.span) });
  };

  const paint = (tris) => {
    if (!paintable || !view.data || view.data.indices.length !== paintMesh.indices.length) return false;
    const rgb = (name) => { const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim(), m = /^#?([0-9a-f]{6})$/i.exec(v), n = m ? parseInt(m[1], 16) : 0x808080; return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
    const nt = paintMesh.indices.length / 3, col = new Float32Array(nt * 9), c = view.bodyColor, base = [c.r, c.g, c.b], hot = rgb('--layer-red');
    for (let i = 0; i < nt; i++) for (let k = 0; k < 3; k++) col.set(base, i * 9 + k * 3);
    for (const i of tris) for (let k = 0; k < 3; k++) col.set(hot, i * 9 + k * 3);
    view.setFaceColors(col);
    return true;
  };

  /** Where to look from (printer axes): a direction with nothing in the way of the first painted face. Down-facing places are
   *  looked at from below, from the side they are nearest to, low enough to pass beside what lies under them. */
  let T = null;
  const lookFrom = (f, tris) => {
    const under = f.kind === 'island' || f.kind === 'bridge' || f.kind === 'tip' || f.kind === 'lift';
    T ||= triMesh(mesh);
    const side = Math.atan2((f.box[1] + f.box[3]) / 2 - (T.lo[1] + T.hi[1]) / 2, (f.box[0] + f.box[2]) / 2 - (T.lo[0] + T.hi[0]) / 2) || -Math.PI / 4;
    const dir = (turn, up) => [Math.cos(side + turn) * Math.cos(up), Math.sin(side + turn) * Math.cos(up), Math.sin(up)];
    const rises = (under ? [-50, -30, -14] : [18, 35]).map((d) => d * Math.PI / 180);
    const turns = [0.4, -0.4, 0, 1.2, -1.2, 2.2, -2.2, Math.PI];
    const i = tris[0];
    if (i === undefined) return dir(turns[0], rises[0]);
    const P = paintMesh.positions, I = paintMesh.indices, o = [0, 1, 2].map((k) => (P[I[i * 3] * 3 + k] + P[I[i * 3 + 1] * 3 + k] + P[I[i * 3 + 2] * 3 + k]) / 3);
    const far = 3 * Math.hypot(...T.size) + 1;
    for (const up of rises) for (const turn of turns) {
      const d = dir(turn, up);
      if (rayNearest(T, o[0], o[1], o[2], d[0], d[1], d[2], 1e-3, far, -1, null) < 0) return d;
    }
    return dir(turns[0], rises[0]);
  };

  const show = (f) => {
    const tris = findingTriangles(f, paintMesh, result), painted = paint(tris);
    const V = view, c = V.controls, cam = V.camera;
    const z = f.kind === 'tip' ? result.z0 + f.tall / 2 : result.z0 + f.z;
    const p = toView([(f.box[0] + f.box[2]) / 2, (f.box[1] + f.box[3]) / 2, z]);   // printer mm (Z up) → the view (Y up)
    const ext = Math.max(f.box[2] - f.box[0], f.box[3] - f.box[1], f.kind === 'tip' ? f.tall : 0, 20) * 1.8;
    const d = lookFrom(f, tris), r = cam.position.distanceTo(c.target);
    c.target.set(p[0], p[1], p[2]); const dv = dirView(d);
    cam.position.set(p[0] + dv[0] * r, p[1] + dv[1] * r, p[2] + dv[2] * r);
    cam.zoom = Math.max(0.01, Math.min((V.viewHalf || ext) / ext, 1000)); cam.updateProjectionMatrix(); c.update();
    const dlg = box.closest('dialog');
    if (dlg) {
      dlg.style.margin = 'auto 1rem auto auto';   // out of the way, and the place moved to the middle of what stays uncovered
      const at = V.canvas.getBoundingClientRect(), left = dlg.getBoundingClientRect().left;
      if (left > at.left + 150 && left < at.right && at.width) {
        const shift = (at.left + at.width / 2 - (at.left + left) / 2) * (cam.right - cam.left) / cam.zoom / at.width;
        const right = c.target.clone().set(1, 0, 0).applyQuaternion(cam.quaternion).multiplyScalar(shift);
        c.target.add(right); cam.position.add(right); c.update();
      }
    }
    V.render();
    box.dataset.shown = f.kind; box.dataset.painted = painted ? String(tris.length) : '0';
  };

  function run() {
    if (!closed) { out.replaceChildren(el('p', { className: 'pc-muted', dataset: { layersState: 'open' } }, t('mw239.open'))); return; }
    result = checkLayers(mesh, limits, { overlap: bodies > 1 });
    const items = result.findings.map((f) => {
      const b = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { layerShow: f.kind } }, t('mw239.show'));
      b.addEventListener('click', () => show(f));
      return el('li', { dataset: { layerFinding: f.kind, layerZ: String(Number(f.z.toFixed(3))) } }, sentence(f), ' ', b);
    });
    const w = result.weakest;
    out.replaceChildren(...[
      result.coarsened ? el('p', { dataset: { layersCoarse: '' } }, t('mw239.coarse', { h: num(result.height, 2), asked: num(result.asked, 2) })) : null,
      el('p', { dataset: { layersResult: String(items.length), layersCount: String(result.count) } },
        items.length ? t('mw239.found', { n: items.length }) : t('mw239.none', { h: num(result.height, 2) })),
      items.length ? el('ul', { dataset: { layersList: '' } }, ...items) : null,
      w && !result.findings.some((f) => f.kind === 'weak') ? el('p', { className: 'pc-muted', dataset: { layersWeakest: String(Number(w.z.toFixed(3))) } },
        w.ratio > 0.999 ? t('mw239.even') : t('mw239.weakest', { z: at(w.z), area: num(w.area), ratio: num(w.ratio, 2) })) : null,
      !paintable && items.length ? el('p', { className: 'pc-muted' }, t('mw239.asm_show')) : null,
    ].filter(Boolean));
    if (tick?.checked) keep.write(keptFrom(result));
  }
  return { box, run };
}

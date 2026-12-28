/* SPDX-License-Identifier: Apache-2.0 */
/**
 * part-place-ui.js — 0.16 MW.1810: the Place section of a link (part-place.js): move and turn, a point and a plane of this part
 * to put it on, Flip, Reset, and a small view of the part with the linked things where they would go.
 *
 *   placeSection({ el, part, at, built, place, trial, buildPart }) → { node, value(), dispose() }
 *     part: the open part; at: history position of the link (what is at or after it cannot be picked); built: its build;
 *     place: the place now; trial(place) → a part with the link at that place; value() → place | null
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { safe3d } from './safe3d.js';
import { faceRefOf } from './part-place-tool.js';
import * as PL from './part-place.js';
import { wordsOfFace } from './directface-mesh.js';
import { pointXY } from './sketch.js';
import * as V from './vec.js';
import { t } from './i18n.js';

const num = (v) => +(+v).toFixed(4);
const at3 = (p) => p.map(num).join(', ');

/** The points of the part that can carry a link: reference points, then corners of its own bodies. */
export function pointChoices(part, built, at) {
  const linked = new Set(part.features.filter((f) => f.lk || f.lref).map((f) => f.id));
  const out = [];
  part.features.forEach((f, i) => {
    if (f.type !== 'point') return;
    const g = built?.refGeom?.get(f.id);
    out.push({ label: f.name + (g?.p ? ' (' + at3(g.p) + ')' : ''), ref: { kind: 'ref', feature: f.id }, later: i >= at });
  });
  const seen = new Set();
  for (const e of built?.edges || []) {
    if (e.type !== 'line' || e.linkedOpen) continue;
    const steps = e.faces.flatMap((n) => n.match(/f\d+/g) || []);
    if (steps.some((id) => linked.has(id) || part.features.findIndex((f) => f.id === id) >= at)) continue;
    for (const p of [e.a, e.b]) {
      const key = p.map((v) => v.toFixed(3)).join();
      if (seen.has(key) || seen.size >= 200) continue;
      seen.add(key);
      out.push({ label: t('mw1810.corner', { at: at3(p) }), ref: { kind: 'vertex', edge: { faces: [...e.faces], at: [...e.at] }, p: [...p] } });
    }
  }
  return out;
}

/** The planes: the three base planes, reference planes, and the flat faces of the part's own bodies. */
export function planeChoices(part, built, at) {
  const out = ['top', 'front', 'right'].map((name) => ({ label: t('model.plane.' + name), ref: { kind: 'base', name } }));
  part.features.forEach((f, i) => { if (f.type === 'plane') out.push({ label: f.name, ref: { kind: 'ref', feature: f.id }, later: i >= at }); });
  const faces = built?.faces || [];
  const linked = new Set(part.features.filter((f) => f.lk || f.lref).map((f) => f.id));
  faces.forEach((face, i) => {
    if (face.type !== 'plane' || out.length >= 300) return;
    const id = String(face.name).split('.')[0], step = part.features.findIndex((f) => f.id === id);
    if (step < 0 || linked.has(id)) return;
    const ref = faceRefOf(built, i);
    if (!ref) return;
    out.push({ label: wordsOfFace(part, face.name) + (face.at ? ' (' + at3(face.at) + ')' : ''), ref, later: step >= at });
  });
  return out;
}

export function placeSection({ el, part, at, built, place, trial, buildPart }) {
  const start = place || { move: [0, 0, 0], turn: [0, 0, 0] };
  const points = pointChoices(part, built, at), planes = planeChoices(part, built, at);
  const boxes = {};
  const field = (group, i, v) => {
    const key = group + i, input = el('input', { type: 'number', step: 'any', value: String(num(v)), className: 'pc-input', dataset: { linkPlace: key } });
    boxes[key] = input;
    input.oninput = () => changed();
    return el('label', { className: 'pc-place-field' }, t('mw1810.' + group, { axis: 'XYZ'[i] }), ' ', input);
  };
  const picker = (name, list, ref) => {
    const sel = el('select', { dataset: { linkPlaceRef: name } }, el('option', { value: '' }, t('mw1810.none')));
    const same = ref ? list.findIndex((x) => JSON.stringify(x.ref) === JSON.stringify(ref)) : -1;
    const all = ref && same < 0 ? [...list, { label: t('mw1810.kept_ref'), ref }] : list;
    all.forEach((x, i) => { const o = el('option', { value: String(i) }, x.later ? t('mw1810.later', { name: x.label }) : x.label); o.disabled = !!x.later; sel.append(o); });
    if (ref) sel.value = String(same >= 0 ? same : all.length - 1);
    sel.onchange = () => changed();
    return { sel, get: () => (sel.value === '' ? null : all[+sel.value].ref) };
  };
  const point = picker('point', points, start.onto?.point), plane = picker('plane', planes, start.onto?.plane);
  const flip = el('input', { type: 'checkbox', dataset: { linkPlaceFlip: '' } });
  flip.checked = !!start.onto?.flip;
  flip.onchange = () => changed();
  const note = el('p', { className: 'pc-note', role: 'status', dataset: { linkPlaceNote: '' } });
  const reset = el('button', { type: 'button', className: 'pc-btn btn-line btn-xs-cc', dataset: { linkPlaceReset: '' } }, t('mw1810.reset'));

  const value = () => {
    const read = (g) => [0, 1, 2].map((i) => { const v = Number(boxes[g + i].value); return Number.isFinite(v) ? v : 0; });
    const move = read('move'), turn = read('turn'), p = point.get(), q = plane.get();
    const onto = p || q ? { ...(p ? { point: p } : {}), ...(q ? { plane: q } : {}), ...(flip.checked ? { flip: true } : {}) } : null;
    return onto || move.some(Boolean) || turn.some(Boolean) ? { move, turn, ...(onto ? { onto } : {}) } : null;
  };
  reset.onclick = () => {
    for (const i of Object.values(boxes)) i.value = '0';
    point.sel.value = ''; plane.sel.value = ''; flip.checked = false;
    changed();
  };

  const view = makeView(el);
  let timer = 0, seq = 0, dead = false, busy = false, again = false;
  async function show() {
    if (busy) { again = true; return; }
    busy = true;
    const mine = ++seq;
    try {
      const made = trial(value());
      const regen = made && await buildPart(made);
      if (dead || mine !== seq) return;
      if (regen) view.show(made, regen);
      const lost = regen && [...regen.results.values()].find((r) => r.status === 'error');
      note.textContent = lost?.message || (regen && regen.placed?.some(([, g]) => g.lost) ? t('mw1810.lost') : '');
    } catch (e) { note.textContent = String(e?.message || e); } finally {
      busy = false;
      if (again && !dead) { again = false; show(); }
    }
  }
  function changed() { clearTimeout(timer); timer = setTimeout(show, 150); }

  const node = el('fieldset', { className: 'pc-place', dataset: { linkPlaceSection: '' } },
    el('legend', {}, t('mw1810.place')),
    el('p', { className: 'pc-note' }, t('mw1810.hint')),
    el('div', { className: 'pc-actions' }, ...start.move.map((v, i) => field('move', i, v))),
    el('div', { className: 'pc-actions' }, ...start.turn.map((v, i) => field('turn', i, v))),
    el('label', { className: 'pc-place-field' }, t('mw1810.on_point'), ' ', point.sel),
    el('label', { className: 'pc-place-field' }, t('mw1810.on_plane'), ' ', plane.sel),
    el('label', { className: 'pc-check' }, flip, ' ' + t('mw1810.flip')),
    el('div', { className: 'pc-actions' }, reset), view.node, note);
  for (const l of node.querySelectorAll('.pc-place-field')) { l.style.display = 'inline-flex'; l.style.alignItems = 'center'; l.style.gap = '.35rem'; l.style.margin = '0 .6rem .35rem 0'; }
  for (const i of Object.values(boxes)) i.style.width = '6rem';
  for (const s of [point.sel, plane.sel]) s.style.maxWidth = '20rem';
  setTimeout(show, 0);
  return { node, value, dispose() { dead = true; clearTimeout(timer); view.dispose(); } };
}

/** The part with its linked things, drawn: linked ones orange; linked sketches as lines, planes and points as marks. */
function makeView(el) {
  const canvas = el('canvas', { dataset: { linkPlaceView: '' }, 'aria-label': t('mw1810.view_label') });
  canvas.style.cssText = 'display:block;width:100%;height:16rem;touch-action:none';
  let renderer = null, scene = null, camera = null, controls = null, group = null, fitted = false;
  const draw = () => { if (renderer) renderer.render(scene, camera); };
  const clear = () => { group?.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); if (group) scene.remove(group); group = null; };
  function setup() {
    try { renderer = safe3d.renderer({ canvas, antialias: true, alpha: true }, (p) => new THREE.WebGLRenderer(p)); } catch { canvas.replaceWith(el('p', { className: 'pc-note' }, t('mw1508.no_view'))); return false; }
    scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(35, 1.6, 0.1, 1e6);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x556070, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 0.9); sun.position.set(2, 3, 1.5); scene.add(sun);
    controls = new OrbitControls(camera, canvas); controls.addEventListener('change', draw);
    return true;
  }
  function show(part, regen) {
    if (!renderer && !setup()) return;
    clear();
    group = new THREE.Group();
    const linked = new Set(part.features.filter((f) => f.lk || f.lref || f.linked).map((f) => f.id));
    const m = regen.mesh;
    if (m?.indices?.length) {
      const n = m.indices.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
      const mine = new THREE.Color(0xa9b4bf), theirs = new THREE.Color(0xe5601f);
      for (let i = 0; i < n; i++) {
        const t3 = (i / 3) | 0, fid = m.featIds && m.triFeature ? m.featIds[m.triFeature[t3]] : null;
        const body = regen.faceBody?.[m.triFace?.[t3]];
        const c = linked.has(fid) || linked.has(String(body || '').split(':')[0]) ? theirs : mine;
        for (let k = 0; k < 3; k++) pos[i * 3 + k] = m.positions[m.indices[i] * 3 + k];
        col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.computeVertexNormals();
      group.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
    }
    const line = (pts, color = 0xe5601f) => group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(...p))), new THREE.LineBasicMaterial({ color })));
    for (const f of part.features) {
      if (!f.linked) continue;
      const frame = regen.frames?.get(f.id), g = regen.refGeom?.get(f.id);
      if (f.type === 'sketch' && frame) for (const e of f.sketch.entities) {
        const P = (id) => pointXY(f.sketch, id), W = (p) => V.toWorld(frame, p[0], p[1]);
        if (e.type === 'line') { const a = P(e.p1), b = P(e.p2); if (a && b) line([W(a), W(b)]); }
        else if (e.type === 'circle' || e.type === 'arc') {
          const c = P(e.c); if (!c) continue;
          const a = e.type === 'arc' ? P(e.p1) : null, b = e.type === 'arc' ? P(e.p2) : null;
          const r = e.type === 'circle' ? e.r : a ? Math.hypot(a[0] - c[0], a[1] - c[1]) : 0;
          const a0 = a ? Math.atan2(a[1] - c[1], a[0] - c[0]) : 0;
          let sweep = b ? Math.atan2(b[1] - c[1], b[0] - c[0]) - a0 : 2 * Math.PI;
          if (b && sweep <= 0) sweep += 2 * Math.PI;
          line(Array.from({ length: 49 }, (_, i) => W([c[0] + r * Math.cos(a0 + sweep * i / 48), c[1] + r * Math.sin(a0 + sweep * i / 48)])));
        }
      }
      if (f.type === 'plane' && g?.frame) { const { o, x, y } = g.frame, at = g.center || o, s = 15, q = (i, j) => V.add(at, V.add(V.mul(x, i * s), V.mul(y, j * s))); line([q(-1, -1), q(1, -1), q(1, 1), q(-1, 1), q(-1, -1)], 0x2f7fe0); }
      if (f.type === 'point' && g?.p) for (const d of [[3, 0, 0], [0, 3, 0], [0, 0, 3]]) line([V.sub(g.p, d), V.add(g.p, d)], 0x2f7fe0);
    }
    scene.add(group);
    const box = new THREE.Box3().setFromObject(group);
    if (!box.isEmpty()) canvas.dataset.box = [...box.min.toArray(), ...box.max.toArray()].map((v) => v.toFixed(2)).join(' ');
    const w = canvas.clientWidth || 480, h = canvas.clientHeight || 256;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    if (!fitted && !box.isEmpty()) {
      fitted = true;
      const c = box.getCenter(new THREE.Vector3()), r = Math.max(1, box.getSize(new THREE.Vector3()).length() / 2), d = 1.15 * r / Math.sin((camera.fov / 2) * Math.PI / 180);
      camera.position.copy(c).add(new THREE.Vector3(0.55, 0.75, 0.65).normalize().multiplyScalar(d));
      camera.near = d / 1000; camera.far = d * 100;
      controls.target.copy(c); controls.update();
    }
    camera.updateProjectionMatrix();
    draw();
  }
  return { node: canvas, show, dispose() { if (!renderer) return; clear(); controls?.dispose(); renderer.dispose(); renderer.forceContextLoss(); renderer = null; } };
}

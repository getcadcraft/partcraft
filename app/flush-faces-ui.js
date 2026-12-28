/* SPDX-License-Identifier: Apache-2.0 */
/**
 * flush-faces-ui.js — Settings › PartCraft › Faces that lie on each other: the calm depth order on the part, and with Hatch
 * the hatch over the area the picked bodies share with another body, with a line in the status row.
 *   mountFlushFaces({ view, t, status, statusText, state() → { mode, regen, picked: [body ids], active } }) → { apply(), sync() }
 */
import * as THREE from 'three';
import { depthSteps, meshBodies, sharedAreas, planeAxes } from './flush-faces.js';

const ID = 'flushHatch';

export function mountFlushFaces({ view, t, status, statusText, state }) {
  let key = '', timer = 0, said = '', texture = null, last = null;
  const cache = new WeakMap();   // mesh → { bodies }

  function apply() {
    const s = state(), m = s.regen?.mesh;
    const on = s.mode !== 'flicker' && !!m && view.data === m;
    view.setBodyDepth?.(on ? depthSteps(m, s.regen.faceBody, s.regen.bodies) : null);
  }

  /** A diagonal line across a small square, repeated: the hatch. */
  function hatchTexture() {
    if (texture) return texture;
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    g.strokeStyle = '#fff'; g.lineWidth = 12;
    for (const x of [-64, 0, 64]) { g.beginPath(); g.moveTo(x - 8, 72); g.lineTo(x + 72, -8); g.stroke(); }
    texture = new THREE.CanvasTexture(c);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 4;
    return texture;
  }

  function overlay(areas) {
    const period = Math.max(2, (view.size || 100) / 30);   // mm between the lines
    const pos = [], uv = [];
    for (const a of areas) {
      const [u, v] = planeAxes(a.normal);
      for (const tri of a.tris) for (const p of tri) {
        pos.push(...p);
        uv.push((p[0] * u[0] + p[1] * u[1] + p[2] * u[2]) / period, (p[0] * v[0] + p[1] * v[1] + p[2] * v[2]) / period);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: view.token('--warn', '#f08c00'), map: hatchTexture(), alphaTest: 0.5, transparent: true, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    mesh.renderOrder = 11;
    mesh.raycast = () => {};
    mesh.userData.flushHatch = pos.length / 9;
    view.clipSection(mesh);
    return mesh;
  }

  function clear() {
    clearTimeout(timer);
    if (view.overlays.has(ID)) view.setOverlay(ID, null);
    if (said && statusText() === said) status('');
    said = ''; last = null;
  }

  function look(s) {
    const mesh = s.regen.mesh;
    let bodies = cache.get(mesh);
    if (!bodies) cache.set(mesh, (bodies = meshBodies(mesh, s.regen.faceBody, (s.regen.bodies || []).map((b) => b.id))));
    const gone = view._hidden?.faces;
    if (gone?.size) bodies = bodies.map((b) => ({ id: b.id, faces: b.faces.filter((f) => !gone.has(f.face)) }));
    const r = sharedAreas(bodies, { only: s.picked });
    last = { faces: r.areas.length, skipped: r.skipped, area: r.areas.reduce((n, a) => n + a.area, 0) };
    if (r.areas.length) view.setOverlay(ID, overlay(r.areas));
    const words = [];
    if (r.areas.length) words.push(r.areas.length === 1 ? t('flush.one') : t('flush.many', { n: r.areas.length }));
    if (r.skipped) words.push(t('flush.skipped', { n: r.skipped }));
    if (words.length) status((said = words.join(' ')), true);
  }

  const ids = new WeakMap();
  let serial = 0;
  const idOf = (o) => { if (!o) return 0; let n = ids.get(o); if (!n) ids.set(o, (n = ++serial)); return n; };

  /** Called whenever the selection, the part or the setting may have changed: cheap when nothing did. */
  function sync() {
    const s = state(), m = s.regen?.mesh;
    const on = s.mode === 'hatch' && s.active && !!m && view.data === m && !!s.regen.faceBody && s.picked.length > 0;
    const next = on ? [idOf(m), s.picked.join(','), [...(view._hidden?.faces || [])].join(',')].join('|') : '';
    if (next === key && (!next || !last || !last.faces || view.overlays.has(ID))) return;
    key = next;
    clear();
    if (on) timer = setTimeout(() => look(state()), 120);   // after the selection has settled, never in the draw loop
  }

  return { apply, sync, get last() { return last; } };
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * step-preview.js — point at a step in the history and see the part as that step left it (0.14 MW.257).
 *
 *   const p = mountStepPreview({ ST, settings, inWorker })    // partcraft.js, once
 *   p.point(id)   the pointer is on a step's row: after WAIT_MS the shape is drawn
 *   p.hide()      the pointer left, a click or key, a rebuild, or the history was redrawn
 *
 * The shape is drawn over the model, green and see-through. It is a build of a COPY of the part up to that step with the mesh
 * kernel, starting from the states the kernel keeps for rollback and undo and keeping none of its own, so the part, the rollback
 * bar and the undo list are not touched. A build that takes longer than BUILD_MS shows nothing. One preview at a time; its
 * geometry is freed when it goes.
 *
 *   p.look(id, ms)   0.14 MW.324: the history slider: the same drawing, built at once with a longer limit, and kept until p.hide(true)
 *                    (a plain hide(), the pointer leaving a row or a redraw of the list, leaves it); resolves true when it is drawn
 *   p.build(id, ms)  the build of a copy up to a step → the answer (positions / indices / status) or null; used by Export this step
 *   p.onEnd          called when a held look ends
 */
import * as THREE from 'three';
import * as P from './part.js';
import { regenerate } from './kernel.js';
import { prepare as prepareAddonFeatures } from './addon-features.js';
import { previewAnswer } from './step-preview-data.js';

export const WAIT_MS = 400, BUILD_MS = 300;
const KEY = 'history-preview';

export function mountStepPreview({ ST, settings, inWorker }) {
  let timer = 0, ticket = 0, shown = null, held = false;
  const api = { onEnd: null };

  function hide(force) {
    if (held && !force) return;
    if (held) { held = false; api.onEnd?.(); }
    ticket++;
    clearTimeout(timer); timer = 0;
    if (shown) { shown = null; ST.view.setOverlay(KEY, null); }
  }

  function point(id) {
    if (held) return;   // the slider is on a step
    hide();
    if (!settings.stepPreview || ST.mode !== 'model' || !ST.M) return;
    const mine = ticket;
    timer = setTimeout(() => { timer = 0; build(id, mine).catch((e) => console.warn('history preview failed', e)); }, WAIT_MS);   // i18n-ignore: a developer's console line
  }

  async function buildAt(id, ms) {
    const at = P.indexOf(ST.part, id);
    if (at < 0 || ST.inflight || ST.mode !== 'model') return null;
    const upTo = at + 1;
    if (inWorker() && ST.meshWorker) {
      return ST.meshWorker.call('meshPreview', { part: ST.part, upTo, ms, manifoldUrl: import.meta.resolve('manifold-3d') });
    }
    const copy = structuredClone(ST.part);   // a build solves sketches in place: never the open part
    prepareAddonFeatures(copy, { upTo });
    return previewAnswer(regenerate(copy, ST.M, { upTo, checkpoints: 'read', deadline: ms ? performance.now() + ms : undefined }));
  }

  async function build(id, mine) {
    const r = await buildAt(id, BUILD_MS);
    if (!r) return;
    if (mine !== ticket || r.late || !r.mesh) return;
    // a step the part itself builds but this build could not (a feature only an exact kernel makes): no preview rather than a wrong one
    const real = ST.regen?.results;
    if (r.status.some(([f, s]) => s !== 'ok' && s !== 'rolled' && real?.get(f)?.status === 'ok')) return;
    draw(id, r);
  }

  function draw(id, r) {
    const { positions, indices } = r.mesh;
    const green = new THREE.Color(ST.view.token('--layer-green', '#2e9e5b'));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setIndex(new THREE.BufferAttribute(indices, 1));
    // no depth test: the shape is seen through the model in front of it
    const solid = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: green, transparent: true, opacity: 0.3, depthTest: false, depthWrite: false }));
    solid.renderOrder = 20;
    const lines = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), new THREE.LineBasicMaterial({ color: green, transparent: true, depthTest: false, depthWrite: false }));
    lines.renderOrder = 21;
    const group = new THREE.Group();
    group.add(solid, lines);
    group.userData = { step: id, volume: r.volume, triangles: indices.length / 3 };
    ST.view.clipSection(solid); ST.view.clipSection(lines);
    shown = group;
    ST.view.setOverlay(KEY, group);
  }

  const LOOK_MS = 4000;
  /** The slider is on step `id`: draw it now and hold it. Newer calls win; an older answer is dropped. */
  async function look(id, ms = LOOK_MS) {
    if (!held) { hide(); held = true; }
    const mine = ++ticket;
    const r = await buildAt(id, ms).catch((e) => { console.warn('history look failed', e); return null; });   // i18n-ignore: a developer's console line
    if (mine !== ticket || !held) return false;
    if (!r || r.late || !r.mesh) { if (shown) { shown = null; ST.view.setOverlay(KEY, null); } return false; }
    const real = ST.regen?.results;
    if (r.status.some(([f, s]) => s !== 'ok' && s !== 'rolled' && real?.get(f)?.status === 'ok')) { if (shown) { shown = null; ST.view.setOverlay(KEY, null); } return false; }
    draw(id, r);
    return true;
  }

  // any click or key ends it (a command is starting); the slider and its menu (data-step-look) are the exception, Esc ends a held look
  for (const type of ['pointerdown', 'keydown', 'dragstart']) {
    document.addEventListener(type, (e) => {
      if (held) {
        if (type === 'keydown') { if (e.key === 'Escape') hide(true); return; }   // typing elsewhere does not end it; a click does
        if (e.target?.closest?.('[data-step-look]')) return;
        hide(true); return;
      }
      hide();
    }, true);
  }
  return Object.assign(api, { point, hide, look, build: buildAt, get held() { return held; } });
}

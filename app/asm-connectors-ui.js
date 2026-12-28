/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-connectors-ui.js — connectors in an assembly (0.14 MW.370): while a joint is being made, every placed part's connectors are
 * drawn as marks (hidden ones are not), a mark names itself on hover, and a click on one takes it as an end of the joint.
 */
import { connectorIn, connectorFrame } from './asm-connectors.js';
import { markLines } from './connectors-ui.js';
import * as O from './asm-origin.js';   // MW.1274: a joint on a corner, an edge middle, a circle's center
import { mateFrame } from './assembly.js';
import * as V from './vec.js';
import { THREE } from './view3d.js';
import { t } from './i18n.js';

const REACH = 11;   // px from a mark's point that still counts as on it
const RING_RIM_REACH = 3;   // MW.1756

export function createAsmConnectors({ ST, el }) {
  const group = new THREE.Group();
  let added = false, shown = [], drawn = '', tag = null, hovered = null;

  // ---------------------------------------------------------------- MW.1274: the origin a click would take
  const screenOf = (matrix) => {
    const r = ST.view.canvas.getBoundingClientRect(), v = new THREE.Vector3();
    return (p) => {
      v.set(...V.applyMat(matrix, p)).project(ST.view.camera);
      return v.z < -1 || v.z > 1 ? null : [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height];
    };
  };
  /** The corner, edge middle or circle center under the pointer on the face hit → { end, kind }, or null (a plain face click). */
  function originAt(h, x, y) {
    if (!wanted() || !h || h.kind !== 'face' || !h.inst || h.face === undefined) return null;
    const inst = ST.asm.instances.find((i) => i.id === h.inst), build = inst && ST.asmBuilds.get(inst.part);
    const o = ST.view.instances.find((i) => i.id === h.inst);
    if (!build || !o || !(build.exact || build.named)) return null;
    // MW.1756: over a ring face its center is offered anywhere on it; a rim center only very close to the rim (a groove is narrow)
    const ring = O.ringCandidate(build, h.face);
    const c = O.snapOrigin(O.originCandidates(build, h.face), screenOf(o.matrix), x, y, ring ? RING_RIM_REACH : undefined) || ring;
    return c ? { end: O.originEnd(inst.id, c), kind: c.kind } : null;
  }
  /** → the mark of an end that sits on an origin: its frame where the part is drawn, or null. */
  function originMark(end) {
    if (!end?.origin) return null;
    const inst = ST.asm.instances.find((i) => i.id === end.inst), o = ST.view.instances.find((i) => i.id === end.inst);
    if (!inst || !o || !ST.asmBuilds.get(inst.part)) return null;
    let m;
    try { m = mateFrame(end, ST.asmBuilds.get(inst.part), ST.asm.parts[inst.part].part); } catch { return null; }
    const at = (k) => [m[k * 4], m[k * 4 + 1], m[k * 4 + 2]];
    const M = o.matrix;
    return { o: V.applyMat(M, at(3)), x: V.applyDir(M, at(0)), y: V.applyDir(M, at(1)), z: V.applyDir(M, at(2)) };
  }
  /** The view's hover while a joint is being made: show where the joint would sit. */
  function hover(h, e) {
    const got = e ? originAt(h, e.clientX, e.clientY) : null;
    const connector = e && under(e.clientX, e.clientY);
    const next = got && !connector ? got : null;
    if (JSON.stringify(next) === JSON.stringify(hovered)) return;
    hovered = next;
    sync();
  }

  const wanted = () => ST.mode === 'assembly' && !!ST.asm && !!ST.jointPick && !ST.jointPick.repick;

  /** → the marks to show: every connector of every drawn instance that a joint may end on, where that instance is drawn. */
  function marks() {
    const out = [];
    if (!wanted()) return out;
    const byId = new Map(ST.asm.instances.map((i) => [i.id, i]));
    for (const o of ST.view.instances) {
      const inst = byId.get(o.id);
      if (!inst || inst.pat || inst.mir || inst.hs) continue;   // a placed copy takes no joint of its own
      const part = ST.asm.parts[inst.part].part;
      for (const c of part.connectors || []) {
        if (c.hidden) continue;
        const f = connectorFrame(c, ST.asmBuilds.get(inst.part)), m = o.matrix;
        out.push({ inst: inst.id, id: c.id, name: c.name, part: inst.name, lost: c.lost === true, f: { o: V.applyMat(m, f.o), x: V.applyDir(m, f.x), y: V.applyDir(m, f.y), z: V.applyDir(m, f.z) } });
      }
    }
    return out;
  }

  /** Draw what is wanted now (nothing when no joint is being made). Cheap when nothing changed. */
  function sync() {
    if (!ST.view || (!added && !wanted())) return;
    if (!wanted()) hovered = null;
    if (!added) { added = true; ST.view.scene.add(group); wire(); }
    shown = marks();
    const size = ST.view.size * 0.07, a = ST.jointPick?.a;
    const chosen = (s) => !!a?.con && a.inst === s.inst && a.con === s.id;
    const origins = wanted() ? [originMark(a), originMark(hovered?.end)].filter(Boolean) : [];   // MW.1274
    const stage = ST.view.canvas.parentElement;
    if (hovered) stage.dataset.jointOrigin = hovered.kind; else delete stage.dataset.jointOrigin;
    const key = JSON.stringify([origins, shown.map((s) => [s.inst, s.id, s.f.o, s.f.x, s.f.z, s.lost, chosen(s)]), size]);
    if (!shown.length && tag) tag.hidden = true;
    if (key === drawn) return;
    drawn = key;
    for (const o of [...group.children]) { o.geometry.dispose(); o.material.dispose(); o.removeFromParent(); }
    for (const f of origins) group.add(...markLines(THREE, f, size * 1.2));
    for (const s of shown) group.add(...markLines(THREE, s.f, size * (chosen(s) ? 1.35 : 1), s.lost ? 0.45 : 1));
    ST.view.render();
  }

  /** The mark under the pointer (the nearest on screen, then the one nearest the eye), or null. */
  function under(x, y) {
    if (!wanted() || !shown.length) return null;
    const r = ST.view.canvas.getBoundingClientRect(), v = new THREE.Vector3();
    let best = null;
    for (const s of shown) {
      v.set(...s.f.o).project(ST.view.camera);
      if (v.z < -1 || v.z > 1) continue;
      const d = Math.round(Math.hypot(r.left + (v.x + 1) / 2 * r.width - x, r.top + (1 - v.y) / 2 * r.height - y));
      if (d <= REACH && (!best || d < best.d || (d === best.d && v.z < best.z))) best = { d, z: v.z, s };
    }
    return best ? best.s : null;
  }

  function wire() {
    const canvas = ST.view.canvas, stage = canvas.parentElement;
    tag = el('div', { className: 'pc-conn-tag', hidden: true, dataset: { asmConnectorTag: '' }, style: 'position:absolute;pointer-events:none;z-index:5;padding:.1rem .4rem;font-size:.75rem;background:var(--sheet);border:1px solid var(--ink);color:var(--ink);white-space:nowrap' });
    stage.append(tag);
    canvas.addEventListener('pointermove', (e) => {
      const s = e.buttons ? null : under(e.clientX, e.clientY);
      tag.hidden = !s;
      if (!s) return;
      const r = stage.getBoundingClientRect();
      tag.textContent = t('connectors.joint.tag', { connector: s.name, part: s.part });
      tag.style.left = e.clientX - r.left + 14 + 'px';
      tag.style.top = e.clientY - r.top + 10 + 'px';
    });
    canvas.addEventListener('pointerleave', () => { tag.hidden = true; });
  }

  return { sync, under, hover, originAt, get shown() { return shown; } };
}

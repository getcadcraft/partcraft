/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — every word a person reads comes from the add-on (api.t) or the app's language file. */
/**
 * asm-addon-view.js — the moving side of add-on api.assembly (API 1.8, 0.14 MW.433): joints, motion studies, placements in a pose, showing a pose,
 * a notice when parts move, and lines drawn over the assembly (shown only: not saved, no undo step). DOM-free: partcraft.js passes the window in.
 *
 * ctx = { ST (asm, asmBuilds, asmPlace, asmDoc, mode), A (assembly.js), show() (draws ST.asmPlace), overlay(key, bodies | null) }
 * → { token, joints, studies, posesAt, pose, unpose, onChange, draw, moved() (the app calls it after each draw) }
 */
export function assemblyMotionView({ ST, A, show, overlay }) {
  const listeners = new Set(), drawn = new Set();
  let posed = false, soon = false;
  const doc = () => ST.asm || null;
  const joint = (id) => doc()?.joints.find((j) => j.id === id) || null;
  const places = (world) => doc().instances.map((i) => ({ id: i.id, world: world.get(i.id) ? [...world.get(i.id)] : null })).filter((p) => p.world);
  /** The assembly placed with one joint value held, the joint's own value put back afterwards. */
  const placeWith = (j, key, v, start) => {
    const keep = j[key];
    j[key] = v;
    try { return A.placeAll(doc(), ST.asmBuilds, { hold: new Set([j.id + '.' + key]), start }); } finally { j[key] = keep; }
  };
  const need = (jointId, key) => {
    const j = joint(jointId);
    if (!j || !A.dofOf(j).includes(key)) throw new Error('assembly: no moving joint ' + jointId + ' ' + key);
    return j;
  };
  return {
    /** Changes when another assembly is opened, started or closed. */
    token: () => (doc() ? String(ST.asmDoc || 0) : ''),
    /** The ids of every placed part, built or not. */
    ids: () => (doc()?.instances || []).map((i) => i.id),
    /** The joints that move → [{ id, name, type, values: [{ key, unit, value, min, max }] }]. */
    joints: () => (doc()?.joints || []).filter((j) => A.dofOf(j).length).map((j) => ({
      id: j.id, name: j.name || j.id, type: j.type,
      values: A.dofOf(j).map((key) => { const L = A.limitOf(j, key); return { key, unit: A.VALUE_UNIT[key] === 'deg' ? 'deg' : 'mm', value: A.jointValue(j, key), min: L ? L.min : null, max: L ? L.max : null }; }),
    })),
    /** The motion studies kept in the assembly → [{ name, joint, key, from, to, steps }]. */
    studies: () => { const a = doc(); if (!a) return []; const list = a.motions?.length ? a.motions : a.motion ? [a.motion] : []; return list.filter((s) => joint(s.joint)).map((s) => ({ name: s.name || '', joint: s.joint, key: s.key || A.dofOf(joint(s.joint))[0], from: s.from, to: s.to, steps: s.steps })); },
    /** The placements at each value of a joint, without moving what is shown → [[{ id, world }]]. */
    posesAt(jointId, key, values) {
      const j = need(jointId, key);
      let start = ST.asmPlace?.loops?.values;
      return values.map((v) => { const p = placeWith(j, key, v, start); start = p.loops?.values || start; return places(p.world); });
    },
    /** Show the assembly at a joint value (the joint keeps its own). */
    pose(jointId, key, v) {
      const j = need(jointId, key);
      ST.asmPlace = placeWith(j, key, v, ST.asmPlace?.loops?.values);
      posed = true;
      show();
    },
    unpose() { if (!posed || !doc()) return; posed = false; ST.asmPlace = A.placeAll(doc(), ST.asmBuilds); show(); },
    /** fn() after the parts were drawn somewhere (a drag, a joint value, a motion step, another assembly). → off() */
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    /** Lines over the assembly, shown only. bodies = [{ name, color, mesh }] or null to take them away. */
    draw(key, bodies) {
      if (bodies && doc() && bodies.length) { overlay(key, bodies); drawn.add(key); } else { overlay(key, null); drawn.delete(key); }
    },
    moved() {
      if (!doc()) { posed = false; for (const k of drawn) overlay(k, null); drawn.clear(); }
      if (soon || !listeners.size) return;
      soon = true;
      Promise.resolve().then(() => { soon = false; for (const fn of [...listeners]) { try { fn(); } catch (e) { console.warn('assembly onChange:', e); } } });
    },
  };
}

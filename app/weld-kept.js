/* SPDX-License-Identifier: Apache-2.0 */
/**
 * weld-kept.js — the last shape of a weld that is not made any more (DOM-free). For the open part only, in memory: the shape is
 * not a body, so it is in no export, mass, list or file. partcraft.js feeds it each rebuild and draws what `lost` gives in the
 * error color; bodies-ui.js lists the lines with Remove.
 *
 * A weld is followed by its joint key (the `joints` a Weld step lists, each with the ids of the `made` bodies). It is kept when
 * it was ticked and made before and is not made now; it is let go when it is made again, unticked, taken out of the step
 * (another Bead mode, a removed pick, a body no longer ticked, no studs), removed by hand, or the part is closed.
 */
export const WELD_KEPT_MAX = 200;

const modeOf = (f) => f.along ? 'along' : ['plug', 'picked', 'projections', 'seam', 'spots', 'flare'].find((k) => f[k] === true) || 'joints';

/** The triangles of the bodies `ids` in a rebuild's mesh, as positions (9 numbers a triangle). */
export function bodyTriangles(regen, ids) {
  const m = regen?.mesh, fb = regen?.faceBody, want = new Set(ids);
  if (!m?.triFace || !fb) return new Float32Array(0);
  const out = [];
  for (let k = 0; k < m.triFace.length; k++) {
    if (!want.has(fb[m.triFace[k]])) continue;
    for (let j = 0; j < 3; j++) { const v = m.indices[3 * k + j]; out.push(m.positions[3 * v], m.positions[3 * v + 1], m.positions[3 * v + 2]); }
  }
  return Float32Array.from(out);
}

export function createWeldKept() {
  let doc = null, age = 0;
  const steps = new Map();   // feature id → { mode, welds: Map(key → { kind, bodies, n, tris, lost, why, age }), shown }

  /** Has the person taken this weld out of the step? */
  function takenOut(f, key, w, listed, missing) {
    if (f.off.includes(key)) return true;
    if (f.along) {   // MW.1690: taken out when its sketch or its curve is no longer among the picks (a deleted sketch stays picked)
      const [, sketch, id] = key.split('|');
      return !f.along.some((x) => x.sketch === sketch && (!x.entities || x.entities.includes(id)));
    }
    if (f.picked === true) return !listed.has(key) && !missing.has(key);
    if (key.startsWith('stud|')) return key.split('|')[1] !== f.studSketch;
    return f.bodies.length > 0 && !w.bodies.every((id) => f.bodies.includes(id));
  }

  function trim() {
    const all = [...steps.values()].flatMap((s) => [...s.welds].map(([key, w]) => ({ s, key, w })));
    if (all.length <= WELD_KEPT_MAX) return;
    all.sort((a, b) => a.w.age - b.w.age);
    for (const x of all.slice(0, all.length - WELD_KEPT_MAX)) x.s.welds.delete(x.key);
  }

  return {
    /** One rebuild of the document `document` (a new one forgets everything). */
    update(document, part, regen) {
      if (document !== doc) { doc = document; steps.clear(); }
      const here = new Map(part.features.filter((f) => f.type === 'weld').map((f) => [f.id, f]));
      for (const id of [...steps.keys()]) if (!here.has(id)) steps.delete(id);
      for (const [id, f] of here) {
        const res = regen?.results?.get(id);
        let s = steps.get(id);
        if (s && s.mode !== modeOf(f)) { steps.delete(id); s = null; }
        const failed = res?.status === 'error';
        if (!res || (!failed && !(res.status === 'ok' && res.weld))) { if (s) s.shown = false; continue; }   // not built now: nothing to say
        if (!s) steps.set(id, s = { mode: modeOf(f), welds: new Map(), shown: true });
        s.shown = true;
        const listed = new Map(failed ? [] : res.weld.joints.map((J) => [J.key, J])), missing = new Set(failed ? [] : (res.weld.missing || []).map((x) => x.key));
        for (const [key, J] of listed) {
          if (!J.on || !J.made?.length) continue;
          const tris = bodyTriangles(regen, J.made);
          if (tris.length) s.welds.set(key, { kind: J.kind, bodies: J.bodies, n: J.n, tris, lost: false, why: '', age: ++age });
        }
        for (const [key, w] of [...s.welds]) {
          const J = listed.get(key);
          if (J?.on && J.made?.length) continue;
          if (failed ? f.off.includes(key) : takenOut(f, key, w, listed, missing)) { s.welds.delete(key); continue; }
          w.lost = true; w.why = failed ? res.message || '' : '';
        }
      }
      trim();
    },
    /** The kept welds of one step (or of every step): [{ step, key, kind, bodies, n, why, tris }]. */
    lost(step = null) {
      const out = [];
      for (const [id, s] of steps) {
        if (!s.shown || (step !== null && id !== step)) continue;
        for (const [key, w] of s.welds) if (w.lost) out.push({ step: id, key, kind: w.kind, bodies: w.bodies, n: w.n, why: w.why, tris: w.tris });
      }
      return out;
    },
    remove(step, key) { steps.get(step)?.welds.delete(key); },
  };
}

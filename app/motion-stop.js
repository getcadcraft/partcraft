/* SPDX-License-Identifier: Apache-2.0 */
/**
 * motion-stop.js — contact that stops a motion study (0.12 ORS4.4). DOM-free.
 *
 * The study looks at the parts at each of its steps. When two parts that were not touching touch, or two that were only touching (or
 * already ran into each other) run further into each other, the step is narrowed by halving until the first position of contact is
 * found, and the study ends there. Contacts that exist at the start (parts resting on each other at their joints) do not stop it.
 *   contactWatch(asm, builds, M, { volume = 0.01 mm³, touchTol = 0.001 mm, ignore = [[inst, inst]] })
 *     → { look(world) → Map(pair → { a, b, volume }), hit(now) → the first new contact or null, move(now), keys(now) }
 *     "new": a pair not in the last look, or one whose common volume grew by more than `volume` over the least it has had since it began.
 * Pairs hidden by the assembly's interference filters, threaded fits and `ignore` never stop a study.
 * What it is not: no forces, no bounce, no sliding along what was hit; it stops. It is looked for AT THE STEPS: a thin wall that is
 * passed entirely between two steps is missed (more steps look more often). It works on the built meshes: with the mesh kernel round
 * faces are facets, so two same-size round faces turning in each other overlap by slivers (raise `volume` or ignore that pair).
 */
import { interference, filterClashes } from './assembly.js';

export const STOP_VOLUME = 0.01, STOP_TOUCH = 0.001, STOP_HALVINGS = 24;
const key = (a, b) => (a < b ? a + '|' + b : b + '|' + a);

export function contactWatch(asm, builds, M, { volume = STOP_VOLUME, touchTol = STOP_TOUCH, ignore = [] } = {}) {
  const skip = new Set(ignore.map(([a, b]) => key(a, b)));
  let least = new Map();   // pair in contact at the last look → the least common volume since that contact began
  const look = (world) => {
    const list = filterClashes(asm, interference(asm, builds, world, M, { touch: true, touchTol })).shown;
    return new Map(list.filter((c) => c.kind !== 'thread' && !skip.has(key(c.a, c.b))).map((c) => [key(c.a, c.b), { a: c.a, b: c.b, volume: c.volume }]));
  };
  const hit = (now) => {
    for (const [k, c] of now) {
      const was = least.get(k);
      if (was === undefined) return { ...c, was: null };
      if (c.volume > was + volume) return { ...c, was };
    }
    return null;
  };
  const move = (now) => { least = new Map([...now].map(([k, c]) => [k, Math.min(c.volume, least.get(k) ?? c.volume)])); };
  return { look, hit, move };
}

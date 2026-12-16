/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-cycle.js — a canned cycle as the plain moves a control makes of it (a leaf module: the posts, the simulation and cam-paths.js
 * share it; kept apart from cam-paths.js so the post engine does not import it, which would close an import cycle the compute
 * worker's loader refuses).
 */
export const PECK_BACKOFF = 0.254;   // mm: G83/G73 back-off as LinuxCNC documents it (Fanuc: a machine parameter)

/**
 * 0.15 MW.742: the depth of each peck from the R plane down to z (the last one is what is left). With `reduce` each peck is
 * that much shorter than the one before, never shorter than `qmin`.
 */
export function peckSteps(q, reduce, qmin, total, limit = 100000) {
  const out = [];
  let left = total;
  while (left > 1e-9 && out.length < limit) {
    const step = reduce > 0 ? Math.max(Math.min(qmin, q), q - out.length * reduce) : q;
    out.push(Math.min(step, left));
    left -= step;
  }
  return out;
}

/**
 * A canned cycle as plain rapid/feed moves (what the control does), starting at z = init over the first hole. A cycle with
 * `dwell` (seconds) also has {k:'dwell', s} at the bottom of each hole; with `reduce` and `qmin` its pecks get shorter.
 */
export function expandCycle(m) {
  const out = [];
  let z = m.init;
  for (const hl of m.holes) {
    const [x, y] = hl.at;
    out.push({ k: 'rapid', p: [x, y, z] });
    out.push({ k: 'rapid', p: [x, y, hl.r] });
    if (m.kind === 'drill' || !(hl.q > 0)) out.push({ k: 'feed', p: [x, y, hl.z], f: m.f });
    else {
      let cur = hl.r, n = 0;
      while (cur > hl.z + 1e-9) {
        const step = m.reduce > 0 ? Math.max(Math.min(m.qmin, hl.q), hl.q - n++ * m.reduce) : hl.q;
        const next = Math.max(hl.z, cur - step);
        if (m.kind === 'peck' && cur < hl.r) out.push({ k: 'rapid', p: [x, y, cur + PECK_BACKOFF] });
        out.push({ k: 'feed', p: [x, y, next], f: m.f });
        if (next > hl.z + 1e-9) {
          if (m.kind === 'peck') out.push({ k: 'rapid', p: [x, y, hl.r] });
          else out.push({ k: 'rapid', p: [x, y, next + PECK_BACKOFF] });
        }
        cur = next;
      }
    }
    if (m.dwell > 0) out.push({ k: 'dwell', s: m.dwell });
    z = hl.ret === 'r' ? hl.r : m.init;
    out.push({ k: 'rapid', p: [x, y, z] });
  }
  return out;
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * host.js — the Board to enclosure add-on's adapter for PartCraft (copied from tools/boards/src/boardlink/hosts/partcraft.js by tools/boards/sync.mjs). 0.12 EC.4.
 *
 * "Place the board" adds REAL part features to the open part, the way PartCraft's own board import does (kicad.js boardPart): one sketch on the
 * Top plane with the outline, the cut-outs and every drilled hole, pulled down by the board thickness, then one sketch and one pull per
 * component (top-side parts up from the Top plane, bottom-side parts down from the underside). They are ordinary features: they can be
 * measured, cut against and saved, and an enclosure can be modelled around them. One undo step. Placing again replaces what was placed.
 * The keep-outs are DISPLAY bodies (api.model, see-through): seen in the view, never part of the solid, a second undo step.
 * Board x, y lie on the Top plane (x to the right, y away from you), so board (x, y, z) is PartCraft (x, z, -y).
 *
 * MW.871 "Box for this board": boxplan.js gives the numbers; here they become one Box and lid feature (posts = its mounts), one sketch and cut per
 * opening and the board standing on the posts, all in ONE undo step. The box's features are named 'PCB-box …', the board's 'PCB …': making the box
 * again replaces both; "Remove the board" takes only the board, so the box can be printed by itself.
 */
import { boardPart } from '../../kicad.js';
import { boardLoops, partHeight } from './lib/enclosure.js';
import * as S from '../../sketch.js';
import { SCREWS } from '../../hardware.js';

const TAG = 'PCB ', BOXTAG = 'PCB-box ';

export function makeHost(api) {
  const t = api.t;
  const tagged = (part, tag) => part.features.filter((f) => typeof f.name === 'string' && f.name.startsWith(tag)).map((f) => f.id);
  const mine = (part) => tagged(part, TAG);
  const theBox = (part) => part.features.find((f) => f.type === 'boxlid' && String(f.name).startsWith(BOXTAG)) || null;

  /** The board and its parts as features, the board's top face at height `top` (its underside at top - thickness). */
  function boardFeatures(b) {
    const L = boardLoops(b);
    const data = { thickness: b.thickness, loops: [L.outer, ...L.cutouts], holes: L.rounds.map((h) => ({ x: h.x, y: h.y, d: 2 * h.r })),
      parts: b.parts.map((p) => ({ ref: p.ref, side: p.side === 'bottom' ? 'B' : 'F', box: b.courtyardWorld(p), height: partHeight(p).h })) };
    return boardPart(data, { name: b.name });
  }
  /** Add the board's features to `part`; `top` null = on the Top plane, else the height of the board's top face. → bodies added */
  function addBoard(part, P, b, top) {
    const made = boardFeatures(b), map = new Map(), at = (y) => ({ kind: 'fixed', o: [0, y, 0], n: [0, 1, 0] });
    let n = 0;
    for (const f of made.features) {
      const { id, type, name, ...props } = f;
      if (typeof props.sketch === 'string') props.sketch = map.get(props.sketch);
      if (type === 'sketch' && top !== null) props.plane = at(props.plane.kind === 'base' ? top : top - b.thickness);
      const nf = P.addFeature(part, type, JSON.parse(JSON.stringify(props)));
      if (type === 'extrude') { nf.name = TAG + (n === 0 ? b.name : name); n++; } else nf.name = TAG + t('boardlink.part.sketch') + ' ' + nf.id;
      map.set(id, nf.id);
    }
    return n;
  }
  /** A closed rectangle [x0, y0, x1, y1] as a sketch. */
  function rectSketch([x0, y0, x1, y1]) {
    const sk = S.newSketch(), pts = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    const lines = pts.map((p, i) => S.addLine(sk, p, pts[(i + 1) % 4]));
    for (let i = 0; i < 4; i++) S.addConstraint(sk, 'coincident', [lines[i].p2, lines[(i + 1) % 4].p1]);
    return sk;
  }

  /** The box, its openings and the board on the posts: one undo step. plan = boxplan.js planBox(). */
  async function makeBox(ctx, plan) {
    const b = ctx.board;
    // display bodies an earlier "Place the board" left at the Top plane would be in the wrong place now
    api.model.removeBodies('keepouts'); api.model.removeBodies('sinks');
    let bodies = 0;
    api.part.commit(t('boardlink.box.label'), (part, P) => {
      const old = [...tagged(part, BOXTAG), ...mine(part)]; if (old.length) P.deleteFeatures(part, old);
      const box = P.addFeature(part, 'boxlid', {
        mode: 'sizes', plane: { kind: 'base', name: 'top' }, at: [plan.cx, plan.cy], angle: 0,
        length: plan.length, width: plan.width, height: plan.height, wall: plan.wall, floor: plan.floor, radius: plan.radius,
        style: plan.lid, thick: plan.thick, depth: plan.depth,
        mounts: plan.mounts, mountH: plan.postH, mountD: plan.postD || 6, mountHole: 'tap', postScrew: plan.screw || 'M3', mountDepth: plan.mountDepth,
      });
      box.name = BOXTAG + b.name;
      for (const o of plan.openings) {
        const sk = P.addFeature(part, 'sketch', { plane: { kind: 'fixed', o: [0, o.z0, 0], n: [0, 1, 0] }, sketch: rectSketch(o.rect) });
        sk.name = BOXTAG + t('boardlink.part.sketch') + ' ' + sk.id;
        const cut = P.addFeature(part, 'extrude', { sketch: sk.id, op: 'cut', depth: o.z1 - o.z0, reverse: true });   // a cut runs against the normal unless reversed
        cut.name = BOXTAG + t('boardlink.box.opening_name', { ref: o.ref });
      }
      bodies = addBoard(part, P, b, plan.boardTop);
    });
    const r = api.study.regen();
    return t('boardlink.box.made', { posts: plan.posts.length, openings: plan.openings.length, n: bodies }) + (plan.refused.length ? ' ' + t('boardlink.box.refused', { refs: plan.refused.map((q) => q.ref).join(', ') }) : '') + (r && r.exact ? ' ' + t('boardlink.box.exact') : '');
  }
  return {
    id: 'partcraft', side: 'mechanical',
    box: { screws: SCREWS, make: makeBox },
    notes: [t('boardlink.part.note')],
    actions: [
      { id: 'place', icon: 'box-arrow-in-down', label: t('boardlink.part.place'), async run(ctx) {
        const b = ctx.board;
        let n = 0, onPosts = false;
        api.part.commit(t('boardlink.part.place.label'), (part, P) => {
          const old = mine(part); if (old.length) P.deleteFeatures(part, old);
          const box = theBox(part); onPosts = !!box;
          n = addBoard(part, P, b, box ? box.floor + box.mountH + b.thickness : null);   // with a box made from the board: on its posts
        });
        const ks = ctx.bodies('yup').bodies.filter((x) => x.kind === 'keepout').map((x) => ({ name: x.name, color: x.color, opacity: x.opacity, mesh: x.mesh }));
        if (ks.length) api.model.addBodies('keepouts', ks, { name: t('boardlink.part.keepouts'), label: t('boardlink.part.keepouts.label'), fit: true });
        else api.model.removeBodies('keepouts');
        return t('boardlink.part.placed', { n, parts: n - 1, keepouts: ks.length }) + (onPosts ? ' ' + t('boardlink.box.on_posts') : '');
      } },
      { id: 'sinks', icon: 'thermometer-half', label: t('boardlink.part.sinks'), async run(ctx) {
        const sb = ctx.sinkBodies('yup').map((x) => ({ name: x.name, color: x.color, mesh: x.mesh }));
        if (!sb.length) { api.model.removeBodies('sinks'); return t('boardlink.part.sinks.none'); }
        api.model.addBodies('sinks', sb, { name: t('boardlink.part.sinks.name'), label: t('boardlink.part.sinks.label'), fit: true });
        return t('boardlink.part.sinks.shown', { n: new Set(sb.map((x) => x.name.split(' sink')[0])).size });
      } },
      { id: 'remove', icon: 'trash', label: t('boardlink.part.remove'), async run() {
        let n = 0;
        const have = mine(api.part.get());
        if (have.length) api.part.commit(t('boardlink.part.remove.label'), (part, P) => { const old = mine(part); n = old.length; P.deleteFeatures(part, old); });
        const k = api.model.removeBodies('keepouts'), k2 = api.model.removeBodies('sinks');
        return n || k || k2 ? t('boardlink.part.removed', { n }) : t('boardlink.part.none');
      } },
    ],
  };
}

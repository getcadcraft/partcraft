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
 */
import { boardPart } from '../../kicad.js';
import { boardLoops, partHeight } from './lib/enclosure.js';

const TAG = 'PCB ';

export function makeHost(api) {
  const t = api.t;
  const mine = (part) => part.features.filter((f) => typeof f.name === 'string' && f.name.startsWith(TAG)).map((f) => f.id);
  return {
    id: 'partcraft', side: 'mechanical',
    notes: [t('boardlink.part.note')],
    actions: [
      { id: 'place', icon: 'box-arrow-in-down', label: t('boardlink.part.place'), async run(ctx) {
        const b = ctx.board, L = boardLoops(b);
        const data = { thickness: b.thickness, loops: [L.outer, ...L.cutouts], holes: L.rounds.map((h) => ({ x: h.x, y: h.y, d: 2 * h.r })),
          parts: b.parts.map((p) => ({ ref: p.ref, side: p.side === 'bottom' ? 'B' : 'F', box: b.courtyardWorld(p), height: partHeight(p).h })) };
        const made = boardPart(data, { name: b.name });
        let n = 0;
        api.part.commit(t('boardlink.part.place.label'), (part, P) => {
          const old = mine(part); if (old.length) P.deleteFeatures(part, old);
          const map = new Map();
          for (const f of made.features) {
            const { id, type, name, ...props } = f;
            if (typeof props.sketch === 'string') props.sketch = map.get(props.sketch);
            const nf = P.addFeature(part, type, JSON.parse(JSON.stringify(props)));
            if (type === 'extrude') { nf.name = TAG + (n === 0 ? b.name : name); n++; } else nf.name = TAG + t('boardlink.part.sketch') + ' ' + nf.id;
            map.set(id, nf.id);
          }
        });
        const ks = ctx.bodies('yup').bodies.filter((x) => x.kind === 'keepout').map((x) => ({ name: x.name, color: x.color, opacity: x.opacity, mesh: x.mesh }));
        if (ks.length) api.model.addBodies('keepouts', ks, { name: t('boardlink.part.keepouts'), label: t('boardlink.part.keepouts.label'), fit: true });
        else api.model.removeBodies('keepouts');
        return t('boardlink.part.placed', { n, parts: n - 1, keepouts: ks.length });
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

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-connectors.js — a part's connector as the end of a joint (0.14 MW.370; DOM-free). The connectors themselves are connectors.js.
 *
 *   End = { inst, con: 'c3', conName, plane: { kind: 'fixed', o, n } }
 * `con` is the connector's id in the part. The joint's frame is that connector's frame, read from the built part each time, so the end
 * follows the part. `conName` is the name it had, for saying which one is gone; `plane` is where it stood when the joint was made
 * (every reader of an end expects a plane) and is not used to place anything. A deleted connector is a lost end, reported by name.
 */
import * as C from './connectors.js';
import * as TR from './topo-refs.js';
import * as V from './vec.js';
import { t } from './i18n.js';

export const connectorIn = (part, id) => (part?.connectors || []).find((c) => c.id === id) || null;

/** The connector as it stands on this build: what it is on is read again (a configuration or a parameter may have moved it). */
export function liveConnector(c, build) {
  if (!c.ref || !build) return c;
  const got = C.placeFromRef(TR.tables(build), c.ref);
  return got ? { ...c, place: got.place } : c;   // gone: it stays where it last was, as in the part
}

/** The connector's frame in part coordinates → { o, x, y, z }. */
export const connectorFrame = (c, build) => C.frame(liveConnector(c, build));

/** The mate frame (a column-major matrix) of a connector end, or throws Error naming the connector. */
export function connectorMate(end, build, part) {
  const c = connectorIn(part, end.con);
  if (!c) throw new Error(t('connectors.joint.gone', { connector: end.conName || end.con, part: part.name }));
  const f = connectorFrame(c, build);
  return V.basisMatrix(f.x, f.y, f.z, f.o);
}

/** The joint end for connector `id` of instance `instId`, or null when the part has none of that id. */
export function connectorEnd(asm, instId, id, build) {
  const inst = asm.instances.find((i) => i.id === instId);
  const c = connectorIn(asm.parts[inst?.part]?.part, id);
  if (!c) return null;
  const f = connectorFrame(c, build), r = (a) => a.map((v) => +v.toFixed(9));
  return { inst: instId, con: c.id, conName: c.name, plane: { kind: 'fixed', o: r(f.o), n: f.z.map((v) => +v.toFixed(12)) } };
}

/** The joint kind the ends' connectors suggest (the first end's wins), or null when neither suggests one. */
export function suggestedKind(asm, ...ends) {
  for (const e of ends) {
    if (!e?.con) continue;
    const c = connectorIn(asm.parts[asm.instances.find((i) => i.id === e.inst)?.part]?.part, e.con);
    if (C.JOINT_KINDS.includes(c?.kind)) return c.kind;
  }
  return null;
}

/** Does a joint of the assembly end on a connector? (Such a file needs a PartCraft that knows them.) */
export const usesConnectorJoints = (asm) => !!asm.joints?.some((j) => j.a.con || j.b.con);

/**
 * Replace part: the connector of the new part that takes an end's place: the one with the same name (the same id first, when two
 * share it), or null.
 */
export function matchConnector(oldPart, newPart, end) {
  const name = connectorIn(oldPart, end.con)?.name ?? end.conName;
  const same = (newPart.connectors || []).filter((c) => c.name === name);
  return same.find((c) => c.id === end.con) || (same.length === 1 ? same[0] : null);
}

/* SPDX-License-Identifier: Apache-2.0 */
/**
 * cam-machines.js — the ready machine entries of PartCraft's CAM (DOM-free, a leaf module): each is a kind of machine (a mill or a
 * lathe), the post it writes with and the axes it has. Choosing one in Setup sets the machine's `post` (and its axes) and remembers
 * the choice in `machine.preset`; a part with no preset behaves as it always did. Words for the list are language keys
 * (`mfg.machine.<id>`), never English here.
 *
 *   MACHINES · machineList() · machineById(id)
 *   machineApply(machine, id)                    → sets post, kin, rotaryIn, tcp of `machine` (keeps rpm, rapid, tool change, pivot)
 *   machinePostCode(id, postIsLathe)             → null, or the language key that says why this post cannot go on this machine
 */
export const MACHINES = {
  'mill-generic': { kind: 'mill', post: 'grbl', kin: 'none' },
  'mill3-iso': { kind: 'mill', post: 'fanuc', kin: 'none' },
  'mill3-conversational': { kind: 'mill', post: 'heidenhain', kin: 'none' },
  'lathe-iso': { kind: 'lathe', post: 'fanuc-lathe', kin: 'none' },
};
export const machineById = (id) => (typeof id === 'string' && Object.prototype.hasOwnProperty.call(MACHINES, id) ? MACHINES[id] : null);
export const machineList = () => Object.keys(MACHINES);
export function machineApply(machine, id) {
  const m = machineById(id);
  if (!m) { machine.preset = ''; return machine; }
  machine.preset = id; machine.post = m.post; machine.kin = m.kin; machine.rotaryIn = 'table'; machine.tcp = false;
  return machine;
}
export function machinePostCode(id, postIsLathe) {
  const m = machineById(id);
  if (!m) return null;
  if (m.kind === 'mill' && postIsLathe) return 'mfg.machine.err.lathe_on_mill';
  if (m.kind === 'lathe' && !postIsLathe) return 'mfg.machine.err.mill_on_lathe';
  return null;
}

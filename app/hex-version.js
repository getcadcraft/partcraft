/* SPDX-License-Identifier: Apache-2.0 */
/**
 * hex-version.js — does a part use the curved hex mesh (MW.15)? part.js counts it in uses013 (file version 8): the released reader
 * (version 7) refuses the file by number instead of opening it with a study whose "hex" mesher it would reject or drop.
 */
export const usesHexMesh = (part) => !!(part && part.studies && part.studies.simulation && part.studies.simulation.mesher === 'hex');

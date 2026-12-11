/* SPDX-License-Identifier: Apache-2.0 */
/**
 * kerfbend-view.js — 0.14 MW.184: "Show bent". A picture of the part with a Kerf bend's zone wrapped, drawn as a scene overlay with the
 * part itself hidden. Nothing of it is saved, measured or exported; any rebuild (so any edit) takes it away (partcraft.js).
 */
import { THREE } from './view3d.js';
import { bentTriangles } from './kerfbend.js';

const KEY = 'kerfbend-bent';
let on = null;   // { id, view, visible }

/** The feature whose bent picture is up, or null. */
export const bentShown = () => on?.id ?? null;

export function hideBent() {
  if (!on) return false;
  const { view, visible } = on;
  on = null;
  view.setOverlay(KEY, null);
  view.setPartVisible(visible);
  return true;
}

/** mesh = the part as built (flat), bend = the feature's info.bend. */
export function showBent(view, mesh, id, bend) {
  hideBent();
  const pos = bentTriangles(mesh, bend);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  const group = new THREE.Group();
  group.userData.bent = { feature: id, min: geo.boundingBox.min.toArray(), max: geo.boundingBox.max.toArray() };
  group.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: view.bodyColor, roughness: 0.75, metalness: 0.05, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })));
  group.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), new THREE.LineBasicMaterial({ color: view.colors.ink })));
  on = { id, view, visible: view.partVisible };
  view.setPartVisible(false);
  view.setOverlay(KEY, group);
}

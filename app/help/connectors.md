---
title: Connectors
summary: Mark where a part joins another one, with a direction, on a face, a round face, an edge, a corner or at typed coordinates.
section: tasks
order: 98
keywords: connector to connector, joint on a connector, lost connector, connector, connectors, connection point, mate point, attach point, mounting point, joint origin, named point, direction, axis, hole centre, flip, offset
---

A **connector** is a named point with a direction on a part: "the shaft goes here, this way up". It is drawn as three small arrows. The longest arrow is its axis. It adds no material and does not change the shape. Connectors are in the lab build. For a worked example with pictures, see [Try it: join a swing arm to a base](topic:connectors-swing-arm).

## Add one

1. In a part, click what the connector goes on:
   - a **flat face**: the connector sits at the middle of the face and points out of it;
   - a **round face**, such as the wall of a hole: it sits on the axis;
   - a **round edge**, such as the rim of a hole: it sits at the centre of the circle;
   - a **straight edge**: it sits at the middle, along the edge;
   - a **corner** (turn the selection filter to points, see [Selection filter](topic:selection-filter)).
2. Choose {{ui:Features}} › {{ui:More}} › {{ui:Connector}}.

In the PRO-cad1 Ribbon layout the button is on the {{ui:Features}} tab, in **Reference geometry**.

With nothing picked, the connector is added at the origin and you type its position and tilt in **Properties**.

## Change it

Click the connector in the **Connectors** folder under the feature tree, or click its mark. In **Properties** you can set:

- **Name**;
- **Flip direction**: the axis points the other way;
- **Turn**: turns it about its own axis;
- **Offset**: moves it along its axis;
- **Suggested joint**: rigid, revolute, slider, cylindrical or ball;
- for a straight edge, **Axis direction**: along the edge, or out of one of the two faces beside it.

The eye button on a row hides or shows one mark; the eye beside the folder hides or shows them all. {{ui:Delete connector}}, or the {{key:Delete}} key on its row, removes it. Each change can be undone.

## It follows the part

A connector remembers the face, edge or corner it was put on. When you change a size, it moves with it. If that face or edge is gone, the connector stays where it was and is marked with a warning. Connectors are saved in the part file.

## Join parts connector to connector

In an assembly, choose {{ui:Joint}}. The connectors of every placed part show as marks (hidden ones do not). Point at a mark to read its name, and click it to use it as an end of the joint. Either end can be a connector, and the other can be a flat face.

- The two connectors meet point on point with their axes **against each other**, as two faces do. Use **Flip direction** in the part when an axis points into the part instead of out of it. **Turn** and **Offset** in the part count too, and so do the joint's own Angle and Offset.
- When a connector has a **Suggested joint**, the joint starts as that kind (the first end you click wins). Change {{ui:Type}} afterwards as with any joint.
- The joint lists the names of its connectors. It follows them: move a connector in the part, or change a size that moves it, and the assembly follows.
- If you delete a connector that a joint uses, the joint is kept and says which connector is gone. Put it back with Undo, or remove the joint and make it again.
- **Replace part** keeps such a joint when the new part has a connector of the same name. Otherwise the joint needs a new place.

An assembly with a joint on a connector is saved as version 31. Earlier PartCraft versions refuse to open it instead of losing the information.

## Limits

- Dragging a part does not snap it onto a connector. Make a joint.
- A joint on a connector is not remembered on the part, so a later copy is joined again by hand.
- A connector is not a step in the history: it cannot be suppressed or rolled back.
- Typed positions are measured along the part's own axes, not from a picked plane.
- Copies made by a pattern, a mirror or a set of holes take no joint of their own, so their connectors are not offered.
- A part holds up to 500 connectors.

Connectors have no setting of their own.

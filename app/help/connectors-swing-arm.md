---
title: Try it: join a swing arm to a base
summary: A worked example for connectors: mark a pivot on a base and an eye on an arm, then join the two marks and swing the arm.
section: tasks
order: 99
keywords: connectors example, join connector to connector, swing arm, pivot, hinge, lever, revolute joint, assembly example
---

You end up with a flat arm resting on a base and turning about one of its holes. The joint is made between two [connectors](topic:connectors), one on each part. It is in the lab build. The ribbon names are those of the PRO-cad1 Ribbon layout.

## Make two parts

Draw each part on the **Top** plane, give it the name shown, and save it as its own file. Sizes are in mm. See [Sketch basics](topic:sketch-basics) and [Extrude and cut](topic:extrude-and-cut) if these tools are new to you.

| Part | What to make |
|---|---|
| Base | An 80 by 40 rectangle extruded 8, with two holes of diameter 8 right through it, 20 and 60 along the length, halfway across |
| Arm | A 70 by 16 rectangle extruded 6, with two holes of diameter 8 right through it, 8 and 62 along the length, halfway across |

## Mark the pivot on the base

1. Open the Base. Click the rim of one hole on the top face.
2. On the {{ui:Features}} tab, in **Reference geometry**, choose the {{ui:Connector}} button (it has a plug icon). Three arrows appear at the center of the hole, the long one pointing up out of the face.
3. In **Properties**, type the **Name** `pivot` and set **Suggested joint** to revolute. Save the part.

## Make the arm connector

1. Open the Arm and turn the view to its underside (**Bottom** on the view cube).
2. Click the rim of one hole, choose {{ui:Connector}} again, and name it `eye`. Its long arrow points out of the underside. Save the part.

## Join them

1. Open the Base, and on the {{ui:Assembly}} tab choose {{ui:Assembly}}. The Base is the grounded part.
2. Choose {{ui:Insert a part…}} and pick the Arm file.
3. Choose {{ui:Joint}}. The marks of both parts appear. Point at one to read its name.
4. Click the arm's `eye`, then the base's `pivot`. The arm moves onto the base, the two holes in line. The joint is revolute because `pivot` suggests it.
5. In **Angle (°)**, type 35. The arm swings about the pivot.

## Try it out

- Drag the Arm in the view. It turns about the pivot and nowhere else.
- Choose {{ui:Edit the part}} on the Base, move the hole under `pivot`, and go back to the assembly. The connector follows its rim and the arm follows the connector.
- If the arm comes out buried in the base, an axis points the wrong way: select that connector in its part and tick **Flip direction**.

## Turn it into more

- Add a connector to the arm's other hole, on its top face, and join a second arm to it to make a two-link chain.
- Full details: [Connectors](topic:connectors) and [Build an assembly with joints](topic:build-assembly).

---
title: Try it: keep a roller touching a plate
summary: A worked example for assemblies: a tangent joint lays a roller on a plate, keeps it there while it slides and rolls, and sets a second roller on top of it.
section: tasks
order: 119
keywords: tangent joint, tangent, roller, rollers, cylinder on a plate, round face touching, cam follower, ball on a plate, assembly example
---

You end up with a roller lying on a plate and a smaller roller resting on top of it. Both stay touching however you move them. It is in the lab build. The ribbon names are those of the PRO-cad1 Ribbon layout.

## Make three parts

Build each part on the **Top** plane, give it the name shown, and save it as its own file. Sizes are in mm. See [Sketch basics](topic:sketch-basics) and [Extrude and cut](topic:extrude-and-cut) if these tools are new to you.

| Part | What to draw |
|---|---|
| Plate | A 120 by 80 rectangle centered on the origin, extruded 10 |
| Roller | A circle of diameter 20 centered on the origin, extruded 30 |
| Small roller | A circle of diameter 12 centered on the origin, extruded 30 |

## Put them in an assembly

1. Open the Plate, and on the {{ui:Assembly}} tab choose {{ui:Assembly}}. The Plate is the grounded part.
2. Choose {{ui:Insert a part…}} and pick the Roller file. Do the same for the Small roller. Both stand upright beside each other.

## Lay the roller on the plate

1. On the {{ui:Assembly}} tab choose {{ui:Tangent joint}}. The status line asks for the round face of the part that moves.
2. Click the round side of the Roller.
3. Click the top of the plate. The roller lies down and drops until it just touches.

The panel now shows **Tangent1** with **Along X**, **Along Y**, **Roll** and **Axis direction**.

## Set the second roller on the first

1. Choose {{ui:Tangent joint}} again.
2. Click the round side of the Small roller, then the round side of the Roller. The small one moves against the big one, their axes parallel.
3. In **Along (mm)** type 0, so the two are level end to end.
4. Drag the **Around** slider until the small roller sits on top. The number that puts it there depends on how the parts stood before.

## Try it out

- Select the Roller and drag it in the view. It slides over the plate and rolls, and carries the small roller with it.
- Type another number in **Along X (mm)**. The roller goes there, still touching.
- Choose {{ui:Check for clashes}}. Both pairs are listed as touching faces, not as clashes.

## Good to know

- To change a diameter, select a roller, choose {{ui:Edit this part}}, change the circle and go back to the assembly. The rollers still touch after the rebuild.
- A flat face counts as its whole plane, and a cylinder as endless, so a roller can be slid past the edge or the end and stays at the same distance.
- For a ball, click the ball first: a ball can ride on a cylinder, but a cylinder cannot ride on a ball.
- Full details: [keep a round face touching](topic:build-assembly#keep-a-round-face-touching).

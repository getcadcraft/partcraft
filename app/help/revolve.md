---
title: Revolve a turned part
summary: Sketch half a profile beside a centerline, revolve it into a round part, choose the axis and angle, and use a revolved cut for grooves.
section: tasks
order: 50
keywords: thin wall, thin revolve, shell of revolution, bowl, revolve an open profile, revolve, world axis, revolved boss, revolved cut, turned part, lathe, shaft, axis, centerline, groove, angle, rev cut
---

{{ui:Revolve}} spins a profile around an axis, like a part made on a lathe: shafts, pulleys, flanges, knobs. Revolved cut (in the Features group's {{ui:More}} menu) spins a profile to remove material, for grooves and recesses.

## Revolve a stepped shaft

1. Sketch on **Front plane**.
2. Press {{key:N}} for {{ui:Centerline}}. Start on the origin and click a point straight to the right, for example 100 mm along. This is the axis. It is dashed: construction geometry is not part of the profile.
3. Press {{key:L}} for Line. Draw the **half** profile above the centerline as one closed loop: start on the centerline, go up, step along, and come back down to the centerline, then along it to the start. Its ends must meet: the loop must be closed.
4. Dimension the radii (heights above the centerline) and the lengths. A height of 10 above the centerline makes a diameter of 20.
5. Choose {{ui:Exit}}.
6. Choose {{ui:Revolve}}. The shaft appears, a full turn.

The profile must stay on one side of the axis. If it crosses: "The profile crosses the axis. Keep it on one side of the centerline." A profile edge may lie on the axis.

## Settings

| Setting | What it does | Default |
|---|---|---|
| **Operation** | Boss (add material), Cut (remove material), Intersect (keep the overlap) or New body | Boss for {{ui:Revolve}}, Cut for {{ui:More}} › {{ui:Revolved cut}} |
| **End** | **Angle**, **Up to face**, **Up to plane** or **Up to point** (see below) | Angle |
| **Angle (°)** | With **End** on Angle: how far to spin, from just above 0 up to 360 | 360 |
| **Reverse direction** | Spins the other way round the axis | Off |
| **Axis** | First centerline, or any line or centerline in the sketch, listed as "Centerline 1 (l1)" or "Line 3 (l3)"; then World X, World Y, World Z; then the reference axes | First centerline |

A partial angle makes a wedge, spun from the sketch plane in one direction. **Reverse direction** spins it the other way.

If the sketch has no centerline and you leave **Axis** on First centerline: "Draw a centerline (a construction line) in the sketch to revolve about." You can also pick a solid line of the profile as the axis.

A world axis (through the origin) needs no centerline. It must lie in the plane of the sketch, or the Revolve says so: the Front plane holds World X and World Y, the Top plane World X and World Z, the Right plane World Y and World Z. A sketch plane moved away from the origin along its own normal holds none of them. World axes in this list are in the lab, not in a released PartCraft yet.

**To try it:** on the **Front plane**, draw a small closed rectangle to the right of the origin, not touching the vertical axis, with no centerline, and choose {{ui:Exit}}, then {{ui:Revolve}}. The message about a centerline shows until you choose an axis: set **Axis** to **World Y** and you get a ring.

## End at a face, a plane or a point

Instead of typing an angle you can say where the spin stops. PartCraft works out the angle, shows it as **Angle found**, and works it out again on every rebuild, so the feature follows its end when that moves.

| End | What to pick | The spin stops |
|---|---|---|
| **Up to face** | A flat face (**Pick**, then click it) | On that face. The face's plane must run through the axis, and the face must cover the whole profile there |
| **Up to plane** | A reference plane or a main plane (choose it in the list) | Where it first reaches the plane. The plane must pass through the axis |
| **Up to point** | A point feature, or a point of a sketch other than the profile's (choose it in the list), made before the revolve; or **Pick** the end of an edge | Level with the point, at the point's angle about the axis |

The angle is the smallest spin, in the chosen direction, at which the whole profile reaches the end; it is never more than 360°. A plane through the axis is met at two places half a turn apart: the nearer one in the spin direction is used.

When there is no such angle the feature says why and builds nothing: "The face does not meet the whole profile at one angle…", "The plane does not pass through the axis…", "The point is on the axis…". For a face that covers only part of the profile (a groove that overhangs the edge of the part, say), make a reference plane on it and use **Up to plane**.

It works the same for a revolved cut and with **Thin wall**. With the Exact Solids add-on on, a face is judged by its plane only: whether it covers the whole profile is not checked. A [SolidWorks macro](topic:solidworks-exchange) leaves such a revolve (or a reversed one) out and says so. A part that uses an End or Reverse direction is saved as a newer file version, which older versions of PartCraft refuse with a message rather than spinning the typed angle. New in 0.15, in the lab.

## Thin wall

Tick **Thin wall** to spin a wall that follows the sketch lines instead of a filled profile: an open arc becomes a bowl, a bent line a cup or a funnel. Set **Thickness (mm)** and **Side** (**Inside**, **Outside** or **Both sides**) as on [Extrude](topic:extrude-and-cut). An open chain gets flat ends; **Inside** is the side it bends toward. The axis line is not given a wall. The whole wall must stay on one side of the axis. The flat end of a line that meets the axis at a slant can reach across it with some choices of **Side**: the feature then says "The profile crosses the axis. Keep it on one side of the centerline." Choose another **Side**.

For a bowl: draw a centerline straight up through the origin, then an arc about the origin from below it on the centerline to level with it at the side, **Exit**, {{ui:Revolve}}, and tick **Thin wall**.

## Cut a groove

1. With the shaft built, open a new sketch on **Front plane** (the same plane as the shaft's sketch).
2. Draw a centerline along the same axis: start it on the origin and keep it level so it gets an H, or type it with **Add by coordinates** (for example from `0, 0` to `100, 0`). A new sketch can catch the end points, midpoints and centers of an earlier sketch (see [Snapping](topic:sketch-basics#snapping)), but not its lines, and nothing ties the two sketches together.
3. Draw a small closed rectangle that overlaps the shaft's edge where the groove goes.
4. Choose {{ui:Exit}}, then {{ui:More}} › {{ui:Revolved cut}}.

## Revolved faces in assemblies

A revolve has an axis that other features and assemblies can use:

- a **Circular** pattern uses the last revolve's axis by default (see [Pattern and mirror features](topic:patterns-mirror));
- in an assembly, a joint between faces made by revolves starts as a **revolute** joint, and **Center on** offers "Axis of Revolve1" (see [Build an assembly](topic:build-assembly)).

## True curves and facets

PartCraft builds a revolve with the mesh kernel (the status bar chip says "Mesh kernel"): round shapes are flat facets, 64 per turn by default, and volumes are a little under the true value (about 0.16 % at 64). The view, STL, 3MF and STEP exports are made of those facets: set **Curves** (click empty space, then the right panel) to Fine (128) or Very fine (256) for smoother ones. True cylinders, cones and tori need an exact kernel: not built yet in this version. See [The mesh kernel](topic:solid-kernels).

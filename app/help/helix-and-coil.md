---
title: Helix and Coil: springs and helical grooves
summary: Draw a helix as a reference curve (radius, pitch, turns or height, start angle, hand, taper), then sweep a round wire or a sketched outline round it with Coil to make a spring, a helical rib or a helical groove cut into a cylinder.
section: tasks
order: 63
keywords: closed ends, ground ends, closed and ground, spring ends, active turns, free length, solid length, helix, helical, helix on a cylinder, helix on a cone, thread groove, coil, spring, compression spring, extension spring, wire, pitch, turns, handedness, left hand, right hand, conical spring, taper, helical groove, helical rib, screw, coil feature, sweep along a helix, reference curve
---

A **Helix** is a reference curve, like a plane or an axis: it makes no solid. A **Coil** turns a profile round an axis and raises it by one pitch a turn. A round wire makes a spring; the same coil set to **Cut** makes a helical groove in a cylinder. Both build on the mesh kernel, the default (see [The mesh kernel](topic:solid-kernels)).

## Make a helix

1. Choose {{ui:Helix}} in the Features group's reference tools (next to {{ui:Plane}}, {{ui:Axis}} and {{ui:Point}}). The helix appears in the view as a curve.
2. Set it in the right panel:

| Setting | What it does | Starts at |
|---|---|---|
| **Axis** | The line the helix winds round: a world axis, a reference axis or a plane's normal ([Reference planes, axes and points](topic:reference-geometry)), a straight model edge picked with {{ui:Pick}}, or the round wall of a cylinder or cone picked the same way (below) | World Z |
| **Start point** | The center of the first turn. Empty = on the axis | On the axis |
| **Radius (mm)** | Distance from the axis at the start | 10 |
| **Pitch (mm)** | How far one turn rises | 4 |
| **Length by** | Give the **Turns**, or the **Height (mm)** (turns are then height ÷ pitch) | Turns |
| **Start angle (deg)** | Where on the circle the helix starts, about the axis | 0 |
| **Hand** | **Right** (a normal screw) or **Left** | Right |
| **Taper angle (deg)** | Above 0 the radius grows by tan(angle) for every mm of height (a cone, as in a conical spring); below 0 it shrinks | 0 |

The panel says the turns, the height and the length along the curve. Click the curve in the view to select it. It is kept in the saved file, can be edited later, suppressed, moved and deleted like any feature, and an equation can drive its radius, pitch, turns, height, angle and taper (see [Equations](topic:equations-two-way)).

## A helix on a round face

Choose {{ui:Pick}} beside **Axis** and click the wall of a cylinder or a cone, near the end the helix is to start from. The helix lies on the wall: **Radius** and **Taper** are read from the face and shown "from the face", and they follow when the face changes size. Pitch, turns or height, start angle and hand stay as you type them. A helix is never longer than its face; the panel says when it was cut off. A {{ui:Coil}} with **Operation** Cut on that helix makes a thread-like groove in the wall. This is in the lab, not in a released PartCraft yet.

**To try it:** extrude a 30 mm circle to 60 mm, choose {{ui:Helix}}, then {{ui:Pick}} beside **Axis**, and click the wall near the bottom: a helix of radius 15 winds up the cylinder. Change the circle to 40 mm and the helix follows.

Not built: picking a face of an imported mesh (it has no axis of its own), and running past the end of the face.

## Make a coil

1. Choose {{ui:Coil}} in the {{ui:More}} menu of the Features group. With a Helix selected (or one already in the history) the coil follows it; **Helix** in the panel switches between a Helix feature and the coil's **own** helix, which has the same settings as above.
2. Set the **Operation**: **Add** for a spring or rib, **Cut** for a groove, **Intersect**, or **New body** (not built on the mesh kernel yet).
3. Choose the **Profile**:
   - **Round wire** is a circle of the **Wire diameter (mm)**, centered on the helix.
   - **Sketch outline** is one closed outline from a sketch. Draw it in a plane that holds the axis (for a Z axis, the Front or Right plane), on one side of the axis; its radius and height are read from the drawing. PartCraft turns and raises it as drawn, so a trapezoid makes a square-thread rib and a triangle a V-groove. The start angle does not apply: the sketch is where the coil starts.

A spring with radius 10, pitch 4, 6 turns and a 2 mm wire is a coil of 1175 mm³ (π (1 mm)² times the 188.5 mm of wire is 1187; the difference is the facets). Add a coil to a body and the usual boolean joins it. A **Cut** coil on a 30 mm cylinder makes a helical groove; its two ends and its side are separate named faces ("Coil1 start face", "Coil1 end face").

The coil is a closed solid made straight from the screw motion, with as many sections a turn as the part's **Curves** setting (see [Features and their options](topic:features)), so a finer setting gives a smoother wire and a larger file. Its volume is the profile's area times 2π times its center's radius times the turns, less what the facets lose.

## Closed and ground ends

A compression spring usually has its last turn at each end closed up against the one before, and often ground flat, so that it stands on its seat. A round-wire coil has **Start of coil** and **End of coil** for this, each set on its own:

| Choice | What you get |
|---|---|
| **Open** | The pitch is kept to the very end (the starting choice) |
| **Closed** | The end turns lie on each other: one turn rises by the wire diameter plus 0.02 mm (the small gap keeps two turns from fusing into one lump) |
| **Closed and ground** | Closed, then cut flat by a plane square to the axis, three quarters of the wire diameter in from the outside of the end turn. About three quarters of a turn is flat and the tip is a quarter of the wire thick |

With an end closed, two more settings appear. They apply to both ends:

- **Closed turns** (0.5 to 3, starting at 1): how many turns at each closed end lie on each other.
- **Blend turns** (0.25 to 2, starting at 0.5): over how many turns the rise changes smoothly from closed to the pitch.

**Turns** is still the total. The panel shows the **active turns** (total less the closed turns), the total, the **free length** (the height of the unloaded spring) and the **solid length** (the height with every turn pressed against the next: the total turns plus one, times the wire diameter, less three quarters of the diameter for each ground end). With **Length by** set to **Height**, the height you type is the rise of the wire's center line, and the turns follow from it. A coil that follows a Helix feature takes the Helix's radius, pitch and turns; the Helix curve itself stays evenly spaced. The two settings can be driven by [equations](topic:equations-two-way).

A worked spring: radius 10, pitch 6, 8 turns, wire 2 mm, both ends **Closed and ground**, closed turns 1. It has 6 active turns of 8, a free length of 37.05 mm and a solid length of 15 mm. The two ground faces are flat; they are the coil's start and end faces.

A conical spring (a taper angle) can have closed and ground ends too; its solid length is not shown, because its turns can nest inside each other. A **Sketch outline** coil has no end choices. Hooks and loops of tension springs, the legs of torsion springs and the spring rate are not built.

For the flat springs that suit a 3D printer (spiral, serpentine, leaf and centering), with a rough stiffness, see [Printed spring](topic:printed-hardware#printed-spring) (in the lab).

## With Exact Solids

The {{ui:Helix}} is built by the Exact Solids kernel as it is. A {{ui:Coil}} is not: a sweep of the exact kernel along a helical spline gives a fitted spline surface, which is not exact (measured here: a six-turn spring came out 1.8 % light and took 15 seconds). PartCraft does not pass that off as exact: a part with a coil is built by the mesh kernel as a whole, and the status says so. Everything else in the part is then faceted too, until the coil is suppressed or deleted.

## Sweeping along a helix

A {{ui:Sweep}} can take a Helix as its path. Draw the profile (a square thread, a flat strip, a rail section) as one closed outline, make a Helix, then choose {{ui:Sweep}} with the Helix selected, or pick the Helix in the **Path** list of a Sweep (the list appears once the history holds a Helix). **Add**, **Cut** and **Intersect** work as for other sweeps, a tapered helix is followed, and the faces are named `.side`, `.start` and `.end` as a Coil's.

The profile is used where it is drawn. It must lie in a plane **through the helix axis**, all on one side of it, or in a plane **square to the helix at its start** (within 0.006 degrees). With a profile square to the start, each corner is carried along the screw to the plane through the axis, so the solid is the same screw surface; its two ends are flat in the plane through the axis, not square to the helix.

Twist and End scale do not apply to a helix and are hidden. **Orientation** offers **Fixed up** and a guide curve besides following the path; those two are built by Exact Solids along the helix (see [Sweep](topic:sweep-loft-draft)), with the profile drawn where the helix starts. Following the path, the sweep is built from the same screw motion as a Coil, by the mesh kernel: with Exact Solids on, a part with such a sweep is built by the mesh kernel as a whole and the status says why. The volume is exact for the profile polygon: area x 2 pi x centroid radius x turns when the plane holds the axis (the pitch does not change it). The facet loss is the Curves setting's, about 0.2 % on a square profile and under 1.5 % on a groove cut into a 64-sided cylinder (measured).

The file says version 48 when a sweep has a helix path; an older PartCraft refuses it rather than build the sweep along nothing. Not tested: profiles of several loops, more than a few hundred turns.

## Messages

| Message | What to do |
|---|---|
| "The turns of the coil would overlap: the pitch (…) must be larger than the wire or outline height" | Raise the pitch or thin the wire; turns that touch exactly cannot be built |
| "Closed ends need a pitch of at least … mm" | The pitch must be at least the wire diameter plus 0.02 mm: raise the pitch or thin the wire |
| "Closed ends need at least one active turn" | Raise the turns (or the height) or lower the closed turns |
| "The blend turns do not fit" | Raise the turns (or the height) or lower the blend turns |
| "The wire (…) is too thick for the helix radius (…)" | A wire cannot be wider across than twice the radius; raise the radius |
| "With this taper angle the helix shrinks to the axis before its end" | Lower the taper angle, the turns or the height |
| "Draw the coil outline in a plane that holds the helix axis, on one side of it" | Move the outline sketch to a plane through the axis |
| "This coil has too many turns for the Curves setting" | Lower the turns or the Curves setting |
| "The Helix this coil follows is not built" | Fix the Helix feature the coil points at |

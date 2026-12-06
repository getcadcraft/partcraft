---
title: Helix and Coil: springs and helical grooves
summary: Draw a helix as a reference curve (radius, pitch, turns or height, start angle, hand, taper), then sweep a round wire or a sketched outline round it with Coil to make a spring, a helical rib or a helical groove cut into a cylinder.
section: tasks
order: 63
keywords: helix, helical, coil, spring, compression spring, extension spring, wire, pitch, turns, handedness, left hand, right hand, conical spring, taper, helical groove, helical rib, screw, coil feature, sweep along a helix, reference curve
---

A **Helix** is a reference curve, like a plane or an axis: it makes no solid. A **Coil** turns a profile round an axis and raises it by one pitch a turn. A round wire makes a spring; the same coil set to **Cut** makes a helical groove in a cylinder. Both build on the mesh kernel, the default (see [The mesh kernel](topic:solid-kernels)).

## Make a helix

1. Choose {{ui:Helix}} in the Features group's reference tools (next to {{ui:Plane}}, {{ui:Axis}} and {{ui:Point}}). The helix appears in the view as a curve.
2. Set it in the right panel:

| Setting | What it does | Starts at |
|---|---|---|
| **Axis** | The line the helix winds round: a world axis, a reference axis or a plane's normal ([Reference planes, axes and points](topic:reference-geometry)), or a straight model edge picked with {{ui:Pick}} | World Z |
| **Start point** | The center of the first turn. Empty = on the axis | On the axis |
| **Radius (mm)** | Distance from the axis at the start | 10 |
| **Pitch (mm)** | How far one turn rises | 4 |
| **Length by** | Give the **Turns**, or the **Height (mm)** (turns are then height ÷ pitch) | Turns |
| **Start angle (deg)** | Where on the circle the helix starts, about the axis | 0 |
| **Hand** | **Right** (a normal screw) or **Left** | Right |
| **Taper angle (deg)** | Above 0 the radius grows by tan(angle) for every mm of height (a cone, as in a conical spring); below 0 it shrinks | 0 |

The panel says the turns, the height and the length along the curve. Click the curve in the view to select it. It is kept in the saved file, can be edited later, suppressed, moved and deleted like any feature, and an equation can drive its radius, pitch, turns, height, angle and taper (see [Equations](topic:equations-two-way)).

## Make a coil

1. Choose {{ui:Coil}} in the {{ui:More}} menu of the Features group. With a Helix selected (or one already in the history) the coil follows it; **Helix** in the panel switches between a Helix feature and the coil's **own** helix, which has the same settings as above.
2. Set the **Operation**: **Add** for a spring or rib, **Cut** for a groove, **Intersect**, or **New body** (not built on the mesh kernel yet).
3. Choose the **Profile**:
   - **Round wire** is a circle of the **Wire diameter (mm)**, centered on the helix.
   - **Sketch outline** is one closed outline from a sketch. Draw it in a plane that holds the axis (for a Z axis, the Front or Right plane), on one side of the axis; its radius and height are read from the drawing. PartCraft turns and raises it as drawn, so a trapezoid makes a square-thread rib and a triangle a V-groove. The start angle does not apply: the sketch is where the coil starts.

A spring with radius 10, pitch 4, 6 turns and a 2 mm wire is a coil of 1175 mm³ (π (1 mm)² times the 188.5 mm of wire is 1187; the difference is the facets). Add a coil to a body and the usual boolean joins it. A **Cut** coil on a 30 mm cylinder makes a helical groove; its two ends and its side are separate named faces ("Coil1 start face", "Coil1 end face").

The coil is a closed solid made straight from the screw motion, with as many sections a turn as the part's **Curves** setting (see [Features and their options](topic:features)), so a finer setting gives a smoother wire and a larger file. Its volume is the profile's area times 2π times its center's radius times the turns, less what the facets lose.

## With Exact Solids

The {{ui:Helix}} is built by the Exact Solids kernel as it is. A {{ui:Coil}} is not: a sweep of the exact kernel along a helical spline gives a fitted spline surface, which is not exact (measured here: a six-turn spring came out 1.8 % light and took 15 seconds). PartCraft does not pass that off as exact: a part with a coil is built by the mesh kernel as a whole, and the status says so. Everything else in the part is then faceted too, until the coil is suppressed or deleted.

## Sweeping along a helix

{{ui:Sweep}} follows sketch lines and arcs. It cannot follow a helix yet, so use a Coil for springs and helical grooves.

## Messages

| Message | What to do |
|---|---|
| "The turns of the coil would overlap: the pitch (…) must be larger than the wire or outline height" | Raise the pitch or thin the wire; turns that touch exactly cannot be built |
| "The wire (…) is too thick for the helix radius (…)" | A wire cannot be wider across than twice the radius; raise the radius |
| "With this taper angle the helix shrinks to the axis before its end" | Lower the taper angle, the turns or the height |
| "Draw the coil outline in a plane that holds the helix axis, on one side of it" | Move the outline sketch to a plane through the axis |
| "This coil has too many turns for the Curves setting" | Lower the turns or the Curves setting |
| "The Helix this coil follows is not built" | Fix the Helix feature the coil points at |

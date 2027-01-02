---
title: Features and their options
summary: Every feature in the toolbar with its settings, defaults and limits, from extrude to fillet, shell and imported STEP solids, the actions every feature shares, and the part settings.
section: reference
order: 30
keywords: references to re-pick, lost edge, lost face, split face, features, not built, extrude, cut, revolve, revolved cut, hole, counterbore, linear pattern, circular pattern, mirror, fillet, chamfer, shell, import, options, defaults, settings, resolution, curves, facets, suppress, rollback, under defined mark, over defined mark, sketch state in the history
---

Features are listed in the history in the order they were made and rebuilt top to bottom. Each one is named after its kind with a number: Sketch1, Extrude1, Revolve1, Hole1, LPattern1, CirPattern1, Mirror1, Fillet1, Chamfer1, Shell1, Imported1.

PartCraft builds every feature with the mesh kernel. Fillet and Chamfer work on straight edges between two flat faces, and Shell opens flat faces. Imported solids need an exact kernel, which this version does not have: they are not built yet, and their section below describes them as a part made in an earlier build keeps them. See [The mesh kernel](topic:solid-kernels) and [What is not built yet](topic:not-built-yet).

## Sketch

| Setting | Notes |
|---|---|
| Plane | Front, Top or Right plane, or a flat face. Shown, not changed: to move a sketch, make a new one |
| State | Fully defined, Under defined (with the degrees of freedom), Over defined, or Empty |
| Geometry, Relations | How many curves, points and relations |
| Driving dimensions | Every dimension of the sketch, editable |

Buttons: {{ui:Edit sketch}}, {{ui:Export as DXF}}.

## Extrude and Cut

{{ui:Extrude}} and {{ui:Cut}} make the same feature, starting with different settings.

| Setting | Choices | Extrude starts at | Cut starts at |
|---|---|---|---|
| Operation | Boss (add material), Cut (remove material), Intersect (keep the overlap), New body (needs the Exact Solids add-on), New part (Extrude, in a part opened from an assembly: [Extrude a new part](topic:build-assembly#extrude-a-new-part-from-a-part-you-are-editing)) | Boss | Cut |
| End | Blind (a depth), Mid-plane (both ways), Through all | Blind | Through all |
| Depth (mm) | Above 0, up to 1,000,000 | 10 | 10 |
| Reverse direction | Off / on | Off | Off |
| Twist (°) | −3600 to 3600: the outline turns from the sketch to the end ([how](topic:extrude-and-cut)); Blind and Mid-plane only (in the lab) | 0 | 0 |
| Direction | Square to the sketch, or Along a line: an axis, a line of an earlier sketch, a revolve axis or a straight edge; Depth is then along the line, or square to the sketch when "Depth square to the sketch" is ticked ([how](topic:extrude-and-cut)); Blind, Mid-plane, Through all, Up to a face, a vertex, the next face or an Offset (flat faces), no twist or taper (in the lab) | Square to the sketch | Square to the sketch |
| Start | From the sketch plane, Offset from the sketch plane (Start offset in mm, positive the way the feature runs), From a face or plane (flat, parallel to the sketch); depth and every end are measured from it | From the sketch plane | From the sketch plane |

- Profile: every closed loop of solid lines, circles and arcs in the sketch. Loops inside loops are holes.
- Through all works only for cuts. It reaches right through the part on the chosen side.
- A cut goes into the material, away from the sketch plane's outward side; Reverse flips it.

## Revolve and revolved cut

| Setting | Choices | Default |
|---|---|---|
| Operation | Boss, Cut | Boss ({{ui:Revolve}}), Cut ({{ui:More}} › {{ui:Revolved cut}}) |
| Angle (°) | Above 0, up to 360 | 360 |
| Axis | First centerline, any line or centerline of the sketch, or an axis feature lying in the sketch's plane (with a start offset, in the start plane) | First centerline |
| Start | From the sketch plane, or Offset from it (Start offset in mm, positive along the sketch's normal; the profile and its axis move together) | From the sketch plane |

- The profile must stay on one side of the axis. It may touch it.
- A revolve's axis can be used by Circular patterns and by assembly joints.

## Hole

| Setting | Choices | Default |
|---|---|---|
| Type | Simple, Counterbore | Simple |
| Diameter (mm) | Above 0 | 6 |
| Through all | On / off | On |
| Depth (mm) | When Through all is off | 10 |
| Counterbore ⌀ | Wider than the hole | 11 |
| Counterbore depth | Shallower than a blind hole | 6 |
| Reverse direction | Off / on | Off |

- One hole at every loose point of the sketch (points made with the Point tool). The panel shows how many.
- Holes drill square to the sketch plane, into the material.
- Each hole's axis can be used by assembly joints ("Hole1, hole 2").

## Linear pattern

| Setting | Choices | Default |
|---|---|---|
| Features to copy | Any solid features above it | The selected feature, else the last solid feature |
| Direction | X axis, Y axis, Z axis; a line of an earlier sketch; the axis of a revolve; a picked edge | X axis (or the edge picked when you added it) |
| Spacing (mm) | Any number | 20 |
| Count | 1 to 1000, including the original | 3 |
| Reverse direction | Off / on | Off |

## Circular pattern

| Setting | Choices | Default |
|---|---|---|
| Features to copy | As for Linear | As for Linear |
| Axis | As for Direction above | The last revolve's axis, else the Y axis (or the edge picked) |
| Angle (°) | Above 0, up to 360. 360 spaces the copies equally all round; less spreads them over the angle | 360 |
| Count | 1 to 1000, including the original | 6 |
| Reverse direction | Off / on | Off |

## Mirror

| Setting | Choices | Default |
|---|---|---|
| Mirror | The whole body (as built so far), or chosen features | The selected feature, else the whole body |
| Mirror plane | Front, Top or Right plane; a flat face | Right plane, or the flat face picked when you added it |

## Fillet and Chamfer

In this version the mesh kernel builds them on straight edges between two flat faces (outside or inside corners) and, in the lab, on [full round rims](topic:fillet-chamfer-shell#round-rims) and along an [edge in several pieces](topic:fillet-chamfer-shell#edges-in-several-pieces), with one radius. Another curved edge is refused with the reason; where rounded edges meet at a corner they are mitered, and the feature warns "Fillet by the mesh kernel: where rounded edges meet they are mitered, not blended." Chamfer types (equal distance, two distances, distance and angle, with **Flip sides**) all work. Where three or more chamfered edges meet, [choose a mitred or a flat corner](topic:fillet-chamfer-shell#where-chamfered-edges-meet) (in the lab). See [Round, bevel and hollow](topic:fillet-chamfer-shell).

| Setting | Choices | Default |
|---|---|---|
| Size by (Fillet) | Radius, or Width (the distance straight across each round) | Radius |
| Full round (Fillet) | Ticked: click the faces to round; each becomes a round that touches it and the flat faces beside it (half round, cylinder or cone), or the rim of a tube (torus), radius worked out ([how](topic:fillet-chamfer-shell#full-round); in the lab) | Off |
| Radius (mm) (Fillet) | Above 0 | 2 |
| Width (mm) (Fillet, sized by width) | Above 0; faces at most 170° apart | The width the radius gives at a square corner |
| Distance (mm) (Chamfer) | Above 0, the same on both faces | 1 |
| Edges | The picked edges, each listed by the two faces it joins ("Extrude1 end face × Extrude1 side"), with **Remove** | The edges picked when you added it |
| Whole edge (in the lab) | Ticked: one pick takes the [rest of the same edge](topic:fillet-chamfer-shell#edges-in-several-pieces) too | Ticked for a new feature; off in a part saved before it |

- Pick edges before choosing the button ({{key:Shift}}+click for several), or choose it with nothing picked and click edges afterwards.
- {{ui:Pick edges}} (or double-click the feature) changes the edges.
- Edges are kept by the two faces they join, so they survive size changes upstream.

### When a cut or a join splits a face

In the lab. A slot cut across a face leaves two pieces of it. A fillet or chamfer (or any step that picks a face or an edge) stays on the piece you picked: each piece is known by the faces of the later step that border it, not by where it is, so you can widen the part or move the slot, even past the middle. The same holds after a second cut splits a piece again. Pieces bordered by the very same faces are numbered by their place on the face. With **Whole edge** ticked, a new fillet or chamfer still carries on along the other pieces of the same edge; clear it to keep to the one you picked. This works with the mesh kernel and with Exact Solids.

A part saved earlier opens and builds as before: a pick without this record goes to the nearest face or edge of the same name, and records its piece when it sits exactly on it. A part that holds such a record needs this PartCraft version or a newer one.

### References to re-pick

In the lab. When the piece or the face a step points at is gone (you deleted the slot, say), the step is not moved somewhere else by guess. The step shows an error in the tree and is listed under it in {{ui:References to re-pick}}, with the faces or edges that could take its place. Point at a choice to see it in the model, then click it: the step takes it, as one undo step. Or click the step's name and edit it.

## Shell

The mesh kernel builds it. Only flat faces can be opened ("Shell: in this version it opens flat faces only (the mesh kernel builds it)."); walls of different thicknesses are not built yet. See [Round, bevel and hollow](topic:fillet-chamfer-shell).

| Setting | Choices | Default |
|---|---|---|
| Wall (mm) | Above 0 | 2 |
| Walls grow outward (the faces stay inside) | Off: walls go inward. On: walls go outward | Off |
| Open faces | The faces removed, at least one, with **Remove** | The faces picked when you added it |

{{ui:Pick faces}} changes the open faces.

## Imported solid

Made by opening a STEP, STL, OBJ or 3MF file: a solid body of triangles with no history of its own ([Open a STEP file](topic:import-step), [Open an STL, OBJ or 3MF](topic:open-meshes)). It shows the file it came from and what the import repaired; **Units in the file**, **Up in the file** and **Use it to** stay editable. A STEP solid imported by an older build that had the exact kernel stays in the history marked as not built; open the STEP file again to bring it in as triangles.

| Setting | Choices | Default |
|---|---|---|
| Up in the file | Z up (most CAD), Y up | Z up |

Patterns and mirrors can copy an imported solid, but not a fillet, chamfer or shell.

## Helix and Coil

{{ui:Helix}} is a reference curve (axis, start point, radius, pitch, turns or height, start angle, hand, taper); {{ui:Coil}} sweeps a round wire or a sketched outline round a helix: a spring, a rib, or with **Cut** a helical groove. Both are built by the mesh kernel; a part with a coil stays on it when Exact Solids is on. See [Helix and Coil](topic:helix-and-coil).

## Ready shapes

{{ui:Box}}, {{ui:Cylinder}}, {{ui:Cone}}, {{ui:Sphere}}, {{ui:Torus}}, {{ui:Tube}}, {{ui:Pyramid}}, {{ui:Wedge}} and {{ui:Ellipsoid}} (Features, More) make a solid from typed sizes, placed on a plane or a flat face without a sketch, with Add, Cut or Intersect. Round shapes follow the Curves setting. See [Ready shapes](topic:ready-shapes).

## Solid from outlines

{{ui:Solid from outlines}} (Features, More) makes a body from two or three closed sketches on different planes: each is extruded both ways through the others and the body is where they overlap. Join, Cut, Intersect or New body. See [Solid from outlines](topic:outlines).

## Dome

{{ui:Dome}} (Features, More) raises a dome on each picked flat face from a typed height, or sinks a dish with a negative height; Round or Flat-topped. See [Dome](topic:dome).

## Move face

{{ui:Move face}} (Features, More) moves the picked flat face by a distance, straight out of the face, along an axis or along a straight edge, and the walls beside it follow. It works on an opened STEP solid too. See [Move face](topic:move-face).

## Offset face and Merge faces

{{ui:Offset face}} (Features, More, or right click a face) moves one or more flat faces, the round wall of a hole or boss, or a whole cone, ball or ring, in or out, each along its own direction, and extends or shortens the walls beside them on their own planes. See [Offset face](topic:offset-face). {{ui:Merge faces}} makes touching faces that lie on one surface (a plane, cylinder, cone, sphere or torus) into one face, so the seam line goes. See [Merge faces](topic:merge-faces).

## Split face

{{ui:Split face}} (Features, More) cuts a flat face into two faces with a plane, the plane of another face or a sketched line. The solid does not change. See [Split face](topic:split-face).

## Resize hole or boss

{{ui:Resize hole or boss}} (Features, More) gives the picked hole or round boss a new diameter, or moves it on its face by typing or by dragging its rim, on an opened STEP solid too. See [Resize hole or boss](topic:resize-hole).

## Scale face

{{ui:Scale face}} (Features, More) makes the picked flat face larger or smaller in place, uniformly or along one direction, and the walls beside it follow. See [Scale face](topic:scale-face).

## Deform

{{ui:Deform}} (Features, More) twists, tapers, bends, bulges or stretches the whole body between two limits along an axis, as one step you can edit, suppress and drive from a parameter. See [Deform](topic:deform).

{{ui:Box and lid}} and {{ui:Lid from opening}} (Features, More) make a box with a lid that fits from typed sizes, or a lid from the picked rim of an open part, as a second piece beside it, in plug, cap, both-walls and flat styles with a tight, normal or loose fit. See [Box and lid](topic:box-and-lid).

{{ui:Cutter from outline}} (Features, More) makes a printable cutter from the closed outlines of a sketch: a thin wall with a sharp edge on a flat rim, with bridges that hold inner shapes such as the eyes of a face. See [Cutter from outline](topic:cutter-from-outline).

{{ui:Standoff}}, {{ui:Snap clip}} and {{ui:Hinge}} (Features, More, Printed hardware) make a standoff, a cantilever snap clip with its strain worked out, and a two-leaf hinge (separate pin or printed in place) from typed sizes, as features you can edit later. See [Printed hardware](topic:printed-hardware).

{{ui:Cell grid}} (Pattern, and the Features toolbar group) fills a sketch outline or a flat face with round, square, hexagonal or slot cells and cuts them through the part in one step, for vents, grilles and lightening. See [Cell grid](topic:cell-grid).

## Defeature

Removes picked faces, or every hole, boss, pocket, fillet and chamfer under a size, and closes the gap so the solid stays closed. It works on a STEP solid you opened and on your own parts, and is built by the mesh kernel (with Exact Solids on the part falls back to it, and says so). See [Defeature](topic:defeature).

## Corner relief

Cuts a round hole (dogbone or T-bone) into each inside corner of a pocket or cut-out, through its depth, so a square part fits. It is a feature in the history and follows the pocket when you change it; for the toolpath alone use **Corner reliefs** on a Manufacture operation. Built by the mesh kernel (with Exact Solids on the part falls back to it, and says so). See [Corner relief](topic:corner-relief).

## Emboss

{{ui:Emboss}} (Features, More) raises or sinks a sketch's closed shapes and text out of or into a face: projected on a flat face, wrapped round a cylinder or a cone with lengths kept along the surface. Built by the mesh kernel (with Exact Solids on the part falls back to it, and says so). See [Emboss and engrave](topic:emboss).

## Slide-in pocket

{{ui:Slide-in pocket}} (Features, More) cuts the pocket for a chosen body and the slot it slides in through, with a gap. See [Bodies](topic:bodies#slide-in-pocket).

## QR code

{{ui:QR code on a face…}} (Features, More) puts a scannable code for a text or a link on a flat face, raised or cut, and refuses one whose squares are too small to print. See [QR code on a part](topic:qr-code).

## Braille

{{ui:Braille on a face…}} (Features, More) writes typed text as raised uncontracted braille dots on a flat face, with an optional backing plate. See [Braille on a part](topic:braille).

## Gears and knurl

{{ui:Spur gear}}, {{ui:Helical gear}}, {{ui:Herringbone gear}}, {{ui:Ring gear}} and {{ui:Rack}} (Features, More) make a toothed solid from a module, a tooth count and a pressure angle, with involute teeth, backlash, a bore and a face width. {{ui:Knurl}} cuts straight or diamond grooves round a picked shaft. Built by the mesh kernel (with Exact Solids on the part falls back to it, and says so). See [Gears and knurl](topic:gear-and-knurl).

## Script feature

A script can be one step of the history, with a dialog made from the values it declares: [Script feature](topic:script-feature).

## Features from add-ons

Some add-ons bring feature types of their own. You make one with the add-on's own button. It sits in the history like any other feature: it is rebuilt with the part, its settings are on the right, and it can be suppressed, rolled back, moved, renamed, patterned and deleted, with Undo for each change. A feature that reads a sketch has a **Sketch** box and follows that sketch and the face it sits on. A feature may also take **faces, edges or corners** of the part as inputs: its box lists what is picked, **Pick in the view** lets you click them in the 3D view (click the button again when you are done) and **Clear** empties it. What you pick is remembered by name, not by position, so the feature follows an edit above it: make the plate deeper and a rod on its edge or a pad on its face moves with it. A name that no longer exists, for example when the feature that made the face is suppressed, shows as **not found any more** and the feature says so; bring that feature back and it finds its edge again, with nothing to pick. A feature can only use what an earlier feature made. A part that holds such an input is saved as a newer file version, and PartCraft 0.12 says it is too new instead of dropping the picks. The mesh kernel builds these features, so curved faces are made of flat facets. With the Exact Solids add-on on, a part that holds one is built by the mesh kernel, and the status line says so.

The part keeps the feature's settings and the shape it last built. When the add-on is not added or is switched off, the part still opens, builds and saves, and the feature is marked **add-on missing** in the history. Its settings are shown but cannot be changed. You can still suppress, move, rename or delete it. If its sketch changes while the add-on is away, the stored shape stays as it was and the feature says it may be out of date. Add the add-on again and the feature is built from your sketch and settings. A feature made by a newer version of an add-on is marked **newer add-on** and is treated the same way. A part with such a feature does not open in an older PartCraft, which says the file is newer.

## What every feature has

At the bottom of each feature's panel:

| Button | Does |
|---|---|
| {{ui:Suppress}} / {{ui:Unsuppress}} | Switch it off or on. Features that need it are not built while it is off |
| {{ui:Roll back to here}} | Build only the features above this one. New features go in at the rollback bar |
| {{ui:Move up}} / {{ui:Move down}} | Reorder, when nothing it uses would end up below it. Grayed with the reason otherwise |
| {{ui:Delete}} | Delete it, and (after asking) every feature that uses it |
| Name | Rename it (up to 60 characters) |

Features with a sketch also list **Sketch dimensions**, editable in place.

## States in the history

| State | Shown as | Meaning |
|---|---|---|
| Built | Normal | All well |
| Warning | ⚠ | Built, with something to check: "Over defined: 1 relation is not needed." or "Nothing is left of the part after this." |
| Error | ⚠ error, red | Could not be built; the message says why |
| Not built | ⚠ not built | Needs a feature that failed, is suppressed or rolled back, or needs an exact kernel, which this version does not have ("Patch: not built yet. …"), or needs the Exact Solids add-on ("Sweep needs Exact Solids. …") |
| Suppressed | off | Switched off |
| Rolled back | grayed, below the rollback bar | Not built until you roll forward |

In the lab, a sketch that is not fully defined also has a mark before its name: **(−)** when it is under defined (it can still move) and **(+)** when it is over defined. Point at the row to read the state and, for an under defined sketch, how many degrees of freedom are left. The mark goes when the sketch is fully defined. To hide the marks, clear **Mark sketches that are not fully defined** in Settings, under Sketching.

## Part settings

Click empty space so nothing is selected. The right panel shows **Part**:

- **Name**: the part's name, used for file names and the drawing's title block (up to 120 characters).
- **Curves**: see below.

### Curves resolution

The mesh kernel builds the solid itself from flat facets, so the view, STL, 3MF, the faceted STEP, the volume and the drawing views all follow **Curves**: how many facets per full turn.

| Setting | Facets per turn | Volume of a round shape |
|---|---|---|
| Coarse (32 per turn) | 32 | About 0.64 % under the true value |
| Normal (64 per turn) | 64 | About 0.16 % under (the default) |
| Fine (128 per turn) | 128 | About 0.04 % under |
| Very fine (256 per turn) | 256 | About 0.01 % under |

Finer curves give smoother exports and views, and slower rebuilds. The setting is saved in the part file.

## Not built yet

Variable-radius fillets, fillets and chamfers on curved edges other than full round rims, shells opening curved faces, draft on curved faces, STEP solids with exact curved faces, and references on the solid's faces and edges need an exact kernel, which this version does not have. Sweep, Loft and Rib are built with the Exact Solids add-on on ([Sweep, loft and draft](topic:sweep-loft-draft)). See [What is not built yet](topic:not-built-yet).

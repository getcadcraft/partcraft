---
title: Defeature: remove holes, bosses, fillets and chamfers
summary: Take small features off a solid before simulation, a drawing or a quote. Pick faces to remove, or let Defeature find every hole, boss, pocket, fillet and chamfer under a size you type. The gap is closed and the solid stays closed. Works on a STEP solid you opened and on your own parts.
section: tasks
order: 64
keywords: replace a round, change fillet radius, fillet to chamfer, imported fillet, edit round, defeature, defeaturing, simplify, simplification, remove holes, remove fillets, remove chamfers, remove bosses, fill hole, heal, imported STEP, vendor part, simulation, small features, suppress features, unfillet
---

**Defeature** is a feature in the history, like Fillet or Shell. It removes faces from the solid and closes the gap, so the part stays one closed solid. Use it to simplify a vendor part you opened from STEP ([Open a STEP file](topic:import-step)) for a simulation or a drawing, or to see your own part without its small details.

Because it is a feature, you can edit it, suppress it (the details come back), move it or delete it, and Undo works for each change.

## Make one

1. Choose {{ui:Defeature}} in the Features group (the Dress group in the ribbon, under More).
2. In the panel, switch on **Also find features up to a size**, type the **Largest size (mm)**, and tick the kinds to remove: **Holes**, **Bosses and pockets**, **Fillets**, **Chamfers**.
3. Or pick faces yourself: {{ui:Pick faces}}, click the faces in the view, then {{ui:Done picking}}. A picked face is removed whatever its size.

The panel says what it removed ("Removed (3): hole, hole, fillet 4") and what it left alone, with the reason.

## What counts as small

| Kind | Size is | Removed as |
|---|---|---|
| Hole | its diameter | The round wall with its bottom, counterbore and countersink as one hole: through, blind, stepped, conical. |
| Fillet | its radius | A rounded edge between two flat faces, convex or concave. |
| Chamfer | its width | A flat bevel between two flat faces. |
| Boss or pocket | the narrower side of its faces | The walls and top of a raised block or round boss, or the walls and floor of a flat-sided pocket, when they sit on a flat face. |

A counterbore or countersink wider than the limit stays, and the hole below it is filled up to it (a countersink cone that stays also keeps the hole under it: that is refused, with the reason).

A size limit that is bigger than the part's own walls would count the part itself as small. If removing something would take away most of the part, it is refused.

## What it will not remove

Each of these is left alone and says why:

- A hole, boss or pocket whose edge does not lie in the plane of one flat face around it (a hole that starts on a curved or slanted face).
- A fillet or chamfer whose two neighbors are not flat, whose ends do not run into flat faces (a fillet that meets another fillet, a rounded corner, a vertex blend), or whose neighbors are parallel.
- Any face with no name, or a face type it cannot rebuild.

Rounded edges that run into each other, such as every edge of a box rounded, are refused.

## How it is made, and what stays stable

The faces are cut out of the solid's triangles and the gap is closed exactly: a hole is capped flat, a fillet is closed by extending its two neighbors until they meet. No boolean is used, so no sliver faces are left. The flat face a hole was in is one face again and keeps its name. Faces you pick are remembered by name and position, so the feature follows edits above it.

On a STEP solid the round faces are the file's true cylinders, cones and spheres, so a hole is found as a hole, not as a ring of facets. The volume after removing every hole, boss, pocket, fillet and chamfer of a plain plate is the plate's volume (checked: 100 x 60 x 10 mm = 60,000 mm3).

To get the middle surface of a thin-walled part, see [Midsurface](topic:midsurface).

## Replace a round

**Replace a round** changes the radius of one rounded edge, or puts a chamfer or a new round in its place, without touching the rest of the part. It works on a STEP solid you opened, which has no history, and on a part you built: one edge of a Fillet step that rounds four can get its own size while the step stays as it is.

1. Choose {{ui:Replace a round}} in the Features group (the Dress group in the ribbon, under More).
2. Click a rounded or chamfered face, or an edge along its side. Click it again to drop it. The panel says what it found, such as "found fillet 3 mm".
3. Choose the **Kind** (Fillet or Chamfer) and type the **Radius** or **Distance**. It takes units, expressions and parameter names.
4. {{ui:Done picking}}.

The history lists the step as Reblend, with its new size beside it: R 6 for a radius of 6, C 2 for a chamfer of 2.

One step has one kind and one size for all its faces; use a second step for another size. The step closes each picked round to the sharp edge it replaced and then cuts the new round or chamfer there, so the new face belongs to this step and later steps can use it. Undo, a later change of the size, suppressing the step and saving all work as for any feature.

It takes a plain straight round or chamfer between two flat faces whose ends run into flat faces, the same kind Defeature removes. It changes nothing and says why when a round runs into another round at a corner, when the faces beside it are not flat, when the picked face is not a round or chamfer, or when the new size does not fit on the faces beside it. On an opened file a flat face counts as a chamfer only when it is narrower than the two faces it leans between. Replace a round is built by the mesh kernel; a part that has one stays on it when Exact Solids is on. A part with this step is saved as a newer file version, so an older PartCraft says the file is newer.

## Repeating a feature instead

To make more of a hole, pocket, boss or rib rather than remove it, see [Repeat picked faces](topic:patterns-mirror#repeat-picked-faces).

A picked rib between a floor and a wall can be removed too: each part of its outline is filled flat in its own face.

## Exact Solids

Defeature is built by the mesh kernel. The Exact Solids add-on cannot remove faces and heal the solid, so a part with a Defeature is built by the mesh kernel as a whole, and the status line says so. It is never passed off as exact.

## Files

A part with a Defeature is saved as file version 8; PartCraft 0.12 says the file is newer instead of dropping the feature.

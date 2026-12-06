---
title: Defeature: remove holes, bosses, fillets and chamfers
summary: Take small features off a solid before simulation, a drawing or a quote. Pick faces to remove, or let Defeature find every hole, boss, pocket, fillet and chamfer under a size you type. The gap is closed and the solid stays closed. Works on a STEP solid you opened and on your own parts.
section: tasks
order: 64
keywords: defeature, defeaturing, simplify, simplification, remove holes, remove fillets, remove chamfers, remove bosses, fill hole, heal, imported STEP, vendor part, simulation, small features, suppress features, unfillet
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

## Exact Solids

Defeature is built by the mesh kernel. The Exact Solids add-on cannot remove faces and heal the solid, so a part with a Defeature is built by the mesh kernel as a whole, and the status line says so. It is never passed off as exact.

## Files

A part with a Defeature is saved as file version 8; PartCraft 0.12 says the file is newer instead of dropping the feature.

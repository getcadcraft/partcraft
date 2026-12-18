---
title: Merge faces: remove the seam between faces on one surface
summary: Touching faces that lie on one surface (a plane, cylinder, cone, sphere or torus) become one face, so the seam line goes. Picked faces, all faces of a body, or all faces of the part. A step in the history.
section: tasks
order: 72
keywords: merge faces, combine faces, remove seam, remove edge line, split face, split hole, half cylinder, curved face, coplanar, one face, imported solid, step, clean up
---

A part can carry a **seam**: a line between two faces that lie on one surface, for instance where two boxes meet, or in a file from another program that writes a hole or a bend in two halves. **Merge faces** makes them one face. The seam line goes, the face is picked (and, when flat, sketched on) as one, and the shape of the solid does not change.

## Worked example

1. Start a part and add two boxes side by side with the same height (**More**, Ready shapes, {{ui:Box}}): one 30 long, one 10 long placed 30 along.
2. Click one top face and Shift-click the other, then open **More** in the Features group and choose {{ui:Merge faces}}. You can also right click a face and choose it from the menu.
3. The line on the top is gone. Click the top and choose **Extrude from it**: the sketch takes the whole outline.
4. One Undo brings the seam back.

## An opened STEP file

1. Open the file, then choose **More** in the Features group and {{ui:Merge faces}} with nothing picked. {{ui:All faces of the body picked (of the part, when nothing is picked)}} is on.
2. Flat panels, cylinders, cones, spheres and tori that were written in pieces become one face each. The step says how many faces went into how many.
3. A sheet metal part whose bend was written in pieces then converts and lays flat with the whole bend: choose {{ui:Merge faces}} before {{ui:Convert to sheet metal}}.

Two pieces count as one surface when they agree within the accuracy the STEP file states for itself (at least the accuracy of the stored points, and never more than a thousandth of the part's size). Files without surfaces, such as STL, keep their flat faces merged only. An imported part that was saved without its file's accuracy figure gets it when you open the STEP file again. This is in the lab build.

## Which faces it takes

| You picked | What is merged |
|---|---|
| Two or more faces | Those faces, where they lie on one surface and touch along an edge |
| One face | Every such group on the body that face belongs to |
| Nothing | Every such group on the part |

The checkbox {{ui:All faces of the body picked (of the part, when nothing is picked)}} in Properties switches between the picked faces and all the seams.

## What follows and what is refused

- The merged face keeps the name of its largest piece. A later step that pointed at one of the other names finds the merged face.
- Refused in words: faces on different surfaces, faces on one surface that do not touch along an edge, and free-form (spline) or thread faces.
- A hole's wall and the outside of a pin on the same cylinder look opposite ways and are never one face.
- With the Exact Solids add-on on, this step is built by the default kernel and the history says so.

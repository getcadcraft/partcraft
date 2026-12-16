---
title: Solid from outlines: a body from its front, side and top outlines
summary: Pick two or three closed sketches on different planes. Each is extruded both ways through the others and the body is where they all overlap, with no lengths to work out. Join, Cut, Intersect or New body.
section: tasks
order: 69
keywords: solid from outlines, silhouette, outlines, front side top, three views, orthographic views, intersection of extrusions, extrude through, cone, wedge, sketch on two planes, body from views
---

**Solid from outlines** is a feature in the history. You draw the outline of the part as seen from two or three directions, each in its own closed sketch on its own plane, and PartCraft makes the body that fits all of them: each outline is extruded both ways along its plane's normal, and the result is what the extrusions have in common.

Nothing has to be measured: the extrusion of each sketch is made long enough on both sides to cover the others (the farthest corner of any outline from its plane, plus 1 % and 1 mm).

## Worked example: a round wedge

1. Draw a circle of diameter 20 on the Top plane, centred on the origin.
2. Draw a triangle on the Front plane: base from -10 to 10 on the plane's horizontal, apex 15 up.
3. Click {{ui:Solid from outlines}} (Features, More). The newest sketches are taken; select two or three sketches first to choose them yourself.
4. A body appears that is round seen from above and triangular seen from the front. It is already in the model: change the picks in the Properties panel and it follows.
5. Draw a rectangle on the Right plane and pick it as **Outline 3**: the body is trimmed to it.
6. Change the circle's diameter: the body follows. Undo and Redo treat each change as one step.

## Settings

| Setting | Notes |
|---|---|
| Outline 1, 2, 3 | The closed sketches. The third is optional. Each must be built before this feature in the history |
| Operation | **Add** (join with the part), **Cut**, **Intersect** with the part, or **New body** |

The panel shows the number of outlines and the volume of the solid made.

## What PartCraft refuses

The message names the sketch:

- A sketch that is not a closed outline.
- Two sketches on parallel planes (they never cross).
- Outlines whose extrusions do not overlap: no solid is left.
- The same sketch picked twice, or fewer than two or more than three sketches.

## Kernels

Both kernels build this feature, with any of the three outlines. With Exact Solids on, the body is made exactly: each outline is pushed through the others and what they share keeps true circles and flat faces. A sketch that holds two or more separate shapes is still built by the mesh kernel, and then the whole part is, and the app says so. On the mesh kernel, curved outlines are faceted by the Curves setting.

## Not covered

More than three outlines, and smoothing between the views. Planes that are not square to each other build, but are less tested. The assistant can make the feature from sketch names (tool `outlines_make`).

See also [Reference pictures](topic:reference-pictures), the usual start: draw each outline over a picture of that view.

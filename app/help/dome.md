---
title: Dome: raise a dome on a flat face, or sink a dish
summary: Pick a flat face, type a height, and the face bulges into a dome that starts on its edges. A negative height sinks a dish. Round or flat-topped, one dome per picked face, faces with holes keep the holes open.
section: tasks
order: 68
keywords: dome, dish, bulge, button, push button, bottle bottom, crown, cap, curved top, pillow, dimple, concave, convex, flat face, height, flat-topped
---

A **Dome** is a feature in the history, like Fillet or Shell. You pick one or more flat faces and type a height. Each face bulges into a dome that starts on the face's own edges and rises along the face's outward direction. A negative height does the opposite: it sinks a **dish** into the part.

Use it for the top of a push button, the bottom of a bottle, a knob, or a pillow-shaped lid.

## Worked example: a button with a domed top

1. Start a part with a cylinder of diameter 20 and height 10 (**More**, Ready shapes, {{ui:Cylinder}}).
2. Click the flat top of the cylinder, then open **More** in the Features group and choose {{ui:Dome}}.
3. In the Properties panel set **Height** to 3. The top becomes a flattened dome 3 mm high, and the panel shows the volume added.
4. Set **Height** to 10, the radius: the dome is a hemisphere.
5. Set **Height** to -3: the dome turns into a dish, and the panel shows the smallest wall left under it.

## Settings

| Setting | Notes |
|---|---|
| Faces | The flat faces to dome. Click a face first, or add faces to the list while the feature is selected |
| Height | In mm, above 0 for a dome, below 0 for a dish. Takes a parameter or an equation |
| Shape | **Round**: curved all the way to the top. **Flat-topped**: the middle of the face stays flat at the height |
| Flat top | Flat-topped only: the share of the face (0 to 0.9) that stays flat. 0.5 keeps the middle half flat. Takes a parameter or an equation |

The height of the dome over a point of the face depends on how far the point is from the nearest edge of the face, compared with the largest such distance on that face. On a circular face this gives a half ellipsoid: a hemisphere when the height equals the radius. On a rectangle it gives a pillow whose crest runs along the middle. Where the face has a hole, the dome starts on the hole's edge as well, and the hole stays open.

The panel shows, for each face, the height, the volume added or removed and, for a dish, the **smallest wall left**.

## What PartCraft refuses

- A face that is not flat: the message names the face.
- A height of 0.
- A dish deeper than the part under the face: the message gives the thickness of the part there. A dish that still leaves a wall is built.

## Curves and files

The dome is built from flat facets like every curve in the mesh kernel, so the volume follows the **Curves** setting (at 64, a hemisphere on a cylinder of diameter 20 is about 0.4 % under the exact value). Raise Curves for a finer dome.

With the Exact Solids add-on on, a part with a Dome is built by the mesh kernel as a whole, and the status chip says so; it is never called exact. A part with a Dome saves as file version 8: older PartCraft versions refuse it rather than leave it out.

Each dome face is named after the face it came from, so a later feature can refer to it. A Dome goes on flat faces; a dome that follows a curved face is not available.

To make a dome of your own that stands on a plane (a slice of a sphere or half an ellipsoid, set by its diameter and height) and not on a face, use the Dome shape: see [Ready shapes](topic:ready-shapes).

---
title: Scale face: make a flat face larger or smaller in place
summary: Pick a flat face, type a factor, and the face grows or shrinks in its own plane while the walls beside it lean to follow. Uniform, or along one direction only. A step in the history you can edit, suppress and drive from a parameter.
section: tasks
order: 69
keywords: scale face, pinch, taper, narrow, widen, shrink, grow, face size, lean walls, funnel, frustum, flat face, factor, in place, resize face
---

**Scale face** is a feature in the history, like Fillet or Dome. You pick one flat face and type a factor. The face is scaled in its own plane about its middle (the centre of area of its outline), and the walls beside it lean in or out because they share the face's edges. Nothing is redrawn: change the factor later and the part rebuilds.

Use it to pinch the top of a box, to taper a cylinder into a cone frustum, or to flare an opening.

## Worked example: a box with a narrower top

1. Start a part with a box 40 long, 40 wide and 20 high (**More**, Ready shapes, {{ui:Box}}).
2. Click the flat top of the box, then open **More** in the Features group and choose {{ui:Scale face}}.
3. In the Properties panel set **Factor** to 0.5. The top becomes 20 by 20 in the middle and the four walls lean in. The panel shows the part's volume: 18 666.67 mm³ (it was 32 000).
4. Set **Scale** to **One direction**, **Direction** to X axis, **Factor** to 0.5: the top is 20 by 40, the two walls across X lean and the other two stay upright.
5. Change the factor to 0.8, suppress the step, unsuppress it, delete it: each rebuilds the part, and Undo and Redo step through them.

On a cylinder of diameter 30 and height 20, a factor of 0.5 on the top makes a frustum with a top diameter of 15, and 2 makes a funnel. The round wall becomes a cone.

## Settings

| Setting | Notes |
|---|---|
| Face | The flat face to scale. Click a face first, or choose another while the feature is selected. One face a step |
| Scale | **Uniform**: the same in every direction of the face. **One direction**: along one axis of the model only |
| Factor | The new size over the old, along the face. 1 leaves it, 0.5 halves it, 2 doubles it. Above 0. Takes a parameter or an equation |
| Direction | One direction only: the X, Y or Z axis. Its part in the face's plane is used; an axis pointing straight out of the face is refused |
| Factor across | One direction only: the factor across the direction. 1 leaves that size alone. Takes a parameter or an equation |

## What follows and what is refused

- Only the points of the picked face move. A second flat face in the same plane elsewhere on the part stays where it is.
- The scaled face keeps its name and stays a flat face. A flat wall stays flat with a new slope; a round wall (cylinder or cone) becomes a cone when the face is scaled the same every way about a point on its axis; anything else becomes a plain curved face. Sketches and later steps on these faces find them by name.
- Refused in words: a face that is not flat, a factor of zero or below, a direction pointing straight out of the face, and a result that turns a wall inside out, cuts through itself, or is not a valid solid.
- With the Exact Solids add-on on, this step is built by the default kernel and the history says so.

Not built: scaling several faces in one step, a drag handle on the face, a direction taken from a picked edge, and a twist of the face. Faces with holes, walls curved in two directions, and parts with more than 5 000 faces are not tested yet.

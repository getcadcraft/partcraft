---
title: Scale face: make a flat face larger or smaller in place
summary: Pick a flat face, a round wall or the end ring of a tube, type a factor, and it grows or shrinks while the walls beside it follow. A step in the history you can edit, suppress and drive from a parameter.
section: tasks
order: 69
keywords: scale face, hole bigger, flare, taper a boss, oval, tube end, round wall, pinch, taper, narrow, widen, shrink, grow, face size, lean walls, funnel, frustum, flat face, factor, in place, resize face
---

**Scale face** is a feature in the history, like Fillet or Dome. You pick one flat face (or a round wall, below) and type a factor. A flat face is scaled in its own plane about its middle (the centre of area of its outline), and the walls beside it lean in or out because they share the face's edges. Nothing is redrawn: change the factor later and the part rebuilds.

Use it to pinch the top of a box, to taper a cylinder into a cone frustum, or to flare an opening.

## Worked example: a box with a narrower top

1. Start a part with a box 40 long, 40 wide and 20 high (**More**, Ready shapes, {{ui:Box}}).
2. Click the flat top of the box, then open **More** in the Features group and choose {{ui:Scale face}}.
3. In the Properties panel set **Factor** to 0.5. The top becomes 20 by 20 in the middle and the four walls lean in. The panel shows the part's volume: 18 666.67 mm³ (it was 32 000).
4. Set **Scale** to **One direction**, **Direction** to X axis, **Factor** to 0.5: the top is 20 by 40, the two walls across X lean and the other two stay upright.
5. Change the factor to 0.8, suppress the step, unsuppress it, delete it: each rebuilds the part, and Undo and Redo step through them.

On a cylinder of diameter 30 and height 20, a factor of 0.5 on the top makes a frustum with a top diameter of 15, and 2 makes a funnel. The round wall becomes a cone.

## Round walls, rims and tube ends

Pick the round wall of a hole, a boss, a pin or a tube (the whole way round) and choose {{ui:Scale face}}. The factor works about the wall's axis: a radius r becomes factor times r. The faces at the two ends stay flat where they are and their outlines follow.

1. Start with a plate 60 by 40 and 10 high with a 10 mm hole through it. Click the wall of the hole, then **More** in the Features group, {{ui:Scale face}}.
2. Set **Factor** to 1.5: the hole is 15 mm. It is still a cylinder and keeps its name.
3. Set **Ends** to the top rim (**One rim: the +Y end**) and **Factor** to 2: the top of the hole is 20 mm, the bottom stays 10 mm, and the wall is a cone. You can also click the circle edge of one end while the step asks for a face.
4. **Scale** set to **Two factors (oval)** gives one factor along **Direction** (X, Y or Z, or a picked straight edge) and **Factor across** square to it. On a 20 mm boss 15 high, 1.5 and 1 give an oval 30 by 20, still 15 high; a 6 mm hole down its middle stays 6. An oval wall is a plain curved face, not a cylinder, and STEP export writes it as facets.
5. On the flat ring at the end of a tube, one factor scales both circles of that end, so the outer and inner walls slope to the other end. A tube 30 outside, 20 inside and 40 long with factor 0.8 has 24 and 16 at that end. Tick **Own factor for the inner circle** to give the two circles their own factors.

Arrows in the view change the factors: one on the wall, a second across it for an oval, one on the rim when one end is picked. Drag an arrow or type in the box beside it. Each drag is one Undo step.

A round wall is refused, and nothing changes, when it does not go all the way round or something cuts into it (use Offset face or Fillet for part of a round face); when an end is filleted, chamfered, countersunk, slanted or curved; when a factor is zero or below; when a direction runs along the axis; and when the new outline would reach the edge of its face, pass another wall or the inner circle, or cut through or touch another part of the solid. One rim takes one factor. A drill point under a hole scales only with a single whole-wall factor.

## Settings

| Setting | Notes |
|---|---|
| Face | The flat face or round wall to scale. Click a face first, or choose another while the feature is selected. One face a step |
| Scale | **Uniform**: the same in every direction of the face. **One direction**: along one axis of the model only |
| Factor | The new size over the old, along the face. 1 leaves it, 0.5 halves it, 2 doubles it. Above 0. Takes a parameter or an equation |
| Direction | One direction only: the X, Y or Z axis. Its part in the face's plane is used; an axis pointing straight out of the face is refused |
| Factor across | One direction only: the factor across the direction. 1 leaves that size alone. Takes a parameter or an equation |

## What follows and what is refused

- Only the points of the picked face move. A second flat face in the same plane elsewhere on the part stays where it is.
- The scaled face keeps its name and stays a flat face. A flat wall stays flat with a new slope; a round wall (cylinder or cone) becomes a cone when the face is scaled the same every way about a point on its axis; anything else becomes a plain curved face. Sketches and later steps on these faces find them by name.
- Refused in words: a face that is not flat, a factor of zero or below, a direction pointing straight out of the face, and a result that turns a wall inside out, cuts through itself, or is not a valid solid.
- With the Exact Solids add-on on, this step is built by the default kernel and the history says so.

A flat face scaled uniformly also has an arrow in the view. Not built: scaling several faces in one step, an arrow for a flat face scaled along one direction, and a twist of the face. Flat faces with holes other than a ring, walls curved in two directions, and parts with more than 5 000 faces are not tested yet.

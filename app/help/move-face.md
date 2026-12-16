---
title: Move face: move a flat face by a distance
summary: Pick a flat face, type a distance, and the face moves while the walls beside it follow. Straight out of the face, along X, Y or Z, or along a picked straight edge. A step in the history you can edit, suppress and drive from a parameter.
section: tasks
order: 70
keywords: move face, push face, pull face, direct editing, raise, lower, deepen pocket, taller, shorter, slide face, offset face, edit step file, imported solid, distance, drag arrow
---

**Move face** is a feature in the history, like Fillet or Dome. You pick one flat face and type a distance. Every point of the face moves by the same amount, and the walls beside it get longer, shorter or lean because they share the face's edges. Nothing is redrawn: change the distance later and the part rebuilds. It works on a part you modeled here and on an opened STEP solid.

Use it to make a box taller, to deepen a pocket, to slide the top of a block sideways, or to change a size on a part that came without its history.

## Worked example: a taller box, then a slanted one

1. Start a part with a box 40 long, 30 wide and 20 high (**More**, Ready shapes, {{ui:Box}}).
2. Click the top of the box, then open **More** in the Features group and choose {{ui:Move face}}.
3. In the Properties panel set **Distance** to 10. The box is 30 high and the panel shows 36 000 mm³ (it was 24 000).
4. Set **Direction** to X axis: the top slides 10 sideways and the walls across X lean. The volume is 24 000 mm³ again.
5. Drag the arrow on the moved face, or type in the box beside it. Suppress the step, delete it, and Undo: each rebuilds the part.

To deepen a pocket, click its floor and type a negative distance: -3 takes the floor 3 mm further in.

## Settings

| Setting | Notes |
|---|---|
| Face | The flat face to move. Click a face first, or choose another while the feature is selected. One face a step |
| Direction | **Straight out of the face** (the usual choice), the X, Y or Z axis, or a straight edge: with the step selected, click the edge and choose **Along the edge picked now**. The edge is found again when the part rebuilds |
| Distance | In mm (shown in the part's unit). A negative number goes the other way. Not zero. Takes a parameter or an equation |

## What follows and what is refused

- Only the points of the picked face move. A second flat face in the same plane elsewhere on the part stays where it is.
- The moved face keeps its name and stays a flat face facing the same way. A flat wall stays flat, a round wall that the move runs along stays a cylinder, and anything else becomes a plain curved face. Later sketches and steps on the moved face go with it.
- Refused in words: a face that is not flat, a distance of zero, and a move that turns a wall inside out, leaves it with no height, makes the part cut through or touch itself, or leaves no valid solid. A refused step changes nothing.
- With the Exact Solids add-on on, this step is built by the default kernel and the history says so.

To move several faces at once, or to keep slanted neighbor faces on their slope, use [Offset face](topic:offset-face). Not built: moving a curved face. Parts with more than 5 000 faces are not tested yet.

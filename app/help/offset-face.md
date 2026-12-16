---
title: Offset face: move flat faces in or out and extend the walls
summary: Pick one or more flat faces and type a distance. Each face moves along its own direction and the walls beside it are made longer or shorter on their own planes, so a slanted wall keeps its slope. A step in the history.
section: tasks
order: 71
keywords: offset face, offset faces, edit faces, direct editing, thicker, thinner, grow, shrink, wedge, slanted wall, draft, imported solid, step, holes, several faces, right click
---

**Offset face** moves one or more flat faces out (or in, with a negative distance), each along its own direction. The walls beside them stay on the planes they were on and are extended or shortened to meet the moved faces, so a slanted wall keeps its slope. It is a step in the history: change the distance later and the part rebuilds. It works on a part you modeled here and on an opened STEP solid.

## Offset face or Move face?

[Move face](topic:move-face) takes one face and carries its corners along with it, so the walls lean when they have to. Offset face keeps the walls where they are and works on several faces at once. On a box, where the walls are square to the face, both give the same result.

## Worked example

1. Start a part with a box 40 long, 30 wide and 20 high (**More**, Ready shapes, {{ui:Box}}).
2. Click the top of the box, then open **More** in the Features group and choose {{ui:Offset face}}. You can also right click the face and choose it from the menu.
3. In the Properties panel set **Distance** to 5: the box is 25 high and 30 000 mm³. Set it to -3: it is 17 high and 20 400 mm³.
4. Drag the arrow on the moved face, or type in the box beside it.
5. For two faces at once, click the top, then Shift-click a side, then choose Offset face. Both move out and the corners stay sharp.

## Settings

| Setting | Notes |
|---|---|
| Faces | The flat faces to move. Pick them first (Shift-click for more than one) or pick them after choosing the command, then **Done picking** |
| Distance | In mm (shown in the part's unit). Positive goes out of the part, negative goes in. Not zero. Takes a parameter or an equation |

## What follows and what is refused

- The moved faces keep their names, so later steps and sketches on them go with them.
- A curved wall that runs straight along the offset, such as a hole drilled square to the face, is carried along.
- Refused in words: a curved face; a curved face beside a picked face that cannot be extended (a rounded or beveled edge that curves into it, a tilted round hole, a countersink); a face beside a picked face that lies in the same plane (pick it too, or [Merge faces](topic:merge-faces) first); a corner where so many faces meet that no single point fits them all; and a distance that turns a wall inside out, leaves it with no height or makes the part cut through or touch itself. A refused step changes nothing.
- The solid keeps the faces it had: a distance at which a face should vanish or a new face should appear (past a side hole, a step or a shoulder) is refused.
- With the Exact Solids add-on on, this step is built by the default kernel and the history says so.

Not built: offsetting a curved face, replacing a face with another surface.

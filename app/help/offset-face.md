---
title: Offset face: move flat faces in or out and extend the walls
summary: Pick one or more flat faces, or the round wall of a hole or boss, and type a distance. Each face moves along its own direction and the walls beside it are made longer or shorter on their own planes, so a slanted wall keeps its slope. A step in the history.
section: tasks
order: 71
keywords: offset face, round wall, hole diameter, boss diameter, offset faces, edit faces, direct editing, thicker, thinner, grow, shrink, make flat, flatten, remove a round, remove a crown, wedge, slanted wall, draft, imported solid, step, holes, several faces, right click
---

**Offset face** moves flat faces and the round walls of holes and bosses out (or in, with a negative distance), each along its own direction. The walls beside them stay on the planes they were on and are extended or shortened to meet the moved faces, so a slanted wall keeps its slope. It is a step in the history: change the distance later and the part rebuilds. It works on a part you modeled here and on an opened STEP solid.

## The round wall of a hole or a boss

The wall of a hole or of a round boss that goes all the way round can be offset too. It moves square to its axis, away from the metal: a positive distance makes a boss wider and a hole narrower, a negative one does the opposite. The new diameter is the old one plus or minus twice the distance.

1. Right click the round wall and choose {{ui:Offset face}} (or click it, then **More** in the Features group).
2. Type the {{ui:Distance}}, or drag the arrow that stands on the wall. The step's properties show the new diameter beside the distance.

A step that starts with a round wall picked starts at 1 mm (less on a very small wall). One step takes several round walls and flat faces together (Shift-click), and one {{ui:Undo}} takes back the step.

**Try it.** On a 60 x 40 x 10 block with a 10 mm hole and a 20 mm boss: offset the boss wall by 2 and the boss measures 24 mm; offset the hole wall by 1 and the hole measures 8 mm.

**Taken:** the full round wall of a hole or a boss, on a part modeled here or on an opened STEP solid, including a wall that a file split into halves.

**Not taken:** a rounded edge, part of a turn or a freeform face. A wall with something else cut into it, or with a countersunk, chamfered or filleted rim, is refused as for [Resize hole or boss](topic:resize-hole), and the message names the face. A distance that would leave no radius, or take the wall past the edge of its face, is refused too. A round wall cannot be moved onto a plane. When any picked face is refused, nothing changes.

## A cone, a ball or a ring

A cone, a ball or a ring that goes all the way round can be offset in the same way: the sink of a countersunk hole, a chamfer round a post, a tapered post or hole, a dome, a hollow for a ball, a round groove in a shaft or a plate. A positive distance adds material, a negative one takes it away.

- A cone keeps its angle. The distance is measured square to the slanted face, so a circle where it meets a flat face changes by more than twice the distance. Where it meets a round wall, that circle keeps its size and moves along the wall.
- A ball, and the tube of a ring, keep their middle and get a new radius.
- The faces beside it stay where they are and are made longer or shorter to meet it: a flat face square to the axis, and a round wall or a cone on the same axis.

The step's properties show the diameter before and after: of a ball, of the tube of a ring, or of the circle of a cone that changes most.

**Try it.** Countersink a 6 mm hole in a block, 12 mm wide and at 90 degrees. Right click the slanted face of the sink, choose {{ui:Offset face}} and set {{ui:Distance}} to -1: the sink is 14.83 mm wide at the top and goes deeper, and the hole below it stays 6 mm. Set it to 1: the sink is 9.17 mm wide.

Refused in words: a face that runs smoothly into the one beside it, such as a rounded edge (change the radius in its Fillet step); part of a turn; a face with something else cut into it, such as a cross hole; a face beside it that is slanted to the axis or curved in another way; and a distance at which the face is gone, no longer meets the face beside it, or makes the part cut through itself. A flat face that a cone, a ball or a ring runs into is still refused, alone or picked together with it.

## Offset face or Move face?

[Move face](topic:move-face) carries a face's corners along with it, so the walls lean when they have to, and it can also turn faces and [move a hole or a post](topic:move-face#round-and-curved-faces) to another place. Offset face keeps the walls where they are. On a box, where the walls are square to the face, both give the same result.

## Faces on several bodies

A part can hold shapes that do not touch: each is a body of its own. Pick flat faces on two or more of them (Shift-click) and one Offset face step moves them all by the same distance, each along its own direction. Each body stays where it is and keeps its name, its color and its face names, so later steps on those faces still find them. Edit the distance and every body follows; one {{ui:Undo}} takes the step back. The read-out under the Properties says each body before and after (the totals past three bodies).

Round walls work the same way: pick a hole wall on one body and a boss wall on another, alone or with flat faces, and set one {{ui:Distance}}.

A refusal names the face and its body, and nothing changes. Bodies cannot be pushed into each other or made to touch by this step.

**Try it.** Make two boxes apart, click the top of one, Shift-click a side of the other, choose {{ui:Offset face}} and set {{ui:Distance}} to 5.

## Worked example

1. Start a part with a box 40 long, 30 wide and 20 high (**More**, Ready shapes, {{ui:Box}}).
2. Click the top of the box, then open **More** in the Features group and choose {{ui:Offset face}}. You can also right click the face and choose it from the menu.
3. In the Properties panel set **Distance** to 5: the box is 25 high and 30 000 mm³. Set it to -3: it is 17 high and 20 400 mm³.
4. Drag the arrow on the moved face, or type in the box beside it.
5. For two faces at once, click the top, then Shift-click a side, then choose Offset face. Both move out and the corners stay sharp.

## Settings

| Setting | Notes |
|---|---|
| Faces | The flat faces, full round walls and whole cones, balls and rings to move. Pick them first (Shift-click for more than one) or pick them after choosing the command, then **Done picking** |
| Distance | In mm (shown in the part's unit). Positive adds material (a face moves out, a boss grows, a hole narrows), negative takes it away. Not zero. Takes a parameter or an equation |

## What follows and what is refused

- The moved faces keep their names, so later steps and sketches on them go with them.
- A curved wall that runs straight along the offset, such as a hole drilled square to the face, is carried along.
- Refused in words: a curved face that does not go all the way round; a curved face beside a picked face that cannot be extended (a rounded or beveled edge that curves into it, a tilted round hole, a countersink); a face beside a picked face that lies in the same plane (pick it too, or [Merge faces](topic:merge-faces) first); a corner where so many faces meet that no single point fits them all; and a distance that turns a wall inside out, leaves it with no height or makes the part cut through or touch itself. A refused step changes nothing.
- The solid keeps the faces it had: a distance at which a face should vanish or a new face should appear (past a side hole, a step or a shoulder) is refused.
- With the Exact Solids add-on on, a distance is built exactly: flat faces, and the full round walls of holes and bosses, on one body or several. Replace face, a cone, a ball or a ring, and a body with a free-form face, are built by the default kernel and the history says so; the other bodies stay exact.

**A distance too large (in the lab).** When the step is refused because of its size (a wall turns inside out or is left with no height, or the part would cut through itself), the error line has **Use the largest that fits**. It searches between zero and your distance, keeps the sign, and sets the value as one {{ui:Undo}} step. Refusals that are not about size have no button.

Not built: offsetting a freeform face or part of a turn, and replacing a face with a curved surface.

## Replace face (in the lab)

Pick a flat face, choose {{ui:Offset face}}, and in the step's properties set {{ui:Move to}} to a base plane or one of your reference planes, or click another flat face in the view and choose {{ui:The picked face}}. Each picked face moves onto that plane and tilts to it if it has to (up to 80°). The walls beside it are extended or shortened on their own planes. It is a step in the history: move the reference plane and the face follows. Refused in words: a curved target, a tilted target beside a curved wall that does not run straight along the face, and a move that leaves a wall with no height.

**Make a curved face flat.** The face you pick may be curved: a crowned top, the round end of a pin, a rounded edge. A flat face on the chosen plane takes its place, and the walls beside it are made longer or shorter to meet it.

1. Choose {{ui:Offset face}} with nothing picked.
2. Set {{ui:Move to}} to a base plane or one of your reference planes.
3. Click the curved face, then {{ui:Done picking}}.

The flat face follows the plane and keeps the name the curved one had, so later steps still find it. When a cut left the curved face in several pieces, pick them all. Refused in words: the full round wall of a hole or boss; a curved wall beside the face that does not run straight at the plane, such as a second rounded edge or a hole drilled at an angle; an outline that would fold over; and a plane past a closed hollow or another body, or level with the end of a pocket. The top of a Dome step is mostly refused, because a hair-thin rim of the old face is left around it: delete or suppress the Dome step instead. A curved face cannot be moved by a distance.

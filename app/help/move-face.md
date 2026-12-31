---
title: Move face: move faces, holes and posts
summary: Pick faces, flat or round, and move them while the faces beside them tilt or bend to stay attached. Straight out of a flat face, along X, Y or Z, along a picked straight edge or by three lengths; or turn them about an axis. A step in the history you can edit, suppress and drive from a parameter.
section: tasks
order: 70
keywords: move a hole, move a boss, move a post, round face, curved face, fillet face, by X Y Z, copy a hole, copy a pocket, copy a boss, second hole, duplicate face, move and copy, move face, push face, pull face, direct editing, raise, lower, deepen pocket, taller, shorter, slide face, offset face, edit step file, imported solid, distance, drag arrow, several faces, turn face, tilt face, rotate face, several bodies
---

**Move face** is a feature in the history, like Fillet or Dome. You pick one or more faces and type a distance, or a move by X, Y and Z. Every point of a face moves by the same amount, and the walls beside it get longer, shorter or lean because they share the face's edges. Nothing is redrawn: change the distance later and the part rebuilds. It works on a part you modeled here and on an opened STEP solid.

Use it to make a box taller, to deepen a pocket, to slide the top of a block sideways, or to change a size on a part that came without its history.

## Worked example: a taller box, then a slanted one

1. Start a part with a box 40 long, 30 wide and 20 high (**More**, Ready shapes, {{ui:Box}}).
2. Click the top of the box, then open **More** in the Features group and choose {{ui:Move face}}.
3. In the Properties panel set **Distance** to 10. The box is 30 high and the panel shows 36 000 mm³ (it was 24 000).
4. Set **Direction** to X axis: the top slides 10 sideways and the walls across X lean. The volume is 24 000 mm³ again.
5. Drag the arrow on the moved face, or type in the box beside it. Suppress the step, delete it, and Undo: each rebuilds the part.

To deepen a pocket, click its floor and type a negative distance: -3 takes the floor 3 mm further in.

## Round and curved faces

Any face can be moved, not only a flat one: the wall of a hole, a rounded edge, a dome. A curved face has no one "straight out", so when you click one while {{ui:Direction}} is **Straight out of the face**, Direction changes to **By X, Y, Z** and a line says so. Type how far in {{ui:By X}}, {{ui:By Y}} and {{ui:By Z}}, or pull one of the three arrows on the face (1 mm steps, or the wheel's length step; {{key:Shift}} for 0.1 mm). Until one of the three is not zero the step waits and changes nothing.

**Move a hole.** On a plate with a through hole, choose {{ui:Move face}}, click the hole's wall, then {{ui:Done picking}}. Set {{ui:Direction}} to **X axis** and {{ui:Distance}} to 12: the hole is 12 mm further along X and the volume is what it was. Change 12 to 30 and it rebuilds.

**Move a rounded edge.** Click the round face of a filleted upright edge and type 3, 2 and 0 in By X, By Y and By Z. The round keeps its radius, 3 and 2 mm over, and the two walls beside it lean.

### A whole hole, pocket or boss

When the picked faces make up a whole hole, pocket or boss and the move runs along the face it sits on, it is not stretched: it is taken out, the face is closed, and it is made again at the new place. A hole stays round however far it goes. One click on the wall of a hole or post is enough; a pocket needs all its walls. A move that would put it off the body, or only partly on it, is refused and nothing changes. Lying over its old place is fine.

Moved off the face it sits on (a post upward, a blind hole deeper), it gets longer or shorter and the face it sits on stays as it was. A through hole moved along its own axis pulls the faces at its ends with it.

One wall of a counterbore alone, or a rounded edge, is not a whole shape: those faces move and their neighbors follow.

### What the faces beside it did

Under the values the step lists each neighbor: **longer or shorter** (same shape), **leaned** (still one flat face, at a new slant), **bent** (no longer one flat face) or **the same shape**. Click a line to mark that face in the view.

## Several faces

One step takes 1 to 64 faces, on one body or on several. Shift-click them before you choose {{ui:Move face}}, or click them one after another while the step is picking; a second click on a picked face drops it. The {{ui:Distance}} is the same for all, and the arrow stands on the face picked last and drags them all.

- **Straight out of the face** moves each face along its own direction. Two picked faces that share an edge move together, and the edge goes to where both moved faces meet.
- **X, Y, Z, an edge or By X, Y, Z** moves all of them the same way.

When the faces are on several bodies, each body keeps its name, color and face names, and the read-out says each body before and after. The step is all or nothing: a refusal names the face and its body and every body stays as it was.

**Try it.** Make three boxes apart, Shift-click their tops, choose {{ui:Move face}}, set {{ui:Direction}} to Y and {{ui:Distance}} to 5.

## Turn

Set {{ui:Step}} to {{ui:Turn}} at the top of the Properties and every picked face tilts about one axis instead of moving. The walls beside them are made longer or shorter on their own planes.

| Setting | Notes |
|---|---|
| Axis | X, Y, Z or a straight edge: click the edge, then choose **Along the edge picked now** |
| Angle | -60 to 60 degrees, not zero |
| Axis through | The axis passes through the middle of the first face. Press {{ui:Pick}} to send it through a corner or a point instead |

All faces turn about the same line. A face that looks along the axis cannot tilt about it and is refused by name, and so is a tilt that would fold a wall or leave the body open.

## Settings

| Setting | Notes |
|---|---|
| Step | {{ui:Move}} by a distance, or {{ui:Turn}} by an angle |
| Faces | The faces to move (1 to 64); Turn and Straight out need flat ones |
| Direction | **Straight out of the face** (the usual choice), the X, Y or Z axis, **By X, Y, Z**, or a straight edge: with the step selected, click the edge and choose **Along the edge picked now**. The edge is found again when the part rebuilds |
| Distance | In mm (shown in the part's unit). A negative number goes the other way. Not zero. Takes a parameter or an equation |
| By X, By Y, By Z | With By X, Y, Z: the move itself along the part's axes. Each takes units, sums, parameters and equations |

## Copy a hole or a pocket to a new place

This is in the lab. With {{ui:Copy}} switched on, the step does not warp the picked faces. It makes a second one of the hole, pocket or boss they belong to, turns it and moves it, and leaves the original where it is. It works on an opened STEP solid with no history too.

1. Open a part with a hole in a plate, choose {{ui:Move face}} and tick {{ui:Copy}} in the Properties.
2. Click the hole's wall and its floor, if it has one. A counterbored hole has three faces to click: the hole's wall, the counterbore's wall and the flat ring between them. Then {{ui:Done picking}}.
3. Three arrows stand in the middle of the picked shape, along the part's X, Y and Z, with a ring for the turn. Pull the X arrow: the copy is drawn see-through (red where it cuts, green where it adds) and is built when you let go.

| Setting | Notes |
|---|---|
| Move X, Y, Z | How far the copy goes along the part's axes. Takes units, sums and parameters |
| Turn | Degrees, about a line through the middle of the picked shape |
| Turn about | The normal of the flat face the shape sits on (the usual choice), or the X, Y or Z axis |

The arrow that points out of the face the shape sits on is grey and cannot be dragged, because pulling along it would lift the copy off the face. You can still type a value. An arrow drags in steps of 1 mm, or of the wheel's length step set in Settings; {{key:Shift}} drags in 0.1 mm. The ring turns in 15 degree steps, or in the wheel's angle step.

The copy must lie wholly on the body as the original does. It is refused, and nothing changes, when it would be off the body, land only partly on it (over an edge, into another hole or pocket, or above the face) or lie over the original. Move it and it builds again. The step stays in the history: select it to change the values or drag again. With the Exact Solids add-on on, the copy is built by the default kernel, so the body has facets from this step on. Designer is responsible for confirming values.

## What follows and what is refused

- Only the points of the picked faces move (or the whole shape, as above). A second flat face in the same plane elsewhere on the part stays where it is.
- The moved face keeps its name and stays a flat face facing the same way. A flat wall stays flat, a round wall that the move runs along stays a cylinder, and anything else becomes a plain curved face. Later sketches and steps on the moved face go with it.
- A moved round face is the same cylinder, cone, sphere or torus, shifted.
- Refused in words: a curved face straight out, a distance of zero, and a move that turns a wall inside out, leaves it with no height, makes the part cut through or touch itself, or leaves no valid solid. A refused step changes nothing.
- With the Exact Solids add-on on, flat faces are moved exactly, straight out, along an axis or an edge, or by X, Y, Z, on one body or several, as long as the walls beside them stay flat or are round walls that the move runs along. Everything else (a wall that would bend, a round face, a whole hole, boss or pocket, three or more flat faces of a body along one direction, turn, copy, and a body with a free-form face) is built by the default kernel and the history says so; the other bodies stay exact, and a later New body step still builds.

**A distance too large (in the lab).** When a move along a direction (straight out, an axis or an edge) is refused because it goes too far, the error line has **Use the largest that fits**: it searches between zero and your distance, keeps the sign, and sets it as one {{ui:Undo}} step. By X, Y, Z, Turn and copy have no such button.

To change the size of a hole or boss, or to keep slanted neighbor faces on their slope, use [Offset face](topic:offset-face); it is also how a round face moves straight out. Curved neighbors that bend are not kept as exact surfaces. Replacing one face by another is not part of Move face. Parts with more than 5 000 faces are not tested.

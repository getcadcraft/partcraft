---
title: Resize hole or boss: a new diameter or a new place
summary: Pick the round wall of a hole or round boss, type the diameter you want, and move it on its face by typing or by dragging its rim. It works on an opened STEP solid and on a part modeled here, as a step in the history.
section: tasks
order: 71
keywords: resize hole, change hole size, enlarge hole, shrink hole, move hole, move boss, boss diameter, direct editing, edit step file, imported solid, drill size, drag rim
---

**Resize hole or boss** is a feature in the history, like Move face. You pick the round wall of a hole or of a round boss. The step starts at the size the wall has now; type the diameter you want, or move it across its own axis. The faces around the rim are cut again to fit, and depth and length stay the same.

Use it on a part that came without its history, for example to open an 8 mm hole in a STEP plate to 10 mm.

## Worked example: a hole in an imported plate

1. Open a STEP file of a plate with a hole 8 mm across, and choose a new part.
2. Click the round wall inside the hole, then open **More** in the Features group and choose {{ui:Resize hole or boss}}.
3. In the Properties panel set **Diameter** to 10. Press M and click the wall: Measure reads 10.
4. Set **Move along X** to 5, or drag the ring on the rim in the view. Undo puts it back in one step.

## Settings

| Setting | Notes |
|---|---|
| Round wall | The round face of a hole or boss. One a step. Click it first, or choose it while the step is selected |
| Diameter | The new diameter in mm (shown in the part's unit). Takes a parameter or an equation |
| Move along (two boxes) | How far the hole or boss moves across its axis. An upright hole in a plate moves along X and Z. A leaning axis has **Move across** and **Move up** |

## The ring on the rim

With the step selected, a ring is drawn on each end of the wall. Drag it to move the hole or boss; the distance snaps to 0.1 mm (1 mm from a diameter of 200 mm). Esc during the drag puts it back. A place the step refuses is not kept, and the status bar says why. A move driven by a parameter or an equation has no ring.

## What follows

- A through hole changes at both ends. A blind hole keeps its depth, and a drilled point keeps its angle. A boss keeps its height.
- A hole through two walls in one line changes in both.
- A later sketch on the floor of a blind hole or on top of a boss moves with it.
- A hole inside a boss, or inside a counterbore, stays where it is. Resize it with a step of its own.
- A thread added before this step is not moved or resized with the wall.

## What is refused

Each refusal is said in words and changes nothing.

- A rim that is filleted, countersunk or chamfered. Put this step before that one in the history, or suppress or remove that one.
- A round face that does not go all the way round, such as a rounded edge. To give a rounded edge another radius, or a chamfer instead, use [Replace a round](topic:defeature#replace-a-round).
- A wall that a cross hole or a slot cuts into, and a rim on a slanted or curved face.
- A size or place too near the edge of the face, onto another opening, or where the wall would cut through or touch another face.
- With the Exact Solids add-on on, this step is built by the default kernel and the history says so.

To change several round walls in one step, or to grow or shrink a wall by a distance, use [Offset face](topic:offset-face#the-round-wall-of-a-hole-or-a-boss).

To give a hole or boss a factor instead of a diameter, to flare one end, or to make it oval, use [Scale face](topic:scale-face).

Not built: several walls in one step, a round face imported as flat facets only (an STL file), and moving a hole from one face to another. Parts with more than 5 000 faces are not tested yet.

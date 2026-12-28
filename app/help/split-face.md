---
title: Split face: cut one flat face into two faces
summary: Divide a flat face in two with a plane, the plane of another face, or a sketched line. The solid and its volume stay the same, and each half can be picked, colored, sketched on and used by later steps.
section: tasks
order: 71
keywords: split face, several solids, split faces on two bodies, divide a face, parting line, two colors on one face, paint half a face, imprint line, break a face, cut a face, split a surface, sketch on half a face, separate faces
---

**Split face** is a step in the history. You pick one or more flat faces and say what cuts them. Each picked face becomes two faces with their own names. The solids do not change: each one keeps its volume, the part has as many bodies as before, and the other faces stay as they are.

Use it to color part of a face, to give a later step a smaller face to work on, or to mark where one area ends and the next begins.

## Worked example: a top in two halves

1. Start a part with a box 60 long, 40 wide and 10 high (**More**, Ready shapes, {{ui:Box}}).
2. Click the top of the box, then open **More** in the Features group and choose {{ui:Split face}}.
3. **Cut with** starts at the Right plane, which runs through the middle. The top now picks as two faces of 30 by 40, and the panel shows 1200 mm² for each. The box is still one body of 24 000 mm³.
4. Right-click one half and give it a color. Only that half changes.
5. Make the box longer: the cut stays on its plane and the two halves follow.

## Cut along a sketched line

1. Draw one straight line on the face, at any angle, and finish the sketch.
2. Click the face and choose {{ui:Split face}}. Then choose the sketch under **Cut with**.

The line is carried straight onto the face. A single line is carried on both ways, so it does not have to reach the edges. A chain of lines cuts along its corners; only its first and last lines are carried on.

## Faces on several solids

One step can cut faces on several separate solids of a part, for example two blocks that do not touch. Pick the faces you want on each of them; the one cutter is used for all.

1. In a part with two separate blocks, start {{ui:Split face}} and click the top of each block.
2. Under **Cut with** choose a plane that crosses both.

Each top becomes two faces, and Properties list them under **Solid 1** and **Solid 2**, each with its two areas. The solids are numbered in the order the part counts them. With faces on one solid only, there are no headings.

The cutter must cross every picked face. If it misses one, the step fails and the message names that face and its solid, and the part stays as it was before the step.

## Settings

| Setting | Notes |
|---|---|
| Faces to cut | Flat faces. While the step is being picked, click a face to add it and click it again to take it off |
| Cut with | The Front, Top or Right plane, a plane of your own, or an earlier sketch made of straight lines |
| {{ui:Pick a cutting face}} | Then click a flat face: its plane is the cutter |

The half on the side the cutting plane faces, or on the left of the first sketch line seen from outside the face, is the new face. The other half keeps the old name, so colors, sketches and steps that used the face stay on it.

## What is refused

- A curved face, or a curved cutting face.
- A cutter that does not cross a picked face.
- A sketch with curves or text, lines that branch, close into a loop or cross each other, and a sketch drawn square to the face.
- **Move face** and **Scale face** on one half: the other half lies in the same plane and would bend. {{ui:Offset face}} works when you pick both halves.
- **Shell** with only one half to open: the default kernel opens a whole flat side, so pick both halves.

With the Exact Solids add-on on, this step is built by the default kernel and the history says so.

Not built: cutting a curved face, a curved or closed cutter, and another body as the cutter. To cut the solid itself in two, use [Split a body](topic:bodies#split-a-body).

---
title: "Try it: one size list for two plates"
summary: Keep the width and the hole count of two plates in one file, change the file and update both, and build a row of holes only when there is more than one.
section: tasks
order: 102
keywords: tutorial, worked example, shared parameter file, link a file, update, build when, condition, parameters, CSV, two parts, one width, hole row
---

Two plates of one job have to stay the same width. In this example the width lives in one small file that both plates read, and the same file says how many holes the first plate gets. What each button does is under [A shared file](topic:parameters).

This is new in 0.14 and is in the lab.

## Make the file

Save these lines as `project.csv`, with a text editor or a spreadsheet:

```
name,value or formula,unit,note,source
width,120,,both plates,
holes,4,,holes in the row,
pitch,width / 5,,,
```

## The first plate

1. Start a new part. On the {{ui:Parameters}} tab, click {{ui:Link a file…}} and pick `project.csv`. `width`, `holes` and `pitch` appear with a link mark.
2. Sketch a rectangle on the Top plane with one corner on the origin, 120 × 50 mm. Double-click the dimension of the long side, type `=width` and press {{key:Enter}}. Extrude it 10 mm.
3. Click the top face, choose {{ui:Sketch on this face}}, press {{key:P}} and put one point 15 mm along the plate and 25 mm in from its long edge. Choose {{ui:Exit}}, then {{ui:Hole}}, and make it 6 mm through.
4. With the hole selected, choose {{ui:Linear}}. In the pattern's panel type `=holes` as the count and `=pitch` as the spacing. Four holes run along the plate.
5. Save the part.

## The second plate

Start another new part and link the same file. Draw a 120 × 50 mm rectangle, set its long side to `=width`, extrude it 3 mm and save.

## Change the width

1. In `project.csv`, change `width,120` to `width,160` and save the file.
2. In each plate, click {{ui:Update}} on the {{ui:Parameters}} tab. A browser may ask you to allow reading the file, or ask you to pick it again.

Both plates are now 160 mm long, and the holes of the first one are 32 mm apart. One {{key:Mod+Z}} takes an update back.

## Build the row only when

A row of one hole is only the hole itself.

1. In the first plate, click the pattern in the history.
2. In the pattern's properties, type `holes > 1` in {{ui:Build when}} and press {{key:Enter}}. The line under the box says the condition holds.
3. In the file, change `holes,4` to `holes,1`, save it and click {{ui:Update}}.

The pattern is skipped: one hole is left, and the pattern's row in the history is dimmed with a mark. Set `holes` back to `4`, update, and the row of holes returns.

## In an assembly

Place both plates in an assembly. In the assembly panel, the **Shared parameters** block lists the file with the two plates. Change `width` in the file, save it, and click {{ui:Update all}}: both plates change and the status line names the change. One {{key:Ctrl}}+{{key:Z}} takes both back.

Last, give the assembly a size of its own. In the same block click {{ui:Link file…}} and pick a CSV with the line `gap,2`. Join the two plates with a slider joint and type `=gap` in its **Offset**: the second plate sits 2 mm off the first. Change the line to `gap,5` and click {{ui:Update all}}.

## Let the plates follow the file

You can leave out the Update clicks. This step, like the assembly's own file above, is in the lab build (0.15), and needs a browser that keeps access to a file (Chrome or Edge).

1. In the assembly, tick **Follow the file** under `project.csv` in the **Shared parameters** block.
2. In the file, change `width` to `200` and save it. Within a few seconds both plates are rebuilt and the status line names the change. {{key:Mod+Z}} takes it back.

A plate opened on its own has the same tick under the file's line on the {{ui:Parameters}} tab.

## Where to go next

[Drive a part with parameters](topic:parameters) has the limits, Export and Import, and Favorites. [Configurations and design tables](topic:design-tables) keeps several sizes of one part.

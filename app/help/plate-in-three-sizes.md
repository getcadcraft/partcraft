---
title: Try it: one plate in three sizes
summary: Make one plate with a hole in M6, M8 and M10 sizes, paste the sizes from a spreadsheet, list them on the drawing and put two of them side by side in an assembly.
section: tasks
order: 106
keywords: configurations, tutorial, worked example, sizes, family of parts, paste from spreadsheet, configuration table, drawing table, assembly configuration, two sizes of one part, parts list, bill of materials
---

You keep **one** part file and get three sizes out of it. At the end the drawing lists all three, and an assembly holds an M10 plate and an M6 plate with one line each in the parts list. The tool names below are those of the **PRO-cad1 Ribbon** layout shown in the pictures. This is in the lab.

## Make the plate

1. Start a new part and give it the name `Plate`.
2. On the {{ui:Parameters}} tab, add a parameter `d` with the value `6.6`.
3. Sketch a rectangle 40 × 30 mm on the Top plane and extrude it 5 mm.
4. Sketch on the top face, put one point near the middle with the Point tool, and choose {{ui:Hole}}.
5. In the hole's diameter box type `=d`, press {{key:Enter}}, and let the hole go through all.

## Paste the three sizes

In a spreadsheet, type these cells, then select them and copy:

| name | d |
|---|---|
| M6 | 6.6 |
| M8 | 9 |
| M10 | 11 |

1. In PartCraft, on the {{ui:Parameters}} tab under **Configurations**, press {{ui:Paste}}. If the browser does not let the page read the clipboard, a box opens: paste the cells there.
2. Three configurations appear. Pasting does not apply any of them, so press {{ui:Apply}} on `M6`. It is marked **active**.

## Put the table on a drawing

1. On the {{ui:Drawing}} tab, press {{ui:Drawing sheet}}.
2. Press {{ui:Drawing: table}} and click an empty spot near the top left of the sheet.
3. Under **Table of**, pick **The part’s configurations**. `d` is already ticked. Press {{ui:Make table}}.
4. To make it easier to read, set **Text height (mm)** to `5` in the table's panel.

The table has a row for each size. `M6`, the one the sheet shows, is marked with » and a heavy frame. Change a value in a configuration later and the table follows. Press {{ui:Back to the model}} when you are done.

## Place two sizes in an assembly

1. On the {{ui:Assembly}} tab, press {{ui:Assembly}}. PartCraft asks which configuration to place: pick `M10` and press {{ui:Place}}.
2. Press {{ui:Add a copy}}, pick `M6` and press {{ui:Place}}.

The two plates stand side by side with different holes. They are named `Plate (M10)<1>` and `Plate (M6)<1>`, and the **Bill of materials** has two lines. The part file is not changed: only each placed plate takes its sizes.

## Change a placed size

1. Click `Plate (M6)<1>` in the list of parts.
2. Under **Configuration** in its properties, pick `M8`. The hole grows and the name and the parts list follow.
3. To change it back, right-click the plate in the list, choose {{ui:Change configuration…}}, pick `M6` and press {{ui:Change}}.

## Good to know

- An assembly that holds a named configuration is saved as a newer file version: an older PartCraft says so instead of opening it.
- Configurations belong to parts. An assembly has none of its own.
- A drawing table shows up to 90 configurations and 14 columns, parameters and properties together.
- The table can also show the part's own [properties](topic:part-properties) (finish, supplier, a date) as columns after the parameters. A property belongs to the part, so it reads the same in every row. Tick them under **Properties shown as columns** in the New table dialog or the table's panel.

For everything else about sizes, see [Configurations and design tables](topic:design-tables); for joints, [Build an assembly](topic:build-assembly).

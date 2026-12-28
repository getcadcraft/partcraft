---
title: Compare two wall thicknesses and save a report
summary: Solve a small plate at 3 mm and at 5 mm, keep both results, read the differences side by side, and save the study as a page to print or send.
section: tasks
order: 143
keywords: study report, simulation report, save report, PDF, print, keep this result, compare results, side by side, wall thickness, variants, difference in percent, simulation walkthrough
---

You have a plate that carries a load and want to know what a thicker one buys. You will solve it at 3 mm and at 5 mm, keep both results, compare them and save a report. It is in the lab build. For what each setting means, see [Check stress and deflection](topic:simulation).

## Make the plate

1. On the **Front plane**, sketch a rectangle 60 mm wide and 20 mm high, and leave the sketch.
2. **Extrude** it 3 mm.

## Set up the study and solve

1. Choose **Simulation** in the **Workspace** box (on the ribbon, {{ui:Simulation workspace}} on the **Studies** tab) and press {{ui:New study}}.
2. Set **Material** to **Aluminum 6061-T6** and **Element size (mm)** to 2. Leave the mesh on **Tetrahedral**.
3. Press {{ui:Fixed}} ({{ui:Fixed support}} on the ribbon) and click the small end face on the left. Turn the view if you cannot see it. Press {{ui:Done picking}}.
4. Press {{ui:Force}} and click the small end face on the right. Type 120 in **Total force (N)** and set **Direction** to **Down (−Y)**.
5. Press {{ui:Solve}}.

The highest von Mises stress is about 46.7 MPa, the largest displacement about 0.070 mm and the lowest safety factor about 5.9. The highest stress sits at the fixed end, where an edge of a fixed face has no true peak: use it to compare the two thicknesses, not as an exact value.

Under the results is the block **Report and kept results**, with {{ui:Save report}} and {{ui:Keep this result}}.

## Keep the 3 mm result

Press {{ui:Keep this result}}, type **3 mm plate** and press {{ui:Keep}}. The numbers and one small picture are saved in the part file.

## Make it 5 mm and keep that too

1. Set the extrude's **Depth** to 5 mm.
2. Back in the Simulation workspace, press {{ui:Solve}}. The supports and the load stay on their faces.
3. Press {{ui:Keep this result}}, type **5 mm plate** and press {{ui:Keep}}.

## Compare

Press {{ui:Compare (2 kept)}}. There is a column for each kept result and one for the result on screen. **Differences from** chooses the column the others are measured against; leave it on **3 mm plate**.

| Figure | 3 mm | 5 mm | Difference |
|---|---|---|---|
| Highest von Mises stress | 46.7 MPa | 29.1 MPa | about 38 % less |
| Largest movement | 0.070 mm | 0.042 mm | about 40 % less |
| Lowest safety factor | 5.9 | 9.5 | about 61 % more |
| Mass | 9.72 g | 16.2 g | about 67 % more |

So the 5 mm plate moves less and has more margin, for two thirds more weight. Your figures may differ a little in the last digit.

Each picture has its own color scale, so the same color stands for a different value in each column: read the numbers, not the colors. {{ui:Save comparison}} writes this table as a page.

## Save the report

1. Press {{ui:Close}}, then {{ui:Save report}}. A page opens with the material, the mesh, the support and the load, the key numbers, the reactions and a picture of each result plot.
2. Look at **Reactions at the supports**: the fixed end pushes up with 120 N, the same as the load pushing down. That is a quick check that the study holds and loads what you meant.
3. Press {{ui:Print or save as PDF}} and choose "Save as PDF", or {{ui:Save the page}} to keep it as one HTML file.

In Studio, or where the browser blocks new windows, the HTML file is saved instead: open it in a browser and print from there.

## Related

- [Check stress and deflection](topic:simulation#report-a-page-to-print-or-send): what the report holds, and the limits of kept results
- [Heat, thermal stress and buckling](topic:thermal-and-buckling)

---
title: Check one part under two loads (load cases)
summary: Solve a small plate with a load in its plane and a load on its face, each as its own load case, and read which one sets the peak stress and which one the largest movement.
section: tasks
order: 143
keywords: load case, load cases, several loads, worst case, worst of all, simulation walkthrough, two loads, envelope
---

A part is often loaded in more than one way, but not all at once. Here a small plate is pushed down at its free end, and at another time pushed against its face. Each is a **load case**, and one study holds both. It is in the lab build. For what each setting means, see [Check stress and deflection](topic:simulation#several-load-cases-in-one-study).

## Make the plate

1. On the **Front plane**, sketch a rectangle 60 mm wide and 20 mm high, and leave the sketch.
2. **Extrude** it 3 mm.

## Set up the first load

1. Choose **Simulation** in the **Workspace** box (on the ribbon, {{ui:Simulation workspace}} on the **Studies** tab) and press {{ui:New study}}.
2. Set **Material** to **Aluminum 6061-T6** and **Element size (mm)** to 2. Leave the mesh on **Tetrahedral**.
3. Press {{ui:Fixed}} ({{ui:Fixed support}} on the ribbon) and click the small end face on the left. Turn the view if you cannot see it. Press {{ui:Done picking}}.
4. Press {{ui:Force}} and click the small end face on the right. Type 120 in **Total force (N)** and set **Direction** to **Down (−Y)**. Press {{ui:Done picking}}.

## Make two cases of it

1. Press {{ui:Add case}}. The load you just made becomes **Case 1**, and an empty **Case 2** is shown.
2. Click **Case 1**, press {{ui:Rename}} and type **Tip down**.
3. Click **Case 2**, press {{ui:Rename}} and type **Face push**.
4. With **Face push** shown, press {{ui:Force}} and click the same end face on the right. Type 20 in **Total force (N)** and set **Direction** to **−Z**. Press {{ui:Done picking}}.

The list shows each case with its number of loads. The arrows on the part are those of the case you have chosen. The support, the material and the mesh belong to both.

## Solve and compare

Press {{ui:Solve}}. The cases are solved one after the other on one mesh. Under **Results**, a table lists them side by side:

| Case | Largest stress | Largest movement | Lowest safety factor |
|---|---|---|---|
| Tip down | 46.7 MPa | 0.070 mm | 5.9 |
| Face push | 39.1 MPa | 0.45 mm | 7.1 |

Choose each name in **Result of** to see its colors, and tick **Deformed shape** to see how the plate bends.

## See the worst of both

In **Result of**, choose **Worst of all**. Every point now shows the higher stress of the two cases, and pointing at the part names the case it came from. Under the colors:

- the largest stress, 46.7 MPa, comes from **Tip down**;
- the largest movement, 0.45 mm, comes from **Face push**, six times what **Tip down** gives;
- the lowest safety factor, 5.9, comes from **Tip down**.

So the load with the smaller number of newtons is the one that bends the plate most, because it pushes the thin way. Your figures may differ a little in the last digit.

**Worst of all** never adds the cases together. If both loads can act at the same moment, put both forces in one case.

## Try next

Change the force of **Face push** to 30 N. Only that case is marked **out of date**; press {{ui:Solve}} again. To keep a copy of a case with one value changed, use {{ui:Duplicate}}.

## Related

- [Check stress and deflection](topic:simulation#several-load-cases-in-one-study): the limits of load cases, and which study kinds use only the case shown
- [Compare two wall thicknesses and save a report](topic:study-report-walkthrough)

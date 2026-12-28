---
title: Find print trouble layer by layer
summary: A worked example in the lab build. Check a small bracket layer by layer, see on the part where it starts in mid-air, fix it and check again.
section: tasks
order: 134
keywords: print check, tutorial, layer by layer, mid-air, floating island, bridge, weakest layer, supports, overhang, layer height, 3d printing, slicer
---

A print can fail hours in, because one piece of a layer has nothing under it. In this example, in the lab build, you draw a small bracket with two such places, let PartCraft find them, fix one and check again. [Get a part ready for 3D printing](topic:print-3d) describes every finding and limit.

## Before you start

Make the bracket in a new part:

1. Start a sketch on the **Front** plane. From the origin, draw one closed outline with lines: 40 right, 3 up, 35 left, 17 up, 20 right, 10 down, 10 right, 15 up, 35 left, and 25 down, back to the origin (all in mm).
2. Extrude it 10 mm.

It has a base, a post at the left, an arm at the top and a block that hangs from the end of the arm.

**Check for 3D printing** is under {{ui:Export}}. In the PRO-cad1 Ribbon layout it is on the {{ui:View}} tab, in the **Export** group.

## 1. Look at how it will stand

The part is checked standing as it prints: up in PartCraft is up on the bed. Seen from the front, the block ends 7 mm above the base.

## 2. Check it

1. Open {{ui:Check for 3D printing (STL or 3MF)…}} and scroll to **Checked layer by layer**.
2. Set **Layer height (mm)** to the one you will print at. This example keeps 0.2.

With the usual limits there are three findings, listed from the bed up:

| Finding | Why |
|---|---|
| **Weakest layer** at 6.4 mm | Only the 5 × 10 mm post is there: 50 mm². |
| **Starts in mid-air** at 10.0 mm | The 10 × 10 mm underside of the block has nothing below it. |
| **Long bridge** at 20.0 mm | The arm crosses 20 mm of empty space between the post and the block. |

## 3. See it on the part

Press **Show** beside **Starts in mid-air**. The view turns to the place, its faces are painted red and the window moves to the right. The paint goes when you close the window.

## 4. Join the block from below and check again

1. Close the window.
2. Sketch a rectangle on the **Front** plane under the block: from 25 to 35 mm across and from 3 to 10 mm up from the origin.
3. Extrude it 10 mm, so the block now stands on the base.
4. Open the check again.

**Starts in mid-air** is gone. With a second leg, no layer is small enough to be warned about, and the window only says where the smallest one is (150 mm² at 11.4 mm). **Long bridge** is still listed: the arm still crosses 20 mm. Press **Show** to see its underside.

## What to do with the bridge

Add support under it in your slicer, or shorten the span in the part. If your printer and filament bridge 20 mm cleanly, type a larger number in **Bridge longer than (mm)**; PartCraft keeps it in this browser. The findings are warnings: STL and 3MF are written either way.

Tick **Keep with the part** to save the list in the part file. An older PartCraft will not open a file that keeps findings.

## If something differs

- **Other heights or areas**: check the sketch's sizes, and that it is on the **Front** plane. A sketch on the **Top** plane lies flat and has nothing in mid-air.
- **No findings at all**: a limit you typed earlier in this browser may be higher. The usual **Bridge longer than** is 10 mm and **Weakest layer: warn under** is 0.3.

## How far it may lift

The layer check flags a long first layer as a rule of thumb. For an estimate of the bend itself, use **Work it out** under [Warp estimate](topic:print-warp-estimate) in the same window.

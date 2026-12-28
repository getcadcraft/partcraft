---
title: Try it: route a cable to a sliding tool head
summary: A worked example for the Harness in 3-D add-on: a cable from a base to a head on a slider, held by a clip on a turning arm, and a check of its length, bend and clearance over the whole travel.
section: tasks
order: 119
keywords: cable, harness, wire, clip, connector, moving parts, motion, route check, cut length, bend radius, slider, hinge, tool head, assembly example, add-on
---

You end up with a cable that runs from a base over an arm to a sliding head, and a table that says how long to cut it. It is in the lab build and uses the **Harness in 3-D** add-on. The ribbon names are those of the PRO-cad1 Ribbon layout.

## 1. Make three parts

Build each part on the **Top** plane, give it the name shown and save it as its own file. Sizes are in mm. See [Sketch basics](topic:sketch-basics) and [Extrude and cut](topic:extrude-and-cut) if these tools are new to you.

| Part | What to draw |
|---|---|
| Base | A 100 by 100 rectangle centered on the origin, extruded 20 |
| Arm | A rectangle 120 long and 20 wide, with the origin at the middle of one short side, extruded 10 |
| Head | A 20 by 20 square, with the origin at the middle of one side, extruded 20 |

## 2. Join them

1. Open the Base, choose {{ui:Assembly}}, then {{ui:Insert}} the Arm and the Head. See [Build an assembly with joints](topic:build-assembly).
2. Press {{key:J}}, click the top face of the Base, then the bottom face of the Arm (look from below to see it). Set **Type** to Revolute. The arm now turns on the base.
3. Press {{key:J}}, click the far end face of the Arm, then the end face of the Head that faces the arm. Turn the view until you can see each face. Set **Type** to Slider and **Angle (°)** to 180. The head now slides out from the end of the arm.

Both joints may be listed with the same name. The word beside each one, revolute or slider, tells them apart.

## 3. Place the connectors and add the wire

1. Switch on {{ui:Settings}} › {{ui:Add-ons}} › **Harness in 3-D** and open its tab.
2. Under **Connectors**, press **Click parts to place connectors**. Click the top of the Base near a corner, then the top of the Head. Press {{key:Esc}}. Each connector now stays on its part.
3. Under **Wires**, press **Add a wire** and join the first connector to the second with a diameter of 3.
4. Press **Route**. The cable is drawn over the assembly.

## 4. Hold it with a clip

Under **Points and clips**, press **Click clips** and click the top of the Arm about halfway along. Press {{key:Esc}}. The cable is routed again through the clip, and the clip stays on the arm.

## 5. Turn the arm

Select the revolute joint and type 90 in **Angle (°)**. The clip and the head go with their parts, and the cable is routed again. Type 0 to put the arm back.

The route treats a part that is turned part way as a set of small boxes. With a clip on such a part, the panel can report a turn that is too tight at some angles. Look at those positions before you rely on them.

## 6. Check the whole travel of the head

1. Open **Route check along a motion**.
2. Under **Joint**, pick the slider: it is the one whose **From** and **To** are in mm.
3. Leave **From** 0, **To** 100 and **Steps** 12, and press **Run the check**.

With the default bend rule every step passes. The longest length is about 343 mm, with the head right out, and the shortest about 227 mm. The cut length adds the slack and the allowance at each end to the longest one: about 383 mm. Your numbers differ a little with where you clicked.

## 7. See the longest position

Click the last point on the chart. The assembly is shown with the head 100 mm out, where the cable is longest. Your joint values are not changed: **Back to the joint values** returns.

## What it does not do

The check moves one joint at a time. It works out the shortest path with your clearance, not the way a loose cable swings or hangs, and it is a planning aid: check the real cable's bend and flex life.

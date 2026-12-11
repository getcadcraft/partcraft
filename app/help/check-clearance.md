---
title: Check the clearance between a pin and its hole
summary: Join a 9.6 mm pin into a 10 mm hole and let Clearance check measure the gap, show where it is smallest and save the result as CSV.
section: tasks
order: 121
keywords: tutorial, clearance check, check clearance, minimum gap, smallest gap, pin and hole, fit, print in place, will it fuse, 3d printing, csv
---

A part that has to move needs a gap, and a gap that looks fine on screen can be too small to print. Here you join a pin into a hole and ask PartCraft how far apart they are. **This is in the lab**, not in a released PartCraft yet.

## Make the two parts

1. Make the plate: sketch a 30 × 30 mm square centered on the origin with a 10 mm circle at the origin, on the top plane, and {{ui:Extrude}} it 10 mm. Name it Plate and save it.
2. Make the pin the same way in a new part: a 9.6 mm circle at the origin, extruded 16 mm. Name it Pin and save it as a file of its own.

## Join the pin into the hole

1. Open the plate and choose {{ui:Assembly}}.
2. Choose {{ui:Insert}} ({{ui:Insert a part...}} on the ribbon) and pick the pin's file. It appears beside the plate.
3. Press {{key:J}}, click the top face of the plate, then the top end of the pin.
4. Type `-13` in **Offset (mm)**. The pin now stands in the hole and sticks out 3 mm at each end.

Both circles were sketched at the origin, so the pin lands in the middle of the hole.

## Measure the gap

1. Choose **Clearance check** (**Assembly › Clearance** in the toolbar, or on the ribbon's {{ui:Assembly}} tab).
2. Type `0.5` in **Gap (mm)** and choose **Check**.
3. One pair is listed: Plate<1> and Pin<1>, about 0.2 mm. Choose {{ui:Top}} under the view, then click the result. Both parts are tinted and a red mark shows where they come closest.

The figure reads 0.1998 mm rather than 0.2: the distance is measured on the triangles the round faces are drawn with.

## Try a smaller gap, and save the list

1. Type `0.15` in **Gap (mm)** and choose **Check**. "No pair is closer than 0.15 mm." So if your printer fuses anything under 0.15 mm apart, this pin has room.
2. Set the gap back to `0.5`, **Check**, then **Save CSV**. The file has one line for the pair: the two parts, the kind of result, the distance and a point.

What your own printer needs is something to find out on a test print: see [the gap ladder](topic:print-3d#find-the-gap-that-fits-your-printer-the-gap-ladder).

## More

Chosen pairs with their own gaps, the Smallest allowed gap of a motion study and what is not checked (the bodies of one part) are in [Check an assembly for clashes and motion](topic:check-assembly#check-clearance-what-comes-closer-than-a-gap).

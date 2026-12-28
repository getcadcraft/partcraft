---
title: Reference pictures to sketch and model over
summary: Put a photo or a scanned drawing on a plane or a flat face, give it its real size from a known distance, straighten a photo taken at a slant, and sketch over it.
section: tasks
order: 18
keywords: reference picture, reference image, background image, canvas, underlay, trace, trace over, photo, scan, blueprint, plan, calibrate, calibration, scale picture, straighten, perspective, deskew, paste picture, clipboard, image in sketch, bracket, copy a part
---

A photo of a broken bracket or a scan of an old drawing can stay in view, at its real size, while you sketch and model over it. Open the panel with {{ui:Views}} › {{ui:Reference pictures}}, or press {{key:Ctrl+K}} and type `reference pictures`. In the ribbon layout, use {{key:Ctrl+K}}: the ribbon has no button for it.

## Worked example: a flat bracket from one photo

Lay a flat part on a sheet of paper and photograph it with all four corners of the sheet in view. The example is an L-shaped bracket on an A4 sheet lying sideways (297 × 210 mm). Use your own part and your sheet's size.

1. In a new part, open {{ui:Reference pictures}}, choose {{ui:Add a picture…}} and pick the photo. It lands on the Top plane. If it is too small to click on, type a larger {{ui:Width (mm)}}, then press {{ui:Top}} under the view.
2. Choose {{ui:Straighten}} and click the sheet's corners: top left, top right, bottom right, bottom left.
3. Type `297` for the width and `210` for the height. The sheet is now square and its true size.
4. Select {{ui:Top plane}} in the feature tree and start a sketch. Draw round the bracket with {{ui:Line}} and put a {{ui:Circle}} on each hole, then {{ui:Exit the sketch}}.
5. {{ui:Extrude}} and set {{ui:Depth (mm)}} to the thickness of your part, 4 in the example.

A part traced this way is as accurate as your clicks, and its top face stands a little above the paper, so it can read slightly large. Measure one or two sizes on the real part and set them as dimensions in the sketch.

## Add a picture

1. Under {{ui:Add on}} choose where it goes: {{ui:Top plane}}, {{ui:Front plane}}, {{ui:Right plane}}, one of your own planes, or {{ui:Selected face}} (click a flat face in the view first). {{ui:The selection, else Top}} takes the picked flat face or the selected plane, and the Top plane when nothing is picked.
2. Choose {{ui:Add a picture…}} and pick a PNG, JPEG, WebP, BMP, GIF or AVIF file. A GIF gives its first frame. A HEIC photo works where your system can read it; if not, you are told, nothing is added, and you can save it as JPEG on the phone or computer first. The kind of file is found from the file itself, not from its name. Or, with the panel open, press {{key:Ctrl+V}} to paste a picture you copied.

The picture comes in see-through, with the part's edges drawn over it. On a picked face it is fitted inside the face. A picture longer than 2048 pixels on a side is reduced. While a sketch is open, a picture added with {{ui:The selection, else Top}} goes on the sketch's own plane.

## Give it its real size

1. Choose {{ui:Scale}} and click two points of the picture whose real distance you know, such as the two ends of a ruler in the photo.
2. Type the distance. It is in millimetres unless you add `cm`, `m` or `in`.

The first point stays where it is and the picture grows or shrinks around it. You can also type {{ui:Width (mm)}} directly.

## Straighten a photo taken at a slant

1. Choose {{ui:Straighten}} and click the four corners of something rectangular whose size you know, such as a sheet of paper lying beside the part: top left, top right, bottom right, bottom left.
2. Type its width and height, for example `210` and `297`.

The picture is redrawn as if seen square on, takes that size, and lies level where you clicked (turn it afterwards if the thing itself was at an angle). Only things in the same flat plane as the sheet come out true: the top of a thick part stands above it and looks a little large.

## Place it

- {{ui:Move}}: click a point, then where that point should go.
- **Drag it in a sketch** (0.16, in the lab): click the picture's name in the panel to choose it, open a sketch on the picture's plane and keep the Select tool. Drag the picture to move it. Drag a corner grip to resize it: it keeps its proportions and the opposite corner stays put. Drag the grip above the top edge to turn it about its middle. While you drag, the mouse wheel moves it, widens it or turns it by one step (see [Change sizes](topic:change-sizes#the-wheel-while-you-drag-other-things)). Each drag is one undo step and {{key:Esc}} puts the picture back. A locked picture does not drag, and a press on a sketch point or line over the picture drags that item instead.
- {{ui:Turn (°)}}, {{ui:Turn 90°}}, {{ui:Flip left-right}}, {{ui:Flip up-down}}.
- {{ui:Move to plane…}} puts it on another plane or on the picked face.
- {{ui:Opacity}}, {{ui:Hide}}, and {{ui:Lock}} so it is not changed by accident.
- {{ui:Brightness}} and {{ui:Contrast}} make a dark or washed-out photo easier to draw over (see below).
- The small × deletes it. {{key:Ctrl+Z}} takes any of these changes back, like other changes to the part. {{key:Esc}} stops a Move, Scale or Straighten that is waiting for clicks.

## Brightness and contrast (0.16, in the lab)

Under {{ui:Opacity}}, move {{ui:Brightness}} to the right to lighten a dark photo, and {{ui:Contrast}} to the right to make faint lines stand out (to the left to calm a harsh picture). Both run from -100 to 100 and start at 0; {{ui:Reset}} puts both back. They change only what you see, in the 3D view and under a sketch: the picture kept in the part is not altered. The two numbers are saved with the part, one {{key:Ctrl+Z}} takes back one change of a slider, and a locked picture's sliders are off. An older version of PartCraft opens the part and shows the picture without them.

## Sketch over it

Start a sketch on the plane or face that holds the picture: the picture shows under the sketch at the same scale, and you draw on top of it. Nothing snaps to the picture. To have the outline traced for you instead, once, see [A sketch from a photo](topic:sketch-basics).

With a picture of the front, side or top of a part on each plane, draw the outline of each view as a closed sketch, then make the body in one step with [Solid from outlines](topic:outlines).

## What a reference picture is not

It is saved in the part file, but it is never part of the solid, a drawing, an export or a render, and it is not a label stuck on the part. It stays where it was put: if the face it lies on moves or is deleted, the picture does not follow. A part keeps up to 24 pictures and about 7 MB of picture data. A part with pictures needs this version of PartCraft or a newer one: an older one says the file is from a newer version.

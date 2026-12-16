---
title: Symmetry check
summary: See which faces of a part have a mirror twin across a middle plane and which do not, such as a hole drilled on one side only or two roundings with different radii.
section: tasks
order: 97
keywords: symmetry check, mirror check, symmetric faces, symmetrical part, left and right the same, asymmetry, is my part symmetric, missing hole, twin faces, compare sides
---

A part that should be the same left and right can easily miss a hole on one side, or carry a 2 mm fillet on one edge and a 3 mm one on the other. **Symmetry check** colors every face by whether it has a partner across a plane you choose.

Open {{ui:Views}} and choose {{ui:Symmetry check}} (also under Evaluate in the ribbon). It works on the part in the Design workspace.

## The three classes

- **Twin**: another face of the same size and shape is its mirror image.
- **Itself**: the face's own mirror image lies on it. These are the faces that cross the plane evenly, such as the top of a box centered on the plane, or lie in it.
- **Nothing**: neither. The face has no partner on the other side. A face with a hole on one side only is Nothing, and so is the hole.

The card lists each class with its number of faces and its share of the part's surface area. Click a class name to select its faces. Click a face in the view to select it together with its twin. The colors differ in lightness as well as hue, and each row names its class.

## Plane and tolerance

**Plane** is one of the origin planes (YZ, the Right plane, to begin with; XY, the Front plane; ZX, the Top plane), a reference plane of the part, or a flat face: press **Pick a face** and click a flat face or a reference plane. The plane is drawn as a thin outline. To check across the middle of a part that is not centered on an origin plane, make a reference plane there first: see [Reference geometry](topic:reference-geometry).

**Tolerance** is how far apart two faces may be and still count as twins, 0.01 mm to begin with, from 0.001 to 1 mm.

The faces are compared through the flat pieces the view draws them with. On curved faces an extra allowance for those pieces is added to the tolerance, and the card says about how small a difference may not show there.

The plane and tolerance are kept in the part and saved with it, so the check shows again as you left it. Choosing them is not an Undo step. The check is made again after every change to the part. An older PartCraft opens the file and leaves the setting out. {{ui:Close}} or {{key:Esc}} gives the part its own colors back.

## What it does not do

It does not find the middle plane by itself, check the parts of an assembly against each other, or write a report. A face that is split into several faces on one side and left whole on the other shows as Nothing. Parts with thousands of faces and parts of several bodies have not been tried much; a part with more than 20000 faces is not checked.

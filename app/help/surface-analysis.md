---
title: Zebra stripes, curvature and face kinds
summary: Check how smooth a part's faces are with zebra stripes or curvature color maps, and click the part to read its curvature at a point.
section: tasks
order: 97
keywords: face kinds, face type, color faces by type, flat cylinder cone sphere torus, free-form faces, select all cylinders, check continuity, continuity of the part, edge continuity, kink, gap between faces, curvature hairs, hairs, zebra, zebra stripes, reflection lines, curvature, curvature map, mean curvature, gaussian curvature, principal curvature, largest curvature, smallest curvature, curvature at a point, radius of curvature, saddle, surface quality, continuity, tangent, g1, g2, smooth, crease, highlight lines
---

Two quick looks at how smooth a part's faces are, on any part in the Design workspace (the Form workspace has its own, for the form you are editing: see [Freeform shapes with Form](topic:form-surfaces)).

## Zebra stripes

Open {{ui:Views}} and choose {{ui:Zebra stripes}}. The part shows the reflection of a striped light, as a polished surface would:

- Where two faces join **tangentially** (a fillet on a flat, a smooth Gordon surface), the stripes run on across the join with a bend.
- Where they meet at a **crease**, the stripes break and jump.
- Where the curvature also matches (G2), the stripes flow on without even a kink.

Turn the view (drag, or a view-cube face): the stripes are drawn again from the new direction. **Stripes** sets how many there are.

## Curvature

Choose {{ui:Curvature}} in the same menu. A curved surface bends differently in different directions. At each spot there is a **largest** and a **smallest** curvature (1 divided by the radius of the bend), at right angles to each other. Bulging outward (convex) counts as positive, hollow (concave) as negative. **Show** offers four maps:

- **Mean curvature** (the one the menu opens): the average of the two. Blue where the part is hollow, pale where it is flat, red where it bulges. The card says at what curvature the colors reach full strength, in 1/mm and as a radius. This map is worked out from the triangles of the view, so sharp edges count as very curved; look at the faces between them.
- **Gaussian curvature**: the two multiplied. Red where both bend the same way (a ball, the outside of a ring), blue on a saddle (the inside of a ring), pale where the face is straight in one direction (a flat face, a cylinder).
- **Largest curvature** and **Smallest curvature**: each of the two by itself, blue for hollow and red for bulging.

The last three read each face's true surface where PartCraft knows it, and the triangles elsewhere. The card gives the range on the part and where the colors reach full strength.

## Face kinds

In the lab. Open {{ui:Views}} and choose {{ui:Face kinds}} (under Evaluate in the ribbon), or pick it in the card's {{ui:Show}} list. Every face of the part, on every body, is colored by its kind of surface:

- {{ui:Flat}}, {{ui:Cylinder}}, {{ui:Cone}}, {{ui:Sphere}}, {{ui:Torus}} (a ring shape, such as a rounded edge round a boss), {{ui:Free-form}} (spline), {{ui:Thread}} and {{ui:Other}}.

The card lists each kind with its number of faces; a kind the part does not have is left out. Click a kind to select all its faces, for example every cylinder before you look at hole sizes. The colors stay on when you change to another map and back, and are made again after a rebuild. Close the card to see the part's own colors. Nothing is saved in the part.

On the default kernel, swept and free-form faces and turned curves show as {{ui:Other}}. [Exact Solids](topic:bodies) tells free-form faces apart. An imported mesh with no faces of its own is all {{ui:Other}}.

## Curvature hairs

Choose {{ui:Curvature hairs}} in the {{ui:Views}} menu. Short lines stand on the part's faces, one every so often, each as long as the surface bends tightly there:

- **Flat faces** show only a dot: no bending, no hair.
- Where the part **bulges** (a rounded edge, a boss) the hairs point out of the part; where it is **hollow** (the floor fillet of a pocket, a bore) they point into the part.
- A tighter bend gives a longer hair, so a 3 mm fillet shows longer hairs than a 10 mm one, and a dip or a jump between two faces is seen at once.

The card has:

- **Density**: coarse, medium or fine, the number of hairs along the part.
- **Scale**: **Auto** fits the longest typical hair to a share of the part's size; **A number** sets the hair length for each 1/mm of bending. Halve it and the hairs are half as long. A hair longer than the limit (about a sixth of the part) is cut short and drawn in a second color; the card counts them.
- **Mean** or **Largest**: the average of the two bends, or the larger of them. A hair then stands for the largest bend found, and the card says it as a radius ("Largest bending found: a radius of 3 mm"), always from the larger of the two.
- When the grid had to be thinned to keep the view quick, the card says so.

Select one or more faces (Shift-click for more) to see hairs on those faces only; select nothing for the whole part. The hairs are made again after a rebuild, so changing a fillet from 10 to 5 shows the longer hairs at once. They can be on together with a color map. Choose the command again to turn them off.

No hairs are drawn next to an edge sharper than the 40° smoothing angle where the bend is read from the triangles: there it would be huge and mean nothing. Faces that PartCraft knows exactly give their true curvature right up to the edge. The Form and Surfaces workspaces have their own checks and are not changed by this view.

## Check continuity of the part

Choose {{ui:Check continuity of the part}} in the {{ui:Views}} menu (or under Evaluate in the ribbon). It looks at every edge where two faces of the solid meet and lists the ones that meet less smoothly than they should: a **gap** (the faces do not reach each other), a **kink** (the faces meet at a small angle, such as a plate bent by 2°) or, if you ask for it, a **curvature jump**. The card over the view has:

- **Faces should be**: **Tangent (G1)** asks for no gap and no kink; a fillet joins a flat face tangent, so it is fine. **Tangent with equal curvature (G2)** also asks for the curvature to match; a round next to a flat face then shows as a miss, because the round bends and the flat does not.
- **Gap**, **Angle** and **Curvature**: the largest values allowed, filled with the defaults (0.01 mm, 0.1°, 0.001 1/mm). The curvature counts only when you ask for G2.
- **Sharp-edge limit** (30° to begin with): an edge where the faces turn by more than this is an intended corner, such as the edge of a box, and is left out. The card says how many were left out.
- **Run**. Each miss is a line in {{ui:Problems}} with the two faces and the measured value (a kink to 0.1°), and a button on the card; both go to the edge: it is selected and the view zooms to it. While the card is open the edges that were checked are marked in the view, the misses in ochre and the rest in green.

On the exact kernel the angle is read from the true surface of each face and the curvature across the edge from planes and cylinders (an edge between other kinds of face is checked for gap and kink, and the card says so when you ask for G2). On the default kernel the part is built from facets: the card says **Measured on faceted faces** and reports tangency only, never curvature. A part with no solid shows "nothing to check".

The settings stay while PartCraft is open, and the check is made again after each rebuild. Nothing is saved in the part. Parts opened from other programs with very small faces, and meshes from scans, have not been tried.

## Curvature at a point

With any of the four maps showing, click the part. A numbered mark is placed and the card lists, for that point:

- **Largest** and **Smallest** curvature, each with its radius ("straight" where there is no bend);
- **Mean** and **Gaussian** curvature;
- **exact face** when the figures come from the face's true surface (flat, cylinder, cone, ball, ring, and the swept and spline faces of the exact kernel), or **from the mesh** when they are estimated from the triangles around the spot (an imported mesh, or a face with no known surface). An estimate is close on a finely divided surface and rougher on a coarse one.

Two short lines at the mark show the two directions: one in the text color (dark on a light theme) for the largest, green for the smallest. Where the surface bends the same in every direction (a flat face, a ball) there are no lines. The figures are in 1/mm and mm, or in inches when the part measures in inches.

Click as many points as you like. The **×** on a point removes it, **Clear** removes all, **Copy** puts the readings on the clipboard and **Save CSV** saves them as a file. The points are read again when the part changes: each moves to the nearest spot of its face, and a point whose face is gone is removed, with a note saying which. They stay while PartCraft has this part open and are never saved in the part. While a curvature map shows, a click on a face reads it instead of selecting it; close the card to select faces again.

## The card

Zebra stripes, curvature and face kinds open the analysis card at the bottom left of the view, which also holds the [draft analysis](topic:draft-analysis). Switch between the maps with **Show**. Choosing the open one again in {{ui:Views}}, {{ui:Close}} or {{key:Esc}} turns it off. The colors follow the part as you change it; nothing is saved in the part.

## Curvature comb: tooth length and density

With **Curvature comb** ticked in the Surfaces panel, two sliders appear: **Tooth length** (the longest tooth as a share of the biggest curve or edge; 10 % is the usual picture) and **Density** (how many teeth each curve gets, 64 usually). They are the same two settings as the sketch's curvature comb (see Sketch curves) and are kept with the part.

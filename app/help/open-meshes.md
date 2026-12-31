---
title: Open an STL, OBJ, PLY or 3MF as a solid body
summary: Turn a mesh from a scanner, a 3D-printing site or another program into a solid you can cut, add to and sketch on; what PartCraft repairs on the way, and what it cannot.
section: tasks
order: 88
keywords: place a scan, align scan, move a scan, scan to model from, three point, best fit, reference mesh, stop, cancel, 3mf colors, open with colors, opening a large file, stl, obj, ply, 3mf, step from mesh, part script from mesh, feature recognition, mesh, mesh to solid, convert mesh, scan, watertight, repair, holes, gaps, units, up axis, imported body, flat faces, nastran, nas, bdf, analysis mesh, finite element
---

PartCraft opens STL, OBJ, PLY (in the lab) and 3MF meshes as **solid bodies**. The body works like any other solid: cut it, add to it, drill it, pattern it, use it in an assembly or for machining, and sketch on its flat faces. It has no history of its own: a mesh is only triangles, so its sizes cannot be changed, only added to or cut from.

## Open a mesh

1. Choose {{ui:Open}} or press {{key:Mod+O}}, and pick the `.stl`, `.obj`, `.ply` or `.3mf` file. Or drop it on the 3D view.
2. PartCraft reads it, repairs what it safely can and shows what it found: how many triangles and points, each repair, and whether the mesh now **closes**.
3. Check **Units in the file** and **Up in the file**. STL and OBJ do not say their units, so millimeters is the guess; a 3MF file says its own. The **Size here** line shows the body's size with your choice, so a part that comes in 25.4 times too small is easy to spot (it was in inches).
4. If the part on screen is empty, choose {{ui:Open as a body}}. If it already has features, choose **Use it to** (add to the part, cut from it, or keep only the overlap), then {{ui:Add to this part}}, or {{ui:New part}} to start again with the mesh. With an assembly on the screen, the file opens as a part of its own in a new tab ([several files open](topic:several-files-open)): it is not added to the assembly, nor to a part in another tab.

An **Imported1** feature appears in the history. The status bar says, for example, "bracket.stl is a solid body: 15200.512 mm³, 14 flat faces to sketch on."

## Stop a file that is still opening (in the lab)

A file that takes more than a moment to open shows a card with its name, what is happening and a {{ui:Stop}} button ({{key:Esc}} does the same). The window stays live while the file is read. It works the same for {{ui:Open}}, a file dropped on the view and a file handed over from your documents.

- **STL, OBJ, PLY and 3MF:** Stop during reading or repair leaves your part as it was.
- **A `.partcraft.json` part or assembly:** Stop works while the file is read. Once PartCraft starts replacing the part on screen it cannot be stopped, and the card says so; this Stop does not bring the earlier part back.
- **STEP, BREP, 3DM, NASTRAN, DXF, DWG and KiCad boards:** Stop during reading leaves your part as it was. Nothing arrives later, and you can open the same file again.
- **`.sc`, `.solidcraft`, `.FCStd`, `.sldprt` and `.sldasm`:** Stop works while the file is read and while its shapes are worked out.
- **Once your answer in a dialog has started building the part**, that step is not on this card and has no Stop. To take it back, use Edit > Undo.
- **Formats read by the conversion engine** (IGES, USD and others) have their own panel with {{ui:Cancel}}.
- **No Stop** for files that an add-on reads, or when your browser cannot start a background reader (the card then says that reading cannot be stopped).

## Mesh to solid: exact faces, a STEP file and a script (0.16, in the lab)

Open the mesh, go to the Surfaces workspace and choose {{ui:Mesh to solid}}. It does in one step what you would otherwise do by hand: it fits flat and round faces to the mesh, stitches them into a solid and shows a report with what it found and how far, as measured, the mesh lies from the faces; {{ui:Each face}} lists every face with its surface and its largest distance.

It then tries to read the faces as simple features:

- a box, along the axes or turned, or a round bar;
- round bosses;
- round holes square to a face, through or blind;
- rounds of one radius along the box's edges.

The features are built again and compared with the mesh. They are kept only when the volume agrees within 0.1 % and the checked points lie on the rebuilt surface. Where two or more rounds meet at a corner, the built-in kernel miters them and your mesh may round them like a ball; those corners are left out of the point check, and the report says so.

The box then offers:

- {{ui:Download STEP}}: with features, exact planes, cylinders and rounds; without them, the fitted faces, or the mesh's own flat triangles when fitted faces do not close up. The report says which.
- {{ui:Download script}}: a part script. With features it is the box, the rounds, the bosses and the holes as steps. Without them it is one import line that names the STEP file (keep the two files together), and its first line says why. Running that script needs {{ui:Exact Solids}}.
- {{ui:Open the script as the part}} (with features): the part's history, the mesh body among it, is replaced by the steps in one undo step. The command reads the solid as built, so anything you added to the mesh is read with it.

{{ui:Run again}} takes another tolerance. An open mesh is not turned into features. Not read as features: pockets and steps, slanted faces, chamfers, countersinks, rounded rims of holes, different radii on different edges, and free-form surfaces.

From a command line: `partcraft mesh-to-solid scan.stl --step out.step --script out.pcscript --report`. `--up y` when the file's up is Y (Z is assumed), `--tol 0.05` sets the tolerance.

## A plate with holes, made editable (0.16, in the lab)

A flat plate from a STEP, STL, OBJ, PLY or 3MF file, or from a scan, can be turned back into steps you can change: an outline sketch, an Extrude, Hole features and hole patterns.

To learn it by doing, follow [Make a plate from an STL editable](topic:make-a-plate-editable).

1. Open the file as a new part, go to the Surfaces workspace (in the ribbon layout: the {{ui:Studies}} tab, then {{ui:Surfaces workspace}}) and choose {{ui:Mesh to solid}}.
2. Choose {{ui:An editable plate with holes and patterns}}. A preview lists the thickness, the outline's lines and arcs, the holes by kind and size, the patterns found, the rounding used and how far the rebuilt plate stands from the file.
3. Choose {{ui:Make it editable}}. The steps are added in one go. The opened body is not removed: it becomes a reference body, which may still show faintly in the view and which you can delete. One undo brings it back as it was.

**What is read.** One plate of even thickness, with sides square to its faces. The outline and any slots or windows become lines, arcs and circles in one sketch, with relations and dimensions. Round holes can be plain, counterbored or countersunk (90° or 82°), through or blind, from either face. Equal holes become a grid (up to one place in ten may be empty), a row of three or more, or a circle pattern (all round, or four or more on part of a circle); the rest stay single holes.

**Sizes.** A STEP file's own faces give lengths to 0.01 mm. A mesh is fitted, and its lengths are rounded to 0.05 mm, hole diameters to 0.1 mm and angles to 0.5°. The preview says which was used.

**Scans.** Scatter of up to 0.1 mm on a plate about 100 mm long has been tried. The rebuilt plate must then lie within five times the scatter of every checked point, and within the scatter on average, or it is refused with the numbers. A mesh that does not close can be opened with {{ui:Open as a scan to read a plate from}}; both faces must be at least half there, and the outline comes from the better one.

**Refused, with the reason:** bent or raised parts, stepped blocks, tapered sides, a body thicker than a third of its width or thinner than 2 % of its length (and 0.3 mm), pockets that are not round holes, and countersinks of other angles. The part must hold the one opened body and no other solid steps.

## Large meshes (in the lab)

An opened mesh of up to two million triangles can be added to the part, cut from it or used to keep only the overlap, and later steps (an Extrude that cuts, an Extrude that joins, pattern and the rest) work on the result. The file opens with a card that says it is being read and repaired. A part with more than 100,000 triangles of opened mesh is rebuilt in the background: you can go on using the page (at two million triangles it can pause for a moment as a step starts or its result appears), the status line names the step being built and {{ui:Stop}} ({{key:Esc}}) leaves the part as it was. The saved part holds the mesh once.

Above two million triangles the open box says how many the file has and what was measured, and offers {{ui:Open with fewer triangles}}. That keeps a simpler surface, which can differ from the file by a small distance, and the status line says by how much. {{ui:Stop}} on the card shown while it is made opens nothing: there is no new tab, and the part in front keeps its changes. Leave it off to keep every triangle. The limit of three million stays.

Times measured on a workstation for a closed ball of 160 mm with a 200 mm block, in seconds, not counting the drawing of the view:

| Triangles | Open and repair | Add | Cut | Intersect | Slot and boss after a cut | Reopen and rebuild |
|---|---|---|---|---|---|---|
| 250,000 (lab server) | 1.9 | 2.5 | 3.6 | 3.5 | 5.7 | 3.1 |
| 1,000,000 | 1.4 | 2.1 | 2.4 | 1.4 | 3.3 | 3.2 |
| 2,000,000 | 2.3 | 4.2 | 4.8 | 2.8 | 6.4 | 6.5 |

The 250,000 line was measured on the slower, busy lab server. Your computer and its graphics card decide how long drawing and turning a large mesh take: on a workstation graphics card, drawing a 2,000,000 triangle body alone took about 1 thousandth of a second a frame. Reopening a saved part that holds a mesh this large can hold the page for a few seconds while the file is read. Designer is responsible for confirming values.

**Preview.** The colored preview of a ready shape's Cut or Intersect is drawn from a lighter copy of a large mesh, and the panel then says "Preview simplified". The part itself is never made from the lighter copy.

**Combine.** Joining separate bodies with Combine needs the Exact Solids add-on, and it does not take meshes. Use {{ui:Use it to}} and later steps instead.

## NASTRAN meshes (.nas, .bdf)

Open an analysis mesh the same way: pick or drop the `.nas`, `.bdf` or `.dat` file. Read are nodes (`GRID`), shell elements (`CTRIA3`, `CTRIA6`, `CQUAD4`, `CQUAD8`), solid elements (`CTETRA`, `CPENTA`, `CHEXA`, with or without midside nodes) and property numbers (`PSHELL`, `PSOLID`), in short, long and comma-separated lines. The format states no unit and no up axis, so check **Units in the file** (millimeters is the guess) and **Up in the file**.

With solid elements the body is their outer surface (up to 50 solid elements: one closed piece each), and shell elements are counted but not shown. With shell elements only, the shells must close to make a solid body. The elements themselves are not kept: the body is a mesh body, and a study on it makes its own mesh.

The [Open report](topic:open-report) always opens for these files. It lists the number of nodes and of each element type, and every card that was not read, by name (materials, loads and supports among them). Coordinate systems are not applied. Include files are not followed and superelements are not read; their cards are named in the report. Files can be up to 200 MB, with up to 5 million nodes and 5 million elements. This is in the lab build.

## What PartCraft repairs

| Repair | What it means |
|---|---|
| Doubled corners joined | An STL repeats every corner for each of its triangles; they are joined into one point |
| Triangles with no area removed | Slivers whose corners lie on one line |
| Doubled triangles removed | A triangle written twice is kept once; two facing opposite ways (an inner wall) are both removed |
| Small gaps closed | Edges that almost meet (within a thousandth of the part's size) are joined |
| Holes filled | An opening whose border lies flat is filled whatever its size; a warped one only when it is small |
| Triangles turned to face outward | Triangles facing the wrong way are turned to agree with their neighbors, and the whole surface to face out |

## Settings in a 3MF (in the lab)

A 3MF saved by a slicer carries its settings beside the shape. PartCraft keeps the text files under `Metadata/` (at most 2 MB each, 8 MB together) with the part, saved in the part file and so in packages. Pictures and G-code are not kept; the import box names them. The **Print stage** shows **Settings from the file** with **View** and **Remove**. When you write a 3MF again, their keys go out unchanged; a setting you change in the panel takes the place of theirs. Per-object settings are written only while the number of objects is the same.

## Colors in a 3MF (in the lab)

A 3MF with colors opens with them on the body, for each object and for each triangle: the colors of its base materials and of its color groups, as the 3MF standard writes them. The import box says how many colors were read. They are saved with the part, the **Show the file's colors** switch in the part's properties turns them off and on, and {{ui:Export}} › {{ui:3MF, for 3D printing}} writes them back. Keep the colors in the {{ui:3MF colors}} window that opens first. Where colors share a surface they are written on each triangle; solids that are each one color stay one object for each color.

**See-through.** A color with transparency (the alpha of the color) keeps it: the body opens see-through, as if you had set its transparency in the body list. When every object in the file has the same transparency, the whole part is see-through; when they differ, each object comes in as a body of its own with its own transparency. {{ui:Export}} › {{ui:3MF, for 3D printing}} writes it back. The lowest a body can be shown is 10%, so clearer colors, and fully clear ones, come in at 10%; the import box says so. A body has one transparency: where faces of one object differ, the value on most of its area is used and the box says that transparency per face was not kept. Above 400 objects with differing transparency the file opens solid.

Not read: paint that a program stores in its own private way, pictures on the surface (textures) and mixed materials. A triangle whose corners have different colors takes the color of its first corner. A triangle the repair adds to close a hole has no color of its own (in an exported 3MF it has the color of its object, or gray). A file may hold up to 4,096 colors; above that the most used are kept.

## When a mesh does not close

A solid needs a surface with no openings. When PartCraft cannot close one, the dialog says how many openings and open edges are left, and there is no solid body to add. You can still keep the mesh **as a scan to model from**: a see-through [reference body](topic:bodies#reference-bodies) that keeps the file's own points; the status line says that it is in as a reference body. Check **Units in the file** and **Up in the file** in the same box, then choose {{ui:Keep as a scan to model from}} (a new part) or {{ui:Add to this part as a scan}}. To get a solid instead, close the openings in the program that made the mesh, or export it again as a closed (watertight) mesh, and open it again. The reference tick cannot be cleared on an open mesh.

PartCraft leaves an opening alone when filling it could guess wrong: a large warped hole, or two openings in the same plane (a ring-shaped face that is missing, where filling each border would cover the hole in the middle). An edge shared by more than two triangles is also reported: such a surface does not have one clear inside.

## Place a scan (0.16, in the lab)

A scan or a mesh from another program rarely sits where you want it. **Place a scan** moves and turns it. It is offered once after you keep a mesh as a reference, and the button {{ui:Place a scan}} is in the properties of every imported mesh (solid or reference). Nothing is scaled or mirrored. The position is kept in the part file, the file says it is newer so an older PartCraft does not show the mesh in the wrong place, and it applies to everything that reads the mesh: the view, the solid, exports and Mesh to solid.

Four ways; you can use one after another:

- **Typed:** move along X, Y and Z and turn about X, Y and Z, in degrees (applied X first, then Y, then Z). The part's Y axis points up. Turn about the scan's middle or about the origin. The boxes show the total so far.
- **Three points:** click three points on the scan, then where each belongs: a corner, snap mark or sketch point of the part, or typed as x, y, z. All three pairs are used together (least squares): the scan goes where the leftover distances are smallest, and each leftover is shown. Three points on one line are refused.
- **Flat area:** click a flat area of the scan. PartCraft grows it from that triangle over neighbors that tilt less than the **Area tolerance** (3 degrees to start). Then click a flat face of the part or a plane, or choose one from the list. The area is turned onto it by the smallest turn and moved square to the plane only, so it stays where it was within the plane. {{ui:Flip}} turns it to face the other way.
- **Best fit:** turns and moves the mesh onto the bodies of the part (never onto itself), with a {{ui:Stop}} button, and shows the distance left. The fit is judged like [Compare with a file](topic:compare-with-a-file); a poor fit is said so.

{{ui:Clear placement}} puts the mesh back where the file has it. {{ui:OK}} keeps the position as one undo step; {{ui:Cancel}} or {{key:Esc}} puts it back as it was. If a solid import with sketches on its faces is moved, the sketches move with it.

To learn it by doing, follow [Put a scan where it belongs](topic:place-a-scan).

**Good to know.**

- Choosing another step in the history, leaving the design tools, or bringing an assembly or another file to the front closes the panel and puts the scan back. Choose {{ui:OK}} first to keep the position.
- While an assembly is in front, the scans and other imported reference bodies of a part are not shown, and the offer to place a scan is gone. Go back to the part and its scans are there again; {{ui:Place a scan}} stays in the properties of the mesh.
- Three points and Flat area need a click on the scan. A click near a corner of the scan takes the corner.
- Typed lengths follow the part's units, and the axes are the part's own.
- No setting changes: only the position of that imported mesh.

## Sketch on its flat faces

Flat areas made of many triangles are merged into one **flat face** each, so a sketch can sit on them: click the face and choose {{ui:Sketch on this face}}. A face that is cut or added to later stays a face. Round areas (a hole, a fillet) stay triangles: they are not faces you can pick, and the view draws their outline from the angle between triangles.

## Change it later

Select **Imported1** to see the file it came from, how many triangles it has and what was repaired. **Units in the file**, **Up in the file** and **Use it to** can be changed there, and {{ui:Place a scan}} moves it; each change is one undo step.

## Where it is kept

The repaired mesh is stored **inside** the `.partcraft.json` file, so you do not need the mesh file again. A part file with a mesh body is version 5: an older PartCraft refuses it by its version. A 200,000-triangle mesh adds about 1.2 MB.

## Limits

- At most 3 million triangles and 200 MB in one file. See **Large meshes** above for what was measured.
- A body made from a mesh is built by the mesh kernel. With the exact kernel on (developers only), it says so and is not built.
- OBJ materials, texture coordinates and free-form curves are left out. Of a 3MF, the standard colors are kept (see **Colors in a 3MF** above); pictures on the surface, mixed materials and support objects are left out (the dialog says how many).
- The body is as fine as the mesh: a coarse STL gives coarse round faces. Holes you drill into it are as round as your own features.

The [Open report](topic:open-report) lists what was read, what was left out and what is wrong with the result, and is kept with the part.

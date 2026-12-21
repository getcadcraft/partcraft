---
title: Open a STEP file and build on it
summary: Bring a supplier's or another CAD program's STEP model into PartCraft as a solid body, as a new part or added to the current one, set which way is up, and add sketches and features to it.
section: tasks
order: 87
keywords: step, stp, shapes and combines, csg, block, cylinder, cone, sphere, torus, boolean, import, open step, ap203, ap214, ap242, supplier model, dumb solid, imported solid, up axis, z up, y up, triangles, faceted, assembly step, pmi, tolerances, datum, feature control frame, gd&t, material, density, mass
---

PartCraft opens STEP files (`.step` or `.stp`, AP203, AP214 and AP242) as **solid bodies** you can sketch on, cut, drill and combine with your own features. The body has no history of its own: you cannot change the dimensions it was made with, only add to it or cut from it.

This version builds every part with the mesh kernel, so a STEP file is **read as triangles**: flat faces stay flat, and curved faces (cylinders, cones, spheres, tori, B-spline surfaces) become many small flat ones. Its volume comes within a fraction of a percent of the exact one. Keeping curved faces exactly needs an exact kernel, which is not in this version.

## Open a STEP file

1. Choose {{ui:Open}} or press {{key:Mod+O}}, and pick the `.step` or `.stp` file. Or drop it on the 3D view.
2. PartCraft reads the file and shows what it found, for example: "AP214 file: 1 solid, 10 faces, read as triangles." Below are the triangle count, anything it had to leave out or join, and whether the result closes.
3. Check **Up in the file**. A STEP file says its own unit (millimeters, inches, meters…); PartCraft converts it to millimeters, so **Units in the file** shows Millimeters, "the file says so". **Size here** shows how big it will be.
4. Choose {{ui:Open as a body}} for an empty part, or {{ui:Add to this part}} / {{ui:New part}} when the part already has features. Adding asks what to **Use it to** do: add, cut or keep only the overlap.

An **Imported1** feature appears in the history, and the status bar says, for example, "plate.step is a solid body: 57995.937 mm³, 6 flat faces to sketch on."

## An assembly STEP

An assembly comes in as **one body** with every part where the file places it ("3 parts placed in the file come in where they stand"). A part used twice comes in twice. The names of the parts and the assembly tree are not kept. To keep names, use [Open many STEP files at once](topic:open-many-step-files): it can name parts by the product, by the solid's own name or by the file.

## Set which way is up

Most CAD programs use Z up; PartCraft uses Y up. By default PartCraft turns the file so its Z points up here. If the part arrives lying on its side, select **Imported1** and set **Up in the file** to **Y up**. **Units in the file** and **Use it to** can be changed there too; each change is one undo step.

## Build on it

- Click a flat face of the body and choose {{ui:Sketch on this face}}. The flat faces of the STEP model keep their place when the body is rebuilt.
- Add cuts, holes, bosses, patterns and mirrors as on any part.
- Check its size in the **Part** box: volume, surface area, size.

Fillets, chamfers and shells need the exact kernel, as on any part in this version ([The mesh kernel](topic:solid-kernels)).

## Where it is kept

The triangles are stored **inside** the `.partcraft.json` file, so the part file is self-contained: you do not need the STEP file again.

## Messages

| Message | What it means |
|---|---|
| '"part.stp" is not a STEP file (it does not start with ISO-10303-21).' | The file is not plain STEP text. Ask the sender for an AP203, AP214 or AP242 STEP file |
| "The STEP file could not be read: its data section is missing or damaged." | The file is cut off or damaged. Copy it again |
| "The STEP file holds no solid or surface body: there is nothing to bring in." | The file holds only drawings, points or data. Ask for a solid |
| "That STEP file is too big (over 60 MB) to import here." and the reader's other limits (entries, faces, triangles) | Simplify the model at the source, or send parts one by one |
| "… damaged lines in the file were skipped." | Some lines could not be read; the rest came in. Check the body |
| "… faces could not be made into triangles and were left out." | Those faces leave holes, which PartCraft tries to fill; if the body does not close, it is not added |
| "… faces of a kind that is not read (…) were skipped." | A rare surface type. Ask for the model with plain or B-spline surfaces |
| "It does not close …" | The faces do not make a closed solid (a surface model, or faces left out). PartCraft shows the openings and adds nothing |

## Colors of the file (0.14, in the lab)

When the file gives colors to its solids, shells or faces (including colors named in the file, such as red or cyan, and colors given to a placed copy in an assembly), PartCraft reads them. The Open box says how many bodies had colors. The part comes in with those colors; a face that has its own color keeps it over its solid's color. An assembly still comes in as one body, with the colors on its faces. Where a file gives no color, the part shows in the usual gray. A transparency in the file is read but not shown.

In the Part panel, {{ui:Show the file's colors}} switches them off and on: off uses the part's own finish. It rebuilds the part, and Undo takes it back. {{ui:Export}} to 3MF, GLB and OBJ writes the colors, one piece for each color.

## Material of the file (0.15, in the lab)

When a STEP file names a material and its density, the Open box has one line, for example "Material from the file: Steel (A36), 7.85 g/cm³.", and a part with no material of its own takes that material, so {{ui:Measure}} › {{ui:Mass properties}} gives the mass at once. The density is converted from the unit the file gives (kilograms per cubic meter, grams per cubic centimeter and other mass per volume units).

- The file's own density is kept, also when your list or the built-in list has a material of the same name. The box says so.
- A file that gives a density without a unit that can be read: the name is shown, the density is not taken, the part's material is not set, and the report says why.
- A file that names more than one material: the first solid's is taken and the report says how many there are.
- Adding to a part that already has a material keeps the part's own. A body added to cut or to keep the overlap, or brought in as a reference body, does not set the material.
- To write a material into a STEP file, see [Material and density in a STEP file](topic:export-files#material-and-density-in-a-step-file).
- {{ui:File}} › {{ui:Open many STEP files…}} gives each part the material of its file.
- Not read: stiffness, strength, thermal values, and a different material for each solid. Files from other programs that record the material some other way may show no material.

## Tolerances stored in the file (0.16, in the lab)

An AP242 file can carry the designer's datums, geometric tolerances and toleranced dimensions (often called PMI). When you open such a file as a part, PartCraft puts them on the faces they belong to:

- a **datum flag** for each datum, a **tolerance frame** for each geometric tolerance, and a **dimension** with its tolerance for each diameter, radius or distance the part can measure;
- a **size note** where the part cannot measure it (an angle, a fillet radius, a fit class), with the file's own numbers;
- the **callouts the file draws** (their lines, as the other program drew them), for items that have no symbol.

The status line says how many of each were placed and what was not read, and the [Open report](topic:open-report) keeps those lines. The symbols are listed in the **Annotations** folder of the tree; the drawn callouts are listed under **From the file**, with one button to hide them and one to draw them also for items that already have a symbol. Everything is saved with the part. See [Datum flags and tolerance frames on the part](topic:tolerances-on-the-part) to edit them or send them to a drawing.

Limits: the body must close to be opened at all. An assembly's tolerances are placed only for the first copy of a part. A body brought in as a reference body gets none. For STEP, tolerances are read when a file is opened as a body with PartCraft's own STEP reader, not when a converter reads the file for it (Inventor and Creo parts have their own reading of toleranced dimensions: [Datum flags and tolerance frames on the part](topic:tolerances-on-the-part#toleranced-dimensions-of-ipt-and-prt-parts-016-in-the-lab)), and not from {{ui:Open many STEP files}}. Writing STEP does not write them back.

## A solid given as shapes and combines (0.16, in the lab)

Some STEP files do not describe a solid by its faces. They describe it the way you would build it: a block, a cylinder, a cone, a sphere or a torus, joined, cut or intersected with each other. When you open such a file, PartCraft builds it as **steps** you can edit:

- each shape becomes a **Shape** step (Box, Cylinder, Cone, Sphere or Torus), named as the file names it where the file gives a name;
- each union, difference or intersection becomes a **Combine** step (Join, Cut or Intersect), in the order of the file;
- the whole file opens as **one undo step**, and the part is set to Exact Solids, which builds Combine. The status line says so.

Change a size in {{ui:Properties}} and the part rebuilds: a cylinder cut through a block, its diameter changed from 10 to 16, makes a bigger hole. A file in inches comes in in millimeters with the sizes right.

If the file also holds the solid by its faces, the window asks **Open as**: **Shapes and combines (editable steps)** or **Faces (as one body)**, which is how every other STEP file opens.

What does not come in as steps: a file with a shape this version does not read (a half space, a wedge, an extruded or revolved face solid, an unlimited plane) is not built from the tree. If the file also has the solid by its faces, it opens by its faces as before; if it has not, the window says in words which shape stopped it. A tree nested more than 200 deep, with more than 5,000 parts, or one that refers to itself is refused in words. A cone whose half angle is 90 degrees or more, or that narrows past its point, is refused too.

To write a part back this way, see **Solid as** in [Export for printing, STEP and DXF](topic:export-files).

## Limits

- Curved faces are drawn and measured as flat facets, as in every part this version builds. PartCraft keeps the file's own flat faces, cylinders, cones, spheres and tori with the body, so {{ui:Export}} › {{ui:STEP AP242 (exact solid)}} writes them back as true surfaces, holes as holes, together with the features you add. Faces the file gives as splines, sweeps or surfaces of revolution stay facets in the export. A part saved before 0.9.1 has no kept surfaces: open the STEP file again to get them.
- {{ui:Export}} › {{ui:DXF of the sketch or flat face}} with a flat face picked writes a round hole of the file as a true circle.
- {{ui:Open}} does not keep the file's product names or assembly structure; {{ui:Open many STEP}} does keep product names and where each part sits: [Open many STEP files at once](topic:open-many-step-files).
- A STEP file also opens **With exact surfaces**: the import box has a button that puts its faces on their true surfaces, with their trims, into the Surfaces workspace. See [Open IGES or STEP with exact surfaces](topic:open-other-cad-files).
- Besides STEP, PartCraft opens STL, OBJ and 3MF meshes ([Open an STL, OBJ or 3MF](topic:open-meshes)) and `.3dm` files ([Open a .3dm model](topic:open-3dm-files)) as solid bodies. FreeCAD `.FCStd` files open as a new part ([Open a FreeCAD file](topic:open-fcstd-files)), and `.sc` and `.solidcraft` designs from their saved solids ([Open a .sc design file](topic:open-sc-files)). `.sldprt` and `.sldasm` files open too ([Open .sldprt and .sldasm files](topic:open-solidworks-files)). IGES and several other programs' own files open as solid bodies through the conversion engine: [Open IGES, Inventor, Fusion, CATIA and other CAD files](topic:open-other-cad-files).
- A part with a STEP solid imported by a build that had the exact kernel keeps the STEP text; this version skips that feature ("not built"). Open the STEP file again to bring it in as triangles.

The [Open report](topic:open-report) says what was read from the file (bodies, faces) and what was left out.

---
title: Export for printing, STEP and DXF
summary: Export the part as STL or 3MF for 3D printing, as GLB, OBJ or PLY for web pages and renderers, as an exact STEP solid for other CAD and CAM programs, and a sketch or a flat face as DXF for laser and waterjet cutting.
section: tasks
order: 130
keywords: queue, watch a folder, another machine, cadcraft queue, export server, unattended export, assembly export on save, split by color, split by colour, one solid per color, export, presentation, pptx, slides, slide show, export on every save, write now, write on release, dwg of each sheet, vrml, wrl, amf, scad, script, additive manufacturing file, save a package, package, zip, send to a supplier, share, save as, glb, gltf, obj, ply, web page, renderer, game engine, ifc, bim, property sets, stl, 3mf, 3d print, slicer, colors in 3mf, multi color print, multicolor, filament, one color, merge colors, filament number, face color, color a face, color one face, paint a face, step, stp, brep, opencascade, exact step, material in step, density, b-rep, ap242, ap214, ap203, ap203 edition 2, config control design, cam, machine shop, milling, dxf, laser, waterjet, cnc, flat pattern, profile, mesh, faceted, template, full size, 1:1, print at 100 percent, tiled pdf, poster, registration marks, nastran, nas, bdf, analysis mesh, finite element, export bodies, picked only, shown only, only some bodies, saved view, as saved view, only some parts, export some parts of an assembly, current view, flat lines, 3d view as dxf, save the view as dxf, view to dxf, tangent edges
---

Exports are copies in other formats. Keep the `.partcraft.json` file too: it is the only file PartCraft can open again and edit.

All exports work on the part on screen, in millimeters (GLB is in meters, its format's rule; STEP is in the part's unit). In an assembly, STL, 3MF, FBX, GLB, OBJ, PLY, STEP and Drawing (PDF) export the whole assembly instead: see [Parts list, exploded views and moving parts](topic:assembly-bom-explode). To print the parts of an assembly, each lying on the bed, use {{ui:Parts for printing (assembly on the bed)…}}: see [Print the parts of an assembly](topic:print-assembly-parts). If there is no solid yet: "There is no solid to export yet."

To check what you exported, compare the part with the file you wrote: [Compare with a file](topic:compare-with-a-file). The part remembers the STL, 3MF, OBJ, GLB and STEP files it exported, so that card also says whether a file is exactly one of them.

To let someone else see who sent a file and that it has not changed, sign it (lab build, 0.16): [Sign and check files](topic:sign-and-check-files).

## Presentation: slides of a part or assembly (.pptx, in the lab)

{{ui:Export}} › {{ui:Presentation (.pptx)…}} saves a presentation file made from what is open, for a part or an assembly. It opens in presentation programs, where you can change it.

To make one:

1. Choose {{ui:Export}} › {{ui:Presentation (.pptx)…}} (it is also in the command search).
2. Check the {{ui:Title}} and {{ui:Subtitle}} (the name and today's date to start with) and tick what goes in.
3. Choose {{ui:Save presentation}}. The file is saved like any other export, named after the part or assembly, and the status bar says how many slides it has.

The slides, in this order:

1. A title slide with the name and a picture from the angled view. {{ui:Notes for the title slide}} become its speaker's notes.
2. One picture slide for each ticked view: {{ui:Front}}, {{ui:Top}}, {{ui:Right}}, {{ui:Angled view}} and {{ui:The view as it is}}.
3. With {{ui:Section (through the middle)}}, a picture cut through by the {{ui:Top plane}}, {{ui:Front plane}} or {{ui:Right plane}}.
4. {{ui:Facts}}: size, volume, surface area, mass, material and the number of bodies, as the panels show them. An assembly shows its size, its mass and how many parts it has.
5. {{ui:Parameters}} (a part with parameters): name, value and formula.
6. {{ui:Parts list}} (an assembly): item, part number, name, quantity, material and mass, with the rows of your own.

A slide with nothing to say is left out, and a long table goes on over more slides. Choose 16:9 or 4:3 slides and the picture size (200 to 1600 pixels). The pictures show the model without the reference planes, handles and selection marks, and whole even if a [Section view](topic:section-view) is on; {{ui:The view as it is}} is as you see it. Your view, section and selection do not change, and {{ui:Undo}} gets no new step. The window's choices are kept in the part or assembly file when you save it (an older PartCraft ignores them).

Not in it: a presentation file cannot be opened in PartCraft; there are no animations or turntable video, no company template as the base, and no drawing sheets (a drawing exports to PDF). The menu item is greyed while a drawing sheet or a sketch is open. A connected assistant can make the same file, with text slides it writes itself: see [Use with AI assistants](topic:use-with-ai-assistants).

## Save a package: everything in one zip file

To hand a design to a colleague or a supplier, choose {{ui:Export}} › {{ui:Save a package…}} (it is also in the command search). The window lists what can go in, with a tick for each kind and for each drawing, the size of each file and the total. Type a file name (it starts as `<name>-package.zip`) and choose {{ui:Save}}. The zip is made on your computer and saved like any other export; nothing is uploaded.

| In the zip | What it is |
|---|---|
| `<name>.partcraft.json` or `<name>.partcraft-asm.json` | The part or assembly, as {{ui:Save}} writes it |
| `parts/` | In an assembly: each part as a part file of its own, which opens by itself |
| `drawings/` | Each drawing as a PDF: the part's own, each part's in an assembly, and the assembly drawing |
| `linked/` | The files of linked sub-assemblies, when they are found |
| `neutral/` | STEP, STL and 3MF copies, if you tick them. For an assembly: the whole assembly as STL or 3MF, and each part in `neutral/parts/` |
| `CONTENTS.txt` | The package name, date, PartCraft version, units, a line for every file, and what was not included with the reason. It names the author only if the part's details have one |

- Names inside the zip use plain letters, digits, spaces, `_`, `.` and `-`. Two parts with the same name get `-2`, `-3`.
- A web page cannot read a file on your computer by its name. A linked sub-assembly's file goes in when it is in the project folder open in the Documents panel; otherwise it is listed under "Not included". If that file has changed since you inserted it, it still goes in, and the window and `CONTENTS.txt` say it has changed. The assembly file still holds the copy of its parts made when you inserted it.
- One STEP file of a whole assembly needs the exact kernel. Without it, each part is written as its own STEP file.
- While a large package is being made, the window counts the files; {{ui:Cancel}} stops between two files and saves nothing.
- A package is not opened as a whole: unzip it and open the files in it. Files that are not part of what is on screen are not collected.
- It has not been tried with assemblies of several hundred parts.

### For a machining quote (0.16, in the lab)

At the top of the window, {{ui:What to package}} is {{ui:Everything}} (the package above) or {{ui:For a machining quote}}: only the files a shop needs to price a part, with a one-page summary. Nothing is uploaded; you send the zip yourself.

The zip holds a folder named after the part number, or the part's name, ending `-quote`:

| In the folder | What it is |
|---|---|
| `part.step` | The part as STEP. It is always included: if it cannot be made, nothing is saved |
| `drawing.pdf` | The part's drawing, when it has one |
| `flat.dxf` | The flat pattern of a sheet metal part |
| `summary.pdf` | One page: name, number, revision, date, material, finish, quantity, overall size in both units, mass, threads, general tolerance, the five tightest toleranced dimensions, every geometric tolerance, and what [Check for machining](topic:check-for-making) finds, with the limits it used |
| `CONTENTS.txt` | What is in the folder, and what is not and why |

The part file itself is off to start with, because it holds the history; tick it to send it too.

- **Quantity** starts empty. If the part's cost study has a quantity, a link puts it in the box.
- **Checked before saving** lists what is wrong. A line that says {{ui:Cannot save:}} (no solid body, or no STEP file) keeps {{ui:Save}} greyed. A warning (no material, no drawing, no general tolerance or finish in the title block, no quantity, a sheet that will not lay flat, a check that could not run) does not stop you.
- Finish and general tolerance come from the drawing's title block. The summary never fills them in for you.
- The summary is one page. When a list is too long for it, the page says how many more there are.
- Toleranced dimensions come from the tolerances on the model, its sketch dimensions and its drawing. A fit class with no numbers is listed after those with numbers.
- In an assembly, choose {{ui:One package for each part}} for a folder per part in one zip, each with its own summary and quantity, or pick one part.
- The summary page is A4, or Letter for a part in inches or with an ANSI drawing sheet.
- A connected assistant can read the same summary and checks without saving anything.

## Only some bodies of a part (0.16, in the lab)

For a part with two or more bodies, the {{ui:Export}} menu starts with {{ui:Export bodies}}: {{ui:All}}, {{ui:Shown only}} or {{ui:Picked only}}. See [Picked only](topic:bodies#rename-or-hide-a-body).

## A product for each body (in the lab)

For a part with two or more bodies, every STEP export from the {{ui:Export}} menu (AP242, AP214, AP203, exact or faceted) asks how the bodies go into the file:

- **One product** (the usual choice, as before): every body is a solid of the part's one product.
- **A product for each body**: the file holds a top product named as the part and under it one product for each body, named by the body's name, with its own shape, color, material and face names, where it stands. Another program then lists the bodies one by one.

{{ui:Export bodies}} ({{ui:Shown only}}, {{ui:Picked only}}) and reference bodies work as before. Open the file in PartCraft with {{ui:Open}}: as **One part** it comes back as one part with the bodies named, and as **An assembly** as one part for each body. The part number and revision stand on the top product. Tolerances and dimensions are written as data only with **One product**, and a file written as **Shapes and combines** is not split.

The same choice elsewhere: a script's `save('name.step', struct('bodiesAsProducts', true))`, the assistant's export (`bodiesAsProducts`) and the command line (`--bodies-as-products`).

## See-through bodies in a STEP file (in the lab)

A body you made see-through ({{ui:See-through}} on its row in the body list, in percent: see [Bodies](topic:bodies)) is written see-through, each body with its own; a setting on the whole part applies to the bodies that have none of their own. Faces with a color of their own keep the body's transparency. Opening the file in PartCraft sets it again. AP242 and AP214 keep the colors too. AP203 files carry no colors: there a see-through body is written see-through on plain grey, and the status bar says so. An assembly written **As an assembly** also keeps it body by body.

## Part number and revision in a STEP file (in the lab)

Give the part the fields **Part number** and **Revision** (see [Part properties](topic:part-properties)). In the STEP file the product's id is the part number (the part's name when it has none) and the version's id is the revision. In an assembly each part's number is the one typed for it in the assembly, else the part's own field, and each part's revision is written. Sub-assemblies have no number or revision fields. Opening a file with {{ui:Open}} fills the two fields. A file from another program whose product id is only its name fills nothing.

## Only the parts a saved view shows (0.16, in the lab)

To export some of an assembly's parts:

1. Hide the parts you want left out and save the view by name (see [Save a view by name](topic:view-cube#save-a-view-by-name)).
2. Open {{ui:Export}} and under {{ui:Parts}} choose {{ui:As saved view}} with that name.
3. Choose the export. The status line says how many parts were written. Choose {{ui:All}} to go back to every part.

In an assembly with a saved view ({{ui:Views}}), the {{ui:Export}} menu starts with {{ui:Parts}}: {{ui:All}} or {{ui:As saved view}} and its name. With a saved view chosen, every export of the assembly holds only the parts that view shows: STL, 3MF, STEP, the mesh formats, FBX, USD, IFC, the parts list CSV, the parts for printing, flat outlines, the robot description, the copies in {{ui:Save a package…}} and in {{ui:Several files…}}. A part hidden on screen but shown by the view is written; the screen does not change, and the status line says how many parts were written. The design files in a package stay whole, and the drawing has its own choice for each view. The choice is kept in the assembly file (an older PartCraft ignores it and writes every part). Delete the view and exports hold every part again. A connected assistant's export tool follows the same choice, or takes a saved view by name.

If the view hides every part, nothing is written and the status line says so. The choice does not change which formats an assembly offers: STEP of a whole assembly is offered either way (in the lab: [An assembly as STEP](topic:export-files#an-assembly-as-step)).

## Many files at once

{{ui:File}} › {{ui:Several files…}} writes STEP, 3MF, STL, drawing PDF and DXF for many part and assembly files in one run: see [Several files](topic:several-files).

## Chord tolerance of a mesh export

Beside **Curves**, in the part's properties (click empty space so nothing is selected), {{ui:Chord tolerance (mm)}} sets how close the facets of an exported mesh must be: no curved face strays further than the value you type from the true surface. It applies to STL, 3MF, OBJ, GLB, PLY, FBX and faceted STEP, also on Export on every save, and to the same exports of an assembly. Empty the box to let **Curves** decide again.

- The value is kept in this browser and used for every part. Typing it changes neither the view nor the saved part: the export is built from a copy.
- The status bar says what was used, for example "Chord tolerance 0.05 mm: 100 facets per turn." A larger tolerance can use fewer facets than **Curves**, so the file is smaller.
- The facet count comes from the largest radius, and is at least 16 and at most 512 per turn. When 512 is not enough, the status bar says so and gives the distance that was reached. Some faces are always made with a fixed number of facets; if those stray further, that is said too.
- On free-form faces (from a spline) the distance is estimated, not measured.
- With Exact Solids on, the tolerance goes to the exact kernel, which makes the facets itself.
- Imported meshes are written as they are.
- A large radius with a small tolerance takes longer to build and gives a larger file.

## NASTRAN mesh (.nas, .bdf)

Two ways to hand a mesh to an analysis program (in the lab build). Both are NASTRAN bulk data in millimeters with Z up.

- **The part's surface:** {{ui:Export}} › {{ui:NASTRAN mesh (.bdf)}} writes the triangles as shell elements (`CTRIA3`). This export is for a part, not an assembly.
- **A study's solid mesh:** in the Simulation workspace, {{ui:Save mesh (.bdf)}} meshes the part as the study is set and writes solid elements with their type kept: `CTETRA` with 10 nodes (Tetrahedral), `CHEXA` with 20 nodes (Curved hexahedra) or 8 nodes (Voxel), with the study's material (`MAT1`, units mm, N, MPa, tonne). Loads and supports are not written.

## For 3D printing: STL or 3MF

A part with cosmetic threads asks first whether to cut them in the file: see [Cut cosmetic threads in the exported file only](topic:threads). STEP, OBJ, GLB, PLY and FBX ask the same.

Bodies you marked as [reference bodies](topic:bodies) are left out of every export here; a small window says how many and can include them this time.

1. Optional: for smooth round surfaces, click empty space so nothing is selected and set **Curves** to **Fine (128 per turn)** or **Very fine (256 per turn)** in the right panel, or type a {{ui:Chord tolerance (mm)}} (see below). STL and 3MF are always made of triangles.
2. Choose {{ui:Export}}, then {{ui:STL, for 3D printing}} or {{ui:3MF, for 3D printing}}.
3. The file downloads. The status bar says, for example, "Exported Part1.stl (binary, mm, Z up, 1536 triangles)."

**Colors in a 3MF.** A part that has a finish color (Render finishes) is written with that color, one named object for each body. An assembly is written as one named object for each part, with the part's finish color (or the color of the copy). A part opened from a STEP file or a 3MF with colors keeps them: where each color is a whole solid, one object for each color; where colors share a surface (a blue side on a red box), one object for each body with the color on each triangle. A part with no chosen color is written as before, unless single faces have a color (below) or a body is see-through: a see-through body is written with its transparency (as the alpha of its color, gray if it has none). For which bodies become which objects, see [One object in several colors](topic:print-3d#one-object-in-several-colors). Some slicers ask you to assign a filament to each object; the objects arrive named and separate.

When there are colors to write, a {{ui:3MF colors}} window opens first:

- {{ui:Colors: keep}} or {{ui:one color}}. One color writes one plain object, as a part without colors is written.
- The colors found, each with a swatch, the number of objects that have it (of triangles, when faces have colors) and a box for its name. The name you type (a filament, for example) goes into the file as the name of that color.
- A {{ui:Filament}} number for each color (1 to 32). The file lists its colors in that order; a number nothing uses is written as a gray placeholder, so later ones keep their place. Colors without a number take the lowest free ones, and two colors with one number print as one. The file only holds the order: check the assignment in your slicer.
- {{ui:Merge close colors down to}} 2 to 16 colors: a color joins the nearest one that stays, and the colors on the most objects stay.

The choice of keep or one color, the number of colors and the filament numbers are remembered in this browser; names are not. A part also keeps its filament numbers in its own file (lab build): they are written when you close the window after changing one, or when you export, and one {{ui:Undo}} takes the change back. Save the part to keep them. When you open the part elsewhere the file's numbers show first; a color the file does not name takes the number this browser remembers, if the file does not use it. An older PartCraft cannot open a part that holds filament numbers ({{ui:Save for 0.10}} leaves them out). An assembly's numbers stay in this browser only. Export on every save and the assistant export ask nothing, and use the part's own numbers where it has them. A file saved with {{ui:Save as a web page}} offers a 3MF of the shape only, without colors. A slicer project file with filament settings is not written.

**Split by color** (lab build, 0.16). {{ui:Export}} › {{ui:Split by color…}} cuts a part whose faces or bodies have different colors into one closed solid per color. The window lists the colors with their area; the largest one stays as the base unless you pick {{ui:Base}} beside another, and every other color becomes a piece of a {{ui:Typed}} depth, a depth {{ui:Worked out}} from how thick the part is under it (four tenths of the thinnest place, between {{ui:Least}} and {{ui:Most}}), or right {{ui:Through}}. The borders are the face borders. {{ui:Gap}} makes each pocket that much wider and deeper than its piece, for glue. {{ui:Preview}} shows the volumes and the pieces drawn apart. {{ui:Split}} puts the solids into the part as bodies named by color and **suppresses the earlier steps**: one {{ui:Undo}}, or unsuppressing them, brings the part back (run the split again after changing it; the bodies do not update by themselves). {{ui:Download 3MF}} writes every solid as an object with its color and filament number, and {{ui:One file per color}} a zip of STL or 3MF files. A piece larger than your printer bed gets a {{ui:Fit to the printer}} button that opens the split for printing on that piece alone.

**Colors on single faces.** Click a face of a part and pick one of the filament colors under {{ui:Color}} in the right panel, or any color with {{ui:Other color}}; {{ui:No color}} takes it off. {{key:Shift}}-click more faces to color them together. The color follows its face by name when the part changes, is saved in the part file, shows on the part and goes into the 3MF on that face's triangles. A face that is gone (its feature deleted or suppressed, or cut away) shows no color, and a line says how many; {{ui:Remove all face colors}} is in the part's properties. STEP carries them too (AP242 and AP214, not AP203). STL, OBJ, GLB and the other formats, pictures from the Render workspace, the scale and split-for-printing exports and an assembly's 3MF do not carry face colors.

**Colors read from a STEP file** (lab build). A part opened from a STEP file with colors writes them back when you export it as STEP AP242 or AP214, exact or faceted, and so does the assistant's export: each face keeps the color the file gave it, and a body keeps its own color. A color you gave in PartCraft to a face or a step is written instead of the read one on those faces. With {{ui:Show the file's colors}} off, the read colors are not written. AP203 files carry no colors.

## Colors on a history step

In the lab build (0.16). Right-click a step in the history and choose {{ui:Color…}} to give a color to the faces that step makes: pick a filament color, or any color and {{ui:Use this color}}. A pocket's walls and floor, a boss, a set of holes. The color follows the step, so when you edit its sketch or sizes the new faces have the color and no old one is left behind. A small square on the step's row shows the color; {{ui:No color}} takes it off. One {{ui:Undo}} takes either back. It is saved in the part file.

Which color a face gets, with either engine:

- A face is colored by the step that made it.
- Copies made by a pattern or a mirror keep their source's color. A color on the pattern or mirror step itself shows only on copies whose source has no color. The inside faces a shell makes count the same way: they keep the color of the face they came from.
- A color on a single face lies over the step's color.
- Deleting a step drops its color; a suppressed step keeps it.

Sketches and reference planes make no faces and have no {{ui:Color…}}. A color is only a look: mass and cost do not change. The part view, the 3MF, VRML and AMF exports, shaded drawing views and copies in an assembly show step colors the way they show colors on single faces. An older PartCraft opens the part without them.

Both formats are **Z up**, as printers and slicers expect. PartCraft's own world is Y up, so the export turns the part: what points up in PartCraft (square to the Top plane) points up in the slicer, and a part sketched on the Top plane lies flat on the bed. Set the final orientation in your slicer if needed.

3MF is a newer, smaller format that slicers read with units included. Use STL if a program does not take 3MF.

To check first that the part is closed, fits your printer's bed and stands on a flat face, use {{ui:Export}} › {{ui:Check for 3D printing (STL or 3MF)…}}: see [Get a part ready for 3D printing](topic:print-3d).

**Support marks and a slicer’s settings (in the lab).** A part with support marks shows a tick in the 3MF window, on to start with: the marked faces are written into the file for the slicer. Settings kept from an opened 3MF, and your own slicer lines, are written back too. See [Check for 3D printing](topic:print-3d).

## For animation and game programs: FBX

Choose {{ui:Export}} › {{ui:FBX, with materials and names (.fbx)}}. The file downloads and the status bar says, for example, "Exported Part1.fbx (FBX binary 7.4, millimeters, Y up, 12 triangles, with normals and a material)."

- The file is **binary FBX 7.4**, in millimeters with the model's own numbers, **Y up** as PartCraft draws. The unit and the up axis are written in the file, so a program that converts to its own unit gets the right size.
- A part is one named object with its normals (flat faces stay flat, round ones are smooth; sharp edges stay sharp) and one material named after the part's material, in a light steel gray. The part has no texture coordinates, and the file has none.
- In an assembly it exports every placement as an object named after the instance, under one object named after the assembly. A part placed several times is one shared shape.

## For web pages, renderers and game engines: GLB, OBJ or PLY

(VRML and AMF are described in the next section.)

Choose {{ui:Export}}, then {{ui:GLB (glTF), for web pages and game engines (.glb)}}, {{ui:OBJ, for renderers and other 3D programs (.obj)}} or {{ui:PLY, for scanning and research tools (.ply)}}. The file downloads and the status bar says, for example, "Saved Part1.glb: 12 triangles (meters, the glTF unit; Y up)." All three are **Y up**, as PartCraft draws.

| Format | Units | Holds |
|---|---|---|
| GLB and glTF text | meters (the glTF rule), so a 40 mm box is 0.04 in the file; millimeters only when you choose it | Names, placements, one plain color per object, normals |
| OBJ | the [unit of mesh files](topic:export-files#the-unit-of-mesh-files), millimeters unless you change it | Names, shapes where they are placed, normals; colors when there are two or more |
| PLY | millimeters | One mesh: points, triangles and a color per point |

- A part is one object with the part's name and the color of its finish (set in the [Render workspace](topic:render); without one it follows the material, else a neutral gray). Bodies you have set to leave out of exports are left out.
- In an assembly, every shown part is its own object, named after it, where the assembly puts it. A color you gave one copy wins over its part's finish. **Hidden parts are left out**, and the status bar says how many. In GLB, copies of one part share one shape.
- An **OBJ** with two colors or more downloads as a zip holding the `.obj` and its `.mtl` (the colors): unzip it and keep the two together. With one color it is the `.obj` alone, with no material, so that color is not carried. Use GLB if it must be.
- In GLB and OBJ, flat faces stay flat, round ones are smooth and sharp edges stay sharp. PLY has no normals: the program that reads it works them out. PLY is one mesh, and the object names are only comments in its header.
- OBJ and PLY carry no unit that other programs read. If the other program asks, answer with the unit you chose (millimeters for PLY). An OBJ from PartCraft names its unit in a comment, which PartCraft and ModelCraft read, so it comes in at its true size there; ModelCraft reads a PLY as meters with Z up.
- {{ui:Export}} › {{ui:glTF text, one self-contained file (.gltf)}} writes the same content as the `.glb` as readable text (JSON) with the numbers inside it, for programs that take `.gltf` and not `.glb`. It is one file with nothing beside it.
- A part with two or more bodies is written as one closed mesh for each body: a group in OBJ, a mesh in GLB and glTF, an object in 3MF, a shell in STL.
- One body alone: with two or more bodies, choose OBJ, GLB or PLY in that body's {{ui:Export…}} menu in the body list ([Bodies](topic:bodies)). It is written in the part's color.
- Textures, gloss, metal and glass looks, and motion are not written.
- The files have not been tried in every viewer, renderer or game engine.

## For viewers and other 3D programs: VRML or AMF

Choose {{ui:Export}}, then {{ui:VRML, for viewers and other 3D programs (.wrl)}} or {{ui:AMF, for 3D printing and other 3D programs (.amf)}}. The file downloads and the status bar says, for example, "Saved Part1.wrl: 24 triangles in 2 shapes, numbers in millimeters (Y up)."

- **One named shape for each body**, in the body's color: the color most of its triangles were painted with the Render workspace ([Render](topic:render)), else the part's finish. A part with one body is one shape. In an assembly every shown part is a shape named after it, where the assembly puts it; hidden parts are left out and the status bar says how many.
- **The unit** is the [unit of mesh files](topic:export-files#the-unit-of-mesh-files). Both files name their unit inside.
- **VRML** (`.wrl`, VRML 97) is Y up, as PartCraft draws, so the shapes are written as they are. The standard says meters: a program that does not read the note in the file's second line takes millimeter numbers as meters, so choose **Meters** for such a program. ModelCraft reads the note, so a model comes back the same size.
- **AMF** (`.amf`) is plain XML, **not zipped**: AMF files in a zip (common for reading) are not written. Each body is an object with its color.
- Not written: normals (the program that reads the file works them out), textures, looks and motion. A face painted another color than its body's main color has the body's main color in these two files.

## For script-based modelers: a .scad script

Choose {{ui:Export}}, then {{ui:SCAD script, for script-based modelers (.scad)}}. The file is text: one `module` for each body, in the body's color, each holding one `polyhedron`, then the calls. In an assembly there is one module for each part and one `multmatrix` call for each placed copy, so a part used four times is written once. The first lines say the name, "millimeters, Z up" and the counts.

- **The shape, not the steps.** The file holds the triangles of each body: the chord tolerance (the field the other mesh files use) sets how fine they are. It does not hold the history, sketches or dimensions.
- **Always millimeters and Z up**, the unit of mesh files does not apply, and the up-axis choice does not change it. The part's Y up is turned for the file; sizes and volume do not change.
- **Colors.** The file has them; ModelCraft's Import reads the shape and size but does not apply `color`, so they do not come back there.
- {{ui:Export}} on one body in the body list has the same entry.


## The unit of mesh files

In the part's properties, under the chord tolerance, {{ui:Unit of mesh files}} is {{ui:Millimeters}} (the default), {{ui:Inches}} or {{ui:Meters}}. It applies to STL, 3MF, OBJ, AMF and VRML that you export from the File menu, a body, a step, an assembly, a package, several files at once or through an assistant. It changes the numbers in the file, never the part. With millimeters every file is the same as it was before this choice existed.

- **STL and OBJ have no standard unit.** A unit other than millimeters is written into the STL's header (`unit=m`) and the OBJ's comment. PartCraft and ModelCraft read that and open the file at its true size. Other programs ignore it: tell them the unit when they ask.
- 3MF, AMF and VRML name their unit in the file, where other programs can read it (many read VRML numbers as meters whatever the file says).
- **Files for the print plate or a slicer stay in millimeters:** the printing zip, the print plate, fit tests, color-split prints and the Print stage.
- A published web page's downloads stay in millimeters.
- **{{ui:glTF unit}}**, the choice below it, is for GLB and glTF text: {{ui:Meters (standard)}} or {{ui:Millimeters}}. The glTF unit is the meter, so with millimeters other programs will read the numbers as meters (1000 times larger). The file carries a note in `asset.extras`. The unit of mesh files does not change GLB or glTF.

## Which way is up in the files, and how fine the facets are

In the part's properties, under the chord tolerance, two choices apply to every mesh file you save (and to the zip of parts for printing):

- **Facets** (mesh kernel) is {{ui:Own tolerance}} (the chord tolerance typed above it; empty means the part as built), {{ui:Coarse}} (0.2 mm), {{ui:Normal}} (0.05 mm) or {{ui:Fine}} (0.01 mm). Fine gives more triangles than Coarse in STL, 3MF, OBJ, GLB, PLY, VRML and AMF. The status line says how close the facets are to the true surface.
- **Up axis of mesh files** is {{ui:As each format expects}}, {{ui:Y up}} or {{ui:Z up}}. It turns the file, never the part, and never mirrors it: the volume and the way out of every face stay the same. An assembly is turned as one, so the parts keep their places. The status line names the axis.

| Format | As each format expects | Follows the choice |
|---|---|---|
| STL | Z up | yes |
| OBJ, PLY, VRML, AMF | Y up | yes |
| SCAD script | Z up | no (always Z) |
| 3MF | Z up | no, the 3MF rules say Z up |
| GLB | Y up (meters) | no, the glTF rules say Y up |
| USD `.usdz` | Y up (meters), for viewers on phones | yes |
| USD `.usda`, `.usdc` | Z up (meters) | yes |

The window that saves a USD file shows the axis it will use and lets you change it for that one file ([Export as USD](topic:usd)).

With {{ui:As each format expects}} every file is the same as it was before these choices existed. The choice is kept with your settings; export on save and the assistant's export tool use it too.
- The chord tolerance above applies to both. A part with no solid, or a shape with no triangles, gives a message and no file.
- Not tried in every viewer or program.

## For other CAD programs: STEP

A part with datums, tolerance frames, size notes or dimensions on it can carry them in the STEP AP242 file as data tied to their faces (0.16, in the lab): see [In an exported STEP file](topic:tolerances-on-the-part#in-an-exported-step-file-016-in-the-lab).

Choose {{ui:Export}}, then {{ui:STEP AP242 (exact solid)}}. It writes the part as one exact solid, in the part's unit (see [STEP files follow the unit](topic:part-units#step-files-follow-the-unit)), turned to Z up. Round faces are written as true cylinders, cones, spheres and tori, with true circles for their edges, so the other program can pick a hole as a hole. A body opened from a STEP file keeps that file's flat faces, cylinders, cones, spheres and tori, so they go out exact too. Faces with no such surface (the side of a spline, a modeled thread, a body from an STL, OBJ or 3MF mesh, a STEP file's spline, swept and revolved faces) stay flat facets in the same solid, and the status bar says how many. The status bar says, for example, "Exported Flange.step (AP242, exact solid, mm, Z up): 14 faces on their true surfaces (10 cylindrical, 1 conical, 0 spherical, 0 toroidal), 0 fitted edge curves." It holds the solid only: no history, no sketches, no drawing. If the other program reads only AP214, choose {{ui:STEP AP214 (exact solid)}}: the same solid in that older schema.

**A shop that takes only AP203** (lab). Choose {{ui:Export}}, then {{ui:STEP AP203 (exact solid)}}, or {{ui:STEP AP203 (faceted, mesh kernel)}} for flat faces. The file is AP203 edition 2: its header names that edition's schema, the geometry is the same as in the AP242 file. AP203 files carry no colors, and the status bar says so. AP203 has no material designation record, so it is left out; the material's name and density are still written as properties of the part. A program that knows only the first edition of AP203 (its header says CONFIG_CONTROL_DESIGN) may refuse the file: ask the shop which edition it reads, or send AP214. From the command line: `cadcraft convert bracket.partcraft.json bracket.step --ap 203`.

These two menu entries change only the file you export there. {{ui:Save a package…}}, {{ui:Several files…}} and {{ui:Export on every save…}} still write AP242.

What is exact and what is not:

- Flat faces, cylinders (holes, bosses, fillets on straight edges), cones (countersinks, tapers), spheres and tori are exact, and so are their straight, circular and elliptical edges. The **Curves** setting does not change them.
- Where two round faces cross (a hole drilled across a shaft), the edge is a smooth curve fitted to both surfaces to within 0.00001 mm; "fitted edge curves" counts them.
- A closed cavity inside the part is written as a void of the solid. Several separate bodies are written as several solids.
- A whole assembly goes into one STEP file with its parts as separate products (in the lab): see [An assembly as STEP](topic:export-files#an-assembly-as-step).

It was checked by reading the files back in OpenCascade, which reports valid solids with the volumes worked out by hand. It has not been opened yet in every CAD or CAM program; if one refuses a file, {{ui:STEP (faceted, mesh kernel)}} writes the same shape as flat faces (in PartCraft's own axes, Y up), and please tell us through {{ui:Help}} › {{ui:Report a problem}}.

For machining, the Manufacture workspace also writes the exact solid in the setup's own work coordinates: see [Make toolpaths and G-code](topic:manufacture#exact-step-for-the-shop).

## Name the faces (0.16, in the lab)

A program that reads a STEP file can only find "that face" again if the face has a name that stays the same. Tick {{ui:Name the faces in STEP files}} and every face of the file is written with its name. The tick is in the part's properties (click empty space so nothing is selected), under **Up axis** with the other export settings, and in the {{ui:Export STEP}} box of a part with tolerances or dimensions. It is off until you turn it on, and it stays as you left it. With it off the file is what it was before.

**What a lasting name is.** It is the name PartCraft itself uses for the face: the step that made it and which face of that step, for example `f2.end` (the far end of an extrude) or `f2.side:l3` (the side swept by one line of its sketch). It stays when you change a size and export again. When you delete the step that made a face, its name goes and the others stay.

**Your own names.** A face you named is written with your name instead: a kept selection that holds just that one face, or a named spot on it. The automatic names ("Selection 2", "Spot 1") are not used.

**Look-alike faces are numbered.** Two separate faces never share a name. Where the part gives one name to several faces (the floors of a row of holes cut together), they are written `name`, `name~2`, `name~3`, in the order of their centers (X, then Y, then Z, in the part's own axes). **A number can change when faces are added before it**, so give a face your own name when a program must find exactly that one. Pieces of one face that touch keep one name. A curved face written as flat facets gives every facet the face's name.

**Letters and length.** STEP names are plain ASCII: any other letter is written as `_`, and two names that then read alike get `~2`. A name longer than 255 characters is cut, with a short code at the end that keeps it unique.

**The list of names.** A second tick, {{ui:Save the list of names (CSV) beside the STEP file}}, saves `<name>-faces.csv` with one line for each name: name, kind of face, area in mm², center (in the STEP file's own axes, mm) and the feature it comes from.

It works for {{ui:STEP AP242}}, {{ui:AP214}} and {{ui:AP203}}, exact and faceted, with either kernel. {{ui:Several files…}}, {{ui:Save a package…}} and a body's own STEP export write the names too; the list comes only from {{ui:Export}}. Assemblies, and files written as **Shapes and combines**, have no face names. Where an exact kernel writes two of the part's faces as one face of the file, that face carries one of the two names.

On the command line: `partcraft build part.partcraft.json --out part.step --face-names --face-list`.

When PartCraft opens a STEP file whose faces have names, it keeps them: see [Names of faces](topic:import-step#names-of-faces-016-in-the-lab).

## Solid as: faces, or shapes and combines (0.16, in the lab)

When the part's history has a Shape or a Combine step, {{ui:Export}} › {{ui:STEP AP242 (exact solid)}} (and the AP214 and AP203 ones) first asks **Solid as**:

- **Faces (as today)** writes the solid as its faces.
- **Shapes and combines** writes the history itself: each Box, Cylinder, Cone, Sphere and Torus as such, joined, cut and intersected the way the Combine steps say, in the part's unit and turned to Z up. The product structure and units are the same as in the other STEP files. Open the file again and the same steps come back, with the same sizes and the same volume.

**Shapes and combines** is off when the history cannot be written that way, and the tip says which step is the first to prevent it: a step that is not a Shape or a Combine (a sketch, an extrude, a fillet), a shape of another kind or with options (a corner radius, a frame, a slice, a flare), a shape placed on a face, a suppressed step, a Combine that keeps its tools, or a part that ends in more than one body.

## An assembly as STEP (0.17, in the lab)

With an assembly open, {{ui:Export}} › {{ui:STEP AP242 (exact solid)}} (or AP214, AP203) asks how to write it:

- **As an assembly** (the usual choice) keeps the structure. Each different part is one product, named as the part is, with its part number where it has one and its revision. Each placed copy is an occurrence with its name and its place, and each sub-assembly is a sub-assembly of the file (identical ones are written once). A part used four times is one product and four occurrences.
- **As one part** writes every copy as a solid of one product, as flat facets.

**Colors** (AP242 and AP214): a part's color, the colors on its single faces, the transparency of its body, and a copy's own color go in the file. AP203 files carry no colors, and the box says so.

Parts are written with exact surfaces where they can be. A part that cannot be written that way is written as flat facets, and the status line says how many were. A mirrored copy is written as a part of its own. Two different parts with the same name and no part number get the ids `Name` and `Name-2` in the file. Tolerances and dimensions are not written as data in an assembly file: export each part on its own to carry them. Which copies are written follows {{ui:Export}} › {{ui:Parts}} (a saved view), and a part with an assembly cut goes out with the cut. An assistant can ask for either choice.

The files have been read back by PartCraft and by the OpenCascade reader, which showed the names, sub-assemblies, places, part colors and face colors but not a copy's own color. They have not been tried in other CAD programs.

## Material and density in a STEP file (0.15, in the lab)

A part's material and its density can travel in the STEP file, so whoever opens it in PartCraft gets the mass at once.

1. In the Part panel, choose a **Material**.
2. Choose {{ui:Export}}, then {{ui:STEP AP242 (exact solid)}}, {{ui:STEP AP214 (exact solid)}} or {{ui:STEP AP203 (exact solid)}}. The status bar adds, for example, "With material Steel (A36)."
3. [Open the file](topic:import-step#material-of-the-file): the Open box names the material and density, and the part takes them.

The file holds a material designation on the product definition (not in AP203), a "material name" property, and a "density" property in kg/m³ with its unit written out (mass in kilograms, length in meters to the power of minus three). Steel at 7.85 g/cm³ is written as 7850. A part with no material gives the same file as before.

The limits:

- The STEP files made by {{ui:Save a package…}}, {{ui:Several files…}}, {{ui:STEP (faceted, mesh kernel)}} and the Manufacture workspace's {{ui:Exact STEP (work coordinates)}} do not carry the material. Use the exact STEP exports above. (The package also holds the part file, which keeps the material.)
- One material for each part; a different material for each solid is not kept. An assembly written [as STEP](topic:export-files#an-assembly-as-step) holds each part's material, but PartCraft gives all the parts it opens from one file the same material.
- Stiffness, strength and thermal values are not written.
- Reading the material back has been tried only with files PartCraft wrote. It has not been tried in other CAD programs or checked with an outside STEP reader.


## For programs that read IGES

Choose {{ui:Export}}, then {{ui:IGES (.igs)}}. PartCraft makes the part's STEP, the conversion engine writes it as IGES and reads the file back, and the status bar says whether the faces and the volume match: see [Save IGES](topic:open-other-cad-files).

## For other CAD programs, in their own formats

{{ui:Export}} writes **FreeCAD (.FCStd)**, **SolidWorks part (.sldprt)**, **Fusion design (.f3d)** and **USD with B-rep data (.usda)** from the part as it is (lab build). SolidWorks and Fusion files have not been opened in those programs yet: if you try one, please [tell us whether it opened](https://getcadcraft.com/share-testfiles?tag=cvt-write). What was checked, and how: [Save other CAD formats](topic:open-other-cad-files).

## For free-form modelers: .3dm

Choose {{ui:Export}}, then {{ui:Rhino (.3dm)}} (lab build). PartCraft writes the file itself, in millimeters, Z up, with the part's **exact surfaces**: flat faces as planes, round faces (cylinders, cones, spheres, tori) as surfaces of revolution, and every face trimmed by its edges, so a hole stays a hole and a fillet stays round. The status bar says how many solids and faces went out.

- If a part's exact surfaces cannot be written (for example a part that is only a triangle mesh), the file holds one mesh and the status bar says so.
- A part with a material or a chosen finish carries that color on each solid. Colors of single faces, material data, cosmetic threads and feature history are not written.
- The files were checked with an open library for the format and with PartCraft's own reader, not yet in a free-form modeling program.
- User text that came in with a .3dm, and that you edited on the body's card, is written back: see [User text](topic:open-3dm-files#user-text-016-in-the-lab).
- The command line writes the same file: `partcraft build part.pcscript --out part.3dm`.
- Curves and surfaces made in the **Surfaces** workspace are saved with its own **.3dm…** button: trim holes go with their surfaces, and solids go as one solid each.

## For OpenCASCADE-based programs: BREP

Choose {{ui:Export}}, then {{ui:BREP (OpenCASCADE B-rep)}}. It writes the same exact solid as the STEP above as OpenCASCADE's own text B-rep (`.brep`), in millimeters, Z up, with the curves on every face and the seams that format needs. [Open and save an OpenCASCADE BREP file](topic:brep-files) says what it holds and how it differs from STEP.

## For BIM programs: IFC with every property

Choose {{ui:Export}}, then {{ui:IFC 4 (with every property)}}, and pick the {{ui:IFC version}}: {{ui:IFC 4.3 (ADD2)}} or {{ui:IFC4 (ADD2 TC1)}} (the last pick is highlighted; the Variant pack has the same pick). IFC 4.3 is written as IFC4, then moved to 4.3 with every value checked against the 4.3 schema; the status bar says how many notes the move had and shows the first few. It writes the part as an IFC 4 element for building and plant models, its shape as triangles (Z up, millimeters), with what PartCraft knows about it as property sets:

| Property set | Holds |
|---|---|
| **PartCraft_Part** | Name, material and its density, the active configuration, how many bodies; in an assembly also the part number and description |
| **PartCraft_Parameters** | Every parameter of the part with its value; a formula's expression and a note are in the property's description |
| **PartCraft_TitleBlock** | The drawing's title block fields you filled in (title, drawing number, revision, company, drawn, checked and approved by, date, finish, general tolerance) and the sheet size |
| **Qto_BuildingElementProxyQuantities**, **PartCraft_Quantities** | Volume, surface area, mass (with a material) and the overall size |

The material is attached as an IFC material, and the drawing number is the element's tag. In an assembly, each part is written once as a type holding its properties, and each copy is placed where the assembly puts it with its own values in **PartCraft_Instance**: its name, its item number in the bill of materials, and whether it is the grounded part.

## For laser, waterjet or CNC profiles: DXF

Two kinds of DXF, in version R12 (which every CAD and CAM program opens) or DXF 2000 ({{ui:DXF 2000}} in the Export menu, which writes true splines and polylines for newer programs; a flat pattern has its own {{ui:Save DXF 2000}}):

### A sketch

1. Select the sketch in the history (or have it open).
2. Choose {{ui:Export}}, then {{ui:DXF of the sketch or flat face}}. (The sketch's right panel also has {{ui:Export as DXF}}.)

You get `<part> - <sketch>.dxf` in the sketch's own coordinates: lines, true arcs and circles on layer **PROFILE**, construction geometry on **CONSTRUCTION**, loose points on **POINTS**.

### A flat face of the solid

1. Click a flat face in the view (for example the top of a plate with holes).
2. Choose {{ui:Export face as DXF}} in the right panel, or {{ui:Export}}, then {{ui:DXF of the sketch or flat face}}.

You get `<part> - face.dxf`: the face's outline and every hole in it. A round hole (a whole circle where a cylinder meets the face: a drilled hole, or a hole of an opened STEP file) is written as a true circle with the hole's own center and radius. Every other outline is a closed polyline, and its round edges (fillet corners, slots, arcs) are their facets, so set **Curves** to Fine first if the cutter follows them closely. The status bar says how many outlines, how many of them are true circles, and the face's area.

If neither a sketch nor a flat face is selected: "Open or select a sketch, or pick a flat face, to export DXF."

### SVG, a top view, and stencil bridges

{{ui:Export}} › {{ui:Outline for a laser (SVG, DXF)…}} (also the button {{ui:Outline for a laser…}} on a picked flat face) saves a sketch, a flat face or the top view of the part as SVG or DXF, with optional stencil bridges for letters and other pieces that must not drop out: see [Cut an outline with a laser: SVG, DXF and stencil bridges](topic:laser-cutting#cut-an-outline-svg-dxf-and-stencil-bridges).

## Flat parts as DXF, one file per part

For a plywood or sheet assembly that goes to a router or a laser. {{ui:Export}} › {{ui:Flat parts as DXF…}} works on the open assembly (every part) or on the open part.

1. The window lists each flat part with its thickness, quantity and size. A part is flat when its two largest faces are flat, parallel and face away from each other, and every other face is a wall square to them or a pocket floor parallel to them. Parts that are not flat (a turned knob, a part with sloping or curved faces, a block as thick as it is wide) are listed under **Not flat, left out**; none is dropped silently.
2. Choose **Millimeters** or **Inches**.
3. Tick **Add corner relief to inside corners** and type the **Cutter diameter** if the cutter is round (see below).
4. Choose {{ui:Download}}. You get `<name> - flat parts.zip`.

The zip holds one DXF per different part, named by the part's name (characters a file name cannot hold become `_`; two different parts of one name are numbered), and `parts.csv` with the columns file, name, thickness, material, quantity, width and height. Equal parts are written once, with their quantity. Each file is drawn looking at the part's large face, with the lower left of the outline at 0, 0:

| Layer | What is on it |
|---|---|
| **CUT** | the outline and every hole that goes right through, as closed polylines; a hole that is one round circle is a true circle |
| **POCKET_3.00** | the outline of each pocket floor, on a layer named by its depth (so a 3 mm deep pocket is on POCKET_3.00; in inches the depth has three decimals) |

Arcs stay arcs: a rounded corner is an arc segment of the polyline, a round hole is a circle. When pockets are cut into only the far face, the file shows that face; when both faces have pockets, the second face is a second file `<name>-back.dxf`, seen from that face (mirrored).

The relief option adds a round relief of the cutter's size to every inside corner of the outline, the holes and the pocket outlines that has none, found the same way as for [Corner relief](topic:corner-relief). The files then differ from the modelled shape. Corners already rounded, and corners with no room for the relief, are left as they are; the window counts both. A part that arrives in an assembly without its face list (a part with reference bodies left out) is written without reliefs.

Not in this command: nesting parts on a sheet (see [Nest flat parts on sheets](topic:nest-flat-parts)), bent or curved parts, bevelled edges. Pockets on both faces of one part are written as two files and were not checked against a real cutter.

## A template at full size, over several pages

For a flat outline you want on the material itself (foam, card, sheet metal to mark out): print it at 1:1 on your own printer and tape the pages together.

1. Select the sketch in the history (or have it open), or click a flat face. For a sheet metal part nothing needs selecting: the flat pattern is offered.
2. Choose {{ui:Export}}, then {{ui:Template at full size (tiled PDF)…}}.
3. Choose {{ui:What to print}}, the {{ui:Paper}} and its {{ui:Orientation}}, the {{ui:Page margin (mm)}} (8 to 50) and the {{ui:Overlap (mm)}} (0 to 50) that neighbouring pages share. The line below says how big the outline is and how many pages it takes, for example "4 × 2 = 8 pages of A4 (297 × 210 mm)". {{ui:Leave out empty pages}} drops pages with no line on them, including a page that lies wholly inside the outline.
4. Press {{ui:Save PDF}}. You get `<part> - template.pdf` (more than 200 pages is refused).
5. Print at **100 %**, not "fit to page", and measure the ruler on page 1: it must be 100 mm.
6. Cut along the dashed trim lines, match the crosses in the circles, and tape.

Each page carries its name (the row letter, then the column number: A1, A2, B1) and "page k of n"; page 1 also has the ruler and a small map of the pages. The outline is drawn as a solid line, a flat pattern's bend lines as dash-dot. A sketch's construction geometry and loose points are not printed. Round edges are drawn as short straight pieces within 0.005 mm of the true curve; a face's round edges that are not whole circles are the face's own facets, as in the DXF. Bend notes are not written on the template.

The window starts at A4, landscape, a 10 mm margin and a 10 mm overlap. It keeps your choices until you close the page. Saving a template changes nothing in the part.

**Try it:** draw a rectangle 600 × 60 mm in a sketch, select the sketch and open the window. It reads "3 × 1 = 3 pages of A4 (297 × 210 mm)" after the outline's size. Save, print the three pages at 100 %, and check the ruler before you cut.

## A drawing

A drawing sheet is saved as PDF, or as **SVG**, **DXF** or **DWG** at full size: see [Make a drawing sheet](topic:drawing-pdf).

## The 3D view as flat lines

In the lab. Turn the model the way you want it, then {{ui:Export}} › {{ui:Current view as flat lines…}}. The file holds the lines of the model as seen from there, at true size, with no border, title block or dimensions.

- {{ui:File type}}: DXF, SVG or DWG.
- {{ui:Tangent edges}} (where a round runs smoothly into the next face): {{ui:Off}} to start with, {{ui:Thin}} or {{ui:Full}}.
- {{ui:Draw hidden lines}}: off to start with.

The lines are a parallel projection, also when the screen shows perspective. A section cut of the 3D view is not carried, and hidden bodies stay out. No view is added to the drawing and nothing in the part changes.

An assistant saves the same file with `drawing_export` and `view: "current"`. The command line has no screen, so `partcraft drawing` takes a named view only.

## The path of a moving point

A path kept from a motion study is saved from its own panel as DXF, CSV or SVG: see [Keep the path of a point](topic:check-assembly).

## The design kept with each export

PartCraft lists the files a part has exported (see [Is this the file I exported?](topic:compare-with-a-file#is-this-the-file-i-exported)) and, in the lab build (0.16), keeps with each line the design the file was made from, so a print can later be [compared with the part as it was](topic:compare-with-a-file#a-print-made-from-an-earlier-state).

- The design is written into the part file once for each state of the part: ten files from one state keep one copy.
- A design over 2 MB is not kept. All kept designs together stay under 20 MB; the oldest are dropped first. A design also goes when the last line that names it leaves the list (the list holds 200 lines, and {{ui:Clear the list}} empties it).
- The part file gets larger by the kept designs, and they go wherever the file goes: whoever receives your part file receives the earlier states too.
- To stop keeping them, choose Export menu › {{ui:Export on every save…}} and untick {{ui:Keep the design with each export}}, then {{ui:Keep}}. It is a setting of this part and counts for every export, by hand or on save. Turning it off removes nothing that was kept.

## Export on every save

Export menu › **Export on every save…** keeps the files a shop or a slicer takes from the part no older than the part. Tick **Also write on every save**, then the formats: STEP, STL, 3MF, the drawing PDF, DXF, and {{ui:DWG (each drawing sheet)}} (in the lab build, 0.17). DXF writes one file for each sheet of the drawing; a part with no drawing gets the DXF of its first sketch. Each format is written with the settings its own Export menu entry uses when you run it, with no question asked (reference bodies are left out). The **File name** takes `{name}` and `{sheet}`: `{name}-{sheet}` gives `Bracket-Sheet1.pdf`.

After every Save (Ctrl+S, not the automatic copy) the files are written again beside the part, and a line under Save says what was written and how long it took: "Also wrote: part.step, part-Sheet1.pdf (1.2 s)". A format that fails says why on that line; the part itself is always saved first and never fails because of an export. **Switch off** on the line turns the setting off in one click; Save then writes only the part.

- In Studio the files go in the folder you saved the part in; save the part to a file first.
- In a browser that keeps a folder (Chrome, Edge) you pick the folder once per session, and again after you reload the page. Other browsers cannot write beside the part: use Studio.
- The setting is kept in the part file, so it is still on when you reopen the part. A part file with it on needs this version or a newer one.
- Files with the same name are replaced.
- **An assembly** (in the lab) has its own rules, kept in the assembly file: open it and choose {{ui:Export on every save…}}. STL, 3MF and STEP hold every placed part in one file; PDF, DXF and DWG are the sheets of the assembly drawing (an assembly with no drawing says so). An assembly drawing has no status, so its files are written on every save. An assembly file with rules needs this version or a newer one.

In the lab build (0.17) the dialog also has these:

- **DWG for the sheets.** One DWG file for each sheet of the drawing shown, the same file the drawing's own {{ui:DWG}} button saves (DWG 2000, millimeters; no question is asked and pictures are left out). Each file has its sheet in its name, `Bracket-Sheet1.dwg`, even when the pattern has no `{sheet}`; a sheet you named gives its own name.
- **Write now.** Writes the ticked formats at once with the settings the dialog shows, whether or not {{ui:Also write on every save}} is ticked and without saving the part. The dialog and the line under Save say what was written and how long it took. It does not keep the settings: choose {{ui:Keep}} for that.
- **When.** {{ui:On every save}} (the start), {{ui:When the drawing's status changes}} or {{ui:When the status becomes Released}}. With a status choice the files are written at once when you change the [status](topic:drawing-pdf#status-and-stamp), from the part as it stands, without waiting for a save: the line names the status and says "written on status change, part not yet saved". A browser that has no folder yet asks for one, as on a save. The next save writes them again from the saved part; a save with no change after that says nothing is due. {{ui:Undo}} does not remove files already written: with {{ui:When the drawing's status changes}} it is a change of status too, so they are written again. With several drawings, a change on any of them counts; the PDF and DWG are of the drawing shown. If a file could not be written, the next save tries again.

**Keep the released files beside the part.** Tick {{ui:Also write on every save}}, {{ui:Drawing PDF}}, {{ui:DWG (each drawing sheet)}} and {{ui:STEP}}, and set {{ui:When}} to {{ui:When the status becomes Released}}. Work on the part and save as often as you like: nothing is written. Set the status to {{ui:Released}}: the files are written at once, your next save writes them again, and later saves leave them alone until the part is released again.

This runs in the copy of PartCraft you save from. To have another computer write the files, use the queue below.

## On another machine: the queue

In the lab. `cadcraft queue` is a command of the [`cadcraft` command line](topic:use-with-ai-assistants#without-opening-partcraft) that you start on a computer of your own, for example the one that holds a shared folder. It watches the folder and writes each part's and assembly's files by the rules kept in that file, with no window and no PartCraft open. Nothing is sent anywhere.

```
cadcraft queue <folder>                     watch the folder, looking every 5 seconds (Ctrl+C stops)
cadcraft queue <folder> --once              one pass, then stop
cadcraft queue <folder> --out <folder>      write the files into another folder, keeping the subfolders
cadcraft queue <folder> --every 30          look every 30 seconds
cadcraft queue <folder> --dry --once        say what would be written, write nothing
cadcraft queue --run <file>                 write one file's ticked formats now, whatever its When says
```

Set the rules in PartCraft ({{ui:Export on every save…}}, {{ui:Keep}}, then Save) and put the files in the folder. `.partcraft.json` and `.partcraft-asm.json` files are read, in subfolders too. For a worked example, see [Write STEP and drawing PDFs from a folder of parts](topic:outputs-from-a-folder).

- **What is written when.** A file is looked at again only when its content changed. {{ui:On every save}}: each changed file. The status choices: when the status in the saved file differs from the one the queue saw before; a file seen for the first time is not a change of status. A file with no rules is listed as "no rules" and left alone.
- **Where.** Beside the part, or under `--out`. A file of one name is never overwritten by a second part that would write the same name in the same folder: the second is refused in words.
- **What it keeps.** In the folder `.cadcraft-queue`: `state.json` (what was seen and written; `--state <file>` puts it elsewhere), `queue.log.json` (the last 500 results) and a lock file. A second queue on the same folder refuses to start and names the computer and time of the first. If a computer was switched off with the queue running and another takes over, delete the lock file it names.
- **Errors** are said one line per file and do not stop the others: a damaged or half-copied file, a format that cannot be made. While watching, a file changed in the last 2 seconds is left for the next pass. With `--once` the command ends with code 2 when any file failed, else 0.
- **The same files as PartCraft, with these differences.** The drawing sheets are the ones PartCraft exports. Parts are built with the standard mesh kernel, also parts designed with Exact Solids. A part or assembly that uses an add-on's feature is refused. Shaded drawing views are written as lines and said in the log. Settings kept in a browser (chord tolerance, names on faces, print in black, the small stamp line) are not used.

## Formats not available

Parasolid is not exported. DWG is written as a drawing sheet only (from the drawing, or in a [variant pack](topic:variant-pack)), not as a 3D part. See [File formats](topic:file-formats). For one file that someone without PartCraft can open, resize and download from, see [Save a part as a web page](topic:save-as-web-page).

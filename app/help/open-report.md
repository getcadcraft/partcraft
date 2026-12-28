---
title: The Open report: what a file from another program gave you
summary: After you open a file from another program (meshes, STEP, designs, drawings, boards), the Open report says what was read, what was left out and why, and what is wrong with the result (open edges, faces turned the wrong way, a size that does not look right). It is kept with the part and can be saved as text or JSON.
section: tasks
order: 89
keywords: open report, dxf, dwg, iges, 3dm, sldprt, fcstd, import report, what was left out, open edges, flipped faces, check, mesh, step, stl, obj, 3mf, command line, report, warnings, errors, kicad, kicad_pcb, circuit board, pcb, copper, solder mask, layer stack
---

Opening a file from another program is only half the job: the other half is knowing what arrived. The **Open report** lists it.

## Which files

Meshes (STL, OBJ, 3MF), STEP and B-rep, .3dm, IGES and the other files the conversion engine reads, a DXF opened as a sketch, a DXF or DWG with 3D content, .sldprt parts, .FCStd documents, .sc and .solidcraft designs opened as one part, and .kicad_pcb boards. A file that opens as an **assembly** keeps no Open report; its own import box says what came.

## When it shows

- **By itself**, right after the file is opened, when it holds at least one warning or error. A clean file opens without it.
- **On demand**: {{ui:File}} › {{ui:Open report}} shows the latest report of the part that is open. A part that was not made from such a file has none and says so.

## What is in it

- **The top**: the format, its version where the file states one, the file name, and counts: bodies, faces, triangles, points, colors.
- **The check of the result**: how many bodies are closed or open, how many edges are open, how many faces turn the wrong way, and the size of the box. A sketch has no solid body to check, and the report says so.
- **The items**: each is an error, a warning or a note. A file's own words are cut and shown as plain text. Examples: *1 body is open, 4 open edges*; objects of a 3MF that were left out because they are supports, not part of the solid; OBJ curves that PartCraft does not read; a size that looks wrong for the unit the file states.
- A reader that cannot tell what it left out says so: *this reader does not list what it leaves out*.

An item that has a place (the open edges, for example) is a button: click it, close the report, and a red cross marks the place on the part. The mark goes away when you open the next file.

For a part from another CAD program (Inventor, Fusion, CATIA, Creo, NX, Solid Edge, Alibre) the report also gives the **support level** of the format and how far it was tested ([what they mean](topic:file-formats#parts-from-other-cad-programs-support-levels)). It warns when bodies or shapes are missing, and when a part is more than 5 m across, which is how a unit read wrong shows. A file that is cut short does not open, so it has no report.

## Keep it

{{ui:Save as text}} and {{ui:Save as JSON}} write the report next to your files. The latest report is also **saved in the part file**, so it travels with the part; an older file without one opens as before.

Opening a mesh repairs what it can (see [Open an STL, OBJ or 3MF as a solid body](topic:open-meshes)). The report still says what the file had: a hole that was filled is listed as an open body in the file, so you know the repair happened.

## From the command line

`partcraft report <file>` prints the report for any file format PartCraft opens, or the report kept in a part file, with the format's support level, and exits 1 when there are errors, 0 otherwise (in the lab). `--json` prints the object. See [Scripts and the command line](topic:scripts-and-cli#formats-the-command-line-reads-and-writes), which also covers `partcraft convert`. The assistant can read the open report of the part too.

## A circuit board (.kicad_pcb) and its parts' models

Opening a board first asks **Open as**: **Assembly** (the start choice; see [Open as an assembly](topic:open-report#open-as-an-assembly)) or **One part**. As one part it is the board with its holes cut and a box for each part (edit each height in Parameters). Right after the report, PartCraft offers **Choose part models folder** (or **Choose model files**): pick the folder that holds the parts' STEP files. **Skip** is the default and keeps the boxes. A part takes the STEP file of the same name when there is one, else the VRML file (`.wrl`, then `.x3d`). The box that follows says how many parts came from each kind and which stayed boxes, and why. A VRML file does not say what its numbers mean: libraries usually write one unit as a tenth of an inch, so the start value is **2.54 mm per unit**, and the report offers **1 mm per unit** and **25.4 mm per unit**; changing it places the VRML models again in one undo step, and a note says when a model looks four times too large or too small. A VRML model keeps its colors but is a display mesh: it has no exact solid, so its faces cannot be picked as exact faces. Textures, links to other files (never opened), scripts and lines are not read.

- A footprint names its model by a path. PartCraft uses only the file **name**, without the folder, the variable in front of it and the extension: a `.wrl` entry matches a `.step` or `.stp` of the same name, and a `.wrl` or `.x3d` file of that name is read when there is no STEP file.
- The model's offset, scale and turn from the footprint are applied, for parts on the top side and on the back side (a back-side part hangs under the board). Each different file is read once and a copy is placed for each part, replacing its box.
- A report lists how many parts were placed as models and which stay boxes, with the reason for each (no model named, no file of that name chosen, a VRML file with no usable faces, not a closed solid, over a limit).
- Limits: a file up to 20 MB and 200,000 triangles, all files together up to 100 MB, at most 300 parts and 500,000 triangles placed as models. The rest stay boxes, and the report says so.
- **Undo** puts all the boxes back in one step. The models are saved in the part file.
- The order in which offset, scale and turn are applied, and the direction of the turn, follow the published file format but have not been checked against real boards: look at a part that sits turned or on the back side before you rely on it. The files you choose are read in your browser and do not leave your computer.

## Open as an assembly

**Assembly** gives a tree with the **Board** and one component for each reference (R1, U1, J2).

- **The Board** is a part of its own. Its outline keeps true lines, arcs and circles, and an oval drill is a true slot. With **Exact Solids** on, a drill wall is a cylinder you can measure and a rounded corner is an arc with its radius. (Opening as **One part** draws the same sketch.)
- **Models.** Each model file is stored once and placed once per reference: a connector used four times is one part with four components. A model that the footprint scales gets a part of its own, with the scale built in. A STEP file made of flat, cylindrical, conical, spherical and torus faces stays exact; VRML and free-form models stay triangles, and so does a model scaled by a different amount along each axis, or mirrored.
- **Parts with no model** are boxes, each a part of its own with a guessed height to edit.
- **Exact Solids.** Assemblies are built with it while it is on, and switching it on or off builds the open assembly again. A part it cannot build says why and is built as triangles. {{ui:Export}} › {{ui:STEP}} as an assembly writes the exact faces, so a drill and a round pin are still cylinders when the file is opened again.
- **Copper and solder mask** added from the report go on the Board part as reference pictures; the components on the back move to the new back face.
- **One Undo** removes the board and its components, leaving an empty assembly.
- **Limits.** At most 300 models and 500,000 model triangles are placed; the rest stay boxes. A board with more than 1,000 holes and slots is built as triangles, because exact faces for that many take too long (about 45 seconds at 1,000 in a test, and far longer above it).

## Open a whole project

A board's project folder holds the project file, the board and, often, the part models. Open it in one go: drop the folder on the window, or drop or {{ui:Open}} one zip of it. Opening the project file (`.kicad_pro`) alone asks for its folder ({{ui:Choose project folder}}). When the folder holds several boards, PartCraft asks which one; the board with the project's name comes first.

The project's files are the model set, so there is no second question. Each model the board names is looked for in this order:

1. A path with the project-folder variable, or a relative path, from the project folder. Forward and back slashes and `..` work, and letter case is ignored when the given case finds nothing.
2. A path with another variable (a library folder) or an absolute path: the longest end of the path, at least a folder and a file name, that fits a file in the set.
3. The file name alone, as with files you pick.

In one place a STEP file is taken before a `.wrl` file, and that before `.x3d`. The report names the parts placed **from the project by path**, those placed **by name**, and those left as boxes with the reason. One {{ui:Undo}} removes the whole board, and the models are saved in the part file.

Nothing outside the folder or zip you gave is read, and nothing leaves your computer. Schematic files, library tables and the project's text variables are not read. A zip64 or encrypted zip cannot be read: unpack it and drop the folder. A zip of STEP files with no board in it opens {{ui:Open many STEP files}} as before. The command line opens boards with boxes only.

## Copper and solder mask as layers

Open the board with {{ui:File}} › {{ui:Open}}, or drop the file on the window. The report that opens has one more box, {{ui:Copper and solder mask as layers}}, off at first. Tick it, choose {{ui:Outer copper}} and {{ui:Solder mask}}, and PartCraft says how many copper outlines are to come before you press OK. Large boards make many faces. After OK the layers are made and a second report gives the thicknesses and what was read; press OK to go on to the parts' models.

- **Thicknesses** come from the board's layer stack: the copper, the mask, and the board between them (everything insulating, and any inner copper). The whole is the same as the stack. A board with no stack-up gets 0.035 mm copper and 0.01 mm mask, and the report says so. {{ui:Parameters}} then has `t_copper`, `t_mask` and `t_board` (the board between the copper faces) in place of `board_t`: change them there.
- **Where things sit.** Parts stay on the top of the copper, as on the real board's pads: a height is measured from there, and a part's box reaches down through the copper to the board. A part placed from a model file sits on the copper and is a separate piece. The mask is its thickness thick on the bare board between the copper, and again on top of copper it covers, so there are two heights.
- **Copper** is the pads, tracks, arcs, via rings, copper drawings and the zone fills saved in the file, joined on each face, with the holes drilled. Zones are never refilled: one with no saved fill is left out and counted.
- **Mask openings** are the pads that name a mask layer, grown by the pad's clearance, else the footprint's, else the board's, plus anything drawn on a mask layer. A via is covered unless the file says it is bare (`tenting none`, or in older files a mask layer named on the via); the report says how many are bare.
- **The bodies** are listed under {{ui:Bodies}}. {{ui:Show copper}} and {{ui:Show solder mask}} there show or hide each set. Shown layers go into STEP, 3MF and STL files as bodies of their own; hidden ones are left out. They are never joined to the board, so fillets and cuts on the board do not touch them.
- Text on copper or mask is not read, and silkscreen and paste are not read. **Undo** removes the layers in one step.

## What it does not do

- It reads what the app's own readers know. It is not a check of every variant of every format.
- Warnings do not stop an open. The import box that already asks about units and the up axis stays as it was.

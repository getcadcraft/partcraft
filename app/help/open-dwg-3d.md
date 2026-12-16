---
title: Open a DWG or DXF with 3D content
summary: Open a DWG, or a DXF that holds 3D solids, faces or meshes, and carry on with real bodies and an assembly: solids as bodies, faces and meshes as mesh bodies, blocks as parts placed as drawn; what the note says came in and what was left out.
section: tasks
order: 92
keywords: dwg, dxf, open dwg, import dwg, 3d solid, 3dsolid, acis, 3dface, polyface, mesh, block, insert, assembly, parts, bodies, units, insunits, layers, reference body, drawing
---

A drawing made in 3D in a program that saves DWG or DXF opens in PartCraft as **bodies and an assembly**, without converting it elsewhere first. A DXF with only flat drawing still opens as a [sketch](topic:open-dxf-sketch).

## Open the file

1. In the File group choose {{ui:Open}} and pick a `.dwg` or `.dxf` file, or drop one on the 3D view. DWG files from R13 to 2018 are read; a DXF can be text or binary (a binary DXF brings its faces and blocks, but not its 3D solids).
2. A dialog lists what was found: the solids, mesh bodies, parts and how many times they are placed, what was left out, and notes.
3. Check the **Units**. The first choice is the unit the file names. A file that names none asks you to pick one, and starts at millimeters.
4. Choose {{ui:Open}} (or {{ui:Open as an assembly}}). The drawing opens as a new part or assembly that is not saved yet. A part or assembly you have open and changed asks first whether to discard it.

In a DXF with 2D content too, {{ui:Open as a sketch}} brings the flat drawing in as before.

## What comes in

| In the drawing | In PartCraft |
|---|---|
| 3D solids, bodies and regions | A solid body each, when the faces close. A solid whose faces do not close, and a surface, is kept as a **reference body**: shown, not part of the solid |
| 3D faces, polyface and polygon meshes, and meshes (DXF) | One mesh body for each group of faces that touch. A closed group is a solid body you can cut and export; an open one is a reference body |
| A block placed in model space with 3D content | A **part** named after the block, placed at the insert point, turned and scaled as the drawing places it. A block placed twice is two copies of one part; one scaled differently is a part of its own |
| A block inside a block | Its own part in the same assembly, placed through both blocks (not a sub-assembly) |
| Model space's own 3D objects | One part named after the file |
| Layers | The layer is in each body's name. Objects on layers that are off or frozen are left out |

A drawing with no block that holds 3D content opens as one part with a body for each solid or mesh.

The note lists, in numbers, the solids, mesh bodies, reference bodies and parts, and what was **left out**: 2D objects such as lines, circles, text and dimensions, solids the reader could not read, and meshes of the kind DWG stores as a MESH object.

## Good to know

- Curved faces are made of triangles at the normal fineness: the bodies are faceted, not exact. Flat faces stay flat faces you can sketch on.
- Cut, add or drill the bodies as with any imported body. After opening, an assembly's part opens for editing with a double click.
- A block placed with a skew (different scales in turned directions) cannot be a part and is counted as left out.
- Joints, mates and block attributes are not read.
- Nothing is changed in the file.

See also [Open a DXF drawing as a sketch](topic:open-dxf-sketch), [Open meshes](topic:open-meshes) and [File formats](topic:file-formats).

## Open report

The [Open report](topic:open-report) keeps what was read and what was left out with the part, and saves it as text or JSON.

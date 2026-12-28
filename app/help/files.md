---
title: Files: open, save and export
summary: The part and assembly files PartCraft opens and saves, every export format and what it keeps, where files go, and what changes offline or between browsers.
section: start
order: 30
keywords: open, save, export, download, file, partcraft.json, assembly file, stl, 3mf, step, dxf, pdf, where are my files, offline, save as
---

PartCraft works on files on your computer. It never uploads a part, and there is no account or cloud storage involved. Cloud saving is not available yet.

## What PartCraft opens

| File | Extension | How |
|---|---|---|
| A PartCraft part | `.partcraft.json` | {{ui:Open}}, {{key:Mod+O}}, or drop it on the 3D view |
| A PartCraft assembly | `.partcraft-asm.json` | The same: PartCraft sees which kind it is |
| A STEP solid | `.step`, `.stp` | A solid body read as triangles: [Open a STEP file and build on it](topic:import-step) |

STL, OBJ and 3MF meshes open as solid bodies too ([Open an STL, OBJ or 3MF](topic:open-meshes)), and so do `.3dm` files ([Open a .3dm model](topic:open-3dm-files)). FreeCAD `.FCStd` files open as a new part with their bodies and sketches, and a feature history where it matches ([Open a FreeCAD file](topic:open-fcstd-files)). `.sc` and `.solidcraft` design files open from the solids saved in them, as an assembly or one part ([Open a .sc design file](topic:open-sc-files)). A DXF opens as a sketch ([Open a DXF drawing as a sketch](topic:open-dxf-sketch)). `.sldprt` parts and `.sldasm` assemblies open as bodies made of triangles ([Open .sldprt and .sldasm files](topic:open-solidworks-files)). IGES, OpenUSD, Fusion, Inventor, CATIA, NX, Creo, ACIS, Alibre, IronCAD and some other programs' part files open as solid bodies through the conversion engine ([Open IGES, Inventor, Fusion, CATIA and other CAD files](topic:open-other-cad-files)). Other files cannot be opened (see [What is not built yet](topic:not-built-yet)).

Rules when opening:

- A part or assembly file name must end in `.json`, and the file must be under 50 MB.
- Files are checked before anything is shown. A damaged or edited file is refused with a plain reason, for example "This is not a PartCraft file."
- A file saved by a newer PartCraft is refused: "This file was saved by a newer PartCraft (file version 3); this one reads version 2." Older files open.
- If the part on screen has unsaved changes, PartCraft asks first: {{ui:Cancel}}, {{ui:Discard changes}} or {{ui:Save first}}.

To open a part without the restore points kept in it, use {{ui:File}} › {{ui:Open without restore points}}: see [Restore points](topic:restore-points).

## Open from a link

A link can open a model: add `?open=` and the address of a file to the address of PartCraft, for example `.../partcraft?open=https%3A%2F%2Fexample.org%2Fbracket.step`. Add `&view=top` (or `front`, `right`, `iso`, or the name of a saved view) to start in that view.

- PartCraft asks first. The question shows the full address and the site it comes from; nothing is fetched until you choose {{ui:Open}}. Tick "Do not ask again for this site on this computer" to skip the question for that site; Settings has a button that makes PartCraft ask again for every site.
- {{ui:File}} › {{ui:Open from a web address}} does the same with an address you type.
- Only `https:` addresses open (an address with a user name or password in it is refused). The file is fetched without cookies and without your account, directly from that site, so the site must allow other pages to read it (a CORS permission header). When it does not, PartCraft says the site did not allow the fetch.
- The file goes through the same readers and limits as a dropped file, up to 250 MB. The model opens untitled: {{ui:Save}} asks for a place, as for any new file.

## Saving

{{ui:Close}} in the {{ui:File}} group closes the open part and leaves a new, empty one, asking first when there are unsaved changes. With several files open, it closes the tab in front: see [Several files open at once](topic:several-files-open).

{{ui:Save}} or {{key:Mod+S}} saves what is on screen:

- On a part: `<part name>.partcraft.json`, the complete history (sketches, relations, dimensions, features, the rollback position), the drawing sheet's section, detail and GD&T notes, and the full text of any STEP solid imported in an earlier build. Features this version cannot build are saved back unchanged. The solid itself is not stored; PartCraft rebuilds it from the history when the file opens.
- In an assembly: `<assembly name>.partcraft-asm.json`, with **every part inside it**. One file carries the whole assembly, so you can send it on its own.

Saving is a **download**. Your browser puts the file in its downloads folder, or asks where to put it if you set it to ask. Saving again makes a new download; the browser may name it `Part1 (1).partcraft.json` rather than replace the old one. Rename or move files in {{pick:mac=Finder|windows=File Explorer|linux=your file manager}} as you like.

Characters other than letters, digits, spaces, `_`, `.` and `-` in the part name become `_` in the file name.

:::tip
Most browsers have a setting to ask where to save each download. Turn it on if you want a "Save as" choice every time: in Chrome and Edge it is under Downloads in the settings; in Firefox under General, Files and Applications; in Safari under General, File download location.
:::

More about where downloads go and how to keep files safe: [Where your files go](common:your-files).

A project folder chosen in Documents can also carry a project file that names its designs and STEP files; adding files through it never replaces one. See [The project file](topic:documents-walkthrough#the-project-file).

## The checksum in a saved file (lab build)

Every part (`.partcraft.json`) and assembly (`.partcraft-asm.json`) file saved here carries one line with a checksum of its own content (SHA-256). It tells whether the file is still exactly as it was written: whole, and not changed.

The line is the first one after the opening `{`: `"checksum": "sha256:…",`. Older versions of PartCraft ignore it. {{ui:Save}}, {{ui:Save for 0.10}}, assembly saves and a file checked in to the vault all add it.

- When you open a file whose line does not fit its content, a message says that it was changed or cut short after it was saved. The file opens as it is.
- A file without the line (saved by an older version or by another program) opens without a message.
- The line is renewed at every save, so a file you edit here and save again is whole again.
- The sum is over the bytes of the file. A tool that rewrites the file, also one that only changes the line ends (CR LF and LF), makes it read as changed.
- It finds accidents: a broken download, a cut copy, a stray edit. It does not say who saved the file, and anyone who changes a file can write a new line.
- To check files without opening them, use `cadcraft verify` from the CadCraft command-line package for shells: it prints match, changed, no checksum or not readable for each file.

## Attach files to a design

A part or an assembly can carry other files with it: a lesson worksheet, a data sheet, a picture, a PDF. The list is under {{ui:Attachments}} in the Properties panel when nothing is selected. Attached files are new in 0.15 and are in the lab.

1. Click {{ui:Add files…}}, or drop files on the list.
2. Type in a name box to rename a file.
3. {{ui:Open a copy}} shows a PDF, a picture or a plain text file in a new tab. For any other kind of file the button reads {{ui:Save to open}}: save it, then open it with the program you use for it.
4. {{ui:Save a copy}} saves the file as it was attached. The × button takes it out of the design.

Adding, renaming and removing are one {{ui:Undo}} step each. The files travel inside the design file, so anyone you send the design to gets them too.

- One file can be at most 10 MB, and all the files of a design at most 25 MB together, in up to 100 files. The list says which file was refused and why. A part file that would become too large to open again is refused too.
- An assembly has its own list. A part placed in it keeps the part's own list; you see it while you edit that part.
- Restore points do not hold attached files: bringing one back keeps the files the design has now.
- An earlier PartCraft does not open a design that has attached files, so that it cannot drop them by saving.
- In the desktop app, {{ui:Save to open}} asks where to save the file.

## Exporting

The {{ui:Export}} menu writes other formats. Each is a download, named after the part.

| Menu item | File | What is in it |
|---|---|---|
| {{ui:STL, for 3D printing}} | `<name>.stl` | Binary STL of the solid's triangles, millimeters, **Z up** |
| {{ui:3MF, for 3D printing}} | `<name>.3mf` | 3MF with the solid, millimeters, **Z up**; with several bodies, the objects are [as you choose](topic:print-3d#one-object-in-several-colors) |
| {{ui:STEP AP242 (exact solid)}} | `<name>.step` | One exact solid, in [the part's unit](topic:part-units#step-files-follow-the-unit), Z up: round faces as true cylinders, cones, spheres and tori. The STEP to use for other CAD and CAM programs |
| {{ui:STEP AP214 (exact solid)}} | `<name>.step` | The same exact solid in the older AP214 schema |
| The same, with an assembly open | `<name>.step` | Asks **As an assembly** (part names, sub-assemblies, copies and colors kept) or **As one part**: [An assembly as STEP](topic:export-files#an-assembly-as-step) |
| {{ui:STEP (faceted, mesh kernel)}} | `<name>.step` | A solid made of flat faces from the mesh: **round surfaces are many small flat facets**. In the part's unit, in PartCraft's own axes (Y up). For a program that refuses the exact file |
| {{ui:DXF of the sketch or flat face}} | `<name> - <sketch>.dxf` or `<name> - face.dxf` | DXF R12. A sketch: lines, arcs, circles and points in the sketch's own coordinates, on layers PROFILE, CONSTRUCTION and POINTS. A picked flat face: its outlines as closed polylines (round edges as their facets) |
| {{ui:Drawing (PDF): views, section, detail, GD&T}} | `<name> - drawing.pdf` | The A3 drawing sheet: three views, isometric, section and detail if set, overall sizes, GD&T symbols, title block |

:::note
{{ui:STEP AP242 (exact solid)}} writes holes, bosses, fillets, cones, spheres and tori on their true surfaces, so another program can select a hole as a cylinder; **Curves** does not change it. Spline sides, modeled threads and imported meshes have no exact surface and stay flat facets in the same solid; the status bar says how many. {{ui:STEP (faceted, mesh kernel)}} writes every round face as facets.
:::

{{ui:Export}} › {{ui:Save a package…}} puts the part or assembly file, each part of an assembly, the drawings as PDF, copies for other programs and a list of the contents in one zip: [Save a package](topic:export-files#save-a-package-everything-in-one-zip-file).

- Exports are of the part on screen. In an assembly, some exports write the whole assembly: see [Export for printing, STEP and DXF](topic:export-files).
- STL, 3MF, the faceted STEP and the face DXF are always made of facets. The **Curves** setting (in the right panel with nothing selected) sets how fine they are, from 32 to 256 facets per turn. Choose Fine or Very fine before exporting STL or 3MF for a smooth print.
- The PDF drawing uses the reader's built-in Helvetica font. Characters it cannot show print as "?".

Step by step: [Export for printing, STEP and DXF](topic:export-files) and [Make a drawing sheet](topic:drawing-pdf).

## Unsaved work

- PartCraft keeps a recovery copy of the open part or assembly in this browser a moment after each change, so a crash or a closed tab does not lose it: the next time you open PartCraft it asks "Recover your work?". It is not a save: save to a file to keep your work. See [Recover unsaved work](common:recover).
- If you try to close the tab or reload with unsaved changes, the browser asks "Leave site?". That is the browser's own box; PartCraft cannot change its wording.
- {{ui:New}}, {{ui:Open}} and closing an assembly ask before discarding unsaved changes.

## Online and offline

Everything happens on your computer: the mesh kernel (a WebAssembly program) is downloaded with the app and builds geometry locally, and files are read from and written to your disk. No part data goes over the network. See [The mesh kernel](topic:solid-kernels).

To work with no connection at all, save PartCraft for offline use while you are online: choose {{ui:Save for offline}} in the app bar and wait while it counts ("Saving 40 of 212") until it says **Offline ready**. The saved copy includes the 3D library and the mesh kernel, so afterwards modeling, saving, every export and drawings all work offline. If it says **Could not save**, click it to try again while online; **Offline not available** means this browser window cannot keep a copy (private windows and some managed computers). With the copy saved, clicking **Offline ready** offers {{ui:Save again (get the newest version)}} and {{ui:Remove the offline copy}}. Details: [Working offline](common:offline).

:::online
You are online. Even without saving for offline use, once PartCraft has loaded and the status bar chip says "Mesh kernel", you can keep working if the connection drops. Just do not reload the page until you are back online.
:::

:::offline
You are offline. If PartCraft is already open, keep working; saving and exporting still work. If the app bar says **Offline ready**, PartCraft also opens from scratch with no connection; otherwise do not reload this tab.
:::

## Differences between browsers

- **Downloads.** Each browser has its own downloads folder and its own way of asking. If a browser asks whether this site may download files, allow it, or saving and exporting cannot work.
- **Drag and drop** of a file onto the view works in Chrome, Edge, Firefox and Safari.
- **Files from a phone or tablet.** On iPhone and iPad, Open shows the Files app; saved files go to Files, Downloads. On Android they go to the Downloads folder.

There is no difference in what the files contain between browsers or operating systems.

---
title: What's new in 0.12.1
summary: A patch release to 0.12: a guided tour, menus that stay on screen, a full-screen crosshair, tear-off toolbars, the finished PRO-cad1 layout with a compact ribbon, a faster first paint and new Settings.
section: start
order: 5
keywords: whats new, what's new, 0.12.1, patch, release notes, changelog, changes, version, new features, guided tour, tour, start card, menus, crosshair, tear-off toolbars, pro-cad1, ribbon, compact ribbon, settings, tooltips, units, add-ons, problems panel, pen, stylus
---

This is what changed in PartCraft 0.12.1, a patch release to 0.12. It switches on a set of interface features that were finished but until now ran only in our test builds. Everything in 0.12 is still there: see What's new in 0.12 (earlier).

## In the lab build (0.16)

- **Assistant suggestions you have not decided are kept** in this browser and offered again when you open the file: **Bring back** or **Discard**. A file never saved keeps none. See [Let it only suggest](topic:use-with-ai-assistants).
- **Graphics card.** PartCraft: ask for the faster or the power-saving graphics card in {{ui:Settings}}, and read which card is in use. See [PartCraft settings](topic:settings).
- **Blend finishing.** PartCraft Manufacture: pick two lines of edges, and more between them to steer, and get finishing passes that turn gradually from the first into the last, along or across them. See [Blend](topic:finish-3d#blend).
- **Vises, clamps and blocks in the setup.** PartCraft Manufacture: add what holds the work, see it around the stock and be told before posting when a toolpath runs into it; fixtures are kept in a named library. See [Vises, clamps and blocks](topic:manufacture#vises-clamps-and-blocks).
- **PartCraft: tolerances from the file.** Opening a STEP AP242 file puts its datums, tolerance frames and toleranced dimensions on the faces; a `.sldprt` lists the toleranced, basic and reference dimensions and surface finish it stores. See [Tolerances stored in the file](topic:import-step#tolerances-stored-in-the-file-016-in-the-lab) and [Stored callouts](topic:open-solidworks-files#stored-callouts-016-in-the-lab).
- **Save .3dm with exact geometry.** PartCraft: {{ui:Export}}, then {{ui:Rhino (.3dm)}}, writes the part's exact surfaces, trimmed faces and solids; the Surfaces workspace has its own {{ui:.3dm…}} button, and the command line writes the same file. See [Save and export files](topic:export-files#for-free-form-modelers-3dm).
- **An assistant or script can work the window itself: list and press buttons, run commands, type answers and take a picture of the window.** It is off until you tick **Press buttons and take pictures of the window** under Assistants in Settings. See [Use PartCraft with an assistant](topic:use-with-ai-assistants).
- **PartCraft: mesh to exact solid, STEP and script.** {{ui:Mesh to solid}} in the Surfaces workspace, or `partcraft mesh-to-solid`, turns an STL, OBJ, PLY or 3MF mesh into a STEP file and a part script; boxes, holes, bosses and rounds become steps. See [Mesh to solid](topic:open-meshes).
- **One-line chains.** PartCraft: a simple part written as one line of a script, a start shape and then steps such as `box 40 30 10 | round 2 | shell 1.5`; each step is an ordinary history step. See [One-line chains](topic:scripts-and-cli#one-line-chains).
- **Code view.** PartCraft: Code view, the model as text, both ways. See [Code view](topic:code-view).
- **Scripts in TypeScript.** PartCraft: write scripts in TypeScript, with the part tools' arguments shown in the editor. A script is checked before it runs, and profile types show whether an outline is closed and flat before it is extruded, turned or cut. See [Scripts in TypeScript](topic:craftscript-typescript).
- **Scan to surfaces: tori recognized anywhere.** PartCraft: {{ui:Fit surfaces to the scan}} finds bent tubes and rings as exact tori, with the tube radius and the ring radius. See [Freeform surfaces](topic:nurbs-surfaces).
- **STEP AP203 export.** PartCraft: {{ui:Export}} offers {{ui:STEP AP203 (exact solid)}} and {{ui:STEP AP203 (faceted, mesh kernel)}} for a shop that takes only AP203 (edition 2). See [STEP for other CAD programs](topic:export-files#for-other-cad-programs-step).
- **PartCraft Merge faces: curved faces and whole-body merge.** Faces written in pieces on one cylinder, cone, sphere or torus merge as flat ones do, with all faces of a body in one step: an opened STEP part's split hole or bend becomes one face. See [Merge faces](topic:merge-faces#an-opened-step-file).
- **Faces, edges and parts by name.** PartCraft: rest the pointer on a face or an edge to read its name, such as Extrude1.end; reach the same names from Python and with `partcraft names`, and a body's long name is kept whole, through STEP too. See [Faces and edges by name](topic:named-selections#faces-and-edges-by-name).

## In the lab build (0.15)

- **Full round.** PartCraft: tick {{ui:Full round}} in {{ui:Fillet}} and click a face between two parallel flat faces, the top of a rib or the edge strip of a plate: it becomes a half round with the radius worked out. See [Full round](topic:fillet-chamfer-shell#full-round).
- **Slots, and more on the open box.** PartCraft Printed hardware: a perforated board can have slots instead of round holes, {{ui:Board pegs}} can be made as flat tongues for slots, and the open box can be a round cup and take a label holder and a grip notch. See [Board pegs](topic:printed-hardware#board-pegs) and [Open box](topic:printed-hardware#open-box).
- **Keep the heights of a DXF.** PartCraft: {{ui:Open DXF}} offers {{ui:Keep heights}} for a file whose z values differ, and each line, polyline and spline comes in as a curve in space in Surfaces. See [Open a DXF](topic:open-dxf-sketch).
- **Join two walls with a bend.** PartCraft sheet metal: Join by bend joins two separate walls with a bend between their edges, and the part unfolds as one sheet. See [Sheet metal](topic:sheet-metal#join-two-walls-with-a-bend).
- **Motion studies from a script.** PartCraft: with the Python add-on on, a script lists an assembly's joints, runs a motion study and reads it back as numbers, sets a joint value and shows the study on the Motion card, which now has Play. See [Play a study, and drive motion from a script](topic:check-assembly#play-a-study-and-drive-motion-from-a-script).
- **Fillet and Chamfer along the whole edge.** PartCraft: one pick goes past a notch, across a split and round tangent corners, and a bevel or round runs over a hole beside the edge. See [Edges in several pieces](topic:fillet-chamfer-shell#edges-in-several-pieces).
- **PartCraft: Copy files to another project.** Documents panel: tick files and choose {{ui:Copy to another project…}}, with the files they use if you like. Nothing there is replaced. See [Copy files to another project](topic:documents-walkthrough#copy-files-to-another-project).
- **Move several files into a folder.** Documents panel: tick files and choose {{ui:Move to folder…}}; history and revisions go with them. See [Move files into a folder](topic:documents-walkthrough#move-files-into-a-folder).
- **Filament numbers stay with the design.** PartCraft keeps the filament number of each color in the part file, and {{ui:Apply to this design}} puts your saved default for new designs onto the open part. See [Export files](topic:export-files) and [Defaults for new designs](topic:settings#defaults-for-new-designs).
- **Fill a rectangle, and pattern along a joined curve.** PartCraft: in a sketch, Fill a length takes a second direction and makes one linked grid; a Path pattern can follow a curve of the Surfaces workspace, such as a joined curve. See [Fill a length](topic:sketch-tools#fill-a-length) and [Path pattern along a Surfaces curve](topic:patterns-mirror#path-pattern-along-a-surfaces-curve).
- **Follow the file in a part.** PartCraft: a part opened on its own can follow its shared parameter file and rebuild when the file changes. See [Follow the file in a part](topic:parameters#follow-the-file-in-a-part).
- **Part names for Open many STEP.** PartCraft: Open many STEP can name parts by the product, by the solid's own name or by the file. See [Part names](topic:open-many-step-files#part-names).
- **A body's own material.** PartCraft: a pasted body keeps its material in a part that has another one, and mass is worked out body by body. See [A body's own material](topic:bodies#a-bodys-own-material).
- **Resize hole or boss.** PartCraft: give a hole or round boss on any solid an exact new diameter, or move it on its face. See [Resize hole or boss](topic:resize-hole).
- **Split face.** PartCraft: cut a flat face in two with a plane, a face or a sketched line, without splitting the body. See [Split face](topic:split-face).
- **Move face.** PartCraft: Move face shifts a flat face of a solid by a distance and the walls follow. See [Move face](topic:move-face).
- **Offset face and Merge faces.** PartCraft: move flat faces in or out with the walls extended on their own planes, and remove the seam between faces in one plane. See [Offset face](topic:offset-face) and [Merge faces](topic:merge-faces).
- **Keep placing.** PartCraft: Keep placing puts magnet pockets, other printed hardware or insert holes at one spot after another, with the size changed in between. See [Several in one go](topic:printed-hardware#several-in-one-go).
- **Tangent joint.** PartCraft assemblies: a Tangent joint keeps a cylinder or a ball touching a flat or round face while it rolls and slides. See [Keep a round face touching](topic:build-assembly#keep-a-round-face-touching).
- **Print settings saved under a name.** On the Print stage, save quality, infill, supports, brim and the rest as a named set, pick it later, and keep a copy with the part. See [Printers and print materials](topic:print-3d#printers-and-print-materials).
- **Assembly cut.** Cut a hole, slot or rectangle through chosen placed parts; the parts and their files stay as they were. See [Assembly cut](topic:build-assembly#assembly-cut).
- **Assembly: Frame to frame.** Pick a frame on two parts and the first lands on the second, with offsets and turns; it follows when either part changes, and you can place a copy instead. See [Frame to frame between two parts](topic:build-assembly#frame-to-frame-between-two-parts).
- **Sizes per copy.** Each copy of a Point pattern can have its own hole diameter, depth and similar sizes, typed or pasted from a spreadsheet. See [Sizes per copy](topic:patterns-mirror#sizes-per-copy).
- **Lessons: Show me.** On the running step, a drawn pointer glides to what to press next, or to the face to click. It presses nothing. See [Lessons](topic:getting-started#lessons).
- **Surfaces: straight paths with corner radii, and Join curves takes sketch curves and part edges, with optional smoothing.** See [Path with corner radii and Join curves](topic:nurbs-surfaces#path-with-corner-radii).
- **A list of every script function.** In the Script workspace's Library tab, Save function reference downloads one line for each function a script may call; an AI assistant can read the same lines and four short technique guides. See [The list of every function](topic:craftscript#the-list-of-every-function).
- **Material libraries in a folder.** In My materials, choose a folder: its materials files are libraries you use in parts and studies and change in place, and you are asked before writing a file that changed on disk. See [Libraries in a folder](topic:own-materials#libraries-in-a-folder).
- **Several material library folders at once.** Add a second folder in My materials; each library says its folder, a card is changed only in its own file, and Remove takes a folder off the list without deleting anything. See [More than one folder](topic:own-materials#more-than-one-folder).
- **Documents panel: Back up folder puts the whole project folder, history included, into one zip; Restore a backup adds what is missing and overwrites nothing.** See [Documents and revisions (the vault)](topic:documents-walkthrough).

## Fixed

- **Point pattern is in the menu.** It is now under More in the Features group of the toolbar.
- **Take the tour.** The start card's Take the tour button did nothing. It now opens the guided tour.

## Getting around

- **A guided tour.** "I'm new…" walks you through the app on your first session, from the start card.
- **Menus that stay on screen.** Menus and pop-up panels move back inside the window instead of running off an edge. When the toolbars leave the drawing too little room on a short or zoomed window, the app offers to tighten the layout (one row of tools, a folded ribbon, then icons only). Nothing changes without your Yes.
- **Tear-off toolbars.** In the classic layout, a toolbar's "…" pulls it into its own window.
- **A full-screen crosshair**, with its own switch in Settings.
- **Type anywhere.** In layouts with a docked command line (Duncan, Rhino), start typing with the pointer over the drawing and the letters land in the command line, with the matching commands listed above it.
- **Tooltips in two stages:** the tool's name and shortcut first, one line of description a moment later.
- **Units on import.** A file with no units set asks for its units once, and the answer is kept for that file.

## The finished PRO-cad1 layout

- Smaller typed fields, fonts and close, pin and menu marks in panels; one zoom, one inset and one text size for panels and menus.
- A panel's caret folds only its own section, and what you left open stays open next time.
- The ribbon gets ‹ › scroll buttons when its tools run past the edge, a group's close mark that shows when you point at the group, and shorter labels. With Settings › Toolbar buttons › Icons only, the whole ribbon gets compact.
- Menus, pop-ups and dialogs have drop shadows.
- Pick a layout for this app only or for every app. Toolbar rows (Wrap, 1 row, Automatic) work inside a layout's tool rows.
- The window paints faster at start: the layout's frame is drawn from the first bytes of the page and the app bar stays up while the layout loads.

## Settings

- The sections sit in a new order: Interface first, then Language and units, Input, Other; Input devices is under Input.
- Hardware specs shows the exact report the app would send before you share it.
- The view cube sits at the top or the bottom, the same in every app.
- One list of every "Don't show this again" and "Don't ask again", each with Show again.

## Add-ons and more

- The add-ons on your account load in every app when you are signed in, and an add-on can no longer start twice after a reload.
- An add-on that opens its own screen clears the start card.
- A new version of the Problems panel, one shared pen and stylus handler, About › Report a problem that can add the steps you took, the icon set on every button, and larger icons in the browser tab.

## 0.15 (in the lab)

- **Box and lid: latches and stacking boxes.** Tick Latches for hooks on the lid and catches on the box, or Stack for a rim on the lid and a matching foot under the box. Neither has been tried on a printer. See [Latches](topic:box-and-lid#latches) and [Boxes that stack](topic:box-and-lid#boxes-that-stack).
- **Round and bevel hole rims and bosses.** Fillet and Chamfer take full circles where a round wall meets a flat face, without Exact Solids. See [Round rims](topic:fillet-chamfer-shell#round-rims).
- **Boundary fill with surfaces.** Surfaces drawn in the Surfaces workspace close off spaces too, alone or with bodies and planes. See [Boundary fill](topic:bodies#boundary-fill-015-in-the-lab).
- **Boundary fill.** Turn a space that bodies and planes close off into a body: pick the cells to keep, and they follow when sizes change. See [Boundary fill](topic:bodies#boundary-fill-015-in-the-lab).
- **Cut off a corner.** Chamfer has a Corner type: pick a point where three edges meet and a flat face slices it off, by one distance or three. See [Cut off a corner](topic:fillet-chamfer-shell#cut-off-a-corner).
- **Thicken both ways (Surfaces).** Thicken into a solid takes a second thickness for the other side, or Symmetric to share the thickness half on each side.
- **Move surface control points (Surfaces).** With a surface's control net shown, click a point (Shift adds), then drag its U, V or N arrow or type a distance along U, V, N, X, Y or Z. Trims follow, one Undo step, and the result line says how far the surface moved at most.
- **Change the structure from the parts list.** In the assembly's parts list, Tree form, right-click a line to insert a part beside it or inside a sub-assembly, add a new sub-assembly, or hide the line's parts in the view. See [Parts list](topic:assembly-bom-explode).
- Harness in 3-D: click points on the model to lead a bundle through them and click faces to hold it with clips; move or remove them, with Undo. A turn tighter than the bend radius is opened out where there is room.
- Harness in 3-D: place a splice or an inline device such as a fuse on a bundle with a slider; the wire list shows each wire in pieces, and the parts list counts them.
- Harness in 3-D: a route can be a hose, a ribbon cable or a strip with its own size and smallest bend radius; flat ones lie on the faces they follow, and lengths and cut lengths are listed by kind.

- PartCraft: a script feature can declare handles. Select the step and drag the arrow on the part to change a value of the script.
- PartCraft assemblies: Find hole stacks lists the holes lined up through two or more parts, with the grip length and whether a fastener is in them. See [Find hole stacks](topic:fasten-and-snap#find-hole-stacks).
- PartCraft joins plates with tabs and slots, with a fit gap and one flat DXF for each plate. See [Tab and slot](topic:tab-and-slot).
- PartCraft: Sketch guides from points, patterns that fill a length, and reference points from a pasted table. See [Level and plumb guides](topic:sketch-basics#level-and-plumb-guides), [Fill a length](topic:sketch-tools#fill-a-length) and [Points from a table](topic:reference-geometry#points-from-a-table).
- Bodies: Slide-in pocket cuts a pocket for any chosen body and the slot it slides in through, with a gap all round. See [Slide-in pocket](topic:bodies#slide-in-pocket).
- Holes and pockets in four corners at once, thin nuts with a side slot, and a two-pipe clamp. See [Four corners](topic:holes#four-corners), [Nut pocket](topic:holes#nut-pocket) and [Pipe clamp](topic:printed-hardware#pipe-clamp).
- Hole: a Rivet nut type sized by the thread, with the grip range chosen for the wall it measures; Standard part: rivet nuts M3 to M10. See [Rivet nut](topic:holes#rivet-nut).
- PartCraft: a selected edge or body shows how far its lowest point is above or below the plate, in Measure and in a label beside the selection. See [Height of a selected edge or body](topic:measure#height-of-a-selected-edge-or-body).
- PartCraft Measure takes any spot on a face, gives boundary lengths, both unit systems, arcs of a section cut, angles to the axes and height over the plate. See [Measure](topic:measure#arcs-in-a-section-cut).
- **Documents panel: Archive puts a file away without deleting it; Show archived lists such files and Bring back returns one.** See [Documents and revisions (the vault)](topic:documents-walkthrough).
- **Documents panel: a search box finds files by name, folder, number or state across every folder of the project.** See [Documents and revisions (the vault)](topic:documents-walkthrough).
- PartCraft and ModelCraft: Open without restore points opens a design as it is now and leaves its kept versions out. See [Restore points](topic:restore-points#open-without-them).
- PartCraft threads: G pipe threads (ISO 228-1) from G 1/16 to G 6, cosmetic or modeled. See [G pipe threads](topic:threads#g-pipe-threads).
- PartCraft threads: tapered pipe threads R, Rc and NPT, cosmetic or modeled, on shafts, in bores and (Rc, NPT) in tapped holes. See [Taper pipe threads](topic:threads#taper-pipe-threads-r-rc-and-npt).
- PartCraft: Symmetry check colors the faces of a part by whether they have a mirror twin across a plane. See [Symmetry check](topic:symmetry-check).
- PartCraft sheet metal: a Slit bend relief cuts one line beside an edge flange and removes no material. See [Sheet metal](topic:sheet-metal#edge-flange).
- PartCraft drawings: an Edge symbol says whether an edge may keep a burr or must be broken, and by how much. See [Edge symbol](topic:drawing-pdf#edge-symbol).
- PartCraft drawings: View label height sets the size of view names and section and detail letters. See [Drawing settings](topic:drawing-pdf#drawing-settings).
- PartCraft: a reference point at the center of mass of the part or of a body, which follows the shape. See [Reference geometry](topic:reference-geometry).
- PartCraft STEP: the part's material and density are written into exact STEP files and read back on open. See [Material of the file](topic:import-step#material-of-the-file).
- PartCraft Manufacture: a setup can cut its operations again at more places, in rows and columns or at typed offsets. See [Manufacture](topic:manufacture#the-same-part-at-more-places).
- PartCraft Manufacture: a Manual G-code step writes your own lines between two operations of a setup. See [Manufacture](topic:manufacture#your-own-g-code-between-operations).
- PartCraft Manufacture: Order by tool groups a setup's operations by tool and shows the tool changes saved. See [Manufacture](topic:manufacture#order-by-tool).
- PartCraft and ModelCraft: Invert hidden shows what is hidden and hides what is shown, in one step. See [Rename or hide a body](topic:bodies#rename-or-hide-a-body).
- **Distances to a circle's edge.** Dimension a line, point or circle to the near or far edge of a circle or arc, also as a horizontal or vertical distance. The rim stays put when the diameter changes. See [Sketch relations and dimensions](topic:relations-dimensions).
- **Arc length in sketches.** Select an arc and choose {{ui:Arc length}}: type how long it must be along the curve, and it stays that long when the radius changes. See [Sketch relations and dimensions](topic:sketch-relations).
- PartCraft: Several files, one parts list and one export run over many designs. See [Several files](topic:several-files).
- PartCraft drawings: ASME dimension text level in a break, and trailing zeros kept to the set precision. The standard also sets the projection, decimal mark and view names, each changeable by itself. See [Drawing settings](topic:drawing-pdf#drawing-settings).
- PartCraft assemblies: a shared parameter file linked to the assembly itself drives joint offsets, angles and pattern counts, and can follow the file as it changes. See [A parameter file linked to the assembly](topic:build-assembly#a-parameter-file-linked-to-the-assembly).
- PartCraft: equations read mixed numbers and feet and inches; an empty part opens on a grid in its unit; Manufacture and assembly boxes follow the part unit with the G-code unchanged; drawings offer decimal feet and your own unit. See [Show and type sizes](topic:part-units).
- PartCraft: decimal feet, drawings in centimeters and meters, your own grid spacing and your own unit; curvature hairs and maps and Compare read in the part's unit. See [Show and type sizes](topic:part-units).
- PartCraft and CadCraft: the font list writes your own words in each font. See [Choose a font](topic:sketch-text#choose-a-font).
- PartCraft Split: drag the cutting plane by its arrow, or type how far to move it. See [Split a body](topic:bodies#split-a-body).
- PartCraft: a circuit board opens with the 3D models of its parts when you choose the folder of their STEP files; the others stay boxes. See [The Open report](topic:open-report).
- **Open report.** PartCraft: after opening a file from another program (meshes, STEP, IGES, .3dm, DXF, DWG, .sldprt, .FCStd, .sc, .kicad_pcb), a report says what was read, what was left out and what is wrong with the result (open edges, flipped faces, a doubtful size). It is kept with the part and saves as text or JSON; File › Open report shows it again. See [The Open report](topic:open-report).
- PartCraft: attach worksheets, pictures and PDFs to a part or an assembly; they travel inside the file. See [Attach files to a design](topic:files#attach-files-to-a-design).
- **Find a command finds a command by the word another program uses, opens when you type over the view (an option), and keeps up to six pinned commands.** See [Keyboard](topic:keyboard).
- PartCraft: a cut can keep what it removes as a body of its own (with the Exact Solids add-on). See [Keep what a cut removes](topic:extrude-and-cut#keep-what-a-cut-removes).
- PartCraft notes: draw on the picture of the view (pen, arrow, circle, box) to show a place; a connected assistant sees the marks. See [Draw on the picture](topic:notes-on-the-part#draw-on-the-picture).
- PartCraft: drag handles in the view now change fillet, chamfer, hole, shell, draft and pattern sizes, not only extrude depth and revolve angle. See [Drag it in the view](topic:change-sizes#drag-it-in-the-view).
- PartCraft assemblies: drag a placed part onto a face and it lands flush, see-through while it moves. See [Drag a placed part onto a face](topic:build-assembly#drag-a-placed-part-onto-a-face).
- PartCraft: lock a body's shape so tools cannot change it by mistake (with the Exact Solids add-on). See [Lock the shape](topic:bodies#lock-the-shape).
- PartCraft drawings: long and custom sheet sizes, a dimension text height, model line colors by kind, and PNG export of the sheets you pick. See [Drawing and PDF](topic:drawing-pdf).
- PartCraft Revolve can end at a face, a plane or a point. See [Revolve a turned part](topic:revolve).
- PartCraft Printed hardware: fan mounts and fan blanks by frame size, and a monitor plate with the 75 or 100 mm hole square. See [Printed hardware](topic:printed-hardware).
- **QR code on a part.** A code for a link or a serial number on a flat face, raised or cut, refused when its squares are too small to print. A serial number can come from a property of the part. See [QR code on a part](topic:qr-code).
- PartCraft: a standoff can have ribs, and a wall rule per part (thickness, draft, clearance) sets where Shell, Draft, Lip and groove and Printed hardware start. The rule's draft angle also leans the sides of the ribs, and a rib past the face's edge or over a hole is refused.
- PartCraft Shell: picked flat faces can have a wall thickness of their own, in the lab build (0.15). See [A wall of its own for some faces](topic:fillet-chamfer-shell#a-wall-of-its-own-for-some-faces).
- PartCraft: Split cuts a body into up to ten equal pieces in one step, with pegs or dowels where they meet.
- PartCraft parameters can be put into named groups that fold, move up and down, rename and delete; the parameters in no group stay on top. See [Drive a part with parameters](topic:parameters).
- **Colors in a 3MF.** 3MF and OBJ exports keep colors, one colored object per body or part, for multi-color printing. Before a 3MF is written you can keep the colors (with a name for each, merged down to fewer if you like) or export one color. See [Export files](topic:export-files).
- **Split along a chain or a curve.** PartCraft Split cuts along a sketched chain of lines or a curve (with Exact Solids). See [Bodies](topic:bodies).
- **Belt drive.** Printed hardware: the toothed pulley can make its second pulley and the belt.
- **Timing belt pulleys.** PartCraft Printed hardware: the pulley can have teeth for a timing belt, from the pitch, tooth count and groove measures you type.
- **Pulleys.** PartCraft Printed hardware: a pulley from typed sizes, with a V or rope groove, a shaft hole with hub and set screw or a bearing seat, and thrust collars.
- PartCraft: Use as default for new designs keeps a design's units, material, Print clearance, sketch grid switch and Sketching ticks as the start of every new one. See [Defaults for new designs](topic:settings#defaults-for-new-designs).

## 0.14 (in the lab)

- Assemblies and Move body: a free part's turn handle gets a Pivot (type it or click a face point, then Reset pivot), and Move body can turn about a line through two points.
- Assemblies: unload the parts you are not working on, and open a big assembly with only chosen parts loaded.
- Patterns: copies at the points of a sketch (Point pattern), skips on a Path pattern, and the spacing of a Linear pattern (or the angle of a part-turn Circular one) dragged with an arrow in the view.
- Harness in 3-D: lead a bundle through points you place and hold it with clips on the parts; clips are counted in the parts list.
- PartCraft: an assembly can have configurations in a table: which parts are in, which configuration each uses, and joint values.
- Parameters: a shared parameter file can be updated for every part of an assembly that links it, in one step.
- In a section of a part with several bodies each body has its own hatch, and a body can be left uncut.
- Move body lays an edge onto a face or a main plane, so a tilted block sits along another body where you point.
- Match size makes one body as big as another where you point: an edge length, a diameter or a distance between two faces, and it follows when the other body changes.
- Laser: one switch turns the output of every layer on or off, and Only this layer sends one layer for a test.
- Your own properties can be typed in the bill of materials and shown in the configuration table, which assembly drawings can now hold.
- Holes and hole presets can follow the part's Print clearance, so a printed hole fits the pin it was drawn for.
- Surfaces fillet: Swap sides for a round with two distances.
- Surfaces: Control net shows a surface's control points, saves them as a table and checks for doubled points, kinks and spare knots.
- Extrude and Cut along a line: a sketch line, an edge or an axis sets the direction.
- Reference pictures take BMP, GIF and AVIF files, and HEIC photos where your system can read them.
- A parameter's source takes a link, a page and a quote, and Precise mode refuses sizes with no source.
- Printed hardware: Seating pad, a flat pad on a curved or sloped wall.
- partcraft check --report writes pictures of the part, its measured sizes and a STEP file, and fails when the solid is not sound.
- Threads: add sizes of your own, use them like the built-in ones, and share the list as a file.
- Assembly states keep each part's color.
- Insert SVG into a sketch reads text as sketch text, and can bring thick strokes in as their outlines.
- In a sketch, Select free points and Select surplus relations show what is still loose and what is said twice.
- PartCraft assemblies: a joint can have a rest position, the value it returns to after a drag or with Back to rest.
- A curvature comb on sketch curves, with the tightest bend marked, a radius limit and adjustable teeth.
- Every app: Esc stops slow work, the same as the Stop button on the working card.
- Surface analysis: Curvature hairs, short lines on the surface that show how tightly it bends.
- Engineer: five more example generators for frames: a ribbed vault, a space frame, radial ribs, a lattice over a surface and a tiered frame.
- Sweep can follow a Helix: your own profile carried round the axis, on the mesh kernel.
- Path pattern: copies spread over a length you type (Spacing, Over a length), with Exact Solids.
- Assemblies: component patterns in two directions, any joined part repeated on every matching hole, and mirrored sub-assemblies.
- Sketch text: kerning from the font, letter spacing and equal-width figures.
- Sketches and the parts of an assembly can be set Not pickable, so you click through them to what is behind.
- Fasten works out preload, tightening torque and the thread engagement a tapped material needs for each screw, and warns when a tapped hole is too shallow.
- Help: the phone layout of PartCraft and DetailCraft is described as it now works.
- PartCraft Manufacture: Contour cuts along open lines of edges on the side you choose, can ramp steadily to depth, and takes a side for each outline.
- PartCraft Manufacture: the stock simulation in a window of its own beside the model.
- PartCraft Manufacture: machines saved by name with travel and limits; the simulation warns when a program leaves the travel.

---
title: What is not built yet
summary: Everything this PartCraft build does not do yet, from thin-wall sweeps to an assembly drawing in inches, arc-length dimensions on drawings and contact forces between moving parts, with what to do instead today.
section: trouble
order: 20
keywords: missing, not yet, limits, limitations, roadmap, exact kernel, fillet, chamfer, shell, sweep, loft, step import, simulation, manufacture, loft end tangency, face fillet, equations, inches, drawing dimensions, sub-assemblies, cloud, tablet, phone
---

PartCraft is an early build. This page lists what it does not do yet, so you do not search for it, and what to do instead today. Nothing here has a date.

## Needs an exact kernel

This version builds every part with the mesh kernel (see [The mesh kernel](topic:solid-kernels)). Everything below needs an exact geometry kernel. The Exact Solids add-on is one and builds part of the list (the rows say which); the rest is not built yet. Parts saved with these features still open: the features stay in the history, marked as not built, and are kept when you save.

| Not built yet | Instead, today |
|---|---|
| {{ui:Fillet}} and {{ui:Chamfer}} on curved edges other than full round rims and tangent round corners (other part circles, edges on slanted or curved faces); fillets whose radius changes along the edge; rounds blended smoothly where they meet (the mesh kernel miters them) | Fillet and Chamfer work on straight edges between flat faces, on full rims of holes and bosses and on round corners that run tangentially into their neighbours; round other corners in the sketch before you extrude ({{ui:Fillet}} in a sketch, {{key:F}}) |
| {{ui:Shell}} opening curved faces; walls of different thicknesses with an exact kernel (flat faces get a wall of their own on the mesh kernel in the lab build: see [Round, bevel and hollow](topic:fillet-chamfer-shell)) | Open flat faces; add material with extrudes where a wall must be thicker |
| {{ui:Sweep}}, {{ui:Pipe}} and {{ui:Loft}} on the default kernel; {{ui:Draft}} on spherical and freeform faces (flat faces, cylinders and cones are drafted on both kernels). With Exact Solids on, Sweep and Loft are built, but not: a path of spline or ellipse model edges, a guide curve that also sets the profile's size; a loft with guide rails, or with a point or a face as a section | Switch Exact Solids on for [Sweep, Pipe and Loft](topic:sweep-loft-draft); else extrude or revolve, in steps where needed; extrude to a depth you measure |
| {{ui:Rib}} on the default kernel | Extrude the rib's profile, or switch Exact Solids on |
| A Coil built exact by Exact Solids (the engine's helical sweep is a fitted spline, 1.8 % light over six turns) | {{ui:Coil}} on the mesh kernel makes springs and helical grooves; a part with a coil is built by the mesh kernel as a whole |
| Surfaces: finishing a {{ui:Form}} into the part, {{ui:Patch}}, {{ui:Loft surface}}, {{ui:Gordon surface}}, {{ui:Stitch}}, {{ui:Thicken}}, {{ui:Offset surface}}, {{ui:Extend surface}}, {{ui:Trim surface}} | Not available |
| Several bodies on the default kernel: it keeps one solid. With the Exact Solids add-on on, {{ui:Combine}}, {{ui:Move body}}, {{ui:Scale body}}, {{ui:Split}}, {{ui:Remove body}} and New body are built ([Bodies](topic:bodies)); a Path pattern along lines, arcs and circles, and {{ui:Rib}} (one body) are built too; a Path pattern along a spline, a Split by a closed shape, a curved face or another body, and a Scale of a curved body by different factors are not built | On the default kernel, one solid; patterns and mirror copy features. Turn Exact Solids on for the rest |
| Sketches, planes, axes and points on faces that only an exact kernel can find (a face made by a fillet, a hole wall, a face of an imported solid) | Sketch on base planes, reference planes and the flat faces of extrudes and revolves |
| A generative design outcome opened as a part or added to it (it becomes an imported solid) | Download the outcome as STL or STEP |
| Editing an opened STEP file's curved faces as exact surfaces; exact STEP of spline, swept and revolved faces from a STEP file, spline sides, modeled threads, STL / OBJ / 3MF bodies and assemblies; STEP for other part modelers | {{ui:Open}} reads STEP as triangles and keeps the file's flat faces, cylinders, cones, spheres and tori for the export ([Open a STEP file](topic:import-step)); {{ui:Export}} › {{ui:STEP AP242 (exact solid)}} writes every analytic face exactly and keeps those as facets ([Export](topic:export-files#for-other-cad-programs-step)); the macro for another part modeler still writes |
| {{ui:Emboss}} on the faces of a Loft or Sweep, on the side of a twisted, tapered or leaning spline extrusion, Flush on a curved face, the inside of a sphere or torus, a tangent chain that holds a cone, sphere or torus, a pattern wrapped past a full turn, and an emboss as an exact solid | Flat faces are projected, cylinders and cones wrapped, spheres, tori, domes, ellipsoids and revolved or extruded splines laid from a point, and faces that meet smoothly take one pattern, all as facets: see [Emboss and engrave](topic:emboss); for anything else put the letters on a flat face or a cylinder |
| True arcs in drawing views | Views and section views are drawn from the facets |
| Exact volumes, areas and distances | {{ui:Measure}} gives the faceted solid's numbers, a little low on round parts; a finer **Curves** setting brings them closer |

Some rows in the tables below suggest one of these features as the way round something else. Those suggestions apply once an exact kernel is back.

## Features

| Not built yet | Instead, today |
|---|---|
| {{ui:Edge profile}} (router bit cuts) along curved edges, with a bit drawn as a sketch of your own, or as a toolpath for the bit | Straight edges between flat faces, with the shapes of the [tool library](topic:tool-library); for a curved edge use {{ui:Fillet}} where it is built |
| Script feature: faces and edges named for later steps, picked faces as inputs | A script step's shapes are reached by the features after it as one mesh; add the step from the Script block of the Parameters tab ([Script feature](topic:script-feature)) |
| Joints cut into panels (rebates, dowels, fingers), panels from curved faces, mitres where sloped boards meet | [Panels from a body](topic:bodies) makes the plain boards and the cut list; cut the joints with Cut features on each board, or in your cutting software |
| Features from add-ons that read the part's whole solid, read more than one sketch, or have their numbers driven by equations | An add-on's feature reads its own settings, one sketch and the faces, edges and corners you pick for it: see [Features and their options](topic:features) |
| A fillet width that stays constant along curved faces on the {{ui:Fillet}} feature of the history; conic and curvature-continuous rounds there too (in the lab the Surfaces workspace has them, and a constant width: see Freeform surfaces) | **Size by Width** works on straight edges between flat faces |
| Face fillets, full-round fillets between faces that are not parallel (a face between two parallel flat faces is built: {{ui:Full round}}), fillets with radii set at points along an edge on the {{ui:Fillet}} feature of the history (in the lab the Surfaces workspace has radii at points, along a whole run of edges that flow into each other and round a rim: see Freeform surfaces) | Constant or linear variable {{ui:Fillet}}; several fillet features |
| Shells with different wall thicknesses on an exact kernel, and on curved faces | One {{ui:Shell}} thickness there; on the mesh kernel flat faces can have a wall of their own (lab build); or add material with extrudes |
| Draft on freeform (spline) and spherical faces | {{ui:Draft}} works on flat, cylindrical and conical faces, with a Tangent chain option and an angle handle in the view |
| Thin-wall and surface sweeps; curvature-continuous loft ends; model edges as loft guide curves | {{ui:Sweep}} with an end scale or a twist; a {{ui:Loft}} with guide curves from sketches and square or tangent ends: see [Sweep, loft and draft](topic:sweep-loft-draft#guide-curves) |
| A {{ui:Web}} from conics; a Web or a Rib in a part of several bodies | A web from lines, arcs, circles, splines and ellipses is built ([Bodies](topic:bodies)); draw a conic as a spline |
| Ribs from conics; a pattern or mirror of a spline or ellipse rib feature; ribs on the default kernel; ribs grown square to the sketch (from a top view); draft on ribs; several ribs from one sketch | {{ui:Rib}} from one chain of lines, arcs, splines and elliptical arcs in the rib's own plane: see [Ribs and gussets](topic:rib) |
| "Up to" a curved surface, "up to next" stopping at a curved face | Up to a flat face or a reference plane |
| Printed roller and thrust bearings, a bearing cage, involute splines to a standard, bearing or spline sizes by a standard designation | [Printed hardware](topic:printed-hardware) makes a ball bearing and a straight-sided spline from sizes you type |
| Draft on the sides of a standoff's boss; standoff ribs shaped to a curved floor | A [standoff](topic:printed-hardware#standoff) has ribs that lean in by the part's wall rule draft angle and stand on a flat face; the boss sides stay straight |
| Hinge strain limits by material, a click-on hinge placed on a box and its lid in one step | [Printed hardware](topic:printed-hardware) makes a click-on hinge or a living hinge from sizes you type, with the strain beside the allowed strain you type, and a check before printing |
| A pipe clamp with a hinge and a lever, a folding handle on a metal pin, a handle that locks upright | [Printed hardware](topic:printed-hardware) makes a pipe clamp (one piece or two halves) and a folding handle that prints in place on printed pins; the hinge, lever and metal pin are not built |
| Counterdrilled and slotted holes, inch screw sizes for counterbores and clearance holes, dryseal pipe threads (NPTF) and tapered threads other than R, Rc and NPT, thread run-outs, chamfered thread starts and relief groove sizes by standard | Counterbore with a small depth; metric, trapezoidal, inch (UNC, UNF), Whitworth, G, R, Rc and NPT pipe and Acme threads, cosmetic or modeled, and a relief groove of sizes you type: see [Threads on shafts and bores, drawn or modeled](topic:threads) |
| A thin wall with a different thickness on each side, or one driven by a parameter or equation | Choose **Inside** or **Outside** and type the one thickness |
| A spacing arrow for a Path pattern, a pattern's second direction or a Circular pattern's full turn; Point pattern on curved faces, hundreds of points, or bodies (not checked) | Type the spacing or angle in the panel. Point pattern, skips on Linear, Circular, Path and Point patterns, and the arrow for a Linear pattern's spacing and a part-turn Circular pattern's angle are built: see [Pattern and mirror features](topic:patterns-mirror) |
| A frame, a cut to an angle or a wall on a sphere, pyramid, wedge or ellipsoid; a frame whose sides are not square to the box | A box can be an open frame, and a cylinder, cone, tube or torus can be cut to an angle and a torus made hollow: see [Ready shapes](topic:ready-shapes#a-box-as-a-frame); for the others, cut with a sliced cylinder or a box |
| {{ui:Cell grid}} with raised cells, or on a doubly curved face | Round, square, hexagon, slot and teardrop cells, in rows, random or Voronoi, cut through a flat face or the round wall of a tube: see [Cell grid](topic:cell-grid) |
| A lip or groove on a rim that is not flat, a lip that stops and starts along the rim, snap hooks | [Lip and groove](topic:lip-and-groove) runs all round one flat rim; draw interrupted lips and hooks with sketches and extrudes |
| Copying patterns, mirrors, fillets, chamfers, shells and imported solids | Copy the sketch or feature they are built on, or pattern it |
| Exact (G1) tangency at a form's extraordinary points; merging a form's patches into larger faces | Raise the form's Level: the approximated patches get smaller; see [Freeform shapes with Form](topic:form-surfaces) |
| A form made of several separate closed pieces in one feature; bridges between forms | One closed piece per Form feature; join them with Join |
| Picking surface bodies in the view (except trim and patch points); surface fillets; untrim; G2 patches; Gordon surfaces tangent to curved neighbors (tangent to planes and flat faces is built) | Choose them by name in the feature's panel; thicken first, then fillet the solid |
| A body list in the history on the default kernel | With Exact Solids, the part panel lists the bodies: rename, hide, export one alone, and leave hidden ones out of STL, 3MF and STEP |
| A non-uniform scale of a curved body that keeps cylinders and cones analytic; non-uniform scaling of offset surfaces | {{ui:Scale body}} with Exact Solids keeps flat-faced bodies exact for any factors and every shape for equal factors; a curved body scaled by different factors falls back to the default kernel, which leaves the step out |
| Cells of your own in the title block | The title block has fixed cells; type your text in {{ui:Title}}, {{ui:Drawing no.}}, {{ui:Material}} and {{ui:Mass}}, or add a note on the sheet; for fixed words and lines of your own, read a border from a file (in the lab) and fix its words and lines with {{ui:Edit border…}}: see [Make a drawing with views, a section and GD&T](topic:drawing-pdf#edit-your-border-and-title-block) |
| Combining surface bodies; Minkowski sums | {{ui:Stitch}} or {{ui:Thicken}} first, then {{ui:Combine}} |
| Tolerance analysis: stack-ups that turn corners (2D and 3D vector loops), sensitivities worked out from the geometry, Monte Carlo with other distributions, size tolerances on sketch dimensions, bonus tolerance from material condition | {{ui:Stack-up}} in an assembly: one direction, worst case and RSS, tolerances typed, from the title block's general tolerance or from GD&T frames: see [Tolerance stack-ups](topic:tolerance-stackup) |
| The full rules of a tolerancing standard on the part's annotations | {{ui:Check annotations}} lists the common faults (lost face, characteristic that does not fit the face, missing datum, bad tolerance, limits the wrong way round, repeats, hidden); it does not check a whole standard: see [Tolerances on the part](topic:tolerances-on-the-part) |
| Nesting: cutting order and lead-ins, cutting shared edges once, parts that must be kept together; remnants of rolls, stock shared between projects (not part of {{ui:Flat parts as DXF…}}, which writes one file per part and no sheet layout) | {{ui:Nest flat parts on sheets…}} with spacing, margins, turns and grain: see [Nest flat parts on sheets](topic:nest-flat-parts); leftover plates are kept and used first: see [Keep and reuse offcuts](topic:nest-offcuts); plan the cut in your cutter's own software |
| Perforating sheet metal: holes across a bend, on a curved or rolled sheet, formed punch shapes, tables of standard patterns | {{ui:Perforate}} fills a flat face of the sheet and the flat pattern has every hole: see [Sheet metal](topic:sheet-metal#perforate-a-sheet-face) |
| Sheet metal: a flange ending at a face or a plane; hems, jogs, miter and contour flanges ending at a point; forms of your own and shapes across a bend (dimple, louver, bridge and round emboss are built), lofted bends, hems on curved edges, flanges on a curved flange's leg, flange bend reliefs other than rectangular, a sketched outline on a curved edge or on miter and contour flanges, outline holes across the bend, unfolding one bend in the 3D view; an exact flat for a flange on a curved edge or for a cut through a bend | An edge flange can end at a picked point or take its outline and holes from a sketch. Flanges, hems, jogs, miter and contour flanges, sketched bends, corner closures, corner seams between walls, joining two walls with a bend (parallel edges, one thickness), rips, converting a thin solid, bend tables and the flat pattern are built: see [Sheet metal](topic:sheet-metal) |
| Draft analysis on assemblies; finding the parting line | {{ui:Draft analysis}} on the part in Design: see [Check draft for molding and casting](topic:draft-analysis); open each part of an assembly to check it. Wall thickness is checked in [Check for machining and Check for molding](topic:check-for-making) |
| One piece per plate: the pieces of a split, each in the middle of a print plate of its own | Not in PartCraft yet: it is in ModelCraft's Split for printing and Grid bin and baseplate. Here, {{ui:Split}} gives one file per piece in a zip, and you place them on the slicer's plate |

## Sketches

| Not built yet | Instead, today |
|---|---|
| Extending ellipses, splines and conics; sketch fillets on splines and conics, between two ellipses, or where three or more curves meet; sketch chamfers on curves | Draw the curve to where it should end, or trim it |
| Offset copies of ellipses, conics and splines that follow later changes; offsets of chains with sharp spline corners | Offset again after the change; round the corner first |
| A near or far edge of an ellipse, spline or conic in a dimension; the length of only the drawn part of an arc (its full circle is measured) | Add a point where you need it and dimension to the point |
| Coradial and pierce relations; ordinate dimensions; the length of an elliptical arc, a spline or a chain of curves | Concentric with Equal; dimension from one origin point; an {{ui:Arc length}} on each arc |
| Exact solids from an ellipse, conic or spline profile in the Exact Solids add-on | The part is built on the mesh kernel, and the add-on says so |
| Projected-edge links and weighted curves in PartCraft's script text beyond the curves themselves (a script does not keep what a projected curve follows); changing a linked pattern's count in the text (the line is refused) | Keep the part file; change a pattern's count in its own dialog. Sketch text and linked patterns are written as lines: see [Code view](topic:code-view) |
| Pasting into another program (the system clipboard) | Export DXF, STEP, STL or 3MF |
| Selecting geometry without a pointer | Needs a click or a tap |
| Typing a radius while dragging a tangent arc from the Line tool | Click the arc's end, then add a radius dimension |

## Parameters and units

| Not built yet | Instead, today |
|---|---|
| Rules across the parts of an assembly; a preview of a configuration before it is applied; a list to pick from in place of a parameter's number box | [Rules](topic:design-tables) are checked within one part; apply the configuration and undo to look at it; name the allowed values in the parameter's note |
| Configurations that change materials; a CSV design table that turns features off | Configurations set parameters and turn features on and off: see [Configurations and design tables](topic:design-tables); `partcraft variants` builds saved configurations by name, features turned off included: see [Make a variant pack from your configurations](topic:variant-pack) |
| Equations on the numbers of the newest features' own panels (plane, sweep, draft and similar) | Write them in a script or with `partcraft set` ([Scripts and the command line](topic:scripts-and-cli)) |
| An assembly drawing in inches | Part drawings and Measure show inches: see [Dimension a drawing](topic:drawing-dimensions). Feature and sketch boxes and the parameter list follow the part's unit: see [Show and type sizes in inches or millimeters](topic:part-units). |
| An assembly drawing in the assembly's unit; the Simulation workspace and add-on panels in the part's unit | They are in millimeters; part drawings, Manufacture and assembly panels follow the unit: see [Show and type sizes](topic:part-units) |

## Files

| Not built yet | Instead, today |
|---|---|
| A circuit board's parts as models with colours from the footprint, a model that is not a closed solid, or an exact solid from a VRML (`.wrl`) file (those are display meshes, placed in their colors); the turn order of a model is not checked against real boards ([the Open report](topic:open-report)) | Choose the STEP files of the parts after the board opens; the others stay boxes with a height each |
| Editing an imported STEP solid's own features (it arrives without history) | Add or cut material with your own features |
| Writing the tolerances of a file back to STEP (reading them from AP242 is in the lab, as are colors). Product names and assembly placement are read only by {{ui:Open many STEP}}, flattened to one level of parts (the file's own sub-assemblies do not become PartCraft sub-assemblies) | Tolerances and colors are read: [Open a STEP file](topic:import-step). Names and placement: [Open many STEP files at once](topic:open-many-step-files) |
| Dimensions and ordinate series on the part written into STEP as product information; angle and chamfer dimensions on the part | Dimensions stand on the part and go onto a drawing view: [Dimensions and ordinate dimensions on the part](topic:dimensions-on-the-part). Angles and chamfers: dimension them on the drawing |
| BREP: the binary form; parabolas, hyperbolas and offset curves as edges when opening (drawn straight); a face with a single round loop that is not a cone's apex or a sphere's cap, and a piece of a torus, on export (no seam; the status line says so); with the Exact Solids add-on on, a solid whose edges are fitted curves or whose faces are not flat, cylindrical, conical, spherical or toroidal (the file is then written from the mesh kernel's model of the part, where such a face may become flat facets, and the status line says so) | [Open and save an OpenCASCADE BREP file](topic:brep-files); STEP carries the same solid |
| Textures, finishes beyond a plain color, and motion in GLB, OBJ or PLY ([the three formats](topic:export-files#for-web-pages-renderers-and-game-engines-glb-obj-or-ply)); a STEP file per part, Parasolid export; DWG of a 3D part (a DWG is written of a drawing sheet only) | In the lab, GLB, OBJ or PLY of a part or an assembly with names and plain colors; STL or 3MF for printing; STEP for solids; DXF for 2D |
| Opening other programs' own files not named in [Open IGES, Inventor, Fusion, CATIA and other CAD files](topic:open-other-cad-files) (IGES, Fusion, Inventor, CATIA, NX, Creo, ACIS and the others there open as solid bodies without history; `.3dm` files open as one body: [Open a .3dm model as a solid body](topic:open-3dm-files), or with their exact curves and surfaces in the Surfaces workspace, in the lab: [Open a .3dm with exact surfaces](topic:nurbs-surfaces#open-a-3dm-with-exact-surfaces); FreeCAD `.FCStd` files open as a part: [Open a FreeCAD file](topic:open-fcstd-files); `.sc` designs open from their saved solids: [Open a .sc design file](topic:open-sc-files); a DXF opens as a sketch: [Open a DXF drawing as a sketch](topic:open-dxf-sketch); `.sldprt` parts and `.sldasm` assemblies open as bodies made of triangles: [Open .sldprt and .sldasm files](topic:open-solidworks-files)) | Ask for STEP, or a closed STL, OBJ or 3MF mesh: [Open an STL, OBJ or 3MF](topic:open-meshes) |
| From a `.sldprt` or `.sldasm` file: an editable feature history (the file's steps and readable sketches come to read, in the lab), sketch dimensions and relations, equations, mates, colors and materials; drawings (`.slddrw`); mirrored or scaled components; surface bodies that do not close; a few parts whose faces PartCraft cannot close into a solid | [Open .sldprt and .sldasm files](topic:open-solidworks-files) says what comes; ask for STEP |
| From a DWG or DXF with 3D content: exact curved faces on solids (they arrive as triangles), the 2D content as sketches in the same open, colors, mates, sub-assemblies for blocks inside blocks (they are placed as parts of one assembly), and the DWG MESH object | Open a DXF of the 2D part as a sketch: [Open a DXF drawing as a sketch](topic:open-dxf-sketch); for exact curved faces, ask the sender for STEP: [Open a DWG or DXF with 3D content](topic:open-dwg-3d) |
| From a FreeCAD (`.FCStd`) file: a history for more than one body; histories with hole features, up-to-face pads, tapers, sweeps, lofts, multiple transforms, boolean features or rounds on curved edges; splines and conics in its sketches; formulas, spreadsheets, colors, linked copies, assemblies and drawings; shapes stored in the binary form | Those bodies come as their saved shapes: [Open a FreeCAD file](topic:open-fcstd-files) |
| From a `.sc` or `.solidcraft` design: an editable feature history, sketches, joints, drawings, colors of single faces; the finished shape of a design saved without its solids (PartCraft does not rebuild its feature list) | [Open a .sc design file](topic:open-sc-files) says what comes; save the design as a `.sc` package with its saved model, or ask for STEP |
| Comparing two parts' feature histories, comparing assemblies part by part, best-fit alignment, and the added and removed material as solids of their own | {{ui:Compare with a file…}} measures and colors the difference between two shapes: [Compare with a file](topic:compare-with-a-file) |
| Assembly structure (a tree with part names) in exported STEP | Assembly STEP is one compound of the placed solids |
| Saving to a folder of your choice without the browser's download | Turn on "ask where to save" in the browser's download settings |

## Viewing

| Not built yet | Instead, today |
|---|---|
| A turn point you place by hand, kept while you work; turning about a selected feature, component or sketch entity | Pick a face, edge or body and tick **Orbit about the selection** in Settings, or middle-click a point (the "Middle click centers" mouse set) |

## Drawings

| Not built yet | Instead, today |
|---|---|
| Arc-length dimensions, fit tables for fit codes, DWG dimension objects | A radius or diameter and the angle; a typed fit code: [Dimension a drawing](topic:drawing-dimensions) |
| Bringing revolve angles, pattern spacings and a two-way extrude's second depth from the part onto the sheet | Add the dimension by clicking |
| A drawing check that judges whether the part is fully dimensioned or a tolerance is right | {{ui:Check drawing}} lists lost, crossed, off-sheet and missing items only |
| A pictorial view in perspective; a cutting line with more than one bend; steps not square to the legs; a broken-out area across two views | Sections (any number, straight, aligned or stepped), details, auxiliary, broken-out and break views are built: [Make a drawing](topic:drawing-pdf) |
| Italic or other fonts in sheet notes, solid or gradient fills, a drawing hatch that follows the part, copying dimensions, a welding symbol checked against ISO 2553 or AWS A2.4 | Notes, tables, hatching, pictures, welding and surface texture symbols and free lines are built: [Notes, tables, hatching, pictures and symbols](topic:drawing-notes) |
| Live section view: several planes or a section box at once, an outline round the cut, saving the section in the file | One plane at a time from {{ui:Views}} › {{ui:Section view}}; see [Look inside with a section view](topic:section-view) |
| On assembly drawings: dimensions, a choice for tangent edges, a parts list of sub-assembly lines or split over sheets | Several views, balloons, the parts list and revisions are built: [Assembly drawings](topic:assembly-drawing) |
| Manuals: STEP files in Illustrate's {{ui:From another file…}}, a model handed straight from ModelCraft or BimCraft, interactive 3D inside a PDF | Open the STEP in Design and start the manual {{ui:From the open part}}; save the model as glTF (.glb); PNG pictures of the 3D view, or rendered ones from [the Render workspace](topic:render); the interactive 3D file: see [Start a manual in Illustrate](topic:illustrate) |
| Rendering: your own saved lighting sets or materials, a different finish on single faces or on single bodies of one part, filled section cuts in a rendered picture, a path-traced turntable, finishes shown in the 3D view itself, and keeping rendered pictures after the page is closed, decals around several faces or in exported files, and moving a decal by dragging it in the view | One finish per part (in an assembly, per part); save pictures as PNG; see [Render a part or an assembly](topic:render) |

## Assemblies

| Not built yet | Instead, today |
|---|---|
| Several picks in one field of a part, a part's fields in the built-in title block (your own border takes `{prop:Name}`), field sets shared from a server, fields written to STEP or IFC, and fields on an assembly as a whole | One pick list for each; {{ui:Save fields…}} and {{ui:Load fields…}} share a field set as a file: see [Properties of your own on a part](topic:part-properties) |
| A pattern of a pattern, patterns of parts inside a sub-assembly, mates to a pattern copy, a repeat on holes of a part with two joints, and a mirrored sub-assembly that picks up parts added later | Break the pattern to get plain parts you can mate: see [Build an assembly with joints](topic:build-assembly) |
| Finding rivets, pins, retaining rings and springs as fasteners; swapping a found part for a standard part | {{ui:Find fasteners}} marks screws, nuts and washers by shape; {{ui:Fasten}} places standard ones: see [Find fasteners](topic:check-assembly#find-fasteners). In the lab, a section of an assembly drawing [leaves standard fasteners uncut](topic:assembly-drawing#hatching-in-a-section-one-hatch-per-part-and-parts-left-uncut) |
| A ball joint limited to a cone; a tangent joint on cones, tori or free-form faces, between edges or closing a loop of joints; cams that are not round; other joints on curved faces or between points; a cam or gear worked out from the parts' shapes (tooth or surface contact); contact that pushes, slides or bounces parts | Rigid, revolute, slider, cylindrical, planar, ball and pin-in-slot joints on flat faces, a tangent joint of a cylinder or a ball on a flat face, cylinder or ball, each with its own limits; gear, rack and pinion, screw and cam couplings from typed numbers; a motion study that stops where parts touch: see [Build an assembly](topic:build-assembly) and [Check an assembly for clashes and motion](topic:check-assembly) |
| Repeating a joined part that is not a fastener onto matching holes; a single fastener stack that resizes when a part changes (a set on all matching holes does); spring and lock washers, inch washers, screws with other heads; hole clearance classes, a check of loads in use, fatigue, gaskets or inserts; snapping onto a shaft with no shoulder, or by two faces at once | {{ui:Fasten}} with **All matching holes** makes a set that follows the holes (in the lab); for other parts on a regular field of holes, [a grid of positions](topic:build-assembly#a-grid-of-positions) read from the holes places one on each (in the lab; they are ordinary parts, not a set that follows the holes); fasten a single hole again after a change; a part remembers one mate: see [Fasten a hole, and parts that snap into place](topic:fasten-and-snap) |
| Exploded steps that turn parts | Straight explode steps; remove a joint to move a part by hand |
| A pose that avoids collisions by itself, a planned path between two poses, and Move point to stopping at contact | Drag a part and its joints follow within their limits (with a contact set on, the drag stops where its parts touch), and Move point to takes typed coordinates (in the lab); look at what it ran into with the clash and clearance checks, and a motion study between two values of a joint: see [Build an assembly](topic:build-assembly#pose-a-mechanism-by-dragging-a-part) |
| A linked sub-assembly or part that updates by itself, and (in browsers without file handles, or for files in a cloud folder) finding a linked file again without picking it; editing a sub-assembly's joints types or faces in place; reading URDF, MJCF or SDF into an assembly | {{ui:Update from the file}} and pick the file again; {{ui:Save as its own file}} or {{ui:Dissolve}} to change its joints ([Build an assembly](topic:build-assembly)); PartCraft writes robot descriptions only ([Export a robot description](topic:export-robot)) |

## Manufacture

| Not built yet | Instead, today |
|---|---|
| Contour compensation done by the control (G41, G42) | The program carries the tool-radius offset itself; the posts write G40 only |
| 3D adaptive clearing and offset roughing in 3D; waterline, pencil, radial and spiral finishing; adaptive passes written as arcs | 3D roughing in straight rows and rest machining: see [3D roughing and rest machining](topic:rough-3d); Parallel and Scallop finishing: see [3D finishing](topic:finish-3d); 2.5-axis face, pocket, 2D adaptive, contour, drill and chamfer: see [Make toolpaths and G-code](topic:manufacture) |
| Swarf cutting, flow-line and multi-axis roughing paths, tilted work plane codes (G68.2), collision checks of the holder on tilted and multi-axis paths, and of the spindle and machine; a simulation of 5-axis and rotary cuts | A tilted tool for any operation, 5-axis finishing with a ball end mill and 4th-axis rotary finishing: see [4- and 5-axis machining](topic:multi-axis) |
| Boring and inside threads on a lathe, G71/G76 cycles, arcs in turning paths, live tools, a sub-spindle | Outside turning: face, rough, finish, groove, part off, thread, drill on center: see [Turning on a lathe](topic:turning) |
| Probing an angle or a corner, a tool setter, measuring a size against a tolerance | Probing a face, a side, a hole or a boss to set the work offset: see [Probing](topic:probing) |
| Holder and shank checks on tilted, 4- and 5-axis and lathe operations; spindle and machine collision checks | 3-axis milling and drilling are checked when the tool has a holder ([Tool holders](topic:manufacture#tool-holders)); for the rest, check in your control's simulator |
| Holding tabs on 3D finishing paths | Tabs are on a {{ui:Contour}} only: see [Tabs where you want them](topic:manufacture#tabs-where-you-want-them) |
| Tool-life and subprogram cycles in a post; loading other programs' post files | Write or change a post in PartCraft's own format: see [Post processors you can edit](topic:post-processors) |
| Inch G-code (G20) | Millimeters (G21) only |
| Heidenhain post: tilted planes (PLANE), probing and contour cycles; the program has not been run on a control | Plain drilling and moves in the conversational post: see [Post processors you can edit](topic:post-processors#the-conversational-post). Check the program in your control's simulator |
| Checks of bends and of 3D parts, and sending a job to a cutting shop | {{ui:Cut check}} in the Laser panel tests flat cut lines against limits you type: see [Check a job against a shop's limits](topic:laser-cutting#check-a-job-against-a-shops-limits). Save the file and send it to the shop yourself. |
| Packing in a shape that is not a box; parts placed inside the hollow of another; an order of loading | {{ui:Pack in a volume…}} (Export) packs parts in a box with a gap: see [Pack parts in a volume](topic:pack-parts-in-a-volume) |

## Simulation and generative design

| Not built yet | Instead, today |
|---|---|
| Nonlinear studies: yielding, large deflections, contact between parts, fatigue | Linear static and natural frequencies: see [Check stress and deflection](topic:simulation); keep the safety factor well above 1 |
| Nonlinear buckling (imperfections, post-buckling, snap-through) | Linear buckling load factors with a generous margin: see [Heat, thermal stress and buckling](topic:thermal-and-buckling) |
| Radiation between faces (view factors), contact resistance, temperature-dependent materials, inertia in thermal stress (thermal shock waves) | Radiation to the surroundings, steady or quasi-static thermal stress over time, constant properties: see [Heat, thermal stress and buckling](topic:thermal-and-buckling) |
| Automatic refinement for transient heat and studies with a thermal load; making the mesh coarser where the error is small; a target on a local quantity (the peak stress at one spot) | **Refine automatically** for static, buckling, natural-frequency and steady thermal studies, on the error over the whole part: see [Check stress and deflection](topic:simulation); otherwise lower the element size |
| Bearing loads, remote forces, moments, springs, prescribed displacements | Forces and pressures on faces, gravity; fixed and frictionless faces |
| Simulation of assemblies; a study that follows a different stiffness in each direction (printed layers, composites) or the stress-strain curve | One part, one isotropic material; a card of your own keeps both stiffness values and the study uses the one you pick: see [Your own materials](topic:own-materials) |
| Hexahedral meshes for natural-frequency, heat, buckling and nonlinear studies; a mixed hexahedron-and-tetrahedron mesh for parts the grid cannot handle; bricks that get smaller near holes or in thin walls, an estimated error and automatic refinement for hexahedra; hexahedra in the CalculiX export | Hexahedra solve static studies; the other study kinds, refinement and the CalculiX export use tetrahedra: see [Check stress and deflection](topic:simulation) |
| Several solver threads for tetrahedral studies, heat transfer and generative design; any threads on a page that is not cross-origin isolated | Voxel studies, buckling, stress over time and laminar flow use the threads where the page allows it: see [PartCraft settings](topic:settings) |
| Turbulent flow with design accuracy (the Spalart–Allmaras model is in as experimental: pipe friction 30 to 34 % high, backward-step reattachment 21 to 39 % short; planned: finer cells near the walls), heat in flow, unsteady (time-accurate) flow, free surfaces, non-Newtonian fluids, rotating parts | Laminar, steady, isothermal flow of a Newtonian fluid, or the experimental turbulent model for qualitative patterns: see [Simulate fluid flow](topic:flow-simulation); the panel warns when the Reynolds number is past laminar |
| Stress limits and manufacturing rules (overhangs, milling directions) in generative design; several materials in one shape | Stiffest shape for a volume; check the outcome in Simulation: see [Grow a shape from loads](topic:generative-design) |
| An outcome as an editable (smooth, parametric) solid | STL, faceted STEP or a part with the outcome as an imported faceted solid |
| Electric machine design: a rotor turning in a stator, torque against angle, saturating steel, magnets that lose strength past their knee, eddy currents and iron and copper losses; magnetic fields in 3-D or on curved meshes | Linear 2-D magnetostatics on a grid in the analysis library: coils, iron, permanent magnets on their recoil line, gaps, inductance and pull: see [Magnetic fields in 2-D](topic:magnetic-fields-2d) |
| Electrostatics in 3D, charge moving in time, coupling to stress | The flat or turned electrostatic study of a section: see [Electrostatic study of a section](topic:electrostatic-study); stress from electric force by hand, using the force it gives |

## Scripts

| Not built yet | Instead, today |
|---|---|
| Add-ons written in TypeScript; classes, enum and regular expressions in TypeScript scripts; curved (exact) faces from the script drawing calls; the type check's own messages in languages other than English | [Scripts in TypeScript](topic:craftscript-typescript): the script is checked before it runs; `extrude`, `revolve` and `cut` make triangle meshes |
| Hover help, breakpoints and stepping in the script editor | Find, fold and complete are in (see [Write and run scripts](topic:craftscript)); for the rest, your own editor: {{ui:Save}} and {{ui:Open}} in the Script group move scripts in and out; built-in functions are listed in [The CraftScript language](topic:craftscript-language) |
| Breakpoints and stepping through a script | `disp` and `fprintf` along the way; {{key:Mod+Enter}} runs a few selected lines at a time |
| Fields and plots a script shows drawn in the Design workspace; scripts changing the part's parameters | They show in the Script workspace; scripts read parameters with `param` (see [Write and run scripts](topic:craftscript)), change them on the {{ui:Parameters}} tab |
| Pictures and tables side by side with plots; editing a plot (zoom, axis limits) before saving it | Side by side shows the plots; save a plot as PNG, SVG or CSV and finish it elsewhere |
| numpy and other Python packages; Python offline; folding Python in the editor; Pascal Script | Python's standard library, CraftScript and Lua: see [Scripts in Python](topic:craftscript-python) |
| Passing Lua functions to built-in functions; calling a library function from Lua by a name built while the script runs | Write the library function's name in the script (`cs.static_tet(…)`), or call it from a CraftScript script |
| A converter from other script languages; a hull of shapes | Write the part again with the table in [Coming from other code CAD](topic:coming-from-code-cad) |

## The app

| Not built yet | Instead, today |
|---|---|
| Cloud saving and sharing | Not available yet. Save files to your computer. For versions of a part, use [Restore points](topic:restore-points), kept by name inside the file |
| PartCraft as an installed app on iPad and iPhone | Use PartCraft in the device's browser; on Android and on the desktop it also runs in CadCraft Studio (getcadcraft.com/download) |
| Context (right-click) list menus | Toolbar and right panel. A ring of commands at the pointer is built, off until you switch it on: [Marking menu](topic:marking-menu) |
| Working fully offline from a fresh start | Only when the app has been saved for offline use: see [Working offline](common:offline) |
| Settings profiles in the other apps, a profile for one part, profiles shared in a team | Settings profiles are in PartCraft only, one set per browser, carried in a file: see [Profiles](topic:settings#profiles) |

Report what you miss most through the site's support page: it shapes what comes next.

## Engineer (generators and fields)

| Not built yet | Instead, today |
|---|---|
| Headers, ports and fittings on the generated heat exchanger; temperature curves for material strength; tee losses in the manifold | The generators build the core and the tubes; add fittings in Design; use the material's room-temperature figures with a safety factor |
| Adding generators from the add-on directory with one click | {{ui:Open}} in the Engineer workspace adds a generator from a file |
| A field file finer than the generator's own voxel size; reading `.vdb` files in | Save a finer field from a script; `.vdb` is written, not read |
| Pressure-vessel code calculations | The textbook thin-wall and thick-wall formulas, with the safety factor you choose; not a code margin |
| Generators for the other apps | PartCraft only in this version |
| Exact curved faces after a {{ui:Deform}}; a deform of one face only | {{ui:Deform}} gives a faceted body from typed limits and amount, and its Flow along a curve kind lays a body along a curve: see [Deform](topic:deform). One face: {{ui:Scale face}}, see [Scale face](topic:scale-face) |
| Friction between touching parts, and parts that are pushed by other parts | A contact set stops a joint where parts touch; nothing slides along what it hit and nothing is pushed |

## Frames of slotted aluminium profile

| Not built yet | Instead, today |
|---|---|
| Gear and belt drives on a frame | Draw them as parts and place them in an assembly |
| A maker's catalogue and part numbers; the exact outline of a maker's profile | The nominal outline; write the part numbers in the order list yourself |
| Joint strength and a strength check of a slotted frame | Check a steel frame in Frame, or test the part in an assembly |
| Connectors on mitered joints, and on a member ending on the middle of another at an angle | Connectors are counted on square butt joints only |
| Panels as bodies of their own | A panel is part of the frame's solid; it is listed with its size |
| A keyway in a gear's bore, a set screw hole in a gear hub | A D or double-D bore drives on its flat ([A bore for a motor shaft](topic:gear-and-knurl#a-bore-for-a-motor-shaft)); cut a slot or a cross hole with a {{ui:Cut}} shape or a hole |
| A screw-on or bayonet cap on a box that is not round or on an open part, a child lock or a seal on those caps, a flat gasket groove, a screw-in lid for an opening that is not round, snap-on or sliding lids made from the opening of an open part, a rim seal on {{ui:Lid from opening}} | A screw-in lid for a round opening is built ([A lid that screws in](topic:box-and-lid#a-lid-that-screws-in)), and so are a [screw-on cap](topic:box-and-lid#a-cap-that-screws-on) and a [bayonet cap](topic:box-and-lid#a-cap-with-a-bayonet-lock) for a round box from typed sizes (in the lab); snap-on and sliding lids and an O-ring groove are built for a box from typed sizes ([Box and lid](topic:box-and-lid#a-seal-groove), in the lab); for a flat gasket groove use [Lip and groove](topic:lip-and-groove) |
| Cutting from more than two sides; turning, rotary and tilted-tool operations on the second side; two-sided relief carving in Router carving | [Cut a part from both sides](topic:manufacture#cut-a-part-from-both-sides) covers three-axis milling and drilling on two sides |
| Export on every save in the other apps, or from a server queue while the part is closed | Export on every save works in PartCraft while the part is open; a part reopened later writes again at its next Save |
| Bodies that stay open after a Heal, the gap check of surfaces, repairing crossing faces | [Check geometry](topic:check-geometry) lists and paints the faults of a solid; [Heal a body](topic:check-geometry#heal-a-body) removes loose pieces, turns pieces inside out, takes out slivers and closes openings, with a report; a mesh file is repaired as it opens |
| Makers' catalogues of ordering codes, and code fields that depend on each other in more than one step | Part from a code reads standard designations and the templates you write: [Part from a code](topic:part-from-a-code) |
| Sending a drawing on the view with a question in the Ask box; pins (a selection kept for the assistant) in the other apps | Draw on the picture of the view kept on a note ([Draw on the picture](topic:notes-on-the-part#draw-on-the-picture)), pin faces, edges and points in PartCraft and send a measurement: [Use PartCraft with AI assistants](topic:use-with-ai-assistants#pin-what-you-mean) |

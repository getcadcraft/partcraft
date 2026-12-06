---
title: What is not built yet
summary: Everything this PartCraft build does not do yet, from twisting sweeps to inch display, ordinate dimensions on drawings and contact forces between moving parts, with what to do instead today.
section: trouble
order: 20
keywords: missing, not yet, limits, limitations, roadmap, exact kernel, fillet, chamfer, shell, sweep, loft, step import, simulation, manufacture, twist sweep, loft end tangency, face fillet, equations, inches, drawing dimensions, sub-assemblies, cloud, tablet, phone
---

PartCraft is an early build. This page lists what it does not do yet, so you do not search for it, and what to do instead today. Nothing here has a date.

## Needs an exact kernel

This version builds every part with the mesh kernel (see [The mesh kernel](topic:solid-kernels)). Everything below needs an exact geometry kernel, which this version does not have yet. Parts saved with these features still open: the features stay in the history, marked as not built, and are kept when you save.

| Not built yet | Instead, today |
|---|---|
| {{ui:Fillet}} and {{ui:Chamfer}} on round edges; fillets whose radius changes along the edge; rounds blended smoothly where they meet (the mesh kernel miters them) | Fillet and Chamfer work on straight edges between flat faces; round other corners in the sketch before you extrude ({{ui:Fillet}} in a sketch, {{key:F}}) |
| {{ui:Shell}} opening curved faces; walls of different thicknesses | Open flat faces; add material with extrudes where a wall must be thicker |
| {{ui:Sweep}}, {{ui:Loft}}, {{ui:Draft}} on curved faces; tapered extrudes | Extrude or revolve, in steps where needed; extrude to a depth you measure |
| {{ui:Rib}} on the default kernel | Extrude the rib's profile, or switch Exact Solids on |
| A {{ui:Helix}} as the path of a {{ui:Sweep}}; a Coil built exact by Exact Solids (the engine's helical sweep is a fitted spline, 1.8 % light over six turns) | {{ui:Coil}} on the mesh kernel makes springs and helical grooves; a part with a coil is built by the mesh kernel as a whole |
| Surfaces: finishing a {{ui:Form}} into the part, {{ui:Patch}}, {{ui:Loft surface}}, {{ui:Gordon surface}}, {{ui:Stitch}}, {{ui:Thicken}}, {{ui:Offset surface}}, {{ui:Extend surface}}, {{ui:Trim surface}} | Not available |
| Several bodies on the default kernel: it keeps one solid. With the Exact Solids add-on on, {{ui:Combine}}, {{ui:Move body}}, {{ui:Scale body}}, {{ui:Split}}, {{ui:Remove body}} and New body are built ([Bodies](topic:bodies)); a Path pattern along lines, arcs and circles, and {{ui:Rib}} (one body) are built too; a Path pattern along a spline, a Split by several lines or a curve, and a Scale of a curved body by different factors are not built | On the default kernel, one solid; patterns and mirror copy features. Turn Exact Solids on for the rest |
| Sketches, planes, axes and points on faces that only an exact kernel can find (a face made by a fillet, a hole wall, a face of an imported solid) | Sketch on base planes, reference planes and the flat faces of extrudes and revolves |
| A generative design outcome opened as a part or added to it (it becomes an imported solid) | Download the outcome as STL or STEP |
| Editing an opened STEP file's curved faces as exact surfaces; exact STEP of spline, swept and revolved faces from a STEP file, spline sides, modeled threads, STL / OBJ / 3MF bodies and assemblies; STEP for other part modelers | {{ui:Open}} reads STEP as triangles and keeps the file's flat faces, cylinders, cones, spheres and tori for the export ([Open a STEP file](topic:import-step)); {{ui:Export}} › {{ui:STEP AP242 (exact solid)}} writes every analytic face exactly and keeps those as facets ([Export](topic:export-files#for-other-cad-programs-step)); the macro for another part modeler still writes |
| {{ui:Emboss}} on a sphere, a torus or a free-form face, one pattern across a chain of tangent faces (flat, cylinder, flat), a pattern wrapped past a full turn, and an emboss as an exact solid | Flat faces are projected and cylinders and cones are wrapped, as facets: see [Emboss and engrave](topic:emboss); for anything else put the letters on a flat face or a cylinder |
| True arcs in drawing views | Views and section views are drawn from the facets |
| Exact volumes, areas and distances | {{ui:Measure}} gives the faceted solid's numbers, a little low on round parts; a finer **Curves** setting brings them closer |

Some rows in the tables below suggest one of these features as the way round something else. Those suggestions apply once an exact kernel is back.

## Features

| Not built yet | Instead, today |
|---|---|
| Features from add-ons that read the part's whole solid, read more than one sketch, or have their numbers driven by equations | An add-on's feature reads its own settings, one sketch and the faces, edges and corners you pick for it: see [Features and their options](topic:features) |
| Face fillets, full-round fillets, fillets with radii set at points along an edge | Constant or linear variable {{ui:Fillet}}; several fillet features |
| Shells with different wall thicknesses | One {{ui:Shell}} thickness; add material with extrudes where a wall must be thicker |
| Draft on freeform (spline) faces | {{ui:Draft}} works on flat, cylindrical and conical faces |
| Twisting sweeps, thin-wall and surface sweeps; end tangency on the Loft feature; a loft with one guide rail; spline paths | {{ui:Sweep}} with a fixed orientation or an end scale; a loft with two or more guide rails: see [Sweep, loft and draft](topic:sweep-loft-draft) |
| A {{ui:Web}} from circles, ellipses, splines or conics; a Web or a Rib in a part of several bodies | A web from lines and arcs is built ([Bodies](topic:bodies)); draw the curve as lines and arcs |
| Ribs from arcs or splines; ribs grown square to the sketch (from a top view); draft on ribs; several ribs from one sketch | {{ui:Rib}} from one chain of lines in the rib's own plane: see [Ribs and gussets](topic:rib) |
| "Up to" a curved surface, "up to next" stopping at a curved face | Up to a flat face or a reference plane |
| Counterdrilled holes, inch and pipe threads, tapered threads, thread run-outs and chamfered thread starts | Counterbore with a small depth; ISO metric and trapezoidal threads, cosmetic or modeled: see [Threads on shafts and bores, drawn or modeled](topic:threads) |
| Thin-feature extrudes | Draw both walls of the profile |
| Skipping copies of a Path pattern | Single copies of Linear and Circular patterns can be skipped: see [Pattern and mirror features](topic:patterns-mirror). For a Path pattern use separate features; patterns along a curve: {{ui:Path pattern}} |
| {{ui:Cell grid}} with raised cells, on a curved wall such as a tube, or with random and Voronoi cells | Round, square, hexagon and slot cells cut through a flat outline: see [Cell grid](topic:cell-grid) |
| Copying patterns, mirrors, fillets, chamfers, shells and imported solids | Copy the sketch or feature they are built on, or pattern it |
| Exact (G1) tangency at a form's extraordinary points; merging a form's patches into larger faces | Raise the form's Level: the approximated patches get smaller; see [Freeform shapes with Form](topic:form-surfaces) |
| A form made of several separate closed pieces in one feature; bridges between forms | One closed piece per Form feature; join them with Join |
| Picking surface bodies in the view (except trim and patch points); surface fillets; untrim; G2 patches; Gordon surfaces tangent to curved neighbors (tangent to planes and flat faces is built) | Choose them by name in the feature's panel; thicken first, then fillet the solid |
| A body list in the history on the default kernel | With Exact Solids, the part panel lists the bodies: rename, hide, export one alone, and leave hidden ones out of STL, 3MF and STEP |
| A non-uniform scale of a curved body that keeps cylinders and cones analytic; non-uniform scaling of offset surfaces | {{ui:Scale body}} with Exact Solids keeps flat-faced bodies exact for any factors and every shape for equal factors; a curved body scaled by different factors falls back to the default kernel, which leaves the step out |
| Combining surface bodies; Minkowski sums | {{ui:Stitch}} or {{ui:Thicken}} first, then {{ui:Combine}} |
| Tolerance analysis: stack-ups that turn corners (2D and 3D vector loops), sensitivities worked out from the geometry, Monte Carlo with other distributions, size tolerances on sketch dimensions, bonus tolerance from material condition | {{ui:Stack-up}} in an assembly: one direction, worst case and RSS, tolerances typed, from the title block's general tolerance or from GD&T frames: see [Tolerance stack-ups](topic:tolerance-stackup) |
| Nesting: cutting order and lead-ins, cutting shared edges once, parts that must be kept together; remnants of rolls, stock shared between projects | {{ui:Nest flat parts on sheets…}} with spacing, margins, turns and grain: see [Nest flat parts on sheets](topic:nest-flat-parts); leftover plates are kept and used first: see [Keep and reuse offcuts](topic:nest-offcuts); plan the cut in your cutter's own software |
| Sheet metal: forming tools (louvres, dimples), lofted bends, hems on curved edges, flanges on a curved flange's leg, relief shapes other than rectangular, unfolding one bend in the 3D view; an exact flat for a flange on a curved edge or for a cut through a bend | Flanges, hems, jogs, miter and contour flanges, sketched bends, corner closures, converting a thin solid, bend tables and the flat pattern are built: see [Sheet metal](topic:sheet-metal) |
| Draft analysis on assemblies; finding the parting line; wall-thickness analysis | {{ui:Draft analysis}} on the part in Design: see [Check draft for molding and casting](topic:draft-analysis); open each part of an assembly to check it |

## Sketches

| Not built yet | Instead, today |
|---|---|
| Extending ellipses, splines and conics; sketch fillets between curves other than two lines | Draw the curve to where it should end, or trim it |
| Offset copies of ellipses, conics and splines that follow later changes; offsets of chains with sharp spline corners | Offset again after the change; round the corner first |
| Coradial and pierce relations; ordinate and arc-length dimensions | Concentric with Equal; dimension from one origin point |
| Exact solids from an ellipse, conic or spline profile in the Exact Solids add-on | The part is built on the mesh kernel, and the add-on says so |
| Projecting free-form edges (only straight and circular edges project) | Draw a spline over the edge |
| Linked patterns, projected-edge links and weighted curves in PartCraft's script text beyond the curves themselves (a script lists pattern copies as plain geometry, does not keep what a projected curve follows and does not write a sketch's text) | Keep the part file |
| Pasting into another program (the system clipboard) | Export DXF, STEP, STL or 3MF |
| Selecting geometry without a pointer | Needs a click or a tap |

## Parameters and units

| Not built yet | Instead, today |
|---|---|
| Configurations that change materials; a CSV design table that turns features off | Configurations set parameters and turn features on and off: see [Configurations and design tables](topic:design-tables); `partcraft variants` builds saved configurations by name, features turned off included: see [Make a variant pack from your configurations](topic:variant-pack) |
| Equations on the numbers of the newest features' own panels (plane, sweep, draft and similar) | Write them in a script or with `partcraft set` ([Scripts and the command line](topic:scripts-and-cli)) |
| A part shown in inches | Sizes show in millimeters; type `2in` in a number box or an expression and it becomes 50.8 |

## Files

| Not built yet | Instead, today |
|---|---|
| Editing an imported STEP solid's own features (it arrives without history) | Add or cut material with your own features |
| Reading colors and PMI from STEP. Product names and assembly placement are read only by {{ui:Open many STEP}}, flattened to one level of parts (the file's own sub-assemblies do not become PartCraft sub-assemblies) | Colors and PMI: not available. Names and placement: [Open many STEP files at once](topic:open-many-step-files) |
| BREP: the binary form; parabolas, hyperbolas and offset curves as edges when opening (drawn straight); a face with a single round loop that is not a cone's apex or a sphere's cap, and a piece of a torus, on export (no seam; the status line says so); with the Exact Solids add-on on, a solid whose edges are fitted curves or whose faces are not flat, cylindrical, conical, spherical or toroidal (the file is then written from the mesh kernel's model of the part, where such a face may become flat facets, and the status line says so) | [Open and save an OpenCASCADE BREP file](topic:brep-files); STEP carries the same solid |
| glTF, OBJ, IGES, Parasolid export; DWG of a 3D part (only the variant pack writes a DWG: the drawing sheet) | STL or 3MF for meshes; STEP for solids; DXF for 2D |
| Opening other programs' own files not named in [Open IGES, Inventor, Fusion, CATIA and other CAD files](topic:open-other-cad-files) (IGES, Fusion, Inventor, CATIA, NX, Creo, ACIS and the others there open as solid bodies without history; `.3dm` files open as one body: [Open a .3dm model as a solid body](topic:open-3dm-files); FreeCAD `.FCStd` files open as a part: [Open a FreeCAD file](topic:open-fcstd-files); `.sc` designs open from their saved solids: [Open a .sc design file](topic:open-sc-files); a DXF opens as a sketch: [Open a DXF drawing as a sketch](topic:open-dxf-sketch); `.sldprt` parts and `.sldasm` assemblies open as bodies made of triangles: [Open .sldprt and .sldasm files](topic:open-solidworks-files)) | Ask for STEP, or a closed STL, OBJ or 3MF mesh: [Open an STL, OBJ or 3MF](topic:open-meshes) |
| From a `.sldprt` or `.sldasm` file: an editable feature history, sketches, equations, mates, colors and materials; drawings (`.slddrw`); mirrored or scaled components; surface bodies that do not close; a few parts whose faces PartCraft cannot close into a solid | [Open .sldprt and .sldasm files](topic:open-solidworks-files) says what comes; ask for STEP |
| From a FreeCAD (`.FCStd`) file: a history for more than one body; histories with hole features, up-to-face pads, tapers, sweeps, lofts, multiple transforms, boolean features or rounds on curved edges; splines and conics in its sketches; formulas, spreadsheets, colors, linked copies, assemblies and drawings; shapes stored in the binary form | Those bodies come as their saved shapes: [Open a FreeCAD file](topic:open-fcstd-files) |
| From a `.sc` or `.solidcraft` design: an editable feature history, sketches, joints, drawings, colors of single faces; the finished shape of a design saved without its solids (PartCraft does not rebuild its feature list) | [Open a .sc design file](topic:open-sc-files) says what comes; save the design as a `.sc` package with its saved model, or ask for STEP |
| Assembly structure (a tree with part names) in exported STEP | Assembly STEP is one compound of the placed solids |
| Saving to a folder of your choice without the browser's download | Turn on "ask where to save" in the browser's download settings |

## Drawings

| Not built yet | Instead, today |
|---|---|
| Ordinate dimensions placed by clicking, arc-length dimensions, fit tables for fit codes, DWG dimension objects | Level, chain and baseline dimensions, or the sheet's {{ui:Dimension the holes}} setting: [Dimension a drawing](topic:drawing-dimensions) |
| Bringing revolve angles, pattern spacings and a two-way extrude's second depth from the part onto the sheet | Add the dimension by clicking |
| A drawing check that judges whether the part is fully dimensioned or a tolerance is right | {{ui:Check drawing}} lists lost, crossed, off-sheet and missing items only |
| A pictorial view in perspective; a cutting line with more than one bend or with steps; a broken-out area other than a circle | Sections (any number, straight or aligned), details, auxiliary, broken-out and break views are built: [Make a drawing](topic:drawing-pdf) |
| Italic or other fonts in sheet notes, solid or gradient fills, a drawing hatch that follows the part, copying dimensions, a welding symbol checked against ISO 2553 or AWS A2.4 | Notes, tables, hatching, pictures, welding and surface texture symbols and free lines are built: [Notes, tables, hatching, pictures and symbols](topic:drawing-notes) |
| Live section view: several planes or a section box at once, an outline round the cut, saving the section in the file | One plane at a time from {{ui:Views}} › {{ui:Section view}}; see [Look inside with a section view](topic:section-view) |
| On assembly drawings: dimensions, DWG or DXF export, a parts list of sub-assembly lines or split over sheets | Several views, balloons, the parts list and revisions are built: [Assembly drawings](topic:assembly-drawing) |
| Manuals: STEP files in Illustrate's {{ui:From another file…}}, a model handed straight from ModelCraft or BimCraft, interactive 3D inside a PDF | Open the STEP in Design and start the manual {{ui:From the open part}}; save the model as glTF (.glb); PNG pictures of the 3D view, or rendered ones from [the Render workspace](topic:render); the interactive 3D file: see [Start a manual in Illustrate](topic:illustrate) |
| Rendering: your own saved lighting sets or materials, a different finish on single faces or on single bodies of one part, filled section cuts in a rendered picture, a path-traced turntable, finishes shown in the 3D view itself, and keeping rendered pictures after the page is closed | One finish per part (in an assembly, per part); save pictures as PNG; see [Render a part or an assembly](topic:render) |

## Assemblies

| Not built yet | Instead, today |
|---|---|
| Skipping single copies of a component pattern, a pattern of a pattern, a pattern along a curve, patterns of parts inside a sub-assembly, and mates to a pattern copy | Break the pattern to get plain parts you can mate: see [Build an assembly with joints](topic:build-assembly) |
| A ball joint limited to a cone; joints on curved faces or between points; a cam or gear worked out from the parts' shapes (tooth or surface contact); contact that pushes, slides or bounces parts | Rigid, revolute, slider, cylindrical, planar, ball and pin-in-slot joints on flat faces, each with its own limits; gear, rack and pinion, screw and cam couplings from typed numbers; a motion study that stops where parts touch: see [Build an assembly](topic:build-assembly) and [Check an assembly for clashes and motion](topic:check-assembly) |
| Fastening a whole pattern of holes in one step; fastener stacks that resize when a part changes; spring and lock washers, inch washers, screws with other heads; hole clearance classes, torque or strength checks; snapping onto a shaft with no shoulder, or by two faces at once | {{ui:Fasten}} one hole at a time and fasten it again after a change; a part remembers one mate: see [Fasten a hole, and parts that snap into place](topic:fasten-and-snap) |
| Exploded steps that turn parts, and dragging parts that joints place | Straight explode steps; remove a joint to move a part by hand |
| A linked sub-assembly that updates by itself or from a path; editing a sub-assembly's joints types or faces in place; reading URDF, MJCF or SDF into an assembly | {{ui:Update from the file}} and pick the file again; {{ui:Save as its own file}} or {{ui:Dissolve}} to change its joints ([Build an assembly](topic:build-assembly)); PartCraft writes robot descriptions only ([Export a robot description](topic:export-robot)) |

## Manufacture

| Not built yet | Instead, today |
|---|---|
| 3D adaptive clearing and offset roughing in 3D; waterline, pencil, radial and spiral finishing; adaptive passes written as arcs | 3D roughing in straight rows and rest machining: see [3D roughing and rest machining](topic:rough-3d); Parallel and Scallop finishing: see [3D finishing](topic:finish-3d); 2.5-axis face, pocket, 2D adaptive, contour, drill and chamfer: see [Make toolpaths and G-code](topic:manufacture) |
| Swarf cutting, flow-line and multi-axis roughing paths, tilted work plane codes (G68.2), collision checks of the holder and the machine; a simulation of 5-axis and rotary cuts | A tilted tool for any operation, 5-axis finishing with a ball end mill and 4th-axis rotary finishing: see [4- and 5-axis machining](topic:multi-axis) |
| Boring and inside threads on a lathe, G71/G76 cycles, arcs in turning paths, live tools, a sub-spindle | Outside turning: face, rough, finish, groove, part off, thread, drill on center: see [Turning on a lathe](topic:turning) |
| Probing an angle or a corner, a tool setter, measuring a size against a tolerance | Probing a face, a side, a hole or a boss to set the work offset: see [Probing](topic:probing) |
| Holder and shank collision checks | Watch the flute-length warnings and check in your control's simulator |
| Tool-life and subprogram cycles in a post; loading other programs' post files | Write or change a post in PartCraft's own format: see [Post processors you can edit](topic:post-processors) |
| Inch G-code (G20) | Millimeters (G21) only |

## Simulation and generative design

| Not built yet | Instead, today |
|---|---|
| Nonlinear studies: yielding, large deflections, contact between parts, fatigue | Linear static and natural frequencies: see [Check stress and deflection](topic:simulation); keep the safety factor well above 1 |
| Nonlinear buckling (imperfections, post-buckling, snap-through) | Linear buckling load factors with a generous margin: see [Heat, thermal stress and buckling](topic:thermal-and-buckling) |
| Radiation between faces (view factors), contact resistance, temperature-dependent materials, inertia in thermal stress (thermal shock waves) | Radiation to the surroundings, steady or quasi-static thermal stress over time, constant properties: see [Heat, thermal stress and buckling](topic:thermal-and-buckling) |
| Automatic refinement for transient heat and studies with a thermal load; making the mesh coarser where the error is small; a target on a local quantity (the peak stress at one spot) | **Refine automatically** for static, buckling, natural-frequency and steady thermal studies, on the error over the whole part: see [Check stress and deflection](topic:simulation); otherwise lower the element size |
| Bearing and bolt loads, remote forces, moments, springs, prescribed displacements | Forces and pressures on faces, gravity; fixed and frictionless faces |
| Simulation of assemblies; materials that differ by direction (printed layers, composites) | One part, one isotropic material |
| Hexahedral meshes for natural-frequency, heat, buckling and nonlinear studies; a mixed hexahedron-and-tetrahedron mesh for parts the grid cannot handle; bricks that get smaller near holes or in thin walls, an estimated error and automatic refinement for hexahedra; hexahedra in the CalculiX export | Hexahedra solve static studies; the other study kinds, refinement and the CalculiX export use tetrahedra: see [Check stress and deflection](topic:simulation) |
| Several solver threads for tetrahedral studies, heat transfer and generative design; any threads on a page that is not cross-origin isolated | Voxel studies, buckling, stress over time and laminar flow use the threads where the page allows it: see [PartCraft settings](topic:settings) |
| Turbulent flow with design accuracy (the Spalart–Allmaras model is in as experimental: pipe friction 30 to 34 % high, backward-step reattachment 21 to 39 % short; planned: finer cells near the walls), heat in flow, unsteady (time-accurate) flow, free surfaces, non-Newtonian fluids, rotating parts | Laminar, steady, isothermal flow of a Newtonian fluid, or the experimental turbulent model for qualitative patterns: see [Simulate fluid flow](topic:flow-simulation); the panel warns when the Reynolds number is past laminar |
| Stress limits and manufacturing rules (overhangs, milling directions) in generative design; several materials in one shape | Stiffest shape for a volume; check the outcome in Simulation: see [Grow a shape from loads](topic:generative-design) |
| An outcome as an editable (smooth, parametric) solid | STL, faceted STEP or a part with the outcome as an imported faceted solid |
| Electric machine design: a rotor turning in a stator, torque against angle, saturating steel, magnets that lose strength past their knee, eddy currents and iron and copper losses; magnetic fields in 3-D or on curved meshes | Linear 2-D magnetostatics on a grid in the analysis library: coils, iron, permanent magnets on their recoil line, gaps, inductance and pull: see [Magnetic fields in 2-D](topic:magnetic-fields-2d) |

## Scripts

| Not built yet | Instead, today |
|---|---|
| Hover help, breakpoints and stepping in the script editor | Find, fold and complete are in (see [Write and run scripts](topic:craftscript)); for the rest, your own editor: {{ui:Save}} and {{ui:Open}} in the Script group move scripts in and out; built-in functions are listed in [The CraftScript language](topic:craftscript-language) |
| Breakpoints and stepping through a script | `disp` and `fprintf` along the way; {{key:Mod+Enter}} runs a few selected lines at a time |
| Fields and plots a script shows drawn in the Design workspace; scripts changing the part's parameters | They show in the Script workspace; scripts read parameters with `param` (see [Write and run scripts](topic:craftscript)), change them on the {{ui:Parameters}} tab |
| Pictures and tables side by side with plots; editing a plot (zoom, axis limits) before saving it | Side by side shows the plots; save a plot as PNG, SVG or CSV and finish it elsewhere |
| numpy and other Python packages; Python offline; folding Python in the editor; Pascal Script | Python's standard library, CraftScript and Lua: see [Scripts in Python](topic:craftscript-python) |
| Passing Lua functions to built-in functions; calling a library function from Lua by a name built while the script runs | Write the library function's name in the script (`cs.static_tet(…)`), or call it from a CraftScript script |

## The app

| Not built yet | Instead, today |
|---|---|
| Cloud saving, sharing and version history | Not available yet. Save files to your computer and keep versions by name |
| PartCraft as an installed app on iPad and iPhone | Use PartCraft in the device's browser; on Android and on the desktop it also runs in CadCraft Studio (getcadcraft.com/download) |
| Context (right-click) list menus | Toolbar and right panel. A ring of commands at the pointer is built, off until you switch it on: [Marking menu](topic:marking-menu) |
| Working fully offline from a fresh start | Only when the app has been saved for offline use: see [Working offline](common:offline) |

Report what you miss most through the site's support page: it shapes what comes next.

## Engineer (generators and fields)

| Not built yet | Instead, today |
|---|---|
| Headers, ports and fittings on the generated heat exchanger; temperature curves for material strength; tee losses in the manifold | The generators build the core and the tubes; add fittings in Design; use the material's room-temperature figures with a safety factor |
| Adding generators from the add-on directory with one click | {{ui:Open}} in the Engineer workspace adds a generator from a file |
| A field file finer than the generator's own voxel size; reading `.vdb` files in | Save a finer field from a script; `.vdb` is written, not read |
| Pressure-vessel code calculations | The textbook thin-wall and thick-wall formulas, with the safety factor you choose; not a code margin |
| Generators for the other apps | PartCraft only in this version |


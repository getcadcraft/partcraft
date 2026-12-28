---
title: Find your usual commands
summary: The common commands of a parametric part modeler (sketch, extrude, revolve, fillet, pattern, joint, drawing, simulation, toolpaths and more) and where each one is in PartCraft, with the topic that says how it works and what its limits are.
section: switching
order: 12
keywords: commands, map, where is, find, switching, equivalent, compare, migrate, familiar, timeline, history, sketch, extrude, revolve, sweep, loft, fillet, shell, pattern, mirror, joint, assembly, drawing, cam, simulation, parameters, configurations
---

If you come from a parametric part modeler such as Fusion, most of your commands have a place here, often under the same name. This page lists them and points to the topic that explains each one. A topic also says what that command cannot do in this version. [What is not built yet](topic:not-built-yet) lists the gaps in one place.

To bring your projects over first, see [Bring your projects over as STEP](topic:bring-projects-over-as-step). For habits that differ (changes apply at once with no OK to press, one profile per sketch, no list-style right-click menus; an optional ring menu is in [Marking menu](topic:marking-menu)), see [Coming from another parametric modeler](topic:coming-from).

## Sketching

| The command you know | In PartCraft |
|---|---|
| Create sketch on a plane or face | {{ui:Sketch}} on a plane or a flat face: [Draw your first sketch](topic:sketch-basics) |
| Line, rectangle, circle, arc, point, spline | {{ui:Line}}, {{ui:Rectangle}}, {{ui:Circle}}, {{ui:Arc}}, {{ui:Point}}, {{ui:Spline}} in the sketch toolbar: [Sketch tools](topic:sketch-tools) |
| Sketch fillet, trim | {{ui:Fillet}} and {{ui:Trim}} in a sketch |
| Construction lines, center lines | {{ui:Construction}} and {{ui:Centerline}} |
| Sketch dimension | {{ui:Dimension}}: [Fully define a sketch with relations and dimensions](topic:relations-dimensions) |
| Constraints: coincident, parallel, tangent, equal and more | The relation buttons in the right panel: [Sketch relations](topic:sketch-relations) |
| Insert a drawing from a DXF file | {{ui:Open DXF}}: [Open a DXF drawing as a sketch](topic:open-dxf-sketch) |
| Sketch from an image | {{ui:Sketch from a photo…}} |

## Making solids

| The command you know | In PartCraft |
|---|---|
| Extrude (new body, join, cut) | {{ui:Extrude}} and {{ui:Cut}}: [Extrude a boss and cut through it](topic:extrude-and-cut) |
| Revolve | {{ui:Revolve}} and {{ui:Revolved cut}}: [Revolve a turned part](topic:revolve) |
| Sweep, pipe, loft | {{ui:Sweep}}, {{ui:Pipe}}, {{ui:Loft}}: [Sweep, pipe, loft and draft](topic:sweep-loft-draft) |
| Rib | {{ui:Rib}}: [Ribs and gussets](topic:rib) |
| Hole, thread | {{ui:Hole}} at sketch points: [Drill holes and counterbores](topic:holes). Threads: [Threads on shafts and bores](topic:threads) |
| Fillet, chamfer, shell | {{ui:Fillet}}, {{ui:Chamfer}}, {{ui:Shell}}: [Round, bevel and hollow](topic:fillet-chamfer-shell) |
| Select every parallel edge | Pick one straight edge, then {{ui:Select parallel edges}} (ribbon: {{ui:View}} tab, {{ui:Clipboard}} panel's arrow; menus: Edit group, {{ui:More}}): [Selection filter](topic:selection-filter) |
| Draft | {{ui:Draft}}: [Sweep, loft and draft](topic:sweep-loft-draft) |
| Offset plane, axis, point | {{ui:Plane}}, {{ui:Axis}}, {{ui:Point}} under {{ui:More}}: [Reference planes, axes and points](topic:reference-geometry) |
| Rectangular pattern, circular pattern, mirror | {{ui:Linear}}, {{ui:Circular}}, {{ui:Mirror}}: [Pattern and mirror features](topic:patterns-mirror). Along a curve: {{ui:Path pattern}} |
| Combine, move, scale, split, remove a body | {{ui:Combine}}, {{ui:Move body}}, {{ui:Scale body}}, {{ui:Split}}, {{ui:Remove body}}: [Split, combine, move, scale and remove bodies](topic:bodies) |
| Sheet metal flanges, hems, bends and flat pattern | {{ui:Base flange}}, {{ui:Edge flange}}, {{ui:Contour flange}}, {{ui:Miter flange}}, {{ui:Hem}}, {{ui:Jog}}, {{ui:Sketched bend}}, {{ui:Corner closure}}, {{ui:Convert to sheet metal}}, {{ui:Lay flat}}: [Sheet metal](topic:sheet-metal) |
| Surface modeling, freeform sculpting | The Form workspace and the surface features: [Freeform shapes with Form, and surface features](topic:form-surfaces) |

## History and parameters

| The command you know | In PartCraft |
|---|---|
| The timeline, edit a feature, roll back | The history on the left, the rollback bar, {{ui:Suppress}}: [Change a part through its history](topic:edit-history) and [Roll back and forward](topic:rollback) |
| User parameters and equations | {{ui:Parameters}}, linked with `=`: [Drive a part with parameters](topic:parameters) |
| Configurations, a design table | Configurations and design tables: [Configurations and design tables](topic:design-tables) |
| Open a STEP, IGES or other file | STEP opens as a solid body: [Open a STEP file and build on it](topic:import-step). Many at once: [Open many STEP files at once](topic:open-many-step-files). Meshes: [Open an STL, OBJ or 3MF](topic:open-meshes) |
| Insert a standard part | {{ui:Standard part}}: [Open a standard part](topic:standard-parts) |

## Assemblies

| The command you know | In PartCraft |
|---|---|
| New component, insert component | {{ui:Add copy}} and {{ui:Insert}} in an assembly: [Build an assembly with joints](topic:build-assembly) |
| Joint: rigid, revolute, slider, cylindrical, planar, ball, pin-slot | {{ui:Joint}} with the same seven types, picked on flat faces |
| Edit a component in place | {{ui:Edit part}}, then {{ui:Back}} |
| Insert a sub-assembly, flexible or linked component | {{ui:Sub-assembly}} in an assembly: [Build an assembly with joints](topic:build-assembly) |
| Gear, rack and pinion, screw and cam mates | {{ui:Couple}} in an assembly: [Build an assembly with joints](topic:build-assembly) |
| Hole-based fastener insert: bolt, washers and nut in one step | {{ui:Fasten}} in an assembly: [Fasten a hole, and parts that snap into place](topic:fasten-and-snap) |
| Mate references, parts that mate by themselves when dropped | {{ui:Remember this on}} a joint's part, and the standard parts: [Fasten a hole, and parts that snap into place](topic:fasten-and-snap) |
| Weldment corner treatments: miter, butt, cope | **Corners** on a {{ui:Structural member}}: [Frames from steel sections](topic:structural-members) |
| Export a robot description (URDF, MJCF, SDF) | {{ui:Export}} › {{ui:Robot description (URDF, MJCF, SDF)}}: [Export an assembly as a robot description](topic:export-robot) |
| Interference | {{ui:Clash}}: [Check an assembly for clashes and motion](topic:check-assembly) |
| Clearance check, minimum gap between parts | **Assembly › Clearance** in an assembly (in the lab): [Check clearance](topic:check-assembly#check-clearance-what-comes-closer-than-a-gap) |
| Tool access check, wrench clearance | {{ui:Socket reach}} in an assembly: [Can a socket reach it?](topic:check-assembly#can-a-socket-reach-it) |
| Motion study | {{ui:Motion}} and the joint's value sliders: [Check an assembly for clashes and motion](topic:check-assembly) |
| Exploded view, bill of materials | Exploded views and the parts list: [Parts list, exploded views and moving parts](topic:assembly-bom-explode) |
| Tolerance stack-up | {{ui:Stack-up}} in an assembly |
| Measure, mass properties | {{ui:Measure}}: [Measure distances, angles and mass](topic:measure) |

## Drawings, studies and toolpaths

| The command you know | In PartCraft |
|---|---|
| Drawing from a part | {{ui:Drawing}}: [Make a drawing with views, a section and GD&T](topic:drawing-pdf) |
| Notes, leaders, tables, hatch, images, weld symbols on a drawing | The drawing's {{ui:Annotate}} menu: [Notes, tables, hatching, pictures and symbols](topic:drawing-notes) |
| Assembly drawing, balloons, parts list, revision table | {{ui:Drawing sheet}} in an assembly: [Assembly drawings, balloons, parts list and revisions](topic:assembly-drawing) |
| Export as STEP, STL, 3MF, FBX, DXF | {{ui:Export}}: [Export for printing, STEP and DXF](topic:export-files) |
| Render a picture, materials and appearances, lighting, turntable | The Render workspace: [Render a part or an assembly](topic:render) |
| Manuals, animation | The Illustrate workspace: [Start a manual in Illustrate](topic:illustrate) |
| Simulation: stress, frequencies, thermal | The Simulation workspace: [Check stress and deflection](topic:simulation) |
| Generative design | The Generative workspace: [Grow a shape from loads](topic:generative-design) |
| Manufacture: toolpaths, G-code, post processors | The Manufacture workspace: [Make toolpaths and G-code](topic:manufacture), [Post processors you can edit](topic:post-processors) |
| Scripts and the API | The Script workspace: [Write and run scripts](topic:craftscript), and [Scripts and the command line](topic:scripts-and-cli) |

Not every command has a twin. Where one is missing, [What is not built yet](topic:not-built-yet) says what to do instead today.

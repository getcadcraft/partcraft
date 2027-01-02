---
title: The part file format
summary: What is inside a .partcraft.json file and a .partcraft-asm.json file, version by version, with a JSON Schema that the command line saves and checks a file against.
section: reference
order: 41
keywords: file format, partcraft.json, partcraft-asm.json, JSON, JSON Schema, specification, file version, version number, open format, parse, read a part file, write a part file, schema check, data
---

This topic is for someone who wants to read or write PartCraft files with their own program, check a file, or keep files under version control. It describes what PartCraft writes. It makes no promise that other programs read these files.

A part is one UTF-8 JSON file, `<name>.partcraft.json`; an assembly is one `<name>.partcraft-asm.json`. Lengths are millimeters and angles are degrees, whatever units the screen shows. Numbers are 64-bit floating point. See also [File formats](topic:file-formats) and [Scripts and the command line](topic:scripts-and-cli).

## The schema and the check (command line)

- `partcraft schema --out-dir <dir>` saves `partcraft-part.schema.json` and `partcraft-assembly.schema.json` (JSON Schema, draft 2020-12).
- `partcraft schema` prints the part schema.
- `partcraft schema --check <file>` says whether a part or assembly file follows the format, and if not, names up to 20 places such as `/features/3/d`. It exits 0 or 1; `--json` gives the same as data.

The schema is made from the program's own tables, so it follows the version that made it. A schema checks the shape of a file, not whether the part builds: a reference to a face that no longer exists passes the check and is reported when the part is opened.

PartCraft ignores a key it does not know, so the schema allows extra keys. It drops them on the next save.

## Top-level keys

`format`, `version` and `features` must be there. The rest may be left out.

| Key | What it holds |
|---|---|
| `format` | Always `partcraft`. |
| `version` | The file version: the lowest one that holds what the file uses (table below). |
| `features` | The history: the steps, in order. |
| `name` | The part's name. |
| `created`, `description` | When the part was made and what it is, in your words. |
| `units` | Always `mm`. |
| `resolution` | How finely curves are cut into facets (8 to 512). |
| `seq`, `formatVersion` | Numbering of new step ids. |
| `rollback` | How many steps are built; `null` for all. |
| `params`, `paramGroups`, `paramGroupPrefix`, `paramForm`, `paramSweep`, `picParams` | Parameters and equations, how they are grouped and asked for. |
| `configs`, `rules` | Configurations and the rules that pick them. |
| `material`, `bodyInfo`, `props` | The part's material, what each body is called and made of, and your own properties. |
| `faceColors`, `featureColors`, `fileColours`, `filaments`, `decals`, `refpics`, `refpicData` | Colors, filament numbers, pictures on faces and reference pictures. |
| `mate`, `stdPart`, `connectors`, `mirrored`, `designKind` | How the part goes into an assembly. |
| `kernel`, `meshOk` | Which solid kernel builds it. |
| `sketchBlocks`, `folders`, `components`, `codeNotes`, `codePart`, `codeTemplates`, `layoutLinks`, `expects` | Sketch blocks, history folders, script components and comments, ordering codes, links to other files and checks on the result. |
| `studies`, `simKept` | Simulation, Manufacture and other studies, and kept results. |
| `drawing`, `drawingSet`, `annotations`, `notes`, `pmi`, `weldStandard` | Drawings, flags, numbered notes and callouts. |
| `measureUnits`, `sizeUnits`, `ownUnit`, `sketchGrid` | Units you chose to read and type in. |
| `wallRule`, `symmetryCheck`, `sheetCheck`, `makeRules`, `checks`, `checksAuto` | Check settings and recorded checks. |
| `print`, `printChoice`, `printClearance`, `printFindings`, `printObjects`, `print3mfKept`, `nozzle`, `supportMarks`, `supportOnlyMarked`, `stock`, `laser` | Printing and cutting choices. |
| `addonData`, `addonBodies` | What add-ons keep in the file. `addonData` is any object: its shape belongs to the add-on. |
| `attachments`, `fontFiles` | Files kept with the part, and font files a sketch text uses. An attachment is any object with its file. |
| `imported`, `openReport`, `bimLink` | What is known about a file the part was opened from, or a building element it is linked to. |
| `savedViews`, `homeView`, `selSets`, `combView`, `viewCubeBody`, `webPage`, `pptx` | Saved views and selections, and the last choices of some windows. |
| `exportOnSave`, `exportRecord`, `exportDesigns`, `keepExportDesigns`, `exportSavedView`, `exportVisibleOnly` | Export settings and what was exported. |
| `deleted`, `askPins`, `assistSteps`, `pointBlobs`, `talk`, `threadSizes`, `ownForms` | Deleted items, what an assistant was told, and your own thread sizes and formed shapes. |

## What a reader may skip

These keys are not part of the design: window state and records. A reader that only wants the design can ignore them: `format`, `version`, `formatVersion`, `seq`, `attachments`, `openReport`, `exportRecord`, `exportSavedView`, `exportVisibleOnly`, `exportOnSave`, `combView`, `homeView`, `savedViews`, `deleted`, `printFindings`, `webPage`, `paramForm`, `paramSweep`, `simKept`, `askPins`, `checks`, `checksAuto`.

## Steps

Each entry of `features` has `id` (`f` and a number, unique in the file), `type` and `name`, and may have `suppressed`, `buildWhen`, `codeNote`. A step may only refer to steps before it. The table lists, for each type, the fields a new step starts with and their values. **none** means not set yet: a saved step that needs it holds a value there. Lengths are in mm and angles in degrees. A step gets more fields when you turn on more options; a field left out means the option is off.

| type | Step | Fields and defaults |
|---|---|---|
| `sketch` | Sketch: a flat drawing on a plane; see Sketches below | `plane` `{"kind":"base","name":"front"}`; `sketch` `{"seq":1,"entities":[],"constraints":[]}` |
| `sketch3d` | 3D sketch: points, lines and curves in space | `sketch3d` `{"points":[],"lines":[],"constraints":[]}` |
| `extrude` | Extrude: pushes a sketch profile into a solid or a cut | `sketch` none; `op` `"add"`; `end` `"blind"`; `depth` `10` mm; `reverse` `false` |
| `revolve` | Revolve: turns a sketch profile about an axis | `sketch` none; `op` `"add"`; `axis` none; `angle` `360`° |
| `hole` | Hole: holes at the points and circle centres of a sketch | `sketch` none; `kind` `"simple"`; `d` `6` mm; `depth` `10` mm; `through` `true`; `cboreD` `11` mm; `cboreDepth` `6` mm; `reverse` `false` |
| `lpattern` | Linear pattern: copies of steps along a direction | `seeds` `[]`; `dir` `{"kind":"world","axis":"x"}`; `count` `3`; `spacing` `20` mm; `reverse` `false` |
| `cpattern` | Circular pattern: copies of steps around an axis | `seeds` `[]`; `axis` `{"kind":"world","axis":"y"}`; `count` `6`; `angle` `360`°; `reverse` `false` |
| `pointpattern` | Point pattern: copies at the points of a sketch | `seeds` `[]`; `sketch` none; `centers` `false` |
| `mirror` | Mirror: mirrored copies of steps, faces or the body | `seeds` `[]`; `plane` `{"kind":"base","name":"right"}` |
| `fillet` | Fillet: rounds edges | `edges` `[]`; `r` `2` mm; `run` `true`; `room` `true` |
| `chamfer` | Chamfer: bevels edges | `edges` `[]`; `d` `1` mm; `run` `true`; `room` `true` |
| `shell` | Shell: hollows a body, opening the picked faces | `faces` `[]`; `t` `2` mm; `outward` `false` |
| `import` | Imported solid: a body read from another file (STEP text or a mesh) | `file` `""`; `step` `""`; `up` `"z"` |
| `addonfeature` | Add-on feature: a step an add-on registered | `addon` `""`; `kind` `""`; `v` `1`; `label` `""`; `addonName` `""`; `by` `"0"`; `inputs` `{}` |
| `reblend` | Replace a round: replaces a round | `faces` `[]`; `kind` `""`; `size` `0` mm |
| `braille` | Braille: braille dots on a face | `plane` `{"kind":"base","name":"top"}`; `at` `[0,0]` mm; `angle` `0`°; `text` `"abc"`; `dotDia` `1.5` mm; `dotHeight` `0.5` mm; `dotSpacing` `2.5` mm; `cellSpacing` `6` mm; `lineSpacing` `10` mm; `plate` `false`; `margin` `3` mm; `plateHeight` `0.6` mm |
| `outlines` | Solid from outlines: a solid from outlines drawn on two or three planes | `sketches` `[]`; `op` `"add"` |
| `plane` | Plane: a reference plane | `mode` `"offset"`; `planes` `[{"kind":"base","name":"top"}]`; `d` `20` mm; `angle` `30`°; `axis` none; `points` `[]`; `face` none; `edge` none; `flip` `false` |
| `axis` | Axis: a reference axis | `mode` `"planes"`; `planes` a list; `points` `[]`; `face` none; `edge` none |
| `point` | Point: a reference point | `mode` `"xyz"`; `points` `[]`; `edge` none; `p` `[0,0,0]` mm |
| `sweep` | Sweep: a profile carried along a path | `sketch` none; `path` `[]`; `op` `"add"`; `orient` `"corrected"`; `binormal` none; `guide` none; `scale` `1` |
| `pipe` | Pipe: a round tube along a path | `path` `[]`; `op` `"add"`; `d` `10` mm; `wall` `0` mm; `bend` `0` mm; `capped` `false` |
| `loft` | Loft: a solid through several sections | `sections` `[]`; `op` `"add"`; `ruled` `false` |
| `draft` | Draft: tilts faces for moulding | `faces` `[]`; `neutral` `{"kind":"base","name":"top"}`; `pull` none; `angle` `3`° |
| `toolgroove` | Tool groove: the groove a tool leaves along a path | `tool` `{"kind":"flat","d":10}`; `path` `[]`; `depth` `0` mm; `shank` none; `op` `"cut"` |
| `form` | Form: a smooth freeform body from a control cage | `cage` an object; `op` `"new"`; `level` none |
| `formfill` | Form fill: a smooth sheet filled from a cage | `cage` an object; `hold` `[]`; `sides` `4`; `mode` `"replace"`; `want` none; `level` none |
| `patch` | Patch: a sheet that closes a loop of edges | `edges` `[]`; `sheet` none; `at` none; `cont` `"G0"` |
| `surfloft` | Loft surface: a sheet through sketches | `sketches` `[]` |
| `stitch` | Stitch: joins sheets | `sheets` `[]`; `op` `"new"`; `tol` `0.01` mm |
| `thicken` | Thicken: gives a sheet a thickness | `sheet` none; `t` `2` mm; `side` `"out"`; `op` `"new"` |
| `offsetsurf` | Offset surface: a sheet at a distance from another | `sheet` none; `d` `5` mm |
| `extendsurf` | Extend surface: extends a sheet past its edges | `sheet` none; `d` `10` mm; `sides` `["umin","umax","vmin","vmax"]` |
| `trimsurf` | Trim surface: trims a sheet with another | `sheet` none; `tool` none; `at` none; `keep` `"near"` |
| `gordon` | Gordon surface: a sheet through a net of curves | `profiles` `[]`; `guides` `[]`; `tol` `0.01` mm; `solid` `false`; `op` `"new"` |
| `combine` | Combine: joins, cuts or intersects bodies | `op` `"join"`; `target` none; `tools` `[]`; `keep` `false` |
| `movebody` | Move body: moves or copies bodies | `bodies` `[]`; `mode` `"translate"`; `dx` `0` mm; `dy` `0` mm; `dz` `0` mm; `from` none; `to` none; `axis` `{"kind":"world","axis":"y"}`; `edge` none; `face` none; `angle` `90`°; `planes` `[]`; `flip` `false`; `copy` `false` |
| `scalebody` | Scale body: scales bodies | `bodies` `[]`; `uniform` `true`; `s` `2`; `sx` `1`; `sy` `1`; `sz` `1`; `point` none |
| `pathpattern` | Path pattern: copies along a path | `seeds` `[]`; `bodies` `[]`; `path` `[]`; `count` `4`; `spacing` `"equal"`; `d` `20` mm; `orient` `"path"`; `reverse` `false` |
| `split` | Split: cuts a body in two | `body` none; `tool` `{"kind":"base","name":"front"}`; `keep` `"both"`; `offset` `0` mm |
| `separate` | Separate bodies: makes the pieces of a body bodies of their own | `bodies` `[]` |
| `removebody` | Remove body: removes bodies | `bodies` `[]` |
| `offsetbody` | Offset body: grows or shrinks bodies | `bodies` `[]`; `d` `0.5` mm |
| `envelope` | Bounding body: a box or cylinder around bodies | `bodies` `[]`; `shape` `"box"`; `axis` `"z"`; `margin` `2` mm; `sides` none |
| `cells` | Cells: the cells that planes cut a body into | `body` none; `planes` `[]` |
| `web` | Web: thin walls from the lines of a sketch | `sketch` none; `t` `3` mm; `side` `"mid"`; `join` `true` |
| `panels` | Panels from a body: flat panels from a body | `body` none; `t` `18` mm; `keepInside` `false`; `steps` `[]` |
| `weld` | Weld: weld beads between bodies | `bodies` `[]`; `off` `[]`; `leg` `4` mm; `width` `6` mm; `height` `2` mm; `tacks` `false`; `tackLength` `10` mm; `pitch` `40` mm; `gap` `0.5` mm |
| `slidepocket` | Slide-in pocket: a pocket a part slides into | `target` none; `tools` `[]`; `dir` `{"kind":"world","axis":"z"}`; `flip` `false`; `gap` `0.2` mm; `back` `"flat"` |
| `boundaryfill` | Boundary fill: the solid enclosed by bodies, planes and surfaces | `bodies` `[]`; `planes` `[]`; `surfaces` `[]`; `keep` `[]` |
| `sheetbase` | Base flange: the first sheet of a sheet metal part | `t` `2` mm; `r` `2` mm; `k` `0.44`; `depth` `50` mm; `reverse` `false` |
| `sheetloft` | Lofted sheet: sheet metal between two profiles | `a` none; `b` none; `tol` `0.5` mm; `output` `"bends"`; `reverse` `false`; `flipB` `false`; `t` `1` mm; `r` `1` mm; `k` `0.44`; `reliefWidth` `2` mm |
| `sheetflange` | Edge flange: a flange on an edge | `edge` none; `angle` `90`°; `length` `20` mm; `flip` `false`; `offsets` `[0,0]`; `relief` `"rect"`; `reliefWidth` `2` mm |
| `sheetcontour` | Contour flange: a flange with a sketched section | `edge` none; `sketch` none; `flip` `false`; `offsets` `[0,0]` |
| `sheetroll` | Contour roll: a section rolled about an axis | `sketch` none; `axis` none; `edge` none; `angle` `90`°; `reverse` `false`; `flip` `false`; `gap` `1` mm; `radius` `20` mm; `offsets` `[0,0]`; `relief` `"rect"`; `reliefWidth` `2` mm; `unroll` `"middle"`; `unrollR` `50` mm; `unrollL` `100` mm |
| `sheetmiter` | Miter flange: mitred flanges on several edges | `edges` `[]`; `angle` `90`°; `length` `20` mm; `flip` `false`; `gap` `0.5` mm |
| `sheethem` | Hem: a folded-back edge | `edge` none; `hem` `"closed"`; `length` `10` mm; `gap` `1` mm; `r` `1` mm; `angle` `210`°; `flip` `false`; `offsets` `[0,0]` |
| `sheetjog` | Jog: two bends that step a sheet | `sketch` none; `offset` `10` mm; `angle` `90`°; `r` none; `flip` `false`; `swap` `false` |
| `sheetbend` | Sketched bend: a bend along a sketched line | `sketch` none; `angle` `90`°; `r` none; `flip` `false`; `swap` `false` |
| `sheetcorner` | Corner closure: closes a corner between flanges | `flanges` `[]`; `corner` `"overlap"`; `gap` `0.2` mm |
| `sheetseam` | Corner seam: a seam at a corner | `edges` `[]`; `seam` `"half"`; `gap` `0.2` mm; `relief` `"none"`; `size` `4` mm |
| `sheetjoin` | Join by bend: joins two walls by a bend | `edges` `[]`; `r` none |
| `sheetrip` | Rip: slits a wall | `edge` none; `sketch` none; `gap` none |
| `sheetform` | Formed shape: a pressed shape | `sketch` none; `face` none; `shape` `"dimple"`; `diameter` `8` mm; `depth` `1.5` mm; `top` `4` mm; `length` `20` mm; `width` `4` mm; `height` `3` mm; `angle` `0`°; `flip` `false` |
| `sheetgusset` | Bend gusset: a stiffener across a bend | `bend` none; `style` `"flat"`; `width` `6` mm; `reach` `8` mm; `count` `1`; `from` `10` mm; `spacing` `"even"`; `flip` `false` |
| `sheetconvert` | Converted sheet: reads a solid as sheet metal | `face` none; `r` `2` mm; `k` `0.44` |
| `sheetflatcut` | Cut on the flat: a cut drawn on the flat pattern | `sketch` none; `piece` none |
| `sheetprojcut` | Projected cut: a cut projected through the folded part | `sketch` none; `through` `"all"`; `flip` `false`; `tol` `0.005` mm |
| `rib` | Rib: a rib from an open sketch | `sketch` none; `t` `3` mm; `side` `"mid"`; `flip` `false` |
| `thread` | Thread: a thread on a hole or a boss | `faces` `[]`; `form` `"iso"`; `size` `"auto"`; `length` none; `flip` `false`; `modelled` `false`; `clearance` `0.1` mm; `hand` `"right"`; `followClearance` `true` |
| `helix` | Helix: a helix curve | `axis` `{"kind":"world","axis":"z"}`; `start` none; `radius` `10` mm; `pitch` `4` mm; `by` `"turns"`; `turns` `6`; `height` `24` mm; `angle` `0`°; `hand` `"right"`; `taper` `0`° |
| `coil` | Coil: a section swept along a helix | `helix` none; `axis` `{"kind":"world","axis":"z"}`; `start` none; `radius` `10` mm; `pitch` `4` mm; `by` `"turns"`; `turns` `6`; `height` `24` mm; `angle` `0`°; `hand` `"right"`; `taper` `0`°; `profile` `"circle"`; `wire` `2` mm; `sketch` none; `op` `"add"` |
| `defeature` | Defeature: removes holes, bosses and rounds | `faces` `[]`; `find` `true`; `limit` `5` mm; `holes` `true`; `bosses` `true`; `fillets` `true`; `chamfers` `true` |
| `plainthread` | Make plain: makes a modelled thread a plain cylinder | `side` `"outside"`; `o` `[0,0,0]`; `d` `[0,1,0]`; `len` `1` mm; `r` `1` mm; `k` `0`; `core` `0.5` mm; `reach` `1.1` mm |
| `heal` | Heal: repairs a body | `body` `"_"`; `loose` `0.001` mm; `sliver` `0.01` mm; `flip` `true`; `close` `true`; `join` none |
| `cornerrelief` | Corner relief: reliefs in inside corners | `faces` `[]`; `from` none; `dia` `6` mm; `style` `"dogbone"`; `side` `"long"`; `clearance` `0` mm |
| `shape` | Shape: a ready shape (box, cylinder and so on) | `kind` `"box"`; `plane` `{"kind":"base","name":"top"}`; `at` `[0,0]` mm; `angle` `0`°; `op` `"add"`; `reverse` `false`; `centred` `true`; `length` `40` mm; `width` `30` mm; `height` `20` mm |
| `dome` | Dome: a dome on a flat face | `faces` `[]`; `height` `3` mm; `shape` `"round"`; `crown` `0.5` |
| `scaleface` | Scale face: scales a face | `faces` `[]`; `mode` `"uniform"`; `factor` `0.5`; `factor2` `1`; `dir` `"x"` |
| `moveface` | Move face: moves faces | `faces` `[]`; `dir` `"normal"`; `distance` `5` mm |
| `splitface` | Split face: splits faces | `faces` `[]`; `tool` `{"kind":"base","name":"right"}` |
| `offsetface` | Offset face: offsets faces | `faces` `[]`; `distance` `5` mm |
| `mergefaces` | Merge faces: merges faces | `faces` `[]`; `all` `false` |
| `resizehole` | Resize hole or boss: resizes or moves a hole or boss | `faces` `[]`; `diameter` `0` mm; `moveU` `0` mm; `moveV` `0` mm |
| `deform` | Deform: twists, bends, tapers or stretches | `kind` `"twist"`; `dir` `{"kind":"world","axis":"z"}`; `lo` `0` mm; `hi` `50` mm; `amount` `90`° (twist); `symmetric` `false`; `turn` `0`°; `fineness` `0`; `curve` `[]`; `fit` `"keep"` |
| `boxlid` | Box and lid: a box with its lid | `mode` `"sizes"`; `plane` `{"kind":"base","name":"top"}`; `at` `[0,0]` mm; `angle` `0`°; `length` `80` mm; `width` `50` mm; `height` `30` mm; `wall` `2` mm; `floor` `2` mm; `radius` `4` mm; `faces` `[]`; `style` `"plug"`; `thick` `2` mm; `depth` `4` mm; `clearance` `0.2` mm; `gap` `10` mm; `posts` `0`; `postD` `7` mm; `postScrew` `"M3"`; `postHole` `"tap"`; `postHoleD` `2.5` mm; `postDepth` `10` mm; `lidHole` `"plain"`; `mounts` `[]`; `mountH` `5` mm; `mountD` `6` mm; `mountHole` `"tap"`; `mountHoleD` `2.5` mm; `mountDepth` `4` mm |
| `lipgroove` | Lip and groove: a lip and groove between two parts | `faces` `[]`; `mode` `"lip"`; `side` `"inner"`; `width` `1.2` mm; `height` `1.5` mm; `gap` `0.2` mm; `taper` `0`°; `chamfer` `0` mm |
| `tabslot` | Tab and slot: tabs and slots between two parts | `faces` `[]`; `layout` `"count"`; `count` `3`; `spacing` `30` mm; `length` `0` mm; `margin` `5` mm; `gap` `0.1` mm; `relief` `0` mm |
| `cutter` | Cutter: a cookie-style cutter from an outline | `sketch` none; `height` `15` mm; `wall` `1.2` mm; `edge` `0.4` mm; `edgeHeight` `2` mm; `rim` `4` mm; `rimThick` `1.5` mm; `side` `"outside"`; `bridges` `{"count":1,"width":3,"at":[]}` |
| `hardware` | Printed hardware: ready printed hardware | `pipe` `22` mm; `play` `0.3` mm; `pieces` `1`; `foot` `false`; `footScrew` `"M4"`; `gripLen` `60` mm; `bar` `8` mm; `mount` `"face"`; `notch` `8` mm; `cable` `5` mm; `count` `1`; `mouth` `0.7` mm; `baseStyle` `"screw"`; `baseT` `2` mm; `magnetD` `6` mm; `magnetH` `3` mm; `wellD` `0` mm; `wellH` `0.6` mm; `cover` `0` mm; `cell` `8` mm; `cellWall` `1.2` mm; `rim` `3` mm; `skin` `0` mm; `cellTurn` `0`°; `fitting` `"straight"`; `lid` `true`; `run` `600` mm; `bed` `250` mm; `pieceLen` `0` mm; `tongue` `6` mm; `links` `12`; `bottom` `2` mm; `draft` `0`°; `sink` `1` mm; `facing` `"face"`; `facePlane` `"top"`; `faceAxis` `"z"`; `wallAt` none; `wallDir` none; `kind` `"standoff"`; `plane` `{"kind":"base","name":"top"}`; `at` `[0,0]` mm; `angle` `0`°; `op` `"add"`; `reverse` `false`; `gap` `10` mm; `wall` `1.2` mm; `shape` `"hex"`; `size` `8` mm; `height` `12` mm; `holeMode` `"tap"`; `screw` `"M3"`; `hole` `3`; `depth` `0` mm; `stud` `0`; `studH` `4` mm; `flange` `0`; `flangeT` `2` mm; `fillet` `0`; `length` `20` mm; `width` `6` mm; `thick` `2` mm; `tip` `2`°; `hook` `1.5`; `lead` `30`; `ret` `90`; `base` `4` mm; `clearance` `0.2` mm; `allow` `0`; `catch` `false`; `knuckles` `5`; `knuckle` `7`; `pin` `3`; `mode` `"inplace"`; `holes` `0`; `snap` `15`; `strip` `0.6`; `stripW` `3`; `relief` `"v"`; `fold` `180`; `nozzle` `0.4` mm; `layer` `0.1`; `overhang` `45`°; `grip` `"round"`; `flutes` `12`; `fluteD` `1`; `lobes` `6`; `edge` `"none"`; `edgeS` `1`; `skirt` `0`; `skirtH` `2`; `pointW` `1.5`; `pointH` `1`; `shaft` `"round"`; `bore` `6` mm; `flat` `4.5` mm; `boreDepth` `8`; `setScrew` `"none"`; `setH` `4`; `setD` `3`; `legA` `40`; `legB` `40`; `corner` `90`; `holesA` `2`; `holesB` `2`; `rows` `1`; `holeShape` `"plain"`; `slot` `8`; `first` `10`; `pitch` `0` mm; `gusset` `"none"`; `gussetT` `3`; `gussetSize` `0.6`; `plateH` `60`; `radius` `3` mm; `armAt` `15`; `hookShape` `"j"`; `reach` `30` mm; `bend` `8` mm; `tipH` `20`; `arm` `6`; `lip` `0`; `opening` `5`; `od` `40`; `balls` `0`; `ball` `0`; `race` `"closed"`; `chamfer` `0.5` mm; `root` `10`; `teeth` `8`; `toothH` `1.5`; `toothW` `0`; `entry` `0.5`; `piece` `"both"`; `hubOd` `20`; `hubLen` `12`; `ribs` `0`; `ribT` `1.2`; `ribH` `0`; `ribL` `4`; `ribAngle` `0`; `ribDraft` `0` |
| `cellgrid` | Cell grid: a grid of openings | `sketch` none; `faces` `[]`; `shape` `"hexagon"`; `size` `6` mm; `slotLength` `12` mm; `wall` `1.5` mm; `margin` `2` mm; `layout` `"staggered"`; `angle` `0`°; `at` `[0,0]` mm; `edge` `"whole"`; `end` `"through"`; `depth` `1` mm; `side` `"in"`; `tip` `90`°; `point` `90`°; `seed` `1`; `round` `0`; `pointed` `false`; `overhang` `45`°; `fromAngle` `0`°; `toAngle` `360`°; `fromH` `0`; `toH` `0` |
| `kerfbend` | Kerf bend: cuts that let a sheet bend | `faces` `[]`; `edge` none; `across` `false`; `flip` `false`; `kind` `"saw"`; `start` none; `bendAngle` `90`°; `sizeBy` `"radius"`; `radius` `80` mm; `length` `100` mm; `kerf` `3` mm; `skin` `1.5` mm; `slotLength` `40` mm; `gap` `5` mm; `rowSpacing` `5` mm; `slotKerf` `0.2` mm |
| `gear` | Gear: gears | `kind` `"spur"`; `plane` `{"kind":"base","name":"top"}`; `at` `[0,0]` mm; `angle` `0`°; `op` `"add"`; `reverse` `false`; `module` `2` mm; `teeth` `20`; `pressure` `20`°; `width` `10` mm; `bore` `8` mm; `backlash` `0` mm; `helix` `15`°; `hand` `"right"`; `rim` `5` mm; `mate` `0`; `outer` `40` mm; `inner` `20` mm; `tooth` `60`; `crest` `0` mm; `rootflat` `0` mm; `base` `4` mm; `clearance` `0` mm; `mating` `false`; `boreShape` `"round"`; `flat` `7` mm; `boreClear` `0` mm; `splines` `25`; `splineRoot` `7.2` mm |
| `knurl` | Knurl: a knurled face | `faces` `[]`; `style` `"straight"`; `pitch` `1` mm; `depth` `0.4` mm; `helix` `30`°; `chamfer` `0` mm |
| `edgeprofile` | Edge profile: a router-bit profile on edges | `edges` `[]`; `bit` `{"kind":"roundover","name":"","r":6,"s":0,"id":"std-ro6"}`; `depth` `0` mm; `flip` `false` |
| `emboss` | Emboss: a sketch raised or engraved on faces | `sketch` none; `faces` `[]`; `mode` `"raised"`; `fillColor` `"#d93025"`; `depth` `1` mm; `method` `"project"`; `angle` `0`°; `shift` `0`; `centre` `true`; `mirrored` `false`; `way` `"tube"`; `chain` `false`; `trim` `false` |
| `qrcode` | QR code: a QR code on a face | `plane` `{"kind":"base","name":"top"}`; `at` `[0,0]` mm; `angle` `0`°; `text` `"https://example.com"`; `ecc` `"M"`; `size` `25` mm; `depth` `0.6` mm; `op` `"add"`; `quiet` `false`; `nozzle` `0.4` mm; `lines` `2` |
| `member` | Structural member: a structural member from a section | `segs` `[]`; `section` `"HSS2X2X1/4"`; `rotate` `0`°; `anchor` `"c"`; `corner` `"miter"`; `caps` none; `gussets` none |
| `generated` | Generated body: a body a script made | `script` `{"lang":"craft","text":""}`; `inputs` `{}`; `op` `"add"`; `up` `"z"`; `gen` none; `mesh` none; `ran` `""`; `sheet` none |

Steps that PartCraft refuses to open without certain fields: `extrude` needs `sketch`, `op` (`add`, `cut`, `intersect`, `new`), `end` (`blind`, `mid`, `through`, `upto`, `next`, `vertex`, `offset`) and `depth`; `hole` needs `sketch`, `kind` (`simple`, `cbore`, `csink`), `d`, `depth`, `cboreD` and `cboreDepth` even when it does not use them.

### Other fields a step may have

The table above shows what a new step starts with. These are all the further keys PartCraft reads, by family of step types. A family shares one reader, so a key may apply to only some of its types or only while an option is on. The schema allows each of them with any value.

- Any step: `buildWhen`, `codeNote`, `followWall`, `linkGone`, `linked`, `picture`, `plateCheck`, `sketch`, `suppressed`.
- `sketch`: `color`, `hidden`, `nopick`, `place`, `plane`, `sketch`.
- `sketch3d`: `sketch3d`.
- `extrude`: `all`, `along`, `angle`, `angle2`, `axis`, `bend`, `binormal`, `body`, `by`, `byLength`, `capped`, `centerline`, `chain`, `clearFrom`, `closed`, `cornerCut`, `cornerU`, `cornerV`, `corners`, `csinkAngle`, `csinkD`, `d`, `d2`, `d3`, `depth`, `depth2`, `depthSq`, `dir`, `edge`, `edge2`, `edges`, `end`, `endCond`, `face`, `faces`, `fit`, `flip`, `frame`, `full`, `gap`, `grip`, `guide`, `helix`, `holes`, `keepRemoved`, `kind`, `match`, `mode`, `moves`, `neutral`, `nutAF`, `nutDepth`, `nutSink`, `nutSlot`, `nutThin`, `o`, `offset`, `op`, `orient`, `p`, `path`, `planes`, `points`, `printShape`, `profileAt`, `profileTurn`, `pull`, `r2`, `railTol`, `rails`, `regions`, `reverse`, `roofTip`, `roundUpTo`, `ruled`, `scale`, `screw`, `sections`, `shank`, `sides`, `size`, `sketch`, `spot`, `start`, `startCond`, `startFace`, `startOffset`, `taper`, `taper2`, `taperEdges`, `thin`, `threadDepth`, `three`, `tool`, `toward`, `turn`, `twist`, `two`, `typed`, `upto`, `vertex`, `w`, `wall`.
- `revolve`: `angle`, `axis`, `end`, `keepRemoved`, `op`, `reverse`, `start`, `startFace`, `startOffset`, `thin`, `upto`, `vertex`.
- `hole`: `all`, `along`, `angle`, `angle2`, `axis`, `bend`, `binormal`, `body`, `by`, `byLength`, `capped`, `cboreD`, `cboreDepth`, `centerline`, `chain`, `clearFrom`, `clearance`, `closed`, `cornerCut`, `cornerU`, `cornerV`, `corners`, `csinkAngle`, `csinkD`, `d`, `d2`, `d3`, `depth`, `depth2`, `depthSq`, `dir`, `edge`, `edge2`, `edges`, `endCond`, `face`, `faces`, `far`, `farAngle`, `farD`, `farDepth`, `fit`, `flip`, `followClearance`, `followHole`, `frame`, `full`, `gap`, `grip`, `guide`, `helix`, `holeGap`, `holes`, `kind`, `match`, `mode`, `modelled`, `moves`, `neutral`, `nutAF`, `nutDepth`, `nutSink`, `nutSlot`, `nutThin`, `o`, `offset`, `op`, `orient`, `p`, `path`, `planes`, `points`, `printShape`, `profileAt`, `profileTurn`, `pull`, `r2`, `railTol`, `rails`, `regions`, `reverse`, `roofTip`, `roundUpTo`, `ruled`, `scale`, `screw`, `sections`, `shank`, `sides`, `size`, `sketch`, `spot`, `start`, `startCond`, `startFace`, `startOffset`, `taper`, `taper2`, `taperEdges`, `thin`, `threadDepth`, `three`, `through`, `tool`, `toward`, `turn`, `twist`, `two`, `typed`, `upto`, `vertex`, `w`, `wall`.
- `lpattern`: `align`, `along`, `alongD`, `alongShape`, `alongTurn`, `angle`, `axis`, `back`, `bodies`, `body`, `bounds`, `byPoints`, `clearance`, `connD`, `connL`, `connector`, `copy`, `count`, `count2`, `d`, `depth`, `dir`, `dir2`, `draft`, `draftAt`, `dx`, `dy`, `dz`, `edge`, `face`, `faces`, `fixed`, `flare`, `flareFill`, `flip`, `from`, `fromFrame`, `gap`, `height`, `join`, `keep`, `keepInside`, `keepRemoved`, `keepTarget`, `layerDir`, `layerDirOwn`, `layerSpacing`, `layers`, `leg`, `lines`, `margin`, `match`, `mode`, `moved`, `off`, `offset`, `op`, `opts`, `order`, `orient`, `passes`, `path`, `perFace`, `picked`, `picks`, `pieces`, `pitch`, `planes`, `plug`, `plugDepth`, `point`, `process`, `projShape`, `projSketch`, `projections`, `reverse`, `s`, `seam`, `seamInset`, `seamInto`, `seamShow`, `seamWidth`, `seeds`, `shape`, `shared`, `side`, `sides`, `sketch`, `skip`, `slide`, `spacing`, `spacing2`, `spacingIs`, `spotBy`, `spotCount`, `spotDiameter`, `spotInset`, `spotPitch`, `spots`, `steps`, `stitch`, `stitchLength`, `stitchPitch`, `stitchSides`, `studDiameter`, `studLength`, `studSketch`, `surface`, `surfaces`, `sx`, `sy`, `sz`, `t`, `tackLength`, `tacks`, `target`, `targets`, `to`, `toFrame`, `tool`, `tools`, `uniform`, `wall`, `whole`, `width`.
- `cpattern`: `align`, `along`, `alongD`, `alongShape`, `alongTurn`, `angle`, `axis`, `back`, `bodies`, `body`, `bounds`, `byPoints`, `clearance`, `connD`, `connL`, `connector`, `copy`, `count`, `d`, `depth`, `dir`, `draft`, `draftAt`, `dx`, `dy`, `dz`, `edge`, `face`, `faces`, `fixed`, `flare`, `flareFill`, `flip`, `from`, `fromFrame`, `gap`, `height`, `join`, `keep`, `keepInside`, `keepRemoved`, `keepTarget`, `layerDir`, `layerDirOwn`, `layerSpacing`, `layers`, `leg`, `lines`, `margin`, `match`, `mode`, `moved`, `off`, `offset`, `op`, `opts`, `order`, `orient`, `passes`, `path`, `perFace`, `picked`, `picks`, `pieces`, `pitch`, `planes`, `plug`, `plugDepth`, `point`, `process`, `projShape`, `projSketch`, `projections`, `reverse`, `ringCount`, `ringSpacing`, `rings`, `s`, `seam`, `seamInset`, `seamInto`, `seamShow`, `seamWidth`, `seeds`, `shape`, `shared`, `side`, `sides`, `sketch`, `skip`, `slide`, `spacing`, `spotBy`, `spotCount`, `spotDiameter`, `spotInset`, `spotPitch`, `spots`, `steps`, `stitch`, `stitchLength`, `stitchPitch`, `stitchSides`, `studDiameter`, `studLength`, `studSketch`, `surface`, `surfaces`, `sx`, `sy`, `sz`, `t`, `tackLength`, `tacks`, `target`, `targets`, `to`, `toFrame`, `tool`, `tools`, `uniform`, `wall`, `whole`, `width`.
- `pointpattern`: `centers`, `moved`, `seeds`, `sketch`, `skip`, `values`.
- `mirror`: `faces`, `plane`, `seeds`, `whole`.
- `fillet`, `chamfer`: `all`, `along`, `angle`, `angle2`, `asSaved`, `axis`, `bend`, `binormal`, `body`, `by`, `byLength`, `capped`, `centerline`, `chain`, `clearFrom`, `closed`, `cornerCut`, `cornerU`, `cornerV`, `corners`, `csinkAngle`, `csinkD`, `d`, `d2`, `d3`, `depth`, `depth2`, `depthSq`, `dir`, `edge`, `edge2`, `edgeRule`, `edges`, `endCond`, `face`, `faces`, `fit`, `flip`, `frame`, `full`, `gap`, `grip`, `guide`, `helix`, `holes`, `keep`, `kind`, `match`, `mode`, `moves`, `neutral`, `nutAF`, `nutDepth`, `nutSink`, `nutSlot`, `nutThin`, `o`, `offset`, `op`, `orient`, `p`, `path`, `planes`, `points`, `printShape`, `profileAt`, `profileTurn`, `pull`, `r2`, `railTol`, `rails`, `regions`, `rho`, `roofTip`, `room`, `roundUpTo`, `ruled`, `run`, `scale`, `screw`, `section`, `sections`, `shank`, `sides`, `size`, `sketch`, `spot`, `start`, `startCond`, `startFace`, `startOffset`, `swap`, `taper`, `taper2`, `taperEdges`, `thin`, `threadDepth`, `three`, `tool`, `toward`, `turn`, `twist`, `two`, `typed`, `upto`, `vertex`, `w`, `wall`, `weight`.
- `form`, `formfill`, `patch`, `surfloft`, `stitch`, `thicken`, `offsetsurf`, `extendsurf`, `trimsurf`, `gordon`: `at`, `cage`, `cont`, `d`, `edges`, `fids`, `follow`, `hold`, `inner`, `keep`, `level`, `mode`, `on`, `op`, `rim`, `sheet`, `sheets`, `side`, `sides`, `sig`, `sketches`, `solid`, `start`, `t`, `tangent`, `tol`, `tool`, `want`.
- `plane`, `axis`, `point`, `sweep`, `pipe`, `loft`, `draft`, `toolgroove`: `all`, `along`, `angle`, `angle2`, `axis`, `bend`, `binormal`, `body`, `by`, `byLength`, `capped`, `centerline`, `chain`, `clearFrom`, `closed`, `cornerCut`, `cornerU`, `cornerV`, `corners`, `csinkAngle`, `csinkD`, `d`, `d2`, `d3`, `depth`, `depth2`, `depthSq`, `dir`, `edge`, `edge2`, `edges`, `endCond`, `face`, `faces`, `fit`, `flip`, `frame`, `full`, `gap`, `grip`, `guide`, `helix`, `holes`, `kind`, `match`, `mode`, `moves`, `neutral`, `nutAF`, `nutDepth`, `nutSink`, `nutSlot`, `nutThin`, `o`, `offset`, `op`, `orient`, `p`, `path`, `planes`, `points`, `printShape`, `profileAt`, `profileTurn`, `pull`, `r2`, `railTol`, `rails`, `regions`, `roofTip`, `roundUpTo`, `ruled`, `scale`, `screw`, `sections`, `shank`, `sides`, `size`, `sketch`, `spot`, `start`, `startCond`, `startFace`, `startOffset`, `taper`, `taper2`, `taperEdges`, `thin`, `threadDepth`, `three`, `tool`, `toward`, `turn`, `twist`, `two`, `typed`, `upto`, `vertex`, `w`, `wall`.
- `combine`, `movebody`, `scalebody`, `pathpattern`, `split`, `separate`, `offsetbody`, `removebody`, `envelope`, `cells`, `web`, `panels`, `slidepocket`, `boundaryfill`, `weld`: `align`, `along`, `alongD`, `alongShape`, `alongTurn`, `angle`, `axis`, `back`, `bodies`, `body`, `byPoints`, `clearance`, `connD`, `connL`, `connector`, `copy`, `count`, `d`, `depth`, `dir`, `draft`, `draftAt`, `dx`, `dy`, `dz`, `edge`, `face`, `fixed`, `flare`, `flareFill`, `flip`, `from`, `fromFrame`, `gap`, `height`, `join`, `keep`, `keepInside`, `keepRemoved`, `keepTarget`, `leg`, `lines`, `margin`, `match`, `mode`, `moved`, `off`, `offset`, `op`, `opts`, `order`, `orient`, `passes`, `path`, `perFace`, `picked`, `picks`, `pieces`, `pitch`, `planes`, `plug`, `plugDepth`, `point`, `process`, `projShape`, `projSketch`, `projections`, `reverse`, `s`, `seam`, `seamInset`, `seamInto`, `seamShow`, `seamWidth`, `seeds`, `shape`, `shared`, `side`, `sides`, `sketch`, `skip`, `slide`, `spacing`, `spotBy`, `spotCount`, `spotDiameter`, `spotInset`, `spotPitch`, `spots`, `steps`, `stitch`, `stitchLength`, `stitchPitch`, `stitchSides`, `studDiameter`, `studLength`, `studSketch`, `surface`, `surfaces`, `sx`, `sy`, `sz`, `t`, `tackLength`, `tacks`, `target`, `targets`, `to`, `toFrame`, `tool`, `tools`, `uniform`, `wall`, `width`.
- `sheetbase`, `sheetflange`, `sheetloft`, `sheetcontour`, `sheetroll`, `sheetmiter`, `sheethem`, `sheetjog`, `sheetbend`, `sheetcorner`, `sheetconvert`, `sheetflatcut`, `sheetprojcut`, `sheetrip`, `sheetseam`, `sheetjoin`, `sheetform`, `sheetgusset`: `a`, `across`, `angle`, `axis`, `b`, `bend`, `bendOrder`, `bendR`, `bends`, `bump`, `corner`, `count`, `depth`, `diameter`, `edge`, `edges`, `face`, `flanges`, `flip`, `flipB`, `form`, `from`, `gap`, `height`, `hem`, `k`, `lean`, `length`, `loops`, `offset`, `offsets`, `open`, `outline`, `output`, `ownBa`, `ownK`, `piece`, `place`, `profile`, `punch`, `r`, `radius`, `reach`, `relief`, `reliefWidth`, `reverse`, `rip`, `round`, `rule`, `seam`, `segments`, `shape`, `size`, `sketch`, `spacing`, `startA`, `startB`, `style`, `swap`, `t`, `tabWidth`, `table`, `tabs`, `through`, `tol`, `top`, `unfold`, `unroll`, `unrollL`, `unrollR`, `upOffset`, `upTo`, `width`.
- `member`: `anchor`, `caps`, `clear`, `conn`, `corner`, `corners`, `gap`, `gussets`, `jointPlates`, `own`, `panels`, `plates`, `rotate`, `runs`, `section`, `segs`, `solid`.
- `addonfeature`: `addon`, `addonName`, `by`, `fail`, `inputs`, `kind`, `label`, `out`, `refs`, `script`, `sketch`, `stamp`, `v`.
- `rib`: `draft`, `draftAt`, `flip`, `join`, `side`, `sketch`, `t`.
- `thread`: `chamfer`, `clearance`, `cls`, `cone`, `depth`, `faces`, `flip`, `flipFlank`, `followClearance`, `form`, `groove`, `hand`, `length`, `modelled`, `pitch`, `relief`, `size`, `starts`, `toClass`.
- `helix`, `coil`: `angle`, `axis`, `blendTurns`, `by`, `closedTurns`, `endEnd`, `hand`, `height`, `helix`, `op`, `pitch`, `profile`, `radius`, `sketch`, `start`, `startEnd`, `taper`, `turns`, `wire`.
- `cornerrelief`: `clearance`, `dia`, `faces`, `from`, `side`, `style`.
- `cellgrid`: `angle`, `at`, `depth`, `edge`, `end`, `faces`, `layout`, `margin`, `onWall`, `perRow`, `pitch`, `rowCount`, `rowPitch`, `shape`, `sheet`, `side`, `size`, `sketch`, `slotLength`, `wall`.
- `kerfbend`: `across`, `bendAngle`, `edge`, `faces`, `flip`, `gap`, `kerf`, `kind`, `length`, `radius`, `rowSpacing`, `sizeBy`, `skin`, `slotKerf`, `slotLength`, `start`.
- `tabslot`: `count`, `faces`, `gap`, `layout`, `length`, `margin`, `relief`, `spacing`, `style`.
- `lipgroove`: `chamfer`, `faces`, `gap`, `height`, `mode`, `side`, `taper`, `width`.
- `cutter`: `bridges`, `edge`, `edgeHeight`, `height`, `rim`, `rimThick`, `side`, `wall`.
- `boxlid`: `angle`, `at`, `clearance`, `depth`, `faces`, `floor`, `gap`, `height`, `latch`, `length`, `lidHole`, `mode`, `mountD`, `mountDepth`, `mountH`, `mountHole`, `mountHoleD`, `mounts`, `plane`, `postD`, `postDepth`, `postHole`, `postHoleD`, `postScrew`, `posts`, `radius`, `seal`, `sealKind`, `stack`, `style`, `tether`, `thick`, `wall`, `width`.
- `gear`: `angle`, `at`, `backlash`, `below`, `bore`, `bore2`, `boreClear`, `boreShape`, `boreTurn`, `depth`, `flat`, `form`, `hand`, `helix`, `kind`, `mate`, `mating`, `member`, `module`, `offset`, `op`, `outer`, `pair`, `plane`, `pressure`, `rake`, `reverse`, `rim`, `roll`, `rootR`, `shaft`, `spiral`, `splineRoot`, `splines`, `starts`, `teeth`, `throat`, `tipLand`, `width`, `wormDia`.
- `hardware`: `adA`, `adASides`, `adB`, `adBSides`, `adSizes`, `adTurn`, `air`, `allow`, `angle`, `arm`, `armAt`, `at`, `ball`, `balls`, `bar`, `base`, `baseStyle`, `baseT`, `bed`, `bedD`, `bedW`, `beltForm`, `beltTeeth`, `bend`, `bevel`, `boardHoles`, `boardT`, `bore`, `boreDepth`, `boreTurn`, `bossD`, `bottom`, `boxShape`, `bumper`, `cable`, `catch`, `cbore`, `cboreD`, `cboreDepth`, `cell`, `cellTurn`, `cellWall`, `centre`, `chamfer`, `clampStyle`, `clearance`, `collar`, `columns`, `corner`, `cornerU`, `cornerV`, `corners`, `count`, `cover`, `coverLayers`, `coverT`, `curveR`, `dbShow`, `depth`, `drStop`, `draft`, `drive`, `driveFit`, `earLen`, `edge`, `edgeS`, `endCover`, `endLen`, `endScrew`, `ends`, `entry`, `faceAxis`, `facePlane`, `facing`, `fanPitch`, `fillet`, `first`, `fitting`, `flange`, `flangeT`, `flankR`, `flat`, `flatSide`, `fluteD`, `flutes`, `fold`, `followClearance`, `foot`, `footScrew`, `frame`, `front`, `frontStyle`, `gap`, `grille`, `grip`, `gripLen`, `gripOn`, `groove`, `guard`, `gusset`, `gussetSize`, `gussetT`, `headroom`, `height`, `hole`, `holeD`, `holeEdge`, `holeMode`, `holeShape`, `holes`, `holesA`, `holesB`, `hook`, `hookShape`, `hubLen`, `hubOd`, `joinFor`, `joinStyle`, `kind`, `knuckle`, `knuckles`, `labelOn`, `layer`, `lead`, `legA`, `legB`, `legs`, `length`, `lid`, `links`, `lip`, `lobes`, `lock`, `lower`, `magnetD`, `magnetH`, `margin`, `mateTeeth`, `metalGap`, `mode`, `mount`, `mouth`, `notch`, `nozzle`, `od`, `op`, `openD`, `opening`, `openings`, `overhang`, `path`, `pathLid`, `pegStyle`, `pegTilt`, `piece`, `pieceLen`, `pieces`, `pin`, `pipe`, `pipe2`, `pitch`, `places`, `plane`, `plateH`, `play`, `pocketShape`, `pocketTurn`, `pointH`, `pointW`, `printedPad`, `profile`, `proud`, `pull`, `race`, `radius`, `rails`, `reach`, `relief`, `ret`, `reverse`, `rib`, `ribAngle`, `ribDraft`, `ribH`, `ribL`, `ribT`, `ribs`, `ridge`, `rim`, `root`, `rows`, `run`, `screw`, `screwHoles`, `screwSpacing`, `screws`, `seam`, `setD`, `setH`, `setScrew`, `shaft`, `shape`, `side`, `sink`, `size`, `skin`, `skirt`, `skirtH`, `slot`, `slotH`, `slotW`, `slots`, `snap`, `spArms`, `spBends`, `spBore`, `spCamber`, `spCurve`, `spEnd`, `spEye`, `spForm`, `spGap`, `spHole`, `spHub`, `spLength`, `spMinGap`, `spOuter`, `spPitch`, `spRing`, `spSpan`, `spStrip`, `spTab`, `spTabW`, `spTurns`, `spacing`, `spacingUp`, `splines`, `squares`, `standoff`, `standoffT`, `strip`, `stripW`, `stud`, `studH`, `tagD`, `tagShape`, `tagSize`, `tagT`, `teeth`, `thick`, `tip`, `tipH`, `tipR`, `tongue`, `toothForm`, `toothH`, `toothW`, `trFor`, `trNotch`, `trRim`, `trRimAt`, `trShow`, `wall`, `wallAt`, `wallDir`, `wellD`, `wellH`, `width`, `wireD`, `zipStyle`.
- `knurl`: `chamfer`, `depth`, `faces`, `helix`, `pitch`, `style`.
- `edgeprofile`: `bit`, `depth`, `edges`, `flip`, `outward`.
- `outlines`: `op`, `sketches`.
- `dome`: `crown`, `faces`, `height`, `shape`.
- `plainthread`: `core`, `d`, `k`, `len`, `o`, `r`, `reach`, `side`.
- `reblend`: `faces`, `kind`, `size`.
- `resizehole`: `diameter`, `faces`, `moveU`, `moveV`.
- `splitface`: `faces`, `sketch`, `tool`.
- `moveface`: `angle`, `axis`, `copy`, `curved`, `dir`, `distance`, `faces`, `turn`, `x`, `y`, `z`.
- `offsetface`, `mergefaces`: `all`, `distance`, `faces`, `to`.
- `scaleface`: `about`, `dir`, `end`, `faces`, `factor`, `factor2`, `inner`, `mode`.
- `deform`: `amount`, `bodies`, `by`, `curve`, `dir`, `fineness`, `fit`, `hi`, `kind`, `lo`, `radius`, `symmetric`, `turn`.
- `braille`: `angle`, `at`, `cells`, `grade`, `page`, `plane`, `plate`, `text`.
- `qrcode`: `angle`, `at`, `depth`, `ecc`, `lines`, `nozzle`, `op`, `plane`, `quiet`, `size`, `text`.
- `emboss`: `angle`, `centre`, `chain`, `depth`, `faces`, `fillColor`, `method`, `mirrored`, `mode`, `shift`, `spot`, `trim`, `way`.
- `shape`: `angle`, `at`, `base`, `centred`, `form`, `frame`, `kind`, `op`, `plane`, `reverse`, `roundEnds`.
- `heal`: `body`, `close`, `flip`, `join`, `loose`, `report`, `sliver`.
- `defeature`: `bosses`, `chamfers`, `faces`, `fillets`, `find`, `holes`, `limit`.
- `shell`: `faceRule`, `faces`, `outward`, `t`, `walls`.
- `import`: `docText`, `faceNames`, `fcol`, `file`, `fixed`, `healExact`, `layer`, `layerBoard`, `layerColor`, `layerCu`, `layerHidden`, `layerMask`, `link`, `lk`, `lref`, `mesh`, `op`, `partLink`, `place`, `refSolids`, `reference`, `report`, `solids`, `step`, `topo`, `topoKey`, `units`, `up`, `userParts`, `userText`.

## Sketches

A `sketch` step has `plane` and `sketch`. The plane is `{ "kind": "base", "name": "front" | "top" | "right" }`, a reference plane step `{ "kind": "ref", "feature": "f5" }`, or a face (below). `sketch` holds:

- `entities`: the points and curves. Curves name points by id, so curves that share a point are joined.
- `constraints`: relations and dimensions.
- `seq`: the next free number. `texts`, `patterns`, `blocks`, `names` hold sketch text, sketch patterns, block copies and names.

Ids are unique inside one sketch: a letter for the kind (`p` point, `l` line, `c` circle, `a` arc, `s` spline, `e` ellipse, `q` conic, `t` text) or `k` for a relation, and a number. `O` is the sketch origin; it is not listed in the entities. Any entity may have `"construction": true`.

| Entity type | Fields |
|---|---|
| `point` | `x`, `y` (mm in the sketch plane) |
| `line` | `p1`, `p2` |
| `circle` | `c` (center point), `r` |
| `arc` | `c`, `s` (start), `e` (end), counterclockwise |
| `spline` | `kind` (`fit` or `control`), `pts`; `closed`, `a0`, `a1`, `deg`, `w`, `knots` |
| `ellipse` | `c`, `m` (end of the major axis), `r` (minor radius); `s`, `e` for an arc |
| `conic` | `p0`, `a` (apex), `p1`, `rho` |

A relation is `{ "id", "type", "refs": [ids] }`; a dimension adds `value`, and `driven: true` makes it a reference dimension. The letters say what `refs` may name: P point, L line, R circle or arc, E ellipse, S spline or conic.

| type | Name | Refers to | value |
|---|---|---|---|
| `coincident` | Coincident | PP, PL, PR, PE, PS |  |
| `collinear` | Collinear | LL |  |
| `horizontal` | Horizontal | L, PP |  |
| `vertical` | Vertical | L, PP |  |
| `parallel` | Parallel | LL |  |
| `perpendicular` | Perpendicular | LL, LR, LE, LS |  |
| `tangent` | Tangent | LR, RR, LE, RE, EE, LS, RS, ES, SS |  |
| `curvature` | Equal curvature | LE, RE, EE, LS, RS, ES, SS |  |
| `equal` | Equal | LL, RR |  |
| `concentric` | Concentric | RR, PR, RE, EE |  |
| `midpoint` | Midpoint | PL, PR, LL, LR, RR |  |
| `fix` | Fix | P, L, R, E, S | a list of numbers |
| `symmetric` | Symmetric | PPL |  |
| `offsetlink` | Offset (follows the chain's offset) | LL, RR |  |
| `distance` | Distance | PP, PL, L, LL, PR, LR, RR | mm |
| `hdistance` | Horizontal distance | PP, L, PR, RR | mm |
| `vdistance` | Vertical distance | PP, L, PR, RR | mm |
| `radius` | Radius | R | mm |
| `diameter` | Diameter | R | mm |
| `arclength` | Arc length | R | mm |
| `angle` | Angle | LL | degrees |
| `offset` | Offset | LL, RR | mm |
| `eminor` | Equal minor radius | EE |  |
| `major` | Major radius | E | mm |
| `minor` | Minor radius | E | mm |

## Parameters and equations

`params` is `{ "vars": [...], "links": [...] }`. A variable is `{ "name", "expr" }`, where `expr` is a number or a formula over other variables; a word or choice variable has `kind`, `text` and `choices` instead. A link drives a number of the part: `{ "target": "f2.depth", "expr": "width / 2" }`. The target is a step id and a field, or a sketch step id and a dimension id (`f1.k7`). The file also keeps the number the equation gave, so a reader that does not evaluate formulas still has the current value. See [Parameters](topic:parameters).

## Configurations

`configs` is `{ "rows": [...], "active": name or null }`. A row is `{ "name", "values": { variable: number } }`, with `texts` for word variables and `off`: the ids of steps turned off in that configuration.

## References to faces and edges

Faces are named after the step that made them: `f2.start`, `f2.end`, `f2.side:l5` (the side made by line `l5` of the sketch). On screen and in the command line the step's name stands for its id: `Extrude1.end`, `Extrude1.side:L1`. Because the name says which step and which sketch item made the face, it holds when a dimension changes and the part is rebuilt. It does not hold when that sketch item is deleted and drawn again.

A sketch or a mirror on a face has `{ "kind": "face", "feature": "f2", "face": "end" }`; `face` is `start`, `end`, `side` (with `entity`), `flat` (with a number in `entity`) or `named` (with `name`). An edge is `{ "faces": [name, name] }`, the two faces that meet there, with `at` (a point on the edge) when the same two faces meet more than once.

## Stored bodies and imports

Most bodies are not stored: the steps build them. An `import` step keeps what it was made from: `step` (the text of a STEP file) or `mesh` (`nv`, `nt` and the vertices `v` and triangles `i` packed as text), with `units` and `up`. `addonBodies` are bodies an add-on placed for display.

## Versions

A file says the lowest version that holds what it uses, so an older PartCraft opens it when it can. A newer version than the program knows is refused with a message naming both. Every older version opens. Numbers missing from this table were never written.

| Version | What it added |
|---|---|
| 1 | the first part file: sketches, extrudes, revolves, holes and patterns |
| 2 | fillet, chamfer, shell, import, named face references and drawing notes (a new part is written as 2) |
| 3 | added studies |
| 4 | configurations that turn features off |
| 5 | bodies from meshes |
| 6 | Generated features |
| 7 | features that add-ons register |
| 8 | Helix/Coil, pattern skips, start offsets, sketch text |
| 9 | a fillet sized by width |
| 10 | a flange up to a point |
| 11 | a printed ball bearing or spline |
| 12 | a cell grid sized by pitch or made by Perforate |
| 13 | a Lip and groove |
| 14 | a nut pocket, insert or screw-into-plastic hole |
| 15 | a Unified, Whitworth or Acme thread or tapped hole |
| 16 | a drawing in inches or both units |
| 17 | a Tube, Pyramid, Wedge or Ellipsoid ready shape |
| 18 | a bolt circle on a drawing |
| 19 | Thin wall on an extrude or revolve |
| 20 | a linear pattern to both sides or spread up to a face, a point or over a length |
| 21 | a Move body frame to frame, spaced evenly, aligned by edges or round faces, or with a gap |
| 22 | a Kerf bend |
| 23 | a printed cable clip, magnet pocket, honeycomb panel or open box |
| 24 | a far side on a hole |
| 25 | ordinate dimensions on a drawing |
| 26 | a stepped section, a view on a face or a broken-out window drawn as a rectangle or outline |
| 27 | a square, buttress or round thread, or a thread with several starts |
| 28 | closed or ground coil ends |
| 29 | a twist on an extrude or a sweep |
| 30 | a shared parameter file or a Build when condition |
| 31 | a Perpendicular between a line and a curve, or a reference Offset dimension |
| 32 | the opposite hand of a part, in an assembly |
| 33 | print findings kept with the part |
| 34 | a Pipe |
| 35 | a reference body |
| 36 | a named spot or a sketch point that follows one |
| 37 | a Manufacture job that cuts the shapes of a sketch, pockets back and forth, cuts on the line or has a detail bit |
| 38 | a thread with a relief groove |
| 39 | a hole for a Unified inch screw, or a simple hole with a taper |
| 40 | a gear or face coupling with a D or double-D bore |
| 41 | a Box as a frame or with rounded uprights, a Cylinder, Cone, Tube or Torus cut to an angle, a hollow Torus |
| 42 | a hinge that clicks on, or a living hinge |
| 43 | a Box and lid with a screw-in lid |
| 44 | sketch text with kerning, letter spacing or equal-width figures |
| 45 | a Path pattern spread over a typed length |
| 46 | an Extrude or Cut along a line, Direction: Along a line |
| 47 | a Path pattern with copies skipped |
| 48 | a Sweep along a Helix |
| 49 | a Seating pad |
| 50 | a hole that follows the part's Print clearance |
| 51 | a Cell grid with teardrop cells, a random or Voronoi layout, pointed tops or a band on a round wall |
| 52 | a Gear that is a bevel, crown, worm or wheel gear, has cycloidal teeth or makes a Pair |
| 53 | a Structural member with end plates |
| 54 | Export on every save |
| 55 | a Point pattern |
| 56 | a Split into equal pieces or with pegs or dowels |
| 57 | a Hole with a Print shape, or a Seating pad with a bumper size |
| 58 | a QR code on a face |
| 59 | a keyhole, French cleat, adhesive seat or zip-tie piece |
| 60 | a Box and lid with a snap-on or sliding lid, or an O-ring seal groove |
| 61 | a Printed hardware fan mount, fan blank or monitor plate |
| 62 | a Revolve that ends at a face, a plane or a point, or spins the other way |
| 63 | a Printed hardware cable channel or cable chain |
| 64 | a drawing on a long or custom sheet, with a dimension text height or with model line colors |
| 65 | a sketch text in a computer font or in one of the four newer bundled fonts |
| 66 | a detail view with a rectangle or outline region, or with its border as a circle or hidden |
| 67 | a drawing with the person's own border and title block |
| 68 | a photographic filter thread |
| 69 | a Form mirrored about a plane that is not an X, Y or Z plane |
| 70 | a Tube with a square, hexagon or octagon profile or as a solid bar |
| 71 | a Printed hardware NFC tag pocket |
| 72 | a turned or projected drawing view |
| 73 | a cut that keeps the removed material |
| 74 | a Printed hardware spring |
| 75 | a body with its shape locked |
| 76 | a picture parameter |
| 77 | files attached to the part |
| 78 | a Split with its cut moved by an offset |
| 79 | a drawing in centimeters or meters |
| 80 | a sketch text set in a font file kept in the part, or in one of the twelve newest bundled fonts |
| 81 | a sketch block that holds splines or text, or a relation or dimension on a part of a block copy |
| 82 | a Split along a chain of sketch curves to a depth |
| 83 | an Arc length dimension in a sketch |
| 84 | a sketch dimension to a circle or arc, its centre or an edge |
| 85 | a Center of mass point |
| 86 | a Manual G-code step in Manufacture |
| 87 | an Edge symbol on a drawing |
| 88 | a Pattern of the setup in Manufacture |
| 89 | a Slit bend relief on an edge flange |
| 90 | a G pipe thread or a tapped hole of a G size |
| 91 | a Rivet nut hole |
| 92 | a Slide-in pocket |
| 93 | a drawing with a snap grid, a dimension to the near or far side of a circle, or a duplicated sheet's main views |
| 94 | four corners, a thin or slotted nut pocket, a two-pipe clamp or screws side by side |
| 95 | a Box and lid with latches or a stacking rim |
| 96 | a Contour lead kind or picked start, or a Drill dwell, shrinking peck or diameter range in Manufacture |
| 97 | a fixed body |
| 98 | an edge flange in segments, or a Corner set to Trim to bend |
| 99 | a drawing in decimal feet or in a named unit |
| 100 | a Tab and slot |
| 101 | a tapered pipe thread or a tapped hole of an Rc or NPT size |
| 102 | a Corner chamfer |
| 103 | a Boundary fill |
| 104 | a Printed hardware pulley |
| 105 | sizes per copy in a Point pattern |
| 106 | a Move face step |
| 107 | a Path pattern along a Surfaces curve, or a sketch pattern with a second direction |
| 108 | a toothed pulley for a timing belt |
| 109 | filament numbers per color kept in the part |
| 110 | a body with a material of its own |
| 111 | an edge flange with its outline from a sketch |
| 112 | a Resize hole or boss step |
| 113 | a Boundary fill with surfaces as boundaries |
| 114 | an Offset face or Merge faces step |
| 115 | a Weld step |
| 116 | an Edge profile step |
| 117 | a Split face step |
| 118 | a drawing view with a name of its own |
| 119 | an Offset body step or a Combine cut with a gap |
| 120 | a Join by bend of two walls |
| 121 | a pipe clamp as a wall strap, or a screw-on or bayonet cap on a box |
| 122 | a Tab and slot set to Finger joint |
| 123 | slots on a perforated board, tongues for slots, or an open box as a cup, with a label holder or a grip notch |
| 124 | a toothed pulley with a belt drive, its second pulley and belt |
| 125 | formed shapes in sheet metal |
| 126 | a Full round fillet |
| 127 | a Shell with a wall thickness of its own for picked flat faces |
| 129 | a new inside radius for the bends of a converted solid |
| 130 | a parameter measured on the part |
| 131 | a ratchet wheel gear |
| 132 | a pipe clamp with a stand-off plate, a slotted bore, or a wall strap with two pipes or more screws |
| 133 | a Sweep along a Surfaces curve |
| 134 | a reference to one piece of a split face |
| 135 | a Box and lid with compartments or a lid for each |
| 136 | Midpoint between two lines or arcs, or of an arc |
| 137 | a drawing with a typed scale or an angle to a drawn line |
| 138 | a revision table with its own columns |
| 139 | a pipe clamp as a band with tabs, or a box lid that slides on over the box |
| 140 | layers on a linear or circular pattern |
| 141 | Straight-line spacing on a path pattern |
| 142 | an edge flange with its own K-factor or bend allowance |
| 143 | a worked-out property |
| 144 | a Tube with a polygon profile or rounded ends |
| 145 | a foot or top flare on a ready shape |
| 146 | a drawing view shown shaded |
| 147 | a Heal step |
| 148 | a cap, latch, magnets, label or hinge on the separate lids of a Box and lid |
| 149 | rings on a circular pattern |
| 150 | a drawing with an angle to the axis of a round face, or a dimension on a circle, arc or bend line of a flat pattern view |
| 151 | Holes per row or Rows typed on a Cell grid |
| 152 | Intermittent welds on a Weld step |
| 153 | an Edge profile with Outward, a foot or brim added |
| 155 | Combine options: a tolerance, Merge faces of the result, or One at a time |
| 156 | an Extrude or Cut with Direction: Normal to a face or Through two points |
| 157 | a Dome shape |
| 158 | a Separate bodies step |
| 159 | a turned shaft hole in a gear or pulley |
| 160 | a braille feature |
| 161 | spot welds on a Weld step |
| 162 | a pattern kept inside a sketched outline, or with a spacing or size step |
| 163 | a fillet weld in several passes on a Weld step |
| 164 | an axis parallel through a point, a helix on a round face, a revolve about a world axis |
| 165 | seam welds on a Weld step |
| 166 | a projected curve that follows another sketch |
| 167 | a measured parameter that keeps the nearest, center or farthest distance of two round things |
| 168 | a Move body with snap marks as its points, or an Align that slides to them |
| 169 | a drawing with a dimension along or square to a picked edge, or with border margins of its own |
| 170 | flare groove welds on a Weld step |
| 171 | a linear or circular pattern of picked faces |
| 172 | a Replace face |
| 173 | several drawings of one part |
| 174 | Scale face with one rim, an inner factor or an edge as its direction |
| 175 | projection welds on a Weld step |
| 176 | moved single copies of a pattern |
| 177 | a taper angle on a Sweep |
| 178 | plug, slot and stud welds or beads along picked edges on a Weld step |
| 179 | a Plain bearing, or cut openings between the holes or slots of a Perforated board |
| 180 | a Bend gusset in sheet metal |
| 181 | sketch text along a curve |
| 182 | a sketched bend made as a row of small bends |
| 183 | a thread on a cone, a tapped hole with a taper, or an inch hole sized by the standard's clearance table |
| 184 | a Make plain step, a modelled thread of an opened body made a plain cylinder or cone |
| 185 | an ellipse or slot bar |
| 186 | a Contour roll in sheet metal |
| 187 | a Lofted sheet in sheet metal |
| 188 | Offset body and Combine's cut gap sideways only |
| 189 | bodies of another part file linked into a part |
| 190 | sketches and planes of another part file linked into a part |
| 191 | a welding process on a Weld step |
| 192 | an angle step on a circular pattern, a size step on a pattern of bodies |
| 193 | a thread's end chamfer |
| 194 | a Combine that merges flat faces only |
| 195 | a rib with a draft angle |
| 196 | a layer direction of its own on a two-direction pattern |
| 197 | end brackets on a cable chain |
| 198 | Replace a round |
| 199 | a lock tongue on board pegs |
| 200 | contracted braille |
| 201 | a taper on only the picked edges of an extrude |
| 202 | a 3D sketch |
| 203 | a draft angle on a Web |
| 204 | a 3D sketch with a Mirror or a pattern |
| 205 | a layout link that brings axes, points, sketch blocks or a font file, or a fixed axis |
| 206 | a 3D sketch with a spline |
| 207 | a Move face with more than one face, or one that turns |
| 208 | a Move body with a free offset from a drag of the body |
| 209 | a free-form face of a linked body, or a reference body of linked faces and curves |
| 210 | a 3D sketch with an arc or a circle |
| 211 | a hypoid gear pair |
| 212 | a loft with a centerline |
| 213 | a cut drawn on the flat pattern, or a round shell converted to a sheet |
| 214 | a Fillet with a Tangent section |
| 215 | a sketch on a cylinder or cone face |
| 216 | a Tool groove step |
| 217 | a plane Fitted to points |
| 218 | a six-sided magnet pocket, in Printed hardware or a box lid |
| 219 | ready ASCII braille in a braille step |
| 220 | a box with a printed seal ring |
| 221 | a pattern whose typed spacing is the gap between the copies |
| 222 | board pegs with a grid of places |
| 223 | a drawing view that leaves bodies out by itself |
| 224 | a Mirror of picked faces |
| 225 | a Move face that copies |
| 226 | a sketch with a placement |
| 227 | a row spacing, or Holes per row or Rows on a round wall, on a Cell grid |
| 228 | the Printed hardware drawer box |
| 229 | a Rib kept as a body of its own |
| 230 | a design with its own welding symbol standard, or a welding symbol with the fields it uses |
| 231 | a Box and lid with two doors |
| 232 | sketch text along several joined curves, with upright letters or shrunk to fit |
| 233 | a chamfer that says what happens where three or more edges meet |
| 234 | a wrap of several bodies |
| 235 | Printed hardware's adapter |
| 236 | a Printed hardware cable channel along a path |
| 237 | weights on a Form cage's points |
| 238 | an imported mesh with a placement |
| 239 | a Draft about fixed edges or a parting line |
| 240 | a closed loft, a loft end with Curvature to the faces, or a sweep with its profile at the start of the path |
| 241 | a Fillet that sweeps the inside corners of a rim |
| 242 | a Move face by X, Y, Z or of a curved face |
| 243 | a form from a body, or a formed shape across a bend, in sheet metal |
| 244 | a finished Form as a body, and Thicken or Shell of it |
| 245 | a weld bead along a path |
| 246 | a form sheet on a loop of edges |
| 247 | a click at each divider on a sliding lid |
| 248 | a 3D sketch dimensioned by diameter or arc length, or driven by an equation |
| 249 | a loft section taken from a 3D sketch |
| 250 | a stitched sheet in the Surfaces set |
| 251 | a drawing that chooses how dimension lines or leaders end |
| 252 | corners of a structural member set one by one, a weld gap or a cope clearance |
| 253 | an Insert tray under Printed hardware |
| 254 | a Form that starts on a curved face and follows it |
| 255 | a drawing that leaves an extension line off or hangs a tolerance frame on a dimension |
| 256 | a Hole that starts off its sketch plane, or an Rp pipe thread |
| 257 | a Manufacture job with Bore milling, Thread milling or a thread mill in its tools |
| 258 | a Manufacture job with triangular holding tabs, moves kept above the clamps or an Adaptive that goes down in drilled holes |
| 259 | a Manufacture job that taps, reams or bores, or has a tap, reamer or boring bar in its tools |
| 260 | a sketch arc tangent to an ellipse, spline or conic where it starts along the curve |
| 261 | a drawing view with single lines hidden or colored |
| 262 | a Manufacture job with Radial, Spiral or Flat floors finishing |
| 263 | Waterline finishing in Manufacture |
| 264 | a loft with matching points |
| 265 | a loft whose sections have openings |
| 266 | a Draft with another angle on the other side of the parting line |
| 267 | a Draft that moves the parting line |
| 268 | a loft that goes straight through an inner section |
| 269 | a sketch text in the single-line letters |
| 270 | a Combine that keeps the original target or has several targets |
| 271 | a Manufacture job with a Deburr operation |
| 272 | a Structural member with joint plates |
| 273 | an equation on a kept control point move of a surface |
| 274 | a sheet metal Projected cut |
| 275 | a Simulation study with several load cases |
| 276 | 3D roughing with Even load in Manufacture |
| 277 | a linked part put at a place of its own |
| 278 | a 3D sketch with a circular pattern about a model edge or an axis step |
| 280 | a 3D sketch with a blend curve |
| 281 | an NPT pipe thread, or a tapped hole of an NPT size, from 8 to 24 |

## The assembly file

`format` is `partcraft-assembly`, with its own `version` (up to 48). It holds every part inside it, so one file carries everything:

| Key | What it holds |
|---|---|
| `parts` | By id (`p1`): `name` and `part`, a part file as described here, with `number`, `description`, `material`. |
| `instances` | The placed copies: `id` (`i1`), `part`, `name`, `place` (16 numbers, the placement matrix), `hidden`, `color`. The first one is fixed. |
| `joints` | `id` (`j1`), `name`, `type` (`rigid`, `revolute`, `slider`, `cylindrical`, `planar`, `ball`, `pinslot`, `tangent`), the two ends `a` and `b` (`inst` and `plane`), `angle`, `offset`, `limits`. |
| `views`, `states`, `patterns`, `mirrors`, `subs`, `table` and others | Exploded views, named states, component patterns, mirrored components, sub-assemblies, configurations of the assembly, and settings of the assembly tools. |

## Example: a plate with a hole

Save this as `plate.partcraft.json` and open it: a 60 × 40 × 6 mm plate with an 8 mm hole through it.

```json
{
 "format": "partcraft",
 "version": 2,
 "name": "Plate with a hole",
 "units": "mm",
 "features": [
  { "id": "f1", "type": "sketch", "name": "Sketch1", "plane": { "kind": "base", "name": "top" },
    "sketch": { "seq": 20, "entities": [
      { "id": "p1", "type": "point", "x": 0, "y": 0 }, { "id": "p2", "type": "point", "x": 60, "y": 0 },
      { "id": "p3", "type": "point", "x": 60, "y": 40 }, { "id": "p4", "type": "point", "x": 0, "y": 40 },
      { "id": "l5", "type": "line", "p1": "p1", "p2": "p2" }, { "id": "l6", "type": "line", "p1": "p2", "p2": "p3" },
      { "id": "l7", "type": "line", "p1": "p3", "p2": "p4" }, { "id": "l8", "type": "line", "p1": "p4", "p2": "p1" }
    ], "constraints": [
      { "id": "k9", "type": "coincident", "refs": ["p1", "O"] },
      { "id": "k10", "type": "horizontal", "refs": ["l5"] }, { "id": "k11", "type": "vertical", "refs": ["l6"] },
      { "id": "k12", "type": "horizontal", "refs": ["l7"] }, { "id": "k13", "type": "vertical", "refs": ["l8"] },
      { "id": "k14", "type": "distance", "refs": ["l5"], "value": 60 }, { "id": "k15", "type": "distance", "refs": ["l8"], "value": 40 }
    ] } },
  { "id": "f2", "type": "extrude", "name": "Extrude1", "sketch": "f1", "op": "add", "end": "blind", "depth": 6, "reverse": false },
  { "id": "f3", "type": "sketch", "name": "Sketch2", "plane": { "kind": "face", "feature": "f2", "face": "end" },
    "sketch": { "seq": 3, "entities": [ { "id": "p1", "type": "point", "x": 30, "y": 20 } ], "constraints": [] } },
  { "id": "f4", "type": "hole", "name": "Hole1", "sketch": "f3", "kind": "simple", "d": 8, "depth": 6, "through": true, "cboreD": 14, "cboreDepth": 3, "reverse": false }
 ]
}
```

---
title: Scripts and the command line
summary: The PartCraft script format (.pcscript) that writes a whole part as readable text, the grammar of that format for a language model, and the partcraft command line tool that builds, changes, rolls back and checks parts without the screen.
section: reference
order: 60
keywords: script, pcscript, text, command line, cli, terminal, batch, automate, check, lint, build, export, version control, diff, parametric script, grammar, gbnf, json schema, language model, constrained output, script guides, craftscript examples
---

Careful modeling is more about discipline than about buttons. A part written as text can be read, reviewed, compared line by line and rebuilt by a script. PartCraft goes both ways: any part can be written as a script, and a script builds the part. If you write parts as code in another tool, see [Coming from other code CAD](topic:coming-from-code-cad).

## In the app

On the {{ui:Parameters}} tab, under **Script**:

- {{ui:Save as script}} downloads the open part as `<name>.pcscript`.
- {{ui:Open script}} builds a part from a `.pcscript` file. A mistake is reported with its line number and nothing is replaced.
- {{ui:Record}} starts recording; see **Record steps** below.
- {{ui:Save the grammar…}} downloads two files that describe the script language: see **A grammar for language models** below.

## Record steps

Press {{ui:Record}} under **Script**, model as usual, then press {{ui:Stop}}. The box that opens holds just the steps you made in between as script text, without the steps that came before.

- While recording, a red mark shows how many steps you have made so far: features added or changed, and parameters added or changed. Undo takes a step out of the count; a step you delete is not counted; a step from before that you edit is counted as changed and written with its new line.
- A step from before {{ui:Record}} that the new steps refer to (the face a sketch sits on, the seed of a pattern) is not written. It is named in a comment line: `# needs: Box`.
- {{ui:Copy}} puts the text on the clipboard, to paste into a script you are writing. If the browser refuses, the status line says so.
- {{ui:Save steps}} saves a `.pcscript` file that opens on its own with {{ui:Open script}}: it holds the steps the recording needs and everything those need, then the recorded steps. Steps nothing recorded leans on (a hole in the box, say) are left out. Comment lines at the top say which is which.
- {{ui:Discard}} closes the box. Opening another part ends a recording with no box. A recording is not saved in the part file.

Not recorded: view moves and selections. The text is for reading, keeping and pasting; it is not played back onto another part.

## The script format

```
pcscript 1
part "Bracket"
  resolution 64

param width = 120
  note Plate width
param thick = 8
param bolt = 8.5
param margin = bolt * 1.5

sketch Plate
  on top
  point a 0, 0
  point b 120, 0
  point c 120, 60
  point d 0, 60
  line bottom a b
  line right b c
  line top c d
  line left d a
  coincident a O
  horizontal bottom
  horizontal top
  vertical left
  vertical right
  distance bottom = width
  distance left 60

extrude Base
  sketch Plate
  depth = thick

sketch HoleCentres
  on face Base end
  point h1 12, 12
  hdistance O h1 = margin
  vdistance O h1 = margin

hole Bolts
  sketch HoleCentres
  d = bolt
  through
```

The rules:

- A `hole` takes `screw M4` and `fit close`, `normal` or `loose`: the sizes then come from the screw table ([Size a hole by its screw](topic:holes)), and a size you write beside it (`cboreD 9`) is kept as typed.
- A line at the left edge starts a statement: `pcscript`, `part`, `param`, a feature type (`sketch`, `extrude`, `revolve`, `hole`, `lpattern`, `cpattern`, `mirror`, `fillet`, `chamfer`, `shell`, `import` and the newer types) followed by its name, or `rollback <feature>`.
- Indented lines are the settings of the statement above. A setting on its own (`through`, `reverse`, `suppressed`) means yes.
- A number setting is a number, or `=` and an expression, which makes an equation: `depth = thick`.
- In a sketch: `on` names the plane (`front`, `top`, `right`, `face Base end`, `face Revolve1 side l3`); geometry is `point <name> x, y`, `line <name> <point> <point>`, `circle <name> <center> <radius>`, `arc <name> <center> <start> <end>` (counter-clockwise) or `spline <name> fit|control <points>`; relations are their type and the names they join (`O` is the origin); a dimension ends with its value or `= expression`.
- A sketch's [own color](topic:sketch-basics) is a line `color` with six hex digits and no `#` (which starts a comment): `color 2e9e44` (in the lab).
- Optional settings of a geometry or relation line go in square brackets at the end, separated by `;`: `[construction]`, `[side -1; label 5, 3]`.
- `expect` states what the built part must meet, at the left edge after the features: `expect size x <= 120`, `expect volume between 39000, 41000`, `expect wall >= 1.2`, `expect bodies = 1`. The measurements are `volume` (mm³), `area` (mm²), `size x`, `size y`, `size z` and `wall` (mm), `mass` (g, needs a material) and `bodies`. The comparisons are `<`, `<=`, `>`, `>=`, `=` (add `within 0.5` to allow a difference) and `between a, b`. The right side is a number or an expression of the parameters: `expect size x <= width + 20`. An indented `note` says why. An unknown measurement is an error with its line number. See [Drive a part with parameters](topic:parameters).
- `#` starts a comment (at the start of a line or after a space). Names with spaces go in "double quotes".
- Feature ids count from f1 in the order written. Edge and face references use them, for example `edge f2.side:l3 f2.end [at 50, 0, 10]`.
- Settings the format has no words for are written `json` and a value; they are read back as they are.

Saved from the app, the script includes every setting, so it opens as the same part. An imported STEP solid is written inside the script from the app, and as a separate `.step` file named by `step-file` from the command line.

## Pick faces and edges by rule

A `fillet`, `chamfer` or `shell` can name its edges or faces by a rule instead of one by one. The rule is read again at every rebuild, on the part as it is just before that step, so it keeps finding the right ones when the part changes. An indented line `edges where <rule>` (fillet, chamfer) or `faces where <rule>` (shell) takes the place of the `edge` / `face` lines, or adds to them. The line is kept as you typed it. If the rule finds nothing, the step fails and says so, with its line.

A worked example: a box with a hole, rounded on its upright edges, with the outer top edge bevelled, then hollowed open at the top.

```
param length = 60

sketch Plate
  on top
  point p1 0, 0
  point p2 length, 0
  point p3 length, 40
  point p4 0, 40
  line l1 p1 p2
  line l2 p2 p3
  line l3 p3 p4
  line l4 p4 p1
  point hc 15, 15
  circle c1 hc 5

extrude Block
  sketch Plate
  depth 30

fillet Corners
  edges where vertical
  r 3

chamfer Rim
  edges where of top and not round
  d 1

shell Hollow
  faces where top
  t 2
```

Change `length` and run again: the same edges and faces are found again.

Face rules:

- `top`, `bottom`: the flat faces that face up (down), at the highest (lowest) level. `sides`: the flat faces square to the up axis and the cylinders along it, so a hole's wall counts. Up is the y axis, the one the Top view looks down; write `top along x` (or `y`, `z`) to take another.
- `facing +x`, `-y` and so on: flat faces facing that way. `flat` and `round` (cylinder or cone).
- `largest`, `smallest` (by area), `area > 100`, `area < 100`, and `at y = 20` (also `x`, `z`): flat faces on that plane.

Edge rules:

- `vertical` and `horizontal` (along the up axis, or square to it), `parallel x` (or `y`, `z`), `straight`.
- `round` (circles and arcs), also `round radius = 4`, `round radius < 4`, `round radius > 4`.
- `length > 20`, `length < 20` (mm).
- `of top` (or any face rule): the edges round those faces; `of top` is the top rim, `of bottom` the bottom rim.
- `outer` and `inner`: the edges on the outside loop of their face, and the edges round holes. `convex` and `concave`: between two flat faces only; on other edges the message says it cannot answer.
- `sharp`, `sharp > 45`, `sharp < 10`: the two faces meet at a turn of more (less) than that many degrees, default over 30; `tangent`: the faces run on smoothly (a turn of 1 degree or less, 5 against a curved face). Edges between two flat faces always have a turn; an edge against a curved face has one only where the built part is at hand (the rule box in the window), else it is skipped.

Join rules with `and`, `or`, `not` and brackets; `and` binds tighter than `or`. `of` takes the one face rule right after it: `of top and not round` is "the edges of the top face, and not the round ones". Tolerances are fixed: angles 0.5 degrees, lengths and positions one millionth of the part's size. On the default kernel the rules read the part's faces as built; on Exact Solids they read the exact faces. With several bodies in one part the rule looks at the first body. Imported bodies with very many small faces are untested. Rules work in part scripts only: not in sketches, across an assembly, or in CraftScript. To try a rule on the part first, use Select by rule ([Selection filter](topic:selection-filter)), which can also copy the line for the script.

## A grammar for language models

If you run a language model on your own computer and want parts from it, the grammar is there to hold its answer to the shape of a script, without stray words around it or lines of some other shape. PartCraft itself holds no model and sends nothing anywhere: these are two text files made from the script language.

1. On the {{ui:Parameters}} tab, under **Script**, press {{ui:Save the grammar…}}. Both files download and the line at the bottom of the window names them. Your browser may ask once whether the page may download more than one file. The open part is not changed, and no setting is.
2. Give `pcscript.gbnf` to your model runner with your request. Describe the part and include an example script ({{ui:Save as script}} on a part like the one you want makes one).
3. Save the answer as a file ending `.pcscript`.
4. Press {{ui:Open script}} and pick it. Fix any line it reports, then check the part.

The two files:

- `pcscript.gbnf` is the language in the plain grammar notation (`rule ::= …`). Many programs that run a model can take such a file with a request, often as a setting named *grammar*.
- `pcscript.schema.json` is the same statements as a JSON Schema (draft 2020-12), for tools that take a schema instead: `{ "statements": [ { "kind": "extrude", "name": "Plate", "settings": { "sketch": "Outline", "depth": 8 } } ] }`. {{ui:Open script}} does not open this JSON form. A tool of your own turns it into a script with `scriptFromJson` in `script-grammar.js` of the CadCraft source.

The grammar holds the shape only. It does **not** check meaning: whether a named sketch, feature, point or parameter exists, whether a relation fits its geometry, which setting names and values a feature takes, a setting that is missing, given twice or left without its number, number ranges, function names and their arguments, or repeated names. A script that names a sketch that is not there is accepted by the grammar and reported by PartCraft when you open it. It is also a little stricter than the reader: an extrude, revolve or hole names its sketch first, an equation is written with `=`, and brackets nest four deep at most. Read what a model wrote, and check the part, before you use it. A runner that stops at its length limit can still leave a script cut short.

:::note
The grammar and the schema are checked here against PartCraft's own scripts. They have not been tried with a model and a runner that holds its output to them, so treat that use as untested.
:::

## The command line tool

The tool runs on a computer with Node.js 24, from a copy of the CadCraft source: `node tools/partcraft-cli/partcraft.mjs <command>`. It is a developer tool and uses the same modules as the app. Parts are `.partcraft.json` files or `.pcscript` scripts.

| Command | What it does |
|---|---|
| `info <part>` | Features, parameters, rollback bar, the built solid's volume and size, and each `expect` line met or not |
| `params <part>` | Every parameter and equation with its value |
| `set <part> width=150 Base.depth==thick` | Forward: change parameters, link numbers (`==` or an expression), set plain numbers |
| `drive <part> Base.depth=12` | Backward: solve the parameter behind a driven number (`--prefer width` picks one) |
| `build <part> --out x.step` | Writes `.step`, `.stl`, `.3mf`, `.json`, `.pcscript` or a macro (`.swb`) |
| `build <part> --table sizes.csv --out-dir sizes [--strict-rules]` | One file per design table row. Each row is checked against the part's [rules](topic:design-tables); with `--strict-rules` a row that breaks one fails instead of being built |
| `variants <part> --out-dir d` or `--zip f.zip` | Every configuration as STEP, IFC, DWG and a preview, a variants table and a library item (`--only "A,B"`, `--formats step,ifc,dwg,preview`, `--no-item`); see [Make a variant pack](topic:variant-pack) |
| `script <in.pcscript> -o part.json` | Script to part |
| `to-script <part> -o part.pcscript` | Part to script |
| `grammar --out-dir d` | Writes `pcscript.gbnf` and `pcscript.schema.json`, the same two files as {{ui:Save the grammar…}} |
| `guides [<name>]` | Four short guides for writing a script: profile and extrude, patterns, holes and rounds, checking the result. With no name it lists them; with a name it prints the advice and an example script. Save that output as a `.craft` file and `run` it |
| `run <script.craft>` | Runs a [CraftScript](topic:craftscript) file without the screen (`--part <file>` opens a part for it) |
| `rollback <part> [<feature>]`, `forward <part> [--end]` | Move the rollback bar in the file |
| `report <file> [--json]` | The [Open report](topic:open-report) of an STL, OBJ, 3MF, STEP, B-rep, 3DM or DXF file, or the one kept in a part file: prints it, exits 1 when there are errors, 0 otherwise |
| `check <part> [--strict] [--report dir]` | The discipline check (below), including the part's `expect` lines. With `--report dir` it also writes a report, four pictures and a STEP file (see [The report](topic:scripts-and-cli#the-report)) |

`build` also takes `--set name=value` (for this build only) and `--upto <feature>`. Every command takes `--json`. Exit codes: 0 fine, 1 a problem was found, 2 the command was typed wrong. A script is never rewritten in place: give `-o` to save a changed copy.

## The report

`check <part> --report <dir> [--size 800] [--no-step] [--no-pictures]` proves a part in one command. It builds the part, runs the check, and writes into the folder:

- `report.json`: the findings, each `expect` line met or not, whether the solid is sound, its volume, area, center of mass and overall size, every named dimension and parameter with its value, the kernel that built it, and the files written. `--json` prints the same report to the output.
- `front.png`, `top.png`, `right.png` and `iso.png`: the part shaded, with its edges drawn, fitted to the picture (`--size` is the side in pixels, 64 to 4096). They are drawn from the triangles with no screen and no fonts, so the same part gives the same pictures on every machine.
- `part.step`: what `build --out part.step` writes (leave it out with `--no-step`; leave the pictures out with `--no-pictures`).

The exit code is 1 when a feature fails, an `expect` line is not met, the solid is not closed or cuts itself, or, with `--strict`, on a warning. It is 0 otherwise, and 2 when the command is typed wrong. Without `--report`, `check` is unchanged.

**What "sound" means here, and no more.** The test runs on the triangles of the built solid (the exact kernel's surfaces are cut into triangles first). The solid is *closed* when every edge is shared by exactly two triangles that run in opposite directions, and its normals point *outward* when the volume is positive. The self-cut test looks for a triangle edge that passes through a triangle that does not touch it; triangles that meet at a corner, and flat overlaps, are not tested, and it is not run on more than 20,000 triangles (the report says so). A part that passes is closed and does not cut itself. That does not make it valid for a purpose: walls that are too thin, tolerances and fit are not tested. An assembly is not reported this way (exit 2), and solids from the Exact Solids add-on are not checked this way.

## The check

`check` reports what makes a part hard to change later:

| Finding | Counts as |
|---|---|
| A sketch that is over defined (conflicting or repeated relations) | error |
| A feature that does not build | error |
| A parameter or equation with an error, or parameters that use each other | error |
| An `expect` line the built part does not meet, with the measured value (a measurement that cannot be made, such as mass without a material, is not a finding) | error |
| A sketch that is under defined, with its degrees of freedom | warning |
| Numbers typed straight into features and dimensions that no parameter drives | warning |
| A parameter nothing uses | warning |
| A suppressed feature; the rollback bar not at the end | warning |

`--strict` makes every warning an error, so a build script can refuse a part that is not fully driven.

:::note
The `.swb` macro output is for the part modeler most shops use: run inside that program, it builds the part there. It has not been run in that program here (it is not available on our servers), so treat it as untested.
:::

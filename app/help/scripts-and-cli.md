---
title: Scripts and the command line
summary: The PartCraft script format (.pcscript) that writes a whole part as readable text, the grammar of that format for a language model, and the partcraft command line tool that builds, changes, rolls back and checks parts without the screen.
section: reference
order: 60
keywords: package, npm, @getcadcraft/partcraft, Node, web worker, edit a part from a program, script, pcscript, one line, one-line chain, pipe, text, command line, cli, terminal, batch, automate, check, lint, build, export, version control, diff, parametric script, grammar, gbnf, json schema, language model, constrained output, script guides, craftscript examples, measure every configuration, mass of each size, volume table
---

Careful modeling is more about discipline than about buttons. A part written as text can be read, reviewed, compared line by line and rebuilt by a script. PartCraft goes both ways: any part can be written as a script, and a script builds the part. If you write parts as code in another tool, see [Coming from other code CAD](topic:coming-from-code-cad).

## In the app

To see and edit the open part as text while you model, use the [Code view](topic:code-view): the same script, in step with the model both ways.

On the {{ui:Parameters}} tab, under **Script**:

- {{ui:Save as script}} downloads the open part as `<name>.pcscript`.
- {{ui:Save as one line}} downloads a simple part as a one-line chain (see **One-line chains** below); for any other part it says why not.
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

Not recorded: view moves and selections. The part script text is for reading, keeping and pasting.

### The steps as Python

Choose {{ui:Python}} under {{ui:Language}} in the box to get the same steps as a Python script for the Python panel (the Python scripting add-on): parameters first, then the steps in history order with their names. {{ui:Copy}} copies it, and {{ui:Save as .py}} saves it as a file. Paste it into the panel and press Run: on an empty part, steps recorded from an empty part give the same body.

- Steps from before {{ui:Record}} that the script needs, or changes, have to be in the part already. The script finds them by name.
- A step the Python tools cannot make (a sketch with splines, ellipses or text, an imported body, an add-on step) becomes a line `# not recorded: <kind> <name>`, and so does every step that needs it. The box says how many there are.
- Reference dimensions, sketch colors and parameter notes are not written.

## The script format

A script can name the kernel it is built on, in its first line: `kernel exact` or `kernel mesh` (after `pcscript 1` when that line is there). `exact` is [Exact Solids](topic:solid-kernels), `mesh` the default kernel. Opening a script that says `kernel exact` switches the Exact Solids add-on on if it is off, says so in the status line, and the add-on stays on afterwards. `kernel mesh` builds that part on the default kernel even while the add-on is on. The line is saved with the part, and the kernel menu in the status bar changes it. A script without the line follows the menu. In Python, `cadcraft.part.kernel("exact")` sets the same line.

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
- Sketch text is a line: `text t1 "FRONT" sans 10 5, 20 [angle 15; align center; bold; italic; kern; tracking 5; tabular; stencil 1.5 2 45 3]` is the id, the words in quotes (a line break is `\n`), the font, the size, and where it sits; only the settings that are on are written. A font from the computer or a font file adds `family "Name"` or `file <id> "name.ttf"`, and a text with a color of its own adds `color d93a3a` (six hex digits, without the #). A text along a curve adds `path l1 a1 l2 at start side 1 across above offset 0 upright fit`: the curves' names in the order the text runs (one name for one curve), then where it starts (`start`, `middle`, `end`), the side (`1` or `-1`), `above`, `center` or `below`, the lift in millimeters, and `upright` and `fit` when they are on. Its data lines also say where each letter sits.
- The letters' outlines follow a text as data lines, `#@loops t1 …`, cut into short lines. The app writes them for every text, so a script opens as the same part with no font needed. Change the words, the font, the style, the size or the alignment in the text and the data no longer fits: the app then makes the letters again when it applies or opens the script. Moving or turning a text keeps them.
- A linked pattern is a line after the geometry it copies: `pattern n1 linear 5 20, 0 of l1 p1 p2 -> l2 p3 p4 | l3 p5 p6 | …` (count, step, the originals, then the copies of each step, `-` for a missing one), `pattern n2 circular 6 O 360 of … -> …` (a center point or `x, y`, then the angle), `pattern n3 curve 5 path1 of … -> … [at 0.25; rev; spacing 4; align]`. A grid adds `grid <count2> <dx2>, <dy2>` after the step. The copies stay listed as ordinary geometry above; the pattern line links them again, so they follow the originals.
- In the text you can change a pattern's step, center, angle or path and it is applied. A changed **count** is not: the copies' own lines would be missing, so the line is refused with a note to change the count in the pattern's own dialog.

Saved from the app, the script includes every setting, so it opens as the same part. An imported STEP solid is written inside the script from the app, and as a separate `.step` file named by `step-file` from the command line.

## Ribs and webs

A rib or web step names its sketch (`sketch Sketch2`) and its settings. The line `join no` is what keeps a wall as a body of its own; a rib that joins the part has no `join` line.

```
rib Divider
  sketch Sketch2
  t 2
  side mid
  flip no
  join no
```

## One-line chains

A simple part fits on one line: a start shape, then operations, read left to right (in the lab). Type the line in a text editor, save it as a `.pcscript` file, then on the {{ui:Parameters}} tab, under **Script**, press {{ui:Open script}} and pick the file.

```
box 40 30 10 | round 2 | shell 1.5 | cut (cylinder 5 20 | move 10 0 0)
```

This makes a box with rounded edges, hollows it with the top open and drills it. Each link is an ordinary step in the history (Shape, Fillet, Shell, Shape), so you can select a step and change its numbers in {{ui:Properties}} as usual.

| Write | What it does |
|---|---|
| `box L W H`, `cube S` | Start shapes. Sizes are millimeters; a parameter or an equation without spaces (`w/2`), or one in brackets (`(w - 4)`), works too. |
| `cylinder D H`, `cone D D2 H`, `sphere D`, `torus D d`, `tube D wall H`, `pyramid sides D H`, `wedge L W H`, `ellipsoid D D2 H` | The other start shapes. `D` is a diameter. |
| `prism x,z x,z x,z H` | A start shape from your own outline: corner points on the ground, then the height. It makes a sketch and an Extrude. |
| `move x y z`, `turn a`, `scale s` | Place and size the shape before it: millimeters along X, Y (up) and Z, degrees about the up axis, and a factor on its sizes (its place stays). They add no step. |
| `hole d x z` | A hole right through, along the up axis, at `x z` (the middle when left out). It makes a sketch and a Hole. |
| `round r`, `bevel d` | Fillet or chamfer all sharp edges. Name some with a rule: `round 2 top`, `bevel 1 vertical`, `round 1 where of top and straight`. |
| `shell t` | Hollow to wall thickness `t`, open at the top. `shell 1.5 open bottom` or `shell 1.5 open facing +x` opens another face instead; `out` at the end builds the wall outward. |
| `cut (shape)`, `add (shape)`, `common (shape)` | Subtract, join, or keep what overlaps. The shape inside the brackets takes `move`, `turn`, `scale`, `row` and `ring`. To round or hollow a cut, do it after the cut. It stands where it would stand on its own, so a cylinder rises from its point. |
| `mirror x` | Mirror the body across the plane that flips that axis. |
| `row n spacing x`, `ring n` | Repeat the last cut, add, common or hole in a line, or around the up axis (`ring 6 180` covers 180 degrees). |

- The picks are the rules in **Pick faces and edges by rule** below.
- A shell needs an opening, so `shell` with no `open` opens the top.
- A step may end with a name in quotes: `box 40 30 10 "Base"`. A bar inside quotes does not split the line.
- `part` and `param` lines may stand above a chain, and chain lines may stand beside steps written out in full. A chain takes no indented settings.
- A mistake names the step, the column and the word, and suggests the nearest word the chain knows.

{{ui:Save as one line}} and `partcraft to-script <part> -o part.pcscript --chain` write a part as one line. They do so only when a chain can say everything the part keeps: a part with sketches, edges picked one by one, tables or expectations is refused with the reason, and nothing is lost.

`partcraft build` writes a STEP file from a chain. The exact (OpenCascade) build has no ready shapes, so such a part is built with Exact Solids, which uses the default kernel for the shapes it cannot make: the STEP is then faceted, and the command says so.

## Components

A component is a named piece of model with its own inputs. A script writes it once and places it as often as it likes (in the lab).

```
pcscript 1
component Standoff(height = 10 in 2..80, bore = 3.4)
sketch Ring
  on top
  point c 0, 0
  circle outer c 4
  circle inner c bore / 2
extrude Body
  sketch Ring
  depth = height
end
use Standoff(height = 8) at (0, 0, 0)
use Standoff(height = 8) at (30, 0, 0)
use Standoff(height = 16) at (0, 0, 30)
use Standoff(height = 16) at (30, 0, 30)
```

- `component Name(…)` starts a definition and `end` closes it. The words `component`, `use`, `import` and `end` count only at the left edge of a line.
- An input is `name = number`, `name = number in low..high`, `name = yes` / `no`, or a choice such as `style = round in round|square` (the first word is the value it has unless `use` gives another). The steps inside use the names in numbers and expressions. For a choice, `style` is the position of the picked word (0, 1, 2 …) and `style_square` is 1 when `square` is picked, so `buildWhen "style_square"` switches a step on for it. A step with `buildWhen "name"` is switched off when a yes/no input is `no`. A component sees its inputs only, not the part's parameters.
- `use Name(input = value)` places it. Inputs left out keep their values. A value may be an expression of the part's parameters; when those change, the instance is built again.
- `at (x, y, z)` moves it, in millimeters (Y is up). `turned (a, b, c)` turns it first, in degrees about X, then Y, then Z. `as Label` names it; otherwise the names are `Standoff1`, `Standoff2` and so on.
- A component may use another component. It may not use itself.
- `import "library.pcscript"` takes the components written in that file. With {{ui:Open script}}, select the script and the files it names together.

In the history, each `use` is one folded step with the instance's name. Open it to see the steps inside; their names, and so the names of their faces, start with the instance's name. Select the folder or a step in it, and {{ui:Properties}} shows the instance's inputs, position and turn. Changing one rebuilds that instance only. **This replaces changes made by hand to the steps inside it.** {{ui:Ungroup}} turns an instance into ordinary steps.

{{ui:Save as script}} writes the components and `use` lines back. An instance whose steps were changed by hand is written out step by step instead, so nothing is lost.

To change a definition, edit its text in the [Code view](topic:code-view) or in your script file; there is no on-screen editor for it. A script holds up to 100 components, each with up to 30 inputs, and components may use each other up to eight levels deep. Components add no setting and change none. For a worked example with pictures, see [Build a mounting deck from script components](topic:script-components).

Identical components are built once, also when they are used inside other components. A bolt used by a bracket and by a rail is built one time, however many brackets and rails you place; the status line counts the inner ones too. Instances of the same component with the same input values share one built body, each placed at its own position under its own step names. A part with 200 standoffs in three heights builds three. After a rebuild the status line says how many were built and how many were reused. Changing one instance builds that one; changing the definition builds every distinct one again. An instance is built step by step when it cannot be copied, for example when a later step refers to it, when you changed its steps by hand, or when a cut in it reaches material made before it. Select a step of an instance to find, in Properties, {{ui:Reuse identical components}} and {{ui:Clear cache}}. Reuse works with the standard kernel and lasts until you close the page. Switching {{ui:Reuse identical components}} off builds every instance on its own and gives the same part; {{ui:Clear cache}} forgets the built bodies and builds them again. The switch is on again when the page is next opened.

What reuse does not do: the exact kernels build every instance on its own. An instance that an equation refers to is built step by step too. At most 200 different builds are kept, fewer when they are very detailed; the oldest are dropped first. Reuse shortens building the steps only: naming the faces, drawing the part and listing the history still take longer the more instances there are.

Limits of a moved or turned instance: it may hold sketches, extrudes, revolves, holes, linear and circular patterns, mirrors, fillets, chamfers and shells. A sketch in it may sit on a base plane, a fixed plane, or the start or end face of an extrude that adds material. Its sketches keep their shape but not their relations, because the inputs drive them. A through cut, and a fillet or shell picked by rule, act on the whole part, not only on the instance.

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
- `beside top` (or any face rule): the faces that share an edge with the faces that rule picks, those faces left out. `beside top` on a plain block is the four sides; `beside top and round` is the fillet or hole wall that meets the top.

Edge rules:

- `vertical` and `horizontal` (along the up axis, or square to it), `parallel x` (or `y`, `z`), `straight`.
- `round` (circles and arcs), also `round radius = 4`, `round radius < 4`, `round radius > 4`.
- `length > 20`, `length < 20` (mm).
- `of top` (or any face rule): the edges round those faces; `of top` is the top rim, `of bottom` the bottom rim.
- `outer` and `inner`: the edges on the outside loop of their face, and the edges round holes. `convex` and `concave`: between two flat faces only; on other edges the message says it cannot answer.
- `sharp`, `sharp > 45`, `sharp < 10`: the two faces meet at a turn of more (less) than that many degrees, default over 30; `tangent`: the faces run on smoothly (a turn of 1 degree or less, 5 against a curved face). Edges between two flat faces always have a turn; an edge against a curved face has one only where the built part is at hand (the rule box in the window), else it is skipped.

Join rules with `and`, `or`, `not` and brackets; `and` binds tighter than `or`. `of` and `beside` take the one face rule right after them: `of top and not round` is "the edges of the top face, and not the round ones". Tolerances are fixed: angles 0.5 degrees, lengths and positions one millionth of the part's size. On the default kernel the rules read the part's faces as built; on Exact Solids they read the exact faces. With several bodies in one part the rule looks at the first body. Imported bodies with very many small faces are untested. Rules work in part scripts only: not in sketches, across an assembly, or in CraftScript. To try a rule on the part first, use Select by rule ([Selection filter](topic:selection-filter)), which can also copy the line for the script.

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

`build`, `run`, `check` and `variants` take `--kernel exact` or `--kernel mesh`; an unknown name is refused and the kernels are listed. Without the option, the part's own `kernel` line holds, and a part without one is built as before (OpenCascade, or the mesh kernel when that does not load). `mesh` writes a faceted STEP; `exact` writes true surfaces. A part that Exact Solids cannot build is built whole on the mesh kernel, and the output says which feature and why.

| Command | What it does |
|---|---|
| `info <part>` | Features, parameters, rollback bar, the built solid's volume and size, and each `expect` line met or not |
| `params <part>` | Every parameter and equation with its value |
| `measure <part> [--each-config] [--each-step]` | Volume, area, mass, center of mass and size as one table, a line per configuration or step (see [Measure every configuration and step](topic:scripts-and-cli#measure-every-configuration-and-step)) |
| `history <file> [--no-build]` | The steps in order, each with its kind, its state and what it is built on; for an assembly its parts and joints ([below](topic:scripts-and-cli#ask-a-part-what-depends-on-what)) |
| `deps <file> <name>` | What depends on a step or a parameter, or on a part of an assembly ([below](topic:scripts-and-cli#ask-a-part-what-depends-on-what)) |
| `set <part> width=150 Base.depth==thick` | Forward: change parameters, link numbers (`==` or an expression), set plain numbers |
| `drive <part> Base.depth=12` | Backward: solve the parameter behind a driven number (`--prefer width` picks one) |
| `build <part> --out x.step` | Writes `.step`, `.stl`, `.3mf`, `.glb`, `.usdz`, `.usda`, `.usdc`, `.json`, `.pcscript` or a macro (`.swb`). For USD, `--up y` or `--up z` sets the file's up axis; without it `.usdz` is Y up (viewers on phones) and `.usda` and `.usdc` are Z up |
| `run part.py --out x.step` | Runs a [Python part script](topic:craftscript-python) and writes `.step`, `.stl`, `.3mf`, `.glb` (meters, Y up), `.usdz`, `.usda`, `.usdc` (`--up y|z`), `.json` or `.pcscript`; repeat `--out` for several files. Several scripts at once: `run a.py b.py --out-dir d --format step,stl` (Python is loaded once). `--part file` starts from a part, `--kernel` picks the kernel |
| `build <part> --table sizes.csv --out-dir sizes [--strict-rules]` | One file per design table row. Each row is checked against the part's [rules](topic:design-tables); with `--strict-rules` a row that breaks one fails instead of being built |
| `variants <part> --out-dir d` or `--zip f.zip` | Every configuration as STEP, IFC, DWG and a preview, a variants table and a library item (`--only "A,B"`, `--formats step,ifc,dwg,preview`, `--no-item`); see [Make a variant pack](topic:variant-pack) |
| `script <in.pcscript> -o part.json` | Script to part |
| `to-script <part> -o part.pcscript` | Part to script |
| `grammar --out-dir d` | Writes `pcscript.gbnf` and `pcscript.schema.json`, the same two files as {{ui:Save the grammar…}} |
| `schema [--out-dir d]` | Writes `partcraft-part.schema.json` and `partcraft-assembly.schema.json`, the JSON Schema of the two files; without `--out-dir` prints the part schema. See [The part file format](topic:part-file-format) |
| `schema --check <file> [--json]` | Does a part or assembly file follow the format? Names up to 20 places that do not (exit 1) |
| `guides [<name>]` | Four short guides for writing a script: profile and extrude, patterns, holes and rounds, checking the result. With no name it lists them; with a name it prints the advice and an example script. Save that output as a `.craft` file and `run` it |
| `run part.ts --new --out x.partcraft.json` | Adds the steps a TypeScript script makes with `part` to a new or saved part ([below](topic:scripts-and-cli#build-a-part-from-a-typescript-script)) |
| `run <script.craft>` | Runs a [CraftScript](topic:craftscript) file without the screen (`--part <file>` opens a part for it). `.lua` and [`.ts`](topic:craftscript-typescript) files run the same way (a TypeScript file is type-checked first; `--no-check` skips that); several files run one after another in one workspace; `--lang craft`, `lua` or `ts` names the language when the ending does not |
| `rollback <part> [<feature>]`, `forward <part> [--end]` | Move the rollback bar in the file |
| `report <file> [--json]` | The [Open report](topic:open-report) of any file PartCraft opens (see [the formats](topic:scripts-and-cli#formats-the-command-line-reads-and-writes)), with the format's support level: what was read, what was left out, what is wrong with the result. For a part file, the report kept in it. Exits 1 when there are errors, 0 otherwise. `--json` carries the report and `support` |
| `drawing <part> --out <file> [--view front] [--no-hidden] [--tangent on\|thin\|off] [--overwrite]` | One view of the part's drawing alone, at the part's true size, with no border, title block or dimensions, as `.dxf`, `.svg` or `.dwg` (the ending of `--out`). `--view` is front (the default), top, right, left, back, bottom, iso or a view of the part's own drawing; a part with no drawing gets the standard views. `--no-hidden` leaves the dashed edges out and `--tangent` sets the tangent edges, for this file only. Built with the mesh kernel. Exits 1, with one line saying why, when the part has no solid, the view is unknown or the file exists and `--overwrite` is not given |
| `convert <in> <out>` | Writes a readable part file as `.step`, `.stl`, `.3mf`, `.glb`, `.usdz`, `.usda`, `.usdc`, `.3dm` or `.partcraft.json`; the ending of `<out>` names the format. A `.partcraft-asm.json` is written to `.usdz`, `.usda` or `.usdc` with its parts placed. USD takes `--up y` or `--up z` (default: `.usdz` Y up, the others Z up). Exits 1 when the file cannot be read or has no body to write, 2 for an ending it does not write |
| `formats [--json]` | Every format with its support level, for reading and writing |
| `diff <a> <b> [--ids]` | What differs between the designs of two files, step by step (see [Compare two part files](topic:scripts-and-cli#compare-two-part-files)) |
| `check <part> [--strict] [--report dir]` | The discipline check (below), including the part's `expect` lines. With `--report dir` it also writes a report, four pictures and a STEP file (see [The report](topic:scripts-and-cli#the-report)) |

| `run --fresh <script…>` | Each script in a new process of its own with limits on time (`--time`, seconds, 60), memory (`--memory`, MB, 512), files (`--allow-read <folder>`, `--allow-write <folder>`) and no network ([below](topic:scripts-and-cli#run-someone-else-s-script-safely)). `check --fresh` runs checks the same way |
| `pack <script…> -o job.pcpack` | One file with the scripts, the files they load (`--load name=file`), their parameters and limits (`--name`, `--version`, `--time`, `--memory`) |
| `run job.pcpack [name=value …]`, `check job.pcpack`, `info job.pcpack` | Run, check or list a pack |

`build` writes a STEP file with the part's number and revision and its see-through bodies; `--bodies-as-products` writes each body of a part with two or more as its own product.

`build` also takes `--set name=value` (for this build only) and `--upto <feature>`. Every command takes `--json`. Exit codes: 0 fine, 1 a problem was found, 2 the command was typed wrong, 3 a script was stopped by a limit (`--fresh` and packs). A script is never rewritten in place: give `-o` to save a changed copy.

## Measure every configuration and step

In the lab, 0.16. `measure <part>` prints one table with the number of bodies, volume, surface area, mass, center of mass (x, y, z) and overall size (x, y, z). Y is up. With no option there is one line, for the part as saved: its active configuration and its rollback bar. If the sizes were changed after that configuration was applied, its name is followed by (changed).

- `--each-config` gives a line for every configuration, and `--config <name>` one configuration. A configuration is applied as the app applies it, with its values, the steps it switches off and the part's rules.
- `--each-step` gives a line after each step of the history, including steps past the rollback bar, and `--upto <step>` one step. Suppressed steps and steps a configuration switches off get no line. Before the first solid, a line shows 0 bodies. `--each-config --each-step` gives a block for each configuration.
- Lengths, areas and volumes are in the part's unit, or the one named with `--unit mm|m|in`. Mass is in grams; in kilograms for meters, and in pounds for inches and feet. The mass column is empty where a part or body has no [material](topic:measure#mass-properties). Where bodies have their own materials, the center of mass is weighted by them.
- `--csv` writes a header line and plain numbers, with the unit in the column names. `--json` writes the same numbers as `{ unit, rows }`.
- `--kernel exact` measures true surfaces. On the mesh kernel round shapes are facets, and a note under the table says so.
- A state that does not build has its step and the reason in its line, the other lines are still measured, and the exit code is 1. An unknown configuration or step exits 2 and lists the names that exist.
- The part file is only read.

For example, `node tools/partcraft-cli/partcraft.mjs measure bracket.partcraft.json --each-config --csv > bracket.csv`.

**Try it.** Make a plate 100 × 50 × 10 mm with one 10 mm hole through it, and two [configurations](topic:design-tables), short and long, that set the length to 60 and 200. Save the part as `plate.partcraft.json`.

1. `measure plate.partcraft.json --each-config --kernel exact` gives two lines: a volume of about 29214.6 mm³ for short and 99214.6 mm³ for long.
2. Set the length back to 100, save again and run `measure plate.partcraft.json --each-step --kernel exact`. The line after the extrude shows 50000 mm³ and the line after the hole about 49214.6 mm³.

## Compare two part files

In the lab, 0.16. `diff <a> <b>` lists what differs between the designs of two files. Steps are matched by kind, name and place, not by their internal numbers, so a part rebuilt by hand in another file compares step for step. References between steps, such as the sketch a hole uses or the steps a pattern copies, are compared through that matching. A renamed step is matched by its kind and order, and the new name is listed.

- Each side can be a `.partcraft.json` file, a `.pcscript` or a file that opens as a part with its history. A file that is read as bodies only, such as STEP, is refused.
- One line names each step that differs (changed, added, removed or moved), then each value as it is in the first file and in the second. Named values and equations, materials and colors, configurations and other settings follow, then a line with the counts.
- Sketches are compared curve by curve in the order they were drawn. When two sketches cannot be lined up this way, one line says how many curves each has.
- The name of the part itself is not compared, and numbers that differ only beyond the ninth digit count as the same.
- `--ids` matches steps by their internal numbers instead, for two states of one part: it lists what [Compare a restore point](topic:restore-points#compare-a-restore-point) lists.
- Exit code 0 means the designs are the same, 1 that they differ or a file could not be read, 2 that the command was typed wrong. `--json` carries the whole comparison.

## Ask a part what depends on what

In the lab. `history <file>` lists the steps in order: number, name, kind, state and, after `on:`, the steps each one is built on. A step is built on the sketch it uses and on the steps that made the faces and edges it refers to. A hole has a position sketch of its own, so it is listed on that sketch and on the step whose face the sketch sits on.

- The state is built, suppressed, after the bar (below the rollback bar) or failed with its message. The part is built once to find it, and the command exits with 1 when a step fails. `--no-build` skips the build and leaves only suppressed and after the bar.
- A sketch line also counts its curves, dimensions and relations, and says whether it is fully defined, over defined or how many degrees of freedom are left.

`deps <file> <step or parameter>` answers for one name:

- For a step: everything it is built on (all the way up), the steps that use it directly, and everything downstream, in the order of the history.
- For a parameter: the equations that use it, the steps whose numbers it drives and what is downstream of them. Other uses, such as a configuration or a script, are listed after that.
- When a step and a parameter have the same name, add `--step` or `--param`. An unknown name lists the nearest ones and exits with 2.

For an assembly file, `history` lists the parts (name, file, copies, fixed or free), then the joints with the two parts each one ties, then the sub-assemblies, indented. `deps <file> <part>` lists the joints and other links that use a part (couplings, rigid groups, patterns, mirrors, hole sets, a linked file) and the parts they tie it to.

A file of another program that opens with its steps works like a part. When only names were read, `history` prints those names and says that the steps themselves were not read, and `deps` stops with the same sentence. `--json` gives the same facts from both commands.

## Build a part from a TypeScript script

A [TypeScript script](topic:craftscript-typescript) that uses `part` adds its steps to a part with no window open.

```
partcraft run plate.ts --new --out plate.partcraft.json
partcraft run boss.ts --part plate.partcraft.json --out boss.step
```

`--new`, or no `--part`, starts from an empty part. `--part` adds the new steps after the ones the part has; the file you name there is changed only if `--out` names it too. `--out` saves a `.partcraft.json` or writes any format `build` writes (`.step`, `.stl`, `.3mf`, `.glb`, `.usdz`, `.usda`, `.usdc`), and can be given more than once. Without `--out` the steps are checked and listed, and nothing is saved.

The run lists the steps it added. Opened in PartCraft they are ordinary steps in the history. With several scripts, each one's steps are in the part before the next script starts.

If a step is refused (a fillet too large for the part), the message names the script and the line, the exit code is 1 and no file is written. The same holds for a script with a type finding or an error.

The steps are checked on the mesh kernel, as in the app, unless `--kernel exact` or the part's own `kernel` line asks for the exact one. A file such as `.step` is then built on the kernel `build` would use, and nothing is written if a step fails there.

A script can also change and remove the steps of a saved part (see
[Change the steps that are there](topic:craftscript-typescript#change-the-steps-that-are-there)):

```
partcraft run edit.ts --part in.partcraft.json --out out.partcraft.json
```

The run says how many changes it made. If one is refused, nothing is written.

The checks `part.expect.…` ([TypeScript scripts](topic:craftscript-typescript)) work here too: a failed one keeps none of the script's steps.

## Use PartCraft from your own program

The package `@getcadcraft/partcraft` gives a program the same `part` calls, with no window: `openPart(bytes)` or `newPart(name)`,
then read, change, add and remove steps, `await part.build()` (volume, bodies and the errors by step), `part.toJSON()`,
`await part.export('step')` (also `'stl'`, `'3mf'`, `'glb'`) and `await runScript(text, { part })` for a TypeScript script.
It has three entries: the package itself for Node, `/browser` for a web page and `/worker` for a web worker. It reads and writes
no files and makes no network calls of its own. The package is not on a public registry; it is installed from its `.tgz` file
(`npm install ./getcadcraft-partcraft-0.16.0.tgz`), which holds a README with the examples. You make the file from a copy of the
CadCraft source with `node tools/partcraft-cli/package/pack.mjs`; it is written to the `tmp` folder. The package is in the lab.

```js
const part = await openPart(fs.readFileSync('block.partcraft.json'));
part.step('Block').set({ depth: 30 });
fs.writeFileSync('block.step', await part.export('step'));
```

- Changes wait until `await part.apply()`, `build()` or `export()`, then go in all together or not at all. `toJSON()` refuses
  while changes wait. A refused change throws an error that names the step and why; take your step handles again after it.
- The package holds the mesh kernel and Exact Solids. `build()` uses Exact Solids unless you pass `{ kernel: 'mesh' }`; a step
  Exact Solids cannot build is built with the mesh kernel, and `note` in the result says so.
- `runScript` checks the script's types only when you pass it the TypeScript compiler.

## Run someone else's script safely

```
partcraft run --fresh job.craft --time 30 --memory 256
partcraft run --fresh plate.ts boss.ts --new --out plate.step --allow-read data
```

With `--fresh` every script gets a new process. It starts clean: one script does not see another's variables. A TypeScript script's part is handed to the next one, so the part comes out as without `--fresh`, and nothing is written to `--out` unless every script passed. `--save-ws` saves the last script's workspace.

What is limited:

- **Time** (`--time`, default 60 seconds): the script's own time, counted once the program has loaded. Over it, the process is ended and the line says `job.craft: stopped: over 30 s`.
- **Memory** (`--memory`, default 512 MB): the whole process is measured about five times a second, so a fast script can pass the number for a moment before it is stopped. The program itself needs about 200 MB of it.
- **Files**: a script reads its own folder, the files named on the command line and the `--allow-read` folders. It writes only to `--out`, `--out-dir`, `--save-ws` and the `--allow-write` folders. A link that leads outside is refused. A Python script cannot see the computer's files at all: what it writes stays inside its interpreter.
- **Network**: none. The script languages have no call for it, and the script's process has the web calls and network modules taken away.

The exit code of the whole run is 0 when all passed, 1 when a script failed, 2 when the command was typed wrong and 3 when a limit stopped a script (3 wins over 1). `--json` gives one record for each script: name, process number, exit code, seconds, peak MB and the limit that stopped it.

:::note
These are limits set by this program on one computer, using Node's permission switch and our own checks. They are not a container or a separate user account. For a script you have reason to distrust, run it on a computer or in a virtual machine that holds nothing you care about.
:::

### Packs

`partcraft pack sizes.pcscript report.craft --load t=table.csv -o job.pcpack` puts the scripts (`.pcscript`, `.craft`, `.lua`, `.ts`, `.py`), the loaded files and their SHA-256 sums into one file. Only the files you name go in; `pack` warns when a script reads a file by a name that is not there. The same files give the same bytes.

`partcraft run job.pcpack width=2in --out part.step` unpacks it, refuses a changed file by name, sets the parameters and runs the scripts in order, always as `--fresh` with the pack's limits. A part script builds the part the later scripts work on. A value outside a parameter's slider range, with the wrong unit, or one the part cannot be built with is refused before anything runs. `--out-dir <folder>` writes `<pack name>.step` (or `--format`), and files a script saves go there.

You may lower a pack's limits. Raising them, or `--allow-read` and `--allow-write`, needs `--trust`. A pack states its own limits, so read them with `partcraft info job.pcpack` first. `partcraft check job.pcpack` checks the file, its sums and every script; a script other than a part script is checked by running it with nothing saved.

## Formats the command line reads and writes

`report` and `convert` open a file the way {{ui:File}} › {{ui:Open}} does. To check or convert a folder of files, call them in a loop, for example `for f in supplier/*.ipt; do node tools/partcraft-cli/partcraft.mjs convert "$f" "${f%.*}.step"; done`. `formats` prints this table:

| Format | Extensions | Support level | Testing | Written by `convert` |
|---|---|---|---|---|
| PartCraft part | `.partcraft.json` | Bodies with their history | Good | PartCraft part |
| PartCraft script | `.pcscript` | Bodies with their history | Good |  |
| STEP (AP203, AP214, AP242) | `.step` `.stp` `.p21` `.stpz` | Bodies with colors | Good | Exact surfaces where the source has them |
| STL | `.stl` | Bodies only | Good | Triangles |
| 3MF | `.3mf` | Bodies only | Good | Triangles |
| GLB (binary glTF) | `.glb` | Not read |  | Triangles |
| 3DM (Rhino) | `.3dm` | Bodies only | Partial | Exact surfaces where the source has them |
| OBJ | `.obj` | Bodies only | Good |  |
| PLY | `.ply` | Bodies only | Early |  |
| BREP (OpenCASCADE) | `.brep` `.brp` | Bodies only | Early |  |
| NASTRAN bulk data | `.nas` `.bdf` `.dat` | Bodies only | Early |  |
| DXF | `.dxf` | A sketch | Partial |  |
| DWG (3D content) | `.dwg` | Bodies only | Partial |  |
| .sc design | `.sc` `.solidcraft` | Bodies with colors | Early |  |
| KiCad board | `.kicad_pcb` | Bodies only | Partial |  |
| FreeCAD | `.fcstd` | Bodies only | Good |  |
| SolidWorks part and assembly | `.sldprt` `.sldasm` | Bodies only | Partial |  |
| Fusion design | `.f3d` `.f3z` | Bodies with colors | Good |  |
| Solid Edge | `.par` `.psm` `.asm` | Bodies only | Partial |  |
| Inventor | `.ipt` `.iam` | Bodies with names | Early |  |
| CATIA V5 part | `.CATPart` | Bodies only | Early |  |
| Creo part | `.prt` `.asm` | Bodies only | Early |  |
| NX part | `.prt` | Bodies only | Early |  |
| Alibre part | `.ad_prt` | Bodies only | Early |  |
| IGES | `.igs` `.iges` | Bodies only | Partial |  |
| OpenUSD | `.usd` `.usda` `.usdc` `.usdz` | Bodies only | Partial | Triangles (not `.usd`) |
| ACIS / ShapeManager | `.sat` `.sab` `.smt` `.smb` | Bodies only | Early |  |
| Parasolid transmit | `.x_t` `.x_b` `.xmt_txt` `.xmt_bin` | Bodies only | Early |  |
| IronCAD | `.ics` | Bodies only | Early |  |
| 3D XML | `.3dxml` | Bodies only | Early |  |
| Creo View | `.pvz` | Bodies only | Early |  |
| eDrawings | `.eprt` `.easm` | Bodies only | Partial |  |

**Support level** and **Testing** mean what they mean in [Parts from other CAD programs](topic:file-formats#parts-from-other-cad-programs-support-levels).

- The CAD formats read through the conversion engine use reader modules kept in `tmp/convert-wasm` of the source folder (or the folder named by `PARTCRAFT_ENGINE_DIR`). A module that is not there is downloaded once and kept.
- A `.step` or `.3dm` written from a STEP file or a conversion engine format has exact surfaces where the source has them, and keeps every body of the file, open surfaces too. From a mesh it is flat triangles. Either way it keeps the file's own axes.
- A file that opens as a part (FreeCAD, `.sldprt`, `.sc`, KiCad, DWG or DXF solids) is written as {{ui:File}} › {{ui:Export}} writes that part with the mesh kernel: faceted, and a STEP is Y up.
- A 2D drawing and an assembly can be reported but not converted. Add-on readers are not used on the command line.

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

## An assembly from a script

`partcraft generate` writes an assembly file from a sub-assembly script and values: see [A sub-assembly from a script](topic:sub-assembly-from-a-script).

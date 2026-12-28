# partcraft — PartCraft from the command line

Node 24. Runs PartCraft's own DOM-free modules from `public_html/assets/apps/partcraft/dev` and builds with the same exact
kernel (OpenCascade, `public_html/assets/vendor/replicad-opencascadejs/current`). When OpenCascade cannot load, it builds
with manifold-3d (faceted; fillets, chamfers, shells and imports are not built) and says so. `--kernel mesh` forces that.

```
node tools/partcraft-cli/partcraft.mjs <command> <part> [options]
```

`<part>` is a `.partcraft.json` or a `.pcscript`. Commands that change a part write a `.json` back in place, or to
`-o/--out`. A `.pcscript` is never rewritten in place (its comments would be lost): give `-o`.
Every command takes `--json`. Exit codes: **0** ok · **1** problems (a check finding, a failing feature, an equation error,
an ambiguous `drive`, a script error) · **2** bad usage.

| Command | |
|---|---|
| `info <part> [--no-build]` | features (status, rollback bar), parameter/equation counts, the solid's volume, area, size |
| `params <part>` | variables (expression → value) and equations (target → value) |
| `set <part> name=value …` | forward. A parameter (`width=150`, `margin=bolt*1.5`; a new name adds it), a number by name (`Base.depth=12`, `Sketch1.D3=40`, `"Hole1 diameter=8"`, or the key `f2.depth`); `Base.depth==thick` (or any expression) links it. A plain number on a driven number is refused with the way out. |
| `drive <part> <target or var>=<number> [--prefer v]` | backward: solves the driving parameter through the equation chain; several → exit 1 listing them |
| `measure <part> [--config n\|--each-config] [--upto step\|--each-step]` | volume, area, mass, center of mass and size as one table; `--unit mm\|m\|in`, `--csv`, `--json`, `--kernel`. Reads only |
| `build <part> --out f.step\|.stl\|.3mf\|.obj\|.glb\|.gltf\|.json\|.pcscript\|.swb` | mesh outputs take `--unit mm\|m\|in`, `--up y\|z` and `--facets coarse\|normal\|fine`; `--set k=v` (this build only), `--upto <feature>` (built up to and including it), `--format ap214` for an AP214 STEP; `--face-names` writes each face of the STEP with its name, `--face-list` adds `<file>-faces.csv` |
| `build <part> --table t.csv --out-dir d [--format step]` | one file per design-table row, named by the row |
| `script <in.pcscript> -o part.json` | script → part (a `step-file` is read beside the script) |
| `to-script <part> -o x.pcscript [--exact]` | part → script (+ the STEP of each import beside it); `--exact` writes every digit |
| `guides [<name>]` | the script technique guides (profile and extrude, patterns, holes and rounds, checking the result): no name lists them; a name prints the advice as comments and an example, so `guides patterns > patterns.craft` then `run patterns.craft` works (`one-program` is TypeScript: save it as `.ts`). The same text an assistant reads in the app. An unknown name exits 2 and lists the names |
| `schema [--out-dir d]`, `schema --check <file> [--json]` | the part and assembly file formats as JSON Schema (without `--out-dir` prints the part schema); check a file, up to 20 places, exit 0 or 1. Format: the app's help topic *The part file format* |
| `rollback <part> [<feature> \| --steps n]` | bar up one feature (default), n, or above a feature |
| `forward <part> [--steps n \| --end]` | bar down |
| `history <file> [--no-build]` | the steps in order with kind, state and what each is built on; an assembly: parts, joints, sub-assemblies (`history.mjs`) |
| `deps <file> <step or parameter> [--step\|--param]` | what it is built on, what uses it, everything downstream; an assembly part: its joints and other ties |
| `report <file> [--json]` | the Open report of any file PartCraft opens, with the format's support level (`open-any.mjs`) |
| `drawing <part> --out f.dxf\|.svg\|.dwg` | one view alone at true size (`--view front\|top\|right\|left\|back\|bottom\|iso`, `--no-hidden`, `--tangent on\|thin\|off`, `--overwrite`); exit 1: no solid, unknown view, file exists |
| `convert <in> <out>` | to `.step .stp .stl .3mf .obj .glb .gltf .3dm .partcraft.json` (mesh outputs take `--unit`, `--up`); exit 1 unreadable or no body |
| `formats [--json]` | every format and its support level (`dev/open-formats.js`) |
| `check <part> [--strict] [--no-build]` | the operator-discipline lint (below) |
| `check <part> --report <dir> [--size 800] [--no-step] [--no-pictures]` | the lint plus `report.json` (expect lines, closed/outward/self-cut test of the triangles, volume, area, centre of mass, size, parameters, kernel), `front.png` `top.png` `right.png` `iso.png` (software-rendered, the same on every machine) and `part.step`; exit 1 when a feature fails, an expect line is not met, the solid is not closed or cuts itself |

## check

Errors (exit 1): over-defined sketches (conflicting or redundant relations, named), features that fail to build (exact
kernel), parameter errors and cycles, equation errors. Warnings: under-defined sketches (degrees of freedom), numbers typed
into features/dimensions that no parameter drives (only fields that matter in the feature's mode; a 360° full turn is
not counted), parameters no equation uses, equations whose stored value is stale, suppressed features, the rollback bar
not at the end. `--strict` makes every warning an error.

`--report` tests the triangles only: closed (every edge shared by two oppositely wound triangles), outward (positive volume), no triangle edge through a triangle that does not touch it (not run above 20,000 triangles; flat overlaps are not tested). It does not call a part valid beyond that. Assemblies are refused (exit 2); the Exact Solids add-on is not loaded from the command line. Pictures are drawn by `report.mjs` (z-buffer, no GPU, no fonts, no dependency).

## Build a part from a TypeScript script

```
node tools/partcraft-cli/partcraft.mjs run tools/partcraft-cli/examples/plate.ts --new --out plate.partcraft.json
node tools/partcraft-cli/partcraft.mjs run boss.ts --part plate.partcraft.json --out boss.step
```

The script's `part` calls (the same as in the Script workspace) become ordinary steps of the part, applied through `feature-edit.js` (`tsrun.mjs`). `--new` or no `--part` starts empty. Without `--out` nothing is saved. A refused step prints the tool's sentence with `file.ts:line`, exits 1 and writes nothing. Steps are checked on the mesh kernel (`--kernel exact` or the part's `kernel` line: the exact one); files such as STEP are built on the kernel `build` uses. Test: `node tools/partcraft-test/test-mw1422-cli.mjs`.

## Fresh processes with limits, and packs

`run --fresh` (and `check --fresh`) gives every script a process of its own: `--time <s>` (60), `--memory <MB>` (512), `--allow-read <dir>`, `--allow-write <dir>`, no network. `pack <script…> [--load name=file] -o job.pcpack` makes one file; `run job.pcpack [name=value]`, `check` and `info` read it (`--trust` to raise its limits). Exit codes add 3: stopped by a limit. Limits set by this program, not a container; see the help topic "Scripts and the command line". Code: `fresh.mjs` (parent), `confine.mjs` (child), `pack.mjs`, `freshcmd.mjs`. Tests: `tools/partcraft-test/test-fresh-run.mjs` (`limits|files|net|state`) and `test-pack-cli.mjs`.

## Example

```
$ node tools/partcraft-cli/partcraft.mjs script examples/bracket.pcscript -o bracket.partcraft.json
Wrote bracket.partcraft.json: 4 features, 5 parameters, 8 equations.
$ node tools/partcraft-cli/partcraft.mjs drive bracket.partcraft.json HoleCentres.D3=130
error: HoleCentres D3 (horizontal distance) depends on width, bolt. Pick which one to change.
Pick one with --prefer: width, bolt.
$ node tools/partcraft-cli/partcraft.mjs drive bracket.partcraft.json HoleCentres.D3=130 --prefer width
width: 120 → 142.75, so that HoleCentres D3 (horizontal distance) = 130.
  driven: Plate D1 (distance): 120 → 142.75
  driven: HoleCentres D3 (horizontal distance): 107.25 → 130
Wrote bracket.partcraft.json.
$ node tools/partcraft-cli/partcraft.mjs build bracket.partcraft.json --table sizes.csv --out-dir sizes
```

The script format is described at the top of `public_html/assets/apps/partcraft/dev/script.js` and in the help topic
"Scripts and the command line". `.swb` output needs builder B's `swmacro.js` (`partToSwb(part, {regen, name})`); the macro
is written as Windows-1252 with CRLF and has not been run in SolidWorks (it is not available here).

Tested by `node bin/test-partcraft-params.mjs` (section "command line tool", spawned).

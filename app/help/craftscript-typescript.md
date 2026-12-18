---
title: Scripts in TypeScript
summary: Write part scripts in TypeScript: checked before they run, profiles whose types say whether they are closed and flat, the script tools by name with their arguments shown as you type, the partcraft.d.ts file for your own editor, and one bracket written in all four script languages.
section: reference
order: 63
keywords: TypeScript, typescript, ts, .ts, types, type check, profile is open, profile is not flat, draw, lineTo, close, revolve, cut, partcraft.d.ts, declaration file, extrude, bracket, JavaScript, script, language, typed, interface, generics, four languages
---

TypeScript is a language of the [Script workspace](topic:craftscript). Choose **TypeScript** in the language box above the editor (a `.ts` file opens in TypeScript by itself). It uses the same built-in tools and the same variables as CraftScript, Lua and Python.

:::note
Scripting is a preview, and TypeScript is in the lab. PartCraft **checks a TypeScript script before it runs it**: a script with a finding does not run.
:::

## A bracket

Paste this into the editor and press {{key:F5}}. It makes an L-shaped plate 6 mm thick with a hole near each end.

```
type Point = [number, number];
const size: number = 60, leg = 20, thickness = 6;

function circle(cx: number, cy: number, r: number, n = 32): Point[] {
  return Array.from({ length: n }, (_, i): Point =>
    [cx + r * Math.cos(2 * Math.PI * i / n), cy + r * Math.sin(2 * Math.PI * i / n)]);
}

const outline: Point[] = [[0, 0], [size, 0], [size, leg], [leg, leg], [leg, size], [0, size]];
const holes = [circle(size - 10, 10, 4), circle(10, size - 10, 4)];
show(extrude(outline, thickness, holes));
```

`extrude(profile, height, holes)` takes a closed profile, or a list of `[x, y]` corners, and pulls it along +Z. The holes are outlines too, inside the profile and not touching it or each other. Sizes are in millimeters. While the caret is inside the brackets of a tool, a line under it shows the tool's arguments.

To keep the bracket in the part as a step of the history, press {{ui:Use as a feature in this part}} ([Script feature](topic:script-feature)).

## The same part in four languages

The bracket above, once more in each of the other languages. All four give the same solid.

CraftScript:

```
size = 60; leg = 20; thickness = 6;
a = 2*pi*(0:31)'/32;
c = [4*cos(a), 4*sin(a)];
outline = [0 0; size 0; size leg; leg leg; leg size; 0 size];
holes = {c + repmat([size-10, 10], 32, 1), c + repmat([10, size-10], 32, 1)};
show(extrude(outline, thickness, holes));
```

Lua:

```
local size, leg, thickness = 60, 20, 6
local function circle(cx, cy, r)
  local p = {}
  for i = 0, 31 do
    local a = 2 * math.pi * i / 32
    p[#p + 1] = {cx + r * math.cos(a), cy + r * math.sin(a)}
  end
  return cs.tensor(p)
end
local outline = cs.tensor({{0,0}, {size,0}, {size,leg}, {leg,leg}, {leg,size}, {0,size}})
cs.show(cs.extrude(outline, thickness, cs.cell({circle(size - 10, 10, 4), circle(10, size - 10, 4)})))
```

Python:

```
import math
size, leg, thickness = 60, 20, 6

def circle(cx, cy, r, n=32):
    return [[cx + r * math.cos(2 * math.pi * i / n), cy + r * math.sin(2 * math.pi * i / n)] for i in range(n)]

outline = [[0, 0], [size, 0], [size, leg], [leg, leg], [leg, size], [0, size]]
cs.show(cs.extrude(outline, thickness, [circle(size - 10, 10, 4), circle(10, size - 10, 4)]))
```

## Checked before it runs

A moment after you stop typing, PartCraft checks the script's types. Each finding gets a wavy underline and a line above the code; click the line to go there. {{ui:Run}} refuses while there is a finding, so no geometry is built from a mistaken script. The check also runs for a Script step when it rebuilds and on the command line. The Script step dialog has no underline: a refused run names the line there. A script or a saved Script step with a type mistake that ran in an earlier lab build is now refused, until you fix the line it names.

It finds, among others, a tool or variable name that does not exist, a misspelled option (`heigth` for `height`), a text where a number is declared, and an open or bent profile given to `extrude`, `revolve` or `cut`.

The check uses the TypeScript compiler, about 9 MB, fetched the first time a TypeScript script is checked. The other script languages never fetch it. A type written as `any` is not checked, and values from the workspace, `part()` and most tools are `any`.

## Profiles

A drawing call returns a profile. Its type says whether it is open or closed and whether it is flat.

| Call | Makes |
|---|---|
| `draw([x, y])`, then `.lineTo([x, y])`, `.arcTo(through, end)` | an open outline |
| `.close()` | the closed profile |
| `rect(width, height, corner)` | a closed rectangle |
| `circle(radius, center, sides)` | a closed circle of straight sides (64 unless you say) |
| `polygon(points)` | a closed profile through the points |
| `.flatten()` | the same outline on the drawing plane, after points with a third coordinate |

`extrude`, `revolve` and `cut` take only a closed, flat profile. A plain list of `[x, y]` corners counts as one. Drawing back to the start point does not close an outline: `.close()` does.

```
const side = draw([0, 0]).lineTo([30, 0]).lineTo([15, 20]).close();
show(extrude(side, 10));
```

```
const ring = rect(2, 5, [20, 0]);            // x = distance from the axis, y = height
show(revolve(ring, { angle: 270 }));

const block = extrude(rect(40, 30), 12);
show(cut(block, circle(4, [10, 10])));       // right through
show(cut(block, rect(10, 10, [25, 15]), 5)); // 5 mm down from the top
```

- `extrude(profile, height, holes)` or `extrude(profile, { height, holes })`.
- `revolve(profile, angle, segments)` turns the profile about the axis, which comes out along +Z. The angle is in degrees (360 unless you say), and every x must be 0 or more.
- `cut(solid, profile, depth)` removes the profile from a closed mesh, down from its top. Without a depth it cuts right through.
- `revolve` and `cut` work in the other script languages too; the types that check the profile before a run are TypeScript's.

The results are triangle meshes, so circles, arcs and turned faces are flat facets. `cut` goes through the mesh engine, which keeps points in single precision: about 0.0001 mm on a part 1 m across.

## What a TypeScript script sees

- Every built-in tool by its name (`extrude`, `meshBox`, `show`, `param`), and the same as `cs.name(…)`. A variable of your own with the same name wins.
- `cs.call('eig', 2, A)` for a tool with several results, as an array: `const [V, D] = cs.call('eig', 2, A);`
- Lists of numbers go to a tool as they are, and results come back as arrays counted from 0. A mesh stays a mesh; `m.nodes` and `m.elems` read it.
- `ws.name` reads and writes the workspace; the script's top-level variables land there. `print` and `console.log` write to the console.
- `Math`, `JSON`, `Object.keys` and `entries`, `Array.from`, and the everyday methods of arrays and texts.
- A step in the history declares its values in the first lines: `// input width = 40 in 10..100 step 1`. Add `declare const width: number;` for your editor.

## One example for each group of tools

Meshes:

```
show(meshBox(40, 10, 6));
show(meshMove(meshCylinder(5, 20, 32), 20, 5, 0));
```

Distance fields:

```
const ball = field_sphere([0, 0, 0], 10);
show(to_body(ball, 1));
```

Matrices:

```
const x = linsolve([[4, 1], [1, 3]], [[1], [2]]);
print(x);
```

Plain math and lists:

```
const t = linspace(0, 2 * pi(), 50);
plot(t, t.map((v: number) => Math.sin(v)), 'title', 'A sine');
```

Engineering:

```
const m = material('steel');
print(m);
```

Nodes (curves and surfaces):

```
const ring = nd_circle(nd_point(0, 0, 0), 10, nd_vector(0, 0, 1));
print(nd_curve_length(ring));
```

Files:

```
const data = { width: 40, holes: 2 };
save('plate.json', data);
```

## What is read and what is not

Read: types on variables, parameters and results, `interface`, `type`, generics, `as`, `satisfies`, `!`, optional values; `const` and `let`, functions and arrows, loops, `switch`, `try` and `throw`, destructuring, spread and template texts.

Not read, with a message and the line: `enum`, `namespace`, classes and `this`, decorators, `async` and `await`, regular expressions, and importing anything but `partcraft`.

The script runs in the same sealed place as the other languages: no network, no files of yours, no page.

## In your own editor

In the panel's {{ui:Library}} tab, {{ui:Save TypeScript types}} downloads `partcraft.d.ts`: every script tool with its arguments, written from the tools this version has. Put it beside your `.ts` files. {{ui:Save}} in the Script group downloads the script as `.ts`, and {{ui:Open}} reads it back. On the command line, `partcraft run part.ts` checks it and then runs it (`--no-check` skips the check) ([Scripts and the command line](topic:scripts-and-cli)).

## Related

- [Write and run scripts](topic:craftscript)
- [Scripts in Lua](topic:craftscript-lua)
- [Scripts in Python](topic:craftscript-python)
- [Script feature](topic:script-feature)

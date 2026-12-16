---
title: Coming from other code CAD
summary: For people who write parts as code elsewhere (OpenSCAD, CadQuery, Replicad, JSCAD, Three.js): one bracket in their styles and in PartCraft's three ways, with the words and habits that differ.
section: switching
order: 12
keywords: code CAD, script CAD, programmatic CAD, parts as code, OpenSCAD, openscad, scad, CadQuery, cadquery, build123d, Replicad, replicad, JSCAD, OpenJSCAD, Three.js, three.js, threejs, ExtrudeGeometry, CSG, difference, union, linear_extrude, workplane, migrate, switching, coming from
---

If you write parts as code somewhere else, this page puts your kind of script beside ours. The example is one small bracket: a plate 60 x 40 x 5 mm, corners rounded with a 6 mm radius, four 5 mm holes with their centres 8 mm in from the edges. By hand its volume is (60 × 40 − (4 − π) × 6²) × 5 − 4 × π × 2.5² × 5 = 11452.8 mm³.

## The bracket as you may know it

These are short sketches in the style of each tool, to read beside ours. PartCraft does not run them.

Nested operations on solids (OpenSCAD):

```
$fn = 64;
difference() {
  linear_extrude(height = 5)
    offset(r = 6) offset(delta = -6) square([60, 40]);
  for (x = [8, 52], y = [8, 32])
    translate([x, y, -1]) cylinder(d = 5, h = 7);
}
```

A Python chain on work planes (CadQuery):

```
import cadquery as cq
bracket = (cq.Workplane("XY")
    .box(60, 40, 5, centered=False)
    .edges("|Z").fillet(6)
    .faces(">Z").workplane(centerOption="CenterOfMass")
    .rect(44, 24, forConstruction=True).vertices()
    .hole(5))
```

Shape objects in JavaScript (Replicad), centred on the origin:

```
import { drawRoundedRectangle, drawCircle } from "replicad";
let plate = drawRoundedRectangle(60, 40, 6).sketchOnPlane("XY").extrude(5);
for (const x of [-22, 22])
  for (const y of [-12, 12])
    plate = plate.cut(drawCircle(2.5).translate(x, y).sketchOnPlane("XY").extrude(5));
export default () => plate;
```

A shape with holes, extruded into triangles for display (Three.js):

```
const s = new THREE.Shape();
s.moveTo(6, 0).lineTo(54, 0).absarc(54, 6, 6, -Math.PI / 2, 0)
  .lineTo(60, 34).absarc(54, 34, 6, 0, Math.PI / 2)
  .lineTo(6, 40).absarc(6, 34, 6, Math.PI / 2, Math.PI)
  .lineTo(0, 6).absarc(6, 6, 6, Math.PI, 1.5 * Math.PI);
for (const [x, y] of [[8, 8], [52, 8], [52, 32], [8, 32]])
  s.holes.push(new THREE.Path().absarc(x, y, 2.5, 0, 2 * Math.PI, true));
const geometry = new THREE.ExtrudeGeometry(s, { depth: 5, bevelEnabled: false, curveSegments: 32 });
```

## Which of our ways to take

| Way | What you get | Faces |
|---|---|---|
| Part script (`.pcscript`) | A feature history: sketch, extrude, fillet, hole. Edit it by hand afterwards | Planes and cylinders, known as such. The exact STEP export writes them as true surfaces |
| [Script feature](topic:script-feature), with field tools | One step in the history whose shape your program computes | Voxel based: a mesh of triangles worked out on a grid. No true faces; the voxel size sets the accuracy |
| `cadcraft.part` in the Python add-on | A Python program that adds the same features as the part script | The same as the part script |

On screen, and in the volume PartCraft shows, round faces are fine facets in every way: see [The mesh kernel](topic:solid-kernels). The three scripts below agree with the hand figure within 0.5 %.

## The bracket as a part script

Save this text in a file named `bracket.pcscript`. Then on the {{ui:Parameters}} tab, under **Script**, press {{ui:Open script}} and pick the file. The format is described in [Scripts and the command line](topic:scripts-and-cli).

```
pcscript 1
part "Bracket"

param length = 60
param width = 40
param thick = 5
param corner = 6
param hole = 5
param inset = 8

sketch Outline
  on top
  point p1 0, 0
  point p2 60, 0
  point p3 60, 40
  point p4 0, 40
  line l1 p1 p2
  line l2 p2 p3
  line l3 p3 p4
  line l4 p4 p1
  coincident p1 O
  horizontal l1
  horizontal l3
  vertical l2
  vertical l4
  distance l1 = length
  distance l4 = width

extrude Plate
  sketch Outline
  depth = thick

fillet Corners
  edges where vertical
  r = corner

sketch Centres
  on face Plate end
  point h1 8, 8
  point h2 52, 8
  point h3 52, 32
  point h4 8, 32
  hdistance O h1 = inset
  vdistance O h1 = inset
  hdistance O h2 = length - inset
  vdistance O h2 = inset
  hdistance O h3 = length - inset
  vdistance O h3 = width - inset
  hdistance O h4 = inset
  vdistance O h4 = width - inset

hole Holes
  sketch Centres
  d = hole
  through

expect size x = 60 within 0.01
expect size y = 5 within 0.01
expect size z = 40 within 0.01
expect volume between 11400, 11510
```

The `expect` lines are checked at every rebuild. They hold for the numbers above: change a parameter and change them too.

## The bracket as a script feature

On the {{ui:Parameters}} tab, under **Script**, choose {{ui:Script feature}}. Replace the starter text with this one, press {{ui:Apply script}}, and set {{ui:Result}} to {{ui:New bodies}} (the starter is set to {{ui:Cut}}). The first run loads Python, which takes a few seconds.

```
def part(length=60.0, width=40.0, thick=5.0, corner=6.0, bore=5.0, inset=8.0, voxel=(0.5, 0.5, 2.0)):
    mid = [length / 2, thick / 2, -width / 2]        # Y is up; the plate runs towards -Z
    across = cs.field_box(mid, [length / 2 - corner, thick / 2, width / 2])
    along = cs.field_box(mid, [length / 2, thick / 2, width / 2 - corner])
    posts = [cs.field_cylinder([x, 0, -z], [x, thick, -z], corner)
             for x in (corner, length - corner) for z in (corner, width - corner)]
    plate = cs.field_union(across, along, *posts)
    holes = [cs.field_cylinder([x, -1, -z], [x, thick + 1, -z], bore / 2)
             for x in (inset, length - inset) for z in (inset, width - inset)]
    return cs.to_body(cs.field_subtract(plate, *holes), voxel)
```

`field_box` takes the centre and the half sizes. It has a third argument that rounds the edges, but it rounds all of them, so here the four corners are cylinders joined to two blocks. `voxel` is the size of the grid in mm: 0.5 gives about 11447 mm³, and a coarser grid is quicker and a little less accurate. The values in `part(…)` become boxes in the step's panel. A new text keeps the numbers the step already holds under the same names, and the starter has a `hole` of 4: that is why the hole size here is called `bore`.

## The bracket with the Python add-on

Add **Python scripting** from the Library and switch it on under {{ui:Settings}}, Add-ons. Start a new part, open the **Python** panel, paste, and press Run. This is the add-on's own panel, not the Python of the Script workspace.

```
import cadcraft as cc
p = cc.part
for name, value in (("length", 60), ("width", 40), ("thick", 5), ("corner", 6), ("hole", 5), ("inset", 8)):
    p.param(name, value)

s = p.sketch("top")
s.rect([0, 0], [60, 40], name="r")
s.constrain("coincident", "r.p1", "O")
s.dim("hdistance", "r.p1", "r.p2", equation="length")
s.dim("vdistance", "r.p1", "r.p4", equation="width")
p.add("extrude", sketch=s.finish()["feature"]["name"], depth=5, equations={"depth": "thick"}, name="Plate")

upright = [e["handle"] for e in cc.edges_list(type="line")["edges"]
           if e["direction"] and abs(abs(e["direction"][1]) - 1) < 1e-9]
p.add("fillet", edges=upright, r=6, equations={"r": "corner"})

top = cc.faces_list(facing=[0, 1, 0])["faces"][0]["handle"]
h = p.sketch(top)
for i, (x, y) in enumerate([(8, 8), (52, 8), (52, 32), (8, 32)]):
    h.point([x, y], name=f"h{i + 1}")
p.add("hole", sketch=h.finish()["feature"]["name"], d=5, through=True, equations={"d": "hole"})
print(round(p.volume(), 1), "mm3")
```

Here `length` and `width` drive the outline, `thick`, `corner` and `hole` drive their features, and the hole centres are typed numbers.

## Words that differ

| You may say | Part script | Script feature (`cs.`) | `cadcraft.part` |
|---|---|---|---|
| Box, cube | A `sketch` and an `extrude` | `field_box(centre, half)` or `meshBox(lx, ly, lz, corner)` | `sketch(…).rect` then `add("extrude")` |
| Cylinder | A `circle` in a sketch, then `extrude` | `field_cylinder(a, b, r)` from end to end; `meshCylinder(r, h, n)` stands along Z | `sketch(…).circle` then `add("extrude")` |
| Sphere | A half circle and a `revolve` | `field_sphere(c, r)`, `meshSphere(r, n)` | `add("revolve")` |
| Where a solid sits | Where you put its sketch points | `field_box` and `field_sphere`: the centre. `meshBox`: a corner | Where you put its sketch points |
| Union | Each `extrude` adds to the solid | `field_union`; {{ui:Result}} {{ui:Add}} | `add("extrude")` |
| Difference | `extrude` with `op cut`, or `hole` | `field_subtract`; {{ui:Result}} {{ui:Cut}} | `add("extrude", op="cut")`, `add("hole")` |
| Intersection | `combine`, which needs Exact Solids | `field_intersect` | `add("combine")`, which needs Exact Solids |
| Move | Dimensions, or the numbers of the sketch | `field_move(f, v)`, `meshMove(m, dx, dy, dz)` | The sketch coordinates |
| Turn | `revolve` angles are degrees | `field_rotate(f, axis, angle, about)`: **radians**, one axis per call | Degrees, as in the part |
| For loop of copies | `lpattern`, `cpattern`, `mirror` | An ordinary Python loop or list | `add("lpattern")`, `add("cpattern")`, `add("mirror")`, or a loop |
| 2D outline, then extrude | `sketch` then `extrude` | No sketch here: build from fields. `field_revolve(profile)` turns one | `sketch(…).polyline` then `add("extrude")` |
| Round an edge | `fillet`, `chamfer`; straight edges between flat faces, and full round rims | `field_box`'s third argument, `field_blend(a, b, k)`, `field_offset(f, d)` | `add("fillet")`, `add("chamfer")` |
| Hollow | `shell` | `field_shell(f, thickness)` | `add("shell")` |
| Variables | `param` lines: they stay with the part and can be changed later | Arguments of `part(…)`: they become the step's dialog | `p.param(name, value)`, or Python variables |
| Module, function | None in a part script | `def` | `def` |
| Hull | Not built | Not built | Not built |
| Minkowski sum | Not built | `field_offset(f, r)` grows a shape by a ball of radius r; no other shapes | Not built |

Three habits that catch people:

- **Y is up.** Many code CAD tools have Z up. STL, 3MF and exact STEP exports are turned to Z up.
- **Millimetres.** Part features take degrees; field tools take radians.
- **Nothing runs by itself.** Opening a part never runs its scripts.

## A file you already have

A script of another tool is not converted: write the part again, with the table above as the guide. A shape you have already exported can be opened as a body: see [Open a STEP file](topic:import-step) and [Open meshes](topic:open-meshes).

## What is different by design

- The parameters are kept in the part file, so someone without your script can change them.
- A part script and `cadcraft.part` leave a history: each step can be edited, suppressed or moved by hand.
- `expect` lines state what the part must measure and are checked at every rebuild.
- Scripts run sealed, with no network and no access to your files.

## Related

[Scripts and the command line](topic:scripts-and-cli), [Write and run scripts](topic:craftscript), [Script feature](topic:script-feature), [Scripts in Python](topic:craftscript-python), [Coming from another parametric modeler](topic:coming-from).

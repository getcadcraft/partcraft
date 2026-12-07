# Cantilever stress

app: partcraft
version: 0.13
status: ready
license: Apache-2.0

## What it does

A steel bar 100 × 10 × 10 mm is held at one end and carries 100 N at the other. The script meshes it with cubes, solves it, and compares the tip deflection with beam theory at four element sizes.

## Run it

1. Open PartCraft in the browser at https://getcadcraft.com/use/partcraft (or in CadCraft Studio).
2. On the ribbon, click the **Studies** tab, then **Script workspace**.
3. In the Script panel, click the **Library** tab and click **example_cantilever**.
4. Click **Open (read-only)**.
5. Press F5 and wait for the console to print "Done in".

(Or paste example_cantilever.craft into the editor instead of steps 3 and 4.)

## What you should see

The tip deflection converging on the beam-theory value as the elements get smaller, and the von Mises stress on the deformed bar (finest mesh). In 0.13 the console ends with:

```
h =     5 mm: tip deflection 0.19887 mm (beam theory 0.20000, -0.56 %)
h =  3.33 mm: tip deflection 0.19937 mm (beam theory 0.20000, -0.31 %)
h =   2.5 mm: tip deflection 0.19963 mm (beam theory 0.20000, -0.19 %)
h =     2 mm: tip deflection 0.19978 mm (beam theory 0.20000, -0.11 %)
largest von Mises stress 46.2 MPa (beam theory at the root surface 60.0 MPa)
```

Beam theory gives 60 MPa at the root faces; the element stresses are averaged over each cube, so they read lower and climb as the cubes shrink.

![The finished run in PartCraft 0.13](screenshot.png)

# Channel flow

app: partcraft
version: 0.13
status: ready
license: Apache-2.0

## What it does

Flow through a 60 × 24 cell channel past a round post, by the lattice Boltzmann method, driven by a body force with walls at the top and bottom.

## Run it

1. Open PartCraft in the browser at https://getcadcraft.com/use/partcraft (or in CadCraft Studio).
2. On the ribbon, click the **Studies** tab, then **Script workspace**.
3. In the Script panel, click the **Library** tab and click **example_channel**.
4. Click **Open (read-only)**.
5. Press F5 and wait for the console to print "Done in".

(Or paste example_channel.craft into the editor instead of steps 3 and 4.)

## What you should see

The speed on the canvas and in the dock (pick a cell to read it), the convergence plot, and the Reynolds number on the post diameter. In 0.13 the console ends with:

```
lbm2d: 60 × 24 cells (1280 fluid), 2200 steps, converged, max |u| 0.02766, ν = 0.1
mean velocity 0.01311, Reynolds number on the post 0.9
```

![The finished run in PartCraft 0.13](screenshot.png)

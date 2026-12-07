# PartCraft examples

Small things you can run in PartCraft in a minute, then read and change. Each one is a folder in [`examples/`](examples/) with the file to open or load, the steps, and what you should see when it works.

| [![Channel flow, in PartCraft](examples/channel-flow/screenshot.png)](examples/channel-flow/) | [![Cantilever stress, in PartCraft](examples/cantilever-stress/screenshot.png)](examples/cantilever-stress/) | [![Capacitor field, in PartCraft](examples/capacitor-field/screenshot.png)](examples/capacitor-field/) |
|---|---|---|
| **[Channel flow](examples/channel-flow/)** | **[Cantilever stress](examples/cantilever-stress/)** | **[Capacitor field](examples/capacitor-field/)** |

## Run one now

Nothing to install: PartCraft runs in the browser, and your files stay on your computer. This is **[Channel flow](examples/channel-flow/)**.

1. Open PartCraft in the browser at https://getcadcraft.com/use/partcraft (or in CadCraft Studio).
2. On the ribbon, click the **Studies** tab, then **Script workspace**.
3. In the Script panel, click the **Library** tab and click **example_channel**.
4. Click **Open (read-only)**.
5. Press F5 and wait for the console to print "Done in".

(Or paste example_channel.craft into the editor instead of steps 3 and 4.)

The speed on the canvas and in the dock (pick a cell to read it), the convergence plot, and the Reynolds number on the post diameter. In 0.13 the console ends with:

```
lbm2d: 60 × 24 cells (1280 fluid), 2200 steps, converged, max |u| 0.02766, ν = 0.1
mean velocity 0.01311, Reynolds number on the post 0.9
```

## The examples

| Example | What it shows |
|---|---|
| [Channel flow](examples/channel-flow/) | Flow through a 60 × 24 cell channel past a round post, by the lattice Boltzmann method, driven by a body force with walls at the top and bottom. |
| [Cantilever stress](examples/cantilever-stress/) | A steel bar 100 × 10 × 10 mm is held at one end and carries 100 N at the other. |
| [Capacitor field](examples/capacitor-field/) | Two parallel plates, 4 mm wide and 1 mm apart, at +0.5 V and −0.5 V in air, seen end-on. |

Every example was run on PartCraft 0.13 in the browser, and its page quotes what the app showed.

## More, outside this repository

The [examples repository](https://github.com/getcadcraft/examples) holds the examples of all eight apps, with recipes for the command line and for your own AI assistant.

## Add your own

An example is a folder with a `README.md` (what it does, how to run it, what you should see), the file to open or load and a `screenshot.png`. Open a pull request, or send it to us at [getcadcraft.com/suggest](https://getcadcraft.com/suggest). Examples here are Apache-2.0, like the rest of the repository.

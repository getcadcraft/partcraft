<img src="screenshots/icon.svg" alt="" width="64" height="64">

# PartCraft

Sketch, constrain, extrude. Then build the assembly.

**[Website](https://getcadcraft.com/apps/partcraft) | [Use it in your browser](https://getcadcraft.com/use/partcraft) | [Download CadCraft Studio](https://getcadcraft.com/download#studio) | [Help and tutorials](https://getcadcraft.com/tutorials/partcraft) | [News](https://getcadcraft.com/news) | [Suggest a feature](https://getcadcraft.com/suggest)**

[![PartCraft 0.15.1](screenshots/paper.png)](https://getcadcraft.com/use/partcraft)

<sub>PartCraft 0.15.1 in the browser, dark theme. [A second view](screenshots/model.png).</sub>

PartCraft is the parametric parts & assemblies app in the [CadCraft](https://getcadcraft.com) family: Constrained sketches, feature history, assemblies with joints and drawings with GD&T. STEP in and out.

## Try it in a minute

Nothing to install: it runs in the browser, and your files stay on your computer.

1. Open [getcadcraft.com/use/partcraft](https://getcadcraft.com/use/partcraft) and choose **Script** in the **Workspace** box in the toolbar.
2. Open **example_channel** from the **Examples** group of the library, using **Open (read-only)**.
3. Press `F5` to run it: the speed field and a convergence plot appear.

Want something to run? [EXAMPLES.md](EXAMPLES.md) has 3 examples with the file, the steps and what you should see ([channel flow](examples/channel-flow/) is a good first one). The [examples](https://github.com/getcadcraft/examples) repository has every app's.

## Get it

CadCraft Studio carries all eight apps on the desktop. The browser edition is the same app as plain files for your own server.

| Platform | Status |
|---|---|
| [Browser](web/) | 0.15.1: `partcraft-browser-edition-v0.15.1.zip` in [Releases](https://github.com/getcadcraft/partcraft/releases), or build it from a clone ([BUILDING.md](BUILDING.md#the-browser-edition)) |
| Desktop: [Windows](windows/), [Linux](linux/) | In [CadCraft Studio 0.15.1](https://github.com/getcadcraft/studio/releases/tag/studio-v0.15.1) (installer, `.deb`, AppImage); not code-signed yet |
| [macOS](macos/) | In [CadCraft Studio 0.15.1](https://github.com/getcadcraft/studio/releases/tag/studio-v0.15.1) (universal disk image, signed and notarized by Apple) |
| [Android](android/) | The Studio APK, on the [download page](https://getcadcraft.com/download#studio) |
| [iPad](ios/) | From the App Store when it is released; not in the store yet |

## The rest of the family

PartCraft is one of eight apps that share one desktop program, [CadCraft Studio](https://github.com/getcadcraft/studio): [CadCraft](https://github.com/getcadcraft/cadcraft), [BimCraft](https://github.com/getcadcraft/bimcraft), [ModelCraft](https://github.com/getcadcraft/modelcraft), [MarkupCraft](https://github.com/getcadcraft/markupcraft), [TakeoffCraft](https://github.com/getcadcraft/takeoffcraft), [CivilCraft](https://github.com/getcadcraft/civilcraft) and [DetailCraft](https://github.com/getcadcraft/detailcraft).

## Work on it

```sh
node devshell/serve.mjs     # Node 20.19 or newer, no packages; then open http://127.0.0.1:8000/
npm test                    # the app's tests; libraries are fetched by exact version
```

`app/` is the code in development (the same code on every platform; each release is a tag), `web/` `windows/` `linux/` `macos/` `ios/` `android/` hold what ships or builds it on each, `devshell/` runs it without the website (`devshell/README.md`), `tests/` and `fixtures/` are its tests and public sample files. How to contribute: [CONTRIBUTING.md](CONTRIBUTING.md); building from source: [BUILDING.md](BUILDING.md).

## License

Apache License 2.0 ([LICENSE](LICENSE), [NOTICE](NOTICE)). Libraries and their licenses: [THIRD_PARTY.md](THIRD_PARTY.md). **One exception:** Python scripts run on Pyodide (MPL-2.0; CPython under the PSF License), shipped unmodified in its own folder `assets/vendor/pyodide/<version>/` (owner decision, 2026-10-13); its license texts are in THIRD_PARTY.md. Everything else is Apache-2.0 or permissive. Where the code comes from: [PROVENANCE.md](PROVENANCE.md). The names are trademarks; a fork must rename: [TRADEMARKS.md](TRADEMARKS.md).

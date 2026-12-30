---
title: Export a part or an assembly as USD
summary: Write the part, or the whole assembly with each part once and every copy placed, as a USD package.
section: tasks
order: 140
keywords: usd, usdz, openusd, export, assembly, package, rendering, scene
---

Choose {{ui:Export}} › {{ui:USD package (.usdz)}}.

- In a part, the file holds the part's solid with its material, volume and mass.
- In an assembly, each part is written once and every copy is placed where the assembly puts it, so the file stays small however many copies there are.

## Which way is up

A window shows the up axis before the file is written, and you can change it for that file:

- **Y up** is what a `.usdz` starts with: viewers on phones expect it, so the part stands the right way there.
- **Z up** is what many desktop programs expect. `.usda` and `.usdc` files start with it.

The {{ui:Up axis of mesh files}} choice in the part's properties applies to USD too: set to Y up or Z up, it holds for all three formats. It turns the file, not the part. Either way the file is in meters. A USD file that says Y up opens standing the right way in PartCraft too. A connected assistant and the command line take `up` (`--up y` or `--up z`); see [Scripts and the command line](topic:scripts-and-cli).

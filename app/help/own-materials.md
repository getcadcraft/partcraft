---
title: Your own materials
summary: Keep material cards of your own (density, stiffness, strength, a stress-strain curve and thermal values, each with where it came from), use them on any part and in studies, and hand them to a colleague as a file.
section: tasks
order: 117
keywords: material, own material, custom material, material card, density, stiffness, Young's modulus, E, along and across, grain, print layers, anisotropic, yield strength, tensile strength, stress-strain curve, thermal conductivity, specific heat, expansion, source, import, export, csv, json, supplier sheet, material library, library folder, shared folder, network drive
---

A **material card** holds the values of one material you use, and where each value came from. Cards are yours: they are kept in this browser, or in [library files in folders you choose](topic:own-materials#libraries-in-a-folder), not on the server.

## Make a card

1. In the Properties panel, next to **Material**, press {{ui:My materials…}}.
2. Press {{ui:New}}, or pick a built-in material and press {{ui:Copy from built-in}} to start from its values.
3. Type the name and the values. Each value has a **Source** box beside it: type the data sheet or table you took it from.
4. Press {{ui:Save card}}. The card is now in the **Material** list of the part and of a study.

A value out of range is refused, and the message names the range. Values are typed and kept in MPa (stiffness, strength), kg/m³ (density), W/(m·K), J/(kg·K) and 1/K.

| Value | Range |
|---|---|
| Density | 1 to 30000 kg/m³ |
| Stiffness E | 1 to 2000000 MPa |
| Poisson ratio | 0 to 0.49 |
| Yield and tensile strength | 0.01 to 100000 MPa |
| Thermal conductivity | 0.001 to 5000 W/(m·K) |
| Specific heat | 1 to 100000 J/(kg·K) |
| Thermal expansion | 0 to 0.001 per K |

## Different along and across

Wood, rolled sheet and 3D-printed parts are stiffer one way than the other. Tick **Different along and across**, type **E along** and **E across** (the grain, or the print layers, decide which is which), and choose which one studies use. A study solves the part as the same in every direction, so the report says it: "Studied as isotropic with E across = …".

## The stress-strain curve

Paste or type points in the curve box, one per line: strain in %, then stress in MPa. Tabs, semicolons, spaces or a comma between the two numbers all work, and so does a decimal comma. Strain must rise from one line to the next. The curve is drawn as a graph on the card. It and the tensile strength are kept, shown and exported; the studies stay linear and do not read them.

## Find a material's stiffness

{{ui:Find the stiffness from a bend test}} on a saved card opens the [Bend test](topic:bend-test): load a clamped strip, type how far it bent, and the stiffness is worked out and written to the card (lab build).

## Use a card

Pick the card in the **Material** list of the part. The mass and the title block use its density and name. In Simulation, pick it in the study's **Material** list; the study uses its stiffness, Poisson ratio, yield strength and thermal values, and the results list the material, its sources and the stiffness used.

The part keeps a copy of the card it uses, so its file opens on any computer that has no such card. If you change the card later, PartCraft asks **Update this part's material?** and leaves the part's values as they are unless you say yes. A study keeps its own copy too; pick the card again in the study to take new values.

A [body's own material](topic:bodies#a-bodys-own-material) can be a card as well, from this browser or from a library.

**When a card has changed** (lab build, 0.16). A part or a body whose copy differs from the card as it is now shows {{ui:The card changed}} beside its material, after you save the card and when you open the part. {{ui:Update}} takes the card as it is now. {{ui:Keep}} leaves your values and takes the mark away until the card changes again. The card is looked for by its name, in the library it was taken from or among the cards of this browser. A card that cannot be found (deleted, renamed, or in a folder that is not open) gives no mark, and the copy stays. A card chosen from a library before this version is not tied to that library, so only a card of the same name in this browser is compared with it. Studies are not marked.

## Libraries in a folder

In the lab build (0.15).

A **library** is a materials file (the same JSON that {{ui:Export all (JSON)}} writes) in a folder you choose: on your computer, a network drive or a synced folder. You change its cards where they are, and everyone who uses the folder reads the same file.

1. In {{ui:My materials}}, press {{ui:Choose a library folder…}} and pick the folder. The browser asks you to let the page change files there.
2. Every `.json` file at the top of the folder that is a materials file is a library, named after the file. Other `.json` files are left alone, and the dialog says how many were skipped. Folders inside the folder are not read.
3. The cards appear under their library's name, here and in the **Material** list of the part and of a study.

- To make a library, type a name and press {{ui:New library}}. It makes `name.json` in the folder.
- To add a card, press {{ui:New}} or {{ui:Copy from built-in}}, choose the library in {{ui:Save in}}, and press {{ui:Save card}}. The file is written at once.
- To copy a card from one place to another, open it, choose the other place in {{ui:Save in}} and save. The first one stays.
- {{ui:Delete}} takes the open card out of its file at once.
- A library holds at most 200 cards. A folder gives at most 200 `.json` files, each up to 2 MB; any beyond that count as skipped.
- {{ui:Import…}}, {{ui:Export all (JSON)}} and the steel grade packs work with the cards kept in this browser. To put one of those into a library, open it, choose the library in {{ui:Save in}} and save.
- A card in a file that fails the checks is not listed, and stays in the file as it is.

### More than one folder

Press {{ui:Add a library folder…}} to use another folder beside the first, for example the office's shared one and your own. Each folder has its own line in the dialog, with the number of libraries in it.

- With two or more folders open, each library is headed by its name and its folder, such as "Shop · Office". Two libraries or two cards of the same name are both listed. Two folders of the same name are told apart as "Office" and "Office (2)".
- A card is changed only in the file it was opened from. For a new card, choose the library (and with it the folder) in {{ui:Save in}}. For a new library, choose the folder in the list beside {{ui:New library}}.
- {{ui:Remove}} takes a folder off the list. Its cards leave the lists, nothing in the folder is deleted, and parts that used them keep their material.

**When the file was changed by someone else.** Before writing, PartCraft reads the file again. If it is not what you were looking at, it asks: {{ui:Write}} puts your one change into the file as it is now, so the other changes are kept; {{ui:Leave the file}} writes nothing and keeps what you typed. Press {{ui:Read the folders again}} to see changes made elsewhere. The check is made just before writing: two people saving in the same instant can still overwrite each other.

**Coming back.** PartCraft remembers the folders. If the browser still allows access, their libraries are there when you return; otherwise open {{ui:My materials}} and press {{ui:Open “name” again}} for each. Choosing and writing a folder needs a browser that supports it, such as Chrome or Edge, or the desktop app; other browsers say so, and Import and Export still work. The desktop app asks you to choose each folder again every time.

A part keeps a copy of the card it uses, so it does not need the folder to open.

## Give cards to a colleague

- {{ui:Export card (JSON)}} saves the chosen card, and {{ui:Export all (JSON)}} every card kept in this browser, as one file with the curve and the sources.
- {{ui:Export card (CSV)}} saves one row per card for a spreadsheet. The curve is left out of a CSV.
- {{ui:Import…}} reads a JSON or CSV file, checks every value, lists the cards it refused and why, and asks before replacing a card of the same name.

:::note
Type values from a data sheet you trust and name it in the Source box. The values you type are yours; PartCraft does not check them against a table, and nothing here is certified.
:::

## Not built yet

Values that change with temperature, a search of published tables, and a stress-strain curve that the studies follow.

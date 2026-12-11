---
title: Your own materials
summary: Keep material cards of your own (density, stiffness, strength, a stress-strain curve and thermal values, each with where it came from), use them on any part and in studies, and hand them to a colleague as a file.
section: tasks
order: 117
keywords: material, own material, custom material, material card, density, stiffness, Young's modulus, E, along and across, grain, print layers, anisotropic, yield strength, tensile strength, stress-strain curve, thermal conductivity, specific heat, expansion, source, import, export, csv, json, supplier sheet
---

A **material card** holds the values of one material you use, and where each value came from. Cards are yours: they are kept in this browser, not on the server.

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

## Use a card

Pick the card in the **Material** list of the part. The mass and the title block use its density and name. In Simulation, pick it in the study's **Material** list; the study uses its stiffness, Poisson ratio, yield strength and thermal values, and the results list the material, its sources and the stiffness used.

The part keeps a copy of the card it uses, so its file opens on any computer that has no such card. If you change the card later, PartCraft asks **Update this part's material?** and leaves the part as it is unless you say yes. A study keeps its own copy too; pick the card again in the study to take new values.

## Give cards to a colleague

- {{ui:Export card (JSON)}} saves the chosen card, and {{ui:Export all (JSON)}} every card, as one file with the curve and the sources.
- {{ui:Export card (CSV)}} saves one row per card for a spreadsheet. The curve is left out of a CSV.
- {{ui:Import…}} reads a JSON or CSV file, checks every value, lists the cards it refused and why, and asks before replacing a card of the same name.

:::note
Type values from a data sheet you trust and name it in the Source box. The values you type are yours; PartCraft does not check them against a table, and nothing here is certified.
:::

## Not built yet

Values that change with temperature, a search of published tables, and a stress-strain curve that the studies follow.

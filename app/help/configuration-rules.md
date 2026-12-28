---
title: "Try it: rules for a shelf"
summary: Build a shelf board with a length and a finish, give it three rules, and see a size refused, a value put right, holes turned off and a design table checked.
section: tasks
order: 106
keywords: rules, configuration rules, allowed values, not offered, refuse, combination, tutorial, worked example, shelf, options, configurator
---

A shelf comes in oak or black and in many lengths, but the black one is not made longer than a metre, none is shorter than 300 mm, and a short one has no holes. In this example you write that down as three **rules**. What each part of a rule means is under [Rules: what may be made](topic:design-tables).

## Make the shelf

1. On the {{ui:Parameters}} tab, add two parameters: `len` with the value `800`, and `finish` with the value `1`. Here 1 stands for oak and 2 for black.
2. Sketch a rectangle 800 × 250 mm on the Top plane, with one corner on the origin, and dimension its long side. Double-click that dimension, type `=len` and press {{key:Enter}}.
3. Extrude it 20 mm.
4. Sketch two circles of 60 mm across on the Top plane, their centres 100 mm and 260 mm along the board and 125 mm in from its edge. Use {{ui:Cut}} to take them through the board (if it says there is nothing to cut on that side, tick **Reverse direction**), and rename that feature `Holes`.

## Add the three rules

On the {{ui:Parameters}} tab, under **Rules**, fill in each row and press {{ui:Add rule}}:

| Condition | What it does | Reason shown |
|---|---|---|
| `finish == 2 and len > 1000` | {{ui:Refuse}} | Black is not made longer than 1000 mm |
| `len < 300` | {{ui:Set a parameter}}: `len` to `300` | The shortest shelf is 300 mm |
| `len < 500` | {{ui:Turn off a feature}}: `Holes` | A short shelf has no holes |

All three say **OK**: the 800 mm oak shelf breaks none of them.

## Type sizes and watch

1. Set `finish` to `2`. It is accepted: a black shelf of 800 mm is allowed.
2. Set `len` to `1200`. The change is not made, `len` stays 800, and the reason is shown.
3. Set `len` to `400`. The holes are turned off, and a line says why.
4. Set `len` to `150`. The second rule puts it at 300 and says so. {{key:Mod+Z}} takes the whole step back.
5. Set `len` to `800` again. The holes come back.

## Check a whole table

Save this as `shelves.csv`:

```
name,len,finish
Oak long,1500,1
Black short,600,2
Black long,1500,2
```

Under **Configurations**, press {{ui:Import CSV}} and pick the file. All three rows come in. `Black long` is marked with the rule it breaks, and {{ui:Apply}} on it is refused. {{ui:Check all}} under the rules lists the same.

Rules judge the values; the build check judges the part. A rule can allow a size that the part still cannot be built at (a fillet whose radius no longer fits an edge). {{ui:Check all}} also builds every configuration and lists the ones that do not build, with the feature and the reason, beside the rule findings; {{ui:Stop}} ends it early. Rows that have not been built since the last change that affects them are [marked not tried](topic:design-tables#not-tried).

## Where to go next

[Configurations and design tables](topic:design-tables), [Make a variant pack](topic:variant-pack) (a row a rule refuses is left out and named).

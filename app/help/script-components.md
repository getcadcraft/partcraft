---
title: "Tutorial: build a mounting deck from script components (0.16, in the lab)"
summary: Write one standoff, place rows of it, change one row's height in Properties, drive another row from a parameter, and edit the standoff once to change them all.
section: tasks
order: 62
keywords: component, components, script component, use, at, turned, instance, reusable, repeated parts, standoff, nested, parametric, pcscript, code view, folder
---

A component is a named piece of model with its own inputs. You write it once in a script and place it as often as you like. In this tutorial you make a plate with seven standoffs from one definition. It is in the lab: not yet in a released version. The full rules are in [Scripts and the command line](topic:scripts-and-cli#components).

## Write the script

Save this text as `mounting-deck.pcscript`:

```
pcscript 1
part "Mounting deck"
param front = 8

sketch Plate
  on top
  point a 0, 0
  point b 96, 0
  point c 96, 64
  point d 0, 64
  line l1 a b
  line l2 b c
  line l3 c d
  line l4 d a
extrude Deck
  sketch Plate
  depth 4

component Standoff(height = 10 in 4..40, bore = 3.4, flange = yes)
sketch Foot
  on top
  point c 0, 0
  circle outer c 7
  circle inner c bore / 2
extrude Flange
  sketch Foot
  depth 2
  buildWhen "flange"
sketch Ring
  on top
  point c 0, 0
  circle outer c 4
  circle inner c bore / 2
extrude Body
  sketch Ring
  depth = height
end

component Row(height = 10 in 4..40, spread = 30)
use Standoff(height = height) at (0, 0, 0)
use Standoff(height = height) at (spread, 0, 0)
use Standoff(height = height) at (spread * 2, 0, 0)
end

use Row(height = front) at (18, 4, -14) as Front
use Row(height = 20) at (18, 4, -50) as Back
use Standoff(height = 30, flange = no) at (48, 4, -32) as Mast
```

What it says:

- `Standoff` has three inputs: a height between 4 and 40 mm, a bore, and a yes/no flange. `buildWhen "flange"` leaves the flange step out when the answer is `no`.
- `Row` is a component made of three standoffs. A component may use another one.
- `at (x, y, z)` is where an instance goes, in millimeters, with Y up. The plate is 4 mm thick, so each instance stands at Y = 4.

## Open it

On the {{ui:Parameters}} tab, scroll to {{ui:Script}}, press {{ui:Open script}} and pick the file. The plate and seven standoffs appear. A mistake is reported with its line number and nothing is replaced.

## Look in the history

The history shows three folders, {{ui:Front}}, {{ui:Back}} and {{ui:Mast}}, one for each `use` line at the end of the script. Open a folder to see its steps: their names start with the instance's name, such as `Back.Standoff1.Body`. Click {{ui:Back}}: {{ui:Properties}} shows the inputs of that row, its position and its turn.

## Change one row

With {{ui:Back}} selected, type `28` in **height** and press Tab. Only the back row is built again; the front row and the mast stay as they were. A height outside 4 to 40 is refused with a message.

Changing an input builds the instance's steps again, so changes you made by hand to the steps inside it are replaced.

## Drive a row from a parameter

The front row's height is the parameter `front`. On the {{ui:Parameters}} tab, change `front` from `8` to `16`. The front row grows and nothing else does.

## Edit the definition once

Open the [Code view](topic:code-view) ({{ui:View}}, then {{ui:Code view}}). Find `component Standoff` and change the flange radius in `circle outer c 7` to `6`. After a short pause every standoff with a flange is built again with the smaller flange. The mast has none, so it looks the same.

## Keep it

Save the part as usual, or press {{ui:Save as script}} to get the text back with its components and `use` lines, ready for another part. To share only the components, put them in a file of their own and write `import "library.pcscript"` in the script that uses them; select both files together in {{ui:Open script}}.

---
title: Check an assembly for clashes and motion
summary: Find parts that overlap with Clash, drag any joint's values to watch the motion, and sweep a joint through its range to find where parts collide.
section: tasks
order: 120
keywords: interference, interference detection, clash, collision, overlap, thread fit, thread depth mismatch, touching faces, hide, filter, motion, motion study, sweep, range of motion, check, slow assembly, performance, large assembly, triangles, build time, diagnose
---

Two checks run on the parts as they are placed: **Clash** looks for overlapping material right now, and the **motion check** moves one joint through its range and looks for overlaps along the way.

## Check for interference

1. Open or build an assembly (see [Build an assembly](topic:build-assembly)).
2. Choose {{ui:Clash}}.

The status bar reports the result:

- "No interference between 3 parts (… ms)." Nothing overlaps.
- "Interference: Flange1 and Flange2: Overlap, 2.5 mm³." Each pair, what kind of result it is and the volume they share.

The **Assembly** box on the left shows **Interference**: "None", "2 results" (the ones shown), or "Not checked". With nothing selected, the right panel lists each result under **Interference**.

The result is cleared whenever the assembly changes. Run {{ui:Clash}} again after moving a joint. Every pair of parts is checked against every other, so large assemblies take longer.

### Kinds of results

| Kind | Means |
|---|---|
| **Overlap** | The parts share volume: a real clash. |
| **Thread depth mismatch** | The shared volume is inside one part's thread but beyond the other's: a bolt threaded deeper than its hole, or a plain shank in a tapped hole. |
| **Thread fit (cosmetic threads)** | The shared volume is inside both parts' threads: a bolt in a tapped hole. Cosmetic threads are drawn at the thread's full size, so they always overlap a little. |
| **Touching faces** | No shared volume, but faces in contact (within 0.001 mm). |

Modeled threads (see [Threads on shafts and bores, drawn or modeled](topic:threads)) are real geometry: what they share is an **Overlap**.

### Hide what you do not need to see

Under **Interference**, **Show** has a box for each kind: clear **Thread fit** and **Touching faces** to see only the clashes that matter. **Hide this pair** beside a result hides that pair of parts whatever kind it is. Hidden results are counted ("2 results hidden by these filters"), and **Show the hidden pairs again** brings the pairs back. The status bar counts hidden results too.

The filters are saved with the assembly, and each change is one {{key:Mod+Z}} step. **Sweep a joint for clashes** (below) uses them too. An assembly with filters is saved as version 4, which earlier PartCraft versions refuse to open instead of losing the filters.

## Watch the motion

1. Select a joint that moves (any but rigid) in the list on the left.
2. Drag the slider under one of its values, such as **Angle (°)** or **Offset (mm)**. The part moves as you drag.
3. Let go. The new position is kept and can be undone with {{key:Mod+Z}}.

You can also type an angle or offset in the box and press {{key:Enter}}.

A joint on a closed loop (a linkage) moves the whole loop: the value you drag is kept and the other joints of the loop follow
(see [Closed loops](topic:build-assembly#closed-loops-linkages)).

## Sweep a joint for clashes

1. Select a joint that moves.
2. For a joint with several values (cylindrical, planar, ball, pin in slot), choose which one to sweep in **Check moves**.
3. Choose {{ui:Check the motion for clashes}}.

PartCraft moves that value through 25 positions in 24 equal steps, the others staying as they are: an angle from −180° to 180° (a tilt from −90° to 90°), a length from minus to plus the size of the biggest part. It reports:

- "No clash anywhere for Angle (°) from -180 to 180 (25 positions checked)."
- "6 of 25 positions clash, first at Angle (°) 45 (12.4 mm³)." The first position that clashes and the overlap there.

A value that a coupling drives cannot be swept: sweep the value that drives it. The button is grayed for rigid joints, which do not move. The sweep checks the positions only, not the path between them: a thin part could pass through another between two steps.

:::note
This sweep does not stop at contact (a motion study can, below), and gravity is not built. Without limits the sweep covers the whole range; give the value **Limits** (see [Parts list, exploded views and moving parts](topic:assembly-bom-explode)) and the sweep covers only those, so a hinge that opens 90° is checked over 90°.
:::

## A motion study

**Assembly › Motion** drives one joint's value from a start to an end over a time you give (constant speed, eased, sine, or out and back), places the assembly at each step with its joints and closed loops, and reports what clashes and how close the parts come. **Add a point** follows the middle of a part or a point you click on it, and the card plots its position, speed and acceleration, the joint's value and the clearance against time; **Save CSV** and **Save plot** write them out. Speed and acceleration come from the recorded positions, so a sharp peak between steps reads low: use more steps.

After **Run**, the **Step through the run** bar moves the assembly to any step (the time, the value and whether parts clash there are shown beside it); the joint keeps its own value, and **Back to the model** puts the assembly back. The study's settings are saved in the assembly file; its results are made again by **Run**.


### Stop when parts touch

Tick **Stop when parts touch** and choose **Run**. The study looks at the parts at each step. When two parts that were apart touch, or two that were only resting on each other run into each other, it narrows that step down and **ends there**: the card says at what value and time and which two parts, and the view stands at that position.

- Parts that already touch at the start (faces together at their joints) do not stop it.
- **Overlap allowed to grow (mm³)** is how much two parts that already touch may run into each other before it counts (0.01 to start).
- **Do not stop for this pair, and run again** ignores that pair. Pairs hidden by the clash filters and threaded fits never stop it. The switch and the ignored pairs are saved with the study.
- Contact is looked for **at the steps**: a thin part passed entirely between two steps is missed, so use more steps for thin parts.
- It stops; it does not push, bounce or slide the parts, and it works out no forces.
- The check uses the mesh kernel's faceted parts. Two round faces of the same size turning in each other can overlap by slivers: allow more overlap or ignore that pair.

## A contact study

**Assembly › Contact** shows how an assembly carries its loads where parts press on each other. Each part brings its own supports, loads and material from its own **Simulation** study (a fixed face on one part, a force on another); here you choose the pairs. **Add a pair**, then **Pick side A** and click faces of one part, **Pick side B** and click faces of a different part (a click on a chosen face takes it off; Esc or Done ends the picking). A pair is **Frictionless** (the parts press but slide) or **Bonded** (they stay together); the stiffness factor sets how hard the contact resists sinking in (20 is a fair start, 1000 for a stiff steel stack).

**Solve** runs the load in steps and shows the contact force, the deepest sinking in, the largest movement and the largest stress. A part with no pair is left out and the card says so. Frictionless contact does not hold a part sideways: give every part a support in its own Simulation study, or bond it, or the steps may not settle. The pairs and settings are saved in the assembly file.

**Export CalculiX deck** writes the same model as a CalculiX input file (.inp). CalculiX is a separate program you install and run yourself; **Read CalculiX results (.frd)** then reads the displacements back on this assembly's mesh and refuses a file made for another mesh. The solver here is plastic-capable but not explicit dynamics, and nothing here is a certified analysis: have an engineer check anything that matters.

Notes pinned to a part (Notes on the part) stay with the part; notes on parts placed in an assembly are not shown in the assembly yet.

## What makes it slow?

When an assembly has become slow to open or to turn, choose {{ui:What makes it slow?}} in the Assembly group. A card opens over the view with one row for every part, the heaviest first. Nothing in the assembly changes: no undo step is added and the file is not marked as changed.

The line on top says the figures were measured on this computer in this session: the times change from run to run, so compare them only with other runs on the same computer. Below it come the totals: parts, copies, triangles in all, the time to build the parts and the time the joints took to place.

| Column | What it means |
|---|---|
| Part | The part's name. Click it to select a copy of the part in the view and in the tree. |
| Features | How many features the part's history holds. |
| Build time (ms) | How long the part took to build the last time it was built. With the Exact Solids kernel the time includes the wait for its worker, because it is taken around the request. |
| Triangles each | The triangles of one copy. A dash means the number could not be read: it is never shown as 0. |
| Copies | How many copies of the part the assembly holds. The parts of a sub-assembly are rows of their own, and its members count as copies. |
| Triangles in all | Triangles each times copies. |
| Share | The larger of the part's share of the build time and its share of the triangles. |

The three rows with the largest share carry a warning mark, with the word "heaviest" in its tooltip and for screen readers. With fewer parts, fewer rows are marked. With more than 300 parts the card lists the first 300 rows and says how many are left out; {{ui:Save CSV}} has all of them.

### What to try

Under the table, one sentence for each rule that applies, naming the part. If none applies it says "Nothing stands out."

- **Many triangles in many copies:** a part holds more than 30 % of all triangles and has more than 10 copies.
- **Slow build:** a part takes more than 40 % of the build time and more than 200 ms.
- **Detail in copies:** a part with more than 10 copies has fillets, chamfers, threads or patterns (linear, circular or along a path) in its history.
- **Loose copies:** more than 20 copies of one part, none of them held by a component pattern.
- **Joints with problems:** some joints have problems (the ones marked free do not count).
- **Lightweight display is off:** the assembly holds more than 200,000 triangles in all. {{ui:Views}} › {{ui:Lightweight display}} draws boxes while you turn the view: see [Large assemblies](topic:build-assembly).

### The buttons

- {{ui:Measure again}} clears the built parts and rebuilds every one of them once, to take fresh times. The status line says it is rebuilding; the new times are filled in when it is done.
- {{ui:Copy}} copies the table as text; {{ui:Save CSV}} saves the same rows as a CSV file with a heading row and a totals row.
- {{ui:Close}} closes the card.

### Not built

The report names what to try; it does not change anything for you. It does not show the time of each feature inside a part, memory figures, or a comparison of two runs, and a sub-assembly is not opened one level down: its parts are listed like any other.

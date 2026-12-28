---
title: Check an assembly for clashes and motion
summary: Find parts that overlap with Clash or come closer than a gap with Clearance check, drag any joint's values to watch the motion, and sweep a joint through its range to find where parts collide.
section: tasks
order: 120
keywords: episode, step a simulation, forward dynamics, gravity, torque, effort, balance controller, reinforcement learning, training, find fasteners, fastener, recognise screws, nuts and washers, hardware, mark as fastener, socket reach, socket, wrench, spanner, tool access, can a socket reach it, bolt head, nut, clearance, clearance check, minimum gap, smallest gap, print in place, csv, export results, swing, interference, interference detection, clash, collision, overlap, see the overlaps, isolate interfering parts, sort results, thread fit, thread depth mismatch, touching faces, hide, filter, motion, motion study, sweep, range of motion, check, slow assembly, performance, large assembly, triangles, build time, diagnose, simplify, simplified copy, shrinkwrap, envelope, envelope body, detail size, outer skin, share, protect, hide the inside, hand over, new part, one body, save assembly as a part, merge assembly
---

Three checks run on the parts as they are placed: **Clash** looks for overlapping material right now, **Clearance check** (in the lab) lists parts that come closer than a gap, and the **motion check** moves one joint through its range and looks for overlaps along the way.

## Check for interference

1. Open or build an assembly (see [Build an assembly](topic:build-assembly)).
2. Choose {{ui:Clash}}.

The status bar reports the result:

- "No interference between 3 parts (… ms)." Nothing overlaps.
- "Interference: Flange1 and Flange2: Overlap, 2.5 mm³." Each pair, what kind of result it is and the volume they share.

The **Assembly** box on the left shows **Interference**: "None", "2 results" (the ones shown), or "Not checked". With nothing selected, the right panel lists each result under **Interference**.

The result is cleared whenever the assembly changes. Run {{ui:Clash}} again after moving a joint. Every pair of parts is checked against every other, so large assemblies take longer.

### See the overlaps in the view

The volume two parts share is drawn in red over the parts, and the parts are drawn paler. Thread fits and touching faces have no shared volume to draw.

- **Point** at a result in the list to light its overlap and its two parts.
- **Click** it to keep it lit and turn the view to the two parts. Click again, or press {{key:Esc}}, to let go.
- **Sort by** lists the largest shared volume first (the start), by part name, or by kind. The status bar and the CSV file keep the order in which the results were found.
- **Isolate** hides every part but the two of the chosen result. **Show all**, or {{key:Esc}}, brings them back.
- Clear **Draw overlaps** for the parts at full color and no red volumes.

This only changes what you see: nothing is added to the assembly or its file, and there is nothing to undo. Hidden results are not drawn. To keep the view responsive, at most 200 overlaps (and 200,000 triangles) are drawn at once; a line under the results says how many are left out.

Not built: a saved picture or report of the overlaps, a color of your own for them, and Isolate for several results together.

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

## Check clearance: what comes closer than a gap

{{ui:Clash}} says what overlaps or touches. **Clearance check** says what comes close without touching: whether a hinge printed in one piece will fuse, or what a cover nearly meets.

1. In an assembly choose **Assembly › Clearance** (**Clearance check** on the ribbon and in the command search).
2. Type the **Gap (mm)**, 0.3 to begin with, and choose **Check**.

Every pair of parts closer than the gap is listed, tightest first, with the smallest distance between them. A pair exactly as far apart as the gap is not listed. Distances are measured between the parts' facets, and the line under the result says how far round faces stand off their true surfaces: allow for that on a gap beside a curved face. Flat faces are exact. Click a result to select both parts and draw a line between the closest points. Pairs that touch or overlap are not gaps: they are counted in one line with a link that runs {{ui:Clash}}. **Hide this pair** and the other filters under **Interference** apply here too, and what they hide is counted.

**Chosen pairs** checks only the pairs you care about, each with its own gap: pick **Part A** and **Part B**, type **Its gap (mm)** and choose **Add pair**, then **Check these pairs**. Adding the same two parts again changes their gap.

The gap and the chosen pairs are saved with the assembly, and each change is one {{key:Mod+Z}} step. An assembly with chosen pairs is saved as version 11, which PartCraft 0.13 and earlier refuse to open instead of losing the pairs. Results are not saved, and are cleared when a part, its place or these settings change.

The distance is measured on the triangles the parts are drawn with, so a gap between curved faces reads to the fineness of those triangles: a 9.6 mm pin in a 10 mm hole reads within 0.01 mm of 0.2 mm. A box test skips pairs that are too far apart to matter. For a worked example with pictures see [Check the clearance between a pin and its hole](topic:check-clearance). The gaps between the bodies of one part are not checked. Assemblies of several hundred parts have not been tried.

## Find nearby: what is within a distance of one part

**Find nearby** answers a different question from the Clearance check: not which pairs are close, but what is near *this* part. Right-click a part (in the parts list or the view) and choose **Find nearby…**, or choose **Assembly › Find nearby** (**Find nearby** on the ribbon and in the command search), pick the **Part**, type **Within (mm)** and choose **Find**.

- **What counts as near.** The gap between surfaces, measured exactly as the Clearance check measures it: the rows are the Clearance check's own, for the chosen part against every other part with one gap, so the numbers agree.
- **Touching.** A part that touches or overlaps the chosen one is listed first as touching (distance 0), where the Clearance check counts it apart.
- **What is left out.** With **Only parts shown** ticked, hidden parts are not looked at. A part with no solid yet is skipped and named. The distance can be at most 10,000 mm, the limit of the Clearance check; a larger one is refused with a message.
- Click a row to select both parts and draw a line between the two closest points. Nothing is saved and nothing changes: no undo step.

The assistant can ask the same question with the tool `assembly_near`; it only reads.

## Save the results as CSV

**Save CSV** and **Copy**, under the Clearance check's list and under the **Interference** results, write the rows shown (hidden ones are left out): part A, part B, the kind of result, the shared volume in mm³ or the distance in mm, and x, y, z of a point. The point is the one on part A for a clearance, a place where the faces touch, or the middle of the box around the shared volume for an overlap (for a ring-shaped overlap that is inside the ring). Numbers use a point as the decimal mark in every language.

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

With **Measure the clearance** ticked, type a **Smallest allowed gap (mm)** (empty = off) before **Run**. A step where two parts come closer than it, touching included, is counted, listed with the two parts and the joint's value there, and marked on the **Clearance** plot, which also draws the limit as a dashed line.


### Stop when parts touch

Tick **Stop when parts touch** and choose **Run**. The study looks at the parts at each step. When two parts that were apart touch, or two that were only resting on each other run into each other, it narrows that step down and **ends there**: the card says at what value and time and which two parts, and the view stands at that position.

- Parts that already touch at the start (faces together at their joints) do not stop it.
- **Overlap allowed to grow (mm³)** is how much two parts that already touch may run into each other before it counts (0.01 to start).
- **Do not stop for this pair, and run again** ignores that pair. Pairs hidden by the clash filters and threaded fits never stop it. The switch and the ignored pairs are saved with the study.
- Contact is looked for **at the steps**: a thin part passed entirely between two steps is missed, so use more steps for thin parts.
- It stops; it does not push, bounce or slide the parts, and it works out no forces.
- The check uses the mesh kernel's faceted parts. Two round faces of the same size turning in each other can overlap by slivers: allow more overlap or ignore that pair.

### Several studies (in the lab)

**New study** keeps the study on the card and starts another with the same settings. **Study** chooses between them, **Study name** renames the chosen one and **Delete study** removes it (Undo brings it back). Each study keeps its own joint, range, time and followed points, and all of them are saved in the assembly file. An assembly with more than one named study cannot be opened by an earlier version of PartCraft.

### Play a study, and drive motion from a script

In the lab build (0.15).

After **Run**, **Play** beside the **Step through the run** bar moves the assembly through the run in the time you gave the study, and **Pause** holds it.

With the Python add-on on, a script can do what this card does: `cc.assembly_joints()` lists the joints with their limits, `cc.assembly_motion_study(...)` runs a study with the settings of the card and gives the rows and the first clash back as numbers, `cc.assembly_joint_set(...)` sets a joint value, and `cc.assembly_motion_show(...)` opens this card with a script's settings and plays them. The study a script runs changes nothing in the assembly; all the joint values one script run sets are one undo step. An AI assistant you connect has the same four tools. `cc.assembly_motion_video(...)` runs a study and saves it as **Save video** below does (saving needs the Export permission for an assistant). The Python scripting add-on's own help topic has an example.

## Step an assembly from a script

In the lab build (0.16).

With the Python add-on on, a script can drive the joints of an assembly under gravity and forces, one small time step at a time: start, push, read, repeat. It is for writing a balance controller, or for training a program to swing an arm up.

- `cc.assembly_episode_reset()` takes a snapshot of the open assembly and returns the first observation. Settings, all optional: `joints={"Shoulder": 30}` (start values), `speeds`, `dt` (time step, 0.0001 to 0.02 seconds, default 0.002), `noise` and `seed` (a small random offset on each start value; the same seed gives the same start). Joints you do not name start at the value they have now, at rest.
- `cc.assembly_episode_step(efforts={"Shoulder": 0.01}, steps=10)` applies the efforts for that many time steps (1 to 2000) and returns the last observation. An effort is in N·m on a turning joint and in N on a sliding one; a positive effort raises the joint's value; a joint you do not name gets 0.
- `cc.assembly_episode_observe()` returns the observation again.

An observation has `time`, `joints` (degrees or mm) and `speeds` (per second) by joint name, `parts` (each part's position in mm and its turn as a 3 × 3 matrix by rows) and `energy` in joules. A joint with several values is named "joint name.value name". A step also gives `limited`, the joints that reached a limit, and `ok`. A joint that passes a limit is put on the limit with its speed set to 0: a dead stop, with no bounce. When a step gives no finite result (a very large effort on a very light part, or too long a time step), `ok` is false with a `reason`, and nothing steps until you reset.

Gravity points down the assembly's Y axis. Every part needs a material (click the part in the assembly, then **Material** in its panel). The first part of the assembly is held still. An episode changes nothing in the assembly and makes no undo step; it keeps the model as it was at the reset. There is one episode per window. To see a result on screen, set the joints with `cc.assembly_joint_set(...)`.

A controller with its own reward, for an assembly with joints named Shoulder and Elbow:

```
import cadcraft as cc

class Arm:
    def reset(self, seed=1):
        obs = cc.assembly_episode_reset(dt=0.005, noise=2, seed=seed)
        self.goal = {"Shoulder": 30, "Elbow": 0}
        return obs

    def step(self, efforts):
        obs = cc.assembly_episode_step(efforts=efforts)
        reward = -sum(abs(obs["joints"][n] - v) for n, v in self.goal.items())
        done = not obs["ok"]
        return obs, reward, done

arm = Arm()
obs = arm.reset()
for i in range(500):
    efforts = {n: 0.001 * (v - obs["joints"][n]) - 0.00005 * obs["speeds"][n]
               for n, v in arm.goal.items()}
    obs, reward, done = arm.step(efforts)
    if done:
        break
print(obs["joints"])
```

The numbers in this example suit parts of a few grams; the arm settles a few degrees from its goal, because gravity pulls against the rule. A heavier arm needs larger numbers. A rule that pushes too hard for the time step makes the values swing wider and wider until `ok` is false: lower its numbers, or shorten `dt`.

Not counted: contact between parts or with a floor, friction, motors and gear ratios. Refused: an assembly whose joints close a loop, or with a coupling or a tangent joint. At most 60 moving joint values; a long run on a large assembly holds the window while it computes. An AI assistant you connect has the same three tools.

## Save a video of the run

After **Run**, **Save video** on the Motion card writes the run as a file you can send: a **WebM** or **MP4** video, a looping **GIF**, or the pictures one by one as numbered PNG files in a **ZIP**. MP4 is offered only where your browser can write it; if it cannot, the card says so and you can choose WebM, GIF or pictures.

- **Width** is the view's own width, 1280 or 1920 pixels (a GIF is at most 640 wide). The pictures are drawn from the camera as it is now: turn the view first.
- **Frames per second** "The run's own time" writes one frame for each step and plays them over the time you gave the run. A fixed rate (12, 24, 30) writes frames at that rate and works out the joint's value between two steps.
- **Show time and value** prints the time and the driven value in the top left corner of every frame.
- A run that **stopped when parts touch** is saved up to the stop.
- A bar shows the progress, with **Cancel**. When it is done or cancelled the assembly goes back to where it was; a cancelled video writes no file.

The choices are saved with the study in the assembly file; the frames are not. Nothing else in the assembly changes. Very long runs (hundreds of steps at 1920 pixels) take a while and a lot of memory, most of all as a GIF.

## Keep the path of a point

In the motion card, follow a point, set the joint's range and choose **Run**, then **Keep the trace** beside the point. The line it draws stays in the view after the card is closed, is listed under **Traces** in the assembly tree, and is saved in the assembly file. An assembly that holds a trace cannot be opened by an earlier version of PartCraft.

**Seen from** (in the card before you keep it, or in the trace's panel) chooses which part the line is recorded against. **The fixed part** gives the path as you see it. Another part gives the path as seen by something riding on that part, and the line moves with it.

Click the trace in the tree for its panel:

- Its name, length, number of points and time.
- **Update** runs its study again with the parts as they are now and replaces the line. The line never changes by itself, so press **Update** after you edit a part or a joint.
- **Save CSV** writes time, X, Y and Z, in millimeters, in the axes of the assembly (or in the own axes of the part the trace is seen from).
- **Save DXF** (one 3D polyline) and **Save SVG** are turned so that one side faces you: **DXF and SVG look along** chooses it. **Its flattest side** shows a flat path at its true size. The DXF is only turned, never squashed. A flat drawing program, CadCraft included, drops the third coordinate when it opens a 3D polyline, so a path that is not flat on a side is seen from that side only.
- **Start**, **End**, **Time** and **Steps** in the panel are the settings the path was made with: change one and the study runs again. **Made from** says how many samples the line came from.
- **Add to the part** puts the path, where it stands now, among the Surfaces curves of the part you choose under **Add as a curve of**, so a sweep or a path pattern of that part can follow it (in the lab). It is a copy: it does not change when the path is updated.
- **Delete trace**, or select it and press Delete. The eye beside its row hides it.

A point you clicked stays the same distance from the middle of the face you clicked it on, so a point on the end face of an arm moves out when you make the arm longer. If the part, the joint or that face is removed, the trace is marked **out of date** and keeps its old line.

With **Measure** (key M), click the line for its length, then a second thing (**Shift**+click for a whole part) for the least distance between them.

- The line runs straight from one step of the study to the next, so on a curve it reads a little short: at 24 steps a full circle reads about 0.3 % short. Use more steps (up to 400) for a closer line. Points closer than 0.01 mm to a straight run are left out.
- A trace is a line in the assembly; **Add to the part** copies it into a part as a Surfaces curve. It is not a sketch curve, and the space a whole part sweeps through is not made.

## Contact sets: parts that stop when they touch

A contact set is a named list of parts, or **All parts**, that you switch on or off. With a set on, a joint you move stops at the first place two of its parts touch, so you do not have to type limits.

1. In the Assembly panel, under **Contact sets**, choose **New contact set…**. Tick two or more parts (or **All parts**), give it a name and choose **Make contact set**. A part's own panel lists the sets it is in.
2. Drag a joint's slider, or type a value. The movement stops where the parts meet, the two parts light up, and the status line says for instance "Stopped: Leaf 1 touches Leaf 2 at 37.5°". A typed value beyond that point is refused with the same line.
3. Untick the set to let the parts pass through each other again. **Delete** removes the set; the parts stay. Sets are saved in the assembly file.
4. A motion study stops the same way when you tick **Stop at contact sets** on its card, and marks the time it stopped.
5. **Only parts of** limits Clash and the Clearance check to the parts of one set.

Parts joined rigidly (a rigid joint, a rigid group, a sub-assembly), and pairs that already touch or overlap where the move starts, are left out of the stop; the status line names the pairs that were left out. Round faces are facets in the mesh, so two round parts of the same size turning in each other may touch by slivers.

If the search takes too long while you drag, PartCraft tests only the value you release at and puts the joint back if the parts touch there; the log says so with the part counts. This is a stop, not a physical simulation: there is no friction and parts do not push each other.

## A contact study

**Assembly › Contact** shows how an assembly carries its loads where parts press on each other. Each part brings its own supports, loads and material from its own **Simulation** study (a fixed face on one part, a force on another); here you choose the pairs. **Add a pair**, then **Pick side A** and click faces of one part, **Pick side B** and click faces of a different part (a click on a chosen face takes it off; Esc or Done ends the picking). A pair is **Frictionless** (the parts press but slide) or **Bonded** (they stay together); the stiffness factor sets how hard the contact resists sinking in (20 is a fair start, 1000 for a stiff steel stack).

**Solve** runs the load in steps and shows the contact force, the deepest sinking in, the largest movement and the largest stress. A part with no pair is left out and the card says so. Frictionless contact does not hold a part sideways: give every part a support in its own Simulation study, or bond it, or the steps may not settle. The pairs and settings are saved in the assembly file.

**Export CalculiX deck** writes the same model as a CalculiX input file (.inp). CalculiX is a separate program you install and run yourself; **Read CalculiX results (.frd)** then reads the displacements back on this assembly's mesh and refuses a file made for another mesh. The solver here is plastic-capable but not explicit dynamics, and nothing here is a certified analysis: have an engineer check anything that matters.

Notes pinned to a part (Notes on the part) stay with the part. In an assembly, a note on a face of a placed part is kept on the assembly and goes with the part when it moves; the part's own notes show beside them, read-only.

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

## Find fasteners

An assembly from a STEP file often holds screws, nuts and washers under names like Body12. {{ui:Find fasteners}} picks them out by their shape, so the parts list can group them or leave them out. Choose it in the Assembly group of the toolbar (in the PRO-cad1 Ribbon layout: the {{ui:Assembly}} tab, {{ui:Joints}} panel), or under the parts list in the assembly panel.

**It goes by shape and proportions. It reads no thread and no standard, and it can be wrong.** Nothing is marked until you accept it.

1. The card lists each part that looks like a fastener once, with its kind, the size read from the shape, how sure the match is and how many copies there are. Click a name to select a copy.
2. Clear the tick of any row that is wrong. Rows marked **Maybe** start unticked; {{ui:Tick all}} ticks them too.
3. Choose {{ui:Accept ticked}}. The tree shows each marked part as a screw, nut or washer, and the assembly box counts the marked copies. One {{ui:Undo}} takes the whole lot off again.

### What counts as what

- **Washer:** a flat round ring with one hole, at most a quarter as thick as it is wide. One thicker than 0.18 of its width is only a **Maybe**.
- **Nut:** a hole through a six-sided body, between 0.3 and 1.5 hole diameters high and 1.3 to 2.2 hole diameters across the flats. A four-sided one is only a **Maybe**, because any square block with a hole looks like that.
- **Screw:** a round shank with one head, 1.3 to 2.5 shank diameters wide and shorter than the shank, and at least 1.5 shank diameters long in all. Studs and set screws have no head and look like pins, so they are not found.
- A standard part is listed as **Standard part**. A standard pin, bearing, key or gear is not listed.
- Every round surface must be on one line. A flanged part with bolt holes, or a part with several holes, is not listed.
- A part that is only triangles (an STL, OBJ or 3MF body) has no round surfaces to read, so it is not found. A STEP file keeps them.

A ring, a spacer or a pin with a head can be shaped just like a fastener. Look at the list before you accept.

### Marking by hand

Right-click a part in the tree and choose **Mark as fastener**: Screw, Nut, Washer or Not a fastener. The same choice is in the right panel when a part is selected. The mark belongs to the part, so every copy has it.

The marks are saved in the assembly file. A PartCraft from before this was added opens the file and leaves them out; saving there loses them. A mark stays when you edit the part, so check it again after changing its shape.

## Can a socket reach it?

Before a part is made, check that a socket can get onto a screw head or nut. Choose {{ui:Socket reach}} in the Assembly group (in the PRO-cad1 Ribbon layout: the {{ui:Assembly}} tab, {{ui:Joints}} panel), then click the head or the nut. PartCraft tries a socket on a straight extension with the wrench head at its far end, along the screw's axis, and says one of these:

- "Reaches, 1.8 mm clear at the tightest place (by Side plate<1>), the wrench can swing 140°."
- "Does not reach: Roof<1> is in the way 20 mm above the head." "Beside the head" means the socket cannot come down over the head.

The tool is drawn see-through in place, green when it reaches and red when it does not, and the parts in the way are marked red. {{ui:Close}} or {{key:Esc}} closes the card and takes the tool out of the view.

### What is tried

The tool is tried where it sits on the fastener. **The way you bring it there is not checked:** a part farther out along the axis, beyond the wrench head, is not counted.

- **The socket** from the top of the head upward, and beside the head down to the face it sits on, so a counterbore that is too narrow is found.
- **The extension** above the socket, and **the wrench head** above that. Each is a solid cylinder.
- **The swing:** a bar as long as the handle, as thick as the wrench head is high, turned about the axis in 2° steps. The answer is the largest unbroken angle.
- Hidden parts are still checked: hiding a part does not take it out of the way.
- The screw or nut itself and its washers are left out. For a nut, the screw through it is left out too, and the card says how far its end stands past the nut: your socket must be hollow at least that deep.

### The sizes are yours to type

The fields start with PartCraft's own estimate from the size across the flats. It is not a standard: **measure your own socket** and type what you find. What you type is kept on this computer, not in the assembly: the socket's diameter and length for that size across the flats, the other sizes for every fastener. {{ui:Back to the estimate}} forgets them. A socket outside diameter that is not larger than the head is refused, and the card gives the head's size.

### Many at once, and other heads

{{ui:All standard fasteners}} checks every standard screw and nut and lists one line for each. Click a name to see it in the view; {{ui:Save CSV}} saves the same lines.

You can also click a round or six-sided boss on a part that is not a standard part. For a round face its diameter is taken as the size, and the card says so.

### How exact it is

The check uses the parts' flat facets, so a figure near a round face can be out by the amount the card gives. Check for clashes is separate: it compares the parts with each other, not with a tool. Nothing is written to the assembly.

### Not built

Other kinds of wrench (open-end, ring, hex key), universal joints, and a table of standard socket sizes are not built.

## Simplified copy

To hand someone the shape of an assembly without what is inside it, choose {{ui:Simplified copy}} in the Assembly group (in the PRO-cad1 Ribbon layout: the {{ui:Assembly}} tab, {{ui:Joints}} panel), set the choices and choose {{ui:Work out}}. The card then shows the parts and triangles before and after, the size before and after, and every part that was left out, with the reason. Click a name in that list to select the copy in the assembly and check it. Nothing in the assembly changes: no undo step is added and the file is not marked as changed. You can also find it in the command search while an assembly is open: type simplify or shrinkwrap.

If some parts are not built yet, the card says how many; choose {{ui:Build them now}} first. If the assembly changes after the copy was worked out, the old result is dropped: choose {{ui:Work out}} again. The choices on the card are not saved in the assembly or in your settings.

**The copy is made of flat facets.** **A part that shows only through a gap narrower than the look resolves may be left out: check the list.**

### The choices

- {{ui:Leave out parts that cannot be seen}} (on): see below.
- {{ui:Leave out parts smaller than}} (off): a length in mm. A part is small when the diagonal of the box round it is shorter. Small parts are taken out first, then the look is made, so what was behind a small part can be seen. Leaving out small parts can make the copy smaller overall; the card says by how much.
- {{ui:Fill inner hollows}} (on): a closed empty space inside a part is filled. An opening to the outside is not a hollow, so a bore or a pocket stays.
- {{ui:Result}}: {{ui:Each part a piece of its own}} keeps the parts apart, so the space between two parts (a box under a lid) is still there in the file. {{ui:One closed solid}} joins them into one body, and with {{ui:Fill inner hollows}} on the space they close in is filled too. Parts that do not touch stay separate pieces, and the card says how many. If a part is not closed, the card names it and the choice goes back to separate pieces.
- {{ui:Keep names and colors}} (on): off, every piece is grey and named Part 1, Part 2 and so on. One closed solid has no part colors.

Hidden copies are left out of the copy and are not looked at. A part that did not build is not in the copy, and the card names it.

### How "cannot be seen" is decided

PartCraft draws the assembly from 26 directions (the faces, edges and corners of a cube), each picture 512 points across, and notes which part shows at each point. A part that shows at 4 points or more in some picture is kept. The width of one point is the figure the card gives as "The look resolves". A part that alone reaches the outermost size of the assembly is always kept, so leaving out unseen parts never changes the size.

Things that follow from this: a part seen only from a direction between the 26 may be left out, and so may a part that shows less than the look resolves. A part you can see through a window is kept, whole.

### Saving

{{ui:STL}}, {{ui:3MF}} or {{ui:STEP (faceted)}} saves one file named after the assembly with "-simplified". 3MF and STEP hold each piece on its own, with its name and color. STL is one mesh without names or colors. A STEP file made this way has flat faces only, not true cylinders.

### New part: the assembly as one body

In the lab. {{ui:New part}}, beside the save buttons, writes a PartCraft part file that holds one body: every part in the copy, joined where it stands, in one color. The file is named after the assembly and uses the assembly's unit. It has no components, joints or features: its history is that one body.

1. Put the assembly in the pose you want and choose {{ui:Simplified copy}}.
2. Set the ticks, then choose {{ui:Work out}}. The save buttons appear with the result.
3. Choose {{ui:New part}} and save the file.
4. PartCraft asks whether to open it. {{ui:Open it}} opens the new part, asking first about unsaved changes; {{ui:Stay here}} leaves you in the assembly.

- It takes the pose on screen: a joint you turned or slid stays where you put it. An exploded view is not copied; the parts are taken where the joints hold them.
- The body takes the default part color and no material, and no part names or colors go into it, whatever {{ui:Keep names and colors}} is set to.
- A joined body with more triangles than one part can hold is refused: leave out small parts and try again. Very large assemblies have not been tried.
- Hidden copies, and copies the configuration table leaves out, are not in the body. The ticks on the card count here too: untick {{ui:Leave out parts that cannot be seen}} to join every shown part, and {{ui:Fill inner hollows}} decides whether a closed empty space is filled.
- Parts that touch become one solid. Parts that do not touch stay separate pieces of the same body, and the status line says how many. The geometry check then lists that body as holding loose pieces; this is expected.
- The body is made of flat facets, so a round face is many small flat ones. It can be measured, sketched on where it is flat, cut and exported.
- A part that is not a closed solid, or that has no shape (not built, or unloaded), is named and no file is written.

PartCraft's own {{ui:Import}} makes one body of a whole file. To open a copy there, choose {{ui:One closed solid}} before saving: pieces that meet edge to edge, such as a lid flush with its box, do not make one closed body otherwise. The file name still carries the assembly's name: rename it if that should not travel.

### Not built

Small holes and fillets are not taken off the outside ({{ui:Defeature}} does that on a single part). There is no link that updates the copy when the assembly changes, no exact copy with true curved faces, and the copy is not placed back into the assembly as a part.

## Envelope body

An envelope body is the outside of an assembly made as one light body and kept in the assembly, for checking the room it takes and for handing its shape to someone else. With an assembly open, choose {{ui:Envelope body}} beside {{ui:Simplified copy}} in the Assembly group (or type envelope in the command search), set the choices and choose {{ui:Make}}.

- {{ui:Goes around}}: {{ui:The whole assembly}}, or {{ui:Chosen parts}} with a tick for each copy.
- {{ui:Detail size}} (mm): 0 keeps every hole and opening; only what cannot be seen from outside is left out and closed hollows are filled. Over 0, the body is redrawn on a grid: holes and gaps narrower than about that size are filled, features thinner than it are dropped, and curves and slopes become steps. A thin ledge or plate that sticks out can be dropped this way, which leaves the body smaller than the parts: the card says by how much. A small detail size on a large assembly is made coarser, and the card says which size was used.
- {{ui:Leave out parts under}} (mm): parts whose box diagonal is shorter are not wrapped. 0 leaves none out.

The card shows the triangles before and after the detail size, the size, and whether the body is one piece. Parts that do not touch give separate closed pieces. A part that is not a closed solid is named and no body is made.

The envelope is drawn see-through over the parts. {{ui:Show the envelope}} hides or shows it and is saved with the assembly; {{ui:Show the envelope on its own (view only)}} hides the parts on screen while ticked. It is not a part: the parts list, the mass and the interference check leave it out. When a part changes, the card says so; choose {{ui:Update}}. {{ui:Make}}, {{ui:Update}}, showing, hiding and {{ui:Remove envelope}} are each one {{ui:Undo}} step.

{{ui:STL}}, {{ui:3MF}} or {{ui:STEP (faceted)}} saves the body alone, in a file named after the assembly with "-envelope". An assembly that holds an envelope body cannot be opened by an older PartCraft.

Not tried: assemblies of more than 500 parts.

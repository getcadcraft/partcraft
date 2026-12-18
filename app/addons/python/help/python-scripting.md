---
title: Python scripting
summary: Write a short Python script, press Run, and it works the app through the same functions the app offers to assistants: read, edit, save and export.
section: reference
order: 40
keywords: Python, script, scripting, console, cadcraft module, tools, automation, run, stop, undo
---

## What it is

The Python scripting add-on puts a **Python** panel in PartCraft: a code editor, a console, and a list of the functions your script can call. Add it from the Library, then switch it on under Settings, Add-ons.

A script starts with one line:

```python
import cadcraft as cc
```

After that, `cc` holds one function per tool PartCraft offers to assistants. A function takes keyword arguments and returns plain Python data: a dict, a list, a number or a string. `cc.tools()` lists the functions with their group (read, edit, save, export) and a one-line description, `cc.app` is the app's name, and `help(cc.name)` shows what one function does and which arguments it takes. Press **Tools** in the panel to search the list; clicking a function inserts a call.

If a tool refuses or fails, the function raises `cadcraft.ToolError` with the tool's own message. Arguments are checked against the tool's description before it runs, so a wrong or missing argument is refused with a plain message and the line it was on.

## Run, Stop and undo

- **Run** (F5) runs the whole script. **Run selection** (Ctrl+Enter) runs only the selected lines.
- **Stop** ends the script at once, even in the middle of a loop.
- A script runs only when you press Run. It never runs when a file opens, when you switch the add-on on, or by itself.
- **One run is one undo step.** Press Undo once and everything the script changed comes back.
- A script that runs for more than two minutes, or more than five million lines, is stopped.
- Errors show in the console with the line number; click the number to go to the line.

You can open a `.py` file into the editor and save the script as a `.py` file. The editor remembers your last script in this browser; to keep several, use **Scripts**.

## Scripts as buttons, with a form

Press **Scripts** in the panel, then **Save this script**. Give it a name and, if you like, tick **Show it as a button in the toolbar**: the button appears in a Python group at the end of the toolbar of PartCraft and runs the script when you press it. The script is kept in this browser (not in the file), up to 100 scripts; **Edit** puts one back in the editor, and the bin deletes it.

The first comment lines of a script say what it is:

```python
# button: Make a plate
# icon: bi-square
# tip: Draws a plate with a hole
# input width: number(1..500) = 100 | Width in mm
# input kind: choice(plate, tube) = plate | Kind
# input name: text = Plate | Name
# input solid: bool = yes | Make it solid
# input count: integer(1..10) = 3 | Copies
import cadcraft as cc
print(cc.inputs['width'], cc.inputs['kind'])
```

Each `# input` line is one field of a small form that opens before the script runs, with Run and Cancel. The types are `number`, `integer`, `text`, `bool` and `choice(a, b, c)`; a range such as `(1..500)` is checked before the script starts, and the form remembers your last answers while the page stays open. The answers reach the script as `cc.inputs`, a dictionary with the names you gave. A script with no `# input` lines runs at once. The same form opens when you press Run on a script that has inputs. If an input line cannot be read, the console says which, and the script does not run.

## Plug-in folders

Press **Scripts**, then **Plug-in folder** and pick a folder of Python files. Each file with a `# button:` or `# command:` line is added as a script of this add-on: a toolbar button, a command, or both. A file with neither (a helper) is skipped, and the console lists what was skipped and why. Picking a folder runs nothing, and the files are only read as text, at most 50 files of 100 KB each.

A `# command: PLATE` line (capital letters, digits and underscore) makes the script a typed command in CadCraft, PartCraft and the other apps that have a command line; where an app has none, or the name is already taken (a built-in, a LISP routine, another add-on), the script keeps its button and its place in the Scripts box. A plug-in cannot replace a command.

A plug-in is a script, nothing more. It runs in the same sealed Python as any script: the standard library, the app's tools through `cadcraft`, no files, no network, one undo step in the apps that group runs. It starts only when you press its button, type its command or press Run. Read the files of a folder you did not write before you add it, as you would any script: through the tools it can change and save the open file. **Remove** takes a folder's scripts away again.

## With no connection

The Python runtime is two files, about 7 MB over the network once. There are three ways to have it with no connection:

- **CadCraft Studio** carries the runtime in the app. Scripts run with no network at all.
- **Keep Python on this device** (the button under the console): fetches the runtime now and keeps it in this browser, so later runs need no connection. **Forget it** removes it again.
- **Save for offline**: with this add-on switched on, the app's saved offline copy includes the runtime.

If you run a script with no connection and the runtime is not on the device, the console says so and says what to do.

## From a Python program outside the app

**Download cadcraft.py** (under the console) gives you one file, standard library only, with the same `cadcraft` functions for a batch job, a server or another pipeline. It starts CadCraft's own `cadcraft-mcp` program (Node 20.19 or newer, or `npx`) and talks to it over standard input and output:

```python
import cadcraft
cc = cadcraft.connect_studio()          # CadCraft Studio must be open on this computer
# or, with no window, on a folder: cc = cadcraft.connect(root='~/Drawings', allow=['read', 'edit', 'save'])
print(cc.tools()[:5])
cc.close()
```

The function names and keyword arguments are the same as inside the app. `connect_studio()` finds the open Studio by the file Studio writes for you alone, so no token goes into your code, and Studio's Settings under Assistants decides which tools you get. `connect(root=...)` touches only the folders you name and only the permission groups you allow (read by default). A failing tool raises `cadcraft.ToolError` with the tool's own message.

## Write the script in Lua

Pick **Lua** in the Language box at the top of the panel to write the script in Lua 5.4 instead of Python. It works the same tools in the same sealed worker, with the same Run, Run selection, Stop, limits and one undo step per run. Each language keeps its own text in the editor, and the choice is remembered for the app. A `.lua` file opened in the editor switches the choice by itself.

- **Calling a tool.** `cc` is already there (or `local cc = require('cadcraft')`). A tool is one call with named values in a table: `cc.walls_add{ level = "Level 1", points = { {0, 0}, {5000, 0} } }`, or `cc.model_describe()` with none. A tool whose name is a Lua word gets an underscore (`cc.end_`). The Tools list inserts calls in this form.
- **Lists of tools.** `cc.tools()` lists the names, `cc.help('name')` tells what a tool takes, `cc.app` is the app's name.
- **Tables in.** A table with string keys is an object, a sequence is a list (1-based in Lua, 0-based in the tool), numbers stay numbers, an empty table is a list or an object as the tool asks, and `cc.null` stands for null.
- **Tables out.** The answer is a plain table: lists start at 1, a key whose value is null is left out.
- **Errors.** A wrong argument gives the tool's own message, with the script's line number, before anything is changed. A tool that fails raises a Lua error with its message; wrap the call in `pcall(function() ... end)` to go on after it.
- **Output.** `print` goes to the console.
- **Same as Python.** The Tools list, Examples, Run selection, saving a script (with `-- button:`, `-- icon:`, `-- tip:`, `-- command:` and `-- input name: type = default | Label` lines for a toolbar button and its form; a form's answers are in `cc.inputs`), Stop at once, the two-minute limit, and one Undo for a whole run.
- **Not in Lua.** Record steps (it writes Python), Step and Run to cursor, the plug-in folder (Python files only) and the PartCraft Script workspace. A Lua script has no `io`, no `os` beyond the clock and date, no `require` of anything but `cadcraft`, no `load` of compiled chunks and no way into the page.
- **The engine.** The first Lua run fetches the Lua engine (about 1 MB, once). Save for offline keeps it; Keep Python on this device does not, so Lua needs a connection the first time.

```lua
-- Four walls in a square, one call each; print shows each answer.
local corners = { {0, 0}, {5000, 0}, {5000, 5000}, {0, 5000} }
for i = 1, 4 do
  local a, b = corners[i], corners[i % 4 + 1]
  local r = cc.walls_add{ level = "Level 1", points = { a, b } }
  print(i, #r.walls)
end
```

## The sandbox

The script runs in a sealed Python, CPython's own WebAssembly build, in a separate worker. A fresh interpreter starts for every run of the editor. The **Notebook** tab (see the topic Notebook) keeps one interpreter alive between its cells, in the same sealed worker.

- It can use the Python standard library: math, json, re, statistics, itertools and so on.
- It has **no packages beyond the standard library**, **no files** on your computer and **no network**. It cannot reach anything in the page.
- Through `cadcraft` it can call every tool the app offers, so it **can change, save and export** the open file, as an assistant you allow could. Read the script before you run one you did not write.
- The first run fetches the Python runtime (about 7 MB over the network, once; the browser keeps it). The console shows the progress.

## Examples that run in PartCraft

These run in the Model workspace. The Script workspace and its own `cs` object stay as they were; this panel adds the `cadcraft` module beside them.

**1. Describe the part**

```python
import cadcraft as cc
d = cc.part_describe()
print(d["name"], d["units"], d["features"], "features")
```

**2. Make a bracket from a generator**

```python
import cadcraft as cc
r = cc.design_make(generator="bracket", material="aluminium", force=50, force_unit="N", arm=100, length_unit="mm", replace=True)
print(sorted(r.keys()))
print(cc.mass_properties()["volume"])
```

**3. Double a number and watch the volume**

```python
import cadcraft as cc
nums = cc.params_list()["numbers"]
depth = [n for n in nums if "depth" in n["key"].lower()]
if depth:
    before = cc.mass_properties()["volume"]
    cc.param_set(name=depth[0]["key"], value=depth[0]["value"] * 2)
    print(before, "to", cc.mass_properties()["volume"])
```

### Add and edit features

In PartCraft a script does not only read: it can build the part. Features are added and changed through the edit tools, and `cadcraft.part` wraps them in short helpers.

- **Add.** `cc.part.add(kind, ...)` adds a feature to the history, at the rollback bar if one is set, else at the end. The kinds include extrude (add or cut; blind, mid, through and the other end types), revolve, hole, fillet, chamfer, shell, linear and circular patterns, mirror, and reference planes, axes and points. `cc.feature_kinds()` lists every kind with its fields and defaults. A sketch is added with `cc.part.sketch(plane)`, a builder with `line`, `rect`, `circle`, `arc`, `point`, `polyline`, `dim` and `constrain`, then `finish()`.
- **Edit.** `cc.part.edit(feature, ...)` changes a feature's inputs, `rename` renames it, `suppress` turns it off or on, `move` reorders it, `delete` removes it, and `rollback(to)` moves the rollback bar (`rollback()` with no argument rolls forward to the end). A feature is named by its name or its id.
- **Parameters.** `cc.part.param(name, value)` reads or sets a parameter, adding it when it does not exist, and rebuilds. `equations={'depth': 'plate_t'}` on `add` or `edit` drives a number from the parameters.
- **A change that would break the part is undone.** If an add, edit or suppress leaves a feature failing to build that was building before, the change is undone and the function raises `cadcraft.ToolError` with the reason. Pass `allow_failure=True` to keep such a change; the failing feature is then listed in the result.
- **Refusals give the reason.** `move` is refused when a feature would come before one it needs. `delete` is refused, and lists the features that need it, unless you pass `cascade=True`, which deletes those too. `suppress` is refused when a feature that needs the suppressed one would fail.
- **One run is one undo step**, named "Python script", however many features the script added or changed.

The next five add and change features. They use `cadcraft.part`, small helpers over the same tools an assistant has (`help(cadcraft.part)` lists them). Run each in a new, empty part. Everything one run changes is one undo step named "Python script".

**4. A plate with holes, from two parameters**

```python
import cadcraft as cc
p = cc.part
p.param("plate_w", 80)       # parameters: add them, or set them when they exist
p.param("plate_t", 6)
s = p.sketch("front")
s.rect([0, 0], [80, 50], name="r")
s.constrain("coincident", "r.p1", "O")      # pin the corner to the sketch origin
s.dim("hdistance", "r.p1", "r.p2", equation="plate_w")
s.dim("vdistance", "r.p1", "r.p4", value=50)
plate = s.finish()["feature"]["name"]
p.add("extrude", sketch=plate, depth=6, equations={"depth": "plate_t"})
top = cc.faces_list(facing=[0, 0, 1])["faces"][0]["handle"]    # the top face, chosen by where it points
h = p.sketch(top)
h.circle([10, 10], 5, name="a")
h.circle([70, 10], 5, name="b")
h.dim("diameter", "a", value=10)
h.dim("diameter", "b", value=10)
h.dim("hdistance", "O", "a.center", value=10)
h.dim("hdistance", "O", "b.center", equation="plate_w - 10")
h.dim("vdistance", "O", "a.center", value=10)
h.dim("vdistance", "O", "b.center", value=10)
holes = h.finish()["feature"]["name"]
p.add("extrude", sketch=holes, op="cut", end="through")
print("volume", round(p.volume(), 1), "mm3")      # 80 x 50 x 6 less two 10 mm holes
p.param("plate_w", 100)                            # one number changes the width and the second hole follows
print("volume", round(p.volume(), 1), "mm3")
```

**5. A bracket from a sketch, an extrude, a fillet and a mirror**

```python
import cadcraft as cc
p = cc.part
s = p.sketch("front")
s.polyline([[0, 0], [60, 0], [60, 5], [5, 5], [5, 40], [0, 40]], closed=True)
sk = s.finish()["feature"]["name"]
p.add("extrude", sketch=sk, depth=30, name="Bracket")
# the inside corner of the L is the edge along the depth at x = 5, y = 5
edges = cc.edges_list(type="line")["edges"]
corner = [e for e in edges if e["direction"] and abs(abs(e["direction"][2]) - 1) < 1e-9
          and abs(e["midpoint"][0] - 5) < 1e-6 and abs(e["midpoint"][1] - 5) < 1e-6][0]
p.add("fillet", edges=[corner["handle"]], r=4, name="Inside round")
p.add("mirror", seeds="body", plane="right", name="Both sides")
for f in p.features():
    print(f["index"], f["name"], f["state"])
print("volume", round(p.volume(), 1), "mm3")
```

Undo once and the sketch, the extrude, the round and the mirror all go.

**6. Change a parameter and read the new volume**

```python
import cadcraft as cc
p = cc.part
p.param("w", 40)
s = p.sketch("front")
s.rect([0, 0], [40, 20], name="r")
s.constrain("coincident", "r.p1", "O")
s.dim("hdistance", "r.p1", "r.p2", equation="w")
name = s.finish()["feature"]["name"]
p.add("extrude", sketch=name, depth=10)
before = p.volume()
p.param("w", 60)
print(before, "to", p.volume())      # 8000 to 12000
```

**7. Suppress a feature and compare the mass**

```python
import cadcraft as cc
p = cc.part
s = p.sketch("front")
s.rect([0, 0], [40, 20], name="r")
base = p.add("extrude", sketch=s.finish()["feature"]["name"], depth=10)["feature"]["name"]
top = cc.faces_list(facing=[0, 0, 1])["faces"][0]["handle"]
h = p.sketch(top)
h.circle([20, 10], 6, name="c")
cut = p.add("extrude", sketch=h.finish()["feature"]["name"], op="cut", end="through")["feature"]["name"]
steel = 7.85e-3                    # grams per cubic millimeter (steel, 7.85 g/cm3)
with_hole = p.volume() * steel
p.suppress(cut)
print("with the hole", round(with_hole, 1), "g; without", round(p.volume() * steel, 1), "g")
p.suppress(cut, False)             # and back on
```

**8. A family of sizes, each exported**

```python
import cadcraft as cc
p = cc.part
p.param("size", 20)
s = p.sketch("front")
s.rect([0, 0], [20, 20], name="r")
s.constrain("coincident", "r.p1", "O")
s.dim("hdistance", "r.p1", "r.p2", equation="size")
s.dim("vdistance", "r.p1", "r.p4", equation="size")
name = s.finish()["feature"]["name"]
p.add("extrude", sketch=name, depth=5, equations={"depth": "size / 4"})
for size in (20, 30, 40):
    p.param("size", size)
    print(size, "mm:", round(p.volume(), 1), "mm3")
    cc.part_export(format="stl")      # in Studio add path="cube-%d.stl" % size to write a file; in the browser each one downloads
```

### Motion studies from a script

In the lab build (0.15). With an assembly open, a script can run the study of the **Motion** card for any settings and read the numbers, so trying twenty lengths or ranges is a loop. The block below needs an assembly with a joint.

```
import cadcraft as cc
j = cc.assembly_joints()["joints"][0]            # id, name, type, and each value with its limits
for to in (30, 60, 90):
    r = cc.assembly_motion_study(joint=j["id"], from_=0, to=to, duration=2, steps=45,
                                 follow={"part": j["parts"][1]})
    print(r["summary"]["text"])                  # first clash with its time, least gap, top speed
    for row in r["rows"][:3]:
        print(row["time"], row["value"], row["point"], row["speed"], row["clashes"])

cc.assembly_joint_set(joint=j["id"], value=45)   # the parts move there
cc.assembly_motion_show(joint=j["id"], from_=0, to=90)   # the Motion card opens and plays
```

- **The settings** are those of the card: `joint`, `key` (which value, for a joint with several), `from_` and `to` (Python takes `from` for itself, so the name has an underscore; in Lua it is `from`), `duration`, `steps` (up to 400), `law` (`linear`, `ease`, `sine`, `round-trip`), `follow` (one point: `part`, and `point` in the part's own millimeters, else its middle), `clearance`, `minGap` and `stop` (end where parts touch). A range past the joint's limits is held inside them.
- **What comes back** is `rows` (time, value, the followed point with its speed and acceleration, the clashing parts, the least gap) and `summary` (`firstClash`, `minGap`, `peak`, and `text` to print). The numbers are the card's. A study changes nothing in the assembly. One call returns up to 300 rows; `offset` gets the rest.
- **Setting a value** changes the assembly. All the changes of one run are one undo step. A value past the joint's limits, one a coupling or a formula drives, and a joint that does not exist are refused with the reason (`cc.ToolError`). Contact sets do not stop it.
- **Showing** opens the Motion card with the settings and plays the study; {{ui:Save video}} on the card writes it as a file, and so does `cc.assembly_motion_video` below.
- An assistant you connect has the same four tools.

### Exploded views and videos from a script

In the lab build (0.15). With an assembly open, a script can turn an exploded view into the animation of its manual, play it, and save it or a motion study as a video. The block below needs an assembly with an exploded view and a joint.

```
import cadcraft as cc
for v in cc.assembly_explodes()["views"]:
    print(v["name"], len(v["steps"]), "steps")
cc.animation_record_explode(view="Exploded view 1", step=1.5)   # leave view out when there is only one
cc.animation_play()                                             # the parts move apart in Illustrate
print(cc.animation_video(kind="webm", width=1280))              # or "mp4", or "png" (frames in a ZIP)
j = cc.assembly_joints()["joints"][0]
cc.assembly_motion_video(joint=j["id"], from_=0, to=90, duration=2, fps=24)   # or format="mp4", "gif", "png"
```

- **Recording** does what {{ui:Record the exploded view}} in Illustrate does: it opens the Illustrate workspace, makes the manual from the open assembly when none is open, and adds one key per step after what is there (`start` sets another time). A manual with changes that are not saved is never thrown away: the script is refused instead. Save the manual to keep the animation. All the changes of one run are one undo step of the manual.
- **Reading, clearing, playing:** `cc.animation_get()` gives the length, the key times and how far each part ends from where it started; `cc.animation_clear()` removes the keys; `cc.animation_play()` plays, with `loop=True` to repeat.
- **Saving:** `cc.animation_video` takes `kind` (`webm`, `mp4`, `png`) and `width`, and saves up to 10000 frames at the animation's own rate. `cc.assembly_motion_video` takes the settings of the study, plus `format` (`webm`, `mp4`, `gif`, `png`), `width` (1280, 1920, or 0 for the view's own), `fps` and `text`, and saves up to 4000 frames. A kind your browser cannot encode is refused with the ones to use instead.
- **Where the file goes:** in the browser it downloads. In CadCraft Studio give `path=`; an existing file is replaced only with `overwrite=True`. An assistant you connect has these tools too, and needs the Export permission to save a video.

Faces and edges are reached by name: `part.face('Extrude1.end')`, `part.edge('Extrude1.end', 'Extrude1.side:L1')`, `part.faces()`, `part.edges()`, `part.bodies()` and, in an assembly, `part.part('name')`. Give what they return to a feature: `part.fillet(part.edge('Extrude1.end', 'Extrude1.side:L1'), 2)`, `part.sketch(part.face('Extrude1.end'))`. The names are the ones the view shows when the pointer rests on a face or an edge.

## Limits

- Python needs a recent Chrome or Edge (version 137 or newer): it relies on WebAssembly stack switching.
- The script is not kept inside the file yet. Save it as a `.py` file to keep it with your work.
- Output over a few megabytes slows the console; print summaries, not whole models.

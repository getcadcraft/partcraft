---
title: Use PartCraft with an AI assistant
summary: Let your own AI assistant or script work with the open part: read its features, parameters and mass, change a parameter and rebuild, run a script, export and save. Off until you turn it on.
section: tasks
order: 60
keywords: show me a spot, point at, arrow, back to my view, turn my view, find by rule, pick one, faces where, ai, assistant, agent, mcp, model context protocol, script, automation, parameters, mass properties, stl, step, 3mf, permissions, disconnect, activity, folders, screenshot, picture of the view, measure, assembly, clashes, interference, suggest, suggestions, kept suggestions, drafts, reopen, closed the app, come back later, ask box, thinking depth, auto, low, medium, high
---

## What you will learn

How to let an AI assistant (or a script you wrote) look at the part you have open, change its parameters, run a script and export it, and how you decide what it may touch.

PartCraft has **no AI of its own** and sends nothing anywhere. You bring the assistant: any program that speaks the Model Context Protocol (MCP). PartCraft only gives it tools, and you choose which.

## Turn it on

1. Open {{ui:Settings}} (the gear in the app bar, or {{key:Mod+,}}) and go to the {{ui:PartCraft}} tab.
2. Under {{ui:Assistants}}, tick **Let AI assistants and scripts use PartCraft**. It is off until you do.
3. Choose what it may do. **Read** is ticked to start with; tick the others only when you need them. Read includes taking pictures of your 3D view.
4. To let it export and save into a folder, choose {{ui:Add a folder…}} under **Folders it may use** and pick the folder in Studio's dialog.

Assistants connect through **CadCraft Studio** on your computer: Studio shows the address and the token to paste into the assistant. A browser tab can't open a connection for an assistant.

## The Ask box: how deeply it thinks

The four levels are in the lab build (0.17). Open the Ask box with the speech-bubble button in the app bar; the buttons show under the question when your own model answers.

When your own model answers the Ask box (your key, or a model on your computer), four buttons sit beside {{ui:Ask}}: **Auto**, **Low**, **Medium** and **High**. Auto is the start value, and the box remembers your choice in this browser, for each app on its own. A choice of Quick you had made before is now Low, and Thorough is now High.

- **Auto** asks the model for nothing about thinking: it uses its own default. Your own step limit applies and no picture is taken.
- **Low** keeps a question to at most 6 tool steps, **Medium** to at most 10 (or your own limit when that is lower), and each asks the provider for its low or medium level of thinking where the model has levels.
- **High** asks for the high level, uses your own step limit, may take up to five minutes, and after a change sends one picture of the view to your own model (and nowhere else) to check the result.
- **What it costs.** Thinking uses extra tokens: up to about 2,000 a call for Low, 8,000 for Medium and 24,000 for High. The limits count this in the worst-case cost before each call, and the line under the buttons says it. A model that refuses the setting is asked again without it, and a model on your computer is never sent it.

## What an assistant can ask for

| Tool | Permission | What it does |
|---|---|---|
| `parts_open` | Read | In the lab (0.16). The [open parts](topic:use-with-ai-assistants#several-parts-open), one for each tab: tab id, name, which is in front, whether it has unsaved changes |
| `part_describe`, `features_list` | Read | The features in order with what built and what failed, the material, the solid's volume and size |
| `part_find_threads` | Read | The threads modeled as geometry in the part (an opened file): size, diameters, pitch, hand, length, how sure |
| `part_plain_threads` | Edit | Makes chosen found threads plain with a cosmetic thread note, one undo step each |
| `params_list` | Read | The parameters and every number an equation can drive, with their values |
| `workshop_get` | Read | In the lab. The machines and materials you ticked in [My workshop](topic:settings#my-workshop), with their sizes, and the rules for designing with them |
| `workshop_fit` | Read | In the lab. Whether the part, or one body, fits a ticked machine, and the first reason it does not, with the numbers |
| `selection_pinned` | Read | The faces, edges and points you pinned as the assistant's working set, each with its sizes; one whose face or edge is gone after a rebuild is listed as lost |
| `measure_last` | Read | The measurement you sent with {{ui:Send to the assistant}} on the Measure card: what it was taken between and the values |
| `note_picture` | Read | The picture of the view kept on a note, when you ticked {{ui:Keep a picture of the view}} |
| `selection_get` | Read | What you have selected right now, up to 20 things: features, faces, edges, points and bodies, with their sizes. The same list the Ask box sends |
| `notes_list` | Read | The [notes pinned to the part](topic:notes-on-the-part): number, text, what each is on, whether it is ticked {{ui:For the assistant}}, done or lost, and the answers under it. It can list only the open ones or only the ticked ones |
| `note_add`, `note_reply`, `note_done` | Edit | Pin a note to a face, an edge or a corner, answer under a note, and mark it done or open again. Answers carry the assistant's name and the time. The model does not change. One undo step each |
| `checks_list` | Read | The [checks kept in the part](topic:checks-on-the-part): text, what each is on, the limit, the value found, and its state: holds, stale (shown to you as Out of date) or broken, with the reason |
| `check_add`, `checks_verify`, `check_remove` | Edit | Record a measurable statement about the part (distance, angle, size, volume, mass, box or no_clashes, with a value and tolerance or a min and max), measure the checks again, remove one. A check that does not hold is stored broken and the result says so. One undo step each; the model does not change |
| `script_step_add`, `script_step_edit`, `script_step_get` | Edit, Edit, Read | Leave a Script step in the history (CraftScript, Lua or Python), change its text or its declared values, read it back with its last error. Each change is one undo step and rebuilds at once; a script that fails undoes the change and returns the error with its line, unless `allow_failure` is true. The answer lists each check kept in the part and whether it still holds. The script runs only in the sealed script runner. See [Script feature](topic:script-feature). |
| `mass_properties` | Read | Volume, area, center of mass, the inertia about it; the mass when the part has a material |
| `view_screenshot` | Read | A picture of the 3D view of a part or an assembly as you see it, or from the front, back, left, right, top, bottom or an isometric corner. It can cut the model by a section plane for that picture, and write the names of the bodies or placed parts on it. Your own view does not move. Not a picture of a drawing sheet ([Point into the part](topic:use-with-ai-assistants#point-into-the-part)) |
| `pick_ray` | Read | The face or edge a ray meets, also with the part cut by a section plane ([Point into the part](topic:use-with-ai-assistants#point-into-the-part)) |
| `measure` | Read | One face, edge or point: its area or length, radius, and the box around it. Two: the least distance, the angle, the gap between parallel faces, center to center for circles. The same figures as the Measure tool ([Measure](topic:measure)), in millimeters and degrees |
| `slice_at` | Read | The part cut by a plane at a height: area, perimeter, pieces, holes, and the outlines as points (thinned when there are very many, and the answer says so). See [Slice at a height](topic:measure#slice-at-a-height) |
| `assembly_describe` | Read | In an assembly: the parts (name, where each came from, how many copies, position and turn, fixed, joined or free), the joints with their two parts and values, couplings and named states |
| `assembly_clashes` | Read | In an assembly: the pairs of parts that run into each other with the shared volume, and the pairs that only touch, as the assembly's Clash check finds them. Pairs and kinds you hid are counted, not listed |
| `assembly_clearance` | Read | In an assembly: the pairs of parts closer than a gap, with the distance and the two closest points, as the assembly's [Clearance check](topic:check-assembly) finds them. Pairs that touch or overlap are listed apart |
| `assembly_near` | Read | In an assembly: every other part within a distance of one part, nearest first, with the gap between surfaces and the two closest points; parts that touch come first. The rows are the Clearance check's |
| `assembly_measure` | Read | In the lab (0.16). In an assembly: measure between a face, edge or point of one part and one of another, or the least distance between two whole parts, with the distance, the two closest points, the angle and, for parallel faces, the gap. Hidden parts are measured too. Everything is in assembly coordinates; a point given as `[x, y, z]` with a part is in that part's own coordinates. Nothing is selected, changed or added to undo |
| `assembly_joints`, `assembly_motion_study` | Read | In the lab (0.15). In an assembly: the joints with their limits, and a [motion study](topic:check-assembly) of one joint with the settings of the Motion card: a row for each step and a summary with the first clash. Nothing in the assembly changes |
| `assembly_motion_show`, `assembly_joint_set` | Read, Edit | In the lab (0.15). Open the Motion card with those settings and play them, without writing them to the file; set a joint to a value, which moves the parts and can be undone. A value past the joint's limits is refused |
| `assembly_episode_reset`, `assembly_episode_step`, `assembly_episode_observe` | Read | In the lab (0.16). In an assembly: [step it from a script](topic:check-assembly#step-an-assembly-from-a-script) under gravity and forces at the joints, one small time step at a time, and read the joint values, part positions and energy. Nothing in the assembly changes |
| `assembly_explodes`, `animation_get`, `animation_play` | Read | In the lab (0.15). List the exploded views of the assembly, read the manual's [animation](topic:illustrate-animation), play it |
| `animation_record_explode`, `animation_clear` | Edit | In the lab (0.15). Record an exploded view into the animation (opening Illustrate and making the manual when needed), or remove every key. Can be undone |
| `animation_video`, `assembly_motion_video` | Export | In the lab (0.15). Save the animation or a motion study as a video: WebM, MP4 where the browser can, or pictures in a ZIP |
| `versions_propose`, `versions_picked` | Edit, Read | The assistant offers two to four versions of the part, each with other values of its parameters. A card opens over the 3D view with one tile per version: a picture, the values that differ from the part, the overall size, the volume and the mass. A version that cannot be built is greyed with its reason and cannot be picked. Click a picture for a larger one. {{ui:Use this one}} puts that version's values into the part as one step you can undo; {{ui:Close}} keeps the part as it was. The part does not change until you pick, and editing the part yourself closes the card. `versions_picked` tells the assistant whether you picked one, closed the card, or are still looking. Only parameters that hold a plain number can be set; versions that differ in features or sketches are not offered. See [Sweep a parameter](topic:parameter-sweep) for stepping a parameter yourself |
| `assistant_steps_list`, `assistant_step_back` | Read, Edit | In the lab (0.16). The [steps assistants made](topic:restore-points#steps-of-the-assistant) on the open part or assembly, kept with the file, and going back to before one of them, as one step you can undo |
| `rough_sketch_show`, `rough_sketch_answer`, `rough_sketch_clear` | Read | In the lab (0.16). Shows you a see-through [rough sketch](topic:use-with-ai-assistants#a-rough-sketch-before-the-assistant-builds) before it builds, reads your answer and takes the sketch away |
| `conversation_keep` | Edit | In the lab (0.16). Hands in one turn (what you asked, what the assistant did) to the [conversation kept with the part](topic:conversation-with-the-part), or with the open assembly. Refused until you switch it on for that part or assembly |
| `conversation_list` | Read | In the lab (0.16). The turns kept with the part (or the open assembly itself), newest last, with a search |
| `conversation_find` | Read | In the lab (0.16). Searches the conversations of an assembly, its sub-assemblies and its parts, in that order, or of the open part. Changes nothing |
| `conversation_state` | Read | In the lab (0.16). Whether the conversation is kept for this part or assembly, and how many turns there are |
| `param_set` | Edit | Sets a parameter or a feature's number and rebuilds. One step you can undo |
| `form_get`, `form_set` | Read, Edit | In the lab (0.16). The [parameter form](topic:param-form): its fields and values, and filling them in within their limits, on the part or on a placed copy in an assembly. One step you can undo |
| `feature_get`, `feature_kinds`, `sketches_list`, `sketch_get`, `configs_list`, `bodies_list`, `faces_list`, `edges_list`, `part_rebuild` | Read | One feature in full, the kinds of feature, the sketches and one sketch's geometry, dimensions and relations, the configurations, the separate bodies with volume and bounding box, the faces and edges you can pick (with a handle for each; by rule, by feature, or exactly one: see Find by rule, pick one), and a rebuild that reports every feature's state. `features_list` can also return each feature's inputs |
| `sketch_add`, `sketch_edit`, `feature_add`, `feature_edit` | Edit | Add a sketch (lines, rectangles, circles, arcs, dimensions and relations), add a feature of any kind the history holds with the inputs its panel takes, change a sketch or a feature's inputs. A change that leaves a feature failing is undone and the reason returned, unless `allow_failure` is true. One undo step each |
| `feature_rename`, `feature_suppress`, `feature_move`, `feature_delete`, `history_rollback` | Edit | Rename, turn off or on, reorder (refused with the reason when something would come before what it needs), delete (refused while other features need it, unless `cascade` is true) and move the rollback bar. One undo step each |
| `param_add`, `param_rename`, `param_delete`, `param_link`, `config_save`, `config_switch`, `config_delete` | Edit | Add, rename and delete parameters (a parameter in use is not deleted), drive a number with an equation, and add, switch and delete configurations. One undo step each |
| `script_reference` | Read | The functions a script may call, one line each (how it is called and what it does), all of them or only those holding the words asked for. A long answer comes in pages |
| `script_guide` | Read | Short guides for writing a script (profile and extrude, patterns, holes and rounds, checking the result), each with a script that runs |
| `script_run` | Edit | Runs a CraftScript, Lua or Python script the way the {{ui:Script}} workspace does: sealed, no files and no network. The part does not change |
| `program_run` | Edit | One TypeScript program builds or changes the part in one call, with a report of what was made (see **One program instead of many calls** below) |
| `drawing_make` | Edit | A drawing of the part, as {{ui:One-step drawing}} makes it: sheet, views, the part's dimensions, hole callouts and center marks. You may give the sheet size, scale and views. A part with a drawing gets a new sheet. With `pdf: true` it also writes the PDF, which needs Export too ([Drawing in one step](topic:drawing-dimensions)) |
| `drawing_export` | Export | The part's drawing as a file: `format` pdf, svg, dxf or dwg (`sheet`, `path`, `overwrite`). With `view` (an id from `drawing_describe`, for example `front`) an svg, dxf or dwg holds that one view alone at the part's true size, with no border, title block or dimensions; `hidden_lines: false` leaves its hidden edges out and `tangent` (off, thin, on) sets its tangent edges, for that file only, without changing the drawing. A PDF with `view` is refused. |
| `export_presentation` | Export | A presentation (.pptx) of the part or assembly, as {{ui:Export}} › {{ui:Presentation (.pptx)…}} makes it: title, views, section, what to include, slide shape, picture size, and `slides_extra`, text slides the assistant writes itself, after the title slide or at the end (`place`). Changes nothing |
| `part_export` | Export | STL, 3MF, STEP or OpenUSD (.usdz, .usda, .usdc), as {{ui:File}} › {{ui:Export}} writes them; with the app's window open also GLB, OBJ or PLY. For STEP, `faceNames` writes each face with its name and `faceList` returns the list of names |
| `link_push` | Edit | Updates a model linked from another program (see [Keep a .3dm model live](topic:live-3dm-link)) |
| `link_status` | Read | Says whether a linked model is still here and when it last updated |
| `part_save` | Save | PartCraft's own {{ui:Save}} |
| `illustrate_export` | Export | A manual from the {{ui:Illustrate}} workspace as PDF or SVG line art of its views, as the interactive 3D file, or its instructions as PDF or a web page, as the workspace's {{ui:Export}} and {{ui:Instructions}} menus write them ([Manuals](topic:illustrate)) |

## One program instead of many calls

When the steps follow from each other or from sums (a plate and a row of holes whose spacing is worked out), an assistant can send one TypeScript program with `program_run` instead of many single calls. The program uses the same `part` calls as [a TypeScript script](topic:craftscript-typescript) in the {{ui:Script}} workspace, runs sealed (no files, no network) and gets no rights it did not have before. It works on a part, not an assembly, and not while a sketch is open. It also works with no window, on a part the command line holds.

To use it, turn assistants on, tick **Read** and **Edit** (see **Turn it on** above), then ask for the whole job at once, for example: "Build a plate 80 by 30 by 6 mm with a row of six 5 mm holes, and check that it is one body." You never call the tool yourself. A call can also pass `values`, which the program reads by name, so the same program can be run again with other sizes.

Its steps are applied all or nothing, as one undo step named "Assistant: program (N steps)". The answer is one report:

| In the report | What it holds |
| --- | --- |
| `ok`, `undone` | whether it worked; `undone` is true when nothing was kept |
| `printed`, `value` | the lines the program printed (at most 200 lines) and what it returned |
| `errors` | every type error with its line and column, or the run-time error with its line |
| `checks` | each check, what was expected and what was found |
| `steps` | each step added, changed or removed, with its id, type and name |
| `bodies` | each body's name, volume (mm³), box and whether it is closed |
| `step_errors` | a step that failed to build, in words |
| `seconds` | the time the run and the rebuilds took |

**The checks.** The program says itself what must be true after the steps are built: `part.expect.bodies(1)`, `part.expect.volume(13000, 14400)`, `part.expect.size('x', 79, 81)`, `part.expect.noFailedStep()`, `part.expect.parameter('width', 40, 80)`. One failed check keeps nothing.

**The limits.** At most 200 steps in one program, and `time_limit_s` seconds (60 unless the call says otherwise, at most 300). A type error, a run-time error, a step that fails to build, a failed check or the time limit keeps nothing. The first load of the type checker can take a while and is not counted. Each step rebuilds the part, so a long program is slow.

**A trial run.** With `preview: true` the program is built, measured and reported, then taken back. Your Redo list is kept.

## Design for your own machines

In the lab build. Fill in [My workshop](topic:settings#my-workshop) once. Then ask, for example, "design a phone stand I can make here". While something is ticked, the Ask box tells the assistant to read your list before it designs. An assistant connected another way sees the same two tools; tell it to read your workshop first. An instruction cannot make an assistant obey: ask it to run the fit check on every part.

Without opening PartCraft, start the server with `--workshop partcraft-workshop.json` (the file {{ui:Export workshop}} saves); the tools are then `part_workshop_get` and `part_workshop_fit`.

## Several parts open

In the lab build (0.16). With [several files open](topic:several-files-open), the tools work on the part in front. `parts_open` lists every open file with its tab id and marks the front one, and `app_info` gives the front tab's id as `tab`. PartCraft's own tools that change, save or export something take an optional `expect_part`: the tab id you mean. If another part is in front, the call is refused with both names and nothing changes. A connected assistant should give it whenever more than one part is open. The tools that press buttons and type in the window (`ui_run`, `ui_press`, `ui_type`) do not take it: they act on the window as it is.

## Find by rule, pick one

`faces_list` and `edges_list` take three more optional inputs, joined with `type`, `facing` and `face` (every one must hold):

- `where`: a rule, the words you would type after `faces where` or `edges where` in {{ui:Select by rule}} (up to 300 characters; see [Part scripts and the command line](topic:scripts-and-cli)). `edges_list` with `where: "round and of top"` gives the rim edges of the top face in one call. `faces_list` with `where: "beside top and round"` gives the fillet and hole faces that meet the top. A rule that is not understood is refused in the words {{ui:Select by rule}} uses.
- `feature`: a feature's id or name. Faces the feature made, or the edges round them. An unknown feature is refused by name.
- `one`: true means exactly one must match. Nothing matching is refused. Several are refused, with the count and up to 20 candidates named, so the assistant can narrow the rule: `2 faces match; give a narrower rule: F4 f2.side:l3 plane area 800 at [60,20,10]; F9 …`. When exactly one matches, the reply also has it as `face` (or `edge`), and its `ref` goes straight into `sketch_add` or a feature.

The reply carries `count` (how many matched before `limit` cut the list) whenever one of these is used. Without the 3D mesh (the command line, Node) the rule word `sharp` judges flat faces only. Nothing is selected or changed by these calls and there is no undo step.

Faces and edges are named the way the history keeps them. `faces_list` and `edges_list` give each one a handle such as `F3` or `E7` and a `ref` (the name and a point). A handle is a position in the current build and is good until the next change; the `ref` is what a fillet, chamfer, shell or sketch keeps, and it is found again after a rebuild by its name and nearest point. It survives a change of a size or a parameter. It does not survive deleting the feature or the sketch line the name comes from, or a change that removes the face.

:::note
This build uses the mesh kernel: volumes come from the triangles (a little under a true curved solid), and STEP is written faceted, with triangles instead of exact surfaces.
:::

## Point into the part

With `pick_ray` the assistant points at a place and learns what is there. It gives either a start point and a direction in millimeters, or a spot (`x`, `y`) on a picture it took with `view_screenshot`, with the same `view` and `maxSize`. The answer is the first face or edge the ray meets, in the same form `selection_get` uses, so its `ref` can go straight into an editing tool. A ray that meets nothing answers with no hit. An edge is the answer when the ray passes within `edgeTolerance` millimeters of it (with a spot on a picture, within 3 pixels unless it asks otherwise). Hidden bodies are passed through. `pick_ray` works in a part, not in an assembly.

Both `pick_ray` and `view_screenshot` take a `section`: a plane (`top`, `front`, `right` or any normal), where it is (`height`, through the middle of the model when left out) and `flip` to take away the other side. It holds for that one call. Your own view, and your own [Section view](topic:section-view), stay as they are. A ray that meets the cut face says so: the cut face is not a face of the part, so it has no `ref`. A spot on a picture of the view as you see it also respects the section you have on.

With `labels: true` the picture has the name of each shown body, or of each placed part in an assembly, written on it with a line to a spot on it. A dashed line means that body is behind another one from this side. The answer lists each name with its position in the picture, and the hidden bodies or parts. Without Exact Solids a part's separate pieces are named Body 1 of 2, Body 2 of 2 and so on.

For example, for a block with a pocket cut into its top, `pick_ray` with a point above the pocket and the direction `[0, -1, 0]` returns the floor of the pocket, and `sketch_add` can put the next sketch on that face.

## Let it check its own work

`view_screenshot`, `pick_ray`, `measure`, `assembly_describe`, `assembly_clashes`, `assembly_clearance` and `assembly_near` only read: they change nothing, leave no undo step, and your view and selection stay as they are. For example, you ask for a block 40 mm wide. After building it the assistant:

1. Calls `faces_list` with `facing: [1, 0, 0]` and again with `facing: [-1, 0, 0]` to get the two side faces, say `F2` and `F4`.
2. Calls `measure` with `a: "F2"` and `b: "F4"`. The answer says `distance: 40`, `planeGap: 40` and `angle: 180`. The angle between two flat faces is taken between the directions they face, so opposite sides read 180 and faces at a corner read 90.
3. Calls `view_screenshot` with `view: "top"` to see that the outline is what you asked for.

A distance to a curved face or edge is measured on the triangles it is drawn with, and the answer says it is approximate. A point is given by its three numbers, such as an end of an edge from `edges_list`. In an assembly, `assembly_clashes` checks the parts where they stand now; to check them through a movement, it can run a motion study with `assembly_motion_study` (in the lab, 0.15), or you can [sweep the joint](topic:check-assembly) yourself.

To keep what it said, the assistant records it as a check. Continuing the example, it calls `check_add` with `text: "the block is 40 mm wide"`, `kind: "distance"`, `a: "F2"`, `b: "F4"`, `value: 40` and `tol: 0.1`. It is measured at once and the answer says `Holds: found 40 mm.` The check stays in the part. If you later change the width to 42, the [Checks card](topic:checks-on-the-part) shows it as **Out of date**; `checks_verify` measures it again and it becomes **Broken**, with "Found 42 mm, the limit is 40 ± 0.1 mm." A check that does not hold is always stored and reported as broken, never as fine, and a face that is no longer there makes it broken too.

Limits:

- `measure` works in a part; in an assembly use `assembly_measure`, which measures between things of two parts where they stand. For example `a: { part: "Base", thing: "f2" }`, `b: { part: "Lid", thing: "f4" }` answers with the distance (10 for two facing faces 10 mm apart) and the closest points; with no `thing` on either side it gives the least distance between the two parts.
- The picture is of the 3D view, not of a drawing sheet. While you edit a sketch it is taken as shown and cannot be turned to a side. It can cut that one picture by a section plane ([Point into the part](topic:use-with-ai-assistants#point-into-the-part)).
- `assembly_clashes` lists parts that overlap or touch; `assembly_clearance` lists parts that come closer than a gap without touching.
- Assemblies of more than a few hundred parts have not been tried with these tools.

## Speak the question

Press **Speak** beside the Ask button and say your question, for example "make the hole ten millimetres". The words appear in the box at the caret. Read them, fix a word if you need to, then press Ask: nothing is sent while you speak. Press Speak again, press {{key:Esc}}, close the box or press Ask to stop listening. While it listens the box says "Listening…".

Where your browser can turn speech into text on your computer, no sound leaves it. If it can only use its maker's online service, the box asks once before it starts ("Allow?"); the answer is kept, and the tick box beside Speak changes it. If the browser has no speech recognition, there is no Speak button. If the microphone is not allowed or none is found, one line under the box says so.

## What the Ask box sends with your question

When something is selected, a line under the Ask box says what goes with the question, for example "With your question: 2 edges". Your assistant is told which things you mean, so you can write "make these 3 mm" without naming them. In the 3D view, {{key:Ctrl}}+click (⌘+click on a Mac) adds faces, edges and points together, so one question can carry a face and an edge.

- **A face**: the feature it belongs to, its name, whether it is flat, a cylinder, a cone, a sphere or something else, its area, its normal or axis, and its radius.
- **An edge**: whether it is straight, a circle, an arc or another curve, its length, radius and end points.
- **A point**: its X, Y and Z.
- **A feature or a body**: which one it is (a body also its volume, where PartCraft has it).

Lengths are in millimeters. With the mesh kernel, the area of a curved face and the length of a free curve are measured on the triangles. At most 20 things are sent; the line says so when more are selected. The selection is sent as it is when you press Send, so what you select afterwards does not change a question already asked; to keep it for the next ones, pin it (below). Nothing is selected in this way in an assembly. Names in the list come from your file and are sent as data, not as instructions.

**Cards.** A tool, above all one from an add-on, can answer with a card: a title, rows of values, a small table and a picture. In the Ask box the card shows under that step, names the add-on (or the app) it came from, and says when it was cut to fit. It is text and a picture only, with nothing to click. Your own model reads the rest of the answer, not the card. A card's picture is kept only while the page is open.

## Pin what you mean

What you select is sent as it is at the moment you ask, and it is gone at the next click. To keep the assistant on the same faces and edges while you go on selecting other things, select them and press {{ui:Pin}} under the Ask box (or {{ui:Pin for the assistant}} in the {{ui:Edit}} menu). The pinned faces and edges are outlined in magenta in the 3D view and a chip beside the line says how many. {{ui:Add to pinned}} adds the current selection to the set instead of replacing it. {{ui:Unpin}} drops it. The Ask box sends the pinned set apart from what is selected now.

A pin is kept by name and place, so it is found again after a rebuild; if its face or edge is gone it stays in the list as lost and the assistant is told. The pinned set is saved with the part file (older versions of PartCraft ignore it) and Pin and Unpin are undo steps. At most 20 things are pinned. The three commands can also be put on a ring of the marking menu (Settings), so a right click can pin. Corners can be pinned too; they are listed but not outlined. In a drawing or an assembly there is nothing to pin.

## Send a measurement

Measure two things, then press {{ui:Send to the assistant}} on the Measure card. The values and what they were taken between go with your next questions until you send another or open another file. The assistant can also read them with `measure_last`.

## Keep a picture of the view on a note

When you write a note with {{ui:Note}}, tick {{ui:Keep a picture of the view}} in the little box. A small picture of the 3D view as it stood is saved with the note and shown under it in the {{ui:Notes panel}}. The assistant can ask for it with `note_picture`. It is a small JPEG (about 480 pixels wide), so it adds a few tens of kilobytes to the file. You can draw on it to point at a place: see [Draw on the picture](topic:notes-on-the-part#draw-on-the-picture). When you have, `note_picture` returns the picture with your marks drawn in and says it is marked, and `notes_list` shows the note as marked.

## An assistant shows you a spot

Ask your assistant where something is, for example "show me the face that is too thin", and it can point at it in your own view (in the lab, 0.16). It uses `spot_show`:

- The view turns, as little as it can, until the spot can be seen. An arrow and the assistant's words are drawn on it, and the face or edge is lit. It can number up to five more spots.
- When the spot is inside, the part is cut open with {{ui:Section view}}. The card shows the plane, so you can move it.
- A bar says **An assistant is showing** with **Back to my view**. That button, {{key:Esc}}, opening a sketch or changing tabs puts your view, and your own section if you had one, back as they were. You can turn the view while the spot is shown: the arrow stays on it.
- The part, your selection and the undo list are not changed. Nothing is shown while a sketch or a drawing sheet is open.

It needs only the permission to read. To stop an assistant from turning your view, clear **Let an assistant turn my view to show me a spot** in {{ui:Settings}} › {{ui:PartCraft}} › {{ui:Assistants}}. It works on a part and on an assembly.

## A rough sketch before the assistant builds

Before it builds a new part or makes a large change, an assistant can show you roughly what it means to do, so you can redirect it early (in the lab, 0.16). The sketch is see-through, drawn over your view in magenta: boxes, rounds, drawn outlines and lines, material to be taken away in red, and size lines with their words.

A bar over the view says **An assistant's rough sketch** with its title:

- **Looks right** keeps the sketch on screen, fainter, so you can compare while the assistant builds.
- **Change it** opens one line: write what should change (up to 500 characters) and press **Send**. Until the assistant has read your words, it cannot change your part.
- **Remove** takes the sketch away. The assistant's next change is made, and it is told that you removed the sketch.

The sketch is not part of your part. A click goes through it, and it is not in the history, the saved file, any export, the mass or a drawing. A new sketch replaces the one before, and it goes away when you switch tabs or open another file. The assistant cannot show one while a sketch or a drawing sheet is open. It works on a part and on an assembly.

The assistant uses `rough_sketch_show`, `rough_sketch_answer` and `rough_sketch_clear`, and needs only the permission to read.

## Let it only suggest (in the lab)

To check an assistant's changes before they are made, open the {{ui:Suggestions}} panel (search commands for "Suggestions" if its button is not in the top bar) and, under **In this file**, choose **Assistants may only suggest here**. The file needs to have been saved. Its changes then wait in the panel until you accept or reject them.

What you have not decided is kept in this browser, not in the file, and offered again when you open the file: **Bring back** lists it as waiting and **Discard** removes it. It is kept for 30 days, for up to 20 files; a file never saved keeps none.

## You stay in charge

- **Every change is one undo step**, labeled for the assistant, for example "Assistant: set l = 45". Press {{key:Mod+Z}} to take it back.
- **You know when one is connected.** A button in the app bar names the assistant while it is connected. Click it to see what it may do, or to **Disconnect** it.
- **Activity.** {{ui:Settings}} › {{ui:PartCraft}} › {{ui:Assistants}} › {{ui:Activity}} lists every call; {{ui:Save the log}} keeps a copy. In the lab (0.16), {{ui:File}} › {{ui:Restore points}} also lists what each change did, with the part before it: [Steps of the assistant](topic:restore-points#steps-of-the-assistant).
- **Folders.** It reads and writes files only in the folders you added; {{ui:Remove}} takes a folder back at once.

## Without opening PartCraft

The CadCraft file server for assistants (`npx @getcadcraft/mcp`) and the `cadcraft` command line open `.partcraft.json` parts with PartCraft's own code and mesh kernel, no window: the same reading tools (`measure` too; the picture and the assembly tools need the window), setting parameters, the note tools, CraftScript scripts, exports (OpenUSD too) and saving. `cadcraft convert bracket.partcraft.json bracket.stl` builds a part and writes it from the command line. In the lab, `cadcraft queue <folder>` watches a folder and writes each part's files by the rules kept in it: see [On another machine: the queue](topic:export-files#on-another-machine-the-queue). Manuals (`.partcraft-manual.json`) export there too: `illustrate_export`, or `cadcraft convert linkage.partcraft-manual.json linkage.pdf` (add `--instructions` for the instructions).

In the lab (0.16), a part can also be started there from nothing: `part_new` makes an empty part, or builds one from part script text (the text of the {{ui:Code}} view; see [Part scripts and the command line](topic:scripts-and-cli)). A script that names a file is refused, because nothing is read from your disk. Add features with `sketch_add` and `feature_add`, then give `part_save` a path: a new part has no file until you save it. `part_new` needs the edit permission, and `part_save` the save permission.

## On a server with no display

Studio can run on a Linux computer with no screen: `cadcraft-studio --headless --root ~/parts --allow read,edit,save,export`. Settings do not need to be opened and no folder needs picking: the apps come on by themselves. Your assistant opens PartCraft with `studio_apps_open`, makes a part from a generator (`design_make`: a bracket from a load and an arm, or a shaft), reads it (`part_describe`, `mass_properties`) and writes STEP, STL or 3MF into the `--root` folder with `part_export`. It can reach only that folder, and only what `--allow` names. The full steps, the command line and how an assistant connects are in Studio's help: **Run Studio on a server with no display** (on Studio's home window, press {{key:F1}}).

## If something doesn't work

- **"needs the edit permission":** tick **Edit** under {{ui:Assistants}}, then ask again.
- **"driven by the equation":** that number follows a parameter; ask the assistant to set the parameter instead.
- **Its change was wrong:** press {{key:Mod+Z}}.
- **A call refused for wrong arguments** (in the lab): the error also has `fields`, which names each wrong argument by its path (the first 8), what was expected and, where one can be made, a value that would pass.

## Ask from a Python notebook cell (in the lab)

With the Python scripting add-on, the **Notebook** tab of the Python panel has **Ask cells**. Press **Ask**, type a question and press the play button (or Ctrl+Enter). The question goes where your Ask box questions go and shows there with the others. The answer stays under the cell and is saved with the notebook.

1. Set up the Ask box first: your connected AI app, or your own AI key or a local model (**Settings**, **Assistants**, **Ask box**). With none set up, the cell says so and nothing is sent.
2. Tick **Send the project summary with the question** to send the summary of the open file with your words. **Insert project summary** adds the same lines as a text cell.
3. The cell shows that it is waiting. After two minutes the notebook goes on; a later answer still shows while the page is open. **Stop** ends the wait, and Python starts again with no names.

The assistant works under the same permissions as in the Ask box, so it can change the open file if you allow that. What it changes is undone separately from what your code cells change. The add-on asks for a permission to use your assistant, listed in Settings under **About this add-on**. The Notebook topic in the add-on's own help has the rest.

**Charts, graphs and a model on your computer (in the lab).** A table result in the notebook can also be shown as a line, bar, scatter or pie chart (**Show as: Table | Chart** under the table), and **Show as graph**, beside a code cell's run button, draws the cell's steps and the names passed between them. With the **Your own AI key** add-on in a browser, Ask cells can be answered by a model server on your own computer: choose **A model server on this computer** when you set it up, then **Find models**. No key is asked. The server must allow calls from a web page. The Notebook topic has the steps for charts and graphs.

## Start with what it can do, and long jobs

Before it begins, an assistant connected through Studio can ask for an overview: which apps are open and taking assistants, what you allowed in each, what each app's tools can read, change, save or export (one line on each), which of them only check, the units the app works in, the ready-made workflows that go with it, and which tools go together (for example: try a change with a preview first, then run a check). It is made from what the apps and your allowed add-ons offer right now, so it is never out of date.

The assistant also hears when that list changes. When you open an app, switch assistants on or off, change what is allowed, or allow or take back an add-on's tools, an assistant connected with Studio's connect command is told within a few seconds and asks for the new list by itself. One that connects by address and token sees the change the next time it asks.

Long jobs say how far they are and can be stopped. When an assistant gives up waiting for a long call, Studio stops waiting too and tells the app to stop. A running script, program or long build is ended at once, and an assistant that cancels one call gets only that call's own steps taken back. The progress notes reach assistants that run the command-line server; through Studio they do not yet.

## Stop in the Ask box (in the lab)

**Stop** under a question ends the step the assistant is running (a script, a program or a long build) and puts the part back as it was before the question. The steps the assistant made are undone together, and the box says how many: {{ui:Redo}} once brings them back, {{ui:Undo}} takes them away again. In an assembly the assembly goes back the same way, and so does a manual's animation.

Nothing is undone, and the box says why, when you changed the part yourself while the assistant was working, when another file tab is in front, or when the undo history from before the question is no longer there. A file that was saved or exported during the question stays as it is, and so does a restore point added during it; the box says that it was not changed back. A question that ends by itself leaves each step in the history as usual.

## For programmers: the address, the token and the messages

A program of your own can connect to PartCraft through **CadCraft Studio** on the same computer, with plain HTTP. No window of PartCraft is needed beyond having it open in Studio with assistants turned on.

- **The address and the token.** Open Studio's home window and go to **Connect your AI**: it shows the address (it looks like `http://127.0.0.1:47615/mcp`, only your own computer can reach it) and the token, with a Copy button. **New token** makes a new one and disconnects every program. Send the token in every request as `Authorization: Bearer <token>`; never put it in the address.
- **Asking: POST.** Send JSON-RPC messages (the Model Context Protocol) to the address with POST. First `initialize`: the answer carries the `Mcp-Session-Id` header; send it with every later request. Then `tools/list` and `tools/call` as an assistant would.
- **Listening: GET.** A GET to the same address with `Accept: text/event-stream` and your `Mcp-Session-Id` opens a stream that stays open. Studio sends a comment line every 15 seconds so you can tell it is alive. The stream ends when you send DELETE for the session, when you press **New token** or when Studio stops. Opening a second stream for the same session closes the first. Without a session the answer is 405.
- **The messages.** Each change is one event whose `data:` line is a JSON-RPC notification, method `notifications/cadcraft/changed`, with these `params`:

| Field | What it is |
|---|---|
| `seq` | A number that only goes up. Keep the last one you saw. |
| `app`, `file` | The app (`partcraft`) and the file it shows. |
| `kind` | `added`, `changed`, `deleted`, `drag`, `selection`, `opened`, `saved`, `closed`, `undo` or `redo`. |
| `ids` | The ids of what changed, when the app can say (up to 50). |
| `step` | The name of the undo step, when there is one. |
| `final` | `true` on the last `drag` notice of a drag. While a drag goes on there is at most one notice every 250 ms. |
| `at` | When it happened (date and time, UTC). |

- **What you do by hand.** Clicking or picking something sends a `selection` notice with its ids. Dragging something so that the file changes sends a `drag` notice with `final: true` when you let go. Moving or turning the view, or a box selection, sends no `drag`.
- **Choosing what you get.** Call the tool `changes_watch` with `kinds` and/or `apps` to hear only those; call it with nothing to hear everything again.
- **After a break.** Call `changes_since` with the last `seq` you saw. It returns the notices of the last five minutes after that number, with `missed: true` when older ones were already dropped: then read the file again with the app's read tools.

Python (no packages to install):

```python
import json, urllib.request
URL, TOKEN = "http://127.0.0.1:47615/mcp", "paste-the-token-here"
def call(body, sid=None, accept="application/json"):
    h = {"Authorization": "Bearer " + TOKEN, "Content-Type": "application/json", "Accept": accept}
    if sid: h["Mcp-Session-Id"] = sid
    return urllib.request.urlopen(urllib.request.Request(URL, json.dumps(body).encode(), h))
hello = {"protocolVersion": "2025-11-25", "capabilities": {}, "clientInfo": {"name": "my-script", "version": "1"}}
sid = call({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": hello}).headers["Mcp-Session-Id"]
call({"jsonrpc": "2.0", "method": "notifications/initialized"}, sid)
req = urllib.request.Request(URL, headers={"Authorization": "Bearer " + TOKEN,
                                           "Mcp-Session-Id": sid, "Accept": "text/event-stream"})
for line in urllib.request.urlopen(req):              # stays open: one line per piece of the stream
    if line.startswith(b"data:"):
        p = json.loads(line[5:])["params"]
        print(p["seq"], p["app"], p["kind"], p.get("ids"))
```

JavaScript (Node 18 or later):

```js
const URL = "http://127.0.0.1:47615/mcp", TOKEN = "paste-the-token-here";
const head = { Authorization: "Bearer " + TOKEN, "Content-Type": "application/json", Accept: "application/json" };
const post = (body, sid) => fetch(URL, { method: "POST", headers: sid ? { ...head, "Mcp-Session-Id": sid } : head, body: JSON.stringify(body) });
const hello = { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "my-script", version: "1" } };
const sid = (await post({ jsonrpc: "2.0", id: 1, method: "initialize", params: hello })).headers.get("mcp-session-id");
await post({ jsonrpc: "2.0", method: "notifications/initialized" }, sid);
const stream = await fetch(URL, { headers: { Authorization: "Bearer " + TOKEN, "Mcp-Session-Id": sid, Accept: "text/event-stream" } });
const text = new TextDecoder();
for await (const piece of stream.body) {               // stays open: pieces arrive as things change
  for (const line of text.decode(piece).split("\n")) {
    if (line.startsWith("data:")) { const p = JSON.parse(line.slice(5)).params; console.log(p.seq, p.app, p.kind, p.ids); }
  }
}
```

Change notices come from PartCraft's tools (an assistant's edit) and from the undo steps you make by hand. The stream needs Studio 0.14 or later.

## For programmers: pictures of the window and pressing controls (in the lab)

An assistant or a script can also work PartCraft's own window, as you would with a mouse and keyboard. This has its own switch in Settings, under Assistants: **Press buttons and take pictures of the window**. It is off until you tick it, and it is as strong as sitting at the keyboard: a pressed button or a typed command can edit, save and export, whatever the other boxes say. While it is off, each of these calls is refused and the answer says how to switch it on. No call can reach the Assistants switches themselves.

The calls go the same way as every other tool (`tools/call`, or `tools.call` on the control channel):

| Tool | What it does |
|---|---|
| `ui_list` | The app's commands and the controls on screen, each with an id, its kind, its label and its state. `filter` narrows the list. |
| `ui_run` | Starts a command by name: `{"command": "line"}`. |
| `ui_type` | Answers what the running command asks, for example `{"text": "0,0"}`. With an `id` it fills that box. Enter is pressed unless `enter` is `false`. |
| `ui_press` | Clicks a control: `{"id": "..."}` with an id from `ui_list`. |
| `ui_screenshot` | A PNG of the whole window (`"window"`), the drawing or model view (`"view"`), or one panel or control by its id. The browser does not ask to share the screen. |

The picture is drawn from the page itself, so a few things can differ from what is on your screen: pictures from other web sites and some decorations may be missing.

Each of these calls is listed in {{ui:Activity}} with the others. A project rule that narrows what assistants may do also takes this permission away. In the lab: the switch reaches PartCraft in CadCraft Studio with a later Studio build, and Studio run with no display cannot be started with this permission.

Sketch line: run `line` (a sketch opens on the top plane if none is open), then type `0,0` and `40,25`.

## Several calls at once (in the lab)

An assistant can send up to 50 independent tool calls in one request with the `batch` tool. Each call is checked and answered on its own, as if it came alone: the same permissions, the same question before a save or an export, its own line in the activity log and its own undo step. The calls run in order, and none can use another's answer. A call that fails does not stop the others (unless the assistant asks the batch to stop at the first error), and nothing is taken back. One answer carries at most 12 pictures and about 4 MB, or about 60 KB through the connector for assistants outside the browser, which also starts no new call after 45 seconds. The calls whose results do not fit still run, and the assistant is told to ask for those alone.

## See also

- [Recipes for AI assistants](common:assistants-recipes): worked examples, each with the tools it calls.

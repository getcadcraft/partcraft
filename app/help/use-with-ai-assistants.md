---
title: Use PartCraft with an AI assistant
summary: Let your own AI assistant or script work with the open part: read its features, parameters and mass, change a parameter and rebuild, run a script, export and save. Off until you turn it on.
section: tasks
order: 60
keywords: ai, assistant, agent, mcp, model context protocol, script, automation, parameters, mass properties, stl, step, 3mf, permissions, disconnect, activity, folders
---

## What you will learn

How to let an AI assistant (or a script you wrote) look at the part you have open, change its parameters, run a script and export it, and how you decide what it may touch.

PartCraft has **no AI of its own** and sends nothing anywhere. You bring the assistant: any program that speaks the Model Context Protocol (MCP). PartCraft only gives it tools, and you choose which.

## Turn it on

1. Open {{ui:Settings}} (the gear in the app bar, or {{key:Mod+,}}) and go to the {{ui:PartCraft}} tab.
2. Under {{ui:Assistants}}, tick **Let AI assistants and scripts use PartCraft**. It is off until you do.
3. Choose what it may do. **Read** is ticked to start with; tick the others only when you need them.
4. To let it export and save into a folder, choose {{ui:Add a folder…}} under **Folders it may use** and pick the folder in Studio's dialog.

Assistants connect through **CadCraft Studio** on your computer: Studio shows the address and the token to paste into the assistant. A browser tab can't open a connection for an assistant.

## What an assistant can ask for

| Tool | Permission | What it does |
|---|---|---|
| `part_describe`, `features_list` | Read | The features in order with what built and what failed, the material, the solid's volume and size |
| `params_list` | Read | The parameters and every number an equation can drive, with their values |
| `mass_properties` | Read | Volume, area, center of mass, the inertia about it; the mass when the part has a material |
| `param_set` | Edit | Sets a parameter or a feature's number and rebuilds. One step you can undo |
| `feature_get`, `feature_kinds`, `sketches_list`, `sketch_get`, `configs_list`, `bodies_list`, `faces_list`, `edges_list`, `part_rebuild` | Read | One feature in full, the kinds of feature, the sketches and one sketch's geometry, dimensions and relations, the configurations, the separate bodies with volume and bounding box, the faces and edges you can pick (with a handle for each), and a rebuild that reports every feature's state. `features_list` can also return each feature's inputs |
| `sketch_add`, `sketch_edit`, `feature_add`, `feature_edit` | Edit | Add a sketch (lines, rectangles, circles, arcs, dimensions and relations), add a feature of any kind the history holds with the inputs its panel takes, change a sketch or a feature's inputs. A change that leaves a feature failing is undone and the reason returned, unless `allow_failure` is true. One undo step each |
| `feature_rename`, `feature_suppress`, `feature_move`, `feature_delete`, `history_rollback` | Edit | Rename, turn off or on, reorder (refused with the reason when something would come before what it needs), delete (refused while other features need it, unless `cascade` is true) and move the rollback bar. One undo step each |
| `param_add`, `param_rename`, `param_delete`, `param_link`, `config_save`, `config_switch`, `config_delete` | Edit | Add, rename and delete parameters (a parameter in use is not deleted), drive a number with an equation, and add, switch and delete configurations. One undo step each |
| `script_run` | Edit | Runs a CraftScript, Lua or Python script the way the {{ui:Script}} workspace does: sealed, no files and no network. The part does not change |
| `part_export` | Export | STL, 3MF, STEP or OpenUSD (.usdz, .usda, .usdc), as {{ui:File}} › {{ui:Export}} writes them |
| `link_push` | Edit | Updates a model linked from another program (see [Keep a .3dm model live](topic:live-3dm-link)) |
| `link_status` | Read | Says whether a linked model is still here and when it last updated |
| `part_save` | Save | PartCraft's own {{ui:Save}} |
| `illustrate_export` | Export | A manual from the {{ui:Illustrate}} workspace as PDF or SVG line art of its views, as the interactive 3D file, or its instructions as PDF or a web page, as the workspace's {{ui:Export}} and {{ui:Instructions}} menus write them ([Manuals](topic:illustrate)) |

Faces and edges are named the way the history keeps them. `faces_list` and `edges_list` give each one a handle such as `F3` or `E7` and a `ref` (the name and a point). A handle is a position in the current build and is good until the next change; the `ref` is what a fillet, chamfer, shell or sketch keeps, and it is found again after a rebuild by its name and nearest point. It survives a change of a size or a parameter. It does not survive deleting the feature or the sketch line the name comes from, or a change that removes the face.

:::note
This build uses the mesh kernel: volumes come from the triangles (a little under a true curved solid), and STEP is written faceted, with triangles instead of exact surfaces.
:::

## You stay in charge

- **Every change is one undo step**, labeled for the assistant, for example "Assistant: set l = 45". Press {{key:Mod+Z}} to take it back.
- **You know when one is connected.** A button in the app bar names the assistant while it is connected. Click it to see what it may do, or to **Disconnect** it.
- **Activity.** {{ui:Settings}} › {{ui:PartCraft}} › {{ui:Assistants}} › {{ui:Activity}} lists every call; {{ui:Save the log}} keeps a copy.
- **Folders.** It reads and writes files only in the folders you added; {{ui:Remove}} takes a folder back at once.

## Without opening PartCraft

The CadCraft file server for assistants (`npx @getcadcraft/mcp`) and the `cadcraft` command line open `.partcraft.json` parts with PartCraft's own code and mesh kernel, no window: the same reading tools, setting parameters, CraftScript scripts, exports (OpenUSD too) and saving. `cadcraft convert bracket.partcraft.json bracket.stl` builds a part and writes it from the command line. Manuals (`.partcraft-manual.json`) export there too: `illustrate_export`, or `cadcraft convert linkage.partcraft-manual.json linkage.pdf` (add `--instructions` for the instructions).

## On a server with no display

Studio can run on a Linux computer with no screen: `cadcraft-studio --headless --root ~/parts --allow read,edit,save,export`. Settings do not need to be opened and no folder needs picking: the apps come on by themselves. Your assistant opens PartCraft with `studio_apps_open`, makes a part from a generator (`design_make`: a bracket from a load and an arm, or a shaft), reads it (`part_describe`, `mass_properties`) and writes STEP, STL or 3MF into the `--root` folder with `part_export`. It can reach only that folder, and only what `--allow` names. The full steps, the command line and how an assistant connects are in Studio's help: **Run Studio on a server with no display** (on Studio's home window, press {{key:F1}}).

## If something doesn't work

- **"needs the edit permission":** tick **Edit** under {{ui:Assistants}}, then ask again.
- **"driven by the equation":** that number follows a parameter; ask the assistant to set the parameter instead.
- **Its change was wrong:** press {{key:Mod+Z}}.

## Start with what it can do, and long jobs

Before it begins, an assistant connected through Studio can ask for an overview: which apps are open and taking assistants, what you allowed in each, what each app's tools can read, change, save or export (one line on each), which of them only check, the units the app works in, the ready-made workflows that go with it, and which tools go together (for example: try a change with a preview first, then run a check). It is made from what the apps and your allowed add-ons offer right now, so it is never out of date.

The assistant also hears when that list changes. When you open an app, switch assistants on or off, change what is allowed, or allow or take back an add-on's tools, an assistant connected with Studio's connect command is told within a few seconds and asks for the new list by itself. One that connects by address and token sees the change the next time it asks.

Long jobs say how far they are and can be stopped. When an assistant gives up waiting for a long call, Studio stops waiting too and tells the app to stop. A change that is already being made is finished, never left half done, so it is still one step you can undo. The progress notes reach assistants that run the command-line server; through Studio they do not yet.

## See also

- [Recipes for AI assistants](common:assistants-recipes): worked examples, each with the tools it calls.

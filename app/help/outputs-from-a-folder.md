---
title: Write STEP and drawing PDFs from a folder of parts
summary: Keep export rules in a part, mark its drawing Released, and let the cadcraft queue command on your own computer write the STEP and the PDF.
section: tasks
order: 135
keywords: queue, cadcraft queue, watch a folder, release a part, write on release, export on every save, unattended export, export server, another machine, STEP, drawing PDF
---

This is in the lab. You set up the bundled shelf bracket so that its STEP file and drawing PDF are written when its drawing is marked **Released**, by a command that runs with no PartCraft window. It takes a drawing, one set of rules and two runs of the command. You need the [`cadcraft` command line](topic:use-with-ai-assistants#without-opening-partcraft) on the computer that writes the files, and a folder there, here called `outputs`.

## Make the part and its drawing

1. On the start card, choose {{ui:Try a sample file}}. A shelf bracket opens.
2. Choose {{ui:Drawing}} in the toolbar (in the PRO-cad1 Ribbon layout, {{ui:Drawing sheet}} on the {{ui:Drawing}} tab). The drawing sheet appears with its views and title block. See [Make a drawing](topic:drawing-pdf).

## Keep the rules in the part

1. Open {{ui:Export on every save…}}. In the PRO-cad1 Ribbon layout it is on the {{ui:View}} tab, in the {{ui:Export}} group; otherwise it is in the Export menu.
2. Tick {{ui:Also write on every save}}, {{ui:STEP}} and {{ui:Drawing PDF}}. Leave the other formats unticked.
3. Under {{ui:When}}, choose {{ui:When the status becomes Released}}.
4. Choose {{ui:Keep}}, then save the part with {{key:Mod+S}}.

The rules are now part of the file, so they travel with it.

## Run the queue before release

1. Copy the saved `.partcraft.json` file into the `outputs` folder.
2. Run `cadcraft queue outputs --once`.

The command reports that nothing is due, because the part is not released:

```
sample-bracket.partcraft.json: nothing due, not released
```

## Mark the drawing Released

1. In the drawing's panel, below the title block fields, set {{ui:Status}} to {{ui:Released}}.
2. PartCraft writes its own copies of the two files at once. If the browser asks for a folder, choose where those copies go.
3. Save the part again, and copy the saved file over the one in `outputs`.

## Run the queue again

1. Run `cadcraft queue outputs --once`.

It names what it wrote, and both files are beside the part:

```
sample-bracket.partcraft.json: wrote Shelf bracket 20 lb at 6 in.step, Shelf bracket 20 lb at 6 in.pdf (1.0 s)
```

The file names and the time depend on your part and computer. The PDF is the drawing sheet, with **Released** in its title block.

To keep watching the folder, leave out `--once`: `cadcraft queue outputs` looks every 5 seconds, and Ctrl+C stops it.

## Good to know

- The queue compares a file with what it saw before. A file it meets for the first time is not a change of status, so under a status rule nothing is written until a later version of that file arrives with the new status.
- The queue's record is in `outputs/.cadcraft-queue`. A second queue on the same folder refuses to start.
- {{ui:Export on every save…}} also changes what **Save** does in that part: it writes the ticked files when the rule says so. To stop, open it, untick {{ui:Also write on every save}} and choose {{ui:Keep}}.
- Other options, assemblies and the differences from PartCraft's own export are in [On another machine: the queue](topic:export-files#on-another-machine-the-queue).

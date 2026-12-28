---
title: Conversation kept with the part
summary: Keep what you asked an AI assistant, what it answered and the steps it made in the part or assembly file, switched on for one file at a time, with a panel to read, search, save as text, delete and clear.
section: tasks
order: 127
keywords: conversation, chat, assistant, AI, history, turns, asked, answered, record, private, delete, clear, save as text, copy without, assembly, sub-assembly, search all parts, why was it made
---

In the lab, 0.16. A part file or an assembly file can keep the **conversation** you had with a connected assistant about it: what you asked, what it answered, and the steps it made. It is off until you switch it on, and it is switched on for one part or assembly at a time.

## Switch it on

Open {{ui:Settings}} › {{ui:Assistants}} and tick {{ui:Keep the conversation with this part}} (with an assembly open: {{ui:Keep the conversation with this assembly}}), under the activity list. The assistant needs the Edit permission to hand a turn in. See [Use PartCraft with AI assistants](topic:use-with-ai-assistants).

## What is kept, and what is not

- PartCraft contains no assistant and does not read your chat anywhere. Only what an assistant hands in through the `conversation_keep` tool is kept, so an assistant that does not call it leaves no words.
- The request and the answer are kept up to 8,000 characters each, with up to 50 steps a turn and up to 2,000 turns. Past that the oldest turns are dropped, and the panel says how many.
- The text is saved **in the part or assembly file** and travels with it. Anyone who has the file can read it. What you type to an assistant can be private: check the panel before you send a file on.
- It is not part of the activity list, and Undo does not touch it.

Steps an assistant made without handing in a turn become a turn of their own, with no words, after ten minutes, or at once when you save.

The panel does not open in a drawing.

## Read it

{{ui:View}} › {{ui:Conversation panel}} shows the turns in order, with who and when, and the steps under each. The search box keeps the turns that hold every word you type.

{{ui:Show the part before this}} on a step of a part shows the part as it was before that step, as the pale ghost; {{ui:Leave}} closes it and the part stays as it is. The button is there while PartCraft still has that state: for steps made since the file was opened, or when a [restore point](topic:restore-points) holds exactly that state.

## In an assembly

An assembly keeps a conversation of its own, in the assembly file. Tick it with the assembly open. The steps an assistant makes on the assembly (inserting, moving, joining, grouping and so on) are put under its turns, up to 50 a turn. Undo and redo of the assembly leave the conversation as it is. An assembly step has no earlier state to show.

With an assembly open, {{ui:View}} › {{ui:Conversation panel}} shows the assembly's own turns on top, written to as a part's are. Below them, read only, are the conversations of its sub-assemblies and of its placed parts, one group each, with where each sits and how many times it is placed. One search box covers all of them. The newest 100 turns of the parts that match are shown. To delete or clear the turns of a sub-assembly or a part, open its own file or part. A part that is not loaded is not read; it is only counted.

**Sub-assemblies.** A sub-assembly inserted from a file brings that file's conversation with it, read only, nested sub-assemblies theirs too. {{ui:Update from the file}} brings the newer conversation. Saving the sub-assembly as a file of its own puts its conversation in that file. A copy of the sub-assembly carries the same turns, which are listed once. Dissolving a sub-assembly drops the conversation it carries from this assembly, after asking; the file it came from keeps it.

A connected assistant with the Read permission can search with the `conversation_find` tool: the assembly's own turns come first, then each sub-assembly's, then the parts'. It takes words to find, part of a part's name (parts only), `where: "assembly"` (the assembly and its sub-assemblies only) and how many turns to return (20 unless it asks otherwise, at most 100). In a part on its own the tool searches that part.

## Delete, save, pass on

| Button | What it does |
|---|---|
| **Delete** | Removes one turn. The model does not change |
| **Clear the conversation** | Removes all turns, after asking. Undo does not bring them back |
| **Save as text** | Downloads the turns in order as a plain text file |
| **Save a copy without the conversation** | Saves a copy of the part file that does not hold the conversation. In an assembly the copy holds none at all: not the assembly's, not its sub-assemblies' and not its parts' |

Unticking the box stops keeping new turns. The turns already kept stay until you delete them. Going back to a [restore point](topic:restore-points) leaves the conversation as it is; reverting to the saved file brings back the conversation that file holds.

An older PartCraft opens the file as usual, ignores the conversation and leaves it out the next time it saves.

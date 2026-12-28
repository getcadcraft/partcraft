---
title: Order the parts from one supplier
summary: Load your supplier's list of order numbers into the bill of materials and make the order for as many assemblies as you are building, as a CSV file or a printed page.
section: tasks
order: 116
keywords: order number, order list, supplier part number, supplier csv, reorder, purchasing, what to order, buy parts, screws, standard parts, batch, print order
---

Your supplier sells each part under an order number of its own. This walkthrough puts those numbers into the bill of materials from a CSV file and then makes the order for five assemblies. It is in the lab build. The rules and limits are in [Parts list, exploded views and moving parts](topic:assembly-bom-explode#supplier-order-numbers).

## Set up the example

1. Make a flat plate, name the part **Base** and choose {{ui:Assembly}}.
2. With {{ui:Place}} and {{ui:Standard part…}}, put in two ISO 4017 M8 × 30 hex screws and four ISO 4017 M6 × 25 ones.
3. With nothing selected, look at the bill of materials in the right panel. Type **Acme** in the {{ui:Supplier}} cell of all three rows.
4. Save these three lines in a text file named `acme.csv`:

```
Order number;Supplier;Standard size
00017;Acme;ISO 4017 M8x30
00018;Acme;ISO 4017 M6x25
```

## Load the numbers

**Step 1.** Choose {{ui:Load CSV…}} under the list and pick `acme.csv`. The columns are recognized from their names; check them and the preview. The window says two rows will be filled and one has no match: the plate is not in the supplier's list. Choose {{ui:Apply}}.

**Step 2.** The {{ui:Order number}} column now holds 00017 and 00018, with their zeros. The column is at the right of the list: scroll the list sideways in a narrow panel. {{key:Mod+Z}} once takes back the whole load.

## Make the order

**Step 3.** Choose {{ui:Order list…}}, pick **Acme** and type 5 for the number of assemblies. You need 10 of 00017 and 20 of 00018. The five plates are listed apart under {{ui:No order number}}, so they are not forgotten.

**Step 4.** {{ui:Download CSV}} saves the list as a file. {{ui:Print page}} prints the list alone, with the assembly's name, the supplier, the date and the number of assemblies. Nothing is sent to the supplier and there are no prices.

## Where next

- In your next assembly, {{ui:Fill from my supplier tables}} fills the numbers without the file. The tables are kept in this browser.
- To move the tables to another computer, use {{ui:Export tables}} and {{ui:Import tables…}} in the {{ui:Load CSV…}} window.

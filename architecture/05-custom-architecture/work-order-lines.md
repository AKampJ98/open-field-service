# Work order lines

**Accepted (D49) · project owner · 10 December 2026 · built 10 December 2026. Lines by asset (D55) accepted and built 29 December 2026.** A code component, *Work Order Lines* (`ofs_OpenFieldService.WorkOrderLines`, in `src/controls/WorkOrderLines`), shows a work order's service tasks, products and services as lists the technician works in without opening each record. It replaces the subgrids on the booking's *Tasks, Products and Services* tab (both apps) and on the Technician work order form. The office's main work order form keeps the standard subgrids, where dispatchers need columns and bulk editing.

## How Field Service does it

Field Service's mobile app has three controls on the work order's subgrids: Product View, Service View and Service Task View. A row's checkbox marks a task Complete or a line Used, Complete all / Use all can be switched on, tapping a row opens it in a dialog, a multi-add panel adds several lines, the product control can scan a barcode, and up to two columns can be edited inline. Form scripts and business rules don't run in them. [Mobile work order subgrids](https://learn.microsoft.com/en-us/dynamics365/guidance/resources/field-service-mobile-subgrid)

Open Field Service keeps the idea, in one component with its own look, and leaves out Complete all / Use all (project owner, 10 December 2026).

## What it does

| | Service tasks | Products | Services |
| --- | --- | --- | --- |
| Tick | % Complete 100, untick back to 0 | Line Status Used, untick back to Estimated | The same as products. A service set to Used with no Duration gets its Estimate Duration, the column's default |
| Task with an inspection | A checklist icon by the name. The tick is dashed and can't be set by hand: tapping it opens the task, and completing the checklist ticks it (BL17.7) | — | — |
| On the row | Estimated duration | − / + and the quantity, which can also be typed, within the product's Decimals Supported (BL08.4); the unit; the warehouse, as "from Van 1" (D50); the total | − / + for the duration in half hours, which can also be typed as hours (4, 4,5), hours and minutes (4:30) or minutes (45 min): the Estimate Duration while the line is Estimated, the actual Duration once it is Used, with "est." and the estimate beside the Used tag; the total |
| Editable column | One column chosen on the form, edited on every row. The project's forms use Description: one line, growing only as the text needs more | The same, when set | The same, when set |
| + Add | Active service task types. A new task gets the type's name, estimated duration, description and inspection template (BL17.4); the plugin adds the version (BL17.5) | Active Inventory and Non-Inventory products (BL08.1). A new line is Used, Quantity 1, with the product's default unit (BL08.3) and List Price (BL08.9); from a booking, the plugin gives it the booked resource's default warehouse (BL08.14) | Active Service products (BL08.2), Used, with unit and price |
| Scan | — | Phones and tablets: finds the active product with that Product ID and adds it as above (BL08.12) | — |

- **Opening a record:** tapping a row opens it in a dialog (`Xrm.Navigation.navigateTo`, target 2), so the technician stays on the booking. The list reloads when the dialog closes.
- **The header** shows "2 of 4 done" or "1 of 3 used", and for tasks a progress bar.
- **The booking:** a line added on a booking's form gets that booking (BL08.6). The component sits in the booking's work order form component, so it reads the booking from the page's main form; where that isn't a booking, such as the Technician work order form, the line gets the work order only.
- **Order:** Line Order, then created on.
- **Read-only** when the form is: no ticks, inputs or Add.

## By asset, when the work order has several incidents (D55)

Four heat pumps with the same incident type gave four identical *Fault finding* rows, and nothing said which pump a row belonged to. The lines already know it: a line copied from an incident type has its incident and asset (BL03.5). With **Lines** set to All, a work order with more than one incident therefore shows cards (BL08.15); with one, the three lists show below each other as before.

- **Above the cards:** "4 assets", "1 of 4 resolved" and a bar. An asset with two incidents counts once both are resolved. When an incident has no asset, the line counts incidents instead.
- **A card, folded:** the asset's name and tag, its location and parent asset, "1 of 3 tasks done" with a bar, and a green tick when it is resolved. An incident without an asset has a card named after its incident type.
- **A card, open:** for each incident its type, its description, the three lists with their own Add and Scan, and **Mark as resolved**. The add panel says where the lines go. Lines on the asset without an incident come last, as *Other lines*.
- **One card is open at a time.** Opening another folds the first and keeps the tapped card in its place on the screen. The card that was open stays open when the lists are read again, for example after a row's dialog.
- **The Incidents tab** of the Technician work order form (Asset List, D54) and the cards tell each other about changes, so both show the same without a refresh. After assets are added there, the cards read the lines once more after eight seconds, when the background copy has made them.
- **Resolved** needs the right to change incidents, which technicians have. Without it, a card only shows the state.


## Configuration

Whoever configures a form adds the component to a subgrid of work order service tasks, products or services (the subgrid's *Components*), with these properties:

- **Lines** (`kind`): All, Service tasks, Products or Services. All shows the three lists, and by asset when there are several incidents; it goes on a subgrid of service tasks. The project's forms use All.
- **Editable column** (`editColumn`): the logical name of a column of that table to edit on every row, such as `ofs_description` or `ofs_actualduration`. Text, multiline text, whole and decimal numbers, currency, choice and yes/no columns work; any other type is left out, with a note in the browser console. Empty for none. With All this is the service tasks' column.
- **Editable column of products** and **of services** (`productColumn`, `serviceColumn`): the same for the other two lists, with All.

`scripts/ui/forms.mjs` places it with `allLines()`, or `lines(label, table, kind, editColumn)` for one list.

## How it is built

- Plain TypeScript and DOM, like the project's other controls, with `src/controls/shared/lines.ts` for the parts that can be tested (durations, quantity checks, search, counts) and `lines.test.ts`, and `linecards.ts` for which card a line belongs to and its texts, with `linecards.test.ts`. `lineList.ts` reads and draws one kind of lines, `index.ts` puts the lists or the cards together.
- Rows are read and written through the PCF Web API (`context.webAPI`), filtered on the work order, not through the subgrid's dataset, so the component chooses its own columns. The dataset only tells it when the subgrid was refreshed. The Web API works offline in the mobile app, so the component works offline for everything in the offline profile (D26); totals, a formula column (BL08.10), follow when the phone syncs.
- Form scripts don't run here, so the component sets the defaults the forms' scripts would (BL08.3, BL08.9, BL17.4). Server rules (plugins) run as for any save.
- The look: each list in its own bordered, lightly tinted panel, so its rows read as one group; soft cards with rounded corners, a teal accent, round ticks for tasks and rounded squares for lines, a green done state, and touch targets of at least 36 pixels. The add panel is a sheet from the bottom on phones and a centred card on wider screens. On phones the asset cards have no panel around them, so the lines keep their width.

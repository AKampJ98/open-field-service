# BL18 · Territories

**Purpose.** Companies with several regions plan one region at a time. Each work order knows its territory, each technician knows which territories they cover, and the schedule board shows one region's people and work.

**Accepted by the project owner on 4 December 2026 (D44). Built the same day.**

## Field Service behavior

- Territories are rows of the standard Territory table. Resources are linked to territories through Resource Territory rows, and one resource can be in several territories. Accounts and work orders have a Service Territory, and requirements have a Territory. [Service territories](https://learn.microsoft.com/en-us/dynamics365/field-service/set-up-territories)
- A work order takes its service account's territory. Postal codes can be mapped to territories, so a work order whose address has a mapped postal code gets that territory. [Set up postal codes](https://learn.microsoft.com/en-us/dynamics365/field-service/set-up-postal-codes) · [Create a work order](https://learn.microsoft.com/en-us/dynamics365/field-service/create-work-order)
- The requirement copies the work order's territory. The schedule board can filter resources by territory, and a tab setting also filters the requirement list by the same territories. The schedule assistant uses the requirement's territory as a filter. [Schedule board tab settings](https://learn.microsoft.com/en-us/dynamics365/field-service/configure-schedule-board) · [Schedule assistant](https://learn.microsoft.com/en-us/dynamics365/field-service/schedule-assistant)

## How it works

1. An administrator creates territories, such as North and South, and adds each technician to the territories they cover. Optionally they import postal codes for each territory.
2. Customers get a Service Territory on the account.
3. A new work order gets its territory by itself: from its address's postal code, otherwise from its customer. The dispatcher can change it.
4. On the schedule board, the dispatcher picks North in the Territory filter and sees North's technicians, and with **Also filter requirements** only North's work.

## Rules

| # | Trigger | Result | Built with |
| --- | --- | --- | --- |
| BL18.1 | Setting up | Administrators create [territories](../02-data-model/tables/territory.md), add [resource territories](../02-data-model/tables/ofs_resourceterritory.md) on the resource or territory form, and add or import [postal codes](../02-data-model/tables/ofs_postalcode.md) on the territory form. Territories are a flat list. | **Config:** the tables, forms, views and subgrids, under Settings. |
| BL18.2 | Work order created, or its Postal Code or Service Account changes | Service Territory is set from the first source that gives one: an active postal code row whose Name equals the work order's Postal Code, ignoring case and spaces, and whose Country/Region is empty or equals the work order's (the oldest row if several match); otherwise the service account's Service Territory. If neither gives one, Service Territory stays as it is. A save that sets Service Territory itself keeps that value. A territory chosen by hand stays until the postal code or service account changes. | **Plugin** on the work order, during the save, so forms, the mobile app after sync, imports and agreements (BL16.9) are all covered. The form shows the territory once it is saved. |
| BL18.3 | Work order created, or its Service Territory changes | The primary requirement's Territory is the work order's Service Territory. Other requirements (BL04.4) are set by hand. | **Plugin** on the work order, the same steps as BL04.1 and BL04.2. |
| BL18.4 | Account's Service Territory set | Chosen by hand. Changing it later doesn't change existing work orders, as for addresses (BL02.7). | **Config:** the column on the account form. |
| BL18.5 | Board: territories chosen in the Territory filter | Only resources with an active resource territory row in any chosen territory are shown. The list also offers **No territory**, for resources without one. The filter is saved with Save as view and remembered like the other quick filters (BL15.12–BL15.13). | **Schedule board code** adds the condition to the view's query. |
| BL18.6 | Board: **Also filter requirements** switched on | The requirement list shows only requirements whose Territory is one of the chosen territories, and with **No territory** chosen, those without one. Off by default, and remembered on this browser (BL15.1). With no territory chosen, the switch does nothing. | **Schedule board code.** |
| BL18.7 | Find availability on a requirement with a Territory | The territory is a chip, like characteristics: only resources in that territory are shown. It can be removed, and set again from the requirement (BL15.11). A requirement with no territory gets no chip. | **Schedule board code.** |

## Edge cases

- **A postal code row added later:** existing work orders keep their territory until their postal code or service account changes.
- **Two territories for one postal code:** the oldest active row wins. There is no check that refuses the second row.
- **A technician outside the chosen territory:** can still be booked, for example from another board view or Book another resource (D09). Territories filter; they never block.
- **Agreements:** generated work orders get their territory by BL18.2, from their address and service account.
- **The technician app** doesn't use territories, so they aren't in the offline profile.

## Differences from Field Service

- Territories are a flat list: no hierarchy and no organizational units (D25).
- The territory filter, the requirement switch and the chip are part of the board's views and Find availability (D37), not board tab settings.

## Open questions

None.

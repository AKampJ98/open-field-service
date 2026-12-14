# BL06 · Work order status from its bookings

**Purpose.** The work order's System Status always reflects where its visits stand.

## Field Service behavior

The work order's status depends on all its bookings. A completing booking status can be set not to complete the job. [Status](https://learn.microsoft.com/en-us/dynamics365/field-service/work-order-status-booking-status). Microsoft's mapping table, with "Partially Completed" as its example of a non-completing status (our Follow-up required):

| Bookings | Work order |
| --- | --- |
| None, or one Canceled, or one Partially Completed | Unscheduled |
| Scheduled | Scheduled |
| In Progress | In Progress |
| Completed | Completed |
| Scheduled + Scheduled | Scheduled |
| Scheduled + In Progress | In Progress |
| Scheduled + Completed | In Progress |
| Scheduled + Partially Completed | Scheduled |
| Completed + Completed | Completed |
| Partially Completed + Partially Completed | Unscheduled |
| In Progress + Partially Completed | In Progress |
| Completed + Partially Completed | Completed |
| Canceled + Partially Completed | Unscheduled |

The job completes when all related bookings are completed or canceled. A completed booking sets the work order's Completed On from the booking's end time. (Status)

## Rules

| # | Trigger | Result | Built with |
| --- | --- | --- | --- |
| BL06.1 | A booking is created, changes status, or is deactivated | Recalculate the work order, unless it is Canceled (BL07.3) or Posted (BL14.5). | **Plugin** on the booking. |
| BL06.2 | Recalculate | Ignore canceled bookings, then apply the first rule that matches: (a) any booking whose Field Service Status is In Progress → In Progress. (b) any completing booking (Field Service Status Completed, Completes Work Order Yes) and any Scheduled booking → In Progress. (c) any completing booking → Completed. (d) any Scheduled booking → Scheduled. (e) otherwise → Unscheduled. This reproduces every row of Microsoft's table. | **Plugin** on the booking. |
| BL06.3 | Work order becomes Completed | Completed On = the latest Actual End Time among its completing bookings. If none has been entered, use the moment it became Completed. | **Plugin** on the booking. |
| BL06.4 | Booking statuses change | The requirement's status is recalculated separately ([BL04](bl04-resource-requirement.md), BL04.5). | **Plugin** on the booking (BL04.5). |
| BL06.5 | Several bookings change at once, for example after an offline sync | One recalculation using the final state. | **Plugin** on the booking: it reads all the work order's bookings each time, so the final state is always right. |
| BL06.6 | Substatus chosen on the work order | A standard lookup with no logic. Its view shows each substatus's System Status. Not filtered by the work order's System Status, which would need a script (see below). **Accepted 24 November 2026.** | **Config:** standard lookup. Nothing to build. |

Traveling and On Break are not seeded and are not Field Service Status values here (D10). An administrator who adds such a status picks the Field Service Status it counts as, so no rule refers to them. Microsoft's 2023 blog on status priorities says Scheduled plus Completed gives Scheduled, but the current documentation's table says In Progress, and the current table is followed. [Microsoft blog, 2023](https://www.microsoft.com/en-us/dynamics-365/blog/?p=179917)

Substatus: [Work Order Substatus](../02-data-model/tables/ofs_workordersubstatus.md) (D32). Microsoft documents substatuses as extra detail on a system status. It does not document how the lookup is filtered or what Default Substatus does. System Status is a choice column on both tables, not a lookup. The standard lookup filter on a form, "Filter by related rows", works only through a record both tables look up, so it cannot filter by a choice. Filtering by System Status would need a small form script. [Lookup properties](https://learn.microsoft.com/en-us/power-apps/maker/model-driven-apps/form-designer-add-configure-lookup) [Status](https://learn.microsoft.com/en-us/dynamics365/field-service/work-order-status-booking-status) · [Substatus table](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_workordersubstatus)

## Offline

A technician working offline sees the new work order status after syncing, as in Field Service.

## Differences from Field Service

Completed On uses Actual End Time instead of a stamped end time (D16).

## Open questions

None.

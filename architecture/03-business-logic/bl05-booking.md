# BL05 · Creating, moving, reassigning and canceling bookings

**Purpose.** A dispatcher can put a resource on a requirement for an interval, change it, or cancel it, the same way on the board and the form (D04).

**Accepted by the project owner on 25 November 2026.** The booking form doesn't show overlaps, any booking can be moved, and BL05.11 was dropped. BL05.4 changed on 27 November 2026 (D37).

## Field Service behavior

- A manual booking is made by choosing a requirement, a resource, start and end, booking status and booking method. Manual bookings don't check availability, characteristics or location. [Manual scheduling](https://learn.microsoft.com/en-us/dynamics365/common-scheduler/schedule-board-manual-scheduling)
- Booking Setup Metadata holds the default booking duration, the default committed booking status, and whether moving a booking cancels it and creates a new one or just updates its times. [Scheduling setup](https://learn.microsoft.com/en-us/dynamics365/field-service/schedule-new-entity)
- Booking statuses are grouped on the board by their parent status. [Booking statuses](https://learn.microsoft.com/en-us/dynamics365/field-service/set-up-booking-statuses)
- Several status changes update times automatically. Traveling from mobile updates start time, In Progress sets Actual Arrival Time, and Completed resets end time and duration and can create time entries. [Status](https://learn.microsoft.com/en-us/dynamics365/field-service/work-order-status-booking-status)

## Rules

| # | Trigger | Result | Built with |
| --- | --- | --- | --- |
| BL05.1 | Booking created | Requirement, resource, Start Time and End Time are required, and End must be after Start. Work Order comes from the requirement. Booking Status = the Default Booking Committed Status from [Booking Setup Metadata](../02-data-model/tables/ofs_bookingsetupmetadata.md), seeded as Scheduled (D31). Name = work order number. Duration = End minus Start in minutes. | **Config:** Business required on the four columns. **Business rule** (table scope): End after Start, which also checks that Start Time and End Time contain data (without that, Dataverse's generated script shows the message while either is empty). **Plugin** on the booking, before the save: rejects a booking without requirement, resource, start or end, so the board and imports obey too, and fills Work Order, Booking Status, Name and Duration. The form shows them after saving. |
| BL05.2 | Resource chosen | It must be active. Any offered type (D07). | **Lookup view:** the standard lookup shows active rows only. Nothing to build. |
| BL05.3 | Interval overlaps another booking or falls outside working hours | Allowed with no confirmation (D09). The schedule board shows the overlap or out-of-hours part. **Changed 25 November 2026:** the booking form doesn't show it. | Schedule board code. Nothing on the form or the server. |
| BL05.4 | Booking moved | The same booking row gets new times and Duration is recalculated. This is Field Service's "keep booking and update start and end time" option. Status is unchanged. **Changed 25 November 2026:** a booking can be moved whatever its status. **Changed 27 November 2026:** Cancel Bookings When Moving was removed, because the board has no Move bookings feature (D37). | The board or form updates the row. **Plugin** on the booking recalculates Duration. |
| BL05.5 | Resource changed | Same row, new resource. | Nothing to build. |
| BL05.6 | Booking canceled | The user picks a canceled status. Logic that cancels bookings itself uses the Default Booking Canceled Status (D31, BL07.1). No reason is required, and the Outcome Note is optional. The row stays and its time is released. Recalculate the work order ([BL06](bl06-work-order-status.md)) and the requirement ([BL04](bl04-resource-requirement.md)). | Picking the status: nothing to build. Recalculation: **plugin** on the booking. |
| BL05.7 | Status changed by technician or dispatcher | No transition is blocked, as in Field Service. Recalculate the work order (BL06). | Nothing to build. Recalculation: **plugin** on the booking. |
| BL05.8 | Any status change | Never change Start Time, End Time or Duration. Never stamp Actual Arrival Time or Actual End Time. Never create time entries (D16). | Nothing to build. |
| BL05.9 | A check fails | Nothing is saved. A moved booking keeps its old interval. | Platform: an error from a plugin or business rule cancels the whole save. |
| BL05.10 | The same create request is sent twice, for example a double click or a retry | One booking. | The form already prevents a double save. The schedule board's code must do the same. |

BL05.11, the missing-address warning, was dropped with BL02.6 on 25 November 2026. The number is not reused.

## Differences from Field Service

D16: no automatic time changes and no automatic time entries. No booking method column (not included).

## Open questions

None.

# BL04 · Primary resource requirement

**Purpose.** Every work order has exactly one scheduling demand. The board shows Active requirements as work still to schedule, and hides Completed and Canceled ones.

**Accepted by the project owner on 24 November 2026.** BL04.7 changed and BL04.10 was added the same day.

## Field Service behavior

- Saving a work order creates a related resource requirement with the details that matter for scheduling. Field Service keeps the work order and its primary requirement in sync for those fields. Extra requirements created by hand are not synced. [Architecture](https://learn.microsoft.com/en-us/dynamics365/field-service/field-service-architecture)
- Requirements inherit name, location and duration from the work order. [Scheduling for Field Service](https://learn.microsoft.com/en-us/dynamics365/field-service/universal-resource-scheduling-for-field-service)
- With no incident or service task, the duration is the default booking duration from Booking Setup Metadata. [Create a work order](https://learn.microsoft.com/en-us/dynamics365/field-service/create-work-order)
- Requirement status follows its bookings. It starts Active and stays Active while bookings are scheduled or in progress. It becomes Completed when all its bookings are completed. Canceling a booking returns it to Active so it can be rebooked. Microsoft does not describe it ever becoming Canceled automatically. [Booking and requirement status](https://learn.microsoft.com/en-us/dynamics365/field-service/booking-requirement-status-relationship)
- Booking Setup Metadata names the status records to use: default Active, Completed and Canceled requirement statuses. Mirrored here as [Booking Setup Metadata](../02-data-model/tables/ofs_bookingsetupmetadata.md) (D31). [Booking Setup Metadata](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_bookingsetupmetadata)
- An older Microsoft page says booking status has no effect on requirement status. The newer, dedicated page above says it does, and is followed here. [Status](https://learn.microsoft.com/en-us/dynamics365/field-service/work-order-status-booking-status)

## Rules

| # | Trigger | Result | Built with |
| --- | --- | --- | --- |
| BL04.1 | Work order created | Create one requirement: Is Primary = Yes, Name = work order number, Work Order, Work Location = Onsite, Status = the default Active status (D31), Priority from the work order, Duration per BL04.3. A retry does not create a second one. | **Plugin** on the work order (BL01.7). It checks for an existing primary requirement first, so a retry doesn't create a second one. |
| BL04.2 | Work order priority, incidents, services or estimated durations change | Update the primary requirement's priority and duration. | **Plugin** on the work order for priority, and on the work order incident and work order service for durations. |
| BL04.3 | Duration | Sum of the work order's incident estimated durations plus the Estimate Duration of its Work Order Services ([BL03](bl03-incidents-and-templates.md), BL03.10). With none, the Default Booking Duration from Booking Setup Metadata (D31). | **Plugin** (same steps as BL04.2). |
| BL04.4 | Dispatcher adds another requirement | Is Primary = No. It is not synced with the work order. | **Config:** Is Primary defaults to No. The plugins only update the primary requirement. |
| BL04.5 | A booking on the requirement is created, changes status or is canceled, while the work order is open | Set the requirement's status from its non-canceled bookings. If it has at least one and all of them have a status that completes the work order, set the default Completed status. Otherwise set the default Active status. A Follow-up required booking keeps the requirement Active, so the return visit can be booked. Canceling a booking can therefore return a Completed requirement to Active. | **Plugin** on the booking. |
| BL04.6 | Work order canceled | Set the default Canceled status on each of the work order's active requirements, not only the primary one, so they leave the board. Microsoft provides a default Canceled status but does not say when it is applied. | **Plugin** on the work order. |
| BL04.7 | Work order reopened | Set the default Active status on the work order's requirements, so they are back on the board. Later booking changes recalculate it (BL04.5). | **Plugin** on the work order. |
| BL04.8 | Delete attempted | The primary requirement cannot be deleted while its work order exists. | **Config**, accepted 25 November 2026: only administrators have delete rights on requirements, so dispatchers and technicians can't delete it. |
| BL04.9 | Board shows the requirement | Show booked minutes as the sum of its non-canceled bookings' Duration, and the remainder against its Duration. Display only: no stored fulfilled-duration columns. | Schedule board code. |
| BL04.10 | Work order Completed | Set the default Completed status on each of the work order's active requirements, so they leave the board. This also covers a job completed by hand with no bookings, or with a Follow-up required booking left. **Accepted 24 November 2026.** | **Plugin** on the work order. |

**Example.** A requirement has one booking. While the booking is Scheduled or In Progress, the requirement is Active and still on the board. The technician sets Completed, so the requirement becomes Completed and leaves the list of open work. If the technician sets Follow-up required instead, the requirement stays Active and dispatch books the return visit against it.

## Differences from Field Service

No stored fulfilled, proposed or remaining duration columns (not included). The board calculates them for display. The primary requirement also gets the work order's territory ([BL18.3](bl18-territories.md), D44).

## Open questions

None.

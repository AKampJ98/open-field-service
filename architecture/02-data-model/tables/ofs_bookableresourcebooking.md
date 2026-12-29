# Bookable Resource Booking

**Approved · project owner · 23 November 2026. Crew accepted and built with D46 · 4 December 2026. Estimated Travel Duration and Distance added (D52) · 28 December 2026.**

## A. General information

A booking assigns one resource to a time interval against one resource requirement. Schema name `ofs_BookableResourceBooking`, logical name `ofs_bookableresourcebooking`, user/team owned, mirroring `bookableresourcebooking` (D22). The board and form schedule requirements, including the primary requirement generated from a work order. [Microsoft scheduling overview](https://learn.microsoft.com/en-us/dynamics365/field-service/universal-resource-scheduling-for-field-service)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Bookable Resource Booking | ofs_bookableresourcebookingid | GUID | Yes | Generated | — | bookableresourcebookingid | Cross-reference | Retry the same booking operation with its original identity. |
| Name | ofs_name | Text, 100 | Optional | Work order number | — | name | Transfer | Label on the board. |
| Resource Requirement | ofs_resourcerequirement | Lookup | Yes in requirement-based scheduling | Selected requirement | ofs_resourcerequirement | msdyn_resourcerequirement | Resolve requirement | Several bookings may fulfill the same demand. |
| Work Order | ofs_workorder | Lookup | For job-related requirements | From requirement | ofs_workorder | msdyn_workorder | Map job | Must agree with the requirement's work order. |
| Resource | ofs_resource | Lookup | Yes | Selected resource | ofs_bookableresource | resource | Map resource | Any offered resource type (D07). Once crews are built, the form's lookup leaves out crews: a crew is booked through Book Crew, which books its members (BL20.3, D46). |
| Booking Status | ofs_bookingstatus | Lookup | Yes (BL05.1 plugin; Business recommended on the column) | The active status named Scheduled | ofs_bookingstatus | bookingstatus | Map by Field Service status and name | Configurable status record (D10). |
| Start Time / End Time | ofs_starttime / ofs_endtime | Two date and time columns, User Local | Both | None | — | starttime / endtime | Map instants | Planned interval. End after start. Not changed when the booking is completed (D16). |
| Duration | ofs_duration | Whole number, minutes | Yes (BL05.1 plugin; optional on the column) | End Time minus Start Time | — | duration | Map | Planned minutes. The plugin fills it before the save, so the column itself isn't required (build, 30 November 2026). |
| Actual Arrival Time | ofs_actualarrivaltime | Date and time, User Local | Optional | None | — | msdyn_actualarrivaltime | Map | Entered explicitly by a user. Never stamped from a status change (D16). |
| Actual End Time | ofs_actualendtime | Date and time, User Local | Optional | None | — | None. Approved project column (D16). | Preserve in a destination extension column | Entered explicitly. Never stamped. |
| Outcome Note | ofs_outcomenote | Multiline text, 2,000 | Optional | None | — | None. Approved project column (D21). | Preserve as a note or extension column | Result, follow-up need or cancellation reason for this visit. |
| Crew | ofs_crew | Lookup | Optional | Set when the booking was made by booking a crew (BL20.3) | ofs_bookableresource | msdyn_crew | Map crew first | Links the members' bookings of one crew booking, so the board shows them as one bar and changes them together (BL20.4). Deleting the crew removes the link. |
| Planned By | ofs_plannedby | Choice | Yes | Office | — | — (D52); Field Service's Booking Method (msdyn_bookingmethod) is the nearest | Map by label | Who chose the time: Office (the board and forms), Technician (Start or Plan on the phone) or Agreement (BL16.10). The board marks a technician's own visits (BL21.8). |
| Estimated Travel Duration | ofs_estimatedtravelduration | Whole number, minutes | Optional | None | — | msdyn_estimatedtravelduration | Map | The drive to this visit from Azure Maps, with traffic, plus the Start-up Minutes. Filled by the system when Azure Maps Drive Times is on ([BL21.19](../../03-business-logic/bl21-flexible-planning.md)). Empty: the screens show the estimate, which isn't stored. |
| Estimated Travel Distance | ofs_estimatedtraveldistance | Decimal, 1 decimal, km | Optional | None | — | None (D52). Field Service's Miles Traveled is entered by hand. | Not migrated | Kilometers by road to this visit, filled with the duration. |
| Owner | ownerid | Owner | Yes | Calling user or dispatch team | systemuser / team | ownerid | Resolve | Execution rights follow assigned work and the security design. |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Map separately | Row administration, independent of booking status. |

Field Service columns not included: bookingtype (required in Field Service, so the destination gets Solid), msdyn_estimatedarrivaltime, msdyn_actualtravelduration, msdyn_basetravelduration, msdyn_milestraveled, msdyn_bookingmethod, msdyn_worklocation, msdyn_totalbreakduration, msdyn_totaldurationinprogress, msdyn_totalbillableduration, msdyn_allowoverlapping, msdyn_crewmembertype (the leader is marked on the crew membership, D46), msdyn_effort, msdyn_totalcost, header. [Base reference](https://learn.microsoft.com/en-us/dynamics365/developer/reference/entities/bookableresourcebooking) · [Field Service extension](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/bookableresourcebooking)

**Booking form.** The form embeds the work order's timeline through a form component on the Work Order lookup (D24). A note written there is stored on the work order, so all visits share one history.

## C. Relationships

One work order may have zero to many bookings. Each booking has one requirement, one resource and one booking status, and may have time entries, work order products, services and service tasks. Restrict deletion of referenced visits. Cancel an unwanted visit and keep its identity, resource and reason. For a handoff after work begins, finish the first visit with its actuals and create another booking for the receiving resource.

## D. Choices and status values

Booking status is a record in [Booking Status](ofs_bookingstatus.md). Its Field Service status and completes-work-order setting drive the job's status. Seeded records. An administrator can add more, such as Traveling, and choose which Field Service status each counts as (D10):

| Booking status | Field Service status | Completes work order | Effect on work order |
| --- | --- | --- | --- |
| Scheduled | Scheduled | — | A single planned visit makes an untouched job Scheduled. |
| In Progress | In Progress | — | In Progress. |
| Completed | Completed | Yes | Qualifies for job completion once other bookings are completed or canceled. |
| Follow-up required | Completed | No | Visit finished, job stays open. Flags the return work. |
| Canceled | Canceled | — | Releases its slot. Canceling the only visit returns a live job to scheduling. |

Aggregate rule, following Field Service: an explicitly canceled job remains canceled. An in-progress visit keeps its job In Progress. A follow-up visit with a scheduled return makes it Scheduled, and without one makes it Unscheduled. The job completes when all related bookings are completed or canceled and at least one completing status permits it. [Microsoft lifecycle examples](https://learn.microsoft.com/en-us/dynamics365/field-service/work-order-status-booking-status)

## E. Business logic dependencies

Detailed rules: [BL05](../../03-business-logic/bl05-booking.md), [BL06](../../03-business-logic/bl06-work-order-status.md), [BL11](../../03-business-logic/bl11-technician-access.md).

- Create or move a manual booking for the selected requirement and active resource. Permit exact overlaps, partial overlaps, and intervals partly or wholly outside working hours (D09). No supervisor, override reason or extra confirmation is required.
- Validate permission, valid references, matching work order and requirement, an active booking status, and end after start. Recalculate Duration from Start Time and End Time. Keep the original interval when a move fails these checks. Retry of the same operation returns the same booking.
- On a status change, update the work order status from its bookings. Do not change the planned interval, stamp actual times or create time entries (D16).

## F. Design and migration decisions

Microsoft manual booking allows the dispatcher to schedule outside availability constraints. Follow that behavior across the board and form. [Manual scheduling](https://learn.microsoft.com/en-us/dynamics365/common-scheduler/schedule-board-manual-scheduling)

D16 deviates from Field Service, where completing a booking sets its end time and duration to the completion time and can generate time entries. At migration, import the planned interval as start and end, Actual Arrival Time as itself, and Actual End Time and Outcome Note into agreed extension columns or notes. Check that applying a completed status in the destination does not overwrite the end time or create duplicate time entries. Resolve status records by Field Service status and name. Reconcile one canceled visit, one follow-up and one completed return after a repeat import.

## G. Open questions

None. **Closed 27 November 2026:** Actual Arrival Time and Actual End Time are not required before a booking is set to Completed. They stay optional (D16).

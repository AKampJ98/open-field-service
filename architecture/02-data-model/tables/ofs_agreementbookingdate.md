# Agreement Booking Date

**Design accepted (D41) · project owner · 1 December 2026.**

## A. General information

One planned visit of an agreement booking setup, made from its recurrence. Despite the name, it isn't a booking of a resource: it is the date a work order is generated for, and it records that work order once it exists. Schema name `ofs_AgreementBookingDate`, logical name `ofs_agreementbookingdate`, user/team owned, mirroring `msdyn_agreementbookingdate` (D22). [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_agreementbookingdate)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Agreement Booking Date | ofs_agreementbookingdateid | GUID | Yes | Generated | — | msdyn_agreementbookingdateid | Cross-reference | |
| Name | ofs_name | Text, 100, primary name | Yes | The setup's name and the date | — | msdyn_name | Map | Such as "Monthly inspection 2027-01-08". |
| Agreement | ofs_agreement | Lookup | Yes | The setup's agreement | ofs_agreement | msdyn_agreement | Map agreement first | |
| Booking Setup | ofs_bookingsetup | Lookup | Yes | Parent | ofs_agreementbookingsetup | msdyn_bookingsetup | Map setup first | |
| Booking Date | ofs_bookingdate | Date only | Yes | From the recurrence | — | msdyn_bookingdate | Map, time 00:00 | The day of the visit. Field Service stores a date and time. |
| Earliest Date | ofs_earliestdate | Date only | Optional | Booking Date − Pre Booking Flexibility | — | msdyn_earliestdate | Map | The generated requirement's From Date (BL16.9). |
| Latest Date | ofs_latestdate | Date only | Optional | Booking Date + Post Booking Flexibility | — | msdyn_latestdate | Map | The generated requirement's To Date. |
| Status | ofs_status | Choice: Active, Processed, Canceled | Yes | Active | — | msdyn_status | Map by label | Active: no work order yet. Processed: its work order was generated. Canceled: no work order will be generated. |
| Work Order | ofs_workorder | Lookup | Optional | Set when generated | ofs_workorder | msdyn_workorder | Map work order first | At most one work order per booking date (BL16.12). |
| Resource | ofs_resource | Lookup | Optional | The preferred resource, when the work order was booked | ofs_bookableresource | msdyn_resource | Map resource first | |
| Postpone Generation Until | ofs_postponegenerationuntil | Date only | Optional | None | — | msdyn_postponegenerationuntil | Map, time 00:00 | No work order is generated for this date before then. |
| Process Started On | ofs_processstartedon | Date and time, User Local | Optional | Set by the hourly run | — | msdyn_processstartedon | Not migrated | When the hourly run handed the date to its own background job to generate the work order (BL16.8). Still Active an hour later means the job failed. Read-only. |
| Owner | ownerid | Owner | Yes | The agreement's owner | systemuser / team | ownerid | Resolve | |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Map | |

Field Service columns not included: msdyn_internalflags and msdyn_revision.

## C. Relationships

- An agreement and a booking setup each have many booking dates, deleted with them (parental).
- Work Order and Resource are lookups. Deleting the work order or the resource removes the link, and the booking date stays Processed.

## D. Choices and status values

Status labels follow Field Service: Active, Processed, Canceled. Numeric values come from the project publisher's prefix (D20). Migration maps by label to Microsoft's 690970000–690970002. A dispatcher can set Canceled by hand. Processed is set by the generation (BL16.9).

## E. Business logic dependencies

[BL16](../../03-business-logic/bl16-agreements.md): created on activation and by the hourly run (BL16.5, BL16.8), rebuilt when the recurrence changes (BL16.6), turned into a work order (BL16.8–BL16.12), canceled with the agreement (BL16.13), removed when the agreement goes back to Estimate (BL16.14). A dispatcher can change a date by hand (BL16.16).

## F. Design and migration decisions

- Follows Field Service (D17, D22). Booking Date, Postpone Generation Until and the setup's Postpone Generation Until are dates without a time, because only the day is used.
- **Migration:** import after booking setups and work orders, or let Field Service create the dates again when the agreement is activated in the destination.

## G. Open questions

None.

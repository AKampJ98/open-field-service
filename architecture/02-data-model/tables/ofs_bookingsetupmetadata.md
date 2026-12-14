# Booking Setup Metadata

**Approved · project owner · 24 November 2026.** Cancel Bookings When Moving was removed on 27 November 2026 (D37).

## A. General information

Scheduling settings for work orders: which status records and which duration the logic uses when a user doesn't choose one (D31). Schema name `ofs_BookingSetupMetadata`, logical name `ofs_bookingsetupmetadata`, user/team owned as in Microsoft's table, mirroring `msdyn_bookingsetupmetadata` (D22). Microsoft's table is restricted, so it needs a Dynamics 365 licence, and the project uses its own copy (D01). [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_bookingsetupmetadata) · [Scheduling setup](https://learn.microsoft.com/en-us/dynamics365/field-service/schedule-new-entity) · [Restricted tables](https://learn.microsoft.com/en-us/power-apps/maker/data-platform/data-platform-restricted-entities)

In Field Service, each table enabled for scheduling has one row. This version schedules only work orders, so it has one row, for `ofs_workorder`. That row also covers requirements without a work order.

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Booking Setup Metadata | ofs_bookingsetupmetadataid | GUID | Yes | Generated | — | msdyn_bookingsetupmetadataid | Cross-reference | |
| Entity Logical Name | ofs_entitylogicalname | Text, 450 | Yes | ofs_workorder | — | msdyn_entitylogicalname | Configure | Primary name, as in Microsoft's table. |
| Default Booking Committed Status | ofs_defaultbookingcommittedstatus | Lookup | Recommended | Scheduled | ofs_bookingstatus | msdyn_defaultbookingcommittedstatus | Configure | Microsoft: "to use when a user can't select a status". Given to a new booking created without a status (BL05.1). |
| Default Booking Canceled Status | ofs_defaultbookingcanceledstatus | Lookup | Recommended | Canceled | ofs_bookingstatus | msdyn_defaultbookingcanceledstatus | Configure | Used when a booking is canceled without a chosen status, and when a canceled work order cancels its bookings (BL05.6, BL07.1). |
| Default Booking Completed Status | ofs_defaultbookingcompletedstatus | Lookup | Recommended | Completed | ofs_bookingstatus | None | Configure | **Not in Field Service: approved by the project owner on 24 November 2026 (D21).** Used when a work order completed by hand completes its open bookings (BL07.4, D34). Microsoft's table has no completed booking status. |
| Default Requirement Active Status | ofs_defaultrequirementactivestatus | Lookup | Recommended | Active | ofs_requirementstatus | msdyn_defaultrequirementactivestatus | Configure | Microsoft: applied "when a requirement moves into Active state" (BL04.1, BL04.5, BL04.7). |
| Default Requirement Completed Status | ofs_defaultrequirementcompletedstatus | Lookup | Recommended | Completed | ofs_requirementstatus | msdyn_defaultrequirementcompletedstatus | Configure | Applied when a requirement moves into Completed (BL04.5, BL04.10). |
| Default Requirement Canceled Status | ofs_defaultrequirementcanceledstatus | Lookup | Recommended | Canceled | ofs_requirementstatus | msdyn_defaultrequirementcanceledstatus | Configure | Applied when a requirement moves into Canceled (BL04.6). |
| Default Booking Duration | ofs_defaultbookingduration | Whole number, minutes | Optional | Empty | — | msdyn_defaultbookingduration | Configure | Microsoft: "to use when a duration is not provided". The requirement's duration when the work order has no incidents or services (BL04.3). Microsoft documents no seeded value. |
| Owner | ownerid | Owner | Yes | Creating administrator | systemuser / team | ownerid | Resolve | |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Map | |

Field Service columns not included, because their function is not in this version:

- **Fixed relationships in our tables:** msdyn_bookingrelationshiplogicalname, msdyn_requirementrelationshiplogicalname and msdyn_bookingstatusfieldlogicalname.
- **Every work order already gets its requirement (BL04.1):** msdyn_disablerequirementautocreation.
- **The board has no Move bookings feature (D37):** msdyn_cancelbookingswhenmoving, removed on 27 November 2026.
- **Schedule assistant and quick book:** msdyn_enablequickbook, msdyn_availabledurationminimumpercentage, msdyn_ignoretimezoneinscheduleassistant, msdyn_resourceavailabilityretrievallimit, msdyn_retrieveconstraintsquery, msdyn_retrieveresourcesquery and msdyn_cloneentityquery. The board's Find availability needs none of them ([BL15](../../03-business-logic/bl15-schedule-board.md), D37).

## C. Relationships

Lookups to [Booking Status](ofs_bookingstatus.md) and [Requirement Status](ofs_requirementstatus.md). Restrict deletion of a status while this row references it.

## D. Choices and status values

One active row, seeded at install with the values in the Default column. An administrator edits it like any other record, as in Field Service.

## E. Business logic dependencies

Read by [BL04](../../03-business-logic/bl04-resource-requirement.md), [BL05](../../03-business-logic/bl05-booking.md) and [BL07](../../03-business-logic/bl07-cancel-and-close.md). If a default is empty, the rule that needs it stops with a message to set it.

## F. Design and migration decisions

Follows Field Service (D17, D22). Not imported at migration. Set the destination's work order row to the matching statuses and duration by hand.

## G. Open questions

None. The added Default Booking Completed Status column was approved on 24 November 2026 (D21).

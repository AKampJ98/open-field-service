# Booking Status

**Approved · project owner · 23 November 2026.**

## A. General information

Configurable status records for bookings, accepted under D10. Custom table `ofs_BookingStatus` / `ofs_bookingstatus`, user/team owned as in Microsoft's table. Migration target `bookingstatus` with its Field Service extension. Configuration priority: statuses are matched or created before bookings are imported. [Microsoft booking status metadata](https://learn.microsoft.com/en-us/dynamics365/developer/reference/entities/bookingstatus) · [Field Service extension](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/bookingstatus)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Booking Status | ofs_bookingstatusid | GUID | Yes | Generated | — | bookingstatusid | Cross-reference | Match once per source environment. |
| Name | ofs_name | Text, 100 | Yes | None | — | name | Map | Label shown to dispatchers and technicians. |
| Status | ofs_status | Choice: Proposed, Committed, Canceled | Yes | Committed | — | status (Microsoft values 1, 2, 3) | Map by label | Base scheduling meaning. Microsoft's default is Proposed. Seeded statuses use Committed or Canceled. |
| Field Service Status | ofs_fieldservicestatus | Choice: Scheduled, In Progress, Completed, Canceled | Yes for project statuses | None | — | msdyn_fieldservicestatus (Microsoft values 690970000, 690970003, 690970004, 690970005) | Map by label | Drives the work order status. Microsoft's Traveling and On Break values are not offered (D10): the seeded Traveling status counts as In Progress (D52). Optional in Microsoft. Required here so every status has a lifecycle meaning. |
| Status Completes Work Order | ofs_statuscompletesworkorder | Yes/No | Yes | Yes | — | msdyn_statuscompletesworkorder | Map | Only meaningful with Field Service status Completed. Follow-up required uses No. |
| Status Color | ofs_statuscolor | Text, 100 | Recommended | None | — | msdyn_statuscolor | Map | Board and form color. |
| Description | ofs_description | Text, 100 | Optional | None | — | description | Map | Explains when to use the status. |
| Owner | ownerid | Owner | Yes | Creating administrator | systemuser / team | ownerid | Resolve | Configuration administrators maintain statuses. |
| State / status reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Map | Retired statuses stay visible on historical bookings. |

Choice values come from the project publisher's prefix, not Microsoft's (D20). Migration maps by label. Field Service columns not included: msdyn_imageurl, msdyn_iconname, msdyn_optimizationmethod.

## C. Relationships

One booking status classifies zero to many bookings through `ofs_bookingstatus` on Bookable Resource Booking. Restrict deletion while a booking references the status. Deactivate instead.

## D. Choices and status values

Seeded records: Scheduled, In Progress, Completed and Canceled from Field Service, plus Follow-up required (Field Service status Completed, Completes work order No), and since D52 Traveling, with Field Service Status In Progress, so the work order goes In Progress as in Field Service. The technician app's Start now sets it, through Field Service Settings' Start Now Status ([BL21.15](../../03-business-logic/bl21-flexible-planning.md)). Microsoft also seeds On Break. It is not seeded here (D10). An administrator who needs it adds a status record and picks the Field Service Status it counts as. The seeded records come with a first install only: an environment set up before D52 adds Traveling by hand if it wants it. Administrators can add other statuses the same way, as in Field Service. The [Booking specification](ofs_bookableresourcebooking.md) lists the effect of each seeded status on the work order.

## E. Business logic dependencies

The defaults come from [Booking Setup Metadata](ofs_bookingsetupmetadata.md) (D31). A new booking created without a status gets its Default Booking Committed Status, seeded as Scheduled. Canceling without a chosen status uses its Default Booking Canceled Status, seeded as Canceled. Completing a work order by hand uses its Default Booking Completed Status, seeded as Completed, an approved addition (D21). Only active statuses can be selected. Changing a status record's Field Service status or completion setting affects future status changes only. It does not recalculate closed work orders.

## F. Design and migration decisions

Follows the Field Service structure under D17. At migration, match each source status to a destination status by Field Service status and name. Create Follow-up required in the destination as a custom status with Completes work order set to No. Verify the destination's seeded statuses before importing bookings.

## G. Open questions

None. **Closed 27 November 2026:** a second status with the same Field Service status and name is not prevented, because no extra checks are added (project owner direction).

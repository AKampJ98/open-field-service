# Time Entry

**Approved · project owner · 25 November 2026.**

## A. General information

Labor or other time a resource records, usually for a visit. Schema name `ofs_TimeEntry`, logical name `ofs_timeentry`, user/team owned, mirroring `msdyn_timeentry` (D22). Time entries are entered by people. They are never created from booking status changes (D16). The logic is deliberately simple, as it is for manual entries in Field Service. [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_timeentry) · [Field Service mobile time entry](https://learn.microsoft.com/en-us/dynamics365/field-service/mobile/get-work-done-mobile-app)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Time Entry | ofs_timeentryid | GUID | Yes | Generated | — | msdyn_timeentryid | Cross-reference | |
| Description | ofs_description | Text, 100, primary name | Optional | Booking name | — | msdyn_description | Transfer | Short label. |
| Start | ofs_start | Date and time, User Local | Yes | None | — | msdyn_start | Map | |
| End | ofs_end | Date and time, User Local | Optional | Start plus Duration | — | msdyn_end | Map | |
| Duration | ofs_duration | Whole number, minutes | Yes | End minus Start | — | msdyn_duration | Map | |
| Type | ofs_type | Choice: Work, Absence, Vacation, Overtime, On Break, Travel | Yes | Work | — | msdyn_type | Map by label | Project values (D20). |
| Entry Status | ofs_entrystatus | Choice: Draft, Returned, Approved, Submitted, Cancelled | Optional | Draft | — | msdyn_entrystatus | Map by label | Set by hand. No logic or approval process is attached. |
| Bookable Resource Booking | ofs_bookableresourcebooking | Lookup | Optional | Booking the entry is created from | ofs_bookableresourcebooking | msdyn_bookableresourcebooking | Map booking first | The visit the time belongs to. |
| Bookable Resource | ofs_bookableresource | Lookup | Yes | The booking's resource, or the current user's resource | ofs_bookableresource | msdyn_bookableresource | Map resource first | Whose time it is. |
| Work Order | ofs_workorder | Lookup | Optional | The booking's work order | ofs_workorder | msdyn_workorder | Map job first | |
| External Comments | ofs_externaldescription | Text, 100 | Optional | None | — | msdyn_externaldescription | Transfer | Comment that may be shown to the customer. |
| Owner | ownerid | Owner | Yes | The creating user (platform default, BL10.3) | systemuser / team | ownerid | Resolve | |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Map | |

Field Service columns not included: msdyn_BookingStatus (used by automatic entries), msdyn_timeentrysettingid, msdyn_timeoffrequest (time off is recorded as a [Time Off Request](ofs_timeoffrequest.md), not linked to time entries).

## C. Relationships

A booking can have many time entries. Each entry belongs to one bookable resource and optionally one booking and one work order. Deleting a booking is restricted, so entries keep their visit.

## D. Choices and status values

Type labels follow Field Service: Work, Absence, Vacation, Overtime, On Break, Travel. Numeric values come from the project publisher's prefix (D20). Migration maps by label to Microsoft's 192350000, 192350001, 192350002, 192354320, 192355000 and 192355001. Entry Status labels follow Field Service: Draft, Returned, Approved, Submitted, Cancelled. It is a plain field: nothing changes it automatically and nothing depends on it.

## E. Business logic dependencies

Keep it simple:
- Entering End calculates Duration. Entering Duration without End calculates End. End must be after Start.
- Creating an entry from a booking fills in the booking's resource and work order.
- No overlap check, no approval logic behind Entry Status and no automatic creation, as with manual entries in Field Service. Editing follows normal record access: the technician edits their own entries, and dispatchers and administrators can correct any entry.

## F. Design and migration decisions

Mirrors Field Service manual time entry. **Auditing (28 November 2026):** corrections are traced with Dataverse's standard auditing. The table ships with auditing turned on, and each company's administrator switches on auditing for the environment, which is an environment setting. Nothing is built. At migration, import after bookings and resources, map Type and Entry Status by label. Check that destination booking automation does not generate duplicate entries for the same visits. Reconcile minutes per visit and resource, for example 45 + 75 = 120 minutes in the [reconciliation example](../../06-migration/README.md).

## G. Open questions

None. Technicians can still edit their entries after the work order is completed. There is no lock, because a lock would be extra logic (project owner, 25 November 2026).

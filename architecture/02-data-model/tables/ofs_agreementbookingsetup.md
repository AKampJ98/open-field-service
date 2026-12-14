# Agreement Booking Setup

**Design accepted (D41) · project owner · 1 December 2026.**

## A. General information

One kind of recurring visit on an agreement: how often it happens, and what the generated work orders contain. An agreement can have several, for example a weekly check and a yearly service. Schema name `ofs_AgreementBookingSetup`, logical name `ofs_agreementbookingsetup`, user/team owned, mirroring `msdyn_agreementbookingsetup` (D22). [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_agreementbookingsetup) · [Set up agreements to generate work orders](https://learn.microsoft.com/en-us/dynamics365/field-service/set-up-agreements-work-orders)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Agreement Booking Setup | ofs_agreementbookingsetupid | GUID | Yes | Generated | — | msdyn_agreementbookingsetupid | Cross-reference | |
| Name | ofs_name | Text, 100, primary name | Yes | None | — | msdyn_name | Map | Such as "Monthly inspection". |
| Agreement | ofs_agreement | Lookup | Yes | Parent | ofs_agreement | msdyn_agreement | Map agreement first | |
| Description | ofs_description | Text, 200 | Optional | None | — | msdyn_description | Map | |
| Work Order Type | ofs_workordertype | Lookup | Yes | None | ofs_workordertype | msdyn_workordertype | Map type first | Generated work orders get it. Every work order needs a type (BL01.1). |
| Priority | ofs_priority | Lookup | Optional | None | ofs_priority | msdyn_priority | Map priority first | Generated work orders get it. |
| Work Order Summary | ofs_workordersummary | Multiline text, 8,000 | Optional | None | — | msdyn_workordersummary | Transfer | Generated work orders get it. |
| Work Location | ofs_worklocation | Choice: Onsite, Facility, Location Agnostic | Yes | Onsite | — | msdyn_worklocation | Map by label | The generated requirement's Work Location. Same choice as on the requirement (D20). |
| Recurrence Settings | ofs_recurrencesettings | Multiline text, 4,000 | Optional | None | — | msdyn_recurrencesettings | Map | When visits happen, in Field Service's recurrence format as the project reads it, edited with the [recurrence editor](../../05-custom-architecture/agreements.md#the-recurrence-editor) (BL16.17). Without it, the setup has no booking dates. |
| Auto Generate Work Order | ofs_autogeneratewo | Yes/No | Yes | From Field Service Settings (BL16.3) | — | msdyn_autogeneratewo | Map | Yes: the hourly run generates the work orders (BL16.8). No: a dispatcher generates each one by hand (BL16.11). |
| Generate Work Order Days In Advance | ofs_generatewodaysinadvance | Whole number, days, 0 to 365 | Optional | None | — | msdyn_generatewodaysinadvance | Map | How many days before a booking date its work order is generated. Empty uses Field Service Settings, and 7 when that is empty too (BL16.8). |
| Postpone Generation Until | ofs_postponegenerationuntil | Date only | Optional | None | — | msdyn_postponegenerationuntil | Map, time 00:00 | No work orders are generated for this setup before this date. Field Service stores a date and time. |
| Auto Generate Booking | ofs_autogeneratebooking | Yes/No | Yes | No | — | msdyn_autogeneratebooking | Map | Yes: each generated work order is booked to the Preferred Resource at the Preferred Start Time, whatever else the resource has (BL16.10). |
| Preferred Resource | ofs_preferredresource | Lookup | Optional | None | ofs_bookableresource | msdyn_preferredresource | Map resource first | Who the automatic booking is for. Without it, no booking is made. Once crews are built, crews can't be chosen (lookup view, D46). |
| Preferred Start Time | ofs_preferredstarttime | Date and time, time zone independent | Optional | None | — | msdyn_preferredstarttime | Map | Only the time is used, in the preferred resource's time zone (BL16.10). The form shows only a time (Time Only control). Without it, no booking is made. |
| Estimated Duration | ofs_estimatedduration | Whole number, minutes | Optional | None | — | msdyn_estimatedduration | Map | The automatic booking's length. Empty uses the requirement's duration (BL16.10). |
| Pre Booking Flexibility | ofs_prebookingflexibility | Whole number, days | Optional | None | — | msdyn_prebookingflexibility | Map | Days before a booking date the visit may happen: Earliest Date, and the requirement's From Date (BL16.5, BL16.9). |
| Post Booking Flexibility | ofs_postbookingflexibility | Whole number, days | Optional | None | — | msdyn_postbookingflexibility | Map | Days after: Latest Date, and the requirement's To Date. |
| Time Window Start / End | ofs_timewindowstart / ofs_timewindowend | Two date and time columns, time zone independent | Optional | None | — | msdyn_timewindowstart / msdyn_timewindowend | Map | Only the time is used, and the form shows only a time. Information for the dispatcher: work orders and requirements have no time window columns in this version, so it isn't copied. |
| Owner | ownerid | Owner | Yes | Creating user | systemuser / team | ownerid | Resolve | |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Map | An inactive setup has no booking dates that aren't generated yet (BL16.6). |

Field Service columns not included: msdyn_latitude, msdyn_longitude, msdyn_internalflags, msdyn_revision and msdyn_processstartedon.

## C. Relationships

- An agreement has many booking setups, deleted with it (parental).
- A booking setup has many [booking dates](ofs_agreementbookingdate.md), [incidents](ofs_agreementbookingincident.md), [products](ofs_agreementbookingproduct.md), [services](ofs_agreementbookingservice.md) and [service tasks](ofs_agreementbookingservicetask.md), deleted with it (parental). Each child also names the agreement, filled from the setup by a column mapping (BL16.4).
- Work Order Type, Priority and Preferred Resource are lookups. Deleting a referenced type or priority is restricted. Deleting the resource removes the link.

## D. Choices and status values

Work Location uses the requirement's choice: Onsite, Facility, Location Agnostic (D20).

## E. Business logic dependencies

[BL16](../../03-business-logic/bl16-agreements.md): default for Auto Generate Work Order (BL16.3), booking dates from the recurrence (BL16.5–BL16.6), generation timing (BL16.8), work order content (BL16.9), the automatic booking (BL16.10), the recurrence editor (BL16.17).

## F. Design and migration decisions

- Follows Field Service (D17, D22).
- The recurrence is stored in Field Service's format, as the project reads it from Microsoft's published example and the recurrence dialog. The project owner chose not to check it in a Field Service environment (1 December 2026), so check a few setups after migrating ([recurrence format](../../05-custom-architecture/agreements.md#the-recurrence-format)).
- Time Window Start and End are kept so they map to Field Service, though nothing uses them yet.

## G. Open questions

None.

# Field Service Settings

**Design accepted (D41) · project owner · 1 December 2026.**

## A. General information

Company-wide settings for agreements: how far ahead booking dates and work orders are made, and when. One row, created with the starting data and edited in the back-office app's Settings. Display name Field Service Setting (plural Field Service Settings), schema name `ofs_fieldservicesetting`, logical name `ofs_fieldservicesetting`, organization owned, mirroring `msdyn_fieldservicesetting` (D22) with only its agreement columns. [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_fieldservicesetting) · [Field Service settings](https://learn.microsoft.com/en-us/dynamics365/field-service/configure-default-settings)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Field Service Settings | ofs_fieldservicesettingid | GUID | Yes | Generated | — | msdyn_fieldservicesettingid | Not migrated | |
| Name | ofs_name | Text, 100, primary name | Yes | "Field Service Settings" | — | msdyn_name | Not migrated | |
| Generate Booking Dates X Months In Advance | ofs_generatebookingdatesxmonthsinadvance | Whole number, months, 1 to 60 | Yes | 12 | — | msdyn_generatebookingdatesxmonthsinadvance | Set by hand | How far ahead an active agreement's booking dates are kept (BL16.5, BL16.8). |
| Generate Agreement WO X Days In Advance | ofs_generateagreementwoxdaysinadvance | Whole number, days, 0 to 365 | Optional | 7 | — | msdyn_generateagreementwoxdaysinadvance | Set by hand | How many days before a booking date its work order is generated, unless the booking setup says otherwise. Empty means 7, as in Field Service (BL16.8). |
| Agreement Record Generation Timing | ofs_agreementrecordgeneration | Date and time, time zone independent | Optional | 02:00 | — | msdyn_agreementrecordgeneration | Set by hand | Only the time is used, and the form shows only a time: when work orders are generated each day, in each agreement owner's time zone, unless the agreement says otherwise. Empty means midnight (BL16.8). |
| Auto Generate WO for Agreement Booking | ofs_autogeneratewoforagreementbooking | Yes/No | Yes | Yes | — | msdyn_autogeneratewoforagreementbooking | Set by hand | The starting value of Auto Generate Work Order on new booking setups (BL16.3). |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Not migrated | |

Field Service columns not included: every column that isn't about agreements, among them the Inspection tab's analytics settings (the analysis rows are written by a plugin as soon as an inspection is completed or corrected, [BL17.10](../../03-business-logic/bl17-inspections.md)), and these agreement columns: msdyn_agreementprefix (deprecated by Microsoft) and msdyn_agreementstartingnumber (the agreement number is an autonumber column), and the invoice columns msdyn_generateagreementinvoicesxdaysinadvance and msdyn_generateinvoicedatesxmonthsinadvance (no agreement invoices in this version, D41).

## C. Relationships

None.

## D. Choices and status values

None.

## E. Business logic dependencies

[BL16](../../03-business-logic/bl16-agreements.md): booking dates (BL16.5, BL16.8), generation timing (BL16.8), the default for new booking setups (BL16.3). If the row is missing, the defaults above are used.

## F. Design and migration decisions

- Field Service keeps these settings in its Field Service Settings table, so ours mirrors it, with only the agreement columns (D41). Booking Setup Metadata stays for scheduling settings (D31).
- Organization owned, like a configuration row: everyone reads it, administrators change it.
- **Migration:** not imported. Set the destination's Field Service Settings by hand.

## G. Open questions

None.

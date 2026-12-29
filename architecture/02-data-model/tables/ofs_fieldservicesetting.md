# Field Service Settings

**Design accepted (D41) · project owner · 1 December 2026. Geocoding, travel and planning columns added (D52) · 17 December 2026. Azure Maps Drive Times added (D52) · 28 December 2026.**

## A. General information

Company-wide settings for agreements: how far ahead booking dates and work orders are made, and when; and, since D52, geocoding, the travel estimate, whether jobs can be assigned or opened for pickup, and the status Start now sets. One row, created with the starting data and edited in the back-office app's Settings. Display name Field Service Setting (plural Field Service Settings), schema name `ofs_fieldservicesetting`, logical name `ofs_fieldservicesetting`, organization owned, mirroring `msdyn_fieldservicesetting` (D22) with only its agreement columns. [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_fieldservicesetting) · [Field Service settings](https://learn.microsoft.com/en-us/dynamics365/field-service/configure-default-settings)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Field Service Settings | ofs_fieldservicesettingid | GUID | Yes | Generated | — | msdyn_fieldservicesettingid | Not migrated | |
| Name | ofs_name | Text, 100, primary name | Yes | "Field Service Settings" | — | msdyn_name | Not migrated | |
| Generate Booking Dates X Months In Advance | ofs_generatebookingdatesxmonthsinadvance | Whole number, months, 1 to 60 | Yes | 12 | — | msdyn_generatebookingdatesxmonthsinadvance | Set by hand | How far ahead an active agreement's booking dates are kept (BL16.5, BL16.8). |
| Generate Agreement WO X Days In Advance | ofs_generateagreementwoxdaysinadvance | Whole number, days, 0 to 365 | Optional | 7 | — | msdyn_generateagreementwoxdaysinadvance | Set by hand | How many days before a booking date its work order is generated, unless the booking setup says otherwise. Empty means 7, as in Field Service (BL16.8). |
| Agreement Record Generation Timing | ofs_agreementrecordgeneration | Date and time, time zone independent | Optional | 02:00 | — | msdyn_agreementrecordgeneration | Set by hand | Only the time is used, and the form shows only a time: when work orders are generated each day, in each agreement owner's time zone, unless the agreement says otherwise. Empty means midnight (BL16.8). |
| Auto Generate WO for Agreement Booking | ofs_autogeneratewoforagreementbooking | Yes/No | Yes | Yes | — | msdyn_autogeneratewoforagreementbooking | Set by hand | The starting value of Auto Generate Work Order on new booking setups (BL16.3). |
| Auto Geo Code Addresses | ofs_autogeocodeaddresses | Yes/No | Optional | No; empty counts as No | — | msdyn_autogeocodeaddresses | Set by hand | Looks up the coordinates of changed addresses through the company's Azure Maps account (D52, [BL21.10](../../03-business-logic/bl21-flexible-planning.md)). |
| Azure Maps Key | ofs_azuremapskey | Text, 200, secured column | Optional | None | — | — (D52; Field Service keeps its map key on Scheduling Parameters) | Not migrated | Only administrators given the *Open Field Service - Maps Key* column security profile read or change it. Used by the server only, never sent to a browser or phone. |
| Calculate Travel | ofs_calculatetravel | Yes/No | Optional | No; empty counts as No | — | — (D52; Field Service's Connect to Maps is on Scheduling Parameters) | Set by hand | Turns the travel estimate on everywhere: the board, the technician app and the suggested order ([BL21.11](../../03-business-logic/bl21-flexible-planning.md)). Off, nothing shows or counts travel. |
| Azure Maps Drive Times | ofs_azuremapsdrivetimes | Yes/No | Optional | No; empty counts as No | — | — (D52; Field Service always uses its map service) | Set by hand | Yes: the drive to each new or changed visit comes from Azure Maps, by road and with traffic, and is saved on the booking ([BL21.19](../../03-business-logic/bl21-flexible-planning.md)). Azure charges for routes after the free ones each month. Needs Calculate Travel and the key. |
| Detour Factor | ofs_traveldetourfactor | Decimal, 2 decimals, 1 to 3 | Optional | 1.3 when empty | — | — (D52) | Set by hand | Road distance ÷ straight-line distance. |
| Start-up Minutes | ofs_travelstartupminutes | Whole number, minutes, 0 to 120 | Optional | 5 when empty | — | — (D52) | Set by hand | Added to every trip, to park and get going. |
| Speed for the First 10 km | ofs_travelspeednear | Whole number, km/h, 5 to 200 | Optional | 40 when empty | — | — (D52) | Set by hand | |
| Speed After That | ofs_travelspeedfar | Whole number, km/h, 5 to 200 | Optional | 90 when empty | — | — (D52) | Set by hand | |
| Allowance for Jobs Without a Location | ofs_travelallowance | Whole number, minutes, 0 to 480 | Optional | 30 when empty | — | — (D52) | Set by hand | Travel counted before a job whose location isn't known. |
| Assigned Jobs and Pickup | ofs_assignedjobsandpickup | Yes/No | Optional | No; empty counts as No | — | — (D52) | Set by hand | Yes: jobs can be assigned to a technician, who picks the time, or opened for pickup ([BL21.14](../../03-business-logic/bl21-flexible-planning.md)). No: the board, its lists and the technician app work with bookings only, as in Field Service. Turning it off gives every assigned or pickup job back to the office. |
| Start Now Status | ofs_startnowstatus | Lookup | Optional | Traveling | Booking Status | — (D52) | Set by hand | The booking status a visit gets when the technician presses Start now in the app ([BL21.15](../../03-business-logic/bl21-flexible-planning.md)). Empty: the In Progress status. |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Not migrated | |

Field Service columns not included: every column that isn't about agreements, among them the Inspection tab's analytics settings (the analysis rows are written by a plugin as soon as an inspection is completed or corrected, [BL17.10](../../03-business-logic/bl17-inspections.md)), and these agreement columns: msdyn_agreementprefix (deprecated by Microsoft) and msdyn_agreementstartingnumber (the agreement number is an autonumber column), and the invoice columns msdyn_generateagreementinvoicesxdaysinadvance and msdyn_generateinvoicedatesxmonthsinadvance (no agreement invoices in this version, D41).

## C. Relationships

| Relationship | Type | Related table | Delete behaviour |
| --- | --- | --- | --- |
| Start Now Status | N:1 | Booking Status | Restrict: a status a setting uses can't be deleted |

## D. Choices and status values

None.

## E. Business logic dependencies

[BL16](../../03-business-logic/bl16-agreements.md): booking dates (BL16.5, BL16.8), generation timing (BL16.8), the default for new booking setups (BL16.3). [BL21](../../03-business-logic/bl21-flexible-planning.md): geocoding (BL21.10), the travel estimate (BL21.11), drive times from Azure Maps (BL21.19), assigned jobs and pickup on or off (BL21.14) and Start now (BL21.15). If the row is missing, the defaults above are used, and geocoding and travel are off.

## F. Design and migration decisions

- Field Service keeps these settings in its Field Service Settings table, so ours mirrors it, with only the agreement columns (D41). Booking Setup Metadata stays for scheduling settings (D31).
- D52 adds geocoding and travel here, so a company finds all its settings in one place. Field Service keeps its map settings on Scheduling Parameters, which this project doesn't have. The Azure Maps key is in a secured column rather than Azure Key Vault, because plugins can't read Key Vault secrets through environment variables (only flows can).
- Organization owned, like a configuration row: everyone reads it, administrators change it.
- **Migration:** not imported. Set the destination's Field Service Settings by hand.

## G. Open questions

None.

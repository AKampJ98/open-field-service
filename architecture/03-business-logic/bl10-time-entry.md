# BL10 · Time entries

**Purpose.** Record who worked how long on which visit, simply.

**Accepted by the project owner on 25 November 2026.** Time entries are only ever entered by people, and the owner is whoever creates the entry.

## Field Service behavior

- Technicians create time entries from the mobile app menu to track time on work orders, breaks and travel. [Mobile app](https://learn.microsoft.com/en-us/dynamics365/field-service/mobile/get-work-done-mobile-app)
- Field Service can also generate time entries from booking timestamps, controlled by the "Time Entry Generation Strategy" setting. Empty or Manual means manual entry only. [Field Service settings](https://learn.microsoft.com/en-us/dynamics365/field-service/configure-default-settings)

## Rules

"Time entry calculation" means only BL10.1–BL10.2.

| # | Trigger | Result | Built with |
| --- | --- | --- | --- |
| BL10.1 | Start and End entered | Duration = End minus Start, in minutes. End must be after Start. | **Form script** on the time entry form. Works offline. |
| BL10.2 | Start and Duration entered without End | End = Start plus Duration. | **Form script** (same script). |
| BL10.3 | Entry created from a booking | Bookable Resource, Work Order and Description come from the booking. The owner is whoever creates the entry. **Changed 25 November 2026.** | **Config:** column mappings on the booking-to-time-entry relationship. Microsoft doesn't say whether mappings work offline, so check it in the build. If they don't, the form script fills them instead. Owner: platform default, nothing to build. |
| BL10.4 | Entry created elsewhere | Bookable Resource defaults to the current user's resource. | **Form script** (same script): finds the resource linked to the current user. Works offline, because the user's own resource is in the offline profile. |
| BL10.5 | Entry Status | Plain field, default Draft. Nothing reads or changes it. | **Config:** default value. |
| BL10.6 | Always | Time entries are only entered by people: no automatic creation and no overlap check (D16). This matches Field Service with the Manual strategy. | Nothing to build. |

## Open questions

None. Technicians can still edit their entries after the work order is completed ([Time Entry](../02-data-model/tables/ofs_timeentry.md)).

# BL13 · Availability

**Purpose.** Work out when each resource works and when they are free, for the schedule board and its suggestions.

**Accepted by the project owner on 27 November 2026 (D03).** The design, with examples, is in [work hours and availability](../05-custom-architecture/work-hours.md).

## Field Service behavior

- Each resource has working hours in the time zone of its calendar, set on its Work Hours tab or copied from a work hour template to at most 25 resources at a time. [Resource work hours](https://learn.microsoft.com/en-us/dynamics365/field-service/set-up-bookable-resources) · [Work hour templates](https://learn.microsoft.com/en-us/dynamics365/field-service/calendar-resource)
- A time off request blocks its time frame. Approval is optional for each resource. [Time off requests](https://learn.microsoft.com/en-us/dynamics365/field-service/submit-approve-time-off-requests)
- Each schedule board tab has its own time zone and applies the daylight-saving rules for each booking's date. [Scheduling across time zones](https://learn.microsoft.com/en-us/dynamics365/field-service/schedule-timezone-agnostic)
- Manual booking may ignore availability. [Manual scheduling](https://learn.microsoft.com/en-us/dynamics365/common-scheduler/schedule-board-manual-scheduling)

## Rules

"Availability code" means one shared piece of code used by the schedule board, the work hours editor and the resource work hours calendar, so all three agree (D04). It runs in the browser, stores nothing and has no plugin or flow.

| # | Trigger | Result | Built with |
| --- | --- | --- | --- |
| BL13.1 | A resource on a date | The active [Work Hour Assignment](../02-data-model/tables/ofs_workhourassignment.md) whose dates include the date gives the template. If several do, the latest Start Date wins, and between equal Start Dates the one created last wins. With no assignment, the resource has no working hours but can still be booked (D09). | **Availability code.** Nothing is checked when an assignment is saved. |
| BL13.2 | A template on a date | Cycle day = days since Cycle Start, counted round the cycle of Repeats Every days, plus 1. Dates before Cycle Start count backwards. | **Availability code.** |
| BL13.3 | The cycle day | Every active [Calendar Rule](../02-data-model/tables/ofs_calendarrule.md) whose day range includes the cycle day gives a block from Start Time to End Time. An empty End Day means Start Day only, and an End Day lower than Start Day wraps past the end of the cycle. Day numbers above Repeats Every are ignored. If End Time is the same as or earlier than Start Time, the block ends the next day, and a block belongs to the day it starts on. Overlapping blocks merge, and gaps are breaks. | **Availability code.** |
| BL13.4 | Turning local times into moments | Blocks, time off and closures are clock times in the resource's local time. They become real moments using the resource's Time Zone and that date's daylight-saving rules. A local time that doesn't exist that night moves forward one hour, and a repeated hour uses the first occurrence. | **Availability code**, with the browser's time zone data and a fixed table that translates Dataverse time zone codes. Time off and closures are **Config**: date and time columns set to time zone independent, so no code converts them on forms. |
| BL13.5 | Business closures | Active closures in the template's [Business Closure Calendar](../02-data-model/tables/ofs_businessclosurecalendar.md) remove working time. A template with no calendar is not closed by holidays. | **Availability code.** |
| BL13.6 | Time off | The resource's active [Time Off Requests](../02-data-model/tables/ofs_timeoffrequest.md) remove working time as soon as they are saved, with no approval. Deactivating a request withdraws it. | **Availability code.** |
| BL13.7 | Bookings | The resource's bookings take up time, except bookings whose status counts as Canceled. Overlapping bookings show the resource as overbooked. | **Availability code.** |
| BL13.8 | Free time | Free time = working blocks − closures − time off − bookings. A booking that ends at 10:00 leaves 10:00 free for the next visit. | **Availability code.** |
| BL13.9 | Saving a booking | Availability never rejects a booking or asks for confirmation (D09). The board shows any part outside working hours and any overlap. | Nothing to build on the form or the server. Board display: **schedule board code**. |
| BL13.10 | Showing the board | The board shows everything in one time zone, by default the dispatcher's own (BL15.14). A resource's hours appear converted, so London 08:00–16:00 shows as 09:00–17:00 on a Copenhagen board. | **Schedule board code** ([BL15](bl15-schedule-board.md)). |
| BL13.11 | Find availability | The board shows only resources with free time that fits the requirement's remaining duration, and lights up those slots, as a filter that can be removed ([BL15](bl15-schedule-board.md), BL15.11). | **Schedule board code.** |
| BL13.12 | A template, rule, assignment, closure or time off changes | Availability changes at once for every affected resource. Bookings never move. Those now outside working hours are shown, not changed (D09). | Nothing to build: nothing is stored. |
| BL13.13 | Saving in the work hours editor | The editor writes the template's Calendar Rule rows. Neighbouring days with the same hours become one row, with a name such as "Day 1–5 08:00–16:00". Changes made in the editor save themselves a moment later; Save on the top bar saves at once. While Repeats Every is changed on the form but not saved, only Save writes the rules. | **PCF control**, the work hours editor on the template form. |
| BL13.14 | Creating time off | Technicians create their own in the technician app, also offline. The Resource lookup lists only their own resource. Dispatchers and administrators create and change anyone's. | **Config:** a lookup view filtered on "User equals current user", the security roles and the offline profile. |

## Edge cases

- **Night shifts:** a 22:00–06:00 shift on the last cycle day carries into Day 1 of the next cycle.
- **Daylight saving:** a 22:00–06:00 shift is 7 hours on the night the clocks go forward and 9 hours on the night they go back.
- **Different clock-change dates:** between a European board and a resource in New York, the offset changes for about three weeks in March and one week in autumn.
- **Equipment 24/7:** one rule, Day 1 00:00–00:00, repeating every day.

## Differences from Field Service

- **Linked templates:** resources follow a template through dated assignments, instead of receiving a copy.
- **Any cycle length:** cycles of any number of days, so rotations need no workarounds.
- **Several closure calendars:** one per country or unit, chosen on the template.
- **Time off and closures in local time:** they are kept in the resource's local time instead of being converted for each viewer.
- **Left out:** capacity, splits and time-off approval are not included.

## Open questions

None.

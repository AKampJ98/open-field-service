# Work hours and availability

**Accepted (D03) · project owner · 27 November 2026.** Work hours say when a resource normally works. Availability is what is left after holidays, time off and bookings. Under D09, availability guides the schedule board and its suggestions but never blocks a booking. The rules are in [BL13](../03-business-logic/bl13-availability.md).

## Why not the platform calendar

Field Service keeps each resource's hours in the platform's `calendar` and `calendarrule` tables. Microsoft says calendar rules can't be read or written directly through the API and can't be used on forms. Field Service edits them with its own work hours control, which comes with Dynamics 365. Using them would mean writing our own calendar editor plus special code. Instead, six project tables keep the same ideas (a repeating pattern, time off and business closures) in columns you can see and edit. [calendarrule reference](https://learn.microsoft.com/en-us/power-apps/developer/data-platform/reference/entities/calendarrule) · [Calendar entities](https://learn.microsoft.com/en-us/dynamics365/customerengagement/on-premises/developer/calendar-entities) · [Resource work hours](https://learn.microsoft.com/en-us/dynamics365/field-service/set-up-bookable-resources)

## Tables

| Table | What it holds | Field Service counterpart |
| --- | --- | --- |
| [Work Hour Template](../02-data-model/tables/ofs_workhourtemplate.md) | A named pattern that repeats every N days from a Cycle Start, and its holiday calendar | msdyn_workhourtemplate, but linked instead of copied |
| [Calendar Rule](../02-data-model/tables/ofs_calendarrule.md) | One block of working time: cycle days Start Day to End Day, Start Time to End Time | calendarrule, simplified |
| [Work Hour Assignment](../02-data-model/tables/ofs_workhourassignment.md) | Which template a resource follows, from a date and optionally until a date | None: a resource has one calendar |
| [Time Off Request](../02-data-model/tables/ofs_timeoffrequest.md) | Time a resource is away, whole days or hours, with no approval | msdyn_timeoffrequest |
| [Business Closure Calendar](../02-data-model/tables/ofs_businessclosurecalendar.md) | A holiday list, usually one per country or unit | The organization's business closure calendar (one only) |
| [Business Closure](../02-data-model/tables/ofs_businessclosure.md) | One holiday or closure, whole or part days | Business closures |

Not included: capacity and splits (overlaps are always allowed, D09), break types, time-off approval, and the template's Template Resource and Calendar columns.

## How a date gets its hours

1. **Which template:** the resource's active assignment that covers the date. If several do, the one with the latest Start Date wins.
2. **Which cycle day:** count the days since the template's Cycle Start, going round the cycle. With a 28-day cycle starting 7 Jan, 4 Feb is Day 1 again.
3. **Which blocks:** every rule whose day range includes that day gives one block, in the resource's local time.
   - If End Time is the same as or earlier than Start Time, the block ends the next day. 22:00–06:00 is a night shift and 07:00–07:00 is 24 hours. A block belongs to the day it starts on.
   - A break is the gap between two rows. Overlapping rows merge.
   - If End Day is lower than Start Day, the range wraps past the end of the cycle. Day numbers above Repeats Every are ignored.
4. **What is taken away:** closures in the template's closure calendar, the resource's time off, and the resource's bookings, except canceled ones. What is left is free time.

## Examples

| Pattern | Repeats every | Cycle Start | Rules |
| --- | --- | --- | --- |
| Standard week with lunch | 7 | Mon 5 Jan 2026 | Day 1–5 08:00–12:00 · Day 1–5 12:30–16:00 |
| Short Friday | 7 | Mon 5 Jan 2026 | Day 1–4 08:00–16:00 · Day 5 08:00–14:00 |
| Every other Friday off | 14 | Mon 5 Jan 2026 | Day 1–5 08:00–16:00 · Day 8–11 08:00–16:00 |
| Offshore: Wednesday to Wednesday two weeks later, then off Thursday to Tuesday | 28 | Wed 7 Jan 2026 | Day 1–15 07:00–19:00 |
| The crew that takes over | 28 | Wed 21 Jan 2026 | Day 1–15 07:00–19:00 |
| Offshore with shorter travel days | 28 | Wed 7 Jan 2026 | Day 1 12:00–19:00 · Day 2–14 07:00–19:00 · Day 15 07:00–12:00 |
| 4 days on, 4 off | 8 | First day on | Day 1–4 07:00–19:00 |
| Night shift | 7 | A Monday | Day 1–5 22:00–06:00 |
| 24 hours on, 48 off | 3 | First day on | Day 1 07:00–07:00 |
| Equipment 24/7 | 1 | Any date | Day 1 00:00–00:00 |

### Record by record: 4 days on, 4 off

| Record | Values |
| --- | --- |
| Work Hour Template | Name "4 on / 4 off, day shift" · Repeats Every 8 · Cycle Start Thu 1 Jan 2026 · Business Closure Calendar empty, because the crew works on holidays |
| Calendar Rule | Start Day 1 · End Day 4 · Start Time 07:00 · End Time 19:00 |
| Work Hour Assignment, one per person | Resource Anna Berg · this template · Start Date 1 Jan 2026 · End Date empty |

Result: Thu 1 – Sun 4 Jan work 07:00–19:00, Mon 5 – Thu 8 Jan off, Fri 9 – Mon 12 Jan work, Tue 13 – Fri 16 Jan off, and Sat 17 Jan is Day 1 again.

### Record by record: every other Friday off

| Record | Values |
| --- | --- |
| Work Hour Template | Name "Standard week DK, every other Friday off" · Repeats Every 14 · Cycle Start Mon 5 Jan 2026 · Business Closure Calendar "Denmark" |
| Calendar Rule 1 | Start Day 1 · End Day 5 · 08:00–16:00 |
| Calendar Rule 2 | Start Day 8 · End Day 11 · 08:00–16:00 |
| Work Hour Assignment | Resource Ben Holm · this template · Start Date 5 Jan 2026 · End Date empty |
| Business Closure Calendar, created once and shared | Name "Denmark" |
| Business Closures in it | "Easter 2026", 2 Apr 00:00 – 7 Apr 00:00 · "Christmas 2026", 24 Dec 00:00 – 27 Dec 00:00 |

Result: Fridays 9 and 23 Jan are worked, Fridays 16 and 30 Jan are off, and 2–6 April is closed. That is 72 hours per cycle, or 36 per week.

## Holidays across countries and units

Each template points to one Business Closure Calendar, such as "Denmark" or "UK", or to none.
- **One country:** one calendar and about a dozen rows a year, the same effort as Field Service's single list.
- **Several countries:** each country's holidays are entered once and apply to everyone on that country's templates. In Field Service, holidays that differ by country go into each resource's own work hours.
- **Crews that work holidays:** offshore and 24/7 templates have no calendar, so holidays don't close them.
- **Dispatchers:** they never think about holidays. Picking "Standard week DK" includes them.
- **Branch shutdowns:** a shutdown on top of national holidays goes in as time off, or as a branch calendar that repeats the national holidays.

## Time zones

| What | Column behaviour | Who sees what |
| --- | --- | --- |
| Bookings, time entries | Date and time, User Local, as in Field Service | Stored as a moment and shown in each user's own time zone, which comes from their Dataverse personal settings, not the phone's location |
| Work hours | Clock times on the template | The resource's local time, from the resource's Time Zone |
| Time off, closures | Date and time, Time zone independent | The resource's local time, shown exactly as typed to everyone |
| [Schedule board](schedule-board.md) | One time zone for the board, by default the dispatcher's own, as on a Field Service board tab | Everything converted into that time zone |

**Standard, nothing to build:**
- Dataverse's User Local conversion.
- The resource's Time Zone column and its picker.
- The time zone independent and date only column settings.
- Each user's personal time zone.

**Built once:** the shared availability code turns local clock times into real moments, using the resource's Time Zone and that date's daylight-saving rules. It also shows bookings in the board's time zone. It uses the browser's time zone data and a fixed table that translates Dataverse time zone codes. Field Service does the same inside its own board.

**Example: a dispatcher in Copenhagen and a technician in London.**
- The technician's 08:00–16:00 shows as 09:00–17:00 on the dispatcher's board.
- A booking at 10:00 Copenhagen time shows as 09:00 in the technician's app.
- The technician's vacation from 3 to 7 August shows as 3–7 August for everyone.
- With a technician in New York, the board shows their hours one hour different for about three weeks in March, because the US changes its clocks earlier than Europe. That is correct, and Field Service shows it the same way. [Scheduling across time zones](https://learn.microsoft.com/en-us/dynamics365/field-service/schedule-timezone-agnostic)

**Compared with Field Service:**
- Field Service converts time off for each viewer, so dates entered from another time zone can shift. This is the same cause as the known Project Operations problem with approvers in other time zones, for which Microsoft added a time zone independent option.
- Field Service has a time zone on the resource and another on its work hours. Here each resource has one.
- The one thing that stays the same is that each user's personal time zone must be right. A wrong setting is still the most common reason a job shows at the wrong time.

## Work hours editor

A PCF control on the template form. Users edit the pattern visually, not rule rows.

```
Repeats every 14 days · Day 1 is Mon 2026-01-05         All changes saved  [Calendar view] [Save]
Select days: (All) (Weekdays) (Weekend) (None)

☐ Day        0     6     12    18    24
☐ Day  1  Mon  │········████████········│  08:00–16:00
☐ Day  2  Tue  │········████████········│  08:00–16:00
☐ Day  3  Wed  │········████████········│  08:00–16:00
☐ Day  4  Thu  │········████████········│  08:00–16:00
☐ Day  5  Fri  │········████████········│  08:00–16:00
☐ Day  6  Sat  │························│  off
☐ Day  7  Sun  │························│  off
☐ Day  8  Mon  │········████████········│  08:00–16:00
☐ Day  9  Tue  │········████████········│  08:00–16:00
☐ Day 10  Wed  │········████████········│  08:00–16:00
☐ Day 11  Thu  │········████████········│  08:00–16:00
☑ Day 12  Fri  │························│  off
☐ Day 13  Sat  │························│  off
☐ Day 14  Sun  │························│  off

1 day selected  Start [08:00]  End [16:00]  [Set hours] [Set as off]
72 h per cycle · 36 h per week
```

- **Selecting days:** tick the days on the left (shift-click for a range), tick the header box for all, or use the quick picks All, Weekdays, Weekend and None. Ticked days are highlighted, and the bar under the grid turns blue and says how many are selected. With none ticked, the bar points to the checkboxes.
- **Setting hours:** drag across a day to draw a block in 15-minute steps, or type Start and End and click Set hours for the ticked days. Set as off clears them.
- **Changing hours:** drag a block's edge to change it. A click selects a block; its × button, or the Delete key, deletes it. A click no longer deletes (changed 1 December 2026, project owner's review).
- **Weekday labels:** taken from Cycle Start, so Day 1–15 is easy to check. When the cycle isn't a whole number of weeks, the labels show the first cycle's dates.
- **Repeats Every:** changing it adds or removes days.
- **Saving:** writes the Calendar Rule rows. Neighbouring days with the same hours become one row and get a name such as "Day 1–5 08:00–16:00" (BL13.13). Changes made in the editor save themselves 1.5 seconds after the last one, and Save on the top bar saves at once. When Repeats Every has been changed on the form but the template isn't saved yet, only Save writes the rules, so rules aren't removed for a cycle length that may still be undone.
- **Calendar view:** a switch shows the pattern on real dates for the coming weeks, including closures.

## Resource work hours calendar

A read-only PCF control on the resource form's Work Hours tab. It shows one month at a time in the resource's local time, from the 1st, whatever day of the week that is: days outside the month stay empty. ‹ and › move a month, and This month goes back. Changed at the project owner's request on 1 December 2026, to make it easier to scan:
- **Each day has its date,** and today's date is filled in blue. The first column has the ISO week number.
- **Each kind of day has a colour,** explained in a legend under the calendar: working (light blue), not working (white), closed (grey stripes), time off (amber stripes) and no assignment (light grey).
- **Part of a working day closed or off** gets a coloured edge, and the text says when: "08–10, 12–16 · Time off 10–12". The names of closures and time off are in the tooltip, with the full date, the template and the cycle day.
- **One line per day.** Longer text ends in "…" and shows in full on hover, so every row has the same height.
- **Hours per week and for the month.** When closures or time off cut the hours, the template's hours show too, in amber: "18.5 of 27.8".
- The Template column names the template each week follows.

Here Anna moves from Offshore A to Standard week DK on 1 April. April 2026, with weeks from Monday:

| Week | Mon | Tue | Wed | Thu | Fri | Sat | Sun | Hours | Template |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 14 | | | 1 · 08–16 | 2 · Closed: Easter | 3 · Closed: Easter | 4 · off | 5 · off | 8 of 24 | Standard week DK |
| 15 | 6 · Closed: Easter | 7 · 08–16 | 8 · 08–16 | 9 · 08–10, 12–16 · Time off 10–12 | 10 · 08–16 | 11 · off | 12 · off | 30 of 40 | Standard week DK |

"8 of 24" in week 14 counts only the days in April: Wednesday 1 April is the first day on Standard week DK, and Easter closes Thursday and Friday.

Below it are standard subgrids for the resource's assignments and time off, each with a quick-create form.

Both controls use the same availability code as the schedule board, so the editor, the calendar and the board always agree (D04). They read and write normal rows, so imports and the CLI still work. Both are exceptions to screen rule SR03, like the board.

## Day-to-day management

| Task | What to do |
| --- | --- |
| New technician | Add an assignment to the right template |
| Everyone's hours change | Edit the template once |
| Technician changes pattern on a date | Add an assignment from that date |
| Temporary rotation | Add an assignment with an End Date |
| Holidays | Add the year's closures to each closure calendar |
| Vacation, sickness, a doctor's visit | Add one time off request, or the technician adds it in the app |
| Extra hours on one day | Book them. The board shows the part outside working hours (D09). |

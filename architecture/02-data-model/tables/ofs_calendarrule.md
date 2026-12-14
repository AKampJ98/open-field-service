# Calendar Rule

**Design accepted (D03) · project owner · 27 November 2026.**

## A. General information

One block of working time in a [Work Hour Template](ofs_workhourtemplate.md)'s cycle. It runs on cycle days Start Day to End Day, from Start Time to End Time, in the resource's local time. Schema name `ofs_CalendarRule`, logical name `ofs_calendarrule`, user/team owned through its template (parental). It is a simpler version of the platform's `calendarrule` (D22).

Microsoft's platform table can't be read or written directly through the API and can't be used on forms, which is why Field Service edits it with its own control (D03). Users don't edit these rows by hand: the [work hours editor](../../05-custom-architecture/work-hours.md#work-hours-editor) writes them (BL13.13). [calendarrule reference](https://learn.microsoft.com/en-us/power-apps/developer/data-platform/reference/entities/calendarrule) · [Calendar entities](https://learn.microsoft.com/en-us/dynamics365/customerengagement/on-premises/developer/calendar-entities)

## B. Field definitions

Work hours are not migrated, so there is no migration column (project owner, 27 November 2026).

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Calendar Rule | ofs_calendarruleid | GUID | Yes | Generated | — | calendarruleid | |
| Name | ofs_name | Text, 100, primary name | Optional | Filled by the editor, such as "Day 1–5 08:00–16:00" | — | name | Label shown in views. |
| Work Hour Template | ofs_workhourtemplate | Lookup | Yes | The template being edited | ofs_workhourtemplate | calendarid | Parental. |
| Start Day | ofs_startday | Whole number, 1–365 | Yes | 1 | — | None. Approved project column (D03, D21). Field Service uses a recurrence pattern (pattern). | First cycle day of the block. |
| End Day | ofs_endday | Whole number, 1–365 | Optional | None | — | None. Approved project column (D03, D21). | Last cycle day. Empty means Start Day only. A value lower than Start Day wraps past the end of the cycle. |
| Start Time | ofs_starttime | Choice: Time of Day | Yes | 08:00 | — | None. The platform rule holds a start time and a duration in minutes (starttime, duration). | The resource's local time. |
| End Time | ofs_endtime | Choice: Time of Day | Yes | 16:00 | — | None, see Start Time. | If it is the same as or earlier than Start Time, the block ends the next day. |
| Owner | ownerid | Owner | Yes | The template's owner | systemuser / team | — | Follows the template (parental). |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Inactive rows don't count. |

Platform columns not used:
- pattern and rank: the cycle replaces recurrence patterns.
- innercalendarid, timecode, subcode, effort, extentcode, groupdesignator, isselected, issimple, isvaried, ismodified, offset and description.
- effectiveintervalstart and effectiveintervalend: dates now live on the [Work Hour Assignment](ofs_workhourassignment.md) (D03).
- timezonecode: the resource's Time Zone is used.

## C. Relationships

Many rules belong to one template. They are deleted and reassigned with it (parental).

## D. Choices and status values

**Time of Day** is a global choice, `ofs_timeofday`, used by Start Time and End Time. It has 96 labels, from 00:00 to 23:45 in 15-minute steps. It is not a Field Service choice, so its labels are our own (D03, D21).

The values use the project publisher's option-value prefix (D20). Each value is the prefix times 10,000 plus the minutes after midnight, so 08:00 is the prefix followed by 0480. That lets the code read the minutes directly.

## E. Business logic dependencies

How the rows are read is in [BL13](../../03-business-logic/bl13-availability.md):
- Each row gives a block on every date whose cycle day falls in its day range (BL13.2–BL13.3).
- Overlapping rows merge, and a break is the gap between two rows.
- Day numbers above the template's Repeats Every are ignored.

No checks run when a row is saved. The ranges are column settings.

## F. Design decisions

Field Service's work hours editor is built around the week, which is why rotations are hard to set up there. A cycle of days covers weekly patterns and rotations with the same four columns (D03).

## G. Open questions

None.

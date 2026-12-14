# Business Closure

**Design accepted (D03) · project owner · 27 November 2026.**

## A. General information

One holiday or closure in a [Business Closure Calendar](ofs_businessclosurecalendar.md), such as "Christmas Day 2026". It can be whole days or part of a day. Schema name `ofs_BusinessClosure`, logical name `ofs_businessclosure`, user/team owned through its calendar (parental). It is an approved project table (D03, D21).

It mirrors Dynamics 365's business closures, which are stored as rules in the organization's closure calendar. [Business closures](https://learn.microsoft.com/en-us/dynamics365/customer-service/use/set-when-business-closed-csh)

## B. Field definitions

Work hours are not migrated, so there is no migration column (project owner, 27 November 2026).

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Business Closure | ofs_businessclosureid | GUID | Yes | Generated | — | calendarruleid in the organization's closure calendar | |
| Name | ofs_name | Text, 100, primary name | Yes | None | — | name | Such as "Christmas Day 2026". |
| Business Closure Calendar | ofs_businessclosurecalendar | Lookup | Yes | The calendar it is added from | ofs_businessclosurecalendar | None | Parental. |
| Start Time | ofs_starttime | Date and time, Time zone independent | Yes | None | — | starttime | Each resource's local time. A whole day starts at 00:00. |
| End Time | ofs_endtime | Date and time, Time zone independent | Yes | None | — | starttime plus duration | A whole day ends at 00:00 the next day. For a half day, 24 Dec 12:00 to 25 Dec 00:00. |
| Owner | ownerid | Owner | Yes | The calendar's owner | systemuser / team | — | Follows the calendar (parental). |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | — | Inactive closures don't count. |

## C. Relationships

Many closures belong to one calendar.

## D. Choices and status values

None beyond Status.

## E. Business logic dependencies

Each resource is closed at that local time, so 25 Dec 00:00 to 26 Dec 00:00 closes 25 December wherever the resource works (BL13.4–BL13.5). Closures are entered once a year in each calendar. Nothing runs when the record is saved, and nothing checks that End Time is after Start Time.

## F. Design decisions

Date and time, not dates only, so part days such as 24 December from 12:00 are possible (project owner, 27 November 2026).

## G. Open questions

None.

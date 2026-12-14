# Work Hour Template

**Design accepted (D03) · project owner · 27 November 2026.**

## A. General information

A named repeating work pattern, such as "Standard week DK" or "Offshore A". Its [Calendar Rules](ofs_calendarrule.md) say when work happens within the cycle. [Work Hour Assignments](ofs_workhourassignment.md) link resources to it for a period. Schema name `ofs_WorkHourTemplate`, logical name `ofs_workhourtemplate`, user/team owned, mirroring `msdyn_workhourtemplate` (D22).

Field Service copies a template into each resource's own calendar. Here, resources stay linked, so editing the template changes every resource that follows it (D03). The whole design is described in [work hours and availability](../../05-custom-architecture/work-hours.md). [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_workhourtemplate) · [Work hour templates](https://learn.microsoft.com/en-us/dynamics365/field-service/calendar-resource)

## B. Field definitions

Work hours are not migrated, so there is no migration column (project owner, 27 November 2026).

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Work Hour Template | ofs_workhourtemplateid | GUID | Yes | Generated | — | msdyn_workhourtemplateid | |
| Name | ofs_name | Text, 100, primary name | Yes | None | — | msdyn_name | Says what the pattern is, such as "Standard week DK". |
| Description | ofs_description | Text, 200 | Optional | None | — | msdyn_description | |
| Repeats Every (days) | ofs_repeateverydays | Whole number, 1–365 | Yes | 7 | — | None. Approved project column (D03, D21). | Length of the cycle. 7 is a normal week, 14 a two-week pattern, 28 two weeks on and two off. |
| Cycle Start | ofs_cyclestart | Date only | Yes | None | — | None. Approved project column (D03, D21). | The date of Day 1. The cycle repeats forwards and backwards from it. For a normal week, pick a Monday. |
| Business Closure Calendar | ofs_businessclosurecalendar | Lookup | Optional | None | ofs_businessclosurecalendar | None. Approved project column (D03, D21). | The holidays and closures that apply to this pattern. Leave it empty for crews and equipment that work on holidays. |
| Owner | ownerid | Owner | Yes | The creating user | systemuser / team | ownerid | |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Deactivate a template that is no longer used. |

Field Service columns not included: msdyn_bookableresourceid (Template Resource) and msdyn_calendarid (Calendar). Field Service builds a template from a resource's calendar. Ours holds its own [Calendar Rules](ofs_calendarrule.md).

## C. Relationships

- One template has many [Calendar Rules](ofs_calendarrule.md). The relationship is parental, so deleting a template deletes its rules.
- One template has many [Work Hour Assignments](ofs_workhourassignment.md). A template that is assigned can't be deleted; deactivate it instead.
- Many templates can use one [Business Closure Calendar](ofs_businessclosurecalendar.md). A calendar that templates use can't be deleted.

## D. Choices and status values

None beyond Status.

## E. Business logic dependencies

- The template form shows the [work hours editor](../../05-custom-architecture/work-hours.md#work-hours-editor) in place of a rules subgrid. The editor writes the Calendar Rule rows (BL13.13).
- A change applies at once to every resource that follows the template. Bookings never move. Any booking that now falls outside working hours shows that on the board (D09, BL13.12).
- Nothing runs when the record is saved.

## F. Design decisions

Seeded: a "Standard week" template that repeats every 7 days, with Cycle Start Monday 5 January 2026, one rule for Day 1–5 08:00–16:00 and no closure calendar.

## G. Open questions

None.

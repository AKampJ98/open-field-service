# Business Closure Calendar

**Design accepted (D03) · project owner · 27 November 2026.**

## A. General information

A named list of holidays and closures, usually one per country or unit, such as "Denmark". Each [Work Hour Template](ofs_workhourtemplate.md) can use one. Schema name `ofs_BusinessClosureCalendar`, logical name `ofs_businessclosurecalendar`, user/team owned. It is an approved project table (D03, D21).

Dynamics 365 has a single business closure calendar for the whole organization. Here there can be one per country or unit. Templates without one, such as offshore crews and 24/7 equipment, aren't closed by holidays. [Business closures](https://learn.microsoft.com/en-us/dynamics365/customer-service/use/set-when-business-closed-csh)

## B. Field definitions

Work hours are not migrated, so there is no migration column (project owner, 27 November 2026).

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Business Closure Calendar | ofs_businessclosurecalendarid | GUID | Yes | Generated | — | None. Comparable to organization.businessclosurecalendarid. | |
| Name | ofs_name | Text, 100, primary name | Yes | None | — | None | Such as "Denmark" or "UK". |
| Description | ofs_description | Text, 200 | Optional | None | — | None | |
| Owner | ownerid | Owner | Yes | The creating user | systemuser / team | — | |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | — | An inactive calendar closes nothing. |

## C. Relationships

- A calendar has many [Business Closures](ofs_businessclosure.md). They are deleted with it (parental).
- Many templates can use one calendar. A calendar that templates use can't be deleted.

## D. Choices and status values

None beyond Status.

## E. Business logic dependencies

The closures in a template's calendar remove working time for every resource that follows the template (BL13.5). Nothing runs when the record is saved.

## F. Design decisions

One calendar per template. A shutdown for one branch on top of national holidays goes in as time off for those people, or as a branch calendar that repeats the national holidays.

## G. Open questions

None.

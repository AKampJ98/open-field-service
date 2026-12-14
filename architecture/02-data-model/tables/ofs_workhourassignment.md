# Work Hour Assignment

**Design accepted (D03) · project owner · 27 November 2026.**

## A. General information

Says which [Work Hour Template](ofs_workhourtemplate.md) a [Bookable Resource](ofs_bookableresource.md) follows from a date, and optionally until a date. Schema name `ofs_WorkHourAssignment`, logical name `ofs_workhourassignment`, user/team owned.

Field Service has no such table: a resource has one calendar (calendarid). This is an approved project table (D03, D21), so a change can be planned ahead. For example, a technician can move from two weeks on and two off to a normal week on a set date.

## B. Field definitions

Work hours are not migrated, so there is no migration column (project owner, 27 November 2026).

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Work Hour Assignment | ofs_workhourassignmentid | GUID | Yes | Generated | — | None | |
| Name | ofs_name | Text, 100, primary name | Optional | None | — | None | Not needed: views show the resource, template and dates. |
| Resource | ofs_resource | Lookup | Yes | The resource it is added from | ofs_bookableresource | None. Comparable to bookableresource.calendarid. | |
| Work Hour Template | ofs_workhourtemplate | Lookup | Yes | None | ofs_workhourtemplate | None | |
| Start Date | ofs_startdate | Date only | Yes | None | — | None | First day the resource follows the template. |
| End Date | ofs_enddate | Date only | Optional | None | — | None | Last day. Empty means until further notice. |
| Owner | ownerid | Owner | Yes | The creating user | systemuser / team | — | |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | — | Inactive assignments don't count. |

## C. Relationships

- A resource has many assignments. Deleting the resource deletes its assignments.
- A template has many assignments. A template that is assigned can't be deleted.

## D. Choices and status values

None beyond Status.

## E. Business logic dependencies

**Which assignment applies (BL13.1).** On any date, the active assignment whose dates include that date applies. If several do, the one with the latest Start Date wins. Between equal Start Dates, the one created last wins. Overlaps are allowed on purpose, so nothing is checked when a record is saved.

| Situation | Records |
| --- | --- |
| Permanent change | Offshore A from 7 Jan 2026, then Standard week DK from 1 Apr 2026 with no End Date. The later start takes over, so the first row needs no End Date. |
| Temporary change | Standard week DK from 5 Jan 2026 with no End Date, plus Offshore A from 1 Jun to 31 Aug 2026. Standard week DK applies again from 1 September. |
| No assignment | The resource has no working hours but can still be booked (D09). |

**Built with:** configuration, read by the shared availability code ([BL13](../../03-business-logic/bl13-availability.md)).

## F. Design decisions

The rotation's place in its cycle comes from the template's Cycle Start, not from the assignment. A technician who joins crew A mid-cycle follows crew A's days.

## G. Open questions

None.

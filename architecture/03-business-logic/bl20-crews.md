# BL20 · Crews

**Purpose.** Some jobs need a team, such as two installers for a heat pump. The dispatcher books the team in one go, and every member gets the job in their own app, records their own time and completes their own visit.

**Accepted by the project owner on 4 December 2026 (D46). Built the same day.** Simpler than Field Service's crews on purpose. The planner and the board's crew rows are in the [crews design](../05-custom-architecture/crews.md).

## Field Service behavior

- A crew is a bookable resource of type Crew. Its members are Bookable Resource Group rows with a from date and a to date, so membership can change over time. One member can be the leader. [Schedule crews](https://learn.microsoft.com/en-us/dynamics365/field-service/resource-crews) · [Bookable Resource Group reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/bookableresourcegroup)
- Booking a crew creates a booking for the crew and one for each member, through a requirement group. Each member's booking points to the crew in its Crew column. A crew strategy decides whether the leader or every member manages the bookings, and one of the three strategies is marked "not recommended". (Schedule crews)

## How it works

1. An administrator creates a resource of type Crew, such as "Install team 1".
2. The dispatcher puts people on crews for the coming week in the crew planner, by dragging them between crews.
3. On the board, dropping a job on the crew's row books each person on the crew that day. The crew row shows the job as one bar.
4. Each technician sees their own booking, records their own time and sets their own status. The work order is completed when all the bookings are (D34).

## Rules

| # | Trigger | Result | Built with |
| --- | --- | --- | --- |
| BL20.1 | Setting up a crew | A crew is a [bookable resource](../02-data-model/tables/ofs_bookableresource.md) of type Crew, with no user, contact or account. Its members are [Bookable Resource Group](../02-data-model/tables/ofs_bookableresourcegroup.md) rows: Parent Resource is the crew, and only crews can be chosen; Child Resource is the member, and crews can't be chosen. Members are added in the crew planner (BL20.6) or on the crew form's *Crew Members* subgrid. Name is not needed: views show the crew, the member and the dates. | **Config:** the Crew resource type label, and **lookup views** on both lookups, as BL08.1. Imports are not checked. |
| BL20.2 | Who is on a crew on a day | The active rows whose From Date is empty or on or before the day, and whose To Date is empty or on or after it. The day is the day the booking starts, in the crew's time zone (BL13.4). | **Schedule board code** and the **Book Crew** Custom API share the same query. |
| BL20.3 | A crew is booked: dropped on the crew's row, a slot marked or double-clicked on it, Book with a slot on it selected, or a Find availability slot chosen for it | One booking per member on the crew that day, all for the same requirement, start and end, each with Crew = the crew, and each following BL05.1. No booking is made for the crew resource itself. All are created together, or none if one fails. A crew with no members that day gets no booking and a message: "No one is on Install team 1 on 5 December." | **Custom API** *Book Crew* (requirement, crew, start, end), called by the board. **Config:** the booking form's resource lookup leaves out crews, so a crew is booked only through Book Crew. |
| BL20.4 | Showing a crew's work | On the crew's row, its members' bookings with Crew = the crew, for the same requirement and start, show as one bar from that start to the latest end. The row expands to show the members who are on the crew on any of the visible days, the leader first. Member rows there are lower than other rows and marked at the left, so they read as part of the crew. They show the person's work but take no new bookings: a requirement dropped there, or empty time marked there, does nothing, and while a requirement is dragged they are striped red with "No booking here: book … on their own row, or the crew on its line". A member's row there is hatched on the days they aren't on the crew, and says so (for example "not Wed, Dec 9", or "1 of 4 days"); the crew's line gives its number of members, or the range when it changes from day to day. **Changed 7 December 2026.** A member's own row shows their booking as usual, marked with the crew. The crew row is working time when every member on the crew that day works (BL13), counting a member with no work hours at all as always working (BL20.7); a day with no members is shaded. The bar isn't a record of its own: it exists while any of its bookings does, so it goes when they are all deleted, or all canceled while canceled bookings are hidden. | **Schedule board code** and the **availability code**. |
| BL20.5 | Changing the crew bar | Dragging it, or its start or end, changes every booking in it by the same amount (BL15.6). Changing its status or canceling it changes every booking in it (BL05.6). Dropping it on another crew's row hands the job over, after a confirmation naming both crews: this crew's bookings in the bar are canceled and the other crew is booked for the new time (BL20.3). Right-click **Update members** books the people now on the crew that day who have no booking in the bar, and cancels the bookings of people no longer on it. Right-click **Delete crew job** deletes every booking in the bar after a confirmation that names the people, as Delete booking does for one booking (BL15.8): only roles that may delete bookings can, and a booking that time entries point to stays, to be canceled instead. **Added 7 December 2026.** If a save fails, the board lists what failed, as BL15.7. | **Schedule board code**, with Book Crew for new bookings. |
| BL20.6 | Changing a member's own booking | Dragging, resizing, reassigning or canceling a booking on a member's row changes only that booking, for example when one person leaves early. A booking reassigned to someone else keeps its Crew, so it stays in the crew bar. While dragging, the board shows where the booking would land, on the row under the pointer, also on a member's row under an expanded crew. One person's booking can't land on a crew's line, and a crew's job can only land on a crew's line: the preview turns red and says why, and letting go there changes nothing. **Changed 7 December 2026.** | **Schedule board code**, as BL15.6–BL15.8. |
| BL20.7 | Find availability for a crew | The crew is free when every member on the crew that day is free (BL13.8). A member with no work hours at all, such as a truck or a tool, counts as always available, less its time off and other bookings, so it doesn't close the crew. **Added 7 December 2026.** Characteristic and category chips match the crew's own rows, as for any resource, so a crew is given the characteristics its members bring. | **Schedule board code** and the **availability code**. |
| BL20.8 | Planning crews | The crew planner shows a week of crews and their members and writes the membership rows (BL20.1). It is a page of its own: **Crew Planner** under Resources in the back-office app, right after Crews, and the **Crew planner** button on the resource lists opens it too. See the [crews design](../05-custom-architecture/crews.md). Changing members doesn't change bookings already made; the planner marks crew days that have bookings, and Update members (BL20.5) fixes them. **Changed 8 December 2026** at the project owner's request: before, the board's Crews button opened it in the board's place. | **Schedule board code** on its own custom page, a **site map** item and a **command button**. |
| BL20.9 | Doing the work | Each member's booking works like any other: it is in their app, they record their own time, set their own status and complete it (BL05, BL06, BL10). The work order follows all its bookings (D34). | Nothing to build. |

## Edge cases

- **A person on two crews on the same day:** allowed, and marked in the planner. Booking both crews at the same time books that person twice, which the board shows as an overlap (BL05.3, D09).
- **A member with time off:** they are still on the crew, so booking the crew books them too, and the board marks the booking outside working time (BL13.9). The planner shows the time off, so the dispatcher can move them first.
- **Agreements:** a booking setup's Preferred Resource can't be a crew in this version; its lookup leaves out crews (BL16.10).
- **Deleting:** a crew is deactivated rather than deleted. A person who is a member of a crew can't be deleted (restrict). Deleting a crew deletes its membership rows, and its members' bookings keep their history without the Crew link.

## Differences from Field Service

- No booking for the crew resource itself, no requirement group and no crew strategies (D46): each member's booking is the visit.
- A crew has no work hours of its own: its working time comes from its members.
- No pools (D19).

## Open questions

None.

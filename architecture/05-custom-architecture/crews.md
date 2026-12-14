# Crews

**Accepted (D46) · project owner · 4 December 2026 · built 4 December 2026.** A crew is a team that works together, such as two installers. The dispatcher books the crew in one go, and each member still gets their own booking, so the technician app, time entries and completion work as for anyone else. The rules are in [BL20](../03-business-logic/bl20-crews.md).

## How Field Service does it, and why ours is simpler

Field Service:

- **Crew and members:** a crew is a bookable resource of type Crew; its members are Bookable Resource Group rows with from and to dates, and one can be the leader.
- **Booking:** booking a crew creates a booking for the crew itself plus one for each member, held together by a requirement group.
- **Crew strategies:** three of them decide who manages the bookings: the leader, every member, or a cascade setting. Microsoft marks one as "not recommended", and the leader must be a user.

[Schedule crews](https://learn.microsoft.com/en-us/dynamics365/field-service/resource-crews)

Open Field Service keeps the same tables, so data moves to and from Field Service, and drops the rest:

| | Field Service | Open Field Service |
| --- | --- | --- |
| Crew | Resource of type Crew | The same |
| Members | Bookable Resource Group, dated, optional leader | The same ([table](../02-data-model/tables/ofs_bookableresourcegroup.md)) |
| Booking a crew | A crew booking plus member bookings, through a requirement group | Member bookings only, each with the booking's Crew lookup set |
| Who changes what | Crew strategies | The board: the crew bar changes everyone's booking, a member's row only theirs |
| Crew working hours | The crew's own | Its members': the crew is working when all of that day's members are; equipment without work hours counts as always available |
| Planning who is on which crew | Editing membership rows | The crew planner, by drag and drop |

## Tables and columns

- **Crew:** a [bookable resource](../02-data-model/tables/ofs_bookableresource.md) with Resource Type = Crew, and no user, contact or account.
- **Membership:** [Bookable Resource Group](../02-data-model/tables/ofs_bookableresourcegroup.md): the crew, the member, From Date and To Date (empty means open), and Crew Member Type (Leader or Member).
- **Booking:** [Crew](../02-data-model/tables/ofs_bookableresourcebooking.md) (`ofs_crew`), Field Service's `msdyn_crew`, set on each member's booking.

No new tables or columns beyond Field Service's (D21).

## Booking a crew

**Book Crew** is a Custom API: requirement, crew, start and end in, the new bookings out.

1. It finds who is on the crew on the booking's day (BL20.2).
2. It creates one booking per member in one transaction, each with Crew = the crew, so it's all or nothing.
3. The usual booking plugin runs for each booking (BL05.1), so status, name and duration follow the same rules as any booking.
4. No booking is made for the crew resource itself.

The board calls it for a drop, a marked slot or Book on a crew row. The booking form's resource lookup leaves out crews, so a crew can't be booked as a single booking by mistake.

**Example.** Install team 1 has Anna (leader) and Ben this week. The dispatcher drops a heat pump job on the crew's row on Tuesday at 08:00 for 4 hours:

- two bookings are created, Anna 08:00–12:00 and Ben 08:00–12:00, both with Crew = Install team 1;
- the crew row shows one bar, and Anna's and Ben's rows show their own booking, marked with the crew;
- each sees the job in their app and records their own time;
- the work order is completed when both bookings are (D34).

## On the schedule board

- **Crew row:** crews are resources, so a crew appears in the resource list like any other, with an expand arrow.
  - **Collapsed:** one bar per job. Members' bookings with the same Crew, requirement and start show as one bar, from that start to the latest end. The bar's tooltip lists the members.
  - **Expanded:** the members on the crew during the visible days are shown under it, leader first, as indented rows. Member rows are lower than other rows and marked at the left, so they read as part of the crew. They show each person's work but take no new bookings: a requirement is booked on the crew's line or on the person's own row, and while one is dragged the member rows are striped red. A member's row is hatched on the days they aren't on the crew, for example when someone is swapped out for a day in the planner, and its label says which days.
  - **Working time:** the row is working time when every member on the crew that day works (BL13). A member with no work hours at all, such as a truck, counts as always available, less its time off and bookings. A day with no members is shaded.
- **Booking:** a drop, a marked slot or Book on the crew row books the crew (Book Crew). A drop on a member's row books only that person, as today.
- **Changing the bar:**
  - dragging it, or its start or end, changes every booking in it by the same amount;
  - a status change or cancel changes every booking in it;
  - **Delete crew job** (right-click) deletes every booking in it, after a confirmation that names the people. Only roles that may delete bookings can (Administrator); a booking with time entries stays and is canceled instead, as for a single booking;
  - dropping it on another crew's row hands the job over, after a confirmation naming both crews: this crew's bookings are canceled and the other crew is booked.
- **No record for the bar:** there is no booking for the crew itself, only each member's booking, linked to the crew by its Crew column. The bar is drawn from those bookings: deleting or canceling one member's booking leaves the others in the bar, and when none are left the bar is gone.
- **Dragging rules:** the preview of a drag sits on the row under the pointer. A person's booking can't be dropped on a crew's line (a crew is booked from the requirement list), and a crew's job can only be dropped on a crew's line; the preview turns red and says why.
- **Changing one member:** a member's own row works as today, so one person can leave early or be swapped for someone else. A booking reassigned to someone else keeps its Crew, so it stays in the bar.
- **Update members** (right-click on the bar): after the crew changes, books the people now on the crew who have no booking in the bar, and cancels the bookings of those no longer on it.
- **Find availability:** a crew is free when every member on the crew that day is free. Its characteristics and categories are its own rows, as for any resource.
- **Resource view:** crews and people can be shown together or apart with the existing Resource type filter.

## Crew planner

A page of its own in the back-office app: **Crew Planner** under Resources, right after Crews, and the **Crew planner** button on the resource lists opens it too. It answers "who works in which crew this week?" without editing date ranges by hand. It is the schedule board's code component on its own custom page, with its View property set to `crews`, so the board and the planner share their code and are released together.

History: first designed as a control on its own custom page; built into the board, behind a Crews button, on 4 December 2026, so that there was one hand-made custom page less; moved back to its own page and the site map on 8 December 2026 at the project owner's request, so planning crews sits with the crews instead of on the board.

```
 Crew planner   ‹ This week ›   7–13 Dec 2026                                   [ ⟳ ]
 ┌────────────────┬────────────┬────────────┬────────────┬────────────┬────────────┐
 │ Crew           │ Mon 7      │ Tue 8      │ Wed 9      │ Thu 10     │ Fri 11     │
 ├────────────────┼────────────┼────────────┼────────────┼────────────┼────────────┤
 │ Install team 1 │ ★Anna  Ben │ ★Anna  Ben │ ★Anna  Ben │ ★Anna  Carl│ ★Anna  Carl│
 │                │ 2 · 1 job  │ 2 · 2 jobs │ 2          │ 2          │ 2 · 1 job  │
 │ Install team 2 │ ★Dina  Carl│ ★Dina  Carl│ ★Dina ░Carl│ ★Dina  Ben │ ★Dina  Ben │
 │                │ 2          │ 2 · 1 job  │ 2          │ 2          │ 2          │
 └────────────────┴────────────┴────────────┴────────────┴────────────┴────────────┘
 Not on a crew:   Mon: Emil, Finn   Tue: Emil   Wed: Emil, Finn   …
```

- **Grid:** crews down the side: every active resource of type Crew; the days of one week across, with week buttons and Today; Saturday and Sunday shown when someone works then.
- **People as chips:** in each cell, the members on that crew that day, leader first with a ★. Below the grid, **Not on a crew**: each day's active resources that aren't crews and are on no crew that day, dimmed when they don't work that day.
- **Changing members:**
  - drag a chip to another crew's cell, or from the **Not on a crew** row into a cell, for that day; dragging works with a mouse, a pen or a finger;
  - drop it on the crew's name to cover every day of the visible week;
  - drop a chip on **Not on a crew**, or use its ×, to take that person off the crew that day;
  - right-click a chip to make the person the leader, or a member again, for their membership row that covers that day.
- **Marks:**
  - a person on two crews on the same day: both chips outlined in red;
  - time off or a closure that day: the chip is hatched (BL13), with the reason in the tooltip;
  - each cell shows the member count and how many of the crew's jobs are booked that day.
- **What it writes:** membership rows. Consecutive days with the same crew and role become one row with From Date and To Date. Removing a day in the middle of a range ends the row the day before and starts a new one the day after. A row open at the end (empty To Date) stays open unless a day is removed after it. Each change saves straight away.
- **Bookings:** changing members doesn't change bookings already made. A cell with booked jobs shows "2 jobs": the dispatcher opens the board and uses **Update members** on those bars.
- **Rights:** dispatchers and administrators change membership; technicians can read it (see [security](../07-technical-and-licensing/security-and-access.md)).

## Left out

- Field Service's crew strategies, the crew's own booking and requirement groups.
- Crews in agreements' automatic booking (BL16.10): the Preferred Resource can't be a crew in this version.
- Pools (D19).
- Crew-wide time off: time off is per person.

## Open questions

None.

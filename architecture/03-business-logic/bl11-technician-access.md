# BL11 · Technician access

**Purpose.** A technician works from their own bookings, as in Field Service (D29).

**Accepted by the project owner on 25 November 2026.** Configuration only. This replaces the booking-driven sharing accepted on 24 November 2026.

## Field Service behavior

Microsoft says the Field Service - Resource role lets technicians view and update only the work orders assigned to them, but doesn't say how. The only assignment-based filter Microsoft documents is the offline profile's: active bookings assigned to the current user, today and the next seven days. The most likely reading is that the role reads work orders broadly, and the app's views and offline profile show each technician their own work. [Security roles](https://learn.microsoft.com/en-us/dynamics365/field-service/security-permissions) · [Offline profile](https://learn.microsoft.com/en-us/dynamics365/field-service/mobile/set-up-offline-profile)

## Rules

| # | Trigger | Result | Built with |
| --- | --- | --- | --- |
| BL11.1 | Technician signs in | The Open Field Service - Resource role can read and update all work orders, incidents, products, services, service tasks, notes and bookings, so the technician can update any job they are booked on. They create lines, notes and time entries, and edit only their own time entries. | **Config:** security role ([security and access](../07-technical-and-licensing/security-and-access.md)). |
| BL11.2 | Technician opens the app | The technician app's views show their own bookings and the work orders they are booked on. *My Booked Work Orders* shows only those still to do (not Completed, Posted or Canceled); *My Completed Work Orders* has the completed and posted ones, newest first (owner, 18 December 2026). Since D52, *My Assigned Work Orders* has the work orders of their assigned jobs with nothing booked yet ([BL21.3](bl21-flexible-planning.md)). | **Config:** system views filtered on the current user's resource, My Bookings and the three work order views, listed as the technician app's only views of those two tables, so its lists open on them; the work order list opens on My Booked Work Orders. |
| BL11.3 | Device syncs for offline use | Only their bookings for today and the next seven days, and the related work orders, are downloaded. | **Config:** [offline profile](../04-components/mobile-offline-profile.md). |
| BL11.4 | Booking for a Contact, Account, Equipment, Facility or Generic resource | Dispatchers update it, as in Field Service. | Nothing to build. |
| BL11.5 | Technician creates a line, note or time entry | They own it. | Platform default. Nothing to build. |

## Differences from Field Service

None known. Online, a technician can search for and open other jobs. The project owner accepted this so that no logic is needed.

## Open questions

None.

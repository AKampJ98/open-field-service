# Flexible planning

**Accepted (D52) · project owner · 16 December 2026 · built and tested 17 December 2026 · redesigned after the owner's review and built and tested the same day · simplified after the owner's second review on 18 December 2026.** Technicians who plan their own week: the office assigns a job with a due window, or leaves it open for pickup, and the technician picks the time on the phone. Fixed visits stay as they are. The rules are in [BL21](../03-business-logic/bl21-flexible-planning.md). This page explains how it is put together.

## Why our own design

Field Service plans for the office: the schedule assistant suggests times, and Resource Scheduling Optimization books them. It has no way for a technician to own a job without a time. The project owner asked for the best simple design rather than parity (16 December 2026). So:

- **No new planning engine.** A job is a requirement as before; an assignment is one lookup on it, and the technician's choice of time becomes an ordinary booking. Every existing rule (BL05, BL06, completion, time entries, the board) keeps working.
- **One switch, off by default.** *Assigned Jobs and Pickup* in Field Service Settings turns assigned jobs and pickup on for the whole company (BL21.14). Off, the board and the phone work with bookings only and show nothing of them. On, a company uses any mix of the three kinds of work. Turning it off gives every job back to the office, so nothing is left with a technician who can no longer see it. (The first design had no setting; the owner asked for one in the review.)
- **Nothing stored that can be worked out.** The suggested order, travel and each day's load are calculated each time from the jobs, bookings and work hours. Nothing goes stale.
- **Only bookings go on days.** An assigned job has no time until the technician picks one, so neither the board nor the phone puts it on a day; both show it as a total, *2 jobs · 7 h* (owner, 18 December 2026).

## The three kinds of work

| | Fixed visit | Assigned job | Open for pickup |
| --- | --- | --- | --- |
| What it is | A booking at a time | A requirement with Assigned To, From Date and To Date | A requirement with Open for Pickup = Yes |
| Who picks the time | The office | The technician | Whoever takes it, then as assigned |
| Made by | The board, the booking form, an agreement with a start time | A drop on a name or week, Assign, the form, an agreement without a start time | The form, the board's right-click menu |
| On the phone | Now and the next working day; the Calendar | Jobs | Jobs, under Available |

A job is assigned or open, never both: the requirement plugin clears one when the other is set, and a booking clears pickup (BL21.4). A job leaves *Jobs* when its remaining time is booked, whoever it is booked for (BL21.12), and stops being the technician's when they give it back or are deactivated (BL21.13).

## Tables and columns

| Where | Column | Field Service |
| --- | --- | --- |
| [Resource Requirement](../02-data-model/tables/ofs_resourcerequirement.md) | Assigned To, Assigned On, Open for Pickup | Additions (D52, D21) |
| [Bookable Resource Booking](../02-data-model/tables/ofs_bookableresourcebooking.md) | Planned By (Office, Technician, Agreement) | Addition; Booking Method is the nearest |
| [Requirement Resource Preference](../02-data-model/tables/ofs_requirementresourcepreference.md) | Preference Type gains Restricted | `msdyn_preferencetype` |
| [Bookable Resource](../02-data-model/tables/ofs_bookableresource.md) | Start Location, End Location, Organizational Unit | `msdyn_startlocation`, `msdyn_endlocation`, `msdyn_organizationalunit` |
| [Organizational Unit](../02-data-model/tables/ofs_organizationalunit.md) | The depot: name, address, latitude, longitude | `msdyn_organizationalunit` |
| [Field Service Settings](../02-data-model/tables/ofs_fieldservicesetting.md) | Assigned Jobs and Pickup, Start Now Status, Auto Geo Code Addresses, Azure Maps Key, Calculate Travel, four travel figures | Auto Geo Code Addresses is Field Service's; the rest are additions |
| [Booking Status](../02-data-model/tables/ofs_bookingstatus.md) | A seeded Traveling record, counting as In Progress (D10) | Field Service's Traveling |

No travel columns on bookings: travel is shown, not stored.

## Where the code is

| Piece | Kind | What it does |
| --- | --- | --- |
| `src/controls/shared/planning.ts` | Shared TypeScript, unit-tested | Eligibility (`mayDo`), the travel estimate, the suggested order (`plan`), each day's load and at risk (`atRisk`). Used by both controls, so the board and the phone always agree. |
| My work (`src/controls/MyWork`) | PCF control on the booking list, phones and tablets only | Three tabs: Now (the visit in progress or the next, then the rest of today and the next working day, with Start now, Arrived and directions); Jobs (the jobs not booked yet with Start now, Book and Give back; Available with Take); Calendar (a month or a week). |
| `src/controls/shared/directions.ts`, Directions (`src/controls/Directions`) | Shared TypeScript, unit-tested, and a small PCF control on the Technician booking form | The links that open the way to a visit in the phone's maps app, for My work and the booking form (BL21.20). |
| Board (`board/flex.ts`, `jobs.ts`, `timeline.ts`, `toolbar.ts`) | Schedule board code | Assign (Find availability's bar and ranking), the resource summary with the jobs chip, the Weeks scale, the jobs pane, At risk, travel blocks. |
| Requirement plugin | Pre-operation | Assigned On, assigned xor pickup (BL21.2, BL21.4). |
| Booking plugin | Pre- and post-operation | Planned By defaults to Office; a booking clears pickup (BL21.4, BL21.8). It leaves Assigned To alone (BL21.12). |
| Planning plugins | Post-operation | A deactivated resource's jobs go back (BL21.13); turning Assigned Jobs and Pickup off gives every job back, in the background (BL21.14). |
| `planning.js` | Form script | Hides the requirement's Flexible Planning section and the resource's Assigned Jobs while the switch is off; the settings form asks before turning it off. |
| Agreements | Plugin (BL16.10) | No start time: assign the preferred resource instead of booking. |
| Geocoding | Background plugin and Custom API | BL21.10, below. |

## My work on the phone

My work replaces the booking list on phones and tablets (`customcontroldefaultconfig` for form factors 1 and 2; the web keeps the read-only grid). It reads, through the PCF Web API, the user's own resource, its work hours, today's and the coming bookings, the assigned requirements and, online, the open ones.

- **Start now** on a visit of today or the next working day sets the Start Now Status (Traveling) and Planned By = Technician and keeps its length. The booking's start is when the work starts on site, as everywhere in Open Field Service: the travel is drawn in front of it. So with Traveling, it starts after the estimated drive from now. **Arrived** sets In Progress and moves the start to that minute, keeping the length. Both are one update, so they work offline.
- **Directions** are on a visit that is Traveling: ordinary web links, Google Maps on Android and computers, Apple Maps and Google Maps on iPhone and iPad. They use the coordinates, otherwise the address, and change nothing on the booking.
- **Start now** on a job creates a booking with the Start Now Status for the minutes left, the same way, up to the end of the working day. It is one create, so it works offline and syncs later.
- **Book** creates a Scheduled booking at the chosen time, or in the Calendar at the first time a job fits in the free time with its travel. It stops at the end of the working day and sets Planned By = Technician.
- **Assigning** sets only Assigned To: the job's From Date and To Date never change (owner, 18 December 2026). Assign's dates only rank the technicians.
- **The Calendar** opens on a month, with Week as the other choice. It shows only what is booked on each day, with the travel to it; the jobs not booked yet are a total that opens *Jobs*, never put on a day (owner, 18 December 2026). Each job shows what a technician decides on: its work order type, customer, address, length and due date, and in a free-time sheet also the time it would get and the drive there.
- **At risk** (`atRisk`): a job not fully booked whose To Date has passed or is at most two days away. The same rule on the phone and the board.
- **Take** is online only. It updates the requirement with `If-Match` on the version it read, setting Assigned To to the user's resource. If someone else took it first, Dataverse answers 412, the list reloads and the message says so ("Someone else took WO-… first.").
- **Give back** clears Assigned To.

Offline, the [offline profile](../04-components/mobile-offline-profile.md) brings the user's bookings from 14 days back, the assigned requirements and their work orders, the user's work hours, the organizational units and the settings, so Now, Jobs, the Calendar and the suggested order work without a connection.

## Assign on the board

Assign reuses Find availability (BL15) rather than a dialog: the same bar of chips filters the rows, and the timeline stays visible. For each person who may do the job, `assignFits` runs the suggested order (`plan()`) with the job added in the window, and the rows are ranked by when the job would be done: those done in the window first, then preferred, then the soonest, then the nearest. Each row says when. Equipment, facilities and crews are left out, because an assigned job is a person's to plan. A drop still works as before: on a name it assigns, on a day or time it books.

## The resource summary

Each person's name on the board shows the booked hours against the working time for the dates on screen, with the travel worked out by the same `plan()` as the phone. Assigned jobs aren't in it: the jobs chip counts all the technician's assigned jobs and their hours, not just those in view, since a job without a time has no place in a date range, and it turns red when any are at risk and amber when they don't fit before they are due. The fit check (`jobsFit` in `shared/planning.ts`, BL21.18) loads bookings and work hours once, from today to the latest To Date within eight weeks, runs `plan()` with no jobs for each person to get the free time per day, and adds it up to each To Date. Equipment, facilities and crews have no summary.

## The suggested order

`plan()` takes the jobs (minutes left, From and To Date), the fixed bookings, the work hours (BL13) and the travel settings, and fills free working time from now on:

1. Overdue jobs first, then by To Date (jobs without one last), then priority, then the oldest. Among jobs equally due and equally important, the nearest to where the technician will be comes first.
2. Each goes whole into the next free stretch that holds the job and the travel to it. A job of more than half a day starts in the next free time and runs on over breaks into the next day, but doesn't start in a gap before a fixed booking.
3. Travel is counted before each job and visit, from the previous place, or the start location at the start of the day.
4. The result gives the order, each job's possible start and the travel before it, and *late* when it would end after its To Date.

The phone shows only the order (1, 2, 3) and uses the start as the first suggestion in Book. The board runs the same function without jobs for the travel and each day's load, and in Assign with the job added, to rank the technicians by when they would be done.

## Travel

`minutes = start-up + km × detour ÷ speed`, with the first 10 km at the near speed and the rest at the far speed (defaults: 5 minutes, ×1.3, 40 and 90 km/h). A place without coordinates costs the Allowance (30 minutes). Calculate Travel off, or empty, means no travel anywhere.

### Drive times from Azure Maps (BL21.19)

Optional, off by default. The rules are in [BL21.19](../03-business-logic/bl21-flexible-planning.md).

- **How:** one call per drive to Azure Maps' route API (`POST atlas.microsoft.com/route/directions`, version 2025-01-01; version 1.0 is retired on 31 March 2028), with `optimizeRoute` = `fastestWithTraffic` and `arriveAt` = the visit's start. Checked 28 December 2026 for Vejle–Aarhus (67 km): 44 minutes at 03:00, 50 to be there at 08:15 on a Tuesday, so a later visit gets the traffic of its own time. A visit that starts sooner than one can get there gets the traffic now.
- **Where:** `Logic/Travel.cs`, run by the asynchronous plugins `BookingTravel` and `WorkOrderTravel`. They compare the day before and after the change, and ask only for visits whose previous place, start, resource or work order differ. "After" is read from Dataverse, not from the change, so changes that run in another order still end right.
- **Why saved:** the board reads every drive each time it opens or refreshes. Asking each time would cost thousands of calls a month for a small team; saved on the visit it is one to three per change.
- **The key** stays on the server, as for geocoding.
- **The board** reads the rows once more 8 seconds after a change, to show the new drives; otherwise they come with its refresh every minute.

## Geocoding

- **When:** a background plugin after an address changes on an account, contact, user, functional location, work order or organizational unit, if Auto Geo Code Addresses is on and a key is set. It skips a row whose coordinates were typed in with the address.
- **How:** Azure Maps' geocoding API (`atlas.microsoft.com/geocode`), with the company's own key. The key is in a secured column ([Maps Key profile](../07-technical-and-licensing/security-and-access.md)), read only by the plugin; it never reaches a browser.
- **Existing rows:** *Geocode Missing* on the settings form opens a dialog (web resource `ofs_/pages/geocodemissing.html`) to choose the kinds of records. It calls the `ofs_GeocodeMissing` Custom API with those tables in batches until nothing is left, then reports how many were found, copied without a call, not found or failed.
- **Fewer calls:** a work order copies the position of its functional location, service account or reported-by contact when the address is the same. The update steps carry a pre-image of the address, so an address sent again unchanged isn't looked up. One Geocode Missing call asks once per address. Contacts and users are only looked up while they are active resources; a step on Bookable Resource finds their position when they become one.
- **By hand:** a technician can save the phone's position as a work order's location.

## Concurrency

Two technicians may press Take at the same moment. The update carries `If-Match` with the version each phone read, so only the first succeeds, and the same goes when the office assigned the job after the phone read it. My work reloads after every change, and after a failed one too, so the job disappears from *Available*.

## Demo data

`node scripts/data/demo-planning.mjs`, after `data/demo.mjs`, fills a development environment with work in every state: visits done, in progress and coming up (some planned by the technician), assigned jobs (one overdue, one new), jobs open for pickup that show each eligibility rule, and jobs still to plan, with a share for *Me (demo technician)*. Dates follow each resource's own work hours from the day it runs. It turns on Calculate Travel and Assigned Jobs and Pickup.

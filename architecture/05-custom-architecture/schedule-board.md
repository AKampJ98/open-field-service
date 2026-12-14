# Schedule board

**Accepted (D37) · project owner · 27 November 2026. Territories, preferred resources and crews added with D44–D46 on 4 December 2026 ([additions](#additions-designed-4-december-2026)).** The board is where dispatchers see each resource's time and book the work still to schedule. It keeps Field Service's core: the timeline, drag and drop, the requirement list and finding a free slot. It leaves out Field Service's heavy configuration, maps, routing and optimization. It is not a one-to-one copy: where a simpler or clearer way exists, the board uses it. The rules, with how each is built, are in [BL15](../03-business-logic/bl15-schedule-board.md).

## How Field Service's board works

- **Layout:** an actions bar, a resource list with a timeline, a requirement pane at the bottom, an optional details pane and a map.
- **Views:** hourly, daily, weekly and monthly time scales, as a Gantt chart, a list or a map. The number of days is set per tab.
- **Booking:** drag a requirement onto a resource, or use the Book dialog. Drag or Move to a booking, select several and Move by or Reassign to, or use Move bookings to move all bookings with one status.
- **Find availability:** the schedule assistant fills its filter panel from the requirement, then lists matching resources with free slots and travel time.
- **Settings:** tabs per user, shared with everyone, chosen people or just the owner, each with its own time zone, working time, templates, queries and colours. Filters can be saved as the default.
- **Other:** automatic refresh, booking alerts, focus mode, a copy-link option, printing, and optimization through add-ins. Microsoft advises 25–50 resources per tab.

[Use the schedule board](https://learn.microsoft.com/en-us/dynamics365/field-service/work-with-schedule-board) · [Tab settings](https://learn.microsoft.com/en-us/dynamics365/field-service/schedule-board-tab-settings) · [Filtering](https://learn.microsoft.com/en-us/dynamics365/field-service/schedule-board-filtering) · [Schedule assistant](https://learn.microsoft.com/en-us/dynamics365/field-service/schedule-assistant) · [Manual scheduling](https://learn.microsoft.com/en-us/dynamics365/common-scheduler/schedule-board-manual-scheduling)

## Layout

One page with a resource timeline, a requirement pane and a side pane. The timeline gets most of the space: the top bar is a single row, and the rest opens only when asked for (changed 1 December 2026, project owner's review).

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ ‹ Today › 📅 Dec 1 – 3  [Hours|Days] 3 days ─●─ [⇥⇤] [Technicians DK ▼] [🔍 Search]│
│                                         [Filters] │ ↶ ⟳ [🕒 GMT+01:00] (i)    │
│ (Filters open:) [Category ▼] [Characteristic ▼] [Type ▼] ☐ Show canceled     │
│                                                  [Clear filters] [Save as view]│
│ (Find availability:) WO-1052 · Dates [28/11]–[01/12] × · Duration [−][2 h][+] × │
│   Characteristics [Gas safety ×][+] · Category [Any] · Type [Any]  3 of 12  Close│
├───────────────────────┬──────────────────────────────────────────────────────┤
│                       │ 07   08   09   10   11   12   13   14   15   16      │
│ Anna Berg      6/8 h  │ ▨▨ ████ WO-1023 Pump ███  █ WO-1031 ██     ▨▨▨▨▨▨    │
│ Ben Holm       9/8 h  │ ▨▨ ██ WO-1040 █▓▓▓▓▓▓█ WO-1044 ███████▒▒▒  ▨▨▨▨▨▨    │
│ Carl Ek  London 07:12 │ ▨▨ ▨▨ ███ WO-1050 ███  ┈┈┈┈ free ┈┈┈┈       ▨▨▨▨    │
├────────────────────────────────── ═══ ───────────────────────────────────────┤
│ To schedule (2) [Active requirements ▼] [Search]  ☐ Show fully booked        │
│                                              [Find availability] [Book]  ⌄   │
│ ● WO-1052  Nordic Pumps  Aarhus  Pump failure   2 h   0/2 h   28 Nov – 1 Dec │
│ ● WO-1055  City Lifts    Vejle   Inspection     1 h   0/1 h   overdue        │
└──────────────────────────────────────────────────────────────────────────────┘
```

**Top bar:**
- **Dates:** earlier, Today and later. The date range is a button that opens the browser's date picker.
- **Scale:** Hours or Days, the number of days or weeks, the zoom slider (Hours only), and **Hide non-working hours** (⇥⇤), which leaves out nights and days when none of the shown resources works ([BL15](../03-business-logic/bl15-schedule-board.md), BL15.17).
- **Resources:** the resource view and a name search. **Filters** opens a second row with category, characteristic, resource type and Show canceled bookings, plus Clear filters and Save as view. The button shows how many filters are on, so a closed row still says so.
- **Actions:** undo and refresh.
- **Time zone:** a button with the board's time zone, such as GMT+01:00, which opens the time zone list. The list says when the board's time zone isn't the user's own; the button itself isn't highlighted (project owner, 1 December 2026). On narrower screens it shows only its clock icon.
- **Legend:** a small (i) button that shows the legend when hovered or clicked.

**Requirement pane:** a splitter above it sets its height, and a button on its bar hides the list, leaving only the bar. Both are remembered.

**Legend**, in the (i) popover:
- ▨ outside working hours, a closure or time off: darker grey with fine diagonal stripes
- █ a booking, filled with its booking status colour, with a priority stripe on the left
- ▓ an overlap with another booking
- ▒ the part of a booking outside working hours
- ┈ a free slot that fits the requirement, while Find availability is on
- ● the requirement's priority colour
- a red line at the current time

Clicking a booking or resource, or double-clicking a requirement, opens its standard form in a side pane, so there are no separate detail screens to build. A single click on a requirement selects it for Find availability or Book.

## Time scales and zoom

| Scale | Range | Shows |
| --- | --- | --- |
| Hours | 1–14 days, scrolling sideways | A zoom slider runs from 15-minute columns out to whole days. Ctrl+scroll zooms too, as in Field Service. |
| Days | 1–12 weeks | Bookings stacked in each day, with the day's booked hours. Non-working days are shaded. |

The two scales cover Field Service's hourly, daily, weekly and monthly views. The week starts on the user's own first day of the week, Monday in Denmark.

## What the timeline shows

- **Resource rows:** name, type icon and categories, and booked hours against working hours for the period, such as 6/8 h. The resource's own local time appears only when it differs from the board's time zone.
- **Availability:** working hours come from D03 ([BL13](../03-business-logic/bl13-availability.md)).
  - **Working hours** are white.
  - **Outside working hours, closures and time off** look the same: a darker grey with fine diagonal stripes, with more contrast than Field Service's faint shading. They carry no label.
- **Booking cards:**
  - **Fields:** taken from a standard view of bookings, **Schedule board card**. Its first column is the card's title, and the next ones follow on their own lines, as many as fit. The tooltip shows them all. It ships with the work order number, service account, city and primary incident type. The view can show columns of the booking and of its work order. A company changes the card by editing the view, with no templates or code.
  - **Colours:** the fill is the booking status colour, and a stripe on the left is the priority colour.
  - **Markers:** an overlap and the part outside working hours are marked, as D09 requires.
  - **Canceled bookings:** hidden, with a toggle to show them.
- **Reading aids:** strong lines between days, and a red line at the current time with a marker in the header. The line passes under the resource names. Stripes and markers carry meaning as well as colour, so nothing depends on colour alone.
- **Opening position:** in the Hours scale, when the range includes today, the board opens on the current time, with the last two hours still in sight. Today does the same. Other days open at 06:00. In the Days scale the board opens on the day before today.

## Requirement pane

- **Columns:** priority, work order, account, city, incident type, duration, booked/remaining ([BL04](../03-business-logic/bl04-resource-requirement.md), BL04.9) and the From–To dates.
- **Views:** the list comes from a standard view of requirements, chosen in a view picker.
- **Shipped views:**
  - **Active requirements** is the default. It is sorted by priority, most urgent first, then by From Date. As Microsoft documents, a higher Priority Value means more urgent.
  - **Unscheduled work orders.**
  - **Overdue:** the To Date has passed.

  Dispatchers can make their own personal views.
- **Fully booked requirements** have nothing left to book. They are hidden, with a toggle to show them.

## Booking on the board

- **Create:** drag a requirement onto a resource and a time, in 15-minute steps. The booking gets the requirement's remaining duration.
- **Move, reassign or resize:**
  - drag a booking to another time or resource;
  - drag its end, or its start, to change its length; dragging the start lengthens it back in time.
- **Mark empty time:** drag across empty time on a resource, or double-click it. The **Book** dialog opens with the resource, date and times filled in. When the requirement is already known, from Book another resource, Find availability or a selection in the list, it is shown as chosen, with Change. Otherwise pick it from the list. It searches by work order, account or city, includes fully booked ones, and sorts by Created On (newest first by default, or oldest first) or in the requirement view's order. **Only open** narrows it to what the To schedule list shows. Then Book. This is also the quick way to add a second technician to a job that is already booked.
- **Right-click menu:** open booking, open work order, Move to, **Book another resource**, change status, cancel (pick a canceled status), and **Delete booking**, after a confirmation. Deleting needs a role with delete rights on bookings (Administrator); canceling keeps the history and is what dispatchers normally do. Book another resource runs Find availability for that booking's requirement on that day and for the same length, so the free slots of other suitable resources light up; marking one books it.
- **Several bookings:** Ctrl-click them, then Move by a time offset or Reassign to another resource. For a sick technician, select their day's bookings and reassign them. This replaces Field Service's Move bookings dialog, so Cancel Bookings When Moving is removed from [Booking Setup Metadata](../02-data-model/tables/ofs_bookingsetupmetadata.md).
- **Book:** opens the standard booking quick create form, filled with the selected requirement and slot. Keyboard users book this way: Tab to a requirement, Space selects it, and the keyboard stays on that row when the list is drawn again (also on a refresh).
- **Undo** (↶): reverses the last move, reassignment or resize. Field Service has none.
- **Rules:** the same booking rules apply as on the form (D04, [BL05](../03-business-logic/bl05-booking.md)). Overlaps and times outside working hours are allowed and shown (D09).

## Find availability

Select a requirement and click Find availability. That's Field Service's name for it. Instead of opening a separate results list, the board filters itself. A panel of filters opens under the top bar. They start from the requirement and can each be changed, like the schedule assistant's filter panel (changed 1 December 2026, project owner's review):

| Filter | Starts as | Change it |
| --- | --- | --- |
| Dates | The requirement's From–To dates, or the next 14 days if it has none. The board shows them. | Two date boxes. × searches the dates on the board instead. |
| Duration | The remaining duration. Only resources with a continuous free slot at least this long, using working hours, closures, time off and bookings (BL13). The free slots light up. | − and + by 15 minutes, or type 2:30, 2.5 or 90 min. × shows every resource, whatever its free time. |
| Characteristics | The requirement's active characteristics (D36). Resources must have all of them. | Remove one with ×, or add others. |
| Category | Any. | Resources in any of the chosen categories. |
| Type | Any. | One resource type. |

- **The search only:** changes never alter the requirement. A new booking of the requirement gets the panel's Duration.
- **Close** ends the search.
- **Other filters:** the board's view and quick filters still apply, so the search covers the resources in the chosen view.
- **Booking:** drag the requirement onto a lit slot, or mark or double-click a lit slot to open the Book dialog with the requirement picked.
- **Not saved:** the filters don't go into a saved view.
- **Not included:** travel time and ranking, because resources have no location.

## Filters and saved views

Saved filters are standard Dataverse views, not a board settings table.

- **Resources:**
  - a view picker lists the system views and the user's personal views of bookable resources;
  - quick filters on top for category (any of those chosen), characteristic (all of those chosen), resource type and name.
- **Save as view:** saves the chosen view plus the quick filters as a personal view.
  - **Editing:** it can be changed later in the standard Edit filters panel, which supports filters on related tables such as categories.
  - **Sharing:** **Manage and share views** shares a personal view with chosen people or teams. Administrators make system views for everyone. This gives Field Service's three share types (everyone, specific people, just me) with nothing to build.
- **Requirements:** a view picker works the same way, with a search box.
- **Remembered in the browser:** the chosen views, time scale, zoom, number of days, time zone, the two toggles, Hide non-working hours, whether the filter row is open, and the requirement pane's height and whether it is hidden. They don't follow the user to another PC. Saved views do, because they live in Dataverse.

## Time zone and refresh

- **Time zone:** one selector for the whole board, behind the time zone button, defaulting to the user's own time zone. Everything is converted into it, and each resource's hours appear in board time ([BL13](../03-business-logic/bl13-availability.md), BL13.10).
- **Refresh:** the visible range reloads after each change made on the board, every 60 seconds, and from the refresh button. Dataverse can't push changes to the page, so the board checks for them. Rows keep their bookings on screen while they reload, so a refresh doesn't flash.

## Size and performance

The board loads only the rows and dates in view, so it can handle more resources than Field Service's advice of 25–50. The real number is confirmed with a performance test in the build. The costs:

- Scrolling far and fast shows a short loading placeholder.
- Resources are sorted by the view's sort or by name, not by booked hours, which are only known for loaded rows.
- Find availability's Duration filter checks every resource in the view, so a large view takes longer.
- Hide non-working hours needs the working time of every shown resource, not only the rows on screen, so it loads them all.

## How it's built

A PCF control on a custom page in the back-office app (D30, D37).

- **Where it is:** the custom page *Schedule Board* (`ofs_scheduleboard_c9d37`), the first item under Service › Work Orders. The page holds only the board, filling the page. Built 30 November 2026.
- **Environment setting:** code components on custom pages need *Allow publishing of canvas apps with code components* switched on in each environment, before the solution is imported. The [administrator guide](../../docs/administrator-guide.md) says so. The project owner chose the custom page over an HTML web resource, which would avoid the setting, on 30 November 2026.

- **Licensing:** it's covered by Power Apps Premium and ships in the solution.
- **Data and security:** it reads and writes through the Dataverse Web API with the user's own rights, so security applies as everywhere else ([security](../07-technical-and-licensing/security-and-access.md)).
- **Shared code:** the availability code (BL13) ships with it.
- **Online only:** the board is for the office.
- **Configuration:** no tab settings, HTML templates or XML queries. Filters and the booking card are ordinary views, and details use the standard forms.

## How companies change the board

Decided by the project owner on 28 November 2026. A company changes the board without losing official updates ([build plan](../08-build-plan/README.md)):

- **Configuration, with no code:**
  - the resource and requirement views and the Schedule board card view;
  - the booking status and priority colours;
  - the standard forms in the side pane.

  The company's versions stay on top of our updates.
- **Rules:** checks on bookings belong in plugins, so they work for every writer. A company adds its own plugins in its own solution.
- **The board's code:** a company that needs more copies the board under its own name, in its own solution and on its own page. Our updates then never overwrite it, and the company merges our board releases from GitHub when it wants them.
- **No extension points in the first version.** Extension points are places where a company's own script could hook into our board. Adding them later breaks nothing, while removing one after release is hard, so real companies will show which ones are needed. Until then, the board's code is kept in small parts that pass plain data between them, so extension points can be added without breaking changes.

## Additions, designed 4 December 2026

Accepted by the project owner and built on 4 December 2026 (D44–D46).

- **Territory filter** ([BL18](../03-business-logic/bl18-territories.md)):
  - a **Territory** quick filter in the filter row: pick one or more territories, and only their resources are shown. **No territory** picks the resources without one;
  - an **Also filter requirements** switch next to it limits the requirement list to the same territories. It is off by default and remembered in the browser;
  - Save as view keeps the territories, like the other quick filters.
- **Find availability:**
  - **Territory chip:** the requirement's territory is a chip, removable like the others ([BL18.7](../03-business-logic/bl18-territories.md));
  - **Preferred technicians:** the job's and the customer's preferred technicians who pass the filters get a ♥ and move to the top, as in Field Service's schedule assistant ([BL19](../03-business-logic/bl19-preferred-resources.md)). The heart's tooltip says whether it's the customer's or the job's preference. Outside Find availability, the board shows no hearts.
- **Crews** ([BL20](../03-business-logic/bl20-crews.md), [crews design](crews.md)):
  - a crew row shows the crew's jobs as one bar and expands to its members;
  - dropping work on it books every member on the crew that day;
  - changing the bar changes every member's booking, and changing a member's row only theirs;
  - right-click **Update members** brings a bar in line with the crew after the crew planner changes it, and **Delete crew job** deletes all its bookings.
  - the crew planner is not on the board: it is the same code component on a custom page of its own, **Crew Planner** under Resources ([BL20.8](../03-business-logic/bl20-crews.md), changed 8 December 2026).

## Left out

- **Maps and travel:** map, routes, travel time, driving directions and live technician locations. Resources have no location (D25), and maps need a paid map service. A map of unscheduled jobs is possible later, because work orders have coordinates ([BL02](../03-business-logic/bl02-service-address.md)).
- **Configuration:** board tabs and the schedule board settings table, booking and resource cell templates, the Retrieve resources query and the filter layout.
- **Booking alerts:** use work order notes instead (D24).
- **Optimization:** Resource Scheduling Optimization and the Scheduling Operations Agent. They need their own licences or are in preview.
- **Data we don't have:**
  - organizational units (D25); territories are added with D44, see [additions](#additions-designed-4-december-2026);
  - characteristic ratings and requirement resource categories (D36);
  - requirement groups and pools (D19); crews are added with D46;
  - capacity (D03);
  - time windows.
- **Other features:**
  - vertical layout, list view and the separate monthly view;
  - quick book and appointments;
  - focus mode and printing;
  - a problems counter, keyboard shortcuts and a copy-link option;
  - extension points for a company's own code, for now;
  - the Move bookings dialog.

## Open questions

None.

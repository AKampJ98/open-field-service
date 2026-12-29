# Business logic

"Business logic" here means all the behavior the app needs. It is not the Power Platform feature called business rules, which is one of the ways a rule can be built.

**Status.** Every specification is accepted by the project owner (24–27 November 2026). BL13 was accepted with D03, BL14 with D35 and BL15 with D37 on 27 November 2026, BL16 with D41 on 1 December 2026, and BL17 with D42 on 3 December 2026. BL18 (D44), BL19 (D45), BL20 (D46) and BL08.12 (D43) were accepted and built on 4 December 2026, BL08.13 (D49) on 10 December 2026, and BL21 (D52) on 17 December 2026. BL22 (D53) was accepted and built on 21 December 2026, and BL22.11 and BL22.15 changed with the owner on 22 December 2026. BL03.16–BL03.17, BL21.20 and BL22.19 (D54) were accepted and built on 28 December 2026, and BL08.15 (D55) on 29 December 2026.

Each specification gives its purpose, what Field Service does (with Microsoft references), our rules numbered for review with how each is built, edge cases, differences from Field Service and open questions.

## Conventions

- **How a rule is built.** Each rule's *Built with* column says how (project owner, 25 November 2026):
  - *Config*: a column, relationship, view, security role or offline profile setting.
  - *Lookup view*: the view a lookup shows, including its filter.
  - *Business rule*: a Power Platform business rule with table scope, so it runs on the form, offline and on the server.
  - *Form script*: a JavaScript web resource on the form. It runs on the device, also offline.
  - *Plugin*: C# code that runs on the server during the save, when the record is saved online or when an offline device syncs. It needs no extra licence.
  - *Custom API*: a Dataverse action whose plugin does the work, called by a command button or by the clock (BL16).
  - *Scheduled cloud flow*: used only as a clock that calls a Custom API on a timetable. It holds no logic (BL16.7, D41).
  - *Nothing to build*: the platform already does it, or nothing is wanted.
- **No flows.** No rule uses a Power Automate flow. These rules need to run during the save, so the form shows the result straight away, a failed check stops the save, and imports are covered too. Flows run after the save, can't stop it, and can trip over each other when many records change at once, for example after an offline sync. The one flow in the app is the agreements clock, which only calls a Custom API every hour, because plugins can't run on a timer (D41).
- **Who a rule covers.** Plugins and business rules apply to every writer: forms, the schedule board, the mobile app, imports and integrations. Column settings on forms and form scripts apply in the apps only, so imports and integrations must send valid data themselves.
- **Whose rights a plugin uses.** A plugin's own follow-on changes, such as a requirement status after a technician changes a booking, run with system rights, so a rule works whatever the user may change. Rows a plugin creates on someone's behalf are owned by the work order's owner. The invoice is created with the posting user's rights, so technicians can't post (BL14.1).
- **Retries.** Repeating the same request must not create duplicates. Two different people acting at the same time are both accepted unless a rule says otherwise.
- **Settings.** When a rule sets a status or a duration itself, it reads the default from [Booking Setup Metadata](../02-data-model/tables/ofs_bookingsetupmetadata.md), as in Field Service (D31).

## Specifications

| ID | Logic | Main tables |
| --- | --- | --- |
| [BL01](bl01-work-order-intake.md) | Work order intake and validation | Work Order, Work Order Type, Account |
| [BL02](bl02-service-address.md) | Service address and coordinates | Work Order, Functional Location, Account, Contact |
| [BL03](bl03-incidents-and-templates.md) | Incidents, incident type templates and durations | Work Order Incident, Incident Type and its lines, work order lines, requirement characteristics |
| [BL04](bl04-resource-requirement.md) | Primary resource requirement | Resource Requirement, Work Order, Requirement Status |
| [BL05](bl05-booking.md) | Creating, moving, reassigning and canceling bookings | Bookable Resource Booking, Booking Status |
| [BL06](bl06-work-order-status.md) | Work order status from its bookings | Work Order, Bookable Resource Booking |
| [BL07](bl07-cancel-and-close.md) | Canceling, completing and reopening a work order | Work Order, bookings, requirement |
| [BL08](bl08-products-and-services.md) | Work order products and services | Work Order Product, Work Order Service, Product, Unit |
| [BL10](bl10-time-entry.md) | Time entries | Time Entry |
| [BL11](bl11-technician-access.md) | Technician access, by configuration only | Security roles, views, offline profile |
| [BL12](bl12-assets-and-locations.md) | Customer asset hierarchy: Top-Level Asset, and the asset lookup set up by configuration | Customer Asset, Work Order |
| [BL13](bl13-availability.md) | Availability for suggestions and the board | Work Hour Template, Calendar Rule, Work Hour Assignment, Time Off Request, Business Closure, bookings |
| [BL14](bl14-invoice-basis.md) | Invoice basis for the ERP: post, export, mark transferred | Work Order, Invoice, Invoice Product |
| [BL15](bl15-schedule-board.md) | Schedule board: show, book, move, find availability, save views | Bookable Resource, Resource Requirement, Bookable Resource Booking, characteristics, views |
| [BL16](bl16-agreements.md) | Agreements: booking dates, generated work orders and automatic bookings | Agreement and its booking setups, dates, incidents and lines, Field Service Settings, Work Order |
| [BL17](bl17-inspections.md) | Inspections: templates and versions, the checklist, the PDF and the analysis rows | Inspection Template, Inspection Template Version, Inspection Response, Inspection Attachment, Inspection Question, Inspection Question Response, service task tables |
| [BL18](bl18-territories.md) | Territories: a work order's territory, and the board's territory filter | Territory, Resource Territory, Postal Code, Account, Work Order, Resource Requirement |
| [BL19](bl19-preferred-resources.md) | Preferred resources: hearts and order in Find availability | Requirement Resource Preference, Account, Work Order |
| [BL20](bl20-crews.md) | Crews: members by day, booking a crew, the crew bar and the crew planner | Bookable Resource, Bookable Resource Group, Bookable Resource Booking |
| [BL21](bl21-flexible-planning.md) | Flexible planning: assigned jobs, open for pickup, My work, the Weeks scale, geocoding and the travel estimate | Resource Requirement, Bookable Resource Booking, Bookable Resource, Organizational Unit, Requirement Resource Preference, Field Service Settings |
| [BL22](bl22-cases.md) | Cases: convert to work order, case assets as incidents, resolve and cancel, case queues, email to case and knowledge articles | Case, Case Asset, Case Category, Knowledge Article, Queue, Work Order, Email |

BL09, service tasks, was merged into the [Work Order Service Task specification](../02-data-model/tables/ofs_workorderservicetask.md) on 24 November 2026. Dropped rule numbers are not reused either.

## What gets built

| Kind | Where | Rules |
| --- | --- | --- |
| Plugin | Work Order | BL01.7–BL01.8, BL03.1–BL03.2, BL03.12, BL04.1–BL04.2, BL04.6–BL04.7, BL04.10, BL07.1–BL07.5, BL14.1–BL14.3, BL14.5, BL22.5–BL22.6 |
| Plugin | Work Order Incident | BL03.3–BL03.7 (the template copy in the background), BL03.13, BL04.2 |
| Plugin | Work Order Service | BL04.2 |
| Plugin | Incident Type Service Task | BL03.10 |
| Plugin | Bookable Resource Booking | BL04.5, BL05.1, BL05.4, BL05.6–BL05.7, BL06, BL07.3, BL21.4, BL21.8 |
| Plugin | Resource Requirement | BL21.2, BL21.4 |
| Plugin | Bookable Resource | BL21.13 |
| Plugin (background) | Field Service Settings | BL21.14 |
| Form script | Requirement, bookable resource and Field Service Settings forms | BL21.14 |
| Plugin (background) | Account, Contact, User, Functional Location, Work Order, Organizational Unit, Bookable Resource | BL21.10 (geocoding) |
| Custom API | Geocode Missing, with its command on the Field Service Settings form | BL21.10 |
| Plugin | Customer Asset | BL12.1 |
| Plugin | Agreement, Agreement Booking Setup, Agreement Booking Incident | BL16.4–BL16.6, BL16.13–BL16.14 |
| Custom API | Process Agreements, Generate Agreement Work Order | BL16.8–BL16.12, BL16.15 |
| Plugin | Inspection Template | BL17.2–BL17.3 |
| Plugin | Service Task tables (incident type, agreement booking, work order) | BL17.4–BL17.5 |
| Plugin | Inspection Response | BL17.7 (% Complete) |
| Plugin (background) | Inspection Response | BL17.10 |
| PCF control | Inspection Designer on the template form, Inspection checklist on the work order service task form | BL17.1–BL17.3, BL17.6–BL17.9, BL17.11 |
| Scheduled cloud flow | The agreements clock, every hour | BL16.7 |
| Plugin | Work Order | BL18.2–BL18.3 |
| Custom API | Book Crew | BL20.3, BL20.5 |
| Plugin (background) | Bookable Resource Booking, Work Order (position) | BL21.19 (drive times from Azure Maps) |
| PCF control | My work, the technician app's home screen (the booking list on phones) | BL21.5–BL21.6, BL21.11, BL21.14–BL21.16, BL21.19–BL21.20 |
| PCF control | Directions, on the Technician booking form | BL21.20 |
| PCF control | Asset List, on the case form and the main and Technician work order forms | BL03.16–BL03.17, BL22.19 |
| Form script | Work order form | BL01.2, BL01.5, BL02, BL03.14–BL03.15, BL22.4 (type and address for a work order from a case) |
| Form script | Case form: Convert to Work Order, Resolve Case and Cancel Case | BL22.3–BL22.4 |
| Form script | Work order product and service forms | BL08.3–BL08.5, BL08.9 |
| Code component | Work Order Lines: ticking, quantity, adding and scanning on the booking and Technician work order forms (D49), by asset when there are several incidents (D55) | BL08.12, BL08.13, BL08.15 |
| Form script | Time entry form | BL10.1–BL10.2, BL10.4 |
| Form script | Agreement booking setup form, and the Generate Work Order command on booking dates | BL16.3, BL16.11 |
| Form script | Work order, incident type and agreement booking service task forms, and the service task type form | Defaults from the task type ([table specification](../02-data-model/tables/ofs_workorderservicetask.md)), BL17.4 |
| Business rule | Bookable Resource Booking | BL05.1 (End after Start) |
| Business rule | Agreement | BL16.1 (End Date on or after Start Date) |
| Business rule | Work Order | BL22.7 (Case only when set) |
| Plugin | Case | BL22.2, BL22.8 |
| Plugin | Email | BL22.12 (email written on a case), BL22.18 (email received on a case) |
| Custom API | Process Case Email, called by a cloud flow on every received email | BL22.10–BL22.11, BL22.15 |
| Schedule board code | Board, a PCF control on a custom page (D37) | BL04.9, BL05.3, BL05.10, BL13.9–BL13.11, BL15, BL18.5–BL18.7, BL19.2–BL19.3, BL20.2–BL20.8, BL21.2, BL21.5, BL21.7–BL21.9, BL21.11, BL21.14, BL21.18, BL21.19 (the crew planner is the same code on a custom page of its own) |
| Planning code | Shared by the board and My work: eligibility, the suggested order, travel | BL21.5, BL21.6, BL21.11, BL21.19 |
| Availability code | Shared by the board, the work hours editor and the resource work hours calendar | BL13.1–BL13.8 |
| PCF control | Attachment Viewer, Case Emails and Case Inbox, on the case form and the Case Inbox view | BL22.16–BL22.18 |
| Form script | Case form and commands | BL22.3–BL22.4, BL22.18 |
| PCF control | Work hours editor on the template form | BL13.13 |
| PCF control | Work hours calendar on the resource form | Shows the result of BL13.1–BL13.8 |
| PCF control | Recurrence editor on the agreement booking setup form | BL16.17 |
| PCF control | Time Only: time-of-day fields on agreement forms | Preferred Start Time, Time Window, Record Generation Time (D41) |
| PCF control | Email Template: picks the queue's Response Email Template like a lookup | BL22.11 |

Everything else is configuration, or needs nothing built.

## Main Microsoft references

[Work order and booking status](https://learn.microsoft.com/en-us/dynamics365/field-service/work-order-status-booking-status) · [Create a work order](https://learn.microsoft.com/en-us/dynamics365/field-service/create-work-order) · [Field Service architecture](https://learn.microsoft.com/en-us/dynamics365/field-service/field-service-architecture) · [Incident types](https://learn.microsoft.com/en-us/dynamics365/field-service/configure-incident-types) · [Products and services](https://learn.microsoft.com/en-us/dynamics365/field-service/create-product-or-service) · [Field Service settings](https://learn.microsoft.com/en-us/dynamics365/field-service/configure-default-settings) · [Manual scheduling](https://learn.microsoft.com/en-us/dynamics365/common-scheduler/schedule-board-manual-scheduling) · [Business rules](https://learn.microsoft.com/en-us/power-apps/maker/data-platform/data-platform-create-business-rule)

## Review scenario

A dispatcher books Monday's visit for a pump failure against the job's primary requirement (BL04.1, BL05.1). The technician sees it in their app (BL11.2) and sets the booking to In Progress, so the job is In Progress (BL06.2a). They record 45 minutes (BL10.1), mark the replacement part as needed, and finish with Follow-up required. No other booking is open, so the job returns to Unscheduled (BL06.2e). Dispatch books Tuesday against the same requirement with a different technician, who now sees the job in their app (BL11.2). Tuesday's visit ends Completed, so the job is Completed (BL06.2c), its Completed On comes from Tuesday's Actual End Time (BL06.3), and Monday's labor and outcome remain.

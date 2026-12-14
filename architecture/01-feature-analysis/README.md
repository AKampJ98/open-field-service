# Feature analysis

The MVP scope below was approved by the project owner on 28 November 2026, with the Phase 1 sign-off. The [Field Service documentation](https://learn.microsoft.com/en-us/dynamics365/field-service/) is the product reference.

| Area | Scope | Acceptance example |
| --- | --- | --- |
| [Work Order Management](work-order-management.md) | MVP · tables approved 23 November 2026 | Does the same account-optional type accept a job both with and without an account? |
| [Customer and Contact Management](customers-and-contacts.md) | MVP · tables approved 23 November 2026 | A customer has two sites. Dispatch to the correct site and contact. |
| [Customer assets and functional locations](assets-and-service-locations.md) | MVP · tables approved 23 November 2026 | Move equipment to another site and retrieve its earlier repairs at the original address. |
| Products and services | MVP (D11) · own product catalog (D23) | Add an incident type and see its products and services on the job as Estimated, then mark them Used. Inventory is excluded (D13); warehouses are recorded on resources and product lines without stock (D50). Prices are optional (D35). |
| [Invoice basis](../03-business-logic/bl14-invoice-basis.md) | MVP (D35) | Post a completed job, export what to bill to the ERP, import it into Business Central or Finance and Operations, and mark it transferred. |
| Service tasks and inspections | MVP for service tasks from incident types (D11). Structured inspections with D42 (3 December 2026): templates, the checklist, the PDF and analysis rows (BL17). | A technician records which mandatory checks were performed. |
| [Resource management](resources-and-bookings.md) | MVP · resource types accepted (D07) · tables approved 23–24 November 2026 | Set up a user, a subcontractor contact and an equipment item as bookable resources and find each on the board. |
| [Work hours and availability](../05-custom-architecture/work-hours.md) | MVP · structure accepted (D03) | Distinguish working hours, lunch and time off on a particular date. |
| [Resource booking and scheduling](resources-and-bookings.md) | MVP · scheduling model accepted (D08, D09) · tables approved 23 November 2026 | Book a job's requirement twice in the same interval, move one visit outside working hours, then cancel it and see the released interval. |
| [Schedule board](../05-custom-architecture/schedule-board.md) | MVP · design accepted (D37) | See a resource timeline, find free time for a requirement, and book or move a visit by drag and drop or with the standard booking form. |
| Agreements and recurring work | MVP (D41) · [BL16](../03-business-logic/bl16-agreements.md) · [design](../05-custom-architecture/agreements.md) · agreement invoices later | Activate a one-year agreement with a monthly visit on the 8th: each work order appears 7 days before its visit, booked to the preferred technician, and never twice for the same date. |
| Technician experience | MVP · offline parity with Field Service mobile (D26) · [offline profile](../04-components/mobile-offline-profile.md) | Find assigned visits, read site details and record the outcome on a phone. |
| Service history and time registration | MVP · manual [time entries](../02-data-model/tables/ofs_timeentry.md) (D16) | Show actual labor by technician and visit after a reschedule. |
| Barcode scanning | Built (D43) · 4 December 2026: scanner on Asset Tag and Product ID, search by scanning, and Scan on the work order's products ([BL08.12](../03-business-logic/bl08-products-and-services.md), in the Work Order Lines component since D49) | A technician scans a pump's label to open the asset, then scans a filter's barcode to add it to the job. |
| [Territories](../03-business-logic/bl18-territories.md) | Built (D44) · 4 December 2026 | A work order at postal code 8000 gets the Aarhus territory, and the board filtered to Aarhus shows Aarhus's technicians and work. |
| [Preferred resources](../03-business-logic/bl19-preferred-resources.md) | Built (D45) · 4 December 2026. Only Preferred: no Restricted | City Lifts prefers Anna: Find availability for its job shows Anna first with a heart. |
| [Crews](../03-business-logic/bl20-crews.md) | Built (D46) · 4 December 2026 · [design](../05-custom-architecture/crews.md) · pools later (D19) | Put Anna and Ben on Install team 1 for the week, drop a job on the crew, and see each get their own booking. |
| AI scheduling and automatic route optimization | Excluded from MVP | Dispatchers choose resources manually. |

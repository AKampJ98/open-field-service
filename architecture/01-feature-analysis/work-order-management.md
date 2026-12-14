# Work Order Management

**Feature assessment · MVP, approved 28 November 2026.**

A dispatcher needs a durable record of the work requested, the customer receiving service, and whether the job is still open. Start here because the customer, booking, task and service-history specifications all need a stable definition of the job they reference.

## Microsoft product findings and scope

| Capability | Dynamics 365 Field Service | Open Field Service | Priority |
| --- | --- | --- | --- |
| Intake | A dispatcher can create a work order manually. Cases, opportunities and agreements are other entry points. | Start with manual intake. Select a work order type, enter a description and apply the type’s account requirement. Generate a reference that a dispatcher can give the customer. | MVP for manual intake. Defer integrations. |
| Customer context | Administrators configure account requiredness by work order type. An optional type accepts jobs with or without an account. | Match that behavior. Support a reported-by contact with no account, or an internal location (D12). Use a direct service address, then the functional location, the service account and finally the reported-by contact's address for on-site work. | MVP |
| Assignment | A work order can have multiple bookings. Booking status influences job status. | Generate a primary resource requirement for each job (D08). Keep resource and appointment times on bookings against it. Show scheduling progress from related visits. Give the work order its own operational outcome. | MVP |
| Service instructions | Incident types can populate tasks, products and services. | Capture a description and one or more incidents, each with an incident type and optional asset (D11). Incident types add their products, services and service tasks to the job. Prices and posting are excluded (D13). | MVP for description, incidents, templates and lines. |
| Inspections | Service task types can carry an inspection template, a checklist the technician fills in on the work order service task, also offline, and completes with a Result. Answers can be exported as a PDF and reported through Customer Voice tables. | Templates in Field Service's format, built in a designer or imported from JSON, published as versions; the checklist on the task, with photos and repeating tables; a PDF on the work order; one analysis row per answer for views, charts and Power BI (D42, [BL17](../03-business-logic/bl17-inspections.md)). | MVP, added 3 December 2026. |
| Completion | Booking status changes can complete a job. A supervisor can review completed work before posting. | Derive operational status from visits and their completion settings. Preserve follow-up visits and cancellation history. | MVP for operational completion and posting. Posting creates an invoice basis for the ERP (D13, D35). |

Product behavior was checked against Microsoft's [creation guide](https://learn.microsoft.com/en-us/dynamics365/field-service/create-work-order), [lifecycle guide](https://learn.microsoft.com/en-us/dynamics365/field-service/work-order-status-booking-status), and [work order metadata](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_workorder).

## Dependency and licensing finding

The core app writes its own work order table and looks up the standard account, contact and owner. The site and asset lookups point to project-owned tables. The official work order table is a destination for a later licensed migration. Microsoft lists it as restricted and limits the self-reporting exception to uses that exclude delivering or completing service. [Microsoft restricted-table guidance](https://learn.microsoft.com/en-us/power-apps/maker/data-platform/data-platform-restricted-entities)

## First table review

The [Work Order specification](../02-data-model/tables/ofs_workorder.md) and [Work Order Type specification](../02-data-model/tables/ofs_workordertype.md) have separate review records, as do [Incident Type](../02-data-model/tables/ofs_incidenttype.md) and [Work Order Incident](../02-data-model/tables/ofs_workorderincident.md). The selected account behavior is recorded in [D05](../00-project-scope/decision-log.md). The [customer assessment](customers-and-contacts.md) covers household and organization intake.

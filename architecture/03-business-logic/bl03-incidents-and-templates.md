# BL03 · Incidents, incident type templates and durations

**Purpose.** Adding an issue to a job brings along the products, services and tasks it normally needs and the characteristics a resource needs for it, and the job's estimated duration follows.

**Characteristics added to BL03.5, BL03.7 and BL03.9 by the project owner on 27 November 2026 (D36).** **BL03.12–BL03.15 added by the project owner on 1 December 2026**, from the review of the same day.

## Field Service behavior

- Adding an incident type to a work order copies its products, services, service tasks and characteristics in a background job. [Create a work order](https://learn.microsoft.com/en-us/dynamics365/field-service/create-work-order) · [Incident types](https://learn.microsoft.com/en-us/dynamics365/field-service/configure-incident-types)
- The incident type's characteristics are passed to the related resource requirement, so the schedule assistant's filters are already set when the work order is booked. Each extra incident adds its characteristics, and the schedule assistant looks for one resource who can do all the incidents. (Incident types)
- Each extra incident adds its duration and items to the work order. The primary incident is the first one added, or the one set in Primary Incident Type. [Incident type overview](https://learn.microsoft.com/en-us/dynamics365/field-service/incident-type-overview)
- An incident type's estimated duration is the sum of its service task durations when those have durations. A work order's duration is the sum of its incident durations, and it passes to the resource requirement. Microsoft's example also adds a service's duration. (Incident types)
- To change an incident, Microsoft says to remove its products, services and tasks, then delete the incident. Removal is not automatic. (Incident types)
- Products must be active to be copied, and users need create rights on the line tables. (Incident types)
- The work order's primary incident fields and its primary incident stay in step. An incident type can name a default work order type, which a new work order takes when the primary incident type is chosen first. A work order type can require an incident (Incident Required). [Work order type entity](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_workordertype) · [Incident type entity](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_incidenttype)

## Rules

| # | Trigger | Result | Built with |
| --- | --- | --- | --- |
| BL03.1 | Primary Incident Type set on a work order that has no primary incident | Create a work order incident of that type with Is Primary = Yes. | **Plugin** on the work order. |
| BL03.2 | Primary Incident Type changed | Add an incident of the new type as primary and set the old one to Is Primary = No. The old incident and its lines stay for the dispatcher to remove, as in Field Service. **Accepted 24 November 2026.** | **Plugin** on the work order. |
| BL03.3 | First incident added to a work order without a primary | It becomes primary. Marking another incident primary clears the flag on the previous one. At most one primary per work order. | **Plugin** on the work order incident. |
| BL03.4 | Primary incident created or changed | Mirror its type, description, estimated duration and customer asset onto the work order's primary incident fields. | **Plugin** on the work order incident. |
| BL03.5 | Incident created | Copy the incident type's description and estimated duration if the incident has none. Then copy each template line once, linked to the incident and its customer asset: Incident Type Product → Work Order Product (Line Status Estimated, product, unit, Estimate Quantity and Quantity from the template, and Unit Amount from the product's List Price, as BL08.9 does on the form); Incident Type Service → Work Order Service (Estimated, Estimate Duration and Duration from the template); Incident Type Service Task → Work Order Service Task (task type, estimated duration, description, line order, and inspection template: the incident type task's, otherwise the task type's, [BL17.4](bl17-inspections.md)); Incident Type Characteristic → [Requirement Characteristic](../02-data-model/tables/ofs_requirementcharacteristic.md) on the incident's Resource Requirement, otherwise the work order's primary requirement (characteristic, Name = the characteristic's name, Work Order Incident). An incident generated from an agreement whose items were already copied onto the agreement gets the agreement's lines instead, so this copy is skipped for it ([BL16.9](bl16-agreements.md)). | **Plugin** on the work order incident, running in the background, as Field Service does. |
| BL03.6 | Template copy finds an inactive product or task type | Skip that line and add a note to the work order timeline naming it. | **Plugin** (same background step). |
| BL03.7 | Copy runs again for the same incident, for example after a retry or an offline sync | Do not create the lines or characteristics twice. | **Plugin** (same background step): it checks for lines and characteristics already copied for the incident. |
| BL03.8 | Incident type template edited later | Existing work orders are unchanged. The copy is one-time. Microsoft does not state it for work orders. **Accepted 27 November 2026.** | Nothing to build: the copy only runs when an incident is created. |
| BL03.9 | Incident deleted | Its lines stay on the work order, and its characteristics on the requirement, and they lose their incident link. The dispatcher removes unwanted Estimated lines. This matches Microsoft's guidance. **Accepted 24 November 2026.** | **Config:** the incident's relationships to its lines and requirement characteristics remove the link when the incident is deleted. |
| BL03.10 | Durations | Incident Type Estimated Duration = sum of its service task durations when they have durations, otherwise entered by hand. Incident Estimated Duration comes from its type. Work order primary requirement duration = sum of incident estimated durations plus the Estimate Duration of the work order's services, as in Microsoft's example ([BL04](bl04-resource-requirement.md)). **Accepted 24 November 2026.** | **Plugin** on the incident type service task for the incident type's duration. The rest comes from BL03.5 and BL04.2. |
| BL03.11 | Incident customer asset chosen | Any active asset. The standard lookup filter cannot reach the work order's account from an incident, so the list is not filtered ([BL12](bl12-assets-and-locations.md)). | **Lookup view:** the standard lookup, not filtered. Nothing to build. |
| BL03.12 | Primary Incident Description, Primary Incident Estimated Duration or Primary Incident Customer Asset edited on the work order | The change is copied to the primary incident, so the two stay in step and the next change to the incident doesn't overwrite it. A new duration then reaches the requirement (BL04.2). Primary Incident Type keeps its own rules (BL03.1, BL03.2). | **Plugin** on the work order (WorkOrderPostUpdate). It skips changes it made itself (BL03.4), so the two never loop. |
| BL03.13 | Primary incident deleted or deactivated | The work order's oldest other active incident becomes primary and is copied to the work order (BL03.3, BL03.4). With no active incident left, the work order's Primary Incident Type, Description, Estimated Duration and Customer Asset are cleared. | **Plugin** on the work order incident (IncidentPostOperation, on delete and on deactivate). |
| BL03.14 | Primary Incident Type chosen on a work order that has no Work Order Type | Work Order Type takes the incident type's Default Work Order Type, and that type's own rules then apply (BL01.2, BL03.15). A type already chosen is never replaced. | **Form script** on the work order forms (Work Order, Technician and Booking - Work Order). Works offline, because incident types are in the offline profile. |
| BL03.15 | Work Order Type with Incident Required = Yes | Primary Incident Type is required. As with BL01.2, the requirement is set on new work orders and whenever the type changes, so existing work orders without an incident can still be saved when an administrator changes the setting. | **Form script** on the work order forms, as BL01.2. The column is [Incident Required](../02-data-model/tables/ofs_workordertype.md) on Work Order Type. Imports and integrations are not checked, as with BL01.2. |

## Offline

The copied lines appear shortly after saving, or after an offline device syncs, as in Field Service.

## Differences from Field Service

Characteristics are copied without a rating, because ratings are not included (D36).

## Open questions

None. **Closed 1 December 2026:** the four questions from the review of the same day were accepted by the project owner as proposed and built as BL03.12–BL03.15. Incident Required is a new column on Work Order Type, approved by the owner (D21).

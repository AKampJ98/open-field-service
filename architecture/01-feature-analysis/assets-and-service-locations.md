# Customer assets and functional locations

**Feature assessment · MVP, approved 28 November 2026.** The location answers where to go. The asset identifies the unit to repair. Both can outlast a customer's occupancy or an individual job.

| Capability | Microsoft reference behavior | Scope and acceptance example |
| --- | --- | --- |
| Find a site | Functional locations form hierarchies and can be associated with multiple accounts. | MVP. A dispatcher can select the same building for two tenants, distinguish similarly named rooms by their parents, and select a site for internal service. A shared building alone gives no access to another tenant’s assets. |
| Identify equipment | Assets have names, tags, account, location and optional parent equipment. | MVP. Two units with the same name remain independently selectable using tag and location. Show the assigned technician only the equipment and history their role permits. |
| Preserve service history | Field Service associates assets with work order incidents and related service records. | MVP. Retrieve work orders by primary asset or incident asset. After a pump moves, its previous repair still identifies its former site. Related bookings provide the actual visit dates and technicians. |
| Extend service history | A single Microsoft work order can cover multiple incidents or assets. | MVP (D11). Each work order incident can reference its own asset, so one job can cover several units. Per-task assets, a full transfer ledger, warranties, IoT and predictive maintenance require separate feature reviews. |

Microsoft sources include [functional locations](https://learn.microsoft.com/en-us/dynamics365/field-service/functional-locations), [asset metadata](https://learn.microsoft.com/en-us/dynamics365/developer/reference/entities/msdyn_customerasset), and [asset service history](https://learn.microsoft.com/en-us/dynamics365/field-service/service-history).

## Individual table reviews

1. [Functional Location](../02-data-model/tables/ofs_functionallocation.md) defines addresses, hierarchy, shared customer associations and migration of account–site pairs.
2. [Customer Asset](../02-data-model/tables/ofs_customerasset.md) defines asset identity, current assignments, equipment hierarchies, replacement and links to prior jobs.
3. [Incident Type](../02-data-model/tables/ofs_incidenttype.md) and [Work Order Incident](../02-data-model/tables/ofs_workorderincident.md) connect several assets to one work order (D11).

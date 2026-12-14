# Territory

**Design accepted (D44) · project owner · 4 December 2026 · built 4 December 2026.**

**Standard Dataverse table · logical name `territory` · built-in table reuse, as for Account and Contact (D06).**

A region that groups customers, work orders and technicians, such as "North" or "Aarhus", so dispatchers can plan one region at a time ([BL18](../../03-business-logic/bl18-territories.md)). Field Service uses this same standard table for its service territories, so Open Field Service doesn't mirror it: it reuses it. The table exists in a Dataverse environment without Dynamics 365 apps (checked in the development environment, 4 December 2026); confirm in the clean-environment test, as for the product catalog (D23). Organization owned. [Territory reference](https://learn.microsoft.com/en-us/power-apps/developer/data-platform/reference/entities/territory) · [Service territories in Field Service](https://learn.microsoft.com/en-us/dynamics365/field-service/set-up-territories)

| Standard field | Type and use | Proposed behavior |
| --- | --- | --- |
| territoryid | GUID, identity | Preserve in place. Across environments, keep a source-to-destination cross-reference. |
| name | Text, 200, Territory Name | Required by the platform. Shown in the board's territory filter and on accounts, work orders and requirements. |
| description | Multiline text, 2,000 | Optional. What the region covers. |
| managerid | Optional lookup to user | Can name the dispatcher responsible. Not used by logic. |
| parentterritoryid, transactioncurrencyid, entityimage | Hierarchy, currency, image | Not used. Territories are a flat list in this version. |

**Relationships.** A territory has many [resource territories](ofs_resourceterritory.md) (the technicians who work in it) and [postal codes](ofs_postalcode.md), and is the Service Territory of accounts and work orders and the Territory of requirements. A resource territory restricts deleting a territory; postal codes are deleted with it. Deactivate a territory that is no longer used.

**Microsoft differences.** None in structure: Field Service uses this table. Territory hierarchies (Parent) and currencies aren't used.

**Migration and acceptance.** In the same environment, the rows are already Field Service's. Across environments, match by name before accounts, resources and work orders.

**Access.** Administrators create and change territories; dispatchers and technicians read them ([security](../../07-technical-and-licensing/security-and-access.md)).

# Customer Asset

**Approved · project owner · 23 November 2026. Barcode scanning on Asset Tag accepted and built with D43 · 4 December 2026.**

## A. General information

A particular piece of equipment across repairs and changes of location. Schema name `ofs_CustomerAsset`, logical name `ofs_customerasset`, custom user/team-owned table mirroring `msdyn_customerasset` (D22). Migration priority is high because work-order history references the equipment. [Microsoft asset metadata](https://learn.microsoft.com/en-us/dynamics365/developer/reference/entities/msdyn_customerasset)

## B. Field definitions

| Display name | Logical name | Data type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Customer Asset | ofs_customerassetid | GUID, primary key | Yes | Generated | — | msdyn_customerassetid | Cross-reference | Stable across moves, ownership changes and renames. |
| Name | ofs_name | Text, 100 | Yes | None | — | msdyn_name | Transfer | Technician-readable equipment name. |
| Asset Tag | ofs_assettag | Text, 100 | Optional | None | — | msdyn_assettag | Transfer | Operator-assigned label, searchable. On phones it can be scanned from the asset's barcode or QR label, and the app's search finds the asset by scanning (D43). |
| Account | ofs_account | Lookup | Optional | None | account | msdyn_account | Resolve when present | Customer responsible for this asset. |
| Functional Location | ofs_functionallocation | Lookup | Optional | None | ofs_functionallocation | msdyn_functionallocation | Resolve when present | A portable asset may have no location. |
| Parent Asset | ofs_parentasset | Lookup | Optional | None | ofs_customerasset | msdyn_parentasset | Resolve parent first | Identifies a component of a larger unit. |
| Top-Level Asset | ofs_masterasset | Lookup | Optional | Root of the parent chain | ofs_customerasset | msdyn_masterasset | Resolve root first | The highest asset in the hierarchy. Filled in automatically, as in Field Service (BL12.1). |
| Owner | ownerid | Owner | Yes | Creating user | systemuser / team | ownerid | Resolve owner | Dataverse record stewardship. |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Map | Retired equipment retains service history. |

Serial number was removed under D21: Field Service has no such column. Field Service columns not included: msdyn_product, msdyn_customerassetcategory, msdyn_latitude / msdyn_longitude, msdyn_manufacturingdate, msdyn_registrationstatus, the IoT columns and msdyn_workorderproduct. [Field Service extension](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_customerasset)

## C. Relationships

Each asset has at most one current account, location, parent and top-level asset. A work order identifies one primary incident customer asset, and further assets through its [work order incidents](ofs_workorderincident.md) (D11). Work order products, services and service tasks can also reference an asset. Restrict deletion of an asset with service history or child components.

## D. Choices and status values

Active and Inactive. An inactive asset remains visible on its completed jobs.

## E. Business logic dependencies

| Action | Check | Result |
| --- | --- | --- |
| Register equipment | Name supplied. Compare tag, account and location for possible duplicates. | Present potential matches for review. |
| Select equipment on a job or incident | Asset active and visible to the user. On the work order the list shows the service account's assets through standard lookup filtering (BL12). | Preserve the job's account and destination. |
| Move equipment | None. | Update the asset's location. Earlier and open jobs keep their own location and address. |
| Replace equipment | Retire the original asset and register the replacement as its own identity. | Earlier repairs remain attributable to the original unit. |

## F. Design and migration decisions

Asset history is the union of work orders, incidents, products, services and tasks that reference the unit (D11). Map accounts and locations before assets, top-level and parent assets before components, assets before work orders and incidents. For a relocated pump, the expected result after repeat import is one asset, its current location, and two jobs with their own locations.

## G. Open questions

None. **Closed 27 November 2026:** household equipment doesn't reference a contact, and there is no dated movement ledger, because Field Service's customer asset has neither (D12, D21). The reported-by contact stays on the job, and the asset's work orders give its history.

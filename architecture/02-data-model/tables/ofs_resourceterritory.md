# Resource Territory

**Design accepted (D44) · project owner · 4 December 2026 · built 4 December 2026.**

## A. General information

Puts a resource in a territory. A resource can be in several territories, for example a technician who covers North and Aarhus ([BL18](../../03-business-logic/bl18-territories.md)). The schedule board's territory filter shows the resources of the chosen territories. Schema name `ofs_ResourceTerritory`, logical name `ofs_resourceterritory`, user/team owned, mirroring `msdyn_resourceterritory` (D22). [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_resourceterritory)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Resource Territory | ofs_resourceterritoryid | GUID | Yes | Generated | — | msdyn_resourceterritoryid | Cross-reference | |
| Name | ofs_name | Text, 100, primary name | Optional | None | — | msdyn_name | Map | |
| Resource | ofs_resource | Lookup | Yes | Parent resource | ofs_bookableresource | msdyn_resource | Map resource first | Parental: deleted with the resource. |
| Territory | ofs_territory | Lookup | Yes | None | territory | msdyn_territory | Map territory first | A territory with resources can't be deleted (restrict). |
| Owner | ownerid | Owner | Yes | Creating user | systemuser / team | ownerid | Resolve | |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Map | Only active rows count. |

## C. Relationships

Many rows per [Bookable Resource](ofs_bookableresource.md) and per [Territory](territory.md). The resource form and the territory form show them as subgrids (SR05).

## D. Choices and status values

Active and Inactive.

## E. Business logic dependencies

[BL18](../../03-business-logic/bl18-territories.md): set-up (BL18.1), the board's territory filter (BL18.5) and the Find availability chip (BL18.7).

## F. Design and migration decisions

Follows Field Service (D17, D22). Import after resources and territories.

## G. Open questions

None.

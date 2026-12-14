# Requirement Characteristic

**Design accepted (D36) · project owner · 27 November 2026.**

## A. General information

A [characteristic](ofs_characteristic.md) the resource booked for a [requirement](ofs_resourcerequirement.md) must have. Rows are copied from the incident types on the work order, or added by hand on the requirement. Schema name `ofs_RequirementCharacteristic`, logical name `ofs_requirementcharacteristic`, user/team owned through its requirement (parental), mirroring `msdyn_requirementcharacteristic` (D22). [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_requirementcharacteristic) · [Set up characteristics](https://learn.microsoft.com/en-us/dynamics365/field-service/set-up-characteristics)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Requirement Characteristic | ofs_requirementcharacteristicid | GUID | Yes | Generated | — | msdyn_requirementcharacteristicid | Cross-reference | |
| Name | ofs_name | Text, 100, primary name | Optional | The characteristic's name, when copied (BL03.5) | — | msdyn_name | Map | Field Service requires it on its form. Here, views show the characteristic, so a row added by hand needs no name. |
| Resource Requirement | ofs_resourcerequirement | Lookup | Yes | Parent requirement | ofs_resourcerequirement | msdyn_resourcerequirement | Map requirement first | Parental, as in Field Service. |
| Characteristic | ofs_characteristic | Lookup | Yes | None | ofs_characteristic | msdyn_characteristic | Map characteristic first | |
| Work Order Incident | ofs_workorderincident | Lookup | Optional | The incident it was copied from | ofs_workorderincident | msdyn_workorderincident | Map incident first | Empty on rows added by hand. |
| Owner | ownerid | Owner | Yes | The requirement's owner | systemuser / team | ownerid | — | Follows the requirement (parental). |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Map | A dispatcher removes a characteristic by deactivating it. Inactive rows don't count. |

Field Service columns not included: msdyn_ratingvalue (D36), msdyn_workorder (the requirement already names the work order) and msdyn_requirementsystemuse (internal use).

## C. Relationships

- Many rows per requirement. Deleting, assigning or sharing the requirement does the same to its characteristics (parental), as in Field Service.
- Deleting a characteristic that a row references is restricted, as in Field Service.
- Deleting the incident a row was copied from removes the link and keeps the row, as in Field Service ([BL03](../../03-business-logic/bl03-incidents-and-templates.md), BL03.9).

## D. Choices and status values

None beyond Status.

## E. Business logic dependencies

- Copied from the incident type when an incident is added, once per incident (BL03.5, BL03.7). The copy goes to the incident's requirement, which is the work order's primary requirement by default.
- Dispatchers add or deactivate rows in the subgrid on the requirement form (SR05).
- The schedule board's Find availability looks for resources that have all of the requirement's active characteristics. Two incidents needing the same characteristic give two rows, and they count as one ([BL15](../../03-business-logic/bl15-schedule-board.md), BL15.11).

## F. Design decisions

Follows Field Service (D17, D22), without the rating (D36). Not in the offline profile: technicians don't need it. **Migration:** import after requirements, work order incidents and characteristics. Field Service may copy incident type characteristics itself when incidents are imported, so check for duplicates.

## G. Open questions

None.

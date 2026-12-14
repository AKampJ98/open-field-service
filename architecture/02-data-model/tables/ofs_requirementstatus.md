# Requirement Status

**Approved · project owner · 23 November 2026.**

## A. General information

Configurable status records for resource requirements. Schema name `ofs_RequirementStatus`, logical name `ofs_requirementstatus`, user/team owned as in Microsoft's table, mirroring `msdyn_requirementstatus` (D22). [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_requirementstatus)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Requirement Status | ofs_requirementstatusid | GUID | Yes | Generated | — | msdyn_requirementstatusid | Cross-reference | |
| Name | ofs_name | Text, 100 | Yes | None | — | msdyn_name | Map | |
| Requirement Status | ofs_status | Choice: Active, Completed, Canceled | Yes | Active | — | msdyn_status (Microsoft values 690970000, 690970001, 690970002) | Map by label | Project values (D20). |
| Owner | ownerid | Owner | Yes | Creating administrator | systemuser / team | ownerid | Resolve | |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Map | |

## C. Relationships

One status classifies zero to many [resource requirements](ofs_resourcerequirement.md) through `ofs_status`. Restrict deletion while referenced.

## D. Choices and status values

Seeded records: Active, Completed and Canceled, one per choice value. Microsoft's page does not state its seeded records. Its booking setup metadata refers to default Active, Completed and Canceled statuses.

## E. Business logic dependencies

New requirements get the default Active status. The work order lifecycle sets the default Completed or Canceled status. [Booking Setup Metadata](ofs_bookingsetupmetadata.md) names each default (D31) (see [Resource Requirement](ofs_resourcerequirement.md)).

## F. Design and migration decisions

Match statuses by Requirement Status choice and name before importing requirements.

## G. Open questions

None.

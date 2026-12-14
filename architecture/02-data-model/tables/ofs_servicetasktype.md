# Service Task Type

**Approved · project owner · 23 November 2026. Inspection columns accepted with D42 · 3 December 2026.**

## A. General information

Catalog of task types a technician performs, for example Check pressure. Required by incident type service tasks and work order service tasks. Schema name `ofs_ServiceTaskType`, logical name `ofs_servicetasktype`, user/team owned, mirroring `msdyn_servicetasktype` (D22). [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_servicetasktype)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Service Task Type | ofs_servicetasktypeid | GUID | Yes | Generated | — | msdyn_servicetasktypeid | Cross-reference | |
| Name | ofs_name | Text, 200 | Yes | None | — | msdyn_name | Map | |
| Description | ofs_description | Multiline text, 2,000 | Optional | None | — | msdyn_description | Map | Instructions shown on the task. |
| Estimated Duration | ofs_estimatedduration | Whole number, minutes | Optional | None | — | msdyn_estimatedduration | Map | Default for tasks of this type. |
| Has Inspection | ofs_inspectionenabled | Yes/No | Yes | No | — | msdyn_inspectionenabled | Map | Yes when the row has an inspection template. Set automatically and read-only on the form (BL17.4). |
| Inspection Template | ofs_inspection | Lookup | Optional | None | ofs_inspection | msdyn_inspection | Map template first | The inspection tasks of this type get (D42). Only published templates are offered (BL17.4). A template used by a task type can't be deleted (restrict). |
| Owner | ownerid | Owner | Yes | Creating administrator | systemuser / team | ownerid | Resolve | |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Map | |

Inspection columns added with D42 (3 December 2026).

## C. Relationships

One type is referenced by many incident type service tasks and work order service tasks through `ofs_tasktype`. Restrict deletion while referenced.

## D–G

Active and Inactive. Has Inspection follows the template, and new incident type, agreement and work order service tasks take the type's template ([BL17.4](../../03-business-logic/bl17-inspections.md)). Match types by name before incident types and work orders. No open questions.

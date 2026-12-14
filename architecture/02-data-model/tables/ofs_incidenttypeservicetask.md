# Incident Type Service Task

**Approved · project owner · 23 November 2026. Inspection columns accepted with D42 · 3 December 2026.**

## A. General information

A task an incident type requires, copied to the work order (D11). Schema name `ofs_IncidentTypeServiceTask`, logical name `ofs_incidenttypeservicetask`, user/team owned, mirroring `msdyn_incidenttypeservicetask` (D22). [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_incidenttypeservicetask)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Incident Type Service Task | ofs_incidenttypeservicetaskid | GUID | Yes | Generated | — | msdyn_incidenttypeservicetaskid | Cross-reference | |
| Name | ofs_name | Text, 200 | Optional | Task type name | — | msdyn_name | Map | |
| Incident Type | ofs_incidenttype | Lookup | Yes | Parent | ofs_incidenttype | msdyn_incidenttype | Map type first | |
| Task Type | ofs_tasktype | Lookup | Yes | None | ofs_servicetasktype | msdyn_tasktype | Map task type first | |
| Estimated Duration | ofs_estimatedduration | Whole number, minutes | Optional | From task type | — | msdyn_estimatedduration | Map | |
| Description | ofs_description | Multiline text, 2,000 | Optional | From task type | — | msdyn_description | Map | |
| Line Order | ofs_lineorder | Whole number | Optional | Next number | — | msdyn_lineorder | Map | |
| Has Inspection | ofs_inspectionenabled | Yes/No | Yes | No | — | msdyn_inspectionenabled | Map | Yes when the row has an inspection template. Set automatically and read-only on the form (BL17.4). |
| Inspection Template | ofs_inspection | Lookup | Optional | From task type | ofs_inspection | msdyn_inspection | Map template first | Copied to the work order's task (BL03.5). Only published templates are offered (BL17.4). Deleting the template removes the link. |
| Owner, Status | ownerid, statecode / statuscode | Standard | Yes | — | — | Same | Map | |

Inspection columns added with D42 (3 December 2026).

## C–G

Many lines per incident type. Copied as Work Order Service Tasks. Map after incident types and task types. No open questions.

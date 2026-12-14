# Incident Type Service

**Approved · project owner · 23 November 2026.**

## A. General information

A service an incident type normally needs, copied to the work order (D11). Schema name `ofs_IncidentTypeService`, logical name `ofs_incidenttypeservice`, user/team owned, mirroring `msdyn_incidenttypeservice` (D22). Services are product records of type Service (D23). [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_incidenttypeservice)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Incident Type Service | ofs_incidenttypeserviceid | GUID | Yes | Generated | — | msdyn_incidenttypeserviceid | Cross-reference | |
| Name | ofs_name | Text, 200 | Optional | Service name | — | msdyn_name | Map | |
| Incident Type | ofs_incidenttype | Lookup | Yes | Parent | ofs_incidenttype | msdyn_incidenttype | Map type first | |
| Service | ofs_service | Lookup | Yes | None | ofs_product, type Service | msdyn_service | Map product first | |
| Unit | ofs_unit | Lookup | Yes | Product's default unit | ofs_uom | msdyn_unit | Map unit first | |
| Duration | ofs_duration | Whole number, minutes | Yes | None | — | msdyn_duration | Map | |
| Description | ofs_description | Multiline text, 2,000 | Optional | None | — | msdyn_description | Map | |
| Line Order | ofs_lineorder | Whole number | Optional | Next number | — | msdyn_lineorder | Map | |
| Owner, Status | ownerid, statecode / statuscode | Standard | Yes | — | — | Same | Map | |

Field Service columns not included: msdyn_internaldescription, msdyn_appliedsuggestionresult.

## C–G

Many lines per incident type. Copied as Work Order Services with Line Status Estimated. Map after incident types and products. No open questions.

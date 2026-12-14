# Incident Type Characteristic

**Design accepted (D36) · project owner · 27 November 2026.**

## A. General information

A [characteristic](ofs_characteristic.md) a job of this [incident type](ofs_incidenttype.md) needs, copied to the requirement when an incident is added (D11, D36). Schema name `ofs_IncidentTypeCharacteristic`, logical name `ofs_incidenttypecharacteristic`, user/team owned, mirroring `msdyn_incidenttypecharacteristic` (D22). Microsoft: "The duration and characteristics are passed to the related Resource Requirement for scheduling." [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_incidenttypecharacteristic) · [Incident types](https://learn.microsoft.com/en-us/dynamics365/field-service/configure-incident-types)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Incident Type Characteristic | ofs_incidenttypecharacteristicid | GUID | Yes | Generated | — | msdyn_incidenttypecharacteristicid | Cross-reference | |
| Name | ofs_name | Text, 100, primary name | Optional | None | — | msdyn_name | Map | |
| Incident Type | ofs_incidenttype | Lookup | Yes | Parent | ofs_incidenttype | msdyn_incidenttype | Map type first | |
| Characteristic | ofs_characteristic | Lookup | Yes | None | ofs_characteristic | msdyn_characteristic | Map characteristic first | |
| Owner, Status | ownerid, statecode / statuscode | Standard | Yes | — | — | Same | Map | |

Field Service columns not included: msdyn_ratingvalue (D36).

## C–G

Many rows per incident type, shown as a subgrid on the incident type form (SR05). Deleting an incident type deletes its characteristics, as in Field Service. Incident types are rarely deleted, because deletion is restricted while they are referenced. When an incident of this type is added to a work order, each row is copied once as a [Requirement Characteristic](ofs_requirementcharacteristic.md) ([BL03](../../03-business-logic/bl03-incidents-and-templates.md), BL03.5). Changing the template later doesn't change existing requirements (BL03.8). Map after incident types and characteristics. No open questions.

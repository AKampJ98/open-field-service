# Agreement Booking Incident

**Design accepted (D41) · project owner · 1 December 2026.**

## A. General information

An issue each generated work order gets, such as "Annual lift inspection" for one lift, optionally for a customer asset. Schema name `ofs_AgreementBookingIncident`, logical name `ofs_agreementbookingincident`, user/team owned, mirroring `msdyn_agreementbookingincident` (D22). [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_agreementbookingincident)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Agreement Booking Incident | ofs_agreementbookingincidentid | GUID | Yes | Generated | — | msdyn_agreementbookingincidentid | Cross-reference | |
| Name | ofs_name | Text, 100 | Optional | The incident type's name | — | msdyn_name | Map | |
| Agreement | ofs_agreement | Lookup | Yes | The setup's agreement (column mapping) | ofs_agreement | msdyn_agreement | Map agreement first | |
| Agreement Booking Setup | ofs_agreementbookingsetup | Lookup | Yes | Parent | ofs_agreementbookingsetup | msdyn_agreementbookingsetup | Map setup first | |
| Incident Type | ofs_incidenttype | Lookup | Yes | None | ofs_incidenttype | msdyn_incidenttype | Map type first | |
| Description | ofs_description | Multiline text, 8,000 | Optional | From incident type (BL16.4) | — | msdyn_description | Transfer | |
| Estimated Duration | ofs_estimatedduration | Whole number, minutes | Optional | From incident type (BL16.4) | — | msdyn_estimatedduration | Map | |
| Customer Asset | ofs_customerasset | Lookup | Optional | None | ofs_customerasset | msdyn_customerasset | Map asset first | The generated work order incident's asset. |
| Functional Location | ofs_functionallocation | Lookup | Optional | None | ofs_functionallocation | msdyn_functionallocation | Map location first | The first incident's location is the generated work order's Functional Location (BL16.9). |
| Incident Items Copied | ofs_incidentitemscopied | Yes/No | Yes | No | — | msdyn_incidentitemscopied | Map | Yes when the incident type's products, services and service tasks were copied onto the agreement (BL16.4). Read-only. |
| Owner | ownerid | Owner | Yes | Creating user | systemuser / team | ownerid | Resolve | |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Map | Only active incidents are copied to work orders. |

Field Service columns not included: msdyn_internalflags.

## C. Relationships

- A booking setup and an agreement each have many incidents, deleted with them (parental).
- An incident can have [products](ofs_agreementbookingproduct.md), [services](ofs_agreementbookingservice.md) and [service tasks](ofs_agreementbookingservicetask.md). Deleting the incident keeps them and removes their link, as for work order incidents (BL03.9).
- A [Work Order Incident](ofs_workorderincident.md) generated from it names it in Agreement Booking Incident.

## D. Choices and status values

None.

## E. Business logic dependencies

[BL16](../../03-business-logic/bl16-agreements.md): copy from the incident type (BL16.4), work order incidents and lines when a work order is generated (BL16.9).

## F. Design and migration decisions

Follows Field Service (D17, D22). Characteristics are not copied onto the agreement, because Field Service has no agreement table for them. Generated work orders get them from the incident type, as any incident does (BL03.5).

## G. Open questions

None.

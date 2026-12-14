# Agreement Booking Service

**Design accepted (D41) · project owner · 1 December 2026.**

## A. General information

A service each generated work order gets, added by hand or copied from an incident type (BL16.4). Schema name `ofs_AgreementBookingService`, logical name `ofs_agreementbookingservice`, user/team owned, mirroring `msdyn_agreementbookingservice` (D22). Services are products of type Service (D23). [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_agreementbookingservice)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Agreement Booking Service | ofs_agreementbookingserviceid | GUID | Yes | Generated | — | msdyn_agreementbookingserviceid | Cross-reference | |
| Name | ofs_name | Text, 200 | Optional | Service name | — | msdyn_name | Map | |
| Agreement | ofs_agreement | Lookup | Yes | The setup's agreement (column mapping) | ofs_agreement | msdyn_agreement | Map agreement first | |
| Agreement Booking Setup | ofs_agreementbookingsetup | Lookup | Yes | Parent | ofs_agreementbookingsetup | msdyn_agreementbookingsetup | Map setup first | |
| Agreement Booking Incident | ofs_agreementbookingincident | Lookup | Optional | The incident it was copied for | ofs_agreementbookingincident | msdyn_agreementbookingincident | Map incident first | |
| Service | ofs_service | Lookup | Yes | None | ofs_product | msdyn_service | Map product first | A product of type Service. |
| Unit | ofs_unit | Lookup | Yes | Service's default unit | ofs_uom | msdyn_unit | Map unit first | |
| Duration | ofs_duration | Whole number, minutes | Optional | None | — | msdyn_duration | Map | The generated work order service's Estimate Duration and Duration. |
| Duration To Bill | ofs_durationtobill | Whole number, minutes | Optional | None | — | msdyn_durationtobill | Map | |
| Unit Amount | ofs_unitamount | Currency | Optional | The service's List Price | — | msdyn_unitamount | Map | Hourly rate, optional (BL08.9). |
| Customer Asset | ofs_customerasset | Lookup | Optional | The incident's asset | ofs_customerasset | msdyn_customerasset | Map asset first | |
| Line Order | ofs_lineorder | Whole number | Optional | Next number | — | msdyn_lineorder | Map | |
| Is Copied | ofs_iscopied | Yes/No | Yes | No | — | msdyn_iscopied | Map | Yes when copied from the incident type (BL16.4). Read-only. |
| Owner, Status | ownerid, statecode / statuscode | Standard | Yes | — | — | Same | Map | Only active lines are copied to work orders. |

Field Service columns not included: msdyn_pricelist and msdyn_currency (no price lists).

## C–G

Many lines per booking setup and agreement, deleted with them (parental). Copied to each generated work order as a Work Order Service with Line Status Estimated, linked back through Agreement Booking Service on the work order service (BL16.9). Map after booking setups, incidents and products. No open questions.

# Agreement Booking Product

**Design accepted (D41) · project owner · 1 December 2026.**

## A. General information

A product each generated work order gets, added by hand or copied from an incident type (BL16.4). Schema name `ofs_AgreementBookingProduct`, logical name `ofs_agreementbookingproduct`, user/team owned, mirroring `msdyn_agreementbookingproduct` (D22). The product and unit tables are project copies (D23). [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_agreementbookingproduct)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Agreement Booking Product | ofs_agreementbookingproductid | GUID | Yes | Generated | — | msdyn_agreementbookingproductid | Cross-reference | |
| Name | ofs_name | Text, 200 | Optional | Product name | — | msdyn_name | Map | |
| Agreement | ofs_agreement | Lookup | Yes | The setup's agreement (column mapping) | ofs_agreement | msdyn_agreement | Map agreement first | |
| Agreement Booking Setup | ofs_agreementbookingsetup | Lookup | Yes | Parent | ofs_agreementbookingsetup | msdyn_agreementbookingsetup | Map setup first | |
| Agreement Booking Incident | ofs_agreementbookingincident | Lookup | Optional | The incident it was copied for | ofs_agreementbookingincident | msdyn_agreementbookingincident | Map incident first | |
| Product | ofs_product | Lookup | Yes | None | ofs_product | msdyn_product | Map product first | |
| Unit | ofs_unit | Lookup | Yes | Product's default unit | ofs_uom | msdyn_unit | Map unit first | |
| Quantity | ofs_quantity | Decimal, 2 places, 0 to 1,000,000,000 | Yes | 1 | — | msdyn_quantity | Map | The generated work order product's Estimate Quantity and Quantity. |
| Quantity To Bill | ofs_qtytobill | Decimal, 2 places, 0 to 1,000,000,000 | Optional | None | — | msdyn_qtytobill | Map | |
| Unit Amount | ofs_unitamount | Currency | Optional | The product's List Price | — | msdyn_unitamount | Map | Optional, as on work order products (BL08.9). |
| Customer Asset | ofs_customerasset | Lookup | Optional | The incident's asset | ofs_customerasset | msdyn_customerasset | Map asset first | |
| Line Order | ofs_lineorder | Whole number | Optional | Next number | — | msdyn_lineorder | Map | |
| Is Copied | ofs_iscopied | Yes/No | Yes | No | — | msdyn_iscopied | Map | Yes when copied from the incident type (BL16.4). Read-only. |
| Owner, Status | ownerid, statecode / statuscode | Standard | Yes | — | — | Same | Map | Only active lines are copied to work orders. |

Field Service columns not included: msdyn_pricelist and msdyn_currency (no price lists).

## C–G

Many lines per booking setup and agreement, deleted with them (parental). Copied to each generated work order as a Work Order Product with Line Status Estimated, linked back through Agreement Booking Product on the work order product (BL16.9). Map after booking setups, incidents and products. No open questions.

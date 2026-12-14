# Incident Type Product

**Approved · project owner · 23 November 2026.**

## A. General information

A product an incident type normally uses, copied to the work order (D11). Schema name `ofs_IncidentTypeProduct`, logical name `ofs_incidenttypeproduct`, user/team owned, mirroring `msdyn_incidenttypeproduct` (D22). The product and unit tables are project copies (D23). [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_incidenttypeproduct)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Incident Type Product | ofs_incidenttypeproductid | GUID | Yes | Generated | — | msdyn_incidenttypeproductid | Cross-reference | |
| Name | ofs_name | Text, 200 | Optional | Product name | — | msdyn_name | Map | |
| Incident Type | ofs_incidenttype | Lookup | Yes | Parent | ofs_incidenttype | msdyn_incidenttype | Map type first | |
| Product | ofs_product | Lookup | Yes | None | ofs_product | msdyn_product | Map product first | |
| Unit | ofs_unit | Lookup | Yes | Product's default unit | ofs_uom | msdyn_unit | Map unit first | |
| Quantity | ofs_quantity | Decimal, 2 places, 0 to 1,000,000,000 | Yes | 1 | — | msdyn_quantity | Map | |
| Description | ofs_description | Multiline text, 2,000 | Optional | None | — | msdyn_description | Map | |
| Line Order | ofs_lineorder | Whole number | Optional | Next number | — | msdyn_lineorder | Map | Display order. |
| Owner, Status | ownerid, statecode / statuscode | Standard | Yes | — | — | Same | Map | |

Field Service columns not included: msdyn_internaldescription, msdyn_appliedsuggestionresult.

## C–G

Many lines per incident type. Copied as Work Order Products with Line Status Estimated when an incident of this type is added (see [Incident Type](ofs_incidenttype.md)). Map after incident types and products. No open questions.

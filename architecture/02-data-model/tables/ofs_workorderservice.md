# Work Order Service

**Approved · project owner · 23 November 2026.**

## A. General information

A service estimated for or delivered on a job, added directly or from an incident type (D11). Schema name `ofs_WorkOrderService`, logical name `ofs_workorderservice`, user/team owned, mirroring `msdyn_workorderservice` (D22). Optional prices are included for the invoice basis (D35). Costs and tax are not (D13). [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_workorderservice)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Work Order Service | ofs_workorderserviceid | GUID | Yes | Generated | — | msdyn_workorderserviceid | Cross-reference | |
| Name | ofs_name | Text, 200 | Yes | Service name | — | msdyn_name | Map | |
| Work Order | ofs_workorder | Lookup | Yes | Parent | ofs_workorder | msdyn_workorder | Map job first | |
| Service | ofs_service | Lookup | Yes | None | ofs_product, type Service | msdyn_service | Map product first | |
| Unit | ofs_unit | Lookup | Yes | Product's default unit | ofs_uom | msdyn_unit | Map unit first | |
| Line Status | ofs_linestatus | Choice: Estimated, Used | Yes | Estimated | — | msdyn_linestatus (Microsoft 690970000, 690970001) | Map by label | Project values (D20). |
| Estimate Duration | ofs_estimateduration | Whole number, minutes | Optional | From incident type | — | msdyn_estimateduration | Map | |
| Duration | ofs_duration | Whole number, minutes | Optional | Estimate duration | — | msdyn_duration | Map | Duration delivered. |
| Duration To Bill | ofs_durationtobill | Whole number, minutes | Optional | None | — | msdyn_durationtobill | Map, filling Duration when empty | What to bill. Empty means Duration, and 0 bills nothing (BL08.11, BL14.3). Exported in hours. |
| Unit Amount | ofs_unitamount | Currency | Optional | The service's List Price (BL08.9) | — | msdyn_unitamount | Map | Hourly rate. Empty means the ERP prices the line. |
| Discount % | ofs_discountpercent | Decimal, 2 places, 0 to 100 | Optional | None | — | msdyn_discountpercent | Map | |
| Total Amount | ofs_totalamount | Decimal, 2 decimals, formula column | — | Unit Amount × Duration To Bill (or Duration) / 60 × (1 − Discount % / 100) | — | msdyn_totalamount | Recalculate | Power Fx formula column (BL08.10). Empty when there is no Unit Amount; a Unit Amount of 0 also counts as none. Offline it updates when the device syncs. Built as Decimal, not Currency: formula columns can't return currency, and calculated columns can't leave the total empty (build, 30 November 2026). |
| Work Order Incident | ofs_workorderincident | Lookup | Optional | Source incident | ofs_workorderincident | msdyn_workorderincident | Map incident first | |
| Customer Asset | ofs_customerasset | Lookup | Optional | Incident's asset | ofs_customerasset | msdyn_customerasset | Map asset first | |
| Booking | ofs_booking | Lookup | Optional | Visit that delivered it | ofs_bookableresourcebooking | msdyn_booking | Map booking first | |
| Description | ofs_description | Multiline text, 2,000 | Optional | None | — | msdyn_description | Map | |
| Line Order | ofs_lineorder | Whole number | Optional | Next number | — | msdyn_lineorder | Map | |
| Agreement Booking Service | ofs_agreementbookingservice | Lookup | Optional | Set when generated from an agreement (BL16.9) | ofs_agreementbookingservice | msdyn_agreementbookingservice | Map agreement line first | The agreement line it came from (D41). |
| Owner, Status | ownerid, statecode / statuscode | Standard | Yes | — | — | Same | Map | |

Field Service columns not included: msdyn_pricelist (required in Field Service), msdyn_taxable (required), msdyn_minimumchargeduration, the other price and cost columns (msdyn_subtotal, msdyn_discountamount, msdyn_unitcost, msdyn_totalcost, msdyn_additionalcost, msdyn_commissioncosts and the estimate price and cost columns), msdyn_entitlement, msdyn_disableentitlement, msdyn_internaldescription. Dataverse adds Currency and Exchange Rate itself with the money columns.

## C–G

Many lines per work order. Lines from an incident type start as Estimated, and the technician sets Used and the duration. Duration on a service is a billing quantity, separate from labor time entries (D16). Services are billed in hours on the invoice basis (BL14.3). Migration needs destination price list and tax defaults, and fills Duration To Bill from Duration where it is empty. No further open questions.

# Work Order Product

**Approved · project owner · 23 November 2026. Warehouse added with D50 · 13 December 2026.**

## A. General information

A product estimated for or used on a job, added directly or from an incident type (D11). Schema name `ofs_WorkOrderProduct`, logical name `ofs_workorderproduct`, user/team owned, mirroring `msdyn_workorderproduct` (D22). Optional prices are included for the invoice basis (D35). Costs, tax and inventory are not (D13). The product and unit tables are project copies (D23). [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_workorderproduct)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Work Order Product | ofs_workorderproductid | GUID | Yes | Generated | — | msdyn_workorderproductid | Cross-reference | |
| Name | ofs_name | Text, 200 | Yes | Product name | — | msdyn_name | Map | |
| Work Order | ofs_workorder | Lookup | Yes | Parent | ofs_workorder | msdyn_workorder | Map job first | |
| Product | ofs_product | Lookup | Yes | None | ofs_product | msdyn_product | Map product first | |
| Unit | ofs_unit | Lookup | Yes | Product's default unit | ofs_uom | msdyn_unit | Map unit first | |
| Line Status | ofs_linestatus | Choice: Estimated, Used | Yes | Estimated | — | msdyn_linestatus (Microsoft 690970000, 690970001) | Map by label | Project values (D20). |
| Estimate Quantity | ofs_estimatequantity | Decimal, 2 places | Optional | From incident type | — | msdyn_estimatequantity | Map | |
| Quantity | ofs_quantity | Decimal, 2 places, 0 to 1,000,000,000 | Yes | Estimate quantity | — | msdyn_quantity | Map | Quantity used. |
| Quantity To Bill | ofs_qtytobill | Decimal, 2 places, 0 to 1,000,000,000 | Optional | None | — | msdyn_qtytobill | Map, filling Quantity when empty | What to bill. Empty means Quantity, and 0 bills nothing, for example under warranty (BL08.11, BL14.3). |
| Unit Amount | ofs_unitamount | Currency | Optional | The product's List Price (BL08.9) | — | msdyn_unitamount | Map | Price per unit. Empty means the ERP prices the line. |
| Discount % | ofs_discountpercent | Decimal, 2 places, 0 to 100 | Optional | None | — | msdyn_discountpercent | Map | |
| Total Amount | ofs_totalamount | Decimal, 2 decimals, formula column | — | Unit Amount × Quantity To Bill (or Quantity) × (1 − Discount % / 100) | — | msdyn_totalamount | Recalculate | Power Fx formula column (BL08.10). Empty when there is no Unit Amount; a Unit Amount of 0 also counts as none. Offline it updates when the device syncs. Built as Decimal, not Currency: formula columns can't return currency, and calculated columns can't leave the total empty (build, 30 November 2026). |
| Work Order Incident | ofs_workorderincident | Lookup | Optional | Source incident | ofs_workorderincident | msdyn_workorderincident | Map incident first | |
| Customer Asset | ofs_customerasset | Lookup | Optional | Incident's asset | ofs_customerasset | msdyn_customerasset | Map asset first | |
| Booking | ofs_booking | Lookup | Optional | Visit that used it | ofs_bookableresourcebooking | msdyn_booking | Map booking first | |
| Description | ofs_description | Multiline text, 2,000 | Optional | None | — | msdyn_description | Map | |
| Line Order | ofs_lineorder | Whole number | Optional | Next number | — | msdyn_lineorder | Map | |
| Agreement Booking Product | ofs_agreementbookingproduct | Lookup | Optional | Set when generated from an agreement (BL16.9) | ofs_agreementbookingproduct | msdyn_agreementbookingproduct | Map agreement line first | The agreement line it came from (D41). |
| Warehouse | ofs_warehouse | Lookup | Optional | The booked resource's default warehouse, on create with a Booking (BL08.14) | ofs_warehouse | msdyn_warehouse | Map warehouse first | Where the product was taken from (D50). Can be changed on the line; no stock is kept or moved. Shown on product rows in the Work Order Lines control. A warehouse in use can't be deleted (Restrict, as in Field Service). |
| Owner, Status | ownerid, statecode / statuscode | Standard | Yes | — | — | Same | Map | |

Field Service columns not included: msdyn_pricelist (required in Field Service), msdyn_taxable (required), the other price and cost columns (msdyn_subtotal, msdyn_discountamount, msdyn_unitcost, msdyn_totalcost, msdyn_additionalcost, msdyn_commissioncosts and the estimate price and cost columns), msdyn_allocated, msdyn_entitlement, msdyn_disableentitlement, msdyn_purchaseorderreceiptproduct, msdyn_internaldescription. Dataverse adds Currency and Exchange Rate itself with the money columns.

## C. Relationships

Many lines per work order. Each line references one product and unit, and optionally the incident, asset, booking and [warehouse](ofs_warehouse.md) (D50). Restrict deletion of a referenced product.

## D. Choices and status values

Line Status: Estimated, then Used when the technician confirms use.

## E. Business logic dependencies

Lines from an incident type start as Estimated. A technician sets Used and the actual quantity. Changing the work order's incidents does not delete Used lines.

## F. Design and migration decisions

Field Service requires a price list, quantity to bill and the taxable flag. Migration needs approved destination defaults, fills Quantity To Bill from Quantity where it is empty, and the destination may then calculate amounts. Import after products, units, work orders, incidents and bookings.

## G. Open questions

None. **Closed 27 November 2026:** no, as in Field Service. Estimated lines can stay, and only Used lines go to the invoice basis ([BL14](../../03-business-logic/bl14-invoice-basis.md), BL14.3).

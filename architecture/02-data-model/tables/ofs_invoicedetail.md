# Invoice Product

**Design accepted (D35) · project owner · 27 November 2026.**

## A. General information

One line of an [Invoice](ofs_invoice.md): a used product or service, with what to bill and an optional price. Schema name `ofs_InvoiceDetail`, logical name `ofs_invoicedetail`, display name Invoice Product, user/team owned through its invoice (parental), mirroring `invoicedetail` (D22). It is our own table for the same reason as the invoice (D23, D35). [Invoice Product reference](https://learn.microsoft.com/en-us/dynamics365/developer/reference/entities/invoicedetail)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Invoice Product | ofs_invoicedetailid | GUID | Yes | Generated | — | invoicedetailid | Cross-reference | |
| Name | ofs_invoicedetailname | Text, 200, primary name | Optional | The product's name | — | invoicedetailname | Transfer | |
| Invoice ID | ofs_invoiceid | Lookup | Yes | Parent | ofs_invoice | invoiceid | Map invoice first | Parental. |
| Line Item Number | ofs_lineitemnumber | Whole number | Yes | 1, 2, 3 in the order the lines are copied | — | lineitemnumber | Map | |
| Existing Product | ofs_productid | Lookup | Yes | The work order line's product or service | ofs_product | productid | Map product first | Exported as the Product ID, which holds the ERP item number, and the Field Service Product Type. |
| Description | ofs_description | Multiline text, 2,000 | Optional | The work order line's Description, otherwise its Name | — | description | Transfer | Line text on the ERP invoice. |
| Quantity | ofs_quantity | Decimal, 5 places | Yes | Products: Quantity To Bill, otherwise Quantity. Services: Duration To Bill, otherwise Duration, in hours | — | quantity | Map | |
| Unit | ofs_uomid | Lookup | Yes | The work order line's unit | ofs_uom | uomid | Map unit first | Exported as the unit name, which holds the ERP's unit code. For services it must be the hour unit. |
| Price Per Unit | ofs_priceperunit | Currency | Optional | The work order line's Unit Amount | — | priceperunit | Map | Empty means the ERP prices the line. |
| Manual Discount | ofs_manualdiscountamount | Currency | Optional | Unit Amount × Quantity × Discount % | — | manualdiscountamount | Map | Dynamics 365's invoice line holds a discount amount, not a percentage. |
| Extended Amount | ofs_extendedamount | Decimal, 2 decimals, formula column | — | Price Per Unit × Quantity − Manual Discount | — | extendedamount | Recalculate | Power Fx formula column (BL14.4). Empty when the line has no price; a price of 0 also counts as none. Built as Decimal, not Currency, for the same reason as the work order line totals (build, 30 November 2026). |
| Owner | ownerid | Owner | Yes | The invoice's owner | systemuser / team | — | — | Follows the invoice (parental). |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | — | |

Dataverse adds Currency and Exchange Rate itself with the money columns. They use the environment's base currency.

Dynamics 365 columns not included:
- productdescription and isproductoverridden: write-in products, because every line has a product.
- ispriceoverridden, baseamount, volumediscountamount, tax and sequencenumber.
- salesorderdetailid and the ship-to columns.

## C. Relationships

- Many lines belong to one invoice.
- Each line references one product and one unit. Deleting a referenced product is restricted.

## D. Choices and status values

None beyond Status.

## E. Business logic dependencies

[BL14](../../03-business-logic/bl14-invoice-basis.md):
- Copied from the work order's used lines when it is posted (BL14.3).
- The office can change the lines while the invoice is New. Extended Amount recalculates (BL14.4).
- Exported through the "Invoice lines to transfer" views, with or without prices (BL14.6).

## F. Design and migration decisions

- Services are billed in hours, as in Microsoft's Business Central integration, which converts durations with an hours unit.
- **Migration:** follows the invoice: usually not migrated.

## G. Open questions

None.

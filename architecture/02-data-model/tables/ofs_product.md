# Product

**Approved · project owner · 23 November 2026. Barcode scanning on Product ID accepted and built with D43 · 4 December 2026.**

## A. General information

A part or service in the catalog used by incident types and work orders (D11). Schema name `ofs_Product`, logical name `ofs_product`, organization owned as in Microsoft's table, mirroring `product` with its Field Service extension (D22). The standard Product table is not used because it is only added to an environment when Dynamics 365 apps are enabled, which needs a Dynamics 365 licence (D23). [Product reference](https://learn.microsoft.com/en-us/dynamics365/developer/reference/entities/product) · [Field Service extension](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/product) · [Field Service products and services](https://learn.microsoft.com/en-us/dynamics365/field-service/create-product-or-service)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Product | ofs_productid | GUID | Yes | Generated | — | productid | Cross-reference | |
| Product ID | ofs_productnumber | Text, 100 | Yes | None | — | productnumber | Match key | Part or service number. Unique. Also the product's barcode value: it can be scanned into the field on phones, and Scan on the work order's products finds the product by it (D43, [BL08.12](../../03-business-logic/bl08-products-and-services.md)). Field Service's separate UPC Code column is not added. |
| Name | ofs_name | Text, 100 | Yes | None | — | name | Map | |
| Description | ofs_description | Multiline text | Optional | None | — | description | Map | |
| Unit Group | ofs_defaultuomscheduleid | Lookup | Yes | None | ofs_uomschedule | defaultuomscheduleid | Map group first | |
| Default Unit | ofs_defaultuomid | Lookup | Yes | Group's base unit | ofs_uom | defaultuomid | Map unit first | Must belong to the unit group. |
| Decimals Supported | ofs_quantitydecimal | Whole number, 0 to 5 | Yes | 0 | — | quantitydecimal | Map | Decimal places allowed in quantities. |
| List Price | ofs_price | Currency | Optional | None | — | price | Map | Fills Unit Amount on new work order lines (BL08.9). Leave it empty when the ERP prices everything (D35). |
| Field Service Product Type | ofs_fieldserviceproducttype | Choice: Inventory, Non-Inventory, Service | Yes | None | — | msdyn_fieldserviceproducttype (Microsoft values 690970000, 690970001, 690970002) | Map by label | Field Service requires it before a product can go on a work order. Only Service can be a work order service. Project values (D20). |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode: Active 0, Retired 1, Draft 2, Under Revision 3 | Map Active to Active and Inactive to Retired | A custom table has only Active and Inactive, so Microsoft's Draft and Under Revision states are not replicated. |

Field Service and Dynamics 365 columns not included: producttypecode, productstructure (families and bundles), parentproductid, the vendor and supplier columns, iskit, isstockitem, validfromdate / validtodate, standardcost, currentcost, pricelevelid, msdyn_taxable (required in Field Service), msdyn_converttocustomerasset, msdyn_defaultvendor, msdyn_purchasename, msdyn_upccode, and the stock and size columns. Dataverse adds Currency and Exchange Rate itself with the List Price column.

## C. Relationships

A product references one unit group and one default unit. It can be used on many incident type products and services and work order products and services. Restrict deletion while referenced and deactivate instead.

## D. Choices and status values

Field Service Product Type: Inventory, Non-Inventory, Service. Only active products can be selected.

## E. Business logic dependencies

Product lines accept Inventory and Non-Inventory products. Service lines accept only Service products. The default unit must belong to the product's unit group. Quantities on lines respect Decimals Supported.

## F. Design and migration decisions

Mirrors the Field Service product catalog with an optional List Price (D35), but without price lists, inventory or a publish lifecycle (D13). Product ID holds the ERP item number, so the invoice basis imports easily (BL14). Price lists can be added later on top of List Price, as in Field Service, where a product missing from the price list uses its List Price. At migration, match by Product ID before importing lines. The destination requires Taxable and a published product, so agree defaults and publish imported products.

## G. Open questions

None. **Closed 25 November 2026:** the project uses its own Product, Unit and Unit Group tables either way (D23).

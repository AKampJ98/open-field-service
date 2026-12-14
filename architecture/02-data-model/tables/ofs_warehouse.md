# Warehouse

**Added at the project owner's request (D50) · 13 December 2026 · built in development 13 December 2026.**

## A. General information

A place products are taken from, such as a depot, a store room or a technician's van. A bookable resource can have a default warehouse, and a work order product can say which warehouse it came from. Open Field Service keeps no stock: there are no inventory, transfer or purchase tables, and the ERP stays the system of record for stock (D13, 4 December 2026). Schema name `ofs_Warehouse`, logical name `ofs_warehouse`, user/team owned as in Microsoft's table, mirroring `msdyn_warehouse` (D22). [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_warehouse) · [Create a warehouse](https://learn.microsoft.com/en-us/dynamics365/field-service/create-warehouse)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Warehouse | ofs_warehouseid | GUID | Yes | Generated | — | msdyn_warehouseid | Cross-reference | |
| Name | ofs_name | Text, 100, primary name | Yes | None | — | msdyn_name | Map | For example Main depot, or Van 12. |
| Description | ofs_description | Multiline text, 2,000 | Optional | None | — | msdyn_description | Map | |
| Owner | ownerid | Owner | Yes | Creating user | systemuser / team | ownerid | Resolve | |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Map | Deactivate a warehouse that is no longer used. |

Microsoft's table has no other columns of its own: no address and no coordinates.

## C. Relationships

- [Bookable Resource](ofs_bookableresource.md) · Warehouse (`ofs_warehouse`), the resource's default warehouse. Deleting the warehouse clears it (Remove Link, as in Field Service).
- [Work Order Product](ofs_workorderproduct.md) · Warehouse (`ofs_warehouse`), where the product was taken from. A warehouse can't be deleted while a work order product uses it (Restrict, as in Field Service). Deactivate it instead.

Field Service's other tables with a warehouse lookup are inventory, purchase and return tables (product inventory, inventory adjustments, journals and transfers, purchase orders, RMA and RTV products) and Field Service Settings' Default Warehouse, which is used only when inventory needs a warehouse. None of them is in Open Field Service.

## D. Choices and status values

Active and Inactive. No seeded records: each organization creates its own.

## E. Business logic dependencies

[BL08.14](../../03-business-logic/bl08-products-and-services.md): a work order product created with a booking and no warehouse gets the booked resource's default warehouse. Microsoft describes the resource's warehouse as the default "from where the resource gets their parts" and does not document Field Service copying it onto work order products ([resource setup](https://learn.microsoft.com/en-us/dynamics365/field-service/set-up-bookable-resources)), so the project owner approved this rule as an addition (D50, 13 December 2026). The Work Order Lines control shows a product's warehouse on its row (D49).

## F. Design and migration decisions

Follows Field Service (D17, D22). At migration, import warehouses by name before resources and work order products, then map both Warehouse lookups.

## G. Open questions

None.

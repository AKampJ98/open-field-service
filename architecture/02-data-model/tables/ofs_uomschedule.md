# Unit Group

**Approved · project owner · 23 November 2026.**

## A. General information

A group of related units calculated from one base unit, for example Time: Minute, Hour, Day. Schema name `ofs_UomSchedule`, logical name `ofs_uomschedule`, organization owned as in Microsoft's table, mirroring `uomschedule` (D22, D23). [Unit Group reference](https://learn.microsoft.com/en-us/dynamics365/developer/reference/entities/uomschedule) · [Product catalog tables](https://learn.microsoft.com/en-us/dynamics365/sales/developer/product-catalog-entities)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Unit Group | ofs_uomscheduleid | GUID | Yes | Generated | — | uomscheduleid | Cross-reference | |
| Name | ofs_name | Text, 200 | Yes | None | — | name | Map | |
| Description | ofs_description | Multiline text, 2,000 | Optional | None | — | description | Map | |
| Base Unit name | ofs_baseuomname | Text, 100, read-only after creation | Yes | Entered at creation | — | baseuomname | Map | Name of the base unit created with the group. |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Map | |

## C. Relationships

One group contains one or more [units](ofs_uom.md). Each [product](ofs_product.md) belongs to one group.

## D–G

Active and Inactive. Creating a group creates its base unit (a plugin on the unit group). Match groups by name at migration. No open questions beyond D23.

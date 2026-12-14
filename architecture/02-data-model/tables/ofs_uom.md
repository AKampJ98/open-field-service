# Unit

**Approved · project owner · 23 November 2026.**

## A. General information

A unit of measure, such as Each, Hour or Meter, within a unit group. Schema name `ofs_Uom`, logical name `ofs_uom`, mirroring `uom` (D22). Microsoft's table is owned through its unit group. A custom table needs an ownership type, so organization ownership is proposed. Used instead of the standard table for the same reason as [Product](ofs_product.md) (D23). [Unit reference](https://learn.microsoft.com/en-us/dynamics365/developer/reference/entities/uom)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Unit | ofs_uomid | GUID | Yes | Generated | — | uomid | Cross-reference | |
| Name | ofs_name | Text, 100 | Yes | None | — | name | Map | |
| Unit Schedule | ofs_uomscheduleid | Lookup | Yes | Parent group | ofs_uomschedule | uomscheduleid | Map group first | The unit group. |
| Base Unit | ofs_baseuom | Lookup | Yes | The group's base unit | ofs_uom | baseuom | Map base first | Unit this one is expressed in. |
| Quantity | ofs_quantity | Decimal, 5 places, 0 to 10,000,000,000 | Yes | 1 | — | quantity | Map | How many base units this unit contains. |
| Is Schedule Base Unit | ofs_isschedulebaseuom | Yes/No, read-only | Yes | No | — | isschedulebaseuom | Map | Yes only for the group's base unit. |

## C. Relationships

Each unit belongs to one unit group and references a base unit in the same group. Products and lines reference units. Restrict deletion while referenced.

## D–G

No choices. Creating a unit group creates its base unit with quantity 1. Match units by group and name at migration. No open questions beyond D23.

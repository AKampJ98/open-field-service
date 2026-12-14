# Bookable Resource Characteristic

**Design accepted (D36) · project owner · 27 November 2026.**

## A. General information

Gives one resource one [characteristic](ofs_characteristic.md), so a resource can hold several skills and certifications. Schema name `ofs_BookableResourceCharacteristic`, logical name `ofs_bookableresourcecharacteristic`, user/team owned as in Microsoft's table, mirroring `bookableresourcecharacteristic` (D22). In Field Service a resource gets one from Related > Characteristics on the resource. [Base reference](https://learn.microsoft.com/en-us/dynamics365/developer/reference/entities/bookableresourcecharacteristic) · [Set up bookable resources](https://learn.microsoft.com/en-us/dynamics365/field-service/set-up-bookable-resources)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Bookable Resource Characteristic | ofs_bookableresourcecharacteristicid | GUID | Yes | Generated | — | bookableresourcecharacteristicid | Cross-reference | |
| Name | ofs_name | Text, 100, primary name | Optional | None | — | name | Map | Not needed: views show the resource and the characteristic. |
| Resource | ofs_resource | Lookup | Yes | Parent resource | ofs_bookableresource | resource | Map resource first | |
| Characteristic | ofs_characteristic | Lookup | Yes | None | ofs_characteristic | characteristic | Map characteristic first | |
| Owner | ownerid | Owner | Yes | Creating user | systemuser / team | ownerid | Resolve | |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Map | Inactive rows don't count. |

Field Service columns not included: ratingvalue (D36) and transactioncurrencyid.

## C. Relationships

Many rows per [Bookable Resource](ofs_bookableresource.md) and per [Characteristic](ofs_characteristic.md). The resource form shows a subgrid of its characteristics (SR05).

## D. Choices and status values

Active and Inactive.

## E. Business logic dependencies

A resource has a characteristic when it has an active row for it. The schedule board's Find availability and characteristic filter read these rows ([BL15](../../03-business-logic/bl15-schedule-board.md), BL15.11–BL15.12).

## F. Design decisions

Follows Field Service (D17, D22), without the rating (D36). Not in the offline profile: technicians don't need it. **Migration:** import after resources and characteristics.

## G. Open questions

None.

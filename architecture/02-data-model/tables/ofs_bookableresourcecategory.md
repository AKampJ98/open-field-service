# Bookable Resource Category

**Approved · project owner · 24 November 2026.**

## A. General information

A resource category, such as Electrician, Plumber or Apprentice (D33). Microsoft describes the table as a way to "categorize resources ... into categories such as roles". Field Service's app lists them as Categories under Resources, and its text calls them resource categories. Open Field Service uses the same labels (project owner, 25 November 2026). Schema name `ofs_BookableResourceCategory`, logical name `ofs_bookableresourcecategory`, user/team owned as in Microsoft's table, mirroring `bookableresourcecategory` (D22). Resources get categories through [Bookable Resource Category Assn](ofs_bookableresourcecategoryassn.md). [Base reference](https://learn.microsoft.com/en-us/dynamics365/developer/reference/entities/bookableresourcecategory) · [Field Service extension](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/bookableresourcecategory)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Resource Category | ofs_bookableresourcecategoryid | GUID | Yes | Generated | — | bookableresourcecategoryid | Cross-reference | |
| Name | ofs_name | Text, 100 | Yes | None | — | name | Map | The category's name, for example Electrician. |
| Description | ofs_description | Text, 100 | Optional | None | — | description | Map | |
| Owner | ownerid | Owner | Yes | Creating administrator | systemuser / team | ownerid | Resolve | |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Map | |

Field Service columns not included: transactioncurrencyid (no prices, D13).

## C. Relationships

One category can be given to many resources through [Bookable Resource Category Assn](ofs_bookableresourcecategoryassn.md). Restrict deletion while it is in use. Deactivate instead.

## D. Choices and status values

Active and Inactive. No seeded records: each organization creates its own roles.

## E. Business logic dependencies

The schedule board's category quick filter shows resources with any of the chosen categories ([BL15](../../03-business-logic/bl15-schedule-board.md), BL15.12).

## F. Design and migration decisions

Follows Field Service (D17, D22). At migration, match categories by name before importing category associations.

## G. Open questions

1. Field Service also has Requirement Resource Category (`msdyn_requirementresourcecategory`), which links a resource requirement to the category it needs, for example "this job needs an Electrician". **Decided 27 November 2026: not included.** Requirements name the [characteristics](ofs_characteristic.md) they need instead, because incident types carry characteristics and not categories (D36).

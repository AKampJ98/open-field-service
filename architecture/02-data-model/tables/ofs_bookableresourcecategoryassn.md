# Bookable Resource Category Assn

**Approved · project owner · 24 November 2026.**

## A. General information

Gives one resource one category, so a resource can hold several categories (D33). Microsoft describes it as an "association entity to model the categorization of resources". Schema name `ofs_BookableResourceCategoryAssn`, logical name `ofs_bookableresourcecategoryassn`, user/team owned as in Microsoft's table, mirroring `bookableresourcecategoryassn` (D22). [Base reference](https://learn.microsoft.com/en-us/dynamics365/developer/reference/entities/bookableresourcecategoryassn)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Bookable Resource Category Assn | ofs_bookableresourcecategoryassnid | GUID | Yes | Generated | — | bookableresourcecategoryassnid | Cross-reference | |
| Name | ofs_name | Text, 100 | Optional | None | — | name | Map | |
| Resource | ofs_resource | Lookup | Yes | Parent resource | ofs_bookableresource | resource | Map resource first | |
| Resource Category | ofs_resourcecategory | Lookup | Yes | None | ofs_bookableresourcecategory | resourcecategory | Map category first | The category. |
| Owner | ownerid | Owner | Yes | Creating user | systemuser / team | ownerid | Resolve | |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Map | |

Field Service columns not included: transactioncurrencyid (no prices, D13).

## C. Relationships

Many rows per [Bookable Resource](ofs_bookableresource.md) and per [Bookable Resource Category](ofs_bookableresourcecategory.md). The resource form shows a subgrid of its categories (D30).

## D. Choices and status values

Active and Inactive.

## E. Business logic dependencies

None.

## F. Design and migration decisions

Follows Field Service (D17, D22). Import after resources and categories.

## G. Open questions

None.

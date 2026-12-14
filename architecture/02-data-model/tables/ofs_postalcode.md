# Postal Code

**Design accepted (D44) · project owner · 4 December 2026 · built 4 December 2026.**

## A. General information

Maps a postal code to a territory, so a work order whose address has that postal code gets the territory by itself ([BL18.2](../../03-business-logic/bl18-territories.md)). Optional: territories work without postal codes, through the service account. Each postal code belongs to one territory. Schema name `ofs_PostalCode`, logical name `ofs_postalcode`, user/team owned, mirroring `msdyn_postalcode` (D22). [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_postalcode) · [Set up postal codes](https://learn.microsoft.com/en-us/dynamics365/field-service/set-up-postal-codes)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Postal Code | ofs_postalcodeid | GUID | Yes | Generated | — | msdyn_postalcodeid | Cross-reference | |
| Name | ofs_name | Text, 100, primary name | Yes | None | — | msdyn_name | Map | The postal code, such as 7100. Matched ignoring case and spaces (BL18.2). |
| Country/Region | ofs_country | Text, 80 | Optional | None | — | msdyn_country | Map | Empty matches any country; filled, it must match the address's Country/Region. |
| Service Territory | ofs_serviceterritory | Lookup | Yes | Parent territory | territory | msdyn_serviceterritory | Map territory first | Deleted with the territory (cascade delete). |
| Owner | ownerid | Owner | Yes | Creating user | systemuser / team | ownerid | Resolve | |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Map | Only active rows are used. |

## C. Relationships

Many postal codes per [Territory](territory.md), shown as a subgrid on the territory form (SR05).

## D. Choices and status values

Active and Inactive.

## E. Business logic dependencies

[BL18.2](../../03-business-logic/bl18-territories.md): a work order's territory from its postal code.

## F. Design and migration decisions

- Follows Field Service (D17, D22).
- When two active rows have the same postal code (and country), the oldest is used. There is no check that refuses the second.
- **Migration:** after territories. Large lists can be imported from Excel.

## G. Open questions

None.

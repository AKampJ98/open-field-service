# Organizational Unit

## A. General information

**Not in the first version (D25) · draft kept for a later version · 23 November 2026.** Groups bookable resources, for example by depot or region, and gives them a shared address. Schema name `ofs_OrganizationalUnit`, logical name `ofs_organizationalunit`, organization owned as in Microsoft's table, mirroring `msdyn_organizationalunit` (D22). Microsoft's own table is restricted: creating or updating it needs a Dynamics 365 licence. That is why the project uses its own table (D01). [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_organizationalunit) · [Restricted tables](https://learn.microsoft.com/en-us/power-apps/maker/data-platform/data-platform-restricted-entities)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Organizational Unit | ofs_organizationalunitid | GUID | Yes | Generated | — | msdyn_organizationalunitid | Cross-reference | |
| Name | ofs_name | Text, 100 | Yes | None | — | msdyn_name | Map | |
| Street 1 / 2 / 3 | ofs_address1 / ofs_address2 / ofs_address3 | Three text columns, 250 each | Optional | None | — | msdyn_address1 / msdyn_address2 / msdyn_address3 | Map | |
| City | ofs_city | Text, 80 | Optional | None | — | msdyn_city | Map | |
| State Or Province | ofs_stateorprovince | Text, 50 | Optional | None | — | msdyn_stateorprovince | Map | |
| Postal Code | ofs_postalcode | Text, 20 | Optional | None | — | msdyn_postalcode | Map | |
| Country/Region | ofs_country | Text, 80 | Optional | None | — | msdyn_country | Map | |
| Latitude / Longitude | ofs_latitude / ofs_longitude | Two floating-point columns, 5 decimals | Optional | None | — | msdyn_latitude / msdyn_longitude | Map | |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Map | |

## C. Relationships

One unit groups zero to many [bookable resources](ofs_bookableresource.md) through `ofs_organizationalunit`.

## D. Choices and status values

Active and Inactive.

## E. Business logic dependencies

Deactivating a unit keeps its resources' references. Only active units can be selected.

## F. Design and migration decisions

Match units before resources. The destination needs a Dynamics 365 licence to create them.

## G. Open questions

None.

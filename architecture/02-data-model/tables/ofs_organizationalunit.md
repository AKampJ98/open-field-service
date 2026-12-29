# Organizational Unit

## A. General information

**Added for flexible planning (D52, reverses D25) · 17 December 2026.** A depot or office with an address, where a bookable resource can start and end its working day (the resource's Start Location and End Location). It can also group resources. Schema name `ofs_OrganizationalUnit`, logical name `ofs_organizationalunit`, organization owned as in Microsoft's table, mirroring `msdyn_organizationalunit` (D22). Microsoft's own table is restricted: creating or updating it needs a Dynamics 365 licence. That is why the project uses its own table (D01). [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_organizationalunit) · [Restricted tables](https://learn.microsoft.com/en-us/power-apps/maker/data-platform/data-platform-restricted-entities)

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

One unit groups zero to many [bookable resources](ofs_bookableresource.md) through `ofs_organizationalunit` (Remove Link: deleting a unit clears its resources' lookup).

## D. Choices and status values

Active and Inactive.

## E. Business logic dependencies

Deactivating a unit keeps its resources' references. Only active units can be selected. Its address is geocoded like the others when Auto Geo Code Addresses is on ([BL21.10](../../03-business-logic/bl21-flexible-planning.md)); the travel estimate starts and ends there for resources whose Start or End Location is Organizational Unit Address (BL21.11).

## F. Design and migration decisions

Match units before resources. In Field Service the destination needs a Dynamics 365 licence to create them.

## G. Open questions

None.

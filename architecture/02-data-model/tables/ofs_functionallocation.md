# Functional Location

**Approved · project owner · 23 November 2026.** One question is deferred (D15).

## A. General information

A place where service occurs. A building and its plant room can be separate records, and two organizations can use the same building. Schema name `ofs_FunctionalLocation`, logical name `ofs_functionallocation`, custom user/team-owned table mirroring `msdyn_functionallocation` (D22). Migration priority is high. [Microsoft functional locations](https://learn.microsoft.com/en-us/dynamics365/field-service/functional-locations)

## B. Field definitions

An address is optional on the location itself. Latitude and longitude locate a site that has no street address. An on-site visit still needs a usable destination under the [Work Order address rules](ofs_workorder.md).

| Display name | Logical name | Data type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Functional Location | ofs_functionallocationid | GUID, primary key | Yes | Generated | — | msdyn_functionallocationid | Cross-reference | Identity survives renaming and reparenting. |
| Name | ofs_name | Text, 60 | Yes | None | — | msdyn_name | Transfer | Display the parent path to distinguish rooms with the same name. |
| Parent Functional Location | ofs_parentfunctionallocation | Lookup | Optional | None | ofs_functionallocation | msdyn_parentfunctionallocation | Map parent first | Empty identifies a root location. |
| Street 1 / 2 / 3 | ofs_address1 / ofs_address2 / ofs_address3 | Three text columns, 250 each | Optional | None | — | msdyn_address1 / msdyn_address2 / msdyn_address3 | Map each component | |
| City | ofs_city | Text, 80 | Optional | None | — | msdyn_city | Map | |
| State Or Province | ofs_stateorprovince | Text, 50 | Optional | None | — | msdyn_stateorprovince | Map | |
| Postal Code | ofs_postalcode | Text, 20 | Optional | None | — | msdyn_postalcode | Map | Text, so leading zeroes survive. |
| Country/Region | ofs_country | Text, 80 | Optional | None | — | msdyn_country | Map | |
| Latitude | ofs_latitude | Floating point, 5 decimals, −90 to 90 | Optional | None | — | msdyn_latitude | Map | Used when there is no street address. |
| Longitude | ofs_longitude | Floating point, 5 decimals, −180 to 180 | Optional | None | — | msdyn_longitude | Map | |
| Owner | ownerid | Owner | Yes | Creating user | systemuser / team | ownerid | Resolve | Stewardship of the location record. |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Map | Retire locations while preserving existing links. |

Field Service columns not included: msdyn_functionallocationtype, msdyn_shortname, msdyn_primarytimezone, msdyn_costcenter, msdyn_emailaddress, msdyn_locationopendate, msdyn_sequence. [Base reference](https://learn.microsoft.com/en-us/dynamics365/developer/reference/entities/msdyn_functionallocation) · [Field Service columns](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_functionallocation)

## C. Relationships

| Relationship | Proposed cardinality and behavior | Dynamics 365 counterpart |
| --- | --- | --- |
| Account ↔ Functional Location | Many-to-many `ofs_ofs_functionallocation_account`. A location can have zero accounts for internal work, one customer, or several tenants. | msdyn_msdyn_functionallocation_account |
| Location → child location | Zero or one parent per node. Loops are not checked (BL12). | msdyn_parentfunctionallocation |
| Location → asset | Many assets may currently occupy one location. | msdyn_functionallocation on Customer Asset |
| Location → work order and work order incident | A location can be referenced by many jobs and incidents. | msdyn_functionallocation on Work Order and Work Order Incident |

How account associations apply across a location hierarchy is deferred (D15). A location association grants no record access.

## D. Choices and status values

Active locations can be selected on new work. Inactive locations remain visible on historical orders.

## E. Business logic dependencies

- When both account and location are selected for new work, check their association. An account-free job can select an eligible internal location.
- When a location has neither a usable address nor coordinates, apply the work order fallback or ask for a manual address.
- Before retiring a location, identify active children, installed assets and outstanding visits for review. Restrict deletion of referenced locations. Editing a location preserves the address recorded on earlier jobs.

## F. Design and migration decisions

One record per physical place. Load parents before children, then recreate distinct account–location pairs. Match by source environment and ID to avoid merging identically named rooms. Compare location, parent-link and account-link counts after a repeat import.

## G. Open questions

Account eligibility across a location hierarchy is deferred (D15).

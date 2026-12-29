# Bookable Resource

**Approved · project owner · 23 November 2026. Crew resource type, territories, crews and preferences accepted and built with D44–D46 · 4 December 2026. Warehouse added with D50 · 13 December 2026.**

## A. General information

A person, organization, equipment item, facility, generic resource or crew that can receive bookings (D07, D46). Pool is not created in this version (D19). Schema name `ofs_BookableResource`, logical name `ofs_bookableresource`, user/team owned, mirroring `bookableresource` (D22). [Microsoft resource setup](https://learn.microsoft.com/en-us/dynamics365/field-service/set-up-bookable-resources)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Bookable Resource | ofs_bookableresourceid | GUID | Yes | Generated | — | bookableresourceid | Cross-reference | Retain across name and unit changes. |
| Name | ofs_name | Text, 100 | Yes | Linked record name where applicable | — | name | Transfer | Board label. Two people can share a name. |
| Resource Type | ofs_resourcetype | Choice | Yes | User | — | resourcetype | Map by label | Determines which identity lookup applies. A Crew has none: its members come from crew membership (D46). |
| User | ofs_userid | Lookup | User type | Selected user | systemuser | userid | Resolve user | Internal person. |
| Contact | ofs_contactid | Lookup | Contact type | Selected contact | contact | contactid | Resolve contact | A subcontractor can be scheduled without a login. |
| Account | ofs_accountid | Lookup | Account type | Selected account | account | accountid | Resolve account | Provider organization, independent of the customer receiving service. |
| Time Zone | ofs_timezone | Whole number, time zone code | Yes | Owner's time zone | — | timezone | Map | The local time of the resource's work hours, time off and closures (D03). |
| Warehouse | ofs_warehouse | Lookup | Optional | None | ofs_warehouse | msdyn_warehouse | Map warehouse first | The resource's default warehouse, where they get their parts (D50). A product line added on this resource's booking gets it ([BL08.14](../../03-business-logic/bl08-products-and-services.md)). Deleting the warehouse clears it. |
| Start Location | ofs_startlocation | Choice | Yes | Location Agnostic | — | msdyn_startlocation | Map by label | Where travel to the first job of the day starts: the resource's own address (the user's, contact's or account's), its organizational unit's, or nowhere (D52, BL21.11). |
| End Location | ofs_endlocation | Choice | Yes | Location Agnostic | — | msdyn_endlocation | Map by label | Where travel from the last job of the day ends (D52). |
| Organizational Unit | ofs_organizationalunit | Lookup | Optional | None | ofs_organizationalunit | msdyn_organizationalunit | Map unit first | The depot used by Organizational Unit Address (D52). |
| Owner | ownerid | Owner | Yes | Calling user or assigned team | systemuser / team | ownerid | Resolve | Administers the row. |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Map | Deactivated resources remain visible on historical visits. |

Field Service columns not included: msdyn_organizationalunit (not in the first version, D25), calendarid (work hours come from [Work Hour Assignments](ofs_workhourassignment.md), D03), msdyn_displayonscheduleboard, msdyn_displayonscheduleassistant, msdyn_startlocation / msdyn_endlocation, msdyn_primaryemail, msdyn_hourlyrate, msdyn_latitude / msdyn_longitude, msdyn_targetutilization, msdyn_pooltype, msdyn_crewstrategy (no crew strategies, D46), msdyn_optimalcrewsize, msdyn_enableappointments, msdyn_enabledripscheduling. [Base reference](https://learn.microsoft.com/en-us/dynamics365/developer/reference/entities/bookableresource) · [Field Service extension](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/bookableresource)

## C. Relationships

User, Contact and Account resources reference their standard Dataverse identity. Populate only the identity for the selected type. Equipment, Facility and Generic have no identity lookup. A booking always points to the resource row. A resource follows work hour templates through [Work Hour Assignments](ofs_workhourassignment.md) and has [Time Off Requests](ofs_timeoffrequest.md) (D03). It holds categories through [Bookable Resource Category Assn](ofs_bookableresourcecategoryassn.md) (D33), and skills and certifications through [Bookable Resource Characteristic](ofs_bookableresourcecharacteristic.md) (D36). The logged-in person updating a booking is a separate security principal.

Added with D44–D46: a resource is in territories through [Resource Territories](ofs_resourceterritory.md) (BL18); a crew has members, and a member belongs to crews, through [Bookable Resource Groups](ofs_bookableresourcegroup.md) (BL20); a resource can be a customer's or job's [preferred resource](ofs_requirementresourcepreference.md) (BL19), which restricts deleting it.

Added with D50: a resource can have a default [Warehouse](ofs_warehouse.md).

## D. Choices and status values

Resource Type labels: Generic, Contact, User, Equipment, Account, Facility, and Crew (D46). Pool is not created (D19). Numeric values come from the project publisher's prefix (D20); Crew is added after the existing labels. Migration maps by label to Microsoft's values: Generic 1, Contact 2, User 3, Equipment 4, Account 5, Crew 6, Facility 7. A Crew has no identity lookup: its members come from [Bookable Resource Groups](ofs_bookableresourcegroup.md) ([BL20](../../03-business-logic/bl20-crews.md)). A booking assigned to an account or contact gives that record no app access.

## E. Business logic dependencies

Validate the identity for the resource type. Support manual scheduling even when an active resource has no working hours covering the requested time. Time zone governs display and availability suggestions. As in Field Service, any user with booking rights updates a booking whatever the resource type. Before retiring a resource, surface future visits for reassignment or cancellation.

## F. Design and migration decisions

Resolve each destination resource by type and its user, contact or account link. Match equipment and facilities individually. Field Service requires Display On Schedule Board, so set it to Yes in the destination. Preserve historical bookings on the original resource.

## G. Open research

None. Capacity is not included (D03), because overlaps are always allowed (D09). Native scheduling tables are not used (D01).

# Work Order Incident

**Approved · project owner · 23 November 2026.**

## A. General information

One issue to resolve on a work order, optionally for a specific asset (D11). Several incidents let one work order cover several assets. Schema name `ofs_WorkOrderIncident`, logical name `ofs_workorderincident`, user/team owned, mirroring `msdyn_workorderincident` (D22). High migration priority because asset service history depends on it. [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_workorderincident)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Work Order Incident | ofs_workorderincidentid | GUID | Yes | Generated | — | msdyn_workorderincidentid | Cross-reference | |
| Name | ofs_name | Text, 100 | Optional | Incident type name | — | msdyn_name | Transfer | |
| Work Order | ofs_workorder | Lookup | Yes | Parent work order | ofs_workorder | msdyn_workorder | Map job first | |
| Incident Type | ofs_incidenttype | Lookup | Yes | None | ofs_incidenttype | msdyn_incidenttype | Map type first | |
| Customer Asset | ofs_customerasset | Lookup | Optional | None | ofs_customerasset | msdyn_customerasset | Map asset first | Different incidents may reference different assets. |
| Functional Location | ofs_functionallocation | Lookup | Optional | None | ofs_functionallocation | msdyn_functionallocation | Map location first | Where this incident's asset sits, when it differs from the job's location. |
| Resource Requirement | ofs_resourcerequirement | Lookup | Optional | The work order's primary requirement | ofs_resourcerequirement | msdyn_resourcerequirement | Map requirement first | The requirement that schedules this incident's work. |
| Is Primary | ofs_isprimary | Yes/No | Yes | No | — | msdyn_isprimary | Map | At most one primary per work order. |
| Description | ofs_description | Multiline text, 8,000 | Optional | From incident type | — | msdyn_description | Transfer | |
| Estimated Duration | ofs_estimatedduration | Whole number, minutes | Optional | From incident type | — | msdyn_estimatedduration | Map | |
| Incident Resolved | ofs_incidentresolved | Yes/No | Yes | No | — | msdyn_incidentresolved | Map | Records which issues were fixed on a multi-asset job. |
| Agreement Booking Incident | ofs_agreementbookingincident | Lookup | Optional | Set when generated from an agreement (BL16.9) | ofs_agreementbookingincident | msdyn_agreementbookingincident | Map agreement incident first | The agreement incident it came from (D41). Its template lines are not copied again when the agreement already holds them (BL03.5, BL16.9). |
| Owner | ownerid | Owner | Yes | Work order owner | systemuser / team | ownerid | Resolve | Access follows the work order. |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Map | |

Field Service columns not included: msdyn_primaryresolution, msdyn_trade, msdyn_taskspercentcompleted, msdyn_ismobile, msdyn_itemspopulated.

## C. Relationships

One work order has zero to many incidents. Each incident references one incident type and optionally one asset, location and requirement. Work order products, services and service tasks created from the incident type reference the incident, and so do the requirement characteristics copied from it (D36). Microsoft cascades deletion from the work order. Work orders with service history are not deleted. Deletion of a referenced incident type is restricted.

## D. Choices and status values

Is Primary and Incident Resolved are Yes/No.

## E. Business logic dependencies

- Keep the work order's primary incident fields in step with the incident marked primary ([BL03](../../03-business-logic/bl03-incidents-and-templates.md), BL03.1–BL03.4).
- Copy the incident type's template lines to the work order when the incident is added (see [Incident Type](ofs_incidenttype.md)).
- The incident's asset list is not filtered by the job's service account (BL03.11, BL12).

## F. Design and migration decisions

Asset service history includes every work order whose primary asset or incidents reference the unit. Import incident types, assets, locations, work orders and requirements first, then incidents, then their lines. Reconcile incident counts and the primary flag per work order after a repeat import.

## G. Open questions

None. **Closed 27 November 2026:** incidents are optional, as in Field Service (D11).

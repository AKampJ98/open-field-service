# Work Order Substatus

**Approved · project owner · 24 November 2026.**

## A. General information

Extra detail for a work order's system status, for example "Waiting for parts" under Unscheduled or "Awaiting customer sign-off" under In Progress (D32). Schema name `ofs_WorkOrderSubstatus`, logical name `ofs_workordersubstatus`, user/team owned as in Microsoft's table, mirroring `msdyn_workordersubstatus` (D22). Microsoft's system statuses are fixed, and it recommends substatus records for anything more detailed. [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_workordersubstatus) · [Status](https://learn.microsoft.com/en-us/dynamics365/field-service/work-order-status-booking-status)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Work Order Substatus | ofs_workordersubstatusid | GUID | Yes | Generated | — | msdyn_workordersubstatusid | Cross-reference | |
| Name | ofs_name | Text, 100 | Yes | None | — | msdyn_name | Map | |
| System Status | ofs_systemstatus | Choice: Unscheduled, Scheduled, In Progress, Completed, Posted, Canceled | Yes | None | — | msdyn_systemstatus | Map by label | The system status this substatus belongs to. Posted was added with the invoice basis (D35). Project values (D20). |
| Default Substatus | ofs_defaultsubstatus | Yes/No | Yes | No | — | msdyn_defaultsubstatus | Map | No logic in this version. Kept so the value maps to Field Service. |
| Owner | ownerid | Owner | Yes | Creating administrator | systemuser / team | ownerid | Resolve | |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Map | |

## C. Relationships

One substatus can be referenced by many work orders through `ofs_substatus` on Work Order. Restrict deletion while referenced.

## D. Choices and status values

System Status uses the same labels as the work order's System Status.

## E. Business logic dependencies

None. The work order's Substatus is a standard lookup that shows each substatus's System Status ([BL06](../../03-business-logic/bl06-work-order-status.md), BL06.6). It is not filtered by the work order's System Status, because the standard lookup filter cannot filter by a choice column and the project owner chose no script (24 November 2026).

## F. Design and migration decisions

Follows Field Service (D17, D22). Match substatuses by name and system status before importing work orders.

## G. Open questions

None.

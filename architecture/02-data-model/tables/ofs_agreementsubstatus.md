# Agreement Substatus

**Design accepted (D41) · project owner · 1 December 2026.**

## A. General information

Extra detail for an agreement's system status, for example "Awaiting signature" under Estimate. Schema name `ofs_AgreementSubstatus`, logical name `ofs_agreementsubstatus`, user/team owned, mirroring `msdyn_agreementsubstatus` (D22). It works like [Work Order Substatus](ofs_workordersubstatus.md). [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_agreementsubstatus) · [Agreement substatuses](https://learn.microsoft.com/en-us/dynamics365/field-service/set-up-agreement-sub-statuses)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Agreement Substatus | ofs_agreementsubstatusid | GUID | Yes | Generated | — | msdyn_agreementsubstatusid | Cross-reference | |
| Name | ofs_name | Text, 100 | Yes | None | — | msdyn_name | Map | |
| System Status | ofs_systemstatus | Choice: Estimate, Active, Expired, Canceled | Yes | None | — | msdyn_systemstatus | Map by label | The system status this substatus belongs to. Same choice as the agreement's System Status (D20). |
| Default Substatus | ofs_defaultsubstatus | Yes/No | Yes | No | — | msdyn_defaultsubstatus | Map | No logic in this version. Kept so the value maps to Field Service. |
| Owner | ownerid | Owner | Yes | Creating administrator | systemuser / team | ownerid | Resolve | |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Map | |

## C. Relationships

One substatus can be referenced by many agreements through `ofs_substatus` on Agreement. Restrict deletion while referenced.

## D. Choices and status values

System Status uses the same labels as the agreement's System Status.

## E. Business logic dependencies

None. The agreement's Substatus is a standard lookup that shows each substatus's System Status (BL16.2), as for work orders (BL06.6).

## F. Design and migration decisions

Follows Field Service (D17, D22). Match substatuses by name and system status before importing agreements.

## G. Open questions

None.

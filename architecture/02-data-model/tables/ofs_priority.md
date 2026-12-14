# Priority

**Approved · project owner · 23 November 2026.**

## A. General information

Priorities for work orders and requirements, shown in color on the schedule board. Schema name `ofs_Priority`, logical name `ofs_priority`, user/team owned as in Microsoft's table, mirroring `msdyn_priority` (D22). [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_priority)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Priority | ofs_priorityid | GUID | Yes | Generated | — | msdyn_priorityid | Cross-reference | |
| Name | ofs_name | Text, 100 | Yes | None | — | msdyn_name | Map | For example Urgent or Normal. |
| Priority Value | ofs_priorityvalue | Whole number, 1 to 100 | Yes | None | — | msdyn_priorityvalue | Map | Sort value. |
| Level of Importance | ofs_levelofimportance | Choice: 1 to 10 | Optional | None | — | msdyn_levelofimportance | Map by label | Project values (D20). |
| Priority Color | ofs_prioritycolor | Text, 10 | Optional | None | — | msdyn_prioritycolor | Map | Board color, for example #C00000. |
| Owner | ownerid | Owner | Yes | Creating administrator | systemuser / team | ownerid | Resolve | |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Map | |

## C. Relationships

One priority can be referenced by many [resource requirements](ofs_resourcerequirement.md). The [work order](ofs_workorder.md) also references it, as in Field Service, and its priority is proposed to be copied to the primary requirement.

## D. Choices and status values

Level of Importance labels 1 to 10.

## E. Business logic dependencies

None beyond selection of active priorities.

## F. Design and migration decisions

Match priorities by name before importing requirements.

## G. Open questions

1. **Resolved 27 November 2026:** a higher Priority Value and a higher Level of Importance mean more urgent, as Microsoft's priority and Scheduling Operations Agent pages document. The board sorts requirements by Priority Value, highest first ([BL15](../../03-business-logic/bl15-schedule-board.md), BL15.4). [Define priorities](https://learn.microsoft.com/en-us/dynamics365/field-service/set-priorities) · [Scheduling Operations Agent setup](https://learn.microsoft.com/en-us/dynamics365/field-service/soa-setup)

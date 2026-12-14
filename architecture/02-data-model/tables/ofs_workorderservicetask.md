# Work Order Service Task

**Approved · project owner · 23 November 2026. Inspection columns accepted with D42 · 3 December 2026.**

## A. General information

A task the technician must do on a job, added directly or from an incident type (D11). Schema name `ofs_WorkOrderServiceTask`, logical name `ofs_workorderservicetask`, user/team owned, mirroring `msdyn_workorderservicetask` (D22). [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_workorderservicetask)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Work Order Service Task | ofs_workorderservicetaskid | GUID | Yes | Generated | — | msdyn_workorderservicetaskid | Cross-reference | |
| Name | ofs_name | Text, 200 | Optional | Task type name | — | msdyn_name | Map | |
| Work Order | ofs_workorder | Lookup | Yes | Parent | ofs_workorder | msdyn_workorder | Map job first | |
| Task Type | ofs_tasktype | Lookup | Yes | None | ofs_servicetasktype | msdyn_tasktype | Map task type first | |
| Work Order Incident | ofs_workorderincident | Lookup | Optional | Source incident | ofs_workorderincident | msdyn_workorderincident | Map incident first | |
| Customer Asset | ofs_customerasset | Lookup | Optional | Incident's asset | ofs_customerasset | msdyn_customerasset | Map asset first | |
| Booking | ofs_booking | Lookup | Optional | Visit that did it | ofs_bookableresourcebooking | msdyn_booking | Map booking first | |
| Estimated Duration | ofs_estimatedduration | Whole number, minutes | Optional | From task type | — | msdyn_estimatedduration | Map | |
| Actual Duration | ofs_actualduration | Whole number, minutes | Optional | None | — | msdyn_actualduration | Map | Entered by the technician. |
| % Complete | ofs_percentcomplete | Decimal, 2 places, 0 to 100 | Optional | 0 | — | msdyn_percentcomplete | Map | 100 marks the task done. Set to 100 when the task's inspection is completed (BL17.7). |
| Description | ofs_description | Multiline text, 2,000 | Optional | From task type | — | msdyn_description | Map | |
| Line Order | ofs_lineorder | Whole number | Optional | Next number | — | msdyn_lineorder | Map | |
| Agreement Booking Service Task | ofs_agreementbookingservicetask | Lookup | Optional | Set when generated from an agreement (BL16.9) | ofs_agreementbookingservicetask | msdyn_agreementbookingservicetask | Map agreement line first | The agreement line it came from (D41). |
| Has Inspection | ofs_inspectionenabled | Yes/No | Yes | No | — | msdyn_inspectionenabled | Map | Yes when the task has an inspection template. Set automatically and read-only on the form; it shows the Inspection section (BL17.4). |
| Inspection Template | ofs_inspection | Lookup | Optional | From the incident type's or agreement's task, otherwise the task type (BL17.4) | ofs_inspection | msdyn_inspection | Map template first | Only published templates are offered. Can't change once the task has answers (BL17.5). |
| Inspection Template Version | ofs_inspectiondefinitionid | Lookup | Optional | The template's latest version (BL17.5) | ofs_inspectiondefinition | msdyn_inspectiondefinitionid | Map version first | The questions this task asks. Kept when the template is revised. Read-only on the form. Microsoft's display name is "Inspection Template Version Id". |
| Inspection Response | ofs_inspectionresponseid | Lookup | Optional | Set by the checklist with the first answer (BL17.6) | ofs_inspectionresponse | msdyn_inspectionresponseid | Map response first | The answers. The checklist control is shown in its place. Microsoft's display name is "Inspection Response Id". |
| Result | ofs_inspectiontaskresult | Choice: Pass, Fail, Partial Success, NA | Optional | None | — | msdyn_inspectiontaskresult | Map by label | The technician's verdict on the inspection, picked by hand as in Field Service (BL17.7). |
| Owner, Status | ownerid, statecode / statuscode | Standard | Yes | — | — | Same | Map | |

Field Service columns not included: msdyn_inspectionresult (Pass, Fail or Invalid, Field Service's scored outcome; scoring is not included, D42). Inspection columns added with D42 (3 December 2026).

## C–G

Many tasks per work order. Copied from incident type service tasks when an incident is added ([BL03](../../03-business-logic/bl03-incidents-and-templates.md)).

Behavior, as in Field Service. This was BL09 until it was merged here on 24 November 2026.

- Task Type is required. Built with **config** (Business required).
- Name, Estimated Duration and Description default from the type. Built with a **form script** on the task form, which also works offline. Tasks copied from an incident type get them from the template copy (BL03.5).
- The technician records % Complete, where 100 means done, and Actual Duration by hand. Booking is filled when the task is created from the booking form, as for lines (BL08.6). Otherwise it is picked by hand. Nothing to build.
- Estimated durations feed the incident and requirement durations (BL03.10, BL04.3), built with **plugins**.
- Unfinished tasks do not block completing a booking or work order. Microsoft documents no such block. Nothing to build.
- A task with an inspection template shows the inspection checklist: the technician answers it, completes it and picks the Result ([BL17](../../03-business-logic/bl17-inspections.md)). Completing the inspection sets % Complete to 100 (BL17.7, owner, 3 December 2026).

[Service task types](https://learn.microsoft.com/en-us/dynamics365/field-service/set-up-service-task-types) · [Incident types](https://learn.microsoft.com/en-us/dynamics365/field-service/configure-incident-types)

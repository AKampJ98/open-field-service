# Agreement Booking Service Task

**Design accepted (D41) · project owner · 1 December 2026. Inspection columns accepted with D42 · 3 December 2026.**

## A. General information

A task each generated work order gets, added by hand or copied from an incident type (BL16.4). Schema name `ofs_AgreementBookingServiceTask`, logical name `ofs_agreementbookingservicetask`, user/team owned, mirroring `msdyn_agreementbookingservicetask` (D22). [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_agreementbookingservicetask)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Agreement Booking Service Task | ofs_agreementbookingservicetaskid | GUID | Yes | Generated | — | msdyn_agreementbookingservicetaskid | Cross-reference | |
| Name | ofs_name | Text, 200 | Optional | Task type name | — | msdyn_name | Map | |
| Agreement | ofs_agreement | Lookup | Yes | The setup's agreement (column mapping) | ofs_agreement | msdyn_agreement | Map agreement first | |
| Agreement Booking Setup | ofs_agreementbookingsetup | Lookup | Yes | Parent | ofs_agreementbookingsetup | msdyn_agreementbookingsetup | Map setup first | |
| Agreement Booking Incident | ofs_agreementbookingincident | Lookup | Optional | The incident it was copied for | ofs_agreementbookingincident | msdyn_agreementbookingincident | Map incident first | |
| Task Type | ofs_tasktype | Lookup | Yes | None | ofs_servicetasktype | msdyn_tasktype | Map task type first | |
| Description | ofs_description | Multiline text, 2,000 | Optional | From task type | — | msdyn_description | Map | |
| Estimated Duration | ofs_estimatedduration | Whole number, minutes | Optional | From task type | — | msdyn_estimatedduration | Map | |
| Customer Asset | ofs_customerasset | Lookup | Optional | The incident's asset | ofs_customerasset | msdyn_customerasset | Map asset first | |
| Line Order | ofs_lineorder | Whole number | Optional | Next number | — | msdyn_lineorder | Map | |
| Is Copied | ofs_iscopied | Yes/No | Yes | No | — | msdyn_iscopied | Map | Yes when copied from the incident type (BL16.4). Read-only. |
| Has Inspection | ofs_inspectionenabled | Yes/No | Yes | No | — | msdyn_inspectionenabled | Map | Yes when the row has an inspection template. Set automatically and read-only on the form (BL17.4). |
| Inspection Template | ofs_inspection | Lookup | Optional | From task type, or from the incident type's task when copied (BL16.4) | ofs_inspection | msdyn_inspection | Map template first | Copied to each generated work order's task (BL16.9). Only published templates are offered (BL17.4). Deleting the template removes the link. |
| Owner, Status | ownerid, statecode / statuscode | Standard | Yes | — | — | Same | Map | Only active tasks are copied to work orders. |

Field Service columns not included: msdyn_internalflags. Inspection columns added with D42 (3 December 2026).

## C–G

Many tasks per booking setup and agreement, deleted with them (parental). Copied to each generated work order as a Work Order Service Task, linked back through Agreement Booking Service Task on the work order service task (BL16.9). Map after booking setups, incidents and task types. No open questions.

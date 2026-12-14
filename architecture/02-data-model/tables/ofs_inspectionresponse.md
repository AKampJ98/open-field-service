# Inspection Response

**Design accepted (D42) · project owner · 3 December 2026.**

## A. General information

The answers to one inspection on one work order service task, as one block of SurveyJS JSON, as in Field Service. The checklist creates it with the first answer and saves it as the technician goes, so it saves and syncs offline in one piece (D42, [BL17](../../03-business-logic/bl17-inspections.md)). A plugin copies the answers into [Inspection Question Responses](ofs_questionresponse.md) for reporting. Schema name `ofs_InspectionResponse`, logical name `ofs_inspectionresponse`, user/team owned, mirroring `msdyn_inspectionresponse` (D22). [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_inspectionresponse)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Inspection Response | ofs_inspectionresponseid | GUID | Yes | Generated | — | msdyn_inspectionresponseid | Cross-reference | |
| Name | ofs_name | Text, 100, primary name | Yes | The work order number and the task's name | — | msdyn_name | Map | |
| Inspection Template Version | ofs_inspectiondefinition | Lookup | Yes | The task's version | ofs_inspectiondefinition | msdyn_inspectiondefinition | Map version first | The questions these answers belong to. Microsoft's display name is "InspectionDefinition". |
| Response JSON Content | ofs_responsejsoncontent | Multiline text, 1,048,576 | Optional | None | — | msdyn_responsejsoncontent | Map | The answers as SurveyJS data: question name → value ([format](../../05-custom-architecture/inspections.md#answers)). Files are references to Inspection Attachments. Microsoft's display name is "ResponseJsonContent". |
| Inspection Response Status | ofs_status | Choice: In Progress, Submitted | Yes | In Progress | — | msdyn_status | Map by label | Submitted when the technician completes the inspection (BL17.7). |
| Owner | ownerid | Owner | Yes | The technician who started it | systemuser / team | ownerid | Resolve | |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Map | |

Field Service columns not included: msdyn_isprocessed and msdyn_isvalidresponse (Field Service's reporting flags; here the analysis rows are rewritten on every save of a submitted response, BL17.10).

## C. Relationships

- A work order service task points to its response through Inspection Response (BL17.6). Deleting the response removes the link.
- A response has many [Inspection Attachments](ofs_inspectionattachment.md), deleted with it (parental), and many [Inspection Question Responses](ofs_questionresponse.md), deleted with it.
- Its version can't be deleted while it exists (restrict). Field Service removes the link instead.

## D. Choices and status values

Inspection Response Status: In Progress while answers are being given, Submitted once completed. Field Service's labels are InProgress and Submitted (192350000–192350001); migration maps InProgress to In Progress. Values come from the project prefix (D20). A submitted response stays Submitted when it is corrected (BL17.8).

## E. Business logic dependencies

[BL17](../../03-business-logic/bl17-inspections.md): filling in (BL17.6), completing (BL17.7), corrections (BL17.8), the analysis rows (BL17.10).

## F. Design and migration decisions

- Follows Field Service (D17, D22): answers as one JSON block (D42).
- In the technician app's offline profile, through the technician's work order service tasks (D26).
- **Migration:** after versions; then point the tasks at them. Attachments move with their notes.

## G. Open questions

None.

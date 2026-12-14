# Inspection Template Version

**Design accepted (D42) · project owner · 3 December 2026.**

## A. General information

One published version of an inspection template: a locked copy of its JSON. Work order service tasks point to the version they got, so their answers always match the questions they were asked, also after the template is revised (D42, [BL17](../../03-business-logic/bl17-inspections.md)). Created by publishing only. Schema name `ofs_InspectionDefinition`, logical name `ofs_inspectiondefinition`, user/team owned, mirroring `msdyn_inspectiondefinition` (D22). [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_inspectiondefinition)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Inspection Template Version | ofs_inspectiondefinitionid | GUID | Yes | Generated | — | msdyn_inspectiondefinitionid | Cross-reference | |
| Name | ofs_name | Text, 100, primary name | Yes | The template's name and version, such as "Lift safety check v2" | — | msdyn_name | Map | |
| Inspection Template | ofs_parentinspectionid | Lookup | Yes | The published template | ofs_inspection | msdyn_parentinspectionid | Map template first | Parental: deleted with the template. |
| JSON Content | ofs_jsoncontent | Multiline text, 1,048,576 | Yes | The template's Survey Definition when published | — | msdyn_jsoncontent | Map | Never changes. Microsoft's display name is "JsonContent". |
| Version | ofs_version | Text, 100 | Optional | 1, 2, 3 | — | msdyn_version | Map | |
| Is Default | ofs_isdefault | Yes/No | Yes | No | — | msdyn_isdefault | Map | Yes for the template's latest version only: new tasks get it (BL17.5). |
| Owner | ownerid | Owner | Yes | The template's owner | systemuser / team | ownerid | Resolve | |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Map | |

Field Service columns not included: msdyn_state (every version here is published; drafts live on the template), msdyn_description, msdyn_effectivedate, msdyn_isprocessed and msdyn_isrequiredtoanswer (not used by our logic: the checklist reads required questions from the JSON).

## C. Relationships

- A template has many versions, deleted with it (parental).
- A version has many [Inspection Responses](ofs_inspectionresponse.md) and [Inspection Questions](ofs_question.md), and work order service tasks point to it through Inspection Template Version. Responses restrict deleting it; questions are deleted with it; tasks lose the link.

## D. Choices and status values

None besides the standard status.

## E. Business logic dependencies

[BL17](../../03-business-logic/bl17-inspections.md): created by publishing (BL17.2), given to tasks (BL17.5), read by the checklist (BL17.6) and the analysis rows (BL17.10).

## F. Design and migration decisions

- Follows Field Service (D17, D22), with versions made only at publishing (BL17.2).
- A version with answers can't be deleted, unlike in Field Service, where responses lose their version and can no longer be shown (BL17.12).
- **Migration:** after templates; before responses and tasks. Import Field Service's Draft versions as a Draft template's Survey Definition instead.

## G. Open questions

None.

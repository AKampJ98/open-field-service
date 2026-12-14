# Inspection Template

**Design accepted (D42) · project owner · 3 December 2026.**

## A. General information

A checklist a technician fills in on a work order service task, such as "Lift safety check": its pages and questions as SurveyJS JSON, Field Service's own format. It is built in the designer, or imported from a JSON file, while it is Draft, and published to lock it as a version (D42, [BL17](../../03-business-logic/bl17-inspections.md), [inspections design](../../05-custom-architecture/inspections.md)). Schema name `ofs_Inspection`, logical name `ofs_inspection`, user/team owned, mirroring `msdyn_inspection` (D22). [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_inspection) · [Create inspection templates](https://learn.microsoft.com/en-us/dynamics365/field-service/inspections)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Inspection Template | ofs_inspectionid | GUID | Yes | Generated | — | msdyn_inspectionid | Cross-reference | |
| Name | ofs_name | Text, 100, primary name | Yes | None | — | msdyn_name | Map | Such as "Lift safety check". |
| Description | ofs_description | Multiline text, 2,000 | Optional | None | — | msdyn_description | Map | |
| Survey Definition | ofs_surveydefinition | Multiline text, 1,048,576 | Optional | None | — | msdyn_surveydefinition | Map | The pages and questions as SurveyJS JSON ([format](../../05-custom-architecture/inspections.md#the-template-format)), edited with the designer (BL17.1). Can't change while Published (BL17.3). Microsoft's display name is "surveydefinition". |
| Status | ofs_state | Choice: Draft, Published | Yes | Draft | — | msdyn_state | Map by label | Publishing creates a version (BL17.2). Revise sets it back to Draft (BL17.3). |
| Version | ofs_version | Text, 100 | Optional | None | — | msdyn_version | Map | The number of the latest published version: 1, 2, 3 (BL17.2). Read-only on the form. |
| Published On | ofs_publishedon | Date only | Optional | None | — | msdyn_publishedon | Map | Set when a new version is published (BL17.2). Read-only on the form. |
| Owner | ownerid | Owner | Yes | Creating user | systemuser / team | ownerid | Resolve | |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Map | Deactivate a template that is no longer used: it disappears from the lookups, and work orders that have it keep working. |

Field Service columns not included: msdyn_publishedby (Microsoft's column is a lookup to account and contact, which can't hold the user who published; the version's Created By shows who did) and msdyn_effectivedate (Published On holds the same date).

## C. Relationships

| Child | Purpose | Microsoft table |
| --- | --- | --- |
| [Inspection Template Version](ofs_inspectiondefinition.md) | Each published version, deleted with the template (parental) | msdyn_inspectiondefinition |
| [Service Task Type](ofs_servicetasktype.md), [Incident Type Service Task](ofs_incidenttypeservicetask.md), [Agreement Booking Service Task](ofs_agreementbookingservicetask.md), [Work Order Service Task](ofs_workorderservicetask.md) | The tasks that have this inspection, through Inspection Template | msdyn_servicetasktype, msdyn_incidenttypeservicetask, msdyn_agreementbookingservicetask, msdyn_workorderservicetask |
| [Inspection Question](ofs_question.md), [Inspection Question Response](ofs_questionresponse.md) | The analysis rows, for filtering by template | Customer Voice's msfp_question, msfp_questionresponse |

Deleting a template deletes its versions. A version that has answers can't be deleted (restrict, see Inspection Response), so a template that has been used can only be deactivated. A service task type that names the template restricts deleting it, as in Field Service; the other task tables lose the link.

## D. Choices and status values

Status: Draft while the template is built and can change, Published once it is locked as a version. Labels follow Field Service; values come from the project prefix (D20), and migration maps by label to Microsoft's 192350000–192350001. Draft to Published publishes (BL17.2); Published to Draft is Revise (BL17.3).

## E. Business logic dependencies

[BL17](../../03-business-logic/bl17-inspections.md): the designer (BL17.1), publishing and versions (BL17.2), read-only while published and Revise (BL17.3), import and export (BL17.11), deleting (BL17.12).

## F. Design and migration decisions

- Follows Field Service (D17, D22) and its JSON format (D42).
- Drafts live on the template only; a version row is made when a version is published (BL17.2).
- **Migration:** templates first, with their JSON as it is; then their versions and responses. A Field Service template imported as Published gets version 1 here (BL17.2).

## G. Open questions

None.

# Inspection Question Response

**Design accepted (D42), table approved under D21 · project owner · 3 December 2026.**

## A. General information

One answer of a submitted inspection, as an ordinary row for views, charts, dashboards an administrator builds, Excel and Power BI. A plugin writes them from the response's JSON when it is submitted, and rewrites them after each correction (BL17.10). Each row carries the work order, task, customer asset, service account, resource and date, because charts in the app can only group by a table's own columns. Field Service fills Customer Voice's `msfp_questionresponse` with flows for this, so the table is named after that one (D22) and approved under D21. Schema name `ofs_QuestionResponse`, logical name `ofs_questionresponse`, organization owned, display name Inspection Question Response. [Run reports on inspection responses](https://learn.microsoft.com/en-us/dynamics365/field-service/inspections-reporting)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Inspection Question Response | ofs_questionresponseid | GUID | Yes | Generated | — | msfp_questionresponseid | Not migrated | |
| Question | ofs_name | Text, 850, primary name | Yes | The question's text | — | msfp_name | Not migrated | As Inspection Question's Question Text, so lists and charts show the question; cut at 850 characters, the most a primary name can hold. |
| Response | ofs_response | Text, 4,000 | Optional | The answer as text | — | msfp_response | Not migrated | Choices as their texts, several separated by commas, files as their names, Yes/No as written in the template. Cut at 4,000 characters. |
| Number Value | ofs_numericvalue | Decimal, 4 places | Optional | None | — | — | Not migrated | The answer of a number question, and of a choice whose values are all numbers, such as a rating from 1 to 6, so averages and trends work. |
| Date Value | ofs_datevalue | Date and time, time zone independent | Optional | None | — | — | Not migrated | The answer of a date or date and time question, as written. |
| Row | ofs_row | Whole number | Optional | None | — | — | Not migrated | For a repeating table: the row's number, from 1. Empty for other questions. |
| Inspection Question | ofs_questionid | Lookup | Optional | The question | ofs_question | msfp_questionid | Not migrated | |
| Inspection Response | ofs_inspectionresponseid | Lookup | Yes | The response | ofs_inspectionresponse | msfp_surveyresponseid (Customer Voice's survey response) | Not migrated | Deleted with the response. Named like Field Service's own lookups to the response. |
| Inspection Template | ofs_inspection | Lookup | Optional | The version's template | ofs_inspection | — | Not migrated | |
| Work Order | ofs_workorder | Lookup | Optional | The task's work order | ofs_workorder | — | Not migrated | |
| Work Order Service Task | ofs_workorderservicetask | Lookup | Optional | The task | ofs_workorderservicetask | — | Not migrated | |
| Customer Asset | ofs_customerasset | Lookup | Optional | The task's asset | ofs_customerasset | — | Not migrated | So an asset's readings can be followed over time. |
| Service Account | ofs_serviceaccount | Lookup | Optional | The work order's service account | account | — | Not migrated | |
| Resource | ofs_resource | Lookup | Optional | The task's booking's resource, otherwise the resource of the user who submitted | ofs_bookableresource | — | Not migrated | |
| Submitted On | ofs_submittedon | Date and time, user local | Optional | When the response was first submitted | — | — | Not migrated | Kept when the answers are corrected. |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Not migrated | |

## C. Relationships

A response has many question responses, deleted with it (cascade delete). The other lookups only describe the answer: deleting their row removes the link.

## D. Choices and status values

None besides the standard status.

## E. Business logic dependencies

[BL17.10](../../03-business-logic/bl17-inspections.md): written by a background plugin with system rights.

## F. Design and migration decisions

- An addition approved under D21 (D42).
- Organization owned and read-only for users: a copy of the JSON, which is corrected through the checklist (BL17.8).
- Unanswered questions get no row. Questions hidden by a rule have no answer: SurveyJS clears them.
- About 30 rows per inspection, or one per filled cell of a repeating table: a company with 3,000 inspections a year gets about 100,000 rows a year, which Dataverse handles easily.
- **Migration:** not migrated. Field Service fills its own tables from the JSON.

## G. Open questions

None.

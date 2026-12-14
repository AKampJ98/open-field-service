# Inspection Question

**Design accepted (D42), table approved under D21 · project owner · 3 December 2026.**

## A. General information

One question of a published template version, for reporting: what the analysis rows ([Inspection Question Response](ofs_questionresponse.md)) answer. Made when a version is published, one per question, and one per column of a repeating table (BL17.2). Field Service has no such table of its own: its reporting flows fill Customer Voice's `msfp_question`, so this table is named after that one (D22) and approved under D21. Schema name `ofs_Question`, logical name `ofs_question`, organization owned, display name Inspection Question. [Run reports on inspection responses](https://learn.microsoft.com/en-us/dynamics365/field-service/inspections-reporting)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Inspection Question | ofs_questionid | GUID | Yes | Generated | — | msfp_questionid | Not migrated | |
| Name | ofs_name | Text, 200, primary name | Yes | The question's name | — | msfp_name | Not migrated | The question's name in the template (SurveyJS `name`), such as `pressure`; a repeating table's column is `table.column`. It stays the same across versions unless someone renames it, so trends survive revisions. |
| Question Text | ofs_questiontext | Text, 1,000 | Optional | The question's title | — | msfp_questiontext | Not migrated | A column's is "Table title › Column title". |
| Question Type | ofs_questiontype | Choice: Text, Multiline Text, Number, Date, Date and time, Time, Choice, Multiple Choice, Drop-down, File Upload | Yes | Text | — | msfp_questiontype | Not migrated | From the question's SurveyJS type ([types](../../05-custom-architecture/inspections.md#question-types)). Customer Voice's labels where it has the type; Multiline Text, Time and Multiple Choice are the project's, because Customer Voice keeps those in other columns. |
| Order | ofs_order | Whole number | Optional | Position in the template | — | msfp_order | Not migrated | |
| Inspection Template Version | ofs_inspectiondefinition | Lookup | Yes | The published version | ofs_inspectiondefinition | msfp_survey (Customer Voice's survey) | Not migrated | Deleted with the version (cascade delete). |
| Inspection Template | ofs_inspection | Lookup | Yes | The version's template | ofs_inspection | — | Not migrated | For filtering across versions. |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Not migrated | |

## C. Relationships

A version has many questions, deleted with it (cascade delete; the table is organization owned, so there is nothing to assign or share). A question has many [Inspection Question Responses](ofs_questionresponse.md); deleting the question removes their link.

## D. Choices and status values

Question Type: Customer Voice's labels where it has the type (Text, Number, Date, Date and time, Choice, Drop-down, File Upload), with values from the project prefix (D20). Customer Voice marks multiple choice and multiline text in separate columns (msfp_choicetype, msfp_multiline) and has no time type, so those are labels of their own here.

## E. Business logic dependencies

[BL17.2](../../03-business-logic/bl17-inspections.md): made when a version is published. [BL17.10](../../03-business-logic/bl17-inspections.md): the analysis rows point to them.

## F. Design and migration decisions

- An addition approved under D21 (D42), because charts and views can only work with rows, not with the JSON.
- Organization owned: a copy for reporting, read by administrators and dispatchers.
- **Migration:** not migrated. Field Service builds its own question rows from the JSON.

## G. Open questions

None.

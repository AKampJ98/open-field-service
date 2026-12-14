# Inspection Attachment

**Design accepted (D42) · project owner · 3 December 2026.**

## A. General information

A photo or file given as the answer to a file question. The file itself is a note on this row, as in Field Service, so it stays out of the answers' JSON, which only refers to the row (D42, [BL17.6](../../03-business-logic/bl17-inspections.md)). Schema name `ofs_InspectionAttachment`, logical name `ofs_inspectionattachment`, user/team owned, notes on, mirroring `msdyn_inspectionattachment` (D22). [Entity reference](https://learn.microsoft.com/en-us/dynamics365/field-service/developer/reference/entities/msdyn_inspectionattachment)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Inspection Attachment | ofs_inspectionattachmentid | GUID | Yes | Generated | — | msdyn_inspectionattachmentid | Cross-reference | |
| Name | ofs_name | Text, 100, primary name | Yes | The file name | — | msdyn_name | Map | |
| Inspection Question Name | ofs_inspectionquestionname | Text, 100 | Optional | The question's name | — | msdyn_inspectionquestionname | Map | The question's name in the template (SurveyJS `name`). |
| Inspection Response | ofs_inspectionresponseid | Lookup | Yes | The response | ofs_inspectionresponse | msdyn_inspectionresponseid | Map response first | Parental. Microsoft's display name is "Inspection Response Id". |
| Owner | ownerid | Owner | Yes | The technician | systemuser / team | ownerid | Resolve | |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Map | |

## C. Relationships

A response has many attachments, deleted with it (parental). Each attachment has its file as a note (annotation), in the technician app's offline profile (D26).

## D. Choices and status values

None besides the standard status.

## E. Business logic dependencies

[BL17](../../03-business-logic/bl17-inspections.md): created by the checklist for each uploaded file (BL17.6), read for the PDF (BL17.9).

## F. Design and migration decisions

- Follows Field Service (D17, D22).
- Photos are made smaller in the checklist before they are stored (BL17.6), so they fit the default 5 MB note size and the PDF.
- A file removed from an answer leaves its attachment row: technicians can't delete rows, and the row is harmless.
- **Migration:** with the responses, and their notes.

## G. Open questions

None.

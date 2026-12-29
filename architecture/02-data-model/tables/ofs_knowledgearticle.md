# Knowledge Article

**Added at the project owner's request (D53) · 21 December 2026 · built in development 21 December 2026.**

## A. General information

A short how-to or answer, such as how to reset a controller, filed under a category and an incident type. Manuals and drawings go on it as notes with attachments. The case, work order, work order incident and Technician work order forms show the articles for their incident type (BL22.14), offline too. Deliberately simple: no versions, approval, languages, portal or search ranking. Customer Service's `knowledgearticle` needs a Dynamics 365 licence, so Open Field Service has its own (D53). Schema name `ofs_KnowledgeArticle`, logical name `ofs_knowledgearticle`, user/team owned, with notes. [Knowledge article entity reference](https://learn.microsoft.com/en-us/dynamics365/developer/reference/entities/knowledgearticle)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Knowledge Article | ofs_knowledgearticleid | GUID | Yes | Generated | — | knowledgearticleid | Cross-reference | |
| Title | ofs_title | Text, 500, primary name | Yes | None | — | title | Map | |
| Content | ofs_content | Multiline text, rich text, 1,048,576 | Optional | None | — | content | Map | Edited in the rich text editor. |
| Category | ofs_casecategory | Lookup | Optional | None | ofs_casecategory | subjectid | Map subjects to categories | |
| Incident Type | ofs_incidenttype | Lookup | Optional | None | ofs_incidenttype | — | Map | One incident type per article (D53). Decides where the article shows (BL22.14). |
| Owner | ownerid | Owner | Yes | Creating user | systemuser / team | ownerid | Resolve | |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | statecode / statuscode | Published → Active, the rest → Inactive | Only active articles show on forms and offline. |

## C. Relationships

- [Case Category](ofs_casecategory.md) · Category (`ofs_casecategory`), Restrict.
- [Incident Type](ofs_incidenttype.md) · Incident Type (`ofs_incidenttype`), Restrict. The incident type's *Knowledge Articles* quick view lists them.
- Note (annotation): zero to many, for attachments. Not in the offline profile.

## D. Choices and status values

Active and Inactive.

## E. Business logic dependencies

[BL22.14](../../03-business-logic/bl22-cases.md): the Knowledge Articles panel.

## F. Design and migration decisions

Own table (D53). At migration from Customer Service, import the latest published version of each article; keywords and versions are dropped.

## G. Open questions

None.

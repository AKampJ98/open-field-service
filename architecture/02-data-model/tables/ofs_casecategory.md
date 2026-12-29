# Case Category

**Added at the project owner's request (D53) · 21 December 2026 · built in development 21 December 2026.**

## A. General information

What a case is about, such as Breakdown, Maintenance request or Billing question. A flat list that replaces Customer Service's subject tree: the project owner wanted no tree and a clearer word than Subject (D53). Knowledge articles use the same categories. Schema name `ofs_CaseCategory`, logical name `ofs_casecategory`, organization owned. [Subject entity reference](https://learn.microsoft.com/en-us/dynamics365/developer/reference/entities/subject)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Case Category | ofs_casecategoryid | GUID | Yes | Generated | — | subjectid | Cross-reference | |
| Name | ofs_name | Text, 100, primary name | Yes | None | — | title | Map | |
| Description | ofs_description | Multiline text, 2,000 | Optional | None | — | description | Map | |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | — | — | Deactivate a category that is no longer used. |

## C. Relationships

- [Case](ofs_case.md) · Category (`ofs_casecategory`). A category in use can't be deleted (Restrict); deactivate it instead.
- [Knowledge Article](ofs_knowledgearticle.md) · Category (`ofs_casecategory`), Restrict.

## D. Choices and status values

Active and Inactive. No seeded records: each organization makes its own list.

## E. Business logic dependencies

None.

## F. Design and migration decisions

Flat on purpose (D53): Microsoft's subjects have a parent subject, which is left out. At migration, map each subject to a category by name; a tree flattens to its leaves or its top level, as the company prefers.

## G. Open questions

None.

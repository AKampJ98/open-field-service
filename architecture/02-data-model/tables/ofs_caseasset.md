# Case Asset

**Added at the project owner's request (D53) · 21 December 2026 · built in development 21 December 2026.**

## A. General information

A customer asset a case is about, with its own problem. On every work order made from the case, each case asset with Add to Work Order = Yes becomes a work order incident (BL22.6). Neither Customer Service nor Field Service has this table: a Microsoft case has no asset list, and customers asked for one, so the project owner approved it as an addition (D21, D53). Schema name `ofs_CaseAsset`, logical name `ofs_caseasset`, owned through its case (parental). Edited in a list on the case's Assets tab, where Add to Work Order switches on the row.

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Case Asset | ofs_caseassetid | GUID | Yes | Generated | — | — | Cross-reference | |
| Name | ofs_name | Text, 200, primary name | Optional | None | — | — | — | Not used on forms or views; the asset identifies the row. |
| Case | ofs_case | Lookup | Yes | The case it is added on | ofs_case | — | — | Deleted with the case (parental). |
| Customer Asset | ofs_customerasset | Lookup | Yes | None | ofs_customerasset | — | — | Required as shipped (owner, D53); a company can make it optional in its own solution. Shows the case account's assets. The same asset may be on a case more than once, each time with its own problem. |
| Incident Type | ofs_incidenttype | Lookup | Optional | None | ofs_incidenttype | — | — | Empty means the case's incident type (BL22.6). |
| Description | ofs_description | Multiline text, 2,000 | Optional | None | — | — | — | What is wrong with this asset; becomes the incident's description. |
| Add to Work Order | ofs_addtoworkorder | Yes/No | Yes | Yes | — | — | — | Yes adds the asset to every work order made from the case; No leaves it out of the next one. |
| Work Order Incident | ofs_workorderincident | Lookup | Optional | Set by conversion (BL22.6) | ofs_workorderincident | — | — | The incident the row became last. Read-only. |
| Account | ofs_account | Lookup | Optional | The case's account (BL22.5, mapping) | account | — | — | Hidden. Lets the Customer Asset lookup show the account's assets. |
| Owner | ownerid | Owner | Yes | The case's owner | systemuser / team | — | — | |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active | — | — | — | Inactive rows are not converted. |

## C. Relationships

- [Case](ofs_case.md) · Case (`ofs_case`), parental: the rows go with their case.
- [Customer Asset](ofs_customerasset.md) · Customer Asset (`ofs_customerasset`). An asset on a case can't be deleted (Restrict).
- [Incident Type](ofs_incidenttype.md) · Incident Type (`ofs_incidenttype`), Restrict.
- [Work Order Incident](ofs_workorderincident.md) · Work Order Incident (`ofs_workorderincident`). Deleting the incident clears the link.
- [Account](account.md) · Account (`ofs_account`), Remove Link.

## D. Choices and status values

Active and Inactive.

## E. Business logic dependencies

[BL22.5](../../03-business-logic/bl22-cases.md) (the account from the case) and [BL22.6](../../03-business-logic/bl22-cases.md) (case assets become work order incidents). The case's Assets tab shows the rows as the customer assets themselves and edits them in the list, with each row's work order and whether its incident is resolved ([BL22.19](../../03-business-logic/bl22-cases.md)).

## F. Design and migration decisions

An addition beyond Field Service, approved by the project owner (D53). Nothing to migrate from Microsoft's tables.

## G. Open questions

None.

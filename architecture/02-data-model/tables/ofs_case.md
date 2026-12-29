# Case

**Added at the project owner's request (D53) · 21 December 2026 · built in development 21 December 2026.**

## A. General information

A customer's question or problem, from a call, an email or the web form, that can become one or more work orders. Open Field Service has its own table and doesn't use Customer Service's case (`incident`), which is a restricted table that needs a Dynamics 365 licence. Columns use Microsoft's names where `incident` has one, so data can move to Customer Service later. Schema name `ofs_Case`, logical name `ofs_case`, user/team owned, with notes and activities (email, phone call, task) on its timeline. Behaviour: [BL22](../../03-business-logic/bl22-cases.md). [Case entity reference](https://learn.microsoft.com/en-us/dynamics365/developer/reference/entities/incident) · [Create a work order from a case](https://learn.microsoft.com/en-us/dynamics365/field-service/create-work-order-from-case) · [Create a case](https://learn.microsoft.com/en-us/dynamics365/customer-service/use/customer-service-hub-user-guide-create-a-case)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Case | ofs_caseid | GUID | Yes | Generated | — | incidentid | Cross-reference | |
| Case Title | ofs_title | Text, 200, primary name | Yes | None | — | title | Map | A new case from email gets the subject without RE: and FW: (BL22.10). |
| Case Number | ofs_ticketnumber | Text, 100, autonumber CASE-{SEQNUM:6} | Optional | Generated | — | ticketnumber | Map, then set the seed above the highest | Read-only. Outgoing email carries it in the subject (BL22.12). |
| Account | ofs_account | Lookup | Optional | The sender's account, for a case from email | account | customerid (an account) | Map | Neither account nor contact is forced (D53). An account with cases can't be deleted. |
| Contact | ofs_contact | Lookup | Optional | The sender, for a case from email | contact | primarycontactid | Map | |
| Origin | ofs_caseorigincode | Choice | Optional | None; Email for a case from email | — | caseorigincode | Map by label | Phone, Email, Web only (D53). |
| Priority | ofs_priority | Lookup | Optional | None | ofs_priority | prioritycode | Map by name | Field Service's Priority table, as on the work order; copied to the work order (BL22.4). |
| Category | ofs_casecategory | Lookup | Optional | None | ofs_casecategory | subjectid | Map subjects to categories | A flat list in place of Customer Service's subject tree (D53). |
| Incident Type | ofs_incidenttype | Lookup | Optional | None | ofs_incidenttype | msdyn_incidenttype | Map type first | Field Service's own column on the case. Becomes the work order's Primary Incident Type (BL22.4) and picks the knowledge articles shown (BL22.14). |
| Functional Location | ofs_functionallocation | Lookup | Optional | None | ofs_functionallocation | msdyn_functionallocation | Map location first | Field Service's own column on the case. Copied to the work order. |
| Description | ofs_description | Multiline text, 8,000 | Optional | None; the email's text for a case from email | — | description | Transfer | |
| Agreement | ofs_agreement | Lookup | Optional | None | ofs_agreement | — | Map agreement first | Approved addition (D53). Shows the account's agreements only; copied to the work order. |
| Queue | ofs_queue | Lookup | Optional | The queue the email came to | queue | — (queue items) | Map from the case's queue item | Approved addition (D53). Changing it hands the case to the queue's owner (BL22.8). |
| Resolution | ofs_resolution | Multiline text, 4,000 | Optional | None | — | incidentresolution.subject | Map from the case resolution | Approved addition (D53): kept on the case instead of a Case Resolution activity. Resolve Case asks for it (BL22.3). |
| Resolved On | ofs_resolvedon | Date and time, User Local | Optional | Set when the case closes (BL22.2) | — | incidentresolution.actualend | Map | Read-only. Approved addition (D53). |
| Last Email Received | ofs_lastemailreceived | Date and time, User Local | Optional | Set when an email arrives on the case (BL22.18) | — | — | Leave empty | Read-only. Approved addition (D53, 28 December 2026). Sorts the Case Inbox. |
| Unread Email | ofs_unreademail | Yes/No | Optional | No; Yes when an email arrives (BL22.18) | — | — | Leave at No | Approved addition (D53, 28 December 2026). Whether anyone has read the newest email; shared by everyone. |
| Owner | ownerid | Owner | Yes | Creating user; the queue's owner for a case from email | systemuser / team | ownerid | Resolve | |
| Status / Status Reason | statecode / statuscode | Standard choices | Yes | Active, In Progress | — | statecode / statuscode | Map by label | Active: In Progress, On Hold, Waiting for Details, Researching. Inactive: Problem Solved, Information Provided, Canceled. |

Left out on purpose (D53): Customer (account or contact in one column), Case Type, Product, Serial Number, Entitlement, the subject tree, SLA and KPI columns, parent and child cases, and the Case Resolution activity.

## C. Relationships

| Child of case | Cardinality and purpose |
| --- | --- |
| [Case Asset](ofs_caseasset.md) | Zero to many. The customer assets the case is about; deleted with the case. |
| [Work Order](ofs_workorder.md) | Zero to many, through the work order's Case (`ofs_servicerequest`). Deleting a case clears the link. |
| Email, phone call, task, note | Zero to many on the timeline, which opens without the emails; those show on the Emails tab (BL22.17). Email to a case queue lands here (BL22.10). |

## D. Choices and status values

Origin: Phone (583120000), Email (583120001), Web (583120002). Status reasons: In Progress (1), On Hold (583120000), Waiting for Details (583120001), Researching (583120002), Problem Solved (2), Information Provided (583120003), Canceled (583120004).

## E. Business logic dependencies

[BL22](../../03-business-logic/bl22-cases.md): the case number, Resolved On, Resolve and Cancel, Convert to Work Order, the queue's owner, mail to case, the attachment viewer, the Emails tab, the Case Inbox and the knowledge articles panel.

## F. Design and migration decisions

Own table rather than `incident` (D53). Column names follow Microsoft's (D22). At migration from Customer Service, import categories from subjects, then cases, then map each case's resolution activity to Resolution and Resolved On, and its queue item to Queue.

## G. Open questions

- None. A reply to a resolved or canceled case follows the queue's Reply to Closed Case ([BL22.15](../../03-business-logic/bl22-cases.md), decided 22 December 2026).

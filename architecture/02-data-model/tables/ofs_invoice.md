# Invoice

**Design accepted (D35) · project owner · 27 November 2026.**

## A. General information

The invoice basis for one posted work order: who to bill and what to bill. It is exported to the ERP, where the legal invoice, VAT and accounting happen (D35). Schema name `ofs_Invoice`, logical name `ofs_invoice`, user/team owned, mirroring `invoice` (D22).

Microsoft's invoice is a Dynamics 365 Sales table, added only when Dynamics 365 apps are enabled. The project therefore uses its own table, as it does for products (D23). [Invoice reference](https://learn.microsoft.com/en-us/dynamics365/developer/reference/entities/invoice) · [Post a work order and generate an invoice](https://learn.microsoft.com/en-us/dynamics365/field-service/post-work-order-invoice)

## B. Field definitions

| Display name | Logical name | Type | Required | Default | Lookup target | Microsoft equivalent | Migration | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Invoice | ofs_invoiceid | GUID | Yes | Generated | — | invoiceid | Cross-reference | |
| Invoice ID | ofs_invoicenumber | Autonumber text, 100 | Yes | Prefix plus sequence, such as INV-000123 | — | invoicenumber | Preserve reference | Our reference, exported as the ERP's external document number. The ERP gives the legal invoice its own number. Not required on the form: Dataverse fills it when the row is created. |
| Name | ofs_name | Text, 300, primary name | Yes | The work order number | — | name | Transfer | |
| Customer | ofs_customerid | Customer (account or contact) | Yes | The work order's Billing Account, otherwise its Service Account (BL14.2) | account / contact | customerid | Resolve account | Exported as the account's Account Number, which holds the ERP customer number. |
| Work Order | ofs_workorder | Lookup | Yes | The posted work order | ofs_workorder | None. Approved project column (D35, D21). | Map job first | Exported as the work order number. |
| Date Delivered | ofs_datedelivered | Date only | Optional | The date of the work order's Completed On | — | datedelivered | Map | When the work was done. |
| Description | ofs_description | Multiline text, 2,000 | Optional | None | — | description | Transfer | A note for the office. |
| Owner | ownerid | Owner | Yes | The user who posted the work order | systemuser / team | ownerid | Resolve | |
| Status / Status Reason | statecode / statuscode | Active: New. Inactive: Transferred, Canceled | Yes | Active, New | — | statecode / statuscode | Map by meaning | Transferred means imported into the ERP. Canceled means not billed. Inactive invoices are read-only. |

Dynamics 365 columns not included: pricelevelid (required in Dynamics 365), opportunityid, salesorderid, the totals and discounts (totalamount, totallineitemamount, totallineitemdiscountamount, discountamount, discountpercentage, freightamount, totaltax), duedate, paymenttermscode, ispricelocked, transactioncurrencyid and the bill-to and ship-to address columns. The ERP handles prices, totals, VAT, payment terms and addresses (D35).

## C. Relationships

- A work order has at most one invoice, because Posted is final (BL14.5). Deleting a work order that has an invoice is restricted.
- A customer account has many invoices.
- An invoice has many [Invoice Products](ofs_invoicedetail.md). They are deleted with it (parental).

## D. Choices and status values

Status Reason labels: New and Canceled follow Dynamics 365. Transferred is our own, an approved addition (D35, D21). Numeric values come from the project publisher's prefix (D20). A custom table has only the Active and Inactive states, so Microsoft's Paid state isn't replicated.

## E. Business logic dependencies

[BL14](../../03-business-logic/bl14-invoice-basis.md):
- Created when a completed work order is set to Posted, with its used lines (BL14.2–BL14.3).
- Exported through the "Invoices to transfer" view (BL14.6).
- Deactivated as Transferred after the ERP import, or as Canceled if it isn't billed (BL14.7–BL14.8).

## F. Design and migration decisions

- It is an invoice basis, not a legal invoice. It holds no prices of its own, no totals and no VAT. Prices, when used, sit on its lines.
- There is one invoice per work order, as in Field Service.
- **Migration:** usually not migrated, because billed work lives in the ERP. If invoices are kept, Field Service's invoice needs a price list. Before importing posted work orders, set Field Service's Work Order Invoice Creation to Never, so it doesn't create the invoices again.

## G. Open questions

None.

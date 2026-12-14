# BL14 · Invoice basis

**Purpose.** Hand completed work to the ERP, usually Business Central or Finance and Operations, with who to bill and what to bill, so it is easy to import. The legal invoice, VAT, payments and accounting happen in the ERP.

**Accepted by the project owner on 27 November 2026 (D35).** Integration with an ERP is not built.

## Field Service behavior

- Posting a completed work order (Closed - Posted) creates an invoice for the billing account. Only lines marked Used are included: products at Quantity To Bill × the price list price, and services at Duration To Bill × the hourly rate. A posted work order can no longer be edited. [Post a work order and generate an invoice](https://learn.microsoft.com/en-us/dynamics365/field-service/post-work-order-invoice)
- A product that isn't on the work order's price list uses the product's List Price. [Use price lists](https://learn.microsoft.com/en-us/dynamics365/field-service/create-price-list)
- With Business Central, Field Service's own invoice creation is set to Never, and price and cost calculation are switched off. Used lines go to Business Central project journals, and Business Central creates the sales invoice. [Business Central integration](https://learn.microsoft.com/en-us/dynamics365/business-central/admin-integrate-field-service)
- The Finance and Operations integration sends used lines to project journals through dual-write. Microsoft says it won't be available after 28 February 2027. [Finance and operations integration](https://learn.microsoft.com/en-us/dynamics365/field-service/finance-operations-integration)

## Rules

| # | Trigger | Result | Built with |
| --- | --- | --- | --- |
| BL14.1 | A dispatcher or administrator sets System Status to Posted | Only a Completed work order can be posted. Otherwise the save is blocked with a message. Closed By and Closed On are set, as Field Service does when posting. | **Plugin** on the work order, before the save. Technicians can't post: they have no right to create invoices ([security](../07-technical-and-licensing/security-and-access.md)), and System Status is read-only on technician forms (SR08). |
| BL14.2 | Work order becomes Posted | One [Invoice](../02-data-model/tables/ofs_invoice.md) is created and set to New, with these values: Name = the work order number; Customer = the Billing Account, otherwise the Service Account; Work Order; Date Delivered = the date of Completed On in the posting user's time zone. If nothing is billable (BL14.3), no invoice is created. | **Plugin** on the work order, after the save, in the same transaction, so the invoice appears straight away. |
| BL14.3 | Invoice created | Each active Used work order product and service is copied as an [Invoice Product](../02-data-model/tables/ofs_invoicedetail.md), unless its quantity or duration to bill is 0. Quantity = Quantity To Bill, otherwise Quantity. Services are in hours: Duration To Bill, otherwise Duration, divided by 60. Product, unit and description come from the line. Price Per Unit = Unit Amount, and Manual Discount = Unit Amount × Quantity × Discount %. Line Item Numbers run 1, 2, 3: products first, then services, each in Line Order. Estimated lines are not copied. | **Plugin** (the same one). |
| BL14.4 | The office changes an invoice line while it is New | Extended Amount = Price Per Unit × Quantity − Manual Discount. Empty when the line has no price. | **Config:** Power Fx formula column of type Decimal (formula columns can't return currency). |
| BL14.5 | A posted work order | It stays Posted, as in Field Service. Its status can't be changed by hand, and booking changes don't recalculate it (BL06.1). Changing its lines afterwards doesn't change the invoice. | **Plugin** on the work order, before the save: blocks changes away from Posted. The BL06 plugin skips posted work orders. |
| BL14.6 | Export | Three views, exported with the standard Export to Excel and saved as CSV if the import needs it. The company uses the line view that fits, and can change the views as it can any view: **Invoices to transfer** (see below), **Invoice lines to transfer** (no prices, for when the ERP prices everything) and **Invoice lines to transfer, with prices**. | **Config:** three views. |
| BL14.7 | Imported into the ERP | The office deactivates the invoices with Status Reason Transferred, several at once. Inactive invoices are read-only. | **Config:** the standard deactivate dialog, which offers the status reason. Nothing to build. |
| BL14.8 | Not billed | Deactivate the invoice with Status Reason Canceled. | **Config.** Nothing to build. |
| BL14.9 | Always | No VAT, totals, price lists, payments or accounting: the ERP does these (D35). No integration with an ERP is built. | Nothing to build. |

Prices on work order lines are optional and come from [BL08](bl08-products-and-services.md) (BL08.9–BL08.11). A company that leaves List Price and Unit Amount empty exports no prices.

## Export columns

| View | Column | Comes from | Business Central | Finance and Operations |
| --- | --- | --- | --- | --- |
| Invoices to transfer | Invoice ID | Invoice | External Document No. | Customer reference |
| | Customer No. | The customer account's Account Number | Customer No. | Customer account |
| | Customer name | The customer account | Name | Name |
| | Date Delivered | Invoice | Document or posting date | Order date |
| | Work Order | The work order number | Your reference | Reference |
| Invoice lines to transfer | Invoice ID | The line's invoice | Links to the header | Links to the header |
| | Line Item Number | Line | Line No. | Line number |
| | Product ID | The line's product | No. | Item number |
| | Field Service Product Type | The line's product | Item or service | Item or service |
| | Description | Line | Description | Line description |
| | Quantity | Line | Quantity | Quantity |
| | Unit | The line's unit name | Unit of Measure Code | Unit |
| …with prices, also | Price Per Unit, Manual Discount, Extended Amount | Line | Unit Price, Line Discount Amount, Line Amount | Unit price, Discount, Net amount |

The ERP columns show where each value usually goes. The exact import mapping is set up in the ERP. Both views reach their related columns in one step: the invoice, the product, the unit and the customer account. The header view lists New invoices. The line views list the lines of New invoices.

**Codes that must match the ERP:** the account's Account Number is the ERP customer number, Product ID is the ERP item number, and unit names are the ERP's unit codes. Services use the ERP's hour unit (D35). When the ERP's customers are synced to Dataverse accounts with Microsoft's standard sync, Account Number is filled in. Our own product table isn't covered by that sync, so products and units are first imported from the ERP with Excel.

## Edge cases

- **No account on the work order:** the invoice is created without a customer, and the office adds one before saving it, because Customer is required on the form.
- **A product with no List Price and no Unit Amount:** the line has no price, so the ERP prices it.
- **Warranty or goodwill:** set Quantity To Bill or Duration To Bill to 0, and the line isn't copied.
- **Imported as Posted:** a work order created directly as Posted gets no invoice, because posting is a change from Completed.
- **Corrections after transfer:** made in the ERP, for example with a credit note.

## Offline

Invoices are created and exported online by the office. They are not in the offline profile.

## Differences from Field Service

- **An invoice basis, not an invoice:** no price list, totals, VAT or actuals.
- **Created whatever the pricing:** there is no Calculate Price or Work Order Invoice Creation setting. Prices are left out of the ERP by choosing the export view (D35).
- **Lines stay editable:** the work order's lines can still be edited after posting, but the invoice keeps its own copy.

## Open questions

None.
